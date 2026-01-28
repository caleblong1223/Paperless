// Label Printing API client
// Provides typed wrappers around /api/v1/label-printing endpoints
// All types and interfaces are exported for use in components

import apiClient from './apiClient';

const BASE_PATH = '/api/v1/label-printing';

function unwrapResponse<T>(response: any): T {
  if (response && typeof response === 'object') {
    if ('data' in response && response.data !== undefined) {
      return response.data as T;
    }
    if ('success' in response && response.success === true && 'data' in response) {
      return response.data as T;
    }
  }
  return response as T;
}

export type PrinterType = 'ZEBRA' | 'NETWORK' | 'LOCAL' | string;
export type PrinterStatus = 'online' | 'offline' | 'error' | 'unknown';
export type PrintJobType = 'panel' | 'pallet' | 'custom';
export type PrintJobStatus = 'pending' | 'queued' | 'printing' | 'retrying' | 'completed' | 'failed' | 'cancelled';
export type PrintJobPriority = 'low' | 'medium' | 'high';

export interface Printer {
  id: string;
  name: string;
  type: PrinterType;
  location?: string;
  ipAddress?: string;
  port?: number;
  status: PrinterStatus;
  capabilities: string[];
  settings: Record<string, unknown>;
  lastSeen?: string | null;
  lastError?: string | null;
  errorCount?: number;
  totalJobs?: number;
  successfulJobs?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface PrintJob {
  id: string;
  type: PrintJobType;
  printerId: string;
  priority: PrintJobPriority;
  status: PrintJobStatus;
  data: Record<string, unknown>;
  template?: string | null;
  templateVersionId?: number | null;
  metadata?: Record<string, unknown>;
  settings?: Record<string, unknown>;
  createdAt: string;
  startedAt: string | null;
  completedAt: string | null;
  error?: string | null;
  retryCount?: number;
  submittedBy?: string | null;
  events?: Array<{
    type: string;
    payload: Record<string, unknown>;
    error?: string | null;
    createdAt: string | null;
  }>;
}

export interface PrintQueueStatus {
  totalJobs: number;
  pendingJobs: number;
  printingJobs: number;
  failedJobs: number;
  isProcessing: boolean;
}

export interface PrinterStatistics {
  totalPrinters: number;
  onlinePrinters: number;
  offlinePrinters: number;
  errorPrinters: number;
  totalJobs: number;
  successfulJobs: number;
  queueStatus: PrintQueueStatus;
}

export interface TemplateSummary {
  id: number;
  name: string;
  description?: string;
  template_type?: string;
  label_type?: string;
  panel_type?: string;
  width_mm?: number;
  height_mm?: number;
  is_active?: boolean;
  is_default?: boolean;
  category_name?: string | null;
  created_by_username?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface TemplateVersion {
  id: number;
  version_number: number;
  is_current: boolean;
  created_at: string;
  zpl_content?: string | null;
  pdf_content?: string | null;
  html_content?: string | null;
  custom_content?: string | null;
  variables?: Record<string, unknown> | null;
  preview_image?: string | null;
}

export interface TemplateVariable {
  id: number;
  variable_name: string;
  variable_type: string;
  default_value?: string | null;
  is_required: boolean;
  validation_rules?: Record<string, unknown> | null;
  display_order?: number | null;
}

export interface TemplateDetail extends TemplateSummary {
  current_version?: TemplateVersion | null;
  versions?: TemplateVersion[];
  variables?: TemplateVariable[];
}

export interface TemplateCategory {
  id: number;
  name: string;
  description?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface CreatePrintJobRequest {
  type: PrintJobType;
  printerId: string;
  priority?: PrintJobPriority;
  data: Record<string, unknown>;
  template?: string;
  settings?: Record<string, unknown>;
  templateVersionId?: number | string;
  metadata?: Record<string, unknown>;
}

export interface CreateTemplateRequest {
  name: string;
  description?: string;
  template_type?: string;
  label_type?: string;
  panel_type?: string;
  width_mm?: number;
  height_mm?: number;
  is_active?: boolean;
  is_default?: boolean;
  category_id?: number;
  initial_version?: {
    version_number?: number;
    zpl_content?: string;
    pdf_content?: string;
    html_content?: string;
    custom_content?: string;
    variables?: Record<string, unknown>;
  };
}

export interface UpdateTemplateRequest extends Partial<CreateTemplateRequest> {}

export interface TemplatePreviewRequest {
  type: PrintJobType;
  data: Record<string, unknown>;
  template?: string;
}

export interface TemplatePreviewResponse {
  zpl: string;
  preview: Array<{
    lineNumber: number;
    content: string;
    type: string;
  }>;
  type: string;
  template?: string;
  pdfUrl?: string;
  previewImage?: string;
  warnings?: string[];
}

export interface ManufacturingOrderSummary {
  id: number;
  orderNumber: string;
  panelType: string;
  status: string;
  targetQuantity: number;
  completedQuantity: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface PalletSummary {
  id: number;
  palletNumber: string;
  status: string;
  moId?: number;
  orderNumber?: string | null;
  currentPanelCount: number;
  maxCapacity: number;
  lineAssignment?: string | null;
  completedAt?: string | null;
  createdAt?: string | null;
  updatedAt?: string | null;
}

function buildQuery(params: Record<string, unknown> = {}): string {
  const searchParams = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value === undefined || value === null || value === '') {
      return;
    }
    searchParams.append(key, String(value));
  });
  const query = searchParams.toString();
  return query ? `?${query}` : '';
}

export const labelPrintingApi = {
  async getPrinters(): Promise<Printer[]> {
    const response = await apiClient.get(`${BASE_PATH}/printers`);
    return unwrapResponse<Printer[]>(response) ?? [];
  },

  async getPrinter(id: string): Promise<Printer> {
    const response = await apiClient.get(`${BASE_PATH}/printers/${id}`);
    return unwrapResponse<Printer>(response);
  },

  async registerPrinter(payload: Omit<Printer, 'status' | 'createdAt' | 'updatedAt' | 'lastSeen' | 'lastError' | 'errorCount' | 'totalJobs' | 'successfulJobs'>): Promise<Printer> {
    const response = await apiClient.post(`${BASE_PATH}/printers`, payload);
    return unwrapResponse<Printer>(response);
  },

  async updatePrinterStatus(id: string, status: PrinterStatus, error?: string): Promise<Printer> {
    const response = await apiClient.put(`${BASE_PATH}/printers/${id}/status`, { status, error });
    return unwrapResponse<Printer>(response);
  },

  async updatePrinter(id: string, payload: Partial<Omit<Printer, 'id' | 'status' | 'createdAt' | 'updatedAt' | 'lastSeen' | 'lastError' | 'errorCount' | 'totalJobs' | 'successfulJobs'>>): Promise<Printer> {
    const response = await apiClient.put(`${BASE_PATH}/printers/${id}`, payload);
    return unwrapResponse<Printer>(response);
  },

  // Printer Configuration API (database-backed, persistent)
  async getPrinterConfigurations(filters?: { is_active?: boolean; location?: string }): Promise<any[]> {
    const params = new URLSearchParams();
    if (filters?.is_active !== undefined) params.set('is_active', String(filters.is_active));
    if (filters?.location) params.set('location', filters.location);
    const response = await apiClient.get(`${BASE_PATH}/printer-configurations?${params.toString()}`);
    return unwrapResponse<any[]>(response) ?? [];
  },

  async getPrinterConfigurationById(id: string | number): Promise<any> {
    const response = await apiClient.get(`${BASE_PATH}/printer-configurations/${id}`);
    return unwrapResponse<any>(response);
  },

  async createPrinterConfiguration(payload: {
    name: string;
    description?: string;
    printer_type_id?: number;
    ip_address: string;
    port?: number;
    location?: string;
    department?: string;
    connection_string?: string;
    connection_timeout?: number;
    retry_attempts?: number;
    retry_delay?: number;
    capabilities?: string[];
  }): Promise<any> {
    const response = await apiClient.post(`${BASE_PATH}/printer-configurations`, payload);
    return unwrapResponse<any>(response);
  },

  async updatePrinterConfiguration(id: string | number, payload: Partial<{
    name?: string;
    description?: string;
    ip_address?: string;
    port?: number;
    location?: string;
    department?: string;
    is_active?: boolean;
    connection_string?: string;
    connection_timeout?: number;
    retry_attempts?: number;
    retry_delay?: number;
  }>): Promise<any> {
    const response = await apiClient.put(`${BASE_PATH}/printer-configurations/${id}`, payload);
    return unwrapResponse<any>(response);
  },

  async deletePrinterConfiguration(id: string | number): Promise<any> {
    const response = await apiClient.delete(`${BASE_PATH}/printer-configurations/${id}`);
    return unwrapResponse<any>(response);
  },

  async checkPrinterConnectivity(id: string): Promise<{ success: boolean; data: { printerId: string; isOnline: boolean; status: PrinterStatus; lastSeen: string; message?: string } }> {
    return apiClient.post(`${BASE_PATH}/printers/${id}/check`);
  },

  async getPrintQueue(): Promise<PrintQueueStatus> {
    const response = await apiClient.get(`${BASE_PATH}/queue`);
    return unwrapResponse<PrintQueueStatus>(response);
  },

  /**
   * TODO: REMOVE AFTER TESTING - Direct print (Testing Feature)
   * Sends ZPL directly to printer without using print server or job queue
   */
  async directPrint(payload: {
    printerId: string;
    panelId: string;
    templateId?: number;
    copies?: number;
  }): Promise<{ success: boolean; data: any; warning?: string }> {
    const response = await apiClient.post(`${BASE_PATH}/direct-print`, payload);
    return unwrapResponse<{ success: boolean; data: any; warning?: string }>(response);
  },

  async addPrintJob(payload: CreatePrintJobRequest): Promise<PrintJob> {
    const response = await apiClient.post(`${BASE_PATH}/jobs`, payload);
    return unwrapResponse<PrintJob>(response);
  },

  async getPrintJobs(filters: Record<string, unknown> = {}): Promise<{ data: PrintJob[]; pagination?: any }> {
    const response = await apiClient.get(`${BASE_PATH}/jobs${buildQuery(filters)}`);
    const result = unwrapResponse<{ data: PrintJob[]; pagination?: any }>(response);
    if (result && Array.isArray(result.data)) {
      return result;
    }
    return { data: Array.isArray(result) ? (result as unknown as PrintJob[]) : [], pagination: undefined };
  },

  async getPrintJob(id: string): Promise<PrintJob> {
    const response = await apiClient.get(`${BASE_PATH}/jobs/${id}`);
    return unwrapResponse<PrintJob>(response);
  },

  async cancelPrintJob(id: string): Promise<PrintJob> {
    const response = await apiClient.delete(`${BASE_PATH}/jobs/${id}`);
    return unwrapResponse<PrintJob>(response);
  },

  async getPrinterStatistics(): Promise<PrinterStatistics> {
    const response = await apiClient.get(`${BASE_PATH}/statistics`);
    return unwrapResponse<PrinterStatistics>(response);
  },

  async getTemplates(filters: Record<string, unknown> = {}): Promise<TemplateSummary[]> {
    const response = await apiClient.get(`${BASE_PATH}/templates${buildQuery(filters)}`);
    return unwrapResponse<TemplateSummary[]>(response) ?? [];
  },

  async getTemplateById(id: number | string): Promise<TemplateDetail> {
    const response = await apiClient.get(`${BASE_PATH}/templates/${id}`);
    return unwrapResponse<TemplateDetail>(response);
  },

  async createTemplate(payload: CreateTemplateRequest): Promise<TemplateDetail> {
    const response = await apiClient.post(`${BASE_PATH}/templates`, payload);
    return unwrapResponse<TemplateDetail>(response);
  },

  async updateTemplate(id: number | string, payload: UpdateTemplateRequest): Promise<TemplateDetail> {
    const response = await apiClient.put(`${BASE_PATH}/templates/${id}`, payload);
    return unwrapResponse<TemplateDetail>(response);
  },

  async deleteTemplate(id: number | string): Promise<{ success: boolean }> {
    return apiClient.delete(`${BASE_PATH}/templates/${id}`);
  },

  async getTemplateCategories(): Promise<TemplateCategory[]> {
    const response = await apiClient.get(`${BASE_PATH}/categories`);
    return unwrapResponse<TemplateCategory[]>(response) ?? [];
  },

  async createTemplateCategory(payload: Pick<TemplateCategory, 'name' | 'description'>): Promise<TemplateCategory> {
    const response = await apiClient.post(`${BASE_PATH}/categories`, payload);
    return unwrapResponse<TemplateCategory>(response);
  },

  async generateTemplatePreview(payload: TemplatePreviewRequest): Promise<TemplatePreviewResponse> {
    const response = await apiClient.post(`${BASE_PATH}/preview`, payload);
    // Backend returns { success: true, data: { previewImage, pdfUrl, ... } }
    // apiClient.post returns the parsed JSON response directly
    // So response is { success: true, data: {...} }
    // We want to return the data object
    const result = response?.data ?? response;
    console.log('[labelPrintingApi] generateTemplatePreview response:', {
      response,
      result,
      hasPreviewImage: !!result?.previewImage,
      hasPdfUrl: !!result?.pdfUrl
    });
    return result;
  },

  async getManufacturingOrders(filters: Record<string, string> = {}): Promise<ManufacturingOrderSummary[]> {
    const params = new URLSearchParams(filters);
    const response = await apiClient.get(`/api/v1/manufacturing-orders${params.toString() ? `?${params.toString()}` : ''}`);

    if (response?.success && Array.isArray(response.data)) {
      return response.data.map((order: any) => ({
        id: order.id,
        orderNumber: order.order_number ?? order.orderNumber ?? '',
        panelType: order.panel_type ?? order.panelType ?? '',
        status: order.status ?? 'UNKNOWN',
        targetQuantity: order.target_quantity ?? order.targetQuantity ?? 0,
        completedQuantity: order.completed_quantity ?? order.completedQuantity ?? 0,
        createdAt: order.created_at ?? order.createdAt ?? null,
        updatedAt: order.updated_at ?? order.updatedAt ?? null
      }));
    }

    if (Array.isArray(response)) {
      return response as ManufacturingOrderSummary[];
    }

    return [];
  },

  async getPalletsForManufacturingOrder(
    moId: number | string,
    options: { status?: string; limit?: number } = {}
  ): Promise<{ pallets: PalletSummary[]; pagination: { total: number; limit: number; offset: number } | null }> {
    const params = new URLSearchParams();
    if (options.status) params.set('status', options.status);
    if (options.limit) params.set('limit', String(options.limit));
    params.set('moId', String(moId));

    const response = await apiClient.get(`/api/v1/pallets?${params.toString()}`);

    if (response?.success && response.data?.pallets) {
      const pagination = response.data.pagination ?? null;
      const pallets: PalletSummary[] = (response.data.pallets as any[]).map((pallet) => ({
        id: pallet.id,
        palletNumber: pallet.palletNumber ?? pallet.pallet_number ?? '',
        status: pallet.status ?? 'UNKNOWN',
        moId: pallet.moId ?? pallet.mo_id ?? null,
        orderNumber: pallet.orderNumber ?? pallet.order_number ?? null,
        currentPanelCount: pallet.currentPanelCount ?? pallet.current_panel_count ?? 0,
        maxCapacity: pallet.maxCapacity ?? pallet.max_capacity ?? 0,
        lineAssignment: pallet.lineAssignment ?? pallet.line_assignment ?? null,
        completedAt: pallet.completedAt ?? pallet.completed_at ?? null,
        createdAt: pallet.createdAt ?? pallet.created_at ?? null,
        updatedAt: pallet.updatedAt ?? pallet.updated_at ?? null
      }));

      return { pallets, pagination };
    }

    return { pallets: [], pagination: null };
  },

  async extractVariables(zplContent: string): Promise<{ variables: Array<{ variable_name: string; variable_type: string; is_required: boolean; display_order: number }> }> {
    const response = await apiClient.post(`${BASE_PATH}/templates/extract-variables`, { zpl_content: zplContent });
    return unwrapResponse<{ variables: Array<{ variable_name: string; variable_type: string; is_required: boolean; display_order: number }> }>(response);
  },

  async getSystemFields(labelType?: string): Promise<{ fields: Record<string, string> }> {
    const params = labelType ? `?labelType=${encodeURIComponent(labelType)}` : '';
    const response = await apiClient.get(`${BASE_PATH}/templates/system-fields${params}`);
    return unwrapResponse<{ fields: Record<string, string> }>(response);
  },

  async getPanelByBarcode(barcode: string): Promise<any> {
    const response = await apiClient.get(`/api/v1/panels/${barcode}`);
    return unwrapResponse<any>(response);
  },

  async testPrint(printerId: string): Promise<{ success: boolean; message?: string }> {
    const response = await apiClient.post(`${BASE_PATH}/printer-configurations/${printerId}/test`);
    return unwrapResponse<{ success: boolean; message?: string }>(response);
  },

  async getPalletPanels(palletId: number | string): Promise<{ panels: Array<{ barcode: string; id: number }> }> {
    const response = await apiClient.get(`/api/v1/pallets/${palletId}/data`);
    const palletData = unwrapResponse<any>(response);
    // Extract panel data from pallet - panelData is an array with panel_barcode
    const panels = palletData?.panelData?.map((p: any) => ({
      barcode: p.panel_barcode || p.barcode,
      id: p.panel_id || p.id
    })).filter((p: any) => p.barcode) || [];
    return { panels };
  },

  async getPrintSettings(): Promise<PrintSettings> {
    const response = await apiClient.get(`${BASE_PATH}/settings`);
    return unwrapResponse<PrintSettings>(response);
  },

  async updatePrintSettings(settings: Partial<PrintSettings>): Promise<PrintSettings> {
    const response = await apiClient.put(`${BASE_PATH}/settings`, settings);
    return unwrapResponse<PrintSettings>(response);
  }
};

export interface PrintSettings {
  primaryPrintServer: string;
  fallbackPrintServer: string;
  printTimeout: number;
  maxRetries: number;
  retryDelay: number;
  defaultPrinterId: string;
}

export type LabelPrintingApi = typeof labelPrintingApi;


