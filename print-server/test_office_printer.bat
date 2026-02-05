@echo off
echo ============================================
echo TESTING OFFICE PRINTER CONFIGURATION
echo ============================================
echo.

echo Printer Details:
echo - Name: HPI6FDA58 (HP OfficeJet Pro 8139e Series)
echo - IP: 10.20.10.146
echo - Port: 3911
echo - Connection: WSD
echo.

echo [1/3] Testing IP connectivity...
ping -n 3 10.20.10.146 >nul 2>&1
if errorlevel 1 (
    echo ❌ Cannot reach printer at 10.20.10.146
    echo    Check network connection and IP address
) else (
    echo ✅ Printer IP reachable
)
echo.

echo [2/3] Testing WSD port 3911...
timeout 3 >nul 2>&1 && (
    echo >/dev/tcp/10.20.10.146/3911 2>nul && (
        echo ✅ WSD port 3911 open
    ) || (
        echo ❌ WSD port 3911 closed/filtered
    )
) || (
    echo ❌ Timeout testing port 3911
)
echo.

echo [3/3] Testing print server office-printer endpoint...
curl -X POST http://localhost:4177/print ^
  -H "Content-Type: application/json" ^
  -d "{\"zpl\":\"^XA^FO50,50^A0N,50,50^FDTEST OFFICE PRINTER^FS^XZ\",\"printer\":\"office-printer\",\"copies\":1,\"jobId\":\"office-test-001\"}" ^
  --connect-timeout 10 ^
  --max-time 30
if errorlevel 1 (
    echo ❌ Print job failed
    echo    Check print server logs: pm2 logs print-server
) else (
    echo ✅ Print job sent successfully
)
echo.

echo ============================================
echo TEST COMPLETE
echo ============================================
echo.
echo Expected results:
echo - Printer IP should be reachable
echo - WSD port 3911 should be open  
echo - Print job should succeed and print a test page
echo.
echo If WSD port is closed, try using TCP connection instead.
echo.
pause
