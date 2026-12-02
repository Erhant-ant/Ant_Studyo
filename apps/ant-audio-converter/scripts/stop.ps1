[CmdletBinding()]
param()

$ErrorActionPreference = 'Stop'
$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$ProjectRoot = Split-Path -Parent $ScriptDir
$PidFile = Join-Path $ProjectRoot 'storage\temp\backend.pid'

if (-not (Test-Path $PidFile)) {
    Write-Host "Çalışan Ant Audio Converter PID kaydı bulunamadı." -ForegroundColor Yellow
    exit 0
}

$RawPid = (Get-Content -Path $PidFile -ErrorAction SilentlyContinue | Select-Object -First 1)
$TargetPid = 0
if (-not [int]::TryParse($RawPid, [ref]$TargetPid) -or $TargetPid -le 0) {
    Remove-Item -Force $PidFile -ErrorAction SilentlyContinue
    Write-Warning "Geçersiz PID dosyası temizlendi."
    exit 0
}

$CimProc = Get-CimInstance Win32_Process -Filter "ProcessId = $TargetPid" -ErrorAction SilentlyContinue
if (-not $CimProc) {
    Remove-Item -Force $PidFile -ErrorAction SilentlyContinue
    Write-Host "Süreç (PID $TargetPid) zaten kapalı." -ForegroundColor Green
    exit 0
}

if ($CimProc.CommandLine -notmatch 'app\.main') {
    Write-Warning "PID $TargetPid Ant Audio Converter'a ait görünmüyor ($($CimProc.CommandLine)). Durdurulmadı."
    exit 1
}

# Stop child processes created by our backend first, then parent
$Children = Get-CimInstance Win32_Process -Filter "ParentProcessId = $TargetPid" -ErrorAction SilentlyContinue
foreach ($Child in $Children) {
    Stop-Process -Id $Child.ProcessId -Force -ErrorAction SilentlyContinue
}
Stop-Process -Id $TargetPid -Force -ErrorAction SilentlyContinue
Remove-Item -Force $PidFile -ErrorAction SilentlyContinue
Write-Host "[OK] Ant Audio Converter (PID $TargetPid) güvenli biçimde durduruldu." -ForegroundColor Green
