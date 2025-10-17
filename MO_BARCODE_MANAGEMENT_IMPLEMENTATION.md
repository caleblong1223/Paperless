# MO Barcode Management System - Implementation Guide

## Overview

This document describes the implementation of the Manufacturing Order (MO) barcode management system, which allows:

1. **Automatic barcode generation** when MOs are created
2. **Manual barcode management** (Add/Edit/Delete) by admins
3. **Barcode status tracking** throughout the production workflow
4. **Draft MO validation** to prevent scanning barcodes from draft orders
5. **Comprehensive audit logging** for all barcode operations

## Database Schema

### Tables Created (Migration 020)

#### 1. `mo_barcodes` Table
Tracks individual barcodes associated with manufacturing orders.

**Columns:**
- `id` (UUID) - Primary key
- `barcode` (VARCHAR) - Unique barcode string (format: CRSYYFBPP####)
- `mo_id` (INTEGER) - FK to manufacturing_orders
- `panel_type`, `frame_type`, `backsheet_type` - Specifications from barcode
- `year_code`, `sequence_number` - Barcode components
- `status` - Current status (GENERATED, SCANNED, IN_PROGRESS, COMPLETED, FAILED, DELETED)
- `panel_id` (UUID) - FK to panels (NULL until scanned)
- `generation_method` - AUTO (bulk) or MANUAL
- `created_at`, `updated_at`, `deleted_at` - Timestamps
- `first_scanned_at` - When first scanned at any station
- `created_by`, `deleted_by` - User tracking
- `notes` - Additional information

**Key Features:**
- Soft delete support (`deleted_at`)
- Automatic audit logging via triggers
- Unique constraint on barcode
- Composite index for MO + sequence number

#### 2. `barcode_audit_log` Table
Complete audit trail for all barcode operations.

**Columns:**
- `id` (BIGSERIAL) - Primary key
- `barcode`, `mo_id`, `barcode_id` - References
- `action` - Type of action (GENERATED, ADDED, UPDATED, DELETED, SCANNED, STATUS_CHANGED)
- `action_category` - ADMIN_ACTION, SYSTEM_ACTION, STATION_SCAN
- `previous_values`, `new_values` - JSONB before/after state
- `changes_summary` - Human-readable description
- `performed_by`, `performed_at` - Who and when
- `ip_address`, `user_agent` - Request context
- `station_id` - If action was at a station
- `metadata` - Additional JSONB data

**Key Features:**
- Automatic population via triggers
- Full history of all changes
- Supports filtering and reporting

### Database Functions

#### `parse_barcode_components(TEXT)`
Extracts all components from a barcode string.

**Returns:**
- `year_code` (VARCHAR(2))
- `frame_code`, `backsheet_code`, `panel_code` (CHAR/VARCHAR)
- `sequence_number` (INTEGER)
- `panel_type`, `frame_type`, `backsheet_type` (ENUMs)

**Example:**
```sql
SELECT * FROM parse_barcode_components('CRS25WT36001');
-- Returns: year_code='25', frame_type='SILVER', backsheet_type='TRANSPARENT', 
--          panel_type='TYPE_36', sequence_number=1
```

#### `log_barcode_audit()`
Trigger function that automatically logs all changes to `mo_barcodes`.

**Triggers on:**
- INSERT - Logs as GENERATED or ADDED
- UPDATE - Logs as STATUS_CHANGED, SCANNED, UPDATED, or DELETED
- DELETE - Logs as HARD_DELETED (rare)

## Backend Services

### BarcodeGenerationService

Located: `backend/services/barcodeGenerationService.js`

#### Key Methods

##### 1. `generateBarcodesForMO(moId, quantity, userId)`
Bulk generates barcodes for an MO.

**Parameters:**
- `moId` - Manufacturing order ID
- `quantity` - Number of barcodes to generate (1-9999)
- `userId` - Admin user performing the action

**Process:**
1. Validates MO exists and has required parameters
2. Checks sequence number won't exceed 9999
3. Generates barcodes in format: `CRSYYFBPP####`
4. Inserts all barcodes in a single transaction
5. Updates MO's `next_sequence_number`
6. Logs bulk generation in audit log

**Returns:**
```javascript
{
  moId: 1,
  moOrderNumber: "MO-2025-001",
  quantity: 100,
  barcodes: [...], // Array of created barcode records
  startSequence: 1,
  endSequence: 100,
  totalBarcodes: 100
}
```

**Barcode Format Breakdown:**
```
CRS 25 W T 36 0001
│   │  │ │ │  │
│   │  │ │ │  └─ Sequence number (0001-9999)
│   │  │ │ └─── Panel type (36, 40, 60, 72, 144)
│   │  │ └───── Backsheet (T=Transparent, W=White, B=Black)
│   │  └─────── Frame (W=Silver, B=Black)
│   └────────── Year code (YY format)
└────────────── Company prefix
```

##### 2. `addManualBarcode(moId, barcodeString, userId, notes)`
Manually adds a single barcode to an MO.

**Validation:**
- Barcode format must be valid
- Barcode specifications must match MO
- Barcode must not already exist
- MO must exist

**Use Cases:**
- Adding special/reserved barcodes
- Replacing damaged barcode labels
- Manual data entry

##### 3. `updateBarcode(barcodeId, updates, userId)`
Updates barcode information.

**Allowed Updates:**
- `notes` - Add/update notes
- `status` - Change status manually

**Restrictions:**
- Cannot update barcode string itself
- Cannot update if barcode is deleted

##### 4. `deleteBarcode(barcodeId, userId, reason)`
Soft deletes a barcode.

**Restrictions:**
- Cannot delete if already scanned/linked to panel
- Can only delete GENERATED status barcodes
- Sets `deleted_at` timestamp (soft delete)

##### 5. `getBarcodesForMO(moId, options)`
Retrieves barcodes for an MO with filtering.

**Options:**
- `includeDeleted` - Include soft-deleted barcodes
- `status` - Filter by status
- `limit`, `offset` - Pagination

**Returns:**
```javascript
{
  barcodes: [...], // Array of barcode records
  total: 100,
  limit: 50,
  offset: 0
}
```

## Barcode Statuses

| Status | Description | Can Delete? | Can Scan? |
|--------|-------------|-------------|-----------|
| `GENERATED` | Created but not scanned | ✅ Yes | ✅ Yes |
| `SCANNED` | Scanned at a station | ❌ No | ❌ No |
| `IN_PROGRESS` | Panel in production | ❌ No | ❌ No |
| `COMPLETED` | Panel finished | ❌ No | ❌ No |
| `FAILED` | Panel failed QC | ❌ No | ❌ No |
| `DELETED` | Soft deleted | N/A | ❌ No |

## Workflow

### 1. MO Creation with Barcode Generation

```javascript
// When MO is created
POST /api/v1/manufacturing-orders
{
  "order_number": "MO-2025-001",
  "panel_type": "TYPE_36",
  "frame_type": "SILVER",
  "backsheet_type": "TRANSPARENT",
  "year_code": "25",
  "target_quantity": 100,
  ...
}

// Automatically triggers (or manually call):
barcodeGenerationService.generateBarcodesForMO(moId, 100, userId);

// Creates 100 barcodes:
// CRS25WT360001
// CRS25WT360002
// ...
// CRS25WT360100
```

### 2. Admin Views Barcodes

```javascript
// In MO Management page
GET /api/v1/manufacturing-orders/:id/barcodes

// Returns list of all barcodes with:
// - Barcode string
// - Status
// - Current station (if scanned)
// - Scan timestamp
// - Associated panel (if any)
```

### 3. Station Scanning

```javascript
// At Station 1 (Assembly)
POST /api/v1/stations/1/scan
{
  "barcode": "CRS25WT360001"
}

// Backend validates:
// 1. Barcode exists in mo_barcodes
// 2. Gets associated MO
// 3. Checks MO status !== 'DRAFT'
//    - If DRAFT: Reject with error "Please contact administrator"
// 4. Creates panel record
// 5. Links barcode to panel
// 6. Updates barcode status to 'SCANNED'
// 7. Logs in audit trail
```

### 4. Draft MO Validation

```javascript
// Prevent scanning barcodes from draft MOs
if (mo.status === 'DRAFT') {
  throw new ValidationError(
    'Cannot scan barcode from draft manufacturing order. ' +
    'Please contact an administrator to activate the order.',
    {
      barcode: scannedBarcode,
      moId: mo.id,
      moOrderNumber: mo.order_number,
      moStatus: mo.status
    }
  );
}
```

### 5. Audit Log Query

```javascript
// View all barcode actions
GET /api/v1/barcode-audit?mo_id=1&action=SCANNED&date_from=2025-10-01

// Filter options:
// - mo_id - Filter by MO
// - barcode - Filter by specific barcode
// - action - Type of action
// - action_category - Category
// - performed_by - User ID
// - date_from, date_to - Date range
// - station_id - Station filter
```

## Implementation Status

### ✅ Completed (Phase 1)

- [x] Database migration with `mo_barcodes` and `barcode_audit_log` tables
- [x] Automatic audit logging via triggers
- [x] Barcode parsing functions
- [x] BarcodeGenerationService with all CRUD operations
- [x] Soft delete support
- [x] Comprehensive error handling

### 🔄 In Progress (Phase 2)

- [ ] API endpoints for barcode operations
- [ ] MO Management UI for barcode list
- [ ] Add/Edit/Delete barcode modals
- [ ] Station scanning integration
- [ ] Draft MO validation in scanning
- [ ] Barcode audit log page with filters

### 📋 Pending (Phase 3)

- [ ] Barcode printing integration
- [ ] Bulk barcode export (CSV/Excel)
- [ ] Barcode status dashboard
- [ ] Advanced filtering and search
- [ ] Real-time barcode status updates

## Next Steps

1. **Create API Endpoints** (`backend/routes/barcodeManagement.js`)
   - `GET /api/v1/manufacturing-orders/:id/barcodes`
   - `POST /api/v1/manufacturing-orders/:id/barcodes/generate`
   - `POST /api/v1/manufacturing-orders/:id/barcodes`
   - `PUT /api/v1/barcodes/:id`
   - `DELETE /api/v1/barcodes/:id`
   - `GET /api/v1/barcode-audit`

2. **Update Station Scanning** (`backend/routes/barcode.js`)
   - Add MO association check
   - Add draft MO validation
   - Link barcode to panel on scan
   - Update barcode status

3. **Create Frontend UI** (`frontend/src/pages/MOManagement.tsx`)
   - Barcode list component
   - Add/Edit/Delete modals
   - Status indicators
   - Filter and search

4. **Create Audit Page** (`frontend/src/pages/BarcodeAuditLog.tsx`)
   - Audit log table
   - Advanced filters
   - Export functionality

## API Response Examples

### Get Barcodes for MO
```json
{
  "success": true,
  "data": {
    "barcodes": [
      {
        "id": "uuid-1",
        "barcode": "CRS25WT360001",
        "status": "IN_PROGRESS",
        "panel_id": "panel-uuid-1",
        "current_station_id": 2,
        "panel_status": "AT_STATION_2",
        "generation_method": "AUTO",
        "created_at": "2025-10-15T10:00:00Z",
        "first_scanned_at": "2025-10-15T11:30:00Z"
      }
    ],
    "total": 100,
    "limit": 50,
    "offset": 0
  }
}
```

### Generate Barcodes
```json
{
  "success": true,
  "data": {
    "moId": 1,
    "moOrderNumber": "MO-2025-001",
    "quantity": 100,
    "startSequence": 1,
    "endSequence": 100,
    "totalBarcodes": 100
  },
  "message": "100 barcodes generated successfully"
}
```

### Barcode Audit Log
```json
{
  "success": true,
  "data": {
    "logs": [
      {
        "id": 1,
        "barcode": "CRS25WT360001",
        "mo_id": 1,
        "action": "SCANNED",
        "action_category": "STATION_SCAN",
        "changes_summary": "Barcode scanned and linked to panel abc-123",
        "performed_by": "user-uuid",
        "performed_at": "2025-10-15T11:30:00Z",
        "station_id": 1,
        "metadata": {
          "panel_id": "abc-123",
          "previous_status": "GENERATED"
        }
      }
    ],
    "total": 250,
    "limit": 50,
    "offset": 0
  }
}
```

## Error Handling

### Validation Errors

```javascript
// Invalid barcode format
{
  "error": "Invalid barcode format. Expected: CRSYYFBPP####",
  "code": "VALIDATION_ERROR",
  "field": "barcode",
  "value": "INVALID123"
}

// Barcode specifications don't match MO
{
  "error": "Barcode specifications do not match MO",
  "code": "VALIDATION_ERROR",
  "mismatches": ["panel_type", "frame_type"],
  "barcodeSpecs": {...},
  "moSpecs": {...}
}

// Draft MO scanning attempt
{
  "error": "Cannot scan barcode from draft manufacturing order. Please contact an administrator to activate the order.",
  "code": "VALIDATION_ERROR",
  "barcode": "CRS25WT360001",
  "moId": 1,
  "moOrderNumber": "MO-2025-001",
  "moStatus": "DRAFT"
}

// Cannot delete scanned barcode
{
  "error": "Cannot delete barcode that has been scanned and linked to a panel",
  "code": "VALIDATION_ERROR",
  "barcodeId": "uuid",
  "panelId": "panel-uuid",
  "status": "IN_PROGRESS"
}
```

## Security Considerations

1. **Access Control**
   - Only SYSTEM_ADMIN can generate/add/edit/delete barcodes
   - All users can view barcodes for their assigned MOs
   - Audit log visible to admins and QC managers

2. **Audit Trail**
   - Every barcode operation is logged
   - Includes user, timestamp, IP address
   - Cannot be deleted (immutable log)

3. **Soft Delete**
   - Barcodes are soft deleted, not hard deleted
   - Preserves audit trail
   - Can track deletion reasons

## Testing Checklist

- [ ] Generate 100 barcodes for an MO
- [ ] Verify sequence numbers are sequential
- [ ] Verify barcode format is correct
- [ ] Add manual barcode with matching specs
- [ ] Try to add barcode with mismatched specs (should fail)
- [ ] Update barcode notes
- [ ] Delete unused barcode
- [ ] Try to delete scanned barcode (should fail)
- [ ] Scan barcode from active MO (should succeed)
- [ ] Scan barcode from draft MO (should fail)
- [ ] View barcode list in MO management
- [ ] View audit log with filters
- [ ] Export audit log

## Files Created/Modified

### New Files
1. `database/migrations/020_create_mo_barcode_management_tables.sql`
2. `backend/services/barcodeGenerationService.js`

### To Be Created
3. `backend/routes/barcodeManagement.js`
4. `backend/controllers/barcodeManagementController.js`
5. `frontend/src/pages/BarcodeAuditLog.tsx`
6. `frontend/src/components/BarcodeListView.tsx`
7. `frontend/src/components/BarcodeManagementModal.tsx`

### To Be Modified
8. `backend/routes/barcode.js` - Add MO association and draft validation
9. `backend/routes/manufacturing-orders.js` - Add barcode generation on MO creation
10. `frontend/src/pages/MOManagement.tsx` - Add barcode list tab

