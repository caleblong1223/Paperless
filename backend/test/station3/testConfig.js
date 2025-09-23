/**
 * Station 3 Test Configuration
 * Centralized test configuration and utilities for Station 3 testing
 */

import { jest } from '@jest/globals';

// Test configuration
export const TEST_CONFIG = {
  // Database configuration for testing
  DATABASE: {
    HOST: process.env.TEST_DB_HOST || 'localhost',
    PORT: process.env.TEST_DB_PORT || 5432,
    NAME: process.env.TEST_DB_NAME || 'solar_panel_test',
    USER: process.env.TEST_DB_USER || 'test_user',
    PASSWORD: process.env.TEST_DB_PASSWORD || 'test_password'
  },

  // Redis configuration for testing
  REDIS: {
    HOST: process.env.TEST_REDIS_HOST || 'localhost',
    PORT: process.env.TEST_REDIS_PORT || 6379,
    DB: process.env.TEST_REDIS_DB || 1
  },

  // Test data configuration
  TEST_DATA: {
    BARCODES: {
      VALID: [
        'CRS25WB14400001',
        'CRS24BT03600002',
        'CRS26WW06000003',
        'CRS25WB14400004',
        'CRS24BT03600005'
      ],
      INVALID: [
        'INVALID123',
        'CRS25WB144',
        'CRS25WB14400001EXTRA',
        'WRONG_FORMAT_123',
        'CRS25WB14400001',
        'CRS25WB14400001'
      ]
    },
    PANELS: {
      VALID: [
        {
          barcode: 'CRS25WB14400001',
          panelType: '144',
          lineNumber: 2,
          status: 'at_station_3'
        },
        {
          barcode: 'CRS24BT03600002',
          panelType: '36',
          lineNumber: 1,
          status: 'at_station_3'
        }
      ]
    },
    OPERATIONS: {
      VALID: [
        {
          operationType: 'potting_gel',
          result: 'pass',
          data: { coverage: 95, thickness: 2.5 }
        },
        {
          operationType: 'soldering',
          result: 'pass',
          data: { jointIntegrity: 'good', temperature: 350 }
        },
        {
          operationType: 'capping',
          result: 'pass',
          data: { sealQuality: 'excellent' }
        },
        {
          operationType: 'el_testing',
          result: 'pass',
          data: { defectsDetected: 0, testVoltage: 72 }
        },
        {
          operationType: 'barcode_verification',
          result: 'pass',
          data: { readability: 'excellent', position: 'correct' }
        },
        {
          operationType: 'alignment',
          result: 'pass',
          data: { tolerance: 'within_spec' }
        }
      ],
      INVALID: [
        {
          operationType: 'invalid_operation',
          result: 'pass'
        },
        {
          operationType: 'potting_gel',
          result: 'invalid_result'
        }
      ]
    },
    CRITERIA: {
      PASS: {
        pottingGelApplied: true,
        jboxSoldered: true,
        jboxCapped: true,
        elTested: true,
        barcodeVerified: true,
        evaBacksheetAlignment: true
      },
      FAIL: {
        pottingGelApplied: false,
        jboxSoldered: true,
        jboxCapped: true,
        elTested: true,
        barcodeVerified: true,
        evaBacksheetAlignment: true
      }
    }
  },

  // Mock data for testing
  MOCK_DATA: {
    USER: {
      id: 'test-user-123',
      username: 'testuser',
      role: 'inspector',
      permissions: ['scan_panels', 'record_operations', 'submit_inspections']
    },
    STATION_3_CONFIG: {
      id: 3,
      name: 'Station 3 - Junction Box',
      type: 'JUNCTION_BOX',
      lineNumber: 1,
      workflowSteps: [
        { id: 3001, name: 'Potting Gel Application', status: 'PENDING' },
        { id: 3002, name: 'Junction Box Soldering', status: 'PENDING' },
        { id: 3003, name: 'Junction Box Capping', status: 'PENDING' },
        { id: 3004, name: 'EL Testing', status: 'PENDING' },
        { id: 3005, name: 'Barcode Verification', status: 'PENDING' },
        { id: 3006, name: 'EVA and Backsheet Alignment', status: 'PENDING' }
      ]
    },
    USB_DEVICES: [
      {
        path: '/media/usb1',
        name: 'USB Drive 1',
        totalSpace: 1000000000,
        freeSpace: 800000000,
        mountPoint: '/media/usb1',
        available: true
      },
      {
        path: '/media/usb2',
        name: 'USB Drive 2',
        totalSpace: 2000000000,
        freeSpace: 1500000000,
        mountPoint: '/media/usb2',
        available: true
      }
    ],
    EXPORT_FORMATS: {
      csv: {
        id: 'csv',
        name: 'CSV (Comma Separated Values)',
        description: 'Spreadsheet-compatible format',
        extension: '.csv',
        mimeType: 'text/csv',
        supportsCompression: true
      },
      json: {
        id: 'json',
        name: 'JSON (JavaScript Object Notation)',
        description: 'Structured data format',
        extension: '.json',
        mimeType: 'application/json',
        supportsCompression: true
      },
      sql: {
        id: 'sql',
        name: 'SQL (Structured Query Language)',
        description: 'Database import format',
        extension: '.sql',
        mimeType: 'application/sql',
        supportsCompression: true
      }
    },
    EXPORT_TYPES: {
      panels: {
        id: 'panels',
        name: 'Panels Data',
        description: 'Panel information and status'
      },
      operations: {
        id: 'operations',
        name: 'Operations Data',
        description: 'Station 3 operation records'
      },
      inspections: {
        id: 'inspections',
        name: 'Inspections Data',
        description: 'Quality inspection results'
      },
      all_data: {
        id: 'all_data',
        name: 'All Data',
        description: 'Complete Station 3 data export'
      }
    }
  },

  // Test timeouts
  TIMEOUTS: {
    DEFAULT: 5000,
    API_CALL: 10000,
    DATABASE_OPERATION: 15000,
    FILE_OPERATION: 20000
  },

  // Test URLs
  URLS: {
    BASE: 'http://localhost:3000',
    API: 'http://localhost:3000/api/v1',
    STATION_3: 'http://localhost:3000/api/v1/stations/3',
    USB_EXPORT: 'http://localhost:3000/api/v1/usb-export',
    OFFLINE: 'http://localhost:3000/api/v1/offline',
    SYNC: 'http://localhost:3000/api/v1/sync'
  }
};

// Test utilities
export const TestUtils = {
  /**
   * Create a mock JWT token for testing
   */
  createMockToken: (user = TEST_CONFIG.MOCK_DATA.USER) => {
    return `mock-jwt-token-${user.id}`;
  },

  /**
   * Create mock request headers with authentication
   */
  createAuthHeaders: (token = null) => {
    return {
      'Authorization': `Bearer ${token || TestUtils.createMockToken()}`,
      'Content-Type': 'application/json'
    };
  },

  /**
   * Create mock API response
   */
  createMockResponse: (data, success = true, status = 200) => {
    return {
      ok: status >= 200 && status < 300,
      status,
      json: () => Promise.resolve({
        success,
        data,
        message: success ? 'Operation successful' : 'Operation failed'
      })
    };
  },

  /**
   * Create mock error response
   */
  createMockErrorResponse: (error, code = 'TEST_ERROR', status = 500) => {
    return {
      ok: false,
      status,
      json: () => Promise.resolve({
        success: false,
        error,
        code,
        details: process.env.NODE_ENV === 'development' ? error : undefined
      })
    };
  },

  /**
   * Wait for async operations to complete
   */
  waitFor: (condition, timeout = TEST_CONFIG.TIMEOUTS.DEFAULT) => {
    return new Promise((resolve, reject) => {
      const startTime = Date.now();
      
      const check = () => {
        if (condition()) {
          resolve();
        } else if (Date.now() - startTime > timeout) {
          reject(new Error(`Timeout waiting for condition after ${timeout}ms`));
        } else {
          setTimeout(check, 10);
        }
      };
      
      check();
    });
  },

  /**
   * Create test database connection
   */
  createTestDatabase: async () => {
    // Mock database connection for testing
    return {
      query: jest.fn(),
      connect: jest.fn(),
      disconnect: jest.fn(),
      beginTransaction: jest.fn(),
      commit: jest.fn(),
      rollback: jest.fn()
    };
  },

  /**
   * Create test Redis connection
   */
  createTestRedis: () => {
    return {
      get: jest.fn(),
      set: jest.fn(),
      del: jest.fn(),
      exists: jest.fn(),
      expire: jest.fn(),
      connect: jest.fn(),
      disconnect: jest.fn()
    };
  },

  /**
   * Generate test barcode
   */
  generateTestBarcode: (year = 25, frameType = 'WB', backsheetType = '144', sequence = 1) => {
    return `CRS${year}${frameType}${backsheetType}${sequence.toString().padStart(5, '0')}`;
  },

  /**
   * Validate barcode format
   */
  validateBarcode: (barcode) => {
    const pattern = /^CRS(\d{2})(WB|BT|WW)(\d{3})(\d{5})$/;
    const match = barcode.match(pattern);
    
    if (!match) return null;
    
    return {
      barcode,
      year: parseInt(match[1]),
      frameType: match[2] === 'WB' ? 'silver' : match[2] === 'BT' ? 'black' : 'white',
      backsheetType: match[2] === 'WB' ? 'white' : match[2] === 'BT' ? 'black' : 'white',
      panelType: parseInt(match[3]),
      sequence: parseInt(match[4]),
      line: match[3] === '036' ? 1 : 2
    };
  },

  /**
   * Calculate panel specifications
   */
  calculatePanelSpecs: (panelType) => {
    const specs = {
      36: { wattage: 150, voltage: 18, current: 8.3 },
      40: { wattage: 180, voltage: 20, current: 9.0 },
      60: { wattage: 250, voltage: 30, current: 8.3 },
      72: { wattage: 300, voltage: 36, current: 8.3 },
      144: { wattage: 500, voltage: 72, current: 6.9 }
    };
    
    return specs[panelType] || specs[60]; // Default to 60-cell specs
  },

  /**
   * Create mock file system operations
   */
  createMockFileSystem: () => {
    return {
      stat: jest.fn(),
      readdir: jest.fn(),
      writeFile: jest.fn(),
      readFile: jest.fn(),
      unlink: jest.fn(),
      mkdir: jest.fn(),
      access: jest.fn()
    };
  },

  /**
   * Create mock USB device
   */
  createMockUSBDevice: (overrides = {}) => {
    return {
      path: '/media/usb',
      name: 'Test USB Drive',
      totalSpace: 1000000000,
      freeSpace: 800000000,
      mountPoint: '/media/usb',
      available: true,
      ...overrides
    };
  },

  /**
   * Create mock export data
   */
  createMockExportData: (type, recordCount = 10) => {
    const baseData = {
      type,
      metadata: {
        totalRecords: recordCount,
        exportedAt: new Date().toISOString()
      }
    };

    switch (type) {
      case 'panels':
        return {
          ...baseData,
          data: Array.from({ length: recordCount }, (_, i) => ({
            id: i + 1,
            barcode: TestUtils.generateTestBarcode(25, 'WB', '144', i + 1),
            panelType: '144',
            lineNumber: 2,
            status: 'station_3_complete',
            createdAt: new Date().toISOString(),
            completedAt: new Date().toISOString()
          }))
        };
      case 'operations':
        return {
          ...baseData,
          data: Array.from({ length: recordCount }, (_, i) => ({
            id: i + 1,
            panelId: Math.floor(i / 6) + 1,
            operationType: 'potting_gel',
            result: 'pass',
            timestamp: new Date().toISOString(),
            operatorId: 'testuser'
          }))
        };
      case 'inspections':
        return {
          ...baseData,
          data: Array.from({ length: recordCount }, (_, i) => ({
            id: i + 1,
            panelId: i + 1,
            stationId: 3,
            result: 'pass',
            criteriaData: TEST_CONFIG.TEST_DATA.CRITERIA.PASS,
            timestamp: new Date().toISOString()
          }))
        };
      default:
        return baseData;
    }
  }
};

// Test setup and teardown utilities
export const TestSetup = {
  /**
   * Setup test environment
   */
  setup: async () => {
    // Set test environment variables
    process.env.NODE_ENV = 'test';
    process.env.TEST_MODE = 'true';
    
    // Clear any existing mocks
    jest.clearAllMocks();
    
    // Setup global test timeout
    jest.setTimeout(TEST_CONFIG.TIMEOUTS.DEFAULT);
  },

  /**
   * Teardown test environment
   */
  teardown: async () => {
    // Clear all mocks
    jest.clearAllMocks();
    jest.restoreAllMocks();
    
    // Reset environment
    delete process.env.TEST_MODE;
  }
};

export default {
  TEST_CONFIG,
  TestUtils,
  TestSetup
};
