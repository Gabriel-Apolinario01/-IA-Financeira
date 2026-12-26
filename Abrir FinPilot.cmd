@echo off
setlocal
cd /d "%~dp0"
set "NEXT_TELEMETRY_DISABLED=1"
node scripts\finpilot-local.mjs
if errorlevel 1 (
  echo Confira a primeira instalacao em COMECE AQUI.txt.
  pause
)
endlocal
