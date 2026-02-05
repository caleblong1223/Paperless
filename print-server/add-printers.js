/**
 * Script to add default printer configurations
 * Run this on the backend server to create the printer configs
 */

// This would need to be run on the backend server with access to the database
// The frontend will then be able to load these printer configurations

const printers = [
  {
    name: 'Packout Printer',
    description: 'Primary Xerox printer for all documents',
    connection_type: 'USB',
    connection_string: 'Xerox B205 Multifunction Printer',
    ip_address: null,
    port: 9100,
    location: 'USB001',
    department: 'Production',
    connection_timeout: 5000,
    retry_attempts: 3,
    retry_delay: 1000,
    usb_port: 'USB001'
  },
  {
    name: 'Office Printer',
    description: 'HP OfficeJet fallback printer',
    connection_type: 'WSD',
    connection_string: 'HPI6FDA58',
    ip_address: '10.20.10.146',
    port: 3911,
    location: 'Network Printer',
    department: 'Office',
    connection_timeout: 5000,
    retry_attempts: 3,
    retry_delay: 1000
  },
  {
    name: 'Packout Label Printer',
    description: 'Zebra printer for barcode labels',
    connection_type: 'USB',
    connection_string: 'ZDesigner ZT411-300dpi ZPL',
    ip_address: null,
    port: 9100,
    location: 'USB001',
    department: 'Production',
    connection_timeout: 5000,
    retry_attempts: 3,
    retry_delay: 1000,
    usb_port: 'USB001'
  }
];

console.log('Printer configurations to add:');
console.log(JSON.stringify(printers, null, 2));

// Note: This script needs to be run on the backend server
// The actual API calls would be made through the backend's printer management endpoints