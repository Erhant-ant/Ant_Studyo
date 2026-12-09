# Performans ve Bilimsel Kıyaslama Kayıtları (`docs/benchmarks/README.md`)

**Proje:** Ant Academic Studio (`apps/ant-academic-studio`)  
**Oluşturma Tarihi:** 2026-12-09  

Bu klasör, Aşama 4, 5, 10 ve 11 boyunca gerçek referans donanımda gerçekleştirilen tekrarlanabilir hız, bellek ve bilimsel doğruluk ölçümlerini barındırır. **Ölçülmemiş veya tahmini değerler bu klasöre asla kaydedilmez.**

---

## 1. Referans Donanım ve Ortam Temel Çizgisi (2026-12-09)

| Bileşen | Doğrulanmış Değer |
| :--- | :--- |
| İşletim Sistemi | Microsoft Windows 11 Pro (`10.0.26200`) |
| İşlemci | 12th Gen Intel Core i5-12450H (8 çekirdek, 12 mantıksal iş parçacığı) |
| Bellek | 16 GB nominal (15,75 GB kullanılabilir fiziksel RAM) |
| Ekran Kartı | NVIDIA GeForce RTX 3050 Laptop GPU (4096 MiB VRAM, sürücü 512.15) |
| AI Python Ortamı | `%LOCALAPPDATA%\AntAcademicAI\.venv` — `Python 3.13.16`, `torch 2.15.0+cpu`, `transformers 5.27.0`, `sentence-transformers 6.3.0`, `onnxruntime 1.32.0` |
| Ollama | `0.40.17` (`qwen3.5:4b` — 3,3 GB) |
| Rust / Node | `rustc 1.99.1`, `cargo 1.99.1`, `node v26.12.1`, `npm 11.20.0`, `uv 0.13.1` |

---

## 2. Aşama 0 Öncesi Kayıtlı Gerçek Model Referans Ölçümleri

| Model | Yükleme | Inference | Disk (`safetensors` / Ollama) | Kaynak / Not |
| :--- | :---: | :---: | :---: | :--- |
| `BERTurk v2` | 1,89 sn | 329 ms | 442,5 MB | Ön test (`norm_v2` uygulanmadan — yalnız süre referansıdır) |
| `XLM-R` | 5,999 sn | 139 ms | 1.112,2 MB | Ön test (`min_len` kapısı uygulanmadan — yalnız süre referansıdır) |
| `MiniLM-L12-v2` | 1,794 sn | 104 ms (3 kısa metin) | 470,6 MB | 384-dim embedding, çevrim dışı |
| `qwen3.5:4b` | — | 12,93 tok/sn (36,54 sn test) | 3,3 GB | `think:false`, `num_ctx:4096`, JSON |
| `deepseek-v4-pro-9b-heretic` | — | 3,06 tok/sn | 5,6 GB | **Reddedildi** (sahte kaynak + yavaş) |

---

## 3. Aşama 1 Gerçek Masaüstü Ölçümleri (2026-12-09 — Debug Derleme)

| Ölçüm | Değer | Not |
| :--- | :---: | :--- |
| Vite üretim ön yüz paketi (`dist/`) | `337,11 kB` JS (`102,24 kB` gzip) • `12,63 kB` CSS (`3,64 kB` gzip) | 2,34 sn derleme süresi |
| Tauri 2 Debug EXE boyutu | `14,51 MB` | `src-tauri/target/debug/ant-academic-studio.exe` |
| İlk soğuk pencere açılışı (yeni WebView2 profili) | `3.016 ms` | İlk WebView2 kullanıcı veri dizini oluşturma dahil |
| Sıcak pencere açılışı (2. başlatma) | `293 ms` | Hedef `< 2.000 ms` içinde |
| Boşta Rust ana süreç RAM (Private / WorkingSet) | `5,67 MB` / `32,80 MB` | Python AI worker başlatılmadan |
| Boşta WebView2 alt süreçleri RAM (Private / WorkingSet) | `253,50 MB` / `463,56 MB` | Debug derleme, WebView2 `158.0.4370.61` |
| Birleşik boşta Özel RAM (Private) | `259,17 MB` | Release derlemede Aşama 10'da yeniden ölçülecek |
| Yerel SQLite FTS5 ilk açılış veritabanı | Oluşturuldu (`4.096 bayt`) | `%LOCALAPPDATA%\com.antstudyo.academic-studio\ant-academic-studio.sqlite3` |

### 3.1 Aşama 2 Paket ve Çoklu DPI Doğrulama Ölçümleri (2026-12-09)
- **Vite üretim paketi (`dist/`, Radix UI + `latin`/`latin-ext` yerel fontlar):** `478,77 kB` JS (`148,11 kB` gzip) • `29,37 kB` CSS (`6,62 kB` gzip) • `4,64 sn` derleme.
- **Playwright E2E (3 çözünürlük × 3 DPI):** `1366×768 @ %100` (`2,2 sn`), `1920×1080 @ %125` (`2,3 sn`), `2560×1440 @ %150` (`2,5 sn`) — 0 konsol hatası, 0 yatay taşma.

### 3.2 Aşama 3 Akademik Editör, Lazy DOCX Kodek ve Masaüstü Ölçümleri (2026-12-09)
- **Vite üretim paketi (`dist/`, Tiptap v3 + DOMPurify + dinamik DOCX kodekleri):**
  - Ana giriş paketi: `967,50 kB` JS (`305,13 kB` gzip) • `31,44 kB` CSS (`7,09 kB` gzip) • `8,16 sn` derleme.
  - Dinamik (`lazy`) DOCX içe/dışa aktarım parçaları: `docx` (`213,23 kB` / `70,07 kB` gzip), `mammoth` (`174,75 kB` / `50,43 kB` gzip), `jszip` (`96,87 kB` / `29,92 kB` gzip) — toplam `~485 kB` başlangıç yükünden ayrıldı (eager `1.452,98 kB` → lazy `967,50 kB`, `%33,4` açılış paketi azaltımı).
- **Gerçek Tauri 2 Debug EXE başlatma:** Pencere açılışı `2.309 ms` • Boşta Rust ana süreç RAM `6,09 MB` Private / `33,97 MB` WorkingSet • Yerel SQLite veritabanı otomatik olarak `schema_version = 2` (`content_html`) şemasına veri kayıpsız yükseldi.
- **Playwright E2E (3 çözünürlük × 3 DPI):** `1366×768 @ %100` (`2,6 sn`), `1920×1080 @ %125` (`2,4 sn`), `2560×1440 @ %150` (`2,7 sn`) — 0 konsol hatası, 0 yatay taşma.

### 3.3 Aşama 4 Yerel AI Motorları Ölçümleri (2026-12-09)
- **Ayrıntılı rapor:** [phase-04-runtime-baseline.md](phase-04-runtime-baseline.md)
- **Tembel başlatma:** Tauri 2 masaüstü açılışında `0` Python süreci başlatıldı (`Rust Private RAM: 3,97 MB`, `0 MB` AI RAM, `0 MB` VRAM).
- **İzole NDJSON Python worker:** Soğuk açılış `751 ms`, boşta RAM `41,88 MB` (`torch` açılışta yüklenmez).
- **Gerçek yerel çıkarım (`balanced`):** `MiniLM` `48 ms`, `BERTurk v2` `49 ms` (`load 675 ms`), `XLM-R` `81 ms` (`load 3.335 ms`), Ollama `qwen3.5:4b` `11,92 tok/sn` (`json_valid=true`, `2.581 MB` VRAM).
- **İptal ve boşaltma:** Canlı akış iptali `820 ms` (`+220 ms` tepki); `unload_all` ile `1.313,02 MB` RAM ve `2.581 MB → 0 MB` VRAM anında serbest bırakıldı.

### 3.4 Aşama 5 AI Dedektörü Ön İşleme & Uyuşmazlık Ölçümleri (2026-12-09)
- **Ayrıntılı rapor:** [phase-05-detector-calibration.md](phase-05-detector-calibration.md)
- **Türkçe akademik örnek (`156` nitelikli kelime, `BERTurk + XLM-R` sıralı):** `5.663 ms` — `BERTurk` (`0,0011 AI`) vs `XLM-R` (`0,9965 AI`) alan kayması çelişkisi yakalandı → `uncertain` (`disagreement_detected=true`, `mixed_signal=null`).
- **İngilizce akademik örnek (`167` nitelikli kelime, yalnız `XLM-R`):** `3.941 ms` — dil yönlendirme Türkçe `BERTurk`'ü çağırmadı; `esl_false_positive_caution` ve `xlmr_domain_shift` uyarıları eklendi.
- **Gerçek Tauri 2 Debug EXE başlatma (SQLite `v3`):** Pencere açılışı `3.216 ms`, Rust Private RAM `4,23 MB`, `NEW_PYTHON_SPAWNED=0`, yerel SQLite otomatik `v2 → v3` (`analysis_runs.model_versions_json`) göçü başarılı.

### 3.5 Aşama 6 GPTZero Tarzı Analiz Arayüzü Ölçümleri (2026-12-09)
- **Vite üretim paketi (`dist/`, ProseMirror dekorasyon katmanı + `AiDetectorPanel` + yerel rapor dışa aktarım):** Ana giriş paketi `1.033,08 kB` JS (`322,51 kB` gzip) • `33,95 kB` CSS (`7,49 kB` gzip) • `8,53 sn` derleme (DOCX kodekleri hâlâ tembel yüklemeyle ayrıdır).
- **Gerçek Tauri 2 Debug EXE başlatma:** Pencere açılışı `2.275 ms`, boşta Rust Private RAM `5,86 MB`.
- **Playwright 3-DPI E2E & Görsel Denetim:** `1366×768 @ %100`, `1920×1080 @ %125`, `2560×1440 @ %150` — `3/3` başarılı, 0 konsol hatası, 0 yatay taşma; `Emerald Desk` ve `Obsidian Slate` ekran görüntülerinde 3 renk körü dostu vurgu sınıfı ve hariç tutulan `Kaynakça` doğrulandı.

### 3.6 Aşama 7 Akademik Düzenleme ve Kelime Önerici Ölçümleri (2026-12-09)
- **Ayrıntılı rapor:** [phase-07-writing-assistant.md](phase-07-writing-assistant.md)
- **Vite üretim paketi (`dist/`, deterministik TR/EN motor + `WritingAssistantPanel` + ProseMirror alt çizgiler):** Ana giriş paketi `1.089,16 kB` JS (`338,10 kB` gzip) • `35,62 kB` CSS (`7,76 kB` gzip) • `10,53 sn` derleme.
- **Gerçek Localhost `qwen3.5:4b` çıkarımı:** `academic_review` (TR soğuk `99.505 ms` / `8,83 tok/sn`; EN sıcak `10.362 ms` / `13,05 tok/sn`, `0` hayalet öneri, `json_valid=true`), `word_synonyms` (TR `12,33 tok/sn` — 4 Türkçe alternatif; EN `11,23 tok/sn` — 4 İngilizce alternatif), zirve VRAM `2.583 MB` → `unload_all` sonrası `0 MB`.
- **Gerçek Tauri 2 Debug EXE başlatma:** Pencere açılışı `1.897 ms`, boşta Rust Private RAM `4,41 MB`, açılışta başlatılan Python süreci `0`.

### 3.7 Aşama 8 Scientific Integrity Guard (`MiniLM-L12-v2`) Ölçümleri (2026-12-09)
- **Ayrıntılı rapor:** [phase-08-integrity-guard.md](phase-08-integrity-guard.md)
- **Çevrim dışı `MiniLM-L12-v2` sıcak denetim süresi:** `12–29 ms` (güvenli yeniden ifade `0,9780 pass`, korelasyon→nedensellik `0,8062` skoruna rağmen deterministik kilitle `blocked`, sayı/`p` tahrifatı `0,7592` skoruna rağmen `blocked`, şiddetli konu sapması `0,1152 blocked`).
- **Uçtan uca `qwen3.5:4b` → `MiniLM` + boşaltma:** `13,16 tok/sn`, `MiniLM` toplu koruma `29 ms`, `unload_all` ile `690,84 MB` RAM ve `2.582 MB → 0 MB` VRAM serbest bırakıldı.
- **Gerçek Tauri 2 Debug EXE başlatma (`15,26 MB`):** Pencere açılışı `1.927 ms`, boşta Rust Private RAM `4,43 MB`, açılışta başlatılan Python süreci `0`.

### 3.8 Aşama 9 Kaynakça, APA 7, Zotero, Akademik İfadeler & Yerel Benzerlik Ölçümleri (2026-12-09)
- **Ayrıntılı rapor:** [phase-09-citations-similarity.md](phase-09-citations-similarity.md)
- **Çevrim dışı `MiniLM-L12-v2` yerel benzerlik (5 aktif + 2 yerel belge paragrafı):** Soğuk tarama `12.790 ms`, sıcak tarama **`62 ms`**, zirve RAM `1.119,8 MB` → `unload_all` sonrası `431,7 MB` (`688,1 MB` geri kazanıldı).
- **Hibrit tespit doğrulaması:** Birebir yineleme `MiniLM 1,0000 / 4-Gram 1,0000`, tırnak içi İngilizce alıntı `MiniLM 0,9176` (`direct_quote_overlap`), atıfsız Türkçe yeniden ifade `4-Gram 0,0000` iken `MiniLM 0,8359` (`uncited_high_similarity`), alakasız kontrol paragrafı `0` yanlış pozitif.
- **Gerçek Tauri 2 Debug EXE başlatma (`15,44 MB`, SQLite `v4`):** Pencere açılışı `2.063 ms`, boşta Rust Private RAM `4,32 MB`, `NEW_PYTHON_SPAWNED=0`, canlı SQLite `v3 → v4` (`references_library`) göçü doğrulandı.
- **Vite üretim paketi (`dist/`, sıfır yeni paket):** Ana giriş paketi `1.187,89 kB` JS (`366,17 kB` gzip) • `36,31 kB` CSS (`7,85 kB` gzip) • `11,86 sn` derleme.

### 3.9 Aşama 10 Optimizasyon, ONNX Kıyaslaması, Release RAM ve Güvenlik Ölçümleri (2026-12-09)
- **Ayrıntılı raporlar:** [phase-10-onnx-vs-pytorch.md](phase-10-onnx-vs-pytorch.md) • [phase-10-security-audit.md](phase-10-security-audit.md)
- **PyTorch FP32 vs ONNX Runtime FP32/INT8:**
  - `MiniLM-L12-v2` ONNX FP32 (`onnx/model.onnx`): **`0,000000` azami kosinüs farkı**, `1,23×` sıcak hızlanma (`54,66 ms`), **`torch` yüklemeden `2.008 ms` soğuk başlangıç** (**`6,37×` hızlı**) ve **`769,47 MB` RAM** (`-350,3 MB`) → `MiniLmAdapter` varsayılanı olarak benimsendi.
  - `MiniLM QUINT8` (`0,0353` kosinüs sapması) ve `BERTurk INT8` (`0,3051` logit sapması) bilimsel doğruluk ilkesi gereği reddedildi; `BERTurk`/`XLM-R` PyTorch FP32 korundu.
- **Artımlı SHA-256 segment önbelleği:** 3 paragrafta 1 düzenleme `466,94 ms → 241,04 ms` (`1,94×`); değişmemiş belge `4,68 ms` (`99,8×`).
- **Tauri 2 `--release` EXE (`11,71 MB`):** İlk pencere açılışı **`994 ms`**, sıcak açılış **`191 ms`**, birleşik boşta Private RAM **`164,87–167,10 MB`** (`Rust 4,34 MB` + `WebView2 160,53 MB` — `< 220 MB` hedefi aşıldı!), `0` Python süreci.
- **Vite kod bölme (`4,49 sn`, `0` uyarı) & 51.454 kelimelik tez testi:** Ana giriş `234,11 kB` (`67,66 kB` gzip, `-%80,3`), 51.454 kelimelik belge içe aktarma `390 ms`, ortalama tuş gecikmesi **`14,9 ms`** (`< 16 ms` / 60 FPS).

---

## 4. Gelecek Benchmark Dosya Şeması

- [phase-04-runtime-baseline.md](phase-04-runtime-baseline.md) — ✅ Aşama 4 Python worker soğuk/sıcak açılış, RAM, VRAM, canlı iptal ve boşaltma ölçümleri kaydedildi.
- [phase-05-detector-calibration.md](phase-05-detector-calibration.md) — ✅ Aşama 5 `BERTurk (norm_v2 compat)` + `XLM-R` duyarlılık, dil yönlendirme, uzunluk kapısı ve uyuşmazlık ölçümleri kaydedildi.
- [phase-07-writing-assistant.md](phase-07-writing-assistant.md) — ✅ Aşama 7 gerçek yerel `qwen3.5:4b` akademik inceleme, bağlamsal kelime önerici, VRAM boşaltma ve masaüstü açılış ölçümleri kaydedildi.
- [phase-08-integrity-guard.md](phase-08-integrity-guard.md) — ✅ Aşama 8 gerçek çevrim dışı `MiniLM-L12-v2` + deterministik Scientific Integrity Guard (korelasyon→nedensellik & sayısal tuzak kanıtları dahil) ölçümleri kaydedildi.
- [phase-09-citations-similarity.md](phase-09-citations-similarity.md) — ✅ Aşama 9 gerçek çevrim dışı `MiniLM-L12-v2` yerel benzerlik (Türkçe yeniden ifade + tırnak içi alıntı + kontrol), SQLite `v4` ve Tauri açılış ölçümleri kaydedildi.
- [phase-10-onnx-vs-pytorch.md](phase-10-onnx-vs-pytorch.md) & [phase-10-security-audit.md](phase-10-security-audit.md) — ✅ Aşama 10 PyTorch FP32 vs ONNX FP32/INT8 gerçek donanım kıyaslaması, Release Tauri RAM/açılış (`164,87 MB` / `191 ms`), 51k-kelime tez akıcılığı ve 10 sınıflı güvenlik denetimi kaydedildi.
- `docs/benchmarks/phase-11-scientific-validation.md` — ≥200 örneklik pilot veri seti 16 metrik raporu (belge bazlı ayrım, ESL & Türkçe FPR analizi, izinli ücretsiz rakip kıyası).
