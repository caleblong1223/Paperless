const DEFAULT_STATION_IDS = [1];

export function loadPerfConfig() {
  const baseUrl = (__ENV.API_BASE_URL || 'http://localhost:3000').replace(/\/+$/, '');
  const apiToken = __ENV.API_TOKEN || '';
  const stationIds = (__ENV.STATION_IDS || '')
    .split(',')
    .map(id => id.trim())
    .filter(Boolean)
    .map(Number);

  return {
    baseUrl,
    stationIds: stationIds.length > 0 ? stationIds : DEFAULT_STATION_IDS,
    slaMs: Number(__ENV.SLA_MS || 1200),
    thinkTime: Number(__ENV.THINK_TIME || 0.2),
    duplicateRate: Number(__ENV.DUPLICATE_RATE ?? 0.05),
    serialModulo: Number(__ENV.SERIAL_MODULO ?? 100000),
    serialSeedOffset: Number(__ENV.SERIAL_SEED_OFFSET ?? 5000),
    serialRangePerVu: Number(__ENV.SERIAL_RANGE_PER_VU ?? Math.floor((Number(__ENV.SERIAL_MODULO ?? 100000)) / Math.max(Number(__ENV.VUS || 20), 1))),
    enableInspection: (__ENV.ENABLE_INSPECTION || 'false').toLowerCase() === 'true',
    headers: {
      'Content-Type': 'application/json',
      ...(apiToken ? { Authorization: `Bearer ${apiToken}` } : {})
    }
  };
}

export function mergeThresholds(defaults, overrides = {}) {
  return {
    ...defaults,
    ...overrides
  };
}

