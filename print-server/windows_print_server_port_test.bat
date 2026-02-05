@echo off
echo ============================================
echo PRINT SERVER PORT 4177 TEST
echo ============================================
echo.

echo [1/4] Checking if print server is running...
pm2 list | findstr "print-server" >nul
if errorlevel 1 (
    echo ❌ Print server process not found
    echo    Run: pm2 start ecosystem.config.js
) else (
    echo ✅ Print server process is running
    pm2 list | findstr "print-server"
)
echo.

echo [2/4] Checking if port 4177 is listening locally...
netstat -ano | findstr :4177 >nul
if errorlevel 1 (
    echo ❌ Port 4177 is not listening
    echo    Print server may not be started properly
) else (
    echo ✅ Port 4177 is listening locally
    netstat -ano | findstr :4177
)
echo.

echo [3/4] Testing local health endpoint...
curl -s http://localhost:4177/health >nul 2>&1
if errorlevel 1 (
    echo ❌ Local health endpoint not responding
    echo    Print server may not be working correctly
) else (
    echo ✅ Local health endpoint responding
    curl -s http://localhost:4177/health
)
echo.

echo [4/4] Checking Windows Firewall for port 4177...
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
echo PORT TEST COMPLETE
echo ============================================
echo.
echo If all checks show ✅, the print server should be accessible.
echo If any show ❌, follow the steps above to fix them.
echo.
pause
