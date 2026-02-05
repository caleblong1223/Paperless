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
        '^.+\\.m?js$': ['babel-jest', {
          presets: [
            ['@babel/preset-env', {
              targets: { node: 'current' },
              modules: 'commonjs'
            }]
          ],
          plugins: [
            '@babel/plugin-syntax-import-meta'
          ]
        }]
      },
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
        '^lib/(.*)$': '<rootDir>/frontend/src/lib/$1',
        '^@/(.*)$': '<rootDir>/frontend/src/$1',
        '^.+/services/performanceMonitoringService$': '<rootDir>/frontend/test/mocks/performanceMonitoringService.ts',
        '^.+/services/encryptionService$': '<rootDir>/frontend/test/mocks/encryptionService.ts'
      },
      setupFiles: ['<rootDir>/frontend/test/importMetaMock.js', '<rootDir>/frontend/test/encryptionServiceMock.js'],
      setupFilesAfterEnv: ['<rootDir>/frontend/test/setupTests.ts'],
      transform: {
        '^.+\\.(ts|tsx)$': ['babel-jest', {
          presets: [
            ['@babel/preset-env', {
              targets: { node: 'current' },
              modules: false
            }],
            '@babel/preset-typescript',
            ['@babel/preset-react', { runtime: 'automatic' }]
          ]
        }]
      },
      transformIgnorePatterns: [
        'node_modules/(?!(react-router|react-router-dom|@testing-library|dexie)/)'
      ],
      extensionsToTreatAsEsm: ['.ts'],
      clearMocks: true,
      resetModules: true
    }
  ]
};
