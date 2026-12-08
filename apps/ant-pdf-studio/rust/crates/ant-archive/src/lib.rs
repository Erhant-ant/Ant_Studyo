#![forbid(unsafe_code)]

//! Platform-independent binary ZIP security auditor, bounded Deflate extractor, and XML XXE guard
//! for Ant PDF Studio (Migration Candidate #04).
//!
//! Zero new external crate dependencies — reuses `flate2` (`miniz_oxide`), `crc32fast`, and `memchr`.
//! Defends against:
//! - Pre-parse entry-count DoS floods (`max_entries` checked before allocation)
//! - Path traversal, absolute paths, drive prefixes, null bytes, control chars, Windows device names
//! - Overlapping local ZIP payload ranges (`zbsm.zip`-style non-recursive bombs)
//! - Spoofed-header Zip Bombs (constant 16 KiB streaming Deflate decompression & CRC-32 audit)
//! - XML `<!ENTITY` / Billion Laughs XXE declarations inside OOXML/ODF/EPUB/UDF packages

pub mod path_guard;
pub mod xml_guard;
pub mod zip_guard;

pub use path_guard::{assert_safe_archive_entry_path, is_safe_archive_entry_path};
pub use xml_guard::{contains_xml_entity_decl, is_xml_like_entry};
pub use zip_guard::{
    audit_and_extract_zip, audit_zip_archive, ArchiveExtractFilter, ArchiveExtractResult,
    ExtractedEntryMeta, ZipAuditSummary, ZipGuardLimits,
};
