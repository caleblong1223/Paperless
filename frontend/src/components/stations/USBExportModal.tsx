/**
 * USB Export Modal Component
 * Modal for exporting Station 3 data to USB devices
 */

import React, { useState, useEffect } from 'react';
import {
  ArrowDownTrayIcon,
  DevicePhoneMobileIcon,
  DocumentTextIcon,
  TableCellsIcon,
  CodeBracketIcon,
  ChartBarIcon,
  ClockIcon,
  CheckCircleIcon,
  ExclamationTriangleIcon,
  InformationCircleIcon,
  FolderOpenIcon,
  DatabaseIcon
} from '@heroicons/react/24/outline';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { Select } from '../ui/Select';
import { Checkbox } from '../ui/Checkbox';
import { LoadingSpinner } from '../ui/LoadingSpinner';
import { fileSystemAccessService } from '../../services/fileSystemAccessService';

const sanitizeTestId = (value: string) => value.replace(/[^a-z0-9]+/gi, '-');

interface USBDevice {
  path: string;
  name: string;
  totalSpace: number;
  freeSpace: number;
  mountPoint: string;
  available: boolean;
}

interface ExportFormat {
  id: string;
  name: string;
  description: string;
  extension: string;
  supportsCompression: boolean;
}

interface ExportType {
  id: string;
  name: string;
  description: string;
}

interface USBExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onExport: (exportOptions: any) => Promise<void>;
}

export default function USBExportModal({
  isOpen,
  onClose,
  onExport
}: USBExportModalProps) {
  const [devices, setDevices] = useState<USBDevice[]>([]);
  const [formats, setFormats] = useState<ExportFormat[]>([]);
  const [types, setTypes] = useState<ExportType[]>([]);
  const [selectedDevice, setSelectedDevice] = useState<string>('');
  const [selectedFormat, setSelectedFormat] = useState<string>('csv');
  const [selectedType, setSelectedType] = useState<string>('all_data');
  const [includeMetadata, setIncludeMetadata] = useState(true);
  const [compression, setCompression] = useState(false);
  const [dateRange, setDateRange] = useState<{ from: string; to: string }>({
    from: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
    to: new Date().toISOString().split('T')[0]
  });
  const [isLoading, setIsLoading] = useState(false);
  const [isDetecting, setIsDetecting] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [useModernFileSaving, setUseModernFileSaving] = useState(false);
  const initialCompatibility = fileSystemAccessService.getBrowserCompatibility();
  const [browserCompatibility, setBrowserCompatibility] = useState(initialCompatibility);
  const [usbInstructions, setUsbInstructions] = useState<string[]>(initialCompatibility.platform.instructions);
  const [platformLabel, setPlatformLabel] = useState<string>(initialCompatibility.platform.label);
  const handleRadioKeyDown = (
    event: React.KeyboardEvent<HTMLDivElement>,
    onSelect: () => void
  ) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      onSelect();
    }
  };

  const fromInputId = 'usb-export-from-date';
  const toInputId = 'usb-export-to-date';

  // Load initial data
  useEffect(() => {
    if (isOpen) {
      const compatibility = fileSystemAccessService.getBrowserCompatibility();
      setBrowserCompatibility(compatibility);
      setUsbInstructions(compatibility.platform.instructions);
      setPlatformLabel(compatibility.platform.label);
      loadExportOptions();
      detectUSBDevices();
    }
  }, [isOpen]);

  // Load export formats and types
  const loadExportOptions = async () => {
    try {
      setIsLoading(true);
      const response = await fetch('/api/v1/usb-export/formats', {
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('token')}`,
          'Content-Type': 'application/json'
        }
      });

      if (response.ok) {
        const data = await response.json();
        setFormats(Object.values(data.data.formats));
        setTypes(Object.values(data.data.types));
      }
    } catch (error) {
      console.error('Failed to load export options:', error);
      setError('Failed to load export options');
    } finally {
      setIsLoading(false);
    }
  };

  // Detect USB devices
  const detectUSBDevices = async () => {
    try {
      setIsDetecting(true);
      setError(null);
      
      const response = await fetch('/api/v1/usb-export/devices', {
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('token')}`,
          'Content-Type': 'application/json'
        }
      });

      if (response.ok) {
        const data = await response.json();
        setDevices(data.data.devices);
        
        if (data.data.devices.length > 0) {
          setSelectedDevice(data.data.devices[0].path);
        }
      }
    } catch (error) {
      console.error('Failed to detect USB devices:', error);
      setError('Failed to detect USB devices');
    } finally {
      setIsDetecting(false);
    }
  };

  // Handle export (traditional USB export via server)
  const handleExport = async () => {
    if (!selectedDevice || !selectedFormat || !selectedType) {
      setError('Please select device, format, and export type');
      return;
    }

    try {
      setIsExporting(true);
      setError(null);
      setSuccess(null);

      const exportOptions = {
        devicePath: selectedDevice,
        exportType: selectedType,
        format: selectedFormat,
        dateRange,
        includeMetadata,
        compression
      };

      await onExport(exportOptions);
      
      setSuccess('Data exported successfully to USB device');
      setTimeout(() => {
        onClose();
      }, 2000);
    } catch (error) {
      console.error('Export failed:', error);
      setError(error instanceof Error ? error.message : 'Export failed');
    } finally {
      setIsExporting(false);
    }
  };

  // Handle modern file export (File System Access API)
  const handleModernExport = async () => {
    if (!selectedFormat || !selectedType) {
      setError('Please select format and export type');
      return;
    }

    try {
      setIsExporting(true);
      setError(null);
      setSuccess(null);

      // Fetch export data from server
      const response = await fetch('/api/v1/exports/generate', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('token')}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          exportType: selectedType,
          format: selectedFormat,
          dateRange,
          includeMetadata,
          returnBlob: true
        })
      });

      if (!response.ok) {
        throw new Error('Failed to generate export data');
      }

      const blob = await response.blob();
      const filename = `export_${selectedType}_${new Date().toISOString().split('T')[0]}.${selectedFormat}`;

      // Save using File System Access API or fallback
      const result = await fileSystemAccessService.saveFile({
        suggestedName: filename,
        data: blob,
        startIn: 'downloads'
      });

      if (result.success) {
        if (result.cancelled) {
          setSuccess('Export cancelled');
        } else {
          setSuccess(`File saved successfully using ${result.method === 'file-system-access' ? 'File System Access API' : 'download method'}`);
          setTimeout(() => {
            onClose();
          }, 2000);
        }
      } else {
        throw new Error(result.error || 'Failed to save file');
      }

    } catch (error) {
      console.error('Modern export failed:', error);
      setError(error instanceof Error ? error.message : 'Export failed');
    } finally {
      setIsExporting(false);
    }
  };

  // Handle USB directory export (File System Access API - pick folder)
  const handleUSBDirectoryExport = async () => {
    if (!selectedFormat || !selectedType) {
      setError('Please select format and export type');
      return;
    }

    try {
      setIsExporting(true);
      setError(null);
      setSuccess(null);

      // Fetch export data
      const response = await fetch('/api/v1/exports/generate', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('token')}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          exportType: selectedType,
          format: selectedFormat,
          dateRange,
          includeMetadata
        })
      });

      if (!response.ok) {
        throw new Error('Failed to generate export data');
      }

      const blob = await response.blob();
      const filename = `export_${selectedType}_${new Date().toISOString().split('T')[0]}.${selectedFormat}`;

      // Save to USB directory selected by user
      const result = await fileSystemAccessService.saveToUSBDirectory(filename, blob);

      if (result.success) {
        const locationLabel = result.location || 'selected directory';
        const platformInfo = result.platform ? ` (${result.platform})` : '';
        setSuccess(`File saved to ${locationLabel}${platformInfo}`);
        setTimeout(() => {
          onClose();
        }, 2000);
      } else if (result.cancelled) {
        setSuccess('Export cancelled by user');
      } else {
        throw new Error(result.error || 'Failed to save to directory');
      }

    } catch (error) {
      console.error('USB directory export failed:', error);
      setError(error instanceof Error ? error.message : 'Export failed');
    } finally {
      setIsExporting(false);
    }
  };

  // Format file size
  const formatFileSize = (bytes: number) => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  // Get format icon
  const getFormatIcon = (formatId: string) => {
    switch (formatId) {
      case 'csv':
        return <TableCellsIcon className="h-5 w-5 text-green-600" />;
      case 'json':
        return <CodeBracketIcon className="h-5 w-5 text-blue-600" />;
      case 'sql':
        return <DatabaseIcon className="h-5 w-5 text-purple-600" />;
      case 'xlsx':
        return <DocumentTextIcon className="h-5 w-5 text-orange-600" />;
      default:
        return <DocumentTextIcon className="h-5 w-5 text-gray-600" />;
    }
  };

  // Get type icon
  const getTypeIcon = (typeId: string) => {
    switch (typeId) {
      case 'panels':
        return <DevicePhoneMobileIcon className="h-5 w-5 text-blue-600" />;
      case 'operations':
        return <ClockIcon className="h-5 w-5 text-green-600" />;
      case 'inspections':
        return <CheckCircleIcon className="h-5 w-5 text-purple-600" />;
      case 'station_stats':
        return <ChartBarIcon className="h-5 w-5 text-orange-600" />;
      case 'all_data':
        return <InformationCircleIcon className="h-5 w-5 text-indigo-600" />;
      default:
        return <DocumentTextIcon className="h-5 w-5 text-gray-600" />;
    }
  };

  const canExport = selectedDevice && selectedFormat && selectedType && !isExporting;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Export Data to USB"
      size="lg"
    >
      <div className="space-y-6">
        {/* USB Device Selection */}
        <div>
          <div className="flex items-center justify-between mb-3">
            <h4 className="text-md font-medium text-gray-900">USB Device</h4>
            <Button
              variant="outline"
              size="sm"
              onClick={detectUSBDevices}
              disabled={isDetecting}
            >
              {isDetecting ? <LoadingSpinner size="sm" /> : 'Refresh'}
            </Button>
          </div>
          
          {devices.length > 0 ? (
            <div className="space-y-2" role="radiogroup" aria-label="USB devices">
              {devices.map((device) => (
                <div
                  key={device.path}
                  role="radio"
                  aria-checked={selectedDevice === device.path}
                  data-selected={selectedDevice === device.path}
                  className={`p-3 border rounded-lg cursor-pointer transition-colors ${
                    selectedDevice === device.path
                      ? 'border-blue-500 bg-blue-50'
                      : 'border-gray-200 hover:border-gray-300'
                  }`}
                  onClick={() => setSelectedDevice(device.path)}
                  onKeyDown={(event) => handleRadioKeyDown(event, () => setSelectedDevice(device.path))}
                  tabIndex={0}
                  data-testid={`usb-device-${sanitizeTestId(device.path)}`}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center">
                      <DevicePhoneMobileIcon className="h-5 w-5 text-gray-600 mr-2" />
                      <div>
                        <p className="font-medium text-gray-900">{device.name}</p>
                        <p className="text-sm text-gray-600">{device.mountPoint}</p>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-medium text-gray-900">
                        {formatFileSize(device.freeSpace)} free
                      </p>
                      <p className="text-xs text-gray-600">
                        of {formatFileSize(device.totalSpace)}
                      </p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-center py-8">
              <DevicePhoneMobileIcon className="h-12 w-12 text-gray-400 mx-auto mb-4" />
              <p className="text-gray-600 mb-2">No USB devices detected</p>
              <p className="text-sm text-gray-500">Please connect a USB device and try again</p>
            </div>
          )}
        </div>

        {/* Export Format Selection */}
        <div>
          <h4 className="text-md font-medium text-gray-900 mb-3">Export Format</h4>
          <div
            className="grid grid-cols-2 gap-3"
            role="radiogroup"
            aria-label="Export formats"
          >
            {formats.map((format) => (
              <div
                key={format.id}
                role="radio"
                aria-checked={selectedFormat === format.id}
                data-selected={selectedFormat === format.id}
                className={`p-3 border rounded-lg cursor-pointer transition-colors ${
                  selectedFormat === format.id
                    ? 'border-blue-500 bg-blue-50'
                    : 'border-gray-200 hover:border-gray-300'
                }`}
                onClick={() => setSelectedFormat(format.id)}
                onKeyDown={(event) => handleRadioKeyDown(event, () => setSelectedFormat(format.id))}
                tabIndex={0}
                data-testid={`usb-format-${sanitizeTestId(format.id)}`}
              >
                <div className="flex items-center">
                  {getFormatIcon(format.id)}
                  <div className="ml-2">
                    <p className="font-medium text-gray-900">{format.name}</p>
                    <p className="text-xs text-gray-600">{format.description}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Export Type Selection */}
        <div>
          <h4 className="text-md font-medium text-gray-900 mb-3">Data to Export</h4>
          <div
            className="space-y-2"
            role="radiogroup"
            aria-label="Export data types"
          >
            {types.map((type) => (
              <div
                key={type.id}
                role="radio"
                aria-checked={selectedType === type.id}
                data-selected={selectedType === type.id}
                className={`p-3 border rounded-lg cursor-pointer transition-colors ${
                  selectedType === type.id
                    ? 'border-blue-500 bg-blue-50'
                    : 'border-gray-200 hover:border-gray-300'
                }`}
                onClick={() => setSelectedType(type.id)}
                onKeyDown={(event) => handleRadioKeyDown(event, () => setSelectedType(type.id))}
                tabIndex={0}
                data-testid={`usb-type-${sanitizeTestId(type.id)}`}
              >
                <div className="flex items-center">
                  {getTypeIcon(type.id)}
                  <div className="ml-2">
                    <p className="font-medium text-gray-900">{type.name}</p>
                    <p className="text-sm text-gray-600">{type.description}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Date Range */}
        {selectedType !== 'sync_queue' && selectedType !== 'station_stats' && (
          <div>
            <h4 className="text-md font-medium text-gray-900 mb-3">Date Range</h4>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1" htmlFor={fromInputId}>
                  From Date
                </label>
                <input
                  id={fromInputId}
                  type="date"
                  value={dateRange.from}
                  onChange={(e) => setDateRange(prev => ({ ...prev, from: e.target.value }))}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1" htmlFor={toInputId}>
                  To Date
                </label>
                <input
                  id={toInputId}
                  type="date"
                  value={dateRange.to}
                  onChange={(e) => setDateRange(prev => ({ ...prev, to: e.target.value }))}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>
          </div>
        )}

        {/* Export Options */}
        <div>
          <h4 className="text-md font-medium text-gray-900 mb-3">Export Options</h4>
          <div className="space-y-3">
            <Checkbox
              id="includeMetadata"
              checked={includeMetadata}
              onChange={setIncludeMetadata}
              label="Include metadata (timestamps, export info)"
            />
            {formats.find(f => f.id === selectedFormat)?.supportsCompression && (
              <Checkbox
                id="compression"
                checked={compression}
                onChange={setCompression}
                label="Compress exported files"
              />
            )}
          </div>
        </div>

        {/* Error/Success Messages */}
        {error && (
          <div className="p-4 bg-red-50 border border-red-200 rounded-lg">
            <div className="flex items-center">
              <ExclamationTriangleIcon className="h-5 w-5 text-red-600 mr-2" />
              <p className="text-red-800">{error}</p>
            </div>
          </div>
        )}

        {success && (
          <div className="p-4 bg-green-50 border border-green-200 rounded-lg">
            <div className="flex items-center">
              <CheckCircleIcon className="h-5 w-5 text-green-600 mr-2" />
              <p className="text-green-800">{success}</p>
            </div>
          </div>
        )}

        {/* Browser Compatibility Badge */}
        <div
          className={`p-3 rounded-lg border ${
            browserCompatibility.fileSystemAccess
              ? 'bg-green-50 border-green-200'
              : 'bg-blue-50 border-blue-200'
          }`}
        >
          <div className="flex items-start">
            <InformationCircleIcon
              className={`h-5 w-5 mr-2 mt-0.5 ${
                browserCompatibility.fileSystemAccess ? 'text-green-600' : 'text-blue-600'
              }`}
            />
            <div className="flex-1">
              <p className="text-sm font-medium text-gray-900">
                {browserCompatibility.fileSystemAccess
                  ? 'Advanced File Saving Available'
                  : 'Standard Download Mode'}
              </p>
              <p className="text-xs text-gray-600 mt-1">
                {fileSystemAccessService.getCompatibilityMessage()}
              </p>
            </div>
          </div>
        </div>

        {/* Platform-specific USB guidance */}
        {browserCompatibility.platform && (
          <div className="p-3 rounded-lg border border-gray-200 bg-white">
            <p className="text-sm font-medium text-gray-900">
              USB Selection Tips — {platformLabel}
            </p>
            <ul className="mt-2 space-y-1 text-xs text-gray-600 list-disc list-inside">
              {usbInstructions.map((tip, index) => (
                <li key={index}>{tip}</li>
              ))}
            </ul>
          </div>
        )}

        {/* Export Mode Toggle */}
        {browserCompatibility.fileSystemAccess && (
          <div className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
            <div className="flex items-center">
              <FolderOpenIcon className="h-5 w-5 text-gray-600 mr-2" />
              <div>
                <p className="text-sm font-medium text-gray-900">Modern File Saving</p>
                <p className="text-xs text-gray-600">Choose save location</p>
              </div>
            </div>
            <Checkbox
              checked={useModernFileSaving}
              onChange={(e) => setUseModernFileSaving(e.target.checked)}
              label=""
            />
          </div>
        )}

        {/* Action Buttons */}
        <div className="flex space-x-3 pt-4 border-t">
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            className="flex-1"
            disabled={isExporting}
          >
            Cancel
          </Button>

          {useModernFileSaving && browserCompatibility.fileSystemAccess ? (
            <>
              <Button
                type="button"
                variant="outline"
                onClick={handleModernExport}
                disabled={!selectedFormat || !selectedType || isExporting}
                className="flex-1"
              >
                {isExporting ? (
                  <>
                    <LoadingSpinner size="sm" className="mr-2" />
                    Saving...
                  </>
                ) : (
                  <>
                    <ArrowDownTrayIcon className="h-4 w-4 mr-2" />
                    Save File
                  </>
                )}
              </Button>
              <Button
                type="button"
                variant="primary"
                onClick={handleUSBDirectoryExport}
                disabled={!selectedFormat || !selectedType || isExporting}
                className="flex-1"
              >
                {isExporting ? (
                  <>
                    <LoadingSpinner size="sm" className="mr-2" />
                    Saving...
                  </>
                ) : (
                  <>
                    <FolderOpenIcon className="h-4 w-4 mr-2" />
                    Pick USB Folder
                  </>
                )}
              </Button>
            </>
          ) : (
            <Button
              type="button"
              variant="primary"
              onClick={handleExport}
              disabled={!canExport}
              className="flex-1"
            >
              {isExporting ? (
                <>
                  <LoadingSpinner size="sm" className="mr-2" />
                  Exporting...
                </>
              ) : (
                <>
                  <ArrowDownTrayIcon className="h-4 w-4 mr-2" />
                  Export to USB
                </>
              )}
            </Button>
          )}
        </div>
      </div>
    </Modal>
  );
}
