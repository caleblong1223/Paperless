/**
 * Rework Flow Interface Component Tests
 * Tests for the rework flow interface component
 */

import React from 'react';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import '@testing-library/jest-dom';
import ReworkFlowInterface from '../ReworkFlowInterface';

// Mock the service
jest.mock('../../services/reworkFlowService', () => {
  const mockService = {
    getReworkQueue: jest.fn(),
    assignRework: jest.fn(),
    completeRework: jest.fn(),
    cancelRework: jest.fn()
  };

  return {
    __esModule: true,
    default: mockService,
    ...mockService
  };
});

type ReworkFlowService = typeof import('../../services/reworkFlowService').default;
const mockReworkFlowService = require('../../services/reworkFlowService').default as jest.Mocked<ReworkFlowService>;

jest.mock('lucide-react', () => {
  const React = require('react');
  const MockIcon = React.forwardRef<HTMLSpanElement, React.HTMLAttributes<HTMLSpanElement>>((props, ref) => (
    <span ref={ref} {...props} />
  ));

  return {
    RotateCcw: MockIcon,
    Clock: MockIcon,
    User: MockIcon,
    AlertTriangle: MockIcon,
    CheckCircle: MockIcon,
    XCircle: MockIcon,
    Play: MockIcon,
    Pause: MockIcon,
    Square: MockIcon,
    Filter: MockIcon,
    Search: MockIcon,
    RefreshCw: MockIcon
  };
});

const mockReworkEntries = [
  {
    reworkId: 'REWORK_1',
    panelId: 'PANEL_123',
    failureStationId: 'STATION_1',
    line: 'LINE_1',
    failureReasons: ['Quality defect', 'Solder joint issue'],
    operatorId: 'OP_001',
    status: 'PENDING',
    priority: 'HIGH',
    createdAt: '2024-01-01T10:00:00Z',
    reworkStationId: 'STATION_1',
    estimatedDuration: 45,
    reworkCount: 1,
    notes: []
  },
  {
    reworkId: 'REWORK_2',
    panelId: 'PANEL_456',
    failureStationId: 'STATION_2',
    line: 'LINE_1',
    failureReasons: ['Equipment malfunction'],
    operatorId: 'OP_002',
    status: 'IN_PROGRESS',
    priority: 'NORMAL',
    createdAt: '2024-01-01T11:00:00Z',
    reworkStationId: 'STATION_2',
    estimatedDuration: 30,
    reworkCount: 2,
    assignedOperator: 'OP_003',
    startedAt: '2024-01-01T11:30:00Z',
    notes: []
  }
];

const defaultProps = {
  stationId: 'STATION_1',
  line: 'LINE_1' as const,
  onReworkSelect: jest.fn(),
  onReworkComplete: jest.fn()
};

type ReworkFlowProps = React.ComponentProps<typeof ReworkFlowInterface>;

const renderInterface = async (props: Partial<ReworkFlowProps> = {}) => {
  const view = render(<ReworkFlowInterface {...defaultProps} {...props} />);
  await waitFor(() => {
    expect(mockReworkFlowService.getReworkQueue).toHaveBeenCalled();
  });
  return view;
};

describe('ReworkFlowInterface', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockReworkFlowService.getReworkQueue.mockResolvedValue(mockReworkEntries as any);
  });

  test('renders rework flow interface', async () => {
    await renderInterface();
    
    expect(screen.getByText('Rework Flow - STATION_1')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('Search by panel ID or failure reason...')).toBeInTheDocument();
    
    // Wait for rework entries to load
    await screen.findByText('PANEL_123');
    await screen.findByText('PANEL_456');
  });

  test('displays rework entries with correct information', async () => {
    await renderInterface();
    
    const cards = await screen.findAllByTestId('rework-entry');
    const firstCard = cards[0];
    const cardScope = within(firstCard);

    expect(cardScope.getByText('PANEL_123')).toBeInTheDocument();
    expect(cardScope.getByText('Quality defect')).toBeInTheDocument();
    expect(cardScope.getByText('Solder joint issue')).toBeInTheDocument();
    expect(cardScope.getByText('HIGH')).toBeInTheDocument();
    expect(cardScope.getByText('PENDING')).toBeInTheDocument();
  });

  test('handles rework selection', async () => {
    await renderInterface();
    
    await waitFor(() => {
      expect(screen.getByText('Select')).toBeInTheDocument();
    });
    
    const selectButton = screen.getByText('Select');
    fireEvent.click(selectButton);
    
    expect(defaultProps.onReworkSelect).toHaveBeenCalledWith('REWORK_1');
  });

  test('handles rework completion', async () => {
    mockReworkFlowService.completeRework.mockResolvedValue({} as any);
    
    await renderInterface();
    
    await waitFor(() => {
      expect(screen.getByText('Complete')).toBeInTheDocument();
    });
    
    const completeButton = screen.getByText('Complete');
    fireEvent.click(completeButton);
    
    await waitFor(() => {
      expect(mockReworkFlowService.completeRework).toHaveBeenCalledWith('REWORK_2', true, 'current-operator');
      expect(defaultProps.onReworkComplete).toHaveBeenCalledWith('REWORK_2', true);
    });
  });

  test('handles rework failure', async () => {
    mockReworkFlowService.completeRework.mockResolvedValue({} as any);
    
    await renderInterface();
    
    await waitFor(() => {
      expect(screen.getByText('Fail')).toBeInTheDocument();
    });
    
    const failButton = screen.getByText('Fail');
    fireEvent.click(failButton);
    
    await waitFor(() => {
      expect(mockReworkFlowService.completeRework).toHaveBeenCalledWith('REWORK_2', false, 'current-operator');
      expect(defaultProps.onReworkComplete).toHaveBeenCalledWith('REWORK_2', false);
    });
  });

  test('handles rework cancellation', async () => {
    mockReworkFlowService.cancelRework.mockResolvedValue({} as any);
    
    await renderInterface();
    
    await waitFor(() => {
      expect(screen.getAllByText('Cancel')).toHaveLength(2);
    });
    
    const cancelButtons = screen.getAllByText('Cancel');
    fireEvent.click(cancelButtons[0]);
    
    await waitFor(() => {
      expect(mockReworkFlowService.cancelRework).toHaveBeenCalledWith('REWORK_1', 'Cancelled by operator');
    });
  });

  test('filters rework entries by status', async () => {
    await renderInterface();
    
    await waitFor(() => {
      expect(screen.getByText('PANEL_123')).toBeInTheDocument();
      expect(screen.getByText('PANEL_456')).toBeInTheDocument();
    });
    
    // Filter by PENDING
    const pendingButton = screen.getAllByRole('button', { name: 'PENDING' })[0];
    fireEvent.click(pendingButton);
    
    await waitFor(() => {
      expect(screen.getByText('PANEL_123')).toBeInTheDocument();
      expect(screen.queryByText('PANEL_456')).not.toBeInTheDocument();
    });
  });

  test('searches rework entries', async () => {
    await renderInterface();
    
    await waitFor(() => {
      expect(screen.getByText('PANEL_123')).toBeInTheDocument();
      expect(screen.getByText('PANEL_456')).toBeInTheDocument();
    });
    
    const searchInput = screen.getByPlaceholderText('Search by panel ID or failure reason...');
    fireEvent.change(searchInput, { target: { value: 'PANEL_123' } });
    
    await waitFor(() => {
      expect(screen.getByText('PANEL_123')).toBeInTheDocument();
      expect(screen.queryByText('PANEL_456')).not.toBeInTheDocument();
    });
  });

  test('displays loading state', async () => {
    mockReworkFlowService.getReworkQueue.mockImplementation(() => new Promise(() => {}));
    
    await renderInterface();
    
    expect(screen.getByText('Loading rework queue...')).toBeInTheDocument();
  });

  test('displays error state', async () => {
    mockReworkFlowService.getReworkQueue.mockRejectedValue(new Error('Failed to load'));
    
    await renderInterface();
    
    await waitFor(() => {
      expect(screen.getByText('Failed to load')).toBeInTheDocument();
    });
  });

  test('displays empty state when no rework entries', async () => {
    mockReworkFlowService.getReworkQueue.mockResolvedValue([]);
    
    await renderInterface();
    
    await waitFor(() => {
      expect(screen.getByText('No rework entries found')).toBeInTheDocument();
    });
  });

  test('shows correct priority colors', async () => {
    await renderInterface();
    
    const highPriority = await screen.findByText('HIGH');
    expect(highPriority).toHaveClass('bg-orange-100', 'text-orange-800');
  });

  test('shows correct status colors', async () => {
    await renderInterface();
    
    const cards = await screen.findAllByTestId('rework-entry');
    const firstCard = cards[0];
    const pendingStatus = within(firstCard).getByTestId('rework-status');
    expect(pendingStatus).toHaveClass('bg-yellow-100', 'text-yellow-800');
  });

  test('displays duration information', async () => {
    await renderInterface();
    
    await waitFor(() => {
      expect(screen.getByText(/Est:\s*45m/)).toBeInTheDocument();
      expect(screen.getByText(/Est:\s*30m/)).toBeInTheDocument();
    });
  });

  test('displays rework count', async () => {
    await renderInterface();
    
    await waitFor(() => {
      expect(screen.getByText(/Rework\s*#1/)).toBeInTheDocument();
      expect(screen.getByText(/Rework\s*#2/)).toBeInTheDocument();
    });
  });

  test('displays assigned operator information', async () => {
    await renderInterface();
    
    await waitFor(() => {
      expect(screen.getByText(/Assigned to:\s*OP_003/)).toBeInTheDocument();
    });
  });

  test('displays timestamps', async () => {
    await renderInterface();
    
    await waitFor(() => {
      expect(screen.getAllByText(/Created:/).length).toBeGreaterThan(0);
      expect(screen.getAllByText(/Started:/).length).toBeGreaterThan(0);
    });
  });

  test('handles refresh button click', async () => {
    const mockGetReworkQueue = mockReworkFlowService.getReworkQueue;
    
    await renderInterface();
    
    await waitFor(() => {
      expect(mockGetReworkQueue).toHaveBeenCalledTimes(1);
    });
    
    const refreshButton = screen.getByTitle('Refresh queue');
    fireEvent.click(refreshButton);
    
    await waitFor(() => {
      expect(mockGetReworkQueue).toHaveBeenCalledTimes(2);
    });
  });

  test('applies custom className', async () => {
    const customClass = 'custom-class';
    await renderInterface({ className: customClass });
    
    const container = screen.getByText('Rework Flow - STATION_1').closest('.rework-flow-interface');
    expect(container).toHaveClass(customClass);
  });
});
