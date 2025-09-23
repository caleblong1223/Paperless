/**
 * EL Test Interface Component
 * Electroluminescence testing for Line 2 panels with image capture and analysis
 */

import React, { useState, useEffect, useCallback } from 'react';
import { 
  CameraIcon,
  PhotoIcon,
  CheckCircleIcon,
  XCircleIcon,
  InformationCircleIcon,
  ExclamationTriangleIcon,
  EyeIcon,
  DocumentTextIcon,
  ClockIcon,
  BoltIcon
} from '@heroicons/react/24/outline';
import { Card } from '../ui/Card';
import { Button } from '../ui/Button';
import { Modal } from '../ui/Modal';
import { LoadingSpinner } from '../ui/LoadingSpinner';

export interface ELTestConfig {
  testType: 'electroluminescence';
  duration: number;
  voltage: number;
  current: number;
  imageCapture: {
    resolution: string;
    format: string;
    compression: number;
  };
  analysisCriteria: {
    minBrightness: number;
    maxDarkSpots: number;
    maxCrackLength: number;
    cellUniformity: number;
  };
}

export interface ELTestResult {
  testId: string;
  panelId: string;
  lineNumber: number;
  result: 'pass' | 'fail' | 'error';
  timestamp: string;
  operatorId: string;
  testImage: string; // Base64 encoded image
  analysisResults: {
    overallScore: number;
    brightnessScore: number;
    uniformityScore: number;
    defectCount: number;
    defects: Array<{
      type: 'crack' | 'dark_spot' | 'hot_spot' | 'discoloration';
      severity: 'low' | 'medium' | 'high';
      location: { x: number; y: number };
      size: number;
      description: string;
    }>;
    recommendations: string[];
  };
  equipmentId: string;
  calibrationStatus: boolean;
}

export interface ELTestEquipment {
  id: string;
  name: string;
  status: 'ready' | 'busy' | 'error' | 'maintenance';
  cameraStatus: 'ready' | 'error' | 'calibration_required';
  lastCalibration: string;
  nextCalibration: string;
  specifications: {
    maxResolution: string;
    supportedFormats: string[];
    voltageRange: { min: number; max: number };
    currentRange: { min: number; max: number };
  };
}

interface ELTestInterfaceProps {
  panelId: string;
  panelType: string;
  lineNumber: number;
  operatorId: string;
  onTestComplete: (result: ELTestResult) => Promise<void>;
  onCancel: () => void;
  isLoading?: boolean;
  className?: string;
}

// EL Test configuration based on panel type
const getELTestConfig = (panelType: string): ELTestConfig => {
  const configs: Record<string, ELTestConfig> = {
    '36': {
      testType: 'electroluminescence',
      duration: 30,
      voltage: 36,
      current: 1.0,
      imageCapture: {
        resolution: '2048x1536',
        format: 'PNG',
        compression: 90
      },
      analysisCriteria: {
        minBrightness: 0.7,
        maxDarkSpots: 5,
        maxCrackLength: 10,
        cellUniformity: 0.85
      }
    },
    '40': {
      testType: 'electroluminescence',
      duration: 30,
      voltage: 40,
      current: 1.0,
      imageCapture: {
        resolution: '2048x1536',
        format: 'PNG',
        compression: 90
      },
      analysisCriteria: {
        minBrightness: 0.7,
        maxDarkSpots: 5,
        maxCrackLength: 10,
        cellUniformity: 0.85
      }
    },
    '60': {
      testType: 'electroluminescence',
      duration: 45,
      voltage: 60,
      current: 1.5,
      imageCapture: {
        resolution: '2560x1920',
        format: 'PNG',
        compression: 90
      },
      analysisCriteria: {
        minBrightness: 0.75,
        maxDarkSpots: 8,
        maxCrackLength: 15,
        cellUniformity: 0.88
      }
    },
    '72': {
      testType: 'electroluminescence',
      duration: 45,
      voltage: 72,
      current: 1.5,
      imageCapture: {
        resolution: '2560x1920',
        format: 'PNG',
        compression: 90
      },
      analysisCriteria: {
        minBrightness: 0.75,
        maxDarkSpots: 8,
        maxCrackLength: 15,
        cellUniformity: 0.88
      }
    },
    '144': {
      testType: 'electroluminescence',
      duration: 60,
      voltage: 144,
      current: 2.0,
      imageCapture: {
        resolution: '3840x2880',
        format: 'PNG',
        compression: 95
      },
      analysisCriteria: {
        minBrightness: 0.8,
        maxDarkSpots: 12,
        maxCrackLength: 20,
        cellUniformity: 0.9
      }
    }
  };

  return configs[panelType] || configs['72'];
};

export default function ELTestInterface({
  panelId,
  panelType,
  lineNumber,
  operatorId,
  onTestComplete,
  onCancel,
  isLoading = false,
  className = ''
}: ELTestInterfaceProps) {
  const [testConfig] = useState<ELTestConfig>(() => getELTestConfig(panelType));
  const [equipment, setEquipment] = useState<ELTestEquipment | null>(null);
  const [testPhase, setTestPhase] = useState<'preparation' | 'capture' | 'analysis' | 'completed' | 'error'>('preparation');
  const [capturedImage, setCapturedImage] = useState<string | null>(null);
  const [analysisProgress, setAnalysisProgress] = useState(0);
  const [testResult, setTestResult] = useState<ELTestResult | null>(null);
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [showImageModal, setShowImageModal] = useState(false);
  const [showAnalysisModal, setShowAnalysisModal] = useState(false);

  // Check if this is Line 2 (EL test is only for Line 2)
  const isLine2 = lineNumber === 2;

  // Load equipment status
  const loadEquipment = useCallback(async () => {
    try {
      // TODO: Implement API call to get EL test equipment status
      // const response = await elTestService.getEquipmentStatus();
      // setEquipment(response.data);
      
      // Mock equipment status
      setEquipment({
        id: 'el-test-001',
        name: 'EL Test System Model ABC',
        status: 'ready',
        cameraStatus: 'ready',
        lastCalibration: '2024-01-10T14:00:00Z',
        nextCalibration: '2024-02-10T14:00:00Z',
        specifications: {
          maxResolution: '3840x2880',
          supportedFormats: ['PNG', 'JPEG', 'TIFF'],
          voltageRange: { min: 0, max: 200 },
          currentRange: { min: 0, max: 5 }
        }
      });
    } catch (error) {
      console.error('Error loading equipment:', error);
      setErrorMessage('Failed to load EL test equipment');
      setTestPhase('error');
    }
  }, []);

  // Capture EL image
  const captureImage = useCallback(async () => {
    if (!equipment || equipment.cameraStatus !== 'ready') {
      setErrorMessage('Camera not ready for image capture');
      return;
    }

    setTestPhase('capture');
    setErrorMessage('');

    try {
      // TODO: Implement actual image capture
      // const response = await elTestService.captureImage({
      //   panelId,
      //   voltage: testConfig.voltage,
      //   current: testConfig.current,
      //   duration: testConfig.duration,
      //   resolution: testConfig.imageCapture.resolution
      // });

      // Mock image capture with delay
      await new Promise(resolve => setTimeout(resolve, 2000));
      
      // Mock captured image (in real implementation, this would be the actual image)
      const mockImage = `data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==`;
      setCapturedImage(mockImage);
      
      // Start analysis
      setTestPhase('analysis');
      startAnalysis(mockImage);
    } catch (error) {
      console.error('Error capturing image:', error);
      setErrorMessage('Failed to capture EL image');
      setTestPhase('error');
    }
  }, [equipment, panelId, testConfig]);

  // Start image analysis
  const startAnalysis = useCallback(async (imageData: string) => {
    setAnalysisProgress(0);
    
    try {
      // Simulate analysis progress
      const progressInterval = setInterval(() => {
        setAnalysisProgress(prev => {
          const newProgress = prev + 10;
          if (newProgress >= 100) {
            clearInterval(progressInterval);
            completeAnalysis(imageData);
          }
          return newProgress;
        });
      }, 200);

      // TODO: Implement actual image analysis
      // const analysisResult = await elTestService.analyzeImage(imageData, testConfig.analysisCriteria);
      
    } catch (error) {
      console.error('Error analyzing image:', error);
      setErrorMessage('Failed to analyze EL image');
      setTestPhase('error');
    }
  }, [testConfig]);

  // Complete analysis
  const completeAnalysis = useCallback(async (imageData: string) => {
    try {
      // Mock analysis results
      const analysisResults = {
        overallScore: Math.random() * 0.3 + 0.7, // 0.7-1.0
        brightnessScore: Math.random() * 0.2 + 0.8,
        uniformityScore: Math.random() * 0.15 + 0.85,
        defectCount: Math.floor(Math.random() * 5),
        defects: [
          ...(Math.random() > 0.7 ? [{
            type: 'dark_spot' as const,
            severity: 'low' as const,
            location: { x: Math.random() * 100, y: Math.random() * 100 },
            size: Math.random() * 5 + 1,
            description: 'Minor dark spot detected'
          }] : []),
          ...(Math.random() > 0.9 ? [{
            type: 'crack' as const,
            severity: 'medium' as const,
            location: { x: Math.random() * 100, y: Math.random() * 100 },
            size: Math.random() * 10 + 5,
            description: 'Micro crack detected'
          }] : [])
        ],
        recommendations: [
          'Panel meets quality standards',
          ...(Math.random() > 0.8 ? ['Monitor for potential future issues'] : [])
        ]
      };

      const result: ELTestResult = {
        testId: `el-test-${Date.now()}`,
        panelId,
        lineNumber,
        result: analysisResults.overallScore >= 0.8 && analysisResults.defectCount <= testConfig.analysisCriteria.maxDarkSpots ? 'pass' : 'fail',
        timestamp: new Date().toISOString(),
        operatorId,
        testImage: imageData,
        analysisResults,
        equipmentId: equipment?.id || 'unknown',
        calibrationStatus: equipment?.cameraStatus === 'ready'
      };

      setTestResult(result);
      setTestPhase('completed');

      try {
        await onTestComplete(result);
      } catch (error) {
        console.error('Error saving test result:', error);
        setErrorMessage('Failed to save test result');
      }
    } catch (error) {
      console.error('Error completing analysis:', error);
      setErrorMessage('Analysis failed');
      setTestPhase('error');
    }
  }, [panelId, lineNumber, operatorId, equipment, testConfig, onTestComplete]);

  // Load equipment on mount
  useEffect(() => {
    loadEquipment();
  }, [loadEquipment]);

  // Show error if not Line 2
  if (!isLine2) {
    return (
      <div className={`space-y-6 ${className}`}>
        <Card className="p-6 text-center">
          <InformationCircleIcon className="h-12 w-12 text-blue-400 mx-auto mb-4" />
          <h3 className="text-lg font-medium text-gray-900 mb-2">EL Test Not Applicable</h3>
          <p className="text-gray-600 mb-4">
            Second EL Test is only required for Line 2 panels. This panel is from Line {lineNumber}.
          </p>
          <Button onClick={onCancel}>Close</Button>
        </Card>
      </div>
    );
  }

  // Show error if equipment not available
  if (!equipment || equipment.status !== 'ready') {
    return (
      <div className={`space-y-6 ${className}`}>
        <Card className="p-6 text-center">
          <ExclamationTriangleIcon className="h-12 w-12 text-red-400 mx-auto mb-4" />
          <h3 className="text-lg font-medium text-gray-900 mb-2">Equipment Not Available</h3>
          <p className="text-red-600 mb-4">
            {equipment ? `EL Test equipment is ${equipment.status}` : 'Failed to load equipment status'}
          </p>
          <Button onClick={onCancel}>Close</Button>
        </Card>
      </div>
    );
  }

  return (
    <div className={`space-y-6 ${className}`}>
      {/* Header */}
      <div className="text-center">
        <h2 className="text-xl font-semibold text-gray-900 mb-2">Second EL Test (Line 2)</h2>
        <p className="text-sm text-gray-600">Panel ID: {panelId} | Type: {panelType}W | Line: {lineNumber}</p>
      </div>

      {/* Test Configuration */}
      <Card className="p-4">
        <h3 className="text-lg font-medium text-gray-900 mb-3">Test Configuration</h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700">Test Voltage</label>
            <p className="text-lg font-mono">{testConfig.voltage}V</p>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700">Duration</label>
            <p className="text-lg font-mono">{testConfig.duration}s</p>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700">Image Resolution</label>
            <p className="text-lg font-mono">{testConfig.imageCapture.resolution}</p>
          </div>
        </div>
      </Card>

      {/* Equipment Status */}
      <Card className="p-4">
        <h3 className="text-lg font-medium text-gray-900 mb-3">Equipment Status</h3>
        <div className="flex items-center justify-between">
          <div>
            <p className="font-medium">{equipment.name}</p>
            <p className="text-sm text-gray-600">ID: {equipment.id}</p>
          </div>
          <div className="flex items-center space-x-2">
            <div className={`w-3 h-3 rounded-full ${
              equipment.status === 'ready' ? 'bg-green-500' :
              equipment.status === 'busy' ? 'bg-yellow-500' :
              equipment.status === 'error' ? 'bg-red-500' :
              'bg-orange-500'
            }`} />
            <span className="text-sm font-medium capitalize">
              {equipment.status.replace('_', ' ')}
            </span>
          </div>
        </div>
        
        <div className="mt-3 flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <CameraIcon className="h-4 w-4 text-gray-400" />
            <span className="text-sm text-gray-600">Camera: {equipment.cameraStatus}</span>
          </div>
          <div className="text-sm text-gray-500">
            Last Calibration: {new Date(equipment.lastCalibration).toLocaleDateString()}
          </div>
        </div>
      </Card>

      {/* Analysis Criteria */}
      <Card className="p-4">
        <h3 className="text-lg font-medium text-gray-900 mb-3">Analysis Criteria</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700">Min Brightness</label>
            <p className="text-sm font-mono">{testConfig.analysisCriteria.minBrightness}</p>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700">Max Dark Spots</label>
            <p className="text-sm font-mono">{testConfig.analysisCriteria.maxDarkSpots}</p>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700">Max Crack Length</label>
            <p className="text-sm font-mono">{testConfig.analysisCriteria.maxCrackLength}mm</p>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700">Cell Uniformity</label>
            <p className="text-sm font-mono">{testConfig.analysisCriteria.cellUniformity}</p>
          </div>
        </div>
      </Card>

      {/* Test Progress */}
      {testPhase === 'capture' && (
        <Card className="p-4">
          <h3 className="text-lg font-medium text-gray-900 mb-3">Capturing EL Image</h3>
          <div className="flex items-center space-x-3">
            <LoadingSpinner size="md" />
            <span className="text-gray-600">Applying voltage and capturing image...</span>
          </div>
        </Card>
      )}

      {testPhase === 'analysis' && (
        <Card className="p-4">
          <h3 className="text-lg font-medium text-gray-900 mb-3">Analyzing Image</h3>
          <div className="space-y-3">
            <div className="flex justify-between text-sm text-gray-600">
              <span>Analysis Progress</span>
              <span>{analysisProgress}%</span>
            </div>
            <div className="w-full bg-gray-200 rounded-full h-2">
              <div 
                className="bg-blue-600 h-2 rounded-full transition-all duration-300"
                style={{ width: `${analysisProgress}%` }}
              />
            </div>
            <div className="text-sm text-gray-600">
              {analysisProgress < 30 && 'Detecting cells...'}
              {analysisProgress >= 30 && analysisProgress < 60 && 'Analyzing brightness...'}
              {analysisProgress >= 60 && analysisProgress < 90 && 'Checking for defects...'}
              {analysisProgress >= 90 && 'Generating report...'}
            </div>
          </div>
        </Card>
      )}

      {/* Captured Image */}
      {capturedImage && (
        <Card className="p-4">
          <h3 className="text-lg font-medium text-gray-900 mb-3">Captured EL Image</h3>
          <div className="relative">
            <img 
              src={capturedImage} 
              alt="EL Test Image" 
              className="w-full h-64 object-cover rounded-lg border border-gray-200"
            />
            <Button
              size="sm"
              className="absolute top-2 right-2"
              onClick={() => setShowImageModal(true)}
            >
              <EyeIcon className="h-4 w-4 mr-1" />
              View Full Size
            </Button>
          </div>
        </Card>
      )}

      {/* Test Result */}
      {testPhase === 'completed' && testResult && (
        <Card className="p-4">
          <h3 className="text-lg font-medium text-gray-900 mb-3">Test Result</h3>
          <div className="space-y-4">
            <div className="flex items-center space-x-2">
              {testResult.result === 'pass' ? (
                <CheckCircleIcon className="h-6 w-6 text-green-600" />
              ) : (
                <XCircleIcon className="h-6 w-6 text-red-600" />
              )}
              <span className={`text-lg font-medium ${
                testResult.result === 'pass' ? 'text-green-600' : 'text-red-600'
              }`}>
                {testResult.result.toUpperCase()}
              </span>
            </div>
            
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
              <div>
                <label className="block text-gray-600">Overall Score</label>
                <p className="font-mono text-lg">
                  {(testResult.analysisResults.overallScore * 100).toFixed(1)}%
                </p>
              </div>
              <div>
                <label className="block text-gray-600">Defect Count</label>
                <p className="font-mono text-lg">{testResult.analysisResults.defectCount}</p>
              </div>
              <div>
                <label className="block text-gray-600">Uniformity Score</label>
                <p className="font-mono text-lg">
                  {(testResult.analysisResults.uniformityScore * 100).toFixed(1)}%
                </p>
              </div>
            </div>

            {testResult.analysisResults.defects.length > 0 && (
              <div className="mt-4">
                <h4 className="font-medium text-gray-900 mb-2">Detected Defects</h4>
                <div className="space-y-2">
                  {testResult.analysisResults.defects.map((defect, index) => (
                    <div key={index} className="flex items-center space-x-2 text-sm">
                      <div className={`w-2 h-2 rounded-full ${
                        defect.severity === 'low' ? 'bg-green-500' :
                        defect.severity === 'medium' ? 'bg-yellow-500' :
                        'bg-red-500'
                      }`} />
                      <span className="capitalize">{defect.type.replace('_', ' ')}</span>
                      <span className="text-gray-500">- {defect.description}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <Button
              variant="outline"
              size="sm"
              onClick={() => setShowAnalysisModal(true)}
            >
              <DocumentTextIcon className="h-4 w-4 mr-1" />
              View Detailed Analysis
            </Button>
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
        
        {testPhase === 'preparation' && (
          <Button 
            onClick={captureImage}
            disabled={!equipment || equipment.status !== 'ready' || isLoading}
            className="min-w-[120px]"
          >
            {isLoading ? <LoadingSpinner size="sm" /> : 'Start EL Test'}
          </Button>
        )}
        
        {testPhase === 'completed' && (
          <Button onClick={onCancel}>
            Close
          </Button>
        )}
      </div>

      {/* Image Modal */}
      <Modal
        isOpen={showImageModal}
        onClose={() => setShowImageModal(false)}
        title="EL Test Image - Full Size"
        size="xl"
      >
        {capturedImage && (
          <div className="text-center">
            <img 
              src={capturedImage} 
              alt="EL Test Image Full Size" 
              className="max-w-full h-auto rounded-lg"
            />
          </div>
        )}
      </Modal>

      {/* Analysis Modal */}
      <Modal
        isOpen={showAnalysisModal}
        onClose={() => setShowAnalysisModal(false)}
        title="Detailed Analysis Results"
        size="lg"
      >
        {testResult && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700">Overall Score</label>
                <p className="text-2xl font-mono text-blue-600">
                  {(testResult.analysisResults.overallScore * 100).toFixed(1)}%
                </p>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700">Brightness Score</label>
                <p className="text-2xl font-mono text-green-600">
                  {(testResult.analysisResults.brightnessScore * 100).toFixed(1)}%
                </p>
              </div>
            </div>
            
            <div>
              <h4 className="font-medium text-gray-900 mb-2">Recommendations</h4>
              <ul className="list-disc list-inside space-y-1 text-sm text-gray-700">
                {testResult.analysisResults.recommendations.map((rec, index) => (
                  <li key={index}>{rec}</li>
                ))}
              </ul>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
