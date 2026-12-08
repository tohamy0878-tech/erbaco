@echo off
setlocal
chcp 65001 >nul
title Pro Pyramakerz Global ERP - GitHub Direct Push
cd /d "%~dp0"

if exist "C:\Program Files\nodejs\node.exe" (
  set "PATH=%PATH%;C:\Program Files\nodejs"
)

where node >nul 2>nul
if errorlevel 1 (
  echo [ERROR] Node.js was not found on this machine.
  echo Please make sure Node.js is installed in C:\Program Files\nodejs
  pause
  exit /b 1
)

node "%~dp0scripts\github-sync.mjs" --interactive %*
set "EXIT_CODE=%ERRORLEVEL%"

echo.
if "%EXIT_CODE%"=="0" (
  echo Done! You can close this window now.
) else (
  echo Finished with an error (exit code %EXIT_CODE%). Review the message above.
)
pause
exit /b %EXIT_CODE%
