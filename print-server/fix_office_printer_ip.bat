@echo off
echo ============================================
echo FIXING OFFICE PRINTER IP ADDRESS
echo ============================================
echo.

echo Current office printer configuration (should show 10.20.10.146):
findstr "office-printer" "C:\print-server\server.js"
echo.

echo Updating office printer IP from 192.168.1.74 to 10.20.10.146...
powershell -Command "(Get-Content 'C:\print-server\server.js') -replace '192\.168\.1\.74', '10.20.10.146' | Set-Content 'C:\print-server\server.js'"

echo.
echo Updated configuration:
findstr "office-printer" "C:\print-server\server.js"
echo.

echo Restarting print server with new configuration...
cd "C:\print-server"
pm2 restart print-server
timeout /t 3 /nobreak >nul

echo.
echo Testing updated configuration...
curl -X POST http://localhost:4177/print -H "Content-Type: application/json" -d "{\"zpl\":\"^XA^FO50,50^A0N,50,50^FDTEST UPDATED IP^FS^XZ\",\"printer\":\"office-printer\",\"copies\":1,\"jobId\":\"ip-test-001\"}"

echo.
echo ============================================
echo OFFICE PRINTER IP FIXED
echo ============================================
echo.
echo The office printer should now use the correct IP: 10.20.10.146
echo Test a print job to verify it works.
echo.
pause
