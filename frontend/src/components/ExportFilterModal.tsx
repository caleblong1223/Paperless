import { useState } from 'react';
import { XMarkIcon } from '@heroicons/react/24/outline';
import { Modal } from './ui/Modal';
import { PANEL_TYPE_OPTIONS, getInternalValue } from '../utils/panelTypeMapping';

interface ExportFilterModalProps {
  isOpen: boolean;
  onClose: () => void;
  onExport: (filters: ExportFilters) => void;
  exportType: string;
}

export type ExportFilters = {
  from?: string;
  to?: string;
  barcode?: string;
  status?: string;
  mo?: string;
  customer?: string;
  line?: string;
  tester?: string;
  panelType?: string;
  withinSpec?: string;
};

const exportTypeLabels: Record<string, string> = {
  panels: 'Panels',
  inspections: 'Inspections',
  manufacturing_orders: 'Manufacturing Orders',
  rework: 'Rework',
  pallets: 'Pallets',
  sun_simulator: 'Sun Simulator Data',
  el_images: 'EL Images (CSV)',
  el_images_zip: 'EL Images (ZIP)'
};

export default function ExportFilterModal({
  isOpen,
  onClose,
  onExport,
  exportType
}: ExportFilterModalProps) {
  // Early return if no export type (shouldn't happen, but safety check)
  if (!exportType) {
    return null;
  }

  const [filters, setFilters] = useState<ExportFilters>({
    from: '',
    to: '',
    barcode: '',
    status: '',
    mo: '',
    customer: '',
    line: '',
    tester: '',
    panelType: '',
    withinSpec: ''
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    // Only include non-empty filters
    const activeFilters: ExportFilters = {};
    Object.entries(filters).forEach(([key, value]) => {
      if (value && value.trim()) {
        // Convert panelType display value to internal value for API
        if (key === 'panelType') {
          activeFilters[key as keyof ExportFilters] = getInternalValue(value);
        } else {
          activeFilters[key as keyof ExportFilters] = value;
        }
      }
    });
    onExport(activeFilters);
    onClose();
  };

  const handleReset = () => {
    setFilters({
      from: '',
      to: '',
      barcode: '',
      status: '',
      mo: '',
      customer: '',
      line: '',
      tester: '',
      panelType: '',
      withinSpec: ''
    });
  };

  const exportTypeLabel = exportType && exportTypeLabels[exportType] ? exportTypeLabels[exportType] : (exportType || 'Data');

  // Determine which filters are applicable to this export type
  const showBarcode = ['panels', 'sun_simulator', 'el_images', 'el_images_zip'].includes(exportType);
  const showStatus = ['panels', 'manufacturing_orders', 'rework', 'pallets'].includes(exportType);
  // Always show MO, Customer, and Panel Type for relevant exports
  const showMO = ['panels', 'pallets', 'manufacturing_orders', 'sun_simulator'].includes(exportType);
  const showCustomer = ['panels', 'manufacturing_orders', 'pallets'].includes(exportType);
  const showPanelType = ['panels', 'manufacturing_orders', 'pallets', 'sun_simulator'].includes(exportType);
  const showLine = ['panels', 'sun_simulator'].includes(exportType);
  const showTester = exportType === 'sun_simulator';
  const showWithinSpec = exportType === 'sun_simulator';

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`Export ${exportTypeLabel}`}
      size="md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Date Range */}
        <div>
          <h4 className="text-sm font-medium text-gray-900 mb-3">Date Range</h4>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">
                From Date
              </label>
              <input
                type="date"
                value={filters.from || ''}
                onChange={(e) => setFilters({ ...filters, from: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">
                To Date
              </label>
              <input
                type="date"
                value={filters.to || ''}
                onChange={(e) => setFilters({ ...filters, to: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>
        </div>

        {/* Barcode Filter */}
        {showBarcode && (
          <div>
            <label className="block text-xs font-medium text-gray-700 mb-1">
              Barcode (partial match)
            </label>
            <input
              type="text"
              value={filters.barcode || ''}
              onChange={(e) => setFilters({ ...filters, barcode: e.target.value })}
              placeholder="CRS..."
              className="w-full px-3 py-2 text-sm border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
        )}

        {/* Status Filter */}
        {showStatus && (
          <div>
            <label className="block text-xs font-medium text-gray-700 mb-1">
              Status
            </label>
            <select
              value={filters.status || ''}
              onChange={(e) => setFilters({ ...filters, status: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="">All Statuses</option>
              <option value="PENDING">Pending</option>
              <option value="IN_PROGRESS">In Progress</option>
              <option value="PASSED">Passed</option>
              <option value="FAILED">Failed</option>
              <option value="COMPLETED">Completed</option>
              <option value="ON_PALLET">On Pallet</option>
              <option value="ACTIVE">Active</option>
            </select>
          </div>
        )}

        {/* MO Number Filter */}
        {showMO && (
          <div>
            <label className="block text-xs font-medium text-gray-700 mb-1">
              Manufacturing Order Number
            </label>
            <input
              type="text"
              value={filters.mo || ''}
              onChange={(e) => setFilters({ ...filters, mo: e.target.value })}
              placeholder="MO-..."
              className="w-full px-3 py-2 text-sm border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
        )}

        {/* Customer Filter */}
        {showCustomer && (
          <div>
            <label className="block text-xs font-medium text-gray-700 mb-1">
              Customer Name
            </label>
            <input
              type="text"
              value={filters.customer || ''}
              onChange={(e) => setFilters({ ...filters, customer: e.target.value })}
              placeholder="Enter customer name..."
              className="w-full px-3 py-2 text-sm border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
        )}

        {/* Panel Type Filter */}
        {showPanelType && (
          <div>
            <label className="block text-xs font-medium text-gray-700 mb-1">
              Panel Type
            </label>
            <select
              value={filters.panelType || ''}
              onChange={(e) => setFilters({ ...filters, panelType: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="">All Panel Types</option>
              {PANEL_TYPE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Line Filter */}
        {showLine && (
          <div>
            <label className="block text-xs font-medium text-gray-700 mb-1">
              Line
            </label>
            <select
              value={filters.line || ''}
              onChange={(e) => setFilters({ ...filters, line: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="">All Lines</option>
              <option value="1">Line 1</option>
              <option value="2">Line 2</option>
            </select>
          </div>
        )}

        {/* Tester Name (Sun Simulator) */}
        {showTester && (
          <div>
            <label className="block text-xs font-medium text-gray-700 mb-1">
              Tester Name
            </label>
            <input
              type="text"
              value={filters.tester || ''}
              onChange={(e) => setFilters({ ...filters, tester: e.target.value })}
              placeholder="Sun Simulator 1, Sun Simulator 2..."
              className="w-full px-3 py-2 text-sm border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
        )}

        {/* Panel Type (Sun Simulator) */}
        {showPanelType && (
          <div>
            <label className="block text-xs font-medium text-gray-700 mb-1">
              Panel Type
            </label>
            <select
              value={filters.panelType || ''}
              onChange={(e) => setFilters({ ...filters, panelType: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="">All Panel Types</option>
              {PANEL_TYPE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Within Spec (Sun Simulator) */}
        {showWithinSpec && (
          <div>
            <label className="block text-xs font-medium text-gray-700 mb-1">
              Within Spec
            </label>
            <select
              value={filters.withinSpec || ''}
              onChange={(e) => setFilters({ ...filters, withinSpec: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="">All Results</option>
              <option value="true">Within Spec Only</option>
              <option value="false">Out of Spec Only</option>
            </select>
          </div>
        )}

        {/* Action Buttons */}
        <div className="flex justify-end space-x-3 pt-4 border-t">
          <button
            type="button"
            onClick={handleReset}
            className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
          >
            Reset
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="px-4 py-2 text-sm font-medium text-white bg-blue-600 border border-transparent rounded-md hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
          >
            Export
          </button>
        </div>
      </form>
    </Modal>
  );
}

