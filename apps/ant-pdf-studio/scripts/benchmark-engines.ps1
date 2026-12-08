<#
.SYNOPSIS
    Runs all 3 benchmark layers locally:
      Layer A: Native Rust Criterion benchmarks
      Layer B & C: Real Microsoft Edge Browser WASM + Web Worker + E2E benchmarks
      Corpus: Synthetic 10/100/500/1000-page PDF.js + pdf-lib benchmarks
#>
[CmdletBinding()]
param(
    [switch]$SkipCriterion
)

$ErrorActionPreference = 'Stop'
$AppRoot = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
$RustBin = Join-Path (& rustc --print sysroot) 'bin'
$CargoBin = Join-Path $env:USERPROFILE '.cargo\bin'
$env:PATH = "$RustBin;$CargoBin;$env:PATH"

Push-Location $AppRoot
try {
    if (-not $SkipCriterion) {
        Write-Host "=== Layer A: Native Rust Criterion Benchmarks ===" -ForegroundColor Cyan
        & cargo bench --manifest-path rust/Cargo.toml -p ant-pdf-content --bench pdf_content_bench -- --warm-up-time 1 --measurement-time 2 --sample-size 30
        if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
        & cargo bench --manifest-path rust/Cargo.toml -p ant-pdf-operations --bench pdf_ops_bench -- --warm-up-time 1 --measurement-time 2
        if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
        & cargo bench --manifest-path rust/Cargo.toml -p ant-search --bench search_bench -- --warm-up-time 1 --measurement-time 2
        if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
        & cargo bench --manifest-path rust/Cargo.toml -p ant-archive --bench archive_bench -- --warm-up-time 1 --measurement-time 2
        if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    }

    Write-Host "`n=== Layer B & C: Real Microsoft Edge Browser WASM & E2E Benchmarks ===" -ForegroundColor Cyan
    & node scripts/benchmark-hybrid-browser.mjs
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

    Write-Host "`n=== Synthetic Multi-Page Corpus Benchmark (10..1000 pages) ===" -ForegroundColor Cyan
    & npm run bench
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

    Write-Host "`n[OK] All 3 benchmark layers completed." -ForegroundColor Green
}
finally {
    Pop-Location
}
