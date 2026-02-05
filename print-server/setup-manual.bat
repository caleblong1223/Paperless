@echo off
echo ========================================
echo   MANUAL Print Server Setup
echo ========================================
echo.
echo This script provides step-by-step commands.
echo Copy and run each command manually.
echo.
echo Press any key to continue...
pause >nul

echo.
echo STEP 1: Check Node.js
echo Command: node --version
node --version
if %errorlevel% neq 0 (
    echo ERROR: Node.js not found!
    echo Download from: https://nodejs.org/
    pause
    exit /b 1
)
echo.

echo STEP 2: Check npm
echo Command: npm --version
npm --version
if %errorlevel% neq 0 (
    echo ERROR: npm not found!
    pause
    exit /b 1
)
echo.

echo STEP 3: Install dependencies
echo Command: npm install
echo Press Enter to run...
pause >nul
call npm install
if %errorlevel% neq 0 (
    echo ERROR: npm install failed!
    pause
    exit /b 1
)
echo.

echo STEP 4: Install PM2
echo Command: npm install -g pm2
echo Press Enter to run...
pause >nul
call npm install -g pm2
echo.

echo STEP 5: Create logs directory
echo Command: mkdir logs (if not exists)
if not exist logs mkdir logs
echo.

echo STEP 6: Start print server
echo Command: pm2 start ecosystem.config.js
echo Press Enter to run...
pause >nul
pm2 start ecosystem.config.js
pm2 save
echo.

echo STEP 7: Check status
echo Command: pm2 list
pm2 list
echo.

echo STEP 8: Test server
echo Command: curl http://localhost:4177/health (or open in browser)
echo Opening browser to test...
start http://localhost:4177/health
echo.

echo ========================================
echo   MANUAL SETUP COMPLETE!
echo ========================================
echo.
echo If everything worked, you should see:
echo - PM2 shows "print-server" as online
echo - Browser shows JSON with printers
echo.
echo Next steps:
echo 1. Run: pm2 startup (as Administrator)
echo 2. Configure backend with Windows IP
echo.
pause