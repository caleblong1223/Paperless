import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import fs from 'fs'

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const proxyTarget = env.VITE_PROXY_TARGET || env.VITE_API_URL || 'http://localhost:3000'

  return {
  define: {
    global: 'globalThis',
    'process.env': 'import.meta.env'
  },
  // Use Vite defaults for TS/JS loaders to avoid TS generic parsing as JSX
  resolve: {
    alias: {
      '@': '/src',
      'lib': '/src/lib'
    }
  },
  plugins: [
    react(),
    // PWA is enabled for production builds (dev SW stays disabled to avoid cache confusion).
    VitePWA({
      // We register manually in `src/main.tsx` via `virtual:pwa-register`.
      injectRegister: null,
      registerType: 'autoUpdate',
      includeAssets: [
        'crossroads-solar-logo.svg',
        'pwa-32x32.png',
        'pwa-64x64.png',
        'pwa-192x192.png',
        'pwa-512x512.png',
        'maskable-icon-512x512.png',
        'apple-touch-icon-180x180.png',
        'offline.html',
      ],
      manifest: {
        name: 'Crossroads Solar Panel Production Tracker',
        short_name: 'Production Tracker',
        description: 'Industrial solar panel production tracking system with offline capabilities',
        theme_color: '#10B981',
        background_color: '#FFFFFF',
        display: 'standalone',
        orientation: 'portrait',
        scope: '/',
        start_url: '/?utm_source=pwa',
        categories: ['productivity', 'business', 'utilities'],
        lang: 'en-US',
        icons: [
          {
            src: '/pwa-192x192.png',
            sizes: '192x192',
            type: 'image/png',
          },
          {
            src: '/pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png',
          },
          {
            src: '/maskable-icon-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
        shortcuts: [
          {
            name: 'Scan Panel',
            short_name: 'Scan',
            description: 'Quick barcode scan entry',
            url: '/scan?utm_source=pwa_shortcut',
            icons: [{ src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' }],
          },
          {
            name: 'Dashboard',
            short_name: 'Dashboard',
            description: 'View production dashboard',
            url: '/dashboard?utm_source=pwa_shortcut',
            icons: [{ src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' }],
          },
        ],
      },
      workbox: {
        // Versioned cache for stable, predictable caching
        cacheId: 'solar-panel-tracker-v1.0.0',
        // App-shell fallback for routes when offline.
        navigateFallback: '/index.html',
        navigateFallbackAllowlist: [
          /^\/$/,
          /^\/dashboard/,
          /^\/pallet-management/,
          /^\/station(\-|\/)/,
          /^\/scan/,
          /^\/inspections/,
          /^\/settings/,
          /^\/auth-status/,
          /^\/performance/,
          /^\/manual-sync/,
          /^\/auth-demo/,
          /^\/login/,
          /^\/unauthorized/,
        ],
        cleanupOutdatedCaches: true,
        skipWaiting: true,
        clientsClaim: true,
        // Stable cache keys prevent cache busting on every deployment
        // Use content-based hashing for predictable cache invalidation
        cacheKeyWillBeUsed: async ({ request, mode }) => {
          // For navigation requests, use stable cache key
          if (mode === 'navigate') {
            return `${request.url}-nav-v1.0.0`;
          }
          // For other requests, use content-based cache key when possible
          return request;
        },
        // Keep runtime caching conservative to avoid stale API data issues.
        runtimeCaching: [
          {
            // App icons / logo: refresh quickly so stations don't get stuck
            // on an old icon for weeks due to CacheFirst.
            urlPattern: ({ url, request }) => {
              if (request.destination !== 'image') return false
              return (
                url.pathname === '/icon-source.png' ||
                url.pathname === '/pwa-32x32.png' ||
                url.pathname === '/pwa-64x64.png' ||
                url.pathname === '/pwa-192x192.png' ||
                url.pathname === '/pwa-512x512.png' ||
                url.pathname === '/maskable-icon-512x512.png' ||
                url.pathname === '/apple-touch-icon-180x180.png'
              )
            },
            handler: 'StaleWhileRevalidate',
            options: {
              cacheName: 'app-icons-v1.0.0',
              expiration: { maxEntries: 50, maxAgeSeconds: 60 * 60 * 24 }, // 1 day
            },
          },
          {
            urlPattern: ({ request }) => request.destination === 'image',
            handler: 'CacheFirst',
            options: {
              cacheName: 'images-v1.0.0',
              expiration: { maxEntries: 200, maxAgeSeconds: 60 * 60 * 24 * 30 },
            },
          },
        ],
        additionalManifestEntries: [{ url: '/offline.html', revision: 'v1.0.0' }],
      },
      devOptions: {
        enabled: false,
      },
    }),
  ],
  server: {
    port: 5173,
    host: true,
    // HTTPS disabled for development - certificates not available
    // https: {
    //   key: fs.readFileSync('./.cert/key.pem'),
    //   cert: fs.readFileSync('./.cert/cert.pem'),
    // },
    headers: {
      'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
      'Pragma': 'no-cache',
      'Expires': '0'
    },
    proxy: {
      '/api': {
        target: proxyTarget,
        changeOrigin: true,
        secure: false,
        timeout: 120000, // 2 minutes timeout for slow networks
        proxyTimeout: 120000
      }
    }
  },
  build: {
    // Use stable hashed filenames (better long-term caching + smoother reloads)
  }
  }
})