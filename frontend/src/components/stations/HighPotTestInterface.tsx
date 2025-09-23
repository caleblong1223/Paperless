/**
 * High Pot Test Interface Component
 * Comprehensive high voltage testing system with safety protocols and equipment integration
 */

import React, { useState, useEffect, useCallback } from 'react';
import { 
  BoltIcon,
  ExclamationTriangleIcon,
  CheckCircleIcon,
  XCircleIcon,
  InformationCircleIcon,
  ClockIcon,
  ShieldCheckIcon,
  WrenchScrewdriverIcon,
  PlayIcon,
  StopIcon,
  DocumentCheckIcon
} from '@heroicons/react/24/outline';
import { Card } from '../ui/Card';
import { Button } from '../ui/Button';
import { Modal } from '../ui/Modal';
import { LoadingSpinner } from '../ui/LoadingSpinner';

export interface HighPotTestConfig {
  voltage: number;
  duration: number;
  currentLimit: number;
  rampTime: number;
  safetyChecks: string[];
}

export interface HighPotTestResult {
  testId: string;
  voltage: number;
  current: number;
  duration: number;
  result: 'pass' | 'fail' | 'error';
  timestamp: string;
  operatorId: string;
  equipmentId: string;
  safetyChecks: boolean[];
  errorMessage?: string;
}

export interface EquipmentStatus {
  id: string;
  name: string;
  status: 'ready' | 'busy' | 'error' | 'calibration_required';
  lastCalibration: string;
  nextCalibration: string;
  voltageRange: { min: number; max: number };
  currentRange: { min: number; max: number };
}

interface HighPotTestInterfaceProps {
  panelId: string;
  panelType: string;
  operatorId: string;
  onTestComplete: (result: HighPotTestResult) => Promise<void>;
  onCancel: () => void;
  isLoading?: boolean;
  className?: string;
}

// Default test configurations based on panel type
const getTestConfig = (panelType: string): HighPotTestConfig => {
  const configs: Record<string, HighPotTestConfig> = {
    '36': {
      voltage: 1000,
      duration: 60,
      currentLimit: 1.0,
      rampTime: 10,
      safetyChecks: [
        'Equipment calibration verified',
        'Safety barriers in place',
        'Operator training confirmed',
        'Test area cleared',
        'Emergency stop accessible'
      ]
    },
    '40': {
      voltage: 1000,
      duration: 60,
      currentLimit: 1.0,
      rampTime: 10,
      safetyChecks: [
        'Equipment calibration verified',
        'Safety barriers in place',
        'Operator training confirmed',
        'Test area cleared',
        'Emergency stop accessible'
      ]
    },
    '60': {
      voltage: 1500,
      duration: 60,
      currentLimit: 1.5,
      rampTime: 15,
      safetyChecks: [
        'Equipment calibration verified',
        'Safety barriers in place',
        'Operator training confirmed',
        'Test area cleared',
        'Emergency stop accessible',
        'High voltage warning active'
      ]
    },
    '72': {
      voltage: 1500,
      duration: 60,
      currentLimit: 1.5,
      rampTime: 15,
      safetyChecks: [
        'Equipment calibration verified',
        'Safety barriers in place',
        'Operator training confirmed',
        'Test area cleared',
        'Emergency stop accessible',
        'High voltage warning active'
      ]
    },
    '144': {
      voltage: 2000,
      duration: 90,
      currentLimit: 2.0,
      rampTime: 20,
      safetyChecks: [
        'Equipment calibration verified',
        'Safety barriers in place',
        'Operator training confirmed',
        'Test area cleared',
        'Emergency stop accessible',
        'High voltage warning active',
        'Dual operator confirmation required'
      ]
    }
  };

  return configs[panelType] || configs['72'];
};

export default function HighPotTestInterface({
  panelId,
  panelType,
  operatorId,
  onTestComplete,
  onCancel,
  isLoading = false,
  className = ''
}: HighPotTestInterfaceProps) {
  const [testConfig] = useState<HighPotTestConfig>(() => getTestConfig(panelType));
  const [equipmentStatus, setEquipmentStatus] = useState<EquipmentStatus | null>(null);
  const [safetyChecks, setSafetyChecks] = useState<boolean[]>(new Array(testConfig.safetyChecks.length).fill(false));
  const [testPhase, setTestPhase] = useState<'preparation' | 'safety_check' | 'running' | 'completed' | 'error'>('preparation');
  const [testProgress, setTestProgress] = useState(0);
  const [currentVoltage, setCurrentVoltage] = useState(0);
  const [currentCurrent, setCurrentCurrent] = useState(0);
  const [testStartTime, setTestStartTime] = useState<Date | null>(null);
  const [testResult, setTestResult] = useState<HighPotTestResult | null>(null);
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [showSafetyModal, setShowSafetyModal] = useState(false);
  const [showCalibrationModal, setShowCalibrationModal] = useState(false);

  // Load equipment status
  const loadEquipmentStatus = useCallback(async () => {
    try {
      // TODO: Implement API call to get equipment status
      // const response = await highPotService.getEquipmentStatus();
      // setEquipmentStatus(response.data);
      
      // Mock equipment status
      setEquipmentStatus({
        id: 'hipot-001',
        name: 'High Pot Tester Model XYZ',
        status: 'ready',
        lastCalibration: '2024-01-15T10:00:00Z',
        nextCalibration: '2024-02-15T10:00:00Z',
        voltageRange: { min: 0, max: 5000 },
        currentRange: { min: 0, max: 10 }
      });
    } catch (error) {
      console.error('Error loading equipment status:', error);
      setErrorMessage('Failed to load equipment status');
      setTestPhase('error');
    }
  }, []);

  // Check if all safety checks are completed
  const allSafetyChecksComplete = safetyChecks.every(check => check);

  // Start the test
  const startTest = useCallback(async () => {
    if (!allSafetyChecksComplete || !equipmentStatus || equipmentStatus.status !== 'ready') {
      return;
    }

    setTestPhase('running');
    setTestProgress(0);
    setCurrentVoltage(0);
    setCurrentCurrent(0);
    setTestStartTime(new Date());
    setErrorMessage('');

    try {
      // Simulate test progression
      const testInterval = setInterval(() => {
        setTestProgress(prev => {
          const newProgress = prev + 2;
          
          // Simulate voltage ramp
          if (newProgress <= (testConfig.rampTime / testConfig.duration) * 100) {
            const rampProgress = newProgress / ((testConfig.rampTime / testConfig.duration) * 100);
            setCurrentVoltage(testConfig.voltage * rampProgress);
          } else {
            setCurrentVoltage(testConfig.voltage);
          }
          
          // Simulate current measurement
          setCurrentCurrent(Math.random() * testConfig.currentLimit * 0.5);
          
          if (newProgress >= 100) {
            clearInterval(testInterval);
            completeTest();
          }
          
          return newProgress;
        });
      }, 200);

      // Store interval for cleanup
      return () => clearInterval(testInterval);
    } catch (error) {
      console.error('Error during test:', error);
      setErrorMessage('Test failed: ' + (error as Error).message);
      setTestPhase('error');
    }
  }, [allSafetyChecksComplete, equipmentStatus, testConfig]);

  // Complete the test
  const completeTest = useCallback(async () => {
    const testDuration = testStartTime ? Date.now() - testStartTime.getTime() : testConfig.duration * 1000;
    
    const result: HighPotTestResult = {
      testId: `hipot-${Date.now()}`,
      voltage: currentVoltage,
      current: currentCurrent,
      duration: Math.floor(testDuration / 1000),
      result: currentCurrent < testConfig.currentLimit ? 'pass' : 'fail',
      timestamp: new Date().toISOString(),
      operatorId,
      equipmentId: equipmentStatus?.id || 'unknown',
      safetyChecks
    };

    setTestResult(result);
    setTestPhase('completed');

    try {
      await onTestComplete(result);
    } catch (error) {
      console.error('Error saving test result:', error);
      setErrorMessage('Failed to save test result');
    }
  }, [testStartTime, currentVoltage, currentCurrent, testConfig, operatorId, equipmentStatus, safetyChecks, onTestComplete]);

  // Handle safety check toggle
  const toggleSafetyCheck = useCallback((index: number) => {
    setSafetyChecks(prev => {
      const newChecks = [...prev];
      newChecks[index] = !newChecks[index];
      return newChecks;
    });
  }, []);

  // Handle calibration request
  const requestCalibration = useCallback(async () => {
    try {
      // TODO: Implement calibration request
      console.log('Calibration requested for equipment:', equipmentStatus?.id);
      setShowCalibrationModal(false);
    } catch (error) {
      console.error('Error requesting calibration:', error);
    }
  }, [equipmentStatus]);

  // Load equipment status on mount
  useEffect(() => {
    loadEquipmentStatus();
  }, [loadEquipmentStatus]);

  // Show safety modal if not all checks are complete
  useEffect(() => {
    if (testPhase === 'safety_check' && !allSafetyChecksComplete) {
      setShowSafetyModal(true);
    }
  }, [testPhase, allSafetyChecksComplete]);

  const canStartTest = allSafetyChecksComplete && equipmentStatus?.status === 'ready';

  return (
    <div className={`space-y-6 ${className}`}>
      {/* Header */}
      <div className="text-center">
        <h2 className="text-xl font-semibold text-gray-900 mb-2">High Pot Test</h2>
        <p className="text-sm text-gray-600">Panel ID: {panelId} | Type: {panelType}W</p>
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
            <label className="block text-sm font-medium text-gray-700">Current Limit</label>
            <p className="text-lg font-mono">{testConfig.currentLimit}A</p>
          </div>
        </div>
      </Card>

      {/* Equipment Status */}
      {equipmentStatus && (
        <Card className="p-4">
          <h3 className="text-lg font-medium text-gray-900 mb-3">Equipment Status</h3>
          <div className="flex items-center justify-between">
            <div>
              <p className="font-medium">{equipmentStatus.name}</p>
              <p className="text-sm text-gray-600">ID: {equipmentStatus.id}</p>
            </div>
            <div className="flex items-center space-x-2">
              <div className={`w-3 h-3 rounded-full ${
                equipmentStatus.status === 'ready' ? 'bg-green-500' :
                equipmentStatus.status === 'busy' ? 'bg-yellow-500' :
                equipmentStatus.status === 'error' ? 'bg-red-500' :
                'bg-orange-500'
              }`} />
              <span className="text-sm font-medium capitalize">
                {equipmentStatus.status.replace('_', ' ')}
              </span>
            </div>
          </div>
          
          {equipmentStatus.status === 'calibration_required' && (
            <div className="mt-3 p-3 bg-orange-50 border border-orange-200 rounded-md">
              <div className="flex items-center space-x-2">
                <ExclamationTriangleIcon className="h-5 w-5 text-orange-600" />
                <span className="text-sm text-orange-800">Equipment requires calibration</span>
              </div>
              <Button 
                size="sm" 
                className="mt-2"
                onClick={() => setShowCalibrationModal(true)}
              >
                Request Calibration
              </Button>
            </div>
          )}
        </Card>
      )}

      {/* Safety Checks */}
      <Card className="p-4">
        <h3 className="text-lg font-medium text-gray-900 mb-3">Safety Checks</h3>
        <div className="space-y-2">
          {testConfig.safetyChecks.map((check, index) => (
            <div key={index} className="flex items-center space-x-3">
              <button
                onClick={() => toggleSafetyCheck(index)}
                className={`w-6 h-6 rounded border-2 flex items-center justify-center ${
                  safetyChecks[index] 
                    ? 'bg-green-500 border-green-500 text-white' 
                    : 'border-gray-300 hover:border-green-400'
                }`}
              >
                {safetyChecks[index] && <CheckCircleIcon className="h-4 w-4" />}
              </button>
              <span className="text-sm text-gray-700">{check}</span>
            </div>
          ))}
        </div>
        
        {!allSafetyChecksComplete && (
          <div className="mt-3 p-3 bg-red-50 border border-red-200 rounded-md">
            <div className="flex items-center space-x-2">
              <ExclamationTriangleIcon className="h-5 w-5 text-red-600" />
              <span className="text-sm text-red-800">
                All safety checks must be completed before starting the test
              </span>
            </div>
          </div>
        )}
      </Card>

      {/* Test Progress */}
      {testPhase === 'running' && (
        <Card className="p-4">
          <h3 className="text-lg font-medium text-gray-900 mb-3">Test Progress</h3>
          <div className="space-y-4">
            <div>
              <div className="flex justify-between text-sm text-gray-600 mb-1">
                <span>Progress</span>
                <span>{testProgress}%</span>
              </div>
              <div className="w-full bg-gray-200 rounded-full h-2">
                <div 
                  className="bg-blue-600 h-2 rounded-full transition-all duration-300"
                  style={{ width: `${testProgress}%` }}
                />
              </div>
            </div>
            
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700">Current Voltage</label>
                <p className="text-lg font-mono text-blue-600">{currentVoltage.toFixed(0)}V</p>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700">Current Current</label>
                <p className="text-lg font-mono text-green-600">{currentCurrent.toFixed(3)}A</p>
              </div>
            </div>
          </div>
        </Card>
      )}

      {/* Test Result */}
      {testPhase === 'completed' && testResult && (
        <Card className="p-4">
          <h3 className="text-lg font-medium text-gray-900 mb-3">Test Result</h3>
          <div className="space-y-3">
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
                <label className="block text-gray-600">Final Voltage</label>
                <p className="font-mono">{testResult.voltage.toFixed(0)}V</p>
              </div>
              <div>
                <label className="block text-gray-600">Final Current</label>
                <p className="font-mono">{testResult.current.toFixed(3)}A</p>
              </div>
              <div>
                <label className="block text-gray-600">Duration</label>
                <p className="font-mono">{testResult.duration}s</p>
              </div>
            </div>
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
            onClick={() => setTestPhase('safety_check')}
            disabled={!equipmentStatus || equipmentStatus.status !== 'ready'}
          >
            Begin Safety Checks
          </Button>
        )}
        
        {testPhase === 'safety_check' && (
          <Button 
            onClick={startTest}
            disabled={!canStartTest || isLoading}
            className="min-w-[120px]"
          >
            {isLoading ? <LoadingSpinner size="sm" /> : 'Start Test'}
          </Button>
        )}
        
        {testPhase === 'running' && (
          <Button 
            onClick={() => setTestPhase('error')}
            variant="outline"
            className="bg-red-600 text-white hover:bg-red-700"
          >
            Emergency Stop
          </Button>
        )}
        
        {testPhase === 'completed' && (
          <Button onClick={onCancel}>
            Close
          </Button>
        )}
      </div>

      {/* Safety Modal */}
      <Modal
        isOpen={showSafetyModal}
        onClose={() => setShowSafetyModal(false)}
        title="Safety Check Required"
        size="md"
      >
        <div className="space-y-4">
          <div className="bg-yellow-50 border border-yellow-200 rounded-md p-4">
            <div className="flex">
              <ShieldCheckIcon className="h-5 w-5 text-yellow-400" />
              <div className="ml-3">
                <h3 className="text-sm font-medium text-yellow-800">Safety Protocol</h3>
                <p className="text-sm text-yellow-700 mt-1">
                  All safety checks must be completed before starting the high pot test.
                </p>
              </div>
            </div>
          </div>
          
          <div className="flex justify-end space-x-3">
            <Button variant="outline" onClick={() => setShowSafetyModal(false)}>
              Continue Safety Checks
            </Button>
          </div>
        </div>
      </Modal>

      {/* Calibration Modal */}
      <Modal
        isOpen={showCalibrationModal}
        onClose={() => setShowCalibrationModal(false)}
        title="Equipment Calibration"
        size="md"
      >
        <div className="space-y-4">
          <div className="bg-blue-50 border border-blue-200 rounded-md p-4">
            <div className="flex">
              <WrenchScrewdriverIcon className="h-5 w-5 text-blue-400" />
              <div className="ml-3">
                <h3 className="text-sm font-medium text-blue-800">Calibration Required</h3>
                <p className="text-sm text-blue-700 mt-1">
                  This equipment requires calibration before use. Contact maintenance to schedule calibration.
                </p>
              </div>
            </div>
          </div>
          
          <div className="flex justify-end space-x-3">
            <Button variant="outline" onClick={() => setShowCalibrationModal(false)}>
              Cancel
            </Button>
            <Button onClick={requestCalibration}>
              Request Calibration
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
