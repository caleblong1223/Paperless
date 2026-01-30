# Print Server

Print server that receives print jobs from the backend and routes them to connected printers.

## Setup

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Configure printers in `server.js`:**
   - Update the `printers` object with your printer configurations
   - For USB printers: Set `connectionType: 'USB'` and `connectionString` to Windows printer name
   - For network printers: Set `connectionType: 'TCP'` and `ipAddress`/`port`

3. **Start the server:**
   ```bash
   npm start
   ```

4. **Run as Windows service with PM2 (recommended):**
   ```bash
   npm install -g pm2
   pm2 start ecosystem.config.js
   pm2 save
   pm2 startup
   ```
   
   Or start directly:
   ```bash
   pm2 start server.js --name print-server
   pm2 save
   pm2 startup
   ```
   
   **Note:** `pm2 startup` will give you a command to run as Administrator to enable auto-start on boot.

## Configuration

### USB Printer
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
  ipAddress: '192.168.254.254',
  port: 9100
}
```

## Backend Configuration

On the macOS backend server, set environment variables:

```bash
PRIMARY_PRINT_SERVER=http://[WINDOWS_PC_IP]:4177
FALLBACK_PRINT_SERVER=http://localhost:4177
```

Replace `[WINDOWS_PC_IP]` with the Windows PC's IP address (e.g., `172.20.10.5`).

## Testing

1. **Health check:**
   ```bash
   curl http://localhost:4177/health
   ```

2. **Test print:**
   ```bash
   curl -X POST http://localhost:4177/print \
     -H "Content-Type: application/json" \
     -d '{
       "zpl": "^XA^FO50,50^A0N,50,50^FDTest^FS^XZ",
       "printer": "zebra-station-4",
       "copies": 1,
       "jobId": "test-123"
     }'
   ```

## Firewall

Make sure Windows Firewall allows incoming connections on port 4177:
- Windows Defender Firewall > Advanced Settings
- Inbound Rules > New Rule
- Port > TCP > 4177 > Allow connection

