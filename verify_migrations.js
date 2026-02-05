import dotenv from 'dotenv';
import path from 'path';
import pg from 'pg';

const envPath = path.resolve('./backend/.env');
dotenv.config({ path: envPath });

const { Client } = pg;
const client = new Client({
  host: process.env.DB_HOST || 'localhost',
  port: process.env.DB_PORT || 5432,
  database: process.env.DB_NAME || 'solar_panel_tracking',
  user: process.env.DB_USER || 'postgres',
  password: process.env.DB_PASSWORD || 'password123',
  ssl: false
});

async function verifyMigrations() {
  try {
    await client.connect();
    console.log('✅ Connected to database successfully');

    // Check what migrations have been applied
    const appliedQuery = `
      SELECT COUNT(*) as total_applied,
             MAX(executed_at) as latest_execution
      FROM schema_migrations
    `;
    const appliedResult = await client.query(appliedQuery);

    // Check what migration files exist
    const fs = await import('fs');
    const migrationDir = path.resolve('./database/migrations');
    const files = fs.readdirSync(migrationDir)
      .filter(file => file.endsWith('.sql') && !file.startsWith('_'))
      .sort();

    const appliedCount = parseInt(appliedResult.rows[0].total_applied);
    const totalFiles = files.length;

    console.log('\n📊 Migration Status:');
    console.log('='.repeat(40));
    console.log(`✅ Applied: ${appliedCount} migrations`);
    console.log(`📁 Available: ${totalFiles} migration files`);
    console.log(`🕒 Latest: ${appliedResult.rows[0].latest_execution}`);

    if (appliedCount >= totalFiles) {
      console.log('\n🎉 SUCCESS: All migrations are applied!');
      console.log('✅ Database schema is up to date');
    } else {
      const unapplied = totalFiles - appliedCount;
      console.log(`\n⚠️  WARNING: ${unapplied} migrations still unapplied`);
    }

    // Show the latest applied migrations
    console.log('\n📋 Latest Applied Migrations:');
    console.log('='.repeat(50));
    const latestQuery = `
      SELECT migration_name, executed_at
      FROM schema_migrations
      ORDER BY executed_at DESC
      LIMIT 5
    `;
    const latestResult = await client.query(latestQuery);
    latestResult.rows.forEach(row => {
      console.log(`${row.migration_name} - ${row.executed_at.toISOString()}`);
    });

  } catch (err) {
    console.error('❌ Database error:', err.message);
  } finally {
    await client.end();
  }
}

verifyMigrations();