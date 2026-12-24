@echo off
cd /d "%~dp0"
start "" "http://localhost:5173"
node scripts/server.mjs
pause
