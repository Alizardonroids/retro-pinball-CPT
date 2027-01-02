import {
  getMockScenarioSpec,
  getOtIcsSiteSpec,
  type MockScenarioId,
  type OtIcsSiteId,
} from './cptConfig';

export const PALETTE = {
  // Matte Black
  BLACK: '#16181D',
  DARK: '#22252C',

  // Matte White
  WHITE: '#EDEAE0',
  MUTED: '#C8C3B6',

  // Matte Red
  RED: '#C93B3B',
  RED_DARK: '#8F2626',

  // Matte Blue
  BLUE: '#2F5DA8',
  BLUE_DARK: '#1E3E73',

  // Matte Green
  GREEN: '#3B8C5A',
  GREEN_DARK: '#265E3B',

  // Matte Ball Progression Accents (flat matte, no neon glow)
  YELLOW: '#D9B63B',
  YELLOW_DARK: '#9E8225',
  PURPLE: '#7B4AA8',
  PURPLE_DARK: '#543075',
  PINK: '#D66BA0',
} as const;

export type ThemeId = 'classic' | 'table1' | 'table2' | 'table3' | 'table4' | 'table5';

export interface TableThemePalette {
  id: ThemeId;
  outline: string;
  base: string;
  recess: string;
  panelCore: string;
  white: string;
  muted: string;
  accentPrimary: string;
  accentPrimaryDark: string;
  accentSecondary: string;
  accentSecondaryDark: string;
  danger: string;
  dangerDark: string;
  charge: string;
  chargeDark: string;
  chargeFoam: string;
  waveLine: string;
  rippleStroke: string;
}

export const TABLE_THEMES: Record<ThemeId, TableThemePalette> = {
  classic: {
    id: 'classic',
    outline: PALETTE.BLACK,
    base: PALETTE.BLACK,
    recess: PALETTE.DARK,
    panelCore: PALETTE.BLACK,
    white: PALETTE.WHITE,
    muted: PALETTE.MUTED,
    accentPrimary: PALETTE.BLUE,
    accentPrimaryDark: PALETTE.BLUE_DARK,
    accentSecondary: PALETTE.GREEN,
    accentSecondaryDark: PALETTE.GREEN_DARK,
    danger: PALETTE.RED,
    dangerDark: PALETTE.RED_DARK,
    charge: PALETTE.YELLOW,
    chargeDark: PALETTE.YELLOW_DARK,
    chargeFoam: PALETTE.WHITE,
    waveLine: '#1D2027',
    rippleStroke: '#282C36',
  },
  table1: {
    id: 'table1',
    outline: '#0A1624',
    base: '#0E2238',
    recess: '#153352',
    panelCore: '#102842',
    white: '#EDEAE0',
    muted: '#9EC5D6',
    accentPrimary: '#2A7FA8',
    accentPrimaryDark: '#1B5675',
    accentSecondary: '#4FB3BF',
    accentSecondaryDark: '#2A6F78',
    danger: '#D95D4E',
    dangerDark: '#993A30',
    charge: '#4FB3BF',
    chargeDark: '#266570',
    chargeFoam: '#EDEAE0',
    waveLine: '#1A3E61',
    rippleStroke: '#255880',
  },
  table2: {
    id: 'table2',
    outline: '#160806',
    base: '#1F0C09',
    recess: '#301410',
    panelCore: '#260F0B',
    white: '#F4EDE2',
    muted: '#D6B09E',
    accentPrimary: '#F2643B',
    accentPrimaryDark: '#A8381B',
    accentSecondary: '#FFB84D',
    accentSecondaryDark: '#A66B1A',
    danger: '#E63946',
    dangerDark: '#941B26',
    charge: '#FF9F1C',
    chargeDark: '#8F4E0E',
    chargeFoam: '#FFF2B2',
    waveLine: '#3D1812',
    rippleStroke: '#5C2318',
  },
  table3: {
    id: 'table3',
    outline: '#0B101D',
    base: '#0E172A',
    recess: '#162440',
    panelCore: '#121D34',
    white: '#F5F3E8',
    muted: '#A8B7CC',
    accentPrimary: '#F2C94C',
    accentPrimaryDark: '#A6831E',
    accentSecondary: '#3EC4D4',
    accentSecondaryDark: '#1E7482',
    danger: '#E04848',
    dangerDark: '#8F2424',
    charge: '#FFE066',
    chargeDark: '#997A1A',
    chargeFoam: '#FFF8CC',
    waveLine: '#1D2E50',
    rippleStroke: '#2B4473',
  },
  table4: {
    id: 'table4',
    outline: '#07170D',
    base: '#0D2617',
    recess: '#153B24',
    panelCore: '#102F1C',
    white: '#F4F7EE',
    muted: '#A6C7AE',
    accentPrimary: '#48C26A',
    accentPrimaryDark: '#26783E',
    accentSecondary: '#F2C94C',
    accentSecondaryDark: '#9E7D1F',
    danger: '#D94B5A',
    dangerDark: '#8F2632',
    charge: '#8CE673',
    chargeDark: '#3A822D',
    chargeFoam: '#EBFFD6',
    waveLine: '#1A4A2D',
    rippleStroke: '#286942',
  },
  table5: {
    id: 'table5',
    outline: '#0D1116',
    base: '#1B2128',
    recess: '#262E38',
    panelCore: '#202730',
    white: '#EEF3F8',
    muted: '#A5B2C0',
    accentPrimary: '#98AABF',
    accentPrimaryDark: '#5B6B7D',
    accentSecondary: '#F0A848',
    accentSecondaryDark: '#9E681E',
    danger: '#D94B4B',
    dangerDark: '#8C2626',
    charge: '#72D9E6',
    chargeDark: '#2E7D8C',
    chargeFoam: '#E6FAFF',
    waveLine: '#2E3742',
    rippleStroke: '#414D5C',
  },
};

/** Returns the active table palette, dynamically applying OT/ICS or Mock Scenario accent trims. */
export function getEffectiveTablePalette(
  theme: ThemeId,
  otSiteId?: OtIcsSiteId,
  mockScenarioId?: MockScenarioId,
): TableThemePalette {
  const base = TABLE_THEMES[theme];
  if (theme === 'table4' && mockScenarioId) {
    const scenario = getMockScenarioSpec(mockScenarioId);
    return {
      ...base,
      accentSecondary: scenario.accentColor,
      accentSecondaryDark: scenario.accentDark,
    };
  }
  if (theme !== 'table5' || !otSiteId) return base;
  const site = getOtIcsSiteSpec(otSiteId);
  return {
    ...base,
    accentPrimary: site.palette.accentPrimary,
    accentPrimaryDark: site.palette.accentPrimaryDark,
    accentSecondary: site.palette.accentSecondary,
    accentSecondaryDark: site.palette.accentSecondaryDark,
    charge: site.palette.charge,
    chargeDark: site.palette.chargeDark,
    chargeFoam: site.palette.chargeFoam,
  };
}

/** Syncs document theme dataset and browser chrome theme-color for seamless iOS top bezel matching. */
export function syncDocumentTheme(
  theme: ThemeId,
  otSiteId?: OtIcsSiteId,
  mockScenarioId?: MockScenarioId,
): void {
  if (typeof document === 'undefined') return;
  document.documentElement.dataset.theme = theme;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    if (theme === 'table5' && otSiteId) {
      meta.setAttribute('content', getOtIcsSiteSpec(otSiteId).palette.bgTop);
    } else if (theme === 'table4') {
      meta.setAttribute('content', '#0E331D');
      if (mockScenarioId) {
        document.documentElement.dataset.mockScenario = mockScenarioId;
      }
    } else {
      meta.setAttribute('content', theme === 'table1' ? '#0E2238' : '#16181D');
    }
  }
}
