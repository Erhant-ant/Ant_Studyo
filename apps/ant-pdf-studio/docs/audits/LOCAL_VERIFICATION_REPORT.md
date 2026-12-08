# Local Verification Pipeline Report — Ant PDF Studio

> **Date:** 2026-12-08  
> **Pipeline Command:** `powershell -ExecutionPolicy Bypass -File scripts\verify-local.ps1`  
> **CI Policy:** 100% local execution — **zero GitHub Actions**, zero paid services, zero external network dependencies during tests.

---

## Verified Gate Summary (Exit Code `0` — Candidates #01 + #02 + #03, Duration: `1m 33s`)

| Gate | Command / Script | Result | Details |
|---:|---|---|---|
| 1 | Environment check | **PASS** | Node `v26.12.1`, npm `11.20.0`, `rustc 1.99.1`, `cargo 1.99.1`, `wasm-bindgen 0.2.130`, `wasm-opt 134.a` |
| 2 | `scripts/build-rust.ps1` | **PASS** | `cargo fmt --check` clean; `cargo clippy --workspace --all-targets -- -D warnings` (`0` warnings); `cargo test --workspace` (**`20 / 20` tests**: `8` `ant-pdf-content` + `7` `ant-pdf-operations` + `5` `ant-search`, incl. 512-case `proptest` fuzzing) |
| 3 | `scripts/build-wasm.ps1` | **PASS** | `wasm32-unknown-unknown --release` + `wasm-bindgen --target web` + `wasm-opt -O3 --strip-debug` → `1,173.07 KB` raw (`497.28 KB` gzip) local `.wasm` |
| 4 | `npm run typecheck` | **PASS** | `tsc --noEmit` (`0` errors across all TS, engines, workers, and generated `.d.ts`) |
| 5 | `npm test` | **PASS** | `13 / 13` test files, **`85 / 85` Vitest tests passed** (incl. Candidate #01, #02 & #03 Rust-vs-TS parity suites running the real compiled WASM binary) |
| 6 | `npm run build` | **PASS** | Vite 8 Rolldown built cleanly in `1.42 s`; local `dist/assets/rust.worker-*.js` (`12.83 kB`) + `dist/assets/ant_wasm_bg-*.wasm` (`1,201.22 kB` / `512.77 kB` gzip) |
| 7 | `npm run package:all` | **PASS** | Generated SHA-256 verified MV3 archives (**`12.26 MB`** Edge/Chrome, **`12.27 MB`** Firefox) |
| 8 | `npm run test:e2e` | **PASS** | **`23 / 23` live Microsoft Edge checks passed** under strict MV3 CSP (`0` console errors, `0` CSP violations; includes bundled Rust/WASM asset check, live PDF editing, live UYAP `.udf`, offline OCR, physical redaction, High-DPI 150%, WCAG 2.2 AA) |
| 9 | `node scripts/benchmark-hybrid-browser.mjs` | **PASS** | Live Edge Browser WASM verified across Candidate #01 (`-75.6%` to `-86.2%`), Candidate #02 (`-90.2%` to `-98.4%`, `-49.6%` size), AND Candidate #03 (`-72.8%` to `-97.8%` vs Optimized TS across 500–2,000 multi-page docs, `0` Long Tasks) + 20-cycle leak audit clean (`openHandles = 0`, `storedStreamBytes = 0`) |
| 10 | `npm audit --omit=dev` | **PASS** | **`0` vulnerabilities** |

## Independent Tool Availability Disclosure (Section 21)

- **PDF.js (`pdfjs-dist` v6):** Available and used to independently extract & verify rewritten, merged, split, reordered, and optimized PDF outputs in Vitest and live Microsoft Edge E2E.
- **`qpdf` & Poppler (`pdftotext`):** Not installed on this Windows host; explicitly **not** claimed as executed.
- **`cargo-audit` / `cargo-deny`:** Not installed locally; all `132` locked Rust crates in `rust/Cargo.lock` were audited programmatically via `cargo metadata --format-version 1` (`0` new external crates added in Candidate #03; `0` copyleft-only crates).
