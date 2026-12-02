# Ant Audio Converter

**Ant Studyo** tarafından geliştirilen; kişisel bilgisayarınızda (`127.0.0.1`) çalışan, bulut bağımlılığı ve telemetri içermeyen profesyonel medya dönüştürme, müzik arşivi ve USB aktarım stüdyosu.

---

## Temel Özellikler

- **YouTube Keşfet & Gelişmiş Arama:** Uygulama içinden doğrudan YouTube video ve oynatma listesi arama; içerik türü, sıralama, süre, tarih, HD, altyazı ve Creative Commons filtreleri; yerel geçmiş + kütüphane + canlı YouTube birleşimli her zaman açık **akıllı kelime tahmini** (`Tab` ile tamamlama, `↖` sonraki kelime zinciri, Türkçe karakter katlama ve hızlı arama daraltıcı çipler).
- **Çoklu Format Video & Ses Stüdyosu:** İzinli YouTube video, `youtu.be`, Shorts ve oynatma listelerini **MP4, MKV, WEBM** (4K/2160p'ye kadar, H.264/VP9/Otomatik remux, altyazı gömme/indirme, bölüm seçimiyle kırpma) veya **MP3, WAV, FLAC, M4A, AAC, OGG, OPUS** formatlarında indirme; internet olmadan bilgisayardaki yerel ses/video dosyalarını dönüştürme.
- **Profesyonel FFmpeg Motoru:** `MP3` (64–320 kbps CBR & VBR), `WAV`, `FLAC`, `M4A`, `AAC`, `OGG`, `OPUS` desteği; sample rate, mono/stereo, EBU R128 ses normalizasyonu (`loudnorm`), başlangıç/bitiş kırpma, akış tabanlı sessizlik kesme, gereksiz yeniden kodlamadan kaçınma (`stream copy`), tahmini dosya boyutu ve dönüştürme sonrası **FFprobe** doğrulaması.
- **Car Audio Compatibility (Araç Uyumluluk Modu):** MP3 `libmp3lame` CBR (128/192/256/320 kbps), 44.1 kHz Stereo, `ID3v2.3` (+ isteğe bağlı `ID3v1`), kapak görseli boyutu kontrolü ve eski teypler için isteğe bağlı ASCII dosya adı sadeleştirme (normal modda Türkçe ve Kürtçe karakterler tam korunur).
- **Toplu Dönüştürme & Gerçek Zamanlı Kuyruk:** Çoklu bağlantı/playlist analizi, aynı video ID tespiti, daha önce dönüştürülenleri atlama, 1–4 arası kontrollü eşzamanlılık, WebSocket üzerinden gerçek indirme/dönüştürme ilerlemesi, yeniden sıralama, iptal/yeniden deneme ve ZIP dışa aktarım.
- **Müzik Kütüphanem, Oynatma Listeleri & Dahili Oynatıcı:** Liste/grid görünümü, arama, sanatçı/albüm/kalite filtreleri, favoriler, yinelenen tespiti, tekli/toplu Mutagen metadata ve kapak düzenleyici, çöp kutusuna taşıma veya onaylı kalıcı silme, HTTP Range destekli kalıcı alt müzik oynatıcı.
- **USB Bellek Yöneticisi:** Windows çıkarılabilir USB sürücülerini otomatik tespit etme, FAT32 (4 GB) ve boş alan kontrolü, sanatçı/albüm/özel klasörlere kopyalama, M3U oluşturma, kopya sonrası boyut ve SHA-256 doğrulama.
- **Güvenlik ve Gizlilik:** Yalnızca `127.0.0.1` dinleme, `TrustedHost`, `Origin` kontrolü, oturum belirteci (`X-AAC-Token`), HMAC imzalı medya akışı, `shell=False` alt süreç izolasyonu, SSRF ve path traversal koruması. Çerez, parola veya telemetri yoktur.

---

## Gereksinimler

- **İşletim Sistemi:** Windows 11 (x64)
- **Python:** 3.12+ (projede `uv` ile Python 3.13.16 izole ortamı kullanılır)
- **Flutter SDK:** 3.44+ (Dart 3.12+)
- **Medya Araçları:** FFmpeg & FFprobe (`scripts/install-ffmpeg.ps1` ile proje içine SHA-256 doğrulamalı kurulur)
- **JS Çalışma Zamanı:** Deno (veya Node) — `yt-dlp` dokümantasyonunda önerilen harici JS motoru

---

## Kurulum ve Çalıştırma

### 1. İlk Kurulum

```powershell
powershell -ExecutionPolicy Bypass -File scripts\setup.ps1 -AutoInstallFFmpeg
```

### 2. Production Derleme ve Tek Tıkla Başlatma

```powershell
# Flutter Web (--no-web-resources-cdn) derlemesi
powershell -ExecutionPolicy Bypass -File scripts\build.ps1

# Tek tıkla başlatma (veya doğrudan start.bat dosyasına çift tıklayın)
.\start.bat
```

Uygulama başlatıldığında arka planda `http://127.0.0.1:8765` adresinde FastAPI + derlenmiş Flutter Web arayüzünü sunar ve varsayılan tarayıcıyı açar.

### 3. Durdurma

```powershell
powershell -ExecutionPolicy Bypass -File scripts\stop.ps1
```

### 4. Geliştirme (Development) Modu

```powershell
# Terminal 1 — Backend (127.0.0.1:8765, dev CORS etkin)
powershell -ExecutionPolicy Bypass -File scripts\start.ps1 -Dev -NoBrowser

# Terminal 2 — Flutter Web Dev Server (:8766)
Set-Location frontend
flutter run -d chrome --web-port 8766
```

---

## Test ve Kalite Kontrolleri

```powershell
# Backend Lint & Pytest (çevrimdışı tam paket)
Set-Location backend
.venv\Scripts\python.exe -m ruff check app tests
.venv\Scripts\python.exe -m pytest -q

# İsteğe bağlı canlı YouTube ağ testi (CC-BY Blender Foundation)
.venv\Scripts\python.exe -m pytest -m network -q

# Frontend Analiz & Widget Testleri
Set-Location ..\frontend
flutter analyze
flutter test
```

---

## Güncelleme ve Bakım

```powershell
# yt-dlp ve FFmpeg güncelleme (önceki FFmpeg yedeği tools/ffmpeg.bak altında saklanır)
powershell -ExecutionPolicy Bypass -File scripts\update.ps1 -Target all

# FFmpeg önceki sürüme geri alma
powershell -ExecutionPolicy Bypass -File scripts\update.ps1 -RollbackFFmpeg
```

Windows EXE paketlemesi için isteğe bağlı olarak `scripts\build.ps1 -BuildExe` (PyInstaller) kullanılabilir.
