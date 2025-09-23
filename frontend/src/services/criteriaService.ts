/**
 * criteriaService
 * Provides station/line-specific pass/fail criteria
 */

import { LineType, StationId } from '../types/stationTypes';

export type Criteria = { id: string; label: string; required: boolean };

const BASE_CRITERIA: Criteria[] = [
  { id: 'visual', label: 'Visual Inspection', required: true },
  { id: 'dimensions', label: 'Dimension Check', required: true },
  { id: 'label', label: 'Label Placement', required: true },
];

const STATION_SPECIFIC: Partial<Record<`${LineType}:${StationId}`, Criteria[]>> = {
  'LINE_1:STATION_1': [
    { id: 'el_test', label: 'Electrical Test Threshold', required: true },
  ],
  'LINE_1:STATION_2': [
    { id: 'frame_integrity', label: 'Frame Integrity', required: true },
  ],
  'LINE_1:STATION_3': [
    { id: 'jb_seal', label: 'Junction Box Seal', required: true },
  ],
  'LINE_2:STATION_4': [
    { id: 'performance_range', label: 'Performance In Range', required: true },
  ],
  'LINE_2:STATION_5': [
    { id: 'packaging_integrity', label: 'Packaging Integrity', required: true },
  ],
};

export function getCriteriaForStation(line: LineType, stationId: StationId): Criteria[] {
  const key = `${line}:${stationId}` as const;
  const specific = STATION_SPECIFIC[key] || [];
  return [...BASE_CRITERIA, ...specific];
}


