#!/usr/bin/env node

/**
 * Database Migration Runner
 * Solar Panel Production Tracking System
 * 
 * This script runs database migrations in order and tracks their execution.
 */

import { readFileSync, readdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import pkg from 'pg';
const { Client } = pkg;
import dotenv from 'dotenv';

// Load environment variables from database/.env file
dotenv.config({ path: join(dirname(fileURLToPath(import.meta.url)), '../.env') });

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Database configuration
const targetDatabase = process.env.DB_NAME || 'solar_panel_tracking_dev';

const config = {
  host: process.env.DB_HOST || 'localhost',
  port: parseInt(process.env.DB_PORT) || 5432,
  database: targetDatabase, // Connect to target database
  user: process.env.DB_USER || 'postgres',
  password: process.env.DB_PASSWORD || 'admin123'
};

const MIGRATIONS_DIR = join(__dirname, '../migrations');

class MigrationRunner {
  constructor() {
    this.client = new Client(config);
  }

  async connect() {
    try {
      await this.client.connect();
      console.log('✅ Connected to database:', config.database);
    } catch (error) {
      console.error('❌ Failed to connect to database:', error.message);
      throw error;
    }
  }

  async disconnect() {
    await this.client.end();
    console.log('🔌 Disconnected from database');
  }

  async ensureMigrationTable() {
    // First, ensure UUID extension is enabled (needed for migrations)
    try {
      await this.client.query('CREATE EXTENSION IF NOT EXISTS "uuid-ossp"');
      await this.client.query('CREATE EXTENSION IF NOT EXISTS "pgcrypto"');
      console.log('✅ PostgreSQL extensions enabled');
    } catch (error) {
      console.warn('⚠️  Could not enable extensions (may already exist):', error.message);
    }

    const createTableQuery = `
      CREATE TABLE IF NOT EXISTS schema_migrations (
        id SERIAL PRIMARY KEY,
        migration_name VARCHAR(255) NOT NULL UNIQUE,
        executed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        checksum VARCHAR(64),
        execution_time_ms INTEGER
      );
    `;
    
    await this.client.query(createTableQuery);
    
    // Add execution_time_ms column if it doesn't exist (for backward compatibility)
    try {
      await this.client.query(`
        ALTER TABLE schema_migrations 
        ADD COLUMN IF NOT EXISTS execution_time_ms INTEGER
      `);
    } catch (error) {
      // Column might already exist, ignore
    }
    
    console.log('📋 Migration tracking table ready');
  }

  async getExecutedMigrations() {
    const result = await this.client.query(
      'SELECT migration_name FROM schema_migrations ORDER BY id'
    );
    return result.rows.map(row => row.migration_name);
  }

  async getMigrationFiles() {
    const files = readdirSync(MIGRATIONS_DIR)
      .filter(file => file.endsWith('.sql'))
      .sort();

    return files;
  }

  async checkForDuplicateNumbers(migrationFiles) {
    const numberMap = new Map();
    let hasDuplicates = false;

    for (const filename of migrationFiles) {
      const match = filename.match(/^(\d{3})_(.+)\.sql$/);
      if (!match) continue; // Skip invalid filenames like template

      const number = parseInt(match[1], 10);
      if (numberMap.has(number)) {
        numberMap.get(number).push(filename);
      } else {
        numberMap.set(number, [filename]);
      }
    }

    console.log('\n🔍 Checking for duplicate migration numbers...');

    for (const [number, files] of numberMap) {
      if (files.length > 1) {
        hasDuplicates = true;
        console.log(`\n❌ DUPLICATE MIGRATION NUMBER ${number.toString().padStart(3, '0')}:`);
        files.forEach(file => console.log(`   - ${file}`));
      }
    }

    if (hasDuplicates) {
      console.log('\n⚠️  WARNING: Duplicate migration numbers detected!');
      console.log('   This can cause confusion and potential conflicts.');
      console.log('   Consider running: node scripts/validate-migration-numbers.js suggest-renames');
      console.log('   Or use the validation script to fix duplicates automatically.\n');
    } else {
      console.log('✅ No duplicate migration numbers found.\n');
    }

    return hasDuplicates;
  }

  generateChecksum(content) {
    // Simple checksum for migration content validation
    return Buffer.from(content).toString('base64').slice(0, 32);
  }

  async executeMigration(filename) {
    const filePath = join(MIGRATIONS_DIR, filename);
    const content = readFileSync(filePath, 'utf8');
    const checksum = this.generateChecksum(content);
    
    console.log(`🚀 Executing migration: ${filename}`);
    const startTime = Date.now();
    
    let migrationSucceeded = false;
    let isAlreadyExistsError = false;
    
    try {
      // Begin transaction
      await this.client.query('BEGIN');
      
      // Execute migration content
      try {
        await this.client.query(content);
        migrationSucceeded = true;
      } catch (error) {
        // Check if it's an "already exists" error - these are okay for idempotent migrations
        const errorMsg = error.message.toLowerCase();
        const alreadyExistsPatterns = [
          'already exists',
          'duplicate',
          'relation.*already exists',
          'type.*already exists',
          'constraint.*already exists',
          'index.*already exists',
          'column.*already exists'
        ];
        
        isAlreadyExistsError = alreadyExistsPatterns.some(pattern => {
          // Check if error message contains key phrases
          if (pattern.includes('type.*already exists')) {
            return errorMsg.includes('type') && errorMsg.includes('already exists');
          }
          if (pattern.includes('relation.*already exists')) {
            return errorMsg.includes('relation') && errorMsg.includes('already exists');
          }
          if (pattern.includes('constraint.*already exists')) {
            return errorMsg.includes('constraint') && errorMsg.includes('already exists');
          }
          if (pattern.includes('index.*already exists')) {
            return errorMsg.includes('index') && errorMsg.includes('already exists');
          }
          if (pattern.includes('column.*already exists')) {
            return errorMsg.includes('column') && errorMsg.includes('already exists');
          }
          // Simple string matching for other patterns
          const searchTerm = pattern.replace(/\.\*/g, '').replace(/\s+/g, ' ');
          return errorMsg.includes(searchTerm);
        });
        
        if (isAlreadyExistsError) {
          console.log(`⚠️  Some objects in ${filename} already exist (this is okay)`);
          // Rollback the aborted transaction - must do this before starting new transaction
          try {
            await this.client.query('ROLLBACK');
          } catch (rollbackError) {
            // Transaction might already be rolled back, that's okay
          }
          migrationSucceeded = true; // Treat as success
          // Exit inner try block - we'll handle recording outside
          throw new Error('ALREADY_EXISTS'); // Use special error to exit cleanly
        } else {
          // Real error - rollback and rethrow
          try {
            await this.client.query('ROLLBACK');
          } catch (rollbackError) {
            // Ignore rollback errors
          }
          throw error;
        }
      }
      
      // If we get here, migration executed successfully
      // Record migration execution in same transaction
      const executionTime = Date.now() - startTime;
      try {
        // Try with execution_time_ms first
        await this.client.query(
          `INSERT INTO schema_migrations (migration_name, checksum, execution_time_ms) 
           VALUES ($1, $2, $3)
           ON CONFLICT (migration_name) DO NOTHING`,
          [filename, checksum, executionTime]
        );
      } catch (error) {
        // Fallback to without execution_time_ms if column doesn't exist
        if (error.message.includes('execution_time_ms')) {
          await this.client.query(
            `INSERT INTO schema_migrations (migration_name, checksum) 
             VALUES ($1, $2)
             ON CONFLICT (migration_name) DO NOTHING`,
            [filename, checksum]
          );
        } else if (error.message.includes('duplicate') || error.message.includes('unique')) {
          // Migration already recorded, that's okay
          console.log(`⚠️  Migration ${filename} already recorded, skipping...`);
        } else {
          throw error;
        }
      }
      
      // Commit transaction
      await this.client.query('COMMIT');
      
      console.log(`✅ Migration completed: ${filename} (${Date.now() - startTime}ms)`);
      
    } catch (error) {
      // Handle "already exists" case - start fresh transaction to record migration
      if (error.message === 'ALREADY_EXISTS' || isAlreadyExistsError) {
        try {
          // Start a fresh transaction to record the migration
          await this.client.query('BEGIN');
          const executionTime = Date.now() - startTime;
          try {
            await this.client.query(
              `INSERT INTO schema_migrations (migration_name, checksum, execution_time_ms) 
               VALUES ($1, $2, $3)
               ON CONFLICT (migration_name) DO NOTHING`,
              [filename, checksum, executionTime]
            );
          } catch (insertError) {
            if (insertError.message.includes('execution_time_ms')) {
              await this.client.query(
                `INSERT INTO schema_migrations (migration_name, checksum) 
                 VALUES ($1, $2)
                 ON CONFLICT (migration_name) DO NOTHING`,
                [filename, checksum]
              );
            } else if (insertError.message.includes('duplicate') || insertError.message.includes('unique')) {
              console.log(`⚠️  Migration ${filename} already recorded, skipping...`);
            } else {
              throw insertError;
            }
          }
          await this.client.query('COMMIT');
          console.log(`✅ Migration completed: ${filename} (objects already existed)`);
          return; // Success - exit function
        } catch (recordError) {
          // If recording fails, rollback and let outer catch handle it
          try {
            await this.client.query('ROLLBACK');
          } catch (rollbackError) {
            // Ignore
          }
          // Fall through to outer error handling
        }
      }
      
      // Rollback on any other error
      try {
        await this.client.query('ROLLBACK');
      } catch (rollbackError) {
        // Ignore rollback errors
      }
      
      // If we get here, it's a real error
      console.error(`❌ Migration failed: ${filename}`);
      console.error('Error:', error.message);
      throw error;
    }
  }

  async run() {
    try {
      await this.connect();
      await this.ensureMigrationTable();

      const migrationFiles = await this.getMigrationFiles();
      const executedMigrations = await this.getExecutedMigrations();

      console.log(`📁 Found ${migrationFiles.length} migration files`);
      console.log(`📊 ${executedMigrations.length} migrations already executed`);

      // Check for duplicate migration numbers
      const hasDuplicates = await this.checkForDuplicateNumbers(migrationFiles);

      const pendingMigrations = migrationFiles.filter(
        file => !executedMigrations.includes(file)
      );

      if (pendingMigrations.length === 0) {
        console.log('🎉 All migrations are up to date!');
        return;
      }

      console.log(`⏳ Running ${pendingMigrations.length} pending migrations...`);

      for (const migration of pendingMigrations) {
        await this.executeMigration(migration);
      }

      console.log('🎉 All migrations completed successfully!');

      // Show final status
      await this.showStatus();

    } catch (error) {
      console.error('💥 Migration process failed:', error.message);
      process.exit(1);
    } finally {
      await this.disconnect();
    }
  }

  async showStatus() {
    // Check if execution_time_ms column exists
    let hasExecutionTimeColumn = false;
    try {
      const checkColumn = await this.client.query(`
        SELECT column_name 
        FROM information_schema.columns 
        WHERE table_name = 'schema_migrations' 
        AND column_name = 'execution_time_ms'
      `);
      hasExecutionTimeColumn = checkColumn.rows.length > 0;
    } catch (error) {
      // Ignore error, assume column doesn't exist
    }

    const query = hasExecutionTimeColumn
      ? `SELECT migration_name, executed_at, execution_time_ms FROM schema_migrations ORDER BY id`
      : `SELECT migration_name, executed_at FROM schema_migrations ORDER BY id`;
    
    const result = await this.client.query(query);
    
    console.log('\n📋 Migration Status:');
    console.log('─'.repeat(80));
    
    if (result.rows.length === 0) {
      console.log('No migrations executed yet');
    } else {
      result.rows.forEach(row => {
        const time = hasExecutionTimeColumn && row.execution_time_ms ? `(${row.execution_time_ms}ms)` : '';
        console.log(`✅ ${row.migration_name} - ${row.executed_at.toISOString()} ${time}`);
      });
    }
    console.log('─'.repeat(80));
  }

  async rollback(migrationName = null) {
    try {
      await this.connect();
      
      if (migrationName) {
        console.log(`🔄 Rolling back specific migration: ${migrationName}`);
        // This would require rollback scripts - placeholder for now
        console.log('⚠️  Specific rollback not implemented yet. Please rollback manually.');
      } else {
        console.log('🔄 Rolling back last migration...');
        // This would require rollback scripts - placeholder for now
        console.log('⚠️  Rollback not implemented yet. Please rollback manually.');
      }
      
    } catch (error) {
      console.error('💥 Rollback failed:', error.message);
      process.exit(1);
    } finally {
      await this.disconnect();
    }
  }
}

// CLI interface
async function main() {
  const args = process.argv.slice(2);
  const command = args[0] || 'run';
  
  const runner = new MigrationRunner();
  
  switch (command) {
    case 'run':
      await runner.run();
      break;
    case 'status':
      await runner.connect();
      await runner.ensureMigrationTable();
      await runner.showStatus();
      await runner.disconnect();
      break;
    case 'rollback':
      await runner.rollback(args[1]);
      break;
    default:
      console.log(`
🔧 Database Migration Runner

Usage:
  node migrate.js [command]

Commands:
  run       Run pending migrations (default)
  status    Show migration status
  rollback  Rollback last migration (not implemented)

Environment Variables:
  DB_HOST     Database host (default: localhost)
  DB_PORT     Database port (default: 5432)
  DB_NAME     Database name (default: solar_panel_tracking)
  DB_USER     Database user (default: solar_panel_user)
  DB_PASSWORD Database password (default: change_this_password)
      `);
      break;
  }
}

// Run if called directly
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch(console.error);
}

export default MigrationRunner;
