# Backend Crash Diagnosis - Rework Dashboard

## Issue Summary
Backend returns **500 Internal Server Error** for rework endpoints:
- `/api/v1/auth/me` → 500
- `/api/v1/rework/stats` → 500  
- `/api/v1/rework/queue` → 500
- `/api/v1/rework/events` (SSE) → 500

## Status Check
✅ Backend server is **running** (health endpoint responds)
✅ Auth middleware has **no syntax errors**
✅ Database name is correctly configured: `solar_panel_tracking_dev`
✅ Authorization fix was applied successfully

## Root Cause

The 500 errors indicate that the backend is **crashing during query execution**. This is most likely because:

### **Primary Suspect: Missing Database Tables**

The rework system queries are trying to access tables that don't exist in the database. The migrations we ran earlier may have:

1. **Wrong database target** - Migration ran on different database
2. **Incomplete execution** - Tables not fully created
3. **Missing failure_reasons data** - Empty failure codes table

## Diagnostic Steps

### Step 1: Check Backend Terminal Logs

**CRITICAL**: Look at your backend server terminal window right now. You should see error messages like:

```
relation "rework_queue" does not exist
```

or

```
Failed to get rework queue
```

**Action**: Copy the **exact error message** from your backend terminal and share it.

### Step 2: Verify Database Tables

Run this in PowerShell (you'll be prompted for password):

```powershell
# Set password (use your actual postgres password)
$env:PGPASSWORD = "YOUR_PASSWORD"

# Check tables
psql -h localhost -p 5432 -U postgres -d solar_panel_tracking_dev -c "
SELECT table_name 
FROM information_schema.tables 
WHERE table_schema = 'public' 
AND (table_name LIKE 'rework%' OR table_name = 'failure_reasons')
ORDER BY table_name;
"

# Check failure_reasons count
psql -h localhost -p 5432 -U postgres -d solar_panel_tracking_dev -c "
SELECT COUNT(*) as failure_code_count FROM failure_reasons;
"
```

Expected output:
```
failure_reasons
panel_process_cycles
rework_actions
rework_queue

failure_code_count: 14
```

If you see **0 tables** or **0 failure codes**, that's the problem.

### Step 3: Check Service Initialization

The error might also be in the `workflowRoutingService` initialization. Check if the backend logs show:

```
Error initializing workflowRoutingService
```

## Quick Fixes

### Fix #1: Re-run Migration 019 (if tables are missing)

```powershell
cd d:\Projects\crossroads-solar\solar-panel-production-tracking

# Run the migration script (it should be idempotent)
.\run-migration-020.ps1
```

Actually, let me create a better script:

```powershell
# Quick table check and fix
$env:PGPASSWORD = "YOUR_PASSWORD"

$tableCount = psql -h localhost -p 5432 -U postgres -d solar_panel_tracking_dev -t -c "
SELECT COUNT(*) 
FROM information_schema.tables 
WHERE table_schema = 'public' 
AND table_name IN ('rework_queue', 'failure_reasons', 'panel_process_cycles', 'rework_actions');
"

if ($tableCount -lt 4) {
    Write-Host "❌ Rework tables are missing! Running migration..." -ForegroundColor Red
    
    # Run migration 019
    psql -h localhost -p 5432 -U postgres -d solar_panel_tracking_dev -f database/migrations/019_create_rework_system_tables.sql
    
    Write-Host "✅ Migration complete. Restart backend server." -ForegroundColor Green
} else {
    Write-Host "✅ All rework tables exist." -ForegroundColor Green
}
```

### Fix #2: Add Error Handling to Rework Routes

If tables exist but queries are still failing, we need to add graceful error handling. But first, we need to see the exact error.

## What We Need From You

**Please provide the following:**

1. **Backend terminal output** - Copy the error messages from when the 500 occurs
2. **Database table check** - Run the table count query above
3. **Failure reasons count** - Check if failure_reasons table has data

Once we have this info, I can provide the exact fix.

## Temporary Workaround

Until we fix this, you can:

1. **Avoid the /admin/rework page** - It will keep trying to reconnect
2. **Use other admin pages** - They should work fine
3. **Check browser Network tab** - Look at the 500 error response body for clues

## Expected Resolution

Once we identify the missing piece (tables or data), the fix will be:
- **5 minutes** if it's just missing tables (re-run migration)
- **10 minutes** if it's a query issue (add error handling)

---

**Next Steps**: Share the backend error logs so we can pinpoint the exact issue.
