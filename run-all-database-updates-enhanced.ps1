#!/usr/bin/env pwsh

# Comprehensive Database Update Script - Enhanced Version
# Solar Panel Production Tracking System
# Executes all pending database migrations and updates

param(
    [string]$DatabaseName = "solar_panel_tracking_dev",
    [string]$Username = "postgres", 
    [string]$Password = "admin123",
    [string]$Host = "localhost",
    [int]$Port = 5432,
    [switch]$SkipPowerShellScripts,
    [switch]$SkipNodeScripts,
    [switch]$SkipSqlFiles,
    [switch]$DryRun
)

# Set error action preference
$ErrorActionPreference = "Stop"

# Get the script directory
$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$ProjectRoot = $ScriptDir

Write-Host "🚀 Comprehensive Database Update Script" -ForegroundColor Cyan
Write-Host "Project Root: $ProjectRoot" -ForegroundColor Gray
Write-Host "Database: $DatabaseName" -ForegroundColor Gray
Write-Host "Host: $Host:$Port" -ForegroundColor Gray
Write-Host "User: $Username" -ForegroundColor Gray
if ($DryRun) { Write-Host "🔍 DRY RUN MODE - No changes will be made" -ForegroundColor Yellow }
Write-Host ""

# Function to execute SQL commands
function Invoke-SqlCommand {
    param(
        [string]$SqlCommand,
        [string]$Description
    )
    
    Write-Host "🔄 $Description" -ForegroundColor Yellow
    
    if ($DryRun) {
        Write-Host "   [DRY RUN] Would execute SQL command" -ForegroundColor Gray
        return $true
    }
    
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
    
    if ($DryRun) {
        Write-Host "   [DRY RUN] Would execute file: $FilePath" -ForegroundColor Gray
        return $true
    }
    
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
    
    if ($DryRun) {
        Write-Host "   [DRY RUN] Would execute Node.js script: $ScriptPath" -ForegroundColor Gray
        return $true
    }
    
    try {
        if (Test-Path $ScriptPath) {
            $originalLocation = Get-Location
            Set-Location (Split-Path $ScriptPath)
            $result = node (Split-Path $ScriptPath -Leaf)
            Set-Location $originalLocation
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
        Set-Location $originalLocation
        return $false
    }
}

# Function to run PowerShell scripts
function Invoke-PowerShellScript {
    param(
        [string]$ScriptPath,
        [string]$Description
    )
    
    Write-Host "🔄 $Description" -ForegroundColor Yellow
    
    if ($DryRun) {
        Write-Host "   [DRY RUN] Would execute PowerShell script: $ScriptPath" -ForegroundColor Gray
        return $true
    }
    
    try {
        if (Test-Path $ScriptPath) {
            & $ScriptPath
            if ($LASTEXITCODE -eq 0) {
                Write-Host "✅ $Description - Completed" -ForegroundColor Green
                return $true
            } else {
                Write-Host "❌ $Description - Failed with exit code: $LASTEXITCODE" -ForegroundColor Red
                return $false
            }
        }
        else {
            Write-Host "⚠️ $Description - File not found: $ScriptPath" -ForegroundColor Yellow
            return $false
        }
    }
    catch {
        Write-Host "❌ $Description - Failed: $($_.Exception.Message)" -ForegroundColor Red
        return $false
    }
}

$successCount = 0
$totalCount = 0

# Step 1: Run PowerShell migration scripts
if (-not $SkipPowerShellScripts) {
    Write-Host "📋 Step 1: Running PowerShell Migration Scripts" -ForegroundColor Magenta
    
    $psScripts = @(
        @{ Path = "$ProjectRoot\run-rework-migration-fixed.ps1"; Description = "Rework migration (fixed)" },
        @{ Path = "$ProjectRoot\run-migration-020.ps1"; Description = "Migration 020 (triggers)" },
        @{ Path = "$ProjectRoot\run-migration-022.ps1"; Description = "Migration 022" },
        @{ Path = "$ProjectRoot\run-migration-023.ps1"; Description = "Migration 023" }
    )
    
    foreach ($script in $psScripts) {
        $totalCount++
        if (Invoke-PowerShellScript $script.Path $script.Description) {
            $successCount++
        }
    }
}

# Step 2: Run Node.js migrations
if (-not $SkipNodeScripts) {
    Write-Host "`n📋 Step 2: Running Node.js Migrations" -ForegroundColor Magenta
    
    $totalCount++
    if (Invoke-NodeMigration "$ProjectRoot\run-migration-021.mjs" "Migration 021 (Node.js)") {
        $successCount++
    }
}

# Step 3: Run SQL migration files
if (-not $SkipSqlFiles) {
    Write-Host "`n📋 Step 3: Running SQL Migration Files" -ForegroundColor Magenta
    
    $sqlFiles = @(
        @{ Path = "$ProjectRoot\database\migrations\019_add_token_version_to_users.sql"; Description = "Add token version to users table" },
        @{ Path = "$ProjectRoot\database\migrations\020_create_mo_barcode_management_tables.sql"; Description = "Create MO barcode management tables" }
    )
    
    foreach ($file in $sqlFiles) {
        $totalCount++
        if (Invoke-MigrationFile $file.Path $file.Description) {
            $successCount++
        }
    }
}

# Step 4: Update barcode constraints
Write-Host "`n📋 Step 4: Updating Barcode Constraints" -ForegroundColor Magenta

$constraintUpdates = @(
    @{ Sql = "ALTER TABLE panels DROP CONSTRAINT IF EXISTS check_barcode_format;"; Description = "Drop existing barcode format constraint" },
    @{ Sql = "ALTER TABLE panels DROP CONSTRAINT IF EXISTS check_barcode_length;"; Description = "Drop existing barcode length constraint" },
    @{ Sql = "ALTER TABLE panels ADD CONSTRAINT check_barcode_format CHECK (barcode ~ '^CRS[0-9]{2}[WB][TWB](36|40|60|72|144)[A-Z0-9]{4,6}$');"; Description = "Add updated barcode format constraint" },
    @{ Sql = "ALTER TABLE panels ADD CONSTRAINT check_barcode_length CHECK (char_length(barcode) BETWEEN 13 AND 16);"; Description = "Add updated barcode length constraint" }
)

foreach ($constraint in $constraintUpdates) {
    $totalCount++
    if (Invoke-SqlCommand $constraint.Sql $constraint.Description) {
        $successCount++
    }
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
if (-not $DryRun) {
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
