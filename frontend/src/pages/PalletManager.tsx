/**
 * Pallet Manager Page
 * Dedicated interface for managing pallets, creating manual pallets, and generating pallet sheets
 */

import React, { useState, useEffect, useCallback } from 'react';
import {
  InformationCircleIcon,
  DocumentTextIcon,
  PrinterIcon,
  CubeIcon,
  PlusIcon,
  RefreshIcon,
  QrCodeIcon
} from '@heroicons/react/24/outline';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Modal } from '../components/ui/Modal';
import { StatusIndicator } from '../components/ui/StatusIndicator';
import { LoadingSpinner } from '../components/ui/LoadingSpinner';
import { useAuth } from '../contexts/AuthContext';
import BarcodeScanner from '../components/BarcodeScanner';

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

interface PalletInfo {
  id: number;
  palletNumber: string;
  moId: number;
  orderNumber: string;
  panelCount: number;
  totalWattage: number | null;
  averageWattage: number | null;
  qualityPassRate?: number;
  status: 'OPEN' | 'COMPLETE' | 'PROCESSING';
  completedAt?: string;
}

export default function PalletManager() {
  const { user } = useAuth();
  
  // Pallet management state
  const [palletInfo, setPalletInfo] = useState<PalletInfo | null>(null);
  const [isLoadingPallet, setIsLoadingPallet] = useState(false);
  const [showPalletModal, setShowPalletModal] = useState(false);
  const [showManualPalletModal, setShowManualPalletModal] = useState(false);
  const [palletData, setPalletData] = useState<any>(null);
  const [isGeneratingSheet, setIsGeneratingSheet] = useState(false);
  const [lastPalletAction, setLastPalletAction] = useState<string | null>(null);
  const [isScanning, setIsScanning] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);

  // Load current pallet information
  const loadPalletInfo = useCallback(async () => {
    try {
      setIsLoadingPallet(true);
      const token = getAccessToken();
      const response = await fetch('/api/v1/pallets/current', {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      });
      
      if (response.ok) {
        const data = await response.json();
        setPalletInfo(data.data);
      } else if (response.status === 404) {
        setPalletInfo(null); // No current pallet
      }
    } catch (error) {
      console.error('Failed to load pallet info:', error);
    } finally {
      setIsLoadingPallet(false);
    }
  }, []);

  // Load comprehensive pallet data
  const loadPalletData = useCallback(async (palletId: number) => {
    try {
      const token = getAccessToken();
      const response = await fetch(`/api/v1/pallets/${palletId}/data`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      });
      
      if (response.ok) {
        const data = await response.json();
        setPalletData(data.data);
        setShowPalletModal(true);
      }
    } catch (error) {
      console.error('Failed to load pallet data:', error);
    }
  }, []);

  // Generate pallet sheet
  const generatePalletSheet = useCallback(async (palletId: number) => {
    try {
      setIsGeneratingSheet(true);
      const token = getAccessToken();
      const response = await fetch(`/api/v1/pallets/${palletId}/generate-sheet`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ options: {} })
      });
      
      if (response.ok) {
        const data = await response.json();
        setLastPalletAction(`Pallet sheet generated: ${data.data.palletNumber}`);
        
        // Download the sheet
        window.open(`/api/v1/pallets/${palletId}/sheet/download`, '_blank');
      }
    } catch (error) {
      console.error('Failed to generate pallet sheet:', error);
      setLastPalletAction('Failed to generate pallet sheet');
    } finally {
      setIsGeneratingSheet(false);
    }
  }, []);

  // Create manual pallet
  const createManualPallet = useCallback(async (moId: number, capacity: number) => {
    try {
      const token = getAccessToken();
      const response = await fetch('/api/v1/pallets', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          moId,
          manual: true,
          capacity
        })
      });
      
      if (response.ok) {
        const data = await response.json();
        setLastPalletAction(`Manual pallet created: ${data.data.palletNumber}`);
        setShowManualPalletModal(false);
        loadPalletInfo(); // Refresh pallet info
      }
    } catch (error) {
      console.error('Failed to create manual pallet:', error);
      setLastPalletAction('Failed to create manual pallet');
    }
  }, [loadPalletInfo]);

  // Handle barcode scan - add panel to current pallet
  const handlePanelScan = useCallback(async (barcode: string) => {
    if (!palletInfo) {
      setScanError('No active pallet. Please create a pallet first.');
      return;
    }

    try {
      setIsScanning(true);
      setScanError(null);
      const token = getAccessToken();
      
      // First, get the panel information
      const panelResponse = await fetch(`/api/v1/panels/${barcode}`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      });
      
      if (!panelResponse.ok) {
        throw new Error('Panel not found or not ready for pallet');
      }
      
      const panelData = await panelResponse.json();
      const panel = panelData.data;
      
      // Check if panel status is COMPLETED
      if (panel.status !== 'COMPLETED') {
        setScanError(`Panel ${barcode} must complete Station 4 inspection first (current status: ${panel.status})`);
        return;
      }
      
      // Check if panel type matches pallet type
      // This will be validated by the database trigger, but we can pre-check
      
      // Add panel to pallet
      const addResponse = await fetch(`/api/v1/pallets/${palletInfo.id}/panels`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          panelId: panel.id,
          panelBarcode: barcode
        })
      });
      
      if (!addResponse.ok) {
        const errorData = await addResponse.json();
        throw new Error(errorData.error || 'Failed to add panel to pallet');
      }
      
      setLastPalletAction(`✅ Panel ${barcode} added to pallet ${palletInfo.palletNumber}`);
      loadPalletInfo(); // Refresh pallet info to show updated count
    } catch (error: any) {
      console.error('Failed to add panel to pallet:', error);
      setScanError(error.message || 'Failed to add panel to pallet');
      setLastPalletAction(`❌ Failed to add panel: ${error.message}`);
    } finally {
      setIsScanning(false);
    }
  }, [palletInfo, loadPalletInfo]);

  // Load pallet info on component mount
  useEffect(() => {
    loadPalletInfo();
  }, [loadPalletInfo]);

  // Auto-refresh pallet info every 30 seconds
  useEffect(() => {
    const interval = setInterval(loadPalletInfo, 30000);
    return () => clearInterval(interval);
  }, [loadPalletInfo]);

  return (
    <div className="space-y-6 max-w-7xl mx-auto p-6">
      {/* Page Header */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold text-gray-900 flex items-center">
              <CubeIcon className="h-8 w-8 text-blue-600 mr-3" />
              Pallet Manager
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
              <strong>Active Pallet:</strong> {palletInfo.palletNumber} ({palletInfo.panelCount} / 25-26 panels)
            </p>
          </div>

          <BarcodeScanner
            onScan={handlePanelScan}
            disabled={isScanning}
            placeholder="Scan panel barcode to add to pallet..."
          />

          {scanError && (
            <div className="mt-4 p-4 bg-red-50 border border-red-200 rounded-lg">
              <p className="text-sm text-red-800">⚠️ {scanError}</p>
            </div>
          )}
        </Card>
      )}

      {/* Current Pallet Dashboard */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* Current Pallet Status */}
        <Card className="p-6 xl:col-span-2">
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-xl font-semibold text-gray-900">Current Pallet</h2>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={loadPalletInfo}
                disabled={isLoadingPallet}
              >
                <RefreshIcon className={`h-4 w-4 ${isLoadingPallet ? 'animate-spin' : ''}`} />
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
              <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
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
                  <p className="text-lg font-bold text-green-900">{palletInfo.panelCount} / 25-26</p>
                </div>
                <div className="text-center p-4 bg-purple-50 rounded-lg">
                  <p className="text-xs text-gray-600 uppercase tracking-wide mb-1">Total Wattage</p>
                  <p className="text-lg font-bold text-purple-900">
                    {palletInfo.totalWattage ? palletInfo.totalWattage.toFixed(1) : '0.0'}W
                  </p>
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
                  onClick={() => generatePalletSheet(palletInfo.id)}
                  disabled={isGeneratingSheet}
                  className="flex-1 min-w-[180px]"
                >
                  <PrinterIcon className="h-5 w-5 mr-2" />
                  {isGeneratingSheet ? 'Generating...' : 'Generate Pallet Sheet'}
                </Button>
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

        {/* Pallet Statistics */}
        <Card className="p-6">
          <h3 className="text-lg font-semibold text-gray-900 mb-4">Pallet Statistics</h3>
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-sm text-gray-600">Status</span>
              <span className={`px-3 py-1 rounded-full text-xs font-semibold ${
                palletInfo?.status === 'COMPLETE' 
                  ? 'bg-green-100 text-green-800' 
                  : palletInfo?.status === 'OPEN'
                  ? 'bg-blue-100 text-blue-800'
                  : 'bg-gray-100 text-gray-800'
              }`}>
                {palletInfo?.status || 'NO PALLET'}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-sm text-gray-600">Panel Count</span>
              <span className="font-semibold text-lg">{palletInfo?.panelCount || 0}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-sm text-gray-600">Average Wattage</span>
              <span className="font-semibold text-lg">
                {palletInfo?.averageWattage ? palletInfo.averageWattage.toFixed(1) : 'N/A'}W
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-sm text-gray-600">Quality Pass Rate</span>
              <span className="font-semibold text-lg">
                {palletInfo?.qualityPassRate ? palletInfo.qualityPassRate.toFixed(1) : 'N/A'}%
              </span>
            </div>
            {palletInfo?.completedAt && (
              <div className="pt-3 border-t">
                <span className="text-xs text-gray-600">Completed</span>
                <p className="text-sm font-medium">
                  {new Date(palletInfo.completedAt).toLocaleString()}
                </p>
              </div>
            )}
          </div>
        </Card>
      </div>

      {/* Quick Actions */}
      <Card className="p-6">
        <h2 className="text-xl font-semibold text-gray-900 mb-4">Quick Actions</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Button
            variant="primary"
            onClick={() => setShowManualPalletModal(true)}
            className="py-6"
          >
            <PlusIcon className="h-6 w-6 mr-2" />
            Create New Pallet
          </Button>
          <Button
            variant="outline"
            onClick={loadPalletInfo}
            disabled={isLoadingPallet}
            className="py-6"
          >
            <RefreshIcon className={`h-6 w-6 mr-2 ${isLoadingPallet ? 'animate-spin' : ''}`} />
            Refresh Current
          </Button>
          {palletInfo && (
            <Button
              variant="outline"
              onClick={() => generatePalletSheet(palletInfo.id)}
              disabled={isGeneratingSheet}
              className="py-6"
            >
              <PrinterIcon className="h-6 w-6 mr-2" />
              {isGeneratingSheet ? 'Generating...' : 'Print Sheet'}
            </Button>
          )}
        </div>
      </Card>

      {/* Help Section */}
      <Card className="p-6 bg-blue-50 border-blue-200">
        <div className="flex items-start">
          <InformationCircleIcon className="h-6 w-6 text-blue-600 mr-3 flex-shrink-0 mt-0.5" />
          <div>
            <h3 className="font-semibold text-blue-900 mb-2">About Pallet Management</h3>
            <div className="text-sm text-blue-800 space-y-1">
              <p>• Pallets are automatically created when panels pass Station 4 inspection</p>
              <p>• You can manually create pallets for specific manufacturing orders</p>
              <p>• Each pallet holds 25 (72-cell) or 26 (144-cell) panels</p>
              <p>• Pallet sheets can be generated for shipping documentation</p>
              <p>• Only panels with COMPLETED status can be added to pallets</p>
            </div>
          </div>
        </div>
      </Card>

      {/* Pallet Details Modal */}
      <Modal
        isOpen={showPalletModal}
        onClose={() => setShowPalletModal(false)}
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
              <div className="p-4 bg-purple-50 rounded-lg">
                <p className="text-sm text-gray-600 mb-1">Total Wattage</p>
                <p className="font-bold text-lg text-purple-900">
                  {palletData.aggregatedData?.wattageStats?.total?.toFixed(1)}W
                </p>
              </div>
            </div>
            
            <div className="border-t pt-4">
              <h4 className="font-semibold text-gray-900 mb-3">Panel Data</h4>
              <div className="max-h-96 overflow-y-auto border rounded-lg">
                <table className="min-w-full text-sm">
                  <thead className="bg-gray-50 sticky top-0">
                    <tr className="border-b">
                      <th className="text-left p-3 font-semibold">Position</th>
                      <th className="text-left p-3 font-semibold">Barcode</th>
                      <th className="text-left p-3 font-semibold">Wattage</th>
                      <th className="text-left p-3 font-semibold">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {palletData.panelData?.map((panel: any, index: number) => (
                      <tr key={index} className="border-b hover:bg-gray-50">
                        <td className="p-3 font-medium">{panel.position}</td>
                        <td className="p-3 font-mono text-xs">{panel.panel_barcode}</td>
                        <td className="p-3 font-semibold">{panel.panel_wattage}W</td>
                        <td className="p-3">
                          <span className={`px-2 py-1 rounded text-xs font-semibold ${
                            panel.quality_status === 'PASSED' 
                              ? 'bg-green-100 text-green-800' 
                              : 'bg-red-100 text-red-800'
                          }`}>
                            {panel.quality_status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="flex gap-3 pt-4 border-t">
              <Button
                variant="outline"
                onClick={() => setShowPalletModal(false)}
                className="flex-1"
              >
                Close
              </Button>
              <Button
                variant="primary"
                onClick={() => {
                  generatePalletSheet(palletData.palletInfo.id);
                  setShowPalletModal(false);
                }}
                className="flex-1"
              >
                <PrinterIcon className="h-5 w-5 mr-2" />
                Generate Sheet
              </Button>
            </div>
          </div>
        ) : (
          <div className="py-12 text-center">
            <LoadingSpinner size="lg" />
          </div>
        )}
      </Modal>

      {/* Manual Pallet Creation Modal */}
      <ManualPalletModal
        isOpen={showManualPalletModal}
        onClose={() => setShowManualPalletModal(false)}
        onCreatePallet={createManualPallet}
      />
    </div>
  );
}

// Manual Pallet Creation Modal Component
interface ManualPalletModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreatePallet: (moId: number, capacity: number) => void;
}

function ManualPalletModal({ isOpen, onClose, onCreatePallet }: ManualPalletModalProps) {
  const [moId, setMoId] = useState<string>('');
  const [capacity, setCapacity] = useState<string>('25');
  const [manufacturingOrders, setManufacturingOrders] = useState<any[]>([]);
  const [isLoadingOrders, setIsLoadingOrders] = useState(false);

  // Fetch active manufacturing orders when modal opens
  useEffect(() => {
    if (isOpen) {
      fetchManufacturingOrders();
    }
  }, [isOpen]);

  const fetchManufacturingOrders = async () => {
    try {
      setIsLoadingOrders(true);
      const token = getAccessToken();
      const response = await fetch('/api/v1/manufacturing-orders?status=ACTIVE', {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      });
      
      if (response.ok) {
        const data = await response.json();
        setManufacturingOrders(data.data || []);
      }
    } catch (error) {
      console.error('Failed to load manufacturing orders:', error);
    } finally {
      setIsLoadingOrders(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const moIdNum = parseInt(moId);
    const capacityNum = parseInt(capacity);
    
    if (!isNaN(moIdNum) && !isNaN(capacityNum)) {
      onCreatePallet(moIdNum, capacityNum);
      // Reset form
      setMoId('');
      setCapacity('25');
    }
  };

  const selectedOrder = manufacturingOrders.find(mo => mo.id === parseInt(moId));

  return (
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
              <p className="text-sm text-yellow-800">No active manufacturing orders found</p>
            </div>
          ) : (
            <>
              <select
                value={moId}
                onChange={(e) => setMoId(e.target.value)}
                className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                required
              >
                <option value="">Select a Manufacturing Order</option>
                {manufacturingOrders.map(mo => (
                  <option key={mo.id} value={mo.id}>
                    {mo.order_number} • {mo.panel_type} • {mo.quantity_ordered} panels
                  </option>
                ))}
              </select>
              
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
                      <span className="text-blue-700">Ordered:</span>{' '}
                      <span className="font-medium text-blue-900">{selectedOrder.quantity_ordered}</span>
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
            onChange={(e) => setCapacity(e.target.value)}
            className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
          >
            <option value="25">25 panels (72-cell standard)</option>
            <option value="26">26 panels (144-cell large format)</option>
          </select>
          <p className="mt-1 text-xs text-gray-600">
            Choose capacity based on panel size and manufacturing order specifications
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
            disabled={!moId || manufacturingOrders.length === 0}
          >
            Create Pallet
          </Button>
        </div>
      </form>
    </Modal>
  );
}

