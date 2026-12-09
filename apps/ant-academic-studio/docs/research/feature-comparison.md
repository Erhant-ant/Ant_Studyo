# Özellik Karşılaştırma Matrisi (`docs/research/feature-comparison.md`)

**Proje:** Ant Academic Studio (`apps/ant-academic-studio`)  
**Aşama:** Aşama 0 — Araştırma ve Mimari Kararlar  
**Tarih:** 2026-12-09  

Bu belge, önde gelen AI dedektörlerinin, akademik yazım düzenleyicilerinin ve araştırma araçlarının temel yeteneklerini **Ant Academic Studio** hedef mimarisiyle yan yana karşılaştırır.

*Gösterge: `✓` Tam/yerleşik destek • `◐` Kısmi/sınırlı/ücretli ek katman • `✗` Yok • `🎯` Ant Academic Studio hedefi (MVP = `v0.1`, Gelişmiş = `v1.0`)*

---

## 1. AI Tespit Sistemleri Karşılaştırması

| Özellik | GPTZero Premium | Turnitin / iThenticate | Pangram | Scribbr AI | ZeroGPT | **Ant Academic Studio (Hedef)** |
| :--- | :---: | :---: | :---: | :---: | :---: | :--- |
| %100 Yerel / Çevrim Dışı Çalışma | ✗ | ✗ | ✗ | ✗ | ✗ | **🎯 Evet (MVP — Aşama 4–5)** |
| Ücretsiz & Aboneliksiz | ✗ | ✗ | ✗ | ✗ | ◐ | **🎯 Evet (MIT, sıfır abonelik)** |
| Belge Güven Skoru ≠ Bölüm Dağılımı Ayrımı | ◐ | ✗ | ◐ | ✗ | ✗ | **🎯 Evet (Zorunlu şeffaflık — Aşama 6)** |
| Cümle / Paragraf Renk Vurgulama | ✓ | ✓ | ✓ | ✓ | ✓ | **🎯 Evet (Yeşil/Sarı/Amber/Gri + Desen)** |
| Renk Körü Dostu (İkon + Desen + Etiket) | ◐ | ◐ | ◐ | ✗ | ✗ | **🎯 Evet (WCAG 2.2 AA — Aşama 6)** |
| Minimum Metin Uzunluğu Kapısı | ✓ | ✓ (300+) | ✓ | ◐ | ✗ | **🎯 Evet (`Insufficient Text` kapısı)** |
| Kaynakça / Alıntı / Tablo Ayıklama | ◐ | ✓ | ◐ | ◐ | ✗ | **🎯 Evet (Nitelikli düz yazı filtresi)** |
| Dedektörler Arası Uyuşmazlık Gösterimi | ✗ | ✗ | ✗ | ✗ | ✗ | **🎯 Evet (BERTurk vs XLM-R açık uyuşmazlık)** |
| Türkçe Akademik Odaklı Yerel Model | ◐ | ◐ | ◐ | ✗ | ◐ | **🎯 Evet (BERTurk + XLM-R ayrı değerlendirme)** |
| Kalibrasyon Şeffaflığı (Ham vs Kalibre) | ✗ | ✗ | ◐ | ✗ | ✗ | **🎯 Evet (ECE / Brier / Temp Scaling)** |
| Küresel Kapalı İntihal Veri Tabanı | ◐ | ✓ | ◐ | ✓ | ✗ | **✗ Kapsam Dışı (Sadece yerel benzerlik)** |
| Kesin Kanıt İddiası Olmadan Etik Uyarı | ◐ | ✓ | ◐ | ◐ | ✗ | **🎯 Evet (Her raporda sabit uyarı)** |

---

## 2. Akademik Yazım ve Dil Düzenleme Karşılaştırması

| Özellik | Grammarly Pro | Paperpal Prime | Writefull | Trinka AI | LanguageTool | ProWritingAid | **Ant Academic Studio (Hedef)** |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :--- |
| %100 Yerel / Sıfır Bulut Yükleme | ✗ | ✗ | ✗ | ✗ | ◐ (Java) | ✗ | **🎯 Evet (MVP)** |
| Türkçe Akademik Dil Desteği | ✗ | ✗ | ✗ | ✗ | ◐ (Zayıf) | ✗ | **🎯 Evet (Birinci sınıf TR + EN)** |
| İngilizce Akademik Dil Desteği | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | **🎯 Evet (MVP)** |
| Yazım, Noktalama, Tekrar, Boşluk | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | **🎯 Evet (Deterministik + yerel)** |
| Akademik Ton ve Anlatım İncelemesi | ✓ | ✓ | ✓ | ✓ | ◐ | ✓ | **🎯 Evet (MVP — Aşama 7)** |
| Bağlama Duyarlı Kelime Önerisi | ✓ | ✓ | ✓ | ✓ | ◐ | ✓ | **🎯 Evet (TR ek uyumu + anlam farkı)** |
| **Scientific Integrity Guard (Atıf/Sayı/İddia Koruma)** | ✗ | ◐ | ◐ | ◐ | ✗ | ✗ | **🎯 Evet (MVP — Aşama 8, temel farkımız)** |
| Halüsinasyonlu Hata Önerisi Engelleme | ◐ | ◐ | ◐ | ◐ | ✓ (Kural) | ✓ (Kural) | **🎯 Evet (Alt-dize doğrulama kapısı)** |
| Öneri Kartı (Uygula/Reddet/Yok Say/Sözlük/Geri Al) | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | **🎯 Evet (MVP — Aşama 7)** |
| Yazım İstatistikleri ve Okunabilirlik | ✓ | ◐ | ✗ | ◐ | ✗ | ✓ | **🎯 Evet (MVP — Aşama 3 & 7)** |
| Otomatik "AI Humanizer" / Dedektör Atlatıcı | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ | **✗ Kesinlikle Yasak** |

---

## 3. Akademik Kaynak, Corpus ve Masaüstü Çalışma Alanı Karşılaştırması

| Özellik | Zotero | Scribbr | Paperpal | Obsidian | MS Word | **Ant Academic Studio (Hedef)** |
| :--- | :---: | :---: | :---: | :---: | :---: | :--- |
| Yerel Masaüstü Editör + Sekmeler | ✗ | ✗ | ✗ | ✓ | ✓ | **🎯 Evet (Tauri 2 + Tiptap — Aşama 3)** |
| Odak Modu + Tam Ekran + Klavye Paleti | ✗ | ✗ | ✗ | ✓ | ◐ | **🎯 Evet (`Ctrl+K`, `Ctrl+\` — Aşama 2–3)** |
| Yerel Sürüm Geçmişi & Sürüm Karşılaştırma | ✗ | ✗ | ✗ | ◐ | ✓ | **🎯 Evet (SQLite anlık görüntü — Aşama 3 & 6)** |
| DOCX / Markdown / TXT İçe ve Dışa Aktarma | ✗ | ✗ | ✓ | ◐ | ✓ | **🎯 Evet (Güvenli ayrıştırıcı — Aşama 3)** |
| APA 7 Atıf ↔ Kaynakça Çapraz Denetimi | ◐ | ✓ | ✓ | ✗ | ✗ | **🎯 Evet (Gelişmiş — Aşama 9)** |
| BibTeX / RIS / CSL-JSON (Zotero Uyumluluğu) | ✓ | ◐ | ◐ | ◐ | ✗ | **🎯 Evet (Salt okunur aktarım — Aşama 9)** |
| İsteğe Bağlı (Opt-in) Crossref / OpenAlex DOI Doğrulama | ✓ | ✗ | ◐ | ✗ | ✗ | **🎯 Evet (Varsayılan kapalı — Aşama 9)** |
| Özgün Yerel Akademik İfade Kütüphanesi (TR+EN) | ✗ | ◐ | ◐ | ✗ | ✗ | **🎯 Evet (Telifsiz kalıplar — Aşama 9)** |
| Yerel Belgeler Arası Anlamsal/Metinsel Benzerlik | ✗ | ✗ | ✗ | ✗ | ✗ | **🎯 Evet (MiniLM + FTS5 — Aşama 9)** |
