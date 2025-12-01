/**
 * Test Suite for Failure Classification Service
 * Tests failure classification logic, database operations, and edge cases
 */

import { describe, it, expect, beforeAll, afterAll, jest } from '@jest/globals';
import { 
  failureClassificationService,
  FailureClassificationError,
  FAILURE_SEVERITY,
  FAILURE_CATEGORY
} from '../services/failureClassificationService.js';
import { databaseManager } from '../config/database.js';

const createFailureReason = (overrides = {}) => ({
  code: 'GENERIC_FAILURE',
  category: FAILURE_CATEGORY.COSMETIC,
  severity: FAILURE_SEVERITY.MINOR,
  description: 'Generic failure description',
  root_cause_category: 'GENERAL',
  typical_rework_time_minutes: 30,
  requires_specialist: false,
  specialist_certification_required: null,
  restart_from_station_1: false,
  can_skip_to_next_station: true,
  common_parts_needed: ['inspection_kit'],
  estimated_parts_cost: 25,
  occurrence_count: 10,
  is_active: true,
  resolution_instructions: 'Follow SOP 4.2',
  prevention_notes: 'Increase inspections',
  ...overrides
});

const severityOrder = {
  [FAILURE_SEVERITY.CRITICAL]: 3,
  [FAILURE_SEVERITY.MAJOR]: 2,
  [FAILURE_SEVERITY.MINOR]: 1
};

const mockFailureReasons = [
  createFailureReason({
    code: 'COSMETIC_SCRATCH',
    category: FAILURE_CATEGORY.COSMETIC,
    severity: FAILURE_SEVERITY.MINOR,
    description: 'Surface scratch on panel face'
  }),
  createFailureReason({
    code: 'COSMETIC_DISCOLOR',
    category: FAILURE_CATEGORY.COSMETIC,
    severity: FAILURE_SEVERITY.MINOR,
    description: 'Discoloration observed on panel',
    occurrence_count: 8
  }),
  createFailureReason({
    code: 'STRUCT_CELL_CRACK',
    category: FAILURE_CATEGORY.STRUCTURAL,
    severity: FAILURE_SEVERITY.CRITICAL,
    description: 'Structural cell crack detected',
    restart_from_station_1: true,
    can_skip_to_next_station: false
  }),
  createFailureReason({
    code: 'STRUCT_FRAME_DAMAGE',
    category: FAILURE_CATEGORY.STRUCTURAL,
    severity: FAILURE_SEVERITY.CRITICAL,
    description: 'Frame alignment/damage issue',
    restart_from_station_1: true,
    can_skip_to_next_station: false
  }),
  createFailureReason({
    code: 'STRUCT_BACKSHEET_ISSUE',
    category: FAILURE_CATEGORY.STRUCTURAL,
    severity: FAILURE_SEVERITY.MAJOR,
    description: 'Backsheet defect requiring rework',
    restart_from_station_1: true,
    can_skip_to_next_station: false
  }),
  createFailureReason({
    code: 'ELEC_POOR_CONNECTION',
    category: FAILURE_CATEGORY.ELECTRICAL,
    severity: FAILURE_SEVERITY.MAJOR,
    description: 'Poor solder connection detected'
  }),
  createFailureReason({
    code: 'ELEC_JBOX_FAULT',
    category: FAILURE_CATEGORY.ELECTRICAL,
    severity: FAILURE_SEVERITY.MAJOR,
    description: 'Junction box installation fault',
    requires_specialist: true,
    specialist_certification_required: 'JBOX_CERT'
  }),
  createFailureReason({
    code: 'ELEC_HIGHPOT_FAIL',
    category: FAILURE_CATEGORY.ELECTRICAL,
    severity: FAILURE_SEVERITY.CRITICAL,
    description: 'High pot test failure',
    restart_from_station_1: true,
    can_skip_to_next_station: false
  }),
  createFailureReason({
    code: 'ELEC_SHORT_CIRCUIT',
    category: FAILURE_CATEGORY.ELECTRICAL,
    severity: FAILURE_SEVERITY.CRITICAL,
    description: 'Short circuit detected during testing',
    restart_from_station_1: true,
    can_skip_to_next_station: false
  }),
  createFailureReason({
    code: 'FUNC_NO_OUTPUT',
    category: FAILURE_CATEGORY.FUNCTIONAL,
    severity: FAILURE_SEVERITY.CRITICAL,
    description: 'No power output detected',
    restart_from_station_1: true,
    can_skip_to_next_station: false
  }),
  createFailureReason({
    code: 'FUNC_LOW_OUTPUT',
    category: FAILURE_CATEGORY.FUNCTIONAL,
    severity: FAILURE_SEVERITY.MAJOR,
    description: 'Output below specification',
    restart_from_station_1: false,
    can_skip_to_next_station: false
  }),
  createFailureReason({
    code: 'FUNC_INCONSISTENT',
    category: FAILURE_CATEGORY.FUNCTIONAL,
    severity: FAILURE_SEVERITY.MAJOR,
    description: 'Inconsistent performance recorded'
  })
];

const normalizeQuery = (queryText = '') => queryText.replace(/\s+/g, ' ').trim().toLowerCase();

const buildStatsRows = () => {
  const statsMap = new Map();

  for (const reason of mockFailureReasons) {
    const current = statsMap.get(reason.category) || {
      category: reason.category,
      count: 0,
      total_occurrences: 0,
      total_rework_time: 0,
      critical_count: 0,
      major_count: 0,
      minor_count: 0
    };

    current.count += 1;
    current.total_occurrences += reason.occurrence_count;
    current.total_rework_time += reason.typical_rework_time_minutes;

    if (reason.severity === FAILURE_SEVERITY.CRITICAL) {
      current.critical_count += 1;
    } else if (reason.severity === FAILURE_SEVERITY.MAJOR) {
      current.major_count += 1;
    } else {
      current.minor_count += 1;
    }

    statsMap.set(reason.category, current);
  }

  return Array.from(statsMap.values()).map(stat => ({
    category: stat.category,
    count: stat.count,
    total_occurrences: stat.total_occurrences,
    avg_rework_time: parseFloat((stat.total_rework_time / stat.count).toFixed(2)),
    critical_count: stat.critical_count,
    major_count: stat.major_count,
    minor_count: stat.minor_count
  }));
};

const delay = (ms) => new Promise(resolve => setTimeout(resolve, ms));

databaseManager.isConnected = true;
jest.spyOn(databaseManager, 'initialize').mockResolvedValue(undefined);
const querySpy = jest.spyOn(databaseManager, 'query');

querySpy.mockImplementation(async (text, params = []) => {
  const normalized = normalizeQuery(text);

  if (normalized.includes('from panels')) {
    return { rows: [{ id: 'panel-test-1' }], rowCount: 1 };
  }

  if (normalized.includes('from users')) {
    return { rows: [{ id: 'user-test-1' }], rowCount: 1 };
  }

  if (normalized.includes('from stations')) {
    return { rows: [{ id: 3 }], rowCount: 1 };
  }

  if (normalized.includes('group by category') && normalized.includes('total_occurrences')) {
    const stats = buildStatsRows();
    return { rows: stats, rowCount: stats.length };
  }

  if (normalized.startsWith('update failure_reasons')) {
    const code = params[0];
    const record = mockFailureReasons.find(reason => reason.code === code);
    if (record) {
      if (normalized.includes('description = $2')) {
        record.description = params[1];
      }
      return { rows: [{ ...record }], rowCount: 1 };
    }
    return { rows: [], rowCount: 0 };
  }

  if (normalized.includes('from failure_reasons') && normalized.includes('where code = $1')) {
    const rows = mockFailureReasons.filter(reason => reason.code === params[0]);
    return { rows, rowCount: rows.length };
  }

  if (normalized.includes('from failure_reasons') && normalized.includes('where category = $1')) {
    const rows = mockFailureReasons
      .filter(reason => reason.category === params[0])
      .sort((a, b) => {
        const severityDiff = severityOrder[b.severity] - severityOrder[a.severity];
        if (severityDiff !== 0) {
          return severityDiff;
        }
        return a.code.localeCompare(b.code);
      });
    return { rows, rowCount: rows.length };
  }

  if (normalized.includes('from failure_reasons') && normalized.includes('where is_active = true')) {
    await delay(20);
    const rows = mockFailureReasons
      .filter(reason => reason.is_active)
      .sort((a, b) => {
        if (a.category !== b.category) {
          return a.category.localeCompare(b.category);
        }
        const severityDiff = severityOrder[b.severity] - severityOrder[a.severity];
        if (severityDiff !== 0) {
          return severityDiff;
        }
        return a.code.localeCompare(b.code);
      });
    return { rows, rowCount: rows.length };
  }

  return { rows: [], rowCount: 0 };
});

describe('FailureClassificationService', () => {
  let testPanelId;
  let testUserId;
  let testStationId;

  beforeEach(() => {
    failureClassificationService.failureReasonsCache = null;
    failureClassificationService.cacheTimestamp = null;
  });

  beforeAll(async () => {
    // Ensure database is connected
    if (!databaseManager.isConnected) {
      await databaseManager.initialize();
    }

    // Get test data
    const panelResult = await databaseManager.query('SELECT id FROM panels LIMIT 1');
    const userResult = await databaseManager.query('SELECT id FROM users LIMIT 1');
    const stationResult = await databaseManager.query('SELECT id FROM stations WHERE id = 3 LIMIT 1');

    testPanelId = panelResult.rows[0]?.id;
    testUserId = userResult.rows[0]?.id;
    testStationId = stationResult.rows[0]?.id;
  });

  afterAll(async () => {
    // Cleanup if needed
  });

  describe('getFailureReasons', () => {
    it('should retrieve all active failure reasons', async () => {
      const reasons = await failureClassificationService.getFailureReasons();
      
      expect(reasons).toBeDefined();
      expect(Array.isArray(reasons)).toBe(true);
      expect(reasons.length).toBeGreaterThan(0);
      
      // Verify structure
      const firstReason = reasons[0];
      expect(firstReason).toHaveProperty('code');
      expect(firstReason).toHaveProperty('category');
      expect(firstReason).toHaveProperty('severity');
      expect(firstReason).toHaveProperty('description');
      expect(firstReason).toHaveProperty('typical_rework_time_minutes');
    });

    it('should cache results for performance', async () => {
      const start1 = Date.now();
      await failureClassificationService.getFailureReasons();
      const time1 = Date.now() - start1;

      const start2 = Date.now();
      await failureClassificationService.getFailureReasons();
      const time2 = Date.now() - start2;

      // Second call should be much faster (cached)
      expect(time2).toBeLessThan(time1 / 2);
    });

    it('should only return active failure reasons', async () => {
      const reasons = await failureClassificationService.getFailureReasons();
      const allActive = reasons.every(r => r.is_active === true);
      expect(allActive).toBe(true);
    });
  });

  describe('getFailuresByCategory', () => {
    it('should filter failures by COSMETIC category', async () => {
      const cosmetic = await failureClassificationService.getFailuresByCategory('COSMETIC');
      
      expect(Array.isArray(cosmetic)).toBe(true);
      expect(cosmetic.length).toBeGreaterThan(0);
      expect(cosmetic.every(f => f.category === 'COSMETIC')).toBe(true);
    });

    it('should filter failures by FUNCTIONAL category', async () => {
      const functional = await failureClassificationService.getFailuresByCategory('FUNCTIONAL');
      
      expect(Array.isArray(functional)).toBe(true);
      expect(functional.length).toBeGreaterThan(0);
      expect(functional.every(f => f.category === 'FUNCTIONAL')).toBe(true);
    });

    it('should filter failures by ELECTRICAL category', async () => {
      const electrical = await failureClassificationService.getFailuresByCategory('ELECTRICAL');
      
      expect(Array.isArray(electrical)).toBe(true);
      expect(electrical.length).toBeGreaterThan(0);
      expect(electrical.every(f => f.category === 'ELECTRICAL')).toBe(true);
    });

    it('should filter failures by STRUCTURAL category', async () => {
      const structural = await failureClassificationService.getFailuresByCategory('STRUCTURAL');
      
      expect(Array.isArray(structural)).toBe(true);
      expect(structural.length).toBeGreaterThan(0);
      expect(structural.every(f => f.category === 'STRUCTURAL')).toBe(true);
    });

    it('should throw error for invalid category', async () => {
      await expect(
        failureClassificationService.getFailuresByCategory('INVALID_CATEGORY')
      ).rejects.toThrow(FailureClassificationError);
    });

    it('should order results by severity then code', async () => {
      const reasons = await failureClassificationService.getFailuresByCategory('ELECTRICAL');
      
      // Check if CRITICAL comes before MAJOR
      const criticalIndex = reasons.findIndex(r => r.severity === 'CRITICAL');
      const majorIndex = reasons.findIndex(r => r.severity === 'MAJOR');
      
      if (criticalIndex >= 0 && majorIndex >= 0) {
        expect(criticalIndex).toBeLessThan(majorIndex);
      }
    });
  });

  describe('getFailureReasonByCode', () => {
    it('should retrieve specific failure reason by code', async () => {
      const failure = await failureClassificationService.getFailureReasonByCode('COSMETIC_SCRATCH');
      
      expect(failure).toBeDefined();
      expect(failure.code).toBe('COSMETIC_SCRATCH');
      expect(failure.category).toBe('COSMETIC');
      expect(failure.severity).toBe('MINOR');
    });

    it('should return null for non-existent code', async () => {
      const failure = await failureClassificationService.getFailureReasonByCode('NON_EXISTENT_CODE');
      expect(failure).toBeNull();
    });

    it('should include all necessary fields', async () => {
      const failure = await failureClassificationService.getFailureReasonByCode('FUNC_LOW_OUTPUT');
      
      expect(failure).toHaveProperty('code');
      expect(failure).toHaveProperty('category');
      expect(failure).toHaveProperty('severity');
      expect(failure).toHaveProperty('description');
      expect(failure).toHaveProperty('typical_rework_time_minutes');
      expect(failure).toHaveProperty('requires_specialist');
      expect(failure).toHaveProperty('restart_from_station_1');
      expect(failure).toHaveProperty('can_skip_to_next_station');
    });
  });

  describe('classifyFailure - Station 1 (Visual Inspection)', () => {
    it('should classify cosmetic scratch failure', async () => {
      const inspectionData = {
        stationId: 1,
        failedCriteria: [
          { id: 'visual_inspection', result: 'FAIL' }
        ],
        criteriaResults: {
          'visual_inspection': 'FAIL'
        },
        notes: 'Scratch detected on panel surface'
      };

      const classification = await failureClassificationService.classifyFailure(inspectionData);
      
      expect(classification.code).toBe('COSMETIC_SCRATCH');
      expect(classification.category).toBe('COSMETIC');
      expect(classification.severity).toBe('MINOR');
      expect(classification.canSkipToNext).toBe(true);
    });

    it('should classify discoloration failure', async () => {
      const inspectionData = {
        stationId: 1,
        failedCriteria: [
          { id: 'appearance_check', result: 'FAIL' }
        ],
        notes: 'Discoloration observed on panel'
      };

      const classification = await failureClassificationService.classifyFailure(inspectionData);
      
      expect(classification.category).toBe('COSMETIC');
    });

    it('should classify structural crack failure', async () => {
      const inspectionData = {
        stationId: 1,
        failedCriteria: [
          { id: 'cell_integrity', result: 'FAIL' }
        ],
        notes: 'Crack detected in solar cells'
      };

      const classification = await failureClassificationService.classifyFailure(inspectionData);
      
      expect(classification.code).toBe('STRUCT_CELL_CRACK');
      expect(classification.category).toBe('STRUCTURAL');
      expect(classification.severity).toBe('CRITICAL');
      expect(classification.restartFromStation1).toBe(true);
    });
  });

  describe('classifyFailure - Station 2 (Assembly)', () => {
    it('should classify frame damage failure', async () => {
      const inspectionData = {
        stationId: 2,
        failedCriteria: [
          { id: 'frame_assembly', result: 'FAIL' }
        ],
        notes: 'Frame alignment issues detected'
      };

      const classification = await failureClassificationService.classifyFailure(inspectionData);
      
      expect(classification.category).toBe('STRUCTURAL');
      expect(classification.restartFromStation1).toBe(true);
    });

    it('should classify backsheet issue', async () => {
      const inspectionData = {
        stationId: 2,
        failedCriteria: [
          { id: 'backsheet_check', result: 'FAIL' }
        ],
        notes: 'Backsheet defect found'
      };

      const classification = await failureClassificationService.classifyFailure(inspectionData);
      
      expect(classification.code).toBe('STRUCT_BACKSHEET_ISSUE');
      expect(classification.category).toBe('STRUCTURAL');
    });
  });

  describe('classifyFailure - Station 3 (Junction Box)', () => {
    it('should classify poor connection failure', async () => {
      const inspectionData = {
        stationId: 3,
        failedCriteria: [
          { id: 'connection_check', result: 'FAIL' }
        ],
        notes: 'Poor solder connection detected'
      };

      const classification = await failureClassificationService.classifyFailure(inspectionData);
      
      expect(classification.code).toBe('ELEC_POOR_CONNECTION');
      expect(classification.category).toBe('ELECTRICAL');
      expect(classification.severity).toBe('MAJOR');
    });

    it('should classify junction box fault', async () => {
      const inspectionData = {
        stationId: 3,
        failedCriteria: [
          { id: 'jbox_installation', result: 'FAIL' }
        ],
        notes: 'Junction box installation fault'
      };

      const classification = await failureClassificationService.classifyFailure(inspectionData);
      
      expect(classification.code).toBe('ELEC_JBOX_FAULT');
      expect(classification.category).toBe('ELECTRICAL');
    });
  });

  describe('classifyFailure - Station 4 (Performance Testing)', () => {
    it('should classify no output failure', async () => {
      const inspectionData = {
        stationId: 4,
        failedCriteria: [
          { id: 'power_output', result: 'FAIL' }
        ],
        measurements: {
          wattage_pmax: 0
        },
        notes: 'No power output detected'
      };

      const classification = await failureClassificationService.classifyFailure(inspectionData);
      
      expect(classification.code).toBe('FUNC_NO_OUTPUT');
      expect(classification.category).toBe('FUNCTIONAL');
      expect(classification.severity).toBe('CRITICAL');
    });

    it('should classify low output failure', async () => {
      const inspectionData = {
        stationId: 4,
        failedCriteria: [
          { id: 'performance_test', result: 'FAIL' }
        ],
        measurements: {
          wattage_pmax: 250
        },
        notes: 'Output below specification'
      };

      const classification = await failureClassificationService.classifyFailure(inspectionData);
      
      expect(classification.code).toBe('FUNC_LOW_OUTPUT');
      expect(classification.category).toBe('FUNCTIONAL');
    });

    it('should classify high pot test failure', async () => {
      const inspectionData = {
        stationId: 4,
        failedCriteria: [
          { id: 'high_pot_test', result: 'FAIL' }
        ],
        notes: 'High pot test failed'
      };

      const classification = await failureClassificationService.classifyFailure(inspectionData);
      
      expect(classification.code).toBe('ELEC_HIGHPOT_FAIL');
      expect(classification.category).toBe('ELECTRICAL');
      expect(classification.severity).toBe('CRITICAL');
    });

    it('should classify short circuit failure', async () => {
      const inspectionData = {
        stationId: 4,
        failedCriteria: [
          { id: 'electrical_test', result: 'FAIL' }
        ],
        notes: 'Short circuit detected during testing'
      };

      const classification = await failureClassificationService.classifyFailure(inspectionData);
      
      expect(classification.code).toBe('ELEC_SHORT_CIRCUIT');
      expect(classification.severity).toBe('CRITICAL');
    });
  });

  describe('getFailureStatistics', () => {
    it('should return statistics for all categories', async () => {
      const stats = await failureClassificationService.getFailureStatistics();
      
      expect(Array.isArray(stats)).toBe(true);
      expect(stats.length).toBeGreaterThan(0);
      
      const firstStat = stats[0];
      expect(firstStat).toHaveProperty('category');
      expect(firstStat).toHaveProperty('count');
      expect(firstStat).toHaveProperty('total_occurrences');
      expect(firstStat).toHaveProperty('avg_rework_time');
      expect(firstStat).toHaveProperty('critical_count');
      expect(firstStat).toHaveProperty('major_count');
      expect(firstStat).toHaveProperty('minor_count');
    });

    it('should have statistics for all four categories', async () => {
      const stats = await failureClassificationService.getFailureStatistics();
      const categories = stats.map(s => s.category);
      
      expect(categories).toContain('COSMETIC');
      expect(categories).toContain('FUNCTIONAL');
      expect(categories).toContain('ELECTRICAL');
      expect(categories).toContain('STRUCTURAL');
    });
  });

  describe('Edge Cases', () => {
    it('should handle empty failed criteria gracefully', async () => {
      const inspectionData = {
        stationId: 1,
        failedCriteria: [],
        notes: ''
      };

      const classification = await failureClassificationService.classifyFailure(inspectionData);
      
      expect(classification).toBeDefined();
      expect(classification.code).toBeDefined();
    });

    it('should handle missing notes field', async () => {
      const inspectionData = {
        stationId: 1,
        failedCriteria: [
          { id: 'visual_check', result: 'FAIL' }
        ]
        // notes field omitted
      };

      const classification = await failureClassificationService.classifyFailure(inspectionData);
      
      expect(classification).toBeDefined();
    });

    it('should handle multiple failed criteria', async () => {
      const inspectionData = {
        stationId: 1,
        failedCriteria: [
          { id: 'visual_check', result: 'FAIL' },
          { id: 'appearance', result: 'FAIL' },
          { id: 'surface_quality', result: 'FAIL' }
        ],
        notes: 'Multiple issues detected'
      };

      const classification = await failureClassificationService.classifyFailure(inspectionData);
      
      expect(classification).toBeDefined();
      // 3+ failures should escalate severity
      expect(['MAJOR', 'CRITICAL']).toContain(classification.severity);
    });

    it('should handle unknown station ID', async () => {
      const inspectionData = {
        stationId: 99,
        failedCriteria: [
          { id: 'test', result: 'FAIL' }
        ]
      };

      const classification = await failureClassificationService.classifyFailure(inspectionData);
      
      expect(classification).toBeDefined();
      expect(classification.code).toBe('COSMETIC_SCRATCH'); // Default
    });
  });

  describe('Cache Management', () => {
    it('should invalidate cache after update', async () => {
      // Get initial reasons
      await failureClassificationService.getFailureReasons();
      
      // Update a reason
      await failureClassificationService.updateFailureReason('COSMETIC_SCRATCH', {
        description: 'Updated description for testing'
      });
      
      // Get reasons again - should fetch from DB, not cache
      const reasons = await failureClassificationService.getFailureReasons();
      const scratch = reasons.find(r => r.code === 'COSMETIC_SCRATCH');
      
      expect(scratch.description).toContain('Updated description');
      
      // Reset description
      await failureClassificationService.updateFailureReason('COSMETIC_SCRATCH', {
        description: 'Surface scratch on panel face'
      });
    });
  });
});

// Export for use in integration tests
export { describe, it, expect };

