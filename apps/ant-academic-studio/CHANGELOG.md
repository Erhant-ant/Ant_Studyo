# Değişiklik Günlüğü (`CHANGELOG.md`)

Bu proje [Keep a Changelog](https://keepachangelog.com/tr/1.1.0/) biçimini ve [Semantic Versioning](https://semver.org/) ilkelerini izler.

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
