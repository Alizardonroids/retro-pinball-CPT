import type { RetroAudio } from '../audio/RetroAudio';
import { GAME_RULES } from '../config/constants';
import { PALETTE } from '../config/palette';
import type { TableSlotId } from '../config/tables';
import type { GameState } from './GameState';
import { TABLE1_SPECIMEN_BY_ID } from './Table1CompendiumData';
import { TABLE2_SPECIMEN_BY_ID, type Table2SpecimenId } from './Table2CompendiumData';
import { TABLE3_SPECIMEN_BY_ID, type Table3SpecimenId } from './Table3CompendiumData';
import type { Table4SpecimenId } from './Table4CompendiumData';
import { TABLE5_SPECIMEN_BY_ID, type Table5SpecimenId } from './Table5CompendiumData';
import type { Table1SpecimenId, Vec2 } from './types';

function makeLazyLink(
  fromId: string,
  toId: string,
  lookup: () => Record<string, { readonly name: string }>,
): UpgradeLink {
  return {
    fromId,
    get fromName() {
      return lookup()[fromId]?.name ?? fromId;
    },
    toId,
    get toName() {
      return lookup()[toId]?.name ?? toId;
    },
  };
}

function t1Link(fromId: Table1SpecimenId, toId: Table1SpecimenId): UpgradeLink {
  return makeLazyLink(fromId, toId, () => TABLE1_SPECIMEN_BY_ID);
}

function t2Link(fromId: Table2SpecimenId, toId: Table2SpecimenId): UpgradeLink {
  return makeLazyLink(fromId, toId, () => TABLE2_SPECIMEN_BY_ID);
}

function t3Link(fromId: Table3SpecimenId, toId: Table3SpecimenId): UpgradeLink {
  return makeLazyLink(fromId, toId, () => TABLE3_SPECIMEN_BY_ID);
}

function t5Link(fromId: Table5SpecimenId, toId: Table5SpecimenId): UpgradeLink {
  return makeLazyLink(fromId, toId, () => TABLE5_SPECIMEN_BY_ID);
}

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
    t1Link('t1_01', 't1_02'),
    t1Link('t1_02', 't1_03'),
    t1Link('t1_04', 't1_05'),
    t1Link('t1_06', 't1_07'),
    t1Link('t1_07', 't1_08'),
    t1Link('t1_09', 't1_10'),
    t1Link('t1_11', 't1_12'),
    t1Link('t1_13', 't1_14'),
    t1Link('t1_15', 't1_16'),
    t1Link('t1_17', 't1_18'),
    t1Link('t1_19', 't1_20'),
    t1Link('t1_22', 't1_23'),
    t1Link('t1_24', 't1_25'),
    t1Link('t1_27', 't1_28'),
    t1Link('t1_30', 't1_31'),
  ],
  table2: [
    t2Link('t2_01', 't2_02'),
    t2Link('t2_02', 't2_03'),
    t2Link('t2_04', 't2_05'),
    t2Link('t2_06', 't2_07'),
    t2Link('t2_08', 't2_09'),
    t2Link('t2_11', 't2_12'),
    t2Link('t2_14', 't2_15'),
    t2Link('t2_15', 't2_16'),
    t2Link('t2_17', 't2_18'),
    t2Link('t2_19', 't2_20'),
    t2Link('t2_21', 't2_10'),
  ],
  table3: [
    t3Link('t3_13', 't3_01'),
    t3Link('t3_01', 't3_02'),
    t3Link('t3_03', 't3_04'),
    t3Link('t3_04', 't3_23'),
    t3Link('t3_05', 't3_06'),
    t3Link('t3_08', 't3_09'),
    t3Link('t3_11', 't3_12'),
    t3Link('t3_14', 't3_15'),
    t3Link('t3_15', 't3_16'),
    t3Link('t3_17', 't3_07'),
    t3Link('t3_07', 't3_24'),
    t3Link('t3_19', 't3_20'),
    t3Link('t3_20', 't3_21'),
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
    t5Link('t5_01', 't5_02'),
    t5Link('t5_02', 't5_29'),
    t5Link('t5_03', 't5_07'),
    t5Link('t5_04', 't5_08'),
    t5Link('t5_05', 't5_06'),
    t5Link('t5_10', 't5_30'),
    t5Link('t5_12', 't5_13'),
    t5Link('t5_13', 't5_14'),
    t5Link('t5_15', 't5_16'),
    t5Link('t5_16', 't5_17'),
    t5Link('t5_20', 't5_21'),
    t5Link('t5_21', 't5_22'),
    t5Link('t5_23', 't5_24'),
    t5Link('t5_25', 't5_26'),
    t5Link('t5_27', 't5_28'),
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
      `COLLECT 3 TTP IN ${secs}S!`,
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
          `${this.candidate.fromName} NEEDS MORE TTP`,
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
        this.state.shopStore.addCredits(200);
        this.state.ballSaverRemainingMs = Math.max(
          this.state.ballSaverRemainingMs,
          GAME_RULES.EASY_MODE_EXIT_SAVER_MS,
        );
        this.state.showBanner(
          `ESCALATED! ${upgraded.isVariant ? '* ' : ''}${upgraded.toName}!`,
          '+10,000 PTS  +200 CR  INDEX UP!',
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
