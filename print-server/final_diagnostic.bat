@echo off
echo ============================================
echo FINAL PRINT SERVER DIAGNOSTIC
echo ============================================
echo.

echo [1/6] Checking IP Configuration...
ipconfig | findstr /R "IPv4.*Address"
ipconfig | findstr /R "Subnet.*Mask"  
ipconfig | findstr /R "Default.*Gateway"
ipconfig | findstr /R "DNS.*Servers"
echo.

echo [2/6] Testing Network Connectivity...
ping -n 3 10.20.10.1 >nul 2>&1
if errorlevel 1 (
    echo ❌ Cannot reach gateway 10.20.10.1
    echo    Check WiFi connection and IP settings
) else (
    echo ✅ Gateway reachable
)
echo.

echo [3/6] Testing Internet Connectivity...
ping -n 3 8.8.8.8 >nul 2>&1
if errorlevel 1 (
    echo ❌ Cannot reach internet
    echo    Check DNS and network settings
) else (
    echo ✅ Internet reachable
)
echo.

echo [4/6] Checking Print Server Status...
pm2 list 2>nul | findstr "print-server" >nul 2>&1
if errorlevel 1 (
    echo ❌ Print server process not running
    echo Starting print server...
    pm2 start ecosystem.config.js 2>nul
    pm2 save 2>nul
    timeout /t 2 /nobreak >nul
) else (
    echo ✅ Print server process running
)
echo.

echo [5/6] Testing Local Print Server...
curl -s http://localhost:4177/health >nul 2>&1
if errorlevel 1 (
    echo ❌ Local print server not responding
    echo Check PM2 logs: pm2 logs print-server
) else (
    echo ✅ Local print server responding
    curl -s http://localhost:4177/health
)
echo.

echo [6/6] Checking Firewall...
netsh advfirewall firewall show rule name="Print Server" >nul 2>&1
if errorlevel 1 (
    echo ❌ Firewall rule not found
    echo Adding firewall rule...
    netsh advfirewall firewall add rule name="Print Server" dir=in action=allow protocol=TCP localport=4177 >nul 2>&1
    if errorlevel 1 (
        echo ❌ Failed to add firewall rule - run as Administrator
    ) else (
        echo ✅ Firewall rule added
    )
) else (
    echo ✅ Firewall rule exists
)
echo.

echo ============================================
echo DIAGNOSTIC COMPLETE
echo ============================================
echo.
echo COPY THIS OUTPUT and send it to the developer.
echo.
echo The most important checks are:
echo - IPv4 Address should be: 10.20.10.109
echo - Gateway should be reachable
echo - Print server should be running
echo - Local curl should work
echo.
pause
