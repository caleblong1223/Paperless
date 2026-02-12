@echo off
echo ============================================
echo FIXING PRINT SERVER ISSUES
echo ============================================
echo.

echo [1/4] Checking current directory and PM2 status...
cd "C:\print-server"
pm2 list
echo.

echo [2/4] Restarting print server to clear any issues...
pm2 stop print-server 2>nul
pm2 delete print-server 2>nul
pm2 start ecosystem.config.js
pm2 save
timeout /t 3 /nobreak >nul
pm2 list
echo.

echo [3/4] Testing local print server...
curl -s http://localhost:4177/health
if errorlevel 1 (
    echo ❌ Local print server not responding
    pm2 logs print-server --lines 10
) else (
    echo ✅ Local print server responding
)
echo.

echo [4/4] Checking printer configurations...
echo Current printer configuration in server.js:
findstr "name:" server.js
echo.
echo If you see old IP addresses, update server.js
echo.

echo ============================================
echo ISSUE ANALYSIS
echo ============================================
echo.
echo From the logs I saw:
echo - Print server recognizes all 3 printers ✅
echo - Office printer still using old IP (192.168.1.74) ❌
echo - Should be using 10.20.10.146 for office printer
echo.
echo FIX: Update office printer IP in server.js if needed
echo.
pause
