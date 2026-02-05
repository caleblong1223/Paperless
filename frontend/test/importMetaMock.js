// This file runs before any modules are loaded in Jest
// It mocks import.meta which is used by Vite but not understood by Jest

Object.defineProperty(global, 'import', {
  value: {
    meta: {
      env: {
        MODE: 'test',
        VITE_API_URL: 'http://localhost:3000',
        VITE_APP_TITLE: 'Solar Panel Production Tracking'
      }
    }
  },
  writable: false,
  configurable: false
});