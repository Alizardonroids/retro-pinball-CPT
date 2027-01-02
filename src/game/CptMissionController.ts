import {
  buildMissionQueue,
  DEFAULT_MOCK_SCENARIO_ID,
  isActiveCptTable,
  isMockScenarioId,
  isRoeEnforcedTable,
  type ActiveCptTableId,
  type LogGrade,
  type MissionObjectiveSpec,
  type MissionPhaseId,
  type MitreTCodeId,
  type MockScenarioId,
  type OtIcsSiteId,
  type PinballTargetKind,
  type ToolsetPerkId,
} from '../config/cptConfig';
import { isPlainObject, safeInt } from './storageSanitizers';

export interface AarTallies {
  positiveOutcomes: number;
  negativeOutcomes: number;
  improvements: number;
  positiveNotes: string[];
  negativeNotes: string[];
  improvementNotes: string[];
}

export interface CptMissionRunState {
  tableId: ActiveCptTableId;
  otSiteId: OtIcsSiteId;
  mockScenarioId: MockScenarioId;
  roeEnforced: boolean;
  phase: MissionPhaseId;
  objectiveIndex: number; // 0..15 across Prep(7) + Exec(5) + Post(4)
  objectiveProgress: number;
  postStageRemainingMs: number;
  postStageMaxMs: number;
  completedStepIds: string[];
  unlockedMitreThisRun: MitreTCodeId[];
  roeViolationCount: number;
  peakCrewSyncIndex: number; // 0..3
  aar: AarTallies;
  computedGrade: LogGrade | null;
  computedGradePercent: number;
  missionCompleteTriggered: boolean;
  forensicBonusGranted: boolean;
  diskImagingAutoPipGranted: boolean;
}

export interface AarReportSnapshot {
  readonly tableId: ActiveCptTableId;
  readonly otSiteId: OtIcsSiteId;
  readonly mockScenarioId: MockScenarioId;
  readonly roeEnforced: boolean;
  readonly completedFullMission: boolean;
  readonly prepDone: number;
  readonly execDone: number;
  readonly postDone: number;
  readonly totalDone: number;
  readonly totalSteps: number;
  readonly peakCrewSyncIndex: number;
  readonly roeViolationCount: number;
  readonly unlockedMitreThisRun: readonly MitreTCodeId[];
  readonly aar: AarTallies;
  readonly grade: LogGrade;
  readonly gradePercent: number;
}

export interface SerializedCptMission {
  tableId: ActiveCptTableId;
  otSiteId: OtIcsSiteId;
  mockScenarioId?: MockScenarioId;
  phase: MissionPhaseId;
  objectiveIndex: number;
  objectiveProgress: number;
  postStageRemainingMs: number;
  postStageMaxMs: number;
  completedStepIds: string[];
  unlockedMitreThisRun: MitreTCodeId[];
  roeViolationCount: number;
  peakCrewSyncIndex: number;
  aar: AarTallies;
  forensicBonusGranted: boolean;
  diskImagingAutoPipGranted: boolean;
}

export interface MissionStepEventResult {
  readonly progressed: boolean;
  readonly stepCompleted: boolean;
  readonly completedStep?: MissionObjectiveSpec;
  readonly nextStep?: MissionObjectiveSpec | null;
  readonly isPrimaryMatch: boolean;
  readonly phaseChangedTo?: MissionPhaseId;
  readonly mitreUnlocked?: MitreTCodeId;
  readonly missionFinished?: boolean;
  readonly progress?: number;
  readonly required?: number;
  readonly featureLabel?: string;
}

export interface MissionTimerTickResult {
  readonly timedOutStage?: MissionObjectiveSpec;
  readonly missionFinished: boolean;
  readonly warningTick: boolean;
}

const MAX_NOTES = 16;

function emptyAar(): AarTallies {
  return {
    positiveOutcomes: 0,
    negativeOutcomes: 0,
    improvements: 0,
    positiveNotes: [],
    negativeNotes: [],
    improvementNotes: [],
  };
}

function pushNote(arr: string[], note: string): void {
  if (arr.length < MAX_NOTES) {
    arr.push(note);
  }
}

export class CptMissionController {
  private queue: MissionObjectiveSpec[] = buildMissionQueue('table1', 'power_plant');
  private run: CptMissionRunState;
  private lastWarningSec = -1;
  private readonly getEquippedPerks: (tableId: ActiveCptTableId) => readonly ToolsetPerkId[];
  private readonly onMitreTaskCompleted?: (code: MitreTCodeId) => void;
  private readonly onStepCompleted?: (
    step: MissionObjectiveSpec,
    phaseChangedTo?: MissionPhaseId,
  ) => void;

  constructor(options: {
    getEquippedPerks: (tableId: ActiveCptTableId) => readonly ToolsetPerkId[];
    onMitreTaskCompleted?: (code: MitreTCodeId) => void;
    onStepCompleted?: (step: MissionObjectiveSpec, phaseChangedTo?: MissionPhaseId) => void;
  }) {
    this.getEquippedPerks = options.getEquippedPerks;
    this.onMitreTaskCompleted = options.onMitreTaskCompleted;
    this.onStepCompleted = options.onStepCompleted;
    this.run = this.createInitialState('table1', 'power_plant');
  }

  private createInitialState(
    tableId: ActiveCptTableId,
    otSiteId: OtIcsSiteId,
    mockScenarioId: MockScenarioId = DEFAULT_MOCK_SCENARIO_ID,
  ): CptMissionRunState {
    return {
      tableId,
      otSiteId,
      mockScenarioId,
      roeEnforced: isRoeEnforcedTable(tableId),
      phase: 'PREP',
      objectiveIndex: 0,
      objectiveProgress: 0,
      postStageRemainingMs: 0,
      postStageMaxMs: 0,
      completedStepIds: [],
      unlockedMitreThisRun: [],
      roeViolationCount: 0,
      peakCrewSyncIndex: 0,
      aar: emptyAar(),
      computedGrade: null,
      computedGradePercent: 0,
      missionCompleteTriggered: false,
      forensicBonusGranted: false,
      diskImagingAutoPipGranted: false,
    };
  }

  private getPostStageTimeLimitMs(step: MissionObjectiveSpec): number {
    const base = step.timeLimitMs ?? 28_000;
    const perks = this.getEquippedPerks(this.run.tableId);
    let bonus = perks.includes('laptops') ? 5000 : 0;
    if (step.id === 'post_draft_report' && perks.includes('forensic_node')) {
      bonus += 5000;
    }
    return base + bonus;
  }

  resetForTable(
    tableId: string,
    otSiteId: OtIcsSiteId = 'power_plant',
    mockScenarioId: MockScenarioId = DEFAULT_MOCK_SCENARIO_ID,
  ): void {
    const activeId: ActiveCptTableId = isActiveCptTable(tableId) ? tableId : 'table1';
    this.queue = buildMissionQueue(activeId, otSiteId, mockScenarioId);
    this.run = this.createInitialState(activeId, otSiteId, mockScenarioId);
    this.lastWarningSec = -1;

    // Fly-Away Kit perk auto-completes Prep Step 1 (Kit Prep) on mission start
    const perks = this.getEquippedPerks(activeId);
    if (perks.includes('fly_away_kit')) {
      const first = this.queue[0];
      if (first) {
        this.run.completedStepIds.push(first.id);
        this.run.objectiveIndex = 1;
        this.run.objectiveProgress = 0;
        this.addPositiveOutcome('Fly-Away Kit pre-staged (Kit Prep done)');
      }
    }
  }

  getState(): Readonly<CptMissionRunState> {
    return this.run;
  }

  getQueue(): readonly MissionObjectiveSpec[] {
    return this.queue;
  }

  getCurrentObjective(): MissionObjectiveSpec | null {
    if (this.run.phase === 'COMPLETE') return null;
    return this.queue[this.run.objectiveIndex] ?? null;
  }

  getPhaseCounts(): { prepDone: number; execDone: number; postDone: number; totalDone: number } {
    let prepDone = 0;
    let execDone = 0;
    let postDone = 0;
    for (const id of this.run.completedStepIds) {
      if (id.startsWith('prep_')) prepDone += 1;
      else if (id.startsWith('exec_')) execDone += 1;
      else if (id.startsWith('post_')) postDone += 1;
    }
    return { prepDone, execDone, postDone, totalDone: prepDone + execDone + postDone };
  }

  recordCrewSyncStage(stageIndex: number): void {
    const clamped = Math.max(0, Math.min(3, Math.floor(stageIndex)));
    if (clamped > this.run.peakCrewSyncIndex) {
      this.run.peakCrewSyncIndex = clamped;
      if (clamped === 3) {
        this.addPositiveOutcome('Reached PERFORMING Crew Sync (4X)');
      }
    }
  }

  addPositiveOutcome(note: string): void {
    this.run.aar.positiveOutcomes += 1;
    pushNote(this.run.aar.positiveNotes, note);
  }

  addImprovement(note: string): void {
    this.run.aar.improvements += 1;
    pushNote(this.run.aar.improvementNotes, note);
  }

  recordRoeViolation(reason: string): boolean {
    if (!this.run.roeEnforced) return false;
    this.run.roeViolationCount += 1;
    this.run.aar.negativeOutcomes += 1;
    pushNote(this.run.aar.negativeNotes, reason);
    return true;
  }

  private advanceToNextStep(timedOut: boolean): {
    phaseChangedTo?: MissionPhaseId;
    missionFinished: boolean;
  } {
    const prevStep = this.queue[this.run.objectiveIndex];
    if (prevStep && !timedOut && !this.run.completedStepIds.includes(prevStep.id)) {
      this.run.completedStepIds.push(prevStep.id);
    }

    const nextIdx = this.run.objectiveIndex + 1;
    this.run.objectiveProgress = 0;
    this.lastWarningSec = -1;

    // Check if transitioning out of Exec (index 11 -> 12) for Forensic Node perk bonus
    const perks = this.getEquippedPerks(this.run.tableId);
    if (prevStep?.id === 'exec_doc_findings' && !this.run.forensicBonusGranted) {
      const { execDone } = this.getPhaseCounts();
      if (execDone >= 5 && perks.includes('forensic_node')) {
        this.run.forensicBonusGranted = true;
        this.addPositiveOutcome('Forensic Node chain-of-custody verified');
      }
    }

    if (nextIdx >= this.queue.length) {
      this.run.objectiveIndex = this.queue.length;
      this.run.phase = 'COMPLETE';
      this.run.postStageRemainingMs = 0;
      this.run.postStageMaxMs = 0;
      this.run.missionCompleteTriggered = true;
      return { phaseChangedTo: 'COMPLETE', missionFinished: true };
    }

    this.run.objectiveIndex = nextIdx;
    const nextStep = this.queue[nextIdx];
    const phaseChangedTo = nextStep.phase !== this.run.phase ? nextStep.phase : undefined;
    this.run.phase = nextStep.phase;

    if (nextStep.phase === 'POST_MISSION') {
      const limit = this.getPostStageTimeLimitMs(nextStep);
      this.run.postStageRemainingMs = limit;
      this.run.postStageMaxMs = limit;
    } else {
      this.run.postStageRemainingMs = 0;
      this.run.postStageMaxMs = 0;
    }

    // Disk Imaging perk grants +1 auto-pip upon reaching Document Findings
    if (
      nextStep.id === 'exec_doc_findings' &&
      perks.includes('disk_imaging') &&
      !this.run.diskImagingAutoPipGranted
    ) {
      this.run.diskImagingAutoPipGranted = true;
      this.run.objectiveProgress = 1;
    }

    return { phaseChangedTo, missionFinished: false };
  }

  private completeStepInternal(
    step: MissionObjectiveSpec,
    isPrimaryMatch: boolean,
    viaLabel?: string,
  ): MissionStepEventResult {
    let mitreUnlocked: MitreTCodeId | undefined;
    if (step.mitreCode) {
      mitreUnlocked = step.mitreCode;
      if (!this.run.unlockedMitreThisRun.includes(step.mitreCode)) {
        this.run.unlockedMitreThisRun.push(step.mitreCode);
      }
      this.addPositiveOutcome(`Completed ${step.mitreCode}: ${step.shortLabel}`);
      this.onMitreTaskCompleted?.(step.mitreCode);
    } else if (step.phase === 'POST_MISSION') {
      this.addPositiveOutcome(`Beat timer: ${step.shortLabel}`);
    } else if (viaLabel) {
      this.addPositiveOutcome(`${viaLabel}: ${step.shortLabel}`);
    } else if (step.primaryTarget === 'capture_or_boss') {
      this.addPositiveOutcome(`Cleared encounter: ${step.shortLabel}`);
    }

    const adv = this.advanceToNextStep(false);
    this.onStepCompleted?.(step, adv.phaseChangedTo);

    return {
      progressed: true,
      stepCompleted: true,
      completedStep: step,
      nextStep: this.getCurrentObjective(),
      isPrimaryMatch,
      phaseChangedTo: adv.phaseChangedTo,
      mitreUnlocked,
      missionFinished: adv.missionFinished,
      progress: step.requiredHits,
      required: step.requiredHits,
      featureLabel: step.targetHint,
    };
  }

  /**
   * Strict feature-specific event handler: ONLY exact targetKind matches
   * advance the active mission step. Universal off-target fallback is removed.
   */
  recordPinballEvent(targetKind: PinballTargetKind, bonusPip = 0): MissionStepEventResult {
    const step = this.getCurrentObjective();
    if (!step || this.run.phase === 'COMPLETE') {
      return { progressed: false, stepCompleted: false, isPrimaryMatch: false, nextStep: null };
    }

    const isPrimaryMatch = step.primaryTarget === targetKind;
    if (!isPrimaryMatch) {
      return {
        progressed: false,
        stepCompleted: false,
        isPrimaryMatch: false,
        nextStep: step,
        progress: this.run.objectiveProgress,
        required: step.requiredHits,
        featureLabel: step.targetHint,
      };
    }

    const perks = this.getEquippedPerks(this.run.tableId);
    let delta = 1;
    if (
      step.phase === 'EXEC' &&
      perks.includes('sensors') &&
      (step.id === 'exec_mitre_list' || step.id === 'exec_task_complete')
    ) {
      delta += 1;
    }
    delta += bonusPip;

    this.run.objectiveProgress = Math.min(step.requiredHits, this.run.objectiveProgress + delta);
    if (this.run.objectiveProgress < step.requiredHits) {
      return {
        progressed: true,
        stepCompleted: false,
        isPrimaryMatch: true,
        nextStep: step,
        progress: this.run.objectiveProgress,
        required: step.requiredHits,
        featureLabel: step.targetHint,
      };
    }

    return this.completeStepInternal(step, true);
  }

  advanceActiveObjectiveByConsumable(
    pips: number,
    sourceLabel: string,
  ): MissionStepEventResult {
    const step = this.getCurrentObjective();
    if (!step || this.run.phase === 'COMPLETE' || pips <= 0) {
      return { progressed: false, stepCompleted: false, isPrimaryMatch: false, nextStep: step };
    }

    this.run.objectiveProgress = Math.min(step.requiredHits, this.run.objectiveProgress + Math.floor(pips));
    if (this.run.objectiveProgress < step.requiredHits) {
      return {
        progressed: true,
        stepCompleted: false,
        isPrimaryMatch: true,
        nextStep: step,
        progress: this.run.objectiveProgress,
        required: step.requiredHits,
        featureLabel: step.targetHint,
      };
    }

    return this.completeStepInternal(step, true, sourceLabel);
  }

  stepTimers(dtMs: number): MissionTimerTickResult {
    if (this.run.phase !== 'POST_MISSION' || dtMs <= 0) {
      return { missionFinished: false, warningTick: false };
    }
    const step = this.getCurrentObjective();
    if (!step) {
      return { missionFinished: false, warningTick: false };
    }

    this.run.postStageRemainingMs = Math.max(0, this.run.postStageRemainingMs - dtMs);

    let warningTick = false;
    if (this.run.postStageRemainingMs > 0 && this.run.postStageRemainingMs <= 6000) {
      const sec = Math.ceil(this.run.postStageRemainingMs / 1000);
      if (sec !== this.lastWarningSec) {
        this.lastWarningSec = sec;
        warningTick = true;
      }
    }

    if (this.run.postStageRemainingMs <= 0) {
      this.addImprovement(`Missed deadline: ${step.shortLabel}`);
      const adv = this.advanceToNextStep(true);
      return {
        timedOutStage: step,
        missionFinished: adv.missionFinished,
        warningTick: false,
      };
    }

    return { missionFinished: false, warningTick };
  }

  computeGrade(completedFullMission: boolean): { grade: LogGrade; percent: number } {
    const { totalDone } = this.getPhaseCounts();
    const totalSteps = this.queue.length; // 16
    const completionPts = (totalDone / totalSteps) * 60;
    const positivePts = Math.min(25, this.run.aar.positiveOutcomes * 5);
    const syncPts = [0, 5, 10, 15][Math.max(0, Math.min(3, this.run.peakCrewSyncIndex))] ?? 0;
    const penalties = this.run.aar.negativeOutcomes * 15 + this.run.aar.improvements * 7;

    const raw = Math.round(completionPts + positivePts + syncPts - penalties);
    const percent = Math.max(0, Math.min(100, raw));

    let grade: LogGrade;
    if (
      completedFullMission &&
      totalDone === totalSteps &&
      this.run.roeViolationCount === 0 &&
      percent >= 90
    ) {
      grade = 'S';
    } else if (percent >= 75 || (completedFullMission && totalDone === totalSteps)) {
      grade = 'A';
    } else if (percent >= 50) {
      grade = 'B';
    } else {
      grade = 'C';
    }

    return { grade, percent };
  }

  finalizeRunForAar(completedFullMission: boolean): AarReportSnapshot {
    const { prepDone, execDone, postDone, totalDone } = this.getPhaseCounts();
    const totalSteps = this.queue.length;

    if (!completedFullMission && totalDone < totalSteps) {
      const remaining = totalSteps - totalDone;
      if (this.run.aar.improvementNotes.every((n) => !n.startsWith('Incomplete mission'))) {
        this.addImprovement(`Incomplete mission (${remaining} steps left)`);
      }
    }

    const { grade, percent } = this.computeGrade(completedFullMission);
    this.run.computedGrade = grade;
    this.run.computedGradePercent = percent;

    return {
      tableId: this.run.tableId,
      otSiteId: this.run.otSiteId,
      mockScenarioId: this.run.mockScenarioId,
      roeEnforced: this.run.roeEnforced,
      completedFullMission,
      prepDone,
      execDone,
      postDone,
      totalDone,
      totalSteps,
      peakCrewSyncIndex: this.run.peakCrewSyncIndex,
      roeViolationCount: this.run.roeViolationCount,
      unlockedMitreThisRun: [...this.run.unlockedMitreThisRun],
      aar: {
        positiveOutcomes: this.run.aar.positiveOutcomes,
        negativeOutcomes: this.run.aar.negativeOutcomes,
        improvements: this.run.aar.improvements,
        positiveNotes: [...this.run.aar.positiveNotes],
        negativeNotes: [...this.run.aar.negativeNotes],
        improvementNotes: [...this.run.aar.improvementNotes],
      },
      grade,
      gradePercent: percent,
    };
  }

  serialize(): SerializedCptMission {
    return {
      tableId: this.run.tableId,
      otSiteId: this.run.otSiteId,
      mockScenarioId: this.run.mockScenarioId,
      phase: this.run.phase,
      objectiveIndex: this.run.objectiveIndex,
      objectiveProgress: this.run.objectiveProgress,
      postStageRemainingMs: this.run.postStageRemainingMs,
      postStageMaxMs: this.run.postStageMaxMs,
      completedStepIds: [...this.run.completedStepIds],
      unlockedMitreThisRun: [...this.run.unlockedMitreThisRun],
      roeViolationCount: this.run.roeViolationCount,
      peakCrewSyncIndex: this.run.peakCrewSyncIndex,
      aar: {
        positiveOutcomes: this.run.aar.positiveOutcomes,
        negativeOutcomes: this.run.aar.negativeOutcomes,
        improvements: this.run.aar.improvements,
        positiveNotes: [...this.run.aar.positiveNotes],
        negativeNotes: [...this.run.aar.negativeNotes],
        improvementNotes: [...this.run.aar.improvementNotes],
      },
      forensicBonusGranted: this.run.forensicBonusGranted,
      diskImagingAutoPipGranted: this.run.diskImagingAutoPipGranted,
    };
  }

  hydrate(raw: unknown): boolean {
    if (!isPlainObject(raw)) return false;
    const tid = isActiveCptTable(String(raw.tableId)) ? (raw.tableId as ActiveCptTableId) : this.run.tableId;
    const siteId = typeof raw.otSiteId === 'string' ? (raw.otSiteId as OtIcsSiteId) : this.run.otSiteId;
    const mockScenarioId = isMockScenarioId(raw.mockScenarioId)
      ? raw.mockScenarioId
      : this.run.mockScenarioId;
    this.queue = buildMissionQueue(tid, siteId, mockScenarioId);

    const phaseRaw = raw.phase;
    const phase: MissionPhaseId =
      phaseRaw === 'PREP' || phaseRaw === 'EXEC' || phaseRaw === 'POST_MISSION' || phaseRaw === 'COMPLETE'
        ? phaseRaw
        : 'PREP';

    const aarRaw = isPlainObject(raw.aar) ? raw.aar : {};
    const strArr = (v: unknown): string[] =>
      Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').slice(0, MAX_NOTES) : [];

    this.run = {
      tableId: tid,
      otSiteId: siteId,
      mockScenarioId,
      roeEnforced: isRoeEnforcedTable(tid),
      phase,
      objectiveIndex: safeInt(raw.objectiveIndex, 0, this.queue.length, 0),
      objectiveProgress: safeInt(raw.objectiveProgress, 0, 10, 0),
      postStageRemainingMs: safeInt(raw.postStageRemainingMs, 0, 120_000, 0),
      postStageMaxMs: safeInt(raw.postStageMaxMs, 0, 120_000, 0),
      completedStepIds: strArr(raw.completedStepIds),
      unlockedMitreThisRun: strArr(raw.unlockedMitreThisRun) as MitreTCodeId[],
      roeViolationCount: safeInt(raw.roeViolationCount, 0, 999, 0),
      peakCrewSyncIndex: safeInt(raw.peakCrewSyncIndex, 0, 3, 0),
      aar: {
        positiveOutcomes: safeInt(aarRaw.positiveOutcomes, 0, 999, 0),
        negativeOutcomes: safeInt(aarRaw.negativeOutcomes, 0, 999, 0),
        improvements: safeInt(aarRaw.improvements, 0, 999, 0),
        positiveNotes: strArr(aarRaw.positiveNotes),
        negativeNotes: strArr(aarRaw.negativeNotes),
        improvementNotes: strArr(aarRaw.improvementNotes),
      },
      computedGrade: null,
      computedGradePercent: 0,
      missionCompleteTriggered: phase === 'COMPLETE',
      forensicBonusGranted: Boolean(raw.forensicBonusGranted),
      diskImagingAutoPipGranted: Boolean(raw.diskImagingAutoPipGranted),
    };
    return true;
  }
}
