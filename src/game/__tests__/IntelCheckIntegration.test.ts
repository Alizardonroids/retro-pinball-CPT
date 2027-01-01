import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getQuestionById } from '../../config/knowledgeCatalog';
import { BossArenaEngine } from '../BossArenaEngine';
import { GameState } from '../GameState';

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

describe('IntelCheckIntegration', () => {
  beforeEach(() => {
    Object.defineProperty(globalThis, 'window', {
      value: { localStorage: createMemoryStorage() },
      configurable: true,
    });
  });

  it('applies Phase Intel Check pass rewards and safe miss setbacks (ROE & non-ROE)', () => {
    const state = new GameState();
    state.setActiveTable('table1');
    state.ballSaverRemainingMs = 0;
    const q1 = getQuestionById('t1_q01')!; // analyst (+35 CR)
    const startBal = state.toolsetStore.getBalanceForTable('table1');
    const startProg = state.mission.getState().objectiveProgress;

    const pass = state.applyPhaseIntelOutcome('EXEC', q1, true);
    expect(pass.firstTimeMastered).toBe(true);
    expect(pass.masteryCredits).toBe(35);
    expect(state.toolsetStore.getBalanceForTable('table1')).toBeGreaterThanOrEqual(startBal + 120 + 35);
    expect(state.ballSaverRemainingMs).toBeGreaterThanOrEqual(12_000);
    // Objective progressed (either +1 pip or completed/reset to next step)
    const afterState = state.mission.getState();
    expect(
      afterState.objectiveProgress > startProg || afterState.completedStepIds.length > 0,
    ).toBe(true);

    // Non-ROE miss trims ball saver first, then score floored at 0
    state.ballSaverRemainingMs = 8_000;
    const miss1 = state.applyPhaseIntelOutcome('POST_MISSION', getQuestionById('t1_q02')!, false);
    expect(miss1.effectText).toContain('-5S');
    expect(state.ballSaverRemainingMs).toBe(3_000);

    state.ballSaverRemainingMs = 0;
    state.score = 100;
    const miss2 = state.applyPhaseIntelOutcome('POST_MISSION', getQuestionById('t1_q03')!, false);
    expect(miss2.effectText).toContain('-300');
    expect(state.score).toBe(0);

    // ROE table miss caps heat at 2 (never instant lockout from < 2)
    state.setActiveTable('table2');
    state.tiltMeter = 1;
    const missRoe = state.applyPhaseIntelOutcome('EXEC', getQuestionById('t2_q01')!, false);
    expect(missRoe.effectText).toContain('HEAT');
    expect(state.tiltMeter).toBe(2);
    // Calling again at 2 keeps it capped at 2
    state.applyPhaseIntelOutcome('EXEC', getQuestionById('t2_q02')!, false);
    expect(state.tiltMeter).toBe(2);
  });

  it('applies Boss Pre-Breach outcomes and BossArenaEngine buffs/penalties', () => {
    const state = new GameState();
    state.setActiveTable('table1');
    const q = getQuestionById('sh_q05')!; // analyst (+35 CR)
    const startBal = state.toolsetStore.getBalanceForTable('table1');

    const res = state.applyBossBreachOutcome(q, true);
    expect(res.firstTimeMastered).toBe(true);
    expect(state.tempBossBonusDamage).toBe(2);
    expect(state.toolsetStore.getBalanceForTable('table1')).toBe(startBal + 100 + 35);
    expect(state.ballSaverRemainingMs).toBeGreaterThanOrEqual(12_000);

    // Caps tempBossBonusDamage at 6
    state.tempBossBonusDamage = 5;
    state.applyBossBreachOutcome(getQuestionById('sh_q06')!, true);
    expect(state.tempBossBonusDamage).toBe(6);

    const arena = new BossArenaEngine({
      onWarp: () => {},
      onBossHit: () => {},
      onGuardBlock: () => {},
      onPillarShatter: () => {},
      onWhirlpoolSpawn: () => {},
      onPowerSlamTelegraph: () => {},
      onPowerSlamSlam: () => {},
      onFlipperSwing: () => {},
      onDrainPenalty: () => {},
      onVictory: () => {},
      onTimeout: () => {},
      onExitComplete: () => {},
      onShake: () => {},
      onHaptic: () => {},
    });
    arena.boss.guardActive = true;
    arena.boss.exposedMs = 0;
    arena.timeRemainingMs = 40_000;
    arena.hp = 10;
    arena.maxHp = 10;

    arena.applyIntelBreachBuff();
    expect(arena.boss.guardActive).toBe(false);
    expect(arena.boss.exposedMs).toBe(6000);
    expect(arena.timeRemainingMs).toBe(48_000);

    arena.applyIntelBreachPenalty();
    expect(arena.hp).toBe(12);
    expect(arena.maxHp).toBe(12);
    expect(arena.timeRemainingMs).toBe(43_000);

    arena.timeRemainingMs = 26_000;
    arena.applyIntelBreachPenalty();
    expect(arena.timeRemainingMs).toBe(25_000); // floored at 25s
  });

  it('applies Armory Intel Bounty with floor-safe credit deduction', () => {
    const state = new GameState();
    state.setActiveTable('table3');
    expect(state.toolsetStore.getBalanceForTable('table3')).toBe(0);

    // Miss at 0 CR -> stays at 0 (never negative)
    const miss0 = state.applyArmoryBountyOutcome(getQuestionById('t3_q01')!, false, 'table3');
    expect(state.toolsetStore.getBalanceForTable('table3')).toBe(0);
    expect(miss0.effectText).toContain('0 CR');

    // Pass -> +120 CR + 35 CR mastery
    const pass = state.applyArmoryBountyOutcome(getQuestionById('t3_q01')!, true, 'table3');
    expect(pass.masteryCredits).toBe(35);
    expect(state.toolsetStore.getBalanceForTable('table3')).toBe(155);

    // Miss with balance -> deducts 40 CR
    const miss = state.applyArmoryBountyOutcome(getQuestionById('t3_q02')!, false, 'table3');
    expect(state.toolsetStore.getBalanceForTable('table3')).toBe(115);
    expect(miss.effectText).toContain('-40 CR');
  });

  it('fires onPhaseIntelCheck only when in-run checks are enabled', () => {
    const state = new GameState();
    state.setActiveTable('table1');
    const spy = vi.fn();
    state.setOnPhaseIntelCheck(spy);

    // Complete all 7 PREP objectives to trigger EXEC phase change
    const completePrep = () => {
      for (let guard = 0; guard < 60 && state.mission.getState().phase === 'PREP'; guard++) {
        const cur = state.mission.getCurrentObjective();
        if (!cur) break;
        state.reportMissionEvent(cur.primaryTarget, 180, 320, 5);
      }
    };

    completePrep();
    expect(state.mission.getState().phase).toBe('EXEC');
    expect(spy).toHaveBeenCalledWith('EXEC');

    // Now disable checks and verify POST_MISSION does not trigger callback
    spy.mockClear();
    state.knowledgeStore.setInRunChecksEnabled(false);
    for (let guard = 0; guard < 60 && state.mission.getState().phase === 'EXEC'; guard++) {
      const cur = state.mission.getCurrentObjective();
      if (!cur) break;
      state.reportMissionEvent(cur.primaryTarget, 180, 320, 5);
    }
    expect(state.mission.getState().phase).toBe('POST_MISSION');
    expect(spy).not.toHaveBeenCalled();
  });
});
