/**
 * Pallet Management Dashboard Component
 * Advanced pallet management interface for Pallet Management/Pack Out operations
 */

import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import apiClient from '../../services/apiClient';
import { 
  CubeIcon,
  DocumentTextIcon,
  PrinterIcon,
  ArrowPathIcon,
  PlusIcon,
  EyeIcon,
  ChartBarIcon,
  MagnifyingGlassIcon,
  XMarkIcon
} from '@heroicons/react/24/outline';
import { Card } from '../ui/Card';
import { Button } from '../ui/Button';
import { Modal } from '../ui/Modal';
import { StatusIndicator } from '../ui/StatusIndicator';
import { LoadingSpinner } from '../ui/LoadingSpinner';
import PanelHistoryModal from '../barcode/PanelHistoryModal';

interface ManufacturingOrder {
  id: number;
  orderNumber: string;
  panelType: string;
  targetQuantity: number;
  completedQuantity: number;
  status: string;
  createdAt?: string;
  completedAt?: string;
}

interface PalletSummary {
  id: number;
  palletNumber: string;
  moId: number;
  orderNumber: string;
  panelCount: number;
  maxCapacity?: number | null;
  capacity?: number | null;
  status: 'OPEN' | 'COMPLETE' | 'PROCESSING';
  createdAt: string;
  completedAt?: string;
}

const getDateFromIsoString = (value?: string | null) => {
  if (!value) return null;
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp) ? timestamp : null;
};

const orderCompletedOrCreatedAt = (order: ManufacturingOrder & { createdAt?: string; completedAt?: string }) => {
  const completedTimestamp = getDateFromIsoString(order.completedAt ?? null);
  const createdTimestamp = getDateFromIsoString(order.createdAt ?? null);

  if (completedTimestamp !== null) {
    return completedTimestamp;
  }

  if (createdTimestamp !== null) {
    return createdTimestamp;
  }

  return Date.now();
};

const formatPanelCount = (panelCount: number, capacity?: number | null, fallback = 'N/A') => {
  const capacityValue = typeof capacity === 'number' && Number.isFinite(capacity) ? capacity : null;
  const panelValue = typeof panelCount === 'number' && Number.isFinite(panelCount) ? panelCount : null;

  if (panelValue === null) {
    if (capacityValue !== null) {
      return `0/${capacityValue}`;
    }
    return fallback;
  }

  if (capacityValue !== null) {
    return `${panelValue}/${capacityValue}`;
  }

  return String(panelValue);
};

interface PalletPanel {
  id: number;
  barcode: string;
  grade: 'A' | 'B' | 'F' | null;
  position?: number;
  addedAt?: string;
}

interface PalletManagementDashboardProps {
  className?: string;
}

export default function PalletManagementDashboard({ className = '' }: PalletManagementDashboardProps) {
  const [pallets, setPallets] = useState<PalletSummary[]>([]);
  const [manufacturingOrders, setManufacturingOrders] = useState<ManufacturingOrder[]>([]);
  const [selectedPallet, setSelectedPallet] = useState<PalletSummary | null>(null);
  const [showPalletDetails, setShowPalletDetails] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [downloadingPalletId, setDownloadingPalletId] = useState<number | null>(null);
  const [printingPalletId, setPrintingPalletId] = useState<number | null>(null);
  const [selectedPalletIds, setSelectedPalletIds] = useState<Set<number>>(new Set());
  const [isBatchPrinting, setIsBatchPrinting] = useState(false);
  const [palletPanels, setPalletPanels] = useState<PalletPanel[]>([]);
  const [isLoadingPanels, setIsLoadingPanels] = useState(false);
  const [selectedBarcode, setSelectedBarcode] = useState<string | null>(null);
  const [isHistoryModalOpen, setIsHistoryModalOpen] = useState(false);
  const [selectedOrderFilter, setSelectedOrderFilter] = useState<number | null>(null);
  const [showOrderSelectModal, setShowOrderSelectModal] = useState(false);
  const [orderSearchTerm, setOrderSearchTerm] = useState('');
  const [currentOrderPage, setCurrentOrderPage] = useState(1);
  const orderPageSize = 10;
  // Pagination for pallets
  const [currentPalletPage, setCurrentPalletPage] = useState(1);
  const [palletPageSize, setPalletPageSize] = useState(50);
  const [totalPalletsCount, setTotalPalletsCount] = useState(0);
  const { isAuthenticated, isLoading: authLoading, tokens } = useAuth() as {
    isAuthenticated: boolean;
    isLoading: boolean;
    tokens: { accessToken?: string } | null;
  };
  const authReady = isAuthenticated && !!tokens?.accessToken;

  const orderOptions = useMemo(() => {
    console.log('[PalletManagementDashboard] Building orderOptions:', {
      palletsCount: pallets.length,
      manufacturingOrdersCount: manufacturingOrders.length,
      palletsWithMoId: pallets.filter(p => p.moId != null).length,
      samplePallets: pallets.slice(0, 3).map(p => ({ 
        palletNumber: p.palletNumber, 
        moId: p.moId, 
        orderNumber: p.orderNumber,
        moIdType: typeof p.moId 
      })),
      sampleOrders: manufacturingOrders.slice(0, 3).map(o => ({
        id: o.id,
        orderNumber: o.orderNumber,
        idType: typeof o.id
      }))
    });

    // Build order options from manufacturing orders (source of truth)
    // This ensures ALL orders appear in the dropdown, even if they don't have pallets yet
    const ordersFromManufacturing = manufacturingOrders
      .filter((order) => {
        // Only filter out invalid order IDs
        const orderId = Number(order.id);
        return !isNaN(orderId);
      })
      .map((order) => {
        const orderId = Number(order.id);
        if (isNaN(orderId)) {
          console.warn('[PalletManagementDashboard] Invalid order ID:', order);
          return null;
        }
        // Handle both camelCase and snake_case field names from API
        const orderNumber = order.orderNumber || order.order_number;
        if (!orderNumber) {
          console.warn('[PalletManagementDashboard] Order missing order_number:', order);
          return null;
        }
        return {
          id: orderId,
          orderNumber: orderNumber,
          createdAt: new Date(order.createdAt || order.created_at || Date.now()).toISOString(),
        };
      })
      .filter((order): order is NonNullable<typeof order> => order !== null);

    // Get order numbers from pallets (may have better data)
    // Only use this to enhance existing manufacturing orders, not to create new ones
    const ordersFromPallets = new Map<number, { orderNumber: string; createdAt: string }>();
    pallets
      .filter((pallet) => pallet.moId != null)
      .forEach((pallet) => {
        const moId = Number(pallet.moId);
        if (!isNaN(moId) && pallet.orderNumber) {
          // Only store order numbers for manufacturing orders that actually exist
          // This prevents creating fake orders from orphaned pallets
          const moExists = ordersFromManufacturing.some(o => o.id === moId);
          if (moExists && !ordersFromPallets.has(moId)) {
            ordersFromPallets.set(moId, {
              orderNumber: pallet.orderNumber,
              createdAt: pallet.createdAt || new Date().toISOString()
            });
          }
        }
      });

    // Only show orders that actually exist in manufacturing orders
    // Use pallet data only to enhance the orderNumber display
    const allOptions = ordersFromManufacturing.map((order) => ({
      ...order,
      // Prefer orderNumber from pallets if available (might be more accurate)
      orderNumber: ordersFromPallets.get(order.id)?.orderNumber || order.orderNumber,
    }))
      .sort((a, b) => {
        const dateA = new Date(a.createdAt).getTime();
        const dateB = new Date(b.createdAt).getTime();
        return dateB - dateA; // Most recent first
      });
    
    console.log('[PalletManagementDashboard] Order options updated:', {
      count: allOptions.length,
      fromManufacturingOrders: ordersFromManufacturing.length,
      enhancedFromPallets: ordersFromPallets.size,
      options: allOptions.map(o => ({ id: o.id, orderNumber: o.orderNumber, idType: typeof o.id }))
    });
    return allOptions;
  }, [pallets, manufacturingOrders]);

  const filteredOrderOptions = useMemo(() => {
    const trimmed = orderSearchTerm.trim().toLowerCase();
    if (!trimmed) return orderOptions;
    return orderOptions.filter((order) => order.orderNumber.toLowerCase().includes(trimmed));
  }, [orderOptions, orderSearchTerm]);

  // Pagination for order selection modal
  const totalOrderPages = useMemo(() => {
    return filteredOrderOptions.length === 0 ? 1 : Math.ceil(filteredOrderOptions.length / orderPageSize);
  }, [filteredOrderOptions.length, orderPageSize]);

  const paginatedOrders = useMemo(() => {
    const start = (currentOrderPage - 1) * orderPageSize;
    return filteredOrderOptions.slice(start, start + orderPageSize);
  }, [filteredOrderOptions, currentOrderPage, orderPageSize]);

  // Reset to page 1 when modal opens
  useEffect(() => {
    if (showOrderSelectModal) {
      setCurrentOrderPage(1);
    }
  }, [showOrderSelectModal]);

  useEffect(() => {
    setCurrentOrderPage(1);
  }, [orderSearchTerm]);

  // Get selected order display name
  const selectedOrderName = useMemo(() => {
    if (!selectedOrderFilter) return null;
    const order = orderOptions.find(o => o.id === selectedOrderFilter);
    return order?.orderNumber || null;
  }, [selectedOrderFilter, orderOptions]);


  const displayedPallets = useMemo(() => {
    // Filter out pallets with 0 panels (empty pallets)
    return pallets.filter(pallet => {
      // Check both panelCount and currentPanelCount fields
      const panelCount = typeof pallet.panelCount === 'number' && Number.isFinite(pallet.panelCount) 
        ? pallet.panelCount 
        : (typeof pallet.currentPanelCount === 'number' && Number.isFinite(pallet.currentPanelCount)
          ? pallet.currentPanelCount
          : 0);
      // Only show pallets with at least 1 panel
      return panelCount > 0;
    });
  }, [pallets]);

  const statistics = useMemo(() => {
    return displayedPallets.reduce(
      (acc, pallet) => {
        acc.totalPallets += 1;
        if (pallet.status === 'COMPLETE') acc.completePallets += 1;
        if (pallet.status === 'OPEN') acc.openPallets += 1;
        // Handle undefined/null/NaN panelCount values
        const panelCount = typeof pallet.panelCount === 'number' && Number.isFinite(pallet.panelCount) 
          ? pallet.panelCount 
          : 0;
        acc.totalPanels += panelCount;
        return acc;
      },
      {
        totalPallets: 0,
        completePallets: 0,
        openPallets: 0,
        totalPanels: 0,
      }
    );
  }, [displayedPallets]);


  // Track loading state and rate limiting for pallets
  const isLoadingPalletsRef = useRef(false);
  const lastPalletsLoadTimeRef = useRef(0);
  const palletsRateLimitBackoffRef = useRef(0);

  // Load pallets list
  const loadPallets = useCallback(async (force = false) => {
    if (!authReady) {
      return;
    }

    // Prevent concurrent calls
    if (isLoadingPalletsRef.current) {
      console.log('[loadPallets] Already loading, skipping duplicate call');
      return;
    }

    // Rate limiting: don't load more than once per 5 seconds (increased from 3 to reduce 429 errors)
    // But allow force reloads (e.g., when filter changes)
    const now = Date.now();
    const timeSinceLastLoad = now - lastPalletsLoadTimeRef.current;
    const minInterval = 5000 + palletsRateLimitBackoffRef.current; // 5 seconds + backoff

    if (!force && timeSinceLastLoad < minInterval) {
      console.log(`[loadPallets] Rate limiting: ${minInterval - timeSinceLastLoad}ms remaining`);
      return;
    }

    // If forcing, reset rate limiting backoff to allow immediate reload
    if (force) {
      palletsRateLimitBackoffRef.current = 0;
      console.log('[loadPallets] Force reload - bypassing rate limit');
    }

    try {
      isLoadingPalletsRef.current = true;
      setIsLoading(true);
      
      // Build query string with filter, pagination, and limit
      const offset = (currentPalletPage - 1) * palletPageSize;
      const queryParams = new URLSearchParams();
      if (selectedOrderFilter) {
        queryParams.append('moId', selectedOrderFilter.toString());
      }
      queryParams.append('limit', palletPageSize.toString());
      queryParams.append('offset', offset.toString());
      
      const data = await apiClient.get(`/api/v1/pallets?${queryParams.toString()}`);
      if (data) {
        const rawPallets = data.data?.pallets || [];
        // Map backend field names to frontend interface
        const mappedPallets: PalletSummary[] = rawPallets.map((p: any) => {
          // Handle panel count - backend returns currentPanelCount which may be null
          const rawPanelCount = p.panelCount ?? p.currentPanelCount ?? p.current_panel_count;
          const panelCount = rawPanelCount != null ? Number(rawPanelCount) || 0 : 0;
          
          return {
            id: p.id,
            palletNumber: p.palletNumber || p.pallet_number,
            moId: p.moId || p.mo_id,
            orderNumber: p.orderNumber || p.order_number,
            panelCount: panelCount,
            currentPanelCount: panelCount, // Ensure both fields are set
            maxCapacity: p.maxCapacity ?? p.max_capacity,
            capacity: p.capacity ?? p.maxCapacity ?? p.max_capacity,
            status: p.status,
            createdAt: p.createdAt || p.created_at,
            completedAt: p.completedAt || p.completed_at
          };
        });
        setPallets(mappedPallets);
        
        // Update total count from pagination info
        const paginationTotal = data.data?.pagination?.total;
        if (paginationTotal !== undefined && paginationTotal !== null) {
          setTotalPalletsCount(paginationTotal);
        } else {
          // Fallback: if we got a full page, there might be more
          // Otherwise, assume this is all the pallets
          if (mappedPallets.length === palletPageSize) {
            // Got a full page, there might be more
            setTotalPalletsCount((currentPalletPage * palletPageSize) + 1);
          } else {
            // Got less than a full page, this is all of them
            setTotalPalletsCount((currentPalletPage - 1) * palletPageSize + mappedPallets.length);
          }
        }
        
        // Success - reset backoff
        palletsRateLimitBackoffRef.current = 0;
        lastPalletsLoadTimeRef.current = now;
      }
    } catch (error: any) {
      console.error('Failed to load pallets:', error);
      // Handle 429 rate limit errors
      if (error?.status === 429) {
        const retryAfter = error?.response?.headers?.get('Retry-After') || error?.data?.retryAfter || '60';
        const retrySeconds = parseInt(retryAfter, 10);
        palletsRateLimitBackoffRef.current = Math.min(retrySeconds * 1000, 120000); // Max 2 minutes backoff
        console.warn(`Rate limited on pallets endpoint. Backing off for ${retrySeconds}s`);
        
        // Show user-friendly message
        alert(`Rate limit exceeded. Please wait ${retrySeconds} seconds before refreshing.`);
        
        // Auto-retry after the rate limit period (with buffer)
        setTimeout(() => {
          console.log('[loadPallets] Auto-retrying after rate limit...');
          palletsRateLimitBackoffRef.current = 0;
          loadPallets();
        }, (retrySeconds + 5) * 1000); // Add 5 second buffer
      }
    } finally {
      isLoadingPalletsRef.current = false;
      setIsLoading(false);
    }
  }, [authReady, selectedOrderFilter, currentPalletPage, palletPageSize]);

  const downloadPalletSheet = useCallback(async (palletId: number, palletNumber: string) => {
    const token = tokens?.accessToken;
    if (!token) {
      alert('Authentication required to download pallet sheet. Please log in again.');
      return;
    }

    try {
      setDownloadingPalletId(palletId);
      console.log('Starting Excel download for pallet:', palletId);
      
      // Add timeout to prevent hanging (increased to 2 minutes for large pallets)
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 120000); // 120 second timeout
      
      const response = await fetch(`/api/v1/pallets/${palletId}/sheet`, {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${token}`
        },
        signal: controller.signal
      });

      clearTimeout(timeoutId);
      console.log('Fetch response received, status:', response.status);

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        console.error('Download failed:', errorData);
        throw new Error(errorData.message || `Failed to download pallet sheet: ${response.status} ${response.statusText}`);
      }

      console.log('Response OK, creating blob...');
      const blob = await response.blob();
      console.log('Blob created, size:', blob.size, 'type:', blob.type);

      if (blob.size === 0) {
        throw new Error('Downloaded file is empty');
      }

      // Extract filename from Content-Disposition header if available
      // Chrome requires proper handling of the header format
      const contentDisposition = response.headers.get('Content-Disposition');
      console.log('📋 Content-Disposition header:', contentDisposition);
      console.log('📋 Pallet number from props:', palletNumber);
      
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
            console.log('✅ Using filename from Content-Disposition (UTF-8):', filename);
          }
        } else {
          // For quoted filenames, use the captured group directly
          filename = filenameMatch[1];
          console.log('✅ Using filename from Content-Disposition (quoted):', filename);
        }
        
        // If no match found, try unquoted format
        if (!filenameMatch) {
          filenameMatch = contentDisposition.match(/filename=([^;]+)/);
          if (filenameMatch) {
            filename = filenameMatch[1].trim();
            // Remove any remaining quotes
            filename = filename.replace(/^["']|["']$/g, '');
            console.log('✅ Using filename from Content-Disposition (unquoted):', filename);
          } else {
            console.warn('⚠️ Could not extract filename from Content-Disposition, using fallback');
          }
        }
      } else {
        console.warn('⚠️ No Content-Disposition header found, using fallback filename');
      }
      
      // Ensure filename has .xlsx extension
      if (!filename.endsWith('.xlsx')) {
        filename = `${filename}.xlsx`;
      }
      
      console.log('📥 Final filename for download:', filename);

      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      
      // Clean up after a short delay
      setTimeout(() => {
        document.body.removeChild(a);
        window.URL.revokeObjectURL(url);
      }, 100);
      
      console.log('Download completed successfully');
    } catch (error: any) {
      console.error('Failed to download pallet sheet:', error);
      if (error.name === 'AbortError') {
        alert('Download timed out. The pallet sheet may be too large or the server is taking too long to generate it.');
      } else {
        alert(error.message || 'Failed to download pallet sheet');
      }
    } finally {
      setDownloadingPalletId(null);
    }
  }, [tokens]);

  const printPalletSheet = useCallback(async (palletId: number) => {
    const token = tokens?.accessToken;
    if (!token) {
      alert('Authentication required to print pallet sheet. Please log in again.');
      return;
    }

    try {
      setPrintingPalletId(palletId);
      const response = await fetch(`/api/v1/pallets/${palletId}/sheet`, {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${token}`
        }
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
        // fallback open in current tab
        window.location.href = url;
      }
    } catch (error: any) {
      console.error('Failed to print pallet sheet:', error);
      alert(error.message || 'Failed to print pallet sheet');
    } finally {
      setPrintingPalletId(null);
    }
  }, [tokens]);

  // Load panels for a specific pallet
  const loadPalletPanels = useCallback(async (palletId: number) => {
    const token = tokens?.accessToken;
    if (!token) {
      return;
    }

    try {
      setIsLoadingPanels(true);
      setPalletPanels([]);
      
      const response = await fetch(`/api/v1/pallets/${palletId}/data`, {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });

      if (!response.ok) {
        throw new Error('Failed to load pallet panel data');
      }

      const result = await response.json();
      if (result.success && result.data?.panelData) {
        // Map the panel data to our interface
        const panels: PalletPanel[] = result.data.panelData.map((panel: any, index: number) => ({
          id: panel.panel_id || panel.id,
          barcode: panel.barcode || panel.panel_barcode || 'Unknown',
          grade: panel.grade || panel.final_grade || null,
          position: panel.position || index + 1,
          addedAt: panel.added_at || panel.addedAt || panel.created_at
        }));
        setPalletPanels(panels);
      }
    } catch (error) {
      console.error('Failed to load pallet panels:', error);
      setPalletPanels([]);
    } finally {
      setIsLoadingPanels(false);
    }
  }, [tokens]);

  // Handle opening pallet details modal
  const handleViewPallet = useCallback((pallet: PalletSummary) => {
    setSelectedPallet(pallet);
    setShowPalletDetails(true);
    loadPalletPanels(pallet.id);
  }, [loadPalletPanels]);

  // Handle barcode click to show history
  const handleBarcodeClick = useCallback((barcode: string) => {
    setSelectedBarcode(barcode);
    setIsHistoryModalOpen(true);
  }, [tokens]);

  // Toggle pallet selection for batch operations
  const togglePalletSelection = useCallback((palletId: number) => {
    setSelectedPalletIds(prev => {
      const newSet = new Set(prev);
      if (newSet.has(palletId)) {
        newSet.delete(palletId);
      } else {
        newSet.add(palletId);
      }
      return newSet;
    });
  }, [tokens]);

  // Select/deselect all visible pallets
  const toggleSelectAll = useCallback(() => {
    if (selectedPalletIds.size === displayedPallets.length) {
      setSelectedPalletIds(new Set());
    } else {
      setSelectedPalletIds(new Set(displayedPallets.map(p => p.id)));
    }
  }, [displayedPallets, selectedPalletIds.size]);

  // Batch print selected pallets
  const batchPrintPalletSheets = useCallback(async () => {
    const token = tokens?.accessToken;
    if (!token) {
      alert('Authentication required to print pallet sheets. Please log in again.');
      return;
    }

    if (selectedPalletIds.size === 0) {
      alert('Please select at least one pallet to print.');
      return;
    }

    try {
      setIsBatchPrinting(true);
      const selectedPalletsArray = displayedPallets.filter(p => selectedPalletIds.has(p.id));
      
      // Open each pallet sheet in a new window for printing
      for (const pallet of selectedPalletsArray) {
        const response = await fetch(`/api/v1/pallets/${pallet.id}/sheet`, {
          method: 'GET',
          headers: {
            'Authorization': `Bearer ${token}`
          }
        });

        if (!response.ok) {
          console.error(`Failed to load sheet for pallet ${pallet.palletNumber}`);
          continue;
        }

        const blob = await response.blob();
        const url = window.URL.createObjectURL(blob);
        const printWindow = window.open(url, '_blank', 'noopener,noreferrer');
        if (printWindow) {
          printWindow.onload = () => {
            printWindow.focus();
            printWindow.print();
          };
        }
        
        // Small delay between opening windows to prevent blocking
        await new Promise(resolve => setTimeout(resolve, 500));
      }
      
      alert(`Opened ${selectedPalletsArray.length} pallet sheet(s) for printing.`);
      setSelectedPalletIds(new Set()); // Clear selection after printing
    } catch (error: any) {
      console.error('Failed to batch print pallet sheets:', error);
      alert(error.message || 'Failed to batch print pallet sheets');
    } finally {
      setIsBatchPrinting(false);
    }
  }, [selectedPalletIds, displayedPallets, tokens]);


  // Load manufacturing orders for manual pallet creation
  // Load all manufacturing orders (not just ACTIVE) to populate the dropdown
  const loadManufacturingOrders = useCallback(async (forceRefresh = false) => {
    if (!authReady) {
      setManufacturingOrders([]);
      return;
    }

    try {
      const pageSize = 100;
      const maxPages = 20; // Safety guard: up to 2,000 records
      const allOrders: any[] = [];

      const extractOrders = (result: any): any[] => {
        if (Array.isArray(result)) return result;
        if (result?.data && Array.isArray(result.data)) return result.data;
        if (result?.success && Array.isArray(result.data)) return result.data;
        return [];
      };

      for (let page = 0; page < maxPages; page += 1) {
        const offset = page * pageSize;
        const result = await apiClient.getManufacturingOrders(
          {
            limit: String(pageSize),
            offset: String(offset)
          },
          forceRefresh && page === 0
        );

        const batch = extractOrders(result);
        allOrders.push(...batch);

        if (batch.length < pageSize) {
          break;
        }
      }

      const validOrders = allOrders.filter((order: any) => order.status !== 'SHIPPED');
      console.log('[loadManufacturingOrders] Setting manufacturing orders:', {
        total: allOrders.length,
        valid: validOrders.length,
        sample: validOrders.slice(0, 3).map((o: any) => ({ id: o.id, orderNumber: o.orderNumber, status: o.status }))
      });
      setManufacturingOrders(validOrders);
    } catch (error: any) {
      console.error('Failed to load manufacturing orders:', error);
      if (error?.status === 429) {
        const retryAfter = error?.response?.headers?.get('Retry-After') || error?.data?.retryAfter || '60';
        const retrySeconds = parseInt(retryAfter, 10);
        console.warn(`Rate limited on manufacturing orders endpoint. Backing off for ${retrySeconds}s`);
        
        // Show user-friendly message (only once to avoid spam)
        if (!error._userNotified) {
          alert(`Rate limit exceeded. Please wait ${retrySeconds} seconds before refreshing.`);
          error._userNotified = true;
        }
        
        // Auto-retry after the rate limit period (with some buffer)
        setTimeout(() => {
          console.log('[loadManufacturingOrders] Auto-retrying after rate limit...');
          loadManufacturingOrders(true);
        }, (retrySeconds + 5) * 1000); // Add 5 second buffer
      }
      setManufacturingOrders([]); // Set empty array on error
    }
  }, [authReady]);

  // Load data on component mount
  useEffect(() => {
    if (!authReady || authLoading) {
      return;
    }
    loadPallets();
    loadManufacturingOrders();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authReady, authLoading, loadPallets, loadManufacturingOrders]);

  // Reload pallets when filter changes - reset to first page
  useEffect(() => {
    if (authReady && !authLoading) {
      setCurrentPalletPage(1); // Reset to first page when filter changes
      // Force reload when filter changes to bypass rate limiting
      loadPallets(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedOrderFilter]);
  
  // Reload pallets when pagination changes
  useEffect(() => {
    if (authReady && !authLoading) {
      loadPallets();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentPalletPage, palletPageSize]);

  // Note: We don't reload pallets when order changes - filtering happens client-side
  // This prevents excessive API calls and rate limiting issues

  return (
    <div className={`space-y-6 ${className}`}>
      {!authReady ? (
        <Card className="p-6">
          <div className="flex items-center justify-center">
            <LoadingSpinner size="md" />
            <span className="ml-3 text-sm text-gray-600">Waiting for authentication…</span>
          </div>
        </Card>
      ) : null}
      
      {/* Statistics Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
        <Card className="p-4">
          <div className="flex items-center">
            <CubeIcon className="h-8 w-8 text-blue-600 mr-3" />
            <div>
              <p className="text-sm text-gray-600">Total Pallets</p>
              <p className="text-2xl font-bold text-gray-900">{statistics.totalPallets}</p>
            </div>
          </div>
        </Card>
        
        <Card className="p-4">
          <div className="flex items-center">
            <StatusIndicator status="success" className="mr-3" />
            <div>
              <p className="text-sm text-gray-600">Complete</p>
              <p className="text-2xl font-bold text-gray-900">{statistics.completePallets}</p>
            </div>
          </div>
        </Card>
        
        <Card className="p-4">
          <div className="flex items-center">
            <StatusIndicator status="warning" className="mr-3" />
            <div>
              <p className="text-sm text-gray-600">Open</p>
              <p className="text-2xl font-bold text-gray-900">{statistics.openPallets}</p>
            </div>
          </div>
        </Card>
        
        <Card className="p-4">
          <div className="flex items-center">
            <ChartBarIcon className="h-8 w-8 text-green-600 mr-3" />
            <div>
              <p className="text-sm text-gray-600">Total Panels</p>
              <p className="text-2xl font-bold text-gray-900">{statistics.totalPanels}</p>
            </div>
          </div>
        </Card>
        

      </div>

      {/* Action Bar */}
      <Card className="p-4">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center space-x-2">
              <label className="text-sm font-medium text-gray-700 whitespace-nowrap">
                Filter by Order:
              </label>
              {selectedOrderName ? (
                <div className="flex items-center space-x-2">
                  <Button
                    variant="secondary"
                    onClick={() => setShowOrderSelectModal(true)}
                    title={`Current filter: ${selectedOrderName}. Click to change.`}
                  >
                    {selectedOrderName}
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setSelectedOrderFilter(null)}
                    title="Clear order filter"
                  >
                    <XMarkIcon className="h-4 w-4" />
                  </Button>
                </div>
              ) : (
                <Button
                  variant="secondary"
                  onClick={() => setShowOrderSelectModal(true)}
                  title="Select an order to filter pallets"
                >
                  <MagnifyingGlassIcon className="h-4 w-4 mr-2" />
                  Select Order
                </Button>
              )}
            </div>
            <Button
              variant="secondary"
              title="Refresh the pallet list to get the latest data"
              onClick={() => loadPallets(true)}
              disabled={isLoading}
            >
              <ArrowPathIcon className="h-4 w-4 mr-2" />
              {isLoading ? 'Loading...' : 'Refresh'}
            </Button>
          </div>
        </div>
      </Card>

      {/* Pallets Table */}
      <Card className="p-6">
        {/* Batch Actions Bar */}
        {selectedPalletIds.size > 0 && (
          <div className="mb-4 p-3 bg-blue-50 border border-blue-200 rounded-lg flex items-center justify-between">
            <span className="text-sm text-blue-800 font-medium">
              {selectedPalletIds.size} pallet(s) selected
            </span>
            <div className="flex space-x-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setSelectedPalletIds(new Set())}
              >
                Clear Selection
              </Button>
              <Button
                variant="primary"
                size="sm"
                onClick={batchPrintPalletSheets}
                disabled={isBatchPrinting}
              >
                {isBatchPrinting ? (
                  <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2" />
                ) : (
                  <PrinterIcon className="h-4 w-4 mr-2" />
                )}
                Print {selectedPalletIds.size} Sheet(s)
              </Button>
            </div>
          </div>
        )}
        <div className="overflow-x-auto">
          <table className="min-w-full">
            <thead>
              <tr className="border-b border-gray-200">
                <th className="text-left py-3 px-2 w-10">
                  <input
                    type="checkbox"
                    checked={selectedPalletIds.size === displayedPallets.length && displayedPallets.length > 0}
                    onChange={toggleSelectAll}
                    className="h-4 w-4 rounded border-gray-300 text-primary-600 focus:ring-primary-500"
                  />
                </th>
                <th className="text-left py-3 px-4 font-semibold text-gray-900">Pallet Number</th>
                <th className="text-left py-3 px-4 font-semibold text-gray-900">Order</th>
                <th className="text-left py-3 px-4 font-semibold text-gray-900">Panels</th>
                <th className="text-left py-3 px-4 font-semibold text-gray-900">Status</th>
                <th className="text-left py-3 px-4 font-semibold text-gray-900">Actions</th>
              </tr>
            </thead>
            <tbody>
              {displayedPallets.map((pallet) => (
                <tr key={pallet.id} className={`border-b border-gray-100 hover:bg-gray-50 ${selectedPalletIds.has(pallet.id) ? 'bg-blue-50' : ''}`}>
                  <td className="py-3 px-2">
                    <input
                      type="checkbox"
                      checked={selectedPalletIds.has(pallet.id)}
                      onChange={() => togglePalletSelection(pallet.id)}
                      className="h-4 w-4 rounded border-gray-300 text-primary-600 focus:ring-primary-500"
                    />
                  </td>
                  <td className="py-3 px-4">
                    <div className="font-mono text-sm font-semibold">{pallet.palletNumber}</div>
                  </td>
                  <td className="py-3 px-4">
                    <div className="text-sm">{pallet.orderNumber}</div>
                  </td>
                  <td className="py-3 px-4">
                    <div className="text-sm">
                      {formatPanelCount(pallet.panelCount, pallet.maxCapacity ?? pallet.capacity)}
                    </div>
                  </td>
                  <td className="py-3 px-4">
                    <div className="flex items-center space-x-2">
                      <StatusIndicator 
                        status={pallet.status}
                        size="md"
                      />
                      <span className="text-sm font-medium text-gray-900">
                        {pallet.status}
                      </span>
                    </div>
                  </td>
                  <td className="py-3 px-4">
                    <div className="flex space-x-2">
                      <Button
                        variant="secondary"
                        size="sm"
                        title="View pallet details and panels"
                        onClick={() => handleViewPallet(pallet)}
                      >
                        <EyeIcon className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        title="Download pallet sheet Excel"
                        onClick={() => downloadPalletSheet(pallet.id, pallet.palletNumber)}
                        disabled={downloadingPalletId === pallet.id}
                      >
                        {downloadingPalletId === pallet.id ? (
                          <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-current" />
                        ) : (
                          <DocumentTextIcon className="h-4 w-4" />
                        )}
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        title="Open pallet sheet in a printable window"
                        onClick={() => printPalletSheet(pallet.id)}
                        disabled={printingPalletId === pallet.id}
                      >
                        {printingPalletId === pallet.id ? (
                          <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-current" />
                        ) : (
                          <PrinterIcon className="h-4 w-4" />
                        )}
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          
          {displayedPallets.length === 0 && !isLoading && (
            <div className="text-center py-8">
              <CubeIcon className="h-12 w-12 text-gray-400 mx-auto mb-4" />
              <p className="text-gray-600">No pallets found</p>
            </div>
          )}
          
          {isLoading && (
            <div className="text-center py-8">
              <LoadingSpinner />
              <p className="text-gray-600 mt-2">Loading pallets...</p>
            </div>
          )}
        </div>
        
        {/* Pagination Controls */}
        {!isLoading && totalPalletsCount > 0 && (
          <div className="mt-6 flex items-center justify-between border-t border-gray-200 pt-4">
            <div className="flex items-center gap-4">
              <div className="flex items-center gap-2">
                <label className="text-sm text-gray-700">Items per page:</label>
                <select
                  value={palletPageSize}
                  onChange={(e) => {
                    setPalletPageSize(Number(e.target.value));
                    setCurrentPalletPage(1); // Reset to first page when changing page size
                  }}
                  className="border border-gray-300 rounded-md px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value={25}>25</option>
                  <option value={50}>50</option>
                  <option value={100}>100</option>
                </select>
              </div>
              <div className="text-sm text-gray-600">
                Showing {((currentPalletPage - 1) * palletPageSize) + 1} to {Math.min(currentPalletPage * palletPageSize, totalPalletsCount)} of {totalPalletsCount} pallets
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setCurrentPalletPage(prev => Math.max(1, prev - 1))}
                disabled={currentPalletPage === 1}
              >
                Previous
              </Button>
              <div className="flex items-center gap-1">
                {Array.from({ length: Math.min(5, Math.ceil(totalPalletsCount / palletPageSize)) }, (_, i) => {
                  const totalPages = Math.ceil(totalPalletsCount / palletPageSize);
                  let pageNum;
                  if (totalPages <= 5) {
                    pageNum = i + 1;
                  } else if (currentPalletPage <= 3) {
                    pageNum = i + 1;
                  } else if (currentPalletPage >= totalPages - 2) {
                    pageNum = totalPages - 4 + i;
                  } else {
                    pageNum = currentPalletPage - 2 + i;
                  }
                  return (
                    <Button
                      key={pageNum}
                      variant={currentPalletPage === pageNum ? "primary" : "outline"}
                      size="sm"
                      onClick={() => setCurrentPalletPage(pageNum)}
                      className="min-w-[2.5rem]"
                    >
                      {pageNum}
                    </Button>
                  );
                })}
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setCurrentPalletPage(prev => Math.min(Math.ceil(totalPalletsCount / palletPageSize), prev + 1))}
                disabled={currentPalletPage >= Math.ceil(totalPalletsCount / palletPageSize)}
              >
                Next
              </Button>
            </div>
          </div>
        )}
      </Card>

      {/* Pallet Details Modal */}
      <Modal
        isOpen={showPalletDetails}
        onClose={() => {
          setShowPalletDetails(false);
          setPalletPanels([]);
        }}
        title={selectedPallet ? `Pallet ${selectedPallet.palletNumber}` : 'Pallet Details'}
        size="lg"
      >
        {selectedPallet ? (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <p className="text-sm text-gray-600">Pallet Number</p>
                <p className="font-semibold">{selectedPallet.palletNumber}</p>
              </div>
              <div>
                <p className="text-sm text-gray-600">Manufacturing Order</p>
                <p className="font-semibold">{selectedPallet.orderNumber}</p>
              </div>
              <div>
                <p className="text-sm text-gray-600">Panel Count</p>
                <p className="font-semibold">
                  {formatPanelCount(
                    selectedPallet.panelCount,
                    selectedPallet.maxCapacity ?? selectedPallet.capacity
                  )}
                </p>
              </div>
              <div>
                <p className="text-sm text-gray-600">Status</p>
                <div className="flex items-center space-x-2">
                  <StatusIndicator 
                    status={selectedPallet.status}
                    size="md"
                  />
                  <span className="font-semibold text-gray-900">
                    {selectedPallet.status}
                  </span>
                </div>
              </div>
              <div>
                <p className="text-sm text-gray-600">Created</p>
                <p className="font-semibold">{new Date(selectedPallet.createdAt).toLocaleDateString()}</p>
              </div>
            </div>
            
            {/* Panels List */}
            <div className="pt-4 border-t">
              <h4 className="text-sm font-semibold text-gray-700 mb-3">
                Panels on Pallet ({palletPanels.length})
              </h4>
              {isLoadingPanels ? (
                <div className="flex items-center justify-center py-4">
                  <LoadingSpinner />
                  <span className="ml-2 text-sm text-gray-500">Loading panels...</span>
                </div>
              ) : palletPanels.length > 0 ? (
                <div className="max-h-48 overflow-y-auto border rounded-lg">
                  <table className="min-w-full text-sm">
                    <thead className="bg-gray-50 sticky top-0">
                      <tr>
                        <th className="text-left p-2 font-medium text-gray-600">#</th>
                        <th className="text-left p-2 font-medium text-gray-600">Barcode</th>
                        <th className="text-left p-2 font-medium text-gray-600">Grade</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {palletPanels.map((panel, index) => (
                        <tr key={panel.id || index} className="hover:bg-gray-50">
                          <td className="p-2 text-gray-500">{panel.position || index + 1}</td>
                          <td className="p-2">
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                handleBarcodeClick(panel.barcode);
                              }}
                              className="text-xs font-mono font-medium text-primary-600 hover:text-primary-800 hover:underline cursor-pointer"
                              title="Click to view full barcode history"
                            >
                              {panel.barcode}
                            </button>
                          </td>
                          <td className="p-2">
                            {panel.grade ? (
                              <span className={`px-2 py-0.5 rounded text-xs font-medium ${
                                panel.grade === 'A' ? 'bg-green-100 text-green-800' :
                                panel.grade === 'B' ? 'bg-yellow-100 text-yellow-800' :
                                'bg-red-100 text-red-800'
                              }`}>
                                {panel.grade}
                              </span>
                            ) : (
                              <span className="text-gray-400">-</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="text-center py-4 text-sm text-gray-500 bg-gray-50 rounded-lg">
                  No panels on this pallet yet
                </div>
              )}
            </div>
            
            <div className="pt-4 border-t">
              <Button
                variant="primary"
                className="w-full py-3 text-base"
                onClick={() => {
                  setShowPalletDetails(false);
                  setPalletPanels([]);
                }}
              >
                Close
              </Button>
            </div>
          </div>
        ) : (
          <LoadingSpinner />
        )}
      </Modal>

      {/* Create Manual Pallet Modal */}
      <ManualPalletCreationModal
        isOpen={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        manufacturingOrders={manufacturingOrders}
        onPalletCreated={loadPallets}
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

      {/* Order Selection Modal */}
      <Modal
        isOpen={showOrderSelectModal}
        onClose={() => setShowOrderSelectModal(false)}
        title="Select Manufacturing Order"
        size="lg"
      >
        <div className="space-y-4">
          <div className="relative">
            <MagnifyingGlassIcon className="h-4 w-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={orderSearchTerm}
              onChange={(e) => setOrderSearchTerm(e.target.value)}
              placeholder="Search by order number"
              className="w-full pl-9 pr-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          {orderOptions.length === 0 ? (
            <div className="text-center py-8 space-y-4">
              <p className="text-gray-600">No manufacturing orders available</p>
              <Button
                variant="secondary"
                onClick={() => {
                  loadManufacturingOrders(true);
                }}
              >
                <ArrowPathIcon className="h-4 w-4 mr-2" />
                Reload Orders
              </Button>
              <p className="text-xs text-gray-500 mt-2">
                {manufacturingOrders.length === 0 && pallets.length === 0 
                  ? 'No orders or pallets found. Make sure you have manufacturing orders in the system.'
                  : `Found ${manufacturingOrders.length} manufacturing orders and ${pallets.length} pallets.`}
              </p>
              <p className="text-xs text-orange-600 mt-2">
                If you see rate limit errors, wait a moment and try the Reload button again.
              </p>
            </div>
          ) : filteredOrderOptions.length === 0 ? (
            <div className="text-center py-8">
              <p className="text-gray-600">No matching manufacturing orders</p>
            </div>
          ) : (
            <>
              <div className="max-h-96 overflow-y-auto border rounded-lg">
                <table className="min-w-full">
                  <thead className="bg-gray-50 sticky top-0">
                    <tr>
                      <th className="text-left py-3 px-4 font-semibold text-gray-900">Order Number</th>
                      <th className="text-left py-3 px-4 font-semibold text-gray-900">Created</th>
                      <th className="text-left py-3 px-4 font-semibold text-gray-900">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {paginatedOrders.map((order) => (
                      <tr 
                        key={order.id} 
                        className={`hover:bg-gray-50 cursor-pointer ${
                          selectedOrderFilter === order.id ? 'bg-blue-50' : ''
                        }`}
                        onClick={() => {
                          setSelectedOrderFilter(order.id);
                          setShowOrderSelectModal(false);
                        }}
                      >
                        <td className="py-3 px-4">
                          <div className="font-medium text-gray-900">{order.orderNumber}</div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="text-sm text-gray-600">
                            {new Date(order.createdAt).toLocaleDateString()}
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <Button
                            variant="primary"
                            size="sm"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedOrderFilter(order.id);
                              setShowOrderSelectModal(false);
                            }}
                          >
                            Select
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              
              {filteredOrderOptions.length > orderPageSize && (
                <div className="flex items-center justify-between px-2 py-3 border-t">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setCurrentOrderPage((prev) => Math.max(1, prev - 1))}
                    disabled={currentOrderPage === 1}
                  >
                    Previous
                  </Button>
                  <span className="text-sm text-gray-600">
                    Page {currentOrderPage} of {totalOrderPages}
                  </span>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setCurrentOrderPage((prev) => Math.min(totalOrderPages, prev + 1))}
                    disabled={currentOrderPage === totalOrderPages}
                  >
                    Next
                  </Button>
                </div>
              )}
              
              <div className="flex justify-end pt-2">
                <Button
                  variant="secondary"
                  onClick={() => {
                    setSelectedOrderFilter(null);
                    setShowOrderSelectModal(false);
                  }}
                >
                  Clear Filter
                </Button>
              </div>
            </>
          )}
        </div>
      </Modal>
    </div>
  );
}

// Manual Pallet Creation Modal Component
interface ManualPalletCreationModalProps {
  isOpen: boolean;
  onClose: () => void;
  manufacturingOrders: ManufacturingOrder[];
  onPalletCreated: () => void;
}

function ManualPalletCreationModal({ 
  isOpen, 
  onClose, 
  manufacturingOrders, 
  onPalletCreated
}: ManualPalletCreationModalProps) {
  const [selectedMO, setSelectedMO] = useState<string>('');
  const [showOrderSelectModal, setShowOrderSelectModal] = useState(false);
  const [orderSearchTerm, setOrderSearchTerm] = useState('');
  const [currentOrderPage, setCurrentOrderPage] = useState(1);
  const orderPageSize = 10;
  const [capacity, setCapacity] = useState<string>('25');
  const [quantity, setQuantity] = useState<string>('25');
  const [isPartialPallet, setIsPartialPallet] = useState<boolean>(false);
  const [isCreating, setIsCreating] = useState(false);

  const orderOptions = useMemo(() => {
    return manufacturingOrders
      .filter((order) => {
        const orderId = Number(order.id);
        return !isNaN(orderId);
      })
      .map((order) => ({
        id: Number(order.id),
        orderNumber: order.orderNumber,
        panelType: order.panelType,
        progress: `${order.completedQuantity}/${order.targetQuantity}`,
        sortTimestamp: orderCompletedOrCreatedAt(order),
        createdAt: order.createdAt || order.completedAt || new Date().toISOString(),
      }))
      .sort((a, b) => b.sortTimestamp - a.sortTimestamp);
  }, [manufacturingOrders]);

  const filteredOrderOptions = useMemo(() => {
    const trimmed = orderSearchTerm.trim().toLowerCase();
    if (!trimmed) return orderOptions;
    return orderOptions.filter((order) =>
      order.orderNumber.toLowerCase().includes(trimmed) ||
      (order.panelType || '').toLowerCase().includes(trimmed)
    );
  }, [orderOptions, orderSearchTerm]);

  const totalOrderPages = useMemo(() => {
    return filteredOrderOptions.length === 0 ? 1 : Math.ceil(filteredOrderOptions.length / orderPageSize);
  }, [filteredOrderOptions.length, orderPageSize]);

  const paginatedOrders = useMemo(() => {
    const start = (currentOrderPage - 1) * orderPageSize;
    return filteredOrderOptions.slice(start, start + orderPageSize);
  }, [filteredOrderOptions, currentOrderPage, orderPageSize]);

  const selectedOrderName = useMemo(() => {
    if (!selectedMO) return null;
    const selectedId = Number(selectedMO);
    if (isNaN(selectedId)) return null;
    const order = orderOptions.find((o) => o.id === selectedId);
    return order?.orderNumber || null;
  }, [selectedMO, orderOptions]);

  // Update quantity when capacity changes, but don't exceed capacity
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
      setSelectedMO('');
      setShowOrderSelectModal(false);
      setOrderSearchTerm('');
      setCurrentOrderPage(1);
      setCapacity('25');
      setQuantity('25');
      setIsPartialPallet(false);
    }
  }, [isOpen]);

  useEffect(() => {
    if (showOrderSelectModal) {
      setCurrentOrderPage(1);
    }
  }, [showOrderSelectModal]);

  useEffect(() => {
    setCurrentOrderPage(1);
  }, [orderSearchTerm]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const moId = parseInt(selectedMO);
    const capacityNum = parseInt(capacity);
    // Use quantity only if partial pallet is checked, otherwise use capacity
    const quantityNum = isPartialPallet ? parseInt(quantity) : capacityNum;
    
    if (isNaN(moId)) {
      alert('Please select a manufacturing order.');
      return;
    }
    if (isNaN(capacityNum)) return;
    if (isPartialPallet && (isNaN(quantityNum) || quantityNum < 1 || quantityNum > capacityNum)) {
      alert(`Quantity must be between 1 and ${capacityNum}`);
      return;
    }

    try {
      setIsCreating(true);
      const response = await fetch('/api/v1/pallets', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('token')}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          moId,
          manual: true,
          capacity: capacityNum,
          quantity: quantityNum
        })
      });
      
      const data = await response.json();
      
      if (response.ok) {
        onPalletCreated();
        onClose();
      } else {
        // Handle error response
        const errorMessage = data.message || data.error || 'Failed to create manual pallet';
        console.error('Failed to create manual pallet:', errorMessage, data);
        alert(`Failed to create pallet: ${errorMessage}`);
      }
    } catch (error: any) {
      console.error('Failed to create manual pallet:', error);
      const errorMessage = error.message || 'Failed to create manual pallet';
      alert(`Failed to create pallet: ${errorMessage}`);
    } finally {
      setIsCreating(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Create Manual Pallet"
      size="md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Manufacturing Order
          </label>
          {selectedOrderName ? (
            <div className="flex items-center space-x-2">
              <Button
                type="button"
                variant="secondary"
                onClick={() => setShowOrderSelectModal(true)}
                title={`Current order: ${selectedOrderName}. Click to change.`}
                className="flex-1 justify-between"
              >
                <span className="truncate">{selectedOrderName}</span>
                <span className="ml-2 text-xs text-gray-500">Change</span>
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setSelectedMO('')}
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
              title="Select manufacturing order"
              className="w-full justify-center"
            >
              <MagnifyingGlassIcon className="h-4 w-4 mr-2" />
              Select Order
            </Button>
          )}
        </div>
        
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Capacity (panels)
          </label>
          <select
            value={capacity}
            onChange={(e) => handleCapacityChange(e.target.value)}
            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="25">25 panels</option>
            <option value="26">26 panels</option>
          </select>
          <p className="mt-1 text-xs text-gray-500">Maximum panels this pallet can hold</p>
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
          <label htmlFor="pallet-quantity" className={`block text-sm font-medium mb-1 ${isPartialPallet ? 'text-gray-700' : 'text-gray-400'}`}>
            Quantity (panels) {isPartialPallet && <span className="text-red-500">*</span>}
          </label>
          <input
            id="pallet-quantity"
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
            className={`w-full px-3 py-2 border rounded-md focus:outline-none focus:ring-2 ${
              isPartialPallet
                ? 'border-gray-300 focus:ring-blue-500 focus:border-blue-500 bg-white text-gray-900'
                : 'border-gray-200 bg-gray-100 text-gray-400 cursor-not-allowed'
            }`}
            placeholder={isPartialPallet ? `Enter quantity (1-${capacity})` : 'Enable partial pallet to set quantity'}
            required={isPartialPallet}
          />
          <p className={`mt-1 text-xs ${isPartialPallet ? 'text-gray-500' : 'text-gray-400'}`}>
            {isPartialPallet
              ? `Number of panels to place on this pallet (for partial pallets). Must be between 1 and ${capacity} panels.`
              : 'Check the box above to create a partial pallet with a custom quantity.'}
          </p>
        </div>
        
        <div className="flex space-x-3 pt-4">
          <Button
            type="button"
            variant="secondary"
            onClick={onClose}
            className="flex-1"
            disabled={isCreating}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            variant="primary"
            className="flex-1"
            disabled={isCreating}
          >
            {isCreating ? 'Creating...' : 'Create Pallet'}
          </Button>
        </div>
      </form>

      <Modal
        isOpen={showOrderSelectModal}
        onClose={() => setShowOrderSelectModal(false)}
        title="Select Manufacturing Order"
        size="lg"
      >
        <div className="space-y-4">
          <div className="relative">
            <MagnifyingGlassIcon className="h-4 w-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={orderSearchTerm}
              onChange={(e) => setOrderSearchTerm(e.target.value)}
              placeholder="Search by order number or panel type"
              className="w-full pl-9 pr-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          {orderOptions.length === 0 ? (
            <div className="text-center py-8">
              <p className="text-gray-600">No manufacturing orders available</p>
            </div>
          ) : filteredOrderOptions.length === 0 ? (
            <div className="text-center py-8">
              <p className="text-gray-600">No matching manufacturing orders</p>
            </div>
          ) : (
            <>
              <div className="max-h-96 overflow-y-auto border rounded-lg">
                <table className="min-w-full">
                  <thead className="bg-gray-50 sticky top-0">
                    <tr>
                      <th className="text-left py-3 px-4 font-semibold text-gray-900">Order Number</th>
                      <th className="text-left py-3 px-4 font-semibold text-gray-900">Panel Type</th>
                      <th className="text-left py-3 px-4 font-semibold text-gray-900">Progress</th>
                      <th className="text-left py-3 px-4 font-semibold text-gray-900">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {paginatedOrders.map((order) => (
                      <tr
                        key={order.id}
                        className={`hover:bg-gray-50 cursor-pointer ${
                          Number(selectedMO) === order.id ? 'bg-blue-50' : ''
                        }`}
                        onClick={() => {
                          setSelectedMO(String(order.id));
                          setShowOrderSelectModal(false);
                        }}
                      >
                        <td className="py-3 px-4">
                          <div className="font-medium text-gray-900">{order.orderNumber}</div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="text-sm text-gray-700">{order.panelType || 'N/A'}</div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="text-sm text-gray-600">{order.progress}</div>
                        </td>
                        <td className="py-3 px-4">
                          <Button
                            type="button"
                            variant="primary"
                            size="sm"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedMO(String(order.id));
                              setShowOrderSelectModal(false);
                            }}
                          >
                            Select
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {filteredOrderOptions.length > orderPageSize && (
                <div className="flex items-center justify-between px-2 py-3 border-t">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => setCurrentOrderPage((prev) => Math.max(1, prev - 1))}
                    disabled={currentOrderPage === 1}
                  >
                    Previous
                  </Button>
                  <span className="text-sm text-gray-600">
                    Page {currentOrderPage} of {totalOrderPages}
                  </span>
                  <Button
                    type="button"
                    variant="secondary"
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
      </Modal>
    </Modal>
  );
}
