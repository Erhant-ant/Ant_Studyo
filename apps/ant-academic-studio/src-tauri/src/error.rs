use serde::Serialize;
use thiserror::Error;

#[derive(Debug, Error)]
pub enum AppError {
    #[error("Database error: {0}")]
    Database(#[from] rusqlite::Error),

    #[error("Invalid input: {0}")]
    Validation(String),

    #[error("Security policy violation: {0}")]
    Security(String),

    #[error("Not found: {0}")]
    NotFound(String),

    #[error("Internal synchronization error")]
    LockPoisoned,

    #[error("I/O error: {0}")]
    Io(#[from] std::io::Error),

    #[error("Local AI worker error: {0}")]
    Worker(String),

    #[error("Operation cancelled: {0}")]
    Cancelled(String),
}

#[derive(Debug, Serialize)]
pub struct SerializableError {
    pub code: &'static str,
    pub message: String,
}

impl From<AppError> for SerializableError {
    fn from(value: AppError) -> Self {
        let code = match &value {
            AppError::Database(_) => "DB_ERROR",
            AppError::Validation(_) => "VALIDATION_ERROR",
            AppError::Security(_) => "SECURITY_ERROR",
            AppError::NotFound(_) => "NOT_FOUND",
            AppError::LockPoisoned => "LOCK_ERROR",
            AppError::Io(_) => "IO_ERROR",
            AppError::Worker(_) => "WORKER_ERROR",
            AppError::Cancelled(_) => "CANCELLED",
        };
        Self {
            code,
            message: value.to_string(),
        }
    }
}
