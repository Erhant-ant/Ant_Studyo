# Değişiklik Günlüğü (`CHANGELOG.md`)

Bu proje [Keep a Changelog](https://keepachangelog.com/tr/1.1.0/) biçimini ve [Semantic Versioning](https://semver.org/) ilkelerini izler.

## [Unreleased] — Aşama 1 (2026-12-09)

### Eklendi
- **Proje Temeli (`WP-1.1`–`WP-1.5`):**
  - Frontend iskeleti: React 19, TypeScript (katı mod), Vite 7, Tailwind CSS v4, Zod 4, Lucide React, Biome 2.6.10, Vitest 4 + Testing Library ve Microsoft Edge tabanlı Playwright E2E yapılandırması.
  - Native masaüstü çekirdeği (`src-tauri/`): Tauri 2 + Rust + Tokio + Serde + gömülü SQLite FTS5 (`rusqlite 0.32`) + `unicode-segmentation`, en az ayrıcalıklı Tauri 2 capability (`core:default`), katı CSP ve özgün zümrüt geometrik simgeler.
  - Güvenlik ve yerel metin çekirdeği: Path traversal / Windows yasaklı aygıt adı koruması (`validate_confined_path`), yalnız loopback Ollama koruması (`validate_loopback_ollama_url`), FTS5 sorgu arındırması (`sanitize_fts5_query`) ve Türkçe `I/İ/ı/i` koruyucu metin yardımcıları.
  - Dürüst Aşama 1 doğrulama kabuğu: `tr-TR` / `en-US` dil değişimi, 3 tema önizlemesi (`Emerald Desk`, `Obsidian Slate`, `Scholarly Paper`), yerel sistem/güvenlik tanılama ve yerel belge ekleme/FTS5 arama/silme akışı.
  - ADR-0001..0005 durumları kullanıcı onayıyla `Kabul Edildi` olarak güncellendi.

## [Unreleased] — Aşama 0 (2026-12-09)

### Eklendi
- **Araştırma ve Analiz (`docs/research/`):**
  - `competitor-analysis.md`: AI tespit, akademik yazım, kaynak yönetimi ve UX referans ürünlerinin kapsamlı analizi.
  - `user-feedback-analysis.md`: Reddit (`r/GradSchool`, `r/AskAcademia`, `r/PhD`, `r/academia`, `r/Grammarly`, `r/writing`, `r/LocalLLaMA`, `r/opensource`), Türkçe forumlar, Trustpilot, HN, Quora ve YÖK/üniversite politika analizi.
  - `academic-literature-review.md`: `DOI: 10.1007/s40979-026-00226-w` (Van Vlasselaer vd. 2026), `arXiv:2304.02819` (Liang vd. 2023), Weber-Wulff vd. (2023), RAID (2024), Binoculars (2024), Fast-DetectGPT (2024) ve Guo vd. (2017) bilimsel incelemesi.
  - `feature-comparison.md`, `feature-adoption-matrix.md`, `technology-evaluation.md`, `source-register.md`.
- **Tasarım Sistemi (`DESIGN_SYSTEM.md`):** WCAG 2.2 AA/AAA matematiksel kontrast doğrulamalı 3 özgün arayüz konsepti (`Emerald Desk`, `Obsidian Slate`, `Scholarly Paper`), renk körü dostu AI vurgulama grameri ve 3 panelli yerleşim planı.
- **Mimari, Güvenlik, Performans ve Test (`ARCHITECTURE.md`, `SECURITY.md`, `PERFORMANCE.md`, `TEST_PLAN.md`, `ROADMAP.md`, `docs/adr/ADR-0001..0005.md`):**
  - Tauri 2 + Rust + SQLite FTS5 + Python `stdin/stdout` NDJSON alt süreç mimarisi.
  - Java/LanguageTool, Electron, Docker, bulut servisleri ve AI atlatma/humanizer mekanizmalarının kesin reddi.
- **Kalıcı Proje Belgeleri:** `AGENTS.md`, `README.md`, `FEATURE_MATRIX.md`, `MODEL_REGISTRY.md`, `LICENSES.md`, `KNOWN_ISSUES.md`, `docs/benchmarks/README.md`, `.gitignore`.
