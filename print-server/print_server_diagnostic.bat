@echo off
echo ============================================
echo PRINT SERVER DIAGNOSTIC TOOL
echo ============================================
echo.

echo [1/6] Checking Node.js installation...
node --version >nul 2>&1
if errorlevel 1 (
    echo ❌ Node.js is NOT installed
    echo    Download from: https://nodejs.org
) else (
    for /f "tokens=*" %%i in ('node --version') do echo ✅ Node.js installed: %%i
)
echo.

echo [2/6] Checking npm installation...
npm --version >nul 2>&1
if errorlevel 1 (
    echo ❌ npm is NOT installed
) else (
    for /f "tokens=*" %%i in ('npm --version') do echo ✅ npm installed: %%i
)
echo.

echo [3/6] Checking print server directory...
if exist "C:\print-server" (
    echo ✅ Print server directory exists: C:\print-server
    cd "C:\print-server"
) else (
    echo ❌ Print server directory NOT found: C:\print-server
    echo    Create directory and copy files from project
)
echo.

echo [4/6] Checking PM2 installation...
pm2 --version >nul 2>&1
if errorlevel 1 (
    echo ❌ PM2 is NOT installed
    echo    Run: npm install -g pm2
) else (
    for /f "tokens=*" %%i in ('pm2 --version') do echo ✅ PM2 installed: %%i
)
echo.

echo [5/6] Checking print server status...
pm2 list >nul 2>&1
if errorlevel 1 (
    echo ❌ PM2 is not running or no processes
) else (
    echo ✅ PM2 is running
    echo Current processes:
    pm2 list
)
echo.

echo [6/6] Checking Windows printers...
echo Available printers:
powershell "Get-Printer | Select-Object Name | Format-Table -AutoSize" 2>nul
if errorlevel 1 (
    echo ❌ Could not retrieve printer list
)
echo.

echo [7/6] Checking network configuration...
echo Windows IP addresses:
ipconfig | findstr /R "IPv4.*[0-9]"
echo.

echo ============================================
echo DIAGNOSTIC COMPLETE
echo ============================================
echo.
echo If everything shows ✅, your setup should work.
echo If anything shows ❌, follow the manual setup guide.
echo.
pause
