import { GAME_RULES } from '../config/constants';
import {
  DAILY_DRILL_BONUS_CR,
  getQuestionById,
  KNOWLEDGE_QUESTION_CATALOG,
  KNOWLEDGE_TIER_MASTERY_CR,
  type KnowledgeDomain,
  type KnowledgePillar,
  type KnowledgeQuestionSpec,
  type KnowledgeTier,
} from '../config/knowledgeCatalog';
import { isIsoDateKey, isPlainObject, safeBool, safeInt } from './storageSanitizers';

export type KnowledgeCertRank = 'TRAINEE' | 'ANALYST' | 'SENIOR' | 'LEAD' | 'CPT MASTER';
export type PreferredKnowledgeTier = 'adaptive' | KnowledgeTier;
export type AdaptiveCheckContext = 'phase_exec' | 'phase_post' | 'armory_bounty' | 'boss_breach';

export interface QuestionProgress {
  attempts: number;
  correct: number;
  streak: number;
  mastered: boolean;
  lastSeenAt: number;
}

export interface RecordAnswerResult {
  firstTimeMastered: boolean;
  masteryCredits: number;
  streak: number;
  mastered: boolean;
}

export interface DailyDrillCompletionResult {
  awarded: boolean;
  bonusCredits: number;
  streak: number;
}

export interface KnowledgeSummary {
  masteredCount: number;
  totalCount: number;
  percent: number;
  totalAttempts: number;
  totalCorrect: number;
  accuracyPercent: number;
  missedCount: number;
  certRank: KnowledgeCertRank;
  byDomain: Record<KnowledgeDomain, { mastered: number; total: number }>;
  byPillar: Record<KnowledgePillar, { mastered: number; total: number }>;
}

const VALID_TIERS: ReadonlySet<string> = new Set(['adaptive', 'analyst', 'senior', 'lead']);
const ALL_DOMAINS: readonly KnowledgeDomain[] = [
  'table1',
  'table2',
  'table3',
  'table4',
  'table5',
  'shared',
];
const ALL_PILLARS: readonly KnowledgePillar[] = ['mitre_ttp', 'apt_malware', 'tool_cli', 'triage_log'];

function createDefaultProgress(): QuestionProgress {
  return {
    attempts: 0,
    correct: 0,
    streak: 0,
    mastered: false,
    lastSeenAt: 0,
  };
}

export function getLocalDateKey(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function computeCertRank(percent: number): KnowledgeCertRank {
  if (percent >= 90) return 'CPT MASTER';
  if (percent >= 70) return 'LEAD';
  if (percent >= 45) return 'SENIOR';
  if (percent >= 20) return 'ANALYST';
  return 'TRAINEE';
}

export class KnowledgeStore {
  private inRunChecksEnabled = true;
  private preferredTier: PreferredKnowledgeTier = 'adaptive';
  private lastDailyDrillDate: string | null = null;
  private dailyDrillStreak = 0;
  private progress: Record<string, QuestionProgress> = {};

  constructor() {
    this.load();
  }

  private getStorageKey(): string {
    return GAME_RULES.CPT_KNOWLEDGE_STORAGE_KEY;
  }

  private load(): void {
    try {
      const raw = window.localStorage.getItem(this.getStorageKey());
      if (!raw) return;
      const parsed = JSON.parse(raw) as unknown;
      if (!isPlainObject(parsed)) return;

      this.inRunChecksEnabled = safeBool(parsed.inRunChecksEnabled, true);
      const rawTier = typeof parsed.preferredTier === 'string' ? parsed.preferredTier : '';
      this.preferredTier = VALID_TIERS.has(rawTier)
        ? (rawTier as PreferredKnowledgeTier)
        : 'adaptive';
      this.lastDailyDrillDate = isIsoDateKey(parsed.lastDailyDrillDate)
        ? parsed.lastDailyDrillDate
        : null;
      this.dailyDrillStreak = safeInt(parsed.dailyDrillStreak, 0, 99_999, 0);

      const loaded: Record<string, QuestionProgress> = {};
      if (isPlainObject(parsed.progress)) {
        for (const q of KNOWLEDGE_QUESTION_CATALOG) {
          const entry = parsed.progress[q.id];
          if (!isPlainObject(entry)) continue;
          const attempts = safeInt(entry.attempts, 0, 99_999, 0);
          const correct = safeInt(entry.correct, 0, attempts, 0);
          const streak = safeInt(entry.streak, 0, attempts, 0);
          const mastered = safeBool(entry.mastered, correct > 0);
          const lastSeenAt = safeInt(entry.lastSeenAt, 0, Number.MAX_SAFE_INTEGER, 0);
          if (attempts > 0 || mastered) {
            loaded[q.id] = { attempts, correct, streak, mastered, lastSeenAt };
          }
        }
      }
      this.progress = loaded;
    } catch {
      // Ignore corrupt storage
    }
  }

  private save(): void {
    try {
      window.localStorage.setItem(
        this.getStorageKey(),
        JSON.stringify({
          inRunChecksEnabled: this.inRunChecksEnabled,
          preferredTier: this.preferredTier,
          lastDailyDrillDate: this.lastDailyDrillDate,
          dailyDrillStreak: this.dailyDrillStreak,
          progress: this.progress,
        }),
      );
    } catch {
      // Ignore quota errors
    }
  }

  isInRunChecksEnabled(): boolean {
    return this.inRunChecksEnabled;
  }

  setInRunChecksEnabled(enabled: boolean): void {
    this.inRunChecksEnabled = Boolean(enabled);
    this.save();
  }

  getPreferredTier(): PreferredKnowledgeTier {
    return this.preferredTier;
  }

  setPreferredTier(tier: PreferredKnowledgeTier): void {
    if (!VALID_TIERS.has(tier)) return;
    this.preferredTier = tier;
    this.save();
  }

  getQuestionProgress(questionId: string): QuestionProgress {
    const existing = this.progress[questionId];
    return existing ? { ...existing } : createDefaultProgress();
  }

  recordAnswer(questionId: string, isCorrect: boolean, nowMs = Date.now()): RecordAnswerResult {
    const spec = getQuestionById(questionId);
    if (!spec) {
      return { firstTimeMastered: false, masteryCredits: 0, streak: 0, mastered: false };
    }
    const prev = this.progress[questionId] ?? createDefaultProgress();
    const attempts = prev.attempts + 1;
    const correct = isCorrect ? prev.correct + 1 : prev.correct;
    const streak = isCorrect ? prev.streak + 1 : 0;
    const firstTimeMastered = isCorrect && !prev.mastered;
    const mastered = prev.mastered || isCorrect;
    const masteryCredits = firstTimeMastered ? KNOWLEDGE_TIER_MASTERY_CR[spec.tier] : 0;

    this.progress[questionId] = {
      attempts,
      correct,
      streak,
      mastered,
      lastSeenAt: Math.max(0, Math.floor(nowMs)),
    };
    this.save();

    return { firstTimeMastered, masteryCredits, streak, mastered };
  }

  isDailyDrillCompletedToday(now: Date = new Date()): boolean {
    return this.lastDailyDrillDate === getLocalDateKey(now);
  }

  getDailyDrillStreak(): number {
    return this.dailyDrillStreak;
  }

  completeDailyDrill(now: Date = new Date()): DailyDrillCompletionResult {
    const todayKey = getLocalDateKey(now);
    if (this.lastDailyDrillDate === todayKey) {
      return { awarded: false, bonusCredits: 0, streak: this.dailyDrillStreak };
    }
    const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
    const yesterdayKey = getLocalDateKey(yesterday);
    this.dailyDrillStreak = this.lastDailyDrillDate === yesterdayKey ? this.dailyDrillStreak + 1 : 1;
    this.lastDailyDrillDate = todayKey;
    this.save();
    return { awarded: true, bonusCredits: DAILY_DRILL_BONUS_CR, streak: this.dailyDrillStreak };
  }

  private getPriorityBucket(questionId: string): number {
    const p = this.progress[questionId];
    if (!p || p.attempts === 0) return 1; // Unseen
    if (p.streak === 0) return 0; // Previously missed — highest priority
    if (p.streak === 1) return 2; // Learning
    return 3; // Mastered (streak >= 2)
  }

  private resolveAdaptiveTiers(adaptiveContext?: AdaptiveCheckContext): readonly KnowledgeTier[] {
    if (adaptiveContext === 'phase_exec' || adaptiveContext === 'armory_bounty') {
      return ['analyst', 'senior'];
    }
    if (adaptiveContext === 'phase_post' || adaptiveContext === 'boss_breach') {
      return ['senior', 'lead'];
    }
    const pct = this.getSummary().percent;
    if (pct < 30) return ['analyst'];
    if (pct < 70) return ['senior'];
    return ['lead'];
  }

  selectQuestion(options: {
    domain?: KnowledgeDomain | 'all';
    includeSharedFallback?: boolean;
    tier?: PreferredKnowledgeTier;
    adaptiveContext?: AdaptiveCheckContext;
    preferredPillars?: readonly KnowledgePillar[];
    excludeIds?: ReadonlySet<string>;
  } = {}): KnowledgeQuestionSpec {
    const {
      domain = 'all',
      includeSharedFallback = false,
      tier = this.preferredTier,
      adaptiveContext,
      preferredPillars,
      excludeIds,
    } = options;

    let pool: KnowledgeQuestionSpec[];
    if (domain === 'all') {
      pool = [...KNOWLEDGE_QUESTION_CATALOG];
    } else {
      const domainOnly = KNOWLEDGE_QUESTION_CATALOG.filter((q) => q.domain === domain);
      const nonExcludedDomain = excludeIds
        ? domainOnly.filter((q) => !excludeIds.has(q.id))
        : domainOnly;
      if (nonExcludedDomain.length > 0 || !includeSharedFallback || domain === 'shared') {
        pool = nonExcludedDomain.length > 0 ? nonExcludedDomain : domainOnly;
      } else {
        const sharedPool = KNOWLEDGE_QUESTION_CATALOG.filter((q) => q.domain === 'shared');
        const nonExcludedShared = excludeIds
          ? sharedPool.filter((q) => !excludeIds.has(q.id))
          : sharedPool;
        pool = nonExcludedShared.length > 0 ? nonExcludedShared : [...domainOnly, ...sharedPool];
      }
    }

    if (excludeIds && excludeIds.size > 0) {
      const filtered = pool.filter((q) => !excludeIds.has(q.id));
      if (filtered.length > 0) {
        pool = filtered;
      }
    }

    // Apply tier filter when possible
    const targetTiers: readonly KnowledgeTier[] =
      tier === 'adaptive' ? this.resolveAdaptiveTiers(adaptiveContext) : [tier];
    const tierFiltered = pool.filter((q) => targetTiers.includes(q.tier));
    if (tierFiltered.length > 0) {
      pool = tierFiltered;
    }

    // Spaced-repetition bucket selection (0=missed, 1=unseen, 2=learning, 3=mastered)
    let bestBucket = Infinity;
    for (const q of pool) {
      const b = this.getPriorityBucket(q.id);
      if (b < bestBucket) bestBucket = b;
    }
    let bucketPool = pool.filter((q) => this.getPriorityBucket(q.id) === bestBucket);

    if (preferredPillars && preferredPillars.length > 0) {
      const pillarMatch = bucketPool.filter((q) => preferredPillars.includes(q.pillar));
      if (pillarMatch.length > 0) {
        bucketPool = pillarMatch;
      }
    }

    // Order by oldest lastSeenAt first (with small tie-breaker randomization among equal timestamps)
    let minSeen = Infinity;
    for (const q of bucketPool) {
      const t = this.progress[q.id]?.lastSeenAt ?? 0;
      if (t < minSeen) minSeen = t;
    }
    const oldestPool = bucketPool.filter(
      (q) => (this.progress[q.id]?.lastSeenAt ?? 0) === minSeen,
    );
    const chosen = oldestPool[Math.floor(Math.random() * oldestPool.length)];
    return chosen ?? bucketPool[0] ?? KNOWLEDGE_QUESTION_CATALOG[0];
  }

  selectDrillSet(options: {
    domain: KnowledgeDomain | 'all';
    tier: PreferredKnowledgeTier;
    count?: number;
    missedOnly?: boolean;
  }): KnowledgeQuestionSpec[] {
    const count = Math.max(1, Math.min(20, Math.floor(options.count ?? 5)));
    if (options.missedOnly) {
      const missed = KNOWLEDGE_QUESTION_CATALOG.filter((q) => {
        if (options.domain !== 'all' && q.domain !== options.domain) return false;
        const p = this.progress[q.id];
        return Boolean(p && p.attempts > 0 && p.streak === 0);
      });
      missed.sort(
        (a, b) =>
          (this.progress[a.id]?.lastSeenAt ?? 0) - (this.progress[b.id]?.lastSeenAt ?? 0),
      );
      return missed.slice(0, count);
    }

    const picked: KnowledgeQuestionSpec[] = [];
    const excludeIds = new Set<string>();
    const maxCount = Math.min(
      count,
      options.domain === 'all'
        ? KNOWLEDGE_QUESTION_CATALOG.length
        : KNOWLEDGE_QUESTION_CATALOG.filter((q) => q.domain === options.domain).length,
    );
    for (let i = 0; i < maxCount; i++) {
      const q = this.selectQuestion({
        domain: options.domain,
        includeSharedFallback: false,
        tier: options.tier,
        excludeIds,
      });
      if (excludeIds.has(q.id)) break;
      excludeIds.add(q.id);
      picked.push(q);
    }
    return picked;
  }

  getSummary(): KnowledgeSummary {
    const byDomain = {} as Record<KnowledgeDomain, { mastered: number; total: number }>;
    for (const d of ALL_DOMAINS) byDomain[d] = { mastered: 0, total: 0 };

    const byPillar = {} as Record<KnowledgePillar, { mastered: number; total: number }>;
    for (const p of ALL_PILLARS) byPillar[p] = { mastered: 0, total: 0 };

    let masteredCount = 0;
    let totalAttempts = 0;
    let totalCorrect = 0;
    let missedCount = 0;

    for (const q of KNOWLEDGE_QUESTION_CATALOG) {
      byDomain[q.domain].total += 1;
      byPillar[q.pillar].total += 1;
      const prog = this.progress[q.id];
      if (!prog) continue;
      totalAttempts += prog.attempts;
      totalCorrect += prog.correct;
      if (prog.mastered) {
        masteredCount += 1;
        byDomain[q.domain].mastered += 1;
        byPillar[q.pillar].mastered += 1;
      }
      if (prog.attempts > 0 && prog.streak === 0) {
        missedCount += 1;
      }
    }

    const totalCount = KNOWLEDGE_QUESTION_CATALOG.length;
    const percent = totalCount > 0 ? Math.round((masteredCount / totalCount) * 100) : 0;
    const accuracyPercent = totalAttempts > 0 ? Math.round((totalCorrect / totalAttempts) * 100) : 0;

    return {
      masteredCount,
      totalCount,
      percent,
      totalAttempts,
      totalCorrect,
      accuracyPercent,
      missedCount,
      certRank: computeCertRank(percent),
      byDomain,
      byPillar,
    };
  }
}
