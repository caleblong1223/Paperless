@echo off
echo ========================================
echo   Print Server Testing Utilities
echo ========================================

echo 1. Check PM2 status:
pm2 list 2>nul
if %errorlevel% neq 0 echo PM2 not running or not installed
echo.

echo 2. Health check:
curl -s http://localhost:4177/health 2>nul
if %errorlevel% neq 0 (
    echo curl not available or server not responding
    echo Try: start http://localhost:4177/health
)
echo.

echo 3. Test Primary printer (Packout):
curl -X POST http://localhost:4177/print -H "Content-Type: application/json" -d "{\"zpl\":\"[DOCUMENT_DATA]\",\"printer\":\"packout-printer\",\"copies\":1,\"jobId\":\"test-001\"}" 2>nul
if %errorlevel% neq 0 echo curl not available - test manually
echo.

echo 4. Test Fallback printer (Office):
curl -X POST http://localhost:4177/print -H "Content-Type: application/json" -d "{\"zpl\":\"[DOCUMENT_DATA]\",\"printer\":\"office-printer\",\"copies\":1,\"jobId\":\"doc-001\"}" 2>nul
if %errorlevel% neq 0 echo curl not available - test manually
echo.

echo 5. Test Label printer (Packout Label):
curl -X POST http://localhost:4177/print -H "Content-Type: application/json" -d "{\"zpl\":\"^XA^FO50,50^A0N,50,50^FDTest^FS^XZ\",\"printer\":\"packout-label-printer\",\"copies\":1,\"jobId\":\"label-001\"}" 2>nul
if %errorlevel% neq 0 echo curl not available - test manually
echo.

echo 5. View logs:
echo PM2 Logs: pm2 logs print-server
echo Server Logs: type logs\pm2-out.log
echo.

echo ========================================
echo   Testing complete!
echo ========================================

pause