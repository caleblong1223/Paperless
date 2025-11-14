// API client for manufacturing system
// Handles HTTP requests with authentication and error handling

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

class ApiClient {
  private baseURL: string;
  private authToken: string | null;
  private defaultHeaders: Record<string, string>;

  constructor() {
    // Use empty string to leverage Vite proxy (better for mobile/network reliability)
    this.baseURL = '';
    this.authToken = null;
    this.defaultHeaders = {
      'Content-Type': 'application/json',
    };
  }

  setAuthToken(token: string): void {
    this.authToken = token;
    if (token) {
      this.defaultHeaders['Authorization'] = `Bearer ${token}`;
      console.log('[ApiClient] Set auth token:', token.substring(0, 20) + '...');
    } else {
      delete this.defaultHeaders['Authorization'];
      console.log('[ApiClient] Cleared auth token');
    }
  }

  clearAuthToken(): void {
    this.authToken = null;
    delete this.defaultHeaders['Authorization'];
  }

  async request(endpoint: string, options: RequestOptions = {}): Promise<any> {
    const url = `${this.baseURL}${endpoint}`;
    const config: RequestOptions = {
      headers: { ...this.defaultHeaders, ...options.headers },
      ...options,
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

    // Debug logging for authentication
    if (endpoint.includes('barcodes/generate')) {
      console.log('[ApiClient] Making request to:', url);
      console.log('[ApiClient] Headers:', config.headers);
      console.log('[ApiClient] Auth token present:', !!this.authToken);
    }

    try {
      const response = await fetch(url, config);
      const data = await response.json();

      if (!response.ok) {
        throw {
          status: response.status,
          statusText: response.statusText,
          data: data,
          response: response
        } as ApiError;
      }

      return data;
    } catch (error) {
      const apiError = error as ApiError;
      if (apiError.status === 401) {
        // Handle unauthorized access
        this.handleUnauthorized();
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
    // Clear authentication data
    localStorage.removeItem('auth_tokens');
    localStorage.removeItem('auth_user');
    localStorage.removeItem('auth_session');
    this.clearAuthToken();

    // Redirect to login page
    if (window.location.pathname !== '/login') {
      window.location.href = '/login';
    }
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
  async getManufacturingOrders(filters: Record<string, string> = {}): Promise<any> {
    const params = new URLSearchParams(filters);
    return this.get(`/api/v1/manufacturing-orders?${params}`);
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
