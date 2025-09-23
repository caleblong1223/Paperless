/**
 * USB Export Modal Tests
 * Comprehensive unit tests for USB export modal component
 */

import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import USBExportModal from '../USBExportModal';

// Mock fetch
global.fetch = jest.fn();

describe('USB Export Modal', () => {
  const mockOnClose = jest.fn();
  const mockOnExport = jest.fn();

  const defaultProps = {
    isOpen: true,
    onClose: mockOnClose,
    onExport: mockOnExport
  };

  beforeEach(() => {
    jest.clearAllMocks();
    
    // Default successful API responses
    (fetch as jest.Mock)
      .mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({
          data: {
            formats: {
              csv: {
                id: 'csv',
                name: 'CSV (Comma Separated Values)',
                description: 'Spreadsheet-compatible format',
                extension: '.csv',
                mimeType: 'text/csv',
                supportsCompression: true
              },
              json: {
                id: 'json',
                name: 'JSON (JavaScript Object Notation)',
                description: 'Structured data format',
                extension: '.json',
                mimeType: 'application/json',
                supportsCompression: true
              }
            },
            types: {
              panels: {
                id: 'panels',
                name: 'Panels Data',
                description: 'Panel information and status'
              },
              operations: {
                id: 'operations',
                name: 'Operations Data',
                description: 'Station 3 operation records'
              }
            }
          }
        })
      })
      .mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({
          data: {
            devices: [
              {
                path: '/media/usb1',
                name: 'USB Drive 1',
                totalSpace: 1000000000,
                freeSpace: 800000000,
                mountPoint: '/media/usb1',
                available: true
              }
            ],
            count: 1,
            message: '1 USB device(s) detected'
          }
        })
      });
  });

  test('should render modal when open', () => {
    render(<USBExportModal {...defaultProps} />);

    expect(screen.getByText('Export Data to USB')).toBeInTheDocument();
    expect(screen.getByText('USB Device')).toBeInTheDocument();
    expect(screen.getByText('Export Format')).toBeInTheDocument();
    expect(screen.getByText('Data to Export')).toBeInTheDocument();
  });

  test('should not render modal when closed', () => {
    render(<USBExportModal {...defaultProps} isOpen={false} />);

    expect(screen.queryByText('Export Data to USB')).not.toBeInTheDocument();
  });

  test('should load export options on open', async () => {
    render(<USBExportModal {...defaultProps} />);

    await waitFor(() => {
      expect(fetch).toHaveBeenCalledWith('/api/v1/usb-export/formats', {
        headers: {
          'Authorization': 'Bearer null',
          'Content-Type': 'application/json'
        }
      });
    });
  });

  test('should detect USB devices on open', async () => {
    render(<USBExportModal {...defaultProps} />);

    await waitFor(() => {
      expect(fetch).toHaveBeenCalledWith('/api/v1/usb-export/devices', {
        headers: {
          'Authorization': 'Bearer null',
          'Content-Type': 'application/json'
        }
      });
    });
  });

  test('should display USB devices when detected', async () => {
    render(<USBExportModal {...defaultProps} />);

    await waitFor(() => {
      expect(screen.getByText('USB Drive 1')).toBeInTheDocument();
      expect(screen.getByText('/media/usb1')).toBeInTheDocument();
      expect(screen.getByText('800 MB free')).toBeInTheDocument();
      expect(screen.getByText('of 1000 MB')).toBeInTheDocument();
    });
  });

  test('should display no devices message when none detected', async () => {
    (fetch as jest.Mock)
      .mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({
          data: { formats: {}, types: {} }
        })
      })
      .mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({
          data: { devices: [], count: 0, message: 'No USB devices detected' }
        })
      });

    render(<USBExportModal {...defaultProps} />);

    await waitFor(() => {
      expect(screen.getByText('No USB devices detected')).toBeInTheDocument();
      expect(screen.getByText('Please connect a USB device and try again')).toBeInTheDocument();
    });
  });

  test('should display export formats', async () => {
    render(<USBExportModal {...defaultProps} />);

    await waitFor(() => {
      expect(screen.getByText('CSV (Comma Separated Values)')).toBeInTheDocument();
      expect(screen.getByText('JSON (JavaScript Object Notation)')).toBeInTheDocument();
    });
  });

  test('should display export types', async () => {
    render(<USBExportModal {...defaultProps} />);

    await waitFor(() => {
      expect(screen.getByText('Panels Data')).toBeInTheDocument();
      expect(screen.getByText('Operations Data')).toBeInTheDocument();
    });
  });

  test('should allow device selection', async () => {
    render(<USBExportModal {...defaultProps} />);

    await waitFor(() => {
      const deviceElement = screen.getByText('USB Drive 1').closest('div');
      if (deviceElement) {
        fireEvent.click(deviceElement);
        expect(deviceElement).toHaveClass('border-blue-500', 'bg-blue-50');
      }
    });
  });

  test('should allow format selection', async () => {
    render(<USBExportModal {...defaultProps} />);

    await waitFor(() => {
      const csvFormat = screen.getByText('CSV (Comma Separated Values)').closest('div');
      if (csvFormat) {
        fireEvent.click(csvFormat);
        expect(csvFormat).toHaveClass('border-blue-500', 'bg-blue-50');
      }
    });
  });

  test('should allow type selection', async () => {
    render(<USBExportModal {...defaultProps} />);

    await waitFor(() => {
      const panelsType = screen.getByText('Panels Data').closest('div');
      if (panelsType) {
        fireEvent.click(panelsType);
        expect(panelsType).toHaveClass('border-blue-500', 'bg-blue-50');
      }
    });
  });

  test('should display date range inputs for applicable types', async () => {
    render(<USBExportModal {...defaultProps} />);

    await waitFor(() => {
      expect(screen.getByText('Date Range')).toBeInTheDocument();
      expect(screen.getByLabelText('From Date')).toBeInTheDocument();
      expect(screen.getByLabelText('To Date')).toBeInTheDocument();
    });
  });

  test('should display export options checkboxes', async () => {
    render(<USBExportModal {...defaultProps} />);

    await waitFor(() => {
      expect(screen.getByText('Include metadata (timestamps, export info)')).toBeInTheDocument();
      expect(screen.getByText('Compress exported files')).toBeInTheDocument();
    });
  });

  test('should handle refresh button click', async () => {
    render(<USBExportModal {...defaultProps} />);

    await waitFor(() => {
      const refreshButton = screen.getByText('Refresh');
      fireEvent.click(refreshButton);
    });

    // Should make another device detection call
    await waitFor(() => {
      expect(fetch).toHaveBeenCalledTimes(3); // Initial load + refresh
    });
  });

  test('should handle export button click', async () => {
    mockOnExport.mockResolvedValue();

    render(<USBExportModal {...defaultProps} />);

    await waitFor(() => {
      const exportButton = screen.getByText('Export to USB');
      expect(exportButton).toBeEnabled();
      fireEvent.click(exportButton);
    });

    await waitFor(() => {
      expect(mockOnExport).toHaveBeenCalledWith({
        devicePath: '/media/usb1',
        exportType: 'all_data',
        format: 'csv',
        dateRange: expect.objectContaining({
          from: expect.any(String),
          to: expect.any(String)
        }),
        includeMetadata: true,
        compression: false
      });
    });
  });

  test('should disable export button when no device selected', async () => {
    (fetch as jest.Mock)
      .mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({
          data: { formats: {}, types: {} }
        })
      })
      .mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({
          data: { devices: [], count: 0 }
        })
      });

    render(<USBExportModal {...defaultProps} />);

    await waitFor(() => {
      const exportButton = screen.getByText('Export to USB');
      expect(exportButton).toBeDisabled();
    });
  });

  test('should show loading state during export', async () => {
    mockOnExport.mockImplementation(() => new Promise(resolve => setTimeout(resolve, 1000)));

    render(<USBExportModal {...defaultProps} />);

    await waitFor(() => {
      const exportButton = screen.getByText('Export to USB');
      fireEvent.click(exportButton);
    });

    await waitFor(() => {
      expect(screen.getByText('Exporting...')).toBeInTheDocument();
    });
  });

  test('should display success message after export', async () => {
    mockOnExport.mockResolvedValue();

    render(<USBExportModal {...defaultProps} />);

    await waitFor(() => {
      const exportButton = screen.getByText('Export to USB');
      fireEvent.click(exportButton);
    });

    await waitFor(() => {
      expect(screen.getByText('Data exported successfully to USB device')).toBeInTheDocument();
    });
  });

  test('should display error message on export failure', async () => {
    mockOnExport.mockRejectedValue(new Error('Export failed'));

    render(<USBExportModal {...defaultProps} />);

    await waitFor(() => {
      const exportButton = screen.getByText('Export to USB');
      fireEvent.click(exportButton);
    });

    await waitFor(() => {
      expect(screen.getByText('Export failed')).toBeInTheDocument();
    });
  });

  test('should handle cancel button click', () => {
    render(<USBExportModal {...defaultProps} />);

    const cancelButton = screen.getByText('Cancel');
    fireEvent.click(cancelButton);

    expect(mockOnClose).toHaveBeenCalled();
  });

  test('should handle API errors gracefully', async () => {
    (fetch as jest.Mock).mockRejectedValue(new Error('API Error'));

    render(<USBExportModal {...defaultProps} />);

    await waitFor(() => {
      expect(screen.getByText('Failed to load export options')).toBeInTheDocument();
    });
  });

  test('should handle device detection errors', async () => {
    (fetch as jest.Mock)
      .mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({
          data: { formats: {}, types: {} }
        })
      })
      .mockRejectedValue(new Error('Device detection failed'));

    render(<USBExportModal {...defaultProps} />);

    await waitFor(() => {
      expect(screen.getByText('Failed to detect USB devices')).toBeInTheDocument();
    });
  });

  test('should validate export options before export', async () => {
    (fetch as jest.Mock)
      .mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({
          data: { formats: {}, types: {} }
        })
      })
      .mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({
          data: { devices: [], count: 0 }
        })
      });

    render(<USBExportModal {...defaultProps} />);

    await waitFor(() => {
      const exportButton = screen.getByText('Export to USB');
      fireEvent.click(exportButton);
    });

    await waitFor(() => {
      expect(screen.getByText('Please select device, format, and export type')).toBeInTheDocument();
    });
  });

  test('should format file sizes correctly', async () => {
    render(<USBExportModal {...defaultProps} />);

    await waitFor(() => {
      expect(screen.getByText('800 MB free')).toBeInTheDocument();
      expect(screen.getByText('of 1000 MB')).toBeInTheDocument();
    });
  });

  test('should show compression option for supported formats', async () => {
    render(<USBExportModal {...defaultProps} />);

    await waitFor(() => {
      // CSV format supports compression
      const csvFormat = screen.getByText('CSV (Comma Separated Values)').closest('div');
      if (csvFormat) {
        fireEvent.click(csvFormat);
      }
    });

    await waitFor(() => {
      const compressionCheckbox = screen.getByText('Compress exported files');
      expect(compressionCheckbox).toBeInTheDocument();
    });
  });

  test('should hide compression option for unsupported formats', async () => {
    (fetch as jest.Mock)
      .mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({
          data: {
            formats: {
              unsupported: {
                id: 'unsupported',
                name: 'Unsupported Format',
                description: 'Format without compression',
                extension: '.unsupported',
                mimeType: 'application/unsupported',
                supportsCompression: false
              }
            },
            types: {}
          }
        })
      })
      .mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({
          data: { devices: [], count: 0 }
        })
      });

    render(<USBExportModal {...defaultProps} />);

    await waitFor(() => {
      const unsupportedFormat = screen.getByText('Unsupported Format').closest('div');
      if (unsupportedFormat) {
        fireEvent.click(unsupportedFormat);
      }
    });

    await waitFor(() => {
      expect(screen.queryByText('Compress exported files')).not.toBeInTheDocument();
    });
  });

  test('should handle multiple USB devices', async () => {
    (fetch as jest.Mock)
      .mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({
          data: { formats: {}, types: {} }
        })
      })
      .mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({
          data: {
            devices: [
              {
                path: '/media/usb1',
                name: 'USB Drive 1',
                totalSpace: 1000000000,
                freeSpace: 800000000,
                mountPoint: '/media/usb1',
                available: true
              },
              {
                path: '/media/usb2',
                name: 'USB Drive 2',
                totalSpace: 2000000000,
                freeSpace: 1500000000,
                mountPoint: '/media/usb2',
                available: true
              }
            ],
            count: 2
          }
        })
      });

    render(<USBExportModal {...defaultProps} />);

    await waitFor(() => {
      expect(screen.getByText('USB Drive 1')).toBeInTheDocument();
      expect(screen.getByText('USB Drive 2')).toBeInTheDocument();
    });
  });

  test('should auto-close modal after successful export', async () => {
    mockOnExport.mockResolvedValue();

    render(<USBExportModal {...defaultProps} />);

    await waitFor(() => {
      const exportButton = screen.getByText('Export to USB');
      fireEvent.click(exportButton);
    });

    await waitFor(() => {
      expect(screen.getByText('Data exported successfully to USB device')).toBeInTheDocument();
    });

    // Should auto-close after 2 seconds
    await waitFor(() => {
      expect(mockOnClose).toHaveBeenCalled();
    }, { timeout: 3000 });
  });
});
