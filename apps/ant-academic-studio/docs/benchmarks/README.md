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

## 3. Gelecek Benchmark Dosya Şeması

- `docs/benchmarks/phase-04-runtime-baseline.md` — Python worker soğuk/sıcak açılış, RAM, idle unload ve iptal süreleri.
- `docs/benchmarks/phase-05-detector-calibration.md` — `BERTurk (norm_v2)` + `XLM-R` uzunluk ve uyuşmazlık testleri.
- `docs/benchmarks/phase-10-onnx-vs-pytorch.md` — PyTorch FP32 vs ONNX FP32/INT8 hız, RAM ve doğruluk/ECE karşılaştırması.
- `docs/benchmarks/phase-11-scientific-validation.md` — ≥200 örneklik pilot veri seti 16 metrik raporu (belge bazlı ayrım, ESL & Türkçe FPR analizi, izinli ücretsiz rakip kıyası).
