/**
 * Conflict Resolution Service
 * 
 * Handles data conflicts during synchronization with intelligent resolution strategies.
 * Supports timestamp-based resolution, manual override, and field-level merging.
 */

import type { InspectionData, ConflictRecord, ConflictResolutionStrategy, ConflictType, ConflictSeverity } from '../types/offline';

export interface ConflictDetectionResult {
  hasConflicts: boolean;
  conflicts: ConflictRecord[];
  resolutionStrategy: ConflictResolutionStrategy;
  confidence: number; // 0-1, how confident we are in automatic resolution
}

export interface ConflictResolutionResult {
  resolved: boolean;
  resolution: ConflictRecord;
  mergedData?: InspectionData;
  requiresManualIntervention: boolean;
  resolutionNotes: string;
}

export interface ConflictResolutionConfig {
  defaultStrategy: ConflictResolutionStrategy;
  enableAutomaticResolution: boolean;
  enableFieldLevelMerging: boolean;
  timestampThreshold: number; // milliseconds
  checksumValidation: boolean;
  auditLogging: boolean;
}

export class ConflictResolutionService {
  private config: ConflictResolutionConfig;
  private conflictLog: ConflictRecord[] = [];

  constructor(config: Partial<ConflictResolutionConfig> = {}) {
    this.config = {
      defaultStrategy: 'timestamp',
      enableAutomaticResolution: true,
      enableFieldLevelMerging: true,
      timestampThreshold: 5000, // 5 seconds
      checksumValidation: true,
      auditLogging: true,
      ...config
    };
  }

  /**
   * Detect conflicts between local and server data
   */
  async detectConflicts(
    localData: InspectionData,
    serverData: InspectionData,
    operation: 'create' | 'update' | 'delete'
  ): Promise<ConflictDetectionResult> {
    const conflicts: ConflictRecord[] = [];
    let confidence = 1.0;

    // Check for basic conflicts
    if (localData.id !== serverData.id) {
      conflicts.push({
        id: crypto.randomUUID(),
        type: 'id_mismatch',
        severity: 'critical',
        localData,
        serverData,
        field: 'id',
        description: 'ID mismatch between local and server data',
        detectedAt: new Date(),
        resolved: false
      });
      confidence = 0;
    }

    // Check for version conflicts
    if (localData.version !== serverData.version) {
      conflicts.push({
        id: crypto.randomUUID(),
        type: 'version_conflict',
        severity: 'high',
        localData,
        serverData,
        field: 'version',
        description: `Version conflict: local v${localData.version} vs server v${serverData.version}`,
        detectedAt: new Date(),
        resolved: false
      });
      confidence *= 0.7;
    }

    // Check for timestamp conflicts
    const timeDiff = Math.abs(
      localData.updatedAt.getTime() - serverData.updatedAt.getTime()
    );
    if (timeDiff > this.config.timestampThreshold) {
      conflicts.push({
        id: crypto.randomUUID(),
        type: 'timestamp_conflict',
        severity: 'medium',
        localData,
        serverData,
        field: 'updatedAt',
        description: `Timestamp conflict: ${timeDiff}ms difference`,
        detectedAt: new Date(),
        resolved: false
      });
      confidence *= 0.8;
    }

    // Check for checksum conflicts
    if (this.config.checksumValidation && localData.checksum !== serverData.checksum) {
      conflicts.push({
        id: crypto.randomUUID(),
        type: 'checksum_conflict',
        severity: 'high',
        localData,
        serverData,
        field: 'checksum',
        description: 'Data integrity conflict detected',
        detectedAt: new Date(),
        resolved: false
      });
      confidence *= 0.5;
    }

    // Check for field-level conflicts
    const fieldConflicts = this.detectFieldConflicts(localData, serverData);
    conflicts.push(...fieldConflicts);
    confidence *= Math.pow(0.9, fieldConflicts.length);

    // Determine resolution strategy
    const resolutionStrategy = this.determineResolutionStrategy(conflicts, confidence);

    return {
      hasConflicts: conflicts.length > 0,
      conflicts,
      resolutionStrategy,
      confidence
    };
  }

  /**
   * Detect field-level conflicts between local and server data
   */
  private detectFieldConflicts(
    localData: InspectionData,
    serverData: InspectionData
  ): ConflictRecord[] {
    const conflicts: ConflictRecord[] = [];
    const fieldsToCheck = [
      'panelId', 'stationId', 'inspectorId', 'status', 'results',
      'notes', 'criteria', 'measurements', 'defects'
    ];

    for (const field of fieldsToCheck) {
      const localValue = (localData as any)[field];
      const serverValue = (serverData as any)[field];

      if (this.hasFieldConflict(localValue, serverValue)) {
        conflicts.push({
          id: crypto.randomUUID(),
          type: 'field_conflict',
          severity: this.getFieldConflictSeverity(field),
          localData,
          serverData,
          field,
          description: `Field conflict in ${field}: local="${localValue}" vs server="${serverValue}"`,
          detectedAt: new Date(),
          resolved: false
        });
      }
    }

    return conflicts;
  }

  /**
   * Check if two field values represent a conflict
   */
  private hasFieldConflict(localValue: any, serverValue: any): boolean {
    // Handle null/undefined cases
    if (localValue === null || localValue === undefined) {
      return serverValue !== null && serverValue !== undefined;
    }
    if (serverValue === null || serverValue === undefined) {
      return localValue !== null && localValue !== undefined;
    }

    // Handle primitive types
    if (typeof localValue !== 'object' || typeof serverValue !== 'object') {
      return localValue !== serverValue;
    }

    // Handle arrays
    if (Array.isArray(localValue) && Array.isArray(serverValue)) {
      return JSON.stringify(localValue) !== JSON.stringify(serverValue);
    }

    // Handle objects
    if (typeof localValue === 'object' && typeof serverValue === 'object') {
      return JSON.stringify(localValue) !== JSON.stringify(serverValue);
    }

    return false;
  }

  /**
   * Get severity level for field conflicts
   */
  private getFieldConflictSeverity(field: string): ConflictSeverity {
    const criticalFields = ['panelId', 'stationId', 'status'];
    const highFields = ['results', 'criteria', 'measurements'];
    
    if (criticalFields.includes(field)) return 'critical';
    if (highFields.includes(field)) return 'high';
    return 'medium';
  }

  /**
   * Determine the best resolution strategy based on conflicts
   */
  private determineResolutionStrategy(
    conflicts: ConflictRecord[],
    confidence: number
  ): ConflictResolutionStrategy {
    // If no conflicts, no resolution needed
    if (conflicts.length === 0) return 'none';

    // If confidence is very low, require manual intervention
    if (confidence < 0.3) return 'manual';

    // If there are critical conflicts, require manual intervention
    if (conflicts.some(c => c.severity === 'critical')) return 'manual';

    // If there are many conflicts, require manual intervention
    if (conflicts.length > 5) return 'manual';

    // Use configured default strategy
    return this.config.defaultStrategy;
  }

  /**
   * Resolve conflicts using the specified strategy
   */
  async resolveConflicts(
    conflicts: ConflictRecord[],
    strategy: ConflictResolutionStrategy = 'timestamp'
  ): Promise<ConflictResolutionResult[]> {
    const results: ConflictResolutionResult[] = [];

    for (const conflict of conflicts) {
      const result = await this.resolveConflict(conflict, strategy);
      results.push(result);

      // Log the resolution
      if (this.config.auditLogging) {
        this.logConflictResolution(conflict, result);
      }
    }

    return results;
  }

  /**
   * Resolve a single conflict
   */
  private async resolveConflict(
    conflict: ConflictRecord,
    strategy: ConflictResolutionStrategy
  ): Promise<ConflictResolutionResult> {
    let resolution: ConflictRecord;
    let mergedData: InspectionData | undefined;
    let requiresManualIntervention = false;
    let resolutionNotes = '';

    switch (strategy) {
      case 'timestamp':
        const timestampResult = this.resolveByTimestamp(conflict);
        resolution = timestampResult.resolution;
        mergedData = timestampResult.mergedData;
        resolutionNotes = 'Resolved using timestamp priority';
        break;

      case 'server_wins':
        resolution = this.resolveServerWins(conflict);
        mergedData = conflict.serverData;
        resolutionNotes = 'Resolved using server-wins strategy';
        break;

      case 'client_wins':
        resolution = this.resolveClientWins(conflict);
        mergedData = conflict.localData;
        resolutionNotes = 'Resolved using client-wins strategy';
        break;

      case 'merge':
        const mergeResult = this.resolveByMerge(conflict);
        resolution = mergeResult.resolution;
        mergedData = mergeResult.mergedData;
        resolutionNotes = 'Resolved using field-level merge';
        break;

      case 'manual':
        resolution = { 
          ...conflict, 
          resolved: false,
          resolutionStrategy: 'manual',
          resolutionNotes: 'Requires manual intervention'
        };
        requiresManualIntervention = true;
        resolutionNotes = 'Requires manual intervention';
        break;

      default:
        resolution = { ...conflict, resolved: false };
        requiresManualIntervention = true;
        resolutionNotes = 'Unknown resolution strategy';
    }

    return {
      resolved: !requiresManualIntervention,
      resolution,
      mergedData,
      requiresManualIntervention,
      resolutionNotes
    };
  }

  /**
   * Resolve conflict using timestamp priority
   */
  private resolveByTimestamp(conflict: ConflictRecord): {
    resolution: ConflictRecord;
    mergedData: InspectionData;
  } {
    const localTime = conflict.localData.updatedAt.getTime();
    const serverTime = conflict.serverData.updatedAt.getTime();
    
    const isLocalNewer = localTime > serverTime;
    const chosenData = isLocalNewer ? conflict.localData : conflict.serverData;
    
    const resolution: ConflictRecord = {
      ...conflict,
      resolved: true,
      resolvedAt: new Date(),
      resolutionStrategy: 'timestamp',
      resolutionNotes: `Chose ${isLocalNewer ? 'local' : 'server'} data based on timestamp`
    };

    return {
      resolution,
      mergedData: chosenData
    };
  }

  /**
   * Resolve conflict using server-wins strategy
   */
  private resolveServerWins(conflict: ConflictRecord): ConflictRecord {
    return {
      ...conflict,
      resolved: true,
      resolvedAt: new Date(),
      resolutionStrategy: 'server_wins',
      resolutionNotes: 'Server data takes precedence'
    };
  }

  /**
   * Resolve conflict using client-wins strategy
   */
  private resolveClientWins(conflict: ConflictRecord): ConflictRecord {
    return {
      ...conflict,
      resolved: true,
      resolvedAt: new Date(),
      resolutionStrategy: 'client_wins',
      resolutionNotes: 'Client data takes precedence'
    };
  }

  /**
   * Resolve conflict using field-level merge
   */
  private resolveByMerge(conflict: ConflictRecord): {
    resolution: ConflictRecord;
    mergedData: InspectionData;
  } {
    if (!this.config.enableFieldLevelMerging) {
      throw new Error('Field-level merging is disabled');
    }

    const mergedData = this.mergeInspectionData(conflict.localData, conflict.serverData);
    
    const resolution: ConflictRecord = {
      ...conflict,
      resolved: true,
      resolvedAt: new Date(),
      resolutionStrategy: 'merge',
      resolutionNotes: 'Merged data using field-level resolution'
    };

    return {
      resolution,
      mergedData
    };
  }

  /**
   * Merge two inspection data objects at the field level
   */
  private mergeInspectionData(
    localData: InspectionData,
    serverData: InspectionData
  ): InspectionData {
    const merged: InspectionData = {
      ...localData,
      ...serverData,
      // Always use the newer timestamp
      updatedAt: new Date(Math.max(
        localData.updatedAt.getTime(),
        serverData.updatedAt.getTime()
      )),
      // Increment version
      version: Math.max(localData.version, serverData.version) + 1,
      // Merge arrays and objects intelligently
      results: this.mergeArrays(localData.results, serverData.results),
      criteria: this.mergeArrays(localData.criteria, serverData.criteria),
      measurements: this.mergeObjects(localData.measurements, serverData.measurements),
      defects: this.mergeArrays(localData.defects, serverData.defects)
    };

    return merged;
  }

  /**
   * Merge two arrays, removing duplicates
   */
  private mergeArrays<T>(local: T[], server: T[]): T[] {
    const combined = [...local, ...server];
    const unique = combined.filter((item, index) => 
      combined.findIndex(other => JSON.stringify(item) === JSON.stringify(other)) === index
    );
    return unique;
  }

  /**
   * Merge two objects, with server values taking precedence for conflicts
   */
  private mergeObjects<T extends Record<string, any>>(local: T, server: T): T {
    return {
      ...local,
      ...server,
      // For nested objects, merge recursively
      ...Object.keys(server).reduce((acc, key) => {
        if (typeof server[key] === 'object' && server[key] !== null && !Array.isArray(server[key])) {
          (acc as any)[key] = this.mergeObjects((local as any)[key] || {}, server[key]);
        }
        return acc;
      }, {} as T)
    };
  }

  /**
   * Log conflict resolution for audit purposes
   */
  private logConflictResolution(
    conflict: ConflictRecord,
    result: ConflictResolutionResult
  ): void {
    const logEntry: ConflictRecord = {
      id: conflict.id,
      type: conflict.type,
      severity: conflict.severity,
      localData: conflict.localData,
      serverData: conflict.serverData,
      field: conflict.field,
      description: conflict.description,
      detectedAt: conflict.detectedAt,
      resolved: result.resolved,
      resolvedAt: result.resolved ? new Date() : undefined,
      resolutionStrategy: result.resolution.resolutionStrategy,
      resolutionNotes: result.resolution.resolutionNotes
    };

    this.conflictLog.push(logEntry);
  }

  /**
   * Get conflict resolution statistics
   */
  getConflictStats(): {
    totalConflicts: number;
    resolvedConflicts: number;
    manualInterventions: number;
    resolutionStrategies: Record<string, number>;
    averageResolutionTime: number;
  } {
    const totalConflicts = this.conflictLog.length;
    const resolvedConflicts = this.conflictLog.filter(c => c.resolved).length;
    const manualInterventions = this.conflictLog.filter(c => 
      c.resolutionStrategy === 'manual'
    ).length;

    const strategyCounts = this.conflictLog.reduce((acc, conflict) => {
      const strategy = conflict.resolutionStrategy || 'unknown';
      acc[strategy] = (acc[strategy] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);

    const resolutionTimes = this.conflictLog
      .filter(c => c.resolvedAt && c.detectedAt)
      .map(c => c.resolvedAt!.getTime() - c.detectedAt.getTime());

    const averageResolutionTime = resolutionTimes.length > 0
      ? resolutionTimes.reduce((a, b) => a + b, 0) / resolutionTimes.length
      : 0;

    return {
      totalConflicts,
      resolvedConflicts,
      manualInterventions,
      resolutionStrategies: strategyCounts,
      averageResolutionTime
    };
  }

  /**
   * Get conflicts requiring manual intervention
   */
  getManualConflicts(): ConflictRecord[] {
    return this.conflictLog.filter(c => 
      !c.resolved && c.resolutionStrategy === 'manual'
    );
  }

  /**
   * Update configuration
   */
  updateConfig(newConfig: Partial<ConflictResolutionConfig>): void {
    this.config = { ...this.config, ...newConfig };
  }

  /**
   * Clear conflict log
   */
  clearConflictLog(): void {
    this.conflictLog = [];
  }
}

// Export singleton instance
export const conflictResolutionService = new ConflictResolutionService();
