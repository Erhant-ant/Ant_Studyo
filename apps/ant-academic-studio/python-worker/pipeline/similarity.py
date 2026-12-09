"""Offline local document similarity engine (Phase 9).

Design & scientific honesty invariants:
- 100% local & offline: compares ONLY paragraphs inside the active manuscript
  (intra-document duplicates) and the user's own local SQLite documents.
- NEVER claims equivalence to Turnitin / iThenticate global closed academic databases.
- Combines offline `MiniLM-L12-v2` 384-dim semantic cosine similarity with exact
  4-gram lexical Jaccard overlap, direct-quotation detection (`"..."` / `“...”`),
  and in-text citation detection so uncited high-similarity passages are clearly separated
  from properly quoted or cited text.
"""

from __future__ import annotations

import re
import threading
import time
from typing import Any

from adapters.base import ProgressCallback, check_cancelled
from adapters.minilm_adapter import MiniLmAdapter
from memory_manager import ModelMemoryManager

_BIB_HEADER_RE = re.compile(
    r"^(?:kaynakça|kaynaklar|references|bibliography)\s*$", re.IGNORECASE
)
_QUOTE_RE = re.compile(r'("[^"\n]{20,}"|“[^”\n]{20,}”)')
_CITATION_RE = re.compile(
    r"(?:\([^()]{2,90}\b(?:19|20)\d{2}[a-z]?[^()]*\)|"
    r"\b[A-ZÇĞİÖŞÜ][\w'-]+\s+(?:vd\.|et\s+al\.)?\s*\((?:19|20)\d{2}[a-z]?\))"
)
_WORD_RE = re.compile(r"[\wÇĞİÖŞÜçğıöşü]+")

INTRA_COSINE_THRESHOLD = 0.80
CROSS_COSINE_THRESHOLD = 0.72
LEXICAL_OVERLAP_THRESHOLD = 0.45
MAX_ACTIVE_PARAGRAPHS = 80
MAX_CORPUS_PARAGRAPHS = 240


def _tr_lower(text: str) -> str:
    return text.replace("I", "ı").replace("İ", "i").lower()


def _strip_bibliography(text: str) -> str:
    lines = text.split("\n")
    kept: list[str] = []
    for line in lines:
        if _BIB_HEADER_RE.match(line.strip()):
            break
        kept.append(line)
    return "\n".join(kept)


def _extract_paragraphs(text: str, limit: int) -> list[dict[str, Any]]:
    body = _strip_bibliography(text)
    parts = re.split(r"\n\s*\n+", body)
    paragraphs: list[dict[str, Any]] = []
    cursor = 0

    for raw in parts:
        cleaned = raw.strip()
        if not cleaned:
            continue
        start = body.find(cleaned, cursor)
        if start < 0:
            start = cursor
        cursor = start + len(cleaned)
        words = _WORD_RE.findall(cleaned)
        if len(words) < 8:
            continue

        quotes = _QUOTE_RE.findall(cleaned)
        quoted_chars = sum(len(q) for q in quotes)
        is_direct_quote = bool(quotes) and (
            quoted_chars / max(1, len(cleaned)) >= 0.45 or len(quotes[0]) >= 40
        )
        has_citation = bool(_CITATION_RE.search(cleaned))

        paragraphs.append(
            {
                "index": len(paragraphs),
                "text": cleaned,
                "start_char": start,
                "end_char": start + len(cleaned),
                "word_count": len(words),
                "is_direct_quote": is_direct_quote,
                "has_citation": has_citation,
                "ngrams": _word_ngrams(cleaned, n=4),
            }
        )
        if len(paragraphs) >= limit:
            break

    return paragraphs


def _word_ngrams(text: str, n: int = 4) -> set[tuple[str, ...]]:
    tokens = [_tr_lower(w) for w in _WORD_RE.findall(text)]
    if len(tokens) < n:
        return {tuple(tokens)} if tokens else set()
    return {tuple(tokens[i : i + n]) for i in range(len(tokens) - n + 1)}


def _jaccard_overlap(a: set[tuple[str, ...]], b: set[tuple[str, ...]]) -> float:
    if not a or not b:
        return 0.0
    inter = len(a & b)
    if inter == 0:
        return 0.0
    union = len(a | b)
    return round(inter / max(1, union), 4)


def _classify_match(
    scope: str,
    cosine: float | None,
    lexical: float,
    is_direct_quote: bool,
    has_citation: bool,
) -> str:
    if scope == "self_duplicate":
        return "duplicate_paragraph"
    if is_direct_quote:
        return "direct_quote_overlap"
    if ((cosine is not None and cosine >= 0.80) or lexical >= 0.50) and not has_citation:
        return "uncited_high_similarity"
    return "semantic_overlap"


def run_local_similarity_pipeline(
    active_text: str,
    active_title: str,
    corpus_documents: list[dict[str, str]],
    memory: ModelMemoryManager,
    use_minilm: bool = True,
    cancel_event: threading.Event | None = None,
    on_progress: ProgressCallback | None = None,
) -> dict[str, Any]:
    """Computes offline intra-document & local-library similarity using MiniLM + 4-gram Jaccard."""
    check_cancelled(cancel_event)
    t0 = time.perf_counter()

    if on_progress:
        on_progress("Segmenting active manuscript and local library...", 15)

    active_paras = _extract_paragraphs(active_text, limit=MAX_ACTIVE_PARAGRAPHS)
    corpus_entries: list[dict[str, Any]] = []
    for doc in corpus_documents:
        doc_id = str(doc.get("id") or "")
        doc_title = str(doc.get("title") or "Untitled")
        doc_text = str(doc.get("text") or "")
        remaining = MAX_CORPUS_PARAGRAPHS - len(corpus_entries)
        if remaining <= 0:
            break
        for para in _extract_paragraphs(doc_text, limit=min(40, remaining)):
            para["doc_id"] = doc_id
            para["doc_title"] = doc_title
            corpus_entries.append(para)

    if not active_paras:
        return {
            "engine": "ant-local-similarity-v1",
            "minilm_used": False,
            "active_paragraphs": 0,
            "corpus_documents_scanned": len(corpus_documents),
            "corpus_paragraphs_scanned": len(corpus_entries),
            "direct_quote_paragraphs": 0,
            "matches": [],
            "duration_ms": int((time.perf_counter() - t0) * 1000),
            "ram_rss_mb": memory.current_rss_mb(),
            "scope_notice": (
                "Local similarity only compares paragraphs inside this manuscript and "
                "your local SQLite library; it is not a global plagiarism database."
            ),
        }

    all_texts = [p["text"] for p in active_paras] + [c["text"] for c in corpus_entries]
    vectors: list[list[float]] | None = None
    minilm_used = False

    if use_minilm and len(all_texts) >= 2:
        if on_progress:
            on_progress("Encoding local paragraphs with offline MiniLM-L12-v2...", 50)
        memory.prepare_for_model("minilm")
        adapter = memory.get_adapter("minilm")
        assert isinstance(adapter, MiniLmAdapter)
        try:
            vectors, _load_ms, _infer_ms = adapter.encode(all_texts, cancel_event=cancel_event)
            minilm_used = True
        finally:
            memory.post_job_cleanup("minilm")

    check_cancelled(cancel_event)
    if on_progress:
        on_progress("Scoring intra-document and local-library overlaps...", 85)

    matches: list[dict[str, Any]] = []
    n_active = len(active_paras)

    def _cosine(i: int, j: int) -> float:
        if vectors is None:
            return 0.0
        va = vectors[i]
        vb = vectors[j]
        return round(max(-1.0, min(1.0, sum(a * b for a, b in zip(va, vb, strict=True)))), 4)

    # 1. Intra-document duplicate / near-duplicate paragraphs
    for i in range(n_active):
        for j in range(i + 1, n_active):
            lexical = _jaccard_overlap(active_paras[i]["ngrams"], active_paras[j]["ngrams"])
            cosine: float | None = _cosine(i, j) if minilm_used else None
            if (
                (cosine is not None and cosine >= INTRA_COSINE_THRESHOLD)
                or lexical >= LEXICAL_OVERLAP_THRESHOLD
            ):
                matches.append(
                    {
                        "id": f"self-{i}-{j}",
                        "scope": "self_duplicate",
                        "match_type": "duplicate_paragraph",
                        "source_paragraph_index": i,
                        "source_start_char": active_paras[i]["start_char"],
                        "source_end_char": active_paras[i]["end_char"],
                        "source_excerpt": active_paras[i]["text"][:220],
                        "target_document_id": None,
                        "target_document_title": active_title,
                        "target_paragraph_index": j,
                        "target_excerpt": active_paras[j]["text"][:220],
                        "semantic_similarity": cosine,
                        "lexical_overlap": lexical,
                        "is_direct_quote": active_paras[i]["is_direct_quote"],
                        "has_citation": active_paras[i]["has_citation"],
                    }
                )

    # 2. Cross-document local SQLite library similarity
    for i in range(n_active):
        for c_idx, target in enumerate(corpus_entries):
            lexical = _jaccard_overlap(active_paras[i]["ngrams"], target["ngrams"])
            cosine = _cosine(i, n_active + c_idx) if minilm_used else None
            if (
                (cosine is not None and cosine >= CROSS_COSINE_THRESHOLD)
                or lexical >= LEXICAL_OVERLAP_THRESHOLD
            ):
                m_type = _classify_match(
                    scope="local_library",
                    cosine=cosine,
                    lexical=lexical,
                    is_direct_quote=active_paras[i]["is_direct_quote"],
                    has_citation=active_paras[i]["has_citation"],
                )
                matches.append(
                    {
                        "id": f"lib-{i}-{target['doc_id']}-{target['index']}",
                        "scope": "local_library",
                        "match_type": m_type,
                        "source_paragraph_index": i,
                        "source_start_char": active_paras[i]["start_char"],
                        "source_end_char": active_paras[i]["end_char"],
                        "source_excerpt": active_paras[i]["text"][:220],
                        "target_document_id": target["doc_id"],
                        "target_document_title": target["doc_title"],
                        "target_paragraph_index": target["index"],
                        "target_excerpt": target["text"][:220],
                        "semantic_similarity": cosine,
                        "lexical_overlap": lexical,
                        "is_direct_quote": active_paras[i]["is_direct_quote"],
                        "has_citation": active_paras[i]["has_citation"],
                    }
                )

    matches.sort(
        key=lambda m: (
            m["semantic_similarity"] if m["semantic_similarity"] is not None else -1.0,
            m["lexical_overlap"],
        ),
        reverse=True,
    )
    matches = matches[:40]
    direct_quotes = sum(1 for p in active_paras if p["is_direct_quote"])

    if on_progress:
        on_progress("Local similarity scan complete", 100)

    return {
        "engine": "ant-local-similarity-v1",
        "minilm_used": minilm_used,
        "active_paragraphs": n_active,
        "corpus_documents_scanned": len(corpus_documents),
        "corpus_paragraphs_scanned": len(corpus_entries),
        "direct_quote_paragraphs": direct_quotes,
        "matches": matches,
        "duration_ms": int((time.perf_counter() - t0) * 1000),
        "ram_rss_mb": memory.current_rss_mb(),
        "scope_notice": (
            "Local similarity only compares paragraphs inside this manuscript and "
            "your local SQLite library; it is not a global plagiarism database."
        ),
    }
