# Bilinen Sorunlar, Ortam Eksikleri ve Açık Riskler (`KNOWN_ISSUES.md`)

**Proje:** Ant Academic Studio (`apps/ant-academic-studio`)  
**Son Güncelleme:** 2026-12-09 (Aşama 0)  

Bu dosya, gizlenmeden kayıt altına alınan tüm teknik eksikleri, ortam bulgularını ve kullanıcı onayı gerektiren karar noktalarını listeler.

---

## 1. Aşama 1 Öncesi Kullanıcı Onayı Gerektiren Ortam Bulguları

| ID | Tespit Edilen Durum | Etki | Önerilen Çözüm |
| :--- | :--- | :--- | :--- |
| **KI-01** | **`pnpm` ve `corepack` kurulu değil** (`node v26.12.1`, `npm 11.20.0` kurulu). | Aşama 1 frontend paket yönetimi seçimi | **Seçenek A (Önerilen, sıfır global değişiklik):** `apps/ant-pdf-studio` gibi doğrudan mevcut `npm` kullanmak. **Seçenek B:** Kullanıcı onayıyla yerel/kullanıcı düzeyinde `pnpm` kurmak. |
| **KI-02** | **Visual Studio C++ Build Tools (`cl.exe` / `link.exe`) varsayılan PowerShell PATH'inde görülmedi** (`rustc 1.99.1` hedefi `x86_64-pc-windows-msvc`). | Tauri 2 Rust derlemesi `link.exe` bulamazsa başarısız olur | Aşama 1 başlangıcında `vswhere` / VS Build Tools kurulumu salt okunur denetlenir; eksikse kullanıcı bilgilendirilip onay alınır. |
| **KI-03** | **`pytest` ve `ruff` mevcut AI sanal ortamında (`%LOCALAPPDATA%\AntAcademicAI\.venv`) kurulu değil.** | Aşama 4 Python test ve lint çalıştırılması | Paylaşılan AI ortamını değiştirmeden `uv run --with pytest --with ruff` veya kullanıcı onayıyla izole geliştirme bağımlılığı kullanmak. |

---

## 2. Bilimsel ve Model Kaynaklı Bilinen Sınırlamalar

| ID | Risk / Sınırlama | Önem | Planlanan Azaltma |
| :--- | :--- | :---: | :--- |
| **KI-04** | **`BERTurk v2` `norm_v2` (`tr_v2_norm_1`) Python fonksiyonu yerel HF snapshot içinde yok** ve açık arama dizinlerinden ham koduna erişilemedi. | **Yüksek** | Aşama 5'te modelin upstream deposu/Space'i kontrol edilecek; ham kod yoksa standart Türkçe Unicode/boşluk/noktalama normalizasyonu ile hassasiyet testi ve bağımsız yeniden kalibrasyon zorunlu tutulacak. |
| **KI-05** | **`ertoluk/ai-metin-dedektor` haber/ansiklopedi metinleriyle eğitilmiştir ve `< 60` kelimede güvenilmezdir.** | **Yüksek** | Akademik metinlerde alan kayması kaynaklı yanlış pozitif riski vardır; minimum uzunluk kapısı, belirsiz bant ve Aşama 11 pilot veri seti doğrulaması uygulanacaktır. |
| **KI-06** | **Önceki ön testte `BERTurk` (%0,88) vs `XLM-R` (%99,47) aşırı uyuşmazlığı görüldü.** | **Yüksek** | İki modelin ham skorları asla ortalanmaz; uyuşmazlık eşiği aşıldığında sonuç `Uncertain` olarak işaretlenir ve modeller ayrı raporlanır. |
| **KI-07** | **Mevcut dedektörler ikili sınıflandırıcıdır (`HUMAN` vs `AI`).** | **Orta** | Doğrulanmış üç sınıflı model veya Aşama 11'de kanıtlanmış bölüm-birleştirme kalibrasyonu olmadan sahte `Mixed %` olasılığı üretilmez. |
| **KI-08** | **`qwen3.5:4b` bilimsel anlam kayması ve hayali yazım hatası üretebilmektedir.** | **Yüksek** | Katı alt-dize varlık denetimi + `Scientific Integrity Guard` (Aşama 8) olmadan LLM önerileri kullanıcıya ham sunulmaz. |
| **KI-09** | **Ekşi Sözlük (`eksisozluk.com`) doğrudan erişimde anti-bot/Cloudflare koruması altındadır.** | **Düşük** | Anti-bot mekanizmaları asla aşılmaz; kaynak sicilinde (`docs/research/source-register.md`) kısmi erişim açıkça belirtilmiştir. |
| **KI-10** | **Sistemde Java Runtime (`java`) kurulu değildir.** | **Bilgi** | LanguageTool ve Java Zemberek reddedildiği için engel oluşturmaz (ADR-0004). |
