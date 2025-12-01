import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { ProgressiveEnhancementStatus } from '../ProgressiveEnhancementStatus';
import { useProgressiveEnhancement } from '../../hooks/useProgressiveEnhancement';

// Mock the hook
jest.mock('../../hooks/useProgressiveEnhancement', () => ({
  useProgressiveEnhancement: jest.fn()
}));

const mockUseProgressiveEnhancement = useProgressiveEnhancement as jest.MockedFunction<typeof useProgressiveEnhancement>;

describe('ProgressiveEnhancementStatus', () => {
  const mockCapabilities = {
    isOnline: true,
    networkQuality: 'excellent' as const,
    storageAvailable: 500,
    batteryLevel: 0.8,
    memoryUsage: 0.4,
    features: {
      'data-storage': true,
      'data-sync': true,
      'real-time-updates': true,
      'file-upload': true,
      'analytics': true,
      'notifications': true,
      'camera': true,
      'barcode-scanning': true,
      'location': true,
      'printing': true
    },
    degradedFeatures: [],
    unavailableFeatures: []
  };

  const defaultMockReturn = {
    capabilities: mockCapabilities,
    isLoading: false,
    error: null,
    isOnline: true,
    isOffline: false,
    isLowBattery: false,
    isLowStorage: false,
    isHighMemoryUsage: false,
    isPoorNetwork: false,
    getRecommendations: jest.fn().mockReturnValue([]),
    refreshCapabilities: jest.fn(),
    getSystemStatusText: jest.fn().mockReturnValue('Optimal'),
    getSystemStatusColor: jest.fn().mockReturnValue('#10B981'),
    getSystemStatusIcon: jest.fn().mockReturnValue('✅'),
    getFeatureStatusText: jest.fn().mockReturnValue('Online'),
    getFeatureStatusColor: jest.fn().mockReturnValue('#10B981'),
    getFeatureStatusIcon: jest.fn().mockReturnValue('✅'),
    isFeatureEnabled: jest.fn().mockReturnValue(true),
    isFeatureDegraded: jest.fn().mockReturnValue(false),
    isFeatureUnavailable: jest.fn().mockReturnValue(false)
  };

  beforeEach(() => {
    jest.clearAllMocks();
    mockUseProgressiveEnhancement.mockReturnValue(defaultMockReturn);
  });

  it('should render loading state', () => {
    mockUseProgressiveEnhancement.mockReturnValue({
      ...defaultMockReturn,
      isLoading: true
    });

    render(<ProgressiveEnhancementStatus />);
    
    expect(screen.getByText('Loading system capabilities...')).toBeInTheDocument();
  });

  it('should render error state', () => {
    const errorMessage = 'Failed to load capabilities';
    mockUseProgressiveEnhancement.mockReturnValue({
      ...defaultMockReturn,
      error: errorMessage
    });

    render(<ProgressiveEnhancementStatus />);
    
    expect(screen.getByText('Capability Check Error')).toBeInTheDocument();
    expect(screen.getByText(errorMessage)).toBeInTheDocument();
    expect(screen.getByText('Retry')).toBeInTheDocument();
  });

  it('should render compact version', () => {
    render(<ProgressiveEnhancementStatus compact />);
    
    expect(screen.getByText('Optimal')).toBeInTheDocument();
    expect(screen.getByText(/Online\s+•\s+excellent/i)).toBeInTheDocument();
    expect(screen.getByText(/10\s+features enabled/i)).toBeInTheDocument();
  });

  it('should render full status with system overview', () => {
    render(<ProgressiveEnhancementStatus />);
    
    expect(screen.getByText('System Capabilities')).toBeInTheDocument();
    const statusMatches = screen.getAllByText(
      (content, element) => element?.textContent?.includes('Status: Optimal') ?? false
    );
    expect(statusMatches.length).toBeGreaterThan(0);
    
    // Check system overview
    expect(screen.getByText('Network Status')).toBeInTheDocument();
    expect(screen.getByText('Online')).toBeInTheDocument();
    expect(screen.getByText('Storage Available')).toBeInTheDocument();
    expect(screen.getByText('500 MB')).toBeInTheDocument();
    expect(screen.getByText('Battery Level')).toBeInTheDocument();
    expect(screen.getByText('80%')).toBeInTheDocument();
    expect(screen.getByText('Memory Usage')).toBeInTheDocument();
    expect(screen.getByText('40%')).toBeInTheDocument();
  });

  it('should render feature status when showDetails is true', () => {
    render(<ProgressiveEnhancementStatus showDetails />);
    
    expect(screen.getByText('Feature Status')).toBeInTheDocument();
    expect(screen.getByText('Data Storage')).toBeInTheDocument();
    expect(screen.getByText('Data Sync')).toBeInTheDocument();
    expect(screen.getByText('Real-time Updates')).toBeInTheDocument();
    expect(screen.getByText('File Upload')).toBeInTheDocument();
  });

  it('should expand and collapse feature details', () => {
    mockUseProgressiveEnhancement.mockReturnValue({
      ...defaultMockReturn,
      isFeatureDegraded: jest.fn().mockImplementation(feature => feature === 'data-sync')
    });

    render(<ProgressiveEnhancementStatus showDetails />);
    
    // Click show details
    const showDetailsButtons = screen.getAllByRole('button', { name: /Show Details/i });
    fireEvent.click(showDetailsButtons[0]);
    
    expect(screen.getByRole('button', { name: /Hide Details/i })).toBeInTheDocument();
    expect(screen.getByText(/This feature is running in degraded mode/)).toBeInTheDocument();
    
    // Click hide details
    fireEvent.click(screen.getByRole('button', { name: /Hide Details/i }));
    
    expect(screen.getByRole('button', { name: /Show Details/i })).toBeInTheDocument();
  });

  it('should show recommendations when available', () => {
    const recommendations = ['Check your network connection', 'Free up storage space'];
    mockUseProgressiveEnhancement.mockReturnValue({
      ...defaultMockReturn,
      getRecommendations: jest.fn().mockReturnValue(recommendations)
    });

    render(<ProgressiveEnhancementStatus showRecommendations />);
    
    expect(screen.getByText('Recommendations')).toBeInTheDocument();
    expect(screen.getByText('Check your network connection')).toBeInTheDocument();
    expect(screen.getByText('Free up storage space')).toBeInTheDocument();
  });

  it('should not show recommendations when showRecommendations is false', () => {
    const recommendations = ['Check your network connection'];
    mockUseProgressiveEnhancement.mockReturnValue({
      ...defaultMockReturn,
      getRecommendations: jest.fn().mockReturnValue(recommendations)
    });

    render(<ProgressiveEnhancementStatus showRecommendations={false} />);
    
    expect(screen.queryByText('Recommendations')).not.toBeInTheDocument();
  });

  it('should handle offline status', () => {
    const offlineCapabilities = { ...mockCapabilities, isOnline: false };
    mockUseProgressiveEnhancement.mockReturnValue({
      ...defaultMockReturn,
      capabilities: offlineCapabilities,
      isOnline: false,
      isOffline: true,
      getSystemStatusText: jest.fn().mockReturnValue('Offline Mode'),
      getSystemStatusColor: jest.fn().mockReturnValue('#F59E0B'),
      getSystemStatusIcon: jest.fn().mockReturnValue('📱')
    });

    render(<ProgressiveEnhancementStatus />);
    
    expect(screen.getByText('Offline Mode')).toBeInTheDocument();
    expect(screen.getByText('Offline')).toBeInTheDocument();
  });

  it('should handle low storage warning', () => {
    const lowStorageCapabilities = { ...mockCapabilities, storageAvailable: 50 };
    mockUseProgressiveEnhancement.mockReturnValue({
      ...defaultMockReturn,
      capabilities: lowStorageCapabilities,
      isLowStorage: true
    });

    render(<ProgressiveEnhancementStatus />);
    
    expect(screen.getByText('50 MB')).toBeInTheDocument();
    expect(screen.getByText('Low storage')).toBeInTheDocument();
  });

  it('should handle low battery warning', () => {
    const lowBatteryCapabilities = { ...mockCapabilities, batteryLevel: 0.1 };
    mockUseProgressiveEnhancement.mockReturnValue({
      ...defaultMockReturn,
      capabilities: lowBatteryCapabilities,
      isLowBattery: true
    });

    render(<ProgressiveEnhancementStatus />);
    
    expect(screen.getByText('10%')).toBeInTheDocument();
    expect(screen.getByText('Low battery')).toBeInTheDocument();
  });

  it('should handle high memory usage warning', () => {
    const highMemoryCapabilities = { ...mockCapabilities, memoryUsage: 0.9 };
    mockUseProgressiveEnhancement.mockReturnValue({
      ...defaultMockReturn,
      capabilities: highMemoryCapabilities,
      isHighMemoryUsage: true
    });

    render(<ProgressiveEnhancementStatus />);
    
    expect(screen.getByText('90%')).toBeInTheDocument();
    expect(screen.getByText('High usage')).toBeInTheDocument();
  });

  it('should handle unknown battery level', () => {
    const unknownBatteryCapabilities = { ...mockCapabilities, batteryLevel: undefined };
    mockUseProgressiveEnhancement.mockReturnValue({
      ...defaultMockReturn,
      capabilities: unknownBatteryCapabilities
    });

    render(<ProgressiveEnhancementStatus />);
    
    expect(screen.getByText('Unknown')).toBeInTheDocument();
    expect(screen.getByText('Good')).toBeInTheDocument();
  });

  it('should refresh capabilities when refresh button is clicked', () => {
    const mockRefreshCapabilities = jest.fn();
    mockUseProgressiveEnhancement.mockReturnValue({
      ...defaultMockReturn,
      refreshCapabilities: mockRefreshCapabilities
    });

    render(<ProgressiveEnhancementStatus />);
    
    fireEvent.click(screen.getByText('Refresh'));
    
    expect(mockRefreshCapabilities).toHaveBeenCalled();
  });

  it('should apply custom className', () => {
    const { container } = render(<ProgressiveEnhancementStatus className="custom-class" />);
    
    expect(container.firstChild).toHaveClass('custom-class');
  });

  it('should show degraded feature notice', () => {
    mockUseProgressiveEnhancement.mockReturnValue({
      ...defaultMockReturn,
      isFeatureDegraded: jest.fn().mockImplementation((feature) => feature === 'data-sync')
    });

    render(<ProgressiveEnhancementStatus showDetails />);
    
    // Click show details for degraded feature
    const showDetailsButtons = screen.getAllByRole('button', { name: /Show Details/i });
    fireEvent.click(showDetailsButtons[0]);
    
    expect(screen.getByText(/This feature is running in degraded mode/)).toBeInTheDocument();
  });

  it('should show unavailable feature notice', () => {
    mockUseProgressiveEnhancement.mockReturnValue({
      ...defaultMockReturn,
      isFeatureUnavailable: jest.fn().mockImplementation((feature) => feature === 'data-storage')
    });

    render(<ProgressiveEnhancementStatus showDetails />);
    
    // Click show details for unavailable feature
    const showDetailsButtons = screen.getAllByRole('button', { name: /Show Details/i });
    fireEvent.click(showDetailsButtons[0]);
    
    expect(screen.getByText(/This feature is not available on your device/)).toBeInTheDocument();
  });
});
