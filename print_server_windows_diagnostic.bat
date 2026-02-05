@echo off
echo ============================================
echo WINDOWS PRINT SERVER DIAGNOSTIC
echo ============================================
echo.

echo [1/8] Checking Windows version...
ver
echo.

echo [2/8] Checking IP configuration...
ipconfig | findstr /R "IPv4.*[0-9]"
ipconfig | findstr /R "Subnet.*Mask"
ipconfig | findstr /R "Default.*Gateway"
echo.

echo [3/8] Testing network connectivity...
echo Pinging router/gateway...
ping -n 3 10.20.10.1 >nul 2>&1 && echo ✅ Router reachable || echo ❌ Router unreachable
echo.

echo [4/8] Checking installed printers...
echo Installed printers:
powershell "Get-Printer | Select-Object Name, DriverName | Format-Table -AutoSize" 2>nul
if errorlevel 1 echo ❌ Could not retrieve printer list
echo.

echo [5/8] Checking Node.js...
node --version >nul 2>&1 && (for /f "tokens=*" %%i in ('node --version') do echo ✅ Node.js: %%i) || echo ❌ Node.js not installed
echo.

echo [6/8] Checking print server directory...
if exist "C:\print-server" (
    echo ✅ Print server directory exists
    cd "C:\print-server"
    if exist "server.js" (echo ✅ server.js found) else echo ❌ server.js missing
    if exist "package.json" (echo ✅ package.json found) else echo ❌ package.json missing
) else (
    echo ❌ Print server directory missing: C:\print-server
)
echo.

echo [7/8] Checking PM2...
pm2 --version >nul 2>&1 && (for /f "tokens=*" %%i in ('pm2 --version') do echo ✅ PM2: %%i) || echo ❌ PM2 not installed
pm2 list 2>nul | findstr "print-server" >nul && echo ✅ Print server process running || echo ❌ Print server process not running
echo.

echo [8/8] Testing local print server...
curl http://localhost:4177/health >nul 2>&1 && echo ✅ Local print server responding || echo ❌ Local print server not responding
echo.

echo ============================================
echo DIAGNOSTIC COMPLETE
echo ============================================
echo.
echo KEY ISSUES TO CHECK:
echo - IP address should be: 10.20.10.109
echo - Subnet mask should be: 255.255.255.0  
echo - Default gateway should be: 10.20.10.1
echo - Node.js should be installed
echo - Print server files should be in C:\print-server
echo - PM2 should be installed and running print-server
echo - Windows Firewall should allow port 4177
echo.
pause
