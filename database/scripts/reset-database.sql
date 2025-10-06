-- Reset Database Script
-- This drops and recreates the database for a fresh start

-- Drop the database (run this while connected to 'postgres' database)
DROP DATABASE IF EXISTS solar_panel_tracking_dev;

-- Recreate it
CREATE DATABASE solar_panel_tracking_dev 
    WITH 
    ENCODING = 'UTF8';

-- Now connect to solar_panel_tracking_dev and the auto-setup will handle the rest

