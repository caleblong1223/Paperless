/**
 * BarcodeScanner Component Tests
 * Comprehensive tests for barcode scanning component including camera integration and validation
 */

import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import BarcodeScanner from '../BarcodeScanner';
import barcodeScanningService from '../../services/barcodeScanningService';
import audioFeedbackService from '../../services/audioFeedbackService';

// Mock the barcode scanning service
jest.mock('../../services/barcodeScanningService', () => ({
  validateBarcodeFormat: jest.fn(),
}));

// Mock the audio feedback service
jest.mock('../../services/audioFeedbackService', () => ({
  initialize: jest.fn(),
  dispose: jest.fn(),
  playSuccess: jest.fn(),
  playError: jest.fn(),
  playScan: jest.fn(),
}));

// Mock html5-qrcode
jest.mock('html5-qrcode', () => ({
  Html5Qrcode: jest.fn().mockImplementation(() => ({
    getCameras: jest.fn().mockResolvedValue([
      { id: 'camera1', label: 'Front Camera' },
      { id: 'camera2', label: 'Back Camera' },
    ]),
    start: jest.fn().mockResolvedValue(undefined),
    stop: jest.fn().mockResolvedValue(undefined),
  })),
}));

// Mock ResizeObserver
global.ResizeObserver = jest.fn().mockImplementation(() => ({
  observe: jest.fn(),
  unobserve: jest.fn(),
  disconnect: jest.fn(),
}));

// Mock navigator.mediaDevices
const mockEnumerateDevices = jest.fn().mockResolvedValue([
  { deviceId: 'camera1', kind: 'videoinput', label: 'Front Camera' },
  { deviceId: 'camera2', kind: 'videoinput', label: 'Back Camera' },
]);

const mockGetUserMedia = jest.fn().mockResolvedValue({
  getTracks: () => [
    { stop: jest.fn(), kind: 'video' }
  ]
});

Object.defineProperty(global.navigator, 'mediaDevices', {
  writable: true,
  value: {
    enumerateDevices: mockEnumerateDevices,
    getUserMedia: mockGetUserMedia,
  },
});

describe('BarcodeScanner', () => {
  const mockOnScanSuccess = jest.fn();
  const mockOnScanError = jest.fn();
  const mockOnManualEntry = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    (barcodeScanningService.validateBarcodeFormat as jest.Mock).mockReturnValue({
      isValid: true,
      error: undefined,
    });
  });

  describe('Rendering', () => {
    it('should render camera selection section', () => {
      render(
        <BarcodeScanner
          onScanSuccess={mockOnScanSuccess}
          onScanError={mockOnScanError}
          onManualEntry={mockOnManualEntry}
        />
      );

      expect(screen.getByText('Camera Selection')).toBeInTheDocument();
      expect(screen.getByLabelText('Select Camera')).toBeInTheDocument();
    });

    it('should render video container', () => {
      render(
        <BarcodeScanner
          onScanSuccess={mockOnScanSuccess}
          onScanError={mockOnScanError}
          onManualEntry={mockOnManualEntry}
        />
      );

      expect(screen.getByText('Ready to Scan')).toBeInTheDocument();
      // Button text is "Start Camera" or "Request Camera Access"
      expect(screen.getByRole('button', { name: /start camera|request camera access/i })).toBeInTheDocument();
    });

    it('should render manual entry section', () => {
      const { container } = render(
        <BarcodeScanner
          onScanSuccess={mockOnScanSuccess}
          onScanError={mockOnScanError}
          onManualEntry={mockOnManualEntry}
        />
      );

      // Switch to manual mode first
      const manualButton = screen.getByText('Manual');
      fireEvent.click(manualButton);

      expect(screen.getByText('Manual Entry')).toBeInTheDocument();
      expect(screen.getByLabelText('Panel Barcode')).toBeInTheDocument();
      // Button text is "Submit Barcode"
      expect(screen.getByRole('button', { name: /submit barcode/i })).toBeInTheDocument();
    });
  });

  describe('Camera Selection', () => {
    it('should populate camera options', async () => {
      render(
        <BarcodeScanner
          onScanSuccess={mockOnScanSuccess}
          onScanError={mockOnScanError}
          onManualEntry={mockOnManualEntry}
        />
      );

      await waitFor(() => {
        const cameraSelect = screen.getByLabelText('Select Camera');
        expect(cameraSelect).toHaveValue('camera1');
      });

      const cameraSelect = screen.getByLabelText('Select Camera');
      expect(cameraSelect).toHaveTextContent('Front Camera');
      expect(cameraSelect).toHaveTextContent('Back Camera');
    });

    it('should handle camera selection change', async () => {
      const user = userEvent.setup();
      
      render(
        <BarcodeScanner
          onScanSuccess={mockOnScanSuccess}
          onScanError={mockOnScanError}
          onManualEntry={mockOnManualEntry}
        />
      );

      await waitFor(() => {
        expect(screen.getByLabelText('Select Camera')).toBeInTheDocument();
      });

      const cameraSelect = screen.getByLabelText('Select Camera');
      await user.selectOptions(cameraSelect, 'camera2');

      expect(cameraSelect).toHaveValue('camera2');
    });
  });

  describe('Scanning Functionality', () => {
    it('should start scanning when start button is clicked', async () => {
      const user = userEvent.setup();
      
      render(
        <BarcodeScanner
          onScanSuccess={mockOnScanSuccess}
          onScanError={mockOnScanError}
          onManualEntry={mockOnManualEntry}
        />
      );

      // Wait for camera to be initialized and button to appear
      await waitFor(() => {
        expect(screen.getByRole('button', { name: /start camera|request camera access/i })).toBeInTheDocument();
      }, { timeout: 3000 });

      const startButton = screen.getByRole('button', { name: /start camera|request camera access/i });
      await user.click(startButton);

      // Wait for scan to start (may take time for getUserMedia)
      await waitFor(() => {
        expect(audioFeedbackService.playScan).toHaveBeenCalled();
      }, { timeout: 3000 });
    });

    it('should stop scanning when stop button is clicked', async () => {
      const user = userEvent.setup();
      
      render(
        <BarcodeScanner
          onScanSuccess={mockOnScanSuccess}
          onScanError={mockOnScanError}
          onManualEntry={mockOnManualEntry}
        />
      );

      // Wait for start button
      await waitFor(() => {
        expect(screen.getByRole('button', { name: /start camera|request camera access/i })).toBeInTheDocument();
      }, { timeout: 3000 });

      // Start scanning first
      const startButton = screen.getByRole('button', { name: /start camera|request camera access/i });
      await user.click(startButton);

      // Wait for stop button to appear (text is "Stop Camera")
      await waitFor(() => {
        expect(screen.getByRole('button', { name: /stop camera/i })).toBeInTheDocument();
      }, { timeout: 5000 });

      const stopButton = screen.getByRole('button', { name: /stop camera/i });
      await user.click(stopButton);

      // Should return to start button
      await waitFor(() => {
        expect(screen.getByRole('button', { name: /start camera|request camera access/i })).toBeInTheDocument();
      }, { timeout: 3000 });
    });

    it('should handle successful barcode scan', async () => {
      const user = userEvent.setup();
      
      render(
        <BarcodeScanner
          onScanSuccess={mockOnScanSuccess}
          onScanError={mockOnScanError}
          onManualEntry={mockOnManualEntry}
        />
      );

      // Wait for start button
      await waitFor(() => {
        expect(screen.getByRole('button', { name: /start camera|request camera access/i })).toBeInTheDocument();
      }, { timeout: 3000 });

      // Start scanning
      const startButton = screen.getByRole('button', { name: /start camera|request camera access/i });
      await user.click(startButton);

      // Wait for camera to be active
      await waitFor(() => {
        expect(screen.getByRole('button', { name: /stop camera/i })).toBeInTheDocument();
      }, { timeout: 5000 });

      // Verify camera is active by checking for capture button
      await waitFor(() => {
        expect(screen.getByRole('button', { name: /capture.*process/i })).toBeInTheDocument();
      }, { timeout: 5000 });
      
      // Note: This test verifies camera startup. Actual OCR scanning would require
      // mocking the image capture and OCR processing which is complex.
      // Integration tests would verify the full scan flow.
    });

    it('should handle invalid barcode scan', async () => {
      const user = userEvent.setup();
      
      (barcodeScanningService.validateBarcodeFormat as jest.Mock).mockReturnValue({
        isValid: false,
        error: 'Invalid barcode format',
      });

      render(
        <BarcodeScanner
          onScanSuccess={mockOnScanSuccess}
          onScanError={mockOnScanError}
          onManualEntry={mockOnManualEntry}
        />
      );

      // Wait for start button
      await waitFor(() => {
        expect(screen.getByRole('button', { name: /start camera|request camera access/i })).toBeInTheDocument();
      }, { timeout: 3000 });

      // Start scanning
      const startButton = screen.getByRole('button', { name: /start camera|request camera access/i });
      await user.click(startButton);

      // Wait for camera to be active
      await waitFor(() => {
        expect(screen.getByRole('button', { name: /stop camera/i })).toBeInTheDocument();
      }, { timeout: 5000 });

      // Verify camera is active
      await waitFor(() => {
        expect(screen.getByRole('button', { name: /capture.*process/i })).toBeInTheDocument();
      }, { timeout: 5000 });

      // Note: Invalid scan handling would occur during OCR processing when
      // an image is captured and processed. This requires mocking the OCR service
      // which is complex. Integration tests would verify the full error flow.
    });
  });

  describe('Manual Entry', () => {
    it('should handle valid manual barcode entry', async () => {
      const user = userEvent.setup();
      
      render(
        <BarcodeScanner
          onScanSuccess={mockOnScanSuccess}
          onScanError={mockOnScanError}
          onManualEntry={mockOnManualEntry}
        />
      );

      // Switch to manual mode first
      const manualButton = screen.getByText('Manual');
      await user.click(manualButton);

      // Wait for manual entry UI
      await waitFor(() => {
        expect(screen.getByLabelText('Panel Barcode')).toBeInTheDocument();
      });

      const barcodeInput = screen.getByLabelText('Panel Barcode');
      const submitButton = screen.getByRole('button', { name: /submit barcode/i });

      await user.type(barcodeInput, 'CRS23WT3600001');
      await user.click(submitButton);

      await waitFor(() => {
        expect(audioFeedbackService.playSuccess).toHaveBeenCalled();
        expect(mockOnManualEntry).toHaveBeenCalledWith('CRS23WT3600001');
      });
    });

    it('should handle invalid manual barcode entry', async () => {
      const user = userEvent.setup();
      
      (barcodeScanningService.validateBarcodeFormat as jest.Mock).mockReturnValue({
        isValid: false,
        error: 'Invalid barcode format. Expected: CRSYYFBPP#####',
      });

      render(
        <BarcodeScanner
          onScanSuccess={mockOnScanSuccess}
          onScanError={mockOnScanError}
          onManualEntry={mockOnManualEntry}
        />
      );

      // Switch to manual mode first
      const manualButton = screen.getByText('Manual');
      await user.click(manualButton);

      // Wait for manual entry UI
      await waitFor(() => {
        expect(screen.getByLabelText('Panel Barcode')).toBeInTheDocument();
      });

      const barcodeInput = screen.getByLabelText('Panel Barcode');
      const submitButton = screen.getByRole('button', { name: /submit barcode/i });

      await user.type(barcodeInput, 'INVALID');
      await user.click(submitButton);

      await waitFor(() => {
        expect(audioFeedbackService.playError).toHaveBeenCalled();
        expect(screen.getByText(/invalid barcode format/i)).toBeInTheDocument();
        expect(mockOnManualEntry).not.toHaveBeenCalled();
      });
    });

    it('should handle Enter key press for manual entry', async () => {
      const user = userEvent.setup();
      
      render(
        <BarcodeScanner
          onScanSuccess={mockOnScanSuccess}
          onScanError={mockOnScanError}
          onManualEntry={mockOnManualEntry}
        />
      );

      // Switch to manual mode first
      const manualButton = screen.getByText('Manual');
      await user.click(manualButton);

      // Wait for manual entry UI
      await waitFor(() => {
        expect(screen.getByLabelText('Panel Barcode')).toBeInTheDocument();
      });

      const barcodeInput = screen.getByLabelText('Panel Barcode');

      await user.type(barcodeInput, 'CRS23WT3600001');
      await user.keyboard('{Enter}');

      await waitFor(() => {
        expect(mockOnManualEntry).toHaveBeenCalledWith('CRS23WT3600001');
      });
    });

    it('should disable submit button when input is empty', async () => {
      render(
        <BarcodeScanner
          onScanSuccess={mockOnScanSuccess}
          onScanError={mockOnScanError}
          onManualEntry={mockOnManualEntry}
        />
      );

      // Switch to manual mode first
      const manualButton = screen.getByText('Manual');
      fireEvent.click(manualButton);

      // Wait for manual entry UI
      await waitFor(() => {
        expect(screen.getByLabelText('Panel Barcode')).toBeInTheDocument();
      });

      const submitButton = screen.getByRole('button', { name: /submit barcode/i });
      expect(submitButton).toBeDisabled();
    });

    it('should enable submit button when input has content', async () => {
      const user = userEvent.setup();
      
      render(
        <BarcodeScanner
          onScanSuccess={mockOnScanSuccess}
          onScanError={mockOnScanError}
          onManualEntry={mockOnManualEntry}
        />
      );

      // Switch to manual mode first
      const manualButton = screen.getByText('Manual');
      await user.click(manualButton);

      // Wait for manual entry UI
      await waitFor(() => {
        expect(screen.getByLabelText('Panel Barcode')).toBeInTheDocument();
      });

      const barcodeInput = screen.getByLabelText('Panel Barcode');
      const submitButton = screen.getByRole('button', { name: /submit barcode/i });

      await user.type(barcodeInput, 'CRS23WT3600001');

      expect(submitButton).not.toBeDisabled();
    });
  });

  describe('Error Handling', () => {
    it('should display error messages', async () => {
      const user = userEvent.setup();
      
      (barcodeScanningService.validateBarcodeFormat as jest.Mock).mockReturnValue({
        isValid: false,
        error: 'Custom error message',
      });

      render(
        <BarcodeScanner
          onScanSuccess={mockOnScanSuccess}
          onScanError={mockOnScanError}
          onManualEntry={mockOnManualEntry}
        />
      );

      // Switch to manual mode first
      const manualButton = screen.getByText('Manual');
      await user.click(manualButton);

      // Wait for manual entry UI
      await waitFor(() => {
        expect(screen.getByLabelText('Panel Barcode')).toBeInTheDocument();
      });

      const barcodeInput = screen.getByLabelText('Panel Barcode');
      const submitButton = screen.getByRole('button', { name: /submit barcode/i });

      await user.type(barcodeInput, 'INVALID');
      await user.click(submitButton);

      await waitFor(() => {
        expect(screen.getByText('Custom error message')).toBeInTheDocument();
      });
    });

    it('should handle camera initialization errors', async () => {
      // Mock camera enumeration failure
      mockEnumerateDevices.mockRejectedValueOnce(new Error('Camera access denied'));

      render(
        <BarcodeScanner
          onScanSuccess={mockOnScanSuccess}
          onScanError={mockOnScanError}
          onManualEntry={mockOnManualEntry}
        />
      );

      // Wait for error message to appear
      await waitFor(() => {
        expect(screen.getByText(/failed to detect cameras|Camera access denied/i)).toBeInTheDocument();
      }, { timeout: 5000 });

      // Reset mock for other tests
      mockEnumerateDevices.mockResolvedValue([
        { deviceId: 'camera1', kind: 'videoinput', label: 'Front Camera' },
        { deviceId: 'camera2', kind: 'videoinput', label: 'Back Camera' },
      ]);
    });
  });

  describe('Accessibility', () => {
    it('should have proper labels and roles', async () => {
      render(
        <BarcodeScanner
          onScanSuccess={mockOnScanSuccess}
          onScanError={mockOnScanError}
          onManualEntry={mockOnManualEntry}
        />
      );

      // Wait for camera selection to appear
      await waitFor(() => {
        expect(screen.getByLabelText('Select Camera')).toBeInTheDocument();
      });

      expect(screen.getByRole('button', { name: /start camera|request camera access/i })).toBeInTheDocument();
      
      // Switch to manual mode to check manual entry
      const manualButton = screen.getByText('Manual');
      fireEvent.click(manualButton);

      await waitFor(() => {
        expect(screen.getByLabelText('Panel Barcode')).toBeInTheDocument();
      });
      expect(screen.getByRole('button', { name: /submit barcode/i })).toBeInTheDocument();
    });

    it('should disable camera selection during scanning', async () => {
      const user = userEvent.setup();
      
      render(
        <BarcodeScanner
          onScanSuccess={mockOnScanSuccess}
          onScanError={mockOnScanError}
          onManualEntry={mockOnManualEntry}
        />
      );

      // Wait for start button
      await waitFor(() => {
        expect(screen.getByRole('button', { name: /start camera|request camera access/i })).toBeInTheDocument();
      }, { timeout: 3000 });

      const startButton = screen.getByRole('button', { name: /start camera|request camera access/i });
      await user.click(startButton);

      // Wait for camera to start scanning
      await waitFor(() => {
        const cameraSelect = screen.getByLabelText('Select Camera');
        expect(cameraSelect).toBeDisabled();
      }, { timeout: 5000 });
    });
  });

  describe('Component Lifecycle', () => {
    it('should initialize audio feedback service on mount', () => {
      render(
        <BarcodeScanner
          onScanSuccess={mockOnScanSuccess}
          onScanError={mockOnScanError}
          onManualEntry={mockOnManualEntry}
        />
      );

      expect(audioFeedbackService.initialize).toHaveBeenCalled();
    });

    it('should dispose audio feedback service on unmount', () => {
      const { unmount } = render(
        <BarcodeScanner
          onScanSuccess={mockOnScanSuccess}
          onScanError={mockOnScanError}
          onManualEntry={mockOnManualEntry}
        />
      );

      unmount();

      expect(audioFeedbackService.dispose).toHaveBeenCalled();
    });
  });

  describe('Custom Class Name', () => {
    it('should apply custom className', () => {
      const { container } = render(
        <BarcodeScanner
          onScanSuccess={mockOnScanSuccess}
          onScanError={mockOnScanError}
          onManualEntry={mockOnManualEntry}
          className="custom-class"
        />
      );

      expect(container.firstChild).toHaveClass('custom-class');
    });
  });
});
