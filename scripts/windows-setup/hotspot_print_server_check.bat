@echo off
echo ============================================
echo HOTSPOT PRINT SERVER CHECK
echo ============================================
echo.

echo [1/5] Checking IP configuration...
ipconfig | findstr "IPv4"
echo.

echo [2/5] Testing hotspot connectivity...
ping -n 3 172.20.10.1 >nul 2>&1
if errorlevel 1 (
    echo ❌ Cannot reach hotspot gateway
) else (
    echo ✅ Connected to hotspot
)
echo.

echo [3/5] Checking print server process...
pm2 list 2>nul | findstr "print-server" >nul 2>&1
if errorlevel 1 (
    echo ❌ Print server not running - starting...
    pm2 start ecosystem.config.js 2>nul
    pm2 save 2>nul
    timeout /t 2 /nobreak >nul
    pm2 list | findstr "print-server" >nul 2>&1
    if errorlevel 1 (
        echo ❌ Failed to start print server
    ) else (
        echo ✅ Print server started
    )
) else (
    echo ✅ Print server running
)
echo.

echo [4/5] Testing local print server...
curl -s http://localhost:4177/health >nul 2>&1
if errorlevel 1 (
    echo ❌ Local print server not responding
    pm2 logs print-server --lines 5
) else (
    echo ✅ Local print server responding
)
echo.

echo [5/5] Checking firewall rule...
netsh advfirewall firewall show rule name="Print Server" >nul 2>&1
if errorlevel 1 (
    echo ❌ Firewall rule missing - adding...
    netsh advfirewall firewall add rule name="Print Server" dir=in action=allow protocol=TCP localport=4177 >nul 2>&1
    if errorlevel 1 (
        echo ❌ Failed to add firewall rule
    ) else (
        echo ✅ Firewall rule added
    )
) else (
    echo ✅ Firewall rule exists
)
echo.

echo ============================================
echo STATUS SUMMARY
echo ============================================
echo.
echo - IP Address: Should be accessible on hotspot
echo - Print Server: Should be running locally
echo - Firewall: Should allow port 4177
echo.
echo If local test works but remote doesn't:
echo - Firewall might still be blocking
echo - Try disabling firewall temporarily for testing
echo.
pause
