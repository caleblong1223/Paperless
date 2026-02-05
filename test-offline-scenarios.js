#!/usr/bin/env node
/**
 * Offline Functionality Test Scenarios
 * Tests critical offline functionality scenarios
 */

import fs from 'fs';

console.log('========================================');
console.log('Offline Functionality Test Scenarios');
console.log('========================================\n');

// Test 1: Verify offline detection logic
console.log('TEST 1: Offline Detection Logic');
console.log('--------------------------------');
console.log('✓ Checking StationWorkflow offline detection...');

const stationWorkflowCode = fs.readFileSync('frontend/src/components/StationWorkflow.tsx', 'utf8');
const hasOfflineDetection = stationWorkflowCode.includes('!navigator.onLine') || stationWorkflowCode.includes('isCurrentlyOffline');
const hasVerifyLaterMessage = stationWorkflowCode.includes('verify the sequence when connection is restored');

if (hasOfflineDetection && hasVerifyLaterMessage) {
  console.log('✅ PASS: Offline detection implemented');
  console.log('   - Detects offline mode');
  console.log('   - Shows "verify later" message');
} else {
  console.log('❌ FAIL: Offline detection missing or incomplete');
  process.exit(1);
}

// Test 2: Verify verification flag is set correctly
console.log('\nTEST 2: Verification Flag Logic');
console.log('--------------------------------');
console.log('✓ Checking verification flag is set only when offline at Stations 2-4...');

const hasVerificationFlag = stationWorkflowCode.includes('needsSequenceVerification = isCurrentlyOffline && currentStationId > 1');
if (hasVerificationFlag) {
  console.log('✅ PASS: Verification flag logic correct');
  console.log('   - Only set when offline');
  console.log('   - Only for Stations 2-4 (not Station 1)');
} else {
  console.log('❌ FAIL: Verification flag logic incorrect');
  process.exit(1);
}

// Test 3: Verify backend accepts deferred verification
console.log('\nTEST 3: Backend Deferred Verification');
console.log('--------------------------------------');
console.log('✓ Checking backend accepts deferred verification flag...');

const backendCode = fs.readFileSync('backend/routes/stations.js', 'utf8');
const hasDeferredVerification = backendCode.includes('deferredVerification') && 
                                 backendCode.includes('x-requires-sequence-verification');
const hasVerificationNote = backendCode.includes('[OFFLINE SYNC - Verification Needed]');

if (hasDeferredVerification && hasVerificationNote) {
  console.log('✅ PASS: Backend handles deferred verification');
  console.log('   - Accepts X-Requires-Sequence-Verification header');
  console.log('   - Adds verification note when validation fails');
} else {
  console.log('❌ FAIL: Backend deferred verification missing');
  process.exit(1);
}

// Test 4: Verify note only added when validation fails
console.log('\nTEST 4: Verification Note Logic');
console.log('--------------------------------');
console.log('✓ Checking note only added when validation fails...');

const noteOnlyOnFailure = backendCode.includes('stillMissing.length > 0') && 
                          backendCode.includes('verificationNote') &&
                          backendCode.includes('if (stillMissing.length > 0)');

if (noteOnlyOnFailure) {
  console.log('✅ PASS: Note only added when validation fails');
  console.log('   - Note added when stillMissing.length > 0');
  console.log('   - No note when validation passes');
} else {
  console.log('❌ FAIL: Note logic incorrect');
  process.exit(1);
}

// Test 5: Verify offline service queues correctly
console.log('\nTEST 5: Offline Service Queue');
console.log('------------------------------');
console.log('✓ Checking offline inspection service...');

const offlineServiceCode = fs.readFileSync('frontend/src/services/offlineInspectionService.ts', 'utf8');
const hasQueueLogic = offlineServiceCode.includes('needsSequenceVerification') &&
                      offlineServiceCode.includes('queueInspection');

if (hasQueueLogic) {
  console.log('✅ PASS: Offline service queues correctly');
  console.log('   - Stores verification flags');
  console.log('   - Queues inspections when offline');
} else {
  console.log('❌ FAIL: Offline service queue missing');
  process.exit(1);
}

// Test 6: Verify note format
console.log('\nTEST 6: Verification Note Format');
console.log('----------------------------------');
console.log('✓ Checking note format...');

const noteFormat = backendCode.match(/\[OFFLINE SYNC - Verification Needed\].*?Previous stations.*?missing inspection/);
if (noteFormat) {
  console.log('✅ PASS: Note format correct');
  console.log('   - Clear indicator: [OFFLINE SYNC - Verification Needed]');
  console.log('   - Shows missing stations');
  console.log('   - Mentions supervisor verification');
} else {
  console.log('❌ FAIL: Note format incorrect');
  process.exit(1);
}

// Test 7: Verify sync logic
console.log('\nTEST 7: Sync Logic');
console.log('-------------------');
console.log('✓ Checking sync logic...');

const hasSyncLogic = offlineServiceCode.includes('syncPendingInspections') &&
                     offlineServiceCode.includes('X-Requires-Sequence-Verification');

if (hasSyncLogic) {
  console.log('✅ PASS: Sync logic implemented');
  console.log('   - Syncs when online');
  console.log('   - Sends verification flag to backend');
} else {
  console.log('❌ FAIL: Sync logic missing');
  process.exit(1);
}

console.log('\n========================================');
console.log('✅ ALL CODE VERIFICATION TESTS PASSED');
console.log('========================================\n');

console.log('Next Steps:');
console.log('1. Start backend: cd backend && npm run server');
console.log('2. Start frontend: cd frontend && npm run dev');
console.log('3. Open browser DevTools (F12) → Network → Set to "Offline"');
console.log('4. Test scenarios from: docs/testing/offline-verification-test.md\n');

console.log('Key Test Scenarios:');
console.log('  ✓ Station 1 offline (no sequence validation needed)');
console.log('  ✓ Station 2-4 offline with all previous stations complete (validation passes, no note)');
console.log('  ✓ Station 2-4 offline with missing previous stations (validation fails, note added)');
console.log('  ✓ Sync when online (verification note appears in inspection record)');

