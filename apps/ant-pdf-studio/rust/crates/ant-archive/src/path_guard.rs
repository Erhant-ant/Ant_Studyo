use ant_core::{AntError, AntResult};

const WINDOWS_RESERVED_NAMES: &[&str] = &[
    "CON", "PRN", "AUX", "NUL", "COM1", "COM2", "COM3", "COM4", "COM5", "COM6", "COM7", "COM8",
    "COM9", "LPT1", "LPT2", "LPT3", "LPT4", "LPT5", "LPT6", "LPT7", "LPT8", "LPT9",
];

/// Exact Rust parity port of `src/core/security/pathGuard.ts::isSafeArchiveEntryPath`.
/// Rejects path traversal (`..`, `.`), absolute paths, Windows drive letters (`C:`),
/// null bytes, ASCII control chars (`0x00..=0x1F`, `0x7F`), length > 512, and Windows device names.
pub fn is_safe_archive_entry_path(entry_path: &str) -> bool {
    if entry_path.is_empty() || entry_path.len() > 512 {
        return false;
    }
    if entry_path.as_bytes().contains(&0) {
        return false;
    }
    let bytes = entry_path.as_bytes();
    if bytes.len() >= 2 && bytes[0].is_ascii_alphabetic() && bytes[1] == b':' {
        return false;
    }
    if bytes[0] == b'/' || bytes[0] == b'\\' {
        return false;
    }

    let mut has_segment = false;
    for seg in entry_path.split(['/', '\\']) {
        if seg.is_empty() {
            continue;
        }
        has_segment = true;
        if seg == "." || seg == ".." {
            return false;
        }
        if seg.bytes().any(|b| b <= 0x1F || b == 0x7F) {
            return false;
        }
        let stem = seg.split('.').next().unwrap_or("");
        if stem.len() <= 4
            && WINDOWS_RESERVED_NAMES
                .iter()
                .any(|r| r.eq_ignore_ascii_case(stem))
        {
            return false;
        }
    }

    has_segment
}

pub fn assert_safe_archive_entry_path(entry_path: &str) -> AntResult<()> {
    if is_safe_archive_entry_path(entry_path) {
        Ok(())
    } else {
        let preview: String = entry_path.chars().take(120).collect();
        Err(AntError::UnsafeArchivePath { path: preview })
    }
}
