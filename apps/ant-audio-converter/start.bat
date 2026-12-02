@echo off
setlocal
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\start.ps1" %*
if errorlevel 1 (
    echo.
    echo [HATA] Ant Audio Converter baslatilamadi.
    pause
    exit /b 1
)
