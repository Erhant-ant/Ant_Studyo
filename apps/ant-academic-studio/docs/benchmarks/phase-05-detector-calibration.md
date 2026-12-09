# Aşama 5 — AI Dedektörü Ön İşleme, Kalibrasyon ve Uyuşmazlık Kaydı (`phase-05-detector-calibration.md`)

**Proje:** Ant Academic Studio (`apps/ant-academic-studio`)  
**Ölçüm Tarihi:** 2026-12-09  
**Referans Donanım:** Windows 11 Pro (`10.0.26200`) • Intel Core i5-12450H • 16 GB RAM • NVIDIA RTX 3050 4 GB VRAM  
**Motor:** `ant-ai-detector-v1` (Çevrim dışı `BERTurk v2` + `XLM-R`, `economic` profili, sıralı tek-model bellek yönetimi)

> [!IMPORTANT]
> Bu aşamadaki sıcaklık ölçeklemesi (`T_berturk=1,60`, `T_xlmr=1,35`) **Aşama 11 öncesi konservatif sezgisel ön kalibrasyondur** (`calibration_status="uncalibrated_heuristic_temperature"`). Gerçek holdout kalibrasyonu (ECE, Brier Score, AUROC, FPR/FNR) Aşama 11'de ≥200 örneklik bağımsız, belge-düzeyinde ayrılmış veri seti üzerinde yapılacaktır.

---

## 1. `BERTurk v2` `norm_v2` (`tr_v2_norm_1`) İnceleme ve Duyarlılık Sonucu

- Yerel önbellekteki `sentinel_meta.json` ve herkese açık Hugging Face kayıtları doğrulandı: `base_model = dbmdz/bert-base-turkish-cased`, `max_len = 256`, `train_n = 10609`, `norm_version = tr_v2_norm_1`.
- Upstream `norm_v2` ham Python fonksiyonu yerel snapshot'ta veya açık depoda yayımlanmamıştır (`KI-04`). Bu nedenle kayıpsız Türkçe-büyük/küçük harf koruyucu `norm_v2_turkish_compat` (Unicode NFC, BOM/sıfır-genişlikli karakter temizliği, akıllı tırnak/tire/üç nokta normalizasyonu) uygulanır ve her yanıtta `norm_v2_upstream_verified: false` açıkça bildirilir.

| Girdi Durumu (Gürültülü Türkçe Akademik Cümle) | Token Sayısı | Ham Logitler (`[HUMAN, AI]`) | Ham `AI` Softmax | Mutlak Fark |
| :--- | :---: | :---: | :---: | :---: |
| Ham girdi (BOM + `\u200b` + akıllı tırnak + uzun tire) | `26` | `[2,6696, -2,3999]` | `0,006246` | — |
| `norm_v2_turkish_compat` uygulanmış | `28` | `[2,3345, -2,0905]` | `0,011832` | `0,005586` |

---

## 2. Gerçek Çevrim Dışı Türkçe & İngilizce Akademik Örnek Ölçümleri

### 2.1 Türkçe Akademik Örnek (`156` nitelikli kelime + `38` hariç tutulan başlık/alıntı/Kaynakça)
- **Toplam süre (`economic` profili, sıralı `BERTurk → XLM-R` + cümle analizi):** `5.663 ms`
- **Kullanılan modeller:** `["berturk", "xlmr"]`
- **Dedektör bazlı şeffaf özetler:**
  - `BERTurk v2`: `mean_raw_ai_prob = 0,0011`, `mean_scaled_ai_prob = 0,0142` (`2/2 human`)
  - `XLM-R` (`ertoluk/ai-metin-dedektor`, haber/ansiklopedi eğitimli): `mean_raw_ai_prob = 0,9965`, `mean_scaled_ai_prob = 0,9854` (`2/2 ai`)
- **Ölçüm A (Belge Sınıflandırması):**
  - Etiket: **`uncertain`** • Güven bandı: **`none`** • `disagreement_detected: true`
  - `signal_scores`: `human_signal: null`, `ai_signal: null`, **`mixed_signal: null`** *(çelişen iki ikili model kesinlikle ortalanmadı ve sahte `Mixed %` uydurulmadı)*
- **Ölçüm B (Bölüm Dağılımı):**
  - `analyzed_segments = 2`, `excluded_segments = 4` (`%19,6` hariç tutulan kelime), `mixed_or_uncertain_pct = %80,4`, `human_aligned_pct = %0,0`, `ai_aligned_pct = %0,0`.
- **Bilimsel Bulgular:** `XLM-R` haber/ansiklopedi verisiyle eğitildiği için resmi Türkçe akademik düzyazıda ≥150 kelimede dahi şiddetli alan kayması (`0,9965 AI`) üretebilmektedir. Uyuşmazlık denetimi (`Uncertain`) bu yanlış pozitif suçlamayı başarıyla engellemiştir.

### 2.2 İngilizce Akademik Örnek (`167` nitelikli kelime + `4` hariç tutulan başlık)
- **Toplam süre (`economic` profili, yalnız `XLM-R` + cümle analizi):** `3.941 ms`
- **Dil yönlendirmesi:** `detected_language = "en"` → **`models_used = ["xlmr"]`** *(Türkçe `BERTurk v2` İngilizce metne gönderilmedi)*
- **Ölçüm A:** `label = "ai"` (`mean_raw_ai_prob = 0,9985`, `mean_scaled_ai_prob = 0,9921`, `mixed_signal = null`) + zorunlu `xlmr_domain_shift`, `esl_false_positive_caution`, `uncalibrated_pre_phase11`, `not_authorship_proof` uyarıları.
- **Ölçüm B:** `ai_aligned_pct = %97,7`, `unscored_or_excluded_pct = %2,3`.

### 2.3 Kısa Metin + Uzun Kaynakça Kapısı (`< 60` Nitelikli Kelime)
- `Kaynakça` ve 12 kaynakça kaydı hariç tutulduktan sonra `< 60` nitelikli kelime kaldığında motor **hiçbir AI modelini RAM'e yüklemeden** `label = "insufficient_text"`, `models_used = []`, `signal_scores = {human: null, ai: null, mixed: null}` döndürmüştür.
