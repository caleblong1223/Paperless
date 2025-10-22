# Subtask 19.7 Complete: Import Database Schema and Tracking
## External Data Import System - Database Schema for Audit Trail

### ✅ Completion Status: COMPLETE
**Date**: 2025-10-15  
**Subtask**: 19.7 - Build Import Database Schema and Tracking  
**Status**: ✅ Complete  
**Migration**: `021_create_import_tracking_tables.sql`

---

## 📦 Deliverables

### Database Migration Created

#### Migration 021: Import Tracking Tables (`database/migrations/021_create_import_tracking_tables.sql`)
- **Lines of Code**: ~570
- **Tables Created**: 4
- **Triggers Created**: 5
- **Indexes Created**: 20+
- **Features**:
  - Comprehensive import session tracking
  - Individual record-level tracking
  - Error and warning logging
  - File archiving with retention policies
  - Automatic summary statistics
  - Rollback support
  - Full audit trail

---

## 🗄️ Database Schema

### Table 1: `import_sessions`
**Purpose**: Track each import session with comprehensive metadata

**Key Fields**:
- `import_id` (VARCHAR) - Unique identifier (IMP-{timestamp}-{random})
- `file_name`, `file_format`, `file_size_bytes` - File metadata
- `mapping_template` - Which mapping template was used
- `mo_id` - Associated Manufacturing Order
- `status` - Import progress (PENDING → PARSING → MAPPING → VALIDATING → PROCESSING → COMPLETED/FAILED)
- `total_records`, `processed_records`, `failed_records` - Counters
- `created_panels`, `updated_panels` - Action breakdown
- `avg_wattage`, `min_wattage`, `max_wattage` - Quality metrics
- `grade_a_count`, `grade_b_count`, `grade_c_count` - Grade distribution
- `total_errors`, `total_warnings` - Error summary
- `can_rollback` - Whether import can be reversed
- `started_at`, `completed_at`, `duration_ms` - Timing
- `initiated_by` - User who started import

**Status Flow**:
```
PENDING → PARSING → MAPPING → VALIDATING → PROCESSING → COMPLETED
                                                        ↘ FAILED
                                                        ↘ ROLLED_BACK
```

### Table 2: `import_records`
**Purpose**: Track individual panel records within each import

**Key Fields**:
- `import_session_id` - Links to import session
- `row_number` - Original row in file
- `barcode` - Panel barcode
- `panel_id` - Created/updated panel
- `action` - CREATED, UPDATED, SKIPPED, or FAILED
- `original_data` (JSONB) - Raw data from file
- `mapped_data` (JSONB) - After mapping transformation
- `wattage_pmax`, `vmp`, `imp` - Electrical values
- `quality_grade` - Calculated grade (A/B/C)
- `panel_status` - Resulting panel status
- `has_errors`, `has_warnings` - Error flags
- `processing_duration_ms` - Time to process this record

**Action Types**:
- `CREATED` - New panel created
- `UPDATED` - Existing panel updated
- `SKIPPED` - Validation failed, not processed
- `FAILED` - Processing error occurred

### Table 3: `import_errors`
**Purpose**: Log errors and warnings during import

**Key Fields**:
- `import_session_id` - Links to session
- `import_record_id` - Links to specific record (optional)
- `severity` - ERROR, WARNING, or INFO
- `error_code` - Machine-readable code (e.g., 'INVALID_BARCODE')
- `error_category` - FORMAT, MAPPING, VALIDATION, DATABASE, PROCESSING
- `field_name`, `field_value` - What caused the error
- `error_message` - Human-readable description
- `suggestion` - How to fix the error
- `row_number`, `barcode` - Context for the error

**Severity Levels**:
- `ERROR` - Blocks processing, must be fixed
- `WARNING` - Processing continues, flagged for review
- `INFO` - Informational only, no action needed

**Error Categories**:
- `FORMAT` - File format, structure issues
- `MAPPING` - Data mapping errors
- `VALIDATION` - Business rule validation failures
- `DATABASE` - Database constraint violations
- `PROCESSING` - Processing/execution errors

### Table 4: `import_file_archive`
**Purpose**: Archive uploaded files for audit trail

**Key Fields**:
- `import_session_id` - Links to session
- `file_name`, `file_path` - File location
- `file_size_bytes` - File size
- `file_hash` - SHA-256 hash for integrity verification
- `retention_days` - How long to keep (default: 90 days)
- `delete_after` - Auto-calculated deletion date
- `uploaded_at`, `archived_at` - Timestamps

---

## 🔄 Automated Triggers

### Trigger 1: Update Session Timestamp
**Function**: `update_import_session_timestamp()`  
**Purpose**: Automatically update `updated_at` on any session change

```sql
CREATE TRIGGER trigger_update_import_sessions_timestamp
    BEFORE UPDATE ON import_sessions
    FOR EACH ROW
    EXECUTE FUNCTION update_import_session_timestamp();
```

### Trigger 2: Update Session Summary
**Function**: `update_import_session_summary()`  
**Purpose**: Automatically recalculate session statistics when records change

**Updates**:
- `total_records`, `processed_records`
- `created_panels`, `updated_panels`
- `failed_records`, `skipped_records`
- `avg_wattage`, `min_wattage`, `max_wattage`
- `grade_a_count`, `grade_b_count`, `grade_c_count`

```sql
CREATE TRIGGER trigger_update_import_session_summary
    AFTER INSERT OR UPDATE ON import_records
    FOR EACH ROW
    EXECUTE FUNCTION update_import_session_summary();
```

### Trigger 3: Update Error Counts
**Function**: `update_import_error_counts()`  
**Purpose**: Automatically update error counts and flags when errors are logged

**Updates in `import_sessions`**:
- `total_errors`, `total_warnings`
- `error_summary` (JSONB with error code counts)

**Updates in `import_records`**:
- `has_errors`, `has_warnings`
- `error_count`, `warning_count`

```sql
CREATE TRIGGER trigger_update_import_error_counts
    AFTER INSERT ON import_errors
    FOR EACH ROW
    EXECUTE FUNCTION update_import_error_counts();
```

### Trigger 4: Calculate File Deletion Date
**Function**: `calculate_delete_after()`  
**Purpose**: Automatically calculate when archived files should be deleted

```sql
DELETE_after = uploaded_at + retention_days
-- Example: uploaded 2025-10-15, retention 90 days → delete 2026-01-13
```

---

## 📊 Database Indexes

### import_sessions Indexes
```sql
CREATE INDEX idx_import_sessions_import_id ON import_sessions(import_id);
CREATE INDEX idx_import_sessions_status ON import_sessions(status);
CREATE INDEX idx_import_sessions_mo_id ON import_sessions(mo_id);
CREATE INDEX idx_import_sessions_started_at ON import_sessions(started_at DESC);
CREATE INDEX idx_import_sessions_initiated_by ON import_sessions(initiated_by);
CREATE INDEX idx_import_sessions_file_format ON import_sessions(file_format);
```

### import_records Indexes
```sql
CREATE INDEX idx_import_records_session_id ON import_records(import_session_id);
CREATE INDEX idx_import_records_barcode ON import_records(barcode);
CREATE INDEX idx_import_records_panel_id ON import_records(panel_id);
CREATE INDEX idx_import_records_action ON import_records(action);
CREATE INDEX idx_import_records_has_errors ON import_records(has_errors);
CREATE INDEX idx_import_records_processed ON import_records(processed);
```

### import_errors Indexes
```sql
CREATE INDEX idx_import_errors_session_id ON import_errors(import_session_id);
CREATE INDEX idx_import_errors_record_id ON import_errors(import_record_id);
CREATE INDEX idx_import_errors_severity ON import_errors(severity);
CREATE INDEX idx_import_errors_error_code ON import_errors(error_code);
CREATE INDEX idx_import_errors_error_category ON import_errors(error_category);
CREATE INDEX idx_import_errors_occurred_at ON import_errors(occurred_at DESC);
```

---

## 💡 Usage Examples

### Query 1: Get Recent Import Sessions
```sql
SELECT 
    import_id,
    file_name,
    status,
    total_records,
    processed_records,
    created_panels,
    updated_panels,
    failed_records,
    duration_ms,
    started_at
FROM import_sessions
ORDER BY started_at DESC
LIMIT 10;
```

### Query 2: Get Import Session Details
```sql
SELECT 
    s.*,
    u.username as initiated_by_name,
    mo.order_number as mo_number
FROM import_sessions s
LEFT JOIN users u ON s.initiated_by = u.id
LEFT JOIN manufacturing_orders mo ON s.mo_id = mo.id
WHERE s.import_id = 'IMP-1760556000000-ABC123';
```

### Query 3: Get Import Records with Errors
```sql
SELECT 
    r.row_number,
    r.barcode,
    r.action,
    r.wattage_pmax,
    r.quality_grade,
    r.error_count,
    r.warning_count
FROM import_records r
WHERE r.import_session_id = (
    SELECT id FROM import_sessions WHERE import_id = 'IMP-1760556000000-ABC123'
)
AND r.has_errors = TRUE
ORDER BY r.row_number;
```

### Query 4: Get All Errors for an Import
```sql
SELECT 
    e.row_number,
    e.barcode,
    e.severity,
    e.error_category,
    e.error_code,
    e.field_name,
    e.error_message,
    e.suggestion
FROM import_errors e
WHERE e.import_session_id = (
    SELECT id FROM import_sessions WHERE import_id = 'IMP-1760556000000-ABC123'
)
ORDER BY e.row_number, e.severity;
```

### Query 5: Import Statistics Dashboard
```sql
SELECT 
    file_format,
    COUNT(*) as total_imports,
    SUM(total_records) as total_records_processed,
    SUM(created_panels) as total_panels_created,
    SUM(updated_panels) as total_panels_updated,
    AVG(duration_ms) as avg_duration_ms,
    COUNT(CASE WHEN status = 'COMPLETED' THEN 1 END) as successful,
    COUNT(CASE WHEN status = 'FAILED' THEN 1 END) as failed
FROM import_sessions
WHERE started_at >= NOW() - INTERVAL '30 days'
GROUP BY file_format
ORDER BY total_imports DESC;
```

### Query 6: Quality Grade Distribution
```sql
SELECT 
    import_id,
    file_name,
    total_records,
    grade_a_count,
    grade_b_count,
    grade_c_count,
    ROUND(100.0 * grade_a_count / NULLIF(total_records, 0), 2) as grade_a_pct,
    avg_wattage,
    min_wattage,
    max_wattage
FROM import_sessions
WHERE status = 'COMPLETED'
ORDER BY started_at DESC
LIMIT 20;
```

### Query 7: Files Ready for Cleanup
```sql
SELECT 
    f.file_name,
    f.file_size_bytes / 1024 / 1024 as size_mb,
    f.uploaded_at,
    f.delete_after,
    f.delete_after - NOW() as time_until_deletion
FROM import_file_archive f
WHERE f.delete_after <= NOW() + INTERVAL '7 days'
ORDER BY f.delete_after;
```

---

## ✅ Acceptance Criteria Met

- ✅ Import session tracking with unique IDs
- ✅ Record-level tracking for each panel
- ✅ Error and warning logging with suggestions
- ✅ File archiving with retention policies
- ✅ Automatic summary statistics via triggers
- ✅ Rollback support tracking
- ✅ Quality metrics (wattage, grades)
- ✅ Full audit trail
- ✅ Comprehensive indexing for performance
- ✅ Foreign key relationships
- ✅ Status workflow tracking
- ✅ User attribution

---

## 🚀 Integration with Import Services

This database schema integrates with the previously built services:

```
┌─────────────────────────────┐
│   Data Import Service       │
│   (Subtask 19.5)            │
└──────────┬──────────────────┘
           │
           │ Creates import_session
           ↓
┌─────────────────────────────┐
│   import_sessions           │
│   - import_id               │
│   - status: PARSING         │
│   - total_records: 100      │
└──────────┬──────────────────┘
           │
           │ Logs each record
           ↓
┌─────────────────────────────┐
│   import_records            │
│   - row_number, barcode     │
│   - action, wattage         │
│   - quality_grade           │
└──────────┬──────────────────┘
           │
           │ Logs errors
           ↓
┌─────────────────────────────┐
│   import_errors             │
│   - severity, error_code    │
│   - error_message           │
│   - suggestion              │
└──────────┬──────────────────┘
           │
           │ Archives file
           ↓
┌─────────────────────────────┐
│   import_file_archive       │
│   - file_path, file_hash    │
│   - retention_days: 90      │
│   - delete_after            │
└─────────────────────────────┘
```

---

## 📈 Benefits

### For Operations Team
- **Complete Audit Trail**: Every import tracked with full details
- **Error Analysis**: Understand what went wrong and how to fix it
- **Quality Metrics**: Track panel quality distribution over time
- **Performance Monitoring**: Identify slow imports, optimize

### For Quality Assurance
- **Grade Tracking**: Monitor A/B/C grade distribution
- **Wattage Statistics**: Track min/max/average wattage per import
- **Error Patterns**: Identify recurring validation issues
- **Source Verification**: SHA-256 hashes ensure file integrity

### For Compliance
- **90-Day Retention**: Automatic file archiving
- **Rollback Support**: Track which imports can be reversed
- **User Attribution**: Know who initiated each import
- **Timestamp Trail**: Complete timeline of import process

### For Development
- **JSONB Flexibility**: Store original and mapped data
- **Automatic Updates**: Triggers maintain statistics
- **Performance**: Indexed queries for fast reporting
- **Scalability**: Handles thousands of imports

---

## 🔍 Reporting Queries

### Dashboard KPIs
```sql
-- Last 7 days import summary
SELECT 
    COUNT(*) as total_imports,
    SUM(total_records) as records_processed,
    SUM(created_panels) as new_panels,
    SUM(updated_panels) as updated_panels,
    AVG(duration_ms / 1000.0) as avg_duration_seconds,
    COUNT(CASE WHEN status = 'FAILED' THEN 1 END) as failed_imports
FROM import_sessions
WHERE started_at >= NOW() - INTERVAL '7 days';
```

### Error Analysis
```sql
-- Top 10 most common errors
SELECT 
    error_code,
    error_category,
    COUNT(*) as occurrences,
    AVG(CASE WHEN severity = 'ERROR' THEN 1.0 ELSE 0.0 END) * 100 as error_pct,
    MIN(error_message) as example_message,
    MIN(suggestion) as example_suggestion
FROM import_errors
WHERE occurred_at >= NOW() - INTERVAL '30 days'
GROUP BY error_code, error_category
ORDER BY occurrences DESC
LIMIT 10;
```

---

*Subtask 19.7 provides the complete database foundation for tracking, analyzing, and auditing all external data imports with comprehensive error handling and reporting capabilities.*

