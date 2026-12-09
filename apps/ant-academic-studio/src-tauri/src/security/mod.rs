use crate::error::AppError;
use std::path::{Component, Path, PathBuf};

const WINDOWS_RESERVED_NAMES: &[&str] = &[
    "CON", "PRN", "AUX", "NUL", "COM1", "COM2", "COM3", "COM4", "COM5", "COM6", "COM7", "COM8",
    "COM9", "LPT1", "LPT2", "LPT3", "LPT4", "LPT5", "LPT6", "LPT7", "LPT8", "LPT9",
];

/// Validates that `relative_or_child` stays strictly within `root` without traversal,
/// null bytes, absolute prefixes, or Windows reserved device names.
pub fn validate_confined_path(root: &Path, candidate: &Path) -> Result<PathBuf, AppError> {
    let raw = candidate.to_string_lossy();
    if raw.contains('\0') {
        return Err(AppError::Security(
            "Null byte detected in file path".to_string(),
        ));
    }

    if candidate.is_absolute() {
        return Err(AppError::Security(
            "Absolute paths are not permitted inside confined workspace".to_string(),
        ));
    }

    let mut clean_rel = PathBuf::new();
    for component in candidate.components() {
        match component {
            Component::Normal(part) => {
                let text = part.to_string_lossy();
                let stem = text
                    .split('.')
                    .next()
                    .unwrap_or_default()
                    .to_ascii_uppercase();
                if WINDOWS_RESERVED_NAMES.contains(&stem.as_str()) {
                    return Err(AppError::Security(format!(
                        "Reserved Windows device name is not permitted: {text}"
                    )));
                }
                clean_rel.push(part);
            }
            Component::CurDir => {}
            Component::ParentDir | Component::RootDir | Component::Prefix(_) => {
                return Err(AppError::Security(
                    "Path traversal component rejected".to_string(),
                ));
            }
        }
    }

    if clean_rel.as_os_str().is_empty() {
        return Err(AppError::Validation("Empty path is not allowed".to_string()));
    }

    let canonical_root = root.canonicalize()?;
    let joined = canonical_root.join(&clean_rel);

    if joined.exists() {
        let canonical_target = joined.canonicalize()?;
        if !canonical_target.starts_with(&canonical_root) {
            return Err(AppError::Security(
                "Resolved path escapes workspace root".to_string(),
            ));
        }
        Ok(canonical_target)
    } else {
        if !joined.starts_with(&canonical_root) {
            return Err(AppError::Security(
                "Target path escapes workspace root".to_string(),
            ));
        }
        Ok(joined)
    }
}

/// Enforces the non-negotiable local-first rule that Ollama calls are strictly limited
/// to localhost / loopback port 11434 (zero external hosts, zero credential injection).
pub fn validate_loopback_ollama_url(raw_url: &str) -> Result<String, AppError> {
    let trimmed = raw_url.trim().trim_end_matches('/');
    match trimmed {
        "http://127.0.0.1:11434" | "http://localhost:11434" => Ok(trimmed.to_string()),
        _ => Err(AppError::Security(
            "Ollama endpoint must be strictly http://127.0.0.1:11434 or http://localhost:11434"
                .to_string(),
        )),
    }
}

/// Converts arbitrary user search text into a safe, injection-proof SQLite FTS5 query
/// by isolating alphanumeric/Unicode tokens and escaping double quotes.
pub fn sanitize_fts5_query(raw: &str) -> String {
    let tokens: Vec<String> = raw
        .split_whitespace()
        .filter_map(|token| {
            let cleaned: String = token
                .chars()
                .filter(|c| c.is_alphanumeric() || *c == '-' || *c == '_')
                .collect();
            if cleaned.is_empty() {
                None
            } else {
                Some(format!("\"{}\"*", cleaned.replace('"', "")))
            }
        })
        .collect();

    tokens.join(" AND ")
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::tempdir;

    #[test]
    fn accepts_safe_confined_path() {
        let dir = tempdir().expect("tempdir");
        let resolved =
            validate_confined_path(dir.path(), Path::new("drafts/tez_bolum1.md")).expect("valid");
        assert!(resolved.ends_with(Path::new("drafts").join("tez_bolum1.md")));
    }

    #[test]
    fn rejects_path_traversal_and_reserved_names() {
        let dir = tempdir().expect("tempdir");
        assert!(validate_confined_path(dir.path(), Path::new("../secret.txt")).is_err());
        assert!(validate_confined_path(dir.path(), Path::new("sub/../../escape.txt")).is_err());
        assert!(validate_confined_path(dir.path(), Path::new("CON.txt")).is_err());
        assert!(validate_confined_path(dir.path(), Path::new("bad\0name.txt")).is_err());
        assert!(validate_confined_path(dir.path(), Path::new(r"C:\Windows\System32\cmd.exe")).is_err());
        assert!(validate_confined_path(dir.path(), Path::new(r"\\evil-server\share\doc.docx")).is_err());
    }

    #[test]
    fn enforces_loopback_ollama_only() {
        assert_eq!(
            validate_loopback_ollama_url("http://127.0.0.1:11434/").expect("ok"),
            "http://127.0.0.1:11434"
        );
        assert_eq!(
            validate_loopback_ollama_url("http://localhost:11434").expect("ok"),
            "http://localhost:11434"
        );
        assert!(validate_loopback_ollama_url("https://api.openai.com").is_err());
        assert!(validate_loopback_ollama_url("http://127.0.0.1:11434@evil.com").is_err());
        assert!(validate_loopback_ollama_url("http://192.168.1.5:11434").is_err());
    }

    #[test]
    fn sanitizes_fts5_injection_attempts() {
        assert_eq!(
            sanitize_fts5_query("akademik OR NOT \"DROP TABLE\" * ^"),
            "\"akademik\"* AND \"OR\"* AND \"NOT\"* AND \"DROP\"* AND \"TABLE\"*"
        );
        assert_eq!(sanitize_fts5_query("   *** :::   "), "");
    }
}
