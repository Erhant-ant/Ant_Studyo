use memchr::memmem;
use unicode_normalization::UnicodeNormalization;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct MatchOptions {
    pub case_sensitive: bool,
    pub whole_word: bool,
    pub turkish_aware: bool,
}

impl Default for MatchOptions {
    fn default() -> Self {
        Self {
            case_sensitive: false,
            whole_word: false,
            turkish_aware: true,
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct TextMatch {
    /// Character (Unicode scalar) start offset in NFC-normalized haystack.
    pub start: usize,
    /// Character (Unicode scalar) end offset (exclusive) in NFC-normalized haystack.
    pub end: usize,
    pub snippet: String,
}

/// Normalizes a string to Unicode NFC with an O(1) zero-work fast path for pure ASCII.
pub fn normalize_nfc(text: &str) -> String {
    if text.is_ascii() {
        return text.to_string();
    }
    text.nfc().collect()
}

/// Performs exact Turkish (`tr-TR`) or standard Unicode case folding over an already-NFC string.
///
/// Turkish rules (Unicode SpecialCasing.txt):
/// - `İ` (`U+0130`) -> `i` (`U+0069`)
/// - `I` (`U+0049`) -> `ı` (`U+0131`)
/// - All other uppercase code points -> Unicode `to_lowercase()` (`Ç->ç`, `Ğ->ğ`, `Ö->ö`, `Ş->ş`, `Ü->ü`, etc.)
pub fn fold_case_nfc(nfc: &str, turkish_aware: bool) -> String {
    if nfc.is_ascii() {
        if !turkish_aware {
            return nfc.to_ascii_lowercase();
        }
        let mut out = String::with_capacity(nfc.len() + 8);
        for b in nfc.bytes() {
            if b == b'I' {
                out.push('\u{0131}');
            } else {
                out.push((b.to_ascii_lowercase()) as char);
            }
        }
        return out;
    }

    let mut out = String::with_capacity(nfc.len());
    if turkish_aware {
        for ch in nfc.chars() {
            match ch {
                '\u{0130}' => out.push('i'),
                'I' => out.push('\u{0131}'),
                other => {
                    for lc in other.to_lowercase() {
                        out.push(lc);
                    }
                }
            }
        }
    } else {
        for ch in nfc.chars() {
            for lc in ch.to_lowercase() {
                out.push(lc);
            }
        }
    }
    out
}

pub fn fold_case(text: &str, turkish_aware: bool) -> String {
    let nfc = normalize_nfc(text);
    fold_case_nfc(&nfc, turkish_aware)
}

/// Builds the superset trigram lookup string where BOTH `'ı'` and `'i'` (and `'İ'`, `'I'`)
/// map to `'i'`. Used ONLY as a candidate pre-filter so one compact inverted trigram index
/// serves `turkishAware=true`, `turkishAware=false`, AND `caseSensitive=true` with zero false negatives.
pub fn fold_trigram_superset_nfc(nfc: &str) -> String {
    let mut out = String::with_capacity(nfc.len());
    for ch in nfc.chars() {
        match ch {
            'I' | '\u{0130}' | '\u{0131}' => out.push('i'),
            other => {
                for lc in other.to_lowercase() {
                    if lc == '\u{0131}' {
                        out.push('i');
                    } else if lc != '\u{0307}' {
                        out.push(lc);
                    }
                }
            }
        }
    }
    out
}

/// Packs 3 Unicode scalar values (21 bits each) losslessly into a single `u64` trigram key.
#[inline]
pub fn pack_trigram(a: char, b: char, c: char) -> u64 {
    ((a as u64) << 42) | ((b as u64) << 21) | (c as u64)
}

#[inline]
pub fn is_word_char(ch: char) -> bool {
    ch.is_alphanumeric() || ch == '_'
}

/// Checks if a single character folds 1-to-1 under Turkish `tr-TR` rules across an entire NFC string.
pub fn is_one_to_one_turkish_fold(nfc: &str, folded_tr: &str) -> bool {
    nfc.chars().count() == folded_tr.chars().count()
}

/// Collapses consecutive whitespace into a single ASCII space and trims leading/trailing whitespace.
fn collapse_whitespace(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    let mut prev_ws = true;
    for ch in s.chars() {
        if ch.is_whitespace() {
            if !prev_ws {
                out.push(' ');
                prev_ws = true;
            }
        } else {
            out.push(ch);
            prev_ws = false;
        }
    }
    if out.ends_with(' ') {
        out.pop();
    }
    out
}

fn build_snippet_from_char_range(raw_chars: &[char], orig_start: usize, orig_end: usize) -> String {
    let snippet_start = orig_start.saturating_sub(45);
    let snippet_end = (orig_end + 55).min(raw_chars.len());
    let body: String = raw_chars[snippet_start..snippet_end].iter().collect();
    let collapsed = collapse_whitespace(&body);
    let mut out = String::with_capacity(collapsed.len() + 6);
    if snippet_start > 0 {
        out.push('…');
    }
    out.push_str(&collapsed);
    if snippet_end < raw_chars.len() {
        out.push('…');
    }
    out
}

/// Exact match counter + bounded snippet builder operating directly over a pre-normalized
/// (and optionally pre-folded) page string. Avoids building snippets beyond `max_snippets`
/// and avoids full char-vector allocation when zero matches exist.
pub fn count_and_snippet_matches(
    raw_nfc: &str,
    prefolded_tr: Option<(&str, bool)>,
    query_nfc: &str,
    folded_query: &str,
    opts: MatchOptions,
    max_snippets: usize,
) -> (usize, Vec<String>) {
    if query_nfc.is_empty() || folded_query.is_empty() {
        return (0, Vec::new());
    }

    let owned_folded: String;
    let (search_haystack, is_1to1): (&str, bool) = if opts.case_sensitive {
        (raw_nfc, true)
    } else if opts.turkish_aware {
        if let Some((pre, one_to_one)) = prefolded_tr {
            (pre, one_to_one)
        } else {
            owned_folded = fold_case_nfc(raw_nfc, true);
            let one_to_one = is_one_to_one_turkish_fold(raw_nfc, &owned_folded);
            (&owned_folded, one_to_one)
        }
    } else {
        owned_folded = fold_case_nfc(raw_nfc, false);
        let one_to_one = raw_nfc.chars().count() == owned_folded.chars().count();
        (&owned_folded, one_to_one)
    };

    let needle = if opts.case_sensitive {
        query_nfc
    } else {
        folded_query
    };
    if needle.len() > search_haystack.len() {
        return (0, Vec::new());
    }

    let finder = memmem::Finder::new(needle.as_bytes());
    let mut search_byte = 0usize;
    let mut match_count = 0usize;
    let mut snippet_byte_ranges: Vec<(usize, usize)> = Vec::new();

    while search_byte <= search_haystack.len() - needle.len() {
        let Some(rel) = finder.find(&search_haystack.as_bytes()[search_byte..]) else {
            break;
        };
        let b_start = search_byte + rel;
        let b_end = b_start + needle.len();

        // Guard against matching mid-UTF-8 codepoint (guaranteed aligned for valid UTF-8, still safe).
        if !search_haystack.is_char_boundary(b_start) || !search_haystack.is_char_boundary(b_end) {
            search_byte = b_start + 1;
            continue;
        }

        let mut valid = true;
        if opts.whole_word {
            let prev_ch = search_haystack[..b_start].chars().next_back();
            let next_ch = search_haystack[b_end..].chars().next();
            if prev_ch.is_some_and(is_word_char) || next_ch.is_some_and(is_word_char) {
                valid = false;
            }
        }

        if valid {
            match_count += 1;
            if snippet_byte_ranges.len() < max_snippets {
                snippet_byte_ranges.push((b_start, b_end));
            }
        }

        search_byte = b_end;
    }

    if snippet_byte_ranges.is_empty() {
        return (match_count, Vec::new());
    }

    // Materialize snippets lazily ONLY for the tiny set of requested snippets (`<= max_snippets`).
    let raw_chars: Vec<char> = raw_nfc.chars().collect();
    let mut snippets = Vec::with_capacity(snippet_byte_ranges.len());

    if is_1to1 {
        for (b_start, b_end) in snippet_byte_ranges {
            let orig_start = search_haystack[..b_start].chars().count();
            let match_chars = search_haystack[b_start..b_end].chars().count();
            let orig_end = (orig_start + match_chars).min(raw_chars.len());
            snippets.push(build_snippet_from_char_range(
                &raw_chars, orig_start, orig_end,
            ));
        }
    } else {
        // Rare non-1:1 expansion fallback (e.g. non-Turkish `'İ'.to_lowercase()` -> `"i\u{0307}"`):
        // map each folded char index back to its source char index accurately.
        let mut orig_index_of_folded: Vec<usize> = Vec::with_capacity(raw_chars.len() + 8);
        for (orig_idx, &ch) in raw_chars.iter().enumerate() {
            if opts.turkish_aware {
                match ch {
                    '\u{0130}' | 'I' => orig_index_of_folded.push(orig_idx),
                    other => {
                        for _ in other.to_lowercase() {
                            orig_index_of_folded.push(orig_idx);
                        }
                    }
                }
            } else {
                for _ in ch.to_lowercase() {
                    orig_index_of_folded.push(orig_idx);
                }
            }
        }

        for (b_start, b_end) in snippet_byte_ranges {
            let f_start = search_haystack[..b_start].chars().count();
            let f_len = search_haystack[b_start..b_end].chars().count();
            let f_end = f_start + f_len;
            let orig_start = orig_index_of_folded.get(f_start).copied().unwrap_or(0);
            let orig_end = orig_index_of_folded
                .get(f_end.saturating_sub(1))
                .map(|idx| idx + 1)
                .unwrap_or(orig_start + 1)
                .min(raw_chars.len());
            snippets.push(build_snippet_from_char_range(
                &raw_chars, orig_start, orig_end,
            ));
        }
    }

    (match_count, snippets)
}

/// Standalone full match finder (exact parity with `turkishLocale.ts::findTextMatches`).
pub fn find_text_matches(haystack: &str, query: &str, opts: MatchOptions) -> Vec<TextMatch> {
    let query_nfc = normalize_nfc(query);
    if query_nfc.is_empty() {
        return Vec::new();
    }
    let raw_nfc = normalize_nfc(haystack);
    let needle = if opts.case_sensitive {
        query_nfc.clone()
    } else {
        fold_case_nfc(&query_nfc, opts.turkish_aware)
    };
    if needle.is_empty() {
        return Vec::new();
    }

    let search_haystack = if opts.case_sensitive {
        raw_nfc.clone()
    } else {
        fold_case_nfc(&raw_nfc, opts.turkish_aware)
    };
    if needle.len() > search_haystack.len() {
        return Vec::new();
    }

    let finder = memmem::Finder::new(needle.as_bytes());
    let mut byte_hits = Vec::new();
    let mut pos = 0usize;

    while pos <= search_haystack.len() - needle.len() {
        let Some(rel) = finder.find(&search_haystack.as_bytes()[pos..]) else {
            break;
        };
        let b_start = pos + rel;
        let b_end = b_start + needle.len();
        if !search_haystack.is_char_boundary(b_start) || !search_haystack.is_char_boundary(b_end) {
            pos = b_start + 1;
            continue;
        }
        let mut valid = true;
        if opts.whole_word {
            let prev_ch = search_haystack[..b_start].chars().next_back();
            let next_ch = search_haystack[b_end..].chars().next();
            if prev_ch.is_some_and(is_word_char) || next_ch.is_some_and(is_word_char) {
                valid = false;
            }
        }
        if valid {
            byte_hits.push((b_start, b_end));
        }
        pos = b_end;
    }

    if byte_hits.is_empty() {
        return Vec::new();
    }

    let raw_chars: Vec<char> = raw_nfc.chars().collect();
    let is_1to1 = raw_chars.len() == search_haystack.chars().count();
    let mut orig_map: Vec<usize> = Vec::new();
    if !is_1to1 {
        for (orig_idx, &ch) in raw_chars.iter().enumerate() {
            if opts.case_sensitive {
                orig_map.push(orig_idx);
            } else if opts.turkish_aware {
                match ch {
                    '\u{0130}' | 'I' => orig_map.push(orig_idx),
                    other => {
                        for _ in other.to_lowercase() {
                            orig_map.push(orig_idx);
                        }
                    }
                }
            } else {
                for _ in ch.to_lowercase() {
                    orig_map.push(orig_idx);
                }
            }
        }
    }

    let mut matches = Vec::with_capacity(byte_hits.len());
    for (b_start, b_end) in byte_hits {
        let f_start = search_haystack[..b_start].chars().count();
        let f_len = search_haystack[b_start..b_end].chars().count();
        let (orig_start, orig_end) = if is_1to1 {
            (f_start, (f_start + f_len).min(raw_chars.len()))
        } else {
            let s = orig_map.get(f_start).copied().unwrap_or(0);
            let e = orig_map
                .get((f_start + f_len).saturating_sub(1))
                .map(|i| i + 1)
                .unwrap_or(s + 1)
                .min(raw_chars.len());
            (s, e)
        };
        matches.push(TextMatch {
            start: orig_start,
            end: orig_end,
            snippet: build_snippet_from_char_range(&raw_chars, orig_start, orig_end),
        });
    }

    matches
}
