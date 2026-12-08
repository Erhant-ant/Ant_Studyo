<#
.SYNOPSIS
    Complete 100% local hybrid Rust + TypeScript + WebAssembly verification pipeline
    (zero GitHub Actions dependency, fail-fast exit codes).
#>
[CmdletBinding()]
param(
    [switch]$IncludeBenchmarks
)

$ErrorActionPreference = 'Stop'
$AppRoot = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
$RustBin = Join-Path (& rustc --print sysroot) 'bin'
$CargoBin = Join-Path $env:USERPROFILE '.cargo\bin'
$env:PATH = "$RustBin;$CargoBin;$env:PATH"

Push-Location $AppRoot
try {
    Write-Host "=== [1/10] Environment Verification ===" -ForegroundColor Cyan
    & node -v
    & npm -v
    & rustc -V
    & cargo -V
    & wasm-bindgen --version
    if (Get-Command wasm-opt -ErrorAction SilentlyContinue) { & wasm-opt --version }

    Write-Host "`n=== [2/10] Rust Format, Clippy & Workspace Tests ===" -ForegroundColor Cyan
    & (Join-Path $AppRoot 'scripts\build-rust.ps1')
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

    Write-Host "`n=== [3/10] Local WASM Build & Optimization ===" -ForegroundColor Cyan
    & (Join-Path $AppRoot 'scripts\build-wasm.ps1')
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

    Write-Host "`n=== [4/10] TypeScript Strict Typecheck ===" -ForegroundColor Cyan
    & npm run typecheck
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

    Write-Host "`n=== [5/10] Vitest Unit, Security & Rust/TS Parity Tests ===" -ForegroundColor Cyan
    & npm test
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

    Write-Host "`n=== [6/10] Production MV3 Bundle Build ===" -ForegroundColor Cyan
    & npm run build
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

    Write-Host "`n=== [7/10] Multi-Browser MV3 Release Packaging ===" -ForegroundColor Cyan
    & npm run package:all
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

    Write-Host "`n=== [8/10] Live Microsoft Edge E2E, High-DPI & WCAG 2.2 AA Audit ===" -ForegroundColor Cyan
    & npm run test:e2e
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

    Write-Host "`n=== [9/10] Real Browser WASM Integration & 20-Cycle Leak Audit ===" -ForegroundColor Cyan
    & node scripts/benchmark-hybrid-browser.mjs
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

    Write-Host "`n=== [10/10] Production Dependency Security Audit ===" -ForegroundColor Cyan
    & npm audit --omit=dev
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

    if ($IncludeBenchmarks) {
        Write-Host "`n=== [BONUS] Full 3-Layer Engine Benchmark Suite ===" -ForegroundColor Cyan
        & (Join-Path $AppRoot 'scripts\benchmark-engines.ps1')
        if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    }

    Write-Host "`n============================================================" -ForegroundColor Green
    Write-Host "[PASS] ALL LOCAL HYBRID VERIFICATION GATES SUCCEEDED (0 ERRORS)" -ForegroundColor Green
    Write-Host "============================================================" -ForegroundColor Green
}
finally {
    Pop-Location
}
