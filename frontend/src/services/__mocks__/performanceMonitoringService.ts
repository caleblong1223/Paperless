export const performanceMonitoringService = {
  getDashboard: async () => ({}),
  getMetrics: async () => ({
    responseTime: { current: 450, average: 480, max: 800, min: 200, threshold: 600 },
    throughput: { current: 120, average: 100, threshold: 150 },
    errorRate: { current: 0.01, average: 0.02, threshold: 0.05 },
    equipmentUtilization: { highPotTester: 0.7, elTestEquipment: 0.8, stickerPrinter: 0.9 }
  }),
  getAlerts: async () => [],
  getRecommendations: async () => [],
  getTrends: async () => [],
  getHealthScore: async () => 75,
  acknowledgeAlert: jest.fn(),
  resolveAlert: jest.fn(),
  updateRecommendation: jest.fn()
};

export default { performanceMonitoringService };

