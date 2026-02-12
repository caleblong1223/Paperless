/**
 * Print Server Configuration for Windows
 * Deploy this to your Windows print server at 10.20.10.109
 *
 * Copy this file to replace the printer configuration section in:
 * print-server/server.js on your Windows machine
 */

// Windows Printer configurations - Update these to match your Windows printers
const printers = {
  'packout-printer': {
    name: 'Packout Printer',
    connectionType: 'USB',
    connectionString: 'ZDesigner ZT411-300dpi ZPL', // Windows printer name
    ipAddress: null,
    port: 9100
  },
  'office-printer': {
    name: 'Office Printer',
    connectionType: 'USB',
    connectionString: 'Xerox B205 Multifunction Printer', // Windows printer name
    ipAddress: null,
    port: 9100
  },
  'packout-label-printer': {
    name: 'Packout Label Printer',
    connectionType: 'USB',
    connectionString: 'ZDesigner ZT411-300dpi ZPL', // Windows printer name
    ipAddress: null,
    port: 9100
  }
};

export { printers };