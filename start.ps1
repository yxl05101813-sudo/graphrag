# Graph RAG — One-click start frontend + backend
# Usage: .\start.ps1

$projectRoot = Split-Path -Parent $MyInvocation.MyCommand.Path

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  Graph RAG — Start Dev Environment" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

# ── Backend ──
Write-Host "[1/2] Starting backend (FastAPI :8000)..." -ForegroundColor Yellow

$backendUvicorn = Join-Path $projectRoot "backend\.venv\Scripts\uvicorn.exe"

if (-not (Test-Path $backendUvicorn)) {
    Write-Host "  venv not found, creating..." -ForegroundColor Red
    Push-Location (Join-Path $projectRoot "backend")
    uv venv
    . .\.venv\Scripts\Activate.ps1
    uv pip install -r requirements.txt
    Pop-Location
    $backendUvicorn = Join-Path $projectRoot "backend\.venv\Scripts\uvicorn.exe"
}

$backendCmd = @"
Write-Host 'Graph RAG Backend' -ForegroundColor Cyan
cd '$projectRoot'
. '$backendUvicorn' backend.api:app --host 0.0.0.0 --port 8000 --reload
"@

Start-Process powershell -ArgumentList "-NoExit", "-Command", $backendCmd

Write-Host "  Backend: http://localhost:8000" -ForegroundColor Green
Write-Host "  API docs: http://localhost:8000/docs" -ForegroundColor Green
Write-Host ""

# ── Frontend ──
Write-Host "[2/2] Starting frontend (Vite :5173)..." -ForegroundColor Yellow

$frontendDir = Join-Path $projectRoot "frontend"

$frontendCmd = @"
Write-Host 'Graph RAG Frontend' -ForegroundColor Cyan
cd '$frontendDir'
Write-Host '  npm run dev' -ForegroundColor Green
npm run dev
"@

Start-Process powershell -ArgumentList "-NoExit", "-Command", $frontendCmd

Write-Host "  Frontend: http://localhost:5173" -ForegroundColor Green
Write-Host ""

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  Backend  : http://localhost:8000" -ForegroundColor White
Write-Host "  Frontend : http://localhost:5173" -ForegroundColor White
Write-Host "  API Docs : http://localhost:8000/docs" -ForegroundColor White
Write-Host "========================================" -ForegroundColor Cyan
