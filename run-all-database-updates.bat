@echo off
REM Comprehensive Database Update Script - Batch Version
REM Solar Panel Production Tracking System

echo 🚀 Starting Comprehensive Database Update...
echo.

REM Set default values
set DB_NAME=solar_panel_tracking_dev
set DB_USER=postgres
set DB_PASS=admin123
set DB_HOST=localhost
set DB_PORT=5432

REM Check if parameters are provided
if "%1" neq "" set DB_NAME=%1
if "%2" neq "" set DB_USER=%2
if "%3" neq "" set DB_PASS=%3

echo Database: %DB_NAME%
echo Host: %DB_HOST%:%DB_PORT%
echo User: %DB_USER%
echo.

REM Run the PowerShell script
powershell.exe -ExecutionPolicy Bypass -File "run-all-database-updates-enhanced.ps1" -DatabaseName "%DB_NAME%" -Username "%DB_USER%" -Password "%DB_PASS%" -Host "%DB_HOST%" -Port %DB_PORT%

echo.
echo ✨ Database update completed!
pause
