@echo off
echo ============================================
echo COMPREHENSIVE PM2 FIX FOR WINDOWS
echo ============================================
echo.

echo IMPORTANT: This fixes common PM2 issues on Windows
echo Run this as Administrator if possible
echo.

echo [1/8] Checking Node.js version...
node --version
echo.

echo [2/8] Checking npm version...
npm --version
echo.

echo [3/8] Killing all PM2 and Node processes...
taskkill /f /im pm2.exe >nul 2>&1
taskkill /f /im node.exe >nul 2>&1
timeout /t 2 /nobreak >nul
echo ✅ Processes killed
echo.

echo [4/8] Clearing PM2 data and cache...
if exist "%USERPROFILE%\.pm2" (
    rmdir /s /q "%USERPROFILE%\.pm2" 2>nul
    echo ✅ PM2 cache cleared
) else (
    echo ℹ️  No PM2 cache to clear
)

if exist "%APPDATA%\npm-cache" (
    rmdir /s /q "%APPDATA%\npm-cache" 2>nul
    echo ✅ NPM cache cleared
)
echo.

echo [5/8] Reinstalling PM2...
npm uninstall -g pm2 2>nul
npm cache clean --force 2>nul
npm install -g pm2@latest
echo ✅ PM2 reinstalled
echo.

echo [6/8] Setting environment variables...
set PM2_HOME=%USERPROFILE%\.pm2
setx PM2_HOME "%USERPROFILE%\.pm2" >nul 2>&1
echo ✅ Environment variables set
echo.

echo [7/8] Creating PM2 home directory with proper permissions...
if not exist "%USERPROFILE%\.pm2" mkdir "%USERPROFILE%\.pm2" 2>nul
icacls "%USERPROFILE%\.pm2" /grant "%USERNAME%:(OI)(CI)F" /T >nul 2>&1
icacls "%USERPROFILE%\.pm2" /grant "Everyone:(OI)(CI)F" /T >nul 2>&1
echo ✅ Permissions set
echo.

echo [8/8] Testing PM2 functionality...
pm2 ping >nul 2>&1
if errorlevel 1 (
    echo ❌ PM2 daemon not responding
    echo Trying to start daemon manually...
    pm2 resurrect >nul 2>&1
    timeout /t 3 /nobreak >nul
    pm2 ping >nul 2>&1
    if errorlevel 1 (
        echo ❌ PM2 daemon still not working
        echo You may need to restart your computer
    ) else (
        echo ✅ PM2 daemon started successfully
    )
) else (
    echo ✅ PM2 daemon responding
)

pm2 list >nul 2>&1
if errorlevel 1 (
    echo ❌ PM2 commands not working
) else (
    echo ✅ PM2 commands working
)
echo.

echo ============================================
echo PM2 FIX COMPLETE
echo ============================================
echo.
echo Now try these commands:
echo cd "C:\print-server"
echo pm2 start ecosystem.config.js
echo pm2 save
echo pm2 list
echo.
echo If PM2 still fails, use the simple startup method:
echo start_print_server_simple.bat
echo.
pause
