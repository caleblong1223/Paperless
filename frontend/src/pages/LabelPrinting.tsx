import { useState, useEffect, useRef } from 'react';
import { 
  PrinterIcon, 
  DocumentArrowUpIcon, 
  QrCodeIcon, 
  EyeIcon,
  XMarkIcon,
  PencilIcon,
  TrashIcon,
  CheckCircleIcon,
  XCircleIcon,
  DocumentTextIcon,
  FolderIcon,
  ClockIcon
} from '@heroicons/react/24/outline';
import { Card, CardHeader, CardContent } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Select } from '../components/ui/Select';
import { Input } from '../components/ui/Input';
import { Modal } from '../components/ui/Modal';
import { LoadingSpinner } from '../components/ui/LoadingSpinner';
import { useToast } from '../components/ui/ToastProvider';
import { labelPrintingApi } from '../services/labelPrintingApi';
import type { PrintJob, TemplatePreviewResponse } from '../services/labelPrintingApi';
import apiClient from '../services/apiClient';
import { PANEL_TYPE_OPTIONS, getInternalValue, getDisplayValue } from '../utils/panelTypeMapping';
import { requestDeduplication } from '../utils/requestDeduplication';

interface ActiveJob {
  id: string;
  description: string;
  type: 'panel';
  startTime: number;
}

interface PanelInfo {
  barcode: string;
  id: number;
  panelType?: string;
  moNumber?: string;
  status?: string;
}

export default function LabelPrinting() {
  const { showSuccess, showError, showInfo } = useToast();
  
  const [printers, setPrinters] = useState<any[]>([]);
  const [templates, setTemplates] = useState<any[]>([]);
  const [manufacturingOrders, setManufacturingOrders] = useState<any[]>([]);
  const [orderPallets, setOrderPallets] = useState<any[]>([]);
  
  // Selections
  const [selectedPrinter, setSelectedPrinter] = useState('');
  const [selectedTemplate, setSelectedTemplate] = useState('');
  const [selectedOrder, setSelectedOrder] = useState('');
  
  // Load last used printer from localStorage
  useEffect(() => {
    const lastPrinter = localStorage.getItem('labelPrinting_lastPrinter');
    if (lastPrinter && printers.some(p => p.id === lastPrinter)) {
      // Cached printer exists in current list - use it
      setSelectedPrinter(lastPrinter);
    } else if (lastPrinter && !printers.some(p => p.id === lastPrinter)) {
      // Cached printer no longer exists - clear cache and select first available
      console.warn(`Cached printer "${lastPrinter}" no longer available, clearing cache`);
      localStorage.removeItem('labelPrinting_lastPrinter');
      if (printers.length > 0) {
        setSelectedPrinter(printers[0].id);
      }
    } else if (printers.length > 0) {
      // No cached printer - select first available
      setSelectedPrinter(printers[0].id);
    }
  }, [printers]);
  
  // Save printer selection to localStorage
  useEffect(() => {
    if (selectedPrinter) {
      localStorage.setItem('labelPrinting_lastPrinter', selectedPrinter);
    }
  }, [selectedPrinter]);
  
  // Single print
  const [panelId, setPanelId] = useState('');
  const [panelInfo, setPanelInfo] = useState<PanelInfo | null>(null);
  const [validatingPanel, setValidatingPanel] = useState(false);
  const [copies, setCopies] = useState(1);
  
  // TODO: REMOVE AFTER TESTING - Direct print mode (Testing Feature)
  const [useDirectPrint, setUseDirectPrint] = useState(false);
  
  // File upload
  const [uploading, setUploading] = useState(false);
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const uploadInputRef = useRef<HTMLInputElement | null>(null);
  
  // Tabs
  const [activeTab, setActiveTab] = useState<'print' | 'templates' | 'jobs'>('print');
  
  // Print Jobs state
  const [printJobs, setPrintJobs] = useState<PrintJob[]>([]);
  const [loadingJobs, setLoadingJobs] = useState(false);
  const [retryingJobId, setRetryingJobId] = useState<string | null>(null);
  
  // Modals
  const [showPreviewModal, setShowPreviewModal] = useState(false);
  const [showMappingModal, setShowMappingModal] = useState(false);
  const [showBatchModal, setShowBatchModal] = useState(false);
  const [showTestPrintModal, setShowTestPrintModal] = useState(false);
  const [showTemplateViewModal, setShowTemplateViewModal] = useState(false);
  const [showTemplateEditModal, setShowTemplateEditModal] = useState(false);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewData, setPreviewData] = useState<TemplatePreviewResponse | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  
  // Template management
  const [viewingTemplate, setViewingTemplate] = useState<any>(null);
  const [templatePreviewLoading, setTemplatePreviewLoading] = useState(false);
  const [templatePreviewData, setTemplatePreviewData] = useState<any>(null);
  const [templatePreviewError, setTemplatePreviewError] = useState<string | null>(null);
  const [editingTemplate, setEditingTemplate] = useState<any>(null);
  const [editingTemplateName, setEditingTemplateName] = useState('');
  const [editingZPL, setEditingZPL] = useState('');
  const [editingVariableMappings, setEditingVariableMappings] = useState<Record<string, string>>({});
  const [savingTemplate, setSavingTemplate] = useState(false);
  
  // Batch printing
  const [batchMode, setBatchMode] = useState<'pallets' | 'scanned' | 'manufacturing-order'>('manufacturing-order');
  const [selectedPallets, setSelectedPallets] = useState<number[]>([]);
  const [scannedPanels, setScannedPanels] = useState<string[]>([]);
  const [currentScanInput, setCurrentScanInput] = useState('');
  const [selectedMOForBatch, setSelectedMOForBatch] = useState<string>('');

  // Manufacturing order pagination
  const [moPage, setMoPage] = useState(1);
  const [moPageSize] = useState(10);
  const [moTotal, setMoTotal] = useState(0);
  const [moLoading, setMoLoading] = useState(false);
  const [testingPrinter, setTestingPrinter] = useState(false);
  
  // Variable mapping
  const [extractedVariables, setExtractedVariables] = useState<any[]>([]);
  const [variableMappings, setVariableMappings] = useState<Record<string, string>>({});
  const [systemFields, setSystemFields] = useState<Record<string, string>>({});
  const [selectedPanelType, setSelectedPanelType] = useState<string>('');
  const [pendingTemplateImport, setPendingTemplateImport] = useState<{
    name: string;
    zpl_content: string;
    variables: any[];
  } | null>(null);
  
  // Active jobs tracking for status polling
  const [activeJobs, setActiveJobs] = useState<Map<string, ActiveJob>>(new Map());
  const pollingIntervals = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  
  // Request deduplication handles preventing duplicate calls across mounts
  
  // Load data
  useEffect(() => {
    // Check if user is authenticated
    const authUser = localStorage.getItem('auth_user');
    if (!authUser) {
      console.log('[LabelPrinting] No authenticated user, skipping data load');
      return;
    }
    
    // Always load if templates array is empty (fresh page load or after logout)
    const hasTemplates = templates.length > 0;
    
    // If templates are empty, always load (handles case where user logged out and back in)
    if (!hasTemplates) {
      console.log('[LabelPrinting] Templates empty, loading initial data');
    }
    
    // Request deduplication will prevent duplicate calls during React StrictMode remounts
    loadPrinters();
    // Stagger template load slightly to reduce simultaneous requests
    setTimeout(() => {
      loadTemplates();
      // Manufacturing orders are now loaded with pagination when the batch modal opens
    }, 50);
    
    // Cleanup polling on unmount
    return () => {
      pollingIntervals.current.forEach(interval => clearInterval(interval));
      pollingIntervals.current.clear();
    };
  }, []);
  
  useEffect(() => {
    if (selectedOrder) {
      loadOrderPallets(Number(selectedOrder));
    }
  }, [selectedOrder]);

  // Load manufacturing orders with pagination
  useEffect(() => {
    loadManufacturingOrders(moPage, moPageSize);
  }, [moPage, moPageSize]);

  // Load manufacturing orders when switching to manufacturing-order mode
  useEffect(() => {
    if (showBatchModal && batchMode === 'manufacturing-order' && manufacturingOrders.length === 0) {
      loadManufacturingOrders(1, moPageSize);
    }
  }, [showBatchModal, batchMode]);
  
  // Load jobs when switching to the jobs tab
  useEffect(() => {
    if (activeTab === 'jobs') {
      loadTodayJobs();
    }
  }, [activeTab]);
  
  const loadPrinters = async () => {
    try {
      const data = await requestDeduplication.execute(
        'label_printing_printers',
        () => labelPrintingApi.getPrinters(),
        { ttl: 5000 } // 5 second deduplication window
      );
      setPrinters(data);
      if (data.length > 0) {
        setSelectedPrinter(data[0].id);
      }
    } catch (error: any) {
      console.error('Failed to load printers', error);
      // Don't show error for rate limiting - it will be handled by retry logic
      if (error?.status !== 429 && error?.response?.status !== 429) {
        showError('Failed to load printers');
      }
    }
  };
  
  const loadTemplates = async () => {
    try {
      const data = await requestDeduplication.execute(
        'label_printing_templates',
        () => labelPrintingApi.getTemplates(),
        { ttl: 5000 } // 5 second deduplication window
      );
      console.log('[loadTemplates] Loaded templates', { count: data.length, templates: data.map(t => ({ id: t.id, name: t.name, is_active: t.is_active })) });
      setTemplates(data.filter(t => t.is_active));
      if (data.length > 0 && !selectedTemplate) {
        const defaultTemplate = data.find(t => t.is_default) || data[0];
        setSelectedTemplate(String(defaultTemplate.id));
      }
    } catch (error: any) {
      console.error('[loadTemplates] Failed to load templates', {
        error: error?.message,
        status: error?.status || error?.response?.status,
        currentTemplatesCount: templates.length
      });
      
      // Don't clear templates on error - preserve existing state
      // Only show error for non-rate-limiting errors
      if (error?.status !== 429 && error?.response?.status !== 429) {
        showError('Failed to load templates. Please refresh the page.');
      } else {
        console.warn('[loadTemplates] Rate limited, templates not refreshed but existing templates preserved');
      }
    }
  };
  
  const loadManufacturingOrders = async (page: number = 1, pageSize: number = 10) => {
    try {
      setMoLoading(true);
      const data = await requestDeduplication.execute(
        `label_printing_manufacturing_orders_page_${page}_${pageSize}`,
        () => labelPrintingApi.getManufacturingOrders({
          status: 'ACTIVE',
          limit: pageSize.toString(),
          offset: ((page - 1) * pageSize).toString(),
          order_by: 'created_at',
          order_direction: 'DESC'
        }),
        { ttl: 5000 } // 5 second deduplication window
      );

      // If we have more than 10 total orders, use pagination
      if (page === 1 && data.length === pageSize) {
        // Check if there are more by trying to load one more
        try {
          const checkMore = await labelPrintingApi.getManufacturingOrders({
            status: 'ACTIVE',
            limit: '1',
            offset: pageSize.toString(),
            order_by: 'created_at',
            order_direction: 'DESC'
          });
          setMoTotal(data.length + (checkMore.length > 0 ? checkMore.length : 0));
        } catch {
          setMoTotal(data.length);
        }
      } else if (page === 1) {
        setMoTotal(data.length);
      }

      setManufacturingOrders(data);
    } catch (error: any) {
      console.error('Failed to load orders', error);
      // Don't show error for rate limiting - it will be handled by retry logic
      if (error?.status !== 429 && error?.response?.status !== 429) {
        showError('Failed to load orders');
      }
    } finally {
      setMoLoading(false);
    }
  };
  
  const loadOrderPallets = async (orderId: number) => {
    try {
      const { pallets } = await labelPrintingApi.getPalletsForManufacturingOrder(orderId);
      setOrderPallets(pallets);
    } catch (error) {
      console.error('Failed to load pallets', error);
      showError('Failed to load pallets');
    }
  };
  
  const loadTodayJobs = async () => {
    try {
      setLoadingJobs(true);
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const todayStart = today.toISOString();
      
      const tomorrow = new Date(today);
      tomorrow.setDate(tomorrow.getDate() + 1);
      const todayEnd = tomorrow.toISOString();
      
      const response = await labelPrintingApi.getPrintJobs({
        startDate: todayStart,
        endDate: todayEnd,
        limit: 100,
        order: 'desc'
      });
      
      setPrintJobs(response.data || []);
    } catch (error: any) {
      console.error('Failed to load print jobs:', error);
      showError('Failed to load print jobs: ' + (error?.message || 'Unknown error'));
    } finally {
      setLoadingJobs(false);
    }
  };
  
  const handleRetryJob = async (job: PrintJob) => {
    try {
      setRetryingJobId(job.id);
      
      // Resubmit the job with the same data
      const newJob = await labelPrintingApi.addPrintJob({
        type: job.type,
        printerId: job.printerId,
        priority: job.priority,
        data: {
          ...job.data,
          description: `Retry of ${job.id}`
        },
        template: job.template || undefined
      });
      
      showSuccess('Print job retried successfully', `New job ID: ${newJob.id}`);
      
      // Reload today's jobs to show the new retry
      await loadTodayJobs();
    } catch (error: any) {
      console.error('Failed to retry print job:', error);
      showError('Failed to retry print job: ' + (error?.message || 'Unknown error'));
    } finally {
      setRetryingJobId(null);
    }
  };
  
  // Validate panel ID
  const validatePanelId = async (barcode: string) => {
    if (!barcode || barcode.trim() === '') {
      setPanelInfo(null);
      return;
    }
    
    setValidatingPanel(true);
    try {
      // Convert to uppercase for case-insensitive lookup
      const normalizedBarcode = barcode.trim().toUpperCase();
      const panel = await labelPrintingApi.getPanelByBarcode(normalizedBarcode);
      setPanelInfo({
        barcode: panel.barcode,
        id: panel.id,
        panelType: panel.panel_type,
        moNumber: panel.mo_order_number || (panel.mo_id ? `MO-${panel.mo_id}` : undefined),
        status: panel.status
      });
      
      // Auto-select template from MO if available
      if (panel.mo_default_template_id) {
        setSelectedTemplate(String(panel.mo_default_template_id));
      } else if (panel.panel_type) {
        // Fallback: try to find a template matching the panel type
        const matchingTemplate = templates.find(t => 
          t.panel_type === panel.panel_type && t.is_active
        );
        if (matchingTemplate) {
          setSelectedTemplate(String(matchingTemplate.id));
        }
      }
    } catch (error: any) {
      setPanelInfo(null);
      if (error?.code !== 'PANEL_NOT_FOUND') {
        showError(error?.message || 'Failed to validate panel');
      }
    } finally {
      setValidatingPanel(false);
    }
  };
  
  useEffect(() => {
    const timeoutId = setTimeout(() => {
      if (panelId) {
        validatePanelId(panelId);
      } else {
        setPanelInfo(null);
      }
    }, 500);
    
    return () => clearTimeout(timeoutId);
  }, [panelId]);
  
  // Poll print job status
  const pollJobStatus = (jobId: string, jobInfo: ActiveJob) => {
    // Clear any existing interval for this job
    if (pollingIntervals.current.has(jobId)) {
      clearInterval(pollingIntervals.current.get(jobId)!);
    }
    
    const pollInterval = setInterval(async () => {
      try {
        const job = await labelPrintingApi.getPrintJob(jobId);
        
        if (job.status === 'completed') {
          clearInterval(pollInterval);
          pollingIntervals.current.delete(jobId);
          setActiveJobs(prev => {
            const next = new Map(prev);
            next.delete(jobId);
            return next;
          });
          
          showSuccess(
            `Print job completed successfully`,
            'Panel label printed'
          );
        } else if (job.status === 'failed') {
          clearInterval(pollInterval);
          pollingIntervals.current.delete(jobId);
          setActiveJobs(prev => {
            const next = new Map(prev);
            next.delete(jobId);
            return next;
          });
          
          const errorMsg = job.error || 'Unknown error occurred';
          showError(
            `Print job failed: ${errorMsg}`,
            'Panel label print failed'
          );
        } else if (job.status === 'cancelled') {
          clearInterval(pollInterval);
          pollingIntervals.current.delete(jobId);
          setActiveJobs(prev => {
            const next = new Map(prev);
            next.delete(jobId);
            return next;
          });
          
          showInfo('Print job was cancelled');
        }
        
        // Stop polling after 5 minutes to prevent infinite polling
        const elapsed = Date.now() - jobInfo.startTime;
        if (elapsed > 5 * 60 * 1000) {
          clearInterval(pollInterval);
          pollingIntervals.current.delete(jobId);
          setActiveJobs(prev => {
            const next = new Map(prev);
            next.delete(jobId);
            return next;
          });
          showError('Print job status check timed out. Please check manually.');
        }
      } catch (error) {
        console.error('Failed to poll job status', error);
        // Don't clear interval on error, keep trying
      }
    }, 2000); // Poll every 2 seconds
    
    pollingIntervals.current.set(jobId, pollInterval);
  };
  
  // Test print
  const handleTestPrint = async () => {
    if (!selectedPrinter) {
      showError('Please select a printer first');
      return;
    }
    
    setTestingPrinter(true);
    try {
      const result = await labelPrintingApi.testPrint(selectedPrinter);
      if (result.success) {
        showSuccess('Test print sent successfully', 'Check your printer');
        setShowTestPrintModal(false);
      } else {
        showError(result.message || 'Test print failed');
      }
    } catch (error: any) {
      showError(error?.message || 'Failed to send test print');
    } finally {
      setTestingPrinter(false);
    }
  };
  
  // Template management
  const handleDeleteTemplate = async (templateId: string) => {
    // Find the template to show its name in confirmation
    const templateToDelete = templates.find(t => String(t.id) === templateId);
    const templateName = templateToDelete?.name || 'this template';
    
    console.log('[handleDeleteTemplate] Deleting template', {
      templateId,
      templateName,
      allTemplates: templates.map(t => ({ id: t.id, name: t.name }))
    });
    
    if (!confirm(`Are you sure you want to delete "${templateName}"?\n\nTemplate ID: ${templateId}\n\nThis action cannot be undone.`)) {
      return;
    }
    
    try {
      console.log('[handleDeleteTemplate] Calling API to delete', { templateId });
      const result = await labelPrintingApi.deleteTemplate(templateId);
      console.log('[handleDeleteTemplate] Delete successful', { result });
      
      // Optimistically update the templates list by removing the deleted template
      // This prevents the UI from showing empty state if reload fails
      setTemplates(prevTemplates => {
        const updated = prevTemplates.filter(t => String(t.id) !== templateId);
        console.log('[handleDeleteTemplate] Updated templates list', {
          before: prevTemplates.length,
          after: updated.length,
          deletedId: templateId
        });
        return updated;
      });
      
      if (selectedTemplate === templateId) {
        setSelectedTemplate('');
      }
      
      showSuccess(`Template "${templateName}" deleted successfully`);
      
      // Try to reload templates in the background, but don't wait for it
      // If it fails, we've already updated the UI optimistically
      loadTemplates().catch(err => {
        console.warn('[handleDeleteTemplate] Background reload failed, but UI already updated', err);
      });
    } catch (error: any) {
      console.error('[handleDeleteTemplate] Delete failed', {
        templateId,
        templateName,
        error: error?.message,
        errorData: error?.data
      });
      showError(error?.message || 'Failed to delete template');
    }
  };
  
  const handleViewTemplate = async (templateId: string) => {
    try {
      const template = await labelPrintingApi.getTemplateById(templateId);
      setViewingTemplate(template);
      setTemplatePreviewData(null);
      setTemplatePreviewError(null);
      setShowTemplateViewModal(true);
    } catch (error: any) {
      showError(error?.message || 'Failed to load template');
    }
  };

  const handleGenerateTemplatePreview = async () => {
    console.log('[handleGenerateTemplatePreview] Called', {
      viewingTemplate: !!viewingTemplate,
      templateId: viewingTemplate?.id,
      templateName: viewingTemplate?.name,
      hasZplContent: !!viewingTemplate?.current_version?.zpl_content,
      previewLoading: templatePreviewLoading
    });
    
    if (!viewingTemplate) {
      console.warn('[handleGenerateTemplatePreview] No viewingTemplate, returning early');
      return;
    }
    
    setTemplatePreviewLoading(true);
    setTemplatePreviewError(null);
    
    try {
      // Generate preview with sample panel data
      const sampleData: Record<string, any> = {
        panel_barcode: 'CRS25WT72M09487',
        panel_serial: 'CRS25WT72M09487',
        panel_type: viewingTemplate.panel_type || '220M6',
        mo_number: 'MO-2024-001',
        manufacturing_date: new Date().toLocaleDateString(),
        line_number: '1'
      };
      
      // Map template variables to sample data
      if (viewingTemplate.variables) {
        viewingTemplate.variables.forEach((variable: any) => {
          const varName = variable.variable_name.toLowerCase();
          if (varName.includes('barcode') || varName.includes('serial')) {
            sampleData[variable.variable_name] = 'CRS25WT72M09487';
          } else if (varName.includes('type')) {
            sampleData[variable.variable_name] = viewingTemplate.panel_type || '220M6';
          } else if (varName.includes('mo') || varName.includes('order')) {
            sampleData[variable.variable_name] = 'MO-2024-001';
          } else if (varName.includes('date')) {
            sampleData[variable.variable_name] = new Date().toLocaleDateString();
          } else {
            sampleData[variable.variable_name] = `Sample ${variable.variable_name}`;
          }
        });
      }
      
      console.log('[handleGenerateTemplatePreview] Calling API', {
        templateId: viewingTemplate.id,
        sampleDataKeys: Object.keys(sampleData)
      });
      
      const preview = await labelPrintingApi.generateTemplatePreview({
        type: 'panel',
        template: String(viewingTemplate.id),
        data: sampleData
      });
      
      console.log('[handleGenerateTemplatePreview] API response received', {
        hasPreview: !!preview,
        previewKeys: preview ? Object.keys(preview) : []
      });
      
      // Handle response structure - API client may wrap the response
      const previewData = (preview as any)?.data || preview;
      
      // If no preview image/PDF and no labelaryViewerUrl, construct one from the ZPL
      if (previewData && !previewData.previewImage && !previewData.pdfUrl && !previewData.labelaryViewerUrl && previewData.zpl) {
        const encodedZPL = encodeURIComponent(previewData.zpl);
        previewData.labelaryViewerUrl = `https://labelary.com/viewer.html?dpmm=8&width=3&height=15&zpl=${encodedZPL}`;
      }
      
      setTemplatePreviewData(previewData);
    } catch (error: any) {
      console.error('[handleGenerateTemplatePreview] Error occurred', {
        error,
        status: error?.status || error?.response?.status,
        statusText: error?.statusText || error?.response?.statusText,
        errorData: error?.data || error?.response?.data
      });
      
      if (error?.response?.status === 401 || error?.status === 401) {
        setTemplatePreviewError('Your session has expired. Please refresh the page or log in again.');
        showError('Session expired. Please refresh the page to continue.');
      } else if (error?.response?.status === 429 || error?.status === 429) {
        const retryAfter = error?.response?.headers?.['retry-after'] || error?.response?.headers?.['x-ratelimit-reset'] || '60';
        const retrySeconds = parseInt(retryAfter, 10) || 60;
        const errorMessage = `Rate limit exceeded. Please wait ${retrySeconds} seconds before trying again. The server is temporarily limiting requests to prevent overload.`;
        setTemplatePreviewError(errorMessage);
        showError(`Rate limit exceeded. Please wait ${retrySeconds} seconds.`);
      } else {
        const errorMessage = error?.response?.data?.error?.message || 
                            error?.response?.data?.error?.details ||
                            error?.data?.error?.message ||
                            error?.data?.error?.details ||
                            error?.message || 
                            'Failed to generate preview';
        setTemplatePreviewError(errorMessage);
        showError('Failed to generate template preview');
      }
    } finally {
      setTemplatePreviewLoading(false);
    }
  };
  
  const handleEditTemplate = async (templateId: string) => {
    try {
      const template = await labelPrintingApi.getTemplateById(templateId);
      setEditingTemplate(template);
      setEditingTemplateName(template.name || '');
      setEditingZPL(template.current_version?.zpl_content || '');
      setSelectedPanelType(template.panel_type ? getDisplayValue(template.panel_type) : ''); // Convert internal to display
      
      // Load variable mappings
      const mappings: Record<string, string> = {};
      if (template.variables) {
        template.variables.forEach((variable: any) => {
          const systemField = variable.validation_rules?.system_field;
          if (systemField) {
            mappings[variable.variable_name] = systemField;
          }
        });
      }
      setEditingVariableMappings(mappings);
      
      // Get system fields for mapping
      const { fields } = await labelPrintingApi.getSystemFields('PANEL_LABEL');
      setSystemFields(fields);
      
      setShowTemplateEditModal(true);
    } catch (error: any) {
      showError(error?.message || 'Failed to load template');
    }
  };
  
  const handleSaveTemplate = async () => {
    if (!editingTemplate) return;
    
    setSavingTemplate(true);
    try {
      // Extract variables from updated ZPL
      const { variables: extractedVars } = await labelPrintingApi.extractVariables(editingZPL);
      
      // Convert variables array to Record format for backend
      const variablesRecord: Record<string, unknown> = {};
      extractedVars.forEach((variable: any) => {
        variablesRecord[variable.variable_name] = {
          variable_name: variable.variable_name,
          variable_type: variable.variable_type,
          is_required: variable.is_required || false,
          display_order: variable.display_order || 0,
          validation_rules: {
            system_field: editingVariableMappings[variable.variable_name] || null
          }
        };
      });
      
      // Update template with new name, ZPL, panel type, and variable mappings
      await labelPrintingApi.updateTemplate(editingTemplate.id, {
        name: editingTemplateName.trim() || editingTemplate.name,
        panel_type: selectedPanelType ? getInternalValue(selectedPanelType) : undefined, // Convert display to internal
        initial_version: {
          zpl_content: editingZPL,
          variables: variablesRecord
        }
      });
      
      await loadTemplates();
      setShowTemplateEditModal(false);
      setEditingTemplate(null);
      setEditingTemplateName('');
      setEditingZPL('');
      setEditingVariableMappings({});
      showSuccess('Template updated successfully');
    } catch (error: any) {
      showError(error?.message || 'Failed to update template');
    } finally {
      setSavingTemplate(false);
    }
  };
  
  const handleImportTemplate = async () => {
    // If no file is selected yet, treat this as "open file picker"
    if (!uploadFile) {
      uploadInputRef.current?.click();
      return;
    }
    
    setUploading(true);
    try {
      const fileName = uploadFile.name.toLowerCase();
      const fileExtension = fileName.substring(fileName.lastIndexOf('.'));
      
      // Read file content
      let fileContent: string;
      
      try {
        fileContent = await uploadFile.text();
      } catch (readError) {
        console.error('Failed to read file as text', readError);
        showError('Failed to read file. The file may be binary or corrupted. LabelView .lbl files should be exported as text/ZPL format.');
        setUploading(false);
        return;
      }
      
      // Clean up any BOM or encoding issues
      fileContent = fileContent.replace(/^\uFEFF/, ''); // Remove UTF-8 BOM if present
      fileContent = fileContent.trim();
      
      // Validate that we have some content
      if (!fileContent || fileContent.length === 0) {
        showError('The file appears to be empty. Please ensure your LabelView template contains ZPL code.');
        setUploading(false);
        return;
      }
      
      // Check if this is a LabelView project file (binary/proprietary format)
      const isLabelViewProject = fileContent.includes('LABELVIEW') || 
                                 fileContent.includes('CDrawText') ||
                                 fileContent.includes('CDrawBarcode') ||
                                 fileContent.includes('CVariableField') ||
                                 fileContent.includes('CImportField') ||
                                 fileContent.includes('Root Entry') ||
                                 (fileContent.includes('\0') && fileExtension === '.lbl'); // Binary files contain null bytes
      
      if (isLabelViewProject) {
        console.warn('Detected LabelView project file (binary format)', {
          fileName: uploadFile.name
        });
        showError('This appears to be a LabelView project file (.lbl), which is a binary format that cannot be directly imported.\n\n' +
                  'To get ZPL code from LabelView, try these steps:\n\n' +
                  'STEP 1: Print to File\n' +
                  '1. Open your label in LabelView\n' +
                  '2. Go to File → Print (or press Ctrl+P)\n' +
                  '3. Select your printer: "ZDesigner ZT411-300dpi ZPL"\n' +
                  '4. Click "Print to File" or "Print to File..." button\n' +
                  '5. Save the file with a .prn or .txt extension\n' +
                  '6. Open that file in Notepad - it should contain ZPL code\n\n' +
                  'STEP 2: Alternative - Printer Driver Settings\n' +
                  '1. In LabelView, go to File → Print Setup or Printer Properties\n' +
                  '2. Select "ZDesigner ZT411-300dpi ZPL" printer\n' +
                  '3. Look for "Print to File" or "Save ZPL" option\n' +
                  '4. Some drivers have a "Save ZPL to File" checkbox\n\n' +
                  'STEP 3: Check Print Preview\n' +
                  '1. In LabelView, try File → Print Preview\n' +
                  '2. Some versions show ZPL code in preview or have a "View ZPL" button\n\n' +
                  'Once you have the ZPL file (.prn, .txt, or .zpl), import that file instead.\n\n' +
                  'The ZPL file should start with ^XA and end with ^XZ, and contain commands like ^FO, ^FD, ^BY.');
        setUploading(false);
        return;
      }
      
      // Check if it looks like ZPL (basic validation)
      const looksLikeZPL = fileContent.includes('^XA') || 
                           fileContent.includes('^FO') || 
                           fileContent.includes('^FD') ||
                           fileContent.includes('^XZ') ||
                           fileContent.match(/\{[^}]+\}/) !== null ||
                           fileContent.match(/\{\{[^}]+\}\}/) !== null;
      
      if (!looksLikeZPL && (fileExtension === '.lbl' || fileExtension === '.zpl')) {
        console.warn('File does not appear to contain ZPL code', {
          fileName: uploadFile.name,
          contentPreview: fileContent.substring(0, 200)
        });
        showError('The file does not appear to contain standard ZPL code. It may be in a proprietary format.\n\n' +
                  'If this is from LabelView, please export it to ZPL format first:\n' +
                  '1. Open in LabelView\n' +
                  '2. Export to ZPL format\n' +
                  '3. Import the exported .zpl or .txt file\n\n' +
                  'ZPL files should contain commands like ^XA, ^FO, ^FD, ^XZ.');
        setUploading(false);
        return;
      }
      
      // Extract variables from ZPL
      let variables: any[] = [];
      try {
        const result = await labelPrintingApi.extractVariables(fileContent);
        variables = result.variables || [];
      } catch (extractError: any) {
        console.error('Failed to extract variables', extractError);
        
        // If extraction fails but we have content, allow user to proceed with empty variables
        // This handles cases where the file is valid ZPL but doesn't use variable syntax
        const errorMessage = extractError?.response?.data?.error?.message || extractError?.message || 'Failed to extract variables';
        
        if (errorMessage.includes('MISSING_ZPL_CONTENT')) {
          showError('The file appears to be empty or invalid. Please check your LabelView export format.');
          setUploading(false);
          return;
        }
        
        // For other errors, allow proceeding with empty variables (user can add variables manually)
        console.warn('Variable extraction failed, proceeding with empty variables', extractError);
        variables = [];
      }
      
      // If no variables found, that's okay - user can add them manually or the template might not use variables
      if (variables.length === 0) {
        console.info('No variables found in template. This is okay - you can add variables manually or the template may not use dynamic variables.');
      }
      
      // Get system fields for mapping
      const { fields } = await labelPrintingApi.getSystemFields('PANEL_LABEL');
      setSystemFields(fields);
      
      // Auto-map common variables
      const autoMappings: Record<string, string> = {};
      variables.forEach((variable: any) => {
        const varName = variable.variable_name.toLowerCase();
        
        // Try to auto-detect common mappings
        if (varName.includes('barcode') || varName.includes('serial')) {
          autoMappings[variable.variable_name] = 'panel_barcode';
        } else if (varName.includes('type')) {
          autoMappings[variable.variable_name] = 'panel_type';
        } else if (varName.includes('mo') || varName.includes('order')) {
          autoMappings[variable.variable_name] = 'mo_number';
        } else if (varName.includes('date')) {
          autoMappings[variable.variable_name] = 'manufacturing_date';
        }
      });
      
      setVariableMappings(autoMappings);
      setExtractedVariables(variables);
      
      // Store the file content temporarily
      setPendingTemplateImport({
        name: uploadFile.name.replace(/\.[^/.]+$/, ''),
        zpl_content: fileContent,
        variables: variables
      });
      
      setShowMappingModal(true);
      
    } catch (error: any) {
      console.error('Failed to import template', error);
      
      // Extract detailed error message from API response
      let errorMessage = 'Failed to import template file';
      if (error?.response?.data?.error) {
        const apiError = error.response.data.error;
        errorMessage = apiError.message || apiError.details || errorMessage;
        if (apiError.code) {
          errorMessage = `${errorMessage} (${apiError.code})`;
        }
      } else if (error?.message) {
        errorMessage = error.message;
      }
      
      // Provide more helpful error messages for common issues
      if (errorMessage.includes('EXTRACT_VARIABLES_FAILED') || errorMessage.includes('Failed to extract variables')) {
        errorMessage = 'The template file could not be processed. This may be due to:\n' +
                      '• File is too large or corrupted\n' +
                      '• Invalid ZPL format\n' +
                      '• Server error processing the file\n\n' +
                      'Please try a smaller file or check the ZPL format.';
      } else if (errorMessage.includes('500') || errorMessage.includes('Internal Server Error')) {
        errorMessage = 'Server error while processing the template. The file may be too large or contain invalid data.\n\n' +
                      'Please try:\n' +
                      '• Reducing the file size if possible\n' +
                      '• Checking the ZPL format is valid\n' +
                      '• Contacting support if the issue persists';
      }
      
      showError(errorMessage);
    } finally {
      setUploading(false);
    }
  };
  
  const handleCompleteMapping = async () => {
    if (!pendingTemplateImport) return;
    
    try {
      // Create template with mapped variables
      await labelPrintingApi.createTemplate({
        name: pendingTemplateImport.name,
        template_type: 'ZPL',
        label_type: 'PANEL_LABEL',
        panel_type: selectedPanelType ? getInternalValue(selectedPanelType) : undefined, // Convert display to internal
        width_mm: 100,
        height_mm: 50,
        is_active: true,
        initial_version: {
          zpl_content: pendingTemplateImport.zpl_content,
          variables: extractedVariables.reduce((acc: Record<string, unknown>, variable) => {
            acc[variable.variable_name] = {
              ...variable,
              validation_rules: {
                system_field: variableMappings[variable.variable_name] || null
              }
            };
            return acc;
          }, {})
        }
      });
      
      await loadTemplates();
      setShowMappingModal(false);
      setUploadFile(null);
      setPendingTemplateImport(null);
      showSuccess('Template imported successfully');
    } catch (error: any) {
      showError(error?.message || 'Failed to import template');
    }
  };
  
  // Batch printing handlers
  const handleAddScannedPanel = () => {
    if (!currentScanInput.trim()) return;
    
    const barcode = currentScanInput.trim().toUpperCase();
    if (!scannedPanels.includes(barcode)) {
      setScannedPanels([...scannedPanels, barcode]);
    }
    setCurrentScanInput('');
  };
  
  const handleRemoveScannedPanel = (barcode: string) => {
    setScannedPanels(scannedPanels.filter(p => p !== barcode));
  };
  
  const handleBatchPrint = async () => {
    if (!selectedPrinter) {
      showError('Please select a printer');
      return;
    }
    
    let panelBarcodes: string[] = [];
    
    if (batchMode === 'pallets') {
      if (selectedPallets.length === 0) {
        showError('Please select at least one pallet');
        return;
      }
      
      // Get panels from selected pallets
      try {
        showInfo('Loading panels from pallets...');
        const allPanels: string[] = [];
        
        for (const palletId of selectedPallets) {
          const { panels } = await labelPrintingApi.getPalletPanels(palletId);
          const barcodes = panels.map(p => p.barcode).filter(Boolean);
          allPanels.push(...barcodes);
        }
        
        panelBarcodes = [...new Set(allPanels)]; // Remove duplicates
      } catch (error: any) {
        showError(error?.message || 'Failed to load panels from pallets');
        return;
      }
    } else if (batchMode === 'manufacturing-order') {
      if (!selectedMOForBatch) {
        showError('Please select a manufacturing order');
        return;
      }
      
      // Get all panels from the manufacturing order
      try {
        showInfo('Loading panels from manufacturing order...');
        const moId = parseInt(selectedMOForBatch, 10);
        const response = await apiClient.get(`/api/v1/label-printing/manufacturing-orders/${moId}/panels`);
        const panels = response?.data?.panels || response?.panels || [];
        const barcodes: string[] = panels.map((p: any) => p.barcode || p.panel_barcode).filter((b: any): b is string => Boolean(b));
        panelBarcodes = [...new Set(barcodes)]; // Remove duplicates
        
        if (panelBarcodes.length === 0) {
          showError('No panels found for this manufacturing order');
          return;
        }
      } catch (error: any) {
        console.error('Failed to load panels from MO:', error);
        showError(error?.message || 'Failed to load panels from manufacturing order');
        return;
      }
    } else {
      if (scannedPanels.length === 0) {
        showError('Please scan at least one panel');
        return;
      }
      panelBarcodes = scannedPanels;
    }
    
    if (panelBarcodes.length === 0) {
      showError('No panels found to print');
      return;
    }
    
    try {
      showInfo(`Queuing ${panelBarcodes.length} print job(s)...`);
      
      const jobs = await Promise.all(
        panelBarcodes.map(barcode => 
          labelPrintingApi.addPrintJob({
            type: 'panel',
            printerId: selectedPrinter,
            priority: 'medium',
            template: selectedTemplate || undefined,
            data: {
              panelId: barcode,
              description: `Panel label for ${barcode}`
            }
          })
        )
      );
      
      // Track all jobs
      jobs.forEach(job => {
        const jobInfo: ActiveJob = {
          id: job.id,
          description: `Panel ${job.data.panelId}`,
          type: 'panel',
          startTime: Date.now()
        };
        setActiveJobs(prev => new Map(prev).set(job.id, jobInfo));
        pollJobStatus(job.id, jobInfo);
      });
      
      showSuccess(
        `Queued ${jobs.length} panel label(s) for printing`,
        'Printing in progress...'
      );
      
      setSelectedPallets([]);
      setScannedPanels([]);
      setSelectedMOForBatch('');
      setShowBatchModal(false);
    } catch (error: any) {
      showError(error?.message || 'Failed to queue print jobs');
    }
  };
  
  const handleSinglePrint = async () => {
    if (!selectedPrinter || !panelId || !panelInfo) {
      showError('Please select a printer and enter a valid panel ID');
      return;
    }
    
    // TODO: REMOVE AFTER TESTING - Direct print mode (Testing Feature)
    // Sends ZPL directly to printer via TCP socket, bypassing system print dialog
    if (useDirectPrint) {
      try {
        showInfo('Direct printing (Testing Mode)...');
        
        // Convert to uppercase for case-insensitive lookup
        const normalizedPanelId = panelId.trim().toUpperCase();
        const result = await labelPrintingApi.directPrint({
          printerId: selectedPrinter,
          panelId: normalizedPanelId,
          templateId: selectedTemplate ? parseInt(selectedTemplate) : undefined,
          copies: copies
        });
        
        const message = result?.data?.message || result?.data?.printerName 
          ? `Sent to ${result.data.printerName}` 
          : 'Label sent directly to printer';
        showSuccess('Direct print completed', message);
        if (result?.warning) {
          console.warn('[TESTING FEATURE]', result.warning);
        }
        setPanelId('');
        setPanelInfo(null);
      } catch (error: any) {
        console.error('Direct print failed:', error);
        showError(error?.message || 'Direct print failed');
      }
      return;
    }
    
    // Normal print job queue flow
    // Template is optional - will use MO's default template if available
    
    try {
      showInfo('Queuing print job...');
      
      const jobs = [];
      for (let i = 0; i < copies; i++) {
        const job = await labelPrintingApi.addPrintJob({
          type: 'panel',
          printerId: selectedPrinter,
          priority: 'high',
          template: selectedTemplate || undefined,
          data: {
            panelId: panelId,
            description: `Panel label for ${panelId}`
          }
        });
        jobs.push(job);
      }
      
      // Track all jobs
      jobs.forEach(job => {
        const jobInfo: ActiveJob = {
          id: job.id,
          description: `Panel ${panelId}`,
          type: 'panel',
          startTime: Date.now()
        };
        setActiveJobs(prev => new Map(prev).set(job.id, jobInfo));
        pollJobStatus(job.id, jobInfo);
      });
      
      showSuccess('Print job queued successfully', 'Printing in progress...');
      setPanelId('');
      setPanelInfo(null);
    } catch (error: any) {
      console.error('Failed to print', error);
      showError(error?.message || 'Failed to queue print job');
    }
  };
  
  const printerOptions = printers.map(p => ({
    value: p.id,
    label: `${p.name} (${p.status || 'unknown'})`
  }));
  
  const orderOptions = manufacturingOrders.map(o => ({
    value: String(o.id),
    label: `${o.orderNumber} - ${o.status}`
  }));
  
  const activeJobCount = activeJobs.size;
  const selectedPrinterObj = printers.find(p => p.id === selectedPrinter);
  
  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold text-gray-900">Label Printing</h1>
            <p className="text-gray-600 mt-1">Print panel labels and manage templates</p>
          </div>
          <div className="flex items-center gap-4">
            {activeJobCount > 0 && (
              <div className="flex items-center gap-2 px-4 py-2 bg-blue-50 border border-blue-200 rounded-lg">
                <div className="w-2 h-2 bg-blue-600 rounded-full animate-pulse"></div>
                <span className="text-sm font-medium text-blue-900">
                  {activeJobCount} job{activeJobCount !== 1 ? 's' : ''} printing...
                </span>
              </div>
            )}
            {selectedPrinterObj && activeTab === 'print' && (
              <div className="flex items-center gap-2">
                <div className={`w-3 h-3 rounded-full ${
                  selectedPrinterObj.status === 'online' ? 'bg-green-500' : 
                  selectedPrinterObj.status === 'offline' ? 'bg-red-500' : 
                  'bg-gray-400'
                }`}></div>
                <span className="text-sm text-gray-600">{selectedPrinterObj.name}</span>
              </div>
            )}
          </div>
        </div>
        
        {/* Tabs */}
        <div className="border-b border-gray-200">
          <nav className="-mb-px flex space-x-8">
            <button
              onClick={() => setActiveTab('print')}
              className={`py-4 px-1 border-b-2 font-medium text-sm ${
                activeTab === 'print'
                  ? 'border-blue-500 text-blue-600'
                  : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
              }`}
            >
              <div className="flex items-center gap-2">
                <PrinterIcon className="h-5 w-5" />
                Print Labels
              </div>
            </button>
            <button
              onClick={() => setActiveTab('templates')}
              className={`py-4 px-1 border-b-2 font-medium text-sm ${
                activeTab === 'templates'
                  ? 'border-blue-500 text-blue-600'
                  : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
              }`}
            >
              <div className="flex items-center gap-2">
                <FolderIcon className="h-5 w-5" />
                Manage Templates
              </div>
            </button>
            <button
              onClick={() => setActiveTab('jobs')}
              className={`py-4 px-1 border-b-2 font-medium text-sm ${
                activeTab === 'jobs'
                  ? 'border-blue-500 text-blue-600'
                  : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
              }`}
            >
              <div className="flex items-center gap-2">
                <ClockIcon className="h-5 w-5" />
                Print Jobs
              </div>
            </button>
          </nav>
        </div>
        
        {/* Print Labels Tab */}
        {activeTab === 'print' && (
          <>
            {/* Print Action */}
            <Card>
              <CardHeader>
                <h2 className="text-xl font-semibold flex items-center gap-2">
                  <QrCodeIcon className="h-6 w-6" />
                  Print Label
                </h2>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Input
                      label="Panel ID"
                      value={panelId}
                      onChange={(e) => setPanelId(e.target.value.toUpperCase())}
                      placeholder="Enter panel ID or scan barcode"
                      onKeyPress={(e) => {
                        if (e.key === 'Enter') {
                          handleSinglePrint();
                        }
                      }}
                    />
                    {validatingPanel && (
                      <p className="text-xs text-gray-500 mt-1">Validating...</p>
                    )}
                    {panelInfo && (
                      <div className="mt-2 p-2 bg-green-50 border border-green-200 rounded text-sm">
                        <div className="flex items-center gap-2">
                          <CheckCircleIcon className="h-4 w-4 text-green-600" />
                          <span className="font-medium text-green-900">Panel Found</span>
                        </div>
                        <div className="mt-1 text-green-700">
                          {panelInfo.panelType && <div>Type: {panelInfo.panelType}</div>}
                          {panelInfo.moNumber && <div>MO: {panelInfo.moNumber}</div>}
                          {panelInfo.status && <div>Status: {panelInfo.status}</div>}
                        </div>
                      </div>
                    )}
                    {panelId && !validatingPanel && !panelInfo && (
                      <div className="mt-2 p-2 bg-red-50 border border-red-200 rounded text-sm">
                        <div className="flex items-center gap-2">
                          <XCircleIcon className="h-4 w-4 text-red-600" />
                          <span className="text-red-900">Panel not found</span>
                        </div>
                      </div>
                    )}
                  </div>
                  <div>
                    <Input
                      label="Number of Copies"
                      type="number"
                      min="1"
                      max="10"
                      value={copies.toString()}
                      onChange={(e) => setCopies(Math.max(1, Math.min(10, parseInt(e.target.value) || 1)))}
                    />
                  </div>
                </div>
                {/* TODO: REMOVE AFTER TESTING - Direct Print Toggle (Testing Feature) */}
                <div className="p-3 bg-yellow-50 border-2 border-yellow-300 border-dashed rounded">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={useDirectPrint}
                      onChange={(e) => setUseDirectPrint(e.target.checked)}
                      className="w-4 h-4 text-yellow-600 border-yellow-300 rounded focus:ring-yellow-500"
                    />
                    <div className="flex-1">
                      <span className="font-semibold text-yellow-900">Direct Print (Testing Mode)</span>
                      <p className="text-xs text-yellow-700 mt-0.5">
                        ⚠️ TEMPORARY TESTING FEATURE - Will be removed after testing. Sends ZPL directly to printer via TCP socket.
                      </p>
                    </div>
                  </label>
                </div>
                <Button
                  onClick={handleSinglePrint}
                  disabled={!selectedPrinter || !panelId || !panelInfo || copies < 1}
                  fullWidth
                  size="lg"
                >
                  {useDirectPrint ? 'Direct Print' : 'Print Label'} ({copies} {copies === 1 ? 'copy' : 'copies'})
                </Button>
                <Button
                  onClick={() => setShowBatchModal(true)}
                  fullWidth
                  size="lg"
                >
                  Batch Print
                </Button>
              </CardContent>
            </Card>
            
            {/* Printer Selection */}
            <Card>
              <CardHeader>
                <h2 className="text-xl font-semibold flex items-center gap-2">
                  <PrinterIcon className="h-6 w-6" />
                  Printer Selection
                </h2>
              </CardHeader>
              <CardContent className="flex items-end gap-4">
                <div className="flex-1">
                  <Select
                    label="Select Printer"
                    options={printerOptions}
                    value={selectedPrinter}
                    onChange={(value) => setSelectedPrinter(value)}
                    placeholder="Choose a printer..."
                  />
                </div>
                <Button
                  onClick={() => setShowTestPrintModal(true)}
                  disabled={!selectedPrinter}
                  variant="secondary"
                >
                  Test Print
                </Button>
              </CardContent>
            </Card>
          </>
        )}
        
        {/* Manage Templates Tab */}
        {activeTab === 'templates' && (
          <>
            {/* Import Template */}
            <Card>
              <CardHeader>
                <h2 className="text-xl font-semibold flex items-center gap-2">
                  <DocumentArrowUpIcon className="h-6 w-6" />
                  Import New Template
                </h2>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex gap-4">
                  <div className="flex-1">
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Upload ZPL File
                    </label>
                    <div className="flex flex-row flex-wrap items-center gap-2">
                      {/* Visible native file input so users can choose a file directly */}
                      <input
                        ref={uploadInputRef}
                        type="file"
                        accept=".zpl,.txt,.lbl"
                        onChange={(e) => {
                          const file = e.target.files?.[0] || null;
                          console.log('Template upload input onChange, file:', file);
                          setUploadFile(file);
                        }}
                        className="block text-sm text-gray-500 file:mr-4 file:py-2 file:px-4 file:rounded-md file:border-0 file:text-sm file:font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100 cursor-pointer"
                      />
                      {/* Import button */}
                      <Button
                        onClick={handleImportTemplate}
                        disabled={!uploadFile || uploading}
                      >
                        {uploading ? 'Uploading...' : 'Import'}
                      </Button>
                      {/* Optional clear selection */}
                      {uploadFile && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            setUploadFile(null);
                            if (uploadInputRef.current) {
                              uploadInputRef.current.value = '';
                            }
                          }}
                        >
                          Clear
                        </Button>
                      )}
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
            
            {/* Templates List */}
            <Card>
              <CardHeader>
                <h2 className="text-xl font-semibold flex items-center gap-2">
                  <FolderIcon className="h-6 w-6" />
                  All Templates ({templates.length})
                </h2>
              </CardHeader>
              <CardContent>
                {templates.length === 0 ? (
                  <div className="text-center py-12 text-gray-500">
                    <DocumentTextIcon className="h-12 w-12 mx-auto mb-4 text-gray-400" />
                    <p>No templates found. Import a template to get started.</p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {templates.map(template => (
                      <div
                        key={template.id}
                        className="flex items-center justify-between p-4 border rounded-lg hover:bg-gray-50"
                      >
                        <div className="flex-1">
                          <div className="flex items-center gap-3">
                            <h3 className="font-medium text-gray-900">{template.name}</h3>
                            {template.is_default && (
                              <span className="px-2 py-1 text-xs font-medium bg-blue-100 text-blue-800 rounded">
                                Default
                              </span>
                            )}
                            {!template.is_active && (
                              <span className="px-2 py-1 text-xs font-medium bg-gray-100 text-gray-800 rounded">
                                Inactive
                              </span>
                            )}
                          </div>
                          <div className="mt-1 text-sm text-gray-500">
                            <span>Type: {template.panel_type ? getDisplayValue(template.panel_type) : 'Universal'}</span>
                            {template.description && <span className="ml-3">{template.description}</span>}
                          </div>
                          {template.created_at && (
                            <div className="mt-1 text-xs text-gray-400">
                              Created: {new Date(template.created_at).toLocaleDateString()}
                            </div>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          <Button
                            onClick={() => handleViewTemplate(String(template.id))}
                            variant="secondary"
                            size="sm"
                          >
                            <EyeIcon className="h-4 w-4 mr-1" />
                            View
                          </Button>
                          <Button
                            onClick={() => handleEditTemplate(String(template.id))}
                            variant="secondary"
                            size="sm"
                          >
                            <PencilIcon className="h-4 w-4 mr-1" />
                            Edit
                          </Button>
                          <Button
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              console.log('[Delete Button] Clicked for template', {
                                id: template.id,
                                name: template.name,
                                allTemplateIds: templates.map(t => ({ id: t.id, name: t.name }))
                              });
                              handleDeleteTemplate(String(template.id));
                            }}
                            variant="secondary"
                            size="sm"
                          >
                            <TrashIcon className="h-4 w-4" />
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </>
        )}
        
        {/* Print Jobs Tab */}
        {activeTab === 'jobs' && (
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-2xl font-bold text-gray-900">Today's Print Jobs</h2>
                <p className="text-sm text-gray-600 mt-1">
                  View and manage print jobs from today. Jobs reset daily at midnight.
                </p>
              </div>
              <Button
                onClick={loadTodayJobs}
                variant="secondary"
                size="sm"
                disabled={loadingJobs}
              >
                {loadingJobs ? 'Loading...' : 'Refresh'}
              </Button>
            </div>
            {loadingJobs ? (
              <div className="flex justify-center py-12">
                <LoadingSpinner />
              </div>
            ) : printJobs.length === 0 ? (
              <Card>
                <CardContent className="text-center py-12">
                  <ClockIcon className="h-12 w-12 text-gray-400 mx-auto mb-4" />
                  <p className="text-gray-600">No print jobs found for today.</p>
                </CardContent>
              </Card>
            ) : (
              <Card>
                <CardContent className="p-0">
                  <div className="overflow-x-auto">
                    <table className="min-w-full divide-y divide-gray-200">
                      <thead className="bg-gray-50">
                        <tr>
                          <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                            Job ID
                          </th>
                          <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                            Type
                          </th>
                          <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                            Printer
                          </th>
                          <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                            Status
                          </th>
                          <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                            Priority
                          </th>
                          <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                            Created
                          </th>
                          <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                            Completed
                          </th>
                          <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                            Failure Reason
                          </th>
                          <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                            Actions
                          </th>
                        </tr>
                      </thead>
                      <tbody className="bg-white divide-y divide-gray-200">
                        {printJobs.map((job) => (
                          <tr key={job.id} className="hover:bg-gray-50">
                            <td className="px-6 py-4 whitespace-nowrap text-sm font-mono text-gray-900">
                              {job.id}
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                              {job.type === 'panel' ? 'Panel Label' : job.type === 'pallet' ? 'Pallet Sheet' : job.type}
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                              {job.printerId || '—'}
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap">
                              <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${
                                job.status === 'completed' ? 'text-green-600 bg-green-100' :
                                job.status === 'printing' ? 'text-blue-600 bg-blue-100' :
                                (job.status === 'pending' || job.status === 'queued') ? 'text-yellow-600 bg-yellow-100' :
                                job.status === 'retrying' ? 'text-orange-600 bg-orange-100' :
                                job.status === 'failed' ? 'text-red-600 bg-red-100' :
                                job.status === 'cancelled' ? 'text-gray-500 bg-gray-200' :
                                'text-gray-600 bg-gray-100'
                              }`}>
                                {job.status}
                              </span>
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap">
                              <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${
                                job.priority === 'high' ? 'text-red-600 bg-red-100' :
                                job.priority === 'medium' ? 'text-yellow-600 bg-yellow-100' :
                                'text-green-600 bg-green-100'
                              }`}>
                                {job.priority}
                              </span>
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                              {job.createdAt ? new Date(job.createdAt).toLocaleString() : '—'}
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                              {job.completedAt ? new Date(job.completedAt).toLocaleString() : '—'}
                            </td>
                            <td className="px-6 py-4 text-sm text-gray-900 max-w-xs">
                              {job.error ? (
                                <span className="text-red-600" title={job.error}>
                                  {job.error.length > 50 ? `${job.error.substring(0, 50)}...` : job.error}
                                </span>
                              ) : (
                                '—'
                              )}
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap text-sm font-medium">
                              {job.status === 'failed' && (
                                <Button
                                  onClick={() => handleRetryJob(job)}
                                  variant="primary"
                                  size="sm"
                                  disabled={retryingJobId === job.id}
                                >
                                  {retryingJobId === job.id ? 'Retrying...' : 'Retry'}
                                </Button>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </CardContent>
              </Card>
            )}
          </div>
        )}
        
        {/* Batch Print Modal */}
        <Modal
          isOpen={showBatchModal}
          onClose={() => {
            setShowBatchModal(false);
            setSelectedPallets([]);
            setScannedPanels([]);
            setCurrentScanInput('');
            setSelectedMOForBatch('');
            setMoPage(1); // Reset to first page
          }}
          title="Batch Print Panel Labels"
          size="xl-tall"
        >
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Print Mode
              </label>
              <div className="flex gap-4">
                <label className="flex items-center">
                  <input
                    type="radio"
                    value="pallets"
                    checked={batchMode === 'pallets'}
                    onChange={(e) => setBatchMode(e.target.value as 'pallets' | 'scanned' | 'manufacturing-order')}
                    className="mr-2"
                  />
                  By Pallets
                </label>
                <label className="flex items-center">
                  <input
                    type="radio"
                    value="manufacturing-order"
                    checked={batchMode === 'manufacturing-order'}
                    onChange={(e) => setBatchMode(e.target.value as 'pallets' | 'scanned' | 'manufacturing-order')}
                    className="mr-2"
                  />
                  By Manufacturing Order
                </label>
                <label className="flex items-center">
                  <input
                    type="radio"
                    value="scanned"
                    checked={batchMode === 'scanned'}
                    onChange={(e) => setBatchMode(e.target.value as 'pallets' | 'scanned' | 'manufacturing-order')}
                    className="mr-2"
                  />
                  By Scanned Panels
                </label>
              </div>
            </div>
            
            {batchMode === 'pallets' ? (
              <>
                <Select
                  label="Manufacturing Order"
                  options={orderOptions}
                  value={selectedOrder}
                  onChange={(value) => {
                    setSelectedOrder(value);
                    setSelectedPallets([]);
                  }}
                  placeholder="Select an order..."
                />
                
                {selectedOrder && (
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Select Pallets ({selectedPallets.length} selected)
                    </label>
                    <div className="border rounded-lg max-h-64 overflow-y-auto">
                      {orderPallets.length === 0 ? (
                        <div className="p-4 text-center text-gray-500">
                          No pallets found for this order
                        </div>
                      ) : (
                        orderPallets.map(pallet => (
                          <label
                            key={pallet.id}
                            className="flex items-center p-3 hover:bg-gray-50 border-b last:border-b-0 cursor-pointer"
                          >
                            <input
                              type="checkbox"
                              checked={selectedPallets.includes(pallet.id)}
                              onChange={(e) => {
                                if (e.target.checked) {
                                  setSelectedPallets([...selectedPallets, pallet.id]);
                                } else {
                                  setSelectedPallets(selectedPallets.filter(id => id !== pallet.id));
                                }
                              }}
                              className="mr-3"
                            />
                            <div className="flex-1">
                              <div className="font-medium">{pallet.palletNumber}</div>
                              <div className="text-sm text-gray-500">
                                {pallet.currentPanelCount} / {pallet.maxCapacity} panels
                              </div>
                            </div>
                          </label>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </>
            ) : batchMode === 'manufacturing-order' ? (
              <div>
                <Select
                  label="Manufacturing Order"
                  options={orderOptions}
                  value={selectedMOForBatch}
                  onChange={(value) => {
                    setSelectedMOForBatch(value);
                  }}
                  placeholder="Select a manufacturing order..."
                />

                {/* Pagination controls - only show if more than 10 total orders */}
                {moTotal > 10 && (
                  <div className="flex items-center justify-between mt-3">
                    <div className="text-xs text-gray-500">
                      Showing {((moPage - 1) * moPageSize) + 1}-{Math.min(moPage * moPageSize, moTotal)} of {moTotal} orders
                    </div>
                    <div className="flex gap-1">
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => setMoPage(Math.max(1, moPage - 1))}
                        disabled={moPage === 1 || moLoading}
                      >
                        Previous
                      </Button>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => setMoPage(moPage + 1)}
                        disabled={moPage * moPageSize >= moTotal || moLoading}
                      >
                        Next
                      </Button>
                    </div>
                  </div>
                )}

                <p className="text-xs text-gray-500 mt-1">
                  This will print labels for all panels in the selected manufacturing order
                </p>
              </div>
            ) : (
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Scanned Panels ({scannedPanels.length} panels)
                </label>
                <div className="flex gap-2 mb-2">
                  <Input
                    value={currentScanInput}
                    onChange={(e) => setCurrentScanInput(e.target.value)}
                    placeholder="Scan or enter panel barcode"
                    onKeyPress={(e) => {
                      if (e.key === 'Enter') {
                        handleAddScannedPanel();
                      }
                    }}
                  />
                  <Button onClick={handleAddScannedPanel} disabled={!currentScanInput.trim()}>
                    Add
                  </Button>
                </div>
                {scannedPanels.length > 0 && (
                  <div className="border rounded-lg max-h-48 overflow-y-auto">
                    {scannedPanels.map(barcode => (
                      <div
                        key={barcode}
                        className="flex items-center justify-between p-2 border-b last:border-b-0"
                      >
                        <span className="text-sm">{barcode}</span>
                        <Button
                          onClick={() => handleRemoveScannedPanel(barcode)}
                          variant="secondary"
                          size="sm"
                        >
                          <XMarkIcon className="h-4 w-4" />
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
            
            <div className="flex gap-3 pt-4 border-t">
              <Button
                onClick={() => {
                  setShowBatchModal(false);
                  setSelectedPallets([]);
                  setScannedPanels([]);
                }}
                variant="secondary"
              >
                Cancel
              </Button>
              <Button
                onClick={handleBatchPrint}
                disabled={
                  batchMode === 'pallets' 
                    ? selectedPallets.length === 0 
                    : batchMode === 'manufacturing-order'
                    ? !selectedMOForBatch
                    : scannedPanels.length === 0
                }
              >
                Print {batchMode === 'pallets' 
                  ? `${selectedPallets.length} Pallet${selectedPallets.length !== 1 ? 's' : ''}`
                  : batchMode === 'manufacturing-order'
                  ? 'All Panels in Order'
                  : `${scannedPanels.length} Panel${scannedPanels.length !== 1 ? 's' : ''}`
                }
              </Button>
            </div>
          </div>
        </Modal>
        
        {/* Test Print Modal */}
        <Modal
          isOpen={showTestPrintModal}
          onClose={() => setShowTestPrintModal(false)}
          title="Test Print"
        >
          <div className="space-y-4">
            <p className="text-sm text-gray-600">
              Send a test print to {selectedPrinterObj?.name || 'selected printer'} to verify connectivity.
            </p>
            <div className="flex gap-3">
              <Button
                onClick={() => setShowTestPrintModal(false)}
                variant="secondary"
              >
                Cancel
              </Button>
              <Button
                onClick={handleTestPrint}
                disabled={testingPrinter}
              >
                {testingPrinter ? 'Sending...' : 'Send Test Print'}
              </Button>
            </div>
          </div>
        </Modal>
        
        {/* Template Preview Modal */}
        <Modal
          isOpen={showPreviewModal}
          onClose={() => {
            setShowPreviewModal(false);
            setPreviewData(null);
            setPreviewError(null);
          }}
          title="Template Preview"
          size="xl"
        >
          <div className="space-y-4">
            {previewLoading && (
              <div className="flex items-center justify-center py-12">
                <LoadingSpinner size="lg" />
                <span className="ml-3 text-gray-600">Generating preview...</span>
              </div>
            )}
            
            {previewError && (
              <div className="rounded-md bg-red-50 border border-red-200 p-4">
                <div className="flex">
                  <XMarkIcon className="h-5 w-5 text-red-600" />
                  <div className="ml-3">
                    <h3 className="text-sm font-medium text-red-800">Preview Error</h3>
                    <p className="mt-1 text-sm text-red-700">{previewError}</p>
                  </div>
                </div>
              </div>
            )}
            
            {previewData && !previewLoading && (
              <div className="space-y-4">
                {previewData.previewImage && (
                  <div>
                    <h3 className="text-sm font-medium text-gray-700 mb-2">Preview Image</h3>
                    <div className="border rounded-lg p-4 bg-gray-50 flex items-center justify-center">
                      <img
                        src={previewData.previewImage}
                        alt="Template preview"
                        className="max-w-full h-auto"
                      />
                    </div>
                  </div>
                )}
                
                {previewData.pdfUrl && (
                  <div>
                    <h3 className="text-sm font-medium text-gray-700 mb-2">PDF Preview</h3>
                    <a
                      href={previewData.pdfUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center px-4 py-2 border border-gray-300 rounded-md text-sm font-medium text-gray-700 bg-white hover:bg-gray-50"
                    >
                      Download PDF
                    </a>
                  </div>
                )}
                
                {previewData.zpl && (
                  <div>
                    <h3 className="text-sm font-medium text-gray-700 mb-2">ZPL Code</h3>
                    <pre className="bg-gray-900 text-gray-100 p-4 rounded-lg overflow-x-auto text-xs">
                      {previewData.zpl}
                    </pre>
                  </div>
                )}
                
                {previewData.warnings && previewData.warnings.length > 0 && (
                  <div className="rounded-md bg-yellow-50 border border-yellow-200 p-4">
                    <h3 className="text-sm font-medium text-yellow-800 mb-2">Warnings</h3>
                    <ul className="list-disc list-inside text-sm text-yellow-700 space-y-1">
                      {previewData.warnings.map((warning, index) => (
                        <li key={index}>{warning}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </div>
        </Modal>
        
        {/* Variable Mapping Modal */}
        <Modal
          isOpen={showMappingModal}
          onClose={() => {
            setShowMappingModal(false);
            setPendingTemplateImport(null);
          }}
          title="Map Template Variables to System Fields"
          size="lg"
        >
          <div className="space-y-4">
            <p className="text-sm text-gray-600">
              Map each variable from your LabelView template to the corresponding system data field.
              The system will automatically populate these fields when printing labels.
            </p>
            
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Panel Type (Optional)
              </label>
              <Select
                options={[
                  { value: '', label: '-- Universal (All Panel Types) --' },
                  ...PANEL_TYPE_OPTIONS.map(opt => ({ value: opt.value, label: opt.label }))
                ]}
                value={selectedPanelType}
                onChange={(value) => setSelectedPanelType(value)}
                placeholder="Select panel type..."
              />
              <p className="text-xs text-gray-500 mt-1">
                Templates tied to a panel type will be suggested when creating MOs for that type
              </p>
            </div>
            
            <div className="space-y-3">
              {extractedVariables.map((variable) => (
                <div key={variable.variable_name} className="flex items-center gap-4 p-3 border rounded-lg">
                  <div className="flex-1">
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Template Variable: <code className="text-blue-600">{`{${variable.variable_name}}`}</code>
                    </label>
                    <p className="text-xs text-gray-500">Type: {variable.variable_type}</p>
                  </div>
                  
                  <div className="flex-1">
                    <Select
                      label="Map to System Field"
                      options={[
                        { value: '', label: '-- Not Mapped --' },
                        ...Object.entries(systemFields).map(([key, label]) => ({
                          value: key,
                          label: `${label} (${key})`
                        }))
                      ]}
                      value={variableMappings[variable.variable_name] || ''}
                      onChange={(value) => {
                        setVariableMappings(prev => ({
                          ...prev,
                          [variable.variable_name]: value
                        }));
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
            
            <div className="flex gap-3 pt-4 border-t">
              <Button
                onClick={() => {
                  setShowMappingModal(false);
                  setPendingTemplateImport(null);
                  setSelectedPanelType('');
                }}
                variant="secondary"
              >
                Cancel
              </Button>
              <Button
                onClick={handleCompleteMapping}
                disabled={extractedVariables.some(v => !variableMappings[v.variable_name])}
              >
                Import Template
              </Button>
            </div>
          </div>
        </Modal>
        
        {/* Template View Modal */}
        <Modal
          isOpen={showTemplateViewModal}
          onClose={() => {
            setShowTemplateViewModal(false);
            setViewingTemplate(null);
          }}
          title={`Template: ${viewingTemplate?.name || ''}`}
          size="xl"
        >
          {viewingTemplate && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700">Name</label>
                  <p className="mt-1 text-sm text-gray-900">{viewingTemplate.name}</p>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700">Panel Type</label>
                  <p className="mt-1 text-sm text-gray-900">
                    {viewingTemplate.panel_type || <span className="text-gray-400">Universal (All Types)</span>}
                  </p>
                </div>
                {viewingTemplate.created_at && (
                  <div>
                    <label className="block text-sm font-medium text-gray-700">Created</label>
                    <p className="mt-1 text-sm text-gray-900">
                      {new Date(viewingTemplate.created_at).toLocaleString()}
                    </p>
                  </div>
                )}
              </div>
              
              {viewingTemplate.variables && viewingTemplate.variables.length > 0 && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Variable Mappings</label>
                  <div className="border rounded-lg overflow-hidden">
                    <table className="min-w-full divide-y divide-gray-200">
                      <thead className="bg-gray-50">
                        <tr>
                          <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Variable</th>
                          <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Type</th>
                          <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Mapped To</th>
                        </tr>
                      </thead>
                      <tbody className="bg-white divide-y divide-gray-200">
                        {viewingTemplate.variables.map((variable: any, index: number) => (
                          <tr key={index}>
                            <td className="px-4 py-3 text-sm text-gray-900">
                              <code className="text-blue-600">{`{${variable.variable_name}}`}</code>
                            </td>
                            <td className="px-4 py-3 text-sm text-gray-500">{variable.variable_type || 'TEXT'}</td>
                            <td className="px-4 py-3 text-sm text-gray-900">
                              {variable.validation_rules?.system_field ? (
                                <span className="text-green-600">
                                  {systemFields[variable.validation_rules.system_field] || variable.validation_rules.system_field}
                                </span>
                              ) : (
                                <span className="text-gray-400">Not mapped</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
              
              {/* Preview Section */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="block text-sm font-medium text-gray-700">Label Preview</label>
                  <Button
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      console.log('[Button onClick] Generate Preview button clicked', {
                        disabled: templatePreviewLoading || !viewingTemplate?.current_version?.zpl_content,
                        templatePreviewLoading,
                        hasZplContent: !!viewingTemplate?.current_version?.zpl_content,
                        viewingTemplate: !!viewingTemplate
                      });
                      handleGenerateTemplatePreview();
                    }}
                    disabled={templatePreviewLoading || !viewingTemplate?.current_version?.zpl_content}
                    size="sm"
                    variant="secondary"
                  >
                    {templatePreviewLoading ? 'Generating...' : 'Generate Preview'}
                  </Button>
                </div>
                
                {templatePreviewLoading && (
                  <div className="border rounded-lg p-8 bg-gray-50 flex items-center justify-center">
                    <div className="text-center">
                      <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto mb-2"></div>
                      <p className="text-sm text-gray-600">Generating preview...</p>
                    </div>
                  </div>
                )}
                
                {templatePreviewError && (
                  <div className="border border-red-200 rounded-lg p-4 bg-red-50">
                    <p className="text-sm text-red-700">{templatePreviewError}</p>
                  </div>
                )}
                
                {templatePreviewData && !templatePreviewLoading && (
                  <div className="space-y-4">
                    {templatePreviewData.previewImage && typeof templatePreviewData.previewImage === 'string' && (
                      <div className="border rounded-lg p-4 bg-gray-50">
                        <h4 className="text-sm font-medium text-gray-700 mb-2">Visual Preview</h4>
                        <div className="flex items-center justify-center bg-white p-4 rounded border">
                          <img
                            src={templatePreviewData.previewImage}
                            alt="Template preview"
                            className="max-w-full h-auto shadow-lg"
                            onError={(e) => {
                              console.error('Failed to load preview image:', e);
                            }}
                          />
                        </div>
                      </div>
                    )}
                    
                    {templatePreviewData.pdfUrl && (
                      <div>
                        <h4 className="text-sm font-medium text-gray-700 mb-2">PDF Preview</h4>
                        <a
                          href={templatePreviewData.pdfUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-blue-600 hover:text-blue-800 underline text-sm"
                        >
                          Open PDF Preview
                        </a>
                      </div>
                    )}
                    
                    {!templatePreviewData?.previewImage && !templatePreviewData?.pdfUrl && (
                      <div className="border-2 border-blue-300 rounded-lg p-5 bg-gradient-to-br from-blue-50 to-indigo-50 shadow-md">
                        <div className="flex items-start gap-3 mb-4">
                          <div className="text-3xl">📋</div>
                          <div className="flex-1">
                            <h4 className="text-base font-bold text-blue-900 mb-2">
                              View Your Label in Labelary Viewer
                            </h4>
                            <p className="text-sm text-blue-800 mb-2">
                              {templatePreviewData?.zpl 
                                ? 'Preview image generation was not available. Use the Labelary online viewer to see your label preview:'
                                : 'Preview image generation failed. Use the Labelary online viewer to preview your label:'}
                            </p>
                          </div>
                        </div>
                        <div className="flex flex-col gap-3">
                          {templatePreviewData?.labelaryViewerUrl ? (
                            <a
                              href={templatePreviewData.labelaryViewerUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-block px-6 py-3 bg-blue-600 text-white rounded hover:bg-blue-700 text-base font-medium text-center shadow-md hover:shadow-lg transition-shadow"
                            >
                              📋 Open Labelary Viewer with Your ZPL →
                            </a>
                          ) : (
                            <a
                              href="https://labelary.com/viewer.html"
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-block px-6 py-3 bg-blue-600 text-white rounded hover:bg-blue-700 text-base font-medium text-center shadow-md hover:shadow-lg transition-shadow"
                            >
                              📋 Open Labelary ZPL Viewer →
                            </a>
                          )}
                          {templatePreviewData?.zpl && (
                            <button
                              onClick={() => {
                                if (templatePreviewData?.zpl) {
                                  navigator.clipboard.writeText(templatePreviewData.zpl);
                                  showSuccess('ZPL code copied to clipboard!');
                                }
                              }}
                              className="px-6 py-3 bg-gray-600 text-white rounded hover:bg-gray-700 text-base font-medium shadow-md hover:shadow-lg transition-shadow"
                            >
                              📄 Copy ZPL Code to Clipboard
                            </button>
                          )}
                        </div>
                        <p className="text-xs text-yellow-700 mt-4">
                          {templatePreviewData?.labelaryViewerUrl 
                            ? 'The link above will open Labelary viewer in a new tab with your ZPL pre-loaded. If it doesn\'t work, use the "Copy ZPL Code" button and paste it manually into the viewer.'
                            : 'Use the "Copy ZPL Code" button above and paste it into the Labelary viewer to see your label preview.'}
                        </p>
                      </div>
                    )}
                  </div>
                )}
                
                {!templatePreviewData && !templatePreviewLoading && !templatePreviewError && (
                  <div className="border rounded-lg p-4 bg-gray-50 text-center">
                    <p className="text-sm text-gray-600 mb-2">Click "Generate Preview" to see a visual preview of this label</p>
                  </div>
                )}
              </div>
              
              <div className="flex gap-3 pt-4 border-t">
                <Button
                  onClick={() => {
                    setShowTemplateViewModal(false);
                    setViewingTemplate(null);
                  }}
                  variant="secondary"
                >
                  Close
                </Button>
                <Button
                  onClick={() => {
                    setShowTemplateViewModal(false);
                    handleEditTemplate(String(viewingTemplate.id));
                  }}
                >
                  <PencilIcon className="h-4 w-4 mr-2" />
                  Edit Template
                </Button>
              </div>
            </div>
          )}
        </Modal>
        
        {/* Template Edit Modal */}
        <Modal
          isOpen={showTemplateEditModal}
          onClose={() => {
            setShowTemplateEditModal(false);
            setEditingTemplate(null);
            setEditingTemplateName('');
            setEditingZPL('');
            setEditingVariableMappings({});
            setSelectedPanelType('');
          }}
          title={`Edit Template: ${editingTemplate?.name || ''}`}
          size="xl"
        >
          {editingTemplate && (
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Template Name</label>
                <Input
                  value={editingTemplateName}
                  onChange={(e) => setEditingTemplateName(e.target.value)}
                  placeholder="Enter template name..."
                />
              </div>
              
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Panel Type</label>
                <Select
                  options={[
                    { value: '', label: '-- Universal (All Panel Types) --' },
                    ...PANEL_TYPE_OPTIONS.map(opt => ({ value: opt.value, label: opt.label }))
                  ]}
                  value={selectedPanelType}
                  onChange={(value) => setSelectedPanelType(value)}
                  placeholder="Select panel type..."
                />
                <p className="text-xs text-gray-500 mt-1">
                  Templates tied to a panel type will be suggested when creating MOs for that type
                </p>
              </div>
              
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">ZPL Content</label>
                <textarea
                  value={editingZPL}
                  onChange={(e) => setEditingZPL(e.target.value)}
                  className="w-full h-64 p-3 border border-gray-300 rounded-lg font-mono text-sm"
                  placeholder="Enter ZPL code..."
                />
              </div>
              
              {editingTemplate.variables && editingTemplate.variables.length > 0 && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Variable Mappings</label>
                  <div className="space-y-3 border rounded-lg p-4">
                    {editingTemplate.variables.map((variable: any) => (
                      <div key={variable.variable_name} className="flex items-center gap-4">
                        <div className="flex-1">
                          <label className="block text-sm font-medium text-gray-700 mb-1">
                            <code className="text-blue-600">{`{${variable.variable_name}}`}</code>
                            <span className="ml-2 text-xs text-gray-500">({variable.variable_type})</span>
                          </label>
                        </div>
                        <div className="flex-1">
                          <Select
                            options={[
                              { value: '', label: '-- Not Mapped --' },
                              ...Object.entries(systemFields).map(([key, label]) => ({
                                value: key,
                                label: `${label} (${key})`
                              }))
                            ]}
                            value={editingVariableMappings[variable.variable_name] || ''}
                            onChange={(value) => {
                              setEditingVariableMappings(prev => ({
                                ...prev,
                                [variable.variable_name]: value
                              }));
                            }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              
              <div className="flex gap-3 pt-4 border-t">
                <Button
                  onClick={() => {
                    setShowTemplateEditModal(false);
                    setEditingTemplate(null);
                    setEditingTemplateName('');
                    setEditingZPL('');
                    setEditingVariableMappings({});
                  }}
                  variant="secondary"
                >
                  Cancel
                </Button>
                <Button
                  onClick={handleSaveTemplate}
                  disabled={savingTemplate || !editingZPL.trim() || !editingTemplateName.trim()}
                >
                  {savingTemplate ? 'Saving...' : 'Save Changes'}
                </Button>
              </div>
            </div>
          )}
        </Modal>
      </div>
    </div>
  );
}
