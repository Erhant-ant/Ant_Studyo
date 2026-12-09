# Rakip Analizi (`docs/research/competitor-analysis.md`)

**Proje:** Ant Academic Studio (`apps/ant-academic-studio`)  
**Aşama:** Aşama 0 — Araştırma ve Mimari Kararlar  
**Erişim ve Derleme Tarihi:** 2026-12-09  
**Epistemik Sınır:** Bu raporda **şirket/pazarlama iddiaları** (`[Satıcı İddiası]`), **bağımsız akademik araştırmalar** (`[Bağımsız Araştırma]`) ve **topluluk/kullanıcı deneyimleri** (`[Kullanıcı Deneyimi]`) birbirinden kesin olarak ayrılmıştır. Ücretli planlar satın alınmamış, kapalı kaynaklı algoritmalara veya erişim duvarı arkasındaki kurumsal portallara erişilmemiştir.

---

## 1. Yönetici Özeti

Mevcut akademik yazım ve yapay zekâ tespit pazarı dört parçalı bir yapıdadır:

1. **AI Tespit Araçları (GPTZero, Turnitin/iThenticate, Pangram, Scribbr, Copyleaks, Originality.ai, Winston AI, Sapling, ZeroGPT, QuillBot):** Yüksek abonelik ücretleri veya yalnızca kurumsal erişim, kapalı kutu skorlama, anadili İngilizce olmayan (ESL) ve resmi akademik üslup kullanan yazarlarda yanlış pozitif riski, Türkçe akademik metinlerde yetersiz doğrulama ve buluta belge yükleme zorunluluğu en büyük kusurlardır.
2. **Akademik Dil ve Yazım Düzenleyiciler (Grammarly Pro, Paperpal Prime, Writefull, Trinka AI, LanguageTool Premium, ProWritingAid, QuillBot, DeepL Write, Wordvice AI, Hemingway, Microsoft Editor):** Çoğu araç İngilizce merkezlidir; Türkçe sondan eklemeli (agglutinative) morfoloji desteği zayıftır. Genel amaçlı araçlar (Grammarly, QuillBot) akademik metinlerde terminolojiyi bozmakta, bilimsel kesinlik derecesini kaydırmakta ve aşırı standartlaştırılmış yeniden yazımlar nedeniyle AI dedektörlerinde yanlış pozitifleri tetiklemektedir.
3. **Akademik Araştırma ve Kaynakça Yönetimi (Zotero, Mendeley, ResearchRabbit, Elicit, Scite, Consensus, Semantic Scholar, Scholarcy, Manchester Academic Phrasebank):** Zotero açık kaynaklı yerel referans yönetiminde açık ara standarttır; yeniden icat etmek yerine BibTeX/RIS/CSL-JSON üzerinden tam uyumluluk kurmak en rasyonel yaklaşımdır.
4. **Arayüz ve UX Referansları (Grammarly, GPTZero, Notion, Linear, Obsidian, Raycast, Microsoft Word):** En yüksek kullanıcı memnuniyeti; klavye öncelikli çalışma (`Ctrl+K`, daraltılabilir yan paneller), sakin ve okunabilir belge yüzeyi, görsel gürültüsü düşük inceleme kartları ve yerel sürüm geçmişi sunan tasarımlarda gözlemlenmektedir.

---

## 2. Grup A — AI Tespit Sistemleri

### 2.1 GPTZero

- **Ücretsiz ve Ücretli Özellikler:**
  - *Ücretsiz (`$0/ay`):* Aylık ~10.000 kelime kotası, tarama başına ~10.000 karakter sınırı, temel AI tespiti ve sınırlı gelişmiş cümle vurgulama denemesi `[Satıcı İddiası]`.
  - *Essential / Premium (`~$12.99/ay` yıllık veya `~$23.99/ay` aylık):* Aylık 300.000 kelime, tarama başına 50.000 karakter, 50 dosyaya kadar toplu yükleme, cümle düzeyinde gelişmiş vurgulama (Advanced AI Scan), temel dilbilgisi/yazım geri bildirimi ve AI kelime dağarcığı vurguları `[Satıcı İddiası]`.
  - *Professional / Team (`~$24.99/ay` yıllık veya `~$45.99/ay` aylık):* 500.000+ kelime, 150.000 karakter tarama, 250 toplu dosya, intihal taraması, sayfa bazlı tarama, LMS (Canvas, Google Classroom) ve API entegrasyonu `[Satıcı İddiası]`.
- **En Başarılı Özellikleri:** Üçlü sınıflandırma yaklaşımı (Human / AI / Mixed), cümle ve pasaj bazlı renkli görselleştirme, okunabilir analiz arayüzü ve yazım geçmişi uzantısı (Origin) `[Satıcı İddiası]`.
- **Başarısız Özellikleri / Tekrar Eden Şikâyetler:** Trustpilot ve Reddit'te agresif otomatik yenileme, deneme aboneliği iptal zorlukları, hızlı tükenen kelime/karakter kotaları ve akademik/ESL metinlerde yanlış pozitifler tekrar eden şikâyetlerdir `[Kullanıcı Deneyimi]`.
- **Hatalı AI Tespitleri ve Akademik Risk:** Standartlaştırılmış akademik İngilizce ve Grammarly ile düzeltilmiş metinlerde yanlış pozitif bildirimleri mevcuttur `[Kullanıcı Deneyimi]`; bağımsız literatürde tek başına kanıt olamayacağı vurgulanmaktadır `[Bağımsız Araştırma]`.
- **Türkçe / İngilizce Desteği:** İngilizce odakli güçlü modelleme; Türkçe akademik literatür için doğrulanmış bağımsız açık kıyaslama sınırlıdır.
- **Hız, Gizlilik ve Veri Saklama:** Bulut API tabanlıdır; belge metni sunuculara gönderilir. Hassas/yayımlanmamış tezler için gizlilik bariyeri oluşturur.
- **Donanımımızda Yerel Uygulanabilirlik:** GPTZero'nun kendi kapalı ağırlıkları ve bulut kümesi taklit edilemez; ancak **cümle/paragraf renklendirme UX'i, belge güven skoru ile bölüm dağılımı ayrımı, belirsiz bant ve model uyuşmazlık şeffaflığı** yerel modellerimizle (`BERTurk` + `XLM-R`) uygulanabilir.
- **Özellik Karar Özeti:** Görsel analiz UX'i ve üç bantlı/renk körü dostu cümle vurgulaması → **ADAPT (İYİLEŞTİREREK AL)**; kalibre edilmemiş sahte `Mixed` olasılığı ve bulut taraması → **REJECT (REDDET)**.

### 2.2 Turnitin ve iThenticate 2.0

- **Ücretsiz ve Ücretli Özellikler:** Yalnızca B2B/kurumsal abonelik (üniversiteler, dergiler, yayıncılar). Bireysel öğrenci veya bağımsız araştırmacı aboneliği yoktur (iThenticate tekil makale başına yüksek ücretlidir) `[Satıcı İddiası]`.
- **En Başarılı Özellikleri:**
  - **%20 Eşiği ve Yıldız (`*`) Kuralı:** Turnitin, %1–19 aralığında yanlış pozitif oranının yükseldiğini kendi testlerinde görerek bu aralıkta sayısal yüzde yerine `*` işareti göstermeye başlamıştır `[Satıcı İddiası]`.
  - **Nitelikli Metin Filtresi (Qualifying Prose):** En az 300 kelime uzun form düz yazı şartı; şiir, kod, madde listesi, tablo ve kaynakçayı AI puanlaması dışında bırakma `[Satıcı İddiası]`.
  - **iThenticate Flags Panel:** Gizli karakter ve karakter takası (homoglyph/manipülasyon) tespiti `[Satıcı İddiası]`.
- **Başarısız Özellikleri / Şikâyetler:** Kapalı kutu algoritma, bireysel erişimsizlik, kurum içi depoya öğrenci ödevlerinin kaydedilmesine dair telif/gizlilik endişeleri ve yanlış suçlamalar nedeniyle Vanderbilt, Northwestern, Waterloo, Curtin gibi üniversitelerin AI modülünü devre dışı bırakması `[Bağımsız Araştırma]` `[Kullanıcı Deneyimi]`.
- **Lisans / Telif ve Donanım Uygulanabilirliği:** Kapalı yayıncı arşivine dayalı küresel intihal veri tabanı yerel uygulamamızda **uygulanamaz** ve böyle bir iddia kesinlikle yapılmayacaktır. Ancak **minimum kelime eşiği, kaynakça/tablo/alıntı hariç tutma, düşük skorda belirsizlik uyarısı ve gizli karakter/homoglyph güvenlik taraması** yerel olarak yüksek değerle uygulanabilir.
- **Özellik Karar Özeti:** Nitelikli düz yazı filtresi, minimum kelime kapısı, düşük güven uyarısı ve homoglyph kontrolü → **ADOPT / ADAPT**; küresel kapalı intihal veri tabanı iddiası → **REJECT**.

### 2.3 Pangram

- **Ücretsiz ve Ücretli Özellikler:** Ücretsiz planda günlük sınırlı kredi (~2.000 kelime/gün); Individual (~$15–20/ay, 300K kelime), Pro (~$45–65/ay, 1.5M kelime), API (100 kelime başına ~$0.05) ve Enterprise `[Satıcı İddiası]`.
- **En Başarılı Özellikleri:** Bağımsız akademik çalışmalarda (Jabarian & Imas, UChicago/NBER; Van Vlasselaer vd., 2026 *Int. J. Educ. Integrity*) test edilen ticari dedektörler arasında en düşük yanlış pozitif ve en yüksek karma/insanlaştırılmış metin tespit performansını göstermiştir `[Bağımsız Araştırma]`.
- **Sınırlamalar:** 50–150 kelimenin altındaki kısa metinlerde, şiirde ve ağır makine çevirilerinde doğruluk düşer `[Bağımsız Araştırma]` `[Satıcı İddiası]`. Bulut tabanlı ve kapalı kaynaklıdır.
- **Donanım Uygulanabilirliği:** Kapalı ticari model yerel olarak kopyalanamaz. Ancak **aşırı düşük yanlış pozitif hedefi (FPR-first kalibrasyon), belge-düzeyi/bölüm-düzeyi ayrımı ve zorlu out-of-distribution (OOD) değerlendirme metodolojisi** Aşama 5 ve Aşama 11 deney protokolümüze doğrudan uyarlanacaktır.

### 2.4 Scribbr AI Detector, Copyleaks, Originality.ai, Winston AI, Sapling, ZeroGPT, QuillBot AI Detector

| Ürün | Fiyatlandırma Modeli | Güçlü Yönü | Temel Kusuru / Şikâyeti | Türkçe & Akademik Uygunluk | Karar / Çıkarım |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Scribbr AI Detector** | Ücretsiz sınırlı + belge başı ücretli paket (~$19.95+) | Akademik bağlamda kullanıcı dostu arayüz, Turnitin ortaklı intihal kontrolü `[Satıcı İddiası]` | Tam tezlerde yüksek maliyet; İngilizce odaklı | Türkçe desteği sınırlı | Akademik rapor dili → **ADAPT**; ücretli/bulut intihal → **REJECT** |
| **Copyleaks** | Abonelik (~$9–10+/ay) & Kurumsal API | Geniş çok dilli destek, kod tespiti, LMS `[Satıcı İddiası]` | Yoğun insan düzenlemeli AI metinde değişkenlik; bulut bağımlılığı | Çok dilli ancak kapalı kutu | Çok dilli ayrıştırma ilkesi → **ADAPT** |
| **Originality.ai** | Kredi bazlı ($0.01/100 kelime) veya ~$14.95/ay | SEO/web yayıncıları için agresif tarama, okunabilirlik metrikleri | Resmi insan akademik metinlerinde agresif yanlış pozitif eğilimi `[Kullanıcı Deneyimi]` | İngilizce/SEO ağırlıklı | Agresif eşikleme → **REJECT** (Akademide düşük FPR şarttır) |
| **Winston AI** | Sınırlı ücretsiz; ~$12+/ay | Görsel/PDF OCR ile tarama, okunabilirlik raporu | Bulut bağımlı, akademik atıf/kaynakça ayrımı zayıf | İngilizce/Avrupa dilleri ağırlıklı | PDF/DOCX metin çıkarma ve okunabilirlik → **ADAPT** |
| **Sapling** | Ücretsiz (~2.000 karakter); ~$25/ay | Hızlı kısa metin taraması | Karma ve uzun akademik metinlerde düşük doğruluk `[Bağımsız Araştırma]` | Düşük | Kısa metinde sahte kesinlik → **REJECT** |
| **ZeroGPT** | Geniş ücretsiz kota; ~$10/ay | Hızlı kopyala-yapıştır erişimi | Reddit ve akademik forumlarda en sık "rastgele/aşırı yanlış pozitif" eleştirisi alan araçlardan biri `[Kullanıcı Deneyimi]` | Türkçe'de yüksek yanlış pozitif | Ham kalibresiz yüzde sunumu → **REJECT** |
| **QuillBot AI Detector** | Ücretsiz dedektör + ~$9.95–19.95/ay yazım paketi | Ücretsiz erişilebilir temel kontrol | Yeniden yazım/parafraz karşısında kırılgan; parafraz aracıyla çıkar çatışması | Sınırlı | Aynı üründe "humanizer/dedektör atlatıcı" sunma → **REJECT** |

---

## 3. Grup B — Akademik Yazım ve Dil Düzenleme Araçları

### 3.1 Grammarly Pro

- **Ücretsiz vs Pro:** Ücretsiz sürüm temel yazım/dilbilgisi ve 100 AI istemi sunar. Pro (`$12/ay` yıllık veya `$30/ay` aylık) tam cümle yeniden yazımı, ton ayarı, intihal/AI tespiti, atıf biçimlendirme (APA/MLA/Chicago), Grammarly Authorship ve 2.000 AI istemi içerir `[Satıcı İddiası]`.
- **En Başarılı Özellikleri:** Sade, ferah ve düşük bilişsel yüklü yan panel inceleme akışı; renk kodlu kategori kartları (Doğruluk, Açıklık, Etkileşim, Üslup); tek tıkla Uygula / Yok Say / Kişisel Sözlüğe Ekle etkileşimi.
- **Tekrar Eden Şikâyetler (`r/Grammarly`, `r/GradSchool`, `r/writing`, Hacker News):**
  1. **Akademik anlamı ve yazar sesini bozma:** Teknik terimleri basitleştirme, gerekli edilgen/ihtiyatlı akademik ifadeleri aşırı kesin etken yapılara çevirme `[Kullanıcı Deneyimi]`.
  2. **AI dedektörü yanlış pozitif tetiklemesi:** Grammarly'nin tüm cümle yeniden yazımlarını kabul eden öğrencilerin Turnitin/GPTZero'da AI olarak işaretlenmesi `[Kullanıcı Deneyimi]`.
  3. **Gizlilik ve tuş kaydı endişesi:** Tüm yazılan metnin bulut sunuculara iletilmesi `[Kullanıcı Deneyimi]`.
  4. **Agresif ücretli sürüm yönlendirmeleri (upsell)** ve **Türkçe dil desteğinin olmaması**.
- **Karar Özeti:** İnceleme kartı UX'i, kategori filtreleri, kişisel sözlük ve yazım geçmişi (Authorship şeffaflığı) → **ADAPT (İYİLEŞTİREREK AL)**; bulut keylogger mimarisi ve anlam bozan agresif yeniden yazımlar → **REJECT (REDDET)**.

### 3.2 Paperpal Prime, Writefull, Trinka AI, Wordvice AI

| Ürün | Odak ve Fiyat | En Güçlü Akademik Özellik | Kusurlar ve Sınırlamalar | Türkçe Desteği | Gizlilik | Karar |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Paperpal Prime** | Makale yazımı & dergi gönderimi; Prime ~$12–25/ay, Pro ~$59/ay `[Satıcı İddiası]` | Dergi gönderim öncesi teknik kontrol (submission readiness), akademik dil düzeltme, Word/Overleaf eklentisi | Ücretsiz planda sert kota (~200 öneri/ay); buluta tam belge yükleme; bazı öneriler bağlam dışı | Arayüz/çeviri desteği sınırlı, ana motor İngilizce | ISO 27001, eğitimde kullanmama beyanı `[Satıcı İddiası]` | Yapısal makale/tez kontrol listesi & akademik ton profili → **ADAPT** |
| **Writefull** | Bilimsel makaleler (Word/Overleaf); ücretli abonelik | Hakemli bilimsel literatür üzerinde eğitilmiş akademik kalıp önerileri, Language Search, Cite kontrolü `[Satıcı İddiası]` | Yalnızca İngilizce odaklı; kapalı bulut servisi | Yok | Eğitimde kullanmama beyanı, AB veri koruması `[Satıcı İddiası]` | Yerel akademik ifade rehberi & dil kalıbı desteği → **ADAPT** |
| **Trinka AI** | Teknik/tıp/mühendislik; ~$48–80/yıl, Confidential ~$125–500/yıl `[Satıcı İddiası]` | Disiplin bazlı yazım kuralları (APA/AMA/IEEE), teknik yazım tutarlılığı, kısaltma/birim kontrolü | Bulut bağımlılığı; gizli belge planının pahalı olması | Yok | SOC 2 Type 2; Confidential planda anlık silme `[Satıcı İddiası]` | Disiplin profili, tutarlı kısaltma/terminoloji kontrolü → **ADOPT / ADAPT** |
| **Wordvice AI** | Hızlı akademik düzeltme; ~$9.95/ay yıllık `[Satıcı İddiası]` | Düzenleme yoğunluğu modları (Light / Standard / Intensive / Concise) | Yoğun modda anlam kayması riski; bulut bağımlı | Sınırlı çeviri/genel destek | Standart şifreleme | Düzenleme yoğunluğu ayarı (yalnızca Scientific Integrity Guard ile) → **ADAPT** |

### 3.3 LanguageTool Premium, ProWritingAid, QuillBot, DeepL Write, Hemingway Editor, Microsoft Editor

- **LanguageTool (`github.com/languagetool-org/languagetool`):** Açık kaynak çekirdek (LGPL-2.1), yerel sunucu barındırma olanağı, gizlilik dostu. **Kritik teknik bulgu:** Java 11/17+ çalışma zamanı gerektirir (mevcut Windows bilgisayarımızda Java kurulu değildir), yüksek RAM tüketir ve **Türkçe desteği tarihsel olarak çok zayıftır** (temel tagger; gelişmiş Türkçe denetimi hâlâ Zemberek entegrasyon önerisi aşamasındadır). → Java/LanguageTool başlangıç mimarisi için **REJECT (REDDET)**; kural tabanlı deterministik denetim mimarisi fikri → **ADAPT**.
- **ProWritingAid (`prowritingaid.com/features/writing-reports`):** 20+ yapılandırılmış yazım raporu (cümle uzunluğu çeşitliliği, yapışkan cümleler, tekrarlanan kelimeler, geçiş ifadeleri, okunabilirlik) ve tek seferlik ömür boyu lisans seçeneği `[Satıcı İddiası]`. Uzun kurgusal metinlere ağırlık verir, Türkçe desteği yoktur. → **Akademik istatistik ve okunabilirlik raporları (cümle uzunluğu dağılımı, tekrar analizi, geçiş sözcükleri)** → **ADAPT**.
- **DeepL Write:** Akıcı cümle alternatifleri ve ton ayarı açısından İngilizce/Almanca'da çok beğenilir; Türkçe desteği yok, bulut tabanlıdır. → Cümle alternatifi + anlam farkı açıklaması yaklaşımı (yerel Qwen + Integrity Guard ile) → **ADAPT**.
- **Hemingway Editor:** Aşırı uzun/karmaşık cümleler, edilgen çatı ve zayıf belirteçler için anında görsel renklendirme. **Akademik uyarı:** Akademik metinlerde edilgen çatı (özellikle Yöntem bölümünde) her zaman hata değildir; bu nedenle Hemingway'in kör edilgen çatı uyarısı yerine **bağlama duyarlı etken/edilgen önerisi** uygulanmalıdır → **ADAPT**.
- **QuillBot Premium & Microsoft Editor:** QuillBot parafraz odaklıdır ve dedektör atlatma kullanımına kaymaktadır (bizim ilkelerimizle çelişir → **REJECT**). Microsoft Editor yerel Office entegrasyonu sunar ancak akademik bütünlük ve şeffaf yerel AI kontrolü sağlamaz → Temel yazım/noktalama hızı beklentisi referans alınır.

---

## 4. Grup C — Akademik Araştırma ve Kaynak Yönetimi

| Ürün | Lisans / Fiyat | Güçlü Yönü | Ant Academic Studio İçin Stratejik Karar |
| :--- | :--- | :--- | :--- |
| **Zotero** | Açık Kaynak (AGPLv3) / Ücretsiz (300 MB bulut, yerel sınırsız) | Endüstri standardı yerel referans yöneticisi, BibTeX/RIS/CSL-JSON, zengin eklenti ekosistemi | **ADAPT (Uyumluluk):** Zotero'yu yeniden yazma; yerel BibTeX / RIS / CSL-JSON içe-dışa aktarma ve salt-okunur entegrasyon sağla. Zotero SQLite veritabanına asla doğrudan yazma. |
| **Mendeley** | Kapalı kaynak (Elsevier) / Freemium | PDF not alma, temel kaynakça | **REJECT:** Kapalı ekosistem, Elsevier bağımlılığı; BibTeX/RIS aktarımı zaten yeterli. |
| **Scribbr (Kaynakça & APA 7)** | Ücretsiz atıf üretici + ücretli düzeltme/intihal | Net APA 7 rehberleri, metin içi atıf-kaynakça tutarlılığı | **ADOPT / ADAPT:** Yerel APA 7 biçim denetleyici, metin içi atıf ↔ kaynakça çapraz eşleştirme, DOI formatı ve yinelenen kaynak tespiti. |
| **Semantic Scholar / OpenAlex / Crossref** | Ücretsiz / Açık Veri (OpenAlex CC0, Crossref açık metadata) | Gerçek DOI/yazar/yıl doğrulaması, yasal açık metadata | **ADAPT (İsteğe Bağlı / Opt-in, Aşama 9):** Varsayılan kapalı; kullanıcı tekil DOI doğrulama istediğinde yalnızca DOI/başlık sorgusu gönderir (tam belge asla gönderilmez). |
| **Scite / Consensus / Elicit / ResearchRabbit / Scholarcy** | Çoğunlukla kapalı SaaS ($10–$39/ay) | Literatür keşfi, atıf bağlamı (destekleyen/çelişen), sistematik özetleme | **DEFER / REJECT:** Büyük harici literatür indeksleri ve bulut LLM altyapısı gerektirir; yerel yazım stüdyosunun ilk sürüm kapsamı dışındadır. |
| **Manchester Academic Phrasebank** | Ücretsiz web erişimi, **telifli içerik (açık kaynak değil)** | Akademik bölüm bazlı işlevsel kalıp örnekleri (Amaç, Yöntem, Bulgular, Tartışma) | **ADAPT (Telifsiz Özgün Tasarım):** Manchester metinlerini kopyalama (telif ihlali riski!); Türkçe ve İngilizce için tamamen özgün, genel akademik işlev kalıpları kütüphanesi geliştir. |

---

## 5. Grup D — Arayüz ve Kullanıcı Deneyimi (UX) Referansları

| Referans Ürün | Örnek Alınacak Özgün UX İlkesi | Kaçınılacak Kusur |
| :--- | :--- | :--- |
| **Grammarly** | Sade beyaz yazım yüzeyi, sağda yapılandırılmış öneri kartları, tıklandığında ilgili cümleye akıcı kaydırma | Agresif ücretli yükseltme afişleri, metni gürültülü alt çizgilerle boğma |
| **GPTZero** | Cümle/paragraf analiz vurguları, belge özeti + bölüm kırılımı, filtrelenebilir sonuç görünümü | Kalibresiz ham skorları kesin yargı gibi sunma, tek renk kodlamasına bağımlılık |
| **Notion** | Ferah blok tipografi, `/` eğik çizgi hızlı ekleme komutları, daraltılabilir sol gezinme | Çevrim dışı zayıflık, ağır bulut senkronizasyonu gecikmesi |
| **Linear** | Keskin ince kenarlıklar (`1px`), tutarlı klavye kısayolları (`Ctrl+K`), aşırı kart yığını olmayan yüksek yoğunluklu temizlik | Aşırı minimalist düşük kontrastlı gri metinler |
| **Obsidian** | Local-first dosya/çalışma alanı şeffaflığı, bölünmüş paneller, yerel hız ve sahiplik duygusu | Yeni kullanıcı için karmaşık eklenti/ayar labirenti |
| **Raycast** | Hızlı komut paleti, anlık klavye navigasyonu, mikro-gecikmesiz geri bildirim | Masaüstü uygulama bağlamından kopuk aşırı kısayol ezberi |
| **Microsoft Word** | Akademik tez/makale yazım alışkanlığı (Times New Roman / sayfa kenar boşlukları, kelime sayacı, arama-değiştirme, DOCX uyumluluğu) | Kalabalık çok katmanlı şerit (Ribbon) karmaşası ve ağır bellek kullanımı |

---

## 6. Donanım ve Maliyet Gerçekçiliği Özeti

Hedef geliştirme ve referans çalışma donanımı: **Intel Core i5-12450H (8 çekirdek / 12 iş parçacığı), 16 GB RAM (15,75 GB kullanılabilir), NVIDIA RTX 3050 Laptop GPU (4 GB VRAM), Windows 11.**

- **Yerel olarak yüksek kalitede uygulanabilir:** Tiptap tabanlı akademik editör, SQLite + FTS5 yerel belge/sürüm/benzerlik deposu, deterministik Türkçe/İngilizce yazım/stil/APA-7/atıf-kaynakça denetimi, tek kuyruklu lazy-loaded `BERTurk` + `XLM-R` AI sinyal analizi, `MiniLM` anlamsal benzerlik & koruma, `qwen3.5:4b` kontrollü JSON akademik öneri üretimi ve `Scientific Integrity Guard`.
- **Ücretli bulut altyapısı gerektiren ve reddedilen kapsam:** Milyarlarca web sayfası ve kapalı yayıncı arşivinde küresel intihal taraması, 70B+ parametreli bulut LLM sohbetleri, çok kullanıcılı gerçek zamanlı bulut iş birliği ve bulut senkronizasyonu.
