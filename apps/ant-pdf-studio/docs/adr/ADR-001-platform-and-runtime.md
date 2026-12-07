# ADR-001: Platform Architecture, Runtime Target & Multi-Platform Portability

- **Status:** Accepted
- **Date:** 2026-12-07
- **Deciders:** Ant PDF Studio Architecture

## Context

Ant PDF Studio must launch first as a **Microsoft Edge Manifest V3 extension** (loadable unpacked in Developer Mode), while remaining cleanly portable to **Chrome**, **Firefox**, and standalone **Windows / Linux / macOS desktop applications** (e.g., via Tauri) without rewriting business logic or UI components.

## Considered Options

1. **Extension-specific vanilla JS coupled directly to `chrome.*` APIs**
   - Pros: Smallest initial setup.
   - Cons: Unmaintainable at studio scale; impossible to port to standalone web/Tauri desktop without rewriting; weak type safety.
2. **TypeScript + React 19 + Vite 8 + `PlatformAdapter` abstraction layer**
   - Pros: Strict compile-time type safety, clean separation between UI, domain engines (`core/`), and runtime adapters (`platform/`). Single build serves Edge/Chrome MV3 extension (`dist/`), local web dev/testing (`npm run dev`), and future Tauri webview shell.
   - Cons: Requires build pipeline discipline to obey MV3 CSP (no inline scripts, static worker bundles).
3. **Electron-first desktop app with separate browser extension**
   - Pros: Unrestricted local filesystem and native binaries.
   - Cons: Violates Edge-first requirement, huge memory/bundle footprint (~150MB+), duplicates codebase.

## Decision

Adopt **TypeScript + React 19 + Vite 8** organized in a strict layered architecture:
- `src/config/brand.ts` — Centralized product branding (`Ant PDF Studio`) so the product name can be changed globally in one file.
- `src/platform/` — `PlatformAdapter` interface abstracting storage, file pickers, notifications, tab opening, external URL opening, and optional native companion bridge across `edge-mv3`, `web`, and future `tauri-desktop` runtimes.
- `src/core/` — Pure framework-agnostic domain engines (PDF viewer controller, smart text cleaner, citation formatter, DOCX codec, PDF manipulation engine, security sanitizers, workspace store).
- `src/extension/` — Thin Manifest V3 service worker (`background.ts`) implementing action launch and context menu integration with zero in-memory persistent state.
- `src/ui/` — Desktop-grade accessible studio UI components.

## Consequences

- **Positive:** 100% of domain logic (`src/core/`) is unit-testable in Node/Vitest without browser chrome; future Tauri desktop packaging only adds a Rust `TauriPlatformAdapter` and optional native OCR/LibreOffice bridge.
- **Negative:** All workers (PDF.js worker) and assets must be locally bundled into `dist/` (zero CDN URLs) to satisfy offline-first operation and MV3 strict CSP.
