import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { APP_VERSION } from '../../config/constants';
import {
  ACTIVE_CPT_TABLES,
  buildMissionQueue,
  CREW_ROLE_LABELS,
  CREW_SYNC_STAGES,
  FIELD_CONSUMABLE_CATALOG,
  getConsumablesForTable,
  getPerkSpec,
  getPerksForTable,
  isRoeEnforcedTable,
  MAX_EQUIPPED_PERKS,
  MAX_EXTRA_BALLS_PURCHASED,
  MAX_POCKET_CONSUMABLES,
  OT_ICS_SITES,
  TABLE_FEATURE_LABELS,
} from '../../config/cptConfig';
import { MITRE_TTP_CATALOG } from '../../config/mitreCatalog';
import { RELEASE_NOTES } from '../../config/releaseNotes';
import { TABLE_CATALOG } from '../../config/tables';
import { getThreatIntelCaptureSummary } from '../../ui/AchievementsModal';
import { ItemShopModal } from '../../ui/ItemShopModal';
import { ACHIEVEMENT_CATALOG } from '../AchievementData';
import { BOSS_ARENA_CONFIGS } from '../BossArenaConfig';
import { BALL_COLOR_THEMES, GameState } from '../GameState';
import { TABLE1_SPECIMEN_ROSTER } from '../Table1CompendiumData';
import { TABLE2_SPECIMEN_ROSTER } from '../Table2CompendiumData';
import { TABLE3_SPECIMEN_ROSTER } from '../Table3CompendiumData';
import { TABLE5_SPECIMEN_ROSTER } from '../Table5CompendiumData';
import { UPGRADE_CHAINS } from '../UpgradeSystem';

function createMemoryLocalStorage() {
  const store = new Map<string, string>();
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, String(value));
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
    clear: () => {
      store.clear();
    },
    key: (index: number) => Array.from(store.keys())[index] ?? null,
    get length() {
      return store.size;
    },
  };
}

describe('CPT Retro Pinball systems', () => {
  const originalWindow = (globalThis as { window?: unknown }).window;

  beforeEach(() => {
    const localStorage = createMemoryLocalStorage();
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      writable: true,
      value: { localStorage },
    });
  });

  afterEach(() => {
    if (originalWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      Object.defineProperty(globalThis, 'window', {
        configurable: true,
        writable: true,
        value: originalWindow,
      });
    }
  });

  it('aligns the 5-table carousel to Threat Hunting, Pentesting, IR, Pending, and OT/ICS', () => {
    expect(TABLE_CATALOG.map((t) => ({ id: t.id, title: t.title, status: t.status, roe: t.roeEnforced }))).toEqual([
      { id: 'table1', title: 'THREAT HUNTING', status: 'playable', roe: false },
      { id: 'table2', title: 'PENTESTING', status: 'playable', roe: true },
      { id: 'table3', title: 'INCIDENT RESPONSE', status: 'playable', roe: false },
      { id: 'table4', title: 'PENDING', status: 'coming_soon', roe: false },
      { id: 'table5', title: 'OT / ICS', status: 'playable', roe: true },
    ]);
    expect(OT_ICS_SITES).toHaveLength(5);
    expect(OT_ICS_SITES.map((s) => s.id)).toEqual([
      'power_plant',
      'bridge_control',
      'airport_baggage',
      'grain_production',
      'cargo_terminal',
    ]);
  });

  it('maps Crew Rollovers and 4 Crew Sync Ball Stages with 1-stage step-down on drain', () => {
    expect(CREW_ROLE_LABELS).toEqual(['ML', 'CL', 'NA', 'HA']);
    expect(CREW_SYNC_STAGES.map((s) => s.label)).toEqual([
      'FORMING',
      'STORMING',
      'NORMING',
      'PERFORMING',
    ]);
    expect(BALL_COLOR_THEMES.map((b) => b.name)).toEqual([
      'FORMING',
      'STORMING',
      'NORMING',
      'PERFORMING',
    ]);

    const state = new GameState();
    state.setActiveTable('table1');
    state.resetGame();
    expect(state.ballColorIndex).toBe(0);

    // Full Crew Rollover sync upgrades through Forming -> Storming -> Norming -> Performing
    state.awardTopLanesComplete(180, 120);
    expect(state.ballColorIndex).toBe(1);
    expect(state.ballColorMultiplier).toBe(2);
    state.awardTopLanesComplete(180, 120);
    expect(state.ballColorIndex).toBe(2);
    state.awardTopLanesComplete(180, 120);
    expect(state.ballColorIndex).toBe(3);

    // Draining steps down by 1 stage (Performing -> Norming), not back to Forming
    state.onBallDrain();
    expect(state.ballColorIndex).toBe(2);
    expect(state.ballColorMultiplier).toBe(3);
  });

  it('builds 16-step sequential queues and tailors OT/ICS Execution MITRE T-codes by site', () => {
    const thQueue = buildMissionQueue('table1', 'power_plant');
    expect(thQueue).toHaveLength(16);
    expect(thQueue.filter((s) => s.phase === 'PREP')).toHaveLength(7);
    expect(thQueue.filter((s) => s.phase === 'EXEC')).toHaveLength(5);
    expect(thQueue.filter((s) => s.phase === 'POST_MISSION')).toHaveLength(4);
    expect(thQueue[9].mitreCode).toBe('T1071');

    const plantExec = buildMissionQueue('table5', 'power_plant').filter((s) => s.mitreCode);
    const bridgeExec = buildMissionQueue('table5', 'bridge_control').filter((s) => s.mitreCode);
    const grainExec = buildMissionQueue('table5', 'grain_production').filter((s) => s.mitreCode);
    const cargoExec = buildMissionQueue('table5', 'cargo_terminal').filter((s) => s.mitreCode);

    expect(plantExec[0].mitreCode).toBe('T0855');
    expect(bridgeExec[0].mitreCode).toBe('T0831');
    expect(grainExec[0].mitreCode).toBe('T0879');
    expect(cargoExec[0].mitreCode).toBe('T0826');
    expect(MITRE_TTP_CATALOG).toHaveLength(22);
    expect(ACHIEVEMENT_CATALOG).toHaveLength(32);
    expect(ACHIEVEMENT_CATALOG.filter((a) => a.category === 'apts')).toHaveLength(8);
    expect(ACHIEVEMENT_CATALOG.filter((a) => a.category === 'threat_hunting')).toHaveLength(6);
    expect(ACHIEVEMENT_CATALOG.filter((a) => a.category === 'pentesting')).toHaveLength(6);
    expect(ACHIEVEMENT_CATALOG.filter((a) => a.category === 'incident_response')).toHaveLength(6);
    expect(ACHIEVEMENT_CATALOG.filter((a) => a.category === 'ot_ics')).toHaveLength(6);
  });

  it('enforces mission-correlated Toolset Perk pools, isolated wallets, and 4-slot cap', () => {
    expect(getPerksForTable('table1')).toHaveLength(6); // Core 4 + sensors, siem
    expect(getPerksForTable('table2')).toHaveLength(8); // Core 4 + kali, nmap, metasploit, c2
    expect(getPerksForTable('table3')).toHaveLength(8); // Core 4 + sensors, siem, disk_imaging, forensic_node
    expect(getPerksForTable('table5')).toHaveLength(12); // Mix of all 12

    const state = new GameState();
    state.setActiveTable('table2');
    state.shopStore.addCredits(10_000, true);

    // Table 1 wallet stays isolated at 0
    expect(state.toolsetStore.getBalanceForTable('table2')).toBe(10_000);
    expect(state.toolsetStore.getBalanceForTable('table1')).toBe(0);

    // Cannot unlock IR-only perk on Pentesting
    expect(state.toolsetStore.unlockPerk('disk_imaging', 'table2').ok).toBe(false);

    // Unlock 5 valid Pentest perks; auto-equip stops at 4 active slots
    expect(state.toolsetStore.unlockPerk('fly_away_kit', 'table2').autoEquipped).toBe(true);
    expect(state.toolsetStore.unlockPerk('nodes', 'table2').autoEquipped).toBe(true);
    expect(state.toolsetStore.unlockPerk('laptops', 'table2').autoEquipped).toBe(true);
    expect(state.toolsetStore.unlockPerk('kali', 'table2').autoEquipped).toBe(true);
    expect(state.toolsetStore.unlockPerk('nmap', 'table2').autoEquipped).toBe(false);
    expect(state.toolsetStore.getEquippedCount('table2')).toBe(MAX_EQUIPPED_PERKS);
    expect(state.toolsetStore.toggleLockPerk('nmap', 'table2').reason).toBe('SLOTS_FULL');

    // Unequip one and lock nmap in
    expect(state.toolsetStore.toggleLockPerk('nodes', 'table2').equipped).toBe(false);
    expect(state.toolsetStore.toggleLockPerk('nmap', 'table2').equipped).toBe(true);
    expect(state.toolsetStore.isEquipped('nmap', 'table2')).toBe(true);
  });

  it('enforces ROE Lockout & AAR penalties ONLY on Pentesting (table2) and OT (table5)', () => {
    expect(isRoeEnforcedTable('table1')).toBe(false);
    expect(isRoeEnforcedTable('table3')).toBe(false);
    expect(isRoeEnforcedTable('table2')).toBe(true);
    expect(isRoeEnforcedTable('table5')).toBe(true);

    const state = new GameState();

    // Threat Hunting: repeated nudges never tilt or add AAR negative outcomes
    state.setActiveTable('table1');
    state.resetGame();
    state.phase = 'PLAYING';
    for (let i = 0; i < 6; i++) {
      expect(state.registerNudge()).toBe(false);
    }
    expect(state.isTilted).toBe(false);
    expect(state.mission.getState().roeViolationCount).toBe(0);
    expect(state.mission.getState().aar.negativeOutcomes).toBe(0);

    // Incident Response: also ROE-free
    state.setActiveTable('table3');
    state.resetGame();
    state.phase = 'PLAYING';
    for (let i = 0; i < 6; i++) {
      expect(state.registerNudge()).toBe(false);
    }
    expect(state.isTilted).toBe(false);

    // Pentesting: over-nudging triggers ROE Containment Lockout + AAR negative outcome
    state.setActiveTable('table2');
    state.resetGame();
    state.phase = 'PLAYING';
    let locked = false;
    for (let i = 0; i < 4; i++) {
      if (state.registerNudge()) locked = true;
    }
    expect(locked).toBe(true);
    expect(state.isTilted).toBe(true);
    expect(state.mission.getState().roeViolationCount).toBe(1);
    expect(state.mission.getState().aar.negativeOutcomes).toBe(1);
  });

  it('advances Prep -> Exec -> Timed Post-Mission -> AAR and persists S/A/B/C Log Grades', () => {
    const state = new GameState();
    state.setOtSiteId('bridge_control');
    state.setActiveTable('table5');
    state.resetGame();
    state.phase = 'PLAYING';

    // Drive through all 16 objectives using exact required matching hits + reach Performing Crew Sync
    state.mission.recordCrewSyncStage(3);
    for (let i = 0; i < 16; i++) {
      const obj = state.mission.getCurrentObjective();
      if (!obj) break;
      for (let h = 0; h < obj.requiredHits; h++) {
        state.reportMissionEvent(obj.primaryTarget, 180, 300);
        if (state.mission.getCurrentObjective()?.id !== obj.id) break;
      }
    }

    expect(state.mission.getState().phase).toBe('COMPLETE');
    expect(state.lastAarReport?.grade).toBe('S');
    expect(state.missionLog.isMitreUnlocked('T0831')).toBe(true);
    expect(state.achievementStore.isUnlocked('industroyer')).toBe(true);
    expect(state.missionLog.getTableGradeRecord('table5').bestGrade).toBe('S');
    expect(state.missionLog.getOtSiteGradeRecord('bridge_control').bestGrade).toBe('S');
    expect(state.missionLog.getOtSiteGradeRecord('power_plant').bestGrade).toBeNull();
  });

  it('logs AAR Improvement and auto-advances when a Timed Post-Mission stage expires', () => {
    const state = new GameState();
    state.setActiveTable('table1');
    state.resetGame();
    state.phase = 'PLAYING';

    // Complete Prep (7) + Exec (5) to enter POST_MISSION
    for (let i = 0; i < 12; i++) {
      const obj = state.mission.getCurrentObjective();
      expect(obj).not.toBeNull();
      for (let h = 0; h < obj!.requiredHits; h++) {
        state.reportMissionEvent(obj!.primaryTarget, 180, 300);
        if (state.mission.getCurrentObjective()?.id !== obj!.id) break;
      }
    }
    expect(state.mission.getState().phase).toBe('POST_MISSION');
    const firstPost = state.mission.getCurrentObjective()!;
    expect(firstPost.id).toBe('post_outbrief');

    // Expire stage timer
    state.updateTimers(30_000);
    expect(state.mission.getState().aar.improvements).toBeGreaterThanOrEqual(1);
    expect(state.mission.getCurrentObjective()?.id).toBe('post_draft_report');
  });

  it('aligns Crew Sync stage and ball theme palettes to the 4 Energy Core colors', () => {
    expect(CREW_SYNC_STAGES.map((s) => s.color)).toEqual([
      '#38D4EC',
      '#FF8C2E',
      '#38D98A',
      '#A855F7',
    ]);
    expect(BALL_COLOR_THEMES.map((t) => t.topColor)).toEqual([
      '#38D4EC',
      '#FF8C2E',
      '#38D98A',
      '#A855F7',
    ]);
  });

  it('uses Threat Actors & Malware across Codex, Bosses, and Encounters while keeping OT gunmetal steel', () => {
    const threatNames = ACHIEVEMENT_CATALOG.map((a) => a.name);
    for (const required of [
      'APT28 (Fancy Bear)',
      'APT29 (Cozy Bear)',
      'Lazarus Group',
      'Volt Typhoon',
      'Sandworm (APT44)',
      'FIN7',
      'Mimikatz',
      'Cobalt Strike',
      'BloodHound',
      'Stuxnet',
      'Triton / Trisis',
      'Industroyer / Industroyer2',
      'Pipedream (Incontroller)',
      'LockBit / BlackCat (ALPHV)',
      'RedLine Stealer',
      'Emotet',
    ]) {
      expect(threatNames).toContain(required);
    }

    expect(BOSS_ARENA_CONFIGS.table1?.bossName).toBe('APT29 COZY BEAR');
    expect(BOSS_ARENA_CONFIGS.table2?.bossName).toBe('FIN7 INTRUSION');
    expect(BOSS_ARENA_CONFIGS.table3?.bossName).toBe('LAZARUS GROUP');
    expect(BOSS_ARENA_CONFIGS.table5?.bossName).toBe('SANDWORM (APT44)');

    const otCatalog = TABLE_CATALOG.find((t) => t.id === 'table5')!;
    expect(otCatalog.bgTop).toBe('#2C343E');
    expect(otCatalog.bgBottom).toBe('#151A20');
    for (const site of OT_ICS_SITES) {
      expect(site.palette.bgTop).toBe('#2C343E');
      expect(site.palette.bgBottom).toBe('#151A20');
    }

    for (const roster of [
      TABLE1_SPECIMEN_ROSTER,
      TABLE2_SPECIMEN_ROSTER,
      TABLE3_SPECIMEN_ROSTER,
      TABLE5_SPECIMEN_ROSTER,
    ]) {
      for (const entry of roster) {
        expect(entry.name.startsWith('SPECIMEN ')).toBe(false);
        expect(entry.name.length).toBeLessThanOrEqual(18);
      }
    }
  });

  it('syncs v1.7.3 release notes chronologically with APP_VERSION including backfilled v1.5.0', () => {
    expect(APP_VERSION).toBe('1.7.3');
    expect(RELEASE_NOTES[0]?.version).toBe('1.7.3');
    expect(RELEASE_NOTES.map((r) => r.version)).toEqual([
      '1.7.3',
      '1.7.2',
      '1.7.1',
      '1.7.0',
      '1.6.0',
      '1.5.0',
      '1.4.0',
      '1.3.0',
      '1.2.0',
      '1.1.0',
      '1.0.0',
    ]);
  });

  it('uses real specimen names across all active Evo chains (zero SPECIMEN placeholders)', () => {
    for (const tid of ACTIVE_CPT_TABLES) {
      const links = UPGRADE_CHAINS[tid];
      expect(links.length).toBeGreaterThan(0);
      for (const link of links) {
        expect(link.fromName.startsWith('SPECIMEN ')).toBe(false);
        expect(link.toName.startsWith('SPECIMEN ')).toBe(false);
      }
    }
  });

  it('provides 16 field consumables (3 unique + 4 shared per active table), pocket caps, ROE waivers, and save persistence', () => {
    expect(FIELD_CONSUMABLE_CATALOG).toHaveLength(16);
    expect(getPerkSpec('disk_imaging')?.name).toBe('WRITE-BLOCKER RIG');

    for (const tid of ACTIVE_CPT_TABLES) {
      const list = getConsumablesForTable(tid);
      expect(list).toHaveLength(7);
      expect(list.slice(0, 3).every((c) => c.scope === tid)).toBe(true);
      expect(list.slice(3).every((c) => c.scope === 'shared')).toBe(true);
    }

    const state = new GameState();
    state.setActiveTable('table2');
    state.resetGame();
    state.phase = 'PLAYING';

    // Insufficient credits rejected
    expect(state.purchaseFieldConsumable('pt_cli_macro').ok).toBe(false);
    expect(state.toolsetStore.spendCredits(100, 'table2')).toBe(false);

    state.shopStore.addCredits(5_000, true);
    expect(state.toolsetStore.spendCredits(100, 'table2')).toBe(true);
    expect(state.toolsetStore.getBalanceForTable('table2')).toBe(4_900);

    // Pocket capacity capped at 2/2
    expect(state.purchaseFieldConsumable('pt_cli_macro').ok).toBe(true);
    expect(state.purchaseFieldConsumable('pt_exploit_payload').ok).toBe(true);
    expect(state.purchaseFieldConsumable('pt_cli_macro').reason).toContain('POCKET FULL');
    expect(state.pocketConsumables).toHaveLength(MAX_POCKET_CONSUMABLES);

    // Extra ball cap 2/2
    expect(state.purchaseFieldConsumable('extra_ball_req').ok).toBe(true);
    expect(state.purchaseFieldConsumable('extra_ball_req').ok).toBe(true);
    expect(state.purchaseFieldConsumable('extra_ball_req').ok).toBe(false);
    expect(state.extraBallsPurchasedThisRun).toBe(MAX_EXTRA_BALLS_PURCHASED);

    // ROE Waiver absorbs tilt without locking out
    expect(state.purchaseFieldConsumable('pt_roe_waiver').ok).toBe(true);
    expect(state.roeWaiverCharges).toBe(1);
    let tilted = false;
    for (let i = 0; i < 4; i++) {
      if (state.registerNudge()) tilted = true;
    }
    expect(tilted).toBe(false);
    expect(state.isTilted).toBe(false);
    expect(state.roeWaiverCharges).toBe(0);

    // Deploying pocket items advances active objective & boosts boss damage
    const beforeHits = state.mission.getState().objectiveProgress;
    const d1 = state.deployPocketConsumable(0);
    expect(d1.ok).toBe(true);
    expect(d1.spec?.id).toBe('pt_cli_macro');
    expect(state.mission.getState().objectiveProgress).toBeGreaterThanOrEqual(beforeHits);
    const d2 = state.deployPocketConsumable(0);
    expect(d2.ok).toBe(true);
    expect(state.tempBossBonusDamage).toBe(2);

    // Field gear serializes & hydrates cleanly
    state.pocketConsumables = ['pt_cli_macro'];
    state.roeWaiverCharges = 2;
    const snap = state.serializeFieldGear();
    const state2 = new GameState();
    state2.setActiveTable('table2');
    state2.resetGame();
    state2.hydrateFieldGear(snap);
    expect(state2.pocketConsumables).toEqual(['pt_cli_macro']);
    expect(state2.roeWaiverCharges).toBe(2);
    expect(state2.tempBossBonusDamage).toBe(2);
  });

  it('enforces strict feature-specific mission hits and valid TABLE_FEATURE_LABELS on every active table', () => {
    for (const tid of ACTIVE_CPT_TABLES) {
      const queue = buildMissionQueue(tid, 'power_plant');
      for (const step of queue) {
        expect(TABLE_FEATURE_LABELS[tid][step.primaryTarget]).toBeTruthy();
        expect(step.actionInstruction.length).toBeGreaterThan(0);
      }
    }

    const state = new GameState();
    state.setActiveTable('table1');
    state.resetGame();
    state.phase = 'PLAYING';
    const first = state.mission.getCurrentObjective()!;
    expect(first.primaryTarget).toBe('drop_targets');

    // Off-target hit MUST be rejected (zero fallback progress!)
    const miss = state.mission.recordPinballEvent('bumpers');
    expect(miss.progressed).toBe(false);
    expect(miss.isPrimaryMatch).toBe(false);
    expect(state.mission.getState().objectiveProgress).toBe(0);

    // Exact matching hit advances step cleanly
    const hit = state.mission.recordPinballEvent('drop_targets');
    expect(hit.progressed).toBe(true);
    expect(hit.isPrimaryMatch).toBe(true);
    expect(hit.progress).toBe(1);

    // Consumable advances & completes step
    const cons = state.mission.advanceActiveObjectiveByConsumable(1, 'IOC');
    expect(cons.stepCompleted).toBe(true);
    expect(state.mission.getCurrentObjective()?.id).not.toBe(first.id);
  });

  it('aggregates Threat Intel capture compendium stats across all 4 active tables (111)', () => {
    const state = new GameState();
    const empty = getThreatIntelCaptureSummary(state);
    expect(empty.total).toBe(111);
    expect(empty.caught).toBe(0);

    state.table1Compendium.markCaught('t1_01', false);
    state.table2Compendium.markSeen('t2_01');
    state.table3Compendium.markCaught('t3_01', true);
    state.table5Compendium.markCaught('t5_01', false);

    const updated = getThreatIntelCaptureSummary(state);
    expect(updated.caught).toBe(3);
    expect(updated.seen).toBe(4);
    expect(updated.variants).toBe(1);
    expect(updated.percent).toBe(Math.round((3 / 111) * 100));
  });

  it('gates Pelican Case Toolset purchasing strictly to the on-table Armory', () => {
    const state = new GameState();
    state.setActiveTable('table1');
    state.shopStore.addCredits(5_000, true);

    const noop = () => {};
    const fakeRoot = {
      classList: { add: noop, remove: noop },
      addEventListener: noop,
      removeEventListener: noop,
      replaceChildren: noop,
      appendChild: noop,
    } as unknown as HTMLElement;
    const origDoc = (globalThis as { document?: unknown }).document;
    const origWin = (globalThis as { window?: unknown }).window;
    const makeEl = () => ({
      className: '',
      textContent: '',
      type: '',
      addEventListener: noop,
      append: noop,
      appendChild: noop,
    });
    Object.defineProperty(globalThis, 'document', {
      configurable: true,
      writable: true,
      value: { createElement: makeEl },
    });
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      writable: true,
      value: {
        ...(origWin as object),
        addEventListener: noop,
        removeEventListener: noop,
      },
    });

    try {
      const fakeEngine = { syncHardwareMods: noop, ejectFromItemShop: noop };
      const fakeAudio = {
        playMenuTick: noop,
        playItemShopBuy: noop,
        stopItemShopMusic: noop,
      };
      const modal = new ItemShopModal(
        fakeRoot,
        fakeEngine as never,
        state,
        fakeAudio as never,
      );

      // Standalone mode (Pause / Selection Screen) forbids purchasing
      modal.openStandalone('table1');
      expect(modal.isPurchaseAllowed()).toBe(false);
      (modal as unknown as { handlePerkAction: (spec: unknown) => void }).handlePerkAction(
        getPerksForTable('table1')[0],
      );
      expect(state.toolsetStore.isUnlocked('fly_away_kit', 'table1')).toBe(false);
      expect(state.toolsetStore.getBalanceForTable('table1')).toBe(5_000);

      // On-table Armory allows purchasing & auto-equipping
      modal.open();
      expect(modal.isPurchaseAllowed()).toBe(true);
      (modal as unknown as { handlePerkAction: (spec: unknown) => void }).handlePerkAction(
        getPerksForTable('table1')[0],
      );
      expect(state.toolsetStore.isUnlocked('fly_away_kit', 'table1')).toBe(true);

      // Standalone mode CAN still toggle lock/unequip on owned perks
      modal.openStandalone('table1');
      expect(state.toolsetStore.isEquipped('fly_away_kit', 'table1')).toBe(true);
      (modal as unknown as { handlePerkAction: (spec: unknown) => void }).handlePerkAction(
        getPerksForTable('table1')[0],
      );
      expect(state.toolsetStore.isEquipped('fly_away_kit', 'table1')).toBe(false);
    } finally {
      Object.defineProperty(globalThis, 'window', {
        configurable: true,
        writable: true,
        value: origWin,
      });
      if (origDoc === undefined) {
        delete (globalThis as { document?: unknown }).document;
      } else {
        Object.defineProperty(globalThis, 'document', {
          configurable: true,
          writable: true,
          value: origDoc,
        });
      }
    }
  });
});
