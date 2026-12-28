@echo off
title Website editor
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo The editor needs Node.js. Install the LTS version from https://nodejs.org and try again.
  pause
  exit /b
)
node "editor\server.js"
pause
