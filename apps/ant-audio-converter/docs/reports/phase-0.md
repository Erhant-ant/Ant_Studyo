# Phase 0 Raporu — Ortam İncelemesi ve Mimari Kurulum

**Aşama Adı:** Phase 0 — Environment & Architecture  
**Tarih:** 2026-12-01  
**Proje:** Ant Audio Converter (Ant Studyo)

---

## 1. Tamamlanan Görevler

- Mevcut `mp3_converter` kök dizini incelendi; Git deposu bulunmadığı ve yalnızca varsayılan `flutter create` sayacı şablonunun yer aldığı doğrulandı.
- Mevcut Flutter şablonu veri kaybı olmadan `frontend/` dizinine taşındı (`lib`, `test`, `web`, `windows`, `android`, `ios`, `linux`, `macos`, `pubspec.yaml`, `pubspec.lock`, `analysis_options.yaml`, `.metadata`, `.idea`, `mp3_converter.iml`, `.gitignore`, `README.md`). Yalnızca yeniden üretilebilir `.dart_tool` önbelleği silindi.
- `frontend/` içinde `flutter pub get` ve `flutter analyze` çalıştırılarak şablonun hatasız derlendiği doğrulandı.
- Monorepo iskeleti (`backend/app/{api,core,models,schemas,repositories,services}`, `backend/tests/network`, `scripts/`, `storage/{downloads,temp,database,logs,cache}`, `docs/reports/`, `tools/`) ve kök `.gitignore` oluşturuldu.
- `scripts/install-ffmpeg.ps1` geliştirildi; `gyan.dev` kaynaklı `ffmpeg-release-essentials.zip` indirildi, SHA-256 doğrulandı (`b9bbbb3acece000cbeec994f856649354e52c773807841e78908374b24d658fd`) ve `tools/ffmpeg/bin` altına çıkarıldı.
- `ffmpeg.exe -hide_banner -encoders` çıktısında `libmp3lame`, `libopus`, `libvorbis`, `aac`, `flac`, `pcm_s16le` codec'lerinin tümünün bulunduğu doğrulandı.
- `uv` ile izole Python `3.13.16` sanal ortamı (`backend/.venv`) kuruldu.
- `backend/requirements.in` ve `backend/requirements-dev.in` hazırlandı; `uv pip compile --generate-hashes` ile SHA-256 sabitli `requirements.txt` ve `requirements-dev.txt` derlenip kuruldu.
- `backend/pyproject.toml`, `ARCHITECTURE.md`, `docs/TASKS.md`, `CHANGELOG.md`, `.env.example` ve kök `README.md` oluşturuldu.

## 2. Oluşturulan Dosyalar

- `.gitignore` (kök)
- `.env.example`
- `ARCHITECTURE.md`
- `CHANGELOG.md`
- `README.md` (kök)
- `docs/TASKS.md`
- `docs/reports/phase-0.md`
- `scripts/install-ffmpeg.ps1`
- `backend/pyproject.toml`
- `backend/requirements.in`, `backend/requirements.txt`
- `backend/requirements-dev.in`, `backend/requirements-dev.txt`
- `backend/app/__init__.py` ve alt paket `__init__.py` dosyaları
- `storage/*/.gitkeep` dosyaları

## 3. Değiştirilen / Taşınan Dosyalar

- Kök dizindeki Flutter şablon dosya ve klasörleri `frontend/` altına taşındı.
- `frontend/README.md` (eski kök `README.md`), `frontend/.gitignore` (eski kök `.gitignore`).

## 4. Test Edilen Özellikler ve Doğrulama Sonuçları

- `flutter pub get` (frontend): Başarılı.
- `flutter analyze` (frontend): `No issues found!`.
- `scripts/install-ffmpeg.ps1`: SHA-256 doğrulamalı FFmpeg/FFprobe kurulumu başarılı.
- `tools/ffmpeg/bin/ffmpeg.exe -hide_banner -encoders`: Gerekli 6 temel ses codec'i doğrulandı.
- `backend/.venv/Scripts/python.exe --version`: `Python 3.13.16`.
- `backend/.venv/Scripts/python.exe -m yt_dlp --version`: `2026.11.23` (`yt-dlp-ejs 0.8.0` ve `deno 2.9.7` ortamda mevcut).
- `fastapi`, `sqlalchemy`, `mutagen`, `psutil`, `pydantic`, `httpx`, `send2trash` import kontrolü: `IMPORTS_OK`.

- **Başarılı Test/Doğrulama Sayısı:** 6 ortam ve araç doğrulaması başarılı (unit/integration test paketi Phase 1'de başlıyor).
- **Başarısız Test Sayısı:** 0.

## 5. Tespit Edilen Hatalar ve Çözülen Sorunlar

- Sistem `PATH` üzerinde yalnızca Python 3.15.0 bulunduğu ve FFmpeg'in kurulu olmadığı tespit edildi. `uv` ile izole Python 3.13.16 ve proje içi SHA-256 doğrulamalı FFmpeg kurularak ortam bağımsızlık sorunu çözüldü.
- `pub.dev` kontrollerinde `desktop_drop 0.9.2`, `web 1.1.2` ve `freezed 4.x` sürümlerinin Dart >=3.13 istediği (mevcut Dart 3.12.1) belirlendi; Phase 3 notlarına eklendi.

## 6. Kalan Teknik Borçlar

- Uygulama kodu henüz yazılmadı (Phase 1 ve Phase 2 takip edecek).
- Git deposu henüz kullanıcı tarafından başlatılmadı.

## 7. Güvenlik Değerlendirmesi

- Tüm Python bağımlılıkları `requirements.txt` ve `requirements-dev.txt` içinde SHA-256 hashleriyle sabitlendi.
- FFmpeg indirme işlemi SHA-256 checksum doğrulamasından geçirildi; yönetici yetkisi veya sistem PATH değişikliği yapılmadı.
- `.gitignore` ile `.env`, `.venv`, `tools/` ve `storage/` çalışma zamanı dosyalarının versiyon kontrolüne sızması engellendi.

## 8. Tamamlanma Yüzdesi

- **Phase 0 Tamamlanma Yüzdesi:** %100 (6/6 görev tamamlandı)
- **Proje Genel Tamamlanma Yüzdesi:** %18 (6/34 toplam görev tamamlandı)

## 9. Bir Sonraki Aşama

**Phase 1 — Backend Foundation:** FastAPI çekirdeği, SQLite + migration sistemi, güvenlik katmanı (`127.0.0.1`, Host/Origin, `X-AAC-Token`, HMAC imzalama), çekirdek API uç noktaları ve Pytest doğrulamaları.

## 10. Çalıştırılması Gereken PowerShell Komutları

```powershell
# FFmpeg doğrulama
.\tools\ffmpeg\bin\ffmpeg.exe -version

# Flutter doğrulama
Set-Location frontend
flutter analyze
```

## 11. Önerilen Git Komutları

```powershell
git init
git add .gitignore .env.example ARCHITECTURE.md CHANGELOG.md README.md docs/ scripts/ backend/pyproject.toml backend/requirements.in backend/requirements.txt backend/requirements-dev.in backend/requirements-dev.txt backend/app/ backend/tests/ storage/ frontend/
git commit -m "chore(phase-0): initialize monorepo structure, ffmpeg, and python 3.13 env"
```
