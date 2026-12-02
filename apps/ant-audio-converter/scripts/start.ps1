[CmdletBinding()]
param(
    [switch]$Dev,
    [switch]$NoBrowser
)

$ErrorActionPreference = 'Stop'
$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$ProjectRoot = Split-Path -Parent $ScriptDir
$BackendDir = Join-Path $ProjectRoot 'backend'
$FrontendDir = Join-Path $ProjectRoot 'frontend'
$VenvPython = Join-Path $BackendDir '.venv\Scripts\python.exe'
$PidFile = Join-Path $ProjectRoot 'storage\temp\backend.pid'
$HealthUrl = 'http://127.0.0.1:8765/api/v1/health'
$AppUrl = 'http://127.0.0.1:8765'

if (-not (Test-Path $VenvPython)) {
    throw "Python sanal ortamı bulunamadı ($VenvPython). Önce scripts\setup.ps1 çalıştırın."
}

$WebIndex = Join-Path $FrontendDir 'build\web\index.html'
if (-not $Dev -and -not (Test-Path $WebIndex)) {
    Write-Host "Flutter Web build bulunamadı; production build alınıyor..." -ForegroundColor Yellow
    & (Join-Path $ScriptDir 'build.ps1')
}

# Check if already running cleanly
$AlreadyUp = $false
try {
    $h = Invoke-RestMethod -Uri $HealthUrl -TimeoutSec 2
    if ($h.status -eq 'ok') { $AlreadyUp = $true }
}
catch {}

if ($AlreadyUp) {
    Write-Host "Ant Audio Converter backend zaten çalışıyor ($AppUrl)." -ForegroundColor Green
    if (-not $NoBrowser) { Start-Process $AppUrl }
    exit 0
}

New-Item -ItemType Directory -Force -Path (Split-Path $PidFile) | Out-Null

$env:AAC_DEV_MODE = if ($Dev) { 'true' } else { 'false' }

Write-Host "Ant Audio Converter başlatılıyor..." -ForegroundColor Cyan
$Proc = Start-Process -FilePath $VenvPython `
    -ArgumentList @('-m', 'app.main') `
    -WorkingDirectory $BackendDir `
    -WindowStyle Hidden `
    -PassThru

Set-Content -Path $PidFile -Value $Proc.Id -Encoding ascii

$Ready = $false
for ($i = 0; $i -lt 60; $i++) {
    Start-Sleep -Milliseconds 500
    if ($Proc.HasExited) {
        Remove-Item -Force $PidFile -ErrorAction SilentlyContinue
        throw "Backend sunucusu beklenmedik şekilde sonlandı (ExitCode: $($Proc.ExitCode))."
    }
    try {
        $resp = Invoke-RestMethod -Uri $HealthUrl -TimeoutSec 2
        if ($resp.status -eq 'ok') {
            $Ready = $true
            break
        }
    }
    catch {}
}

if (-not $Ready) {
    throw "Backend sunucusu sağlık kontrolüne zamanında yanıt vermedi."
}

Write-Host "[OK] Ant Audio Converter hazır: $AppUrl (PID: $($Proc.Id))" -ForegroundColor Green
if (-not $NoBrowser) {
    if ($Dev) {
        Write-Host "Development modunda frontend için: Set-Location frontend; flutter run -d chrome --web-port 8766" -ForegroundColor Yellow
    }
    else {
        Start-Process $AppUrl
    }
}
