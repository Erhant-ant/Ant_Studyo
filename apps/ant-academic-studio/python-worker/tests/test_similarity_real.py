"""Real offline MiniLM-L12-v2 local document similarity verification (Phase 9)."""

from __future__ import annotations

import sys
from pathlib import Path

WORKER_ROOT = Path(__file__).resolve().parents[1]
if str(WORKER_ROOT) not in sys.path:
    sys.path.insert(0, str(WORKER_ROOT))

from memory_manager import ModelMemoryManager  # noqa: E402
from pipeline.similarity import run_local_similarity_pipeline  # noqa: E402


def test_real_offline_minilm_local_similarity_paraphrase_and_control() -> None:
    memory = ModelMemoryManager(initial_profile="balanced")
    try:
        # Paragraph 0: uncited paraphrase of local corpus doc
        # (low 4-gram lexical overlap, high MiniLM cosine)
        p_paraphrase = (
            "Üniversite öğrencilerinin bilimsel metin yazma sürecindeki öz-yeterlik algıları ile "
            "eleştirel düşünme eğilimleri arasında pozitif yönlü bir ilişki gözlenmiştir."
        )
        # Paragraph 1: exact self-duplicate inside the active manuscript
        p_dup_1 = (
            "Araştırma kapsamında toplanan anket verileri parametrik olmayan testler kullanılarak "
            "analiz edilmiş ve grup farkları raporlanmıştır."
        )
        # Paragraph 2: exact duplicate of Paragraph 1
        p_dup_2 = p_dup_1
        # Paragraph 3: completely unrelated topic (must NOT trigger any match)
        p_unrelated = (
            "Kuzey Atlantik deniz akıntılarındaki tuzluluk değişimleri kıyı ekosistemlerinin "
            "mevsimsel sıcaklık dengesini doğrudan etkilemektedir."
        )

        active_text = f"{p_paraphrase}\n\n{p_dup_1}\n\n{p_dup_2}\n\n{p_unrelated}"
        corpus_docs = [
            {
                "id": "local-thesis-ch2",
                "title": "Yerel Tez Literatür Notları",
                "text": (
                    "Lisans öğrencilerinin akademik yazım öz-yeterlik düzeyleri ile eleştirel "
                    "düşünme becerileri arasında anlamlı ve olumlu bir bağ saptanmıştır."
                ),
            }
        ]

        result = run_local_similarity_pipeline(
            active_text=active_text,
            active_title="Tez Taslağı",
            corpus_documents=corpus_docs,
            memory=memory,
            use_minilm=True,
        )

        assert result["minilm_used"] is True
        assert result["active_paragraphs"] == 4
        assert result["corpus_documents_scanned"] == 1
        assert result["duration_ms"] >= 0
        assert result["ram_rss_mb"] > 0

        matches = result["matches"]
        assert len(matches) >= 2

        # 1. Self-duplicate detected with cosine ~1.0
        self_dups = [m for m in matches if m["scope"] == "self_duplicate"]
        assert len(self_dups) == 1
        assert self_dups[0]["semantic_similarity"] is not None
        assert self_dups[0]["semantic_similarity"] >= 0.99

        # 2. Cross-doc uncited paraphrase caught by real offline MiniLM
        # despite low lexical overlap
        lib_matches = [m for m in matches if m["scope"] == "local_library"]
        assert len(lib_matches) == 1
        assert lib_matches[0]["source_paragraph_index"] == 0
        assert lib_matches[0]["semantic_similarity"] is not None
        assert lib_matches[0]["semantic_similarity"] >= 0.72
        assert lib_matches[0]["has_citation"] is False

        # 3. Unrelated paragraph (index 3) produced zero false matches
        assert all(m["source_paragraph_index"] != 3 for m in matches)
    finally:
        memory.unload_all(include_ollama=False)
