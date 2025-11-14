import { offlineDB, type InspectionData, type RetentionArchiveMetadata } from './offlineDatabase';
import { fileSystemAccessService } from './fileSystemAccessService';

export interface RetentionConfig {
  retentionYears: number;
  localRetentionDays: number;
  batchSize: number;
}

export interface ArchivePreparationOptions {
  cutoffDate?: Date;
  limit?: number;
  filename?: string;
}

export interface ArchiveOptions extends ArchivePreparationOptions {
  passphrase: string;
  saveToFile?: boolean;
}

export interface ArchivePreparation {
  records: InspectionData[];
  filename: string;
  blob: Blob;
  archiveSize: number;
  checksum: string;
  rangeStart: Date;
  rangeEnd: Date;
}

export interface ArchiveResult {
  archivedCount: number;
  filename?: string;
  checksum?: string;
  archiveSize?: number;
  saved?: boolean;
  location?: string;
  cancelled?: boolean;
  pendingSave?: boolean;
  blob?: Blob;
  message?: string;
}

class OfflineRetentionService {
  private config: RetentionConfig = {
    retentionYears: 7,
    localRetentionDays: 180,
    batchSize: 500
  };

  getConfig(): RetentionConfig {
    return { ...this.config };
  }

  updateConfig(config: Partial<RetentionConfig>): void {
    this.config = { ...this.config, ...config };
  }

  async analyzeRetentionNeeds(): Promise<{ cutoffDate: Date; candidateCount: number }> {
    const cutoffDate = this.getLocalRetentionCutoff();
    const candidateCount = await offlineDB.countArchiveCandidates(cutoffDate);
    return {
      cutoffDate,
      candidateCount
    };
  }

  async prepareArchive(passphrase: string, options: ArchivePreparationOptions = {}): Promise<ArchivePreparation | null> {
    if (!passphrase || passphrase.trim().length < 8) {
      throw new Error('Retention archive passphrase must be at least 8 characters.');
    }

    const cutoffDate = options.cutoffDate ?? this.getLocalRetentionCutoff();
    const limit = options.limit ?? this.config.batchSize;

    const records = await offlineDB.getArchiveCandidates(cutoffDate, limit);
    if (records.length === 0) {
      return null;
    }

    const rangeStart = new Date(Math.min(...records.map(record => new Date(record.timestamp).getTime())));
    const rangeEnd = new Date(Math.max(...records.map(record => new Date(record.timestamp).getTime())));
    const filename = options.filename ?? this.buildArchiveFilename(rangeStart, rangeEnd);

    const { envelope, checksum } = await this.generateArchiveEnvelope(records, passphrase, rangeStart, rangeEnd);
    const blob = new Blob([JSON.stringify(envelope, null, 2)], { type: 'application/json' });

    return {
      records,
      filename,
      blob,
      archiveSize: blob.size,
      checksum,
      rangeStart,
      rangeEnd
    };
  }

  async saveArchive(options: ArchiveOptions): Promise<ArchiveResult> {
    const preparation = await this.prepareArchive(options.passphrase, options);
    if (!preparation) {
      return {
        archivedCount: 0,
        message: 'No inspections are eligible for archival.'
      };
    }

    const shouldSaveToFile = options.saveToFile !== false && typeof window !== 'undefined';
    let saved = false;
    let location: string | undefined;

    if (shouldSaveToFile) {
      try {
        const result = await fileSystemAccessService.saveToUSBDirectory(preparation.filename, preparation.blob);
        if (result.cancelled) {
          return {
            archivedCount: 0,
            filename: preparation.filename,
            cancelled: true,
            message: 'Archive save cancelled by user.'
          };
        }
        if (!result.success) {
          return {
            archivedCount: 0,
            filename: preparation.filename,
            blob: preparation.blob,
            pendingSave: true,
            message: result.error ?? 'Unable to save archive file.'
          };
        }
        saved = true;
        location = result.location;
      } catch (error: any) {
        return {
          archivedCount: 0,
          filename: preparation.filename,
          blob: preparation.blob,
          pendingSave: true,
          message: error?.message ?? 'Failed to save archive file.'
        };
      }
    } else {
      return {
        archivedCount: preparation.records.length,
        filename: preparation.filename,
        checksum: preparation.checksum,
        archiveSize: preparation.archiveSize,
        pendingSave: true,
        blob: preparation.blob,
        message: 'Archive prepared. Save the returned blob to removable media and then call `finalizeArchive()`.'
      };
    }

    await this.finalizeArchive(preparation, {
      archiveFile: preparation.filename,
      archiveLocation: location,
      archiveChecksum: preparation.checksum,
      archiveSize: preparation.archiveSize,
      rangeStart: preparation.rangeStart,
      rangeEnd: preparation.rangeEnd
    });

    return {
      archivedCount: preparation.records.length,
      filename: preparation.filename,
      checksum: preparation.checksum,
      archiveSize: preparation.archiveSize,
      saved,
      location
    };
  }

  async finalizeArchive(preparation: ArchivePreparation, metadata: RetentionArchiveMetadata): Promise<void> {
    await offlineDB.markRecordsArchived(preparation.records, metadata);
  }

  private getLocalRetentionCutoff(): Date {
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - this.config.localRetentionDays);
    return cutoff;
  }

  private buildArchiveFilename(rangeStart: Date, rangeEnd: Date): string {
    const start = this.formatDate(rangeStart);
    const end = this.formatDate(rangeEnd);
    return `inspections-archive-${start}-${end}.json.enc`;
  }

  private formatDate(date: Date): string {
    const year = date.getFullYear();
    const month = `${date.getMonth() + 1}`.padStart(2, '0');
    const day = `${date.getDate()}`.padStart(2, '0');
    return `${year}${month}${day}`;
  }

  private async generateArchiveEnvelope(
    records: InspectionData[],
    passphrase: string,
    rangeStart: Date,
    rangeEnd: Date
  ): Promise<{ envelope: any; checksum: string }> {
    const payload = {
      version: 1,
      generatedAt: new Date().toISOString(),
      retention: {
        retentionYears: this.config.retentionYears,
        localRetentionDays: this.config.localRetentionDays
      },
      records
    };

    const encryption = await this.encryptPayloadWithPassphrase(payload, passphrase);

    const envelope = {
      schema: 'com.crossroads.retention.archive',
      version: 1,
      generatedAt: new Date().toISOString(),
      recordType: 'inspection',
      recordCount: records.length,
      range: {
        start: rangeStart.toISOString(),
        end: rangeEnd.toISOString()
      },
      encryption: {
        algorithm: encryption.algorithm,
        keyDerivation: {
          method: 'PBKDF2',
          hash: 'SHA-256',
          iterations: encryption.iterations,
          salt: encryption.salt
        },
        iv: encryption.iv
      },
      ciphertext: encryption.ciphertext
    };

    const checksum = await this.computeChecksum(JSON.stringify(envelope));

    return { envelope, checksum };
  }

  private async encryptPayloadWithPassphrase(payload: any, passphrase: string): Promise<{
    algorithm: 'AES-GCM';
    iterations: number;
    salt: string;
    iv: string;
    ciphertext: string;
  }> {
    const cryptoAPI = this.getCrypto();
    if (!cryptoAPI?.subtle) {
      throw new Error('Secure encryption is not supported in this environment.');
    }

    const iterations = 250000;
    const salt = cryptoAPI.getRandomValues(new Uint8Array(16));
    const iv = cryptoAPI.getRandomValues(new Uint8Array(12));

    const passphraseBuffer = new TextEncoder().encode(passphrase);
    const keyMaterial = await cryptoAPI.subtle.importKey(
      'raw',
      passphraseBuffer,
      'PBKDF2',
      false,
      ['deriveKey']
    );

    const key = await cryptoAPI.subtle.deriveKey(
      {
        name: 'PBKDF2',
        salt,
        iterations,
        hash: 'SHA-256'
      },
      keyMaterial,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt']
    );

    const encodedPayload = new TextEncoder().encode(JSON.stringify(payload));
    const cipherBuffer = await cryptoAPI.subtle.encrypt(
      { name: 'AES-GCM', iv },
      key,
      encodedPayload
    );

    return {
      algorithm: 'AES-GCM',
      iterations,
      salt: this.arrayBufferToBase64(salt.buffer),
      iv: this.arrayBufferToBase64(iv.buffer),
      ciphertext: this.arrayBufferToBase64(cipherBuffer)
    };
  }

  private async computeChecksum(content: string): Promise<string> {
    const cryptoAPI = this.getCrypto();
    if (cryptoAPI?.subtle) {
      const buffer = new TextEncoder().encode(content);
      const digest = await cryptoAPI.subtle.digest('SHA-256', buffer);
      return Array.from(new Uint8Array(digest))
        .map(byte => byte.toString(16).padStart(2, '0'))
        .join('');
    }

    // Lightweight fallback checksum
    let hash = 0;
    for (let i = 0; i < content.length; i++) {
      hash = (hash << 5) - hash + content.charCodeAt(i);
      hash |= 0;
    }
    return `legacy-${(hash >>> 0).toString(16)}`;
  }

  private arrayBufferToBase64(buffer: ArrayBuffer): string {
    const bytes = new Uint8Array(buffer);
    if (typeof btoa === 'function') {
      let binary = '';
      bytes.forEach(byte => {
        binary += String.fromCharCode(byte);
      });
      return btoa(binary);
    }
    if (typeof Buffer !== 'undefined') {
      return Buffer.from(bytes).toString('base64');
    }
    let binary = '';
    bytes.forEach(byte => {
      binary += String.fromCharCode(byte);
    });
    return binary;
  }

  private getCrypto(): Crypto | null {
    if (typeof window !== 'undefined' && window.crypto) {
      return window.crypto;
    }
    if (typeof globalThis !== 'undefined' && (globalThis as any).crypto) {
      return (globalThis as any).crypto as Crypto;
    }
    if (typeof globalThis !== 'undefined' && (globalThis as any).webkitCrypto) {
      return (globalThis as any).webkitCrypto as Crypto;
    }
    return null;
  }
}

export const offlineRetentionService = new OfflineRetentionService();

export default offlineRetentionService;

