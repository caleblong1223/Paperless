import pg from 'pg';
const { Client } = pg;

const client = new Client({
  host: process.env.DB_HOST || 'localhost',
  port: process.env.DB_PORT || 5432,
  database: process.env.DB_NAME || 'solar_panel_production',
  user: process.env.DB_USER || 'postgres',
  password: process.env.DB_PASSWORD || ''
});

async function check() {
  try {
    await client.connect();
    console.log('Checking panel CRS26WT6000002...');

    const result = await client.query('SELECT id, barcode, status, created_at, updated_at FROM panels WHERE barcode = $1', ['CRS26WT6000002']);
    if (result.rows.length === 0) {
      console.log('Panel not found in database');
    } else {
      console.log('Panel found:', result.rows[0]);
    }

    const assignment = await client.query('SELECT pp.*, p2.pallet_number FROM pallet_panels pp JOIN pallets p2 ON pp.pallet_id = p2.id WHERE pp.panel_id = (SELECT id FROM panels WHERE barcode = $1)', ['CRS26WT6000002']);
    if (assignment.rows.length === 0) {
      console.log('No pallet assignment found');
    } else {
      console.log('Pallet assignment:', assignment.rows[0]);
    }

  } catch (err) {
    console.error('Error:', err.message);
  } finally {
    await client.end();
  }
}

check();