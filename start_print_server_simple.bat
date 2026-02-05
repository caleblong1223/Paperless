@echo off
echo ============================================
echo STARTING PRINT SERVER (SIMPLE METHOD)
echo ============================================
echo.

echo This method starts the print server directly without PM2
echo Press Ctrl+C to stop the server
echo.

cd "C:\print-server"

echo Starting print server on port 4177...
echo.
echo ============================================
echo PRINT SERVER LOGS (Ctrl+C to stop)
echo ============================================
echo.

node server.js

echo.
echo Print server stopped.
pause
