/**
 * Station 4 Interface Component Tests
 * Tests for Station 4 main interface component
 */

import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import { Station4Interface } from '../stations/Station4Interface';
import { useStation4 } from '../../hooks/useStation4';

// Mock the useStation4 hook
jest.mock('../../hooks/useStation4');
jest.mock('../../services/station4Service');
jest.mock('../../services/station4OfflineService');

const mockUseStation4 = useStation4 as jest.MockedFunction<typeof useStation4>;

// Mock child components
jest.mock('../stations/WorkflowCompletionInterface', () => {
  return function MockWorkflowCompletionInterface() {
    return <div data-testid="workflow-completion-interface">Workflow Completion Interface</div>;
  };
});

const renderWithRouter = (component: React.ReactElement) => {
  return render(
    <BrowserRouter>
      {component}
    </BrowserRouter>
  );
};

describe('Station4Interface', () => {
  const mockStationId = 'station4';
  
  const mockStation4Data = {
    currentPanel: {
      barcode: 'TEST-123',
      panelType: '72',
      lineNumber: 2,
      status: 'in_progress',
      currentStep: 3,
      totalSteps: 6
    },
    workflowStatus: {
      performanceDataEntered: true,
      highPotTestCompleted: true,
      elTestCompleted: false,
      qualityInspectionCompleted: false,
      stickerPrinted: false,
      workflowCompleted: false
    },
    equipmentStatus: {
      highPotTester: 'online',
      elTestEquipment: 'online',
      stickerPrinter: 'online'
    }
  };

  const mockStation4Functions = {
    loadCurrentPanel: jest.fn(),
    savePerformanceData: jest.fn(),
    performHighPotTest: jest.fn(),
    performELTest: jest.fn(),
    saveQualityInspection: jest.fn(),
    printSticker: jest.fn(),
    completeWorkflow: jest.fn(),
    validatePerformanceData: jest.fn(),
    clearError: jest.fn(),
    syncOfflineData: jest.fn(),
    getOfflineStatus: jest.fn()
  };

  beforeEach(() => {
    jest.clearAllMocks();
    
    mockUseStation4.mockReturnValue({
      data: mockStation4Data,
      isLoadingPanel: false,
      isSavingPerformance: false,
      isRunningTest: false,
      isSavingQuality: false,
      isPrinting: false,
      isCompletingWorkflow: false,
      error: null,
      isOffline: false,
      lastSyncTime: null,
      ...mockStation4Functions
    });
  });

  test('should render Station 4 interface with panel data', () => {
    renderWithRouter(<Station4Interface stationId={mockStationId} />);

    expect(screen.getByText('Station 4 - Performance & Final Inspection')).toBeInTheDocument();
    expect(screen.getByText('Manual performance testing and comprehensive quality inspection')).toBeInTheDocument();
    expect(screen.getByText('TEST-123')).toBeInTheDocument();
    expect(screen.getByText('Step 3 of 6')).toBeInTheDocument();
  });

  test('should display loading state when loading panel', () => {
    mockUseStation4.mockReturnValue({
      ...mockStation4Data,
      isLoadingPanel: true,
      ...mockStation4Functions
    });

    renderWithRouter(<Station4Interface stationId={mockStationId} />);

    expect(screen.getByText('Loading panel data...')).toBeInTheDocument();
  });

  test('should display error state when error occurs', () => {
    const errorMessage = 'Failed to load panel data';
    
    mockUseStation4.mockReturnValue({
      ...mockStation4Data,
      error: errorMessage,
      ...mockStation4Functions
    });

    renderWithRouter(<Station4Interface stationId={mockStationId} />);

    expect(screen.getByText('Error')).toBeInTheDocument();
    expect(screen.getByText(errorMessage)).toBeInTheDocument();
    expect(screen.getByText('Clear Error')).toBeInTheDocument();
    expect(screen.getByText('Retry')).toBeInTheDocument();
  });

  test('should handle clear error action', async () => {
    const errorMessage = 'Failed to load panel data';
    
    mockUseStation4.mockReturnValue({
      ...mockStation4Data,
      error: errorMessage,
      ...mockStation4Functions
    });

    renderWithRouter(<Station4Interface stationId={mockStationId} />);

    const clearErrorButton = screen.getByText('Clear Error');
    fireEvent.click(clearErrorButton);

    expect(mockStation4Functions.clearError).toHaveBeenCalledTimes(1);
  });

  test('should handle retry action', async () => {
    const errorMessage = 'Failed to load panel data';
    
    mockUseStation4.mockReturnValue({
      ...mockStation4Data,
      error: errorMessage,
      ...mockStation4Functions
    });

    renderWithRouter(<Station4Interface stationId={mockStationId} />);

    const retryButton = screen.getByText('Retry');
    fireEvent.click(retryButton);

    expect(mockStation4Functions.loadCurrentPanel).toHaveBeenCalledWith('TEST-123');
  });

  test('should display offline status when offline', () => {
    mockUseStation4.mockReturnValue({
      ...mockStation4Data,
      isOffline: true,
      lastSyncTime: new Date().toISOString(),
      ...mockStation4Functions
    });

    renderWithRouter(<Station4Interface stationId={mockStationId} />);

    expect(screen.getByText('Offline Mode')).toBeInTheDocument();
    expect(screen.getByText(/Last Sync:/)).toBeInTheDocument();
  });

  test('should display status indicator with correct status', () => {
    renderWithRouter(<Station4Interface stationId={mockStationId} />);

    const statusIndicator = screen.getByText('Step 3 of 6');
    expect(statusIndicator).toBeInTheDocument();
  });

  test('should render workflow completion interface', () => {
    renderWithRouter(<Station4Interface stationId={mockStationId} />);

    expect(screen.getByTestId('workflow-completion-interface')).toBeInTheDocument();
  });

  test('should handle performance data entry', async () => {
    renderWithRouter(<Station4Interface stationId={mockStationId} />);

    // Simulate performance data entry
    const wattageInput = screen.getByLabelText(/wattage/i);
    fireEvent.change(wattageInput, { target: { value: '425.5' } });

    const saveButton = screen.getByText(/save performance/i);
    fireEvent.click(saveButton);

    await waitFor(() => {
      expect(mockStation4Functions.savePerformanceData).toHaveBeenCalledWith({
        wattage: 425.5,
        vmp: expect.any(Number),
        imp: expect.any(Number),
        panelId: 'TEST-123'
      });
    });
  });

  test('should handle high pot test execution', async () => {
    renderWithRouter(<Station4Interface stationId={mockStationId} />);

    const startTestButton = screen.getByText(/start high pot test/i);
    fireEvent.click(startTestButton);

    await waitFor(() => {
      expect(mockStation4Functions.performHighPotTest).toHaveBeenCalledWith({
        panelId: 'TEST-123',
        testVoltage: 1500,
        testDuration: 60
      });
    });
  });

  test('should handle EL test execution for Line 2 panels', async () => {
    renderWithRouter(<Station4Interface stationId={mockStationId} />);

    const startELTestButton = screen.getByText(/start el test/i);
    fireEvent.click(startELTestButton);

    await waitFor(() => {
      expect(mockStation4Functions.performELTest).toHaveBeenCalledWith({
        panelId: 'TEST-123',
        imagePath: expect.any(String)
      });
    });
  });

  test('should handle quality inspection completion', async () => {
    renderWithRouter(<Station4Interface stationId={mockStationId} />);

    const completeInspectionButton = screen.getByText(/complete inspection/i);
    fireEvent.click(completeInspectionButton);

    await waitFor(() => {
      expect(mockStation4Functions.saveQualityInspection).toHaveBeenCalledWith({
        panelId: 'TEST-123',
        overallResult: 'pass',
        criteria: expect.any(Array),
        totalScore: expect.any(Number)
      });
    });
  });

  test('should handle sticker printing', async () => {
    renderWithRouter(<Station4Interface stationId={mockStationId} />);

    const printStickerButton = screen.getByText(/print sticker/i);
    fireEvent.click(printStickerButton);

    await waitFor(() => {
      expect(mockStation4Functions.printSticker).toHaveBeenCalledWith({
        panelId: 'TEST-123',
        printerId: 'printer-001',
        templateId: 'standard-template'
      });
    });
  });

  test('should handle workflow completion', async () => {
    renderWithRouter(<Station4Interface stationId={mockStationId} />);

    const completeWorkflowButton = screen.getByText(/complete workflow/i);
    fireEvent.click(completeWorkflowButton);

    await waitFor(() => {
      expect(mockStation4Functions.completeWorkflow).toHaveBeenCalledWith({
        panelId: 'TEST-123',
        completionType: 'normal'
      });
    });
  });

  test('should validate performance data before saving', async () => {
    renderWithRouter(<Station4Interface stationId={mockStationId} />);

    // Enter invalid wattage
    const wattageInput = screen.getByLabelText(/wattage/i);
    fireEvent.change(wattageInput, { target: { value: '200' } }); // Below minimum

    const saveButton = screen.getByText(/save performance/i);
    fireEvent.click(saveButton);

    await waitFor(() => {
      expect(mockStation4Functions.validatePerformanceData).toHaveBeenCalledWith({
        wattage: 200,
        vmp: expect.any(Number),
        imp: expect.any(Number)
      });
    });
  });

  test('should sync offline data when coming online', async () => {
    mockUseStation4.mockReturnValue({
      ...mockStation4Data,
      isOffline: true,
      lastSyncTime: new Date().toISOString(),
      ...mockStation4Functions
    });

    renderWithRouter(<Station4Interface stationId={mockStationId} />);

    const syncButton = screen.getByText(/sync offline data/i);
    fireEvent.click(syncButton);

    await waitFor(() => {
      expect(mockStation4Functions.syncOfflineData).toHaveBeenCalledTimes(1);
    });
  });

  test('should display loading states during operations', () => {
    mockUseStation4.mockReturnValue({
      ...mockStation4Data,
      isSavingPerformance: true,
      isRunningTest: true,
      isSavingQuality: true,
      isPrinting: true,
      isCompletingWorkflow: true,
      ...mockStation4Functions
    });

    renderWithRouter(<Station4Interface stationId={mockStationId} />);

    expect(screen.getByText(/saving performance data/i)).toBeInTheDocument();
    expect(screen.getByText(/running test/i)).toBeInTheDocument();
    expect(screen.getByText(/saving inspection/i)).toBeInTheDocument();
    expect(screen.getByText(/printing sticker/i)).toBeInTheDocument();
    expect(screen.getByText(/completing workflow/i)).toBeInTheDocument();
  });

  test('should handle panel type specific configurations', () => {
    // Test with different panel type
    const panel72Data = {
      ...mockStation4Data,
      currentPanel: {
        ...mockStation4Data.currentPanel,
        panelType: '144'
      }
    };

    mockUseStation4.mockReturnValue({
      ...panel72Data,
      ...mockStation4Functions
    });

    renderWithRouter(<Station4Interface stationId={mockStationId} />);

    // Should display panel type specific information
    expect(screen.getByText('144')).toBeInTheDocument();
  });

  test('should handle line number specific logic', () => {
    // Test with Line 1 panel (should not show EL test)
    const line1Data = {
      ...mockStation4Data,
      currentPanel: {
        ...mockStation4Data.currentPanel,
        lineNumber: 1
      }
    };

    mockUseStation4.mockReturnValue({
      ...line1Data,
      ...mockStation4Functions
    });

    renderWithRouter(<Station4Interface stationId={mockStationId} />);

    // EL test should not be available for Line 1
    expect(screen.queryByText(/start el test/i)).not.toBeInTheDocument();
  });
});
