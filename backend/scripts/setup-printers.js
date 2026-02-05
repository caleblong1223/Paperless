/**
 * Setup Printer Configurations
 * Adds the three printers directly to the database
 */

import pkg from 'pg';
const { Pool } = pkg;

const pool = new Pool({
  host: process.env.DB_HOST || 'localhost',
  port: parseInt(process.env.DB_PORT) || 5432,
  database: process.env.DB_NAME || 'solar_panel_tracking_dev',
  user: process.env.DB_USER || 'postgres',
  password: process.env.DB_PASSWORD || 'password123',
});

const printers = [
  {
    name: 'Packout Printer',
    description: 'Primary Xerox printer for all documents',
    connection_type: 'USB',
    connection_string: 'Xerox B205 Multifunction Printer',
    ip_address: null,
    port: 9100,
    location: 'Production Floor - USB001',
    department: 'Production',
    connection_timeout: 5000,
    retry_attempts: 3,
    retry_delay: 1000,
    usb_port: 'USB001',
    printer_type_id: 1,
    is_active: true
  },
  {
    name: 'Office Printer',
    description: 'HP OfficeJet fallback printer',
    connection_type: 'WSD',
    connection_string: 'HPI6FDA58',
    ip_address: '10.20.10.146',
    port: 3911,
    location: 'Office',
    department: 'Office',
    connection_timeout: 5000,
    retry_attempts: 3,
    retry_delay: 1000,
    printer_type_id: 1,
    is_active: true
  },
  {
    name: 'Packout Label Printer',
    description: 'Zebra printer for barcode labels',
    connection_type: 'USB',
    connection_string: 'ZDesigner ZT411-300dpi ZPL',
    ip_address: null,
    port: 9100,
    location: 'Production Floor - USB001',
    department: 'Production',
    connection_timeout: 5000,
    retry_attempts: 3,
    retry_delay: 1000,
    usb_port: 'USB001',
    printer_type_id: 1,
    is_active: true
  }
];

async function setupPrinters() {
  const client = await pool.connect();

  try {
    console.log('🖨️  Setting up printer configurations...\n');

    for (const printer of printers) {
      console.log(`Adding: ${printer.name}`);

      const query = `
        INSERT INTO printer_configurations (
          name, description, connection_type, connection_string, ip_address, port,
          location, department, connection_timeout, retry_attempts, retry_delay,
          usb_port, printer_type_id, is_active, created_at, updated_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, NOW(), NOW())
        ON CONFLICT (name) DO UPDATE SET
          description = EXCLUDED.description,
          connection_type = EXCLUDED.connection_type,
          connection_string = EXCLUDED.connection_string,
          ip_address = EXCLUDED.ip_address,
          port = EXCLUDED.port,
          location = EXCLUDED.location,
          department = EXCLUDED.department,
          usb_port = EXCLUDED.usb_port,
          updated_at = NOW()
        RETURNING id, name
      `;

      const values = [
        printer.name,
        printer.description,
        printer.connection_type,
        printer.connection_string,
        printer.ip_address,
        printer.port,
        printer.location,
        printer.department,
        printer.connection_timeout,
        printer.retry_attempts,
        printer.retry_delay,
        printer.usb_port,
        printer.printer_type_id,
        printer.is_active
      ];

      const result = await client.query(query, values);
      console.log(`✅ ${result.rows[0].name} (ID: ${result.rows[0].id})`);
    }

    console.log('\n📋 Verifying setup...');
    const result = await client.query('SELECT id, name, connection_type, location FROM printer_configurations WHERE is_active = true ORDER BY name');
    console.log(`Found ${result.rows.length} active printers:`);
    result.rows.forEach(p => {
      console.log(`  - ${p.name} (${p.connection_type}) - ${p.location}`);
    });

    console.log('\n🎉 Printer setup complete! Refresh your PWA Settings → Print Settings to see the printers.');

  } catch (error) {
    console.error('❌ Error setting up printers:', error);
  } finally {
    client.release();
    await pool.end();
  }
}

setupPrinters().catch(console.error);