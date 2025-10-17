# Rework Station Database Fix

## Problem
The Rework Station page is throwing a 500 error with the message:
```
relation "rework_queue" does not exist
```

This means the rework system database tables haven't been created yet.

## Solution
Run the rework system migration to create the necessary tables.

## Quick Fix (Windows PowerShell)

### Option 1: Using psql command line
```powershell
# Navigate to the project root
cd d:\Projects\crossroads-solar\solar-panel-production-tracking

# Run the migration
psql -h localhost -U postgres -d solar_panel_tracking_dev -f database\migrations\019_create_rework_system_tables.sql
```

### Option 2: Using PostgreSQL pgAdmin
1. Open pgAdmin
2. Connect to your `solar_panel_tracking_dev` database
3. Open Query Tool (Tools → Query Tool)
4. Open the file `database/migrations/019_create_rework_system_tables.sql`
5. Click Execute/Run (F5)

### Option 3: Using DBeaver/DataGrip
1. Open your database client
2. Connect to `solar_panel_tracking_dev` database  
3. Open the file `database/migrations/019_create_rework_system_tables.sql`
4. Execute the entire script

## What This Migration Creates

### Tables Created:
1. **failure_reasons** - Master table of failure codes and classifications
2. **rework_queue** - Active rework queue with priority management
3. **panel_process_cycles** - Complete panel lifecycle tracking
4. **rework_actions** - Detailed rework action logging

### Views Created:
- `v_active_rework_queue` - Real-time active rework queue
- `v_panel_rework_history` - Panel rework history summary
- `v_rework_performance_metrics` - Performance metrics

### Seed Data:
- Common failure reason codes (cosmetic, functional, electrical, structural)

## Verification

After running the migration, verify the tables exist:

```sql
-- Check if tables were created
SELECT table_name 
FROM information_schema.tables 
WHERE table_schema = 'public' 
AND table_name IN ('rework_queue', 'failure_reasons', 'panel_process_cycles', 'rework_actions');

-- Should return 4 rows
```

## Testing

After running the migration:
1. Restart your backend server
2. Navigate to `/rework-station` page
3. The page should load without errors (though the queue will be empty)

## Troubleshooting

If you get "permission denied" errors:
```sql
-- Grant permissions to your database user
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO postgres;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO postgres;
```

If tables already exist partially:
```sql
-- Drop existing tables (CAUTION: This will delete data!)
DROP TABLE IF EXISTS rework_actions CASCADE;
DROP TABLE IF EXISTS panel_process_cycles CASCADE;
DROP TABLE IF EXISTS rework_queue CASCADE;
DROP TABLE IF EXISTS failure_reasons CASCADE;

-- Then run the migration again
```
