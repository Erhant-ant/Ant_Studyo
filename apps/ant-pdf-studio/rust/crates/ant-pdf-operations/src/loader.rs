use std::collections::HashSet;

use ant_core::{AntError, AntResult, EngineLimits};
use lopdf::{Document, LoadOptions, Object, ObjectId};

/// Parsed PDF document together with its cycle-checked ordered leaf page IDs
/// and the full set of `/Pages` + `/Page` node IDs in the original page tree.
pub struct LoadedPdf {
    pub doc: Document,
    pub ordered_pages: Vec<ObjectId>,
    pub page_tree_nodes: HashSet<ObjectId>,
}

/// Validates input bounds, enforces decompression-bomb limits, rejects encrypted PDFs,
/// and extracts the ordered leaf page list with strict cycle & depth protection.
pub fn load_pdf_checked(bytes: &[u8], limits: &EngineLimits) -> AntResult<LoadedPdf> {
    if bytes.is_empty() {
        return Err(AntError::InvalidPdf {
            message: "Empty PDF buffer".to_string(),
        });
    }
    if bytes.len() > limits.max_pdf_bytes {
        return Err(AntError::InputTooLarge {
            actual_bytes: bytes.len(),
            max_bytes: limits.max_pdf_bytes,
        });
    }

    // ISO 32000-1 §7.5.2: `%PDF-` header must appear within the first 1024 bytes.
    let probe_len = bytes.len().min(1024);
    if !bytes[..probe_len].windows(5).any(|w| w == b"%PDF-") {
        return Err(AntError::InvalidPdf {
            message: "Missing %PDF- header within first 1024 bytes".to_string(),
        });
    }

    let load_opts = LoadOptions {
        strict: false,
        max_decompressed_size: Some(limits.max_stream_bytes),
        ..Default::default()
    };

    let doc = Document::load_mem_with_options(bytes, load_opts).map_err(map_lopdf_error)?;

    // Reject encrypted PDFs cleanly (matches pdf-lib `ignoreEncryption: false`).
    if doc.is_encrypted() || doc.trailer.get(b"Encrypt").is_ok() {
        return Err(AntError::EncryptedPdf);
    }

    if doc.objects.len() > limits.max_objects {
        return Err(AntError::ObjectCountLimitExceeded {
            actual: doc.objects.len(),
            max_objects: limits.max_objects,
        });
    }

    let (ordered_pages, page_tree_nodes) = collect_ordered_pages(&doc, limits)?;

    Ok(LoadedPdf {
        doc,
        ordered_pages,
        page_tree_nodes,
    })
}

pub fn map_lopdf_error(err: lopdf::Error) -> AntError {
    match err {
        lopdf::Error::Decryption(_)
        | lopdf::Error::InvalidPassword
        | lopdf::Error::AlreadyEncrypted => AntError::EncryptedPdf,
        lopdf::Error::ReferenceCycle(_)
        | lopdf::Error::ReferenceLimit
        | lopdf::Error::RecursionLimit => AntError::CyclicReferenceDetected,
        lopdf::Error::Decompress(lopdf::DecompressError::MemoryLimitExceeded { limit }) => {
            AntError::InputTooLarge {
                actual_bytes: limit.saturating_add(1),
                max_bytes: limit,
            }
        }
        other => AntError::InvalidPdf {
            message: other.to_string(),
        },
    }
}

/// Walks `/Catalog -> /Pages -> /Kids` deterministically with explicit cycle detection,
/// depth limit, and max page limit.
fn collect_ordered_pages(
    doc: &Document,
    limits: &EngineLimits,
) -> AntResult<(Vec<ObjectId>, HashSet<ObjectId>)> {
    let catalog_id = doc
        .trailer
        .get(b"Root")
        .ok()
        .and_then(|obj| obj.as_reference().ok())
        .ok_or_else(|| AntError::InvalidPdf {
            message: "Missing /Root catalog reference in PDF trailer".to_string(),
        })?;

    let catalog = doc
        .get_dictionary(catalog_id)
        .map_err(|_| AntError::InvalidPdf {
            message: "Invalid /Root catalog dictionary".to_string(),
        })?;

    let pages_root_id = catalog
        .get(b"Pages")
        .ok()
        .and_then(|obj| obj.as_reference().ok())
        .ok_or_else(|| AntError::InvalidPdf {
            message: "Missing /Pages root reference in PDF catalog".to_string(),
        })?;

    let mut ordered_pages = Vec::new();
    let mut visited_nodes = HashSet::new();
    let mut active_ancestors = HashSet::new();

    walk_pages_node(
        doc,
        pages_root_id,
        0,
        limits,
        &mut active_ancestors,
        &mut visited_nodes,
        &mut ordered_pages,
    )?;

    Ok((ordered_pages, visited_nodes))
}

fn walk_pages_node(
    doc: &Document,
    node_id: ObjectId,
    depth: usize,
    limits: &EngineLimits,
    active_ancestors: &mut HashSet<ObjectId>,
    visited_nodes: &mut HashSet<ObjectId>,
    ordered_pages: &mut Vec<ObjectId>,
) -> AntResult<()> {
    if depth > limits.max_nesting_depth {
        return Err(AntError::NestingDepthExceeded {
            max_depth: limits.max_nesting_depth,
        });
    }
    if !active_ancestors.insert(node_id) {
        return Err(AntError::CyclicReferenceDetected);
    }

    let dict = match doc.get_dictionary(node_id) {
        Ok(d) => d,
        Err(_) => {
            active_ancestors.remove(&node_id);
            return Err(AntError::InvalidPdf {
                message: format!(
                    "Page tree node {} {} is not a dictionary",
                    node_id.0, node_id.1
                ),
            });
        }
    };

    visited_nodes.insert(node_id);

    let node_type = dict.get(b"Type").ok().and_then(|o| o.as_name().ok());
    let has_kids = dict.get(b"Kids").is_ok();

    if node_type == Some(b"Pages") || (node_type.is_none() && has_kids) {
        if let Ok(kids_obj) = dict.get(b"Kids") {
            let kids_arr = match kids_obj {
                Object::Array(arr) => Some(arr),
                Object::Reference(r) => doc.get_object(*r).ok().and_then(|o| o.as_array().ok()),
                _ => None,
            };
            if let Some(arr) = kids_arr {
                for kid in arr {
                    if let Ok(kid_id) = kid.as_reference() {
                        walk_pages_node(
                            doc,
                            kid_id,
                            depth + 1,
                            limits,
                            active_ancestors,
                            visited_nodes,
                            ordered_pages,
                        )?;
                    }
                }
            }
        }
    } else {
        if ordered_pages.len() >= limits.max_pages {
            active_ancestors.remove(&node_id);
            return Err(AntError::PageCountLimitExceeded {
                actual: ordered_pages.len() + 1,
                max_pages: limits.max_pages,
            });
        }
        ordered_pages.push(node_id);
    }

    active_ancestors.remove(&node_id);
    Ok(())
}
