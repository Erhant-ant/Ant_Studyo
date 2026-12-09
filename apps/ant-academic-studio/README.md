# Ant Academic Studio

**Yerel, ücretsiz, gizlilik öncelikli ve bilimsel bütünlük korumalı akademik yazım, metin analizi ve yapay zekâ sinyal inceleme masaüstü uygulaması.**

- **Monorepo Konumu:** `apps/ant-academic-studio` (`Ant_Studyo`)
- **Mevcut Durum:** **Aşama 10 Tamamlandı** (`57/65` iş paketi, `%87,69`) — Vite `manualChunks` + `React.lazy` (`-%80,3` giriş paketi), uyarlamalı debounce ile 51.454 kelimelik tezde `14,9 ms` tuş akıcılığı, sıfır sapmalı ONNX FP32 `MiniLM` (`6,37×` hızlı soğuk açılış, `-350 MB` RAM), artımlı SHA-256 dedektör önbelleği (`1,94×–99,8×`), Tauri 2 `--release` doğrulaması (`164,87 MB` boşta RAM, `191 ms` sıcak açılış) ve 10 sınıflı otomatik güvenlik denetimi tamamlandı. *(Aşama 11 — Bilimsel AI Dedektörü Doğrulaması kullanıcı onayıyla başlayacaktır.)*
- **Lisans:** MIT License (bkz. [LICENSES.md](LICENSES.md))
- **Geliştirme Dalı:** `feat/ant-academic-studio`

---

## Temel Hedefler

1. **%100 Local-First Gizlilik:** Yayımlanmamış tezler, makaleler ve araştırma verileri bilgisayarınızdan çıkmaz; hesap, bulut yüklemesi, abonelik ve telemetri yoktur.
2. **Türkçe ve İngilizce Birinci Sınıf Akademik Destek:** Sondan eklemeli Türkçe dil yapısı (`I/İ/ı/i`, ek uyumu, yerel akademik ifade kalıpları) ve İngilizce akademik yazım birlikte tasarlanır.
3. **Scientific Integrity Guard:** Düzenleme önerilerinin sayıları, p-değerlerini, atıfları, DOI numaralarını, olumsuzlukları ve korelasyon–nedensellik ayrımını bozmasını engelleyen çok katmanlı koruma.
4. **Bilimsel Olarak Dürüst AI Sinyal Analizi:** Kalibre edilmemiş ham skorları kesin yazarlık kanıtı gibi sunmayan; belge güven skoru ile metin bölümü dağılımını, minimum metin uzunluğunu ve modeller arası uyuşmazlığı şeffaf biçimde gösteren GPTZero esintili erişilebilir arayüz.
5. **Donanım Saygılı Mimari:** 16 GB RAM ve 4 GB VRAM üzerinde tembel yükleme, tek ağır görev kuyruğu, otomatik model boşaltma ve Ekonomik/Dengeli/Yüksek Performans profilleri.

---

## Planlanan Teknoloji Mimarisi (Sadeleştirilmiş)

- **Masaüstü Çekirdek:** Tauri 2 + Rust + Tokio + Serde + SQLite (`FTS5`) + `unicode-segmentation`
- **Frontend:** TypeScript + React 19 + Vite + Tailwind CSS + Radix UI + Lucide React + Tiptap Core (yalnız MIT) + Zod
- **Yerel AI Motoru:** İzole Python 3.13.16 subprocess (`stdin/stdout` NDJSON) + yerel çevrim dışı Hugging Face modelleri (`BERTurk`, `XLM-R`, `MiniLM`) + localhost Ollama (`qwen3.5:4b`)
- **Bilinçli Olarak Hariç Tutulanlar:** Electron, Next.js, Docker, Redis, Java/LanguageTool, bulut veritabanları, ücretli AI API'leri ve AI dedektörü atlatma ("humanizer") araçları.

---

## Proje Dokümantasyonu

| Belge | İçerik |
| :--- | :--- |
| [AGENTS.md](AGENTS.md) | Bağlayıcı mühendislik, güvenlik ve ajan çalışma kuralları |
| [ROADMAP.md](ROADMAP.md) | 12 aşamalı yol haritası, MVP (`v0.1.0`) vs Gelişmiş (`v1.0.0`) kapsamı ve 65 iş paketi |
| [ARCHITECTURE.md](ARCHITECTURE.md) | Tauri + Rust + Python NDJSON + Ollama + Scientific Integrity Guard mimarisi |
| [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md) | 3 özgün arayüz konsepti (`Emerald Desk`, `Obsidian Slate`, `Scholarly Paper`) ve WCAG 2.2 AA/AAA tokenları |
| [FEATURE_MATRIX.md](FEATURE_MATRIX.md) | Yönetici özellik karar özeti (`ADOPT` / `ADAPT` / `RESEARCH` / `DEFER` / `REJECT`) |
| [MODEL_REGISTRY.md](MODEL_REGISTRY.md) | Doğrulanmış yerel Hugging Face ve Ollama modellerinin kayıt defteri |
| [SECURITY.md](SECURITY.md) | Yerel tehdit modeli, IPC izinleri ve dosya/prompt güvenliği |
| [PERFORMANCE.md](PERFORMANCE.md) | Donanım bütçeleri, 3 performans profili ve bellek yönetim kuralları |
| [TEST_PLAN.md](TEST_PLAN.md) | 13 adımlı doğrulama protokolü, görsel kalite matrisi ve Aşama 11 bilimsel deney planı |
| [LICENSES.md](LICENSES.md) | Yazılım, model, font ve açık akademik corpus lisans denetimi |
| [KNOWN_ISSUES.md](KNOWN_ISSUES.md) | Tespit edilen ortam eksikleri, teknik borçlar ve açık riskler |
| [docs/research/competitor-analysis.md](docs/research/competitor-analysis.md) | Tüm rakiplerin kapsamlı analizi |
| [docs/research/user-feedback-analysis.md](docs/research/user-feedback-analysis.md) | Reddit, Türkçe forumlar, Trustpilot, HN ve YÖK/üniversite politika analizi |
| [docs/research/academic-literature-review.md](docs/research/academic-literature-review.md) | Hakemli bilimsel literatür taraması (`2026` & `2023–2024` çalışmaları) |
| [docs/research/technology-evaluation.md](docs/research/technology-evaluation.md) | 8 soruluk bağımlılık arındırma değerlendirmesi |
| [docs/research/source-register.md](docs/research/source-register.md) | Erişim tarihli ve erişim durumlu tam kaynak sicili |
