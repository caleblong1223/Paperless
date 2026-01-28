import apiClient from './apiClient'

export interface SunSimulatorImportSettings {
  enabled: boolean
  watchPath: string
  filePattern: string
  mappingTemplate: string
  archiveSubfolder: string
  machineIdentifier: string
}

export interface ELMachineImportSettings {
  enabled: boolean
  frontWatchPath: string
  backWatchPath: string
  imagePattern: string
  archiveSubfolder: string
  machineIdentifier: string
}

export interface ImportSettings {
  sunSimulators: SunSimulatorImportSettings[]
  elMachines: ELMachineImportSettings[]
  pollingIntervalMs: number
}

export const importSettingsApi = {
  async getSettings(): Promise<ImportSettings> {
    const response = await apiClient.get('/api/v1/import/settings')
    // Backend wraps data in { success, data }
    return (response.data?.data || response.data) as ImportSettings
  },

  async updateSettings(settings: Partial<ImportSettings>): Promise<ImportSettings> {
    const response = await apiClient.put('/api/v1/import/settings', settings)
    // Backend wraps data in { success, data }
    return (response.data?.data || response.data) as ImportSettings
  }
}

export default importSettingsApi


