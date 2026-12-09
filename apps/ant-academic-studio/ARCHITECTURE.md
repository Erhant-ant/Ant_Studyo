# Sistem Mimarisi (`ARCHITECTURE.md`)

**Proje:** Ant Academic Studio (`apps/ant-academic-studio`)  
**Aşama:** Aşama 0 — Mimari Spesifikasyon  
**Tarih:** 2026-12-09  

---

## 1. Yüksek Seviye Mimari Genel Bakış

Ant Academic Studio, **%100 local-first**, üç katmanlı bir masaüstü uygulamasıdır:

1. **Sunum ve Editör Katmanı (React 19 + TypeScript + Vite + Tailwind + Radix + Tiptap/ProseMirror):** Tauri 2 WebView2 penceresinde çalışır; metin düzenleme, dekorasyon katmanı vurguları, öneri kartları ve erişilebilir UI yönetimi burada yapılır.
2. **Yerel Masaüstü Çekirdeği (Tauri 2 + Rust + Tokio + SQLite FTS5):** Dosya sistemi güvenliği, belge/sürüm/analiz/sözlük kalıcılığı, deterministik hızlı metin kuralları, tek ağır AI görev kuyruğu (job queue), iptal belirteçleri ve Python süreç yaşam döngüsü yönetimi burada yürütülür.
3. **İzole Yerel AI Çalışanı (Python 3.13.16 Subprocess + Localhost Ollama):** Rust çekirdeği tarafından `stdin/stdout` NDJSON (JSON-RPC benzeri satır-tabanlı protokol) ile başlatılan izole alt süreçtir. `BERTurk`, `XLM-R`, `MiniLM`, `Scientific Integrity Guard` anlamsal katmanı ve yalnızca `127.0.0.1:11434` üzerinden `Ollama (qwen3.5:4b)` çağrılarını yönetir.

```mermaid
flowchart LR
    UI["Frontend (React + TS + Tiptap)<br/>ProseMirror Decorations • 3 Themes • Zod"]
    IPC["Tauri 2 Typed IPC<br/>Least-Privilege Capabilities"]
    RUST["Rust Core (Tokio + Serde)<br/>Job Queue • Cancellation • Path Guard<br/>Deterministic Rules • DOCX/ZIP Guard"]
    DB[("SQLite + FTS5<br/>Documents • Versions • Cache<br/>Analysis History • Personal Dict")]
    PY["Isolated Python 3.13 Worker<br/>stdin/stdout NDJSON (shell=False)<br/>Lazy Load + Idle Unload"]
    HF["Local HF Cache (Offline)<br/>BERTurk • XLM-R • MiniLM<br/>trust_remote_code=False"]
    OLL["Local Ollama (127.0.0.1:11434)<br/>qwen3.5:4b • think:false • JSON Schema"]
    GUARD["Scientific Integrity Guard<br/>Numbers • Citations • Negation • Causality<br/>Substring Check • MiniLM Similarity"]

    UI <--> IPC <--> RUST
    RUST <--> DB
    RUST <-->|"NDJSON stdio"| PY
    PY --> HF
    PY -->|"Loopback Only"| OLL
    PY --> GUARD
    GUARD -->|"Verified Suggestions Only"| RUST
```

---

## 2. Rust ↔ Python İletişim Mimarisi (Subprocess NDJSON vs HTTP)

Varsayılan iletişim modeli **Rust tarafından yönetilen alt süreç + `stdin/stdout` üzerinden NDJSON mesajlaşmasıdır** (bkz. [ADR-0001](docs/adr/ADR-0001-desktop-architecture-tauri-rust-python-subprocess.md)):

- **Neden HTTP servisi yerine `stdio` NDJSON?**
  - Açık TCP portu, port çakışması, Windows Güvenlik Duvarı uyarısı ve yerel SSRF/CSRF saldırı yüzeyi sıfıra iner.
  - Rust ana süreci kapandığında veya kullanıcı iptal ettiğinde alt süreç güvenilir biçimde sonlandırılır (`job_id` tabanlı iptal + gerekirse süreç yeniden başlatma).
  - İlerleme olayları (`progress`, `partial_chunk`, `completed`, `cancelled`, `error`) akış (streaming) olarak doğrudan Tauri Event kanalına aktarılır.
- **Yedek Seçenek:** İleride birden fazla istemcinin (ör. harici CLI) aynı sıcak modele bağlanması gerekirse yalnızca `127.0.0.1` + rastgele yüksek port + oturum belirteci (`X-AAS-Token`) + `TrustedHostMiddleware` korumalı isteğe bağlı lokal HTTP köprüsü yeni bir ADR ile değerlendirilir.

---

## 3. Planlanan Dizin Yapısı (`apps/ant-academic-studio/`)

```text
apps/ant-academic-studio/
├── AGENTS.md / README.md / ROADMAP.md / ARCHITECTURE.md / ...
├── docs/
│   ├── adr/                      # Mimari Karar Kayıtları (ADR-0001+)
│   ├── benchmarks/               # Gerçek donanım ve model ölçümleri
│   └── research/                 # Rakip, kullanıcı, literatür, teknoloji raporları
├── src/                          # (Aşama 1+) React + TypeScript Frontend
│   ├── app/                      # Uygulama kabuğu, 3-panelli yerleşim, komut paleti
│   ├── design-system/            # CSS tokenlar, 3 tema, erişilebilir Radix bileşenler
│   ├── editor/                   # Tiptap editör, ProseMirror dekorasyon eklentileri
│   ├── features/
│   │   ├── ai-detector/          # AI analiz sekmesi, filtreler, model uyuşmazlığı UI
│   │   ├── writing-assistant/    # Öneri kartları, diff, kelime önerici
│   │   ├── integrity-guard/      # Bilimsel bütünlük doğrulama rozetleri
│   │   ├── documents/            # Sekmeler, sürüm geçmişi, DOCX/MD içe-dışa aktarım
│   │   └── citations/            # (Aşama 9) APA 7, BibTeX/RIS/CSL-JSON, ifade kütüphanesi
│   ├── i18n/                     # tr-TR & en-US tip güvenli çeviri katalogları
│   └── lib/ipc/                  # Zod doğrulamalı Tauri IPC istemcisi
├── src-tauri/                    # (Aşama 1+) Tauri 2 + Rust Çekirdeği
│   ├── src/
│   │   ├── commands/             # Tauri IPC komutları
│   │   ├── db/                   # SQLite + FTS5 şema ve göçler (migrations)
│   │   ├── queue/                # Tek ağır AI kuyruğu & iptal yöneticisi
│   │   ├── worker/               # Python subprocess NDJSON köprüsü
│   │   ├── rules/                # Deterministik TR/EN dil ve bütünlük kuralları
│   │   └── security/             # Path confinement, DOCX/ZIP zip-bomb guard
│   └── capabilities/             # En az ayrıcalıklı Tauri 2 IPC izinleri
├── python-worker/                # (Aşama 4+) İzole Yerel AI Motoru
│   ├── worker.py                 # NDJSON stdio döngüsü & sağlık/bellek izleyici
│   ├── adapters/
│   │   ├── berturk_adapter.py    # BERTurk + norm_v2 ön işleme + kalibrasyon
│   │   ├── xlmr_adapter.py       # XLM-R + esikler + min uzunluk kapısı
│   │   ├── minilm_adapter.py     # MiniLM 384-dim embedding & anlamsal benzerlik
│   │   └── ollama_adapter.py     # Localhost Ollama qwen3.5:4b JSON Schema istemcisi
│   ├── pipeline/
│   │   ├── segmentation.py       # Nitelikli düz yazı ayıklama & token-aware chunking
│   │   ├── calibration.py        # Temperature/Platt scaling, uyuşmazlık mantığı
│   │   └── integrity_guard.py    # Deterministik + MiniLM bilimsel bütünlük denetimi
│   └── tests/                    # Pytest birim + gerçek model inference testleri
└── tests/                        # (Aşama 1+) Vitest + Playwright E2E / Görsel testler
```

---

## 4. Çekirdek Veri Akışları

### 4.1 AI Tespit Hattı (Aşama 5–6)
1. **Ön Filtreleme ve Segmentasyon:** Belge Unicode-güvenli cümle ve paragraflara ayrılır. Kaynakça, doğrudan alıntı blokları (`"..."`), tablolar, kod/denklem blokları ve salt atıf satırları `Excluded` olarak işaretlenir.
2. **Minimum Uzunluk Kapısı:** Nitelikli düz yazı alt eşiklerin altındaysa (`< 60` kelime veya belge kararı için `< 150` kelime) model tahmini yapılmaz; `Insufficient Text` döndürülür.
3. **Dil Ayrımı ve Adaptör Çalıştırma:** Türkçe metinlerde `BERTurk (norm_v2)` + `XLM-R`; İngilizce metinlerde `XLM-R` bağımsız çalıştırılır (dil karışımında segment bazlı yönlendirme yapılır).
4. **Kalibrasyon & Uyuşmazlık Denetimi:** Ham logit/softmax değerleri kalibrasyon katmanından geçer. İki modelin sonucu eşik üstü çelişirse basit ortalama alınmaz; `Uncertain (Model Disagreement)` üretilir ve her modelin bireysel sonucu ayrı gösterilir.
5. **İki Ayrı Çıktı Şeması:** (A) Belge düzeyinde sınıflandırma & güven/kalibrasyon bilgisi ve (B) bölüm düzeyinde dağılım istatistikleri ayrı nesneler olarak arayüze iletilir.

### 4.2 Akademik Düzenleme ve Scientific Integrity Guard Hattı (Aşama 7–8)
1. **Aşama 1 — Deterministik Motor (< 20 ms):** Rust/TS tarafında noktalama, fazla boşluk, Türkçe `I/İ/ı/i` harf tutarlılığı, ardışık kelime tekrarı, kısaltma tutarlılığı ve yerel sözlük yazım denetimi çalışır (sıfır LLM maliyeti, sıfır halüsinasyon).
2. **Aşama 2 — İsteğe Bağlı Yerel LLM (`qwen3.5:4b`):** Kullanıcı seçili paragraf/cümle veya akademik anlatım taraması istediğinde `think: false`, `temperature: 0.1`, `num_ctx: 4096` ve katı JSON Schema ile yalnızca sınırlı düzeltme adayları üretir.
3. **Aşama 3 — Scientific Integrity Guard (Zorunlu Kapı):**
   - **Alt-dize Varlık Doğrulaması:** Önerilen `original` metni belgede birebir yoksa öneri anında reddedilir (Qwen'in hayali hata üretme sorununu keser).
   - **Değişmez Varlık Kilidi:** Sayılar, yüzdeler, örneklem (`n=...`), `p`/`r`/`R²`/`α`/`β` değerleri, yıllar, yazar adları, atıflar, DOI ve URL'ler birebir korunmamışsa öneri reddedilir veya yüksek öncelikli uyarı ile engellenir.
   - **Anlamsal ve Epistemik Koruma:** Olumsuzluk ekleri/kelimeleri, olasılık/kesinlik kipleri (*olabilir / göstermektedir / kanıtlamaktadır*) ve korelasyon-nedensellik sınırları (*ilişki bulunmaktadır* ≠ *etkilemektedir*) kural + `MiniLM` kosinüs benzerlik eşiğiyle birlikte denetlenir.

---

## 5. Yerel SQLite Veri Şeması (Aşama 1–3 Hedef Tasarımı)

- `documents` (`id`, `title`, `language`, `profile`, `content_json`, `plain_text`, `word_count`, `created_at`, `updated_at`)
- `documents_fts` (SQLite `FTS5` sanal tablosu — Türkçe unicode61 uyumlu hızlı tam metin arama)
- `document_versions` (`id`, `document_id`, `snapshot_json`, `word_count`, `trigger_reason`, `created_at`)
- `analysis_runs` (`id`, `document_id`, `version_id`, `engine`, `model_versions_json`, `calibration_state`, `result_json`, `duration_ms`, `created_at`)
- `personal_dictionary` (`id`, `term`, `language`, `discipline`, `created_at`)
- `ignored_rules` (`id`, `document_id`, `rule_code`, `span_hash`, `created_at`)
- `references` (Aşama 9 — `id`, `citekey`, `csl_json`, `doi`, `source_format`, `verified_status`)
