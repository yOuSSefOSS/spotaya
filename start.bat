@echo off
setlocal
title spotaya — Local Dev Server
cd /d "%~dp0"

where node >nul 2>&1
if errorlevel 1 (
  echo [ERROR] Node.js is not installed or not in PATH.
  pause
  exit /b 1
)

if not exist "node_modules" (
  echo Installing dependencies...
  call npm install
  if errorlevel 1 (
    echo [ERROR] npm install failed.
    pause
    exit /b 1
  )
)

if not exist "public\images\spotaya-logo-sm.png" (
  echo Building brand assets...
  call npm run assets
  if errorlevel 1 (
    echo [ERROR] Asset build failed.
    pause
    exit /b 1
  )
)

if "%DATABASE_URL%"=="" (
  if not exist ".data\pglite" (
    echo Setting up local database...
    call npm run db:setup
    if errorlevel 1 (
      echo [ERROR] Database setup failed.
      pause
      exit /b 1
    )
  )
)

echo.
echo ====================================================
echo   spotaya is starting...
echo   Storefront (EN): http://localhost:3000/en
echo   Storefront (AR): http://localhost:3000/ar
echo   Admin Panel:     http://localhost:3000/admin
echo   Local Admin Pass: spotaya-admin (unless overridden)
echo   Press Ctrl+C to stop the server.
echo ====================================================
echo.

start "" /b cmd /c "timeout /t 4 /nobreak >nul && start http://localhost:3000/en"

call npm run dev
if errorlevel 1 (
  echo.
  echo [ERROR] Server stopped with an error.
  pause
  exit /b 1
)
