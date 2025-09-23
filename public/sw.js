/**
 * Service Worker for Solar Panel Production Tracking
 * 
 * Handles background sync, caching, and offline functionality.
 */

const CACHE_NAME = 'solar-panel-tracker-v1';
const SYNC_EVENTS_DB = 'SyncData';
const SYNC_EVENTS_STORE = 'syncEvents';

// Cache strategies
const CACHE_STRATEGIES = {
  'cache-first': 'cache-first',
  'network-first': 'network-first',
  'stale-while-revalidate': 'stale-while-revalidate'
};

// Install event - cache essential resources
self.addEventListener('install', (event) => {
  console.log('Service Worker installing...');
  
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => {
        return cache.addAll([
          '/',
          '/static/js/bundle.js',
          '/static/css/main.css',
          '/manifest.json'
        ]);
      })
      .then(() => {
        console.log('Service Worker installed successfully');
        return self.skipWaiting();
      })
  );
});

// Activate event - clean up old caches
self.addEventListener('activate', (event) => {
  console.log('Service Worker activating...');
  
  event.waitUntil(
    caches.keys()
      .then((cacheNames) => {
        return Promise.all(
          cacheNames.map((cacheName) => {
            if (cacheName !== CACHE_NAME) {
              console.log('Deleting old cache:', cacheName);
              return caches.delete(cacheName);
            }
          })
        );
      })
      .then(() => {
        console.log('Service Worker activated successfully');
        return self.clients.claim();
      })
  );
});

// Fetch event - implement caching strategies
self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // Skip non-GET requests
  if (request.method !== 'GET') {
    return;
  }

  // Skip chrome-extension and other non-http requests
  if (!url.protocol.startsWith('http')) {
    return;
  }

  event.respondWith(handleFetch(request));
});

// Background sync event
self.addEventListener('sync', (event) => {
  console.log('Background sync triggered:', event.tag);
  
  event.waitUntil(handleBackgroundSync(event.tag));
});

// Push notification event
self.addEventListener('push', (event) => {
  console.log('Push notification received');
  
  if (event.data) {
    const data = event.data.json();
    event.waitUntil(handlePushNotification(data));
  }
});

// Message event - communication with main thread
self.addEventListener('message', (event) => {
  const { type, data } = event.data;
  
  switch (type) {
    case 'SKIP_WAITING':
      self.skipWaiting();
      break;
    case 'GET_CACHE_STATUS':
      getCacheStatus().then(status => {
        event.ports[0].postMessage({ type: 'CACHE_STATUS', data: status });
      });
      break;
    case 'CLEAR_CACHE':
      clearCache().then(() => {
        event.ports[0].postMessage({ type: 'CACHE_CLEARED' });
      });
      break;
    default:
      console.log('Unknown message type:', type);
  }
});

/**
 * Handle fetch requests with caching strategy
 */
async function handleFetch(request) {
  const url = new URL(request.url);
  
  // API requests - network first
  if (url.pathname.startsWith('/api/')) {
    return handleApiRequest(request);
  }
  
  // Static assets - cache first
  if (url.pathname.startsWith('/static/')) {
    return handleStaticAssetRequest(request);
  }
  
  // HTML pages - stale while revalidate
  return handlePageRequest(request);
}

/**
 * Handle API requests with network-first strategy
 */
async function handleApiRequest(request) {
  try {
    // Try network first
    const networkResponse = await fetch(request);
    
    if (networkResponse.ok) {
      // Cache successful responses
      const cache = await caches.open(CACHE_NAME);
      cache.put(request, networkResponse.clone());
    }
    
    return networkResponse;
  } catch (error) {
    console.log('Network failed for API request, trying cache:', request.url);
    
    // Fallback to cache
    const cachedResponse = await caches.match(request);
    if (cachedResponse) {
      return cachedResponse;
    }
    
    // Return offline response for API requests
    return new Response(
      JSON.stringify({ 
        error: 'Offline', 
        message: 'Network unavailable. Data will sync when connection is restored.' 
      }),
      { 
        status: 503, 
        headers: { 'Content-Type': 'application/json' } 
      }
    );
  }
}

/**
 * Handle static asset requests with cache-first strategy
 */
async function handleStaticAssetRequest(request) {
  const cachedResponse = await caches.match(request);
  
  if (cachedResponse) {
    return cachedResponse;
  }
  
  try {
    const networkResponse = await fetch(request);
    
    if (networkResponse.ok) {
      const cache = await caches.open(CACHE_NAME);
      cache.put(request, networkResponse.clone());
    }
    
    return networkResponse;
  } catch (error) {
    console.error('Failed to fetch static asset:', request.url);
    throw error;
  }
}

/**
 * Handle page requests with stale-while-revalidate strategy
 */
async function handlePageRequest(request) {
  const cache = await caches.open(CACHE_NAME);
  const cachedResponse = await cache.match(request);
  
  // Fetch from network in background
  const networkPromise = fetch(request).then(response => {
    if (response.ok) {
      cache.put(request, response.clone());
    }
    return response;
  }).catch(() => null);
  
  // Return cached version immediately if available
  if (cachedResponse) {
    return cachedResponse;
  }
  
  // Otherwise wait for network
  return networkPromise || new Response('Offline', { status: 503 });
}

/**
 * Handle background sync events
 */
async function handleBackgroundSync(tag) {
  console.log('Processing background sync:', tag);
  
  try {
    switch (tag) {
      case 'inspection-sync':
        await syncInspectionData();
        break;
      case 'conflict-resolution':
        await resolveConflicts();
        break;
      case 'data-cleanup':
        await cleanupData();
        break;
      default:
        console.log('Unknown sync tag:', tag);
    }
    
    // Notify main thread of successful sync
    notifyMainThread('sync-complete', { tag, timestamp: new Date() });
  } catch (error) {
    console.error('Background sync failed:', error);
    
    // Notify main thread of failed sync
    notifyMainThread('sync-failed', { tag, error: error.message });
    
    // Retry logic could be implemented here
    throw error;
  }
}

/**
 * Sync inspection data with server
 */
async function syncInspectionData() {
  console.log('Syncing inspection data...');
  
  // This would integrate with the offline database
  // For now, we'll simulate the sync process
  const syncData = await getSyncData('inspection-sync');
  
  if (syncData && syncData.length > 0) {
    // Simulate API calls to sync data
    for (const data of syncData) {
      try {
        await syncInspectionRecord(data);
      } catch (error) {
        console.error('Failed to sync inspection record:', error);
        // Could implement retry logic here
      }
    }
  }
}

/**
 * Sync a single inspection record
 */
async function syncInspectionRecord(data) {
  // This would make actual API calls
  console.log('Syncing inspection record:', data.id);
  
  // Simulate network delay
  await new Promise(resolve => setTimeout(resolve, 100));
  
  // Simulate success/failure
  if (Math.random() > 0.1) { // 90% success rate
    console.log('Inspection record synced successfully');
  } else {
    throw new Error('Sync failed');
  }
}

/**
 * Resolve data conflicts
 */
async function resolveConflicts() {
  console.log('Resolving conflicts...');
  
  // This would implement conflict resolution logic
  // For now, we'll simulate the process
  await new Promise(resolve => setTimeout(resolve, 200));
  console.log('Conflicts resolved');
}

/**
 * Clean up old data
 */
async function cleanupData() {
  console.log('Cleaning up old data...');
  
  // This would implement data cleanup logic
  // For now, we'll simulate the process
  await new Promise(resolve => setTimeout(resolve, 150));
  console.log('Data cleanup completed');
}

/**
 * Get sync data from IndexedDB
 */
async function getSyncData(tag) {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(SYNC_EVENTS_DB, 1);
    
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      const transaction = db.transaction([SYNC_EVENTS_STORE], 'readonly');
      const store = transaction.objectStore(SYNC_EVENTS_STORE);
      const getRequest = store.get(tag);
      
      getRequest.onsuccess = () => {
        resolve(getRequest.result ? [getRequest.result] : []);
      };
      getRequest.onerror = () => reject(getRequest.error);
    };
  });
}

/**
 * Handle push notifications
 */
async function handlePushNotification(data) {
  const options = {
    body: data.body || 'New update available',
    icon: '/icon-192x192.png',
    badge: '/badge-72x72.png',
    tag: 'solar-panel-tracker',
    data: data.data || {}
  };
  
  await self.registration.showNotification(data.title || 'Solar Panel Tracker', options);
}

/**
 * Notify main thread
 */
function notifyMainThread(type, data) {
  self.clients.matchAll().then(clients => {
    clients.forEach(client => {
      client.postMessage({ type, data });
    });
  });
}

/**
 * Get cache status
 */
async function getCacheStatus() {
  const cache = await caches.open(CACHE_NAME);
  const keys = await cache.keys();
  
  return {
    cacheName: CACHE_NAME,
    keyCount: keys.length,
    keys: keys.map(request => request.url)
  };
}

/**
 * Clear cache
 */
async function clearCache() {
  const cacheNames = await caches.keys();
  await Promise.all(
    cacheNames.map(cacheName => caches.delete(cacheName))
  );
}
