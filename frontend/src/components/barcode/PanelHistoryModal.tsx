import { useEffect, useState, useCallback } from 'react'
// @ts-ignore - apiClient is a JavaScript file
import apiClient from '../../services/apiClient'
import Modal from '../ui/Modal'
import LoadingSpinner from '../ui/LoadingSpinner'

interface PanelHistoryModalProps {
  isOpen: boolean
  barcode: string
  onClose: () => void
}

interface HistoryEvent {
  id: string
  eventType: string
  timestamp: string
  stationName?: string
  success?: boolean
  errorMessage?: string
  finalGrade?: string
  palletNumber?: string
  palletId?: number
  palletizedAt?: string
}

export default function PanelHistoryModal({ isOpen, barcode, onClose }: PanelHistoryModalProps) {
  const [isLoading, setIsLoading] = useState(false)
  const [events, setEvents] = useState<HistoryEvent[]>([])
  const [panelInfo, setPanelInfo] = useState<any>(null)
  const [assignment, setAssignment] = useState<{ palletId: number; palletNumber: string; assignedAt?: string; position?: number } | null>(null)
  const [error, setError] = useState<string | null>(null)

  const loadData = useCallback(async () => {
    if (!barcode) return

    setIsLoading(true)
    setError(null)
    try {
      // Try to load history and panel data separately so we can handle partial failures
      let history: any[] = []
      let panelData: any = null
      
      // Load history (this should always work if barcode exists in audit log)
      try {
        const historyRes = await apiClient.get(`/api/v1/barcode/history/${encodeURIComponent(barcode)}`)
        history = Array.isArray(historyRes.data) ? historyRes.data : historyRes.data?.history || []
        setEvents(history.map((e: any) => ({
          id: String(e.id),
          eventType: e.eventType || e.event_type,
          timestamp: e.timestamp,
          stationName: e.stationName || e.station_name,
          success: typeof e.success === 'boolean' ? e.success : undefined,
          errorMessage: e.errorMessage || e.error_message,
          finalGrade: e.finalGrade || e.final_grade,
          palletNumber: e.palletNumber || e.pallet_number,
          palletId: e.palletId || e.pallet_id,
          palletizedAt: e.palletizedAt || e.palletized_at
        })))
      } catch (historyError: any) {
        console.error('Failed to load barcode history:', historyError)
        // If history fails, set empty array and continue
        setEvents([])
        if (!panelData) {
          // Only set error if both fail
          throw new Error(historyError?.data?.message || historyError?.message || 'Failed to load barcode history')
        }
      }

      // Load panel data (this might fail if panel doesn't exist, but that's OK)
      try {
        const panelRes = await apiClient.get(`/api/v1/panels/${encodeURIComponent(barcode)}`)
        panelData = panelRes.data || panelRes
        setPanelInfo(panelData)
      } catch (panelError: any) {
        console.warn('Panel not found (this is OK if barcode only exists in audit log):', panelError)
        // Panel might not exist - that's OK, we can still show history
        setPanelInfo(null)
      }

      // Pallet assignment is optional; ignore 404
      if (panelData) {
        try {
          const assignmentRes = await apiClient.get(`/api/v1/panels/${encodeURIComponent(barcode)}/assignment`)
          setAssignment(assignmentRes.data)
        } catch (err: any) {
          setAssignment(null)
        }
      }
    } catch (e: any) {
      console.error('Error loading panel history:', e)
      const errorMessage = e?.data?.message || e?.message || 'Failed to load panel history'
      setError(errorMessage)
    } finally {
      setIsLoading(false)
    }
  }, [barcode])

  useEffect(() => {
    if (isOpen) {
      loadData()
    }
  }, [isOpen, loadData])

  const formatDateTime = (iso?: string) => {
    if (!iso) return 'N/A'
    try {
      return new Date(iso).toLocaleString()
    } catch {
      return iso
    }
  }

  const formatEventType = (eventType?: string) => {
    if (!eventType) return '-'
    // Convert SNAKE_CASE to Title Case
    return eventType
      .split('_')
      .map(word => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
      .join(' ')
  }

  const getDisplayStatus = () => {
    if (assignment) {
      // Panel is palletized - status should not be shown
      return null
    }

    const status = panelInfo?.status || panelInfo?.panel_status
    const station4Completed = panelInfo?.station_4_completed_at

    // If station 4 is completed but panel is not palletized, show "Awaiting Final Inspection"
    if (station4Completed && !assignment) {
      return 'Awaiting Final Inspection'
    }

    // If status is "IN_PROGRESS", show "Pending" instead
    if (status === 'IN_PROGRESS') {
      return 'Pending'
    }

    // Otherwise return the status as-is (or "Unknown" if missing)
    return status || 'Unknown'
  }

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={`Panel History — ${barcode}`} size="xl">
      {isLoading ? (
        <div className="flex items-center justify-center py-12">
          <LoadingSpinner size="lg" />
        </div>
      ) : error ? (
        <div className="p-4 text-red-600 text-sm">{error}</div>
      ) : (
        <div className="space-y-6">
          {/* Summary */}
          {assignment ? (
            // Panel is palletized - only show pallet info
            <div className="bg-white border border-gray-200 rounded-md p-4">
              <div className="text-xs text-gray-500 mb-1">Pallet Assignment</div>
              <div className="text-lg font-semibold text-gray-900">Pallet #{assignment.palletNumber}</div>
              {assignment.position && (
                <div className="text-sm text-gray-600 mt-1">Position: {assignment.position}</div>
              )}
              {assignment.assignedAt && (
                <div className="text-xs text-gray-500 mt-1">Assigned {formatDateTime(assignment.assignedAt)}</div>
              )}
            </div>
          ) : (
            // Panel is not palletized - show station and status
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="bg-white border border-gray-200 rounded-md p-3">
                <div className="text-xs text-gray-500">Current Station</div>
                <div className="text-sm font-medium text-gray-900">{panelInfo?.current_station_name || 'Unknown'}</div>
              </div>
              <div className="bg-white border border-gray-200 rounded-md p-3">
                <div className="text-xs text-gray-500">Panel Status</div>
                <div className="text-sm font-medium text-gray-900">{getDisplayStatus()}</div>
              </div>
            </div>
          )}

          {/* Sun Simulator Data */}
          {(panelInfo?.wattage_pmax !== null && panelInfo?.wattage_pmax !== undefined) ||
           (panelInfo?.vmp !== null && panelInfo?.vmp !== undefined) ||
           (panelInfo?.imp !== null && panelInfo?.imp !== undefined) ? (
            <div className="bg-white border border-gray-200 rounded-md p-4">
              <h3 className="text-sm font-semibold text-gray-900 mb-3">Sun Simulator Data</h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                {panelInfo?.wattage_pmax !== null && panelInfo?.wattage_pmax !== undefined && (
                  <div>
                    <div className="text-xs text-gray-500">Wattage (Pmax)</div>
                    <div className="text-lg font-semibold text-gray-900">
                      {typeof panelInfo.wattage_pmax === 'number' 
                        ? `${Math.round(panelInfo.wattage_pmax)}W`
                        : `${panelInfo.wattage_pmax}W`}
                    </div>
                  </div>
                )}
                {panelInfo?.vmp !== null && panelInfo?.vmp !== undefined && (
                  <div>
                    <div className="text-xs text-gray-500">Vmp (Voltage at Max Power)</div>
                    <div className="text-lg font-semibold text-gray-900">
                      {typeof panelInfo.vmp === 'number' 
                        ? `${panelInfo.vmp.toFixed(2)}V`
                        : `${panelInfo.vmp}V`}
                    </div>
                  </div>
                )}
                {panelInfo?.imp !== null && panelInfo?.imp !== undefined && (
                  <div>
                    <div className="text-xs text-gray-500">Imp (Current at Max Power)</div>
                    <div className="text-lg font-semibold text-gray-900">
                      {typeof panelInfo.imp === 'number' 
                        ? `${panelInfo.imp.toFixed(2)}A`
                        : `${panelInfo.imp}A`}
                    </div>
                  </div>
                )}
              </div>
            </div>
          ) : null}

          {/* History Table */}
          <div className="bg-white border border-gray-200 rounded-md overflow-hidden">
            {events.length === 0 ? (
              <div className="p-6 text-sm text-gray-500">No scan events found.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Time</th>
                      <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Station</th>
                      <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Event</th>
                      <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Result</th>
                      <th className="px-4 py-2 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">Grade</th>
                      <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Fail Reason</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200">
                    {events.map((ev) => (
                      <tr key={ev.id}>
                        <td className="px-4 py-2 text-sm text-gray-700 whitespace-nowrap">{formatDateTime(ev.timestamp)}</td>
                        <td className="px-4 py-2 text-sm text-gray-700">{ev.stationName || '-'}</td>
                        <td className="px-4 py-2 text-sm text-gray-700">{formatEventType(ev.eventType)}</td>
                        <td className="px-4 py-2 text-sm">
                          {ev.success === true && <span className="px-2 py-0.5 rounded-full text-xs bg-green-100 text-green-800">Passed</span>}
                          {ev.success === false && <span className="px-2 py-0.5 rounded-full text-xs bg-red-100 text-red-800">Failed</span>}
                          {typeof ev.success !== 'boolean' && <span className="text-gray-500 text-xs">-</span>}
                        </td>
                        <td className="px-4 py-2 text-sm text-center">
                          {ev.finalGrade && (
                            <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                              ev.finalGrade === 'A' ? 'bg-green-100 text-green-800' :
                              ev.finalGrade === 'B' ? 'bg-yellow-100 text-yellow-800' :
                              ev.finalGrade === 'F' ? 'bg-red-100 text-red-800' :
                              'bg-gray-100 text-gray-800'
                            }`}>
                              Grade {ev.finalGrade}
                            </span>
                          )}
                          {!ev.finalGrade && <span className="text-gray-500 text-xs">-</span>}
                        </td>
                        <td className="px-4 py-2 text-sm text-red-700">
                          {ev.success === false ? (ev.errorMessage || '') : ''}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </Modal>
  )
}


