export default {
  testEnvironment: 'node',
  testMatch: [
    '**/__tests__/**/*.test.js',
    '**/*.test.js'
  ],
  collectCoverage: false,
  testTimeout: 10000,
  verbose: true,
  forceExit: true,
  clearMocks: true,
  resetModules: true,
  transform: {}
};
