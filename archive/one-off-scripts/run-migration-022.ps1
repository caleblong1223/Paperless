# Run migration 022 - Fix barcode audit trigger duplicates
# This prevents duplicate audit log entries when deleting barcodes

# Get database password
$password = Read-Host "Enter PostgreSQL password for user 'postgres'" -AsSecureString
$env:PGPASSWORD = [Runtime.InteropServices.Marshal]::PtrToStringAuto(
    [Runtime.InteropServices.Marshal]::SecureStringToBSTR($password)
)

$dbName = "solar_panel_tracking_dev"
$dbUser = "postgres"
$dbHost = "localhost"
$dbPort = "5432"

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "Running Migration 022" -ForegroundColor Cyan
Write-Host "Fix Barcode Audit Trigger Duplicates" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

Write-Host "Applying migration..." -ForegroundColor Yellow
& "C:\Program Files\PostgreSQL\17\bin\psql.exe" -h $dbHost -p $dbPort -U $dbUser -d $dbName -f "database\migrations\022_fix_barcode_audit_trigger_duplicates.sql"

if ($LASTEXITCODE -eq 0) {
    Write-Host ""
    Write-Host "[SUCCESS] Migration 022 applied successfully!" -ForegroundColor Green
    Write-Host ""
    Write-Host "Changes made:" -ForegroundColor Cyan
    Write-Host "  - Updated log_barcode_audit trigger function" -ForegroundColor White
    Write-Host "  - Deletions now skip trigger audit logging" -ForegroundColor White
    Write-Host "  - Backend service creates single audit entry with notes/reason" -ForegroundColor White
    Write-Host "  - No more duplicate SYSTEM_ACTION entries without reason" -ForegroundColor White
} else {
    Write-Host ""
    Write-Host "[ERROR] Migration 022 failed!" -ForegroundColor Red
    Write-Host "Please check the error messages above" -ForegroundColor Red
    exit 1
}

Write-Host ""
Write-Host "========================================" -ForegroundColor Cyan
