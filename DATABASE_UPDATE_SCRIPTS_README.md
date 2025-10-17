# Database Update Scripts

This directory contains comprehensive scripts to execute all pending database migrations and updates for the Solar Panel Production Tracking System.

## Scripts Overview

### 1. `run-all-database-updates-enhanced.ps1` (Recommended)
**Main PowerShell script** that executes all database updates in the correct order.

**Features:**
- Executes all migrations and updates
- Provides detailed progress reporting
- Supports dry-run mode for testing
- Includes database verification
- Handles errors gracefully

### 2. `run-all-database-updates.ps1`
**Simpler PowerShell script** for basic execution.

### 3. `run-all-database-updates.bat`
**Batch file wrapper** for easy execution from Windows.

## Usage

### Quick Start
```powershell
# Run with default settings
.\run-all-database-updates-enhanced.ps1

# Run with custom database settings
.\run-all-database-updates-enhanced.ps1 -DatabaseName "your_db" -Username "your_user" -Password "your_pass"

# Dry run (test without making changes)
.\run-all-database-updates-enhanced.ps1 -DryRun
```

### Batch File Usage
```cmd
# Run with default settings
run-all-database-updates.bat

# Run with custom database name
run-all-database-updates.bat "your_database_name"
```

## What the Scripts Do

### Step 1: PowerShell Migration Scripts
- `run-rework-migration-fixed.ps1` - Adds missing rework-related tables
- `run-migration-020.ps1` - Adds missing triggers
- `run-migration-022.ps1` - Additional migration
- `run-migration-023.ps1` - Additional migration

### Step 2: Node.js Migrations
- `run-migration-021.mjs` - Node.js based migration

### Step 3: SQL Migration Files
- `019_add_token_version_to_users.sql` - Adds token version to users table
- `020_create_mo_barcode_management_tables.sql` - Creates MO barcode management tables

### Step 4: Barcode Constraint Updates
- Drops existing barcode format and length constraints
- Adds updated constraints supporting 4-6 alphanumeric sequences
- Supports barcode format: `CRS[YY][FB][PP][A-Z0-9]{4,6}`

### Step 5: Function Updates
- Updates `parse_barcode_specifications()` function
- Supports new barcode format with variable-length sequences

### Step 6: Trigger Updates
- Updates `validate_panel_data()` trigger
- Validates new barcode format

### Step 7: Database Verification
- Counts tables, constraints, functions, and triggers
- Verifies database state after updates

## Parameters

### PowerShell Script Parameters
- `-DatabaseName` - Database name (default: "solar_panel_tracking_dev")
- `-Username` - Database username (default: "postgres")
- `-Password` - Database password (default: "admin123")
- `-Host` - Database host (default: "localhost")
- `-Port` - Database port (default: 5432)
- `-SkipPowerShellScripts` - Skip PowerShell migration scripts
- `-SkipNodeScripts` - Skip Node.js migration scripts
- `-SkipSqlFiles` - Skip SQL migration files
- `-DryRun` - Test mode (no changes made)

## Prerequisites

1. **PostgreSQL 17** installed and running
2. **PowerShell 5.1+** or **PowerShell Core 6+**
3. **Node.js** installed (for Node.js migrations)
4. **Database access** with appropriate permissions
5. **psql** command-line tool available in PATH

## Error Handling

The scripts include comprehensive error handling:
- Each operation is tracked for success/failure
- Failed operations are reported with details
- Script continues with remaining operations
- Final summary shows overall success rate

## Troubleshooting

### Common Issues

1. **Permission Denied**
   ```
   Solution: Run PowerShell as Administrator
   ```

2. **psql Not Found**
   ```
   Solution: Add PostgreSQL bin directory to PATH
   Or update the psql path in the script
   ```

3. **Database Connection Failed**
   ```
   Solution: Check database credentials and connection settings
   ```

4. **Migration Files Not Found**
   ```
   Solution: Ensure you're running from the project root directory
   ```

### Manual Execution

If the script fails, you can run individual components manually:

```powershell
# Run individual PowerShell scripts
.\run-rework-migration-fixed.ps1
.\run-migration-020.ps1

# Run Node.js migration
node run-migration-021.mjs

# Execute SQL files directly
psql -U postgres -d solar_panel_tracking_dev -f "database\migrations\019_add_token_version_to_users.sql"
```

## Output Example

```
🚀 Comprehensive Database Update Script
Project Root: C:\Projects\solar-panel-production-tracking
Database: solar_panel_tracking_dev
Host: localhost:5432
User: postgres

📋 Step 1: Running PowerShell Migration Scripts
🔄 Rework migration (fixed)
✅ Rework migration (fixed) - Completed
🔄 Migration 020 (triggers)
✅ Migration 020 (triggers) - Completed

📋 Step 2: Running Node.js Migrations
🔄 Migration 021 (Node.js)
✅ Migration 021 (Node.js) - Completed

📋 Step 3: Running SQL Migration Files
🔄 Add token version to users table
✅ Add token version to users table - Completed

📋 Step 4: Updating Barcode Constraints
🔄 Drop existing barcode format constraint
✅ Drop existing barcode format constraint - Completed

📋 Step 5: Updating Barcode Parsing Function
🔄 Update barcode parsing function
✅ Update barcode parsing function - Completed

📋 Step 6: Updating Panel Validation Trigger
🔄 Update panel validation trigger
✅ Update panel validation trigger - Completed

📋 Step 7: Verifying Database State
🔍 Verifying: Count tables
   Result: 25
🔍 Verifying: Count constraints
   Result: 45

🏁 Database Update Summary
================================
Total Operations: 12
Successful: 12
Failed: 0

🎉 All database updates completed successfully!
The database is now up to date with all migrations and fixes.

📝 Next Steps:
1. Restart your backend server to ensure all changes are loaded
2. Test the barcode scanning functionality
3. Verify that MO assignment works correctly
4. Check that queue status displays properly

✨ Database update script completed!
```

## Support

If you encounter issues:
1. Check the error messages in the output
2. Verify all prerequisites are met
3. Try running individual components manually
4. Check database logs for detailed error information
5. Ensure all migration files exist in the correct locations
