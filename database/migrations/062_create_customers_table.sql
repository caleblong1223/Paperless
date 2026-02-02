-- Migration 043: Create Customers Table for Customer Management
-- Description: Creates table for storing customer information with business details
-- Solar Panel Production Tracking System
-- Created: 2025-01-14

-- Create customers table for customer management
CREATE TABLE IF NOT EXISTS customers (
    id SERIAL PRIMARY KEY,
    name VARCHAR(255) NOT NULL, -- Customer's personal or contact name
    business VARCHAR(255), -- Company or business name
    address TEXT, -- Street address
    city VARCHAR(100), -- City name
    state VARCHAR(50), -- State abbreviation (e.g., "IN", "CA")
    zip_code VARCHAR(20), -- Zip code
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    created_by UUID REFERENCES users(id) ON DELETE SET NULL,
    updated_by UUID REFERENCES users(id) ON DELETE SET NULL
);

-- Create indexes for customers table
CREATE INDEX IF NOT EXISTS idx_customers_name ON customers(name);
CREATE INDEX IF NOT EXISTS idx_customers_business ON customers(business);
CREATE INDEX IF NOT EXISTS idx_customers_city ON customers(city);
CREATE INDEX IF NOT EXISTS idx_customers_state ON customers(state);
CREATE INDEX IF NOT EXISTS idx_customers_created_at ON customers(created_at DESC);

-- Create a unique constraint to prevent duplicate customers (same name and business)
CREATE UNIQUE INDEX IF NOT EXISTS idx_customers_unique_name_business ON customers(name, business) WHERE business IS NOT NULL;

-- Create trigger to update updated_at on customers
CREATE OR REPLACE FUNCTION update_customers_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_update_customers_updated_at ON customers;

CREATE TRIGGER trigger_update_customers_updated_at
    BEFORE UPDATE ON customers
    FOR EACH ROW
    EXECUTE FUNCTION update_customers_updated_at();

-- Insert default customer: Josh Atwood | Future Solutions Inc
INSERT INTO customers (name, business, address, city, state, zip_code) VALUES
('Josh Atwood', 'Future Solutions Inc', '2616 Glenview Dr', 'Elkhart', 'IN', '46514')
ON CONFLICT (name, business) WHERE business IS NOT NULL DO NOTHING;


