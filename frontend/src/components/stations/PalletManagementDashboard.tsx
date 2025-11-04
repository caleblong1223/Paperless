/**
 * Pallet Management Dashboard Component
 * Advanced pallet management interface for Station 2 operations
 */

import React, { useState, useEffect, useCallback } from 'react';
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

  averageWattage: number;
  qualityPassRate: number;
  status: 'OPEN' | 'COMPLETE' | 'PROCESSING';
  createdAt: string;
  completedAt?: string;
}

interface ManufacturingOrder {
  id: number;
  orderNumber: string;
  panelType: string;
  targetQuantity: number;
  completedQuantity: number;
  status: string;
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
  const [showCreateMOModal, setShowCreateMOModal] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isGeneratingSheet, setIsGeneratingSheet] = useState(false);
  const [statistics, setStatistics] = useState({
    totalPallets: 0,
    completePallets: 0,
    openPallets: 0,
    totalPanels: 0,

  });

  // Load pallets list
  const loadPallets = useCallback(async () => {
    try {
      setIsLoading(true);
      const data = await apiClient.get('/api/v1/pallets');
      if (data) {
        const pallets = data.data?.pallets || [];
        setPallets(pallets);
        
        // Calculate statistics
        const stats = pallets.reduce((acc: any, pallet: PalletSummary) => {
          acc.totalPallets++;
          if (pallet.status === 'COMPLETE') acc.completePallets++;
          if (pallet.status === 'OPEN') acc.openPallets++;
          acc.totalPanels += pallet.panelCount;
          return acc;
                  }, { totalPallets: 0, completePallets: 0, openPallets: 0, totalPanels: 0 });
        
        setStatistics(stats);
      }
    } catch (error) {
      console.error('Failed to load pallets:', error);
    } finally {
      setIsLoading(false);
    }
  }, []);

  // Load manufacturing orders for manual pallet creation
  // Only load ACTIVE manufacturing orders for pallet creation
  const loadManufacturingOrders = useCallback(async () => {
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
  }, []);

  // Generate pallet sheet
  const generatePalletSheet = useCallback(async (palletId: number) => {
    try {
      setIsGeneratingSheet(true);
      const response = await fetch(`/api/v1/pallets/${palletId}/generate-sheet`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('token')}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ options: {} })
      });
      
      if (response.ok) {
        const data = await response.json();
        
        // Download the sheet using GET endpoint with authentication
        const token = localStorage.getItem('token');
        const downloadUrl = `/api/v1/pallets/${palletId}/sheet`;
        const downloadResponse = await fetch(downloadUrl, {
          method: 'GET',
          headers: {
            'Authorization': `Bearer ${token}`
          }
        });
        
        if (downloadResponse.ok) {
          const blob = await downloadResponse.blob();
          const url = window.URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `pallet-${data.data.palletNumber}-sheet.pdf`;
          document.body.appendChild(a);
          a.click();
          window.URL.revokeObjectURL(url);
          document.body.removeChild(a);
        }
      }
    } catch (error) {
      console.error('Failed to generate pallet sheet:', error);
    } finally {
      setIsGeneratingSheet(false);
    }
  }, []);

  // Trigger automatic pallet generation
  const triggerAutomaticGeneration = useCallback(async () => {
    try {
      const response = await fetch('/api/v1/pallets/generate-automatic', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('token')}`,
          'Content-Type': 'application/json'
        }
      });
      
      if (response.ok) {
        loadPallets(); // Refresh the list
      }
    } catch (error) {
      console.error('Failed to trigger automatic generation:', error);
    }
  }, [loadPallets]);

  // Load data on component mount
  useEffect(() => {
    loadPallets();
    loadManufacturingOrders();
  }, [loadPallets, loadManufacturingOrders]);

  return (
    <div className={`space-y-6 ${className}`}>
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
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-gray-900">Pallet Management</h2>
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
              title="Automatically generate new pallets based on manufacturing orders"
              onClick={triggerAutomaticGeneration}
            >
              <ArrowPathIcon className="h-4 w-4 mr-2" />
              Auto Generate
            </Button>
            <Button
              variant="secondary"
              title="Create a new pallet for an existing manufacturing order"
              onClick={() => setShowCreateModal(true)}
            >
              <PlusIcon className="h-4 w-4 mr-2" />
              Create Pallet
            </Button>
            <Button
              variant="primary"
              title="Create a new manufacturing order"
              onClick={() => setShowCreateMOModal(true)}
            >
              <PlusIcon className="h-4 w-4 mr-2" />
              Create Order
            </Button>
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

                <th className="text-left py-3 px-4 font-semibold text-gray-900">Quality</th>
                <th className="text-left py-3 px-4 font-semibold text-gray-900">Status</th>
                <th className="text-left py-3 px-4 font-semibold text-gray-900">Actions</th>
              </tr>
            </thead>
            <tbody>
              {pallets.map((pallet) => (
                <tr key={pallet.id} className="border-b border-gray-100 hover:bg-gray-50">
                  <td className="py-3 px-4">
                    <div className="font-mono text-sm font-semibold">{pallet.palletNumber}</div>
                  </td>
                  <td className="py-3 px-4">
                    <div className="text-sm">{pallet.orderNumber}</div>
                  </td>
                  <td className="py-3 px-4">
                    <div className="text-sm">{pallet.panelCount}</div>
                  </td>
                  <td className="py-3 px-4">
                    <div className="text-sm">{pallet.qualityPassRate}%</div>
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
                        title="Generate and download pallet sheet"
                        onClick={() => generatePalletSheet(pallet.id)}
                        disabled={isGeneratingSheet}
                      >
                        <PrinterIcon className="h-4 w-4" />
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          
          {pallets.length === 0 && !isLoading && (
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
                <p className="font-semibold">{selectedPallet.panelCount}</p>
              </div>
              <div>
                <p className="text-sm text-gray-600">Average Wattage</p>
                <p className="font-semibold">{selectedPallet.averageWattage.toFixed(1)}W</p>
              </div>
              <div>
                <p className="text-sm text-gray-600">Quality Pass Rate</p>
                <p className="font-semibold">{selectedPallet.qualityPassRate}%</p>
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
            
            <div className="pt-4 border-t">
              <Button
                variant="primary"
                title="Generate and download a printable pallet sheet with all pallet information"
                onClick={() => generatePalletSheet(selectedPallet.id)}
                disabled={isGeneratingSheet}
                className="w-full"
              >
                <PrinterIcon className="h-4 w-4 mr-2" />
                {isGeneratingSheet ? 'Generating...' : 'Generate Pallet Sheet'}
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

      {/* Create Manufacturing Order Modal */}
      <CreateManufacturingOrderModal
        isOpen={showCreateMOModal}
        onClose={() => setShowCreateMOModal(false)}
        onOrderCreated={() => {
          loadManufacturingOrders();
          setShowCreateMOModal(false);
        }}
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
interface CreateManufacturingOrderModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOrderCreated: () => void;
}

function CreateManufacturingOrderModal({ 
  isOpen, 
  onClose, 
  onOrderCreated 
}: CreateManufacturingOrderModalProps) {
  const [orderNumber, setOrderNumber] = useState('');
  const [panelType, setPanelType] = useState('');
  const [targetQuantity, setTargetQuantity] = useState<string>('');
  const [isCreating, setIsCreating] = useState(false);

  // Auto-generate order number when modal opens
  useEffect(() => {
    if (isOpen) {
      const now = new Date();
      const year = now.getFullYear();
      const month = String(now.getMonth() + 1).padStart(2, '0');
      const day = String(now.getDate()).padStart(2, '0');
      const time = String(now.getTime()).slice(-6); // Last 6 digits of timestamp
      const generatedOrderNumber = `MO-${year}${month}${day}-${time}`;
      setOrderNumber(generatedOrderNumber);
    }
  }, [isOpen]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const quantity = parseInt(targetQuantity);
    
    if (!orderNumber || !panelType || isNaN(quantity) || quantity <= 0) return;

    try {
      setIsCreating(true);
      const response = await apiClient.createManufacturingOrder({
        order_number: orderNumber,
        panel_type: panelType,
        target_quantity: quantity,
        status: 'PENDING'
      });
      
      if (response.success) {
        onOrderCreated();
        setOrderNumber('');
        setPanelType('');
        setTargetQuantity('');
      }
    } catch (error) {
      console.error('Failed to create manufacturing order:', error);
    } finally {
      setIsCreating(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Create Manufacturing Order"
      size="md"
    >
      <div className="max-h-96 overflow-y-auto">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Order Number
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={orderNumber}
                onChange={(e) => setOrderNumber(e.target.value)}
                className="flex-1 px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                placeholder="e.g., MO-2024-001"
                required
              />
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => {
                  const now = new Date();
                  const year = now.getFullYear();
                  const month = String(now.getMonth() + 1).padStart(2, '0');
                  const day = String(now.getDate()).padStart(2, '0');
                  const time = String(now.getTime()).slice(-6);
                  const generatedOrderNumber = `MO-${year}${month}${day}-${time}`;
                  setOrderNumber(generatedOrderNumber);
                }}
                title="Generate a new order number"
              >
                🔄
              </Button>
            </div>
            <p className="text-xs text-gray-500 mt-1">Order number is auto-generated but can be edited if needed</p>
          </div>
          
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Panel Type
            </label>
            <select
              value={panelType}
              onChange={(e) => setPanelType(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              required
            >
              <option value="">Select Panel Type</option>
              <option value="Mono-crystalline">Mono-crystalline</option>
              <option value="Poly-crystalline">Poly-crystalline</option>
              <option value="Thin-film">Thin-film</option>
              <option value="Bifacial">Bifacial</option>
            </select>
          </div>
          
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Target Quantity
            </label>
            <input
              type="number"
              value={targetQuantity}
              onChange={(e) => setTargetQuantity(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              placeholder="e.g., 1000"
              min="1"
              required
            />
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
              {isCreating ? 'Creating...' : 'Create Order'}
            </Button>
          </div>
        </form>
      </div>
    </Modal>
  );
}

