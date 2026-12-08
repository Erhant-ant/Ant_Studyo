<div align="center">
  <h1>Ant DevBox <em>(Yakında — Teknik Şartname Hazır)</em></h1>
  <p>
    <strong>%100 Çevrim Dışı Geliştirici Araç Kutusu • JWT, JSON, YAML, SQL, Base64, RegEx, Cron ve Kripto Araçları — Gizli Anahtarlarınız ve Token'larınız Asla Yabancı Web Sitelerine Gitmez</strong>
  </p>

  <p>
    <a href="README.md">🇬🇧 English (Ana Dil)</a>
    &nbsp;|&nbsp;
    <a href="README.tr.md"><strong>🇹🇷 Türkçe</strong></a>
    &nbsp;|&nbsp;
    <a href="../../README.tr.md">🏠 Ant_Studyo Ana Sayfa</a>
  </p>

  <p>
    <img src="https://img.shields.io/badge/Durum-Teknik%20%C5%9Eartname%20Haz%C4%B1r-F59E0B?style=for-the-badge" alt="Durum: Teknik Şartname Hazır" />
    <img src="https://img.shields.io/badge/%C3%87al%C4%B1%C5%9Fma-%25100%20%C3%87evrim%20D%C4%B1%C5%9F%C4%B1-22C55E?style=for-the-badge" alt="%100 Çevrim Dışı" />
    <img src="https://img.shields.io/badge/Lisans-MIT-7C3AED?style=for-the-badge" alt="Lisans: MIT" />
  </p>
</div>

---

## 🖼️ Gizlilik Odaklı Çalışma Mantığı

```mermaid
flowchart LR
    S["Hassas Veriler<br/>JWT Token • .env • API JSON • SQL"] --> BOX["Ant DevBox (Sadece Yerel Bellek)<br/>Sıfır Ağ İsteği • Sıfır Sunucu Kaydı"]
    BOX --> OUT["Yerelde Biçimlendirme, Çözümleme,<br/>Hash, Diff ve Model Üretimi"]
```

## Planlanan Özellikler (`v1.0`)

- **Biçimlendirici & Doğrulayıcılar:** JSON, YAML, TOML, SQL, XML ve `.env` düzenleyici + yan yana fark (diff) görüntüleyici.
- **Güvenlik ve Token Laboratuvarı:** İnternetsiz JWT çözümleme ve yerel HS256/RS256 doğrulama; SHA-256/512/HMAC/BLAKE2/Bcrypt ve UUIDv4/UUIDv7/ULID/NanoID üreticileri.
- **Dönüştürücüler ve Kod Üretimi:** Tarih/Timestamp ↔ UTC/TR saati, Base64/Hex/URL dönüştürme, JSON → TypeScript / Pydantic v2 / Dart model üretimi.
- **RegEx, Cron & Renk Stüdyosu:** Canlı RegEx eşleştirme, okunabilir Cron zamanlayıcı, Türkçe/Kürtçe uyumlu slugify ve WCAG AA/AAA kontrast denetleyici.

> 📐 **Teknik Detaylar:** Eklenti mimarisi ve test sözleşmesi için **[`SPEC.md`](SPEC.md)** dosyasına bakın.
