[CmdletBinding()]
param(
    [switch]$Force,
    [switch]$FullBuild
)

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'

$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$ProjectRoot = Split-Path -Parent $ScriptDir
$ToolsDir = Join-Path $ProjectRoot 'tools'
$DownloadDir = Join-Path $ToolsDir '_dl'
$TargetDir = Join-Path $ToolsDir 'ffmpeg'
$TargetBin = Join-Path $TargetDir 'bin'
$FfmpegExe = Join-Path $TargetBin 'ffmpeg.exe'
$FfprobeExe = Join-Path $TargetBin 'ffprobe.exe'

if ((Test-Path $FfmpegExe) -and (Test-Path $FfprobeExe) -and -not $Force) {
    Write-Host "FFmpeg and FFprobe are already present at $TargetBin"
    exit 0
}

New-Item -ItemType Directory -Force -Path $DownloadDir | Out-Null

function Get-ExpectedSha256 {
    param([string]$ShaUrl)
    $raw = (Invoke-WebRequest -Uri $ShaUrl -UseBasicParsing -TimeoutSec 60).Content
    if ($raw -match '([a-fA-F0-9]{64})') {
        return $Matches[1].ToLowerInvariant()
    }
    throw "Could not parse SHA-256 hash from $ShaUrl"
}

$ZipPath = Join-Path $DownloadDir 'ffmpeg.zip'
$ExtractDir = Join-Path $DownloadDir 'extracted'

if (-not $FullBuild) {
    $ZipUrl = 'https://www.gyan.dev/ffmpeg/builds/ffmpeg-release-essentials.zip'
    $ShaUrl = 'https://www.gyan.dev/ffmpeg/builds/ffmpeg-release-essentials.zip.sha256'
    Write-Host "Downloading FFmpeg release-essentials from gyan.dev..."
    $ExpectedHash = Get-ExpectedSha256 -ShaUrl $ShaUrl
    Invoke-WebRequest -Uri $ZipUrl -OutFile $ZipPath -UseBasicParsing -TimeoutSec 300
}
else {
    Write-Host "Querying GitHub GyanD/codexffmpeg latest release for full build..."
    $Release = Invoke-RestMethod -Uri 'https://api.github.com/repos/GyanD/codexffmpeg/releases/latest' -TimeoutSec 60
    $Asset = $Release.assets | Where-Object { $_.name -match 'full_build\.zip$' } | Select-Object -First 1
    if (-not $Asset) {
        throw 'Could not locate full_build.zip asset in latest GyanD/codexffmpeg release.'
    }
    $ShaAsset = $Release.assets | Where-Object { $_.name -eq ($Asset.name + '.sha256') } | Select-Object -First 1
    Write-Host "Downloading $($Asset.name)..."
    Invoke-WebRequest -Uri $Asset.browser_download_url -OutFile $ZipPath -UseBasicParsing -TimeoutSec 300
    if ($ShaAsset) {
        $ExpectedHash = Get-ExpectedSha256 -ShaUrl $ShaAsset.browser_download_url
    }
    elseif ($Asset.digest -and $Asset.digest -match 'sha256:([a-fA-F0-9]{64})') {
        $ExpectedHash = $Matches[1].ToLowerInvariant()
    }
    else {
        throw "No SHA-256 verification source available for $($Asset.name)"
    }
}

$ActualHash = (Get-FileHash -Path $ZipPath -Algorithm SHA256).Hash.ToLowerInvariant()
if ($ActualHash -ne $ExpectedHash) {
    Remove-Item -Force $ZipPath -ErrorAction SilentlyContinue
    throw "SHA-256 verification failed! Expected: $ExpectedHash, Actual: $ActualHash"
}
Write-Host "SHA-256 verified: $ActualHash"

if (Test-Path $ExtractDir) {
    Remove-Item -Recurse -Force $ExtractDir
}
New-Item -ItemType Directory -Force -Path $ExtractDir | Out-Null
Expand-Archive -Path $ZipPath -DestinationPath $ExtractDir -Force

$ExtractedRoot = Get-ChildItem -Path $ExtractDir -Directory | Select-Object -First 1
if (-not $ExtractedRoot) {
    throw 'Extracted FFmpeg archive did not contain a root directory.'
}

if (Test-Path $TargetDir) {
    Remove-Item -Recurse -Force $TargetDir
}
New-Item -ItemType Directory -Force -Path $TargetBin | Out-Null

$SrcBin = Join-Path $ExtractedRoot.FullName 'bin'
Copy-Item -Path (Join-Path $SrcBin 'ffmpeg.exe') -Destination $TargetBin -Force
Copy-Item -Path (Join-Path $SrcBin 'ffprobe.exe') -Destination $TargetBin -Force

foreach ($doc in @('LICENSE', 'README.txt')) {
    $DocPath = Join-Path $ExtractedRoot.FullName $doc
    if (Test-Path $DocPath) {
        Copy-Item -Path $DocPath -Destination $TargetDir -Force
    }
}

Remove-Item -Recurse -Force $ExtractDir -ErrorAction SilentlyContinue
Remove-Item -Force $ZipPath -ErrorAction SilentlyContinue

Write-Host "Installed FFmpeg and FFprobe to $TargetBin"
