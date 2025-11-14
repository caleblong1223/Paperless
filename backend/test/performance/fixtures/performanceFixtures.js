/**
 * Performance Load Testing Fixtures
 * ---------------------------------
 * Provides deterministic fixture builders for performance and load testing runs.
 * These helpers generate manufacturing orders, panel records, station scan events,
 * and offline sync queue payloads that align with PRD data contracts.
 */

const PANEL_TYPE_CODES = {
  TYPE_36: '36',
  TYPE_40: '40',
  TYPE_60: '60',
  TYPE_72: '72',
  TYPE_144: '144'
};

export const DEFAULT_DUPLICATE_RATE = 0.05;

const DEFAULT_OPTIONS = {
  panelCount: 600,
  panelType: 'TYPE_60',
  stationIds: [1],
  cycleTimeMs: 1450,
  includeDefects: true,
  includeSyncQueue: true,
  createdBy: 'performance-fixture',
  startTimestamp: Date.now(),
  barcodePrefix: 'CRS',
  timezoneOffsetMinutes: 0,
  duplicateRate: DEFAULT_DUPLICATE_RATE,
  duplicatePoolSize: 50,
  serialModulo: 100000,
  serialSeedOffset: 5000,
  serialRangePerVu: 4000
};

const PANEL_WATTAGE_RANGES = {
  '36': { min: 180, max: 220, nominal: 200 },
  '40': { min: 200, max: 240, nominal: 220 },
  '60': { min: 280, max: 340, nominal: 310 },
  '72': { min: 350, max: 420, nominal: 385 },
  '144': { min: 500, max: 600, nominal: 550 }
};

const STATION_CRITERIA_TEMPLATES = {
  1: {
    string_spacing: true,
    insulation: true,
    nubs_trimmed: true,
    solder_joints: true,
    mirror_examination: true,
    polarity: true
  },
  2: {
    panel_trimmed: true,
    panel_cleaned: true,
    barcode_verified: true,
    no_visible_flaws: true
  },
  3: {
    barcode_verified: true,
    eva_backsheet_alignment: true,
    el_tested: true,
    potting_gel_applied: true,
    jbox_soldered: true,
    jbox_capped: true,
    electrical_continuity: true
  },
  4: {
    wattage_measured: true,
    vmp_measured: true,
    imp_measured: true,
    lamination_backsheet: true,
    frame_continuity: true,
    glass_clean: true,
    cell_integrity: true,
    line_ribbon_spacing: true,
    busbar_insulation: true,
    jbox_inspection: true,
    frame_inspection: true,
    high_pot_test: true,
    sticker_applied: true,
    labeling_verification: true,
    wattage_verification: true
  }
};

function cloneCriteriaTemplate(stationId) {
  const template = STATION_CRITERIA_TEMPLATES[stationId] || {};
  return Object.fromEntries(Object.entries(template).map(([key, value]) => [key, value === true]));
}

function deriveNominalWattage(panelTypeDigits) {
  const nominal = PANEL_WATTAGE_RANGES[panelTypeDigits]?.nominal;
  return nominal ?? 310;
}

function buildStationInspectionPayload({ stationId, panelType, nominalWattage, includeDefects }) {
  const criteria = cloneCriteriaTemplate(stationId);
  const notes = includeDefects
    ? `Automated QA pass for station ${stationId}`
    : `Load-test pass for station ${stationId}`;

  const payload = {
    result: 'PASS',
    criteria,
    notes
  };

  if (stationId === 4) {
    const min = PANEL_WATTAGE_RANGES[panelType]?.min ?? nominalWattage - 5;
    const max = PANEL_WATTAGE_RANGES[panelType]?.max ?? nominalWattage + 5;
    const variance = includeDefects ? (Math.random() * 6 - 3) : (Math.random() * 4 - 2);
    const wattage = Math.min(max, Math.max(min, nominalWattage + variance));

    payload.measurements = {
      wattage: Number.parseFloat(wattage.toFixed(2))
    };
  }

  return payload;
}

function derivePanelTypeFromBarcode(barcode) {
  const match = barcode?.match(/^CRS\d{2}[WB][TWB](36|40|60|72|144)/);
  return match ? match[1] : PANEL_TYPE_CODES.TYPE_60;
}

export function getPanelTypeDigits(panelType) {
  if (!panelType) return PANEL_TYPE_CODES.TYPE_60;
  if (panelType.startsWith('TYPE_')) {
    return PANEL_TYPE_CODES[panelType] || PANEL_TYPE_CODES.TYPE_60;
  }
  return PANEL_TYPE_CODES[`TYPE_${panelType}`] || panelType;
}

export function buildScanPayloadFromTemplate(template, serialNumber, options = {}) {
  const panelTypeDigits =
    template.panelTypeDigits ||
    getPanelTypeDigits(template.panelType) ||
    derivePanelTypeFromBarcode(template.barcode);

  const serialOptions = {
    serialModulo: options.serialModulo ?? DEFAULT_OPTIONS.serialModulo,
    serialSeedOffset: options.serialSeedOffset ?? DEFAULT_OPTIONS.serialSeedOffset
  };

  const timestampOffsetMs = (options.timezoneOffsetMinutes ?? DEFAULT_OPTIONS.timezoneOffsetMinutes) * 60 * 1000;
  const baseTimestamp = template.timestamp ? new Date(template.timestamp).getTime() : Date.now();
  const adjustedTimestamp = new Date(baseTimestamp + timestampOffsetMs).toISOString();

  const barcode = generateBarcode(serialNumber, panelTypeDigits, template.prefix || 'CRS', serialOptions);

  return {
    ...template,
    barcode,
    panelTypeDigits,
    timestamp: adjustedTimestamp
  };
}

function generateBarcodeSerial(serialNumber, options = {}) {
  const modulo = options.serialModulo ?? DEFAULT_OPTIONS.serialModulo;
  const seedOffset = options.serialSeedOffset ?? DEFAULT_OPTIONS.serialSeedOffset;
  const normalised = ((serialNumber % modulo) + modulo) % modulo;
  const offsetSerial = (normalised + seedOffset) % modulo;
  return String(offsetSerial).padStart(5, '0');
}

function generateBarcode(index, panelTypeDigits, prefix = 'CRS', options = {}) {
  const currentYearCode = String(new Date().getFullYear() % 100).padStart(2, '0');
  const colorCodes = ['W', 'B'];
  const processCodes = ['T', 'W', 'B'];

  const color = colorCodes[index % colorCodes.length];
  const process = processCodes[index % processCodes.length];
  const serial = generateBarcodeSerial(index + 1, options);

  return `${prefix}${currentYearCode}${color}${process}${panelTypeDigits}${serial}`;
}

function buildManufacturingOrderFixture({
  orderNumber,
  panelType,
  targetQuantity,
  createdBy,
  createdAt
}) {
  return {
    id: Math.floor(Math.random() * 100000) + 5000,
    order_number: orderNumber,
    panel_type: panelType,
    target_quantity: targetQuantity,
    completed_quantity: 0,
    status: 'IN_PROGRESS',
    frame_type: 'ALUM_ANODIZED',
    backsheet_type: 'WHITE',
    year_code: new Date(createdAt).getFullYear().toString().slice(-2),
    created_by: createdBy,
    created_at: createdAt,
    updated_at: createdAt,
    notes: 'Performance load testing fixture manufacturing order'
  };
}

function buildPanelRecord({ barcode, orderNumber, panelType, stationId, timestamp, cycleTimeMs, includeDefects }) {
  const outcomeSample = includeDefects
    ? ['PASS', 'PASS', 'PASS', 'REWORK', 'PASS', 'REJECT']
    : ['PASS', 'PASS', 'PASS', 'PASS', 'PASS', 'PASS'];
  const qualityResult = outcomeSample[(stationId + barcode.length) % outcomeSample.length];

  return {
    barcode,
    order_number: orderNumber,
    panel_type: panelType,
    station_id: stationId,
    status: qualityResult === 'PASS' ? 'COMPLETE' : 'HOLD',
    cycle_time_ms: cycleTimeMs,
    quality_result: qualityResult,
    recorded_at: timestamp,
    metadata: {
      operator_id: `OP-${String((stationId % 9) + 1).padStart(3, '0')}`,
      shift: ['A', 'B', 'C'][stationId % 3],
      temperature_c: 22 + (stationId % 4),
      humidity_percent: 45 + (stationId % 5),
      seedSource: 'performance-fixture'
    }
  };
}

function buildStationEvent({ barcode, stationId, timestamp, cycleTimeMs, includeDefects, inspectionPayload }) {
  const cycleVariance = ((stationId * 37) % 240) - 120;
  const eventDuration = Math.max(950, cycleTimeMs + cycleVariance);
  const result = includeDefects && (stationId + barcode.length) % 17 === 0 ? 'REWORK' : 'PASS';

  return {
    stationId,
    barcode,
    eventType: 'SCAN_COMPLETE',
    result,
    cycleTimeMs: eventDuration,
    startedAt: new Date(new Date(timestamp).getTime() - eventDuration).toISOString(),
    completedAt: timestamp,
    inspectionPayload,
    metadata: {
      operator: `operator-${(stationId % 5) + 1}`,
      stationLine: `LINE-${String(stationId).padStart(2, '0')}`,
      workInstructionVersion: 'WI-2025.03',
      alertRaised: result !== 'PASS'
    }
  };
}

function buildSyncQueuePayload({ barcode, index, timestamp, includeDefects }) {
  const statusOptions = includeDefects
    ? ['PENDING', 'SENT', 'FAILED_RETRY']
    : ['PENDING', 'SENT'];
  const status = statusOptions[index % statusOptions.length];

  return {
    id: `sync-${barcode}`,
    barcode,
    payload: {
      barcode,
      status,
      measurements: {
        voltage: 37.5 + (index % 5) * 0.1,
        current: 8.2 + (index % 4) * 0.05,
        power: 305 + (index % 6) * 1.5
      },
      inspection: {
        result: status === 'FAILED_RETRY' ? 'REVIEW' : 'PASS',
        notes: status === 'FAILED_RETRY' ? 'Auto-generated QA review flag' : 'Fixture baseline record'
      }
    },
    status,
    retryCount: status === 'FAILED_RETRY' ? 1 : 0,
    createdAt: timestamp,
    updatedAt: timestamp
  };
}

/**
 * Build a full dataset for performance load tests.
 */
export function buildPerformanceDataset(options = {}) {
  const {
    panelCount,
    panelType,
    stationIds,
    cycleTimeMs,
    includeDefects,
    includeSyncQueue,
    createdBy,
    startTimestamp,
    barcodePrefix,
    timezoneOffsetMinutes
  } = { ...DEFAULT_OPTIONS, ...options };

  const offsetMillis = timezoneOffsetMinutes * 60 * 1000;
  const baseTimestamp = startTimestamp - offsetMillis;
  const orderNumber = options.orderNumber || `PERF-${new Date(baseTimestamp).toISOString().replace(/[-:TZ.]/g, '').slice(0, 12)}`;
  const panelTypeDigits = PANEL_TYPE_CODES[panelType] || PANEL_TYPE_CODES.TYPE_60;

  const manufacturingOrder = buildManufacturingOrderFixture({
    orderNumber,
    panelType,
    targetQuantity: panelCount,
    createdBy,
    createdAt: new Date(baseTimestamp).toISOString()
  });

  const panels = [];
  const stationEvents = [];
  const syncQueue = [];
  const offlineOperations = [];

  const basePanelId = manufacturingOrder.id || 1000;

  for (let i = 0; i < panelCount; i++) {
    const stationId = stationIds[i % stationIds.length];
    const timestamp = new Date(baseTimestamp + i * cycleTimeMs).toISOString();
    const barcode = generateBarcode(i, panelTypeDigits, barcodePrefix);
    const nominalWattage = deriveNominalWattage(panelTypeDigits);

    const panelRecord = buildPanelRecord({
      barcode,
      orderNumber,
      panelType,
      stationId,
      timestamp,
      cycleTimeMs,
      includeDefects
    });

    const inspectionPayload = buildStationInspectionPayload({
      stationId,
      panelType: panelTypeDigits,
      nominalWattage,
      includeDefects
    });

    const stationEvent = buildStationEvent({
      barcode,
      stationId,
      timestamp,
      cycleTimeMs,
      includeDefects,
      inspectionPayload
    });

    panels.push(panelRecord);
    stationEvents.push(stationEvent);

    const panelStatus = (panelRecord.status || 'pending').toLowerCase();
    const qualityStatus = (panelRecord.quality_result || 'pending').toLowerCase();
    const wattage = 380 + (i % 6) * 5;
    const voltage = 37 + (i % 4) * 0.5;
    const current = 8.1 + (i % 3) * 0.1;
    const lineNumber = `LINE_${(stationId % 2) + 1}`;

    offlineOperations.push({
      type: 'panel',
      data: {
        barcode,
        panel_type: panelTypeDigits,
        wattage,
        voltage,
        current,
        manufacturing_order_id: manufacturingOrder.id,
        line_number: lineNumber,
        station_number: stationId,
        status: ['complete', 'pending', 'hold'].includes(panelStatus) ? panelStatus : 'pending',
        quality_status: qualityStatus === 'pass' ? 'pass' : qualityStatus === 'reject' ? 'fail' : 'pending'
      }
    });

    if (includeSyncQueue) {
      syncQueue.push(
        buildSyncQueuePayload({
          barcode,
          index: i,
          timestamp,
          includeDefects
        })
      );
    }
  }

  const lastTimestamp = panels.length > 0 ? panels[panels.length - 1].recorded_at : new Date(baseTimestamp).toISOString();

  return {
    manufacturingOrder,
    panels,
    stationEvents,
    syncQueue,
    offlineOperations,
    summary: {
      panelCount,
      stationCount: stationIds.length,
      panelType,
      orderNumber,
      startTime: new Date(baseTimestamp).toISOString(),
      endTime: lastTimestamp,
      includeDefects,
      includeSyncQueue
    }
  };
}

/**
 * Convenience helper that renders the dataset in a format directly consumable by k6 scenarios.
 */
export function buildK6ScenarioDataset(options = {}) {
  const mergedOptions = { ...DEFAULT_OPTIONS, ...options };
  const dataset = buildPerformanceDataset(mergedOptions);

  const panelScans = dataset.stationEvents.map(event => ({
    barcode: event.barcode,
    stationId: event.stationId,
    result: event.result,
    cycleTimeMs: event.cycleTimeMs,
    timestamp: event.completedAt,
    inspection: event.inspectionPayload,
    panelTypeDigits: derivePanelTypeFromBarcode(event.barcode),
    prefix: mergedOptions.barcodePrefix
  }));

  const duplicatePoolSize = Math.min(mergedOptions.duplicatePoolSize, panelScans.length);
  const duplicatePanelScans = panelScans.slice(0, duplicatePoolSize);
  const runtimeSerialOffset = (mergedOptions.serialSeedOffset + Math.floor(Date.now() % mergedOptions.serialModulo)) % mergedOptions.serialModulo;

  return {
    params: {
      vus: mergedOptions.vus || Math.min(20, dataset.panels.length),
      duration: mergedOptions.duration || `${Math.ceil(dataset.panels.length / 50)}m`,
      thresholds: mergedOptions.thresholds || {
        http_req_duration: ['p(95)<1500', 'avg<900'],
        checks: ['rate>0.99']
      },
      stationIds: mergedOptions.stationIds,
      duplicateRate: mergedOptions.duplicateRate,
      duplicatePoolSize,
      serialModulo: mergedOptions.serialModulo,
      serialSeedOffset: runtimeSerialOffset,
      serialRangePerVu: mergedOptions.serialRangePerVu,
      timezoneOffsetMinutes: mergedOptions.timezoneOffsetMinutes
    },
    payloads: {
      panelScans,
      duplicatePanelScans,
      duplicateBarcodes: duplicatePanelScans.map(scan => scan.barcode),
      syncQueue: dataset.syncQueue.map(entry => ({
        id: entry.id,
        barcode: entry.barcode,
        status: entry.status,
        createdAt: entry.createdAt
      })),
      offlineOperations: dataset.offlineOperations
    },
    dataset
  };
}

export const PERFORMANCE_FIXTURE_DEFAULTS = {
  panelTypes: Object.keys(PANEL_TYPE_CODES),
  stationIds: DEFAULT_OPTIONS.stationIds,
  cycleTimeMs: DEFAULT_OPTIONS.cycleTimeMs
};

