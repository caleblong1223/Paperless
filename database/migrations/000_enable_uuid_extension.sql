-- Migration 000: Enable UUID Extension
-- Solar Panel Production Tracking System
-- This must run before any migrations that use UUID

-- Enable UUID extension (required for uuid_generate_v4())
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Enable pgcrypto extension (for password hashing)
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Add comment
COMMENT ON EXTENSION "uuid-ossp" IS 'UUID generation functions';
COMMENT ON EXTENSION "pgcrypto" IS 'Cryptographic functions';

