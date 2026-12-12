# Launch SyncMind AI (port 8001) and Backend (port 8000) together locally
$root = Split-Path -Parent $MyInvocation.MyCommand.Path

$aiPython = Join-Path $root "ai\.venv\Scripts\python.exe"
if (-not (Test-Path $aiPython)) {
    $aiPython = "python"
}

$backendPython = Join-Path $root "backend\.venv\Scripts\python.exe"
if (-not (Test-Path $backendPython)) {
    $backendPython = "python"
}

Write-Host "Starting SyncMind AI Service on http://localhost:8001 ..." -ForegroundColor Cyan
$aiProc = Start-Process -FilePath $aiPython -ArgumentList "-m", "uvicorn", "teamski_ai.api.main:app", "--reload", "--port", "8001" -WorkingDirectory (Join-Path $root "ai") -PassThru

Write-Host "Starting SyncMind Backend Service on http://localhost:8000 ..." -ForegroundColor Green
$backendProc = Start-Process -FilePath $backendPython -ArgumentList "-m", "uvicorn", "app.main:app", "--reload", "--port", "8000" -WorkingDirectory (Join-Path $root "backend") -PassThru

Write-Host ""
Write-Host "Services running:"
Write-Host "  Backend API & Swagger : http://localhost:8000/docs"
Write-Host "  AI Module & Swagger   : http://localhost:8001/docs"
Write-Host "Press Ctrl+C to stop waiting (close child windows to stop servers)."

try {
    Wait-Process -Id $aiProc.Id, $backendProc.Id
} finally {
    if (-not $aiProc.HasExited) { Stop-Process -Id $aiProc.Id -Force }
    if (-not $backendProc.HasExited) { Stop-Process -Id $backendProc.Id -Force }
}
