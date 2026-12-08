# Local Verification Pipeline Report — Ant PDF Studio

> **Date:** 2026-12-08  
> **Pipeline Command:** `powershell -ExecutionPolicy Bypass -File scripts\verify-local.ps1`  
> **CI Policy:** 100% local execution — **zero GitHub Actions**, zero paid services, zero external network dependencies during tests.

---

## Verified Gate Summary (Exit Code `0` — All 6 Hybrid Candidates #01–#06 Completed, Duration: `1m 34s`)

| Gate | Command / Script | Result | Details |
|---:|---|---|---|
| 1 | Environment check | **PASS** | Node `v26.12.1`, npm `11.20.0`, `rustc 1.99.1`, `cargo 1.99.1`, `wasm-bindgen 0.2.130`, `wasm-opt 134.a` |
| 2 | `scripts/build-rust.ps1` | **PASS** | `cargo fmt --check` clean; `cargo clippy --workspace --all-targets -- -D warnings` (`0` warnings); `cargo test --workspace` (**`31 / 31` tests**: `8` `ant-pdf-content` + `8` `ant-pdf-operations` + `5` `ant-search` + `5` `ant-archive` + `5` `ant-formats`, incl. **768-case `proptest` fuzzing**) |
| 3 | `scripts/build-wasm.ps1` | **PASS** | `wasm32-unknown-unknown --release` + `wasm-bindgen --target web` + `wasm-opt -O3 --strip-debug` → `1,355.06 KiB` raw (`579.70 KiB` gzip) local `.wasm` |
| 4 | `npm run typecheck` | **PASS** | `tsc --noEmit` (`0` errors across all TS, engines, workers, and generated `.d.ts`) |
| 5 | `npm test` | **PASS** | `15 / 15` test files, **`94 / 94` Vitest tests passed** (incl. Candidates #01–#06 Rust-vs-TS parity, UYAP `.udf`/DOCX pre-flight, `/ObjStm` evasion & spoofed Zip Bomb / XXE suites) |
| 6 | `npm run build` | **PASS** | Vite 8 Rolldown built cleanly in `1.03 s`; main chunk shrank to `336.09 kB` (`98.82 kB` gzip); local `dist/assets/rust.worker-*.js` (`17.53 kB`) + `dist/assets/ant_wasm_bg-*.wasm` (`1,387.58 kB` / `597.24 kB` gzip) |
| 7 | `npm run package:all` | **PASS** | Generated SHA-256 verified MV3 archives (**`12.36 MB`** each) for Microsoft Edge, Chrome, and Firefox |
| 8 | `npm run test:e2e` | **PASS** | **`23 / 23` live Microsoft Edge checks passed** under strict MV3 CSP (`0` console errors, `0` CSP violations; includes bundled Rust/WASM asset check, live UYAP `.udf` import/edit/export on `ant-formats` Worker, live Security Inspector Worker, live PDF editing, offline OCR, physical redaction, High-DPI 150%, WCAG 2.2 AA) |
| 9 | `node scripts/benchmark-hybrid-browser.mjs` | **PASS** | Live Edge Browser WASM verified across Candidate #01 (`-62.8%` to `-84.7%`), Candidate #02 (`-90.7%` to `-98.3%`, `-49.6%` size), Candidate #03 (`-73.0%` to `-97.4%` vs Optimized TS), Candidate #04 (`-65.0%` to `-67.7%` vs `JSZip`), Candidate #05 (`-86.9%` to `-94.7%` `inspect` & `-94.0%` to `-97.7%` `sanitize`), AND Candidate #06 (`-39.5%` to `-77.7%` `.udf` import with `0` LT vs `6` LT, `-31.9%` large `.udf` export, `-46.2%` to `-54.1%` `.docx` pre-flight) + 20-cycle leak audit clean (`openHandles = 0`, `storedStreamBytes = 0`) |
| 10 | `npm audit --omit=dev` | **PASS** | **`0` vulnerabilities** |

## Independent Tool Availability Disclosure (Section 21)

- **PDF.js (`pdfjs-dist` v6):** Available and used to independently extract & verify rewritten, merged, split, reordered, and optimized PDF outputs in Vitest and live Microsoft Edge E2E.
- **`qpdf` & Poppler (`pdftotext`):** Not installed on this Windows host; explicitly **not** claimed as executed.
- **`cargo-audit` / `cargo-deny`:** Not installed locally; all `129` external (`136` total) locked Rust packages in `rust/Cargo.lock` were audited programmatically via `cargo metadata --format-version 1 --locked` (`0` new external crates in Candidates #03, #04, #05 & #06; `0` copyleft-only crates).
