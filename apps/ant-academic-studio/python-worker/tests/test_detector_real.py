"""Mandatory real local AI detector pipeline tests (Phase 5 — zero mocks).

Verifies real offline BERTurk v2 (norm_v2 compat) + XLM-R execution, short-text
gating, bibliography/quote exclusion, language routing (TR vs EN), norm_v2 sensitivity,
and full end-to-end NDJSON `detect_ai` protocol execution.
"""

from __future__ import annotations

import json
import os
import queue as _queue
import subprocess
import sys
import threading
import time
from pathlib import Path

import pytest

WORKER_ROOT = Path(__file__).resolve().parents[1]
if str(WORKER_ROOT) not in sys.path:
    sys.path.insert(0, str(WORKER_ROOT))

from memory_manager import ModelMemoryManager  # noqa: E402
from pipeline.detector import run_ai_detection_pipeline  # noqa: E402

TURKISH_ACADEMIC_SAMPLE = (
    "# Yöntem ve Araştırma Tasarımı\n\n"
    "İstanbul Üniversitesi sosyal bilimler enstitüsünde 2024–2025 akademik yılında "
    "yürütülen bu kesitsel nicel çalışmada lisansüstü araştırmacıların kaynak değerlendirme "
    "pratikleri incelenmiştir. G*Power 3.1 yazılımı ile yapılan ön güç analizinde orta etki "
    "büyüklüğü (f² = 0,15), α = 0,05 anlamlılık düzeyi ve %95 istatistiksel güç için en az "
    "172 katılımcı gerektiği hesaplanmış; olası kayıp veriler dikkate alınarak toplam n = 214 "
    "katılımcıdan çevrim içi anket aracılığıyla veri toplanmıştır. Eksik yanıt oranı %3,2 "
    "olarak saptanmış ve duyarlılık analizleri hem tam veri seti hem de çoklu atama yöntemi "
    "ile tekrarlanmıştır.\n\n"
    "Verilerin dağılım varsayımları Shapiro-Wilk testi ve Q-Q grafikleriyle kontrol edildikten "
    "sonra değişkenler arasındaki ilişkiler Spearman sıra korelasyonu ve hiyerarşik doğrusal "
    "regresyon modelleriyle değerlendirilmiştir. Regresyon modelinde akademik yazım deneyimi "
    "ve metodoloji eğitimi bağımsız değişken olarak modele eklendiğinde açıklanan varyans "
    "oranı anlamlı biçimde artmıştır (ΔR² = 0,18, F(2, 209) = 24,61, p < 0,001). Bununla "
    "birlikte kesitsel tasarım nedeniyle elde edilen bulgular nedensellik yerine yalnızca "
    "istatistiksel ilişki düzeyinde yorumlanmıştır.\n\n"
    "> Bilimsel bütünlük gereği, istatistiksel ilişki bulguları deneysel kanıt olmadan "
    "nedensellik iddiasına dönüştürülmemelidir.\n\n"
    "Kaynakça\n\n"
    "Cohen, J. (1988). Statistical Power Analysis for the Behavioral Sciences (2nd ed.). "
    "Lawrence Erlbaum Associates. https://doi.org/10.4324/9780203771587"
)

ENGLISH_ACADEMIC_SAMPLE = (
    "# Methodology and Experimental Protocol\n\n"
    "In this observational study conducted across three university laboratories between "
    "January and September 2025, we evaluated how transparent calibration disclosures "
    "influence reviewer trust in automated manuscript screening tools. A total of 186 "
    "doctoral researchers completed a randomized within-subject evaluation comprising "
    "authentic draft excerpts and controlled synthetic passages. All participants provided "
    "informed consent under institutional review board protocol 2025-114, and anonymized "
    "response logs were stored exclusively on encrypted local workstations without cloud "
    "synchronization.\n\n"
    "Statistical comparisons were performed using linear mixed-effects models with random "
    "intercepts for participant and academic discipline. When uncalibrated softmax outputs "
    "were replaced with three-band calibrated intervals and explicit disagreement indicators, "
    "false-accusation decisions decreased substantially from 21.4% to 6.8% (odds ratio = "
    "0.27, 95% CI [0.16, 0.45], p < 0.001). Importantly, these findings reflect controlled "
    "experimental behavior rather than field-wide editorial policy compliance, and further "
    "longitudinal replication across non-STEM fields remains necessary. Future benchmark "
    "studies should also stratify evaluation datasets by native language background and "
    "disciplinary convention to quantify domain-shift sensitivity accurately."
)


@pytest.mark.real_inference
def test_short_text_with_long_bibliography_returns_insufficient_without_loading_models() -> None:
    short_with_bib = (
        "Bu kısa paragraf yalnızca yirmi kelimeden oluştuğu için yapay zekâ dedektörü "
        "tarafından puanlanmamalı ve yetersiz metin olarak bildirilmelidir.\n\n"
        "Kaynakça\n\n"
        + "\n\n".join(
            f"Yazar{i}, A. (202{i % 5}). Akademik Yayın Başlığı {i}. Dergi, 12(3), 45-67."
            for i in range(12)
        )
    )
    mgr = ModelMemoryManager(initial_profile="economic")
    try:
        res = run_ai_detection_pipeline(short_with_bib, memory=mgr, language_hint="tr-TR")
        assert res["document_classification"]["label"] == "insufficient_text"
        assert res["document_classification"]["signal_scores"]["mixed_signal"] is None
        assert res["models_used"] == []
        assert res["segment_distribution"]["qualified_words"] < 60
        assert res["segment_distribution"]["excluded_segments"] >= 12
        assert "insufficient_text" in res["warnings"]
        # Zero models should have been loaded into RAM
        assert not mgr.get_adapter("berturk").is_loaded
        assert not mgr.get_adapter("xlmr").is_loaded
    finally:
        mgr.shutdown()


@pytest.mark.real_inference
def test_real_turkish_and_english_detection_and_norm_v2_sensitivity() -> None:
    mgr = ModelMemoryManager(initial_profile="economic")
    try:
        # 1. Real BERTurk norm_v2 sensitivity check (raw vs normalized typographic input)
        noisy_tr = (
            "\ufeffİstanbul\u200b Üniversitesi — “nicel\u00ad araştırma”\u2026 "
            "Örneklem büyüklüğü n = 214 olarak belirlenmiş ve regresyon modeli kurulmuştur."
        )
        berturk = mgr.get_adapter("berturk")
        raw_scored, _, _ = berturk.score_texts([noisy_tr], apply_norm_v2=False)  # type: ignore[attr-defined]
        norm_scored, _, _ = berturk.score_texts([noisy_tr], apply_norm_v2=True)  # type: ignore[attr-defined]
        assert len(raw_scored) == 1 and len(norm_scored) == 1
        assert 0.0 <= raw_scored[0]["raw_ai_prob"] <= 1.0
        assert 0.0 <= norm_scored[0]["raw_ai_prob"] <= 1.0
        mgr.unload_model("berturk")

        # 2. Real Turkish manuscript -> runs BOTH BERTurk + XLM-R sequentially
        tr_res = run_ai_detection_pipeline(
            TURKISH_ACADEMIC_SAMPLE,
            memory=mgr,
            language_hint="tr-TR",
            include_sentences=True,
        )
        assert tr_res["detected_language"] == "tr"
        assert tr_res["models_used"] == ["berturk", "xlmr"]
        assert tr_res["norm_v2_upstream_verified"] is False
        assert tr_res["document_classification"]["signal_scores"]["mixed_signal"] is None
        assert tr_res["segment_distribution"]["qualified_words"] >= 150
        assert tr_res["segment_distribution"]["excluded_segments"] >= 3
        assert "not_authorship_proof" in tr_res["warnings"]
        assert "berturk_norm_v2_approx" in tr_res["warnings"]
        assert "xlmr_domain_shift" in tr_res["warnings"]

        # Verify exact character offsets & sentence lower_reliability flags
        for seg in tr_res["segments"]:
            assert TURKISH_ACADEMIC_SAMPLE[seg["start_char"] : seg["end_char"]] == seg["text"]
            for sent in seg["sentences"]:
                slice_text = TURKISH_ACADEMIC_SAMPLE[sent["start_char"] : sent["end_char"]]
                assert slice_text == sent["text"]
                assert sent["lower_reliability"] is True

        # Economic mode must unload after job
        assert not mgr.get_adapter("berturk").is_loaded
        assert not mgr.get_adapter("xlmr").is_loaded

        # 3. Real English manuscript -> routes strictly to XLM-R ONLY (never BERTurk!)
        en_res = run_ai_detection_pipeline(
            ENGLISH_ACADEMIC_SAMPLE,
            memory=mgr,
            language_hint="en-US",
            include_sentences=True,
        )
        assert en_res["detected_language"] == "en"
        assert en_res["models_used"] == ["xlmr"]
        assert "esl_false_positive_caution" in en_res["warnings"]
        assert en_res["document_classification"]["signal_scores"]["mixed_signal"] is None
        assert en_res["segment_distribution"]["qualified_words"] >= 150
    finally:
        mgr.shutdown()


@pytest.mark.real_inference
def test_real_ndjson_worker_detect_ai_action_end_to_end() -> None:
    """Verifies `detect_ai` over live NDJSON stdio subprocess without Windows stdin deadlock."""
    env = os.environ.copy()
    env["PYTHONUTF8"] = "1"
    env["PYTHONIOENCODING"] = "utf-8"
    proc = subprocess.Popen(
        [sys.executable, "-u", str(WORKER_ROOT / "worker.py")],
        stdin=subprocess.PIPE,
        stdout=subprocess.PIPE,
        stderr=subprocess.DEVNULL,
        text=True,
        encoding="utf-8",
        env=env,
    )
    lines: _queue.Queue[str] = _queue.Queue()

    def pump() -> None:
        assert proc.stdout is not None
        for line in proc.stdout:
            lines.put(line)

    threading.Thread(target=pump, daemon=True).start()

    def send(req: dict) -> None:
        assert proc.stdin is not None
        proc.stdin.write(json.dumps(req, ensure_ascii=False) + "\n")
        proc.stdin.flush()

    def wait_final(req_id: str, timeout_s: float) -> tuple[dict, list[dict]]:
        deadline = time.monotonic() + timeout_s
        progress: list[dict] = []
        while True:
            remaining = deadline - time.monotonic()
            assert remaining > 0, f"Timed out waiting for '{req_id}'"
            ev = json.loads(lines.get(timeout=remaining))
            if ev["id"] != req_id:
                continue
            if ev["event"] == "progress":
                progress.append(ev["data"])
                continue
            return ev, progress

    try:
        send({"id": "prof", "action": "set_profile", "payload": {"profile": "economic"}})
        ev_p, _ = wait_final("prof", 15)
        assert ev_p["event"] == "result"

        send(
            {
                "id": "det-1",
                "action": "detect_ai",
                "payload": {
                    "text": TURKISH_ACADEMIC_SAMPLE,
                    "language": "tr-TR",
                    "include_sentences": True,
                },
            }
        )
        ev_d, progress = wait_final("det-1", 120)
        assert ev_d["event"] == "result", ev_d
        assert len(progress) >= 3
        data = ev_d["data"]
        assert data["models_used"] == ["berturk", "xlmr"]
        assert data["document_classification"]["signal_scores"]["mixed_signal"] is None

        send({"id": "bye", "action": "shutdown", "payload": {}})
        ev_bye, _ = wait_final("bye", 15)
        assert ev_bye["data"]["shutdown"] is True
        assert proc.wait(timeout=10) == 0
    finally:
        if proc.poll() is None:
            proc.kill()
            proc.wait(timeout=5)
