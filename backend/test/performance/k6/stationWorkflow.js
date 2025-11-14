import http from 'k6/http';
import { check, sleep } from 'k6';
import { Trend, Rate, Counter } from 'k6/metrics';
import { SharedArray } from 'k6/data';

import { buildK6ScenarioDataset, buildScanPayloadFromTemplate } from '../fixtures/performanceFixtures.js';
import { loadPerfConfig, mergeThresholds } from './utils/index.js';

const config = loadPerfConfig();
const MAX_FAILURE_LOGS = Number(__ENV.LOG_FAILURES || 0);
let failureLogCount = 0;

const scenarioData = new SharedArray('station-workflow-dataset', () => {
  const dataset = buildK6ScenarioDataset({
    panelCount: Number(__ENV.PANEL_COUNT || 400),
    panelType: __ENV.PANEL_TYPE || 'TYPE_60',
    stationIds: config.stationIds,
    cycleTimeMs: Number(__ENV.CYCLE_TIME_MS || 1450),
    includeDefects: (__ENV.INCLUDE_DEFECTS || 'false').toLowerCase() === 'true',
    includeSyncQueue: false
  });

  return [dataset];
});

const { params: scenarioParams, payloads } = scenarioData[0];
const duplicateRate = config.duplicateRate ?? scenarioParams.duplicateRate ?? 0;
const serialModulo = scenarioParams.serialModulo ?? config.serialModulo ?? 100000;
const uniqueStride = scenarioParams.uniqueStride ?? config.uniqueStride ?? 10000;
const serialSeedOffset = scenarioParams.serialSeedOffset ?? config.serialSeedOffset ?? 1;

const stationLatency = new Trend('station_latency', true);
const stationSuccessRate = new Rate('station_success_rate');
const stationFailures = new Counter('station_failures');

export const options = {
  vus: Number(__ENV.VUS || scenarioParams.vus),
  duration: __ENV.DURATION || scenarioParams.duration,
  thresholds: mergeThresholds(
    {
      http_req_duration: ['p(95)<1500', 'avg<900'],
      station_success_rate: ['rate>0.98'],
      station_latency: ['p(95)<1200']
    },
    scenarioParams.thresholds
  ),
  tags: {
    scenario: 'station-workflow'
  }
};

function buildScanPayload(vuNumber, iterationNumber, useDuplicate) {
  if (useDuplicate && payloads.duplicatePanelScans?.length) {
    const dupIdx = Math.floor(Math.random() * payloads.duplicatePanelScans.length);
    const duplicateTemplate = payloads.duplicatePanelScans[dupIdx];
    const duplicateBarcode = payloads.duplicateBarcodes?.[dupIdx % payloads.duplicateBarcodes.length] || duplicateTemplate.barcode;

    return {
      ...duplicateTemplate,
      barcode: duplicateBarcode,
      timestamp: new Date().toISOString()
    };
  }

  const serialRangePerVu =
    scenarioParams.serialRangePerVu ||
    config.serialRangePerVu ||
    Math.max(Math.floor(serialModulo / Math.max(scenarioParams.vus || config.vus || 1, 1)), 1);
  const baseSerial =
    ((vuNumber - 1) * serialRangePerVu) +
    (iterationNumber % serialRangePerVu);
  const template = payloads.panelScans[baseSerial % payloads.panelScans.length];
  const serialNumber = (serialSeedOffset + baseSerial) % serialModulo;

  return buildScanPayloadFromTemplate(template, serialNumber, {
    serialModulo,
    serialSeedOffset,
    timezoneOffsetMinutes: scenarioParams.timezoneOffsetMinutes ?? 0,
    serialRangePerVu
  });
}

export default function stationWorkflow() {
  const useDuplicate = Math.random() < duplicateRate;
  const scan = buildScanPayload(__VU, __ITER, useDuplicate);

  const stationHeader = `${scan.stationId}-${__VU}-${__ITER}`;

  const requestHeaders = {
    ...config.headers,
    'x-station-id': stationHeader
  };

  const scanResponse = http.post(
    `${config.baseUrl}/api/v1/stations/${scan.stationId}/scan`,
    JSON.stringify({
      barcode: scan.barcode,
      timestamp: scan.timestamp
    }),
    {
      headers: requestHeaders,
      tags: { stationId: String(scan.stationId), phase: 'scan' }
    }
  );

  const scanOk = check(scanResponse, {
    'station scan succeeded': r => r.status === 200,
    'station scan within SLA': r => r.timings.duration <= config.slaMs
  });

  let success = scanOk;
  let panelId = null;

  stationLatency.add(scanResponse.timings.duration, {
    stationId: String(scan.stationId),
    phase: 'scan'
  });

  if (scanOk) {
    try {
      const scanJson = scanResponse.json();
      if (!scanJson?.success) {
        success = false;
      } else {
        panelId = scanJson?.data?.id ?? null;
        if (!panelId) {
          success = false;
        }
      }
    } catch (error) {
      success = false;
    }
  }

  if (config.enableInspection && success && scan.inspection && panelId) {
    const inspectPayload = {
      ...scan.inspection,
      panelId
    };

    const inspectResponse = http.post(
      `${config.baseUrl}/api/v1/stations/${scan.stationId}/inspect`,
      JSON.stringify(inspectPayload),
      {
        headers: requestHeaders,
        tags: { stationId: String(scan.stationId), phase: 'inspect' }
      }
    );

    const inspectOk = check(inspectResponse, {
      'station inspection succeeded': r => r.status === 200,
      'station inspection within SLA': r => r.timings.duration <= config.slaMs
    });

    stationLatency.add(inspectResponse.timings.duration, {
      stationId: String(scan.stationId),
      phase: 'inspect'
    });

    success = success && inspectOk;
  }

  stationSuccessRate.add(success);

  if (!success) {
    stationFailures.add(1);
    if (failureLogCount < MAX_FAILURE_LOGS) {
      failureLogCount += 1;
      try {
        console.error('Scan failure', {
          status: scanResponse.status,
          body: scanResponse.body || scanResponse.json?.(),
          stationId: scan.stationId,
          barcode: scan.barcode
        });
      } catch (err) {
        console.error('Scan failure (unable to parse body)', {
          status: scanResponse.status,
          stationId: scan.stationId,
          barcode: scan.barcode
        });
      }
    }
  }

  sleep(config.thinkTime);
}

