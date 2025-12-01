import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import LabelPrintingManagement from '../LabelPrintingManagement';

jest.mock('../../contexts/AuthContext', () => ({
  useAuth: () => ({
    user: {
      id: 'test-user',
      role: 'QC_MANAGER',
      username: 'qc_manager'
    }
  })
}));

const baseStats = {
  totalPrinters: 3,
  onlinePrinters: 2,
  offlinePrinters: 1,
  errorPrinters: 0,
  totalJobs: 10,
  successfulJobs: 8,
  queueStatus: {
    totalJobs: 4,
    pendingJobs: 2,
    printingJobs: 1,
    failedJobs: 1,
    isProcessing: true
  }
};

const baseQueue = { ...baseStats.queueStatus };

const baseJobs = [
  {
    id: 'job_1',
    type: 'panel',
    printerId: 'zebra-1',
    priority: 'high',
    status: 'completed',
    data: { description: 'Panel labels job' },
    createdAt: new Date().toISOString(),
    startedAt: new Date().toISOString(),
    completedAt: new Date().toISOString(),
    events: []
  }
];

const basePrinters = [
  {
    id: 'zebra-1',
    name: 'Zebra ZT410 - Station 4',
    status: 'online',
    location: 'Station 4',
    capabilities: ['ZPL']
  }
];

const baseTemplates = [
  {
    id: 1,
    name: 'Standard Panel Label',
    template_type: 'ZPL',
    label_type: 'panel',
    description: 'Panel label',
    updated_at: new Date().toISOString()
  }
];

const baseCategories = [{ id: 1, name: 'Panel Labels', description: '' }];

let apiMocks: any = {};
let currentJobs: any[] = [];
let stats: any = {};
let queue: any = {};

const resetApiMocks = () => {
  stats = { ...baseStats };
  queue = { ...baseQueue };
  currentJobs = baseJobs.map((job) => ({ ...job }));

  Object.assign(apiMocks, {
    getPrinterStatistics: jest.fn().mockImplementation(() => Promise.resolve(stats)),
    getPrintQueue: jest.fn().mockImplementation(() => Promise.resolve(queue)),
    getPrintJobs: jest.fn().mockImplementation(() =>
      Promise.resolve({
        data: currentJobs,
        pagination: { total: currentJobs.length, limit: 25, offset: 0 }
      })
    ),
    getPrinters: jest.fn().mockResolvedValue(basePrinters),
    getTemplates: jest.fn().mockResolvedValue(baseTemplates),
    getTemplateById: jest.fn().mockResolvedValue({
      ...baseTemplates[0],
      content: '^XA^FDPreview^FS^XZ',
      variables: [{ name: 'description', type: 'string', required: false }]
    }),
    getTemplateCategories: jest.fn().mockResolvedValue(baseCategories),
    addPrintJob: jest.fn().mockResolvedValue({
      id: 'job_new',
      type: 'panel',
      printerId: 'zebra-1',
      priority: 'high',
      status: 'queued',
      data: { description: 'New job' },
      createdAt: new Date().toISOString(),
      events: []
    }),
    getPrintJob: jest.fn().mockResolvedValue({
      id: 'job_new',
      type: 'panel',
      printerId: 'zebra-1',
      priority: 'high',
      status: 'queued',
      data: { description: 'New job' },
      createdAt: new Date().toISOString(),
      events: [{ type: 'created', payload: {}, error: null, createdAt: new Date().toISOString() }]
    }),
    checkPrinterConnectivity: jest.fn().mockResolvedValue({
      success: true,
      data: {
        printerId: 'zebra-1',
        isOnline: true,
        status: 'online',
        lastSeen: new Date().toISOString()
      }
    }),
    generateTemplatePreview: jest.fn().mockResolvedValue({
      success: true,
      zpl: '^XA^FDPreview^FS^XZ',
      warnings: ['Use caution']
    })
  });
};

resetApiMocks();

jest.mock('../../services/labelPrintingApi', () => ({
  labelPrintingApi: apiMocks
}));

describe('LabelPrintingManagement', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    resetApiMocks();
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  test('renders statistics and job list from API', async () => {
    render(<LabelPrintingManagement />);

    await waitFor(() => {
      expect(apiMocks.getPrinterStatistics).toHaveBeenCalled();
      expect(screen.getByText('Pending Jobs')).toBeInTheDocument();
    });
    expect(screen.getByText(stats.queueStatus.pendingJobs.toString())).toBeInTheDocument();
    // Recent jobs table shows job description and printer ID from mocked API
    expect(screen.getByText(currentJobs[0].data.description)).toBeInTheDocument();
    expect(screen.getByText(currentJobs[0].printerId)).toBeInTheDocument();
  });

  test('submits a print job and refreshes job list', async () => {
    const user = userEvent.setup();

    const newJobRow = {
      id: 'job_new_list',
      type: 'panel',
      printerId: 'zebra-1',
      priority: 'high',
      status: 'queued',
      data: { description: 'New job' },
      createdAt: new Date().toISOString(),
      events: []
    };

    apiMocks.getPrintJobs
      .mockReset()
      .mockImplementationOnce(() =>
        Promise.resolve({
          data: currentJobs,
          pagination: { total: currentJobs.length, limit: 25, offset: 0 }
        })
      )
      .mockImplementationOnce(() => {
        currentJobs = [...currentJobs, newJobRow];
        return Promise.resolve({
          data: currentJobs,
          pagination: { total: currentJobs.length, limit: 25, offset: 0 }
        });
      })
      .mockImplementation(() =>
        Promise.resolve({
          data: currentJobs,
          pagination: { total: currentJobs.length, limit: 25, offset: 0 }
        })
      );

    render(<LabelPrintingManagement />);
    await waitFor(() => expect(screen.getByText('Print Panel Labels')).toBeInTheDocument());

    await user.click(screen.getByText('Print Panel Labels'));
    await waitFor(() => expect(screen.getByText('Create panel print job')).toBeInTheDocument());
    const descriptionInput = screen.getByLabelText(/Description/i);
    await user.clear(descriptionInput);
    await user.type(descriptionInput, 'New job');

    await user.click(screen.getByText('Submit Job'));

    await waitFor(() =>
      expect(apiMocks.addPrintJob).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'panel',
          printerId: 'zebra-1',
          priority: 'high'
        })
      )
    );

    await waitFor(() => expect(screen.getByText('New job')).toBeInTheDocument());
  });

  test('opens template detail modal and generates preview', async () => {
    const user = userEvent.setup();
    render(<LabelPrintingManagement />);
    await waitFor(() => {
      expect(apiMocks.getTemplates).toHaveBeenCalled();
      // Ensure we've left the loading state
      expect(screen.queryByText('Loading label printing management...')).not.toBeInTheDocument();
    });

    // Switch to the Templates tab so template cards and actions are rendered
    await user.click(screen.getByRole('button', { name: /Templates/i }));

    // Click the first "View details" button for any template
    const detailsButton = await screen.findByText(/View details/i);
    await user.click(detailsButton);
    await waitFor(() => expect(screen.getByText('Template information')).toBeInTheDocument());

    const generateButton = screen.getByRole('button', { name: /Generate preview/i });
    await user.click(generateButton);
    await waitFor(() => expect(apiMocks.generateTemplatePreview).toHaveBeenCalled());
    await waitFor(() => expect(screen.getByText('^XA^FDPreview^FS^XZ')).toBeInTheDocument());
    expect(screen.getByText('Warnings')).toBeInTheDocument();
  });
});

