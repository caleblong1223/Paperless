#!/usr/bin/env node

/**
 * Quick verification script for rework system fixes
 * Tests that all critical methods have fail-safe wrappers
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

console.log('🔍 Verifying Rework System Fail-Safe Implementation\n');

// Files to check
const filesToCheck = [
  {
    path: 'backend/services/reworkActionLogger.js',
    service: 'ReworkActionLogger',
    expectedMethod: '_safeQuery',
    minReplacements: 6
  },
  {
    path: 'backend/services/processCycleTracker.js',
    service: 'ProcessCycleTracker',
    expectedMethod: '_safeQuery',
    minReplacements: 12
  },
  {
    path: 'backend/services/failureClassificationService.js',
    service: 'FailureClassificationService',
    expectedMethod: '_safeQuery',
    minReplacements: 4
  },
  {
    path: 'backend/services/reEntryEngine.js',
    service: 'ReEntryEngine',
    expectedMethod: '_safeQuery',
    minReplacements: 6
  },
  {
    path: 'backend/services/workflowRoutingService.js',
    service: 'WorkflowRoutingService',
    expectedMethod: '_safeQuery',
    minReplacements: 6
  }
];

let allPassed = true;

for (const file of filesToCheck) {
  const fullPath = path.join(__dirname, file.path);
  
  try {
    const content = fs.readFileSync(fullPath, 'utf8');
    
    // Check if _safeQuery method exists
    const hasSafeMethod = content.includes(`async ${file.expectedMethod}(`);
    
    // Count how many times _safeQuery is called
    const safeQueryCalls = (content.match(/await this\._safeQuery\(/g) || []).length;
    
    // Count old unsafe calls (should be 0 or 1 if it's inside _safeQuery itself)
    // Extract _safeQuery method and _safeGetClient method to exclude from unsafe count
    const safeQueryMethod = content.match(/async _safeQuery\([^)]*\)[\s\S]*?^  }/m);
    const safeGetClientMethod = content.match(/async _safeGetClient\([^)]*\)[\s\S]*?^  }/m);
    let contentWithoutSafeMethods = content;
    if (safeQueryMethod) {
      contentWithoutSafeMethods = contentWithoutSafeMethods.replace(safeQueryMethod[0], '');
    }
    if (safeGetClientMethod) {
      contentWithoutSafeMethods = contentWithoutSafeMethods.replace(safeGetClientMethod[0], '');
    }
    
    // Exclude transaction client queries (client.query) - these are safe if obtained via _safeGetClient
    const unsafeCalls = (contentWithoutSafeMethods.match(/await this\.db\.query\(/g) || []).length;
    const unsafeDbManagerCalls = file.service === 'WorkflowRoutingService' 
      ? (contentWithoutSafeMethods.match(/await databaseManager\.query\(/g) || []).length 
      : 0;
    
    const totalUnsafe = unsafeCalls + unsafeDbManagerCalls;
    
    console.log(`\n📁 ${file.service}`);
    console.log(`   Path: ${file.path}`);
    
    if (!hasSafeMethod) {
      console.log(`   ❌ FAIL: ${file.expectedMethod}() method not found`);
      allPassed = false;
    } else {
      console.log(`   ✅ ${file.expectedMethod}() method exists`);
    }
    
    if (safeQueryCalls < file.minReplacements) {
      console.log(`   ⚠️  WARNING: Only ${safeQueryCalls} safe calls (expected at least ${file.minReplacements})`);
    } else {
      console.log(`   ✅ ${safeQueryCalls} safe query calls found`);
    }
    
    if (totalUnsafe > 0) {
      console.log(`   ❌ FAIL: ${totalUnsafe} unsafe database calls still present`);
      allPassed = false;
    } else {
      console.log(`   ✅ No unsafe database calls found`);
    }
    
  } catch (error) {
    console.log(`\n📁 ${file.service}`);
    console.log(`   ❌ ERROR: Could not read file - ${error.message}`);
    allPassed = false;
  }
}

// Check SSE endpoint fix
console.log(`\n📁 SSE Endpoint Protection`);
console.log(`   Path: backend/routes/rework.js`);

try {
  const routesPath = path.join(__dirname, 'backend/routes/rework.js');
  const routesContent = fs.readFileSync(routesPath, 'utf8');
  
  const hasSSEFlag = routesContent.includes('res.isSSE = true');
  const hasEndedFlag = routesContent.includes('res.sseEnded = false');
  const hasWritableCheck = routesContent.includes('if (!res.writableEnded)');
  
  if (hasSSEFlag && hasEndedFlag && hasWritableCheck) {
    console.log(`   ✅ SSE protection flags implemented`);
  } else {
    console.log(`   ❌ FAIL: SSE protection incomplete`);
    if (!hasSSEFlag) console.log(`      - Missing res.isSSE flag`);
    if (!hasEndedFlag) console.log(`      - Missing res.sseEnded flag`);
    if (!hasWritableCheck) console.log(`      - Missing writableEnded check`);
    allPassed = false;
  }
} catch (error) {
  console.log(`   ❌ ERROR: Could not verify SSE endpoint - ${error.message}`);
  allPassed = false;
}

// Check performance middleware fix
console.log(`\n📁 Performance Middleware`);
console.log(`   Path: backend/utils/performanceOptimizer.js`);

try {
  const perfPath = path.join(__dirname, 'backend/utils/performanceOptimizer.js');
  const perfContent = fs.readFileSync(perfPath, 'utf8');
  
  const hasSSESkip = perfContent.includes('if (res.isSSE || res.sseEnded)');
  const hasHeaderCheck = perfContent.includes('if (!res.headersSent)');
  
  if (hasSSESkip && hasHeaderCheck) {
    console.log(`   ✅ SSE bypass and header checks implemented`);
  } else {
    console.log(`   ❌ FAIL: Performance middleware protection incomplete`);
    if (!hasSSESkip) console.log(`      - Missing SSE skip logic`);
    if (!hasHeaderCheck) console.log(`      - Missing headersSent check`);
    allPassed = false;
  }
} catch (error) {
  console.log(`   ❌ ERROR: Could not verify performance middleware - ${error.message}`);
  allPassed = false;
}

// Final summary
console.log('\n' + '='.repeat(60));
if (allPassed) {
  console.log('✅ ALL CHECKS PASSED - Rework system is fail-safe!');
  console.log('\nNext steps:');
  console.log('1. Restart backend server: npm run backend:dev');
  console.log('2. Test rework dashboard in browser');
  console.log('3. Monitor logs for any errors');
  process.exit(0);
} else {
  console.log('❌ SOME CHECKS FAILED - Review errors above');
  console.log('\nPlease fix the issues before proceeding.');
  process.exit(1);
}
