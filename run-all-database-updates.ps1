#!/usr/bin/env pwsh

# Comprehensive Database Update Script
# Solar Panel Production Tracking System
# Executes all pending database migrations and updates

param(
    [string]$DatabaseName = "solar_panel_tracking_dev",
    [string]$Username = "postgres",
    [string]$Password = "admin123",
    [string]$Host = "localhost",
    [int]$Port = 5432
)

# Set error action preference
$ErrorActionPreference = "Stop"

# Function to execute SQL commands
function Invoke-SqlCommand {
    param(
        [string]$SqlCommand,
        [string]$Description
    )
    
    Write-Host "🔄 $Description" -ForegroundColor Yellow
    
    try {
        $env:PGPASSWORD = $Password
        $result = echo $SqlCommand | & 'C:\Program Files\PostgreSQL\17\bin\psql.exe' -U $Username -h $Host -p $Port -d $DatabaseName -q
        Write-Host "✅ $Description - Completed" -ForegroundColor Green
        return $true
    }
    catch {
        Write-Host "❌ $Description - Failed: $($_.Exception.Message)" -ForegroundColor Red
        return $false
    }
}

# Function to execute migration files
function Invoke-MigrationFile {
    param(
        [string]$FilePath,
        [string]$Description
    )
    
    Write-Host "🔄 $Description" -ForegroundColor Yellow
    
    try {
        if (Test-Path $FilePath) {
            $sql = Get-Content $FilePath -Raw
            $env:PGPASSWORD = $Password
            $result = echo $sql | & 'C:\Program Files\PostgreSQL\17\bin\psql.exe' -U $Username -h $Host -p $Port -d $DatabaseName -q
            Write-Host "✅ $Description - Completed" -ForegroundColor Green
            return $true
        }
        else {
            Write-Host "⚠️ $Description - File not found: $FilePath" -ForegroundColor Yellow
            return $false
        }
    }
    catch {
        Write-Host "❌ $Description - Failed: $($_.Exception.Message)" -ForegroundColor Red
        return $false
    }
}

# Function to run Node.js migrations
function Invoke-NodeMigration {
    param(
        [string]$ScriptPath,
        [string]$Description
    )
    
    Write-Host "🔄 $Description" -ForegroundColor Yellow
    
    try {
        if (Test-Path $ScriptPath) {
            Push-Location (Split-Path $ScriptPath)
            $result = node (Split-Path $ScriptPath -Leaf)
            Pop-Location
            Write-Host "✅ $Description - Completed" -ForegroundColor Green
            return $true
        }
        else {
            Write-Host "⚠️ $Description - File not found: $ScriptPath" -ForegroundColor Yellow
            return $false
        }
    }
    catch {
        Write-Host "❌ $Description - Failed: $($_.Exception.Message)" -ForegroundColor Red
        Pop-Location
        return $false
    }
}

Write-Host "🚀 Starting Comprehensive Database Update" -ForegroundColor Cyan
Write-Host "Database: $DatabaseName" -ForegroundColor Gray
Write-Host "Host: $Host:$Port" -ForegroundColor Gray
Write-Host "User: $Username" -ForegroundColor Gray
Write-Host ""

$successCount = 0
$totalCount = 0

# Step 1: Run PowerShell migration scripts
Write-Host "📋 Step 1: Running PowerShell Migration Scripts" -ForegroundColor Magenta

$totalCount++
if (Test-Path ".\run-rework-migration-fixed.ps1") {
    & ".\run-rework-migration-fixed.ps1"
    if ($LASTEXITCODE -eq 0) { $successCount++ }
} else {
    Write-Host "⚠️ run-rework-migration-fixed.ps1 not found, skipping..." -ForegroundColor Yellow
}

$totalCount++
if (Test-Path ".\run-migration-020.ps1") {
    & ".\run-migration-020.ps1"
    if ($LASTEXITCODE -eq 0) { $successCount++ }
} else {
    Write-Host "⚠️ run-migration-020.ps1 not found, skipping..." -ForegroundColor Yellow
}

$totalCount++
if (Test-Path ".\run-migration-022.ps1") {
    & ".\run-migration-022.ps1"
    if ($LASTEXITCODE -eq 0) { $successCount++ }
} else {
    Write-Host "⚠️ run-migration-022.ps1 not found, skipping..." -ForegroundColor Yellow
}

$totalCount++
if (Test-Path ".\run-migration-023.ps1") {
    & ".\run-migration-023.ps1"
    if ($LASTEXITCODE -eq 0) { $successCount++ }
} else {
    Write-Host "⚠️ run-migration-023.ps1 not found, skipping..." -ForegroundColor Yellow
}

# Step 2: Run Node.js migrations
Write-Host "`n📋 Step 2: Running Node.js Migrations" -ForegroundColor Magenta

$totalCount++
if (Invoke-NodeMigration ".\run-migration-021.mjs" "Migration 021 (Node.js)") {
    $successCount++
}

# Step 3: Run SQL migration files
Write-Host "`n📋 Step 3: Running SQL Migration Files" -ForegroundColor Magenta

$totalCount++
if (Invoke-MigrationFile ".\database\migrations\019_add_token_version_to_users.sql" "Add token version to users table") {
    $successCount++
}

$totalCount++
if (Invoke-MigrationFile ".\database\migrations\020_create_mo_barcode_management_tables.sql" "Create MO barcode management tables") {
    $successCount++
}

# Step 4: Update barcode constraints
Write-Host "`n📋 Step 4: Updating Barcode Constraints" -ForegroundColor Magenta

$totalCount++
if (Invoke-SqlCommand "ALTER TABLE panels DROP CONSTRAINT IF EXISTS check_barcode_format;" "Drop existing barcode format constraint") {
    $successCount++
}

$totalCount++
if (Invoke-SqlCommand "ALTER TABLE panels DROP CONSTRAINT IF EXISTS check_barcode_length;" "Drop existing barcode length constraint") {
    $successCount++
}

$totalCount++
if (Invoke-SqlCommand "ALTER TABLE panels ADD CONSTRAINT check_barcode_format CHECK (barcode ~ '^CRS[0-9]{2}[WB][TWB](36|40|60|72|144)[A-Z0-9]{4,6}$');" "Add updated barcode format constraint") {
    $successCount++
}

$totalCount++
if (Invoke-SqlCommand "ALTER TABLE panels ADD CONSTRAINT check_barcode_length CHECK (char_length(barcode) BETWEEN 13 AND 16);" "Add updated barcode length constraint") {
    $successCount++
}

# Step 5: Update barcode parsing function
Write-Host "`n📋 Step 5: Updating Barcode Parsing Function" -ForegroundColor Magenta

$barcodeFunctionSql = @"
DROP FUNCTION IF EXISTS parse_barcode_specifications(TEXT);

CREATE OR REPLACE FUNCTION parse_barcode_specifications(barcode_input TEXT)
RETURNS TABLE(
    panel_type panel_type_enum,
    frame_type frame_type,
    backsheet_type backsheet_type
) AS `$`$
BEGIN
    -- Validate barcode format (updated to support 4-6 alphanumeric sequences)
    IF NOT (barcode_input ~ '^CRS[0-9]{2}[WB][TWB](36|40|60|72|144)[A-Z0-9]{4,6}`$') THEN
        RAISE EXCEPTION 'Invalid barcode format: %', barcode_input;
    END IF;
    
    -- Extract frame type (position 6: W=silver, B=black)
    CASE substring(barcode_input, 6, 1)
        WHEN 'W' THEN frame_type = 'SILVER';
        WHEN 'B' THEN frame_type = 'BLACK';
    END CASE;
    
    -- Extract backsheet type (position 7: T=transparent, W=white, B=black)
    CASE substring(barcode_input, 7, 1)
        WHEN 'T' THEN backsheet_type = 'TRANSPARENT';
        WHEN 'W' THEN backsheet_type = 'WHITE';
        WHEN 'B' THEN backsheet_type = 'BLACK';
    END CASE;
    
    -- Extract panel type (variable position depending on panel type length)
    DECLARE
        remaining_part TEXT;
        panel_code TEXT;
    BEGIN
        remaining_part := substring(barcode_input, 8);
        
        -- Match panel type (check 144 first as it's 3 digits)
        IF remaining_part ~ '^144' THEN
            panel_type = 'TYPE_144';
        ELSIF remaining_part ~ '^36' THEN
            panel_type = 'TYPE_36';
        ELSIF remaining_part ~ '^40' THEN
            panel_type = 'TYPE_40';
        ELSIF remaining_part ~ '^60' THEN
            panel_type = 'TYPE_60';
        ELSIF remaining_part ~ '^72' THEN
            panel_type = 'TYPE_72';
        END IF;
    END;
    
    RETURN NEXT;
END;
`$`$ LANGUAGE plpgsql;
"@

$totalCount++
if (Invoke-SqlCommand $barcodeFunctionSql "Update barcode parsing function") {
    $successCount++
}

# Step 6: Update panel validation trigger
Write-Host "`n📋 Step 6: Updating Panel Validation Trigger" -ForegroundColor Magenta

$panelValidationSql = @"
CREATE OR REPLACE FUNCTION public.validate_panel_data()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
AS `$`$
BEGIN
    -- Validate electrical measurements if provided
    IF NEW.wattage_pmax IS NOT NULL AND NEW.wattage_pmax <= 0 THEN
        RAISE EXCEPTION 'Panel power output must be positive';
    END IF;
    
    IF NEW.vmp IS NOT NULL AND NEW.vmp <= 0 THEN
        RAISE EXCEPTION 'Panel Vmp must be positive';
    END IF;
    
    IF NEW.imp IS NOT NULL AND NEW.imp <= 0 THEN
        RAISE EXCEPTION 'Panel Imp must be positive';
    END IF;
    
    -- Validate barcode format (UPDATED to support 4-6 alphanumeric sequences)
    IF NEW.barcode !~ '^CRS[0-9]{2}[WB][TWB](36|40|60|72|144)[A-Z0-9]{4,6}`$' THEN
        RAISE EXCEPTION 'Invalid barcode format';
    END IF;
    
    -- Validate rework count
    IF NEW.rework_count < 0 THEN
        RAISE EXCEPTION 'Rework count cannot be negative';
    END IF;
    
    RETURN NEW;
END;
`$`$;
"@

$totalCount++
if (Invoke-SqlCommand $panelValidationSql "Update panel validation trigger") {
    $successCount++
}

# Step 7: Verify database state
Write-Host "`n📋 Step 7: Verifying Database State" -ForegroundColor Magenta

$verificationQueries = @(
    @{ Query = "SELECT COUNT(*) as table_count FROM information_schema.tables WHERE table_schema = 'public';"; Description = "Count tables" },
    @{ Query = "SELECT COUNT(*) as constraint_count FROM information_schema.table_constraints WHERE constraint_schema = 'public';"; Description = "Count constraints" },
    @{ Query = "SELECT COUNT(*) as function_count FROM information_schema.routines WHERE routine_schema = 'public';"; Description = "Count functions" },
    @{ Query = "SELECT COUNT(*) as trigger_count FROM information_schema.triggers WHERE trigger_schema = 'public';"; Description = "Count triggers" }
)

foreach ($verification in $verificationQueries) {
    Write-Host "🔍 Verifying: $($verification.Description)" -ForegroundColor Cyan
    try {
        $env:PGPASSWORD = $Password
        $result = echo $verification.Query | & 'C:\Program Files\PostgreSQL\17\bin\psql.exe' -U $Username -h $Host -p $Port -d $DatabaseName -t -A
        Write-Host "   Result: $result" -ForegroundColor Gray
    }
    catch {
        Write-Host "   ⚠️ Verification failed: $($_.Exception.Message)" -ForegroundColor Yellow
    }
}

# Final Summary
Write-Host "`n🏁 Database Update Summary" -ForegroundColor Cyan
Write-Host "================================" -ForegroundColor Cyan
Write-Host "Total Operations: $totalCount" -ForegroundColor White
Write-Host "Successful: $successCount" -ForegroundColor Green
Write-Host "Failed: $($totalCount - $successCount)" -ForegroundColor Red

if ($successCount -eq $totalCount) {
    Write-Host "`n🎉 All database updates completed successfully!" -ForegroundColor Green
    Write-Host "The database is now up to date with all migrations and fixes." -ForegroundColor Green
} else {
    Write-Host "`n⚠️ Some operations failed. Please review the errors above." -ForegroundColor Yellow
    Write-Host "You may need to run individual migrations manually." -ForegroundColor Yellow
}

Write-Host "`n📝 Next Steps:" -ForegroundColor Cyan
Write-Host "1. Restart your backend server to ensure all changes are loaded" -ForegroundColor White
Write-Host "2. Test the barcode scanning functionality" -ForegroundColor White
Write-Host "3. Verify that MO assignment works correctly" -ForegroundColor White
Write-Host "4. Check that queue status displays properly" -ForegroundColor White

Write-Host "`n✨ Database update script completed!" -ForegroundColor Magenta
