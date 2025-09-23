/**
 * Enhanced BarcodeScanner Component Tests
 * Comprehensive tests for enhanced barcode scanning component including error recovery, fallback mechanisms, and scan mode switching
 */

import React from 'react';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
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
const mockHtml5Qrcode = {
  getCameras: jest.fn(),
  start: jest.fn(),
  stop: jest.fn(),
  isScanning: jest.fn(),
  clear: jest.fn(),
};

jest.mock('html5-qrcode', () => ({
  Html5Qrcode: jest.fn().mockImplementation(() => mockHtml5Qrcode),
}));

// Mock ResizeObserver
global.ResizeObserver = jest.fn().mockImplementation(() => ({
  observe: jest.fn(),
  unobserve: jest.fn(),
  disconnect: jest.fn(),
}));

describe('Enhanced BarcodeScanner', () => {
  const mockOnScanSuccess = jest.fn();
  const mockOnScanError = jest.fn();
  const mockOnManualEntry = jest.fn();
  const mockValidateBarcodeFormat = barcodeScanningService.validateBarcodeFormat as jest.Mock;
  const mockAudioFeedbackService = audioFeedbackService as jest.Mocked<typeof audioFeedbackService>;

  beforeEach(() => {
    jest.clearAllMocks();
    
    // Setup default mocks
    mockHtml5Qrcode.getCameras.mockResolvedValue([
      { id: 'camera1', label: 'Front Camera' },
      { id: 'camera2', label: 'Back Camera' },
    ]);
    
    mockValidateBarcodeFormat.mockReturnValue({
      isValid: true,
      error: null,
    });
  });

  describe('Scan Mode Switching', () => {
    it('should render camera mode by default', async () => {
      render(
        <BarcodeScanner
          onScanSuccess={mockOnScanSuccess}
          onScanError={mockOnScanError}
          onManualEntry={mockOnManualEntry}
        />
      );

      await waitFor(() => {
        expect(screen.getByText('Camera Selection')).toBeInTheDocument();
        expect(screen.getByText('Ready to Scan')).toBeInTheDocument();
        expect(screen.getByRole('button', { name: /camera/i })).toHaveClass('bg-primary-100');
        expect(screen.getByRole('button', { name: /manual/i })).toHaveClass('bg-gray-100');
      });
    });

    it('should switch to manual mode when manual button is clicked', async () => {
      const user = userEvent.setup();
      
      render(
        <BarcodeScanner
          onScanSuccess={mockOnScanSuccess}
          onScanError={mockOnScanError}
          onManualEntry={mockOnManualEntry}
        />
      );

      await waitFor(() => {
        expect(screen.getByText('Camera Selection')).toBeInTheDocument();
      });

      const manualButton = screen.getByRole('button', { name: /manual/i });
      await user.click(manualButton);

      expect(screen.getByText('Manual Entry')).toBeInTheDocument();
      expect(screen.queryByText('Camera Selection')).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: /manual/i })).toHaveClass('bg-primary-100');
      expect(screen.getByRole('button', { name: /camera/i })).toHaveClass('bg-gray-100');
    });

    it('should switch back to camera mode when camera button is clicked', async () => {
      const user = userEvent.setup();
      
      render(
        <BarcodeScanner
          onScanSuccess={mockOnScanSuccess}
          onScanError={mockOnScanError}
          onManualEntry={mockOnManualEntry}
        />
      );

      // Switch to manual mode first
      const manualButton = screen.getByRole('button', { name: /manual/i });
      await user.click(manualButton);

      // Switch back to camera mode
      const cameraButton = screen.getByRole('button', { name: /camera/i });
      await user.click(cameraButton);

      expect(screen.getByText('Camera Selection')).toBeInTheDocument();
      expect(screen.queryByText('Manual Entry')).not.toBeInTheDocument();
    });
  });

  describe('Error Recovery and Fallback', () => {
    it('should show error count when errors occur', async () => {
      const user = userEvent.setup();
      
      render(
        <BarcodeScanner
          onScanSuccess={mockOnScanSuccess}
          onScanError={mockOnScanError}
          onManualEntry={mockOnManualEntry}
        />
      );

      await waitFor(() => {
        expect(screen.getByText('Ready to Scan')).toBeInTheDocument();
      });

      // Simulate camera error
      const startButton = screen.getByRole('button', { name: /start scanning/i });
      await user.click(startButton);

      // Mock camera error
      mockHtml5Qrcode.start.mockRejectedValueOnce(new Error('Camera access denied'));

      await waitFor(() => {
        expect(screen.getByText(/camera access denied/i)).toBeInTheDocument();
      });
    });

    it('should show retry button when errors occur', async () => {
      const user = userEvent.setup();
      
      render(
        <BarcodeScanner
          onScanSuccess={mockOnScanSuccess}
          onScanError={mockOnScanError}
          onManualEntry={mockOnManualEntry}
        />
      );

      await waitFor(() => {
        expect(screen.getByText('Ready to Scan')).toBeInTheDocument();
      });

      // Simulate camera error
      const startButton = screen.getByRole('button', { name: /start scanning/i });
      await user.click(startButton);

      // Mock camera error
      mockHtml5Qrcode.start.mockRejectedValueOnce(new Error('Camera access denied'));

      await waitFor(() => {
        expect(screen.getByRole('button', { name: /retry/i })).toBeInTheDocument();
      });
    });

    it('should show reset button when errors occur', async () => {
      const user = userEvent.setup();
      
      render(
        <BarcodeScanner
          onScanSuccess={mockOnScanSuccess}
          onScanError={mockOnScanError}
          onManualEntry={mockOnManualEntry}
        />
      );

      await waitFor(() => {
        expect(screen.getByText('Ready to Scan')).toBeInTheDocument();
      });

      // Simulate camera error
      const startButton = screen.getByRole('button', { name: /start scanning/i });
      await user.click(startButton);

      // Mock camera error
      mockHtml5Qrcode.start.mockRejectedValueOnce(new Error('Camera access denied'));

      await waitFor(() => {
        expect(screen.getByRole('button', { name: /reset/i })).toBeInTheDocument();
      });
    });

    it('should automatically fallback to manual mode after max errors', async () => {
      const user = userEvent.setup();
      
      render(
        <BarcodeScanner
          onScanSuccess={mockOnScanSuccess}
          onScanError={mockOnScanError}
          onManualEntry={mockOnManualEntry}
        />
      );

      await waitFor(() => {
        expect(screen.getByText('Ready to Scan')).toBeInTheDocument();
      });

      // Simulate multiple camera errors to trigger fallback
      for (let i = 0; i < 6; i++) {
        const startButton = screen.getByRole('button', { name: /start scanning/i });
        await user.click(startButton);
        
        // Mock camera error
        mockHtml5Qrcode.start.mockRejectedValueOnce(new Error('Camera access denied'));
        
        await waitFor(() => {
          expect(screen.getByText(/camera access denied/i)).toBeInTheDocument();
        });
      }

      // Should automatically switch to manual mode
      await waitFor(() => {
        expect(screen.getByText('Manual Entry')).toBeInTheDocument();
        expect(screen.getByText(/camera scanning failed multiple times/i)).toBeInTheDocument();
      });
    });
  });

  describe('Manual Entry Mode', () => {
    it('should render manual entry form in manual mode', async () => {
      const user = userEvent.setup();
      
      render(
        <BarcodeScanner
          onScanSuccess={mockOnScanSuccess}
          onScanError={mockOnScanError}
          onManualEntry={mockOnManualEntry}
        />
      );

      // Switch to manual mode
      const manualButton = screen.getByRole('button', { name: /manual/i });
      await user.click(manualButton);

      expect(screen.getByLabelText(/panel barcode/i)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /submit barcode/i })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /try camera/i })).toBeInTheDocument();
    });

    it('should handle manual barcode submission', async () => {
      const user = userEvent.setup();
      
      render(
        <BarcodeScanner
          onScanSuccess={mockOnScanSuccess}
          onScanError={mockOnScanError}
          onManualEntry={mockOnManualEntry}
        />
      );

      // Switch to manual mode
      const manualButton = screen.getByRole('button', { name: /manual/i });
      await user.click(manualButton);

      const input = screen.getByLabelText(/panel barcode/i);
      const submitButton = screen.getByRole('button', { name: /submit barcode/i });

      await user.type(input, 'CRS01YF01PP12345');
      await user.click(submitButton);

      expect(mockOnManualEntry).toHaveBeenCalledWith('CRS01YF01PP12345');
      expect(mockAudioFeedbackService.playSuccess).toHaveBeenCalled();
    });

    it('should validate manual barcode format', async () => {
      const user = userEvent.setup();
      
      mockValidateBarcodeFormat.mockReturnValue({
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

      // Switch to manual mode
      const manualButton = screen.getByRole('button', { name: /manual/i });
      await user.click(manualButton);

      const input = screen.getByLabelText(/panel barcode/i);
      const submitButton = screen.getByRole('button', { name: /submit barcode/i });

      await user.type(input, 'INVALID_BARCODE');
      await user.click(submitButton);

      expect(screen.getByText('Invalid barcode format')).toBeInTheDocument();
      expect(mockOnManualEntry).not.toHaveBeenCalled();
      expect(mockAudioFeedbackService.playError).toHaveBeenCalled();
    });

    it('should handle Enter key submission in manual mode', async () => {
      const user = userEvent.setup();
      
      render(
        <BarcodeScanner
          onScanSuccess={mockOnScanSuccess}
          onScanError={mockOnScanError}
          onManualEntry={mockOnManualEntry}
        />
      );

      // Switch to manual mode
      const manualButton = screen.getByRole('button', { name: /manual/i });
      await user.click(manualButton);

      const input = screen.getByLabelText(/panel barcode/i);
      await user.type(input, 'CRS01YF01PP12345');
      await user.keyboard('{Enter}');

      expect(mockOnManualEntry).toHaveBeenCalledWith('CRS01YF01PP12345');
    });
  });

  describe('Camera Integration', () => {
    it('should initialize camera on mount', async () => {
      render(
        <BarcodeScanner
          onScanSuccess={mockOnScanSuccess}
          onScanError={mockOnScanError}
          onManualEntry={mockOnManualEntry}
        />
      );

      await waitFor(() => {
        expect(mockHtml5Qrcode.getCameras).toHaveBeenCalled();
        expect(screen.getByDisplayValue('Front Camera')).toBeInTheDocument();
      });
    });

    it('should start scanning when start button is clicked', async () => {
      const user = userEvent.setup();
      
      render(
        <BarcodeScanner
          onScanSuccess={mockOnScanSuccess}
          onScanError={mockOnScanError}
          onManualEntry={mockOnManualEntry}
        />
      );

      await waitFor(() => {
        expect(screen.getByText('Ready to Scan')).toBeInTheDocument();
      });

      const startButton = screen.getByRole('button', { name: /start scanning/i });
      await user.click(startButton);

      expect(mockHtml5Qrcode.start).toHaveBeenCalledWith(
        'camera1',
        expect.objectContaining({
          fps: 10,
          qrbox: { width: 250, height: 250 },
          aspectRatio: 1.0,
          disableFlip: false,
        }),
        expect.any(Function),
        expect.any(Function)
      );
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

      await waitFor(() => {
        expect(screen.getByText('Ready to Scan')).toBeInTheDocument();
      });

      const startButton = screen.getByRole('button', { name: /start scanning/i });
      await user.click(startButton);

      const stopButton = screen.getByRole('button', { name: /stop scanning/i });
      await user.click(stopButton);

      expect(mockHtml5Qrcode.stop).toHaveBeenCalled();
    });
  });

  describe('Error Handling', () => {
    it('should handle camera access denied error', async () => {
      const user = userEvent.setup();
      
      render(
        <BarcodeScanner
          onScanSuccess={mockOnScanSuccess}
          onScanError={mockOnScanError}
          onManualEntry={mockOnManualEntry}
        />
      );

      await waitFor(() => {
        expect(screen.getByText('Ready to Scan')).toBeInTheDocument();
      });

      const startButton = screen.getByRole('button', { name: /start scanning/i });
      await user.click(startButton);

      // Mock camera access denied error
      const error = new Error('Camera access denied');
      error.name = 'NotAllowedError';
      mockHtml5Qrcode.start.mockRejectedValueOnce(error);

      await waitFor(() => {
        expect(screen.getByText(/camera access denied/i)).toBeInTheDocument();
        expect(mockAudioFeedbackService.playError).toHaveBeenCalled();
      });
    });

    it('should handle no camera found error', async () => {
      const user = userEvent.setup();
      
      render(
        <BarcodeScanner
          onScanSuccess={mockOnScanSuccess}
          onScanError={mockOnScanError}
          onManualEntry={mockOnManualEntry}
        />
      );

      await waitFor(() => {
        expect(screen.getByText('Ready to Scan')).toBeInTheDocument();
      });

      const startButton = screen.getByRole('button', { name: /start scanning/i });
      await user.click(startButton);

      // Mock no camera found error
      const error = new Error('No camera found');
      error.name = 'NotFoundError';
      mockHtml5Qrcode.start.mockRejectedValueOnce(error);

      await waitFor(() => {
        expect(screen.getByText(/no camera found/i)).toBeInTheDocument();
        expect(mockAudioFeedbackService.playError).toHaveBeenCalled();
      });
    });

    it('should handle camera not supported error and switch to manual mode', async () => {
      const user = userEvent.setup();
      
      render(
        <BarcodeScanner
          onScanSuccess={mockOnScanSuccess}
          onScanError={mockOnScanError}
          onManualEntry={mockOnManualEntry}
        />
      );

      await waitFor(() => {
        expect(screen.getByText('Ready to Scan')).toBeInTheDocument();
      });

      const startButton = screen.getByRole('button', { name: /start scanning/i });
      await user.click(startButton);

      // Mock camera not supported error
      const error = new Error('Camera not supported');
      error.name = 'NotSupportedError';
      mockHtml5Qrcode.start.mockRejectedValueOnce(error);

      await waitFor(() => {
        expect(screen.getByText(/camera not supported/i)).toBeInTheDocument();
        expect(screen.getByText('Manual Entry')).toBeInTheDocument();
        expect(mockAudioFeedbackService.playError).toHaveBeenCalled();
      });
    });
  });

  describe('Barcode Validation', () => {
    it('should validate barcode format on successful scan', async () => {
      const user = userEvent.setup();
      
      render(
        <BarcodeScanner
          onScanSuccess={mockOnScanSuccess}
          onScanError={mockOnScanError}
          onManualEntry={mockOnManualEntry}
        />
      );

      await waitFor(() => {
        expect(screen.getByText('Ready to Scan')).toBeInTheDocument();
      });

      const startButton = screen.getByRole('button', { name: /start scanning/i });
      await user.click(startButton);

      // Simulate successful barcode scan
      const onScanSuccess = mockHtml5Qrcode.start.mock.calls[0][2];
      onScanSuccess('CRS01YF01PP12345');

      expect(mockValidateBarcodeFormat).toHaveBeenCalledWith('CRS01YF01PP12345');
      expect(mockOnScanSuccess).toHaveBeenCalledWith('CRS01YF01PP12345');
      expect(mockAudioFeedbackService.playSuccess).toHaveBeenCalled();
    });

    it('should handle invalid barcode format', async () => {
      const user = userEvent.setup();
      
      mockValidateBarcodeFormat.mockReturnValue({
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

      await waitFor(() => {
        expect(screen.getByText('Ready to Scan')).toBeInTheDocument();
      });

      const startButton = screen.getByRole('button', { name: /start scanning/i });
      await user.click(startButton);

      // Simulate invalid barcode scan
      const onScanSuccess = mockHtml5Qrcode.start.mock.calls[0][2];
      onScanSuccess('INVALID_BARCODE');

      expect(screen.getByText(/invalid barcode format/i)).toBeInTheDocument();
      expect(mockOnScanSuccess).not.toHaveBeenCalled();
      expect(mockAudioFeedbackService.playError).toHaveBeenCalled();
    });
  });

  describe('Reset Functionality', () => {
    it('should reset error state when reset button is clicked', async () => {
      const user = userEvent.setup();
      
      render(
        <BarcodeScanner
          onScanSuccess={mockOnScanSuccess}
          onScanError={mockOnScanError}
          onManualEntry={mockOnManualEntry}
        />
      );

      await waitFor(() => {
        expect(screen.getByText('Ready to Scan')).toBeInTheDocument();
      });

      // Trigger an error
      const startButton = screen.getByRole('button', { name: /start scanning/i });
      await user.click(startButton);

      const error = new Error('Camera access denied');
      error.name = 'NotAllowedError';
      mockHtml5Qrcode.start.mockRejectedValueOnce(error);

      await waitFor(() => {
        expect(screen.getByText(/camera access denied/i)).toBeInTheDocument();
      });

      // Click reset button
      const resetButton = screen.getByRole('button', { name: /reset/i });
      await user.click(resetButton);

      expect(screen.queryByText(/camera access denied/i)).not.toBeInTheDocument();
      expect(screen.getByText('Ready to Scan')).toBeInTheDocument();
    });
  });
});
