#!/usr/bin/env node

/**
 * Run Migration 025: Add Admin Decision Fields to Rework Queue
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

const MIGRATION_FILE = join(__dirname, '../migrations/025_add_admin_decision_to_rework_queue.sql');

async function runMigration() {
  const client = new Client(config);
  
  try {
    console.log('========================================');
    console.log('Running Migration 025');
    console.log('Add Admin Decision Fields to Rework Queue');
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
    console.log('Migration 025 completed successfully!');
    console.log('========================================');
    console.log('');
    console.log('Changes applied:');
    console.log('  [OK] Added admin_decision column to rework_queue');
    console.log('  [OK] Added admin_decided_by column (references users)');
    console.log('  [OK] Added admin_decision_notes column');
    console.log('  [OK] Added admin_decided_at timestamp column');
    console.log('');
    console.log('Admin decision functionality is now available for rework items.');
    
  } catch (error) {
    console.error('');
    console.error('========================================');
    console.error('Migration 025 failed!');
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

