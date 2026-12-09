# Bilinen Sorunlar, Ortam Eksikleri ve Açık Riskler (`KNOWN_ISSUES.md`)

**Proje:** Ant Academic Studio (`apps/ant-academic-studio`)  
**Son Güncelleme:** 2026-12-09 (Aşama 10)  

Bu dosya, gizlenmeden kayıt altına alınan tüm teknik eksikleri, ortam bulgularını ve kullanıcı onayı gerektiren karar noktalarını listeler.

---

## 1. Aşama 1 Öncesi Kullanıcı Onayı Gerektiren Ortam Bulguları

| ID | Tespit Edilen Durum | Etki | Önerilen Çözüm |
| :--- | :--- | :--- | :--- |
| **KI-01** | **`pnpm` ve `corepack` kurulu değil** (`node v26.12.1`, `npm 11.20.0` kurulu). | **Çözüldü (Aşama 1):** Kullanıcı onayıyla `npm 11.20.0` benimsendi. | Küresel paket değişikliği yapılmadan `npm` ile devam edilir. |
| **KI-02** | **Visual Studio C++ Build Tools (`cl.exe` / `link.exe`)** | **Çözüldü (Aşama 1):** Visual Studio Community 2026 (`MSVC 14.51.36231`) ve Windows SDK `10.0.26100.0` `vswhere` ile doğrulandı; Tauri 2 derlemesi başarılı. | — |
| **KI-03** | **`pytest` ve `ruff` mevcut AI sanal ortamında (`%LOCALAPPDATA%\AntAcademicAI\.venv`) kurulu değil.** | **Çözüldü (Aşama 4):** Kullanıcı onayıyla paylaşılan `.venv` değiştirilmeden `uv run --no-project --python ... --with pytest --with ruff` kullanılıyor. | Paylaşılan AI ortamına dokunulmaz. |
| **KI-11** | **Yerel Rust kurulumunda `clippy` bileşeni (ve `rustup`) yüklü değil.** | `cargo clippy` doğrudan çalıştırılamıyor (sistem Rust ortamına dokunulmaz). | Her aşamada `RUSTFLAGS="-D warnings" cargo check --all-targets` ile tüm Rust derleyici uyarıları hata sayılır; CI'da `clippy` çalıştırılır. |
| **KI-12** | **Aşama 1 Debug Tauri derlemesinde WebView2 boşta özel RAM `259,17 MB`** idi. | **Çözüldü (Aşama 10):** Tauri 2 `--release` derlemesinde (`11,71 MB` EXE) birleşik boşta Private RAM **`164,87–167,10 MB`** (`Rust 4,34 MB` + `WebView2 160,53 MB`) ve sıcak açılış **`191 ms`** ölçülerek `< 220 MB` / `< 2,0 sn` hedeflerinin tamamı karşılandı. | Release derleme standart olarak korunur. |
| **KI-13** | **Aşama 3–9 ana giriş JS paketi `1.187,89 kB` (`366,17 kB` gzip)** idi. | **Çözüldü (Aşama 10):** `vite.config.ts` `manualChunks` + `React.lazy` ile ana giriş **`234,11 kB` (`67,66 kB` gzip, `-%80,3`)** oldu; `0` boyut/döngüsel uyarı; 51.454 kelimelik tezde `14,9 ms` ortalama tuş gecikmesi doğrulandı. | — |
| **KI-14** | **Python worker içinde ilk HF model yüklemesi (`torch` + `transformers` ilk import dahil) `~11 sn` sürmektedir.** | **Kısmen Çözüldü (Aşama 10):** `MiniLmAdapter` (Bilimsel Bütünlük & Yerel Benzerlik) sıfır sapmalı yerel ONNX FP32 ile `torch` yüklemeden **`2.008 ms`** (`6,37×` hızlı, `-350 MB` RAM) açılmaktadır; `BERTurk`/`XLM-R` ise INT8 logit sapması (`0,3051`) nedeniyle bilimsel güvenlik gereği PyTorch FP32 korunmuştur. | Artımlı SHA-256 önbelleği tekrarlı dedektör analizlerini `1,94×–99,8×` hızlandırır; canlı ilerleme çubuğu korunur. |

---

## 2. Bilimsel ve Model Kaynaklı Bilinen Sınırlamalar

| ID | Risk / Sınırlama | Önem | Planlanan Azaltma |
| :--- | :--- | :---: | :--- |
| **KI-04** | **`BERTurk v2` `norm_v2` (`tr_v2_norm_1`) Python fonksiyonu yerel HF snapshot içinde veya açık depoda yayımlanmamıştır.** | **Yüksek** | Aşama 5'te kayıpsız Türkçe NFC/noktalama uyumlu `norm_v2_turkish_compat` uygulandı, duyarlılık testi kaydedildi (`0,0056` ham olasılık farkı) ve her çıktıda `norm_v2_upstream_verified: false` şeffaf biçimde bildiriliyor; Aşama 11'de bağımsız kalibrasyon yapılacaktır. |
| **KI-05** | **`ertoluk/ai-metin-dedektor` haber/ansiklopedi metinleriyle eğitilmiştir ve `< 60` kelimede güvenilmezdir.** | **Yüksek** | Aşama 5 gerçek testinde 156 kelimelik Türkçe akademik metinde `0,9965 AI` alan kayması doğrulandı; `< 60` kelime kapısı, uyuşmazlık → `Uncertain` kuralı ve zorunlu `xlmr_domain_shift` uyarısı etkinleştirildi. |
| **KI-06** | **Önceki ön testte `BERTurk` (%0,88) vs `XLM-R` (%99,47) aşırı uyuşmazlığı görüldü.** | **Yüksek** | İki modelin ham skorları asla ortalanmaz; uyuşmazlık eşiği aşıldığında sonuç `Uncertain` olarak işaretlenir ve modeller ayrı raporlanır. |
| **KI-07** | **Mevcut dedektörler ikili sınıflandırıcıdır (`HUMAN` vs `AI`).** | **Orta** | Doğrulanmış üç sınıflı model veya Aşama 11'de kanıtlanmış bölüm-birleştirme kalibrasyonu olmadan sahte `Mixed %` olasılığı üretilmez. |
| **KI-08** | **`qwen3.5:4b` bilimsel anlam kayması ve hayali yazım hatası üretebilmektedir.** | **Azaltıldı (Aşama 8)** | Çok katmanlı **Scientific Integrity Guard** (birebir alt-dize + 10 deterministik bilimsel değişmez kilidi + tek-toplu çevrim dışı `MiniLM-L12-v2` anlamsal koruma + uygulama kilidi + `Bütünlük` denetim sekmesi) etkinleştirildi; LLM önerileri asla korumasız uygulanmaz. |
| **KI-09** | **Ekşi Sözlük (`eksisozluk.com`) doğrudan erişimde anti-bot/Cloudflare koruması altındadır.** | **Düşük** | Anti-bot mekanizmaları asla aşılmaz; kaynak sicilinde (`docs/research/source-register.md`) kısmi erişim açıkça belirtilmiştir. |
| **KI-10** | **Sistemde Java Runtime (`java`) kurulu değildir.** | **Bilgi** | LanguageTool ve Java Zemberek reddedildiği için engel oluşturmaz (ADR-0004). |
| **KI-15** | **Yerel benzerlik motoru yalnızca aktif belge ile yerel SQLite kütüphanesini karşılaştırır; opt-in Crossref/OpenAlex DOI sorgusu çevrim dışı ortamda ağ hatası döndürebilir.** | **Bilgi (Tasarım Kararı)** | Turnitin/iThenticate kapalı veri tabanlarının eşdeğeri olmadığı arayüzde ve raporlarda açıkça belirtilir; başarısız DOI sorgusu asla kaynağın sahte olduğunu iddia etmez. |
