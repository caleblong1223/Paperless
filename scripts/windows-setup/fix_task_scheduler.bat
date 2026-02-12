@echo off
echo ============================================
echo FIXING WINDOWS TASK SCHEDULER AUTO-STARTUP
echo ============================================
echo.

echo IMPORTANT: Run this as Administrator
echo.

echo [1/3] Deleting any existing incorrect tasks...
schtasks /delete /tn "Print Server AutoStart" /f 2>nul
echo.

echo [2/3] Creating correct task scheduler entry...
schtasks /create /tn "Print Server AutoStart" /tr "cmd.exe /c \"cd /d C:\\print-server && pm2 resurrect\"" /sc onlogon /rl highest /f

if errorlevel 1 (
    echo ❌ Failed to create task
    echo Try running this command manually:
    echo schtasks /create /tn "Print Server AutoStart" /tr "cmd.exe /c \"cd /d C:\\print-server && pm2 resurrect\"" /sc onlogon /rl highest /f
) else (
    echo ✅ Task created successfully
)
echo.

echo [3/3] Verifying task creation...
schtasks /query /tn "Print Server AutoStart"
echo.

echo ============================================
echo TASK SCHEDULER SETUP COMPLETE
echo ============================================
echo.
echo The print server will now start automatically when you log in to Windows.
echo.
echo To test: Restart Windows and check if print server starts automatically.
echo.
pause
