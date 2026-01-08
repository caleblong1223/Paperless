#!/usr/bin/env node

/**
 * Run Migration 041: Add Line Selection to Inspections and Audit Logs
 * Node.js version - doesn't require psql in PATH
 */

import { readFileSync, existsSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import pkg from 'pg';
const { Client } = pkg;
import dotenv from 'dotenv';

// Load environment variables
dotenv.config({ path: join(process.cwd(), '.env') });

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Database configuration
const config = {
  host: process.env.DB_HOST || 'localhost',
  port: parseInt(process.env.DB_PORT) || 5432,
  database: process.env.DB_NAME || 'solar_panel_tracking_dev',
  user: process.env.DB_USER || 'postgres',
  password: process.env.DB_PASSWORD || ''
};

const MIGRATION_FILE = join(__dirname, '../migrations/041_add_line_selection_to_inspections_and_audit_logs.sql');

async function runMigration() {
  const client = new Client(config);
  
  try {
    console.log('========================================');
    console.log('Running Migration 041');
    console.log('Add Line Selection to Inspections and Audit Logs');
    console.log('========================================');
    console.log('');
    
    console.log('Database Configuration:');
    console.log(`  Host: ${config.host}`);
    console.log(`  Port: ${config.port}`);
    console.log(`  Database: ${config.database}`);
    console.log(`  User: ${config.user}`);
    console.log('');
    
    // Check if migration file exists
    if (!existsSync(MIGRATION_FILE)) {
      console.error(`Error: Migration file not found: ${MIGRATION_FILE}`);
      process.exit(1);
    }
    
    console.log('Connecting to database...');
    await client.connect();
    console.log('Connected successfully!');
    console.log('');
    
    console.log('Reading migration file...');
    const migrationSQL = readFileSync(MIGRATION_FILE, 'utf8');
    
    console.log('Executing migration...');
    await client.query(migrationSQL);
    
    console.log('');
    console.log('========================================');
    console.log('Migration 041 completed successfully!');
    console.log('========================================');
    console.log('');
    console.log('Changes applied:');
    console.log('  [OK] Added inspector_line_selection column to inspections table');
    console.log('  [OK] Added inspector_line_selection column to audit_logs table');
    console.log('  [OK] Updated log_audit_event function to accept line parameter');
    console.log('  [OK] Created indexes for line-based queries');
    console.log('');
    console.log('Inspectors can now select LINE_1 or LINE_2 when performing inspections.');
    
  } catch (error) {
    console.error('');
    console.error('========================================');
    console.error('Migration 041 failed!');
    console.error('========================================');
    console.error('');
    console.error('Error:', error.message);
    if (error.stack) {
      console.error('');
      console.error('Stack trace:');
      console.error(error.stack);
    }
    process.exit(1);
  } finally {
    await client.end();
  }
}

// Run the migration
runMigration().catch(error => {
  console.error('Fatal error:', error);
  process.exit(1);
});
