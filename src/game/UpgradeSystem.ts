import type { RetroAudio } from '../audio/RetroAudio';
import { GAME_RULES } from '../config/constants';
import { PALETTE } from '../config/palette';
import type { TableSlotId } from '../config/tables';
import type { GameState } from './GameState';
import type { Table2SpecimenId } from './Table2CompendiumData';
import type { Table3SpecimenId } from './Table3CompendiumData';
import type { Table4SpecimenId } from './Table4CompendiumData';
import type { Table5SpecimenId } from './Table5CompendiumData';
import type { Table1SpecimenId, Vec2 } from './types';

export interface UpgradeLink {
  readonly fromId: string;
  readonly fromName: string;
  readonly toId: string;
  readonly toName: string;
}

export interface UpgradeCandidate extends UpgradeLink {
  readonly tableId: TableSlotId;
  readonly isVariant: boolean;
  readonly isNewUpgrade: boolean;
}

export interface XpOrb {
  id: number;
  x: number;
  y: number;
  collected: boolean;
  collectFlashMs: number;
  phaseOffset: number;
}

export type UpgradeModePhase = 'IDLE' | 'PICKING' | 'HUNTING' | 'MORPHING';

export const UPGRADE_CHAINS: Record<TableSlotId, readonly UpgradeLink[]> = {
  table1: [
    { fromId: 't1_01', fromName: 'SPECIMEN 1-01', toId: 't1_02', toName: 'SPECIMEN 1-02' },
    { fromId: 't1_02', fromName: 'SPECIMEN 1-02', toId: 't1_03', toName: 'SPECIMEN 1-03' },
    { fromId: 't1_04', fromName: 'SPECIMEN 1-04', toId: 't1_05', toName: 'SPECIMEN 1-05' },
    { fromId: 't1_06', fromName: 'SPECIMEN 1-06', toId: 't1_07', toName: 'SPECIMEN 1-07' },
    { fromId: 't1_07', fromName: 'SPECIMEN 1-07', toId: 't1_08', toName: 'SPECIMEN 1-08' },
    { fromId: 't1_09', fromName: 'SPECIMEN 1-09', toId: 't1_10', toName: 'SPECIMEN 1-10' },
    { fromId: 't1_11', fromName: 'SPECIMEN 1-11', toId: 't1_12', toName: 'SPECIMEN 1-12' },
    { fromId: 't1_13', fromName: 'SPECIMEN 1-13', toId: 't1_14', toName: 'SPECIMEN 1-14' },
    { fromId: 't1_15', fromName: 'SPECIMEN 1-15', toId: 't1_16', toName: 'SPECIMEN 1-16' },
    { fromId: 't1_17', fromName: 'SPECIMEN 1-17', toId: 't1_18', toName: 'SPECIMEN 1-18' },
    { fromId: 't1_19', fromName: 'SPECIMEN 1-19', toId: 't1_20', toName: 'SPECIMEN 1-20' },
    { fromId: 't1_22', fromName: 'SPECIMEN 1-22', toId: 't1_23', toName: 'SPECIMEN 1-23' },
    { fromId: 't1_24', fromName: 'SPECIMEN 1-24', toId: 't1_25', toName: 'SPECIMEN 1-25' },
    { fromId: 't1_27', fromName: 'SPECIMEN 1-27', toId: 't1_28', toName: 'SPECIMEN 1-28' },
    { fromId: 't1_30', fromName: 'SPECIMEN 1-30', toId: 't1_31', toName: 'SPECIMEN 1-31' },
  ],
  table2: [
    { fromId: 't2_01', fromName: 'SPECIMEN 2-01', toId: 't2_02', toName: 'SPECIMEN 2-02' },
    { fromId: 't2_02', fromName: 'SPECIMEN 2-02', toId: 't2_03', toName: 'SPECIMEN 2-03' },
    { fromId: 't2_04', fromName: 'SPECIMEN 2-04', toId: 't2_05', toName: 'SPECIMEN 2-05' },
    { fromId: 't2_06', fromName: 'SPECIMEN 2-06', toId: 't2_07', toName: 'SPECIMEN 2-07' },
    { fromId: 't2_08', fromName: 'SPECIMEN 2-08', toId: 't2_09', toName: 'SPECIMEN 2-09' },
    { fromId: 't2_11', fromName: 'SPECIMEN 2-11', toId: 't2_12', toName: 'SPECIMEN 2-12' },
    { fromId: 't2_14', fromName: 'SPECIMEN 2-14', toId: 't2_15', toName: 'SPECIMEN 2-15' },
    { fromId: 't2_15', fromName: 'SPECIMEN 2-15', toId: 't2_16', toName: 'SPECIMEN 2-16' },
    { fromId: 't2_17', fromName: 'SPECIMEN 2-17', toId: 't2_18', toName: 'SPECIMEN 2-18' },
    { fromId: 't2_19', fromName: 'SPECIMEN 2-19', toId: 't2_20', toName: 'SPECIMEN 2-20' },
    { fromId: 't2_21', fromName: 'SPECIMEN 2-21', toId: 't2_10', toName: 'SPECIMEN 2-10' },
  ],
  table3: [
    { fromId: 't3_13', fromName: 'SPECIMEN 3-13', toId: 't3_01', toName: 'SPECIMEN 3-01' },
    { fromId: 't3_01', fromName: 'SPECIMEN 3-01', toId: 't3_02', toName: 'SPECIMEN 3-02' },
    { fromId: 't3_03', fromName: 'SPECIMEN 3-03', toId: 't3_04', toName: 'SPECIMEN 3-04' },
    { fromId: 't3_04', fromName: 'SPECIMEN 3-04', toId: 't3_23', toName: 'SPECIMEN 3-23' },
    { fromId: 't3_05', fromName: 'SPECIMEN 3-05', toId: 't3_06', toName: 'SPECIMEN 3-06' },
    { fromId: 't3_08', fromName: 'SPECIMEN 3-08', toId: 't3_09', toName: 'SPECIMEN 3-09' },
    { fromId: 't3_11', fromName: 'SPECIMEN 3-11', toId: 't3_12', toName: 'SPECIMEN 3-12' },
    { fromId: 't3_14', fromName: 'SPECIMEN 3-14', toId: 't3_15', toName: 'SPECIMEN 3-15' },
    { fromId: 't3_15', fromName: 'SPECIMEN 3-15', toId: 't3_16', toName: 'SPECIMEN 3-16' },
    { fromId: 't3_17', fromName: 'SPECIMEN 3-17', toId: 't3_07', toName: 'SPECIMEN 3-07' },
    { fromId: 't3_07', fromName: 'SPECIMEN 3-07', toId: 't3_24', toName: 'SPECIMEN 3-24' },
    { fromId: 't3_19', fromName: 'SPECIMEN 3-19', toId: 't3_20', toName: 'SPECIMEN 3-20' },
    { fromId: 't3_20', fromName: 'SPECIMEN 3-20', toId: 't3_21', toName: 'SPECIMEN 3-21' },
  ],
  table4: [
    { fromId: 't4_01', fromName: 'SPECIMEN 4-01', toId: 't4_02', toName: 'SPECIMEN 4-02' },
    { fromId: 't4_02', fromName: 'SPECIMEN 4-02', toId: 't4_03', toName: 'SPECIMEN 4-03' },
    { fromId: 't4_04', fromName: 'SPECIMEN 4-04', toId: 't4_05', toName: 'SPECIMEN 4-05' },
    { fromId: 't4_05', fromName: 'SPECIMEN 4-05', toId: 't4_06', toName: 'SPECIMEN 4-06' },
    { fromId: 't4_05', fromName: 'SPECIMEN 4-05', toId: 't4_18', toName: 'SPECIMEN 4-18' },
    { fromId: 't4_07', fromName: 'SPECIMEN 4-07', toId: 't4_08', toName: 'SPECIMEN 4-08' },
    { fromId: 't4_09', fromName: 'SPECIMEN 4-09', toId: 't4_10', toName: 'SPECIMEN 4-10' },
    { fromId: 't4_10', fromName: 'SPECIMEN 4-10', toId: 't4_11', toName: 'SPECIMEN 4-11' },
    { fromId: 't4_12', fromName: 'SPECIMEN 4-12', toId: 't4_13', toName: 'SPECIMEN 4-13' },
    { fromId: 't4_15', fromName: 'SPECIMEN 4-15', toId: 't4_16', toName: 'SPECIMEN 4-16' },
    { fromId: 't4_16', fromName: 'SPECIMEN 4-16', toId: 't4_17', toName: 'SPECIMEN 4-17' },
    { fromId: 't4_19', fromName: 'SPECIMEN 4-19', toId: 't4_20', toName: 'SPECIMEN 4-20' },
    { fromId: 't4_20', fromName: 'SPECIMEN 4-20', toId: 't4_21', toName: 'SPECIMEN 4-21' },
    { fromId: 't4_22', fromName: 'SPECIMEN 4-22', toId: 't4_23', toName: 'SPECIMEN 4-23' },
  ],
  table5: [
    { fromId: 't5_01', fromName: 'SPECIMEN 5-01', toId: 't5_02', toName: 'SPECIMEN 5-02' },
    { fromId: 't5_02', fromName: 'SPECIMEN 5-02', toId: 't5_29', toName: 'SPECIMEN 5-29' },
    { fromId: 't5_03', fromName: 'SPECIMEN 5-03', toId: 't5_07', toName: 'SPECIMEN 5-07' },
    { fromId: 't5_04', fromName: 'SPECIMEN 5-04', toId: 't5_08', toName: 'SPECIMEN 5-08' },
    { fromId: 't5_05', fromName: 'SPECIMEN 5-05', toId: 't5_06', toName: 'SPECIMEN 5-06' },
    { fromId: 't5_10', fromName: 'SPECIMEN 5-10', toId: 't5_30', toName: 'SPECIMEN 5-30' },
    { fromId: 't5_12', fromName: 'SPECIMEN 5-12', toId: 't5_13', toName: 'SPECIMEN 5-13' },
    { fromId: 't5_13', fromName: 'SPECIMEN 5-13', toId: 't5_14', toName: 'SPECIMEN 5-14' },
    { fromId: 't5_15', fromName: 'SPECIMEN 5-15', toId: 't5_16', toName: 'SPECIMEN 5-16' },
    { fromId: 't5_16', fromName: 'SPECIMEN 5-16', toId: 't5_17', toName: 'SPECIMEN 5-17' },
    { fromId: 't5_20', fromName: 'SPECIMEN 5-20', toId: 't5_21', toName: 'SPECIMEN 5-21' },
    { fromId: 't5_21', fromName: 'SPECIMEN 5-21', toId: 't5_22', toName: 'SPECIMEN 5-22' },
    { fromId: 't5_23', fromName: 'SPECIMEN 5-23', toId: 't5_24', toName: 'SPECIMEN 5-24' },
    { fromId: 't5_25', fromName: 'SPECIMEN 5-25', toId: 't5_26', toName: 'SPECIMEN 5-26' },
    { fromId: 't5_27', fromName: 'SPECIMEN 5-27', toId: 't5_28', toName: 'SPECIMEN 5-28' },
  ],
};

export type SpecimenStage = 0 | 1 | 2;

export function getSpecimenStage(
  tableId: TableSlotId,
  specimenId: string,
): SpecimenStage {
  const chains = UPGRADE_CHAINS[tableId] ?? [];
  const incoming = chains.filter((c) => c.toId === specimenId);
  if (incoming.length === 0) return 0;
  const isStage2 = incoming.some((link) => chains.some((c) => c.toId === link.fromId));
  return isStage2 ? 2 : 1;
}

export function isStage2Specimen(tableId: TableSlotId, specimenId: string): boolean {
  return getSpecimenStage(tableId, specimenId) === 2;
}

export function getPreUpgradeLink(
  tableId: TableSlotId,
  specimenId: string,
): UpgradeLink | null {
  const chains = UPGRADE_CHAINS[tableId] ?? [];
  return chains.find((c) => c.toId === specimenId) ?? null;
}

export function pickTieredWildEncounter<T extends { readonly id: string; readonly spawnWeight: number }>(
  tableId: TableSlotId,
  roster: readonly T[],
  isCaught: (id: string) => boolean,
  stage1Chance?: number,
): T {
  const basicPool: T[] = [];
  const stage1Pool: T[] = [];
  for (const spec of roster) {
    const stage = getSpecimenStage(tableId, spec.id);
    if (stage === 0) {
      basicPool.push(spec);
    } else if (stage === 1) {
      stage1Pool.push(spec);
    }
  }

  const chance = stage1Chance ?? GAME_RULES.CAPTURE_STAGE1_SPAWN_CHANCE;
  let pool: readonly T[];
  if (basicPool.length > 0 && stage1Pool.length > 0) {
    pool = Math.random() < chance ? stage1Pool : basicPool;
  } else if (basicPool.length > 0) {
    pool = basicPool;
  } else if (stage1Pool.length > 0) {
    pool = stage1Pool;
  } else {
    pool = roster;
  }

  let totalWeight = 0;
  const weights = pool.map((spec) => {
    const uncaughtBoost = isCaught(spec.id) ? 1.0 : 1.45;
    const w = spec.spawnWeight * uncaughtBoost;
    totalWeight += w;
    return w;
  });

  let roll = Math.random() * totalWeight;
  for (let i = 0; i < pool.length; i++) {
    roll -= weights[i];
    if (roll <= 0) {
      return pool[i];
    }
  }
  return pool[0];
}

function getEntryForTable(
  state: GameState,
  tableId: TableSlotId,
  specimenId: string,
): { caught: boolean; variantCaught: boolean } {
  if (tableId === 'table2') return state.table2Compendium.getEntry(specimenId as Table2SpecimenId);
  if (tableId === 'table3') return state.table3Compendium.getEntry(specimenId as Table3SpecimenId);
  if (tableId === 'table4') return state.table4Compendium.getEntry(specimenId as Table4SpecimenId);
  if (tableId === 'table5') return state.table5Compendium.getEntry(specimenId as Table5SpecimenId);
  return state.table1Compendium.getEntry(specimenId as Table1SpecimenId);
}

function registerUpgradedCatch(
  state: GameState,
  tableId: TableSlotId,
  specimenId: string,
  isVariant: boolean,
): void {
  if (tableId === 'table2') {
    state.table2Compendium.markCaught(specimenId as Table2SpecimenId, isVariant);
  } else if (tableId === 'table3') {
    state.table3Compendium.markCaught(specimenId as Table3SpecimenId, isVariant);
  } else if (tableId === 'table4') {
    state.table4Compendium.markCaught(specimenId as Table4SpecimenId, isVariant);
  } else if (tableId === 'table5') {
    state.table5Compendium.markCaught(specimenId as Table5SpecimenId, isVariant);
  } else {
    state.table1Compendium.markCaught(specimenId as Table1SpecimenId, isVariant);
  }
}

export function getUpgradableCandidates(
  state: GameState,
  tableId: TableSlotId = state.activeTableId,
): UpgradeCandidate[] {
  const chains = UPGRADE_CHAINS[tableId] ?? [];
  const results: UpgradeCandidate[] = [];
  for (const link of chains) {
    const fromEntry = getEntryForTable(state, tableId, link.fromId);
    if (!fromEntry.caught) continue;
    const toEntry = getEntryForTable(state, tableId, link.toId);
    results.push({
      ...link,
      tableId,
      isVariant: fromEntry.variantCaught,
      isNewUpgrade: !toEntry.caught,
    });
  }
  results.sort((a, b) => Number(b.isNewUpgrade) - Number(a.isNewUpgrade));
  return results;
}

export function getUnupgradedCandidates(
  state: GameState,
  tableId: TableSlotId = state.activeTableId,
): UpgradeCandidate[] {
  return getUpgradableCandidates(state, tableId).filter((c) => c.isNewUpgrade);
}

interface SafeOrbSlot {
  readonly x: number;
  readonly y: number;
  readonly zone: 'upper' | 'mid' | 'lower';
}

const SAFE_ORB_SLOTS: readonly SafeOrbSlot[] = [
  { x: 96, y: 186, zone: 'upper' },
  { x: 168, y: 174, zone: 'upper' },
  { x: 238, y: 196, zone: 'upper' },
  { x: 132, y: 268, zone: 'upper' },
  { x: 218, y: 274, zone: 'upper' },
  { x: 88, y: 376, zone: 'mid' },
  { x: 168, y: 368, zone: 'mid' },
  { x: 242, y: 392, zone: 'mid' },
  { x: 124, y: 468, zone: 'mid' },
  { x: 214, y: 472, zone: 'mid' },
  { x: 108, y: 556, zone: 'lower' },
  { x: 168, y: 584, zone: 'lower' },
  { x: 224, y: 556, zone: 'lower' },
];

export class UpgradeModeController {
  phase: UpgradeModePhase = 'IDLE';
  candidate: UpgradeCandidate | null = null;
  orbs: XpOrb[] = [];
  collectedCount = 0;
  timeRemainingMs = 0;
  durationMs = 30_000;
  morphTimerMs = 0;
  readonly morphDurationMs = 2400;
  elapsedMs = 0;

  private nextOrbId = 1;
  private lastOrbZone: SafeOrbSlot['zone'] | null = null;
  private lastOrbPos: Vec2 | null = null;
  private upgradeMusicOwned = false;
  private readonly state: GameState;
  private readonly audio: RetroAudio;

  constructor(state: GameState, audio: RetroAudio) {
    this.state = state;
    this.audio = audio;
  }

  isActive(): boolean {
    return this.phase !== 'IDLE';
  }

  reset(): void {
    const wasMorphing = this.phase === 'MORPHING';
    if (this.upgradeMusicOwned) {
      this.audio.stopCaptureModeMusic();
      this.upgradeMusicOwned = false;
    }
    if (wasMorphing) {
      this.audio.setAmbientMusicDucked(false);
    }
    this.phase = 'IDLE';
    this.candidate = null;
    this.orbs = [];
    this.collectedCount = 0;
    this.timeRemainingMs = 0;
    this.morphTimerMs = 0;
    this.lastOrbZone = null;
    this.lastOrbPos = null;
  }

  private spawnNextOrb(): void {
    let pool = SAFE_ORB_SLOTS.filter((slot) => {
      if (this.lastOrbZone && slot.zone === this.lastOrbZone) return false;
      if (this.lastOrbPos && Math.hypot(slot.x - this.lastOrbPos.x, slot.y - this.lastOrbPos.y) < 95) {
        return false;
      }
      return true;
    });
    if (pool.length === 0) {
      pool = SAFE_ORB_SLOTS.filter(
        (slot) => !this.lastOrbPos || Math.hypot(slot.x - this.lastOrbPos.x, slot.y - this.lastOrbPos.y) >= 80,
      );
    }
    const slot = pool[Math.floor(Math.random() * pool.length)] ?? SAFE_ORB_SLOTS[0];
    const x = Math.max(72, Math.min(252, slot.x + (Math.random() - 0.5) * 16));
    const y = Math.max(166, Math.min(608, slot.y + (Math.random() - 0.5) * 14));
    this.lastOrbZone = slot.zone;
    this.lastOrbPos = { x, y };

    this.orbs = this.orbs.filter((o) => o.collected && o.collectFlashMs > 0);
    this.orbs.push({
      id: this.nextOrbId++,
      x,
      y,
      collected: false,
      collectFlashMs: 0,
      phaseOffset: Math.random() * Math.PI * 2,
    });
  }

  startHunt(candidate: UpgradeCandidate): void {
    this.candidate = candidate;
    this.phase = 'HUNTING';
    this.collectedCount = 0;
    this.durationMs = this.state.easyMode ? 36_000 : 30_000;
    this.timeRemainingMs = this.durationMs;
    this.morphTimerMs = 0;
    this.orbs = [];
    this.lastOrbZone = null;
    this.lastOrbPos = null;

    this.spawnNextOrb();

    this.upgradeMusicOwned = true;
    this.audio.startCaptureModeMusic(this.timeRemainingMs <= 8000);

    const secs = Math.round(this.durationMs / 1000);
    this.state.showBanner(
      `UPGRADE: ${candidate.fromName}!`,
      `COLLECT 3 XP IN ${secs}S!`,
      '#FFE066',
      '#162A4A',
      2000,
    );
  }

  step(dtMs: number, ballPositions: readonly Vec2[]): void {
    this.elapsedMs += dtMs;
    if (this.phase === 'IDLE' || !this.candidate) return;

    for (const orb of this.orbs) {
      if (orb.collectFlashMs > 0) {
        orb.collectFlashMs = Math.max(0, orb.collectFlashMs - dtMs);
      }
    }

    if (this.phase === 'HUNTING') {
      this.timeRemainingMs = Math.max(0, this.timeRemainingMs - dtMs);
      if (this.timeRemainingMs <= 8000 && !this.audio.isCaptureModeMusicUrgent()) {
        this.audio.setCaptureMusicUrgent(true);
      } else if (this.timeRemainingMs > 8000 && this.audio.isCaptureModeMusicUrgent()) {
        this.audio.setCaptureMusicUrgent(false);
      }
      if (this.timeRemainingMs <= 0) {
        this.state.showBanner(
          'UPGRADE TIME UP!',
          `${this.candidate.fromName} NEEDS MORE XP`,
          PALETTE.WHITE,
          PALETTE.MUTED,
          1700,
        );
        this.reset();
        return;
      }

      for (const orb of this.orbs) {
        if (orb.collected) continue;
        for (const bp of ballPositions) {
          if (Math.hypot(bp.x - orb.x, bp.y - orb.y) < 24) {
            orb.collected = true;
            orb.collectFlashMs = 450;
            this.collectedCount += 1;
            this.state.addScore(1000, true, orb.x, orb.y - 10, '#FFE066');
            this.audio.playXpOrbCollect(this.collectedCount - 1);

            if (this.collectedCount >= 3) {
              this.phase = 'MORPHING';
              this.morphTimerMs = 0;
              if (this.upgradeMusicOwned) {
                this.audio.stopCaptureModeMusic();
                this.upgradeMusicOwned = false;
              }
              this.audio.setAmbientMusicDucked(true);
              this.audio.playUpgradeFanfare();
              return;
            }
            this.timeRemainingMs += 15_000;
            if (this.timeRemainingMs > 8000 && this.audio.isCaptureModeMusicUrgent()) {
              this.audio.setCaptureMusicUrgent(false);
            }
            this.state.popups.push({
              x: orb.x,
              y: orb.y - 24,
              text: '+15S!',
              color: '#7CE8FF',
              lifeMs: 950,
              maxLifeMs: 950,
            });
            this.spawnNextOrb();
            return;
          }
        }
      }
      return;
    }

    if (this.phase === 'MORPHING') {
      this.morphTimerMs += dtMs;
      if (this.morphTimerMs >= this.morphDurationMs) {
        const upgraded = this.candidate;
        registerUpgradedCatch(this.state, upgraded.tableId, upgraded.toId, upgraded.isVariant);
        this.state.recordUpgradeComplete();
        this.state.addScore(10_000, false, 180, 420, '#FFE066');
        this.state.shopStore.addCredits(400);
        this.state.ballSaverRemainingMs = Math.max(
          this.state.ballSaverRemainingMs,
          GAME_RULES.EASY_MODE_EXIT_SAVER_MS,
        );
        this.state.showBanner(
          `UPGRADED! ${upgraded.isVariant ? '* ' : ''}${upgraded.toName}!`,
          '+10,000 PTS  +400 CR  INDEX UP!',
          PALETTE.WHITE,
          '#1E6E43',
          2600,
        );
        this.audio.setAmbientMusicDucked(false);
        this.reset();
      }
    }
  }
}
