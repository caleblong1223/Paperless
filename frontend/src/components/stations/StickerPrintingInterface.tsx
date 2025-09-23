/**
 * Sticker Printing Interface Component
 * Professional sticker printing system with Zebra ZT410 integration
 */

import React, { useState, useEffect, useCallback } from 'react';
import { 
  PrinterIcon,
  CheckCircleIcon,
  XCircleIcon,
  ExclamationTriangleIcon,
  InformationCircleIcon,
  DocumentTextIcon,
  ClockIcon,
  WrenchScrewdriverIcon,
  ArrowPathIcon,
  EyeIcon,
  QrCodeIcon,
  CpuChipIcon
} from '@heroicons/react/24/outline';
import { Card } from '../ui/Card';
import { Button } from '../ui/Button';
import { Modal } from '../ui/Modal';
import { LoadingSpinner } from '../ui/LoadingSpinner';

export interface StickerTemplate {
  id: string;
  name: string;
  panelType: string;
  version: string;
  layout: {
    width: number;
    height: number;
    orientation: 'portrait' | 'landscape';
  };
  elements: Array<{
    id: string;
    type: 'text' | 'barcode' | 'qr_code' | 'image' | 'line' | 'rectangle';
    position: { x: number; y: number };
    size: { width: number; height: number };
    properties: any;
  }>;
}

export interface PrintJob {
  jobId: string;
  panelId: string;
  templateId: string;
  status: 'pending' | 'printing' | 'completed' | 'failed' | 'cancelled';
  priority: 'low' | 'normal' | 'high' | 'urgent';
  createdAt: string;
  startedAt?: string;
  completedAt?: string;
  errorMessage?: string;
  retryCount: number;
  maxRetries: number;
  printData: {
    panelInfo: {
      barcode: string;
      panelType: string;
      wattage: number;
      vmp: number;
      imp: number;
      testResults: any;
      qualityScore: number;
      inspectionDate: string;
      operatorId: string;
    };
    customFields?: Record<string, string>;
  };
}

export interface PrinterStatus {
  id: string;
  name: string;
  model: string;
  ipAddress: string;
  status: 'online' | 'offline' | 'error' | 'maintenance' | 'paper_out' | 'ribbon_out';
  lastSeen: string;
  printQueue: {
    pending: number;
    printing: number;
    completed: number;
    failed: number;
  };
  supplies: {
    paperLevel: 'high' | 'medium' | 'low' | 'empty';
    ribbonLevel: 'high' | 'medium' | 'low' | 'empty';
    estimatedRemaining: string;
  };
  capabilities: {
    maxWidth: number;
    maxHeight: number;
    supportedFormats: string[];
    barcodeTypes: string[];
  };
}

export interface PrintResult {
  jobId: string;
  status: 'success' | 'failed' | 'partial';
  printTime: number;
  qualityScore: number;
  verificationResult: {
    barcodeReadable: boolean;
    textLegible: boolean;
    alignment: 'good' | 'acceptable' | 'poor';
    overallQuality: 'excellent' | 'good' | 'acceptable' | 'poor';
  };
  errorDetails?: string;
  reprintRequired: boolean;
}

interface StickerPrintingInterfaceProps {
  panelId: string;
  panelData: any;
  onPrintComplete: (result: PrintResult) => Promise<void>;
  onCancel: () => void;
  isLoading?: boolean;
  className?: string;
}

// Default sticker templates based on panel type
const getStickerTemplate = (panelType: string): StickerTemplate => {
  const templates: Record<string, StickerTemplate> = {
    '36': {
      id: 'template-36',
      name: '36W Panel Sticker',
      panelType: '36',
      version: '1.2',
      layout: {
        width: 100,
        height: 60,
        orientation: 'landscape'
      },
      elements: [
        {
          id: 'panel-barcode',
          type: 'barcode',
          position: { x: 5, y: 5 },
          size: { width: 90, height: 20 },
          properties: {
            barcodeType: 'CODE128',
            data: '{{panelBarcode}}',
            fontSize: 12
          }
        },
        {
          id: 'panel-type',
          type: 'text',
          position: { x: 5, y: 30 },
          size: { width: 45, height: 10 },
          properties: {
            text: '{{panelType}}W Panel',
            fontSize: 14,
            fontWeight: 'bold'
          }
        },
        {
          id: 'wattage',
          type: 'text',
          position: { x: 55, y: 30 },
          size: { width: 40, height: 10 },
          properties: {
            text: '{{wattage}}W',
            fontSize: 14,
            fontWeight: 'bold'
          }
        },
        {
          id: 'quality-score',
          type: 'text',
          position: { x: 5, y: 45 },
          size: { width: 90, height: 10 },
          properties: {
            text: 'Quality: {{qualityScore}}%',
            fontSize: 10,
            color: '{{qualityColor}}'
          }
        }
      ]
    },
    '72': {
      id: 'template-72',
      name: '72W Panel Sticker',
      panelType: '72',
      version: '1.3',
      layout: {
        width: 100,
        height: 70,
        orientation: 'landscape'
      },
      elements: [
        {
          id: 'panel-barcode',
          type: 'barcode',
          position: { x: 5, y: 5 },
          size: { width: 90, height: 20 },
          properties: {
            barcodeType: 'CODE128',
            data: '{{panelBarcode}}',
            fontSize: 12
          }
        },
        {
          id: 'panel-type',
          type: 'text',
          position: { x: 5, y: 30 },
          size: { width: 45, height: 10 },
          properties: {
            text: '{{panelType}}W Panel',
            fontSize: 14,
            fontWeight: 'bold'
          }
        },
        {
          id: 'wattage',
          type: 'text',
          position: { x: 55, y: 30 },
          size: { width: 40, height: 10 },
          properties: {
            text: '{{wattage}}W',
            fontSize: 14,
            fontWeight: 'bold'
          }
        },
        {
          id: 'performance-data',
          type: 'text',
          position: { x: 5, y: 45 },
          size: { width: 90, height: 10 },
          properties: {
            text: 'Vmp: {{vmp}}V  Imp: {{imp}}A',
            fontSize: 10
          }
        },
        {
          id: 'quality-score',
          type: 'text',
          position: { x: 5, y: 60 },
          size: { width: 90, height: 10 },
          properties: {
            text: 'Quality: {{qualityScore}}%',
            fontSize: 10,
            color: '{{qualityColor}}'
          }
        }
      ]
    },
    '144': {
      id: 'template-144',
      name: '144W Panel Sticker',
      panelType: '144',
      version: '1.4',
      layout: {
        width: 100,
        height: 80,
        orientation: 'landscape'
      },
      elements: [
        {
          id: 'panel-barcode',
          type: 'barcode',
          position: { x: 5, y: 5 },
          size: { width: 90, height: 20 },
          properties: {
            barcodeType: 'CODE128',
            data: '{{panelBarcode}}',
            fontSize: 12
          }
        },
        {
          id: 'qr-code',
          type: 'qr_code',
          position: { x: 75, y: 30 },
          size: { width: 20, height: 20 },
          properties: {
            data: '{{panelBarcode}}',
            errorCorrectionLevel: 'M'
          }
        },
        {
          id: 'panel-type',
          type: 'text',
          position: { x: 5, y: 30 },
          size: { width: 65, height: 10 },
          properties: {
            text: '{{panelType}}W Panel',
            fontSize: 14,
            fontWeight: 'bold'
          }
        },
        {
          id: 'wattage',
          type: 'text',
          position: { x: 5, y: 45 },
          size: { width: 45, height: 10 },
          properties: {
            text: '{{wattage}}W',
            fontSize: 14,
            fontWeight: 'bold'
          }
        },
        {
          id: 'performance-data',
          type: 'text',
          position: { x: 5, y: 60 },
          size: { width: 90, height: 10 },
          properties: {
            text: 'Vmp: {{vmp}}V  Imp: {{imp}}A',
            fontSize: 10
          }
        },
        {
          id: 'quality-score',
          type: 'text',
          position: { x: 5, y: 75 },
          size: { width: 90, height: 10 },
          properties: {
            text: 'Quality: {{qualityScore}}%',
            fontSize: 10,
            color: '{{qualityColor}}'
          }
        }
      ]
    }
  };

  return templates[panelType] || templates['72'];
};

export default function StickerPrintingInterface({
  panelId,
  panelData,
  onPrintComplete,
  onCancel,
  isLoading = false,
  className = ''
}: StickerPrintingInterfaceProps) {
  const [template] = useState<StickerTemplate>(() => getStickerTemplate(panelData?.panelType || '72'));
  const [printerStatus, setPrinterStatus] = useState<PrinterStatus | null>(null);
  const [printJob, setPrintJob] = useState<PrintJob | null>(null);
  const [printProgress, setPrintProgress] = useState(0);
  const [printResult, setPrintResult] = useState<PrintResult | null>(null);
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [showPreview, setShowPreview] = useState(false);
  const [showPrinterStatus, setShowPrinterStatus] = useState(false);

  // Load printer status
  const loadPrinterStatus = useCallback(async () => {
    try {
      // TODO: Implement API call to get printer status
      // const response = await stickerPrintingService.getPrinterStatus();
      // setPrinterStatus(response.data);
      
      // Mock printer status
      setPrinterStatus({
        id: 'zebra-zt410-001',
        name: 'Zebra ZT410 Station 4',
        model: 'ZT410-203dpi',
        ipAddress: '192.168.1.100',
        status: 'online',
        lastSeen: new Date().toISOString(),
        printQueue: {
          pending: 2,
          printing: 0,
          completed: 45,
          failed: 1
        },
        supplies: {
          paperLevel: 'high',
          ribbonLevel: 'medium',
          estimatedRemaining: '500 labels'
        },
        capabilities: {
          maxWidth: 104,
          maxHeight: 168,
          supportedFormats: ['ZPL', 'EPL'],
          barcodeTypes: ['CODE128', 'QR_CODE', 'DATAMATRIX', 'PDF417']
        }
      });
    } catch (error) {
      console.error('Error loading printer status:', error);
      setErrorMessage('Failed to load printer status');
    }
  }, []);

  // Generate print preview
  const generatePreview = useCallback(() => {
    // TODO: Implement actual preview generation
    // This would render the sticker template with actual data
    return {
      width: template.layout.width,
      height: template.layout.height,
      elements: template.elements.map(element => ({
        ...element,
        // Replace template variables with actual data
        properties: {
          ...element.properties,
          // Replace {{variable}} with actual values
        }
      }))
    };
  }, [template, panelData]);

  // Start print job
  const startPrintJob = useCallback(async () => {
    if (!printerStatus || printerStatus.status !== 'online') {
      setErrorMessage('Printer is not available');
      return;
    }

    const jobId = `print-${Date.now()}`;
    const newPrintJob: PrintJob = {
      jobId,
      panelId,
      templateId: template.id,
      status: 'pending',
      priority: 'normal',
      createdAt: new Date().toISOString(),
      retryCount: 0,
      maxRetries: 3,
      printData: {
        panelInfo: {
          barcode: panelData?.barcode || panelId,
          panelType: panelData?.panelType || '72',
          wattage: panelData?.wattage || 0,
          vmp: panelData?.vmp || 0,
          imp: panelData?.imp || 0,
          testResults: panelData?.testResults || {},
          qualityScore: panelData?.qualityScore || 0,
          inspectionDate: new Date().toISOString(),
          operatorId: panelData?.operatorId || 'unknown'
        }
      }
    };

    setPrintJob(newPrintJob);
    setPrintProgress(0);
    setErrorMessage('');

    try {
      // Simulate print job progression
      setPrintJob(prev => prev ? { ...prev, status: 'printing', startedAt: new Date().toISOString() } : null);
      
      const progressInterval = setInterval(() => {
        setPrintProgress(prev => {
          const newProgress = prev + 10;
          if (newProgress >= 100) {
            clearInterval(progressInterval);
            completePrintJob(jobId);
          }
          return newProgress;
        });
      }, 200);

      // TODO: Implement actual print job submission
      // await stickerPrintingService.submitPrintJob(newPrintJob);

    } catch (error) {
      console.error('Error starting print job:', error);
      setErrorMessage('Failed to start print job');
      setPrintJob(prev => prev ? { ...prev, status: 'failed', errorMessage: 'Print job failed' } : null);
    }
  }, [printerStatus, template, panelData, panelId]);

  // Complete print job
  const completePrintJob = useCallback(async (jobId: string) => {
    const result: PrintResult = {
      jobId,
      status: 'success',
      printTime: 2.5,
      qualityScore: 95,
      verificationResult: {
        barcodeReadable: true,
        textLegible: true,
        alignment: 'good',
        overallQuality: 'excellent'
      },
      reprintRequired: false
    };

    setPrintResult(result);
    setPrintJob(prev => prev ? { ...prev, status: 'completed', completedAt: new Date().toISOString() } : null);

    try {
      await onPrintComplete(result);
    } catch (error) {
      console.error('Error completing print job:', error);
      setErrorMessage('Failed to save print result');
    }
  }, [onPrintComplete]);

  // Retry print job
  const retryPrintJob = useCallback(async () => {
    if (!printJob) return;

    if (printJob.retryCount >= printJob.maxRetries) {
      setErrorMessage('Maximum retry attempts reached');
      return;
    }

    setPrintJob(prev => prev ? { ...prev, retryCount: prev.retryCount + 1, status: 'pending' } : null);
    setPrintProgress(0);
    setErrorMessage('');
    
    // Retry the print job
    setTimeout(() => startPrintJob(), 1000);
  }, [printJob, startPrintJob]);

  // Load printer status on mount
  useEffect(() => {
    loadPrinterStatus();
  }, [loadPrinterStatus]);

  const canPrint = printerStatus?.status === 'online' && printerStatus.supplies.paperLevel !== 'empty' && printerStatus.supplies.ribbonLevel !== 'empty';
  const preview = generatePreview();

  return (
    <div className={`space-y-6 ${className}`}>
      {/* Header */}
      <div className="text-center">
        <h2 className="text-xl font-semibold text-gray-900 mb-2">Sticker Printing</h2>
        <p className="text-sm text-gray-600">Panel ID: {panelId} | Type: {panelData?.panelType || '72'}W</p>
      </div>

      {/* Printer Status */}
      {printerStatus && (
        <Card className="p-4">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-lg font-medium text-gray-900">Printer Status</h3>
            <Button
              size="sm"
              variant="outline"
              onClick={() => setShowPrinterStatus(true)}
            >
              <InformationCircleIcon className="h-4 w-4 mr-1" />
              Details
            </Button>
          </div>
          
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <div className="flex items-center space-x-2">
                <div className={`w-3 h-3 rounded-full ${
                  printerStatus.status === 'online' ? 'bg-green-500' :
                  printerStatus.status === 'offline' ? 'bg-red-500' :
                  printerStatus.status === 'error' ? 'bg-red-500' :
                  printerStatus.status === 'maintenance' ? 'bg-yellow-500' :
                  'bg-orange-500'
                }`} />
                <span className="text-sm font-medium">{printerStatus.name}</span>
              </div>
              <p className="text-xs text-gray-500 mt-1">{printerStatus.model}</p>
            </div>
            
            <div>
              <div className="text-sm text-gray-600">Paper Level</div>
              <div className={`text-sm font-medium ${
                printerStatus.supplies.paperLevel === 'high' ? 'text-green-600' :
                printerStatus.supplies.paperLevel === 'medium' ? 'text-yellow-600' :
                printerStatus.supplies.paperLevel === 'low' ? 'text-orange-600' :
                'text-red-600'
              }`}>
                {printerStatus.supplies.paperLevel.toUpperCase()}
              </div>
            </div>
            
            <div>
              <div className="text-sm text-gray-600">Ribbon Level</div>
              <div className={`text-sm font-medium ${
                printerStatus.supplies.ribbonLevel === 'high' ? 'text-green-600' :
                printerStatus.supplies.ribbonLevel === 'medium' ? 'text-yellow-600' :
                printerStatus.supplies.ribbonLevel === 'low' ? 'text-orange-600' :
                'text-red-600'
              }`}>
                {printerStatus.supplies.ribbonLevel.toUpperCase()}
              </div>
            </div>
          </div>

          {!canPrint && (
            <div className="mt-3 p-3 bg-red-50 border border-red-200 rounded-md">
              <div className="flex items-center space-x-2">
                <ExclamationTriangleIcon className="h-5 w-5 text-red-600" />
                <span className="text-sm text-red-800">
                  {printerStatus.supplies.paperLevel === 'empty' && 'Paper is empty'}
                  {printerStatus.supplies.ribbonLevel === 'empty' && 'Ribbon is empty'}
                  {printerStatus.status !== 'online' && 'Printer is offline'}
                </span>
              </div>
            </div>
          )}
        </Card>
      )}

      {/* Sticker Template */}
      <Card className="p-4">
        <h3 className="text-lg font-medium text-gray-900 mb-3">Sticker Template</h3>
        <div className="flex items-center justify-between">
          <div>
            <p className="font-medium">{template.name}</p>
            <p className="text-sm text-gray-600">Version {template.version}</p>
          </div>
          <Button
            size="sm"
            variant="outline"
            onClick={() => setShowPreview(true)}
          >
            <EyeIcon className="h-4 w-4 mr-1" />
            Preview
          </Button>
        </div>
      </Card>

      {/* Print Progress */}
      {printJob && printJob.status === 'printing' && (
        <Card className="p-4">
          <h3 className="text-lg font-medium text-gray-900 mb-3">Printing in Progress</h3>
          <div className="space-y-3">
            <div className="flex justify-between text-sm text-gray-600">
              <span>Print Progress</span>
              <span>{printProgress}%</span>
            </div>
            <div className="w-full bg-gray-200 rounded-full h-2">
              <div 
                className="bg-blue-600 h-2 rounded-full transition-all duration-300"
                style={{ width: `${printProgress}%` }}
              />
            </div>
            <div className="flex items-center space-x-2">
              <LoadingSpinner size="sm" />
              <span className="text-sm text-gray-600">Printing sticker...</span>
            </div>
          </div>
        </Card>
      )}

      {/* Print Result */}
      {printResult && (
        <Card className="p-4">
          <h3 className="text-lg font-medium text-gray-900 mb-3">Print Result</h3>
          <div className="space-y-3">
            <div className="flex items-center space-x-2">
              {printResult.status === 'success' ? (
                <CheckCircleIcon className="h-6 w-6 text-green-600" />
              ) : (
                <XCircleIcon className="h-6 w-6 text-red-600" />
              )}
              <span className={`text-lg font-medium ${
                printResult.status === 'success' ? 'text-green-600' : 'text-red-600'
              }`}>
                {printResult.status.toUpperCase()}
              </span>
            </div>
            
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
              <div>
                <label className="block text-gray-600">Print Time</label>
                <p className="font-mono">{printResult.printTime}s</p>
              </div>
              <div>
                <label className="block text-gray-600">Quality Score</label>
                <p className="font-mono">{printResult.qualityScore}%</p>
              </div>
              <div>
                <label className="block text-gray-600">Barcode Readable</label>
                <p className="font-mono">{printResult.verificationResult.barcodeReadable ? 'Yes' : 'No'}</p>
              </div>
              <div>
                <label className="block text-gray-600">Overall Quality</label>
                <p className="font-mono capitalize">{printResult.verificationResult.overallQuality}</p>
              </div>
            </div>

            {printResult.reprintRequired && (
              <div className="mt-3 p-3 bg-yellow-50 border border-yellow-200 rounded-md">
                <div className="flex items-center space-x-2">
                  <ExclamationTriangleIcon className="h-5 w-5 text-yellow-600" />
                  <span className="text-sm text-yellow-800">Reprint recommended due to quality issues</span>
                </div>
              </div>
            )}
          </div>
        </Card>
      )}

      {/* Error Display */}
      {errorMessage && (
        <Card className="p-4 bg-red-50 border-red-200">
          <div className="flex items-center space-x-2">
            <ExclamationTriangleIcon className="h-5 w-5 text-red-600" />
            <span className="text-red-800">{errorMessage}</span>
          </div>
        </Card>
      )}

      {/* Action Buttons */}
      <div className="flex justify-end space-x-3">
        <Button variant="outline" onClick={onCancel} disabled={isLoading}>
          Cancel
        </Button>
        
        {!printJob && (
          <Button 
            onClick={startPrintJob}
            disabled={!canPrint || isLoading}
            className="min-w-[120px]"
          >
            {isLoading ? <LoadingSpinner size="sm" /> : 'Print Sticker'}
          </Button>
        )}
        
        {printJob && printJob.status === 'failed' && (
          <Button 
            onClick={retryPrintJob}
            disabled={printJob.retryCount >= printJob.maxRetries || isLoading}
            className="min-w-[120px]"
          >
            <ArrowPathIcon className="h-4 w-4 mr-1" />
            Retry Print
          </Button>
        )}
        
        {printResult && (
          <Button onClick={onCancel}>
            Close
          </Button>
        )}
      </div>

      {/* Preview Modal */}
      <Modal
        isOpen={showPreview}
        onClose={() => setShowPreview(false)}
        title="Sticker Preview"
        size="md"
      >
        <div className="space-y-4">
          <div className="text-center">
            <div 
              className="mx-auto border-2 border-gray-300 bg-white shadow-lg"
              style={{ 
                width: `${template.layout.width * 2}px`, 
                height: `${template.layout.height * 2}px` 
              }}
            >
              {/* Mock sticker preview */}
              <div className="p-2 h-full flex flex-col justify-between">
                <div className="text-center">
                  <div className="text-xs font-mono bg-gray-100 p-1 mb-1">
                    {panelData?.barcode || panelId}
                  </div>
                  <div className="text-sm font-bold">
                    {panelData?.panelType || '72'}W Panel
                  </div>
                  <div className="text-sm font-bold">
                    {panelData?.wattage || 0}W
                  </div>
                  <div className="text-xs">
                    Vmp: {panelData?.vmp || 0}V  Imp: {panelData?.imp || 0}A
                  </div>
                  <div className="text-xs">
                    Quality: {panelData?.qualityScore || 0}%
                  </div>
                </div>
              </div>
            </div>
            <p className="text-xs text-gray-500 mt-2">
              Actual size: {template.layout.width}mm × {template.layout.height}mm
            </p>
          </div>
        </div>
      </Modal>

      {/* Printer Status Modal */}
      <Modal
        isOpen={showPrinterStatus}
        onClose={() => setShowPrinterStatus(false)}
        title="Printer Details"
        size="lg"
      >
        {printerStatus && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700">Model</label>
                <p className="text-sm">{printerStatus.model}</p>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700">IP Address</label>
                <p className="text-sm font-mono">{printerStatus.ipAddress}</p>
              </div>
            </div>
            
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Print Queue</label>
              <div className="grid grid-cols-4 gap-2">
                <div className="text-center p-2 bg-blue-50 rounded">
                  <div className="text-lg font-bold text-blue-600">{printerStatus.printQueue.pending}</div>
                  <div className="text-xs text-gray-600">Pending</div>
                </div>
                <div className="text-center p-2 bg-yellow-50 rounded">
                  <div className="text-lg font-bold text-yellow-600">{printerStatus.printQueue.printing}</div>
                  <div className="text-xs text-gray-600">Printing</div>
                </div>
                <div className="text-center p-2 bg-green-50 rounded">
                  <div className="text-lg font-bold text-green-600">{printerStatus.printQueue.completed}</div>
                  <div className="text-xs text-gray-600">Completed</div>
                </div>
                <div className="text-center p-2 bg-red-50 rounded">
                  <div className="text-lg font-bold text-red-600">{printerStatus.printQueue.failed}</div>
                  <div className="text-xs text-gray-600">Failed</div>
                </div>
              </div>
            </div>
            
            <div>
              <label className="block text-sm font-medium text-gray-700">Supplies</label>
              <div className="mt-1 space-y-1">
                <div className="flex justify-between text-sm">
                  <span>Paper Level:</span>
                  <span className="capitalize">{printerStatus.supplies.paperLevel}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span>Ribbon Level:</span>
                  <span className="capitalize">{printerStatus.supplies.ribbonLevel}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span>Estimated Remaining:</span>
                  <span>{printerStatus.supplies.estimatedRemaining}</span>
                </div>
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
