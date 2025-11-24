import React, { useRef, useState } from 'react'
import { ArrowPathIcon, CloudArrowDownIcon, CloudArrowUpIcon, WrenchScrewdriverIcon } from '@heroicons/react/24/outline'
import OfflineDataQueueManager from '../components/OfflineDataQueueManager'
import { useBackgroundSync } from '../hooks/useBackgroundSync'
import { conflictResolutionService } from '../services/conflictResolutionService'
import { offlineDB } from '../services/offlineDatabase'
import { Button } from '../components/ui/Button'
import Card from '../components/ui/Card'
import LoadingSpinner from '../components/ui/LoadingSpinner'

export default function ManualSyncConsole() {
  try {
    const { isRunning, isOnline, progress, stats, start, stop, forceSync, error, isLoading } = useBackgroundSync()
    const fileInputRef = useRef<HTMLInputElement | null>(null)
    const [busy, setBusy] = useState(false)
    const [message, setMessage] = useState<string | null>(null)

  const handleExport = async () => {
    try {
      setBusy(true)
      setMessage(null)
      const payload = await offlineDB.exportBackup()
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
      const canCreateUrl = typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function'
      if (canCreateUrl) {
        const url = URL.createObjectURL(blob)
        const a = document.createElement('a')
        a.href = url
        a.download = `offline-backup-${new Date().toISOString().replace(/[:.]/g, '-')}.json`
        document.body.appendChild(a)
        a.click()
        a.remove()
        URL.revokeObjectURL(url)
      }
      setMessage('Backup exported successfully.')
    } catch (e) {
      console.error(e)
      setMessage('Failed to export backup.')
    } finally {
      setBusy(false)
    }
  }

  const handleImportClick = () => fileInputRef.current?.click()

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    try {
      setBusy(true)
      setMessage(null)
      const text = await readFileAsText(file)
      const data = JSON.parse(text)
      await offlineDB.importBackup(data)
      setMessage('Backup imported successfully.')
    } catch (e) {
      console.error(e)
      setMessage('Failed to import backup. Ensure the file is valid.')
    } finally {
      setBusy(false)
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  const handleResolveAllConflicts = async () => {
    // Placeholder: in a fuller UI we would show a panel; here we demonstrate a batch resolution call
    try {
      setBusy(true)
      setMessage(null)
      const unresolved = conflictResolutionService.getManualConflicts()
      if (unresolved.length === 0) {
        setMessage('No manual conflicts to resolve.')
        return
      }
      await conflictResolutionService.resolveConflicts(unresolved, 'timestamp')
      setMessage('Attempted automatic resolution of manual conflicts with timestamp strategy.')
    } catch (e) {
      console.error(e)
      setMessage('Failed to resolve conflicts.')
    } finally {
      setBusy(false)
    }
  }

    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-semibold text-gray-900">Manual Sync & Recovery</h1>
          <div className="flex items-center space-x-2">
            {!isRunning ? (
              <Button variant="primary" onClick={start} disabled={isLoading} className="flex items-center space-x-1">
                {isLoading ? <LoadingSpinner size="sm" /> : <ArrowPathIcon className="h-4 w-4" />}
                <span>Start Background Sync</span>
              </Button>
            ) : (
              <Button variant="secondary" onClick={stop} disabled={isLoading}>
                Stop Background Sync
              </Button>
            )}
            <Button variant="primary" onClick={forceSync} disabled={isLoading} className="flex items-center space-x-1">
              {isLoading ? <LoadingSpinner size="sm" /> : <ArrowPathIcon className="h-4 w-4" />}
              <span>Force Sync</span>
            </Button>
          </div>
        </div>

        {error && (
          <div className="p-3 rounded bg-red-50 text-red-700 text-sm">{error}</div>
        )}
        {message && (
          <div className="p-3 rounded bg-blue-50 text-blue-700 text-sm">{message}</div>
        )}

        <Card className="p-4">
          <div className="flex flex-wrap items-center gap-3">
            <Button variant="secondary" onClick={handleExport} disabled={busy} className="flex items-center space-x-1">
              <CloudArrowDownIcon className="h-4 w-4" />
              <span>Export Backup</span>
            </Button>
            <input aria-label="file-input-hidden" ref={fileInputRef} type="file" accept="application/json" className="hidden" onChange={handleImport} />
            <Button variant="secondary" onClick={handleImportClick} disabled={busy} className="flex items-center space-x-1">
              <CloudArrowUpIcon className="h-4 w-4" />
              <span>Import Backup</span>
            </Button>
            <Button variant="ghost" onClick={handleResolveAllConflicts} disabled={busy} className="flex items-center space-x-1">
              <WrenchScrewdriverIcon className="h-4 w-4" />
              <span>Auto-Resolve Conflicts</span>
            </Button>
          </div>
        </Card>

        <OfflineDataQueueManager showDetails showControls showFilters />
      </div>
    )
  } catch (error) {
    console.error('ManualSyncConsole error:', error)
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-semibold text-gray-900">Manual Sync & Recovery</h1>
        </div>
        <div className="p-4 rounded bg-red-50 text-red-700">
          <h2 className="font-semibold mb-2">Error Loading Manual Sync Console</h2>
          <p className="text-sm">There was an error loading the manual sync console. Please check the browser console for more details.</p>
          <details className="mt-2">
            <summary className="cursor-pointer text-sm font-medium">Error Details</summary>
            <pre className="mt-2 text-xs bg-red-100 p-2 rounded overflow-auto">
              {error instanceof Error ? error.message : String(error)}
            </pre>
          </details>
        </div>
      </div>
    )
  }
}

function readFileAsText(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    try {
      const reader = new FileReader()
      reader.onload = () => resolve(String(reader.result || ''))
      reader.onerror = () => reject(reader.error || new Error('Failed to read file'))
      reader.readAsText(file)
    } catch (e) {
      reject(e)
    }
  })
}

// Export/import are now provided by offlineDB


