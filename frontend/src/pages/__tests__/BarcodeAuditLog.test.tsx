import React from 'react';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import BarcodeAuditLog from '../BarcodeAuditLog';
import apiClient from '../../services/apiClient';

jest.mock('../../services/apiClient', () => ({
  get: jest.fn(),
}));

describe('BarcodeAuditLog', () => {
  const mockedGet = apiClient.get as jest.Mock;

  beforeEach(() => {
    jest.clearAllMocks();
  });

  const buildBaseResponse = (overrides: any = {}) => ({
    success: true,
    data: {
      logs: [],
      total: 0,
      ...overrides,
    },
  });

  it('renders INSPECTION_PASS and INSPECTION_FAIL with correct labels and colors', async () => {
    mockedGet.mockResolvedValueOnce(
      buildBaseResponse({
        logs: [
          {
            id: 1,
            barcode: 'CRS25WT3600001',
            mo_id: 1,
            mo_order_number: 'MO-2025-001',
            barcode_id: '1',
            action: 'INSPECTION_PASS',
            action_category: 'STATION_SCAN',
            changes_summary: 'Panel passed inspection',
            performed_by: 'Inspector A',
            performed_by_username: 'inspector_a',
            performed_at: new Date().toISOString(),
            ip_address: '127.0.0.1',
            station_id: 1,
            station_name: 'Station 1',
            notes: null,
          },
          {
            id: 2,
            barcode: 'CRS25WT3600002',
            mo_id: 1,
            mo_order_number: 'MO-2025-001',
            barcode_id: '2',
            action: 'INSPECTION_FAIL',
            action_category: 'STATION_SCAN',
            changes_summary: 'Panel failed inspection',
            performed_by: 'Inspector B',
            performed_by_username: 'inspector_b',
            performed_at: new Date().toISOString(),
            ip_address: '127.0.0.1',
            station_id: 1,
            station_name: 'Station 1',
            notes: null,
          },
        ],
        total: 2,
      }),
    );

    render(<BarcodeAuditLog />);

    // Wait for rows to render
    await waitFor(() => {
      expect(mockedGet).toHaveBeenCalledTimes(1);
    });

    // Check labels
    const passBadge = await screen.findByText('Inspection Passed');
    const failBadge = await screen.findByText('Inspection Failed');

    expect(passBadge).toBeInTheDocument();
    expect(failBadge).toBeInTheDocument();

    // Check colors
    expect(passBadge).toHaveClass('bg-green-100', 'text-green-800');
    expect(failBadge).toHaveClass('bg-red-100', 'text-red-800');
  });

  it.skip('applies action filter when user selects an action', async () => {
    // Initial load with mixed actions
    mockedGet
      .mockResolvedValueOnce(
        buildBaseResponse({
          logs: [
            {
              id: 1,
              barcode: 'CRS25WT3600001',
              mo_id: 1,
              mo_order_number: 'MO-2025-001',
              barcode_id: '1',
              action: 'GENERATED',
              action_category: 'SYSTEM_ACTION',
              changes_summary: 'Barcodes generated',
              performed_by: 'System',
              performed_by_username: 'system',
              performed_at: new Date().toISOString(),
              ip_address: '127.0.0.1',
              station_id: null,
              station_name: null,
              notes: null,
            },
            {
              id: 2,
              barcode: 'CRS25WT3600002',
              mo_id: 1,
              mo_order_number: 'MO-2025-001',
              barcode_id: '2',
              action: 'SCANNED',
              action_category: 'STATION_SCAN',
              changes_summary: 'Panel scanned',
              performed_by: 'Inspector',
              performed_by_username: 'inspector',
              performed_at: new Date().toISOString(),
              ip_address: '127.0.0.1',
              station_id: 1,
              station_name: 'Station 1',
              notes: null,
            },
          ],
          total: 2,
        }),
      )
      // Second call after applying filter - only GENERATED
      .mockResolvedValueOnce(
        buildBaseResponse({
          logs: [
            {
              id: 1,
              barcode: 'CRS25WT3600001',
              mo_id: 1,
              mo_order_number: 'MO-2025-001',
              barcode_id: '1',
              action: 'GENERATED',
              action_category: 'SYSTEM_ACTION',
              changes_summary: 'Barcodes generated',
              performed_by: 'System',
              performed_by_username: 'system',
              performed_at: new Date().toISOString(),
              ip_address: '127.0.0.1',
              station_id: null,
              station_name: null,
              notes: null,
            },
          ],
          total: 1,
        }),
      );

    render(<BarcodeAuditLog />);

    // Initial load
    await waitFor(() => {
      expect(mockedGet).toHaveBeenCalledTimes(1);
    });

    // Open filters panel
    const toggleFiltersButton = screen.getByRole('button', { name: /show filters/i });
    fireEvent.click(toggleFiltersButton);

    // Select "Generated" from the Action filter and click Apply Filters
    const actionSelect = screen.getByText('Action').parentElement?.querySelector('select') as HTMLSelectElement;
    expect(actionSelect).toBeInTheDocument();

    // Change the action filter to GENERATED
    fireEvent.change(actionSelect, { target: { value: 'GENERATED' } });

    const applyButton = screen.getByRole('button', { name: /apply filters/i });
    fireEvent.click(applyButton);

    // After applying filter, second GET should occur
    await waitFor(() => {
      expect(mockedGet).toHaveBeenCalledTimes(2);
    });

    // Only the GENERATED action should be visible
    expect(screen.getByText('GENERATED')).toBeInTheDocument();
    expect(screen.queryByText('SCANNED')).not.toBeInTheDocument();
  });
});

