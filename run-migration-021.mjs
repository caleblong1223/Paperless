// Run Migration 021: Fix MO Deletion to Keep Barcodes
// This script runs the migration using the existing database connection

import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import databaseManager from './backend/config/database.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

async function runMigration() {
  console.log('================================');
  console.log('Migration 021: Fix MO Deletion to Keep Barcodes');
  console.log('================================\n');

  try {
    // Initialize database connection
    console.log('Connecting to database...');
    await databaseManager.initialize();

    if (!databaseManager.isConnected) {
      throw new Error('Failed to connect to database');
    }

    console.log('✅ Database connected\n');

    // Read migration file
    const migrationPath = join(__dirname, 'database', 'migrations', '021_fix_mo_deletion_keep_barcodes.sql');
    console.log(`Reading migration file: ${migrationPath}`);
    const migrationSQL = readFileSync(migrationPath, 'utf8');

    // Run migration
    console.log('Running migration...\n');
    await databaseManager.query(migrationSQL);

    console.log('✅ Migration completed successfully!\n');

    // Verify constraints
    console.log('Verifying constraints...');
    const verifyQuery = `
      SELECT 
        tc.table_name,
        tc.constraint_name,
        rc.delete_rule
      FROM information_schema.table_constraints tc
      JOIN information_schema.referential_constraints rc 
        ON tc.constraint_name = rc.constraint_name
      WHERE tc.constraint_name IN ('fk_mo_barcodes_mo_id', 'fk_panels_mo_id')
      ORDER BY tc.table_name;
    `;

    const result = await databaseManager.query(verifyQuery);
    
    console.log('\nConstraint Verification:');
    console.table(result.rows);

    console.log('\n✅ Migration 021 completed successfully!');
    console.log('✅ Deleting MOs will now preserve barcodes (mo_id set to NULL)');
    console.log('✅ Deleting MOs will now preserve panels (mo_id set to NULL)\n');

  } catch (error) {
    console.error('\n❌ Migration failed:', error.message);
    console.error(error.stack);
    process.exit(1);
  } finally {
    // Close database connection
    await databaseManager.close();
  }
}

runMigration();
