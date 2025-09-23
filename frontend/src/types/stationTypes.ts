/**
 * Station Types and Interfaces
 * TypeScript definitions for station navigation and management
 */

export type StationId = 'STATION_1' | 'STATION_2' | 'STATION_3' | 'STATION_4' | 'STATION_5';
export type LineType = 'LINE_1' | 'LINE_2';
export type StationStatus = 'idle' | 'busy' | 'maintenance' | 'offline' | 'error';

export interface Station {
  id: StationId;
  line: LineType;
  name: string;
  description: string;
  status: StationStatus;
  isOnline: boolean;
  capabilities: {
    barcodeScan: boolean;
    manualEntry: boolean;
    offlineMode: boolean;
    voiceInput: boolean;
    hapticFeedback: boolean;
    audioFeedback: boolean;
    photoCapture: boolean;
  };
  lastActivity?: string;
  currentPanelId?: string;
  operator?: string;
}

export interface StationStatusUpdate {
  id: StationId;
  line: LineType;
  status: StationStatus;
  isOnline: boolean;
  lastActivity?: string;
  currentPanelId?: string;
  operator?: string;
  timestamp: string;
}

export interface StationConfig {
  id: StationId;
  line: LineType;
  name: string;
  description: string;
  icon: string;
  color: string;
  capabilities: Station['capabilities'];
  workflowSteps: string[];
  qualityThresholds: Record<string, number>;
  requiresOperatorConfirmation: boolean;
}

// Station configuration mapping
export const STATION_CONFIG: Record<LineType, Record<StationId, StationConfig>> = {
  LINE_1: {
    STATION_1: {
      id: 'STATION_1',
      line: 'LINE_1',
      name: 'Assembly & EL',
      description: 'Solar panel assembly and electrical testing',
      icon: 'CogIcon',
      color: 'blue',
      capabilities: {
        barcodeScan: true,
        manualEntry: true,
        offlineMode: true,
        voiceInput: true,
        hapticFeedback: true,
        audioFeedback: true,
        photoCapture: true,
      },
      workflowSteps: ['Scan Panel', 'Assembly Check', 'Electrical Test', 'Quality Inspection'],
      qualityThresholds: { minWattage: 100, maxWattage: 500 },
      requiresOperatorConfirmation: true,
    },
    STATION_2: {
      id: 'STATION_2',
      line: 'LINE_1',
      name: 'Framing',
      description: 'Frame assembly and structural integrity testing',
      icon: 'CubeIcon',
      color: 'green',
      capabilities: {
        barcodeScan: true,
        manualEntry: true,
        offlineMode: true,
        voiceInput: false,
        hapticFeedback: true,
        audioFeedback: true,
        photoCapture: true,
      },
      workflowSteps: ['Frame Assembly', 'Structural Test', 'Quality Check'],
      qualityThresholds: { frameIntegrity: 95 },
      requiresOperatorConfirmation: true,
    },
    STATION_3: {
      id: 'STATION_3',
      line: 'LINE_1',
      name: 'Junction Box',
      description: 'Junction box installation and sealing',
      icon: 'WrenchScrewdriverIcon',
      color: 'purple',
      capabilities: {
        barcodeScan: true,
        manualEntry: true,
        offlineMode: true,
        voiceInput: false,
        hapticFeedback: true,
        audioFeedback: true,
        photoCapture: false,
      },
      workflowSteps: ['Junction Box Install', 'Sealing Test', 'Final Inspection'],
      qualityThresholds: { sealIntegrity: 98 },
      requiresOperatorConfirmation: false,
    },
  },
  LINE_2: {
    STATION_4: {
      id: 'STATION_4',
      line: 'LINE_2',
      name: 'Performance Testing',
      description: 'Performance testing and quality validation',
      icon: 'ChartBarIcon',
      color: 'orange',
      capabilities: {
        barcodeScan: true,
        manualEntry: true,
        offlineMode: false,
        voiceInput: true,
        hapticFeedback: true,
        audioFeedback: true,
        photoCapture: true,
      },
      workflowSteps: ['Performance Test', 'Data Analysis', 'Quality Validation'],
      qualityThresholds: { efficiency: 20, powerOutput: 400 },
      requiresOperatorConfirmation: true,
    },
    STATION_5: {
      id: 'STATION_5',
      line: 'LINE_2',
      name: 'Packaging',
      description: 'Final packaging and shipping preparation',
      icon: 'ArchiveBoxIcon',
      color: 'gray',
      capabilities: {
        barcodeScan: true,
        manualEntry: true,
        offlineMode: true,
        voiceInput: false,
        hapticFeedback: false,
        audioFeedback: true,
        photoCapture: true,
      },
      workflowSteps: ['Packaging', 'Labeling', 'Final Check'],
      qualityThresholds: { packagingIntegrity: 100 },
      requiresOperatorConfirmation: false,
    },
  },
};

export interface StationNavigationState {
  currentStation: Station | null;
  selectedLine: LineType;
  favorites: StationId[];
  recentStations: StationId[];
  isConnected: boolean;
  lastSync: string | null;
}

export interface StationNavigationActions {
  setCurrentStation: (station: Station | null) => void;
  setSelectedLine: (line: LineType) => void;
  addFavorite: (stationId: StationId) => void;
  removeFavorite: (stationId: StationId) => void;
  addRecentStation: (stationId: StationId) => void;
  clearRecentStations: () => void;
  refreshStations: () => Promise<void>;
}
