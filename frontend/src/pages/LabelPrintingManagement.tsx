import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  PrinterIcon,
  DocumentTextIcon,
  QrCodeIcon,
  CubeIcon,
  ClockIcon,
  CheckCircleIcon,
  CogIcon,
  PlayIcon,
  PauseIcon,
  TrashIcon,
  EyeIcon,
  ArrowUpTrayIcon
} from '@heroicons/react/24/outline';
import { useAuth } from '../contexts/AuthContext';
import { labelPrintingApi } from '../services/labelPrintingApi';
import type {
  Printer,
  PrinterStatus,
  PrinterStatistics,
  PrintQueueStatus,
  PrintJob,
  PrintJobPriority,
  PrintJobType,
  TemplateSummary,
  TemplateCategory,
  TemplateDetail,
  TemplatePreviewResponse,
  ManufacturingOrderSummary,
  PalletSummary
} from '../services/labelPrintingApi';

export default function LabelPrintingManagement() {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState('dashboard');
  const [printJobs, setPrintJobs] = useState<PrintJob[]>([]);
  const [printers, setPrinters] = useState<Printer[]>([]);
  const [templates, setTemplates] = useState<TemplateSummary[]>([]);
  const [categories, setCategories] = useState<TemplateCategory[]>([]);
  const [selectedJobs, setSelectedJobs] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [checkingPrinterId, setCheckingPrinterId] = useState<string | null>(null);
  const [queueStatus, setQueueStatus] = useState<PrintQueueStatus | null>(null);
  const [statistics, setStatistics] = useState<PrinterStatistics | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [jobModalOpen, setJobModalOpen] = useState(false);
  const [jobType, setJobType] = useState<PrintJobType>('panel');
  const [jobPriority, setJobPriority] = useState<PrintJobPriority>('medium');
  const [selectedPrinterId, setSelectedPrinterId] = useState<string>('');
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>('');
  const [jobDescription, setJobDescription] = useState<string>('');
  const [isSubmittingJob, setIsSubmittingJob] = useState(false);
  const [jobError, setJobError] = useState<string | null>(null);
  const [pollingErrorCount, setPollingErrorCount] = useState(0);
  const [templateDetail, setTemplateDetail] = useState<TemplateDetail | null>(null);
  const [templateModalOpen, setTemplateModalOpen] = useState(false);
  const [templateLoading, setTemplateLoading] = useState(false);
  const [templateError, setTemplateError] = useState<string | null>(null);
  const [previewDataInput, setPreviewDataInput] = useState<string>('{\n  "description": "Sample label"\n}');
  const [previewResult, setPreviewResult] = useState<TemplatePreviewResponse | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [manufacturingOrders, setManufacturingOrders] = useState<ManufacturingOrderSummary[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [ordersError, setOrdersError] = useState<string | null>(null);
  const [selectedOrderId, setSelectedOrderId] = useState<number | null>(null);
  const [orderPallets, setOrderPallets] = useState<PalletSummary[]>([]);
  const [palletsLoading, setPalletsLoading] = useState(false);
  const [palletsError, setPalletsError] = useState<string | null>(null);
  const [selectedPalletIds, setSelectedPalletIds] = useState<number[]>([]);
  const [batchPrinterId, setBatchPrinterId] = useState<string>('');
  const [batchPriority, setBatchPriority] = useState<PrintJobPriority>('medium');
  const [batchTemplateId, setBatchTemplateId] = useState<string>('');
  const [batchSubmitting, setBatchSubmitting] = useState(false);
  const [batchMessage, setBatchMessage] = useState<string | null>(null);
  const templateFileInputRef = useRef<HTMLInputElement>(null);
  const [isImporting, setIsImporting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);

  // Debug: Log when templates tab is active
  useEffect(() => {
    if (activeTab === 'templates') {
      console.log('Templates tab is active');
      console.log('File input ref:', templateFileInputRef.current);
    }
  }, [activeTab]);

  const selectedOrder = useMemo(
    () => manufacturingOrders.find((order) => order.id === selectedOrderId) ?? null,
    [manufacturingOrders, selectedOrderId]
  );

  const palletTemplates = useMemo(
    () =>
      templates.filter(
        (template) =>
          template.template_type?.toLowerCase() === 'pallet' ||
          template.label_type?.toLowerCase() === 'pallet'
      ),
    [templates]
  );

  useEffect(() => {
    if (!batchPrinterId && printers.length > 0) {
      setBatchPrinterId(printers[0].id);
    }
  }, [printers, batchPrinterId]);

  useEffect(() => {
    if (!batchTemplateId && palletTemplates.length > 0) {
      setBatchTemplateId(String(palletTemplates[0].id));
    }
  }, [batchTemplateId, palletTemplates]);

  const closeTemplateModal = useCallback(() => {
    setTemplateModalOpen(false);
    setTemplateDetail(null);
    setTemplateError(null);
    setPreviewResult(null);
    setPreviewError(null);
  }, []);

  const handleImportTemplateClick = useCallback((e?: React.MouseEvent<HTMLButtonElement>) => {
    e?.preventDefault();
    e?.stopPropagation();
    
    console.log('=== Import Template Button Clicked ===');
    console.log('Ref current:', templateFileInputRef.current);
    console.log('Button disabled:', isImporting);
    
    if (isImporting) {
      console.warn('Import already in progress');
      return;
    }
    
    if (!templateFileInputRef.current) {
      console.error('ERROR: File input ref is not attached!');
      alert('Error: File input not initialized. Please refresh the page.');
      return;
    }
    
    try {
      console.log('Attempting to trigger file input click...');
      templateFileInputRef.current.click();
      console.log('File input click() method called successfully');
    } catch (error) {
      console.error('ERROR triggering file input:', error);
      alert('Error opening file dialog. Please check browser console.');
    }
  }, [isImporting]);

  const handleTemplateFileSelect = useCallback(async (event: React.ChangeEvent<HTMLInputElement>) => {
    console.log('=== handleTemplateFileSelect called ===');
    console.log('Event:', event);
    console.log('Files:', event.target.files);
    
    const file = event.target.files?.[0];
    if (!file) {
      console.log('No file selected - file input was cleared or canceled');
      return;
    }
    console.log('File selected:', file.name, 'Size:', file.size, 'Type:', file.type);

    setIsImporting(true);
    setImportError(null);
    setError(null);

    try {
      // Read file content
      const fileContent = await file.text();
      const fileName = file.name.toLowerCase();

      // Determine file type and process accordingly
      if (fileName.endsWith('.json')) {
        // JSON template file
        const templateData = JSON.parse(fileContent);
        
        // Extract variables from ZPL if present
        let variables: Record<string, unknown> | undefined;
        if (templateData.initial_version?.zpl_content) {
          try {
            const extracted = await labelPrintingApi.extractVariables(templateData.initial_version.zpl_content);
            variables = extracted.variables.reduce((acc: Record<string, unknown>, v: any) => {
              acc[v.variable_name] = v.default_value || '';
              return acc;
            }, {});
          } catch (err) {
            console.warn('Failed to extract variables from ZPL', err);
          }
        }

        // Create template using API
        const payload = {
          name: templateData.name || file.name.replace(/\.json$/i, ''),
          description: templateData.description,
          template_type: templateData.template_type,
          label_type: templateData.label_type,
          width_mm: templateData.width_mm,
          height_mm: templateData.height_mm,
          is_active: templateData.is_active !== false,
          is_default: templateData.is_default || false,
          category_id: templateData.category_id,
          initial_version: {
            version_number: templateData.initial_version?.version_number || 1,
            zpl_content: templateData.initial_version?.zpl_content,
            pdf_content: templateData.initial_version?.pdf_content,
            html_content: templateData.initial_version?.html_content,
            custom_content: templateData.initial_version?.custom_content,
            variables: templateData.initial_version?.variables || variables
          }
        };

        await labelPrintingApi.createTemplate(payload);

        // Refresh templates list
        await loadData();

        // Show success message
        setBatchMessage(`Template "${payload.name}" imported successfully!`);

        setError(null);
      } else if (fileName.endsWith('.zpl') || fileName.endsWith('.txt')) {
        // ZPL file - create template with ZPL content
        const templateName = file.name.replace(/\.(zpl|txt)$/i, '');
        
        // Try to extract variables
        let variables: Record<string, unknown> | undefined;
        try {
          const extracted = await labelPrintingApi.extractVariables(fileContent);
          variables = extracted.variables.reduce((acc: Record<string, unknown>, v: any) => {
            acc[v.variable_name] = v.default_value || '';
            return acc;
          }, {});
        } catch (err) {
          console.warn('Failed to extract variables from ZPL', err);
        }

        const payload = {
          name: templateName,
          description: `Imported from ${file.name}`,
          template_type: 'custom',
          label_type: 'custom',
          is_active: true,
          is_default: false,
          initial_version: {
            version_number: 1,
            zpl_content: fileContent,
            variables: variables || {}
          }
        };

        await labelPrintingApi.createTemplate(payload);

        // Refresh templates list
        await loadData();

        // Show success message
        setBatchMessage(`Template "${payload.name}" imported successfully!`);

        setError(null);
      } else {
        throw new Error('Unsupported file type. Please upload a .json, .zpl, or .txt file.');
      }

    } catch (err) {
      console.error('Failed to import template', err);
      const errorMessage = err instanceof Error ? err.message : 'Failed to import template. Please check the file format and try again.';
      setImportError(errorMessage);
      setError(errorMessage);
    } finally {
      // Always reset file input, regardless of success or failure
      if (templateFileInputRef.current) {
        console.log('Clearing file input - before:', templateFileInputRef.current.files?.[0]?.name);
        // Clear the file input by resetting its value and forcing a re-render
        templateFileInputRef.current.value = '';
        // For some browsers, we need to dispatch a change event to properly clear the display
        const event = new Event('change', { bubbles: true });
        templateFileInputRef.current.dispatchEvent(event);
        console.log('Clearing file input - after:', templateFileInputRef.current.files?.[0]?.name);
      }
      setIsImporting(false);
    }
  }, [loadData]);

  const fetchOrders = useCallback(async () => {
    if (ordersLoading) {
      return;
    }
    setOrdersLoading(true);
    setOrdersError(null);
    try {
      const orders = await labelPrintingApi.getManufacturingOrders({ status: 'ACTIVE,DRAFT' });
      setManufacturingOrders(orders);
      if (orders.length === 0) {
        setSelectedOrderId(null);
        setOrderPallets([]);
        setSelectedPalletIds([]);
      } else if (!selectedOrderId || !orders.some((order) => order.id === selectedOrderId)) {
        setSelectedOrderId(orders[0].id);
      }
    } catch (err) {
      console.error('Failed to load manufacturing orders', err);
      setOrdersError('Unable to load manufacturing orders. Please try again.');
    } finally {
      setOrdersLoading(false);
    }
  }, [ordersLoading, selectedOrderId]);

  const fetchOrderPallets = useCallback(
    async (orderId: number) => {
      setPalletsLoading(true);
      setPalletsError(null);
      try {
        const { pallets } = await labelPrintingApi.getPalletsForManufacturingOrder(orderId, { limit: 200 });
        setOrderPallets(pallets);
        setSelectedPalletIds([]);
      } catch (err) {
        console.error('Failed to load pallets for manufacturing order', err);
        setPalletsError('Unable to load pallets for this manufacturing order.');
        setOrderPallets([]);
      } finally {
        setPalletsLoading(false);
      }
    },
    []
  );

  const togglePalletSelection = useCallback((palletId: number) => {
    setSelectedPalletIds((prev) =>
      prev.includes(palletId) ? prev.filter((id) => id !== palletId) : [...prev, palletId]
    );
  }, []);

  const toggleSelectAllPallets = useCallback(() => {
    setSelectedPalletIds((prev) => {
      if (prev.length === orderPallets.length) {
        return [];
      }
      return orderPallets.map((pallet) => pallet.id);
    });
  }, [orderPallets]);

  useEffect(() => {
    setSelectedPalletIds([]);
    setBatchMessage(null);
    // Clear pallets immediately when MO changes to prevent showing stale data
    setOrderPallets([]);
  }, [selectedOrderId]);

  useEffect(() => {
    if (activeTab !== 'orders') {
      setBatchMessage(null);
      return;
    }
    if (!ordersLoading && manufacturingOrders.length === 0) {
      fetchOrders();
    }
  }, [activeTab, ordersLoading, manufacturingOrders.length, fetchOrders]);

  useEffect(() => {
    // Only fetch pallets when orders tab is active AND an MO is selected
    if (activeTab === 'orders' && selectedOrderId != null) {
      fetchOrderPallets(selectedOrderId);
    } else if (activeTab === 'orders' && selectedOrderId == null) {
      // Clear pallets when no MO is selected
      setOrderPallets([]);
      setSelectedPalletIds([]);
    }
  }, [activeTab, selectedOrderId, fetchOrderPallets]);

  const loadData = useCallback(async () => {
    setError(null);
    try {
      const [statsResponse, queueResponse, jobsResponse, printersResponse, templatesResponse, categoriesResponse] =
        await Promise.all([
          labelPrintingApi.getPrinterStatistics().catch((err) => {
            console.error('Failed to load printer statistics', err);
            return null;
          }),
          labelPrintingApi.getPrintQueue().catch((err) => {
            console.error('Failed to load print queue', err);
            return null;
          }),
          labelPrintingApi.getPrintJobs({ limit: 25 }).catch((err) => {
            console.error('Failed to load print jobs', err);
            return { data: [], pagination: { total: 0, limit: 25, offset: 0 } };
          }),
          labelPrintingApi.getPrinters().catch((err) => {
            console.error('Failed to load printers', err);
            return [];
          }),
          labelPrintingApi.getTemplates().catch((err) => {
            console.error('Failed to load templates', err);
            return [];
          }),
          labelPrintingApi.getTemplateCategories().catch((err) => {
            console.error('Failed to load template categories', err);
            return [];
          })
        ]);

      setStatistics(statsResponse);
      setQueueStatus(queueResponse ?? statsResponse?.queueStatus ?? null);
      setPrintJobs((jobsResponse?.data as PrintJob[]) ?? []);
      setPrinters(printersResponse);
      setTemplates(templatesResponse);
      setCategories(categoriesResponse);

    } catch (err) {
      console.error('Failed to load label printing data', err);
      setError('Unable to load label printing data. Please try again.');
    }
  }, []);

  useEffect(() => {
    let isMounted = true;
    const initialize = async () => {
      setIsLoading(true);
      await loadData();
      if (isMounted) {
        setIsLoading(false);
      }
    };
    initialize();
    return () => {
      isMounted = false;
    };
  }, [loadData]);

  const handleRefresh = useCallback(async () => {
    setIsRefreshing(true);
    await loadData();
    setIsRefreshing(false);
  }, [loadData]);

  const openTemplateDetail = useCallback(async (templateId: number | string) => {
    setTemplateLoading(true);
    setTemplateError(null);
    setPreviewResult(null);
    setPreviewError(null);
    try {
      const detail = await labelPrintingApi.getTemplateById(templateId);
      setTemplateDetail(detail);
      setTemplateModalOpen(true);
      const initialData = detail?.current_version?.variables
        ? JSON.stringify(detail.current_version.variables, null, 2)
        : '{\n  "description": "Sample label"\n}';
      setPreviewDataInput(initialData);
    } catch (err) {
      console.error('Failed to load template detail', err);
      setTemplateError('Unable to load template details. Please try again.');
    } finally {
      setTemplateLoading(false);
    }
  }, []);

  const refreshQueueStatus = useCallback(async () => {
    // Don't poll if tab is not visible
    if (document.hidden) {
      return;
    }

    try {
      const [queueResponse, statsResponse, jobsResponse] = await Promise.all([
        labelPrintingApi.getPrintQueue().catch((err: any) => {
          if (err?.status === 429) {
            console.warn('[Polling] Rate limited on getPrintQueue, skipping');
          }
          return null;
        }),
        labelPrintingApi.getPrinterStatistics().catch((err: any) => {
          if (err?.status === 429) {
            console.warn('[Polling] Rate limited on getPrinterStatistics, skipping');
          }
          return null;
        }),
        labelPrintingApi.getPrintJobs({ limit: 25 }).catch((err: any) => {
          if (err?.status === 429) {
            console.warn('[Polling] Rate limited on getPrintJobs, skipping');
          }
          return { data: [] };
        })
      ]);

      if (queueResponse) {
        setQueueStatus(queueResponse);
      } else if (statsResponse?.queueStatus) {
        setQueueStatus(statsResponse.queueStatus);
      }
      if (statsResponse) {
        setStatistics(statsResponse);
      }
      if (jobsResponse?.data) {
        const jobs = jobsResponse.data as PrintJob[];
        setPrintJobs(jobs);
        setSelectedJobs((prev) => prev.filter((id) => jobs.some((job) => job.id === id)));
      }
      setPollingErrorCount(0);
    } catch (err: any) {
      console.error('Failed to refresh label printing queue status', err);
      if (err?.status === 429) {
        console.warn('[Polling] Rate limited, will back off');
        setPollingErrorCount((prev) => prev + 10); // Large increment to trigger backoff
      } else {
        setPollingErrorCount((prev) => {
          const next = prev + 1;
          if (next >= 3) {
            setError('Live queue updates are failing. Manual refresh may be required.');
          }
          return next;
        });
      }
    }
  }, []);

  useEffect(() => {
    // Don't poll if we're on a different tab
    if (activeTab !== 'dashboard' && activeTab !== 'jobs') {
      return;
    }

    let timeoutId: NodeJS.Timeout;
    
    const scheduleNextPoll = () => {
      // Adaptive polling: slower when rate limited
      const baseInterval = 10000; // 10 seconds
      const backoffMultiplier = pollingErrorCount > 0 ? Math.min(4, Math.pow(2, Math.min(Math.floor(pollingErrorCount / 3), 2))) : 1;
      const pollInterval = Math.min(60000, baseInterval * backoffMultiplier); // Max 60 seconds
      
      timeoutId = setTimeout(() => {
        refreshQueueStatus();
        scheduleNextPoll();
      }, pollInterval);
    };

    // Initial poll
    refreshQueueStatus();
    scheduleNextPoll();

    // Also poll when tab becomes visible
    const handleVisibilityChange = () => {
      if (!document.hidden && (activeTab === 'dashboard' || activeTab === 'jobs')) {
        refreshQueueStatus();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      clearTimeout(timeoutId);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [refreshQueueStatus, pollingErrorCount, activeTab]);

  const queuePalletJobs = useCallback(
    async (palletIds: number[]) => {
      if (!selectedOrderId) {
        setBatchMessage('Select a manufacturing order before queuing pallet sheets.');
        return;
      }
      if (!batchPrinterId) {
        setBatchMessage('Select a printer to queue pallet sheets.');
        return;
      }
      if (palletIds.length === 0) {
        setBatchMessage('Select at least one pallet to queue.');
        return;
      }
      if (batchSubmitting) {
        return;
      }

      setBatchSubmitting(true);
      setBatchMessage(null);
      try {
        const orderNumber = selectedOrder?.orderNumber ?? '';
        const templateIdValue = batchTemplateId ? batchTemplateId : undefined;

        await Promise.all(
          palletIds.map(async (palletId) => {
            const pallet = orderPallets.find((p) => p.id === palletId);
            if (!pallet) return;

            await labelPrintingApi.addPrintJob({
              type: 'pallet',
              printerId: batchPrinterId,
              priority: batchPriority,
              data: {
                palletId: pallet.id,
                palletNumber: pallet.palletNumber,
                manufacturingOrderId: selectedOrderId,
                manufacturingOrderNumber: orderNumber,
                panelCount: pallet.currentPanelCount,
                capacity: pallet.maxCapacity,
                status: pallet.status,
                lineAssignment: pallet.lineAssignment ?? null,
                completedAt: pallet.completedAt ?? null
              },
              ...(templateIdValue ? { template: templateIdValue } : {}),
              metadata: {
                manufacturingOrderId: selectedOrderId,
                palletId: pallet.id,
                orderNumber,
                source: 'orders-tab'
              }
            });
          })
        );

        const successMessage =
          palletIds.length === 1
            ? `Queued pallet ${
                orderPallets.find((pallet) => pallet.id === palletIds[0])?.palletNumber ?? ''
              } for printing.`
            : `Queued ${palletIds.length} pallets for printing.`;
        setBatchMessage(successMessage);
        setSelectedPalletIds((prev) => prev.filter((id) => !palletIds.includes(id)));
        await refreshQueueStatus();
        await fetchOrderPallets(selectedOrderId);
      } catch (err) {
        console.error('Failed to queue pallet print jobs', err);
        setBatchMessage('Failed to queue pallet print jobs. Please try again.');
      } finally {
        setBatchSubmitting(false);
      }
    },
    [
      selectedOrderId,
      batchPrinterId,
      batchPriority,
      batchTemplateId,
      batchSubmitting,
      selectedOrder,
      orderPallets,
      refreshQueueStatus,
      fetchOrderPallets
    ]
  );

  const handleBatchPrintPalletSheets = useCallback(async () => {
    await queuePalletJobs(selectedPalletIds);
  }, [queuePalletJobs, selectedPalletIds]);

  const handleQueueSinglePallet = useCallback(
    async (palletId: number) => {
      await queuePalletJobs([palletId]);
    },
    [queuePalletJobs]
  );

  const handlePrinterCheck = useCallback(
    async (printerId: string) => {
      setCheckingPrinterId(printerId);
      try {
        const response = await labelPrintingApi.checkPrinterConnectivity(printerId);
        const result = response?.data;
        const updatedStatus: PrinterStatus =
          result?.status ?? (result?.isOnline ? 'online' : 'offline');
        setPrinters((prev) =>
          prev.map((printer) =>
            printer.id === printerId
              ? {
                  ...printer,
                  status: updatedStatus,
                  lastSeen: result?.lastSeen ?? new Date().toISOString(),
                  lastError: result?.isOnline ? null : result?.message ?? printer.lastError ?? null
                }
              : printer
          )
        );
        if (!result?.isOnline) {
          setError(result?.message ?? 'Printer appears to be offline.');
        }
      } catch (err) {
        console.error('Failed to check printer connectivity', err);
        setError('Failed to check printer connectivity. Please try again.');
      } finally {
        setCheckingPrinterId(null);
      }
    },
    []
  );

  const submitJob = useCallback(async () => {
    if (!selectedPrinterId) {
      setJobError('Please select a printer.');
      return;
    }
    setIsSubmittingJob(true);
    setJobError(null);
    try {
      const payload = {
        type: jobType,
        printerId: selectedPrinterId,
        priority: jobPriority,
        template: selectedTemplateId || undefined,
        data: {
          description: jobDescription || `${jobType} label printing job`,
          requestedBy: user?.username ?? 'unknown',
          submittedAt: new Date().toISOString()
        }
      };
      const job = await labelPrintingApi.addPrintJob(payload);
      setPrintJobs((prev) => {
        const next = [job, ...prev];
        return next.length > 20 ? next.slice(0, 20) : next;
      });
      setJobModalOpen(false);
      await handleRefresh();
    } catch (submissionError) {
      console.error('Failed to create print job', submissionError);
      setJobError(
        submissionError instanceof Error
          ? submissionError.message
          : 'Failed to create print job. Please try again.'
      );
    } finally {
      setIsSubmittingJob(false);
    }
  }, [
    selectedPrinterId,
    jobType,
    jobPriority,
    selectedTemplateId,
    jobDescription,
    user?.username,
    handleRefresh
  ]);

  const generatePreview = useCallback(async () => {
    console.log('[generatePreview] Called', { 
      templateDetail: !!templateDetail,
      templateId: templateDetail?.id,
      templateName: templateDetail?.name,
      previewDataInput: previewDataInput?.substring(0, 100)
    });
    
    if (!templateDetail) {
      console.warn('[generatePreview] No templateDetail, returning early');
      setPreviewError('No template selected. Please select a template first.');
      return;
    }
    
    setPreviewLoading(true);
    setPreviewError(null);
    setPreviewResult(null);
    
    try {
      const parsed = previewDataInput.trim()
        ? JSON.parse(previewDataInput)
        : {};
      
      console.log('[generatePreview] Parsed data:', parsed);
      
      const rawType = templateDetail.label_type || templateDetail.template_type || 'custom';
      const normalizedType = ['panel', 'pallet', 'custom'].includes(rawType?.toLowerCase() ?? '')
        ? (rawType.toLowerCase() as PrintJobType)
        : 'custom';
      
      console.log('[generatePreview] Requesting preview', {
        type: normalizedType,
        templateId: templateDetail.id,
        dataKeys: Object.keys(parsed)
      });
      
      const response = await labelPrintingApi.generateTemplatePreview({
        type: normalizedType,
        data: parsed,
        template: String(templateDetail.id)
      });
      
      console.log('[generatePreview] Preview response received:', {
        hasZpl: !!response?.zpl,
        hasPreviewImage: !!response?.previewImage,
        hasPdfUrl: !!response?.pdfUrl,
        warnings: response?.warnings?.length || 0
      });
      
      setPreviewResult(response);
    } catch (err: any) {
      console.error('Failed to generate template preview', err);
      if (err instanceof SyntaxError) {
        setPreviewError('Preview data must be valid JSON.');
      } else if (err?.status === 429) {
        const retryAfter = err?.data?.retryAfter || err?.data?.error?.retryAfter || 60;
        setPreviewError(`Rate limit exceeded. Please wait ${retryAfter} seconds before trying again. The page is polling too frequently.`);
        console.error('[Preview] Rate limited - too many requests');
      } else {
        // Extract error message from API error response
        const errorMessage = err?.data?.error?.message || 
                            err?.data?.error?.details || 
                            err?.message || 
                            'Failed to generate preview. Please check the data and try again.';
        setPreviewError(errorMessage);
        console.error('Preview generation error details:', {
          error: err,
          errorData: err?.data,
          errorCode: err?.data?.error?.code,
          status: err?.status
        });
      }
    } finally {
      setPreviewLoading(false);
    }
  }, [previewDataInput, templateDetail]);

  const handlePrintJob = (type: PrintJobType) => {
    setJobType(type);
    setJobPriority(type === 'panel' ? 'high' : type === 'pallet' ? 'medium' : 'low');
    const defaultPrinter =
      printers.find((printer) =>
        type === 'panel' ? printer.type === 'ZEBRA' : true
      ) ?? printers[0];
    setSelectedPrinterId(defaultPrinter?.id ?? '');
    const matchingTemplate = templates.find(
      (template) =>
        template.template_type?.toLowerCase() === type ||
        template.label_type?.toLowerCase() === type
    );
    setSelectedTemplateId(matchingTemplate ? String(matchingTemplate.id) : '');
    setJobDescription('');
    setJobError(null);
    setJobModalOpen(true);
  };

  const handleJobAction = useCallback(async (jobId: string, action: 'pause' | 'resume' | 'cancel') => {
    if (action !== 'cancel') {
      setError('Pause and resume controls are not yet supported by the backend service.');
      return;
    }
    try {
      const cancelled = await labelPrintingApi.cancelPrintJob(jobId);
      setPrintJobs((prev) =>
        prev.map((job) =>
          job.id === jobId
            ? {
                ...job,
                status: cancelled.status ?? 'cancelled',
                completedAt: cancelled.completedAt ?? new Date().toISOString(),
                error: cancelled.error ?? job.error ?? null
              }
            : job
        )
      );
      setSelectedJobs((prev) => prev.filter((id) => id !== jobId));
      await refreshQueueStatus();
    } catch (err) {
      console.error('Failed to cancel print job', err);
      setError('Failed to cancel the print job. Please try again.');
    }
  }, [refreshQueueStatus]);

  const handleBulkAction = useCallback(async (action: 'cancel') => {
    const ids = [...selectedJobs];
    for (const jobId of ids) {
      await handleJobAction(jobId, 'cancel');
    }
    setSelectedJobs([]);
  }, [handleJobAction, selectedJobs]);

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'completed': return 'text-green-600 bg-green-100';
      case 'printing': return 'text-blue-600 bg-blue-100';
      case 'pending': return 'text-yellow-600 bg-yellow-100';
      case 'queued': return 'text-yellow-600 bg-yellow-100';
      case 'retrying': return 'text-orange-600 bg-orange-100';
      case 'failed': return 'text-red-600 bg-red-100';
      case 'cancelled': return 'text-gray-500 bg-gray-200';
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

  const getPrinterStatusColor = (status: PrinterStatus | undefined) => {
    switch (status) {
      case 'online':
        return 'text-green-600 bg-green-100';
      case 'offline':
        return 'text-gray-600 bg-gray-200';
      case 'error':
        return 'text-red-600 bg-red-100';
      default:
        return 'text-gray-600 bg-gray-100';
    }
  };

  const pendingJobCount = queueStatus?.pendingJobs ?? 0;
  const printingJobCount = queueStatus?.printingJobs ?? 0;
  const completedJobCount = statistics?.successfulJobs ?? 0;
  const onlinePrinterCount = useMemo(
    () => printers.filter(printer => printer.status === 'online').length,
    [printers]
  );
  const offlinePrinters = useMemo(
    () => printers.filter(printer => printer.status === 'offline'),
    [printers]
  );
  const errorPrinters = useMemo(
    () => printers.filter(printer => printer.status === 'error'),
    [printers]
  );
  const canManagePrinters = useMemo(
    () => user?.role === 'QC_MANAGER' || user?.role === 'SYSTEM_ADMIN',
    [user?.role]
  );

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
                  onClick={handleRefresh}
                  disabled={isRefreshing}
                  className="inline-flex items-center px-4 py-2 border border-gray-300 text-sm font-medium rounded-md text-gray-700 bg-white hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:opacity-50"
                >
                  {isRefreshing ? (
                    <span className="flex items-center">
                      <svg className="animate-spin h-4 w-4 mr-2 text-blue-600" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none"></circle>
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4l3-3-3-3v4a8 8 0 100 16v-4l-3 3 3 3v-4a8 8 0 01-8-8z"></path>
                      </svg>
                      Refreshing
                    </span>
                  ) : (
                    'Refresh'
                  )}
                </button>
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
              { id: 'orders', name: 'Manufacturing Orders', icon: CubeIcon },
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
        {error && (
          <div className="mb-4 rounded-md bg-red-50 border border-red-200 p-4 text-sm text-red-700">
            {error}
          </div>
        )}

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
                          {pendingJobCount}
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
                          {printingJobCount}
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
                        <dt className="text-sm font-medium text-gray-500 truncate">Completed Jobs</dt>
                        <dd className="text-lg font-medium text-gray-900">
                          {completedJobCount}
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
                          {onlinePrinterCount}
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
                {printJobs.length === 0 ? (
                  <div className="text-center py-8 text-gray-500">
                    No recent print jobs available. Print jobs will appear here once submitted.
                  </div>
                ) : (
                <div className="overflow-hidden">
                  <table className="min-w-full divide-y divide-gray-200">
                    <thead className="bg-gray-50">
                      <tr>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Job
                        </th>
                          <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                            Printer
                          </th>
                          <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                            Submitted By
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
                          Actions
                        </th>
                      </tr>
                    </thead>
                    <tbody className="bg-white divide-y divide-gray-200">
                      {printJobs.slice(0, 5).map((job) => (
                        <tr key={job.id}>
                          <td className="px-6 py-4 whitespace-nowrap">
                            <div>
                                <div className="text-sm font-medium text-gray-900">{job.data?.description ?? job.type}</div>
                              <div className="text-sm text-gray-500">ID: {job.id}</div>
                            </div>
                          </td>
                            <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                              {job.printerId || '—'}
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                              {job.submittedBy ?? '—'}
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
                          <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                              {job.createdAt ? new Date(job.createdAt).toLocaleString() : '—'}
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-sm font-medium">
                            <div className="flex space-x-2">
                              <button className="text-blue-600 hover:text-blue-900">
                                <EyeIcon className="h-4 w-4" />
                              </button>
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
                )}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'orders' && (
          <div className="space-y-6">
            <div className="bg-white shadow rounded-lg p-6">
              <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4">
                <div className="w-full md:w-1/2">
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Manufacturing Order
                  </label>
                  {ordersLoading ? (
                    <div className="py-2 text-sm text-gray-500">Loading orders…</div>
                  ) : (
                    <select
                      value={selectedOrderId ?? ''}
                      onChange={(event) => {
                        const nextId = event.target.value ? Number(event.target.value) : null;
                        setSelectedOrderId(nextId);
                      }}
                      className="block w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                    >
                      <option value="">Select an order…</option>
                      {manufacturingOrders.map((order) => (
                        <option key={order.id} value={order.id}>
                          {order.orderNumber} • {order.status} • {order.completedQuantity}/{order.targetQuantity}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
                <div className="flex items-center gap-3">
                  <button
                    onClick={fetchOrders}
                    disabled={ordersLoading}
                    className="inline-flex items-center px-3 py-2 border border-gray-300 shadow-sm text-sm font-medium rounded-md text-gray-700 bg-white hover:bg-gray-50 disabled:opacity-60"
                  >
                    {ordersLoading ? 'Loading…' : 'Reload Orders'}
                  </button>
                  <button
                    onClick={() => {
                      if (selectedOrderId != null) {
                        fetchOrderPallets(selectedOrderId);
                      }
                    }}
                    disabled={selectedOrderId == null || palletsLoading}
                    className="inline-flex items-center px-3 py-2 border border-gray-300 shadow-sm text-sm font-medium rounded-md text-gray-700 bg-white hover:bg-gray-50 disabled:opacity-60"
                  >
                    {palletsLoading ? 'Loading…' : 'Reload Pallets'}
                  </button>
                </div>
              </div>
              {ordersError && (
                <div className="mt-4 rounded-md bg-red-50 border border-red-200 p-3 text-sm text-red-700">
                  {ordersError}
                </div>
              )}
              {selectedOrder && (
                <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div>
                    <p className="text-xs uppercase tracking-wide text-gray-500">Order Number</p>
                    <p className="text-sm font-medium text-gray-900">{selectedOrder.orderNumber}</p>
                  </div>
                  <div>
                    <p className="text-xs uppercase tracking-wide text-gray-500">Panel Type</p>
                    <p className="text-sm font-medium text-gray-900">{selectedOrder.panelType || '—'}</p>
                  </div>
                  <div>
                    <p className="text-xs uppercase tracking-wide text-gray-500">Progress</p>
                    <p className="text-sm font-medium text-gray-900">
                      {selectedOrder.completedQuantity} / {selectedOrder.targetQuantity}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs uppercase tracking-wide text-gray-500">Status</p>
                    <p className="inline-flex mt-1 px-2 py-1 text-xs font-semibold rounded-full bg-blue-100 text-blue-700">
                      {selectedOrder.status}
                    </p>
                  </div>
                </div>
              )}
              {!ordersLoading && manufacturingOrders.length === 0 && (
                <div className="mt-6 text-sm text-gray-500">
                  No active manufacturing orders available.
                </div>
              )}
            </div>

            <div className="bg-white shadow rounded-lg p-6">
              <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
                <div>
                  <h3 className="text-lg leading-6 font-medium text-gray-900">Pallets ready for printing</h3>
                  <p className="text-sm text-gray-500">
                    Select completed pallets to queue pallet sheet print jobs in batches.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <div>
                    <label className="block text-xs font-medium text-gray-500 uppercase tracking-wide mb-1">
                      Printer
                    </label>
                    <select
                      value={batchPrinterId}
                      onChange={(event) => setBatchPrinterId(event.target.value)}
                      className="rounded-md border border-gray-300 bg-white px-2 py-1 text-sm shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                    >
                      {printers.length === 0 && <option value="">No printers available</option>}
                      {printers.map((printer) => (
                        <option key={printer.id} value={printer.id}>
                          {printer.name} ({printer.type})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-500 uppercase tracking-wide mb-1">
                      Priority
                    </label>
                    <select
                      value={batchPriority}
                      onChange={(event) => setBatchPriority(event.target.value as PrintJobPriority)}
                      className="rounded-md border border-gray-300 bg-white px-2 py-1 text-sm shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                    >
                      <option value="low">Low</option>
                      <option value="medium">Medium</option>
                      <option value="high">High</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-500 uppercase tracking-wide mb-1">
                      Template
                    </label>
                    <select
                      value={batchTemplateId}
                      onChange={(event) => setBatchTemplateId(event.target.value)}
                      className="rounded-md border border-gray-300 bg-white px-2 py-1 text-sm shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                    >
                      <option value="">Default</option>
                      {palletTemplates.map((template) => (
                        <option key={template.id} value={template.id}>
                          {template.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <button
                    onClick={toggleSelectAllPallets}
                    disabled={orderPallets.length === 0}
                    className="inline-flex items-center px-3 py-2 border border-gray-300 shadow-sm text-sm font-medium rounded-md text-gray-700 bg-white hover:bg-gray-50 disabled:opacity-60"
                  >
                    {selectedPalletIds.length === orderPallets.length && orderPallets.length > 0
                      ? 'Clear Selection'
                      : 'Select All'}
                  </button>
                  <button
                    onClick={handleBatchPrintPalletSheets}
                    disabled={batchSubmitting || selectedPalletIds.length === 0}
                    className="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md text-white bg-green-600 hover:bg-green-700 disabled:opacity-60"
                  >
                    {batchSubmitting
                      ? 'Queuing…'
                      : selectedPalletIds.length > 0
                      ? `Queue ${selectedPalletIds.length} pallet${selectedPalletIds.length > 1 ? 's' : ''}`
                      : 'Queue Pallets'}
                  </button>
                </div>
              </div>
              {batchMessage && (
                <div className="mt-3 text-sm text-gray-600">
                  {batchMessage}
                </div>
              )}
              {palletsError && (
                <div className="mt-3 rounded-md bg-red-50 border border-red-200 p-3 text-sm text-red-700">
                  {palletsError}
                </div>
              )}
              {palletsLoading ? (
                <div className="py-10 text-center text-gray-500">Loading pallets…</div>
              ) : selectedOrderId == null ? (
                <div className="py-10 text-center text-gray-500">
                  Select a manufacturing order to view pallets.
                </div>
              ) : orderPallets.length === 0 ? (
                <div className="py-10 text-center text-gray-500">
                  No pallets found for this manufacturing order.
                </div>
              ) : (
                <div className="mt-6 overflow-x-auto">
                  <table className="min-w-full divide-y divide-gray-200">
                    <thead className="bg-gray-50">
                      <tr>
                        <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Select
                        </th>
                        <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Pallet
                        </th>
                        <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Status
                        </th>
                        <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Panels
                        </th>
                        <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Completed
                        </th>
                        <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Actions
                        </th>
                      </tr>
                    </thead>
                    <tbody className="bg-white divide-y divide-gray-200">
                      {orderPallets.map((pallet) => {
                        const isSelected = selectedPalletIds.includes(pallet.id);
                        return (
                          <tr key={pallet.id} className="hover:bg-gray-50">
                            <td className="px-4 py-3">
                              <input
                                type="checkbox"
                                className="h-4 w-4 text-blue-600 border-gray-300 rounded"
                                checked={isSelected}
                                onChange={() => togglePalletSelection(pallet.id)}
                              />
                            </td>
                            <td className="px-4 py-3 text-sm text-gray-900">
                              <div className="font-medium text-gray-900">{pallet.palletNumber}</div>
                              <div className="text-xs text-gray-500">
                                Order {pallet.orderNumber ?? selectedOrder?.orderNumber ?? '—'}
                              </div>
                              {pallet.lineAssignment && (
                                <div className="text-xs text-gray-400">Line {pallet.lineAssignment}</div>
                              )}
                            </td>
                            <td className="px-4 py-3 text-sm">
                              <span
                                className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${getStatusColor(
                                  (pallet.status || '').toLowerCase()
                                )}`}
                              >
                                {pallet.status ?? '—'}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-sm text-gray-900">
                              {pallet.currentPanelCount} / {pallet.maxCapacity}
                            </td>
                            <td className="px-4 py-3 text-sm text-gray-900">
                              {pallet.completedAt
                                ? new Date(pallet.completedAt).toLocaleString()
                                : '—'}
                            </td>
                            <td className="px-4 py-3 text-sm text-gray-900">
                              <div className="flex items-center gap-2">
                                <button
                                  onClick={() => handleQueueSinglePallet(pallet.id)}
                                  disabled={batchSubmitting}
                                  className="inline-flex items-center px-3 py-1 border border-transparent text-xs font-medium rounded-md text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60"
                                >
                                  Queue
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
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
                    <button
                      onClick={() => handleBulkAction('cancel')}
                      className="inline-flex items-center px-3 py-2 border border-gray-300 shadow-sm text-sm leading-4 font-medium rounded-md text-red-700 bg-white hover:bg-red-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-red-500"
                    >
                      <TrashIcon className="h-4 w-4 mr-1" />
                      Cancel Selected
                    </button>
                  )}
                </div>
              </div>
              {printJobs.length === 0 ? (
                <div className="text-center py-8 text-gray-500">
                  No print jobs found. Submit a job to see history here.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="min-w-full divide-y divide-gray-200">
                    <thead className="bg-gray-50">
                      <tr>
                        <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Select</th>
                        <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Job</th>
                        <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Printer</th>
                        <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Status</th>
                        <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Priority</th>
                        <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Submitted</th>
                        <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Completed</th>
                        <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="bg-white divide-y divide-gray-200">
                      {printJobs.map((job) => {
                        const isSelected = selectedJobs.includes(job.id);
                        return (
                          <tr key={job.id} className="hover:bg-gray-50">
                            <td className="px-4 py-3">
                              <input
                                type="checkbox"
                                className="h-4 w-4 text-blue-600 border-gray-300 rounded"
                                checked={isSelected}
                                onChange={(event) => {
                                  if (event.target.checked) {
                                    setSelectedJobs((prev) => [...prev, job.id]);
                                  } else {
                                    setSelectedJobs((prev) => prev.filter((id) => id !== job.id));
                                  }
                                }}
                              />
                            </td>
                            <td className="px-4 py-3 text-sm text-gray-900">
                              <div className="font-medium text-gray-900">{job.data?.description ?? job.type}</div>
                              <div className="text-xs text-gray-500">ID: {job.id}</div>
                              {job.events && job.events.length > 0 && (
                                <div className="text-xs text-gray-400">Events: {job.events.length}</div>
                              )}
                            </td>
                            <td className="px-4 py-3 text-sm text-gray-900">
                              <div>{job.printerId || '—'}</div>
                              {job.submittedBy && (
                                <div className="text-xs text-gray-500">User: {job.submittedBy}</div>
                              )}
                            </td>
                            <td className="px-4 py-3">
                              <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${getStatusColor(job.status)}`}>
                                {job.status}
                              </span>
                            </td>
                            <td className="px-4 py-3">
                              <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${getPriorityColor(job.priority)}`}>
                                {job.priority}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-sm text-gray-500">
                              {job.createdAt ? new Date(job.createdAt).toLocaleString() : '—'}
                            </td>
                            <td className="px-4 py-3 text-sm text-gray-500">
                              {job.completedAt ? new Date(job.completedAt).toLocaleString() : '—'}
                            </td>
                            <td className="px-4 py-3 text-sm font-medium">
                              <div className="flex items-center gap-2">
                                <button
                                  onClick={() => openTemplateDetail(job.template ?? '')}
                                  className="text-blue-600 hover:text-blue-900"
                                  disabled={!job.template}
                                  title={job.template ? 'View template details' : 'No template linked'}
                                >
                                  <EyeIcon className="h-4 w-4" />
                                </button>
                                <button
                                  onClick={() => handleJobAction(job.id, 'cancel')}
                                  className="text-red-600 hover:text-red-900"
                                  disabled={['completed', 'cancelled', 'printing'].includes(job.status)}
                                >
                                  <TrashIcon className="h-4 w-4" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === 'printers' && (
          <div className="bg-white shadow rounded-lg">
            <div className="px-4 py-5 sm:p-6">
              <h3 className="text-lg leading-6 font-medium text-gray-900 mb-4">Printer Configuration</h3>
              {!canManagePrinters && (
                <div className="mb-4 rounded-md border border-blue-100 bg-blue-50 px-4 py-3 text-sm text-blue-800">
                  You have read-only access. Contact a QC Manager or System Admin if a printer needs attention.
                </div>
              )}
              {(offlinePrinters.length > 0 || errorPrinters.length > 0) && (
                <div className="mb-4 rounded-md border border-yellow-200 bg-yellow-50 px-4 py-3 text-sm text-yellow-800">
                  <p className="font-medium">Printer alerts</p>
                  <ul className="mt-1 list-disc space-y-1 pl-5">
                    {offlinePrinters.length > 0 && (
                      <li>{offlinePrinters.length} printer(s) currently offline.</li>
                    )}
                    {errorPrinters.length > 0 && (
                      <li>{errorPrinters.length} printer(s) reporting errors.</li>
                    )}
                  </ul>
                </div>
              )}
              {statistics && (
                <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <div className="rounded-lg border border-gray-200 bg-gray-50 px-4 py-3">
                    <p className="text-xs uppercase tracking-wide text-gray-500">Total printers</p>
                    <p className="text-lg font-semibold text-gray-900">{statistics.totalPrinters}</p>
                  </div>
                  <div className="rounded-lg border border-gray-200 bg-gray-50 px-4 py-3">
                    <p className="text-xs uppercase tracking-wide text-gray-500">Online</p>
                    <p className="text-lg font-semibold text-gray-900">{statistics.onlinePrinters}</p>
                  </div>
                  <div className="rounded-lg border border-gray-200 bg-gray-50 px-4 py-3">
                    <p className="text-xs uppercase tracking-wide text-gray-500">Jobs processed</p>
                    <p className="text-lg font-semibold text-gray-900">{statistics.totalJobs}</p>
                  </div>
                  <div className="rounded-lg border border-gray-200 bg-gray-50 px-4 py-3">
                    <p className="text-xs uppercase tracking-wide text-gray-500">Success rate</p>
                    <p className="text-lg font-semibold text-gray-900">
                      {statistics.totalJobs > 0
                        ? `${Math.round((statistics.successfulJobs / statistics.totalJobs) * 100)}%`
                        : '—'}
                    </p>
                  </div>
                </div>
              )}
              {printers.length === 0 ? (
              <div className="text-center py-8 text-gray-500">
                  No printers registered yet. Add a printer to view its status.
                </div>
              ) : (
                <div className="space-y-4">
                  {printers.map((printer) => (
                    <div key={printer.id} className="border border-gray-200 rounded-lg p-4">
                      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
                        <div>
                          <h4 className="text-lg font-semibold text-gray-900">{printer.name}</h4>
                          <p className="text-sm text-gray-600">{printer.location ?? 'Unknown location'}</p>
                          <p className="text-xs text-gray-500 mt-1">
                            {printer.type} • {printer.capabilities?.join(', ') || 'No capabilities listed'}
                          </p>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${getPrinterStatusColor(printer.status)}`}>
                            {printer.status ?? 'unknown'}
                          </span>
                          <button
                            onClick={() => handlePrinterCheck(printer.id)}
                            disabled={checkingPrinterId === printer.id || !canManagePrinters}
                            className="inline-flex items-center px-3 py-2 border border-gray-300 text-sm font-medium rounded-md text-gray-700 bg-white hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            {checkingPrinterId === printer.id ? 'Checking…' : 'Check Status'}
                          </button>
                        </div>
                      </div>
                      {printer.lastSeen && (
                        <p className="text-xs text-gray-500 mt-2">
                          Last seen: {new Date(printer.lastSeen).toLocaleString()}
                        </p>
                      )}
                      {printer.lastError && (
                        <p className="text-xs text-red-600 mt-2">Last error: {printer.lastError}</p>
                      )}
                      {typeof printer.errorCount === 'number' && (
                        <p className="text-xs text-gray-500 mt-1">
                          Error count: {printer.errorCount}
                        </p>
                      )}
                    </div>
                  ))}
              </div>
              )}
            </div>
          </div>
        )}

        {activeTab === 'templates' && (
          <div className="bg-white shadow rounded-lg">
            <div className="px-4 py-5 sm:p-6">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg leading-6 font-medium text-gray-900">Label Templates</h3>
                <div className="flex items-center gap-3">
                  <input
                    ref={templateFileInputRef}
                    type="file"
                    accept=".json,.zpl,.txt"
                    className="hidden"
                    onChange={handleTemplateFileSelect}
                    disabled={isImporting}
                    id="template-file-input"
                  />
                  <button
                    type="button"
                    onClick={(e) => {
                      console.log('Button onClick event fired!');
                      handleImportTemplateClick(e);
                    }}
                    disabled={isImporting}
                    className="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:opacity-50 disabled:cursor-not-allowed"
                    aria-label="Import template file"
                  >
                    <ArrowUpTrayIcon className="h-4 w-4 mr-2" />
                    {isImporting ? 'Importing...' : 'Import Template'}
                  </button>
                </div>
              </div>
              {importError && (
                <div className="mb-4 rounded-md bg-red-50 border border-red-200 p-3 text-sm text-red-700">
                  {importError}
                </div>
              )}
              <div className="space-y-6">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm text-gray-600">Categories:</span>
                  {categories.length === 0 ? (
                    <span className="text-sm text-gray-500">No categories available</span>
                  ) : (
                    categories.map((category) => (
                      <span key={category.id} className="inline-flex items-center px-3 py-1 rounded-full bg-blue-50 text-blue-700 text-xs font-medium">
                        {category.name}
                      </span>
                    ))
                  )}
                </div>
                {templates.length === 0 ? (
              <div className="text-center py-8 text-gray-500">
                    No templates found. Create a new template to get started.
                  </div>
                ) : (
                  <div className="grid gap-4 md:grid-cols-2">
                    {templates.map((template) => (
                      <div key={template.id} className="border border-gray-200 rounded-lg p-4">
                        <h4 className="text-lg font-semibold text-gray-900">{template.name}</h4>
                        {template.description && (
                          <p className="text-sm text-gray-600 mt-1">{template.description}</p>
                        )}
                        <div className="mt-3 flex flex-wrap gap-2 text-xs text-gray-500">
                          {template.template_type && (
                            <span className="inline-flex items-center px-2 py-1 rounded bg-gray-100 text-gray-700">
                              Type: {template.template_type}
                            </span>
                          )}
                          {template.label_type && (
                            <span className="inline-flex items-center px-2 py-1 rounded bg-gray-100 text-gray-700">
                              Label: {template.label_type}
                            </span>
                          )}
                          {template.category_name && (
                            <span className="inline-flex items-center px-2 py-1 rounded bg-gray-100 text-gray-700">
                              Category: {template.category_name}
                            </span>
                          )}
                          {template.is_default && (
                            <span className="inline-flex items-center px-2 py-1 rounded bg-green-100 text-green-700">
                              Default
                            </span>
                          )}
                          {!template.is_active && (
                            <span className="inline-flex items-center px-2 py-1 rounded bg-yellow-100 text-yellow-700">
                              Inactive
                            </span>
                          )}
                        </div>
                        <div className="mt-4 flex justify-between items-center">
                          <div className="text-xs text-gray-500">
                            Last updated:{' '}
                            {template.updated_at
                              ? new Date(template.updated_at).toLocaleString()
                              : 'Unknown'}
                          </div>
                          <button
                            onClick={() => openTemplateDetail(template.id)}
                            className="inline-flex items-center rounded-md border border-gray-300 px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-100"
                          >
                            View details
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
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

      {jobModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-40 px-4 py-8">
          <div className="w-full max-w-6xl max-h-[90vh] overflow-y-auto rounded-lg bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-gray-200 px-6 py-4">
              <div>
                <h3 className="text-lg font-semibold text-gray-900">Create {jobType} print job</h3>
                <p className="text-sm text-gray-500">
                  Select printer, priority, and optional template before submitting to the queue.
                </p>
              </div>
              <button
                onClick={() => {
                  if (!isSubmittingJob) {
                    setJobModalOpen(false);
                  }
                }}
                className="text-gray-400 hover:text-gray-600"
              >
                <span className="sr-only">Close</span>
                ×
              </button>
            </div>

            <div className="px-6 py-5 space-y-5">
              {jobError && (
                <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                  {jobError}
                </div>
              )}

              <div className="grid gap-4 md:grid-cols-2">
                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-700">Printer</label>
                  <select
                    value={selectedPrinterId}
                    onChange={(event) => setSelectedPrinterId(event.target.value)}
                    className="block w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                  >
                    <option value="" disabled>
                      {printers.length === 0 ? 'No printers available' : 'Select printer'}
                    </option>
                    {printers.map((printer) => (
                      <option key={printer.id} value={printer.id}>
                        {printer.name} ({printer.status ?? 'unknown'})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-700">Priority</label>
                  <select
                    value={jobPriority}
                    onChange={(event) => setJobPriority(event.target.value as PrintJobPriority)}
                    className="block w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                  >
                    <option value="high">High</option>
                    <option value="medium">Medium</option>
                    <option value="low">Low</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">Template</label>
                <select
                  value={selectedTemplateId}
                  onChange={(event) => setSelectedTemplateId(event.target.value)}
                  className="block w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                >
                  <option value="">
                    {templates.length === 0 ? 'No templates available' : 'Use printer defaults'}
                  </option>
                  {templates
                    .filter((template) => {
                      if (jobType === 'custom') return true;
                      const templateType = template.template_type?.toLowerCase();
                      const labelType = template.label_type?.toLowerCase();
                      return templateType === jobType || labelType === jobType;
                    })
                    .map((template) => (
                      <option key={template.id} value={String(template.id)}>
                        {template.name}
                        {template.template_type ? ` • ${template.template_type}` : ''}
                      </option>
                    ))}
                </select>
              </div>

              <div>
                <label htmlFor="job-description" className="mb-1 block text-sm font-medium text-gray-700">
                  Description <span className="text-xs text-gray-400">(optional)</span>
                </label>
                <textarea
                  id="job-description"
                  value={jobDescription}
                  onChange={(event) => setJobDescription(event.target.value)}
                  rows={3}
                  className="block w-full rounded-md border border-gray-300 px-3 py-2 text-sm shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                  placeholder="Provide context for operators (e.g., MO number, pallet ID, label details)"
                />
              </div>
            </div>

            <div className="flex justify-end gap-3 border-t border-gray-200 px-6 py-4">
              <button
                onClick={() => {
                  if (!isSubmittingJob) {
                    setJobModalOpen(false);
                  }
                }}
                className="inline-flex items-center rounded-md border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
                disabled={isSubmittingJob}
              >
                Cancel
              </button>
              <button
                onClick={submitJob}
                disabled={isSubmittingJob}
                className="inline-flex items-center rounded-md border border-transparent bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 disabled:opacity-60"
              >
                {isSubmittingJob ? 'Submitting…' : 'Submit Job'}
              </button>
            </div>
          </div>
        </div>
      )}

      {templateModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-40 px-4">
          <div className="w-full max-w-4xl rounded-lg bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-gray-200 px-6 py-4">
              <div>
                <h3 className="text-lg font-semibold text-gray-900">
                  {templateDetail?.name ?? 'Template details'}
                </h3>
                <p className="text-sm text-gray-500">
                  Review template metadata, versions, and generate a live preview.
                </p>
              </div>
              <button
                onClick={closeTemplateModal}
                className="text-gray-400 hover:text-gray-600"
              >
                <span className="sr-only">Close</span>
                ×
              </button>
            </div>

            <div className="max-h-[80vh] overflow-y-auto px-6 py-5 space-y-6">
              {templateLoading && (
                <div className="flex items-center justify-center py-10 text-gray-500">
                  <div className="flex items-center gap-3">
                    <svg className="h-5 w-5 animate-spin text-blue-600" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4l3-3-3-3v4a8 8 0 100 16v-4l-3 3 3 3v-4a8 8 0 01-8-8z"></path>
                    </svg>
                    Loading template…
                  </div>
                </div>
              )}

              {templateError && (
                <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                  {templateError}
                </div>
              )}

              {!templateLoading && templateDetail && (
                <>
                  {console.log('[Template Modal] Rendering preview section', {
                    templateId: templateDetail.id,
                    templateName: templateDetail.name,
                    hasCurrentVersion: !!templateDetail.current_version,
                    previewLoading,
                    previewError
                  })}
                  <section className="rounded-lg border border-gray-200 bg-gray-50 p-4">
                    <h4 className="text-sm font-semibold text-gray-900">Template information</h4>
                    <div className="mt-2 grid gap-3 sm:grid-cols-2">
                      <div>
                        <p className="text-xs uppercase text-gray-500">Name</p>
                        <p className="text-sm text-gray-900">{templateDetail.name}</p>
                      </div>
                      <div>
                        <p className="text-xs uppercase text-gray-500">Type</p>
                        <p className="text-sm text-gray-900">{templateDetail.template_type ?? '—'}</p>
                      </div>
                      <div>
                        <p className="text-xs uppercase text-gray-500">Label type</p>
                        <p className="text-sm text-gray-900">{templateDetail.label_type ?? '—'}</p>
                      </div>
                      <div>
                        <p className="text-xs uppercase text-gray-500">Dimensions (mm)</p>
                        <p className="text-sm text-gray-900">
                          {templateDetail.width_mm && templateDetail.height_mm
                            ? `${templateDetail.width_mm} × ${templateDetail.height_mm}`
                            : '—'}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs uppercase text-gray-500">Category</p>
                        <p className="text-sm text-gray-900">{templateDetail.category_name ?? '—'}</p>
                      </div>
                      <div>
                        <p className="text-xs uppercase text-gray-500">Status</p>
                        <p className="text-sm text-gray-900">
                          {templateDetail.is_active ? 'Active' : 'Inactive'}
                          {templateDetail.is_default && ' • Default'}
                        </p>
                      </div>
                    </div>
                  </section>

                  {templateDetail.current_version && (
                    <section className="rounded-lg border border-gray-200 p-4">
                      <h4 className="text-sm font-semibold text-gray-900">Current version</h4>
                      <p className="mt-1 text-xs text-gray-500">
                        Version {templateDetail.current_version.version_number} •{' '}
                        {templateDetail.current_version.created_at
                          ? new Date(templateDetail.current_version.created_at).toLocaleString()
                          : 'Unknown date'}
                      </p>
                      {templateDetail.current_version.zpl_content && (
                        <details className="mt-3">
                          <summary className="cursor-pointer text-sm font-medium text-blue-600">
                            View ZPL content
                          </summary>
                          <pre className="mt-2 max-h-48 overflow-auto rounded bg-gray-900 p-3 text-xs text-gray-100">
{templateDetail.current_version.zpl_content}
                          </pre>
                        </details>
                      )}
                    </section>
                  )}

                  {templateDetail.versions && templateDetail.versions.length > 0 && (
                    <section className="rounded-lg border border-gray-200 p-4">
                      <h4 className="text-sm font-semibold text-gray-900">Version history</h4>
                      <ul className="mt-2 space-y-2 text-sm text-gray-700">
                        {templateDetail.versions.map((version) => (
                          <li key={version.id} className="flex items-center justify-between rounded bg-gray-50 px-3 py-2">
                            <span>
                              v{version.version_number}{' '}
                              {version.is_current && (
                                <span className="rounded bg-blue-100 px-2 py-0.5 text-xs text-blue-700">
                                  current
                                </span>
                              )}
                            </span>
                            <span className="text-xs text-gray-500">
                              {version.created_at
                                ? new Date(version.created_at).toLocaleString()
                                : 'Unknown'}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </section>
                  )}

                  {templateDetail.variables && templateDetail.variables.length > 0 && (
                    <section className="rounded-lg border border-gray-200 p-4">
                      <h4 className="text-sm font-semibold text-gray-900">Template variables</h4>
                      <div className="mt-2 divide-y divide-gray-200 text-sm">
                        {templateDetail.variables.map((variable, index) => (
                          <div key={variable.id ?? `${variable.variable_name}-${index}`} className="py-2">
                            <p className="font-medium text-gray-900">{variable.variable_name}</p>
                            <p className="text-xs text-gray-500">
                              Type: {variable.variable_type}{' '}
                              {variable.is_required ? '• Required' : '• Optional'}
                            </p>
                            {variable.default_value && (
                              <p className="text-xs text-gray-500">
                                Default: {String(variable.default_value)}
                              </p>
                            )}
                          </div>
                        ))}
                      </div>
                    </section>
                  )}

                  <section className="rounded-lg border border-gray-200 p-4">
                    <h4 className="text-sm font-semibold text-gray-900">Generate preview</h4>
                    <p className="mt-1 text-xs text-gray-500">
                      Provide JSON data to render this template. Variables omitted will use defaults.
                    </p>
                    {/* Debug info */}
                    <div className="mt-2 text-xs text-gray-400">
                      Debug: templateDetail={templateDetail ? `ID: ${templateDetail.id}` : 'null'}, 
                      previewLoading={String(previewLoading)}
                    </div>
                    {/* Simple click test */}
                    <div 
                      onClick={() => {
                        console.log('TEST DIV CLICKED');
                        alert('Test div clicked!');
                      }}
                      className="mt-2 p-2 bg-yellow-200 cursor-pointer text-xs"
                    >
                      CLICK THIS TEST DIV - If this works, the button should too
                    </div>
                    <textarea
                      value={previewDataInput}
                      onChange={(event) => setPreviewDataInput(event.target.value)}
                      rows={10}
                      className="mt-3 block w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm font-mono shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                    />
                    {previewError && (
                      <p className="mt-2 text-xs text-red-600">{previewError}</p>
                    )}
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={(e) => {
                          console.log('=== BUTTON CLICKED ===');
                          alert('Button was clicked!');
                          e.preventDefault();
                          e.stopPropagation();
                          generatePreview();
                        }}
                        onMouseDown={() => console.log('Mouse down on button')}
                        onMouseUp={() => console.log('Mouse up on button')}
                        style={{ 
                          cursor: 'pointer',
                          pointerEvents: 'auto',
                          zIndex: 1000,
                          position: 'relative'
                        }}
                        className="inline-flex items-center rounded-md border border-transparent bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60 disabled:cursor-not-allowed"
                      >
                        {previewLoading ? 'Generating…' : 'Generate preview'}
                      </button>
                      {templateDetail && (
                        <button
                          onClick={() => {
                            const rawType = templateDetail.label_type || templateDetail.template_type || 'custom';
                            const normalizedType = ['panel', 'pallet', 'custom'].includes(rawType?.toLowerCase() ?? '')
                              ? (rawType.toLowerCase() as PrintJobType)
                              : 'custom';
                            closeTemplateModal();
                            handlePrintJob(normalizedType);
                            setSelectedTemplateId(String(templateDetail.id));
                          }}
                          className="inline-flex items-center rounded-md border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100"
                        >
                          Use for print job
                        </button>
                      )}
                    </div>
                    {previewResult && (
                      <div className="mt-4 space-y-3">
                        {previewResult.zpl && (
                          <div>
                            <p className="text-xs font-semibold text-gray-600">ZPL output</p>
                            <pre className="mt-1 max-h-60 overflow-auto rounded bg-gray-900 p-3 text-xs text-gray-100">
{previewResult.zpl}
                            </pre>
                          </div>
                        )}
                        {previewResult.pdfUrl && (
                          <a
                            href={previewResult.pdfUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center text-sm font-medium text-blue-600 hover:underline"
                          >
                            Download PDF preview
                          </a>
                        )}
                        {previewResult.previewImage && (
                          <img
                            src={previewResult.previewImage}
                            alt="Template preview"
                            className="max-h-64 rounded border border-gray-200"
                          />
                        )}
                        {previewResult.labelaryViewerUrl && (
                          <div>
                            <p className="text-xs font-semibold text-gray-600">External Viewer</p>
                            <a
                              href={previewResult.labelaryViewerUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center text-sm font-medium text-blue-600 hover:underline"
                            >
                              View label on Labelary
                            </a>
                          </div>
                        )}
                        {previewResult.htmlPreview && (
                          <div>
                            <p className="text-xs font-semibold text-gray-600">HTML Preview</p>
                            <div
                              className="border border-gray-200 rounded max-h-64 overflow-auto"
                              dangerouslySetInnerHTML={{ __html: previewResult.htmlPreview }}
                            />
                          </div>
                        )}
                        {previewResult.warnings && previewResult.warnings.length > 0 && (
                          <div className="rounded border border-yellow-200 bg-yellow-50 p-3 text-xs text-yellow-800">
                            <p className="font-medium">Warnings</p>
                            <ul className="mt-1 list-disc space-y-1 pl-5">
                              {previewResult.warnings.map((warning, index) => (
                                <li key={index}>{warning}</li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </div>
                    )}
                  </section>
                </>
              )}
            </div>

            <div className="flex justify-end border-t border-gray-200 px-6 py-4">
              <button
                onClick={closeTemplateModal}
                className="inline-flex items-center rounded-md border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
