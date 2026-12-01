# FluencyOS One-Click Windows Launcher
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
if (!(Test-Path (Join-Path $root ".env"))) {
  Copy-Item (Join-Path $root ".env.example") (Join-Path $root ".env")
}

Write-Host "Starting FluencyOS Backend (http://127.0.0.1:8000)..." -ForegroundColor Cyan
$backend = Start-Process -FilePath (Join-Path $root "backend\.venv\Scripts\python.exe") `
  -ArgumentList "-m", "uvicorn", "app.main:app", "--reload", "--host", "127.0.0.1", "--port", "8000" `
  -WorkingDirectory (Join-Path $root "backend") -PassThru

Write-Host "Starting FluencyOS Frontend (http://127.0.0.1:5173)..." -ForegroundColor Cyan
$frontend = Start-Process -FilePath "cmd.exe" `
  -ArgumentList "/c", "npm run dev -- --host 127.0.0.1 --port 5173" `
  -WorkingDirectory (Join-Path $root "frontend") -PassThru

Write-Host "FluencyOS is starting! Open http://127.0.0.1:5173 in your browser." -ForegroundColor Green
Write-Host "Press Enter to stop both servers..."
Read-Host | Out-Null

if ($backend -and !$backend.HasExited) { Stop-Process -Id $backend.Id -Force }
if ($frontend -and !$frontend.HasExited) { taskkill /PID $frontend.Id /T /F | Out-Null }
