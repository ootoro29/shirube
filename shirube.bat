@echo off
setlocal

where node >nul 2>&1
if errorlevel 1 (
  echo [Shirube] Node.js (v20+) was not found. Please install it from https://nodejs.org/
  pause
  exit /b 1
)

node "%~dp0scripts\shirube.mjs" %*
endlocal
