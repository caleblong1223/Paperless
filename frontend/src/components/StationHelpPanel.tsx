import React from 'react';
import { InformationCircleIcon, LightBulbIcon, BookOpenIcon } from '@heroicons/react/24/outline';
import { useStationTheme } from '../contexts/StationThemeContext';

interface StationHelpPanelProps {
  stationType: 'ASSEMBLY_EL' | 'FRAMING' | 'JUNCTION_BOX' | 'PERFORMANCE';
  className?: string;
}

const helpContent: Record<string, { tips: string[]; notes?: string[] }> = {
  ASSEMBLY_EL: {
    tips: [
      'Ensure barcode is applied firmly and fully adhered',
      'Verify glass placement within alignment guides',
      'Clean surfaces before assembly to avoid defects'
    ]
  },
  FRAMING: {
    tips: [
      'Check frame corners for proper seating and tightness',
      'Inspect sealant for continuous bead and no gaps',
      'Confirm no sharp edges that could damage backsheet'
    ]
  },
  JUNCTION_BOX: {
    tips: [
      'Verify polarity and secure connections inside junction box',
      'Check potting coverage; avoid air bubbles',
      'Offline-first: operations queue when network is unavailable'
    ]
  },
  PERFORMANCE: {
    tips: [
      'Record Pmax, Vmp, Imp accurately; double-check units',
      'Run High Pot test before EL when applicable',
      'If on Line 2, perform the second EL test as required'
    ]
  }
};

export default function StationHelpPanel({ stationType, className = '' }: StationHelpPanelProps) {
  const theme = useStationTheme();
  const content = helpContent[stationType] || { tips: [] };

  return (
    <div className={`p-4 rounded-lg border ${theme.headerClass} ${className}`}>
      <div className="flex items-center mb-2">
        <InformationCircleIcon className={`h-5 w-5 mr-2 ${theme.accentClass}`} />
        <h4 className="text-sm font-semibold text-gray-900">Station Help & Guidance</h4>
      </div>
      <ul className="list-disc pl-5 space-y-1 text-sm text-gray-700">
        {content.tips.map((tip, idx) => (
          <li key={idx} className="flex items-start">
            <LightBulbIcon className={`h-4 w-4 mt-0.5 mr-2 ${theme.accentClass}`} />
            <span>{tip}</span>
          </li>
        ))}
      </ul>
      {content.notes && content.notes.length > 0 && (
        <div className="mt-3">
          <div className="flex items-center mb-1">
            <BookOpenIcon className={`h-4 w-4 mr-2 ${theme.accentClass}`} />
            <span className="text-xs font-medium text-gray-900">Notes</span>
          </div>
          <ul className="list-disc pl-5 space-y-1 text-xs text-gray-600">
            {content.notes.map((n, i) => (
              <li key={i}>{n}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
