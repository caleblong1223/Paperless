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

/**
 * Pallet Management Dashboard Component
 * Advanced pallet management interface for Station 2 operations
 */

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import apiClient from '../../services/apiClient';
import { 
  CubeIcon,
  DocumentTextIcon,
  PrinterIcon,
  ArrowPathIcon,
  PlusIcon,
  EyeIcon,
  ChartBarIcon
} from '@heroicons/react/24/outline';
import { Card } from '../ui/Card';
import { Button } from '../ui/Button';
import { Modal } from '../ui/Modal';
import { StatusIndicator } from '../ui/StatusIndicator';
import { LoadingSpinner } from '../ui/LoadingSpinner';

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
  const [selectedOrderId, setSelectedOrderId] = useState<string>('all');
  const [downloadingPalletId, setDownloadingPalletId] = useState<number | null>(null);
  const [printingPalletId, setPrintingPalletId] = useState<number | null>(null);
  const { isAuthenticated, isLoading: authLoading, tokens } = useAuth() as {
    isAuthenticated: boolean;
    isLoading: boolean;
    tokens: { accessToken?: string } | null;
  };
  const authReady = isAuthenticated && !!tokens?.accessToken;

  const orderOptions = useMemo(() => {
    const orderedPalletEntries = pallets
      .filter((pallet) => pallet.moId != null)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .map((pallet) => ({
        id: pallet.moId,
        orderNumber: pallet.orderNumber,
        createdAt: pallet.createdAt,
      }));

    const existingIds = new Set(orderedPalletEntries.map((entry) => entry.id));

    const additionalOrders = manufacturingOrders
      .filter((order) => !existingIds.has(order.id))
      .sort((a, b) => {
        const dateA = orderCompletedOrCreatedAt(a);
        const dateB = orderCompletedOrCreatedAt(b);
        return dateB - dateA;
      })
      .map((order) => ({
        id: order.id,
        orderNumber: order.orderNumber,
        createdAt: new Date(order.createdAt ?? Date.now()).toISOString(),
      }));

    return [...orderedPalletEntries, ...additionalOrders];
  }, [pallets, manufacturingOrders]);

  const displayedPallets = useMemo(() => {
    if (selectedOrderId === 'all') {
      return pallets;
    }
    const selectedIdNumber = parseInt(selectedOrderId, 10);
    if (Number.isNaN(selectedIdNumber)) {
      return pallets;
    }
    return pallets.filter((pallet) => pallet.moId === selectedIdNumber);
  }, [pallets, selectedOrderId]);

  const statistics = useMemo(() => {
    return displayedPallets.reduce(
      (acc, pallet) => {
        acc.totalPallets += 1;
        if (pallet.status === 'COMPLETE') acc.completePallets += 1;
        if (pallet.status === 'OPEN') acc.openPallets += 1;
        acc.totalPanels += pallet.panelCount;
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

  useEffect(() => {
    if (selectedOrderId === 'all') {
      return;
    }

    const exists = orderOptions.some(
      (option) => String(option.id) === selectedOrderId
    );

    if (!exists) {
      setSelectedOrderId('all');
    }
  }, [orderOptions, selectedOrderId]);

  // Load pallets list
  const loadPallets = useCallback(async () => {
    if (!authReady) {
      return;
    }
    try {
      setIsLoading(true);
      const data = await apiClient.get('/api/v1/pallets');
      if (data) {
        const pallets = data.data?.pallets || [];
        setPallets(pallets);
      }
    } catch (error) {
      console.error('Failed to load pallets:', error);
    } finally {
      setIsLoading(false);
    }
  }, [authReady]);

  const getAccessToken = () => {
    try {
      const tokens = localStorage.getItem('auth_tokens');
      if (tokens) {
        const parsed = JSON.parse(tokens);
        return parsed.accessToken;
      }
    } catch (error) {
      console.warn('Failed to parse auth tokens from localStorage', error);
    }
    return null;
  };

  const downloadPalletSheet = useCallback(async (palletId: number, palletNumber: string) => {
    const token = getAccessToken();
    if (!token) {
      alert('Authentication required to download pallet sheet.');
      return;
    }

    try {
      setDownloadingPalletId(palletId);
      const response = await fetch(`/api/v1/pallets/${palletId}/sheet`, {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.message || 'Failed to download pallet sheet');
      }

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `pallet-${palletNumber}-sheet.pdf`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
    } catch (error: any) {
      console.error('Failed to download pallet sheet:', error);
      alert(error.message || 'Failed to download pallet sheet');
    } finally {
      setDownloadingPalletId(null);
    }
  }, []);

  const printPalletSheet = useCallback(async (palletId: number) => {
    const token = getAccessToken();
    if (!token) {
      alert('Authentication required to print pallet sheet.');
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
  }, []);

  // Load manufacturing orders for manual pallet creation
  // Only load ACTIVE manufacturing orders for pallet creation
  const loadManufacturingOrders = useCallback(async () => {
    if (!authReady) {
      setManufacturingOrders([]);
      return;
    }
    try {
      // Use apiClient which handles authentication automatically
      const result = await apiClient.getManufacturingOrders({ status: 'ACTIVE' });
      // Handle response structure: { success: true, data: [...], meta: {...} }
      const orders = result?.data || [];
      setManufacturingOrders(Array.isArray(orders) ? orders : []);
    } catch (error) {
      console.error('Failed to load manufacturing orders:', error);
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
  }, [authReady, authLoading, loadPallets, loadManufacturingOrders]);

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
          <h2 className="text-lg font-semibold text-gray-900">Pallet Management</h2>
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:gap-4">
            <div className="flex items-center gap-2">
              <label htmlFor="pallet-mo-filter" className="text-sm font-medium text-gray-700">
                Manufacturing Order
              </label>
              <select
                id="pallet-mo-filter"
                value={selectedOrderId}
                onChange={(event) => setSelectedOrderId(event.target.value)}
                className="rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="all">All Orders</option>
                {orderOptions.map((option) => (
                  <option key={option.id} value={String(option.id)}>
                    {option.orderNumber}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex space-x-3">
              <Button
                variant="secondary"
                title="Refresh the pallet list to get the latest data"
                onClick={loadPallets}
                disabled={isLoading}
              >
                <ArrowPathIcon className="h-4 w-4 mr-2" />
                {isLoading ? 'Loading...' : 'Refresh'}
              </Button>
              <Button
                variant="secondary"
                title="Create a new pallet for an existing manufacturing order"
                onClick={() => setShowCreateModal(true)}
              >
                <PlusIcon className="h-4 w-4 mr-2" />
                Create Pallet
              </Button>
            </div>
          </div>
        </div>
      </Card>

      {/* Pallets Table */}
      <Card className="p-6">
        <div className="overflow-x-auto">
          <table className="min-w-full">
            <thead>
              <tr className="border-b border-gray-200">
                <th className="text-left py-3 px-4 font-semibold text-gray-900">Pallet Number</th>
                <th className="text-left py-3 px-4 font-semibold text-gray-900">Order</th>
                <th className="text-left py-3 px-4 font-semibold text-gray-900">Panels</th>
                <th className="text-left py-3 px-4 font-semibold text-gray-900">Status</th>
                <th className="text-left py-3 px-4 font-semibold text-gray-900">Actions</th>
              </tr>
            </thead>
            <tbody>
              {displayedPallets.map((pallet) => (
                <tr key={pallet.id} className="border-b border-gray-100 hover:bg-gray-50">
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
                        title="View pallet details and information"
                        onClick={() => {
                          setSelectedPallet(pallet);
                          setShowPalletDetails(true);
                        }}
                      >
                        <EyeIcon className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        title="Download pallet sheet PDF"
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
      </Card>

      {/* Pallet Details Modal */}
      <Modal
        isOpen={showPalletDetails}
        onClose={() => setShowPalletDetails(false)}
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
            
            <div className="grid grid-cols-2 gap-3 pt-4 border-t">
              <Button
                variant="secondary"
                title="Download pallet sheet PDF"
                onClick={() => downloadPalletSheet(selectedPallet.id, selectedPallet.palletNumber)}
                disabled={downloadingPalletId === selectedPallet.id}
              >
                {downloadingPalletId === selectedPallet.id ? (
                  <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-current mr-2" />
                ) : (
                  <DocumentTextIcon className="h-4 w-4 mr-2" />
                )}
                Download PDF
              </Button>
              <Button
                variant="primary"
                title="Open pallet sheet in a printable window"
                onClick={() => printPalletSheet(selectedPallet.id)}
                disabled={printingPalletId === selectedPallet.id}
              >
                {printingPalletId === selectedPallet.id ? (
                  <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-current mr-2" />
                ) : (
                  <PrinterIcon className="h-4 w-4 mr-2" />
                )}
                Print Sheet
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
  const [capacity, setCapacity] = useState<string>('25');
  const [quantity, setQuantity] = useState<string>('25');
  const [isPartialPallet, setIsPartialPallet] = useState<boolean>(false);
  const [isCreating, setIsCreating] = useState(false);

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
      setCapacity('25');
      setQuantity('25');
      setIsPartialPallet(false);
    }
  }, [isOpen]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const moId = parseInt(selectedMO);
    const capacityNum = parseInt(capacity);
    // Use quantity only if partial pallet is checked, otherwise use capacity
    const quantityNum = isPartialPallet ? parseInt(quantity) : capacityNum;
    
    if (isNaN(moId) || isNaN(capacityNum)) return;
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
          <select
            value={selectedMO}
            onChange={(e) => setSelectedMO(e.target.value)}
            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            required
          >
            <option value="">Select Manufacturing Order</option>
            {manufacturingOrders.map((mo) => (
              <option key={mo.id} value={mo.id}>
                {mo.orderNumber} - {mo.panelType} ({mo.completedQuantity}/{mo.targetQuantity})
              </option>
            ))}
          </select>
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
            <option value="25">25 panels (72-cell)</option>
            <option value="26">26 panels (144-cell)</option>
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
    </Modal>
  );
}

// Create Manufacturing Order Modal Component
