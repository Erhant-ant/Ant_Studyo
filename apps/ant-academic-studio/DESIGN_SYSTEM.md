# Tasarım Sistemi ve Üç Özgün Arayüz Konsepti (`DESIGN_SYSTEM.md`)

**Proje:** Ant Academic Studio (`apps/ant-academic-studio`)  
**Aşama:** Aşama 0 — Tasarım Sistemi Spesifikasyonu  
**Tarih:** 2026-12-09  

Ant Academic Studio; Grammarly'nin sakin ve odaklanmayı destekleyen çalışma yüzeyini, GPTZero'nun yüksek anlaşılırlıklı analiz görselleştirmesini, Linear ve Notion'ın keskin panel disiplinini birleştirerek **Ant Academic Studio'ya özgü, tescilli rakipleri kopyalamayan** bağımsız bir akademik masaüstü kimliği kurar.

---

## 1. Bağlayıcı Tasarım İlkeleri ve Yasaklar

### Temel İlkeler
1. **Metin Öncelikli Hiyerarşi:** Kullanıcının akademik metni ekranın mutlak odak noktasıdır; yan paneller yardımcı araçtır, rekabet etmez.
2. **Sıfır Görsel Gürültü:** İnce `1px` kenarlıklar, kontrollü boşluk ritmi (`4px` tabanlı ızgara: `4 / 8 / 12 / 16 / 24 / 32px`), yalnızca üst katman (popover, modal, komut paleti) için yumuşak gölge.
3. **Erişilebilirlik (WCAG 2.2 AA/AAA):** Normal metinde en az `4.5:1`, büyük metinde ve UI bileşen sınırlarında en az `3.0:1` kontrast; renk körlüğü için hiçbir durum yalnızca renkle ifade edilmez (renk + desen + ikon + metinsel etiket + tooltip).
4. **Biçimlendirmeyi Bozmayan Vurgular:** AI tespit renkleri ve öneri alt çizgileri ProseMirror/Tiptap dekorasyon katmanında çalışır; belgenin gerçek metin rengini veya DOCX çıktısını asla değiştirmez.

### Kesinlikle Yasak Tasarım Hataları
- Ekranı büyük gösterge kartlarıyla dolduran "admin dashboard" görünümü.
- Gereksiz renk geçişleri (gradient), aşırı yuvarlatılmış balon köşeler (`radius > 12px` yalnızca hap rozetlerde).
- Arayüz metinlerinde ve butonlarda gereksiz emoji kullanımı.
- İşlevsiz süs grafikleri veya birbirini tekrar eden istatistik kutuları.
- Düşük kontrastlı metinler (`#059669` veya `#FACC15` renginin beyaz zemin üzerinde normal gövde metni olarak kullanılması yasaktır).

---

## 2. WCAG 2.2 Matematiksel Kontrast Denetimi ve İyileştirilmiş Renk Paleti

Başlangıç paleti Python üzerinden WCAG 2.2 bağıl parlaklık formülüyle doğrulanmış ve aşağıdaki iyileştirmeler uygulanmıştır:

| Token | Başlangıç Önerisi | İyileştirilmiş Kullanım Kuralı | Ölçülen Kontrast | WCAG Seviyesi |
| :--- | :--- | :--- | :---: | :---: |
| `--brand-primary` | `#087F5B` | Beyaz zemin (`#FFFFFF`) üzerinde birincil buton dolgusu & vurgu metni | `5.00:1` | **AA Geçer** |
| `--brand-emerald` | `#059669` | Beyaz üzerinde `3.77:1` → **Yalnız büyük ikon, kenarlık, durum noktası ve dolgu aksanı** (küçük metinde kullanılmaz!) | `3.77:1` | AA-Large / UI |
| `--brand-dark` | `#065F46` | Mint zemin (`#D1FAE5`) ve beyaz zemin üzerinde yüksek kontrastlı aktif metin | `6.78:1` / `7.68:1` | **AA / AAA Geçer** |
| `--text-primary` | `#182522` | Beyaz (`#FFFFFF`) ve kırık beyaz (`#F7F9F8`) üzerinde ana metin | `15.83:1` / `14.97:1` | **AAA Geçer** |
| `--text-secondary` | `#64748B` (`4.76:1`) | **`#475569` olarak iyileştirildi** (kırık beyaz zeminde güvenli okunabilirlik) | `7.58:1` / `7.17:1` | **AAA Geçer** |
| `--ai-highlight-bg` + `--ai-text` | `#FEF9C3` + `#FACC15` | `#FACC15` asla metin rengi olmaz; vurgulu arka plan `#FEF9C3` + ana metin `#182522` + koyu kehribar etiket `#854D0E` | `14.74:1` / `6.38:1` | **AAA / AA Geçer** |
| `--mixed-bg` + `--mixed-text` | `#F59E0B` | Yumuşak amber arka plan `#FEF3C7` + koyu amber etiket `#92400E` | `6.37:1` | **AA Geçer** |
| `--error-text` | `#DC2626` (`4.83:1`) | Beyaz üzerinde metin için `#B91C1C` (`6.47:1`), vurgu çizgisi için `#DC2626` | `6.47:1` / `4.83:1` | **AA Geçer** |

---

## 3. Üç Özgün Arayüz Konsepti (Kullanıcı Onayına Sunulan Seçenekler)

Her üç konsept aynı **3 panelli mimari iskeleti** ve aynı CSS token sözleşmesini paylaşır; böylece tema değiştirme bakım maliyeti düşüktür ve kullanıcı açık, koyu ve akademik kâğıt görünümleri arasında anında geçiş yapabilir.

### Konsept 1 — **Emerald Desk** *(Varsayılan Açık Tema — Grammarly & Linear Esintili)*
- **Kimlik:** Ferah, yüksek okunabilirlikli, modern gündüz çalışma masası.
- **Yüzeyler:** Uygulama zemini `#F7F9F8`, belge kâğıdı `#FFFFFF`, sol/sağ panel `#FBFDFC`, ince kenarlık `#E2E8E6`.
- **Metin ve Vurgu:** Ana metin `#182522` (`15.83:1`), ikincil metin `#475569` (`7.58:1`), birincil vurgu `#087F5B` (`5.00:1`), yumuşak aktif seçim `#D1FAE5` + `#065F46`.
- **Karakteristik Detay:** Editör üst araç çubuğu tek ince satırda (`40px`) tutulur; odak modunda kenarlıklar kaybolur ve yalnızca sayfa tuvali kalır.

### Konsept 2 — **Obsidian Slate** *(Profesyonel Koyu Tema — Gece Çalışması)*
- **Kimlik:** Göz yormayan grafit-yeşil koyu yüzey, saf siyah (`#000000`) parlama olmadan uzun tez yazım seanslarına uygun.
- **Yüzeyler:** Uygulama zemini `#111816`, belge yüzeyi `#16201D`, yükseltilmiş panel/popover `#1D2A26`, ince kenarlık `#2A3A35`.
- **Metin ve Vurgu:** Ana metin `#E8F0ED` (`15.54:1`), ikincil metin `#9CAEA7` (`7.74:1`), birincil vurgu `#34D399` (`9.37:1`), AI sinyali metin/ikon aksanı `#FDE047` (`13.66:1`), yarı saydam AI vurgulama `rgba(250, 204, 21, 0.16)`, insan vurgusu `rgba(52, 211, 153, 0.15)`.
- **Karakteristik Detay:** Koyu modda metin vurguları doygunluğu düşürülmüş yarı saydam katmanlarla çizilir; harf kenarlarında halelenme (halation) önlenir.

### Konsept 3 — **Scholarly Paper** *(Akademik Kâğıt Teması — Uzun Okuma ve Tez Düzenleme)*
- **Kimlik:** Sıcak fildişi kâğıt dokusu, dergi/tez dizgi hissi, dikkat dağıtmayan mat botanik yeşil kontrol unsurları.
- **Yüzeyler:** Uygulama zemini `#F2EFE9`, belge kâğıdı `#FAF8F3`, panel yüzeyi `#F5F2EB`, kenarlık `#DFD9CE`.
- **Metin ve Vurgu:** Ana metin `#1E2421` (`14.88:1`), ikincil metin `#525E58` (`6.38:1`), birincil vurgu `#0A6B4E` (`6.13:1`).
- **Karakteristik Detay:** Belge alanı varsayılan olarak `Source Serif 4` (veya Tez Modunda sistem `Times New Roman` / yerel `Liberation Serif`) ile `68–74ch` ideal okuma satır genişliğinde sunulur.

---

## 4. Ana 3 Panelli Çalışma Alanı Yerleşimi

```text
+---------------------------------------------------------------------------------------------------+
| [≡] Ant Academic Studio   | [Belge1.docx*] [Tez_Bolum2.md] [+] | [Odak] [Tema] [Profil: Dengeli]  |  <- Üst Çubuk (44px)
+--------------------+---------------------------------------------+--------------------------------+
| SOL PANEL (220px)  | ORTA PANEL — AKADEMİK EDİTÖR (Esnek ≥560px) | SAĞ PANEL (340px, 280-520px)   |
| (Daraltılabilir:   |---------------------------------------------|--------------------------------|
|  48px ikon şeridi) | [B I U | H1 H2 | Alıntı | Geri/İleri | Ara] | [Genel][AI][Dil][Ton][Kelime]  |
|                    |                                             | [Bütünlük][İstatistik]         |
| + Yeni Belge       |   Belge Başlığı                             |--------------------------------|
|                    |                                             |  AI Sinyal Özeti (A vs B)      |
| ÇALIŞMA            |   İnsan sinyali yüksek cümle (açık mint)    |  [Kalibrasyon Durumu Rozeti]   |
| • Akademik Editör  |   ve alt ince düz çizgi.                    |  [Filtre: Tümü|AI|İnsan|Belir.]|
| • AI Dedektörü     |                                             |--------------------------------|
| • Dil ve Anlatım   |   AI sinyali yüksek cümle (pastel sarı)     |  [Öneri Kartı #1]              |
| • Metin Karşılaş.  |   ve alt kesikli kehribar çizgi + ikon.     |  Kategori: Akademik Anlatım    |
| • Analiz Geçmişi   |                                             |  Eski -> Yeni (Diff)           |
|                    |   Belirsiz cümle (nötr gri + noktalı alt    |  [Integrity Guard: Korundu]    |
| SON BELGELER       |   çizgi). Seçildiğinde sağ panel kartı      |  [Uygula] [Reddet] [Yok Say]   |
| • tezim_v3.docx    |   otomatik odaklar.                         |                                |
| • makale_taslak.md |                                             |                                |
|                    |                                             |                                |
| [Ayarlar]          |                                             |                                |
+--------------------+---------------------------------------------+--------------------------------+
| Kelime: 1.420 | Karakter: 10.214 | Cümle: 64 | Paragraf: 14 | Otomatik kaydedildi 14:52 | Yerel  |  <- Durum Çubuğu (28px)
+---------------------------------------------------------------------------------------------------+
```

> **Sıfır Sahte Menü Kuralı:** Sol panelde yalnızca mevcut aşamada gerçek işlevi tamamlanmış modüller görünür. Aşama 9'da gelecek *Kaynakça ve Atıflar* veya *Akademik Sözlük* tamamlanmadan sol panelde tıklanamayan/boş buton olarak yer almaz.

---

## 5. GPTZero Düzeyinde Erişilebilir AI Sinyal Görselleştirme Grameri

Renk yoğunluğu yalnızca doğrulanmış sinyal bandına göre 4 kademede değişir ve her sınıf **renk + alt çizgi deseni + ikon + metin etiketi** taşır:

| Sınıf (TR / EN) | Kademe 1–4 Arka Plan (Açık Tema) | Alt Çizgi / Kenar Deseni (Renk Körü Koruması) | İkon & Kısa Etiket |
| :--- | :--- | :--- | :--- |
| **İnsan yazımıyla uyumlu (`Human`)** | `#ECFDF5` → `#D1FAE5` → `#A7F3D0` → `#6EE7B7` (yalnız vurgulu rozette) | İnce düz zümrüt alt çizgi (`1.5px solid #087F5B`) | `CheckCircle2` — *İnsan uyumlu* |
| **AI üretimiyle uyumlu (`AI`)** | `#FEFCE8` → `#FEF9C3` → `#FEF08A` → `#FDE047` (metin daima `#182522`) | Kesikli kehribar alt çizgi (`2px dashed #A16207`) | `Sparkles` / `AlertTriangle` — *AI sinyali* |
| **Karma (`Mixed`)** | `#FFFBEB` / `#FEF3C7` (çift ton sol kenar şeridi: yeşil + sarı) | Çift çizgi amber (`2px double #B45309`) | `GitMerge` — *Karma* |
| **Belirsiz (`Uncertain`)** | `#F1F5F9` (nötr gri) | Noktalı gri alt çizgi (`2px dotted #64748B`) | `HelpCircle` — *Belirsiz / Uyuşmazlık* |
| **Analiz Edilemeyen (`Excluded / Insufficient`)** | Vurgusuz (soluk sol kenar işareti `#CBD5E1`) | Çizgisiz | `MinusCircle` — *Hariç (Alıntı/Kaynakça/Kısa)* |

### İki Ayrı Ölçümün Görsel Ayrımı (Zorunlu)
Sağ panelin **AI Tespiti** sekmesi üstte açıkça ayrılmış iki blok içerir:
1. **Blok A — Belge Düzeyi Sınıflandırma Sinyali:** Belge etiketi (`İnsan yazımıyla uyumlu` / `AI üretimiyle uyumlu` / `Karma` / `Belirsiz` / `Yetersiz Metin`), model başına bireysel skor ve kalibrasyon durumu rozeti (`Kalibre Edildi` veya `Ham Sinyal — Kalibre Edilmemiş`).
2. **Blok B — Analiz Edilen Bölüm Dağılımı:** Nitelikli düz yazı bölümlerinin oransal yığılmış çubuğu (*İnsan uyumlu %, AI sinyali %, Karma/Belirsiz %, Hariç tutulan %*).

---

## 6. Grammarly Tarzı Öneri Kartı Anatomisi

Her öneri kartı sabit, taranabilir bir düzen kullanır:
1. **Üst Satır:** Kategori rozeti (*Yazım*, *Dilbilgisi*, *Akademik Anlatım*, *Kelime Önerisi*, *Bilimsel Bütünlük*) + **Integrity Guard Rozeti** (`Anlam & Sayılar Korundu` veya `Doğrulama Uyarısı`).
2. **Değişiklik Önizlemesi (Diff):** Orijinal ifade üstü çizili kırmızı ton (`#FEE2E2` / `#991B1B`), önerilen ifade yumuşak zümrüt ton (`#D1FAE5` / `#065F46`).
3. **Kısa Akademik Gerekçe:** Değişikliğin neden önerildiği (ve kelime önerilerinde anlam farkı + Türkçe ek uyumu notu).
4. **Eylem Çubuğu:** `Uygula` (birincil), `Reddet`, `Yok Say`, `Sözlüğe Ekle` (yazım kartlarında), uygulama sonrası anlık `Geri Al` bildirimi.

---

## 7. Tipografi ve Yerel Font Paketleme Politikası

| Kullanım Alanı | Font Ailesi | Paketleme & Lisans |
| :--- | :--- | :--- |
| **Arayüz (UI)** | `Inter` (birincil) / `Manrope` (isteğe bağlı) | Yerel `.woff2` paketi — **SIL OFL 1.1** (sıfır CDN) |
| **Akademik Metin** | `Source Serif 4` | Yerel `.woff2` paketi — **SIL OFL 1.1** |
| **Tez Modu** | Sistem `Times New Roman`, yedek yerel `Liberation Serif` | `Times New Roman` tescilli olduğundan **paketlenmez** (Windows sistem fontu olarak kullanılır); metrik eşdeğeri `Liberation Serif` (**SIL OFL 1.1**) güvenli yerel yedek olarak sunulur. |
| **Teknik Veriler / DOI / İstatistik** | `JetBrains Mono` | Yerel `.woff2` paketi — **SIL OFL 1.1** (`tabular-nums` zorunlu) |

---

## 8. Klavye Kısayolları ve Responsive / DPI Matrisi

### Temel Klavye Kısayolları
- `Ctrl + K`: Komut paleti
- `Ctrl + \`: Sol paneli daralt / aç
- `Ctrl + Shift + \`: Sağ inceleme panelini daralt / aç
- `Ctrl + Shift + F`: Odak modu
- `Ctrl + N` / `Ctrl + S` / `Ctrl + F` / `Ctrl + H`: Yeni belge / Kaydet / Bul / Bul ve Değiştir
- `Ctrl + Enter`: Seçili öneriyi uygula
- `Alt + Up / Down`: Önceki / sonraki öneri veya vurgulu cümleye atla
- `Esc`: Modal / komut paleti / odak modunu kapat ve editöre dön

### Görsel Kalite ve DPI Doğrulama Matrisi (Aşama 2+)
- **Çözünürlükler:** `1366 × 768` (dizüstü alt sınırı — sol panel varsayılan daraltılabilir, editör en az `560px`), `1920 × 1080` (standart), `2560 × 1440` (geniş — editör satır genişliği `max-width: 78ch` ile ortalanır).
- **Windows DPI Ölçekleri:** `%100`, `%125`, `%150` — hiçbir sekme başlığı, öneri kartı butonu veya durum çubuğu taşmayacak; Türkçe karakterler (`ğ, ü, ş, ı, İ, ö, ç`) tüm boyutlarda net keskinlikle işlenecek.
