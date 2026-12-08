use serde::{Deserialize, Serialize};

/// Defensive DoS and memory safety limits enforced on every untrusted PDF content stream.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EngineLimits {
    /// Maximum raw decompressed content stream size accepted per call (default: 32 MiB)
    pub max_stream_bytes: usize,
    /// Maximum total PDF stream tokens accepted per stream (default: 1,500,000)
    pub max_tokens: usize,
    /// Maximum total PDF operators processed per stream (default: 500,000)
    pub max_operators: usize,
    /// Maximum bracket/dict/parenthesis nesting depth (default: 64)
    pub max_nesting_depth: usize,
    /// Maximum graphics state `q` stack nesting depth (default: 128)
    pub max_graphics_stack_depth: usize,
    /// Maximum number of target excision boxes in a single request (default: 50,000)
    pub max_targets: usize,
    /// Maximum concurrent open session document handles in WASM/native registry (default: 64)
    pub max_handles: usize,
    /// Maximum single input PDF binary size accepted for container operations (default: 128 MiB)
    pub max_pdf_bytes: usize,
    /// Maximum combined input bytes across all files in a merge call (default: 256 MiB)
    pub max_total_merge_bytes: usize,
    /// Maximum number of source PDFs in a single merge call (default: 256)
    pub max_merge_inputs: usize,
    /// Maximum number of pages accepted in a single PDF operation (default: 20,000)
    pub max_pages: usize,
    /// Maximum number of indirect objects in a loaded PDF (default: 500,000)
    pub max_objects: usize,
    /// Maximum number of indexed documents per search index handle (default: 50,000)
    pub max_indexed_docs: usize,
    /// Maximum combined UTF-8 text bytes stored in a search index handle (default: 128 MiB)
    pub max_indexed_bytes: usize,
    /// Maximum query length in Unicode scalar values (default: 512)
    pub max_query_chars: usize,
}

impl Default for EngineLimits {
    fn default() -> Self {
        Self {
            max_stream_bytes: 32 * 1024 * 1024,
            max_tokens: 1_500_000,
            max_operators: 500_000,
            max_nesting_depth: 64,
            max_graphics_stack_depth: 128,
            max_targets: 50_000,
            max_handles: 64,
            max_pdf_bytes: 128 * 1024 * 1024,
            max_total_merge_bytes: 256 * 1024 * 1024,
            max_merge_inputs: 256,
            max_pages: 20_000,
            max_objects: 500_000,
            max_indexed_docs: 50_000,
            max_indexed_bytes: 128 * 1024 * 1024,
            max_query_chars: 512,
        }
    }
}
