"""Unit & security tests for Phase 9 local similarity and opt-in DOI verification."""

from __future__ import annotations

import sys
from pathlib import Path

import pytest

WORKER_ROOT = Path(__file__).resolve().parents[1]
if str(WORKER_ROOT) not in sys.path:
    sys.path.insert(0, str(WORKER_ROOT))

from adapters.ollama_adapter import SecurityPolicyError  # noqa: E402
from memory_manager import ModelMemoryManager  # noqa: E402
from pipeline.doi_lookup import (  # noqa: E402
    HONESTY_NOTE,
    _parse_crossref_message,
    _parse_openalex_work,
    run_doi_lookup_pipeline,
    validate_strict_doi,
)
from pipeline.similarity import run_local_similarity_pipeline  # noqa: E402


def test_local_similarity_lexical_detects_duplicates_quotes_and_strips_bibliography() -> None:
    memory = ModelMemoryManager(initial_profile="economic")
    para_a = (
        "Bu araştırmada üniversite öğrencilerinin akademik yazım öz-yeterlik düzeyleri ile "
        "eleştirel düşünme becerileri arasındaki ilişki nicel yöntemle incelenmiştir."
    )
    para_quote = (
        '"Akademik dürüstlük ilkeleri doğrultusunda tüm doğrudan alıntılar açıkça tırnak '
        'işareti ve kaynak bilgisi ile belirtilmelidir." (Yılmaz, 2024).'
    )
    bib_block = (
        "Kaynakça\n\n"
        "Bu araştırmada üniversite öğrencilerinin akademik yazım öz-yeterlik düzeyleri ile "
        "eleştirel düşünme becerileri arasındaki ilişki nicel yöntemle incelenmiştir."
    )

    active_text = f"{para_a}\n\n{para_a}\n\n{para_quote}\n\n{bib_block}"
    corpus = [
        {
            "id": "local-doc-2",
            "title": "Etik Kılavuz Taslağı",
            "text": (
                "Akademik dürüstlük ilkeleri doğrultusunda tüm doğrudan alıntılar açıkça tırnak "
                "işareti ve kaynak bilgisi ile belirtilmelidir. Bu kural tüm tezlerde uygulanır."
            ),
        },
        {
            "id": "local-doc-3",
            "title": "Önceki Çalışma Notları",
            "text": (
                "Bu araştırmada üniversite öğrencilerinin akademik yazım öz-yeterlik düzeyleri ile "
                "eleştirel düşünme becerileri arasındaki ilişki nicel yöntemle incelenmiştir."
            ),
        },
    ]

    result = run_local_similarity_pipeline(
        active_text=active_text,
        active_title="Aktif Taslak",
        corpus_documents=corpus,
        memory=memory,
        use_minilm=False,
    )

    assert result["engine"] == "ant-local-similarity-v1"
    assert result["minilm_used"] is False
    # Bibliography paragraph must have been stripped (only 3 body paragraphs remain)
    assert result["active_paragraphs"] == 3
    assert result["direct_quote_paragraphs"] == 1
    assert "not a global plagiarism database" in result["scope_notice"].lower()

    match_types = {m["match_type"] for m in result["matches"]}
    assert "duplicate_paragraph" in match_types
    assert "uncited_high_similarity" in match_types
    assert "direct_quote_overlap" in match_types

    # Honesty check: when minilm_used=False, semantic_similarity MUST be None (never fabricated)
    for m in result["matches"]:
        assert m["semantic_similarity"] is None
        assert 0.0 <= m["lexical_overlap"] <= 1.0


def test_doi_lookup_strictly_blocks_without_explicit_consent() -> None:
    with pytest.raises(SecurityPolicyError):
        run_doi_lookup_pipeline(
            doi="10.1007/s40979-026-00226-w",
            explicit_user_consent=False,
            provider="auto",
        )


def test_doi_validation_accepts_clean_and_rejects_injection() -> None:
    assert validate_strict_doi("10.1007/s40979-026-00226-w") == "10.1007/s40979-026-00226-w"
    assert (
        validate_strict_doi("https://doi.org/10.1037/amp0000123")
        == "10.1037/amp0000123"
    )
    assert validate_strict_doi("doi: 10.1145/1234567.1234568") == "10.1145/1234567.1234568"

    for malicious in [
        "10.1000/../etc/passwd",
        "10.1000/abc?evil=1",
        "10.1000/foo bar",
        "not-a-doi",
        "http://127.0.0.1:11434/api/tags",
    ]:
        with pytest.raises(ValueError):
            validate_strict_doi(malicious)


def test_crossref_and_openalex_parsers_preserve_honesty_and_fields() -> None:
    cr = _parse_crossref_message(
        {
            "title": ["Evaluating Academic AI Detection Tools"],
            "author": [{"family": "Yılmaz", "given": "Ahmet"}],
            "published-online": {"date-parts": [[2025, 4, 1]]},
            "container-title": ["Journal of Academic Integrity"],
        },
        "10.1007/example-1",
    )
    assert cr["title"] == "Evaluating Academic AI Detection Tools"
    assert cr["authors"] == ["Yılmaz, Ahmet"]
    assert cr["year"] == "2025"
    assert cr["venue"] == "Journal of Academic Integrity"

    oa = _parse_openalex_work(
        {
            "display_name": "Transparent Citation Verification",
            "publication_year": 2024,
            "authorships": [{"author": {"display_name": "Jane Doe"}}],
            "primary_location": {"source": {"display_name": "Open Science Review"}},
        },
        "10.1000/example-2",
    )
    assert oa["title"] == "Transparent Citation Verification"
    assert oa["authors"] == ["Jane Doe"]
    assert oa["year"] == "2024"
    assert "does NOT prove a citation is fabricated" in HONESTY_NOTE
