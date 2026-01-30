# Windows Print Server Setup Guide

This guide explains how to set up your Windows PC as a print server so the macOS backend can print to a USB printer connected to Windows.

## Step 1: Share the Printer on Windows PC

1. **Open Windows Settings**
   - Press `Windows Key + I`
   - Go to **Devices** > **Printers & scanners**

2. **Find Your Printer**
   - Locate your Zebra printer in the list
   - Click on it, then click **Manage**

3. **Share the Printer**
   - Click **Printer properties**
   - Go to the **Sharing** tab
   - Check **Share this printer**
   - Enter a **Share name** (e.g., `ZebraZT410-Station4`)
   - Note the exact share name - you'll need it later
   - Click **OK**

4. **Enable File and Printer Sharing** (if not already enabled)
   - Open **Control Panel** > **Network and Sharing Center**
   - Click **Change advanced sharing settings**
   - Under **Private** profile:
     - Turn on **Network discovery**
     - Turn on **File and printer sharing**
   - Click **Save changes**

5. **Note Your Windows PC's Network Name**
   - Open **Control Panel** > **System**
   - Note the **Computer name** (e.g., `DESKTOP-ABC123`)
   - Or find it in Settings > System > About > Device name

## Step 2: Add Shared Printer on macOS

1. **Open System Settings** (or System Preferences on older macOS)
   - Go to **Printers & Scanners**

2. **Add Printer**
   - Click the **+** button
   - Select **Windows** tab (or **IP** tab if Windows tab not available)
   - In the **Address** field, enter: `smb://[WINDOWS_PC_NAME]/[PRINTER_SHARE_NAME]`
     - Example: `smb://DESKTOP-ABC123/ZebraZT410-Station4`
   - Or use IP address: `smb://[WINDOWS_IP]/[PRINTER_SHARE_NAME]`
     - Example: `smb://172.20.10.5/ZebraZT410-Station4`
   - Select **Generic PostScript Printer** or **Generic PCL Printer** as the driver
   - Click **Add**

3. **Test Print**
   - Print a test page to verify it works

4. **Note the Printer Name**
   - The printer name in macOS (e.g., `ZebraZT410-Station4` or `Zebra ZT410 - Station 4`)
   - This is what you'll use in the `connection_string` field

## Step 3: Configure the Application

Update the printer configuration in the database or code to use the macOS printer name:

```sql
-- If using database
UPDATE printer_configurations 
SET connection_string = 'ZebraZT410-Station4'  -- Use the exact name from macOS
WHERE name = 'Zebra ZT410 - Station 4';
```

Or update in code:
```javascript
{
  id: 'zebra-station-4',
  name: 'Zebra ZT410 - Station 4',
  connectionString: 'ZebraZT410-Station4',  // macOS printer name
  // Remove or leave ipAddress as fallback
}
```

## Step 4: Verify Setup

1. **Check Printer is Available on macOS**
   ```bash
   lpstat -p
   ```
   You should see your printer listed

2. **Test from Command Line**
   ```bash
   echo "Test" | lpr -P "ZebraZT410-Station4"
   ```

3. **Try Printing from Application**
   - Use the direct print feature
   - The system should now use macOS print spooler
   - Which will route to the Windows shared printer
   - Which will print to the USB printer

## Troubleshooting

### Printer Not Found on macOS
- Verify Windows PC and Mac are on the same network
- Check Windows Firewall allows File and Printer Sharing
- Try using IP address instead of computer name: `smb://172.20.10.5/ZebraZT410-Station4`

### Authentication Issues
- You may need to enter Windows credentials when adding the printer
- Or set up a Windows user account for printing

### Print Jobs Not Working
- Check Windows Event Viewer for printer errors
- Verify the printer is online and has paper
- Check macOS Console for print spooler errors

## Alternative: Direct TCP/IP (If Printer Supports Network)

If your printer supports Ethernet network printing:
1. Connect printer to network router/switch
2. Configure printer with static IP on same network as Mac (172.20.10.x)
3. Use TCP/IP printing directly (no Windows PC needed)

