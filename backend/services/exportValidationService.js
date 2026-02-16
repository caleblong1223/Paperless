/**
 * Export Validation Service
 * Ensures USB exports contain required PRD-compliant fields.
 */

export const REQUIRED_FIELDS = {
  panels: [
    'barcode',
    'panel_type',
    'status',
    'wattage_pmax',
    'vmp',
    'imp',
    'created_at'
  ],
  operations: [
    'panel_id',
    'operation_type',
    'result',
    'timestamp'
  ],
  inspections: [
    'panel_id',
    'station_id',
    'result',
    'timestamp'
  ],
  station_stats: [
    'summary',
    'operations',
    'performance'
  ],
  sync_queue: [
    'pendingOperations',
    'syncStats',
    'networkStatus'
  ]
};

function hasField(record, fieldPath) {
  const parts = fieldPath.split('.');
  let current = record;
  for (const part of parts) {
    if (current == null || !(part in current)) {
      return false;
    }
    current = current[part];
  }
  return current !== undefined && current !== null;
}

function summarizePayload(payload) {
  try {
    if (Array.isArray(payload)) {
      return payload.slice(0, 3);
    }
    if (payload && typeof payload === 'object') {
      const summary = {};
      Object.entries(payload).forEach(([key, value]) => {
        if (Array.isArray(value)) {
          summary[key] = value.slice(0, 3);
        } else if (value && typeof value === 'object') {
          summary[key] = Object.keys(value).slice(0, 5);
        } else {
          summary[key] = value;
        }
      });
      return summary;
    }
  } catch {
    // ignore summary errors
  }
  return payload;
}

export class ExportValidationService {
  validate(type, data) {
    if (!REQUIRED_FIELDS[type]) {
      return {
        valid: true,
        issues: [],
        notes: [`No validation schema registered for export type '${type}'; skipping validation.`]
      };
    }

    const requiredFields = REQUIRED_FIELDS[type];
    if (!requiredFields.length) {
      return { valid: true, issues: [], notes: [] };
    }

    const issues = [];

    if (Array.isArray(data)) {
      if (data.length === 0) {
        issues.push({
          code: 'EMPTY_EXPORT',
          message: `Exported dataset for '${type}' is empty; unable to confirm PRD compliance.`,
          severity: 'warning'
        });
      } else {
        const sampleSize = Math.min(data.length, 5);
        for (let i = 0; i < sampleSize; i++) {
          const record = data[i];
          requiredFields.forEach(field => {
            if (!hasField(record, field)) {
              issues.push({
                code: 'MISSING_FIELD',
                message: `Record ${i + 1}/${sampleSize} missing required field '${field}'.`,
                severity: 'error',
                sample: summarizePayload(record)
              });
            }
          });
        }
      }
    } else if (data && typeof data === 'object') {
      requiredFields.forEach(field => {
        if (!hasField(data, field)) {
          issues.push({
            code: 'MISSING_FIELD',
            message: `Exported object missing required field '${field}'.`,
            severity: 'error',
            sample: summarizePayload(data)
          });
        }
      });
    } else {
      issues.push({
        code: 'INVALID_STRUCTURE',
        message: `Export payload for '${type}' must be an array or object.`,
        severity: 'error'
      });
    }

    return {
      valid: issues.filter(issue => issue.severity === 'error').length === 0,
      issues,
      notes: []
    };
  }
}

export default new ExportValidationService();

