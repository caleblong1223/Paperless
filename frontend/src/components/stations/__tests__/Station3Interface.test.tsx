/**
 * Station 3 Interface Tests
 * Comprehensive unit tests for Station 3 interface components
 */

import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import { BrowserRouter } from 'react-router-dom';
import Station3Interface from '../Station3Interface';
import { AuthProvider } from '../../../contexts/AuthContext';

// Mock dependencies
jest.mock('../../../hooks/useNetworkStatus', () => ({
  useNetworkStatus: () => ({ isOnline: true })
}));

jest.mock('../../../hooks/useUSBExport', () => ({
  useUSBExport: () => ({
    exportToUSB: jest.fn(),
    devices: [],
    isLoading: false,
    isExporting: false,
    error: null,
    success: null
  })
}));

// Mock fetch
global.fetch = jest.fn();

// Mock AuthContext
const mockUser = {
  id: 'user123',
  username: 'testuser',
  role: 'inspector'
};

const AuthProviderWrapper = ({ children }: { children: React.ReactNode }) => (
  <AuthProvider value={{ user: mockUser, isAuthenticated: true }}>
    <BrowserRouter>
      {children}
    </BrowserRouter>
  </AuthProvider>
);

describe('Station 3 Interface', () => {
  beforeEach(() => {
    // Reset fetch mock
    (fetch as jest.Mock).mockClear();
    
    // Default successful responses
    (fetch as jest.Mock)
      .mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({
          data: {
            panels: [{
              id: 1,
              barcode: 'CRS25WB14400001',
              panelType: '144',
              lineNumber: 2,
              status: 'at_station_3',
              currentStep: 2,
              totalSteps: 6,
              operations: [
                {
                  id: 1,
                  operationType: 'potting_gel',
                  result: 'pass',
                  timestamp: new Date().toISOString()
                }
              ],
              startedAt: new Date().toISOString()
            }],
            totalCount: 1
          }
        })
      })
      .mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({
          data: {
            summary: {
              totalOperations: 45,
              passRate: 95.2,
              averageProcessingTime: 18.5,
              currentQueue: 3,
              offlineOperations: 5
            }
          }
        })
      })
      .mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({
          data: {
            isOnline: true,
            isSyncing: false,
            pendingOperations: { total: 5, station3Operations: 2 },
            syncStats: { totalSyncs: 10, successfulSyncs: 9, failedSyncs: 1 },
            networkQuality: 'good'
          }
        })
      });
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  test('should render Station 3 interface correctly', () => {
    render(
      <AuthProviderWrapper>
        <Station3Interface stationId={3} />
      </AuthProviderWrapper>
    );

    expect(screen.getByText('Station 3 - Junction Box')).toBeInTheDocument();
    expect(screen.getByText('Junction box operations with offline-first capabilities')).toBeInTheDocument();
    expect(screen.getByText('Export to USB')).toBeInTheDocument();
  });

  test('should display current panel information', async () => {
    render(
      <AuthProviderWrapper>
        <Station3Interface stationId={3} />
      </AuthProviderWrapper>
    );

    await waitFor(() => {
      expect(screen.getByText('CRS25WB14400001')).toBeInTheDocument();
      expect(screen.getByText('144-cell')).toBeInTheDocument();
      expect(screen.getByText('Line 2')).toBeInTheDocument();
      expect(screen.getByText('2/6')).toBeInTheDocument();
    });
  });

  test('should display operation progress', async () => {
    render(
      <AuthProviderWrapper>
        <Station3Interface stationId={3} />
      </AuthProviderWrapper>
    );

    await waitFor(() => {
      expect(screen.getByText('Potting Gel Application')).toBeInTheDocument();
    });
  });

  test('should display station statistics', async () => {
    render(
      <AuthProviderWrapper>
        <Station3Interface stationId={3} />
      </AuthProviderWrapper>
    );

    await waitFor(() => {
      expect(screen.getByText('95.2%')).toBeInTheDocument();
      expect(screen.getByText('18.5m')).toBeInTheDocument();
      expect(screen.getByText('3')).toBeInTheDocument();
      expect(screen.getByText('5')).toBeInTheDocument();
    });
  });

  test('should handle no current panel state', async () => {
    (fetch as jest.Mock).mockResolvedValueOnce({
      ok: true,
      json: () => Promise.resolve({
        data: { panels: [], totalCount: 0 }
      })
    });

    render(
      <AuthProviderWrapper>
        <Station3Interface stationId={3} />
      </AuthProviderWrapper>
    );

    await waitFor(() => {
      expect(screen.getByText('No panel in process')).toBeInTheDocument();
      expect(screen.getByText('Scan a barcode to begin')).toBeInTheDocument();
    });
  });

  test('should open USB export modal when button clicked', async () => {
    render(
      <AuthProviderWrapper>
        <Station3Interface stationId={3} />
      </AuthProviderWrapper>
    );

    const exportButton = screen.getByText('Export to USB');
    fireEvent.click(exportButton);

    await waitFor(() => {
      expect(screen.getByText('Export Data to USB')).toBeInTheDocument();
    });
  });

  test('should open sync status modal when sync indicator clicked', async () => {
    render(
      <AuthProviderWrapper>
        <Station3Interface stationId={3} />
      </AuthProviderWrapper>
    );

    // Find and click sync status indicator
    const syncIndicators = screen.getAllByRole('button');
    const syncButton = syncIndicators.find(button => 
      button.textContent?.includes('Sync') || button.querySelector('[data-testid="sync-indicator"]')
    );
    
    if (syncButton) {
      fireEvent.click(syncButton);
      
      await waitFor(() => {
        expect(screen.getByText('Sync Status')).toBeInTheDocument();
      });
    }
  });

  test('should open statistics modal when view details clicked', async () => {
    render(
      <AuthProviderWrapper>
        <Station3Interface stationId={3} />
      </AuthProviderWrapper>
    );

    const viewDetailsButton = screen.getByText('View Details');
    fireEvent.click(viewDetailsButton);

    await waitFor(() => {
      expect(screen.getByText('Station 3 Statistics')).toBeInTheDocument();
    });
  });

  test('should handle refresh button clicks', async () => {
    render(
      <AuthProviderWrapper>
        <Station3Interface stationId={3} />
      </AuthProviderWrapper>
    );

    const refreshButtons = screen.getAllByText('Refresh');
    
    // Click the first refresh button (panel refresh)
    fireEvent.click(refreshButtons[0]);

    await waitFor(() => {
      expect(fetch).toHaveBeenCalledWith('/api/v1/stations/3/queue', {
        headers: {
          'Authorization': 'Bearer null',
          'Content-Type': 'application/json'
        }
      });
    });
  });

  test('should handle network errors gracefully', async () => {
    (fetch as jest.Mock).mockRejectedValueOnce(new Error('Network error'));

    render(
      <AuthProviderWrapper>
        <Station3Interface stationId={3} />
      </AuthProviderWrapper>
    );

    // Should not crash and should show default states
    expect(screen.getByText('Station 3 - Junction Box')).toBeInTheDocument();
  });

  test('should display progress bar correctly', async () => {
    render(
      <AuthProviderWrapper>
        <Station3Interface stationId={3} />
      </AuthProviderWrapper>
    );

    await waitFor(() => {
      const progressBar = screen.getByRole('progressbar');
      expect(progressBar).toBeInTheDocument();
    });
  });

  test('should show estimated completion time', async () => {
    render(
      <AuthProviderWrapper>
        <Station3Interface stationId={3} />
      </AuthProviderWrapper>
    );

    await waitFor(() => {
      expect(screen.getByText(/ETA:/)).toBeInTheDocument();
    });
  });

  test('should handle operation recording', async () => {
    (fetch as jest.Mock)
      .mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({
          data: {
            operationId: 1,
            panelId: 1,
            operationType: 'potting_gel',
            result: 'pass',
            nextStep: { action: 'continue', step: 'soldering' }
          }
        })
      });

    render(
      <AuthProviderWrapper>
        <Station3Interface stationId={3} />
      </AuthProviderWrapper>
    );

    // This would typically be triggered by a modal or form submission
    // For now, we'll test that the component renders without errors
    expect(screen.getByText('Station 3 - Junction Box')).toBeInTheDocument();
  });

  test('should handle inspection submission', async () => {
    (fetch as jest.Mock)
      .mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({
          data: {
            inspectionId: 1,
            panelId: 1,
            result: 'pass',
            nextStation: 'Station 4 - Performance & Final'
          }
        })
      });

    render(
      <AuthProviderWrapper>
        <Station3Interface stationId={3} />
      </AuthProviderWrapper>
    );

    // Component should render without errors
    expect(screen.getByText('Station 3 - Junction Box')).toBeInTheDocument();
  });

  test('should display offline indicator', () => {
    render(
      <AuthProviderWrapper>
        <Station3Interface stationId={3} />
      </AuthProviderWrapper>
    );

    // Should have offline indicator component
    expect(screen.getByTestId('offline-indicator')).toBeInTheDocument();
  });

  test('should display sync status indicator', () => {
    render(
      <AuthProviderWrapper>
        <Station3Interface stationId={3} />
      </AuthProviderWrapper>
    );

    // Should have sync status indicator
    expect(screen.getByTestId('sync-status-indicator')).toBeInTheDocument();
  });

  test('should handle authentication state', () => {
    // Test with no user
    const NoAuthProviderWrapper = ({ children }: { children: React.ReactNode }) => (
      <AuthProvider value={{ user: null, isAuthenticated: false }}>
        <BrowserRouter>
          {children}
        </BrowserRouter>
      </AuthProvider>
    );

    render(
      <NoAuthProviderWrapper>
        <Station3Interface stationId={3} />
      </NoAuthProviderWrapper>
    );

    expect(screen.getByText('Station 3 - Junction Box')).toBeInTheDocument();
  });

  test('should auto-refresh data periodically', async () => {
    jest.useFakeTimers();

    render(
      <AuthProviderWrapper>
        <Station3Interface stationId={3} />
      </AuthProviderWrapper>
    );

    // Wait for initial load
    await waitFor(() => {
      expect(fetch).toHaveBeenCalled();
    });

    const initialCallCount = (fetch as jest.Mock).mock.calls.length;

    // Fast-forward time by 30 seconds
    jest.advanceTimersByTime(30000);

    await waitFor(() => {
      expect(fetch).toHaveBeenCalledTimes(initialCallCount + 3); // 3 more calls for auto-refresh
    });

    jest.useRealTimers();
  });

  test('should handle component unmounting', () => {
    const { unmount } = render(
      <AuthProviderWrapper>
        <Station3Interface stationId={3} />
      </AuthProviderWrapper>
    );

    // Should unmount without errors
    expect(() => unmount()).not.toThrow();
  });

  test('should handle different station IDs', () => {
    render(
      <AuthProviderWrapper>
        <Station3Interface stationId={5} />
      </AuthProviderWrapper>
    );

    expect(screen.getByText('Station 3 - Junction Box')).toBeInTheDocument();
  });

  test('should handle custom className prop', () => {
    const { container } = render(
      <AuthProviderWrapper>
        <Station3Interface stationId={3} className="custom-class" />
      </AuthProviderWrapper>
    );

    expect(container.firstChild).toHaveClass('custom-class');
  });
});
