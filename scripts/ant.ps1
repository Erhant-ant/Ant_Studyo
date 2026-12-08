<#
.SYNOPSIS
    Unified Ant_Studyo CLI for managing applications inside apps/.
.EXAMPLE
    .\scripts\ant.ps1 list
    .\scripts\ant.ps1 setup -App ant-pdf-studio
    .\scripts\ant.ps1 build -App ant-pdf-studio
    .\scripts\ant.ps1 start -App ant-pdf-studio
    .\scripts\ant.ps1 test  -App ant-pdf-studio
    .\scripts\ant.ps1 setup -App ant-audio-converter
    .\scripts\ant.ps1 start -App ant-audio-converter
#>
[CmdletBinding()]
param(
    [Parameter(Position = 0, Mandatory = $true)]
    [ValidateSet('list', 'setup', 'build', 'start', 'stop', 'test')]
    [string]$Command,

    [string]$App = 'ant-pdf-studio',
    [switch]$NoBrowser
)

$ErrorActionPreference = 'Stop'
$RepoRoot = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
$AppsRoot = Join-Path $RepoRoot 'apps'

if ($Command -eq 'list') {
    Write-Host "=== Ant_Studyo Applications ===" -ForegroundColor Cyan
    Get-ChildItem -Path $AppsRoot -Directory | Sort-Object Name | ForEach-Object {
        $hasBackend = Test-Path (Join-Path $_.FullName 'backend\app\main.py')
        $hasNodeApp = Test-Path (Join-Path $_.FullName 'package.json')
        $status = if ($hasBackend -or $hasNodeApp) { '[READY]' } else { '[PLANNED SPEC]' }
        $color = if ($hasBackend -or $hasNodeApp) { 'Green' } else { 'Yellow' }
        Write-Host ("  {0,-16} {1}" -f $status, $_.Name) -ForegroundColor $color
    }
    exit 0
}

$AppDir = Join-Path $AppsRoot $App
if (-not (Test-Path $AppDir)) {
    throw "Application '$App' not found in $AppsRoot. Run '.\scripts\ant.ps1 list'."
}

$IsNodeApp = (Test-Path (Join-Path $AppDir 'package.json')) -and (-not (Test-Path (Join-Path $AppDir 'scripts\setup.ps1')))

if ($IsNodeApp) {
    Push-Location $AppDir
    try {
        switch ($Command) {
            'setup' {
                & npm install
                if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
            }
            'build' {
                & npm run build
                if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
            }
            'start' {
                Write-Host "Starting $App locally at http://localhost:5173 (Ctrl+C to stop)..." -ForegroundColor Cyan
                & npm run dev
                if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
            }
            'stop' {
                Write-Host "Press Ctrl+C in the running '$App' terminal window to stop Vite dev server." -ForegroundColor Yellow
            }
            'test' {
                & npm run typecheck
                if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
                & npm test
                if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
                Write-Host "[OK] All checks passed for $App." -ForegroundColor Green
            }
        }
    }
    finally {
        Pop-Location
    }
    exit 0
}

$ScriptsDir = Join-Path $AppDir 'scripts'
if (-not (Test-Path $ScriptsDir)) {
    throw "'$App' is currently in planned specification stage (no runnable scripts yet). See $AppDir\README.md."
}

switch ($Command) {
    'setup' {
        & (Join-Path $ScriptsDir 'setup.ps1') -AutoInstallFFmpeg -IncludeDev
        if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    }
    'build' {
        & (Join-Path $ScriptsDir 'build.ps1')
        if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    }
    'start' {
        if ($NoBrowser) {
            & (Join-Path $ScriptsDir 'start.ps1') -NoBrowser
        } else {
            & (Join-Path $ScriptsDir 'start.ps1')
        }
        if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    }
    'stop' {
        & (Join-Path $ScriptsDir 'stop.ps1')
        if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    }
    'test' {
        $BackendDir = Join-Path $AppDir 'backend'
        $FrontendDir = Join-Path $AppDir 'frontend'
        $VenvPy = Join-Path $BackendDir '.venv\Scripts\python.exe'
        if (Test-Path $VenvPy) {
            Push-Location $BackendDir
            try {
                & $VenvPy -m ruff check app tests
                if ($LASTEXITCODE -ne 0) { throw "Backend ruff failed ($LASTEXITCODE)" }
                & $VenvPy -m pytest -q
                if ($LASTEXITCODE -ne 0) { throw "Backend pytest failed ($LASTEXITCODE)" }
            }
            finally { Pop-Location }
        }
        if (Test-Path (Join-Path $FrontendDir 'pubspec.yaml')) {
            Push-Location $FrontendDir
            try {
                & flutter analyze
                if ($LASTEXITCODE -ne 0) { throw "Flutter analyze failed ($LASTEXITCODE)" }
                & flutter test
                if ($LASTEXITCODE -ne 0) { throw "Flutter test failed ($LASTEXITCODE)" }
            }
            finally { Pop-Location }
        }
        Write-Host "[OK] All checks passed for $App." -ForegroundColor Green
    }
}
