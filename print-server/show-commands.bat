@echo off
echo ========================================
echo   PRINT SERVER MANUAL COMMANDS
echo ========================================
echo.
echo Copy and paste these commands ONE BY ONE
echo into Command Prompt (as Administrator):
echo.
echo 1. cd "C:\print server\print-server"
echo 2. node --version
echo 3. npm --version
echo 4. npm install
echo 5. npm install -g pm2
echo 6. mkdir logs
echo 7. pm2 start ecosystem.config.js
echo 8. pm2 save
echo 9. pm2 list
echo 10. netsh advfirewall firewall add rule name="Print Server" dir=in action=allow protocol=TCP localport=4177
echo 11. schtasks /create /tn "Print Server Startup" /tr "C:\print server\print-server\start-print-server.bat" /sc onlogon /rl highest /f
echo 12. start http://localhost:4177/health
echo.
echo ========================================
echo   Press any key to open MANUAL_SETUP.txt
echo ========================================
pause >nul
notepad MANUAL_SETUP.txt