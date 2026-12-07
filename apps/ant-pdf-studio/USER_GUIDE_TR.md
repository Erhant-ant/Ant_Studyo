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
- **Dosya → Aç** menüsünden, üst araç çubuğundan veya dosyayı doğrudan uygulama penceresine **sürükleyip bırakarak** PDF, DOCX, Markdown, TXT, HTML, Görsel veya BibTeX/RIS/CSL-JSON dosyalarını açabilirsiniz.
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

## 5. PDF Araçları, Çevrim Dışı OCR ve Güvenlik
- **Araçlar / Dönüştür** menüsünden PDF Birleştirme, Sayfa Ayıklama/Bölme, Sayfa Döndürme/Silme/Boş Sayfa Ekleme, Sayfa Numarası, Üst/Alt Bilgi, Filigran ve Görsellerden PDF oluşturma işlemlerini orijinal dosyanızı bozmadan gerçekleştirebilirsiniz.
- **Araçlar → Çevrim Dışı OCR (TR / EN) ve Aranabilir PDF:** Taranmış PDF veya görselleri yerel WASM motoruyla (Türkçe, İngilizce veya karışık) tanıyabilir, düşük güvenli kelimeleri (`< %75`) gözden geçirip düzeltebilir ve orijinal görünümü koruyan görünmez metin katmanlı **Aranabilir PDF**, editör aktarımı veya **DOCX** üretebilirsiniz.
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
