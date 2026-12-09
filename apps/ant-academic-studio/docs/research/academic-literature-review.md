# Akademik Literatür Taraması (`docs/research/academic-literature-review.md`)

**Proje:** Ant Academic Studio (`apps/ant-academic-studio`)  
**Aşama:** Aşama 0 — Araştırma ve Mimari Kararlar  
**Derleme Tarihi:** 2026-12-09  

Bu belge, yapay zekâ metin tespiti, model kalibrasyonu, çok dilli/Türkçe tespit zorlukları ve akademik yazım güvenilirliği konularındaki hakemli bilimsel çalışmaları ve bağımsız kıyaslamaları özetler; her bulgunun Ant Academic Studio mimarisine nasıl dönüştürüldüğünü belgeler.

---

## 1. İncelenen Temel Bilimsel Çalışmalar

### 1.1 Van Vlasselaer, van Droogenbroeck, & Spruyt (2026) — Yükseköğretimde AI Dedektörlerinin Güvenilirliği
- **Kaynak:** Marijke Van Vlasselaer, Filip van Droogenbroeck, & Bram Spruyt (2026). *Who wrote this? Evaluating the reliability of AI detection tools in higher education.* *International Journal for Educational Integrity*, 22, Article 16 (29 Haziran 2026). **DOI:** `10.1007/s40979-026-00226-w`.
- **Erişim Durumu:** Yayın künyesi, yöntem özeti ve ana bulgular VUB kurumsal arşivi ve Semantic Scholar dizini üzerinden doğrulandı; Springer tam metin PDF'ine doğrudan indirme yapılmadı.
- **Yöntem:** Tamamen insan yazımı, tamamen AI üretimi, karma/içiçe geçmiş (hybrid/interleaved) ve "insanlaştırılmış" (humanised) GenAI metinlerinden oluşan 160 sentetik belge üzerinde ticari dedektör kıyaslaması; ek olarak en iyi performanslı aracın 1.163 gerçek yüksek lisans tezi üzerinde ampirik değerlendirmesi.
- **Temel Bulgular:**
  - Yeni nesil bazı ticari dedektörler (özellikle Pangram), 2023 dönemindeki erken araçlara göre tam AI, karma ve insanlaştırılmış metinlerde belirgin biçimde daha yüksek başarı ve daha düşük yanlış pozitif sergilemiştir.
  - Buna karşın pek çok geleneksel dedektör gelişmiş LLM çıktılarını sistematik olarak olduğundan düşük tahmin etmiştir.
  - **Kritik Bilimsel Sonuç:** En yüksek performanslı araç dahi yüksek riskli akademik dürüstlük kararlarında **tek başına veya kesin kanıt olarak kullanılmamalıdır**; yalnızca çok katmanlı değerlendirme içinde ön gösterge işlevi görmelidir.

### 1.2 Liang, Yuksekgonul, Mao, Wu, & Zou (2023) — Anadili İngilizce Olmayan Yazarlara Karşı Önyargı
- **Kaynak:** Weixin Liang, Mert Yuksekgonul, Yining Mao, Eric Wu, & James Zou (2023). *GPT detectors are biased against non-native English writers.* Stanford University. **arXiv:** `2304.02819` (ayrıca *Patterns*, 2023).
- **Yöntem:** Anadili İngilizce olmayan yazarlara ait gerçek TOEFL denemeleri ile anadili İngilizce olan öğrencilerin metinleri üzerinde birden fazla yaygın GPT dedektörünün kıyaslanması; perplexity, burstiness ve sözcüksel çeşitlilik analizi; ayrıca kelime seçimi geliştirme istemlerinin yanlış pozitif oranına etkisinin ölçümü.
- **Temel Bulgular:**
  - Test edilen yaygın dedektörler TOEFL denemelerinin **%61'inden fazlasını** yanlışlıkla AI üretimi olarak sınıflandırmış; denemelerin **%97'si** en az bir dedektör tarafından AI olarak işaretlenmiştir.
  - Kök neden: Anadili İngilizce olmayan yazarlar daha öngörülebilir söz dizimi ve daha dar sözcük çeşitliliği (düşük perplexity) kullanma eğilimindedir; dedektörler bu örüntüyü makine üretimiyle karıştırmaktadır.
- **Projeye Yansıması:** İngilizce akademik metinlerde ESL yazarlara yönelik yanlış pozitif oranı Aşama 11'de ayrı bir alt küme metriği olarak zorunlu ölçülecek; düşük perplexity tek başına AI kanıtı sayılmayacaktır.

### 1.3 Weber-Wulff vd. (2023) — AI Tespit Araçlarının Uluslararası Ampirik Denetimi
- **Kaynak:** Debora Weber-Wulff vd. (2023). *Testing of detection tools for AI-generated text.* *International Journal for Educational Integrity*, 19, Article 26 (`arXiv:2306.15666`).
- **Temel Bulgular:** 12 ücretsiz ve 2 ticari sistem (Turnitin dahil) incelenmiş; test edilen araçların büyük çoğunluğunun güvenilir olmadığı, özellikle makine çevirisi, insan düzenlemesi veya parafraz uygulandığında doğruluklarının hızla çöktüğü ve insan metinlerine karşı tutarsız davrandığı gösterilmiştir.

### 1.4 Dugan vd. (2024) — RAID Kıyaslama Veri Seti
- **Kaynak:** Liam Dugan vd. (2024). *RAID: A Shared Benchmark for Robust Evaluation of Machine-Generated Text Detectors.* ACL 2024.
- **Temel Bulgular:** Çok sayıda LLM, alan (domain), kod çözme stratejisi ve saldırı türü altında dedektörlerin dağılım dışı (out-of-distribution) genellemede sert düşüşler yaşadığı gösterilmiştir. Eğitim ve test verisinin alan, model ailesi ve belge bazında katı biçimde ayrıştırılması gerektiği vurgulanmıştır.

### 1.5 Sıfır-Atış (Zero-Shot) İstatistiksel Dedektörler: Fast-DetectGPT (2024) ve Binoculars (2024)
- **Fast-DetectGPT (Bao vd., ICLR 2024):** Koşullu olasılık eğriliği (conditional probability curvature) kullanarak orijinal DetectGPT'nin yüzlerce yeniden yazım maliyetini ortadan kaldırmıştır.
- **Binoculars (Hans vd., ICML 2024):** İki ön-eğitimli nedensel dil modeli arasındaki perplexity / cross-perplexity oranıyla sıfır-atış alan-bağımsız tespit sağlar; İngilizce kıyaslamalarda `%0,01` yanlış pozitif eşiğinde `%90+` gerçek pozitif oranları raporlanmıştır.
- **Donanımımız Açısından Değerlendirme:** Binoculars iki adet 7B parametreli causal LLM'in (örn. Falcon-7B + Falcon-7B-Instruct) eşzamanlı log-olasılık hesabını gerektirir; **16 GB RAM ve 4 GB VRAM** donanımımızda etkileşimli masaüstü kullanım için bellek/gecikme bütçesini aşar. Bu nedenle Aşama 1–8'de mevcut hafif sınıflandırıcılar (`BERTurk`, `XLM-R`) kullanılacak; sıfır-atış istatistiksel yöntemler yalnızca ileride daha küçük çiftlerle araştırılmak üzere `RESEARCH / DEFER` olarak kaydedilecektir.

### 1.6 Jabarian & Imas — Ticari ve Açık Kaynak Dedektörlerin Ekonomi/Akademi Kıyaslaması
- **Kaynak:** Brian Jabarian & Alex Imas (University of Chicago / Becker Friedman Institute / NBER çalışma tebliği).
- **Temel Bulgular:** Bağımsız değerlendirmede ticari yeni nesil dedektörlerin (özellikle Pangram) genel açık kaynaklı taban çizgilerine kıyasla düşük yanlış pozitif sınırında belirgin üstünlük sağladığı; ancak kısa metinlerde ve alan kaymalarında tüm dedektörlerin kırılganlığını koruduğu raporlanmıştır.

### 1.7 Guo, Pleiss, Sun, & Weinberger (2017) — Modern Sinir Ağlarının Kalibrasyonu
- **Kaynak:** Chuan Guo, Geoff Pleiss, Yu Sun, & Kilian Q. Weinberger (2017). *On Calibration of Modern Neural Networks.* ICML 2017 (`arXiv:1706.04599`).
- **Temel Bulgular:**
  - Modern derin sinir ağları (Transformer/BERT sınıflandırıcıları dahil) yüksek doğruluk elde etseler bile softmax çıktıları sistematik olarak **aşırı özgüvenli (overconfident)** olma eğilimindedir (yani `0.99` softmax çıktısı gerçek `%99` olasılık anlamına gelmez).
  - **Temperature Scaling** (logit değerlerini doğrulama setinde optimize edilen tek bir $T > 0$ skalerine bölme), sınıflandırma sıralamasını bozmadan **Expected Calibration Error (ECE)** ve **Brier Score** metriklerini belirgin biçimde iyileştirir.
- **Projeye Doğrudan Yansıması:** `BERTurk` ve `XLM-R` ham softmax skorları asla "gerçek yazarlık olasılığı" olarak sunulmayacak; Aşama 5 ve Aşama 11'de ayrılmış kalibrasyon seti üzerinde temperature scaling / Platt scaling uygulanıp ECE ve Brier Score raporlanacaktır.

### 1.8 Perkins vd. & Chaka (2024) ve Türkçe AI Metin Tespiti Literatürü
- **Perkins vd. / Chaka (2024):** Eğitimde dürüstlük ve üretken yapay zekâ değerlendirme çerçeveleri üzerine çok sayıda ampirik inceleme, dedektörlerin sürüm güncellemelerine ve hafif insan düzenlemelerine karşı kararsızlığını ve kurumsal şeffaflık ihtiyacını vurgulamaktadır.
- **Türkçe AI Tespiti Özel Zorlukları:**
  - Türkçe sondan eklemeli (agglutinative) morfolojisi nedeniyle alt-sözcük (subword) tokenizasyonunda kelime bölünmesi İngilizceye kıyasla farklılık gösterir.
  - Yerel modellerimizden `ertoluk/ai-metin-dedektor` model kartında açıkça belirtildiği gibi **haber ve ansiklopedi metinleri** üzerinde eğitilmiştir; akademik metinlere geçildiğinde alan kayması (domain shift) kaynaklı yanlış pozitif riski yüksektir ve **60 kelimenin altında güvenilmezdir**.
  - Yerel `ads2009/turkish-ai-text-detector-berturk-v2` modeli `max_len=256` ve `norm_v2` (`tr_v2_norm_1`) ön işleme reçetesiyle eğitilmiştir; normalizasyon uyumsuzluğu skoru dramatik biçimde bozabilir.

---

## 2. Literatürden Türetilen 10 Bağlayıcı Mühendislik Kuralı

1. **Kesin Kanıt Yasağı:** Hiçbir ekran, rapor veya dışa aktarım AI skorunu kesin yazarlık kanıtı olarak ifade edemez.
2. **Minimum Metin Kapısı:** Belge düzeyinde güvenilir analiz için minimum nitelikli düz yazı eşiği uygulanır (XLM-R için ≥ 60 kelime, belge kararı için önerilen ≥ 150–250 kelime; altında `Insufficient Text / Yetersiz Metin`).
3. **Nitelikli Metin Ayıklama:** Kaynakça, doğrudan alıntılar, tablolar, denklem/kod blokları ve yalnızca atıftan oluşan satırlar AI dedektörü puanlamasından ayrıştırılır.
4. **Kalibrasyon Zorunluluğu:** Ham softmax skorları kullanıcıya kesin olasılık gibi sunulmaz; kalibrasyon tamamlanana kadar etiket *"Ham Model Sinyali (Kalibre Edilmemiş)"* uyarısıyla gösterilir.
5. **İki Ölçümün Ayrımı:** (A) Belge sınıflandırma güven skoru ile (B) analiz edilen metin bölümlerinin yüzdesel dağılımı birbirine karıştırılmaz.
6. **Sahte `Mixed` Olasılığı Yasağı:** Mevcut `BERTurk` ve `XLM-R` ikili sınıflandırıcılardır (`HUMAN`/`AI`). Doğrulanmış üç sınıflı bir model veya istatistiksel olarak kalibre edilmiş bölüm-birleştirme kuralı kanıtlanmadan sahte üçlü `Mixed %` olasılığı uydurulmaz.
7. **Model Uyuşmazlığı Şeffaflığı:** İki dedektör arasında eşik üstü çelişki oluştuğunda basit ortalama alınmaz; sonuç `Uncertain (Belirsiz)` olarak işaretlenir ve her modelin bireysel çıktısı ayrı gösterilir.
8. **Belge Düzeyinde Veri Bölünmesi:** Aşama 11 pilot veri setinde (≥ 200 örnek) aynı makale veya yazarın farklı sürümleri asla eğitim/kalibrasyon ile test setlerine dağılmaz (sıfır veri sızıntısı).
9. **ESL ve Akademik Üslup Alt Küme Ölçümü:** Yanlış pozitif oranı (FPR), anadili İngilizce olmayan yazarlar ve resmî Türkçe/İngilizce akademik metinler için ayrı raporlanır.
10. **Cümle Düzeyi Uyarıları:** Cümle bazlı sinyallerin belge bazlı analizden daha gürültülü olduğu her zaman kullanıcıya açıkça belirtilir.
