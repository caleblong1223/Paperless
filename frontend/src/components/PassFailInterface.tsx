/**
 * One-Touch Pass/Fail Interface Component
 * Large touch buttons for Pass (auto-checks all criteria) and Fail (opens criteria selection)
 * Includes visual feedback, audio confirmation, and error handling
 */

import React, { useState, useEffect, useCallback } from 'react';
import { 
  CheckCircle, 
  XCircle, 
  AlertTriangle, 
  Loader2,
  Volume2,
  VolumeX
} from 'lucide-react';
import stationWorkflowService from '../services/stationWorkflowService';
import { StationWorkflowError } from '../services/stationWorkflowService';

interface PassFailInterfaceProps {
  stationId: string;
  line: 'LINE_1' | 'LINE_2';
  panelId: string;
  onPass: (result: any) => void;
  onFail: (result: any) => void;
  onError: (error: string) => void;
  disabled?: boolean;
  className?: string;
}

interface CriteriaSelectionModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: (selectedCriteria: string[]) => void;
  stationId: string;
  line: 'LINE_1' | 'LINE_2';
  criteriaConfig: any;
}

const CriteriaSelectionModal: React.FC<CriteriaSelectionModalProps> = ({
  isOpen,
  onClose,
  onConfirm,
  stationId,
  line,
  criteriaConfig
}) => {
  const [selectedCriteria, setSelectedCriteria] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setSelectedCriteria([]);
    }
  }, [isOpen]);

  const handleCriterionToggle = (criterionId: string) => {
    setSelectedCriteria(prev => 
      prev.includes(criterionId)
        ? prev.filter(id => id !== criterionId)
        : [...prev, criterionId]
    );
  };

  const handleConfirm = async () => {
    if (selectedCriteria.length === 0) {
      return;
    }

    setIsLoading(true);
    try {
      // Create criteria data with selected failures
      const criteriaData: any = {};
      
      // Set all criteria to true first
      Object.keys(criteriaConfig.allCriteria).forEach(key => {
        const criterion = criteriaConfig.allCriteria[key];
        if (criterion.type === 'boolean') {
          criteriaData[key] = true;
        } else if (criterion.type === 'number') {
          criteriaData[key] = criterion.minValue || 0;
        } else if (criterion.type === 'string') {
          criteriaData[key] = 'Valid';
        }
      });

      // Set selected criteria to false/fail
      selectedCriteria.forEach(criterionId => {
        const criterion = criteriaConfig.allCriteria[criterionId];
        if (criterion.type === 'boolean') {
          criteriaData[criterionId] = false;
        } else if (criterion.type === 'number') {
          criteriaData[criterionId] = criterion.minValue ? criterion.minValue - 1 : -1;
        } else if (criterion.type === 'string') {
          criteriaData[criterionId] = '';
        }
      });

      const result = await stationWorkflowService.validateStationCriteria(
        stationId,
        line,
        criteriaData
      );

      onConfirm(selectedCriteria);
    } catch (error) {
      console.error('Error validating criteria:', error);
    } finally {
      setIsLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-lg shadow-xl max-w-2xl w-full max-h-[90vh] overflow-hidden">
        <div className="p-6 border-b border-gray-200">
          <h2 className="text-2xl font-bold text-gray-900">
            Select Failed Criteria
          </h2>
          <p className="text-gray-600 mt-2">
            Select which criteria failed for this panel
          </p>
        </div>

        <div className="p-6 max-h-96 overflow-y-auto">
          <div className="space-y-4">
            {Object.entries(criteriaConfig.allCriteria).map(([key, criterion]: [string, any]) => (
              <label
                key={key}
                className="flex items-start space-x-3 p-4 border border-gray-200 rounded-lg hover:bg-gray-50 cursor-pointer"
              >
                <input
                  type="checkbox"
                  checked={selectedCriteria.includes(key)}
                  onChange={() => handleCriterionToggle(key)}
                  className="mt-1 h-5 w-5 text-red-600 border-gray-300 rounded focus:ring-red-500"
                />
                <div className="flex-1">
                  <div className="font-medium text-gray-900">
                    {criterion.label}
                  </div>
                  <div className="text-sm text-gray-500 mt-1">
                    {criterion.description}
                  </div>
                  <div className="text-xs text-gray-400 mt-1">
                    Weight: {criterion.weight} | Type: {criterion.type}
                  </div>
                </div>
              </label>
            ))}
          </div>
        </div>

        <div className="p-6 border-t border-gray-200 flex justify-end space-x-3">
          <button
            onClick={onClose}
            className="px-4 py-2 text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200 transition-colors"
            disabled={isLoading}
          >
            Cancel
          </button>
          <button
            onClick={handleConfirm}
            disabled={selectedCriteria.length === 0 || isLoading}
            className="px-6 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center space-x-2"
          >
            {isLoading && <Loader2 className="h-4 w-4 animate-spin" />}
            <span>Confirm Fail ({selectedCriteria.length} selected)</span>
          </button>
        </div>
      </div>
    </div>
  );
};

const PassFailInterface: React.FC<PassFailInterfaceProps> = ({
  stationId,
  line,
  panelId,
  onPass,
  onFail,
  onError,
  disabled = false,
  className = ''
}) => {
  const [isProcessing, setIsProcessing] = useState(false);
  const [showFailModal, setShowFailModal] = useState(false);
  const [criteriaConfig, setCriteriaConfig] = useState<any>(null);
  const [audioEnabled, setAudioEnabled] = useState(true);
  const [lastAction, setLastAction] = useState<'pass' | 'fail' | null>(null);

  // Load criteria configuration
  useEffect(() => {
    const loadCriteriaConfig = async () => {
      try {
        const config = await stationWorkflowService.getStationCriteriaConfig(stationId, line);
        setCriteriaConfig(config);
      } catch (error) {
        console.error('Error loading criteria config:', error);
        onError('Failed to load criteria configuration');
      }
    };

    loadCriteriaConfig();
  }, [stationId, line, onError]);

  // Play audio feedback
  const playAudio = useCallback((type: 'pass' | 'fail' | 'error') => {
    if (!audioEnabled) return;

    try {
      const audio = new Audio();
      switch (type) {
        case 'pass':
          audio.src = '/sounds/pass.mp3';
          break;
        case 'fail':
          audio.src = '/sounds/fail.mp3';
          break;
        case 'error':
          audio.src = '/sounds/error.mp3';
          break;
      }
      audio.volume = 0.7;
      audio.play().catch(() => {
        // Ignore audio play errors
      });
    } catch (error) {
      // Ignore audio errors
    }
  }, [audioEnabled]);

  // Handle Pass button click
  const handlePass = async () => {
    if (isProcessing || disabled) return;

    setIsProcessing(true);
    setLastAction('pass');

    try {
      // Auto-check all criteria as passing
      const criteriaData: any = {};
      
      if (criteriaConfig) {
        Object.entries(criteriaConfig.allCriteria).forEach(([key, criterion]: [string, any]) => {
          if (criterion.type === 'boolean') {
            criteriaData[key] = true;
          } else if (criterion.type === 'number') {
            // Set to a reasonable value within range
            criteriaData[key] = criterion.minValue ? 
              Math.max(criterion.minValue, (criterion.maxValue || 1000) * 0.8) : 
              350; // Default wattage
          } else if (criterion.type === 'string') {
            criteriaData[key] = 'Passed';
          }
        });
      }

      const result = await stationWorkflowService.validateStationCriteria(
        stationId,
        line,
        criteriaData
      );

      playAudio('pass');
      onPass(result);
    } catch (error) {
      console.error('Error processing pass:', error);
      playAudio('error');
      
      if (error instanceof StationWorkflowError) {
        onError(error.message);
      } else {
        onError('Failed to process pass result');
      }
    } finally {
      setIsProcessing(false);
      // Reset last action after animation
      setTimeout(() => setLastAction(null), 2000);
    }
  };

  // Handle Fail button click
  const handleFail = () => {
    if (isProcessing || disabled) return;

    setShowFailModal(true);
  };

  // Handle Fail confirmation
  const handleFailConfirm = async (selectedCriteria: string[]) => {
    setShowFailModal(false);
    setIsProcessing(true);
    setLastAction('fail');

    try {
      // Create criteria data with selected failures
      const criteriaData: any = {};
      
      if (criteriaConfig) {
        // Set all criteria to true first
        Object.entries(criteriaConfig.allCriteria).forEach(([key, criterion]: [string, any]) => {
          if (criterion.type === 'boolean') {
            criteriaData[key] = true;
          } else if (criterion.type === 'number') {
            criteriaData[key] = criterion.minValue ? 
              Math.max(criterion.minValue, (criterion.maxValue || 1000) * 0.8) : 
              350;
          } else if (criterion.type === 'string') {
            criteriaData[key] = 'Passed';
          }
        });

        // Set selected criteria to false/fail
        selectedCriteria.forEach(criterionId => {
          const criterion = criteriaConfig.allCriteria[criterionId];
          if (criterion.type === 'boolean') {
            criteriaData[criterionId] = false;
          } else if (criterion.type === 'number') {
            criteriaData[criterionId] = criterion.minValue ? criterion.minValue - 1 : -1;
          } else if (criterion.type === 'string') {
            criteriaData[criterionId] = '';
          }
        });
      }

      const result = await stationWorkflowService.validateStationCriteria(
        stationId,
        line,
        criteriaData
      );

      playAudio('fail');
      onFail(result);
    } catch (error) {
      console.error('Error processing fail:', error);
      playAudio('error');
      
      if (error instanceof StationWorkflowError) {
        onError(error.message);
      } else {
        onError('Failed to process fail result');
      }
    } finally {
      setIsProcessing(false);
      // Reset last action after animation
      setTimeout(() => setLastAction(null), 2000);
    }
  };

  return (
    <div className={`pass-fail-interface ${className}`}>
      {/* Audio Toggle */}
      <div className="flex justify-end mb-4">
        <button
          onClick={() => setAudioEnabled(!audioEnabled)}
          className="p-2 text-gray-500 hover:text-gray-700 transition-colors"
          title={audioEnabled ? 'Disable audio' : 'Enable audio'}
        >
          {audioEnabled ? <Volume2 className="h-5 w-5" /> : <VolumeX className="h-5 w-5" />}
        </button>
      </div>

      {/* Pass/Fail Buttons */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Pass Button */}
        <button
          onClick={handlePass}
          disabled={isProcessing || disabled || !criteriaConfig}
          className={`
            relative group h-32 md:h-40 bg-green-500 hover:bg-green-600 
            disabled:bg-gray-300 disabled:cursor-not-allowed
            rounded-2xl shadow-lg transform transition-all duration-200
            hover:scale-105 active:scale-95 disabled:hover:scale-100
            flex flex-col items-center justify-center space-y-2
            ${lastAction === 'pass' ? 'animate-pulse bg-green-400' : ''}
            ${isProcessing ? 'animate-pulse' : ''}
          `}
        >
          {isProcessing && lastAction === 'pass' ? (
            <Loader2 className="h-12 w-12 text-white animate-spin" />
          ) : (
            <CheckCircle className="h-12 w-12 text-white" />
          )}
          
          <div className="text-white text-xl font-bold">
            {isProcessing && lastAction === 'pass' ? 'Processing...' : 'PASS'}
          </div>
          
          <div className="text-green-100 text-sm text-center px-4">
            Auto-checks all criteria
          </div>

          {/* Ripple effect */}
          <div className="absolute inset-0 rounded-2xl overflow-hidden">
            <div className="absolute inset-0 bg-white opacity-0 group-hover:opacity-20 transition-opacity duration-200" />
          </div>
        </button>

        {/* Fail Button */}
        <button
          onClick={handleFail}
          disabled={isProcessing || disabled || !criteriaConfig}
          className={`
            relative group h-32 md:h-40 bg-red-500 hover:bg-red-600 
            disabled:bg-gray-300 disabled:cursor-not-allowed
            rounded-2xl shadow-lg transform transition-all duration-200
            hover:scale-105 active:scale-95 disabled:hover:scale-100
            flex flex-col items-center justify-center space-y-2
            ${lastAction === 'fail' ? 'animate-pulse bg-red-400' : ''}
            ${isProcessing ? 'animate-pulse' : ''}
          `}
        >
          {isProcessing && lastAction === 'fail' ? (
            <Loader2 className="h-12 w-12 text-white animate-spin" />
          ) : (
            <XCircle className="h-12 w-12 text-white" />
          )}
          
          <div className="text-white text-xl font-bold">
            {isProcessing && lastAction === 'fail' ? 'Processing...' : 'FAIL'}
          </div>
          
          <div className="text-red-100 text-sm text-center px-4">
            Select failed criteria
          </div>

          {/* Ripple effect */}
          <div className="absolute inset-0 rounded-2xl overflow-hidden">
            <div className="absolute inset-0 bg-white opacity-0 group-hover:opacity-20 transition-opacity duration-200" />
          </div>
        </button>
      </div>

      {/* Status Indicator */}
      {isProcessing && (
        <div className="mt-4 flex items-center justify-center space-x-2 text-gray-600">
          <Loader2 className="h-4 w-4 animate-spin" />
          <span>Processing inspection result...</span>
        </div>
      )}

      {/* Error Indicator */}
      {!criteriaConfig && !isProcessing && (
        <div className="mt-4 flex items-center justify-center space-x-2 text-red-600">
          <AlertTriangle className="h-4 w-4" />
          <span>Failed to load criteria configuration</span>
        </div>
      )}

      {/* Criteria Selection Modal */}
      {criteriaConfig && (
        <CriteriaSelectionModal
          isOpen={showFailModal}
          onClose={() => setShowFailModal(false)}
          onConfirm={handleFailConfirm}
          stationId={stationId}
          line={line}
          criteriaConfig={criteriaConfig}
        />
      )}
    </div>
  );
};

export default PassFailInterface;
