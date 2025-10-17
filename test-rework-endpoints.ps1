# Test Rework Endpoints
# Quick diagnostic script to test rework API endpoints

Write-Host "================================" -ForegroundColor Cyan
Write-Host "Rework Endpoints Diagnostic" -ForegroundColor Cyan
Write-Host "================================" -ForegroundColor Cyan
Write-Host ""

# Configuration
$BaseUrl = "http://localhost:3000/api/v1"
$Token = ""

# Prompt for token
Write-Host "Please provide your authentication token:" -ForegroundColor Yellow
Write-Host "(You can get this from browser DevTools > Application > Local Storage > auth_tokens > accessToken)" -ForegroundColor Gray
$Token = Read-Host "Access Token"

if ([string]::IsNullOrWhiteSpace($Token)) {
    Write-Host "ERROR: Token is required!" -ForegroundColor Red
    exit 1
}

$Headers = @{
    "Authorization" = "Bearer $Token"
    "Content-Type" = "application/json"
}

Write-Host ""
Write-Host "Testing endpoints..." -ForegroundColor Cyan
Write-Host ""

# Test 1: GET /rework/stats
Write-Host "[1/4] Testing GET /rework/stats..." -ForegroundColor Yellow
try {
    $response = Invoke-WebRequest -Uri "$BaseUrl/rework/stats" -Headers $Headers -Method GET -UseBasicParsing
    Write-Host "  ✓ Status: $($response.StatusCode)" -ForegroundColor Green
    Write-Host "  ✓ Response: $($response.Content.Substring(0, [Math]::Min(100, $response.Content.Length)))..." -ForegroundColor Gray
} catch {
    Write-Host "  ✗ Error: $($_.Exception.Response.StatusCode)" -ForegroundColor Red
    Write-Host "  ✗ Message: $($_.Exception.Message)" -ForegroundColor Red
}

Write-Host ""

# Test 2: GET /rework/queue
Write-Host "[2/4] Testing GET /rework/queue..." -ForegroundColor Yellow
try {
    $response = Invoke-WebRequest -Uri "$BaseUrl/rework/queue?limit=10" -Headers $Headers -Method GET -UseBasicParsing
    Write-Host "  ✓ Status: $($response.StatusCode)" -ForegroundColor Green
    $data = $response.Content | ConvertFrom-Json
    Write-Host "  ✓ Queue items: $($data.data.Count)" -ForegroundColor Gray
} catch {
    Write-Host "  ✗ Error: $($_.Exception.Response.StatusCode)" -ForegroundColor Red
    Write-Host "  ✗ Message: $($_.Exception.Message)" -ForegroundColor Red
}

Write-Host ""

# Test 3: GET /rework/failure-codes
Write-Host "[3/4] Testing GET /rework/failure-codes..." -ForegroundColor Yellow
try {
    $response = Invoke-WebRequest -Uri "$BaseUrl/rework/failure-codes" -Headers $Headers -Method GET -UseBasicParsing
    Write-Host "  ✓ Status: $($response.StatusCode)" -ForegroundColor Green
    $data = $response.Content | ConvertFrom-Json
    Write-Host "  ✓ Failure codes: $($data.data.Count)" -ForegroundColor Gray
} catch {
    Write-Host "  ✗ Error: $($_.Exception.Response.StatusCode)" -ForegroundColor Red
    Write-Host "  ✗ Message: $($_.Exception.Message)" -ForegroundColor Red
}

Write-Host ""

# Test 4: Check database tables
Write-Host "[4/4] Checking database tables..." -ForegroundColor Yellow

# Add PostgreSQL to PATH
$postgresPath = "C:\Program Files\PostgreSQL\17\bin"
if (Test-Path $postgresPath) {
    if ($env:Path -notlike "*$postgresPath*") {
        $env:Path += ";$postgresPath"
    }
}

$DB_HOST = "localhost"
$DB_PORT = "5432"
$DB_NAME = "solar_panel_production"
$DB_USER = "postgres"

Write-Host "Please enter PostgreSQL password:" -ForegroundColor Yellow
$securePassword = Read-Host -AsSecureString
$password = [System.Runtime.InteropServices.Marshal]::PtrToStringAuto([System.Runtime.InteropServices.Marshal]::SecureStringToBSTR($securePassword))
$env:PGPASSWORD = $password

$tableCheckQuery = @"
SELECT table_name 
FROM information_schema.tables 
WHERE table_schema = 'public' 
AND table_name IN ('rework_queue', 'failure_reasons', 'panel_process_cycles', 'rework_actions')
ORDER BY table_name;
"@

try {
    $tables = psql -h $DB_HOST -p $DB_PORT -U $DB_USER -d $DB_NAME -t -c $tableCheckQuery
    Write-Host "  ✓ Rework tables found:" -ForegroundColor Green
    Write-Host $tables -ForegroundColor Gray
} catch {
    Write-Host "  ✗ Database check failed" -ForegroundColor Red
}

$env:PGPASSWORD = $null

Write-Host ""
Write-Host "================================" -ForegroundColor Cyan
Write-Host "Diagnostic complete!" -ForegroundColor Cyan
Write-Host "================================" -ForegroundColor Cyan
Write-Host ""
Write-Host "If all tests passed, try refreshing the admin rework dashboard page." -ForegroundColor Yellow
Write-Host ""
Write-Host "Press any key to exit..."
$null = $Host.UI.RawUI.ReadKey("NoEcho,IncludeKeyDown")
