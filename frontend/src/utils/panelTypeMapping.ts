/**
 * Panel Type Mapping Utility
 * Maps user-friendly panel type display values to internal database values
 */

/**
 * Maps user-friendly panel type display values to internal database values
 */
export const PANEL_TYPE_DISPLAY_TO_INTERNAL: Record<string, string> = {
  '200W': '200WT',
  '220W': '220WT',
  '220W M6': '220M6',
  '330W': '330WT',
  '450W': '450WT' // Default 450W to 450WT (could also map to 450BT if needed)
};

/**
 * Maps internal database values to display values
 */
export const PANEL_TYPE_INTERNAL_TO_DISPLAY: Record<string, string> = {
  '200WT': '200W',
  '220WT': '220W',
  '220M6': '220W M6',
  '330WT': '330W',
  '450WT': '450W',
  '450BT': '450W', // Both 450WT and 450BT display as 450W
  // Database enum and raw barcode panel type support
  'TYPE_36': '200W',
  'TYPE_40': '220W',
  'TYPE_60': '330W',
  'TYPE_72': '220W',
  'TYPE_144': '450W',
  '36': '200W',
  '40': '220W',
  '60': '330W',
  '72': '220W',
  '144': '450W'
};

/**
 * Get display value from internal value
 */
export function getDisplayValue(internalValue: string): string {
  const normalizedValue = (internalValue || '').trim().toUpperCase();
  return PANEL_TYPE_INTERNAL_TO_DISPLAY[normalizedValue] || internalValue.replace(/_/g, '');
}

/**
 * Get internal value from display value
 * For 450W panels, requires frame type to determine 450WT vs 450BT
 */
export function getInternalValue(displayValue: string, frameType?: string): string {
  // Special handling for 450W: determine 450WT vs 450BT based on frame type
  if (displayValue === '450W') {
    if (frameType === 'BLACK' || frameType === 'B') {
      return '450BT'; // Black frame → 450BT
    }
    // Default to 450WT for SILVER/WHITE frame or if frame type not specified
    return '450WT';
  }
  
  return PANEL_TYPE_DISPLAY_TO_INTERNAL[displayValue] || displayValue;
}

/**
 * Panel type options for dropdowns
 */
export const PANEL_TYPE_OPTIONS = [
  { value: '200W', label: '200W' },
  { value: '220W', label: '220W' },
  { value: '220W M6', label: '220W M6' },
  { value: '330W', label: '330W' },
  { value: '450W', label: '450W' }
];
