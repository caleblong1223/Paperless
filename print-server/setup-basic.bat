@echo off
echo ========================================
echo   Basic Print Server Setup (No Admin Required)
echo ========================================

REM Check Node.js
node --version >nul 2>&1
if %errorlevel% neq 0 (
    echo ERROR: Node.js not installed!
    echo Download from: https://nodejs.org/
    echo Then run this script again.
    pause
    exit /b 1
)

REM Check npm
npm --version >nul 2>&1
if %errorlevel% neq 0 (
    echo ERROR: npm not available!
    pause
    exit /b 1
)

REM Install dependencies
echo Installing dependencies...
call npm install
if %errorlevel% neq 0 (
    echo ERROR: Failed to install dependencies!
    pause
    exit /b 1
)

REM Install PM2 globally
echo Installing PM2...
call npm install -g pm2
if %errorlevel% neq 0 (
    echo WARNING: PM2 global install failed. Trying local install...
    call npm install pm2
)

REM Create logs directory
if not exist logs mkdir logs

REM Start print server
echo Starting print server...
call pm2 start ecosystem.config.js
call pm2 save

REM Check if running
call pm2 list | findstr "print-server" >nul
if %errorlevel% neq 0 (
    echo WARNING: Print server may not have started correctly.
) else (
    echo SUCCESS: Print server is running!
)

echo.
echo ========================================
echo   Basic setup complete!
echo   Run start-print-server.bat to start manually
echo   Run test-print-server.bat to test
echo ========================================

pause