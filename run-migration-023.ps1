# Run migration 023 - Extend barcode sequence format
# Allows 4-6 character alphanumeric sequences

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
Write-Host "Running Migration 023" -ForegroundColor Cyan
Write-Host "Extend Barcode Sequence Format" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

Write-Host "Applying migration..." -ForegroundColor Yellow
& "C:\Program Files\PostgreSQL\17\bin\psql.exe" -h $dbHost -p $dbPort -U $dbUser -d $dbName -f "database\migrations\023_extend_barcode_sequence_format.sql"

if ($LASTEXITCODE -eq 0) {
    Write-Host ""
    Write-Host "[SUCCESS] Migration 023 applied successfully!" -ForegroundColor Green
    Write-Host ""
    Write-Host "Changes made:" -ForegroundColor Cyan
    Write-Host "  - Updated barcode format validation in panels table" -ForegroundColor White
    Write-Host "  - Updated barcode format validation in mo_barcodes table" -ForegroundColor White
    Write-Host "  - Now supports 4-6 character alphanumeric sequences" -ForegroundColor White
    Write-Host "  - Examples: CRS25BT1440224, CRS25BT144A00224" -ForegroundColor White
    Write-Host ""
    Write-Host "You can now add barcodes with extended sequence formats!" -ForegroundColor Green
} else {
    Write-Host ""
    Write-Host "[ERROR] Migration 023 failed!" -ForegroundColor Red
    Write-Host "Please check the error messages above" -ForegroundColor Red
    exit 1
}

Write-Host ""
Write-Host "========================================" -ForegroundColor Cyan
