import { pickTieredWildEncounter } from './UpgradeSystem';
import { isPlainObject, safeBool, safeInt } from './storageSanitizers';
import type { CompendiumEntryState, SpecimenRarity } from './types';

export const TABLE5_COMPENDIUM_STORAGE_KEY = 'retro-pinball-baseline:compendium:table5:v1';

export type Table5SpecimenId =
  | 't5_01'
  | 't5_02'
  | 't5_03'
  | 't5_04'
  | 't5_05'
  | 't5_06'
  | 't5_07'
  | 't5_08'
  | 't5_09'
  | 't5_10'
  | 't5_11'
  | 't5_12'
  | 't5_13'
  | 't5_14'
  | 't5_15'
  | 't5_16'
  | 't5_17'
  | 't5_18'
  | 't5_19'
  | 't5_20'
  | 't5_21'
  | 't5_22'
  | 't5_23'
  | 't5_24'
  | 't5_25'
  | 't5_26'
  | 't5_27'
  | 't5_28'
  | 't5_29'
  | 't5_30'
  | 't5_31'
  | 't5_32';

export interface Table5SpecimenSpec {
  readonly id: Table5SpecimenId;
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

export interface Table5CompendiumSaveData {
  entries: Record<Table5SpecimenId, CompendiumEntryState>;
}

export const TABLE5_SPECIMEN_ROSTER: readonly Table5SpecimenSpec[] = [
  {
    id: 't5_01',
    entryNumber: '#5-01',
    name: 'STUXNET',
    rarity: 'COMMON',
    silhouetteColor: '#19222E',
    accentColor: '#9BB0C9',
    secondaryColor: '#D8E4F2',
    variantAccentColor: '#D9C26A',
    captureRates: [0.62, 0.78, 0.9, 1.0],
    spawnWeight: 1.3,
    flavorText: 'ICS worm altering PLC centrifuge logic while spoofing telemetry.',
  },
  {
    id: 't5_02',
    entryNumber: '#5-02',
    name: 'TRITON TRISIS',
    rarity: 'UNCOMMON',
    silhouetteColor: '#17202C',
    accentColor: '#869DB8',
    secondaryColor: '#C7D8EB',
    variantAccentColor: '#C9B35B',
    captureRates: [0.5, 0.68, 0.84, 1.0],
    spawnWeight: 0.95,
    flavorText: 'Malware targeting industrial Safety Instrumented Systems (SIS).',
  },
  {
    id: 't5_03',
    entryNumber: '#5-03',
    name: 'INDUSTROYER',
    rarity: 'COMMON',
    silhouetteColor: '#222126',
    accentColor: '#8A8680',
    secondaryColor: '#B5B0A8',
    variantAccentColor: '#B8BA66',
    captureRates: [0.58, 0.74, 0.88, 1.0],
    spawnWeight: 1.15,
    flavorText: 'Grid malware speaking native substation control protocols.',
  },
  {
    id: 't5_04',
    entryNumber: '#5-04',
    name: 'INDUSTROYER2',
    rarity: 'UNCOMMON',
    silhouetteColor: '#172916',
    accentColor: '#66BF4E',
    secondaryColor: '#E3EDF7',
    variantAccentColor: '#88C95B',
    captureRates: [0.46, 0.66, 0.84, 1.0],
    spawnWeight: 0.8,
    flavorText: 'Streamlined IEC-104 substation breaker-tripping payload.',
  },
  {
    id: 't5_05',
    entryNumber: '#5-05',
    name: 'PIPEDREAM',
    rarity: 'COMMON',
    silhouetteColor: '#182428',
    accentColor: '#56787D',
    secondaryColor: '#9BB0B8',
    variantAccentColor: '#D9B848',
    captureRates: [0.64, 0.8, 0.92, 1.0],
    spawnWeight: 1.2,
    flavorText: 'Modular OT framework built to manipulate PLCs and OPC UA.',
  },
  {
    id: 't5_06',
    entryNumber: '#5-06',
    name: 'INCONTROLLER',
    rarity: 'UNCOMMON',
    silhouetteColor: '#241B26',
    accentColor: '#A88296',
    secondaryColor: '#B8C4D4',
    variantAccentColor: '#D9B64A',
    captureRates: [0.5, 0.68, 0.84, 1.0],
    spawnWeight: 0.95,
    flavorText: 'Industrial attack suite targeting CODESYS and Modbus devices.',
  },
  {
    id: 't5_07',
    entryNumber: '#5-07',
    name: 'SANDWORM APT44',
    rarity: 'RARE',
    silhouetteColor: '#171E29',
    accentColor: '#8EA2B8',
    secondaryColor: '#E3EDF7',
    variantAccentColor: '#E6C245',
    captureRates: [0.36, 0.54, 0.74, 1.0],
    spawnWeight: 0.6,
    flavorText: 'Disruptive threat actor behind ICS/OT grid sabotage and wipers.',
  },
  {
    id: 't5_08',
    entryNumber: '#5-08',
    name: 'BLACKENERGY 3',
    rarity: 'RARE',
    silhouetteColor: '#2E1315',
    accentColor: '#D63E3E',
    secondaryColor: '#D9E4F0',
    variantAccentColor: '#6CC452',
    captureRates: [0.36, 0.54, 0.74, 1.0],
    spawnWeight: 0.6,
    flavorText: 'HMI intrusion suite paired with KillDisk grid wipers.',
  },
  {
    id: 't5_09',
    entryNumber: '#5-09',
    name: 'FROSTYGOOP',
    rarity: 'RARE',
    silhouetteColor: '#1A222E',
    accentColor: '#B5C5D9',
    secondaryColor: '#D94B4B',
    variantAccentColor: '#B8A85C',
    captureRates: [0.36, 0.54, 0.74, 1.0],
    spawnWeight: 0.6,
    flavorText: 'Modbus TCP malware disrupting municipal OT controllers.',
  },
  {
    id: 't5_10',
    entryNumber: '#5-10',
    name: 'HAVEX RAT',
    rarity: 'COMMON',
    silhouetteColor: '#192236',
    accentColor: '#5B76A8',
    secondaryColor: '#D94B4B',
    variantAccentColor: '#E8B838',
    captureRates: [0.6, 0.76, 0.88, 1.0],
    spawnWeight: 1.15,
    flavorText: 'Supply-chain trojan enumerating ICS OPC industrial servers.',
  },
  {
    id: 't5_11',
    entryNumber: '#5-11',
    name: 'CRASHOVERRIDE',
    rarity: 'UNCOMMON',
    silhouetteColor: '#211E26',
    accentColor: '#E6C86E',
    secondaryColor: '#3B4252',
    variantAccentColor: '#C96E9E',
    captureRates: [0.5, 0.68, 0.84, 1.0],
    spawnWeight: 0.95,
    flavorText: 'Automated substation framework capable of multi-protocol trips.',
  },
  {
    id: 't5_12',
    entryNumber: '#5-12',
    name: 'EKANS SNAKE',
    rarity: 'COMMON',
    silhouetteColor: '#1B222B',
    accentColor: '#A8B8C9',
    secondaryColor: '#485669',
    variantAccentColor: '#D4A857',
    captureRates: [0.62, 0.78, 0.9, 1.0],
    spawnWeight: 1.35,
    flavorText: 'ICS-aware ransomware terminating industrial control processes.',
  },
  {
    id: 't5_13',
    entryNumber: '#5-13',
    name: 'KILLDISK WIPER',
    rarity: 'UNCOMMON',
    silhouetteColor: '#1A1F28',
    accentColor: '#A4B2C2',
    secondaryColor: '#566375',
    variantAccentColor: '#5EB8A6',
    captureRates: [0.48, 0.66, 0.84, 1.0],
    spawnWeight: 0.55,
    flavorText: 'Destructive MBR wiper delaying operator station recovery.',
  },
  {
    id: 't5_14',
    entryNumber: '#5-14',
    name: 'ACIDRAIN',
    rarity: 'RARE',
    silhouetteColor: '#171D26',
    accentColor: '#C2D0E0',
    secondaryColor: '#364152',
    variantAccentColor: '#5EB8A6',
    captureRates: [0.36, 0.54, 0.74, 1.0],
    spawnWeight: 0.6,
    flavorText: 'Modem and router firmware wiper knocking out remote telemetry.',
  },
  {
    id: 't5_15',
    entryNumber: '#5-15',
    name: 'ACIDPOUR',
    rarity: 'COMMON',
    silhouetteColor: '#132033',
    accentColor: '#4D82B8',
    secondaryColor: '#D8E4F2',
    variantAccentColor: '#D9C257',
    captureRates: [0.58, 0.74, 0.88, 1.0],
    spawnWeight: 1.2,
    flavorText: 'x86 Linux wiper targeting industrial gateways and appliances.',
  },
  {
    id: 't5_16',
    entryNumber: '#5-16',
    name: 'CADDYWIPER',
    rarity: 'UNCOMMON',
    silhouetteColor: '#142236',
    accentColor: '#4D82B8',
    secondaryColor: '#DAE6F2',
    variantAccentColor: '#D9C257',
    captureRates: [0.44, 0.64, 0.82, 1.0],
    spawnWeight: 0.5,
    flavorText: 'Lightweight wiper erasing operator HMIs and partitions.',
  },
  {
    id: 't5_17',
    entryNumber: '#5-17',
    name: 'HERMETICWIPER',
    rarity: 'RARE',
    silhouetteColor: '#142236',
    accentColor: '#4D82B8',
    secondaryColor: '#E3EDF7',
    variantAccentColor: '#D9C257',
    captureRates: [0.32, 0.5, 0.7, 1.0],
    spawnWeight: 0.5,
    flavorText: 'Signed-driver wiper corrupting engineering workstation disks.',
  },
  {
    id: 't5_18',
    entryNumber: '#5-18',
    name: 'COSMICENERGY',
    rarity: 'RARE',
    silhouetteColor: '#1A1F26',
    accentColor: '#A8B0B8',
    secondaryColor: '#D94B4B',
    variantAccentColor: '#62B89A',
    captureRates: [0.22, 0.4, 0.62, 1.0],
    spawnWeight: 0.24,
    flavorText: 'Electric-utility disruption toolkit issuing remote IEC-104 cmds.',
  },
  {
    id: 't5_19',
    entryNumber: '#5-19',
    name: 'PLC ROOTKIT',
    rarity: 'RARE',
    silhouetteColor: '#262314',
    accentColor: '#F5E69A',
    secondaryColor: '#72D9E6',
    variantAccentColor: '#F26B6B',
    captureRates: [0.22, 0.4, 0.62, 1.0],
    spawnWeight: 0.25,
    flavorText: 'Tampered ladder logic reporting fake green status to HMIs.',
  },
  {
    id: 't5_20',
    entryNumber: '#5-20',
    name: 'MODBUS SPOOFER',
    rarity: 'COMMON',
    silhouetteColor: '#142236',
    accentColor: '#4DA6E0',
    secondaryColor: '#E8F2FC',
    variantAccentColor: '#5EC9D6',
    captureRates: [0.64, 0.8, 0.92, 1.0],
    spawnWeight: 1.2,
    flavorText: 'Injects forged coil writes over unauthenticated TCP port 502.',
  },
  {
    id: 't5_21',
    entryNumber: '#5-21',
    name: 'OPC UA HIJACK',
    rarity: 'UNCOMMON',
    silhouetteColor: '#122033',
    accentColor: '#3675B5',
    secondaryColor: '#F2C94C',
    variantAccentColor: '#52B8C9',
    captureRates: [0.48, 0.66, 0.84, 1.0],
    spawnWeight: 0.55,
    flavorText: 'Abuses industrial tag discovery to alter process setpoints.',
  },
  {
    id: 't5_22',
    entryNumber: '#5-22',
    name: 'DNP3 INJECTOR',
    rarity: 'RARE',
    silhouetteColor: '#111C2E',
    accentColor: '#2B568A',
    secondaryColor: '#F2C94C',
    variantAccentColor: '#46A6B5',
    captureRates: [0.34, 0.54, 0.74, 1.0],
    spawnWeight: 0.45,
    flavorText: 'Crafted DNP3 frames sending unauthorized trip commands.',
  },
  {
    id: 't5_23',
    entryNumber: '#5-23',
    name: 'IEC-104 TRIPPER',
    rarity: 'COMMON',
    silhouetteColor: '#26231C',
    accentColor: '#C9B37E',
    secondaryColor: '#5B6778',
    variantAccentColor: '#5278A8',
    captureRates: [0.6, 0.76, 0.88, 1.0],
    spawnWeight: 1.2,
    flavorText: 'Loops open/close relay toggles on substation switchgear.',
  },
  {
    id: 't5_24',
    entryNumber: '#5-24',
    name: 'SIS BYPASS',
    rarity: 'RARE',
    silhouetteColor: '#211E1A',
    accentColor: '#B8A068',
    secondaryColor: '#465263',
    variantAccentColor: '#496894',
    captureRates: [0.34, 0.54, 0.74, 1.0],
    spawnWeight: 0.3,
    flavorText: 'Disables emergency shutdown interlocks inside safety racks.',
  },
  {
    id: 't5_25',
    entryNumber: '#5-25',
    name: 'SCADA DROPPER',
    rarity: 'COMMON',
    silhouetteColor: '#12262E',
    accentColor: '#4696A8',
    secondaryColor: '#72D9E6',
    variantAccentColor: '#48A86A',
    captureRates: [0.62, 0.78, 0.9, 1.0],
    spawnWeight: 1.2,
    flavorText: 'Pivots from IT jump hosts into plant historians and HMIs.',
  },
  {
    id: 't5_26',
    entryNumber: '#5-26',
    name: 'HMI KEYLOGGER',
    rarity: 'UNCOMMON',
    silhouetteColor: '#10242C',
    accentColor: '#3E8A9C',
    secondaryColor: '#66C8D6',
    variantAccentColor: '#3E9E60',
    captureRates: [0.46, 0.66, 0.84, 1.0],
    spawnWeight: 0.5,
    flavorText: 'Captures operator screen sessions and plant credentials.',
  },
  {
    id: 't5_27',
    entryNumber: '#5-27',
    name: 'RTU OVERRIDE',
    rarity: 'COMMON',
    silhouetteColor: '#141E2E',
    accentColor: '#3B7BC2',
    secondaryColor: '#FFE066',
    variantAccentColor: '#E8B838',
    captureRates: [0.6, 0.76, 0.88, 1.0],
    spawnWeight: 1.15,
    flavorText: 'Issues rogue remote terminal commands over serial bridges.',
  },
  {
    id: 't5_28',
    entryNumber: '#5-28',
    name: 'FIRMWARE FLASH',
    rarity: 'RARE',
    silhouetteColor: '#131D2E',
    accentColor: '#346BA8',
    secondaryColor: '#2B303A',
    variantAccentColor: '#E8B838',
    captureRates: [0.3, 0.5, 0.72, 1.0],
    spawnWeight: 0.35,
    flavorText: 'Bricking attempt uploading malformed firmware to field PLCs.',
  },
  {
    id: 't5_29',
    entryNumber: '#5-29',
    name: 'VOLT TYPHOON',
    rarity: 'RARE',
    silhouetteColor: '#17202E',
    accentColor: '#8CA2BD',
    secondaryColor: '#D8E4F2',
    variantAccentColor: '#6E99CC',
    captureRates: [0.28, 0.48, 0.7, 1.0],
    spawnWeight: 0.25,
    flavorText: 'Stealthy LOTL actor pre-positioning across critical OT assets.',
  },
  {
    id: 't5_30',
    entryNumber: '#5-30',
    name: 'XENOTIME',
    rarity: 'RARE',
    silhouetteColor: '#1D2233',
    accentColor: '#5672A6',
    secondaryColor: '#D94B4B',
    variantAccentColor: '#E8B838',
    captureRates: [0.3, 0.5, 0.72, 1.0],
    spawnWeight: 0.3,
    flavorText: 'Industrial safety-system intrusion group tied to Triton ops.',
  },
  {
    id: 't5_31',
    entryNumber: '#5-31',
    name: 'KAMACITE',
    rarity: 'RARE',
    silhouetteColor: '#101A2E',
    accentColor: '#3B6CB8',
    secondaryColor: '#D8E8F8',
    variantAccentColor: '#5EC9B8',
    captureRates: [0.18, 0.36, 0.58, 1.0],
    spawnWeight: 0.18,
    flavorText: 'OT initial-access cluster enabling grid disruption campaigns.',
  },
  {
    id: 't5_32',
    entryNumber: '#5-32',
    name: 'ELECTRUM',
    rarity: 'RARE',
    silhouetteColor: '#2B1814',
    accentColor: '#C45A38',
    secondaryColor: '#B8C4D4',
    variantAccentColor: '#C95A8A',
    captureRates: [0.2, 0.38, 0.6, 1.0],
    spawnWeight: 0.2,
    flavorText: 'Substation intrusion team linked to CrashOverride deployment.',
  },
];

export const TABLE5_SPECIMEN_BY_ID: Record<Table5SpecimenId, Table5SpecimenSpec> = Object.fromEntries(TABLE5_SPECIMEN_ROSTER.map((spec) => [spec.id, spec])) as Record<Table5SpecimenId, Table5SpecimenSpec>;

function createDefaultEntry(): CompendiumEntryState {
  return {
    seen: false,
    caught: false,
    caughtCount: 0,
    variantCaught: false,
  };
}

function createDefaultSave(): Table5CompendiumSaveData {
  const entries = {} as Record<Table5SpecimenId, CompendiumEntryState>;
  for (const spec of TABLE5_SPECIMEN_ROSTER) {
    entries[spec.id] = createDefaultEntry();
  }
  return { entries };
}

export class Table5CompendiumStore {
  private data: Table5CompendiumSaveData;

  constructor() {
    this.data = this.load();
  }

  private load(): Table5CompendiumSaveData {
    const fallback = createDefaultSave();
    try {
      const raw = window.localStorage.getItem(TABLE5_COMPENDIUM_STORAGE_KEY);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw) as unknown;
      if (!isPlainObject(parsed) || !isPlainObject(parsed.entries)) return fallback;
      for (const spec of TABLE5_SPECIMEN_ROSTER) {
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
      window.localStorage.setItem(TABLE5_COMPENDIUM_STORAGE_KEY, JSON.stringify(this.data));
    } catch {
      // Ignore storage errors in restricted environments
    }
  }

  getEntry(id: Table5SpecimenId): CompendiumEntryState {
    return { ...this.data.entries[id] };
  }

  getStats(): { caught: number; seen: number; variants: number; total: number } {
    let caught = 0;
    let seen = 0;
    let variants = 0;
    for (const spec of TABLE5_SPECIMEN_ROSTER) {
      const e = this.data.entries[spec.id];
      if (e.seen) seen += 1;
      if (e.caught) caught += 1;
      if (e.variantCaught) variants += 1;
    }
    return { caught, seen, variants, total: TABLE5_SPECIMEN_ROSTER.length };
  }

  markSeen(id: Table5SpecimenId): void {
    const entry = this.data.entries[id];
    if (!entry.seen) {
      entry.seen = true;
      this.save();
    }
  }

  markCaught(id: Table5SpecimenId, isVariant: boolean): { isNewEntry: boolean; isNewVariant: boolean } {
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

  pickRandomEncounter(): Table5SpecimenSpec {
    return pickTieredWildEncounter(
      'table5',
      TABLE5_SPECIMEN_ROSTER,
      (id) => this.data.entries[id as Table5SpecimenId].caught,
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
