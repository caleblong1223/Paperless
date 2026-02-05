@echo off
echo ========================================
echo   Print Server Windows Setup
echo ========================================

REM Check Node.js
node --version >nul 2>&1
if %errorlevel% neq 0 (
    echo ERROR: Node.js not installed!
    echo Download from: https://nodejs.org/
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

REM Install PM2 globally
echo Installing PM2...
call npm install -g pm2

REM Create logs directory
if not exist logs mkdir logs

REM Start print server
echo Starting print server...
pm2 start ecosystem.config.js
pm2 save

REM Setup firewall (requires admin)
echo Setting up firewall rule...
netsh advfirewall firewall add rule name="Print Server" dir=in action=allow protocol=TCP localport=4177 2>nul
if %errorlevel% neq 0 (
    echo WARNING: Firewall setup failed. Run as Administrator for firewall rules.
)

REM Setup auto-startup
echo Setting up auto-startup with Task Scheduler...
schtasks /create /tn "Print Server Startup" /tr "%~dp0start-print-server.bat" /sc onlogon /rl highest /f 2>nul
if %errorlevel% neq 0 (
    echo WARNING: Auto-startup setup failed. Run as Administrator.
)

REM Test
echo.
echo Testing print server...
curl -s http://localhost:4177/health 2>nul
if %errorlevel% neq 0 (
    echo WARNING: curl not available. Test manually: http://localhost:4177/health
)

echo.
echo ========================================
echo   Setup complete! Print server is running and will auto-start on login.
echo   Health: http://localhost:4177/health
echo   Auto-startup: Configured for user login
echo ========================================

pause