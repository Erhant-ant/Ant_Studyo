# Local Verification Pipeline Report — Ant PDF Studio

> **Date:** 2026-12-08  
> **Pipeline Command:** `powershell -ExecutionPolicy Bypass -File scripts\verify-local.ps1`  
> **CI Policy:** 100% local execution — **zero GitHub Actions**, zero paid services, zero external network dependencies during tests.

---

## Verified Gate Summary (Exit Code `0` — Candidates #01–#05, Duration: `1m 39s`)

| Gate | Command / Script | Result | Details |
|---:|---|---|---|
| 1 | Environment check | **PASS** | Node `v26.12.1`, npm `11.20.0`, `rustc 1.99.1`, `cargo 1.99.1`, `wasm-bindgen 0.2.130`, `wasm-opt 134.a` |
| 2 | `scripts/build-rust.ps1` | **PASS** | `cargo fmt --check` clean; `cargo clippy --workspace --all-targets -- -D warnings` (`0` warnings); `cargo test --workspace` (**`26 / 26` tests**: `8` `ant-pdf-content` + `8` `ant-pdf-operations` + `5` `ant-search` + `5` `ant-archive`, incl. 640-case `proptest` fuzzing) |
| 3 | `scripts/build-wasm.ps1` | **PASS** | `wasm32-unknown-unknown --release` + `wasm-bindgen --target web` + `wasm-opt -O3 --strip-debug` → `1,268.45 KiB` raw (`544.50 KiB` gzip) local `.wasm` |
| 4 | `npm run typecheck` | **PASS** | `tsc --noEmit` (`0` errors across all TS, engines, workers, and generated `.d.ts`) |
| 5 | `npm test` | **PASS** | `14 / 14` test files, **`90 / 90` Vitest tests passed** (incl. Candidates #01–#05 Rust-vs-TS parity, `/ObjStm` evasion & spoofed Zip Bomb / XXE suites) |
| 6 | `npm run build` | **PASS** | Vite 8 Rolldown built cleanly in `1.18 s`; local `dist/assets/rust.worker-*.js` (`15.82 kB`) + `dist/assets/ant_wasm_bg-*.wasm` (`1,298.89 kB` / `561.56 kB` gzip) |
| 7 | `npm run package:all` | **PASS** | Generated SHA-256 verified MV3 archives (**`12.32 MB`** each) for Microsoft Edge, Chrome, and Firefox |
| 8 | `npm run test:e2e` | **PASS** | **`23 / 23` live Microsoft Edge checks passed** under strict MV3 CSP (`0` console errors, `0` CSP violations; includes bundled Rust/WASM asset check, live Security Inspector Worker verification, live PDF editing, live UYAP `.udf`, offline OCR, physical redaction, High-DPI 150%, WCAG 2.2 AA) |
| 9 | `node scripts/benchmark-hybrid-browser.mjs` | **PASS** | Live Edge Browser WASM verified across Candidate #01 (`-70.6%` to `-85.0%`), Candidate #02 (`-88.4%` to `-98.2%`, `-49.6%` size), Candidate #03 (`-74.3%` to `-98.0%` vs Optimized TS), Candidate #04 (`-66.4%` to `-80.0%` vs `JSZip`), AND Candidate #05 (`-81.3%` to `-94.6%` `inspect` & `-93.0%` to `-97.7%` `sanitize`, `0` Long Tasks) + 20-cycle leak audit clean (`openHandles = 0`, `storedStreamBytes = 0`, `jsHeapMB = 89.3 MB`) |
| 10 | `npm audit --omit=dev` | **PASS** | **`0` vulnerabilities** |

## Independent Tool Availability Disclosure (Section 21)

- **PDF.js (`pdfjs-dist` v6):** Available and used to independently extract & verify rewritten, merged, split, reordered, and optimized PDF outputs in Vitest and live Microsoft Edge E2E.
- **`qpdf` & Poppler (`pdftotext`):** Not installed on this Windows host; explicitly **not** claimed as executed.
- **`cargo-audit` / `cargo-deny`:** Not installed locally; all `129` external (`135` total) locked Rust packages in `rust/Cargo.lock` were audited programmatically via `cargo metadata --format-version 1 --locked` (`0` new external crates in Candidates #03, #04 & #05; `0` copyleft-only crates).
