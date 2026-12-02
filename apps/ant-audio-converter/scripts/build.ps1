[CmdletBinding()]
param(
    [switch]$BuildWindowsDesktop,
    [switch]$BuildExe,
    [switch]$SkipWeb
)

$ErrorActionPreference = 'Stop'
$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$ProjectRoot = Split-Path -Parent $ScriptDir
$FrontendDir = Join-Path $ProjectRoot 'frontend'
$BackendDir = Join-Path $ProjectRoot 'backend'

if (-not $SkipWeb) {
    Write-Host "Flutter Web (no-CDN) production derlemesi başlatılıyor..." -ForegroundColor Cyan
    Push-Location $FrontendDir
    try {
        & flutter pub get
        if ($LASTEXITCODE -ne 0) { throw "flutter pub get başarısız oldu ($LASTEXITCODE)." }
        & flutter gen-l10n
        if ($LASTEXITCODE -ne 0) { throw "flutter gen-l10n başarısız oldu ($LASTEXITCODE)." }
        & flutter build web --release --no-web-resources-cdn
        if ($LASTEXITCODE -ne 0) { throw "flutter build web başarısız oldu ($LASTEXITCODE)." }
    }
    finally {
        Pop-Location
    }

    $IndexHtml = Join-Path $FrontendDir 'build\web\index.html'
    if (-not (Test-Path $IndexHtml)) {
        throw "Flutter Web derlemesi başarısız: $IndexHtml bulunamadı."
    }
    Write-Host "[OK] Flutter Web derlemesi hazır: $IndexHtml" -ForegroundColor Green
}

if ($BuildWindowsDesktop) {
    Write-Host "Flutter Windows Desktop release derlemesi başlatılıyor..." -ForegroundColor Cyan
    Push-Location $FrontendDir
    try {
        & flutter build windows --release
        if ($LASTEXITCODE -ne 0) {
            throw "Windows Desktop derlemesi başarısız oldu (Visual Studio C++ Masaüstü geliştirme bileşenleri gerekli olabilir)."
        }
    }
    finally {
        Pop-Location
    }
}

if ($BuildExe) {
    $VenvPython = Join-Path $BackendDir '.venv\Scripts\python.exe'
    $DistDir = Join-Path $ProjectRoot 'dist'
    $PyWorkDir = Join-Path $ProjectRoot 'build\pyinstaller'
    New-Item -ItemType Directory -Force -Path $PyWorkDir | Out-Null
    Write-Host "PyInstaller ile Windows EXE paketlemesi hazırlanıyor..." -ForegroundColor Cyan
    & uv pip install --python $VenvPython pyinstaller
    if ($LASTEXITCODE -ne 0) { throw "PyInstaller kurulumu başarısız oldu ($LASTEXITCODE)." }
    Push-Location $BackendDir
    try {
        & $VenvPython -m PyInstaller `
            --noconfirm `
            --clean `
            --name AntAudioConverter `
            --distpath $DistDir `
            --workpath $PyWorkDir `
            --specpath $PyWorkDir `
            --paths $BackendDir `
            --collect-all yt_dlp `
            --collect-all yt_dlp_ejs `
            --hidden-import uvicorn.logging `
            --hidden-import uvicorn.loops.auto `
            --hidden-import uvicorn.protocols.http.auto `
            --hidden-import uvicorn.protocols.websockets.auto `
            --hidden-import uvicorn.lifespan.on `
            (Join-Path $BackendDir 'app\main.py')
        if ($LASTEXITCODE -ne 0) { throw "PyInstaller paketlemesi başarısız oldu ($LASTEXITCODE)." }
    }
    finally {
        Pop-Location
    }
    Write-Host "[OK] Windows EXE oluşturuldu: $DistDir\AntAudioConverter\AntAudioConverter.exe" -ForegroundColor Green
}
