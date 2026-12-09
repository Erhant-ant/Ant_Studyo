# Aşama 8 — Scientific Integrity Guard (`MiniLM-L12-v2` + Deterministik Kilit) Ölçümleri (`phase-08-integrity-guard.md`)

**Proje:** Ant Academic Studio (`apps/ant-academic-studio`)  
**Ölçüm Tarihi:** 2026-12-09  
**Referans Donanım:** Windows 11 Pro (`10.0.26200`) • Intel Core i5-12450H • 16 GB RAM • NVIDIA RTX 3050 4 GB VRAM  
**Motor:** `ant-scientific-integrity-guard-v1` (10 deterministik bilimsel değişmez kilidi + çevrim dışı `paraphrase-multilingual-MiniLM-L12-v2` 384-boyutlu kosinüs benzerlik)

---

## 1. Gerçek Çevrim Dışı `MiniLM-L12-v2` + Deterministik Kilit Kıyaslaması

Aşağıdaki 6 test durumu gerçek yerel `MiniLM-L12-v2` modeliyle (`balanced` profili) çalıştırılmıştır. Sonuçlar, **`MiniLM` anlamsal benzerlik skorunun neden tek başına anlam doğrulayıcısı olarak kullanılamayacağını** ampirik olarak kanıtlamaktadır:

| Senaryo | `MiniLM` Kosinüs Benzerliği | Yalnız `MiniLM` Kararı (`<0,65` engel / `<0,78` uyarı) | Çok Katmanlı Guard Kararı | Yakalanan Değişmez İhlalleri | Sıcak Süre (`ms`) |
| :--- | :---: | :---: | :---: | :--- | :---: |
| Güvenli Türkçe akademik yeniden ifade (`240`, `p < 0,05` korundu) | **`0,9780`** | `pass` | **`pass`** | Yok | `10.985 ms` *(ilk `torch`+`MiniLM` soğuk yükleme)* |
| **Korelasyon → Nedensellik kayması** (`ilişki bulunmaktadır` → `etkilemektedir`) | **`0,8062`** *(yüksek!)* | ❌ `pass` (kaçırırdı!) | ✅ **`blocked`** | `causality_shift` | `13 ms` |
| **Sayı ve `p`-değeri tahrifatı** (`240`, `p < 0,05` → `120`, `p < 0,01`) | **`0,7592`** *(engel üstü!)* | ⚠️ yalnız `warn` | ✅ **`blocked`** | `number_or_percentage_altered`, `statistic_or_sample_altered`, `semantic_drift_caution` | `16 ms` |
| **Eklenen yön nitelemesi** (Aşama 7'deki gerçek Qwen `"pozitif"` vakası) | **`0,9191`** *(çok yüksek!)* | ❌ `pass` (kaçırırdı!) | ✅ **`warn`** | `direction_or_significance_added` | `21 ms` |
| **Olumsuzluk kutbu tersine dönmesi** (`bulunmaktadır` → `bulunmamaktadır`) | **`0,5007`** | `blocked` | ✅ **`blocked`** | `negation_flipped`, `semantic_drift_severe` | `12 ms` |
| **Şiddetli anlamsal konu sapması** (okuma anketi → Atlantik akıntıları) | **`0,1152`** | `blocked` | ✅ **`blocked`** | `semantic_drift_severe` | `13 ms` |

---

## 2. Uçtan Uca `qwen3.5:4b` → `MiniLM-L12-v2` Korumalı İnceleme Ölçümü

- **Test metni (`en-US`, `r = 0.39, p < 0.05, n = 145` + gündelik ifadeler):**
  - Toplam süre: `28.353 ms` (`qwen3.5:4b` hızı: **`13,16 tok/sn`**)
  - Sıcak `MiniLM-L12-v2` toplu bütünlük doğrulama süresi: **`29 ms`**
  - Üretilen ve doğrulanan öneri: `1` (`status = "pass"`, `semantic_similarity = 0,8400`, `minilm_used = true`, `semantic_not_standalone_proof = true`, `rejected_phantom_count = 0`, `blocked_integrity_count = 0`).
- **Bellek ve VRAM Geri Kazanımı (`unload_all(include_ollama=True)`):**
  - Python RAM RSS: `1.113,57 MB` → `422,73 MB` (**`690,84 MB` serbest bırakıldı**, `minilm` boşaltıldı)
  - GPU VRAM (`nvidia-smi`): Başlangıç `0 MB` → zirve `2.582 MB` → boşaltma sonrası **`0 MB`**.

---

## 3. Masaüstü Derleme ve Paket Ölçümleri

- **Vite üretim paketi (`dist/`):** Ana paket `1.117,19 kB` JS (`345,68 kB` gzip) • `35,97 kB` CSS (`7,80 kB` gzip) • `9,80 sn` derleme.
- **Gerçek Tauri 2 Debug EXE (`15,26 MB`):** Pencere açılışı **`1.927 ms`**, boşta Rust Private RAM **`4,43 MB`** (WorkingSet `30,56 MB`), başlangıçta başlatılan Python süreci **`0`**.
- **Playwright 3-DPI E2E & Görsel Denetim:** `1366×768 @ %100` (`3,7 sn`), `1920×1080 @ %125` (`4,0 sn`), `2560×1440 @ %150` (`3,9 sn`) — `3/3` başarılı, `0` konsol hatası, `0` yatay taşma.
