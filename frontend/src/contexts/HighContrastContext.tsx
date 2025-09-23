import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

interface HighContrastContextValue {
  highContrast: boolean;
  toggleHighContrast: () => void;
}

const HighContrastContext = createContext<HighContrastContextValue>({
  highContrast: false,
  toggleHighContrast: () => {}
});

const STORAGE_KEY = 'ui_high_contrast_enabled';

export function HighContrastProvider({ children }: { children: React.ReactNode }) {
  const [highContrast, setHighContrast] = useState(false);

  // Load persisted preference
  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw != null) setHighContrast(raw === 'true');
    } catch (_) {}
  }, []);

  // Persist and apply document class
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, String(highContrast));
    } catch (_) {}

    if (highContrast) {
      document.documentElement.classList.add('high-contrast');
    } else {
      document.documentElement.classList.remove('high-contrast');
    }
  }, [highContrast]);

  const toggleHighContrast = useCallback(() => {
    setHighContrast(prev => !prev);
  }, []);

  const value = useMemo(() => ({ highContrast, toggleHighContrast }), [highContrast, toggleHighContrast]);

  return (
    <HighContrastContext.Provider value={value}>{children}</HighContrastContext.Provider>
  );
}

export function useHighContrast(): HighContrastContextValue {
  return useContext(HighContrastContext);
}
