@echo off
echo ============================================
echo WINDOWS NETWORK DIAGNOSTIC
echo ============================================
echo.

echo [1/6] Checking IP configuration...
echo Current IP settings:
ipconfig | findstr /R "IPv4.*Address"
ipconfig | findstr /R "Subnet.*Mask"  
ipconfig | findstr /R "Default.*Gateway"
ipconfig | findstr /R "DNS.*Servers"
echo.

echo [2/6] Testing network connectivity...
echo Pinging gateway/router...
ping -n 3 10.20.10.1 >nul 2>&1
if errorlevel 1 (
    echo ❌ Cannot reach gateway 10.20.10.1
    echo    Check network cable/connection
) else (
    echo ✅ Gateway reachable
)
echo.

echo [3/6] Testing internet connectivity...
ping -n 3 8.8.8.8 >nul 2>&1
if errorlevel 1 (
    echo ❌ Cannot reach internet (8.8.8.8)
    echo    Check network/DNS configuration
) else (
    echo ✅ Internet reachable
)
echo.

echo [4/6] Checking print server status...
pm2 list | findstr "print-server" >nul 2>&1
if errorlevel 1 (
    echo ❌ Print server process not running
    echo    Run: pm2 start ecosystem.config.js
) else (
    echo ✅ Print server process running
)
echo.

echo [5/6] Testing local print server...
curl -s http://localhost:4177/health >nul 2>&1
if errorlevel 1 (
    echo ❌ Local print server not responding
    echo    Check PM2 logs: pm2 logs print-server
) else (
    echo ✅ Local print server responding
)
echo.

echo [6/6] Checking firewall rules...
netsh advfirewall firewall show rule name="Print Server" >nul 2>&1
if errorlevel 1 (
    echo ❌ Firewall rule "Print Server" not found
    echo    Run as Administrator:
    echo    netsh advfirewall firewall add rule name="Print Server" dir=in action=allow protocol=TCP localport=4177
) else (
    echo ✅ Firewall rule "Print Server" exists
)
echo.

echo ============================================
echo EXPECTED CONFIGURATION
echo ============================================
echo IPv4 Address:    10.20.10.109
echo Subnet Mask:     255.255.255.0
echo Default Gateway: 10.20.10.1
echo DNS Servers:     8.8.8.8, 1.1.1.1
echo Print Server:    Running on port 4177
echo Firewall:        Port 4177 open
echo.
echo If anything shows ❌, fix it and run this script again.
echo.
pause
