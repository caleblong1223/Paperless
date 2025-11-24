import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { SyncHealthDashboard } from '../SyncHealthDashboard';
import { useSyncHealth } from '../../hooks/useSyncHealth';

// Mock the hook
jest.mock('../../hooks/useSyncHealth', () => ({
  useSyncHealth: jest.fn()
}));

const mockUseSyncHealth = useSyncHealth as jest.MockedFunction<typeof useSyncHealth>;

describe('SyncHealthDashboard', () => {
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
    errorTypes: { 'NetworkError': 3, 'ValidationError': 2 },
    lastError: {
      message: 'Network timeout',
      timestamp: new Date(),
      type: 'NetworkError'
    },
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
    storageUtilization: 0.5,
    lastSuccessfulSync: new Date('2024-01-15T10:30:00Z'),
    lastSyncAttempt: new Date('2024-01-15T10:35:00Z')
  };

  const mockAlerts = [
    {
      id: 'alert-1',
      type: 'warning' as const,
      severity: 'medium' as const,
      title: 'High Conflict Rate',
      message: 'Sync conflict rate is above threshold',
      timestamp: new Date('2024-01-15T10:00:00Z'),
      resolved: false,
      metadata: { conflictRate: 0.1, threshold: 0.05 }
    },
    {
      id: 'alert-2',
      type: 'error' as const,
      severity: 'high' as const,
      title: 'Sync Failed',
      message: 'Last sync attempt failed',
      timestamp: new Date('2024-01-15T09:00:00Z'),
      resolved: true,
      resolvedAt: new Date('2024-01-15T09:30:00Z')
    }
  ];

  const defaultMockReturn = {
    metrics: mockMetrics,
    isLoading: false,
    error: null,
    alerts: mockAlerts,
    activeAlerts: mockAlerts.filter(a => !a.resolved),
    unreadAlerts: mockAlerts.filter(a => !a.resolved && !a.resolvedAt),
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

    render(<SyncHealthDashboard />);
    
    expect(screen.getByText('Loading sync health...')).toBeInTheDocument();
    expect(screen.getByRole('status')).toBeInTheDocument();
  });

  it('should render error state', () => {
    const errorMessage = 'Failed to load sync health';
    mockUseSyncHealth.mockReturnValue({
      ...defaultMockReturn,
      error: errorMessage
    });

    render(<SyncHealthDashboard />);
    
    expect(screen.getByText('Sync Health Error')).toBeInTheDocument();
    expect(screen.getByText(errorMessage)).toBeInTheDocument();
    expect(screen.getByText('Retry')).toBeInTheDocument();
  });

  it('should render compact version', () => {
    render(<SyncHealthDashboard compact />);
    
    expect(screen.getByText('Sync Health: 85/100')).toBeInTheDocument();
    expect(screen.getByText('HEALTHY')).toBeInTheDocument();
  });

  it('should render full dashboard with overview tab', () => {
    render(<SyncHealthDashboard />);
    
    expect(screen.getByText('Sync Health Dashboard')).toBeInTheDocument();
    expect(screen.getByText(/Health Score:/)).toBeInTheDocument();
    expect(screen.getByText('85.0/100')).toBeInTheDocument();
    expect(screen.getByText((content) => content.includes('HEALTHY'))).toBeInTheDocument();
    
    // Check key metrics
    expect(screen.getByText('Sync Success Rate')).toBeInTheDocument();
    expect(screen.getByText('95.0%')).toBeInTheDocument();
    expect(screen.getByText('Data Throughput')).toBeInTheDocument();
    expect(screen.getByText('2.50 MB/s')).toBeInTheDocument();
    expect(screen.getByText('Storage Usage')).toBeInTheDocument();
    expect(screen.getByText('50.0%')).toBeInTheDocument();
    expect(screen.getByText('Network Quality')).toBeInTheDocument();
    expect(screen.getByText('excellent')).toBeInTheDocument();
  });

  it('should switch between tabs', () => {
    render(<SyncHealthDashboard />);
    
    // Should start with overview tab
    expect(screen.getByText('Sync Success Rate')).toBeInTheDocument();
    
    // Switch to alerts tab
    fireEvent.click(screen.getByText('Alerts (1)'));
    expect(screen.getByText('High Conflict Rate')).toBeInTheDocument();
    
    // Switch to performance tab
    fireEvent.click(screen.getByText('Performance'));
    expect(screen.getByText('Sync Performance')).toBeInTheDocument();
  });

  it('should display alerts correctly', () => {
    render(<SyncHealthDashboard />);
    
    fireEvent.click(screen.getByText('Alerts (1)'));
    
    expect(screen.getByText('High Conflict Rate')).toBeInTheDocument();
    expect(screen.getByText('Sync conflict rate is above threshold')).toBeInTheDocument();
    expect(screen.getByText('MEDIUM')).toBeInTheDocument();
    expect(screen.getByText('Resolve')).toBeInTheDocument();
  });

  it('should handle no alerts state', () => {
    mockUseSyncHealth.mockReturnValue({
      ...defaultMockReturn,
      activeAlerts: [],
      unreadAlerts: []
    });

    render(<SyncHealthDashboard />);
    
    fireEvent.click(screen.getByText('Alerts (0)'));
    
    expect(screen.getByText('No Active Alerts')).toBeInTheDocument();
    expect(screen.getByText('All sync systems are operating normally.')).toBeInTheDocument();
  });

  it('should expand and collapse alert details', () => {
    render(<SyncHealthDashboard />);
    
    fireEvent.click(screen.getByText('Alerts (1)'));
    
    // Click show details
    fireEvent.click(screen.getByText('Show Details'));
    
    expect(screen.getByText('Hide Details')).toBeInTheDocument();
    expect(screen.getByText(/"conflictRate": 0.1/)).toBeInTheDocument();
    
    // Click hide details
    fireEvent.click(screen.getByText('Hide Details'));
    
    expect(screen.getByText('Show Details')).toBeInTheDocument();
  });

  it('should resolve alerts', async () => {
    const mockResolveAlert = jest.fn();
    mockUseSyncHealth.mockReturnValue({
      ...defaultMockReturn,
      resolveAlert: mockResolveAlert
    });

    render(<SyncHealthDashboard />);
    
    fireEvent.click(screen.getByText('Alerts (1)'));
    fireEvent.click(screen.getByText('Resolve'));
    
    expect(mockResolveAlert).toHaveBeenCalledWith('alert-1');
  });

  it('should refresh metrics', async () => {
    const mockRefreshMetrics = jest.fn();
    mockUseSyncHealth.mockReturnValue({
      ...defaultMockReturn,
      refreshMetrics: mockRefreshMetrics
    });

    render(<SyncHealthDashboard />);
    
    fireEvent.click(screen.getByText('Refresh'));
    
    expect(mockRefreshMetrics).toHaveBeenCalled();
  });

  it('should display performance metrics', () => {
    render(<SyncHealthDashboard />);
    
    fireEvent.click(screen.getByText('Performance'));
    
    expect(screen.getByText('Sync Performance')).toBeInTheDocument();
    expect(screen.getAllByText('Success Rate').length).toBeGreaterThan(0);
    expect(screen.getByText('95.0%')).toBeInTheDocument();
    expect(screen.getAllByText('Average Duration').length).toBeGreaterThan(0);
    expect(screen.getByText('3.0s')).toBeInTheDocument();
    
    expect(screen.getByText('Data Metrics')).toBeInTheDocument();
    expect(screen.getByText('Throughput')).toBeInTheDocument();
    expect(screen.getByText('2.50 MB/s')).toBeInTheDocument();
    
    expect(screen.getByText('Conflict Resolution')).toBeInTheDocument();
    expect(screen.getByText('Total Conflicts')).toBeInTheDocument();
    expect(screen.getAllByText('2').length).toBeGreaterThan(0);
  });

  it('should display recent activity', () => {
    render(<SyncHealthDashboard />);
    
    expect(screen.getByText('Recent Activity')).toBeInTheDocument();
    expect(screen.getByText('Last Successful Sync')).toBeInTheDocument();
    expect(screen.getByText('Last Sync Attempt')).toBeInTheDocument();
    expect(screen.getByText('Queue Length')).toBeInTheDocument();
    expect(screen.getByText('0 pending')).toBeInTheDocument();
  });

  it('should handle different health statuses', () => {
    mockUseSyncHealth.mockReturnValue({
      ...defaultMockReturn,
      metrics: { ...mockMetrics, status: 'critical' as const, healthScore: 30 },
      isHealthy: false,
      isDegraded: false,
      isCritical: true,
      getHealthStatusColor: () => '#EF4444',
      getHealthStatusIcon: () => '🚨'
    });

    render(<SyncHealthDashboard />);
    
    expect(screen.getByText(/Health Score:/)).toBeInTheDocument();
    expect(screen.getByText('30.0/100')).toBeInTheDocument();
    expect(screen.getByText((content) => content.includes('CRITICAL'))).toBeInTheDocument();
  });

  it('should show unread alerts badge', () => {
    mockUseSyncHealth.mockReturnValue({
      ...defaultMockReturn,
      unreadAlerts: [mockAlerts[0]]
    });

    render(<SyncHealthDashboard />);
    
    expect(screen.getByText('1 New Alert')).toBeInTheDocument();
  });

  it('should apply custom className', () => {
    const { container } = render(<SyncHealthDashboard className="custom-class" />);
    
    expect(container.firstChild).toHaveClass('custom-class');
  });

  it('should hide alerts when showAlerts is false', () => {
    render(<SyncHealthDashboard showAlerts={false} />);
    
    // Should not show alerts tab
    expect(screen.queryByText('Alerts')).not.toBeInTheDocument();
  });
});
