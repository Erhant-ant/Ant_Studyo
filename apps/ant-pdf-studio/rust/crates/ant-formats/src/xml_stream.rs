use std::borrow::Cow;

use ant_core::{AntError, AntResult};
use memchr::{memchr, memmem};

pub const MAX_XML_DEPTH: usize = 64;
pub const MAX_XML_ELEMENTS: usize = 500_000;
pub const MAX_XML_ATTRS: usize = 128;

#[derive(Debug, Clone)]
pub struct XmlAttr<'a> {
    pub name: &'a str,
    pub value: Cow<'a, str>,
}

pub enum XmlEvent<'a> {
    StartElement {
        name: &'a str,
        attrs: Vec<XmlAttr<'a>>,
        self_closing: bool,
    },
    EndElement {
        name: &'a str,
    },
    Text(Cow<'a, str>),
    CData(&'a str),
}

/// Decodes standard XML character & named entities with a zero-allocation fast path when no `&` is present.
pub fn decode_xml_entities<'a>(raw: &'a str) -> Cow<'a, str> {
    if !raw.as_bytes().contains(&b'&') {
        return Cow::Borrowed(raw);
    }

    let bytes = raw.as_bytes();
    let mut out = String::with_capacity(raw.len());
    let mut i = 0usize;
    let mut last_copied = 0usize;

    while let Some(rel) = memchr(b'&', &bytes[i..]) {
        let amp = i + rel;
        if let Some(semi_rel) = memchr(b';', &bytes[amp + 1..]) {
            let semi = amp + 1 + semi_rel;
            let entity = &raw[amp + 1..semi];
            let replacement: Option<Cow<'static, str>> = match entity {
                "amp" => Some(Cow::Borrowed("&")),
                "lt" => Some(Cow::Borrowed("<")),
                "gt" => Some(Cow::Borrowed(">")),
                "quot" => Some(Cow::Borrowed("\"")),
                "apos" => Some(Cow::Borrowed("'")),
                _ if entity.starts_with('#') => {
                    let code_opt = if let Some(hex) = entity
                        .strip_prefix("#x")
                        .or_else(|| entity.strip_prefix("#X"))
                    {
                        u32::from_str_radix(hex, 16).ok()
                    } else {
                        entity[1..].parse::<u32>().ok()
                    };
                    code_opt
                        .and_then(char::from_u32)
                        .map(|c| Cow::Owned(c.to_string()))
                }
                _ => None,
            };

            if let Some(rep) = replacement {
                out.push_str(&raw[last_copied..amp]);
                out.push_str(&rep);
                last_copied = semi + 1;
                i = semi + 1;
                continue;
            }
        }
        i = amp + 1;
    }

    out.push_str(&raw[last_copied..]);
    Cow::Owned(out)
}

#[inline]
fn is_xml_ws(b: u8) -> bool {
    matches!(b, b' ' | b'\t' | b'\r' | b'\n')
}

#[inline]
fn is_name_char(b: u8) -> bool {
    !is_xml_ws(b) && !matches!(b, b'=' | b'/' | b'>' | b'<' | b'"' | b'\'' | b'?')
}

/// Bounded, zero-DOM-tree streaming XML scanner validating tag nesting and rejecting malformed markup.
pub fn parse_xml_stream<'a, F>(input: &'a str, mut on_event: F) -> AntResult<()>
where
    F: FnMut(XmlEvent<'a>) -> AntResult<()>,
{
    let xml = input.strip_prefix('\u{feff}').unwrap_or(input);
    let bytes = xml.as_bytes();
    let len = bytes.len();
    let mut pos = 0usize;
    let mut stack: Vec<&'a str> = Vec::with_capacity(16);
    let mut element_count = 0usize;
    let mut saw_root = false;

    let cdata_end_finder = memmem::Finder::new(b"]]>");
    let comment_end_finder = memmem::Finder::new(b"-->");
    let pi_end_finder = memmem::Finder::new(b"?>");

    while pos < len {
        if let Some(lt_rel) = memchr(b'<', &bytes[pos..]) {
            if lt_rel > 0 {
                let text_slice = &xml[pos..pos + lt_rel];
                if !stack.is_empty() {
                    on_event(XmlEvent::Text(decode_xml_entities(text_slice)))?;
                } else if !text_slice.bytes().all(is_xml_ws) {
                    return Err(AntError::InvalidArchive {
                        message: "Unexpected text outside XML root element.".to_string(),
                    });
                }
            }
            pos += lt_rel;
        } else {
            let tail = &xml[pos..];
            if !stack.is_empty() {
                return Err(AntError::InvalidArchive {
                    message: "Unexpected EOF inside unclosed XML element.".to_string(),
                });
            }
            if !tail.bytes().all(is_xml_ws) {
                return Err(AntError::InvalidArchive {
                    message: "Unexpected trailing content after XML root.".to_string(),
                });
            }
            break;
        }

        // Now bytes[pos] == b'<'
        if pos + 1 >= len {
            return Err(AntError::InvalidArchive {
                message: "Truncated XML tag at EOF.".to_string(),
            });
        }

        match bytes[pos + 1] {
            b'?' => {
                // Processing instruction <?...?>
                let Some(end_rel) = pi_end_finder.find(&bytes[pos + 2..]) else {
                    return Err(AntError::InvalidArchive {
                        message: "Unterminated XML processing instruction.".to_string(),
                    });
                };
                pos = pos + 2 + end_rel + 2;
            }
            b'!' => {
                if bytes[pos..].starts_with(b"<![CDATA[") {
                    let start = pos + 9;
                    let Some(end_rel) = cdata_end_finder.find(&bytes[start..]) else {
                        return Err(AntError::InvalidArchive {
                            message: "Unterminated XML CDATA section.".to_string(),
                        });
                    };
                    if !stack.is_empty() {
                        on_event(XmlEvent::CData(&xml[start..start + end_rel]))?;
                    }
                    pos = start + end_rel + 3;
                } else if bytes[pos..].starts_with(b"<!--") {
                    let start = pos + 4;
                    let Some(end_rel) = comment_end_finder.find(&bytes[start..]) else {
                        return Err(AntError::InvalidArchive {
                            message: "Unterminated XML comment.".to_string(),
                        });
                    };
                    pos = start + end_rel + 3;
                } else if bytes[pos..].starts_with(b"<!DOCTYPE")
                    || bytes[pos..].starts_with(b"<!doctype")
                {
                    // Skip safe DOCTYPE while strictly blocking any embedded <!ENTITY declaration
                    let start = pos + 9;
                    let mut i = start;
                    let mut bracket_depth = 0usize;
                    let mut closed = false;
                    while i < len {
                        match bytes[i] {
                            b'[' => bracket_depth += 1,
                            b']' => bracket_depth = bracket_depth.saturating_sub(1),
                            b'>' if bracket_depth == 0 => {
                                if memmem::find(&bytes[start..i], b"<!ENTITY").is_some()
                                    || memmem::find(&bytes[start..i], b"<!entity").is_some()
                                {
                                    return Err(AntError::XmlEntityBombDetected {
                                        entry: "content.xml".to_string(),
                                    });
                                }
                                pos = i + 1;
                                closed = true;
                                break;
                            }
                            _ => {}
                        }
                        i += 1;
                    }
                    if !closed {
                        return Err(AntError::InvalidArchive {
                            message: "Unterminated XML DOCTYPE declaration.".to_string(),
                        });
                    }
                } else {
                    return Err(AntError::InvalidArchive {
                        message: "Unsupported or malformed XML markup declaration.".to_string(),
                    });
                }
            }
            b'/' => {
                // Closing tag </name>
                let mut i = pos + 2;
                let name_start = i;
                while i < len && is_name_char(bytes[i]) {
                    i += 1;
                }
                let name = &xml[name_start..i];
                if name.is_empty() {
                    return Err(AntError::InvalidArchive {
                        message: "Empty XML closing tag name.".to_string(),
                    });
                }
                while i < len && is_xml_ws(bytes[i]) {
                    i += 1;
                }
                if i >= len || bytes[i] != b'>' {
                    return Err(AntError::InvalidArchive {
                        message: format!("Malformed XML closing tag </{name}>."),
                    });
                }
                match stack.pop() {
                    Some(expected) if expected == name => {
                        on_event(XmlEvent::EndElement { name })?;
                    }
                    Some(expected) => {
                        return Err(AntError::InvalidArchive {
                            message: format!(
                                "Mismatched XML closing tag: expected </{expected}>, found </{name}>."
                            ),
                        });
                    }
                    None => {
                        return Err(AntError::InvalidArchive {
                            message: format!(
                                "Unexpected XML closing tag </{name}> with empty stack."
                            ),
                        });
                    }
                }
                pos = i + 1;
            }
            _ => {
                // Opening or self-closing tag <name attr="val" ... />
                element_count += 1;
                if element_count > MAX_XML_ELEMENTS {
                    return Err(AntError::TokenLimitExceeded {
                        max_tokens: MAX_XML_ELEMENTS,
                    });
                }

                let mut i = pos + 1;
                let name_start = i;
                while i < len && is_name_char(bytes[i]) {
                    i += 1;
                }
                let name = &xml[name_start..i];
                if name.is_empty() {
                    return Err(AntError::InvalidArchive {
                        message: "Empty XML opening tag name.".to_string(),
                    });
                }

                let mut attrs: Vec<XmlAttr<'a>> = Vec::new();
                let mut self_closing = false;

                loop {
                    while i < len && is_xml_ws(bytes[i]) {
                        i += 1;
                    }
                    if i >= len {
                        return Err(AntError::InvalidArchive {
                            message: format!("Unterminated XML opening tag <{name}>."),
                        });
                    }
                    if bytes[i] == b'>' {
                        i += 1;
                        break;
                    }
                    if bytes[i] == b'/' {
                        if i + 1 < len && bytes[i + 1] == b'>' {
                            self_closing = true;
                            i += 2;
                            break;
                        }
                        return Err(AntError::InvalidArchive {
                            message: format!("Malformed self-closing XML tag <{name}/>."),
                        });
                    }

                    if attrs.len() >= MAX_XML_ATTRS {
                        return Err(AntError::TokenLimitExceeded {
                            max_tokens: MAX_XML_ATTRS,
                        });
                    }

                    let attr_start = i;
                    while i < len && is_name_char(bytes[i]) {
                        i += 1;
                    }
                    let attr_name = &xml[attr_start..i];
                    if attr_name.is_empty() {
                        return Err(AntError::InvalidArchive {
                            message: format!("Invalid XML attribute name inside <{name}>."),
                        });
                    }
                    while i < len && is_xml_ws(bytes[i]) {
                        i += 1;
                    }
                    if i >= len || bytes[i] != b'=' {
                        return Err(AntError::InvalidArchive {
                            message: format!(
                                "Missing '=' after XML attribute '{attr_name}' in <{name}>."
                            ),
                        });
                    }
                    i += 1;
                    while i < len && is_xml_ws(bytes[i]) {
                        i += 1;
                    }
                    if i >= len || (bytes[i] != b'"' && bytes[i] != b'\'') {
                        return Err(AntError::InvalidArchive {
                            message: format!(
                                "Unquoted XML attribute value for '{attr_name}' in <{name}>."
                            ),
                        });
                    }
                    let quote = bytes[i];
                    i += 1;
                    let val_start = i;
                    let Some(q_rel) = memchr(quote, &bytes[i..]) else {
                        return Err(AntError::InvalidArchive {
                            message: format!(
                                "Unterminated XML attribute value for '{attr_name}' in <{name}>."
                            ),
                        });
                    };
                    let val_raw = &xml[val_start..val_start + q_rel];
                    attrs.push(XmlAttr {
                        name: attr_name,
                        value: decode_xml_entities(val_raw),
                    });
                    i = val_start + q_rel + 1;
                }

                saw_root = true;
                if !self_closing {
                    if stack.len() >= MAX_XML_DEPTH {
                        return Err(AntError::NestingDepthExceeded {
                            max_depth: MAX_XML_DEPTH,
                        });
                    }
                    stack.push(name);
                }

                on_event(XmlEvent::StartElement {
                    name,
                    attrs,
                    self_closing,
                })?;

                pos = i;
            }
        }
    }

    if !stack.is_empty() {
        return Err(AntError::InvalidArchive {
            message: format!(
                "Unclosed XML element <{}> at EOF.",
                stack.last().unwrap_or(&"")
            ),
        });
    }
    if !saw_root {
        return Err(AntError::InvalidArchive {
            message: "Empty XML document: no root element found.".to_string(),
        });
    }

    Ok(())
}
