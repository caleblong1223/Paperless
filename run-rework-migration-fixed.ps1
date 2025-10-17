# Run Rework System Migration
# This script applies the rework system database migration

Write-Host "================================" -ForegroundColor Cyan
Write-Host "Rework System Migration Script" -ForegroundColor Cyan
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
    Write-Host ""
    Write-Host "Please install PostgreSQL or add it to your system PATH:" -ForegroundColor Yellow
    Write-Host "  1. Search for PostgreSQL installation directory" -ForegroundColor White
    Write-Host "  2. Add the 'bin' folder to system PATH" -ForegroundColor White
    Write-Host "  3. Common location: C:\Program Files\PostgreSQL\[version]\bin" -ForegroundColor White
    Write-Host ""
    Write-Host "Alternative: Run the migration manually using pgAdmin or another database tool" -ForegroundColor Yellow
    Write-Host "Migration file: database\migrations\019_create_rework_system_tables.sql" -ForegroundColor Yellow
    
    # Try to find PostgreSQL installation
    Write-Host ""
    Write-Host "Searching for PostgreSQL installation..." -ForegroundColor Cyan
    $psqlExe = Get-ChildItem -Path "C:\Program Files\PostgreSQL" -Recurse -Filter "psql.exe" -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($psqlExe) {
        Write-Host "Found PostgreSQL at: $($psqlExe.DirectoryName)" -ForegroundColor Green
        Write-Host "To add to PATH permanently, run (as Administrator):" -ForegroundColor Yellow
        Write-Host "[Environment]::SetEnvironmentVariable('Path', `$env:Path + ';$($psqlExe.DirectoryName)', [EnvironmentVariableTarget]::Machine)" -ForegroundColor White
    }
    
    exit 1
}

Write-Host "Using psql from: $($psqlPath.Source)" -ForegroundColor Green
Write-Host ""

# Check if migration file exists
$migrationFile = "database\migrations\019_create_rework_system_tables.sql"
if (-not (Test-Path $migrationFile)) {
    Write-Host "ERROR: Migration file not found at: $migrationFile" -ForegroundColor Red
    exit 1
}

Write-Host "Found migration file: $migrationFile" -ForegroundColor Green
Write-Host ""

# Prompt for password
Write-Host "Please enter PostgreSQL password for user '$DB_USER':" -ForegroundColor Yellow
$securePassword = Read-Host -AsSecureString
$password = [System.Runtime.InteropServices.Marshal]::PtrToStringAuto([System.Runtime.InteropServices.Marshal]::SecureStringToBSTR($securePassword))

# Set PGPASSWORD environment variable
$env:PGPASSWORD = $password

Write-Host ""
Write-Host "Running migration..." -ForegroundColor Cyan

# Run the migration
try {
    psql -h $DB_HOST -p $DB_PORT -U $DB_USER -d $DB_NAME -f $migrationFile
    
    if ($LASTEXITCODE -eq 0) {
        Write-Host ""
        Write-Host "================================" -ForegroundColor Green
        Write-Host "Migration completed successfully!" -ForegroundColor Green
        Write-Host "================================" -ForegroundColor Green
        Write-Host ""
        Write-Host "Verifying tables..." -ForegroundColor Cyan
        
        # Verify tables were created
        $verifyQuery = @"
SELECT table_name 
FROM information_schema.tables 
WHERE table_schema = 'public' 
AND table_name IN ('rework_queue', 'failure_reasons', 'panel_process_cycles', 'rework_actions');
"@
        
        Write-Host ""
        psql -h $DB_HOST -p $DB_PORT -U $DB_USER -d $DB_NAME -c $verifyQuery
        
        Write-Host ""
        Write-Host "Next steps:" -ForegroundColor Yellow
        Write-Host "1. Restart your backend server" -ForegroundColor White
        Write-Host "2. Navigate to /rework-station page" -ForegroundColor White
        Write-Host "3. The page should now load without errors" -ForegroundColor White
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
