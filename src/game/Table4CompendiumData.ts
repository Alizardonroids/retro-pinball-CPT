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
    name: 'CALDERA AGENT',
    rarity: 'COMMON',
    silhouetteColor: '#0E291A',
    accentColor: '#48C26A',
    secondaryColor: '#2E8C4A',
    variantAccentColor: '#8CE673',
    captureRates: [0.62, 0.78, 0.9, 1.0],
    spawnWeight: 1.35,
    flavorText: 'Sandcat-style autonomous emulation agent running scoped ATT&CK steps.',
  },
  {
    id: 't4_02',
    entryNumber: '#4-02',
    name: 'ATOMIC RUNNER',
    rarity: 'UNCOMMON',
    silhouetteColor: '#0F2B1E',
    accentColor: '#3EC4D4',
    secondaryColor: '#48C26A',
    variantAccentColor: '#7FD1E6',
    captureRates: [0.5, 0.68, 0.84, 1.0],
    spawnWeight: 1.0,
    flavorText: 'Executes chained YAML micro-tests with automated cleanup rollback.',
  },
  {
    id: 't4_03',
    entryNumber: '#4-03',
    name: 'OPFOR SKYWAY DRONE',
    rarity: 'RARE',
    silhouetteColor: '#10261D',
    accentColor: '#F2643B',
    secondaryColor: '#48C26A',
    variantAccentColor: '#FFB84D',
    captureRates: [0.36, 0.54, 0.74, 1.0],
    spawnWeight: 0.6,
    flavorText: 'High-altitude red-cell telemetry drone patrolling the elevated railways.',
  },
  {
    id: 't4_04',
    entryNumber: '#4-04',
    name: 'SLIVER IMPLANT',
    rarity: 'COMMON',
    silhouetteColor: '#10212E',
    accentColor: '#4CC4E0',
    secondaryColor: '#48C26A',
    variantAccentColor: '#7CE8FF',
    captureRates: [0.62, 0.78, 0.9, 1.0],
    spawnWeight: 1.3,
    flavorText: 'Scoped Go-based mTLS emulation callback used in range rehearsals.',
  },
  {
    id: 't4_05',
    entryNumber: '#4-05',
    name: 'MYTHIC BEACON',
    rarity: 'UNCOMMON',
    silhouetteColor: '#161E2E',
    accentColor: '#7A8CE6',
    secondaryColor: '#48C26A',
    variantAccentColor: '#A8B8FF',
    captureRates: [0.5, 0.68, 0.84, 1.0],
    spawnWeight: 0.95,
    flavorText: 'Multi-agent purple-team callback carrying full operator audit logs.',
  },
  {
    id: 't4_06',
    entryNumber: '#4-06',
    name: 'C2 REDIRECTOR',
    rarity: 'RARE',
    silhouetteColor: '#261421',
    accentColor: '#E0485A',
    secondaryColor: '#F2C94C',
    variantAccentColor: '#FF8C66',
    captureRates: [0.36, 0.54, 0.74, 1.0],
    spawnWeight: 0.6,
    flavorText: 'Reverse-proxy relay disguising simulated opfor traffic across subnets.',
  },
  {
    id: 't4_07',
    entryNumber: '#4-07',
    name: 'BLOODHOUND SIM',
    rarity: 'COMMON',
    silhouetteColor: '#261D12',
    accentColor: '#F29F3D',
    secondaryColor: '#FFE066',
    variantAccentColor: '#FFCC66',
    captureRates: [0.64, 0.8, 0.92, 1.0],
    spawnWeight: 1.25,
    flavorText: 'Synthetic graph crawler enumerating AD privilege-escalation paths.',
  },
  {
    id: 't4_08',
    entryNumber: '#4-08',
    name: 'KERBEROAST BOT',
    rarity: 'UNCOMMON',
    silhouetteColor: '#2B1719',
    accentColor: '#F2643B',
    secondaryColor: '#F2C94C',
    variantAccentColor: '#FFAA55',
    captureRates: [0.46, 0.66, 0.84, 1.0],
    spawnWeight: 0.55,
    flavorText: 'Requests RC4 TGS tickets from decoy SPNs to test EID 4769 alerts.',
  },
  {
    id: 't4_09',
    entryNumber: '#4-09',
    name: 'PURPLE HARNESS',
    rarity: 'COMMON',
    silhouetteColor: '#1B2916',
    accentColor: '#A855F7',
    secondaryColor: '#48C26A',
    variantAccentColor: '#D699FF',
    captureRates: [0.62, 0.78, 0.9, 1.0],
    spawnWeight: 1.3,
    flavorText: 'Closed-loop runner correlating injected TTPs with SIEM alert latency.',
  },
  {
    id: 't4_10',
    entryNumber: '#4-10',
    name: 'WHITE-CELL INJECT',
    rarity: 'UNCOMMON',
    silhouetteColor: '#1F2914',
    accentColor: '#F2C94C',
    secondaryColor: '#48C26A',
    variantAccentColor: '#FFF08A',
    captureRates: [0.5, 0.68, 0.84, 1.0],
    spawnWeight: 0.95,
    flavorText: 'Scripted scenario curveball dispatched live by exercise referees.',
  },
  {
    id: 't4_11',
    entryNumber: '#4-11',
    name: 'RED CELL OVERLORD',
    rarity: 'RARE',
    silhouetteColor: '#1F1014',
    accentColor: '#FF4557',
    secondaryColor: '#48C26A',
    variantAccentColor: '#FFE066',
    captureRates: [0.36, 0.54, 0.74, 1.0],
    spawnWeight: 0.6,
    flavorText: 'Apex armored holo-hydra orchestrating full-spectrum Cyber Range drills.',
  },
  {
    id: 't4_12',
    entryNumber: '#4-12',
    name: 'SCADA SIM RTU',
    rarity: 'COMMON',
    silhouetteColor: '#13242E',
    accentColor: '#72D9E6',
    secondaryColor: '#98AABF',
    variantAccentColor: '#B5F2FA',
    captureRates: [0.62, 0.78, 0.9, 1.0],
    spawnWeight: 1.2,
    flavorText: 'Digital-twin remote terminal unit mirroring substation telemetry safely.',
  },
  {
    id: 't4_13',
    entryNumber: '#4-13',
    name: 'MODBUS FUZZER',
    rarity: 'RARE',
    silhouetteColor: '#1F242B',
    accentColor: '#F0A848',
    secondaryColor: '#72D9E6',
    variantAccentColor: '#FFD17A',
    captureRates: [0.36, 0.54, 0.74, 1.0],
    spawnWeight: 0.6,
    flavorText: 'Replays malformed TCP/502 frames inside the isolated OT twin range.',
  },
  {
    id: 't4_14',
    entryNumber: '#4-14',
    name: 'HOLO DECOY NODE',
    rarity: 'UNCOMMON',
    silhouetteColor: '#0E2429',
    accentColor: '#3EC4D4',
    secondaryColor: '#48C26A',
    variantAccentColor: '#8CE6FF',
    captureRates: [0.5, 0.68, 0.84, 1.0],
    spawnWeight: 0.95,
    flavorText: 'Interactive cyber-range honeynode designed to trip lateral probes.',
  },
  {
    id: 't4_15',
    entryNumber: '#4-15',
    name: 'DNS TUNNEL PROBE',
    rarity: 'COMMON',
    silhouetteColor: '#12291C',
    accentColor: '#8CE673',
    secondaryColor: '#3EC4D4',
    variantAccentColor: '#D6FFB8',
    captureRates: [0.62, 0.78, 0.9, 1.0],
    spawnWeight: 1.25,
    flavorText: 'Generates synthetic high-entropy TXT lookups to verify DNS hunts.',
  },
  {
    id: 't4_16',
    entryNumber: '#4-16',
    name: 'CRED DUMP DRILL',
    rarity: 'UNCOMMON',
    silhouetteColor: '#241B14',
    accentColor: '#E6B84C',
    secondaryColor: '#F2643B',
    variantAccentColor: '#FFE08A',
    captureRates: [0.48, 0.66, 0.84, 1.0],
    spawnWeight: 0.55,
    flavorText: 'Non-destructive LSASS handle simulation testing Sysmon Event ID 10.',
  },
  {
    id: 't4_17',
    entryNumber: '#4-17',
    name: 'LATERAL MOVER',
    rarity: 'RARE',
    silhouetteColor: '#14261E',
    accentColor: '#66D98C',
    secondaryColor: '#F2C94C',
    variantAccentColor: '#B8FFCC',
    captureRates: [0.32, 0.52, 0.74, 1.0],
    spawnWeight: 0.28,
    flavorText: 'Chains simulated SMB and WinRM pivots across range VLAN boundaries.',
  },
  {
    id: 't4_18',
    entryNumber: '#4-18',
    name: 'PERSISTENCE STUB',
    rarity: 'RARE',
    silhouetteColor: '#1C2618',
    accentColor: '#FF8C42',
    secondaryColor: '#A855F7',
    variantAccentColor: '#FFC48A',
    captureRates: [0.32, 0.52, 0.74, 1.0],
    spawnWeight: 0.28,
    flavorText: 'Harmless Run-key stub validating blue-team T1547 detection rules.',
  },
  {
    id: 't4_19',
    entryNumber: '#4-19',
    name: 'PACKET REPLAYER',
    rarity: 'COMMON',
    silhouetteColor: '#16242E',
    accentColor: '#5CC4E6',
    secondaryColor: '#48C26A',
    variantAccentColor: '#A6EBFF',
    captureRates: [0.66, 0.82, 0.92, 1.0],
    spawnWeight: 1.3,
    flavorText: 'Injects sanitized PCAP threat bursts into passive range SPAN ports.',
  },
  {
    id: 't4_20',
    entryNumber: '#4-20',
    name: 'SYSMON EVADER',
    rarity: 'UNCOMMON',
    silhouetteColor: '#1E2914',
    accentColor: '#C9E65B',
    secondaryColor: '#F2643B',
    variantAccentColor: '#EEFFA6',
    captureRates: [0.48, 0.68, 0.84, 1.0],
    spawnWeight: 0.55,
    flavorText: 'Emulates obfuscated script args to stress-test endpoint telemetry.',
  },
  {
    id: 't4_21',
    entryNumber: '#4-21',
    name: 'DETECTION PROBE',
    rarity: 'UNCOMMON',
    silhouetteColor: '#13242E',
    accentColor: '#4FA6D8',
    secondaryColor: '#F2C94C',
    variantAccentColor: '#9CD8FF',
    captureRates: [0.46, 0.66, 0.84, 1.0],
    spawnWeight: 0.68,
    flavorText: 'Verifies Sigma and KQL alert firing rates across all four domains.',
  },
  {
    id: 't4_22',
    entryNumber: '#4-22',
    name: 'TIMELINE SPOOFER',
    rarity: 'COMMON',
    silhouetteColor: '#262110',
    accentColor: '#F2C94C',
    secondaryColor: '#48C26A',
    variantAccentColor: '#FFE999',
    captureRates: [0.66, 0.82, 0.92, 1.0],
    spawnWeight: 1.25,
    flavorText: 'Plants synthetic timestomp artifacts to sharpen DFIR triage skills.',
  },
  {
    id: 't4_23',
    entryNumber: '#4-23',
    name: 'TACTICAL HONEYPOT',
    rarity: 'UNCOMMON',
    silhouetteColor: '#242110',
    accentColor: '#FFE066',
    secondaryColor: '#3EC4D4',
    variantAccentColor: '#FFF5B8',
    captureRates: [0.48, 0.68, 0.84, 1.0],
    spawnWeight: 0.5,
    flavorText: 'High-interaction cyber-range decoy logging attacker keystrokes live.',
  },
  {
    id: 't4_24',
    entryNumber: '#4-24',
    name: 'RED-CELL SWARM',
    rarity: 'RARE',
    silhouetteColor: '#291218',
    accentColor: '#FF5C6C',
    secondaryColor: '#FFE066',
    variantAccentColor: '#FF9EAA',
    captureRates: [0.22, 0.4, 0.62, 1.0],
    spawnWeight: 0.25,
    flavorText: 'Coordinated flock of simulated opfor drones flooding blue sensors.',
  },
  {
    id: 't4_25',
    entryNumber: '#4-25',
    name: 'SOAR PLAYBOOK BOT',
    rarity: 'COMMON',
    silhouetteColor: '#12291A',
    accentColor: '#72D98A',
    secondaryColor: '#3EC4D4',
    variantAccentColor: '#B8FFD0',
    captureRates: [0.62, 0.78, 0.9, 1.0],
    spawnWeight: 1.25,
    flavorText: 'Automates mock quarantine actions to benchmark containment MTTD.',
  },
  {
    id: 't4_26',
    entryNumber: '#4-26',
    name: 'LOG TAMPER SIM',
    rarity: 'COMMON',
    silhouetteColor: '#192916',
    accentColor: '#8CE673',
    secondaryColor: '#F2C94C',
    variantAccentColor: '#D6FFB0',
    captureRates: [0.66, 0.82, 0.92, 1.0],
    spawnWeight: 1.25,
    flavorText: 'Emulates Event ID 1102 audit clearing inside sandboxed range VMs.',
  },
  {
    id: 't4_27',
    entryNumber: '#4-27',
    name: 'ZERO-DAY MOCK',
    rarity: 'COMMON',
    silhouetteColor: '#2B1420',
    accentColor: '#E05478',
    secondaryColor: '#48C26A',
    variantAccentColor: '#FF94AE',
    captureRates: [0.64, 0.8, 0.92, 1.0],
    spawnWeight: 1.2,
    flavorText: 'Safe proof-of-concept harness mimicking unknown edge-service exploits.',
  },
  {
    id: 't4_28',
    entryNumber: '#4-28',
    name: 'SUPPLY CHAIN SIM',
    rarity: 'UNCOMMON',
    silhouetteColor: '#14291A',
    accentColor: '#6EB866',
    secondaryColor: '#F2643B',
    variantAccentColor: '#C2F2B0',
    captureRates: [0.46, 0.66, 0.84, 1.0],
    spawnWeight: 0.68,
    flavorText: 'Signed test package replicating trojanized update verification drills.',
  },
  {
    id: 't4_29',
    entryNumber: '#4-29',
    name: 'RANSOMWARE DRILL',
    rarity: 'UNCOMMON',
    silhouetteColor: '#1A2628',
    accentColor: '#D6E8E8',
    secondaryColor: '#F2C94C',
    variantAccentColor: '#72D9E6',
    captureRates: [0.5, 0.68, 0.84, 1.0],
    spawnWeight: 0.72,
    flavorText: 'Reversible canary-file encryptor measuring IR backup recovery speed.',
  },
  {
    id: 't4_30',
    entryNumber: '#4-30',
    name: 'C2 MATRIX CORE',
    rarity: 'RARE',
    silhouetteColor: '#0E2E1D',
    accentColor: '#48E680',
    secondaryColor: '#F2C94C',
    variantAccentColor: '#A6FFE0',
    captureRates: [0.22, 0.4, 0.62, 1.0],
    spawnWeight: 0.22,
    flavorText: 'Master orchestration node coordinating every red-cell drill wave.',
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
