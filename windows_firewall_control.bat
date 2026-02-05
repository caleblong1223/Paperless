@echo off
echo ============================================
echo WINDOWS FIREWALL CONTROL
@echo ============================================
echo.

echo Choose an option:
echo 1. Disable firewall (for testing)
echo 2. Enable firewall  
echo 3. Check firewall status
echo.

set /p choice="Enter choice (1-3): "

if "%choice%"=="1" goto disable
if "%choice%"=="2" goto enable  
if "%choice%"=="3" goto status
goto end

:disable
echo.
echo Disabling Windows Firewall...
netsh advfirewall set allprofiles state off
echo ✅ Firewall disabled for testing
echo ⚠️  REMEMBER TO RE-ENABLE AFTER TESTING!
echo.
echo Test your print server now, then run this script again and choose option 2
goto end

:enable
echo.
echo Re-enabling Windows Firewall...
netsh advfirewall set allprofiles state on
echo ✅ Firewall re-enabled
echo.
echo Your computer is now secure again.
goto end

:status
echo.
echo Checking firewall status...
netsh advfirewall show allprofiles state
echo.
echo If it shows "ON" for all profiles, firewall is enabled.
echo If it shows "OFF" for all profiles, firewall is disabled.
goto end

:end
echo.
pause
