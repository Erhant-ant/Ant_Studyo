<#
.SYNOPSIS
    Compiles ant-wasm to wasm32-unknown-unknown release, generates local wasm-bindgen web ES bindings,
    and optimizes the WASM binary with binaryen wasm-opt (zero CDN, offline MV3 ready).
#>
[CmdletBinding()]
param()

$ErrorActionPreference = 'Stop'
$AppRoot = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
$RustDir = Join-Path $AppRoot 'rust'
$PkgDir = Join-Path $AppRoot 'src\engines\wasm\pkg'

$RustBin = Join-Path (& rustc --print sysroot) 'bin'
$CargoBin = Join-Path $env:USERPROFILE '.cargo\bin'
$env:PATH = "$RustBin;$CargoBin;$env:PATH"

$WasmTargetDir = & rustc --print target-libdir --target wasm32-unknown-unknown
if (-not (Test-Path $WasmTargetDir)) {
    throw "Missing wasm32-unknown-unknown Rust stdlib at: $WasmTargetDir"
}

New-Item -ItemType Directory -Force -Path $PkgDir | Out-Null

Push-Location $RustDir
try {
    Write-Host "[1/3] Building ant-wasm (wasm32-unknown-unknown --release)..." -ForegroundColor Cyan
    & cargo build -p ant-wasm --target wasm32-unknown-unknown --release
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

    $RawWasm = Join-Path $RustDir 'target\wasm32-unknown-unknown\release\ant_wasm.wasm'
    Write-Host "[2/3] Generating typed ES web bindings (wasm-bindgen)..." -ForegroundColor Cyan
    & wasm-bindgen --target web --out-dir $PkgDir $RawWasm
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

    $OutWasm = Join-Path $PkgDir 'ant_wasm_bg.wasm'
    $PreOptKb = [math]::Round((Get-Item $OutWasm).Length / 1KB, 2)

    if (Get-Command wasm-opt -ErrorAction SilentlyContinue) {
        Write-Host "[3/3] Optimizing WASM binary (wasm-opt -O3 --strip-debug)..." -ForegroundColor Cyan
        $TmpWasm = "$OutWasm.opt"
        & wasm-opt -O3 --strip-debug --enable-bulk-memory --enable-nontrapping-float-to-int --enable-sign-ext -o $TmpWasm $OutWasm
        if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
        Move-Item -Force $TmpWasm $OutWasm
    } else {
        Write-Host "[WARN] wasm-opt not found; skipping post-optimization pass." -ForegroundColor Yellow
    }

    $FinalKb = [math]::Round((Get-Item $OutWasm).Length / 1KB, 2)
    Write-Host "[OK] Local WASM package ready at src/engines/wasm/pkg/ ($PreOptKb KB -> $FinalKb KB)." -ForegroundColor Green
}
finally {
    Pop-Location
}
