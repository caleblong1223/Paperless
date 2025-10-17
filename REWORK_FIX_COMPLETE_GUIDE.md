# Rework Station Error - Complete Fix Guide

## Error Summary
**Frontend Error**: `GET /api/v1/rework/queue 409 (Conflict)`  
**Backend Error**: `relation "rework_queue" does not exist`  
**Root Cause**: Rework system database tables have not been created

## The Problem
When visiting the Rework Station page (`/rework-station`), the application tries to query the `rework_queue` table which doesn't exist in your database yet. This causes a 500 Internal Server Error that crashes the backend.

## Why This Happened
The rework system tables were defined in migration file `019_create_rework_system_tables.sql`, but this migration has never been executed on your database. The tables need to be created before the rework features can function.

## Quick Fix Steps

### Method 1: Automated Script (Easiest)
1. Open PowerShell in the project root directory
2. Run the migration script:
   ```powershell
   .\run-rework-migration.ps1
   ```
3. Enter your PostgreSQL password when prompted
4. Restart the backend server after successful migration

### Method 2: Manual SQL Execution
1. Open pgAdmin or your preferred PostgreSQL client
2. Connect to the `solar_panel_production` database
3. Open and execute the file: `database/migrations/019_create_rework_system_tables.sql`
4. Restart the backend server

### Method 3: Command Line
```powershell
# From project root directory
psql -h localhost -U postgres -d solar_panel_production -f database\migrations\019_create_rework_system_tables.sql
```

## What Gets Created

### 4 New Tables:
1. **`failure_reasons`** - Master failure codes (12 seed entries included)
2. **`rework_queue`** - Active rework queue with priority management
3. **`panel_process_cycles`** - Complete panel lifecycle tracking  
4. **`rework_actions`** - Detailed rework action logging

### 3 New Views:
1. **`v_active_rework_queue`** - Real-time queue with priorities
2. **`v_panel_rework_history`** - Historical rework data per panel
3. **`v_rework_performance_metrics`** - Daily performance analytics

### Triggers & Functions:
- Auto-update failure occurrence counts
- Calculate rework times automatically
- Track cycle durations

## Verification

After running the migration, verify it worked:

```sql
SELECT table_name 
FROM information_schema.tables 
WHERE table_schema = 'public' 
AND table_name IN ('rework_queue', 'failure_reasons', 'panel_process_cycles', 'rework_actions');
```

Should return 4 rows.

Check seed data:
```sql
SELECT code, category, description FROM failure_reasons;
```

Should return 12 failure reason codes.

## Testing the Fix

1. **Restart Backend Server**
   ```powershell
   # Stop the server (Ctrl+C) then restart
   npm run dev
   # or
   node backend/server.js
   ```

2. **Test Rework Station Page**
   - Login to the station panel
   - Navigate to "Rework Station" from the menu
   - Page should load successfully (empty queue is normal)
   - No 409 or 500 errors should appear

3. **Check Server Logs**
   - Should see no "relation does not exist" errors
   - Should see successful database queries

## Additional Files Created

- **`REWORK_DATABASE_FIX.md`** - Detailed troubleshooting guide
- **`run-rework-migration.ps1`** - Automated migration script

## Common Issues

### Issue: "psql: command not found"
**Solution**: Install PostgreSQL command-line tools or use pgAdmin instead

### Issue: "permission denied"
**Solution**: Run as administrator or grant database permissions:
```sql
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO postgres;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO postgres;
```

### Issue: "relation already exists"
**Solution**: Tables partially created. Either:
- Skip this migration (tables exist)
- Drop and recreate (will lose data):
  ```sql
  DROP TABLE IF EXISTS rework_actions CASCADE;
  DROP TABLE IF EXISTS panel_process_cycles CASCADE;
  DROP TABLE IF EXISTS rework_queue CASCADE;
  DROP TABLE IF EXISTS failure_reasons CASCADE;
  ```

## Success Indicators

✅ Migration script completes without errors  
✅ All 4 tables show in verification query  
✅ 12 failure reasons exist in `failure_reasons` table  
✅ Backend server starts without database errors  
✅ Rework Station page loads successfully  
✅ No 409/500 errors in browser console  
✅ Server logs show successful rework queue queries

## Next Steps After Fix

Once the migration is complete and verified:

1. **Test the rework workflow**:
   - Create a test panel inspection failure
   - Check if it appears in the rework queue
   - Assign and complete a rework task

2. **Explore rework features**:
   - Queue management and prioritization
   - Failure classification  
   - Action logging with parts tracking
   - QC verification workflow

3. **Monitor performance**:
   - Check `v_rework_performance_metrics` view for analytics
   - Review `v_panel_rework_history` for quality trends

## Related Documentation

- Migration file: `database/migrations/019_create_rework_system_tables.sql`
- Rework service: `backend/services/reworkFlowService.js`
- Workflow routing: `backend/services/workflowRoutingService.js`
- Frontend component: `frontend/src/pages/ReworkStation.tsx`
