use ant_core::{AntError, AntResult, EngineLimits};
use lopdf::{Dictionary, Document, Object, ObjectId};
use serde::{Deserialize, Serialize};

use crate::cloner::{insert_blank_page, SubgraphCopier};
use crate::loader::load_pdf_checked;
use crate::optimizer::{compress_uncompressed_streams, deduplicate_resources, finalize_and_save};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
pub enum BlankPageSize {
    #[default]
    A4,
    A5,
    Letter,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PagePlanItem {
    /// 1-based page number from original PDF, or `None` to insert a blank page.
    pub source_page: Option<u32>,
    /// Additive clockwise rotation delta in degrees (0, 90, 180, 270).
    #[serde(default)]
    pub rotate_delta: i64,
    /// Blank page size when `source_page` is `None`.
    #[serde(default)]
    pub blank_size: Option<BlankPageSize>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MergeOptions {
    #[serde(default = "default_true")]
    pub deduplicate_resources: bool,
    #[serde(default)]
    pub compress_streams: bool,
    #[serde(default)]
    pub use_object_streams: bool,
}

impl Default for MergeOptions {
    fn default() -> Self {
        Self {
            deduplicate_resources: true,
            compress_streams: false,
            use_object_streams: false,
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct OptimizeOptions {
    #[serde(default = "default_true")]
    pub deduplicate_resources: bool,
    #[serde(default = "default_true")]
    pub compress_streams: bool,
    #[serde(default = "default_true")]
    pub use_object_streams: bool,
}

impl Default for OptimizeOptions {
    fn default() -> Self {
        Self {
            deduplicate_resources: true,
            compress_streams: true,
            use_object_streams: true,
        }
    }
}

fn default_true() -> bool {
    true
}

#[derive(Debug, Clone)]
pub struct PdfOpOutput {
    pub bytes: Vec<u8>,
    pub page_count: usize,
    pub original_bytes: usize,
    pub output_bytes: usize,
    pub deduplicated_objects: usize,
    pub compressed_streams: usize,
    pub removed_orphans: usize,
}

fn init_empty_output_document(version: &str) -> (Document, ObjectId, ObjectId) {
    let mut out = Document::with_version(version);
    let pages_id = out.new_object_id();
    let catalog_id = out.new_object_id();

    let mut pages_dict = Dictionary::new();
    pages_dict.set("Type", Object::Name(b"Pages".to_vec()));
    pages_dict.set("Kids", Object::Array(Vec::new()));
    pages_dict.set("Count", Object::Integer(0));
    out.objects.insert(pages_id, Object::Dictionary(pages_dict));

    let mut catalog_dict = Dictionary::new();
    catalog_dict.set("Type", Object::Name(b"Catalog".to_vec()));
    catalog_dict.set("Pages", Object::Reference(pages_id));
    out.objects
        .insert(catalog_id, Object::Dictionary(catalog_dict));

    out.trailer.set("Root", Object::Reference(catalog_id));
    (out, pages_id, catalog_id)
}

fn attach_pages_to_root(out: &mut Document, pages_id: ObjectId, kid_ids: Vec<ObjectId>) {
    let count = kid_ids.len() as i64;
    let kids_arr: Vec<Object> = kid_ids.into_iter().map(Object::Reference).collect();
    if let Ok(pages_dict) = out.get_dictionary_mut(pages_id) {
        pages_dict.set("Kids", Object::Array(kids_arr));
        pages_dict.set("Count", Object::Integer(count));
    }
}

fn pick_higher_version<'a>(current: &'a str, candidate: &'a str) -> &'a str {
    if candidate > current {
        candidate
    } else {
        current
    }
}

/// Non-destructively merges multiple PDFs into a single verified PDF binary,
/// with optional cross-document SHA-256 resource deduplication and stream compression.
pub fn merge_pdfs(
    sources: &[&[u8]],
    options: MergeOptions,
    limits: &EngineLimits,
) -> AntResult<PdfOpOutput> {
    if sources.is_empty() {
        return Err(AntError::InvalidInput {
            message: "At least one PDF is required to merge.".to_string(),
        });
    }
    if sources.len() > limits.max_merge_inputs {
        return Err(AntError::InvalidInput {
            message: format!(
                "Merge input count ({}) exceeds limit ({})",
                sources.len(),
                limits.max_merge_inputs
            ),
        });
    }

    let original_bytes: usize = sources.iter().map(|s| s.len()).sum();
    if original_bytes > limits.max_total_merge_bytes {
        return Err(AntError::InputTooLarge {
            actual_bytes: original_bytes,
            max_bytes: limits.max_total_merge_bytes,
        });
    }

    let mut version = "1.4".to_string();
    let (mut out, pages_id, _catalog_id) = init_empty_output_document("1.7");
    let mut all_new_pages: Vec<ObjectId> = Vec::new();

    for src_bytes in sources {
        let loaded = load_pdf_checked(src_bytes, limits)?;
        version = pick_higher_version(&version, &loaded.doc.version).to_string();

        if all_new_pages.len() + loaded.ordered_pages.len() > limits.max_pages {
            return Err(AntError::PageCountLimitExceeded {
                actual: all_new_pages.len() + loaded.ordered_pages.len(),
                max_pages: limits.max_pages,
            });
        }

        let mut copier = SubgraphCopier::new(&loaded.doc, &loaded.page_tree_nodes, limits);
        for &src_page_id in &loaded.ordered_pages {
            let copied_id = copier.copy_page(src_page_id, &mut out, pages_id, 0)?;
            all_new_pages.push(copied_id);
        }
    }

    out.version = version;
    let page_count = all_new_pages.len();
    attach_pages_to_root(&mut out, pages_id, all_new_pages);

    let deduplicated_objects = if options.deduplicate_resources {
        deduplicate_resources(&mut out)
    } else {
        0
    };

    let compressed_streams = if options.compress_streams {
        compress_uncompressed_streams(&mut out)
    } else {
        0
    };

    let (bytes, removed_orphans) = finalize_and_save(&mut out, options.use_object_streams)?;
    let output_bytes = bytes.len();

    Ok(PdfOpOutput {
        bytes,
        page_count,
        original_bytes,
        output_bytes,
        deduplicated_objects,
        compressed_streams,
        removed_orphans,
    })
}

/// Non-destructively extracts the specified 1-based page numbers into a brand-new PDF,
/// copying ONLY objects reachable from the selected pages.
pub fn extract_pages(
    source: &[u8],
    one_based_pages: &[u32],
    limits: &EngineLimits,
) -> AntResult<PdfOpOutput> {
    if one_based_pages.is_empty() {
        return Err(AntError::InvalidPageSelection {
            message: "No valid pages selected for extraction.".to_string(),
        });
    }

    let original_bytes = source.len();
    let loaded = load_pdf_checked(source, limits)?;
    let total = loaded.ordered_pages.len();

    let valid_indices: Vec<usize> = one_based_pages
        .iter()
        .filter_map(|&p| {
            if p >= 1 && (p as usize) <= total {
                Some((p - 1) as usize)
            } else {
                None
            }
        })
        .collect();

    if valid_indices.is_empty() {
        return Err(AntError::InvalidPageSelection {
            message: "Selected page numbers are out of range.".to_string(),
        });
    }
    if valid_indices.len() > limits.max_pages {
        return Err(AntError::PageCountLimitExceeded {
            actual: valid_indices.len(),
            max_pages: limits.max_pages,
        });
    }

    let (mut out, pages_id, _catalog_id) = init_empty_output_document(&loaded.doc.version);
    let mut copier = SubgraphCopier::new(&loaded.doc, &loaded.page_tree_nodes, limits);
    let mut new_pages = Vec::with_capacity(valid_indices.len());

    for idx in valid_indices {
        let copied_id = copier.copy_page(loaded.ordered_pages[idx], &mut out, pages_id, 0)?;
        new_pages.push(copied_id);
    }

    let page_count = new_pages.len();
    attach_pages_to_root(&mut out, pages_id, new_pages);

    let (bytes, removed_orphans) = finalize_and_save(&mut out, false)?;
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

/// Rebuilds a brand-new PDF following an explicit ordered page plan
/// (reorder, delete, duplicate with independent rotation, rotate, insert blank A4/A5/Letter).
pub fn rebuild_page_plan(
    source: &[u8],
    plan: &[PagePlanItem],
    limits: &EngineLimits,
) -> AntResult<PdfOpOutput> {
    if plan.is_empty() {
        return Err(AntError::InvalidPageSelection {
            message: "Resulting PDF must contain at least one page.".to_string(),
        });
    }
    if plan.len() > limits.max_pages {
        return Err(AntError::PageCountLimitExceeded {
            actual: plan.len(),
            max_pages: limits.max_pages,
        });
    }

    let original_bytes = source.len();
    let loaded = load_pdf_checked(source, limits)?;
    let total = loaded.ordered_pages.len();

    let (mut out, pages_id, _catalog_id) = init_empty_output_document(&loaded.doc.version);
    let mut copier = SubgraphCopier::new(&loaded.doc, &loaded.page_tree_nodes, limits);
    let mut new_pages = Vec::with_capacity(plan.len());

    for item in plan {
        match item.source_page {
            None => {
                let blank_id = insert_blank_page(
                    &mut out,
                    pages_id,
                    item.blank_size.unwrap_or(BlankPageSize::A4),
                    item.rotate_delta,
                );
                new_pages.push(blank_id);
            }
            Some(page_num) if page_num >= 1 && (page_num as usize) <= total => {
                let src_page_id = loaded.ordered_pages[(page_num - 1) as usize];
                let copied_id =
                    copier.copy_page(src_page_id, &mut out, pages_id, item.rotate_delta)?;
                new_pages.push(copied_id);
            }
            Some(_) => {
                // Match pdfTools.ts semantics: out-of-range plan entries are skipped silently.
            }
        }
    }

    if new_pages.is_empty() {
        return Err(AntError::InvalidPageSelection {
            message: "Resulting PDF must contain at least one valid page.".to_string(),
        });
    }

    let page_count = new_pages.len();
    attach_pages_to_root(&mut out, pages_id, new_pages);

    let (bytes, removed_orphans) = finalize_and_save(&mut out, false)?;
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

/// Optimizes an existing PDF non-destructively: deduplicates identical immutable resources
/// (fonts, images, CMaps, ICC profiles), compresses uncompressed streams via FlateDecode,
/// prunes unreachable orphan objects, and optionally writes PDF 1.5+ Object Streams.
pub fn optimize_pdf(
    source: &[u8],
    options: OptimizeOptions,
    limits: &EngineLimits,
) -> AntResult<PdfOpOutput> {
    let original_bytes = source.len();
    let mut loaded = load_pdf_checked(source, limits)?;
    let page_count = loaded.ordered_pages.len();

    let deduplicated_objects = if options.deduplicate_resources {
        deduplicate_resources(&mut loaded.doc)
    } else {
        0
    };

    let compressed_streams = if options.compress_streams {
        compress_uncompressed_streams(&mut loaded.doc)
    } else {
        0
    };

    let (bytes, removed_orphans) = finalize_and_save(&mut loaded.doc, options.use_object_streams)?;
    let output_bytes = bytes.len();

    Ok(PdfOpOutput {
        bytes,
        page_count,
        original_bytes,
        output_bytes,
        deduplicated_objects,
        compressed_streams,
        removed_orphans,
    })
}
