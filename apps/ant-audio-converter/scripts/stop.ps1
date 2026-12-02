[CmdletBinding()]
param()

$ErrorActionPreference = 'Stop'
$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$ProjectRoot = Split-Path -Parent $ScriptDir
$PidFile = Join-Path $ProjectRoot 'storage\temp\backend.pid'
$StoppedAny = $false

function Stop-AppBackendProcess {
    param([int]$ProcessId)
    $cim = Get-CimInstance Win32_Process -Filter "ProcessId = $ProcessId" -ErrorAction SilentlyContinue
    if (-not $cim) { return $false }
    if ($cim.CommandLine -notmatch 'app\.main') {
        Write-Warning "PID $ProcessId Ant Audio Converter'a ait görünmüyor ($($cim.CommandLine)). Durdurulmadı."
        return $false
    }
    $children = Get-CimInstance Win32_Process -Filter "ParentProcessId = $ProcessId" -ErrorAction SilentlyContinue
    foreach ($child in $children) {
        Stop-Process -Id $child.ProcessId -Force -ErrorAction SilentlyContinue
    }
    Stop-Process -Id $ProcessId -Force -ErrorAction SilentlyContinue
    return $true
}

if (Test-Path $PidFile) {
    $RawPid = (Get-Content -Path $PidFile -ErrorAction SilentlyContinue | Select-Object -First 1)
    $TargetPid = 0
    if ([int]::TryParse($RawPid, [ref]$TargetPid) -and $TargetPid -gt 0) {
        if (Stop-AppBackendProcess -ProcessId $TargetPid) {
            Write-Host "[OK] Ant Audio Converter (PID $TargetPid) güvenli biçimde durduruldu." -ForegroundColor Green
            $StoppedAny = $true
        }
    }
    Remove-Item -Force $PidFile -ErrorAction SilentlyContinue
}

# Fallback: if port 8765 is still held by a stale app.main process without matching PID file
$PortConns = Get-NetTCPConnection -LocalPort 8765 -State Listen -ErrorAction SilentlyContinue
foreach ($conn in $PortConns) {
    $ownerPid = [int]$conn.OwningProcess
    if ($ownerPid -gt 0 -and (Stop-AppBackendProcess -ProcessId $ownerPid)) {
        Write-Host "[OK] Port 8765 üzerindeki eski Ant Audio Converter süreci (PID $ownerPid) durduruldu." -ForegroundColor Green
        $StoppedAny = $true
    }
}

if (-not $StoppedAny) {
    Write-Host "Çalışan Ant Audio Converter süreci bulunamadı." -ForegroundColor Yellow
}