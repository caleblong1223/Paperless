/**
 * Pass/Fail Interface Hook
 * Manages state and logic for the one-touch pass/fail interface
 */

import { useState, useCallback, useEffect } from 'react';
import stationWorkflowService from '../services/stationWorkflowService';
import { StationWorkflowError } from '../services/stationWorkflowService';

interface UsePassFailInterfaceProps {
  stationId: string;
  line: 'LINE_1' | 'LINE_2';
  panelId: string;
  onResult: (result: any) => void;
  onError: (error: string) => void;
}

interface PassFailState {
  isProcessing: boolean;
  lastAction: 'pass' | 'fail' | null;
  criteriaConfig: any;
  audioEnabled: boolean;
  showFailModal: boolean;
  error: string | null;
}

export const usePassFailInterface = ({
  stationId,
  line,
  panelId,
  onResult,
  onError
}: UsePassFailInterfaceProps) => {
  const [state, setState] = useState<PassFailState>({
    isProcessing: false,
    lastAction: null,
    criteriaConfig: null,
    audioEnabled: true,
    showFailModal: false,
    error: null
  });

  // Load criteria configuration
  useEffect(() => {
    const loadCriteriaConfig = async () => {
      try {
        const config = await stationWorkflowService.getStationCriteriaConfig(stationId, line);
        setState(prev => ({ ...prev, criteriaConfig: config, error: null }));
      } catch (error) {
        console.error('Error loading criteria config:', error);
        const errorMessage = 'Failed to load criteria configuration';
        setState(prev => ({ ...prev, error: errorMessage }));
        onError(errorMessage);
      }
    };

    loadCriteriaConfig();
  }, [stationId, line, onError]);

  // Play audio feedback
  const playAudio = useCallback((type: 'pass' | 'fail' | 'error') => {
    if (!state.audioEnabled) return;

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
  }, [state.audioEnabled]);

  // Create criteria data for validation
  const createCriteriaData = useCallback((allPass: boolean, failedCriteria: string[] = []) => {
    if (!state.criteriaConfig) return {};

    const criteriaData: any = {};
    
    Object.entries(state.criteriaConfig.allCriteria).forEach(([key, criterion]: [string, any]) => {
      if (criterion.type === 'boolean') {
        criteriaData[key] = allPass ? true : !failedCriteria.includes(key);
      } else if (criterion.type === 'number') {
        if (allPass) {
          // Set to a reasonable value within range (80% of max)
          // Note: Check for minValue !== undefined (not truthy) because 0 is falsy
          criteriaData[key] = criterion.minValue !== undefined && criterion.maxValue !== undefined ? 
            Math.max(criterion.minValue, criterion.maxValue * 0.8) : 
            (criterion.maxValue ? criterion.maxValue * 0.8 : 350);
        } else {
          // Set failed criteria to invalid values
          criteriaData[key] = failedCriteria.includes(key) ? 
            (criterion.minValue !== undefined ? criterion.minValue - 1 : -1) :
            (criterion.minValue !== undefined && criterion.maxValue !== undefined ? 
              Math.max(criterion.minValue, criterion.maxValue * 0.8) : 
              (criterion.maxValue ? criterion.maxValue * 0.8 : 350));
        }
      } else if (criterion.type === 'string') {
        criteriaData[key] = allPass ? 'Passed' : 
          (failedCriteria.includes(key) ? '' : 'Passed');
      }
    });

    return criteriaData;
  }, [state.criteriaConfig]);

  // Handle Pass action
  const handlePass = useCallback(async () => {
    if (state.isProcessing || !state.criteriaConfig) return;

    setState(prev => ({ ...prev, isProcessing: true, lastAction: 'pass', error: null }));

    try {
      const criteriaData = createCriteriaData(true);
      const result = await stationWorkflowService.validateStationCriteria(
        stationId,
        line,
        criteriaData
      );

      playAudio('pass');
      onResult(result);
    } catch (error: any) {
      console.error('Error processing pass:', error);
      playAudio('error');
      
      // Always use generic message for user-facing errors to maintain consistency
      // StationWorkflowError with specific messages are logged but generic message shown to user
      const errorMessage = 'Failed to process pass result';
      
      setState(prev => ({ ...prev, error: errorMessage }));
      onError(errorMessage);
    } finally {
      setState(prev => ({ ...prev, isProcessing: false }));
      // Reset last action after animation
      setTimeout(() => {
        setState(prev => ({ ...prev, lastAction: null }));
      }, 2000);
    }
  }, [state.isProcessing, state.criteriaConfig, stationId, line, createCriteriaData, playAudio, onResult, onError]);

  // Handle Fail action
  const handleFail = useCallback(() => {
    if (state.isProcessing || !state.criteriaConfig) return;
    setState(prev => ({ ...prev, showFailModal: true }));
  }, [state.isProcessing, state.criteriaConfig]);

  // Handle Fail confirmation
  const handleFailConfirm = useCallback(async (selectedCriteria: string[]) => {
    setState(prev => ({ 
      ...prev, 
      showFailModal: false, 
      isProcessing: true, 
      lastAction: 'fail',
      error: null 
    }));

    try {
      const criteriaData = createCriteriaData(false, selectedCriteria);
      const result = await stationWorkflowService.validateStationCriteria(
        stationId,
        line,
        criteriaData
      );

      playAudio('fail');
      onResult(result);
    } catch (error: any) {
      console.error('Error processing fail:', error);
      playAudio('error');
      
      // Always use generic message for user-facing errors to maintain consistency
      // StationWorkflowError with specific messages are logged but generic message shown to user
      const errorMessage = 'Failed to process fail result';
      
      setState(prev => ({ ...prev, error: errorMessage }));
      onError(errorMessage);
    } finally {
      setState(prev => ({ ...prev, isProcessing: false }));
      // Reset last action after animation
      setTimeout(() => {
        setState(prev => ({ ...prev, lastAction: null }));
      }, 2000);
    }
  }, [stationId, line, createCriteriaData, playAudio, onResult, onError]);

  // Handle Fail modal close
  const handleFailModalClose = useCallback(() => {
    setState(prev => ({ ...prev, showFailModal: false }));
  }, []);

  // Toggle audio
  const toggleAudio = useCallback(() => {
    setState(prev => ({ ...prev, audioEnabled: !prev.audioEnabled }));
  }, []);

  // Clear error
  const clearError = useCallback(() => {
    setState(prev => ({ ...prev, error: null }));
  }, []);

  return {
    // State
    isProcessing: state.isProcessing,
    lastAction: state.lastAction,
    criteriaConfig: state.criteriaConfig,
    audioEnabled: state.audioEnabled,
    showFailModal: state.showFailModal,
    error: state.error,
    isReady: !!state.criteriaConfig && !state.isProcessing,

    // Actions
    handlePass,
    handleFail,
    handleFailConfirm,
    handleFailModalClose,
    toggleAudio,
    clearError,

    // Utilities
    playAudio,
    
    // Internal utilities (exposed for testing)
    createCriteriaData
  };
};

export default usePassFailInterface;
