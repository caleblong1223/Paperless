import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { mkdirSync, mkdtempSync, cpSync, copyFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const summaryFilename = `offlineSync-summary-${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
const realOutputsDir = join(__dirname, 'k6', 'outputs');
mkdirSync(realOutputsDir, { recursive: true });
const finalSummaryPath = join(realOutputsDir, summaryFilename);

const env = {
  ...process.env,
  API_BASE_URL: process.env.API_BASE_URL || 'http://localhost:3000',
  PANEL_COUNT: process.env.PANEL_COUNT || '400',
  VUS: process.env.VUS || '12',
  DURATION: process.env.DURATION || '2m',
  SYNC_EVERY: process.env.SYNC_EVERY || '3',
  INCLUDE_DEFECTS: process.env.INCLUDE_DEFECTS || 'false',
  CYCLE_TIME_MS: process.env.CYCLE_TIME_MS || '1400'
};

const tempRoot = mkdtempSync(join(tmpdir(), 'k6-offline-ci-'));
const tempPerformanceDir = join(tempRoot, 'performance');
cpSync(__dirname, tempPerformanceDir, { recursive: true });

const tempSummaryDir = join(tempPerformanceDir, 'k6', 'outputs');
mkdirSync(tempSummaryDir, { recursive: true });
const tempSummaryPath = join(tempSummaryDir, summaryFilename);

const args = ['run', join('k6', 'offlineSync.js'), '--summary-export', join('k6', 'outputs', summaryFilename)];

const runTrendProcessor = () => {
  const processorPath = join(__dirname, 'processK6Summary.js');
  const trend = spawnSync('node', [processorPath], {
    stdio: 'inherit',
    env: process.env
  });
  if (trend.status !== 0) {
    console.warn('[perf] Trend summary processor exited with code', trend.status);
  }
};

console.log('[perf] Running k6 offline sync scenario with CI defaults...');
const result = spawnSync('k6', args, {
  stdio: 'inherit',
  env,
  cwd: tempPerformanceDir
});

try {
  if (result.status === 0) {
    copyFileSync(tempSummaryPath, finalSummaryPath);
  }
} catch (copyError) {
  console.warn('[perf] Unable to copy summary export:', copyError.message);
}

rmSync(tempRoot, { recursive: true, force: true });

if (result.status !== 0) {
  console.error('[perf] k6 offline sync run failed. See output above for details.');
  process.exit(result.status ?? 1);
}

console.log(`[perf] k6 offline sync run completed successfully. Summary written to ${finalSummaryPath}`);
runTrendProcessor();

