# ADR-0004: Sadeleştirilmiş Bağımlılık Yığını ve Java Çalışma Zamanının Reddi

- **Durum:** Önerildi (Aşama 0 — Kullanıcı Onayına Sunuluyor)
- **Tarih:** 2026-12-09
- **İlgili Belgeler:** `docs/research/technology-evaluation.md`, `LICENSES.md`

## Bağlam
Başlangıç listesinde çok sayıda isteğe bağlı NLP, arama ve UI kütüphanesi (LanguageTool, Java Zemberek, Stanza, spaCy, Tantivy, Recharts, Motion, Tiptap eklentileri vb.) yer almaktadır. Ortam denetiminde mevcut bilgisayarda **Java kurulu olmadığı**, `pnpm` kurulu olmadığı ve RAM bütçesinin 16 GB ile sınırlı olduğu doğrulanmıştır.

## Karar
1. **Java / JVM Çalışma Zamanı Reddi:** `LanguageTool` (LGPL-2.1, zayıf Türkçe desteği, 500 MB–1.5 GB RAM + JRE 17+) ve Java tabanlı `Zemberek NLP` (JVM/JPype yükü) başlangıç mimarisine alınmaz.
2. **Hafif Yerel Dil Denetimi:** Aşama 7'de deterministik Rust/Python Türkçe+İngilizce kural motoru + hafif yerel `Hunspell` sözlüğü + `RapidFuzz` + korumalı `qwen3.5:4b` kombinasyonu kullanılır; İngilizce için Rust tabanlı ultra hafif `harper-rs` (Apache-2.0) Aşama 7 başında ayrıca değerlendirilir.
3. **Arama ve Benzerlik:** `Tantivy` yerine gömülü `SQLite FTS5` + hafif `SimHash` + mevcut `MiniLM` kullanılır.
4. **Frontend Arındırması:** Yalnız `Tiptap` MIT çekirdek paketleri kullanılır (`Tiptap Pro` yasak). `Motion` yerine saf CSS transitions, `Recharts` yerine (MVP'de) saf erişilebilir SVG/HTML kullanılır.
5. **Paket Yöneticisi ve Dev Ortamı (Aşama 1 Onay Noktası):** Mevcut sistemde `npm 11.20.0` hazır olup `pnpm` kurulu değildir; global kurulum yasağı nedeniyle Aşama 1'de `npm` kullanılması veya kullanıcı onayıyla `pnpm` seçilmesi karara bağlanacaktır.

## Sonuçlar
- **Artılar:** Daha küçük kurulum paketi, daha düşük RAM kullanımı, sıfır JVM bağımlılığı, temiz MIT/Apache/BSD lisans uyumu.
- **Eksiler:** Türkçe'nin karmaşık sondan eklemeli yazım kuralları için Aşama 7'de özel kural seti + sözlük kalitesi dikkatle test edilmelidir.
