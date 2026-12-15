@echo off
title Ecosystem Development Launcher
color 0A
setlocal enabledelayedexpansion

echo ============================================================
echo           ECOSYSTEM DEVELOPMENT LAUNCHER (TABS)
echo ============================================================
echo.

:: Detect Python command relative to backend dir (prevents nested-quote errors in paths with spaces)
set "PYTHON_CMD=python"
if exist "%~dp0venv\Scripts\python.exe" (
    set "PYTHON_CMD=..\venv\Scripts\python.exe"
)

:: Detect Package Manager (pnpm or npm)
set "PM_CMD=pnpm"
where pnpm >nul 2>&1 || set "PM_CMD=npm"

:: Detect Windows Terminal (wt.exe) for single-window multi-tab support
set "USE_WT=0"
where wt.exe >nul 2>&1 && set "USE_WT=1"

:: Check command-line arguments for direct launch
if /i "%1"=="universe" goto run_universe
if /i "%1"=="2" goto run_universe
if /i "%1"=="spr" goto run_spr
if /i "%1"=="1" goto run_spr
if /i "%1"=="all" goto run_all
if /i "%1"=="3" goto run_all
if /i "%1"=="mobile" goto run_mobile
if /i "%1"=="4" goto run_mobile

:: Interactive Selection Menu
echo Select development mode to launch:
echo.
echo   [1] SPR Note Full Stack (Local PC)
echo   [2] Our Little Universe (Port 5175)
echo   [3] Launch All (SPR Note + Our Little Universe in 3 Tabs)
echo   [4] SPR Note Mobile / Tailscale Mode (PC + Phone Access)
echo   [5] Exit
echo.
set /p "CHOICE=Enter choice [1-5] (Default is 1): "

if "%CHOICE%"=="" set "CHOICE=1"
if "%CHOICE%"=="1" goto run_spr
if "%CHOICE%"=="2" goto run_universe
if "%CHOICE%"=="3" goto run_all
if "%CHOICE%"=="4" goto run_mobile
if "%CHOICE%"=="5" exit /b 0

echo [!] Invalid selection. Defaulting to SPR Note Full Stack...
timeout /t 1 >nul
goto run_spr

:run_spr
echo.
echo [*] Starting SPR Note (Backend: 8000, Frontend: 5174)...
if "%USE_WT%"=="1" (
    echo [*] Launching tabs in Windows Terminal...
    start "" wt -d "%~dp0backend" --title "SPR Note - Backend" cmd /k "%PYTHON_CMD% manage.py runserver" ; nt -d "%~dp0apps\spr-note-web" --title "SPR Note - Frontend" cmd /k "%PM_CMD% run dev"
    echo [OK] Both services launched in Windows Terminal tabs!
) else (
    echo [!] Windows Terminal not detected. Falling back to separate windows...
    start "SPR Note - Backend" /D "%~dp0backend" cmd /k "%PYTHON_CMD% manage.py runserver"
    start "SPR Note - Frontend" /D "%~dp0apps\spr-note-web" cmd /k "%PM_CMD% run dev"
    echo [OK] Both services launched in separate windows!
)
echo [*] Backend:  http://127.0.0.1:8000
echo [*] Frontend: http://localhost:5174
echo.
pause
exit /b 0

:run_mobile
echo.
echo [*] Starting SPR Note in Mobile / Tailscale Preview Mode (Backend: 8000, Frontend: 5174)...
if "%USE_WT%"=="1" (
    echo [*] Launching tabs in Windows Terminal...
    start "" wt -d "%~dp0backend" --title "SPR Note - Backend" cmd /k "%PYTHON_CMD% manage.py runserver" ; nt -d "%~dp0apps\spr-note-web" --title "SPR Note - Frontend (Mobile/LAN)" cmd /k "%PM_CMD% run dev:mobile"
    echo [OK] Both services launched in Windows Terminal tabs!
) else (
    echo [!] Windows Terminal not detected. Falling back to separate windows...
    start "SPR Note - Backend" /D "%~dp0backend" cmd /k "%PYTHON_CMD% manage.py runserver"
    start "SPR Note - Frontend (Mobile/LAN)" /D "%~dp0apps\spr-note-web" cmd /k "%PM_CMD% run dev:mobile"
    echo [OK] Both services launched in separate windows!
)
echo [*] Backend:  http://127.0.0.1:8000
echo [*] PC URL:   http://localhost:5174
echo [*] Phone URLs (use Tailscale IP if outside Wi-Fi, or LAN IP on same Wi-Fi):
powershell -NoProfile -Command "[System.Net.NetworkInformation.NetworkInterface]::GetAllNetworkInterfaces() | Where-Object { $_.OperationalStatus -eq 'Up' } | ForEach-Object { $n = $_.Name; $_.GetIPProperties().UnicastAddresses | Where-Object { $_.Address.AddressFamily -eq 'InterNetwork' } | ForEach-Object { $ip = $_.Address.IPAddressToString; if ($ip -notlike '127.*' -and $ip -notlike '169.254.*') { Write-Host ('    http://' + $ip + ':5174  [' + $n + ']') } } }"
echo.
echo [*] Phone Camera QR Scan Tip: Browsers require HTTPS for camera on network IPs.
echo     Run: tailscale serve --bg 5174  (gives an https://*.ts.net URL for phone camera!)
echo.
pause
exit /b 0

:run_universe
echo.
echo [*] Starting Our Little Universe (Frontend: 5175)...
if "%USE_WT%"=="1" (
    echo [*] Launching in Windows Terminal tab...
    start "" wt -d "%~dp0apps\our-little-universe" --title "Our Little Universe" cmd /k "%PM_CMD% run dev"
    echo [OK] Launched in Windows Terminal!
) else (
    start "Our Little Universe" /D "%~dp0apps\our-little-universe" cmd /k "%PM_CMD% run dev"
    echo [OK] Launched in separate window!
)
echo [*] Universe App: http://localhost:5175
echo.
pause
exit /b 0

:run_all
echo.
echo [*] Starting All Services in Tabs (Backend, SPR Note, Our Little Universe)...
if "%USE_WT%"=="1" (
    echo [*] Launching 3 tabs in Windows Terminal...
    start "" wt -d "%~dp0backend" --title "SPR Note - Backend" cmd /k "%PYTHON_CMD% manage.py runserver" ; nt -d "%~dp0apps\spr-note-web" --title "SPR Note - Frontend" cmd /k "%PM_CMD% run dev" ; nt -d "%~dp0apps\our-little-universe" --title "Our Little Universe" cmd /k "%PM_CMD% run dev"
    echo [OK] All 3 services launched in tabs within a single Windows Terminal!
) else (
    echo [!] Windows Terminal not detected. Falling back to separate windows...
    start "SPR Note - Backend" /D "%~dp0backend" cmd /k "%PYTHON_CMD% manage.py runserver"
    start "SPR Note - Frontend" /D "%~dp0apps\spr-note-web" cmd /k "%PM_CMD% run dev"
    start "Our Little Universe" /D "%~dp0apps\our-little-universe" cmd /k "%PM_CMD% run dev"
    echo [OK] All 3 services launched in separate windows!
)
echo [*] Backend:      http://127.0.0.1:8000
echo [*] SPR Note Web: http://localhost:5174
echo [*] Universe App: http://localhost:5175
echo.
pause
exit /b 0
