use ant_archive::{audit_and_extract_zip, ArchiveExtractFilter, ZipGuardLimits};
use ant_core::{AntError, AntResult};
use memchr::memmem;
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DocxInspectReport {
    pub has_vba_macros: bool,
    pub has_smart_art: bool,
    pub has_comments: bool,
    pub has_track_changes: bool,
    pub has_drawing_shapes: bool,
    pub warnings: Vec<String>,
    pub entry_count: usize,
    pub total_uncompressed_bytes: u64,
}

#[inline]
fn is_xml_tag_boundary(b: u8) -> bool {
    matches!(b, b' ' | b'\t' | b'\r' | b'\n' | b'>' | b'/')
}

fn has_xml_tag_prefix(haystack: &[u8], tag_prefix: &[u8]) -> bool {
    let finder = memmem::Finder::new(tag_prefix);
    let mut pos = 0usize;
    while let Some(rel) = finder.find(&haystack[pos..]) {
        let end = pos + rel + tag_prefix.len();
        if end < haystack.len() && is_xml_tag_boundary(haystack[end]) {
            return true;
        }
        pos = end;
    }
    false
}

/// Single-pass OOXML `.docx` security audit + structural pre-flight inspection.
/// Replaces the redundant `JSZip` archive parse & main-thread `word/document.xml` regex copy
/// while enforcing full Zip Bomb, spoofed-header, path-traversal, overlap, and XXE defenses.
pub fn inspect_docx_archive(
    zip_bytes: &[u8],
    limits: &ZipGuardLimits,
) -> AntResult<DocxInspectReport> {
    let filter = ArchiveExtractFilter {
        exact_names: vec!["word/document.xml".to_string()],
        prefixes: Vec::new(),
        suffixes: Vec::new(),
    };
    let extracted = audit_and_extract_zip(zip_bytes, &filter, limits)?;

    let mut has_vba_macros = false;
    let mut has_smart_art = false;
    let mut has_comments = false;

    for name in &extracted.audit.entries {
        if !has_vba_macros && name.to_ascii_lowercase().contains("vbaproject.bin") {
            has_vba_macros = true;
        }
        if !has_smart_art && name.starts_with("word/diagrams/") {
            has_smart_art = true;
        }
        if !has_comments && name == "word/comments.xml" {
            has_comments = true;
        }
    }

    let doc_meta = extracted
        .extracted_meta
        .iter()
        .find(|m| m.name == "word/document.xml")
        .ok_or_else(|| AntError::InvalidArchive {
            message: "Invalid DOCX package: missing word/document.xml".to_string(),
        })?;

    let doc_xml_bytes =
        &extracted.packed_bytes[..doc_meta.byte_len.min(extracted.packed_bytes.len())];

    let has_track_changes = has_xml_tag_prefix(doc_xml_bytes, b"<w:ins")
        || has_xml_tag_prefix(doc_xml_bytes, b"<w:del");

    let has_vml_shape = has_xml_tag_prefix(doc_xml_bytes, b"<v:shape");
    let has_drawing_textbox = if let Some(draw_pos) = memmem::find(doc_xml_bytes, b"<w:drawing>") {
        memmem::find(&doc_xml_bytes[draw_pos + 11..], b"<wps:wsp").is_some()
    } else {
        false
    };
    let has_drawing_shapes = has_vml_shape || has_drawing_textbox;

    let mut warnings = Vec::new();
    if has_vba_macros {
        warnings.push(
            "VBA macros (vbaProject.bin) were detected and disabled for security.".to_string(),
        );
    }
    if has_smart_art {
        warnings.push(
            "SmartArt diagrams were detected; complex vector diagrams may require manual review."
                .to_string(),
        );
    }
    if has_comments {
        warnings.push(
            "Word margin comments were detected in the source package (not yet imported inline)."
                .to_string(),
        );
    }
    if has_track_changes {
        warnings.push(
            "Word Track Changes revisions (<w:ins>/<w:del>) were detected in the original document."
                .to_string(),
        );
    }
    if has_drawing_shapes {
        warnings.push(
            "Drawing canvas / text-box shapes were detected and may flatten into standard paragraphs."
                .to_string(),
        );
    }

    Ok(DocxInspectReport {
        has_vba_macros,
        has_smart_art,
        has_comments,
        has_track_changes,
        has_drawing_shapes,
        warnings,
        entry_count: extracted.audit.entry_count,
        total_uncompressed_bytes: extracted.audit.total_uncompressed_bytes,
    })
}
