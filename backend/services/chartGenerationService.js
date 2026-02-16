/**
 * Chart Generation Service
 * Generates chart images for PDF exports using Chart.js
 * Task 18.4 - PDF Charts & Testing
 */

import { ChartJSNodeCanvas } from 'chartjs-node-canvas';
import { manufacturingLogger } from '../middleware/logger.js';

class ChartGenerationService {
  constructor() {
    this.logger = manufacturingLogger;
    this.defaultWidth = 800;
    this.defaultHeight = 400;
  }

  /**
   * Create Chart.js renderer
   */
  createRenderer(width = this.defaultWidth, height = this.defaultHeight) {
    return new ChartJSNodeCanvas({
      width,
      height,
      backgroundColour: 'white',
      chartCallback: (ChartJS) => {
        ChartJS.defaults.responsive = false;
        ChartJS.defaults.maintainAspectRatio = false;
      }
    });
  }

  /**
   * Generate production trend chart
   * @param {Object} metrics - Production metrics data
   * @param {Object} options - Chart options
   * @returns {Promise<Buffer>} Chart image buffer
   */
  async generateProductionTrendChart(metrics, options = {}) {
    try {
      const {
        width = this.defaultWidth,
        height = this.defaultHeight,
        includeFailures = true
      } = options;

      // Prepare data
      const dates = metrics.dailyProduction.map(d => d.date);
      const completed = metrics.dailyProduction.map(d => d.completed);
      const failed = includeFailures ? metrics.dailyProduction.map(d => d.failed) : [];

      const datasets = [
        {
          label: 'Completed Panels',
          data: completed,
          borderColor: 'rgb(75, 192, 192)',
          backgroundColor: 'rgba(75, 192, 192, 0.2)',
          tension: 0.1,
          fill: true
        }
      ];

      if (includeFailures) {
        datasets.push({
          label: 'Failed Panels',
          data: failed,
          borderColor: 'rgb(255, 99, 132)',
          backgroundColor: 'rgba(255, 99, 132, 0.2)',
          tension: 0.1,
          fill: true
        });
      }

      const configuration = {
        type: 'line',
        data: {
          labels: dates,
          datasets
        },
        options: {
          responsive: false,
          plugins: {
            title: {
              display: true,
              text: 'Daily Production Trend',
              font: { size: 16 }
            },
            legend: {
              position: 'bottom'
            }
          },
          scales: {
            y: {
              beginAtZero: true,
              title: {
                display: true,
                text: 'Panel Count'
              }
            },
            x: {
              title: {
                display: true,
                text: 'Date'
              }
            }
          }
        }
      };

      const chartRenderer = this.createRenderer(width, height);
      const imageBuffer = await chartRenderer.renderToBuffer(configuration);

      this.logger.info('Production trend chart generated');
      return imageBuffer;

    } catch (error) {
      this.logger.error('Failed to generate production trend chart', { error: error.message });
      throw error;
    }
  }

  /**
   * Generate station performance bar chart
   * @param {Object} stationData - Station performance data
   * @param {Object} options - Chart options
   * @returns {Promise<Buffer>} Chart image buffer
   */
  async generateStationPerformanceChart(stationData, options = {}) {
    try {
      const {
        width = this.defaultWidth,
        height = this.defaultHeight,
        metric = 'efficiency'
      } = options;

      const labels = stationData.map(s => s.name);
      const values = stationData.map(s => s[metric]);

      const configuration = {
        type: 'bar',
        data: {
          labels,
          datasets: [{
            label: metric === 'efficiency' ? 'Efficiency (%)' : 'Failure Rate (%)',
            data: values,
            backgroundColor: metric === 'efficiency'
              ? 'rgba(46, 204, 113, 0.8)'
              : 'rgba(231, 76, 60, 0.8)',
            borderColor: metric === 'efficiency'
              ? 'rgb(46, 204, 113)'
              : 'rgb(231, 76, 60)',
            borderWidth: 1
          }]
        },
        options: {
          responsive: false,
          plugins: {
            title: {
              display: true,
              text: `Station Performance - ${metric === 'efficiency' ? 'Efficiency' : 'Failure Rate'}`,
              font: { size: 16 }
            },
            legend: {
              display: false
            }
          },
          scales: {
            y: {
              beginAtZero: true,
              max: 100,
              title: {
                display: true,
                text: 'Percentage (%)'
              }
            }
          }
        }
      };

      const chartRenderer = this.createRenderer(width, height);
      const imageBuffer = await chartRenderer.renderToBuffer(configuration);

      this.logger.info('Station performance chart generated', { metric });
      return imageBuffer;

    } catch (error) {
      this.logger.error('Failed to generate station performance chart', { error: error.message });
      throw error;
    }
  }

  /**
   * Generate failure rate pie chart
   * @param {Object} failureData - Failure breakdown data
   * @param {Object} options - Chart options
   * @returns {Promise<Buffer>} Chart image buffer
   */
  async generateFailureRatePieChart(failureData, options = {}) {
    try {
      const {
        width = 600,
        height = 600
      } = options;

      const labels = Object.keys(failureData);
      const data = Object.values(failureData);

      const backgroundColors = [
        'rgba(255, 99, 132, 0.8)',
        'rgba(54, 162, 235, 0.8)',
        'rgba(255, 206, 86, 0.8)',
        'rgba(75, 192, 192, 0.8)',
        'rgba(153, 102, 255, 0.8)',
        'rgba(255, 159, 64, 0.8)',
        'rgba(199, 199, 199, 0.8)'
      ];

      const configuration = {
        type: 'pie',
        data: {
          labels,
          datasets: [{
            data,
            backgroundColor: backgroundColors.slice(0, labels.length),
            borderColor: 'white',
            borderWidth: 2
          }]
        },
        options: {
          responsive: false,
          plugins: {
            title: {
              display: true,
              text: 'Failure Breakdown',
              font: { size: 16 }
            },
            legend: {
              position: 'bottom'
            }
          }
        }
      };

      const chartRenderer = this.createRenderer(width, height);
      const imageBuffer = await chartRenderer.renderToBuffer(configuration);

      this.logger.info('Failure rate pie chart generated');
      return imageBuffer;

    } catch (error) {
      this.logger.error('Failed to generate failure rate pie chart', { error: error.message });
      throw error;
    }
  }

  /**
   * Generate quality metrics radar chart
   * @param {Object} qualityMetrics - Quality metrics data
   * @param {Object} options - Chart options
   * @returns {Promise<Buffer>} Chart image buffer
   */
  async generateQualityRadarChart(qualityMetrics, options = {}) {
    try {
      const {
        width = 600,
        height = 600
      } = options;

      const labels = [
        'Pass Rate',
        'First Pass Yield',
        'OEE',
        'Rework Rate (Inv)',
        'Failure Rate (Inv)'
      ];

      // Invert rework and failure rates for radar (higher is better)
      const data = [
        qualityMetrics.passRate || 0,
        qualityMetrics.firstPassYield || 0,
        qualityMetrics.oee || 0,
        100 - (qualityMetrics.reworkRate || 0),
        100 - (qualityMetrics.failureRate || 0)
      ];

      const configuration = {
        type: 'radar',
        data: {
          labels,
          datasets: [{
            label: 'Quality Metrics (%)',
            data,
            backgroundColor: 'rgba(54, 162, 235, 0.2)',
            borderColor: 'rgb(54, 162, 235)',
            pointBackgroundColor: 'rgb(54, 162, 235)',
            pointBorderColor: '#fff',
            pointHoverBackgroundColor: '#fff',
            pointHoverBorderColor: 'rgb(54, 162, 235)'
          }]
        },
        options: {
          responsive: false,
          plugins: {
            title: {
              display: true,
              text: 'Quality Metrics Overview',
              font: { size: 16 }
            }
          },
          scales: {
            r: {
              angleLines: {
                display: true
              },
              suggestedMin: 0,
              suggestedMax: 100
            }
          }
        }
      };

      const chartRenderer = this.createRenderer(width, height);
      const imageBuffer = await chartRenderer.renderToBuffer(configuration);

      this.logger.info('Quality radar chart generated');
      return imageBuffer;

    } catch (error) {
      this.logger.error('Failed to generate quality radar chart', { error: error.message });
      throw error;
    }
  }

  /**
   * Generate panel type distribution chart
   * @param {Object} panelTypeData - Panel type counts
   * @param {Object} options - Chart options
   * @returns {Promise<Buffer>} Chart image buffer
   */
  async generatePanelTypeDistributionChart(panelTypeData, options = {}) {
    try {
      const {
        width = this.defaultWidth,
        height = this.defaultHeight
      } = options;

      const labels = Object.keys(panelTypeData);
      const data = Object.values(panelTypeData);

      const configuration = {
        type: 'doughnut',
        data: {
          labels,
          datasets: [{
            data,
            backgroundColor: [
              'rgba(255, 99, 132, 0.8)',
              'rgba(54, 162, 235, 0.8)',
              'rgba(255, 206, 86, 0.8)',
              'rgba(75, 192, 192, 0.8)',
              'rgba(153, 102, 255, 0.8)'
            ],
            borderColor: 'white',
            borderWidth: 2
          }]
        },
        options: {
          responsive: false,
          plugins: {
            title: {
              display: true,
              text: 'Panel Type Distribution',
              font: { size: 16 }
            },
            legend: {
              position: 'bottom'
            }
          }
        }
      };

      const chartRenderer = this.createRenderer(width, height);
      const imageBuffer = await chartRenderer.renderToBuffer(configuration);

      this.logger.info('Panel type distribution chart generated');
      return imageBuffer;

    } catch (error) {
      this.logger.error('Failed to generate panel type distribution chart', { error: error.message });
      throw error;
    }
  }

  /**
   * Generate hourly production chart
   * @param {Array} hourlyData - Hourly production data
   * @param {Object} options - Chart options
   * @returns {Promise<Buffer>} Chart image buffer
   */
  async generateHourlyProductionChart(hourlyData, options = {}) {
    try {
      const {
        width = this.defaultWidth,
        height = this.defaultHeight
      } = options;

      const labels = hourlyData.map(h => `${h.hour}:00`);
      const data = hourlyData.map(h => h.panels);

      const configuration = {
        type: 'bar',
        data: {
          labels,
          datasets: [{
            label: 'Panels Produced',
            data,
            backgroundColor: 'rgba(52, 152, 219, 0.8)',
            borderColor: 'rgb(52, 152, 219)',
            borderWidth: 1
          }]
        },
        options: {
          responsive: false,
          plugins: {
            title: {
              display: true,
              text: 'Hourly Production Rate',
              font: { size: 16 }
            },
            legend: {
              display: false
            }
          },
          scales: {
            y: {
              beginAtZero: true,
              title: {
                display: true,
                text: 'Panel Count'
              }
            },
            x: {
              title: {
                display: true,
                text: 'Hour of Day'
              }
            }
          }
        }
      };

      const chartRenderer = this.createRenderer(width, height);
      const imageBuffer = await chartRenderer.renderToBuffer(configuration);

      this.logger.info('Hourly production chart generated');
      return imageBuffer;

    } catch (error) {
      this.logger.error('Failed to generate hourly production chart', { error: error.message });
      throw error;
    }
  }
}

export default new ChartGenerationService();

