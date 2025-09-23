/**
 * Station 2 - Framing Interface Component
 * Specialized interface for Station 2 framing operations with pallet management
 */

import React, { useState, useEffect, useCallback } from 'react';
import { 
  CheckCircleIcon, 
  XCircleIcon, 
  InformationCircleIcon,
  CubeIcon,
  DocumentTextIcon,
  PrinterIcon,
  CogIcon,
  ExclamationTriangleIcon
} from '@heroicons/react/24/outline';
import StationWorkflow from '../StationWorkflow';
import { Card } from '../ui/Card';
import { Button } from '../ui/Button';
import { Modal } from '../ui/Modal';
import { StatusIndicator } from '../ui/StatusIndicator';
import { LoadingSpinner } from '../ui/LoadingSpinner';
import { useAuth } from '../../contexts/AuthContext';
import StationHelpPanel from '../StationHelpPanel';
import { StationThemeProvider } from '../../contexts/StationThemeContext';

interface PalletInfo {
  id: number;
  palletNumber: string;
  moId: number;
  orderNumber: string;
  panelCount: number;
  totalWattage: number;
  averageWattage: number;
  qualityPassRate: number;
  status: 'OPEN' | 'COMPLETE' | 'PROCESSING';
  completedAt?: string;
}

interface Station2InterfaceProps {
  stationId: number;
  className?: string;
}

export default function Station2Interface({ stationId, className = '' }: Station2InterfaceProps) {
  const { user } = useAuth();
  const [palletInfo, setPalletInfo] = useState<PalletInfo | null>(null);
  const [isLoadingPallet, setIsLoadingPallet] = useState(false);
  const [showPalletModal, setShowPalletModal] = useState(false);
  const [showManualPalletModal, setShowManualPalletModal] = useState(false);
  const [palletData, setPalletData] = useState<any>(null);
  const [isGeneratingSheet, setIsGeneratingSheet] = useState(false);
  const [lastAction, setLastAction] = useState<string | null>(null);

  // Load current pallet information
  const loadPalletInfo = useCallback(async () => {
    try {
      setIsLoadingPallet(true);
      const response = await fetch('/api/v1/pallets/current', {
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('token')}`,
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
      const response = await fetch(`/api/v1/pallets/${palletId}/data`, {
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('token')}`,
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
        setLastAction(`Pallet sheet generated: ${data.data.palletNumber}`);
        
        // Download the sheet
        window.open(`/api/v1/pallets/${palletId}/sheet/download`, '_blank');
      }
    } catch (error) {
      console.error('Failed to generate pallet sheet:', error);
      setLastAction('Failed to generate pallet sheet');
    } finally {
      setIsGeneratingSheet(false);
    }
  }, []);

  // Create manual pallet
  const createManualPallet = useCallback(async (moId: number, capacity: number) => {
    try {
      const response = await fetch('/api/v1/pallets', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('token')}`,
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
        setLastAction(`Manual pallet created: ${data.data.palletNumber}`);
        setShowManualPalletModal(false);
        loadPalletInfo(); // Refresh pallet info
      }
    } catch (error) {
      console.error('Failed to create manual pallet:', error);
      setLastAction('Failed to create manual pallet');
    }
  }, [loadPalletInfo]);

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
    <StationThemeProvider stationType={'FRAMING'}>
    <div className={`space-y-6 ${className}`}>
      {/* Station 2 Header */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-gray-900 flex items-center">
              <CubeIcon className="h-8 w-8 text-blue-600 mr-3" />
              Station 2 - Framing
            </h1>
            <p className="text-gray-600 mt-1">
              Panel framing, quality validation, and pallet management
            </p>
          </div>
          <StatusIndicator 
            status={palletInfo?.status === 'COMPLETE' ? 'success' : 'warning'}
            text={palletInfo ? `Pallet: ${palletInfo.palletNumber}` : 'No Active Pallet'}
          />
        </div>
        {/* Station-specific guidance */}
        <div className="mt-4">
          <StationHelpPanel stationType={'FRAMING'} />
        </div>
      </div>

      {/* Pallet Management Dashboard */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* Current Pallet Status */}
        <Card className="p-6 xl:col-span-2">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-semibold text-gray-900">Current Pallet</h3>
            <Button
              variant="outline"
              size="sm"
              onClick={loadPalletInfo}
              disabled={isLoadingPallet}
            >
              {isLoadingPallet ? <LoadingSpinner size="sm" /> : 'Refresh'}
            </Button>
          </div>
          
          {palletInfo ? (
            <div className="space-y-4">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div>
                  <p className="text-sm text-gray-600">Pallet Number</p>
                  <p className="font-semibold">{palletInfo.palletNumber}</p>
                </div>
                <div>
                  <p className="text-sm text-gray-600">Order</p>
                  <p className="font-semibold">{palletInfo.orderNumber}</p>
                </div>
                <div>
                  <p className="text-sm text-gray-600">Panels</p>
                  <p className="font-semibold">{palletInfo.panelCount}</p>
                </div>
                <div>
                  <p className="text-sm text-gray-600">Total Wattage</p>
                  <p className="font-semibold">{palletInfo.totalWattage.toFixed(1)}W</p>
                </div>
              </div>
              
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => loadPalletData(palletInfo.id)}
                  className="min-w-[140px]"
                >
                  <DocumentTextIcon className="h-4 w-4 mr-2" />
                  View Details
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => generatePalletSheet(palletInfo.id)}
                  disabled={isGeneratingSheet}
                  className="min-w-[160px]"
                >
                  <PrinterIcon className="h-4 w-4 mr-2" />
                  {isGeneratingSheet ? 'Generating...' : 'Generate Sheet'}
                </Button>
              </div>
            </div>
          ) : (
            <div className="text-center py-8">
              <CubeIcon className="h-12 w-12 text-gray-400 mx-auto mb-4" />
              <p className="text-gray-600 mb-4">No active pallet</p>
              <Button
                variant="primary"
                onClick={() => setShowManualPalletModal(true)}
              >
                Create Manual Pallet
              </Button>
            </div>
          )}
        </Card>

        {/* Station 2 Criteria Summary */}
        <Card className="p-6">
          <h3 className="text-lg font-semibold text-gray-900 mb-4">Framing Criteria</h3>
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-sm text-gray-600">Panel Trimming</span>
              <CheckCircleIcon className="h-5 w-5 text-green-500" />
            </div>
            <div className="flex items-center justify-between">
              <span className="text-sm text-gray-600">Panel Cleaning</span>
              <CheckCircleIcon className="h-5 w-5 text-green-500" />
            </div>
            <div className="flex items-center justify-between">
              <span className="text-sm text-gray-600">Barcode Verification</span>
              <CheckCircleIcon className="h-5 w-5 text-green-500" />
            </div>
            <div className="flex items-center justify-between">
              <span className="text-sm text-gray-600">Visual Inspection</span>
              <CheckCircleIcon className="h-5 w-5 text-green-500" />
            </div>
            <div className="flex items-center justify-between">
              <span className="text-sm text-gray-600">Frame Assembly</span>
              <CheckCircleIcon className="h-5 w-5 text-green-500" />
            </div>
            <div className="flex items-center justify-between">
              <span className="text-sm text-gray-600">Quality Validation</span>
              <CheckCircleIcon className="h-5 w-5 text-green-500" />
            </div>
          </div>
          
          <div className="mt-4 pt-4 border-t border-gray-200">
            <Button
              variant="outline"
              size="sm"
              className="w-full"
              onClick={() => setShowPalletModal(true)}
            >
              <CogIcon className="h-4 w-4 mr-2" />
              Station 2 Configuration
            </Button>
          </div>
        </Card>
      </div>

      {/* Last Action Notification */}
      {lastAction && (
        <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
          <div className="flex items-center">
            <InformationCircleIcon className="h-5 w-5 text-blue-600 mr-2" />
            <p className="text-blue-800">{lastAction}</p>
          </div>
        </div>
      )}

      {/* Station Workflow Component */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200">
        <StationWorkflow stationId={stationId} />
      </div>

      {/* Pallet Details Modal */}
      <Modal
        isOpen={showPalletModal}
        onClose={() => setShowPalletModal(false)}
        title="Pallet Details"
        size="lg"
      >
        {palletData ? (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <p className="text-sm text-gray-600">Pallet Number</p>
                <p className="font-semibold">{palletData.palletInfo?.palletNumber}</p>
              </div>
              <div>
                <p className="text-sm text-gray-600">Status</p>
                <p className="font-semibold">{palletData.palletInfo?.status}</p>
              </div>
              <div>
                <p className="text-sm text-gray-600">Total Panels</p>
                <p className="font-semibold">{palletData.aggregatedData?.totalPanels}</p>
              </div>
              <div>
                <p className="text-sm text-gray-600">Total Wattage</p>
                <p className="font-semibold">{palletData.aggregatedData?.wattageStats?.total?.toFixed(1)}W</p>
              </div>
            </div>
            
            <div className="border-t pt-4">
              <h4 className="font-semibold mb-2">Panel Data</h4>
              <div className="max-h-64 overflow-y-auto">
                <table className="min-w-full text-sm">
                  <thead>
                    <tr className="border-b">
                      <th className="text-left p-2">Position</th>
                      <th className="text-left p-2">Barcode</th>
                      <th className="text-left p-2">Wattage</th>
                      <th className="text-left p-2">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {palletData.panelData?.slice(0, 10).map((panel: any, index: number) => (
                      <tr key={index} className="border-b">
                        <td className="p-2">{panel.position}</td>
                        <td className="p-2 font-mono text-xs">{panel.panel_barcode}</td>
                        <td className="p-2">{panel.panel_wattage}W</td>
                        <td className="p-2">
                          <span className={`px-2 py-1 rounded text-xs ${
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
                {palletData.panelData?.length > 10 && (
                  <p className="text-sm text-gray-600 mt-2">
                    ... and {palletData.panelData.length - 10} more panels
                  </p>
                )}
              </div>
            </div>
          </div>
        ) : (
          <LoadingSpinner />
        )}
      </Modal>

      {/* Manual Pallet Creation Modal */}
      <ManualPalletModal
        isOpen={showManualPalletModal}
        onClose={() => setShowManualPalletModal(false)}
        onCreatePallet={createManualPallet}
      />
    </div>
    </StationThemeProvider>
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

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const moIdNum = parseInt(moId);
    const capacityNum = parseInt(capacity);
    
    if (!isNaN(moIdNum) && !isNaN(capacityNum)) {
      onCreatePallet(moIdNum, capacityNum);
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
            Manufacturing Order ID
          </label>
          <input
            type="number"
            value={moId}
            onChange={(e) => setMoId(e.target.value)}
            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            required
          />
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
          >
            Cancel
          </Button>
          <Button
            type="submit"
            variant="primary"
            className="flex-1"
          >
            Create Pallet
          </Button>
        </div>
      </form>
    </Modal>
  );
}
