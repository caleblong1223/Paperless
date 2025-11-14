#!/usr/bin/env node

import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const OUTPUT_DIR = path.resolve(__dirname, 'k6', 'outputs');
const JSON_REPORT = path.join(OUTPUT_DIR, 'trend-summary.json');
const MD_REPORT = path.join(OUTPUT_DIR, 'trend-summary.md');

const toFixed = (value, digits = 2) =>
  typeof value === 'number' && Number.isFinite(value) ? Number(value).toFixed(digits) : 'n/a';

const collectThresholdBreaches = (metrics = {}) => {
  const breaches = [];
  for (const [metricName, metricValue] of Object.entries(metrics)) {
    const thresholds = metricValue?.thresholds;
    if (!thresholds) continue;
    const failed = Object.entries(thresholds)
      .filter(([, breached]) => breached === true)
      .map(([thresholdName]) => thresholdName);
    if (failed.length > 0) {
      breaches.push({ metric: metricName, thresholds: failed });
    }
  }
  return breaches;
};

const detectSuccessMetric = (metrics = {}) => {
  for (const [metricName, metricValue] of Object.entries(metrics)) {
    if (metricName.endsWith('success_rate') || metricName === 'checks') {
      if (typeof metricValue?.value === 'number') {
        return metricValue;
      }
    }
  }
  return null;
};

const pickLatencyMetric = (metrics = {}) =>
  metrics.station_latency ||
  metrics.sync_trigger_latency ||
  metrics.offline_panel_latency ||
  metrics.http_req_duration ||
  metrics.iteration_duration;

const normaliseScenarioName = (filename) => filename.split('-summary-')[0];

const formatMarkdownTable = (scenario, rows) => {
  const header = `### ${scenario}\n\n| Run | Recorded (UTC) | Success % | p95 Latency (ms) | Avg Latency (ms) | Iterations |`;
  const divider = '| --- | --- | --- | --- | --- | --- |';
  const body = rows
    .map((row, index) => {
      const runLabel = `#${rows.length - index}`;
      return `| ${runLabel} | ${row.recordedAt} | ${row.metrics.successPercent} | ${row.metrics.p95LatencyMs} | ${row.metrics.avgLatencyMs} | ${row.metrics.iterations} |`;
    })
    .join('\n');
  return `${header}\n${divider}\n${body}`;
};

const ensureOutputDir = async () => {
  await fs.mkdir(OUTPUT_DIR, { recursive: true });
};

const loadSummaries = async () => {
  const files = await fs.readdir(OUTPUT_DIR);
  const summaryFiles = files.filter((file) => file.endsWith('.json') && file.includes('-summary-'));

  const summaries = await Promise.all(
    summaryFiles.map(async (file) => {
      const filePath = path.join(OUTPUT_DIR, file);
      const content = await fs.readFile(filePath, 'utf-8');
      const json = JSON.parse(content);
      const stats = await fs.stat(filePath);
      const metrics = json.metrics || {};

      const scenario = normaliseScenarioName(file);
      const successMetric = detectSuccessMetric(metrics);
      const latencyMetric = pickLatencyMetric(metrics) || {};

      const successValue = successMetric?.value;
      const iterations = metrics.iterations?.count ?? metrics.iterations?.value ?? null;
      const breaches = collectThresholdBreaches(metrics);

      return {
        scenario,
        file,
        recordedAt: stats.mtime.toISOString(),
        metrics: {
          successPercent: successValue != null ? toFixed(successValue * 100, 2) : 'n/a',
          p95LatencyMs: latencyMetric?.['p(95)'] != null ? toFixed(latencyMetric['p(95)']) : 'n/a',
          avgLatencyMs: latencyMetric?.avg != null ? toFixed(latencyMetric.avg) : 'n/a',
          iterations: iterations != null ? iterations : 'n/a',
          thresholdBreaches: breaches
        }
      };
    })
  );

  return summaries.sort((a, b) => new Date(b.recordedAt) - new Date(a.recordedAt));
};

const writeJsonReport = async (summaries) => {
  const grouped = summaries.reduce((acc, summary) => {
    acc[summary.scenario] = acc[summary.scenario] || [];
    acc[summary.scenario].push(summary);
    return acc;
  }, {});

  const report = {
    generatedAt: new Date().toISOString(),
    scenarios: grouped
  };

  await fs.writeFile(JSON_REPORT, JSON.stringify(report, null, 2));
};

const writeMarkdownReport = async (summaries) => {
  const groupedMap = summaries.reduce((acc, summary) => {
    if (!acc.has(summary.scenario)) {
      acc.set(summary.scenario, []);
    }
    acc.get(summary.scenario).push(summary);
    return acc;
  }, new Map());

  const sections = [];
  sections.push('# k6 Performance Trend Summary', '');
  sections.push(`_Generated at ${new Date().toISOString()}_`, '');

  for (const [scenario, rows] of groupedMap.entries()) {
    sections.push(formatMarkdownTable(scenario, rows));
    sections.push('');
  }

  await fs.writeFile(MD_REPORT, sections.join('\n'));
};

const main = async () => {
  await ensureOutputDir();
  const summaries = await loadSummaries();

  if (summaries.length === 0) {
    console.warn('No k6 summary files found in', OUTPUT_DIR);
    return;
  }

  await writeJsonReport(summaries);
  await writeMarkdownReport(summaries);
  console.log(`Processed ${summaries.length} summary file(s).`);
  console.log(`JSON report: ${JSON_REPORT}`);
  console.log(`Markdown report: ${MD_REPORT}`);
};

main().catch((error) => {
  console.error('Failed to process k6 summaries:', error);
  process.exitCode = 1;
});
