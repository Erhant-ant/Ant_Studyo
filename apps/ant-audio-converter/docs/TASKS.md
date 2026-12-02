# Ant Audio Converter — Görev ve İlerleme Takibi

## Phase 0 — Environment & Architecture
- [x] Mevcut Flutter şablonunu veri kaybı olmadan `frontend/` dizinine taşı ve doğrula
- [x] Monorepo iskeletini (`backend/`, `scripts/`, `storage/`, `docs/`, `tools/`) ve kök `.gitignore` dosyasını oluştur
- [x] `scripts/install-ffmpeg.ps1` ile SHA-256 doğrulamalı FFmpeg/FFprobe kurulumunu yap ve encoder'ları doğrula
- [x] Python 3.13 sanal ortamını (`uv`) kur, hash'li `requirements.txt` ve `requirements-dev.txt` derle ve yükle
- [x] `backend/pyproject.toml`, `ARCHITECTURE.md`, `docs/TASKS.md`, `CHANGELOG.md`, `.env.example`, `README.md` oluştur
- [x] Phase 0 raporunu (`docs/reports/phase-0.md`) oluştur

## Phase 1 — Backend Foundation
- [x] `core/config.py`, `core/paths.py`, `core/logging.py`, `core/errors.py` modüllerini oluştur
- [x] `core/database.py`, `core/migrations.py` (8 tablo + indeksler + FK + seed) ve ORM modellerini (`models/`) oluştur
- [x] `core/security.py` (127.0.0.1, Host/Origin guard, X-AAC-Token, HMAC imzalama, güvenlik başlıkları) modülünü yaz
- [x] `schemas/`, `repositories/` ve çekirdek API uç noktalarını (`health`, `session`, `system`, `stats`, `settings`, `profiles`, `history`, `fs`) yaz
- [x] `main.py` lifespan, OpenAPI (`/api/docs`) ve statik SPA sunumunu kur
- [x] Phase 1 Pytest & Ruff testlerini çalıştır ve `docs/reports/phase-1.md` raporunu oluştur

## Phase 2 — Conversion Engine
- [x] `services/tools.py`, `services/probe.py`, `services/url_policy.py` modüllerini yaz
- [x] `services/downloader.py` (yt-dlp izole süreç, gerçek progress parsing, hata eşleme, thumbnail önbelleği) yaz
- [x] `services/converter.py` (FFmpeg profilleri, Car Audio, loudnorm + `-ar`, sessizlik tespiti, stream copy, FFprobe doğrulama) yaz
- [x] `services/metadata.py` (Mutagen ID3v2.3/v1, MP4, FLAC, Vorbis/Opus, başlık ayrıştırma, kapak hazırlama) yaz
- [x] `services/file_manager.py` (Windows sanitize, Türkçe/Kürtçe koruma, ASCII mod, çakışma, izinli dizinler, disk kontrolü) yaz
- [x] `services/events.py`, `services/pipeline.py`, `services/queue_manager.py` (çekirdek kuyruk, iptal, restart kurtarma) yaz
- [x] `api/media.py`, `api/jobs.py`, `schemas/jobs.py` uç noktalarını yaz
- [x] Phase 2 testlerini (sentetik FFmpeg testleri, güvenlik/SSRF testleri, isteğe bağlı `-m network` canlı testi) ve canlı sunucu doğrulamasını tamamla
- [x] Phase 2 raporunu (`docs/reports/phase-2.md`) oluştur ve planlama incelemesine geri dön

## Phase 3 — Frontend & Design System
- [x] Flutter paket yapılandırması, tema sistemi (Dark/Light/System), Inter yazı tipi, Ant Studyo ses dalgası logosu
- [x] TR/EN lokalizasyon (ARB), GoRouter navigasyon, responsive daraltılabilir sidebar ve Dashboard

## Phase 4 — Queue & Batch Operations
- [x] WebSocket gerçek zamanlı kuyruk entegrasyonu, yeniden sıralama/retry, toplu URL & playlist analizi, ZIP dışa aktarım

## Phase 5 — Library & Metadata
- [x] Müzik Kütüphanem (liste/grid, arama, filtre, çöp kutusu, yineleme), Metadata editörü, Oynatma listeleri, HTTP Range destekli Dahili Müzik Oynatıcı

## Phase 6 — USB Manager
- [x] Windows çıkarılabilir USB tespiti, FAT32 & boş alan kontrolü, araç uyumluluk modu, byte tabanlı aktarım ve checksum doğrulaması

## Phase 7 — Security & Optimization
- [x] Kapsamlı güvenlik denetimi, performans ölçümleri, bellek/disk/pagination optimizasyonu

## Phase 8 — Packaging & Release
- [x] `setup.ps1`, `start.ps1`, `stop.ps1`, `build.ps1`, `update.ps1`, `start.bat`, tam `README.md`, Flutter Web production build, Windows EXE değerlendirmesi ve final testler
- [x] Faz raporları (`docs/reports/phase-0.md`..`phase-8.md`) ve nihai doğrulamalar tamamlandı
