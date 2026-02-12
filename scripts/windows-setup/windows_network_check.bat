@echo off
echo ============================================
echo WINDOWS NETWORK CONNECTIVITY CHECK
echo ============================================
echo.

echo [1/6] Checking IP Configuration...
ipconfig | findstr /R "IPv4.*Address"
ipconfig | findstr /R "Subnet.*Mask"
ipconfig | findstr /R "Default.*Gateway"
ipconfig | findstr /R "DNS.*Servers"
echo.

echo [2/6] Testing Network Connectivity...
echo Pinging gateway/router...
ping -n 3 10.20.10.1 >nul 2>&1
if errorlevel 1 (
    echo ❌ Cannot reach gateway 10.20.10.1
    echo    Check network cable/Ethernet connection
) else (
    echo ✅ Gateway reachable
)
echo.

echo [3/6] Testing Internet Connectivity...
ping -n 3 8.8.8.8 >nul 2>&1
if errorlevel 1 (
    echo ❌ Cannot reach internet (8.8.8.8)
    echo    Check DNS or network configuration
) else (
    echo ✅ Internet reachable
)
echo.

echo [4/6] Checking Print Server Status...
pm2 list | findstr "print-server" >nul 2>&1
if errorlevel 1 (
    echo ❌ Print server process not running
    echo    Start with: pm2 start ecosystem.config.js
) else (
    echo ✅ Print server process running
)
echo.

echo [5/6] Testing Local Print Server...
curl -s http://localhost:4177/health >nul 2>&1
if errorlevel 1 (
    echo ❌ Local print server not responding
    echo    Check PM2 logs: pm2 logs print-server
) else (
    echo ✅ Local print server responding
    curl -s http://localhost:4177/health
)
echo.

echo [6/6] Checking Firewall Status...
netsh advfirewall firewall show rule name="Print Server" >nul 2>&1
if errorlevel 1 (
    echo ❌ Firewall rule "Print Server" not found
    echo    Add with: netsh advfirewall firewall add rule name="Print Server" dir=in action=allow protocol=TCP localport=4177
) else (
    echo ✅ Firewall rule "Print Server" exists
)
echo.

echo ============================================
echo TROUBLESHOOTING STEPS
echo ============================================
echo.
echo If you're seeing ❌ issues:
echo.
echo 1. IP ADDRESS ISSUE:
echo    - Expected: 10.20.10.109
echo    - If wrong: netsh interface ip set address name="Ethernet" static 10.20.10.109 255.255.255.0 10.20.10.1
echo.
echo 2. NETWORK CONNECTION ISSUE:
echo    - Check Ethernet cable is plugged in
echo    - Try different Ethernet port
echo    - Restart network adapter
echo.
echo 3. PRINT SERVER ISSUE:
echo    - Make sure PM2 is running the print server
echo    - Check: pm2 logs print-server
echo.
echo 4. FIREWALL ISSUE:
echo    - Run Command Prompt as Administrator
echo    - Add firewall rule as shown above
echo.
echo After fixing issues, run this script again!
echo.
pause
