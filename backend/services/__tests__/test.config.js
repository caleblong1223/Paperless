/**
 * Test Configuration for Station 2 Implementation
 * Centralized configuration for all Station 2 related tests
 */

export const testConfig = {
  // Database test configuration
  database: {
    host: process.env.DB_HOST || 'localhost',
    port: process.env.DB_PORT || 5432,
    database: process.env.DB_NAME || 'solar_panel_test',
    user: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASSWORD || 'password',
    ssl: false,
    max: 10,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 2000
  },

  // Test data configuration
  testData: {
    // Manufacturing orders
    manufacturingOrders: [
      {
        id: 1,
        order_number: 'MO-TEST-001',
        panel_type: '72_CELL',
        target_quantity: 100,
        completed_quantity: 25,
        status: 'IN_PROGRESS',
        line_assignment: 'LINE_1'
      },
      {
        id: 2,
        order_number: 'MO-TEST-002',
        panel_type: '144_CELL',
        target_quantity: 50,
        completed_quantity: 26,
        status: 'ACTIVE',
        line_assignment: 'LINE_2'
      }
    ],

    // Test panels
    panels: {
      '72_CELL': Array.from({ length: 25 }, (_, i) => ({
        id: i + 1,
        barcode: `PANEL-72-${String(i + 1).padStart(3, '0')}`,
        panel_type: '72_CELL',
        wattage: 350.5 + (Math.random() - 0.5) * 2,
        vmp: 40.2 + (Math.random() - 0.5) * 0.4,
        imp: 8.72 + (Math.random() - 0.5) * 0.1,
        quality_status: 'PASSED',
        current_station: 'STATION_4',
        manufacturing_order_id: 1
      })),

      '144_CELL': Array.from({ length: 26 }, (_, i) => ({
        id: i + 100,
        barcode: `PANEL-144-${String(i + 1).padStart(3, '0')}`,
        panel_type: '144_CELL',
        wattage: 450.0 + (Math.random() - 0.5) * 3,
        vmp: 50.0 + (Math.random() - 0.5) * 0.5,
        imp: 9.0 + (Math.random() - 0.5) * 0.2,
        quality_status: 'PASSED',
        current_station: 'STATION_4',
        manufacturing_order_id: 2
      }))
    },

    // Test pallets
    pallets: [
      {
        id: 1,
        pallet_number: 'P2024120110001',
        mo_id: 1,
        max_capacity: 25,
        current_panel_count: 25,
        status: 'COMPLETE',
        panel_type: '72_CELL',
        line_assignment: 'LINE_1',
        total_wattage: 8762.5,
        avg_wattage: 350.5,
        min_wattage: 349.8,
        max_wattage: 351.2,
        created_at: '2024-12-01T10:00:00Z',
        completed_at: '2024-12-01T11:00:00Z',
        created_by: 'SYSTEM'
      },
      {
        id: 2,
        pallet_number: 'P2024120110002',
        mo_id: 2,
        max_capacity: 26,
        current_panel_count: 26,
        status: 'COMPLETE',
        panel_type: '144_CELL',
        line_assignment: 'LINE_2',
        total_wattage: 11700.0,
        avg_wattage: 450.0,
        min_wattage: 448.5,
        max_wattage: 451.5,
        created_at: '2024-12-01T11:00:00Z',
        completed_at: '2024-12-01T12:00:00Z',
        created_by: 'SYSTEM'
      }
    ]
  },

  // Performance test configuration
  performance: {
    // Pallet generation performance thresholds
    palletGeneration: {
      maxDurationPerPallet: 100, // ms
      maxConcurrentPallets: 50,
      maxMemoryIncrease: 50 * 1024 * 1024 // 50MB
    },

    // Data compilation performance thresholds
    dataCompilation: {
      maxDurationFor25Panels: 500, // ms
      maxDurationFor100Panels: 1000, // ms
      maxConcurrentCompilations: 20
    },

    // PDF generation performance thresholds
    pdfGeneration: {
      maxDurationPerSheet: 200, // ms
      maxDurationForLargePallet: 3000, // ms
      maxConcurrentSheets: 10
    }
  },

  // Station 2 workflow configuration
  station2: {
    workflowSteps: [
      { id: 2001, name: 'Panel Trimming', isRequired: true },
      { id: 2002, name: 'Panel Cleaning', isRequired: true },
      { id: 2003, name: 'Barcode Verification', isRequired: true },
      { id: 2004, name: 'Visual Inspection', isRequired: true },
      { id: 2005, name: 'Frame Assembly', isRequired: true },
      { id: 2006, name: 'Quality Validation', isRequired: true }
    ],

    criteria: {
      pass: [
        'panel_trimmed',
        'panel_cleaned',
        'barcode_verified',
        'no_visible_flaws',
        'frame_properly_assembled',
        'no_frame_damage',
        'corner_joints_secure',
        'frame_alignment_correct'
      ],
      fail: [
        'frame_misaligned',
        'frame_damage',
        'loose_corner_joints',
        'missing_frame_components',
        'frame_warping'
      ],
      lineSpecific: {
        LINE_1: ['mirror_examination_passed'],
        LINE_2: ['large_panel_handling_verified']
      }
    }
  },

  // Mock data generators
  generators: {
    // Generate test panel data
    generatePanels: (count, panelType = '72_CELL') => {
      return Array.from({ length: count }, (_, i) => ({
        id: i + 1,
        barcode: `PANEL-${panelType}-${String(i + 1).padStart(3, '0')}`,
        panel_type: panelType,
        wattage: panelType === '144_CELL' ? 450.0 : 350.5,
        vmp: panelType === '144_CELL' ? 50.0 : 40.2,
        imp: panelType === '144_CELL' ? 9.0 : 8.72,
        quality_status: 'PASSED',
        current_station: 'STATION_4',
        assigned_at: new Date(Date.now() + i * 60000).toISOString()
      }));
    },

    // Generate test pallet data
    generatePalletData: (palletId, panelCount, panelType = '72_CELL') => {
      return {
        palletInfo: {
          id: palletId,
          pallet_number: `P20241201${palletId}001`,
          mo_id: 1,
          current_panel_count: panelCount,
          panel_type: panelType,
          status: 'COMPLETE',
          created_at: new Date().toISOString()
        },
        panelData: testConfig.generators.generatePanels(panelCount, panelType),
        aggregatedData: {
          totalPanels: panelCount,
          wattageStats: {
            total: panelCount * (panelType === '144_CELL' ? 450.0 : 350.5),
            average: panelType === '144_CELL' ? 450.0 : 350.5
          },
          qualityMetrics: {
            passRate: 100
          }
        }
      };
    },

    // Generate test criteria data
    generateCriteriaData: (line = 'LINE_1', passAll = true) => {
      const baseCriteria = {
        panel_trimmed: passAll,
        panel_cleaned: passAll,
        barcode_verified: passAll,
        no_visible_flaws: passAll,
        frame_properly_assembled: passAll,
        no_frame_damage: passAll,
        corner_joints_secure: passAll,
        frame_alignment_correct: passAll
      };

      if (line === 'LINE_1') {
        baseCriteria.mirror_examination_passed = passAll;
      } else if (line === 'LINE_2') {
        baseCriteria.large_panel_handling_verified = passAll;
      }

      return baseCriteria;
    }
  },

  // Test utilities
  utilities: {
    // Wait for specified time
    wait: (ms) => new Promise(resolve => setTimeout(resolve, ms)),

    // Measure execution time
    measureTime: async (fn) => {
      const start = Date.now();
      const result = await fn();
      const duration = Date.now() - start;
      return { result, duration };
    },

    // Generate random pallet number
    generatePalletNumber: (moId) => {
      const timestamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
      const randomSuffix = Math.floor(Math.random() * 1000).toString().padStart(3, '0');
      return `P${timestamp}${moId}${randomSuffix}`;
    },

    // Validate pallet data structure
    validatePalletData: (palletData) => {
      const requiredFields = [
        'palletInfo.id',
        'palletInfo.pallet_number',
        'palletInfo.mo_id',
        'aggregatedData.totalPanels',
        'aggregatedData.wattageStats.total'
      ];

      return requiredFields.every(field => {
        const value = field.split('.').reduce((obj, key) => obj?.[key], palletData);
        return value !== undefined && value !== null;
      });
    }
  }
};

export default testConfig;
