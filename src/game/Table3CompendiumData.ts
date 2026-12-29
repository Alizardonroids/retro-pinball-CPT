import { pickTieredWildEncounter } from './UpgradeSystem';
import { isPlainObject, safeBool, safeInt } from './storageSanitizers';
import type { CompendiumEntryState, SpecimenRarity } from './types';

export const TABLE3_COMPENDIUM_STORAGE_KEY = 'retro-pinball-baseline:compendium:table3:v1';

export type Table3SpecimenId =
  | 't3_01'
  | 't3_02'
  | 't3_03'
  | 't3_04'
  | 't3_05'
  | 't3_06'
  | 't3_07'
  | 't3_08'
  | 't3_09'
  | 't3_10'
  | 't3_11'
  | 't3_12'
  | 't3_13'
  | 't3_14'
  | 't3_15'
  | 't3_16'
  | 't3_17'
  | 't3_18'
  | 't3_19'
  | 't3_20'
  | 't3_21'
  | 't3_22'
  | 't3_23'
  | 't3_24'
  | 't3_25';

export interface Table3SpecimenSpec {
  readonly id: Table3SpecimenId;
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

export interface Table3CompendiumSaveData {
  entries: Record<Table3SpecimenId, CompendiumEntryState>;
}

export const TABLE3_SPECIMEN_ROSTER: readonly Table3SpecimenSpec[] = [
  {
    id: 't3_01',
    entryNumber: '#3-01',
    name: 'LOCKBIT 3.0',
    rarity: 'COMMON',
    silhouetteColor: '#232012',
    accentColor: '#F5C93B',
    secondaryColor: '#FFF08A',
    variantAccentColor: '#E89B2D',
    captureRates: [0.62, 0.78, 0.9, 1.0],
    spawnWeight: 1.35,
    flavorText: 'Double-extortion ransomware deleting shadows and spreading fast.',
  },
  {
    id: 't3_02',
    entryNumber: '#3-02',
    name: 'BLACKCAT ALPHV',
    rarity: 'RARE',
    silhouetteColor: '#2B1F10',
    accentColor: '#E88A25',
    secondaryColor: '#FFE066',
    variantAccentColor: '#D96B27',
    captureRates: [0.36, 0.54, 0.74, 1.0],
    spawnWeight: 0.6,
    flavorText: 'Rust-built cross-platform ransomware targeting ESXi and AD.',
  },
  {
    id: 't3_03',
    entryNumber: '#3-03',
    name: 'CONTI LOCKER',
    rarity: 'COMMON',
    silhouetteColor: '#19222E',
    accentColor: '#9BB0C9',
    secondaryColor: '#5CE1E6',
    variantAccentColor: '#D9C26A',
    captureRates: [0.62, 0.78, 0.9, 1.0],
    spawnWeight: 1.3,
    flavorText: 'High-speed multi-threaded locker following rapid lateral spread.',
  },
  {
    id: 't3_04',
    entryNumber: '#3-04',
    name: 'REDLINE STEALER',
    rarity: 'UNCOMMON',
    silhouetteColor: '#18212E',
    accentColor: '#859CB8',
    secondaryColor: '#6CF0F5',
    variantAccentColor: '#C9B35B',
    captureRates: [0.5, 0.68, 0.84, 1.0],
    spawnWeight: 0.95,
    flavorText: 'Infostealer harvesting browser cookies, creds and crypto wallets.',
  },
  {
    id: 't3_05',
    entryNumber: '#3-05',
    name: 'LUMMA STEALER',
    rarity: 'COMMON',
    silhouetteColor: '#2B1518',
    accentColor: '#D93B3B',
    secondaryColor: '#FFE27A',
    variantAccentColor: '#2F6CD9',
    captureRates: [0.62, 0.78, 0.9, 1.0],
    spawnWeight: 1.3,
    flavorText: 'MaaS credential stealer delivered through fake update lures.',
  },
  {
    id: 't3_06',
    entryNumber: '#3-06',
    name: 'EMOTET LOADER',
    rarity: 'UNCOMMON',
    silhouetteColor: '#26171C',
    accentColor: '#EDEAE0',
    secondaryColor: '#5CE1E6',
    variantAccentColor: '#3A7AE8',
    captureRates: [0.5, 0.68, 0.84, 1.0],
    spawnWeight: 0.95,
    flavorText: 'Modular email-borne broker deploying follow-on ransomware.',
  },
  {
    id: 't3_07',
    entryNumber: '#3-07',
    name: 'QAKBOT',
    rarity: 'RARE',
    silhouetteColor: '#292310',
    accentColor: '#F2C94C',
    secondaryColor: '#5CE1E6',
    variantAccentColor: '#E8832E',
    captureRates: [0.36, 0.54, 0.74, 1.0],
    spawnWeight: 0.6,
    flavorText: 'Thread-hijacking loader acting as an initial-access broker.',
  },
  {
    id: 't3_08',
    entryNumber: '#3-08',
    name: 'CL0P RANSOMWARE',
    rarity: 'UNCOMMON',
    silhouetteColor: '#2E2318',
    accentColor: '#C48A4E',
    secondaryColor: '#F7DFB4',
    variantAccentColor: '#E3E6F0',
    captureRates: [0.54, 0.72, 0.86, 1.0],
    spawnWeight: 0.95,
    flavorText: 'Zero-day file-transfer extortion group skipping encryption.',
  },
  {
    id: 't3_09',
    entryNumber: '#3-09',
    name: 'AKIRA LOCKER',
    rarity: 'RARE',
    silhouetteColor: '#292410',
    accentColor: '#F7D94C',
    secondaryColor: '#FFF7B8',
    variantAccentColor: '#A8D94A',
    captureRates: [0.36, 0.54, 0.74, 1.0],
    spawnWeight: 0.6,
    flavorText: 'VPN-entry ransomware encrypting Windows and Linux hosts.',
  },
  {
    id: 't3_10',
    entryNumber: '#3-10',
    name: 'PLAY RANSOMWARE',
    rarity: 'RARE',
    silhouetteColor: '#241E0D',
    accentColor: '#F7C931',
    secondaryColor: '#72F2FA',
    variantAccentColor: '#E69F24',
    captureRates: [0.22, 0.4, 0.62, 1.0],
    spawnWeight: 0.25,
    flavorText: 'Intermittent-encryption locker exploiting exposed edge services.',
  },
  {
    id: 't3_11',
    entryNumber: '#3-11',
    name: 'BLACK BASTA',
    rarity: 'COMMON',
    silhouetteColor: '#132033',
    accentColor: '#3B6CB8',
    secondaryColor: '#FFE066',
    variantAccentColor: '#48B8A6',
    captureRates: [0.62, 0.78, 0.9, 1.0],
    spawnWeight: 1.2,
    flavorText: 'Rapid ransomware operator disabling EDR before detonation.',
  },
  {
    id: 't3_12',
    entryNumber: '#3-12',
    name: 'RYUK LOCKER',
    rarity: 'UNCOMMON',
    silhouetteColor: '#122238',
    accentColor: '#4A82D9',
    secondaryColor: '#FFF08A',
    variantAccentColor: '#6E5CE6',
    captureRates: [0.48, 0.66, 0.84, 1.0],
    spawnWeight: 0.55,
    flavorText: 'Enterprise locker historically staged by TrickBot and Emotet.',
  },
  {
    id: 't3_13',
    entryNumber: '#3-13',
    name: 'REVIL SODINOKIBI',
    rarity: 'COMMON',
    silhouetteColor: '#262412',
    accentColor: '#FAF082',
    secondaryColor: '#FFE066',
    variantAccentColor: '#F2C94C',
    captureRates: [0.66, 0.82, 0.92, 1.0],
    spawnWeight: 1.3,
    flavorText: 'Supply-chain RaaS locker notorious for MSP-wide impact.',
  },
  {
    id: 't3_14',
    entryNumber: '#3-14',
    name: 'VIDAR STEALER',
    rarity: 'COMMON',
    silhouetteColor: '#22212E',
    accentColor: '#F5E7B2',
    secondaryColor: '#5CE1E6',
    variantAccentColor: '#E89AC7',
    captureRates: [0.62, 0.78, 0.9, 1.0],
    spawnWeight: 1.25,
    flavorText: 'C++ infostealer pulling dead-drop C2 configs from social feeds.',
  },
  {
    id: 't3_15',
    entryNumber: '#3-15',
    name: 'RACCOON STEALER',
    rarity: 'UNCOMMON',
    silhouetteColor: '#2B1B24',
    accentColor: '#EB8BB0',
    secondaryColor: '#6CF0F5',
    variantAccentColor: '#D67CE0',
    captureRates: [0.5, 0.68, 0.84, 1.0],
    spawnWeight: 0.95,
    flavorText: 'Commodity credential stealer feeding initial-access markets.',
  },
  {
    id: 't3_16',
    entryNumber: '#3-16',
    name: 'ICEDID LOADER',
    rarity: 'RARE',
    silhouetteColor: '#292210',
    accentColor: '#F4C944',
    secondaryColor: '#FF5E5E',
    variantAccentColor: '#D98AE6',
    captureRates: [0.36, 0.54, 0.74, 1.0],
    spawnWeight: 0.6,
    flavorText: 'Steganographic loader opening footholds for human-operated ops.',
  },
  {
    id: 't3_17',
    entryNumber: '#3-17',
    name: 'BUMBLEBEE',
    rarity: 'COMMON',
    silhouetteColor: '#262010',
    accentColor: '#F5CE42',
    secondaryColor: '#5CE1E6',
    variantAccentColor: '#FFE87A',
    captureRates: [0.6, 0.76, 0.88, 1.0],
    spawnWeight: 1.15,
    flavorText: 'Sophisticated ISO/LNK loader replacing legacy broker malware.',
  },
  {
    id: 't3_18',
    entryNumber: '#3-18',
    name: 'PIKABOUT',
    rarity: 'RARE',
    silhouetteColor: '#262010',
    accentColor: '#F2C94C',
    secondaryColor: '#8B72E6',
    variantAccentColor: '#E6912E',
    captureRates: [0.22, 0.4, 0.62, 1.0],
    spawnWeight: 0.22,
    flavorText: 'Anti-analysis loader deploying stealthy Cobalt Strike beacons.',
  },
  {
    id: 't3_19',
    entryNumber: '#3-19',
    name: 'DARKGATE',
    rarity: 'COMMON',
    silhouetteColor: '#162133',
    accentColor: '#4D9CE8',
    secondaryColor: '#FFE066',
    variantAccentColor: '#F2C94C',
    captureRates: [0.64, 0.8, 0.92, 1.0],
    spawnWeight: 1.25,
    flavorText: 'AutoIt-wrapped loader bundling HVNC and credential theft.',
  },
  {
    id: 't3_20',
    entryNumber: '#3-20',
    name: 'TRICKBOT',
    rarity: 'UNCOMMON',
    silhouetteColor: '#151D2B',
    accentColor: '#3A82CC',
    secondaryColor: '#FFD94A',
    variantAccentColor: '#E8B838',
    captureRates: [0.48, 0.66, 0.84, 1.0],
    spawnWeight: 0.6,
    flavorText: 'Modular banking trojan turned enterprise ransomware broker.',
  },
  {
    id: 't3_21',
    entryNumber: '#3-21',
    name: 'ASYNC RAT',
    rarity: 'RARE',
    silhouetteColor: '#131824',
    accentColor: '#2A4E7A',
    secondaryColor: '#FFE066',
    variantAccentColor: '#E8B838',
    captureRates: [0.28, 0.48, 0.7, 1.0],
    spawnWeight: 0.28,
    flavorText: 'Open-source remote access trojan abused in triage incidents.',
  },
  {
    id: 't3_22',
    entryNumber: '#3-22',
    name: 'AGENT TESLA',
    rarity: 'COMMON',
    silhouetteColor: '#1D2936',
    accentColor: '#DCEBF5',
    secondaryColor: '#72D9E6',
    variantAccentColor: '#F29EC2',
    captureRates: [0.64, 0.8, 0.92, 1.0],
    spawnWeight: 1.2,
    flavorText: '.NET spyware exfiltrating keystrokes via SMTP, FTP and Telegram.',
  },
  {
    id: 't3_23',
    entryNumber: '#3-23',
    name: 'ROYAL LOCKER',
    rarity: 'RARE',
    silhouetteColor: '#17202E',
    accentColor: '#8CA2BD',
    secondaryColor: '#FFE066',
    variantAccentColor: '#6E99CC',
    captureRates: [0.28, 0.48, 0.7, 1.0],
    spawnWeight: 0.25,
    flavorText: 'Callback-phishing ransomware using partial file encryption.',
  },
  {
    id: 't3_24',
    entryNumber: '#3-24',
    name: 'LAZARUS GROUP',
    rarity: 'RARE',
    silhouetteColor: '#241F0E',
    accentColor: '#F2C438',
    secondaryColor: '#5CE1E6',
    variantAccentColor: '#E6912E',
    captureRates: [0.28, 0.46, 0.68, 1.0],
    spawnWeight: 0.25,
    flavorText: 'Destructive threat group behind supply-chain trojans and wipers.',
  },
  {
    id: 't3_25',
    entryNumber: '#3-25',
    name: 'SCATTERED SPIDER',
    rarity: 'UNCOMMON',
    silhouetteColor: '#2A1818',
    accentColor: '#EB6832',
    secondaryColor: '#7CE8FF',
    variantAccentColor: '#E04868',
    captureRates: [0.44, 0.64, 0.82, 1.0],
    spawnWeight: 0.7,
    flavorText: 'Social-engineering crew triggering rapid hypervisor extortion.',
  },
];

export const TABLE3_SPECIMEN_BY_ID: Record<Table3SpecimenId, Table3SpecimenSpec> = Object.fromEntries(TABLE3_SPECIMEN_ROSTER.map((spec) => [spec.id, spec])) as Record<Table3SpecimenId, Table3SpecimenSpec>;

function createDefaultEntry(): CompendiumEntryState {
  return {
    seen: false,
    caught: false,
    caughtCount: 0,
    variantCaught: false,
  };
}

function createDefaultSave(): Table3CompendiumSaveData {
  const entries = {} as Record<Table3SpecimenId, CompendiumEntryState>;
  for (const spec of TABLE3_SPECIMEN_ROSTER) {
    entries[spec.id] = createDefaultEntry();
  }
  return { entries };
}

export class Table3CompendiumStore {
  private data: Table3CompendiumSaveData;

  constructor() {
    this.data = this.load();
  }

  private load(): Table3CompendiumSaveData {
    const fallback = createDefaultSave();
    try {
      const raw = window.localStorage.getItem(TABLE3_COMPENDIUM_STORAGE_KEY);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw) as unknown;
      if (!isPlainObject(parsed) || !isPlainObject(parsed.entries)) return fallback;
      for (const spec of TABLE3_SPECIMEN_ROSTER) {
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
      window.localStorage.setItem(TABLE3_COMPENDIUM_STORAGE_KEY, JSON.stringify(this.data));
    } catch {
      // Ignore storage errors in restricted environments
    }
  }

  getEntry(id: Table3SpecimenId): CompendiumEntryState {
    return { ...this.data.entries[id] };
  }

  getStats(): { caught: number; seen: number; variants: number; total: number } {
    let caught = 0;
    let seen = 0;
    let variants = 0;
    for (const spec of TABLE3_SPECIMEN_ROSTER) {
      const e = this.data.entries[spec.id];
      if (e.seen) seen += 1;
      if (e.caught) caught += 1;
      if (e.variantCaught) variants += 1;
    }
    return { caught, seen, variants, total: TABLE3_SPECIMEN_ROSTER.length };
  }

  markSeen(id: Table3SpecimenId): void {
    const entry = this.data.entries[id];
    if (!entry.seen) {
      entry.seen = true;
      this.save();
    }
  }

  markCaught(id: Table3SpecimenId, isVariant: boolean): { isNewEntry: boolean; isNewVariant: boolean } {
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

  pickRandomEncounter(): Table3SpecimenSpec {
    return pickTieredWildEncounter(
      'table3',
      TABLE3_SPECIMEN_ROSTER,
      (id) => this.data.entries[id as Table3SpecimenId].caught,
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
