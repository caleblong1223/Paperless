/**
 * File System Access Service
 * Modern file saving with File System Access API and fallback
 * Task 18.3 - File System Access API Implementation
 */

export type StartDirectory = 'downloads' | 'documents' | 'desktop';

export interface SaveFileOptions {
  suggestedName: string;
  data: Blob;
  startIn?: StartDirectory;
}

export interface SaveResult {
  success: boolean;
  filename?: string;
  method?: 'file-system-access' | 'download';
  cancelled?: boolean;
  location?: string;
  platform?: string;
  error?: string;
}

export type PlatformId = 'windows' | 'macos' | 'linux' | 'chromeos' | 'other';

export interface PlatformDetails {
  id: PlatformId;
  label: string;
  startIn: StartDirectory;
  instructions: string[];
}

export interface BrowserCompatibility {
  fileSystemAccess: boolean;
  download: boolean;
  browser: string;
  browserName: string;
  recommended: 'file-system-access' | 'download';
  features: {
    showSaveFilePicker: boolean;
    showDirectoryPicker: boolean;
    showOpenFilePicker: boolean;
  };
  platform: PlatformDetails;
}

/**
 * Modern File System Access Service
 * Uses File System Access API for Chrome/Edge with fallback to traditional download
 */
class FileSystemAccessService {
  /**
   * Determine operating system platform for tailored USB guidance
   */
  private detectPlatform(): PlatformDetails {
    if (typeof navigator === 'undefined') {
      return {
        id: 'other',
        label: 'This device',
        startIn: 'downloads',
        instructions: [
          'When prompted, pick the removable drive or any destination folder.',
          'If the drive is not listed, save to Downloads and copy the file manually.'
        ]
      };
    }

    const ua = navigator.userAgent.toLowerCase();
    const platform = (navigator.platform || '').toLowerCase();

    if (platform.includes('win')) {
      return {
        id: 'windows',
        label: 'Windows',
        startIn: 'desktop',
        instructions: [
          'In the picker, choose "This PC" and select your removable drive (e.g., D:, E:, F:).',
          'If the drive does not appear, open File Explorer to make sure it is mounted.',
          'After saving, use "Safely Remove Hardware" from the taskbar.'
        ]
      };
    }

    if (platform.includes('mac') || ua.includes('mac os')) {
      return {
        id: 'macos',
        label: 'macOS',
        startIn: 'documents',
        instructions: [
          'USB volumes appear under "Locations → External" in the picker.',
          'If the drive is hidden, open Finder first and confirm it is mounted.',
          'Use Finder → Eject before unplugging the drive after export.'
        ]
      };
    }

    if (ua.includes('cros')) {
      return {
        id: 'chromeos',
        label: 'ChromeOS',
        startIn: 'downloads',
        instructions: [
          'Select "External storage" or your USB label in the picker dialog.',
          'If the drive is not visible, open the Files app to mount it, then retry.',
          'Use the Files app menu to safely eject the USB after saving.'
        ]
      };
    }

    if (platform.includes('linux')) {
      return {
        id: 'linux',
        label: 'Linux',
        startIn: 'desktop',
        instructions: [
          'Look under "/media" or "/run/media" in the picker for your removable drive.',
          'Ensure the drive is mounted via your file manager if you do not see it.',
          'Use your desktop environment\'s "Safely Remove Drive" option after export.'
        ]
      };
    }

    return {
      id: 'other',
      label: 'This device',
      startIn: 'downloads',
      instructions: [
        'Choose your removable drive when the folder picker opens.',
        'If the drive is unavailable, save locally (Downloads) and copy the file manually.'
      ]
    };
  }

  private resolveStartDirectory(preferred?: StartDirectory): StartDirectory {
    if (preferred) return preferred;
    return this.detectPlatform().startIn;
  }

  private buildDirectoryPickerOptions(): Record<string, unknown> {
    const platform = this.detectPlatform();
    return {
      mode: 'readwrite',
      id: `usb-export-${platform.id}`,
      startIn: platform.startIn
    };
  }

  /**
   * Check if File System Access API is supported
   */
  isSupported(): boolean {
    return typeof window !== 'undefined' &&
           'showSaveFilePicker' in window &&
           'showDirectoryPicker' in window;
  }

  /**
   * Get detailed browser compatibility information
   */
  getBrowserCompatibility(): BrowserCompatibility {
    const ua = navigator.userAgent;
    let browserName = 'Unknown';
    
    if (ua.includes('Chrome') && !ua.includes('Edg')) {
      browserName = 'Chrome';
    } else if (ua.includes('Edg')) {
      browserName = 'Edge';
    } else if (ua.includes('Firefox')) {
      browserName = 'Firefox';
    } else if (ua.includes('Safari') && !ua.includes('Chrome')) {
      browserName = 'Safari';
    }

    const hasShowSaveFilePicker = 'showSaveFilePicker' in window;
    const hasShowDirectoryPicker = 'showDirectoryPicker' in window;
    const hasShowOpenFilePicker = 'showOpenFilePicker' in window;
    const fileSystemAccess = hasShowSaveFilePicker && hasShowDirectoryPicker;

    const platform = this.detectPlatform();

    return {
      fileSystemAccess,
      download: true, // Always available
      browser: ua,
      browserName,
      recommended: fileSystemAccess ? 'file-system-access' : 'download',
      features: {
        showSaveFilePicker: hasShowSaveFilePicker,
        showDirectoryPicker: hasShowDirectoryPicker,
        showOpenFilePicker: hasShowOpenFilePicker
      },
      platform
    };
  }

  /**
   * Save file using best available method
   * Automatically uses File System Access API or falls back to download
   */
  async saveFile(options: SaveFileOptions): Promise<SaveResult> {
    const { suggestedName, data, startIn } = options;
    const resolvedStart = this.resolveStartDirectory(startIn);

    if (this.isSupported()) {
      return await this.saveWithFileSystemAccess(suggestedName, data, resolvedStart);
    } else {
      return await this.saveWithDownload(suggestedName, data);
    }
  }

  /**
   * Save file using File System Access API
   * User picks exact save location
   */
  private async saveWithFileSystemAccess(
    suggestedName: string,
    data: Blob,
    startIn: StartDirectory = 'downloads'
  ): Promise<SaveResult> {
    try {
      // Determine file types based on extension
      const ext = suggestedName.split('.').pop()?.toLowerCase();
      const accept: Record<string, string[]> = {};

      switch (ext) {
        case 'csv':
          accept['text/csv'] = ['.csv'];
          break;
        case 'xlsx':
          accept['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'] = ['.xlsx'];
          break;
        case 'pdf':
          accept['application/pdf'] = ['.pdf'];
          break;
        case 'json':
          accept['application/json'] = ['.json'];
          break;
        default:
          accept['application/octet-stream'] = ['.*'];
      }

      // Show save file picker
      const handle = await window.showSaveFilePicker({
        suggestedName,
        startIn,
        types: [{
          description: 'Export Files',
          accept
        }]
      });

      // Write file
      const writable = await handle.createWritable();
      await writable.write(data);
      await writable.close();

      console.log('File saved successfully using File System Access API');

      const platform = this.detectPlatform();
      const prettyLocation =
        startIn === 'downloads'
          ? 'Downloads'
          : startIn === 'documents'
            ? 'Documents'
            : 'Desktop';

      return {
        success: true,
        filename: suggestedName,
        method: 'file-system-access',
        location: `${platform.label} • ${prettyLocation}`,
        platform: platform.label
      };

    } catch (error: any) {
      if (error.name === 'AbortError') {
        console.log('User cancelled file save');
        return {
          success: false,
          cancelled: true,
          method: 'file-system-access'
        };
      }

      console.error('File System Access API failed:', error);
      
      // Fall back to download on error
      console.log('Falling back to download method...');
      return await this.saveWithDownload(suggestedName, data);
    }
  }

  /**
   * Save file using traditional download method
   * Fallback for browsers without File System Access API
   */
  private async saveWithDownload(
    filename: string,
    data: Blob
  ): Promise<SaveResult> {
    try {
      const url = URL.createObjectURL(data);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.style.display = 'none';
      
      document.body.appendChild(a);
      a.click();
      
      // Cleanup after a short delay
      setTimeout(() => {
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
      }, 100);

      console.log('File saved using download method');

      return {
        success: true,
        filename,
        method: 'download',
        location: 'Downloads folder'
      };

    } catch (error: any) {
      console.error('Download method failed:', error);
      
      return {
        success: false,
        error: error.message,
        method: 'download'
      };
    }
  }

  /**
   * Save file to USB directory
   * User picks USB drive folder (File System Access API only)
   */
  async saveToUSBDirectory(filename: string, data: Blob): Promise<SaveResult> {
    if (!this.isSupported()) {
      console.warn('File System Access API not supported, falling back to download');
      return await this.saveWithDownload(filename, data);
    }

    try {
      const platform = this.detectPlatform();
      const pickerOptions = this.buildDirectoryPickerOptions();

      // Let user pick USB directory
      const dirHandle = await window.showDirectoryPicker(pickerOptions as any);

      // Create file in selected directory
      const fileHandle = await dirHandle.getFileHandle(filename, { create: true });
      const writable = await fileHandle.createWritable();
      await writable.write(data);
      await writable.close();

      console.log('File saved to USB directory:', dirHandle.name);

      return {
        success: true,
        filename,
        location: `${platform.label} • ${dirHandle.name}`,
        method: 'file-system-access',
        platform: platform.label
      };

    } catch (error: any) {
      if (error.name === 'AbortError') {
        console.log('User cancelled USB directory selection');
        return {
          success: false,
          cancelled: true,
          method: 'file-system-access'
        };
      }

      console.error('USB export failed:', error);
      
      // Fall back to regular save
      console.log('Falling back to file picker...');
      return await this.saveWithFileSystemAccess(filename, data, 'downloads');
    }
  }

  /**
   * Save multiple files to a directory
   * Useful for batch exports
   */
  async saveMultipleFiles(
    files: Array<{ filename: string; data: Blob }>
  ): Promise<SaveResult[]> {
    if (!this.isSupported()) {
      // Fall back to individual downloads
      const results: SaveResult[] = [];
      for (const file of files) {
        const result = await this.saveWithDownload(file.filename, file.data);
        results.push(result);
        // Small delay between downloads
        await new Promise(resolve => setTimeout(resolve, 500));
      }
      return results;
    }

    try {
      const platform = this.detectPlatform();
      const pickerOptions = this.buildDirectoryPickerOptions();

      // Let user pick directory once
      const dirHandle = await window.showDirectoryPicker(pickerOptions as any);

      const results: SaveResult[] = [];

      // Save all files to selected directory
      for (const file of files) {
        try {
          const fileHandle = await dirHandle.getFileHandle(file.filename, { create: true });
          const writable = await fileHandle.createWritable();
          await writable.write(file.data);
          await writable.close();

          results.push({
            success: true,
            filename: file.filename,
            location: `${platform.label} • ${dirHandle.name}`,
            method: 'file-system-access',
            platform: platform.label
          });
        } catch (error: any) {
          results.push({
            success: false,
            filename: file.filename,
            error: error.message,
            method: 'file-system-access'
          });
        }
      }

      return results;

    } catch (error: any) {
      if (error.name === 'AbortError') {
        return files.map(f => ({
          success: false,
          filename: f.filename,
          cancelled: true,
          method: 'file-system-access'
        }));
      }

      // Fall back to individual downloads
      const results: SaveResult[] = [];
      for (const file of files) {
        const result = await this.saveWithDownload(file.filename, file.data);
        results.push(result);
        await new Promise(resolve => setTimeout(resolve, 500));
      }
      return results;
    }
  }

  /**
   * Get user-friendly compatibility message
   */
  getCompatibilityMessage(): string {
    const compat = this.getBrowserCompatibility();
    if (compat.fileSystemAccess) {
      const firstHint = compat.platform.instructions[0];
      return `✅ ${compat.browserName} supports advanced file saving on ${compat.platform.label}. ${firstHint}`;
    }
    return `ℹ️ ${compat.browserName} will download to your default folder. Use Chrome or Edge (86+) for direct USB selection.`;
  }

  /**
   * Check if browser is recommended for best experience
   */
  isRecommendedBrowser(): boolean {
    const compat = this.getBrowserCompatibility();
    return compat.fileSystemAccess;
  }

  /**
   * Provide USB selection instructions tailored to the user platform
   */
  getUsbSelectionInstructions(): string[] {
    return [...this.detectPlatform().instructions];
  }

  /**
   * Return platform label for UI display
   */
  getPlatformLabel(): string {
    return this.detectPlatform().label;
  }
}

// Create and export singleton instance
export const fileSystemAccessService = new FileSystemAccessService();

// Export class for testing
export { FileSystemAccessService };

// Types are already exported above with interfaces

