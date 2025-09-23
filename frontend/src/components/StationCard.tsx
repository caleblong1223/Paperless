/**
 * Station Card Component
 * Interactive station cards with status indicators and visual hierarchy
 */

import React from 'react';
import { 
  HeartIcon, 
  HeartIcon as HeartSolidIcon,
  CheckIcon,
  ExclamationTriangleIcon,
  WrenchScrewdriverIcon,
  ClockIcon
} from '@heroicons/react/24/outline';
import { Station, StationId } from '../types/stationTypes';
import { StatusIndicator } from './ui/StatusIndicator';
import { Card, CardContent } from './ui/Card';
import { cn } from '../lib/utils';

interface StationCardProps {
  station: Station;
  isSelected?: boolean;
  isFavorite?: boolean;
  onClick: () => void;
  onFavoriteToggle: () => void;
  className?: string;
  showCapabilities?: boolean;
  showLastActivity?: boolean;
}

export default function StationCard({
  station,
  isSelected = false,
  isFavorite = false,
  onClick,
  onFavoriteToggle,
  className = '',
  showCapabilities = false,
  showLastActivity = false
}: StationCardProps) {
  const getStationIcon = (stationId: StationId) => {
    const iconMap = {
      STATION_1: '⚙️',
      STATION_2: '📦',
      STATION_3: '🔧',
      STATION_4: '📊',
      STATION_5: '📦',
    };
    return iconMap[stationId] || '⚙️';
  };

  const getStationColor = (stationId: StationId) => {
    const colorMap = {
      STATION_1: 'text-blue-600 bg-blue-50 border-blue-200',
      STATION_2: 'text-green-600 bg-green-50 border-green-200',
      STATION_3: 'text-purple-600 bg-purple-50 border-purple-200',
      STATION_4: 'text-orange-600 bg-orange-50 border-orange-200',
      STATION_5: 'text-gray-600 bg-gray-50 border-gray-200',
    };
    return colorMap[stationId] || 'text-gray-600 bg-gray-50 border-gray-200';
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'maintenance':
        return <WrenchScrewdriverIcon className="h-4 w-4" />;
      case 'error':
        return <ExclamationTriangleIcon className="h-4 w-4" />;
      default:
        return null;
    }
  };

  const formatLastActivity = (timestamp?: string) => {
    if (!timestamp) return 'Never';
    
    const date = new Date(timestamp);
    const now = new Date();
    const diffInMinutes = Math.floor((now.getTime() - date.getTime()) / (1000 * 60));
    
    if (diffInMinutes < 1) return 'Just now';
    if (diffInMinutes < 60) return `${diffInMinutes}m ago`;
    if (diffInMinutes < 1440) return `${Math.floor(diffInMinutes / 60)}h ago`;
    return date.toLocaleDateString();
  };

  const colorClass = getStationColor(station.id);
  const statusIcon = getStatusIcon(station.status);

  return (
    <Card
      interactive
      selected={isSelected}
      onClick={onClick}
      className={cn(
        "cursor-pointer transition-all duration-200 hover:shadow-lg",
        isSelected && "ring-2 ring-blue-500 bg-blue-50",
        className
      )}
    >
      <CardContent className="p-4">
        {/* Header */}
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center space-x-3">
            <div className={cn("p-2 rounded-lg", colorClass)}>
              <span className="text-2xl">{getStationIcon(station.id)}</span>
            </div>
            <div>
              <h3 className="font-semibold text-gray-900 text-lg">{station.name}</h3>
              <p className="text-sm text-gray-600">{station.description}</p>
            </div>
          </div>
          
          <div className="flex items-center space-x-2">
            <button
              onClick={(e) => {
                e.stopPropagation();
                onFavoriteToggle();
              }}
              className="p-1 rounded-full hover:bg-gray-100 transition-colors"
              aria-label={isFavorite ? 'Remove from favorites' : 'Add to favorites'}
            >
              {isFavorite ? (
                <HeartSolidIcon className="h-5 w-5 text-red-500" />
              ) : (
                <HeartIcon className="h-5 w-5 text-gray-400" />
              )}
            </button>
            
            {isSelected && (
              <div className="text-blue-600">
                <CheckIcon className="h-5 w-5" />
              </div>
            )}
          </div>
        </div>

        {/* Status and Line */}
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center space-x-2">
            <StatusIndicator status={station.status} size="sm" showLabel />
            {statusIcon && (
              <div className="text-gray-500">
                {statusIcon}
              </div>
            )}
          </div>
          <span className="text-xs text-gray-500 bg-gray-100 px-2 py-1 rounded-full">
            {station.line}
          </span>
        </div>

        {/* Capabilities */}
        {showCapabilities && (
          <div className="mb-3">
            <div className="flex flex-wrap gap-1">
              {Object.entries(station.capabilities).map(([capability, enabled]) => (
                <span
                  key={capability}
                  className={cn(
                    "text-xs px-2 py-1 rounded-full",
                    enabled 
                      ? "bg-green-100 text-green-700" 
                      : "bg-gray-100 text-gray-500"
                  )}
                >
                  {capability.replace(/([A-Z])/g, ' $1').toLowerCase()}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Last Activity */}
        {showLastActivity && station.lastActivity && (
          <div className="flex items-center space-x-1 text-xs text-gray-500">
            <ClockIcon className="h-3 w-3" />
            <span>Last activity: {formatLastActivity(station.lastActivity)}</span>
          </div>
        )}

        {/* Current Panel */}
        {station.currentPanelId && (
          <div className="mt-2 p-2 bg-gray-50 rounded-lg">
            <div className="text-xs text-gray-600">
              <span className="font-medium">Current Panel:</span> {station.currentPanelId}
            </div>
            {station.operator && (
              <div className="text-xs text-gray-500 mt-1">
                <span className="font-medium">Operator:</span> {station.operator}
              </div>
            )}
          </div>
        )}

        {/* Offline Indicator */}
        {!station.isOnline && (
          <div className="mt-2 p-2 bg-red-50 border border-red-200 rounded-lg">
            <div className="flex items-center space-x-1 text-xs text-red-700">
              <ExclamationTriangleIcon className="h-3 w-3" />
              <span>Station is offline</span>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
