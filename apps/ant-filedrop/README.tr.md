<div align="center">
  <h1>Ant FileDrop <em>(Yakında — Teknik Şartname Hazır)</em></h1>
  <p>
    <strong>Aynı Wi-Fi Ağında Boyut Sınırsız Doğrudan Dosya Aktarımı (AirDrop &amp; WeTransfer Alternatifi) + Filigransız ve Süresiz Yerel Ekran &amp; Ses Kaydedici (Loom Alternatifi)</strong>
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
    <img src="https://img.shields.io/badge/Aktar%C4%B1m-Yerel%20Wi--Fi%20QR%20%2B%20PIN-06B6D4?style=for-the-badge" alt="Yerel Wi-Fi QR + PIN" />
    <img src="https://img.shields.io/badge/Ekran%20Kayd%C4%B1-Filigrans%C4%B1z-22C55E?style=for-the-badge" alt="Filigransız Ekran Kaydı" />
  </p>
</div>

---

## 🖼️ Planlanan Görsel İş Akışı

```mermaid
flowchart LR
    PC["Bilgisayar (Windows / Linux / macOS)<br/>Ant FileDrop Açılır"] --> QR["Yerel Wi-Fi QR Kodu<br/>+ Tek Kullanımlık Güvenlik PIN'i"]
    QR --> PH["Telefon veya Diğer Bilgisayar Tarayıcısı<br/>(Android • iOS • Windows — Uygulama Kurmadan!)"]
    PH --> XFER["GB'larca Dosya ve Metin Aktarımı<br/>Bulut Yok • Tam Wi-Fi Hızı"]
```

## Planlanan Özellikler (`v1.0`)

- **Bulutsuz Yerel Wi-Fi Aktarımı:** QR kod ve tek seferlik PIN ile telefonunuzdan (Android/iOS) bilgisayarınıza uygulama kurmadan tarayıcı üzerinden boyut sınırsız dosya gönderip alma.
- **Açık Onaylı Güvenlik:** Alıcı ekranda PIN/onay vermeden diske tek bayt bile yazılmaz.
- **Pano ve Bağlantı Köprüsü:** Telefon ile bilgisayar arasında anlık metin/link paylaşımı.
- **Filigransız Yerel Ekran & Ses Kaydedici:** Dahili FFmpeg ile süre kısıtı ve filigran olmadan temiz MP4 / WebM / GIF kaydı.

> 📐 **Teknik Detaylar:** Güvenlik modeli ve LAN tasarımı için **[`SPEC.md`](SPEC.md)** dosyasına bakın.
