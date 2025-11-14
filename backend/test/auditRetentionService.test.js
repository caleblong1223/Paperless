import auditRetentionService from '../services/auditRetentionService.js';
import { databaseManager } from '../config/index.js';

describe('AuditRetentionService', () => {
  let originalPool;
  let originalConnected;

  beforeAll(() => {
    originalPool = databaseManager.pool;
    originalConnected = databaseManager.isConnected;
  });

  afterAll(() => {
    databaseManager.pool = originalPool;
    databaseManager.isConnected = originalConnected;
  });

  it('skips retention when database is not connected', async () => {
    databaseManager.pool = null;
    databaseManager.isConnected = false;

    const result = await auditRetentionService.runRetention({ tables: ['audit_logs'] });

    expect(result.tables[0].status).toBe('skipped');
    expect(result.tables[0].reason).toBe('database_not_connected');
  });
});

