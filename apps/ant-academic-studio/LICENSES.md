# Lisans ve Telif Uyumluluğu Kaydı (`LICENSES.md`)

**Proje:** Ant Academic Studio (`apps/ant-academic-studio`)  
**Proje Lisansı:** MIT License (`Ant_Studyo` monorepo kök lisansı ile uyumlu)  
**Denetim Tarihi:** 2026-12-09  

---

## 1. Planlanan Yazılım Bağımlılıkları

| Katman | Paket / Çatı | Lisans | Ticari & Açık Kaynak Uyumu | Not |
| :--- | :--- | :---: | :---: | :--- |
| Masaüstü | Tauri 2, Tokio, Serde, `rusqlite`, `unicode-segmentation` | MIT / Apache-2.0 | Tam uyumlu | Apache-2.0 bildirimleri paketlenir |
| Frontend | React 19, TypeScript, Vite, Tailwind CSS, Radix UI, Zod, Zustand | MIT | Tam uyumlu | — |
| İkonlar | Lucide React | ISC | Tam uyumlu | — |
| Editör | Tiptap Core & MIT Eklentileri (`@tiptap/core`, `@tiptap/pm`, `@tiptap/react`, `@tiptap/starter-kit`, `placeholder`, `subscript`, `superscript`) | MIT | Tam uyumlu | **Tiptap Pro ücretli eklentileri KESİNLİKLE eklenmez** |
| Belge Güvenliği & Kodek (Aşama 3) | `dompurify` (Apache-2.0 / MPL-2.0 çift — Apache-2.0 seçildi), `jszip` (MIT / GPLv3 çift — MIT seçildi), `mammoth` (BSD-2-Clause), `docx` (MIT) | Permissive | Tam uyumlu | Tembel (`dynamic import`) yükleme ile başlangıç paketinden ayrıldı |
| Test / Lint | Vitest, Playwright, Biome, Pytest, Ruff | MIT / Apache-2.0 | Tam uyumlu | Geliştirme zamanı |
| AI Python | PyTorch (BSD-3), Transformers (Apache-2.0), Sentence-Transformers (Apache-2.0), ONNX Runtime (MIT), NumPy/SciPy/Scikit-learn (BSD-3), Pydantic (MIT) | Permissive | Tam uyumlu | Mevcut yerel ortamda kurulu |
| Opsiyonel Dil (Aşama 7) | RapidFuzz (MIT), Hunspell (MPL/GPL/LGPL üçlü — MPL/LGPL seçilir), `harper-rs` (Apache-2.0, araştırılacak) | Uyumlu | Seçici kontrol | **LanguageTool (LGPL+Java) ve GPL kütüphaneler reddedildi** |
| Opsiyonel Atıf (Aşama 9) | `citation-js` (MIT), CSL Schema (MIT), CSL Stilleri (CC BY-SA 3.0) | Dikkatli kullanım | Atıf/paylaşım şartına dikkat | `citeproc-js` CPAL-1.0 / AGPL olduğundan Aşama 9'da lisans izolasyonu ayrıca doğrulanır |

---

## 2. Tipografi ve Font Lisansları

| Font | Lisans | Paketleme Politikası |
| :--- | :---: | :--- |
| **Inter** (`@fontsource/inter`) | SIL Open Font License (OFL) 1.1 | Yerel `latin` + `latin-ext` `.woff2` olarak paketlendi |
| **Source Serif 4** (`@fontsource/source-serif-4`) | SIL OFL 1.1 | Yerel `latin` + `latin-ext` `.woff2` olarak paketlendi |
| **JetBrains Mono** (`@fontsource/jetbrains-mono`) | SIL OFL 1.1 | Yerel `latin` + `latin-ext` `.woff2` olarak paketlendi |
| **Tinos** (`@fontsource/tinos`) | Apache License 2.0 | `Times New Roman` metrik eşdeğeri (Ascender/Steve Matteson) olarak yerel `latin` + `latin-ext` `.woff2` paketlendi |
| **Times New Roman** | **Tescilli (Monotype / Microsoft)** | **ASLA paketlenmez veya yeniden dağıtılmaz.** Yalnızca kullanıcının Windows sisteminde zaten kurulu olan sistem fontu olarak CSS font yığınında referans verilir. |

---

## 3. Yapay Zekâ Model Lisansları

- `ads2009/turkish-ai-text-detector-berturk-v2`: **Apache-2.0** (yerel `README.md` üzerinden doğrulandı)
- `ertoluk/ai-metin-dedektor`: **Apache-2.0** (yerel `README.md` üzerinden doğrulandı)
- `sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2`: **Apache-2.0** (yerel `README.md` üzerinden doğrulandı)
- `qwen3.5:4b` (Ollama): **Apache-2.0** (`ollama show qwen3.5:4b --modelfile` üzerinden doğrulandı)
- `deepseek-v4-pro-9b-heretic:latest`: Lisans belirsiz — projede **kullanılmayacaktır**.

---

## 4. Açık Erişim Akademik Veri ve Corpus Kuralları

- **Açık erişim ≠ sınırsız yeniden dağıtım izni.** Her kaynak (`DergiPark`, `DOAJ`, `PMC OA`, `CORE`) için makale düzeyinde lisans (`CC0`, `CC BY` vs `CC BY-NC` / `CC BY-ND`) kontrol edilmeden test/corpus setine alınmaz.
- **OpenAlex & OpenCitations:** Metadata `CC0` lisanslıdır; opt-in kaynak doğrulaması için uygundur.
- **Manchester Academic Phrasebank:** Telif haklıdır; metinleri kopyalanmaz. Ant Academic Studio'nun yerel akademik ifade kütüphanesi tamamen özgün Türkçe ve İngilizce genel kalıplarla yazılır.
- **Rakiplerin Marka ve Kod Varlıkları:** Grammarly, GPTZero, Turnitin, Scribbr, Paperpal, Writefull veya diğer ürünlerin tescilli kodları, ikonları, logoları ve metinleri asla kopyalanmaz.
