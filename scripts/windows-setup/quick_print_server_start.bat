@echo off
echo Starting Print Server on Port 4177...
echo.

cd "C:\print-server"

echo [1/4] Installing dependencies (if needed)...
if not exist "node_modules" (
    npm install
) else (
    echo Dependencies already installed
)

echo.
echo [2/4] Starting print server with PM2...
pm2 stop print-server 2>nul
pm2 delete print-server 2>nul
pm2 start ecosystem.config.js
pm2 save

echo.
echo [3/4] Checking if port 4177 is open...
timeout /t 2 /nobreak >nul
netstat -ano | findstr :4177 >nul
if errorlevel 1 (
    echo ❌ Port 4177 is not listening - check PM2 logs
    pm2 logs print-server --lines 10
) else (
    echo ✅ Port 4177 is listening
)

echo.
echo [4/4] Testing local endpoint...
curl -s http://localhost:4177/health
if errorlevel 1 (
    echo ❌ Health endpoint not responding
) else (
    echo ✅ Health endpoint responding
)

echo.
echo Print server startup complete!
echo Check status with: pm2 list
echo View logs with: pm2 logs print-server
pause
