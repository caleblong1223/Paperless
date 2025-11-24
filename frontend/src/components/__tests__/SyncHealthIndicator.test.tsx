import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { SyncHealthIndicator } from '../SyncHealthIndicator';
import { useSyncHealth } from '../../hooks/useSyncHealth';

// Mock the hook
jest.mock('../../hooks/useSyncHealth', () => ({
  useSyncHealth: jest.fn()
}));

const mockUseSyncHealth = useSyncHealth as jest.MockedFunction<typeof useSyncHealth>;

describe('SyncHealthIndicator', () => {
  const mockMetrics = {
    healthScore: 85,
    status: 'healthy' as const,
    lastUpdated: new Date(),
    syncSuccessRate: 0.95,
    averageSyncDuration: 3000,
    totalSyncs: 100,
    successfulSyncs: 95,
    failedSyncs: 5,
    dataThroughput: 2.5,
    totalDataSynced: 250,
    averageDataPerSync: 2.5,
    errorRate: 0.05,
    errorCount: 5,
    errorTypes: {},
    conflictRate: 0.02,
    totalConflicts: 2,
    resolvedConflicts: 2,
    unresolvedConflicts: 0,
    conflictResolutionSuccessRate: 1,
    networkQuality: 'excellent' as const,
    averageNetworkLatency: 50,
    networkUtilization: 0.3,
    queueLength: 0,
    averageQueueProcessingTime: 500,
    storageUsage: 50,
    storageLimit: 100,
    storageUtilization: 0.5
  };

  const defaultMockReturn = {
    metrics: mockMetrics,
    isLoading: false,
    error: null,
    alerts: [],
    activeAlerts: [],
    unreadAlerts: [],
    historicalData: [],
    refreshMetrics: jest.fn(),
    resolveAlert: jest.fn(),
    getHistoricalData: jest.fn(),
    isHealthy: true,
    isDegraded: false,
    isCritical: false,
    getHealthStatusColor: () => '#10B981',
    getHealthStatusIcon: () => '✅',
    getSyncPerformanceText: () => '95.0% success rate, 3.0s avg duration',
    getDataThroughputText: () => '2.50 MB/s throughput, 250.0 MB total',
    getStorageUsageText: () => '50.0% used (50.0/100.0 MB)',
    getNetworkQualityText: () => 'excellent quality, 50ms latency'
  };

  beforeEach(() => {
    jest.clearAllMocks();
    mockUseSyncHealth.mockReturnValue(defaultMockReturn);
  });

  it('should render loading state', () => {
    mockUseSyncHealth.mockReturnValue({
      ...defaultMockReturn,
      isLoading: true
    });

    render(<SyncHealthIndicator />);
    
    expect(screen.getByText('Loading...')).toBeInTheDocument();
    expect(screen.getByRole('status')).toBeInTheDocument();
  });

  it('should render basic health indicator', () => {
    render(<SyncHealthIndicator />);
    
    expect(screen.getByText('85/100')).toBeInTheDocument();
    expect(screen.getByText('✅')).toBeInTheDocument();
  });

  it('should render with details when showDetails is true', () => {
    render(<SyncHealthIndicator showDetails />);
    
    expect(screen.getByText('85/100')).toBeInTheDocument();
    expect(screen.getByText('HEALTHY')).toBeInTheDocument();
    expect(screen.getByText('95.0% success rate, 3.0s avg duration')).toBeInTheDocument();
  });

  it('should handle different health statuses', () => {
    mockUseSyncHealth.mockReturnValue({
      ...defaultMockReturn,
      metrics: { ...mockMetrics, status: 'degraded' as const, healthScore: 75 },
      isHealthy: false,
      isDegraded: true,
      isCritical: false,
      getHealthStatusColor: () => '#F59E0B',
      getHealthStatusIcon: () => '⚠️'
    });

    render(<SyncHealthIndicator showDetails />);
    
    expect(screen.getByText('75/100')).toBeInTheDocument();
    expect(screen.getByText('DEGRADED')).toBeInTheDocument();
    expect(screen.getByText('⚠️')).toBeInTheDocument();
  });

  it('should handle critical status', () => {
    mockUseSyncHealth.mockReturnValue({
      ...defaultMockReturn,
      metrics: { ...mockMetrics, status: 'critical' as const, healthScore: 30 },
      isHealthy: false,
      isDegraded: false,
      isCritical: true,
      getHealthStatusColor: () => '#EF4444',
      getHealthStatusIcon: () => '🚨'
    });

    render(<SyncHealthIndicator showDetails />);
    
    expect(screen.getByText('30/100')).toBeInTheDocument();
    expect(screen.getByText('CRITICAL')).toBeInTheDocument();
    expect(screen.getByText('🚨')).toBeInTheDocument();
  });

  it('should show alert badge when there are unread alerts', () => {
    const mockAlerts = [
      {
        id: 'alert-1',
        type: 'warning' as const,
        severity: 'medium' as const,
        title: 'Test Alert',
        message: 'Test message',
        timestamp: new Date(),
        resolved: false
      }
    ];

    mockUseSyncHealth.mockReturnValue({
      ...defaultMockReturn,
      unreadAlerts: mockAlerts
    });

    render(<SyncHealthIndicator />);
    
    expect(screen.getByText('1')).toBeInTheDocument();
  });

  it('should show multiple alerts badge', () => {
    const mockAlerts = [
      { id: 'alert-1', type: 'warning' as const, severity: 'medium' as const, title: 'Alert 1', message: 'Message 1', timestamp: new Date(), resolved: false },
      { id: 'alert-2', type: 'error' as const, severity: 'high' as const, title: 'Alert 2', message: 'Message 2', timestamp: new Date(), resolved: false }
    ];

    mockUseSyncHealth.mockReturnValue({
      ...defaultMockReturn,
      unreadAlerts: mockAlerts
    });

    render(<SyncHealthIndicator />);
    
    const alertBadge = screen.getByText((content, node) => node?.textContent === '2' && node.tagName === 'DIV');
    expect(alertBadge).toHaveClass('bg-red-500');
  });

  it('should handle click events when onClick is provided', () => {
    const mockOnClick = jest.fn();
    
    render(<SyncHealthIndicator onClick={mockOnClick} />);
    
    const indicator = screen.getByText('85/100').closest('div');
    fireEvent.click(indicator!);
    
    expect(mockOnClick).toHaveBeenCalled();
  });

  it('should not be clickable when onClick is not provided', () => {
    render(<SyncHealthIndicator />);
    
    const indicator = screen.getByText('85/100').closest('div');
    expect(indicator).not.toHaveClass('cursor-pointer');
  });

  it('should apply custom className', () => {
    const { container } = render(<SyncHealthIndicator className="custom-class" />);
    
    expect(container.firstChild).toHaveClass('custom-class');
  });

  it('should truncate performance text when too long', () => {
    mockUseSyncHealth.mockReturnValue({
      ...defaultMockReturn,
      getSyncPerformanceText: () => 'This is a very long performance text that should be truncated because it exceeds the maximum width'
    });

    render(<SyncHealthIndicator showDetails />);
    
    const performanceText = screen.getByText(/This is a very long performance text/);
    expect(performanceText).toHaveClass('truncate');
  });

  it('should handle unknown status', () => {
    mockUseSyncHealth.mockReturnValue({
      ...defaultMockReturn,
      metrics: { ...mockMetrics, status: 'unknown' as const, healthScore: 0 },
      isHealthy: false,
      isDegraded: false,
      isCritical: false,
      getHealthStatusColor: () => '#6B7280',
      getHealthStatusIcon: () => '❓'
    });

    render(<SyncHealthIndicator showDetails />);
    
    expect(screen.getByText('0/100')).toBeInTheDocument();
    expect(screen.getByText('UNKNOWN')).toBeInTheDocument();
    expect(screen.getByText('❓')).toBeInTheDocument();
  });

  it('should not show performance text when showDetails is false', () => {
    render(<SyncHealthIndicator />);
    
    expect(screen.queryByText(/success rate/)).not.toBeInTheDocument();
  });
});
