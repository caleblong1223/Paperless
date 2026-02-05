import { PrinterIcon, PlusIcon, PencilIcon, TrashIcon } from '@heroicons/react/24/outline'
import { useState, useEffect } from 'react'
import Button from '../ui/Button'
import { labelPrintingApi } from '../../services/labelPrintingApi'
import { useAuth } from '../../contexts/AuthContext'
import Modal from '../ui/Modal'
import Input from '../ui/Input'
import Select from '../ui/Select'
import { useToast } from '../ui/ToastProvider'

interface PrintSettingsState {
  primaryPrintServer: string
  fallbackPrintServer: string
  printTimeout: number
  maxRetries: number
  retryDelay: number
  defaultPrinterId?: string
  defaultPrinterIdForLabels?: string
  defaultPrinterIdForPallets?: string
  defaultPrinterIdForGeneral?: string
}

export default function PrintSettingsTab() {
  const { user } = useAuth()
  const { showSuccess, showError } = useToast()
  const canManage = user?.role === 'QC_MANAGER' || user?.role === 'SYSTEM_ADMIN'
  
  // Print settings state
  const [printSettings, setPrintSettings] = useState<PrintSettingsState>({
    primaryPrintServer: 'http://localhost:4177',
    fallbackPrintServer: 'http://localhost:4177',
    printTimeout: 800,
    maxRetries: 3,
    retryDelay: 1000,
    defaultPrinterIdForLabels: 'packout-label-printer',
    defaultPrinterIdForPallets: 'packout-printer',
    defaultPrinterIdForGeneral: 'packout-printer'
  })
  const [printerConfigs, setPrinterConfigs] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  
  // Printer management state
  const [showAddPrinterModal, setShowAddPrinterModal] = useState(false)
  const [showEditPrinterModal, setShowEditPrinterModal] = useState(false)
  const [showDeleteModal, setShowDeleteModal] = useState(false)
  const [editingPrinter, setEditingPrinter] = useState<any | null>(null)
  const [deletingPrinter, setDeletingPrinter] = useState<any | null>(null)
  const [checkingPrinterId, setCheckingPrinterId] = useState<string | null>(null)
  const [deletingPrinterId, setDeletingPrinterId] = useState<string | null>(null)
  const [deleteConfirmationText, setDeleteConfirmationText] = useState('')
  const [newPrinter, setNewPrinter] = useState({
    name: '',
    description: '',
    connection_type: 'TCP' as 'TCP' | 'USB',
    ip_address: '',
    port: 9100,
    connection_string: '',
    location: '',
    usb_port: '', // New field for USB port selection
    department: '',
    printer_type_id: undefined as number | undefined,
    connection_timeout: 5000,
    retry_attempts: 3,
    retry_delay: 1000
  })

  // USB port options
  const usbPortOptions = [
    { value: '', label: 'Auto-detect' },
    { value: 'USB001', label: 'USB001' },
    { value: 'USB002', label: 'USB002' },
    { value: 'USB003', label: 'USB003' },
    { value: 'USB004', label: 'USB004' },
    { value: 'USB005', label: 'USB005' }
  ]

  // Load print settings and printer configurations
  useEffect(() => {
    const loadData = async () => {
      try {
        setLoading(true)
        const [settings, printerConfigsData] = await Promise.all([
          labelPrintingApi.getPrintSettings(),
          labelPrintingApi.getPrinterConfigurations({ is_active: true }).catch(() => [])
        ])
        setPrintSettings({
          primaryPrintServer: settings.primaryPrintServer || 'http://localhost:4177',
          fallbackPrintServer: settings.fallbackPrintServer || 'http://localhost:4177',
          printTimeout: settings.printTimeout || 800,
          maxRetries: settings.maxRetries || 3,
          retryDelay: settings.retryDelay || 1000,
          defaultPrinterId: settings.defaultPrinterId || '',
          defaultPrinterIdForLabels: (settings as any).defaultPrinterIdForLabels || 'packout-label-printer',
          defaultPrinterIdForPallets: (settings as any).defaultPrinterIdForPallets || 'packout-printer',
          defaultPrinterIdForGeneral: (settings as any).defaultPrinterIdForGeneral || 'packout-printer'
        })
        setPrinterConfigs(printerConfigsData)
      } catch (error: any) {
        console.error('Failed to load print settings:', error)
        setError(error?.message || 'Failed to load print settings')
      } finally {
        setLoading(false)
      }
    }
    
    loadData()
  }, [])

  const handleSaveSettings = async () => {
    if (!canManage) {
      showError('You do not have permission to update print settings')
      return
    }
    
    try {
      setSaving(true)
      setError(null)
      await labelPrintingApi.updatePrintSettings(printSettings)
      showSuccess('Print settings saved successfully')
    } catch (error: any) {
      console.error('Failed to save print settings:', error)
      setError(error?.message || 'Failed to save print settings')
      showError('Failed to save print settings: ' + (error?.message || 'Unknown error'))
    } finally {
      setSaving(false)
    }
  }

  const handleAddPrinter = async () => {
    if (!newPrinter.name) {
      showError('Please fill in Printer Name')
      return
    }
    
    // Validate based on connection type
    if (newPrinter.connection_type === 'USB' && !newPrinter.connection_string) {
      showError('Please fill in Connection String (Windows printer name) for USB printers')
      return
    }
    
    if (newPrinter.connection_type === 'TCP' && !newPrinter.ip_address) {
      showError('Please fill in IP Address for TCP/IP printers')
      return
    }
    try {
      // Prepare payload - only include relevant fields based on connection type
      const payload: any = {
        name: newPrinter.name,
        description: newPrinter.description || undefined,
        location: newPrinter.connection_type === 'USB' && newPrinter.usb_port
          ? `${newPrinter.location || 'USB Printer'} - ${newPrinter.usb_port}`.trim()
          : newPrinter.location || undefined,
        department: newPrinter.department || undefined,
        usb_port: newPrinter.connection_type === 'USB' ? newPrinter.usb_port : undefined,
        connection_timeout: newPrinter.connection_timeout,
        retry_attempts: newPrinter.retry_attempts,
        retry_delay: newPrinter.retry_delay
      }

      // Add connection-specific fields
      if (newPrinter.connection_type === 'USB') {
        payload.connection_string = newPrinter.connection_string
        // USB printers don't need IP/port, but we can leave them empty
        payload.ip_address = null
        payload.port = null
      } else {
        payload.ip_address = newPrinter.ip_address
        payload.port = newPrinter.port || 9100
        payload.connection_string = null
      }

      await labelPrintingApi.createPrinterConfiguration(payload)
      const updatedConfigs = await labelPrintingApi.getPrinterConfigurations({ is_active: true })
      setPrinterConfigs(updatedConfigs)
      setShowAddPrinterModal(false)
      setNewPrinter({
        name: '',
        description: '',
        connection_type: 'TCP',
        ip_address: '',
        port: 9100,
        connection_string: '',
        location: '',
        usb_port: '',
        department: '',
        printer_type_id: undefined,
        connection_timeout: 5000,
        retry_attempts: 3,
        retry_delay: 1000
      })
      showSuccess('Printer configuration created successfully')
    } catch (error: any) {
      showError('Failed to add printer: ' + (error?.message || 'Unknown error'))
    }
  }

  const handleEditPrinter = (printer: any) => {
    setEditingPrinter(printer)
    setNewPrinter({
      name: printer.name || '',
      description: printer.description || '',
      connection_type: printer.connection_string ? 'USB' : 'TCP',
      ip_address: printer.ip_address || '',
      port: printer.port || 9100,
      connection_string: printer.connection_string || '',
      location: printer.location || '',
      usb_port: printer.usb_port || '', // Add USB port from printer data
      department: printer.department || '',
      printer_type_id: printer.printer_type_id,
      connection_timeout: printer.connection_timeout || 5000,
      retry_attempts: printer.retry_attempts || 3,
      retry_delay: printer.retry_delay || 1000
    })
    setShowEditPrinterModal(true)
  }

  const handleUpdatePrinter = async () => {
    if (!editingPrinter) return
    
    // Validation
    if (!newPrinter.name) {
      showError('Please fill in Printer Name')
      return
    }
    
    // Validate based on connection type
    if (editingPrinter.connection_string && !newPrinter.connection_string) {
      showError('Please fill in Connection String (Windows printer name) for USB printers')
      return
    }
    
    if (!editingPrinter.connection_string && !newPrinter.ip_address) {
      showError('Please fill in IP Address for TCP/IP printers')
      return
    }
    
    try {
      const updatedData: any = {
        name: newPrinter.name,
        description: newPrinter.description || null,
        location: newPrinter.location || null,
        department: newPrinter.department || null,
        connection_timeout: newPrinter.connection_timeout,
        retry_attempts: newPrinter.retry_attempts,
        retry_delay: newPrinter.retry_delay
      }

      // Update connection-specific fields based on existing connection type
      if (editingPrinter?.connection_string) {
        // USB printer - update connection_string
        updatedData.connection_string = newPrinter.connection_string
        // Clear IP/port for USB printers
        updatedData.ip_address = null
        updatedData.port = null
      } else {
        // TCP/IP printer - update IP and port
        updatedData.ip_address = newPrinter.ip_address
        updatedData.port = newPrinter.port || 9100
        // Clear connection_string for TCP/IP printers
        updatedData.connection_string = null
      }

      await labelPrintingApi.updatePrinterConfiguration(editingPrinter.id, updatedData)
      const updatedConfigs = await labelPrintingApi.getPrinterConfigurations({ is_active: true })
      setPrinterConfigs(updatedConfigs)
      setShowEditPrinterModal(false)
      setEditingPrinter(null)
      showSuccess('Printer configuration updated successfully')
      showSuccess('Printer configuration updated successfully')
    } catch (error: any) {
      showError('Failed to update printer: ' + (error?.message || 'Unknown error'))
    }
  }

  const handleCheckPrinter = async (printerId: string | number) => {
    setCheckingPrinterId(String(printerId))
    try {
      // Check printer connectivity
      await labelPrintingApi.testPrint(String(printerId))
      const updatedConfigs = await labelPrintingApi.getPrinterConfigurations({ is_active: true })
      setPrinterConfigs(updatedConfigs)
      showSuccess('Printer check completed')
    } catch (error: any) {
      showError('Printer check failed: ' + (error?.message || 'Unknown error'))
      const updatedConfigs = await labelPrintingApi.getPrinterConfigurations({ is_active: true })
      setPrinterConfigs(updatedConfigs)
    } finally {
      setCheckingPrinterId(null)
    }
  }

  const handleDeletePrinter = (printer: any) => {
    setDeletingPrinter(printer)
    setDeleteConfirmationText('')
    setShowDeleteModal(true)
  }

  const handleConfirmDelete = async () => {
    if (!deletingPrinter) return
    
    // Verify confirmation text matches printer name or "DELETE"
    const expectedConfirmation = deletingPrinter.name || 'DELETE'
    if (deleteConfirmationText.trim() !== expectedConfirmation && deleteConfirmationText.trim() !== 'DELETE') {
      showError(`Please type "${expectedConfirmation}" or "DELETE" to confirm deletion`)
      return
    }
    
    setDeletingPrinterId(String(deletingPrinter.id))
    try {
      await labelPrintingApi.deletePrinterConfiguration(deletingPrinter.id)
      const updatedConfigs = await labelPrintingApi.getPrinterConfigurations({ is_active: true })
      setPrinterConfigs(updatedConfigs)
      setShowDeleteModal(false)
      setDeletingPrinter(null)
      setDeleteConfirmationText('')
      showSuccess('Printer configuration deleted successfully')
    } catch (error: any) {
      showError('Failed to delete printer: ' + (error?.message || 'Unknown error'))
    } finally {
      setDeletingPrinterId(null)
    }
  }

  const getStatusColor = (status?: string) => {
    switch (status?.toUpperCase()) {
      case 'ONLINE':
      case 'ACTIVE': return 'bg-green-100 text-green-800'
      case 'OFFLINE':
      case 'INACTIVE': return 'bg-gray-100 text-gray-800'
      case 'ERROR':
      case 'FAILED': return 'bg-red-100 text-red-800'
      default: return 'bg-gray-100 text-gray-800'
    }
  }

  const printerOptions = printerConfigs.map(p => ({
    value: String(p.id),
    label: `${p.name} ${p.location ? `(${p.location})` : ''} - ${p.status || 'unknown'}`
  }))

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600 mx-auto mb-4"></div>
          <p className="text-gray-600">Loading print settings...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {error && (
        <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {error}
        </div>
      )}

      {/* Print Server Settings */}
      <div className="card">
        <h3 className="text-lg font-medium text-gray-900 mb-4 flex items-center">
          <PrinterIcon className="h-5 w-5 mr-2 text-gray-500" />
          Print Server Settings
        </h3>
        {!canManage && (
          <div className="mb-4 rounded-md border border-blue-100 bg-blue-50 px-4 py-3 text-sm text-blue-800">
            You have read-only access. Contact a QC Manager or System Admin to modify print settings.
          </div>
        )}
        <div className="space-y-4">
          <div className="form-group">
            <label htmlFor="primaryPrintServer" className="label">Primary Print Server URL</label>
            <input
              type="text"
              id="primaryPrintServer"
              className="input"
              placeholder="http://print.crossroads.local:4177"
              value={printSettings.primaryPrintServer}
              onChange={(e) => setPrintSettings({ ...printSettings, primaryPrintServer: e.target.value })}
              disabled={!canManage}
            />
            <p className="text-xs text-gray-500 mt-1">URL of the primary print server</p>
          </div>
          
          <div className="form-group">
            <label htmlFor="fallbackPrintServer" className="label">Fallback Print Server URL</label>
            <input
              type="text"
              id="fallbackPrintServer"
              className="input"
              placeholder="http://localhost:4177"
              value={printSettings.fallbackPrintServer}
              onChange={(e) => setPrintSettings({ ...printSettings, fallbackPrintServer: e.target.value })}
              disabled={!canManage}
            />
            <p className="text-xs text-gray-500 mt-1">URL used if primary server is unavailable</p>
          </div>
          
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="form-group">
              <label htmlFor="printTimeout" className="label">Print Timeout (ms)</label>
              <input
                type="number"
                id="printTimeout"
                className="input"
                placeholder="800"
                min="100"
                max="10000"
                step="100"
                value={printSettings.printTimeout}
                onChange={(e) => setPrintSettings({ ...printSettings, printTimeout: parseInt(e.target.value) || 800 })}
                disabled={!canManage}
              />
              <p className="text-xs text-gray-500 mt-1">Timeout for print requests</p>
            </div>
            
            <div className="form-group">
              <label htmlFor="maxRetries" className="label">Max Retries</label>
              <input
                type="number"
                id="maxRetries"
                className="input"
                placeholder="3"
                min="0"
                max="10"
                value={printSettings.maxRetries}
                onChange={(e) => setPrintSettings({ ...printSettings, maxRetries: parseInt(e.target.value) || 3 })}
                disabled={!canManage}
              />
              <p className="text-xs text-gray-500 mt-1">Maximum retry attempts</p>
            </div>
            
            <div className="form-group">
              <label htmlFor="retryDelay" className="label">Retry Delay (ms)</label>
              <input
                type="number"
                id="retryDelay"
                className="input"
                placeholder="1000"
                min="100"
                max="10000"
                step="100"
                value={printSettings.retryDelay}
                onChange={(e) => setPrintSettings({ ...printSettings, retryDelay: parseInt(e.target.value) || 1000 })}
                disabled={!canManage}
              />
              <p className="text-xs text-gray-500 mt-1">Delay between retries</p>
            </div>
          </div>
          
          <div className="flex justify-end pt-2">
            <Button 
              onClick={handleSaveSettings} 
              variant="primary" 
              size="sm"
              disabled={!canManage || saving}
            >
              {saving ? 'Saving...' : 'Save Server Settings'}
            </Button>
          </div>
        </div>
      </div>

      {/* Default Printer Assignments */}
      <div className="card">
        <h3 className="text-lg font-medium text-gray-900 mb-4">Default Printer Assignments</h3>
        {!canManage && (
          <div className="mb-4 rounded-md border border-blue-100 bg-blue-50 px-4 py-3 text-sm text-blue-800">
            You have read-only access. Contact a QC Manager or System Admin to modify printer assignments.
          </div>
        )}
        <div className="space-y-4">
          <div className="form-group">
            <label htmlFor="defaultPrinterIdForLabels" className="label">Default Printer for Labels</label>
            <select
              id="defaultPrinterIdForLabels"
              className="input"
              value={printSettings.defaultPrinterIdForLabels || ''}
              onChange={(e) => setPrintSettings({ ...printSettings, defaultPrinterIdForLabels: e.target.value })}
              disabled={!canManage}
            >
              <option value="">-- None (Select manually) --</option>
              {printerOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
            <p className="text-xs text-gray-500 mt-1">Default printer for panel label printing</p>
          </div>
          
          <div className="form-group">
            <label htmlFor="defaultPrinterIdForPallets" className="label">Default Printer for Pallet Sheets</label>
            <select
              id="defaultPrinterIdForPallets"
              className="input"
              value={printSettings.defaultPrinterIdForPallets || ''}
              onChange={(e) => setPrintSettings({ ...printSettings, defaultPrinterIdForPallets: e.target.value })}
              disabled={!canManage}
            >
              <option value="">-- None (Select manually) --</option>
              {printerOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
            <p className="text-xs text-gray-500 mt-1">Default printer for pallet sheet printing</p>
          </div>
          
          <div className="form-group">
            <label htmlFor="defaultPrinterIdForGeneral" className="label">Default Printer for General Printing</label>
            <select
              id="defaultPrinterIdForGeneral"
              className="input"
              value={printSettings.defaultPrinterIdForGeneral || ''}
              onChange={(e) => setPrintSettings({ ...printSettings, defaultPrinterIdForGeneral: e.target.value })}
              disabled={!canManage}
            >
              <option value="">-- None (Select manually) --</option>
              {printerOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
            <p className="text-xs text-gray-500 mt-1">Default printer for general printing tasks</p>
          </div>
          
          <div className="flex justify-end pt-2">
            <Button 
              onClick={handleSaveSettings} 
              variant="primary" 
              size="sm"
              disabled={!canManage || saving}
            >
              {saving ? 'Saving...' : 'Save Printer Assignments'}
            </Button>
          </div>
        </div>
      </div>

      {/* Printer Management */}
      <div className="card">
        <h3 className="text-lg font-medium text-gray-900 mb-4 flex items-center">
          <PrinterIcon className="h-5 w-5 mr-2 text-gray-500" />
          Printer Configuration
        </h3>
        {!canManage && (
          <div className="mb-4 rounded-md border border-blue-100 bg-blue-50 px-4 py-3 text-sm text-blue-800">
            You have read-only access. Contact a QC Manager or System Admin to manage printers.
          </div>
        )}
        <div className="space-y-4">
          {canManage && (
            <div className="flex justify-end">
              <Button onClick={() => setShowAddPrinterModal(true)} variant="primary" size="sm">
                <PlusIcon className="h-4 w-4 mr-2" />
                Add Printer
              </Button>
            </div>
          )}
          
          {printerConfigs.length === 0 ? (
            <div className="text-center py-8 text-gray-500">
              No printer configurations found. {canManage && 'Click "Add Printer" to create a new printer configuration.'}
            </div>
          ) : (
            <div className="space-y-3">
              {printerConfigs.map((printer) => (
                <div key={printer.id} className="border border-gray-200 rounded-lg p-4">
                  <div className="flex items-start justify-between">
                    <div className="flex-1">
                      <div className="flex items-center gap-3 mb-2">
                        <h4 className="text-lg font-semibold text-gray-900">{printer.name}</h4>
                        <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${getStatusColor(printer.status)}`}>
                          {printer.status || 'unknown'}
                        </span>
                        {printer.is_active === false && (
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-yellow-100 text-yellow-800">
                            Inactive
                          </span>
                        )}
                      </div>
                      {printer.description && (
                        <p className="text-sm text-gray-600 mb-2">{printer.description}</p>
                      )}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-3">
                        <div>
                          <p className="text-sm text-gray-600"><strong>ID:</strong> {printer.id}</p>
                          <p className="text-sm text-gray-600"><strong>Type:</strong> {printer.printer_type_name || 'Not specified'}</p>
                          <p className="text-sm text-gray-600"><strong>Location:</strong> {printer.location || 'Not specified'}</p>
                          {printer.department && (
                            <p className="text-sm text-gray-600"><strong>Department:</strong> {printer.department}</p>
                          )}
                        </div>
                        <div>
                          <p className="text-sm text-gray-600"><strong>IP Address:</strong> {printer.ip_address || 'Not configured'}</p>
                          <p className="text-sm text-gray-600"><strong>Port:</strong> {printer.port || 'Not configured'}</p>
                          {printer.last_heartbeat && (
                            <p className="text-xs text-gray-500 mt-1">
                              Last heartbeat: {new Date(printer.last_heartbeat).toLocaleString()}
                            </p>
                          )}
                          {printer.total_jobs_printed !== undefined && (
                            <p className="text-xs text-gray-500 mt-1">
                              Total jobs: {printer.total_jobs_printed}
                            </p>
                          )}
                        </div>
                      </div>
                      {printer.error_message && (
                        <p className="text-xs text-red-600 mt-1">Error: {printer.error_message}</p>
                      )}
                    </div>
                    <div className="flex items-center gap-2 ml-4">
                      {canManage && (
                        <>
                          <Button
                            onClick={() => handleEditPrinter(printer)}
                            variant="secondary"
                            size="sm"
                          >
                            <PencilIcon className="h-4 w-4 mr-1" />
                            Edit
                          </Button>
                          <Button
                            onClick={() => handleCheckPrinter(printer.id)}
                            variant="secondary"
                            size="sm"
                            disabled={checkingPrinterId === String(printer.id)}
                          >
                            {checkingPrinterId === String(printer.id) ? 'Checking...' : 'Test'}
                          </Button>
                          <Button
                            onClick={() => handleDeletePrinter(printer)}
                            variant="secondary"
                            size="sm"
                            className="text-red-600 hover:text-red-700 hover:bg-red-50"
                          >
                            <TrashIcon className="h-4 w-4 mr-1" />
                            Delete
                          </Button>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Add Printer Modal */}
      <Modal
        isOpen={showAddPrinterModal}
        onClose={() => setShowAddPrinterModal(false)}
        title="Add New Printer Configuration"
        size="md"
      >
        <div className="space-y-4">
          <Input
            label="Printer Name *"
            value={newPrinter.name}
            onChange={(e) => setNewPrinter({ ...newPrinter, name: e.target.value })}
            placeholder="e.g., Main Label Printer"
          />
          <Input
            label="Description (Optional)"
            value={newPrinter.description}
            onChange={(e) => setNewPrinter({ ...newPrinter, description: e.target.value })}
            placeholder="e.g., Zebra printer for panel labels"
          />

          {/* Connection Type Selection */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Connection Type *
            </label>
            <select
              value={newPrinter.connection_type}
              onChange={(e) => setNewPrinter({ ...newPrinter, connection_type: e.target.value as 'TCP' | 'USB' })}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            >
              <option value="TCP">TCP/IP Network Printer</option>
              <option value="USB">USB Local Printer</option>
            </select>
          </div>

          {/* Show appropriate fields based on connection type */}
          {newPrinter.connection_type === 'USB' ? (
            <>
              <Input
                label="Connection String (Windows Printer Name) *"
                value={newPrinter.connection_string}
                onChange={(e) => setNewPrinter({ ...newPrinter, connection_string: e.target.value })}
                placeholder="e.g., Xerox B205 Multifunction Printer"
              />
              <Select
                label="USB Port"
                value={newPrinter.usb_port}
                onChange={(value) => setNewPrinter({ ...newPrinter, usb_port: value })}
                options={usbPortOptions}
                placeholder="Select USB port or auto-detect"
              />
            </>
          ) : (
            <>
              <Input
                label="IP Address *"
                value={newPrinter.ip_address}
                onChange={(e) => setNewPrinter({ ...newPrinter, ip_address: e.target.value })}
                placeholder="e.g., 192.168.1.100"
              />
              <Input
                label="Port"
                type="number"
                value={newPrinter.port.toString()}
                onChange={(e) => setNewPrinter({ ...newPrinter, port: parseInt(e.target.value) || 9100 })}
                placeholder="9100"
              />
            </>
          )}
          <Input
            label="Location (Optional)"
            value={newPrinter.location}
            onChange={(e) => setNewPrinter({ ...newPrinter, location: e.target.value })}
            placeholder="e.g., Production Floor"
          />
          <Input
            label="Department (Optional)"
            value={newPrinter.department}
            onChange={(e) => setNewPrinter({ ...newPrinter, department: e.target.value })}
            placeholder="e.g., Quality Control"
          />
          <div className="grid grid-cols-3 gap-4">
            <Input
              label="Connection Timeout (ms)"
              type="number"
              value={newPrinter.connection_timeout.toString()}
              onChange={(e) => setNewPrinter({ ...newPrinter, connection_timeout: parseInt(e.target.value) || 5000 })}
              placeholder="5000"
            />
            <Input
              label="Retry Attempts"
              type="number"
              value={newPrinter.retry_attempts.toString()}
              onChange={(e) => setNewPrinter({ ...newPrinter, retry_attempts: parseInt(e.target.value) || 3 })}
              placeholder="3"
            />
            <Input
              label="Retry Delay (ms)"
              type="number"
              value={newPrinter.retry_delay.toString()}
              onChange={(e) => setNewPrinter({ ...newPrinter, retry_delay: parseInt(e.target.value) || 1000 })}
              placeholder="1000"
            />
          </div>
          <div className="flex justify-end gap-3 pt-4">
            <Button onClick={() => setShowAddPrinterModal(false)} variant="secondary">
              Cancel
            </Button>
            <Button onClick={handleAddPrinter} variant="primary">
              Create Printer Configuration
            </Button>
          </div>
        </div>
      </Modal>

      {/* Edit Printer Modal */}
      <Modal
        isOpen={showEditPrinterModal}
        onClose={() => {
          setShowEditPrinterModal(false)
          setEditingPrinter(null)
        }}
        title={`Edit Printer Configuration: ${editingPrinter?.name || ''}`}
        size="md"
      >
        <div className="space-y-4">
          <div className="text-sm text-gray-600 mb-2">
            <strong>Configuration ID:</strong> {editingPrinter?.id} (cannot be changed)
          </div>
          <Input
            label="Printer Name *"
            value={newPrinter.name}
            onChange={(e) => setNewPrinter({ ...newPrinter, name: e.target.value })}
            placeholder="e.g., Main Label Printer"
          />
          <Input
            label="Description (Optional)"
            value={newPrinter.description}
            onChange={(e) => setNewPrinter({ ...newPrinter, description: e.target.value })}
            placeholder="e.g., Zebra printer for panel labels"
          />
          
          {/* Connection Type - Read-only in edit mode, show current type */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Connection Type
            </label>
            <div className="px-3 py-2 border border-gray-300 rounded-md bg-gray-50 text-gray-700">
              {editingPrinter?.connection_string ? 'USB' : 'TCP/IP'}
            </div>
            <p className="mt-1 text-xs text-gray-500">
              Connection type cannot be changed after creation
            </p>
          </div>

          {/* Show appropriate fields based on existing connection type */}
          {editingPrinter?.connection_string ? (
            <>
              <Input
                label="Connection String (Windows Printer Name) *"
                value={newPrinter.connection_string || editingPrinter.connection_string || ''}
                onChange={(e) => setNewPrinter({ ...newPrinter, connection_string: e.target.value })}
                placeholder="e.g., Xerox B205 Multifunction Printer"
              />
              <Select
                label="USB Port"
                value={newPrinter.usb_port}
                onChange={(value) => setNewPrinter({ ...newPrinter, usb_port: value })}
                options={usbPortOptions}
                placeholder="Select USB port or auto-detect"
              />
            </>
          ) : (
            <>
              <Input
                label="IP Address *"
                value={newPrinter.ip_address || editingPrinter?.ip_address || ''}
                onChange={(e) => setNewPrinter({ ...newPrinter, ip_address: e.target.value })}
                placeholder="e.g., 192.168.1.100"
              />
              <Input
                label="Port"
                type="number"
                value={newPrinter.port?.toString() || editingPrinter?.port?.toString() || '9100'}
                onChange={(e) => setNewPrinter({ ...newPrinter, port: parseInt(e.target.value) || 9100 })}
                placeholder="9100"
              />
            </>
          )}
          <Input
            label="Location (Optional)"
            value={newPrinter.location}
            onChange={(e) => setNewPrinter({ ...newPrinter, location: e.target.value })}
            placeholder="e.g., Production Floor"
          />
          <Input
            label="Department (Optional)"
            value={newPrinter.department}
            onChange={(e) => setNewPrinter({ ...newPrinter, department: e.target.value })}
            placeholder="e.g., Quality Control"
          />
          <div className="grid grid-cols-3 gap-4">
            <Input
              label="Connection Timeout (ms)"
              type="number"
              value={newPrinter.connection_timeout.toString()}
              onChange={(e) => setNewPrinter({ ...newPrinter, connection_timeout: parseInt(e.target.value) || 5000 })}
              placeholder="5000"
            />
            <Input
              label="Retry Attempts"
              type="number"
              value={newPrinter.retry_attempts.toString()}
              onChange={(e) => setNewPrinter({ ...newPrinter, retry_attempts: parseInt(e.target.value) || 3 })}
              placeholder="3"
            />
            <Input
              label="Retry Delay (ms)"
              type="number"
              value={newPrinter.retry_delay.toString()}
              onChange={(e) => setNewPrinter({ ...newPrinter, retry_delay: parseInt(e.target.value) || 1000 })}
              placeholder="1000"
            />
          </div>
          <div className="flex justify-end gap-3 pt-4">
            <Button 
              onClick={() => {
                setShowEditPrinterModal(false)
                setEditingPrinter(null)
              }} 
              variant="secondary"
            >
              Cancel
            </Button>
            <Button onClick={handleUpdatePrinter} variant="primary">
              Update Configuration
            </Button>
          </div>
        </div>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        isOpen={showDeleteModal}
        onClose={() => {
          setShowDeleteModal(false)
          setDeletingPrinter(null)
          setDeleteConfirmationText('')
        }}
        title="Delete Printer Configuration"
        size="md"
      >
        <div className="space-y-4">
          <div className="text-sm text-gray-600">
            Are you sure you want to delete the printer configuration <strong>"{deletingPrinter?.name}"</strong>?
          </div>
          {deletingPrinter?.total_jobs_printed !== undefined && deletingPrinter.total_jobs_printed > 0 && (
            <div className="bg-yellow-50 border border-yellow-200 rounded-md p-3">
              <p className="text-sm text-yellow-800">
                <strong>Warning:</strong> This printer has been used for {deletingPrinter.total_jobs_printed} print job(s). 
                Printers with print history cannot be deleted.
              </p>
            </div>
          )}
          <div className="text-xs text-gray-500 mt-2">
            This action cannot be undone. If this printer has been used in print jobs, the deletion will be prevented.
          </div>
          <div className="bg-red-50 border border-red-200 rounded-md p-3">
            <p className="text-sm text-red-800 mb-2">
              <strong>Type verification required:</strong> To confirm deletion, please type the printer name below.
            </p>
            <Input
              value={deleteConfirmationText}
              onChange={(e) => setDeleteConfirmationText(e.target.value)}
              placeholder={`Type "${deletingPrinter?.name || 'DELETE'}" to confirm`}
              className="bg-white"
            />
            <p className="text-xs text-red-700 mt-1">
              Type <strong>"{deletingPrinter?.name || 'DELETE'}"</strong> or <strong>"DELETE"</strong> to enable deletion
            </p>
          </div>
          <div className="flex justify-end gap-3 pt-4">
            <Button 
              onClick={() => {
                setShowDeleteModal(false)
                setDeletingPrinter(null)
                setDeleteConfirmationText('')
              }} 
              variant="secondary"
            >
              Cancel
            </Button>
            <Button 
              onClick={handleConfirmDelete} 
              variant="primary"
              className="bg-red-600 hover:bg-red-700 text-white"
              disabled={
                deletingPrinterId !== null || 
                (deleteConfirmationText.trim() !== (deletingPrinter?.name || 'DELETE') && deleteConfirmationText.trim() !== 'DELETE')
              }
            >
              {deletingPrinterId !== null ? 'Deleting...' : 'Delete Printer'}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  )
}

