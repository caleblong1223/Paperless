import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';
import StationWorkflow from '../StationWorkflow';

jest.mock('../../hooks/useAnalytics', () => ({
  useAnalytics: () => ({ track: jest.fn() })
}));

// Mocks
jest.mock('../../contexts/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'op-1' } })
}));

jest.mock('react-router-dom', () => ({
  ...jest.requireActual('react-router-dom'),
  useParams: () => ({ stationId: '1' }),
  useNavigate: () => jest.fn(),
}));

const mockGetStationInfo = jest.fn();
const mockGetStationCriteria = jest.fn();
const mockGetInspectionCriteria = jest.fn();
const mockGetSteps = jest.fn();
const mockProcessScan = jest.fn();
const mockSubmit = jest.fn();
const mockGetQueue = jest.fn();
const mockSubscribe = jest.fn(() => jest.fn());

jest.mock('../../services/stationWorkflowService', () => ({
  __esModule: true,
  default: {
    getStationInfo: (...a: any[]) => mockGetStationInfo(...a),
    getStationCriteria: (...a: any[]) => mockGetStationCriteria(...a),
    getInspectionCriteria: (...a: any[]) => mockGetInspectionCriteria(...a),
    getWorkflowSteps: (...a: any[]) => mockGetSteps(...a),
    processBarcodeScan: (...a: any[]) => mockProcessScan(...a),
    submitInspectionResults: (...a: any[]) => mockSubmit(...a),
    clearCurrentPanel: jest.fn(),
    getStationQueue: (...a: any[]) => mockGetQueue(...a),
    subscribeToStationEvents: (...a: any[]) => mockSubscribe(...a)
  }
}));

jest.mock('../BarcodeScanIntegration', () => {
  return function MockBarcodeScanIntegration() {
    return <div data-testid="barcode-scan-integration-integration" />;
  };
});

describe('StationWorkflow integration (scan→inspect→complete)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGetStationInfo.mockResolvedValue({
      id: 1,
      name: 'Station 1',
      lineNumber: 1,
      type: 'ASSEMBLY_EL',
      workflowState: null,
      currentPanel: null
    });

    mockGetSteps.mockResolvedValue([
      { id: 100, name: 'Glass Placement', description: 'Place glass', status: 'IN_PROGRESS' },
      { id: 101, name: 'Barcode Application', description: 'Apply barcode', status: 'PENDING' }
    ]);

    mockGetInspectionCriteria.mockResolvedValue([{ id: 'crit-1', name: 'Clean surface', isRequired: true }]);

    mockProcessScan.mockResolvedValue({
      id: 999,
      barcode: 'CRS25YF01PP12345',
      panelType: 'BP',
      status: 'Ready for Inspection'
    });

    mockSubmit.mockResolvedValue({ nextStep: null });
    mockGetQueue.mockResolvedValue({ pending: [], inProgress: [], completed: 0, failed: 0 });
  });

  it('loads station data and allows submitting inspection', async () => {
    mockGetStationInfo.mockResolvedValue({
      id: 1,
      name: 'Station 1',
      lineNumber: 1,
      type: 'ASSEMBLY_EL',
      workflowState: {
        currentStep: 0,
        totalSteps: 2,
        steps: [
          { id: 100, name: 'Glass Placement', status: 'IN_PROGRESS' },
          { id: 101, name: 'Barcode Application', status: 'PENDING' }
        ],
        isCompleted: false,
        canProceed: true
      },
      currentPanel: {
        id: 'panel-123',
        barcode: 'CRS25YF01PP12345'
      }
    });

    const user = userEvent.setup();
    render(<StationWorkflow />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /submit inspection/i })).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /submit inspection/i }));

    await waitFor(() => {
      expect(mockSubmit).toHaveBeenCalled();
    });
  });
});
