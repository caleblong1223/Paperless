/**
 * StationWorkflow Component Tests
 * Comprehensive tests for station workflow integration with barcode scanning
 */

import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import StationWorkflow from '../StationWorkflow';
import stationWorkflowService, { StationWorkflowError } from '../../services/stationWorkflowService';

jest.mock('../../hooks/useAnalytics', () => ({
  useAnalytics: () => ({ track: jest.fn() })
}));

// Mock the station workflow service
jest.mock('../../services/stationWorkflowService', () => {
  class MockStationWorkflowError extends Error {
    public code: string;
    public details?: any;

    constructor(message: string, code: string, details?: any) {
      super(message);
      this.name = 'StationWorkflowError';
      this.code = code;
      this.details = details;
    }
  }

  return {
    getStationInfo: jest.fn(),
    processBarcodeScan: jest.fn(),
    submitInspectionResults: jest.fn(),
    completeWorkflowStep: jest.fn(),
    getWorkflowSteps: jest.fn(),
    getInspectionCriteria: jest.fn(),
    clearCurrentPanel: jest.fn(),
    subscribeToStationEvents: jest.fn(() => jest.fn()), // Mock unsubscribe function
    getStationCriteria: jest.fn(),
    getStationQueue: jest.fn(),
    StationWorkflowError: MockStationWorkflowError,
  };
});

// Mock BarcodeScanIntegration component
jest.mock('../BarcodeScanIntegration', () => {
  return function MockBarcodeScanIntegration({ onPanelResolved, onError }: any) {
    return (
      <div data-testid="barcode-scan-integration">
        <button onClick={() => onPanelResolved({ barcode: 'CRS01YF01PP12345' })}>
          Simulate Scan Success
        </button>
        <button onClick={() => onError?.('Scan error')}>
          Simulate Scan Error
        </button>
        <button onClick={() => onPanelResolved({ barcode: 'CRS01YF01PP12346' })}>
          Simulate Manual Entry
        </button>
      </div>
    );
  };
});

// Mock the auth context
jest.mock('../../contexts/AuthContext', () => ({
  useAuth: () => ({
    user: {
      id: '1',
      username: 'testuser',
      role: 'STATION_INSPECTOR',
      station_assignments: [1, 2],
    },
  }),
}));

// Mock LoadingSpinner
jest.mock('../ui/LoadingSpinner', () => {
  return function MockLoadingSpinner({ size }: any) {
    return <div data-testid={`loading-spinner-${size}`}>Loading...</div>;
  };
});

const renderWithRouter = (
  component: React.ReactElement,
  options: { route?: string; path?: string } = {}
) => {
  const { route = '/', path = '*' } = options;
  return render(
    <MemoryRouter initialEntries={[route]}>
      <Routes>
        <Route path={path} element={component} />
      </Routes>
    </MemoryRouter>
  );
};

describe('StationWorkflow', () => {
  const mockGetStationInfo = stationWorkflowService.getStationInfo as jest.Mock;
  const mockProcessBarcodeScan = stationWorkflowService.processBarcodeScan as jest.Mock;
  const mockSubmitInspectionResults = stationWorkflowService.submitInspectionResults as jest.Mock;
  const mockCompleteWorkflowStep = stationWorkflowService.completeWorkflowStep as jest.Mock;
  const mockGetWorkflowSteps = stationWorkflowService.getWorkflowSteps as jest.Mock;
  const mockGetInspectionCriteria = stationWorkflowService.getInspectionCriteria as jest.Mock;
  const mockClearCurrentPanel = stationWorkflowService.clearCurrentPanel as jest.Mock;
  const mockGetStationQueue = stationWorkflowService.getStationQueue as jest.Mock;

  const mockStationInfo = {
    id: 1,
    name: 'Assembly Station 1',
    type: 'INSPECTION' as const,
    lineNumber: 1,
    isActive: true,
    currentPanel: null as any,
    workflowState: null as any,
  };

  const mockPanelInfo = {
    id: 'panel-1',
    barcode: 'CRS01YF01PP12345',
    panelType: 'BP',
    powerRating: '550',
    status: 'SCANNED',
    manufacturingOrder: 'MO-2025-12345',
    lineNumber: 1,
    stationNumber: 1,
    scannedAt: '2025-01-27T00:00:00.000Z',
  };

  const mockWorkflowSteps = [
    {
      id: 1,
      name: 'Visual Inspection',
      description: 'Check for visible defects',
      status: 'PENDING' as const,
      isRequired: true,
      criteria: [] as any[],
    },
    {
      id: 2,
      name: 'Electrical Test',
      description: 'Test electrical connections',
      status: 'PENDING' as const,
      isRequired: true,
      criteria: [] as any[],
    },
  ];

  const mockInspectionCriteria = [
    {
      id: 'criteria-1',
      name: 'No visible cracks',
      type: 'VISUAL' as const,
      description: 'Check for any visible cracks in the panel',
      isRequired: true,
      passCondition: 'No cracks visible',
      result: undefined as any,
      notes: undefined as any,
      value: undefined as any,
      completedAt: undefined as any,
    },
    {
      id: 'criteria-2',
      name: 'Voltage reading',
      type: 'MEASUREMENT',
      description: 'Measure panel voltage',
      isRequired: true,
      passCondition: 'Voltage > 20V',
      result: undefined as any,
      notes: undefined as any,
      value: undefined as any,
      completedAt: undefined as any,
    },
  ];

  beforeEach(() => {
    jest.clearAllMocks();
    mockGetStationInfo.mockResolvedValue(mockStationInfo);
    mockGetWorkflowSteps.mockResolvedValue(mockWorkflowSteps);
    mockGetInspectionCriteria.mockResolvedValue(mockInspectionCriteria);
    mockGetStationQueue.mockResolvedValue({
      pending: [],
      inProgress: [],
      completed: 0,
      failed: 0
    });
  });

  describe('Rendering', () => {
    it('should render loading state initially', () => {
      renderWithRouter(<StationWorkflow stationId={1} />);

      expect(screen.getByTestId('loading-spinner-lg')).toBeInTheDocument();
    });

    it('should render station information after loading', async () => {
      renderWithRouter(<StationWorkflow stationId={1} />);

      await waitFor(() => {
        expect(screen.getByText('Station 1 - Assembly Station 1')).toBeInTheDocument();
        expect(screen.getByText('Line 1 • INSPECTION')).toBeInTheDocument();
        expect(screen.getByText('Active')).toBeInTheDocument();
      });
    });

    it('should render barcode scanner when idle', async () => {
      renderWithRouter(<StationWorkflow stationId={1} />);

      await waitFor(() => {
        expect(screen.getByText('Scan Panel Barcode')).toBeInTheDocument();
        expect(screen.getByTestId('barcode-scan-integration')).toBeInTheDocument();
      });
    });
  });

  describe('Station Information Loading', () => {
    it('should handle station not found', async () => {
      mockGetStationInfo.mockResolvedValue(null);

      renderWithRouter(<StationWorkflow stationId={999} />);

      await waitFor(() => {
        expect(screen.getByText('Failed to load station information')).toBeInTheDocument();
        expect(screen.getByText('Retry')).toBeInTheDocument();
      });
    });

    it('should handle station info loading errors', async () => {
      mockGetStationInfo.mockRejectedValue(
        new StationWorkflowError('Failed to load station', 'STATION_INFO_ERROR')
      );

      renderWithRouter(<StationWorkflow stationId={1} />);

      await waitFor(() => {
        expect(screen.getByText('Failed to load station')).toBeInTheDocument();
      });
    });

    it('should show current panel if exists', async () => {
      const stationWithPanel = {
        ...mockStationInfo,
        currentPanel: mockPanelInfo,
        workflowState: {
          currentStep: 0,
          totalSteps: 2,
          steps: mockWorkflowSteps,
          isCompleted: false,
          canProceed: true,
          nextAction: 'Begin inspection workflow',
        },
      };

      mockGetStationInfo.mockResolvedValue(stationWithPanel);

      renderWithRouter(<StationWorkflow stationId={1} />);

      await waitFor(() => {
        expect(screen.getByText('Current Panel')).toBeInTheDocument();
        expect(screen.getByText('CRS01YF01PP12345')).toBeInTheDocument();
        expect(screen.getByText('BP - 550')).toBeInTheDocument();
        expect(screen.getByText('MO-2025-12345')).toBeInTheDocument();
      });
    });
  });

  describe('Barcode Scanning', () => {
    it('should handle successful barcode scan', async () => {
      mockProcessBarcodeScan.mockResolvedValue(mockPanelInfo);

      renderWithRouter(<StationWorkflow stationId={1} />);

      await waitFor(() => {
        expect(screen.getByTestId('barcode-scan-integration')).toBeInTheDocument();
      });

      const scanButton = screen.getByText('Simulate Scan Success');
      fireEvent.click(scanButton);

      await waitFor(() => {
        expect(screen.getByText('Current Panel')).toBeInTheDocument();
        expect(screen.getByText('CRS01YF01PP12345')).toBeInTheDocument();
      });

      expect(mockProcessBarcodeScan).toHaveBeenCalledWith(1, 'CRS01YF01PP12345');
      expect(mockGetWorkflowSteps).toHaveBeenCalledWith('INSPECTION');
    });

    it('should handle barcode scan errors', async () => {
      mockProcessBarcodeScan.mockRejectedValue(
        new StationWorkflowError('Invalid barcode', 'SCAN_PROCESSING_ERROR')
      );

      renderWithRouter(<StationWorkflow stationId={1} />);

      await waitFor(() => {
        expect(screen.getByTestId('barcode-scan-integration')).toBeInTheDocument();
      });

      const scanButton = screen.getByText('Simulate Scan Success');
      fireEvent.click(scanButton);

      await waitFor(() => {
        expect(screen.getByText('Invalid barcode')).toBeInTheDocument();
      });
    });

    it('should handle manual barcode entry', async () => {
      mockProcessBarcodeScan.mockResolvedValue(mockPanelInfo);

      renderWithRouter(<StationWorkflow stationId={1} />);

      await waitFor(() => {
        expect(screen.getByTestId('barcode-scan-integration')).toBeInTheDocument();
      });

      const manualButton = screen.getByText('Simulate Manual Entry');
      fireEvent.click(manualButton);

      await waitFor(() => {
        expect(screen.getByText('Current Panel')).toBeInTheDocument();
      });

      expect(mockProcessBarcodeScan).toHaveBeenCalledWith(1, 'CRS01YF01PP12346');
    });
  });

  describe('Workflow Progress', () => {
    it('should display queue status when workflow is active', async () => {
      const stationWithWorkflow = {
        ...mockStationInfo,
        currentPanel: mockPanelInfo,
        workflowState: {
          currentStep: 1,
          totalSteps: 2,
          steps: mockWorkflowSteps,
          isCompleted: false,
          canProceed: true,
          nextAction: 'Complete current step',
        },
      };

      mockGetStationInfo.mockResolvedValue(stationWithWorkflow);
      mockGetStationQueue.mockResolvedValue({
        pending: ['P1'],
        inProgress: ['P2'],
        completed: 5,
        failed: 1,
        _timestamp: Date.now()
      });

      renderWithRouter(<StationWorkflow stationId={1} />);

      await waitFor(() => {
        expect(screen.getByText('Queue Status')).toBeInTheDocument();
        expect(screen.getByText('Pending')).toBeInTheDocument();
        expect(screen.getByText('In Progress')).toBeInTheDocument();
      });
    });

    it('should show workflow action controls when inspecting', async () => {
      const stationWithWorkflow = {
        ...mockStationInfo,
        currentPanel: mockPanelInfo,
        workflowState: {
          currentStep: 0,
          totalSteps: 2,
          steps: mockWorkflowSteps,
          isCompleted: false,
          canProceed: true,
          nextAction: 'Begin inspection workflow',
        },
      };

      mockGetStationInfo.mockResolvedValue(stationWithWorkflow);

      renderWithRouter(<StationWorkflow stationId={1} />);

      await waitFor(() => {
        expect(screen.getByRole('button', { name: /submit inspection/i })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: /clear panel/i })).toBeInTheDocument();
      });
    });
  });

  describe('Workflow Actions', () => {
    it('should complete current workflow step', async () => {
      const user = userEvent.setup();
      const stationWithWorkflow = {
        ...mockStationInfo,
        currentPanel: mockPanelInfo,
        workflowState: {
          currentStep: 0,
          totalSteps: 2,
          steps: [
            { ...mockWorkflowSteps[0], status: 'IN_PROGRESS' },
            { ...mockWorkflowSteps[1], status: 'PENDING' },
          ],
          isCompleted: false,
          canProceed: true,
          nextAction: 'Begin inspection workflow',
        },
      };

      const updatedWorkflowState = {
        nextStep: mockWorkflowSteps[1],
        isCompleted: false,
        canProceed: true,
        nextAction: 'Complete next step',
      };

      mockGetStationInfo.mockResolvedValue(stationWithWorkflow);
      mockSubmitInspectionResults.mockResolvedValue(updatedWorkflowState);

      renderWithRouter(<StationWorkflow stationId={1} />);

      await waitFor(() => {
        expect(screen.getByRole('button', { name: /submit inspection/i })).toBeInTheDocument();
      });

      const completeButton = screen.getByRole('button', { name: /submit inspection/i });
      await user.click(completeButton);

      expect(mockSubmitInspectionResults).toHaveBeenCalledWith(
        1,
        'panel-1',
        expect.any(Array),
        'PASS',
        undefined
      );
    });

    it('should clear current panel', async () => {
      const user = userEvent.setup();
      const stationWithPanel = {
        ...mockStationInfo,
        currentPanel: mockPanelInfo,
        workflowState: {
          currentStep: 0,
          totalSteps: 2,
          steps: [
            { ...mockWorkflowSteps[0], status: 'IN_PROGRESS' },
            { ...mockWorkflowSteps[1], status: 'PENDING' },
          ],
          isCompleted: false,
          canProceed: true,
          nextAction: 'Begin inspection workflow',
        },
      };

      mockGetStationInfo.mockResolvedValue(stationWithPanel);

      renderWithRouter(<StationWorkflow stationId={1} />);

      await waitFor(() => {
        expect(screen.getByRole('button', { name: /clear panel/i })).toBeInTheDocument();
      });

      const clearButton = screen.getByRole('button', { name: /clear panel/i });
      await user.click(clearButton);

      expect(mockClearCurrentPanel).toHaveBeenCalledWith(1);
    });

    it('should show workflow completed state', async () => {
      const user = userEvent.setup();
      const stationWithWorkflow = {
        ...mockStationInfo,
        currentPanel: mockPanelInfo,
        workflowState: {
          currentStep: 0,
          totalSteps: 2,
          steps: [
            { ...mockWorkflowSteps[0], status: 'IN_PROGRESS' },
            { ...mockWorkflowSteps[1], status: 'PENDING' },
          ],
          isCompleted: false,
          canProceed: true,
          nextAction: 'Begin inspection workflow',
        },
      };

      mockGetStationInfo.mockResolvedValue(stationWithWorkflow);
      mockSubmitInspectionResults.mockResolvedValue({});

      renderWithRouter(<StationWorkflow stationId={1} />);

      await waitFor(() => {
        expect(screen.getByRole('button', { name: /submit inspection/i })).toBeInTheDocument();
      });

      await user.click(screen.getByRole('button', { name: /submit inspection/i }));

      await waitFor(() => {
        expect(screen.getByText('Workflow Completed')).toBeInTheDocument();
        expect(screen.getByText('Panel has been successfully processed through all workflow steps.')).toBeInTheDocument();
        expect(screen.getByRole('button', { name: /process next panel/i })).toBeInTheDocument();
      });
    });
  });

  describe('Error Handling', () => {
    it('should handle workflow step completion errors', async () => {
      const user = userEvent.setup();
      const stationWithWorkflow = {
        ...mockStationInfo,
        currentPanel: mockPanelInfo,
        workflowState: {
          currentStep: 0,
          totalSteps: 2,
          steps: mockWorkflowSteps,
          isCompleted: false,
          canProceed: true,
          nextAction: 'Begin inspection workflow',
        },
      };

      mockGetStationInfo.mockResolvedValue(stationWithWorkflow);
      mockSubmitInspectionResults.mockRejectedValue(
        new StationWorkflowError('Failed to complete workflow step', 'WORKFLOW_STEP_ERROR')
      );

      renderWithRouter(<StationWorkflow stationId={1} />);

      await waitFor(() => {
        expect(screen.getByRole('button', { name: /submit inspection/i })).toBeInTheDocument();
      });

      const completeButton = screen.getByRole('button', { name: /submit inspection/i });
      await user.click(completeButton);

      await waitFor(() => {
        expect(screen.getByText('Failed to complete workflow step')).toBeInTheDocument();
      });
    });

    it('should handle clear panel errors', async () => {
      const user = userEvent.setup();
      const stationWithPanel = {
        ...mockStationInfo,
        currentPanel: mockPanelInfo,
        workflowState: {
          currentStep: 0,
          totalSteps: 2,
          steps: mockWorkflowSteps,
          isCompleted: false,
          canProceed: true,
          nextAction: 'Begin inspection workflow',
        },
      };

      mockGetStationInfo.mockResolvedValue(stationWithPanel);
      mockClearCurrentPanel.mockRejectedValue(
        new StationWorkflowError('Failed to clear panel', 'CLEAR_PANEL_ERROR')
      );

      renderWithRouter(<StationWorkflow stationId={1} />);

      await waitFor(() => {
        expect(screen.getByRole('button', { name: /clear panel/i })).toBeInTheDocument();
      });

      const clearButton = screen.getByRole('button', { name: /clear panel/i });
      await user.click(clearButton);

      await waitFor(() => {
        expect(screen.getByText('Failed to clear panel')).toBeInTheDocument();
      });
    });
  });

  describe('Props and Configuration', () => {
    it('should use stationId from props', async () => {
      renderWithRouter(<StationWorkflow stationId={5} />);

      await waitFor(() => {
        expect(mockGetStationInfo).toHaveBeenCalledWith(5);
      });
    });

    it('should use stationId from URL params when no prop provided', async () => {
      renderWithRouter(<StationWorkflow />, {
        route: '/stations/3',
        path: '/stations/:stationId'
      });

      await waitFor(() => {
        expect(mockGetStationInfo).toHaveBeenCalledWith(3);
      });
    });

    it('should apply custom className', async () => {
      const { container } = renderWithRouter(
        <StationWorkflow stationId={1} className="custom-class" />
      );

      await waitFor(() => {
        expect(container.firstChild).toHaveClass('custom-class');
      });
    });
  });

  describe('Loading States', () => {
    it('should show processing state during workflow step completion', async () => {
      const user = userEvent.setup();
      const stationWithWorkflow = {
        ...mockStationInfo,
        currentPanel: mockPanelInfo,
        workflowState: {
          currentStep: 0,
          totalSteps: 2,
          steps: mockWorkflowSteps,
          isCompleted: false,
          canProceed: true,
          nextAction: 'Begin inspection workflow',
        },
      };

      mockGetStationInfo.mockResolvedValue(stationWithWorkflow);
      mockSubmitInspectionResults.mockImplementation(() =>
        new Promise(resolve => setTimeout(() => resolve({
          currentStep: 1,
          totalSteps: 2,
          steps: mockWorkflowSteps,
          isCompleted: false,
          canProceed: true,
          nextAction: 'Complete next step',
        }), 100))
      );

      renderWithRouter(<StationWorkflow stationId={1} />);

      await waitFor(() => {
        expect(screen.getByRole('button', { name: /submit inspection/i })).toBeInTheDocument();
      });

      const completeButton = screen.getByRole('button', { name: /submit inspection/i });
      await user.click(completeButton);

      // Should show processing state
      expect(completeButton).toBeDisabled();
    });
  });
});
