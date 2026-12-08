<div align="center">
  <h1>Ant Image Forge <em>(Yakında — Teknik Şartname Hazır)</em></h1>
  <p>
    <strong>TinyPNG Pro, Remove.bg ve CloudConvert Yerine %100 Çevrim Dışı, Ücretsiz Toplu Görsel Sıkıştırma (WebP/AVIF), Yerel Yapay Zeka Arka Plan Silme ve EXIF/GPS Gizlilik Temizleyici</strong>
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
    <img src="https://img.shields.io/badge/Gizlilik-%25100%20Yerel%20ONNX-22C55E?style=for-the-badge" alt="%100 Yerel ONNX" />
    <img src="https://img.shields.io/badge/Lisans-MIT-7C3AED?style=for-the-badge" alt="Lisans: MIT" />
  </p>
</div>

---

## 🖼️ Planlanan Görsel İş Akışı

```mermaid
flowchart LR
    IN["Yüzlerce Fotoğraf Bırak<br/>PNG • JPG • WebP • AVIF • SVG"] --> ENG["Yerel Motor (127.0.0.1)<br/>Pillow + libvips + Yerel ONNX AI"]
    ENG --> ACT["Hedef KB Sıkıştır • Arka Plan Sil<br/>GPS / EXIF Konum Bilgisini Temizle"]
    ACT --> DIFF["Öncesi / Sonrası Kaydırıcı<br/>Kayıpsız &amp; Sınırsız Çıktı"]
```

## Planlanan Özellikler (`v1.0`)

- **Toplu Format Dönüştürme:** `WebP`, `AVIF`, `PNG`, `JPEG`, `TIFF`, `BMP`, `ICO` arasında saniyeler içinde paralel dönüştürme.
- **Hedef Dosya Boyutu Sıkıştırma:** Görsel kaliteyi koruyarak %70–85 küçültme veya resmi başvuru formları için tam boyut hedefi (ör. `<= 250 KB`).
- **İnternetsiz Yapay Zeka ile Arka Plan Silme:** Yerel ONNX modelleri (`U2-Net` / `BiRefNet`) — görsel başına kredi, abonelik veya buluta yükleme yok.
- **GPS / EXIF Gizlilik Temizleyici:** Fotoğraflardaki konum, telefon/kamera seri numarası ve cihaz bilgisini tek tıkla silme.
- **Öncesi / Sonrası Görsel Karşılaştırma:** Etkileşimli kaydırıcı ile net boyut kazancı ve SSIM/PSNR kalite ölçümü.

> 📐 **Teknik Detaylar:** Tüm mimari ve API tasarımı için **[`SPEC.md`](SPEC.md)** dosyasına bakın.
