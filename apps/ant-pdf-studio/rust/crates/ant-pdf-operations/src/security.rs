use std::collections::{BTreeMap, BTreeSet};

use ant_core::{AntError, AntResult, EngineLimits};
use lopdf::{decode_text_string, Dictionary, Document, LoadOptions, Object, ObjectId};
use memchr::memmem;
use serde::{Deserialize, Serialize};

use crate::loader::{load_pdf_checked, map_lopdf_error};
use crate::ops::PdfOpOutput;
use crate::optimizer::finalize_and_save;

const DANGEROUS_ACTION_SUBTYPES: &[&[u8]] = &[
    b"JavaScript",
    b"Launch",
    b"SubmitForm",
    b"ImportData",
    b"GoToR",
    b"GoToE",
];

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PdfSecurityReport {
    pub page_count: usize,
    pub is_encrypted: bool,
    #[serde(rename = "hasEmbeddedJavaScript")]
    pub has_embedded_javascript: bool,
    pub javascript_evidence: Vec<String>,
    pub attachment_count: usize,
    pub external_links: Vec<String>,
    pub metadata_fields: BTreeMap<String, String>,
    // Enriched structural security telemetry (additive, 100% backward-compatible with TS UI)
    pub object_count: usize,
    pub obj_stm_count: usize,
    pub suspicious_actions: Vec<String>,
    pub has_xmp_metadata: bool,
    pub has_acro_form: bool,
    pub has_digital_signature: bool,
}

#[derive(Default)]
struct RawScanFindings {
    has_js_name: bool,
    has_js_action: bool,
    has_open_action: bool,
    attachment_count: usize,
    external_links: BTreeSet<String>,
}

/// Zero-copy raw-byte polyglot / trailing-comment scanner (Layer 2 defense-in-depth).
/// Catches unreferenced incremental-update or trailing-comment indicators without allocating
/// a full Latin-1 JS string copy of the PDF binary.
fn scan_raw_indicators(bytes: &[u8]) -> RawScanFindings {
    let mut findings = RawScanFindings::default();

    if has_pdf_name_token(bytes, b"/JavaScript") {
        findings.has_js_name = true;
    }

    // Match `/JS` followed by optional ASCII whitespace and `(` or `<`
    let js_finder = memmem::Finder::new(b"/JS");
    let mut pos = 0usize;
    while let Some(rel) = js_finder.find(&bytes[pos..]) {
        let mut idx = pos + rel + 3;
        while idx < bytes.len() && bytes[idx].is_ascii_whitespace() {
            idx += 1;
        }
        if idx < bytes.len() && (bytes[idx] == b'(' || bytes[idx] == b'<') {
            findings.has_js_action = true;
            break;
        }
        pos = pos + rel + 3;
    }

    if has_pdf_name_token(bytes, b"/OpenAction") {
        findings.has_open_action = true;
    }

    // Count `/EmbeddedFile` token occurrences
    let ef_finder = memmem::Finder::new(b"/EmbeddedFile");
    let mut ef_pos = 0usize;
    while let Some(rel) = ef_finder.find(&bytes[ef_pos..]) {
        let end = ef_pos + rel + b"/EmbeddedFile".len();
        if end == bytes.len() || !is_pdf_ident_byte(bytes[end]) {
            findings.attachment_count += 1;
        }
        ef_pos = end;
    }

    // Extract literal `/URI (...)` links safely up to 500 bytes
    let uri_finder = memmem::Finder::new(b"/URI");
    let mut u_pos = 0usize;
    while let Some(rel) = uri_finder.find(&bytes[u_pos..]) {
        let mut idx = u_pos + rel + 4;
        while idx < bytes.len() && bytes[idx].is_ascii_whitespace() {
            idx += 1;
        }
        if idx < bytes.len() && bytes[idx] == b'(' {
            idx += 1;
            let start = idx;
            let mut decoded = Vec::new();
            let mut escaped = false;
            while idx < bytes.len() && decoded.len() < 500 {
                let b = bytes[idx];
                idx += 1;
                if escaped {
                    decoded.push(b);
                    escaped = false;
                } else if b == b'\\' {
                    escaped = true;
                } else if b == b')' {
                    if !decoded.is_empty() {
                        if let Ok(s) = std::str::from_utf8(&decoded) {
                            findings.external_links.insert(s.to_string());
                        } else {
                            findings
                                .external_links
                                .insert(String::from_utf8_lossy(&decoded).into_owned());
                        }
                    }
                    break;
                } else {
                    decoded.push(b);
                }
            }
            u_pos = idx.max(start);
        } else {
            u_pos = u_pos + rel + 4;
        }
    }

    findings
}

#[inline]
fn is_pdf_ident_byte(b: u8) -> bool {
    b.is_ascii_alphanumeric() || b == b'_'
}

fn has_pdf_name_token(bytes: &[u8], token: &[u8]) -> bool {
    let finder = memmem::Finder::new(token);
    let mut pos = 0usize;
    while let Some(rel) = finder.find(&bytes[pos..]) {
        let end = pos + rel + token.len();
        if end == bytes.len() || !is_pdf_ident_byte(bytes[end]) {
            return true;
        }
        pos = end;
    }
    false
}

fn decode_pdf_string_value(doc: &Document, obj: &Object) -> Option<String> {
    let resolved = match obj {
        Object::Reference(r) => doc.get_object(*r).ok()?,
        other => other,
    };
    match decode_text_string(resolved) {
        Ok(s) => {
            let trimmed = s.trim();
            if trimmed.is_empty() {
                None
            } else {
                Some(trimmed.to_string())
            }
        }
        Err(_) => match resolved {
            Object::String(bytes, _) => {
                let s = String::from_utf8_lossy(bytes);
                let trimmed = s.trim();
                if trimmed.is_empty() {
                    None
                } else {
                    Some(trimmed.to_string())
                }
            }
            _ => None,
        },
    }
}

fn extract_info_metadata(doc: &Document) -> BTreeMap<String, String> {
    let mut out = BTreeMap::new();
    let info_dict = match doc.trailer.get(b"Info") {
        Ok(Object::Reference(r)) => doc.get_dictionary(*r).ok(),
        Ok(Object::Dictionary(d)) => Some(d),
        _ => None,
    };
    let Some(dict) = info_dict else {
        return out;
    };

    for key in [
        "Title", "Author", "Subject", "Keywords", "Creator", "Producer",
    ] {
        if let Ok(val) = dict.get(key.as_bytes()) {
            if let Some(decoded) = decode_pdf_string_value(doc, val) {
                if key == "Keywords" {
                    let normalized: Vec<&str> = decoded
                        .split([';', ','])
                        .map(str::trim)
                        .filter(|s| !s.is_empty())
                        .collect();
                    if !normalized.is_empty() {
                        out.insert(key.to_string(), normalized.join(", "));
                    }
                } else {
                    out.insert(key.to_string(), decoded);
                }
            }
        }
    }
    out
}

#[derive(Default)]
struct StructuralAuditAccum {
    js_evidence: BTreeSet<String>,
    suspicious_actions: BTreeSet<String>,
    external_links: BTreeSet<String>,
    attachment_count: usize,
    obj_stm_count: usize,
    has_open_action: bool,
    has_xmp_metadata: bool,
    has_acro_form: bool,
    has_digital_signature: bool,
}

fn inspect_object_recursive(
    doc: &Document,
    obj: &Object,
    acc: &mut StructuralAuditAccum,
    depth: usize,
    max_depth: usize,
) {
    if depth > max_depth {
        return;
    }
    match obj {
        Object::Dictionary(dict) => inspect_dict(doc, dict, acc, depth, max_depth),
        Object::Stream(stream) => inspect_dict(doc, &stream.dict, acc, depth, max_depth),
        Object::Array(items) => {
            for item in items {
                inspect_object_recursive(doc, item, acc, depth + 1, max_depth);
            }
        }
        _ => {}
    }
}

fn inspect_dict(
    doc: &Document,
    dict: &Dictionary,
    acc: &mut StructuralAuditAccum,
    depth: usize,
    max_depth: usize,
) {
    if let Ok(t) = dict.get(b"Type").and_then(Object::as_name) {
        match t {
            b"EmbeddedFile" => acc.attachment_count += 1,
            b"Sig" => acc.has_digital_signature = true,
            b"ObjStm" => acc.obj_stm_count += 1,
            _ => {}
        }
    }

    if let Ok(s) = dict.get(b"S").and_then(Object::as_name) {
        match s {
            b"JavaScript" => {
                acc.js_evidence.insert("/JavaScript".to_string());
            }
            b"Launch" => {
                acc.suspicious_actions.insert("/Launch".to_string());
            }
            b"SubmitForm" => {
                acc.suspicious_actions.insert("/SubmitForm".to_string());
            }
            b"ImportData" => {
                acc.suspicious_actions.insert("/ImportData".to_string());
            }
            b"GoToR" => {
                acc.suspicious_actions.insert("/GoToR".to_string());
            }
            b"GoToE" => {
                acc.suspicious_actions.insert("/GoToE".to_string());
            }
            _ => {}
        }
    }

    for (key, val) in dict.iter() {
        match key.as_slice() {
            b"JavaScript" => {
                acc.js_evidence.insert("/JavaScript".to_string());
            }
            b"JS" => {
                acc.js_evidence.insert("/JS action".to_string());
            }
            b"OpenAction" => {
                acc.has_open_action = true;
            }
            b"AA" => {
                let non_empty = match val {
                    Object::Dictionary(d) => !d.is_empty(),
                    Object::Reference(r) => doc
                        .get_dictionary(*r)
                        .map(|d| !d.is_empty())
                        .unwrap_or(true),
                    _ => false,
                };
                if non_empty {
                    acc.suspicious_actions.insert("/AA".to_string());
                }
            }
            b"XFA" => {
                acc.suspicious_actions.insert("/XFA".to_string());
            }
            b"RichMedia" => {
                acc.suspicious_actions.insert("/RichMedia".to_string());
            }
            b"Metadata" => {
                acc.has_xmp_metadata = true;
            }
            b"AcroForm" => {
                acc.has_acro_form = true;
            }
            b"ByteRange" => {
                acc.has_digital_signature = true;
            }
            b"URI" => {
                if let Some(uri) = decode_pdf_string_value(doc, val) {
                    acc.external_links.insert(uri);
                }
            }
            _ => {}
        }

        // Recurse into direct sub-containers only (indirect objects are already visited in top-level loop).
        match val {
            Object::Dictionary(_) | Object::Array(_) => {
                inspect_object_recursive(doc, val, acc, depth + 1, max_depth);
            }
            _ => {}
        }
    }
}

/// Deep two-layer PDF security & structural object inspector:
/// - Layer 1: Parses full PDF object graph via `lopdf` (automatically decompressing PDF 1.5+
///   `/ObjStm` streams and decoding `#XX` hex-escaped PDF Names like `/J#61vaScript`),
///   extracts Turkish UTF-16BE metadata in the same single pass, and handles encrypted PDFs safely.
/// - Layer 2: Zero-copy raw-byte polyglot / trailing-comment scanner for unreferenced payloads.
pub fn inspect_pdf_security(
    source_bytes: &[u8],
    limits: &EngineLimits,
) -> AntResult<PdfSecurityReport> {
    if source_bytes.is_empty() {
        return Err(AntError::InvalidPdf {
            message: "Empty PDF buffer".to_string(),
        });
    }
    if source_bytes.len() > limits.max_pdf_bytes {
        return Err(AntError::InputTooLarge {
            actual_bytes: source_bytes.len(),
            max_bytes: limits.max_pdf_bytes,
        });
    }

    let probe_len = source_bytes.len().min(1024);
    if !source_bytes[..probe_len].windows(5).any(|w| w == b"%PDF-") {
        return Err(AntError::InvalidPdf {
            message: "Missing %PDF- header within first 1024 bytes".to_string(),
        });
    }

    let raw = scan_raw_indicators(source_bytes);

    let load_opts = LoadOptions {
        strict: false,
        max_decompressed_size: Some(limits.max_stream_bytes),
        ..Default::default()
    };

    let doc = match Document::load_mem_with_options(source_bytes, load_opts) {
        Ok(d) => d,
        Err(
            lopdf::Error::Decryption(_)
            | lopdf::Error::InvalidPassword
            | lopdf::Error::AlreadyEncrypted,
        ) => {
            // Gracefully report encrypted PDFs without throwing (matches `ignoreEncryption: true`).
            let mut js_evidence = BTreeSet::new();
            if raw.has_js_name {
                js_evidence.insert("/JavaScript".to_string());
            }
            if raw.has_js_action {
                js_evidence.insert("/JS action".to_string());
            }
            if raw.has_open_action && !js_evidence.is_empty() {
                js_evidence.insert("/OpenAction".to_string());
            }
            return Ok(PdfSecurityReport {
                page_count: 0,
                is_encrypted: true,
                has_embedded_javascript: !js_evidence.is_empty(),
                javascript_evidence: js_evidence.into_iter().collect(),
                attachment_count: raw.attachment_count,
                external_links: raw.external_links.into_iter().collect(),
                metadata_fields: BTreeMap::new(),
                object_count: 0,
                obj_stm_count: 0,
                suspicious_actions: Vec::new(),
                has_xmp_metadata: false,
                has_acro_form: false,
                has_digital_signature: false,
            });
        }
        Err(other) => return Err(map_lopdf_error(other)),
    };

    if doc.objects.len() > limits.max_objects {
        return Err(AntError::ObjectCountLimitExceeded {
            actual: doc.objects.len(),
            max_objects: limits.max_objects,
        });
    }

    let is_encrypted = doc.is_encrypted() || doc.trailer.get(b"Encrypt").is_ok();
    let page_count = doc.get_pages().len();
    let metadata_fields = extract_info_metadata(&doc);

    let mut acc = StructuralAuditAccum::default();
    let mut ids: Vec<ObjectId> = doc.objects.keys().copied().collect();
    ids.sort_unstable();
    for id in ids {
        if let Some(obj) = doc.objects.get(&id) {
            inspect_object_recursive(&doc, obj, &mut acc, 0, limits.max_nesting_depth);
        }
    }

    // Merge Layer 2 polyglot/raw-comment indicators cleanly.
    if raw.has_js_name {
        acc.js_evidence.insert("/JavaScript".to_string());
    }
    if raw.has_js_action {
        acc.js_evidence.insert("/JS action".to_string());
    }
    if (acc.has_open_action || raw.has_open_action) && !acc.js_evidence.is_empty() {
        acc.js_evidence.insert("/OpenAction".to_string());
    }
    for link in raw.external_links {
        acc.external_links.insert(link);
    }
    let attachment_count = acc.attachment_count.max(raw.attachment_count);
    let has_embedded_javascript = !acc.js_evidence.is_empty();

    Ok(PdfSecurityReport {
        page_count,
        is_encrypted,
        has_embedded_javascript,
        javascript_evidence: acc.js_evidence.into_iter().collect(),
        attachment_count,
        external_links: acc.external_links.into_iter().collect(),
        metadata_fields,
        object_count: doc.objects.len(),
        obj_stm_count: acc.obj_stm_count,
        suspicious_actions: acc.suspicious_actions.into_iter().collect(),
        has_xmp_metadata: acc.has_xmp_metadata,
        has_acro_form: acc.has_acro_form,
        has_digital_signature: acc.has_digital_signature,
    })
}

fn is_dangerous_action_dict(doc: &Document, obj: &Object) -> bool {
    let dict = match obj {
        Object::Dictionary(d) => d,
        Object::Reference(r) => match doc.get_dictionary(*r) {
            Ok(d) => d,
            Err(_) => return false,
        },
        _ => return false,
    };
    if dict.get(b"JS").is_ok() || dict.get(b"JavaScript").is_ok() {
        return true;
    }
    if let Ok(s) = dict.get(b"S").and_then(Object::as_name) {
        return DANGEROUS_ACTION_SUBTYPES.contains(&s);
    }
    false
}

/// Deep object-graph privacy & active-content sanitizer:
/// - Strips trailer `/Info` & all XMP `/Metadata` streams
/// - Removes Catalog `/OpenAction`, `/AA`, `/Names -> /JavaScript` & `/EmbeddedFiles`, `/AcroForm -> /XFA`
/// - Removes Page/Annotation `/AA`, `/JavaScript`, `/JS`, and dangerous `/A` actions
///   (`/JavaScript`, `/Launch`, `/SubmitForm`, `/ImportData`, `/GoToR`, `/GoToE`)
/// - Physically prunes all newly orphaned metadata/JS/attachment streams (`prune_objects`)
pub fn sanitize_pdf_security(source_bytes: &[u8], limits: &EngineLimits) -> AntResult<PdfOpOutput> {
    let original_bytes = source_bytes.len();
    let mut loaded = load_pdf_checked(source_bytes, limits)?;
    let page_count = loaded.ordered_pages.len();
    let doc = &mut loaded.doc;

    // 1. Strip trailer Info dictionary reference
    doc.trailer.remove(b"Info");

    // 2. Collect IDs of dangerous `/A` actions before mutating objects
    let dangerous_a_owners: Vec<ObjectId> = doc
        .objects
        .iter()
        .filter_map(|(&id, obj)| {
            let dict = match obj {
                Object::Dictionary(d) => d,
                Object::Stream(s) => &s.dict,
                _ => return None,
            };
            let a_val = dict.get(b"A").ok()?;
            if is_dangerous_action_dict(doc, a_val) {
                Some(id)
            } else {
                None
            }
        })
        .collect();

    // 3. Collect Catalog Names & AcroForm indirect IDs to sanitize cleanly
    let (names_id, acroform_id) = doc
        .trailer
        .get(b"Root")
        .ok()
        .and_then(|o| o.as_reference().ok())
        .and_then(|root_id| doc.get_dictionary(root_id).ok())
        .map(|cat| {
            let n = cat.get(b"Names").ok().and_then(|o| o.as_reference().ok());
            let a = cat
                .get(b"AcroForm")
                .ok()
                .and_then(|o| o.as_reference().ok());
            (n, a)
        })
        .unwrap_or((None, None));

    if let Some(nid) = names_id {
        if let Ok(names_dict) = doc.get_dictionary_mut(nid) {
            names_dict.remove(b"JavaScript");
            names_dict.remove(b"EmbeddedFiles");
        }
    }
    if let Some(aid) = acroform_id {
        if let Ok(af_dict) = doc.get_dictionary_mut(aid) {
            af_dict.remove(b"XFA");
        }
    }

    // 4. Strip active threats & metadata keys across EVERY dictionary in the object graph
    for obj in doc.objects.values_mut() {
        let dict = match obj {
            Object::Dictionary(d) => d,
            Object::Stream(s) => &mut s.dict,
            _ => continue,
        };
        dict.remove(b"Metadata");
        dict.remove(b"OpenAction");
        dict.remove(b"AA");
        dict.remove(b"JavaScript");
        dict.remove(b"JS");
        dict.remove(b"XFA");
        dict.remove(b"RichMedia");
        if let Ok(Object::Dictionary(names_inline)) = dict.get_mut(b"Names") {
            names_inline.remove(b"JavaScript");
            names_inline.remove(b"EmbeddedFiles");
        }
    }

    for owner_id in dangerous_a_owners {
        if let Some(obj) = doc.objects.get_mut(&owner_id) {
            match obj {
                Object::Dictionary(d) => {
                    d.remove(b"A");
                }
                Object::Stream(s) => {
                    s.dict.remove(b"A");
                }
                _ => {}
            }
        }
    }

    // 5. Physically delete newly unreachable Info, XMP Metadata, JS, and EmbeddedFile streams
    let (bytes, removed_orphans) = finalize_and_save(doc, false)?;
    let output_bytes = bytes.len();

    Ok(PdfOpOutput {
        bytes,
        page_count,
        original_bytes,
        output_bytes,
        deduplicated_objects: 0,
        compressed_streams: 0,
        removed_orphans,
    })
}
