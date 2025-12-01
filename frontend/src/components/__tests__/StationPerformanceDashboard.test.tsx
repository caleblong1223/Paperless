/**
 * Station Performance Dashboard Component Tests
 * Tests for the station performance dashboard component
 */

import React from 'react';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import '@testing-library/jest-dom';
import StationPerformanceDashboard from '../StationPerformanceDashboard';

// Mock the service
jest.mock('../../services/stationPerformanceService', () => {
  const mockService = {
    getStationMetrics: jest.fn(),
    getStationOperators: jest.fn(),
    getOperatorMetrics: jest.fn()
  };

  return {
    __esModule: true,
    default: mockService,
    ...mockService
  };
});

type StationPerformanceService = typeof import('../../services/stationPerformanceService').default;
const mockStationPerformanceService = require('../../services/stationPerformanceService').default as jest.Mocked<StationPerformanceService>;

jest.mock('lucide-react', () => {
  const React = require('react');
  const MockIcon = React.forwardRef<HTMLSpanElement, React.HTMLAttributes<HTMLSpanElement>>((props, ref) => (
    <span ref={ref} {...props} />
  ));

  return {
    Activity: MockIcon,
    Clock: MockIcon,
    TrendingUp: MockIcon,
    TrendingDown: MockIcon,
    AlertTriangle: MockIcon,
    CheckCircle: MockIcon,
    Users: MockIcon,
    BarChart3: MockIcon,
    RefreshCw: MockIcon,
    Filter: MockIcon,
    Download: MockIcon,
    Eye: MockIcon,
    EyeOff: MockIcon
  };
});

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

const renderDashboard = async (props: Partial<typeof defaultProps> = {}) => {
  let utils: ReturnType<typeof render>;
  await act(async () => {
    utils = render(<StationPerformanceDashboard {...defaultProps} {...props} />);
  });
  return utils!;
};

describe('StationPerformanceDashboard', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockStationPerformanceService.getStationMetrics.mockResolvedValue(mockMetrics);
    mockStationPerformanceService.getStationOperators.mockResolvedValue(['OP_001', 'OP_002']);
    mockStationPerformanceService.getOperatorMetrics
      .mockResolvedValueOnce(mockOperatorMetrics[0])
      .mockResolvedValueOnce(mockOperatorMetrics[1]);
  });

  test('renders performance dashboard with station data', async () => {
    await renderDashboard();
    
    expect(screen.getByText('Performance Dashboard')).toBeInTheDocument();
    expect(
      screen.getByText((content) => content.replace(/\s+/g, ' ').includes('STATION_1 • LINE_1'))
    ).toBeInTheDocument();
    
    // Wait for metrics to load
    await waitFor(() => {
      expect(screen.getByText('45s')).toBeInTheDocument();
      expect(screen.getByText('12.5/hr')).toBeInTheDocument();
      expect(screen.getByText('3.2%')).toBeInTheDocument();
      expect(screen.getByText('87.5%')).toBeInTheDocument();
    });
  });

  test('displays no station selected message when no stationId', async () => {
    await renderDashboard({ stationId: undefined });
    
    expect(screen.getByText('No Station Selected')).toBeInTheDocument();
    expect(screen.getByText('Select a station to view performance metrics')).toBeInTheDocument();
  });

  test('displays inspection duration metrics', async () => {
    await renderDashboard();
    
    await waitFor(() => {
      expect(screen.getByText('Inspection Duration')).toBeInTheDocument();
      expect(screen.getByText('45s')).toBeInTheDocument();
      expect(screen.getByText('Avg: 50s')).toBeInTheDocument();
    });
  });

  test('displays throughput metrics', async () => {
    await renderDashboard();
    
    await waitFor(() => {
      expect(screen.getByText('Throughput')).toBeInTheDocument();
      expect(screen.getByText('12.5/hr')).toBeInTheDocument();
      expect(screen.getByText('25 completed')).toBeInTheDocument();
    });
  });

  test('displays error rate metrics', async () => {
    await renderDashboard();
    
    await waitFor(() => {
      expect(screen.getByText('Error Rate')).toBeInTheDocument();
      expect(screen.getByText('3.2%')).toBeInTheDocument();
      expect(screen.getByText('2 errors')).toBeInTheDocument();
    });
  });

  test('displays quality score metrics', async () => {
    await renderDashboard();
    
    await waitFor(() => {
      expect(screen.getByText('Quality Score')).toBeInTheDocument();
      expect(screen.getByText('87.5%')).toBeInTheDocument();
      expect(screen.getByText('Avg: 85.0%')).toBeInTheDocument();
    });
  });

  test('displays performance level', async () => {
    await renderDashboard();
    
    await screen.findByText('Performance Level');
    expect(screen.getAllByText('Good').length).toBeGreaterThan(0);
  });

  test('displays real-time status', async () => {
    await renderDashboard();
    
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
    await renderDashboard();
    
    await waitFor(() => {
      expect(screen.getByText('Operator Performance')).toBeInTheDocument();
      expect(screen.getByText('OP_001')).toBeInTheDocument();
      expect(screen.getByText('OP_002')).toBeInTheDocument();
      expect(screen.getByText('15 inspections • 45s avg')).toBeInTheDocument();
      expect(screen.getByText('12 inspections • 52s avg')).toBeInTheDocument();
    });
  });

  test('handles time period change', async () => {
    await renderDashboard();
    
    const timePeriodSelect = await screen.findByDisplayValue('Real-time (5min)');
    fireEvent.change(timePeriodSelect, { target: { value: 'DAILY' } });
    
    await waitFor(() => {
      expect(mockStationPerformanceService.getStationMetrics).toHaveBeenCalledWith('STATION_1', 'DAILY');
    });
  });

  test('handles auto-refresh toggle', async () => {
    await renderDashboard();
    
    const autoRefreshButton = screen.getByTitle('Auto-refresh enabled');
    fireEvent.click(autoRefreshButton);
    
    expect(screen.getByTitle('Auto-refresh disabled')).toBeInTheDocument();
  });

  test('handles manual refresh', async () => {
    await renderDashboard();
    
    const refreshButton = await screen.findByTitle('Refresh metrics');
    await waitFor(() => expect(refreshButton).not.toBeDisabled());
    fireEvent.click(refreshButton);
    
    await waitFor(() => {
      expect(mockStationPerformanceService.getStationMetrics).toHaveBeenCalledTimes(2);
    });
  });

  test('handles historical data toggle', async () => {
    await renderDashboard();
    
    const historicalButton = await screen.findByText('Show Historical');
    fireEvent.click(historicalButton);
    
    await screen.findByText('Hide Historical');
    await screen.findByText('Historical Trends');
  });

  test('displays loading state', async () => {
    mockStationPerformanceService.getStationMetrics.mockImplementation(() => new Promise(() => {}));
    
    await renderDashboard();
    
    expect(screen.getByText('Loading metrics...')).toBeInTheDocument();
  });

  test('displays error state', async () => {
    mockStationPerformanceService.getStationMetrics.mockRejectedValue(new Error('Failed to load'));
    
    await renderDashboard();
    
    await waitFor(() => {
      expect(screen.getByText('Failed to load')).toBeInTheDocument();
    });
  });

  test('shows trend indicators', async () => {
    await renderDashboard();
    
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
    const actualCreateElement = document.createElement.bind(document);
    const anchorMock = actualCreateElement('a');
    const clickSpy = jest.spyOn(anchorMock, 'click').mockImplementation(() => {});
    const createElementSpy = jest.spyOn(document, 'createElement').mockImplementation((tag: string) => {
      if (tag.toLowerCase() === 'a') {
        return anchorMock;
      }
      return actualCreateElement(tag);
    });
    const appendChildSpy = jest.spyOn(document.body, 'appendChild');
    const removeChildSpy = jest.spyOn(document.body, 'removeChild');

    if (!URL.createObjectURL) {
      (URL as any).createObjectURL = () => '';
    }
    if (!URL.revokeObjectURL) {
      (URL as any).revokeObjectURL = () => {};
    }

    const createObjectUrlSpy = jest.spyOn(URL, 'createObjectURL').mockReturnValue('mock-url');
    const revokeObjectUrlSpy = jest.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    
    await renderDashboard();
    
    await screen.findByText('Performance Dashboard');
    
    const exportButton = screen.getByTitle('Export metrics');
    fireEvent.click(exportButton);
    
    expect(createElementSpy).toHaveBeenCalledWith('a');
    expect(clickSpy).toHaveBeenCalled();
    expect(appendChildSpy).toHaveBeenCalled();
    expect(removeChildSpy).toHaveBeenCalled();
    expect(createObjectUrlSpy).toHaveBeenCalled();
    expect(revokeObjectUrlSpy).toHaveBeenCalled();

    clickSpy.mockRestore();
    createElementSpy.mockRestore();
    appendChildSpy.mockRestore();
    removeChildSpy.mockRestore();
    createObjectUrlSpy.mockRestore();
    revokeObjectUrlSpy.mockRestore();
  });

  test('applies custom className', async () => {
    const customClass = 'custom-class';
    const { container } = await renderDashboard({ className: customClass });
    
    expect(container.firstChild).toHaveClass(customClass);
  });

  test('shows different performance levels with correct styling', async () => {
    const excellentMetrics = { ...mockMetrics, performance: 'EXCELLENT' };
    mockStationPerformanceService.getStationMetrics.mockResolvedValue(excellentMetrics);
    
    await renderDashboard();
    
    await waitFor(() => {
      expect(screen.getByText('Excellent')).toBeInTheDocument();
    });
  });

  test('handles empty operator metrics', async () => {
    mockStationPerformanceService.getStationOperators.mockResolvedValue([]);
    mockStationPerformanceService.getOperatorMetrics.mockResolvedValue([]);
    
    await renderDashboard();
    
    await waitFor(() => {
      expect(screen.getByText('Performance Dashboard')).toBeInTheDocument();
      expect(screen.queryByText('Operator Performance')).not.toBeInTheDocument();
    });
  });
});
