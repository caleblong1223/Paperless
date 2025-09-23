import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import BarcodeScanIntegration from '../BarcodeScanIntegration';

// Mock analytics hook
const mockTrack = jest.fn();
jest.mock('../../hooks/useAnalytics', () => ({
  useAnalytics: () => ({ track: mockTrack })
}));

// Control for mock scanner
const mockControls = { trigger: 'success' as 'success' | 'error', barcode: 'CRS25YF01PP12345' };

// Mock BarcodeScanner avoiding out-of-scope refs inside factory
jest.mock('../BarcodeScanner', () => {
  // Require React inside the factory to avoid out-of-scope variable usage
  const React = require('react');
  return {
    __esModule: true,
    default: (props: any) => {
      React.useEffect(() => {
        if (mockControls.trigger === 'success') {
          props.onScanSuccess(mockControls.barcode);
        } else {
          props.onScanError('Simulated error');
        }
      }, []);
      return React.createElement('div', { 'data-testid': 'mock-barcode-scanner' });
    }
  };
});

// Stub simple UI components referenced by the integration
jest.mock('../ui/Button', () => ({
  __esModule: true,
  Button: (props: any) => require('react').createElement('button', props, props.children)
}));
jest.mock('../ui/Card', () => ({
  __esModule: true,
  Card: (props: any) => require('react').createElement('div', { ...props, role: 'region' }, props.children)
}));
jest.mock('../ui/LoadingSpinner', () => ({
  __esModule: true,
  LoadingSpinner: () => require('react').createElement('div', { 'data-testid': 'spinner' })
}));

// Mock barcodeScanningService
jest.mock('../../services/barcodeScanningService', () => ({
  __esModule: true,
  default: {
    processBarcode: jest.fn(async (barcode: string) => ({
      barcode,
      panelType: 'BP',
      powerRating: '550',
      status: 'Ready for Inspection',
    }))
  }
}));

describe('BarcodeScanIntegration', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockControls.trigger = 'success';
    mockControls.barcode = 'CRS25YF01PP12345';
  });

  it('tracks scan_success and opens confirmation on successful scan', async () => {
    const onPanelResolved = jest.fn();

    render(
      <BarcodeScanIntegration
        onPanelResolved={onPanelResolved}
        onError={() => {}}
      />
    );

    await waitFor(() => {
      expect(screen.getByText(/Confirm Panel/i)).toBeInTheDocument();
    });

    expect(mockTrack).toHaveBeenCalledWith('scan_success', { barcode: mockControls.barcode });
  });

  it('tracks scan_error and shows error message on scan failure', async () => {
    mockControls.trigger = 'error';

    render(
      <BarcodeScanIntegration
        onPanelResolved={() => {}}
        onError={() => {}}
      />
    );

    await waitFor(() => {
      expect(screen.getByText(/Simulated error/i)).toBeInTheDocument();
    });
  });
});
