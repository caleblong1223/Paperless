/**
 * Offline Data Storage Types
 * 
 * Type definitions for offline data storage, synchronization, and conflict resolution.
 */

export interface InspectionData {
  id: string;
  panelId: string;
  stationId: string;
  inspectorId: string;
  status: 'pending' | 'in_progress' | 'completed' | 'failed' | 'cancelled';
  results: InspectionResult[];
  criteria: InspectionCriteria[];
  measurements: Record<string, number>;
  defects: DefectRecord[];
  notes: string;
  createdAt: Date;
  updatedAt: Date;
  version: number;
  syncStatus: 'pending' | 'syncing' | 'synced' | 'failed';
  checksum: string;
}

export interface InspectionResult {
  criterion: string;
  passed: boolean;
  value?: number;
  unit?: string;
  notes?: string;
}

export interface InspectionCriteria {
  id: string;
  name: string;
  required: boolean;
  minValue?: number;
  maxValue?: number;
  unit?: string;
}

export interface DefectRecord {
  id: string;
  type: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  description: string;
  location?: string;
  imageUrl?: string;
  resolved: boolean;
  resolvedAt?: Date;
  resolvedBy?: string;
}

export interface SyncQueue {
  id: string;
  operation: 'create' | 'update' | 'delete';
  tableName: string;
  recordId: string;
  data: any;
  priority: 'high' | 'medium' | 'low';
  retryCount: number;
  maxRetries: number;
  createdAt: Date;
  scheduledAt: Date;
  status: 'pending' | 'processing' | 'completed' | 'failed';
  error?: string;
  lastAttemptAt?: Date;
}

export interface ConflictRecord {
  id: string;
  type: ConflictType;
  severity: ConflictSeverity;
  localData: InspectionData;
  serverData: InspectionData;
  field: string;
  description: string;
  detectedAt: Date;
  resolved: boolean;
  resolvedAt?: Date;
  resolutionStrategy?: ConflictResolutionStrategy;
  resolutionNotes?: string;
}

export type ConflictType = 
  | 'id_mismatch'
  | 'version_conflict'
  | 'timestamp_conflict'
  | 'checksum_conflict'
  | 'field_conflict';

export type ConflictSeverity = 
  | 'low'
  | 'medium'
  | 'high'
  | 'critical';

export type ConflictResolutionStrategy = 
  | 'none'
  | 'timestamp'
  | 'server_wins'
  | 'client_wins'
  | 'merge'
  | 'manual';

export interface AuditLog {
  id: string;
  operation: 'create' | 'update' | 'delete' | 'sync' | 'conflict_resolution';
  tableName: string;
  recordId: string;
  userId: string;
  timestamp: Date;
  details: Record<string, any>;
  ipAddress?: string;
  userAgent?: string;
}

export interface UserSession {
  id: string;
  userId: string;
  sessionToken: string;
  createdAt: Date;
  lastAccessedAt: Date;
  expiresAt: Date;
  isActive: boolean;
  deviceInfo: {
    userAgent: string;
    platform: string;
    language: string;
  };
}

export interface StorageMetrics {
  id: string;
  timestamp: Date;
  totalSize: number;
  inspectionCount: number;
  syncQueueCount: number;
  conflictCount: number;
  auditLogCount: number;
  userSessionCount: number;
  storageUsagePercentage: number;
  lastCleanupAt: Date;
  optimizationRecommended: boolean;
}

export interface SyncConfig {
  enabled: boolean;
  interval: number; // milliseconds
  batchSize: number;
  retryAttempts: number;
  retryDelay: number; // milliseconds
  conflictResolution: ConflictResolutionStrategy;
  autoResolve: boolean;
  networkThreshold: number; // minimum connection quality for sync
}

export interface SyncStats {
  totalOperations: number;
  completedOperations: number;
  failedOperations: number;
  pendingOperations: number;
  conflictOperations: number;
  averageSyncTime: number;
  lastSyncTime: Date | null;
  successRate: number;
  errorRate: number;
}

export interface NetworkStatus {
  online: boolean;
  connectionType: 'wifi' | 'cellular' | 'ethernet' | 'unknown';
  effectiveType: 'slow-2g' | '2g' | '3g' | '4g' | 'unknown';
  downlink: number; // Mbps
  rtt: number; // milliseconds
  quality: 'excellent' | 'good' | 'fair' | 'poor' | 'offline';
  lastChecked: Date;
}

export interface EncryptionConfig {
  algorithm: string;
  keyLength: number;
  iterations: number;
  saltLength: number;
}

export interface StorageLimits {
  maxInspections: number;
  maxSyncQueueItems: number;
  maxConflictRecords: number;
  maxAuditLogs: number;
  maxUserSessions: number;
  maxStorageSize: number; // bytes
  retentionDays: number;
}
