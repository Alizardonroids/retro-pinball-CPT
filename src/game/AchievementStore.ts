import { GAME_RULES } from '../config/constants';
import type { MitreTCodeId } from '../config/cptConfig';
import type { TableSlotId } from '../config/tables';
import {
  ACHIEVEMENT_CATALOG,
  type AchievementId,
  type AchievementSpec,
} from './AchievementData';
import { isPlainObject, safeInt } from './storageSanitizers';

export type CareerCounterKey =
  | 'upgrades'
  | 'bossWins'
  | 'normalBossWins'
  | 'martPurchases'
  | 'rouletteSpins'
  | 'extraBalls'
  | 'kickbackSaves'
  | 'maxCombo'
  | 'maxBallStage'
  | 'table1BossWins'
  | 'table2BossWins'
  | 'table3BossWins'
  | 'table4BossWins'
  | 'table5BossWins';

export type CareerCounters = Record<CareerCounterKey, number>;

interface PersistedMitreData {
  unlocked: Partial<Record<AchievementId, number>>;
  taskCounts: Partial<Record<AchievementId, number>>;
  counters: Partial<CareerCounters>;
}

export interface AchievementEvalSnapshot {
  readonly activeTableId: TableSlotId;
  readonly score: number;
  readonly easyMode: boolean;
  readonly comboCount: number;
  readonly ballColorIndex: number;
  readonly runChallengesDoneCount: number;
  readonly highScoresByTable: Record<TableSlotId, { normal: number; easy: number }>;
  readonly dexCaughtByTable: Record<TableSlotId, number>;
  readonly totalDexCaught: number;
  readonly totalVariantsCaught: number;
}

export interface AchievementSummary {
  readonly unlockedCount: number;
  readonly totalCount: number;
  readonly percent: number;
  readonly bronzeCount: number;
  readonly silverCount: number;
  readonly goldCount: number;
}

function defaultCounters(): CareerCounters {
  return {
    upgrades: 0,
    bossWins: 0,
    normalBossWins: 0,
    martPurchases: 0,
    rouletteSpins: 0,
    extraBalls: 0,
    kickbackSaves: 0,
    maxCombo: 0,
    maxBallStage: 0,
    table1BossWins: 0,
    table2BossWins: 0,
    table3BossWins: 0,
    table4BossWins: 0,
    table5BossWins: 0,
  };
}

export class AchievementStore {
  private unlocked: Partial<Record<AchievementId, number>> = {};
  private taskCounts: Partial<Record<AchievementId, number>> = {};
  private counters: CareerCounters = defaultCounters();

  constructor() {
    this.load();
  }

  private load(): void {
    try {
      const raw = window.localStorage.getItem(GAME_RULES.CPT_MITRE_ACHIEVEMENTS_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as unknown;
      if (!isPlainObject(parsed)) return;

      if (isPlainObject(parsed.unlocked)) {
        const sanitized: Partial<Record<AchievementId, number>> = {};
        for (const spec of ACHIEVEMENT_CATALOG) {
          if (!Object.prototype.hasOwnProperty.call(parsed.unlocked, spec.id)) continue;
          const ts = safeInt(parsed.unlocked[spec.id], 1, 9_999_999_999_999, 0);
          if (ts > 0) sanitized[spec.id] = ts;
        }
        this.unlocked = sanitized;
      }

      if (isPlainObject(parsed.taskCounts)) {
        const sanitizedCounts: Partial<Record<AchievementId, number>> = {};
        for (const spec of ACHIEVEMENT_CATALOG) {
          if (!Object.prototype.hasOwnProperty.call(parsed.taskCounts, spec.id)) continue;
          sanitizedCounts[spec.id] = safeInt(parsed.taskCounts[spec.id], 0, 999_999, 0);
        }
        this.taskCounts = sanitizedCounts;
      }

      if (isPlainObject(parsed.counters)) {
        const base = defaultCounters();
        for (const key of Object.keys(base) as CareerCounterKey[]) {
          if (!Object.prototype.hasOwnProperty.call(parsed.counters, key)) continue;
          base[key] = safeInt(parsed.counters[key], 0, 999_999_999, 0);
        }
        this.counters = base;
      }
    } catch {
      // Ignore corrupt storage
    }
  }

  private save(): void {
    try {
      const payload: PersistedMitreData = {
        unlocked: this.unlocked,
        taskCounts: this.taskCounts,
        counters: this.counters,
      };
      window.localStorage.setItem(
        GAME_RULES.CPT_MITRE_ACHIEVEMENTS_STORAGE_KEY,
        JSON.stringify(payload),
      );
    } catch {
      // Ignore storage quota errors
    }
  }

  isUnlocked(id: AchievementId): boolean {
    return typeof this.unlocked[id] === 'number';
  }

  getUnlockedAt(id: AchievementId): number | null {
    return this.unlocked[id] ?? null;
  }

  getTaskCount(id: AchievementId): number {
    return this.taskCounts[id] ?? 0;
  }

  getCounter(key: CareerCounterKey): number {
    return this.counters[key];
  }

  incrementCounter(key: CareerCounterKey, delta = 1): void {
    if (delta <= 0) return;
    this.counters[key] += delta;
    this.save();
  }

  recordPeak(key: 'maxCombo' | 'maxBallStage', value: number): void {
    if (value > this.counters[key]) {
      this.counters[key] = value;
      this.save();
    }
  }

  /**
   * Unlocks a MITRE T-code achievement directly from mission task completion.
   * Returns the AchievementSpec if newly unlocked, or null if already unlocked.
   */
  unlockMitreCode(id: MitreTCodeId): AchievementSpec | null {
    const spec = ACHIEVEMENT_CATALOG.find((a) => a.id === id);
    if (!spec) return null;
    this.taskCounts[id] = (this.taskCounts[id] ?? 0) + 1;
    if (this.isUnlocked(id)) {
      this.save();
      return null;
    }
    this.unlocked[id] = Date.now();
    this.save();
    return spec;
  }

  recordMitreTask(id: MitreTCodeId): AchievementSpec | null {
    return this.unlockMitreCode(id);
  }

  getSummary(): AchievementSummary {
    let unlockedCount = 0;
    let bronzeCount = 0;
    let silverCount = 0;
    let goldCount = 0;
    for (const spec of ACHIEVEMENT_CATALOG) {
      if (this.isUnlocked(spec.id)) {
        unlockedCount += 1;
        if (spec.tier === 'bronze') bronzeCount += 1;
        else if (spec.tier === 'silver') silverCount += 1;
        else goldCount += 1;
      }
    }
    const totalCount = ACHIEVEMENT_CATALOG.length;
    return {
      unlockedCount,
      totalCount,
      percent: totalCount > 0 ? Math.round((unlockedCount / totalCount) * 100) : 0,
      bronzeCount,
      silverCount,
      goldCount,
    };
  }

  getProgress(
    spec: AchievementSpec,
    _snapshot?: AchievementEvalSnapshot,
  ): { current: number; target: number } {
    if (this.isUnlocked(spec.id)) {
      return { current: spec.target, target: spec.target };
    }
    return { current: Math.min(spec.target, this.taskCounts[spec.id] ?? 0), target: spec.target };
  }

  evaluate(snapshot: AchievementEvalSnapshot): AchievementSpec[] {
    let changed = false;
    if (snapshot.comboCount > this.counters.maxCombo) {
      this.counters.maxCombo = snapshot.comboCount;
      changed = true;
    }
    if (snapshot.ballColorIndex > this.counters.maxBallStage) {
      this.counters.maxBallStage = snapshot.ballColorIndex;
      changed = true;
    }

    const newlyUnlocked: AchievementSpec[] = [];
    const tryUnlock = (id: AchievementId): void => {
      if (this.isUnlocked(id)) return;
      const spec = ACHIEVEMENT_CATALOG.find((a) => a.id === id);
      if (!spec) return;
      this.unlocked[id] = Date.now();
      this.taskCounts[id] = Math.max(1, this.taskCounts[id] ?? 0);
      newlyUnlocked.push(spec);
      changed = true;
    };

    // Secondary gameplay triggers for non-linear T-codes
    if (snapshot.activeTableId === 'table1') {
      if (snapshot.comboCount >= 5 || this.counters.table1BossWins > 0) {
        tryUnlock('T1053');
      }
      if (snapshot.ballColorIndex >= 2 || this.counters.table1BossWins > 0) {
        tryUnlock('T1021');
      }
    } else if (snapshot.activeTableId === 'table2') {
      if (snapshot.score >= 25_000 || this.counters.table2BossWins > 0) {
        tryUnlock('T1059');
      }
      if (snapshot.ballColorIndex >= 3) {
        tryUnlock('T1078');
      }
    } else if (snapshot.activeTableId === 'table3') {
      if (snapshot.runChallengesDoneCount >= 1 || this.counters.table3BossWins > 0) {
        tryUnlock('T1490');
      }
      if (snapshot.score >= 25_000 || snapshot.ballColorIndex >= 3) {
        tryUnlock('T1567');
      }
    }

    if (changed) this.save();
    return newlyUnlocked;
  }
}
