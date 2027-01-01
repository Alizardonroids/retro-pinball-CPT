import { GAME_RULES } from '../config/constants';
import {
  BASE_EQUIPPED_PERKS,
  EQUIP_SLOT_UPGRADE_COSTS,
  getMaxPossibleEquipSlots,
  getPerksForTable,
  getPerkSpec,
  TOOLSET_PERK_CATALOG,
  type ToolsetPerkId,
} from '../config/cptConfig';
import type { TableSlotId } from '../config/tables';
import { isPlainObject, safeInt } from './storageSanitizers';
import type { MusicTrackId } from './types';

const ALL_TABLE_IDS: readonly TableSlotId[] = ['table1', 'table2', 'table3', 'table4', 'table5'];
const MAX_CREDITS = 99_999_999;

export interface ToolsetTableSaveData {
  credits: number;
  unlocked: Record<ToolsetPerkId, boolean>;
  equipped: ToolsetPerkId[];
  extraSlots: number;
  selectedMusicTrack: MusicTrackId;
}

function createDefaultUnlocked(): Record<ToolsetPerkId, boolean> {
  return {
    fly_away_kit: false,
    nodes: false,
    laptops: false,
    wireguard_keys: false,
    kali: false,
    nmap: false,
    metasploit: false,
    c2_framework: false,
    sensors: false,
    siem: false,
    disk_imaging: false,
    forensic_node: false,
  };
}

function createDefaultSave(): ToolsetTableSaveData {
  return {
    credits: 0,
    unlocked: createDefaultUnlocked(),
    equipped: [],
    extraSlots: 0,
    selectedMusicTrack: 't1Track1',
  };
}

export class ToolsetRackStore {
  private activeTableId: TableSlotId;
  private readonly tables: Record<TableSlotId, ToolsetTableSaveData>;
  private temporaryCreditMultiplier = 1;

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
    return `${GAME_RULES.CPT_TOOLSET_STORAGE_KEY}:${tableId}`;
  }

  private get activeData(): ToolsetTableSaveData {
    return this.tables[this.activeTableId];
  }

  private loadForTable(tableId: TableSlotId): ToolsetTableSaveData {
    try {
      const raw = window.localStorage.getItem(this.getStorageKey(tableId));
      if (!raw) return createDefaultSave();
      const parsed = JSON.parse(raw) as unknown;
      if (!isPlainObject(parsed)) return createDefaultSave();

      const def = createDefaultSave();
      const unlocked = createDefaultUnlocked();
      if (isPlainObject(parsed.unlocked)) {
        for (const spec of TOOLSET_PERK_CATALOG) {
          unlocked[spec.id] = Boolean(parsed.unlocked[spec.id]);
        }
      }

      const maxPossible = getMaxPossibleEquipSlots(tableId);
      const maxExtra = Math.max(0, maxPossible - BASE_EQUIPPED_PERKS);
      const extraSlots = safeInt(parsed.extraSlots, 0, maxExtra, 0);
      const maxSlots = Math.min(maxPossible, BASE_EQUIPPED_PERKS + extraSlots);

      const allowedIds = new Set(getPerksForTable(tableId).map((p) => p.id));
      const equipped: ToolsetPerkId[] = [];
      if (Array.isArray(parsed.equipped)) {
        for (const id of parsed.equipped) {
          if (
            typeof id === 'string' &&
            allowedIds.has(id as ToolsetPerkId) &&
            unlocked[id as ToolsetPerkId] &&
            !equipped.includes(id as ToolsetPerkId) &&
            equipped.length < maxSlots
          ) {
            equipped.push(id as ToolsetPerkId);
          }
        }
      }

      const rawTrack = typeof parsed.selectedMusicTrack === 'string' ? parsed.selectedMusicTrack : '';
      const validTracks: readonly string[] = ['t1Track1', 't1Track2', 't1Track3', 't1Track4', 'shuffle'];
      const selectedMusicTrack: MusicTrackId = validTracks.includes(rawTrack)
        ? (rawTrack as MusicTrackId)
        : def.selectedMusicTrack;

      return {
        credits: safeInt(parsed.credits, 0, MAX_CREDITS, 0),
        unlocked,
        equipped,
        extraSlots,
        selectedMusicTrack,
      };
    } catch {
      return createDefaultSave();
    }
  }

  private saveTable(tableId: TableSlotId = this.activeTableId): void {
    try {
      window.localStorage.setItem(
        this.getStorageKey(tableId),
        JSON.stringify(this.tables[tableId]),
      );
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
  }

  setTemporaryCreditMultiplier(mult: number): void {
    this.temporaryCreditMultiplier = Math.max(1, mult);
  }

  getBalanceForTable(tableId: TableSlotId): number {
    return this.tables[tableId]?.credits ?? 0;
  }

  getBalance(): number {
    return this.activeData.credits;
  }

  addCredits(
    amount: number,
    skipMultiplier = false,
    tableId: TableSlotId = this.activeTableId,
  ): number {
    if (!Number.isFinite(amount) || amount <= 0) return 0;
    const data = this.tables[tableId];
    if (!data) return 0;
    const mult = skipMultiplier
      ? 1
      : this.getCreditMultiplier(tableId) *
        (tableId === this.activeTableId ? this.temporaryCreditMultiplier : 1);
    const rawGained = Math.round(amount * mult);
    if (!Number.isFinite(rawGained) || rawGained <= 0) return 0;
    const prev = data.credits;
    const next = Math.min(MAX_CREDITS, prev + rawGained);
    const gained = Math.max(0, next - prev);
    if (gained <= 0) return 0;
    data.credits = next;
    this.saveTable(tableId);
    return gained;
  }

  deductCreditsFloor(amount: number, tableId: TableSlotId = this.activeTableId): number {
    if (!Number.isFinite(amount) || amount <= 0) return 0;
    const data = this.tables[tableId];
    if (!data) return 0;
    const deduct = Math.min(data.credits, Math.round(amount));
    if (deduct <= 0) return 0;
    data.credits -= deduct;
    this.saveTable(tableId);
    return deduct;
  }

  spendCredits(amount: number, tableId: TableSlotId = this.activeTableId): boolean {
    if (!Number.isFinite(amount) || amount <= 0) return false;
    const cost = Math.round(amount);
    const data = this.tables[tableId];
    if (!data || data.credits < cost) return false;
    data.credits -= cost;
    this.saveTable(tableId);
    return true;
  }

  isPerkAllowedOnTable(perkId: ToolsetPerkId, tableId: TableSlotId = this.activeTableId): boolean {
    return getPerksForTable(tableId).some((p) => p.id === perkId);
  }

  isUnlocked(perkId: ToolsetPerkId, tableId: TableSlotId = this.activeTableId): boolean {
    return Boolean(this.tables[tableId]?.unlocked[perkId]);
  }

  isEquipped(perkId: ToolsetPerkId, tableId: TableSlotId = this.activeTableId): boolean {
    return Boolean(this.tables[tableId]?.equipped.includes(perkId));
  }

  getEquippedPerks(tableId: TableSlotId = this.activeTableId): ToolsetPerkId[] {
    return [...(this.tables[tableId]?.equipped ?? [])];
  }

  getEquippedCount(tableId: TableSlotId = this.activeTableId): number {
    return this.tables[tableId]?.equipped.length ?? 0;
  }

  getExtraSlots(tableId: TableSlotId = this.activeTableId): number {
    const maxExtra = Math.max(0, getMaxPossibleEquipSlots(tableId) - BASE_EQUIPPED_PERKS);
    return Math.min(maxExtra, Math.max(0, this.tables[tableId]?.extraSlots ?? 0));
  }

  getMaxPossibleSlots(tableId: TableSlotId = this.activeTableId): number {
    return getMaxPossibleEquipSlots(tableId);
  }

  getMaxEquippedPerks(tableId: TableSlotId = this.activeTableId): number {
    return Math.min(
      getMaxPossibleEquipSlots(tableId),
      BASE_EQUIPPED_PERKS + this.getExtraSlots(tableId),
    );
  }

  getNextSlotUpgradeCost(tableId: TableSlotId = this.activeTableId): number | null {
    const extra = this.getExtraSlots(tableId);
    const currentMax = this.getMaxEquippedPerks(tableId);
    const tableCap = this.getMaxPossibleSlots(tableId);
    if (currentMax >= tableCap || extra >= EQUIP_SLOT_UPGRADE_COSTS.length) {
      return null;
    }
    return EQUIP_SLOT_UPGRADE_COSTS[extra];
  }

  purchaseEquipSlot(tableId: TableSlotId = this.activeTableId): {
    ok: boolean;
    reason?: 'maxed' | 'insufficient_credits';
    newMaxSlots: number;
    cost: number;
  } {
    const data = this.tables[tableId];
    const currentMax = this.getMaxEquippedPerks(tableId);
    const cost = this.getNextSlotUpgradeCost(tableId);
    if (!data || cost === null) {
      return { ok: false, reason: 'maxed', newMaxSlots: currentMax, cost: 0 };
    }
    if (data.credits < cost) {
      return { ok: false, reason: 'insufficient_credits', newMaxSlots: currentMax, cost };
    }
    data.credits -= cost;
    data.extraSlots = this.getExtraSlots(tableId) + 1;
    this.saveTable(tableId);
    return {
      ok: true,
      newMaxSlots: this.getMaxEquippedPerks(tableId),
      cost,
    };
  }

  unlockPerk(perkId: ToolsetPerkId, tableId: TableSlotId = this.activeTableId): {
    ok: boolean;
    reason?: 'NOT_ALLOWED' | 'ALREADY_UNLOCKED' | 'INSUFFICIENT_CREDITS';
    autoEquipped?: boolean;
  } {
    const spec = getPerkSpec(perkId);
    if (!spec || !this.isPerkAllowedOnTable(perkId, tableId)) {
      return { ok: false, reason: 'NOT_ALLOWED' };
    }
    const data = this.tables[tableId];
    if (data.unlocked[perkId]) {
      return { ok: false, reason: 'ALREADY_UNLOCKED' };
    }
    if (data.credits < spec.cost) {
      return { ok: false, reason: 'INSUFFICIENT_CREDITS' };
    }
    data.credits -= spec.cost;
    data.unlocked[perkId] = true;
    let autoEquipped = false;
    if (data.equipped.length < this.getMaxEquippedPerks(tableId) && !data.equipped.includes(perkId)) {
      data.equipped.push(perkId);
      autoEquipped = true;
    }
    this.saveTable(tableId);
    return { ok: true, autoEquipped };
  }

  toggleLockPerk(perkId: ToolsetPerkId, tableId: TableSlotId = this.activeTableId): {
    ok: boolean;
    equipped: boolean;
    reason?: 'NOT_UNLOCKED' | 'SLOTS_FULL' | 'NOT_ALLOWED';
  } {
    if (!this.isPerkAllowedOnTable(perkId, tableId)) {
      return { ok: false, equipped: false, reason: 'NOT_ALLOWED' };
    }
    const data = this.tables[tableId];
    if (!data.unlocked[perkId]) {
      return { ok: false, equipped: false, reason: 'NOT_UNLOCKED' };
    }
    const idx = data.equipped.indexOf(perkId);
    if (idx >= 0) {
      data.equipped.splice(idx, 1);
      this.saveTable(tableId);
      return { ok: true, equipped: false };
    }
    if (data.equipped.length >= this.getMaxEquippedPerks(tableId)) {
      return { ok: false, equipped: false, reason: 'SLOTS_FULL' };
    }
    data.equipped.push(perkId);
    this.saveTable(tableId);
    return { ok: true, equipped: true };
  }

  getSelectedMusicTrackForTable(tableId: TableSlotId): MusicTrackId {
    return this.tables[tableId]?.selectedMusicTrack ?? 't1Track1';
  }

  setSelectedMusicTrackForTable(tableId: TableSlotId, id: MusicTrackId): boolean {
    if (!this.tables[tableId]) return false;
    this.tables[tableId].selectedMusicTrack = id;
    this.saveTable(tableId);
    return true;
  }

  // ---- Passive Modifier Queries ----

  hasFlyAwayKit(tableId: TableSlotId = this.activeTableId): boolean {
    return this.isEquipped('fly_away_kit', tableId);
  }

  hasNmap(tableId: TableSlotId = this.activeTableId): boolean {
    return this.isEquipped('nmap', tableId);
  }

  hasSensors(tableId: TableSlotId = this.activeTableId): boolean {
    return this.isEquipped('sensors', tableId);
  }

  hasSiem(tableId: TableSlotId = this.activeTableId): boolean {
    return this.isEquipped('siem', tableId);
  }

  hasDiskImaging(tableId: TableSlotId = this.activeTableId): boolean {
    return this.isEquipped('disk_imaging', tableId);
  }

  hasForensicNode(tableId: TableSlotId = this.activeTableId): boolean {
    return this.isEquipped('forensic_node', tableId);
  }

  getBallSaverBonusMs(tableId: TableSlotId = this.activeTableId): number {
    return this.isEquipped('fly_away_kit', tableId) ? 5000 : 0;
  }

  getSpinnerChargeMultiplier(tableId: TableSlotId = this.activeTableId): number {
    return this.isEquipped('nodes', tableId) ? 1.35 : 1.0;
  }

  getStartingSpinnerCharge(tableId: TableSlotId = this.activeTableId): number {
    return this.isEquipped('wireguard_keys', tableId) ? 60 : 0;
  }

  getCenterPinRadiusBonus(tableId: TableSlotId = this.activeTableId): number {
    return this.isEquipped('wireguard_keys', tableId) ? 2 : 0;
  }

  getComboWindowBonusMs(tableId: TableSlotId = this.activeTableId): number {
    return this.isEquipped('sensors', tableId) ? 1500 : 0;
  }

  getPostMissionTimeBonusMs(stepId?: string, tableId: TableSlotId = this.activeTableId): number {
    let bonus = this.isEquipped('laptops', tableId) ? 5000 : 0;
    if (stepId === 'post_draft_report' && this.isEquipped('forensic_node', tableId)) {
      bonus += 5000;
    }
    return bonus;
  }

  getCaptureTimerBonusMs(tableId: TableSlotId = this.activeTableId): number {
    return this.isEquipped('siem', tableId) ? 8000 : 0;
  }

  getCreditMultiplier(tableId: TableSlotId = this.activeTableId): number {
    return this.isEquipped('kali', tableId) ? 1.25 : 1.0;
  }

  getScoreMultiplier(tableId: TableSlotId = this.activeTableId): number {
    return this.isEquipped('c2_framework', tableId) ? 1.15 : 1.0;
  }

  getBumperDropMultiplier(tableId: TableSlotId = this.activeTableId): number {
    return this.isEquipped('metasploit', tableId) ? 1.35 : 1.0;
  }

  getRoeBufferBonus(tableId: TableSlotId = this.activeTableId): number {
    return this.isEquipped('c2_framework', tableId) ? 1 : 0;
  }

  getBossBonusDamage(tableId: TableSlotId = this.activeTableId): number {
    return this.isEquipped('metasploit', tableId) ? 1 : 0;
  }

  hasTableEconomyProgress(tableId: TableSlotId = this.activeTableId): boolean {
    const data = this.tables[tableId];
    if (!data) return false;
    if (data.credits > 0 || data.extraSlots > 0) return true;
    for (const spec of TOOLSET_PERK_CATALOG) {
      if (data.unlocked[spec.id]) return true;
    }
    return false;
  }

  resetTableEconomy(tableId: TableSlotId = this.activeTableId): void {
    const prev = this.tables[tableId];
    const selectedMusicTrack: MusicTrackId = prev?.selectedMusicTrack ?? 't1Track1';
    this.tables[tableId] = {
      credits: 0,
      unlocked: createDefaultUnlocked(),
      equipped: [],
      extraSlots: 0,
      selectedMusicTrack,
    };
    if (tableId === this.activeTableId) {
      this.temporaryCreditMultiplier = 1;
    }
    this.saveTable(tableId);
  }

  resetTable(tableId: TableSlotId = this.activeTableId): void {
    this.tables[tableId] = createDefaultSave();
    this.saveTable(tableId);
  }
}
