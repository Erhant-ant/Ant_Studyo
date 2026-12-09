# Aşama 4 — Yerel AI Çalışma Zamanı Ölçümleri (`phase-04-runtime-baseline.md`)

**Proje:** Ant Academic Studio (`apps/ant-academic-studio`)  
**Ölçüm Tarihi:** 2026-12-09  
**Referans Donanım:** Windows 11 Pro (`10.0.26200`) • Intel Core i5-12450H (8 çekirdek / 12 iş parçacığı) • 16 GB RAM • NVIDIA RTX 3050 Laptop GPU (4096 MiB VRAM)  
**AI Ortamı:** `%LOCALAPPDATA%\AntAcademicAI\.venv` (`Python 3.13.16`, `torch 2.15.0+cpu`, `transformers 5.27.0`, `sentence-transformers 6.3.0`, `httpx 0.29.0`, `psutil 7.2.2`, `pydantic 2.14.4`) + Localhost Ollama `0.40.17` (`127.0.0.1:11434`)

> [!NOTE]
> Bu belgedeki tüm değerler gerçek yerel donanımda izole `python-worker/worker.py` NDJSON alt süreci ve gerçek yerel ağırlıklar üzerinden ölçülmüştür; tahmini veya sahte değer içermez.

---

## 1. Boşta Uygulama ve Tembel Başlatma (Lazy Spawn)

| Ölçüm | Gerçek Değer | Not |
| :--- | :---: | :--- |
| Tauri 2 Masaüstü Debug EXE açılış (`ant-academic-studio.exe`) | `4.336 ms` | Yeni derlenen debug ikilisi ilk açılış |
| Boşta Rust ana süreç RAM (Private / WorkingSet) | `3,97 MB` / `24,61 MB` | — |
| Editör açılışında başlatılan Python alt süreci sayısı | **`0`** (`0 MB` AI RAM, `0 MB` VRAM) | Tembel başlatma doğrulandı |
| Python NDJSON worker soğuk açılış (`health` yanıtına kadar) | `751 ms` | `torch`/`transformers` açılışta yüklenmez |
| Python worker boşta RAM (`psutil` RSS, model yüklü değilken) | `41,88 MB` | Hedef `< 80 MB` içinde |

---

## 2. Gerçek Çevrim Dışı Model Çıkarımı (`balanced` Profili, Tek Ağır Kuyruk)

Tüm Hugging Face modelleri `HF_HUB_OFFLINE=1`, `local_files_only=True`, `trust_remote_code=False` ve `use_safetensors=True` ile yerel önbellekten yüklenmiştir.

| Hedef | Yükleme (`load_ms`) | Çıkarım (`inference_ms`) | Toplam Duvar (`wall_ms`) | Worker RAM (`RSS MB`) | GPU VRAM (`nvidia-smi`) | Durum / Not |
| :--- | :---: | :---: | :---: | :---: | :---: | :--- |
| **`minilm`** (`paraphrase-multilingual-MiniLM-L12-v2`) | `11.063 ms`\* | `48 ms` | `11.125 ms` | `1.113,57 MB` | `0 MB` | 384-dim L2-normalize vektör, CPU |
| **`berturk`** (`turkish-ai-text-detector-berturk-v2`) | `675 ms` | `49 ms` | `1.129 ms` | `858,35 MB` | `0 MB` | `balanced` profili `minilm`'i otomatik boşalttı; `calibrated=false` |
| **`xlmr`** (`ertoluk/ai-metin-dedektor`) | `3.335 ms` | `81 ms` | `3.650 ms` | `1.802,09 MB` | `0 MB` | `balanced` profili `berturk`'ü otomatik boşalttı; `calibrated=false` |
| **`ollama_qwen`** (`qwen3.5:4b`, `127.0.0.1:11434`) | `32.514 ms`\*\* | `42.484 ms` (toplam) | `42.500 ms` | `1.674,30 MB` (`xlmr` henüz RAM'de) | `2.581 MB` | `think:false`, `temperature:0.1`, `num_ctx:4096`, `11,92 tok/sn`, `json_valid=true` |

\* `minilm` ilk çağrıda süreç içi ilk `torch` + `transformers` + `sentence_transformers` import maliyetini de içerir; sonraki HF model yüklemeleri (`berturk` `675 ms`, `xlmr` `3.335 ms`) çok daha hızlıdır.  
\*\* `ollama_qwen` soğuk GPU ağırlık yüklemesi `32,5 sn` sürmüştür; 4 GB RTX 3050 VRAM içinde `2.581 MB` ile güvenli biçimde sığmıştır.

---

## 3. İptal, Bellek Geri Kazanımı ve Güvenlik Politikası Doğrulaması

| Test | Gerçek Sonuç |
| :--- | :--- |
| **Canlı NDJSON İptal (`ollama_generate` 512 token akışı sırasında)** | `600 ms`'de `cancel` gönderildi → `820 ms` toplam sürede (`+220 ms` tepki) `cancelled` olayı döndü |
| **`unload_all(include_ollama=true)` RAM Geri Kazanımı** | `1.674,68 MB` → `361,66 MB` (**`1.313,02 MB` RAM anında boşaltıldı**) |
| **`unload_all(include_ollama=true)` GPU VRAM Geri Kazanımı** | `2.581 MB` → **`0 MB` VRAM** (`keep_alive: 0` doğrulandı) |
| **Worker Kapatma (`shutdown` / `stop_ai_worker`)** | Alt süreç `exit 0` ile sonlandı (**`0 MB` Python RAM**, sıfır yetim süreç) |
| **Politika Engeli (`deepseek-v4-pro-9b-heretic:latest`)** | `ollama_blocked` listesinde işaretlendi; üretim çağrısı `SECURITY_ERROR` ile reddedildi |
| **Windows UCRT `stdin` ↔ `numpy` Kilitlenme Düzeltmesi** | `PeekNamedPipe` kilitsiz okuyucu (`stdin_reader.py`) ile gerçek NDJSON regresyon testi geçti |
