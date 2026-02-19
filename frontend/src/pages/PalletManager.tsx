/**
 * Pallet Manager Page
 * Dedicated interface for managing pallets, creating manual pallets, and generating pallet sheets
 */

import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  InformationCircleIcon,
  DocumentTextIcon,
  PrinterIcon,
  CubeIcon,
  PlusIcon,
  ArrowPathIcon,
  QrCodeIcon,
  CheckCircleIcon,
  XMarkIcon,
  TrashIcon,
  RectangleStackIcon,
  ClockIcon,
  MagnifyingGlassIcon
} from '@heroicons/react/24/outline';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Modal } from '../components/ui/Modal';
import { StatusIndicator } from '../components/ui/StatusIndicator';
import { LoadingSpinner } from '../components/ui/LoadingSpinner';
import { useAuth } from '../contexts/AuthContext';
import BarcodeScanner from '../components/BarcodeScanner';
import { apiClient } from '../services/apiClient';
import PanelHistoryModal from '../components/barcode/PanelHistoryModal';
import { requestDeduplication } from '../utils/requestDeduplication';

// Helper to get access token from localStorage
const getAccessToken = () => {
  try {
    const tokens = localStorage.getItem('auth_tokens');
    if (tokens) {
      const parsed = JSON.parse(tokens);
      return parsed.accessToken;
    }
  } catch (e) {
    console.error('Failed to get access token:', e);
  }
  return null;
};

// Helper to handle API requests with proper error handling
const makeAuthenticatedRequest = async (url: string, options: RequestInit = {}) => {
  const token = getAccessToken();
  if (!token) {
    throw new Error('No access token available');
  }

  const response = await fetch(url, {
    ...options,
    headers: {
      'Authorization': `Bearer ${token}`,
      ...(options.method !== 'GET' ? { 'Content-Type': 'application/json' } : {}),
      ...options.headers,
    },
  });

  // Handle 401 errors by triggering logout
  if (response.status === 401) {
    console.warn('Authentication failed, triggering logout');
    // Clear auth data and redirect to login
    localStorage.removeItem('auth_tokens');
    localStorage.removeItem('auth_user');
    localStorage.removeItem('auth_session');
    localStorage.removeItem('auth_local_expiry');
    window.location.href = '/login';
    throw new Error('Authentication expired - redirecting to login');
  }

  return response;
};

const normalizeBarcodeInput = (value: string) =>
  String(value || '')
    .toUpperCase()
    .replace(/[\u0000-\u001F\u007F-\u009F]/g, '')
    .replace(/[^A-Z0-9]/g, '')
    .trim();

interface ManufacturingOrderOption {
  id: number;
  orderNumber: string;
  createdAt?: string | null;
}

interface PalletInfo {
  id: number;
  palletNumber: string;
  moId: number;
  orderNumber: string;
  panelCount?: number;
  currentPanelCount?: number;
  capacity?: number;
  maxCapacity?: number;
  totalWattage?: number | null;
  averageWattage: number | null;
  qualityPassRate?: number;
  status: 'OPEN' | 'COMPLETE' | 'PROCESSING';
  completedAt?: string;
  lastPanelAddedAt?: string;
}

export default function PalletManager() {
  const { user } = useAuth();
  
  // Pallet management state
  const [palletInfo, setPalletInfo] = useState<PalletInfo | null>(null);
  const [isLoadingPallet, setIsLoadingPallet] = useState(false);
  const [showPalletModal, setShowPalletModal] = useState(false);
  const [showManualPalletModal, setShowManualPalletModal] = useState(false);
  const [showMoModal, setShowMoModal] = useState(false);
  const [palletData, setPalletData] = useState<any>(null);
  const [lastPalletAction, setLastPalletAction] = useState<string | null>(null);
  const [isScanning, setIsScanning] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [showFinalInspection, setShowFinalInspection] = useState(false);
  const [showRescanConfirm, setShowRescanConfirm] = useState(false);
  const [showHistoryPopup, setShowHistoryPopup] = useState(false);
  const [panelHasRelevantHistory, setPanelHasRelevantHistory] = useState(false);
  const [selectedBarcode, setSelectedBarcode] = useState<string | null>(null);
  const [isHistoryModalOpen, setIsHistoryModalOpen] = useState(false);

  const handleBarcodeClick = (barcode: string) => {
    console.log('handleBarcodeClick called with:', barcode);
    setSelectedBarcode(barcode);
    setIsHistoryModalOpen(true);
  };
  const [rescanInfo, setRescanInfo] = useState<{
    panel: { id: string; barcode: string };
    previousGrade: 'A'|'B'|'F'|'INVESTIGATE'|null;
    previousNotes: string;
    previousReasons: string[];
    palletNumber: string;
    previousPalletId: number | null;
    isSamePallet: boolean;
  } | null>(null);
  const [finalPanel, setFinalPanel] = useState<{ id: string; barcode: string } | null>(null);
  const [finalGrade, setFinalGrade] = useState<'A'|'INVESTIGATE'|null>(null);
  const [previousGrade, setPreviousGrade] = useState<'A'|'B'|'F'|'INVESTIGATE'|null>(null);
  const [finalNotes, setFinalNotes] = useState('');
  const [selectedReasons, setSelectedReasons] = useState<string[]>([]); // Kept for backward compatibility, but not used
  const [selectedCommonFailChecklist, setSelectedCommonFailChecklist] = useState<Set<string>>(new Set());
  const [failureType, setFailureType] = useState<string>(''); // 'investigate_framed', 'investigate_unframed'
  const [jboxOption, setJboxOption] = useState<string>(''); // 'jboxed', 'not_jboxed'
  const [gridLocation, setGridLocation] = useState<string>('');
  
  // Common failure checklist - same as Station 4
  const COMMON_FAIL_CHECKLIST = [
    'String crossing string',
    'Strings misaligned (judgement call)',
    'Cells touching',
    'Cell on Cell',
    'Insulation not isolating busbars',
    'String/ribbon not welded to busbars',
    'Metal debris',
    'Other debris (ex, tabber belt or glove)',
    'Crack or chip',
    'Chip bridging cells',
    'Scratch',
    'Testing failures (EL/HiPOT/Sim)',
    'Broken panel',
    'Bubbles',
    'Busbars touching cells',
    'Frame or Jbox rework',
    'Other'
  ];
  
  // Completed pallets state
  const [completedPallets, setCompletedPallets] = useState<any[]>([]);
  const [isLoadingCompletedPallets, setIsLoadingCompletedPallets] = useState(false);
  const [removingPanel, setRemovingPanel] = useState<string | null>(null);
const [showAddPanelToClosed, setShowAddPanelToClosed] = useState(false);
const [palletToEdit, setPalletToEdit] = useState<PalletInfo | null>(null);
const [downloadingCurrent, setDownloadingCurrent] = useState(false);
const [printingCurrent, setPrintingCurrent] = useState(false);
const [downloadingPalletId, setDownloadingPalletId] = useState<number | null>(null);
const [printingPalletId, setPrintingPalletId] = useState<number | null>(null);
const [activatingPalletId, setActivatingPalletId] = useState<number | null>(null);
const [isPrintingAllSheets, setIsPrintingAllSheets] = useState(false);
  const [deletingPalletId, setDeletingPalletId] = useState<number | null>(null);
  const isCreatingManualPalletRef = useRef(false);
  // Pallet full - create new pallet prompt
  const [showPalletFullModal, setShowPalletFullModal] = useState(false);
  const [palletFullInfo, setPalletFullInfo] = useState<{ palletNumber: string; moId: number; pendingBarcode: string } | null>(null);
  const [isCreatingNewPallet, setIsCreatingNewPallet] = useState(false);
  const [availableOrders, setAvailableOrders] = useState<ManufacturingOrderOption[]>([]);
  const [selectedMoId, setSelectedMoId] = useState<number | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [currentOrderPage, setCurrentOrderPage] = useState(1);
  const pageSize = 10;

  const sortedOrders = useMemo(() => {
    return [...availableOrders].sort((a, b) => {
      const aTime = a.createdAt ? new Date(a.createdAt).getTime() : a.id;
      const bTime = b.createdAt ? new Date(b.createdAt).getTime() : b.id;
      return bTime - aTime;
    });
  }, [availableOrders]);

  const filteredOrders = useMemo(() => {
    if (!searchTerm) {
      return sortedOrders;
    }
    const term = searchTerm.toLowerCase();
    return sortedOrders.filter((order) =>
      order.orderNumber.toLowerCase().includes(term)
    );
  }, [sortedOrders, searchTerm]);

  const totalOrderPages = filteredOrders.length === 0
    ? 1
    : Math.ceil(filteredOrders.length / pageSize);

  useEffect(() => {
    if (currentOrderPage > totalOrderPages) {
      setCurrentOrderPage(totalOrderPages);
    }
  }, [currentOrderPage, totalOrderPages]);

  useEffect(() => {
    if (showMoModal) {
      setCurrentOrderPage(1);
    }
  }, [showMoModal]);

  const paginatedOrders = useMemo(() => {
    const start = (currentOrderPage - 1) * pageSize;
    return filteredOrders.slice(start, start + pageSize);
  }, [filteredOrders, currentOrderPage, pageSize]);

  // Track if we've already logged a 429 error to prevent duplicate logs
  const last429ErrorRef = useRef<{ key: string; timestamp: number } | null>(null);
  
  // Load current pallet information with request deduplication
  const loadPalletInfo = useCallback(async (moFilterOverride?: number | null) => {
    const token = getAccessToken();
    
    if (!token) {
      console.warn('No access token available for pallet info request');
      setPalletInfo(null);
      return;
    }

    setIsLoadingPallet(true);
    
    try {
      const data = await requestDeduplication.execute(
        'pallet_info_current',
        async () => {
          const response = await makeAuthenticatedRequest('/api/v1/pallets/current');

          if (response.status === 404) {
            return { status: 404, data: null };
          } else if (response.status === 401) {
            // makeAuthenticatedRequest already handles 401 by logging out
            return { status: 401, data: null };
          } else if (response.status === 429) {
            const retryAfter = parseInt(response.headers.get('Retry-After') || '60', 10);
            const now = Date.now();
            // Only log 429 error once per 10 seconds to reduce noise
            // Use a more lenient time window since multiple catch blocks may catch the same error
            if (!last429ErrorRef.current || 
                last429ErrorRef.current.key !== 'pallet_info_current' ||
                now - last429ErrorRef.current.timestamp > 10000) {
              console.warn(`Rate limited on pallet info endpoint. Backing off for ${Math.min(retryAfter, 30)}s`);
              last429ErrorRef.current = { key: 'pallet_info_current', timestamp: now };
            }
            throw new Error(`Rate limited: ${retryAfter}s`);
          } else if (!response.ok) {
            // Create error with status code for proper handling
            const error: any = new Error(`Failed to load pallet info: ${response.status}`);
            error.status = response.status;
            throw error;
          }
          
          const json = await response.json();
          return { status: 200, data: json.data };
        },
        { ttl: 2000 } // 2 second deduplication window
      );

      if (data.status === 200 && data.data) {
        // Map backend fields to frontend format
        const palletData = data.data;
        const targetMoId = moFilterOverride ?? selectedMoId;
        
        // If a MO is selected and the current pallet belongs to a different MO, clear it
        if (targetMoId && palletData.moId && palletData.moId !== targetMoId) {
          setPalletInfo(null);
          return;
        }
        
        setPalletInfo({
          ...palletData,
          panelCount: palletData.currentPanelCount || palletData.panelCount || 0,
          maxCapacity: palletData.capacity || palletData.maxCapacity || 25,
          lastPanelAddedAt: palletData.lastPanelAddedAt
        });
      } else {
        setPalletInfo(null);
      }
    } catch (error: any) {
      // Check if this is a 429 error (from request deduplication or direct fetch)
      const is429 = error?.message?.includes('Rate limited') || 
                   error?.message?.includes('429') ||
                   error?.status === 429;
      
      // Only log non-429 errors, or 429 errors that haven't been logged recently
      // The warning is already logged in the request function above, so we don't need to log again
      if (!is429) {
        console.error('Failed to load pallet info:', error);
      }
      // Silently handle 429 errors - they're already logged in the request function
      setPalletInfo(null);
    } finally {
      setIsLoadingPallet(false);
    }
  }, [selectedMoId]);

  // Load comprehensive pallet data
  const loadPalletData = useCallback(async (palletId: number, openModal = true) => {
    try {
      const response = await makeAuthenticatedRequest(`/api/v1/pallets/${palletId}/data`);
      
      if (response.ok) {
        const data = await response.json();
        setPalletData(data.data);
        if (openModal) {
          setShowPalletModal(true);
        }
      }
    } catch (error) {
      console.error('Failed to load pallet data:', error);
    }
  }, []);

  // Load completed pallets for the current MO
  const loadCompletedPallets = useCallback(async (moId: number) => {
    try {
      setIsLoadingCompletedPallets(true);

      const response = await makeAuthenticatedRequest(`/api/v1/pallets/mo/${moId}`);
      
      if (response.ok) {
        const data = await response.json();
        const pallets = (data.data.pallets || []).filter((p: any) => p.status !== 'SHIPPED');
        setCompletedPallets(pallets);
      }
    } catch (error) {
      console.error('Failed to load completed pallets:', error);
    } finally {
      setIsLoadingCompletedPallets(false);
    }
  }, []);

  // Generate pallet sheet
  const downloadPalletSheet = useCallback(async (palletId: number, palletNumber: string) => {
    try {
      setDownloadingPalletId(palletId);
      console.log('Starting Excel download for pallet:', palletId);
      const response = await makeAuthenticatedRequest(`/api/v1/pallets/${palletId}/sheet`, {
        method: 'GET'
      });
      console.log('Fetch response received, status:', response.status, response.statusText);

      if (!response.ok) {
        console.error('Excel download failed:', {
          status: response.status,
          statusText: response.statusText,
          url: response.url
        });
        const errorData = await response.json().catch(() => ({}));
        console.error('Error response data:', errorData);
        throw new Error(errorData.message || `Download failed: ${response.status} ${response.statusText}`);
      }

      console.log('Excel download response OK, creating blob...');
      console.log('Response headers:', Object.fromEntries(response.headers.entries()));
      const blob = await response.blob();
      console.log('Blob created, size:', blob.size, 'type:', blob.type);
      console.log('Blob is empty:', blob.size === 0);
      console.log('Expected Content-Type:', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');

      if (blob.size === 0) {
        throw new Error('Downloaded file is empty');
      }

      // Extract filename from Content-Disposition header if available
      // Chrome requires proper handling of the header format
      const contentDisposition = response.headers.get('Content-Disposition');
      let filename = `${palletNumber}.xlsx`; // Fallback
      
      if (contentDisposition) {
        // Try multiple patterns to extract filename (Chrome-compatible)
        // Pattern 1: filename="value" (quoted, most common)
        let filenameMatch = contentDisposition.match(/filename="([^"]+)"/);
        if (!filenameMatch) {
          // Pattern 2: filename='value' (single quotes)
          filenameMatch = contentDisposition.match(/filename='([^']+)'/);
        }
        if (!filenameMatch) {
          // Pattern 3: filename*=UTF-8''value (RFC 5987 format)
          filenameMatch = contentDisposition.match(/filename\*=UTF-8''([^;]+)/);
          if (filenameMatch) {
            try {
              filename = decodeURIComponent(filenameMatch[1]);
            } catch (e) {
              console.warn('Failed to decode UTF-8 filename, using as-is');
              filename = filenameMatch[1];
            }
          }
        } else {
          // For quoted filenames, use the captured group directly
          filename = filenameMatch[1];
        }
        
        // If no match found, try unquoted format
        if (!filenameMatch) {
          filenameMatch = contentDisposition.match(/filename=([^;]+)/);
          if (filenameMatch) {
            filename = filenameMatch[1].trim();
            // Remove any remaining quotes
            filename = filename.replace(/^["']|["']$/g, '');
          }
        }
        
        console.log('Using filename from Content-Disposition:', filename);
      }
      
      // Ensure filename has .xlsx extension
      if (!filename.endsWith('.xlsx')) {
        filename = `${filename}.xlsx`;
      }

      const url = window.URL.createObjectURL(blob);
      console.log('Blob URL created:', url);

      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.style.display = 'none';

      console.log('Triggering download for file:', a.download);
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);

      // Clean up the blob URL after a short delay
      setTimeout(() => {
        window.URL.revokeObjectURL(url);
        console.log('Blob URL cleaned up');
      }, 100);
    } catch (error: any) {
      console.error('Failed to download pallet sheet:', error);
      alert(error.message || 'Failed to download pallet sheet');
    } finally {
      setDownloadingPalletId(null);
    }
  }, []);

  const printPalletSheet = useCallback(async (palletId: number) => {
    try {
      setPrintingPalletId(palletId);
      const response = await makeAuthenticatedRequest(`/api/v1/pallets/${palletId}/sheet`, {
        method: 'GET'
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.message || 'Failed to load pallet sheet');
      }

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const printWindow = window.open(url, '_blank', 'noopener,noreferrer');
      if (printWindow) {
        printWindow.onload = () => {
          printWindow.focus();
          printWindow.print();
        };
      } else {
        window.location.href = url;
      }
    } catch (error: any) {
      console.error('Failed to print pallet sheet:', error);
      alert(error.message || 'Failed to print pallet sheet');
    } finally {
      setPrintingPalletId(null);
    }
  }, []);

  // Print all sheets for selected MO
  const handlePrintAllSheetsForMO = useCallback(async () => {
    if (completedPallets.length === 0) {
      alert('No pallets to print for this manufacturing order.');
      return;
    }

    const token = getAccessToken();
    if (!token) {
      alert('Authentication required to print pallet sheets.');
      return;
    }

    setIsPrintingAllSheets(true);
    let printedCount = 0;

    try {
      for (const pallet of completedPallets) {
        const response = await fetch(`/api/v1/pallets/${pallet.id}/sheet`, {
          method: 'GET',
          headers: {
            'Authorization': `Bearer ${token}`
          }
        });

        if (response.ok) {
          const blob = await response.blob();
          const url = window.URL.createObjectURL(blob);
          window.open(url, '_blank', 'noopener,noreferrer');
          printedCount++;
          // Small delay between opening tabs to prevent browser blocking
          await new Promise(resolve => setTimeout(resolve, 300));
        }
      }
      
      if (printedCount > 0) {
        alert(`Opened ${printedCount} pallet sheet(s) for printing.`);
      }
    } catch (error: any) {
      console.error('Failed to print all sheets:', error);
      alert(error.message || 'Failed to print pallet sheets');
    } finally {
      setIsPrintingAllSheets(false);
    }
  }, [completedPallets]);

  const clearCurrentPalletCache = useCallback(() => {
    requestDeduplication.clear('pallet_info_current');
  }, []);

  // Create manual pallet
  const createManualPallet = useCallback(async (moId: number, capacity: number, quantity?: number) => {
    if (isCreatingManualPalletRef.current) {
      return;
    }

    try {
      isCreatingManualPalletRef.current = true;
      const response = await makeAuthenticatedRequest('/api/v1/pallets', {
        method: 'POST',
        body: JSON.stringify({
          moId,
          manual: true,
          capacity,
          quantity: quantity || capacity
        })
      });
      
      const data = await response.json();
      
      if (response.ok) {
        const created = data?.data || {};
        const createdPalletId = created.palletId ?? created.id;
        const createdMoId = created.moId ?? moId;
        const createdPalletNumber = created.palletNumber || created.pallet_number || `#${createdPalletId}`;
        const createdCapacity = created.capacity ?? capacity;
        const createdStatus = created.status || 'OPEN';
        const orderNumber =
          availableOrders.find((order) => order.id === createdMoId)?.orderNumber ||
          palletInfo?.orderNumber ||
          '';

        setLastPalletAction(`Manual pallet created: ${createdPalletNumber}`);
        setSelectedMoId(createdMoId);
        setPalletInfo({
          id: createdPalletId,
          palletNumber: createdPalletNumber,
          moId: createdMoId,
          orderNumber,
          panelCount: 0,
          currentPanelCount: 0,
          maxCapacity: createdCapacity,
          capacity: createdCapacity,
          averageWattage: null,
          status: createdStatus,
        });
        setShowManualPalletModal(false);
        clearCurrentPalletCache();
        await loadPalletInfo(createdMoId); // Refresh pallet info with MO guard
        // Refresh completed pallets list if we have an MO ID
        if (createdMoId) {
          await loadCompletedPallets(createdMoId);
        }
      } else {
        // Handle error response
        const errorMessage = data.message || data.error || 'Failed to create manual pallet';
        console.error('Failed to create manual pallet:', errorMessage, data);
        setLastPalletAction(`❌ Error: ${errorMessage}`);
        alert(`Failed to create pallet: ${errorMessage}`);
      }
    } catch (error: any) {
      console.error('Failed to create manual pallet:', error);
      const errorMessage = error.message || 'Failed to create manual pallet';
      setLastPalletAction(`❌ Error: ${errorMessage}`);
      alert(`Failed to create pallet: ${errorMessage}`);
    } finally {
      isCreatingManualPalletRef.current = false;
    }
  }, [availableOrders, clearCurrentPalletCache, loadCompletedPallets, loadPalletInfo, palletInfo?.orderNumber]);

  // Handle barcode scan - add panel to current pallet (with rescan logic)
  const handlePanelScan = useCallback(async (barcode: string) => {
    const normalizedBarcode = normalizeBarcodeInput(barcode);
    if (!palletInfo) {
      setScanError('No active pallet. Please create a pallet first.');
      return;
    }

    try {
      setIsScanning(true);
      setScanError(null);
      // First, get the panel information
      const panelResponse = await makeAuthenticatedRequest(`/api/v1/panels/${encodeURIComponent(normalizedBarcode)}`);
      
      if (!panelResponse.ok) {
        throw new Error('Panel not found or not ready for pallet');
      }
      
      const panelData = await panelResponse.json();
      const panel = panelData.data;
      
      // Check if panel has completed final inspection
      const finalCompleted = (
        panel.status === 'COMPLETED' ||
        !!panel.station_4_completed_at ||
        (panel.current_station_id === 4 && !!panel.station_3_completed_at)
      );
      if (!finalCompleted) {
        setScanError(`Panel ${normalizedBarcode} must complete Station 4 inspection first (current status: ${panel.status})`);
        return;
      }
      
      // RESCAN LOGIC: Check if panel is already on a pallet
      let isRescan = false;
      let existingPalletInfo = null;
      let previousGrade = null;
      let previousNotes = null;
      let previousReasons: string[] = [];
      
      try {
        // Check if panel is already assigned to a pallet
        const assignmentResponse = await makeAuthenticatedRequest(`/api/v1/panels/${encodeURIComponent(normalizedBarcode)}/assignment`);
        
        if (assignmentResponse.ok) {
          const assignmentData = await assignmentResponse.json();
          existingPalletInfo = assignmentData.data;
          
          if (existingPalletInfo) {
            isRescan = true;
            
            // Use camelCase field names from API response
            const existingPalletId = existingPalletInfo.palletId || existingPalletInfo.pallet_id;
            const existingPalletNumber = existingPalletInfo.palletNumber || existingPalletInfo.pallet_number;
            const isSamePallet = existingPalletId === palletInfo.id;
            
            // Try to fetch previous final visual inspection data
            if (token) {
              try {
                const auditResponse = await fetch(`/api/v1/panels/final-visual/audit/${encodeURIComponent(normalizedBarcode)}`, {
                  headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                  }
                });
                
                if (auditResponse.ok) {
                  const auditData = await auditResponse.json();
                  if (auditData.data) {
                    // Map 'I' grade from backend to 'INVESTIGATE' for frontend
                    // Also handle old 'B' and 'F' grades from legacy data
                    const grade = auditData.data.grade;
                    previousGrade = grade === 'I' ? 'INVESTIGATE' : (grade === 'A' ? 'A' : null);
                    previousNotes = auditData.data.notes;
                    previousReasons = []; // No longer using reasons
                  }
                } else if (auditResponse.status === 404) {
                  // No previous audit record - that's fine
                  console.log('No previous final visual inspection record found');
                } else {
                  // Other error - log but don't block
                  console.warn('Failed to fetch audit data:', auditResponse.status);
                }
              } catch (auditErr) {
                // Network error - log but don't block
                console.warn('Failed to fetch audit data:', auditErr);
              }
            }
            
            // Show rescan confirmation modal instead of immediately opening inspection
            // Map previousGrade to match type - convert 'B'/'F' from old data to null, 'I' to 'INVESTIGATE'
            let mappedPreviousGrade: 'A'|'B'|'F'|'INVESTIGATE'|null = null;
            if (previousGrade === 'A') {
              mappedPreviousGrade = 'A';
            } else if (previousGrade === 'I') {
              mappedPreviousGrade = 'INVESTIGATE';
            } else if (previousGrade === 'B' || previousGrade === 'F') {
              mappedPreviousGrade = previousGrade; // Keep for display in rescan modal
            }
            
            setRescanInfo({
              panel: { id: panel.id, barcode: normalizedBarcode },
              previousGrade: mappedPreviousGrade,
              previousNotes: previousNotes || '',
              previousReasons: [], // No longer using reasons
              palletNumber: existingPalletNumber || 'Unknown',
              previousPalletId: existingPalletId || null,
              isSamePallet
            });
            setShowRescanConfirm(true);
            setIsScanning(false);
            return; // Don't proceed to final inspection modal yet
          }
        } else if (assignmentResponse.status === 404) {
          // Panel is not on any pallet - this is fine, proceed normally
          console.log('Panel not on any pallet, proceeding with fresh inspection');
        } else {
          // Other error - log but don't block
          const errorData = await assignmentResponse.json().catch(() => ({}));
          console.warn('Assignment check returned non-404 error:', assignmentResponse.status, errorData);
        }
      } catch (assignmentErr) {
        // Network error or other exception - log but proceed normally
        console.warn('Failed to check panel assignment:', assignmentErr);
      }
      
      // No rescan - open Final Inspection modal directly
      setFinalPanel({ id: panel.id, barcode: normalizedBarcode });
      setPreviousGrade(null);
      setFinalGrade(null);
      setFinalNotes('');
      setSelectedReasons([]);
      
      // Check for relevant panel history (failures, repairs)
      try {
        const historyResponse = await makeAuthenticatedRequest(`/api/v1/barcode/history/${encodeURIComponent(normalizedBarcode)}`);
        
        if (historyResponse.ok) {
          const historyData = await historyResponse.json();
          const history = Array.isArray(historyData.data) ? historyData.data : historyData.data?.history || [];
          
          // Check if panel has any failures or repairs
          const hasRelevantHistory = history.some((event: any) => {
            const eventType = event.eventType || event.event_type || '';
            const success = event.success;
            return (
              eventType.includes('FAIL') ||
              eventType.includes('REPAIR') ||
              success === false ||
              (event.errorMessage || event.error_message)
            );
          });
          
          setPanelHasRelevantHistory(hasRelevantHistory);
        } else {
          setPanelHasRelevantHistory(false);
        }
      } catch (historyError) {
        console.warn('Failed to check panel history:', historyError);
        setPanelHasRelevantHistory(false);
      }
      
      setShowFinalInspection(true);
    } catch (error: any) {
      console.error('Failed to add panel to pallet:', error);
      setScanError(error.message || 'Failed to add panel to pallet');
      setLastPalletAction(`❌ Failed to add panel: ${error.message}`);
    } finally {
      setIsScanning(false);
    }
  }, [palletInfo, loadPalletInfo]);

  // Remove panel from pallet
  const handleRemovePanel = useCallback(async (panelId: string, panelBarcode: string, palletId: number) => {
    if (!confirm(`Remove panel ${panelBarcode} from this pallet?`)) {
      return;
    }
    
    try {
      setRemovingPanel(panelId);
      const token = getAccessToken();
      if (!token) {
        alert('Authentication required');
        return;
      }
      
      const response = await fetch(`/api/v1/pallets/${palletId}/panels/${panelId}`, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      });
      
      if (response.ok) {
        setLastPalletAction(`✅ Panel ${panelBarcode} removed from pallet`);
        // Reload pallet data
        await loadPalletData(palletId);
        if (palletInfo?.id === palletId) {
          await loadPalletInfo();
        }
        if (palletInfo?.moId) {
          await loadCompletedPallets(palletInfo.moId);
        }
      } else {
        const errorData = await response.json();
        alert(`Failed to remove panel: ${errorData.message || 'Unknown error'}`);
      }
    } catch (error: any) {
      console.error('Failed to remove panel:', error);
      alert(`Failed to remove panel: ${error.message}`);
    } finally {
      setRemovingPanel(null);
    }
  }, [loadPalletData, loadPalletInfo, loadCompletedPallets, palletInfo]);

  // Activate a pallet to become the current working pallet
  const handleActivatePallet = useCallback(async (palletId: number) => {
    try {
      setActivatingPalletId(palletId);
      const response = await makeAuthenticatedRequest(`/api/v1/pallets/${palletId}/activate`, {
        method: 'POST'
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok || data?.success === false) {
        throw new Error(data?.message || data?.error || 'Failed to set pallet as active');
      }

      const activatedPallet = data?.data ?? {};
      const palletNumber = activatedPallet?.palletNumber || activatedPallet?.pallet_number || `#${palletId}`;
      setLastPalletAction(`✅ Pallet ${palletNumber} is now the active pallet`);
      clearCurrentPalletCache();

      await loadPalletInfo();

      const targetMoId =
        activatedPallet?.moId ??
        activatedPallet?.mo_id ??
        palletInfo?.moId ??
        null;

      if (targetMoId) {
        setSelectedMoId(targetMoId);
        await loadCompletedPallets(targetMoId);
      } else if (palletInfo?.moId) {
        await loadCompletedPallets(palletInfo.moId);
      }
    } catch (error: any) {
      console.error('Failed to activate pallet:', error);
      const message = error?.message || 'Failed to set pallet as active';
      setLastPalletAction(`❌ ${message}`);
      alert(message);
    } finally {
      setActivatingPalletId(null);
    }
  }, [clearCurrentPalletCache, loadPalletInfo, loadCompletedPallets, palletInfo?.moId, setSelectedMoId]);

  const handleDeleteEmptyPallet = useCallback(async (pallet: any) => {
    const panelCount = Number(pallet.currentPanelCount ?? pallet.panelCount ?? 0);
    if (panelCount > 0) {
      alert('Only empty pallets can be deleted.');
      return;
    }

    if (!confirm(`Delete empty pallet ${pallet.palletNumber}? This cannot be undone.`)) {
      return;
    }

    try {
      setDeletingPalletId(pallet.id);
      const response = await makeAuthenticatedRequest(`/api/v1/pallets/${pallet.id}`, {
        method: 'DELETE'
      });
      const data = await response.json().catch(() => ({}));

      if (!response.ok || data?.success === false) {
        throw new Error(data?.message || data?.error || 'Failed to delete pallet');
      }

      setLastPalletAction(`✅ Deleted empty pallet ${pallet.palletNumber}`);

      if (palletInfo?.id === pallet.id) {
        setPalletInfo(null);
      }

      clearCurrentPalletCache();
      await loadPalletInfo(selectedMoId);

      if (selectedMoId) {
        await loadCompletedPallets(selectedMoId);
      } else if (pallet.moId) {
        await loadCompletedPallets(pallet.moId);
      }
    } catch (error: any) {
      console.error('Failed to delete empty pallet:', error);
      const message = error?.message || 'Failed to delete pallet';
      setLastPalletAction(`❌ ${message}`);
      alert(message);
    } finally {
      setDeletingPalletId(null);
    }
  }, [clearCurrentPalletCache, loadCompletedPallets, loadPalletInfo, palletInfo?.id, selectedMoId]);

  // Add panel to closed pallet
  const handleAddPanelToClosedPallet = useCallback(async (barcode: string) => {
    const normalizedBarcode = normalizeBarcodeInput(barcode);
    if (!palletToEdit) return;
    
    try {
      setIsScanning(true);

      // Get panel by barcode
      const panelResponse = await makeAuthenticatedRequest(`/api/v1/panels/${encodeURIComponent(normalizedBarcode)}`);
      
      if (!panelResponse.ok) {
        throw new Error('Panel not found');
      }
      
      const panelData = await panelResponse.json();
      const panel = panelData.data;
      
      // Check if panel is ready for pallet
      if (panel.status !== 'COMPLETED' && !panel.station_4_completed_at) {
        throw new Error('Panel must be completed at Station 4 before adding to pallet');
      }
      
      // Add panel to pallet
      const addResponse = await makeAuthenticatedRequest(`/api/v1/pallets/${palletToEdit.id}/panels`, {
        method: 'POST',
        body: JSON.stringify({
          panelId: panel.id,
          panelBarcode: normalizedBarcode,
          finalGrade: 'A' // Default grade when adding to existing pallet
        })
      });
      
      if (addResponse.ok) {
        setLastPalletAction(`✅ Panel ${normalizedBarcode} added to pallet ${palletToEdit.palletNumber}`);
        await loadPalletData(palletToEdit.id);
        if (palletInfo?.id === palletToEdit.id) {
          await loadPalletInfo();
        }
        if (palletInfo?.moId) {
          await loadCompletedPallets(palletInfo.moId);
        }
      } else {
        const errorData = await addResponse.json();
        // Check if pallet is full - offer to create new pallet
        if (errorData.code === 'PALLET_FULL') {
          setPalletFullInfo({
            palletNumber: palletToEdit.palletNumber,
              moId: palletToEdit.moId,
              pendingBarcode: normalizedBarcode
            });
          setShowPalletFullModal(true);
          setLastPalletAction(`⚠️ Pallet ${palletToEdit.palletNumber} is full`);
          return;
        }
        throw new Error(errorData.message || 'Failed to add panel to pallet');
      }
    } catch (error: any) {
      console.error('Failed to add panel to closed pallet:', error);
      setScanError(error.message || 'Failed to add panel to pallet');
      setLastPalletAction(`❌ ${error.message || 'Failed to add panel'}`);
    } finally {
      setIsScanning(false);
    }
  }, [palletToEdit, loadPalletData, loadPalletInfo, loadCompletedPallets, palletInfo]);

  // Close pallet manually
  const handleClosePallet = useCallback(async (pallet: PalletInfo) => {
    try {
      const token = getAccessToken();
      if (!token) {
        alert('Authentication required');
        return;
      }
      
      const response = await fetch(`/api/v1/pallets/${pallet.id}/status`, {
        method: 'PUT',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          status: 'CLOSED',
          notes: ''
        })
      });
      
      if (response.ok) {
        setLastPalletAction(`✅ Pallet ${pallet.palletNumber} closed`);
        // Clear current pallet info since we just closed it - don't reload to avoid showing it again
        setPalletInfo(null);
        clearCurrentPalletCache();
        // Reload completed pallets if we have an MO ID
        if (pallet.moId) {
          await loadCompletedPallets(pallet.moId);
        }
      } else {
        const errorData = await response.json();
        alert(`Failed to close pallet: ${errorData.message || 'Unknown error'}`);
      }
    } catch (error: any) {
      console.error('Failed to close pallet:', error);
      alert(`Failed to close pallet: ${error.message}`);
    }
  }, [clearCurrentPalletCache, loadPalletInfo, loadCompletedPallets]);

  // Handle creating a new pallet when current one is full
  const handleCreateNewPalletFromFull = useCallback(async () => {
    if (!palletFullInfo) return;
    
    try {
      setIsCreatingNewPallet(true);
      const token = getAccessToken();
      if (!token) {
        alert('Authentication required');
        return;
      }
      
      // Create new pallet for the same MO
      const createResponse = await fetch('/api/v1/pallets', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          moId: palletFullInfo.moId,
          capacity: 25 // Default capacity
        })
      });
      
      if (!createResponse.ok) {
        const errorData = await createResponse.json();
        throw new Error(errorData.message || 'Failed to create new pallet');
      }
      
      const newPalletData = await createResponse.json();
      const newPallet = newPalletData.data;
      
      setLastPalletAction(`✅ New pallet ${newPallet.palletNumber || newPallet.pallet_number} created`);
      setShowPalletFullModal(false);
      clearCurrentPalletCache();
      
      // Refresh pallet list
      await loadPalletInfo(palletFullInfo.moId);
      if (palletFullInfo.moId) {
        await loadCompletedPallets(palletFullInfo.moId);
      }
      
      // Set the new pallet as the one being edited so user can add the pending panel
      setPalletToEdit({
        id: newPallet.id,
        palletNumber: newPallet.palletNumber || newPallet.pallet_number,
        moId: palletFullInfo.moId,
        orderNumber: palletInfo?.orderNumber || '',
        status: 'OPEN',
        averageWattage: null
      });
      setShowAddPanelToClosed(true);
      
      setPalletFullInfo(null);
    } catch (error: any) {
      console.error('Failed to create new pallet:', error);
      alert(`Failed to create new pallet: ${error.message}`);
    } finally {
      setIsCreatingNewPallet(false);
    }
  }, [clearCurrentPalletCache, palletFullInfo, loadPalletInfo, loadCompletedPallets, palletInfo]);

  // Load pallet info on component mount
  useEffect(() => {
    loadPalletInfo();
  }, [loadPalletInfo]);

  // Track if we've already logged a 429 error for manufacturing orders
  const last429OrdersErrorRef = useRef<{ key: string; timestamp: number } | null>(null);
  
  // Load manufacturing orders with request deduplication
  useEffect(() => {
    const fetchOrders = async () => {
      try {
        const response = await requestDeduplication.execute(
          'manufacturing_orders_pallet_manager',
          () => apiClient.getManufacturingOrders(),
          { ttl: 5000 } // 5 second deduplication window
        );
        
        const orders = Array.isArray(response?.data) ? response.data : [];
        const mapped: ManufacturingOrderOption[] = orders
          .filter((order: any) => order.status !== 'SHIPPED')
          .map((order: any) => ({
            id: order.id,
            orderNumber: order.order_number || order.orderNumber || `MO-${order.id}`,
            createdAt: order.created_at || order.createdAt || null
          }));
        setAvailableOrders(mapped);
      } catch (error: any) {
        // Check if this is a 429 error (from apiClient or direct fetch)
        const is429 = error?.status === 429 || 
                     error?.response?.status === 429 || 
                     error?.message?.includes('Rate limited') ||
                     error?.message?.includes('429');
        const now = Date.now();
        
        if (is429) {
          // Only log 429 error once per 10 seconds to reduce noise
          // Use a more lenient time window since multiple catch blocks may catch the same error
          if (!last429OrdersErrorRef.current || 
              last429OrdersErrorRef.current.key !== 'manufacturing_orders_pallet_manager' ||
              now - last429OrdersErrorRef.current.timestamp > 10000) {
            const retryAfter = parseInt(
              error?.response?.headers?.get('Retry-After') || 
              error?.headers?.get?.('Retry-After') || 
              '60', 
              10
            );
            console.warn(`Rate limited on manufacturing orders endpoint. Backing off for ${Math.min(retryAfter, 30)}s`);
            last429OrdersErrorRef.current = { key: 'manufacturing_orders_pallet_manager', timestamp: now };
          }
          // Silently handle 429 errors - don't log them again
        } else {
          console.error('Failed to load manufacturing orders for pallet manager:', error);
        }
      }
    };

    fetchOrders();
  }, []);

  useEffect(() => {
    if (!selectedMoId) {
      if (palletInfo?.moId) {
        setSelectedMoId(palletInfo.moId);
        loadCompletedPallets(palletInfo.moId);
      }
      return;
    }
    loadCompletedPallets(selectedMoId);
  }, [selectedMoId, loadCompletedPallets, palletInfo?.moId]);

  // Load completed pallets when pallet info changes
  useEffect(() => {
    if (palletInfo?.moId) {
      loadCompletedPallets(palletInfo.moId);
    }
  }, [palletInfo?.moId, loadCompletedPallets]);

  // Auto-refresh pallet info every 15 seconds (with rate limiting protection built into loadPalletInfo)
  useEffect(() => {
    const interval = setInterval(() => {
      // loadPalletInfo has built-in rate limiting, so it will skip if called too frequently
      loadPalletInfo();
      // Also refresh completed pallets for current pallet's MO if available
      if (palletInfo?.moId) {
        loadCompletedPallets(palletInfo.moId);
      }
    }, 15000);
    return () => clearInterval(interval);
  }, [loadPalletInfo, loadCompletedPallets, palletInfo?.moId]);

  return (
    <div className="space-y-6 max-w-7xl mx-auto p-6">
      {/* Page Header */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold text-gray-900 flex items-center">
              <RectangleStackIcon className="h-8 w-8 text-blue-600 mr-3" />
              Pallet Management and Pack Out
            </h1>
            <p className="text-gray-600 mt-2">
              Create, manage, and track pallets for completed solar panels
            </p>
          </div>
          <StatusIndicator 
            status={palletInfo?.status === 'COMPLETE' ? 'success' : palletInfo?.status === 'OPEN' ? 'warning' : 'idle'}
            text={palletInfo ? `Current: ${palletInfo.palletNumber}` : 'No Active Pallet'}
          />
        </div>
      </div>

      {/* Last Pallet Action Notification */}
      {lastPalletAction && (
        <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center">
              <InformationCircleIcon className="h-5 w-5 text-blue-600 mr-2" />
              <p className="text-blue-800">{lastPalletAction}</p>
            </div>
            <button
              onClick={() => setLastPalletAction(null)}
              className="text-blue-600 hover:text-blue-800"
            >
              ✕
            </button>
          </div>
        </div>
      )}

      {/* Barcode Scanner Section - Only show if there's an active pallet */}
      {palletInfo && (
        <Card className="p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-xl font-semibold text-gray-900 flex items-center">
              <QrCodeIcon className="h-6 w-6 mr-2 text-blue-600" />
              Scan Panels to Add to Pallet
            </h2>
          </div>
          
          <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 mb-4">
            <p className="text-sm text-blue-800">
              <strong>Active Pallet:</strong> {palletInfo.palletNumber} ({palletInfo.panelCount || 0} / {palletInfo.maxCapacity || 25} panels)
            </p>
          </div>

          <BarcodeScanner
            onScanSuccess={handlePanelScan}
            onManualEntry={handlePanelScan}
            onScanError={(msg)=> setScanError(msg)}
            className=""
          />

          {scanError && (
            <div className="mt-4 p-4 bg-red-50 border border-red-200 rounded-lg">
              <p className="text-sm text-red-800">⚠️ {scanError}</p>
            </div>
          )}
        </Card>
      )}

      <Modal
        isOpen={showMoModal}
        onClose={() => {
          setShowMoModal(false);
          setSearchTerm('');
          setCurrentOrderPage(1);
        }}
        title="Select Manufacturing Order"
        size="md"
      >
        <div className="space-y-4">
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => {
              setSearchTerm(e.target.value);
              setCurrentOrderPage(1);
            }}
            placeholder="Search orders..."
            className="w-full border rounded px-3 py-2 text-sm"
          />
          <div className="max-h-96 overflow-y-auto border rounded">
            {filteredOrders.length === 0 ? (
              <div className="p-4 text-sm text-gray-500">No manufacturing orders found.</div>
            ) : (
              <>
                <ul className="divide-y">
                  {paginatedOrders.map((order) => (
                    <li key={order.id}>
                      <button
                        type="button"
                        className={`w-full text-left px-4 py-3 text-sm ${
                          selectedMoId === order.id ? 'bg-blue-50 text-blue-700 font-semibold' : 'hover:bg-gray-50'
                        }`}
                        onClick={async () => {
                          setSelectedMoId(order.id);
                          // Clear current pallet when selecting a different MO
                          setPalletInfo(null);
                          clearCurrentPalletCache();
                          // Don't reload pallet info - we want to show "no active pallet"
                          await loadCompletedPallets(order.id);
                          await loadPalletInfo(order.id);
                          setShowMoModal(false);
                          setSearchTerm('');
                          setCurrentOrderPage(1);
                        }}
                      >
                        {order.orderNumber}
                      </button>
                    </li>
                  ))}
                </ul>
                {filteredOrders.length > pageSize && (
                  <div className="flex items-center justify-between px-2 py-3 text-sm text-gray-600">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setCurrentOrderPage((prev) => Math.max(1, prev - 1))}
                      disabled={currentOrderPage === 1}
                    >
                      Previous
                    </Button>
                    <span>
                      Page {currentOrderPage} of {totalOrderPages}
                    </span>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setCurrentOrderPage((prev) => Math.min(totalOrderPages, prev + 1))}
                      disabled={currentOrderPage === totalOrderPages}
                    >
                      Next
                    </Button>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </Modal>

      {/* Current Pallet Dashboard */}
      <div className="grid grid-cols-1 gap-6">
        {/* Current Pallet Status */}
        <Card className="p-6">
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-xl font-semibold text-gray-900">Current Pallet</h2>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={loadPalletInfo}
                disabled={isLoadingPallet}
              >
                <ArrowPathIcon className={`h-4 w-4 ${isLoadingPallet ? 'animate-spin' : ''}`} />
              </Button>
              <Button
                variant="primary"
                size="sm"
                onClick={() => setShowManualPalletModal(true)}
              >
                <PlusIcon className="h-4 w-4 mr-1" />
                Create Pallet
              </Button>
            </div>
          </div>
          
          {palletInfo ? (
            <div className="space-y-6">
              {/* Pallet Overview */}
              <div className="grid grid-cols-2 md:grid-cols-3 gap-6">
                <div className="text-center p-4 bg-gray-50 rounded-lg">
                  <p className="text-xs text-gray-600 uppercase tracking-wide mb-1">Pallet Number</p>
                  <p className="text-lg font-bold text-gray-900">{palletInfo.palletNumber}</p>
                </div>
                <div className="text-center p-4 bg-blue-50 rounded-lg">
                  <p className="text-xs text-gray-600 uppercase tracking-wide mb-1">Order Number</p>
                  <p className="text-lg font-bold text-blue-900">{palletInfo.orderNumber}</p>
                </div>
                <div className="text-center p-4 bg-green-50 rounded-lg">
                  <p className="text-xs text-gray-600 uppercase tracking-wide mb-1">Panel Count</p>
                  <p className="text-lg font-bold text-green-900">{palletInfo.panelCount || 0} / {palletInfo.maxCapacity || 25}</p>
                </div>
              </div>
              
              {/* Action Buttons */}
              <div className="flex flex-wrap gap-3 pt-4 border-t">
                <Button
                  variant="primary"
                  onClick={() => loadPalletData(palletInfo.id)}
                  className="flex-1 min-w-[180px]"
                >
                  <DocumentTextIcon className="h-5 w-5 mr-2" />
                  View Full Details
                </Button>
                <Button
                  variant="outline"
                  onClick={async () => {
                    setDownloadingCurrent(true);
                    await downloadPalletSheet(palletInfo.id, palletInfo.palletNumber);
                    setDownloadingCurrent(false);
                  }}
                  disabled={downloadingCurrent}
                  className="flex-1 min-w-[180px]"
                >
                  {downloadingCurrent ? (
                    <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-current mr-2" />
                  ) : (
                    <DocumentTextIcon className="h-5 w-5 mr-2" />
                  )}
                  Download Sheet
                </Button>
                <Button
                  variant="outline"
                  onClick={async () => {
                    setPrintingCurrent(true);
                    await printPalletSheet(palletInfo.id);
                    setPrintingCurrent(false);
                  }}
                  disabled={printingCurrent}
                  className="flex-1 min-w-[180px]"
                >
                  {printingCurrent ? (
                    <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-current mr-2" />
                  ) : (
                    <PrinterIcon className="h-5 w-5 mr-2" />
                  )}
                  Print Sheet
                </Button>
                {(palletInfo.status === 'OPEN' || palletInfo.status === 'ACTIVE') && palletInfo.panelCount > 0 && (
                  <Button
                    variant="outline"
                    onClick={() => handleClosePallet(palletInfo)}
                    className="flex-1 min-w-[180px]"
                  >
                    <CheckCircleIcon className="h-5 w-5 mr-2" />
                    Close Pallet
                  </Button>
                )}
                {(palletInfo.status === 'OPEN' || palletInfo.status === 'CLOSED') && (palletInfo.panelCount || 0) === 0 && (
                  <Button
                    variant="outline"
                    onClick={() => {
                      void handleDeleteEmptyPallet(palletInfo);
                    }}
                    disabled={deletingPalletId === palletInfo.id}
                    className="flex-1 min-w-[180px] text-red-600 hover:text-red-800"
                  >
                    {deletingPalletId === palletInfo.id ? (
                      <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-current mr-2" />
                    ) : (
                      <TrashIcon className="h-5 w-5 mr-2" />
                    )}
                    Delete Empty Pallet
                  </Button>
                )}
                {palletInfo.status === 'CLOSED' && palletInfo.panelCount < palletInfo.maxCapacity && (
                  <Button
                    variant="outline"
                    onClick={async () => {
                      if (!confirm(`Reopen pallet ${palletInfo.palletNumber}? This will make it the active pallet and allow adding more panels.`)) return;

                      try {
                        const token = getAccessToken();
                        if (!token) {
                          alert('Authentication required');
                          return;
                        }

                        // First, update status to OPEN (required for activation)
                        const statusResponse = await fetch(`/api/v1/pallets/${palletInfo.id}/status`, {
                          method: 'PUT',
                          headers: {
                            'Authorization': `Bearer ${token}`,
                            'Content-Type': 'application/json'
                          },
                          body: JSON.stringify({
                            status: 'OPEN',
                            notes: 'Reopened pallet for additional panels'
                          })
                        });

                        if (!statusResponse.ok) {
                          const errorData = await statusResponse.json();
                          alert(`Failed to reopen pallet: ${errorData.message || 'Unknown error'}`);
                          return;
                        }

                        // Then, activate it to make it the current active pallet
                        const activateResponse = await fetch(`/api/v1/pallets/${palletInfo.id}/activate`, {
                          method: 'POST',
                          headers: {
                            'Authorization': `Bearer ${token}`,
                            'Content-Type': 'application/json'
                          }
                        });

                        if (activateResponse.ok) {
                          setLastPalletAction(`✅ Pallet ${palletInfo.palletNumber} reopened and set as active`);
                          await loadPalletInfo();
                          // Reload completed pallets if we have an MO ID
                          if (palletInfo.moId) {
                            await loadCompletedPallets(palletInfo.moId);
                          }
                        } else {
                          const errorData = await activateResponse.json().catch(() => ({}));
                          // Status was updated but activation failed
                          setLastPalletAction(`✅ Pallet ${palletInfo.palletNumber} reopened (activation failed: ${errorData.message || 'Unknown error'})`);
                          await loadPalletInfo();
                        }
                      } catch (error: any) {
                        console.error('Failed to reopen pallet:', error);
                        alert(`Failed to reopen pallet: ${error.message}`);
                      }
                    }}
                    className="flex-1 min-w-[180px]"
                  >
                    <ArrowPathIcon className="h-5 w-5 mr-2" />
                    Reopen Pallet
                  </Button>
                )}
              </div>
            </div>
          ) : (
            <div className="text-center py-12">
              <CubeIcon className="h-16 w-16 text-gray-400 mx-auto mb-4" />
              <p className="text-gray-600 text-lg mb-6">No active pallet</p>
              <Button
                variant="primary"
                size="lg"
                onClick={() => setShowManualPalletModal(true)}
              >
                <PlusIcon className="h-5 w-5 mr-2" />
                Create Manual Pallet
              </Button>
            </div>
          )}
        </Card>
      </div>


      {/* Completed Pallets Section */}
      <Card className="p-6">
        <div className="flex items-center justify-between mb-6">
          <div className="space-y-1">
            <h2 className="text-xl font-semibold text-gray-900">Pallets for Manufacturing Orders</h2>
            <p className="text-sm text-gray-600">
              {selectedMoId
                ? (
                    <>
                      Viewing pallets for{' '}
                      <span className="font-medium">
                        {availableOrders.find((order) => order.id === selectedMoId)?.orderNumber}
                      </span>
                    </>
                  )
                : 'Select a manufacturing order to view its pallets.'}
            </p>
          </div>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => selectedMoId && loadCompletedPallets(selectedMoId)}
              disabled={isLoadingCompletedPallets}
            >
              <ArrowPathIcon className={`h-4 w-4 ${isLoadingCompletedPallets ? 'animate-spin' : ''}`} />
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={() => {
                setCurrentOrderPage(1);
                setShowMoModal(true);
              }}
            >
              Select Order
            </Button>
            {selectedMoId && completedPallets.length > 0 && (
              <Button
                variant="outline"
                size="sm"
                onClick={handlePrintAllSheetsForMO}
                disabled={isPrintingAllSheets}
              >
                {isPrintingAllSheets ? (
                  <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-current mr-1" />
                ) : (
                  <PrinterIcon className="h-4 w-4 mr-1" />
                )}
                Print All ({completedPallets.length})
              </Button>
            )}
          </div>
        </div>
        {isLoadingCompletedPallets ? (
          <div className="text-center py-8">
            <LoadingSpinner />
          </div>
        ) : selectedMoId && completedPallets.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead className="bg-gray-50">
                <tr>
                  <th className="text-left p-3 font-semibold text-gray-700">Pallet Number</th>
                  <th className="text-left p-3 font-semibold text-gray-700">Status</th>
                  <th className="text-left p-3 font-semibold text-gray-700">Panels</th>
                  <th className="text-left p-3 font-semibold text-gray-700">Completed</th>
                  <th className="text-left p-3 font-semibold text-gray-700">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {completedPallets.map((pallet: any) => (
                  <tr key={pallet.id} className="hover:bg-gray-50">
                    <td className="p-3 font-mono font-medium">{pallet.palletNumber}</td>
                    <td className="p-3">
                      <span className={`px-2 py-1 rounded text-xs font-semibold ${
                        pallet.status === 'FULL'
                          ? 'bg-green-100 text-green-800'
                          : pallet.status === 'ACTIVE'
                          ? 'bg-emerald-100 text-emerald-800'
                          : pallet.status === 'CLOSED'
                          ? 'bg-blue-100 text-blue-800'
                          : 'bg-gray-100 text-gray-800'
                      }`}>
                        {pallet.status}
                      </span>
                    </td>
                    <td className="p-3">{pallet.currentPanelCount} / {pallet.maxCapacity}</td>
                    <td className="p-3">{pallet.completedAt ? new Date(pallet.completedAt).toLocaleString() : 'N/A'}</td>
                    <td className="p-3">
                      <div className="flex gap-2">
                        {pallet.status === 'OPEN' && palletInfo?.id !== pallet.id && (
                          <Button
                            variant="primary"
                            size="sm"
                            onClick={() => {
                              void handleActivatePallet(pallet.id);
                            }}
                            disabled={activatingPalletId === pallet.id}
                          >
                            {activatingPalletId === pallet.id ? 'Activating…' : 'Make Active'}
                          </Button>
                        )}
                        {pallet.status === 'CLOSED' && pallet.currentPanelCount < pallet.maxCapacity && (
                          <Button
                            variant="primary"
                            size="sm"
                            onClick={async () => {
                              if (!confirm(`Reopen pallet ${pallet.palletNumber}? This will make it the active pallet and allow adding more panels.`)) return;

                              try {
                                const token = getAccessToken();
                                if (!token) {
                                  alert('Authentication required');
                                  return;
                                }

                                // First, update status to OPEN (required for activation)
                                const statusResponse = await fetch(`/api/v1/pallets/${pallet.id}/status`, {
                                  method: 'PUT',
                                  headers: {
                                    'Authorization': `Bearer ${token}`,
                                    'Content-Type': 'application/json'
                                  },
                                  body: JSON.stringify({
                                    status: 'OPEN',
                                    notes: 'Reopened pallet for additional panels'
                                  })
                                });

                                if (!statusResponse.ok) {
                                  const errorData = await statusResponse.json();
                                  alert(`Failed to reopen pallet: ${errorData.message || 'Unknown error'}`);
                                  return;
                                }

                                // Then, activate it to make it the current active pallet
                                const activateResponse = await fetch(`/api/v1/pallets/${pallet.id}/activate`, {
                                  method: 'POST',
                                  headers: {
                                    'Authorization': `Bearer ${token}`,
                                    'Content-Type': 'application/json'
                                  }
                                });

                                if (activateResponse.ok) {
                                  setLastPalletAction(`✅ Pallet ${pallet.palletNumber} reopened and set as active`);
                                  await loadPalletInfo();
                                  // Reload completed pallets to refresh the list
                                  if (selectedMoId) {
                                    await loadCompletedPallets(selectedMoId);
                                  }
                                } else {
                                  const errorData = await activateResponse.json().catch(() => ({}));
                                  setLastPalletAction(`✅ Pallet ${pallet.palletNumber} reopened (activation failed: ${errorData.message || 'Unknown error'})`);
                                  await loadPalletInfo();
                                }
                              } catch (error: any) {
                                console.error('Failed to reopen pallet:', error);
                                alert(`Failed to reopen pallet: ${error.message}`);
                              }
                            }}
                          >
                            <ArrowPathIcon className="h-4 w-4 mr-1" />
                            Reopen
                          </Button>
                        )}
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => loadPalletData(pallet.id)}
                        >
                          <DocumentTextIcon className="h-4 w-4 mr-1" />
                          View
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={async () => {
                            await downloadPalletSheet(pallet.id, pallet.palletNumber);
                          }}
                        >
                          <DocumentTextIcon className="h-4 w-4 mr-1" />
                          Download
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={async () => {
                            await printPalletSheet(pallet.id);
                          }}
                        >
                          <PrinterIcon className="h-4 w-4 mr-1" />
                          Print
                        </Button>
                        {(pallet.status === 'OPEN' || pallet.status === 'CLOSED') && Number(pallet.currentPanelCount || 0) === 0 && (
                          <Button
                            variant="outline"
                            size="sm"
                            className="text-red-600 hover:text-red-800"
                            onClick={() => {
                              void handleDeleteEmptyPallet(pallet);
                            }}
                            disabled={deletingPalletId === pallet.id}
                          >
                            {deletingPalletId === pallet.id ? (
                              <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-current mr-1" />
                            ) : (
                              <TrashIcon className="h-4 w-4 mr-1" />
                            )}
                            Delete Empty
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : selectedMoId ? (
          <div className="text-center py-8 text-sm text-gray-500">
            No pallets found for this manufacturing order.
          </div>
        ) : (
          <div className="text-center py-8 text-sm text-gray-500">
            Select a manufacturing order to view its pallets.
          </div>
        )}
      </Card>

      {/* Add Panel to Closed Pallet Modal */}
      <Modal
        isOpen={showAddPanelToClosed}
        onClose={() => {
          setShowAddPanelToClosed(false);
          setPalletToEdit(null);
          setScanError(null);
        }}
        title={`Add Panel to Pallet ${palletToEdit?.palletNumber}`}
        size="md"
      >
        {palletToEdit && (
          <div className="space-y-6">
            <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
              <p className="text-sm text-blue-800">
                <strong>Pallet:</strong> {palletToEdit.palletNumber}<br />
                <strong>Status:</strong> {palletToEdit.status}<br />
                <strong>Current Panels:</strong> {palletToEdit.panelCount || 0} / {palletToEdit.maxCapacity || 25}
              </p>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Scan or Enter Panel Barcode
              </label>
              <BarcodeScanner
                onScanSuccess={handleAddPanelToClosedPallet}
                onManualEntry={handleAddPanelToClosedPallet}
                onScanError={(msg) => setScanError(msg)}
                className=""
              />
              {scanError && (
                <div className="mt-4 p-4 bg-red-50 border border-red-200 rounded-lg">
                  <p className="text-sm text-red-800">⚠️ {scanError}</p>
                </div>
              )}
            </div>

            <div className="flex gap-3 pt-4 border-t">
              <Button
                variant="outline"
                onClick={() => {
                  setShowAddPanelToClosed(false);
                  setPalletToEdit(null);
                  setScanError(null);
                }}
                className="flex-1"
              >
                Cancel
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Pallet Details Modal */}
      <Modal
        isOpen={showPalletModal}
        onClose={() => {
          setShowPalletModal(false);
          setPalletToEdit(null);
        }}
        title="Pallet Details"
        size="lg"
      >
        {palletData ? (
          <div className="space-y-6">
            <div className="grid grid-cols-2 gap-6">
              <div className="p-4 bg-gray-50 rounded-lg">
                <p className="text-sm text-gray-600 mb-1">Pallet Number</p>
                <p className="font-bold text-lg">{palletData.palletInfo?.palletNumber}</p>
              </div>
              <div className="p-4 bg-gray-50 rounded-lg">
                <p className="text-sm text-gray-600 mb-1">Status</p>
                <p className="font-bold text-lg">{palletData.palletInfo?.status}</p>
              </div>
              <div className="p-4 bg-blue-50 rounded-lg">
                <p className="text-sm text-gray-600 mb-1">Total Panels</p>
                <p className="font-bold text-lg text-blue-900">{palletData.aggregatedData?.totalPanels}</p>
              </div>

            </div>
            
            <div className="border-t pt-4">
              <div className="flex items-center justify-between mb-3">
                <h4 className="font-semibold text-gray-900">Panel Data</h4>
              </div>
              <div className="max-h-96 overflow-y-auto border rounded-lg">
                <table className="min-w-full text-sm">
                  <thead className="bg-gray-50 sticky top-0">
                    <tr className="border-b">
                      <th className="text-left p-3 font-semibold">Position</th>
                      <th className="text-left p-3 font-semibold">Barcode</th>
                      <th className="text-left p-3 font-semibold">Grade</th>
                      <th className="text-left p-3 font-semibold">Wattage</th>
                      {(palletData.palletInfo?.status === 'OPEN' || palletData.palletInfo?.status === 'ACTIVE' || palletData.palletInfo?.status === 'CLOSED' || palletData.palletInfo?.status === 'FULL') && (
                        <th className="text-left p-3 font-semibold">Actions</th>
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {palletData.panelData?.map((panel: any, index: number) => (
                      <tr key={index} className="border-b hover:bg-gray-50">
                        <td className="p-3 font-medium">{panel.position}</td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              handleBarcodeClick(panel.panel_barcode);
                            }}
                            className="text-xs font-mono font-medium text-primary-600 hover:text-primary-800 hover:underline cursor-pointer"
                            title="Click to view full barcode history"
                          >
                            {panel.panel_barcode}
                          </button>
                        </td>
                        <td className="p-3">
                          <span className={`px-2 py-1 rounded text-xs font-semibold ${
                            panel.final_grade === 'A' 
                              ? 'bg-green-100 text-green-800' 
                              : panel.final_grade === 'B'
                              ? 'bg-yellow-100 text-yellow-800'
                              : 'bg-red-100 text-red-800'
                          }`}>
                            {panel.final_grade || 'A'}
                          </span>
                        </td>
                        <td className="p-3 font-semibold">{panel.panel_wattage ? `${panel.panel_wattage}W` : 'N/A'}</td>
                        {(palletData.palletInfo?.status === 'OPEN' || palletData.palletInfo?.status === 'ACTIVE' || palletData.palletInfo?.status === 'CLOSED' || palletData.palletInfo?.status === 'FULL') && (
                          <td className="p-3">
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => handleRemovePanel(panel.panel_id, panel.panel_barcode, palletData.palletInfo.id)}
                              disabled={removingPanel === panel.panel_id}
                              className="text-red-600 hover:text-red-800"
                            >
                              <TrashIcon className="h-4 w-4" />
                            </Button>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="pt-4 border-t">
              <Button
                variant="primary"
                onClick={() => {
                  setShowPalletModal(false);
                  setPalletToEdit(null);
                }}
                className="w-full py-3 text-base"
              >
                Close
              </Button>
            </div>
          </div>
        ) : (
          <div className="py-12 text-center">
            <LoadingSpinner size="lg" />
          </div>
        )}
      </Modal>

      {/* Rescan Confirmation Modal */}
      <Modal
        isOpen={showRescanConfirm}
        onClose={() => {
          setShowRescanConfirm(false);
          setRescanInfo(null);
          setIsScanning(false);
        }}
        title="Panel Rescan Confirmation"
        size="md"
      >
        {rescanInfo ? (
          <div className="space-y-4">
            <div className="p-4 bg-yellow-50 border border-yellow-200 rounded-lg">
              <div className="flex items-start gap-3">
                <InformationCircleIcon className="h-6 w-6 text-yellow-600 flex-shrink-0 mt-0.5" />
                <div>
                  <h3 className="font-semibold text-yellow-900 mb-2">This panel has already been graded</h3>
                  <p className="text-sm text-yellow-800">
                    Panel <span className="font-mono font-semibold">{rescanInfo.panel.barcode}</span> is currently on pallet <span className="font-semibold">{rescanInfo.palletNumber}</span>.
                  </p>
                </div>
              </div>
            </div>

            {rescanInfo.previousGrade && (
              <div className="p-3 bg-gray-50 border border-gray-200 rounded">
                <div className="text-sm">
                  <span className="font-medium text-gray-700">Previous Grade: </span>
                  <span className={`font-semibold ${
                    rescanInfo.previousGrade === 'A' ? 'text-green-600' :
                    rescanInfo.previousGrade === 'B' ? 'text-yellow-600' :
                    'text-red-600'
                  }`}>
                    {rescanInfo.previousGrade}
                  </span>
                  {rescanInfo.previousNotes && (
                    <div className="mt-2">
                      <span className="font-medium text-gray-700">Previous Notes: </span>
                      <p className="text-gray-600 mt-1">{rescanInfo.previousNotes}</p>
                    </div>
                  )}
                </div>
              </div>
            )}

            <div className="p-3 bg-blue-50 border border-blue-200 rounded">
              <p className="text-sm text-blue-800">
                {rescanInfo.isSamePallet ? (
                  <>You are about to re-grade this panel for the same pallet. The panel will be removed from the pallet and you can assign a new grade.</>
                ) : (
                  <>You are about to remove this panel from pallet <span className="font-semibold">{rescanInfo.palletNumber}</span> and re-grade it for pallet <span className="font-semibold">{palletInfo?.palletNumber}</span>.</>
                )}
              </p>
            </div>

            <div className="flex gap-3 pt-2 border-t">
              <Button
                variant="outline"
                className="flex-1"
                onClick={() => {
                  setShowRescanConfirm(false);
                  setRescanInfo(null);
                  setIsScanning(false);
                }}
              >
                Cancel
              </Button>
              <Button
                variant="primary"
                className="flex-1"
                onClick={async () => {
                  // Proceed to final inspection modal
                  if (!rescanInfo || !palletInfo) return;
                  
                  const token = getAccessToken();
                  if (!token) {
                    setScanError('Authentication required');
                    setShowRescanConfirm(false);
                    return;
                  }

                  try {
                    // If on different pallet, remove it first
                    if (!rescanInfo.isSamePallet && rescanInfo.previousPalletId) {
                      try {
                        const removeResponse = await fetch(`/api/v1/pallets/${rescanInfo.previousPalletId}/panels/${rescanInfo.panel.id}`, {
                          method: 'DELETE',
                          headers: {
                            'Authorization': `Bearer ${token}`,
                            'Content-Type': 'application/json'
                          }
                        });
                        
                        if (!removeResponse.ok) {
                          const errorData = await removeResponse.json().catch(() => ({}));
                          throw new Error(errorData.error || errorData.message || 'Failed to remove panel from previous pallet');
                        }
                        
                        setLastPalletAction(`ℹ️ Panel ${rescanInfo.panel.barcode} removed from pallet ${rescanInfo.palletNumber}`);
                      } catch (removeErr: any) {
                        console.error('Failed to remove from previous pallet:', removeErr);
                        setScanError(`Failed to remove panel from previous pallet: ${removeErr.message}`);
                        setShowRescanConfirm(false);
                        return;
                      }
                    }
                    
                    // Open final inspection modal
                    setFinalPanel(rescanInfo.panel);
                    setPreviousGrade(rescanInfo.previousGrade);
                    // Map previous grade to finalGrade type (only 'A' or 'INVESTIGATE' or null)
                    const mappedGrade: 'A'|'INVESTIGATE'|null = 
                      rescanInfo.previousGrade === 'INVESTIGATE' || rescanInfo.previousGrade === 'A' 
                        ? rescanInfo.previousGrade 
                        : null;
                    setFinalGrade(mappedGrade);
                    setFinalNotes(rescanInfo.previousNotes);
                    setSelectedReasons([]); // No longer using reasons
                    setShowRescanConfirm(false);
                    
                    // Check for relevant panel history (failures, repairs) before opening inspection
                    const panelBarcode = rescanInfo.panel.barcode;
                    try {
                      const historyResponse = await makeAuthenticatedRequest(`/api/v1/barcode/history/${encodeURIComponent(panelBarcode)}`);
                      
                      if (historyResponse.ok) {
                        const historyData = await historyResponse.json();
                        const history = Array.isArray(historyData.data) ? historyData.data : historyData.data?.history || [];
                        
                        // Check if panel has any failures or repairs
                        const hasRelevantHistory = history.some((event: any) => {
                          const eventType = event.eventType || event.event_type || '';
                          const success = event.success;
                          return (
                            eventType.includes('FAIL') ||
                            eventType.includes('REPAIR') ||
                            success === false ||
                            (event.errorMessage || event.error_message)
                          );
                        });
                        
                        setPanelHasRelevantHistory(hasRelevantHistory);
                      } else {
                        setPanelHasRelevantHistory(false);
                      }
                    } catch (historyError) {
                      console.warn('Failed to check panel history:', historyError);
                      setPanelHasRelevantHistory(false);
                    }
                    
                    setShowFinalInspection(true);
                    setRescanInfo(null);
                  } catch (error: any) {
                    console.error('Failed to proceed with rescan:', error);
                    setScanError(error.message || 'Failed to proceed with rescan');
                    setShowRescanConfirm(false);
                  }
                }}
              >
                Proceed to Re-grade
              </Button>
            </div>
          </div>
        ) : (
          <div className="py-10 text-center">
            <LoadingSpinner />
          </div>
        )}
      </Modal>

      {/* Final Visual Inspection / Grading Modal */}
      <Modal
        isOpen={showFinalInspection}
        onClose={() => {
          setShowFinalInspection(false);
          setSelectedCommonFailChecklist(new Set());
          setFailureType('investigate_framed'); // Default value
          setJboxOption('jboxed'); // Default value
          setGridLocation('');
          setPanelHasRelevantHistory(false); // Reset history indicator
        }}
        title="Final Visual Inspection & Grading"
        size={finalGrade === 'INVESTIGATE' ? 'xl' : 'md'}
      >
        {finalPanel ? (
          <div className="space-y-5">
            <div className="p-3 bg-blue-50 border border-blue-200 rounded">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-blue-900">
                    Panel <span className="font-mono font-semibold">{finalPanel.barcode}</span>
                  </p>
                  <p className="text-xs text-blue-800">Verify panel ID and labeling match the unit in hand.</p>
                </div>
                <button
                  onClick={() => setShowHistoryPopup(true)}
                  className="flex items-center gap-1 px-2 py-1 text-xs font-medium text-blue-700 bg-blue-100 hover:bg-blue-200 border border-blue-300 rounded transition-colors"
                  title="View panel history"
                >
                  <ClockIcon className="h-3.5 w-3.5" />
                  History
                  {panelHasRelevantHistory && (
                    <span className="ml-1 px-1 py-0.5 text-xs font-bold text-red-700 bg-red-100 rounded-full">
                      !
                    </span>
                  )}
                </button>
              </div>
            </div>

            <div className="space-y-2">
              <h4 className="font-semibold text-gray-900">Visual Reminders</h4>
              <ul className="list-disc pl-5 text-sm text-gray-700 space-y-1">
                <li>Verification of panel ID and labeling</li>
                <li>Wattage output value verification</li>
                <li>Cell integrity</li>
                <li>Frame inspection</li>
                <li>Glass clean</li>
                <li>Line/ribbon spacing</li>
                <li>Busbar/insulation</li>
                <li>J-box inspection</li>
                <li>Lamination/backsheet</li>
              </ul>
            </div>

            <div className="space-y-3">
              <h4 className="font-semibold text-gray-900">Grade</h4>
              <div className="flex flex-row gap-4">
                <label className="inline-flex items-center gap-2 text-sm">
                  <input type="radio" name="final-grade" value="A" checked={finalGrade==='A'} onChange={() => { setFinalGrade('A'); setSelectedReasons([]); }} />
                  <span>A — Acceptable</span>
                </label>
                <label className="inline-flex items-center gap-2 text-sm">
                  <input 
                    type="radio" 
                    name="final-grade" 
                    value="INVESTIGATE" 
                    checked={finalGrade==='INVESTIGATE'} 
                    onChange={() => { 
                      setFinalGrade('INVESTIGATE'); 
                      setSelectedReasons([]);
                      // Reset failure fields when switching to INVESTIGATE
                      // Default values: investigate_framed and jboxed (implied)
                      setFailureType('investigate_framed');
                      setJboxOption('jboxed');
                      setGridLocation('');
                      setSelectedCommonFailChecklist(new Set());
                    }} 
                  />
                  <span>Send to be Investigated</span>
                </label>
              </div>
            </div>

            {finalGrade==='INVESTIGATE' && (
              <div className="space-y-4">
                {/* Checkbox Options */}
                <div>
                  <label className="block text-sm font-medium text-gray-900 mb-2">Failure Details (Select all that apply)</label>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2 border border-gray-200 rounded-lg p-3 bg-gray-50">
                    {COMMON_FAIL_CHECKLIST.map(item => (
                      <label key={item} className="flex items-start space-x-2 cursor-pointer p-1.5 rounded hover:bg-white transition-colors">
                        <input
                          type="checkbox"
                          checked={selectedCommonFailChecklist.has(item)}
                          onChange={(e) => {
                            const newSet = new Set(selectedCommonFailChecklist);
                            if (e.target.checked) {
                              newSet.add(item);
                            } else {
                              newSet.delete(item);
                            }
                            setSelectedCommonFailChecklist(newSet);
                          }}
                          className="mt-0.5 h-4 w-4 text-yellow-600 border-gray-300 rounded focus:ring-yellow-500"
                        />
                        <span className="text-sm text-gray-700">{item}</span>
                      </label>
                    ))}
                  </div>
                </div>

                {/* Grid Location (Optional) */}
                <div>
                  <label className="block text-sm font-medium text-gray-900 mb-1">Grid Location (if applicable)</label>
                  <input
                    type="text"
                    value={gridLocation}
                    onChange={(e) => setGridLocation(e.target.value)}
                    className="w-full rounded border border-gray-300 p-2 text-sm"
                    placeholder="Enter grid location"
                  />
                </div>

                {/* Notes (Optional) */}
                <div>
                  <label className="block text-sm font-medium text-gray-900 mb-1">Notes (optional)</label>
                  <textarea
                    value={finalNotes}
                    onChange={(e)=>setFinalNotes(e.target.value)}
                    rows={3}
                    className="w-full rounded border border-gray-300 p-2 text-sm"
                    placeholder="Add additional notes..."
                  />
                </div>
              </div>
            )}

            <div className="flex gap-3 pt-2 border-t">
              <Button
                variant="outline"
                className="flex-1"
                onClick={() => setShowFinalInspection(false)}
              >
                Cancel
              </Button>
              <Button
                variant="primary"
                className="flex-1"
                disabled={!finalGrade}
                onClick={async ()=>{
                  if (!palletInfo || !finalPanel) return;
                  const token = getAccessToken();
                  try {
                    // Check if panel is already on ANY pallet (for removal before re-grading)
                    let isRescan = false;
                    let wasOnPallet = false;
                    let previousPalletId = null;
                    
                    try {
                      const assignmentCheck = await fetch(`/api/v1/panels/${finalPanel.barcode}/assignment`, {
                        headers: {
                          'Authorization': `Bearer ${token}`,
                          'Content-Type': 'application/json'
                        }
                      });
                      
                      if (assignmentCheck.ok) {
                        const assignmentData = await assignmentCheck.json();
                        const assignmentPalletId = assignmentData.data?.palletId || assignmentData.data?.pallet_id;
                        if (assignmentData.data && assignmentPalletId) {
                          wasOnPallet = true;
                          previousPalletId = assignmentPalletId;
                          isRescan = assignmentPalletId === palletInfo.id;
                          
                          // Always remove from pallet first (will re-add if grade is A)
                          const removeResponse = await fetch(`/api/v1/pallets/${assignmentPalletId}/panels/${finalPanel.id}`, {
                            method: 'DELETE',
                            headers: {
                              'Authorization': `Bearer ${token}`,
                              'Content-Type': 'application/json'
                            }
                          });
                          
                          if (!removeResponse.ok) {
                            const errorData = await removeResponse.json().catch(() => ({}));
                            throw new Error(errorData.error || errorData.message || 'Failed to remove panel from pallet for re-grading');
                          }
                        }
                      } else if (assignmentCheck.status === 404) {
                        // Panel is not on any pallet - this is fine, proceed normally
                        console.log('Panel not on any pallet, proceeding with fresh add');
                      } else {
                        // Other error - log but don't block
                        const errorData = await assignmentCheck.json().catch(() => ({}));
                        console.warn('Assignment check returned non-404 error:', assignmentCheck.status, errorData);
                      }
                    } catch (checkErr) {
                      // Network error or other exception - log but proceed normally
                      console.warn('Failed to check panel assignment:', checkErr);
                    }
                    
                    // Always log the grade to audit table
                    // This ensures the latest grade is always available when rescanning
                    try {
                      await fetch('/api/v1/panels/final-visual/audit', {
                        method: 'POST',
                        headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
                        body: JSON.stringify({ 
                          barcode: finalPanel.barcode, 
                          grade: finalGrade === 'INVESTIGATE' ? 'I' : finalGrade, // Backend expects 'I' for investigate
                          reasons: [], 
                          notes: finalGrade === 'INVESTIGATE' ? finalNotes : '' 
                        })
                      });
                    } catch (auditErr) {
                      // Log audit error but don't block - this is best effort
                      console.warn('Failed to log final visual inspection audit:', auditErr);
                    }
                    
                    if (finalGrade === 'A') {
                      // Grade A: Add to pallet (or re-add if it was removed)
                      const addResponse = await fetch(`/api/v1/pallets/${palletInfo.id}/panels`, {
                        method: 'POST',
                        headers: {
                          'Authorization': `Bearer ${token}`,
                          'Content-Type': 'application/json'
                        },
                        body: JSON.stringify({ panelId: finalPanel.id, panelBarcode: finalPanel.barcode, finalGrade: 'A' })
                      });
                      if (!addResponse.ok) {
                        const data = await addResponse.json();
                        throw new Error(data.error || 'Failed to add panel to pallet');
                      }
                      setLastPalletAction(isRescan
                        ? `✅ Panel ${finalPanel.barcode} re-graded as ${finalGrade}${previousGrade ? ` (was ${previousGrade})` : ''} and added to pallet ${palletInfo.palletNumber}`
                        : `✅ Panel ${finalPanel.barcode} added to pallet ${palletInfo.palletNumber}`
                      );
                      await loadPalletInfo();
                      // Also refresh the completed pallets list for the manufacturing order
                      if (palletInfo.moId) {
                        await loadCompletedPallets(palletInfo.moId);
                      }
                    } else if (finalGrade === 'INVESTIGATE') {
                      // Send to be Investigated: do not add to pallet, send to investigation workflow (rework dashboard)
                      // Panel was already removed above if it was on a pallet
                      // Audit has already been logged above with grade 'I'
                      
                      // Default values: investigate_framed and jboxed (implied for pallet manager)
                      const defaultFailureType = 'investigate_framed';
                      const defaultJboxOption = 'jboxed';
                      
                      // Build structured notes with failure details
                      const notesParts = [];
                      notesParts.push(`Failure Type: Investigate Framed`);
                      notesParts.push(`JBOX: Jboxed`);
                      if (gridLocation) {
                        notesParts.push(`Grid Location: ${gridLocation}`);
                      }
                      if (selectedCommonFailChecklist.size > 0) {
                        notesParts.push(`Failure Details: ${Array.from(selectedCommonFailChecklist).join(', ')}`);
                      }
                      if (finalNotes?.trim()) {
                        notesParts.push(`Notes: ${finalNotes.trim()}`);
                      }
                      const structuredNotes = notesParts.join('\n');
                      
                      // Route panel to rework dashboard for investigation
                      try {
                        const routeResponse = await fetch(`/api/v1/panels/${finalPanel.id}/route-to-investigation`, {
                          method: 'POST',
                          headers: {
                            'Authorization': `Bearer ${token}`,
                            'Content-Type': 'application/json'
                          },
                          body: JSON.stringify({
                            notes: structuredNotes,
                            failureType: defaultFailureType,
                            jboxOption: defaultJboxOption,
                            gridLocation,
                            failureChecklist: Array.from(selectedCommonFailChecklist)
                          })
                        });
                        
                        if (!routeResponse.ok) {
                          const errorData = await routeResponse.json().catch(() => ({}));
                          console.warn('Failed to route panel to investigation:', errorData);
                          // Don't throw - still show success message as audit was logged
                        }
                      } catch (routeErr) {
                        console.warn('Error routing panel to investigation:', routeErr);
                        // Don't throw - still show success message as audit was logged
                      }
                      
                      setLastPalletAction(wasOnPallet
                        ? `ℹ️ Panel ${finalPanel.barcode} sent to investigation${previousGrade ? ` (was ${previousGrade})` : ''} and removed from pallet`
                        : `ℹ️ Panel ${finalPanel.barcode} sent to investigation workflow`
                      );
                      // Refresh pallet info to reflect removal
                      await loadPalletInfo();
                    }
                    setShowFinalInspection(false);
                  } catch (e:any) {
                    setLastPalletAction(`❌ ${e.message || 'Failed to process final inspection'}`);
                  }
                }}
              >
                Submit
              </Button>
            </div>
          </div>
        ) : (
          <div className="py-10 text-center">
            <LoadingSpinner />
          </div>
        )}
      </Modal>

      {/* Panel History Modal */}
      {finalPanel && (
        <PanelHistoryModal
          isOpen={showHistoryPopup}
          barcode={finalPanel.barcode}
          onClose={() => setShowHistoryPopup(false)}
        />
      )}

      {/* Pallet Full - Create New Pallet Prompt */}
      <Modal
        isOpen={showPalletFullModal}
        onClose={() => {
          setShowPalletFullModal(false);
          setPalletFullInfo(null);
        }}
        title="Pallet Full"
        size="sm"
      >
        <div className="space-y-4">
          <div className="text-center">
            <div className="mx-auto flex items-center justify-center h-12 w-12 rounded-full bg-yellow-100 mb-4">
              <CubeIcon className="h-6 w-6 text-yellow-600" />
            </div>
            <p className="text-gray-700">
              Pallet <span className="font-semibold">{palletFullInfo?.palletNumber}</span> is full.
            </p>
            <p className="text-gray-600 mt-2">
              Would you like to create a new pallet for this manufacturing order?
            </p>
          </div>
          
          <div className="flex gap-3 pt-4 border-t">
            <Button
              variant="outline"
              className="flex-1"
              onClick={() => {
                setShowPalletFullModal(false);
                setPalletFullInfo(null);
              }}
              disabled={isCreatingNewPallet}
            >
              No
            </Button>
            <Button
              variant="primary"
              className="flex-1"
              onClick={handleCreateNewPalletFromFull}
              disabled={isCreatingNewPallet}
            >
              {isCreatingNewPallet ? (
                <>
                  <LoadingSpinner size="sm" />
                  <span className="ml-2">Creating...</span>
                </>
              ) : (
                'Yes, Create New Pallet'
              )}
            </Button>
          </div>
        </div>
      </Modal>

      {/* Manual Pallet Creation Modal */}
      <ManualPalletModal
        isOpen={showManualPalletModal}
        onClose={() => setShowManualPalletModal(false)}
        onCreatePallet={createManualPallet}
        preselectedOrderId={selectedMoId}
      />

      {/* Panel History Modal */}
      {selectedBarcode && (
        <PanelHistoryModal
          isOpen={isHistoryModalOpen}
          barcode={selectedBarcode}
          onClose={() => {
            setIsHistoryModalOpen(false);
            setSelectedBarcode(null);
          }}
        />
      )}
    </div>
  );
}

// Manual Pallet Creation Modal Component
interface ManualPalletModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreatePallet: (moId: number, capacity: number, quantity: number) => void;
  preselectedOrderId?: number | null;
}

function ManualPalletModal({ isOpen, onClose, onCreatePallet, preselectedOrderId }: ManualPalletModalProps) {
  const [moId, setMoId] = useState<string>('');
  const [showOrderSelectModal, setShowOrderSelectModal] = useState(false);
  const [orderSearchTerm, setOrderSearchTerm] = useState('');
  const [currentOrderPage, setCurrentOrderPage] = useState(1);
  const orderPageSize = 10;
  const [capacity, setCapacity] = useState<string>('25');
  const [quantity, setQuantity] = useState<string>('25');
  const [isPartialPallet, setIsPartialPallet] = useState<boolean>(false);
  const [manufacturingOrders, setManufacturingOrders] = useState<any[]>([]);
  const [isLoadingOrders, setIsLoadingOrders] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Update quantity when capacity changes
  const handleCapacityChange = (newCapacity: string) => {
    setCapacity(newCapacity);
    const capacityNum = parseInt(newCapacity);
    const quantityNum = parseInt(quantity);
    // If current quantity exceeds new capacity, set it to new capacity
    if (quantityNum > capacityNum) {
      setQuantity(newCapacity);
    }
    // If partial pallet is enabled, update quantity to match capacity if it was equal to old capacity
    if (isPartialPallet && quantityNum === parseInt(capacity)) {
      setQuantity(newCapacity);
    }
  };

  // Reset form when modal closes
  useEffect(() => {
    if (!isOpen) {
      setMoId('');
      setShowOrderSelectModal(false);
      setOrderSearchTerm('');
      setCurrentOrderPage(1);
      setCapacity('25');
      setQuantity('25');
      setIsPartialPallet(false);
    }
  }, [isOpen]);

  // Fetch active manufacturing orders when modal opens
  useEffect(() => {
    if (isOpen) {
      fetchManufacturingOrders();
    }
  }, [isOpen]);

  // Set preselected order when modal opens
  useEffect(() => {
    if (isOpen && preselectedOrderId) {
      setMoId(String(preselectedOrderId));
    }
  }, [isOpen, preselectedOrderId]);

  const fetchManufacturingOrders = async () => {
    try {
      setIsLoadingOrders(true);
      const pageSize = 100;
      const maxPages = 20; // Safety guard: up to 2,000 records
      const allOrders: any[] = [];

      for (let page = 0; page < maxPages; page += 1) {
        const offset = page * pageSize;
        const response = await apiClient.getManufacturingOrders({
          limit: String(pageSize),
          offset: String(offset)
        });

        const batch = Array.isArray(response?.data) ? response.data : [];
        allOrders.push(...batch);

        if (batch.length < pageSize) {
          break;
        }
      }

      const visibleOrders = allOrders.filter((order: any) => order.status !== 'SHIPPED');
      setManufacturingOrders(visibleOrders);
    } catch (error) {
      console.error('Failed to load manufacturing orders:', error);
    } finally {
      setIsLoadingOrders(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (isSubmitting) return; // Prevent double submission
    
    const moIdNum = parseInt(moId);
    const capacityNum = parseInt(capacity);
    // Use quantity only if partial pallet is checked, otherwise use capacity
    const quantityNum = isPartialPallet ? parseInt(quantity) : capacityNum;
    
    if (!isNaN(moIdNum) && !isNaN(capacityNum)) {
      if (isPartialPallet && (isNaN(quantityNum) || quantityNum < 1 || quantityNum > capacityNum)) {
        alert(`Quantity must be between 1 and ${capacityNum}`);
        return;
      }
      setIsSubmitting(true);
      try {
        await onCreatePallet(moIdNum, capacityNum, quantityNum);
      } finally {
        setIsSubmitting(false);
      }
    } else {
      alert('Please select a manufacturing order and ensure all fields are valid.');
    }
  };

  const selectedOrder = manufacturingOrders.find(mo => mo.id === parseInt(moId));
  const selectedOrderLabel = selectedOrder?.order_number || null;

  const filteredOrders = useMemo(() => {
    const term = orderSearchTerm.trim().toLowerCase();
    if (!term) return manufacturingOrders;
    return manufacturingOrders.filter((mo) =>
      String(mo.order_number || '').toLowerCase().includes(term) ||
      String(mo.panel_type || '').toLowerCase().includes(term)
    );
  }, [manufacturingOrders, orderSearchTerm]);

  const totalOrderPages = useMemo(() => {
    return filteredOrders.length === 0 ? 1 : Math.ceil(filteredOrders.length / orderPageSize);
  }, [filteredOrders.length, orderPageSize]);

  const paginatedOrders = useMemo(() => {
    const start = (currentOrderPage - 1) * orderPageSize;
    return filteredOrders.slice(start, start + orderPageSize);
  }, [filteredOrders, currentOrderPage, orderPageSize]);

  useEffect(() => {
    if (showOrderSelectModal) {
      setCurrentOrderPage(1);
    }
  }, [showOrderSelectModal]);

  useEffect(() => {
    setCurrentOrderPage(1);
  }, [orderSearchTerm]);

  return (
    <>
      <Modal
        isOpen={isOpen}
        onClose={onClose}
        title="Create Manual Pallet"
        size="md"
      >
        <form onSubmit={handleSubmit} className="space-y-6">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">
            Manufacturing Order <span className="text-red-600">*</span>
          </label>
          {isLoadingOrders ? (
            <div className="flex items-center justify-center py-4">
              <LoadingSpinner size="sm" />
              <span className="ml-2 text-sm text-gray-600">Loading active orders...</span>
            </div>
          ) : manufacturingOrders.length === 0 ? (
            <div className="p-4 bg-yellow-50 border border-yellow-200 rounded-lg">
              <p className="text-sm text-yellow-800">No manufacturing orders found</p>
            </div>
          ) : (
            <>
              {selectedOrderLabel ? (
                <div className="flex items-center space-x-2">
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => setShowOrderSelectModal(true)}
                    className="flex-1 justify-between"
                    title={`Current order: ${selectedOrderLabel}. Click to change.`}
                  >
                    <span className="truncate">{selectedOrderLabel}</span>
                    <span className="ml-2 text-xs text-gray-500">Change</span>
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => setMoId('')}
                    title="Clear selected manufacturing order"
                  >
                    <XMarkIcon className="h-4 w-4" />
                  </Button>
                </div>
              ) : (
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setShowOrderSelectModal(true)}
                  className="w-full justify-center"
                  title="Select manufacturing order"
                >
                  <MagnifyingGlassIcon className="h-4 w-4 mr-2" />
                  Select Order
                </Button>
              )}
              
              {selectedOrder && (
                <div className="mt-3 p-4 bg-blue-50 border border-blue-200 rounded-lg">
                  <h4 className="font-semibold text-blue-900 mb-2">Order Details</h4>
                  <div className="grid grid-cols-2 gap-3 text-sm">
                    <div>
                      <span className="text-blue-700">Order:</span>{' '}
                      <span className="font-medium text-blue-900">{selectedOrder.order_number}</span>
                    </div>
                    <div>
                      <span className="text-blue-700">Panel Type:</span>{' '}
                      <span className="font-medium text-blue-900">{selectedOrder.panel_type}</span>
                    </div>
                    <div>
                      <span className="text-blue-700">Completed:</span>{' '}
                      <span className="font-medium text-blue-900">{selectedOrder.quantity_completed || 0}</span>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
        
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">
            Pallet Capacity <span className="text-red-600">*</span>
          </label>
          <select
            value={capacity}
            onChange={(e) => handleCapacityChange(e.target.value)}
            className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
          >
            <option value="25">25 panels</option>
            <option value="26">26 panels</option>
          </select>
          <p className="mt-1 text-xs text-gray-600">
            Maximum panels this pallet can hold
          </p>
        </div>
        
        <div className="flex items-center space-x-2 pb-2">
          <input
            id="partial-pallet-checkbox"
            type="checkbox"
            checked={isPartialPallet}
            onChange={(e) => {
              setIsPartialPallet(e.target.checked);
              // When enabling, set quantity to a reasonable default if empty
              if (e.target.checked && (!quantity || quantity === capacity)) {
                setQuantity(Math.max(1, Math.floor(parseInt(capacity) / 2)).toString());
              }
            }}
            className="w-4 h-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500 focus:ring-2"
          />
          <label htmlFor="partial-pallet-checkbox" className="text-sm font-medium text-gray-700 cursor-pointer">
            Create partial pallet
          </label>
        </div>
        
        <div>
          <label htmlFor="pallet-quantity-input" className={`block text-sm font-medium mb-2 ${isPartialPallet ? 'text-gray-700' : 'text-gray-400'}`}>
            Quantity (panels) {isPartialPallet && <span className="text-red-600">*</span>}
          </label>
          <input
            id="pallet-quantity-input"
            type="number"
            min="1"
            max={parseInt(capacity) || 25}
            step="1"
            value={quantity}
            disabled={!isPartialPallet}
            onChange={(e) => {
              const val = e.target.value;
              const num = parseInt(val);
              const cap = parseInt(capacity);
              // Allow empty string for clearing, or valid numbers between 1 and capacity
              if (val === '' || (!isNaN(num) && num >= 1 && num <= cap)) {
                setQuantity(val);
              }
            }}
            onBlur={(e) => {
              if (!isPartialPallet) return;
              // Ensure value is valid on blur
              const num = parseInt(e.target.value);
              const cap = parseInt(capacity);
              if (isNaN(num) || num < 1) {
                setQuantity('1');
              } else if (num > cap) {
                setQuantity(capacity);
              }
            }}
            className={`w-full px-4 py-3 border rounded-lg focus:outline-none focus:ring-2 ${
              isPartialPallet
                ? 'border-gray-300 focus:ring-blue-500 focus:border-blue-500 bg-white text-gray-900'
                : 'border-gray-200 bg-gray-100 text-gray-400 cursor-not-allowed'
            }`}
            placeholder={isPartialPallet ? `Enter quantity (1-${capacity})` : 'Enable partial pallet to set quantity'}
            required={isPartialPallet}
          />
          <p className={`mt-1 text-xs ${isPartialPallet ? 'text-gray-600' : 'text-gray-400'}`}>
            {isPartialPallet
              ? `Number of panels to place on this pallet (for partial pallets). Must be between 1 and ${capacity} panels.`
              : 'Check the box above to create a partial pallet with a custom quantity.'}
          </p>
        </div>
        
        <div className="flex space-x-3 pt-4 border-t">
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            className="flex-1"
          >
            Cancel
          </Button>
          <Button
            type="submit"
            variant="primary"
            className="flex-1"
            disabled={!moId || manufacturingOrders.length === 0 || isSubmitting}
          >
            {isSubmitting ? 'Creating...' : 'Create Pallet'}
          </Button>
        </div>
      </form>
      </Modal>
      <Modal
        isOpen={showOrderSelectModal}
        onClose={() => setShowOrderSelectModal(false)}
        title="Select Manufacturing Order"
        size="md"
      >
        <div className="space-y-4 min-h-[560px] flex flex-col">
          <input
            type="text"
            value={orderSearchTerm}
            onChange={(e) => {
              setOrderSearchTerm(e.target.value);
              setCurrentOrderPage(1);
            }}
            placeholder="Search orders..."
            className="w-full border rounded px-3 py-2 text-sm"
          />
          <div className="flex-1 min-h-0 overflow-y-auto border rounded">
            {filteredOrders.length === 0 ? (
              <div className="p-4 text-sm text-gray-500">No manufacturing orders found.</div>
            ) : (
              <>
                <ul className="divide-y">
                  {paginatedOrders.map((order) => (
                    <li key={order.id}>
                      <button
                        type="button"
                        className={`w-full text-left px-4 py-3 text-sm ${
                          Number(moId) === Number(order.id) ? 'bg-blue-50 text-blue-700 font-semibold' : 'hover:bg-gray-50'
                        }`}
                        onClick={() => {
                          setMoId(String(order.id));
                          setShowOrderSelectModal(false);
                          setOrderSearchTerm('');
                          setCurrentOrderPage(1);
                        }}
                      >
                        {order.order_number}
                      </button>
                    </li>
                  ))}
                </ul>
                {filteredOrders.length > orderPageSize && (
                  <div className="flex items-center justify-between px-2 py-3 text-sm text-gray-600">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setCurrentOrderPage((prev) => Math.max(1, prev - 1))}
                      disabled={currentOrderPage === 1}
                    >
                      Previous
                    </Button>
                    <span>
                      Page {currentOrderPage} of {totalOrderPages}
                    </span>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setCurrentOrderPage((prev) => Math.min(totalOrderPages, prev + 1))}
                      disabled={currentOrderPage === totalOrderPages}
                    >
                      Next
                    </Button>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </Modal>
    </>
  );
}
