# Changelog

Bu dosya **Ant Audio Converter** projesindeki önemli değişiklikleri [Keep a Changelog](https://keepachangelog.com/tr/1.1.0/) formatında kayıt altına alır.

## [1.2.0] - 2026-12-02

### Added
- **YouTube Araştır & İndir (`YouTube Keşfet` / `/youtube`):** Uygulama içinde doğrudan YouTube video/playlist arama, izlenme/süre/kanal bilgileri, kütüphane rozeti (`Kütüphanede: MP3` vb.), liste/ızgara görünümü, client-side görünüm sıralaması (`Varsayılan`, `İzlenme`, `Süre`), `Tümünü Seç`, tekli veya toplu kuyruğa ekleme ve **Daha Fazla Yükle (36)**.
- **Gelişmiş Arama Filtreleri:** YouTube protobuf `sp` filtreleriyle içerik türü (`Video` / `Playlist` / `Tümü`), sıralama (`En İlgili`, `En Yeni`, `En Çok İzlenen`, `En Yüksek Puan`), süre (`Kısa`/`Orta`/`Uzun`), yükleme tarihi, yalnızca HD, Altyazılı, Creative Commons ve canlı yayın gizleme seçenekleri.
- **Her Zaman Açık Akıllı Kelime Tahmini:** Yerel arama geçmişi, indirme geçmişi, müzik kütüphanesi ve canlı YouTube otomatik tamamlama (`suggestqueries.google.com`, SSRF korumalı) birleşimi; Türkçe karakter katlama (`ş/ğ/ı/ö/ç/ü`), sırasız çoklu kelime eşleme, 60 saniyelik TTL önbellek, yazılı önekle tahmin vurgulama, **`Tab` ile tamamlama**, her öneride **`↖` kutuya aktarıp sonraki kelimeyi tahmin etme**, hızlı daraltıcı çipler (`+ Şarkıları`, `+ Canlı`, `+ Akustik`, `+ Full Albüm`, `+ Resmi Klip`, `+ Remix`, `+ Enstrümantal`, `+ 4K`) ve kalıcı `search_history` (DB Schema V2) tablosu.
- **Gelişmiş Video & Ses İndirme Stüdyosu (`AdvancedDownloadDialog`):** Ses (`MP3`, `WAV`, `FLAC`, `M4A`, `AAC`, `OGG`, `OPUS`) veya Video (`MP4`, `MKV`, `WEBM`) seçimi; `2160p (4K)`–`360p` çözünürlük, codec tercihi (`Otomatik`, `H.264`, `VP9`), sessiz video (`include_audio`), altyazı indirme ve gömme (`MP4`/`MKV`), kapak görseli `.jpg` kaydetme ve video bölümleri (chapters) üzerinden tek tıkla zaman aralığı seçme.

### Fixed
- **Arama ve Metin Kutularında `Space` Tuşu Düzeltmesi:** `AppShell` içindeki global `CallbackShortcuts` boşluk tuşunu `EditableText` üzerinde tüketmeyi bıraktı; `Space` artık tüm metin alanlarında doğal çalışıyor ve yalnızca yüklü bir parça varken metin/buton odağı dışında mini oynatıcıyı yönetiyor.
- **Dar Pencere Düzeni & Sunucu Yenileme:** `YouTubeScreen` arama çubuğu `LayoutBuilder` ile uyumlu hale getirildi; `scripts/start.ps1` güncellenmiş Python kodu algıladığında eski sunucuyu otomatik yeniler hale getirildi ve `scripts/stop.ps1` port `8765` süreç ağacı temizleme yedeği eklendi.
- **Kuyruk Yarış Durumu Düzeltmesi:** `pipeline.py` (`run_job`) ve `queue_manager.py` (`cancel_job`) içinde `pending` durumundaki işlerin iptal/başlatma geçişi atomik SQLite `UPDATE ... WHERE status = 'pending'` ile güvenceye alındı.

## [1.1.0] - 2026-12-02

### Added
- **Ant Studyo Marka Favicon & İkon Paketi:** Uygulama logosuyla uyumlu vector `favicon.svg`, anti-aliased `favicon.png`, PWA maskable ikonları ve çoklu çözünürlüklü Windows `app_icon.ico` oluşturuldu.
- **Ruff Bandit (`S`) Güvenlik Denetimi:** `pyproject.toml` içinde otomatik statik güvenlik kuralları ve 6 yeni güvenlik/yedekleme regresyon testi eklendi.

### Security
- `playlists.py` ve `usb_manager.py` M3U çıktılarında satır sonu / `#EXT` enjeksiyon koruması (`sanitize_m3u_field`, `sanitize_m3u_path_line`) eklendi.
- `POST /api/v1/jobs/export-zip` uç noktasında yasaklı sistem/proje yolu denetimi (`is_forbidden_path`) ve 2 GiB toplam boyut sınırı eklendi.
- `POST /api/v1/system/restore` için aktif kuyruk engeli (`409 QUEUE_BUSY`) ve 8 zorunlu SQLite tablo doğrulaması eklendi.
- `updater.py` geri alma sürüm işaretçisi (`ytdlp_prev_version.txt`) doğrulaması sıkılaştırıldı.
- `security.py` CSP (`object-src 'none'`, `base-uri 'self'`, `form-action 'self'`), `Permissions-Policy`, `/api/v1/session` için `Cache-Control: no-store` ve `library.py` içinde tam `%SystemRoot%\explorer.exe` yolu sertleştirildi.

## [1.0.0] - 2026-12-01

### Added
- Phase 0 tamamlandı: Monorepo dizin yapısı oluşturuldu, mevcut Flutter şablonu `frontend/` dizinine taşındı.
- Yerel FFmpeg/FFprobe (`tools/ffmpeg/bin`) SHA-256 doğrulamalı kurulum betiği (`scripts/install-ffmpeg.ps1`) eklendi ve çalıştırıldı.
- Python 3.13 sanal ortamı (`backend/.venv`) ve hash doğrulamalı kilitli bağımlılıklar (`requirements.txt`, `requirements-dev.txt`) oluşturuldu.
- Mimari dokümantasyon (`ARCHITECTURE.md`), görev takip listesi (`docs/TASKS.md`) ve `.env.example` eklendi.
- Phase 1 tamamlandı: FastAPI uygulama çekirdeği, yapılandırma, log maskeleme, standart hata zarfları ve Windows Known Folder destekli yol güvenliği eklendi.
- SQLite `PRAGMA user_version` migration sistemi (8 tablo, indeksler, foreign key ve yerleşik profil seed) ile yedekleme/geri yükleme uç noktaları oluşturuldu.
- Yerel güvenlik katmanı (`127.0.0.1` bağlama, `TrustedHostMiddleware`, `OriginGuardMiddleware`, `X-AAC-Token`, HMAC URL imzalama, CSP/nosniff/COOP başlıkları) ve çekirdek REST API uç noktaları geliştirildi.
- `services/tools.py` ile FFmpeg/FFprobe/Deno/yt-dlp keşfi ve `shell=False` alt süreç çalıştırıcı eklendi.
- Phase 2 tamamlandı: FFprobe medya analizi, SSRF korumalı YouTube URL politikası, izole `yt-dlp` analiz/indirici, FFmpeg çoklu format dönüştürme motoru (`mp3`, `wav`, `flac`, `m4a`, `aac`, `ogg`, `opus`, `Car Audio Compatibility`, `loudnorm` + `-ar`, sessizlik kesme, stream copy, FFprobe çıktı doğrulama) eklendi.
- Mutagen tabanlı metadata yazıcı (`ID3v2.3`, `ID3v1`, MP4, FLAC, Vorbis, Opus, WAV) ve kapak hazırlama eklendi.
- Windows uyumlu dosya yöneticisi, akış tabanlı dosya yükleme (`/api/v1/media/upload`), dönüştürme işlem hattı (`pipeline.py`) ve AsyncIO/thread kuyruk yöneticisi (`queue_manager.py`) eklendi.
- Phase 3 tamamlandı: Flutter Web & masaüstü uyumlu Material 3 arayüzü (`#0B1019`/`#151D2B`/`#202938`, `#7C3AED`, `#06B6D4`), Dark/Light/System tema, paketli Inter v4.1 yazı tipi, Ant Studyo ses dalgası logosu, TR/EN ARB yerelleştirme, 10 rotalı `GoRouter` ve daraltılabilir `AppShell`, Dashboard, Dönüştürücü, Geçmiş, Ayarlar ve Sistem Durumu ekranları eklendi.
- Phase 4 tamamlandı: Gerçek zamanlı WebSocket iş kuyruğu akışı (`/api/v1/ws/jobs`), toplu URL/playlist analizi (`/media/analyze-batch`), toplu kuyruğa ekleme/sıralama/yeniden deneme ve akış tabanlı ZIP dışa aktarma (`POST /jobs/export-zip`) eklendi.
- Phase 5 tamamlandı: Müzik Kütüphanesi (liste/grid, arama, faset filtreleme, eksik dosya tespiti, çöp kutusu/kalıcı silme), tekli ve toplu Mutagen metadata editörü, Oynatma Listeleri CRUD/sıralama/M3U ve HTTP `Range` (206) destekli `MiniAudioPlayerBar` eklendi.
- Phase 6 tamamlandı: Windows `DRIVE_REMOVABLE` USB bellek algılama (`usb_manager.py`), FAT32 & boş alan denetimi, araç uyumluluk aktarım seçenekleri, SHA-256 aktarım doğrulaması ve USB aktarım geçmişi eklendi.
- Phase 7 tamamlandı: Güvenli `yt-dlp`/`FFmpeg` güncelleyici (`updater.py` + rollback), sıkı CSP ve Windows MIME sabitleme (`main.py`), kapsamlı güvenlik/performans testleri (`test_security_and_perf.py`) eklendi.
- Phase 8 tamamlandı: `scripts/{setup.ps1,build.ps1,start.ps1,stop.ps1,update.ps1}` ve `start.bat`, `--no-web-resources-cdn` Flutter Web üretim derlemesi, PyInstaller Windows EXE (`dist/AntAudioConverter/AntAudioConverter.exe`) doğrulaması ve `README.md`/`ARCHITECTURE.md`/faz raporları tamamlandı.
