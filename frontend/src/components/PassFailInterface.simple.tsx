/**
 * Simplified One-Touch Pass/Fail Interface Component
 * Uses the usePassFailInterface hook for cleaner separation of concerns
 */

import React from 'react';
import { 
  CheckCircle, 
  XCircle, 
  AlertTriangle, 
  Loader2,
  Volume2,
  VolumeX
} from 'lucide-react';
import usePassFailInterface from '../hooks/usePassFailInterface';
import CriteriaSelectionModal from './CriteriaSelectionModal';

interface PassFailInterfaceProps {
  stationId: string;
  line: 'LINE_1' | 'LINE_2';
  panelId: string;
  onResult: (result: any) => void;
  onError: (error: string) => void;
  disabled?: boolean;
  className?: string;
}

const PassFailInterface: React.FC<PassFailInterfaceProps> = ({
  stationId,
  line,
  panelId,
  onResult,
  onError,
  disabled = false,
  className = ''
}) => {
  const {
    isProcessing,
    lastAction,
    criteriaConfig,
    audioEnabled,
    showFailModal,
    error,
    isReady,
    handlePass,
    handleFail,
    handleFailConfirm,
    handleFailModalClose,
    toggleAudio,
    clearError
  } = usePassFailInterface({
    stationId,
    line,
    panelId,
    onResult,
    onError
  });

  return (
    <div className={`pass-fail-interface ${className}`}>
      {/* Audio Toggle */}
      <div className="flex justify-end mb-4">
        <button
          onClick={toggleAudio}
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
          disabled={!isReady || disabled}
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
          disabled={!isReady || disabled}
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
      {error && (
        <div className="mt-4 flex items-center justify-center space-x-2 text-red-600">
          <AlertTriangle className="h-4 w-4" />
          <span>{error}</span>
          <button
            onClick={clearError}
            className="text-red-400 hover:text-red-600 ml-2"
          >
            ×
          </button>
        </div>
      )}

      {/* Loading Indicator */}
      {!criteriaConfig && !isProcessing && (
        <div className="mt-4 flex items-center justify-center space-x-2 text-gray-600">
          <Loader2 className="h-4 w-4 animate-spin" />
          <span>Loading criteria configuration...</span>
        </div>
      )}

      {/* Criteria Selection Modal */}
      {criteriaConfig && (
        <CriteriaSelectionModal
          isOpen={showFailModal}
          onClose={handleFailModalClose}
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
