# ADR-0002: AI Dedektörü Kalibrasyonu, İki Ölçüm Ayrımı ve Sahte `Mixed` Yasağı

- **Durum:** Önerildi (Aşama 0 — Kullanıcı Onayına Sunuluyor)
- **Tarih:** 2026-12-09
- **İlgili Belgeler:** `docs/research/academic-literature-review.md`, `MODEL_REGISTRY.md`, `DESIGN_SYSTEM.md`

## Bağlam
Önceki testlerde aynı kısa akademik metin için `BERTurk` `%0,88 AI`, `XLM-R` ise `%99,47 AI` üretmiştir. Literatür (Guo vd. 2017; Liang vd. 2023; Weber-Wulff vd. 2023; Van Vlasselaer vd. 2026) modern sinir ağlarının kalibre edilmemiş softmax çıktılarının aşırı özgüvenli olduğunu, kısa metinlerde ve anadili İngilizce olmayan yazarlarda yanlış pozitiflerin yükseldiğini göstermektedir. Ayrıca yerel modellerimizin her ikisi de **ikili sınıflandırıcıdır** (`HUMAN` vs `AI`).

## Karar
1. **Ham Ortalama Yasağı:** `BERTurk` ve `XLM-R` ham skorlarının basit ortalaması alınıp kesin AI kararı üretilmez. İki dedektör belirlenen fark eşiğinin üzerinde uyuşmazlık gösterirse sonuç `Uncertain (Belirsiz — Model Uyuşmazlığı)` olarak işaretlenir ve bireysel model skorları ayrı sunulur.
2. **İki Ölçümün Ayrımı:** (A) Belge düzeyinde sınıflandırma güven skoru ile (B) nitelikli metin bölümlerinin (insan/AI/belirsiz/hariç) yüzdesel dağılımı hem veri şemasında hem arayüzde birbirinden kesin olarak ayrılır.
3. **Sahte `Mixed` Yasağı:** Doğrulanmış üç sınıflı bir model veya Aşama 11 pilot veri setinde istatistiksel olarak kanıtlanmış bölüm-birleştirme kuralı olmadan sahte `Mixed %` olasılığı hesaplanmaz ve gösterilmez.
4. **Kalibrasyon & Uzunluk Kapısı:** Nitelikli düz yazı alt eşiğinin (ör. `< 60` kelime) altında skor üretilmez (`Insufficient Text`). Aşama 11 kalibrasyonu tamamlanana kadar çıktılar *"Kalibre Edilmemiş Ham Model Sinyali"* olarak açıkça etiketlenir.
5. **Bilimsel Sınırlama Bildirimi:** Her analiz ekranı ve dışa aktarılan rapor, sonucun kesin yazarlık kanıtı olmadığını belirtir.

## Sonuçlar
- **Artılar:** Yanlış akademik suçlama riski en aza iner, araç rakiplerden bilimsel dürüstlük ve açıklanabilirlik yönüyle ayrışır.
- **Eksiler:** Kısa metinlerde veya model çelişkilerinde sistem "kesin yüzde" yerine `Yetersiz Metin` / `Belirsiz` döndürür; bu bilinçli bir bilimsel doğruluk tercihidir.
