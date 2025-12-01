/**
 * Offline Status Indicator Tests
 * 
 * Test suite for the OfflineStatusIndicator component.
 */

import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import OfflineStatusIndicator from '../OfflineStatusIndicator';
import { offlineStateManager } from '../../services/offlineStateManager';

// Mock the offline state manager
jest.mock('../../services/offlineStateManager', () => ({
  offlineStateManager: {
    getState: jest.fn(),
    subscribe: jest.fn(),
    forceSync: jest.fn()
  }
}));

const mockOfflineState = {
  isOnline: true,
  networkStatus: {
    online: true,
    connectionType: 'wifi',
    effectiveType: '4g',
    downlink: 10,
    rtt: 50,
    quality: 'good',
    lastChecked: new Date()
  },
  syncStats: {
    totalOperations: 10,
    completedOperations: 8,
    failedOperations: 1,
    pendingOperations: 1,
    conflictOperations: 0,
    averageSyncTime: 1500,
    lastSyncTime: new Date(),
    successRate: 80,
    errorRate: 10
  },
  queueStatus: {
    pending: 0,
    processing: 0,
    completed: 8,
    failed: 0,
    conflicts: 0
  },
  lastSyncTime: new Date(),
  nextSyncTime: null,
  isSyncing: false,
  syncProgress: 0,
  errors: [],
  warnings: [],
  degradedFeatures: [],
  optimisticUpdates: []
};

describe('OfflineStatusIndicator', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (offlineStateManager.getState as jest.Mock).mockReturnValue(mockOfflineState);
    (offlineStateManager.subscribe as jest.Mock).mockReturnValue(jest.fn());
  });

  it('should render compact indicator by default', () => {
    render(<OfflineStatusIndicator compact />);
    
    const indicator = screen.getByTitle('Online');
    expect(indicator).toBeInTheDocument();
    expect(indicator).toHaveClass('w-3', 'h-3', 'rounded-full');
  });

  it('should render full indicator when not compact', () => {
    render(<OfflineStatusIndicator />);
    
    expect(screen.getByText('Online')).toBeInTheDocument();
    expect(screen.getByText('All systems operational')).toBeInTheDocument();
  });

  it('should show offline status when not online', () => {
    const offlineState = { ...mockOfflineState, isOnline: false };
    (offlineStateManager.getState as jest.Mock).mockReturnValue(offlineState);

    render(<OfflineStatusIndicator />);
    
    expect(screen.getByText('Offline')).toBeInTheDocument();
  });

  it('should show syncing status when syncing', () => {
    const syncingState = { 
      ...mockOfflineState, 
      isSyncing: true, 
      syncProgress: 50 
    };
    (offlineStateManager.getState as jest.Mock).mockReturnValue(syncingState);

    render(<OfflineStatusIndicator />);
    
    expect(screen.getByText('Syncing... 50%')).toBeInTheDocument();
  });

  it('should show pending operations count', () => {
    const pendingState = { 
      ...mockOfflineState, 
      queueStatus: { ...mockOfflineState.queueStatus, pending: 5 }
    };
    (offlineStateManager.getState as jest.Mock).mockReturnValue(pendingState);

    render(<OfflineStatusIndicator />);
    
    expect(screen.getByText('5 operations pending sync')).toBeInTheDocument();
  });

  it('should show critical errors', () => {
    const errorState = {
      ...mockOfflineState,
      queueStatus: { ...mockOfflineState.queueStatus, pending: 0 },
      errors: [{
        id: 'error-1',
        type: 'sync',
        severity: 'critical',
        message: 'Critical sync error',
        timestamp: new Date(),
        resolved: false
      }]
    };
    (offlineStateManager.getState as jest.Mock).mockReturnValue(errorState);

    render(<OfflineStatusIndicator />);
    
    expect(screen.getByText('Critical errors detected. Please check the error log.')).toBeInTheDocument();
  });

  it('should show warnings', () => {
    const warningState = {
      ...mockOfflineState,
      queueStatus: { ...mockOfflineState.queueStatus, pending: 0 },
      warnings: [{
        id: 'warning-1',
        type: 'storage',
        message: 'Low storage space',
        timestamp: new Date(),
        dismissed: false
      }]
    };
    (offlineStateManager.getState as jest.Mock).mockReturnValue(warningState);

    render(<OfflineStatusIndicator />);
    
    expect(screen.getByText('Warnings detected. Check the status panel for details.')).toBeInTheDocument();
  });

  it('should expand when clicked', () => {
    render(<OfflineStatusIndicator showDetails />);
    
    const expandButton = screen.getByText('▼');
    fireEvent.click(expandButton);
    
    expect(screen.getByText('Connection')).toBeInTheDocument();
    expect(screen.getByText('Sync Status')).toBeInTheDocument();
    expect(screen.getByText('Health Score')).toBeInTheDocument();
  });

  it('should show connection quality', () => {
    render(<OfflineStatusIndicator showDetails />);
    
    // Click to expand
    fireEvent.click(screen.getByText('▼'));
    
    expect(screen.getByText('Good')).toBeInTheDocument();
  });

  it('should show sync progress bar when syncing', () => {
    const syncingState = { 
      ...mockOfflineState, 
      isSyncing: true, 
      syncProgress: 75 
    };
    (offlineStateManager.getState as jest.Mock).mockReturnValue(syncingState);

    render(<OfflineStatusIndicator showDetails />);
    
    // Click to expand
    fireEvent.click(screen.getByText('▼'));
    
    const progressBar = screen.getByRole('progressbar', { hidden: true });
    expect(progressBar).toHaveStyle('width: 75%');
  });

  it('should show health score', () => {
    render(<OfflineStatusIndicator showDetails />);
    
    // Click to expand
    fireEvent.click(screen.getByText('▼'));
    
    expect(screen.getByText(/100\s*%/)).toBeInTheDocument();
  });

  it('should show error and warning counts', () => {
    const errorWarningState = {
      ...mockOfflineState,
      errors: [
        { id: 'error-1', type: 'sync', severity: 'high', message: 'Error 1', timestamp: new Date(), resolved: false },
        { id: 'error-2', type: 'network', severity: 'medium', message: 'Error 2', timestamp: new Date(), resolved: true }
      ],
      warnings: [
        { id: 'warning-1', type: 'storage', message: 'Warning 1', timestamp: new Date(), dismissed: false },
        { id: 'warning-2', type: 'performance', message: 'Warning 2', timestamp: new Date(), dismissed: true }
      ]
    };
    (offlineStateManager.getState as jest.Mock).mockReturnValue(errorWarningState);

    render(<OfflineStatusIndicator showDetails />);
    
    // Click to expand
    fireEvent.click(screen.getByText('▼'));
    
    expect(screen.getByText('1 errors')).toBeInTheDocument();
    expect(screen.getByText('1 warnings')).toBeInTheDocument();
  });

  it('should show degraded features', () => {
    const degradedState = {
      ...mockOfflineState,
      degradedFeatures: ['real-time-sync', 'live-updates']
    };
    (offlineStateManager.getState as jest.Mock).mockReturnValue(degradedState);

    render(<OfflineStatusIndicator showDetails />);
    
    // Click to expand
    fireEvent.click(screen.getByText('▼'));
    
    expect(screen.getByText('Limited Features')).toBeInTheDocument();
    expect(screen.getByText('real time sync, live updates')).toBeInTheDocument();
  });

  it('should call forceSync when sync button is clicked', () => {
    render(<OfflineStatusIndicator showDetails />);
    
    // Click to expand
    fireEvent.click(screen.getByText('▼'));
    
    const syncButton = screen.getByText('Sync Now');
    fireEvent.click(syncButton);
    
    expect(offlineStateManager.forceSync).toHaveBeenCalled();
  });

  it('should disable sync button when syncing', () => {
    const syncingState = { 
      ...mockOfflineState, 
      isSyncing: true 
    };
    (offlineStateManager.getState as jest.Mock).mockReturnValue(syncingState);

    render(<OfflineStatusIndicator showDetails />);
    
    // Click to expand
    fireEvent.click(screen.getByText('▼'));
    
    const syncButton = screen.getByText('Syncing...');
    expect(syncButton).toBeDisabled();
  });

  it('should disable sync button when offline', () => {
    const offlineState = { 
      ...mockOfflineState, 
      isOnline: false 
    };
    (offlineStateManager.getState as jest.Mock).mockReturnValue(offlineState);

    render(<OfflineStatusIndicator showDetails />);
    
    // Click to expand
    fireEvent.click(screen.getByText('▼'));
    
    const syncButton = screen.getByText('Sync Now');
    expect(syncButton).toBeDisabled();
  });

  it('should position indicator correctly', () => {
    const { rerender } = render(<OfflineStatusIndicator position="top-left" />);
    expect(screen.getByTestId('offline-status-indicator')).toHaveClass('top-4', 'left-4');

    rerender(<OfflineStatusIndicator position="bottom-right" />);
    expect(screen.getByTestId('offline-status-indicator')).toHaveClass('bottom-4', 'right-4');
  });

  it('should format last sync time correctly', () => {
    const recentSyncState = {
      ...mockOfflineState,
      lastSyncTime: new Date(Date.now() - 5 * 60 * 1000) // 5 minutes ago
    };
    (offlineStateManager.getState as jest.Mock).mockReturnValue(recentSyncState);

    render(<OfflineStatusIndicator showDetails />);
    
    // Click to expand
    fireEvent.click(screen.getByText('▼'));
    
    expect(screen.getByText('5m ago')).toBeInTheDocument();
  });

  it('should show never synced when no last sync time', () => {
    const noSyncState = {
      ...mockOfflineState,
      lastSyncTime: null
    };
    (offlineStateManager.getState as jest.Mock).mockReturnValue(noSyncState);

    render(<OfflineStatusIndicator showDetails />);
    
    // Click to expand
    fireEvent.click(screen.getByText('▼'));
    
    expect(screen.getByText('Never')).toBeInTheDocument();
  });
});
