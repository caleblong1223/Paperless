# Print Server Setup Guide

This guide explains how to set up the print server architecture where the backend sends print jobs to a print server, which then handles printing to connected printers.

## Architecture Overview

```
macOS Backend Server → Print Server (Windows PC) → USB/Ethernet Printers
```

1. **Backend Server** (macOS): Generates ZPL and sends print jobs via HTTP
2. **Print Server** (Windows PC): Receives print jobs and routes to printers
3. **Printers**: Connected via USB, Ethernet, or network

## Print Server Requirements

The print server must:
- Listen on port `4177` (default) or configure via environment variables
- Accept POST requests to `/print` endpoint
- Handle JSON payload: `{ zpl, printer, copies, jobId }`
- Send ZPL data to the specified printer
- Return HTTP 200 on success

## Option 1: Simple Node.js Print Server (Recommended)

### Step 1: Create Print Server on Windows PC

Create a new directory on Windows PC and set up a simple print server:

```bash
mkdir print-server
cd print-server
npm init -y
npm install express net
```

### Step 2: Create Print Server Script

Create `server.js`:

```javascript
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

// Printer configurations
const printers = {
  'zebra-station-4': {
    name: 'Zebra ZT410 - Station 4',
    connectionType: 'USB', // or 'TCP', 'USB'
    connectionString: 'Zebra ZT410 - Station 4', // Windows printer name for USB
    ipAddress: null, // For TCP/IP: '192.168.254.254'
    port: 9100
  }
  // Add more printers as needed
};

// Middleware
app.use(express.json({ limit: '10mb' }));

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'ok', service: 'print-server' });
});

// Print endpoint
app.post('/print', async (req, res) => {
  const { zpl, printer: printerId, copies = 1, jobId } = req.body;

  if (!zpl) {
    return res.status(400).json({ error: 'ZPL data is required' });
  }

  if (!printerId) {
    return res.status(400).json({ error: 'Printer ID is required' });
  }

  const printer = printers[printerId];
  if (!printer) {
    return res.status(404).json({ error: `Printer not found: ${printerId}` });
  }

  try {
    console.log(`[${new Date().toISOString()}] Print job ${jobId || 'unknown'}: ${copies} copy(ies) to ${printer.name}`);

    // Send to printer
    for (let i = 0; i < copies; i++) {
      if (printer.connectionType === 'USB' && printer.connectionString) {
        // Use Windows print command for USB printers
        await printViaSystem(printer.connectionString, zpl);
      } else if (printer.ipAddress) {
        // Use TCP/IP for network printers
        await printViaTCP(printer.ipAddress, printer.port || 9100, zpl);
      } else {
        throw new Error(`No connection method configured for printer ${printerId}`);
      }

      if (i < copies - 1) {
        await new Promise(resolve => setTimeout(resolve, 500));
      }
    }

    res.json({ 
      success: true, 
      message: `Printed ${copies} copy(ies) to ${printer.name}`,
      jobId 
    });
  } catch (error) {
    console.error(`[${new Date().toISOString()}] Print error:`, error.message);
    res.status(500).json({ 
      error: 'Print failed', 
      message: error.message,
      jobId 
    });
  }
});

// Print via Windows system printer (USB)
async function printViaSystem(printerName, zpl) {
  const tempFile = join(tmpdir(), `zpl_${Date.now()}_${Math.random().toString(36).substring(7)}.zpl`);
  
  try {
    await writeFile(tempFile, zpl, 'utf8');
    const command = `print /D:"${printerName}" /RAW "${tempFile}"`;
    
    const { stdout, stderr } = await execAsync(command, {
      timeout: 30000,
      maxBuffer: 10 * 1024 * 1024
    });

    if (stderr && !stderr.includes('is currently being printed') && !stderr.includes('is being printed')) {
      console.warn('Print command stderr:', stderr);
    }
  } finally {
    try {
      await unlink(tempFile);
    } catch (e) {
      // Ignore cleanup errors
    }
  }
}

// Print via TCP/IP
function printViaTCP(ipAddress, port, zpl) {
  return new Promise((resolve, reject) => {
    const socket = new net.Socket();
    let connected = false;

    const timeout = setTimeout(() => {
      if (!connected) {
        socket.destroy();
        reject(new Error(`Connection timeout to ${ipAddress}:${port}`));
      }
    }, 10000);

    socket.connect(port, ipAddress, () => {
      connected = true;
      socket.write(zpl, 'utf8', (err) => {
        if (err) {
          clearTimeout(timeout);
          socket.destroy();
          reject(err);
        } else {
          socket.end(() => {
            clearTimeout(timeout);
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
  console.log(`Print server running on port ${PORT}`);
  console.log(`Available printers:`, Object.keys(printers).join(', '));
});
```

### Step 3: Create package.json Script

Add to `package.json`:
```json
{
  "scripts": {
    "start": "node server.js"
  }
}
```

### Step 4: Run Print Server

```bash
npm start
```

Or run as Windows service using `pm2` or `node-windows`:
```bash
npm install -g pm2
pm2 start server.js --name print-server
pm2 save
pm2 startup
```

## Option 2: Configure Backend to Use Print Server

### Step 1: Set Environment Variables

On the macOS backend server, set environment variables in `.env`:

```bash
PRIMARY_PRINT_SERVER=http://172.20.10.X:4177
FALLBACK_PRINT_SERVER=http://localhost:4177
```

Replace `172.20.10.X` with the Windows PC's IP address on the network.

### Step 2: Update Printer Configuration

The printer ID used in print jobs should match the printer ID in the print server's `printers` object:

- Backend uses: `zebra-station-4`
- Print server must have: `printers['zebra-station-4']`

### Step 3: Test Connection

From macOS backend, test the print server:
```bash
curl http://172.20.10.X:4177/health
```

Should return: `{"status":"ok","service":"print-server"}`

## Printer Configuration in Print Server

Update the `printers` object in the print server to match your setup:

### USB Printer (Connected to Windows PC)
```javascript
'zebra-station-4': {
  name: 'Zebra ZT410 - Station 4',
  connectionType: 'USB',
  connectionString: 'Zebra ZT410 - Station 4', // Exact Windows printer name
  ipAddress: null,
  port: null
}
```

### Network/Ethernet Printer
```javascript
'zebra-station-4': {
  name: 'Zebra ZT410 - Station 4',
  connectionType: 'TCP',
  connectionString: null,
  ipAddress: '192.168.254.254', // Printer's IP
  port: 9100
}
```

## Troubleshooting

### Print Server Not Reachable
- Check Windows Firewall allows port 4177
- Verify Windows PC and Mac are on same network
- Test with: `curl http://[WINDOWS_IP]:4177/health`

### Print Jobs Failing
- Check print server logs for errors
- Verify printer name matches Windows printer name exactly
- Test printer manually: `echo "Test" | print /D:"Printer Name" /RAW`

### Connection Timeouts
- Increase timeout in backend: `PRINT_SERVER_TIMEOUT=5000`
- Check network connectivity between Mac and Windows PC

## Security Considerations

- Add authentication to print server (API key, basic auth)
- Use HTTPS if printing over internet
- Restrict print server to local network only
- Add rate limiting to prevent abuse

