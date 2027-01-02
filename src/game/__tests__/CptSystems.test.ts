import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { APP_VERSION, CREDIT_REWARDS } from '../../config/constants';
import {
  ACTIVE_CPT_TABLES,
  BASE_EQUIPPED_PERKS,
  buildMissionQueue,
  CREW_ROLE_LABELS,
  CREW_SYNC_STAGES,
  EQUIP_SLOT_UPGRADE_COSTS,
  FIELD_CONSUMABLE_CATALOG,
  getConsumablesForTable,
  getFieldConsumableSpec,
  getMaxPossibleEquipSlots,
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
import { UpgradeModeRenderer } from '../../render/UpgradeModeRenderer';
import { getThreatIntelCaptureSummary } from '../../ui/AchievementsModal';
import { ItemShopModal } from '../../ui/ItemShopModal';
import { ACHIEVEMENT_CATALOG } from '../AchievementData';
import { BOSS_ARENA_CONFIGS } from '../BossArenaConfig';
import { DailyChallengeStore } from '../DailyChallenge';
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

  it('aligns the 5-table carousel to Threat Hunting, Pentesting, IR, Mock Mission, and OT/ICS', () => {
    expect(TABLE_CATALOG.map((t) => ({ id: t.id, title: t.title, status: t.status, roe: t.roeEnforced }))).toEqual([
      { id: 'table1', title: 'THREAT HUNTING', status: 'playable', roe: false },
      { id: 'table2', title: 'PENTESTING', status: 'playable', roe: true },
      { id: 'table3', title: 'INCIDENT RESPONSE', status: 'playable', roe: false },
      { id: 'table4', title: 'MOCK MISSION', status: 'playable', roe: true },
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
    expect(MITRE_TTP_CATALOG).toHaveLength(30);
    expect(ACHIEVEMENT_CATALOG).toHaveLength(38);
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
    expect(state.toolsetStore.getEquippedCount('table2')).toBe(BASE_EQUIPPED_PERKS);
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

  it('syncs v2.0.4 release notes chronologically with APP_VERSION including backfilled v1.5.0', () => {
    expect(APP_VERSION).toBe('2.0.4');
    expect(RELEASE_NOTES[0]?.version).toBe('2.0.4');
    expect(RELEASE_NOTES.map((r) => r.version)).toEqual([
      '2.0.4',
      '2.0.3',
      '2.0.2',
      '2.0.1',
      '2.0.0',
      '1.10.1',
      '1.10.0',
      '1.9.3',
      '1.9.2',
      '1.9.1',
      '1.9.0',
      '1.8.0',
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

  it('rebalances credits economy, supports Pelican Case slot expansion (4->8 clamped), and uses TTP copy', () => {
    expect(BASE_EQUIPPED_PERKS).toBe(4);
    expect(MAX_EQUIPPED_PERKS).toBe(8);
    expect(EQUIP_SLOT_UPGRADE_COSTS).toEqual([2000, 3500, 5000, 7000]);
    expect(getMaxPossibleEquipSlots('table1')).toBe(6);
    expect(getMaxPossibleEquipSlots('table2')).toBe(8);
    expect(getMaxPossibleEquipSlots('table3')).toBe(8);
    expect(getMaxPossibleEquipSlots('table5')).toBe(8);

    // Economy rebalance sanity checks
    expect(CREDIT_REWARDS.POP_BUMPER).toBe(2);
    expect(CREDIT_REWARDS.TABLE_BOSS_DEFEAT).toBe(550);
    expect(CREDIT_REWARDS.CAPTURE_SUCCESS).toBe(135);
    expect(CREDIT_REWARDS.SCORE_DIVISOR_ON_GAME_OVER).toBe(200);
    expect(getPerkSpec('fly_away_kit')?.cost).toBe(700);
    expect(getPerkSpec('c2_framework')?.cost).toBe(2650);
    expect(getFieldConsumableSpec('extra_ball_req')?.cost).toBe(650);
    expect(getFieldConsumableSpec('th_pcap_dump')?.shortEffect).toContain('+60 CR');
    expect(getFieldConsumableSpec('evo_accelerator')?.name).toBe('TTP ACCELERATOR');
    expect(getFieldConsumableSpec('evo_accelerator')?.hudTag).toBe('TTP');

    // Halved achievements & daily challenge payout bounds
    expect(ACHIEVEMENT_CATALOG.find((a) => a.id === 'sandworm')?.rewardCredits).toBe(500);
    expect(ACHIEVEMENT_CATALOG.find((a) => a.id === 'beacon_c2')?.rewardCredits).toBe(150);

    // Legacy save missing extraSlots cleanly defaults to 0 (4 slots)
    window.localStorage.setItem(
      'cpt-pinball:toolset:v1:table1',
      JSON.stringify({
        credits: 6000,
        unlocked: { fly_away_kit: true, nodes: true, laptops: true, wireguard_keys: true, sensors: true },
        equipped: ['fly_away_kit', 'nodes', 'laptops', 'wireguard_keys', 'sensors'],
      }),
    );

    const state = new GameState();
    state.setActiveTable('table1');
    expect(state.toolsetStore.getExtraSlots('table1')).toBe(0);
    expect(state.toolsetStore.getMaxEquippedPerks('table1')).toBe(4);
    expect(state.toolsetStore.getEquippedCount('table1')).toBe(4); // clamped to 4 on legacy load
    expect(state.toolsetStore.getNextSlotUpgradeCost('table1')).toBe(2000);

    // Expand Table 1: 4 -> 5 (2000 CR) -> 6 (3500 CR) -> maxed at 6
    const p1 = state.toolsetStore.purchaseEquipSlot('table1');
    expect(p1).toEqual({ ok: true, newMaxSlots: 5, cost: 2000 });
    expect(state.toolsetStore.getBalanceForTable('table1')).toBe(4000);
    expect(state.toolsetStore.getNextSlotUpgradeCost('table1')).toBe(3500);

    const p2 = state.toolsetStore.purchaseEquipSlot('table1');
    expect(p2).toEqual({ ok: true, newMaxSlots: 6, cost: 3500 });
    expect(state.toolsetStore.getBalanceForTable('table1')).toBe(500);
    expect(state.toolsetStore.getNextSlotUpgradeCost('table1')).toBeNull();

    const pMax = state.toolsetStore.purchaseEquipSlot('table1');
    expect(pMax.ok).toBe(false);
    expect(pMax.reason).toBe('maxed');

    // Persistence round-trip
    const stateReloaded = new GameState();
    expect(stateReloaded.toolsetStore.getExtraSlots('table1')).toBe(2);
    expect(stateReloaded.toolsetStore.getMaxEquippedPerks('table1')).toBe(6);

    // Insufficient credits rejection on Table 2
    state.setActiveTable('table2');
    state.shopStore.addCredits(1999, true);
    const pFail = state.toolsetStore.purchaseEquipSlot('table2');
    expect(pFail.ok).toBe(false);
    expect(pFail.reason).toBe('insufficient_credits');
    expect(state.toolsetStore.getMaxEquippedPerks('table2')).toBe(4);

    // Expand Table 2 all the way to 8 slots
    state.shopStore.addCredits(16000, true);
    expect(state.toolsetStore.purchaseEquipSlot('table2').cost).toBe(2000);
    expect(state.toolsetStore.purchaseEquipSlot('table2').cost).toBe(3500);
    expect(state.toolsetStore.purchaseEquipSlot('table2').cost).toBe(5000);
    expect(state.toolsetStore.purchaseEquipSlot('table2').cost).toBe(7000);
    expect(state.toolsetStore.getMaxEquippedPerks('table2')).toBe(8);
    expect(state.toolsetStore.getNextSlotUpgradeCost('table2')).toBeNull();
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
    expect(FIELD_CONSUMABLE_CATALOG).toHaveLength(19);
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

  it('aggregates Threat Intel capture compendium stats across all 5 active tables (141)', () => {
    const state = new GameState();
    const empty = getThreatIntelCaptureSummary(state);
    expect(empty.total).toBe(141);
    expect(empty.caught).toBe(0);

    state.table1Compendium.markCaught('t1_01', false);
    state.table2Compendium.markSeen('t2_01');
    state.table3Compendium.markCaught('t3_01', true);
    state.table5Compendium.markCaught('t5_01', false);

    const updated = getThreatIntelCaptureSummary(state);
    expect(updated.caught).toBe(3);
    expect(updated.seen).toBe(4);
    expect(updated.variants).toBe(1);
    expect(updated.percent).toBe(Math.round((3 / 141) * 100));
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

      // Slot expansion is also strictly gated to the on-table Armory
      state.shopStore.addCredits(2_000, true); // enough for 2000 + 3500 after 700 spent (6300 left)
      const beforeStandaloneBal = state.toolsetStore.getBalanceForTable('table1');
      (modal as unknown as { handleSlotExpansionAction: () => void }).handleSlotExpansionAction();
      expect(state.toolsetStore.getMaxEquippedPerks('table1')).toBe(4);
      expect(state.toolsetStore.getBalanceForTable('table1')).toBe(beforeStandaloneBal);

      modal.open();
      (modal as unknown as { handleSlotExpansionAction: () => void }).handleSlotExpansionAction();
      expect(state.toolsetStore.getMaxEquippedPerks('table1')).toBe(5);
      expect(state.toolsetStore.getBalanceForTable('table1')).toBe(beforeStandaloneBal - 2_000);

      (modal as unknown as { handleSlotExpansionAction: () => void }).handleSlotExpansionAction();
      expect(state.toolsetStore.getMaxEquippedPerks('table1')).toBe(6);
      expect(state.toolsetStore.getBalanceForTable('table1')).toBe(beforeStandaloneBal - 5_500);

      // Table 1 caps at 6 slots
      (modal as unknown as { handleSlotExpansionAction: () => void }).handleSlotExpansionAction();
      expect(state.toolsetStore.getMaxEquippedPerks('table1')).toBe(6);
      expect(state.toolsetStore.getBalanceForTable('table1')).toBe(beforeStandaloneBal - 5_500);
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

  it('bounds DailyChallengeStore rewards to CR 250-500 and renders TTP orbs/morph cleanly', () => {
    const today = new Date();
    const dateKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;

    const freshStore = new DailyChallengeStore();
    expect(freshStore.getStatus().rewardCredits).toBe(250);

    window.localStorage.setItem(
      'retro-pinball-baseline:daily:v1',
      JSON.stringify({
        dateKey,
        progress: 0,
        completed: false,
        streak: 10,
        lastCompletedDate: null,
      }),
    );
    const highStreakStore = new DailyChallengeStore();
    expect(highStreakStore.getStatus().rewardCredits).toBe(500);

    // Mock 2D context to verify UpgradeModeRenderer TTP glyph, pop, and morph banners execute cleanly
    const drawnTexts: string[] = [];
    const noop = () => {};
    const makeGrad = () => ({ addColorStop: noop });
    const mockCtx = {
      save: noop,
      restore: noop,
      beginPath: noop,
      closePath: noop,
      rect: noop,
      clip: noop,
      translate: noop,
      scale: noop,
      rotate: noop,
      moveTo: noop,
      lineTo: noop,
      arc: noop,
      ellipse: noop,
      fill: noop,
      stroke: noop,
      strokeRect: noop,
      fillRect: (x: number, y: number, w: number, h: number) => {
        void x;
        void y;
        void w;
        void h;
      },
      fillText: (text: string) => {
        drawnTexts.push(text);
      },
      createLinearGradient: makeGrad,
      createRadialGradient: makeGrad,
      globalAlpha: 1,
      lineJoin: 'round',
      lineCap: 'round',
      lineWidth: 1,
      fillStyle: '#000',
      strokeStyle: '#000',
      font: '',
      textAlign: 'left',
      textBaseline: 'top',
    } as unknown as CanvasRenderingContext2D;

    const renderer = new UpgradeModeRenderer();
    const camera = { cameraY: 0, shakeX: 0, shakeY: 0 } as never;
    const candidate = {
      tableId: 'table1' as const,
      fromId: 't1_01',
      fromName: 'BEACON IMPLANT',
      toId: 't1_02',
      toName: 'DNS C2 TUNNEL',
      isVariant: false,
      isNewUpgrade: true,
    };

    // HUNTING with both an active TTP orb and a popped TTP orb flash
    const huntingEvo = {
      phase: 'HUNTING',
      candidate,
      elapsedMs: 1200,
      timeRemainingMs: 24_000,
      collectedCount: 1,
      morphTimerMs: 0,
      morphDurationMs: 2400,
      orbs: [
        { id: 1, x: 180, y: 360, collected: false, collectFlashMs: 0, phaseOffset: 0 },
        { id: 2, x: 120, y: 320, collected: true, collectFlashMs: 225, phaseOffset: 1.1 },
      ],
      isActive: () => true,
    } as never;
    expect(() => renderer.render(mockCtx, huntingEvo, camera, false)).not.toThrow();

    // MORPHING pre-reveal & post-reveal
    const morphBase = {
      phase: 'MORPHING',
      candidate,
      elapsedMs: 2500,
      timeRemainingMs: 0,
      collectedCount: 3,
      morphTimerMs: 600,
      morphDurationMs: 2400,
      orbs: [],
      isActive: () => true,
    };
    const morphPost = {
      ...morphBase,
      morphTimerMs: 2000,
    };
    expect(() => renderer.render(mockCtx, morphBase as never, camera, false)).not.toThrow();
    expect(() => renderer.render(mockCtx, morphPost as never, camera, false)).not.toThrow();
    expect(drawnTexts.every((t) => !/\b(EXP|XP|EVOLVING|UPGRADED!)\b/i.test(t))).toBe(true);
  });

  it('resets only the selected table economy on resetTableEconomy while preserving music & other tables', () => {
    const state = new GameState();
    const store = state.toolsetStore;

    expect(store.hasTableEconomyProgress('table1')).toBe(false);
    expect(store.hasTableEconomyProgress('table2')).toBe(false);

    // Populate table1 with credits, unlocked perk, extra slot, and custom music track
    store.setActiveTable('table1');
    store.addCredits(5000, true, 'table1');
    expect(store.purchaseEquipSlot('table1').ok).toBe(true);
    expect(store.unlockPerk('fly_away_kit', 'table1').ok).toBe(true);
    expect(store.setSelectedMusicTrackForTable('table1', 't1Track3')).toBe(true);
    store.setTemporaryCreditMultiplier(2);

    // Populate table2 as well — must NOT be affected
    store.addCredits(4200, true, 'table2');
    expect(store.purchaseEquipSlot('table2').ok).toBe(true);
    expect(store.unlockPerk('kali', 'table2').ok).toBe(true);

    // Also record a Mission Log entry — must NOT be affected
    state.missionLog.recordMitreCode('T1071');

    expect(store.hasTableEconomyProgress('table1')).toBe(true);
    expect(store.hasTableEconomyProgress('table2')).toBe(true);

    store.resetTableEconomy('table1');

    expect(store.hasTableEconomyProgress('table1')).toBe(false);
    expect(store.getBalanceForTable('table1')).toBe(0);
    expect(store.getExtraSlots('table1')).toBe(0);
    expect(store.getMaxEquippedPerks('table1')).toBe(BASE_EQUIPPED_PERKS);
    expect(store.getEquippedPerks('table1')).toEqual([]);
    expect(store.isUnlocked('fly_away_kit', 'table1')).toBe(false);
    expect(store.getSelectedMusicTrackForTable('table1')).toBe('t1Track3');

    // Table 2 & Mission Log remain untouched
    expect(store.hasTableEconomyProgress('table2')).toBe(true);
    expect(store.getBalanceForTable('table2')).toBe(4200 - 2000 - (getPerkSpec('kali')?.cost ?? 0));
    expect(store.getExtraSlots('table2')).toBe(1);
    expect(store.isUnlocked('kali', 'table2')).toBe(true);
    expect(state.missionLog.isMitreUnlocked('T1071')).toBe(true);
  });

  it('locks all 12 task-advancing consumables during POST_MISSION while allowing secondary buffs from pocket', () => {
    const taskIds = FIELD_CONSUMABLE_CATALOG.filter((c) => c.advancesMissionTask).map((c) => c.id);
    expect(taskIds.sort()).toEqual([
      'ir_disk_cloner',
      'ir_host_isolation',
      'ir_ram_dump',
      'ot_golden_plc',
      'ot_network_tap',
      'pt_cli_macro',
      'pt_exploit_payload',
      'sim_snapshot',
      'sim_white_cell',
      'th_ioc_pack',
      'th_pcap_dump',
      'th_yara_sweep',
    ]);

    const enterPostMission = (state: GameState) => {
      let guard = 0;
      while (state.mission.getState().phase !== 'POST_MISSION' && guard < 40) {
        guard += 1;
        state.mission.advanceActiveObjectiveByConsumable(99, 'TEST');
      }
      expect(state.mission.getState().phase).toBe('POST_MISSION');
    };

    for (const tableId of ACTIVE_CPT_TABLES) {
      const state = new GameState();
      state.setActiveTable(tableId);
      state.resetGame();
      state.phase = 'PLAYING';
      state.toolsetStore.addCredits(10_000, true, tableId);

      // Before POST_MISSION, lock is inactive
      expect(state.isPostMissionTaskLockActive()).toBe(false);

      // Stow a pocket +1 TASK consumable before entering POST_MISSION
      const tableTaskPocket = getConsumablesForTable(tableId).find(
        (c) => c.advancesMissionTask && c.trigger === 'pocket',
      );
      expect(tableTaskPocket).toBeDefined();
      if (tableTaskPocket) {
        expect(state.purchaseFieldConsumable(tableTaskPocket.id).ok).toBe(true);
        expect(state.pocketConsumables).toEqual([tableTaskPocket.id]);
      }

      enterPostMission(state);
      expect(state.isPostMissionTaskLockActive()).toBe(true);

      const balBefore = state.toolsetStore.getBalanceForTable(tableId);
      for (const spec of getConsumablesForTable(tableId)) {
        if (spec.advancesMissionTask) {
          const blocked = state.purchaseFieldConsumable(spec.id);
          expect(blocked).toEqual({ ok: false, reason: 'LOCKED IN POST-MISSION' });
          expect(state.toolsetStore.getBalanceForTable(tableId)).toBe(balBefore);
        }
      }

      // Non-task consumables remain purchasable during POST_MISSION
      const nonTask = getConsumablesForTable(tableId).find((c) => !c.advancesMissionTask);
      expect(nonTask).toBeDefined();
      if (nonTask) {
        const bought = state.purchaseFieldConsumable(nonTask.id);
        expect(bought.ok).toBe(true);
      }

      // Deploying a previously stowed pocket +1 TASK consumable applies secondary buff WITHOUT advancing finale
      const idxBefore = state.mission.getState().objectiveIndex;
      const progBefore = state.mission.getState().objectiveProgress;
      const scoreBefore = state.score;
      const saverBefore = state.ballSaverRemainingMs;
      const capBefore = state.activeCaptureBoostTimerMs;
      const dmgBefore = state.tempBossBonusDamage;
      const deployed = state.deployPocketConsumable(0);
      expect(deployed.ok).toBe(true);
      expect(deployed.detail).toContain('TASK LOCKED');
      expect(state.mission.getState().objectiveIndex).toBe(idxBefore);
      expect(state.mission.getState().objectiveProgress).toBe(progBefore);
      expect(state.mission.getState().phase).toBe('POST_MISSION');

      const gotSecondaryBuff =
        state.score > scoreBefore ||
        state.ballSaverRemainingMs > saverBefore ||
        state.activeCaptureBoostTimerMs > capBefore ||
        state.tempBossBonusDamage > dmgBefore ||
        state.ballSaverRemainingMs >= 15_000;
      expect(gotSecondaryBuff).toBe(true);
    }
  });

  it('labels post_recommendations as RECOMMENDATIONS across all active CPT tables', () => {
    for (const tableId of ACTIVE_CPT_TABLES) {
      const queue = buildMissionQueue(tableId);
      const step = queue.find((s) => s.id === 'post_recommendations');
      expect(step).toBeDefined();
      expect(step?.shortLabel).toBe('RECOMMENDATIONS');
    }
  });

  it('completes prep_travel and exec_mitre_list via debounced spinner passes even when kickbacks are armed at 100%', () => {
    const state = new GameState();
    state.setActiveTable('table1');
    state.resetGame();
    state.phase = 'PLAYING';

    // Advance from prep_kit (0) to prep_travel (1)
    state.reportMissionEvent('drop_targets', 180, 300);
    state.reportMissionEvent('drop_targets', 180, 300);
    expect(state.mission.getCurrentObjective()?.id).toBe('prep_travel');

    // Simulate pre-armed kickbacks at 100% (e.g., Easy Mode or after first-pass surge)
    state.spinnerCharge = 100;
    state.addSpinnerCharge(50);
    expect(state.mission.getCurrentObjective()?.id).toBe('prep_travel');
    expect(state.mission.getState().objectiveProgress).toBe(0);

    // First spinner pass advances 1/2
    expect(state.reportSpinnerPass(48, 280, 1000)).toBe(true);
    expect(state.mission.getCurrentObjective()?.id).toBe('prep_travel');
    expect(state.mission.getState().objectiveProgress).toBe(1);
    expect(state.spinnerCharge).toBe(100);

    // Duplicate pass within < 600ms is debounced
    expect(state.reportSpinnerPass(48, 280, 1350)).toBe(false);
    expect(state.mission.getCurrentObjective()?.id).toBe('prep_travel');
    expect(state.mission.getState().objectiveProgress).toBe(1);

    // Second distinct pass >= 600ms completes prep_travel without hitting kickbacks
    expect(state.reportSpinnerPass(48, 280, 1650)).toBe(true);
    expect(state.mission.getCurrentObjective()?.id).toBe('prep_intro_call');
    expect(state.spinnerCharge).toBe(100);

    // Resetting the game clears the spinner debounce clock so clockMs = 100 counts immediately
    state.setActiveTable('table3');
    state.resetGame();
    state.phase = 'PLAYING';
    state.reportMissionEvent('drop_targets', 180, 300);
    state.reportMissionEvent('drop_targets', 180, 300);
    expect(state.mission.getCurrentObjective()?.id).toBe('prep_travel');
    expect(state.reportSpinnerPass(48, 280, 100)).toBe(true);
    expect(state.mission.getState().objectiveProgress).toBe(1);

    // Advance table3 to exec_mitre_list (step index 9) and verify 2 passes complete it at 100% charge
    while (state.mission.getCurrentObjective()?.id !== 'exec_mitre_list') {
      const cur = state.mission.getCurrentObjective();
      expect(cur).not.toBeNull();
      state.reportMissionEvent(cur!.primaryTarget, 180, 300);
    }
    state.spinnerCharge = 100;
    state.addSpinnerCharge(50);
    expect(state.mission.getState().objectiveProgress).toBe(0);
    expect(state.reportSpinnerPass(48, 280, 2000)).toBe(true);
    expect(state.mission.getState().objectiveProgress).toBe(1);
    expect(state.reportSpinnerPass(48, 280, 2650)).toBe(true);
    expect(state.mission.getCurrentObjective()?.id).toBe('exec_task_complete');
    expect(state.spinnerCharge).toBe(100);
  });

  it('builds distinct 16-step facility-tailored mission profiles for all 5 OT/ICS sites', () => {
    const canonicalIds = [
      'prep_kit',
      'prep_travel',
      'prep_intro_call',
      'prep_scoping',
      'prep_intel',
      'prep_som',
      'prep_risk',
      'exec_connect',
      'exec_onsite_kit',
      'exec_mitre_list',
      'exec_task_complete',
      'exec_doc_findings',
      'post_outbrief',
      'post_draft_report',
      'post_recommendations',
      'post_submit_final',
    ];

    const routeSignatures = new Set<string>();
    const labelSignatures = new Set<string>();

    for (const site of OT_ICS_SITES) {
      const queue = buildMissionQueue('table5', site.id);
      expect(queue).toHaveLength(16);
      expect(queue.map((s) => s.id)).toEqual(canonicalIds);
      expect(queue.filter((s) => s.phase === 'PREP')).toHaveLength(7);
      expect(queue.filter((s) => s.phase === 'EXEC')).toHaveLength(5);
      expect(queue.filter((s) => s.phase === 'POST_MISSION')).toHaveLength(4);

      for (const step of queue) {
        const maxLen = step.id === 'post_recommendations' ? 15 : 14;
        expect(step.shortLabel.length, `${site.id}:${step.id} shortLabel`).toBeLessThanOrEqual(maxLen);
        expect(TABLE_FEATURE_LABELS.table5[step.primaryTarget]).toBeTruthy();
        expect(step.actionInstruction.trim().length).toBeGreaterThan(0);
        if (step.phase === 'POST_MISSION') {
          expect(step.timeLimitMs).toBeGreaterThan(0);
        }
      }

      routeSignatures.add(queue.map((s) => `${s.primaryTarget}:${s.requiredHits}`).join('|'));
      labelSignatures.add(queue.map((s) => s.label).join('|'));
    }

    expect(routeSignatures.size).toBe(5);
    expect(labelSignatures.size).toBe(5);
  });
});
