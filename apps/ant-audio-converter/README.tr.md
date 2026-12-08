<div align="center">
  <h1>Ant Audio Converter</h1>
  <p>
    <strong>%100 Yerel, Reklamsız YouTube ve Çevrim Dışı Medya Dönüştürücü (MP3 320 kbps, FLAC, WAV, 4K MP4) • Dahili Müzik Arşivi ve Etiket Editörü • Araç Teybi Uyumluluğu ve Güvenli USB Bellek Yöneticisi</strong>
  </p>

  <p>
    <a href="README.md">🇬🇧 English (Ana Dil)</a>
    &nbsp;|&nbsp;
    <a href="README.tr.md"><strong>🇹🇷 Türkçe</strong></a>
    &nbsp;|&nbsp;
    <a href="../../README.tr.md">🏠 Ant_Studyo Ana Sayfa</a>
  </p>

  <p>
    <img src="https://img.shields.io/badge/S%C3%BCr%C3%BCm-v1.2.0-06B6D4?style=for-the-badge" alt="Sürüm v1.2.0" />
    <img src="https://img.shields.io/badge/Yerel-Sadece%20127.0.0.1-22C55E?style=for-the-badge" alt="Sadece 127.0.0.1" />
    <img src="https://img.shields.io/badge/Formatlar-MP3%20%7C%20FLAC%20%7C%20WAV%20%7C%204K%20MP4-7C3AED?style=for-the-badge" alt="Ses ve 4K Video Formatları" />
    <img src="https://img.shields.io/badge/Ara%C3%A7%20USB-FAT32%20%2B%20SHA--256-0EA5E9?style=for-the-badge" alt="Araç USB Aktarımı" />
    <img src="https://img.shields.io/badge/Reklam-S%C4%B1f%C4%B1r-151D2B?style=for-the-badge" alt="Sıfır Reklam" />
  </p>
</div>

---

## 🖼️ Görsel Kullanım Rehberi (Herkes İçin Kolay!)

<div align="center">
  <img src="../../docs/assets/ant-audio-converter-workflow-tr.svg" alt="Ant Audio Converter 4 Adımlı Görsel Kullanım Rehberi" width="100%" />
</div>

---

## 🌟 Temel Özellikler

- **YouTube Keşfet & Akıllı Kelime Tahmini:** Uygulama içinden doğrudan YouTube video ve oynatma listesi arama; süre, tarih, sıralama, HD, altyazı ve Creative Commons filtreleri; Türkçe karakter katlamalı her zaman açık akıllı kelime tahmini (`Tab` ile tamamlama, `↖` sonraki kelime zinciri).
- **Çoklu Format 4K Video & Ses Stüdyosu:** İzinli YouTube video, `youtu.be`, Shorts ve oynatma listelerini **MP4, MKV, WEBM** (4K / 2160p'ye kadar, altyazı gömme, bölüm kırpma) veya **MP3 (64–320 kbps CBR/VBR), WAV, FLAC, M4A, AAC, OGG, OPUS** formatlarında indirme; internet olmadan bilgisayardaki yerel ses/video dosyalarını dönüştürme.
- **Profesyonel FFmpeg Motoru:** EBU R128 ses seviyesi dengeleme (`loudnorm`), sessizlik kesme, kırpma, gereksiz yeniden kodlamadan kaçınma (`stream copy`) ve dönüştürme sonrası **FFprobe** doğrulaması.
- **Araç Teybi Uyumluluk Profili (Tek Tıkla):** `libmp3lame` sabit bit hızlı CBR (128/192/256/320 kbps), 44.1 kHz Stereo, `ID3v2.3` (+ isteğe bağlı `ID3v1`), kapak görseli boyutu kontrolü ve eski teypler için isteğe bağlı ASCII dosya adı sadeleştirme (normal modda Türkçe ve Kürtçe karakterler tam korunur).
- **Toplu Kuyruk & Gerçek Zamanlı İlerleme:** Çoklu bağlantı/playlist analizi, aynı video ID tespiti, WebSocket canlı ilerleme, yeniden sıralama, iptal/yeniden deneme ve ZIP dışa aktarım.
- **Müzik Kütüphanem & Dahili Oynatıcı:** Arama/filtreleme, Mutagen ile tekli/toplu kapak ve etiket düzenleme, `.m3u` oynatma listesi ve HTTP `Range` destekli kalıcı müzik oynatıcı.
- **Güvenli USB Bellek Yöneticisi:** Windows çıkarılabilir USB sürücülerini otomatik tanıma (sistem sürücüsü korumalı), FAT32 (4 GB) ve boş alan kontrolü, Sanatçı/Albüm klasörleme, `.m3u` oluşturma ve kopya sonrası **SHA-256 doğrulama**.
- **Güvenlik ve Gizlilik:** Yalnızca `127.0.0.1` dinleme, oturum belirteci (`X-AAC-Token`), HMAC imzalı medya akışı, `shell=False` alt süreç yalıtımı. Çerez toplama, reklam veya telemetri yoktur.

---

## 🚀 Kolay Kurulum ve Çalıştırma (Windows 11)

```mermaid
flowchart LR
    A["1. Gereksinimler<br/>Windows 11 • Python 3.12+ • Flutter 3.44+ • Deno"] --> B["2. Tek Seferlik Kurulum<br/>scripts/setup.ps1 -AutoInstallFFmpeg"]
    B --> C["3. Arayüzü 1 Kez Derle<br/>scripts/build.ps1"]
    C --> D["4. start.bat'a Çift Tıkla!<br/>http://127.0.0.1:8765 açılır"]
```

### 1. İlk Kurulum (`apps\ant-audio-converter` içinde)
```powershell
powershell -ExecutionPolicy Bypass -File scripts\setup.ps1 -AutoInstallFFmpeg
```

### 2. Derleme ve Tek Tıkla Başlatma
```powershell
# Çevrim dışı (--no-web-resources-cdn) Flutter Web derlemesi
powershell -ExecutionPolicy Bypass -File scripts\build.ps1

# Başlat (sonrasında doğrudan start.bat dosyasına çift tıklayın!)
.\start.bat
```
Tarayıcınızda **`http://127.0.0.1:8765`** otomatik olarak açılır.

### 3. Durdurma ve Güncelleme
```powershell
# Durdur
powershell -ExecutionPolicy Bypass -File scripts\stop.ps1

# yt-dlp ve FFmpeg güncelle (önceki sürüm tools/ffmpeg.bak altında yedeklenir)
powershell -ExecutionPolicy Bypass -File scripts\update.ps1 -Target all
```

*(İsteğe bağlı tek dosya Windows EXE derlemesi için: `scripts\build.ps1 -BuildExe`)*

---

## ❓ Sık Sorulan Sorular (SSS)

<details>
<summary><b>Araç teybim normal indirilen MP3'leri neden çalmıyor, Araç Uyumluluk modu neyi çözüyor?</b></summary>
<br/>
Birçok araç teybi değişken bit hızlı (VBR) MP3'leri, 48 kHz dosyaları, <code>ID3v2.4</code> etiketlerini veya büyük kapak resimlerini okuyamaz. <b>Araç Uyumluluk Profili</b> tek tıkla sabit bit hızlı (CBR) 44.1 kHz Stereo, <code>ID3v2.3</code> ve uyumlu kapak boyutuyla kodlama yaparak tüm teyplerde sorunsuz çalmasını sağlar.
</details>

<details>
<summary><b>İnternet olmadan bilgisayarımdaki video ve ses dosyalarını dönüştürebilir miyim?</b></summary>
<br/>
<b>Evet!</b> Bilgisayarınızdaki dosyaları sürükleyip bırakarak internet bağlantısı olmadan dönüştürebilir, ses seviyesini eşitleyebilir, etiket düzenleyebilir ve USB'ye aktarabilirsiniz.
</details>

---

## 🛠️ Geliştirici ve Test Komutları

```powershell
# Backend Lint & Pytest
Set-Location backend
.venv\Scripts\python.exe -m ruff check app tests
.venv\Scripts\python.exe -m pytest -q

# Frontend Analiz & Widget Testleri
Set-Location ..\frontend
flutter analyze
flutter test
```
