# Testing Import Watcher on macOS

This guide shows you how to test the folder watcher system in your macOS environment.

## Quick Test (Automated)

Run the automated test script:

```bash
npm run test:import-watcher
```

This will:
1. Create test directories in `test-import-watcher/`
2. Configure the watcher with test paths
3. Create sample Sun Simulator CSV and EL image files
4. Monitor the watcher for 10 seconds
5. Check if files were processed and archived
6. Reset settings when done

**Note:** Make sure your backend server is running in another terminal to see the watcher process files.

## Manual Test (Step-by-Step)

### 1. Start Your Backend Server

In one terminal, start the backend:

```bash
npm run backend:dev
```

Watch for the log message:
```
✅ Import watch service initialized
```

### 2. Configure Watch Paths

**Option A: Via Admin UI**
1. Open your app in a browser
2. Go to **Admin → Settings → Machine Import Settings**
3. Set paths:
   - **Sun Simulator Folder:** `/Users/caleblong/Documents/Crossroads Solar/solar-panel-production-tracking-C-Development/test-import-watcher/sunsim`
   - **EL Image Folder:** `/Users/caleblong/Documents/Crossroads Solar/solar-panel-production-tracking-C-Development/test-import-watcher/el`
4. Enable both toggles
5. Click **Save Import Settings**

**Option B: Via Test Script**
The test script automatically configures these paths.

### 3. Create Test Directories

```bash
mkdir -p test-import-watcher/sunsim
mkdir -p test-import-watcher/el
```

### 4. Create Test Files

**Sun Simulator CSV** (`test-import-watcher/sunsim/test-sunsim.csv`):
```csv
Panel_ID,Panel_Type,Pmax_W,Vmp_V,Imp_A,Voc_V,Isc_A,Test_DateTime
CRS25WT14400001,200WT,200.5,30.0,10.0,40.0,12.0,2026-01-21 12:00:00
CRS25WT14400002,220WT,220.3,32.0,11.0,42.0,13.0,2026-01-21 12:05:00
```

**EL Image** (`test-import-watcher/el/CRS25WT14400001_20260121_120000.jpg`):
- Create a dummy file (or use a real image)
- **Important:** Filename must start with a valid panel barcode (before first `_`)

```bash
# Create a dummy EL image file
echo "Test EL image for CRS25WT14400001" > test-import-watcher/el/CRS25WT14400001_20260121_120000.jpg
```

### 5. Watch the Backend Logs

You should see messages like:
```
[INFO] Detected new Sun Simulator file: /path/to/test-sunsim.csv
[INFO] Sun Simulator file processed successfully
[INFO] Sun Simulator file archived
[INFO] Detected new EL image file: /path/to/CRS25WT14400001_20260121_120000.jpg
[INFO] EL image file archived
```

### 6. Verify Results

**Check Archive Folders:**
```bash
ls test-import-watcher/sunsim/archive/
ls test-import-watcher/el/archive/
```

Files should have been moved here after processing.

**Check Database:**
```bash
npm run debug:import-watcher
```

Or query directly:
```sql
-- Check sun simulator measurements
SELECT * FROM sun_simulator_measurements 
WHERE barcode = 'CRS25WT14400001' 
ORDER BY test_date DESC;

-- Check EL tests
SELECT * FROM el_tests 
WHERE barcode = 'CRS25WT14400001' 
ORDER BY test_date DESC;
```

## Troubleshooting

### Watcher Not Starting

1. **Check Settings:**
   ```bash
   npm run debug:import-watcher
   ```
   Look for "Watcher initialized: true"

2. **Check Backend Logs:**
   Look for errors during initialization

3. **Verify Paths Exist:**
   The watcher will try to create directories, but ensure parent directories exist

### Files Not Processing

1. **Check File Extensions:**
   - Sun Simulator: Must be `.csv`
   - EL Images: Must be `.jpg`, `.jpeg`, or `.png`

2. **Check Filename Format:**
   - EL images: Must start with barcode (e.g., `CRS25WT14400001_...`)

3. **Check Panel Exists:**
   - EL import requires the panel to exist in the database
   - Sun Simulator import will create/update panels automatically

4. **Check Archive Folder:**
   - Files in `archive/` subfolder are ignored
   - If a file was already processed, it won't be processed again

### Database Errors

1. **Check Table Exists:**
   ```bash
   npm run db:migrate:status
   ```
   Ensure `046_create_el_tests_table.sql` was run

2. **Check Panel ID Type:**
   - `panels.id` is UUID, not INTEGER
   - Migration should use `panel_id UUID`

## Cleanup

After testing, you can:

1. **Reset Settings:**
   ```bash
   npm run test:import-watcher cleanup
   ```

2. **Remove Test Directories:**
   ```bash
   rm -rf test-import-watcher/
   ```

3. **Or Keep for Future Tests:**
   The directories won't interfere with normal operation

## Next Steps

Once testing is successful:

1. Configure real watch paths for your production machines
2. Set up network shares (SMB/NFS) if machines are on different computers
3. Monitor backend logs for processing activity
4. Set up alerts for processing failures (optional)


