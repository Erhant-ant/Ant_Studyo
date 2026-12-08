#![forbid(unsafe_code)]

pub mod analyzer;
pub mod rewriter;
pub mod state;
pub mod tokenizer;

pub use analyzer::{
    analyze_content_stream, StreamAnalysis, TextOperatorKind, TextOperatorSpan, XObjectInvocation,
};
pub use rewriter::{excise_text_operators, ExciseResult, ExciseTarget, TargetExciseOutcome};
pub use state::{GraphicsState, TextState};
pub use tokenizer::{tokenize_content_stream, Token, TokenKind};
