import { TABLE_CATALOG, type TableSlotId } from '../config/tables';
import { isIsoDateKey, isPlainObject, safeBool, safeInt } from './storageSanitizers';

const DAILY_STORAGE_KEY = 'retro-pinball-baseline:daily:v1';

export type DailyGoalKind =
  | 'tableScore'
  | 'tableCapture'
  | 'combo'
  | 'ballStage'
  | 'kickback'
  | 'bossWin'
  | 'upgrade'
  | 'roulette'
  | 'fullEmblem'
  | 'shopBuy';

export interface DailyChallengeSpec {
  readonly id: string;
  readonly title: string;
  readonly description: string;
  readonly kind: DailyGoalKind;
  readonly target: number;
  readonly tableId?: TableSlotId;
}

export interface DailyChallengeStatus {
  readonly dateKey: string;
  readonly spec: DailyChallengeSpec;
  readonly progress: number;
  readonly completed: boolean;
  readonly rewardCredits: number;
  readonly streak: number;
}

interface PersistedDailyState {
  dateKey: string;
  progress: number;
  completed: boolean;
  streak: number;
  lastCompletedDate: string | null;
}

export const DAILY_CHALLENGE_POOL: readonly DailyChallengeSpec[] = [
  { id: 't1_score_25k', title: 'TABLE 1 RUN', description: 'Score 25,000+ pts in one run on Table 1', kind: 'tableScore', target: 25_000, tableId: 'table1' },
  { id: 't2_score_25k', title: 'TABLE 2 RUN', description: 'Score 25,000+ pts in one run on Table 2', kind: 'tableScore', target: 25_000, tableId: 'table2' },
  { id: 't3_score_25k', title: 'TABLE 3 RUN', description: 'Score 25,000+ pts in one run on Table 3', kind: 'tableScore', target: 25_000, tableId: 'table3' },
  { id: 't4_score_25k', title: 'MOCK MISSION RUN', description: 'Score 25,000+ pts in one run on Mock Mission', kind: 'tableScore', target: 25_000, tableId: 'table4' },
  { id: 't5_score_25k', title: 'TABLE 5 RUN', description: 'Score 25,000+ pts in one run on Table 5', kind: 'tableScore', target: 25_000, tableId: 'table5' },
  { id: 't1_cap_2', title: 'TABLE 1 SCOUT', description: 'Capture 2 specimens on Table 1 today', kind: 'tableCapture', target: 2, tableId: 'table1' },
  { id: 't2_cap_2', title: 'TABLE 2 SCOUT', description: 'Capture 2 specimens on Table 2 today', kind: 'tableCapture', target: 2, tableId: 'table2' },
  { id: 't3_cap_2', title: 'TABLE 3 SCOUT', description: 'Capture 2 specimens on Table 3 today', kind: 'tableCapture', target: 2, tableId: 'table3' },
  { id: 't4_cap_2', title: 'MOCK RANGE SCOUT', description: 'Capture 2 OpFor targets on Mock Mission today', kind: 'tableCapture', target: 2, tableId: 'table4' },
  { id: 't5_cap_2', title: 'TABLE 5 SCOUT', description: 'Capture 2 specimens on Table 5 today', kind: 'tableCapture', target: 2, tableId: 'table5' },
  { id: 'combo_4x', title: 'COMBO STREAK', description: 'Hit a 4x major-shot combo on any table', kind: 'combo', target: 4 },
  { id: 'tier3_ball_stage', title: 'TIER 3 UPGRADE', description: 'Upgrade your pinball to Tier 3 (3x) or higher', kind: 'ballStage', target: 2 },
  { id: 'kickback_2', title: 'OUTLANE GUARD', description: 'Trigger 2 Outlane Kickback saves today', kind: 'kickback', target: 2 },
  { id: 'boss_win_1', title: 'BOSS DUEL', description: 'Defeat any Table Boss in a Boss Arena today', kind: 'bossWin', target: 1 },
  { id: 'upgrade_1', title: 'DAILY UPGRADE', description: 'Complete 1 TTP Upgrade Mode session today', kind: 'upgrade', target: 1 },
  { id: 'roulette_2', title: 'ROULETTE SPIN', description: 'Spin Table 1 Center Roulette 2 times today', kind: 'roulette', target: 2, tableId: 'table1' },
  { id: 'full_emblem_1', title: 'EMBLEM SWEEP', description: 'Clear all 3 Run Challenges in a single game', kind: 'fullEmblem', target: 3 },
  { id: 'shop_buy_2', title: 'ARMORY RUN', description: 'Unlock 2 perks in the table Armory today', kind: 'shopBuy', target: 2 },
];

const PLAYABLE_TABLE_IDS = new Set<TableSlotId>(
  TABLE_CATALOG.filter((t) => t.status === 'playable').map((t) => t.id),
);

const ACTIVE_DAILY_CHALLENGE_POOL: readonly DailyChallengeSpec[] = DAILY_CHALLENGE_POOL.filter(
  (c) => !c.tableId || PLAYABLE_TABLE_IDS.has(c.tableId),
);

function formatLocalDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getYesterdayDateKey(now: Date): string {
  const prev = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  return formatLocalDateKey(prev);
}

function hashDateKey(dateKey: string): number {
  let hash = 2166136261;
  for (let i = 0; i < dateKey.length; i++) {
    hash ^= dateKey.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export class DailyChallengeStore {
  private state: PersistedDailyState;

  constructor() {
    this.state = this.load();
    this.syncToToday();
  }

  private load(): PersistedDailyState {
    const today = formatLocalDateKey(new Date());
    const fallback: PersistedDailyState = {
      dateKey: today,
      progress: 0,
      completed: false,
      streak: 0,
      lastCompletedDate: null,
    };
    try {
      const raw = window.localStorage.getItem(DAILY_STORAGE_KEY);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw) as unknown;
      if (!isPlainObject(parsed)) return fallback;
      return {
        dateKey: isIsoDateKey(parsed.dateKey) ? parsed.dateKey : today,
        progress: safeInt(parsed.progress, 0, 999_999_999, 0),
        completed: safeBool(parsed.completed, false),
        streak: safeInt(parsed.streak, 0, 9_999, 0),
        lastCompletedDate: isIsoDateKey(parsed.lastCompletedDate) ? parsed.lastCompletedDate : null,
      };
    } catch {
      return fallback;
    }
  }

  private save(): void {
    try {
      window.localStorage.setItem(DAILY_STORAGE_KEY, JSON.stringify(this.state));
    } catch {
      // Ignore storage errors
    }
  }

  private syncToToday(): void {
    const now = new Date();
    const today = formatLocalDateKey(now);
    if (this.state.dateKey !== today) {
      const yesterday = getYesterdayDateKey(now);
      const streakAlive = this.state.lastCompletedDate === yesterday;
      this.state = {
        dateKey: today,
        progress: 0,
        completed: false,
        streak: streakAlive ? this.state.streak : 0,
        lastCompletedDate: this.state.lastCompletedDate,
      };
      this.save();
    }
  }

  private getSpecForDate(dateKey: string): DailyChallengeSpec {
    const pool =
      ACTIVE_DAILY_CHALLENGE_POOL.length > 0 ? ACTIVE_DAILY_CHALLENGE_POOL : DAILY_CHALLENGE_POOL;
    const idx = hashDateKey(dateKey) % pool.length;
    return pool[idx] ?? pool[0];
  }

  private computeReward(streak: number): number {
    return Math.min(500, 250 + Math.max(0, streak) * 50);
  }

  getStatus(): DailyChallengeStatus {
    this.syncToToday();
    const spec = this.getSpecForDate(this.state.dateKey);
    const displayStreak = this.state.streak;
    return {
      dateKey: this.state.dateKey,
      spec,
      progress: Math.min(spec.target, this.state.progress),
      completed: this.state.completed,
      rewardCredits: this.computeReward(
        this.state.completed ? Math.max(0, displayStreak - 1) : displayStreak,
      ),
      streak: displayStreak,
    };
  }

  recordEvent(
    kind: DailyGoalKind,
    value: number,
    tableId?: TableSlotId,
    mode: 'increment' | 'peak' = 'increment',
  ): { completedNow: boolean; status: DailyChallengeStatus; payout: number } {
    this.syncToToday();
    const spec = this.getSpecForDate(this.state.dateKey);
    if (this.state.completed || spec.kind !== kind) {
      return { completedNow: false, status: this.getStatus(), payout: 0 };
    }
    if (spec.tableId && tableId && spec.tableId !== tableId) {
      return { completedNow: false, status: this.getStatus(), payout: 0 };
    }

    const nextProgress =
      mode === 'peak'
        ? Math.max(this.state.progress, Math.floor(value))
        : this.state.progress + Math.max(0, Math.floor(value));

    if (nextProgress === this.state.progress) {
      return { completedNow: false, status: this.getStatus(), payout: 0 };
    }

    this.state.progress = Math.min(spec.target, nextProgress);

    if (this.state.progress >= spec.target) {
      const now = new Date();
      const yesterday = getYesterdayDateKey(now);
      const nextStreak = this.state.lastCompletedDate === yesterday ? this.state.streak + 1 : 1;
      const payout = this.computeReward(nextStreak - 1);
      this.state.completed = true;
      this.state.streak = nextStreak;
      this.state.lastCompletedDate = this.state.dateKey;
      this.save();
      return { completedNow: true, status: this.getStatus(), payout };
    }

    this.save();
    return { completedNow: false, status: this.getStatus(), payout: 0 };
  }
}
