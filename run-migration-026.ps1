# Run Migration 026: Update pallet validation to accept Station 4 PASS inspections
Write-Host "================================" -ForegroundColor Cyan
Write-Host "Migration 026 Execution Script" -ForegroundColor Cyan
Write-Host "================================" -ForegroundColor Cyan
Write-Host ""

# Add PostgreSQL to PATH if not already present
$postgresPath = "C:\Program Files\PostgreSQL\17\bin"
if (Test-Path $postgresPath) {
    if ($env:Path -notlike "*$postgresPath*") {
        Write-Host "Adding PostgreSQL to PATH temporarily..." -ForegroundColor Yellow
        $env:Path += ";$postgresPath"
    }
}

# Get database connection info
$DB_HOST = "localhost"
$DB_PORT = "5432"
$DB_NAME = "solar_panel_tracking_dev"
$DB_USER = "postgres"

Write-Host "Database Configuration:" -ForegroundColor Yellow
Write-Host "  Host: $DB_HOST"
Write-Host "  Port: $DB_PORT"
Write-Host "  Database: $DB_NAME"
Write-Host "  User: $DB_USER"
Write-Host ""

# Check if psql is available
$psqlPath = Get-Command psql -ErrorAction SilentlyContinue

if (-not $psqlPath) {
    Write-Host "ERROR: psql command not found!" -ForegroundColor Red
    Write-Host "Please ensure PostgreSQL is installed and in PATH" -ForegroundColor Red
    exit 1
}

Write-Host "Using psql from: $($psqlPath.Source)" -ForegroundColor Green
Write-Host ""

# Check if migration file exists
$migrationFile = "database\migrations\026_update_pallet_validation_accept_station4_inspection.sql"
if (-not (Test-Path $migrationFile)) {
    Write-Host "ERROR: Migration file not found at: $migrationFile" -ForegroundColor Red
    exit 1
}

Write-Host "Found migration file: $migrationFile" -ForegroundColor Green
Write-Host ""

# Display migration purpose
Write-Host "Migration Purpose:" -ForegroundColor Cyan
Write-Host "  - Update pallet validation trigger to accept panels with Station 4 PASS inspection" -ForegroundColor White
Write-Host "  - Allows panels that passed Station 4 even if status hasn't updated to COMPLETED yet" -ForegroundColor White
Write-Host ""

# Prompt for password
Write-Host "Please enter PostgreSQL password for user '$DB_USER':" -ForegroundColor Yellow
$securePassword = Read-Host -AsSecureString
$password = [System.Runtime.InteropServices.Marshal]::PtrToStringAuto([System.Runtime.InteropServices.Marshal]::SecureStringToBSTR($securePassword))

# Set PGPASSWORD environment variable
$env:PGPASSWORD = $password

Write-Host ""
Write-Host "Running Migration 026..." -ForegroundColor Cyan
Write-Host ""

# Run the migration
try {
    psql -h $DB_HOST -p $DB_PORT -U $DB_USER -d $DB_NAME -f $migrationFile
    
    if ($LASTEXITCODE -eq 0) {
        Write-Host ""
        Write-Host "================================" -ForegroundColor Green
        Write-Host "Migration 026 completed successfully!" -ForegroundColor Green
        Write-Host "================================" -ForegroundColor Green
        Write-Host ""
        Write-Host "✓ Pallet validation now accepts panels with Station 4 PASS inspection" -ForegroundColor Green
        Write-Host "✓ Panels can be added to pallets even if status is IN_PROGRESS" -ForegroundColor Green
    } else {
        Write-Host ""
        Write-Host "Migration failed with exit code: $LASTEXITCODE" -ForegroundColor Red
        Write-Host "Please check the error messages above" -ForegroundColor Red
    }
} catch {
    Write-Host ""
    Write-Host "Error running migration: $_" -ForegroundColor Red
} finally {
    # Clear password from environment
    $env:PGPASSWORD = $null
}

Write-Host ""
Write-Host "Press any key to exit..."
$null = $Host.UI.RawUI.ReadKey("NoEcho,IncludeKeyDown")

