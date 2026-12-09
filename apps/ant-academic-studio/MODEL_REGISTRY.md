# Model Kayıt Defteri (`MODEL_REGISTRY.md`)

**Proje:** Ant Academic Studio (`apps/ant-academic-studio`)  
**Doğrulama Tarihi:** 2026-12-09 (Salt okunur yerel önbellek & `ollama` denetimi)  
**Kural:** Kullanıcı onayı olmadan yeni büyük model indirilmez. Tüm Hugging Face modelleri `local_files_only=True` ve `trust_remote_code=False` ile yüklenir; Ollama yalnızca `127.0.0.1:11434` üzerinden çağrılır.

---

## 1. Yerel Hugging Face Modelleri (`%USERPROFILE%\.cache\huggingface\hub`)

| Model Kimliği | Snapshot Hash | Mimari & Etiketler | Ağırlık Boyutu | Lisans | Ön İşleme / Kısıt | Onaylı Rol |
| :--- | :--- | :--- | :---: | :---: | :--- | :--- |
| **`ads2009/turkish-ai-text-detector-berturk-v2`** | `bc9df3aab4cb42cf8e6bea0a7fb377b12b8bb661` | `BertForSequenceClassification` (`dbmdz/bert-base-turkish-cased`), `0=HUMAN`, `1=AI`, `max_len=256` (`sentinel_meta.json`, `train_n=10609`) | 442,5 MB (`safetensors`) | Apache-2.0 | **`norm_v2` (`tr_v2_norm_1`) zorunlu!** (*Uyarı:* Python `norm_v2` kodu yerel snapshot'ta yoktur; Aşama 5'te doğrulanmadan kalibreli skor üretilmez.) | Türkçe AI Sinyal Dedektörü #1 (İkili) |
| **`ertoluk/ai-metin-dedektor`** | `2df7f6df282445a42353bb87fb512c4cb7c06fb5` | `XLMRobertaForSequenceClassification` (`xlm-roberta-base`), `tr`+`en`, `0=insan`, `1=AI`, önerilen `max_length=256` | 1.112,2 MB (`safetensors`) | Apache-2.0 | `esikler.json` 3 bant: `<0.48` insan, `0.48–0.95` emin değilim, `>0.95` AI. **<60 kelimede güvenilmez!** Haber & ansiklopedi verisiyle eğitildi (akademik alan kayması riski). | Çok Dilli (TR+EN) AI Sinyal Dedektörü #2 (İkili) |
| **`sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2`** | `e8f8c211226b894fcb81acc59f3b34ba3efd5f42` | `BertModel`, 50+ dil (`tr`, `en` dahil), 384-dim yoğun vektör, `max_position=512` | 470,6 MB (`safetensors`; önbellekte ek `.bin`/`.h5` ile 1.441,2 MB) | Apache-2.0 | Yalnız `model.safetensors` yüklenir. Tek başına kesin anlam koruyucusu sayılmaz; deterministik kurallarla birlikte kullanılır. | Scientific Integrity Guard anlamsal benzerlik + Aşama 9 yerel belge benzerliği |

---

## 2. Yerel Ollama Modelleri (`ollama 0.40.17` — Yalnız `127.0.0.1:11434`)

| Model Adı | Ollama ID | Disk Boyutu | Lisans | Doğrulanmış Hız / Davranış | Onaylı Rol & Zorunlu Ayarlar |
| :--- | :---: | :---: | :---: | :--- | :--- |
| **`qwen3.5:4b`** | `d8b0f5e9760c` | 3,3 GB | Apache-2.0 (`ollama show` ile doğrulandı) | 12,93 token/sn; `think:false` ile geçerli JSON. Önceki testte anlam kayması ve hayali yazım hatası görüldü. | **Varsayılan Yerel Akademik Öneri Motoru (Aşama 4 & 7).** Zorunlu: `think:false`, `temperature:0.1`, `num_ctx:4096`, görev-bazlı `num_predict`, katı JSON Schema + **Scientific Integrity Guard** + alt-dize doğrulaması. |
| **`deepseek-v4-pro-9b-heretic:latest`** | `4ffe5c80d92a` | 5,6 GB | Belirsiz / Topluluk Uncensored GGUF | 3,06 token/sn (çok yavaş); akademik testte **sahte kaynak üretti** ve talimatları yanlış yorumladı. | **REDDEDİLDİ (Varsayılan motorda KULLANILMAZ).** |
| **`qwen2.5-coder:7b`** | `dae161e27b0e` | 4,7 GB | Apache-2.0 (Qwen2.5 Coder ailesi) | Kod odaklı genel model (4 GB VRAM'de kısmi CPU offload gerektirir). | **Kapsam Dışı** (Akademik yazım motoru için varsayılan değildir; kullanıcı geliştirme ortamına dokunulmaz). |

---

## 3. Bilinen Model Çelişkisi ve Güvenlik Kuralları

- Önceki ön testte aynı kısa akademik metinde `BERTurk` `%0,88 AI`, `XLM-R` `%99,47 AI` vermiştir (`norm_v2` ve minimum metin uzunluğu uygulanmadan). Bu değerler doğruluk ölçütü olarak kullanılamaz.
- Hiçbir model ağırlığı Git deposuna veya uygulama kurulum dosyasına izinsiz gömülmez.
- Aşama 5 ve Aşama 11'de tüm dedektörler ayrı kalibrasyon verisiyle (belge bazlı ayrım, sıfır sızıntı) test edilip ECE / Brier Score / FPR / F1 metrikleri `docs/benchmarks/` altına işlenecektir.
