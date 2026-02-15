// API client for manufacturing system
// Handles HTTP requests with authentication and error handling

import { getApiBaseUrl } from '../utils/getApiBaseUrl';

interface RequestOptions extends RequestInit {
  headers?: Record<string, string>;
}

interface ApiError {
  status: number;
  statusText: string;
  data: any;
  response: Response;
}

interface AuthCredentials {
  username: string;
  password: string;
  stationId?: string;
}

interface TokenData {
  refreshToken: string;
}

interface SessionData {
  sessionId: string;
}

interface UserFilters {
  [key: string]: string;
}

interface UserData {
  [key: string]: any;
}

interface DeleteUserData {
  hardDelete: boolean;
}

interface SessionInvalidateData {
  reason: string;
}

interface TokenCheckData {
  token: string;
}

const API_DEBUG =
  import.meta.env.DEV || String(import.meta.env.VITE_ENABLE_API_DEBUG).toLowerCase() === 'true';

class ApiClient {
  private baseURL: string;
  private authToken: string | null;
  private defaultHeaders: Record<string, string>;
  private isRedirecting: boolean = false; // Prevent multiple redirects

  constructor() {
    // Use a "safe" base URL. If the app is served over HTTPS and VITE_API_URL is HTTP,
    // browsers will block requests. In that case we fall back to same-origin.
    this.baseURL = getApiBaseUrl();
    this.authToken = null;
    this.defaultHeaders = {
      'Content-Type': 'application/json',
    };
  }

  setAuthToken(token: string): void {
    this.authToken = token;
    if (token) {
      this.defaultHeaders['Authorization'] = `Bearer ${token}`;
      if (API_DEBUG) {
        console.log('[ApiClient] Set auth token:', token.substring(0, 20) + '...');
      }
    } else {
      delete this.defaultHeaders['Authorization'];
      if (API_DEBUG) {
        console.log('[ApiClient] Cleared auth token');
      }
    }
  }

  clearAuthToken(): void {
    this.authToken = null;
    delete this.defaultHeaders['Authorization'];
  }

  async request(endpoint: string, options: RequestOptions = {}): Promise<any> {
    const url = `${this.baseURL}${endpoint}`;
    // Merge headers: start with defaultHeaders (includes Authorization), then merge options.headers
    // CRITICAL: Preserve Authorization header from defaultHeaders if token is set
    const mergedHeaders = { ...this.defaultHeaders, ...(options.headers || {}) };
    // Ensure Authorization header is preserved if we have a token
    if (this.authToken && !mergedHeaders['Authorization']) {
      mergedHeaders['Authorization'] = `Bearer ${this.authToken}`;
    }
    const config: RequestOptions = {
      ...options,
      headers: mergedHeaders,
    };

    // Add session ID to headers if available
    const sessionData = localStorage.getItem('auth_session');
    if (sessionData) {
      try {
        const session: SessionData = JSON.parse(sessionData);
        if (session.sessionId) {
          config.headers = config.headers || {};
          config.headers['X-Session-ID'] = session.sessionId;
        }
      } catch (error) {
        console.error('Error parsing session data:', error);
      }
    }

    // Debug logging (guarded in production to avoid console spam)
    if (API_DEBUG) {
      console.log('[ApiClient] Making request to:', endpoint);
      console.log('[ApiClient] Auth token present:', !!this.authToken);
      console.log('[ApiClient] Authorization header present:', !!config.headers?.['Authorization']);
      if (config.headers?.['Authorization']) {
        console.log(
          '[ApiClient] Authorization header starts with:',
          config.headers['Authorization'].substring(0, 20) + '...'
        );
      }
    }

    try {
      // Update last activity timestamp on any API request
      const now = new Date();
      try {
        localStorage.setItem('auth_last_activity', now.toISOString());
      } catch (e) {
        // Ignore localStorage errors
      }
      
      const response = await fetch(url, config);
      
      let data: any = null;
      let rawText: string | null = null;
      
      // Handle empty responses gracefully (204 No Content, 304 Not Modified, etc.)
      if (response.status === 204 || response.status === 304) {
        // No Content or Not Modified - empty response is expected
        data = null;
      } else {
        // Try to parse JSON response
        try {
          rawText = await response.text();
          // Only parse if we have content
          if (rawText.trim().length > 0) {
            data = JSON.parse(rawText);
          }
        } catch (jsonError) {
          // If JSON parsing fails, preserve the raw body for debugging (especially on 4xx/5xx)
          if (rawText && rawText.trim().length > 0) {
            data = rawText;
          }

          // If JSON parsing fails, check if it's an expected empty response
          const contentType = response.headers.get('content-type');
          const isJsonExpected = contentType && contentType.includes('application/json');
          
          // For JSON content type that fails to parse, this is an error
          // For non-JSON or empty responses, null data is acceptable
          if (isJsonExpected && response.ok) {
            console.warn('[ApiClient] Failed to parse JSON response:', {
              endpoint,
              error: jsonError instanceof Error ? jsonError.message : 'Unknown error',
              contentType,
              status: response.status
            });
            // Re-throw only if we expected JSON and got an error
            throw jsonError;
          }
          // For non-JSON responses or expected empty responses, data remains null
        }
      }

      if (!response.ok) {
        const apiError = {
          status: response.status,
          statusText: response.statusText,
          data: data,
          response: response
        } as ApiError;
        
        // For 429 errors, use warn instead of error to reduce noise
        // The calling code will handle the rate limiting message
        if (apiError.status === 429) {
          // Only log 429 errors at debug level to reduce console noise
          // The actual rate limiting message is handled by the calling code
          console.debug('[ApiClient] Rate limited', {
            endpoint,
            retryAfter: response.headers.get('Retry-After')
          });
        } else {
          console.error('[ApiClient] Request failed', {
            endpoint,
            status: apiError.status,
            statusText: apiError.statusText,
            errorData: data,
            pathname: window.location.pathname,
            hadToken: !!this.authToken,
            hadAuthHeader: !!config.headers?.['Authorization']
          });
        }
        
        // Only handle 401 if we're not already on a login page
        // Check for valid 12-hour local auth cache ONLY when OFFLINE
        if (apiError.status === 401 && !window.location.pathname.includes('/login')) {
          const isOffline = typeof navigator !== 'undefined' && !navigator.onLine;
          
          // Only check 12-hour cache if OFFLINE (cache only works when system is down)
          if (isOffline) {
            const localExpiry = localStorage.getItem('auth_local_expiry');
            
            if (localExpiry) {
              const expiryDate = new Date(localExpiry);
              const now = new Date();
              
              if (expiryDate > now) {
                // OFFLINE with valid 12-hour cache - allow operation to continue/queue
                console.warn('[ApiClient] ⚠️ Token expired but OFFLINE with valid 12-hour cache', {
                  endpoint,
                  localExpiry: expiryDate.toISOString(),
                  remainingHours: ((expiryDate.getTime() - now.getTime()) / (1000 * 60 * 60)).toFixed(2),
                  isOffline: true,
                  message: 'Operation will queue offline - 12-hour cache allows continued work'
                });
                // Don't force logout - allow operation to queue offline
                throw apiError; // Throw error but don't logout (caller can handle)
              }
            }
          }
          
          // ONLINE with expired token OR OFFLINE with expired cache - normal 401 handling (logout)
          console.error('[ApiClient] ============================================');
          console.error('[ApiClient] 401 UNAUTHORIZED - Request Details:');
          console.error('[ApiClient] Endpoint:', endpoint);
          console.error('[ApiClient] Status:', isOffline ? 'OFFLINE (no valid cache)' : 'ONLINE (token expired)');
          console.error('[ApiClient] Full URL:', url);
          console.error('[ApiClient] Token was present:', !!this.authToken);
          console.error('[ApiClient] Auth header was sent:', !!config.headers?.['Authorization']);
          console.error('[ApiClient] Error response:', data);
          console.error('[ApiClient] This will trigger logout and redirect in 2 seconds...');
          console.error('[ApiClient] ============================================');
          // Use setTimeout to allow console logs to be visible and prevent immediate redirect
          setTimeout(() => {
            this.handleUnauthorized();
          }, 2000);
        }
        
        throw apiError;
      }

      return data;
    } catch (error) {
      const apiError = error as ApiError;
      // Only handle 401 if error has status and we're not on login page
      if (apiError.status === 401 && !window.location.pathname.includes('/login')) {
        console.error('[ApiClient] 401 error in catch block', {
          endpoint,
          pathname: window.location.pathname,
          error: apiError
        });
        console.error('[ApiClient] This will trigger logout and redirect in 2 seconds...');
        // Use setTimeout to allow console logs to be visible
        setTimeout(() => {
          this.handleUnauthorized();
        }, 2000);
      }
      throw error;
    }
  }

  async get(endpoint: string, options: RequestOptions = {}): Promise<any> {
    return this.request(endpoint, {
      method: 'GET',
      ...options,
    });
  }

  async post(endpoint: string, data?: any, options: RequestOptions = {}): Promise<any> {
    return this.request(endpoint, {
      method: 'POST',
      body: JSON.stringify(data),
      ...options,
    });
  }

  async put(endpoint: string, data: any, options: RequestOptions = {}): Promise<any> {
    return this.request(endpoint, {
      method: 'PUT',
      body: JSON.stringify(data),
      ...options,
    });
  }

  async patch(endpoint: string, data: any, options: RequestOptions = {}): Promise<any> {
    return this.request(endpoint, {
      method: 'PATCH',
      body: JSON.stringify(data),
      ...options,
    });
  }

  async delete(endpoint: string, data?: any, options: RequestOptions = {}): Promise<any> {
    return this.request(endpoint, {
      method: 'DELETE',
      body: data ? JSON.stringify(data) : undefined,
      ...options,
    });
  }

  handleUnauthorized(): void {
    // Prevent multiple redirects in quick succession
    if (this.isRedirecting) {
      console.warn('[ApiClient] Already redirecting, skipping handleUnauthorized');
      return;
    }

    const currentPath = window.location.pathname;
    
    // Don't redirect if already on a login page
    if (currentPath.includes('/login')) {
      console.log('[ApiClient] Already on login page, skipping redirect');
      return;
    }
    
    // Clear 12-hour local auth cache when unauthorized
    localStorage.removeItem('auth_local_expiry');

    this.isRedirecting = true;
    
    console.error('[ApiClient] ============================================');
    console.error('[ApiClient] UNAUTHORIZED ACCESS - Clearing auth and redirecting');
    console.error('[ApiClient] Current path:', currentPath);
    console.error('[ApiClient] ============================================');
    
    // Clear authentication data
    localStorage.removeItem('auth_tokens');
    localStorage.removeItem('auth_user');
    localStorage.removeItem('auth_session');
    localStorage.removeItem('auth_local_expiry'); // Clear 12-hour local auth cache
    this.clearAuthToken();

    // Redirect to appropriate login page based on current route
    const isAdminRoute = currentPath.startsWith('/admin');
    const loginPath = isAdminRoute ? '/admin/login' : '/login';
    
    console.error('[ApiClient] Redirecting to:', loginPath);
    console.error('[ApiClient] If you see this, your authentication token may have expired');
    console.error('[ApiClient] Please log in again');
    
    // Use setTimeout to allow console logs to be visible
    setTimeout(() => {
      window.location.href = loginPath;
    }, 2000); // Increased delay to see logs
  }

  // Authentication endpoints
  async login(credentials: AuthCredentials): Promise<any> {
    return this.post('/api/v1/auth/login', credentials);
  }

  async logout(sessionId: string): Promise<any> {
    return this.post('/api/v1/auth/logout', { sessionId });
  }

  async refreshToken(refreshToken: string): Promise<any> {
    return this.post('/api/v1/auth/refresh', { refreshToken });
  }

  // Password reset endpoints
  async forgotPassword(email: string): Promise<any> {
    return this.post('/api/v1/auth/forgot-password', { email });
  }

  async resetPassword(token: string, newPassword: string): Promise<any> {
    return this.post('/api/v1/auth/reset-password', { token, newPassword });
  }

  async validateResetToken(token: string): Promise<any> {
    return this.get(`/api/v1/auth/validate-reset-token/${token}`);
  }

  // User management endpoints
  async getUsers(filters: UserFilters = {}): Promise<any> {
    const params = new URLSearchParams(filters);
    return this.get(`/api/v1/auth/users?${params}`);
  }

  async getUser(userId: string): Promise<any> {
    return this.get(`/api/v1/auth/users/${userId}`);
  }

  async createUser(userData: UserData): Promise<any> {
    return this.post('/api/v1/auth/users', userData);
  }

  async updateUser(userId: string, userData: UserData): Promise<any> {
    return this.put(`/api/v1/auth/users/${userId}`, userData);
  }

  async deleteUser(userId: string, hardDelete: boolean = false): Promise<any> {
    return this.delete(`/api/v1/auth/users/${userId}`, { hardDelete });
  }

  async getUserStatistics(): Promise<any> {
    return this.get('/api/v1/auth/users/statistics');
  }

  // Session management endpoints
  async getSessionInfo(sessionId: string): Promise<any> {
    return this.get(`/api/v1/auth/sessions/${sessionId}`);
  }

  async getUserSessions(userId: string): Promise<any> {
    return this.get(`/api/v1/auth/sessions/user/${userId}`);
  }

  async invalidateSession(sessionId: string, reason: string): Promise<any> {
    return this.delete(`/api/v1/auth/sessions/${sessionId}`, { reason });
  }

  async invalidateAllUserSessions(userId: string, reason: string): Promise<any> {
    return this.delete(`/api/v1/auth/sessions/user/${userId}/all`, { reason });
  }

  async getSessionStatistics(): Promise<any> {
    return this.get('/api/v1/auth/sessions/statistics');
  }

  async checkTokenBlacklist(token: string): Promise<any> {
    return this.post('/api/v1/auth/sessions/check-token', { token });
  }

  async forceSessionCleanup(): Promise<any> {
    return this.post('/api/v1/auth/sessions/cleanup');
  }

  async getSessionConfig(): Promise<any> {
    return this.get('/api/v1/auth/sessions/config');
  }

  // Account lockout endpoints
  async getAccountLockoutStatus(userId: string): Promise<any> {
    return this.get(`/api/v1/auth/account-lockout/status/${userId}`);
  }

  async unlockAccount(userId: string, reason: string): Promise<any> {
    return this.post(`/api/v1/auth/account-lockout/unlock/${userId}`, { reason });
  }

  async getLockoutStatistics(): Promise<any> {
    return this.get('/api/v1/auth/account-lockout/statistics');
  }

  async getUserLockoutHistory(userId: string): Promise<any> {
    return this.get(`/api/v1/auth/account-lockout/history/${userId}`);
  }

  async getLockoutConfig(): Promise<any> {
    return this.get('/api/v1/auth/account-lockout/config');
  }

  // Manufacturing endpoints
  async getManufacturingOrders(filters: Record<string, string> = {}, forceRefresh: boolean = false): Promise<any> {
    const params = new URLSearchParams(filters);
    // Add cache-busting timestamp if forceRefresh is true
    if (forceRefresh) {
      params.append('_t', Date.now().toString());
    }
    return this.get(`/api/v1/manufacturing-orders?${params}`, {
      headers: {
        'Cache-Control': 'no-cache, no-store, must-revalidate',
        'Pragma': 'no-cache',
        'Expires': '0'
      }
    });
  }

  async getManufacturingOrder(orderId: string): Promise<any> {
    return this.get(`/api/v1/manufacturing-orders/${orderId}`);
  }

  async createManufacturingOrder(orderData: any): Promise<any> {
    return this.post('/api/v1/manufacturing-orders', orderData);
  }

  async getNextManufacturingOrderNumber(year?: number): Promise<any> {
    const query = year ? `?year=${encodeURIComponent(String(year))}` : '';
    return this.get(`/api/v1/manufacturing-orders/next-order-number${query}`);
  }

  async updateManufacturingOrder(orderId: string, orderData: any): Promise<any> {
    return this.put(`/api/v1/manufacturing-orders/${orderId}`, orderData);
  }

  async deleteManufacturingOrder(orderId: string): Promise<any> {
    return this.delete(`/api/v1/manufacturing-orders/${orderId}`);
  }

  async getPanels(filters: Record<string, string> = {}): Promise<any> {
    const params = new URLSearchParams(filters);
    return this.get(`/api/v1/panels?${params}`);
  }

  async getPanel(panelId: string): Promise<any> {
    return this.get(`/api/v1/panels/${panelId}`);
  }

  async getStations(): Promise<any> {
    return this.get('/api/v1/stations');
  }

  async getStation(stationId: string): Promise<any> {
    return this.get(`/api/v1/stations/${stationId}`);
  }

  async getInspections(filters: Record<string, string> = {}): Promise<any> {
    const params = new URLSearchParams(filters);
    return this.get(`/api/v1/inspections?${params}`);
  }

  async getInspection(inspectionId: string): Promise<any> {
    return this.get(`/api/v1/inspections/${inspectionId}`);
  }

  async createInspection(inspectionData: any): Promise<any> {
    return this.post('/api/v1/inspections', inspectionData);
  }

  async getPallets(filters: Record<string, string> = {}): Promise<any> {
    const params = new URLSearchParams(filters);
    return this.get(`/api/v1/pallets?${params}`);
  }

  async getPallet(palletId: string): Promise<any> {
    return this.get(`/api/v1/pallets/${palletId}`);
  }

  // Utility methods
  async uploadFile(endpoint: string, file: File, additionalData: Record<string, any> = {}): Promise<any> {
    const formData = new FormData();
    formData.append('file', file);
    
    Object.keys(additionalData).forEach(key => {
      formData.append(key, additionalData[key]);
    });

    const headers = { ...this.defaultHeaders };
    delete headers['Content-Type']; // Let browser set it for FormData

    return this.request(endpoint, {
      method: 'POST',
      body: formData,
      headers,
    });
  }

  async downloadFile(endpoint: string, filename: string): Promise<void> {
    const response = await fetch(`${this.baseURL}${endpoint}`, {
      headers: this.defaultHeaders,
    });

    if (!response.ok) {
      throw new Error('Download failed');
    }

    const blob = await response.blob();
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    window.URL.revokeObjectURL(url);
    document.body.removeChild(a);
  }
}

// Create and export singleton instance
export const apiClient = new ApiClient();
export default apiClient;
