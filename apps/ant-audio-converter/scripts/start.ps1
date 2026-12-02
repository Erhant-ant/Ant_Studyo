[CmdletBinding()]
param(
    [switch]$Dev,
    [switch]$NoBrowser,
    [switch]$Restart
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

# Check if already running cleanly and up to date
$AlreadyUp = $false
$NeedsRestart = [bool]$Restart
try {
    $h = Invoke-RestMethod -Uri $HealthUrl -TimeoutSec 2
    if ($h.status -eq 'ok') {
        $AlreadyUp = $true
        $Listener = Get-NetTCPConnection -LocalPort 8765 -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1
        if ($Listener -and $Listener.OwningProcess -gt 0) {
            $ProcInfo = Get-Process -Id $Listener.OwningProcess -ErrorAction SilentlyContinue
            if ($ProcInfo) {
                $NewestBackendFile = Get-ChildItem -Path (Join-Path $BackendDir 'app') -Recurse -File -Filter '*.py' -ErrorAction SilentlyContinue |
                    Sort-Object LastWriteTime -Descending | Select-Object -First 1
                if ($NewestBackendFile -and $NewestBackendFile.LastWriteTime -gt $ProcInfo.StartTime) {
                    $NeedsRestart = $true
                }
            }
        }
    }
}
catch {}

if ($AlreadyUp -and $NeedsRestart) {
    Write-Host "Güncellenmiş backend algılandı; eski sunucu yenileniyor..." -ForegroundColor Yellow
    & (Join-Path $ScriptDir 'stop.ps1')
    Start-Sleep -Milliseconds 600
    $AlreadyUp = $false
}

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
