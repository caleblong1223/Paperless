@echo off
echo ============================================
echo NODE.JS COMPATIBILITY CHECK
echo ============================================
echo.

echo Your Node.js version:
node --version
echo.

echo Your npm version:
npm --version
echo.

echo Testing basic Node.js functionality...
node -e "console.log('✅ Node.js working')" 2>nul
if errorlevel 1 (
    echo ❌ Node.js basic test failed
) else (
    echo ✅ Node.js basic functionality OK
)
echo.

echo Testing Express compatibility...
node -e "try { require('express'); console.log('✅ Express available'); } catch(e) { console.log('❌ Express not available'); }" 2>nul
echo.

echo Testing PM2 compatibility...
pm2 --version >nul 2>&1
if errorlevel 1 (
    echo ❌ PM2 not installed or not working
) else (
    for /f "tokens=*" %%i in ('pm2 --version') do echo ✅ PM2 version: %%i
)
echo.

echo ============================================
echo RECOMMENDATIONS
echo ============================================
echo.

node --version | findstr "v24" >nul
if not errorlevel 1 (
    echo ⚠️  WARNING: You're using Node.js v24.x which is very new
    echo    PM2 may have compatibility issues with this version
    echo.
    echo    Consider downgrading to Node.js v20 LTS:
    echo    1. Download from: https://nodejs.org/download/release/v20.18.0/
    echo    2. Install and restart Command Prompt
    echo    3. Run: npm install -g pm2@latest
    echo.
) else (
    node --version | findstr "v22" >nul
    if not errorlevel 1 (
        echo ✅ Node.js v22 is compatible
    ) else (
        node --version | findstr "v20" >nul
        if not errorlevel 1 (
            echo ✅ Node.js v20 is compatible
        ) else (
            echo ⚠️  Unknown Node.js version - compatibility uncertain
        )
    )
)
echo.
pause
