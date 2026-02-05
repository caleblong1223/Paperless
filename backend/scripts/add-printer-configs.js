/**
 * Add Default Printer Configurations
 * Run with: node backend/scripts/add-printer-configs.js
 */

import { PrinterManagementService } from '../services/printerManagementService.js';
import { manufacturingLogger } from '../middleware/logger.js';

const logger = manufacturingLogger;
const printerService = new PrinterManagementService();

// Printer configurations to add
const printerConfigs = [
  {
    name: 'Packout Printer',
    description: 'Primary Xerox printer for all documents',
    connection_type: 'USB',
    connection_string: 'Xerox B205 Multifunction Printer',
    ip_address: null,
    port: 9100,
    location: 'Production Floor',
    department: 'Production',
    connection_timeout: 5000,
    retry_attempts: 3,
    retry_delay: 1000,
    usb_port: 'USB001',
    printer_type_id: 1, // Assuming there's a default printer type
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
    location: 'Production Floor',
    department: 'Production',
    connection_timeout: 5000,
    retry_attempts: 3,
    retry_delay: 1000,
    usb_port: 'USB001',
    printer_type_id: 1,
    is_active: true
  }
];

async function addPrinterConfigs() {
  console.log('🖨️  Adding printer configurations to database...\n');

  for (const [index, config] of printerConfigs.entries()) {
    try {
      console.log(`${index + 1}. Adding ${config.name}...`);

      const result = await printerService.createPrinterConfiguration(config, 1); // userId = 1 (admin)

      if (result.success) {
        console.log(`   ✅ ${config.name} added successfully (ID: ${result.data.id})`);
      } else {
        console.log(`   ❌ Failed to add ${config.name}: ${result.message}`);
      }
    } catch (error) {
      console.log(`   ❌ Error adding ${config.name}: ${error.message}`);
    }
    console.log('');
  }

  console.log('🎯 Checking current printer configurations...\n');

  try {
    const allPrinters = await printerService.getPrinterConfigurations({ is_active: true });
    console.log(`📋 Current printers in database: ${allPrinters.data.length}`);
    allPrinters.data.forEach((printer, index) => {
      console.log(`   ${index + 1}. ${printer.name} (${printer.connection_type}) - ${printer.status}`);
    });
  } catch (error) {
    console.log(`❌ Error checking printers: ${error.message}`);
  }

  console.log('\n✅ Printer configuration script completed!');
  process.exit(0);
}

// Run if called directly
if (import.meta.url === `file://${process.argv[1]}`) {
  addPrinterConfigs().catch(error => {
    console.error('❌ Script failed:', error);
    process.exit(1);
  });
}

export { addPrinterConfigs };