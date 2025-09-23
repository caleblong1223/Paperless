/**
 * Virtual Keyboard Component
 * Touch-friendly virtual keyboard for tablet use in production environments
 */

import React, { useState, useCallback } from 'react';
import { BackspaceIcon } from '@heroicons/react/24/outline';

interface VirtualKeyboardProps {
  value: string;
  onChange: (value: string) => void;
  onEnter?: () => void;
  onClose?: () => void;
  maxLength?: number;
  type?: 'number' | 'text';
  className?: string;
}

export default function VirtualKeyboard({
  value,
  onChange,
  onEnter,
  onClose,
  maxLength = 10,
  type = 'number',
  className = ''
}: VirtualKeyboardProps) {
  const [isShift, setIsShift] = useState(false);

  const handleKeyPress = useCallback((key: string) => {
    if (value.length >= maxLength && key !== 'backspace' && key !== 'enter') {
      return;
    }

    switch (key) {
      case 'backspace':
        onChange(value.slice(0, -1));
        break;
      case 'enter':
        onEnter?.();
        break;
      case 'shift':
        setIsShift(prev => !prev);
        break;
      case 'space':
        onChange(value + ' ');
        break;
      default:
        const finalKey = isShift && type === 'text' ? key.toUpperCase() : key;
        onChange(value + finalKey);
        if (isShift) setIsShift(false);
    }
  }, [value, onChange, maxLength, onEnter, isShift, type]);

  const numberKeys = [
    ['1', '2', '3'],
    ['4', '5', '6'],
    ['7', '8', '9'],
    ['0', '.', 'backspace']
  ];

  const textKeys = [
    ['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p'],
    ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l'],
    ['shift', 'z', 'x', 'c', 'v', 'b', 'n', 'm'],
    ['space', 'backspace', 'enter']
  ];

  const keys = type === 'number' ? numberKeys : textKeys;

  return (
    <div className={`bg-white border border-gray-300 rounded-lg shadow-lg p-4 ${className}`}>
      {/* Header */}
      <div className="flex justify-between items-center mb-4">
        <span className="text-sm font-medium text-gray-700">Virtual Keyboard</span>
        {onClose && (
          <button
            onClick={onClose}
            className="text-gray-500 hover:text-gray-700 text-sm"
          >
            ✕
          </button>
        )}
      </div>

      {/* Display */}
      <div className="mb-4 p-3 bg-gray-50 border border-gray-200 rounded-md">
        <div className="text-lg font-mono text-gray-900 min-h-[1.5rem]">
          {value || <span className="text-gray-400">Enter value...</span>}
        </div>
        {maxLength && (
          <div className="text-xs text-gray-500 mt-1">
            {value.length}/{maxLength}
          </div>
        )}
      </div>

      {/* Keyboard */}
      <div className="space-y-2">
        {keys.map((row, rowIndex) => (
          <div key={rowIndex} className="flex gap-1">
            {row.map((key) => {
              const isSpecialKey = ['backspace', 'enter', 'shift', 'space'].includes(key);
              const isActive = key === 'shift' && isShift;
              
              return (
                <button
                  key={key}
                  onClick={() => handleKeyPress(key)}
                  className={`
                    flex-1 h-12 px-2 rounded-md font-medium text-sm
                    transition-colors duration-150
                    ${isSpecialKey 
                      ? 'bg-blue-100 text-blue-700 hover:bg-blue-200' 
                      : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                    }
                    ${isActive ? 'bg-blue-200' : ''}
                    ${key === 'space' ? 'col-span-3' : ''}
                    ${key === 'backspace' ? 'col-span-1' : ''}
                    ${key === 'enter' ? 'col-span-2' : ''}
                  `}
                >
                  {key === 'backspace' ? (
                    <BackspaceIcon className="h-5 w-5 mx-auto" />
                  ) : key === 'enter' ? (
                    'Enter'
                  ) : key === 'shift' ? (
                    isShift ? '⇧' : '⇧'
                  ) : key === 'space' ? (
                    'Space'
                  ) : (
                    key
                  )}
                </button>
              );
            })}
          </div>
        ))}
      </div>

      {/* Action Buttons */}
      <div className="flex gap-2 mt-4">
        <button
          onClick={() => onChange('')}
          className="flex-1 px-4 py-2 bg-gray-200 text-gray-700 rounded-md hover:bg-gray-300 transition-colors"
        >
          Clear
        </button>
        {onEnter && (
          <button
            onClick={() => onEnter()}
            className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 transition-colors"
          >
            Done
          </button>
        )}
      </div>
    </div>
  );
}
