@echo off
echo ===========================================
echo    Windows Printer Names Checker
echo ===========================================
echo.
echo This script will show you the exact printer names
echo installed on your Windows system.
echo.
echo Copy these exact names to the connectionString
echo field in server.js
echo.
echo ===========================================
echo.

echo Installed Printers:
echo -------------------
powershell "Get-Printer | Select-Object Name | Format-Table -AutoSize"

echo.
echo ===========================================
echo.
echo Instructions:
echo 1. Copy the printer names above (exactly as shown)
echo 2. Edit server.js and update the connectionString fields
echo 3. Make sure name and connectionString match for each printer
echo.
echo Example:
echo   name: 'ZDesigner ZT411-300dpi ZPL',
echo   connectionString: 'ZDesigner ZT411-300dpi ZPL',
echo.
pause