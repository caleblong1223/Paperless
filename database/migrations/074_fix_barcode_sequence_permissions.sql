-- Migration 023: Fix permissions for barcode audit sequence and related tables
-- Purpose: Resolve "permission denied for sequence barcode_audit_log_id_seq"
-- Notes: Grants are applied to common app roles used in this project.

-- Ensure the sequence exists before granting
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE c.relkind = 'S' AND c.relname = 'barcode_audit_log_id_seq'
  ) THEN
    -- Grant required privileges on the sequence to typical app roles
    BEGIN
      EXECUTE 'GRANT USAGE, SELECT ON SEQUENCE barcode_audit_log_id_seq TO postgres';
    EXCEPTION WHEN undefined_object THEN NULL; END;
    BEGIN
      EXECUTE 'GRANT USAGE, SELECT ON SEQUENCE barcode_audit_log_id_seq TO solar_panel_user';
    EXCEPTION WHEN undefined_object THEN NULL; END;
    BEGIN
      EXECUTE 'GRANT USAGE, SELECT ON SEQUENCE barcode_audit_log_id_seq TO solaruser';
    EXCEPTION WHEN undefined_object THEN NULL; END;
  END IF;
END
$$;

-- Also grant INSERT on audit table to the same roles (audit rows are inserted by triggers)
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables 
    WHERE table_schema = 'public' AND table_name = 'barcode_audit_log'
  ) THEN
    BEGIN
      EXECUTE 'GRANT INSERT, SELECT ON TABLE barcode_audit_log TO postgres';
    EXCEPTION WHEN undefined_object THEN NULL; END;
    BEGIN
      EXECUTE 'GRANT INSERT, SELECT ON TABLE barcode_audit_log TO solar_panel_user';
    EXCEPTION WHEN undefined_object THEN NULL; END;
    BEGIN
      EXECUTE 'GRANT INSERT, SELECT ON TABLE barcode_audit_log TO solaruser';
    EXCEPTION WHEN undefined_object THEN NULL; END;
  END IF;
END
$$;

-- Optionally ensure app roles can work with mo_barcodes as well
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables 
    WHERE table_schema = 'public' AND table_name = 'mo_barcodes'
  ) THEN
    BEGIN
      EXECUTE 'GRANT SELECT, INSERT, UPDATE ON TABLE mo_barcodes TO postgres';
    EXCEPTION WHEN undefined_object THEN NULL; END;
    BEGIN
      EXECUTE 'GRANT SELECT, INSERT, UPDATE ON TABLE mo_barcodes TO solar_panel_user';
    EXCEPTION WHEN undefined_object THEN NULL; END;
    BEGIN
      EXECUTE 'GRANT SELECT, INSERT, UPDATE ON TABLE mo_barcodes TO solaruser';
    EXCEPTION WHEN undefined_object THEN NULL; END;
  END IF;
END
$$;


