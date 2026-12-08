use memchr::memchr;

/// Returns true if an archive entry path represents an XML / XHTML / SVG / OOXML / ODF manifest file
/// that should be audited for XML External Entity (`<!ENTITY`) / Billion Laughs declarations.
pub fn is_xml_like_entry(entry_name: &str) -> bool {
    let lower = entry_name.to_ascii_lowercase();
    lower.ends_with(".xml")
        || lower.ends_with(".rels")
        || lower.ends_with(".xhtml")
        || lower.ends_with(".opf")
        || lower.ends_with(".ncx")
        || lower.ends_with(".svg")
}

/// Case-insensitive scan for `<!ENTITY` declarations (XXE / Billion Laughs defense)
/// directly over raw UTF-8/ASCII XML bytes with zero allocation.
pub fn contains_xml_entity_decl(data: &[u8]) -> bool {
    let mut i = 0usize;
    while let Some(rel) = memchr(b'<', &data[i..]) {
        let pos = i + rel;
        if pos + 8 <= data.len() {
            let slice = &data[pos..pos + 8];
            if slice[1] == b'!'
                && slice[2].eq_ignore_ascii_case(&b'E')
                && slice[3].eq_ignore_ascii_case(&b'N')
                && slice[4].eq_ignore_ascii_case(&b'T')
                && slice[5].eq_ignore_ascii_case(&b'I')
                && slice[6].eq_ignore_ascii_case(&b'T')
                && slice[7].eq_ignore_ascii_case(&b'Y')
            {
                // Confirm word boundary (whitespace or '%' parameter entity after `<!ENTITY`)
                if pos + 8 == data.len()
                    || data[pos + 8].is_ascii_whitespace()
                    || data[pos + 8] == b'%'
                {
                    return true;
                }
            }
        }
        i = pos + 1;
    }
    false
}

/// Streaming chunked detector for `<!ENTITY` that handles matches split across 16 KiB buffer boundaries.
pub struct StreamingEntityScanner {
    tail: [u8; 16],
    tail_len: usize,
    detected: bool,
}

impl Default for StreamingEntityScanner {
    fn default() -> Self {
        Self::new()
    }
}

impl StreamingEntityScanner {
    pub fn new() -> Self {
        Self {
            tail: [0u8; 16],
            tail_len: 0,
            detected: false,
        }
    }

    pub fn feed(&mut self, chunk: &[u8]) -> bool {
        if self.detected {
            return true;
        }
        if self.tail_len > 0 {
            let mut bridge = [0u8; 32];
            bridge[..self.tail_len].copy_from_slice(&self.tail[..self.tail_len]);
            let take = chunk.len().min(16);
            bridge[self.tail_len..self.tail_len + take].copy_from_slice(&chunk[..take]);
            if contains_xml_entity_decl(&bridge[..self.tail_len + take]) {
                self.detected = true;
                return true;
            }
        }
        if contains_xml_entity_decl(chunk) {
            self.detected = true;
            return true;
        }
        let keep = chunk.len().min(16);
        if keep == 16 {
            self.tail.copy_from_slice(&chunk[chunk.len() - 16..]);
            self.tail_len = 16;
        } else if keep > 0 {
            let total = (self.tail_len + keep).min(16);
            let drop_old = (self.tail_len + keep).saturating_sub(16);
            let remain_old = self.tail_len - drop_old;
            self.tail.copy_within(drop_old..self.tail_len, 0);
            self.tail[remain_old..remain_old + keep].copy_from_slice(chunk);
            self.tail_len = total;
        }
        false
    }
}
