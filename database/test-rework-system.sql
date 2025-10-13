-- Test Script for Rework Flow Management System
-- Solar Panel Production Tracking System
-- Tests all four tables, triggers, and views

\echo '========================================='
\echo 'Rework System Integration Test Suite'
\echo '========================================='
\echo ''

-- Test 1: Verify all tables exist
\echo 'Test 1: Checking table existence...'
SELECT 
    CASE 
        WHEN EXISTS (SELECT 1 FROM pg_tables WHERE tablename = 'failure_reasons') THEN '✓ failure_reasons'
        ELSE '✗ failure_reasons MISSING'
    END as table_check
UNION ALL
SELECT 
    CASE 
        WHEN EXISTS (SELECT 1 FROM pg_tables WHERE tablename = 'rework_queue') THEN '✓ rework_queue'
        ELSE '✗ rework_queue MISSING'
    END
UNION ALL
SELECT 
    CASE 
        WHEN EXISTS (SELECT 1 FROM pg_tables WHERE tablename = 'panel_process_cycles') THEN '✓ panel_process_cycles'
        ELSE '✗ panel_process_cycles MISSING'
    END
UNION ALL
SELECT 
    CASE 
        WHEN EXISTS (SELECT 1 FROM pg_tables WHERE tablename = 'rework_actions') THEN '✓ rework_actions'
        ELSE '✗ rework_actions MISSING'
    END;

\echo ''
\echo 'Test 2: Checking view existence...'
SELECT 
    CASE 
        WHEN EXISTS (SELECT 1 FROM pg_views WHERE viewname = 'v_active_rework_queue') THEN '✓ v_active_rework_queue'
        ELSE '✗ v_active_rework_queue MISSING'
    END as view_check
UNION ALL
SELECT 
    CASE 
        WHEN EXISTS (SELECT 1 FROM pg_views WHERE viewname = 'v_panel_rework_history') THEN '✓ v_panel_rework_history'
        ELSE '✗ v_panel_rework_history MISSING'
    END
UNION ALL
SELECT 
    CASE 
        WHEN EXISTS (SELECT 1 FROM pg_views WHERE viewname = 'v_rework_performance_metrics') THEN '✓ v_rework_performance_metrics'
        ELSE '✗ v_rework_performance_metrics MISSING'
    END;

\echo ''
\echo 'Test 3: Verifying failure reasons seed data...'
SELECT 
    COUNT(*) as total_failure_codes,
    COUNT(CASE WHEN category = 'COSMETIC' THEN 1 END) as cosmetic,
    COUNT(CASE WHEN category = 'FUNCTIONAL' THEN 1 END) as functional,
    COUNT(CASE WHEN category = 'ELECTRICAL' THEN 1 END) as electrical,
    COUNT(CASE WHEN category = 'STRUCTURAL' THEN 1 END) as structural
FROM failure_reasons;

\echo ''
\echo 'Test 4: Testing rework queue insertion...'
-- Get a sample panel and user for testing
DO $$
DECLARE
    test_panel_id UUID;
    test_user_id UUID;
    test_station_id INTEGER;
    test_inspection_id UUID;
BEGIN
    -- Get first panel
    SELECT id INTO test_panel_id FROM panels LIMIT 1;
    
    -- Get first user
    SELECT id INTO test_user_id FROM users LIMIT 1;
    
    -- Get station 3
    SELECT id INTO test_station_id FROM stations WHERE id = 3 LIMIT 1;
    
    -- Create test inspection
    INSERT INTO inspections (
        panel_id, station_id, inspector_id,
        inspection_type, overall_result,
        criteria_results, notes
    ) VALUES (
        test_panel_id, test_station_id, test_user_id,
        'NORMAL', FALSE,
        '{"visual": "FAIL", "dimensions": "PASS"}'::jsonb,
        'Test inspection for rework system'
    ) RETURNING id INTO test_inspection_id;
    
    -- Insert test rework queue entry
    INSERT INTO rework_queue (
        panel_id,
        failure_station_id,
        failure_reason_code,
        failure_category,
        severity,
        priority,
        re_entry_station_id,
        inspection_id,
        status
    ) VALUES (
        test_panel_id,
        test_station_id,
        'COSMETIC_SCRATCH',
        'COSMETIC',
        'MINOR',
        7,
        4, -- Re-enter at station 4
        test_inspection_id,
        'QUEUED'
    );
    
    RAISE NOTICE 'Test rework queue entry created successfully';
    RAISE NOTICE 'Panel ID: %', test_panel_id;
    RAISE NOTICE 'Inspection ID: %', test_inspection_id;
END $$;

\echo ''
\echo 'Test 5: Verifying rework queue...'
SELECT 
    rq.id,
    rq.failure_reason_code,
    rq.priority,
    rq.status,
    fr.description,
    fr.typical_rework_time_minutes
FROM rework_queue rq
JOIN failure_reasons fr ON rq.failure_reason_code = fr.code
LIMIT 5;

\echo ''
\echo 'Test 6: Testing process cycle creation...'
DO $$
DECLARE
    test_panel_id UUID;
    test_user_id UUID;
BEGIN
    -- Get first panel
    SELECT id INTO test_panel_id FROM panels LIMIT 1;
    SELECT id INTO test_user_id FROM users LIMIT 1;
    
    -- Create initial process cycle
    INSERT INTO panel_process_cycles (
        panel_id,
        cycle_number,
        cycle_type,
        cycle_status,
        stations_visited
    ) VALUES (
        test_panel_id,
        1,
        'INITIAL',
        'IN_PROGRESS',
        '[{"station_id": 1, "station_name": "Station 1", "entered_at": "2025-10-09T10:00:00", "operator_id": "' || test_user_id || '"}]'::jsonb
    );
    
    RAISE NOTICE 'Test process cycle created successfully';
END $$;

\echo ''
\echo 'Test 7: Verifying process cycles...'
SELECT 
    id,
    panel_id,
    cycle_number,
    cycle_type,
    cycle_status,
    started_at
FROM panel_process_cycles
LIMIT 5;

\echo ''
\echo 'Test 8: Testing rework action logging...'
DO $$
DECLARE
    test_cycle_id INTEGER;
    test_queue_id INTEGER;
    test_panel_id UUID;
    test_user_id UUID;
BEGIN
    -- Get test data
    SELECT id, panel_id INTO test_cycle_id, test_panel_id FROM panel_process_cycles LIMIT 1;
    SELECT id INTO test_queue_id FROM rework_queue LIMIT 1;
    SELECT id INTO test_user_id FROM users LIMIT 1;
    
    -- Log rework action
    INSERT INTO rework_actions (
        process_cycle_id,
        rework_queue_id,
        panel_id,
        action_type,
        action_description,
        performed_by,
        parts_used,
        verification_result
    ) VALUES (
        test_cycle_id,
        test_queue_id,
        test_panel_id,
        'REPAIR',
        'Buffed out surface scratch, applied protective coating',
        test_user_id,
        '[{"part_number": "BUFF-001", "description": "Buffing compound", "quantity": 1, "unit_cost": 5.50}]'::jsonb,
        'PASS'
    );
    
    RAISE NOTICE 'Test rework action logged successfully';
END $$;

\echo ''
\echo 'Test 9: Verifying rework actions...'
SELECT 
    id,
    action_type,
    action_description,
    verification_result,
    created_at
FROM rework_actions
LIMIT 5;

\echo ''
\echo 'Test 10: Testing active rework queue view...'
SELECT 
    barcode,
    failure_description,
    priority_category,
    ROUND(hours_in_queue::numeric, 2) as hours_queued,
    status
FROM v_active_rework_queue
LIMIT 5;

\echo ''
\echo 'Test 11: Testing panel rework history view...'
SELECT 
    barcode,
    panel_type,
    total_cycles,
    rework_count,
    ever_passed_first_time
FROM v_panel_rework_history
LIMIT 5;

\echo ''
\echo 'Test 12: Testing trigger - failure reason count...'
SELECT 
    code,
    description,
    occurrence_count,
    CASE 
        WHEN occurrence_count > 0 THEN '✓ Trigger working'
        ELSE '? No occurrences yet'
    END as trigger_status
FROM failure_reasons
WHERE code = 'COSMETIC_SCRATCH';

\echo ''
\echo 'Test 13: Testing rework queue priority escalation...'
-- Insert an aged rework item to test priority escalation
DO $$
DECLARE
    test_panel_id UUID;
    test_user_id UUID;
    test_inspection_id UUID;
BEGIN
    SELECT id INTO test_panel_id FROM panels LIMIT 1 OFFSET 1;
    SELECT id INTO test_user_id FROM users LIMIT 1;
    
    -- Create inspection for aged item
    INSERT INTO inspections (
        panel_id, station_id, inspector_id,
        inspection_type, overall_result,
        criteria_results
    ) VALUES (
        test_panel_id, 3, test_user_id,
        'NORMAL', FALSE,
        '{}'::jsonb
    ) RETURNING id INTO test_inspection_id;
    
    -- Insert with old timestamp (simulating aged item)
    INSERT INTO rework_queue (
        panel_id, failure_station_id, failure_reason_code,
        failure_category, severity, priority, re_entry_station_id,
        inspection_id, queued_at
    ) VALUES (
        test_panel_id, 2, 'FUNC_LOW_OUTPUT',
        'FUNCTIONAL', 'MAJOR', 6, 3,
        test_inspection_id, NOW() - INTERVAL '30 hours'
    );
    
    RAISE NOTICE 'Aged rework item created for escalation test';
END $$;

SELECT 
    failure_reason_code,
    priority,
    ROUND(EXTRACT(EPOCH FROM (CURRENT_TIMESTAMP - queued_at)) / 3600, 1) as hours_queued,
    CASE 
        WHEN EXTRACT(EPOCH FROM (CURRENT_TIMESTAMP - queued_at)) / 3600 > 24 THEN '✓ Should escalate'
        ELSE 'Not aged enough'
    END as escalation_status
FROM rework_queue
WHERE failure_category = 'FUNCTIONAL'
LIMIT 1;

\echo ''
\echo 'Test 14: Testing foreign key relationships...'
SELECT 
    tc.table_name, 
    kcu.column_name,
    ccu.table_name AS foreign_table_name,
    ccu.column_name AS foreign_column_name
FROM information_schema.table_constraints AS tc
JOIN information_schema.key_column_usage AS kcu
    ON tc.constraint_name = kcu.constraint_name
    AND tc.table_schema = kcu.table_schema
JOIN information_schema.constraint_column_usage AS ccu
    ON ccu.constraint_name = tc.constraint_name
    AND ccu.table_schema = tc.table_schema
WHERE tc.constraint_type = 'FOREIGN KEY'
    AND tc.table_name IN ('rework_queue', 'panel_process_cycles', 'rework_actions')
ORDER BY tc.table_name, kcu.ordinal_position;

\echo ''
\echo '========================================='
\echo 'Rework System Test Complete!'
\echo '========================================='
\echo 'Summary:'
SELECT 
    (SELECT COUNT(*) FROM failure_reasons) as failure_codes,
    (SELECT COUNT(*) FROM rework_queue) as queue_items,
    (SELECT COUNT(*) FROM panel_process_cycles) as process_cycles,
    (SELECT COUNT(*) FROM rework_actions) as rework_actions;

