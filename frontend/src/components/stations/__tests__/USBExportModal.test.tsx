/**
 * USB Export Modal Tests
 * Updated to align with current component behaviour and accessibility attributes
 */

import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import USBExportModal from '../USBExportModal';

jest.mock('../../../services/fileSystemAccessService', () => {
  const compatibility = {
    fileSystemAccess: false,
    download: true,
    browser: 'MockBrowser',
    browserName: 'MockBrowser',
    recommended: 'download',
    features: {
      showSaveFilePicker: false,
      showDirectoryPicker: false,
      showOpenFilePicker: false
    },
    platform: {
      id: 'other',
      label: 'This device',
      startIn: 'downloads',
      instructions: [
        'Choose your removable drive when the folder picker opens.',
        'If the drive is unavailable, save locally (Downloads) and copy the file manually.'
      ]
    }
  };

  return {
    fileSystemAccessService: {
      getBrowserCompatibility: jest.fn(() => compatibility),
      getCompatibilityMessage: jest.fn(() => 'Mock compatibility message'),
      saveFile: jest.fn(),
      saveToUSBDirectory: jest.fn()
    }
  };
});

global.fetch = jest.fn();
const mockFetch = global.fetch as jest.Mock;

const buildResponse = (data: any) =>
  Promise.resolve({
    ok: true,
    json: () => Promise.resolve(data)
  } as Response);

const defaultFormatsResponse = {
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
      all_data: {
        id: 'all_data',
        name: 'All Data',
        description: 'All available datasets'
      },
      panels: {
        id: 'panels',
        name: 'Panels Data',
        description: 'Panel information and status'
      }
    }
  }
};

const defaultDevicesResponse = {
  data: {
    devices: [
      {
        path: '/media/usb1',
        name: 'USB Drive 1',
        totalSpace: 1_000_000_000,
        freeSpace: 800_000_000,
        mountPoint: '/media/usb1',
        available: true
      }
    ],
    count: 1,
    message: '1 USB device(s) detected'
  }
};

describe('USBExportModal', () => {
  const mockOnClose = jest.fn();
  const mockOnExport = jest.fn();

  const renderModal = (props: Partial<React.ComponentProps<typeof USBExportModal>> = {}) =>
    render(
      <USBExportModal
        isOpen
        onClose={mockOnClose}
        onExport={mockOnExport}
        {...props}
      />
    );

  beforeEach(() => {
    jest.clearAllMocks();
    mockFetch.mockReset();
    mockFetch.mockImplementation((url: string) => {
      if (url === '/api/v1/usb-export/formats') {
        return buildResponse(defaultFormatsResponse);
      }
      if (url === '/api/v1/usb-export/devices') {
        return buildResponse(defaultDevicesResponse);
      }
      if (url === '/api/v1/exports/generate') {
        return buildResponse({});
      }
      return buildResponse({});
    });
  });

  it('renders when open', async () => {
    renderModal();
    expect(await screen.findByText('Export Data to USB')).toBeInTheDocument();
    expect(await screen.findByRole('radiogroup', { name: /USB devices/i })).toBeInTheDocument();
  });

  it('does not render when closed', () => {
    render(
      <USBExportModal isOpen={false} onClose={mockOnClose} onExport={mockOnExport} />
    );
    expect(screen.queryByText('Export Data to USB')).not.toBeInTheDocument();
  });

  it('fetches export formats and device list on open', async () => {
    renderModal();

    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledWith('/api/v1/usb-export/formats', expect.anything());
      expect(mockFetch).toHaveBeenCalledWith('/api/v1/usb-export/devices', expect.anything());
    });
  });

  it('preselects first device and allows changing format/type', async () => {
    renderModal();

    const deviceRadio = await screen.findByRole('radio', { name: /USB Drive 1/i });
    expect(deviceRadio).toHaveAttribute('aria-checked', 'true');

    const jsonFormat = await screen.findByRole('radio', { name: /JSON/i });
    fireEvent.click(jsonFormat);
    expect(jsonFormat).toHaveAttribute('aria-checked', 'true');

    const panelsType = await screen.findByRole('radio', { name: /Panels Data/i });
    fireEvent.click(panelsType);
    expect(panelsType).toHaveAttribute('aria-checked', 'true');
  });

  it('disables export when no USB devices are detected', async () => {
    mockFetch.mockImplementation((url: string) => {
      if (url === '/api/v1/usb-export/formats') {
        return buildResponse(defaultFormatsResponse);
      }
      if (url === '/api/v1/usb-export/devices') {
        return buildResponse({ data: { devices: [], count: 0, message: 'No devices' } });
      }
      return buildResponse({});
    });

    renderModal();

    const exportButton = await screen.findByRole('button', { name: /Export to USB/i });
    expect(exportButton).toBeDisabled();
    expect(await screen.findByText('No USB devices detected')).toBeInTheDocument();
  });

  it('invokes onExport with selected options and shows success message', async () => {
    mockOnExport.mockResolvedValueOnce(undefined);

    renderModal();

    await screen.findByRole('radio', { name: /USB Drive 1/i });
    const exportButton = await screen.findByRole('button', { name: /Export to USB/i });
    await waitFor(() => expect(exportButton).toBeEnabled());
    fireEvent.click(exportButton);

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

    expect(await screen.findByText('Data exported successfully to USB device')).toBeInTheDocument();
  });

  it('surfaces export failures to the user', async () => {
    mockOnExport.mockRejectedValueOnce(new Error('Export failed'));

    renderModal();

    await screen.findByRole('radio', { name: /USB Drive 1/i });
    const exportButton = await screen.findByRole('button', { name: /Export to USB/i });
    await waitFor(() => expect(exportButton).toBeEnabled());
    fireEvent.click(exportButton);

    expect(await screen.findByText('Export failed')).toBeInTheDocument();
  });

  it('shows compression control when format supports it', async () => {
    renderModal();

    expect(await screen.findByLabelText('Compress exported files')).toBeInTheDocument();
  });

  it('hides compression control when format does not support compression', async () => {
    mockFetch.mockImplementation((url: string) => {
      if (url === '/api/v1/usb-export/formats') {
        return buildResponse({
          data: {
            formats: {
              unsupported: {
                id: 'unsupported',
                name: 'Unsupported Format',
                description: 'Legacy export',
                extension: '.txt',
                mimeType: 'text/plain',
                supportsCompression: false
              }
            },
            types: defaultFormatsResponse.data.types
          }
        });
      }
      if (url === '/api/v1/usb-export/devices') {
        return buildResponse(defaultDevicesResponse);
      }
      return buildResponse({});
    });

    renderModal();

    expect(await screen.findByRole('radio', { name: /Unsupported Format/i })).toBeInTheDocument();
    expect(screen.queryByLabelText('Compress exported files')).not.toBeInTheDocument();
  });

  it('exposes browser compatibility guidance', async () => {
    renderModal();
    expect(await screen.findByText('Mock compatibility message')).toBeInTheDocument();
    expect(screen.getByText(/USB Selection Tips — This device/)).toBeInTheDocument();
  });

  it('provides accessible date inputs', async () => {
    renderModal();

    const fromInput = await screen.findByLabelText('From Date');
    expect(fromInput).toHaveAttribute('type', 'date');

    const toInput = screen.getByLabelText('To Date');
    expect(toInput).toHaveAttribute('type', 'date');
  });

  it('auto-closes after successful export', async () => {
    jest.useFakeTimers();
    mockOnExport.mockResolvedValueOnce(undefined);

    renderModal();

    await screen.findByRole('radio', { name: /USB Drive 1/i });
    const exportButton = await screen.findByRole('button', { name: /Export to USB/i });
    await waitFor(() => expect(exportButton).toBeEnabled());
    fireEvent.click(exportButton);

    await screen.findByText('Data exported successfully to USB device');
    jest.runAllTimers();

    expect(mockOnClose).toHaveBeenCalled();
    jest.useRealTimers();
  });
});
