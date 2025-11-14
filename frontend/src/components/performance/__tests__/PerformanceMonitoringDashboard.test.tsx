/**
 * Performance Monitoring Dashboard Tests
 * Tests for the performance monitoring dashboard component
 */

import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import PerformanceMonitoringDashboard from '../PerformanceMonitoringDashboard';
import { performanceMonitoringService } from '../../../services/performanceMonitoringService';
import { useAuth } from '../../../contexts/AuthContext';

// Mock the services
jest.mock('../../../services/performanceMonitoringService');
jest.mock('../../../contexts/AuthContext');

const mockPerformanceMonitoringService = performanceMonitoringService as jest.Mocked<typeof performanceMonitoringService>;
const mockUseAuth = useAuth as jest.MockedFunction<typeof useAuth>;

// Mock UI components
jest.mock('../../../components/ui/Card', () => ({
  Card: ({ children, className, ...props }: any) => (
    <div data-testid="card" className={className} {...props}>
      {children}
    </div>
  )
}));

jest.mock('../../../components/ui/Button', () => ({
  Button: ({ children, onClick, disabled, ...props }: any) => (
    <button onClick={onClick} disabled={disabled} {...props}>
      {children}
    </button>
  )
}));

jest.mock('../../../components/ui/LoadingSpinner', () => ({
  LoadingSpinner: ({ size }: any) => (
    <div data-testid="loading-spinner" data-size={size}>
      Loading...
    </div>
  )
}));

jest.mock('../../../components/ui/StatusIndicator', () => ({
  StatusIndicator: ({ status, size }: any) => (
    <div data-testid="status-indicator" data-status={status} data-size={size}>
      {status}
    </div>
  )
}));

jest.mock('../../../components/ui/Toast', () => ({
  Toast: ({ message, type, onClose }: any) => (
    <div data-testid="toast" data-type={type}>
      {message}
      <button onClick={onClose}>Close</button>
    </div>
  )
}));

describe('PerformanceMonitoringDashboard', () => {
  const mockUser = {
    id: 'test-user-id',
    username: 'testuser',
    role: 'QC_MANAGER'
  };

  const mockMetrics = {
    responseTime: {
      current: 250,
      average: 200,
      max: 500,
      min: 100,
      threshold: 500
    },
    throughput: {
      current: 120,
      average: 100,
      threshold: 100
    },
    errorRate: {
      current: 0.02,
      average: 0.03,
      threshold: 0.05
    },
    equipmentUtilization: {
      highPotTester: 85,
      elTestEquipment: 90,
      stickerPrinter: 75
    }
  };

  const mockAlerts = [
    {
      id: 'alert-1',
      name: 'high_response_time',
      severity: 'warning' as const,
      message: 'Response time is above threshold',
      timestamp: new Date().toISOString(),
      action: 'optimize_queries',
      status: 'active' as const
    },
    {
      id: 'alert-2',
      name: 'critical_error_rate',
      severity: 'critical' as const,
      message: 'Error rate is critical',
      timestamp: new Date().toISOString(),
      action: 'investigate_errors',
      status: 'active' as const
    }
  ];

  const mockRecommendations = [
    {
      id: 'rec-1',
      recommendationId: 'optimization-1',
      title: 'Database Query Optimization',
      description: 'Optimize slow database queries',
      priority: 'high' as const,
      estimatedImpact: '30% improvement in response times',
      status: 'pending' as const,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    }
  ];

  const mockTrends = [
    {
      timestamp: new Date().toISOString(),
      metricName: 'response_time',
      avgValue: 200,
      maxValue: 300,
      minValue: 150,
      count: 10
    }
  ];

  beforeEach(() => {
    mockUseAuth.mockReturnValue({
      user: mockUser,
      login: jest.fn(),
      logout: jest.fn(),
      isLoading: false
    });

    // Mock all service methods that the component calls
    mockPerformanceMonitoringService.getDashboard.mockResolvedValue({});
    mockPerformanceMonitoringService.getMetrics.mockResolvedValue(mockMetrics);
    mockPerformanceMonitoringService.getAlerts.mockResolvedValue(mockAlerts);
    mockPerformanceMonitoringService.getRecommendations.mockResolvedValue(mockRecommendations);
    mockPerformanceMonitoringService.getTrends.mockResolvedValue(mockTrends);
    mockPerformanceMonitoringService.getHealthScore.mockResolvedValue(75);
    mockPerformanceMonitoringService.acknowledgeAlert.mockResolvedValue(undefined);
    mockPerformanceMonitoringService.resolveAlert.mockResolvedValue(undefined);
    mockPerformanceMonitoringService.updateRecommendation.mockResolvedValue(undefined);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('should render loading state initially', () => {
    render(<PerformanceMonitoringDashboard />);
    expect(screen.getByTestId('loading-spinner')).toBeInTheDocument();
  });

  it('should render dashboard after loading', async () => {
    render(<PerformanceMonitoringDashboard />);

    await waitFor(() => {
      expect(screen.getByText('Performance Monitoring Dashboard')).toBeInTheDocument();
    });

    expect(screen.getByText('Real-time performance monitoring and optimization for Station 4')).toBeInTheDocument();
  });

  it('should display health score', async () => {
    render(<PerformanceMonitoringDashboard />);

    await waitFor(() => {
      expect(screen.getByText('System Health Score')).toBeInTheDocument();
    });

    expect(screen.getByText('85.0')).toBeInTheDocument();
  });

  it('should display active alerts count', async () => {
    render(<PerformanceMonitoringDashboard />);

    await waitFor(() => {
      expect(screen.getByText('Active Alerts')).toBeInTheDocument();
    });

    expect(screen.getByText('2')).toBeInTheDocument();
    expect(screen.getByText('2 critical')).toBeInTheDocument();
  });

  it('should display pending recommendations count', async () => {
    render(<PerformanceMonitoringDashboard />);

    await waitFor(() => {
      expect(screen.getByText('Pending Recommendations')).toBeInTheDocument();
    });

    expect(screen.getByText('1')).toBeInTheDocument();
    expect(screen.getByText('1 high priority')).toBeInTheDocument();
  });

  it('should display performance metrics', async () => {
    render(<PerformanceMonitoringDashboard />);

    await waitFor(() => {
      expect(screen.getByText('Performance Metrics')).toBeInTheDocument();
    });

    expect(screen.getByText('Response Time')).toBeInTheDocument();
    expect(screen.getByText('250ms')).toBeInTheDocument();
    expect(screen.getByText('Throughput')).toBeInTheDocument();
    expect(screen.getByText('120/hr')).toBeInTheDocument();
    expect(screen.getByText('Error Rate')).toBeInTheDocument();
    expect(screen.getByText('2.00%')).toBeInTheDocument();
  });

  it('should display active alerts', async () => {
    render(<PerformanceMonitoringDashboard />);

    await waitFor(() => {
      expect(screen.getByText('Active Alerts')).toBeInTheDocument();
    });

    expect(screen.getByText('high_response_time')).toBeInTheDocument();
    expect(screen.getByText('Response time is above threshold')).toBeInTheDocument();
    expect(screen.getByText('critical_error_rate')).toBeInTheDocument();
    expect(screen.getByText('Error rate is critical')).toBeInTheDocument();
  });

  it('should display optimization recommendations', async () => {
    render(<PerformanceMonitoringDashboard />);

    await waitFor(() => {
      expect(screen.getByText('Optimization Recommendations')).toBeInTheDocument();
    });

    expect(screen.getByText('Database Query Optimization')).toBeInTheDocument();
    expect(screen.getByText('Optimize slow database queries')).toBeInTheDocument();
    expect(screen.getByText('Estimated Impact: 30% improvement in response times')).toBeInTheDocument();
  });

  it('should handle alert acknowledgment', async () => {
    render(<PerformanceMonitoringDashboard />);

    await waitFor(() => {
      expect(screen.getByText('Acknowledge')).toBeInTheDocument();
    });

    const acknowledgeButtons = screen.getAllByText('Acknowledge');
    fireEvent.click(acknowledgeButtons[0]);

    await waitFor(() => {
      expect(mockPerformanceMonitoringService.acknowledgeAlert).toHaveBeenCalledWith(
        'alert-1',
        'test-user-id',
        'Acknowledged from dashboard'
      );
    });
  });

  it('should handle alert resolution', async () => {
    render(<PerformanceMonitoringDashboard />);

    await waitFor(() => {
      expect(screen.getByText('Resolve')).toBeInTheDocument();
    });

    const resolveButtons = screen.getAllByText('Resolve');
    fireEvent.click(resolveButtons[0]);

    await waitFor(() => {
      expect(mockPerformanceMonitoringService.resolveAlert).toHaveBeenCalledWith(
        'alert-1',
        'test-user-id',
        'Resolved from dashboard'
      );
    });
  });

  it('should handle recommendation updates', async () => {
    render(<PerformanceMonitoringDashboard />);

    await waitFor(() => {
      expect(screen.getByText('Start')).toBeInTheDocument();
    });

    const startButton = screen.getByText('Start');
    fireEvent.click(startButton);

    await waitFor(() => {
      expect(mockPerformanceMonitoringService.updateRecommendation).toHaveBeenCalledWith(
        'optimization-1',
        {
          status: 'in_progress',
          implementationNotes: 'Updated from dashboard by testuser',
          updatedBy: 'test-user-id'
        }
      );
    });
  });

  it('should handle time range changes', async () => {
    render(<PerformanceMonitoringDashboard />);

    await waitFor(() => {
      expect(screen.getByDisplayValue('Last 24 Hours')).toBeInTheDocument();
    });

    const timeRangeSelect = screen.getByDisplayValue('Last 24 Hours');
    fireEvent.change(timeRangeSelect, { target: { value: '7d' } });

    await waitFor(() => {
      expect(mockPerformanceMonitoringService.getDashboard).toHaveBeenCalledWith('7d');
    });
  });

  it('should handle refresh button click', async () => {
    render(<PerformanceMonitoringDashboard />);

    await waitFor(() => {
      expect(screen.getByText('Refresh')).toBeInTheDocument();
    });

    const refreshButton = screen.getByText('Refresh');
    fireEvent.click(refreshButton);

    await waitFor(() => {
      expect(mockPerformanceMonitoringService.getDashboard).toHaveBeenCalledTimes(2);
    });
  });

  it('should display error state', async () => {
    mockPerformanceMonitoringService.getDashboard.mockRejectedValue(new Error('API Error'));

    render(<PerformanceMonitoringDashboard />);

    await waitFor(() => {
      expect(screen.getByText('Error Loading Dashboard')).toBeInTheDocument();
    });

    expect(screen.getByText('API Error')).toBeInTheDocument();
    expect(screen.getByText('Retry')).toBeInTheDocument();
  });

  it('should handle retry on error', async () => {
    mockPerformanceMonitoringService.getDashboard
      .mockRejectedValueOnce(new Error('API Error'))
      .mockResolvedValueOnce({
        overview: { status: 'healthy', uptime: '1d', lastUpdated: new Date().toISOString() },
        metrics: mockMetrics,
        alerts: [],
        trends: [],
        recommendations: []
      });

    render(<PerformanceMonitoringDashboard />);

    await waitFor(() => {
      expect(screen.getByText('Retry')).toBeInTheDocument();
    });

    const retryButton = screen.getByText('Retry');
    fireEvent.click(retryButton);

    await waitFor(() => {
      expect(mockPerformanceMonitoringService.getDashboard).toHaveBeenCalledTimes(2);
    });
  });

  it('should show no alerts message when no alerts', async () => {
    mockPerformanceMonitoringService.getDashboard.mockResolvedValue({
      overview: { status: 'healthy', uptime: '1d', lastUpdated: new Date().toISOString() },
      metrics: mockMetrics,
      alerts: [],
      trends: mockTrends,
      recommendations: mockRecommendations
    });

    render(<PerformanceMonitoringDashboard />);

    await waitFor(() => {
      expect(screen.getByText('No active alerts')).toBeInTheDocument();
    });
  });

  it('should show no recommendations message when no recommendations', async () => {
    mockPerformanceMonitoringService.getDashboard.mockResolvedValue({
      overview: { status: 'healthy', uptime: '1d', lastUpdated: new Date().toISOString() },
      metrics: mockMetrics,
      alerts: mockAlerts,
      trends: mockTrends,
      recommendations: []
    });

    render(<PerformanceMonitoringDashboard />);

    await waitFor(() => {
      expect(screen.getByText('No pending recommendations')).toBeInTheDocument();
    });
  });

  it('should display toast notifications', async () => {
    render(<PerformanceMonitoringDashboard />);

    await waitFor(() => {
      expect(screen.getByText('Acknowledge')).toBeInTheDocument();
    });

    const acknowledgeButton = screen.getAllByText('Acknowledge')[0];
    fireEvent.click(acknowledgeButton);

    await waitFor(() => {
      expect(screen.getByText('Alert acknowledged successfully')).toBeInTheDocument();
    });
  });

  it('should handle different health score colors', async () => {
    mockPerformanceMonitoringService.getHealthScore.mockResolvedValue(45); // Low health score

    render(<PerformanceMonitoringDashboard />);

    await waitFor(() => {
      expect(screen.getByText('45.0')).toBeInTheDocument();
    });

    // The health score should have a red color class
    const healthScoreElement = screen.getByText('45.0');
    expect(healthScoreElement).toHaveClass('text-red-600');
  });

  it('should handle different metric status colors', async () => {
    const highResponseTimeMetrics = {
      ...mockMetrics,
      responseTime: {
        ...mockMetrics.responseTime,
        current: 600, // Above threshold
        threshold: 500
      }
    };

    mockPerformanceMonitoringService.getDashboard.mockResolvedValue({
      overview: { status: 'healthy', uptime: '1d', lastUpdated: new Date().toISOString() },
      metrics: highResponseTimeMetrics,
      alerts: [],
      trends: [],
      recommendations: []
    });

    render(<PerformanceMonitoringDashboard />);

    await waitFor(() => {
      expect(screen.getByText('600ms')).toBeInTheDocument();
    });

    // The response time should have a red color class
    const responseTimeElement = screen.getByText('600ms');
    expect(responseTimeElement).toHaveClass('text-red-600');
  });
});
