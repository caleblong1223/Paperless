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

async function checkPanel() {
  try {
    await client.connect();
    console.log('Connected to database');

    const result = await client.query('SELECT id, barcode, line_assignment FROM panels WHERE barcode = $1', ['CRS26WT6000003']);
    if (result.rows.length === 0) {
      console.log('Panel not found');
    } else {
      console.log('Panel CRS26WT6000003 line assignment:', result.rows[0].line_assignment);
    }

  } catch (err) {
    console.error('Error:', err.message);
  } finally {
    await client.end();
  }
}

checkPanel();