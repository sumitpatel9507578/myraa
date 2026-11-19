Write-Host "========================================================" -ForegroundColor Cyan
Write-Host "Starting Myraa Windows Local Agent on 127.0.0.1:5050..." -ForegroundColor Cyan
Write-Host "========================================================" -ForegroundColor Cyan
Set-Location $PSScriptRoot

if (-not (Test-Path -Path "node_modules")) {
    Write-Host "[Setup] Installing dependencies first..." -ForegroundColor Yellow
    npm install --legacy-peer-deps
}

Write-Host "[Myraa] Launching Local Agent daemon on localhost:5050..." -ForegroundColor Green
npx --yes tsx local-agent/src/server.ts
if ($LASTEXITCODE -ne 0) {
    Write-Host "[LocalAgent] Retrying via local-agent directory..." -ForegroundColor Yellow
    Set-Location (Join-Path $PSScriptRoot "local-agent")
    if (-not (Test-Path -Path "node_modules")) {
        npm install --legacy-peer-deps
    }
    npx --yes tsx src/server.ts
}
