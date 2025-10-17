# MO Barcode Management - Quick Start Guide

## For Administrators

### How to Generate Barcodes for a Manufacturing Order

1. Navigate to **Admin Panel → Manufacturing Orders**
2. Find your manufacturing order in the list
3. Click the **QR Code icon** (🔲) in the Actions column
4. In the Barcode Management modal, click **"Generate Barcodes"**
5. Enter the quantity you want to generate
   - Use quick buttons (10, 50, 100, All) or enter custom amount
   - System will show remaining quantity
6. Click **"Generate Barcodes"**
7. Success! Barcodes are now ready for use

### How to Add a Manual Barcode

1. Open Barcode Management for your MO (QR Code icon)
2. Click **"Add Manual"** button
3. Enter the barcode in format: `CRSYYFBPP####`
   - Example: `CRS25WT360001`
   - CRS = Company code
   - 25 = Year (2025)
   - W = Frame type (White)
   - T = Backsheet type (Tedlar)
   - 36 = Panel type (36-cell)
   - 0001 = Sequence number
4. Optionally add notes
5. Click **"Add Barcode"**

### How to Edit a Barcode

1. Open Barcode Management for your MO
2. Find the barcode in the table
3. Click the **pencil icon** (✏️)
4. Update the notes field
5. Click **"Update Notes"**

**Note:** Barcode value and status cannot be manually changed - they are system-controlled.

### How to Delete a Barcode

1. Open Barcode Management for your MO
2. Find an **unused** barcode (status = GENERATED, not scanned)
3. Click the **trash icon** (🗑️)
4. Enter a reason for deletion (required)
5. Click **"Delete Barcode"**

**Important:** You can only delete barcodes that haven't been scanned yet.

### How to View Barcode Audit Log

1. Navigate to **Admin Panel → Barcode Audit Log**
2. Click **"Show Filters"** to filter by:
   - Specific barcode
   - Manufacturing order
   - Action type (Create, Update, Delete, Scan, Status Change)
   - Category (Manual, Auto, System, Workflow)
   - Date range
3. Click **"Apply Filters"**
4. View complete history of all barcode operations
5. Click **"Export CSV"** to download the log

### How to Monitor Barcode Status

**Status Meanings:**
- 🕐 **GENERATED** (Gray): Barcode created but not used yet
- ✅ **SCANNED** (Blue): Barcode scanned at a station, panel created
- ▶️ **IN_PROGRESS** (Yellow): Panel is moving through production
- ✅ **COMPLETED** (Green): Panel completed all stations successfully
- ❌ **FAILED** (Red): Panel failed inspection or has issues

**Where to Check Status:**
1. Open Barcode Management for the MO
2. Look at the statistics cards at the top
3. Use the status filter dropdown to see specific statuses
4. Check the table for individual barcode details

## For Station Operators

### What Happens When You Scan a Barcode

1. **First Scan:**
   - System checks if barcode exists
   - Validates that MO is not in DRAFT status
   - Creates panel record
   - Links barcode to panel
   - Updates status to SCANNED
   - Records timestamp and station

2. **Subsequent Scans:**
   - System recognizes existing panel
   - Updates workflow status
   - Tracks panel through stations
   - All changes logged automatically

### If You See: "Cannot scan barcode from draft manufacturing order"

**What it means:** The manufacturing order is not yet activated.

**What to do:** Contact an administrator to activate the manufacturing order.

**Why:** This prevents production errors from starting work on orders that aren't ready.

## For QC Managers

### How to Review Barcode Operations

1. Navigate to **Admin Panel → Barcode Audit Log**
2. Use filters to narrow down:
   - **By MO:** Enter MO ID to see all operations for that order
   - **By Barcode:** Search for specific barcode
   - **By Action:** Filter CREATE, UPDATE, DELETE, SCAN, or STATUS_CHANGE
   - **By User:** See who performed operations
   - **By Station:** See operations at specific stations
   - **By Date:** Review operations in a time range

3. Review the audit entries:
   - **Timestamp:** When operation occurred
   - **Barcode:** Which barcode was affected
   - **MO:** Which manufacturing order
   - **Action:** What was done
   - **Summary:** Description of changes
   - **Performed By:** Who did it
   - **Station:** Where it happened

4. Export for compliance:
   - Apply desired filters
   - Click **"Export CSV"**
   - Save file for records/audits

## Common Tasks

### Check How Many Barcodes Have Been Generated

1. Go to Manufacturing Orders
2. Click QR Code icon for the MO
3. Look at the **Total** statistic card

### Check How Many Panels Are Completed

1. Go to Barcode Management for the MO
2. Look at the **Completed** statistic card (green)

### Find All Barcodes in Progress

1. Go to Barcode Management for the MO
2. Use the status filter dropdown
3. Select **"In Progress"**
4. View filtered list

### Search for a Specific Barcode

1. Go to Barcode Management for the MO
2. Use the search box at the top
3. Type part of the barcode number
4. Results filter automatically

### See Who Generated a Barcode

1. Go to Barcode Audit Log
2. Enter the barcode in the filter
3. Select Action = "CREATE"
4. View **"Performed By"** column

## Keyboard Shortcuts

### In Manufacturing Orders
- Click **QR Code icon** to open barcode management

### In Barcode Management
- **Search box:** Type to filter barcodes immediately
- **Status dropdown:** Filter by status
- **Refresh button:** Reload latest data

### In Audit Log
- **Show/Hide Filters:** Toggle filter panel
- **Quick filter:** Type in any field and click Apply

## Troubleshooting

### "Barcode already exists"
**Cause:** You're trying to add a barcode that's already in the system.  
**Solution:** Use the search to find it, or generate a new unique barcode.

### "Cannot delete scanned barcode"
**Cause:** Barcode has been used in production (status ≠ GENERATED).  
**Solution:** Scanned barcodes cannot be deleted for audit trail integrity.

### "Failed to generate barcodes"
**Possible causes:**
- Trying to generate more than remaining quantity
- MO doesn't exist or has issues
- Network/server error

**Solution:** Check MO details, verify quantity, try again.

### Barcode Management Modal Won't Open
**Cause:** May be a loading issue or permission problem.  
**Solution:** Refresh page, verify you're logged in as SYSTEM_ADMIN.

### Audit Log Export Not Working
**Cause:** Large dataset or network timeout.  
**Solution:** Apply more specific filters to reduce dataset size, try again.

## Best Practices

1. **Generate Barcodes in Batches:**
   - Generate 50-100 at a time rather than all at once
   - Easier to manage and track

2. **Use Notes Field:**
   - Add context when manually adding barcodes
   - Note any special circumstances

3. **Regular Audit Reviews:**
   - Export audit log weekly for compliance
   - Review for unusual patterns

4. **Delete Unused Barcodes Promptly:**
   - If you generated too many, delete extras immediately
   - Prevents confusion in production

5. **Activate MOs Before Production:**
   - Change status from DRAFT to ACTIVE
   - Prevents scan errors at stations

## Quick Reference: Barcode Format

```
Format: CRSYYFBPP####

C R S  2 5  W  T  3 6  0 0 0 1
│ │ │  │ │  │  │  │ │  └─── Sequence (0001-9999)
│ │ │  │ │  │  │  └───────── Panel Type (36, 40, 60, 72, 144)
│ │ │  │ │  │  └──────────── Backsheet (T, W, B, G, C)
│ │ │  │ │  └─────────────── Frame (W, B, S)
│ │ │  └──────────────────── Year (25 = 2025)
└─────────────────────────── Company Code (CRS = Crossroads Solar)
```

### Frame Types
- W = White
- B = Black
- S = Silver

### Backsheet Types
- T = Tedlar (White)
- W = White
- B = Black
- G = Glass (bifacial)
- C = Clear

### Panel Types
- 36 = 36-cell (300W)
- 40 = 40-cell (320W)
- 60 = 60-cell (350W)
- 72 = 72-cell (400W)
- 144 = 144-cell (500W)

---

**Need Help?** Contact your System Administrator or refer to the full documentation in `MO_BARCODE_MANAGEMENT_IMPLEMENTATION.md`
