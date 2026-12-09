# Aşama 10 Gerçek Donanım Optimizasyon & ONNX Kıyaslama Raporu (`phase-10-onnx-vs-pytorch.md`)

**Proje:** Ant Academic Studio (`apps/ant-academic-studio`)  
**Tarih:** 2026-12-09  
**Referans Donanım:** Windows 11 Pro • Intel Core i5-12450H (8 çekirdek / 12 iş parçacığı) • 16 GB RAM • RTX 3050 4 GB VRAM  
**AI Ortamı:** `%LOCALAPPDATA%\AntAcademicAI\.venv` (`Python 3.13.16`, `torch 2.15.0+cpu`, `onnxruntime 1.32.0`, `transformers 5.27.0`, `sentence-transformers 6.3.0`)

---

## 1. PyTorch FP32 vs ONNX Runtime FP32 & Dinamik INT8 Kıyaslaması (`KI-14`)

Tüm ölçümler %100 çevrim dışı yerel önbellekteki gerçek modellerle, aynı 8 Türkçe/İngilizce akademik metin kümesi üzerinde 3 tekrarlı sıcak ortalama ile alınmıştır. `BERTurk` için oluşturulan geçici ONNX dosyaları ölçüm sonunda `%TEMP%` içinden tamamen silinmiştir.

### 1.1 `sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2` (8 Paragraf Toplu Gömme)

| Çalışma Zamanı | Disk Boyutu | Yükleme (Aynı Süreç) | Sıcak Batch-8 | Hızlanma | Azami Kosinüs Δ | Ort. Kosinüs Δ | RAM (RSS) | Karar |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :--- |
| **PyTorch FP32** (`model.safetensors`) | `448,8 MB` | `7.694 ms` | `67,12 ms` | `1,00×` | `0,000000` | `0,000000` | `1.130,93 MB` | Yedek (Fallback) |
| **ONNX FP32** (`onnx/model.onnx` — yerel önbellekte hazır) | `448,5 MB` | **`1.161 ms`** | **`54,66 ms`** | **`1,23×`** | **`0,000000`** | **`0,000000`** | `1.162,58 MB` | **BENİMSENDİ (Varsayılan)** |
| **ONNX O4** (`onnx/model_O4.onnx`) | `224,3 MB` | `753 ms` | `60,24 ms` | `1,11×` | `0,000399` | `0,000126` | `996,24 MB` | Referans |
| **ONNX QUINT8 AVX2** (`onnx/model_quint8_avx2.onnx`) | `113,0 MB` | `513 ms` | `45,06 ms` | `1,49×` | **`0,035290`** | `0,010594` | `839,86 MB` | **REDDEDİLDİ (Doğruluk Sapması)** |

**Bağımsız Soğuk Süreç Ölçümü (`torch` hiç yüklenmeden ONNX FP32 `MiniLM`):**
- `torch_imported`: **`false`**
- Soğuk import + oturum yükleme: **`2.008 ms`** (PyTorch `12.790 ms`'ye göre **`6,37×` daha hızlı soğuk başlangıç!**)
- İlk çıkarım (`2` Türkçe akademik cümle): **`12 ms`**
- Zirve RAM (RSS): **`769,47 MB`** (PyTorch `1.119,8 MB`'ye göre **`350,3 MB` daha düşük bellek!**)
- Bilimsel Doğruluk: PyTorch FP32 ile **`0,000000` azami kosinüs farkı** (bit düzeyinde eşdeğerlik).

### 1.2 `ads2009/turkish-ai-text-detector-berturk-v2` (5 Türkçe Akademik Paragraf)

| Çalışma Zamanı | Disk Boyutu | Yükleme | Sıcak Batch-5 | Hızlanma | Azami Logit Δ | Azami AI Olasılık Δ | Etiket Uyumu | RAM (RSS) | Karar |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :--- |
| **PyTorch FP32** (`model.safetensors`) | `422,0 MB` | `750 ms` | `133,99 ms` | `1,00×` | `0,000000` | `0,000000` | `%100,0` | `915,24 MB` | **KORUNDU (Varsayılan)** |
| **ONNX FP32** (geçici dışa aktarım) | `422,2 MB` | `882 ms` | `101,54 ms` | `1,32×` | `0,000008` | `0,000002` | `%100,0` | `949,46 MB` | Ertelendi (+422 MB kopya gerekir) |
| **ONNX Dinamik INT8** | `106,3 MB` | `399 ms` | `44,16 ms` | `3,03×` | **`0,305122`** | **`0,024025`** | `%100,0` | `642,68 MB` | **REDDEDİLDİ (Logit/Kalibrasyon Sapması)** |

**Mühendislik Kararı (Bölüm 14 Kuralı — "Daha hızlı ama daha hatalı modeli otomatik tercih etme"):**
1. **`MiniLmAdapter`:** Yerel HF önbelleğinde hâlihazırda bulunan FP32 `onnx/model.onnx` + `tokenizer.json` dosyalarını `onnxruntime` ile varsayılan olarak kullanacak biçimde yükseltildi (sıfır sapma, sıfır ek disk alanı, `6,37×` daha hızlı soğuk başlangıç, `-350 MB` RAM; dosya yoksa otomatik PyTorch yedeğine döner).
2. **`MiniLM QUINT8` (`0,0353` kosinüs sapması) ve `BERTurk INT8` (`0,3051` logit / `%2,4` olasılık sapması):** Hız artışına rağmen Scientific Integrity Guard eşiklerine ve Aşama 11 kalibrasyon/ECE hassasiyetine zarar verebileceğinden **otomatik tercih edilmedi**.
3. **`BERTurk v2` ve `XLM-R`:** Ek `~1,5 GB` ONNX disk kopyası ve `.venv` dışı `onnx` bağımlılığı gerektirdiğinden, Aşama 11 bilimsel kalibrasyonuna kadar kesin logit referansı olan PyTorch FP32 (`safetensors`) varsayılanı korundu.

---

## 2. Artımlı SHA-256 Segment Önbelleği (`SegmentScoreCache` — `PERFORMANCE.md §3.4`)

3 paragraflık Türkçe akademik belgede (`BERTurk v2 + XLM-R`, `6` model-paragraf birimi):

| Senaryo | Süre | Önbellek İsabet / Iskalama | Hızlanma |
| :--- | :---: | :---: | :---: |
| Sıcak, önbelleksiz tam tarama (3 paragraf) | `466,94 ms` | `0 / 6` | `1,00×` |
| 3 paragraftan 1'i düzenlendikten sonra yeniden tarama | **`241,04 ms`** | **`4 / 2`** | **`1,94×`** |
| Değişmemiş belgede yeniden tarama (`0` nöral geçiş) | **`4,68 ms`** | **`6 / 0`** | **`99,8×`** |

Gizlilik garantisi: Önbellek yalnızca `(model_key, variant, sha256(text))` özetini ve 2 ham sayısal logit değerini tutar; ham belge metni asla saklanmaz ve `unload_all()` çağrısında tamamen temizlenir.

---

## 3. Tauri 2 `--release` Masaüstü Ölçümleri (`KI-12` Çözüldü)

| Ölçüm | Aşama 1 Debug | Aşama 10 **Release** | Aşama 0 Hedefi | Durum |
| :--- | :---: | :---: | :---: | :---: |
| Yerel EXE Boyutu | `14,51 MB` (`A9: 15,44 MB`) | **`11,71 MB`** | — | **-%24,2** |
| İlk Pencere Açılışı | `3.016 ms` | **`994 ms`** | `< 2.000 ms` | **Hedefin 2× altında** ✅ |
| Sıcak Pencere Açılışı | `293 ms` | **`191 ms`** | `< 2.000 ms` | **Hedefin 10× altında** ✅ |
| Boşta Rust Private RAM | `5,67 MB` | **`4,30–4,34 MB`** | — | ✅ |
| Boşta WebView2 Private RAM (6 süreç) | `253,50 MB` | **`160,53–162,80 MB`** | — | **-%36,7** |
| **Birleşik Boşta Private RAM** | `259,17 MB` | **`164,87–167,10 MB`** | **`< 220 MB`** | **Hedefin `55 MB` altında** ✅ |
| Açılışta Başlatılan Python Süreci | `0` | **`0`** | `0` (`0 MB` AI RAM/VRAM) | ✅ |

---

## 4. Vite Kod Bölme (`KI-13` Çözüldü) ve 51.454 Kelimelik Büyük Tez Stres Testi

### 4.1 Vite Üretim Paketi (`dist/` — `4,49 sn` derleme, **0 boyut uyarısı, 0 döngüsel parça uyarısı**)
- **Ana Uygulama Girişi (`index-*.js`):** `1.187,89 kB` (`366,17 kB` gzip) → **`234,11 kB` (`67,66 kB` gzip)** (**-%80,3** ana giriş küçülmesi!)
- **Paylaşılan Vendor Parçaları (tümü `< 400 kB`):** `vendor-tiptap` (`393,27 kB`), `vendor-react-ui` (`348,12 kB`), `vendor-utils` (`139,72 kB`).
- **Tembel Yüklenen (`React.lazy`) Sağ Panel Sekmeleri:** `CitationsAndSimilarityPanel` (`42,62 kB`), `AiDetectorPanel` (`21,93 kB`), `IntegrityGuardPanel` (`9,71 kB`) + tembel DOCX kodekleri (`docx` `213,24 kB`, `mammoth` `174,75 kB`, `jszip` `96,88 kB`).

### 4.2 51.454 Kelimelik (`437.871` Karakter, `1.051` Paragraf) Çift Dilli Tez Canlı Stres Ölçümü
- **İçe Aktarma + DOMPurify XSS Temizliği + Tiptap İlk Çizim (Edge):** **`390 ms`**
- **Uyarlamalı `300 ms` Debounce (`>= 4.000` karakter) ile Ortalama Tuş Gecikmesi:** **`14,9 ms`** (azami `24 ms`; 60 FPS `< 16 ms` hedefi içinde!)
- **Node/Vitest 4 Deterministik Boru Hattı Toplam Süresi (`51.500+` kelime):** `computeTextMetrics` + `analyzeWritingDeterministic` + `extractManuscriptProtectedEntities` + `analyzeApa7AndStructure` toplam **`556 ms`** (sıfır ReDoS, sıfır donma).
- **Yatay taşma / konsol hatası (`1366×768`):** `0` taşma, `0` hata.
