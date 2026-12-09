use serde::Serialize;
use unicode_segmentation::UnicodeSegmentation;

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TextMetrics {
    pub words: usize,
    pub characters: usize,
    pub characters_no_spaces: usize,
    pub graphemes: usize,
    pub sentences: usize,
    pub paragraphs: usize,
}

/// Computes Unicode-accurate text metrics (Turkish/multilingual safe).
pub fn analyze_metrics(input: &str) -> TextMetrics {
    let trimmed = input.trim();
    if trimmed.is_empty() {
        return TextMetrics {
            words: 0,
            characters: 0,
            characters_no_spaces: 0,
            graphemes: 0,
            sentences: 0,
            paragraphs: 0,
        };
    }

    let words = input.unicode_words().count();
    let characters = input.chars().count();
    let characters_no_spaces = input.chars().filter(|c| !c.is_whitespace()).count();
    let graphemes = input.graphemes(true).count();
    let sentences = input
        .unicode_sentences()
        .filter(|s| s.unicode_words().next().is_some())
        .count();
    let paragraphs = input
        .split('\n')
        .map(str::trim)
        .filter(|line| !line.is_empty())
        .count();

    TextMetrics {
        words,
        characters,
        characters_no_spaces,
        graphemes,
        sentences,
        paragraphs,
    }
}

/// Converts text to lowercase while strictly preserving Turkish `I -> ı` and `İ -> i`.
pub fn to_turkish_lower(input: &str) -> String {
    let mut out = String::with_capacity(input.len());
    for ch in input.chars() {
        match ch {
            'I' => out.push('ı'),
            'İ' => out.push('i'),
            _ => {
                for lower in ch.to_lowercase() {
                    out.push(lower);
                }
            }
        }
    }
    out
}

/// Converts text to uppercase while strictly preserving Turkish `i -> İ` and `ı -> I`.
pub fn to_turkish_upper(input: &str) -> String {
    let mut out = String::with_capacity(input.len());
    for ch in input.chars() {
        match ch {
            'i' => out.push('İ'),
            'ı' => out.push('I'),
            _ => {
                for upper in ch.to_uppercase() {
                    out.push(upper);
                }
            }
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn counts_turkish_academic_text_accurately() {
        let sample = "İstanbul Üniversitesi eğitim araştırmaları yürütmektedir.\n\nİstatistiksel anlamlılık (p < 0.05) doğrulanmıştır.";
        let metrics = analyze_metrics(sample);
        assert_eq!(metrics.paragraphs, 2);
        assert_eq!(metrics.sentences, 2);
        assert!(metrics.words >= 10);
        assert!(metrics.graphemes > 0);
    }

    #[test]
    fn preserves_turkish_dotted_and_dotless_i_casing() {
        assert_eq!(to_turkish_lower("İSTANBUL IŞIKLI"), "istanbul ışıklı");
        assert_eq!(to_turkish_upper("istanbul ışıklı"), "İSTANBUL IŞIKLI");
    }
}
