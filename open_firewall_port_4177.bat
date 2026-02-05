@echo off
echo Opening Windows Firewall for Print Server Port 4177...
echo.

echo IMPORTANT: This must be run as Administrator!
echo Right-click this file and select "Run as administrator"
echo.

echo Checking current firewall rules...
netsh advfirewall firewall show rule name="Print Server" >nul 2>&1
if errorlevel 1 (
    echo No existing "Print Server" rule found.
    echo Creating new firewall rule...
    netsh advfirewall firewall add rule name="Print Server" dir=in action=allow protocol=TCP localport=4177
    if errorlevel 1 (
        echo ❌ FAILED to create firewall rule
        echo Make sure you're running as Administrator!
    ) else (
        echo ✅ Firewall rule created successfully
    )
) else (
    echo ✅ Firewall rule "Print Server" already exists
)

echo.
echo Verifying firewall rule...
netsh advfirewall firewall show rule name="Print Server"

echo.
echo Firewall configuration complete!
echo The print server should now be accessible from the network.
echo.

echo Test commands:
echo - Local test: curl http://localhost:4177/health
echo - Network test (from other computers): curl http://10.20.10.109:4177/health
echo.
pause
