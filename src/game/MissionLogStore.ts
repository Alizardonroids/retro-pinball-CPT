import { GAME_RULES } from '../config/constants';
import {
  ACTIVE_CPT_TABLES,
  compareGrades,
  DEFAULT_MOCK_SCENARIO_ID,
  isMockScenarioId,
  MOCK_MISSION_SCENARIOS,
  OT_ICS_SITES,
  type ActiveCptTableId,
  type LogGrade,
  type MitreTCodeId,
  type MockScenarioId,
  type OtIcsSiteId,
} from '../config/cptConfig';
import { MITRE_TTP_CATALOG } from '../config/mitreCatalog';
import { isPlainObject, safeInt } from './storageSanitizers';

export interface MissionGradeRecord {
  bestGrade: LogGrade | null;
  bestPercent: number;
  bestScore: number;
  completions: number;
  runs: number;
  zeroRoeRuns: number;
  lastPlayedAt: number;
}

export interface AarHistoryEntry {
  readonly id: string;
  readonly tableId: ActiveCptTableId;
  readonly otSiteId?: OtIcsSiteId;
  readonly mockScenarioId?: MockScenarioId;
  readonly completedFullMission: boolean;
  readonly grade: LogGrade;
  readonly gradePercent: number;
  readonly score: number;
  readonly positiveOutcomes: number;
  readonly negativeOutcomes: number;
  readonly improvements: number;
  readonly mitreCount: number;
  readonly timestamp: number;
}

interface PersistedMissionLog {
  byTable: Record<ActiveCptTableId, MissionGradeRecord>;
  byOtSite: Record<OtIcsSiteId, MissionGradeRecord>;
  byMockScenario: Record<MockScenarioId, MissionGradeRecord>;
  recentAars: AarHistoryEntry[];
  mitreCounts: Partial<Record<MitreTCodeId, number>>;
}

const MAX_RECENT_AARS = 20;

function emptyGradeRecord(): MissionGradeRecord {
  return {
    bestGrade: null,
    bestPercent: 0,
    bestScore: 0,
    completions: 0,
    runs: 0,
    zeroRoeRuns: 0,
    lastPlayedAt: 0,
  };
}

function defaultLog(): PersistedMissionLog {
  return {
    byTable: {
      table1: emptyGradeRecord(),
      table2: emptyGradeRecord(),
      table3: emptyGradeRecord(),
      table4: emptyGradeRecord(),
      table5: emptyGradeRecord(),
    },
    byOtSite: {
      power_plant: emptyGradeRecord(),
      bridge_control: emptyGradeRecord(),
      airport_baggage: emptyGradeRecord(),
      grain_production: emptyGradeRecord(),
      cargo_terminal: emptyGradeRecord(),
    },
    byMockScenario: {
      mock_hunt: emptyGradeRecord(),
      mock_pentest: emptyGradeRecord(),
      mock_ir: emptyGradeRecord(),
      mock_ot: emptyGradeRecord(),
    },
    recentAars: [],
    mitreCounts: {},
  };
}

function sanitizeGrade(raw: unknown): LogGrade | null {
  return raw === 'S' || raw === 'A' || raw === 'B' || raw === 'C' ? raw : null;
}

function sanitizeGradeRecord(raw: unknown): MissionGradeRecord {
  if (!isPlainObject(raw)) return emptyGradeRecord();
  return {
    bestGrade: sanitizeGrade(raw.bestGrade),
    bestPercent: safeInt(raw.bestPercent, 0, 100, 0),
    bestScore: safeInt(raw.bestScore, 0, 999_999_999, 0),
    completions: safeInt(raw.completions, 0, 999_999, 0),
    runs: safeInt(raw.runs, 0, 999_999, 0),
    zeroRoeRuns: safeInt(raw.zeroRoeRuns, 0, 999_999, 0),
    lastPlayedAt: safeInt(raw.lastPlayedAt, 0, 9_999_999_999_999, 0),
  };
}

function sanitizeOtSiteId(raw: unknown): OtIcsSiteId {
  return OT_ICS_SITES.some((s) => s.id === raw) ? (raw as OtIcsSiteId) : 'power_plant';
}

function sanitizeMockScenarioId(raw: unknown): MockScenarioId {
  return isMockScenarioId(raw) ? raw : DEFAULT_MOCK_SCENARIO_ID;
}

export interface RunResultToRecord {
  tableId: ActiveCptTableId;
  otSiteId?: OtIcsSiteId;
  mockScenarioId?: MockScenarioId;
  completedFullMission: boolean;
  grade: LogGrade;
  gradePercent: number;
  score: number;
  positiveOutcomes: number;
  negativeOutcomes: number;
  improvements: number;
  roeViolationCount: number;
  mitreCount: number;
}

export class MissionLogStore {
  private data: PersistedMissionLog = defaultLog();
  private selectedOtSite: OtIcsSiteId = 'power_plant';
  private selectedMockScenario: MockScenarioId = DEFAULT_MOCK_SCENARIO_ID;

  constructor() {
    this.load();
  }

  private load(): void {
    try {
      const siteRaw = window.localStorage.getItem(GAME_RULES.CPT_OT_SITE_STORAGE_KEY);
      if (siteRaw) {
        this.selectedOtSite = sanitizeOtSiteId(siteRaw);
      }
      const mockRaw = window.localStorage.getItem(GAME_RULES.CPT_MOCK_SCENARIO_STORAGE_KEY);
      if (mockRaw) {
        this.selectedMockScenario = sanitizeMockScenarioId(mockRaw);
      }
      const raw = window.localStorage.getItem(GAME_RULES.CPT_MISSION_LOG_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as unknown;
      if (!isPlainObject(parsed)) return;

      const next = defaultLog();
      if (isPlainObject(parsed.byTable)) {
        for (const tid of ACTIVE_CPT_TABLES) {
          next.byTable[tid] = sanitizeGradeRecord(parsed.byTable[tid]);
        }
      }
      if (isPlainObject(parsed.byOtSite)) {
        for (const site of OT_ICS_SITES) {
          next.byOtSite[site.id] = sanitizeGradeRecord(parsed.byOtSite[site.id]);
        }
      }
      if (isPlainObject(parsed.byMockScenario)) {
        for (const scenario of MOCK_MISSION_SCENARIOS) {
          next.byMockScenario[scenario.id] = sanitizeGradeRecord(parsed.byMockScenario[scenario.id]);
        }
      }
      if (Array.isArray(parsed.recentAars)) {
        next.recentAars = parsed.recentAars
          .filter(isPlainObject)
          .slice(0, MAX_RECENT_AARS)
          .map((item, idx) => {
            const tid = ACTIVE_CPT_TABLES.includes(item.tableId as ActiveCptTableId)
              ? (item.tableId as ActiveCptTableId)
              : 'table1';
            const grade = sanitizeGrade(item.grade) ?? 'C';
            return {
              id: typeof item.id === 'string' ? item.id : `aar-${idx}`,
              tableId: tid,
              otSiteId: tid === 'table5' ? sanitizeOtSiteId(item.otSiteId) : undefined,
              mockScenarioId: tid === 'table4' ? sanitizeMockScenarioId(item.mockScenarioId) : undefined,
              completedFullMission: Boolean(item.completedFullMission),
              grade,
              gradePercent: safeInt(item.gradePercent, 0, 100, 0),
              score: safeInt(item.score, 0, 999_999_999, 0),
              positiveOutcomes: safeInt(item.positiveOutcomes, 0, 999, 0),
              negativeOutcomes: safeInt(item.negativeOutcomes, 0, 999, 0),
              improvements: safeInt(item.improvements, 0, 999, 0),
              mitreCount: safeInt(item.mitreCount, 0, 99, 0),
              timestamp: safeInt(item.timestamp, 0, 9_999_999_999_999, 0),
            };
          });
      }
      if (isPlainObject(parsed.mitreCounts)) {
        for (const spec of MITRE_TTP_CATALOG) {
          if (!Object.prototype.hasOwnProperty.call(parsed.mitreCounts, spec.code)) continue;
          const cnt = safeInt(parsed.mitreCounts[spec.code], 0, 999_999, 0);
          if (cnt > 0) next.mitreCounts[spec.code] = cnt;
        }
      }
      this.data = next;
    } catch {
      // Ignore corrupt storage
    }
  }

  private save(): void {
    try {
      window.localStorage.setItem(
        GAME_RULES.CPT_MISSION_LOG_STORAGE_KEY,
        JSON.stringify(this.data),
      );
    } catch {
      // Ignore storage quota errors
    }
  }

  getSelectedOtSite(): OtIcsSiteId {
    return this.selectedOtSite;
  }

  setSelectedOtSite(siteId: OtIcsSiteId): void {
    this.selectedOtSite = sanitizeOtSiteId(siteId);
    try {
      window.localStorage.setItem(GAME_RULES.CPT_OT_SITE_STORAGE_KEY, this.selectedOtSite);
    } catch {
      // Ignore storage quota errors
    }
  }

  getSelectedMockScenario(): MockScenarioId {
    return this.selectedMockScenario;
  }

  setSelectedMockScenario(scenarioId: MockScenarioId): void {
    this.selectedMockScenario = sanitizeMockScenarioId(scenarioId);
    try {
      window.localStorage.setItem(
        GAME_RULES.CPT_MOCK_SCENARIO_STORAGE_KEY,
        this.selectedMockScenario,
      );
    } catch {
      // Ignore storage quota errors
    }
  }

  getTableGradeRecord(tableId: string): MissionGradeRecord {
    if (ACTIVE_CPT_TABLES.includes(tableId as ActiveCptTableId)) {
      return { ...this.data.byTable[tableId as ActiveCptTableId] };
    }
    return emptyGradeRecord();
  }

  getOtSiteGradeRecord(siteId: OtIcsSiteId): MissionGradeRecord {
    return { ...this.data.byOtSite[siteId] };
  }

  getMockScenarioGradeRecord(scenarioId: MockScenarioId): MissionGradeRecord {
    return { ...this.data.byMockScenario[scenarioId] };
  }

  getRecentAars(): readonly AarHistoryEntry[] {
    return this.data.recentAars;
  }

  recordMitreCode(code: MitreTCodeId): boolean {
    const prev = this.data.mitreCounts[code] ?? 0;
    this.data.mitreCounts[code] = prev + 1;
    this.save();
    return prev === 0;
  }

  isMitreUnlocked(code: MitreTCodeId): boolean {
    return (this.data.mitreCounts[code] ?? 0) > 0;
  }

  getMitreCount(code: MitreTCodeId): number {
    return this.data.mitreCounts[code] ?? 0;
  }

  getMitreSummary(): { unlockedCount: number; totalCount: number; percent: number } {
    let unlockedCount = 0;
    for (const spec of MITRE_TTP_CATALOG) {
      if (this.isMitreUnlocked(spec.code)) unlockedCount += 1;
    }
    const totalCount = MITRE_TTP_CATALOG.length;
    return {
      unlockedCount,
      totalCount,
      percent: totalCount > 0 ? Math.round((unlockedCount / totalCount) * 100) : 0,
    };
  }

  private applyRecordUpdate(rec: MissionGradeRecord, result: RunResultToRecord, now: number): void {
    rec.runs += 1;
    if (result.completedFullMission) rec.completions += 1;
    if (result.roeViolationCount === 0) rec.zeroRoeRuns += 1;
    if (compareGrades(result.grade, rec.bestGrade) > 0) {
      rec.bestGrade = result.grade;
    }
    if (result.gradePercent > rec.bestPercent) {
      rec.bestPercent = result.gradePercent;
    }
    if (result.score > rec.bestScore) {
      rec.bestScore = result.score;
    }
    rec.lastPlayedAt = now;
  }

  recordRunResult(result: RunResultToRecord): AarHistoryEntry {
    const now = Date.now();
    this.applyRecordUpdate(this.data.byTable[result.tableId], result, now);
    if (result.tableId === 'table5') {
      const siteId = result.otSiteId ?? this.selectedOtSite;
      this.applyRecordUpdate(this.data.byOtSite[siteId], result, now);
    }
    if (result.tableId === 'table4') {
      const scenarioId = result.mockScenarioId ?? this.selectedMockScenario;
      this.applyRecordUpdate(this.data.byMockScenario[scenarioId], result, now);
    }

    const entry: AarHistoryEntry = {
      id: `${result.tableId}-${now}-${Math.floor(Math.random() * 1000)}`,
      tableId: result.tableId,
      otSiteId: result.tableId === 'table5' ? (result.otSiteId ?? this.selectedOtSite) : undefined,
      mockScenarioId:
        result.tableId === 'table4'
          ? (result.mockScenarioId ?? this.selectedMockScenario)
          : undefined,
      completedFullMission: result.completedFullMission,
      grade: result.grade,
      gradePercent: result.gradePercent,
      score: result.score,
      positiveOutcomes: result.positiveOutcomes,
      negativeOutcomes: result.negativeOutcomes,
      improvements: result.improvements,
      mitreCount: result.mitreCount,
      timestamp: now,
    };
    this.data.recentAars.unshift(entry);
    if (this.data.recentAars.length > MAX_RECENT_AARS) {
      this.data.recentAars.length = MAX_RECENT_AARS;
    }
    this.save();
    return entry;
  }
}
