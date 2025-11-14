/**
 * USB Export Service Advanced Format Tests
 */

import { describe, it, expect, beforeAll, beforeEach, afterEach, jest } from '@jest/globals';
import fs from 'fs/promises';
import path from 'path';
import os from 'os';

const createTempDir = async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'usb-export-'));
  return dir;
};

describe('USB Export Service - Rich Formats', () => {
  let devicePath;
  let sourceDir;
  let usbExportService;
  let exportService;

  beforeAll(async () => {
    ({ default: usbExportService } = await import('../services/usbExportService.js'));
    ({ default: exportService } = await import('../services/exportService.js'));
  });

  beforeEach(async () => {
    devicePath = await createTempDir();
    sourceDir = await createTempDir();
    usbExportService.isInitialized = true;
    jest.spyOn(usbExportService, 'generateExportData').mockResolvedValue({
      type: 'panels',
      data: [],
      metadata: { totalRecords: 0 }
    });
  });

  afterEach(async () => {
    jest.restoreAllMocks();
    if (devicePath) {
      await fs.rm(devicePath, { recursive: true, force: true });
    }
    if (sourceDir) {
      await fs.rm(sourceDir, { recursive: true, force: true });
    }
  });

  it('should export Excel report to USB using exportService', async () => {
    const sourceFile = path.join(sourceDir, 'report.xlsx');
    await fs.writeFile(sourceFile, 'excel-data');

    const exportSpy = jest
      .spyOn(exportService, 'exportComprehensiveReport')
      .mockResolvedValue({
        success: true,
        filename: 'report.xlsx',
        filepath: sourceFile,
        format: 'Excel',
        generatedAt: new Date().toISOString(),
        meta: { totalRecords: 42, moCount: 30, panelCount: 12 }
      });

    const result = await usbExportService.exportToUSB({
      devicePath,
      exportType: usbExportService.exportTypes.ALL_DATA,
      format: 'xlsx',
      dateRange: {
        from: '2025-01-01',
        to: '2025-01-31'
      },
      includeMetadata: true,
      compression: false
    });

    expect(exportSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        dateFrom: expect.any(String),
        dateTo: expect.any(String)
      }),
      expect.objectContaining({ format: 'Excel' })
    );
    expect(result.success).toBe(true);
    expect(result.fileName.endsWith('.xlsx')).toBe(true);
    expect(result.recordCount).toBe(42);
    expect(result.validation?.valid).toBe(true);

    const destinationFile = path.join(devicePath, result.fileName);
    const content = await fs.readFile(destinationFile, 'utf8');
    expect(content).toBe('excel-data');
  });

  it('should export PDF report to USB using exportService', async () => {
    const sourceFile = path.join(sourceDir, 'report.pdf');
    await fs.writeFile(sourceFile, 'pdf-data');

    const exportSpy = jest
      .spyOn(exportService, 'exportComprehensiveReport')
      .mockResolvedValue({
        success: true,
        filename: 'report.pdf',
        filepath: sourceFile,
        format: 'PDF',
        generatedAt: new Date().toISOString(),
        meta: { totalRecords: 7, moCount: 5, panelCount: 2 }
      });

    const result = await usbExportService.exportToUSB({
      devicePath,
      exportType: usbExportService.exportTypes.STATION_STATS,
      format: 'pdf',
      dateRange: {
        from: '2025-02-01',
        to: '2025-02-10'
      },
      includeMetadata: true,
      compression: false
    });

    expect(exportSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        dateFrom: expect.any(String),
        dateTo: expect.any(String)
      }),
      expect.objectContaining({ format: 'PDF' })
    );
    expect(result.success).toBe(true);
    expect(result.fileName.endsWith('.pdf')).toBe(true);
    expect(result.recordCount).toBe(7);
    expect(result.validation?.valid).toBe(true);

    const destinationFile = path.join(devicePath, result.fileName);
    const content = await fs.readFile(destinationFile, 'utf8');
    expect(content).toBe('pdf-data');
  });
});

