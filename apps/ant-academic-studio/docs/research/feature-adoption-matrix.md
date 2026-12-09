# Özellik Benimseme ve Karar Matrisi (`docs/research/feature-adoption-matrix.md`)

**Proje:** Ant Academic Studio (`apps/ant-academic-studio`)  
**Aşama:** Aşama 0 — Araştırma ve Mimari Kararlar  
**Tarih:** 2026-12-09  

## Karar Sınıflandırması (Çift Etiket Standardı)

- **`ADOPT (AL)`:** Doğrudan uygulanabilir; yüksek kullanıcı faydası, düşük/yönetilebilir risk.
- **`ADAPT (İYİLEŞTİREREK AL)`:** Yüksek faydalı ancak rakiplerde ciddi kusurlar (gizlilik, yanlış pozitif, anlam bozma, erişilebilirlik, Türkçe eksikliği) bulunduğu için yeniden tasarlanarak alınacak.
- **`RESEARCH (ARAŞTIR)`:** Uygulamadan önce deneysel/teknik doğrulama (ör. ONNX INT8 doğruluk kaybı, `norm_v2` reçetesi) gerektirir.
- **`DEFER (ERTELE)`:** Faydalı ancak ilk sürüm (MVP `v0.1`) için kritik değil; `v1.0` veya `v1.1+` aşamasına ertelenir.
- **`REJECT (REDDET)`:** Etik/bilimsel açıdan sakıncalı, hukuki/telif riskli, donanımımıza sığmayan veya maliyeti faydasını aşan özellik.

*Ölçek: Fayda / Maliyet / Donanım / Bakım / Karmaşıklık: `Düşük`, `Orta`, `Yüksek` • Güvenlik / Bilimsel Güvenilirlik: `Kritik`, `Yüksek`, `Orta`, `Düşük / Riskli`*

---

## 1. Çalışma Alanı ve Editör Özellikleri

| ID | Özellik | Karar | Hedef Aşama | Kullanıcı Faydası | Maliyet | Donanım | Bakım | Güvenlik | Bilimsel Güvenilirlik | Karmaşıklık | Gerekçe |
| :--- | :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :--- |
| F-01 | 3 Panelli Masaüstü Çalışma Alanı (Sol gezinme, Tiptap editör, yeniden boyutlandırılabilir sağ panel) | **ADOPT (AL)** | Aşama 2–3 (MVP) | Yüksek | Düşük | Düşük | Düşük | Yüksek | Yüksek | Orta | Grammarly + Linear + Obsidian konforunu tek yerel pencerede birleştirir. |
| F-02 | Belge Sekmeleri, Otomatik Kaydetme, Undo/Redo, Arama-Değiştirme, Kelime/Cümle/Paragraf Sayacı | **ADOPT (AL)** | Aşama 3 (MVP) | Yüksek | Düşük | Düşük | Düşük | Yüksek | Yüksek | Düşük | Temel akademik yazım hijyeni; SQLite ile veri kaybını önler. |
| F-03 | Odak Modu, Tam Ekran, Komut Paleti (`Ctrl+K`) ve Tam Klavye Kısayolları | **ADOPT (AL)** | Aşama 2–3 (MVP) | Yüksek | Düşük | Düşük | Düşük | Yüksek | Yüksek | Düşük | Uzun tez oturumlarında görsel yorgunluğu azaltır. |
| F-04 | Güvenli Yerel DOCX / Markdown / TXT İçe ve Dışa Aktarma | **ADAPT (İYİLEŞTİREREK AL)** | Aşama 3 (MVP) | Yüksek | Düşük | Düşük | Orta | Kritik | Yüksek | Orta | Zip-bomb, path traversal ve XML entity korumalı yerel ayrıştırıcı şarttır. |
| F-05 | Yerel Sürüm Anlık Görüntüleri ve Sürüm Karşılaştırma (Diff) | **ADAPT (İYİLEŞTİREREK AL)** | Aşama 3 & 6 (MVP) | Yüksek | Düşük | Düşük | Düşük | Yüksek | Yüksek | Orta | Reddit/akademik geri bildirimde yanlış pozitiflere karşı en güçlü süreç kanıtıdır. |
| F-06 | Üç Tema Sistemi (Emerald Desk Light, Obsidian Slate Dark, Scholarly Paper) | **ADAPT (İYİLEŞTİREREK AL)** | Aşama 2 (MVP) | Yüksek | Düşük | Düşük | Düşük | Yüksek | Yüksek | Düşük | Yalnızca CSS custom properties ile sıfır bakım şişkinliği; WCAG 2.2 AA doğrulamalı. |
| F-07 | Gerçek Zamanlı Çok Kullanıcılı Bulut İş Birliği (Google Docs / Tiptap Pro) | **REJECT (REDDET)** | — | Düşük (tekil araştırmacı) | Yüksek | Orta | Yüksek | Riskli | N/A | Yüksek | Local-first gizlilik ilkesini bozar ve ücretli Tiptap Pro / sunucu gerektirir. |
| F-08 | Sistem Geneli Tuş Kaydedici / Tarayıcı Eklentisi (Grammarly tarzı her uygulamada enjeksiyon) | **REJECT (REDDET)** | — | Orta | Yüksek | Orta | Yüksek | Riskli | N/A | Yüksek | Güvenlik/gizlilik endişesi yaratır; bağımsız masaüstü stüdyo odağını dağıtır. |

---

## 2. AI Dedektörü ve Analiz Görselleştirme Özellikleri

| ID | Özellik | Karar | Hedef Aşama | Kullanıcı Faydası | Maliyet | Donanım | Bakım | Güvenlik | Bilimsel Güvenilirlik | Karmaşıklık | Gerekçe |
| :--- | :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :--- |
| F-09 | Yerel İkili Dedektör Adaptörleri (`BERTurk` + `XLM-R`) & Tek Kuyruklu Lazy Loading | **ADAPT (İYİLEŞTİREREK AL)** | Aşama 4–5 (MVP) | Yüksek | Sıfır | Orta | Orta | Kritik | Orta→Yüksek | Orta | Mevcut yerel modellerle çevrim dışı çalışır; bellek boşaltma ile 16 GB RAM'de güvende kalır. |
| F-10 | Belge Güven Skoru (A) ile Metin Bölümü Dağılımının (B) Kesin Ayrımı | **ADAPT (İYİLEŞTİREREK AL)** | Aşama 5–6 (MVP) | Yüksek | Sıfır | Düşük | Düşük | Yüksek | Kritik | Düşük | Rakiplerde kullanıcıları en çok yanıltan kavram karmaşasını ortadan kaldırır. |
| F-11 | Nitelikli Düz Yazı Filtresi (Kaynakça, Alıntı, Tablo, Kod Hariç) & Minimum Kelime Kapısı | **ADOPT (AL)** | Aşama 5 (MVP) | Yüksek | Sıfır | Düşük | Düşük | Yüksek | Kritik | Düşük | Turnitin & XLM-R model kartındaki kısa metin/yapısal metin yanlış pozitiflerini engeller. |
| F-12 | Dedektörler Arası Uyuşmazlık Tespiti ve `Uncertain` / `Insufficient Text` Bandı | **ADAPT (İYİLEŞTİREREK AL)** | Aşama 5–6 (MVP) | Yüksek | Sıfır | Düşük | Düşük | Yüksek | Kritik | Düşük | Önceki testteki %0,88 vs %99,47 çelişkisinin gizlenip ortalanmasını kesin olarak engeller. |
| F-13 | Renk Körü Dostu Cümle/Paragraf Vurgulama (Yeşil/Sarı/Amber/Gri + Desen + İkon + Tooltip) | **ADAPT (İYİLEŞTİREREK AL)** | Aşama 6 (MVP) | Yüksek | Sıfır | Düşük | Düşük | Yüksek | Yüksek | Orta | GPTZero görselliğini erişilebilirlik ve metin biçimlendirmesini bozmama kuralıyla iyileştirir. |
| F-14 | Kalibrasyon Katmanı (Temperature / Platt Scaling, ECE, Brier Score) | **RESEARCH (ARAŞTIR)** | Aşama 5 & 11 | Yüksek | Sıfır | Düşük | Orta | Yüksek | Kritik | Orta | Bağımsız ≥200 örneklik pilot veri setiyle bilimsel doğrulama gerektirir; öncesinde ham etiket gösterilir. |
| F-15 | `BERTurk norm_v2` (`tr_v2_norm_1`) Ön İşleme Doğrulaması | **RESEARCH (ARAŞTIR)** | Aşama 5 | Yüksek | Sıfır | Düşük | Düşük | Yüksek | Kritik | Düşük | Yerel snapshot'ta `norm_v2` kodu yok; Aşama 5'te ampirik olarak doğrulanmalı. |
| F-16 | Gerçek Üç Sınıflı `Mixed` Olasılık Modeli | **RESEARCH / DEFER** | Aşama 11+ | Orta | Orta | Orta | Yüksek | Yüksek | Kritik | Yüksek | Mevcut modeller ikili; doğrulanmış yöntem kanıtlanana kadar sahte `Mixed %` üretilmez. |
| F-17 | Zero-Shot Çift LLM Dedektörü (Binoculars — 2×7B Model) | **REJECT (REDDET)** | — | Orta | Sıfır | Çok Yüksek | Orta | Yüksek | Yüksek (EN) | Yüksek | 16 GB RAM / 4 GB VRAM donanımında etkileşimli masaüstü kullanım için aşırı ağırdır. |
| F-18 | Otomatik AI Humanizer / Dedektör Atlatma Döngüsü | **REJECT (REDDET)** | — | Riskli | — | — | — | Riskli | Sıfır (Etik Dışı) | — | Akademik dürüstlük ve proje ilkelerine kesinlikle aykırıdır. |

---

## 3. Akademik Düzenleme ve Scientific Integrity Guard Özellikleri

| ID | Özellik | Karar | Hedef Aşama | Kullanıcı Faydası | Maliyet | Donanım | Bakım | Güvenlik | Bilimsel Güvenilirlik | Karmaşıklık | Gerekçe |
| :--- | :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :--- |
| F-19 | Deterministik Dil & Biçim Denetimi (TR/EN noktalama, boşluk, büyük/küçük `I/İ/ı/i`, tekrar, kısaltma tutarlılığı) | **ADOPT (AL)** | Aşama 7 (MVP) | Yüksek | Sıfır | Çok Düşük | Düşük | Yüksek | Çok Yüksek | Orta | Sıfır halüsinasyon, <20 ms gecikme; yerel LLM'i gereksiz işlerden kurtarır. |
| F-20 | Yerel Sözlük Tabanlı Yazım Denetimi (TR + EN Hunspell / kişisel sözlük + disiplin terimleri) | **ADAPT (İYİLEŞTİREREK AL)** | Aşama 7 (MVP) | Yüksek | Sıfır | Düşük | Orta | Yüksek | Yüksek | Orta | Java/LanguageTool gerektirmeden çevrim dışı yazım denetimi; Türkçe ekler için morfoloji sınırı test edilir. |
| F-21 | Yerel LLM Akademik Anlatım, Ton & Kelime Önerisi (`qwen3.5:4b`, `think:false`, JSON Schema) | **ADAPT (İYİLEŞTİREREK AL)** | Aşama 4 & 7 (MVP) | Yüksek | Sıfır | Yüksek (3.3 GB) | Orta | Yüksek | Orta→Yüksek (Guard ile) | Orta | Yalnızca kullanıcı isteğiyle/seçili pasajda ve Scientific Integrity Guard kapısı arkasında çalışır. |
| F-22 | **Scientific Integrity Guard** (Sayı, p-değeri, atıf, DOI, URL, olumsuzluk, nedensellik-ilişki, alt-dize ve MiniLM anlamsal koruma) | **ADOPT (AL)** | Aşama 8 (MVP) | Çok Yüksek | Sıfır | Düşük (MiniLM 470 MB) | Orta | Kritik | Kritik | Orta | Grammarly ve Qwen'in anlam bozma/halüsinasyon kusurlarını çözen temel ayırt edici katman. |
| F-23 | Etkileşimli Öneri Kartları (Orijinal vs Öneri Diff, Kategori, Açıklama, Doğrulama Uyarısı, Uygula/Reddet/Yok Say/Sözlük/Geri Al) | **ADOPT (AL)** | Aşama 7 (MVP) | Yüksek | Sıfır | Düşük | Düşük | Yüksek | Yüksek | Orta | Kullanıcı onayı olmadan tek karakter bile değiştirilmez. |
| F-24 | Bağlama Duyarlı Kelime & Akademik Alternatif Önerici (TR ek uyumlu + anlam farkı) | **ADAPT (İYİLEŞTİREREK AL)** | Aşama 7 (MVP) | Yüksek | Sıfır | Orta | Orta | Yüksek | Yüksek | Orta | Rastgele eş anlamlı değişimi yerine cümle içi bağlam ve Türkçe ek uyumu denetlenir. |
| F-25 | Otomatik Metin Üretici / Paragraf Yazıcı ("Bana literatür taraması yaz") | **REJECT (REDDET)** | — | Riskli | — | — | — | Riskli | Düşük (Etik Risk) | — | YÖK ve akademik etik ilkeleri gereği araştırmacı yerine bilimsel metin üretimi kapsam dışıdır. |
| F-26 | `deepseek-v4-pro-9b-heretic:latest` Varsayılan Akademik Motor Kullanımı | **REJECT (REDDET)** | — | Negatif | Sıfır | Çok Yüksek | Düşük | Riskli | Düşük | Düşük | Önceki testte 3,06 tok/s ile çok yavaş kalmış ve sahte kaynak üretmiştir. |

---

## 4. Kaynakça, Corpus, Benzerlik ve Performans Özellikleri

| ID | Özellik | Karar | Hedef Aşama | Kullanıcı Faydası | Maliyet | Donanım | Bakım | Güvenlik | Bilimsel Güvenilirlik | Karmaşıklık | Gerekçe |
| :--- | :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :--- |
| F-27 | APA 7 Metin İçi Atıf ↔ Kaynakça Çapraz Denetimi, DOI Biçimi, Yinelenen Kaynak & Yazar-Yıl Tutarlılığı | **ADOPT (AL)** | Aşama 9 (v1.0) | Yüksek | Sıfır | Çok Düşük | Orta | Yüksek | Çok Yüksek | Orta | Tez ve makale yazarlarının en çok zaman kaybeden mekanik kontrol ihtiyacını yerel çözer. |
| F-28 | Zotero Uyumluluğu (BibTeX / RIS / CSL-JSON Salt-Okunur İçe Aktarma & Atıf Arama) | **ADOPT (AL)** | Aşama 9 (v1.0) | Yüksek | Sıfır | Düşük | Düşük | Yüksek | Yüksek | Orta | Zotero veritabanına yazmadan güvenli standart format alışverişi sağlar. |
| F-29 | Özgün Yerel Akademik İfade Kütüphanesi (TR + EN, Bölüm Bazlı Kalıplar) | **ADAPT (İYİLEŞTİREREK AL)** | Aşama 9 (v1.0) | Yüksek | Sıfır | Çok Düşük | Düşük | Yüksek | Yüksek | Düşük | Telifli kaynaklardan kopyalamadan özgün TR/EN akademik işlev kalıpları sunar. |
| F-30 | Yerel Belgeler & Kütüphane İçi Metin/Anlamsal Benzerlik (FTS5 + SimHash + MiniLM) | **ADAPT (İYİLEŞTİREREK AL)** | Aşama 9 (v1.0) | Yüksek | Sıfır | Orta | Orta | Yüksek | Yüksek | Orta | Öz-intihal ve alıntı eksikliği denetimi; küresel Turnitin eşdeğeri iddiası olmadan. |
| F-31 | İsteğe Bağlı (Opt-in) Crossref / OpenAlex Tekil DOI/Kaynak Metadata Doğrulama | **DEFER → Aşama 9** | Aşama 9 (v1.0) | Orta-Yüksek | Sıfır | Çok Düşük | Düşük | Orta (Opt-in) | Yüksek | Düşük | Varsayılan çevrim dışı; yalnızca kullanıcı tıkladığında tekil DOI/başlık sorgular, belge yüklemez. |
| F-32 | Yapısal Tez/Makale/Öneri Kontrol Profilleri (Özet-Abstract tutarlılığı, Amaç/Yöntem/Hipotez kontrolü) | **DEFER → Aşama 9** | Aşama 9 (v1.0) | Yüksek | Sıfır | Düşük | Orta | Yüksek | Yüksek | Orta | MVP çekirdeği oturduktan sonra yüksek akademik değer katar. |
| F-33 | ONNX Runtime & INT8 Quantization Optimizasyonu | **RESEARCH (ARAŞTIR)** | Aşama 10 | Orta-Yüksek | Sıfır | RAM/Hız Kazancı | Orta | Yüksek | Kritik (Doğruluk testi şart) | Orta | Hız artışı doğruluk/kalibrasyon kaybına yol açıyorsa otomatik seçilmez. |
| F-34 | Performans Profilleri (Ekonomik / Dengeli / Yüksek Performans) & Otomatik Model Boşaltma | **ADOPT (AL)** | Aşama 4 & 10 | Yüksek | Sıfır | Koruyucu | Düşük | Yüksek | Yüksek | Düşük | 16 GB RAM ve 4 GB VRAM bütçesini korur; Dokuz Taş geliştirilirken sıfır kaynak tüketir. |
| F-35 | Milyonlarca Makale İndiren Otomatik Corpus Kazıyıcı (DergiPark/CORE/PMC toplu kazıma) | **REJECT (REDDET)** | — | Düşük | Yüksek (Disk/Bant) | Çok Yüksek | Yüksek | Riskli | Orta | Yüksek | Lisans/telif ve sunucu kullanım kuralları riski taşır; küçük, lisansı doğrulanmış veri seti yeterlidir. |
| F-36 | Tam Referans Yöneticisi (Zotero Klonu — PDF bulut senkronizasyonu, tarayıcı bağlayıcısı) | **REJECT (REDDET)** | — | Düşük (Zotero varken) | Yüksek | Orta | Yüksek | Orta | N/A | Çok Yüksek | Zotero'yu yeniden icat etmek yerine uyumluluk sağlamak çok daha verimlidir. |
| F-37 | Önceden Satın Alınmış Ücretli API Entegrasyonları (OpenAI, Anthropic, Turnitin API, Grammarly API) | **REJECT (REDDET)** | — | Negatif (Ücretli/Bulut) | Yüksek | Düşük | Orta | Riskli | N/A | Düşük | Başlangıç mimarisi ve ücretsiz/local-first kuralına kesinlikle aykırıdır. |
