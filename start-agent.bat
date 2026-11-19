@echo off
title Myraa Windows Local Agent (127.0.0.1:5050)
echo ========================================================
echo Starting Myraa Windows Local Agent on 127.0.0.1:5050...
echo ========================================================
cd /d "%~dp0"

if not exist "node_modules" (
    echo [Setup] First time run detected. Installing dependencies...
    call npm install --legacy-peer-deps
)

echo [Myraa] Launching Local Agent daemon on localhost:5050...
call npx --yes tsx local-agent/src/server.ts
if %ERRORLEVEL% neq 0 (
    echo.
    echo [LocalAgent] Attempting direct fallback via local-agent package...
    cd local-agent
    if not exist "node_modules" (
        call npm install --legacy-peer-deps
    )
    call npx --yes tsx src/server.ts
)
pause
