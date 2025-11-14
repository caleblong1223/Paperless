import http from 'k6/http';
import { check, group, sleep } from 'k6';
import { Trend, Rate, Counter } from 'k6/metrics';
import { SharedArray } from 'k6/data';

import { buildK6ScenarioDataset } from '../fixtures/performanceFixtures.js';
import { loadPerfConfig, mergeThresholds } from './utils/index.js';

const config = loadPerfConfig();
const logFailures = (__ENV.LOG_FAILURES || 'false').toLowerCase() === 'true';

const scenarioData = new SharedArray('offline-sync-dataset', () => {
  const dataset = buildK6ScenarioDataset({
    panelCount: Number(__ENV.PANEL_COUNT || 300),
    panelType: __ENV.PANEL_TYPE || 'TYPE_60',
    stationIds: config.stationIds,
    cycleTimeMs: Number(__ENV.CYCLE_TIME_MS || 1450),
    includeDefects: (__ENV.INCLUDE_DEFECTS || 'false').toLowerCase() === 'true',
    includeSyncQueue: true
  });

  return [dataset];
});

const { payloads, params: scenarioParams } = scenarioData[0];
const offlineOperations = payloads.offlineOperations;

const offlineLatency = new Trend('offline_panel_latency', true);
const syncTriggerLatency = new Trend('sync_trigger_latency', true);
const offlineSuccessRate = new Rate('offline_success_rate');
const syncSuccessRate = new Rate('sync_success_rate');
const offlineFailures = new Counter('offline_failures');
const syncFailures = new Counter('sync_failures');

export const options = {
  vus: Number(__ENV.VUS || Math.min(10, offlineOperations.length)),
  duration: __ENV.DURATION || scenarioParams.duration || '2m',
  thresholds: mergeThresholds(
    {
      http_req_duration: ['p(95)<1800'],
      offline_success_rate: ['rate>0.97'],
      sync_success_rate: ['rate>0.95'],
      offline_panel_latency: ['p(95)<1500'],
      sync_trigger_latency: ['p(95)<1200']
    },
    scenarioParams.thresholds
  ),
  tags: {
    scenario: 'offline-sync'
  }
};

const syncEvery = Number(__ENV.SYNC_EVERY || 5);

export default function offlineSyncScenario() {
  const opIndex = (__ITER + __VU) % offlineOperations.length;
  const operation = offlineOperations[opIndex];
  const stationHeaders = {
    ...config.headers,
    'X-Station-Id': `perf-offline-${__VU}`
  };

  group('offline enqueue', () => {
    const panelResponse = http.post(
      `${config.baseUrl}/api/v1/offline/panels`,
      JSON.stringify({
        ...operation.data,
        metadata: {
          source: 'k6-performance-fixture',
          iteration: __ITER,
          virtualUser: __VU
        }
      }),
      {
        headers: stationHeaders,
        tags: { operationType: operation.type }
      }
    );

    const ok = check(panelResponse, {
      'panel stored offline': r => r.status === 201 || r.status === 200,
      'panel enqueue within SLA': r => r.timings.duration <= config.slaMs * 1.5
    });

    offlineLatency.add(panelResponse.timings.duration);
    offlineSuccessRate.add(ok);

    if (!ok) {
      offlineFailures.add(1);
      if (logFailures) {
        console.error(
          `offline enqueue failed status=${panelResponse.status} body=${panelResponse.body}`
        );
      }
    }
  });

  if (__VU === 1 && __ITER % syncEvery === 0) {
    group('trigger sync', () => {
      const syncResponse = http.post(
        `${config.baseUrl}/api/v1/sync/trigger`,
        null,
        { headers: stationHeaders, tags: { trigger: 'manual' } }
      );

      const ok = check(syncResponse, {
        'sync trigger succeeded': r => r.status === 200
      });

      syncTriggerLatency.add(syncResponse.timings.duration);
      syncSuccessRate.add(ok);

      if (!ok) {
        syncFailures.add(1);
      if (logFailures) {
        console.error(
          `sync trigger failed status=${syncResponse.status} body=${syncResponse.body}`
        );
      }
      }
    });
  }

  sleep(config.thinkTime);
}

