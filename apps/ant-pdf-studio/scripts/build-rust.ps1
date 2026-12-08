<#
.SYNOPSIS
    Builds, lints, and tests the Ant PDF Studio platform-independent Rust workspace locally.
#>
[CmdletBinding()]
param()

$ErrorActionPreference = 'Stop'
$AppRoot = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
$RustDir = Join-Path $AppRoot 'rust'

$RustBin = Join-Path (& rustc --print sysroot) 'bin'
$CargoBin = Join-Path $env:USERPROFILE '.cargo\bin'
$env:PATH = "$RustBin;$CargoBin;$env:PATH"

Push-Location $RustDir
try {
    Write-Host "[1/3] Checking Rust formatting (cargo fmt --check)..." -ForegroundColor Cyan
    & cargo fmt --all -- --check
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

    Write-Host "[2/3] Running Clippy static analysis (-D warnings)..." -ForegroundColor Cyan
    & cargo clippy --workspace --all-targets -- -D warnings
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

    Write-Host "[3/3] Running Rust workspace unit & proptest fuzz tests..." -ForegroundColor Cyan
    & cargo test --workspace
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

    Write-Host "[OK] Rust workspace checks passed." -ForegroundColor Green
}
finally {
    Pop-Location
}
