# Özellik Özet Matrisi (`FEATURE_MATRIX.md`)

**Proje:** Ant Academic Studio (`apps/ant-academic-studio`)  
**Tarih:** 2026-12-09  

Detaylı 7 eksenli karar matrisi için [docs/research/feature-adoption-matrix.md](docs/research/feature-adoption-matrix.md) ve rakip karşılaştırması için [docs/research/feature-comparison.md](docs/research/feature-comparison.md) belgelerine bakınız.

---

## 1. Karar Özeti (37 Değerlendirilen Özellik)

| Karar | Adet | Temel Kapsam |
| :--- | :---: | :--- |
| **`ADOPT (AL)`** | 11 | 3 panelli çalışma alanı, Tiptap çekirdek editör, odak/komut paleti, nitelikli düz yazı filtresi, deterministik dil kuralları, `Scientific Integrity Guard`, öneri kartları, APA 7 çapraz kontrol, Zotero BibTeX/RIS/CSL-JSON, performans profilleri |
| **`ADAPT (İYİLEŞTİREREK AL)`** | 13 | Güvenli DOCX/MD içe-dışa aktarma, yerel sürüm geçmişi, 3 WCAG tema, tek kuyruklu lazy AI adaptörleri, A/B ölçüm ayrımı, uyuşmazlık & belirsiz bandı, renk körü dostu vurgulama, yerel sözlük, korumalı `qwen3.5:4b`, bağlamsal kelime önerici, özgün TR/EN ifade kütüphanesi, yerel benzerlik |
| **`RESEARCH (ARAŞTIR)`** | 4 | Kalibrasyon (Temp/Platt scaling), `BERTurk norm_v2` doğrulaması, ONNX/INT8 doğruluk-hız kıyası, gerçek 3 sınıflı `Mixed` modeli (ayrıca Aşama 7'de `harper-rs` EN kontrolü) |
| **`DEFER (ERTELE)`** | 2 | Opt-in Crossref/OpenAlex DOI doğrulaması (Aşama 9), tez/makale yapısal kontrol profilleri (Aşama 9) |
| **`REJECT (REDDET)`** | 7 | Bulut iş birliği/Tiptap Pro, sistem geneli keylogger eklenti, Binoculars 2×7B, **AI Humanizer/dedektör atlatma**, otomatik makale üretimi, `deepseek-v4-pro-9b-heretic`, toplu corpus kazıma, Zotero klonu, ücretli bulut API'leri |

---

## 2. Sürüm Bölümü

- **MVP (`v0.1.0` — Aşama 1–8):** `F-01`..`F-06`, `F-09`..`F-15`, `F-19`..`F-24`, `F-34` (çekirdek kuyruk & lazy load).
- **Gelişmiş Sürüm (`v1.0.0` — Aşama 9–12):** `F-27`..`F-34` + Aşama 11 bilimsel doğrulama + Aşama 12 Windows kurulum paketi.
- **Vazgeçilen Özellikler ve Gerekçeleri:** Tüm `REJECT` kararları gerekçeleriyle [feature-adoption-matrix.md](docs/research/feature-adoption-matrix.md) ve `docs/adr/` içinde kalıcı olarak belgelenmiştir.
