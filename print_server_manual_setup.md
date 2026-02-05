# Print Server Manual Setup Guide
## For Windows PC at 10.20.10.109

### Prerequisites
1. **Windows PC** with printers connected
2. **Node.js** installed (download from https://nodejs.org)
3. **Printers connected and configured** in Windows

### Step 1: Verify Node.js Installation
```cmd
node --version
npm --version
```

If Node.js is not installed:
1. Download from https://nodejs.org (LTS version)
2. Run the installer
3. Restart Command Prompt
4. Verify with the commands above

### Step 2: Create Print Server Directory
```cmd
mkdir "C:\print-server"
cd "C:\print-server"
```

### Step 3: Copy Files (from your project)
Copy all files from your project's `print-server/` directory to `C:\print-server\` on the Windows PC.

### Step 4: Install Dependencies
```cmd
cd "C:\print-server"
npm install
```

### Step 5: Check Printer Names (CRITICAL)
Your printer names in `server.js` MUST match Windows exactly:

**Method 1: Control Panel**
1. Open Control Panel → Devices and Printers
2. Note the exact printer names

**Method 2: PowerShell**
```powershell
Get-Printer | Select-Object Name
```

**Method 3: Command Prompt**
```cmd
powershell "Get-Printer | Select-Object Name | Format-Table -AutoSize"
```

### Step 6: Configure Printers in server.js
Edit `C:\print-server\server.js` and update the `printers` object:

```javascript
const printers = {
  'packout-printer': {
    name: 'Xerox B205 Multifunction Printer',  // ← Must match Windows printer name exactly
    connectionType: 'USB',
    connectionString: 'Xerox B205 Multifunction Printer',  // ← Must match Windows printer name exactly
    ipAddress: null,
    port: 9100
  },
  'office-printer': {
    name: 'HP OfficeJet Pro 8710',  // ← Must match Windows printer name exactly
    connectionType: 'TCP',
    connectionString: 'HP OfficeJet Pro 8710',
    ipAddress: '192.168.1.74',  // ← Update with actual printer IP if different
    port: 9100
  },
  'packout-label-printer': {
    name: 'ZDesigner ZT411-300dpi ZPL',  // ← Must match Windows printer name exactly
    connectionType: 'USB',
    connectionString: 'ZDesigner ZT411-300dpi ZPL',  // ← Must match Windows printer name exactly
    ipAddress: null,
    port: 9100
  }
};
```

### Step 7: Install PM2 (Process Manager)
```cmd
npm install -g pm2
```

### Step 8: Create Logs Directory
```cmd
mkdir logs
```

### Step 9: Test the Server Locally
```cmd
node server.js
```

In another Command Prompt window, test:
```cmd
curl http://localhost:4177/health
```

Expected response:
```json
{
  "status": "ok",
  "service": "print-server",
  "printers": ["packout-printer", "office-printer", "packout-label-printer"],
  "timestamp": "2026-XX-XX..."
}
```

### Step 10: Stop Test Server
Press `Ctrl+C` to stop the test server.

### Step 11: Start with PM2
```cmd
pm2 start ecosystem.config.js
pm2 save
pm2 list
```

You should see the print server running with status "online".

### Step 12: Configure Windows Firewall (ADMIN REQUIRED)
**IMPORTANT: Run Command Prompt as Administrator**

```cmd
netsh advfirewall firewall add rule name="Print Server" dir=in action=allow protocol=TCP localport=4177
```

### Step 13: Setup Auto-Startup (ADMIN REQUIRED)
**Run Command Prompt as Administrator**

```cmd
schtasks /create /tn "Print Server Startup" /tr "C:\print-server\start-print-server.bat" /sc onlogon /rl highest /f
```

### Step 14: Test Remote Access
From the macOS backend server, test:

```bash
# Test health endpoint
curl http://10.20.10.109:4177/health

# Test a print job
curl -X POST http://10.20.10.109:4177/print \
  -H "Content-Type: application/json" \
  -d '{
    "zpl": "^XA^FO50,50^A0N,50,50^FDTEST PRINT^FS^XZ",
    "printer": "packout-printer",
    "copies": 1,
    "jobId": "test-001"
  }'
```

### Step 15: Verify Backend Configuration
Ensure your backend is configured to use the Windows print server:

- `PRIMARY_PRINT_SERVER=http://10.20.10.109:4177`
- `FALLBACK_PRINT_SERVER=http://10.20.10.109:4177`

---

## Troubleshooting

### Server Won't Start
```cmd
# Check if port 4177 is in use
netstat -ano | findstr :4177

# Kill process if needed
taskkill /PID <PID> /F
```

### Firewall Issues
```cmd
# Check firewall rules
netsh advfirewall firewall show rule name="Print Server"

# Delete and re-add if needed
netsh advfirewall firewall delete rule name="Print Server"
netsh advfirewall firewall add rule name="Print Server" dir=in action=allow protocol=TCP localport=4177
```

### Printer Issues
```cmd
# Test Windows printing directly
rundll32.exe printui.dll,PrintUIEntry /dd /c\\localhost /n"Xerox B205 Multifunction Printer"
rundll32.exe printui.dll,PrintUIEntry /dd /c\\localhost /n"ZDesigner ZT411-300dpi ZPL"

# Re-add printers if needed
rundll32.exe printui.dll,PrintUIEntry /dd /c\\localhost /n"Xerox B205 Multifunction Printer"
rundll32.exe printui.dll,PrintUIEntry /dd /c\\localhost /n"ZDesigner ZT411-300dpi ZPL"
```

### PM2 Issues
```cmd
# Restart PM2
pm2 restart print-server

# Check logs
pm2 logs print-server

# Delete and restart
pm2 delete print-server
pm2 start ecosystem.config.js
```

---

## Current Printer Configuration

Based on server.js:
- **Packout Printer**: Xerox B205 Multifunction Printer (USB)
- **Office Printer**: HP OfficeJet Pro 8710 (Network: 192.168.1.74:9100)
- **Packout Label Printer**: ZDesigner ZT411-300dpi ZPL (USB)

**CRITICAL**: Printer names in server.js MUST exactly match the names shown in Windows Control Panel → Devices and Printers.

