-- Migration 044: Add customer_id to manufacturing_orders table
-- Description: Adds foreign key reference to customers table for better data integrity
-- Solar Panel Production Tracking System
-- Created: 2025-01-14

-- Add customer_id foreign key to manufacturing_orders
ALTER TABLE manufacturing_orders
    ADD COLUMN IF NOT EXISTS customer_id INTEGER REFERENCES customers(id) ON DELETE SET NULL;

-- Create index for performance
CREATE INDEX IF NOT EXISTS idx_manufacturing_orders_customer_id ON manufacturing_orders(customer_id);

-- Add comment
COMMENT ON COLUMN manufacturing_orders.customer_id IS 'Foreign key reference to customers table';


