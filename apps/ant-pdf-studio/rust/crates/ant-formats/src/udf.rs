use std::fmt::Write as _;

use ant_archive::{audit_and_extract_zip, ArchiveExtractFilter, ZipGuardLimits};
use ant_core::{AntError, AntResult};
use serde::{Deserialize, Serialize};
use serde_json::Value;

use crate::xml_stream::{parse_xml_stream, XmlAttr, XmlEvent};
use crate::zip_writer::write_single_entry_zip;

const MAX_SAFE_BASE64_LEN: usize = 8 * 1024 * 1024;
const E_SIGNATURE_WARNING_TR: &str = "Bu UYAP .udf dosyası elektronik imza (sign.sgn) içeriyor. Değişiklik yapıp kaydettiğinizde imzasız yeni bir kopya oluşur; resmi kullanım için UYAP / e-İmza ile yeniden imzalanmalıdır.";

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PageSetupConfig {
    #[serde(default = "default_page_size")]
    pub size: String,
    #[serde(default = "default_orientation")]
    pub orientation: String,
    #[serde(default = "default_margin_mm")]
    pub margin_top_mm: f64,
    #[serde(default = "default_margin_mm")]
    pub margin_bottom_mm: f64,
    #[serde(default = "default_margin_mm")]
    pub margin_left_mm: f64,
    #[serde(default = "default_margin_mm")]
    pub margin_right_mm: f64,
    #[serde(default = "default_line_spacing")]
    pub line_spacing: f64,
}

fn default_page_size() -> String {
    "A4".to_string()
}
fn default_orientation() -> String {
    "portrait".to_string()
}
fn default_margin_mm() -> f64 {
    25.0
}
fn default_line_spacing() -> f64 {
    1.5
}

impl Default for PageSetupConfig {
    fn default() -> Self {
        Self {
            size: default_page_size(),
            orientation: default_orientation(),
            margin_top_mm: 25.0,
            margin_bottom_mm: 25.0,
            margin_left_mm: 25.0,
            margin_right_mm: 25.0,
            line_spacing: 1.5,
        }
    }
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ParsedUdfOutput {
    pub html: String,
    pub plain_text: String,
    pub page_setup: PageSetupConfig,
    pub format_id: String,
    pub has_electronic_signature: bool,
    pub warnings: Vec<String>,
}

fn escape_html_into(out: &mut String, text: &str) {
    for ch in text.chars() {
        match ch {
            '&' => out.push_str("&amp;"),
            '<' => out.push_str("&lt;"),
            '>' => out.push_str("&gt;"),
            '"' => out.push_str("&quot;"),
            '\'' => out.push_str("&#39;"),
            _ => out.push(ch),
        }
    }
}

fn escape_html_with_br(text: &str) -> String {
    let mut out = String::with_capacity(text.len() + 16);
    let mut chars = text.chars().peekable();
    while let Some(ch) = chars.next() {
        match ch {
            '\r' => {
                if chars.peek() == Some(&'\n') {
                    chars.next();
                }
                out.push_str("<br/>");
            }
            '\n' => out.push_str("<br/>"),
            '&' => out.push_str("&amp;"),
            '<' => out.push_str("&lt;"),
            '>' => out.push_str("&gt;"),
            '"' => out.push_str("&quot;"),
            '\'' => out.push_str("&#39;"),
            _ => out.push(ch),
        }
    }
    out
}

fn strip_trailing_newline(text: &str) -> &str {
    if let Some(s) = text.strip_suffix("\r\n") {
        s
    } else if let Some(s) = text.strip_suffix('\n') {
        s
    } else {
        text
    }
}

fn java_color_int_to_hex(raw: &str) -> Option<String> {
    let num: i64 = raw.trim().parse::<f64>().ok().and_then(|f| {
        if f.is_finite() {
            Some(f as i64)
        } else {
            None
        }
    })?;
    let rgb24 = (num as u32) & 0x00ff_ffff;
    if rgb24 == 0 {
        return None;
    }
    Some(format!("#{rgb24:06x}"))
}

fn hex_to_java_color_int(hex: &str) -> Option<i32> {
    let trimmed = hex.trim();
    let digits = trimmed.strip_prefix('#').unwrap_or(trimmed);
    if digits.len() != 6 || !digits.bytes().all(|b| b.is_ascii_hexdigit()) {
        return None;
    }
    let rgb24 = u32::from_str_radix(digits, 16).ok()?;
    Some((0xff00_0000u32 | rgb24) as i32)
}

fn udf_alignment_to_css(val: &str) -> Option<&'static str> {
    match val {
        "1" => Some("center"),
        "2" => Some("right"),
        "3" => Some("justify"),
        "0" => Some("left"),
        _ => None,
    }
}

fn css_alignment_to_udf(val: Option<&str>) -> &'static str {
    match val {
        Some("center") => "1",
        Some("right") => "2",
        Some("justify") => "3",
        _ => "0",
    }
}

fn safe_raster_base64(raw: &str) -> Option<(&'static str, String)> {
    let mut clean = String::with_capacity(raw.len().min(MAX_SAFE_BASE64_LEN));
    for b in raw.bytes() {
        if b.is_ascii_whitespace() {
            continue;
        }
        if clean.len() >= MAX_SAFE_BASE64_LEN {
            return None;
        }
        // Only valid base64 alphabet bytes allowed
        if !(b.is_ascii_alphanumeric() || matches!(b, b'+' | b'/' | b'=')) {
            return None;
        }
        clean.push(b as char);
    }
    if clean.is_empty() {
        return None;
    }
    let mime = if clean.starts_with("iVBORw0KGgo") {
        "image/png"
    } else if clean.starts_with("/9j/") {
        "image/jpeg"
    } else if clean.starts_with("R0lGOD") {
        "image/gif"
    } else {
        return None;
    };
    Some((mime, clean))
}

fn attr_exact<'a>(attrs: &'a [XmlAttr<'a>], key: &str) -> Option<&'a str> {
    attrs
        .iter()
        .find(|a| a.name == key)
        .map(|a| a.value.as_ref())
}

fn pt_to_mm(val: Option<&str>, fallback: f64) -> f64 {
    val.and_then(|s| s.trim().parse::<f64>().ok())
        .filter(|n| n.is_finite() && *n >= 0.0)
        .map(|n| (n / 2.83465).round())
        .unwrap_or(fallback)
}

#[derive(Debug)]
struct InlineRunState {
    tag_lower: String,
    start_offset: Option<usize>,
    length: Option<usize>,
    bold: bool,
    italic: bool,
    underline: bool,
    strike: bool,
    foreground: Option<String>,
    size: Option<f64>,
    image_data: Option<String>,
    inline_text: String,
}

impl InlineRunState {
    fn from_attrs(tag_lower: String, attrs: &[XmlAttr<'_>]) -> Self {
        let parse_nonneg_int =
            |key: &str| -> Option<usize> { attr_exact(attrs, key)?.trim().parse::<usize>().ok() };
        let size = attr_exact(attrs, "size")
            .and_then(|s| s.trim().parse::<f64>().ok())
            .filter(|n| n.is_finite());

        Self {
            tag_lower,
            start_offset: parse_nonneg_int("startOffset"),
            length: parse_nonneg_int("length"),
            bold: attr_exact(attrs, "bold") == Some("true"),
            italic: attr_exact(attrs, "italic") == Some("true"),
            underline: attr_exact(attrs, "underline") == Some("true"),
            strike: attr_exact(attrs, "strikethrough") == Some("true"),
            foreground: attr_exact(attrs, "foreground").map(str::to_string),
            size,
            image_data: attr_exact(attrs, "imageData").map(str::to_string),
            inline_text: String::new(),
        }
    }

    fn render_html(&self, utf16_buf: &[u16]) -> String {
        if self.tag_lower == "image" {
            if let Some(raw_img) = self.image_data.as_deref() {
                if let Some((mime, clean_b64)) = safe_raster_base64(raw_img) {
                    return format!(
                        "<img src=\"data:{mime};base64,{clean_b64}\" alt=\"UYAP Image\" />"
                    );
                }
            }
            return String::new();
        }
        if self.tag_lower == "tab" {
            return "&emsp;".to_string();
        }

        let sliced = match (self.start_offset, self.length) {
            (Some(start), Some(len)) if len > 0 => {
                if start < utf16_buf.len() {
                    let end = start.saturating_add(len).min(utf16_buf.len());
                    String::from_utf16_lossy(&utf16_buf[start..end])
                } else {
                    String::new()
                }
            }
            _ => self.inline_text.clone(),
        };

        if self.tag_lower == "space" {
            return if sliced.is_empty() {
                " ".to_string()
            } else {
                let mut escaped = String::with_capacity(sliced.len());
                escape_html_into(&mut escaped, &sliced);
                escaped
            };
        }

        let text = strip_trailing_newline(&sliced);
        if text.is_empty() {
            return String::new();
        }

        let mut html = escape_html_with_br(text);
        let color_hex = self.foreground.as_deref().and_then(java_color_int_to_hex);

        let mut styles: Vec<String> = Vec::new();
        if let Some(hex) = color_hex {
            styles.push(format!("color: {hex}"));
        }
        if let Some(sz) = self.size {
            if (6.0..=72.0).contains(&sz) {
                // Format cleanly without trailing .0 when integral (matches JS template interpolation)
                if (sz.fract()).abs() < 1e-9 {
                    styles.push(format!("font-size: {}pt", sz as i64));
                } else {
                    styles.push(format!("font-size: {sz}pt"));
                }
            }
        }
        if !styles.is_empty() {
            html = format!("<span style=\"{}\">{html}</span>", styles.join("; "));
        }
        if self.underline {
            html = format!("<u>{html}</u>");
        }
        if self.strike {
            html = format!("<s>{html}</s>");
        }
        if self.italic {
            html = format!("<em>{html}</em>");
        }
        if self.bold {
            html = format!("<strong>{html}</strong>");
        }
        html
    }
}

#[derive(Debug)]
enum RenderFrame {
    Template,
    MasterContent,
    Properties,
    Elements,
    HeaderFooter,
    Paragraph {
        align_css: Option<&'static str>,
        inner: String,
    },
    Inline(InlineRunState),
    Table {
        rows: Vec<String>,
    },
    Row {
        cells: Vec<String>,
    },
    Cell {
        attrs: String,
        inner: String,
    },
    Ignored,
}

fn push_rendered_block(
    frames: &mut [RenderFrame],
    html_parts: &mut Vec<String>,
    block_html: String,
) {
    if block_html.is_empty() {
        return;
    }
    match frames.last_mut() {
        Some(RenderFrame::Elements | RenderFrame::HeaderFooter) => {
            html_parts.push(block_html);
        }
        Some(RenderFrame::Cell { inner, .. }) => {
            inner.push_str(&block_html);
        }
        _ => {}
    }
}

fn finish_frame(
    frame: RenderFrame,
    frames: &mut [RenderFrame],
    html_parts: &mut Vec<String>,
    utf16_buf: &[u16],
) {
    match frame {
        RenderFrame::Inline(run) => {
            let rendered = run.render_html(utf16_buf);
            if let Some(RenderFrame::Paragraph { inner, .. }) = frames.last_mut() {
                inner.push_str(&rendered);
            }
        }
        RenderFrame::Paragraph { align_css, inner } => {
            let style_attr = align_css
                .map(|c| format!(" style=\"text-align: {c}\""))
                .unwrap_or_default();
            let body = if inner.is_empty() {
                "<br/>"
            } else {
                inner.as_str()
            };
            let p_html = format!("<p{style_attr}>{body}</p>");
            push_rendered_block(frames, html_parts, p_html);
        }
        RenderFrame::Cell { attrs, inner } => {
            let body = if inner.is_empty() {
                "<p></p>"
            } else {
                inner.as_str()
            };
            let td = format!("<td{attrs}>{body}</td>");
            if let Some(RenderFrame::Row { cells }) = frames.last_mut() {
                cells.push(td);
            }
        }
        RenderFrame::Row { cells } if !cells.is_empty() => {
            let tr = format!("<tr>{}</tr>", cells.join(""));
            if let Some(RenderFrame::Table { rows }) = frames.last_mut() {
                rows.push(tr);
            }
        }
        RenderFrame::Table { rows } if !rows.is_empty() => {
            let tbl = format!("<table><tbody>{}</tbody></table>", rows.join(""));
            push_rendered_block(frames, html_parts, tbl);
        }
        _ => {}
    }
}

/// Pre-extracts `<template>`'s direct child `<content>` only in the rare non-standard case
/// where `<elements>` precedes `<content>` in a synthetic UDF XML document.
fn pre_extract_master_content(xml_str: &str) -> AntResult<String> {
    let mut depth = 0usize;
    let mut in_master = false;
    let mut buf = String::new();
    parse_xml_stream(xml_str, |ev| {
        match ev {
            XmlEvent::StartElement {
                name, self_closing, ..
            } => {
                if depth == 1 && name.eq_ignore_ascii_case("content") && !self_closing {
                    in_master = true;
                }
                if !self_closing {
                    depth += 1;
                }
            }
            XmlEvent::EndElement { .. } => {
                if depth == 2 && in_master {
                    in_master = false;
                }
                depth = depth.saturating_sub(1);
            }
            XmlEvent::Text(t) if in_master => buf.push_str(&t),
            XmlEvent::CData(c) if in_master => buf.push_str(c),
            _ => {}
        }
        Ok(())
    })?;
    Ok(buf)
}

fn strip_html_tags_to_plain_text(html: &str) -> String {
    let mut out = String::with_capacity(html.len());
    let mut i = 0usize;
    let bytes = html.as_bytes();
    while i < bytes.len() {
        if bytes[i] == b'<' {
            if let Some(gt) = memchr::memchr(b'>', &bytes[i + 1..]) {
                let tag_body = &html[i + 1..i + 1 + gt];
                let lower = tag_body.trim().to_ascii_lowercase();
                if matches!(
                    lower.as_str(),
                    "/p" | "/tr" | "/h1" | "/h2" | "/h3" | "/h4" | "/h5" | "/h6" | "/li"
                ) {
                    out.push('\n');
                }
                i += gt + 2;
                continue;
            }
        }
        let ch = html[i..].chars().next().unwrap_or(' ');
        out.push(ch);
        i += ch.len_utf8();
    }
    out.trim().to_string()
}

/// Parses a Turkish Ministry of Justice UYAP Document Format (`.udf`) ZIP archive in a single pass:
/// 1. Audits ZIP integrity via `ant-archive` (Zip Bomb, spoofed header, path traversal, overlap, XXE).
/// 2. Detects UYAP e-İmza (`sign.sgn` / `*.sgn`).
/// 3. Streams `content.xml` without allocating a DOM tree, slicing UTF-16 `startOffset`/`length`
///    in O(1) directly into HTML, plainText, and PageSetupConfig.
pub fn parse_udf_archive(zip_bytes: &[u8], limits: &ZipGuardLimits) -> AntResult<ParsedUdfOutput> {
    let filter = ArchiveExtractFilter {
        exact_names: vec!["content.xml".to_string()],
        prefixes: Vec::new(),
        suffixes: Vec::new(),
    };
    let extracted = audit_and_extract_zip(zip_bytes, &filter, limits)?;

    let content_meta = extracted
        .extracted_meta
        .iter()
        .find(|m| m.name == "content.xml")
        .ok_or_else(|| AntError::InvalidArchive {
            message: "Geçersiz UYAP UDF dosyası: arşiv içinde content.xml bulunamadı.".to_string(),
        })?;

    let has_electronic_signature = extracted
        .audit
        .entries
        .iter()
        .any(|e| e == "sign.sgn" || e.to_ascii_lowercase().ends_with(".sgn"));

    let mut warnings = Vec::new();
    if has_electronic_signature {
        warnings.push(E_SIGNATURE_WARNING_TR.to_string());
    }

    let xml_bytes =
        &extracted.packed_bytes[..content_meta.byte_len.min(extracted.packed_bytes.len())];
    let xml_str = std::str::from_utf8(xml_bytes).map_err(|_| AntError::InvalidArchive {
        message: "UYAP UDF content.xml ayrıştırılamadı (geçersiz UTF-8).".to_string(),
    })?;

    let mut format_id = "1.8".to_string();
    let mut page_setup = PageSetupConfig::default();
    let mut raw_buffer = String::new();
    let mut utf16_buffer: Vec<u16> = Vec::new();
    let mut seen_master_content = false;
    let mut html_parts: Vec<String> = Vec::new();
    let mut frames: Vec<RenderFrame> = Vec::with_capacity(16);

    parse_xml_stream(xml_str, |ev| {
        match ev {
            XmlEvent::StartElement {
                name,
                attrs,
                self_closing,
            } => {
                let tag_lower = name.to_ascii_lowercase();
                let frame = if frames.is_empty() {
                    if let Some(fid) = attr_exact(&attrs, "format_id") {
                        if !fid.is_empty() {
                            format_id = fid.to_string();
                        }
                    }
                    RenderFrame::Template
                } else {
                    match frames.last() {
                        Some(RenderFrame::Template) => match tag_lower.as_str() {
                            "content" if !seen_master_content => {
                                seen_master_content = true;
                                RenderFrame::MasterContent
                            }
                            "properties" => RenderFrame::Properties,
                            "elements" => {
                                if !seen_master_content {
                                    raw_buffer = pre_extract_master_content(xml_str)?;
                                    utf16_buffer = raw_buffer.encode_utf16().collect();
                                    seen_master_content = true;
                                }
                                RenderFrame::Elements
                            }
                            _ => RenderFrame::Ignored,
                        },
                        Some(RenderFrame::Properties) => {
                            if tag_lower == "pageformat" {
                                page_setup.margin_left_mm = pt_to_mm(
                                    attr_exact(&attrs, "leftMargin"),
                                    page_setup.margin_left_mm,
                                );
                                page_setup.margin_right_mm = pt_to_mm(
                                    attr_exact(&attrs, "rightMargin"),
                                    page_setup.margin_right_mm,
                                );
                                page_setup.margin_top_mm = pt_to_mm(
                                    attr_exact(&attrs, "topMargin"),
                                    page_setup.margin_top_mm,
                                );
                                page_setup.margin_bottom_mm = pt_to_mm(
                                    attr_exact(&attrs, "bottomMargin"),
                                    page_setup.margin_bottom_mm,
                                );
                                if let Some(orient) = attr_exact(&attrs, "paperOrientation") {
                                    if orient == "0" || orient.eq_ignore_ascii_case("landscape") {
                                        page_setup.orientation = "landscape".to_string();
                                    }
                                }
                            }
                            RenderFrame::Ignored
                        }
                        Some(RenderFrame::Elements | RenderFrame::HeaderFooter) => {
                            match tag_lower.as_str() {
                                "paragraph" => RenderFrame::Paragraph {
                                    align_css: attr_exact(&attrs, "Alignment")
                                        .and_then(udf_alignment_to_css),
                                    inner: String::new(),
                                },
                                "table" => RenderFrame::Table { rows: Vec::new() },
                                "header" | "footer" => RenderFrame::HeaderFooter,
                                _ => RenderFrame::Ignored,
                            }
                        }
                        Some(RenderFrame::Paragraph { .. }) => {
                            RenderFrame::Inline(InlineRunState::from_attrs(tag_lower, &attrs))
                        }
                        Some(RenderFrame::Table { .. }) => {
                            if tag_lower == "row" {
                                RenderFrame::Row { cells: Vec::new() }
                            } else {
                                RenderFrame::Ignored
                            }
                        }
                        Some(RenderFrame::Row { .. }) => {
                            if tag_lower == "cell" {
                                let colspan = attr_exact(&attrs, "colspan")
                                    .or_else(|| attr_exact(&attrs, "colSpan"))
                                    .and_then(|v| v.trim().parse::<usize>().ok())
                                    .unwrap_or(1);
                                let rowspan = attr_exact(&attrs, "rowspan")
                                    .or_else(|| attr_exact(&attrs, "rowSpan"))
                                    .and_then(|v| v.trim().parse::<usize>().ok())
                                    .unwrap_or(1);
                                let mut td_attrs = String::new();
                                if colspan > 1 {
                                    let _ = write!(td_attrs, " colspan=\"{colspan}\"");
                                }
                                if rowspan > 1 {
                                    let _ = write!(td_attrs, " rowspan=\"{rowspan}\"");
                                }
                                RenderFrame::Cell {
                                    attrs: td_attrs,
                                    inner: String::new(),
                                }
                            } else {
                                RenderFrame::Ignored
                            }
                        }
                        Some(RenderFrame::Cell { .. }) => match tag_lower.as_str() {
                            "paragraph" => RenderFrame::Paragraph {
                                align_css: attr_exact(&attrs, "Alignment")
                                    .and_then(udf_alignment_to_css),
                                inner: String::new(),
                            },
                            "table" => RenderFrame::Table { rows: Vec::new() },
                            _ => RenderFrame::Ignored,
                        },
                        _ => RenderFrame::Ignored,
                    }
                };

                if self_closing {
                    if matches!(frame, RenderFrame::MasterContent) {
                        utf16_buffer = raw_buffer.encode_utf16().collect();
                    } else {
                        finish_frame(frame, &mut frames, &mut html_parts, &utf16_buffer);
                    }
                } else {
                    frames.push(frame);
                }
            }
            XmlEvent::EndElement { .. } => {
                if let Some(frame) = frames.pop() {
                    if matches!(frame, RenderFrame::MasterContent) {
                        utf16_buffer = raw_buffer.encode_utf16().collect();
                    } else {
                        finish_frame(frame, &mut frames, &mut html_parts, &utf16_buffer);
                    }
                }
            }
            XmlEvent::Text(text) => match frames.last_mut() {
                Some(RenderFrame::MasterContent) => raw_buffer.push_str(&text),
                Some(RenderFrame::Inline(run)) => run.inline_text.push_str(&text),
                _ => {}
            },
            XmlEvent::CData(cdata) => match frames.last_mut() {
                Some(RenderFrame::MasterContent) => raw_buffer.push_str(cdata),
                Some(RenderFrame::Inline(run)) => run.inline_text.push_str(cdata),
                _ => {}
            },
        }
        Ok(())
    })
    .map_err(|e| match e {
        AntError::XmlEntityBombDetected { .. }
        | AntError::NestingDepthExceeded { .. }
        | AntError::TokenLimitExceeded { .. }
        | AntError::UnsafeArchivePath { .. }
        | AntError::ZipBombDetected { .. } => e,
        _ => AntError::InvalidArchive {
            message: "UYAP UDF content.xml ayrıştırılamadı (bozuk XML yapısı).".to_string(),
        },
    })?;

    if html_parts.is_empty() && !raw_buffer.trim().is_empty() {
        for line in raw_buffer.split('\n') {
            let line = line.strip_suffix('\r').unwrap_or(line);
            if line.is_empty() {
                html_parts.push("<p><br/></p>".to_string());
            } else {
                let mut p = String::with_capacity(line.len() + 12);
                p.push_str("<p>");
                escape_html_into(&mut p, line);
                p.push_str("</p>");
                html_parts.push(p);
            }
        }
    }

    let html = if html_parts.is_empty() {
        "<p></p>".to_string()
    } else {
        html_parts.join("\n")
    };

    let plain_text = if !raw_buffer.trim().is_empty() {
        raw_buffer.trim().to_string()
    } else {
        strip_html_tags_to_plain_text(&html)
    };

    Ok(ParsedUdfOutput {
        html,
        plain_text,
        page_setup,
        format_id,
        has_electronic_signature,
        warnings,
    })
}

// =============================================================================
// UYAP `.udf` Exporter (Tiptap JSON -> format_id="1.8" content.xml + DEFLATE ZIP)
// =============================================================================

#[derive(Debug, Clone)]
struct UdfRunSpec {
    text: String,
    bold: bool,
    italic: bool,
    underline: bool,
    strike: bool,
    size: Option<f64>,
    color_hex: Option<String>,
}

fn extract_styled_runs(
    nodes: Option<&[Value]>,
    default_bold: bool,
    default_size: Option<f64>,
    depth: usize,
) -> Vec<UdfRunSpec> {
    if depth > 32 {
        return Vec::new();
    }
    let mut runs = Vec::new();
    let Some(list) = nodes else {
        return runs;
    };

    for node in list {
        let node_type = node.get("type").and_then(Value::as_str).unwrap_or("");
        if node_type == "hardBreak" {
            runs.push(UdfRunSpec {
                text: "\n".to_string(),
                bold: false,
                italic: false,
                underline: false,
                strike: false,
                size: None,
                color_hex: None,
            });
            continue;
        }
        if node_type == "text" {
            if let Some(txt) = node.get("text").and_then(Value::as_str) {
                if txt.is_empty() {
                    continue;
                }
                let mut bold = default_bold;
                let mut italic = false;
                let mut underline = false;
                let mut strike = false;
                let mut color_hex: Option<String> = None;
                let mut size = default_size;

                if let Some(marks) = node.get("marks").and_then(Value::as_array) {
                    for mark in marks {
                        let mtype = mark.get("type").and_then(Value::as_str).unwrap_or("");
                        match mtype {
                            "bold" => bold = true,
                            "italic" => italic = true,
                            "underline" => underline = true,
                            "strike" => strike = true,
                            "textStyle" => {
                                if let Some(attrs) = mark.get("attrs") {
                                    if let Some(col) = attrs.get("color").and_then(Value::as_str) {
                                        color_hex = Some(col.to_string());
                                    }
                                    if let Some(fs) = attrs.get("fontSize").and_then(Value::as_str)
                                    {
                                        // Match JS parseFloat: parse leading numeric prefix
                                        let num_prefix: String = fs
                                            .trim()
                                            .chars()
                                            .take_while(|c| {
                                                c.is_ascii_digit() || matches!(c, '.' | '+' | '-')
                                            })
                                            .collect();
                                        if let Ok(parsed) = num_prefix.parse::<f64>() {
                                            if parsed.is_finite() && (6.0..=72.0).contains(&parsed)
                                            {
                                                size = Some(parsed);
                                            }
                                        }
                                    }
                                }
                            }
                            _ => {}
                        }
                    }
                }

                runs.push(UdfRunSpec {
                    text: txt.to_string(),
                    bold,
                    italic,
                    underline,
                    strike,
                    size,
                    color_hex,
                });
            }
        } else if let Some(children) = node.get("content").and_then(Value::as_array) {
            runs.extend(extract_styled_runs(
                Some(children.as_slice()),
                default_bold,
                default_size,
                depth + 1,
            ));
        }
    }
    runs
}

struct UdfXmlBuilder {
    cdata_buffer: String,
    cdata_utf16_len: usize,
    elements_xml: String,
    has_elements: bool,
}

impl UdfXmlBuilder {
    fn new() -> Self {
        Self {
            cdata_buffer: String::with_capacity(4096),
            cdata_utf16_len: 0,
            elements_xml: String::with_capacity(8192),
            has_elements: false,
        }
    }

    fn append_paragraph_into(
        &mut self,
        target: &mut String,
        runs: &[UdfRunSpec],
        align: &str,
        indent: &str,
    ) {
        let _ = writeln!(
            target,
            "{indent}<paragraph Alignment=\"{align}\" resolver=\"hvl-default\">"
        );

        for run in runs {
            if run.text.is_empty() {
                continue;
            }
            let start_offset = self.cdata_utf16_len;
            let utf16_len = run.text.encode_utf16().count();
            self.cdata_buffer.push_str(&run.text);
            self.cdata_utf16_len += utf16_len;

            let sz = run.size.unwrap_or(12.0).round() as i64;
            let _ = write!(
                target,
                "{indent}  <content Alignment=\"{align}\" resolver=\"hvl-default\" family=\"Times New Roman\" size=\"{sz}\""
            );
            if run.bold {
                target.push_str(" bold=\"true\"");
            }
            if run.italic {
                target.push_str(" italic=\"true\"");
            }
            if run.underline {
                target.push_str(" underline=\"true\"");
            }
            if run.strike {
                target.push_str(" strikethrough=\"true\"");
            }
            if let Some(hex) = run.color_hex.as_deref() {
                if let Some(java_col) = hex_to_java_color_int(hex) {
                    let _ = write!(target, " foreground=\"{java_col}\"");
                }
            }
            let _ = writeln!(
                target,
                " startOffset=\"{start_offset}\" length=\"{utf16_len}\" />"
            );
        }

        // UYAP paragraphs terminate with a single '\n' character tracked in UTF-16 CDATA offsets
        let nl_offset = self.cdata_utf16_len;
        self.cdata_buffer.push('\n');
        self.cdata_utf16_len += 1;
        let _ = writeln!(
            target,
            "{indent}  <content Alignment=\"{align}\" resolver=\"hvl-default\" family=\"Times New Roman\" size=\"12\" startOffset=\"{nl_offset}\" length=\"1\" />"
        );
        let _ = write!(target, "{indent}</paragraph>");
    }

    fn push_top_paragraph(&mut self, runs: &[UdfRunSpec], align: &str) {
        if self.has_elements {
            self.elements_xml.push('\n');
        }
        let mut tmp = String::with_capacity(256);
        self.append_paragraph_into(&mut tmp, runs, align, "    ");
        self.elements_xml.push_str(&tmp);
        self.has_elements = true;
    }
}

/// Serializes Tiptap/ProseMirror JSON + PageSetupConfig directly into a standards-compliant,
/// DEFLATE-compressed UYAP `format_id="1.8"` `.udf` ZIP archive with exact UTF-16 `startOffset`/`length`.
pub fn build_udf_archive(doc_json: &str, page_setup_json: &str) -> AntResult<Vec<u8>> {
    let doc: Value = serde_json::from_str(doc_json).map_err(|e| AntError::InvalidInput {
        message: format!("Invalid Tiptap document JSON: {e}"),
    })?;
    let page_setup: PageSetupConfig = if page_setup_json.trim().is_empty() {
        PageSetupConfig::default()
    } else {
        serde_json::from_str(page_setup_json).map_err(|e| AntError::InvalidInput {
            message: format!("Invalid PageSetupConfig JSON: {e}"),
        })?
    };

    let mut builder = UdfXmlBuilder::new();

    if let Some(nodes) = doc.get("content").and_then(Value::as_array) {
        for node in nodes {
            let node_type = node.get("type").and_then(Value::as_str).unwrap_or("");
            let align = css_alignment_to_udf(
                node.get("attrs")
                    .and_then(|a| a.get("textAlign"))
                    .and_then(Value::as_str),
            );
            let children = node
                .get("content")
                .and_then(Value::as_array)
                .map(Vec::as_slice);

            match node_type {
                "heading" => {
                    let level = node
                        .get("attrs")
                        .and_then(|a| a.get("level"))
                        .and_then(Value::as_i64)
                        .unwrap_or(1);
                    let sz = match level {
                        1 => 16.0,
                        2 => 14.0,
                        _ => 12.0,
                    };
                    let runs = extract_styled_runs(children, true, Some(sz), 0);
                    builder.push_top_paragraph(&runs, align);
                }
                "paragraph" => {
                    let runs = extract_styled_runs(children, false, None, 0);
                    builder.push_top_paragraph(&runs, align);
                }
                "blockquote" => {
                    let mut runs = extract_styled_runs(children, false, None, 0);
                    for r in &mut runs {
                        r.italic = true;
                    }
                    builder.push_top_paragraph(&runs, align);
                }
                "sourceQuote" => {
                    let quote = node
                        .get("attrs")
                        .and_then(|a| a.get("quoteText"))
                        .and_then(Value::as_str)
                        .unwrap_or("");
                    let cit = node
                        .get("attrs")
                        .and_then(|a| {
                            a.get("citationLabel")
                                .and_then(Value::as_str)
                                .filter(|s| !s.is_empty())
                                .or_else(|| a.get("sourceDocName").and_then(Value::as_str))
                        })
                        .unwrap_or("");
                    if !quote.is_empty() {
                        let runs = [UdfRunSpec {
                            text: format!("\"{quote}\""),
                            bold: false,
                            italic: true,
                            underline: false,
                            strike: false,
                            size: None,
                            color_hex: None,
                        }];
                        builder.push_top_paragraph(&runs, "0");
                    }
                    if !cit.is_empty() {
                        let runs = [UdfRunSpec {
                            text: format!("— {cit}"),
                            bold: true,
                            italic: false,
                            underline: false,
                            strike: false,
                            size: Some(10.0),
                            color_hex: None,
                        }];
                        builder.push_top_paragraph(&runs, "0");
                    }
                }
                "bulletList" | "orderedList" => {
                    if let Some(items) = children {
                        for (idx, li) in items.iter().enumerate() {
                            let prefix = if node_type == "orderedList" {
                                format!("{}. ", idx + 1)
                            } else {
                                "• ".to_string()
                            };
                            let mut runs = vec![UdfRunSpec {
                                text: prefix,
                                bold: false,
                                italic: false,
                                underline: false,
                                strike: false,
                                size: None,
                                color_hex: None,
                            }];
                            let li_children = li
                                .get("content")
                                .and_then(Value::as_array)
                                .map(Vec::as_slice);
                            runs.extend(extract_styled_runs(li_children, false, None, 0));
                            builder.push_top_paragraph(&runs, "0");
                        }
                    }
                }
                "table" => {
                    let tr_nodes = children.unwrap_or(&[]);
                    let col_count = tr_nodes
                        .iter()
                        .map(|tr| {
                            tr.get("content")
                                .and_then(Value::as_array)
                                .map_or(0, Vec::len)
                        })
                        .max()
                        .unwrap_or(0)
                        .max(1);
                    let col_width = (480 / col_count).max(40);
                    let col_spans = vec![col_width.to_string(); col_count].join(",");

                    let mut tbl_xml = String::with_capacity(512);
                    let _ = writeln!(
                        tbl_xml,
                        "    <table tableName=\"Tablo\" columnCount=\"{col_count}\" columnSpans=\"{col_spans}\" border=\"borderCell\" borderColor=\"-16777216\" borderWidth=\"1.0\">"
                    );
                    for tr in tr_nodes {
                        tbl_xml.push_str("      <row rowName=\"row\">\n");
                        if let Some(tcs) = tr.get("content").and_then(Value::as_array) {
                            for tc in tcs {
                                let is_header =
                                    tc.get("type").and_then(Value::as_str) == Some("tableHeader");
                                let tc_children = tc
                                    .get("content")
                                    .and_then(Value::as_array)
                                    .map(Vec::as_slice);
                                let cell_runs =
                                    extract_styled_runs(tc_children, is_header, Some(11.0), 0);
                                tbl_xml.push_str("        <cell>\n");
                                builder.append_paragraph_into(
                                    &mut tbl_xml,
                                    &cell_runs,
                                    "0",
                                    "          ",
                                );
                                tbl_xml.push_str("\n        </cell>\n");
                            }
                        }
                        tbl_xml.push_str("      </row>\n");
                    }
                    tbl_xml.push_str("    </table>");

                    if builder.has_elements {
                        builder.elements_xml.push('\n');
                    }
                    builder.elements_xml.push_str(&tbl_xml);
                    builder.has_elements = true;
                }
                _ => {}
            }
        }
    }

    if !builder.has_elements {
        builder.push_top_paragraph(&[], "0");
    }

    let safe_cdata = builder.cdata_buffer.replace("]]>", "]]]]><![CDATA[>");
    let mm_to_pt = |mm: f64| -> String { format!("{:.2}", mm.max(5.0) * 2.83465) };
    let paper_orientation = if page_setup.orientation == "landscape" {
        "0"
    } else {
        "1"
    };

    let mut content_xml =
        String::with_capacity(safe_cdata.len() + builder.elements_xml.len() + 640);
    let _ = write!(
        content_xml,
        "<?xml version=\"1.0\" encoding=\"UTF-8\" ?>\n\
<template format_id=\"1.8\">\n\
  <content><![CDATA[{safe_cdata}]]></content>\n\
  <properties>\n\
    <pageFormat mediaSizeName=\"1\" leftMargin=\"{}\" rightMargin=\"{}\" topMargin=\"{}\" bottomMargin=\"{}\" paperOrientation=\"{paper_orientation}\" headerFOffset=\"20.0\" footerFOffset=\"20.0\" />\n\
  </properties>\n\
  <elements resolver=\"hvl-default\">\n\
{}\n\
  </elements>\n\
  <styles>\n\
    <style name=\"default\" description=\"Geçerli\" family=\"Times New Roman\" size=\"12\" />\n\
    <style name=\"hvl-default\" description=\"Gövde\" family=\"Times New Roman\" size=\"12\" />\n\
  </styles>\n\
</template>\n",
        mm_to_pt(page_setup.margin_left_mm),
        mm_to_pt(page_setup.margin_right_mm),
        mm_to_pt(page_setup.margin_top_mm),
        mm_to_pt(page_setup.margin_bottom_mm),
        builder.elements_xml
    );

    write_single_entry_zip("content.xml", content_xml.as_bytes())
}
