export default {
  projects: [
    {
      displayName: 'backend',
      testEnvironment: 'node',
      testMatch: [
        '<rootDir>/backend/**/__tests__/**/*.test.js',
        '<rootDir>/backend/**/*.(test|spec).js'
      ],
      setupFilesAfterEnv: ['<rootDir>/backend/test/setup.js'],
      moduleNameMapper: {
        '^@/(.*)$': '<rootDir>/backend/$1'
      },
      transform: {
        '^.+\\.js$': 'babel-jest'
      },
      verbose: true,
      clearMocks: true,
      resetModules: true
    },
    {
      displayName: 'frontend',
      testEnvironment: 'jsdom',
      testMatch: [
        '<rootDir>/frontend/src/**/__tests__/**/*.(test|spec).{ts,tsx,js,jsx}',
        '<rootDir>/frontend/src/**/*.(test|spec).{ts,tsx,js,jsx}'
      ],
      moduleFileExtensions: ['ts', 'tsx', 'js', 'jsx', 'json', 'node'],
      moduleNameMapper: {
        '^.+/services/performanceMonitoringService$': '<rootDir>/frontend/test/mocks/performanceMonitoringService.ts'
      },
      setupFilesAfterEnv: ['<rootDir>/frontend/test/setupTests.ts'],
      transform: {
        '^.+\\.(t|j)sx?$': ['babel-jest', { presets: ['@babel/preset-env', '@babel/preset-typescript', '@babel/preset-react'] }]
      },
      transformIgnorePatterns: [
        'node_modules/(?!(react-router|react-router-dom)/)'
      ],
      verbose: true,
      clearMocks: true,
      resetModules: true
    }
  ]
};
