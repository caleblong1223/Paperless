// Automatic Database Setup Script
// Solar Panel Production Tracking System
// This script automatically creates the database and runs migrations on startup

import pg from 'pg';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';

const { Client } = pg;

// Load environment variables
dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Database configuration
const DB_NAME = process.env.DB_NAME || 'solar_panel_tracking_dev';
const DB_USER = process.env.DB_USER || 'postgres';
const DB_PASSWORD = process.env.DB_PASSWORD;
const DB_HOST = process.env.DB_HOST || 'localhost';
const DB_PORT = parseInt(process.env.DB_PORT) || 5432;

// ANSI color codes for pretty output
const colors = {
  reset: '\x1b[0m',
  bright: '\x1b[1m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  red: '\x1b[31m',
  cyan: '\x1b[36m',
  blue: '\x1b[34m',
};

function log(emoji, message, color = colors.reset) {
  console.log(`${color}${emoji} ${message}${colors.reset}`);
}

function logError(emoji, message) {
  console.error(`${colors.red}${emoji} ${message}${colors.reset}`);
}

// Check if database exists
async function databaseExists(client) {
  try {
    const result = await client.query(
      'SELECT 1 FROM pg_database WHERE datname = $1',
      [DB_NAME]
    );
    return result.rows.length > 0;
  } catch (error) {
    throw new Error(`Failed to check if database exists: ${error.message}`);
  }
}

// Create database
async function createDatabase(client) {
  try {
    log('🏗️', `Creating database: ${DB_NAME}`, colors.cyan);
    await client.query(`CREATE DATABASE ${DB_NAME} WITH ENCODING 'UTF8'`);
    log('✅', `Database ${DB_NAME} created successfully`, colors.green);
    return true;
  } catch (error) {
    if (error.code === '42P04') {
      log('ℹ️', `Database ${DB_NAME} already exists`, colors.yellow);
      return true;
    }
    throw new Error(`Failed to create database: ${error.message}`);
  }
}

// Create migration tracking table
async function createMigrationTable(client) {
  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        id SERIAL PRIMARY KEY,
        migration_name VARCHAR(255) NOT NULL UNIQUE,
        executed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        checksum VARCHAR(64)
      )
    `);
    log('✅', 'Migration tracking table ready', colors.green);
  } catch (error) {
    throw new Error(`Failed to create migration table: ${error.message}`);
  }
}

// Get list of executed migrations
async function getExecutedMigrations(client) {
  try {
    const result = await client.query(
      'SELECT migration_name FROM schema_migrations ORDER BY id'
    );
    return result.rows.map(row => row.migration_name);
  } catch (error) {
    // If table doesn't exist yet, return empty array
    if (error.code === '42P01') {
      return [];
    }
    throw error;
  }
}

// Record migration execution
async function recordMigration(client, migrationName) {
  try {
    await client.query(
      'INSERT INTO schema_migrations (migration_name) VALUES ($1) ON CONFLICT (migration_name) DO NOTHING',
      [migrationName]
    );
  } catch (error) {
    throw new Error(`Failed to record migration ${migrationName}: ${error.message}`);
  }
}

// Get all migration files in order
function getMigrationFiles() {
  const migrationsDir = path.join(__dirname, '..', 'migrations');
  
  if (!fs.existsSync(migrationsDir)) {
    throw new Error(`Migrations directory not found: ${migrationsDir}`);
  }

  const files = fs.readdirSync(migrationsDir)
    .filter(file => file.endsWith('.sql') && !file.startsWith('_'))
    .sort();

  return files.map(file => ({
    name: file.replace('.sql', ''),
    path: path.join(migrationsDir, file),
  }));
}

// Run a single migration
async function runMigration(client, migration) {
  try {
    log('🔄', `Running migration: ${migration.name}`, colors.cyan);
    
    const sql = fs.readFileSync(migration.path, 'utf8');
    
    // Execute migration in an explicit transaction so we either:
    // - apply everything and record it, or
    // - apply nothing if it fails.
    await client.query('BEGIN');
    await client.query(sql);
    await recordMigration(client, migration.name);
    await client.query('COMMIT');
    log('✅', `Migration completed: ${migration.name}`, colors.green);
    return true;
  } catch (error) {
    // Always rollback if we started a transaction (safe even if none active)
    try {
      await client.query('ROLLBACK');
    } catch {
      // ignore
    }

    logError('❌', `Migration failed: ${migration.name}`);
    logError('💥', `Error: ${error.message}`);
    
    // Show more details for debugging
    if (error.position) {
      const errorContext = sql.substring(Math.max(0, error.position - 100), error.position + 100);
      logError('📍', `Error near: ...${errorContext}...`);
    }
    
    return false;
  }
}

// Run all pending migrations
async function runMigrations(client) {
  try {
    log('📋', 'Checking for pending migrations...', colors.cyan);
    
    const allMigrations = getMigrationFiles();
    const executedMigrations = await getExecutedMigrations(client);
    
    const pendingMigrations = allMigrations.filter(
      m => !executedMigrations.includes(m.name)
    );

    if (pendingMigrations.length === 0) {
      log('✅', 'All migrations are up to date', colors.green);
      return true;
    }

    log('🔧', `Found ${pendingMigrations.length} pending migrations`, colors.yellow);

    for (const migration of pendingMigrations) {
      const success = await runMigration(client, migration);
      if (!success) {
        logError('🛑', 'Migration process stopped due to error');
        return false;
      }
    }

    log('✅', `Successfully ran ${pendingMigrations.length} migrations`, colors.green);
    return true;
  } catch (error) {
    logError('❌', `Migration process failed: ${error.message}`);
    return false;
  }
}

// Enable required PostgreSQL extensions
async function enableExtensions(client) {
  try {
    log('🔌', 'Enabling PostgreSQL extensions...', colors.cyan);
    await client.query('CREATE EXTENSION IF NOT EXISTS "uuid-ossp"');
    await client.query('CREATE EXTENSION IF NOT EXISTS "pgcrypto"');
    log('✅', 'Extensions enabled', colors.green);
  } catch (error) {
    throw new Error(`Failed to enable extensions: ${error.message}`);
  }
}

// Verify database setup
async function verifySetup(client) {
  try {
    log('🔍', 'Verifying database setup...', colors.cyan);
    
    // Check tables
    const result = await client.query(`
      SELECT table_name 
      FROM information_schema.tables 
      WHERE table_schema = 'public' 
      ORDER BY table_name
    `);
    
    const tables = result.rows.map(r => r.table_name);
    log('📊', `Found ${tables.length} tables: ${tables.join(', ')}`, colors.blue);
    
    return true;
  } catch (error) {
    logError('❌', `Verification failed: ${error.message}`);
    return false;
  }
}

// Main setup function
export async function setupDatabase() {
  log('🚀', '=== Starting Automatic Database Setup ===', colors.bright);
  
  // Validate required environment variables
  if (!DB_PASSWORD) {
    logError('❌', 'DB_PASSWORD not set in .env file');
    logError('📝', 'Please create a .env file with DB_PASSWORD');
    return false;
  }

  let postgresClient = null;
  let appClient = null;

  try {
    // Step 1: Connect to postgres database to check/create our database
    log('🔌', 'Connecting to PostgreSQL server...', colors.cyan);
    postgresClient = new Client({
      host: DB_HOST,
      port: DB_PORT,
      user: DB_USER,
      password: DB_PASSWORD,
      database: 'postgres', // Connect to default postgres database first
    });

    await postgresClient.connect();
    log('✅', 'Connected to PostgreSQL server', colors.green);

    // Step 2: Check if our database exists, create if needed
    const dbExists = await databaseExists(postgresClient);
    
    if (!dbExists) {
      await createDatabase(postgresClient);
    } else {
      log('✅', `Database ${DB_NAME} already exists`, colors.green);
    }

    await postgresClient.end();

    // Step 3: Connect to our application database
    log('🔌', `Connecting to ${DB_NAME}...`, colors.cyan);
    appClient = new Client({
      host: DB_HOST,
      port: DB_PORT,
      user: DB_USER,
      password: DB_PASSWORD,
      database: DB_NAME,
    });

    await appClient.connect();
    log('✅', `Connected to ${DB_NAME}`, colors.green);

    // Step 4: Enable extensions
    await enableExtensions(appClient);

    // Step 5: Create migration tracking table
    await createMigrationTable(appClient);

    // Step 6: Run migrations
    const migrationsSuccess = await runMigrations(appClient);
    
    if (!migrationsSuccess) {
      // In production, do not proceed with a partially migrated schema.
      if (process.env.NODE_ENV === 'production') {
        throw new Error('Database migrations failed in production');
      }
      logError('⚠️', 'Some migrations failed, but database is partially set up');
    }

    // Step 7: Verify setup
    await verifySetup(appClient);

    await appClient.end();

    log('✅', '=== Database Setup Complete ===', colors.bright + colors.green);
    return true;

  } catch (error) {
    logError('❌', `Setup failed: ${error.message}`);

    // In production we must fail fast. Let the caller (server startup) exit so
    // PM2 can restart and we don't run with a partially migrated schema.
    if (process.env.NODE_ENV === 'production') {
      throw error;
    }

    logError('💡', 'The application will continue in development mode with mock data');
    return false;
  } finally {
    // Clean up connections
    if (postgresClient) {
      try {
        await postgresClient.end();
      } catch (e) {
        // Ignore cleanup errors
      }
    }
    if (appClient) {
      try {
        await appClient.end();
      } catch (e) {
        // Ignore cleanup errors
      }
    }
  }
}

// Run setup if called directly
if (import.meta.url === `file://${process.argv[1]}`) {
  setupDatabase()
    .then(success => {
      process.exit(success ? 0 : 1);
    })
    .catch(error => {
      logError('💥', `Fatal error: ${error.message}`);
      process.exit(1);
    });
}

export default setupDatabase;
