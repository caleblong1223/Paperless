/**
 * Rework Flow Interface Component Tests
 * Tests for the rework flow interface component
 */

import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import ReworkFlowInterface from '../ReworkFlowInterface';

// Mock the service
jest.mock('../../services/reworkFlowService', () => ({
  getReworkQueue: jest.fn(),
  assignRework: jest.fn(),
  completeRework: jest.fn(),
  cancelRework: jest.fn()
}));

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

describe('ReworkFlowInterface', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    require('../../services/reworkFlowService').getReworkQueue.mockResolvedValue(mockReworkEntries);
  });

  test('renders rework flow interface', async () => {
    render(<ReworkFlowInterface {...defaultProps} />);
    
    expect(screen.getByText('Rework Flow - STATION_1')).toBeInTheDocument();
    expect(screen.getByText('Search by panel ID or failure reason...')).toBeInTheDocument();
    
    // Wait for rework entries to load
    await waitFor(() => {
      expect(screen.getByText('PANEL_123')).toBeInTheDocument();
      expect(screen.getByText('PANEL_456')).toBeInTheDocument();
    });
  });

  test('displays rework entries with correct information', async () => {
    render(<ReworkFlowInterface {...defaultProps} />);
    
    await waitFor(() => {
      expect(screen.getByText('PANEL_123')).toBeInTheDocument();
      expect(screen.getByText('Quality defect')).toBeInTheDocument();
      expect(screen.getByText('Solder joint issue')).toBeInTheDocument();
      expect(screen.getByText('HIGH')).toBeInTheDocument();
      expect(screen.getByText('PENDING')).toBeInTheDocument();
    });
  });

  test('handles rework selection', async () => {
    render(<ReworkFlowInterface {...defaultProps} />);
    
    await waitFor(() => {
      expect(screen.getByText('Select')).toBeInTheDocument();
    });
    
    const selectButton = screen.getByText('Select');
    fireEvent.click(selectButton);
    
    expect(defaultProps.onReworkSelect).toHaveBeenCalledWith('REWORK_1');
  });

  test('handles rework completion', async () => {
    require('../../services/reworkFlowService').completeRework.mockResolvedValue({});
    
    render(<ReworkFlowInterface {...defaultProps} />);
    
    await waitFor(() => {
      expect(screen.getByText('Complete')).toBeInTheDocument();
    });
    
    const completeButton = screen.getByText('Complete');
    fireEvent.click(completeButton);
    
    await waitFor(() => {
      expect(require('../../services/reworkFlowService').completeRework).toHaveBeenCalledWith('REWORK_2', true, 'current-operator');
      expect(defaultProps.onReworkComplete).toHaveBeenCalledWith('REWORK_2', true);
    });
  });

  test('handles rework failure', async () => {
    require('../../services/reworkFlowService').completeRework.mockResolvedValue({});
    
    render(<ReworkFlowInterface {...defaultProps} />);
    
    await waitFor(() => {
      expect(screen.getByText('Fail')).toBeInTheDocument();
    });
    
    const failButton = screen.getByText('Fail');
    fireEvent.click(failButton);
    
    await waitFor(() => {
      expect(require('../../services/reworkFlowService').completeRework).toHaveBeenCalledWith('REWORK_2', false, 'current-operator');
      expect(defaultProps.onReworkComplete).toHaveBeenCalledWith('REWORK_2', false);
    });
  });

  test('handles rework cancellation', async () => {
    require('../../services/reworkFlowService').cancelRework.mockResolvedValue({});
    
    render(<ReworkFlowInterface {...defaultProps} />);
    
    await waitFor(() => {
      expect(screen.getAllByText('Cancel')).toHaveLength(2);
    });
    
    const cancelButtons = screen.getAllByText('Cancel');
    fireEvent.click(cancelButtons[0]);
    
    await waitFor(() => {
      expect(require('../../services/reworkFlowService').cancelRework).toHaveBeenCalledWith('REWORK_1', 'Cancelled by operator');
    });
  });

  test('filters rework entries by status', async () => {
    render(<ReworkFlowInterface {...defaultProps} />);
    
    await waitFor(() => {
      expect(screen.getByText('PANEL_123')).toBeInTheDocument();
      expect(screen.getByText('PANEL_456')).toBeInTheDocument();
    });
    
    // Filter by PENDING
    const pendingButton = screen.getByText('PENDING');
    fireEvent.click(pendingButton);
    
    await waitFor(() => {
      expect(screen.getByText('PANEL_123')).toBeInTheDocument();
      expect(screen.queryByText('PANEL_456')).not.toBeInTheDocument();
    });
  });

  test('searches rework entries', async () => {
    render(<ReworkFlowInterface {...defaultProps} />);
    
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

  test('displays loading state', () => {
    require('../../services/reworkFlowService').getReworkQueue.mockImplementation(() => new Promise(() => {}));
    
    render(<ReworkFlowInterface {...defaultProps} />);
    
    expect(screen.getByText('Loading rework queue...')).toBeInTheDocument();
  });

  test('displays error state', async () => {
    require('../../services/reworkFlowService').getReworkQueue.mockRejectedValue(new Error('Failed to load'));
    
    render(<ReworkFlowInterface {...defaultProps} />);
    
    await waitFor(() => {
      expect(screen.getByText('Failed to load')).toBeInTheDocument();
    });
  });

  test('displays empty state when no rework entries', async () => {
    require('../../services/reworkFlowService').getReworkQueue.mockResolvedValue([]);
    
    render(<ReworkFlowInterface {...defaultProps} />);
    
    await waitFor(() => {
      expect(screen.getByText('No rework entries found')).toBeInTheDocument();
    });
  });

  test('shows correct priority colors', async () => {
    render(<ReworkFlowInterface {...defaultProps} />);
    
    await waitFor(() => {
      const highPriority = screen.getByText('HIGH');
      expect(highPriority).toHaveClass('bg-orange-100', 'text-orange-800');
    });
  });

  test('shows correct status colors', async () => {
    render(<ReworkFlowInterface {...defaultProps} />);
    
    await waitFor(() => {
      const pendingStatus = screen.getByText('PENDING');
      expect(pendingStatus).toHaveClass('bg-yellow-100', 'text-yellow-800');
    });
  });

  test('displays duration information', async () => {
    render(<ReworkFlowInterface {...defaultProps} />);
    
    await waitFor(() => {
      expect(screen.getByText('Est: 45m')).toBeInTheDocument();
      expect(screen.getByText('Est: 30m')).toBeInTheDocument();
    });
  });

  test('displays rework count', async () => {
    render(<ReworkFlowInterface {...defaultProps} />);
    
    await waitFor(() => {
      expect(screen.getByText('Rework #1')).toBeInTheDocument();
      expect(screen.getByText('Rework #2')).toBeInTheDocument();
    });
  });

  test('displays assigned operator information', async () => {
    render(<ReworkFlowInterface {...defaultProps} />);
    
    await waitFor(() => {
      expect(screen.getByText('Assigned to: OP_003')).toBeInTheDocument();
    });
  });

  test('displays timestamps', async () => {
    render(<ReworkFlowInterface {...defaultProps} />);
    
    await waitFor(() => {
      expect(screen.getByText('Created: 1/1/2024, 10:00:00 AM')).toBeInTheDocument();
      expect(screen.getByText('Started: 1/1/2024, 11:30:00 AM')).toBeInTheDocument();
    });
  });

  test('handles refresh button click', async () => {
    const mockGetReworkQueue = require('../../services/reworkFlowService').getReworkQueue;
    
    render(<ReworkFlowInterface {...defaultProps} />);
    
    await waitFor(() => {
      expect(mockGetReworkQueue).toHaveBeenCalledTimes(1);
    });
    
    const refreshButton = screen.getByTitle('Refresh queue');
    fireEvent.click(refreshButton);
    
    await waitFor(() => {
      expect(mockGetReworkQueue).toHaveBeenCalledTimes(2);
    });
  });

  test('applies custom className', () => {
    const customClass = 'custom-class';
    render(<ReworkFlowInterface {...defaultProps} className={customClass} />);
    
    const container = screen.getByText('Rework Flow - STATION_1').closest('.rework-flow-interface');
    expect(container).toHaveClass(customClass);
  });
});
