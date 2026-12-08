<#
.SYNOPSIS
    Pre-push repository hygiene verifier for Ant_Studyo.
    Checks for banned binary artifacts, runtime databases, secrets, or local home paths.
#>
[CmdletBinding()]
param()

$ErrorActionPreference = 'Stop'
$RepoRoot = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
$Errors = @()

$BannedPaths = @(
    'apps\*\.venv',
    'apps\*\backend\.venv',
    'apps\*\tools',
    'apps\*\dist',
    'apps\*\build',
    'apps\*\frontend\build',
    'apps\*\frontend\.dart_tool',
    'apps\*\storage\database\*.db*'
)

foreach ($pattern in $BannedPaths) {
    $matches = Get-ChildItem -Path (Join-Path $RepoRoot $pattern) -ErrorAction SilentlyContinue
    if ($matches) {
        $Errors += "Found unignored build/runtime artifact matching '$pattern': $($matches.FullName -join ', ')"
    }
}

$TextFiles = Get-ChildItem -Path $RepoRoot -Recurse -File -Include *.md,*.py,*.dart,*.ps1,*.yml,*.yaml,*.json,*.txt,*.svg,*.html |
    Where-Object { $_.FullName -notmatch '\\(\.git|\.venv|node_modules|build|dist|releases|\.dart_tool|tools|assets\\fonts)\\' -and $_.Name -ne 'verify-repo.ps1' }

foreach ($file in $TextFiles) {
    $content = Get-Content -Path $file.FullName -Raw -ErrorAction SilentlyContinue
    if (-not $content) { continue }
    if ($env:USERPROFILE -and $content.IndexOf($env:USERPROFILE, [System.StringComparison]::OrdinalIgnoreCase) -ge 0) {
        $Errors += "Found local user profile path in $($file.FullName)"
    }
    if ($content -match '(ghp_|gho_|AIza[0-9A-Za-z\-_]{35}|sk-[0-9A-Za-z]{20,})') {
        $Errors += "Potential API/auth token string found in $($file.FullName)"
    }
}

if ($Errors.Count -gt 0) {
    Write-Host "[FAIL] Repository hygiene errors detected:" -ForegroundColor Red
    $Errors | ForEach-Object { Write-Host "  - $_" -ForegroundColor Red }
    exit 1
}

Write-Host "[OK] Repository hygiene verification passed (clean paths, no secrets or runtime artifacts)." -ForegroundColor Green
