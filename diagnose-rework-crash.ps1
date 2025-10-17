# Comprehensive Rework Dashboard Crash Diagnosis
Write-Host "================================" -ForegroundColor Cyan
Write-Host "Rework Dashboard Crash Diagnosis" -ForegroundColor Cyan
Write-Host "================================" -ForegroundColor Cyan
Write-Host ""

# Check 1: Backend Server Status
Write-Host "[1/5] Checking backend server..." -ForegroundColor Yellow
try {
    $health = Invoke-WebRequest -Uri "http://localhost:3000/health" -UseBasicParsing -TimeoutSec 3
    Write-Host "  ✓ Backend is running (Status: $($health.StatusCode))" -ForegroundColor Green
} catch {
    Write-Host "  ✗ Backend is NOT running!" -ForegroundColor Red
    Write-Host "  ✗ Start it with: cd backend; npm start" -ForegroundColor Yellow
    exit 1
}

Write-Host ""

# Check 2: Database Connection
Write-Host "[2/5] Checking database connection..." -ForegroundColor Yellow

# Add PostgreSQL to PATH
$postgresPath = "C:\Program Files\PostgreSQL\17\bin"
if (Test-Path $postgresPath) {
    if ($env:Path -notlike "*$postgresPath*") {
        $env:Path += ";$postgresPath"
    }
}

$DB_HOST = "localhost"
$DB_PORT = "5432"
$DB_NAME = "solar_panel_tracking_dev"
$DB_USER = "postgres"

Write-Host "Enter PostgreSQL password: " -ForegroundColor Cyan -NoNewline
$securePassword = Read-Host -AsSecureString
$password = [System.Runtime.InteropServices.Marshal]::PtrToStringAuto([System.Runtime.InteropServices.Marshal]::SecureStringToBSTR($securePassword))
$env:PGPASSWORD = $password

try {
    $dbTest = psql -h $DB_HOST -p $DB_PORT -U $DB_USER -d $DB_NAME -c "SELECT 1;" -t 2>&1
    if ($LASTEXITCODE -eq 0) {
        Write-Host "  ✓ Database connection successful" -ForegroundColor Green
    } else {
        throw "Connection failed"
    }
} catch {
    Write-Host "  ✗ Database connection failed!" -ForegroundColor Red
    Write-Host "  ✗ Error: $($_.Exception.Message)" -ForegroundColor Red
    $env:PGPASSWORD = $null
    exit 1
}

Write-Host ""

# Check 3: Rework Tables
Write-Host "[3/5] Checking rework system tables..." -ForegroundColor Yellow

$tableQuery = @"
SELECT table_name 
FROM information_schema.tables 
WHERE table_schema = 'public' 
AND table_name IN ('rework_queue', 'failure_reasons', 'panel_process_cycles', 'rework_actions')
ORDER BY table_name;
"@

$tables = psql -h $DB_HOST -p $DB_PORT -U $DB_USER -d $DB_NAME -t -c $tableQuery 2>&1

$tableCount = ($tables | Where-Object { $_.Trim() -ne '' } | Measure-Object).Count

if ($tableCount -eq 4) {
    Write-Host "  ✓ All 4 rework tables found:" -ForegroundColor Green
    $tables | ForEach-Object { Write-Host "    - $($_.Trim())" -ForegroundColor Gray }
} else {
    Write-Host "  ✗ Missing rework tables! Found: $tableCount/4" -ForegroundColor Red
    Write-Host "  ✗ ACTION REQUIRED: Run migration 019" -ForegroundColor Yellow
    Write-Host "  ✗ Command: .\run-rework-migration-fixed.ps1" -ForegroundColor Cyan
    $env:PGPASSWORD = $null
    exit 1
}

Write-Host ""

# Check 4: Failure Reasons Data
Write-Host "[4/5] Checking failure_reasons data..." -ForegroundColor Yellow

$failureCountQuery = "SELECT COUNT(*) FROM failure_reasons;"
$failureCount = psql -h $DB_HOST -p $DB_PORT -U $DB_USER -d $DB_NAME -t -c $failureCountQuery 2>&1

$failureCount = $failureCount.Trim()

if ([int]$failureCount -gt 0) {
    Write-Host "  ✓ Failure reasons populated: $failureCount codes" -ForegroundColor Green
} else {
    Write-Host "  ✗ No failure reasons found!" -ForegroundColor Red
    Write-Host "  ✗ The migration may not have inserted the seed data" -ForegroundColor Yellow
    Write-Host "  ✗ Re-run: .\run-rework-migration-fixed.ps1" -ForegroundColor Cyan
    $env:PGPASSWORD = $null
    exit 1
}

$env:PGPASSWORD = $null

Write-Host ""

# Check 5: Test Rework Endpoint with Auth
Write-Host "[5/5] Testing rework endpoint..." -ForegroundColor Yellow

# Try to make an authenticated request
Write-Host "  Attempting endpoint test (this will likely fail with 401 - that's OK)" -ForegroundColor Gray

try {
    $response = Invoke-WebRequest -Uri "http://localhost:3000/api/v1/rework/failure-codes" -UseBasicParsing -TimeoutSec 3
    Write-Host "  ✓ Endpoint responded: $($response.StatusCode)" -ForegroundColor Green
} catch {
    $statusCode = $_.Exception.Response.StatusCode.value__
    
    if ($statusCode -eq 401) {
        Write-Host "  ✓ Endpoint accessible (401 = auth required, which is correct)" -ForegroundColor Green
    } elseif ($statusCode -eq 500) {
        Write-Host "  ✗ 500 Internal Server Error detected!" -ForegroundColor Red
        Write-Host ""
        Write-Host "  ERROR DETAILS:" -ForegroundColor Yellow
        Write-Host "  The backend is crashing when processing rework requests." -ForegroundColor White
        Write-Host ""
        Write-Host "  NEXT STEPS:" -ForegroundColor Yellow
        Write-Host "  1. Check your backend terminal for the actual error message" -ForegroundColor White
        Write-Host "  2. Look for errors like:" -ForegroundColor White
        Write-Host "     - 'relation does not exist'" -ForegroundColor Gray
        Write-Host "     - 'column does not exist'" -ForegroundColor Gray
        Write-Host "     - 'Failed to get rework queue'" -ForegroundColor Gray
        Write-Host "  3. Share that error message for a specific fix" -ForegroundColor White
        Write-Host ""
        exit 1
    } else {
        Write-Host "  ? Unexpected status code: $statusCode" -ForegroundColor Yellow
    }
}

Write-Host ""
Write-Host "================================" -ForegroundColor Cyan
Write-Host "Diagnosis Summary" -ForegroundColor Cyan
Write-Host "================================" -ForegroundColor Cyan
Write-Host ""
Write-Host "✓ Backend server: RUNNING" -ForegroundColor Green
Write-Host "✓ Database connection: OK" -ForegroundColor Green
Write-Host "✓ Rework tables: PRESENT (4/4)" -ForegroundColor Green
Write-Host "✓ Failure reasons: POPULATED ($failureCount codes)" -ForegroundColor Green
Write-Host ""
Write-Host "If you're still seeing 500 errors in the browser:" -ForegroundColor Yellow
Write-Host ""
Write-Host "1. Check the backend terminal for error messages" -ForegroundColor White
Write-Host "2. The error is likely in a specific query or service method" -ForegroundColor White
Write-Host "3. Look for errors when you access /admin/rework in browser" -ForegroundColor White
Write-Host "4. Share the backend error logs for targeted fix" -ForegroundColor White
Write-Host ""
Write-Host "Press any key to exit..."
$null = $Host.UI.RawUI.ReadKey("NoEcho,IncludeKeyDown")
