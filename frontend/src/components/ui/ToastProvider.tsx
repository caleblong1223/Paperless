import React, { createContext, useContext, useState, useCallback, useRef, ReactNode } from 'react';
import Toast from './Toast';
import type { ToastProps } from './Toast';

export interface ToastMessage extends Omit<ToastProps, 'onClose'> {
  id: string;
  timestamp: number;
}

interface ToastContextType {
  toasts: ToastMessage[];
  addToast: (toast: Omit<ToastMessage, 'id' | 'timestamp'>) => string;
  removeToast: (id: string) => void;
  clearToasts: () => void;
  showSuccess: (message: string, title?: string) => string;
  showError: (message: string, title?: string) => string;
  showWarning: (message: string, title?: string) => string;
  showInfo: (message: string, title?: string) => string;
}

const ToastContext = createContext<ToastContextType | undefined>(undefined);

export const useToast = () => {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error('useToast must be used within a ToastProvider');
  }
  return context;
};

interface ToastProviderProps {
  children: ReactNode;
  maxToasts?: number;
  defaultDuration?: number;
}

export const ToastProvider: React.FC<ToastProviderProps> = ({
  children,
  maxToasts = 5,
  defaultDuration = 5000
}) => {
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  // Track recent toast messages to prevent duplicates (within last 3 seconds)
  const recentToastsRef = useRef<Map<string, number>>(new Map());
  const currentToastsRef = useRef<ToastMessage[]>([]); // Keep a ref to current toasts for synchronous access

  // Keep currentToastsRef in sync with toasts state
  React.useEffect(() => {
    currentToastsRef.current = toasts;
  }, [toasts]);

  const addToast = useCallback((toast: Omit<ToastMessage, 'id' | 'timestamp'>) => {
    // Create a unique key for this toast based on type, title, and message
    const toastKey = `${toast.type}-${toast.title || ''}-${toast.message}`;
    const now = Date.now();
    const lastShown = recentToastsRef.current.get(toastKey);
    
    // Prevent duplicate toasts within 3 seconds
    if (lastShown && (now - lastShown) < 3000) {
      // Check if a toast with the same key already exists in current state
      const existingToast = currentToastsRef.current.find(t => {
        const key = `${t.type}-${t.title || ''}-${t.message}`;
        return key === toastKey;
      });
      
      if (existingToast) {
        // Toast with same key exists, don't add duplicate
        return existingToast.id;
      }
    }
    
    // Update the recent toasts map
    recentToastsRef.current.set(toastKey, now);
    
    // Clean up old entries from the map (older than 5 seconds)
    const fiveSecondsAgo = now - 5000;
    for (const [key, timestamp] of recentToastsRef.current.entries()) {
      if (timestamp < fiveSecondsAgo) {
        recentToastsRef.current.delete(key);
      }
    }
    
    const id = Math.random().toString(36).substr(2, 9);
    
    const newToast: ToastMessage = {
      ...toast,
      id,
      timestamp: now,
      duration: toast.duration ?? defaultDuration
    };

    setToasts(prev => {
      // Check if a toast with the same key already exists
      const existingToast = prev.find(t => {
        const key = `${t.type}-${t.title || ''}-${t.message}`;
        return key === toastKey;
      });
      
      if (existingToast) {
        // Toast with same key exists, don't add duplicate
        return prev;
      }
      
      const updated = [newToast, ...prev];
      // Keep only the most recent toasts
      return updated.slice(0, maxToasts);
    });

    return id;
  }, [maxToasts, defaultDuration]);

  const removeToast = useCallback((id: string) => {
    setToasts(prev => prev.filter(t => t.id !== id));
  }, []);

  const clearToasts = useCallback(() => {
    setToasts([]);
  }, []);

  const showSuccess = useCallback((message: string, title?: string) => {
    return addToast({
      type: 'success',
      message,
      title: title || 'Success',
      position: 'top-right'
    });
  }, [addToast]);

  const showError = useCallback((message: string, title?: string) => {
    return addToast({
      type: 'error',
      message,
      title: title || 'Error',
      position: 'top-right',
      persistent: true // Errors should be persistent by default
    });
  }, [addToast]);

  const showWarning = useCallback((message: string, title?: string) => {
    return addToast({
      type: 'warning',
      message,
      title: title || 'Warning',
      position: 'top-right'
    });
  }, [addToast]);

  const showInfo = useCallback((message: string, title?: string) => {
    return addToast({
      type: 'info',
      message,
      title: title || 'Information',
      position: 'top-right'
    });
  }, [addToast]);

  const value: ToastContextType = {
    toasts,
    addToast,
    removeToast,
    clearToasts,
    showSuccess,
    showError,
    showWarning,
    showInfo
  };

  return (
    <ToastContext.Provider value={value}>
      {children}
      
      {/* Toast Container - positioned on the right side */}
      <div className="fixed top-4 right-4 pointer-events-none z-50 flex flex-col gap-3 max-w-sm">
        {toasts.map((toast, index) => (
          <div key={toast.id} className="pointer-events-auto">
            <Toast
              {...toast}
              position="top-right"
              onClose={() => removeToast(toast.id)}
            />
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
};

export default ToastProvider;
