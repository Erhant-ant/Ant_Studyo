use std::collections::{BTreeMap, HashMap, HashSet};
use std::io::Write;

use ant_core::{AntError, AntResult};
use flate2::write::ZlibEncoder;
use flate2::Compression;
use lopdf::{Dictionary, Document, Object, ObjectId, SaveOptions};
use sha2::{Digest, Sha256};

#[derive(Debug, Default, Clone, Copy)]
pub struct OptimizationStats {
    pub deduplicated_objects: usize,
    pub compressed_streams: usize,
    pub removed_orphans: usize,
}

/// Content-addressed SHA-256 deduplication of identical immutable PDF resource streams
/// (`FontFile`, `FontFile2`, `FontFile3`, `ToUnicode`, `Image` XObjects, `ICCBased`, etc.)
/// and identical shared resource dictionaries (`/Font`, `/FontDescriptor`, `/ExtGState`).
///
/// **Safety Invariant:** Page `/Contents` streams are explicitly excluded so per-page
/// in-place content editing can never mutate another page.
pub fn deduplicate_resources(doc: &mut Document) -> usize {
    let protected_contents = collect_page_content_stream_ids(doc);
    let mut total_deduped = 0usize;

    // Pass 1: Deduplicate immutable binary streams (fonts, images, CMaps, ICC profiles).
    total_deduped += deduplicate_streams_pass(doc, &protected_contents);

    // Pass 2: Deduplicate identical immutable resource dictionaries (`/FontDescriptor`, `/Font`, `/ExtGState`)
    // now that their child stream references (e.g., `FontFile2`, `ToUnicode`) have been canonicalized.
    total_deduped += deduplicate_resource_dicts_pass(doc);

    // Pass 3: Second resource-dict pass so `/Font` dicts whose `/FontDescriptor` just merged also deduplicate.
    total_deduped += deduplicate_resource_dicts_pass(doc);

    total_deduped
}

fn collect_page_content_stream_ids(doc: &Document) -> HashSet<ObjectId> {
    let mut ids = HashSet::new();
    for obj in doc.objects.values() {
        let Ok(dict) = obj.as_dict() else { continue };
        if dict.get(b"Type").ok().and_then(|o| o.as_name().ok()) != Some(b"Page") {
            continue;
        }
        if let Ok(contents) = dict.get(b"Contents") {
            match contents {
                Object::Reference(r) => {
                    ids.insert(*r);
                }
                Object::Array(arr) => {
                    for item in arr {
                        if let Ok(r) = item.as_reference() {
                            ids.insert(r);
                        }
                    }
                }
                _ => {}
            }
        }
    }
    ids
}

fn deduplicate_streams_pass(doc: &mut Document, protected_contents: &HashSet<ObjectId>) -> usize {
    let mut canonical_by_hash: HashMap<[u8; 32], ObjectId> = HashMap::new();
    let mut replacements: HashMap<ObjectId, ObjectId> = HashMap::new();

    // Deterministic ObjectId order ensures canonical target is always the lowest ID.
    let mut ids: Vec<ObjectId> = doc.objects.keys().copied().collect();
    ids.sort_unstable();

    for id in ids {
        if protected_contents.contains(&id) {
            continue;
        }
        let Some(Object::Stream(stream)) = doc.objects.get(&id) else {
            continue;
        };
        if stream.content.len() < 64 {
            continue;
        }
        let stream_type = stream.dict.get(b"Type").ok().and_then(|o| o.as_name().ok());
        if matches!(
            stream_type,
            Some(b"ObjStm") | Some(b"XRef") | Some(b"Metadata")
        ) {
            continue;
        }

        let digest = hash_stream_canonical(&stream.dict, &stream.content);
        if let Some(&canonical_id) = canonical_by_hash.get(&digest) {
            replacements.insert(id, canonical_id);
        } else {
            canonical_by_hash.insert(digest, id);
        }
    }

    apply_reference_replacements(doc, &replacements)
}

fn deduplicate_resource_dicts_pass(doc: &mut Document) -> usize {
    let mut canonical_by_hash: HashMap<[u8; 32], ObjectId> = HashMap::new();
    let mut replacements: HashMap<ObjectId, ObjectId> = HashMap::new();

    let mut ids: Vec<ObjectId> = doc.objects.keys().copied().collect();
    ids.sort_unstable();

    for id in ids {
        let Some(Object::Dictionary(dict)) = doc.objects.get(&id) else {
            continue;
        };
        let dict_type = dict.get(b"Type").ok().and_then(|o| o.as_name().ok());
        // Strict allow-list of immutable shared PDF resource dictionary types.
        if !matches!(
            dict_type,
            Some(b"Font") | Some(b"FontDescriptor") | Some(b"ExtGState")
        ) {
            continue;
        }

        let mut hasher = Sha256::new();
        hasher.update(b"DICT_RES:");
        hash_dict_canonical(&mut hasher, dict, false);
        let digest: [u8; 32] = hasher.finalize().into();

        if let Some(&canonical_id) = canonical_by_hash.get(&digest) {
            replacements.insert(id, canonical_id);
        } else {
            canonical_by_hash.insert(digest, id);
        }
    }

    apply_reference_replacements(doc, &replacements)
}

fn apply_reference_replacements(
    doc: &mut Document,
    replacements: &HashMap<ObjectId, ObjectId>,
) -> usize {
    if replacements.is_empty() {
        return 0;
    }

    for obj in doc.objects.values_mut() {
        rewrite_object_refs(obj, replacements);
    }
    rewrite_dict_refs(&mut doc.trailer, replacements);

    for old_id in replacements.keys() {
        doc.objects.remove(old_id);
    }

    replacements.len()
}

fn rewrite_object_refs(obj: &mut Object, replacements: &HashMap<ObjectId, ObjectId>) {
    match obj {
        Object::Reference(ref mut id) => {
            if let Some(&canonical) = replacements.get(id) {
                *id = canonical;
            }
        }
        Object::Array(items) => {
            for item in items {
                rewrite_object_refs(item, replacements);
            }
        }
        Object::Dictionary(dict) => rewrite_dict_refs(dict, replacements),
        Object::Stream(stream) => rewrite_dict_refs(&mut stream.dict, replacements),
        _ => {}
    }
}

fn rewrite_dict_refs(dict: &mut Dictionary, replacements: &HashMap<ObjectId, ObjectId>) {
    for (_, val) in dict.iter_mut() {
        rewrite_object_refs(val, replacements);
    }
}

fn hash_stream_canonical(dict: &Dictionary, content: &[u8]) -> [u8; 32] {
    let mut hasher = Sha256::new();
    hasher.update(b"STREAM:");
    hash_dict_canonical(&mut hasher, dict, true);
    hasher.update(b"|DATA:");
    hasher.update((content.len() as u64).to_le_bytes());
    hasher.update(content);
    hasher.finalize().into()
}

fn hash_dict_canonical(hasher: &mut Sha256, dict: &Dictionary, skip_length: bool) {
    let mut sorted: BTreeMap<&[u8], &Object> = BTreeMap::new();
    for (k, v) in dict.iter() {
        if skip_length && k.as_slice() == b"Length" {
            continue;
        }
        sorted.insert(k.as_slice(), v);
    }
    hasher.update(b"D{");
    hasher.update((sorted.len() as u64).to_le_bytes());
    for (k, v) in sorted {
        hasher.update((k.len() as u64).to_le_bytes());
        hasher.update(k);
        hash_object_canonical(hasher, v);
    }
    hasher.update(b"}");
}

fn hash_object_canonical(hasher: &mut Sha256, obj: &Object) {
    match obj {
        Object::Null => hasher.update(b"N"),
        Object::Boolean(b) => {
            hasher.update(b"B");
            hasher.update([u8::from(*b)]);
        }
        Object::Integer(i) => {
            hasher.update(b"I");
            hasher.update(i.to_le_bytes());
        }
        Object::Real(f) => {
            hasher.update(b"R");
            // Normalize -0.0 to +0.0 for deterministic hashing.
            let bits = if *f == 0.0 {
                0.0_f64.to_bits()
            } else {
                f.to_bits()
            };
            hasher.update(bits.to_le_bytes());
        }
        Object::Name(n) => {
            hasher.update(b"M");
            hasher.update((n.len() as u64).to_le_bytes());
            hasher.update(n);
        }
        Object::String(bytes, fmt) => {
            hasher.update(b"S");
            hasher.update([match fmt {
                lopdf::StringFormat::Literal => 0,
                lopdf::StringFormat::Hexadecimal => 1,
            }]);
            hasher.update((bytes.len() as u64).to_le_bytes());
            hasher.update(bytes);
        }
        Object::Reference((id, gen)) => {
            hasher.update(b"P");
            hasher.update(id.to_le_bytes());
            hasher.update(gen.to_le_bytes());
        }
        Object::Array(items) => {
            hasher.update(b"A[");
            hasher.update((items.len() as u64).to_le_bytes());
            for item in items {
                hash_object_canonical(hasher, item);
            }
            hasher.update(b"]");
        }
        Object::Dictionary(d) => hash_dict_canonical(hasher, d, false),
        Object::Stream(s) => {
            let sub = hash_stream_canonical(&s.dict, &s.content);
            hasher.update(b"X");
            hasher.update(sub);
        }
    }
}

/// Compresses uncompressed PDF streams (`>= 64` bytes, no existing `/Filter`) using
/// pure-Rust `FlateDecode` (`flate2` + `miniz_oxide`), keeping compressed bytes ONLY
/// when strictly smaller than the original stream.
pub fn compress_uncompressed_streams(doc: &mut Document) -> usize {
    let mut compressed_count = 0usize;

    for obj in doc.objects.values_mut() {
        let Object::Stream(stream) = obj else {
            continue;
        };
        if stream.dict.get(b"Filter").is_ok() || stream.content.len() < 64 {
            continue;
        }
        let stype = stream.dict.get(b"Type").ok().and_then(|o| o.as_name().ok());
        if matches!(stype, Some(b"ObjStm") | Some(b"XRef")) {
            continue;
        }

        let mut encoder = ZlibEncoder::new(
            Vec::with_capacity(stream.content.len() / 2),
            Compression::default(),
        );
        if encoder.write_all(&stream.content).is_err() {
            continue;
        }
        let Ok(compressed) = encoder.finish() else {
            continue;
        };

        // Only replace when FlateDecode yields a genuine net byte reduction after `/Filter /FlateDecode` overhead.
        if compressed.len().saturating_add(24) < stream.content.len() {
            stream.content = compressed;
            stream
                .dict
                .set("Filter", Object::Name(b"FlateDecode".to_vec()));
            stream
                .dict
                .set("Length", Object::Integer(stream.content.len() as i64));
            compressed_count += 1;
        }
    }

    compressed_count
}

/// Prunes unreachable orphan objects, renumbers object IDs sequentially, and serializes
/// the PDF into an in-memory byte vector.
pub fn finalize_and_save(
    doc: &mut Document,
    use_object_streams: bool,
) -> AntResult<(Vec<u8>, usize)> {
    let removed_orphans = doc.prune_objects().len();
    doc.renumber_objects();

    if use_object_streams && doc.version.as_str() < "1.5" {
        doc.version = "1.5".to_string();
    }

    let mut out = Vec::new();
    if use_object_streams {
        let save_opts = SaveOptions::builder()
            .use_object_streams(true)
            .use_xref_streams(true)
            .compression_level(6)
            .build();
        doc.save_with_options(&mut out, save_opts)
            .map_err(|e| AntError::InvalidPdf {
                message: format!("Failed to serialize PDF with object streams: {e}"),
            })?;
    } else {
        doc.save_to(&mut out).map_err(|e| AntError::InvalidPdf {
            message: format!("Failed to serialize PDF: {e}"),
        })?;
    }

    Ok((out, removed_orphans))
}
