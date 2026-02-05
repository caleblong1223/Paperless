# Windows Print Server Setup Guide

## ✅ Printer Configuration - Name vs ConnectionString

**Answer: YES, they should match!** For consistency and to avoid confusion, the `name` and `connectionString` fields should be identical.

### Why They Need to Match
- `name`: Display name used in logs and API responses
- `connectionString`: The actual printer name that Windows uses for printing commands
- **Best Practice**: Keep them the same to avoid confusion

### Current Configuration (Final)
```javascript
const printers = {
  'packout-printer': {
    name: 'Xerox B205 Multifunction Printer',           // ← Packout printer (USB)
    connectionString: 'Xerox B205 Multifunction Printer', // ← Windows printer name (MUST MATCH)
    connectionType: 'USB',
    ipAddress: null,
    port: 9100
  },
  'office-printer': {
    name: 'HP OfficeJet Pro 8710',           // ← Office printer (TCP Network)
    connectionString: 'HP OfficeJet Pro 8710',
    connectionType: 'TCP',  // ← Network connection
    ipAddress: '192.168.1.74',  // ← Printer IP address
    port: 9100  // ← Network printing port
  },
  'packout-label-printer': {
    name: 'ZDesigner ZT411-300dpi ZPL',           // ← Label printer (USB)
    connectionString: 'ZDesigner ZT411-300dpi ZPL', // ← Windows printer name (MUST MATCH)
    connectionType: 'USB',
    ipAddress: null,
    port: 9100
  }
};
```

## 🔍 How to Find Your Windows Printer Names

### Method 1: Use the Provided Script
1. Run `check-windows-printers.bat` (double-click it)
2. Copy the exact printer names shown

### Method 2: Manual Check
1. Open **Control Panel** → **Devices and Printers**
2. Note the exact names (including spaces and capitalization)
3. Or run this PowerShell command:
   ```powershell
   Get-Printer | Select-Object Name
   ```

### Method 3: Command Prompt
```cmd
powershell "Get-Printer | Select-Object Name | Format-Table -AutoSize"
```

## 📋 Common Windows Printer Names

Examples of what you might see:
- `ZDesigner ZT411-300dpi ZPL`
- `Xerox B205 Multifunction Printer`
- `HP OfficeJet Pro 8710`
- `Microsoft Print to PDF`
- `Fax`

## ⚠️ Important Notes

### Case Sensitivity
Printer names are **case-sensitive** on Windows. Use the exact capitalization shown in Control Panel.

### Spaces and Special Characters
Include all spaces and special characters exactly as shown.

### Network Printers
If using network printers:
```javascript
'network-printer': {
  name: 'Network Printer Name',
  connectionString: 'Network Printer Name',
  connectionType: 'TCP',  // Use TCP for network
  ipAddress: '192.168.1.100',  // Printer IP address
  port: 9100  // Usually 9100 for raw printing
}
```

### USB vs Network
- **USB Printers**: `connectionType: 'USB'`, `connectionString: 'Printer Name'`
- **Network Printers**: `connectionType: 'TCP'`, `ipAddress: 'printer.ip'`

## 🧪 Testing Your Configuration

1. Update `server.js` with your printer names
2. Start the print server: `npm start`
3. Test a print job:
   ```cmd
   curl -X POST http://localhost:4177/print -H "Content-Type: application/json" -d "{\"zpl\":\"^XA^FO50,50^A0N,50,50^FDTEST^FS^XZ\",\"printer\":\"packout-printer\",\"copies\":1,\"jobId\":\"test-001\"}"
   ```

4. Check if the printer produces output

## 🔧 Troubleshooting

### "Printer not found" error
- Double-check the exact printer name in Control Panel
- Ensure the printer is online and has paper
- Try printing a test page from Windows directly first

### Print command fails
- Run the print server as Administrator
- Check Windows Event Viewer for printer errors
- Verify printer drivers are installed

### Connection issues
- Ensure Windows Firewall allows port 4177
- Test with `curl http://localhost:4177/health`

## 📞 Support

If you need help:
1. Run `check-windows-printers.bat` to see available printers
2. Copy the exact names to `server.js`
3. Test with the curl command above
4. Check `logs/pm2-error.log` for detailed error messages