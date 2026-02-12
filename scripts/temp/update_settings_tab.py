from pathlib import Path

path = Path('frontend/src/components/SecurityDashboard.tsx')
text = path.read_text()
marker = "const SettingsTab = () => {"
start = text.index(marker)
brace_count = 0
end = None
for idx in range(start, len(text)):
    ch = text[idx]
    if ch == '{':
        brace_count += 1
    elif ch == '}':
        brace_count -= 1
        if brace_count == 0:
            end = idx + 1
            if end < len(text) and text[end] == ';':
                end += 1
            break
if end is None:
    raise RuntimeError('Unable to locate SettingsTab block end')
new_block = '''  const SettingsTab = () => {
    const [localSettings, setLocalSettings] = useState<DashboardSettingsState>(dashboardSettings);
    const [localPermissions, setLocalPermissions] = useState(userPermissions);

    useEffect(() => {
      setLocalSettings(dashboardSettings);
    }, [dashboardSettings]);

    useEffect(() => {
      setLocalPermissions(userPermissions);
    }, [userPermissions]);

    const handlePermissionChange = (permission: keyof typeof userPermissions, value: boolean) => {
      setLocalPermissions(prev => ({ ...prev, [permission]: value }));
    };

    const handleThresholdChange = (severity: keyof DashboardSettingsState['alertThresholds'], value: number) => {
      setLocalSettings(prev => ({
        ...prev,
        alertThresholds: { ...prev.alertThresholds, [severity]: value }
      }));
    };

    const handleComplianceChange = (framework: keyof DashboardSettingsState['complianceSchedule'], value: number) => {
      setLocalSettings(prev => ({
        ...prev,
        complianceSchedule: { ...prev.complianceSchedule, [framework]: value }
      }));
    };

    const saveSettings = async () => {
      setDashboardSettings(localSettings);
      setUserPermissions(localPermissions);

      setDashboardConfig(prev => {
        const baseConfig: DashboardConfig = prev ?? {
          refreshInterval: localSettings.updateFrequency,
          updateFrequency: localSettings.updateFrequency,
          autoRefresh: true,
          notifications: true,
          alertThresholds: {
            critical: localSettings.alertThresholds.critical,
            warning: localSettings.alertThresholds.warning,
            error: localSettings.alertThresholds.error
          },
          complianceSchedule: localSettings.complianceSchedule,
          displayOptions: {
            showTimestamps: true,
            showSourceIPs: true,
            showUserDetails: true,
            compactMode: false
          }
        };

        return {
          ...baseConfig,
          refreshInterval: localSettings.updateFrequency,
          updateFrequency: localSettings.updateFrequency,
          alertThresholds: {
            ...baseConfig.alertThresholds,
            critical: localSettings.alertThresholds.critical,
            warning: localSettings.alertThresholds.warning,
            error: localSettings.alertThresholds.error
          },
          complianceSchedule: localSettings.complianceSchedule
        };
      });

      alertService.updateThresholds({
        critical: localSettings.alertThresholds.critical,
        high: localSettings.alertThresholds.warning,
        medium: localSettings.alertThresholds.error,
        low: alertService.getConfig().thresholds.low
      });

      try {
        await securityDashboardService.updateDashboardConfig({
          updateFrequency: localSettings.updateFrequency,
          refreshInterval: localSettings.updateFrequency,
          alertThresholds: localSettings.alertThresholds,
          complianceSchedule: localSettings.complianceSchedule
        });
      } catch (error) {
        console.warn('Failed to persist dashboard settings:', error);
      }
    };

    return (
      <div className="space-y-6">
        <div className="bg-white rounded-lg shadow p-6">
          <h3 className="text-lg font-medium text-gray-900 mb-4">Security Dashboard Settings</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Update Frequency (minutes)</label>
              <input
                type="number"
                min="1"
                value={localSettings.updateFrequency}
                onChange={(e) => setLocalSettings(prev => ({
                  ...prev,
                  updateFrequency: Number(e.target.value)
                }))}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <p className="text-xs text-gray-500 mt-1">
                Determines how often the dashboard refreshes its data automatically.
              </p>
            </div>
            <div className="bg-gray-50 rounded-lg p-4">
              <p className="text-sm font-medium text-gray-900">Live Data Refresh</p>
              <p className="text-sm text-gray-600">
                Auto refresh is currently{' '}
                <span className="font-semibold">{dashboardConfig?.autoRefresh ? 'enabled' : 'disabled'}</span>.
              </p>
              <p className="text-xs text-gray-500 mt-2">
                Managed centrally to ensure consistent monitoring cadence.
              </p>
            </div>
          </div>
        </div>

        <PermissionGate permission="users:view">
          <div className="bg-white rounded-lg shadow p-6">
            <h3 className="text-lg font-medium text-gray-900 mb-4">User Role Management</h3>
            <UserRoleSelector 
              showCurrentRole={true}
              allowRoleChange={hasPermission('users:manage')}
              className="max-w-md"
            />
          </div>
        </PermissionGate>

        <PermissionGate permission="alerts:configure">
          <div className="bg-white rounded-lg shadow p-6">
            <h3 className="text-lg font-medium text-gray-900 mb-4">Alert Thresholds</h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Critical Events Threshold
                </label>
                <input
                  type="number"
                  min="0"
                  value={localSettings.alertThresholds.critical}
                  onChange={(e) => handleThresholdChange('critical', Number(e.target.value))}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Warning Events Threshold
                </label>
                <input
                  type="number"
                  min="0"
                  value={localSettings.alertThresholds.warning}
                  onChange={(e) => handleThresholdChange('warning', Number(e.target.value))}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Error Events Threshold
                </label>
                <input
                  type="number"
                  min="0"
                  value={localSettings.alertThresholds.error}
                  onChange={(e) => handleThresholdChange('error', Number(e.target.value))}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>
          </div>
        </PermissionGate>

        <div className="bg-white rounded-lg shadow p-6">
          <h3 className="text-lg font-medium text-gray-900 mb-4">Compliance Assessment Schedule</h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {(['isa99', 'nist', 'gdpr'] as Array<keyof DashboardSettingsState['complianceSchedule']>).map(key => (
              <div key={key}>
                <label className="block text-sm font-medium text-gray-700 mb-2 uppercase">
                  {key}
                </label>
                <div className="flex items-center space-x-2">
                  <input
                    type="number"
                    min="1"
                    value={localSettings.complianceSchedule[key]}
                    onChange={(e) => handleComplianceChange(key, Number(e.target.value))}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                  <span className="text-sm text-gray-600">days</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white rounded-lg shadow p-6">
          <h3 className="text-lg font-medium text-gray-900 mb-4">User Permissions</h3>
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <label className="text-sm font-medium text-gray-700">Acknowledge Alerts</label>
                <p className="text-xs text-gray-500">Allow user to acknowledge security alerts</p>
              </div>
              <input
                type="checkbox"
                checked={localPermissions.canAcknowledgeAlerts}
                onChange={(e) => handlePermissionChange('canAcknowledgeAlerts', e.target.checked)}
                className="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded"
              />
            </div>
            <div className="flex items-center justify-between">
              <div>
                <label className="text-sm font-medium text-gray-700">Resolve Alerts</label>
                <p className="text-xs text-gray-500">Allow user to resolve security alerts</p>
              </div>
              <input
                type="checkbox"
                checked={localPermissions.canResolveAlerts}
                onChange={(e) => handlePermissionChange('canResolveAlerts', e.target.checked)}
                className="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded"
              />
            </div>
            <div className="flex items-center justify-between">
              <div>
                <label className="text-sm font-medium text-gray-700">Configure Thresholds</label>
                <p className="text-xs text-gray-500">Allow user to modify alert thresholds</p>
              </div>
              <input
                type="checkbox"
                checked={localPermissions.canConfigureThresholds}
                onChange={(e) => handlePermissionChange('canConfigureThresholds', e.target.checked)}
                className="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded"
              />
            </div>
            <div className="flex items-center justify-between">
              <div>
                <label className="text-sm font-medium text-gray-700">View All Data</label>
                <p className="text-xs text-gray-500">Allow user to view all security data</p>
              </div>
              <input
                type="checkbox"
                checked={localPermissions.canViewAllData}
                onChange={(e) => handlePermissionChange('canViewAllData', e.target.checked)}
                className="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded"
              />
            </div>
            <div className="flex items-center justify-between">
              <div>
                <label className="text-sm font-medium text-gray-700">Export Data</label>
                <p className="text-xs text-gray-500">Allow user to export security data</p>
              </div>
              <input
                type="checkbox"
                checked={localPermissions.canExportData}
                onChange={(e) => handlePermissionChange('canExportData', e.target.checked)}
                className="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded"
              />
            </div>
          </div>
        </div>

        <div className="border-t pt-6">
          <h4 className="text-sm font-medium text-gray-900 mb-4">Test Alert Generation</h4>
          <div className="grid grid-cols-2 gap-3">
            <button
              onClick={() => securityDashboardService.testAlertGeneration('auth-failure', 'high')}
              className="px-3 py-2 bg-red-100 text-red-700 rounded-md hover:bg-red-200 transition-colors text-sm"
            >
              Test Auth Failure
            </button>
            <button
              onClick={() => securityDashboardService.testAlertGeneration('equipment-failure', 'critical')}
              className="px-3 py-2 bg-orange-100 text-orange-700 rounded-md hover-bg-orange-200 transition-colors text-sm"
            >
              Test Equipment Failure
            </button>
            <button
              onClick={() => securityDashboardService.testAlertGeneration('threat-detected', 'critical')}
              className="px-3 py-2 bg-purple-100 text-purple-700 rounded-md hover:bg-purple-200 transition-colors text-sm"
            >
              Test Threat Detection
            </button>
            <button
              onClick={() => securityDashboardService.testAlertGeneration('compliance-violation', 'high')}
              className="px-3 py-2 bg-yellow-100 text-yellow-700 rounded-md hover:bg-yellow-200 transition-colors text-sm"
            >
              Test Compliance Violation
            </button>
          </div>
          <p className="text-xs text-gray-500 mt-2">
            These buttons simulate security incidents to test the alert generation system.
          </p>
        </div>

        <div className="flex justify-end mt-6">
          <button
            onClick={saveSettings}
            className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            Save Settings
          </button>
        </div>
      </div>
    );
  };
'''
path.write_text(text[:start] + new_block + text[end:])
