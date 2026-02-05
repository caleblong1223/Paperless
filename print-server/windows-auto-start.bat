@echo off
echo ========================================
echo   Windows Auto-Startup Setup
echo ========================================

REM This script sets up automatic startup using Windows Task Scheduler
REM Run this as Administrator to enable auto-startup on boot

echo Setting up Task Scheduler for Print Server auto-startup...

# Create the task
schtasks /create /tn "Print Server Startup" /tr "%~dp0start-print-server.bat" /sc onlogon /rl highest /f

if %errorlevel% equ 0 (
    echo.
    echo ✅ Task Scheduler setup complete!
    echo The print server will now start automatically when you log in.
    echo.
    echo To test: Log out and log back in, or run:
    echo schtasks /run /tn "Print Server Startup"
) else (
    echo.
    echo ❌ Failed to create Task Scheduler task.
    echo Make sure you're running as Administrator.
)

echo.
echo Alternative: Add start-print-server.bat to Startup folder
echo Location: %APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup\

pause