import React, { useState, useEffect } from 'react';
import {
  PrinterIcon,
  DocumentTextIcon,
  QrCodeIcon,
  CubeIcon,
  ClockIcon,
  CheckCircleIcon,
  ExclamationTriangleIcon,
  CogIcon,
  PlayIcon,
  PauseIcon,
  TrashIcon,
  EyeIcon,
  ArrowDownTrayIcon
} from '@heroicons/react/24/outline';
import { useAuth } from '../contexts/AuthContext';

interface PrintJob {
  id: string;
  type: 'panel' | 'pallet' | 'custom';
  status: 'pending' | 'printing' | 'completed' | 'failed';
  priority: 'low' | 'medium' | 'high';
  createdAt: string;
  completedAt?: string;
  itemCount: number;
  description: string;
  printerId?: string;
  error?: string;
}

interface Printer {
  id: string;
  name: string;
  type: 'zebra' | 'network' | 'local';
  status: 'online' | 'offline' | 'error';
  location: string;
  lastSeen: string;
  capabilities: string[];
}

interface LabelTemplate {
  id: string;
  name: string;
  type: 'panel' | 'pallet' | 'custom';
  description: string;
  preview: string;
  isDefault: boolean;
}

export default function LabelPrintingManagement() {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState('dashboard');
  const [printJobs, setPrintJobs] = useState<PrintJob[]>([]);
  const [printers, setPrinters] = useState<Printer[]>([]);
  const [templates, setTemplates] = useState<LabelTemplate[]>([]);
  const [selectedJobs, setSelectedJobs] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Mock data for development
  useEffect(() => {
    const mockPrintJobs: PrintJob[] = [
      {
        id: '1',
        type: 'panel',
        status: 'completed',
        priority: 'high',
        createdAt: '2025-10-22T10:30:00Z',
        completedAt: '2025-10-22T10:31:00Z',
        itemCount: 25,
        description: 'Panel labels for MO-2025-001',
        printerId: 'zebra-1'
      },
      {
        id: '2',
        type: 'pallet',
        status: 'printing',
        priority: 'medium',
        createdAt: '2025-10-22T11:15:00Z',
        itemCount: 1,
        description: 'Pallet sheet for Pallet #P-2025-045',
        printerId: 'network-1'
      },
      {
        id: '3',
        type: 'custom',
        status: 'pending',
        priority: 'low',
        createdAt: '2025-10-22T11:45:00Z',
        itemCount: 5,
        description: 'Custom inspection labels'
      }
    ];

    const mockPrinters: Printer[] = [
      {
        id: 'zebra-1',
        name: 'Zebra ZT410 - Station 4',
        type: 'zebra',
        status: 'online',
        location: 'Station 4 - Final Inspection',
        lastSeen: '2025-10-22T11:50:00Z',
        capabilities: ['ZPL', 'thermal', '4x6']
      },
      {
        id: 'network-1',
        name: 'Network Printer - Admin Office',
        type: 'network',
        status: 'online',
        location: 'Admin Office',
        lastSeen: '2025-10-22T11:49:00Z',
        capabilities: ['PDF', 'A4', 'color']
      }
    ];

    const mockTemplates: LabelTemplate[] = [
      {
        id: '1',
        name: 'Standard Panel Label',
        type: 'panel',
        description: 'Standard panel identification label with QR code',
        preview: 'Panel Label Preview',
        isDefault: true
      },
      {
        id: '2',
        name: 'Pallet Sheet Template',
        type: 'pallet',
        description: 'Complete pallet information sheet with QR code',
        preview: 'Pallet Sheet Preview',
        isDefault: true
      },
      {
        id: '3',
        name: 'Custom Inspection Label',
        type: 'custom',
        description: 'Custom label for special inspections',
        preview: 'Custom Label Preview',
        isDefault: false
      }
    ];

    setPrintJobs(mockPrintJobs);
    setPrinters(mockPrinters);
    setTemplates(mockTemplates);
    setIsLoading(false);
  }, []);

  const handlePrintJob = (type: 'panel' | 'pallet' | 'custom') => {
    // TODO: Implement print job creation
    console.log(`Creating ${type} print job`);
  };

  const handleJobAction = (jobId: string, action: 'pause' | 'resume' | 'cancel') => {
    // TODO: Implement job actions
    console.log(`Action ${action} on job ${jobId}`);
  };

  const handleBulkAction = (action: 'pause' | 'resume' | 'cancel' | 'delete') => {
    // TODO: Implement bulk actions
    console.log(`Bulk action ${action} on jobs:`, selectedJobs);
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'completed': return 'text-green-600 bg-green-100';
      case 'printing': return 'text-blue-600 bg-blue-100';
      case 'pending': return 'text-yellow-600 bg-yellow-100';
      case 'failed': return 'text-red-600 bg-red-100';
      default: return 'text-gray-600 bg-gray-100';
    }
  };

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case 'high': return 'text-red-600 bg-red-100';
      case 'medium': return 'text-yellow-600 bg-yellow-100';
      case 'low': return 'text-green-600 bg-green-100';
      default: return 'text-gray-600 bg-gray-100';
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto"></div>
          <p className="mt-4 text-gray-600">Loading label printing management...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-white shadow">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="py-6">
            <div className="flex items-center justify-between">
              <div className="flex items-center">
                <PrinterIcon className="h-8 w-8 text-blue-600 mr-3" />
                <div>
                  <h1 className="text-2xl font-bold text-gray-900">Label Printing Management</h1>
                  <p className="text-sm text-gray-600">Manage label printing for panels and pallets</p>
                </div>
              </div>
              <div className="flex space-x-3">
                <button
                  onClick={() => handlePrintJob('panel')}
                  className="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
                >
                  <QrCodeIcon className="h-4 w-4 mr-2" />
                  Print Panel Labels
                </button>
                <button
                  onClick={() => handlePrintJob('pallet')}
                  className="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md text-white bg-green-600 hover:bg-green-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-green-500"
                >
                  <CubeIcon className="h-4 w-4 mr-2" />
                  Print Pallet Sheets
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="bg-white border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <nav className="flex space-x-8">
            {[
              { id: 'dashboard', name: 'Dashboard', icon: DocumentTextIcon },
              { id: 'jobs', name: 'Print Jobs', icon: ClockIcon },
              { id: 'printers', name: 'Printers', icon: PrinterIcon },
              { id: 'templates', name: 'Templates', icon: DocumentTextIcon },
              { id: 'settings', name: 'Settings', icon: CogIcon }
            ].map((tab) => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`py-4 px-1 border-b-2 font-medium text-sm flex items-center space-x-2 ${
                    activeTab === tab.id
                      ? 'border-blue-500 text-blue-600'
                      : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                  }`}
                >
                  <Icon className="w-5 h-5" />
                  <span>{tab.name}</span>
                </button>
              );
            })}
          </nav>
        </div>
      </div>

      {/* Main Content */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {activeTab === 'dashboard' && (
          <div className="space-y-6">
            {/* Stats Cards */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
              <div className="bg-white overflow-hidden shadow rounded-lg">
                <div className="p-5">
                  <div className="flex items-center">
                    <div className="flex-shrink-0">
                      <ClockIcon className="h-6 w-6 text-yellow-600" />
                    </div>
                    <div className="ml-5 w-0 flex-1">
                      <dl>
                        <dt className="text-sm font-medium text-gray-500 truncate">Pending Jobs</dt>
                        <dd className="text-lg font-medium text-gray-900">
                          {printJobs.filter(job => job.status === 'pending').length}
                        </dd>
                      </dl>
                    </div>
                  </div>
                </div>
              </div>

              <div className="bg-white overflow-hidden shadow rounded-lg">
                <div className="p-5">
                  <div className="flex items-center">
                    <div className="flex-shrink-0">
                      <PlayIcon className="h-6 w-6 text-blue-600" />
                    </div>
                    <div className="ml-5 w-0 flex-1">
                      <dl>
                        <dt className="text-sm font-medium text-gray-500 truncate">Printing Jobs</dt>
                        <dd className="text-lg font-medium text-gray-900">
                          {printJobs.filter(job => job.status === 'printing').length}
                        </dd>
                      </dl>
                    </div>
                  </div>
                </div>
              </div>

              <div className="bg-white overflow-hidden shadow rounded-lg">
                <div className="p-5">
                  <div className="flex items-center">
                    <div className="flex-shrink-0">
                      <CheckCircleIcon className="h-6 w-6 text-green-600" />
                    </div>
                    <div className="ml-5 w-0 flex-1">
                      <dl>
                        <dt className="text-sm font-medium text-gray-500 truncate">Completed Today</dt>
                        <dd className="text-lg font-medium text-gray-900">
                          {printJobs.filter(job => job.status === 'completed').length}
                        </dd>
                      </dl>
                    </div>
                  </div>
                </div>
              </div>

              <div className="bg-white overflow-hidden shadow rounded-lg">
                <div className="p-5">
                  <div className="flex items-center">
                    <div className="flex-shrink-0">
                      <PrinterIcon className="h-6 w-6 text-gray-600" />
                    </div>
                    <div className="ml-5 w-0 flex-1">
                      <dl>
                        <dt className="text-sm font-medium text-gray-500 truncate">Online Printers</dt>
                        <dd className="text-lg font-medium text-gray-900">
                          {printers.filter(printer => printer.status === 'online').length}
                        </dd>
                      </dl>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Recent Print Jobs */}
            <div className="bg-white shadow rounded-lg">
              <div className="px-4 py-5 sm:p-6">
                <h3 className="text-lg leading-6 font-medium text-gray-900 mb-4">Recent Print Jobs</h3>
                <div className="overflow-hidden">
                  <table className="min-w-full divide-y divide-gray-200">
                    <thead className="bg-gray-50">
                      <tr>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Job
                        </th>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Status
                        </th>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Priority
                        </th>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Items
                        </th>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Created
                        </th>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Actions
                        </th>
                      </tr>
                    </thead>
                    <tbody className="bg-white divide-y divide-gray-200">
                      {printJobs.slice(0, 5).map((job) => (
                        <tr key={job.id}>
                          <td className="px-6 py-4 whitespace-nowrap">
                            <div>
                              <div className="text-sm font-medium text-gray-900">{job.description}</div>
                              <div className="text-sm text-gray-500">ID: {job.id}</div>
                            </div>
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap">
                            <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${getStatusColor(job.status)}`}>
                              {job.status}
                            </span>
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap">
                            <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${getPriorityColor(job.priority)}`}>
                              {job.priority}
                            </span>
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                            {job.itemCount}
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                            {new Date(job.createdAt).toLocaleString()}
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-sm font-medium">
                            <div className="flex space-x-2">
                              <button className="text-blue-600 hover:text-blue-900">
                                <EyeIcon className="h-4 w-4" />
                              </button>
                              {job.status === 'printing' && (
                                <button 
                                  onClick={() => handleJobAction(job.id, 'pause')}
                                  className="text-yellow-600 hover:text-yellow-900"
                                >
                                  <PauseIcon className="h-4 w-4" />
                                </button>
                              )}
                              {job.status === 'pending' && (
                                <button 
                                  onClick={() => handleJobAction(job.id, 'resume')}
                                  className="text-green-600 hover:text-green-900"
                                >
                                  <PlayIcon className="h-4 w-4" />
                                </button>
                              )}
                              <button 
                                onClick={() => handleJobAction(job.id, 'cancel')}
                                className="text-red-600 hover:text-red-900"
                              >
                                <TrashIcon className="h-4 w-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'jobs' && (
          <div className="bg-white shadow rounded-lg">
            <div className="px-4 py-5 sm:p-6">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg leading-6 font-medium text-gray-900">Print Jobs</h3>
                <div className="flex space-x-2">
                  {selectedJobs.length > 0 && (
                    <>
                      <button
                        onClick={() => handleBulkAction('pause')}
                        className="inline-flex items-center px-3 py-2 border border-gray-300 shadow-sm text-sm leading-4 font-medium rounded-md text-gray-700 bg-white hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
                      >
                        <PauseIcon className="h-4 w-4 mr-1" />
                        Pause
                      </button>
                      <button
                        onClick={() => handleBulkAction('delete')}
                        className="inline-flex items-center px-3 py-2 border border-gray-300 shadow-sm text-sm leading-4 font-medium rounded-md text-red-700 bg-white hover:bg-red-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-red-500"
                      >
                        <TrashIcon className="h-4 w-4 mr-1" />
                        Delete
                      </button>
                    </>
                  )}
                </div>
              </div>
              {/* Print Jobs Table - Similar to dashboard but with full list */}
              <div className="text-center py-8 text-gray-500">
                Full print jobs management interface will be implemented here
              </div>
            </div>
          </div>
        )}

        {activeTab === 'printers' && (
          <div className="bg-white shadow rounded-lg">
            <div className="px-4 py-5 sm:p-6">
              <h3 className="text-lg leading-6 font-medium text-gray-900 mb-4">Printer Configuration</h3>
              <div className="text-center py-8 text-gray-500">
                Printer management interface will be implemented here
              </div>
            </div>
          </div>
        )}

        {activeTab === 'templates' && (
          <div className="bg-white shadow rounded-lg">
            <div className="px-4 py-5 sm:p-6">
              <h3 className="text-lg leading-6 font-medium text-gray-900 mb-4">Label Templates</h3>
              <div className="text-center py-8 text-gray-500">
                Template management interface will be implemented here
              </div>
            </div>
          </div>
        )}

        {activeTab === 'settings' && (
          <div className="bg-white shadow rounded-lg">
            <div className="px-4 py-5 sm:p-6">
              <h3 className="text-lg leading-6 font-medium text-gray-900 mb-4">Print Settings</h3>
              <div className="text-center py-8 text-gray-500">
                Settings interface will be implemented here
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
