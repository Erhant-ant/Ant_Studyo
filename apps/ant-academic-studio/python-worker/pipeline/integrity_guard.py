"""Multi-layer Scientific Integrity Guard (Phase 8).

Protects academic manuscripts before any editing suggestion is applied:
- Layer 1 (Deterministic Hard Invariants — ALWAYS executes first):
  1. Verbatim substring presence (`original` must exist in `source_text` when provided)
  2. Numbers, decimals, and percentages (`45%`, `%45`, `0.05`, `0,05`)
  3. Statistical metrics & sample sizes (`n=`, `N=`, `p`, `r`, `R²`/`R2`, `α`/`alpha`, `β`/`beta`,
     `B=`, `F(...)`, `t(...)`, `χ²`, `SD`/`SS`, `CI`/`GA`, `ICC`, `ω`, `KR-20`)
  4. Citations, narrative author-year references, and publication years
  5. DOIs (`10.xxxx/...`) and URLs (`https?://...`, `www....`)
  6. Negation polarity (`değil`/`yok`/`bulunmamaktadır`/`not`/`no`/`never`/`non-significant`)
  7. Correlation vs. Causation boundary (`ilişki`/`korelasyon` != `etkilemektedir`/`neden ol`)
- Layer 2 (Deterministic Advisory Checks):
  8. Unstated statistical directionality or significance added (`pozitif`/`negatif`/`anlamlı`)
  9. Epistemic certainty / hedging shift (`olabilir`/`may` <-> `kesinlikle kanıtlar`/`proves`)
  10. Scientific terminology & uppercase acronyms dropped (`ANOVA`, `SEM`, `SPSS`, `Cronbach`, etc.)
- Layer 3 (Semantic Similarity via Offline MiniLM-L12-v2 — NEVER standalone proof):
  - Computes 384-dim L2-normalized cosine similarity between `original` and `suggested`.
  - `< 0.65` on multi-word spans -> hard `blocked` (`semantic_drift_severe`).
  - `[0.65, 0.78)` -> advisory `warn` (`semantic_drift_caution`).
  - Explicitly reports `semantic_not_standalone_proof = True` because embedding similarity
    alone cannot reliably catch negation flips or numeric changes.
"""

from __future__ import annotations

import re
import threading
import time
from typing import Any, Literal

from adapters.base import ProgressCallback, check_cancelled
from adapters.minilm_adapter import MiniLmAdapter
from memory_manager import ModelMemoryManager

LanguageCode = Literal["tr-TR", "en-US"]
IntegrityStatus = Literal["pass", "warn", "blocked"]
ViolationSeverity = Literal["block", "warn"]

SEMANTIC_BLOCK_THRESHOLD = 0.65
SEMANTIC_WARN_THRESHOLD = 0.78

_NUMBER_TOKEN_RE = re.compile(r"(?:%\s*\d+(?:[.,]\d+)?|\b\d+(?:[.,]\d+)?\s*%|\b\d+(?:[.,]\d+)?\b)")
_YEAR_RE = re.compile(r"\b(?:19\d{2}|20\d{2})[a-z]?\b")
_DOI_RE = re.compile(r"\b10\.\d{4,9}/[^\s,;)\"']+", re.IGNORECASE)
_URL_RE = re.compile(r"(?:https?://[^\s,;)\"']+|www\.[^\s,;)\"']+)", re.IGNORECASE)
_PAREN_CITATION_RE = re.compile(r"\([^()]{2,110}\b(?:19\d{2}|20\d{2})[a-z]?[^()]*\)")
_NARRATIVE_CITATION_RE = re.compile(
    r"\b[A-ZÇĞİÖŞÜ][\wÇĞİÖŞÜçğıöşü'-]{1,28}"
    r"(?:\s+(?:ve|&|and)\s+[A-ZÇĞİÖŞÜ][\wÇĞİÖŞÜçğıöşü'-]{1,28}|\s+(?:vd\.|et\s+al\.))?"
    r"\s*\((?:19\d{2}|20\d{2})[a-z]?(?:[^()]{0,30})?\)"
)
_STAT_EXPR_RE = re.compile(
    r"(?:"
    r"\b(?:[nNpPrRtFBzM]|SD|SS|SE|df|CI|GA|OR|HR|ICC|KR-?20|R\^?2|R²|χ²|chi-?square|"
    r"Cronbach['’]?s?\s*(?:α|alpha)|alpha|beta|rho|tau|omega|η²|eta\^?2)\b"
    r"\s*(?:\([^)]{1,16}\))?\s*(?:[<>=≤≥±:]\s*-?\d+(?:[.,]\d+)?%?)"
    r"|(?:[αβρω])\s*[<>=≤≥]\s*-?\d+(?:[.,]\d+)?"
    r")",
    re.IGNORECASE,
)

_NEGATION_TR_RE = re.compile(
    r"\b(?:değil\w*|yok(?:tur|tu|sa)?|hiç(?:bir\w*)?|olmayan\w*|olmadığ\w*|"
    r"bulunmamak\w*|bulunmadığ\w*|bulunmamış\w*|saptanmamak\w*|saptanmamış\w*|"
    r"etkilememek\w*|etkilemediğ\w*|göstermemek\w*|göstermemiş\w*|anlamsız\w*|"
    r"ilişkisiz\w*|reddedil\w*)\b",
    re.IGNORECASE,
)
_NEGATION_EN_RE = re.compile(
    r"\b(?:not|no|never|neither|nor|without|none|cannot|can't|did\s+not|didn't|"
    r"does\s+not|doesn't|do\s+not|don't|failed\s+to|fail\s+to|non-?significant|"
    r"insignificant|lack(?:s|ed|ing)?|absent|no\s+significant)\b",
    re.IGNORECASE,
)

_CORRELATION_RE = re.compile(
    r"\b(?:ilişki\w*|korelasyon\w*|bağlantı\w*|birliktelik\w*|eş\s*değişim\w*|"
    r"correlation\w*|correlate\w*|association\w*|associated|relationship\w*|linked|co-?occur\w*)\b",
    re.IGNORECASE,
)
_CAUSATION_RE = re.compile(
    r"\b(?:neden\s+ol\w*|yol\s+aç\w*|sebep\s+ol\w*|etkile(?:mek|r|di|miş|yen|yecek)\w*|"
    r"belirlemek\w*|doğurmak\w*|tetikle\w*|"
    r"causes?|caused|causing|drives?|drove|driving|determines?|determined|"
    r"leads?\s+to|led\s+to|results?\s+in|resulted\s+in|produces?|induces?|impacts?)\b",
    re.IGNORECASE,
)

_DIRECTION_POS_TR_RE = re.compile(
    r"\b(?:pozitif\w*|olumlu\w*|artış\w*|arttır\w*|artır\w*)\b", re.I
)
_DIRECTION_NEG_TR_RE = re.compile(
    r"\b(?:negatif\w*|olumsuz\w*|azalış\w*|azalt\w*|düşüş\w*)\b", re.I
)
_DIRECTION_POS_EN_RE = re.compile(
    r"\b(?:positive(?:ly)?|increase[ds]?|increasing|higher|greater|elevat\w*)\b", re.I
)
_DIRECTION_NEG_EN_RE = re.compile(
    r"\b(?:negative(?:ly)?|decrease[ds]?|decreasing|lower|reduced?|reduc\w*|declin\w*)\b", re.I
)

_SIGNIFICANCE_TR_RE = re.compile(r"\b(?:istatistiksel\s+olarak\s+anlamlı\w*|anlamlı\w*)\b", re.I)
_SIGNIFICANCE_EN_RE = re.compile(r"\b(?:statistically\s+significant|significant(?:ly)?)\b", re.I)

_HEDGE_TR_RE = re.compile(
    r"\b(?:olabilir|olabileceği|işaret\s+et\w*|destekle\w*|düşündür\w*|öner\w*|"
    r"muhtemel\w*|olasılık\w*|eğilim\w*|görünmekte\w*)\b",
    re.IGNORECASE,
)
_CERTAINTY_TR_RE = re.compile(
    r"\b(?:kesinlikle|şüphesiz|kuşkusuz|mutlak\w*|tamamen|her\s+zaman|"
    r"kanıtlamak\w*|kanıtlar|ispatlamak\w*|ispatlar)\b",
    re.IGNORECASE,
)
_HEDGE_EN_RE = re.compile(
    r"\b(?:may|might|could|suggests?|indicates?|appears?\s+to|tends?\s+to|"
    r"supports?|likely|probable|plausible|potentially)\b",
    re.IGNORECASE,
)
_CERTAINTY_EN_RE = re.compile(
    r"\b(?:proves?|proved|proven|undeniabl\w*|conclusively|definitively|"
    r"certainly|undoubtedly|always|100%|beyond\s+doubt|completely\s+proves?)\b",
    re.IGNORECASE,
)

_SCIENTIFIC_ACRONYM_RE = re.compile(r"\b[A-ZÇĞİÖŞÜ][A-ZÇĞİÖŞÜ0-9-]{1,7}\b")
_SCIENTIFIC_TERMS_RE = re.compile(
    r"\b(?:ANOVA|ANCOVA|MANOVA|SPSS|Cronbach|Likert|Pearson|Spearman|Kendall|"
    r"Bonferroni|Shapiro-Wilk|Kolmogorov-Smirnov|Mann-Whitney|Kruskal-Wallis|"
    r"Wilcoxon|Tukey|Levene|Bartlett|Kaiser-Meyer-Olkin|KMO|CFA|EFA|SEM|OLS|"
    r"logistic\s+regression|linear\s+regression|regresyon|varyans\s+analizi|"
    r"güvenirlik\s+katsayısı|örneklem\s+büyüklüğü|hipotez|plasebo|placebo|"
    r"randomiz\w*|boyutsal|boylamsal|longitudinal|cross-sectional|kesitsel)\b",
    re.IGNORECASE,
)

_IGNORE_ACRONYMS = frozenset({"TR", "EN", "US", "UK", "AI", "YZ", "ID", "VS", "NO"})


def _normalize_number_token(tok: str) -> str:
    cleaned = re.sub(r"\s+", "", tok)
    if cleaned.startswith("%"):
        cleaned = cleaned[1:] + "%"
    return cleaned.replace(",", ".")


def _normalize_stat_token(tok: str) -> str:
    cleaned = re.sub(r"\s+", "", tok).lower().replace(",", ".")
    cleaned = cleaned.replace("r^2", "r²").replace("r2", "r²")
    cleaned = cleaned.replace("alpha", "α").replace("beta", "β")
    return cleaned


def _extract_entities(text: str) -> dict[str, list[str]]:
    numbers = sorted(_normalize_number_token(m) for m in _NUMBER_TOKEN_RE.findall(text))
    stats = sorted(_normalize_stat_token(m) for m in _STAT_EXPR_RE.findall(text))
    dois = sorted(m.rstrip(".").lower() for m in _DOI_RE.findall(text))
    urls = sorted(m.rstrip(".").lower() for m in _URL_RE.findall(text))
    years = sorted(_YEAR_RE.findall(text))
    paren_cites = sorted(re.sub(r"\s+", " ", m.strip()) for m in _PAREN_CITATION_RE.findall(text))
    narr_cites = sorted(
        re.sub(r"\s+", " ", m.strip()) for m in _NARRATIVE_CITATION_RE.findall(text)
    )
    acronyms = sorted(
        {m for m in _SCIENTIFIC_ACRONYM_RE.findall(text) if m not in _IGNORE_ACRONYMS}
    )
    sci_terms = sorted({m.lower() for m in _SCIENTIFIC_TERMS_RE.findall(text)})

    return {
        "numbers": numbers,
        "statistics": stats,
        "dois": dois,
        "urls": urls,
        "years": years,
        "citations": sorted(set(paren_cites + narr_cites)),
        "scientific_terms": sorted(set(acronyms + sci_terms)),
    }


def _word_count(text: str) -> int:
    return len(re.findall(r"[\wÇĞİÖŞÜçğıöşü]+", text))


def _make_violation(
    code: str,
    severity: ViolationSeverity,
    tr_msg: str,
    en_msg: str,
    language: LanguageCode,
    detail: str | None = None,
) -> dict[str, Any]:
    return {
        "code": code,
        "severity": severity,
        "message": tr_msg if language == "tr-TR" else en_msg,
        "detail": detail,
    }


def evaluate_integrity_deterministic(
    original: str,
    suggested: str,
    language: LanguageCode,
    source_text: str | None = None,
) -> dict[str, Any]:
    """Runs all deterministic hard & advisory scientific integrity checks (<2 ms)."""
    violations: list[dict[str, Any]] = []

    orig_clean = original.strip()
    sugg_clean = suggested.strip()

    # 1. Verbatim substring presence check
    if source_text is not None and (not orig_clean or orig_clean not in source_text):
        violations.append(
            _make_violation(
                "substring_missing",
                "block",
                "Önerilen orijinal ifade kaynak metinde birebir bulunamadı "
                "(hayalet öneri engellendi).",
                "The quoted original span does not exist verbatim in the source text "
                "(phantom edit blocked).",
                language,
            )
        )

    orig_ent = _extract_entities(orig_clean)
    sugg_ent = _extract_entities(sugg_clean)

    # 2. Numbers & percentages lock
    if orig_ent["numbers"] != sugg_ent["numbers"]:
        violations.append(
            _make_violation(
                "number_or_percentage_altered",
                "block",
                "Sayısal değerler, ondalıklar veya yüzdeler değiştirilmiş/eksiltilmiş.",
                "Numeric values, decimals, or percentages were altered or omitted.",
                language,
                detail=f"{orig_ent['numbers']} -> {sugg_ent['numbers']}",
            )
        )

    # 3. Statistical metrics & sample size lock
    if orig_ent["statistics"] != sugg_ent["statistics"]:
        violations.append(
            _make_violation(
                "statistic_or_sample_altered",
                "block",
                "İstatistiksel katsayı veya örneklem ifadesi (n, p, r, R², α, β vb.) değişti.",
                "Statistical metric or sample size expression "
                "(n, p, r, R², α, β, etc.) was altered.",
                language,
                detail=f"{orig_ent['statistics']} -> {sugg_ent['statistics']}",
            )
        )

    # 4. DOIs & URLs lock
    if orig_ent["dois"] != sugg_ent["dois"] or orig_ent["urls"] != sugg_ent["urls"]:
        doi_detail = f"DOI: {orig_ent['dois']} -> {sugg_ent['dois']}"
        url_detail = f"URL: {orig_ent['urls']} -> {sugg_ent['urls']}"
        violations.append(
            _make_violation(
                "doi_or_url_altered",
                "block",
                "DOI numarası veya URL adresi değiştirilmiş ya da silinmiş.",
                "A DOI identifier or URL address was altered or removed.",
                language,
                detail=f"{doi_detail}; {url_detail}",
            )
        )

    # 5. Citations, author names, and years lock
    if orig_ent["citations"] != sugg_ent["citations"] or orig_ent["years"] != sugg_ent["years"]:
        orig_ref = orig_ent["citations"] or orig_ent["years"]
        sugg_ref = sugg_ent["citations"] or sugg_ent["years"]
        violations.append(
            _make_violation(
                "citation_or_author_altered",
                "block",
                "Metin içi atıf, yazar adı veya yayın yılı korunmamış.",
                "An in-text citation, author reference, or publication year was not preserved.",
                language,
                detail=f"{orig_ref} -> {sugg_ref}",
            )
        )

    # 6. Negation polarity lock
    neg_re = _NEGATION_TR_RE if language == "tr-TR" else _NEGATION_EN_RE
    orig_neg = bool(neg_re.search(orig_clean))
    sugg_neg = bool(neg_re.search(sugg_clean))
    if orig_neg != sugg_neg:
        violations.append(
            _make_violation(
                "negation_flipped",
                "block",
                "Olumsuzluk ifadesinin kutbu tersine dönmüş "
                "(bilimsel bulgu anlamı ters çevrilmiş).",
                "Negation polarity flipped, reversing the scientific claim.",
                language,
            )
        )

    # 7. Correlation -> Causation hard lock
    orig_has_corr = bool(_CORRELATION_RE.search(orig_clean))
    orig_has_cause = bool(_CAUSATION_RE.search(orig_clean))
    sugg_has_cause = bool(_CAUSATION_RE.search(sugg_clean))
    if orig_has_corr and not orig_has_cause and sugg_has_cause:
        violations.append(
            _make_violation(
                "causality_shift",
                "block",
                "Korelasyon/ilişki ifadesi nedensellik iddiasına dönüştürülmüş; "
                "bilimsel iddia niteliği korunmalıdır.",
                "Correlation/association phrasing was shifted into a causal claim, "
                "altering scientific validity.",
                language,
            )
        )

    # 8. Unstated statistical direction or significance introduced (advisory warn)
    pos_re = _DIRECTION_POS_TR_RE if language == "tr-TR" else _DIRECTION_POS_EN_RE
    neg_dir_re = _DIRECTION_NEG_TR_RE if language == "tr-TR" else _DIRECTION_NEG_EN_RE
    sig_re = _SIGNIFICANCE_TR_RE if language == "tr-TR" else _SIGNIFICANCE_EN_RE

    orig_pos = bool(pos_re.search(orig_clean))
    sugg_pos = bool(pos_re.search(sugg_clean))
    orig_neg_dir = bool(neg_dir_re.search(orig_clean))
    sugg_neg_dir = bool(neg_dir_re.search(sugg_clean))

    added_pos = sugg_pos and not orig_pos
    added_neg_dir = sugg_neg_dir and not orig_neg_dir
    flipped_dir = (orig_pos and sugg_neg_dir and not sugg_pos) or (
        orig_neg_dir and sugg_pos and not sugg_neg_dir
    )
    has_stat_context = (
        orig_has_corr or bool(orig_ent["statistics"]) or bool(sig_re.search(orig_clean))
    )
    if flipped_dir:
        violations.append(
            _make_violation(
                "direction_reversed",
                "block",
                "Bulguların yönü (pozitif/negatif veya artış/azalış) tersine çevrilmiş.",
                "The statistical direction (positive/negative or increase/decrease) was reversed.",
                language,
            )
        )
    elif (added_pos or added_neg_dir) and has_stat_context:
        violations.append(
            _make_violation(
                "direction_or_significance_added",
                "warn",
                "Öneri, kaynak metinde açıkça belirtilmeyen bir yön nitelemesi "
                "(pozitif/negatif/artış/azalış) ekliyor.",
                "Suggestion introduces a directional qualifier "
                "(positive/negative/increase/decrease) not stated in the original.",
                language,
            )
        )

    if (
        bool(sig_re.search(sugg_clean))
        and not bool(sig_re.search(orig_clean))
        and bool(orig_ent["statistics"])
    ):
        violations.append(
            _make_violation(
                "direction_or_significance_added",
                "warn",
                "Öneri, kaynak metinde yer almayan istatistiksel anlamlılık ifadesi ekliyor.",
                "Suggestion adds a statistical significance claim "
                "not explicitly stated in the original.",
                language,
            )
        )

    # 9. Epistemic certainty / hedging shift (advisory warn)
    hedge_re = _HEDGE_TR_RE if language == "tr-TR" else _HEDGE_EN_RE
    cert_re = _CERTAINTY_TR_RE if language == "tr-TR" else _CERTAINTY_EN_RE
    orig_cert = bool(cert_re.search(orig_clean))
    sugg_cert = bool(cert_re.search(sugg_clean))
    orig_hedge = bool(hedge_re.search(orig_clean))
    sugg_hedge = bool(hedge_re.search(sugg_clean))
    if not orig_cert and sugg_cert:
        violations.append(
            _make_violation(
                "epistemic_certainty_shift",
                "warn",
                "Öneri ihtiyatlı/olasılıklı bilimsel dili aşırı kesinlik ifadesine yükseltiyor.",
                "Suggestion escalates tentative scholarly phrasing into an overly certain claim.",
                language,
            )
        )
    elif orig_hedge and not sugg_hedge and sugg_cert:
        violations.append(
            _make_violation(
                "epistemic_certainty_shift",
                "warn",
                "Olasılık/ihtiyat kipi kaldırılmış; iddia gücü değişebilir.",
                "Epistemic hedging was removed; claim strength may change.",
                language,
            )
        )

    # 10. Dropped scientific terminology / technical acronyms (advisory warn)
    sugg_term_set = set(sugg_ent["scientific_terms"])
    dropped_terms = [
        term for term in orig_ent["scientific_terms"] if term not in sugg_term_set
    ]
    if dropped_terms:
        violations.append(
            _make_violation(
                "scientific_term_dropped",
                "warn",
                "Öneri bazı bilimsel terimleri veya kısaltmaları kaldırıyor.",
                "Suggestion drops one or more scientific terms or technical acronyms.",
                language,
                detail=", ".join(dropped_terms[:6]),
            )
        )

    status = _resolve_status(violations)
    return {
        "status": status,
        "semantic_similarity": None,
        "minilm_used": False,
        "semantic_not_standalone_proof": True,
        "violations": violations,
        "preserved_entities": {
            "numbers_count": len(orig_ent["numbers"]),
            "statistics_count": len(orig_ent["statistics"]),
            "citations_count": len(orig_ent["citations"]),
            "dois_urls_count": len(orig_ent["dois"]) + len(orig_ent["urls"]),
            "scientific_terms_count": len(orig_ent["scientific_terms"]),
        },
    }


def _resolve_status(violations: list[dict[str, Any]]) -> IntegrityStatus:
    if any(v["severity"] == "block" for v in violations):
        return "blocked"
    if any(v["severity"] == "warn" for v in violations):
        return "warn"
    return "pass"


def _apply_semantic_score(
    report: dict[str, Any],
    original: str,
    suggested: str,
    similarity: float,
    language: LanguageCode,
) -> dict[str, Any]:
    """Combines MiniLM cosine similarity with deterministic findings (never overrides a block)."""
    rounded = round(max(-1.0, min(1.0, similarity)), 4)
    report["semantic_similarity"] = rounded
    report["minilm_used"] = True
    report["semantic_not_standalone_proof"] = True

    # Short 1-2 word edits have noisier embeddings; apply semantic bands on >= 3 words
    min_words = min(_word_count(original), _word_count(suggested))
    if min_words >= 3:
        if rounded < SEMANTIC_BLOCK_THRESHOLD:
            report["violations"].append(
                _make_violation(
                    "semantic_drift_severe",
                    "block",
                    f"MiniLM anlamsal benzerlik kritik eşiğin altında "
                    f"({rounded:.2f} < {SEMANTIC_BLOCK_THRESHOLD:.2f}); anlam bozulmuş olabilir.",
                    f"MiniLM semantic similarity fell below critical threshold "
                    f"({rounded:.2f} < {SEMANTIC_BLOCK_THRESHOLD:.2f}); meaning may be distorted.",
                    language,
                    detail=f"cosine={rounded:.4f}",
                )
            )
        elif rounded < SEMANTIC_WARN_THRESHOLD:
            report["violations"].append(
                _make_violation(
                    "semantic_drift_caution",
                    "warn",
                    f"MiniLM anlamsal benzerlik ihtiyat bandında ({rounded:.2f}); "
                    "uygulamadan önce anlam eşdeğerliğini doğrulayın.",
                    f"MiniLM semantic similarity is in the caution band ({rounded:.2f}); "
                    "verify meaning preservation before applying.",
                    language,
                    detail=f"cosine={rounded:.4f}",
                )
            )

    report["status"] = _resolve_status(report["violations"])
    return report


def evaluate_pairs_with_integrity_guard(
    pairs: list[tuple[str, str]],
    language: LanguageCode,
    memory: ModelMemoryManager | None = None,
    source_text: str | None = None,
    use_minilm: bool = True,
    cancel_event: threading.Event | None = None,
    on_progress: ProgressCallback | None = None,
) -> tuple[list[dict[str, Any]], int | None]:
    """Evaluates (original, suggested) pairs via deterministic lock + batch MiniLM."""
    check_cancelled(cancel_event)
    reports = [
        evaluate_integrity_deterministic(orig, sugg, language=language, source_text=source_text)
        for orig, sugg in pairs
    ]

    if not use_minilm or memory is None or not pairs:
        return reports, None

    t0 = time.perf_counter()
    if on_progress:
        on_progress("Running offline MiniLM semantic integrity check...", 88)

    memory.prepare_for_model("minilm")
    adapter = memory.get_adapter("minilm")
    assert isinstance(adapter, MiniLmAdapter)

    flat_texts: list[str] = []
    for orig, sugg in pairs:
        flat_texts.append(orig)
        flat_texts.append(sugg)

    try:
        vectors, _load_ms, _infer_ms = adapter.encode(flat_texts, cancel_event=cancel_event)
        for idx, (orig, sugg) in enumerate(pairs):
            v_orig = vectors[idx * 2]
            v_sugg = vectors[idx * 2 + 1]
            cosine = sum(a * b for a, b in zip(v_orig, v_sugg, strict=True))
            _apply_semantic_score(reports[idx], orig, sugg, float(cosine), language)
    finally:
        memory.post_job_cleanup("minilm")

    minilm_ms = int((time.perf_counter() - t0) * 1000)
    return reports, minilm_ms


def run_verify_integrity_pipeline(
    original: str,
    suggested: str,
    language: LanguageCode,
    memory: ModelMemoryManager,
    source_text: str | None = None,
    use_minilm: bool = True,
    cancel_event: threading.Event | None = None,
    on_progress: ProgressCallback | None = None,
) -> dict[str, Any]:
    """Standalone NDJSON pipeline action for inspecting a single candidate edit."""
    check_cancelled(cancel_event)
    t0 = time.perf_counter()
    if on_progress:
        on_progress("Checking scientific integrity invariants...", 25)

    reports, minilm_ms = evaluate_pairs_with_integrity_guard(
        pairs=[(original, suggested)],
        language=language,
        memory=memory,
        source_text=source_text,
        use_minilm=use_minilm,
        cancel_event=cancel_event,
        on_progress=on_progress,
    )
    report = reports[0]
    duration_ms = int((time.perf_counter() - t0) * 1000)

    if on_progress:
        on_progress("Scientific integrity verification complete", 100)

    return {
        "engine": "ant-scientific-integrity-guard-v1",
        "language": language,
        "original": original,
        "suggested": suggested,
        "duration_ms": duration_ms,
        "minilm_duration_ms": minilm_ms,
        "ram_rss_mb": memory.current_rss_mb(),
        **report,
    }
