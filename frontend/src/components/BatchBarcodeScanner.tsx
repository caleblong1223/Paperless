/**
 * Batch Barcode Scanner Component
 * Advanced batch scanning with multiple format support and format detection
 */

import React, { useState, useCallback, useRef } from 'react';
import {
  QrCodeIcon,
  CameraIcon,
  XMarkIcon,
  CheckCircleIcon,
  ExclamationTriangleIcon,
  DocumentDuplicateIcon,
  ArrowDownTrayIcon,
  Cog6ToothIcon,
  EyeIcon,
  EyeSlashIcon
} from '@heroicons/react/24/outline';
import { barcodeFormatService } from '../services/barcodeFormatService';
import type { BarcodeFormat, BatchScanResult } from '../services/barcodeFormatService';
import { barcodePerformanceService } from '../services/barcodePerformanceService';

interface BatchBarcodeScannerProps {
  onBatchComplete: (result: BatchScanResult) => void;
  onScanError: (error: string) => void;
  className?: string;
  maxBatchSize?: number;
  supportedFormats?: string[];
}

interface ScannedItem {
  id: string;
  barcode: string;
  format: BarcodeFormat | null;
  valid: boolean;
  timestamp: number;
  error?: string;
}

export default function BatchBarcodeScanner({
  onBatchComplete,
  onScanError,
  className = '',
  maxBatchSize = 50,
  supportedFormats = ['CRS Solar Panel', 'QR Code', 'Code 128']
}: BatchBarcodeScannerProps) {
  const [scannedItems, setScannedItems] = useState<ScannedItem[]>([]);
  const [isScanning, setIsScanning] = useState(false);
  const [manualEntry, setManualEntry] = useState('');
  const [showSettings, setShowSettings] = useState(false);
  const [showInvalidOnly, setShowInvalidOnly] = useState(false);
  const [scanMode, setScanMode] = useState<'camera' | 'manual'>('camera');
  const [formatPreferences, setFormatPreferences] = useState(supportedFormats);
  
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Add scanned item
  const addScannedItem = useCallback((barcode: string) => {
    const startTime = performance.now();
    const validation = barcodeFormatService.validateBarcode(barcode);
    const processingTime = performance.now() - startTime;

    // Record performance metrics
    barcodePerformanceService.recordScanMetrics({
      scanTime: processingTime,
      cameraInitTime: 0,
      barcodeDetectionTime: processingTime,
      validationTime: processingTime,
      totalProcessingTime: processingTime,
      scanMode: 'manual',
      success: validation.isValid,
      timestamp: Date.now()
    });

    const newItem: ScannedItem = {
      id: `item_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      barcode,
      format: validation.format,
      valid: validation.isValid,
      timestamp: Date.now(),
      error: validation.error
    };

    setScannedItems(prev => {
      // Check for duplicates
      const isDuplicate = prev.some(item => item.barcode === barcode);
      if (isDuplicate) {
        onScanError('Duplicate barcode detected');
        return prev;
      }

      // Check batch size limit
      if (prev.length >= maxBatchSize) {
        onScanError(`Maximum batch size of ${maxBatchSize} reached`);
        return prev;
      }

      return [...prev, newItem];
    });
  }, [maxBatchSize, onScanError]);

  // Handle manual entry
  const handleManualEntry = useCallback(() => {
    if (manualEntry.trim()) {
      addScannedItem(manualEntry.trim());
      setManualEntry('');
    }
  }, [manualEntry, addScannedItem]);

  // Remove scanned item
  const removeScannedItem = useCallback((id: string) => {
    setScannedItems(prev => prev.filter(item => item.id !== id));
  }, []);

  // Clear all items
  const clearAllItems = useCallback(() => {
    setScannedItems([]);
  }, []);

  // Process batch
  const processBatch = useCallback(() => {
    if (scannedItems.length === 0) {
      onScanError('No items to process');
      return;
    }

    const barcodes = scannedItems.map(item => item.barcode);
    const result = barcodeFormatService.processBatch(barcodes);
    
    onBatchComplete(result);
  }, [scannedItems, onBatchComplete]);

  // Export data
  const exportData = useCallback(() => {
    const barcodes = scannedItems.map(item => item.barcode);
    const exportData = barcodeFormatService.exportBarcodeData(barcodes);
    
    const blob = new Blob([JSON.stringify(exportData, null, 2)], {
      type: 'application/json'
    });
    
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `barcode_batch_${new Date().toISOString().split('T')[0]}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, [scannedItems]);

  // Get filtered items
  const filteredItems = showInvalidOnly 
    ? scannedItems.filter(item => !item.valid)
    : scannedItems;

  // Get statistics
  const statistics = {
    total: scannedItems.length,
    valid: scannedItems.filter(item => item.valid).length,
    invalid: scannedItems.filter(item => !item.valid).length,
    formats: [...new Set(scannedItems.map(item => item.format?.name).filter(Boolean))]
  };

  return (
    <div className={`space-y-6 ${className}`}>
      {/* Header */}
      <div className="card">
        <div className="flex items-center justify-between">
          <div className="flex items-center">
            <QrCodeIcon className="h-8 w-8 text-primary-600 mr-3" />
            <div>
              <h2 className="text-xl font-semibold text-gray-900">Batch Barcode Scanner</h2>
              <p className="text-sm text-gray-600">
                Scan multiple barcodes with format detection and validation
              </p>
            </div>
          </div>
          
          <div className="flex items-center space-x-2">
            <button
              onClick={() => setShowSettings(!showSettings)}
              className="btn-secondary"
            >
              <Cog6ToothIcon className="h-4 w-4 mr-2" />
              Settings
            </button>
            
            <button
              onClick={() => setShowInvalidOnly(!showInvalidOnly)}
              className={`btn-secondary ${showInvalidOnly ? 'bg-red-100 text-red-800' : ''}`}
            >
              {showInvalidOnly ? (
                <EyeSlashIcon className="h-4 w-4 mr-2" />
              ) : (
                <EyeIcon className="h-4 w-4 mr-2" />
              )}
              {showInvalidOnly ? 'Show All' : 'Show Invalid Only'}
            </button>
          </div>
        </div>
      </div>

      {/* Settings Panel */}
      {showSettings && (
        <div className="card">
          <h3 className="text-lg font-medium text-gray-900 mb-4">Scanner Settings</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Supported Formats
              </label>
              <div className="space-y-2">
                {barcodeFormatService.getSupportedFormats().map(format => (
                  <label key={format.name} className="flex items-center">
                    <input
                      type="checkbox"
                      checked={formatPreferences.includes(format.name)}
                      onChange={(e) => {
                        if (e.target.checked) {
                          setFormatPreferences(prev => [...prev, format.name]);
                        } else {
                          setFormatPreferences(prev => prev.filter(f => f !== format.name));
                        }
                      }}
                      className="mr-2"
                    />
                    <span className="text-sm text-gray-700">{format.name}</span>
                  </label>
                ))}
              </div>
            </div>
            
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Batch Size Limit
              </label>
              <input
                type="number"
                value={maxBatchSize}
                min="1"
                max="100"
                className="input"
                disabled
              />
              <p className="text-xs text-gray-500 mt-1">
                Maximum {maxBatchSize} items per batch
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Statistics */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="card">
          <div className="flex items-center">
            <DocumentDuplicateIcon className="h-6 w-6 text-blue-600 mr-2" />
            <div>
              <p className="text-sm font-medium text-gray-600">Total Scanned</p>
              <p className="text-2xl font-bold text-gray-900">{statistics.total}</p>
            </div>
          </div>
        </div>
        
        <div className="card">
          <div className="flex items-center">
            <CheckCircleIcon className="h-6 w-6 text-green-600 mr-2" />
            <div>
              <p className="text-sm font-medium text-gray-600">Valid</p>
              <p className="text-2xl font-bold text-green-600">{statistics.valid}</p>
            </div>
          </div>
        </div>
        
        <div className="card">
          <div className="flex items-center">
            <ExclamationTriangleIcon className="h-6 w-6 text-red-600 mr-2" />
            <div>
              <p className="text-sm font-medium text-gray-600">Invalid</p>
              <p className="text-2xl font-bold text-red-600">{statistics.invalid}</p>
            </div>
          </div>
        </div>
        
        <div className="card">
          <div className="flex items-center">
            <QrCodeIcon className="h-6 w-6 text-purple-600 mr-2" />
            <div>
              <p className="text-sm font-medium text-gray-600">Formats</p>
              <p className="text-2xl font-bold text-purple-600">{statistics.formats.length}</p>
            </div>
          </div>
        </div>
      </div>

      {/* Manual Entry */}
      <div className="card">
        <h3 className="text-lg font-medium text-gray-900 mb-4">Add Barcode</h3>
        <div className="flex space-x-2">
          <input
            type="text"
            value={manualEntry}
            onChange={(e) => setManualEntry(e.target.value)}
            onKeyPress={(e) => e.key === 'Enter' && handleManualEntry()}
            placeholder="Enter barcode manually..."
            className="input flex-1"
          />
          <button
            onClick={handleManualEntry}
            disabled={!manualEntry.trim()}
            className="btn-primary"
          >
            Add
          </button>
        </div>
      </div>

      {/* Scanned Items */}
      <div className="card">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-medium text-gray-900">
            Scanned Items ({filteredItems.length})
          </h3>
          <div className="flex space-x-2">
            <button
              onClick={clearAllItems}
              disabled={scannedItems.length === 0}
              className="btn-secondary"
            >
              Clear All
            </button>
            <button
              onClick={exportData}
              disabled={scannedItems.length === 0}
              className="btn-secondary"
            >
              <ArrowDownTrayIcon className="h-4 w-4 mr-2" />
              Export
            </button>
          </div>
        </div>

        {filteredItems.length === 0 ? (
          <div className="text-center py-8">
            <QrCodeIcon className="h-12 w-12 text-gray-400 mx-auto mb-4" />
            <p className="text-gray-600">
              {showInvalidOnly ? 'No invalid items' : 'No items scanned yet'}
            </p>
          </div>
        ) : (
          <div className="space-y-2 max-h-96 overflow-y-auto">
            {filteredItems.map((item) => (
              <div
                key={item.id}
                className={`flex items-center justify-between p-3 rounded-lg border ${
                  item.valid 
                    ? 'bg-green-50 border-green-200' 
                    : 'bg-red-50 border-red-200'
                }`}
              >
                <div className="flex-1">
                  <div className="flex items-center">
                    {item.valid ? (
                      <CheckCircleIcon className="h-5 w-5 text-green-600 mr-2" />
                    ) : (
                      <ExclamationTriangleIcon className="h-5 w-5 text-red-600 mr-2" />
                    )}
                    <span className="font-mono text-sm">{item.barcode}</span>
                  </div>
                  <div className="text-xs text-gray-500 mt-1">
                    {item.format ? item.format.name : 'Unknown format'}
                    {item.error && ` - ${item.error}`}
                  </div>
                </div>
                <button
                  onClick={() => removeScannedItem(item.id)}
                  className="text-gray-400 hover:text-red-600"
                >
                  <XMarkIcon className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Actions */}
      <div className="card">
        <div className="flex items-center justify-between">
          <div className="text-sm text-gray-600">
            {statistics.valid > 0 && (
              <span className="text-green-600">
                {statistics.valid} valid items ready for processing
              </span>
            )}
            {statistics.invalid > 0 && (
              <span className="text-red-600 ml-4">
                {statistics.invalid} invalid items need attention
              </span>
            )}
          </div>
          
          <button
            onClick={processBatch}
            disabled={scannedItems.length === 0}
            className="btn-primary"
          >
            Process Batch ({scannedItems.length})
          </button>
        </div>
      </div>
    </div>
  );
}
