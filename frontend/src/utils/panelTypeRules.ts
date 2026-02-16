export type PanelFamily = '200W' | '220W' | '220M6' | '330W' | '450W';
export type PanelTypeEnum = 'TYPE_36' | 'TYPE_40' | 'TYPE_60' | 'TYPE_72' | 'TYPE_144';
export type SpecKey = '200WT' | '220WT' | '220M6' | '330WT' | '450WT';

const PANEL_TYPE_TO_FAMILY: Record<string, PanelFamily> = {
  '200W': '200W',
  '200WT': '200W',
  'TYPE_36': '200W',
  '36': '200W',

  '220W': '220W',
  '220WT': '220W',
  'TYPE_40': '220W',
  '40': '220W',

  '220M6': '220M6',
  '220WM6': '220M6',
  'TYPE_72': '220M6',
  '72': '220M6',

  '330W': '330W',
  '330WT': '330W',
  'TYPE_60': '330W',
  '60': '330W',

  '450W': '450W',
  '450WT': '450W',
  '450BT': '450W',
  'TYPE_144': '450W',
  '144': '450W'
};

const FAMILY_TO_SPEC_KEY: Record<PanelFamily, SpecKey> = {
  '200W': '200WT',
  '220W': '220WT',
  '220M6': '220M6',
  '330W': '330WT',
  '450W': '450WT'
};

const FAMILY_TO_ENUM: Record<PanelFamily, PanelTypeEnum> = {
  '200W': 'TYPE_36',
  '220W': 'TYPE_40',
  '220M6': 'TYPE_72',
  '330W': 'TYPE_60',
  '450W': 'TYPE_144'
};

export function normalizePanelTypeToFamily(rawPanelType?: string | null): PanelFamily | null {
  if (!rawPanelType) return null;
  const normalized = String(rawPanelType).trim().toUpperCase().replace(/\s+/g, '');
  return PANEL_TYPE_TO_FAMILY[normalized] || null;
}

export function getSpecKeyForFamily(panelFamily?: PanelFamily | null): SpecKey | null {
  if (!panelFamily) return null;
  return FAMILY_TO_SPEC_KEY[panelFamily] || null;
}

export function getSpecKeyForPanelType(rawPanelType?: string | null): SpecKey | null {
  const family = normalizePanelTypeToFamily(rawPanelType);
  return getSpecKeyForFamily(family);
}

export function mapFamilyToPanelTypeEnum(panelFamily?: PanelFamily | null): PanelTypeEnum | null {
  if (!panelFamily) return null;
  return FAMILY_TO_ENUM[panelFamily] || null;
}

export function mapPanelTypeToEnum(rawPanelType?: string | null): PanelTypeEnum | null {
  const family = normalizePanelTypeToFamily(rawPanelType);
  return mapFamilyToPanelTypeEnum(family);
}

