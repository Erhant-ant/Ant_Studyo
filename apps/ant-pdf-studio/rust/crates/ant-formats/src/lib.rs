#![forbid(unsafe_code)]

//! Platform-independent format codecs for Ant PDF Studio (Migration Candidate #06):
//! - Turkish Ministry of Justice UYAP Document Format (`.udf`) single-pass ZIP + XML importer
//!   and UTF-16 offset-accurate DEFLATE ZIP exporter
//! - OOXML (`.docx`) single-pass security & structural pre-flight inspector
//!
//! Zero new external crates — reuses `ant-core`, `ant-archive`, `flate2`, `crc32fast`, `memchr`,
//! `serde`, and `serde_json`.

pub mod docx;
pub mod udf;
pub mod xml_stream;
pub mod zip_writer;

pub use docx::{inspect_docx_archive, DocxInspectReport};
pub use udf::{build_udf_archive, parse_udf_archive, PageSetupConfig, ParsedUdfOutput};
pub use zip_writer::write_single_entry_zip;
