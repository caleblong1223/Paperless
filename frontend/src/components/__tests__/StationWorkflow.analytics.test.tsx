import React from 'react';
import { render, screen, act, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import StationWorkflow from '../StationWorkflow';

// Mock analytics
const mockTrack = jest.fn();
jest.mock('../../hooks/useAnalytics', () => ({
  useAnalytics: () => ({ track: mockTrack })
}));

// Mock services
const mockProcessScan = jest.fn();
const mockGetStationInfo = jest.fn();
const mockGetSteps = jest.fn();
const mockSubmitInspection = jest.fn();

jest.mock('../../services/stationWorkflowService', () => ({
  __esModule: true,
  default: {
    getStationInfo: (...args: any[]) => mockGetStationInfo(...args),
    getWorkflowSteps: (...args: any[]) => mockGetSteps(...args),
    processBarcodeScan: (...args: any[]) => mockProcessScan(...args),
    submitInspectionResults: (...args: any[]) => mockSubmitInspection(...args),
    getInspectionCriteria: jest.fn().mockResolvedValue([]),
    getStationCriteria: jest.fn().mockResolvedValue({ criteria: { pass: [], fail: [] } }),
    getStationQueue: jest.fn().mockResolvedValue({ pending: [], inProgress: [] }),
    clearCurrentPanel: jest.fn().mockResolvedValue({}),
    subscribeToStationEvents: () => () => {},
  },
  StationWorkflowError: class StationWorkflowError extends Error {}
}));

jest.mock('../../contexts/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'user-1' } }),
}));

// Minimal router param mocking
jest.mock('react-router-dom', () => ({
  ...jest.requireActual('react-router-dom'),
  useParams: () => ({ stationId: '1' }),
  useNavigate: () => jest.fn(),
}));

// Mock BarcodeScanIntegration to avoid pulling in scanner/services during these tests
jest.mock('../BarcodeScanIntegration', () => ({
  __esModule: true,
  default: (props: any) => require('react').createElement('div', { 'data-testid': 'mock-bsi' })
}));

describe('StationWorkflow analytics', () => {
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
  });

  it('tracks clear panel click', async () => {
    // Mock station with current panel and workflow state to show Clear Panel button
    mockGetStationInfo.mockResolvedValueOnce({
      id: 1,
      name: 'Station 1',
      lineNumber: 1,
      type: 'ASSEMBLY_EL',
      workflowState: {
        currentStep: 0,
        totalSteps: 2,
        steps: [
          { id: 1, name: 'Step 1', status: 'IN_PROGRESS' },
          { id: 2, name: 'Step 2', status: 'PENDING' }
        ],
        isCompleted: false,
        canProceed: true
      },
      currentPanel: { id: 11, barcode: 'CRS25YF01PP12345', panelType: 'BP', powerRating: '550', status: 'Ready' }
    });
    mockGetSteps.mockResolvedValueOnce([
      { id: 1, name: 'Step 1', status: 'IN_PROGRESS' },
      { id: 2, name: 'Step 2', status: 'PENDING' }
    ]);

    await act(async () => {
      render(<StationWorkflow />);
    });

    const btn = await screen.findByRole('button', { name: /Clear Panel/i });
    await act(async () => {
      btn.click();
    });

    await waitFor(() => {
      expect(mockTrack).toHaveBeenCalled();
    });

    const matchingCall = mockTrack.mock.calls.find((c) => c[0] === 'clear_panel_clicked');
    expect(matchingCall).toBeTruthy();
  });
});
