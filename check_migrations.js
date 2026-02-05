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

async function checkMigrations() {
  try {
    await client.connect();
    console.log('✅ Connected to database successfully');

    // Check what migrations have been applied
    console.log('\n📋 Applied Migrations:');
    console.log('='.repeat(60));
    const appliedQuery = `
      SELECT migration_name, executed_at
      FROM schema_migrations
      ORDER BY id DESC
      LIMIT 10
    `;
    const appliedResult = await client.query(appliedQuery);
    if (appliedResult.rows.length === 0) {
      console.log('No migrations have been applied yet');
    } else {
      appliedResult.rows.forEach(row => {
        console.log(`${row.migration_name} - ${row.executed_at.toISOString()}`);
      });
      console.log(`\nTotal applied migrations: ${appliedResult.rows.length}`);
    }

    // Check what migration files exist
    console.log('\n📁 Available Migration Files:');
    console.log('='.repeat(60));
    const fs = await import('fs');
    const path = await import('path');
    const migrationDir = path.resolve('./database/migrations');
    const files = fs.readdirSync(migrationDir)
      .filter(file => file.endsWith('.sql') && !file.startsWith('_'))
      .sort();

    console.log(`Found ${files.length} migration files`);
    files.slice(-10).forEach(file => {
      console.log(file);
    });

    // Compare to find unapplied migrations
    const appliedNames = appliedResult.rows.map(row => row.migration_name);
    const unapplied = files.filter(file => {
      const migrationName = file.replace('.sql', '');
      return !appliedNames.includes(migrationName);
    });

    if (unapplied.length > 0) {
      console.log('\n⚠️  Unapplied Migrations:');
      console.log('='.repeat(30));
      unapplied.forEach(file => {
        console.log(file);
      });
      console.log(`\n${unapplied.length} migrations need to be applied`);
    } else {
      console.log('\n✅ All migrations are applied');
    }

  } catch (err) {
    console.error('❌ Database error:', err.message);
  } finally {
    await client.end();
  }
}

checkMigrations();