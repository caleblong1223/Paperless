/**
 * Line Selector Component
 * Production line selection with visual indicators
 */

import React from 'react';
import { LineType } from '../types/stationTypes';
import { Button } from './ui/Button';
import { cn } from '../lib/utils';

interface LineSelectorProps {
  selectedLine: LineType | null;
  onLineChange: (line: LineType) => void;
  line1Count?: number;
  line2Count?: number;
  className?: string;
  variant?: 'tabs' | 'buttons' | 'cards';
}

export default function LineSelector({
  selectedLine,
  onLineChange,
  line1Count = 0,
  line2Count = 0,
  className = '',
  variant = 'tabs'
}: LineSelectorProps) {
  const lines = [
    {
      id: 'LINE_1' as LineType,
      name: 'Line 1',
      description: 'Assembly & Testing',
      count: line1Count,
      color: 'blue',
      icon: '⚙️'
    },
    {
      id: 'LINE_2' as LineType,
      name: 'Line 2',
      description: 'Performance & Packaging',
      count: line2Count,
      color: 'green',
      icon: '📊'
    }
  ];

  if (variant === 'tabs') {
    return (
      <div className={cn("flex rounded-lg border border-gray-300 overflow-hidden", className)}>
        {lines.map(line => (
          <button
            key={line.id}
            onClick={() => onLineChange(line.id)}
            className={cn(
              "flex-1 px-4 py-3 text-sm font-medium transition-colors",
              selectedLine === line.id
                ? "bg-blue-600 text-white"
                : "bg-white text-gray-700 hover:bg-gray-50"
            )}
          >
            <div className="flex items-center justify-center space-x-2">
              <span className="text-lg">{line.icon}</span>
              <div className="text-left">
                <div>{line.name}</div>
                <div className="text-xs opacity-75">({line.count} stations)</div>
              </div>
            </div>
          </button>
        ))}
      </div>
    );
  }

  if (variant === 'buttons') {
    return (
      <div className={cn("flex space-x-2", className)}>
        {lines.map(line => (
          <Button
            key={line.id}
            variant={selectedLine === line.id ? 'primary' : 'secondary'}
            onClick={() => onLineChange(line.id)}
            className="flex-1"
          >
            <span className="mr-2">{line.icon}</span>
            {line.name} ({line.count})
          </Button>
        ))}
      </div>
    );
  }

  if (variant === 'cards') {
    return (
      <div className={cn("grid grid-cols-1 sm:grid-cols-2 gap-4", className)}>
        {lines.map(line => (
          <div
            key={line.id}
            onClick={() => onLineChange(line.id)}
            className={cn(
              "p-4 rounded-lg border-2 cursor-pointer transition-all duration-200 hover:shadow-md",
              selectedLine === line.id
                ? "border-blue-500 bg-blue-50"
                : "border-gray-200 bg-white hover:border-gray-300"
            )}
          >
            <div className="flex items-center space-x-3">
              <span className="text-3xl">{line.icon}</span>
              <div>
                <h3 className="font-semibold text-gray-900">{line.name}</h3>
                <p className="text-sm text-gray-600">{line.description}</p>
                <p className="text-xs text-gray-500 mt-1">{line.count} stations</p>
              </div>
            </div>
          </div>
        ))}
      </div>
    );
  }

  return null;
}
