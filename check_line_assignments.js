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

async function checkLineAssignments() {
  try {
    await client.connect();
    console.log('✅ Connected to database successfully');

    // Get panels assigned to LINE_1
    console.log('\n📋 Panels assigned to LINE_1:');
    console.log('='.repeat(60));
    const line1Query = `
      SELECT id, barcode, panel_type, status, created_at
      FROM panels
      WHERE line_assignment = 'LINE_1'
      ORDER BY created_at DESC
      LIMIT 20
    `;
    const line1Result = await client.query(line1Query);
    if (line1Result.rows.length === 0) {
      console.log('No panels found assigned to LINE_1');
    } else {
      line1Result.rows.forEach(panel => {
        console.log(`${panel.barcode} - ${panel.panel_type} - ${panel.status} - ${panel.created_at.toISOString().split('T')[0]}`);
      });
      console.log(`\nTotal LINE_1 panels: ${line1Result.rows.length}`);
    }

    // Get panels assigned to LINE_2
    console.log('\n📋 Panels assigned to LINE_2:');
    console.log('='.repeat(60));
    const line2Query = `
      SELECT id, barcode, panel_type, status, created_at
      FROM panels
      WHERE line_assignment = 'LINE_2'
      ORDER BY created_at DESC
      LIMIT 20
    `;
    const line2Result = await client.query(line2Query);
    if (line2Result.rows.length === 0) {
      console.log('No panels found assigned to LINE_2');
    } else {
      line2Result.rows.forEach(panel => {
        console.log(`${panel.barcode} - ${panel.panel_type} - ${panel.status} - ${panel.created_at.toISOString().split('T')[0]}`);
      });
      console.log(`\nTotal LINE_2 panels: ${line2Result.rows.length}`);
    }

    // Get summary counts
    console.log('\n📊 Summary:');
    console.log('='.repeat(30));
    const summaryQuery = `
      SELECT line_assignment, COUNT(*) as count
      FROM panels
      WHERE line_assignment IN ('LINE_1', 'LINE_2')
      GROUP BY line_assignment
      ORDER BY line_assignment
    `;
    const summaryResult = await client.query(summaryQuery);
    summaryResult.rows.forEach(row => {
      console.log(`${row.line_assignment}: ${row.count} panels`);
    });

    // Get status breakdown by line
    console.log('\n📈 Status breakdown by line:');
    console.log('='.repeat(40));
    const statusQuery = `
      SELECT line_assignment, status, COUNT(*) as count
      FROM panels
      WHERE line_assignment IN ('LINE_1', 'LINE_2')
      GROUP BY line_assignment, status
      ORDER BY line_assignment, status
    `;
    const statusResult = await client.query(statusQuery);
    statusResult.rows.forEach(row => {
      console.log(`${row.line_assignment} - ${row.status}: ${row.count}`);
    });

  } catch (err) {
    console.error('❌ Database error:', err.message);
  } finally {
    await client.end();
  }
}

checkLineAssignments();