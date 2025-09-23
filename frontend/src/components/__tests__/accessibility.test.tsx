import React from 'react';
import { render } from '@testing-library/react';
import '@testing-library/jest-dom';
import { axe, toHaveNoViolations } from 'jest-axe';
import StationWorkflow from '../StationWorkflow';

expect.extend(toHaveNoViolations);

jest.mock('../../contexts/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'op-1' } })
}));

jest.mock('react-router-dom', () => ({
  ...jest.requireActual('react-router-dom'),
  useParams: () => ({ stationId: '1' }),
  useNavigate: () => jest.fn(),
}));

// Mock analytics to avoid importing analyticsService
jest.mock('../../hooks/useAnalytics', () => ({
  useAnalytics: () => ({ track: jest.fn() })
}));

// Mock stationWorkflowService to avoid EventSource and backend deps
jest.mock('../../services/stationWorkflowService', () => ({
  __esModule: true,
  default: {
    getStationInfo: async () => ({
      id: 1,
      name: 'Station 1',
      lineNumber: 1,
      type: 'ASSEMBLY_EL',
      workflowState: null,
      currentPanel: null
    }),
    getWorkflowSteps: async () => [],
    getStationQueue: async () => ({ pending: [], inProgress: [] }),
    getStationCriteria: async () => ({ criteria: { pass: [], fail: [] } }),
    getInspectionCriteria: async () => [],
    subscribeToStationEvents: () => () => {}
  }
}));

// Mock BarcodeScanIntegration to avoid importing scanner/services for this a11y smoke test
jest.mock('../BarcodeScanIntegration', () => ({
  __esModule: true,
  default: (props: any) => require('react').createElement('div', { 'data-testid': 'mock-bsi' })
}));

describe('Accessibility checks', () => {
  it('StationWorkflow has no obvious a11y violations', async () => {
    const { container } = render(<StationWorkflow />);
    const results = await axe(container);
    expect(results).toHaveNoViolations();
  });
});
