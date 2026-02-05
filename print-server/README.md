# Print Server

Print server that receives print jobs from the backend and routes them to connected printers.

**Configured Printers:**
- **Packout Printer** (USB): Primary Xerox printer for all documents
- **Office Printer** (WSD Network): HP OfficeJet fallback printer
- **Packout Label Printer** (USB): Zebra printer for barcode labels and ZPL printing

**Windows Setup Files:**
- `setup-windows.bat` - Complete automated setup (includes auto-startup)
- `start-print-server.bat` - Quick startup
- `test-print-server.bat` - Testing utilities
- `windows-auto-start.bat` - Additional auto-startup options

## Setup

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Configure printers in `server.js`:**
   - Update the `printers` object with your printer configurations
   - **USB Label Printer**: `connectionType: 'USB'`, `connectionString` = Windows printer name
   - **Network Office Printer**: `connectionType: 'WSD'`, `ipAddress` and `wsdEndpoint`
   - **Direct Network Printer**: `connectionType: 'TCP'`, `ipAddress` and `port`

3. **Start the server:**
   ```bash
   npm start
   ```

4. **Easy Windows Setup (Recommended):**
   ```cmd
   # Run the automated setup script (includes everything)
   setup-windows.bat

   # Or use npm scripts
   npm run windows-setup
   ```

   **Manual Setup:**
   ```cmd
   # Install PM2
   npm install -g pm2

   # Start server
   pm2 start ecosystem.config.js
   pm2 save

   # Setup auto-startup (Windows Task Scheduler)
   # See windows-auto-start.bat for automated setup
   ```

## Configuration

### Printer Use Cases

- **`packout-printer`**: Packout Printer - Primary Xerox printer for all documents (CSV, pallet sheets, reports)
- **`office-printer`**: Office Printer - HP OfficeJet fallback printer for documents
- **`packout-label-printer`**: Packout Label Printer - Zebra printer for barcode labels, pallet labels, and ZPL printing jobs

### Current Printer Configuration

- **Xerox B205 Multifunction Printer** (USB): Primary printer for documents
- **HP OfficeJet Pro 8139e** (WSD Network): Fallback printer for documents
- **ZDesigner ZT411-300dpi ZPL** (USB): For barcode labels and ZPL printing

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

### USB Printer (Primary)
```javascript
'packout-printer': {
  name: 'Packout Printer',
  connectionType: 'USB',
  connectionString: 'Xerox B205 Multifunction Printer',
  ipAddress: null,
  port: 9100
}
```

### WSD Network Printer (Fallback)
```javascript
'office-printer': {
  name: 'Office Printer',
  connectionType: 'WSD',
  connectionString: 'HPI6FDA58',
  ipAddress: '10.20.10.146',
  port: 3911,
  wsdEndpoint: 'b872172d-3dd0-40ff-ba29-078b1d8b64e0'
}
```

### USB Label Printer
```javascript
'packout-label-printer': {
  name: 'Packout Label Printer',
  connectionType: 'USB',
  connectionString: 'ZDesigner ZT411-300dpi ZPL',
  ipAddress: null,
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

2. **Test primary printer (Packout):**
   ```bash
   curl -X POST http://localhost:4177/print \
     -H "Content-Type: application/json" \
     -d '{
       "zpl": "[DOCUMENT_DATA]",
       "printer": "packout-printer",
       "copies": 1,
       "jobId": "test-001"
     }'
   ```

3. **Test fallback printer (Office):**
   ```bash
   curl -X POST http://localhost:4177/print \
     -H "Content-Type: application/json" \
     -d '{
       "zpl": "[DOCUMENT_DATA]",
       "printer": "office-printer",
       "copies": 1,
       "jobId": "test-002"
     }'
   ```

4. **Test label printer (Packout Label):**
   ```bash
   curl -X POST http://localhost:4177/print \
     -H "Content-Type: application/json" \
     -d '{
       "zpl": "^XA^FO50,50^A0N,50,50^FDTest Label^FS^XZ",
       "printer": "packout-label-printer",
       "copies": 1,
       "jobId": "label-001"
     }'
   ```

## Firewall

Make sure Windows Firewall allows incoming connections on port 4177:
- Windows Defender Firewall > Advanced Settings
- Inbound Rules > New Rule
- Port > TCP > 4177 > Allow connection

