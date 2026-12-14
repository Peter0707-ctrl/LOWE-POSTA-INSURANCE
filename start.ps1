$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$backendDir = Join-Path $root "backend"
$frontendDir = Join-Path $root "frontend"

$lanIp = (Get-NetIPAddress -AddressFamily IPv4 |
  Where-Object { $_.InterfaceAlias -notlike '*Loopback*' -and $_.IPAddress -notlike '169.254.*' -and $_.InterfaceAlias -like '*Wi-Fi*' } |
  Select-Object -First 1 -ExpandProperty IPAddress)
if (-not $lanIp) {
  $lanIp = (Get-NetIPAddress -AddressFamily IPv4 |
    Where-Object { $_.InterfaceAlias -notlike '*Loopback*' -and $_.IPAddress -notlike '169.254.*' } |
    Select-Object -First 1 -ExpandProperty IPAddress)
}

Write-Host "Starting LIPCAMS Backend (http://0.0.0.0:8000)..." -ForegroundColor Cyan
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$backendDir'; .\.venv\Scripts\uvicorn.exe app.main:app --reload --host 0.0.0.0 --port 8000"

Start-Sleep -Seconds 2

Write-Host "Starting LIPCAMS Frontend (http://0.0.0.0:5173)..." -ForegroundColor Cyan
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$frontendDir'; npm run dev"

Write-Host ""
Write-Host "LIPCAMS is LIVE!" -ForegroundColor Green
Write-Host "  On this PC   : http://localhost:5173" -ForegroundColor White
if ($lanIp) {
  Write-Host "  On Phones    : http://${lanIp}:5173  (Same Wi-Fi / Hotspot)" -ForegroundColor Yellow
}
