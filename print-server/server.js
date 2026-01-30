/**
 * Print Server
 * Receives print jobs from backend and routes to connected printers
 * Run on Windows PC where printers are connected
 */

const express = require('express');
const net = require('net');
const { exec } = require('child_process');
const { promisify } = require('util');
const { writeFile, unlink } = require('fs/promises');
const { join } = require('path');
const { tmpdir } = require('os');

const execAsync = promisify(exec);
const app = express();
const PORT = process.env.PORT || 4177;

// Printer configurations - Update these to match your printers
const printers = {
  'zebra-station-4': {
    name: 'Zebra ZT410 - Station 4',
    connectionType: 'USB', // 'USB' or 'TCP'
    connectionString: 'Zebra ZT410 - Station 4', // Windows printer name for USB
    ipAddress: null, // For TCP/IP: '192.168.254.254'
    port: 9100
  }
  // Add more printers as needed:
  // 'printer-2': {
  //   name: 'Another Printer',
  //   connectionType: 'TCP',
  //   connectionString: null,
  //   ipAddress: '192.168.1.100',
  //   port: 9100
  // }
};

// Middleware
app.use(express.json({ limit: '10mb' }));

// CORS headers (if needed)
app.use((req, res, next) => {
  res.header('Access-Control-Allow-Origin', '*');
  res.header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.header('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') {
    return res.sendStatus(200);
  }
  next();
});

// Health check endpoint
app.get('/health', (req, res) => {
  res.json({ 
    status: 'ok', 
    service: 'print-server',
    printers: Object.keys(printers),
    timestamp: new Date().toISOString()
  });
});

// Print endpoint
app.post('/print', async (req, res) => {
  const { zpl, printer: printerId, copies = 1, jobId } = req.body;

  console.log(`[${new Date().toISOString()}] Received print job:`, {
    jobId,
    printerId,
    copies,
    zplLength: zpl?.length || 0
  });

  // Validation
  if (!zpl) {
    console.error('Missing ZPL data');
    return res.status(400).json({ error: 'ZPL data is required' });
  }

  if (!printerId) {
    console.error('Missing printer ID');
    return res.status(400).json({ error: 'Printer ID is required' });
  }

  const printer = printers[printerId];
  if (!printer) {
    console.error(`Printer not found: ${printerId}`);
    return res.status(404).json({ 
      error: `Printer not found: ${printerId}`,
      availablePrinters: Object.keys(printers)
    });
  }

  try {
    console.log(`Printing ${copies} copy(ies) to ${printer.name} (${printer.connectionType})`);

    // Send to printer
    for (let i = 0; i < copies; i++) {
      if (printer.connectionType === 'USB' && printer.connectionString) {
        // Use Windows print command for USB printers
        await printViaSystem(printer.connectionString, zpl);
        console.log(`Copy ${i + 1}/${copies} sent via USB`);
      } else if (printer.connectionType === 'TCP' && printer.ipAddress) {
        // Use TCP/IP for network printers
        await printViaTCP(printer.ipAddress, printer.port || 9100, zpl);
        console.log(`Copy ${i + 1}/${copies} sent via TCP/IP`);
      } else {
        throw new Error(`No valid connection method configured for printer ${printerId}. Check connectionType, connectionString, and ipAddress.`);
      }

      // Small delay between copies
      if (i < copies - 1) {
        await new Promise(resolve => setTimeout(resolve, 500));
      }
    }

    console.log(`[${new Date().toISOString()}] Print job ${jobId || 'unknown'} completed successfully`);
    
    res.json({ 
      success: true, 
      message: `Printed ${copies} copy(ies) to ${printer.name}`,
      jobId,
      printer: printer.name,
      copies
    });
  } catch (error) {
    console.error(`[${new Date().toISOString()}] Print error:`, error.message);
    res.status(500).json({ 
      success: false,
      error: 'Print failed', 
      message: error.message,
      jobId,
      printer: printer.name
    });
  }
});

/**
 * Print via Windows system printer (USB, Bluetooth, etc.)
 */
async function printViaSystem(printerName, zpl) {
  const tempFile = join(tmpdir(), `zpl_${Date.now()}_${Math.random().toString(36).substring(7)}.zpl`);
  
  try {
    await writeFile(tempFile, zpl, 'utf8');
    const command = `print /D:"${printerName}" /RAW "${tempFile}"`;
    
    console.log(`Executing: ${command}`);
    
    const { stdout, stderr } = await execAsync(command, {
      timeout: 30000,
      maxBuffer: 10 * 1024 * 1024
    });

    // Windows print command may output to stderr even on success
    if (stderr && !stderr.includes('is currently being printed') && !stderr.includes('is being printed')) {
      console.warn('Print command stderr:', stderr);
    }
    
    if (stdout) {
      console.log('Print command stdout:', stdout);
    }
  } finally {
    try {
      await unlink(tempFile);
    } catch (e) {
      console.warn('Failed to delete temp file:', e.message);
    }
  }
}

/**
 * Print via TCP/IP socket
 */
function printViaTCP(ipAddress, port, zpl) {
  return new Promise((resolve, reject) => {
    const socket = new net.Socket();
    let connected = false;
    let dataSent = false;

    const timeout = setTimeout(() => {
      if (!connected || !dataSent) {
        socket.destroy();
        reject(new Error(`Connection timeout to ${ipAddress}:${port}`));
      }
    }, 10000);

    socket.connect(port, ipAddress, () => {
      connected = true;
      console.log(`Connected to printer ${ipAddress}:${port}`);
      
      socket.write(zpl, 'utf8', (err) => {
        if (err) {
          clearTimeout(timeout);
          socket.destroy();
          reject(err);
        } else {
          dataSent = true;
          socket.end(() => {
            clearTimeout(timeout);
            console.log(`ZPL sent to ${ipAddress}:${port}`);
            resolve();
          });
        }
      });
    });

    socket.on('error', (err) => {
      clearTimeout(timeout);
      reject(err);
    });
  });
}

// Start server
app.listen(PORT, '0.0.0.0', () => {
  console.log('='.repeat(60));
  console.log(`Print Server running on port ${PORT}`);
  console.log(`Listening on: http://0.0.0.0:${PORT}`);
  console.log(`Health check: http://localhost:${PORT}/health`);
  console.log('='.repeat(60));
  console.log('Available printers:');
  Object.entries(printers).forEach(([id, config]) => {
    console.log(`  - ${id}: ${config.name} (${config.connectionType})`);
  });
  console.log('='.repeat(60));
});

// Handle graceful shutdown
process.on('SIGINT', () => {
  console.log('\nShutting down print server...');
  process.exit(0);
});

process.on('SIGTERM', () => {
  console.log('\nShutting down print server...');
  process.exit(0);
});

