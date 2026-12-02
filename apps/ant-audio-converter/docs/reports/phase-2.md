# Phase 2 Raporu â€” Ses DÃ¶nÃ¼ÅŸtÃ¼rme Motoru ve Ä°ÅŸlem HattÄ±

**AÅŸama AdÄ±:** Phase 2 â€” Conversion Engine  
**Tarih:** 2026-12-01  
**Proje:** Ant Audio Converter (Ant Studyo)

---

## 1. Tamamlanan GÃ¶revler

- `services/probe.py` (FFprobe JSON medya inceleme, ses/video akÄ±ÅŸÄ± doÄŸrulama) ve `services/url_policy.py` (SSRF korumalÄ± YouTube URL doÄŸrulama ve kanonik URL Ã¼retimi; video, shorts, embed, live, playlist ve thumbnail allowlist'i) geliÅŸtirildi.
- `services/downloader.py` yazÄ±ldÄ±: Ä°zole `yt-dlp` alt sÃ¼reci (`--ignore-config`, `--js-runtimes deno:...`, `--`, `AACPROG` progress template), hata kodu eÅŸleme (`ACCESS_RESTRICTED`, `AGE_RESTRICTED`, `MEMBERS_ONLY`, `GEO_RESTRICTED`, `UNAVAILABLE`, `NETWORK_ERROR`, `LIVE_NOT_SUPPORTED`), mevcut olmayan metadata alanlarÄ±nÄ± uydurmayan analiz ayrÄ±ÅŸtÄ±rÄ±cÄ± ve backend taraflÄ± kapak Ã¶nbellekleme (`storage/cache/thumbnails`, yÃ¶nlendirme kapalÄ±, 5 MB limit).
- `services/converter.py` yazÄ±ldÄ±: TÃ¼m Ã§Ä±ktÄ± formatlarÄ± (`mp3`, `wav`, `flac`, `m4a`, `aac`, `ogg`, `opus`), MP3 64â€“320 kbps CBR ve VBR (`-q:a 0/2/4`), **Car Audio Compatibility** modu (44.1 kHz, 2 kanal, 192 kbps CBR varsayÄ±lan, 128/256/320 seÃ§enekli, ID3v2.3 + isteÄŸe baÄŸlÄ± ID3v1), `loudnorm` ile zorunlu `-ar`, `silencedetect` Ã¶n geÃ§iÅŸli sessizlik kesme, gereksiz yeniden kodlamayÄ± Ã¶nleyen `can_stream_copy`, boyut tahmini, `UPSCALE_NO_GAIN` uyarÄ±sÄ± ve FFprobe Ã§Ä±ktÄ± doÄŸrulamasÄ± (`verify_output`).
- `services/metadata.py` yazÄ±ldÄ±: Mutagen ile MP3 (`ID3v2.3` + isteÄŸe baÄŸlÄ± `ID3v1`), M4A (`MP4`), FLAC, OGG Vorbis, OPUS ve WAV (`ID3`) etiket yazma/okuma, TÃ¼rkÃ§e/KÃ¼rtÃ§e UTF-8 desteÄŸi, isteÄŸe baÄŸlÄ± baÅŸlÄ±k ayrÄ±ÅŸtÄ±rma (`parse_title`) ve FFmpeg tabanlÄ± kapak boyutlandÄ±rma (`prepare_cover`).
- `services/file_manager.py` yazÄ±ldÄ±: Windows ayrÄ±lmÄ±ÅŸ cihaz adlarÄ± (`CON`, `NUL`, `COMÂ¹` vb.), geÃ§ersiz karakter temizleme, TÃ¼rkÃ§e/KÃ¼rtÃ§e karakter koruma veya ASCII transliterasyon, 150 UTF-16 bileÅŸen ve 250 karakter tam yol sÄ±nÄ±rÄ±, ÅŸablon gÃ¼venliÄŸi, Ã§akÄ±ÅŸma yÃ¶netimi (`rename`/`skip`/`overwrite`), boÅŸ disk alanÄ± kontrolÃ¼ (`DISK_FULL`), atomik hedef taÅŸÄ±ma ve streaming SHA-256 hesaplama.
- `services/events.py`, `services/pipeline.py` ve `services/queue_manager.py` yazÄ±ldÄ±: AsyncIO + thread pool tabanlÄ± iÅŸ kuyruÄŸu (`concurrency` 1â€“4, `psutil` RAM/CPU eÅŸiÄŸi), gerÃ§ek ilerleme takibi, iptal (`JOB_CANCELLED`), geÃ§ici dosya temizliÄŸi, yÃ¼kleme kaynak temizliÄŸi ve uygulama yeniden baÅŸlatÄ±ldÄ±ÄŸÄ±nda yarÄ±m kalan iÅŸleri `interrupted` olarak iÅŸaretleme.
- `schemas/jobs.py`, `schemas/media.py`, `api/media.py` (`/media/analyze`, `/media/upload`, `/media/local`, `/media/estimate`, `/media/thumbnails/{video_id}`) ve `api/jobs.py` (`POST/GET /jobs`, `GET /jobs/{id}`, `POST /jobs/{id}/cancel`) oluÅŸturuldu ve `main.py` lifespan'ine baÄŸlandÄ±.
- CanlÄ± sunucu duman testi (`127.0.0.1:8765`) ve izinli CC-BY YouTube canlÄ± aÄŸ testi Ã§alÄ±ÅŸtÄ±rÄ±lÄ±p doÄŸrulandÄ±.

## 2. OluÅŸturulan Dosyalar

- `backend/app/schemas/{jobs.py,media.py}`
- `backend/app/services/{probe.py,url_policy.py,file_manager.py,metadata.py,converter.py,downloader.py,events.py,pipeline.py,queue_manager.py}`
- `backend/app/api/{media.py,jobs.py}`
- `backend/tests/{test_url_policy.py,test_file_manager.py,test_converter_args.py,test_conversion.py,test_metadata.py,test_downloader_parsing.py,test_jobs_api.py}`
- `backend/tests/network/test_youtube_live.py`
- `docs/reports/phase-2.md`

## 3. DeÄŸiÅŸtirilen Dosyalar

- `backend/app/api/router.py`, `backend/app/main.py`
- `backend/tests/conftest.py` (sentetik FFmpeg test medyalarÄ± eklendi)
- `ARCHITECTURE.md`, `docs/TASKS.md`, `CHANGELOG.md`

## 4. Test Edilen Ã–zellikler ve SonuÃ§lar

- `ruff check app tests`: **All checks passed!** (0 hata)
- `pytest -q` (ardÄ±ÅŸÄ±k 2 tam Ã§alÄ±ÅŸtÄ±rma):
  - 1. koÅŸu: **72 passed, 0 failed, 1 deselected** (`network` hariÃ§, 11.59s)
  - 2. koÅŸu: **72 passed, 0 failed, 1 deselected** (`network` hariÃ§, 11.72s)
- `pytest -m network -v -s` (isteÄŸe baÄŸlÄ± canlÄ± aÄŸ testi):
  - `test_youtube_cc_by_live_analyze_and_download` (Blender Foundation CC-BY `aqz-KE-bpKQ`): **1 passed, 0 failed, 72 deselected** (12.47s) â€” `yt-dlp 2026.11.23` + `deno 2.9.7` ile Ã§erez kullanmadan analiz ve ses indirme + FFprobe doÄŸrulamasÄ± baÅŸarÄ±lÄ± oldu.
- CanlÄ± Sunucu Duman Testi (`http://127.0.0.1:8765`):
  - `GET /api/v1/health` â†’ `{"status":"ok","version":"1.0.0"}`
  - `GET /api/v1/session` â†’ `header_name: X-AAC-Token`
  - `GET /api/v1/system/status` â†’ `schema_version=1`, `output_dir=C:\Users\<USER>\Music\Ant Audio Converter`, `ffmpeg=True`, `ffprobe=True`, `yt_dlp=True`, `deno=True`
  - `GET /api/docs` â†’ `HTTP 200`

- **BaÅŸarÄ±lÄ± Test SayÄ±sÄ±:** 72 (varsayÄ±lan paket) + 1 (canlÄ± aÄŸ testi) = 73 toplam test baÅŸarÄ±lÄ±
- **BaÅŸarÄ±sÄ±z Test SayÄ±sÄ±:** 0
- **Atlanan (Deselected) Test SayÄ±sÄ±:** VarsayÄ±lan koÅŸuda 1 (`network` iÅŸaretli test `pyproject.toml` gereÄŸi hariÃ§ tutulur)

## 5. Tespit Edilen Hatalar ve Ã‡Ã¶zÃ¼len Sorunlar

1. **Sessizlik Kesme Sonu Tespiti (`converter.py`):** FFmpeg `silencedetect` filtresi dosya sonuna (EOF) kadar sÃ¼ren sessizlikte EOF zaman damgasÄ±nda `silence_end` yayÄ±nladÄ±ÄŸÄ± iÃ§in sondaki 2 saniyelik sessizlik kesilmemiÅŸti. `ends_at_eof` kontrolÃ¼ (`abs(ends_after[-1] - duration_sec) <= 0.15`) eklenerek 7 saniyelik sessizlik dolgulu dosya ~3 saniyeye indirgendi.
2. **SQLAlchemy Unit-of-Work Ekleme SÄ±rasÄ± (`pipeline.py`):** `MediaItem` ve `DownloadHistory` aynÄ± transaction iÃ§inde eklendiÄŸinde `DownloadHistory.media_item_id` FK kÄ±sÄ±tÄ± `MediaItem` insert'inden Ã¶nce Ã§alÄ±ÅŸabildiÄŸi iÃ§in `IntegrityError` oluÅŸtu. `MediaItem` eklendikten sonra `db.flush()` Ã§aÄŸrÄ±sÄ± eklenerek sorun giderildi.
3. **Ä°ptal Testi KararlÄ±lÄ±ÄŸÄ± PlanlamasÄ±:** Ä°ptal testlerinin hÄ±zlÄ± makinede erken bitip flake Ã¼retmemesi iÃ§in sentetik `long_wav` 600s ve iptal test profili MP3 CBR 320 olarak ayarlandÄ±; tÃ¼m doÄŸrulamalar korunarak ardÄ±ÅŸÄ±k 2 koÅŸuda kararlÄ± geÃ§ti.
4. **Sapmalar (Deviations):** Testlerin kullanÄ±cÄ±nÄ±n gerÃ§ek `Music\Ant Audio Converter` klasÃ¶rÃ¼ne dokunmamasÄ± iÃ§in `Settings` sÄ±nÄ±fÄ±na `default_output_dir_override` alanÄ± eklendi; Ã¼retim Ã§alÄ±ÅŸmasÄ±nda varsayÄ±lan olarak Windows `FOLDERID_Music\Ant Audio Converter` kullanÄ±lmaya devam edilmektedir (`C:\Users\<USER>\Music\Ant Audio Converter` canlÄ± duman testinde doÄŸrulandÄ±).

## 6. Kalan Teknik BorÃ§lar ve Bilinen SÄ±nÄ±rlamalar

- `/api/docs` Swagger UI arayÃ¼zÃ¼ varlÄ±klarÄ±nÄ± CDN Ã¼zerinden yÃ¼klemektedir; geliÅŸtirme amaÃ§lÄ± dokÃ¼mantasyondur ve yerel paketlenmesi Phase 7'de ele alÄ±nacaktÄ±r.
- `/api/v1/media/local` ve `local_path` iÅŸleri yasaklÄ± sistem/kod dizinleri dÄ±ÅŸÄ±ndaki kullanÄ±cÄ± dosyalarÄ±nÄ± salt-okunur okuyabilmektedir; bu davranÄ±ÅŸ tasarÄ±m gereÄŸidir, orijinal dosyalar deÄŸiÅŸtirilmez/silinmez ve `X-AAC-Token` oturum korumasÄ± altÄ±ndadÄ±r.
- Ham ADTS `aac` formatÄ± gÃ¶mÃ¼lÃ¼ metadata etiketlerini desteklemediÄŸi iÃ§in `METADATA_UNSUPPORTED` uyarÄ±sÄ± Ã¼retir (metadata iÃ§in `m4a` Ã¶nerilir).
- Toplu dÃ¶nÃ¼ÅŸtÃ¼rme (`POST /jobs/batch`), WebSocket akÄ±ÅŸÄ± (`/ws/jobs`), KÃ¼tÃ¼phane/MÃ¼zik OynatÄ±cÄ± (Phase 5) ve USB YÃ¶neticisi (Phase 6) sonraki aÅŸamalarda eklenecektir.

## 7. GÃ¼venlik DeÄŸerlendirmesi

- `app/` dizini iÃ§inde hiÃ§bir yerde `shell=True` bulunmadÄ±ÄŸÄ± otomatik testle (`test_no_shell_true_in_backend_app`) doÄŸrulandÄ±.
- SSRF/URL politikasÄ± (`test_url_policy.py` â€” 27 parametrik test) loopback IP'leri, cloud metadata (`169.254.169.254`), `file://`, `javascript:`, `data:`, userinfo (`@`), standart dÄ±ÅŸÄ± portlarÄ±, IPv6/punycode hostlarÄ± ve geÃ§ersiz/karakter enjeksiyonlu ID'leri reddeder; `yt-dlp`'ye yalnÄ±zca `--` ardÄ±ndan yeniden inÅŸa edilmiÅŸ kanonik URL iletilir.
- Ã‡erez toplama, parola isteme veya eriÅŸim/DRM aÅŸma mekanizmasÄ± yoktur.
- YÃ¼klemeler ham akÄ±ÅŸ (`application/octet-stream`) olarak 1 MiB parÃ§alarla `storage/temp/uploads/<uuid>/` altÄ±na yazÄ±lÄ±r, boyut sÄ±nÄ±rÄ± akÄ±ÅŸta denetlenir ve FFprobe doÄŸrulamasÄ±ndan geÃ§meyen dosyalar silinir.

## 8. Tamamlanma YÃ¼zdesi

- **Phase 2 Tamamlanma YÃ¼zdesi:** %100 (9/9 gÃ¶rev tamamlandÄ±)
- **Proje Genel Tamamlanma YÃ¼zdesi:** %62 (21/34 toplam gÃ¶rev tamamlandÄ±)

## 9. Bir Sonraki AÅŸama

Planlama modeli incelemesi sonrasÄ±nda **Phase 3 â€” Frontend & Design System** (Flutter Web arayÃ¼zÃ¼, tema sistemi, Ant Studyo logosu, TR/EN ARB lokalizasyon, GoRouter navigasyon, responsive sidebar ve Dashboard).

## 10. Ã‡alÄ±ÅŸtÄ±rÄ±lmasÄ± Gereken PowerShell KomutlarÄ±

```powershell
Set-Location backend
.venv\Scripts\python.exe -m ruff check app tests
.venv\Scripts\python.exe -m pytest -q
# Ä°steÄŸe baÄŸlÄ± canlÄ± aÄŸ testi:
.venv\Scripts\python.exe -m pytest -m network -q
```

## 11. Ã–nerilen Git KomutlarÄ±

```powershell
git add backend/ ARCHITECTURE.md CHANGELOG.md docs/TASKS.md docs/reports/phase-2.md
git commit -m "feat(phase-2): implement FFmpeg conversion engine, yt-dlp pipeline, metadata writer, and queue core"
```
