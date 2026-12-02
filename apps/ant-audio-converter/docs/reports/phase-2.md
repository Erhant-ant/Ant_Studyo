# Phase 2 Raporu — Ses Dönüştürme Motoru ve İşlem Hattı

**Aşama Adı:** Phase 2 — Conversion Engine  
**Tarih:** 2026-12-01  
**Proje:** Ant Audio Converter (Ant Studyo)

---

## 1. Tamamlanan Görevler

- `services/probe.py` (FFprobe JSON medya inceleme, ses/video akışı doğrulama) ve `services/url_policy.py` (SSRF korumalı YouTube URL doğrulama ve kanonik URL üretimi; video, shorts, embed, live, playlist ve thumbnail allowlist'i) geliştirildi.
- `services/downloader.py` yazıldı: İzole `yt-dlp` alt süreci (`--ignore-config`, `--js-runtimes deno:...`, `--`, `AACPROG` progress template), hata kodu eşleme (`ACCESS_RESTRICTED`, `AGE_RESTRICTED`, `MEMBERS_ONLY`, `GEO_RESTRICTED`, `UNAVAILABLE`, `NETWORK_ERROR`, `LIVE_NOT_SUPPORTED`), mevcut olmayan metadata alanlarını uydurmayan analiz ayrıştırıcı ve backend taraflı kapak önbellekleme (`storage/cache/thumbnails`, yönlendirme kapalı, 5 MB limit).
- `services/converter.py` yazıldı: Tüm çıktı formatları (`mp3`, `wav`, `flac`, `m4a`, `aac`, `ogg`, `opus`), MP3 64–320 kbps CBR ve VBR (`-q:a 0/2/4`), **Car Audio Compatibility** modu (44.1 kHz, 2 kanal, 192 kbps CBR varsayılan, 128/256/320 seçenekli, ID3v2.3 + isteğe bağlı ID3v1), `loudnorm` ile zorunlu `-ar`, `silencedetect` ön geçişli sessizlik kesme, gereksiz yeniden kodlamayı önleyen `can_stream_copy`, boyut tahmini, `UPSCALE_NO_GAIN` uyarısı ve FFprobe çıktı doğrulaması (`verify_output`).
- `services/metadata.py` yazıldı: Mutagen ile MP3 (`ID3v2.3` + isteğe bağlı `ID3v1`), M4A (`MP4`), FLAC, OGG Vorbis, OPUS ve WAV (`ID3`) etiket yazma/okuma, Türkçe/Kürtçe UTF-8 desteği, isteğe bağlı başlık ayrıştırma (`parse_title`) ve FFmpeg tabanlı kapak boyutlandırma (`prepare_cover`).
- `services/file_manager.py` yazıldı: Windows ayrılmış cihaz adları (`CON`, `NUL`, `COM¹` vb.), geçersiz karakter temizleme, Türkçe/Kürtçe karakter koruma veya ASCII transliterasyon, 150 UTF-16 bileşen ve 250 karakter tam yol sınırı, şablon güvenliği, çakışma yönetimi (`rename`/`skip`/`overwrite`), boş disk alanı kontrolü (`DISK_FULL`), atomik hedef taşıma ve streaming SHA-256 hesaplama.
- `services/events.py`, `services/pipeline.py` ve `services/queue_manager.py` yazıldı: AsyncIO + thread pool tabanlı iş kuyruğu (`concurrency` 1–4, `psutil` RAM/CPU eşiği), gerçek ilerleme takibi, iptal (`JOB_CANCELLED`), geçici dosya temizliği, yükleme kaynak temizliği ve uygulama yeniden başlatıldığında yarım kalan işleri `interrupted` olarak işaretleme.
- `schemas/jobs.py`, `schemas/media.py`, `api/media.py` (`/media/analyze`, `/media/upload`, `/media/local`, `/media/estimate`, `/media/thumbnails/{video_id}`) ve `api/jobs.py` (`POST/GET /jobs`, `GET /jobs/{id}`, `POST /jobs/{id}/cancel`) oluşturuldu ve `main.py` lifespan'ine bağlandı.
- Canlı sunucu duman testi (`127.0.0.1:8765`) ve izinli CC-BY YouTube canlı ağ testi çalıştırılıp doğrulandı.

## 2. Oluşturulan Dosyalar

- `backend/app/schemas/{jobs.py,media.py}`
- `backend/app/services/{probe.py,url_policy.py,file_manager.py,metadata.py,converter.py,downloader.py,events.py,pipeline.py,queue_manager.py}`
- `backend/app/api/{media.py,jobs.py}`
- `backend/tests/{test_url_policy.py,test_file_manager.py,test_converter_args.py,test_conversion.py,test_metadata.py,test_downloader_parsing.py,test_jobs_api.py}`
- `backend/tests/network/test_youtube_live.py`
- `docs/reports/phase-2.md`

## 3. Değiştirilen Dosyalar

- `backend/app/api/router.py`, `backend/app/main.py`
- `backend/tests/conftest.py` (sentetik FFmpeg test medyaları eklendi)
- `ARCHITECTURE.md`, `docs/TASKS.md`, `CHANGELOG.md`

## 4. Test Edilen Özellikler ve Sonuçlar

- `ruff check app tests`: **All checks passed!** (0 hata)
- `pytest -q` (ardışık 2 tam çalıştırma):
  - 1. koşu: **72 passed, 0 failed, 1 deselected** (`network` hariç, 11.59s)
  - 2. koşu: **72 passed, 0 failed, 1 deselected** (`network` hariç, 11.72s)
- `pytest -m network -v -s` (isteğe bağlı canlı ağ testi):
  - `test_youtube_cc_by_live_analyze_and_download` (Blender Foundation CC-BY `aqz-KE-bpKQ`): **1 passed, 0 failed, 72 deselected** (12.47s) — `yt-dlp 2026.11.23` + `deno 2.9.7` ile çerez kullanmadan analiz ve ses indirme + FFprobe doğrulaması başarılı oldu.
- Canlı Sunucu Duman Testi (`http://127.0.0.1:8765`):
  - `GET /api/v1/health` → `{"status":"ok","version":"1.0.0"}`
  - `GET /api/v1/session` → `header_name: X-AAC-Token`
  - `GET /api/v1/system/status` → `schema_version=1`, `output_dir=%USERPROFILE%\Music\Ant Audio Converter`, `ffmpeg=True`, `ffprobe=True`, `yt_dlp=True`, `deno=True`
  - `GET /api/docs` → `HTTP 200`

- **Başarılı Test Sayısı:** 72 (varsayılan paket) + 1 (canlı ağ testi) = 73 toplam test başarılı
- **Başarısız Test Sayısı:** 0
- **Atlanan (Deselected) Test Sayısı:** Varsayılan koşuda 1 (`network` işaretli test `pyproject.toml` gereği hariç tutulur)

## 5. Tespit Edilen Hatalar ve Çözülen Sorunlar

1. **Sessizlik Kesme Sonu Tespiti (`converter.py`):** FFmpeg `silencedetect` filtresi dosya sonuna (EOF) kadar süren sessizlikte EOF zaman damgasında `silence_end` yayınladığı için sondaki 2 saniyelik sessizlik kesilmemişti. `ends_at_eof` kontrolü (`abs(ends_after[-1] - duration_sec) <= 0.15`) eklenerek 7 saniyelik sessizlik dolgulu dosya ~3 saniyeye indirgendi.
2. **SQLAlchemy Unit-of-Work Ekleme Sırası (`pipeline.py`):** `MediaItem` ve `DownloadHistory` aynı transaction içinde eklendiğinde `DownloadHistory.media_item_id` FK kısıtı `MediaItem` insert'inden önce çalışabildiği için `IntegrityError` oluştu. `MediaItem` eklendikten sonra `db.flush()` çağrısı eklenerek sorun giderildi.
3. **İptal Testi Kararlılığı Planlaması:** İptal testlerinin hızlı makinede erken bitip flake üretmemesi için sentetik `long_wav` 600s ve iptal test profili MP3 CBR 320 olarak ayarlandı; tüm doğrulamalar korunarak ardışık 2 koşuda kararlı geçti.
4. **Sapmalar (Deviations):** Testlerin kullanıcının gerçek `Music\Ant Audio Converter` klasörüne dokunmaması için `Settings` sınıfına `default_output_dir_override` alanı eklendi; üretim çalışmasında varsayılan olarak Windows `FOLDERID_Music\Ant Audio Converter` kullanılmaya devam edilmektedir (`%USERPROFILE%\Music\Ant Audio Converter` canlı duman testinde doğrulandı).

## 6. Kalan Teknik Borçlar ve Bilinen Sınırlamalar

- `/api/docs` Swagger UI arayüzü varlıklarını CDN üzerinden yüklemektedir; geliştirme amaçlı dokümantasyondur ve yerel paketlenmesi Phase 7'de ele alınacaktır.
- `/api/v1/media/local` ve `local_path` işleri yasaklı sistem/kod dizinleri dışındaki kullanıcı dosyalarını salt-okunur okuyabilmektedir; bu davranış tasarım gereğidir, orijinal dosyalar değiştirilmez/silinmez ve `X-AAC-Token` oturum koruması altındadır.
- Ham ADTS `aac` formatı gömülü metadata etiketlerini desteklemediği için `METADATA_UNSUPPORTED` uyarısı üretir (metadata için `m4a` önerilir).
- Toplu dönüştürme (`POST /jobs/batch`), WebSocket akışı (`/ws/jobs`), Kütüphane/Müzik Oynatıcı (Phase 5) ve USB Yöneticisi (Phase 6) sonraki aşamalarda eklenecektir.

## 7. Güvenlik Değerlendirmesi

- `app/` dizini içinde hiçbir yerde `shell=True` bulunmadığı otomatik testle (`test_no_shell_true_in_backend_app`) doğrulandı.
- SSRF/URL politikası (`test_url_policy.py` — 27 parametrik test) loopback IP'leri, cloud metadata (`169.254.169.254`), `file://`, `javascript:`, `data:`, userinfo (`@`), standart dışı portları, IPv6/punycode hostları ve geçersiz/karakter enjeksiyonlu ID'leri reddeder; `yt-dlp`'ye yalnızca `--` ardından yeniden inşa edilmiş kanonik URL iletilir.
- Çerez toplama, parola isteme veya erişim/DRM aşma mekanizması yoktur.
- Yüklemeler ham akış (`application/octet-stream`) olarak 1 MiB parçalarla `storage/temp/uploads/<uuid>/` altına yazılır, boyut sınırı akışta denetlenir ve FFprobe doğrulamasından geçmeyen dosyalar silinir.

## 8. Tamamlanma Yüzdesi

- **Phase 2 Tamamlanma Yüzdesi:** %100 (9/9 görev tamamlandı)
- **Proje Genel Tamamlanma Yüzdesi:** %62 (21/34 toplam görev tamamlandı)

## 9. Bir Sonraki Aşama

Planlama modeli incelemesi sonrasında **Phase 3 — Frontend & Design System** (Flutter Web arayüzü, tema sistemi, Ant Studyo logosu, TR/EN ARB lokalizasyon, GoRouter navigasyon, responsive sidebar ve Dashboard).

## 10. Çalıştırılması Gereken PowerShell Komutları

```powershell
Set-Location backend
.venv\Scripts\python.exe -m ruff check app tests
.venv\Scripts\python.exe -m pytest -q
# İsteğe bağlı canlı ağ testi:
.venv\Scripts\python.exe -m pytest -m network -q
```

## 11. Önerilen Git Komutları

```powershell
git add backend/ ARCHITECTURE.md CHANGELOG.md docs/TASKS.md docs/reports/phase-2.md
git commit -m "feat(phase-2): implement FFmpeg conversion engine, yt-dlp pipeline, metadata writer, and queue core"
```
