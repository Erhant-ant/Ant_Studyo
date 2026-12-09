# Değişiklik Günlüğü (`CHANGELOG.md`)

Bu proje [Keep a Changelog](https://keepachangelog.com/tr/1.1.0/) biçimini ve [Semantic Versioning](https://semver.org/) ilkelerini izler.

## [Unreleased] — Aşama 10 (2026-12-09)

### Eklendi
- **ONNX Runtime FP32 `MiniLM-L12-v2` Motoru (`python-worker/adapters/minilm_adapter.py`, `docs/benchmarks/phase-10-onnx-vs-pytorch.md`):**
  - Gerçek donanım PyTorch FP32 vs ONNX FP32/INT8 kıyaslaması sonucunda yerel önbellekte hazır bulunan FP32 `onnx/model.onnx` + `tokenizer.json` yolu varsayılan yapıldı (`0,000000` azami kosinüs farkı, `torch` yüklemeden `2.008 ms` soğuk başlangıç — `6,37×` hızlı, `-350 MB` RAM; dosya yoksa otomatik PyTorch yedeği).
  - Doğruluk sapması gösteren INT8 varyantları (`MiniLM QUINT8` `0,0353` kosinüs sapması, `BERTurk INT8` `0,3051` logit sapması) bilimsel doğruluk politikası gereği otomatik olarak reddedildi.
- **Artımlı SHA-256 Segment Önbelleği (`python-worker/pipeline/segment_cache.py`, `detector.py`, `memory_manager.py`):**
  - Ham metin saklamayan sınırlı LRU (512 girdi) SHA-256 önbelleği ile düzenlenmiş belgede `1,94×`, değişmemiş belgede `99,8×` hızlanma; `unload_all()` sırasında anında bellek temizliği.
- **Ön Yüz Kod Bölme, Uyarlamalı Debounce ve Gizlilik-Güvenli Hata Sınırı (`vite.config.ts`, `useDebouncedValue.ts`, `RightInspectorPanel.tsx`, `ErrorBoundary.tsx`):**
  - `manualChunks` + `React.lazy` ile ana giriş JS paketi `1.187,89 kB` → `234,11 kB` (`-%80,3`, `0` boyut veya döngüsel uyarı) seviyesine indirildi (`KI-13` çözüldü).
  - `>= 4.000` karakterlik uzun tezlerde `300 ms` uyarlamalı debounce ile 51.454 kelimelik belgede `14,9 ms` ortalama tuş gecikmesi (60 FPS) doğrulandı.
  - Ham kullanıcı metnini ekrana/günlüklere sızdırmayan `WorkspaceErrorBoundary` eklendi.
- **10 Sınıflı Otomatik Güvenlik Denetimi (`tests/unit/securityAndStress.test.tsx`, `python-worker/tests/test_security_audit.py`, `src-tauri/src/db/mod.rs`, `security/mod.rs`, `docs/benchmarks/phase-10-security-audit.md`):**
  - XSS, prompt injection, path/UNC traversal, SQL/FTS5 enjeksiyonu, DOCX zip-bomb/XXE, bozuk Unicode/ReDoS, Python statik AST güvenlik taraması, SSRF/DOI kilitleri, Tauri `capabilities`/CSP ve 51.500 kelimelik tez stres testleri eklendi.

### Düzeltildi
- **Güvenlik Sertleştirmesi (`src/core/documentSecurity.ts`):** `sanitizeExportFilename` içindeki `..` kalıntıları `.replace(/\.{2,}/g, " ")` ile tamamen temizlendi.
- **Release Boşta RAM Hedefi (`KI-12` Çözüldü):** Tauri 2 `--release` yerel EXE (`11,71 MB`) `164,87–167,10 MB` birleşik boşta Private RAM (`< 220 MB` hedefinin altında) ve `191 ms` sıcak açılış ile doğrulandı.

## [Unreleased] — Aşama 9 (2026-12-09)

### Eklendi
- **SQLite `v4` Yerel Kaynak Kütüphanesi & Rust IPC (`src-tauri/src/db/mod.rs`, `queue/mod.rs`, `commands/mod.rs`, `lib.rs`):**
  - Kayıpsız `v3 → v4` şema göçü ile `references_library` tablosu (DOI/citekey tekilleştirme indeksleri) ve 5 yeni Tauri IPC komutu: `list_references`, `upsert_references_batch`, `delete_reference`, `run_local_similarity` (yerel SQLite belgelerini otomatik tarar) ve `verify_doi_metadata` (`explicit_user_consent == true` ve katı DOI sözdizimi kilidiyle).
- **Çevrim Dışı Hibrit Yerel Benzerlik & Katı Opt-in DOI Doğrulayıcı (`python-worker/pipeline/similarity.py`, `doi_lookup.py`):**
  - `MiniLM-L12-v2` 384-boyutlu kosinüs benzerliği + `4-gram` Jaccard çakışması + `Kaynakça` ayıklama + doğrudan alıntı (`"..."`/`“...”`) ve metin içi atıf ayrımı (`duplicate_paragraph`, `direct_quote_overlap`, `uncited_high_similarity`, `semantic_overlap`); Turnitin/iThenticate eşdeğeri olmadığı açık kapsam bildirimiyle sunulur.
  - `doi_lookup.py`: Varsayılan olarak kapalı; açık onay olmadan `SecurityPolicyError` fırlatır; yalnız `api.crossref.org` ve `api.openalex.org` adreslerine tek DOI sorgusu atar (`follow_redirects=False`), belge metnini asla iletmez ve eşleşmeyen sorgularda sahte kaynak iddiasında bulunmaz.
- **Zotero Uyumluluğu, APA 7 Çapraz Denetleyici ve Özgün TR/EN İfade Kütüphanesi (`src/features/citations/`):**
  - Sıfır ek bağımlılıkla DoS korumalı (`<= 5 MB`, `<= 500` kayıt) `.bib` (BibTeX), `.ris` (RIS) ve `.json` (CSL-JSON) ayrıştırıcıları + APA 7 metin içi/kaynakça biçimlendiricileri (`zoteroParsers.ts`).
  - Gerçek zamanlı APA 7 metin içi ↔ kaynakça eşleştirme, eksik kaynakça (Zotero kütüphanesiyle eşleşirse 1 tıkla `Kaynakçaya Ekle`), metinde kullanılmayan kayıt, yinelenen kayıt, hatalı DOI, belge profiline (`Makale`/`Tez`/`Öneri`) göre yapısal bölüm kontrolü ve `Özet ↔ Abstract` sayı/uzunluk tutarlılığı (`apa7Checker.ts`).
  - 9 akademik retorik işlevde (`Amaç`, `Literatür`, `Hipotez`, `Yöntem`, `Bulgular`, `Tartışma`, `Sınırlılık`, `Sonuç`, `Geçişler`) 54 özgün MIT lisanslı TR/EN ifade kalıbı (`academicPhrasebank.ts`).
- **Sağ Panelde `Kaynaklar` (`Sources`) Sekmesi (`CitationsAndSimilarityPanel.tsx`, `AcademicEditor.tsx`, `App.tsx`):**
  - `APA 7 & Yapı`, `Zotero & İfade` ve `Benzerlik` alt sekmeleri, atomik geri alınabilir `insertTextAtCursor` / `appendBibliographyEntry` editör yardımcıları ve `Ctrl+K` Komut Paleti kısayolu.

### Düzeltildi
- `apa7Checker.ts` içinde kısa hatalı DOI öneklerinin (`10.12/...`) de hatalı DOI adayı olarak yakalanması için aday desen kapsamı genişletildi.
- `CitationsAndSimilarityPanel.tsx` görsel denetiminde saptanan `--signal-mixed-border` / `--signal-mixed-text` tema token eşlemesi ve benzerlik alıntı kutusundaki `line-clamp-2` alt dolgu taşması giderildi.

## [Unreleased] — Aşama 8 (2026-12-09) — MVP (`v0.1.0`) Çekirdeği Tamamlandı

### Eklendi
- **Çok Katmanlı Scientific Integrity Guard (`python-worker/pipeline/integrity_guard.py`, `src/features/integrity-guard/deterministicIntegrityGuard.ts`):**
  - **10 Deterministik Değişmez & Bilimsel Kural:** Birebir alt-dize varlığı (`substring_missing`), sayı/ondalık/yüzde kilidi, istatistik/örneklem (`n`, `N`, `p`, `r`, `R²`, `α`, `β`, `F`, `t`, `SD`, `CI`, `ICC`, `KR-20`), metin içi & anlatı atıfları/yazarlar/yıllar, DOI/URL, olumsuzluk kutbu (`negation_flipped`), korelasyon→nedensellik kayması (`causality_shift`), ters yön kilidi (`direction_reversed`), kaynak metinde olmayan yön/anlamlılık ekleme uyarısı (`direction_or_significance_added` — Aşama 7'de gözlenen gerçek Qwen3.5 `"pozitif"` eklemesini yakalar), epistemik kesinlik/hedging değişimi ve düşürülen bilimsel terim/kısaltmalar.
  - **Çevrim Dışı `MiniLM-L12-v2` Anlamsal Koruma Katmanı:** `academic_review` sonrasında tek toplu (`batch`) 384-boyutlu kosinüs benzerlik denetimi (`< 0,65` engelleme, `0,65–0,78` uyarı); `semantic_not_standalone_proof: true` ilkesiyle yüksek MiniLM benzerliği asla deterministik bir engeli (`p < 0,05 → p < 0,01` gibi) geçersiz kılamaz.
- **Rust IPC & Zorunlu Uygulama Kilidi (`src-tauri/src/queue/`, `commands/`, `src/App.tsx`, `WritingAssistantPanel.tsx`):**
  - `verify_integrity` NDJSON eylemi ve `verify_scientific_integrity` Tauri IPC komutu (`Semaphore(1)` ağır görev kuyruğu).
  - Engellenen LLM önerileri `blocked_suggestions` listesinde şeffaf biçimde raporlanır, öneri kartlarında `Uygula` butonu kilitlenir ve `App.tsx` uygulama öncesi son deterministik güvenlik kilidiyle yetkisiz metin bozulmasını önler.
- **Sağ Panelde Özel `Bütünlük` (`Integrity`) Sekmesi (`src/features/integrity-guard/IntegrityGuardPanel.tsx`):**
  - Aktif belgede korunan gerçek bilimsel öğe envanteri (Sayı/Yüzde, İstatistik/`n`, Atıf/Yazar, DOI/URL, Olumsuzluk, Korelasyon), engellenen/uyarılı öneri denetim listesi, etkileşimli **Düzenleme Önizleme Denetleyicisi** (`Bütünlüğü Doğrula`), anti-evasion bildirimi ve `Ctrl+K` Komut Paleti kısayolu.

### Düzeltildi
- Aşama 7'de gözlenen `word_synonyms` kullanım örneğindeki `**...**` Markdown vurgu artıklarının temizlenmesi `normalize_word_recommendations` içinde giderildi.

## [Unreleased] — Aşama 7 (2026-12-09)

### Eklendi
- **Deterministik TR/EN Dil, Anlatım ve Okunabilirlik Motoru (`src/features/writing-assistant/deterministicRules.ts`):**
  - Sıfır LLM maliyeti ve sıfır halüsinasyonla anlık yazım, noktalama, fazla boşluk, ardışık tekrar (Türkçe ikileme korumalı), yaygın TR/EN akademik yazım hataları, Türkçe `i→İ` / `ı→I` güvenli cümle başı büyük harf, akademik olmayan gündelik ifadeler, aşırı kesinlik (hedging), aynı paragrafta aşırı bağlaç tekrarı, tutarsız `AI`/`YZ` kısaltmaları ve `> 40` kelimelik uzun cümle denetimi.
  - DOI, URL, e-posta, ondalık sayı (`p < 0,05`, `0.42`), akademik atıf ve doğrudan alıntı koruması; gerçek Ateşman (TR) ve Flesch (EN) okunabilirlik ölçümü (`< 15` kelimede skor uydurulmaz).
- **SQLite Kişisel Sözlük ve Yok Sayılan Kurallar Kalıcılığı (`src-tauri/src/db/mod.rs`, `commands/mod.rs`, `src/lib/ipc/`):**
  - `personal_dictionary` ve `ignored_rules` tabloları için idempotent Rust CRUD ve 6 yeni Tauri IPC komutu (`list/add/remove_personal_dictionary_term`, `list/add/remove_ignored_rule`), artı `run_academic_review` ve `run_word_synonyms` komutları.
- **Kontrollü Yerel Qwen3.5 Akademik İnceleme ve Bağlamsal Kelime Önerici (`python-worker/pipeline/writing_assistant.py`, `worker.py`, `src-tauri/src/queue/mod.rs`):**
  - Tek ağır görev kuyruğu üzerinden kullanıcı tetiklemeli `academic_review` ve `word_synonyms` boru hatları (`qwen3.5:4b`, `think: false`, `temperature: 0.1`, `num_ctx: 4096`, JSON Schema, `anti-evasion` kuralı).
  - Metinde birebir bulunmayan hayalet LLM önerilerini deterministik olarak eleyen doğrulama kapısı (`rejected_phantom_count`) ve sayı/atıf/olumsuzluk/nedensellik kaymalarına yönelik ön bilimsel bütünlük uyarısı (Aşama 8'de tam Scientific Integrity Guard + MiniLM katmanıyla genişletilecektir).
- **Grammarly Tarzı Öneri Kartları ve Görsel Alt Çizgiler (`src/editor/writingDecorations.ts`, `WritingAssistantPanel.tsx`, `AcademicEditor.tsx`, `RightInspectorPanel.tsx`):**
  - Belge biçimini ve geri al yığınını değiştirmeyen ProseMirror görsel alt çizgi katmanı (kırmızı dalgalı yazım, zümrüt düz akademik stil, amber noktalı okunabilirlik, kesikli yerel LLM) ve çift yönlü editör ↔ panel senkronizasyonu.
  - Her öneri kartında `Uygula` (atomik `closeHistory` + erişilebilir `Geri Al` bandı), `Reddet`, `Yok Say`, `Sözlüğe Ekle`, ayrıca seçili 1–4 kelimelik terimler için gruplu (`Akademik`, `Daha Sade`, `Bağlamsal`) çift dilli kelime önerici ve Komut Paleti (`Ctrl+K`) aksiyonları.

### Düzeltildi
- Sekme değiştirme ve sürüm geri yükleme sırasında ProseMirror geri al yığınının (`history`) önceki belge veya `setContent` işlemiyle birleşmesi önlenerek her belge yüklemesinde temiz `EditorState` oluşturuldu ve `Uygula` adımları `closeHistory` ile atomik hâle getirildi.
- `Dil & Anlatım` panel başlığı ve `Öneri uygulandı` geri al bandı `340px` sağ panel genişliğinde taşma veya metin kırpılması olmayacak biçimde optimize edildi.

## [Unreleased] — Aşama 6 (2026-12-09)

### Eklendi
- **ProseMirror Görsel Sinyal Dekorasyonları (`src/editor/aiSignalDecorations.ts`, `AcademicEditor.tsx`, `src/styles/index.css`):**
  - Belgenin gerçek HTML/DOCX biçimlendirmesini ve geri al geçmişini değiştirmeyen saf `Decoration.inline` katmanı (`AiSignalHighlightExtension`), 4 yoğunluk kademeli yeşil (insan uyumlu, düz çizgi), 4 kademeli sarı (AI sinyali, kesikli çizgi), amber (karma, çift çizgi) ve nötr gri (belirsiz, noktalı çizgi) renk körü dostu vurgular.
  - Editörde vurgulanan paragraf/cümleye tıklandığında sağ paneldeki detay kartına, sağ panel kartına tıklandığında ise editörde ilgili pasaja otomatik kaydırma.
- **GPTZero Esintili AI Tespiti Sekmesi (`src/features/ai-detector/AiDetectorPanel.tsx`, `reportExport.ts`):**
  - Kesin olarak ayrılmış **Ölçüm A** (belge sınıflandırması, kalibrasyon durumu, `Dedektörler Arası Uyuşmazlık` uyarısı ve `BERTurk v2`/`XLM-R` bireysel ham/ölçekli çıktıları) ve **Ölçüm B** (orantılı dağılım çubuğu ve hariç tutulan `Kaynakça`/alıntı/tablo kelime payı).
  - Vurgu aç/kapa, Paragraf/Cümle görünümü (cümle bazlı düşük güvenilirlik uyarısıyla), 5 kategori filtresi (`Tümü`, `AI Sinyali`, `İnsan`, `Belirsiz`, `Uyuşmazlık`), SQLite `analysis_runs` üzerinden sürüm karşılaştırması, yerel `.md`/`.json` rapor dışa aktarımı ve Komut Paleti (`Ctrl+K`) aksiyonları.

## [Unreleased] — Aşama 5 (2026-12-09)

### Eklendi
- **AI Dedektörü Çekirdeği (`python-worker/pipeline/`):**
  - `segmentation.py`: Akademik düz yazı ayıklama (`Kaynakça`/References bölümü, doğrudan alıntılar, tablolar/kod/formüller, DOI/atıf satırları ve başlıklar `excluded` olarak ayrılır), Türkçe/İngilizce akademik kısaltma ve ondalık korumalı cümle bölme, kesin karakter ofsetleri (`start_char`/`end_char`), deterministik TR/EN dil yönlendirme ve `max_length = 256` uyumlu örtüşen pencereleme.
  - `calibration.py`: Türkçe büyük/küçük harf koruyucu `norm_v2_turkish_compat`, `esikler.json` 3-bant `XLM-R` kuralları (`<0,48` insan, `0,48–0,95` belirsiz, `>0,95` AI, `<60` kelime güvenilmezlik koruması), konservatif sıcaklık ölçekleme, çelişen modelleri asla ortalamayan uyuşmazlık → `uncertain` kuralı ve kesin olarak ayrılmış **Ölçüm A** (`document_classification`, `mixed_signal: null`) / **Ölçüm B** (`segment_distribution`).
  - `detector.py` & batch `BerturkAdapter`/`XlmrAdapter`: 16 GB RAM için sıralı model çalıştırma (`BERTurk → XLM-R`), `< 60` nitelikli kelimede sıfır model yükleyerek `insufficient_text` döndürme, cümle bazlı `lower_reliability: true` işaretlemesi ve `detect_ai` NDJSON eylemi.
- **SQLite `v3` & Rust/Frontend IPC (`src-tauri/src/db/`, `queue/`, `commands/`, `src/lib/ipc/`):**
  - `v2 → v3` kimlik koruyan SQLite göçü (`analysis_runs.model_versions_json` ve `idx_analysis_runs_doc_created` indeksi), `save_analysis_run` / `list_analysis_runs`, `run_ai_detection` Tauri IPC komutu ve çalışma zamanında `mixed_signal: null` zorunluluğunu denetleyen Zod şemaları.
- **Bilimsel Ölçüm ve Testler:** `test_detector_unit.py`, `test_detector_real.py` ve `docs/benchmarks/phase-05-detector-calibration.md`.

## [Unreleased] — Aşama 4 (2026-12-09)

### Eklendi
- **İzole Python 3.13.16 NDJSON AI Worker (`python-worker/`):**
  - `worker.py`, `protocol.py`, `stdin_reader.py`, `memory_manager.py`: Açılışta `torch`/`transformers` yüklemeden `751 ms` içinde başlayan (`41,88 MB` boşta RAM), `economic` / `balanced` / `high_performance` performans profilleriyle LRU ve zaman aşımı tabanlı model boşaltma yapan izole alt süreç.
  - Çevrim dışı HF adaptörleri (`adapters/berturk_adapter.py`, `xlmr_adapter.py`, `minilm_adapter.py`, `hf_offline.py`): `HF_HUB_OFFLINE=1`, `local_files_only=True`, `trust_remote_code=False`, `safetensors`-yalnız yükleme ve ham kalibre edilmemiş çıktı uyarısı.
  - Localhost Ollama adaptörü (`adapters/ollama_adapter.py`): Yalnız `127.0.0.1:11434` / `localhost:11434` zorunluluğu, `qwen3.5:4b` varsayılanı (`think: false`, `temperature: 0.1`, `num_ctx: 4096`, JSON Schema, akış içi işbirlikli iptal ve `keep_alive: 0` ile `0 MB` VRAM boşaltma), `deepseek-v4-pro-9b-heretic:latest` (ve tüm `heretic`/`uncensored`) açık politika engeli.
- **Rust Alt Süreç Denetleyicisi & Tek Ağır Görev Kuyruğu (`src-tauri/src/worker/`, `src-tauri/src/queue/`):**
  - `shell=False` ve `CREATE_NO_WINDOW` ile tembel Python alt süreç başlatma, `Semaphore(1)` tabanlı tek ağır görev kuyruğu, `ai://job-event` canlı ilerleme akışı, `RunEvent::Exit` çıkış temizliği ve 7 yeni Tauri IPC komutu (`get_ai_runtime_status`, `set_ai_performance_profile`, `start_ai_worker`, `stop_ai_worker`, `run_ai_model_probe`, `cancel_ai_job`, `unload_ai_models`).
- **Dürüst Yerel AI Motoru Arayüzü (`src/app/RightInspectorPanel.tsx`, `src/App.tsx`, `src/lib/ipc/`):**
  - `Sistem` sekmesinde performans profili seçimi, masaüstünde gerçek worker başlatma/durdurma/RAM-VRAM boşaltma ve gerçek model doğrulama butonları; tarayıcı önizlemesinde sıfır sahte sonuç ilkesiyle açık masaüstü bildirimi.
- **Gerçek Model Çıkarımı & Benchmark (`python-worker/tests/`, `docs/benchmarks/phase-04-runtime-baseline.md`):**
  - `MiniLM`, `BERTurk v2`, `XLM-R` ve localhost `Ollama qwen3.5:4b` gerçek yerel inference, canlı iptal (`820 ms`) ve RAM/VRAM geri kazanımı (`1.313 MB` RAM, `2.581 MB → 0 MB` VRAM) doğrulandı.

### Düzeltildi
- Windows 11 UCRT üzerinde açık `stdin` borusunda bloklu `readline()` ile `numpy 2.5.5` C-uzantısı DLL yüklemesi arasındaki kilitlenme, `PeekNamedPipe` + `os.read` kullanan kilitsiz `stdin_reader.py` ve ana iş parçacığı yürütme modeliyle kökten çözüldü ve regresyon testi eklendi.
- Sağ inceleme panelindeki `Yerel AI Motoru` başlık ve durum rozeti `340px` genişlikte tek satıra hizalanacak şekilde sadeleştirildi.

## [Unreleased] — Aşama 3 (2026-12-09)

### Eklendi
- **Akademik Editör (`WP-3.1`–`WP-3.6`):**
  - **SQLite `v2` Göçü & Sürüm Geçmişi (`src-tauri/src/db/mod.rs`, `commands/mod.rs`):** Mevcut `v1` veritabanlarını veri kaybı olmadan `v2`'ye yükselten `content_html` sütunu, `update_document`, `save_document_version`, `list_document_versions` ve geri yükleme öncesinde otomatik `before_restore` yedeği alan işlemsel `restore_document_version` komutları.
  - **Tiptap v3 Akademik Editör (`src/editor/AcademicEditor.tsx`, `findReplace.ts`):** Yalnız MIT lisanslı `@tiptap/core`, `@tiptap/pm`, `@tiptap/react`, `@tiptap/starter-kit`, `placeholder`, `subscript`, `superscript` ile erişilebilir akademik araç çubuğu (H1–H3, kalın, italik, altı çizili, üst/alt simge, madde/numaralı liste, alıntı, geri al/yinele) ve canlı metin seçimi metrikleri.
  - **Türkçe-Duyarlı Bul & Değiştir:** `Ctrl+F` / `Ctrl+H` ile açılan, Türkçe `İ↔i` / `I↔ı` harf katlamasını doğru işleyen iki satırlı kompakt Bul ve Değiştir çubuğu.
  - **Çoklu Sekme, Otomatik Kaydetme & `Geçmiş` Sekmesi (`src/App.tsx`, `RightInspectorPanel.tsx`):** Çoklu belge sekmeleri (`Ctrl+N`, kirli `•` göstergesi), kayıtlı belgeler için 1,5 sn debounced otomatik kaydetme, `Ctrl+S` anlık sürüm kaydı ve sağ inceleme panelinde yıkıcı olmayan `Geri Yükle` destekli yerel sürüm geçmişi.
  - **Güvenli Yerel İçe/Dışa Aktarım (`src/core/documentSecurity.ts`, `documentCodec.ts`):** `.docx`, `.md` ve `.txt` yerel içe/dışa aktarımı; ayrıştırma öncesinde 25 MB arşiv, 500 girdi, 50 MB açılmış boyut, 100× sıkıştırma oranı (ZIP bombası), path traversal ve XML `<!DOCTYPE`/`<!ENTITY` (XXE) koruması; native Sanitizer API + `DOMPurify` XSS beyaz liste temizliği; Windows yasaklı aygıt adı arındırması ve başlangıç paketini %33 küçülten dinamik (`lazy`) DOCX kodek yüklemesi.

### Düzeltildi
- `DOMPurify` yapılandırmasında `KEEP_CONTENT: false` kaynaklı izinli etiket içi metin silinmesi giderilerek `KEEP_CONTENT: true` + açık `FORBID_TAGS`/`FORBID_CONTENTS` ile güvenli HTML temizliği sağlandı.
- Bul & Değiştir çubuğu iki satırlı esnek düzene alınarak `1366×768` çözünürlükte yer tutucu metin kırpılması ve kapatma butonunun alt satıra kayması giderildi.

## [Unreleased] — Aşama 2 (2026-12-09)

### Eklendi
- **Profesyonel Tasarım Sistemi (`WP-2.1`–`WP-2.5`):**
  - 3 tam tema token sistemi (`src/styles/tokens.css`): `Emerald Desk`, `Obsidian Slate` (koyu modda `5,48:1` AA `#047857` buton kontrastı) ve `Scholarly Paper`; Windows `forced-colors` desteği ve dinamik `<meta name="color-scheme">` eşitlemesi.
  - Yerel çevrim dışı font paketleri (`@fontsource` — yalnız `latin` ve `latin-ext` alt kümeleri): `Inter`, `Source Serif 4`, `JetBrains Mono` ve `Times New Roman` metrik eşdeğeri `Tinos`.
  - Erişilebilir bileşen kütüphanesi (`src/design-system/`): `Button`, `Badge` (renk körü dostu desen/ikon/etiketli AI sinyal rozetleri), Radix `Tooltip`, `Tabs`, `Dialog`, `DropdownMenu`, `EmptyState`, `LoadingState` ve `ErrorAlert`.
  - 3 panelli masaüstü çalışma alanı (`src/App.tsx`, `src/app/`): daraltılabilir sol gezinme (`Ctrl+\`), semantik `<hr>` ayırıcıyla klavye/fare yeniden boyutlandırılabilir sağ inceleme paneli (`280–520px`, `Ctrl+Shift+\`), Odak Modu (`Ctrl+Shift+F`), Türkçe-duyarlı Komut Paleti (`Ctrl+K`) ve yerel kalıcılıklı Ayarlar penceresi (`src/core/preferences.ts`).
  - 3 çözünürlük ve DPI ölçeği için Playwright E2E doğrulaması (`1366×768 %100`, `1920×1080 %125`, `2560×1440 %150`).

### Düzeltildi
- Tema geçişi sırasında `transition-colors` kaynaklı gecikmeli renk karışması kaldırılarak tüm temalar arasında anlık geçiş sağlandı.
- Sağ paneldeki sabit `"Durum / State"` etiketi `tr-TR` / `en-US` i18n kataloglarına taşındı.

## [Unreleased] — Aşama 1 (2026-12-09)

### Eklendi
- **Proje Temeli (`WP-1.1`–`WP-1.5`):**
  - Frontend iskeleti: React 19, TypeScript (katı mod), Vite 7, Tailwind CSS v4, Zod 4, Lucide React, Biome 2.6.10, Vitest 4 + Testing Library ve Microsoft Edge tabanlı Playwright E2E yapılandırması.
  - Native masaüstü çekirdeği (`src-tauri/`): Tauri 2 + Rust + Tokio + Serde + gömülü SQLite FTS5 (`rusqlite 0.32`) + `unicode-segmentation`, en az ayrıcalıklı Tauri 2 capability (`core:default`), katı CSP ve özgün zümrüt geometrik simgeler.
  - Güvenlik ve yerel metin çekirdeği: Path traversal / Windows yasaklı aygıt adı koruması (`validate_confined_path`), yalnız loopback Ollama koruması (`validate_loopback_ollama_url`), FTS5 sorgu arındırması (`sanitize_fts5_query`) ve Türkçe `I/İ/ı/i` koruyucu metin yardımcıları.
  - Dürüst Aşama 1 doğrulama kabuğu: `tr-TR` / `en-US` dil değişimi, 3 tema önizlemesi (`Emerald Desk`, `Obsidian Slate`, `Scholarly Paper`), yerel sistem/güvenlik tanılama ve yerel belge ekleme/FTS5 arama/silme akışı.
  - ADR-0001..0005 durumları kullanıcı onayıyla `Kabul Edildi` olarak güncellendi.

## [Unreleased] — Aşama 0 (2026-12-09)

### Eklendi
- **Araştırma ve Analiz (`docs/research/`):**
  - `competitor-analysis.md`: AI tespit, akademik yazım, kaynak yönetimi ve UX referans ürünlerinin kapsamlı analizi.
  - `user-feedback-analysis.md`: Reddit (`r/GradSchool`, `r/AskAcademia`, `r/PhD`, `r/academia`, `r/Grammarly`, `r/writing`, `r/LocalLLaMA`, `r/opensource`), Türkçe forumlar, Trustpilot, HN, Quora ve YÖK/üniversite politika analizi.
  - `academic-literature-review.md`: `DOI: 10.1007/s40979-026-00226-w` (Van Vlasselaer vd. 2026), `arXiv:2304.02819` (Liang vd. 2023), Weber-Wulff vd. (2023), RAID (2024), Binoculars (2024), Fast-DetectGPT (2024) ve Guo vd. (2017) bilimsel incelemesi.
  - `feature-comparison.md`, `feature-adoption-matrix.md`, `technology-evaluation.md`, `source-register.md`.
- **Tasarım Sistemi (`DESIGN_SYSTEM.md`):** WCAG 2.2 AA/AAA matematiksel kontrast doğrulamalı 3 özgün arayüz konsepti (`Emerald Desk`, `Obsidian Slate`, `Scholarly Paper`), renk körü dostu AI vurgulama grameri ve 3 panelli yerleşim planı.
- **Mimari, Güvenlik, Performans ve Test (`ARCHITECTURE.md`, `SECURITY.md`, `PERFORMANCE.md`, `TEST_PLAN.md`, `ROADMAP.md`, `docs/adr/ADR-0001..0005.md`):**
  - Tauri 2 + Rust + SQLite FTS5 + Python `stdin/stdout` NDJSON alt süreç mimarisi.
  - Java/LanguageTool, Electron, Docker, bulut servisleri ve AI atlatma/humanizer mekanizmalarının kesin reddi.
- **Kalıcı Proje Belgeleri:** `AGENTS.md`, `README.md`, `FEATURE_MATRIX.md`, `MODEL_REGISTRY.md`, `LICENSES.md`, `KNOWN_ISSUES.md`, `docs/benchmarks/README.md`, `.gitignore`.
