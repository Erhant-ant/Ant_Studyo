# ADR-0003: Scientific Integrity Guard ve AI Atlatma (Humanizer) Yasağı

- **Durum:** Önerildi (Aşama 0 — Kullanıcı Onayına Sunuluyor)
- **Tarih:** 2026-12-09
- **İlgili Belgeler:** `ARCHITECTURE.md`, `docs/research/user-feedback-analysis.md`, `MODEL_REGISTRY.md`

## Bağlam
Önceki testlerde yerel `qwen3.5:4b` modeli geçerli JSON üretebilmiş ancak (1) bilimsel anlamı değiştiren öneriler vermiş ve (2) metinde gerçekte bulunmayan yazım hataları uydurmuştur. Ayrıca kullanıcı araştırmamız Grammarly ve benzeri araçların bilimsel kesinlik/nedensellik ifadelerini bozduğunu göstermiştir.

## Karar
1. **Zorunlu Doğrulama Kapısı (`Scientific Integrity Guard`):** Yerel LLM (`qwen3.5:4b`) veya kural motorundan gelen her düzenleme önerisi arayüzde gösterilmeden önce çok katmanlı kontrolden geçer:
   - *Alt-dize Doğrulaması:* `original` ifadesi belgede birebir mevcut değilse öneri sessizce düşürülür.
   - *Değişmez Bilimsel Varlık Koruması:* Sayılar, yüzdeler, örneklem büyüklüğü (`n`), `p`, `r`, `R²`, `α`, `β`, yıllar, yazar adları, metin içi atıflar, DOI ve URL'ler birebir korunmalıdır.
   - *Epistemik ve Nedensel Sınır Koruması:* Olumsuzluk ifadeleri, olasılık/ihtiyat kipleri ve korelasyon-nedensellik ayrımı (*ilişki bulunmaktadır* → *etkilemektedir* dönüşümü yasak) deterministik desenler + `MiniLM` anlamsal benzerlik kontrolü ile birlikte denetlenir. (`MiniLM` tek başına yeterli kabul edilmez.)
2. **Kullanıcı Onayı Zorunluluğu:** Hiçbir öneri kullanıcı tıklamadan metne uygulanmaz.
3. **AI Dedektörü Atlatma (Humanizer) Yasağı:** AI dedektör skorunu düşürmeyi amaçlayan otomatik yeniden yazım döngüsü, "humanizer" modu veya paraphrasing atlatma sistemi kesinlikle geliştirilmeyecektir.
4. **Model Dışlama:** `deepseek-v4-pro-9b-heretic:latest` yavaşlığı (3,06 tok/s) ve sahte kaynak üretimi nedeniyle akademik düzenleme motoruna dahil edilmez.

## Sonuçlar
- **Artılar:** Akademik makale/tezlerde sessiz veri ve anlam bozulması engellenir; halüsinasyonlu yazım önerileri kullanıcıya hiç ulaşmaz.
- **Eksiler:** Aşırı yaratıcı/geniş yeniden yazım adayları daha sık elenir; bu akademik doğruluk açısından hedeflenen davranıştır.
