# Teknoloji ve Bağımlılık Değerlendirmesi (`docs/research/technology-evaluation.md`)

**Proje:** Ant Academic Studio (`apps/ant-academic-studio`)  
**Aşama:** Aşama 0 — Araştırma ve Mimari Kararlar  
**Tarih:** 2026-12-09  

Her teknoloji adayı, Bölüm 4'te tanımlanan **8 zorunlu soru** üzerinden değerlendirilmiştir: *(1) Gerçekten gerekli mi? (2) Mevcut araçla aynı iş yapılabilir mi? (3) Uygulamayı yavaşlatır mı? (4) Bakım durumu nasıl? (5) Güvenlik riski var mı? (6) Lisansı uygun mu? (7) Türkçe desteği yeterli mi? (8) Daha hafif alternatif var mı?*

---

## 1. Yerel Ortam Denetim Bulguları (2026-12-09 — Salt Okunur)

| Bileşen | Tespit Edilen Durum | Aşama 1 Etkisi |
| :--- | :--- | :--- |
| **OS & Donanım** | Windows 11 Pro (`10.0.26200`), Intel Core i5-12450H (8C/12T), 15,75 GB RAM, NVIDIA RTX 3050 Laptop (4096 MiB VRAM) | Referans donanım doğrulandı. |
| **Node.js / npm / pnpm** | `node v26.12.1`, `npm 11.20.0` kurulu. **`pnpm` ve `corepack` kurulu değil.** | **Kullanıcı Kararı Gerekli (Aşama 1):** `apps/ant-pdf-studio` gibi doğrudan mevcut `npm` ile ilerlemek (sıfır global değişiklik) ya da kullanıcı onayıyla `pnpm` kurmak. |
| **Rust / Cargo / WebView2** | `rustc 1.99.1`, `cargo 1.99.1` (`x86_64-pc-windows-msvc`), WebView2 `158.0.4370.61` kurulu. `cl.exe` varsayılan PATH'te görülmedi. | Aşama 1'de Tauri Rust derlemesi öncesi Visual Studio C++ Build Tools / MSVC linker konumu doğrulanacak. |
| **uv & Python AI Ortamı** | `uv 0.13.1`; `%LOCALAPPDATA%\AntAcademicAI\.venv` içinde `Python 3.13.16` + `torch 2.15.0+cpu`, `transformers 5.27.0`, `sentence-transformers 6.3.0`, `onnxruntime 1.32.0`, `numpy 2.5.5`, `scipy 1.18.1`, `scikit-learn 1.9.1`, `fastapi 0.166.0`, `uvicorn 0.56.0`, `httpx 0.29.0`, `psutil 7.2.2`, `safetensors 0.8.0`, `pydantic 2.14.4`. **`pytest` ve `ruff` bu ortamda kurulu değil.** | AI ortamına dokunmadan kalmak veya kullanıcı onayıyla yalnız test araçları için ayrı geliştirme ortamı / `uv run` kullanmak. Sistemdeki `Python 3.15.0` kesinlikle değiştirilmeyecek. |
| **Ollama** | `ollama 0.40.17` — `qwen3.5:4b` (3,3 GB, Apache-2.0), `deepseek-v4-pro-9b-heretic:latest` (5,6 GB), `qwen2.5-coder:7b` (4,7 GB). | Varsayılan yerel LLM yalnız `qwen3.5:4b`. |
| **Java Runtime** | **Kurulu değil** (`java` bulunamadı). | Java bağımlı araçlar (`LanguageTool`, Java `Zemberek`) için doğrudan ek maliyet ve kurulum engeli kanıtlandı. |

---

## 2. Çekirdek Teknoloji Yığını (Sadeleştirilmiş ve Arındırılmış)

### 2.1 Frontend (React + TypeScript + Vite)

| Teknoloji | Karar | Lisans | Değerlendirme Özeti (8 Soru) |
| :--- | :---: | :---: | :--- |
| **TypeScript + React 19 + Vite** | **ADOPT** | MIT | Monorepo (`ant-pdf-studio`) ile aynı modern çekirdek; hızlı derleme, güçlü tip güvenliği. |
| **Tailwind CSS v4** | **ADOPT** | MIT | CSS token sistemiyle 3 tema (Light/Dark/Paper) düşük maliyetle yönetilir; sıfır runtime CSS-in-JS yükü. |
| **Radix UI + shadcn/ui (seçici kopya)** | **ADOPT** | MIT | Klavye navigasyonu, ARIA rolleri, odak yönetimi, dialog/tooltip/sekmeler için erişilebilirlik garantisi. Yalnız kullanılan bileşenler alınır. |
| **Lucide React** | **ADOPT** | ISC | Tutarlı, hafif, tree-shake edilebilir tek ikon dili. |
| **Tiptap Core + MIT Eklentileri (`@tiptap/pm` / ProseMirror)** | **ADOPT** | MIT | Akademik editör ve ProseMirror Decoration API ile **metni değiştirmeden** yeşil/sarı AI vurguları ve öneri alt çizgileri çizmek için zorunlu. **Tiptap Pro eklentileri KESİNLİKLE eklenmez.** |
| **Zod** | **ADOPT** | MIT | Tauri IPC ve Python AI çıktılarının çalışma zamanı şema doğrulaması için kritik. |
| **Zustand** | **ADAPT (Yalnız Aşama 3+)** | MIT | İlk iskelette eklenmez; yalnızca çok sekmeli belge + sağ panel + analiz durumu senkronizasyonu React Context ile karmaşıklaştığında tek hafif store olarak eklenir. |
| **Recharts** | **DEFER (Aşama 6/11)** | MIT | **MVP Aşama 1–5'te EKLENMEZ.** Belge dağılım çubuğu ve basit oran göstergeleri saf erişilebilir SVG/HTML ile sıfır ek paket ağırlığında yapılır. Yalnızca Aşama 11 kıyaslama/kalibrasyon grafikleri gerekirse değerlendirilir. |
| **Motion (Framer Motion)** | **REJECT (MVP için)** | MIT | Arayüzde kontrollü mikro animasyonlar saf CSS transitions (`prefers-reduced-motion` uyumlu) ile 0 KB JS maliyetiyle yapılır; ağır animasyon kütüphanesi gereksizdir. |
| **Biome** | **ADOPT (Tercih)** | MIT / Apache-2.0 | ESLint + Prettier ikilisinin yerine tek hızlı Rust tabanlı linter + formatter; daha az bağımlılık ve daha hızlı CI. |
| **Vitest + Playwright** | **ADOPT** | MIT / Apache-2.0 | Birim, bileşen, E2E ve görsel regresyon testleri için standart. |

### 2.2 Native Masaüstü Çekirdeği (Tauri 2 + Rust)

| Teknoloji | Karar | Lisans | Değerlendirme Özeti |
| :--- | :---: | :---: | :--- |
| **Tauri 2 + Rust + Tokio + Serde** | **ADOPT** | Apache-2.0 / MIT | Electron'a göre çok düşük RAM/disk izi; Windows WebView2 zaten kurulu; katı IPC izin modeli. |
| **SQLite + FTS5 (`rusqlite` bundled)** | **ADOPT** | MIT / Public Domain | Yerel belgeler, otomatik sürüm geçmişi, analiz geçmişi, önbellek, kişisel sözlük ve tam metin arama (FTS5) tek dosyada çözülür. |
| **`unicode-segmentation`** | **ADOPT** | MIT / Apache-2.0 | Türkçe karakterler (`İ/ı/ş/ğ/ü/ö/ç`), grafem kümeleri ve kelime/cümle sınırlarında Unicode doğruluğu sağlar. |
| **Rayon** | **DEFER (Aşama 9–10)** | MIT / Apache-2.0 | Yalnızca yüzlerce yerel belge arasında paralel benzerlik taraması darboğaza girdiğinde eklenir. |
| **Clippy + `cargo test`** | **ADOPT** | Rust Toolchain | Sıfır ek maliyetle bellek ve kod kalitesi güvencesi. |

### 2.3 Yerel AI ve NLP Katmanı (Python 3.13.16 + Ollama)

| Teknoloji | Karar | Lisans | Değerlendirme Özeti |
| :--- | :---: | :---: | :--- |
| **Mevcut Python 3.13.16 AI Ortamı (`torch`, `transformers`, `sentence-transformers`, `onnxruntime`, `numpy`, `scipy`, `scikit-learn`, `pydantic`, `httpx`, `psutil`, `safetensors`)** | **ADOPT** | Permissive (BSD/Apache/MIT) | Zaten kurulu, çevrim dışı test edilmiş ve kilitli. Yeni paket yüklemeden doğrudan kullanılır. |
| **Rust ↔ Python `stdin/stdout` NDJSON Subprocess Protokolü** | **ADOPT** | Yerleşik | Port çatışması, yerel firewall uyarısı ve açık HTTP yüzeyi olmadan güvenli süreç izolasyonu + temiz iptal/sonlandırma sağlar. (`FastAPI/Uvicorn` yalnızca çok istemcili ihtiyaç doğarsa yedek seçenek olarak tutulur; ADR-0001). |
| **Ollama (`127.0.0.1:11434`, `qwen3.5:4b`)** | **ADOPT** | MIT / Apache-2.0 | Mevcut yerel GPU/CPU'da çalışır; `think:false`, `temperature:0.1`, JSON Schema ve `Scientific Integrity Guard` ile sınırlandırılır. |

---

## 3. İhtiyaca Bağlı Araştırılan Teknolojilerin Arındırma Kararları

| Aday Teknoloji | Gerekli mi? | Alternatif Var mı? | Hız / RAM Etkisi | Bakım & Güvenlik | Lisans | Türkçe Desteği | Karar |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **LanguageTool (Yerel)** | Hayır (MVP) | Evet (Yerel kurallar + Hunspell + LLM) | **Çok Ağır** (Java 17 JRE + 500 MB–1.5 GB RAM) | İyi (ancak Java yüzeyi) | LGPL-2.1 | **Zayıf** (DemoTagger seviyesi) | **REJECT (REDDET)** — Mevcut PC'de Java yok; Türkçe için değmez. |
| **Zemberek NLP (Java)** | Hayır (Java hali) | Evet (Kural + Hunspell + gelecekte saf Python/Rust FST) | Ağır (JVM + JPype karmaşıklığı) | Bakımı yavaşlamış | Apache-2.0 | **Çok İyi** (Morfoloji) | **REJECT (Java/JVM)**; saf Python/Rust hafif morfoloji alternatifi Aşama 7'de **RESEARCH**. |
| **Hunspell (`tr_TR` + `en_US`)** | Evet (Aşama 7) | Kısmen | Çok hafif (<30 MB RAM, <5 ms) | Olgun, stabil | MPL/GPL/LGPL (üçlü lisans — MPL/LGPL seçilebilir) | Orta (sondan eklemeli sınırlı ama sözlük hızlı) | **ADAPT (Aşama 7)** — Hızlı çevrim dışı yazım denetimi + kişisel/akademik terim sözlüğüyle birlikte. |
| **Stanza (Stanford NLP)** | Hayır | Evet | **Ağır** (Ek PyTorch graf modelleri + yüksek RAM) | İyi | Apache-2.0 | Yüksek | **REJECT (MVP)** — 16 GB RAM bütçesinde BERTurk + XLM-R + MiniLM + Ollama yanında gereksiz ağırlık. |
| **spaCy (`tr_core_web_*`)** | Hayır (MVP) | Evet (Kural + MiniLM + Qwen) | Orta-Yüksek (`trf` ağır) | İyi | MIT | Orta-İyi | **DEFER / RESEARCH (Aşama 7+)** — Ancak deterministik Türkçe cümle/dilbilgisi kuralları yetersiz kalırsa değerlendirilir. |
| **Harper (`harper-rs`)** | Araştırılacak (EN) | Kısmen (EN için) | **Çok Hafif** (<10 ms, Rust native, 0 MB JVM) | Aktif (Automattic) | Apache-2.0 | **Yok (Yalnız İngilizce)** | **RESEARCH (Aşama 7)** — İngilizce deterministik dilbilgisi için LanguageTool'a karşı ultra hafif Rust alternatifi! |
| **RapidFuzz** | Evet (Aşama 7–9) | Kısmen | Çok hızlı (C++ çekirdek) | Aktif | MIT | Dil-bağımsız | **ADOPT (Aşama 7–9)** — Atıf eşleştirme, yazım önerisi sıralama, yerel benzerlik ve Qwen alt-dize doğrulaması için ideal. |
| **SimHash / MinHash** | Evet (Aşama 9) | Saf Python/Rust (~100 satır) | Çok hafif | Basit algoritma | Sıfır ek lisans | Dil-bağımsız | **ADOPT (Aşama 9 — Harici ağır kütüphanesiz Rust/Python uygulama)** — Yerel kütüphane benzerlik ön elemesi. |
| **Tantivy** | Hayır (MVP) | **Evet: SQLite FTS5** | Ek indeks & binary boyutu | Aktif | MIT | Özel tokenizer gerekir | **REJECT (MVP) / DEFER** — SQLite FTS5 10.000+ yerel belgeye kadar fazlasıyla yeterli ve zaten çekirdekte var. |
| **Rust `ort` (ONNX Runtime)** | Hayır (MVP) | **Evet: Python `onnxruntime 1.32.0`** | Rust derleme & binary boyutu artışı | Aktif | MIT / Apache-2.0 | N/A | **DEFER / RESEARCH (Aşama 10)** — Önce Python'daki mevcut `onnxruntime` ile doğruluk/hız kıyaslanır; yalnızca Python sürecini tamamen kaldırmak mantıklıysa Rust `ort`'a geçilir. |
| **Hugging Face Optimum** | Yalnız dönüştürme aracı (dev-time) | `torch.onnx.export` | Runtime'a eklenmez | Aktif | Apache-2.0 | N/A | **RESEARCH (Aşama 10, yalnız geliştirme zamanı)** — Uygulama runtime bağımlılığı yapılmaz. |
| **DOCX İçe/Dışa Aktarma (`mammoth` + `docx` veya Rust/Python)** | Evet (Aşama 3) | `ant-pdf-studio` zaten `docx` + `mammoth` + `jszip` kullanıyor | Hafif | Aktif | MIT / BSD-2 | Tam Unicode | **ADOPT (Aşama 3)** — Zip-bomb ve XML güvenlik kapısıyla sarmalanmış yerel DOCX desteği. |
| **CSL + Citeproc (`citation-js` / saf APA 7 motoru)** | Evet (Aşama 9) | APA 7 için saf deterministik ayrıştırıcı | Hafif | Olgun (`citeproc-js` CPAL-1.0/AGPL dikkat!) | `citation-js` MIT; CSL stiller CC BY-SA 3.0 | Tam Unicode | **ADAPT (Aşama 9)** — APA 7 çapraz kontrol için saf TS/Rust ayrıştırıcı; çoklu stil biçimlendirmede lisans uyumlu (`citation-js` MIT veya izole CSL) yol izlenir. |
| **Crossref / OpenAlex / OpenCitations / Unpaywall** | İsteğe Bağlı (Aşama 9) | Yok (gerçek DOI doğrulama için) | Sıfır yerel RAM | Kurumsal açık altyapı | OpenAlex/OpenCitations CC0; Crossref açık metadata | Çok dilli | **ADAPT (Aşama 9 — Varsayılan KAPALI, Opt-in)** — Sadece tekil DOI/başlık sorgusu, asla belge metni gönderilmez. |

---

## 4. Kesin Olarak Reddedilen Başlangıç Teknolojileri

Bölüm 4 kuralı ve mimari sadeleştirme gereği aşağıdakiler **kesinlikle eklenmeyecektir**:
- **Next.js, Electron, Docker, Redis, Kubernetes, Firebase, Supabase**
- **Ücretli AI API servisleri** (OpenAI, Anthropic, Gemini API, Turnitin API, Grammarly API)
- **Java / JVM çalışma zamanı** (LanguageTool, Java Zemberek)
- **Tiptap Pro ücretli eklentileri**
- **Tescilli font dosyaları** (Times New Roman `.ttf` paketlenmez; bkz. `LICENSES.md`)

---

## 5. Açık Kaynak Akademik Corpus & İfade Kütüphanesi Değerlendirmesi (Aşama 9)

| Kaynak | Lisans / Yeniden Kullanım Durumu | Karar |
| :--- | :--- | :--- |
| **DergiPark (TÜBİTAK ULAKBİM)** | Dergi bazlı Creative Commons lisansları (`CC BY`, `CC BY-NC`, `CC BY-NC-ND` karışık). OAI-PMH metadata erişimi vardır; tüm makaleler otomatik olarak yeniden dağıtılabilir değildir. | **ADAPT (Kısıtlı):** Yalnızca açıkça `CC BY` / `CC0` işaretli küçük, doğrulanmış örneklerle sınırlı araştırma; toplu kazıma **YASAK**. |
| **OpenAlex & DOAJ** | OpenAlex metadata `CC0`; DOAJ açık erişim dergi dizini. | **ADOPT (Aşama 9):** Kaynak doğrulama ve açık lisans tespiti için güvenli temel. |
| **PubMed Central (PMC) Open Access Subset** | Yalnızca ticari kullanıma izin veren (`CC BY` / `CC0`) alt kümesi ile `NC/ND` alt kümesi kesin ayrılır. | **ADAPT (Aşama 9/11):** İngilizce akademik test veri seti için yalnızca `CC BY` / `CC0` lisanslı açık alt kümeden küçük, belgeli örneklem. |
| **Manchester Academic Phrasebank** | Telifli eğitim kaynağı; metinleri kopyalanıp dağıtılamaz. | **REJECT (Doğrudan kopyalama)** — İlham alınarak tamamen özgün, genel akademik Türkçe + İngilizce kalıp kütüphanesi yazılır. |
