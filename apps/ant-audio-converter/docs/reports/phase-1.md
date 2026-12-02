# Phase 1 Raporu — Backend Temeli

**Aşama Adı:** Phase 1 — Backend Foundation  
**Tarih:** 2026-12-01  
**Proje:** Ant Audio Converter (Ant Studyo)

---

## 1. Tamamlanan Görevler

- `core/config.py`, `core/paths.py`, `core/logging.py`, `core/errors.py` çekirdek altyapısı geliştirildi (loopback host doğrulama, Windows `SHGetKnownFolderPath` ile gerçek Music/Desktop/Downloads dizinleri, yazma testi destekli izinli çıktı dizini doğrulaması, loglarda token/imza/query maskeleme, standart JSON hata zarfı).
- `core/database.py` ve `core/migrations.py` ile WAL + `foreign_keys=ON` + `PRAGMA user_version=1` şeması kuruldu: 8 tablo (`jobs`, `media_items`, `playlists`, `playlist_items`, `conversion_profiles`, `download_history`, `usb_transfer_history`, `settings`), indeksler, yabancı anahtar kısıtları ve 14 yerleşik dönüştürme profili + varsayılan ayar seed'i eklendi.
- `models/` altında SQLAlchemy 2.0 tipli ORM modelleri, `schemas/` altında Pydantic doğrulama şemaları, `repositories/` altında veri erişim katmanı yazıldı.
- `core/security.py` geliştirildi: süreç başına `X-AAC-Token`, HMAC imzalı süreli medya URL doğrulaması, `TrustedHostMiddleware`, `OriginGuardMiddleware`, `SecurityHeadersMiddleware` (CSP, `nosniff`, `no-referrer`, `same-origin`, `DENY`) ve yalnızca `dev_mode` açıkken etkinleşen CORS yapılandırması kuruldu.
- `services/tools.py` eklendi (Phase 2 alt süreç altyapısı erken bağlanarak `/system/status` için gerçek araç ve sürüm tespiti sağlandı).
- Çekirdek REST uç noktaları (`/api/v1/health`, `/session`, `/system/status`, `/system/backup`, `/system/backups`, `/system/restore`, `/stats`, `/settings`, `/settings/reset`, `/profiles`, `/history`, `/fs/roots`, `/fs/browse`, `/fs/allowed-dirs`) ve `main.py` lifespan + `/api/docs` + opsiyonel SPA sunumu oluşturuldu.

## 2. Oluşturulan Dosyalar

- `backend/app/core/{config.py,paths.py,logging.py,errors.py,database.py,migrations.py,security.py}`
- `backend/app/models/{__init__.py,base.py,job.py,media.py,playlist.py,profile.py,history.py,setting.py}`
- `backend/app/schemas/{common.py,settings.py,system.py,profiles.py,history.py}`
- `backend/app/repositories/{settings_repo.py,profile_repo.py,job_repo.py,media_repo.py,history_repo.py}`
- `backend/app/services/tools.py`
- `backend/app/api/{router.py,health.py,session.py,system.py,stats.py,settings.py,profiles.py,history.py,fs.py}`
- `backend/app/main.py`
- `backend/tests/{conftest.py,test_health.py,test_security.py,test_migrations.py,test_settings.py,test_fs.py,test_backup.py}`

## 3. Değiştirilen Dosyalar

- `backend/pyproject.toml` (`asyncio_default_fixture_loop_scope = "function"` eklendi)
- `docs/TASKS.md`, `CHANGELOG.md`

## 4. Test Edilen Özellikler ve Sonuçlar

- `ruff check app tests`: **All checks passed!** (0 hata)
- `pytest -q`: **16 passed, 0 failed** (3.14s):
  - `test_health.py` (2 test): token gerektirmeyen health, system/status, stats, profiles, history
  - `test_security.py` (7 test): kötü `Host` (400), yabancı `Origin` (403), eksik/hatalı `X-AAC-Token` (401), `cross-site` session engeli (403), HMAC imza doğrulama/süre aşımı, CSP/güvenlik başlıkları ve production modda CORS kapalı olması, non-loopback host reddi
  - `test_migrations.py` (1 test): 8 tablo, tüm indeksler, `integrity_check=ok`, FK ihlal reddi, idempotent tekrar çalıştırma
  - `test_settings.py` (2 test): varsayılanlar, patch, yeni uygulama örneği üzerinde kalıcılık, reset, geçersiz değer 422, sistem ve uygulama kaynak dizini reddi (403)
  - `test_fs.py` (2 test): kök dizinler, listeleme, `..` traversal reddi (422) ve yasaklı dizin reddi (403)
  - `test_backup.py` (2 test): SQLite backup + bütünlük kontrollü restore döngüsü ve traversal dosya adı reddi

- **Başarılı Test Sayısı:** 16
- **Başarısız Test Sayısı:** 0

## 5. Tespit Edilen Hatalar ve Çözülen Sorunlar

- İlk `ruff` taramasında 16 satır uzunluğu / Python 3.13 stil uyarısı tespit edildi (`E501`, `UP012`, `UP046`); tümü düzeltildi.
- `pytest-asyncio` fixture döngü kapsamı uyarısı `pyproject.toml` ayarıyla giderildi.

## 6. Kalan Teknik Borçlar

- Dönüştürme motoru, URL analiz/indirme, metadata yazma ve iş kuyruğu uç noktaları Phase 2'de eklenecektir.
- `TestClient` kullanımından kaynaklanan harici `StarletteDeprecationWarning` (`httpx2`) bilgi amaçlıdır (FastAPI/Starlette iç uyarısı).

## 7. Güvenlik Değerlendirmesi

- Backend yalnızca loopback (`127.0.0.1`, `::1`, `localhost`) adreslerini kabul edecek şekilde sınırlandırıldı.
- DNS rebinding (`TrustedHostMiddleware`), CSRF (`X-AAC-Token` + `OriginGuardMiddleware` + `Sec-Fetch-Site` kontrolü), path traversal ve sistem/kaynak dizinlerine yazma korumaları testlerle doğrulandı.
- Tüm hatalar standart JSON zarfıyla döndürülüp stack trace sızıntısı önlendi; log filtresi hassas token ve query parametrelerini maskeler.

## 8. Tamamlanma Yüzdesi

- **Phase 1 Tamamlanma Yüzdesi:** %100 (6/6 görev tamamlandı)
- **Proje Genel Tamamlanma Yüzdesi:** %35 (12/34 toplam görev tamamlandı)

## 9. Bir Sonraki Aşama

**Phase 2 — Conversion Engine:** FFmpeg/FFprobe dönüştürme motoru, SSRF korumalı YouTube URL politikası, izole `yt-dlp` indirici/analizörü, Mutagen etiket yazıcı, güvenli dosya yöneticisi, işlem hattı, kuyruk yöneticisi ve kapsamlı sentetik medya testleri.

## 10. Çalıştırılması Gereken PowerShell Komutları

```powershell
Set-Location backend
.venv\Scripts\python.exe -m ruff check app tests
.venv\Scripts\python.exe -m pytest -q
```

## 11. Önerilen Git Komutları

```powershell
git add backend/ docs/TASKS.md docs/reports/phase-1.md CHANGELOG.md
git commit -m "feat(phase-1): implement FastAPI core, SQLite migrations, security layer, and base API"
```
