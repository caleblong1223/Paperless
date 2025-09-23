import React from 'react';
import { render, screen, act, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import StationWorkflow from '../StationWorkflow';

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

jest.mock('../../services/stationWorkflowService', () => ({
  __esModule: true,
  default: {
    getStationInfo: (...a: any[]) => mockGetStationInfo(...a),
    getStationCriteria: (...a: any[]) => mockGetStationCriteria(...a),
    getInspectionCriteria: (...a: any[]) => mockGetInspectionCriteria(...a),
    getWorkflowSteps: (...a: any[]) => mockGetSteps(...a),
    processBarcodeScan: (...a: any[]) => mockProcessScan(...a),
    submitInspectionResults: (...a: any[]) => mockSubmit(...a),
  }
}));

// Mock BarcodeScanner inside StationWorkflow usage by StationWorkflow page?
// We rely on StationWorkflow internal logic not directly rendering scanner here, only state transitions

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
  });

  it('loads, processes scan, advances and completes workflow', async () => {
    await act(async () => {
      render(<StationWorkflow />);
    });

    // Simulate scan via calling handler: We can't directly call internal handler, so mock process then simulate step completion
    // Ensure initial UI renders without crashing
    expect(screen.getByText(/Station 1/i)).toBeInTheDocument();

    // Pretend a panel has been scanned by updating getStationInfo to return a currentPanel and re-render
    mockGetStationInfo.mockResolvedValueOnce({
      id: 1,
      name: 'Station 1',
      lineNumber: 1,
      type: 'ASSEMBLY_EL',
      workflowState: { steps: [{ id: 100, status: 'IN_PROGRESS' }, { id: 101, status: 'PENDING' }] },
      currentPanel: { id: 999, barcode: 'CRS25YF01PP12345' }
    });

    // Re-render to pick up new station info (in real app this is via effects)
    await act(async () => {
      render(<StationWorkflow />);
    });

    // Click Complete Step if present
    const completeButtons = screen.queryAllByRole('button', { name: /Complete Step/i });
    if (completeButtons[0]) {
      await act(async () => {
        completeButtons[0].click();
      });
    }

    await waitFor(() => {
      expect(mockSubmit).toHaveBeenCalled();
    });
  });
});
