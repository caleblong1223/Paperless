import { renderHook, act } from '@testing-library/react-hooks';
import { useProgressiveEnhancement } from '../useProgressiveEnhancement';
import { progressiveEnhancementService } from '../../services/progressiveEnhancementService';

// Mock the progressive enhancement service
jest.mock('../../services/progressiveEnhancementService', () => ({
  progressiveEnhancementService: {
    initialize: jest.fn(),
    getCapabilities: jest.fn(),
    isFeatureEnabled: jest.fn(),
    isFeatureDegraded: jest.fn(),
    isFeatureUnavailable: jest.fn(),
    getFeatureFallback: jest.fn(),
    getOptimalStrategy: jest.fn(),
    getSystemRecommendations: jest.fn(),
    subscribe: jest.fn(),
    forceCapabilityCheck: jest.fn()
  }
}));

const mockProgressiveEnhancementService = progressiveEnhancementService as jest.Mocked<typeof progressiveEnhancementService>;

describe('useProgressiveEnhancement', () => {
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
    isFeatureEnabled: jest.fn().mockReturnValue(true),
    isFeatureDegraded: jest.fn().mockReturnValue(false),
    isFeatureUnavailable: jest.fn().mockReturnValue(false),
    getFeatureFallback: jest.fn().mockReturnValue('Fallback strategy'),
    getOptimalStrategy: jest.fn().mockReturnValue('online' as const),
    getSystemRecommendations: jest.fn().mockReturnValue([]),
    refreshCapabilities: jest.fn(),
    isOnline: true,
    isOffline: false,
    isLowBattery: false,
    isLowStorage: false,
    isHighMemoryUsage: false,
    isPoorNetwork: false,
    canSync: true,
    canUpload: true,
    canUseRealTime: true,
    canUseNotifications: true,
    canUseCamera: true,
    canUseLocation: true,
    getFeatureStatusText: jest.fn().mockReturnValue('Online'),
    getFeatureStatusColor: jest.fn().mockReturnValue('#10B981'),
    getFeatureStatusIcon: jest.fn().mockReturnValue('✅'),
    getSystemStatusText: jest.fn().mockReturnValue('Optimal'),
    getSystemStatusColor: jest.fn().mockReturnValue('#10B981'),
    getSystemStatusIcon: jest.fn().mockReturnValue('✅')
  };

  beforeEach(() => {
    jest.clearAllMocks();
    
    mockProgressiveEnhancementService.initialize.mockResolvedValue(undefined);
    mockProgressiveEnhancementService.getCapabilities.mockReturnValue(mockCapabilities);
    mockProgressiveEnhancementService.isFeatureEnabled.mockReturnValue(true);
    mockProgressiveEnhancementService.isFeatureDegraded.mockReturnValue(false);
    mockProgressiveEnhancementService.isFeatureUnavailable.mockReturnValue(false);
    mockProgressiveEnhancementService.getFeatureFallback.mockReturnValue('Fallback strategy');
    mockProgressiveEnhancementService.getOptimalStrategy.mockReturnValue('online');
    mockProgressiveEnhancementService.getSystemRecommendations.mockReturnValue([]);
    mockProgressiveEnhancementService.forceCapabilityCheck.mockResolvedValue(undefined);
    mockProgressiveEnhancementService.subscribe.mockReturnValue(() => {});
  });

  it('should initialize and return capabilities', async () => {
    const { result, waitForNextUpdate } = renderHook(() => useProgressiveEnhancement());

    expect(result.current.isLoading).toBe(true);
    expect(result.current.error).toBe(null);

    await waitForNextUpdate();

    expect(mockProgressiveEnhancementService.initialize).toHaveBeenCalled();
    expect(result.current.isLoading).toBe(false);
    expect(result.current.error).toBe(null);
    expect(result.current.capabilities).toEqual(mockCapabilities);
  });

  it('should handle initialization errors', async () => {
    const errorMessage = 'Failed to initialize';
    mockProgressiveEnhancementService.initialize.mockRejectedValue(new Error(errorMessage));

    const { result, waitForNextUpdate } = renderHook(() => useProgressiveEnhancement());

    await waitForNextUpdate();

    expect(result.current.isLoading).toBe(false);
    expect(result.current.error).toBe(errorMessage);
  });

  it('should provide system status helpers', async () => {
    const { result, waitForNextUpdate } = renderHook(() => useProgressiveEnhancement());

    await waitForNextUpdate();

    expect(result.current.isOnline).toBe(true);
    expect(result.current.isOffline).toBe(false);
    expect(result.current.isLowBattery).toBe(false);
    expect(result.current.isLowStorage).toBe(false);
    expect(result.current.isHighMemoryUsage).toBe(false);
    expect(result.current.isPoorNetwork).toBe(false);
  });

  it('should handle offline status', async () => {
    const offlineCapabilities = { ...mockCapabilities, isOnline: false };
    mockProgressiveEnhancementService.getCapabilities.mockReturnValue(offlineCapabilities);

    const { result, waitForNextUpdate } = renderHook(() => useProgressiveEnhancement());

    await waitForNextUpdate();

    expect(result.current.isOnline).toBe(false);
    expect(result.current.isOffline).toBe(true);
  });

  it('should handle low battery status', async () => {
    const lowBatteryCapabilities = { ...mockCapabilities, batteryLevel: 0.1 };
    mockProgressiveEnhancementService.getCapabilities.mockReturnValue(lowBatteryCapabilities);

    const { result, waitForNextUpdate } = renderHook(() => useProgressiveEnhancement());

    await waitForNextUpdate();

    expect(result.current.isLowBattery).toBe(true);
  });

  it('should handle low storage status', async () => {
    const lowStorageCapabilities = { ...mockCapabilities, storageAvailable: 50 };
    mockProgressiveEnhancementService.getCapabilities.mockReturnValue(lowStorageCapabilities);

    const { result, waitForNextUpdate } = renderHook(() => useProgressiveEnhancement());

    await waitForNextUpdate();

    expect(result.current.isLowStorage).toBe(true);
  });

  it('should handle high memory usage', async () => {
    const highMemoryCapabilities = { ...mockCapabilities, memoryUsage: 0.9 };
    mockProgressiveEnhancementService.getCapabilities.mockReturnValue(highMemoryCapabilities);

    const { result, waitForNextUpdate } = renderHook(() => useProgressiveEnhancement());

    await waitForNextUpdate();

    expect(result.current.isHighMemoryUsage).toBe(true);
  });

  it('should handle poor network quality', async () => {
    const poorNetworkCapabilities = { ...mockCapabilities, networkQuality: 'poor' as const };
    mockProgressiveEnhancementService.getCapabilities.mockReturnValue(poorNetworkCapabilities);

    const { result, waitForNextUpdate } = renderHook(() => useProgressiveEnhancement());

    await waitForNextUpdate();

    expect(result.current.isPoorNetwork).toBe(true);
  });

  it('should provide feature-specific helpers', async () => {
    const { result, waitForNextUpdate } = renderHook(() => useProgressiveEnhancement());

    await waitForNextUpdate();

    expect(result.current.canSync).toBe(true);
    expect(result.current.canUpload).toBe(true);
    expect(result.current.canUseRealTime).toBe(true);
    expect(result.current.canUseNotifications).toBe(true);
    expect(result.current.canUseCamera).toBe(true);
    expect(result.current.canUseLocation).toBe(true);
  });

  it('should handle degraded features', async () => {
    const degradedCapabilities = { 
      ...mockCapabilities, 
      degradedFeatures: ['data-sync', 'file-upload'] 
    };
    mockProgressiveEnhancementService.getCapabilities.mockReturnValue(degradedCapabilities);
    mockProgressiveEnhancementService.isFeatureDegraded.mockImplementation((feature) => 
      degradedCapabilities.degradedFeatures.includes(feature)
    );

    const { result, waitForNextUpdate } = renderHook(() => useProgressiveEnhancement());

    await waitForNextUpdate();

    expect(result.current.canSync).toBe(false);
    expect(result.current.canUpload).toBe(false);
  });

  it('should provide feature status helpers', async () => {
    const { result, waitForNextUpdate } = renderHook(() => useProgressiveEnhancement());

    await waitForNextUpdate();

    expect(result.current.getFeatureStatusText('data-sync')).toBe('Online');
    expect(result.current.getFeatureStatusColor('data-sync')).toBe('#10B981');
    expect(result.current.getFeatureStatusIcon('data-sync')).toBe('✅');
  });

  it('should handle unavailable features', async () => {
    mockProgressiveEnhancementService.isFeatureUnavailable.mockReturnValue(true);
    mockProgressiveEnhancementService.isFeatureEnabled.mockReturnValue(false);

    const { result, waitForNextUpdate } = renderHook(() => useProgressiveEnhancement());

    await waitForNextUpdate();

    expect(result.current.getFeatureStatusText('nonexistent-feature')).toBe('Unavailable');
    expect(result.current.getFeatureStatusColor('nonexistent-feature')).toBe('#EF4444');
    expect(result.current.getFeatureStatusIcon('nonexistent-feature')).toBe('❌');
  });

  it('should handle degraded features', async () => {
    mockProgressiveEnhancementService.isFeatureDegraded.mockReturnValue(true);

    const { result, waitForNextUpdate } = renderHook(() => useProgressiveEnhancement());

    await waitForNextUpdate();

    expect(result.current.getFeatureStatusText('data-sync')).toBe('Degraded');
    expect(result.current.getFeatureStatusColor('data-sync')).toBe('#F59E0B');
    expect(result.current.getFeatureStatusIcon('data-sync')).toBe('⚠️');
  });

  it('should provide system status helpers', async () => {
    const { result, waitForNextUpdate } = renderHook(() => useProgressiveEnhancement());

    await waitForNextUpdate();

    expect(result.current.getSystemStatusText()).toBe('Optimal');
    expect(result.current.getSystemStatusColor()).toBe('#10B981');
    expect(result.current.getSystemStatusIcon()).toBe('✅');
  });

  it('should handle offline system status', async () => {
    const offlineCapabilities = { ...mockCapabilities, isOnline: false };
    mockProgressiveEnhancementService.getCapabilities.mockReturnValue(offlineCapabilities);

    const { result, waitForNextUpdate } = renderHook(() => useProgressiveEnhancement());

    await waitForNextUpdate();

    expect(result.current.getSystemStatusText()).toBe('Offline Mode');
    expect(result.current.getSystemStatusColor()).toBe('#F59E0B');
    expect(result.current.getSystemStatusIcon()).toBe('📱');
  });

  it('should refresh capabilities', async () => {
    const { result, waitForNextUpdate } = renderHook(() => useProgressiveEnhancement());

    await waitForNextUpdate();

    await act(async () => {
      await result.current.refreshCapabilities();
    });

    expect(mockProgressiveEnhancementService.forceCapabilityCheck).toHaveBeenCalled();
  });

  it('should handle refresh errors', async () => {
    const errorMessage = 'Refresh failed';
    mockProgressiveEnhancementService.forceCapabilityCheck.mockRejectedValue(new Error(errorMessage));

    const { result, waitForNextUpdate } = renderHook(() => useProgressiveEnhancement());

    await waitForNextUpdate();

    await act(async () => {
      await result.current.refreshCapabilities();
    });

    expect(result.current.error).toBe(errorMessage);
  });

  it('should provide recommendations', async () => {
    const recommendations = ['Check your network connection', 'Free up storage space'];
    mockProgressiveEnhancementService.getSystemRecommendations.mockReturnValue(recommendations);

    const { result, waitForNextUpdate } = renderHook(() => useProgressiveEnhancement());

    await waitForNextUpdate();

    expect(result.current.getRecommendations()).toEqual(recommendations);
  });

  it('should set up and cleanup listeners', async () => {
    const { result, waitForNextUpdate } = renderHook(() => useProgressiveEnhancement());

    await waitForNextUpdate();

    expect(mockProgressiveEnhancementService.subscribe).toHaveBeenCalled();

    // Cleanup should call unsubscribe function
    const { unmount } = renderHook(() => useProgressiveEnhancement());
    unmount();
  });

  it('should update capabilities when service notifies', async () => {
    let capabilitiesListener: (capabilities: any) => void;
    mockProgressiveEnhancementService.subscribe.mockImplementation((listener) => {
      capabilitiesListener = listener;
      return () => {};
    });

    const { result, waitForNextUpdate } = renderHook(() => useProgressiveEnhancement());

    await waitForNextUpdate();

    const newCapabilities = { ...mockCapabilities, isOnline: false };
    
    act(() => {
      capabilitiesListener!(newCapabilities);
    });

    expect(result.current.capabilities.isOnline).toBe(false);
  });

  it('should handle feature status for offline mode', async () => {
    const offlineCapabilities = { ...mockCapabilities, isOnline: false };
    mockProgressiveEnhancementService.getCapabilities.mockReturnValue(offlineCapabilities);

    const { result, waitForNextUpdate } = renderHook(() => useProgressiveEnhancement());

    await waitForNextUpdate();

    expect(result.current.getFeatureStatusText('data-sync')).toBe('Offline');
    expect(result.current.getFeatureStatusColor('data-sync')).toBe('#6B7280');
    expect(result.current.getFeatureStatusIcon('data-sync')).toBe('📱');
  });

  it('should handle disabled features', async () => {
    mockProgressiveEnhancementService.isFeatureEnabled.mockReturnValue(false);

    const { result, waitForNextUpdate } = renderHook(() => useProgressiveEnhancement());

    await waitForNextUpdate();

    expect(result.current.getFeatureStatusText('disabled-feature')).toBe('Disabled');
    expect(result.current.getFeatureStatusColor('disabled-feature')).toBe('#6B7280');
    expect(result.current.getFeatureStatusIcon('disabled-feature')).toBe('⏸️');
  });
});
