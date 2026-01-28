/**
 * Station Selector Modal Component
 * Enhanced station selection interface with visual hierarchy and status
 */

import React, { useState, useEffect, useRef } from 'react';
import { 
  XMarkIcon,
  MagnifyingGlassIcon,
  FunnelIcon,
  HeartIcon,
  HeartIcon as HeartSolidIcon,
  ClockIcon,
  CheckIcon,
  ExclamationTriangleIcon,
  WifiIcon,
  NoSymbolIcon
} from '@heroicons/react/24/outline';
import { Station, StationId, LineType, StationStatus } from '../types/stationTypes';
import { useStationStatus } from '../hooks/useStationStatus';
import { Modal } from './ui/Modal';
import { Button } from './ui/Button';
import { StatusIndicator } from './ui/StatusIndicator';
import { LoadingSpinner } from './ui/LoadingSpinner';
import { cn } from '../lib/utils';

interface StationSelectorProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectStation: (station: Station) => void;
  currentStationId?: StationId;
  currentLine?: LineType;
  className?: string;
}

export default function StationSelector({
  isOpen,
  onClose,
  onSelectStation,
  currentStationId,
  currentLine,
  className = ''
}: StationSelectorProps) {
  const { stations, isLoading, error, getStationsByLine, isConnected } = useStationStatus();
  const [searchTerm, setSearchTerm] = useState('');
  const [filterStatus, setFilterStatus] = useState<StationStatus | 'all'>('all');
  const [activeLine, setActiveLine] = useState<LineType>('LINE_1');
  const [favorites, setFavorites] = useState<StationId[]>([]);
  const [recentStations, setRecentStations] = useState<StationId[]>([]);
  const [selectedStation, setSelectedStation] = useState<Station | null>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Load favorites and recent stations from localStorage
  useEffect(() => {
    const savedFavorites = localStorage.getItem('station-favorites');
    const savedRecent = localStorage.getItem('station-recent');
    
    if (savedFavorites) {
      setFavorites(JSON.parse(savedFavorites));
    }
    if (savedRecent) {
      setRecentStations(JSON.parse(savedRecent));
    }
  }, []);

  // Focus search input when modal opens
  useEffect(() => {
    if (isOpen && searchInputRef.current) {
      searchInputRef.current.focus();
    }
  }, [isOpen]);

  const handleStationSelect = (station: Station) => {
    setSelectedStation(station);
    onSelectStation(station);
    onClose();
  };

  const handleFavoriteToggle = (stationId: StationId, event: React.MouseEvent) => {
    event.stopPropagation();
    setFavorites(prev => {
      const newFavorites = prev.includes(stationId) 
        ? prev.filter(id => id !== stationId)
        : [...prev, stationId];
      localStorage.setItem('station-favorites', JSON.stringify(newFavorites));
      return newFavorites;
    });
  };

  const getStationIcon = (stationId: StationId) => {
    const iconMap = {
      STATION_1: '⚙️',
      STATION_2: '📦',
      STATION_3: '🔧',
      STATION_4: '📊',
      STATION_5: '⚙️',
      STATION_6: '📦',
      STATION_7: '🔧',
      STATION_8: '📊',
    };
    return iconMap[stationId] || '⚙️';
  };

  const getStationColor = (stationId: StationId) => {
    const colorMap = {
      STATION_1: 'text-blue-600 bg-blue-50 border-blue-200',
      STATION_2: 'text-green-600 bg-green-50 border-green-200',
      STATION_3: 'text-purple-600 bg-purple-50 border-purple-200',
      STATION_4: 'text-orange-600 bg-orange-50 border-orange-200',
      STATION_5: 'text-blue-600 bg-blue-50 border-blue-200',
      STATION_6: 'text-green-600 bg-green-50 border-green-200',
      STATION_7: 'text-purple-600 bg-purple-50 border-purple-200',
      STATION_8: 'text-orange-600 bg-orange-50 border-orange-200',
    };
    return colorMap[stationId] || 'text-gray-600 bg-gray-50 border-gray-200';
  };

  const filteredStations = stations.filter(station => {
    const matchesSearch = station.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
                         station.description.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesStatus = filterStatus === 'all' || station.status === filterStatus;
    const matchesLine = station.line === activeLine;
    return matchesSearch && matchesStatus && matchesLine;
  });

  const line1Stations = getStationsByLine('LINE_1');
  const line2Stations = getStationsByLine('LINE_2');

  const getStatusCount = (status: StationStatus) => {
    return stations.filter(station => station.status === status).length;
  };

  const statusOptions = [
    { value: 'all', label: 'All Status', count: stations.length },
    { value: 'idle', label: 'Idle', count: getStatusCount('idle') },
    { value: 'busy', label: 'Busy', count: getStatusCount('busy') },
    { value: 'maintenance', label: 'Maintenance', count: getStatusCount('maintenance') },
    { value: 'offline', label: 'Offline', count: getStatusCount('offline') },
    { value: 'error', label: 'Error', count: getStatusCount('error') },
  ];

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Select Station"
      size="xl"
      className={className}
    >
      <div className="space-y-6">
        {/* Connection Status */}
        <div className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
          <div className="flex items-center space-x-2">
            {isConnected ? (
              <WifiIcon className="h-5 w-5 text-green-500" />
            ) : (
              <NoSymbolIcon className="h-5 w-5 text-red-500" />
            )}
            <span className="text-sm font-medium text-gray-700">
              {isConnected ? 'Connected' : 'Offline'}
            </span>
          </div>
          <div className="text-sm text-gray-500">
            {stations.length} stations available
          </div>
        </div>

        {/* Search and Filter */}
        <div className="space-y-4">
          <div className="relative">
            <MagnifyingGlassIcon className="absolute left-3 top-1/2 transform -translate-y-1/2 h-5 w-5 text-gray-400" />
            <input
              ref={searchInputRef}
              type="text"
              placeholder="Search stations by name or description..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-10 pr-4 py-3 border border-gray-300 rounded-lg text-lg focus:ring-blue-500 focus:border-blue-500 transition-all duration-200"
            />
          </div>

          <div className="flex flex-col sm:flex-row gap-4">
            {/* Line Selector */}
            <div className="flex-1">
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Production Line
              </label>
              <div className="flex rounded-lg border border-gray-300 overflow-hidden">
                <button
                  onClick={() => setActiveLine('LINE_1')}
                  className={cn(
                    "flex-1 px-4 py-3 text-sm font-medium transition-colors",
                    activeLine === 'LINE_1'
                      ? "bg-blue-600 text-white"
                      : "bg-white text-gray-700 hover:bg-gray-50"
                  )}
                >
                  Line 1 ({line1Stations.length})
                </button>
                <button
                  onClick={() => setActiveLine('LINE_2')}
                  className={cn(
                    "flex-1 px-4 py-3 text-sm font-medium transition-colors",
                    activeLine === 'LINE_2'
                      ? "bg-blue-600 text-white"
                      : "bg-white text-gray-700 hover:bg-gray-50"
                  )}
                >
                  Line 2 ({line2Stations.length})
                </button>
              </div>
            </div>

            {/* Status Filter */}
            <div className="flex-1">
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Status Filter
              </label>
              <select
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value as StationStatus | 'all')}
                className="w-full px-4 py-3 border border-gray-300 rounded-lg text-lg focus:ring-blue-500 focus:border-blue-500 transition-all duration-200"
              >
                {statusOptions.map(option => (
                  <option key={option.value} value={option.value}>
                    {option.label} ({option.count})
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Loading State */}
        {isLoading && (
          <div className="flex items-center justify-center py-12">
            <LoadingSpinner size="lg" />
            <span className="ml-3 text-lg text-gray-600">Loading stations...</span>
          </div>
        )}

        {/* Error State */}
        {error && (
          <div className="flex items-center justify-center py-12 text-center">
            <div className="text-red-600">
              <ExclamationTriangleIcon className="h-12 w-12 mx-auto mb-2" />
              <p className="text-lg font-medium">Error Loading Stations</p>
              <p className="text-sm text-gray-600">{error}</p>
            </div>
          </div>
        )}

        {/* Favorites Section */}
        {favorites.length > 0 && (
          <div>
            <h3 className="text-lg font-semibold text-gray-900 mb-3 flex items-center">
              <HeartSolidIcon className="h-5 w-5 mr-2 text-red-500" />
              Favorite Stations
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {favorites.map(stationId => {
                const station = stations.find(s => s.id === stationId);
                if (!station) return null;
                
                const isSelected = currentStationId === station.id && currentLine === station.line;
                const colorClass = getStationColor(station.id);
                
                return (
                  <div
                    key={station.id}
                    onClick={() => handleStationSelect(station)}
                    className={cn(
                      "relative p-4 rounded-lg border-2 cursor-pointer transition-all duration-200 hover:shadow-md",
                      colorClass,
                      isSelected && "ring-2 ring-blue-500 bg-blue-50"
                    )}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center space-x-3">
                        <span className="text-2xl">{getStationIcon(station.id)}</span>
                        <div>
                          <h4 className="font-semibold text-gray-900">{station.name}</h4>
                          <p className="text-sm text-gray-600">{station.description}</p>
                        </div>
                      </div>
                      <button
                        onClick={(e) => handleFavoriteToggle(station.id, e)}
                        className="p-1 rounded-full hover:bg-white hover:bg-opacity-50 transition-colors"
                      >
                        <HeartSolidIcon className="h-5 w-5 text-red-500" />
                      </button>
                    </div>
                    <div className="flex items-center justify-between">
                      <StatusIndicator status={station.status} size="sm" showLabel />
                      <span className="text-xs text-gray-500">{station.line}</span>
                    </div>
                    {isSelected && (
                      <div className="absolute top-2 right-2">
                        <CheckIcon className="h-5 w-5 text-blue-600" />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Recent Stations Section */}
        {recentStations.length > 0 && (
          <div>
            <h3 className="text-lg font-semibold text-gray-900 mb-3 flex items-center">
              <ClockIcon className="h-5 w-5 mr-2 text-gray-500" />
              Recent Stations
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {recentStations.map(stationId => {
                const station = stations.find(s => s.id === stationId);
                if (!station) return null;
                
                const isSelected = currentStationId === station.id && currentLine === station.line;
                const colorClass = getStationColor(station.id);
                
                return (
                  <div
                    key={station.id}
                    onClick={() => handleStationSelect(station)}
                    className={cn(
                      "relative p-4 rounded-lg border-2 cursor-pointer transition-all duration-200 hover:shadow-md",
                      colorClass,
                      isSelected && "ring-2 ring-blue-500 bg-blue-50"
                    )}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center space-x-3">
                        <span className="text-2xl">{getStationIcon(station.id)}</span>
                        <div>
                          <h4 className="font-semibold text-gray-900">{station.name}</h4>
                          <p className="text-sm text-gray-600">{station.description}</p>
                        </div>
                      </div>
                      <button
                        onClick={(e) => handleFavoriteToggle(station.id, e)}
                        className="p-1 rounded-full hover:bg-white hover:bg-opacity-50 transition-colors"
                      >
                        {favorites.includes(station.id) ? (
                          <HeartSolidIcon className="h-5 w-5 text-red-500" />
                        ) : (
                          <HeartIcon className="h-5 w-5 text-gray-400" />
                        )}
                      </button>
                    </div>
                    <div className="flex items-center justify-between">
                      <StatusIndicator status={station.status} size="sm" showLabel />
                      <span className="text-xs text-gray-500">{station.line}</span>
                    </div>
                    {isSelected && (
                      <div className="absolute top-2 right-2">
                        <CheckIcon className="h-5 w-5 text-blue-600" />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Station Grid */}
        <div>
          <h3 className="text-lg font-semibold text-gray-900 mb-3">
            {activeLine === 'LINE_1' ? 'Line 1 Stations' : 'Line 2 Stations'}
          </h3>
          {filteredStations.length === 0 ? (
            <div className="text-center py-12">
              <div className="text-gray-400 mb-4">
                <MagnifyingGlassIcon className="h-12 w-12 mx-auto" />
              </div>
              <p className="text-lg font-medium text-gray-900 mb-2">No stations found</p>
              <p className="text-gray-600">
                Try adjusting your search terms or filter criteria
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {filteredStations.map(station => {
                const isSelected = currentStationId === station.id && currentLine === station.line;
                const colorClass = getStationColor(station.id);
                
                return (
                  <div
                    key={station.id}
                    onClick={() => handleStationSelect(station)}
                    className={cn(
                      "relative p-4 rounded-lg border-2 cursor-pointer transition-all duration-200 hover:shadow-md",
                      colorClass,
                      isSelected && "ring-2 ring-blue-500 bg-blue-50"
                    )}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center space-x-3">
                        <span className="text-2xl">{getStationIcon(station.id)}</span>
                        <div>
                          <h4 className="font-semibold text-gray-900">{station.name}</h4>
                          <p className="text-sm text-gray-600">{station.description}</p>
                        </div>
                      </div>
                      <button
                        onClick={(e) => handleFavoriteToggle(station.id, e)}
                        className="p-1 rounded-full hover:bg-white hover:bg-opacity-50 transition-colors"
                      >
                        {favorites.includes(station.id) ? (
                          <HeartSolidIcon className="h-5 w-5 text-red-500" />
                        ) : (
                          <HeartIcon className="h-5 w-5 text-gray-400" />
                        )}
                      </button>
                    </div>
                    <div className="flex items-center justify-between">
                      <StatusIndicator status={station.status} size="sm" showLabel />
                      <span className="text-xs text-gray-500">{station.line}</span>
                    </div>
                    {isSelected && (
                      <div className="absolute top-2 right-2">
                        <CheckIcon className="h-5 w-5 text-blue-600" />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="flex justify-end space-x-3 pt-4 border-t border-gray-200">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          {selectedStation && (
            <Button variant="primary" onClick={() => onSelectStation(selectedStation)}>
              Select {selectedStation.name}
            </Button>
          )}
        </div>
      </div>
    </Modal>
  );
}
