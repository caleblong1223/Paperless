import React, { createContext, useContext, useReducer, useEffect, useRef } from 'react';
import apiClient from '../services/apiClient';
import { getApiBaseUrl } from '../utils/getApiBaseUrl';

// Types for authentication
export interface User {
  id: string;
  username: string;
  email: string;
  role: 'STATION_INSPECTOR' | 'PRODUCTION_SUPERVISOR' | 'QC_MANAGER' | 'SYSTEM_ADMIN';
  station_assignments: number[];
  is_active: boolean;
  created_at: string;
  last_login: string;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  expiresAt: Date;
}

export interface AuthState {
  user: User | null;
  tokens: AuthTokens | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  error: string | null;
}

export interface AuthContextType extends AuthState {
  login: (username: string, password: string, stationId?: string) => Promise<{ user: User; tokens: AuthTokens } | void>;
  logout: () => Promise<void>;
  refreshToken: () => Promise<void>;
  clearError: () => void;
  hasRole: (requiredRole: User['role']) => boolean;
  hasStationAccess: (stationId: number) => boolean;
  hasPermission: (permission: string) => boolean;
}

const AUTH_INACTIVITY_TIMEOUT_MINUTES = 30;
const AUTH_INACTIVITY_TIMEOUT_MS = AUTH_INACTIVITY_TIMEOUT_MINUTES * 60 * 1000;
const ACCESS_TOKEN_FALLBACK_MINUTES = 30;

// Action types for reducer
type AuthAction =
  | { type: 'AUTH_START' }
  | { type: 'AUTH_SUCCESS'; payload: { user: User; tokens: AuthTokens } }
  | { type: 'AUTH_FAILURE'; payload: string }
  | { type: 'AUTH_LOGOUT' }
  | { type: 'TOKEN_REFRESH'; payload: { tokens: AuthTokens } }
  | { type: 'CLEAR_ERROR' }
  | { type: 'SET_LOADING'; payload: boolean };

// Load initial state from localStorage synchronously
const loadInitialAuth = (): Pick<AuthState, 'user' | 'tokens' | 'isAuthenticated'> => {
  try {
    const rawUser = localStorage.getItem('auth_user');
    const rawTokens = localStorage.getItem('auth_tokens');
    const rawLocalExpiry = localStorage.getItem('auth_local_expiry'); // 12-hour local auth cache
    
    if (rawUser && rawTokens) {
      const parsedUser = JSON.parse(rawUser);
      const parsed = JSON.parse(rawTokens);
      
      // Normalize user data to ensure station_assignments is always an array
      // Handle both snake_case (stored) and camelCase (from API)
      const stationAssignments = Array.isArray(parsedUser.station_assignments) 
        ? parsedUser.station_assignments 
        : Array.isArray(parsedUser.stationAssignments)
        ? parsedUser.stationAssignments
        : (parsedUser.station_assignments ? [parsedUser.station_assignments] : []);
      
      const user: User = {
        ...parsedUser,
        station_assignments: stationAssignments
      };
      
      const tokens: AuthTokens = {
        accessToken: parsed.accessToken,
        refreshToken: parsed.refreshToken,
        expiresAt: parsed.expiresAt ? new Date(parsed.expiresAt) : new Date(Date.now() + ACCESS_TOKEN_FALLBACK_MINUTES * 60 * 1000),
      };
      
      const now = new Date();
      const isOffline = typeof navigator !== 'undefined' && !navigator.onLine;
      
      // Check for inactivity timeout (30 minutes of inactivity, not just elapsed time)
      const lastActivityStr = localStorage.getItem('auth_last_activity');
      if (lastActivityStr) {
        const lastActivity = new Date(lastActivityStr);
        const inactivityDuration = now.getTime() - lastActivity.getTime();
        
        if (inactivityDuration > AUTH_INACTIVITY_TIMEOUT_MS) {
          // 30 minutes of inactivity has passed - enforce logout
          console.warn('[AuthContext] ❌ Inactivity timeout - 30 minutes of inactivity detected', {
            lastActivity: lastActivity,
            now: now,
            inactivityMinutes: (inactivityDuration / (1000 * 60)).toFixed(2)
          });
          localStorage.removeItem('auth_user');
          localStorage.removeItem('auth_tokens');
          localStorage.removeItem('auth_local_expiry');
          localStorage.removeItem('auth_session');
          localStorage.removeItem('auth_last_activity');
          return { user: null, tokens: null, isAuthenticated: false };
        }
      } else {
        // No last activity recorded - set it to now
        localStorage.setItem('auth_last_activity', now.toISOString());
      }
      
      // Check if token is expired (but only enforce if we're not in offline mode with cache)
      if (tokens.expiresAt && tokens.expiresAt < now) {
        // Token expired - check if we're OFFLINE AND have valid 12-hour cache
        if (isOffline && rawLocalExpiry) {
          const localExpiry = new Date(rawLocalExpiry);
          
          if (localExpiry > now) {
            // OFFLINE with valid 12-hour cache - allow continued work
            const remainingHours = ((localExpiry.getTime() - now.getTime()) / (1000 * 60 * 60)).toFixed(2);
            console.log('[AuthContext] ✅ Using 12-hour local auth cache (OFFLINE MODE)', {
              username: user.username,
              tokenExpiresAt: tokens.expiresAt,
              localExpiry: localExpiry,
              remainingHours: `${remainingHours} hours`,
              isOffline: true
            });
            // Allow authentication when offline with valid cache
            return { user, tokens, isAuthenticated: true };
          } else {
            // 12-hour cache expired - clear everything
            console.warn('[AuthContext] ❌ 12-hour local auth cache expired (offline), clearing auth', {
              localExpiry: localExpiry,
              now: now,
              expiredHoursAgo: ((now.getTime() - localExpiry.getTime()) / (1000 * 60 * 60)).toFixed(2)
            });
            localStorage.removeItem('auth_user');
            localStorage.removeItem('auth_tokens');
            localStorage.removeItem('auth_local_expiry');
            localStorage.removeItem('auth_session');
            localStorage.removeItem('auth_last_activity');
            return { user: null, tokens: null, isAuthenticated: false };
          }
        }
        
        // ONLINE with expired token - but check inactivity first
        // If there's been recent activity, we'll handle token refresh instead of immediate logout
        // This allows the refresh mechanism to work
        console.warn('[AuthContext] ⚠️ Token expired (ONLINE) - will attempt refresh if activity detected', {
          expiresAt: tokens.expiresAt,
          now: now,
          isOffline: false
        });
        // Don't immediately logout - let the refresh mechanism handle it
      }
      
      console.log('[AuthContext] ✅ Loaded auth from localStorage:', {
        username: user.username,
        role: user.role,
        station_assignments: user.station_assignments,
        expiresAt: tokens.expiresAt
      });
      return { user, tokens, isAuthenticated: true };
    }
  } catch (error) {
    console.error('[AuthContext] ❌ Failed to load initial auth:', error);
  }
  return { user: null, tokens: null, isAuthenticated: false };
};

// Initial state with hydration from localStorage
const hydratedAuth = loadInitialAuth();

// Ensure apiClient has the token before any components mount
if (hydratedAuth.tokens?.accessToken) {
  try {
    apiClient.setAuthToken(hydratedAuth.tokens.accessToken);
    console.log('[AuthContext] Primed API auth token from hydrated state');
  } catch (e) {
    console.error('[AuthContext] Failed to prime API token from hydrated state:', e);
  }
}
const initialState: AuthState = {
  ...hydratedAuth,
  isLoading: false,
  error: null,
};

// Reducer for authentication state
const authReducer = (state: AuthState, action: AuthAction): AuthState => {
  switch (action.type) {
    case 'AUTH_START':
      return {
        ...state,
        isLoading: true,
        error: null,
      };
    case 'AUTH_SUCCESS':
      return {
        ...state,
        user: action.payload.user,
        tokens: action.payload.tokens,
        isAuthenticated: true,
        isLoading: false,
        error: null,
      };
    case 'AUTH_FAILURE':
      return {
        ...state,
        user: null,
        tokens: null,
        isAuthenticated: false,
        isLoading: false,
        error: action.payload,
      };
    case 'AUTH_LOGOUT':
      return {
        ...state,
        user: null,
        tokens: null,
        isAuthenticated: false,
        isLoading: false,
        error: null,
      };
    case 'TOKEN_REFRESH':
      return {
        ...state,
        tokens: action.payload.tokens,
        error: null,
      };
    case 'CLEAR_ERROR':
      return {
        ...state,
        error: null,
      };
    case 'SET_LOADING':
      return {
        ...state,
        isLoading: action.payload,
      };
    default:
      return state;
  }
};

// Create context
const AuthContext = createContext<AuthContextType | undefined>(undefined);

// Resolve API base URL for backend server.
// IMPORTANT: When the app is served over HTTPS, we must not use an HTTP API base URL
// (mixed content). In that case, we fall back to same-origin.
const apiBaseUrl: string = getApiBaseUrl();

// Provider component
export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, dispatch] = useReducer(authReducer, initialState);
  
  // Refs for stable references and cleanup
  const refreshTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inactivityTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isMountedRef = useRef(true);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      isMountedRef.current = false;
      if (refreshTimeoutRef.current) {
        clearTimeout(refreshTimeoutRef.current);
      }
    };
  }, []);

  // Set auth token in apiClient if we loaded from localStorage
  useEffect(() => {
    if (state.tokens?.accessToken) {
      try {
        apiClient.setAuthToken(state.tokens.accessToken);
        console.log('[AuthContext] Set API auth token from initial state');
      } catch (e) {
        console.error('[AuthContext] Failed to set API token:', e);
      }
    }
  }, []); // Run once on mount

  // Also set token when state changes
  useEffect(() => {
    if (state.tokens?.accessToken) {
      try {
        apiClient.setAuthToken(state.tokens.accessToken);
        console.log('[AuthContext] Updated API auth token from state change');
      } catch (e) {
        console.error('[AuthContext] Failed to update API token:', e);
      }
    } else {
      apiClient.clearAuthToken();
      console.log('[AuthContext] Cleared API auth token');
    }
  }, [state.tokens?.accessToken]);

  // Check if user has specific role
  const hasRole = React.useCallback((requiredRole: User['role']): boolean => {
    if (!state.user) return false;
    
    const roleHierarchy = {
      'STATION_INSPECTOR': 1,
      'PRODUCTION_SUPERVISOR': 2,
      'QC_MANAGER': 3,
      'SYSTEM_ADMIN': 4,
    } as const;
    
    return roleHierarchy[state.user.role] >= roleHierarchy[requiredRole];
  }, [state.user]);

  // Check if user has access to specific station
  const hasStationAccess = React.useCallback((stationId: number): boolean => {
    if (!state.user) return false;
    
    // System admins and supervisors have access to all stations
    if (['SYSTEM_ADMIN', 'PRODUCTION_SUPERVISOR'].includes(state.user.role)) {
      return true;
    }
    
    // QC managers have access to all stations
    if (state.user.role === 'QC_MANAGER') {
      return true;
    }
    
    // Ensure station_assignments is an array before using .includes()
    const stationAssignments = Array.isArray(state.user.station_assignments) 
      ? state.user.station_assignments 
      : [];
    
    // Station inspectors only have access to assigned stations
    return stationAssignments.includes(stationId);
  }, [state.user]);

  // Check if user has specific permission
  const hasPermission = React.useCallback((permission: string): boolean => {
    if (!state.user) return false;
    
    // Define permission matrix
    const permissions = {
      'STATION_INSPECTOR': [
        'scan_panels',
        'record_inspections',
        'view_assigned_stations',
        'update_panel_status'
      ],
      'PRODUCTION_SUPERVISOR': [
        'scan_panels',
        'record_inspections',
        'view_all_stations',
        'update_panel_status',
        'manage_orders',
        'view_reports'
      ],
      'QC_MANAGER': [
        'scan_panels',
        'record_inspections',
        'view_all_stations',
        'update_panel_status',
        'manage_orders',
        'view_reports',
        'manage_users',
        'configure_stations',
        'view_audit_logs'
      ],
      'SYSTEM_ADMIN': [
        'scan_panels',
        'record_inspections',
        'view_all_stations',
        'update_panel_status',
        'manage_orders',
        'view_reports',
        'manage_users',
        'configure_stations',
        'view_audit_logs',
        'system_configuration',
        'database_management'
      ]
    } as const;
    
    return (permissions as any)[state.user.role]?.includes(permission) || false;
  }, [state.user]);

  // Login function
  const login = React.useCallback(async (username: string, password: string, stationId?: string): Promise<{ user: User; tokens: AuthTokens } | void> => {
    try {
      dispatch({ type: 'AUTH_START' });
      
      const loginUrl = `${apiBaseUrl}/api/v1/auth/login`;
      console.log('[AuthContext] Login URL:', loginUrl);
      
      // Add timeout to fetch (60 seconds for slow networks)
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 60000);
      
      let response;
      try {
        response = await fetch(loginUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ username, password, stationId }),
          credentials: 'include',
          signal: controller.signal
        });
        clearTimeout(timeoutId);
      } catch (fetchError: any) {
        clearTimeout(timeoutId);
        if (fetchError.name === 'AbortError') {
          throw new Error('Request timeout - network too slow or server not responding');
        }
        throw new Error(`Network error: ${fetchError.message}`);
      }

      if (!response.ok) {
        // Try to parse error JSON, fallback to text
        let message = 'Login failed';
        try {
          const errorData = await response.json();
          message = errorData.message || message;
        } catch {
          try {
            message = await response.text();
          } catch { /* ignore */ }
        }
        throw new Error(message);
      }

      const data = await response.json();
      
      if (!data || !data.data) {
        throw new Error('Invalid response structure from server');
      }
      
      if (!data.data.user || !data.data.tokens) {
        throw new Error('Missing user or tokens in response');
      }
      
      // Extract user and tokens from response (normalize fields)
      const { user, tokens, permissions } = data.data;
      console.log('[AuthContext] About to create normalizedUser...');
      const normalizedUser: User = {
        id: user.id,
        username: user.username,
        email: user.email,
        role: user.role,
        station_assignments: (user.stationAssignments as number[] | undefined)
          || (permissions?.stationAccess as number[] | undefined)
          || [],
        is_active: (user.isActive as boolean | undefined) ?? true,
        created_at: (user.createdAt as string | undefined) ?? new Date().toISOString(),
        last_login: (user.lastLogin as string | undefined) ?? new Date().toISOString(),
      };
      
      // Create tokens object with expiration
      const authTokens: AuthTokens = {
        accessToken: tokens.accessToken,
        refreshToken: tokens.refreshToken,
        expiresAt: new Date(tokens.expiresAt || Date.now() + ACCESS_TOKEN_FALLBACK_MINUTES * 60 * 1000), // 30 minutes default
      };

      // Set auth header for API client
      try { apiClient.setAuthToken(authTokens.accessToken); } catch {}

      // Persist to localStorage
      try {
        const localExpiry = new Date(Date.now() + 12 * 60 * 60 * 1000); // 12 hours from now
        
        localStorage.setItem('auth_user', JSON.stringify(normalizedUser));
        localStorage.setItem('auth_tokens', JSON.stringify({
          accessToken: authTokens.accessToken,
          refreshToken: authTokens.refreshToken,
          expiresAt: authTokens.expiresAt.toISOString(),
        }));
        localStorage.setItem('auth_local_expiry', localExpiry.toISOString()); // 12-hour local auth cache
        console.log('[AuthContext] ✅ Saved to localStorage:', {
          user: normalizedUser.username,
          hasAccessToken: !!authTokens.accessToken,
          hasRefreshToken: !!authTokens.refreshToken,
          localAuthExpiry: localExpiry.toISOString(),
          localAuthExpiresIn: '12 hours'
        });
        
        // Verify it was saved
        const verify = localStorage.getItem('auth_user');
        console.log('[AuthContext] Verification - localStorage has auth_user:', !!verify);
      } catch (err) {
        console.error('[AuthContext] ❌ Failed to save to localStorage:', err);
        alert('CRITICAL: Cannot save login data. localStorage may be disabled.');
      }

      dispatch({
        type: 'AUTH_SUCCESS',
        payload: { user: normalizedUser, tokens: authTokens }
      });

      // Schedule token refresh
      if (isMountedRef.current) {
        scheduleTokenRefresh(authTokens.expiresAt);
      }
      return { user: normalizedUser, tokens: authTokens };
      
    } catch (error) {
      // Only dispatch to state if still mounted, but always rethrow so callers see the error
      if (isMountedRef.current) {
        const errorMessage = error instanceof Error ? error.message : 'Login failed';
        dispatch({ type: 'AUTH_FAILURE', payload: errorMessage });
      }
      throw error; // Re-throw the error so LoginForm can handle it
    }
  }, []);

  // Logout function
  const logout = React.useCallback(async (): Promise<void> => {
    try {
      if (state.tokens?.accessToken) {
        // Call logout endpoint to invalidate token
        await fetch(`${apiBaseUrl}/api/v1/auth/logout`, {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${state.tokens.accessToken}`,
          },
          credentials: 'include',
        });
      }

      try { apiClient.clearAuthToken(); } catch {}
    } catch (error) {
      // Log error but continue with logout
      console.error('Logout API call failed:', error);
    } finally {
      // Clear refresh timeout
      if (refreshTimeoutRef.current) {
        clearTimeout(refreshTimeoutRef.current);
        refreshTimeoutRef.current = null;
      }
      
      // Clear inactivity timeout
      if (inactivityTimeoutRef.current) {
        clearTimeout(inactivityTimeoutRef.current);
        inactivityTimeoutRef.current = null;
      }
      
      // Clear state
      dispatch({ type: 'AUTH_LOGOUT' });

      // Clear persisted storage
      try {
        localStorage.removeItem('auth_user');
        localStorage.removeItem('auth_tokens');
        localStorage.removeItem('auth_session');
        localStorage.removeItem('auth_local_expiry'); // Clear 12-hour local auth cache
        localStorage.removeItem('auth_last_activity'); // Clear inactivity tracking
      } catch {}
    }
  }, [state.tokens]);

  // Refresh token function
  const refreshToken = React.useCallback(async (): Promise<void> => {
    try {
      if (!state.tokens?.refreshToken) {
        throw new Error('No refresh token available');
      }

      // Check if offline - don't attempt refresh if offline
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        console.warn('[AuthContext] Token refresh skipped - offline');
        // Don't logout when offline, allow grace period
        return;
      }

      // Enforce inactivity timeout before refreshing token
      const lastActivityStr = localStorage.getItem('auth_last_activity');
      if (lastActivityStr) {
        const inactivityDuration = Date.now() - new Date(lastActivityStr).getTime();
        if (inactivityDuration > AUTH_INACTIVITY_TIMEOUT_MS) {
          console.warn('[AuthContext] Skipping refresh due to inactivity timeout', {
            inactivityMinutes: (inactivityDuration / (1000 * 60)).toFixed(2),
            timeoutMinutes: AUTH_INACTIVITY_TIMEOUT_MINUTES
          });
          await logout();
          return;
        }
      }

      const response = await fetch(`${apiBaseUrl}/api/v1/auth/refresh`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ refreshToken: state.tokens.refreshToken }),
        credentials: 'include',
      });

      if (!response.ok) {
        throw new Error('Token refresh failed');
      }

      const data = await response.json();
      
      if (!isMountedRef.current) return;

      const { tokens } = data.data;
      
      const newTokens: AuthTokens = {
        accessToken: tokens.accessToken,
        refreshToken: tokens.refreshToken,
        expiresAt: new Date(tokens.expiresAt || Date.now() + ACCESS_TOKEN_FALLBACK_MINUTES * 60 * 1000),
      };

      dispatch({ type: 'TOKEN_REFRESH', payload: { tokens: newTokens } });

      // Persist refreshed tokens so reloads don't fall back to stale expiry
      try {
        localStorage.setItem('auth_tokens', JSON.stringify({
          accessToken: newTokens.accessToken,
          refreshToken: newTokens.refreshToken,
          expiresAt: newTokens.expiresAt.toISOString(),
        }));
      } catch (persistError) {
        console.warn('[AuthContext] Failed to persist refreshed tokens:', persistError);
      }
      
      // Schedule next refresh
      scheduleTokenRefresh(newTokens.expiresAt);
      
    } catch (error) {
      if (!isMountedRef.current) return;
      
      // If refresh fails and we're offline, allow grace period
      const isOffline = typeof navigator !== 'undefined' && !navigator.onLine;
      if (isOffline) {
        console.warn('[AuthContext] Token refresh failed but offline - allowing grace period');
        // Don't logout when offline - user can continue working
        return;
      }
      
      // If refresh fails and online, logout user
      console.error('Token refresh failed:', error);
      dispatch({ type: 'AUTH_LOGOUT' });
    }
  }, [state.tokens, logout]);

  // Schedule token refresh
  const scheduleTokenRefresh = React.useCallback((expiresAt: Date) => {
    if (refreshTimeoutRef.current) {
      clearTimeout(refreshTimeoutRef.current);
    }

    const now = Date.now();
    const expiresAtMs = expiresAt.getTime();
    const timeUntilExpiry = expiresAtMs - now;
    
    // Refresh token 2 minutes before expiration
    const refreshTime = Math.max(timeUntilExpiry - (2 * 60 * 1000), 1000);
    
    refreshTimeoutRef.current = setTimeout(() => {
      if (isMountedRef.current) {
        refreshToken();
      }
    }, refreshTime);
  }, [refreshToken]);

  // Clear error
  const clearError = React.useCallback(() => {
    dispatch({ type: 'CLEAR_ERROR' });
  }, []);

  // Track rate limiting for auth/me endpoint
  const authMeLoadingRef = React.useRef(false);
  const lastAuthMeLoadTimeRef = React.useRef(0);
  const authMeRateLimitBackoffRef = React.useRef(0);

  // Check for existing session on mount (dev-friendly: do not block UI on failure)
  useEffect(() => {
    const checkExistingSession = async () => {
      try {
        if (!state.tokens?.accessToken) return; // nothing to verify yet

        // Prevent concurrent calls
        if (authMeLoadingRef.current) {
          return;
        }

        // Rate limiting: don't check more than once per 5 seconds
        const now = Date.now();
        const timeSinceLastLoad = now - lastAuthMeLoadTimeRef.current;
        const minInterval = 5000 + authMeRateLimitBackoffRef.current; // 5 seconds + backoff

        if (timeSinceLastLoad < minInterval) {
          return; // Skip silently to avoid rate limiting
        }

        authMeLoadingRef.current = true;
        const response = await fetch(`${apiBaseUrl}/api/v1/auth/me`, {
          headers: { 'Authorization': `Bearer ${state.tokens.accessToken}` },
          credentials: 'include',
        });

        if (response.ok) {
          // Token valid; reschedule refresh
          if (state.tokens.expiresAt) {
            scheduleTokenRefresh(state.tokens.expiresAt);
          }
          // Success - reset backoff
          authMeRateLimitBackoffRef.current = 0;
          lastAuthMeLoadTimeRef.current = now;
        } else if (response.status === 429) {
          // Rate limited - increase backoff
          const retryAfter = parseInt(response.headers.get('Retry-After') || '60', 10);
          authMeRateLimitBackoffRef.current = Math.min(retryAfter * 1000, 60000);
        } else {
          // In development, don't force refresh/logout on /me failure; skip quietly
        }
      } catch {
        // Ignore probe errors entirely to avoid loading loops
      } finally {
        authMeLoadingRef.current = false;
      }
    };

    checkExistingSession();
  }, [state.tokens, scheduleTokenRefresh]);

  // Monitor inactivity and enforce timeout (30 minutes of inactivity, not elapsed time)
  useEffect(() => {
    if (!state.isAuthenticated || !state.tokens) {
      // Clear inactivity timeout if not authenticated
      if (inactivityTimeoutRef.current) {
        clearTimeout(inactivityTimeoutRef.current);
        inactivityTimeoutRef.current = null;
      }
      return;
    }

    const checkInactivity = () => {
      const lastActivityStr = localStorage.getItem('auth_last_activity');
      if (!lastActivityStr) {
        // No activity recorded - set it to now
        localStorage.setItem('auth_last_activity', new Date().toISOString());
        return;
      }

      const lastActivity = new Date(lastActivityStr);
      const now = new Date();
      const inactivityDuration = now.getTime() - lastActivity.getTime();

      if (inactivityDuration > AUTH_INACTIVITY_TIMEOUT_MS) {
        // 30 minutes of inactivity - logout
        console.warn('[AuthContext] Inactivity timeout - logging out due to 30 minutes of inactivity', {
          lastActivity: lastActivity,
          now: now,
          inactivityMinutes: (inactivityDuration / (1000 * 60)).toFixed(2)
        });
        logout();
      } else {
        // Schedule next check
        const timeUntilTimeout = AUTH_INACTIVITY_TIMEOUT_MS - inactivityDuration;
        inactivityTimeoutRef.current = setTimeout(checkInactivity, timeUntilTimeout);
      }
    };

    // Set up activity listeners to update last activity
    const updateActivity = () => {
      localStorage.setItem('auth_last_activity', new Date().toISOString());
      // Reschedule inactivity check
      if (inactivityTimeoutRef.current) {
        clearTimeout(inactivityTimeoutRef.current);
      }
      inactivityTimeoutRef.current = setTimeout(checkInactivity, AUTH_INACTIVITY_TIMEOUT_MS);
    };

    // Listen for user activity events (mouse, keyboard, touch, scroll)
    const events = ['mousedown', 'mousemove', 'keypress', 'scroll', 'touchstart', 'click'];
    events.forEach(event => {
      document.addEventListener(event, updateActivity, { passive: true });
    });

    // Initial check
    checkInactivity();

    return () => {
      // Cleanup
      events.forEach(event => {
        document.removeEventListener(event, updateActivity);
      });
      if (inactivityTimeoutRef.current) {
        clearTimeout(inactivityTimeoutRef.current);
        inactivityTimeoutRef.current = null;
      }
    };
  }, [state.isAuthenticated, state.tokens, logout]);

  // Context value
  const contextValue: AuthContextType = {
    ...state,
    login,
    logout,
    refreshToken,
    clearError,
    hasRole,
    hasStationAccess,
    hasPermission,
  };


  return (
    <AuthContext.Provider value={contextValue}>
      {children}
    </AuthContext.Provider>
  );
};

// Custom hook to use auth context
export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
