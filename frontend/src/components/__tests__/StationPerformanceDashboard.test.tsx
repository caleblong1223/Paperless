/**
 * Station Performance Dashboard Component Tests
 * Tests for the station performance dashboard component
 */

import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import StationPerformanceDashboard from '../StationPerformanceDashboard';

// Mock the service
jest.mock('../../services/stationPerformanceService', () => ({
  getStationMetrics: jest.fn(),
  getStationOperators: jest.fn(),
  getOperatorMetrics: jest.fn()
}));

const mockMetrics = {
  stationId: 'STATION_1',
  timePeriod: 'REAL_TIME',
  timestamp: '2024-01-01T12:00:00Z',
  inspectionDuration: {
    current: 45,
    average: 50,
    min: 30,
    max: 80,
    trend: 5.2
  },
  throughput: {
    current: 12.5,
    trend: -2.1,
    completed: 25
  },
  errorRate: {
    current: 3.2,
    trend: -1.5,
    total: 2
  },
  qualityScore: {
    current: 87.5,
    average: 85.0,
    trend: 2.3
  },
  efficiency: {
    current: 92.1,
    average: 88.5,
    trend: 1.8
  },
  realTime: {
    activeInspections: 3,
    currentThroughput: 12.5,
    recentErrors: 1
  },
  trends: {
    inspectionDuration: 5.2,
    throughput: -2.1,
    errorRate: -1.5,
    qualityScore: 2.3,
    efficiency: 1.8
  },
  performance: 'GOOD'
};

const mockOperatorMetrics = [
  {
    operatorId: 'OP_001',
    timePeriod: 'REAL_TIME',
    timestamp: '2024-01-01T12:00:00Z',
    totalInspections: 15,
    averageDuration: 45,
    successRate: 93.3,
    errorRate: 2.1,
    qualityScore: 88.5,
    efficiency: 91.2,
    performance: 'GOOD',
    trends: {
      inspectionDuration: 2.1,
      successRate: 1.5,
      errorRate: -0.8,
      qualityScore: 3.2,
      efficiency: 2.1
    }
  },
  {
    operatorId: 'OP_002',
    timePeriod: 'REAL_TIME',
    timestamp: '2024-01-01T12:00:00Z',
    totalInspections: 12,
    averageDuration: 52,
    successRate: 91.7,
    errorRate: 3.2,
    qualityScore: 85.0,
    efficiency: 89.5,
    performance: 'AVERAGE',
    trends: {
      inspectionDuration: -1.2,
      successRate: 0.8,
      errorRate: 1.2,
      qualityScore: 1.5,
      efficiency: 0.9
    }
  }
];

const defaultProps = {
  stationId: 'STATION_1',
  line: 'LINE_1' as const,
  onStationSelect: jest.fn()
};

describe('StationPerformanceDashboard', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    require('../../services/stationPerformanceService').getStationMetrics.mockResolvedValue(mockMetrics);
    require('../../services/stationPerformanceService').getStationOperators.mockResolvedValue(['OP_001', 'OP_002']);
    require('../../services/stationPerformanceService').getOperatorMetrics
      .mockResolvedValueOnce(mockOperatorMetrics[0])
      .mockResolvedValueOnce(mockOperatorMetrics[1]);
  });

  test('renders performance dashboard with station data', async () => {
    render(<StationPerformanceDashboard {...defaultProps} />);
    
    expect(screen.getByText('Performance Dashboard')).toBeInTheDocument();
    expect(screen.getByText('STATION_1 • LINE_1 • real-time')).toBeInTheDocument();
    
    // Wait for metrics to load
    await waitFor(() => {
      expect(screen.getByText('45s')).toBeInTheDocument();
      expect(screen.getByText('12.5/hr')).toBeInTheDocument();
      expect(screen.getByText('3.2%')).toBeInTheDocument();
      expect(screen.getByText('87.5%')).toBeInTheDocument();
    });
  });

  test('displays no station selected message when no stationId', () => {
    render(<StationPerformanceDashboard {...defaultProps} stationId={undefined} />);
    
    expect(screen.getByText('No Station Selected')).toBeInTheDocument();
    expect(screen.getByText('Select a station to view performance metrics')).toBeInTheDocument();
  });

  test('displays inspection duration metrics', async () => {
    render(<StationPerformanceDashboard {...defaultProps} />);
    
    await waitFor(() => {
      expect(screen.getByText('Inspection Duration')).toBeInTheDocument();
      expect(screen.getByText('45s')).toBeInTheDocument();
      expect(screen.getByText('Avg: 50s')).toBeInTheDocument();
    });
  });

  test('displays throughput metrics', async () => {
    render(<StationPerformanceDashboard {...defaultProps} />);
    
    await waitFor(() => {
      expect(screen.getByText('Throughput')).toBeInTheDocument();
      expect(screen.getByText('12.5/hr')).toBeInTheDocument();
      expect(screen.getByText('25 completed')).toBeInTheDocument();
    });
  });

  test('displays error rate metrics', async () => {
    render(<StationPerformanceDashboard {...defaultProps} />);
    
    await waitFor(() => {
      expect(screen.getByText('Error Rate')).toBeInTheDocument();
      expect(screen.getByText('3.2%')).toBeInTheDocument();
      expect(screen.getByText('2 errors')).toBeInTheDocument();
    });
  });

  test('displays quality score metrics', async () => {
    render(<StationPerformanceDashboard {...defaultProps} />);
    
    await waitFor(() => {
      expect(screen.getByText('Quality Score')).toBeInTheDocument();
      expect(screen.getByText('87.5%')).toBeInTheDocument();
      expect(screen.getByText('Avg: 85.0%')).toBeInTheDocument();
    });
  });

  test('displays performance level', async () => {
    render(<StationPerformanceDashboard {...defaultProps} />);
    
    await waitFor(() => {
      expect(screen.getByText('Performance Level')).toBeInTheDocument();
      expect(screen.getByText('Good')).toBeInTheDocument();
    });
  });

  test('displays real-time status', async () => {
    render(<StationPerformanceDashboard {...defaultProps} />);
    
    await waitFor(() => {
      expect(screen.getByText('Real-time Status')).toBeInTheDocument();
      expect(screen.getByText('3')).toBeInTheDocument();
      expect(screen.getByText('Active Inspections')).toBeInTheDocument();
      expect(screen.getByText('12.5')).toBeInTheDocument();
      expect(screen.getByText('Current Throughput/hr')).toBeInTheDocument();
      expect(screen.getByText('1')).toBeInTheDocument();
      expect(screen.getByText('Recent Errors')).toBeInTheDocument();
    });
  });

  test('displays operator performance', async () => {
    render(<StationPerformanceDashboard {...defaultProps} />);
    
    await waitFor(() => {
      expect(screen.getByText('Operator Performance')).toBeInTheDocument();
      expect(screen.getByText('OP_001')).toBeInTheDocument();
      expect(screen.getByText('OP_002')).toBeInTheDocument();
      expect(screen.getByText('15 inspections • 45s avg')).toBeInTheDocument();
      expect(screen.getByText('12 inspections • 52s avg')).toBeInTheDocument();
    });
  });

  test('handles time period change', async () => {
    render(<StationPerformanceDashboard {...defaultProps} />);
    
    const timePeriodSelect = screen.getByDisplayValue('Real-time (5min)');
    fireEvent.change(timePeriodSelect, { target: { value: 'DAILY' } });
    
    await waitFor(() => {
      expect(require('../../services/stationPerformanceService').getStationMetrics).toHaveBeenCalledWith('STATION_1', 'DAILY');
    });
  });

  test('handles auto-refresh toggle', async () => {
    render(<StationPerformanceDashboard {...defaultProps} />);
    
    const autoRefreshButton = screen.getByTitle('Auto-refresh enabled');
    fireEvent.click(autoRefreshButton);
    
    expect(screen.getByTitle('Auto-refresh disabled')).toBeInTheDocument();
  });

  test('handles manual refresh', async () => {
    render(<StationPerformanceDashboard {...defaultProps} />);
    
    const refreshButton = screen.getByTitle('Refresh metrics');
    fireEvent.click(refreshButton);
    
    await waitFor(() => {
      expect(require('../../services/stationPerformanceService').getStationMetrics).toHaveBeenCalledTimes(2);
    });
  });

  test('handles historical data toggle', async () => {
    render(<StationPerformanceDashboard {...defaultProps} />);
    
    const historicalButton = screen.getByText('Show Historical');
    fireEvent.click(historicalButton);
    
    expect(screen.getByText('Hide Historical')).toBeInTheDocument();
    expect(screen.getByText('Historical Trends')).toBeInTheDocument();
  });

  test('displays loading state', () => {
    require('../../services/stationPerformanceService').getStationMetrics.mockImplementation(() => new Promise(() => {}));
    
    render(<StationPerformanceDashboard {...defaultProps} />);
    
    expect(screen.getByText('Loading metrics...')).toBeInTheDocument();
  });

  test('displays error state', async () => {
    require('../../services/stationPerformanceService').getStationMetrics.mockRejectedValue(new Error('Failed to load'));
    
    render(<StationPerformanceDashboard {...defaultProps} />);
    
    await waitFor(() => {
      expect(screen.getByText('Failed to load')).toBeInTheDocument();
    });
  });

  test('shows trend indicators', async () => {
    render(<StationPerformanceDashboard {...defaultProps} />);
    
    await waitFor(() => {
      // Positive trend (green)
      expect(screen.getByText('5.2%')).toBeInTheDocument();
      expect(screen.getByText('2.3%')).toBeInTheDocument();
      
      // Negative trend (red)
      expect(screen.getByText('2.1%')).toBeInTheDocument();
      expect(screen.getByText('1.5%')).toBeInTheDocument();
    });
  });

  test('handles export metrics', async () => {
    // Mock URL.createObjectURL and document.createElement
    const mockCreateElement = jest.fn();
    const mockClick = jest.fn();
    const mockAppendChild = jest.fn();
    const mockRemoveChild = jest.fn();
    
    mockCreateElement.mockReturnValue({
      href: '',
      download: '',
      click: mockClick
    });
    
    Object.defineProperty(document, 'createElement', {
      value: mockCreateElement,
      writable: true
    });
    
    Object.defineProperty(document.body, 'appendChild', {
      value: mockAppendChild,
      writable: true
    });
    
    Object.defineProperty(document.body, 'removeChild', {
      value: mockRemoveChild,
      writable: true
    });
    
    Object.defineProperty(URL, 'createObjectURL', {
      value: jest.fn(() => 'mock-url'),
      writable: true
    });
    
    Object.defineProperty(URL, 'revokeObjectURL', {
      value: jest.fn(),
      writable: true
    });
    
    render(<StationPerformanceDashboard {...defaultProps} />);
    
    await waitFor(() => {
      expect(screen.getByText('Performance Dashboard')).toBeInTheDocument();
    });
    
    const exportButton = screen.getByTitle('Export metrics');
    fireEvent.click(exportButton);
    
    expect(mockCreateElement).toHaveBeenCalledWith('a');
    expect(mockClick).toHaveBeenCalled();
  });

  test('applies custom className', () => {
    const customClass = 'custom-class';
    render(<StationPerformanceDashboard {...defaultProps} className={customClass} />);
    
    const container = screen.getByText('Performance Dashboard').closest('.station-performance-dashboard');
    expect(container).toHaveClass(customClass);
  });

  test('shows different performance levels with correct styling', async () => {
    const excellentMetrics = { ...mockMetrics, performance: 'EXCELLENT' };
    require('../../services/stationPerformanceService').getStationMetrics.mockResolvedValue(excellentMetrics);
    
    render(<StationPerformanceDashboard {...defaultProps} />);
    
    await waitFor(() => {
      expect(screen.getByText('Excellent')).toBeInTheDocument();
    });
  });

  test('handles empty operator metrics', async () => {
    require('../../services/stationPerformanceService').getStationOperators.mockResolvedValue([]);
    require('../../services/stationPerformanceService').getOperatorMetrics.mockResolvedValue([]);
    
    render(<StationPerformanceDashboard {...defaultProps} />);
    
    await waitFor(() => {
      expect(screen.getByText('Performance Dashboard')).toBeInTheDocument();
      expect(screen.queryByText('Operator Performance')).not.toBeInTheDocument();
    });
  });
});
