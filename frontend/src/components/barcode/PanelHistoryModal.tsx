import React, { useEffect, useState, useCallback, useRef } from 'react'
// @ts-ignore - apiClient is a JavaScript file
import apiClient from '../../services/apiClient'
import Modal from '../ui/Modal'
import LoadingSpinner from '../ui/LoadingSpinner'

interface PanelHistoryModalProps {
  isOpen: boolean
  barcode: string
  onClose: () => void
  stationId?: number // Optional station ID for stations endpoint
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

interface SunSimulatorMeasurement {
  id: string
  barcode: string
  panelType: string
  pm: number
  isc: number
  voc: number
  imp: number
  vmp: number
  withinSpec: boolean
  testDate: string
  source: string
  notes?: string
  createdAt: string
}

interface ELTest {
  id: string
  panelId: number
  barcode: string
  testDate: string
  result: 'PASS' | 'FAIL' | 'PENDING' | null
  defects?: any
  notes?: string
  imagePath: string
  imageUrl: string | null
  frontImagePath?: string
  backImagePath?: string
  frontImageUrl?: string | null
  backImageUrl?: string | null
  imageSize?: number
  imageMimeType?: string
  testEquipment?: string
  operatorName?: string
  createdAt: string
}

export default function PanelHistoryModal({ isOpen, barcode, onClose, stationId }: PanelHistoryModalProps) {
  const [isLoading, setIsLoading] = useState(false)
  const [events, setEvents] = useState<HistoryEvent[]>([])
  const [panelInfo, setPanelInfo] = useState<any>(null)
  const [assignment, setAssignment] = useState<{ palletId: number; palletNumber: string; assignedAt?: string; position?: number } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [sunSimulatorSummary, setSunSimulatorSummary] = useState<{ pmSelected: number; testDate: string; source: string; withinSpec: boolean } | null>(null)
  const [hasElHistory, setHasElHistory] = useState(false)
  const [showSunSimHistory, setShowSunSimHistory] = useState(false)
  const [showElHistory, setShowElHistory] = useState(false)
  const [sunSimHistory, setSunSimHistory] = useState<{ selectedMeasurementId: string | null; measurements: SunSimulatorMeasurement[] } | null>(null)
  const [elHistory, setElHistory] = useState<ELTest[]>([])
  const [enlargedImageUrl, setEnlargedImageUrl] = useState<string | null>(null)
  const [enlargedImageBlobUrl, setEnlargedImageBlobUrl] = useState<string | null>(null)
  const [imageZoom, setImageZoom] = useState(1)
  const [imagePosition, setImagePosition] = useState({ x: 0, y: 0 })
  const [isDragging, setIsDragging] = useState(false)
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 })
  const imageContainerRef = useRef<HTMLDivElement>(null)
  const imageRef = useRef<HTMLImageElement>(null)
  const dragPositionRef = useRef({ x: 0, y: 0 })
  
  // Load enlarged image as blob when URL changes
  useEffect(() => {
    if (!enlargedImageUrl) {
      if (enlargedImageBlobUrl) {
        URL.revokeObjectURL(enlargedImageBlobUrl)
        setEnlargedImageBlobUrl(null)
      }
      return
    }
    
    const cleanUrl = enlargedImageUrl.split('&t=')[0]
    console.log('Loading enlarged image as blob from:', cleanUrl)
    
    fetch(cleanUrl)
      .then(response => {
        console.log('Fetch response:', response.status, response.statusText, response.headers.get('content-type'))
        if (!response.ok) {
          throw new Error(`HTTP ${response.status}: ${response.statusText}`)
        }
        return response.blob()
      })
      .then(blob => {
        console.log('Blob created:', {
          type: blob.type,
          size: blob.size,
          bytes: blob.size + ' bytes'
        })
        
        if (blob.size === 0) {
          throw new Error('Blob is empty')
        }
        
        // Verify blob is an image
        if (!blob.type.startsWith('image/')) {
          console.warn('Blob type is not image, forcing to image/jpeg')
          const correctedBlob = new Blob([blob], { type: 'image/jpeg' })
          const blobUrl = URL.createObjectURL(correctedBlob)
          console.log('Corrected blob URL created:', blobUrl)
          setEnlargedImageBlobUrl(blobUrl)
        } else {
          const blobUrl = URL.createObjectURL(blob)
          console.log('Blob URL created:', blobUrl)
          setEnlargedImageBlobUrl(blobUrl)
        }
      })
      .catch(error => {
        console.error('Failed to load image as blob:', error)
        setEnlargedImageBlobUrl(null)
      })
    
    // Cleanup function - only revoke when URL changes or component unmounts
    return () => {
      // Don't revoke here - let it be revoked when enlargedImageUrl changes to null
      // This prevents revoking the blob URL before the image can load
    }
  }, [enlargedImageUrl])
  const [showElImages, setShowElImages] = useState(false)
  const [displayedElTest, setDisplayedElTest] = useState<ELTest | null>(null)
  // Removed imageBlobUrls state - using direct URLs now

  const loadData = useCallback(async () => {
    if (!barcode) return

    setIsLoading(true)
    setError(null)
    try {
      // Use stations endpoint if stationId is provided, otherwise fall back to barcode endpoint
      let history: any[] = []
      let panelData: any = null
      let sunSimSummary: any = null
      let hasEl: boolean = false
      
      if (stationId) {
        // Use stations endpoint which includes sun sim summary
        try {
          const historyRes = await apiClient.get(`/api/v1/stations/${stationId}/panel-history/${encodeURIComponent(barcode)}`)
          const historyData = historyRes.data?.data || historyRes.data
          history = historyData?.history || []
          sunSimSummary = historyData?.sunSimulatorSummary || null
          hasEl = historyData?.hasElHistory || false
          
          setSunSimulatorSummary(sunSimSummary)
          setHasElHistory(hasEl)
          // Filter out routine scan events - only show significant status changes
          const filteredHistory = history.filter((e: any) => {
            const eventType = (e.eventType || e.event_type || '').toUpperCase();
            // Filter out routine scan events
            return !['SCAN', 'SCANNED', 'RESCAN', 'BARCODE_SCAN'].includes(eventType);
          });
          
          setEvents(filteredHistory.map((e: any) => ({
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
          console.error('Failed to load panel history from stations endpoint:', historyError)
          setEvents([])
          if (!panelData) {
            throw new Error(historyError?.data?.message || historyError?.message || 'Failed to load panel history')
          }
        }
      } else {
        // Fall back to barcode endpoint
      try {
        const historyRes = await apiClient.get(`/api/v1/barcode/history/${encodeURIComponent(barcode)}`)
        history = Array.isArray(historyRes.data) ? historyRes.data : historyRes.data?.history || []
        // Filter out routine scan events - only show significant status changes
        const filteredHistory = history.filter((e: any) => {
          const eventType = (e.eventType || e.event_type || '').toUpperCase();
          // Filter out routine scan events
          return !['SCAN', 'SCANNED', 'RESCAN', 'BARCODE_SCAN'].includes(eventType);
        });
        
        setEvents(filteredHistory.map((e: any) => ({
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
        setEvents([])
        if (!panelData) {
          throw new Error(historyError?.data?.message || historyError?.message || 'Failed to load barcode history')
          }
        }
      }

      // Load panel data (this might fail if panel doesn't exist, but that's OK)
      try {
        const panelRes = await apiClient.get(`/api/v1/panels/${encodeURIComponent(barcode)}`)
        panelData = panelRes.data || panelRes
        setPanelInfo(panelData)
      } catch (panelError: any) {
        console.warn('Panel not found (this is OK if barcode only exists in audit log):', panelError)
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

      // Ensure sun simulator summary is loaded even when not using stations endpoint
      if (!sunSimSummary) {
        try {
          const sunRes = await apiClient.get(`/api/v1/panels/${encodeURIComponent(barcode)}/sun-sim-history`)
          const sunData = sunRes.data?.data || sunRes.data
          if (sunData && Array.isArray(sunData.measurements) && sunData.measurements.length > 0) {
            const selected =
              sunData.measurements.find((m: any) => m.id === sunData.selectedMeasurementId) ||
              sunData.measurements[0]

            setSunSimulatorSummary({
              pmSelected: selected.pm,
              testDate: selected.testDate,
              source: selected.source,
              withinSpec: selected.withinSpec
            })
          } else {
            setSunSimulatorSummary(null)
          }
        } catch (sunErr) {
          console.warn('Failed to load sun simulator summary:', sunErr)
          setSunSimulatorSummary(null)
        }
      }

      // Always load EL history to display on main page
      try {
        console.log('Fetching EL history for barcode:', barcode);
        const elRes = await apiClient.get(`/api/v1/panels/${encodeURIComponent(barcode)}/el-history`)
        console.log('EL History API response:', elRes);
        const tests = elRes.data?.data?.tests || elRes.data?.tests || []
        console.log('EL History tests extracted:', tests);
        console.log('EL History tests length:', tests.length);
        if (tests.length > 0) {
          console.log('First EL test:', tests[0]);
          console.log('First EL test image URLs:', {
            frontImageUrl: tests[0].frontImageUrl,
            backImageUrl: tests[0].backImageUrl,
            imageUrl: tests[0].imageUrl
          })
        }
        setElHistory(Array.isArray(tests) ? tests : [])
        setHasElHistory(Array.isArray(tests) && tests.length > 0)
        console.log('EL History state set - length:', Array.isArray(tests) ? tests.length : 0);
      } catch (elErr) {
        console.error('Failed to load EL history:', elErr);
        if (elErr instanceof Error) {
          console.error('EL History error details:', elErr.message, elErr.stack);
        }
        setElHistory([])
        setHasElHistory(false)
      }
    } catch (e: any) {
      console.error('Error loading panel history:', e)
      const errorMessage = e?.data?.message || e?.message || 'Failed to load panel history'
      setError(errorMessage)
    } finally {
      setIsLoading(false)
    }
  }, [barcode, stationId])

  const loadSunSimHistory = useCallback(async () => {
    try {
      const res = await apiClient.get(`/api/v1/panels/${encodeURIComponent(barcode)}/sun-sim-history`)
      setSunSimHistory(res.data?.data || res.data)
    } catch (error: any) {
      console.error('Failed to load sun simulator history:', error)
      setSunSimHistory(null)
    }
  }, [barcode])

  const loadElHistory = useCallback(async () => {
    try {
      const res = await apiClient.get(`/api/v1/panels/${encodeURIComponent(barcode)}/el-history`)
      setElHistory(res.data?.data?.tests || res.data?.tests || [])
    } catch (error: any) {
      console.error('Failed to load EL history:', error)
      setElHistory([])
    }
  }, [barcode])

  useEffect(() => {
    if (isOpen) {
      loadData()
    }
  }, [isOpen, loadData])

  useEffect(() => {
    if (showSunSimHistory) {
      loadSunSimHistory()
    }
  }, [showSunSimHistory, loadSunSimHistory])

  useEffect(() => {
    if (showElHistory) {
      loadElHistory()
    }
  }, [showElHistory, loadElHistory])

  // No longer fetching images as blobs - using direct URLs since route is public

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
    return eventType
      .split('_')
      .map(word => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
      .join(' ')
  }

  const getDisplayStatus = () => {
    if (assignment) {
      return null
    }

    const status = panelInfo?.status || panelInfo?.panel_status
    const station4Completed = panelInfo?.station_4_completed_at

    if (station4Completed && !assignment) {
      return 'Awaiting Final Inspection'
    }

    if (status === 'IN_PROGRESS') {
      return 'In Progress'
    }

    // Map other statuses to readable format
    const statusMap: Record<string, string> = {
      'PENDING': 'Pending',
      'SCANNED': 'Scanned',
      'PASSED': 'Passed',
      'FAILED': 'Failed',
      'REWORK': 'Rework',
      'COMPLETED': 'Completed',
      'ON_PALLET': 'On Pallet',
      'CANCELLED': 'Cancelled',
      'GENERATED': 'Generated'
    }

    return statusMap[status] || status || 'Unknown'
  }

  return (
    <>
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

            {/* Sun Simulator Summary - Only show Pm (Wattage), but always show button */}
            <div className="bg-white border border-gray-200 rounded-md p-4">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-semibold text-gray-900">Sun Simulator Data</h3>
                <button
                  onClick={() => setShowSunSimHistory(true)}
                  className="text-sm text-blue-600 hover:text-blue-800 font-medium"
                >
                  View Full History
                </button>
              </div>
              {sunSimulatorSummary ? (
                <div className="flex items-center gap-4">
                  <div>
                    <div className="text-xs text-gray-500">Pm (Wattage)</div>
                    <div className="text-lg font-semibold text-gray-900">
                      {Math.round(sunSimulatorSummary.pmSelected)}W
                    </div>
                  </div>
                  {sunSimulatorSummary.testDate && (
                    <div className="text-xs text-gray-500">
                      Test Date: {formatDateTime(sunSimulatorSummary.testDate)}
                    </div>
                  )}
                </div>
              ) : (
                <div className="text-sm text-gray-500">
                  No sun simulator data found yet for this panel.
                  </div>
                )}
            </div>

            {/* EL Test History - Display on main page */}
            <div className="bg-white border border-gray-200 rounded-md p-4">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-semibold text-gray-900">EL Test History</h3>
                {elHistory.length > 0 ? (() => {
                  // Get panel line from panelInfo
                  const panelLine = panelInfo?.line_assignment || null;
                  
                  // Count how many tests are being displayed
                  let displayedCount = 0;
                  if (panelLine === 'LINE_2') {
                    // Line 2: Count Line 2 EL 1 and Line 2 EL 2
                    const line2EL1Count = elHistory.filter(t => t.testEquipment?.includes('Line 2 EL 1')).length;
                    const line2EL2Count = elHistory.filter(t => t.testEquipment?.includes('Line 2 EL 2')).length;
                    displayedCount = line2EL1Count + line2EL2Count;
                  } else {
                    // Line 1: Count Line 1 EL
                    displayedCount = elHistory.filter(t => t.testEquipment?.includes('Line 1 EL')).length;
                  }
                  
                  // Fallback: if no filtered results, count all
                  if (displayedCount === 0) {
                    displayedCount = elHistory.length;
                  }
                  
                  // Only show buttons if there are more tests than displayed
                  const hasMoreTests = elHistory.length > displayedCount;
                  
                  // Get the displayed test - use the same logic as the summary display below
                  let displayTestForButton: ELTest | null = null;
                  
                  if (panelLine === 'LINE_2') {
                    // Line 2: Show Line 2 EL 1 (first one found, same as summary)
                    const line2EL1 = elHistory.find(t => t.testEquipment?.includes('Line 2 EL 1'));
                    displayTestForButton = line2EL1 || elHistory[0] || null;
                  } else {
                    // Line 1: Show Line 1 EL
                    const line1EL = elHistory.find(t => t.testEquipment?.includes('Line 1 EL'));
                    displayTestForButton = line1EL || elHistory[0] || null;
                  }
                  
                  // Use displayedElTest if it's already set (from summary section), otherwise use calculated one
                  const testToShow = displayedElTest && displayedElTest.id === displayTestForButton?.id 
                    ? displayedElTest 
                    : displayTestForButton;
                  
                  return (
                    <div className="flex items-center gap-3">
                      {testToShow && (testToShow.frontImageUrl || testToShow.backImageUrl || testToShow.imageUrl) && (
                        <button
                          onClick={() => {
                            console.log('View Images clicked, test:', testToShow);
                            console.log('Image URLs:', {
                              frontImageUrl: testToShow.frontImageUrl,
                              backImageUrl: testToShow.backImageUrl,
                              imageUrl: testToShow.imageUrl
                            });
                            // Set the test and open images modal
                            setDisplayedElTest(testToShow);
                            setShowElHistory(false); // Ensure history modal is closed first
                            setShowElImages(true); // Then open images modal
                          }}
                          className="text-sm text-blue-600 hover:text-blue-800 font-medium"
                        >
                          View Images
                        </button>
                      )}
                      {hasMoreTests && (
                        <button
                          onClick={() => {
                            console.log('View Full History clicked');
                            setShowElImages(false); // Ensure images modal is closed first
                            setShowElHistory(true); // Then open history modal
                          }}
                          className="text-sm text-blue-600 hover:text-blue-800 font-medium"
                        >
                          View Full History
                        </button>
                      )}
                    </div>
                  );
                })() : null}
              </div>
              {elHistory.length > 0 ? (() => {
                // Get panel line from panelInfo
                const panelLine = panelInfo?.line_assignment || null;
                
                // Filter EL tests by line and machine
                let mostRecentTests: ELTest[] = [];
                if (panelLine === 'LINE_2') {
                  // Line 2: Show most recent Line 2 EL 1 and Line 2 EL 2
                  const line2EL1 = elHistory.find(t => t.testEquipment?.includes('Line 2 EL 1'));
                  const line2EL2 = elHistory.find(t => t.testEquipment?.includes('Line 2 EL 2'));
                  if (line2EL1) mostRecentTests.push(line2EL1);
                  if (line2EL2) mostRecentTests.push(line2EL2);
                } else {
                  // Line 1: Show most recent Line 1 EL
                  const line1EL = elHistory.find(t => t.testEquipment?.includes('Line 1 EL'));
                  if (line1EL) mostRecentTests.push(line1EL);
                }
                
                // Fallback to most recent if no filtered results
                if (mostRecentTests.length === 0) {
                  mostRecentTests = [elHistory[0]];
                }
                
                const displayTest = mostRecentTests[0];
                
                // Store the displayed test so "View Images" can show its images
                if (displayTest && (!displayedElTest || displayedElTest.id !== displayTest.id)) {
                  setDisplayedElTest(displayTest);
                }
                
                return (
                  <div className="flex items-center gap-4">
                    <div>
                      <div className="text-xs text-gray-500">Test Date</div>
                      <div className="text-sm font-semibold text-gray-900">
                        {formatDateTime(displayTest.testDate)}
                      </div>
                    </div>
                  <div>
                      <div className="text-xs text-gray-500">Result</div>
                      <div className={`text-sm font-semibold ${
                        displayTest.result === 'PASS' ? 'text-green-600' :
                        displayTest.result === 'FAIL' ? 'text-red-600' :
                        displayTest.result === 'PENDING' ? 'text-yellow-600' :
                        'text-gray-500'
                      }`}>
                        {displayTest.result || 'N/A'}
                      </div>
                    </div>
                    {displayTest.testEquipment && (
                      <div>
                        <div className="text-xs text-gray-500">Source</div>
                        <div className="text-sm font-semibold text-gray-900">
                          {displayTest.testEquipment}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })() : (
                <div className="text-sm text-gray-500">
                  No EL test data found yet for this panel.
                </div>
              )}
            </div>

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

      {/* Sun Simulator History Modal */}
      <Modal 
        isOpen={showSunSimHistory} 
        onClose={() => setShowSunSimHistory(false)} 
        title={`Sun Simulator History — ${barcode}`} 
        size="xl"
      >
        {sunSimHistory === null ? (
          <div className="p-6 text-sm text-gray-500">
            Sun simulator data not available for this panel.
          </div>
        ) : (
          <div className="space-y-4">
            {sunSimHistory.measurements.length === 0 ? (
              <div className="p-6 text-sm text-gray-500">No sun simulator measurements found.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Date/Time</th>
                      <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Pm (W)</th>
                      <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Isc (A)</th>
                      <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Voc (V)</th>
                      <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Imp (A)</th>
                      <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Vmp (V)</th>
                      <th className="px-4 py-2 text-center text-xs font-medium text-gray-500 uppercase">In Spec</th>
                      <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Source</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200">
                    {sunSimHistory.measurements.map((m) => (
                      <tr 
                        key={m.id}
                        className={m.id === sunSimHistory.selectedMeasurementId ? 'bg-blue-50' : ''}
                      >
                        <td className="px-4 py-2 text-sm text-gray-700">{formatDateTime(m.testDate)}</td>
                        <td className="px-4 py-2 text-sm font-semibold text-gray-900">{Math.round(m.pm)}</td>
                        <td className="px-4 py-2 text-sm text-gray-700">{m.isc.toFixed(2)}</td>
                        <td className="px-4 py-2 text-sm text-gray-700">{m.voc.toFixed(2)}</td>
                        <td className="px-4 py-2 text-sm text-gray-700">{m.imp.toFixed(2)}</td>
                        <td className="px-4 py-2 text-sm text-gray-700">{m.vmp.toFixed(2)}</td>
                        <td className="px-4 py-2 text-sm text-center">
                          {m.withinSpec ? (
                            <span className="px-2 py-0.5 rounded-full text-xs bg-green-100 text-green-800">Yes</span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full text-xs bg-red-100 text-red-800">No</span>
                          )}
                        </td>
                        <td className="px-4 py-2 text-sm text-gray-500">{m.source}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* EL Images Modal - Show images from displayed test */}
      <Modal 
        isOpen={showElImages} 
        onClose={() => {
          console.log('Closing EL Images modal');
          setShowElImages(false);
        }} 
        title={`EL Test Images — ${barcode}`} 
        size="xl"
      >
        {(() => {
          if (displayedElTest) {
            console.log('EL Images Modal - displayedElTest:', displayedElTest, {
              frontImageUrl: displayedElTest.frontImageUrl,
              backImageUrl: displayedElTest.backImageUrl,
              imageUrl: displayedElTest.imageUrl,
              hasFront: !!displayedElTest.frontImageUrl,
              hasBack: !!displayedElTest.backImageUrl,
              hasImage: !!displayedElTest.imageUrl
            });
          }
          return displayedElTest ? (
          <div className="space-y-4">
            <div className="border border-gray-200 rounded-md p-4">
              <div className="mb-3">
                <div className="text-sm font-semibold text-gray-900">
                  {displayedElTest.testEquipment || 'EL Test'}
                </div>
                <div className="text-xs text-gray-500 mt-1">
                  Test Date: {formatDateTime(displayedElTest.testDate)}
                </div>
                {displayedElTest.result && (
                  <div className="text-xs text-gray-500 mt-1">
                    Result: <span className={`font-medium ${
                      displayedElTest.result === 'PASS' ? 'text-green-600' :
                      displayedElTest.result === 'FAIL' ? 'text-red-600' :
                      displayedElTest.result === 'PENDING' ? 'text-yellow-600' :
                      'text-gray-500'
                    }`}>
                      {displayedElTest.result}
                    </span>
                  </div>
                )}
              </div>
              <div className="grid grid-cols-2 gap-4">
                {displayedElTest.frontImageUrl && (
                  <div>
                    <div className="text-xs text-gray-500 mb-2">Front</div>
                    <img
                      src={`${displayedElTest.frontImageUrl}${displayedElTest.frontImageUrl?.includes('?') ? '&' : '?'}t=${Date.now()}`}
                      alt="EL Test - Front"
                      className="w-full rounded border border-gray-300 cursor-pointer hover:opacity-80 transition-opacity"
                      onClick={() => setEnlargedImageUrl(displayedElTest.frontImageUrl || null)}
                      onError={(e) => {
                        console.error('Failed to load front image:', {
                          url: displayedElTest.frontImageUrl,
                          currentSrc: (e.target as HTMLImageElement).src,
                          error: e
                        });
                        const img = e.target as HTMLImageElement;
                        img.style.border = '2px solid red';
                        img.alt = 'Failed to load image';
                      }}
                      onLoad={() => {
                        console.log('✅ Front image loaded successfully');
                      }}
                    />
                  </div>
                )}
                {displayedElTest.backImageUrl && (
                  <div>
                    <div className="text-xs text-gray-500 mb-2">Back</div>
                    <img
                      src={displayedElTest.backImageUrl}
                      alt="EL Test - Back"
                      className="w-full rounded border border-gray-300 cursor-pointer hover:opacity-80 transition-opacity"
                      onClick={() => setEnlargedImageUrl(displayedElTest.backImageUrl || null)}
                      onError={(e) => {
                        console.error('Failed to load back image:', displayedElTest.backImageUrl);
                        (e.target as HTMLImageElement).style.display = 'none'
                      }}
                      onLoad={() => {
                        console.log('✅ Back image loaded successfully');
                      }}
                    />
                  </div>
                )}
                {!displayedElTest.frontImageUrl && !displayedElTest.backImageUrl && displayedElTest.imageUrl && (
                  <div className="col-span-2">
                    <div className="text-xs text-gray-500 mb-2">Image</div>
                    <img
                      src={displayedElTest.imageUrl}
                      alt="EL Test"
                      className="w-full rounded border border-gray-300 cursor-pointer hover:opacity-80 transition-opacity"
                      onClick={() => setEnlargedImageUrl(displayedElTest.imageUrl || null)}
                      onError={(e) => {
                        console.error('Failed to load image:', displayedElTest.imageUrl);
                        (e.target as HTMLImageElement).style.display = 'none'
                      }}
                      onLoad={() => {
                        console.log('✅ Image loaded successfully');
                      }}
                    />
                  </div>
                )}
                {!displayedElTest.frontImageUrl && !displayedElTest.backImageUrl && !displayedElTest.imageUrl && (
                  <div className="col-span-2 text-sm text-gray-500 text-center py-8">
                    No images available for this EL test.
                  </div>
                )}
              </div>
            </div>
          </div>
          ) : (
            <div className="p-6 text-sm text-gray-500">No EL test selected.</div>
          );
        })()}
      </Modal>

      {/* EL History Modal */}
      <Modal 
        isOpen={showElHistory} 
        onClose={() => setShowElHistory(false)} 
        title={`EL Test History — ${barcode}`} 
        size="xl"
      >
        {elHistory.length === 0 ? (
          <div className="p-6 text-sm text-gray-500">No EL test results found.</div>
        ) : (
          <div className="space-y-4">
            {elHistory.map((test) => (
              <div key={test.id} className="bg-white border border-gray-200 rounded-md p-4">
                <div className="flex items-start justify-between mb-3">
                  <div>
                    <div className="text-sm font-semibold text-gray-900">
                      Test Date: {formatDateTime(test.testDate)}
                    </div>
                    <div className="text-xs text-gray-500 mt-1">
                      Result: <span className={`font-medium ${
                        test.result === 'PASS' ? 'text-green-600' :
                        test.result === 'FAIL' ? 'text-red-600' :
                        test.result === 'PENDING' ? 'text-yellow-600' :
                        'text-gray-500'
                      }`}>
                        {test.result || 'N/A'}
                      </span>
                    </div>
                    {test.testEquipment && (
                      <div className="text-xs text-gray-500 mt-1">
                        Source: <span className="font-medium text-gray-700">{test.testEquipment}</span>
                      </div>
                    )}
                  </div>
                </div>
                {/* Front and Back Images */}
                {(test.frontImageUrl || test.backImageUrl || test.imageUrl) && (
                  <div className="grid grid-cols-2 gap-4 mt-3">
                    {test.frontImageUrl && (
                      <div>
                        <div className="text-xs text-gray-500 mb-2">Front</div>
                        <img
                          src={test.frontImageUrl}
                          alt={`EL test ${test.id} - Front`}
                          className="w-full rounded border border-gray-300 cursor-pointer hover:opacity-80 transition-opacity"
                          onClick={() => setEnlargedImageUrl(test.frontImageUrl || null)}
                          onError={(e) => {
                            (e.target as HTMLImageElement).style.display = 'none'
                          }}
                        />
                      </div>
                    )}
                    {test.backImageUrl && (
                      <div>
                        <div className="text-xs text-gray-500 mb-2">Back</div>
                        <img
                          src={test.backImageUrl}
                          alt={`EL test ${test.id} - Back`}
                          className="w-full rounded border border-gray-300 cursor-pointer hover:opacity-80 transition-opacity"
                          onClick={() => setEnlargedImageUrl(test.backImageUrl || null)}
                          onError={(e) => {
                            (e.target as HTMLImageElement).style.display = 'none'
                          }}
                        />
                      </div>
                    )}
                    {!test.frontImageUrl && !test.backImageUrl && test.imageUrl && (
                      <div>
                        <div className="text-xs text-gray-500 mb-2">Image</div>
                        <img
                          src={test.imageUrl}
                          alt={`EL test ${test.id}`}
                          className="w-full rounded border border-gray-300 cursor-pointer hover:opacity-80 transition-opacity"
                          onClick={() => setEnlargedImageUrl(test.imageUrl || null)}
                          onError={(e) => {
                            (e.target as HTMLImageElement).style.display = 'none'
                          }}
                        />
                      </div>
                    )}
                  </div>
                )}
                {test.defects && (
                  <div className="text-sm text-gray-600 mt-2">
                    Defects: {Array.isArray(test.defects) ? test.defects.join(', ') : JSON.stringify(test.defects)}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </Modal>

      {/* Enlarged Image Modal with Zoom */}
      {enlargedImageUrl && (
        <div
          className="fixed inset-0 bg-black bg-opacity-90 flex items-center justify-center z-[9999]"
          onClick={() => {
            setEnlargedImageUrl(null)
            setEnlargedImageBlobUrl(null)
            setImageZoom(1)
            setImagePosition({ x: 0, y: 0 })
          }}
          onWheel={(e) => {
            e.preventDefault()
            e.stopPropagation()
            const delta = e.deltaY > 0 ? -0.1 : 0.1
            setImageZoom(prev => Math.max(0.5, Math.min(5, prev + delta)))
          }}
        >
          {/* Control Buttons */}
          <div className="absolute top-4 right-4 flex flex-col gap-2 z-10">
            <button
              onClick={(e) => {
                e.stopPropagation()
                setEnlargedImageUrl(null)
                setEnlargedImageBlobUrl(null)
                setImageZoom(1)
                setImagePosition({ x: 0, y: 0 })
              }}
              className="text-white bg-black bg-opacity-50 rounded-full p-2 hover:bg-opacity-75 transition-colors"
              aria-label="Close"
            >
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
            <button
              onClick={(e) => {
                e.stopPropagation()
                setImageZoom(prev => Math.min(5, prev + 0.25))
              }}
              className="text-white bg-black bg-opacity-50 rounded-full p-2 hover:bg-opacity-75 transition-colors"
              aria-label="Zoom In"
            >
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
              </svg>
            </button>
            <button
              onClick={(e) => {
                e.stopPropagation()
                setImageZoom(prev => Math.max(0.5, prev - 0.25))
              }}
              className="text-white bg-black bg-opacity-50 rounded-full p-2 hover:bg-opacity-75 transition-colors"
              aria-label="Zoom Out"
            >
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20 12H4" />
              </svg>
            </button>
            <button
              onClick={(e) => {
                e.stopPropagation()
                setImageZoom(1)
                setImagePosition({ x: 0, y: 0 })
              }}
              className="text-white bg-black bg-opacity-50 rounded-full p-2 hover:bg-opacity-75 transition-colors"
              aria-label="Reset Zoom"
            >
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
              </svg>
            </button>
          </div>

          {/* Zoom Level Indicator */}
          <div className="absolute top-4 left-4 text-white bg-black bg-opacity-50 rounded px-3 py-1 text-sm z-10">
            {Math.round(imageZoom * 100)}%
          </div>

          {/* Image Container */}
          <div
            ref={imageContainerRef}
            className="relative w-full h-full flex items-center justify-center"
            style={{ overflow: imageZoom > 1 ? 'auto' : 'hidden' }}
            onMouseDown={(e) => {
              if (imageZoom > 1) {
                e.preventDefault()
                e.stopPropagation()
                setIsDragging(true)
                setDragStart({ x: e.clientX - imagePosition.x, y: e.clientY - imagePosition.y })
              }
            }}
            onMouseMove={(e) => {
              if (isDragging && imageZoom > 1 && imageRef.current) {
                e.preventDefault()
                e.stopPropagation()
                // Update position directly via DOM to avoid React re-renders during drag
                const newX = e.clientX - dragStart.x
                const newY = e.clientY - dragStart.y
                dragPositionRef.current = { x: newX, y: newY }
                
                // Directly update transform to avoid React re-render flicker
                imageRef.current.style.transform = `scale(${imageZoom}) translate(${newX / imageZoom}px, ${newY / imageZoom}px)`
              }
            }}
            onMouseUp={(e) => {
              e.preventDefault()
              e.stopPropagation()
              if (isDragging) {
                // Update React state only when drag ends
                setImagePosition(dragPositionRef.current)
              }
              setIsDragging(false)
            }}
            onMouseLeave={(e) => {
              e.preventDefault()
              e.stopPropagation()
              if (isDragging) {
                // Update React state when mouse leaves
                setImagePosition(dragPositionRef.current)
              }
              setIsDragging(false)
            }}
          >
            {enlargedImageUrl && (
              <img
                ref={imageRef}
                key={`${enlargedImageUrl}-${Date.now()}`}
                src={`${enlargedImageUrl}${enlargedImageUrl.includes('?') ? '&' : '?'}t=${Date.now()}`}
                alt="Enlarged EL test image"
                className="max-w-full max-h-[90vh] object-contain rounded select-none"
                style={{
                  transform: `scale(${imageZoom}) translate(${imagePosition.x / imageZoom}px, ${imagePosition.y / imageZoom}px)`,
                  cursor: imageZoom > 1 ? (isDragging ? 'grabbing' : 'grab') : 'default',
                  transition: isDragging ? 'none' : 'transform 0.2s ease-out',
                  display: 'block',
                  maxWidth: '100%',
                  maxHeight: '90vh',
                  willChange: isDragging ? 'transform' : 'auto',
                  backfaceVisibility: 'hidden',
                  transformOrigin: 'center center'
                }}
                onClick={(e) => {
                  e.stopPropagation()
                  if (imageZoom === 1) {
                    // Click to zoom in if at 100%
                    setImageZoom(2)
                  }
                }}
                onDoubleClick={(e) => {
                  e.preventDefault()
                  e.stopPropagation()
                  setImageZoom(1)
                  setImagePosition({ x: 0, y: 0 })
                }}
                onLoad={() => {
                  console.log('✅ Enlarged image loaded successfully')
                }}
                onError={(e) => {
                  const img = e.target as HTMLImageElement
                  console.error('❌ Failed to load enlarged image:', {
                    url: enlargedImageUrl,
                    currentSrc: img.src,
                    naturalWidth: img.naturalWidth,
                    naturalHeight: img.naturalHeight,
                    complete: img.complete
                  })
                }}
              />
            )}
          </div>
        </div>
      )}
    </>
  )
}
