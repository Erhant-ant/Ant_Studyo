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
        }
    }
}
