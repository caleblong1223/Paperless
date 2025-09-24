/**
 * Station Navigation Component
 * Main navigation component for station selection and management
 */

import React, { useState, useEffect } from 'react';
import { 
  CogIcon, 
  CubeIcon, 
  WrenchScrewdriverIcon, 
  ChartBarIcon, 
  ArchiveBoxIcon,
  ChevronDownIcon,
  MagnifyingGlassIcon,
  FunnelIcon,
  HeartIcon,
  ClockIcon,
  WifiIcon,
  NoSymbolIcon,
  ArrowPathIcon
} from '@heroicons/react/24/outline';
import { HeartIcon as HeartSolidIcon } from '@heroicons/react/24/solid';
import { Station, StationId, LineType, StationStatus } from '../types/stationTypes';
import { useStationStatus } from '../hooks/useStationStatus';
import { Card, CardContent } from './ui/Card';
import { Button } from './ui/Button';
import { StatusIndicator } from './ui/StatusIndicator';
import { LoadingSpinner } from './ui/LoadingSpinner';
import { SearchInput } from './ui/SearchInput';
import { Filter } from './ui/Filter';
import StationCard from './StationCard';
import StationSelector from './StationSelector';
import LineSelector from './LineSelector';
import { cn } from '../lib/utils';

interface StationNavigationProps {
  className?: string;
  onStationSelect?: (station: Station) => void;
  currentStationId?: StationId;
  currentLine?: LineType;
}

export default function StationNavigation({ 
  className = '', 
  onStationSelect,
  currentStationId,
  currentLine 
}: StationNavigationProps) {
  const { stations, isLoading, error, getStationsByLine, isConnected, reconnect } = useStationStatus();
  const [searchTerm, setSearchTerm] = useState('');
  const [filterStatus, setFilterStatus] = useState<StationStatus | 'all'>('all');
  const [showStationSelectionModal, setShowStationSelectionModal] = useState(false);
  const [favorites, setFavorites] = useState<StationId[]>([]);
  const [recentStations, setRecentStations] = useState<StationId[]>([]);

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

  // Save favorites and recent stations to localStorage
  useEffect(() => {
    localStorage.setItem('station-favorites', JSON.stringify(favorites));
  }, [favorites]);

  useEffect(() => {
    localStorage.setItem('station-recent', JSON.stringify(recentStations));
  }, [recentStations]);

  const handleStationSelect = (station: Station) => {
    // Add to recent stations
    setRecentStations(prev => {
      const filtered = prev.filter(id => id !== station.id);
      return [station.id, ...filtered].slice(0, 5); // Keep only last 5
    });

    onStationSelect?.(station);
    setShowStationSelectionModal(false);
  };

  const handleFavoriteToggle = (stationId: StationId) => {
    setFavorites(prev => 
      prev.includes(stationId) 
        ? prev.filter(id => id !== stationId)
        : [...prev, stationId]
    );
  };

  const filteredStations = stations.filter(station => {
    const matchesSearch = station.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
                         station.description.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesStatus = filterStatus === 'all' || station.status === filterStatus;
    return matchesSearch && matchesStatus;
  });

  const line1Stations = getStationsByLine('LINE_1');
  const line2Stations = getStationsByLine('LINE_2');

  const getStationIcon = (stationId: StationId) => {
    const iconMap = {
      STATION_1: CogIcon,
      STATION_2: CubeIcon,
      STATION_3: WrenchScrewdriverIcon,
      STATION_4: ChartBarIcon,
      STATION_5: ArchiveBoxIcon,
    };
    return iconMap[stationId] || CogIcon;
  };

  const getStationColor = (stationId: StationId) => {
    const colorMap = {
      STATION_1: 'text-blue-600 bg-blue-50',
      STATION_2: 'text-green-600 bg-green-50',
      STATION_3: 'text-purple-600 bg-purple-50',
      STATION_4: 'text-orange-600 bg-orange-50',
      STATION_5: 'text-gray-600 bg-gray-50',
    };
    return colorMap[stationId] || 'text-gray-600 bg-gray-50';
  };

  if (isLoading) {
    return (
      <div className={cn("flex items-center justify-center p-8", className)}>
        <LoadingSpinner size="lg" />
        <span className="ml-3 text-lg text-gray-600">Loading stations...</span>
      </div>
    );
  }

  if (error) {
    return (
      <div className={cn("text-center p-8", className)}>
        <div className="text-red-600 mb-4">
          <NoSymbolIcon className="h-12 w-12 mx-auto mb-2" />
          <p className="text-lg font-medium">Connection Error</p>
          <p className="text-sm text-gray-600">{error}</p>
        </div>
        <Button onClick={reconnect} variant="primary">
          <ArrowPathIcon className="h-4 w-4 mr-2" />
          Retry Connection
        </Button>
      </div>
    );
  }

  return (
    <div className={cn("space-y-6", className)}>
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-gray-900">Station Navigation</h2>
          <p className="text-gray-600">Select a station to begin operations</p>
        </div>
        <div className="flex items-center space-x-2">
          <StatusIndicator 
            status={isConnected ? 'idle' : 'offline'} 
            size="sm" 
            showLabel 
          />
          <span className="text-sm text-gray-600">
            {isConnected ? 'Online' : 'Offline'}
          </span>
        </div>
      </div>

      {/* Search and Filter */}
      <div className="flex flex-col sm:flex-row gap-4">
        <div className="flex-1 relative">
          <MagnifyingGlassIcon className="absolute left-3 top-1/2 transform -translate-y-1/2 h-5 w-5 text-gray-400" />
          <input
            type="text"
            placeholder="Search stations..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-10 pr-4 py-3 border border-gray-300 rounded-lg text-lg focus:ring-blue-500 focus:border-blue-500 transition-all duration-200"
          />
        </div>
        <select
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value as StationStatus | 'all')}
          className="px-4 py-3 border border-gray-300 rounded-lg text-lg focus:ring-blue-500 focus:border-blue-500 transition-all duration-200"
        >
          <option value="all">All Status</option>
          <option value="idle">Idle</option>
          <option value="busy">Busy</option>
          <option value="maintenance">Maintenance</option>
          <option value="offline">Offline</option>
          <option value="error">Error</option>
        </select>
      </div>

      {/* Favorites */}
      {favorites.length > 0 && (
        <div>
          <h3 className="text-lg font-semibold text-gray-900 mb-3 flex items-center">
            <HeartSolidIcon className="h-5 w-5 mr-2 text-red-500" />
            Favorites
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {favorites.map(stationId => {
              const station = stations.find(s => s.id === stationId);
              if (!station) return null;
              
              const Icon = getStationIcon(station.id);
              const colorClass = getStationColor(station.id);
              
              return (
                <Card
                  key={station.id}
                  interactive
                  onClick={() => handleStationSelect(station)}
                  className="cursor-pointer hover:shadow-lg transition-shadow duration-200"
                >
                  <CardContent className="p-4">
                    <div className="flex items-center justify-between mb-2">
                      <div className={cn("p-2 rounded-lg", colorClass)}>
                        <Icon className="h-6 w-6" />
                      </div>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleFavoriteToggle(station.id);
                        }}
                        className="p-1 rounded-full hover:bg-gray-100 transition-colors"
                      >
                        <HeartSolidIcon className="h-5 w-5 text-red-500" />
                      </button>
                    </div>
                    <h4 className="font-semibold text-gray-900">{station.name}</h4>
                    <p className="text-sm text-gray-600 mb-2">{station.description}</p>
                    <div className="flex items-center justify-between">
                      <StatusIndicator status={station.status} size="sm" showLabel />
                      <span className="text-xs text-gray-500">{station.line}</span>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </div>
      )}

      {/* Recent Stations */}
      {recentStations.length > 0 && (
        <div>
          <h3 className="text-lg font-semibold text-gray-900 mb-3 flex items-center">
            <ClockIcon className="h-5 w-5 mr-2 text-gray-500" />
            Recent Stations
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {recentStations.map(stationId => {
              const station = stations.find(s => s.id === stationId);
              if (!station) return null;
              
              const Icon = getStationIcon(station.id);
              const colorClass = getStationColor(station.id);
              
              return (
                <Card
                  key={station.id}
                  interactive
                  onClick={() => handleStationSelect(station)}
                  className="cursor-pointer hover:shadow-lg transition-shadow duration-200"
                >
                  <CardContent className="p-4">
                    <div className="flex items-center justify-between mb-2">
                      <div className={cn("p-2 rounded-lg", colorClass)}>
                        <Icon className="h-6 w-6" />
                      </div>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleFavoriteToggle(station.id);
                        }}
                        className="p-1 rounded-full hover:bg-gray-100 transition-colors"
                      >
                        {favorites.includes(station.id) ? (
                          <HeartSolidIcon className="h-5 w-5 text-red-500" />
                        ) : (
                          <HeartIcon className="h-5 w-5 text-gray-400" />
                        )}
                      </button>
                    </div>
                    <h4 className="font-semibold text-gray-900">{station.name}</h4>
                    <p className="text-sm text-gray-600 mb-2">{station.description}</p>
                    <div className="flex items-center justify-between">
                      <StatusIndicator status={station.status} size="sm" showLabel />
                      <span className="text-xs text-gray-500">{station.line}</span>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </div>
      )}

      {/* Line 1 Stations */}
      <div>
        <h3 className="text-lg font-semibold text-gray-900 mb-3">Line 1 Stations</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {line1Stations.map(station => {
            const Icon = getStationIcon(station.id);
            const colorClass = getStationColor(station.id);
            const isSelected = currentStationId === station.id && currentLine === station.line;
            
            return (
              <Card
                key={station.id}
                interactive
                selected={isSelected}
                onClick={() => handleStationSelect(station)}
                className={cn(
                  "cursor-pointer hover:shadow-lg transition-shadow duration-200",
                  isSelected && "ring-2 ring-blue-500 bg-blue-50"
                )}
              >
                <CardContent className="p-4">
                  <div className="flex items-center justify-between mb-2">
                    <div className={cn("p-2 rounded-lg", colorClass)}>
                      <Icon className="h-6 w-6" />
                    </div>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleFavoriteToggle(station.id);
                      }}
                      className="p-1 rounded-full hover:bg-gray-100 transition-colors"
                    >
                      {favorites.includes(station.id) ? (
                        <HeartSolidIcon className="h-5 w-5 text-red-500" />
                      ) : (
                        <HeartIcon className="h-5 w-5 text-gray-400" />
                      )}
                    </button>
                  </div>
                  <h4 className="font-semibold text-gray-900">{station.name}</h4>
                  <p className="text-sm text-gray-600 mb-2">{station.description}</p>
                  <div className="flex items-center justify-between">
                    <StatusIndicator status={station.status} size="sm" showLabel />
                    <span className="text-xs text-gray-500">{station.line}</span>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </div>

      {/* Line 2 Stations */}
      <div>
        <h3 className="text-lg font-semibold text-gray-900 mb-3">Line 2 Stations</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {line2Stations.map(station => {
            const Icon = getStationIcon(station.id);
            const colorClass = getStationColor(station.id);
            const isSelected = currentStationId === station.id && currentLine === station.line;
            
            return (
              <Card
                key={station.id}
                interactive
                selected={isSelected}
                onClick={() => handleStationSelect(station)}
                className={cn(
                  "cursor-pointer hover:shadow-lg transition-shadow duration-200",
                  isSelected && "ring-2 ring-blue-500 bg-blue-50"
                )}
              >
                <CardContent className="p-4">
                  <div className="flex items-center justify-between mb-2">
                    <div className={cn("p-2 rounded-lg", colorClass)}>
                      <Icon className="h-6 w-6" />
                    </div>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleFavoriteToggle(station.id);
                      }}
                      className="p-1 rounded-full hover:bg-gray-100 transition-colors"
                    >
                      {favorites.includes(station.id) ? (
                        <HeartSolidIcon className="h-5 w-5 text-red-500" />
                      ) : (
                        <HeartIcon className="h-5 w-5 text-gray-400" />
                      )}
                    </button>
                  </div>
                  <h4 className="font-semibold text-gray-900">{station.name}</h4>
                  <p className="text-sm text-gray-600 mb-2">{station.description}</p>
                  <div className="flex items-center justify-between">
                    <StatusIndicator status={station.status} size="sm" showLabel />
                    <span className="text-xs text-gray-500">{station.line}</span>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </div>
    </div>
  );
}
