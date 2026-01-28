#!/usr/bin/env node
/**
 * Test printer connectivity and update IP address
 * Usage: node test-printer-connection.js <printer_id> <ip_address> [port]
 */

import { databaseManager } from '../config/database.js';
import { ManufacturingLogger } from '../middleware/logger.js';
import net from 'net';

const logger = new ManufacturingLogger('TestPrinterConnection');

async function testPrinterConnection(ipAddress, port = 9100) {
  return new Promise((resolve) => {
    const socket = new net.Socket();
    let connected = false;
    let resolved = false;

    const timeout = setTimeout(() => {
      if (!resolved) {
        resolved = true;
        socket.destroy();
        resolve({ success: false, error: 'Connection timeout' });
      }
    }, 5000); // 5 second timeout

    socket.connect(port, ipAddress, () => {
      connected = true;
      if (!resolved) {
        resolved = true;
        clearTimeout(timeout);
        socket.destroy();
        resolve({ success: true, message: 'Connection successful' });
      }
    });

    socket.on('error', (error) => {
      if (!resolved) {
        resolved = true;
        clearTimeout(timeout);
        resolve({ success: false, error: error.message });
      }
    });
  });
}

async function updatePrinterIP(printerId, ipAddress, port = 9100) {
  try {
    await databaseManager.initialize();
    
    // First, find the printer configuration
    // Try to parse as integer first, otherwise search by name
    const isNumeric = /^\d+$/.test(printerId);
    let findResult;
    if (isNumeric) {
      findResult = await databaseManager.query(
        `SELECT id, name, ip_address, port FROM printer_configurations WHERE id = $1 OR name ILIKE $2`,
        [parseInt(printerId, 10), `%${printerId}%`]
      );
    } else {
      findResult = await databaseManager.query(
        `SELECT id, name, ip_address, port FROM printer_configurations WHERE name ILIKE $1`,
        [`%${printerId}%`]
      );
    }

    if (findResult.rows.length === 0) {
      logger.error('Printer not found', { printerId });
      console.error(`❌ Printer not found: ${printerId}`);
      console.log('\nAvailable printers:');
      const allPrinters = await databaseManager.query(
        'SELECT id, name, ip_address, port FROM printer_configurations ORDER BY name'
      );
      allPrinters.rows.forEach(p => {
        console.log(`  - ID: ${p.id}, Name: ${p.name}, IP: ${p.ip_address || 'Not set'}`);
      });
      process.exit(1);
    }

    const printer = findResult.rows[0];
    const configId = printer.id;

    // Test connection first
    logger.info('Testing printer connection', { ipAddress, port, printerName: printer.name });
    console.log(`\n🔍 Testing connection to ${ipAddress}:${port}...`);
    
    const testResult = await testPrinterConnection(ipAddress, port);
    
    if (testResult.success) {
      console.log(`✅ Connection successful!`);
      
      // Update the printer configuration
      await databaseManager.query(
        `UPDATE printer_configurations 
         SET ip_address = $1, port = $2, updated_at = CURRENT_TIMESTAMP 
         WHERE id = $3`,
        [ipAddress, port, configId]
      );
      
      logger.info('Updated printer IP address', { 
        configId, 
        oldIP: printer.ip_address, 
        newIP: ipAddress,
        port 
      });
      
      console.log(`\n✅ Updated printer configuration:`);
      console.log(`   Name: ${printer.name}`);
      console.log(`   Old IP: ${printer.ip_address || 'Not set'}`);
      console.log(`   New IP: ${ipAddress}:${port}`);
      console.log(`\n🎉 You can now try printing again!`);
    } else {
      console.log(`❌ Connection failed: ${testResult.error}`);
      console.log(`\n⚠️  The printer might not be reachable from this Mac.`);
      console.log(`   Make sure:`);
      console.log(`   1. The printer is powered on`);
      console.log(`   2. The printer is on the same network as this Mac`);
      console.log(`   3. The IP address is correct`);
      console.log(`   4. Firewall isn't blocking port ${port}`);
      process.exit(1);
    }

    process.exit(0);
  } catch (error) {
    logger.error('Failed to update printer IP', {
      printerId,
      ipAddress,
      error: error.message,
      stack: error.stack
    });
    console.error(`❌ Error: ${error.message}`);
    process.exit(1);
  }
}

// Get command line arguments
const args = process.argv.slice(2);
if (args.length < 2) {
  console.log('Usage: node test-printer-connection.js <printer_id> <ip_address> [port]');
  console.log('\nExample:');
  console.log('  node test-printer-connection.js zebra-station-4 172.20.10.15 9100');
  console.log('  node test-printer-connection.js 1 192.168.1.100');
  process.exit(1);
}

const printerId = args[0];
const ipAddress = args[1];
const port = args[2] ? parseInt(args[2], 10) : 9100;

if (isNaN(port) || port < 1 || port > 65535) {
  console.error('❌ Invalid port number. Must be between 1 and 65535.');
  process.exit(1);
}

updatePrinterIP(printerId, ipAddress, port);

