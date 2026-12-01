# SPR Note - PowerShell Development Launcher
Write-Host "============================================================" -ForegroundColor Cyan
Write-Host "          SPR NOTE - FULL STACK DEV LAUNCHER" -ForegroundColor Cyan
Write-Host "============================================================" -ForegroundColor Cyan
Write-Host ""

$venvPython = Join-Path $PSScriptRoot "venv\Scripts\python.exe"
$pythonCmd = if (Test-Path $venvPython) { "..\venv\Scripts\python.exe" } else { "python" }
$pmCmd = if (Get-Command pnpm -ErrorAction SilentlyContinue) { "pnpm" } else { "npm" }

Write-Host "[*] Starting Backend (Django on http://127.0.0.1:8000)..." -ForegroundColor Yellow
Start-Process cmd -WorkingDirectory (Join-Path $PSScriptRoot "backend") -ArgumentList "/k $pythonCmd manage.py runserver"

Write-Host "[*] Starting Frontend (Vite on http://localhost:5173)..." -ForegroundColor Yellow
Start-Process cmd -WorkingDirectory (Join-Path $PSScriptRoot "apps\spr-note-web") -ArgumentList "/k $pmCmd run dev"

Write-Host ""
Write-Host "[OK] Both servers launched in separate windows!" -ForegroundColor Green
Write-Host "[*] Backend:  http://127.0.0.1:8000" -ForegroundColor Cyan
Write-Host "[*] Frontend: http://localhost:5174" -ForegroundColor Cyan
