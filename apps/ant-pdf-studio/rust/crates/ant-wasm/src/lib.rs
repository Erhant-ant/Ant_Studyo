#![forbid(unsafe_code)]

use std::cell::RefCell;
use std::collections::HashMap;

use ant_archive::{
    audit_and_extract_zip, audit_zip_archive, ArchiveExtractFilter, ExtractedEntryMeta,
    ZipAuditSummary, ZipGuardLimits,
};
use ant_core::{AntError, EngineLimits, ENGINE_VERSION};
use ant_formats::{build_udf_archive, inspect_docx_archive, parse_udf_archive};
use ant_pdf_content::{
    analyze_content_stream, excise_text_operators, ExciseTarget, TargetExciseOutcome,
    XObjectInvocation,
};
use ant_pdf_operations::{
    extract_pages, inspect_pdf_security, merge_pdfs, optimize_pdf, rebuild_page_plan,
    sanitize_pdf_security, MergeOptions, OptimizeOptions, PagePlanItem, PdfOpOutput,
};
use ant_search::{IndexDocInput, SearchIndex, SearchQueryOptions};
use serde::Serialize;
use wasm_bindgen::prelude::*;

struct StoredDocument {
    /// Page number (1-based) -> list of raw decompressed content streams for that page
    page_streams: HashMap<u32, Vec<Vec<u8>>>,
    total_bytes: usize,
}

struct RegistryState {
    next_handle: u32,
    docs: HashMap<u32, StoredDocument>,
    search_indexes: HashMap<u32, SearchIndex>,
    total_operations: u64,
    limits: EngineLimits,
}

impl Default for RegistryState {
    fn default() -> Self {
        Self {
            next_handle: 1,
            docs: HashMap::new(),
            search_indexes: HashMap::new(),
            total_operations: 0,
            limits: EngineLimits::default(),
        }
    }
}

thread_local! {
    static REGISTRY: RefCell<RegistryState> = RefCell::new(RegistryState::default());
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct EngineInfoPayload {
    engine: &'static str,
    version: &'static str,
    capabilities: Vec<&'static str>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct MemoryStatsPayload {
    open_handles: usize,
    stored_stream_bytes: usize,
    total_operations: u64,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct ExciseMetadataPayload {
    total_excised: usize,
    partial_tj_splits: usize,
    target_outcomes: Vec<TargetExciseOutcome>,
    xobject_invocations: Vec<XObjectInvocation>,
    rewritten_byte_len: usize,
}

/// Binary-safe WASM return envelope: keeps rewritten PDF bytes in raw linear memory (`Uint8Array`)
/// while carrying only compact structured diagnostics as JSON (ZERO Base64 / JSON byte encoding!).
#[wasm_bindgen]
pub struct WasmExciseOutput {
    rewritten: Vec<u8>,
    metadata_json: String,
}

#[wasm_bindgen]
impl WasmExciseOutput {
    /// Consumes and returns the rewritten raw bytes directly as a JS `Uint8Array`.
    #[wasm_bindgen(js_name = takeBytes)]
    pub fn take_bytes(&mut self) -> Vec<u8> {
        std::mem::take(&mut self.rewritten)
    }

    #[wasm_bindgen(getter, js_name = metadataJson)]
    pub fn metadata_json(&self) -> String {
        self.metadata_json.clone()
    }
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct PdfOpMetadataPayload {
    page_count: usize,
    original_bytes: usize,
    output_bytes: usize,
    deduplicated_objects: usize,
    compressed_streams: usize,
    removed_orphans: usize,
}

/// Binary-safe WASM return envelope for PDF container operations (merge, split, reorder, optimize).
#[wasm_bindgen]
pub struct WasmPdfOpOutput {
    output: Vec<u8>,
    metadata_json: String,
}

#[wasm_bindgen]
impl WasmPdfOpOutput {
    #[wasm_bindgen(js_name = takeBytes)]
    pub fn take_bytes(&mut self) -> Vec<u8> {
        std::mem::take(&mut self.output)
    }

    #[wasm_bindgen(getter, js_name = metadataJson)]
    pub fn metadata_json(&self) -> String {
        self.metadata_json.clone()
    }
}

fn wrap_pdf_op_output(res: PdfOpOutput) -> Result<WasmPdfOpOutput, JsValue> {
    let meta = PdfOpMetadataPayload {
        page_count: res.page_count,
        original_bytes: res.original_bytes,
        output_bytes: res.output_bytes,
        deduplicated_objects: res.deduplicated_objects,
        compressed_streams: res.compressed_streams,
        removed_orphans: res.removed_orphans,
    };
    let metadata_json = serde_json::to_string(&meta).map_err(|e| {
        to_js_err(AntError::InvalidInput {
            message: e.to_string(),
        })
    })?;
    Ok(WasmPdfOpOutput {
        output: res.bytes,
        metadata_json,
    })
}

fn to_js_err(err: AntError) -> JsValue {
    let serialized = serde_json::to_string(&err).unwrap_or_else(|_| err.to_string());
    JsValue::from_str(&serialized)
}

#[wasm_bindgen(js_name = engineInfoJson)]
pub fn engine_info_json() -> String {
    let info = EngineInfoPayload {
        engine: "ant-pdf-content-rust-wasm",
        version: ENGINE_VERSION,
        capabilities: vec![
            "content-stream-tokenize",
            "content-stream-analyze",
            "content-stream-excise",
            "surgical-sub-tj-split",
            "graphics-text-state-tracking",
            "xobject-diagnostics",
            "session-document-handles",
            "pdf-merge",
            "pdf-extract-pages",
            "pdf-rebuild-page-plan",
            "pdf-optimize-dedup-compress",
            "turkish-trigram-search-index",
            "zip-security-audit",
            "bounded-deflate-extract",
            "xml-entity-guard",
            "pdf-structural-security-inspect",
            "pdf-deep-action-sanitize",
            "uyap-udf-import",
            "uyap-udf-export",
            "docx-structural-preflight",
        ],
    };
    serde_json::to_string(&info).unwrap_or_else(|_| "{}".to_string())
}

#[wasm_bindgen(js_name = memoryStatsJson)]
pub fn memory_stats_json() -> String {
    REGISTRY.with(|cell| {
        let st = cell.borrow();
        let stored_stream_bytes: usize = st.docs.values().map(|d| d.total_bytes).sum::<usize>()
            + st.search_indexes
                .values()
                .map(|idx| idx.stats().indexed_text_bytes)
                .sum::<usize>();
        let payload = MemoryStatsPayload {
            open_handles: st.docs.len() + st.search_indexes.len(),
            stored_stream_bytes,
            total_operations: st.total_operations,
        };
        serde_json::to_string(&payload).unwrap_or_else(|_| "{}".to_string())
    })
}

/// Allocates a new session document handle so page streams can be cached in WASM memory
/// across repeated edits without re-transferring untouched streams.
#[wasm_bindgen(js_name = openDocument)]
pub fn open_document() -> Result<u32, JsValue> {
    REGISTRY.with(|cell| {
        let mut st = cell.borrow_mut();
        if st.docs.len() >= st.limits.max_handles {
            return Err(to_js_err(AntError::HandleLimitExceeded {
                max_handles: st.limits.max_handles,
            }));
        }
        let handle = st.next_handle;
        st.next_handle = st.next_handle.wrapping_add(1).max(1);
        st.docs.insert(
            handle,
            StoredDocument {
                page_streams: HashMap::new(),
                total_bytes: 0,
            },
        );
        Ok(handle)
    })
}

/// Registers a raw decompressed page content stream under an open document handle.
#[wasm_bindgen(js_name = registerPageStream)]
pub fn register_page_stream(
    handle: u32,
    page_number: u32,
    stream_bytes: &[u8],
) -> Result<u32, JsValue> {
    REGISTRY.with(|cell| {
        let mut st = cell.borrow_mut();
        let max_bytes = st.limits.max_stream_bytes;
        if stream_bytes.len() > max_bytes {
            return Err(to_js_err(AntError::InputTooLarge {
                actual_bytes: stream_bytes.len(),
                max_bytes,
            }));
        }
        let doc = st
            .docs
            .get_mut(&handle)
            .ok_or_else(|| to_js_err(AntError::InvalidHandle { handle }))?;
        let entry = doc.page_streams.entry(page_number).or_default();
        let idx = entry.len() as u32;
        doc.total_bytes = doc.total_bytes.saturating_add(stream_bytes.len());
        entry.push(stream_bytes.to_vec());
        Ok(idx)
    })
}

/// Clears cached page streams for a specific page on an open document handle (e.g. after save/reload).
#[wasm_bindgen(js_name = clearPageStreams)]
pub fn clear_page_streams(handle: u32, page_number: u32) -> Result<(), JsValue> {
    REGISTRY.with(|cell| {
        let mut st = cell.borrow_mut();
        let doc = st
            .docs
            .get_mut(&handle)
            .ok_or_else(|| to_js_err(AntError::InvalidHandle { handle }))?;
        if let Some(removed) = doc.page_streams.remove(&page_number) {
            let freed: usize = removed.iter().map(|v| v.len()).sum();
            doc.total_bytes = doc.total_bytes.saturating_sub(freed);
        }
        Ok(())
    })
}

/// Explicitly frees an open document handle and releases all cached Rust allocations.
#[wasm_bindgen(js_name = closeDocument)]
pub fn close_document(handle: u32) -> bool {
    REGISTRY.with(|cell| cell.borrow_mut().docs.remove(&handle).is_some())
}

/// Frees ALL document & search index handles (used during worker reset / disposal).
#[wasm_bindgen(js_name = disposeAllDocuments)]
pub fn dispose_all_documents() {
    REGISTRY.with(|cell| {
        let mut st = cell.borrow_mut();
        st.docs.clear();
        st.search_indexes.clear();
    });
}

/// Analyzes a raw PDF content stream byte slice directly from WASM linear memory.
#[wasm_bindgen(js_name = analyzeStreamBytes)]
pub fn analyze_stream_bytes(stream_bytes: &[u8]) -> Result<String, JsValue> {
    let limits = REGISTRY.with(|c| {
        let mut st = c.borrow_mut();
        st.total_operations += 1;
        st.limits
    });
    let analysis = analyze_content_stream(stream_bytes, &limits).map_err(to_js_err)?;
    serde_json::to_string(&analysis).map_err(|e| {
        to_js_err(AntError::InvalidInput {
            message: e.to_string(),
        })
    })
}

/// Surgically excises targeted text operators from a raw PDF content stream byte slice.
#[wasm_bindgen(js_name = exciseStreamBytes)]
pub fn excise_stream_bytes(
    stream_bytes: &[u8],
    targets_json: &str,
) -> Result<WasmExciseOutput, JsValue> {
    let targets: Vec<ExciseTarget> = serde_json::from_str(targets_json).map_err(|e| {
        to_js_err(AntError::InvalidInput {
            message: format!("Invalid targets JSON: {e}"),
        })
    })?;
    let limits = REGISTRY.with(|c| {
        let mut st = c.borrow_mut();
        st.total_operations += 1;
        st.limits
    });
    let res = excise_text_operators(stream_bytes, &targets, &limits).map_err(to_js_err)?;
    let meta = ExciseMetadataPayload {
        total_excised: res.total_excised,
        partial_tj_splits: res.partial_tj_splits,
        target_outcomes: res.target_outcomes,
        xobject_invocations: res.xobject_invocations,
        rewritten_byte_len: res.rewritten.len(),
    };
    let metadata_json = serde_json::to_string(&meta).map_err(|e| {
        to_js_err(AntError::InvalidInput {
            message: e.to_string(),
        })
    })?;
    Ok(WasmExciseOutput {
        rewritten: res.rewritten,
        metadata_json,
    })
}

/// Executes targeted operator excision directly against a cached page stream stored in WASM memory
/// (avoids re-transferring raw page stream bytes across JS <-> WASM on repeated edits!).
#[wasm_bindgen(js_name = exciseRegisteredStream)]
pub fn excise_registered_stream(
    handle: u32,
    page_number: u32,
    stream_index: u32,
    targets_json: &str,
) -> Result<WasmExciseOutput, JsValue> {
    let targets: Vec<ExciseTarget> = serde_json::from_str(targets_json).map_err(|e| {
        to_js_err(AntError::InvalidInput {
            message: format!("Invalid targets JSON: {e}"),
        })
    })?;

    REGISTRY.with(|cell| {
        let mut st = cell.borrow_mut();
        st.total_operations += 1;
        let limits = st.limits;
        let doc = st
            .docs
            .get(&handle)
            .ok_or_else(|| to_js_err(AntError::InvalidHandle { handle }))?;
        let stream = doc
            .page_streams
            .get(&page_number)
            .and_then(|list| list.get(stream_index as usize))
            .ok_or_else(|| {
                to_js_err(AntError::InvalidInput {
                    message: format!(
                        "No registered stream at page {page_number}, index {stream_index}"
                    ),
                })
            })?;

        let res = excise_text_operators(stream, &targets, &limits).map_err(to_js_err)?;
        let meta = ExciseMetadataPayload {
            total_excised: res.total_excised,
            partial_tj_splits: res.partial_tj_splits,
            target_outcomes: res.target_outcomes,
            xobject_invocations: res.xobject_invocations,
            rewritten_byte_len: res.rewritten.len(),
        };
        let metadata_json = serde_json::to_string(&meta).map_err(|e| {
            to_js_err(AntError::InvalidInput {
                message: e.to_string(),
            })
        })?;
        Ok(WasmExciseOutput {
            rewritten: res.rewritten,
            metadata_json,
        })
    })
}

/// Merges multiple PDF documents packed contiguously in `packed_bytes` with lengths in `byte_lengths`
/// (ZERO Base64 / JSON byte encoding).
#[wasm_bindgen(js_name = mergePdfsWasm)]
pub fn merge_pdfs_wasm(
    packed_bytes: &[u8],
    byte_lengths: &[u32],
    options_json: &str,
) -> Result<WasmPdfOpOutput, JsValue> {
    let options: MergeOptions = if options_json.trim().is_empty() {
        MergeOptions::default()
    } else {
        serde_json::from_str(options_json).map_err(|e| {
            to_js_err(AntError::InvalidInput {
                message: format!("Invalid merge options JSON: {e}"),
            })
        })?
    };

    let mut slices: Vec<&[u8]> = Vec::with_capacity(byte_lengths.len());
    let mut offset = 0usize;
    for &len_u32 in byte_lengths {
        let len = len_u32 as usize;
        let end = offset.checked_add(len).ok_or_else(|| {
            to_js_err(AntError::InvalidInput {
                message: "Packed PDF byte length overflow".to_string(),
            })
        })?;
        if end > packed_bytes.len() {
            return Err(to_js_err(AntError::InvalidInput {
                message: format!(
                    "Packed PDF slice {offset}..{end} exceeds buffer length {}",
                    packed_bytes.len()
                ),
            }));
        }
        slices.push(&packed_bytes[offset..end]);
        offset = end;
    }

    let limits = REGISTRY.with(|c| {
        let mut st = c.borrow_mut();
        st.total_operations += 1;
        st.limits
    });

    let res = merge_pdfs(&slices, options, &limits).map_err(to_js_err)?;
    wrap_pdf_op_output(res)
}

/// Extracts the specified 1-based page numbers into a new verified PDF binary.
#[wasm_bindgen(js_name = extractPagesWasm)]
pub fn extract_pages_wasm(
    source_bytes: &[u8],
    one_based_pages: &[u32],
) -> Result<WasmPdfOpOutput, JsValue> {
    let limits = REGISTRY.with(|c| {
        let mut st = c.borrow_mut();
        st.total_operations += 1;
        st.limits
    });
    let res = extract_pages(source_bytes, one_based_pages, &limits).map_err(to_js_err)?;
    wrap_pdf_op_output(res)
}

/// Rebuilds a PDF according to an ordered page plan (reorder, delete, duplicate, rotate, blank pages).
#[wasm_bindgen(js_name = rebuildPagePlanWasm)]
pub fn rebuild_page_plan_wasm(
    source_bytes: &[u8],
    plan_json: &str,
) -> Result<WasmPdfOpOutput, JsValue> {
    let plan: Vec<PagePlanItem> = serde_json::from_str(plan_json).map_err(|e| {
        to_js_err(AntError::InvalidInput {
            message: format!("Invalid page plan JSON: {e}"),
        })
    })?;
    let limits = REGISTRY.with(|c| {
        let mut st = c.borrow_mut();
        st.total_operations += 1;
        st.limits
    });
    let res = rebuild_page_plan(source_bytes, &plan, &limits).map_err(to_js_err)?;
    wrap_pdf_op_output(res)
}

/// Optimizes a PDF binary via SHA-256 resource deduplication, FlateDecode compression,
/// orphan object pruning, and optional PDF 1.5+ Object Streams.
#[wasm_bindgen(js_name = optimizePdfWasm)]
pub fn optimize_pdf_wasm(
    source_bytes: &[u8],
    options_json: &str,
) -> Result<WasmPdfOpOutput, JsValue> {
    let options: OptimizeOptions = if options_json.trim().is_empty() {
        OptimizeOptions::default()
    } else {
        serde_json::from_str(options_json).map_err(|e| {
            to_js_err(AntError::InvalidInput {
                message: format!("Invalid optimize options JSON: {e}"),
            })
        })?
    };
    let limits = REGISTRY.with(|c| {
        let mut st = c.borrow_mut();
        st.total_operations += 1;
        st.limits
    });
    let res = optimize_pdf(source_bytes, options, &limits).map_err(to_js_err)?;
    wrap_pdf_op_output(res)
}

/// Performs deep structural PDF security & object-graph inspection (decompressing `/ObjStm`
/// streams, decoding `#XX` hex-escaped names, reading Turkish UTF-16BE metadata in a single pass,
/// plus zero-copy raw-byte polyglot scanning).
#[wasm_bindgen(js_name = inspectPdfSecurityWasm)]
pub fn inspect_pdf_security_wasm(source_bytes: &[u8]) -> Result<String, JsValue> {
    let limits = REGISTRY.with(|c| {
        let mut st = c.borrow_mut();
        st.total_operations += 1;
        st.limits
    });
    let report = inspect_pdf_security(source_bytes, &limits).map_err(to_js_err)?;
    serde_json::to_string(&report).map_err(|e| {
        to_js_err(AntError::InvalidInput {
            message: e.to_string(),
        })
    })
}

/// Deeply sanitizes identifying metadata, XMP streams, Catalog/Page/Annotation `/AA`,
/// `/OpenAction`, `/JavaScript`, `/Launch`, `/SubmitForm`, `/EmbeddedFiles`, and `/XFA`,
/// pruning newly unreachable objects.
#[wasm_bindgen(js_name = sanitizePdfSecurityWasm)]
pub fn sanitize_pdf_security_wasm(source_bytes: &[u8]) -> Result<WasmPdfOpOutput, JsValue> {
    let limits = REGISTRY.with(|c| {
        let mut st = c.borrow_mut();
        st.total_operations += 1;
        st.limits
    });
    let res = sanitize_pdf_security(source_bytes, &limits).map_err(to_js_err)?;
    wrap_pdf_op_output(res)
}

/// Allocates a new persistent inverted-trigram search index handle in WASM memory.
#[wasm_bindgen(js_name = createSearchIndex)]
pub fn create_search_index() -> Result<u32, JsValue> {
    REGISTRY.with(|cell| {
        let mut st = cell.borrow_mut();
        if st.docs.len() + st.search_indexes.len() >= st.limits.max_handles {
            return Err(to_js_err(AntError::HandleLimitExceeded {
                max_handles: st.limits.max_handles,
            }));
        }
        let handle = st.next_handle;
        st.next_handle = st.next_handle.wrapping_add(1).max(1);
        st.search_indexes.insert(handle, SearchIndex::new());
        Ok(handle)
    })
}

/// Incrementally upserts documents (JSON array of `IndexDocInput`) into a search index handle.
#[wasm_bindgen(js_name = upsertSearchDocs)]
pub fn upsert_search_docs(handle: u32, docs_json: &str) -> Result<String, JsValue> {
    let inputs: Vec<IndexDocInput> = serde_json::from_str(docs_json).map_err(|e| {
        to_js_err(AntError::InvalidInput {
            message: format!("Invalid search docs JSON: {e}"),
        })
    })?;
    REGISTRY.with(|cell| {
        let mut st = cell.borrow_mut();
        st.total_operations += 1;
        let limits = st.limits;
        let idx = st
            .search_indexes
            .get_mut(&handle)
            .ok_or_else(|| to_js_err(AntError::InvalidHandle { handle }))?;
        let stats = idx.upsert_documents(inputs, &limits).map_err(to_js_err)?;
        serde_json::to_string(&stats).map_err(|e| {
            to_js_err(AntError::InvalidInput {
                message: e.to_string(),
            })
        })
    })
}

/// Removes a single document by ID from a persistent search index handle.
#[wasm_bindgen(js_name = removeSearchDoc)]
pub fn remove_search_doc(handle: u32, doc_id: &str) -> Result<bool, JsValue> {
    REGISTRY.with(|cell| {
        let mut st = cell.borrow_mut();
        st.total_operations += 1;
        let idx = st
            .search_indexes
            .get_mut(&handle)
            .ok_or_else(|| to_js_err(AntError::InvalidHandle { handle }))?;
        Ok(idx.remove_document(doc_id))
    })
}

/// Clears all documents and trigram postings inside a persistent search index handle.
#[wasm_bindgen(js_name = clearSearchIndex)]
pub fn clear_search_index(handle: u32) -> Result<(), JsValue> {
    REGISTRY.with(|cell| {
        let mut st = cell.borrow_mut();
        st.total_operations += 1;
        let idx = st
            .search_indexes
            .get_mut(&handle)
            .ok_or_else(|| to_js_err(AntError::InvalidHandle { handle }))?;
        idx.clear();
        Ok(())
    })
}

/// Queries a persistent search index handle with a compact `SearchQueryOptions` JSON string.
/// Zero corpus bytes cross JS <-> WASM during search!
#[wasm_bindgen(js_name = querySearchIndex)]
pub fn query_search_index(handle: u32, query_json: &str) -> Result<String, JsValue> {
    let opts: SearchQueryOptions = serde_json::from_str(query_json).map_err(|e| {
        to_js_err(AntError::InvalidInput {
            message: format!("Invalid search query JSON: {e}"),
        })
    })?;
    REGISTRY.with(|cell| {
        let mut st = cell.borrow_mut();
        st.total_operations += 1;
        let limits = st.limits;
        let idx = st
            .search_indexes
            .get(&handle)
            .ok_or_else(|| to_js_err(AntError::InvalidHandle { handle }))?;
        let hits = idx.search(&opts, &limits).map_err(to_js_err)?;
        serde_json::to_string(&hits).map_err(|e| {
            to_js_err(AntError::InvalidInput {
                message: e.to_string(),
            })
        })
    })
}

/// Explicitly frees a search index handle and all indexed text/trigram RAM.
#[wasm_bindgen(js_name = closeSearchIndex)]
pub fn close_search_index(handle: u32) -> bool {
    REGISTRY.with(|cell| cell.borrow_mut().search_indexes.remove(&handle).is_some())
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct ArchiveExtractMetadataPayload {
    audit: ZipAuditSummary,
    extracted_meta: Vec<ExtractedEntryMeta>,
}

/// Binary-safe WASM return envelope for single-pass ZIP audit + bounded extraction.
#[wasm_bindgen]
pub struct WasmArchiveExtractOutput {
    packed_bytes: Vec<u8>,
    metadata_json: String,
}

#[wasm_bindgen]
impl WasmArchiveExtractOutput {
    #[wasm_bindgen(js_name = takeBytes)]
    pub fn take_bytes(&mut self) -> Vec<u8> {
        std::mem::take(&mut self.packed_bytes)
    }

    #[wasm_bindgen(getter, js_name = metadataJson)]
    pub fn metadata_json(&self) -> String {
        self.metadata_json.clone()
    }
}

/// Audits a ZIP archive strictly in Rust/WASM (EOCD/CD bounds, path traversal, overlapping
/// ranges, streaming real Deflate zip-bomb verification, CRC-32, and XML `<!ENTITY` guard).
#[wasm_bindgen(js_name = auditZipWasm)]
pub fn audit_zip_wasm(archive_bytes: &[u8], limits_json: &str) -> Result<String, JsValue> {
    let limits: ZipGuardLimits = if limits_json.trim().is_empty() {
        ZipGuardLimits::default()
    } else {
        serde_json::from_str(limits_json).map_err(|e| {
            to_js_err(AntError::InvalidInput {
                message: format!("Invalid ZipGuardLimits JSON: {e}"),
            })
        })?
    };
    REGISTRY.with(|c| {
        c.borrow_mut().total_operations += 1;
    });
    let summary = audit_zip_archive(archive_bytes, &limits).map_err(to_js_err)?;
    serde_json::to_string(&summary).map_err(|e| {
        to_js_err(AntError::InvalidInput {
            message: e.to_string(),
        })
    })
}

/// Single-pass security audit + bounded extraction of matching ZIP entries into raw binary bytes.
#[wasm_bindgen(js_name = extractZipEntriesWasm)]
pub fn extract_zip_entries_wasm(
    archive_bytes: &[u8],
    filter_json: &str,
    limits_json: &str,
) -> Result<WasmArchiveExtractOutput, JsValue> {
    let filter: ArchiveExtractFilter = if filter_json.trim().is_empty() {
        ArchiveExtractFilter::default()
    } else {
        serde_json::from_str(filter_json).map_err(|e| {
            to_js_err(AntError::InvalidInput {
                message: format!("Invalid ArchiveExtractFilter JSON: {e}"),
            })
        })?
    };
    let limits: ZipGuardLimits = if limits_json.trim().is_empty() {
        ZipGuardLimits::default()
    } else {
        serde_json::from_str(limits_json).map_err(|e| {
            to_js_err(AntError::InvalidInput {
                message: format!("Invalid ZipGuardLimits JSON: {e}"),
            })
        })?
    };
    REGISTRY.with(|c| {
        c.borrow_mut().total_operations += 1;
    });
    let res = audit_and_extract_zip(archive_bytes, &filter, &limits).map_err(to_js_err)?;
    let meta = ArchiveExtractMetadataPayload {
        audit: res.audit,
        extracted_meta: res.extracted_meta,
    };
    let metadata_json = serde_json::to_string(&meta).map_err(|e| {
        to_js_err(AntError::InvalidInput {
            message: e.to_string(),
        })
    })?;
    Ok(WasmArchiveExtractOutput {
        packed_bytes: res.packed_bytes,
        metadata_json,
    })
}

/// Single-pass Turkish UYAP `.udf` archive security audit + streaming XML parse + UTF-16 offset render.
#[wasm_bindgen(js_name = parseUdfWasm)]
pub fn parse_udf_wasm(archive_bytes: &[u8], limits_json: &str) -> Result<String, JsValue> {
    let limits: ZipGuardLimits = if limits_json.trim().is_empty() {
        ZipGuardLimits::default()
    } else {
        serde_json::from_str(limits_json).map_err(|e| {
            to_js_err(AntError::InvalidInput {
                message: format!("Invalid ZipGuardLimits JSON: {e}"),
            })
        })?
    };
    REGISTRY.with(|c| {
        c.borrow_mut().total_operations += 1;
    });
    let parsed = parse_udf_archive(archive_bytes, &limits).map_err(to_js_err)?;
    serde_json::to_string(&parsed).map_err(|e| {
        to_js_err(AntError::InvalidInput {
            message: e.to_string(),
        })
    })
}

/// Serializes Tiptap JSON + PageSetupConfig directly into a DEFLATE-compressed UYAP `.udf` archive.
#[wasm_bindgen(js_name = buildUdfWasm)]
pub fn build_udf_wasm(doc_json: &str, page_setup_json: &str) -> Result<Vec<u8>, JsValue> {
    REGISTRY.with(|c| {
        c.borrow_mut().total_operations += 1;
    });
    build_udf_archive(doc_json, page_setup_json).map_err(to_js_err)
}

/// Single-pass OOXML `.docx` ZIP security audit + structural pre-flight (VBA, SmartArt, Comments, Track Changes, VML).
#[wasm_bindgen(js_name = inspectDocxWasm)]
pub fn inspect_docx_wasm(archive_bytes: &[u8], limits_json: &str) -> Result<String, JsValue> {
    let limits: ZipGuardLimits = if limits_json.trim().is_empty() {
        ZipGuardLimits::default()
    } else {
        serde_json::from_str(limits_json).map_err(|e| {
            to_js_err(AntError::InvalidInput {
                message: format!("Invalid ZipGuardLimits JSON: {e}"),
            })
        })?
    };
    REGISTRY.with(|c| {
        c.borrow_mut().total_operations += 1;
    });
    let report = inspect_docx_archive(archive_bytes, &limits).map_err(to_js_err)?;
    serde_json::to_string(&report).map_err(|e| {
        to_js_err(AntError::InvalidInput {
            message: e.to_string(),
        })
    })
}
