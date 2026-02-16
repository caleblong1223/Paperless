/**
 * Canonical panel family rules used across validation and mapping.
 */

export const PANEL_FAMILIES = {
  W200: '200W',
  W220: '220W',
  W220M6: '220M6',
  W330: '330W',
  W450: '450W'
};

const PANEL_TYPE_TO_FAMILY = {
  '200W': PANEL_FAMILIES.W200,
  '200WT': PANEL_FAMILIES.W200,
  'TYPE_36': PANEL_FAMILIES.W200,
  '36': PANEL_FAMILIES.W200,

  '220W': PANEL_FAMILIES.W220,
  '220WT': PANEL_FAMILIES.W220,
  'TYPE_40': PANEL_FAMILIES.W220,
  '40': PANEL_FAMILIES.W220,

  '220M6': PANEL_FAMILIES.W220M6,
  '220WM6': PANEL_FAMILIES.W220M6,
  'TYPE_72': PANEL_FAMILIES.W220M6,
  '72': PANEL_FAMILIES.W220M6,

  '330W': PANEL_FAMILIES.W330,
  '330WT': PANEL_FAMILIES.W330,
  'TYPE_60': PANEL_FAMILIES.W330,
  '60': PANEL_FAMILIES.W330,

  '450W': PANEL_FAMILIES.W450,
  '450WT': PANEL_FAMILIES.W450,
  '450BT': PANEL_FAMILIES.W450,
  'TYPE_144': PANEL_FAMILIES.W450,
  '144': PANEL_FAMILIES.W450
};

const FAMILY_TO_SPEC_KEY = {
  [PANEL_FAMILIES.W200]: '200WT',
  [PANEL_FAMILIES.W220]: '220WT',
  [PANEL_FAMILIES.W220M6]: '220M6',
  [PANEL_FAMILIES.W330]: '330WT',
  [PANEL_FAMILIES.W450]: '450WT'
};

const FAMILY_TO_PANEL_TYPE_ENUM = {
  [PANEL_FAMILIES.W200]: 'TYPE_36',
  [PANEL_FAMILIES.W220]: 'TYPE_40',
  [PANEL_FAMILIES.W220M6]: 'TYPE_72',
  [PANEL_FAMILIES.W330]: 'TYPE_60',
  [PANEL_FAMILIES.W450]: 'TYPE_144'
};

export function normalizePanelTypeToFamily(rawPanelType) {
  if (!rawPanelType) return null;
  const normalized = String(rawPanelType).trim().toUpperCase().replace(/\s+/g, '');
  return PANEL_TYPE_TO_FAMILY[normalized] || null;
}

export function getSpecKeyForFamily(panelFamily) {
  return panelFamily ? FAMILY_TO_SPEC_KEY[panelFamily] || null : null;
}

export function getSpecKeyForPanelType(rawPanelType) {
  const family = normalizePanelTypeToFamily(rawPanelType);
  return getSpecKeyForFamily(family);
}

export function mapFamilyToPanelTypeEnum(panelFamily) {
  return panelFamily ? FAMILY_TO_PANEL_TYPE_ENUM[panelFamily] || null : null;
}

export function mapPanelTypeToEnum(rawPanelType) {
  const family = normalizePanelTypeToFamily(rawPanelType);
  return mapFamilyToPanelTypeEnum(family);
}

