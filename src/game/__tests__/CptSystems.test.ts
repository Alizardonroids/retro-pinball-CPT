import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  buildMissionQueue,
  CREW_ROLE_LABELS,
  CREW_SYNC_STAGES,
  getPerksForTable,
  isRoeEnforcedTable,
  MAX_EQUIPPED_PERKS,
  OT_ICS_SITES,
} from '../../config/cptConfig';
import { MITRE_TTP_CATALOG } from '../../config/mitreCatalog';
import { TABLE_CATALOG } from '../../config/tables';
import { ACHIEVEMENT_CATALOG } from '../AchievementData';
import { BOSS_ARENA_CONFIGS } from '../BossArenaConfig';
import { BALL_COLOR_THEMES, GameState } from '../GameState';
import { TABLE1_SPECIMEN_ROSTER } from '../Table1CompendiumData';
import { TABLE2_SPECIMEN_ROSTER } from '../Table2CompendiumData';
import { TABLE3_SPECIMEN_ROSTER } from '../Table3CompendiumData';
import { TABLE5_SPECIMEN_ROSTER } from '../Table5CompendiumData';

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

    // Drive through all 16 objectives using primary shots + reach Performing Crew Sync
    state.mission.recordCrewSyncStage(3);
    for (let i = 0; i < 16; i++) {
      const obj = state.mission.getCurrentObjective();
      if (!obj) break;
      state.reportMissionEvent(obj.primaryTarget, 180, 300);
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
      state.reportMissionEvent(obj!.primaryTarget, 180, 300);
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
});
