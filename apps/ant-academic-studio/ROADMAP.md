# Geliştirme Yol Haritası ve MVP / Gelişmiş Sürüm Kapsamı (`ROADMAP.md`)

**Proje:** Ant Academic Studio (`apps/ant-academic-studio`)  
**Aşama:** Aşama 10 Tamamlandı (Kullanıcı Onayı Bekleniyor)  
**Tarih:** 2026-12-09  

---

## 1. Kapsam Ayrımı: MVP (`v0.1.0`) vs Gelişmiş Sürüm (`v1.0.0`)

### Minimum Uygulanabilir Ürün — MVP (`v0.1.0`, Aşama 1 → Aşama 8)
Tek bir araştırmacının yayımlanmamış Türkçe veya İngilizce tez/makalesini **tamamen çevrim dışı, hızlı, güvenli ve bilimsel anlamı bozmadan** yazabilmesi, inceleyebilmesi ve AI sinyallerini şeffaf biçimde analiz edebilmesi için zorunlu çekirdek:
- Tauri 2 + React + TypeScript + SQLite FTS5 yerel masaüstü temeli (Aşama 1)
- WCAG 2.2 AA doğrulamalı 3 tema ve 3 panelli erişilebilir tasarım sistemi (Aşama 2)
- Tiptap akademik editör, sekmeler, otomatik kaydetme, sürüm geçmişi, güvenli DOCX/MD/TXT içe-dışa aktarım (Aşama 3)
- İzole Python 3.13 NDJSON worker, tek ağır görev kuyruğu, iptal, lazy load/unload, localhost Ollama `qwen3.5:4b` entegrasyonu (Aşama 4)
- `BERTurk` (`norm_v2`) + `XLM-R` AI dedektör adaptörleri, minimum metin kapısı, nitelikli düz yazı ayıklama, uyuşmazlık ve kalibrasyon altyapısı (Aşama 5)
- GPTZero düzeyinde renk körü dostu cümle/paragraf vurgulama, A/B ölçüm ayrımı, filtreler ve yerel rapor dışa aktarımı (Aşama 6)
- Deterministik TR/EN yazım/dilbilgisi + kontrollü yerel LLM akademik anlatım/kelime önerileri + etkileşimli öneri kartları (Aşama 7)
- **Scientific Integrity Guard** (atıf/sayı/istatistik/olumsuzluk/nedensellik/alt-dize + MiniLM anlamsal koruma) (Aşama 8)

### Gelişmiş Sürüm (`v1.0.0`, Aşama 9 → Aşama 12)
Akademik üretkenliği derinleştiren, bilimsel olarak doğrulanan ve son kullanıcı kurulumuna hazır tam sürüm:
- APA 7 atıf ↔ kaynakça çapraz denetimi, DOI biçim kontrolü, Zotero uyumluluğu (BibTeX/RIS/CSL-JSON), özgün yerel TR/EN akademik ifade kütüphanesi, isteğe bağlı (opt-in) Crossref/OpenAlex doğrulaması ve yerel belge benzerlik analizi (Aşama 9)
- Performans profilleri (Ekonomik/Dengeli/Yüksek), ONNX/INT8 doğruluk-hız karşılaştırması, kapsamlı güvenlik ve büyük belge stres testleri (Aşama 10)
- ≥200 örneklik bağımsız pilot veri setiyle bilimsel AI dedektör doğrulaması, ESL/Türkçe yanlış pozitif analizi ve izinli rakip kıyaslamaları (Aşama 11)
- Windows kurulum dosyası (NSIS/MSI), temiz kurulum & kaldırma testi, tam görsel/regresyon denetimi, lisans bildirimleri ve GitHub Release hazırlığı (Aşama 12)

---

## 2. İş Paketleri ve Matematiksel İlerleme Hesabı

İlerleme yüzdeleri asla rastgele verilmez; aşağıdaki **13 aşama / 65 iş paketi** üzerinden hesaplanır:

| Aşama | Başlık | İş Paketi Sayısı | Tamamlanan | Aşama İlerlemesi | Durum |
| :--- | :--- | :---: | :---: | :---: | :--- |
| **Aşama 0** | Araştırma, Rakip/Literatür Analizi, Tasarım Konseptleri ve Mimari | 6 (`WP-0.1`..`WP-0.6`) | **6** | **%100** | Tamamlandı (Onaylandı) |
| **Aşama 1** | Proje Temeli (Tauri 2, React, TS, SQLite, Test & Build) | 5 (`WP-1.1`..`WP-1.5`) | **5** | **%100** | Tamamlandı (Onaylandı) |
| **Aşama 2** | Profesyonel Tasarım Sistemi (3 Tema, Bileşenler, Görsel Test) | 5 (`WP-2.1`..`WP-2.5`) | **5** | **%100** | Tamamlandı (Onaylandı) |
| **Aşama 3** | Akademik Editör (Tiptap, Sekmeler, Sürüm, DOCX/MD) | 6 (`WP-3.1`..`WP-3.6`) | **6** | **%100** | Tamamlandı (Onaylandı) |
| **Aşama 4** | Yerel AI Motorları (Python Worker, Kuyruk, İptal, Ollama) | 5 (`WP-4.1`..`WP-4.5`) | **5** | **%100** | Tamamlandı (Onaylandı) |
| **Aşama 5** | AI Dedektörü (`BERTurk`, `XLM-R`, Segmentasyon, Kalibrasyon) | 6 (`WP-5.1`..`WP-5.6`) | **6** | **%100** | Tamamlandı (Onaylandı) |
| **Aşama 6** | GPTZero Tarzı Analiz Arayüzü (Vurgular, Filtreler, Rapor) | 5 (`WP-6.1`..`WP-6.5`) | **5** | **%100** | Tamamlandı (Onaylandı) |
| **Aşama 7** | Grammarly Tarzı Akademik Düzenleme ve Kelime Önerici | 6 (`WP-7.1`..`WP-7.6`) | **6** | **%100** | Tamamlandı (Onaylandı) |
| **Aşama 8** | Scientific Integrity Guard (Deterministik + MiniLM Koruma) | 4 (`WP-8.1`..`WP-8.4`) | **4** | **%100** | Tamamlandı (Onaylandı) |
| **Aşama 9** | Akademik Kaynak, APA 7, Zotero, Corpus & Yerel Benzerlik | 5 (`WP-9.1`..`WP-9.5`) | **5** | **%100** | Tamamlandı (Onaylandı) |
| **Aşama 10** | Optimizasyon, ONNX Kıyaslaması ve Güvenlik Denetimi | 4 (`WP-10.1`..`WP-10.4`) | **4** | **%100** | Tamamlandı (Onay bekliyor) |
| **Aşama 11** | Bilimsel AI Dedektörü Doğrulaması (Pilot Veri Seti & Metrikler) | 4 (`WP-11.1`..`WP-11.4`) | 0 | %0 | Beklemede |
| **Aşama 12** | Yayına Hazırlık (Windows Installer, Temiz Kurulum, Release) | 4 (`WP-12.1`..`WP-12.4`) | 0 | %0 | Beklemede |
| **TOPLAM** | **Genel Proje (Aşama 0–12)** | **65** | **57** | **%87,69** (`57/65`) | **Aşama 10 Tamamlandı** |

### Aşama 0 İş Paketleri (`WP-0.1` – `WP-0.6`)
- `WP-0.1` — Monorepo & yerel donanım/ortam salt okunur denetimi ✅
- `WP-0.2` — Kapsamlı rakip araştırması ve kullanıcı geri bildirim analizi ✅
- `WP-0.3` — Akademik literatür taraması ve kaynak sicili ✅
- `WP-0.4` — Özellik karşılaştırma, benimseme matrisi ve teknoloji arındırma ✅
- `WP-0.5` — Üç özgün arayüz konsepti ve WCAG kontrast doğrulamalı tasarım sistemi ✅
- `WP-0.6` — Mimari, güvenlik, performans, test planı, ADR'ler, kalıcı dokümanlar ve Git hijyen doğrulaması ✅

### Aşama 1 İş Paketleri (`WP-1.1` – `WP-1.5`)
- `WP-1.1` — MSVC Build Tools (`14.51.36231`), Windows SDK (`10.0.26100.0`) ve WebView2 (`158.0.4370.61`) derleme doğrulaması ✅
- `WP-1.2` — React 19, TypeScript, Vite 7, Tailwind CSS v4, Zod, Vitest, Playwright (Edge) ve Biome 2.6.10 kurulumu ✅
- `WP-1.3` — Tauri 2, Rust çekirdeği, gömülü SQLite + FTS5 göçleri (`v1`), path/loopback/FTS5 güvenlik korumaları ve uygulama simgeleri ✅
- `WP-1.4` — Tip güvenli Zod Tauri IPC istemcisi, `tr-TR`/`en-US` i18n, Türkçe `I/İ/ı/i` yardımcıları, erişilebilir Aşama 1 kabuğu ve birim/entegrasyon/E2E testleri ✅
- `WP-1.5` — `tsc`, Biome, Vitest (`7/7`), Rust (`8/8`), `RUSTFLAGS="-D warnings"`, Playwright E2E (`2/2`), gerçek Tauri `.exe` derlemesi ve açılış/RAM/SQLite doğrulaması ✅

### Aşama 2 İş Paketleri (`WP-2.1` – `WP-2.5`)
- `WP-2.1` — 3 tema CSS token sözleşmesi (`Emerald Desk`, `Obsidian Slate` `#047857` 5.48:1 AA düzeltmeli, `Scholarly Paper`), Windows High Contrast (`forced-colors`) ve `color-scheme` meta senkronizasyonu ✅
- `WP-2.2` — Yerel `@fontsource` tipografi paketlemesi (`Inter`, `Source Serif 4`, `JetBrains Mono` SIL OFL 1.1 + `Tinos` Apache-2.0 — yalnız `latin` & `latin-ext`, sıfır CDN) ✅
- `WP-2.3` — Erişilebilir Radix UI tasarım sistemi bileşenleri (`Button`, `Badge`, `Tooltip`, `Tabs`, `Dialog`, `DropdownMenu`, `EmptyState`, `LoadingState`, `ErrorAlert`) ✅
- `WP-2.4` — 3 panelli masaüstü çalışma alanı (daraltılabilir sol panel `Ctrl+\`, klavye/fare ile yeniden boyutlandırılabilir sağ panel `280–520px` `Ctrl+Shift+\`, odak modu `Ctrl+Shift+F`, komut paleti `Ctrl+K`, Ayarlar penceresi) ✅
- `WP-2.5` — Birim/entegrasyon (`11/11`), Rust (`8/8`), 3 çözünürlük/DPI Playwright E2E (`1366×768 %100`, `1920×1080 %125`, `2560×1440 %150` — `3/3`), ekran görüntüsü görsel kalite denetimi ve Tauri 2 masaüstü derlemesi ✅

### Aşama 3 İş Paketleri (`WP-3.1` – `WP-3.6`)
- `WP-3.1` — SQLite `v1 → v2` kimlik koruyan şema göçü (`content_html`), `update_document`, `save_document_version`, `list_document_versions` ve yıkıcı olmayan `restore_document_version` (`before_restore` yedekli) Rust/IPC çekirdeği ✅
- `WP-3.2` — Yalnız MIT lisanslı Tiptap v3 akademik editör (`StarterKit`, H1–H3, kalın, italik, altı çizili, üst/alt simge, listeler, alıntı, geri al/yinele, canlı metin seçimi) ✅
- `WP-3.3` — Çoklu belge sekmeleri (`OpenTab`, kirli durum göstergesi, `Ctrl+N`), 1,5 sn debounced otomatik kaydetme, `Ctrl+S` anlık sürüm kaydı ve sağ panelde gerçek `Geçmiş` (`History`) sekmesi ✅
- `WP-3.4` — Türkçe `I/İ/ı/i` duyarlı Bul ve Değiştir çubuğu (`Ctrl+F` / `Ctrl+H`, sonraki/önceki eşleşme, büyük/küçük harf duyarlılığı, tekli/toplu değiştirme) ✅
- `WP-3.5` — Güvenli çevrim dışı `.docx` / `.md` / `.txt` içe-dışa aktarım (ZIP bombası/path traversal/XXE DOCTYPE/ENTITY koruması, native Sanitizer API + `DOMPurify` XSS temizliği, Windows yasaklı dosya adı arındırması ve tembel yüklemeli DOCX kodek parçaları) ✅
- `WP-3.6` — Birim/güvenlik/DOCX roundtrip/entegrasyon (`16/16`), Rust (`9/9`), `RUSTFLAGS="-D warnings"`, 3 çözünürlük/DPI Playwright E2E (`3/3`), ekran görüntüsü görsel kalite denetimi ve gerçek Tauri `.exe` açılış + SQLite `v2` göç doğrulaması ✅

### Aşama 4 İş Paketleri (`WP-4.1` – `WP-4.5`)
- `WP-4.1` — İzole Python 3.13.16 NDJSON worker (`python-worker/`), Windows `PeekNamedPipe` kilitsiz stdin okuyucu (`stdin_reader.py`), 3 performans profili (`economic` / `balanced` / `high_performance`), LRU & boşta otomatik boşaltma bellek yöneticisi ✅
- `WP-4.2` — Tembel çevrim dışı HF adaptörleri (`BERTurk v2`, `XLM-R`, `MiniLM-L12-v2` — `local_files_only=True`, `trust_remote_code=False`, `safetensors`) ve yalnız `127.0.0.1:11434` Ollama adaptörü (`qwen3.5:4b` `think:false` + JSON Schema + akış iptali + `keep_alive:0` VRAM boşaltma; `deepseek-v4-pro-9b-heretic:latest` engelli) ✅
- `WP-4.3` — Rust alt süreç denetleyicisi (`src-tauri/src/worker/`), tek ağır AI görev kuyruğu (`src-tauri/src/queue/`), `ai://job-event` ilerleme akışı, `RunEvent::Exit` yetim süreç temizliği ve 7 Tauri IPC komutu ✅
- `WP-4.4` — Tip güvenli Zod AI IPC istemcisi ve sağ inceleme panelinde dürüst **Yerel AI Motoru** denetimleri (sıfır sahte çıkarım, profil seçimi, yaşam döngüsü ve gerçek yerel doğrulama) ✅
- `WP-4.5` — Gerçek yerel model inference testleri (`11/11` Pytest + Ruff), Rust (`12/12`, `-D warnings`), Vitest (`17/17`), 3 DPI Playwright E2E (`3/3`), görsel denetim, gerçek Tauri `.exe` tembel açılış testi (`0` Python süreci) ve `phase-04-runtime-baseline.md` benchmark kaydı ✅

### Aşama 5 İş Paketleri (`WP-5.1` – `WP-5.6`)
- `WP-5.1` — Yerel `BERTurk v2` (`sentinel_meta.json`, `tr_v2_norm_1`) ve `XLM-R` (`esikler.json` 3 bant) denetimi; şeffaf `norm_v2_turkish_compat` ön işleme ve duyarlılık testi (`norm_v2_upstream_verified: false` bildirimiyle) ✅
- `WP-5.2` — Akademik düz yazı ayıklama (`Kaynakça`/References, doğrudan alıntı, tablo/formül, DOI/atıf satırları, başlık hariç tutma), kısaltma-korumalı Türkçe/İngilizce cümle bölme ve kesin karakter ofsetleri (`start_char`/`end_char`) ✅
- `WP-5.3` — Deterministik TR/EN dil yönlendirme (Türkçe: `BERTurk + XLM-R` sıralı; İngilizce: yalnız `XLM-R`), token-duyarlı (`<= 256`) örtüşen pencereleme ve `< 60` nitelikli kelime `insufficient_text` kapısı ✅
- `WP-5.4` — Sıcaklık ölçeklemeli kalibrasyon katmanı, `XLM-R` `esikler.json` 3-bant uygulaması ve çelişen dedektörleri asla ortalamayan uyuşmazlık → `uncertain` birleştirme motoru ✅
- `WP-5.5` — Belge sınıflandırması (Ölçüm A, `mixed_signal: null`) ile metin bölümü dağılımının (Ölçüm B) kesin ayrımı, cümle bazlı `lower_reliability: true` etiketi ve `detect_ai` NDJSON eylemi ✅
- `WP-5.6` — SQLite `v2 → v3` göçü (`analysis_runs.model_versions_json`), Rust `run_ai_detection`/`list_analysis_runs` IPC, Zod sözleşmeleri (`mixed_signal: z.null()`), `20/20` Python (gerçek TR/EN inference dahil), `12/12` Rust, `17/17` Vitest, `3/3` E2E ve `phase-05-detector-calibration.md` kaydı ✅

### Aşama 6 İş Paketleri (`WP-6.1` – `WP-6.5`)
- `WP-6.1` — Saf görsel ProseMirror `DecorationSet` uzantısı (`AiSignalHighlightExtension`), kesin karakter ofset eşleyici (`buildPlainTextOffsetMap`) ve 4 seviyeli renk körü dostu yeşil/sarı/amber/gri vurgu grameri (metin biçimini ve geri al geçmişini değiştirmeden) ✅
- `WP-6.2` — Sağ inceleme panelinde GPTZero esintili **AI Tespiti** sekmesi (`AiDetectorPanel.tsx`): ayrık **Ölçüm A** (belge sınıflandırması, uyuşmazlık uyarısı, dedektör bazlı ham/ölçekli skorlar) ve **Ölçüm B** (orantılı bölüm dağılım çubuğu ve hariç tutulan kelime sayısı) ✅
- `WP-6.3` — Etkileşimli vurgu aç/kapa, Paragraf/Cümle seçimi (cümle düşük güvenilirlik uyarısıyla), kategori filtreleri (`Tümü`, `AI Sinyali`, `İnsan`, `Belirsiz`, `Uyuşmazlık`) ve çift yönlü editör ↔ panel odak senkronizasyonu ✅
- `WP-6.4` — Kalıcı SQLite `analysis_runs` kayıtlarıyla sürüm analizi karşılaştırması, yerel `.md`/`.json` analiz raporu dışa aktarımı (`reportExport.ts`) ve `Ctrl+K` Komut Paleti kısayolları ✅
- `WP-6.5` — Birim/entegrasyon (`21/21` Vitest), Rust (`12/12`), 3-DPI Playwright E2E (`3/3`), `Emerald Desk` & `Obsidian Slate` görsel ekran görüntüsü denetimi ve gerçek Tauri `.exe` açılış doğrulaması ✅

### Aşama 7 İş Paketleri (`WP-7.1` – `WP-7.6`)
- `WP-7.1` — Hızlı deterministik TR/EN yazım, noktalama, Türkçe `I/İ/ı/i` cümle başı, akademik ton, aşırı kesinlik, aşırı bağlaç, tanımsız/tutarsız kısaltma (`AI`/`YZ`), uzun cümle (`> 40`), Ateşman (TR) & Flesch (EN) okunabilirlik motoru (`deterministicRules.ts`) ✅
- `WP-7.2` — Mevcut SQLite `personal_dictionary` ve `ignored_rules` tabloları için idempotent Rust CRUD + 8 yeni Tauri IPC komutu + Zod istemci sözleşmeleri ✅
- `WP-7.3` — Kontrollü yerel `qwen3.5:4b` akademik inceleme (`academic_review`) ve bağlamsal çift dilli kelime önerici (`word_synonyms`) boru hattı (birebir alt-dize doğrulama kapısı, hayalet öneri reddi, ön bütünlük uyarıları ve `anti-evasion` kısıtı) ✅
- `WP-7.4` — Saf görsel ProseMirror öneri alt çizgileri (`WritingSuggestionHighlightExtension`), `Dil & Anlatım` sekmesi (`WritingAssistantPanel.tsx`), atomik `Uygula` + `Geri Al` bandı, `Reddet`/`Yok Say`/`Sözlüğe Ekle`, bağlamsal kelime önerici ve Komut Paleti (`Ctrl+K`) kısayolları ✅
- `WP-7.5` — Gerçek yerel `qwen3.5:4b` çıkarım testleri (`test_writing_real.py` + `phase-07-writing-assistant.md`), Python birim/regresyon (`16/16` + Ruff), Rust (`14/14`, `-D warnings`), Vitest (`27/27`), 3-DPI Playwright E2E (`3/3`), `Emerald Desk` & `Obsidian Slate` görsel denetimi ve gerçek Tauri `.exe` açılışı (`1.897 ms`, `4,41 MB` Rust RAM, `0` Python süreci) ✅
- `WP-7.6` — Kalıcı dokümantasyon (`ROADMAP.md`, `CHANGELOG.md`, `README.md`, `KNOWN_ISSUES.md`, `docs/benchmarks/`), monorepo hijyen doğrulaması (`verify-repo.ps1`) ve temiz Git commit ✅

### Aşama 8 İş Paketleri (`WP-8.1` – `WP-8.4`) — **MVP (`v0.1.0`) Tamamlandı**
- `WP-8.1` — Çok katmanlı Python **Scientific Integrity Guard** (`integrity_guard.py`): birebir alt-dize, sayı/yüzde, istatistik/örneklem (`n`, `p`, `r`, `R²`, `α`, `β`), atıf/yazar/yıl, DOI/URL, olumsuzluk kutbu, korelasyon→nedensellik kilidi, eklenen yön/anlamlılık uyarısı, epistemik kesinlik, düşürülen bilimsel terimler ve tek-toplu çevrim dışı `MiniLM-L12-v2` anlamsal benzerlik katmanı (`semantic_not_standalone_proof: true`) ✅
- `WP-8.2` — `academic_review` boru hattına zorunlu `MiniLM` + değişmez kapısı entegrasyonu (`blocked_suggestions`, `blocked_integrity_count`), bağımsız `verify_integrity` NDJSON eylemi, Rust `verify_scientific_integrity` IPC komutu ve Zod sözleşmeleri ✅
- `WP-8.3` — İstemci deterministik ayna koruyucu (`deterministicIntegrityGuard.ts`), uygulama öncesi kilit (`Uygula` devre dışı + pre-apply lock), sağ inceleme panelinde özel **`Bütünlük`** sekmesi (`IntegrityGuardPanel.tsx`: canlı belge korunan öğe envanteri, engellenen/uyarılı öneri denetimi ve etkileşimli `Düzenleme Önizleme Denetleyicisi`) ve Komut Paleti kısayolu ✅
- `WP-8.4` — Python birim (`22/22`) + gerçek çevrim dışı `MiniLM` ve `Qwen3.5 → MiniLM` testleri (`24/24` + `phase-08-integrity-guard.md`), Rust (`14/14`, `-D warnings`), Vitest (`31/31`), 3-DPI Playwright E2E (`3/3`), `Emerald Desk` & `Obsidian Slate` görsel denetimi, gerçek Tauri `.exe` açılışı (`1.927 ms`, `4,43 MB` Rust RAM) ve `verify-repo.ps1` `[OK]` ✅

### Aşama 9 İş Paketleri (`WP-9.1` – `WP-9.5`)
- `WP-9.1` — SQLite `v3 → v4` göçü (`references_library` + DOI/citekey indeksleri), idempotent kaynak kütüphanesi CRUD (`list_references`, `upsert_references_batch`, `delete_reference`) ve `run_local_similarity` / `verify_doi_metadata` (zorunlu `explicit_user_consent` kilidiyle) Rust IPC komutları ✅
- `WP-9.2` — Çevrim dışı hibrit `MiniLM-L12-v2` + `4-gram` yerel belge benzerlik motoru (`similarity.py`: belge içi yineleme, yerel SQLite kütüphanesi, doğrudan alıntı/atıf ayrımı, Turnitin dışı kapsam uyarısı) ve katı opt-in Crossref/OpenAlex tek-DOI doğrulayıcı (`doi_lookup.py`: yalnız izinli hostlar, `follow_redirects=False`, sahte kaynak iddiası yasağı) ✅
- `WP-9.3` — Sıfır yeni bağımlılıkla DoS korumalı (`<= 5 MB`, `<= 500` kayıt) Zotero BibTeX (`.bib`), RIS (`.ris`), CSL-JSON (`.json`) ayrıştırıcıları, APA 7 atıf ↔ kaynakça çapraz denetleyicisi, DOI sözdizimi/yapısal bölüm/`Özet ↔ Abstract` tutarlılık denetimi ve 9 retorik kategoride 54 özgün MIT lisanslı TR/EN yerel akademik ifade kütüphanesi ✅
- `WP-9.4` — Zod şemaları/istemci katmanı, Tiptap atomik `insertTextAtCursor` / `appendBibliographyEntry` yardımcıları, sağ panelde **`Kaynaklar`** (`Sources`) sekmesi (`APA 7 & Yapı`, `Zotero & İfade`, `Benzerlik`), 1 tıkla `Kaynakçaya Ekle`, opt-in DOI onay kutusu ve Komut Paleti (`Ctrl+K`) kısayolu ✅
- `WP-9.5` — Tam Python regresyonu (`39/39`, gerçek çevrim dışı `MiniLM-L12-v2` yerel benzerlik dahil + Ruff), Rust (`15/15`, `-D warnings`), Vitest (`37/37`), 3-DPI Playwright E2E (`3/3`), `Emerald Desk` & `Obsidian Slate` görsel denetimi, gerçek Tauri `.exe` açılışı (`2.063 ms`, `4,32 MB` Rust RAM, SQLite `v4` doğrulandı), `phase-09-citations-similarity.md` ve `verify-repo.ps1` `[OK]` ✅

### Aşama 10 İş Paketleri (`WP-10.1` – `WP-10.4`)
- `WP-10.1` — Vite `manualChunks` + `React.lazy` sekme bölme (`1.187,89 kB → 234,11 kB` giriş, `0` boyut/döngüsel uyarı — `KI-13` çözüldü), büyük belgeler için uyarlamalı `300 ms` debounce (`useAdaptiveDebouncedText`), 51.454 kelimelik tez stres testi (`390 ms` içe aktarma, `14,9 ms` ortalama tuş gecikmesi) ve gizlilik-güvenli `WorkspaceErrorBoundary` ✅
- `WP-10.2` — Gerçek donanım PyTorch FP32 vs ONNX Runtime FP32/INT8 kıyaslaması (`phase-10-onnx-vs-pytorch.md`), sıfır sapmalı (`0,000000`) ONNX FP32 `MiniLmAdapter` yükseltmesi (`6,37×` hızlı soğuk başlangıç, `-350 MB` RAM — `KI-14` iyileştirildi), sapmalı INT8 varyantlarının reddi ve gizlilik temizlemeli artımlı SHA-256 `SegmentScoreCache` (`1,94×` / `99,8×` hızlanma) ✅
- `WP-10.3` — 10 tehdit sınıfında tam otomatik güvenlik denetimi (`securityAndStress.test.tsx`, `test_security_audit.py` statik AST + prompt injection + SSRF, Rust SQLi & UNC/sürücü yol testleri), `sanitizeExportFilename` `..` traversal sertleştirmesi ve `phase-10-security-audit.md` ✅
- `WP-10.4` — Tauri 2 `--release` yerel EXE ölçümü (`11,71 MB`, ilk açılış `994 ms`, sıcak `191 ms`, birleşik boşta Private RAM `164,87 MB < 220 MB` — `KI-12` çözüldü, `0` Python süreci), `43/43` Vitest, `16/16` Rust (`-D warnings`), `31/31` Python birim/güvenlik + gerçek ONNX/model testleri, `3/3` Playwright 3-DPI E2E, görsel denetim ve `verify-repo.ps1` `[OK]` ✅
