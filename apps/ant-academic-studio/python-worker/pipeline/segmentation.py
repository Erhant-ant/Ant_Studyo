"""Academic prose filtering, TR/EN language routing, and token-aware segmentation.

Design principles (Phase 5):
- Never feed bibliographies, direct blockquotes, pure citation lists, headings,
  tables, code, or equations as AI-authorship evidence — mark them `excluded`.
- Preserve exact character offsets (`start_char`, `end_char`) so Phase 6 ProseMirror
  decorations align cleanly without mutating the user's manuscript.
- Split sentences cleanly around Turkish/English academic abbreviations (`Dr.`, `Prof.`,
  `vd.`, `bkz.`, `et al.`, `e.g.`, `p < 0.05`) and decimal values (`0.01`, `0,05`).
- Route Turkish (`tr`) and English (`en`) segments independently.
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from typing import Literal

SegmentLanguage = Literal["tr", "en", "unknown"]
ExclusionReason = Literal[
    "bibliography_section",
    "heading_or_metadata",
    "direct_quote",
    "citation_or_doi_line",
    "table_or_code_or_formula",
]

# Standalone section headers that start the references section
_BIB_HEADER_RE = re.compile(
    r"^\s*(?:#{1,6}\s*)?(?:\d+(?:\.\d+)*\.?\s+)?"
    r"(?:kaynakça|kaynaklar|references|bibliography|works\s+cited)\s*:?\s*$",
    re.IGNORECASE,
)

# Standalone metadata / abstract headings
_META_HEADER_RE = re.compile(
    r"^\s*(?:#{1,6}\s*)?(?:\d+(?:\.\d+)*\.?\s+)?"
    r"(?:özet|abstract|giriş|introduction|yöntem|method|methodology|bulgular|results|"
    r"tartışma|discussion|sonuç|conclusion|sınırlılıklar|limitations|"
    r"anahtar\s+kelimeler\s*:.*|keywords\s*:.*)\s*$",
    re.IGNORECASE,
)

_DOI_OR_URL_RE = re.compile(r"(?:https?://\S+|10\.\d{4,9}/[-._;()/:A-Za-z0-9]+)", re.IGNORECASE)
_CITATION_PAREN_RE = re.compile(
    r"\([A-ZÇĞİÖŞÜ][^()]{1,90}?(?:19|20)\d{2}[a-z]?(?:;\s*[^()]+)?\)"
)
_WORD_RE = re.compile(r"[^\W_]+(?:['’-][^\W_]+)*", re.UNICODE)

# Academic abbreviations that must NOT trigger a sentence split
_ABBREV_ENDINGS = frozenset(
    {
        "dr",
        "prof",
        "doç",
        "yrd",
        "arş",
        "gör",
        "vd",
        "vb",
        "vs",
        "bkz",
        "krş",
        "ör",
        "s",
        "ss",
        "sy",
        "yy",
        "st",
        "no",
        "vol",
        "pp",
        "p",
        "ed",
        "eds",
        "al",
        "fig",
        "tab",
        "eq",
        "ch",
        "sec",
        "inc",
        "ltd",
        "e.g",
        "i.e",
        "etc",
        "mr",
        "mrs",
        "ms",
    }
)

_TR_DIACRITICS = set("çğıİöşüÇĞÖŞÜ")
_TR_STOPWORDS = frozenset(
    {
        "ve",
        "bir",
        "bu",
        "için",
        "ile",
        "olarak",
        "olan",
        "da",
        "de",
        "daha",
        "en",
        "gibi",
        "ancak",
        "fakat",
        "çünkü",
        "arasında",
        "üzerinde",
        "sonuç",
        "yöntem",
        "çalışma",
        "çalışmada",
        "araştırma",
        "araştırmada",
        "bulgular",
        "edilmiştir",
        "bulunmaktadır",
        "göstermektedir",
        "incelenmiştir",
        "elde",
        "edilen",
        "örneklem",
        "veriler",
        "anlamlı",
    }
)
_EN_STOPWORDS = frozenset(
    {
        "the",
        "and",
        "of",
        "in",
        "to",
        "that",
        "is",
        "was",
        "were",
        "are",
        "for",
        "with",
        "as",
        "by",
        "from",
        "this",
        "these",
        "which",
        "study",
        "results",
        "method",
        "methods",
        "analysis",
        "data",
        "between",
        "significant",
        "however",
        "therefore",
        "research",
        "model",
        "using",
        "based",
    }
)


@dataclass
class SentenceSpan:
    index: int
    text: str
    start_char: int
    end_char: int
    word_count: int


@dataclass
class TextSegment:
    index: int
    text: str
    start_char: int
    end_char: int
    word_count: int
    language: SegmentLanguage
    excluded: bool = False
    exclusion_reason: ExclusionReason | None = None
    sentences: list[SentenceSpan] = field(default_factory=list)
    windows: list[str] = field(default_factory=list)


def count_words(text: str) -> int:
    return len(_WORD_RE.findall(text))


def turkish_lower(text: str) -> str:
    """Case-folds Turkish I/İ accurately before generic lowercasing."""
    return text.replace("İ", "i").replace("I", "ı").lower()


def detect_segment_language(text: str, hint: str | None = None) -> SegmentLanguage:
    """Deterministic Turkish vs English language detector for academic text."""
    words = [turkish_lower(w) for w in _WORD_RE.findall(text)]
    if not words:
        return "tr" if hint == "tr-TR" else ("en" if hint == "en-US" else "unknown")

    tr_diacritic_hits = sum(1 for ch in text if ch in _TR_DIACRITICS)
    tr_stop_hits = sum(1 for w in words if w in _TR_STOPWORDS)
    en_stop_hits = sum(1 for w in words if w in _EN_STOPWORDS)

    tr_score = tr_stop_hits * 2.0 + tr_diacritic_hits * 1.2
    en_score = en_stop_hits * 2.0

    if tr_score > en_score and tr_score >= 2.0:
        return "tr"
    if en_score > tr_score and en_score >= 2.0:
        return "en"
    if tr_diacritic_hits >= 2:
        return "tr"
    if hint == "tr-TR":
        return "tr"
    if hint == "en-US":
        return "en"
    return "unknown"


def split_sentences_with_offsets(paragraph: str, base_offset: int) -> list[SentenceSpan]:
    """Splits a paragraph into sentences while protecting academic abbreviations & decimals."""
    spans: list[SentenceSpan] = []
    n = len(paragraph)
    seg_start = 0

    def push_span(start: int, end: int) -> None:
        raw = paragraph[start:end]
        left_trim = len(raw) - len(raw.lstrip())
        right_trim = len(raw) - len(raw.rstrip())
        clean_start = start + left_trim
        clean_end = end - right_trim
        if clean_end <= clean_start:
            return
        sentence_text = paragraph[clean_start:clean_end]
        spans.append(
            SentenceSpan(
                index=len(spans),
                text=sentence_text,
                start_char=base_offset + clean_start,
                end_char=base_offset + clean_end,
                word_count=count_words(sentence_text),
            )
        )

    i = 0
    while i < n:
        ch = paragraph[i]
        if ch in ".!?":
            # Consume repeated punctuation like "..." or "?!"
            j = i + 1
            while j < n and paragraph[j] in ".!?":
                j += 1

            # Skip closing quotes/parentheses right after terminal punctuation
            while j < n and paragraph[j] in "\"'”’»)]}":
                j += 1

            is_end = j >= n
            next_is_space = not is_end and paragraph[j].isspace()

            if (
                ch == "."
                and not is_end
                and i > 0
                and paragraph[i - 1].isdigit()
                and paragraph[i + 1].isdigit()
            ):
                # Protect decimals (0.05, 3.14)
                i = j
                continue

            if is_end or next_is_space:
                # Check if token immediately before '.' is a known academic abbreviation
                is_abbrev = False
                if ch == ".":
                    token_match = re.search(r"([A-Za-zÇĞİÖŞÜçğıöşü\.]+)$", paragraph[seg_start:i])
                    if token_match:
                        raw_tok = turkish_lower(token_match.group(1)).strip(".")
                        if raw_tok in _ABBREV_ENDINGS or (len(raw_tok) == 1 and raw_tok.isalpha()):
                            is_abbrev = True
                if not is_abbrev:
                    push_span(seg_start, j)
                    seg_start = j
                    i = j
                    continue
        i += 1

    if seg_start < n:
        push_span(seg_start, n)
    return spans


def build_token_safe_windows(
    paragraph: str,
    sentences: list[SentenceSpan],
    max_words_per_window: int = 165,
    overlap_sentences: int = 1,
) -> list[str]:
    """Splits long paragraphs into sentence-aligned windows fitting <= 256 subword tokens.

    Turkish agglutinative morphology produces ~1.4-1.5 subwords per word on BERTurk/XLM-R,
    so capping windows at ~165 words safely keeps sequences inside `max_length = 256`.
    """
    total_words = count_words(paragraph)
    if total_words <= max_words_per_window or len(sentences) <= 1:
        return [paragraph]

    windows: list[str] = []
    start_idx = 0
    n = len(sentences)

    while start_idx < n:
        acc_words = 0
        end_idx = start_idx
        while end_idx < n:
            w = sentences[end_idx].word_count
            if acc_words > 0 and acc_words + w > max_words_per_window:
                break
            acc_words += w
            end_idx += 1

        if end_idx == start_idx:
            # Single extraordinarily long sentence -> slice by words cleanly
            words = sentences[start_idx].text.split()
            for chunk_start in range(0, len(words), max_words_per_window):
                chunk = " ".join(words[chunk_start : chunk_start + max_words_per_window])
                if chunk.strip():
                    windows.append(chunk)
            start_idx += 1
            continue

        window_text = " ".join(s.text for s in sentences[start_idx:end_idx]).strip()
        if window_text:
            windows.append(window_text)

        if end_idx >= n:
            break
        next_start = max(start_idx + 1, end_idx - overlap_sentences)
        start_idx = next_start

    return windows or [paragraph]


def classify_exclusion(
    paragraph: str,
    in_bibliography: bool,
) -> tuple[bool, ExclusionReason | None]:
    """Determines whether a paragraph should be excluded from AI prose scoring."""
    stripped = paragraph.strip()
    if not stripped:
        return True, "heading_or_metadata"

    if in_bibliography or _BIB_HEADER_RE.match(stripped):
        return True, "bibliography_section"

    if _META_HEADER_RE.match(stripped):
        return True, "heading_or_metadata"

    # Markdown code fences or tables
    lines = [ln.strip() for ln in stripped.splitlines() if ln.strip()]
    if stripped.startswith("```") or (
        len(lines) >= 2 and all(ln.startswith("|") and ln.endswith("|") for ln in lines)
    ):
        return True, "table_or_code_or_formula"

    # Direct blockquotes (`> ...`) or fully quoted passages (`"..."`, `«...»`, `“...”`)
    if all(ln.startswith(">") for ln in lines):
        return True, "direct_quote"
    quote_pairs = (('"', '"'), ("“", "”"), ("«", "»"))
    if any(
        stripped.startswith(o) and stripped.endswith(c) and len(stripped) > 10
        for o, c in quote_pairs
    ):
        return True, "direct_quote"

    # Citation / DOI-dominated lines (must run before generic numeric/symbol ratio check)
    cleaned_no_doi = _DOI_OR_URL_RE.sub("", stripped)
    cleaned_no_cit = _CITATION_PAREN_RE.sub("", cleaned_no_doi)
    orig_words = count_words(stripped)
    rem_words = count_words(cleaned_no_cit)
    if orig_words > 0 and (
        (_DOI_OR_URL_RE.search(stripped) and rem_words < 8)
        or (orig_words >= 4 and rem_words / orig_words < 0.35)
    ):
        return True, "citation_or_doi_line"

    # Heavy formula / numeric table lines (>= 55% non-letter symbols & digits)
    non_space = [ch for ch in stripped if not ch.isspace()]
    if len(non_space) >= 12:
        alpha_count = sum(1 for ch in non_space if ch.isalpha())
        if alpha_count / len(non_space) < 0.45:
            return True, "table_or_code_or_formula"

    # Short Markdown heading (`# Heading`) or standalone title line (<= 8 words, no terminal .!?)
    if stripped.startswith("#"):
        return True, "heading_or_metadata"
    if orig_words <= 8 and stripped[-1] not in ".!?":
        return True, "heading_or_metadata"

    return False, None


def segment_academic_document(
    text: str,
    language_hint: str | None = None,
) -> list[TextSegment]:
    """Splits a full academic manuscript into paragraph segments with exclusions & windows."""
    if not text or not text.strip():
        return []

    segments: list[TextSegment] = []
    in_bibliography = False

    # Split on blank lines (`\n\s*\n`) while keeping exact character offsets
    cursor = 0
    for match in re.finditer(r"(?:\r?\n){2,}", text):
        raw_chunk = text[cursor : match.start()]
        _append_paragraph_segment(
            segments=segments,
            raw_chunk=raw_chunk,
            base_offset=cursor,
            in_bibliography=in_bibliography,
            language_hint=language_hint,
        )
        if segments and segments[-1].exclusion_reason == "bibliography_section":
            in_bibliography = True
        cursor = match.end()

    if cursor < len(text):
        _append_paragraph_segment(
            segments=segments,
            raw_chunk=text[cursor:],
            base_offset=cursor,
            in_bibliography=in_bibliography,
            language_hint=language_hint,
        )

    return segments


def _append_paragraph_segment(
    segments: list[TextSegment],
    raw_chunk: str,
    base_offset: int,
    in_bibliography: bool,
    language_hint: str | None,
) -> None:
    if not raw_chunk.strip():
        return
    left_trim = len(raw_chunk) - len(raw_chunk.lstrip())
    right_trim = len(raw_chunk) - len(raw_chunk.rstrip())
    start_char = base_offset + left_trim
    end_char = base_offset + len(raw_chunk) - right_trim
    clean_text = raw_chunk[left_trim : len(raw_chunk) - right_trim]

    excluded, reason = classify_exclusion(clean_text, in_bibliography=in_bibliography)
    lang = detect_segment_language(clean_text, hint=language_hint)
    sentences = split_sentences_with_offsets(clean_text, base_offset=start_char)
    windows = [] if excluded else build_token_safe_windows(clean_text, sentences)

    segments.append(
        TextSegment(
            index=len(segments),
            text=clean_text,
            start_char=start_char,
            end_char=end_char,
            word_count=count_words(clean_text),
            language=lang,
            excluded=excluded,
            exclusion_reason=reason,
            sentences=sentences,
            windows=windows,
        )
    )
