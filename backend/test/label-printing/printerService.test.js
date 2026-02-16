/**
 * PrinterService Persistence Unit Tests
 */

import { describe, test, expect, beforeEach, jest } from '@jest/globals';

jest.mock('../../middleware/logger.js', () => ({
  ManufacturingLogger: jest.fn().mockImplementation(() => ({
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
    debug: jest.fn()
  })),
  manufacturingLogger: {
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
    debug: jest.fn()
  }
}));

const mockQuery = jest.fn();
jest.mock('../../config/database.js', () => {
  return {
    default: {
      isConnected: true,
      query: mockQuery,
      getClient: jest.fn(),
      initialize: jest.fn()
    },
    databaseManager: {
      isConnected: true,
      query: mockQuery,
      getClient: jest.fn(),
      initialize: jest.fn()
    }
  };
});

describe('PrinterService persistence', () => {
  let PrinterServiceClass;
  let databaseManager;
  let service;

  const isoNow = () => new Date().toISOString();

  beforeEach(async () => {
    jest.clearAllMocks();
    mockQuery.mockClear();
    ({ databaseManager } = await import('../../config/database.js'));
    databaseManager.query = mockQuery;
    databaseManager.isConnected = true;
    ({ PrinterService: PrinterServiceClass } = await import('../../services/printerService.js'));
    service = new PrinterServiceClass();
    // Ensure the service uses our mocked database manager
    service.db = databaseManager;
    service.processPrintQueue = jest.fn(); // prevent auto-processing during tests
    // Replace networking behaviour with deterministic mocks
    service.checkPrinterConnectivity = jest.fn().mockResolvedValue(true);
    service.sendToPrinter = jest.fn().mockResolvedValue(undefined);
    service.recordJobEvent = jest.fn().mockResolvedValue(undefined);
  });

  test('initialize hydrates pending jobs and marks interrupted jobs failed', async () => {
    const createdAt = isoNow();
    databaseManager.query
      // load all printers
      .mockResolvedValueOnce({ rows: [] })
      // printing jobs to mark failed
      .mockResolvedValueOnce({
        rows: [{ job_id: 'job_printing' }]
      })
      // update query for failed job
      .mockResolvedValueOnce({ rows: [] })
      // insert event for failed job
      .mockResolvedValueOnce({ rows: [] })
      // load pending jobs
      .mockResolvedValueOnce({
        rows: [
          {
            job_id: 'job_pending',
            template_id: null,
            template_version_id: null,
            printer_id: 'printer-1',
            job_type: 'PANEL_LABEL',
            status: 'PENDING',
            priority: 'MEDIUM',
            variables_data: { description: 'Panel labels' },
            metadata: {},
            submitted_by: null,
            created_at: createdAt,
            started_at: null,
            completed_at: null,
            last_error: null
          }
        ]
      });

    await service.initialize();

    expect(databaseManager.query).toHaveBeenCalledTimes(5);
    expect(service.printQueue).toHaveLength(1);
    expect(service.printQueue[0]).toMatchObject({
      id: 'job_pending',
      status: 'pending',
      printerId: 'printer-1',
      data: { description: 'Panel labels' }
    });
  });

  test('addPrintJob persists job and records lifecycle events', async () => {
    // Register a printer first (required for the job)
    service.registerPrinter({
      id: 'zebra-station-4',
      name: 'Zebra ZT410 - Station 4',
      type: 'ZEBRA',
      location: 'Station 4',
      ipAddress: '192.168.1.100',
      port: 9100
    });

    // Mock the INSERT query for job record
    mockQuery
      .mockResolvedValueOnce({ rows: [] }) // persistJobRecord INSERT
      .mockResolvedValueOnce({ rows: [] }); // recordJobEvent INSERT

    const payload = {
      type: 'panel',
      printerId: 'zebra-station-4',
      priority: 'high',
      data: { description: 'Panel labels' },
      template: '1'
    };

    const result = await service.addPrintJob(payload);

    expect(result.id).toMatch(/^job_/);
    expect(service.printQueue).toHaveLength(1);
    expect(service.printQueue[0].status).toBe('queued');
    expect(mockQuery).toHaveBeenCalled();

    const firstCallSql = mockQuery.mock.calls[0][0];
    expect(firstCallSql).toMatch(/INSERT INTO label_print_jobs/i);
  });

  test('getPrintJobs returns persisted jobs when database available', async () => {
    const createdAt = isoNow();
    databaseManager.query
      // job list query
      .mockResolvedValueOnce({
        rows: [
          {
            job_id: 'job_1',
            template_id: 1,
            template_version_id: 2,
            printer_id: 'printer-1',
            job_type: 'PANEL_LABEL',
            status: 'COMPLETED',
            priority: 'HIGH',
            variables_data: { description: 'Panel labels' },
            metadata: {},
            submitted_by: 'user-1',
            created_at: createdAt,
            started_at: createdAt,
            completed_at: createdAt,
            last_error: null
          }
        ]
      })
      // count query
      .mockResolvedValueOnce({ rows: [{ count: '1' }] });

    const response = await service.getPrintJobs({ status: 'completed', limit: 10 });

    expect(databaseManager.query).toHaveBeenCalledTimes(2);
    expect(response.jobs).toHaveLength(1);
    expect(response.pagination.total).toBe(1);
    expect(response.jobs[0]).toMatchObject({
      id: 'job_1',
      status: 'completed',
      priority: 'high',
      templateVersionId: 2
    });
  });

  test('getPrintJobs falls back to in-memory queue when database unavailable', async () => {
    databaseManager.isConnected = false;
    service.printQueue = [
      {
        id: 'job_memory',
        status: 'pending',
        type: 'panel',
        printerId: 'printer-1',
        priority: 'medium',
        data: {}
      }
    ];

    const response = await service.getPrintJobs();

    expect(response.jobs).toHaveLength(1);
    expect(response.jobs[0].id).toBe('job_memory');
    expect(databaseManager.query).not.toHaveBeenCalled();
  });

  test('getPrintQueueStatus aggregates persisted state', async () => {
    databaseManager.query.mockResolvedValueOnce({
      rows: [
        { status: 'PENDING', count: '2' },
        { status: 'PRINTING', count: '1' },
        { status: 'FAILED', count: '1' }
      ]
    });

    const status = await service.getPrintQueueStatus();

    expect(status.totalJobs).toBe(4);
    expect(status.pendingJobs).toBe(2);
    expect(status.printingJobs).toBe(1);
    expect(status.failedJobs).toBe(1);
  });
});

