# Local Verification Pipeline Report — Ant PDF Studio

> **Date:** 2026-12-08  
> **Pipeline Command:** `powershell -ExecutionPolicy Bypass -File scripts\verify-local.ps1`  
> **CI Policy:** 100% local execution — **zero GitHub Actions**, zero paid services, zero external network dependencies during tests.

---

## Verified Gate Summary (Exit Code `0`, Total Duration: `59 s`)

| Gate | Command / Script | Result | Details |
|---:|---|---|---|
| 1 | Environment check | **PASS** | Node `v26.12.1`, npm `11.20.0`, `rustc 1.99.1`, `cargo 1.99.1`, `wasm-bindgen 0.2.130`, `wasm-opt 134.a` |
| 2 | `scripts/build-rust.ps1` | **PASS** | `cargo fmt --check` clean; `cargo clippy --workspace --all-targets -- -D warnings` (`0` warnings); `cargo test --workspace` (`8 / 8` tests + 256-case `proptest` fuzz passed in `0.09 s`) |
| 3 | `scripts/build-wasm.ps1` | **PASS** | `wasm32-unknown-unknown --release` + `wasm-bindgen --target web` + `wasm-opt -O3 --strip-debug` → `187.27 KB` local `.wasm` |
| 4 | `npm run typecheck` | **PASS** | `tsc --noEmit` (`0` errors across all TS, engines, workers, and generated `.d.ts`) |
| 5 | `npm test` | **PASS** | `11 / 11` test files, **`76 / 76` Vitest tests passed** (including `tests/engine-parity/pdf-content-engine-parity.test.ts` running the real compiled WASM binary) |
| 6 | `npm run build` | **PASS** | Vite 8 Rolldown built cleanly in `1.09 s`; local `dist/assets/rust.worker-*.js` (`7.41 KB`) + `dist/assets/ant_wasm_bg-*.wasm` (`191.76 KB`, `85.37 KB` gzip) |
| 7 | `npm run package:all` | **PASS** | Generated SHA-256 verified MV3 archives (`11.85 MB` each) for Microsoft Edge, Chrome, and Firefox |
| 8 | `npm run test:e2e` | **PASS** | **`23 / 23` live Microsoft Edge checks passed** under strict MV3 CSP (`0` console errors, `0` CSP violations; includes bundled Rust/WASM asset check, live PDF editing via Rust/WASM Worker, live UYAP `.udf`, offline OCR, physical redaction, High-DPI 150%, WCAG 2.2 AA) |
| 9 | `node scripts/benchmark-hybrid-browser.mjs` | **PASS** | Live Edge Browser WASM speedup confirmed (`-69.8%` to `-85.7%` on 36 KB – 10.7 MB streams) + 20-cycle leak audit clean (`openHandles = 0`, `storedStreamBytes = 0`) |
| 10 | `npm audit --omit=dev` | **PASS** | **`0` vulnerabilities** |

## Independent Tool Availability Disclosure (Section 21)

- **PDF.js (`pdfjs-dist` v6):** Available and used to independently extract & verify rewritten PDF streams in Vitest and live Microsoft Edge E2E.
- **`qpdf` & Poppler (`pdftotext`):** Not installed on this Windows host; explicitly **not** claimed as executed.
- **`cargo-audit` / `cargo-deny`:** Not installed locally; all Rust crates were manually license- and version-pinned via `rust/Cargo.lock` (`MIT` / `Apache-2.0` / `Unlicense` only; zero AGPL/GPL).
