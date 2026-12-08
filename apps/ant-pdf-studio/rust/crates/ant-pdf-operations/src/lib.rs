#![forbid(unsafe_code)]

//! Platform-independent PDF object processing & binary operations engine for Ant PDF Studio.
//!
//! Covers Migration Candidate #02:
//! - Non-destructive multi-PDF merge with cross-document resource deduplication
//! - Reachable-subgraph page extraction (drops unreferenced pages/resources)
//! - Page plan rebuild (reorder, delete, duplicate with independent rotation, blank A4/A5/Letter)
//! - Stream FlateDecode compression, orphan pruning, and SHA-256 resource deduplication
//!
//! Zero browser/WASM dependencies: compiles identically on native x86_64/arm64 (future Tauri)
//! and `wasm32-unknown-unknown` (Edge/Chrome/Firefox MV3 Web Worker).

pub mod cloner;
pub mod loader;
pub mod ops;
pub mod optimizer;
pub mod security;

pub use ops::{
    extract_pages, merge_pdfs, optimize_pdf, rebuild_page_plan, BlankPageSize, MergeOptions,
    OptimizeOptions, PagePlanItem, PdfOpOutput,
};
pub use security::{inspect_pdf_security, sanitize_pdf_security, PdfSecurityReport};
