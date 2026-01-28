import { WifiIcon, DevicePhoneMobileIcon, ComputerDesktopIcon, PlusIcon, TrashIcon, PrinterIcon } from '@heroicons/react/24/outline'
import { useState, useEffect } from 'react'
import { useSearchParams } from 'react-router-dom'
import PWAInstallPrompt from '../components/PWAInstallPrompt'
import { useAuth } from '../contexts/AuthContext'
import importSettingsApi, { type ImportSettings } from '../services/importSettingsApi'
import PrintSettingsTab from '../components/settings/PrintSettingsTab'
import Modal from '../components/ui/Modal'
import Input from '../components/ui/Input'
import Button from '../components/ui/Button'

export default function Settings() {
  const { user } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()
  const tabFromUrl = searchParams.get('tab') as 'general' | 'machine-import' | 'print-settings' | null
  const [activeTab, setActiveTab] = useState<'general' | 'machine-import' | 'print-settings'>(
    tabFromUrl && ['general', 'machine-import', 'print-settings'].includes(tabFromUrl) 
      ? tabFromUrl 
      : 'general'
  )

  // Update URL when tab changes
  const handleTabChange = (tab: 'general' | 'machine-import' | 'print-settings') => {
    setActiveTab(tab)
    setSearchParams({ tab })
  }
  const [showInstallPrompt, setShowInstallPrompt] = useState(false)
  const [isPWAInstalled, setIsPWAInstalled] = useState(false)
  const [importSettings, setImportSettings] = useState<ImportSettings | null>(null)
  const [isLoadingImportSettings, setIsLoadingImportSettings] = useState(false)
  const [savingImportSettings, setSavingImportSettings] = useState(false)
  const [importSettingsError, setImportSettingsError] = useState<string | null>(null)
  const [showDeleteSunSimModal, setShowDeleteSunSimModal] = useState(false)
  const [showDeleteELMachineModal, setShowDeleteELMachineModal] = useState(false)
  const [deletingSunSimIndex, setDeletingSunSimIndex] = useState<number | null>(null)
  const [deletingELMachineIndex, setDeletingELMachineIndex] = useState<number | null>(null)
  const [deleteSunSimConfirmation, setDeleteSunSimConfirmation] = useState('')
  const [deleteELMachineConfirmation, setDeleteELMachineConfirmation] = useState('')
  
  // Check if PWA is already installed
  useEffect(() => {
    const checkIfInstalled = () => {
      const isInstalled = window.matchMedia('(display-mode: standalone)').matches
      setIsPWAInstalled(isInstalled)
      return isInstalled
    }
    
    // Check immediately
    checkIfInstalled()
    
    // Listen for changes (in case user installs while on this page)
    const mediaQuery = window.matchMedia('(display-mode: standalone)')
    const handleChange = (e: MediaQueryListEvent) => {
      setIsPWAInstalled(e.matches)
    }
    
    mediaQuery.addEventListener('change', handleChange)
    
    return () => {
      mediaQuery.removeEventListener('change', handleChange)
    }
  }, [])

  // Load import settings (Sun Simulator & EL folder watchers)
  useEffect(() => {
    const loadImportSettings = async () => {
      try {
        setIsLoadingImportSettings(true)
        setImportSettingsError(null)
        const settings = await importSettingsApi.getSettings()
        setImportSettings(settings)
      } catch (error: any) {
        console.error('Failed to load import settings:', error)
        setImportSettingsError(error?.message || 'Failed to load import settings')
      } finally {
        setIsLoadingImportSettings(false)
      }
    }

    loadImportSettings()
  }, [])

  const handleSaveImportSettings = async () => {
    if (!importSettings) return
    try {
      setSavingImportSettings(true)
      setImportSettingsError(null)
      const updated = await importSettingsApi.updateSettings(importSettings)
      setImportSettings(updated)
    } catch (error: any) {
      console.error('Failed to save import settings:', error)
      setImportSettingsError(error?.message || 'Failed to save import settings')
    } finally {
      setSavingImportSettings(false)
    }
  }

  const handleAddSunSimulator = () => {
    if (!importSettings) return
    const newSunSim = {
      enabled: false,
      watchPath: '',
      filePattern: '*.csv',
      mappingTemplate: 'SUN_SIMULATOR',
      archiveSubfolder: 'archive',
      machineIdentifier: `Sun Simulator ${(importSettings.sunSimulators?.length || 0) + 1}`
    }
    setImportSettings({
      ...importSettings,
      sunSimulators: [...(importSettings.sunSimulators || []), newSunSim]
    })
  }

  const handleRemoveSunSimulator = (index: number) => {
    if (!importSettings || !importSettings.sunSimulators) return
    if (importSettings.sunSimulators.length <= 1) {
      setImportSettingsError('At least one Sun Simulator configuration is required')
      return
    }
    setDeletingSunSimIndex(index)
    setDeleteSunSimConfirmation('')
    setShowDeleteSunSimModal(true)
  }

  const handleConfirmRemoveSunSimulator = () => {
    if (deletingSunSimIndex === null || !importSettings || !importSettings.sunSimulators) return
    
    const sunSim = importSettings.sunSimulators[deletingSunSimIndex]
    const expectedConfirmation = sunSim?.machineIdentifier || 'DELETE'
    
    if (deleteSunSimConfirmation.trim() !== expectedConfirmation && deleteSunSimConfirmation.trim() !== 'DELETE') {
      setImportSettingsError(`Please type "${expectedConfirmation}" or "DELETE" to confirm deletion`)
      return
    }
    
    const updated = importSettings.sunSimulators.filter((_, i) => i !== deletingSunSimIndex)
    setImportSettings({
      ...importSettings,
      sunSimulators: updated
    })
    setImportSettingsError(null)
    setShowDeleteSunSimModal(false)
    setDeletingSunSimIndex(null)
    setDeleteSunSimConfirmation('')
  }

  const handleAddELMachine = () => {
    if (!importSettings) return
    const newELMachine = {
      enabled: false,
      frontWatchPath: '',
      backWatchPath: '',
      imagePattern: '*.jpg;*.jpeg;*.png',
      archiveSubfolder: 'archive',
      machineIdentifier: `EL Machine ${(importSettings.elMachines?.length || 0) + 1}`
    }
    setImportSettings({
      ...importSettings,
      elMachines: [...(importSettings.elMachines || []), newELMachine]
    })
  }

  const handleRemoveELMachine = (index: number) => {
    if (!importSettings || !importSettings.elMachines) return
    if (importSettings.elMachines.length <= 1) {
      setImportSettingsError('At least one EL Machine configuration is required')
      return
    }
    setDeletingELMachineIndex(index)
    setDeleteELMachineConfirmation('')
    setShowDeleteELMachineModal(true)
  }

  const handleConfirmRemoveELMachine = () => {
    if (deletingELMachineIndex === null || !importSettings || !importSettings.elMachines) return
    
    const elMachine = importSettings.elMachines[deletingELMachineIndex]
    const expectedConfirmation = elMachine?.machineIdentifier || 'DELETE'
    
    if (deleteELMachineConfirmation.trim() !== expectedConfirmation && deleteELMachineConfirmation.trim() !== 'DELETE') {
      setImportSettingsError(`Please type "${expectedConfirmation}" or "DELETE" to confirm deletion`)
      return
    }
    
    const updated = importSettings.elMachines.filter((_, i) => i !== deletingELMachineIndex)
    setImportSettings({
      ...importSettings,
      elMachines: updated
    })
    setImportSettingsError(null)
    setShowDeleteELMachineModal(false)
    setDeletingELMachineIndex(null)
    setDeleteELMachineConfirmation('')
  }

  return (
    <div className="space-y-6 pb-8 w-full">
      {/* Header */}
      <div className="lg:hidden">
        <h1 className="text-2xl font-bold text-gray-900 mb-2">Settings</h1>
        <p className="text-gray-600">Configure system settings and preferences</p>
      </div>

      {/* Tabs */}
      <div className="border-b border-gray-200">
        <nav className="-mb-px flex space-x-8" aria-label="Tabs">
          <button
            onClick={() => handleTabChange('general')}
            className={`
              py-4 px-1 border-b-2 font-medium text-sm
              ${activeTab === 'general'
                ? 'border-green-500 text-green-600'
                : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
              }
            `}
          >
            General
          </button>
          <button
            onClick={() => handleTabChange('machine-import')}
            className={`
              py-4 px-1 border-b-2 font-medium text-sm
              ${activeTab === 'machine-import'
                ? 'border-green-500 text-green-600'
                : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
              }
            `}
          >
            Machine Import
          </button>
          <button
            onClick={() => handleTabChange('print-settings')}
            className={`
              py-4 px-1 border-b-2 font-medium text-sm flex items-center
              ${activeTab === 'print-settings'
                ? 'border-green-500 text-green-600'
                : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
              }
            `}
          >
            <PrinterIcon className="h-4 w-4 mr-1" />
            Print Settings
          </button>
        </nav>
      </div>

      {/* Tab Content */}
      {activeTab === 'general' && (
        <div className="space-y-6">
          {/* System Status */}
      <div className="card">
        <h3 className="text-lg font-medium text-gray-900 mb-4">System Status</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="flex items-center justify-between p-4 bg-gray-50 rounded-lg">
            <div className="flex items-center">
              <WifiIcon className="h-5 w-5 text-gray-400 mr-3" />
              <span className="text-sm font-medium text-gray-900">Network</span>
            </div>
            <span className="status-success">Connected</span>
          </div>
          <div className="flex items-center justify-between p-4 bg-gray-50 rounded-lg">
            <div className="flex items-center">
              <DevicePhoneMobileIcon className="h-5 w-5 text-gray-400 mr-3" />
              <span className="text-sm font-medium text-gray-900">Device</span>
            </div>
            <span className="status-info">Tablet</span>
          </div>
        </div>
      </div>

      {/* PWA Installation - Only show if not already installed */}
      {!isPWAInstalled && (
        <div className="card">
          <h3 className="text-lg font-medium text-gray-900 mb-4">Install App</h3>
          <div className="text-center p-6">
            <ComputerDesktopIcon className="h-12 w-12 text-green-500 mx-auto mb-3" />
            <h4 className="text-lg font-medium text-gray-900 mb-2">Install App</h4>
            <p className="text-gray-600 mb-4">Add to your home screen</p>
            <button 
              onClick={() => setShowInstallPrompt(true)}
              className="touch-button btn-primary px-8 py-3 text-lg"
            >
              Install App
            </button>
          </div>
        </div>
      )}
      
      {/* PWA Already Installed - Show success message */}
      {isPWAInstalled && (
        <div className="card">
          <h3 className="text-lg font-medium text-gray-900 mb-4">App Status</h3>
          <div className="text-center p-6">
            <ComputerDesktopIcon className="h-12 w-12 text-green-500 mx-auto mb-3" />
            <h4 className="text-lg font-medium text-gray-900 mb-2">App Installed</h4>
            <p className="text-gray-600 mb-4">You can access this app from your home screen</p>
            <div className="inline-flex items-center px-4 py-2 bg-green-100 text-green-800 rounded-full text-sm font-medium">
              <span className="w-2 h-2 bg-green-500 rounded-full mr-2"></span>
              Installed Successfully
            </div>
          </div>
        </div>
      )}
      
      {/* Station Configuration */}
      <div className="card">
        <h3 className="text-lg font-medium text-gray-900 mb-4">Station Configuration</h3>
        <div className="space-y-4">
          <div className="form-group">
            <label htmlFor="settingsStationId" className="label">Station ID</label>
            <select id="settingsStationId" className="input">
              <option value="">Select Station</option>
              <option value="1">Line 1 - Station 1: Assembly & EL</option>
              <option value="2">Line 1 - Station 2: Framing</option>
              <option value="3">Line 1 - Station 3: Junction Box</option>
              <option value="4">Line 1 - Station 4: Performance & Final</option>
            </select>
          </div>
          <div className="form-group">
            <label htmlFor="operator" className="label">Operator Name</label>
            <input
              type="text"
              id="operator"
              className="input"
              placeholder="Enter operator name"
            />
          </div>
        </div>
      </div>

          {/* Scanner Configuration */}
      <div className="card">
        <h3 className="text-lg font-medium text-gray-900 mb-4">Scanner Configuration</h3>
        <div className="space-y-4">
          <div className="form-group">
            <label htmlFor="scannerType" className="label">Scanner Type</label>
            <select id="scannerType" className="input">
              <option value="">Select Scanner</option>
              <option value="bluetooth">Bluetooth Scanner</option>
              <option value="usb">USB Scanner</option>
              <option value="camera">Camera Scanner</option>
            </select>
          </div>
          <div className="form-group">
            <label htmlFor="scanDelay" className="label">Scan Delay (ms)</label>
            <input
              type="number"
              id="scanDelay"
              className="input"
              placeholder="500"
              min="0"
              max="2000"
            />
          </div>
        </div>
      </div>

      {/* Data Management */}
      <div className="card">
        <h3 className="text-lg font-medium text-gray-900 mb-4">Data Management</h3>
        <div className="space-y-4">
          <div className="flex items-center justify-between p-4 bg-gray-50 rounded-lg">
            <div>
              <h4 className="text-sm font-medium text-gray-900">Offline Storage</h4>
              <p className="text-sm text-gray-500">Local data storage capacity</p>
            </div>
            <span className="text-sm font-medium text-gray-900">0 / 800 panels</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <button className="touch-button btn-secondary">
              Export Data
            </button>
            <button className="touch-button btn-secondary">
              Clear Cache
            </button>
          </div>
        </div>
      </div>

          {/* About */}
          <div className="card">
            <h3 className="text-lg font-medium text-gray-900 mb-4">About</h3>
            <div className="space-y-3">
              <div className="flex justify-between">
                <span className="text-gray-600">App Version</span>
                <span className="font-medium">1.0.0</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-600">Build Date</span>
                <span className="font-medium">{new Date().toLocaleDateString()}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-600">Database Version</span>
                <span className="font-medium">1.0.0</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'machine-import' && (
        <div className="space-y-6">
          {/* Machine Import Settings */}
          <div className="card">
            <h3 className="text-lg font-medium text-gray-900 mb-4">Machine Import Settings</h3>
            {importSettingsError && (
              <div className="mb-3 text-sm text-red-600">{importSettingsError}</div>
            )}
            {isLoadingImportSettings || !importSettings ? (
              <div className="text-sm text-gray-500">Loading import settings...</div>
            ) : (
              <div className="space-y-8">
                {/* Sun Simulators */}
                <div>
                  <div className="flex items-center justify-between mb-4">
                    <h4 className="text-md font-semibold text-gray-900">Sun Simulator Folder Watchers</h4>
                    <button
                      onClick={handleAddSunSimulator}
                      className="flex items-center space-x-1 px-3 py-1.5 text-sm font-medium text-green-600 hover:text-green-700 hover:bg-green-50 rounded-md transition-colors"
                    >
                      <PlusIcon className="h-4 w-4" />
                      <span>Add Sun Simulator</span>
                    </button>
                  </div>
                  <div className="space-y-6">
                    {importSettings.sunSimulators?.map((sunSim, index) => (
                      <div key={index} className="border border-gray-200 rounded-lg p-4 bg-gray-50 relative">
                        <div className="flex items-center justify-between mb-3">
                          <h5 className="text-sm font-medium text-gray-700">
                            {sunSim.machineIdentifier || `Sun Simulator ${index + 1}`}
                          </h5>
                          {importSettings.sunSimulators && importSettings.sunSimulators.length > 1 && (
                            <button
                              onClick={() => handleRemoveSunSimulator(index)}
                              className="flex items-center space-x-1 px-2 py-1 text-sm text-red-600 hover:text-red-700 hover:bg-red-50 rounded-md transition-colors"
                              title="Remove Sun Simulator"
                            >
                              <TrashIcon className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                        <div className="space-y-3">
                          <div className="flex items-center justify-between">
                            <label className="flex items-center space-x-2">
                              <input
                                type="checkbox"
                                className="h-4 w-4 text-green-600 border-gray-300 rounded"
                                checked={sunSim.enabled}
                                onChange={(e) => {
                                  const updated = [...importSettings.sunSimulators];
                                  updated[index] = { ...updated[index], enabled: e.target.checked };
                                  setImportSettings({ ...importSettings, sunSimulators: updated });
                                }}
                              />
                              <span className="text-sm text-gray-800">Enable automatic import from folder</span>
                            </label>
                          </div>
                          <div className="form-group">
                            <label className="label" htmlFor={`sunSimPath-${index}`}>
                              Sun Simulator Folder Path
                            </label>
                            <input
                              id={`sunSimPath-${index}`}
                              type="text"
                              className="input"
                              placeholder="e.g. \\\\SUNSIM-PC\\Exports or /mnt/sunsim"
                              value={sunSim.watchPath}
                              onChange={(e) => {
                                const updated = [...importSettings.sunSimulators];
                                updated[index] = { ...updated[index], watchPath: e.target.value };
                                setImportSettings({ ...importSettings, sunSimulators: updated });
                              }}
                            />
                            <p className="text-xs text-gray-500 mt-1">
                              Network folder where the Sun Simulator PC drops CSV files.
                            </p>
                          </div>
                          <div className="form-group">
                            <label className="label" htmlFor={`sunSimMachineId-${index}`}>
                              Machine Identifier
                            </label>
                            <input
                              id={`sunSimMachineId-${index}`}
                              type="text"
                              className="input"
                              placeholder="e.g. Sun Simulator 1, Sun Simulator 2"
                              value={sunSim.machineIdentifier}
                              onChange={(e) => {
                                const updated = [...importSettings.sunSimulators];
                                updated[index] = { ...updated[index], machineIdentifier: e.target.value };
                                setImportSettings({ ...importSettings, sunSimulators: updated });
                              }}
                            />
                            <p className="text-xs text-gray-500 mt-1">
                              Identifier for this sun simulator (e.g., "Sun Simulator 1" for Line 1, "Sun Simulator 2" for Line 2).
                              This will be shown as the source in panel history.
                            </p>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* EL Machines */}
                <div>
                  <div className="flex items-center justify-between mb-4">
                    <h4 className="text-md font-semibold text-gray-900">EL Machine Folder Watchers</h4>
                    <button
                      onClick={handleAddELMachine}
                      className="flex items-center space-x-1 px-3 py-1.5 text-sm font-medium text-green-600 hover:text-green-700 hover:bg-green-50 rounded-md transition-colors"
                    >
                      <PlusIcon className="h-4 w-4" />
                      <span>Add EL Machine</span>
                    </button>
                  </div>
                  <div className="space-y-6">
                    {importSettings.elMachines?.map((elMachine, index) => (
                      <div key={index} className="border border-gray-200 rounded-lg p-4 bg-gray-50 relative">
                        <div className="flex items-center justify-between mb-3">
                          <h5 className="text-sm font-medium text-gray-700">
                            {elMachine.machineIdentifier || `EL Machine ${index + 1}`}
                          </h5>
                          {importSettings.elMachines && importSettings.elMachines.length > 1 && (
                            <button
                              onClick={() => handleRemoveELMachine(index)}
                              className="flex items-center space-x-1 px-2 py-1 text-sm text-red-600 hover:text-red-700 hover:bg-red-50 rounded-md transition-colors"
                              title="Remove EL Machine"
                            >
                              <TrashIcon className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                        <div className="space-y-3">
                          <div className="flex items-center justify-between">
                            <label className="flex items-center space-x-2">
                              <input
                                type="checkbox"
                                className="h-4 w-4 text-green-600 border-gray-300 rounded"
                                checked={elMachine.enabled}
                                onChange={(e) => {
                                  const updated = [...importSettings.elMachines];
                                  updated[index] = { ...updated[index], enabled: e.target.checked };
                                  setImportSettings({ ...importSettings, elMachines: updated });
                                }}
                              />
                              <span className="text-sm text-gray-800">Enable automatic EL image import</span>
                            </label>
                          </div>
                          <div className="form-group">
                            <label className="label" htmlFor={`elFrontPath-${index}`}>
                              EL Front Image Folder Path
                            </label>
                            <input
                              id={`elFrontPath-${index}`}
                              type="text"
                              className="input"
                              placeholder="e.g. \\\\EL-PC\\FrontImages or /mnt/el/front"
                              value={elMachine.frontWatchPath}
                              onChange={(e) => {
                                const updated = [...importSettings.elMachines];
                                updated[index] = { ...updated[index], frontWatchPath: e.target.value };
                                setImportSettings({ ...importSettings, elMachines: updated });
                              }}
                            />
                            <p className="text-xs text-gray-500 mt-1">
                              Network folder where the EL machine saves front image files. File name should start with the panel barcode.
                            </p>
                          </div>
                          <div className="form-group">
                            <label className="label" htmlFor={`elBackPath-${index}`}>
                              EL Back Image Folder Path
                            </label>
                            <input
                              id={`elBackPath-${index}`}
                              type="text"
                              className="input"
                              placeholder="e.g. \\\\EL-PC\\BackImages or /mnt/el/back"
                              value={elMachine.backWatchPath}
                              onChange={(e) => {
                                const updated = [...importSettings.elMachines];
                                updated[index] = { ...updated[index], backWatchPath: e.target.value };
                                setImportSettings({ ...importSettings, elMachines: updated });
                              }}
                            />
                            <p className="text-xs text-gray-500 mt-1">
                              Network folder where the EL machine saves back image files. File name should start with the panel barcode.
                            </p>
                          </div>
                          <div className="form-group">
                            <label className="label" htmlFor={`elMachineId-${index}`}>
                              Machine Identifier
                            </label>
                            <input
                              id={`elMachineId-${index}`}
                              type="text"
                              className="input"
                              placeholder="e.g. Line 1 EL, Line 2 EL 1, Line 2 EL 2"
                              value={elMachine.machineIdentifier}
                              onChange={(e) => {
                                const updated = [...importSettings.elMachines];
                                updated[index] = { ...updated[index], machineIdentifier: e.target.value };
                                setImportSettings({ ...importSettings, elMachines: updated });
                              }}
                            />
                            <p className="text-xs text-gray-500 mt-1">
                              Identifier for this EL machine (e.g., "Line 1 EL", "Line 2 EL 1", "Line 2 EL 2").
                              This will be shown as the source in panel history.
                            </p>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Save Button */}
                <div className="flex justify-end">
                  <button
                    onClick={handleSaveImportSettings}
                    className="touch-button btn-primary px-6 py-2 text-sm"
                    disabled={savingImportSettings}
                  >
                    {savingImportSettings ? 'Saving...' : 'Save Import Settings'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === 'print-settings' && (
        <PrintSettingsTab />
      )}
      
      {/* PWA Install Prompt Modal */}
      <PWAInstallPrompt 
        isVisible={showInstallPrompt} 
        onClose={() => setShowInstallPrompt(false)} 
      />

      {/* Delete Sun Simulator Confirmation Modal */}
      <Modal
        isOpen={showDeleteSunSimModal}
        onClose={() => {
          setShowDeleteSunSimModal(false)
          setDeletingSunSimIndex(null)
          setDeleteSunSimConfirmation('')
        }}
        title="Delete Sun Simulator Configuration"
        size="md"
      >
        <div className="space-y-4">
          <div className="text-sm text-gray-600">
            Are you sure you want to delete the Sun Simulator configuration{' '}
            <strong>"{deletingSunSimIndex !== null && importSettings?.sunSimulators ? importSettings.sunSimulators[deletingSunSimIndex]?.machineIdentifier : ''}"</strong>?
          </div>
          <div className="text-xs text-gray-500">
            This action cannot be undone. You must save the settings for this change to take effect.
          </div>
          <div className="bg-red-50 border border-red-200 rounded-md p-3">
            <p className="text-sm text-red-800 mb-2">
              <strong>Type verification required:</strong> To confirm deletion, please type the machine identifier below.
            </p>
            <Input
              value={deleteSunSimConfirmation}
              onChange={(e) => setDeleteSunSimConfirmation(e.target.value)}
              placeholder={`Type "${deletingSunSimIndex !== null && importSettings?.sunSimulators ? importSettings.sunSimulators[deletingSunSimIndex]?.machineIdentifier || 'DELETE' : 'DELETE'}" to confirm`}
              className="bg-white"
            />
            <p className="text-xs text-red-700 mt-1">
              Type <strong>"{deletingSunSimIndex !== null && importSettings?.sunSimulators ? importSettings.sunSimulators[deletingSunSimIndex]?.machineIdentifier || 'DELETE' : 'DELETE'}"</strong> or <strong>"DELETE"</strong> to enable deletion
            </p>
          </div>
          <div className="flex justify-end gap-3 pt-4">
            <Button
              onClick={() => {
                setShowDeleteSunSimModal(false)
                setDeletingSunSimIndex(null)
                setDeleteSunSimConfirmation('')
              }}
              variant="secondary"
            >
              Cancel
            </Button>
            <Button
              onClick={handleConfirmRemoveSunSimulator}
              variant="primary"
              className="bg-red-600 hover:bg-red-700 text-white"
              disabled={
                deletingSunSimIndex === null ||
                (deleteSunSimConfirmation.trim() !== (deletingSunSimIndex !== null && importSettings?.sunSimulators ? importSettings.sunSimulators[deletingSunSimIndex]?.machineIdentifier || 'DELETE' : 'DELETE') &&
                 deleteSunSimConfirmation.trim() !== 'DELETE')
              }
            >
              Delete Configuration
            </Button>
          </div>
        </div>
      </Modal>

      {/* Delete EL Machine Confirmation Modal */}
      <Modal
        isOpen={showDeleteELMachineModal}
        onClose={() => {
          setShowDeleteELMachineModal(false)
          setDeletingELMachineIndex(null)
          setDeleteELMachineConfirmation('')
        }}
        title="Delete EL Machine Configuration"
        size="md"
      >
        <div className="space-y-4">
          <div className="text-sm text-gray-600">
            Are you sure you want to delete the EL Machine configuration{' '}
            <strong>"{deletingELMachineIndex !== null && importSettings?.elMachines ? importSettings.elMachines[deletingELMachineIndex]?.machineIdentifier : ''}"</strong>?
          </div>
          <div className="text-xs text-gray-500">
            This action cannot be undone. You must save the settings for this change to take effect.
          </div>
          <div className="bg-red-50 border border-red-200 rounded-md p-3">
            <p className="text-sm text-red-800 mb-2">
              <strong>Type verification required:</strong> To confirm deletion, please type the machine identifier below.
            </p>
            <Input
              value={deleteELMachineConfirmation}
              onChange={(e) => setDeleteELMachineConfirmation(e.target.value)}
              placeholder={`Type "${deletingELMachineIndex !== null && importSettings?.elMachines ? importSettings.elMachines[deletingELMachineIndex]?.machineIdentifier || 'DELETE' : 'DELETE'}" to confirm`}
              className="bg-white"
            />
            <p className="text-xs text-red-700 mt-1">
              Type <strong>"{deletingELMachineIndex !== null && importSettings?.elMachines ? importSettings.elMachines[deletingELMachineIndex]?.machineIdentifier || 'DELETE' : 'DELETE'}"</strong> or <strong>"DELETE"</strong> to enable deletion
            </p>
          </div>
          <div className="flex justify-end gap-3 pt-4">
            <Button
              onClick={() => {
                setShowDeleteELMachineModal(false)
                setDeletingELMachineIndex(null)
                setDeleteELMachineConfirmation('')
              }}
              variant="secondary"
            >
              Cancel
            </Button>
            <Button
              onClick={handleConfirmRemoveELMachine}
              variant="primary"
              className="bg-red-600 hover:bg-red-700 text-white"
              disabled={
                deletingELMachineIndex === null ||
                (deleteELMachineConfirmation.trim() !== (deletingELMachineIndex !== null && importSettings?.elMachines ? importSettings.elMachines[deletingELMachineIndex]?.machineIdentifier || 'DELETE' : 'DELETE') &&
                 deleteELMachineConfirmation.trim() !== 'DELETE')
              }
            >
              Delete Configuration
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
