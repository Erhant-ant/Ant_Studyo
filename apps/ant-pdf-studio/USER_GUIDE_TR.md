# Ant PDF Studio — Kullanım Kılavuzu (Türkçe)

## 1. Genel Bakış

**Ant PDF Studio**, tamamen çevrim dışı çalışan, abonelik veya hesap gerektirmeyen, verilerinizi hiçbir sunucuya göndermeyen profesyonel bir PDF görüntüleme, belge düzenleme ve akademik araştırma platformudur.

### Arayüz Yapısı
- **Üst Menü Çubuğu:** Dosya, Düzenle, Görünüm, Ekle, Dönüştür, Araçlar, Araştırma, Güvenlik, Pencere ve Yardım menüleri ile Komut Paleti (`Ctrl+K`).
- **Sol Kenar Paneli:** Sayfa küçük resimleri, İçindekiler (TOC), Yer İmleri, Belge Arama, Yorumlar/Vurgular, Kaynak Kütüphanesi, Kelime Kartları ve Çalışma Alanları.
- **Orta Çalışma Alanı:** Çoklu sekmeli, sanallaştırılmış yüksek performanslı PDF ve belge görüntüleyici.
- **Sağ Çalışma Alanı:** Word benzeri gelişmiş metin, tablo, dipnot, kaynakça ve DOCX/PDF dışa aktarım editörü.
- **Alt Durum Çubuğu:** Sayfa bilgisi, yakınlaştırma, kelime/karakter sayısı, otomatik kaydetme durumu ve çevrim dışı göstergesi.

## 2. Belge Açma
- **Dosya → Aç** menüsünden, üst araç çubuğundan veya dosyayı doğrudan uygulama penceresine **sürükleyip bırakarak** PDF, UYAP `.udf`, DOCX, ODT, EPUB, XLSX, PPTX, Markdown, TXT, HTML, Görsel veya BibTeX/RIS/CSL-JSON dosyalarını açabilirsiniz.
- Microsoft Edge içinde herhangi bir PDF bağlantısına sağ tıklayıp **"Ant PDF Studio'da Aç"** seçeneğini kullanabilirsiniz (uzak bağlantılar indirilmeden önce mutlaka onayınız istenir).

## 3. Araştırma ve Çift Yönlü Metin Aktarımı (Temel Özellik)
1. PDF üzerinde fareyle istediğiniz metni seçin — küçük **Hızlı İşlem Menüsü** otomatik açılır.
2. **Akıllı Metin Temizleme:** PDF'den gelen kırık satır sonlarını ve satır sonunda tireyle bölünmüş kelimeleri otomatik düzeltir, Türkçe karakterleri (`ğ, ü, ş, ı, İ, ö, ç`) korur. İsterseniz **Orijinal / Temizlenmiş Karşılaştır** düğmesiyle farkı görebilir veya temizlemeyi kapatabilirsiniz.
3. **Çalışma Belgesine Aktar / Kaynak Bilgisiyle Aktar:** Seçili metni sağdaki editörde imleç konumuna, belgenin sonuna, başına, belirli bir başlığın altına veya yeni belgeye tek tıklamayla aktarır. Mevcut yazdıklarınız asla silinmez.
4. **Çift Yönlü Kaynak Bağlantısı:** Editörde aktarılmış alıntının altındaki kaynak etiketine tıkladığınızda ilgili PDF sekmesi otomatik açılır, doğru sayfaya gidilir ve orijinal metin koordinatları vurgulanır. Kaynak dosya taşınmışsa yeniden eşleştirme penceresi açılır.
5. **Alan / Tablo Yakalama:** Üst araç çubuğundan **Alan Seçimi** aracını açıp PDF üzerinde dikdörtgen çizerek yüksek kaliteli görsel veya düzenlenebilir tablo olarak sağ editöre aktarabilirsiniz.

## 4. Word Benzeri Editör ve DOCX / PDF Dışa Aktarma
- Sağ panelde başlık stilleri, yazı tipleri, renkler, tablolar, görseller, dipnotlar, otomatik İçindekiler, Kaynakça (APA 7, MLA, Chicago, Harvard, IEEE, Vancouver), sayfa düzeni (A4/A5/Letter) ve odaklanma/sayfalı görünüm modları bulunur.
- **DOCX Dışa Aktarma:** Gerçek düzenlenebilir Word belgesi (`.docx`) üretir; sayfaları resim olarak yapıştırmaz.
- **DOCX İçe Aktarma:** Mevcut `.docx` dosyalarını düzenlenebilir biçimde açar ve desteklenmeyen Word özellikleri (örn. makro, SmartArt) varsa **Dönüşüm Raporu** ile size bildirir.
- **PDF Dışa Aktarma:** Gömülü Türkçe Unicode yazı tipi (Noto Sans) ile tüm Türkçe karakterleri eksiksiz ve aranabilir biçimde PDF'ye aktarır.

## 5. Doğrudan PDF İçerik Düzenleme, UYAP `.udf`, PDF Araçları, OCR ve Güvenlik
- **Doğrudan PDF İçeriğini Düzenleme (`PDF Düzenle` / `Düzenle → PDF İçeriğini Düzenle`):** Yüklediğiniz PDF'yi DOCX'e dönüştürmeden doğrudan PDF üzerinde metin ve tablo düzenleyebilirsiniz. Üst araç çubuğundan **PDF Düzenle** düğmesine bastığınızda sayfadaki tüm metin blokları tıklanabilir hâle gelir: mevcut yazıyı değiştirin, sürükleyerek taşıyın, silin, boyut/kalın/renk ayarlayın, **+ Metin**, **+ Tablo**, **+ Görsel (PNG/JPG)** ekleyin veya **PDF Bul ve Değiştir** ile tüm belgede toplu değişiklik yapın. **PDF'ye Uygula** veya **Uygula ve İndir** dediğinizde eski metin PDF'nin gerçek içerik akışından (`/Contents` `BT..ET`/`Tj`/`TJ`) çıkarılıp Türkçe Unicode (Noto Sans) yeni metin yazılır (opak XObject veya taranmış görsel varsa kullanıcıya açıkça bildirilir).
- **UYAP `.udf` Dosya Desteği:** Adalet Bakanlığı UYAP Doküman Editörü `.udf` dosyalarını sürükleyip bırakarak veya **Dosya → Aç** ile doğrudan açabilir, tüm paragrafları, hizalamaları, stilleri ve tabloları sağdaki editörde özgürce düzenleyebilir ve **Dosya → UYAP UDF (.udf) Olarak Dışa Aktar** ile gerçek UYAP `format_id="1.8"` `.udf` olarak ya da `.pdf`, `.docx`, `.odt`, `.rtf`, `.epub`, `.html`, `.md`, `.txt` formatlarında dışa aktarabilirsiniz. Elektronik imzalı (`sign.sgn`) `.udf` dosyaları otomatik algılanır ve değişiklik yapıldığında imzasız yeni bir kopya oluşacağı konusunda uyarı gösterilir.
- **Araçlar / Dönüştür** menüsünden PDF Birleştirme, Sayfa Ayıklama/Bölme, Sayfa Döndürme/Silme/Boş Sayfa Ekleme, Sayfa Numarası, Üst/Alt Bilgi, Filigran, Görsellerden PDF oluşturma ve **Gelişmiş Sayfa Araçları** (Tek/Çift ayırma, 2-Up yan yana yerleştirme, Kitap tarama bölme, Boş/Yinelenen sayfa tespiti) işlemlerini orijinal dosyanızı bozmadan gerçekleştirebilirsiniz.
- **Genişletilmiş Formatlar (Faz 4):** `.odt` (LibreOffice) içe/dışa aktarım, DRM'siz güvenli `.epub` okuyucu ve EPUB 3 dışa aktarım, Türkçe Unicode `.rtf` dışa aktarım ve `.csv`/`.tsv` dosyalarını tek tıkla düzenlenebilir tablo olarak editöre aktarma desteklenir.
- **Araçlar → Çevrim Dışı OCR (TR / EN) ve Aranabilir PDF:** Taranmış PDF veya görselleri yerel WASM motoruyla (Türkçe, İngilizce veya karışık) tanıyabilir, düşük güvenli kelimeleri (`< %75`) gözden geçirip düzeltebilir ve orijinal görünümü koruyan görünmez metin katmanlı **Aranabilir PDF**, editör aktarımı veya **DOCX** üretebilirsiniz.
- **Araçlar → PDF Formları ve İmza / Bütünlük Mührü (Faz 7):** Mevcut AcroForm formlarını doldurun, zorunlu alanları doğrulayın, düzleştirin (salt okunur) veya CSV dışa aktarın; sıfırdan interaktif form alanları oluşturun; görsel imza veya 1 baytlık değişikliği bile matematiksel olarak yakalayan **ECDSA P-256 Kriptografik Bütünlük Mührü** üretip doğrulayın (5070 sayılı Kanun / eIDAS QES nitelikli elektronik imza yerine geçmediği açıkça belirtilir).
- **Güvenlik → Kalıcı Fiziksel Karartma (Redaksiyon) ve Hassas Veri Tarayıcı (Faz 7):** T.C. Kimlik No (resmi 11 hane algoritması), TR IBAN, e-posta, telefon, Luhn kart numarası ve özel terimleri tarayın; seçilen sayfalar yüksek çözünürlükte siyah piksel maskesiyle yeniden çizilerek alttaki metin katmanı ve metadata fiziksel olarak yok edilir ve işlem sonrası otomatik temizlik denetimi yapılır.
- **Araçlar → Toplu İşlem Kuyruğu (Faz 7):** Birden fazla PDF üzerinde duraklatılabilir/iptal edilebilir paralel işçi kuyruğu (1–4 işçi) ile toplu metadata temizleme, filigran, sayfa numarası, metin çıkarma, birleştirme veya toplu yeniden adlandırma yapıp tek ZIP paketi olarak indirin.
- **Araştırma → İsteğe Bağlı Yapay Zeka Asistanı (Faz 7):** Varsayılan olarak %100 kapalıdır. Yerel Ollama/LM Studio veya isteğe bağlı bulut sağlayıcılar (OpenAI/Gemini/Anthropic) için API anahtarınız AES-GCM-256 ile şifrelenir ve her analizden önce açık kullanıcı onayı istenir.
- **Araştırma Menüsü (Faz 6):** 13 sütunlu özelleştirilebilir **Literatür İnceleme Matrisi** (XLSX/CSV/DOCX/PDF/JSON dışa aktarım ve PDF seçiminden doğrudan hücreye aktarım), sürüklenebilir bağlantılı kartlara sahip **Görsel Araştırma Panosu** (PNG/PDF dışa aktarım), senkronize kaydırmalı **Çoklu Belge Karşılaştırma** ve izin verdiğiniz klasörlerde çalışan **Yerel Klasör Tam Metin İndeksi** mevcuttur.
- **Güvenlik** menüsünden açık PDF içindeki gizli metadata, gömülü JavaScript, ekli dosya ve harici bağlantıları denetleyebilir, metadata temizlenmiş güvenli kopya indirebilirsiniz.

## 6. Veri Güvenliği ve Yedekleme
- Tüm çalışmalarınız yerel olarak tarayıcınızın IndexedDB depolamasında otomatik kaydedilir.
- **Sürüm Geçmişi** ile eski kayıtlara dönebilir, **Çöp Kutusu** ile silinen taslakları kurtarabilirsiniz.
- Tarayıcı verisi temizlenmesine karşı **Dosya → Çalışma Alanını Yedekle (`.antstudio.zip`)** özelliğiyle tüm projenizi (isterseniz kaynak PDF'lerle birlikte) bilgisayarınıza bağımsız yedek olarak kaydedebilirsiniz.

## 7. Klavye Kısayolları
- `Ctrl+K`: Komut Paleti
- `Ctrl+O`: Dosya Aç
- `Ctrl+F`: PDF İçinde Ara
- `Ctrl+S`: Sürüm Anlık Görüntüsü Kaydet
- `Ctrl++` / `Ctrl+-` / `Ctrl+0`: Yakınlaştır / Uzaklaştır / Sıfırla
- `Sol / Sağ Ok` veya `PageUp / PageDown`: Önceki / Sonraki Sayfa
- `Esc`: Aktif iletişim kutusunu veya sunum modunu kapat
