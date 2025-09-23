/**
 * Navigation Types and Interfaces
 * TypeScript definitions for navigation and UI components
 */

import { StationId, LineType } from './stationTypes';

export type PanelType = 'overview' | 'details' | 'settings' | 'history';

export interface NavigationItem {
  id: string;
  label: string;
  icon: React.ElementType;
  path: string;
  panelType?: PanelType;
  badge?: string | number;
  disabled?: boolean;
}

export interface NavigationState {
  currentStationId: StationId | null;
  currentLine: LineType | null;
  currentPanel: PanelType;
  favorites: StationId[];
  recentStations: StationId[];
}

export interface NavigationActions {
  setCurrentStation: (stationId: StationId | null) => void;
  setCurrentLine: (line: LineType | null) => void;
  setCurrentPanel: (panel: PanelType) => void;
  addFavorite: (stationId: StationId) => void;
  removeFavorite: (stationId: StationId) => void;
  addRecentStation: (stationId: StationId) => void;
  clearRecentStations: () => void;
}

export interface StationCardProps {
  station: {
    id: StationId;
    line: LineType;
    name: string;
    description: string;
    status: string;
    isOnline: boolean;
    capabilities: Record<string, boolean>;
  };
  isSelected: boolean;
  isFavorite: boolean;
  onClick: () => void;
  onFavoriteToggle: () => void;
  className?: string;
}

export interface StationSelectorProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectStation: (stationId: StationId, line: LineType) => void;
  currentStationId?: StationId;
  currentLine?: LineType;
  className?: string;
}

export interface LineSelectorProps {
  selectedLine: LineType | null;
  onLineChange: (line: LineType) => void;
  className?: string;
}

export interface StationStatusIndicatorProps {
  status: string;
  isOnline: boolean;
  size?: 'sm' | 'md' | 'lg';
  showLabel?: boolean;
  className?: string;
}
