@echo off
echo ============================================
echo WIFI NETWORK CONFIGURATION FOR PRINT SERVER
@echo ============================================
echo.

echo IMPORTANT: This configures WiFi (not Ethernet) for static IP
echo Make sure WiFi is connected before running this
echo.

echo [1/4] Finding WiFi adapter name...
for /f "tokens=*" %%i in ('netsh interface show interface ^| findstr /i "wifi\|wireless"') do (
    echo Found WiFi adapter: %%i
    set WIFI_NAME=%%i
    goto :found_adapter
)

:found_adapter
if not defined WIFI_NAME (
    echo ❌ No WiFi adapter found
    echo Please connect to WiFi first
    pause
    exit /b 1
)

echo Using WiFi adapter: %WIFI_NAME%
echo.

echo [2/4] Setting static IP address...
netsh interface ip set address name="%WIFI_NAME%" static 10.20.10.109 255.255.255.0 10.20.10.1

if errorlevel 1 (
    echo ❌ Failed to set IP address
    echo Make sure you're running as Administrator
) else (
    echo ✅ IP address set to 10.20.10.109
)
echo.

echo [3/4] Setting DNS servers...
netsh interface ip set dns name="%WIFI_NAME%" static 8.8.8.8
netsh interface ip add dns name="%WIFI_NAME%" 1.1.1.1 index=2

if errorlevel 1 (
    echo ❌ Failed to set DNS
) else (
    echo ✅ DNS servers set (8.8.8.8, 1.1.1.1)
)
echo.

echo [4/4] Verifying configuration...
ipconfig | findstr /R "IPv4.*Address"
ipconfig | findstr /R "Subnet.*Mask"
ipconfig | findstr /R "Default.*Gateway"
echo.

echo ============================================
echo CONFIGURATION COMPLETE
echo ============================================
echo.
echo Expected settings:
echo - IPv4 Address: 10.20.10.109
echo - Subnet Mask: 255.255.255.0
echo - Default Gateway: 10.20.10.1
echo - DNS: 8.8.8.8, 1.1.1.1
echo.
echo If you see different values, run this script again as Administrator.
echo.
echo Test connectivity:
echo - ping 10.20.10.1 (gateway)
echo - ping 8.8.8.8 (internet)
echo - curl http://localhost:4177/health (print server)
echo.
pause
