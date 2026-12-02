# Ant Audio Converter — Mimari Tasarım

**Marka:** Ant Studyo  
**Proje:** Ant Audio Converter  
**Çalışma Modeli:** Kişisel, yerel (localhost), tek kullanıcılı, bulut bağımsız

---

## 1. Mimari Kararlar ve Teknik Gerekçeler

1. **Monorepo Dizin Yapısı (`frontend/`, `backend/`, `scripts/`, `storage/`, `docs/`, `tools/`)**
   - *Gerekçe:* Mevcut Flutter şablonu silinmeden `frontend/` altına taşınarak web/masaüstü istemcisi ile Python backend tek depoda ayrıştırıldı. Production modunda FastAPI derlenmiş Flutter Web çıktısını doğrudan sunarak tek süreçli kullanım sağlar.
2. **Python 3.13 Sanal Ortamı (`backend/.venv` + `uv`)**
   - *Gerekçe:* Sistem PATH'inde bulunan Python 3.15 bazı ikili paketler ve PyInstaller için çok yenidir. `uv` ile izole Python 3.13.16 kurulumu kararlı wheel uyumluluğu ve "Python 3.12 veya uyumlu güncel kararlı sürüm" gereksinimini karşılar.
3. **Hash Sabitlemeli Bağımlılık Yönetimi (`requirements.in` → `requirements.txt`)**
   - *Gerekçe:* `uv pip compile --generate-hashes` ile tüm paketler ve alt bağımlılıklar SHA-256 hashleriyle sabitlenir; tekrarlanabilir ve tedarik zinciri güvenli kurulum sağlanır.
4. **Proje İçi İzole FFmpeg/FFprobe (`tools/ffmpeg/bin`)**
   - *Gerekçe:* Sistem PATH'ini veya yönetici yetkisi gerektiren ayarları değiştirmeden `gyan.dev` kaynaklı release-essentials paketi SHA-256 doğrulamasıyla proje içine alınır. Arama sırası: `AAC_FFMPEG_PATH` / `AAC_FFPROBE_PATH` ortam değişkeni → `tools/ffmpeg/bin` → sistem `PATH`.
5. **FastAPI + Senkron SQLAlchemy 2.x + SQLite (`WAL` + `foreign_keys=ON`)**
   - *Gerekçe:* Tek kullanıcılı yerel uygulamada gereksiz karmaşıklıktan kaçınılmıştır. Bloklayıcı veritabanı ve alt süreç işlemleri `asyncio.to_thread` ile iş parçacıklarında yürütülür; `busy_timeout=5000` ve WAL modu eşzamanlı okuma/yazma kararlılığı sağlar.
6. **Özel `PRAGMA user_version` Migration Mekanizması**
   - *Gerekçe:* Alembic bağımlılığı olmadan, PyInstaller gibi paketlenmiş ortamlarda da sorunsuz çalışan açık DDL tabanlı sürümleme sağlanır.
7. **Alt Süreç Yönetimi (`subprocess.Popen` + `shell=False` + `CREATE_NO_WINDOW`)**
   - *Gerekçe:* Windows üzerinde Uvicorn reload modu `SelectorEventLoop` kullanabildiğinden `asyncio.create_subprocess_exec` yerine iş parçacığı içinde `Popen(list_args, shell=False)` kullanılır. İptal ve timeout durumlarında `psutil` ile tüm süreç ağacı temizlenir.
8. **SSRF Korumalı URL Politikası ve Kanonik URL Yeniden İnşası**
   - *Gerekçe:* Yalnızca izinli HTTPS YouTube alan adları (`youtube.com`, `www.youtube.com`, `m.youtube.com`, `music.youtube.com`, `youtu.be`) kabul edilir; video/liste ID'si regex ile ayrıştırıldıktan sonra `yt-dlp` her zaman `--` ayracı ardından sıfırdan üretilen kanonik URL alır. Çerez, şifre veya erişim kontrolü aşma mekanizması kesinlikle eklenmez.
9. **Yerel Oturum ve HTTP Güvenlik Katmanı**
   - *Gerekçe:* Yalnızca `127.0.0.1` dinlenir. `TrustedHostMiddleware` (DNS rebinding koruması), `OriginGuard` (yabancı origin engelleme), süreç başına rastgele `X-AAC-Token` oturum başlığı (CSRF koruması), `<audio>` akışı için HMAC imzalı süreli URL (`exp`, `sig`) ve sıkı CSP başlıkları birlikte uygulanır.
10. **Backend Tabanlı Kapak Görseli Önbellekleme (`storage/cache/thumbnails`)**
    - *Gerekçe:* Tarayıcının üçüncü taraf CDN'lere doğrudan bağlanmasını önlemek için kapak görselleri yalnızca izinli `ytimg.com` / `yt3.ggpht.com` adreslerinden (yönlendirme kapalı, 5 MB limit) backend tarafından indirilir ve yerel API üzerinden sunulur.
11. **İzinli Çıktı Dizinleri ve Yol Güvenliği**
    - *Gerekçe:* Yazma işlemleri Windows Known Folder (`FOLDERID_Music` → `Ant Audio Converter`), kullanıcının açıkça onayladığı dizinler (`allowed_output_dirs`), uygulama `storage/` alanı ve (Phase 6'da) tespit edilen USB sürücüleriyle sınırlandırılır. Sistem dizinleri ve proje kaynak kod dizinleri yasaklıdır.
12. **Akış Tabanlı (Streaming) Dosya Yükleme**
    - *Gerekçe:* Büyük medya dosyalarının RAM'e veya sistem temp dizinine yığılmasını önlemek için `POST /api/v1/media/upload` ham akışı 1 MiB parçalar halinde `storage/temp/uploads/<uuid>/` altına yazar ve boyut sınırını akış sırasında denetler.

---

## 2. Sistem Bileşen Diyagramı

```mermaid
flowchart LR
    UI["Flutter Web / Windows Desktop"] -->|HTTP + X-AAC-Token| API["FastAPI REST API (/api/v1)"]
    UI -->|WebSocket ?token=| WS["WebSocket Hub (/api/v1/ws/jobs)"]
    API --> SEC["Güvenlik Katmanı (Host, Origin, Token, HMAC)"]
    API --> QM["Queue Manager (AsyncIO + Thread Pool)"]
    QM --> EB["EventBus"]
    EB --> WS
    QM --> DL["Downloader (yt-dlp + Deno)"]
    API --> SRCH["YouTube Search & Suggest (yt-dlp + TTL Cache)"]
    QM --> CONV["Converter (FFmpeg / FFprobe)"]
    QM --> META["Metadata (Mutagen)"]
    QM --> FM["File Manager (Known Folders / Safe Paths)"]
    API --> USB["USB Manager (Phase 6)"]
    API --> DB[("SQLite (WAL + FK)")]
    QM --> DB
```

---

## 3. İşlem Yaşam Döngüsü (Job State Machine)

```mermaid
stateDiagram-v2
    [*] --> Pending
    Pending --> Analyzing: Worker Slot Hazır
    Pending --> Cancelled: Kullanıcı İptali
    Analyzing --> Downloading: URL Kaynağı
    Analyzing --> Converting: Yerel / Upload Kaynağı
    Analyzing --> Failed: Analiz / Politika Hatası
    Downloading --> Converting: İndirme Tamam
    Downloading --> Cancelled: Kullanıcı İptali
    Downloading --> Failed: Ağ / Erişim Hatası
    Converting --> WritingMetadata: FFmpeg Başarılı
    Converting --> Cancelled: Kullanıcı İptali
    Converting --> Failed: Codec / Disk Hatası
    WritingMetadata --> Verifying: Etiketler Yazıldı
    Verifying --> Completed: FFprobe Doğrulandı + Taşındı
    Verifying --> Failed: Doğrulama Başarısız
    Analyzing --> Interrupted: Uygulama Kapatıldı
    Downloading --> Interrupted: Uygulama Kapatıldı
    Converting --> Interrupted: Uygulama Kapatıldı
```

---

## 4. Veritabanı Şeması (SQLite — `PRAGMA user_version = 2`)

- `jobs`: Kuyruk ve dönüştürme görev durumu, aşama, gerçek ilerleme, byte/hız/ETA metrikleri, hata kodları ve seçenek JSON'u (ses + video/altyazı seçenekleri dahil).
- `media_items`: Tamamlanan ses ve video dosyaları, codec/bitrate/çözünürlük/süre/örnekleme teknik bilgileri, etiket alanları, SHA-256 özeti ve dosya kayıp durumu.
- `playlists` & `playlist_items`: Kullanıcı oynatma listeleri ve sıralı parça ilişkileri (`ON DELETE CASCADE`).
- `conversion_profiles`: Yerleşik ve kullanıcı tanımlı dönüştürme profilleri (MP3 profilleri, WAV, FLAC, M4A, AAC, OGG, OPUS, Car Audio Compatibility).
- `download_history`: Yinelenen video/işlem takibi ve geçmiş kayıtları.
- `search_history`: YouTube arama geçmişi, filtre anlık görüntüsü ve çevrimdışı kelime tahmini kayıtları (Schema V2).
- `usb_transfer_history`: USB bellek aktarım kayıtları ve doğrulama sonuçları.
- `settings`: Kalıcı uygulama ayarları (anahtar-değer).

---

## 5. REST API Uç Noktaları (`/api/v1`)

### Sistem, Oturum ve Ayarlar (Phase 1)
- `GET /api/v1/health` — Kimlik doğrulama gerektirmeyen sağlık kontrolü
- `GET /api/v1/session` — Yerel oturum belirteci (`X-AAC-Token`) alma
- `GET /api/v1/system/status` — Araç sürümleri (`ffmpeg`, `ffprobe`, `yt-dlp`, `deno`), CPU/RAM/disk ve şema durumu
- `POST /api/v1/system/backup`, `GET /api/v1/system/backups`, `POST /api/v1/system/restore` — SQLite yedekleme ve bütünlük kontrollü geri yükleme
- `GET /api/v1/stats` — Gerçek kütüphane, arşiv boyutu, boş disk ve kuyruk istatistikleri
- `GET /api/v1/settings`, `PATCH /api/v1/settings`, `POST /api/v1/settings/reset` — Kalıcı kullanıcı ayarları
- `GET /api/v1/profiles` — Yerleşik ve özel dönüştürme profilleri
- `GET /api/v1/history` — Sayfalı dönüştürme geçmişi
- `GET /api/v1/fs/roots`, `GET /api/v1/fs/browse`, `POST /api/v1/fs/allowed-dirs` — Güvenli dizin tarama ve izinli klasör yönetimi

### Medya Analizi, Yükleme ve İşlem Kuyruğu (Phase 2)
- `POST /api/v1/media/analyze` — İzinli YouTube URL/playlist analizi, format keşfi, boyut tahmini ve kapak önbellekleme
- `POST /api/v1/media/upload` — Ham akış tabanlı (`application/octet-stream` + `X-Filename`) medya yükleme ve FFprobe doğrulama
- `POST /api/v1/media/local` — Yerel dosya salt-okunur FFprobe analizi
- `POST /api/v1/media/estimate` — Çıktı boyutu ve kalite yükseltme (`UPSCALE_NO_GAIN`) uyarısı hesaplama
- `GET /api/v1/media/thumbnails/{video_id}` — Önbellekteki kapak görseli sunumu
- `POST /api/v1/media/analyze-batch` — Çoklu bağlantı toplu ön analizi ve yineleme tespiti
- `POST /api/v1/jobs`, `GET /api/v1/jobs`, `GET /api/v1/jobs/{job_id}`, `POST /api/v1/jobs/{job_id}/cancel` — Dönüştürme işi oluşturma, listeleme, durum sorgulama ve iptal

### Toplu İşlem, Kuyruk Yönetimi ve WebSocket (Phase 4)
- `WS /api/v1/ws/jobs?token=` — Origin ve token doğrulamalı canlı iş kuyruğu ve USB aktarım akışı
- `POST /api/v1/jobs/batch`, `POST /api/v1/jobs/{job_id}/retry`, `POST /api/v1/jobs/reorder`, `POST /api/v1/jobs/clear-finished`
- `POST /api/v1/jobs/export-zip` — Seçili parçaları sıkıştırılmış ZIP olarak dışa aktarma

### Kütüphane, Müzik Oynatıcı ve Oynatma Listeleri (Phase 5)
- `GET /api/v1/library`, `GET /api/v1/library/facets`, `GET /api/v1/library/{id}` — Arama, filtreleme, sıralama ve disk varlığı doğrulama
- `GET /api/v1/library/{id}/stream`, `GET /api/v1/library/{id}/download`, `GET /api/v1/library/{id}/cover` — HTTP Range destekli ve HMAC imzalı medya sunumu
- `PATCH /api/v1/library/{id}/metadata`, `POST /api/v1/library/batch-metadata`, `PATCH /api/v1/library/{id}/rename`, `POST /api/v1/library/{id}/open-folder`, `DELETE /api/v1/library/{id}`
- `GET/POST /api/v1/playlists`, `GET/PATCH/DELETE /api/v1/playlists/{id}`, `POST/DELETE /api/v1/playlists/{id}/items`, `POST /api/v1/playlists/{id}/reorder`, `GET /api/v1/playlists/{id}/m3u`

### USB Bellek Yöneticisi, Araç Güncellemeleri ve YouTube Keşif API'si
- `GET /api/v1/usb/drives`, `POST /api/v1/usb/transfer`, `GET /api/v1/usb/transfers` — Win32 çıkarılabilir bellek tespiti, FAT32 kontrolü, doğrulanmış kopyalama ve M3U oluşturma
- `GET /api/v1/system/updates/check`, `POST /api/v1/system/updates/apply/{target}`, `POST /api/v1/system/updates/rollback/{target}` — Kontrollü güncelleme ve geri alma
- `GET /api/v1/search/suggest`, `POST /api/v1/search`, `GET /api/v1/search/history`, `DELETE /api/v1/search/history/{id}`, `DELETE /api/v1/search/history`, `GET /api/v1/search/thumbnail/{video_id}` — Yerel + canlı kelime tahmini, gelişmiş YouTube araması ve HMAC imzalı küçük resim sunumu

