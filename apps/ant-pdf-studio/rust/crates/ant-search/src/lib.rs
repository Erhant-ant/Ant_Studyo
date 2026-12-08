#![forbid(unsafe_code)]

//! Platform-independent Turkish-aware full-text & inverted trigram search index for Ant PDF Studio.
//!
//! Covers Migration Candidate #03:
//! - Exact Unicode NFC + Turkish `I`/`İ`/`ı`/`i` locale case folding
//! - Unicode `\p{L}\p{N}_` whole-word boundary verification
//! - Single-pass 64-bit packed trigram inverted posting index serving all 4 search modes
//!   (`turkishAware`, standard case-insensitive, `caseSensitive`, `wholeWord`) with 100% recall
//!   and exact SIMD `memchr::memmem` verification
//! - Incremental document upsert/remove/clear with explicit DoS memory bounds

pub mod index;
pub mod turkish;

pub use index::{
    IndexDocInput, IndexPageInput, SearchHitOutput, SearchIndex, SearchIndexStats,
    SearchQueryOptions, SearchSnippetOutput,
};
pub use turkish::{find_text_matches, fold_case, normalize_nfc, MatchOptions, TextMatch};
