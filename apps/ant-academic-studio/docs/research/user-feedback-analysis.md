# Kullanıcı Geri Bildirimleri ve Şikâyet Analizi (`docs/research/user-feedback-analysis.md`)

**Proje:** Ant Academic Studio (`apps/ant-academic-studio`)  
**Aşama:** Aşama 0 — Araştırma ve Mimari Kararlar  
**Erişim Tarihi:** 2026-12-09  

> [!IMPORTANT]
> **Epistemik Ayrım:** Bu belgedeki topluluk yorumları (`Reddit`, Türkçe forumlar/bloglar, `Trustpilot`, `Hacker News`, `Quora`, `G2`, `Capterra`) **kişisel kullanıcı deneyimleridir**; doğrulanmış bilimsel ölçüm değildir. Bilimsel literatür bulguları [academic-literature-review.md](academic-literature-review.md) dosyasında ayrı olarak incelenmiştir.

---

## 1. İncelenen Platformlar ve Erişim Şeffaflığı

| Platform / Kaynak | Kapsam | Erişim Durumu (2026-12-09) |
| :--- | :--- | :--- |
| **Reddit (`r/GradSchool`, `r/AskAcademia`, `r/PhD`, `r/academia`, `r/Grammarly`, `r/writing`, `r/LocalLLaMA`, `r/opensource`)** | Lisansüstü öğrenciler, akademisyenler, açık kaynak ve yerel LLM kullanıcıları | Web arama dizinleri üzerinden tartışma özetlerine erişildi. |
| **Ekşi Sözlük ve Türkçe Akademik Forum/Bloglar** | Türkiye'deki yüksek lisans/doktora öğrencileri ve akademisyen deneyimleri | **Kısmi Erişim Bildirimi:** `eksisozluk.com` doğrudan bot/Cloudflare koruması arkasında olduğundan doğrudan sayfa kazıması yapılmadı (anti-bot kurallarına uyuldu). Dizinlenmiş özetler ile Türkiye'deki akademik tartışma siteleri (`suslusozluk.com`, `dergipark.org.tr`, akademik tez blogları) üzerinden doğrulanan şikâyet temaları derlendi. |
| **Hacker News & Quora** | Yazılım mühendisleri, araştırmacılar ve gizlilik odaklı kullanıcılar | Web arama dizinleri üzerinden erişildi. |
| **Trustpilot, G2, Capterra** | Abonelik, faturalandırma, destek ve kullanılabilirlik yorumları | Web arama dizinleri üzerinden erişildi. |
| **GitHub Issues (`languagetool-org/languagetool`)** | Türkçe dil desteği ve yerel barındırma sorunları | Açık depo kayıtlarına arama üzerinden erişildi. |
| **Üniversite ve Kurum Rehberleri (YÖK, Vanderbilt, Stanford, MIT, Waterloo)** | Kurumsal AI tespit politikaları ve etik ilkeler | Resmî kurum yayınları ve politika özetlerine erişildi. |

---

## 2. Tekrar Eden 8 Temel Kullanıcı Şikâyeti

### Şikâyet 1 — "İyi Akademik Yazı = Yapay Zekâ" Paradoksu ve Yanlış Pozitifler
- **Gözlemlenen Platformlar:** `r/GradSchool`, `r/AskAcademia`, `r/PhD`, `r/academia`, Türkçe öğrenci forumları, Quora.
- **Kullanıcı Deneyimi:** Lisansüstü öğrenciler ve akademisyenler, tamamen kendi yazdıkları resmî, düzenli ve akademik kalıplara uygun literatür taramalarının Turnitin, GPTZero ve ZeroGPT tarafından yüksek AI yüzdeleriyle işaretlendiğini bildirmektedir. Bazı kullanıcılar AI skorunu düşürmek için metinlerini kasıtlı olarak bozmak veya amatörleştirmek zorunda kaldıklarını ifade etmektedir.
- **Ant Academic Studio Tasarım Yanıtı:**
  - AI dedektörü asla "kesin yazarlık kanıtı" olarak sunulmayacak; her raporda açık bilimsel sınırlama bildirimi yer alacak.
  - Bilimsel terminoloji, kaynakça, doğrudan alıntılar ve tablolar AI skorlamasından hariç tutulacak.
  - **Kesin kural:** Dedektör skorunu düşürmeye yönelik "humanizer" veya otomatik atlatma döngüsü kesinlikle geliştirilmeyecek.

### Şikâyet 2 — Dil Düzenleyicilerin (Grammarly vb.) AI Dedektörlerini Tetiklemesi
- **Gözlemlenen Platformlar:** `r/GradSchool`, `r/Grammarly`, `r/academia`, Türkçe akademik forumlar.
- **Kullanıcı Deneyimi:** Kullanıcılar yalnızca yazım/dilbilgisi düzeltmesi için Grammarly'nin tam cümle yeniden yazımlarını kabul ettikten sonra metinlerinin AI dedektörlerinde `%40–%100 AI` olarak işaretlendiğinden şikâyet etmektedir. Ayrıca akademik dergilerin dil aracı kullanımını beyan etme zorunluluğu belirsizlik yaratmaktadır.
- **Ant Academic Studio Tasarım Yanıtı:**
  - Varsayılan düzenleme akışı **minimum müdahale (minimal edit)** ilkesini benimser: gerçek yazım/noktalama hatasını düzeltir, cümleyi baştan yazıp yazarın sesini homojenleştirmez.
  - Her öneri açıkça etiketlenir (*Yazım/Noktalama*, *Açıklık*, *Akademik Ton*, *Kelime Önerisi*) ve yalnızca kullanıcı onayıyla uygulanır.
  - Yerel belge sürüm geçmişi (otomatik anlık görüntüler ve yerel değişiklik günlüğü) sayesinde araştırmacı kendi yazım sürecini belgeleyebilir.

### Şikâyet 3 — Bilimsel Anlamı Değiştiren ve Yazarın Sesini Silen Öneriler
- **Gözlemlenen Platformlar:** `r/PhD`, `r/AskAcademia`, `r/writing`, `r/Grammarly`.
- **Kullanıcı Deneyimi:** Genel amaçlı araçlar disiplin terimlerini yanlış yazım sanmakta, "ilişki bulunmuştur" gibi ihtiyatlı korelasyon ifadelerini nedensellik bildiren cümlelere çevirmekte, yöntem bölümündeki gerekli edilgen çatıyı zorla etken yapmaya çalışmaktadır.
- **Ant Academic Studio Tasarım Yanıtı:**
  - **Scientific Integrity Guard** her öneriyi kullanıcıya göstermeden önce denetler (sayılar, p-değerleri, atıflar, DOI, olumsuzluklar, korelasyon vs nedensellik, olasılık kipleri).
  - LLM tarafından üretilen ancak metinde gerçekten var olmayan sözcük hataları deterministik alt-dize kontrolüyle anında reddedilir.

### Şikâyet 4 — Anadili İngilizce Olmayan (ESL) ve Nöroçeşitli Yazarlara Yönelik Önyargı
- **Gözlemlenen Platformlar:** `r/GradSchool`, `r/PhD`, Hacker News, Quora.
- **Kullanıcı Deneyimi:** Anadili İngilizce olmayan (özellikle Türkçe anadilli) araştırmacılar ve düzenli/kalıplı ifade tarzına sahip nöroçeşitli yazarlar, düşük perplexity nedeniyle AI dedektörleri tarafından orantısız biçimde cezalandırıldıklarını bildirmektedir. *(Bu şikâyet ayrıca Liang vd., 2023 tarafından bağımsız olarak incelenmiştir.)*
- **Ant Academic Studio Tasarım Yanıtı:**
  - Türkçe ve İngilizce dedektörleri ayrı değerlendirilir; Aşama 11 bilimsel doğrulamasında **ESL İngilizce metinleri ayrı alt küme** olarak yanlış pozitif açısından ölçülür.
  - Yüksek belirsizlik bandı (`Uncertain`) açıkça gösterilir; düşük kanıtlı kısa metinlerde skor üretilmez.

### Şikâyet 5 — Bulut Gizliliği, Tuş Kaydı ve Yayımlanmamış Tezlerin Yüklenmesi
- **Gözlemlenen Platformlar:** Hacker News, `r/LocalLLaMA`, `r/opensource`, `r/PhD`.
- **Kullanıcı Deneyimi:** Araştırmacılar yayımlanmamış tezlerini, patent/etik kurul kapsamındaki verilerini veya katılımcı bilgilerini Grammarly, Turnitin, Paperpal veya GPTZero bulut sunucularına göndermek istememektedir. `r/LocalLLaMA` topluluğunda Ollama tabanlı yerel düzenleme iş akışlarına yoğun talep vardır ancak profesyonel akademik arayüz eksikliği görülmektedir.
- **Ant Academic Studio Tasarım Yanıtı:**
  - %100 **local-first**, hesap/bulut/telemetri yok, Ollama yalnızca `127.0.0.1`, Hugging Face modelleri yalnızca yerel çevrim dışı önbellekten (`local_files_only=True`, `trust_remote_code=False`).

### Şikâyet 6 — Abonelik Tuzakları, Agresif Upsell ve Kurumsal Erişim Duvarı
- **Gözlemlenen Platformlar:** Trustpilot (GPTZero, Grammarly), G2, Capterra, `r/Grammarly`, `r/PhD`.
- **Kullanıcı Deneyimi:** Yüksek yıllık ücretler (`$144–$500/yıl`), ücretsiz katmanların kullanılamayacak kadar dar kotaları (200 öneri veya 2.000 karakter), iptal zorlukları ve Turnitin'in bireysel araştırmacılara kapalı olması.
- **Ant Academic Studio Tasarım Yanıtı:**
  - MIT lisanslı, tamamen ücretsiz, reklamsız, kotasız ve aboneliksiz açık kaynak masaüstü yazılımı.

### Şikâyet 7 — Araçlar Arası Tutarsızlık ve Açıklanabilirlik Eksikliği
- **Gözlemlenen Platformlar:** `r/AskAcademia`, Hacker News, Türkçe akademik forumlar.
- **Kullanıcı Deneyimi:** Aynı makalenin bir araçta `%3`, diğerinde `%88 AI` çıkması ve araçların bu skoru neden ürettiğini açıklamaması kullanıcı güvenini yıkmaktadır.
- **Ant Academic Studio Tasarım Yanıtı:**
  - **Model Uyuşmazlık Göstergesi:** BERTurk ve XLM-R birbiriyle çeliştiğinde sistem bunu gizleyip ortalama almak yerine açıkça *"Dedektörler arasında belirgin uyuşmazlık tespit edildi — sonuç belirsiz"* şeklinde raporlar.
  - Belge güven skoru ile cümle/bölüm dağılımı birbirinden ayrı sunulur.

### Şikâyet 8 — Türkçe Akademik Yazım Araçlarının Yokluğu veya Yetersizliği
- **Gözlemlenen Platformlar:** Türkçe akademik forumlar, `github.com/languagetool-org/languagetool` kayıtları.
- **Kullanıcı Deneyimi:** Grammarly, Paperpal, Writefull, Trinka ve ProWritingAid'in Türkçe akademik düzenleme desteği ya hiç yoktur ya da çok kısıtlıdır; LanguageTool'un Türkçe kuralları yetersizdir ve Java kurulumu gerektirir.
- **Ant Academic Studio Tasarım Yanıtı:**
  - Türkçe (`tr-TR`) ve İngilizce (`en-US`) birinci sınıf iki dilli tasarım; Türkçe büyük/küçük harf (`I/İ/ı/i`) güvenliği, Türkçe karakter/ek duyarlı denetim ve Türkçe akademik ifade kütüphanesi.

---

## 3. Kurumsal ve Üniversite Politikalarından Çıkarımlar

- **YÖK Üretken Yapay Zekâ Etik Rehberi (Türkiye):** Üretken yapay zekâyı toptan yasaklamaz; **şeffaflık, kullanım beyanı ve yazar sorumluluğunu** merkeze alır. Yapay zekâ yazar olarak gösterilemez; hipotez, analiz yorumu ve bilimsel sorumluluk araştırmacıya aittir.
- **Vanderbilt, Northwestern, Waterloo, Curtin vb. Üniversiteler:** Kapalı kutu algoritmalar ve küçük yüzdelerde dahi toplu yanlış suçlamaya yol açan yanlış pozitif riskleri nedeniyle Turnitin AI tespit modülünü devre dışı bırakmış; süreç odaklı değerlendirme ve sürüm geçmişini teşvik etmiştir.
- **Ürün Tasarımına Doğrudan Yansıması:** Ant Academic Studio bir "öğrenci yakalama/cezalandırma dedektörü" değil; araştırmacının metnini **etik, şeffaf, bilimsel bütünlüğü koruyarak** geliştirmesine, yerel yazım geçmişini tutmasına ve yapay zekâ sinyallerini sorumlu biçimde incelemesine yardımcı olan bir akademik çalışma ortamı olacaktır.
