import { pickTieredWildEncounter } from './UpgradeSystem';
import { isPlainObject, safeBool, safeInt } from './storageSanitizers';
import type { CompendiumEntryState, SpecimenRarity } from './types';

export const TABLE2_COMPENDIUM_STORAGE_KEY = 'retro-pinball-baseline:compendium:table2:v1';

export type Table2SpecimenId =
  | 't2_01'
  | 't2_02'
  | 't2_03'
  | 't2_04'
  | 't2_05'
  | 't2_06'
  | 't2_07'
  | 't2_08'
  | 't2_09'
  | 't2_10'
  | 't2_11'
  | 't2_12'
  | 't2_13'
  | 't2_14'
  | 't2_15'
  | 't2_16'
  | 't2_17'
  | 't2_18'
  | 't2_19'
  | 't2_20'
  | 't2_21'
  | 't2_22'
  | 't2_23';

export interface Table2SpecimenSpec {
  readonly id: Table2SpecimenId;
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

export interface Table2CompendiumSaveData {
  entries: Record<Table2SpecimenId, CompendiumEntryState>;
}

export const TABLE2_SPECIMEN_ROSTER: readonly Table2SpecimenSpec[] = [
  {
    id: 't2_01',
    entryNumber: '#2-01',
    name: 'MIMIKATZ',
    rarity: 'COMMON',
    silhouetteColor: '#3B1912',
    accentColor: '#F26A2E',
    secondaryColor: '#FFD166',
    variantAccentColor: '#F4C95D',
    captureRates: [0.62, 0.78, 0.9, 1.0],
    spawnWeight: 1.35,
    flavorText: 'Credential-dumping utility emulated in identity assessments.',
  },
  {
    id: 't2_02',
    entryNumber: '#2-02',
    name: 'COBALT STRIKE',
    rarity: 'UNCOMMON',
    silhouetteColor: '#3D1412',
    accentColor: '#D93B2B',
    secondaryColor: '#FFB347',
    variantAccentColor: '#E8A838',
    captureRates: [0.5, 0.68, 0.84, 1.0],
    spawnWeight: 1.0,
    flavorText: 'Adversary-simulation beacon framework used in red-team ops.',
  },
  {
    id: 't2_03',
    entryNumber: '#2-03',
    name: 'BLOODHOUND',
    rarity: 'RARE',
    silhouetteColor: '#3A1710',
    accentColor: '#EE6C29',
    secondaryColor: '#FFE066',
    variantAccentColor: '#383B47',
    captureRates: [0.34, 0.54, 0.76, 1.0],
    spawnWeight: 0.58,
    flavorText: 'Active Directory attack-path mapper uncovering privesc chains.',
  },
  {
    id: 't2_04',
    entryNumber: '#2-04',
    name: 'IMPACKET',
    rarity: 'COMMON',
    silhouetteColor: '#3D1A16',
    accentColor: '#D65A38',
    secondaryColor: '#FF9E57',
    variantAccentColor: '#E8B84B',
    captureRates: [0.66, 0.8, 0.92, 1.0],
    spawnWeight: 1.35,
    flavorText: 'Python SMB/Kerberos toolkit for authorized lateral testing.',
  },
  {
    id: 't2_05',
    entryNumber: '#2-05',
    name: 'SLIVER C2',
    rarity: 'UNCOMMON',
    silhouetteColor: '#422B14',
    accentColor: '#F4D58D',
    secondaryColor: '#FF9F43',
    variantAccentColor: '#C5D1E8',
    captureRates: [0.48, 0.66, 0.84, 1.0],
    spawnWeight: 0.95,
    flavorText: 'Open-source cross-platform C2 framework for red-team emulation.',
  },
  {
    id: 't2_06',
    entryNumber: '#2-06',
    name: 'RESPONDER',
    rarity: 'COMMON',
    silhouetteColor: '#3E1A12',
    accentColor: '#F27430',
    secondaryColor: '#FFE8B6',
    variantAccentColor: '#E9BE4C',
    captureRates: [0.65, 0.8, 0.92, 1.0],
    spawnWeight: 1.35,
    flavorText: 'LLMNR and NBT-NS poisoner capturing internal auth hashes.',
  },
  {
    id: 't2_07',
    entryNumber: '#2-07',
    name: 'METASPLOIT',
    rarity: 'UNCOMMON',
    silhouetteColor: '#401D12',
    accentColor: '#F27F2E',
    secondaryColor: '#FFF0C2',
    variantAccentColor: '#F2C14E',
    captureRates: [0.46, 0.64, 0.82, 1.0],
    spawnWeight: 0.95,
    flavorText: 'Modular exploit framework validating patched edge surfaces.',
  },
  {
    id: 't2_08',
    entryNumber: '#2-08',
    name: 'RUBEUS',
    rarity: 'COMMON',
    silhouetteColor: '#422216',
    accentColor: '#F7E7C6',
    secondaryColor: '#FF6B2B',
    variantAccentColor: '#66B7FF',
    captureRates: [0.64, 0.78, 0.91, 1.0],
    spawnWeight: 1.3,
    flavorText: 'Kerberos interaction toolset testing ticket delegation risks.',
  },
  {
    id: 't2_09',
    entryNumber: '#2-09',
    name: 'SHARPHOUND',
    rarity: 'UNCOMMON',
    silhouetteColor: '#422014',
    accentColor: '#F5E4BE',
    secondaryColor: '#FF5722',
    variantAccentColor: '#9EAEC4',
    captureRates: [0.48, 0.66, 0.84, 1.0],
    spawnWeight: 0.95,
    flavorText: 'Directory collector mapping ACLs, groups and session paths.',
  },
  {
    id: 't2_10',
    entryNumber: '#2-10',
    name: 'FIN7 INTRUSION',
    rarity: 'RARE',
    silhouetteColor: '#401210',
    accentColor: '#E6392E',
    secondaryColor: '#FFD147',
    variantAccentColor: '#D64D9C',
    captureRates: [0.36, 0.56, 0.78, 1.0],
    spawnWeight: 0.62,
    flavorText: 'Financially motivated crew known for phishing and POS tooling.',
  },
  {
    id: 't2_11',
    entryNumber: '#2-11',
    name: 'CHISEL TUNNEL',
    rarity: 'UNCOMMON',
    silhouetteColor: '#3B2818',
    accentColor: '#C48A4E',
    secondaryColor: '#F7DFB4',
    variantAccentColor: '#E3E6F0',
    captureRates: [0.54, 0.72, 0.86, 1.0],
    spawnWeight: 0.95,
    flavorText: 'Fast TCP/UDP HTTP tunnel pivoting across segmented VLANs.',
  },
  {
    id: 't2_12',
    entryNumber: '#2-12',
    name: 'LIGOLO-NG',
    rarity: 'UNCOMMON',
    silhouetteColor: '#3E1A12',
    accentColor: '#E8612C',
    secondaryColor: '#F9D67A',
    variantAccentColor: '#D99B43',
    captureRates: [0.46, 0.65, 0.83, 1.0],
    spawnWeight: 0.9,
    flavorText: 'TUN-based pivoting relay enabling native internal routing.',
  },
  {
    id: 't2_13',
    entryNumber: '#2-13',
    name: 'CRACKMAPEXEC',
    rarity: 'RARE',
    silhouetteColor: '#45240E',
    accentColor: '#FFB830',
    secondaryColor: '#FF4E1B',
    variantAccentColor: '#E86E8A',
    captureRates: [0.3, 0.5, 0.72, 1.0],
    spawnWeight: 0.45,
    flavorText: 'Swiss-army post-exploitation scanner assessing AD hygiene.',
  },
  {
    id: 't2_14',
    entryNumber: '#2-14',
    name: 'NETEXEC',
    rarity: 'COMMON',
    silhouetteColor: '#1E2A33',
    accentColor: '#36586B',
    secondaryColor: '#FF7B29',
    variantAccentColor: '#A64D2B',
    captureRates: [0.62, 0.78, 0.9, 1.0],
    spawnWeight: 1.25,
    flavorText: 'Modern network service validation suite for AD assessments.',
  },
  {
    id: 't2_15',
    entryNumber: '#2-15',
    name: 'KERBRUTE',
    rarity: 'UNCOMMON',
    silhouetteColor: '#1D2936',
    accentColor: '#2F5266',
    secondaryColor: '#FF8C24',
    variantAccentColor: '#9E3E26',
    captureRates: [0.48, 0.66, 0.84, 1.0],
    spawnWeight: 0.65,
    flavorText: 'Pre-auth Kerberos enumerator testing account lockout controls.',
  },
  {
    id: 't2_16',
    entryNumber: '#2-16',
    name: 'SEATBELT',
    rarity: 'RARE',
    silhouetteColor: '#19222E',
    accentColor: '#2A475C',
    secondaryColor: '#FF5A1F',
    variantAccentColor: '#8F3322',
    captureRates: [0.32, 0.52, 0.74, 1.0],
    spawnWeight: 0.3,
    flavorText: 'C# host-survey utility auditing local misconfigurations.',
  },
  {
    id: 't2_17',
    entryNumber: '#2-17',
    name: 'CERTIFY',
    rarity: 'COMMON',
    silhouetteColor: '#3D1410',
    accentColor: '#E64B2E',
    secondaryColor: '#FFD147',
    variantAccentColor: '#C7CCD6',
    captureRates: [0.62, 0.78, 0.9, 1.0],
    spawnWeight: 1.15,
    flavorText: 'AD CS template auditor identifying ESC1-ESC8 abuse paths.',
  },
  {
    id: 't2_18',
    entryNumber: '#2-18',
    name: 'EVIL-WINRM',
    rarity: 'RARE',
    silhouetteColor: '#3A1412',
    accentColor: '#D94426',
    secondaryColor: '#FFB830',
    variantAccentColor: '#B862A8',
    captureRates: [0.34, 0.54, 0.76, 1.0],
    spawnWeight: 0.38,
    flavorText: 'Remote WinRM shell testing pass-the-hash lateral exposure.',
  },
  {
    id: 't2_19',
    entryNumber: '#2-19',
    name: 'HAVOC C2',
    rarity: 'COMMON',
    silhouetteColor: '#1A1618',
    accentColor: '#2B2529',
    secondaryColor: '#E6532E',
    variantAccentColor: '#2E4C73',
    captureRates: [0.6, 0.76, 0.88, 1.0],
    spawnWeight: 1.2,
    flavorText: 'Malleable post-exploitation C2 framework with Demon agents.',
  },
  {
    id: 't2_20',
    entryNumber: '#2-20',
    name: 'MYTHIC C2',
    rarity: 'RARE',
    silhouetteColor: '#181417',
    accentColor: '#241F24',
    secondaryColor: '#FF451A',
    variantAccentColor: '#2A4369',
    captureRates: [0.34, 0.54, 0.75, 1.0],
    spawnWeight: 0.35,
    flavorText: 'Collaborative red-team orchestration platform with custom agents.',
  },
  {
    id: 't2_21',
    entryNumber: '#2-21',
    name: 'BRUTE RATEL',
    rarity: 'COMMON',
    silhouetteColor: '#40181A',
    accentColor: '#E85D66',
    secondaryColor: '#FFD166',
    variantAccentColor: '#E8A838',
    captureRates: [0.64, 0.8, 0.92, 1.0],
    spawnWeight: 1.2,
    flavorText: 'Adversary-emulation C4 kit exercising EDR detection depth.',
  },
  {
    id: 't2_22',
    entryNumber: '#2-22',
    name: 'APT28 FANCY BEAR',
    rarity: 'RARE',
    silhouetteColor: '#361E16',
    accentColor: '#A85538',
    secondaryColor: '#FFD166',
    variantAccentColor: '#C47B46',
    captureRates: [0.22, 0.4, 0.62, 1.0],
    spawnWeight: 0.22,
    flavorText: 'State espionage operator exploiting edge routers and creds.',
  },
  {
    id: 't2_23',
    entryNumber: '#2-23',
    name: 'SCATTERED SPIDER',
    rarity: 'COMMON',
    silhouetteColor: '#3B1E12',
    accentColor: '#EB7832',
    secondaryColor: '#FFE066',
    variantAccentColor: '#EB5E78',
    captureRates: [0.62, 0.78, 0.9, 1.0],
    spawnWeight: 1.2,
    flavorText: 'Identity-focused intrusion crew bypassing MFA and cloud SSO.',
  },
];

export const TABLE2_SPECIMEN_BY_ID: Record<Table2SpecimenId, Table2SpecimenSpec> = Object.fromEntries(TABLE2_SPECIMEN_ROSTER.map((spec) => [spec.id, spec])) as Record<Table2SpecimenId, Table2SpecimenSpec>;

function createDefaultEntry(): CompendiumEntryState {
  return {
    seen: false,
    caught: false,
    caughtCount: 0,
    variantCaught: false,
  };
}

function createDefaultSave(): Table2CompendiumSaveData {
  const entries = {} as Record<Table2SpecimenId, CompendiumEntryState>;
  for (const spec of TABLE2_SPECIMEN_ROSTER) {
    entries[spec.id] = createDefaultEntry();
  }
  return { entries };
}

export class Table2CompendiumStore {
  private data: Table2CompendiumSaveData;

  constructor() {
    this.data = this.load();
  }

  private load(): Table2CompendiumSaveData {
    const fallback = createDefaultSave();
    try {
      const raw = window.localStorage.getItem(TABLE2_COMPENDIUM_STORAGE_KEY);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw) as unknown;
      if (!isPlainObject(parsed) || !isPlainObject(parsed.entries)) return fallback;
      for (const spec of TABLE2_SPECIMEN_ROSTER) {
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
      window.localStorage.setItem(TABLE2_COMPENDIUM_STORAGE_KEY, JSON.stringify(this.data));
    } catch {
      // Ignore storage errors in restricted environments
    }
  }

  getEntry(id: Table2SpecimenId): CompendiumEntryState {
    return { ...this.data.entries[id] };
  }

  getStats(): { caught: number; seen: number; variants: number; total: number } {
    let caught = 0;
    let seen = 0;
    let variants = 0;
    for (const spec of TABLE2_SPECIMEN_ROSTER) {
      const e = this.data.entries[spec.id];
      if (e.seen) seen += 1;
      if (e.caught) caught += 1;
      if (e.variantCaught) variants += 1;
    }
    return { caught, seen, variants, total: TABLE2_SPECIMEN_ROSTER.length };
  }

  markSeen(id: Table2SpecimenId): void {
    const entry = this.data.entries[id];
    if (!entry.seen) {
      entry.seen = true;
      this.save();
    }
  }

  markCaught(id: Table2SpecimenId, isVariant: boolean): { isNewEntry: boolean; isNewVariant: boolean } {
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

  pickRandomEncounter(): Table2SpecimenSpec {
    return pickTieredWildEncounter(
      'table2',
      TABLE2_SPECIMEN_ROSTER,
      (id) => this.data.entries[id as Table2SpecimenId].caught,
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
