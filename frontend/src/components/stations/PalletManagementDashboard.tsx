/**
 * Pallet Management Dashboard Component
 * Advanced pallet management interface for Station 2 operations
 */

import React, { useState, useEffect, useCallback } from 'react';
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
  totalWattage: number;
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
  const [isLoading, setIsLoading] = useState(false);
  const [isGeneratingSheet, setIsGeneratingSheet] = useState(false);
  const [statistics, setStatistics] = useState({
    totalPallets: 0,
    completePallets: 0,
    openPallets: 0,
    totalPanels: 0,
    totalWattage: 0
  });

  // Load pallets list
  const loadPallets = useCallback(async () => {
    try {
      setIsLoading(true);
      const response = await fetch('/api/v1/pallets', {
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('token')}`,
          'Content-Type': 'application/json'
        }
      });
      
      if (response.ok) {
        const data = await response.json();
        setPallets(data.data || []);
        
        // Calculate statistics
        const stats = data.data?.reduce((acc: any, pallet: PalletSummary) => {
          acc.totalPallets++;
          if (pallet.status === 'COMPLETE') acc.completePallets++;
          if (pallet.status === 'OPEN') acc.openPallets++;
          acc.totalPanels += pallet.panelCount;
          acc.totalWattage += pallet.totalWattage;
          return acc;
        }, { totalPallets: 0, completePallets: 0, openPallets: 0, totalPanels: 0, totalWattage: 0 }) || {};
        
        setStatistics(stats);
      }
    } catch (error) {
      console.error('Failed to load pallets:', error);
    } finally {
      setIsLoading(false);
    }
  }, []);

  // Load manufacturing orders for manual pallet creation
  const loadManufacturingOrders = useCallback(async () => {
    try {
      const response = await fetch('/api/v1/manufacturing-orders', {
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('token')}`,
          'Content-Type': 'application/json'
        }
      });
      
      if (response.ok) {
        const data = await response.json();
        setManufacturingOrders(data.data || []);
      }
    } catch (error) {
      console.error('Failed to load manufacturing orders:', error);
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
        // Download the sheet
        window.open(`/api/v1/pallets/${palletId}/sheet/download`, '_blank');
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
        
        <Card className="p-4">
          <div className="flex items-center">
            <ChartBarIcon className="h-8 w-8 text-purple-600 mr-3" />
            <div>
              <p className="text-sm text-gray-600">Total Wattage</p>
              <p className="text-2xl font-bold text-gray-900">{(statistics.totalWattage / 1000).toFixed(1)}kW</p>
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
              variant="outline"
              onClick={loadPallets}
              disabled={isLoading}
            >
              <ArrowPathIcon className="h-4 w-4 mr-2" />
              {isLoading ? 'Loading...' : 'Refresh'}
            </Button>
            <Button
              variant="outline"
              onClick={triggerAutomaticGeneration}
            >
              <ArrowPathIcon className="h-4 w-4 mr-2" />
              Auto Generate
            </Button>
            <Button
              variant="primary"
              onClick={() => setShowCreateModal(true)}
            >
              <PlusIcon className="h-4 w-4 mr-2" />
              Create Manual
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
                <th className="text-left py-3 px-4 font-semibold text-gray-900">Total Wattage</th>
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
                    <div className="text-sm font-semibold">{pallet.totalWattage.toFixed(1)}W</div>
                  </td>
                  <td className="py-3 px-4">
                    <div className="text-sm">{pallet.qualityPassRate}%</div>
                  </td>
                  <td className="py-3 px-4">
                    <StatusIndicator 
                      status={pallet.status === 'COMPLETE' ? 'success' : pallet.status === 'OPEN' ? 'warning' : 'info'}
                      text={pallet.status}
                    />
                  </td>
                  <td className="py-3 px-4">
                    <div className="flex space-x-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setSelectedPallet(pallet);
                          setShowPalletDetails(true);
                        }}
                      >
                        <EyeIcon className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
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
                <p className="text-sm text-gray-600">Total Wattage</p>
                <p className="font-semibold">{selectedPallet.totalWattage.toFixed(1)}W</p>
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
                <StatusIndicator 
                  status={selectedPallet.status === 'COMPLETE' ? 'success' : 'warning'}
                  text={selectedPallet.status}
                />
              </div>
              <div>
                <p className="text-sm text-gray-600">Created</p>
                <p className="font-semibold">{new Date(selectedPallet.createdAt).toLocaleDateString()}</p>
              </div>
            </div>
            
            <div className="pt-4 border-t">
              <Button
                variant="primary"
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
  const [isCreating, setIsCreating] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const moId = parseInt(selectedMO);
    const capacityNum = parseInt(capacity);
    
    if (isNaN(moId) || isNaN(capacityNum)) return;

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
          capacity: capacityNum
        })
      });
      
      if (response.ok) {
        onPalletCreated();
        onClose();
        setSelectedMO('');
        setCapacity('25');
      }
    } catch (error) {
      console.error('Failed to create manual pallet:', error);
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
            onChange={(e) => setCapacity(e.target.value)}
            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="25">25 panels (72-cell)</option>
            <option value="26">26 panels (144-cell)</option>
          </select>
        </div>
        
        <div className="flex space-x-3 pt-4">
          <Button
            type="button"
            variant="outline"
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
