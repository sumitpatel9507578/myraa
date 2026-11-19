Write-Host "========================================================" -ForegroundColor Cyan
Write-Host "Starting Myraa Standalone Windows Desktop Application..." -ForegroundColor Cyan
Write-Host "========================================================" -ForegroundColor Cyan
Set-Location $PSScriptRoot

if (-not (Test-Path -Path "node_modules")) {
    Write-Host "[Setup] Installing dependencies first..." -ForegroundColor Yellow
    npm install --legacy-peer-deps
}

Write-Host "[Myraa] Launching Electron Desktop Window with direct IPC..." -ForegroundColor Green
npx electron .
