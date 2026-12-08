use ant_core::{AntError, AntResult, EngineLimits};
use memchr::{memchr, memchr2};

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum TokenKind {
    Number,
    String,
    Hex,
    Array,
    Name,
    Dict,
    BoolOrNull,
    Operator,
}

/// Zero-copy token referencing exact byte range `[start, end)` inside the source stream.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Token {
    pub kind: TokenKind,
    pub start: usize,
    pub end: usize,
    pub num_val: f64,
}

impl Token {
    #[inline]
    pub fn as_bytes<'a>(&self, src: &'a [u8]) -> &'a [u8] {
        &src[self.start..self.end]
    }
}

#[inline]
pub fn is_pdf_ws(b: u8) -> bool {
    matches!(b, b' ' | b'\t' | b'\n' | b'\r' | 0x0c | 0x00)
}

#[inline]
pub fn is_pdf_delim(b: u8) -> bool {
    matches!(
        b,
        b'(' | b')' | b'<' | b'>' | b'[' | b']' | b'{' | b'}' | b'/' | b'%'
    )
}

/// Lossless, offset-preserving, zero-copy PDF content-stream tokenizer.
/// Enforces strict DoS limits (`max_stream_bytes`, `max_tokens`, `max_nesting_depth`)
/// and never panics on truncated, malformed, or adversarial byte streams.
pub fn tokenize_content_stream(src: &[u8], limits: &EngineLimits) -> AntResult<Vec<Token>> {
    if src.len() > limits.max_stream_bytes {
        return Err(AntError::InputTooLarge {
            actual_bytes: src.len(),
            max_bytes: limits.max_stream_bytes,
        });
    }

    let len = src.len();
    let mut tokens = Vec::with_capacity((len / 8).clamp(32, 65_536));
    let mut i = 0usize;

    while i < len {
        let ch = src[i];
        if is_pdf_ws(ch) {
            i += 1;
            continue;
        }

        // Comment: % ... EOL
        if ch == b'%' {
            if let Some(rel) = memchr2(b'\n', b'\r', &src[i..]) {
                i += rel + 1;
            } else {
                break;
            }
            continue;
        }

        if tokens.len() >= limits.max_tokens {
            return Err(AntError::TokenLimitExceeded {
                max_tokens: limits.max_tokens,
            });
        }

        // Literal string: (...) with nested parentheses & backslash escapes
        if ch == b'(' {
            let start = i;
            i += 1;
            let mut depth = 1usize;
            while i < len && depth > 0 {
                let c = src[i];
                if c == b'\\' {
                    i = (i + 2).min(len);
                    continue;
                }
                if c == b'(' {
                    depth += 1;
                    if depth > limits.max_nesting_depth {
                        return Err(AntError::NestingDepthExceeded {
                            max_depth: limits.max_nesting_depth,
                        });
                    }
                } else if c == b')' {
                    depth -= 1;
                }
                i += 1;
            }
            tokens.push(Token {
                kind: TokenKind::String,
                start,
                end: i,
                num_val: 0.0,
            });
            continue;
        }

        // Dictionary << ... >> OR Hex string < ... >
        if ch == b'<' {
            if i + 1 < len && src[i + 1] == b'<' {
                let start = i;
                i += 2;
                let mut depth = 1usize;
                while i < len && depth > 0 {
                    if src[i] == b'(' {
                        // Skip literal string inside dictionary
                        i += 1;
                        let mut p_depth = 1usize;
                        while i < len && p_depth > 0 {
                            if src[i] == b'\\' {
                                i = (i + 2).min(len);
                                continue;
                            }
                            if src[i] == b'(' {
                                p_depth += 1;
                                if p_depth > limits.max_nesting_depth {
                                    return Err(AntError::NestingDepthExceeded {
                                        max_depth: limits.max_nesting_depth,
                                    });
                                }
                            } else if src[i] == b')' {
                                p_depth -= 1;
                            }
                            i += 1;
                        }
                        continue;
                    }
                    if i + 1 < len && src[i] == b'<' && src[i + 1] == b'<' {
                        depth += 1;
                        if depth > limits.max_nesting_depth {
                            return Err(AntError::NestingDepthExceeded {
                                max_depth: limits.max_nesting_depth,
                            });
                        }
                        i += 2;
                    } else if i + 1 < len && src[i] == b'>' && src[i + 1] == b'>' {
                        depth -= 1;
                        i += 2;
                    } else {
                        i += 1;
                    }
                }
                tokens.push(Token {
                    kind: TokenKind::Dict,
                    start,
                    end: i,
                    num_val: 0.0,
                });
            } else {
                let start = i;
                i += 1;
                if let Some(rel) = memchr(b'>', &src[i..]) {
                    i += rel + 1;
                } else {
                    i = len;
                }
                tokens.push(Token {
                    kind: TokenKind::Hex,
                    start,
                    end: i,
                    num_val: 0.0,
                });
            }
            continue;
        }

        // Array [ ... ] (keeps whole TJ array as one atomic token)
        if ch == b'[' {
            let start = i;
            i += 1;
            let mut depth = 1usize;
            while i < len && depth > 0 {
                let c = src[i];
                if c == b'(' {
                    i += 1;
                    let mut p_depth = 1usize;
                    while i < len && p_depth > 0 {
                        let pc = src[i];
                        if pc == b'\\' {
                            i = (i + 2).min(len);
                            continue;
                        }
                        if pc == b'(' {
                            p_depth += 1;
                            if p_depth > limits.max_nesting_depth {
                                return Err(AntError::NestingDepthExceeded {
                                    max_depth: limits.max_nesting_depth,
                                });
                            }
                        } else if pc == b')' {
                            p_depth -= 1;
                        }
                        i += 1;
                    }
                    continue;
                }
                if c == b'<' && i + 1 < len && src[i + 1] != b'<' {
                    if let Some(rel) = memchr(b'>', &src[i + 1..]) {
                        i += rel + 2;
                    } else {
                        i = len;
                    }
                    continue;
                }
                if c == b'%' {
                    if let Some(rel) = memchr2(b'\n', b'\r', &src[i..]) {
                        i += rel + 1;
                    } else {
                        i = len;
                    }
                    continue;
                }
                if c == b'[' {
                    depth += 1;
                    if depth > limits.max_nesting_depth {
                        return Err(AntError::NestingDepthExceeded {
                            max_depth: limits.max_nesting_depth,
                        });
                    }
                } else if c == b']' {
                    depth -= 1;
                }
                i += 1;
            }
            tokens.push(Token {
                kind: TokenKind::Array,
                start,
                end: i,
                num_val: 0.0,
            });
            continue;
        }

        // Name: /Foo
        if ch == b'/' {
            let start = i;
            i += 1;
            while i < len && !is_pdf_ws(src[i]) && !is_pdf_delim(src[i]) {
                i += 1;
            }
            tokens.push(Token {
                kind: TokenKind::Name,
                start,
                end: i,
                num_val: 0.0,
            });
            continue;
        }

        // Unmatched stray closing delimiter — advance safely without infinite loop
        if is_pdf_delim(ch) {
            i += 1;
            continue;
        }

        // Regular token: number, boolean/null, or PDF operator
        let start = i;
        while i < len && !is_pdf_ws(src[i]) && !is_pdf_delim(src[i]) {
            i += 1;
        }
        let raw = &src[start..i];

        // Inline image BI ... ID <binary image data> EI
        if raw == b"ID" {
            if let Some(after_ei) = find_inline_image_end(src, i) {
                i = after_ei;
                continue;
            } else {
                // Truncated inline image stream — stop safely
                break;
            }
        }

        if let Some(val) = parse_pdf_number(raw) {
            tokens.push(Token {
                kind: TokenKind::Number,
                start,
                end: i,
                num_val: val,
            });
        } else if raw == b"true" || raw == b"false" || raw == b"null" {
            tokens.push(Token {
                kind: TokenKind::BoolOrNull,
                start,
                end: i,
                num_val: 0.0,
            });
        } else {
            tokens.push(Token {
                kind: TokenKind::Operator,
                start,
                end: i,
                num_val: 0.0,
            });
        }
    }

    Ok(tokens)
}

/// Scans past inline image data after `ID` until whitespace + `EI` + (whitespace | EOF).
fn find_inline_image_end(src: &[u8], start_after_id: usize) -> Option<usize> {
    let mut pos = start_after_id;
    let len = src.len();
    while pos + 2 <= len {
        let rel = memchr(b'E', &src[pos..])?;
        let candidate = pos + rel;
        if candidate + 1 < len && src[candidate + 1] == b'I' {
            let preceded_ok = candidate == start_after_id || is_pdf_ws(src[candidate - 1]);
            let followed_ok = candidate + 2 >= len || is_pdf_ws(src[candidate + 2]);
            if preceded_ok && followed_ok {
                return Some(candidate + 2);
            }
        }
        pos = candidate + 1;
    }
    None
}

/// Fast ASCII PDF number parser (ISO 32000-1 Section 7.3.3 — integers & real numbers, no scientific notation).
#[inline]
pub fn parse_pdf_number(raw: &[u8]) -> Option<f64> {
    if raw.is_empty() {
        return None;
    }
    let first = raw[0];
    if !first.is_ascii_digit() && first != b'+' && first != b'-' && first != b'.' {
        return None;
    }
    let mut has_digit = false;
    let mut seen_dot = false;
    for (idx, &b) in raw.iter().enumerate() {
        if b.is_ascii_digit() {
            has_digit = true;
        } else if b == b'.' && !seen_dot {
            seen_dot = true;
        } else if (b == b'+' || b == b'-') && idx == 0 {
            continue;
        } else {
            return None;
        }
    }
    if !has_digit {
        return None;
    }
    let s = std::str::from_utf8(raw).ok()?;
    let v = s.parse::<f64>().ok()?;
    if v.is_finite() {
        Some(v)
    } else {
        None
    }
}

/// Item parsed inside a `[...]` `TJ` array operand, preserving exact byte offsets in the source stream.
#[derive(Debug, Clone, Copy, PartialEq)]
pub enum TjArrayItem {
    Text {
        start: usize,
        end: usize,
        is_hex: bool,
        glyph_count: usize,
        space_count: usize,
    },
    Adjustment {
        start: usize,
        end: usize,
        /// ISO 32000-1 adjustment in thousandths of an em (negative shifts right).
        value: f64,
    },
}

/// Parses individual text strings and numeric kerning adjustments inside a `[...]` `TJ` array.
pub fn parse_tj_array_items(
    src: &[u8],
    array_start: usize,
    array_end: usize,
    limits: &EngineLimits,
) -> AntResult<Vec<TjArrayItem>> {
    if array_end <= array_start + 1 || array_end > src.len() {
        return Ok(Vec::new());
    }
    let mut items = Vec::with_capacity(8);
    let mut i = array_start + 1; // skip '['
    let end = if src[array_end - 1] == b']' {
        array_end - 1
    } else {
        array_end
    };

    while i < end {
        let ch = src[i];
        if is_pdf_ws(ch) {
            i += 1;
            continue;
        }
        if ch == b'%' {
            if let Some(rel) = memchr2(b'\n', b'\r', &src[i..end]) {
                i += rel + 1;
            } else {
                break;
            }
            continue;
        }
        if ch == b'(' {
            let start = i;
            i += 1;
            let mut depth = 1usize;
            while i < end && depth > 0 {
                if src[i] == b'\\' {
                    i = (i + 2).min(end);
                    continue;
                }
                if src[i] == b'(' {
                    depth += 1;
                    if depth > limits.max_nesting_depth {
                        return Err(AntError::NestingDepthExceeded {
                            max_depth: limits.max_nesting_depth,
                        });
                    }
                } else if src[i] == b')' {
                    depth -= 1;
                }
                i += 1;
            }
            let (glyphs, spaces) = count_literal_string_glyphs(&src[start..i]);
            items.push(TjArrayItem::Text {
                start,
                end: i,
                is_hex: false,
                glyph_count: glyphs,
                space_count: spaces,
            });
            continue;
        }
        if ch == b'<' {
            let start = i;
            i += 1;
            if let Some(rel) = memchr(b'>', &src[i..end]) {
                i += rel + 1;
            } else {
                i = end;
            }
            let (glyphs, spaces) = count_hex_string_glyphs(&src[start..i]);
            items.push(TjArrayItem::Text {
                start,
                end: i,
                is_hex: true,
                glyph_count: glyphs,
                space_count: spaces,
            });
            continue;
        }
        let start = i;
        while i < end && !is_pdf_ws(src[i]) && !is_pdf_delim(src[i]) {
            i += 1;
        }
        if i == start {
            i += 1;
            continue;
        }
        if let Some(val) = parse_pdf_number(&src[start..i]) {
            items.push(TjArrayItem::Adjustment {
                start,
                end: i,
                value: val,
            });
        }
    }

    Ok(items)
}

/// Counts decoded glyphs and ASCII spaces inside a PDF literal string `(...)`.
pub fn count_literal_string_glyphs(raw: &[u8]) -> (usize, usize) {
    if raw.len() < 2 {
        return (0, 0);
    }
    let inner = &raw[1..raw
        .len()
        .saturating_sub(if raw.ends_with(b")") { 1 } else { 0 })];
    let mut i = 0usize;
    let mut glyphs = 0usize;
    let mut spaces = 0usize;
    while i < inner.len() {
        let b = inner[i];
        if b == b'\\' && i + 1 < inner.len() {
            let next = inner[i + 1];
            // Line continuation: backslash + LF / CRLF produces zero glyphs
            if next == b'\n' {
                i += 2;
                continue;
            }
            if next == b'\r' {
                i += if i + 2 < inner.len() && inner[i + 2] == b'\n' {
                    3
                } else {
                    2
                };
                continue;
            }
            // Octal escape \ddd (1..3 octal digits)
            if (b'0'..=b'7').contains(&next) {
                let mut val: u16 = (next - b'0') as u16;
                let mut consumed = 2;
                for _ in 0..2 {
                    if i + consumed < inner.len() && (b'0'..=b'7').contains(&inner[i + consumed]) {
                        val = val * 8 + (inner[i + consumed] - b'0') as u16;
                        consumed += 1;
                    } else {
                        break;
                    }
                }
                glyphs += 1;
                if (val & 0xff) == 0x20 {
                    spaces += 1;
                }
                i += consumed;
                continue;
            }
            glyphs += 1;
            i += 2;
            continue;
        }
        glyphs += 1;
        if b == b' ' {
            spaces += 1;
        }
        i += 1;
    }
    (glyphs, spaces)
}

/// Counts decoded glyphs and spaces inside a PDF hex string `<...>`.
/// Automatically accounts for 2-byte CID / Identity-H hex strings (common in `pdf-lib` & embedded Unicode PDFs!).
pub fn count_hex_string_glyphs(raw: &[u8]) -> (usize, usize) {
    if raw.len() < 2 {
        return (0, 0);
    }
    let inner = &raw[1..raw
        .len()
        .saturating_sub(if raw.ends_with(b">") { 1 } else { 0 })];
    let mut hex_digits = Vec::with_capacity(inner.len());
    for &b in inner {
        if b.is_ascii_hexdigit() {
            hex_digits.push(b);
        }
    }
    if hex_digits.is_empty() {
        return (0, 0);
    }
    let byte_count = hex_digits.len().div_ceil(2);
    // Detect 2-byte CID / Identity-H encoding (even byte count >= 2 with frequent high-byte 0x00 or >= 4 hex digits per glyph)
    let mut zero_high_bytes = 0usize;
    let mut spaces = 0usize;
    if byte_count >= 2 && byte_count % 2 == 0 {
        let pairs = byte_count / 2;
        for p in 0..pairs {
            let hi = hex_byte(&hex_digits, p * 4);
            let lo = hex_byte(&hex_digits, p * 4 + 2);
            if hi == 0x00 || hi == 0x01 || hi == 0x02 {
                zero_high_bytes += 1;
            }
            if hi == 0x00 && (lo == 0x20 || lo == 0x03) {
                spaces += 1;
            }
        }
        if zero_high_bytes * 2 >= pairs {
            return (pairs, spaces);
        }
    }
    // Single-byte hex encoding
    let mut single_spaces = 0usize;
    for b_idx in 0..byte_count {
        if hex_byte(&hex_digits, b_idx * 2) == 0x20 {
            single_spaces += 1;
        }
    }
    (byte_count, single_spaces)
}

#[inline]
fn hex_nibble(b: u8) -> u8 {
    match b {
        b'0'..=b'9' => b - b'0',
        b'a'..=b'f' => b - b'a' + 10,
        b'A'..=b'F' => b - b'A' + 10,
        _ => 0,
    }
}

#[inline]
fn hex_byte(digits: &[u8], offset: usize) -> u8 {
    let hi = digits.get(offset).copied().map(hex_nibble).unwrap_or(0);
    let lo = digits.get(offset + 1).copied().map(hex_nibble).unwrap_or(0);
    (hi << 4) | lo
}
