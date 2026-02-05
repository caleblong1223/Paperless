@echo off
echo ========================================
echo   Print Server Startup Script
echo ========================================

REM Check if PM2 is installed
pm2 --version >nul 2>&1
if %errorlevel% neq 0 (
    echo Installing PM2...
    call npm install -g pm2
)

REM Start the print server
echo Starting print server...
pm2 start ecosystem.config.js 2>nul
if %errorlevel% neq 0 (
    echo ERROR: Failed to start print server. Check PM2 installation.
    pause
    exit /b 1
)
pm2 save 2>nul

REM Check status
echo.
echo Print server status:
pm2 list 2>nul

REM Test health
echo.
echo Testing health endpoint...
curl -s http://localhost:4177/health 2>nul
if %errorlevel% neq 0 (
    echo NOTE: curl not available or server not responding.
    echo Check manually: http://localhost:4177/health
)

echo.
echo ========================================
echo   Print server started successfully!
echo   Health check: http://localhost:4177/health
echo ========================================

pause