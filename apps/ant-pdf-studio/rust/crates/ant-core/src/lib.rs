#![forbid(unsafe_code)]

pub mod error;
pub mod limits;
pub mod matrix;

pub use error::{AntError, AntResult};
pub use limits::EngineLimits;
pub use matrix::{BBox, Mat6};

pub const ENGINE_VERSION: &str = env!("CARGO_PKG_VERSION");
