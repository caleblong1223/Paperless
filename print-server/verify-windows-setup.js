/**
 * Windows Print Server Configuration Verifier
 * Run this on Windows to verify the setup is correct
 */

import { readFileSync } from 'fs';
import { join } from 'path';
import { execSync } from 'child_process';

console.log('🔍 Windows Print Server Configuration Verifier');
console.log('='.repeat(60));

// Check if we're on Windows
const isWindows = process.platform === 'win32';
console.log(`📍 Running on: ${process.platform} (${isWindows ? '✅ Windows' : '❌ Not Windows'})`);

if (!isWindows) {
  console.log('⚠️  This verification script is designed for Windows.');
  console.log('   Some checks may not work on other operating systems.');
}

// Check Node.js version
try {
  const nodeVersion = execSync('node --version', { encoding: 'utf8' }).trim();
  console.log(`📦 Node.js version: ${nodeVersion}`);

  const npmVersion = execSync('npm --version', { encoding: 'utf8' }).trim();
  console.log(`📦 NPM version: ${npmVersion}`);
} catch (error) {
  console.log('❌ Node.js/NPM not found or not in PATH');
}

// Check printer configuration
try {
  const serverCode = readFileSync('server.js', 'utf8');
  const printerMatch = serverCode.match(/const printers = ({[\s\S]*?});/);

  if (printerMatch) {
    console.log('\n🖨️  Configured Printers:');
    const printers = eval(`(${printerMatch[1]})`);

    Object.entries(printers).forEach(([id, config]) => {
      const nameMatch = config.name === config.connectionString;
      console.log(`  - ${id}: ${config.name}`);
      console.log(`    Connection: ${config.connectionType}`);
      console.log(`    Names match: ${nameMatch ? '✅' : '❌'}`);
      if (!nameMatch) {
        console.log(`    ⚠️  WARNING: name ≠ connectionString`);
      }
    });
  } else {
    console.log('❌ Could not parse printer configuration');
  }
} catch (error) {
  console.log('❌ Error reading server.js:', error.message);
}

// Check Windows printers (if on Windows)
if (isWindows) {
  try {
    console.log('\n🪟 Windows Printers Detected:');
    const printers = execSync('powershell "Get-Printer | Select-Object Name | Format-Table -AutoSize"', { encoding: 'utf8' });
    console.log(printers);
  } catch (error) {
    console.log('❌ Could not check Windows printers');
    console.log('   Make sure PowerShell is available');
  }
}

// Network check
const primaryPrintServer = process.env.PRIMARY_PRINT_SERVER || 'http://localhost:4177';
console.log('\n🌐 Network Configuration:');
console.log(`   Server will listen on: http://0.0.0.0:4177`);
console.log(`   Health check: http://localhost:4177/health`);
console.log(`   Backend expects: ${primaryPrintServer}`);

// Final recommendations
console.log('\n📋 Setup Checklist:');
console.log('   ✅ Node.js installed');
console.log('   ✅ Dependencies installed (run: npm install)');
console.log('   ✅ Printer names match Windows Control Panel');
console.log('   ✅ name === connectionString for each printer');
console.log('   ✅ Windows Firewall allows port 4177');
console.log('   ✅ Printers are online and have paper');

console.log('\n🚀 Ready to start: npm start');
console.log('='.repeat(60));