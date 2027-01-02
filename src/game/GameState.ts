import { GAME_RULES, CREDIT_REWARDS, SCORE_VALUES } from '../config/constants';
import {
  CREW_SYNC_STAGES,
  getFieldConsumableSpec,
  isActiveCptTable,
  isRoeEnforcedTable,
  MAX_EXTRA_BALLS_PURCHASED,
  MAX_POCKET_CONSUMABLES,
  type FieldConsumableId,
  type FieldConsumableSpec,
  type MockScenarioId,
  type OtIcsSiteId,
  type PinballTargetKind,
} from '../config/cptConfig';
import { PALETTE, TABLE_THEMES, type ThemeId } from '../config/palette';
import type { TableSlotId } from '../config/tables';
import type { AchievementSpec } from './AchievementData';
import {
  AchievementStore,
  type AchievementEvalSnapshot,
  type CareerCounterKey,
} from './AchievementStore';
import {
  CptMissionController,
  type AarReportSnapshot,
  type MissionStepEventResult,
} from './CptMissionController';
import {
  DailyChallengeStore,
  type DailyChallengeStatus,
  type DailyGoalKind,
} from './DailyChallenge';
import { CONSUMABLE_CATALOG, ItemShopStore } from './ItemShopStore';
import { KnowledgeStore } from './KnowledgeStore';
import { MissionLogStore } from './MissionLogStore';
import type { KnowledgeQuestionSpec } from '../config/knowledgeCatalog';
import { Table3CompendiumStore } from './Table3CompendiumData';
import { ToolsetRackStore } from './ToolsetRackStore';
import { getUnupgradedCandidates } from './UpgradeSystem';
import { Table2CompendiumStore } from './Table2CompendiumData';
import { Table4CompendiumStore } from './Table4CompendiumData';
import { Table5CompendiumStore } from './Table5CompendiumData';
import { CompendiumStore } from './CompendiumStore';
import { safeInt } from './storageSanitizers';
import type { Table1SpecimenSpec } from './Table1CompendiumData';
import type {
  BallColorTheme,
  BannerMessage,
  ConsumableItemId,
  GamePhase,
  PermanentModId,
  ScorePopup,
  AmbientParticle,
} from './types';

const MAX_POPUPS = 32;

export const BALL_COLOR_THEMES: readonly BallColorTheme[] = [
  {
    id: 'tier-1',
    name: CREW_SYNC_STAGES[0].label,
    topColor: '#38D4EC',
    bottomColor: '#12263A',
    bottomShade: '#0B1826',
    bannerColor: '#38D4EC',
  },
  {
    id: 'tier-2',
    name: CREW_SYNC_STAGES[1].label,
    topColor: '#FF8C2E',
    bottomColor: '#291811',
    bottomShade: '#190E09',
    bannerColor: '#FF8C2E',
  },
  {
    id: 'tier-3',
    name: CREW_SYNC_STAGES[2].label,
    topColor: '#38D98A',
    bottomColor: '#0E2820',
    bottomShade: '#081A14',
    bannerColor: '#F2C94C',
  },
  {
    id: 'tier-4',
    name: CREW_SYNC_STAGES[3].label,
    topColor: '#A855F7',
    bottomColor: '#1E1133',
    bottomShade: '#120920',
    bannerColor: '#A855F7',
  },
];

export class GameState {
  score = 0;
  highScore = 0;
  ballNumber = 1;
  ballsTotal: number = GAME_RULES.INITIAL_BALLS;
  multiplier = 1;
  rampCompletions = 0;
  bankClears = 0;
  extraBallAwarded = false;
  ballColorIndex = 0;
  ballColorMultiplier = 1;
  spinnerCharge = 0; // 0..100 electric/hydro energy for P & E kickbacks
  private lastSpinnerMissionClockMs = -1000;

  itemShopOpen = false;
  upgradeModeQueued = false;
  upgradeModeActive = false;
  hydroLoopCount = 0; // 0..3; 3rd Hydro Tube loop launches TableBoss1 Final Boss!
  skywayPipCount = 0; // 0..3; 3rd Crystal Skyway shot launches Wild Capture Mode!
  powerBoostActive = false;
  creditBoostActive = false;
  captureModeQueued = false;
  guaranteedCaptureActive = false;
  catchRateBonus = 0; // Bonus catch probability carried from legacy or run bonuses
  frenzyRemainingMs = 0; // 12s 2X Dazzling Frenzy from FrenzyTarget 3-hit Psychic Fangs
  comboCount = 0;
  comboTimerMs = 0;
  runConsumablePurchases: Partial<Record<ConsumableItemId, number>> = {};
  pocketConsumables: FieldConsumableId[] = [];
  roeWaiverCharges = 0;
  tempBossBonusDamage = 0;
  extraBallsPurchasedThisRun = 0;
  activeCaptureBoostTimerMs = 0;
  readonly runChallenges = {
    wildCatch: false,
    bossBreaker: false,
    comboAce: false,
    emblemAwarded: false,
  };
  lastRunCreditsEarned = 0;
  runStartHighScore = 0;
  runSpecimensCaught = 0;
  runUpgrades = 0;
  runAchievementsUnlocked = 0;
  runBossesDefeated = 0;

  readonly shopStore: ItemShopStore;
  readonly toolsetStore: ToolsetRackStore;
  readonly missionLog: MissionLogStore;
  readonly mission: CptMissionController;
  readonly knowledgeStore = new KnowledgeStore();
  readonly table1Compendium: CompendiumStore;
  readonly table2Compendium: Table2CompendiumStore;
  readonly table3Compendium: Table3CompendiumStore;
  readonly table4Compendium: Table4CompendiumStore;
  readonly table5Compendium: Table5CompendiumStore;

  lastAarReport: AarReportSnapshot | null = null;
  missionFinishedThisRun = false;
  private onMissionCompleted: ((report: AarReportSnapshot) => void) | null = null;
  private onMissionStepCompleted:
    | ((stepLabel: string, phase: string, isPhaseChange: boolean) => void)
    | null = null;
  private onPostMissionTick: (() => void) | null = null;
  private onRoeLockout: (() => void) | null = null;
  private onRoeWaiverUsed: (() => void) | null = null;
  private onCrewSyncEscalated: ((stageIndex: number) => void) | null = null;
  private onPhaseIntelCheck: ((phase: 'EXEC' | 'POST_MISSION') => void) | null = null;

  skillShotRemainingMs = 0;
  ballSaverRemainingMs: number = GAME_RULES.BALL_SAVER_DURATION_MS;
  tiltMeter = 0;
  tiltDecayGraceMs = 0;
  tiltLockRemainingMs = 0;
  isTilted = false;

  phase: GamePhase = 'READY';
  private pausedFromPhase: GamePhase | null = null;
  bonusCountdownMs = 0;
  lastBonusAwarded = 0;
  lastBonusForfeited = false;
  drainWarningFlashMs = 0;
  nudgeFlashMs = 0;

  popups: ScorePopup[] = [];
  bubbles: AmbientParticle[] = [];
  banner: BannerMessage | null = null;
  theme: ThemeId = 'table1';
  activeTableId: TableSlotId = 'table1';
  /** Persisted user preference for Easy Mode (applied on New Game & Title Screen) */
  easyModePreferred = false;
  /** Active Easy Mode flag for the current run */
  easyMode = false;
  readonly achievementStore = new AchievementStore();
  readonly dailyChallengeStore = new DailyChallengeStore();
  private onAchievementUnlocked: ((spec: AchievementSpec) => void) | null = null;
  private onDailyCompleted: ((status: DailyChallengeStatus, payout: number) => void) | null = null;

  setOnAchievementUnlocked(cb: ((spec: AchievementSpec) => void) | null): void {
    this.onAchievementUnlocked = cb;
  }

  setOnDailyCompleted(cb: ((status: DailyChallengeStatus, payout: number) => void) | null): void {
    this.onDailyCompleted = cb;
  }

  setOnMissionCompleted(cb: ((report: AarReportSnapshot) => void) | null): void {
    this.onMissionCompleted = cb;
  }

  setOnMissionStepCompleted(
    cb: ((stepLabel: string, phase: string, isPhaseChange: boolean) => void) | null,
  ): void {
    this.onMissionStepCompleted = cb;
  }

  setOnPostMissionTick(cb: (() => void) | null): void {
    this.onPostMissionTick = cb;
  }

  setOnRoeLockout(cb: (() => void) | null): void {
    this.onRoeLockout = cb;
  }

  setOnRoeWaiverUsed(cb: (() => void) | null): void {
    this.onRoeWaiverUsed = cb;
  }

  setOnCrewSyncEscalated(cb: ((stageIndex: number) => void) | null): void {
    this.onCrewSyncEscalated = cb;
  }

  setOnPhaseIntelCheck(cb: ((phase: 'EXEC' | 'POST_MISSION') => void) | null): void {
    this.onPhaseIntelCheck = cb;
  }

  applyPhaseIntelOutcome(
    phase: 'EXEC' | 'POST_MISSION',
    question: KnowledgeQuestionSpec,
    isCorrect: boolean,
  ): { masteryCredits: number; firstTimeMastered: boolean; effectText: string } {
    const rec = this.knowledgeStore.recordAnswer(question.id, isCorrect);
    if (rec.masteryCredits > 0) {
      this.toolsetStore.addCredits(rec.masteryCredits, true, this.activeTableId);
    }

    let effectText: string;
    if (isCorrect) {
      this.toolsetStore.addCredits(120, true, this.activeTableId);
      this.ballSaverRemainingMs = Math.max(this.ballSaverRemainingMs, 12_000);
      const stepRes = this.mission.advanceActiveObjectiveByConsumable(1, 'INTEL');
      this.handleMissionStepResult(stepRes, 180, 320, 'INTEL');
      this.mission.addPositiveOutcome(
        `Cleared ${phase === 'EXEC' ? 'EXEC' : 'POST-MISSION'} Intel Check (${question.id.toUpperCase()})`,
      );
      effectText = '+120 CR · 12S BALL SAVER · +1 TASK PIP';
    } else {
      if (this.isRoeEnforced()) {
        this.tiltMeter = Math.min(2, this.tiltMeter + 1);
        effectText = '+1 ROE HEAT (NON-FATAL)';
      } else if (this.ballSaverRemainingMs > 0) {
        this.ballSaverRemainingMs = Math.max(0, this.ballSaverRemainingMs - 5_000);
        effectText = '-5S BALL SAVER';
      } else {
        this.score = Math.max(0, this.score - 300);
        effectText = '-300 SCORE PENALTY';
      }
      this.mission.addImprovement(
        `Review ${question.tags?.[0] ?? question.pillar.toUpperCase()}: ${question.intelBrief}`,
      );
    }

    return {
      masteryCredits: rec.masteryCredits,
      firstTimeMastered: rec.firstTimeMastered,
      effectText,
    };
  }

  applyBossBreachOutcome(
    question: KnowledgeQuestionSpec,
    isCorrect: boolean,
  ): { masteryCredits: number; firstTimeMastered: boolean; effectText: string } {
    const rec = this.knowledgeStore.recordAnswer(question.id, isCorrect);
    if (rec.masteryCredits > 0) {
      this.toolsetStore.addCredits(rec.masteryCredits, true, this.activeTableId);
    }

    let effectText: string;
    if (isCorrect) {
      this.tempBossBonusDamage = Math.min(6, this.tempBossBonusDamage + 2);
      this.toolsetStore.addCredits(100, true, this.activeTableId);
      this.ballSaverRemainingMs = Math.max(this.ballSaverRemainingMs, 12_000);
      this.mission.addPositiveOutcome(
        `Boss Pre-Breach Intel verified (${question.id.toUpperCase()})`,
      );
      effectText = '+2 BOSS DMG · EXPOSED 6S · +8S · +100 CR';
    } else {
      this.mission.addImprovement(
        `Boss Pre-Breach miss — review ${question.tags?.[0] ?? question.pillar.toUpperCase()}`,
      );
      effectText = 'BOSS +2 HP · -5S ARENA TIMER';
    }

    return {
      masteryCredits: rec.masteryCredits,
      firstTimeMastered: rec.firstTimeMastered,
      effectText,
    };
  }

  applyArmoryBountyOutcome(
    question: KnowledgeQuestionSpec,
    isCorrect: boolean,
    tableId: TableSlotId = this.activeTableId,
  ): { masteryCredits: number; firstTimeMastered: boolean; effectText: string } {
    const rec = this.knowledgeStore.recordAnswer(question.id, isCorrect);
    if (rec.masteryCredits > 0) {
      this.toolsetStore.addCredits(rec.masteryCredits, true, tableId);
    }

    let effectText: string;
    if (isCorrect) {
      this.toolsetStore.addCredits(120, true, tableId);
      effectText = '+120 CR ARMORY BOUNTY EARNED!';
    } else {
      const deducted = this.toolsetStore.deductCreditsFloor(40, tableId);
      effectText = deducted > 0 ? `-${deducted} CR INTEL BOUNTY FEE` : '0 CR FEE (FLOORED)';
    }

    return {
      masteryCredits: rec.masteryCredits,
      firstTimeMastered: rec.firstTimeMastered,
      effectText,
    };
  }

  isRoeEnforced(): boolean {
    return isRoeEnforcedTable(this.activeTableId);
  }

  getActiveOtSiteId(): OtIcsSiteId {
    return this.missionLog.getSelectedOtSite();
  }

  setOtSiteId(siteId: OtIcsSiteId): void {
    this.missionLog.setSelectedOtSite(siteId);
    if (this.activeTableId === 'table5') {
      this.mission.resetForTable('table5', siteId, this.missionLog.getSelectedMockScenario());
    }
  }

  getActiveMockScenarioId(): MockScenarioId {
    return this.missionLog.getSelectedMockScenario();
  }

  setMockScenarioId(scenarioId: MockScenarioId): void {
    this.missionLog.setSelectedMockScenario(scenarioId);
    if (this.activeTableId === 'table4') {
      this.mission.resetForTable('table4', this.missionLog.getSelectedOtSite(), scenarioId);
    }
  }

  showNextTaskBanner(prefix = 'NEXT TASK'): void {
    const obj = this.mission.getCurrentObjective();
    if (!obj || this.mission.getState().phase === 'COMPLETE') return;
    this.showBanner(
      `${prefix}: ${obj.shortLabel}`,
      obj.actionInstruction,
      '#FFE066',
      '#162C47',
      2200,
    );
  }

  private handleMissionStepResult(
    res: MissionStepEventResult,
    x?: number,
    y?: number,
    sourceLabel?: string,
  ): void {
    const px = x ?? 180;
    const py = y ?? 420;
    if (!res.progressed) return;

    if (!res.stepCompleted || !res.completedStep) {
      if (res.progress !== undefined && res.required !== undefined) {
        this.pushPopup({
          x: px,
          y: py - 24,
          text: `${sourceLabel ? `${sourceLabel} ` : ''}+1 TASK ${res.progress}/${res.required}`,
          color: '#7CE8FF',
          lifeMs: 950,
          maxLifeMs: 950,
        });
      }
      return;
    }

    this.shopStore.addCredits(60);
    this.addScore(1500, true, px, py - 24, PALETTE.YELLOW);

    const nextHint = res.nextStep ? `NEXT: ${res.nextStep.actionInstruction}` : 'OBJECTIVE CLEARED';
    if (res.phaseChangedTo === 'EXEC') {
      this.showBanner('PREP COMPLETE!', `PHASE 2 · ${nextHint}`, PALETTE.WHITE, PALETTE.BLUE, 2400);
    } else if (res.phaseChangedTo === 'POST_MISSION') {
      this.showBanner('EXEC COMPLETE!', `TIMED POST · ${nextHint}`, PALETTE.WHITE, PALETTE.RED, 2500);
    } else if (res.mitreUnlocked) {
      this.showBanner(
        `TTP ${res.mitreUnlocked}!`,
        nextHint,
        PALETTE.WHITE,
        PALETTE.PURPLE,
        2200,
      );
    } else {
      this.showBanner(
        `${res.completedStep.shortLabel} OK!`,
        nextHint,
        PALETTE.WHITE,
        PALETTE.GREEN,
        2000,
      );
    }

    this.onMissionStepCompleted?.(
      res.completedStep.shortLabel,
      res.phaseChangedTo ?? res.completedStep.phase,
      Boolean(res.phaseChangedTo),
    );

    if (
      !res.missionFinished &&
      (res.phaseChangedTo === 'EXEC' || res.phaseChangedTo === 'POST_MISSION') &&
      this.knowledgeStore.isInRunChecksEnabled()
    ) {
      this.onPhaseIntelCheck?.(res.phaseChangedTo);
    }

    if (res.missionFinished) {
      this.completeMissionNow();
    }
  }

  reportMissionEvent(targetKind: PinballTargetKind, x?: number, y?: number, bonusPip = 0): void {
    if (this.isTilted || this.phase === 'GAME_OVER' || this.phase === 'BONUS_TALLY') return;
    if (this.mission.getState().phase === 'COMPLETE') return;
    const res = this.mission.recordPinballEvent(targetKind, bonusPip);
    this.handleMissionStepResult(res, x, y);
  }

  serializeFieldGear(): {
    pocketConsumables: FieldConsumableId[];
    roeWaiverCharges: number;
    tempBossBonusDamage: number;
    extraBallsPurchasedThisRun: number;
    activeCaptureBoostTimerMs: number;
  } {
    return {
      pocketConsumables: [...this.pocketConsumables],
      roeWaiverCharges: this.roeWaiverCharges,
      tempBossBonusDamage: this.tempBossBonusDamage,
      extraBallsPurchasedThisRun: this.extraBallsPurchasedThisRun,
      activeCaptureBoostTimerMs: Math.round(this.activeCaptureBoostTimerMs),
    };
  }

  hydrateFieldGear(raw: unknown): void {
    if (!raw || typeof raw !== 'object') return;
    const obj = raw as Record<string, unknown>;
    if (Array.isArray(obj.pocketConsumables)) {
      this.pocketConsumables = obj.pocketConsumables
        .filter((id): id is FieldConsumableId => typeof id === 'string' && Boolean(getFieldConsumableSpec(id as FieldConsumableId)))
        .slice(0, MAX_POCKET_CONSUMABLES);
    }
    if (typeof obj.roeWaiverCharges === 'number') {
      this.roeWaiverCharges = safeInt(obj.roeWaiverCharges, 0, 10, 0);
    }
    if (typeof obj.tempBossBonusDamage === 'number') {
      this.tempBossBonusDamage = safeInt(obj.tempBossBonusDamage, 0, 10, 0);
    }
    if (typeof obj.extraBallsPurchasedThisRun === 'number') {
      this.extraBallsPurchasedThisRun = safeInt(obj.extraBallsPurchasedThisRun, 0, MAX_EXTRA_BALLS_PURCHASED, 0);
    }
    if (typeof obj.activeCaptureBoostTimerMs === 'number') {
      this.activeCaptureBoostTimerMs = safeInt(obj.activeCaptureBoostTimerMs, 0, 120_000, 0);
    }
  }

  isPostMissionTaskLockActive(): boolean {
    const p = this.mission.getState().phase;
    return p === 'POST_MISSION' || p === 'COMPLETE';
  }

  private applyFieldConsumableEffect(spec: FieldConsumableSpec, source: 'purchase' | 'deploy'): string {
    const taskLocked = this.isPostMissionTaskLockActive();
    const tryAdvanceTask = (): boolean => {
      if (taskLocked) return false;
      const res = this.mission.advanceActiveObjectiveByConsumable(1, spec.hudTag);
      this.handleMissionStepResult(res, 180, 320, spec.hudTag);
      return true;
    };

    switch (spec.id) {
      case 'field_battery':
        this.ballSaverRemainingMs = Math.max(this.ballSaverRemainingMs, 15_000);
        return '15S BALL SAVER ARMED!';
      case 'evo_accelerator':
        if (!this.upgradeModeQueued && getUnupgradedCandidates(this, this.activeTableId).length > 0) {
          this.upgradeModeQueued = true;
          return 'TTP HUNT QUEUED!';
        }
        this.addScore(3000, false, 180, 320, '#FFE066');
        return '+3,000 TTP BONUS!';
      case 'crew_sync_boost':
        this.multiplier = Math.min(GAME_RULES.MAX_MULTIPLIER, this.multiplier + 1);
        this.addScore(1500, true, 180, 320, '#3EC4D4');
        return `MULT ${this.multiplier}X + BURST!`;
      case 'extra_ball_req':
        this.extraBallsPurchasedThisRun += 1;
        this.ballsTotal += 1;
        this.recordExtraBallEarned();
        return '+1 EXTRA BALL!';
      case 'th_ioc_pack': {
        this.activeCaptureBoostTimerMs = Math.max(this.activeCaptureBoostTimerMs, 25_000);
        const advanced = tryAdvanceTask();
        return advanced ? 'IOC +1 TASK · CATCH+' : 'IOC CATCH+ · TASK LOCKED';
      }
      case 'th_yara_sweep': {
        this.addScore(2500, true, 180, 320, '#6CE6FF');
        const advanced = tryAdvanceTask();
        return advanced ? 'YARA SWEEP +2.5K!' : 'YARA +2.5K · TASK LOCKED';
      }
      case 'th_pcap_dump': {
        this.toolsetStore.addCredits(60, true);
        this.addScore(1500, true, 180, 320, '#48C2E6');
        const advanced = tryAdvanceTask();
        return advanced ? 'PCAP +1 TASK +60 CR' : 'PCAP +60 CR · TASK LOCKED';
      }
      case 'pt_cli_macro': {
        this.addScore(2500, true, 180, 320, '#FF8C2E');
        const advanced = tryAdvanceTask();
        return advanced ? 'CLI MACRO +2.5K!' : 'CLI +2.5K · TASK LOCKED';
      }
      case 'pt_exploit_payload': {
        this.tempBossBonusDamage = Math.min(6, this.tempBossBonusDamage + 2);
        const advanced = tryAdvanceTask();
        return advanced
          ? `+2 BOSS DMG (${this.tempBossBonusDamage})!`
          : `+2 BOSS DMG · TASK LOCKED`;
      }
      case 'pt_roe_waiver':
        this.roeWaiverCharges += 1;
        return `ROE WAIVER READY (${this.roeWaiverCharges})`;
      case 'ir_disk_cloner': {
        this.addScore(3000, true, 180, 320, '#F2C94C');
        const advanced = tryAdvanceTask();
        return advanced ? 'DISK CLONE +3K!' : 'CLONE +3K · TASK LOCKED';
      }
      case 'ir_host_isolation': {
        this.ballSaverRemainingMs = Math.max(this.ballSaverRemainingMs, 15_000);
        const advanced = tryAdvanceTask();
        return advanced ? '15S ISOLATION +1!' : '15S ISOL · TASK LOCKED';
      }
      case 'ir_ram_dump': {
        this.multiplier = Math.min(GAME_RULES.MAX_MULTIPLIER, this.multiplier + 1);
        const advanced = tryAdvanceTask();
        return advanced
          ? `RAM DUMP +1X (${this.multiplier}X)`
          : `RAM +1X · TASK LOCKED`;
      }
      case 'sim_white_cell': {
        this.addScore(2500, true, 180, 320, '#48C26A');
        const advanced = tryAdvanceTask();
        return advanced ? 'INJECT +1 TASK!' : 'INJECT +2.5K · TASK LOCKED';
      }
      case 'sim_snapshot': {
        this.ballSaverRemainingMs = Math.max(this.ballSaverRemainingMs, 15_000);
        this.tiltMeter = 0;
        const advanced = tryAdvanceTask();
        return advanced ? 'SNAPSHOT +15S +1!' : 'SNAP +15S · TASK LOCKED';
      }
      case 'sim_roe_pass':
        this.roeWaiverCharges += 1;
        this.multiplier = Math.min(GAME_RULES.MAX_MULTIPLIER, this.multiplier + 1);
        return `ROE+${this.roeWaiverCharges} · ${this.multiplier}X`;
      case 'ot_network_tap': {
        this.addScore(2500, true, 180, 320, '#72D9E6');
        const advanced = tryAdvanceTask();
        return advanced ? 'OT TAP +1 TASK!' : 'OT TAP +2.5K · TASK LOCKED';
      }
      case 'ot_golden_plc': {
        this.ballSaverRemainingMs = Math.max(this.ballSaverRemainingMs, 15_000);
        this.tiltMeter = 0;
        const advanced = tryAdvanceTask();
        return advanced ? 'PLC SAFE +15S +1!' : 'PLC SAFE +15S · TASK LOCKED';
      }
      case 'ot_maint_window':
        this.roeWaiverCharges += 1;
        this.ballSaverRemainingMs = Math.max(this.ballSaverRemainingMs, 12_000);
        return `ROE+${this.roeWaiverCharges} · +12S SAVE`;
    }
    return source === 'deploy' ? 'DEPLOYED!' : 'ACTIVATED!';
  }

  purchaseFieldConsumable(
    id: FieldConsumableId,
  ): { ok: boolean; reason?: string; detail?: string; spec?: FieldConsumableSpec } {
    const spec = getFieldConsumableSpec(id);
    if (!spec) return { ok: false, reason: 'UNKNOWN ITEM' };
    if (spec.scope !== 'shared' && spec.scope !== this.activeTableId) {
      return { ok: false, reason: 'WRONG TABLE' };
    }
    if (spec.advancesMissionTask && this.isPostMissionTaskLockActive()) {
      return { ok: false, reason: 'LOCKED IN POST-MISSION' };
    }
    if (spec.id === 'extra_ball_req' && this.extraBallsPurchasedThisRun >= MAX_EXTRA_BALLS_PURCHASED) {
      return { ok: false, reason: 'LIMIT REACHED (2/2)' };
    }
    if (spec.trigger === 'pocket' && this.pocketConsumables.length >= MAX_POCKET_CONSUMABLES) {
      return { ok: false, reason: `POCKET FULL (${MAX_POCKET_CONSUMABLES}/${MAX_POCKET_CONSUMABLES})` };
    }
    if (!this.toolsetStore.spendCredits(spec.cost, this.activeTableId)) {
      return { ok: false, reason: `NEED CR ${spec.cost}` };
    }
    this.achievementStore.incrementCounter('martPurchases', 1);
    this.emitDailyEvent('shopBuy', 1, this.activeTableId, 'increment');

    if (spec.trigger === 'pocket') {
      this.pocketConsumables.push(spec.id);
      return {
        ok: true,
        spec,
        detail: `Stowed in pocket (${this.pocketConsumables.length}/${MAX_POCKET_CONSUMABLES}). Press [C] to deploy!`,
      };
    }

    const detail = this.applyFieldConsumableEffect(spec, 'purchase');
    return { ok: true, spec, detail };
  }

  deployPocketConsumable(index = 0): { ok: boolean; spec?: FieldConsumableSpec; detail?: string } {
    if (this.phase !== 'PLAYING' || this.isTilted) return { ok: false };
    if (index < 0 || index >= this.pocketConsumables.length) return { ok: false };
    const [id] = this.pocketConsumables.splice(index, 1);
    const spec = getFieldConsumableSpec(id);
    if (!spec) return { ok: false };
    const detail = this.applyFieldConsumableEffect(spec, 'deploy');
    this.showBanner(`${spec.name}!`, detail, '#FFFFFF', spec.accentColor, 1800);
    return { ok: true, spec, detail };
  }

  completeMissionNow(): AarReportSnapshot {
    if (this.missionFinishedThisRun && this.lastAarReport) {
      return this.lastAarReport;
    }
    this.missionFinishedThisRun = true;
    const report = this.mission.finalizeRunForAar(true);
    this.lastAarReport = report;
    const converted = Math.floor(this.score / CREDIT_REWARDS.SCORE_DIVISOR_ON_GAME_OVER);
    this.lastRunCreditsEarned = this.shopStore.addCredits(converted + 200);
    this.missionLog.recordRunResult({
      tableId: report.tableId,
      otSiteId: report.tableId === 'table5' ? report.otSiteId : undefined,
      mockScenarioId: report.tableId === 'table4' ? report.mockScenarioId : undefined,
      completedFullMission: true,
      grade: report.grade,
      gradePercent: report.gradePercent,
      score: this.score,
      positiveOutcomes: report.aar.positiveOutcomes,
      negativeOutcomes: report.aar.negativeOutcomes,
      improvements: report.aar.improvements,
      roeViolationCount: report.roeViolationCount,
      mitreCount: report.unlockedMitreThisRun.length,
    });
    this.phase = 'GAME_OVER';
    this.showBanner(
      `MISSION GRADE ${report.grade}!`,
      `${report.gradePercent}% · AAR READY`,
      PALETTE.WHITE,
      report.grade === 'S' ? PALETTE.PURPLE : PALETTE.GREEN,
      999999,
    );
    this.onMissionCompleted?.(report);
    return report;
  }

  private emitDailyEvent(
    kind: DailyGoalKind,
    value: number,
    tableId: TableSlotId = this.activeTableId,
    mode: 'increment' | 'peak' = 'increment',
  ): void {
    const res = this.dailyChallengeStore.recordEvent(kind, value, tableId, mode);
    if (res.completedNow) {
      this.shopStore.addCredits(res.payout);
      this.onDailyCompleted?.(res.status, res.payout);
    }
  }

  getAchievementEvalSnapshot(): AchievementEvalSnapshot {
    const waterDex = this.table1Compendium.getStats();
    const fireDex = this.table2Compendium.getStats();
    const electricDex = this.table3Compendium.getStats();
    const grassDex = this.table4Compendium.getStats();
    const steelDex = this.table5Compendium.getStats();

    const runChallengesDoneCount =
      Number(this.runChallenges.wildCatch) +
      Number(this.runChallenges.bossBreaker) +
      Number(this.runChallenges.comboAce);

    return {
      activeTableId: this.activeTableId,
      score: this.score,
      easyMode: this.easyMode,
      comboCount: this.comboCount,
      ballColorIndex: this.ballColorIndex,
      runChallengesDoneCount,
      highScoresByTable: {
        table1: {
          normal: this.getHighScoreForTable('table1', false),
          easy: this.getHighScoreForTable('table1', true),
        },
        table2: {
          normal: this.getHighScoreForTable('table2', false),
          easy: this.getHighScoreForTable('table2', true),
        },
        table3: {
          normal: this.getHighScoreForTable('table3', false),
          easy: this.getHighScoreForTable('table3', true),
        },
        table4: {
          normal: this.getHighScoreForTable('table4', false),
          easy: this.getHighScoreForTable('table4', true),
        },
        table5: {
          normal: this.getHighScoreForTable('table5', false),
          easy: this.getHighScoreForTable('table5', true),
        },
      },
      dexCaughtByTable: {
        table1: waterDex.caught,
        table2: fireDex.caught,
        table3: electricDex.caught,
        table4: grassDex.caught,
        table5: steelDex.caught,
      },
      totalDexCaught:
        waterDex.caught +
        fireDex.caught +
        electricDex.caught +
        grassDex.caught +
        steelDex.caught,
      totalVariantsCaught:
        waterDex.variants +
        fireDex.variants +
        electricDex.variants +
        grassDex.variants +
        steelDex.variants,
    };
  }

  checkAchievements(silent = false): AchievementSpec[] {
    const unlocked = this.achievementStore.evaluate(this.getAchievementEvalSnapshot());
    if (unlocked.length === 0) return unlocked;
    for (const spec of unlocked) {
      if (!silent) {
        this.runAchievementsUnlocked += 1;
        this.shopStore.addCredits(spec.rewardCredits);
        this.onAchievementUnlocked?.(spec);
      }
    }
    return unlocked;
  }

  recordUpgradeComplete(): void {
    this.runUpgrades += 1;
    this.achievementStore.incrementCounter('upgrades', 1);
    this.checkAchievements();
    this.emitDailyEvent('upgrade', 1, this.activeTableId, 'increment');
  }

  recordBossVictory(tableId: TableSlotId = this.activeTableId): void {
    this.runBossesDefeated += 1;
    this.achievementStore.incrementCounter('bossWins', 1);
    if (!this.easyMode) {
      this.achievementStore.incrementCounter('normalBossWins', 1);
    }
    const tableKey: CareerCounterKey = `${tableId}BossWins`;
    this.achievementStore.incrementCounter(tableKey, 1);
    this.mission.addPositiveOutcome(`Cleared final incident boss (${tableId})`);
    this.reportMissionEvent('capture_or_boss', 180, 320);
    this.checkAchievements();
    this.emitDailyEvent('bossWin', 1, tableId, 'increment');
  }

  recordKickbackSave(): void {
    this.achievementStore.incrementCounter('kickbackSaves', 1);
    this.checkAchievements();
    this.emitDailyEvent('kickback', 1, this.activeTableId, 'increment');
  }

  recordExtraBallEarned(): void {
    this.achievementStore.incrementCounter('extraBalls', 1);
    this.checkAchievements();
  }

  constructor(
    shopStore?: ItemShopStore,
    table1Compendium?: CompendiumStore,
    table2Compendium?: Table2CompendiumStore,
    table3Compendium?: Table3CompendiumStore,
    table4Compendium?: Table4CompendiumStore,
    table5Compendium?: Table5CompendiumStore,
  ) {
    this.shopStore = shopStore ?? new ItemShopStore();
    this.toolsetStore = new ToolsetRackStore(this.activeTableId);
    this.shopStore.attachToolsetBridge({
      getBalance: (tid) => this.toolsetStore.getBalanceForTable(tid),
      addCredits: (amt, skip) => this.toolsetStore.addCredits(amt, skip),
      setActiveTable: (tid) => this.toolsetStore.setActiveTable(tid),
      setTemporaryCreditMultiplier: (mult) => this.toolsetStore.setTemporaryCreditMultiplier(mult),
      getCreditMultiplier: () => this.toolsetStore.getCreditMultiplier(),
    });
    this.missionLog = new MissionLogStore();
    this.mission = new CptMissionController({
      getEquippedPerks: (tid) => this.toolsetStore.getEquippedPerks(tid),
      onMitreTaskCompleted: (code) => {
        // Always record the MITRE T-code in the Mission Log TTP tracker
        this.missionLog.recordMitreCode(code);
        // Unlock linked Threat Actor / Malware intel entries
        const specs = this.achievementStore.unlockForMitreTask(code);
        for (const spec of specs) {
          this.runAchievementsUnlocked += 1;
          this.shopStore.addCredits(spec.rewardCredits);
          this.onAchievementUnlocked?.(spec);
        }
      },
    });
    this.mission.resetForTable(
      this.activeTableId,
      this.missionLog.getSelectedOtSite(),
      this.missionLog.getSelectedMockScenario(),
    );
    this.table1Compendium = table1Compendium ?? new CompendiumStore();
    this.table2Compendium = table2Compendium ?? new Table2CompendiumStore();
    this.table3Compendium = table3Compendium ?? new Table3CompendiumStore();
    this.table4Compendium = table4Compendium ?? new Table4CompendiumStore();
    this.table5Compendium = table5Compendium ?? new Table5CompendiumStore();
    this.easyModePreferred = this.loadEasyModePreference();
    this.easyMode = this.easyModePreferred;
    this.highScore = this.getHighScoreForTable(this.activeTableId, this.easyMode);
    this.ballSaverRemainingMs = this.getEffectiveBallSaverDurationMs();
    this.spinnerCharge = this.getEffectiveStartingSpinnerCharge();
    this.lastSpinnerMissionClockMs = -1000;
  }

  private loadEasyModePreference(): boolean {
    try {
      return window.localStorage.getItem(GAME_RULES.EASY_MODE_STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  }

  setEasyModePreference(enabled: boolean): void {
    this.easyModePreferred = enabled;
    try {
      window.localStorage.setItem(GAME_RULES.EASY_MODE_STORAGE_KEY, enabled ? '1' : '0');
    } catch {
      // Ignore storage errors
    }
  }

  enableEasyModeMidRun(): void {
    this.setEasyModePreference(true);
    this.easyMode = true;
    const prevEasyHigh = this.getHighScoreForTable(this.activeTableId, true);
    this.highScore = Math.max(prevEasyHigh, this.score);
    if (this.score > prevEasyHigh) {
      this.saveHighScore();
    }
    this.spinnerCharge = 100;
    this.ballSaverRemainingMs = Math.max(
      this.ballSaverRemainingMs,
      GAME_RULES.EASY_MODE_BALL_SAVER_BONUS_MS,
    );
  }

  getEffectiveBallSaverDurationMs(): number {
    return (
      this.shopStore.getBallSaverDurationMs() +
      this.toolsetStore.getBallSaverBonusMs() +
      (this.easyMode ? GAME_RULES.EASY_MODE_BALL_SAVER_BONUS_MS : 0)
    );
  }

  getEffectiveStartingSpinnerCharge(): number {
    return this.easyMode
      ? 100
      : Math.max(
          this.shopStore.getStartingSpinnerCharge(),
          this.toolsetStore.getStartingSpinnerCharge(),
        );
  }

  getEffectiveCenterPinSpec(): { radius: number; restitution: number } {
    const modLevel = this.shopStore.getModLevel('reinforcedPin');
    return {
      radius:
        4 +
        modLevel +
        this.toolsetStore.getCenterPinRadiusBonus() +
        (this.easyMode ? GAME_RULES.EASY_MODE_CENTER_PIN_RADIUS_BONUS : 0),
      restitution: this.easyMode ? GAME_RULES.EASY_MODE_CENTER_PIN_RESTITUTION : 0.55,
    };
  }

  getCompendiumStatsForTable(
    tableId: TableSlotId = this.activeTableId,
  ): { caught: number; seen: number; variants: number; total: number } {
    if (tableId === 'table2') {
      return this.table2Compendium.getStats();
    }
    if (tableId === 'table3') {
      return this.table3Compendium.getStats();
    }
    if (tableId === 'table4') {
      return this.table4Compendium.getStats();
    }
    if (tableId === 'table5') {
      return this.table5Compendium.getStats();
    }
    return this.table1Compendium.getStats();
  }

  private getHighScoreStorageKey(tableId: TableSlotId, easy = this.easyMode): string {
    return easy
      ? `${GAME_RULES.HIGH_SCORE_STORAGE_KEY}:${tableId}:easy`
      : `${GAME_RULES.HIGH_SCORE_STORAGE_KEY}:${tableId}`;
  }

  getHighScoreForTable(tableId: TableSlotId, easy = this.easyMode): number {
    try {
      const perTableKey = this.getHighScoreStorageKey(tableId, easy);
      const raw = window.localStorage.getItem(perTableKey);
      if (raw !== null) {
        const parsed = Number.parseInt(raw, 10);
        return safeInt(parsed, 0, 999_999_999, 0);
      }
      // Migrate legacy global high score cleanly to Table 1 Normal (Table 1)
      if (tableId === 'table1' && !easy) {
        const legacyRaw = window.localStorage.getItem(GAME_RULES.HIGH_SCORE_STORAGE_KEY);
        if (legacyRaw) {
          const parsed = safeInt(Number.parseInt(legacyRaw, 10), 0, 999_999_999, 0);
          if (parsed > 0) {
            window.localStorage.setItem(perTableKey, String(parsed));
            return parsed;
          }
        }
      }
      return 0;
    } catch {
      return 0;
    }
  }

  setActiveTable(tableId: TableSlotId): void {
    const changed = this.activeTableId !== tableId;
    this.activeTableId = tableId;
    this.shopStore.setActiveTable(tableId);
    this.highScore = this.getHighScoreForTable(tableId, this.easyMode);
    if (changed) {
      this.powerBoostActive = false;
      this.creditBoostActive = false;
      this.guaranteedCaptureActive = false;
      this.captureModeQueued = false;
      this.upgradeModeQueued = false;
      this.runConsumablePurchases = {};
      this.pocketConsumables = [];
      this.roeWaiverCharges = 0;
      this.tempBossBonusDamage = 0;
      this.extraBallsPurchasedThisRun = 0;
      this.activeCaptureBoostTimerMs = 0;
      this.shopStore.setTemporaryCreditMultiplier(1);
      if (isActiveCptTable(tableId)) {
        this.mission.resetForTable(
          tableId,
          this.missionLog.getSelectedOtSite(),
          this.missionLog.getSelectedMockScenario(),
        );
      }
      this.lastAarReport = null;
      this.missionFinishedThisRun = false;
    }
  }

  private saveHighScore(): void {
    try {
      window.localStorage.setItem(
        this.getHighScoreStorageKey(this.activeTableId, this.easyMode),
        String(this.highScore),
      );
    } catch {
      // Ignore storage errors (e.g., private mode quota)
    }
  }

  resetGame(): void {
    this.easyMode = this.easyModePreferred;
    this.highScore = this.getHighScoreForTable(this.activeTableId, this.easyMode);
    this.score = 0;
    this.ballNumber = 1;
    this.ballsTotal = GAME_RULES.INITIAL_BALLS;
    this.multiplier = 1;
    this.rampCompletions = 0;
    this.bankClears = 0;
    this.extraBallAwarded = false;
    this.ballColorIndex = 0;
    this.ballColorMultiplier = 1;
    this.spinnerCharge = this.getEffectiveStartingSpinnerCharge();
    this.lastSpinnerMissionClockMs = -1000;
    this.itemShopOpen = false;
    this.upgradeModeQueued = false;
    this.upgradeModeActive = false;
    this.hydroLoopCount = 0;
    this.skywayPipCount = 0;
    this.powerBoostActive = false;
    this.creditBoostActive = false;
    this.captureModeQueued = false;
    this.upgradeModeQueued = false;
    this.upgradeModeActive = false;
    this.guaranteedCaptureActive = false;
    this.shopStore.setTemporaryCreditMultiplier(1);
    this.catchRateBonus = 0;
    this.frenzyRemainingMs = 0;
    this.comboCount = 0;
    this.comboTimerMs = 0;
    this.runConsumablePurchases = {};
    this.pocketConsumables = [];
    this.roeWaiverCharges = 0;
    this.tempBossBonusDamage = 0;
    this.extraBallsPurchasedThisRun = 0;
    this.activeCaptureBoostTimerMs = 0;
    this.runChallenges.wildCatch = false;
    this.runChallenges.bossBreaker = false;
    this.runChallenges.comboAce = false;
    this.runChallenges.emblemAwarded = false;
    this.lastRunCreditsEarned = 0;
    this.runStartHighScore = this.highScore;
    this.runSpecimensCaught = 0;
    this.runUpgrades = 0;
    this.runAchievementsUnlocked = 0;
    this.runBossesDefeated = 0;
    this.skillShotRemainingMs = 0;
    this.ballSaverRemainingMs = this.getEffectiveBallSaverDurationMs();
    this.tiltMeter = 0;
    this.tiltDecayGraceMs = 0;
    this.tiltLockRemainingMs = 0;
    this.isTilted = false;
    this.phase = 'READY';
    this.pausedFromPhase = null;
    this.bonusCountdownMs = 0;
    this.lastBonusAwarded = 0;
    this.lastBonusForfeited = false;
    this.drainWarningFlashMs = 0;
    this.nudgeFlashMs = 0;
    this.popups = [];
    this.bubbles = [];
    this.banner = null;
    this.lastAarReport = null;
    this.missionFinishedThisRun = false;
    this.mission.resetForTable(
      this.activeTableId,
      this.missionLog.getSelectedOtSite(),
      this.missionLog.getSelectedMockScenario(),
    );
  }

  spawnBubbles(x: number, y: number, count: number): void {
    if (this.theme !== 'table1') return;
    for (let i = 0; i < count; i++) {
      if (this.bubbles.length >= 42) this.bubbles.shift();
      const maxLifeMs = 460 + Math.random() * 440;
      this.bubbles.push({
        x: x + (Math.random() - 0.5) * 18,
        y: y + (Math.random() - 0.5) * 14,
        vx: (Math.random() - 0.5) * 18,
        vy: -(24 + Math.random() * 34),
        radius: 1.5 + Math.random() * 2.2,
        lifeMs: maxLifeMs,
        maxLifeMs,
      });
    }
  }

  armSkillShot(): void {
    this.phase = 'PLAYING';
    this.skillShotRemainingMs = GAME_RULES.SKILL_SHOT_WINDOW_MS;
    if (!this.banner) {
      this.showNextTaskBanner('NEXT TASK');
    }
  }

  consumeSkillShotIfActive(x: number, y: number): number {
    if (this.skillShotRemainingMs <= 0 || this.isTilted) return 0;
    this.skillShotRemainingMs = 0;
    this.shopStore.addCredits(CREDIT_REWARDS.SKILL_SHOT);
    const pts = this.addScore(SCORE_VALUES.SKILL_SHOT, true, x, y - 16, PALETTE.GREEN);
    this.showBanner(
      'SKILL SHOT!',
      `+${pts}  +${CREDIT_REWARDS.SKILL_SHOT}P`,
      PALETTE.WHITE,
      PALETTE.GREEN,
      1600,
    );
    return pts;
  }

  getTotalMultiplier(): number {
    const frenzyMult = this.frenzyRemainingMs > 0 ? 2 : 1;
    return Math.min(
      GAME_RULES.MAX_TOTAL_MULTIPLIER,
      this.multiplier * this.ballColorMultiplier * frenzyMult,
    );
  }

  private pushPopup(popup: ScorePopup): void {
    if (this.popups.length >= MAX_POPUPS) {
      this.popups.splice(0, this.popups.length - MAX_POPUPS + 1);
    }
    this.popups.push(popup);
  }

  registerMajorShot(x: number, y: number): { combo: number; bonusPts: number; bonusP: number } {
    if (this.isTilted || this.phase === 'GAME_OVER') {
      return { combo: 0, bonusPts: 0, bonusP: 0 };
    }
    this.comboCount += 1;
    this.comboTimerMs =
      GAME_RULES.COMBO_WINDOW_MS +
      this.shopStore.getComboWindowBonusMs() +
      this.toolsetStore.getComboWindowBonusMs();
    let bonusPts = 0;
    let bonusP = 0;

    if (this.comboCount >= 2) {
      const steps = Math.min(4, this.comboCount - 1);
      bonusPts = this.addScore(steps * 250, true, x, y - 26, PALETTE.YELLOW);
      this.pushPopup({
        x,
        y: y - 38,
        text: `COMBO ${this.comboCount}X!`,
        color: PALETTE.YELLOW,
        lifeMs: 820,
        maxLifeMs: 820,
      });
    }

    if (this.comboCount >= 3 && this.comboCount % 3 === 0) {
      bonusP = this.shopStore.addCredits(CREDIT_REWARDS.COMBO_BONUS);
      this.completeChallenge('comboAce', x, y);
    }
    if (this.comboCount >= 4) {
      this.emitDailyEvent('combo', this.comboCount, this.activeTableId, 'peak');
    }
    if (this.comboCount >= 5) {
      this.checkAchievements();
    }

    return { combo: this.comboCount, bonusPts, bonusP };
  }

  completeChallenge(
    id: 'wildCatch' | 'bossBreaker' | 'comboAce',
    x: number,
    y: number,
  ): void {
    if (this.isTilted || this.runChallenges[id]) return;
    this.runChallenges[id] = true;

    if (id === 'wildCatch') {
      this.shopStore.addCredits(CREDIT_REWARDS.CHALLENGE_CAPTURE);
      this.addScore(3000, false, x, y - 28, PALETTE.GREEN);
      this.emitDailyEvent('tableCapture', 1, this.activeTableId, 'increment');
    } else if (id === 'bossBreaker') {
      this.shopStore.addCredits(CREDIT_REWARDS.CHALLENGE_BOSS_BREAKER);
      this.addScore(4000, false, x, y - 28, PALETTE.YELLOW);
    } else {
      this.shopStore.addCredits(CREDIT_REWARDS.CHALLENGE_COMBO_ACE);
      this.addScore(3000, false, x, y - 28, PALETTE.BLUE);
    }

    if (
      !this.runChallenges.emblemAwarded &&
      this.runChallenges.wildCatch &&
      this.runChallenges.bossBreaker &&
      this.runChallenges.comboAce
    ) {
      this.runChallenges.emblemAwarded = true;
      this.shopStore.addCredits(CREDIT_REWARDS.CHALLENGE_EMBLEM_SWEEP);
      this.addScore(10000, false, 161, 460, PALETTE.YELLOW);
      this.showBanner(
        'EMBLEM 01!',
        `ALL CHALLENGES +10000 +${CREDIT_REWARDS.CHALLENGE_EMBLEM_SWEEP}P`,
        PALETTE.WHITE,
        PALETTE.BLUE,
        2400,
      );
      this.emitDailyEvent('fullEmblem', 3, this.activeTableId, 'peak');
    }
    this.checkAchievements();
  }

  getConsumableCost(id: ConsumableItemId): number {
    const spec = CONSUMABLE_CATALOG.find((c) => c.id === id);
    if (!spec) return 0;
    const count = this.runConsumablePurchases[id] ?? 0;
    if (count <= 0) return spec.cost;
    const scaled = spec.cost * Math.pow(1.5, count);
    return Math.round(scaled / 50) * 50;
  }

  addScore(
    basePoints: number,
    applyMultiplier = true,
    popupX?: number,
    popupY?: number,
    popupColor: string = PALETTE.WHITE,
  ): number {
    if (this.isTilted || this.phase === 'GAME_OVER') return 0;
    const c2Scale = this.toolsetStore.getScoreMultiplier();
    const rawAwarded = applyMultiplier
      ? basePoints * this.getTotalMultiplier() * c2Scale
      : basePoints;
    const awarded = Math.round(rawAwarded);
    this.score += awarded;

    if (this.score > this.highScore) {
      this.highScore = this.score;
      this.saveHighScore();
    }

    if (popupX !== undefined && popupY !== undefined && awarded > 0) {
      this.pushPopup({
        x: popupX,
        y: popupY,
        text: `+${awarded}`,
        color: popupColor,
        lifeMs: 720,
        maxLifeMs: 720,
      });
    }

    if (!this.extraBallAwarded && this.score >= SCORE_VALUES.EXTRA_BALL_THRESHOLD) {
      this.extraBallAwarded = true;
      this.ballsTotal += 1;
      this.recordExtraBallEarned();
      this.showBanner('EXTRA BALL!', '+1 BALL AWARDED', PALETTE.WHITE, PALETTE.GREEN, 2200);
    }

    if (this.score >= 10_000) {
      this.checkAchievements();
    }
    this.emitDailyEvent('tableScore', this.score, this.activeTableId, 'peak');
    if (this.ballColorIndex >= 2) {
      this.emitDailyEvent('ballStage', this.ballColorIndex, this.activeTableId, 'peak');
    }

    return awarded;
  }

  awardBankClear(x: number, y: number): number {
    if (this.isTilted) return 0;
    this.bankClears += 1;
    this.shopStore.addCredits(CREDIT_REWARDS.BANK_CLEAR);
    const msfMult = this.toolsetStore.getBumperDropMultiplier();
    const pts = this.addScore(Math.round(SCORE_VALUES.BANK_CLEAR * msfMult), true, x, y, PALETTE.GREEN);
    this.registerMajorShot(x, y);
    if (this.multiplier < GAME_RULES.MAX_MULTIPLIER) {
      this.multiplier += 1;
    }
    this.reportMissionEvent('drop_targets', x, y);
    this.showBanner(
      '3-BANK CLEAR!',
      `MULT ${this.multiplier}X  +${CREDIT_REWARDS.BANK_CLEAR}P`,
      PALETTE.WHITE,
      PALETTE.GREEN,
      1500,
    );
    return pts;
  }

  getBallColorTheme(): BallColorTheme {
    const raw = Number.isFinite(this.ballColorIndex) ? Math.floor(this.ballColorIndex) : 0;
    const idx = Math.max(0, Math.min(BALL_COLOR_THEMES.length - 1, raw));
    return BALL_COLOR_THEMES[idx];
  }

  getBallSpeedScale(): number {
    const scales = GAME_RULES.BALL_STAGE_SPEED_SCALES;
    const idx = Math.max(0, Math.min(scales.length - 1, this.ballColorIndex));
    const base = scales[idx] ?? 1;
    return this.easyMode ? base * GAME_RULES.EASY_MODE_SPEED_SCALE : base;
  }

  getBallShotScale(): number {
    const scales = GAME_RULES.BALL_STAGE_SHOT_SCALES;
    const idx = Math.max(0, Math.min(scales.length - 1, this.ballColorIndex));
    return scales[idx] ?? 1;
  }

  getApproachDamper(): { triggerY: number; maxVy: number; damping: number } {
    const idx = Math.max(
      0,
      Math.min(GAME_RULES.BALL_STAGE_APPROACH_Y.length - 1, this.ballColorIndex),
    );
    return {
      triggerY: GAME_RULES.BALL_STAGE_APPROACH_Y[idx] ?? 670,
      maxVy: GAME_RULES.BALL_STAGE_APPROACH_MAX_VY[idx] ?? 11.2,
      damping: GAME_RULES.BALL_STAGE_APPROACH_DAMPING[idx] ?? 0.988,
    };
  }

  getBallStageSpinnerChargeScale(): number {
    const scales = GAME_RULES.BALL_STAGE_SPINNER_CHARGE_SCALES;
    const idx = Math.max(0, Math.min(scales.length - 1, this.ballColorIndex));
    return scales[idx] ?? 1;
  }

  resolveCatchRoll(): {
    willCatch: boolean;
    usedMartTier4Ball: boolean;
    effectiveBallTheme: BallColorTheme;
  } {
    const maxStageIdx = BALL_COLOR_THEMES.length - 1;
    const stageIdx = Math.max(0, Math.min(maxStageIdx, this.ballColorIndex));

    // Stage 4 TIER 4 BALL pinball is natively 100% — preserve any Arc Mart TIER 4 BALL!
    if (stageIdx >= maxStageIdx) {
      return {
        willCatch: true,
        usedMartTier4Ball: false,
        effectiveBallTheme: BALL_COLOR_THEMES[maxStageIdx],
      };
    }

    // Arc Mart TIER 4 BALL guarantees 100% on Stages 1–3 and renders the purple TIER 4 BALL!
    if (this.guaranteedCaptureActive) {
      return {
        willCatch: true,
        usedMartTier4Ball: true,
        effectiveBallTheme: BALL_COLOR_THEMES[maxStageIdx],
      };
    }

    const baseRate = GAME_RULES.BALL_STAGE_CAPTURE_RATES[stageIdx] ?? 0.45;
    const iocBoost = this.activeCaptureBoostTimerMs > 0 ? 0.2 : 0;
    const catchProb = Math.min(0.95, baseRate + this.catchRateBonus + iocBoost);
    return {
      willCatch: Math.random() < catchProb,
      usedMartTier4Ball: false,
      effectiveBallTheme: this.getBallColorTheme(),
    };
  }

  awardTopLanesComplete(x: number, y: number): BallColorTheme {
    const maxStageIdx = BALL_COLOR_THEMES.length - 1;
    const alreadyMaster = this.ballColorIndex >= maxStageIdx;
    if (!alreadyMaster) {
      this.ballColorIndex += 1;
      this.ballColorMultiplier = Math.min(GAME_RULES.MAX_MULTIPLIER, this.ballColorIndex + 1);
      this.onCrewSyncEscalated?.(this.ballColorIndex);
    } else {
      this.onCrewSyncEscalated?.(this.ballColorIndex);
    }
    this.mission.recordCrewSyncStage(this.ballColorIndex);
    this.checkAchievements();
    const theme = this.getBallColorTheme();
    if (!this.isTilted) {
      this.shopStore.addCredits(CREDIT_REWARDS.BALL_LANES_COMPLETE);
      this.addScore(SCORE_VALUES.TOP_LANES_COMPLETE, true, x, y, theme.topColor);
      const nmapBonus = this.toolsetStore.hasNmap() ? 1 : 0;
      this.reportMissionEvent('rollovers', x, y, nmapBonus);
      const spdPct = Math.round(this.getBallSpeedScale() * 100);
      this.showBanner(
        alreadyMaster ? 'PERFORMING MAX!' : `SYNC: ${theme.name}!`,
        `${this.getTotalMultiplier()}X · SPD ${spdPct}% +${CREDIT_REWARDS.BALL_LANES_COMPLETE}CR`,
        PALETTE.WHITE,
        theme.bannerColor,
        1750,
      );
    }
    return theme;
  }

  reportSpinnerPass(x: number, y: number, clockMs?: number): boolean {
    if (this.isTilted || this.phase === 'GAME_OVER' || this.phase === 'BONUS_TALLY') {
      return false;
    }
    if (this.mission.getState().phase === 'COMPLETE') return false;
    if (typeof clockMs === 'number') {
      if (
        clockMs >= this.lastSpinnerMissionClockMs &&
        clockMs - this.lastSpinnerMissionClockMs < 600
      ) {
        return false;
      }
      this.lastSpinnerMissionClockMs = clockMs;
    }
    this.reportMissionEvent('spinner_orbit', x, y);
    return true;
  }

  addSpinnerCharge(amount: number): boolean {
    if (this.isTilted) return false;
    const wasFull = this.spinnerCharge >= 100;
    this.spinnerCharge = Math.min(100, this.spinnerCharge + amount);
    if (!wasFull && this.spinnerCharge >= 100) {
      const t = TABLE_THEMES[this.theme];
      if (this.theme === 'table1') {
        this.showBanner('RAIL-COIL ARMED!', 'H & T EMP KICKBACK ON', PALETTE.WHITE, t.accentPrimary, 1500);
      } else if (this.theme === 'table2') {
        this.showBanner('PROXY ARMED!', 'V & N PROXY ON', PALETTE.WHITE, t.accentPrimary, 1500);
      } else if (this.theme === 'table3') {
        this.showBanner('RECOVERY ARMED!', 'WRITE-BLOCKER ON', PALETTE.WHITE, '#1E7482', 1500);
      } else {
        this.showBanner('CHARGE FULL!', 'P & E STATIC ARMED', PALETTE.WHITE, PALETTE.YELLOW_DARK, 1500);
      }
      return true;
    }
    return false;
  }

  isKickbackArmed(): boolean {
    return !this.isTilted && this.spinnerCharge >= 100;
  }

  consumeKickbackSave(x: number, y: number): number {
    this.spinnerCharge = 0;
    this.shopStore.addCredits(CREDIT_REWARDS.KICKBACK_SAVE);
    const t = TABLE_THEMES[this.theme];
    const pts = this.addScore(SCORE_VALUES.KICKBACK_SAVE, true, x, y - 16, t.charge);
    if (this.theme === 'table1') {
      this.showBanner('EMP KICKBACK!', `+${pts}  +${CREDIT_REWARDS.KICKBACK_SAVE}P`, PALETTE.WHITE, t.accentPrimary, 1250);
    } else if (this.theme === 'table2') {
      this.showBanner('PROXY SAVE!', `+${pts}  +${CREDIT_REWARDS.KICKBACK_SAVE}P`, PALETTE.WHITE, t.accentPrimary, 1250);
    } else if (this.theme === 'table3') {
      this.showBanner('WRITE-BLOCKER SAVE!', `+${pts}  +${CREDIT_REWARDS.KICKBACK_SAVE}P`, PALETTE.WHITE, '#1E7482', 1250);
    } else {
      this.showBanner('STATIC SAVE!', `+${pts}  +${CREDIT_REWARDS.KICKBACK_SAVE}P`, PALETTE.WHITE, PALETTE.YELLOW_DARK, 1250);
    }
    return pts;
  }

  awardArcWhirlpoolOpen(x: number, y: number): number {
    if (this.isTilted) return 0;
    this.shopStore.addCredits(CREDIT_REWARDS.APEX_LANES_COMPLETE);
    const pts = this.addScore(SCORE_VALUES.APEX_COMPLETE, true, x, y, PALETTE.BLUE);
    this.showBanner(
      'DATA SINK OPEN!',
      'AIM CENTER RADAR',
      PALETTE.WHITE,
      PALETTE.BLUE,
      2000,
    );
    return pts;
  }

  awardArcVolcanoOpen(x: number, y: number): number {
    if (this.isTilted) return 0;
    this.shopStore.addCredits(CREDIT_REWARDS.APEX_LANES_COMPLETE);
    const pts = this.addScore(SCORE_VALUES.APEX_COMPLETE, true, x, y, '#FF6B35');
    this.showBanner(
      'C2 VORTEX OPEN!',
      'AIM CENTER TARGET',
      PALETTE.WHITE,
      '#F2643B',
      2000,
    );
    return pts;
  }

  awardArcTeslaOpen(x: number, y: number): number {
    if (this.isTilted) return 0;
    this.shopStore.addCredits(CREDIT_REWARDS.APEX_LANES_COMPLETE);
    const pts = this.addScore(SCORE_VALUES.APEX_COMPLETE, true, x, y, '#FFE066');
    this.showBanner(
      'FORENSIC SCANNER!',
      'AIM CENTER DAIS',
      '#FFF8CC',
      '#1E7482',
      2000,
    );
    return pts;
  }

  awardWhirlpoolRouletteBonus(
    bonusId:
      | 'jackpot'
      | 'credits'
      | 'ballUpgrade'
      | 'ballSaver'
      | 'hydroFull'
      | 'extraBall'
      | 'catchMode'
      | 'itemShop'
      | 'abyssalBoss'
      | 'evoMode',
    x: number,
    y: number,
  ): { title: string; subtitle: string; points: number } {
    if (this.isTilted) {
      return { title: 'ROULETTE', subtitle: 'TILTED', points: 0 };
    }

    this.achievementStore.incrementCounter('rouletteSpins', 1);
    this.reportMissionEvent('center_pocket', x, y);
    this.checkAchievements();
    this.emitDailyEvent('roulette', 1, this.activeTableId, 'increment');

    if (bonusId === 'jackpot') {
      const pts = this.addScore(5000, true, x, y - 10, PALETTE.RED);
      this.showBanner('JACKPOT BONUS!', `+${pts} PTS`, PALETTE.WHITE, PALETTE.RED, 1900);
      return { title: 'JACKPOT BONUS!', subtitle: `+${pts} PTS`, points: pts };
    }

    if (bonusId === 'credits') {
      const haul = CREDIT_REWARDS.ROULETTE_HAUL;
      this.shopStore.addCredits(haul);
      const pts = this.addScore(1000, true, x, y - 10, PALETTE.YELLOW);
      this.showBanner('TREASURE HAUL!', `+${haul}P  +${pts} PTS`, PALETTE.WHITE, PALETTE.YELLOW_DARK, 1900);
      return { title: 'TREASURE HAUL!', subtitle: `+${haul}P  +${pts} PTS`, points: pts };
    }

    if (bonusId === 'ballUpgrade') {
      const maxStageIdx = BALL_COLOR_THEMES.length - 1;
      if (this.ballColorIndex >= maxStageIdx) {
        this.ballsTotal += 1;
        const pts = this.addScore(3500, true, x, y - 10, PALETTE.GREEN);
        this.showBanner('MASTER +1 BALL!', `+${pts} PTS`, PALETTE.WHITE, PALETTE.GREEN, 2000);
        return { title: 'MASTER +1 BALL!', subtitle: `+${pts} PTS`, points: pts };
      }
      this.ballColorIndex += 1;
      this.ballColorMultiplier = Math.min(GAME_RULES.MAX_MULTIPLIER, this.ballColorMultiplier + 1);
      const theme = this.getBallColorTheme();
      const pts = this.addScore(2000, true, x, y - 10, theme.topColor);
      this.showBanner(`${theme.name} BALL!`, `ROULETTE UPGRADE +${pts}`, PALETTE.WHITE, theme.bannerColor, 2000);
      return { title: `${theme.name} BALL!`, subtitle: `ROULETTE UPGRADE +${pts}`, points: pts };
    }

    if (bonusId === 'ballSaver') {
      const durMs = this.shopStore.getBallSaverDurationMs();
      this.ballSaverRemainingMs = Math.max(this.ballSaverRemainingMs, durMs);
      const pts = this.addScore(1500, true, x, y - 10, PALETTE.BLUE);
      const secs = Math.round(durMs / 1000);
      this.showBanner('BALL SAVER MAX!', `${secs}S SHIELD +${pts}`, PALETTE.WHITE, PALETTE.BLUE, 1900);
      return { title: 'BALL SAVER MAX!', subtitle: `${secs}S SHIELD +${pts}`, points: pts };
    }

    if (bonusId === 'hydroFull') {
      this.spinnerCharge = 100;
      const pts = this.addScore(1500, true, x, y - 10, PALETTE.GREEN);
      if (this.activeTableId === 'table2') {
        this.showBanner('PWR MAXED!', `PROXY 100% +${pts}`, PALETTE.WHITE, '#F2643B', 1900);
        return { title: 'PWR MAXED!', subtitle: `PROXY 100% +${pts}`, points: pts };
      }
      if (this.activeTableId === 'table3') {
        this.showBanner('IMAGING 100%!', `RECOVERY 100% +${pts}`, PALETTE.WHITE, '#1E7482', 1900);
        return { title: 'IMAGING 100%!', subtitle: `RECOVERY 100% +${pts}`, points: pts };
      }
      if (this.activeTableId === 'table4') {
        this.showBanner('SIM POWER 100%!', `KICKER ARMED +${pts}`, '#071A0F', '#48C26A', 1900);
        return { title: 'SIM POWER 100%!', subtitle: `KICKER ARMED +${pts}`, points: pts };
      }
      if (this.activeTableId === 'table5') {
        this.showBanner('BUS CHARGE 100%!', `INTERLOCK READY +${pts}`, '#151A20', '#F2C94C', 1900);
        return { title: 'BUS CHARGE 100%!', subtitle: `INTERLOCK READY +${pts}`, points: pts };
      }
      this.showBanner('CHARGE MAXED!', `KICKBACK 100% +${pts}`, PALETTE.WHITE, PALETTE.GREEN, 1900);
      return { title: 'CHARGE MAXED!', subtitle: `KICKBACK 100% +${pts}`, points: pts };
    }

    if (bonusId === 'catchMode') {
      const pts = this.addScore(1500, true, x, y - 10, PALETTE.RED);
      this.showBanner('CAPTURE MODE!', `ROULETTE BONUS +${pts}`, PALETTE.WHITE, PALETTE.RED, 1900);
      return { title: 'CAPTURE MODE!', subtitle: `ROULETTE BONUS +${pts}`, points: pts };
    }

    if (bonusId === 'itemShop') {
      const pts = this.addScore(1000, true, x, y - 10, PALETTE.BLUE);
      this.showBanner('ARMORY VISIT!', `FREE ENTRY +${pts} PTS`, PALETTE.WHITE, PALETTE.BLUE, 1900);
      return { title: 'ARMORY VISIT!', subtitle: `FREE ENTRY +${pts} PTS`, points: pts };
    }

    if (bonusId === 'abyssalBoss') {
      if (this.activeTableId === 'table2') {
        this.showBanner('FIN7 BREACH LAB!', 'ENTER FIN7 BOSS!', PALETTE.WHITE, '#F2643B', 1600);
        return { title: 'FIN7 BREACH LAB!', subtitle: 'BOSS BATTLE!', points: 0 };
      }
      if (this.activeTableId === 'table3') {
        this.showBanner('ISOLATION AIRLOCK!', 'ENTER LAZARUS BOSS!', '#FFF8CC', '#1E7482', 1600);
        return { title: 'ISOLATION AIRLOCK!', subtitle: 'BOSS BATTLE!', points: 0 };
      }
      if (this.activeTableId === 'table4') {
        this.showBanner('RED CELL OVERLORD!', 'ENTER CYBER RANGE BOSS!', '#EBFFD6', '#26783E', 1600);
        return { title: 'RED CELL OVERLORD!', subtitle: 'BOSS BATTLE!', points: 0 };
      }
      if (this.activeTableId === 'table5') {
        this.showBanner('SANDWORM ICS GRID!', 'ENTER APT44 BOSS!', '#151A20', '#F2C94C', 1600);
        return { title: 'SANDWORM ICS GRID!', subtitle: 'BOSS BATTLE!', points: 0 };
      }
      this.showBanner('C2 SERVER NEST!', 'ENTER C2 BUNKER BOSS!', PALETTE.WHITE, '#9C6EFF', 1600);
      return { title: 'C2 SERVER NEST!', subtitle: 'BOSS BATTLE!', points: 0 };
    }

    if (bonusId === 'evoMode') {
      const pts = this.addScore(1000, true, x, y - 10, '#FFE066');
      this.showBanner('UPG MODE!', `UPGRADE READY +${pts}`, PALETTE.WHITE, '#C9661E', 1900);
      return { title: 'UPG MODE!', subtitle: `UPGRADE READY +${pts}`, points: pts };
    }

    // extraBall
    this.ballsTotal += 1;
    this.recordExtraBallEarned();
    const pts = this.addScore(2000, true, x, y - 10, PALETTE.PURPLE);
    this.showBanner('EXTRA BALL!', `ROULETTE +1 BALL +${pts}`, PALETTE.WHITE, PALETTE.PURPLE, 2100);
    return { title: 'EXTRA BALL!', subtitle: `ROULETTE +1 BALL +${pts}`, points: pts };
  }

  awardArcComplete(x: number, y: number): number {
    if (this.isTilted) return 0;

    this.shopStore.addCredits(CREDIT_REWARDS.APEX_LANES_COMPLETE);
    const maxStageIdx = BALL_COLOR_THEMES.length - 1;
    const isTier4Ball = this.ballColorIndex >= maxStageIdx;

    if (isTier4Ball) {
      this.ballsTotal += 1;
      const pts = this.addScore(SCORE_VALUES.APEX_COMPLETE, true, x, y, PALETTE.GREEN);
      this.showBanner(
        'EXTRA BALL!',
        `APEX MASTER +${pts}  +${CREDIT_REWARDS.APEX_LANES_COMPLETE}P`,
        PALETTE.WHITE,
        PALETTE.GREEN,
        2100,
      );
      return pts;
    }

    this.ballColorIndex += 1;
    this.ballColorMultiplier = Math.min(GAME_RULES.MAX_MULTIPLIER, this.ballColorMultiplier + 1);
    const theme = this.getBallColorTheme();
    const pts = this.addScore(SCORE_VALUES.APEX_COMPLETE, true, x, y, theme.topColor);
    const spdPct = Math.round(this.getBallSpeedScale() * 100);
    this.showBanner(
      `${theme.name} BALL!`,
      `${this.getTotalMultiplier()}X · SPD ${spdPct}% +${CREDIT_REWARDS.APEX_LANES_COMPLETE}P`,
      PALETTE.WHITE,
      theme.bannerColor,
      1900,
    );
    return pts;
  }

  awardRampComplete(
    x: number,
    y: number,
    suppressBanner = false,
    tableBoss1AlreadyActive = false,
  ): { points: number; triggerTableBoss1: boolean } {
    if (this.isTilted) return { points: 0, triggerTableBoss1: false };
    this.rampCompletions += 1;
    this.shopStore.addCredits(CREDIT_REWARDS.RAMP_COMPLETE);
    const pts = this.addScore(SCORE_VALUES.UPPER_RAMP, true, x, y, PALETTE.BLUE);
    this.registerMajorShot(x, y);
    this.reportMissionEvent('skyway_ramp', x, y);

    if (tableBoss1AlreadyActive) {
      if (!suppressBanner) {
        this.showBanner(
          'FIBER RAMP CLEAR!',
          `+${pts}  +${CREDIT_REWARDS.RAMP_COMPLETE}P`,
          PALETTE.WHITE,
          PALETTE.BLUE,
          1350,
        );
      }
      return { points: pts, triggerTableBoss1: false };
    }

    this.hydroLoopCount = Math.min(GAME_RULES.LOOP_COUNT_FOR_BOSS, this.hydroLoopCount + 1);
    const triggerTableBoss1 = this.hydroLoopCount >= GAME_RULES.LOOP_COUNT_FOR_BOSS;
    if (!triggerTableBoss1 && !suppressBanner) {
      this.showBanner(
        `CONDUIT LOOP ${this.hydroLoopCount}/${GAME_RULES.LOOP_COUNT_FOR_BOSS}`,
        `+${pts}  +${CREDIT_REWARDS.RAMP_COMPLETE}P`,
        PALETTE.WHITE,
        PALETTE.BLUE,
        1550,
      );
    }
    return { points: pts, triggerTableBoss1 };
  }

  awardSkywayComplete(
    route: 'flipper' | 'bumper',
    x: number,
    y: number,
    catchModeAlreadyActive = false,
  ): { points: number; triggerCatchMode: boolean } {
    if (this.isTilted) return { points: 0, triggerCatchMode: false };
    this.rampCompletions += 1;
    this.shopStore.addCredits(CREDIT_REWARDS.SKYWAY_RAMP);
    const pts = this.addScore(SCORE_VALUES.SKYWAY_RAMP, true, x, y, PALETTE.YELLOW);
    this.registerMajorShot(x, y);
    this.reportMissionEvent('skyway_ramp', x, y);

    if (catchModeAlreadyActive) {
      const routeTag = route === 'flipper' ? 'FLIPPER FEED' : 'BUMPER DROP';
      const title =
        this.activeTableId === 'table5'
          ? 'OT BUSWAY SHOT!'
          : this.activeTableId === 'table4'
            ? 'DATA RAILWAY SHOT!'
            : 'SKYWAY SHOT!';
      this.showBanner(title, `${routeTag} +${pts} +${CREDIT_REWARDS.SKYWAY_RAMP}P`, PALETTE.WHITE, PALETTE.BLUE, 1300);
      return { points: pts, triggerCatchMode: false };
    }

    this.skywayPipCount = Math.min(GAME_RULES.SKYWAY_PIPS_FOR_CAPTURE, this.skywayPipCount + 1);
    const triggerCatchMode = this.skywayPipCount >= GAME_RULES.SKYWAY_PIPS_FOR_CAPTURE;
    if (!triggerCatchMode) {
      const routeTag = route === 'flipper' ? 'FLIPPER' : 'BUMPERS';
      const prefix =
        this.activeTableId === 'table5'
          ? 'OT BUSWAY'
          : this.activeTableId === 'table4'
            ? 'DATA RAILWAY'
            : 'SKYWAY';
      this.showBanner(
        `${prefix} ${this.skywayPipCount}/${GAME_RULES.SKYWAY_PIPS_FOR_CAPTURE}`,
        `${routeTag} +${pts} +${CREDIT_REWARDS.SKYWAY_RAMP}P`,
        PALETTE.WHITE,
        PALETTE.BLUE,
        1500,
      );
    }
    return { points: pts, triggerCatchMode };
  }

  awardTableBoss1Hit(x: number, y: number, hitsDone: number, maxHits: number): number {
    if (this.isTilted) return 0;
    this.shopStore.addCredits(CREDIT_REWARDS.TABLE_BOSS_HIT);
    const pts = this.addScore(SCORE_VALUES.TABLE_BOSS_HIT, true, x, y - 18, PALETTE.BLUE);
    this.registerMajorShot(x, y);
    const remaining = Math.max(0, maxHits - hitsDone);
    this.showBanner(
      `APT DRONE ${hitsDone}/${maxHits}!`,
      remaining === 1 ? `FINAL BLOW! +${pts}` : `+${pts}  +${CREDIT_REWARDS.TABLE_BOSS_HIT}P`,
      PALETTE.WHITE,
      PALETTE.BLUE,
      1150,
    );
    return pts;
  }

  awardTableBoss1Defeat(
    x: number,
    y: number,
    isVariant: boolean,
  ): { points: number; isNewEntry: boolean; isNewVariant: boolean; extraBall: boolean } {
    if (this.isTilted) {
      return { points: 0, isNewEntry: false, isNewVariant: false, extraBall: false };
    }
    const { isNewEntry, isNewVariant } = this.table1Compendium.markCaught('t1_28', isVariant);
    this.reportMissionEvent('capture_or_boss', x, y);
    const rewardScale = isVariant ? 2 : 1;
    const rewardP = CREDIT_REWARDS.TABLE_BOSS_DEFEAT * rewardScale;
    this.shopStore.addCredits(rewardP);
    this.completeChallenge('bossBreaker', x, y);
    this.ballSaverRemainingMs = Math.max(
      this.ballSaverRemainingMs,
      GAME_RULES.TABLE_BOSS_VICTORY_SAVER_MS,
    );
    this.hydroLoopCount = 0;

    const maxStageIdx = BALL_COLOR_THEMES.length - 1;
    const alreadyMaster = this.ballColorIndex >= maxStageIdx;
    let extraBall = false;
    if (alreadyMaster) {
      this.ballsTotal += 1;
      extraBall = true;
    } else {
      this.ballColorIndex += 1;
      this.ballColorMultiplier = Math.min(GAME_RULES.MAX_MULTIPLIER, this.ballColorMultiplier + 1);
    }

    const pts = this.addScore(
      SCORE_VALUES.TABLE_BOSS_DEFEAT * rewardScale,
      false,
      x,
      y - 20,
      isVariant ? PALETTE.RED : PALETTE.YELLOW,
    );
    const title = isVariant ? 'CRITICAL APT DRONE KO!' : 'APT DRONE DEFEATED!';
    const upgradeLabel = extraBall ? '+1 EXTRA BALL' : `${this.getBallColorTheme().name} BALL`;
    this.showBanner(
      title,
      `+${pts} · +${rewardP}P · ${upgradeLabel}`,
      PALETTE.WHITE,
      isVariant ? PALETTE.RED : PALETTE.GREEN,
      2800,
    );
    return { points: pts, isNewEntry, isNewVariant, extraBall };
  }

  openItemShopAfterCatch(): boolean {
    if (this.itemShopOpen) return false;
    this.itemShopOpen = true;
    return true;
  }

  awardCatchHit(
    x: number,
    y: number,
    speciesName: string,
    hits: number,
    isFinalChance: boolean,
  ): number {
    if (this.isTilted) return 0;
    this.shopStore.addCredits(CREDIT_REWARDS.CAPTURE_HIT);
    const pts = this.addScore(SCORE_VALUES.CAPTURE_HIT, true, x, y - 16, PALETTE.BLUE);
    this.registerMajorShot(x, y);
    this.showBanner(
      isFinalChance ? 'FINAL HIT!' : `${speciesName} ${hits}/3!`,
      `+${pts}  +${CREDIT_REWARDS.CAPTURE_HIT}P`,
      PALETTE.WHITE,
      PALETTE.BLUE,
      1100,
    );
    return pts;
  }

  awardCatchSuccess(
    x: number,
    y: number,
    spec: Table1SpecimenSpec,
    isVariant: boolean,
  ): { points: number; isNewEntry: boolean; isNewVariant: boolean } {
    if (this.isTilted) return { points: 0, isNewEntry: false, isNewVariant: false };
    const { isNewEntry, isNewVariant } = this.table1Compendium.markCaught(spec.id, isVariant);
    this.runSpecimensCaught += 1;
    const bonusMult = isNewEntry || isVariant ? 2 : 1;
    const rewardP = CREDIT_REWARDS.CAPTURE_SUCCESS * bonusMult;
    this.shopStore.addCredits(rewardP);
    const diskMult = this.toolsetStore.hasDiskImaging() ? 1.2 : 1.0;
    const pts = this.addScore(
      Math.round(SCORE_VALUES.CAPTURE_SUCCESS * bonusMult * diskMult),
      true,
      x,
      y - 18,
      isVariant ? PALETTE.RED : PALETTE.GREEN,
    );
    if (this.toolsetStore.hasDiskImaging()) {
      this.ballSaverRemainingMs = Math.max(this.ballSaverRemainingMs, 5000);
    }
    this.reportMissionEvent('capture_or_boss', x, y);
    const tag = isVariant ? 'PRISMATIC ' : isNewEntry ? 'NEW ' : '';
    this.showBanner(
      `GOTCHA! ${spec.name}!`,
      `${tag}DEX +${pts} +${rewardP}P`,
      PALETTE.WHITE,
      isVariant ? PALETTE.RED : PALETTE.GREEN,
      2300,
    );
    this.completeChallenge('wildCatch', x, y);
    return { points: pts, isNewEntry, isNewVariant };
  }

  awardCaveTargetCave(x: number, y: number, hitCount = 1): number {
    if (this.isTilted) return 0;
    this.shopStore.addCredits(CREDIT_REWARDS.CAVE_ENTRY);
    const pts = this.addScore(SCORE_VALUES.CAVE_ENTRY, true, x, y - 14, PALETTE.RED);
    this.registerMajorShot(x, y);
    const title = hitCount >= 3 ? 'C2 CORE APPEARS!' : `C2 BUNKER ${hitCount}/3`;
    const sub =
      hitCount >= 3
        ? 'HIT FOR BALL UPGRADE!'
        : `+${pts}  +${CREDIT_REWARDS.CAVE_ENTRY}P`;
    this.showBanner(title, sub, PALETTE.WHITE, PALETTE.RED, hitCount >= 3 ? 1900 : 1450);
    return pts;
  }

  awardBoss1CoreHit(x: number, y: number): { points: number; upgradedTo: string; extraBall: boolean } {
    if (this.isTilted) return { points: 0, upgradedTo: this.getBallColorTheme().name, extraBall: false };

    this.shopStore.addCredits(CREDIT_REWARDS.MINI_BOSS_HIT);
    this.completeChallenge('bossBreaker', x, y);
    const maxStageIdx = BALL_COLOR_THEMES.length - 1;
    const alreadyMaster = this.ballColorIndex >= maxStageIdx;

    if (alreadyMaster) {
      this.ballsTotal += 1;
      const pts = this.addScore(SCORE_VALUES.MINI_BOSS_HIT + 500, true, x, y - 16, PALETTE.GREEN);
      this.showBanner(
        'C2 CORE BONUS!',
        `+1 EXTRA BALL  +${CREDIT_REWARDS.MINI_BOSS_HIT}P`,
        PALETTE.WHITE,
        PALETTE.GREEN,
        2100,
      );
      return { points: pts, upgradedTo: this.getBallColorTheme().name, extraBall: true };
    }

    this.ballColorIndex += 1;
    this.ballColorMultiplier = Math.min(GAME_RULES.MAX_MULTIPLIER, this.ballColorMultiplier + 1);
    const theme = this.getBallColorTheme();
    const spdPct = Math.round(this.getBallSpeedScale() * 100);
    const pts = this.addScore(SCORE_VALUES.MINI_BOSS_HIT, true, x, y - 16, theme.topColor);
    this.showBanner(
      'C2 CORE HIT!',
      `${theme.name} BALL · SPD ${spdPct}% +${CREDIT_REWARDS.MINI_BOSS_HIT}P`,
      PALETTE.WHITE,
      theme.bannerColor,
      2100,
    );
    return { points: pts, upgradedTo: theme.name, extraBall: false };
  }

  awardSideBossAHit(
    x: number,
    y: number,
    isVariant = false,
  ): { points: number; upgradedTo: string; extraBall: boolean } {
    if (this.isTilted) return { points: 0, upgradedTo: this.getBallColorTheme().name, extraBall: false };

    const rewardScale = isVariant ? 2 : 1;
    const rewardCredits = CREDIT_REWARDS.MINI_BOSS_HIT * rewardScale;
    this.shopStore.addCredits(rewardCredits);
    this.completeChallenge('bossBreaker', x, y);
    const maxStageIdx = BALL_COLOR_THEMES.length - 1;
    const alreadyMaster = this.ballColorIndex >= maxStageIdx;

    if (alreadyMaster) {
      this.ballsTotal += 1;
      const basePts = (SCORE_VALUES.MINI_BOSS_HIT + 500) * rewardScale;
      const pts = this.addScore(basePts, true, x, y - 16, isVariant ? PALETTE.RED : PALETTE.GREEN);
      this.showBanner(
        isVariant ? 'CRITICAL BOTNET!' : 'BOTNET BONUS!',
        `+1 EXTRA BALL  +${rewardCredits}P`,
        PALETTE.WHITE,
        isVariant ? PALETTE.RED : PALETTE.GREEN,
        2200,
      );
      return { points: pts, upgradedTo: this.getBallColorTheme().name, extraBall: true };
    }

    this.ballColorIndex += 1;
    this.ballColorMultiplier = Math.min(GAME_RULES.MAX_MULTIPLIER, this.ballColorMultiplier + 1);
    const theme = this.getBallColorTheme();
    const spdPct = Math.round(this.getBallSpeedScale() * 100);
    const pts = this.addScore(
      SCORE_VALUES.MINI_BOSS_HIT * rewardScale,
      true,
      x,
      y - 16,
      isVariant ? PALETTE.RED : theme.topColor,
    );
    this.showBanner(
      isVariant ? 'CRITICAL BOTNET!' : 'BOTNET HIT!',
      `${theme.name} BALL · SPD ${spdPct}% +${rewardCredits}P`,
      PALETTE.WHITE,
      isVariant ? PALETTE.RED : theme.bannerColor,
      2200,
    );
    return { points: pts, upgradedTo: theme.name, extraBall: false };
  }

  purchasePermanentMod(id: PermanentModId): boolean {
    if (!this.shopStore.buyPermanentMod(id)) return false;
    this.achievementStore.incrementCounter('martPurchases', 1);
    this.checkAchievements();
    this.emitDailyEvent('shopBuy', 1, this.activeTableId, 'increment');
    if (id === 'ballSaverCoil' && this.ballSaverRemainingMs > 0) {
      this.ballSaverRemainingMs = Math.min(
        this.getEffectiveBallSaverDurationMs(),
        this.ballSaverRemainingMs + 5000,
      );
    } else if (id === 'autoPrimeCore') {
      const floor = this.getEffectiveStartingSpinnerCharge();
      if (this.spinnerCharge < floor) this.spinnerCharge = floor;
    }
    return true;
  }

  rollVariant(baseChance: number): boolean {
    return Math.random() < Math.min(0.65, baseChance * this.shopStore.getVariantOddsMultiplier());
  }

  canPurchaseConsumable(id: ConsumableItemId): boolean {
    if (id === 'ballTierUp' && this.ballColorIndex >= BALL_COLOR_THEMES.length - 1) {
      return false;
    }
    if (id === 'powerBoost' && this.powerBoostActive) {
      return false;
    }
    if (id === 'creditBoost' && this.creditBoostActive) {
      return false;
    }
    if (id === 'captureBeacon' && this.captureModeQueued) {
      return false;
    }
    if (
      id === 'guaranteedCapture' &&
      (this.guaranteedCaptureActive || this.ballColorIndex >= BALL_COLOR_THEMES.length - 1)
    ) {
      return false;
    }
    if (id === 'chargeCell' && this.spinnerCharge >= 100) {
      return false;
    }
    if (id === 'upgradeCore') {
      if (this.upgradeModeQueued) return false;
      return getUnupgradedCandidates(this, this.activeTableId).length > 0;
    }
    return true;
  }

  purchaseConsumable(id: ConsumableItemId): boolean {
    if (!this.canPurchaseConsumable(id)) return false;
    const cost = this.getConsumableCost(id);
    if (!this.shopStore.spendForConsumable(id, cost)) return false;
    this.runConsumablePurchases[id] = (this.runConsumablePurchases[id] ?? 0) + 1;
    this.achievementStore.incrementCounter('martPurchases', 1);
    this.emitDailyEvent('shopBuy', 1, this.activeTableId, 'increment');

    if (id === 'chargeCell') {
      this.addSpinnerCharge(50);
    } else if (id === 'shieldRefill') {
      this.ballSaverRemainingMs = this.getEffectiveBallSaverDurationMs();
    } else if (id === 'upgradeCore') {
      this.upgradeModeQueued = true;
    } else if (id === 'powerBoost') {
      this.powerBoostActive = true;
    } else if (id === 'creditBoost') {
      this.creditBoostActive = true;
      this.shopStore.setTemporaryCreditMultiplier(2);
    } else if (id === 'captureBeacon') {
      this.captureModeQueued = true;
    } else if (id === 'guaranteedCapture') {
      this.guaranteedCaptureActive = true;
    } else if (id === 'ballTierUp') {
      this.ballColorIndex = Math.min(BALL_COLOR_THEMES.length - 1, this.ballColorIndex + 1);
      this.ballColorMultiplier = Math.min(GAME_RULES.MAX_MULTIPLIER, this.ballColorMultiplier + 1);
    } else if (id === 'extraBallToken') {
      this.ballsTotal += 1;
    }
    return true;
  }

  awardMiniTargetAHit(x: number, y: number, hitCount = 1): number {
    if (this.isTilted) return 0;
    this.shopStore.addCredits(CREDIT_REWARDS.CAVE_BOSS_HIT);
    const xAtk = this.powerBoostActive ? 2 : 1;
    const pts = this.addScore(SCORE_VALUES.CAVE_BOSS_HIT * xAtk, true, x, y - 14, PALETTE.YELLOW);
    this.registerMajorShot(x, y);
    if (hitCount >= 3) {
      this.showBanner(
        'CYBER WORM APPEARS!',
        'HIT FOR BALL UPGRADE',
        PALETTE.WHITE,
        PALETTE.BLUE,
        2100,
      );
    } else {
      this.showBanner(
        `MALWARE NODE ${hitCount}/3`,
        `+${pts}  +${CREDIT_REWARDS.CAVE_BOSS_HIT}P`,
        PALETTE.WHITE,
        PALETTE.YELLOW_DARK,
        1150,
      );
    }
    return pts;
  }

  awardMiniBossAHit(x: number, y: number, hitCount = 3): number {
    if (this.isTilted) return 0;

    // Hits 1 & 2 of 3: award bonus points & Credits while Cyber Worm stays coiled for the 3rd finishing hit!
    if (hitCount < 3) {
      this.shopStore.addCredits(25);
      const pts = this.addScore(1000, true, x, y - 12, PALETTE.BLUE);
      this.registerMajorShot(x, y);
      this.showBanner(
        `CYBER WORM ${hitCount}/3!`,
        `HIT 3X FOR UPGRADE +${pts}`,
        PALETTE.WHITE,
        PALETTE.BLUE,
        1400,
      );
      return pts;
    }

    this.shopStore.addCredits(CREDIT_REWARDS.MINI_BOSS_HIT);
    this.completeChallenge('bossBreaker', x, y);
    const maxStageIdx = BALL_COLOR_THEMES.length - 1;
    const isTier4Ball = this.ballColorIndex >= maxStageIdx;

    if (isTier4Ball) {
      this.ballsTotal += 1;
      const pts = this.addScore(SCORE_VALUES.MINI_BOSS_HIT + 500, true, x, y - 12, PALETTE.GREEN);
      this.showBanner(
        'CYBER WORM +1 BALL!',
        `+${pts}  +${CREDIT_REWARDS.MINI_BOSS_HIT}P`,
        PALETTE.WHITE,
        PALETTE.GREEN,
        2100,
      );
      return pts;
    }

    this.ballColorIndex += 1;
    this.ballColorMultiplier = Math.min(GAME_RULES.MAX_MULTIPLIER, this.ballColorMultiplier + 1);
    const theme = this.getBallColorTheme();
    const pts = this.addScore(SCORE_VALUES.MINI_BOSS_HIT, true, x, y - 12, theme.topColor);
    const spdPct = Math.round(this.getBallSpeedScale() * 100);
    this.showBanner(
      `${theme.name} BALL!`,
      `CYBER WORM 3/3 · SPD ${spdPct}%`,
      PALETTE.WHITE,
      theme.bannerColor,
      2000,
    );
    return pts;
  }

  awardFrenzyTargetHit(x: number, y: number, hitCount = 1): number {
    if (this.isTilted) return 0;
    this.shopStore.addCredits(CREDIT_REWARDS.FRENZY_TARGET_HIT);
    const xAtk = this.powerBoostActive ? 2 : 1;
    const pts = this.addScore(SCORE_VALUES.FRENZY_TARGET_HIT * xAtk, true, x, y - 14, PALETTE.PURPLE);
    this.registerMajorShot(x, y);
    this.showBanner(
      `SIEM NODE ${hitCount}/3!`,
      `+${pts}  +${CREDIT_REWARDS.FRENZY_TARGET_HIT}P`,
      PALETTE.WHITE,
      PALETTE.PURPLE,
      1150,
    );
    return pts;
  }

  awardFrenzyTargetPsychicFangs(x: number, y: number): { pts: number; chargeBecameFull: boolean } {
    if (this.isTilted) return { pts: 0, chargeBecameFull: false };
    this.shopStore.addCredits(CREDIT_REWARDS.FRENZY_TRIGGER);
    this.frenzyRemainingMs = GAME_RULES.FRENZY_DURATION_MS;
    const xAtk = this.powerBoostActive ? 2 : 1;
    const pts = this.addScore(SCORE_VALUES.FRENZY_TRIGGER * xAtk, true, x, y - 18, PALETTE.PURPLE);
    const chargeBecameFull = this.addSpinnerCharge(35);
    const secs = Math.round(GAME_RULES.FRENZY_DURATION_MS / 1000);
    this.showBanner(
      'SIEM OVERCLOCK!',
      `2X OVERCLOCK ${secs}S +${pts} +${CREDIT_REWARDS.FRENZY_TRIGGER}P`,
      PALETTE.WHITE,
      PALETTE.PURPLE,
      2100,
    );
    return { pts, chargeBecameFull };
  }

  awardPirateShipHit(x: number, y: number): number {
    if (this.isTilted) return 0;
    this.shopStore.addCredits(CREDIT_REWARDS.SHOP_DOOR_HIT);
    const xAtk = this.powerBoostActive ? 2 : 1;
    const pts = this.addScore(SCORE_VALUES.SHOP_DOOR_HIT * xAtk, true, x, y - 16, PALETTE.YELLOW);
    this.registerMajorShot(x, y);
    return pts;
  }

  awardReefKickerHit(x: number, y: number): { pts: number; chargeBecameFull: boolean } {
    if (this.isTilted) return { pts: 0, chargeBecameFull: false };
    const xAtk = this.powerBoostActive ? 2 : 1;
    const pts = this.addScore(SCORE_VALUES.SIDE_KICKER_HIT * xAtk, true, x, y - 14, PALETTE.GREEN);
    const chargeBecameFull = this.addSpinnerCharge(8);
    return { pts, chargeBecameFull };
  }

  awardReefKickerPairBonus(x: number, y: number): { pts: number; chargeBecameFull: boolean } {
    if (this.isTilted) return { pts: 0, chargeBecameFull: false };
    this.shopStore.addCredits(CREDIT_REWARDS.SIDE_KICKER_PAIR_BONUS);
    const xAtk = this.powerBoostActive ? 2 : 1;
    const pts = this.addScore(SCORE_VALUES.SIDE_KICKER_PAIR_BONUS * xAtk, true, x, y - 22, PALETTE.YELLOW);
    const chargeBecameFull = this.addSpinnerCharge(20);
    this.showBanner(
      'FIREWALL PAIR!',
      `+${pts}  +${CREDIT_REWARDS.SIDE_KICKER_PAIR_BONUS}P  +20% CHG`,
      PALETTE.WHITE,
      TABLE_THEMES[this.theme].accentSecondaryDark,
      1350,
    );
    return { pts, chargeBecameFull };
  }

  awardBerryPickup(
    berryName: string,
    count: number,
    required: number,
    x: number,
    y: number,
  ): number {
    if (this.isTilted) return 0;
    this.shopStore.addCredits(CREDIT_REWARDS.BONUS_PICKUP);
    const pts = this.addScore(300, true, x, y - 14, PALETTE.GREEN);
    if (count >= required) {
      this.showBanner(
        'CONDUIT GATE OPEN!',
        'FIBER RAMP UNLOCKED!',
        PALETTE.WHITE,
        PALETTE.BLUE,
        1900,
      );
    } else {
      this.showBanner(
        `${berryName} ${count}/${required}!`,
        `FEED CONDUIT +${pts} +${CREDIT_REWARDS.BONUS_PICKUP}P`,
        PALETTE.WHITE,
        PALETTE.GREEN,
        1250,
      );
    }
    return pts;
  }

  registerNudge(): boolean {
    if (this.phase !== 'PLAYING') return false;
    // Mode-scoped ROE: Threat Hunting (table1) and Incident Response (table3) are ROE FREE!
    if (!this.isRoeEnforced()) {
      return false;
    }
    if (this.isTilted) return false;
    const effectiveThreshold =
      GAME_RULES.TILT_THRESHOLD + this.toolsetStore.getRoeBufferBonus();
    this.tiltMeter = Math.min(effectiveThreshold, this.tiltMeter + 1.08);
    this.tiltDecayGraceMs = 450;
    if (this.tiltMeter >= effectiveThreshold) {
      if (this.roeWaiverCharges > 0) {
        this.roeWaiverCharges -= 1;
        this.tiltMeter = Math.max(0, effectiveThreshold - 1.5);
        this.tiltDecayGraceMs = 450;
        this.onRoeWaiverUsed?.();
        this.showBanner(
          'ROE WAIVER USED!',
          `TILT ABSORBED · ${this.roeWaiverCharges} LEFT`,
          '#151A20',
          '#FFD166',
          1900,
        );
        return false;
      }
      this.isTilted = true;
      this.tiltMeter = effectiveThreshold;
      this.tiltLockRemainingMs = GAME_RULES.TILT_LOCK_DURATION_MS;
      this.mission.recordRoeViolation('ROE Containment Lockout (excessive nudge)');
      this.onRoeLockout?.();
      const secs = Math.round(GAME_RULES.TILT_LOCK_DURATION_MS / 1000);
      this.showBanner(
        'ROE LOCKOUT!',
        `CONTAINMENT ${secs}S · AAR -1`,
        PALETTE.WHITE,
        PALETTE.RED,
        2400,
      );
      return true;
    }
    return false;
  }

  canSaveBall(): boolean {
    return !this.isTilted && this.ballSaverRemainingMs > 0;
  }

  triggerBallSaved(): void {
    this.skillShotRemainingMs = 0;
    this.phase = 'PLAYING';
    this.showBanner('BALL SAVED!', 'AUTO-RELAUNCH!', PALETTE.WHITE, PALETTE.GREEN, 1600);
  }

  hasActiveRunToSave(): boolean {
    if (this.phase === 'GAME_OVER' || this.phase === 'BONUS_TALLY') return false;
    return (
      this.score > 0 ||
      this.ballNumber > 1 ||
      this.phase === 'PLAYING' ||
      this.phase === 'PAUSED'
    );
  }

  onBallDrain(): { bonus: number; forfeited: boolean; gameOver: boolean } {
    this.drainWarningFlashMs = 600;
    this.skillShotRemainingMs = 0;

    let bonus = 0;
    let forfeited = false;

    if (this.isRoeEnforced() && this.isTilted) {
      forfeited = true;
      this.lastBonusAwarded = 0;
      this.lastBonusForfeited = true;
      this.showBanner('ROE LOCK - LOST', 'BONUS FORFEITED', PALETTE.WHITE, PALETTE.RED, 1800);
    } else {
      const units = this.rampCompletions + this.bankClears;
      const totalMult = this.getTotalMultiplier();
      bonus = SCORE_VALUES.BONUS_UNIT * units * totalMult;
      this.lastBonusAwarded = bonus;
      this.lastBonusForfeited = false;
      if (bonus > 0) {
        this.addScore(bonus, false);
        this.showBanner(
          `BONUS +${bonus}`,
          `${units} X 500 X ${totalMult}X`,
          PALETTE.WHITE,
          PALETTE.GREEN,
          1850,
        );
      } else {
        this.showBanner('BALL LOST', `BALL ${this.ballNumber} OVER`, PALETTE.WHITE, PALETTE.RED_DARK, 1300);
      }
    }

    // Crew Sync Ball Stage steps down by 1 level on drain (floor at FORMING)
    this.multiplier = 1;
    this.ballColorIndex = Math.max(0, this.ballColorIndex - 1);
    this.ballColorMultiplier = this.ballColorIndex + 1;
    this.spinnerCharge = 0;
    this.lastSpinnerMissionClockMs = -1000;
    this.powerBoostActive = false;
    this.creditBoostActive = false;
    this.captureModeQueued = false;
    this.upgradeModeQueued = false;
    this.upgradeModeActive = false;
    this.shopStore.setTemporaryCreditMultiplier(1);
    this.catchRateBonus = 0;
    this.frenzyRemainingMs = 0;
    this.comboCount = 0;
    this.comboTimerMs = 0;
    this.rampCompletions = 0;
    this.bankClears = 0;
    this.isTilted = false;
    this.tiltMeter = 0;
    this.tiltLockRemainingMs = 0;

    const isGameOver = this.ballNumber >= this.ballsTotal;
    if (isGameOver) {
      const converted = Math.floor(this.score / CREDIT_REWARDS.SCORE_DIVISOR_ON_GAME_OVER);
      this.lastRunCreditsEarned = this.shopStore.addCredits(converted);
      const report = this.mission.finalizeRunForAar(false);
      this.lastAarReport = report;
      this.missionLog.recordRunResult({
        tableId: report.tableId,
        otSiteId: report.tableId === 'table5' ? report.otSiteId : undefined,
        mockScenarioId: report.tableId === 'table4' ? report.mockScenarioId : undefined,
        completedFullMission: false,
        grade: report.grade,
        gradePercent: report.gradePercent,
        score: this.score,
        positiveOutcomes: report.aar.positiveOutcomes,
        negativeOutcomes: report.aar.negativeOutcomes,
        improvements: report.aar.improvements,
        roeViolationCount: report.roeViolationCount,
        mitreCount: report.unlockedMitreThisRun.length,
      });
    }
    this.phase = 'BONUS_TALLY';
    this.bonusCountdownMs = isGameOver ? 1600 : GAME_RULES.BONUS_TALLY_DURATION_MS;

    return { bonus, forfeited, gameOver: isGameOver };
  }

  advanceAfterDrain(): 'NEXT_BALL' | 'GAME_OVER' {
    if (this.ballNumber >= this.ballsTotal) {
      this.phase = 'GAME_OVER';
      const sub =
        this.lastRunCreditsEarned > 0
          ? `+${this.lastRunCreditsEarned}P EARNED - TAP TO PLAY`
          : 'TAP OR SPACE TO PLAY';
      this.showBanner('GAME OVER', sub, PALETTE.WHITE, PALETTE.RED, 999999);
      return 'GAME_OVER';
    }
    this.ballNumber += 1;
    this.ballSaverRemainingMs = this.getEffectiveBallSaverDurationMs();
    this.spinnerCharge = this.getEffectiveStartingSpinnerCharge();
    this.lastSpinnerMissionClockMs = -1000;
    this.phase = 'READY';
    return 'NEXT_BALL';
  }

  showBanner(
    text: string,
    subtext: string | undefined,
    color: string,
    bgColor: string,
    durationMs: number,
  ): void {
    this.banner = {
      text,
      subtext,
      color,
      bgColor,
      lifeMs: durationMs,
      maxLifeMs: durationMs,
    };
  }

  pauseGame(): boolean {
    if (this.phase === 'PAUSED' || this.phase === 'ITEM_SHOP') return false;
    this.pausedFromPhase = this.phase;
    this.phase = 'PAUSED';
    return true;
  }

  resumeGame(): boolean {
    if (this.phase !== 'PAUSED') return false;
    this.phase = this.pausedFromPhase ?? 'PLAYING';
    this.pausedFromPhase = null;
    return true;
  }

  updateTimers(dtMs: number): boolean {
    if (this.phase === 'PAUSED') return false;

    if (this.skillShotRemainingMs > 0) {
      this.skillShotRemainingMs = Math.max(0, this.skillShotRemainingMs - dtMs);
    }

    if (this.phase === 'PLAYING' && this.ballSaverRemainingMs > 0) {
      this.ballSaverRemainingMs = Math.max(0, this.ballSaverRemainingMs - dtMs);
    }

    if (this.phase === 'PLAYING' && this.frenzyRemainingMs > 0) {
      this.frenzyRemainingMs = Math.max(0, this.frenzyRemainingMs - dtMs);
    }

    if (this.phase === 'PLAYING' && this.activeCaptureBoostTimerMs > 0) {
      this.activeCaptureBoostTimerMs = Math.max(0, this.activeCaptureBoostTimerMs - dtMs);
    }

    if (this.phase === 'PLAYING' && this.comboTimerMs > 0) {
      this.comboTimerMs = Math.max(0, this.comboTimerMs - dtMs);
      if (this.comboTimerMs === 0) {
        this.comboCount = 0;
      }
    }

    if (this.phase === 'PLAYING' && this.mission.getState().phase === 'POST_MISSION') {
      const tick = this.mission.stepTimers(dtMs);
      if (tick.warningTick) {
        this.onPostMissionTick?.();
      }
      if (tick.timedOutStage) {
        this.showBanner(
          'TIME EXPIRED!',
          `AAR +1 IMP · ${tick.timedOutStage.shortLabel}`,
          PALETTE.WHITE,
          PALETTE.RED_DARK,
          1700,
        );
      }
      if (tick.missionFinished) {
        this.completeMissionNow();
      }
    }

    if (this.drainWarningFlashMs > 0) {
      this.drainWarningFlashMs = Math.max(0, this.drainWarningFlashMs - dtMs);
    }

    if (this.nudgeFlashMs > 0) {
      this.nudgeFlashMs = Math.max(0, this.nudgeFlashMs - dtMs);
    }

    if (this.isTilted) {
      if (this.phase === 'PLAYING' && this.tiltLockRemainingMs > 0) {
        this.tiltLockRemainingMs = Math.max(0, this.tiltLockRemainingMs - dtMs);
        this.tiltMeter =
          (this.tiltLockRemainingMs / GAME_RULES.TILT_LOCK_DURATION_MS) *
          GAME_RULES.TILT_THRESHOLD;
        if (this.tiltLockRemainingMs <= 0) {
          this.isTilted = false;
          this.tiltMeter = 0;
          this.showBanner('TILT CLEARED!', 'FLIPPERS UNLOCKED', PALETTE.WHITE, PALETTE.GREEN, 1300);
        }
      }
    } else if (this.tiltMeter > 0) {
      if (this.tiltDecayGraceMs > 0) {
        this.tiltDecayGraceMs = Math.max(0, this.tiltDecayGraceMs - dtMs);
      } else {
        this.tiltMeter = Math.max(0, this.tiltMeter - (GAME_RULES.TILT_DECAY_PER_SEC * dtMs) / 1000);
      }
    }

    for (let i = this.popups.length - 1; i >= 0; i--) {
      const p = this.popups[i];
      p.lifeMs -= dtMs;
      p.y -= (dtMs / 1000) * 26;
      if (p.lifeMs <= 0) {
        this.popups.splice(i, 1);
      }
    }
    if (this.popups.length > MAX_POPUPS) {
      this.popups.splice(0, this.popups.length - MAX_POPUPS);
    }

    for (let i = this.bubbles.length - 1; i >= 0; i--) {
      const b = this.bubbles[i];
      b.lifeMs -= dtMs;
      const dtSec = dtMs / 1000;
      b.x += b.vx * dtSec + Math.sin(b.lifeMs * 0.015) * 6 * dtSec;
      b.y += b.vy * dtSec;
      if (b.lifeMs <= 0) {
        this.bubbles.splice(i, 1);
      }
    }

    if (this.banner && this.phase !== 'GAME_OVER') {
      this.banner.lifeMs -= dtMs;
      if (this.banner.lifeMs <= 0) {
        this.banner = null;
      }
    }

    if (this.phase === 'BONUS_TALLY') {
      this.bonusCountdownMs -= dtMs;
      if (this.bonusCountdownMs <= 0) {
        return true; // Ready to advance to next ball or game over
      }
    }

    return false;
  }

  getTiltPips(): number {
    if (!this.isRoeEnforced()) return 0;
    const threshold = GAME_RULES.TILT_THRESHOLD + this.toolsetStore.getRoeBufferBonus();
    if (this.isTilted) return threshold;
    return Math.min(threshold, Math.floor(this.tiltMeter));
  }

  getRoeThreshold(): number {
    return GAME_RULES.TILT_THRESHOLD + this.toolsetStore.getRoeBufferBonus();
  }
}
