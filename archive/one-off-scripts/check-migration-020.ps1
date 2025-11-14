# Check if Migration 020 has been run
Write-Host "================================" -ForegroundColor Cyan
Write-Host "Migration 020 Status Check" -ForegroundColor Cyan
Write-Host "================================" -ForegroundColor Cyan
Write-Host ""

# Add PostgreSQL to PATH if not already present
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

Write-Host "Checking database: $DB_NAME" -ForegroundColor Yellow
Write-Host ""

# Prompt for password
Write-Host "Please enter PostgreSQL password for user '$DB_USER':" -ForegroundColor Yellow
$securePassword = Read-Host -AsSecureString
$password = [System.Runtime.InteropServices.Marshal]::PtrToStringAuto([System.Runtime.InteropServices.Marshal]::SecureStringToBSTR($securePassword))

$env:PGPASSWORD = $password

Write-Host ""
Write-Host "Checking for log_audit_event_trigger function..." -ForegroundColor Cyan

# Check if the function exists
$checkQuery = @"
SELECT 
    CASE 
        WHEN EXISTS (SELECT 1 FROM pg_proc WHERE proname = 'log_audit_event_trigger') 
        THEN 'FUNCTION EXISTS'
        ELSE 'FUNCTION NOT FOUND'
    END as function_status;
"@

psql -h $DB_HOST -p $DB_PORT -U $DB_USER -d $DB_NAME -c $checkQuery

Write-Host ""
Write-Host "Checking function definition for Migration 020 markers..." -ForegroundColor Cyan

# Check if it has the migration 020 comment
$commentQuery = @"
SELECT obj_description(oid, 'pg_proc') as comment
FROM pg_proc 
WHERE proname = 'log_audit_event_trigger';
"@

psql -h $DB_HOST -p $DB_PORT -U $DB_USER -d $DB_NAME -c $commentQuery

Write-Host ""
Write-Host "Checking audit triggers on tables..." -ForegroundColor Cyan

# Check triggers
$triggerQuery = @"
SELECT 
    trigger_name,
    event_object_table as table_name,
    action_statement
FROM information_schema.triggers
WHERE trigger_name LIKE 'trigger_audit_%'
ORDER BY event_object_table;
"@

psql -h $DB_HOST -p $DB_PORT -U $DB_USER -d $DB_NAME -c $triggerQuery

Write-Host ""

# Determine if migration is needed
$statusQuery = @"
SELECT 
    CASE 
        WHEN obj_description(oid, 'pg_proc') LIKE '%Migration 020%'
        THEN 'Migration 020 ALREADY RUN ✓'
        WHEN obj_description(oid, 'pg_proc') IS NOT NULL
        THEN 'Old version - MIGRATION 020 NEEDED ⚠'
        WHEN EXISTS (SELECT 1 FROM pg_proc WHERE proname = 'log_audit_event_trigger')
        THEN 'Function exists without comment - CHECK MANUALLY ⚠'
        ELSE 'Function not found - MIGRATION 020 NEEDED ⚠'
    END as migration_status
FROM pg_proc 
WHERE proname = 'log_audit_event_trigger'
LIMIT 1;
"@

Write-Host ""
Write-Host "=== MIGRATION STATUS ===" -ForegroundColor Yellow
psql -h $DB_HOST -p $DB_PORT -U $DB_USER -d $DB_NAME -c $statusQuery -t

$env:PGPASSWORD = $null

Write-Host ""
Write-Host "Press any key to exit..."
$null = $Host.UI.RawUI.ReadKey("NoEcho,IncludeKeyDown")
