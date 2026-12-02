[CmdletBinding()]
param(
    [switch]$AutoInstallFFmpeg,
    [switch]$SkipFlutterPub,
    [switch]$IncludeDev
)

$ErrorActionPreference = 'Stop'
$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$ProjectRoot = Split-Path -Parent $ScriptDir
$BackendDir = Join-Path $ProjectRoot 'backend'
$FrontendDir = Join-Path $ProjectRoot 'frontend'
$VenvDir = Join-Path $BackendDir '.venv'
$VenvPython = Join-Path $VenvDir 'Scripts\python.exe'

Write-Host "=== Ant Audio Converter Kurulum (Setup) ===" -ForegroundColor Cyan

# 1. Check uv or Python 3.11-3.14
$UvCmd = Get-Command uv -ErrorAction SilentlyContinue
if ($UvCmd) {
    Write-Host "[OK] uv bulundu: $($UvCmd.Source)" -ForegroundColor Green
}
else {
    $PyCmd = Get-Command python -ErrorAction SilentlyContinue
    if (-not $PyCmd) {
        throw "Ne 'uv' ne de 'python' PATH üzerinde bulundu. Lütfen Python 3.12+ veya uv kurun."
    }
    Write-Host "[OK] Python bulundu: $($PyCmd.Source)" -ForegroundColor Green
}

# 2. Check Flutter SDK
$FlutterCmd = Get-Command flutter -ErrorAction SilentlyContinue
if (-not $FlutterCmd) {
    throw "Flutter SDK PATH üzerinde bulunamadı."
}
Write-Host "[OK] Flutter bulundu: $($FlutterCmd.Source)" -ForegroundColor Green

# 3. Check Deno / Node JS runtime for yt-dlp
$DenoCmd = Get-Command deno -ErrorAction SilentlyContinue
if ($DenoCmd) {
    Write-Host "[OK] Deno JS runtime bulundu: $($DenoCmd.Source)" -ForegroundColor Green
}
else {
    Write-Warning "Deno bulunamadı; yt-dlp bazı kaynaklar için Deno JS çalışma zamanı önermektedir (https://deno.com)."
}

# 4. Check FFmpeg & FFprobe
$LocalFfmpeg = Join-Path $ProjectRoot 'tools\ffmpeg\bin\ffmpeg.exe'
$LocalFfprobe = Join-Path $ProjectRoot 'tools\ffmpeg\bin\ffprobe.exe'
$SysFfmpeg = Get-Command ffmpeg -ErrorAction SilentlyContinue
if ((Test-Path $LocalFfmpeg) -and (Test-Path $LocalFfprobe)) {
    Write-Host "[OK] Proje içi FFmpeg/FFprobe hazır: $LocalFfmpeg" -ForegroundColor Green
}
elseif ($SysFfmpeg) {
    Write-Host "[OK] Sistem FFmpeg bulundu: $($SysFfmpeg.Source)" -ForegroundColor Green
}
else {
    Write-Warning "FFmpeg ve FFprobe bulunamadı."
    $InstallChoice = $AutoInstallFFmpeg
    if (-not $InstallChoice) {
        $ans = Read-Host "Resmî gyan.dev kaynağından SHA-256 doğrulamalı FFmpeg proje içine kurulsun mu? (E/H)"
        $InstallChoice = $ans -match '^(e|evet|y|yes)$'
    }
    if ($InstallChoice) {
        & (Join-Path $ScriptDir 'install-ffmpeg.ps1')
    }
    else {
        Write-Warning "FFmpeg kurulmadan medya dönüştürme çalışmayacaktır."
    }
}

# 5. Python Virtual Environment & Dependencies
if ($UvCmd) {
    if (-not (Test-Path $VenvPython)) {
        Write-Host "Python 3.13 sanal ortamı oluşturuluyor..."
        & uv venv $VenvDir --python 3.13
    }
    Write-Host "Kilitli Python bağımlılıkları yükleniyor..."
    & uv pip install --python $VenvPython -r (Join-Path $BackendDir 'requirements.txt')
    if ($IncludeDev) {
        & uv pip install --python $VenvPython -r (Join-Path $BackendDir 'requirements-dev.txt')
    }
}
else {
    if (-not (Test-Path $VenvPython)) {
        & python -m venv $VenvDir
    }
    & $VenvPython -m pip install --upgrade pip
    & $VenvPython -m pip install -r (Join-Path $BackendDir 'requirements.txt')
    if ($IncludeDev) {
        & $VenvPython -m pip install -r (Join-Path $BackendDir 'requirements-dev.txt')
    }
}

# 6. Flutter dependencies & localization
if (-not $SkipFlutterPub) {
    Write-Host "Flutter bağımlılıkları yükleniyor..."
    Push-Location $FrontendDir
    try {
        & flutter pub get
        & flutter gen-l10n
    }
    finally {
        Pop-Location
    }
}

# 7. Storage directories & SQLite migrations
Write-Host "Depolama dizinleri ve veritabanı migration'ları uygulanıyor..."
Push-Location $BackendDir
try {
    $InitCode = @"
from app.core.config import get_settings
from app.core.paths import ensure_storage_dirs
from app.core.migrations import run_migrations
s = get_settings()
st = ensure_storage_dirs(s.resolved_storage_dir)
ver = run_migrations(st.db_file)
print(f'Storage ready at {st.root}; SQLite schema v{ver}')
"@
    & $VenvPython -c $InitCode
}
finally {
    Pop-Location
}

Write-Host "Kurulum tamamlandı. Başlatmak için start.bat dosyasını çalıştırabilirsiniz." -ForegroundColor Green
