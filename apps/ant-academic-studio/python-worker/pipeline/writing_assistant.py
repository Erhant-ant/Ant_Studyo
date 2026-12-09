"""Controlled local LLM (qwen3.5:4b) academic review and context-aware word recommender.

Scientific integrity & anti-evasion invariants:
- Strictly localhost Ollama (`qwen3.5:4b`, `think: false`, `temperature: 0.1`, `num_ctx: 4096`).
- Zero AI-detector evasion or "humanizer" rewriting.
- Every review suggestion MUST quote an exact verbatim substring present in the input text;
  phantom / hallucinated original strings are deterministically rejected and counted.
- Preliminary numeric/citation/negation/causality drift warnings are attached immediately
  (Phase 8 will layer full Scientific Integrity Guard + MiniLM semantic verification).
"""

from __future__ import annotations

import threading
import time
from typing import Any, Literal

from adapters.base import ProgressCallback, check_cancelled
from adapters.ollama_adapter import DEFAULT_OLLAMA_MODEL, generate_ollama_structured
from memory_manager import ModelMemoryManager
from pipeline.integrity_guard import (
    evaluate_integrity_deterministic,
    evaluate_pairs_with_integrity_guard,
)
from protocol import OllamaGeneratePayload

LanguageCode = Literal["tr-TR", "en-US"]
WritingProfile = Literal["article", "thesis", "proposal"]

ACADEMIC_REVIEW_SCHEMA: dict[str, Any] = {
    "type": "object",
    "properties": {
        "suggestions": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "category": {
                        "type": "string",
                        "enum": [
                            "academic_tone",
                            "clarity",
                            "sentence_flow",
                            "grammar",
                            "terminology",
                        ],
                    },
                    "original": {"type": "string"},
                    "suggested": {"type": "string"},
                    "explanation": {"type": "string"},
                },
                "required": ["category", "original", "suggested", "explanation"],
            },
        }
    },
    "required": ["suggestions"],
}

WORD_SYNONYMS_SCHEMA: dict[str, Any] = {
    "type": "object",
    "properties": {
        "context_role": {"type": "string"},
        "recommendations": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "term": {"type": "string"},
                    "group": {
                        "type": "string",
                        "enum": ["academic", "simpler", "contextual"],
                    },
                    "cross_lingual_equivalent": {"type": "string"},
                    "nuance_note": {"type": "string"},
                    "why_suitable": {"type": "string"},
                    "usage_example": {"type": "string"},
                },
                "required": [
                    "term",
                    "group",
                    "cross_lingual_equivalent",
                    "nuance_note",
                    "why_suitable",
                    "usage_example",
                ],
            },
        },
    },
    "required": ["context_role", "recommendations"],
}


def _tr_lower(text: str) -> str:
    return text.replace("I", "ı").replace("İ", "i").lower()


def compute_span_hash(rule_code: str, original_text: str) -> str:
    """Matches frontend FNV-1a 32-bit span_hash for consistent ignored_rules keying."""
    raw = f"{rule_code}::{original_text}"
    h = 0x811C9DC5
    for ch in raw:
        h ^= ord(ch)
        h = (h * 0x01000193) & 0xFFFFFFFF
    return f"{h:08x}"


def inspect_preliminary_integrity_warning(
    original: str,
    suggested: str,
    language: LanguageCode,
) -> str | None:
    """Delegates to the full Phase 8 deterministic Scientific Integrity Guard."""
    report = evaluate_integrity_deterministic(
        original=original,
        suggested=suggested,
        language=language,
    )
    if not report["violations"]:
        return None
    messages = [
        (_tr_lower(msg[:1]) + msg[1:]) if msg else msg
        for msg in (str(v["message"]) for v in report["violations"])
    ]
    prefix = (
        "Bilimsel bütünlük uyarısı: "
        if language == "tr-TR"
        else "Scientific integrity notice: "
    )
    return prefix + " ".join(messages)


def _format_warning_from_integrity(
    integrity: dict[str, Any],
    language: LanguageCode,
) -> str | None:
    violations = integrity.get("violations") or []
    if not violations:
        return None
    joined = " ".join(str(v["message"]) for v in violations)
    if integrity.get("status") == "blocked":
        prefix = "Engellendi: " if language == "tr-TR" else "Blocked: "
        return f"{prefix}{joined}"
    prefix = (
        "Bilimsel bütünlük uyarısı: "
        if language == "tr-TR"
        else "Scientific integrity notice: "
    )
    return f"{prefix}{joined}"


def verify_academic_suggestions(
    source_text: str,
    raw_suggestions: list[dict[str, Any]],
    language: LanguageCode,
    max_suggestions: int = 5,
) -> tuple[list[dict[str, Any]], int]:
    """Deterministically verifies LLM suggestions against verbatim source text.

    Rejects any phantom/hallucinated suggestion whose `original` string does not exist
    verbatim in `source_text`, preventing Qwen's documented phantom-error behavior.
    """
    verified: list[dict[str, Any]] = []
    rejected_phantom_count = 0
    used_spans: set[tuple[int, int]] = set()
    allowed_cats = {"academic_tone", "clarity", "sentence_flow", "grammar", "terminology"}

    for item in raw_suggestions:
        if not isinstance(item, dict):
            rejected_phantom_count += 1
            continue
        original = str(item.get("original") or "").strip()
        suggested = str(item.get("suggested") or "").strip()
        explanation = str(item.get("explanation") or "").strip()
        category = str(item.get("category") or "academic_tone").strip()
        if category not in allowed_cats:
            category = "academic_tone"

        if len(original) < 2 or not suggested or original == suggested:
            rejected_phantom_count += 1
            continue

        start_char = source_text.find(original)
        if start_char < 0:
            rejected_phantom_count += 1
            continue

        end_char = start_char + len(original)
        span_key = (start_char, end_char)
        if span_key in used_spans:
            continue
        used_spans.add(span_key)

        rule_code = f"llm_{category}"
        integrity = evaluate_integrity_deterministic(
            original=original,
            suggested=suggested,
            language=language,
            source_text=source_text,
        )
        warning = _format_warning_from_integrity(integrity, language)
        verified.append(
            {
                "id": f"llm-{category}-{start_char}-{end_char}",
                "rule_code": rule_code,
                "span_hash": compute_span_hash(rule_code, original),
                "category": category,
                "original": original,
                "suggested": suggested,
                "start_char": start_char,
                "end_char": end_char,
                "explanation": explanation
                or (
                    "Akademik anlatım ve açıklık önerisi."
                    if language == "tr-TR"
                    else "Academic clarity and style suggestion."
                ),
                "validation_warning": warning,
                "integrity": integrity,
            }
        )
        if len(verified) >= max_suggestions:
            break

    return verified, rejected_phantom_count


def normalize_word_recommendations(
    word: str,
    raw_parsed: Any,
    language: LanguageCode,
) -> tuple[str, list[dict[str, str]]]:
    """Deduplicates and cleans structured word synonym recommendations."""
    if not isinstance(raw_parsed, dict):
        return "", []

    context_role = str(raw_parsed.get("context_role") or "").strip()
    raw_list = raw_parsed.get("recommendations")
    if not isinstance(raw_list, list):
        return context_role, []

    base_norm = _tr_lower(word.strip()) if language == "tr-TR" else word.strip().lower()
    seen: set[str] = {base_norm}
    cleaned: list[dict[str, str]] = []

    for entry in raw_list:
        if not isinstance(entry, dict):
            continue
        term = str(entry.get("term") or "").strip()
        if not term:
            continue
        norm = _tr_lower(term) if language == "tr-TR" else term.lower()
        if norm in seen:
            continue
        seen.add(norm)

        group = str(entry.get("group") or "contextual").strip()
        if group not in ("academic", "simpler", "contextual"):
            group = "contextual"

        cleaned.append(
            {
                "term": term,
                "group": group,
                "cross_lingual_equivalent": str(
                    entry.get("cross_lingual_equivalent") or ""
                ).strip(),
                "nuance_note": str(entry.get("nuance_note") or "").strip(),
                "why_suitable": str(entry.get("why_suitable") or "").strip(),
                "usage_example": str(entry.get("usage_example") or "")
                .replace("**", "")
                .strip(),
            }
        )
        if len(cleaned) >= 6:
            break

    return context_role, cleaned


def _build_academic_review_prompts(
    text: str,
    language: LanguageCode,
    profile: WritingProfile,
    max_suggestions: int,
) -> tuple[str, str]:
    if language == "tr-TR":
        profile_label = {
            "article": "hakemli akademik makale",
            "thesis": "lisansüstü tez",
            "proposal": "araştırma önerisi",
        }[profile]
        system = (
            "Sen titiz bir Türkçe akademik editörsün. Yalnızca geçerli JSON üret. "
            "KESİN KURALLAR:\n"
            "1) Sadece akademik üslup, açıklık, anlatım akışı ve dilbilgisi "
            "iyileştirmeleri öner.\n"
            "2) Asla AI dedektörü atlatma veya 'humanizer' amaçlı metin bozma yapma.\n"
            "3) Sayıları, yüzdeleri, örneklem büyüklüğünü (n), p/r/R2 değerlerini, "
            "yılları, yazar adlarını, atıfları, DOI'leri, olumsuzlukları ve "
            "ilişki-nedensellik ayrımını ASLA değiştirme.\n"
            "4) 'original' alanı mutlaka verilen metinden BİREBİR kopyalanmış bir "
            "alt-dize olmalıdır. Metinde bulunmayan hata uydurma.\n"
            "5) Metin zaten yüksek akademik kalitedeyse boş dizi döndür."
        )
        prompt = (
            f"Belge profili: {profile_label}.\n"
            f"Aşağıdaki Türkçe akademik metin için en fazla {max_suggestions} adet somut, "
            "anlamı koruyan düzenleme önerisi üret. Açıklamaları kısa ve Türkçe yaz.\n\n"
            f"METİN:\n{text}"
        )
        return system, prompt

    profile_label = {
        "article": "peer-reviewed scholarly article",
        "thesis": "graduate thesis",
        "proposal": "research proposal",
    }[profile]
    system = (
        "You are a rigorous academic copy-editor. Output ONLY valid JSON matching the schema.\n"
        "STRICT RULES:\n"
        "1) Suggest ONLY genuine improvements to scholarly tone, clarity, flow, or grammar.\n"
        "2) NEVER rewrite to evade AI detectors or act as a humanizer.\n"
        "3) NEVER alter numbers, percentages, sample sizes (n), p/r/R2 values, years, "
        "authors, citations, DOIs, negation polarity, or turn correlation into causation.\n"
        "4) The 'original' field MUST be copied VERBATIM from the source text. "
        "Do not invent phantom errors.\n"
        "5) If the text is already clear and scholarly, return an empty suggestions array."
    )
    prompt = (
        f"Document profile: {profile_label}.\n"
        f"Produce at most {max_suggestions} precise, meaning-preserving suggestions for this text. "
        "Keep explanations concise and in English.\n\n"
        f"TEXT:\n{text}"
    )
    return system, prompt


def _build_word_synonyms_prompts(
    word: str,
    sentence: str,
    language: LanguageCode,
    profile: WritingProfile,
) -> tuple[str, str]:
    if language == "tr-TR":
        system = (
            "Sen Türkçe akademik yazım uzmanısın. Yalnızca geçerli JSON üret.\n"
            "KRİTİK KURAL: 'term' alanı KESİNLİKLE TÜRKÇE bir sözcük veya ifade olmalıdır "
            "(ASLA İngilizce kelime yazma). İngilizce akademik karşılık YALNIZCA "
            "'cross_lingual_equivalent' alanına yazılır.\n"
            "Verilen Türkçe sözcük için cümlenin bağlamına ve Türkçe ek uyumuna uygun "
            "tam 3 veya 4 farklı TÜRKÇE alternatif öner ('academic', 'simpler', 'contextual').\n"
            "'nuance_note' ve 'why_suitable': en fazla 10 kelimelik kısa Türkçe açıklama. "
            "'usage_example': önerilen Türkçe 'term' sözcüğünü içeren kısa Türkçe cümle."
        )
        prompt = (
            f"Profil: {profile}\n"
            f"Hedef Türkçe sözcük: {word}\n"
            f"Bağlam cümlesi: {sentence}\n\n"
            "Hedef sözcük yerine bu Türkçe cümlede kullanılabilecek 3 veya 4 farklı "
            "TÜRKÇE alternatif üret ('term' mutlaka Türkçe olsun; hedef sözcüğü tekrar etme)."
        )
        return system, prompt

    system = (
        "You are a bilingual (EN/TR) academic lexicographer. Output ONLY valid JSON.\n"
        "Recommend 3 or 4 contextually accurate alternatives covering 'academic', 'simpler', "
        "and 'contextual'. Keep every note ultra-concise (<= 10 words).\n"
        "Provide 1-3 word Turkish counterpart in 'cross_lingual_equivalent', brief 'nuance_note', "
        "brief 'why_suitable', and a short single-clause 'usage_example' (<= 12 words)."
    )
    prompt = (
        f"Profile: {profile}\n"
        f"Target word: {word}\n"
        f"Context sentence: {sentence}\n\n"
        "Return 3 or 4 distinct contextual alternatives (never echo the target word)."
    )
    return system, prompt


def run_academic_review_pipeline(
    text: str,
    language: LanguageCode,
    profile: WritingProfile,
    memory: ModelMemoryManager,
    max_suggestions: int = 5,
    endpoint: str = "http://127.0.0.1:11434",
    model: str = DEFAULT_OLLAMA_MODEL,
    cancel_event: threading.Event | None = None,
    on_progress: ProgressCallback | None = None,
) -> dict[str, Any]:
    """Runs controlled local Qwen3.5 academic review with verbatim substring verification."""
    check_cancelled(cancel_event)
    t0 = time.perf_counter()
    policy = memory.policy()
    system, prompt = _build_academic_review_prompts(text, language, profile, max_suggestions)

    if on_progress:
        on_progress("Preparing local Qwen3.5 academic review...", 12)

    req = OllamaGeneratePayload(
        model=model,
        endpoint=endpoint,
        system=system,
        prompt=prompt,
        temperature=0.1,
        num_ctx=4096,
        num_predict=896,
        json_schema=ACADEMIC_REVIEW_SCHEMA,
        keep_alive=policy["ollama_keep_alive"],
    )
    raw = generate_ollama_structured(
        req,
        default_keep_alive=policy["ollama_keep_alive"],
        cancel_event=cancel_event,
        on_progress=on_progress,
    )

    parsed = raw.get("parsed_json")
    raw_items = parsed.get("suggestions", []) if isinstance(parsed, dict) else []
    if not isinstance(raw_items, list):
        raw_items = []

    verified, rejected_phantom = verify_academic_suggestions(
        source_text=text,
        raw_suggestions=raw_items,
        language=language,
        max_suggestions=max_suggestions,
    )

    # Phase 8 mandatory Scientific Integrity Guard + single-batch offline MiniLM semantic check
    minilm_ms: int | None = None
    safe_suggestions: list[dict[str, Any]] = []
    blocked_suggestions: list[dict[str, Any]] = []
    if verified:
        pairs = [(item["original"], item["suggested"]) for item in verified]
        reports, minilm_ms = evaluate_pairs_with_integrity_guard(
            pairs=pairs,
            language=language,
            memory=memory,
            source_text=text,
            use_minilm=True,
            cancel_event=cancel_event,
            on_progress=on_progress,
        )
        for item, report in zip(verified, reports, strict=True):
            item["integrity"] = report
            item["validation_warning"] = _format_warning_from_integrity(report, language)
            if report["status"] == "blocked":
                blocked_suggestions.append(item)
            else:
                safe_suggestions.append(item)

    duration_ms = int((time.perf_counter() - t0) * 1000)
    if on_progress:
        on_progress("Verified academic review suggestions with Scientific Integrity Guard", 100)

    return {
        "engine": "ant-writing-assistant-v1",
        "model": raw["model"],
        "language": language,
        "profile": profile,
        "json_valid": bool(raw["json_valid"]),
        "suggestions": safe_suggestions,
        "blocked_suggestions": blocked_suggestions,
        "rejected_phantom_count": rejected_phantom,
        "blocked_integrity_count": len(blocked_suggestions),
        "duration_ms": duration_ms,
        "minilm_duration_ms": minilm_ms,
        "tokens_per_sec": raw.get("tokens_per_sec"),
        "ram_rss_mb": memory.current_rss_mb(),
    }


def run_word_synonyms_pipeline(
    word: str,
    sentence: str,
    language: LanguageCode,
    profile: WritingProfile,
    memory: ModelMemoryManager,
    endpoint: str = "http://127.0.0.1:11434",
    model: str = DEFAULT_OLLAMA_MODEL,
    cancel_event: threading.Event | None = None,
    on_progress: ProgressCallback | None = None,
) -> dict[str, Any]:
    """Runs context-aware bilingual academic word recommendation via local Qwen3.5."""
    check_cancelled(cancel_event)
    t0 = time.perf_counter()
    policy = memory.policy()
    system, prompt = _build_word_synonyms_prompts(word, sentence, language, profile)

    if on_progress:
        on_progress("Preparing context-aware word recommendations...", 15)

    req = OllamaGeneratePayload(
        model=model,
        endpoint=endpoint,
        system=system,
        prompt=prompt,
        temperature=0.1,
        num_ctx=4096,
        num_predict=896,
        json_schema=WORD_SYNONYMS_SCHEMA,
        keep_alive=policy["ollama_keep_alive"],
    )
    raw = generate_ollama_structured(
        req,
        default_keep_alive=policy["ollama_keep_alive"],
        cancel_event=cancel_event,
        on_progress=on_progress,
    )

    context_role, recommendations = normalize_word_recommendations(
        word=word,
        raw_parsed=raw.get("parsed_json"),
        language=language,
    )

    duration_ms = int((time.perf_counter() - t0) * 1000)
    if on_progress:
        on_progress("Word recommendations ready", 100)

    return {
        "engine": "ant-word-recommender-v1",
        "model": raw["model"],
        "word": word,
        "sentence": sentence,
        "language": language,
        "context_role": context_role,
        "json_valid": bool(raw["json_valid"]),
        "recommendations": recommendations,
        "duration_ms": duration_ms,
        "tokens_per_sec": raw.get("tokens_per_sec"),
        "ram_rss_mb": memory.current_rss_mb(),
    }
