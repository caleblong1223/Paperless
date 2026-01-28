/**
 * Data Import Wizard
 * Multi-step wizard for importing external panel data (CSV/XLSX/PDF)
 * Task 19.8 - Frontend Import Wizard Component
 */

import React, { useState, useCallback } from 'react';
import {
  ArrowUpTrayIcon,
  DocumentTextIcon,
  CheckCircleIcon,
  XCircleIcon,
  ExclamationTriangleIcon,
  ArrowRightIcon,
  ArrowLeftIcon,
  DocumentCheckIcon,
  ChartBarIcon
} from '@heroicons/react/24/outline';
import { Button } from '../components/ui/Button';
import { LoadingSpinner } from '../components/ui/LoadingSpinner';
import { StatusIndicator } from '../components/ui/StatusIndicator';

// Types
interface ImportStep {
  id: number;
  name: string;
  description: string;
  status: 'pending' | 'current' | 'complete' | 'error';
}

interface ValidationResult {
  valid: boolean;
  totalRecords: number;
  validRecords: number;
  invalidRecords: number;
  warningRecords: number;
  errors: Array<{
    rowIndex: number;
    barcode: string;
    errors: Array<{
      field: string;
      message: string;
      code: string;
    }>;
  }>;
}

interface ImportResult {
  success: boolean;
  importId: string;
  summary: {
    totalRecords: number;
    processedRecords: number;
    createdPanels: number;
    updatedPanels: number;
    errorRecords: number;
    duration: number;
  };
  qualityMetrics?: {
    avgWattage: number;
    minWattage: number;
    maxWattage: number;
    gradeA: number;
    gradeB: number;
    gradeC: number;
  };
}

const STEPS: ImportStep[] = [
  { id: 1, name: 'Upload', description: 'Select file to import', status: 'current' },
  { id: 2, name: 'Configure', description: 'Set import options', status: 'pending' },
  { id: 3, name: 'Validate', description: 'Validate data', status: 'pending' },
  { id: 4, name: 'Review', description: 'Review and confirm', status: 'pending' },
  { id: 5, name: 'Import', description: 'Process data', status: 'pending' }
];

export const DataImportWizard: React.FC = () => {
  // State
  const [currentStep, setCurrentStep] = useState(1);
  const [steps, setSteps] = useState<ImportStep[]>(STEPS);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [moId, setMoId] = useState<string>('');
  const [allowUpdates, setAllowUpdates] = useState(false);
  const [strictMode, setStrictMode] = useState(true);
  const [validationResult, setValidationResult] = useState<ValidationResult | null>(null);
  const [importResult, setImportResult] = useState<ImportResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const [isELImage, setIsELImage] = useState(false);
  const [elBarcode, setElBarcode] = useState<string>('');
  const [elTestDate, setElTestDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [elSide, setElSide] = useState<'front' | 'back'>('front');

  // Update step status
  const updateStepStatus = useCallback((stepId: number, status: ImportStep['status']) => {
    setSteps(prev => prev.map(step =>
      step.id === stepId ? { ...step, status } : step
    ));
  }, []);

  // Step 1: File Upload
  const handleFileSelect = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      // Validate file type (now includes EL images)
      const validTypes = ['.csv', '.xlsx', '.pdf', '.jpg', '.jpeg', '.png'];
      const fileExt = file.name.slice(file.name.lastIndexOf('.')).toLowerCase();
      
      if (!validTypes.includes(fileExt)) {
        setError(`Invalid file type. Please upload ${validTypes.join(', ')} files only.`);
        return;
      }

      // Validate file size (max 50MB)
      const maxSize = 50 * 1024 * 1024;
      if (file.size > maxSize) {
        setError('File too large. Maximum size is 50MB.');
        return;
      }

      // Check if file is an image
      const isImage = ['.jpg', '.jpeg', '.png'].includes(fileExt);
      setIsELImage(isImage);
      
      // Try to extract barcode from filename if it's an image
      if (isImage) {
        // Try to find barcode pattern in filename (CRS followed by digits and letters)
        const barcodePattern = /CRS\d{2}[WB][TWB](36|40|60|72|144)\d{5}/;
        const barcodeMatch = file.name.match(barcodePattern);
        if (barcodeMatch) {
          setElBarcode(barcodeMatch[0]);
        }
      } else {
        setIsELImage(false);
        setElBarcode('');
      }
      
      setSelectedFile(file);
      setError(null);
    }
  }, []);

  // Step 2: Validate Data
  const handleValidate = useCallback(async () => {
    if (!selectedFile) return;

    // Skip validation for EL images - go directly to import
    if (isELImage) {
      if (!elBarcode || elBarcode.length < 13) {
        setError('Please enter a valid panel barcode (13 characters, e.g., CRS25WT14400001)');
        return;
      }
      updateStepStatus(3, 'complete');
      setCurrentStep(4);
      return;
    }

    setLoading(true);
    setError(null);
    updateStepStatus(3, 'current');

    try {
      // Create FormData
      const formData = new FormData();
      formData.append('file', selectedFile);

      // Upload and validate
      const uploadResponse = await fetch('/api/v1/import/upload', {
        method: 'POST',
        body: formData
      });

      if (!uploadResponse.ok) {
        throw new Error('Failed to upload file');
      }

      const uploadData = await uploadResponse.json();

      // Check if upload detected an image
      if (uploadData.file?.type === 'el_image') {
        setIsELImage(true);
        setError(null);
        return;
      }

      // Validate uploaded data
      const validateResponse = await fetch('/api/v1/import/validate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          fileName: selectedFile.name,
          moId: moId || undefined,
          allowUpdates,
          strictMode
        })
      });

      if (!validateResponse.ok) {
        throw new Error('Validation failed');
      }

      const validationData = await validateResponse.json();
      setValidationResult(validationData.data);
      
      if (validationData.data.valid || !strictMode) {
        updateStepStatus(3, 'complete');
        setCurrentStep(4);
      } else {
        updateStepStatus(3, 'error');
        setError('Validation failed. Please review errors below.');
      }

    } catch (err) {
      updateStepStatus(3, 'error');
      setError(err instanceof Error ? err.message : 'Validation failed');
    } finally {
      setLoading(false);
    }
  }, [selectedFile, moId, allowUpdates, strictMode, updateStepStatus, isELImage, elBarcode]);

  // Step 3: Process Import
  const handleImport = useCallback(async () => {
    if (!selectedFile) return;

    setLoading(true);
    setError(null);
    setProgress(0);
    updateStepStatus(5, 'current');

    try {
      // Handle EL image import differently
      if (isELImage) {
        if (!elBarcode || elBarcode.length < 13) {
          setError('Please enter a valid panel barcode');
          setLoading(false);
          return;
        }

        // Upload file first
        const uploadFormData = new FormData();
        uploadFormData.append('file', selectedFile);

        const uploadResponse = await fetch('/api/v1/import/upload', {
          method: 'POST',
          body: uploadFormData
        });

        if (!uploadResponse.ok) {
          throw new Error('Failed to upload image');
        }

        const uploadData = await uploadResponse.json();

        // Import EL image with barcode
        const importResponse = await fetch('/api/v1/import/el-image', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            filename: uploadData.file.filename,
            barcode: elBarcode,
            testDate: elTestDate || new Date().toISOString(),
            side: elSide
          })
        });

        if (!importResponse.ok) {
          const errorData = await importResponse.json();
          throw new Error(errorData.message || 'EL image import failed');
        }

        const result = await importResponse.json();
        
        setImportResult({
          success: result.success,
          message: result.message || 'EL image imported successfully',
          result: result.result
        });
        
        if (result.success) {
          updateStepStatus(5, 'complete');
        } else {
          updateStepStatus(5, 'error');
          setError('Import failed');
        }

      } else {
        // Regular data file import
        const formData = new FormData();
        formData.append('file', selectedFile);
        formData.append('moId', moId || '');
        formData.append('allowUpdates', String(allowUpdates));
        formData.append('strictMode', String(strictMode));

        const response = await fetch('/api/v1/import/process', {
          method: 'POST',
          body: formData
        });

        if (!response.ok) {
          throw new Error('Import failed');
        }

        const result = await response.json();
        setImportResult(result.data);
        
        if (result.data.success) {
          updateStepStatus(5, 'complete');
        } else {
          updateStepStatus(5, 'error');
          setError('Import completed with errors');
        }
      }

    } catch (err) {
      updateStepStatus(5, 'error');
      setError(err instanceof Error ? err.message : 'Import failed');
    } finally {
      setLoading(false);
    }
  }, [selectedFile, moId, allowUpdates, strictMode, updateStepStatus, isELImage, elBarcode, elTestDate, elSide]);

  // Navigation
  const goToNextStep = useCallback(() => {
    if (currentStep < 5) {
      updateStepStatus(currentStep, 'complete');
      setCurrentStep(currentStep + 1);
      updateStepStatus(currentStep + 1, 'current');
    }
  }, [currentStep, updateStepStatus]);

  const goToPreviousStep = useCallback(() => {
    if (currentStep > 1) {
      updateStepStatus(currentStep, 'pending');
      setCurrentStep(currentStep - 1);
      updateStepStatus(currentStep - 1, 'current');
    }
  }, [currentStep, updateStepStatus]);

  // Reset wizard
  const handleReset = useCallback(() => {
    setCurrentStep(1);
    setSteps(STEPS);
    setSelectedFile(null);
    setMoId('');
    setAllowUpdates(false);
    setStrictMode(true);
    setValidationResult(null);
    setImportResult(null);
    setLoading(false);
    setError(null);
    setProgress(0);
    setIsELImage(false);
    setElBarcode('');
    setElTestDate(new Date().toISOString().split('T')[0]);
    setElSide('front');
  }, []);

  // Render step content
  const renderStepContent = () => {
    switch (currentStep) {
      case 1:
        return (
          <div className="space-y-6">
            <div className="text-center">
              <DocumentTextIcon className="mx-auto h-12 w-12 text-gray-400" />
              <h3 className="mt-2 text-sm font-medium text-gray-900">Select Import File</h3>
              <p className="mt-1 text-sm text-gray-500">
                Upload CSV, XLSX, PDF files with panel data, or EL test images (JPG/PNG)
              </p>
            </div>

            <div className="mt-6">
              <label className="flex justify-center px-6 pt-5 pb-6 border-2 border-gray-300 border-dashed rounded-md cursor-pointer hover:border-gray-400">
                <div className="space-y-1 text-center">
                  <ArrowUpTrayIcon className="mx-auto h-12 w-12 text-gray-400" />
                  <div className="flex text-sm text-gray-600">
                    <span className="relative cursor-pointer bg-white rounded-md font-medium text-blue-600 hover:text-blue-500">
                      Upload a file
                    </span>
                    <input
                      type="file"
                      className="sr-only"
                      accept=".csv,.xlsx,.pdf,.jpg,.jpeg,.png"
                      onChange={handleFileSelect}
                    />
                  </div>
                  <p className="text-xs text-gray-500">
                    CSV, XLSX, PDF, or JPG/PNG images up to 50MB
                  </p>
                </div>
              </label>

              {selectedFile && (
                <div className="mt-4 p-4 bg-green-50 rounded-md border border-green-200">
                  <div className="flex items-center">
                    <DocumentCheckIcon className="h-5 w-5 text-green-600 mr-2" />
                    <div className="flex-1">
                      <p className="text-sm font-medium text-green-900">{selectedFile.name}</p>
                      <p className="text-xs text-green-700">
                        {(selectedFile.size / 1024).toFixed(2)} KB
                      </p>
                    </div>
                    <CheckCircleIcon className="h-6 w-6 text-green-600" />
                  </div>
                </div>
              )}
            </div>
          </div>
        );

      case 2:
        return (
          <div className="space-y-6">
            <div>
              <h3 className="text-lg font-medium text-gray-900">
                {isELImage ? 'EL Image Configuration' : 'Import Configuration'}
              </h3>
              <p className="mt-1 text-sm text-gray-500">
                {isELImage 
                  ? 'Configure EL test image import settings'
                  : 'Configure how the data should be imported'}
              </p>
            </div>

            {isELImage ? (
              <div className="space-y-4">
                <div>
                  <label htmlFor="elBarcode" className="block text-sm font-medium text-gray-700">
                    Panel Barcode <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    id="elBarcode"
                    value={elBarcode}
                    onChange={(e) => setElBarcode(e.target.value.toUpperCase())}
                    className="mt-1 block w-full border border-gray-300 rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-blue-500 focus:border-blue-500"
                    placeholder="CRS25WT14400001"
                    maxLength={20}
                  />
                  <p className="mt-1 text-xs text-gray-500">
                    Enter the 13-character panel barcode (e.g., CRS25WT14400001)
                  </p>
                </div>

                <div>
                  <label htmlFor="elTestDate" className="block text-sm font-medium text-gray-700">
                    Test Date
                  </label>
                  <input
                    type="date"
                    id="elTestDate"
                    value={elTestDate}
                    onChange={(e) => setElTestDate(e.target.value)}
                    className="mt-1 block w-full border border-gray-300 rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-blue-500 focus:border-blue-500"
                  />
                  <p className="mt-1 text-xs text-gray-500">
                    Date when the EL test was performed
                  </p>
                </div>

                <div>
                  <label htmlFor="elSide" className="block text-sm font-medium text-gray-700">
                    Image Side
                  </label>
                  <select
                    id="elSide"
                    value={elSide}
                    onChange={(e) => setElSide(e.target.value as 'front' | 'back')}
                    className="mt-1 block w-full border border-gray-300 rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-blue-500 focus:border-blue-500"
                  >
                    <option value="front">Front</option>
                    <option value="back">Back</option>
                  </select>
                  <p className="mt-1 text-xs text-gray-500">
                    Specify whether this is a front or back EL test image
                  </p>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <div>
                  <label htmlFor="moId" className="block text-sm font-medium text-gray-700">
                    Manufacturing Order ID (Optional)
                  </label>
                  <input
                    type="text"
                    id="moId"
                    value={moId}
                    onChange={(e) => setMoId(e.target.value)}
                    className="mt-1 block w-full border border-gray-300 rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-blue-500 focus:border-blue-500"
                    placeholder="Enter MO ID or leave empty for auto-assignment"
                  />
                  <p className="mt-1 text-xs text-gray-500">
                    If left empty, panels will be auto-assigned to existing or new MOs
                  </p>
                </div>

              <div className="flex items-start">
                <div className="flex items-center h-5">
                  <input
                    id="allowUpdates"
                    type="checkbox"
                    checked={allowUpdates}
                    onChange={(e) => setAllowUpdates(e.target.checked)}
                    className="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded"
                  />
                </div>
                <div className="ml-3">
                  <label htmlFor="allowUpdates" className="text-sm font-medium text-gray-700">
                    Allow Updates to Existing Panels
                  </label>
                  <p className="text-xs text-gray-500">
                    If enabled, existing panels will be updated with new data. Otherwise, duplicates will be skipped.
                  </p>
                </div>
              </div>

              <div className="flex items-start">
                <div className="flex items-center h-5">
                  <input
                    id="strictMode"
                    type="checkbox"
                    checked={strictMode}
                    onChange={(e) => setStrictMode(e.target.checked)}
                    className="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded"
                  />
                </div>
                <div className="ml-3">
                  <label htmlFor="strictMode" className="text-sm font-medium text-gray-700">
                    Strict Validation Mode
                  </label>
                  <p className="text-xs text-gray-500">
                    If enabled, import will fail on any validation error. Disable to allow partial imports.
                  </p>
                </div>
              </div>
              </div>
            )}
          </div>
        );

      case 3:
        return (
          <div className="space-y-6">
            <div>
              <h3 className="text-lg font-medium text-gray-900">Data Validation</h3>
              <p className="mt-1 text-sm text-gray-500">
                Validating import data...
              </p>
            </div>

            {loading ? (
              <div className="flex justify-center py-12">
                <LoadingSpinner size="large" />
              </div>
            ) : validationResult ? (
              <div className="space-y-4">
                {/* Validation Summary */}
                <div className="grid grid-cols-2 gap-4">
                  <div className="bg-gray-50 p-4 rounded-lg">
                    <div className="text-sm text-gray-500">Total Records</div>
                    <div className="text-2xl font-bold text-gray-900">{validationResult.totalRecords}</div>
                  </div>
                  <div className="bg-green-50 p-4 rounded-lg">
                    <div className="text-sm text-green-700">Valid Records</div>
                    <div className="text-2xl font-bold text-green-900">{validationResult.validRecords}</div>
                  </div>
                  <div className="bg-red-50 p-4 rounded-lg">
                    <div className="text-sm text-red-700">Invalid Records</div>
                    <div className="text-2xl font-bold text-red-900">{validationResult.invalidRecords}</div>
                  </div>
                  <div className="bg-yellow-50 p-4 rounded-lg">
                    <div className="text-sm text-yellow-700">Warnings</div>
                    <div className="text-2xl font-bold text-yellow-900">{validationResult.warningRecords}</div>
                  </div>
                </div>

                {/* Validation Status */}
                {validationResult.valid ? (
                  <div className="bg-green-50 border border-green-200 rounded-md p-4">
                    <div className="flex items-center">
                      <CheckCircleIcon className="h-5 w-5 text-green-600 mr-2" />
                      <p className="text-sm font-medium text-green-900">
                        Data validated successfully! Ready to import.
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="bg-red-50 border border-red-200 rounded-md p-4">
                    <div className="flex items-center">
                      <XCircleIcon className="h-5 w-5 text-red-600 mr-2" />
                      <p className="text-sm font-medium text-red-900">
                        Validation failed. Please review errors below.
                      </p>
                    </div>
                  </div>
                )}

                {/* Error Details */}
                {validationResult.errors.length > 0 && (
                  <div className="mt-4">
                    <h4 className="text-sm font-medium text-gray-900 mb-2">Validation Errors</h4>
                    <div className="max-h-64 overflow-y-auto space-y-2">
                      {validationResult.errors.slice(0, 10).map((error, idx) => (
                        <div key={idx} className="bg-red-50 border border-red-200 rounded p-3">
                          <div className="flex items-start">
                            <ExclamationTriangleIcon className="h-5 w-5 text-red-600 mr-2 flex-shrink-0 mt-0.5" />
                            <div className="flex-1">
                              <p className="text-sm font-medium text-red-900">
                                Row {error.rowIndex}: {error.barcode}
                              </p>
                              <ul className="mt-1 text-xs text-red-700 list-disc list-inside">
                                {error.errors.map((e, i) => (
                                  <li key={i}>{e.field}: {e.message}</li>
                                ))}
                              </ul>
                            </div>
                          </div>
                        </div>
                      ))}
                      {validationResult.errors.length > 10 && (
                        <p className="text-sm text-gray-500 text-center">
                          ... and {validationResult.errors.length - 10} more errors
                        </p>
                      )}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="text-center py-12">
                <p className="text-sm text-gray-500">Click "Validate" to check your data</p>
              </div>
            )}
          </div>
        );

      case 4:
        return (
          <div className="space-y-6">
            <div>
              <h3 className="text-lg font-medium text-gray-900">Review Import</h3>
              <p className="mt-1 text-sm text-gray-500">
                Review your import configuration before processing
              </p>
            </div>

            <div className="bg-gray-50 rounded-lg p-4 space-y-3">
              <div>
                <span className="text-sm font-medium text-gray-700">File:</span>
                <span className="ml-2 text-sm text-gray-900">{selectedFile?.name}</span>
              </div>
              <div>
                <span className="text-sm font-medium text-gray-700">MO ID:</span>
                <span className="ml-2 text-sm text-gray-900">{moId || 'Auto-assign'}</span>
              </div>
              <div>
                <span className="text-sm font-medium text-gray-700">Allow Updates:</span>
                <span className="ml-2 text-sm text-gray-900">{allowUpdates ? 'Yes' : 'No'}</span>
              </div>
              <div>
                <span className="text-sm font-medium text-gray-700">Strict Mode:</span>
                <span className="ml-2 text-sm text-gray-900">{strictMode ? 'Yes' : 'No'}</span>
              </div>
              {validationResult && (
                <>
                  <div className="border-t border-gray-200 pt-3 mt-3">
                    <span className="text-sm font-medium text-gray-700">Records to Process:</span>
                    <span className="ml-2 text-sm text-gray-900">{validationResult.validRecords}</span>
                  </div>
                </>
              )}
            </div>

            <div className="bg-yellow-50 border border-yellow-200 rounded-md p-4">
              <div className="flex items-start">
                <ExclamationTriangleIcon className="h-5 w-5 text-yellow-600 mr-2 flex-shrink-0 mt-0.5" />
                <p className="text-sm text-yellow-900">
                  Once you start the import, the data will be processed and panels will be created or updated in the database. This action cannot be easily undone.
                </p>
              </div>
            </div>
          </div>
        );

      case 5:
        return (
          <div className="space-y-6">
            <div>
              <h3 className="text-lg font-medium text-gray-900">Import Results</h3>
              <p className="mt-1 text-sm text-gray-500">
                {loading ? 'Processing import...' : 'Import complete'}
              </p>
            </div>

            {loading ? (
              <div className="flex flex-col items-center justify-center py-12">
                <LoadingSpinner size="large" />
                <p className="mt-4 text-sm text-gray-600">Processing {progress}% complete</p>
              </div>
            ) : importResult ? (
              <div className="space-y-6">
                {/* Success/Error Banner */}
                {importResult.success ? (
                  <div className="bg-green-50 border border-green-200 rounded-md p-4">
                    <div className="flex items-center">
                      <CheckCircleIcon className="h-6 w-6 text-green-600 mr-2" />
                      <div>
                        <p className="text-sm font-medium text-green-900">
                          Import completed successfully!
                        </p>
                        <p className="text-xs text-green-700 mt-1">
                          Import ID: {importResult.importId}
                        </p>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="bg-red-50 border border-red-200 rounded-md p-4">
                    <div className="flex items-center">
                      <XCircleIcon className="h-6 w-6 text-red-600 mr-2" />
                      <p className="text-sm font-medium text-red-900">
                        Import completed with errors
                      </p>
                    </div>
                  </div>
                )}

                {/* Import Summary */}
                <div className="grid grid-cols-3 gap-4">
                  <div className="bg-gray-50 p-4 rounded-lg">
                    <div className="text-xs text-gray-500">Total Records</div>
                    <div className="text-2xl font-bold text-gray-900">{importResult.summary.totalRecords}</div>
                  </div>
                  <div className="bg-blue-50 p-4 rounded-lg">
                    <div className="text-xs text-blue-700">Created</div>
                    <div className="text-2xl font-bold text-blue-900">{importResult.summary.createdPanels}</div>
                  </div>
                  <div className="bg-purple-50 p-4 rounded-lg">
                    <div className="text-xs text-purple-700">Updated</div>
                    <div className="text-2xl font-bold text-purple-900">{importResult.summary.updatedPanels}</div>
                  </div>
                </div>

                {/* Quality Metrics */}
                {importResult.qualityMetrics && (
                  <div>
                    <h4 className="text-sm font-medium text-gray-900 mb-3 flex items-center">
                      <ChartBarIcon className="h-5 w-5 mr-2" />
                      Quality Metrics
                    </h4>
                    <div className="grid grid-cols-3 gap-4">
                      <div className="bg-green-50 p-3 rounded-lg">
                        <div className="text-xs text-green-700">Grade A</div>
                        <div className="text-xl font-bold text-green-900">{importResult.qualityMetrics.gradeA}</div>
                      </div>
                      <div className="bg-yellow-50 p-3 rounded-lg">
                        <div className="text-xs text-yellow-700">Grade B</div>
                        <div className="text-xl font-bold text-yellow-900">{importResult.qualityMetrics.gradeB}</div>
                      </div>
                      <div className="bg-red-50 p-3 rounded-lg">
                        <div className="text-xs text-red-700">Grade C</div>
                        <div className="text-xl font-bold text-red-900">{importResult.qualityMetrics.gradeC}</div>
                      </div>
                    </div>
                    <div className="mt-3 bg-gray-50 p-3 rounded-lg">
                      <div className="grid grid-cols-3 gap-4 text-sm">
                        <div>
                          <span className="text-gray-500">Avg:</span>
                          <span className="ml-2 font-medium text-gray-900">{importResult.qualityMetrics.avgWattage.toFixed(1)}W</span>
                        </div>
                        <div>
                          <span className="text-gray-500">Min:</span>
                          <span className="ml-2 font-medium text-gray-900">{importResult.qualityMetrics.minWattage.toFixed(1)}W</span>
                        </div>
                        <div>
                          <span className="text-gray-500">Max:</span>
                          <span className="ml-2 font-medium text-gray-900">{importResult.qualityMetrics.maxWattage.toFixed(1)}W</span>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                <div className="text-sm text-gray-500 text-center">
                  Import completed in {(importResult.summary.duration / 1000).toFixed(2)}s
                </div>
              </div>
            ) : null}
          </div>
        );

      default:
        return null;
    }
  };

  return (
    <div className="max-w-4xl mx-auto p-6">
      {/* Header */}
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-gray-900">Data Import Wizard</h1>
        <p className="mt-2 text-gray-600">
          Import external panel data from CSV, XLSX, or PDF files
        </p>
      </div>

      {/* Step Indicator */}
      <div className="mb-8">
        <div className="flex items-center justify-between">
          {steps.map((step, idx) => (
            <div key={step.id} className="flex items-center flex-1">
              <div className="flex flex-col items-center flex-1">
                <div
                  className={`
                    w-10 h-10 rounded-full flex items-center justify-center text-sm font-medium
                    ${step.status === 'complete' ? 'bg-green-600 text-white' :
                      step.status === 'current' ? 'bg-blue-600 text-white' :
                      step.status === 'error' ? 'bg-red-600 text-white' :
                      'bg-gray-200 text-gray-600'}
                  `}
                >
                  {step.status === 'complete' ? '✓' : step.id}
                </div>
                <div className="mt-2 text-center">
                  <div className="text-xs font-medium text-gray-900">{step.name}</div>
                  <div className="text-xs text-gray-500">{step.description}</div>
                </div>
              </div>
              {idx < steps.length - 1 && (
                <div className={`h-0.5 flex-1 mx-2 ${
                  steps[idx + 1].status === 'complete' || steps[idx + 1].status === 'current'
                    ? 'bg-blue-600'
                    : 'bg-gray-200'
                }`} />
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Error Banner */}
      {error && (
        <div className="mb-6 bg-red-50 border border-red-200 rounded-md p-4">
          <div className="flex items-center">
            <XCircleIcon className="h-5 w-5 text-red-600 mr-2" />
            <p className="text-sm text-red-900">{error}</p>
          </div>
        </div>
      )}

      {/* Step Content */}
      <div className="bg-white rounded-lg shadow p-6 mb-6">
        {renderStepContent()}
      </div>

      {/* Navigation Buttons */}
      <div className="flex justify-between">
        <div>
          {currentStep > 1 && currentStep < 5 && (
            <Button
              variant="outline"
              onClick={goToPreviousStep}
              disabled={loading}
            >
              <ArrowLeftIcon className="h-4 w-4 mr-2" />
              Previous
            </Button>
          )}
          {currentStep === 5 && importResult && (
            <Button
              variant="outline"
              onClick={handleReset}
            >
              Start New Import
            </Button>
          )}
        </div>

        <div className="flex space-x-3">
          {currentStep === 1 && (
            <Button
              onClick={goToNextStep}
              disabled={!selectedFile}
            >
              Next
              <ArrowRightIcon className="h-4 w-4 ml-2" />
            </Button>
          )}
          {currentStep === 2 && (
            <Button
              onClick={() => {
                goToNextStep();
                // Trigger validation after moving to step 3
                setTimeout(() => handleValidate(), 100);
              }}
              disabled={loading}
            >
              Validate Data
              <ArrowRightIcon className="h-4 w-4 ml-2" />
            </Button>
          )}
          {currentStep === 3 && validationResult && (validationResult.valid || !strictMode) && (
            <Button
              onClick={goToNextStep}
              disabled={loading}
            >
              Review
              <ArrowRightIcon className="h-4 w-4 ml-2" />
            </Button>
          )}
          {currentStep === 4 && (
            <Button
              onClick={handleImport}
              disabled={loading}
              variant="primary"
            >
              {loading ? 'Processing...' : 'Start Import'}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
};

export default DataImportWizard;

