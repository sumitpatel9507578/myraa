@echo off
title Myraa Desktop - Living Voice AI Companion
echo ========================================================
echo Starting Myraa Standalone Windows Desktop Application...
echo ========================================================
cd /d "%~dp0"

if not exist "node_modules" (
    echo [Setup] First time run detected. Installing dependencies...
    call npm install --legacy-peer-deps
)

echo [Myraa] Launching Electron Desktop Window with direct IPC...
call npx electron .
pause
