# Performans ve Donanım Yönetimi (`PERFORMANCE.md`)

**Proje:** Ant Academic Studio (`apps/ant-academic-studio`)  
**Referans Donanım (Doğrulanmış):** Windows 11 Pro (`10.0.26200`) • Intel Core i5-12450H (8 çekirdek / 12 iş parçacığı) • 16 GB RAM (15,75 GB kullanılabilir) • NVIDIA RTX 3050 Laptop GPU (4096 MiB VRAM)  
**Tarih:** 2026-12-09  

> [!NOTE]
> Aşağıdaki "Hedef Bütçeler" Aşama 0 mühendislik hedefleridir; **garanti edilmiş ölçüm değildir**. Her aşamada gerçek donanımda ölçülerek [docs/benchmarks/README.md](docs/benchmarks/README.md) altında kayıt altına alınacaktır.

---

## 1. Doğrulanmış Aşama 0 Temel Ölçümleri

### 1.1 Önceki Gerçek Model Testleri (Bölüm 6 Kaydı)

| Model | Yükleme Süresi | Örnek Inference Süresi / Hızı | Çıktı / Not |
| :--- | :---: | :---: | :--- |
| `ads2009/turkish-ai-text-detector-berturk-v2` | 1,89 sn | 329 ms | `HUMAN` / `AI`, çevrim dışı başarılı (`norm_v2` doğrulaması Aşama 5'te zorunlu) |
| `ertoluk/ai-metin-dedektor` (XLM-R) | 5,999 sn | 139 ms | `insan` / `AI`, çevrim dışı başarılı (min ≥60 kelime) |
| `sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2` | 1,794 sn | 104 ms (3 kısa metin) | 384-dim embedding, çevrim dışı başarılı |
| `qwen3.5:4b` (Ollama) | — | 12,93 token/sn (optimize test: 36,54 sn) | `think:false` ile geçerli JSON; anlam/halüsinasyon koruması zorunlu |
| `deepseek-v4-pro-9b-heretic:latest` (Ollama) | — | 3,06 token/sn | **Varsayılan motor olarak REDDEDİLDİ** (yavaş + sahte kaynak) |

### 1.2 Doğrulanmış Yerel Disk Ayak İzleri (2026-12-09)
- `BERTurk v2` (`model.safetensors`): **442,5 MB** (toplam snapshot 443,3 MB)
- `XLM-R` (`model.safetensors`): **1.112,2 MB** (toplam snapshot 1.129,3 MB)
- `MiniLM-L12-v2` (`model.safetensors`): **470,6 MB** (önbellekte ek `.bin`/`.h5` kopyalarıyla 1.441,2 MB; çalışma zamanında yalnızca `safetensors` yüklenir)
- `Ollama qwen3.5:4b`: **3,3 GB**

---

## 2. Mühendislik Performans Hedefleri (16 GB RAM / 4 GB VRAM)

| Metrik | Aşama 0 Hedef Bütçesi | Ölçüm Yöntemi |
| :--- | :--- | :--- |
| **Uygulama Soğuk Açılış (Tauri Pencere + Boş Editör)** | `< 2,0 sn` (Python AI worker başlamadan!) | Tauri başlatma zaman damgası |
| **Boşta RAM Tüketimi (AI Modeli Yüklü Değilken)** | `< 220 MB` (WebView2 + Rust çekirdeği) | Windows `psutil` / Çalışma Kümesi |
| **Editör Yazım Akıcılığı (50.000 kelimelik tez)** | `60 FPS`, tuş gecikmesi `< 16 ms` | Playwright & Chromium trace |
| **Deterministik Dil/Noktalama Kontrolü (2.000 kelime)** | `< 30 ms` (arka plan thread) | Rust `criterion` / birim zamanlayıcı |
| **AI Dedektör Analizi (1.000 kelimelik belge, sıcak model)** | `< 2,5 sn` (chunk batching, iptal edilebilir) | Pytest benchmark |
| **Model Boşaltma Sonrası Boşta VRAM & AI RAM** | `0 MB` VRAM, `< 80 MB` Python worker (veya kapalı) | `psutil` + `nvidia-smi` |

---

## 3. Zorunlu Bellek ve Görev Yönetimi Stratejileri

1. **Tembel Yükleme (Lazy Loading):** Uygulama açıldığında hiçbir AI modeli RAM'e yüklenmez. Kullanıcı yalnızca editörü kullanıyorsa Python AI worker dahi başlatılmaz.
2. **Tek Ağır Görev Kuyruğu (Single Heavy AI Queue):** Aynı anda `BERTurk` + `XLM-R` + `MiniLM` + `Qwen 4B` RAM/VRAM'e yüklenmez. Ağır görevler Rust'taki tek öncelikli kuyruktan sırayla geçer; aktif görev kullanıcı tarafından anında iptal edilebilir.
3. **Otomatik Model Boşaltma (Idle Unload):**
   - PyTorch modelleri belirli bir boşta kalma süresinden sonra (`del model; gc.collect()`) bellekten indirilir.
   - Ollama çağrılarında profil bazlı `keep_alive` gönderilir (Ekonomik modda `0s` / hemen boşalt, Dengeli modda `2m`, Yüksek Performans modunda `5m`).
4. **Artımlı Analiz ve Önbellekleme (Incremental Analysis & Caching):**
   - Paragraf metni SHA-256 ile özetlenir; değişmeyen paragraflar yeniden modele gönderilmez, SQLite analiz önbelleğinden okunur.
   - Yazarken `debounce` (deterministik kurallar için `300 ms`); ağır AI analizleri yalnızca açık kullanıcı tetiklemesiyle (buton / kısayol) çalışır — arka planda sessizce GPU/CPU yakmaz.
5. **Token-Aware Chunking & Batch Inference:** `BERTurk` (`max_len=256`) ve `XLM-R` (`max_len=256`) sınırlarını aşan paragraflar cümle bütünlüğünü bozmadan örtüşen pencerelere (sliding windows) bölünür ve küçük batch'lerle (4–8) işlenir.
6. **ONNX Runtime ve INT8 Quantization Kuralı (Aşama 10):** PyTorch FP32 ile ONNX FP32/INT8 aynı doğrulama veri setinde karşılaştırılır. Hız artışı **F1, AUROC, FPR veya ECE metriklerinde kabul edilemez kayıp** üretirse hızlı model otomatik tercih edilmez.

---

## 4. Üç Performans Profili ve Diğer Projelerle Birlikte Çalışma Kuralı

| Profil | Eşzamanlı Yüklü Model Tavanı | Ollama `keep_alive` | Idle Unload Süresi | Kullanım Senaryosu |
| :--- | :--- | :---: | :---: | :--- |
| **Ekonomik Mod** | En fazla 1 küçük model (iş bitince anında boşalt) | `0s` | `15 sn` | **Dokuz Taş** veya başka ağır geliştirme araçları açıkken |
| **Dengeli Mod** *(Varsayılan)* | En fazla 1 aktif ağır görev (kuyruk) | `2m` | `120 sn` | Günlük tez/makale yazımı ve inceleme |
| **Yüksek Performans Modu** | Sıcak dedektör + MiniLM önbellekte, batch=8 | `5m` | `300 sn` | Yoğun toplu analiz ve uzun tez taramaları |

**Birlikte Çalışma Kuralı:** Uygulama küçültüldüğünde veya arka planda boşta kaldığında aktif analiz yoksa CPU `%0`, GPU `%0` tüketir; arka planda periyodik model yoklaması veya indeksleme çalıştırmaz.
