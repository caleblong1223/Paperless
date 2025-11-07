# Run Migration 023: Fix Panel Status Trigger for Failed Inspections
# PowerShell script for Windows

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "Running Migration 023" -ForegroundColor Cyan
Write-Host "Fix Panel Status Trigger for Failed Inspections" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

# Load environment variables from .env file
if (Test-Path .\.env) {
    Write-Host "Loading environment variables from .env file..." -ForegroundColor Yellow
    Get-Content .\.env | ForEach-Object {
        if ($_ -match '^\s*([^#][^=]+)\s*=\s*(.*)$') {
            $name = $matches[1].Trim()
            $value = $matches[2].Trim()
            [Environment]::SetEnvironmentVariable($name, $value, 'Process')
        }
    }
    Write-Host "Environment variables loaded successfully." -ForegroundColor Green
} else {
    Write-Host "Warning: .env file not found. Using system environment variables." -ForegroundColor Yellow
}

# Check for required environment variables
$requiredVars = @('DB_USER', 'DB_HOST', 'DB_NAME', 'DB_PASSWORD', 'DB_PORT')
$missingVars = @()

foreach ($var in $requiredVars) {
    if (-not [Environment]::GetEnvironmentVariable($var, 'Process')) {
        $missingVars += $var
    }
}

if ($missingVars.Count -gt 0) {
    Write-Host "Error: Missing required environment variables:" -ForegroundColor Red
    $missingVars | ForEach-Object { Write-Host "  - $_" -ForegroundColor Red }
    Write-Host ""
    Write-Host "Please set these in your .env file or system environment." -ForegroundColor Yellow
    exit 1
}

# Build connection string
$env:PGPASSWORD = [Environment]::GetEnvironmentVariable('DB_PASSWORD', 'Process')
$dbUser = [Environment]::GetEnvironmentVariable('DB_USER', 'Process')
$dbHost = [Environment]::GetEnvironmentVariable('DB_HOST', 'Process')
$dbName = [Environment]::GetEnvironmentVariable('DB_NAME', 'Process')
$dbPort = [Environment]::GetEnvironmentVariable('DB_PORT', 'Process')

Write-Host "Database Configuration:" -ForegroundColor Cyan
Write-Host "  Host: $dbHost" -ForegroundColor Gray
Write-Host "  Port: $dbPort" -ForegroundColor Gray
Write-Host "  Database: $dbName" -ForegroundColor Gray
Write-Host "  User: $dbUser" -ForegroundColor Gray
Write-Host ""

# Find psql executable
$psqlPath = $null

# First, try to find psql in PATH
try {
    $psqlCommand = Get-Command psql -ErrorAction Stop
    $psqlPath = $psqlCommand.Source
    Write-Host "Found psql in PATH: $psqlPath" -ForegroundColor Green
} catch {
    # If not in PATH, check common PostgreSQL installation locations
    Write-Host "psql not found in PATH, searching common locations..." -ForegroundColor Yellow
    
    $commonPaths = @(
        "C:\Program Files\PostgreSQL\17\bin\psql.exe",
        "C:\Program Files\PostgreSQL\16\bin\psql.exe",
        "C:\Program Files\PostgreSQL\15\bin\psql.exe",
        "C:\Program Files\PostgreSQL\14\bin\psql.exe",
        "C:\Program Files\PostgreSQL\13\bin\psql.exe",
        "C:\Program Files (x86)\PostgreSQL\17\bin\psql.exe",
        "C:\Program Files (x86)\PostgreSQL\16\bin\psql.exe",
        "C:\Program Files (x86)\PostgreSQL\15\bin\psql.exe",
        "C:\Program Files (x86)\PostgreSQL\14\bin\psql.exe",
        "C:\Program Files (x86)\PostgreSQL\13\bin\psql.exe"
    )
    
    foreach ($path in $commonPaths) {
        if (Test-Path $path) {
            $psqlPath = $path
            Write-Host "Found psql at: $psqlPath" -ForegroundColor Green
            break
        }
    }
    
    if (-not $psqlPath) {
        Write-Host "Error: psql (PostgreSQL client) not found" -ForegroundColor Red
        Write-Host "Searched in PATH and common installation locations" -ForegroundColor Red
        Write-Host ""
        Write-Host "Please either:" -ForegroundColor Yellow
        Write-Host "  1. Add PostgreSQL bin directory to your PATH, or" -ForegroundColor Yellow
        Write-Host "  2. Install PostgreSQL if not already installed" -ForegroundColor Yellow
        Write-Host ""
        Write-Host "Alternatively, you can run the migration using Node.js:" -ForegroundColor Cyan
        Write-Host "  node database/scripts/run-migration-023.js" -ForegroundColor Cyan
        exit 1
    }
}

# Verify psql works
try {
    if ($psqlPath) {
        $psqlVersion = & $psqlPath --version 2>&1
        Write-Host "PostgreSQL Client: $psqlVersion" -ForegroundColor Green
    }
} catch {
    Write-Host "Warning: Could not verify psql version" -ForegroundColor Yellow
}

Write-Host ""
Write-Host "Executing migration..." -ForegroundColor Yellow

# Run the migration
$migrationFile = ".\database\migrations\023_fix_panel_status_trigger_for_failed_inspections.sql"

if (-not (Test-Path $migrationFile)) {
    Write-Host "Error: Migration file not found: $migrationFile" -ForegroundColor Red
    exit 1
}

try {
    # Execute the migration
    if ($psqlPath) {
        $output = & $psqlPath -h $dbHost -p $dbPort -U $dbUser -d $dbName -f $migrationFile 2>&1
    } else {
        throw "psql path not found"
    }
    
    if ($LASTEXITCODE -eq 0) {
        Write-Host ""
        Write-Host "========================================" -ForegroundColor Green
        Write-Host "Migration 023 completed successfully!" -ForegroundColor Green
        Write-Host "========================================" -ForegroundColor Green
        Write-Host ""
        Write-Host "Changes applied:" -ForegroundColor Cyan
        Write-Host "  [OK] Fixed update_panel_status_from_inspection() function" -ForegroundColor Green
        Write-Host "  [OK] FAILED status now preserves current_station_id" -ForegroundColor Green
        Write-Host "  [OK] REWORK status now preserves current_station_id" -ForegroundColor Green
        Write-Host ""
        Write-Host "The check_workflow_progression constraint will now be satisfied when panels fail inspection." -ForegroundColor Gray
    } else {
        Write-Host ""
        Write-Host "========================================" -ForegroundColor Red
        Write-Host "Migration 023 failed!" -ForegroundColor Red
        Write-Host "========================================" -ForegroundColor Red
        Write-Host ""
        Write-Host "Error output:" -ForegroundColor Red
        Write-Host $output -ForegroundColor Red
        exit 1
    }
} catch {
    Write-Host ""
    Write-Host "========================================" -ForegroundColor Red
    Write-Host "Migration 023 failed with exception!" -ForegroundColor Red
    Write-Host "========================================" -ForegroundColor Red
    Write-Host ""
    Write-Host $_.Exception.Message -ForegroundColor Red
    exit 1
} finally {
    # Clear password from environment
    Remove-Item Env:\PGPASSWORD -ErrorAction SilentlyContinue
}

Write-Host ""
Write-Host "Press any key to continue..."
$null = $Host.UI.RawUI.ReadKey('NoEcho,IncludeKeyDown')
