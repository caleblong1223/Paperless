import React, { createContext, useContext, useMemo } from 'react';

export type StationTheme = {
  name: string;
  headerClass: string;
  accentClass: string;
  badgeClass: string;
};

const stationThemes: Record<string, StationTheme> = {
  'ASSEMBLY_EL': {
    name: 'Assembly & EL',
    headerClass: 'bg-blue-50 border-blue-200',
    accentClass: 'text-blue-700',
    badgeClass: 'bg-blue-100 text-blue-800'
  },
  'FRAMING': {
    name: 'Framing',
    headerClass: 'bg-emerald-50 border-emerald-200',
    accentClass: 'text-emerald-700',
    badgeClass: 'bg-emerald-100 text-emerald-800'
  },
  'JUNCTION_BOX': {
    name: 'Junction Box',
    headerClass: 'bg-amber-50 border-amber-200',
    accentClass: 'text-amber-700',
    badgeClass: 'bg-amber-100 text-amber-800'
  },
  'PERFORMANCE': {
    name: 'Performance',
    headerClass: 'bg-purple-50 border-purple-200',
    accentClass: 'text-purple-700',
    badgeClass: 'bg-purple-100 text-purple-800'
  }
};

function pickTheme(stationType?: string): StationTheme {
  if (!stationType) return stationThemes.PERFORMANCE;
  return stationThemes[stationType] || stationThemes.PERFORMANCE;
}

const StationThemeContext = createContext<StationTheme>(stationThemes.PERFORMANCE);

export function StationThemeProvider({ stationType, children }: { stationType?: string; children: React.ReactNode }) {
  const theme = useMemo(() => pickTheme(stationType), [stationType]);
  return (
    <StationThemeContext.Provider value={theme}>{children}</StationThemeContext.Provider>
  );
}

export function useStationTheme(): StationTheme {
  return useContext(StationThemeContext);
}
