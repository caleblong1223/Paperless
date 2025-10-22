/**
 * Export Schedule Manager
 * Admin dashboard for managing automated export schedules
 * Task 18.2 - Automated Export Scheduling Admin UI
 */

import React, { useState, useEffect } from 'react';
import {
  ClockIcon,
  CalendarIcon,
  EnvelopeIcon,
  PlayIcon,
  StopIcon,
  ArrowPathIcon,
  CheckCircleIcon,
  XCircleIcon,
  ExclamationTriangleIcon,
  DocumentTextIcon,
  Cog6ToothIcon
} from '@heroicons/react/24/outline';
import { Button } from '../components/ui/Button';
import { LoadingSpinner } from '../components/ui/LoadingSpinner';
import { StatusIndicator } from '../components/ui/StatusIndicator';
import { Input } from '../components/ui/Input';

interface ScheduleConfig {
  enabled: boolean;
  cronTime: string;
  formats: string[];
  emailRecipients: string[];
  includeMetrics?: boolean;
  includeCharts?: boolean;
  comprehensive?: boolean;
  isActive: boolean;
}

interface ExportHistoryEntry {
  type: string;
  timestamp: string;
  success: boolean;
  fileCount: number;
  duration?: number;
  error?: string;
}

interface ScheduleStatus {
  schedules: {
    daily: ScheduleConfig;
    weekly: ScheduleConfig;
    monthly: ScheduleConfig;
  };
  activeJobCount: number;
  lastExports: ExportHistoryEntry[];
}

export const ExportScheduleManager: React.FC = () => {
  const [status, setStatus] = useState<ScheduleStatus | null>(null);
  const [history, setHistory] = useState<ExportHistoryEntry[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isTesting, setIsTesting] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [editingRecipients, setEditingRecipients] = useState<string | null>(null);
  const [recipientEmail, setRecipientEmail] = useState('');

  // Fetch schedule status
  const fetchStatus = async () => {
    try {
      setIsLoading(true);
      setError(null);

      const response = await fetch('/api/v1/scheduled-exports/status', {
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('token')}`,
          'Content-Type': 'application/json'
        }
      });

      if (!response.ok) {
        throw new Error('Failed to fetch schedule status');
      }

      const result = await response.json();
      setStatus(result.data);
    } catch (err) {
      console.error('Failed to fetch status:', err);
      setError(err instanceof Error ? err.message : 'Failed to fetch status');
    } finally {
      setIsLoading(false);
    }
  };

  // Fetch export history
  const fetchHistory = async () => {
    try {
      const response = await fetch('/api/v1/scheduled-exports/history?limit=20', {
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('token')}`,
          'Content-Type': 'application/json'
        }
      });

      if (response.ok) {
        const result = await response.json();
        setHistory(result.data.history || []);
      }
    } catch (err) {
      console.error('Failed to fetch history:', err);
    }
  };

  // Initial load
  useEffect(() => {
    fetchStatus();
    fetchHistory();

    // Refresh every 30 seconds
    const interval = setInterval(() => {
      fetchStatus();
      fetchHistory();
    }, 30000);

    return () => clearInterval(interval);
  }, []);

  // Toggle schedule enabled/disabled
  const toggleSchedule = async (type: string, enabled: boolean) => {
    try {
      setError(null);

      const response = await fetch('/api/v1/scheduled-exports/configure', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('token')}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ type, config: { enabled } })
      });

      if (!response.ok) {
        throw new Error('Failed to update schedule');
      }

      setSuccess(`${type.charAt(0).toUpperCase() + type.slice(1)} schedule ${enabled ? 'enabled' : 'disabled'}`);
      setTimeout(() => setSuccess(null), 3000);
      await fetchStatus();
    } catch (err) {
      console.error('Failed to toggle schedule:', err);
      setError(err instanceof Error ? err.message : 'Failed to update schedule');
    }
  };

  // Test run a schedule
  const testRun = async (type: string) => {
    try {
      setIsTesting(type);
      setError(null);
      setSuccess(null);

      const response = await fetch('/api/v1/scheduled-exports/test-run', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('token')}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ type })
      });

      if (!response.ok) {
        throw new Error('Test run failed');
      }

      const result = await response.json();
      setSuccess(`Test run complete! Generated ${result.data.fileCount} file(s)`);
      setTimeout(() => setSuccess(null), 5000);
      await fetchHistory();
    } catch (err) {
      console.error('Test run failed:', err);
      setError(err instanceof Error ? err.message : 'Test run failed');
    } finally {
      setIsTesting(null);
    }
  };

  // Add email recipient
  const addRecipient = async (type: string) => {
    if (!recipientEmail || !recipientEmail.includes('@')) {
      setError('Please enter a valid email address');
      return;
    }

    try {
      const currentRecipients = status?.schedules[type as keyof typeof status.schedules]?.emailRecipients || [];
      const newRecipients = [...currentRecipients, recipientEmail];

      const response = await fetch('/api/v1/scheduled-exports/recipients', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('token')}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ type, recipients: newRecipients })
      });

      if (!response.ok) {
        throw new Error('Failed to add recipient');
      }

      setSuccess('Recipient added successfully');
      setTimeout(() => setSuccess(null), 3000);
      setRecipientEmail('');
      setEditingRecipients(null);
      await fetchStatus();
    } catch (err) {
      console.error('Failed to add recipient:', err);
      setError(err instanceof Error ? err.message : 'Failed to add recipient');
    }
  };

  // Remove email recipient
  const removeRecipient = async (type: string, emailToRemove: string) => {
    try {
      const currentRecipients = status?.schedules[type as keyof typeof status.schedules]?.emailRecipients || [];
      const newRecipients = currentRecipients.filter(email => email !== emailToRemove);

      const response = await fetch('/api/v1/scheduled-exports/recipients', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('token')}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ type, recipients: newRecipients })
      });

      if (!response.ok) {
        throw new Error('Failed to remove recipient');
      }

      setSuccess('Recipient removed');
      setTimeout(() => setSuccess(null), 3000);
      await fetchStatus();
    } catch (err) {
      console.error('Failed to remove recipient:', err);
      setError(err instanceof Error ? err.message : 'Failed to remove recipient');
    }
  };

  // Manual refresh
  const handleRefresh = () => {
    fetchStatus();
    fetchHistory();
  };

  // Format date
  const formatDate = (dateStr: string) => {
    return new Date(dateStr).toLocaleString();
  };

  // Format duration
  const formatDuration = (ms: number) => {
    if (ms < 1000) return `${ms}ms`;
    return `${(ms / 1000).toFixed(1)}s`;
  };

  // Get schedule display name
  const getScheduleName = (type: string) => {
    return type.charAt(0).toUpperCase() + type.slice(1);
  };

  // Get schedule icon
  const getScheduleIcon = (type: string) => {
    switch (type) {
      case 'daily': return <ClockIcon className="h-6 w-6" />;
      case 'weekly': return <CalendarIcon className="h-6 w-6" />;
      case 'monthly': return <DocumentTextIcon className="h-6 w-6" />;
      default: return <ClockIcon className="h-6 w-6" />;
    }
  };

  if (isLoading && !status) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-center">
          <LoadingSpinner size="lg" />
          <p className="mt-4 text-gray-600">Loading schedule configuration...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6 mb-6">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-3xl font-bold text-gray-900 mb-2">
                Export Schedule Manager
              </h1>
              <p className="text-sm text-gray-600">
                Manage automated data export schedules and email notifications
              </p>
            </div>
            <div className="flex items-center space-x-3">
              {status && (
                <div className="text-right mr-4">
                  <p className="text-xs text-gray-500">Active Schedules</p>
                  <p className="text-2xl font-bold text-blue-600">{status.activeJobCount}</p>
                </div>
              )}
              <Button
                size="sm"
                variant="secondary"
                onClick={handleRefresh}
                className="flex items-center space-x-2"
              >
                <ArrowPathIcon className="h-4 w-4" />
                <span>Refresh</span>
              </Button>
            </div>
          </div>
        </div>

        {/* Success/Error Messages */}
        {success && (
          <div className="mb-4 p-4 bg-green-50 border border-green-200 rounded-lg flex items-center space-x-2">
            <CheckCircleIcon className="h-5 w-5 text-green-600" />
            <span className="text-green-800">{success}</span>
          </div>
        )}

        {error && (
          <div className="mb-4 p-4 bg-red-50 border border-red-200 rounded-lg flex items-center space-x-2">
            <XCircleIcon className="h-5 w-5 text-red-600" />
            <span className="text-red-800">{error}</span>
          </div>
        )}

        {/* Schedule Cards */}
        {status && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-6">
            {(['daily', 'weekly', 'monthly'] as const).map((type) => {
              const schedule = status.schedules[type];
              
              return (
                <div key={type} className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
                  {/* Header */}
                  <div className="flex items-center justify-between mb-4">
                    <div className="flex items-center space-x-3">
                      <div className={`p-2 rounded-lg ${schedule.isActive ? 'bg-green-100' : 'bg-gray-100'}`}>
                        {getScheduleIcon(type)}
                      </div>
                      <div>
                        <h3 className="text-lg font-semibold text-gray-900">
                          {getScheduleName(type)} Export
                        </h3>
                        <p className="text-xs text-gray-500">{schedule.cronTime}</p>
                      </div>
                    </div>
                    <StatusIndicator
                      status={schedule.isActive ? 'success' : 'warning'}
                      size="sm"
                    >
                      {schedule.isActive ? 'Active' : 'Inactive'}
                    </StatusIndicator>
                  </div>

                  {/* Configuration */}
                  <div className="space-y-3 mb-4">
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-gray-600">Formats:</span>
                      <span className="font-medium">{schedule.formats.join(', ').toUpperCase()}</span>
                    </div>
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-gray-600">Recipients:</span>
                      <span className="font-medium">{schedule.emailRecipients.length}</span>
                    </div>
                    {schedule.includeMetrics && (
                      <div className="flex items-center justify-between text-sm">
                        <span className="text-gray-600">Metrics:</span>
                        <CheckCircleIcon className="h-4 w-4 text-green-600" />
                      </div>
                    )}
                    {schedule.includeCharts && (
                      <div className="flex items-center justify-between text-sm">
                        <span className="text-gray-600">Charts:</span>
                        <CheckCircleIcon className="h-4 w-4 text-green-600" />
                      </div>
                    )}
                  </div>

                  {/* Recipients */}
                  {schedule.emailRecipients.length > 0 && (
                    <div className="mb-4 p-3 bg-gray-50 rounded-lg">
                      <p className="text-xs font-medium text-gray-700 mb-2">Email Recipients:</p>
                      <div className="space-y-1">
                        {schedule.emailRecipients.map((email, index) => (
                          <div key={index} className="flex items-center justify-between text-xs">
                            <span className="text-gray-600">{email}</span>
                            <button
                              onClick={() => removeRecipient(type, email)}
                              className="text-red-600 hover:text-red-800"
                            >
                              ✕
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Add Recipient Form */}
                  {editingRecipients === type && (
                    <div className="mb-4 p-3 bg-blue-50 rounded-lg">
                      <div className="flex space-x-2">
                        <Input
                          type="email"
                          placeholder="email@example.com"
                          value={recipientEmail}
                          onChange={(e) => setRecipientEmail(e.target.value)}
                          className="flex-1"
                        />
                        <Button
                          size="sm"
                          onClick={() => addRecipient(type)}
                        >
                          Add
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => {
                            setEditingRecipients(null);
                            setRecipientEmail('');
                          }}
                        >
                          Cancel
                        </Button>
                      </div>
                    </div>
                  )}

                  {/* Actions */}
                  <div className="space-y-2">
                    <Button
                      size="sm"
                      variant={schedule.enabled ? "secondary" : "primary"}
                      onClick={() => toggleSchedule(type, !schedule.enabled)}
                      className="w-full flex items-center justify-center space-x-2"
                    >
                      {schedule.enabled ? (
                        <>
                          <StopIcon className="h-4 w-4" />
                          <span>Disable Schedule</span>
                        </>
                      ) : (
                        <>
                          <PlayIcon className="h-4 w-4" />
                          <span>Enable Schedule</span>
                        </>
                      )}
                    </Button>

                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => testRun(type)}
                      disabled={isTesting === type}
                      className="w-full flex items-center justify-center space-x-2"
                    >
                      {isTesting === type ? (
                        <>
                          <LoadingSpinner size="sm" />
                          <span>Running Test...</span>
                        </>
                      ) : (
                        <>
                          <PlayIcon className="h-4 w-4" />
                          <span>Test Run Now</span>
                        </>
                      )}
                    </Button>

                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setEditingRecipients(editingRecipients === type ? null : type)}
                      className="w-full flex items-center justify-center space-x-2"
                    >
                      <EnvelopeIcon className="h-4 w-4" />
                      <span>Manage Recipients</span>
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Export History */}
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
          <h2 className="text-xl font-semibold text-gray-900 mb-4 flex items-center space-x-2">
            <DocumentTextIcon className="h-5 w-5" />
            <span>Export History</span>
          </h2>

          {history.length === 0 ? (
            <div className="text-center py-12 text-gray-500">
              <DocumentTextIcon className="h-12 w-12 mx-auto mb-3 text-gray-300" />
              <p>No export history yet</p>
              <p className="text-sm mt-1">Run a test export to see results here</p>
            </div>
          ) : (
            <div className="space-y-3">
              {history.map((entry, index) => (
                <div
                  key={index}
                  className={`p-4 rounded-lg border ${
                    entry.success
                      ? 'bg-green-50 border-green-200'
                      : 'bg-red-50 border-red-200'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center space-x-3">
                      {entry.success ? (
                        <CheckCircleIcon className="h-5 w-5 text-green-600" />
                      ) : (
                        <XCircleIcon className="h-5 w-5 text-red-600" />
                      )}
                      <div>
                        <p className="font-medium text-gray-900">
                          {getScheduleName(entry.type)} Export
                        </p>
                        <p className="text-xs text-gray-500">
                          {formatDate(entry.timestamp)}
                        </p>
                      </div>
                    </div>
                    <div className="text-right">
                      {entry.success ? (
                        <>
                          <p className="text-sm font-medium text-green-700">
                            {entry.fileCount} file(s)
                          </p>
                          {entry.duration && (
                            <p className="text-xs text-green-600">
                              {formatDuration(entry.duration)}
                            </p>
                          )}
                        </>
                      ) : (
                        <p className="text-sm font-medium text-red-700">
                          {entry.error || 'Failed'}
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Info Panel */}
        <div className="mt-6 bg-blue-50 border border-blue-200 rounded-lg p-4">
          <div className="flex items-start space-x-2">
            <ExclamationTriangleIcon className="h-5 w-5 text-blue-600 mt-0.5" />
            <div className="flex-1">
              <h4 className="text-sm font-medium text-blue-900">Scheduled Export Information</h4>
              <ul className="mt-2 text-sm text-blue-800 space-y-1">
                <li><strong>Daily:</strong> Exports previous day's data every morning at 2 AM (CSV + XLSX)</li>
                <li><strong>Weekly:</strong> Generates comprehensive report every Sunday at midnight (XLSX + PDF)</li>
                <li><strong>Monthly:</strong> Creates full month report on the last day of each month (XLSX + PDF)</li>
                <li><strong>Email:</strong> Reports are automatically emailed to configured recipients with file attachments</li>
                <li><strong>Test Run:</strong> Use "Test Run Now" to generate exports immediately for testing</li>
              </ul>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ExportScheduleManager;

