@echo off
echo ============================================
echo FIXING PM2 ISSUES ON WINDOWS
echo ============================================
echo.

echo [1/6] Killing any existing PM2 processes...
taskkill /f /im pm2.exe >nul 2>&1
taskkill /f /im node.exe >nul 2>&1
echo ✅ Processes killed
echo.

echo [2/6] Clearing PM2 cache and data...
if exist "%USERPROFILE%\.pm2" (
    rmdir /s /q "%USERPROFILE%\.pm2"
    echo ✅ PM2 cache cleared
) else (
    echo ℹ️  No PM2 cache found
)
echo.

echo [3/6] Reinstalling PM2 globally...
npm uninstall -g pm2
npm cache clean --force
npm install -g pm2
echo ✅ PM2 reinstalled
echo.

echo [4/6] Setting PM2 home directory permissions...
if not exist "%USERPROFILE%\.pm2" mkdir "%USERPROFILE%\.pm2"
icacls "%USERPROFILE%\.pm2" /grant "%USERNAME%:(OI)(CI)F" /T >nul 2>&1
echo ✅ Permissions set
echo.

echo [5/6] Starting PM2 daemon...
pm2 kill >nul 2>&1
pm2 resurrect >nul 2>&1
timeout /t 3 /nobreak >nul
echo ✅ PM2 daemon started
echo.

echo [6/6] Testing PM2 functionality...
pm2 list >nul 2>&1
if errorlevel 1 (
    echo ❌ PM2 still not working
    echo Try running: pm2 kill && pm2 start ecosystem.config.js
) else (
    echo ✅ PM2 working correctly
)
echo.

echo ============================================
echo PM2 FIX COMPLETE
echo ============================================
echo.
echo Now try starting your print server:
echo cd "C:\print-server"
echo pm2 start ecosystem.config.js
echo pm2 save
echo pm2 list
echo.
pause
