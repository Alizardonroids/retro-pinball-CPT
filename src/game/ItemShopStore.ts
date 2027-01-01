import { GAME_RULES } from '../config/constants';
import type { TableSlotId } from '../config/tables';
import { isPlainObject, safeInt } from './storageSanitizers';
import type {
  ConsumableItemId,
  ItemShopSaveData,
  MusicTrackId,
  PermanentModId,
  PlayableMusicTrackId,
} from './types';

const ALL_TABLE_IDS: readonly TableSlotId[] = ['table1', 'table2', 'table3', 'table4', 'table5'];
const MAX_CREDITS = 99_999_999;

export interface MusicTrackSpec {
  id: PlayableMusicTrackId;
  name: string;
  requiredLevel: number;
  subtitle: string;
}

export const MUSIC_TRACK_CATALOG: readonly MusicTrackSpec[] = [
  { id: 't1Track1', name: 'SIGNAL HORIZON', requiredLevel: 0, subtitle: 'Lo-Fi 4/4 telemetry electronica' },
  { id: 't1Track2', name: 'NEBULA TELEMETRY', requiredLevel: 1, subtitle: 'Retro-futuristic starry synth drift' },
  { id: 't1Track3', name: 'BEACON RUNNER', requiredLevel: 2, subtitle: '80s cinema synth & octave bass' },
  { id: 't1Track4', name: 'PACKET NIGHTS', requiredLevel: 3, subtitle: 'Lo-Fi house & retro-arcade fusion' },
];

export interface PermanentModSpec {
  id: PermanentModId;
  name: string;
  maxLevel: number;
  costs: readonly number[];
  levelLabels: readonly string[];
  description: string;
}

export interface ConsumableItemSpec {
  id: ConsumableItemId;
  name: string;
  cost: number;
  description: string;
}

export const PERMANENT_MOD_CATALOG: readonly PermanentModSpec[] = [
  {
    id: 'ballSaverCoil',
    name: 'BALL SAVER COIL',
    maxLevel: 3,
    costs: [2400, 5200, 9600],
    levelLabels: ['15S', '20S', '25S', '30S'],
    description: 'Extends Ball Saver duration per ball',
  },
  {
    id: 'chargeTurbine',
    name: 'CHARGE TURBINE',
    maxLevel: 3,
    costs: [2600, 5600, 10000],
    levelLabels: ['1.0X', '1.4X', '1.8X', '2.3X'],
    description: 'Boosts spinner Energy Charge gain per pass',
  },
  {
    id: 'autoPrimeCore',
    name: 'AUTO-PRIME CORE',
    maxLevel: 2,
    costs: [3200, 7600],
    levelLabels: ['0%', '50%', '100%'],
    description: 'Start each ball with Energy Charge pre-primed',
  },
  {
    id: 'reinforcedPin',
    name: 'CENTER PIN MOD',
    maxLevel: 2,
    costs: [3000, 6800],
    levelLabels: ['4PX', '5PX', '6PX'],
    description: 'Wider, bouncier Center Drain Pin',
  },
  {
    id: 'captureTimerMod',
    name: 'TIMER MODULE',
    maxLevel: 3,
    costs: [2800, 6400, 10400],
    levelLabels: ['30S', '35S', '40S', '45S'],
    description: 'Extends Capture Mode timer by +5s per level',
  },
  {
    id: 'soundJukebox',
    name: 'SOUND JUKEBOX',
    maxLevel: 3,
    costs: [1500, 3000, 5000],
    levelLabels: ['1 TRK', '2 TRKS', '3 TRKS', '4 TRKS'],
    description: 'Unlocks VHS lo-fi synthwave & electronica tracks (Sound Mixer)',
  },
  {
    id: 'creditMultiplier',
    name: 'CREDIT BOOSTER',
    maxLevel: 3,
    costs: [2200, 5000, 9200],
    levelLabels: ['1.0X', '1.25X', '1.5X', '2.0X'],
    description: 'Boosts all Credits earned & extends Combo time',
  },
  {
    id: 'variantCharm',
    name: 'VARIANT CHARM',
    maxLevel: 3,
    costs: [3500, 7500, 13500],
    levelLabels: ['1X', '2X', '3X', '4X'],
    description: 'Boosts rare Prismatic variant odds across encounters',
  },
];

export const CONSUMABLE_CATALOG: readonly ConsumableItemSpec[] = [
  {
    id: 'chargeCell',
    name: 'CHARGE CELL',
    cost: 200,
    description: 'Instantly adds +50% Energy Charge right now',
  },
  {
    id: 'powerBoost',
    name: 'POWER BOOST',
    cost: 500,
    description: '2X bumper & drop-target points this ball',
  },
  {
    id: 'shieldRefill',
    name: 'SHIELD REFILL',
    cost: 700,
    description: 'Immediately re-arms & refills Ball Saver',
  },
  {
    id: 'creditBoost',
    name: 'CREDIT BOOST',
    cost: 900,
    description: '2X Credits earned this ball!',
  },
  {
    id: 'captureBeacon',
    name: 'CAPTURE BEACON',
    cost: 1100,
    description: 'Launches Target Capture Mode on Shop exit!',
  },
  {
    id: 'upgradeCore',
    name: 'UPGRADE CORE',
    cost: 1500,
    description: 'Launches 30s TTP Upgrade Mode on exit!',
  },
  {
    id: 'ballTierUp',
    name: 'BALL UPGRADE',
    cost: 1600,
    description: 'Upgrades Ball Tier +1 (up to Tier 4!)',
  },
  {
    id: 'guaranteedCapture',
    name: 'LOCK BEACON',
    cost: 2400,
    description: 'Guarantees 100% capture on next Capture Mode!',
  },
  {
    id: 'extraBallToken',
    name: 'EXTRA BALL',
    cost: 4500,
    description: 'Grants +1 Extra Ball immediately!',
  },
];

const CURRENT_ECONOMY_VERSION = 2;

function createDefaultSave(): ItemShopSaveData {
  return {
    economyVersion: CURRENT_ECONOMY_VERSION,
    credits: 0,
    mods: {
      ballSaverCoil: 0,
      chargeTurbine: 0,
      autoPrimeCore: 0,
      reinforcedPin: 0,
      captureTimerMod: 0,
      soundJukebox: 0,
      creditMultiplier: 0,
      variantCharm: 0,
    },
    selectedMusicTrack: 't1Track1',
  };
}

export class ItemShopStore {
  private activeTableId: TableSlotId;
  private readonly tables: Record<TableSlotId, ItemShopSaveData>;
  private temporaryCreditMultiplier = 1;
  private creditBridge: {
    getBalance: (tableId: TableSlotId) => number;
    addCredits: (amount: number, skipMultiplier?: boolean) => number;
    setActiveTable: (tableId: TableSlotId) => void;
    setTemporaryCreditMultiplier: (mult: number) => void;
    getCreditMultiplier: () => number;
  } | null = null;

  attachToolsetBridge(bridge: {
    getBalance: (tableId: TableSlotId) => number;
    addCredits: (amount: number, skipMultiplier?: boolean) => number;
    setActiveTable: (tableId: TableSlotId) => void;
    setTemporaryCreditMultiplier: (mult: number) => void;
    getCreditMultiplier: () => number;
  }): void {
    this.creditBridge = bridge;
  }

  constructor(initialTableId: TableSlotId = 'table1') {
    this.activeTableId = initialTableId;
    this.tables = {
      table1: this.loadForTable('table1'),
      table2: this.loadForTable('table2'),
      table3: this.loadForTable('table3'),
      table4: this.loadForTable('table4'),
      table5: this.loadForTable('table5'),
    };
  }

  private getStorageKey(tableId: TableSlotId): string {
    return `${GAME_RULES.ITEM_SHOP_STORAGE_KEY}:${tableId}`;
  }

  private get activeData(): ItemShopSaveData {
    return this.tables[this.activeTableId];
  }

  private loadForTable(tableId: TableSlotId): ItemShopSaveData {
    try {
      const key = this.getStorageKey(tableId);
      const raw = window.localStorage.getItem(key);
      if (!raw) return createDefaultSave();
      const parsed = JSON.parse(raw) as unknown;
      if (!isPlainObject(parsed)) return createDefaultSave();
      const def = createDefaultSave();
      const mods = { ...def.mods };
      if (isPlainObject(parsed.mods)) {
        for (const spec of PERMANENT_MOD_CATALOG) {
          if (!Object.prototype.hasOwnProperty.call(parsed.mods, spec.id)) continue;
          mods[spec.id] = safeInt(parsed.mods[spec.id], 0, spec.maxLevel, 0);
        }
      }
      const credits = safeInt(parsed.credits, 0, MAX_CREDITS, 0);
      const economyVersion = safeInt(parsed.economyVersion, 1, 999, CURRENT_ECONOMY_VERSION);
      const jukeboxLv = mods.soundJukebox ?? 0;
      const rawTrack = typeof parsed.selectedMusicTrack === 'string' ? parsed.selectedMusicTrack : '';
      let selectedMusicTrack: MusicTrackId = 't1Track1';
      if (rawTrack === 'shuffle' && jukeboxLv >= 1) {
        selectedMusicTrack = 'shuffle';
      } else {
        const spec = MUSIC_TRACK_CATALOG.find((t) => t.id === rawTrack);
        if (spec && jukeboxLv >= spec.requiredLevel) {
          selectedMusicTrack = spec.id;
        }
      }
      return {
        economyVersion,
        credits,
        mods,
        selectedMusicTrack,
      };
    } catch {
      return createDefaultSave();
    }
  }

  private saveTable(tableId: TableSlotId = this.activeTableId): void {
    try {
      window.localStorage.setItem(this.getStorageKey(tableId), JSON.stringify(this.tables[tableId]));
    } catch {
      // Ignore storage quota errors
    }
  }

  getActiveTableId(): TableSlotId {
    return this.activeTableId;
  }

  setActiveTable(tableId: TableSlotId): void {
    if (!ALL_TABLE_IDS.includes(tableId)) return;
    this.activeTableId = tableId;
    this.temporaryCreditMultiplier = 1;
    this.creditBridge?.setActiveTable(tableId);
  }

  getBalanceForTable(tableId: TableSlotId): number {
    if (this.creditBridge) return this.creditBridge.getBalance(tableId);
    return this.tables[tableId]?.credits ?? 0;
  }

  getBalance(): number {
    if (this.creditBridge) return this.creditBridge.getBalance(this.activeTableId);
    return this.activeData.credits;
  }

  setTemporaryCreditMultiplier(mult: number): void {
    this.temporaryCreditMultiplier = Math.max(1, mult);
    this.creditBridge?.setTemporaryCreditMultiplier(this.temporaryCreditMultiplier);
  }

  getCreditMultiplier(): number {
    const table = [1.0, 1.25, 1.5, 2.0];
    const base = table[this.getModLevel('creditMultiplier')] ?? 1.0;
    return this.creditBridge ? Math.max(base, this.creditBridge.getCreditMultiplier()) : base;
  }

  getComboWindowBonusMs(): number {
    return this.getModLevel('creditMultiplier') * 1000;
  }

  getVariantOddsMultiplier(): number {
    const table = [1, 2, 3, 4];
    return table[this.getModLevel('variantCharm')] ?? 1;
  }

  addCredits(amount: number, skipMultiplier = false): number {
    if (this.creditBridge) {
      return this.creditBridge.addCredits(amount, skipMultiplier);
    }
    if (!Number.isFinite(amount) || amount <= 0) return 0;
    const rawGained = skipMultiplier
      ? Math.floor(amount)
      : Math.round(amount * this.getCreditMultiplier() * this.temporaryCreditMultiplier);
    if (!Number.isFinite(rawGained) || rawGained <= 0) return 0;
    const prev = this.activeData.credits;
    const next = Math.min(MAX_CREDITS, prev + rawGained);
    const gained = Math.max(0, next - prev);
    if (gained <= 0) return 0;
    this.activeData.credits = next;
    this.saveTable(this.activeTableId);
    return gained;
  }

  getModLevelForTable(tableId: TableSlotId, id: PermanentModId): number {
    return this.tables[tableId]?.mods[id] ?? 0;
  }

  getModLevel(id: PermanentModId): number {
    return this.activeData.mods[id] ?? 0;
  }

  getNextModCost(id: PermanentModId): number | null {
    const spec = PERMANENT_MOD_CATALOG.find((m) => m.id === id);
    if (!spec) return null;
    const lv = this.getModLevel(id);
    if (lv >= spec.maxLevel) return null;
    return spec.costs[lv] ?? null;
  }

  buyPermanentMod(id: PermanentModId): boolean {
    const cost = this.getNextModCost(id);
    if (cost === null || this.activeData.credits < cost) return false;
    this.activeData.credits -= cost;
    const newLevel = this.getModLevel(id) + 1;
    this.activeData.mods[id] = newLevel;
    if (id === 'soundJukebox') {
      const unlockedSpec = MUSIC_TRACK_CATALOG.find((t) => t.requiredLevel === newLevel);
      if (unlockedSpec) {
        this.activeData.selectedMusicTrack = unlockedSpec.id;
      }
    }
    this.saveTable(this.activeTableId);
    return true;
  }

  spendForConsumable(id: ConsumableItemId, overrideCost?: number): boolean {
    const spec = CONSUMABLE_CATALOG.find((c) => c.id === id);
    if (!spec) return false;
    const cost = overrideCost !== undefined ? Math.max(0, Math.floor(overrideCost)) : spec.cost;
    if (this.activeData.credits < cost) return false;
    this.activeData.credits -= cost;
    this.saveTable(this.activeTableId);
    return true;
  }

  resetTable(tableId: TableSlotId = this.activeTableId): void {
    this.tables[tableId] = createDefaultSave();
    if (tableId === this.activeTableId) {
      this.temporaryCreditMultiplier = 1;
    }
    this.saveTable(tableId);
  }

  resetAll(): void {
    this.resetTable(this.activeTableId);
  }

  getBallSaverDurationMs(): number {
    const lv = this.getModLevel('ballSaverCoil');
    return GAME_RULES.BALL_SAVER_DURATION_MS + lv * 5000;
  }

  getSpinnerChargePerHalfTurn(): number {
    const table = [1.4, 1.9, 2.5, 3.2];
    return table[this.getModLevel('chargeTurbine')] ?? 1.4;
  }

  getStartingSpinnerCharge(): number {
    const table = [0, 50, 100];
    return table[this.getModLevel('autoPrimeCore')] ?? 0;
  }

  getCenterPinRadius(): number {
    const table = [4, 5, 6];
    return table[this.getModLevel('reinforcedPin')] ?? 4;
  }

  getCenterPinKickBonus(): number {
    const table = [0, 1.3, 2.6];
    return table[this.getModLevel('reinforcedPin')] ?? 0;
  }

  getCaptureModeDurationMs(): number {
    const lv = this.getModLevel('captureTimerMod');
    return GAME_RULES.CAPTURE_MODE_DURATION_MS + lv * 5000;
  }

  getUnlockedMusicTracksForTable(tableId: TableSlotId): PlayableMusicTrackId[] {
    const lv = this.getModLevelForTable(tableId, 'soundJukebox');
    return MUSIC_TRACK_CATALOG.filter((t) => lv >= t.requiredLevel).map((t) => t.id);
  }

  getUnlockedMusicTracks(): PlayableMusicTrackId[] {
    return this.getUnlockedMusicTracksForTable(this.activeTableId);
  }

  isMusicTrackUnlockedForTable(tableId: TableSlotId, id: MusicTrackId): boolean {
    const lv = this.getModLevelForTable(tableId, 'soundJukebox');
    if (id === 'shuffle') return lv >= 1;
    const spec = MUSIC_TRACK_CATALOG.find((t) => t.id === id);
    return spec ? lv >= spec.requiredLevel : false;
  }

  isMusicTrackUnlocked(id: MusicTrackId): boolean {
    return this.isMusicTrackUnlockedForTable(this.activeTableId, id);
  }

  getSelectedMusicTrackForTable(tableId: TableSlotId): MusicTrackId {
    const cur = this.tables[tableId]?.selectedMusicTrack ?? 't1Track1';
    return this.isMusicTrackUnlockedForTable(tableId, cur) ? cur : 't1Track1';
  }

  getSelectedMusicTrack(): MusicTrackId {
    return this.getSelectedMusicTrackForTable(this.activeTableId);
  }

  setSelectedMusicTrackForTable(tableId: TableSlotId, id: MusicTrackId): boolean {
    if (!this.isMusicTrackUnlockedForTable(tableId, id)) return false;
    this.tables[tableId].selectedMusicTrack = id;
    this.saveTable(tableId);
    return true;
  }

  setSelectedMusicTrack(id: MusicTrackId): boolean {
    return this.setSelectedMusicTrackForTable(this.activeTableId, id);
  }
}
