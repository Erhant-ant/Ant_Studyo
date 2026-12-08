use serde::{Deserialize, Serialize};
use thiserror::Error;

/// Structured, type-safe errors returned by all platform-independent Ant PDF Studio Rust crates.
/// Untrusted document parsing MUST return `AntError` rather than panicking.
#[derive(Debug, Error, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "code", content = "detail")]
pub enum AntError {
    #[error("Input stream size ({actual_bytes} bytes) exceeds limit ({max_bytes} bytes)")]
    InputTooLarge {
        actual_bytes: usize,
        max_bytes: usize,
    },

    #[error("Container nesting depth exceeded limit ({max_depth})")]
    NestingDepthExceeded { max_depth: usize },

    #[error("Graphics state stack depth exceeded limit ({max_depth})")]
    GraphicsStackOverflow { max_depth: usize },

    #[error("Token count exceeded limit ({max_tokens})")]
    TokenLimitExceeded { max_tokens: usize },

    #[error("Operator count exceeded limit ({max_operators})")]
    OperatorLimitExceeded { max_operators: usize },

    #[error("Target count ({actual}) exceeded limit ({max_targets})")]
    TargetLimitExceeded { actual: usize, max_targets: usize },

    #[error("Document handle limit exceeded ({max_handles})")]
    HandleLimitExceeded { max_handles: usize },

    #[error("Unknown or already disposed document handle: {handle}")]
    InvalidHandle { handle: u32 },

    #[error("Invalid request payload: {message}")]
    InvalidInput { message: String },

    #[error("PDF document is encrypted and cannot be processed without decryption")]
    EncryptedPdf,

    #[error("Malformed or unsupported PDF binary: {message}")]
    InvalidPdf { message: String },

    #[error("PDF page count ({actual}) exceeded limit ({max_pages})")]
    PageCountLimitExceeded { actual: usize, max_pages: usize },

    #[error("PDF object count ({actual}) exceeded limit ({max_objects})")]
    ObjectCountLimitExceeded { actual: usize, max_objects: usize },

    #[error("Invalid page selection: {message}")]
    InvalidPageSelection { message: String },

    #[error("Cyclic indirect reference detected in PDF object graph")]
    CyclicReferenceDetected,

    #[error("Unsafe archive entry path rejected: \"{path}\"")]
    UnsafeArchivePath { path: String },

    #[error("Archive rejected (possible zip bomb): {message}")]
    ZipBombDetected { message: String },

    #[error("Malformed or unsupported archive: {message}")]
    InvalidArchive { message: String },

    #[error("XML entity expansion / XXE declaration rejected in archive entry \"{entry}\"")]
    XmlEntityBombDetected { entry: String },
}

pub type AntResult<T> = Result<T, AntError>;
