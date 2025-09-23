/**
 * Barcode Scanning Preferences Component
 * Advanced settings and preferences for barcode scanning
 */

import React, { useState, useEffect, useCallback } from 'react';
import {
  Cog6ToothIcon,
  QrCodeIcon,
  CameraIcon,
  CheckCircleIcon,
  ExclamationTriangleIcon,
  ArrowPathIcon,
  EyeIcon,
  EyeSlashIcon,
  SpeakerWaveIcon,
  SpeakerXMarkIcon
} from '@heroicons/react/24/outline';
import { barcodeFormatService, BarcodeFormat } from '../services/barcodeFormatService';
import { barcodePerformanceService } from '../services/barcodePerformanceService';

interface BarcodeScanningPreferencesProps {
  className?: string;
  onPreferencesChange?: (preferences: any) => void;
}

interface ScanningPreferences {
  // Format preferences
  preferredFormats: string[];
  autoDetect: boolean;
  strictValidation: boolean;
  caseSensitive: boolean;
  
  // Camera preferences
  cameraResolution: { width: number; height: number };
  frameRate: number;
  focusMode: 'auto' | 'manual';
  exposureMode: 'auto' | 'manual';
  whiteBalance: 'auto' | 'manual';
  zoom: number;
  brightness: number;
  contrast: number;
  
  // Audio preferences
  audioEnabled: boolean;
  successSound: boolean;
  errorSound: boolean;
  scanSound: boolean;
  
  // Visual preferences
  showScanArea: boolean;
  showFormatInfo: boolean;
  showValidationStatus: boolean;
  theme: 'light' | 'dark' | 'auto';
  
  // Performance preferences
  enablePerformanceMonitoring: boolean;
  autoOptimizeSettings: boolean;
  memoryThreshold: number;
  cpuThreshold: number;
}

export default function BarcodeScanningPreferences({
  className = '',
  onPreferencesChange
}: BarcodeScanningPreferencesProps) {
  const [preferences, setPreferences] = useState<ScanningPreferences>({
    // Format preferences
    preferredFormats: ['CRS Solar Panel', 'QR Code', 'Code 128'],
    autoDetect: true,
    strictValidation: false,
    caseSensitive: false,
    
    // Camera preferences
    cameraResolution: { width: 1280, height: 720 },
    frameRate: 30,
    focusMode: 'auto',
    exposureMode: 'auto',
    whiteBalance: 'auto',
    zoom: 1.0,
    brightness: 0,
    contrast: 0,
    
    // Audio preferences
    audioEnabled: true,
    successSound: true,
    errorSound: true,
    scanSound: true,
    
    // Visual preferences
    showScanArea: true,
    showFormatInfo: true,
    showValidationStatus: true,
    theme: 'auto',
    
    // Performance preferences
    enablePerformanceMonitoring: true,
    autoOptimizeSettings: true,
    memoryThreshold: 80,
    cpuThreshold: 70
  });

  const [availableFormats, setAvailableFormats] = useState<BarcodeFormat[]>([]);
  const [performanceData, setPerformanceData] = useState<any>(null);
  const [showAdvanced, setShowAdvanced] = useState(false);

  // Load available formats
  useEffect(() => {
    const formats = barcodeFormatService.getSupportedFormats();
    setAvailableFormats(formats);
  }, []);

  // Load performance data
  useEffect(() => {
    const loadPerformanceData = () => {
      const report = barcodePerformanceService.generatePerformanceReport('24h');
      setPerformanceData(report);
    };

    loadPerformanceData();
    const interval = setInterval(loadPerformanceData, 30000); // Update every 30 seconds

    return () => clearInterval(interval);
  }, []);

  // Update preferences
  const updatePreferences = useCallback((updates: Partial<ScanningPreferences>) => {
    const newPreferences = { ...preferences, ...updates };
    setPreferences(newPreferences);
    
    // Update format service preferences
    barcodeFormatService.updatePreferences({
      preferredFormats: newPreferences.preferredFormats,
      autoDetect: newPreferences.autoDetect,
      strictValidation: newPreferences.strictValidation,
      caseSensitive: newPreferences.caseSensitive
    });

    onPreferencesChange?.(newPreferences);
  }, [preferences, onPreferencesChange]);

  // Reset to defaults
  const resetToDefaults = useCallback(() => {
    const defaultPreferences: ScanningPreferences = {
      preferredFormats: ['CRS Solar Panel', 'QR Code', 'Code 128'],
      autoDetect: true,
      strictValidation: false,
      caseSensitive: false,
      cameraResolution: { width: 1280, height: 720 },
      frameRate: 30,
      focusMode: 'auto',
      exposureMode: 'auto',
      whiteBalance: 'auto',
      zoom: 1.0,
      brightness: 0,
      contrast: 0,
      audioEnabled: true,
      successSound: true,
      errorSound: true,
      scanSound: true,
      showScanArea: true,
      showFormatInfo: true,
      showValidationStatus: true,
      theme: 'auto',
      enablePerformanceMonitoring: true,
      autoOptimizeSettings: true,
      memoryThreshold: 80,
      cpuThreshold: 70
    };
    
    setPreferences(defaultPreferences);
    onPreferencesChange?.(defaultPreferences);
  }, [onPreferencesChange]);

  // Get optimal camera settings
  const getOptimalSettings = useCallback(() => {
    const optimalSettings = barcodePerformanceService.getOptimalCameraSettings();
    updatePreferences({
      cameraResolution: optimalSettings.resolution,
      frameRate: optimalSettings.frameRate,
      focusMode: optimalSettings.focusMode,
      exposureMode: optimalSettings.exposureMode,
      whiteBalance: optimalSettings.whiteBalance,
      zoom: optimalSettings.zoom,
      brightness: optimalSettings.brightness,
      contrast: optimalSettings.contrast
    });
  }, [updatePreferences]);

  return (
    <div className={`space-y-6 ${className}`}>
      {/* Header */}
      <div className="card">
        <div className="flex items-center justify-between">
          <div className="flex items-center">
            <Cog6ToothIcon className="h-8 w-8 text-primary-600 mr-3" />
            <div>
              <h2 className="text-xl font-semibold text-gray-900">Scanning Preferences</h2>
              <p className="text-sm text-gray-600">
                Configure barcode scanning settings and preferences
              </p>
            </div>
          </div>
          
          <div className="flex space-x-2">
            <button
              onClick={() => setShowAdvanced(!showAdvanced)}
              className="btn-secondary"
            >
              {showAdvanced ? (
                <EyeSlashIcon className="h-4 w-4 mr-2" />
              ) : (
                <EyeIcon className="h-4 w-4 mr-2" />
              )}
              {showAdvanced ? 'Hide Advanced' : 'Show Advanced'}
            </button>
            
            <button
              onClick={resetToDefaults}
              className="btn-secondary"
            >
              <ArrowPathIcon className="h-4 w-4 mr-2" />
              Reset
            </button>
          </div>
        </div>
      </div>

      {/* Format Preferences */}
      <div className="card">
        <h3 className="text-lg font-medium text-gray-900 mb-4">Format Preferences</h3>
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Preferred Barcode Formats
            </label>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              {availableFormats.map(format => (
                <label key={format.name} className="flex items-center">
                  <input
                    type="checkbox"
                    checked={preferences.preferredFormats.includes(format.name)}
                    onChange={(e) => {
                      if (e.target.checked) {
                        updatePreferences({
                          preferredFormats: [...preferences.preferredFormats, format.name]
                        });
                      } else {
                        updatePreferences({
                          preferredFormats: preferences.preferredFormats.filter(f => f !== format.name)
                        });
                      }
                    }}
                    className="mr-2"
                  />
                  <span className="text-sm text-gray-700">{format.name}</span>
                </label>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <label className="flex items-center">
              <input
                type="checkbox"
                checked={preferences.autoDetect}
                onChange={(e) => updatePreferences({ autoDetect: e.target.checked })}
                className="mr-2"
              />
              <span className="text-sm text-gray-700">Auto-detect formats</span>
            </label>

            <label className="flex items-center">
              <input
                type="checkbox"
                checked={preferences.strictValidation}
                onChange={(e) => updatePreferences({ strictValidation: e.target.checked })}
                className="mr-2"
              />
              <span className="text-sm text-gray-700">Strict validation</span>
            </label>

            <label className="flex items-center">
              <input
                type="checkbox"
                checked={preferences.caseSensitive}
                onChange={(e) => updatePreferences({ caseSensitive: e.target.checked })}
                className="mr-2"
              />
              <span className="text-sm text-gray-700">Case sensitive</span>
            </label>
          </div>
        </div>
      </div>

      {/* Camera Preferences */}
      <div className="card">
        <h3 className="text-lg font-medium text-gray-900 mb-4">Camera Preferences</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Resolution
            </label>
            <select
              value={`${preferences.cameraResolution.width}x${preferences.cameraResolution.height}`}
              onChange={(e) => {
                const [width, height] = e.target.value.split('x').map(Number);
                updatePreferences({ cameraResolution: { width, height } });
              }}
              className="input"
            >
              <option value="640x480">640x480 (VGA)</option>
              <option value="1280x720">1280x720 (HD)</option>
              <option value="1920x1080">1920x1080 (Full HD)</option>
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Frame Rate
            </label>
            <select
              value={preferences.frameRate}
              onChange={(e) => updatePreferences({ frameRate: Number(e.target.value) })}
              className="input"
            >
              <option value="15">15 FPS</option>
              <option value="30">30 FPS</option>
              <option value="60">60 FPS</option>
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Focus Mode
            </label>
            <select
              value={preferences.focusMode}
              onChange={(e) => updatePreferences({ focusMode: e.target.value as 'auto' | 'manual' })}
              className="input"
            >
              <option value="auto">Auto</option>
              <option value="manual">Manual</option>
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Exposure Mode
            </label>
            <select
              value={preferences.exposureMode}
              onChange={(e) => updatePreferences({ exposureMode: e.target.value as 'auto' | 'manual' })}
              className="input"
            >
              <option value="auto">Auto</option>
              <option value="manual">Manual</option>
            </select>
          </div>
        </div>

        {preferences.autoOptimizeSettings && (
          <div className="mt-4 p-3 bg-blue-50 border border-blue-200 rounded-lg">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-blue-900">Auto-optimization enabled</p>
                <p className="text-xs text-blue-700">
                  Camera settings will be automatically optimized based on performance data
                </p>
              </div>
              <button
                onClick={getOptimalSettings}
                className="btn-primary text-sm"
              >
                Apply Optimal Settings
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Audio Preferences */}
      <div className="card">
        <h3 className="text-lg font-medium text-gray-900 mb-4">Audio Preferences</h3>
        <div className="space-y-4">
          <label className="flex items-center">
            <input
              type="checkbox"
              checked={preferences.audioEnabled}
              onChange={(e) => updatePreferences({ audioEnabled: e.target.checked })}
              className="mr-2"
            />
            <span className="text-sm text-gray-700">Enable audio feedback</span>
          </label>

          {preferences.audioEnabled && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 ml-6">
              <label className="flex items-center">
                <input
                  type="checkbox"
                  checked={preferences.successSound}
                  onChange={(e) => updatePreferences({ successSound: e.target.checked })}
                  className="mr-2"
                />
                <span className="text-sm text-gray-700">Success sound</span>
              </label>

              <label className="flex items-center">
                <input
                  type="checkbox"
                  checked={preferences.errorSound}
                  onChange={(e) => updatePreferences({ errorSound: e.target.checked })}
                  className="mr-2"
                />
                <span className="text-sm text-gray-700">Error sound</span>
              </label>

              <label className="flex items-center">
                <input
                  type="checkbox"
                  checked={preferences.scanSound}
                  onChange={(e) => updatePreferences({ scanSound: e.target.checked })}
                  className="mr-2"
                />
                <span className="text-sm text-gray-700">Scan sound</span>
              </label>
            </div>
          )}
        </div>
      </div>

      {/* Visual Preferences */}
      <div className="card">
        <h3 className="text-lg font-medium text-gray-900 mb-4">Visual Preferences</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <label className="flex items-center">
            <input
              type="checkbox"
              checked={preferences.showScanArea}
              onChange={(e) => updatePreferences({ showScanArea: e.target.checked })}
              className="mr-2"
            />
            <span className="text-sm text-gray-700">Show scan area</span>
          </label>

          <label className="flex items-center">
            <input
              type="checkbox"
              checked={preferences.showFormatInfo}
              onChange={(e) => updatePreferences({ showFormatInfo: e.target.checked })}
              className="mr-2"
            />
            <span className="text-sm text-gray-700">Show format information</span>
          </label>

          <label className="flex items-center">
            <input
              type="checkbox"
              checked={preferences.showValidationStatus}
              onChange={(e) => updatePreferences({ showValidationStatus: e.target.checked })}
              className="mr-2"
            />
            <span className="text-sm text-gray-700">Show validation status</span>
          </label>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Theme
            </label>
            <select
              value={preferences.theme}
              onChange={(e) => updatePreferences({ theme: e.target.value as 'light' | 'dark' | 'auto' })}
              className="input"
            >
              <option value="auto">Auto</option>
              <option value="light">Light</option>
              <option value="dark">Dark</option>
            </select>
          </div>
        </div>
      </div>

      {/* Advanced Performance Preferences */}
      {showAdvanced && (
        <div className="card">
          <h3 className="text-lg font-medium text-gray-900 mb-4">Performance Preferences</h3>
          <div className="space-y-4">
            <label className="flex items-center">
              <input
                type="checkbox"
                checked={preferences.enablePerformanceMonitoring}
                onChange={(e) => updatePreferences({ enablePerformanceMonitoring: e.target.checked })}
                className="mr-2"
              />
              <span className="text-sm text-gray-700">Enable performance monitoring</span>
            </label>

            <label className="flex items-center">
              <input
                type="checkbox"
                checked={preferences.autoOptimizeSettings}
                onChange={(e) => updatePreferences({ autoOptimizeSettings: e.target.checked })}
                className="mr-2"
              />
              <span className="text-sm text-gray-700">Auto-optimize camera settings</span>
            </label>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Memory Threshold (%)
                </label>
                <input
                  type="range"
                  min="50"
                  max="95"
                  value={preferences.memoryThreshold}
                  onChange={(e) => updatePreferences({ memoryThreshold: Number(e.target.value) })}
                  className="w-full"
                />
                <div className="flex justify-between text-xs text-gray-500">
                  <span>50%</span>
                  <span>{preferences.memoryThreshold}%</span>
                  <span>95%</span>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  CPU Threshold (%)
                </label>
                <input
                  type="range"
                  min="30"
                  max="90"
                  value={preferences.cpuThreshold}
                  onChange={(e) => updatePreferences({ cpuThreshold: Number(e.target.value) })}
                  className="w-full"
                />
                <div className="flex justify-between text-xs text-gray-500">
                  <span>30%</span>
                  <span>{preferences.cpuThreshold}%</span>
                  <span>90%</span>
                </div>
              </div>
            </div>

            {performanceData && (
              <div className="mt-4 p-3 bg-gray-50 border border-gray-200 rounded-lg">
                <h4 className="text-sm font-medium text-gray-900 mb-2">Current Performance</h4>
                <div className="grid grid-cols-2 gap-4 text-sm">
                  <div>
                    <span className="text-gray-600">Performance Score:</span>
                    <span className="ml-2 font-medium">{performanceData.performanceScore}/100</span>
                  </div>
                  <div>
                    <span className="text-gray-600">Avg Scan Time:</span>
                    <span className="ml-2 font-medium">{Math.round(performanceData.averageScanTime)}ms</span>
                  </div>
                  <div>
                    <span className="text-gray-600">Success Rate:</span>
                    <span className="ml-2 font-medium">
                      {performanceData.totalScans > 0 
                        ? Math.round((performanceData.successfulScans / performanceData.totalScans) * 100)
                        : 0}%
                    </span>
                  </div>
                  <div>
                    <span className="text-gray-600">Memory Usage:</span>
                    <span className="ml-2 font-medium">{performanceData.averageMemoryUsage.toFixed(1)}%</span>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
