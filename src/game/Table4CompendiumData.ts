import { pickTieredWildEncounter } from './UpgradeSystem';
import { isPlainObject, safeBool, safeInt } from './storageSanitizers';
import type { CompendiumEntryState, SpecimenRarity } from './types';

export const TABLE4_COMPENDIUM_STORAGE_KEY = 'retro-pinball-baseline:compendium:table4:v1';

export type Table4SpecimenId =
  | 't4_01'
  | 't4_02'
  | 't4_03'
  | 't4_04'
  | 't4_05'
  | 't4_06'
  | 't4_07'
  | 't4_08'
  | 't4_09'
  | 't4_10'
  | 't4_11'
  | 't4_12'
  | 't4_13'
  | 't4_14'
  | 't4_15'
  | 't4_16'
  | 't4_17'
  | 't4_18'
  | 't4_19'
  | 't4_20'
  | 't4_21'
  | 't4_22'
  | 't4_23'
  | 't4_24'
  | 't4_25'
  | 't4_26'
  | 't4_27'
  | 't4_28'
  | 't4_29'
  | 't4_30';

export interface Table4SpecimenSpec {
  readonly id: Table4SpecimenId;
  readonly entryNumber: string;
  readonly name: string;
  readonly rarity: SpecimenRarity;
  readonly silhouetteColor: string;
  readonly accentColor: string;
  readonly secondaryColor: string;
  readonly variantAccentColor: string;
  /** Capture probability [Tier 1, Tier 2, Tier 3, Tier 4] after 3 hits */
  readonly captureRates: readonly [number, number, number, number];
  readonly spawnWeight: number;
  readonly flavorText: string;
}

export interface Table4CompendiumSaveData {
  entries: Record<Table4SpecimenId, CompendiumEntryState>;
}

export const TABLE4_SPECIMEN_ROSTER: readonly Table4SpecimenSpec[] = [
  {
    id: 't4_01',
    entryNumber: '#4-01',
    name: 'SPECIMEN 4-01',
    rarity: 'COMMON',
    silhouetteColor: '#12291C',
    accentColor: '#56B881',
    secondaryColor: '#3B8C5A',
    variantAccentColor: '#8ED96A',
    captureRates: [0.62, 0.78, 0.9, 1.0],
    spawnWeight: 1.35,
    flavorText: 'Table 4 Tier-0 common specimen catalog slot.',
  },
  {
    id: 't4_02',
    entryNumber: '#4-02',
    name: 'SPECIMEN 4-02',
    rarity: 'UNCOMMON',
    silhouetteColor: '#132B21',
    accentColor: '#4BA688',
    secondaryColor: '#E06C9F',
    variantAccentColor: '#7FD166',
    captureRates: [0.5, 0.68, 0.84, 1.0],
    spawnWeight: 1.0,
    flavorText: 'Table 4 Tier-1 uncommon specimen catalog slot.',
  },
  {
    id: 't4_03',
    entryNumber: '#4-03',
    name: 'SPECIMEN 4-03',
    rarity: 'RARE',
    silhouetteColor: '#10261D',
    accentColor: '#3E967E',
    secondaryColor: '#E85D75',
    variantAccentColor: '#88C95B',
    captureRates: [0.36, 0.54, 0.74, 1.0],
    spawnWeight: 0.6,
    flavorText: 'Table 4 Tier-2 rare specimen catalog slot.',
  },
  {
    id: 't4_04',
    entryNumber: '#4-04',
    name: 'SPECIMEN 4-04',
    rarity: 'COMMON',
    silhouetteColor: '#141F2E',
    accentColor: '#496DA8',
    secondaryColor: '#48C26A',
    variantAccentColor: '#66C95E',
    captureRates: [0.62, 0.78, 0.9, 1.0],
    spawnWeight: 1.3,
    flavorText: 'Table 4 Tier-0 common specimen catalog slot.',
  },
  {
    id: 't4_05',
    entryNumber: '#4-05',
    name: 'SPECIMEN 4-05',
    rarity: 'UNCOMMON',
    silhouetteColor: '#1B1C2E',
    accentColor: '#566499',
    secondaryColor: '#C95442',
    variantAccentColor: '#87B858',
    captureRates: [0.5, 0.68, 0.84, 1.0],
    spawnWeight: 0.95,
    flavorText: 'Table 4 Tier-1 uncommon specimen catalog slot.',
  },
  {
    id: 't4_06',
    entryNumber: '#4-06',
    name: 'SPECIMEN 4-06',
    rarity: 'RARE',
    silhouetteColor: '#261421',
    accentColor: '#D64550',
    secondaryColor: '#F5E8C7',
    variantAccentColor: '#91C94F',
    captureRates: [0.36, 0.54, 0.74, 1.0],
    spawnWeight: 0.6,
    flavorText: 'Table 4 Tier-2 rare specimen catalog slot.',
  },
  {
    id: 't4_07',
    entryNumber: '#4-07',
    name: 'SPECIMEN 4-07',
    rarity: 'COMMON',
    silhouetteColor: '#2B1B12',
    accentColor: '#E07A3A',
    secondaryColor: '#E8C547',
    variantAccentColor: '#E8B84B',
    captureRates: [0.64, 0.8, 0.92, 1.0],
    spawnWeight: 1.25,
    flavorText: 'Table 4 Tier-0 common specimen catalog slot.',
  },
  {
    id: 't4_08',
    entryNumber: '#4-08',
    name: 'SPECIMEN 4-08',
    rarity: 'UNCOMMON',
    silhouetteColor: '#2B1719',
    accentColor: '#D6484B',
    secondaryColor: '#F2C94C',
    variantAccentColor: '#E89B42',
    captureRates: [0.46, 0.66, 0.84, 1.0],
    spawnWeight: 0.55,
    flavorText: 'Table 4 Tier-1 uncommon specimen catalog slot.',
  },
  {
    id: 't4_09',
    entryNumber: '#4-09',
    name: 'SPECIMEN 4-09',
    rarity: 'COMMON',
    silhouetteColor: '#1E2914',
    accentColor: '#E6D05C',
    secondaryColor: '#48C26A',
    variantAccentColor: '#C7E66A',
    captureRates: [0.62, 0.78, 0.9, 1.0],
    spawnWeight: 1.3,
    flavorText: 'Table 4 Tier-0 common specimen catalog slot.',
  },
  {
    id: 't4_10',
    entryNumber: '#4-10',
    name: 'SPECIMEN 4-10',
    rarity: 'UNCOMMON',
    silhouetteColor: '#242914',
    accentColor: '#D9C44B',
    secondaryColor: '#52BA68',
    variantAccentColor: '#B8DB58',
    captureRates: [0.5, 0.68, 0.84, 1.0],
    spawnWeight: 0.95,
    flavorText: 'Table 4 Tier-1 uncommon specimen catalog slot.',
  },
  {
    id: 't4_11',
    entryNumber: '#4-11',
    name: 'SPECIMEN 4-11',
    rarity: 'RARE',
    silhouetteColor: '#212912',
    accentColor: '#C9B83E',
    secondaryColor: '#41A858',
    variantAccentColor: '#7EC95E',
    captureRates: [0.36, 0.54, 0.74, 1.0],
    spawnWeight: 0.6,
    flavorText: 'Table 4 Tier-2 rare specimen catalog slot.',
  },
  {
    id: 't4_12',
    entryNumber: '#4-12',
    name: 'SPECIMEN 4-12',
    rarity: 'COMMON',
    silhouetteColor: '#2E1E24',
    accentColor: '#F2B8C6',
    secondaryColor: '#FFE8B8',
    variantAccentColor: '#F2D45C',
    captureRates: [0.62, 0.78, 0.9, 1.0],
    spawnWeight: 1.2,
    flavorText: 'Table 4 Tier-0 common specimen catalog slot.',
  },
  {
    id: 't4_13',
    entryNumber: '#4-13',
    name: 'SPECIMEN 4-13',
    rarity: 'RARE',
    silhouetteColor: '#241F14',
    accentColor: '#C79B58',
    secondaryColor: '#48C26A',
    variantAccentColor: '#D97B48',
    captureRates: [0.36, 0.54, 0.74, 1.0],
    spawnWeight: 0.6,
    flavorText: 'Table 4 Tier-1 rare specimen catalog slot.',
  },
  {
    id: 't4_14',
    entryNumber: '#4-14',
    name: 'SPECIMEN 4-14',
    rarity: 'UNCOMMON',
    silhouetteColor: '#131D30',
    accentColor: '#3E6BC4',
    secondaryColor: '#D64B5A',
    variantAccentColor: '#48C26A',
    captureRates: [0.5, 0.68, 0.84, 1.0],
    spawnWeight: 0.95,
    flavorText: 'Table 4 Tier-0 uncommon specimen catalog slot.',
  },
  {
    id: 't4_15',
    entryNumber: '#4-15',
    name: 'SPECIMEN 4-15',
    rarity: 'COMMON',
    silhouetteColor: '#162E1A',
    accentColor: '#8ED96A',
    secondaryColor: '#3B8C5A',
    variantAccentColor: '#D9B84A',
    captureRates: [0.62, 0.78, 0.9, 1.0],
    spawnWeight: 1.25,
    flavorText: 'Table 4 Tier-0 common specimen catalog slot.',
  },
  {
    id: 't4_16',
    entryNumber: '#4-16',
    name: 'SPECIMEN 4-16',
    rarity: 'UNCOMMON',
    silhouetteColor: '#1E2B14',
    accentColor: '#C9C45B',
    secondaryColor: '#48A85A',
    variantAccentColor: '#D98E42',
    captureRates: [0.48, 0.66, 0.84, 1.0],
    spawnWeight: 0.55,
    flavorText: 'Table 4 Tier-1 uncommon specimen catalog slot.',
  },
  {
    id: 't4_17',
    entryNumber: '#4-17',
    name: 'SPECIMEN 4-17',
    rarity: 'RARE',
    silhouetteColor: '#142B1A',
    accentColor: '#7FD166',
    secondaryColor: '#E86B8B',
    variantAccentColor: '#C9A844',
    captureRates: [0.32, 0.52, 0.74, 1.0],
    spawnWeight: 0.28,
    flavorText: 'Table 4 Tier-2 rare specimen catalog slot.',
  },
  {
    id: 't4_18',
    entryNumber: '#4-18',
    name: 'SPECIMEN 4-18',
    rarity: 'RARE',
    silhouetteColor: '#182B19',
    accentColor: '#66BD5C',
    secondaryColor: '#E85B48',
    variantAccentColor: '#A870D9',
    captureRates: [0.32, 0.52, 0.74, 1.0],
    spawnWeight: 0.28,
    flavorText: 'Table 4 Tier-2 rare specimen catalog slot.',
  },
  {
    id: 't4_19',
    entryNumber: '#4-19',
    name: 'SPECIMEN 4-19',
    rarity: 'COMMON',
    silhouetteColor: '#2E1A26',
    accentColor: '#EB82A8',
    secondaryColor: '#66C95E',
    variantAccentColor: '#72D468',
    captureRates: [0.66, 0.82, 0.92, 1.0],
    spawnWeight: 1.3,
    flavorText: 'Table 4 Tier-0 common specimen catalog slot.',
  },
  {
    id: 't4_20',
    entryNumber: '#4-20',
    name: 'SPECIMEN 4-20',
    rarity: 'UNCOMMON',
    silhouetteColor: '#202E14',
    accentColor: '#A8D94A',
    secondaryColor: '#F5D142',
    variantAccentColor: '#EB78B2',
    captureRates: [0.48, 0.68, 0.84, 1.0],
    spawnWeight: 0.55,
    flavorText: 'Table 4 Tier-1 uncommon specimen catalog slot.',
  },
  {
    id: 't4_21',
    entryNumber: '#4-21',
    name: 'SPECIMEN 4-21',
    rarity: 'UNCOMMON',
    silhouetteColor: '#172436',
    accentColor: '#567CC9',
    secondaryColor: '#F5E8C7',
    variantAccentColor: '#EB78B2',
    captureRates: [0.46, 0.66, 0.84, 1.0],
    spawnWeight: 0.68,
    flavorText: 'Table 4 Tier-2 uncommon specimen catalog slot.',
  },
  {
    id: 't4_22',
    entryNumber: '#4-22',
    name: 'SPECIMEN 4-22',
    rarity: 'COMMON',
    silhouetteColor: '#262410',
    accentColor: '#F2D14C',
    secondaryColor: '#48C26A',
    variantAccentColor: '#E6A835',
    captureRates: [0.66, 0.82, 0.92, 1.0],
    spawnWeight: 1.25,
    flavorText: 'Table 4 Tier-0 common specimen catalog slot.',
  },
  {
    id: 't4_23',
    entryNumber: '#4-23',
    name: 'SPECIMEN 4-23',
    rarity: 'UNCOMMON',
    silhouetteColor: '#26220E',
    accentColor: '#F7CE38',
    secondaryColor: '#48B85A',
    variantAccentColor: '#E69A2E',
    captureRates: [0.48, 0.68, 0.84, 1.0],
    spawnWeight: 0.5,
    flavorText: 'Table 4 Tier-1 uncommon specimen catalog slot.',
  },
  {
    id: 't4_24',
    entryNumber: '#4-24',
    name: 'SPECIMEN 4-24',
    rarity: 'RARE',
    silhouetteColor: '#172E1C',
    accentColor: '#98E67A',
    secondaryColor: '#D6FFBF',
    variantAccentColor: '#F29AC6',
    captureRates: [0.22, 0.4, 0.62, 1.0],
    spawnWeight: 0.25,
    flavorText: 'Table 4 Tier-0 rare specimen catalog slot.',
  },
  {
    id: 't4_25',
    entryNumber: '#4-25',
    name: 'SPECIMEN 4-25',
    rarity: 'COMMON',
    silhouetteColor: '#192914',
    accentColor: '#88C458',
    secondaryColor: '#48A85A',
    variantAccentColor: '#56C4B2',
    captureRates: [0.62, 0.78, 0.9, 1.0],
    spawnWeight: 1.25,
    flavorText: 'Table 4 Tier-0 common specimen catalog slot.',
  },
  {
    id: 't4_26',
    entryNumber: '#4-26',
    name: 'SPECIMEN 4-26',
    rarity: 'COMMON',
    silhouetteColor: '#192B16',
    accentColor: '#72C956',
    secondaryColor: '#FFE066',
    variantAccentColor: '#78C4A8',
    captureRates: [0.66, 0.82, 0.92, 1.0],
    spawnWeight: 1.25,
    flavorText: 'Table 4 Tier-0 common specimen catalog slot.',
  },
  {
    id: 't4_27',
    entryNumber: '#4-27',
    name: 'SPECIMEN 4-27',
    rarity: 'COMMON',
    silhouetteColor: '#2E1622',
    accentColor: '#E05478',
    secondaryColor: '#52BA68',
    variantAccentColor: '#F27868',
    captureRates: [0.64, 0.8, 0.92, 1.0],
    spawnWeight: 1.2,
    flavorText: 'Table 4 Tier-0 common specimen catalog slot.',
  },
  {
    id: 't4_28',
    entryNumber: '#4-28',
    name: 'SPECIMEN 4-28',
    rarity: 'UNCOMMON',
    silhouetteColor: '#182914',
    accentColor: '#6EB848',
    secondaryColor: '#E85D75',
    variantAccentColor: '#C7C948',
    captureRates: [0.46, 0.66, 0.84, 1.0],
    spawnWeight: 0.68,
    flavorText: 'Table 4 Tier-0 uncommon specimen catalog slot.',
  },
  {
    id: 't4_29',
    entryNumber: '#4-29',
    name: 'SPECIMEN 4-29',
    rarity: 'UNCOMMON',
    silhouetteColor: '#1A2628',
    accentColor: '#D6E8E8',
    secondaryColor: '#4BA678',
    variantAccentColor: '#5C9CE0',
    captureRates: [0.5, 0.68, 0.84, 1.0],
    spawnWeight: 0.72,
    flavorText: 'Table 4 Tier-0 uncommon specimen catalog slot.',
  },
  {
    id: 't4_30',
    entryNumber: '#4-30',
    name: 'SPECIMEN 4-30',
    rarity: 'RARE',
    silhouetteColor: '#172E20',
    accentColor: '#7FD166',
    secondaryColor: '#F2A0B8',
    variantAccentColor: '#6ED9D4',
    captureRates: [0.22, 0.4, 0.62, 1.0],
    spawnWeight: 0.22,
    flavorText: 'Table 4 Tier-0 rare specimen catalog slot.',
  },
];

export const TABLE4_SPECIMEN_BY_ID: Record<Table4SpecimenId, Table4SpecimenSpec> = Object.fromEntries(TABLE4_SPECIMEN_ROSTER.map((spec) => [spec.id, spec])) as Record<Table4SpecimenId, Table4SpecimenSpec>;

function createDefaultEntry(): CompendiumEntryState {
  return {
    seen: false,
    caught: false,
    caughtCount: 0,
    variantCaught: false,
  };
}

function createDefaultSave(): Table4CompendiumSaveData {
  const entries = {} as Record<Table4SpecimenId, CompendiumEntryState>;
  for (const spec of TABLE4_SPECIMEN_ROSTER) {
    entries[spec.id] = createDefaultEntry();
  }
  return { entries };
}

export class Table4CompendiumStore {
  private data: Table4CompendiumSaveData;

  constructor() {
    this.data = this.load();
  }

  private load(): Table4CompendiumSaveData {
    const fallback = createDefaultSave();
    try {
      const raw = window.localStorage.getItem(TABLE4_COMPENDIUM_STORAGE_KEY);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw) as unknown;
      if (!isPlainObject(parsed) || !isPlainObject(parsed.entries)) return fallback;
      for (const spec of TABLE4_SPECIMEN_ROSTER) {
        if (!Object.prototype.hasOwnProperty.call(parsed.entries, spec.id)) continue;
        const src = parsed.entries[spec.id];
        if (!isPlainObject(src)) continue;
        const caughtCount = safeInt(src.caughtCount, 0, 999_999, 0);
        const caught = safeBool(src.caught, false) || caughtCount > 0;
        const seen = safeBool(src.seen, false) || caught;
        const variantCaught = safeBool(src.variantCaught, false);
        fallback.entries[spec.id] = {
          seen,
          caught,
          caughtCount: caught ? Math.max(1, caughtCount) : 0,
          variantCaught,
        };
      }
      return fallback;
    } catch {
      return fallback;
    }
  }

  private save(): void {
    try {
      window.localStorage.setItem(TABLE4_COMPENDIUM_STORAGE_KEY, JSON.stringify(this.data));
    } catch {
      // Ignore storage errors in restricted environments
    }
  }

  getEntry(id: Table4SpecimenId): CompendiumEntryState {
    return { ...this.data.entries[id] };
  }

  getStats(): { caught: number; seen: number; variants: number; total: number } {
    let caught = 0;
    let seen = 0;
    let variants = 0;
    for (const spec of TABLE4_SPECIMEN_ROSTER) {
      const e = this.data.entries[spec.id];
      if (e.seen) seen += 1;
      if (e.caught) caught += 1;
      if (e.variantCaught) variants += 1;
    }
    return { caught, seen, variants, total: TABLE4_SPECIMEN_ROSTER.length };
  }

  markSeen(id: Table4SpecimenId): void {
    const entry = this.data.entries[id];
    if (!entry.seen) {
      entry.seen = true;
      this.save();
    }
  }

  markCaught(id: Table4SpecimenId, isVariant: boolean): { isNewEntry: boolean; isNewVariant: boolean } {
    const entry = this.data.entries[id];
    if (!entry) return { isNewEntry: false, isNewVariant: false };
    const isNewEntry = !entry.caught;
    const isNewVariant = isVariant && !entry.variantCaught;
    entry.seen = true;
    entry.caught = true;
    entry.caughtCount += 1;
    if (isVariant) {
      entry.variantCaught = true;
    }
    this.save();
    return { isNewEntry, isNewVariant };
  }

  pickRandomEncounter(): Table4SpecimenSpec {
    return pickTieredWildEncounter(
      'table4',
      TABLE4_SPECIMEN_ROSTER,
      (id) => this.data.entries[id as Table4SpecimenId].caught,
    );
  }

  refreshFromStorage(): void {
    this.data = this.load();
  }

  resetAll(): void {
    this.data = createDefaultSave();
    this.save();
  }
}
