<div align="center">
  <img src="docs/assets/ant-studyo-banner.svg" alt="Ant Studyo Banner" width="100%" />

  <br/><br/>

  <h1>Ant_Studyo</h1>
  <p>
    <strong>Normalde ücretli, abonelikli veya reklamlı sunulan masaüstü/web araçlarının ücretsiz, açık kaynaklı, reklamsız ve tamamen yerel (<code>127.0.0.1</code>) çalışan alternatifleri.</strong>
  </p>

  <p>
    <a href="README.md">🇺🇸 English</a>
    &nbsp;|&nbsp;
    <a href="README.tr.md"><strong>🇹🇷 Türkçe</strong></a>
  </p>

  <p>
    <a href="https://github.com/Erhant-ant/Ant_Studyo/actions/workflows/ci.yml">
      <img src="https://img.shields.io/github/actions/workflow/status/Erhant-ant/Ant_Studyo/ci.yml?branch=main&style=for-the-badge&logo=githubactions&logoColor=white&label=CI" alt="CI Status" />
    </a>
    <a href="LICENSE">
      <img src="https://img.shields.io/badge/Lisans-MIT-7C3AED?style=for-the-badge" alt="Lisans: MIT" />
    </a>
    <img src="https://img.shields.io/badge/Telemetri-S%C4%B1f%C4%B1r-22C55E?style=for-the-badge" alt="Telemetri: Sıfır" />
  </p>
</div>

---

## Neden Ant Studyo?

Günlük medya dönüştürme, PDF düzenleme, görsel sıkıştırma, geliştirici araçları veya hızlı dosya aktarımı için internet sitelerinin çoğu dosya boyutu kısıtı, filigran, abonelik ücreti, izleyici çerezler veya açılır reklamlar sunar.

**Ant Studyo**, bu yazılımların üretim kalitesinde, **tamamen bilgisayarınızda yerel çalışan** açık kaynak muadillerini tek bir çatı altında toplar:

- **Bulut Bağımlılığı Yok:** Ses, video, belge ve görselleriniz kendi bilgisayarınızdan dışarı çıkmaz.
- **Abonelik, Reklam ve Filigran Yok:** Tüm uygulamalar %100 ücretsiz ve **MIT** lisanslıdır.
- **Güvenlik Öncelikli:** Yalnız `127.0.0.1` loopback bağlantısı, `X-AAC-Token` oturum koruması, HMAC imzalı medya akışı, `shell=False` alt süreç yalıtımı ve SHA-256 doğrulamalı ikili araç kurulumu.
- **Türkçe & İngilizce Çift Dilli Arayüz:** Varsayılan Türkçe ve İngilizce yerelleştirme desteği.

---

## Uygulama Kataloğu

| Uygulama | Durum | Yerine Geçtiği Ücretli Araçlar | Teknoloji | Klasör |
| :--- | :---: | :--- | :--- | :--- |
| **Ant Audio Converter** | ✅ **v1.2.0 Hazır** | Ücretli YouTube MP3/MP4 siteleri, Freemake, 4K Video Downloader, ücretli etiket araçları | Flutter Web, FastAPI, FFmpeg, yt-dlp, Mutagen, SQLite | [`apps/ant-audio-converter`](apps/ant-audio-converter/) |
| **Ant PDF Studio** | 🚧 **Yakında (Teknik Şartname Hazır)** | Adobe Acrobat Pro, SmallPDF, iLovePDF | FastAPI, PyMuPDF, qpdf, Tesseract OCR, Flutter Web | [`apps/ant-pdf-studio`](apps/ant-pdf-studio/) |
| **Ant Image Forge** | 🚧 **Yakında (Teknik Şartname Hazır)** | TinyPNG Pro, Remove.bg, CloudConvert | FastAPI, Pillow, libvips, yerel ONNX arka plan silme, Flutter Web | [`apps/ant-image-forge`](apps/ant-image-forge/) |
| **Ant DevBox** | 🚧 **Yakında (Teknik Şartname Hazır)** | Ücretli online JSON/JWT/Cron/Regex/Kripto siteleri | Flutter Web / İstemci tarafı WASM (sıfır sunucu kaydı) | [`apps/ant-devbox`](apps/ant-devbox/) |
| **Ant FileDrop** | 🚧 **Yakında (Teknik Şartname Hazır)** | WeTransfer Pro, AirDrop (çapraz OS), Loom ekran kaydı | FastAPI WebSocket, LAN HTTPS, yerel FFmpeg ekran/ses kaydı | [`apps/ant-filedrop`](apps/ant-filedrop/) |

> Ücretsiz ve yerel alternatifinin yapılmasını istediğiniz başka bir uygulama/site varsa **[Uygulama Önerisi (App Suggestion)](https://github.com/Erhant-ant/Ant_Studyo/issues/new?template=app_suggestion.yml)** açabilirsiniz.

---

## Hızlı Başlangıç (Windows 11)

```powershell
git clone https://github.com/Erhant-ant/Ant_Studyo.git
cd Ant_Studyo

# 1. Ant Audio Converter için bağımlılıkları ve SHA-256 doğrulamalı FFmpeg'i kur
.\scripts\ant.ps1 setup -App ant-audio-converter

# 2. Çevrimdışı (--no-web-resources-cdn) Flutter Web derlemesini al
.\scripts\ant.ps1 build -App ant-audio-converter

# 3. Uygulamayı başlat (http://127.0.0.1:8765)
.\scripts\ant.ps1 start -App ant-audio-converter

# 4. Durdur
.\scripts\ant.ps1 stop -App ant-audio-converter
```

Kurulum sonrasında doğrudan [`apps/ant-audio-converter/start.bat`](apps/ant-audio-converter/start.bat) dosyasına çift tıklayarak da başlatabilirsiniz.

---

## Hukuki ve Güvenlik İlkeleri

- Platform kullanım koşullarına ve telif haklarına saygılıdır; DRM kırma, üyelik/erişim kısıtı aşma, anti-bot atlatma veya tarayıcı çerezi toplama özellikleri **kesinlikle geliştirilmez**.
- Her uygulama kendi izole `apps/<uygulama-adi>/` dizininde bağımsız çalışır ve [docs/APP_TEMPLATE.md](docs/APP_TEMPLATE.md) güvenlik kontrol listesinden geçer.

---

## Dokümantasyon

- 🇺🇸 [English README (`README.md`)](README.md)
- 🏗️ [Monorepo Mimarisi (`ARCHITECTURE.md`)](ARCHITECTURE.md)
- 🗺️ [Yol Haritası (`docs/ROADMAP.md`)](docs/ROADMAP.md)
- 📐 [Yeni Uygulama Şablonu (`docs/APP_TEMPLATE.md`)](docs/APP_TEMPLATE.md)
- 🤝 [Katkı Rehberi (`CONTRIBUTING.md`)](CONTRIBUTING.md)
- 🛡️ [Güvenlik Politikası (`SECURITY.md`)](SECURITY.md)
- 📜 [Sürüm Geçmişi (`CHANGELOG.md`)](CHANGELOG.md)
