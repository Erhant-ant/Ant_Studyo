[CmdletBinding()]
param(
    [ValidateSet('all', 'yt-dlp', 'ffmpeg')]
    [string]$Target = 'all',
    [switch]$RollbackFFmpeg
)

$ErrorActionPreference = 'Stop'
$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$ProjectRoot = Split-Path -Parent $ScriptDir
$BackendDir = Join-Path $ProjectRoot 'backend'
$VenvPython = Join-Path $BackendDir '.venv\Scripts\python.exe'
$FfmpegDir = Join-Path $ProjectRoot 'tools\ffmpeg'
$FfmpegBak = Join-Path $ProjectRoot 'tools\ffmpeg.bak'

if ($RollbackFFmpeg) {
    if (-not (Test-Path $FfmpegBak)) {
        throw "Geri dönülecek FFmpeg yedeği bulunamadı ($FfmpegBak)."
    }
    if (Test-Path $FfmpegDir) { Remove-Item -Recurse -Force $FfmpegDir }
    Copy-Item -Recurse -Force $FfmpegBak $FfmpegDir
    Write-Host "[OK] FFmpeg önceki sürüme geri döndürüldü." -ForegroundColor Green
    exit 0
}

if ($Target -in @('all', 'yt-dlp')) {
    if (-not (Test-Path $VenvPython)) {
        throw "Sanal ortam bulunamadı: $VenvPython"
    }
    $PrevVer = & $VenvPython -m yt_dlp --version
    $Marker = Join-Path $ProjectRoot 'storage\database\ytdlp_prev_version.txt'
    New-Item -ItemType Directory -Force -Path (Split-Path $Marker) | Out-Null
    Set-Content -Path $Marker -Value $PrevVer -Encoding utf8

    Write-Host "yt-dlp güncelleniyor (mevcut: $PrevVer)..." -ForegroundColor Cyan
    & uv pip install --python $VenvPython --upgrade "yt-dlp[default]"
    $NewVer = & $VenvPython -m yt_dlp --version
    Write-Host "[OK] yt-dlp güncellendi: $PrevVer -> $NewVer" -ForegroundColor Green
}

if ($Target -in @('all', 'ffmpeg')) {
    if (Test-Path $FfmpegDir) {
        if (Test-Path $FfmpegBak) { Remove-Item -Recurse -Force $FfmpegBak }
        Copy-Item -Recurse -Force $FfmpegDir $FfmpegBak
    }
    try {
        & (Join-Path $ScriptDir 'install-ffmpeg.ps1') -Force
    }
    catch {
        Write-Warning "FFmpeg güncellemesi başarısız, önceki sürüme dönülüyor..."
        if (Test-Path $FfmpegBak) {
            if (Test-Path $FfmpegDir) { Remove-Item -Recurse -Force $FfmpegDir }
            Copy-Item -Recurse -Force $FfmpegBak $FfmpegDir
        }
        throw
    }
}
