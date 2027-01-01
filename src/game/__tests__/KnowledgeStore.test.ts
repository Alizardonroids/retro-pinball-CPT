import { beforeEach, describe, expect, it } from 'vitest';
import { GAME_RULES } from '../../config/constants';
import { DAILY_DRILL_BONUS_CR, KNOWLEDGE_TIER_MASTERY_CR } from '../../config/knowledgeCatalog';
import { KnowledgeStore } from '../KnowledgeStore';

function createMemoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
    removeItem: (k: string) => {
      map.delete(k);
    },
    clear: () => {
      map.clear();
    },
  };
}

describe('KnowledgeStore', () => {
  beforeEach(() => {
    const store = createMemoryStorage();
    Object.defineProperty(globalThis, 'window', {
      value: { localStorage: store },
      configurable: true,
    });
  });

  it('starts with sane defaults and TRAINEE rank', () => {
    const ks = new KnowledgeStore();
    expect(ks.isInRunChecksEnabled()).toBe(true);
    expect(ks.getPreferredTier()).toBe('adaptive');
    expect(ks.isDailyDrillCompletedToday()).toBe(false);
    expect(ks.getDailyDrillStreak()).toBe(0);

    const sum = ks.getSummary();
    expect(sum.masteredCount).toBe(0);
    expect(sum.totalCount).toBe(80);
    expect(sum.percent).toBe(0);
    expect(sum.certRank).toBe('TRAINEE');
    expect(sum.missedCount).toBe(0);
  });

  it('awards non-farmable First-Time Mastery CR once per unique question tier', () => {
    const ks = new KnowledgeStore();

    // Analyst (+35 CR)
    const firstA = ks.recordAnswer('t1_q01', true, 100);
    expect(firstA.firstTimeMastered).toBe(true);
    expect(firstA.masteryCredits).toBe(KNOWLEDGE_TIER_MASTERY_CR.analyst);
    expect(firstA.mastered).toBe(true);

    // Repeat correct -> 0 CR
    const repeatA = ks.recordAnswer('t1_q01', true, 200);
    expect(repeatA.firstTimeMastered).toBe(false);
    expect(repeatA.masteryCredits).toBe(0);
    expect(repeatA.streak).toBe(2);

    // Senior (+50 CR) & Lead (+75 CR)
    expect(ks.recordAnswer('t1_q03', true, 300).masteryCredits).toBe(KNOWLEDGE_TIER_MASTERY_CR.senior);
    expect(ks.recordAnswer('t1_q04', true, 400).masteryCredits).toBe(KNOWLEDGE_TIER_MASTERY_CR.lead);

    // Unknown ID returns safe zero result
    expect(ks.recordAnswer('missing_id', true)).toEqual({
      firstTimeMastered: false,
      masteryCredits: 0,
      streak: 0,
      mastered: false,
    });
  });

  it('prioritizes missed questions before unseen, learning, and mastered', () => {
    const ks = new KnowledgeStore();
    // Mark all table1 analyst questions except t1_q01 as mastered (streak 2)
    ks.recordAnswer('t1_q02', true, 10);
    ks.recordAnswer('t1_q02', true, 20);
    ks.recordAnswer('t1_q05', true, 10);
    ks.recordAnswer('t1_q05', true, 20);
    ks.recordAnswer('t1_q09', true, 10);
    ks.recordAnswer('t1_q09', true, 20);
    ks.recordAnswer('t1_q10', true, 10);
    ks.recordAnswer('t1_q10', true, 20);
    // Mark t1_q13 as missed (attempts=1, streak=0)
    ks.recordAnswer('t1_q13', false, 30);

    // t1_q01 is unseen, t1_q13 is missed -> missed wins!
    const picked = ks.selectQuestion({ domain: 'table1', tier: 'analyst' });
    expect(picked.id).toBe('t1_q13');

    // Now answer t1_q13 correctly -> unseen t1_q01 wins over learning/mastered!
    ks.recordAnswer('t1_q13', true, 40);
    const nextPicked = ks.selectQuestion({ domain: 'table1', tier: 'analyst' });
    expect(nextPicked.id).toBe('t1_q01');
  });

  it('awards daily drill bonus once per day and tracks consecutive-day streaks', () => {
    const ks = new KnowledgeStore();
    const day1 = new Date(2027, 0, 10, 12, 0, 0);
    const day2 = new Date(2027, 0, 11, 12, 0, 0);
    const day4 = new Date(2027, 0, 13, 12, 0, 0);

    const r1 = ks.completeDailyDrill(day1);
    expect(r1).toEqual({ awarded: true, bonusCredits: DAILY_DRILL_BONUS_CR, streak: 1 });
    expect(ks.isDailyDrillCompletedToday(day1)).toBe(true);

    // Same day blocked
    const r1Again = ks.completeDailyDrill(day1);
    expect(r1Again).toEqual({ awarded: false, bonusCredits: 0, streak: 1 });

    // Consecutive day increments streak
    const r2 = ks.completeDailyDrill(day2);
    expect(r2).toEqual({ awarded: true, bonusCredits: DAILY_DRILL_BONUS_CR, streak: 2 });

    // Skipping day 3 resets streak to 1
    const r4 = ks.completeDailyDrill(day4);
    expect(r4).toEqual({ awarded: true, bonusCredits: DAILY_DRILL_BONUS_CR, streak: 1 });
  });

  it('selects 5 distinct drill questions and supports missedOnly filtering', () => {
    const ks = new KnowledgeStore();
    const set = ks.selectDrillSet({ domain: 'table2', tier: 'adaptive', count: 5 });
    expect(set).toHaveLength(5);
    expect(new Set(set.map((q) => q.id)).size).toBe(5);
    expect(set.every((q) => q.domain === 'table2')).toBe(true);

    ks.recordAnswer('t2_q01', false, 10);
    ks.recordAnswer('t2_q05', false, 20);
    const missed = ks.selectDrillSet({ domain: 'all', tier: 'adaptive', count: 5, missedOnly: true });
    expect(missed.map((q) => q.id)).toEqual(['t2_q01', 't2_q05']);
  });

  it('sanitizes corrupt localStorage safely without throwing', () => {
    window.localStorage.setItem(GAME_RULES.CPT_KNOWLEDGE_STORAGE_KEY, '{not-valid-json');
    const ks = new KnowledgeStore();
    expect(ks.isInRunChecksEnabled()).toBe(true);
    expect(ks.getSummary().masteredCount).toBe(0);

    window.localStorage.setItem(
      GAME_RULES.CPT_KNOWLEDGE_STORAGE_KEY,
      JSON.stringify({
        inRunChecksEnabled: false,
        preferredTier: 'invalid_tier',
        dailyDrillStreak: -5,
        progress: {
          t1_q01: { attempts: 2, correct: 99, streak: 5, mastered: 'yes', lastSeenAt: 100 },
        },
      }),
    );
    const ks2 = new KnowledgeStore();
    expect(ks2.isInRunChecksEnabled()).toBe(false);
    expect(ks2.getPreferredTier()).toBe('adaptive');
    expect(ks2.getDailyDrillStreak()).toBe(0);
    const prog = ks2.getQuestionProgress('t1_q01');
    expect(prog.attempts).toBe(2);
    expect(prog.correct).toBe(2); // clamped to attempts
    expect(prog.streak).toBe(2); // clamped to attempts
  });
});
