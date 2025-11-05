@echo off
REM Firebase Disaster Recovery - Electron Run Script (Windows)
REM This script runs the Electron app locally on Windows

setlocal enabledelayedexpansion

REM Get the directory where the script is located
cd /d "%~dp0"

echo 🔥 Firebase Disaster Recovery - Electron App
echo.

REM Check if Node.js is installed
where node >nul 2>&1
if %errorlevel% neq 0 (
    echo ❌ Error: Node.js is not installed
    echo Please install Node.js 16+ from https://nodejs.org/
    exit /b 1
)

echo ✅ Node.js version: 
node -v

REM Check if npm is installed
where npm >nul 2>&1
if %errorlevel% neq 0 (
    echo ❌ Error: npm is not installed
    exit /b 1
)

echo ✅ npm version:
npm -v

REM Check if node_modules exists
if not exist "node_modules" (
    echo ⚠️  node_modules not found. Installing dependencies...
    call npm install
    echo.
)

REM Check if Electron is installed
if not exist "node_modules\electron" (
    echo ⚠️  Electron not found. Installing dependencies...
    call npm install
    echo.
)

REM Check if electron/main.js exists
if not exist "electron\main.js" (
    echo ❌ Error: electron\main.js not found
    exit /b 1
)

REM Check if renderer directory exists
if not exist "renderer" (
    echo ❌ Error: renderer directory not found
    exit /b 1
)

echo ✅ All checks passed!
echo.
echo Starting Electron app...
echo.

REM Set environment variables
set NODE_ENV=development
set ELECTRON_IS_DEV=1

REM Find electron executable
if exist "node_modules\.bin\electron.cmd" (
    set ELECTRON_CMD=node_modules\.bin\electron.cmd
) else if exist "node_modules\.bin\electron" (
    set ELECTRON_CMD=node_modules\.bin\electron
) else (
    echo Error: Electron executable not found
    echo Please run: npm install
    exit /b 1
)

REM Check for dev mode flag
if "%1"=="--dev" (
    echo 🔧 Running in development mode
    set ELECTRON_IS_DEV=1
    call %ELECTRON_CMD% . --dev
) else if "%1"=="-d" (
    echo 🔧 Running in development mode
    set ELECTRON_IS_DEV=1
    call %ELECTRON_CMD% . --dev
) else (
    call %ELECTRON_CMD% .
)

endlocal
