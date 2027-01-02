import type { RetroAudio } from '../audio/RetroAudio';
import { CREW_SYNC_STAGES, getMockScenarioSpec, getOtIcsSiteSpec } from '../config/cptConfig';
import { TABLE_CATALOG } from '../config/tables';
import type { GameState } from '../game/GameState';

function makeStatCell(label: string, value: string, valClass: string): HTMLElement {
  const cell = document.createElement('div');
  cell.className = 'go-stat';
  const lbl = document.createElement('span');
  lbl.className = 'go-lbl';
  lbl.textContent = label;
  const val = document.createElement('span');
  val.className = `go-stat-val ${valClass}`;
  val.textContent = value;
  cell.append(lbl, val);
  return cell;
}

function makeAarColumn(
  titleText: string,
  count: number,
  notes: readonly string[],
  toneClass: string,
): HTMLElement {
  const col = document.createElement('div');
  col.className = `aar-col ${toneClass}`;
  const head = document.createElement('div');
  head.className = 'aar-col-head';
  const tSpan = document.createElement('span');
  tSpan.textContent = titleText;
  const cSpan = document.createElement('strong');
  cSpan.textContent = String(count);
  head.append(tSpan, cSpan);
  col.appendChild(head);

  const list = document.createElement('div');
  list.className = 'aar-col-notes';
  if (notes.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'aar-note muted';
    empty.textContent = 'None logged';
    list.appendChild(empty);
  } else {
    for (const n of notes.slice(0, 4)) {
      const item = document.createElement('div');
      item.className = 'aar-note';
      item.textContent = `• ${n}`;
      list.appendChild(item);
    }
  }
  col.appendChild(list);
  return col;
}

export class GameOverModal {
  private readonly root: HTMLElement;
  private readonly state: GameState;
  private readonly audio: RetroAudio;
  private readonly onPlayAgain: () => void;
  private readonly onReturnToTitle: () => void;
  private onOpenToolset?: () => void;
  private isOpen = false;

  constructor(
    root: HTMLElement,
    state: GameState,
    audio: RetroAudio,
    onPlayAgain: () => void,
    onReturnToTitle: () => void,
    onOpenToolset?: () => void,
  ) {
    this.root = root;
    this.state = state;
    this.audio = audio;
    this.onPlayAgain = onPlayAgain;
    this.onReturnToTitle = onReturnToTitle;
    this.onOpenToolset = onOpenToolset;
  }

  getIsOpen(): boolean {
    return this.isOpen;
  }

  open(): void {
    if (this.isOpen) return;
    this.isOpen = true;
    window.addEventListener('keydown', this.onKeyDown);
    this.root.classList.remove('hidden');
    this.render();
  }

  close(): void {
    if (!this.isOpen) return;
    this.isOpen = false;
    window.removeEventListener('keydown', this.onKeyDown);
    this.root.classList.add('hidden');
    this.root.replaceChildren();
  }

  destroy(): void {
    this.close();
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    if (!this.isOpen) return;
    if (e.code === 'Enter' || e.code === 'Space') {
      e.preventDefault();
      this.close();
      this.onPlayAgain();
    } else if (e.code === 'Escape') {
      e.preventDefault();
      this.close();
      this.onReturnToTitle();
    }
  };

  private render(): void {
    const spec =
      TABLE_CATALOG.find((t) => t.id === this.state.activeTableId) ?? TABLE_CATALOG[0];
    const report =
      this.state.lastAarReport ??
      this.state.mission.finalizeRunForAar(this.state.missionFinishedThisRun);
    const syncStage =
      CREW_SYNC_STAGES[Math.max(0, Math.min(3, report.peakCrewSyncIndex))] ?? CREW_SYNC_STAGES[0];
    const siteLabel =
      spec.id === 'table5'
        ? ` · ${getOtIcsSiteSpec(report.otSiteId).shortName}`
        : spec.id === 'table4'
          ? ` · ${getMockScenarioSpec(report.mockScenarioId).shortName}`
          : '';

    this.root.replaceChildren();

    const backdrop = document.createElement('div');
    backdrop.className = 'go-backdrop';
    backdrop.addEventListener('pointerdown', (e) => e.stopPropagation());

    const card = document.createElement('div');
    card.className = 'go-card aar-card';

    const header = document.createElement('div');
    header.className = 'go-header';
    const kicker = document.createElement('div');
    kicker.className = 'go-kicker';
    kicker.textContent = `${spec.title}${siteLabel}`;
    const title = document.createElement('div');
    title.className = 'go-title';
    title.textContent = report.completedFullMission ? 'MISSION COMPLETE' : 'AFTER ACTION REPORT';

    const modeRow = document.createElement('div');
    modeRow.className = 'go-mode-row';
    const gradePill = document.createElement('span');
    gradePill.className = `go-pill aar-grade-pill grade-${report.grade.toLowerCase()}`;
    gradePill.textContent = `LOG GRADE: ${report.grade} (${report.gradePercent}%)`;
    const roePill = document.createElement('span');
    roePill.className = `go-pill ${report.roeViolationCount > 0 ? 'roe-bad' : 'easy'}`;
    roePill.textContent = !report.roeEnforced
      ? 'ROE: FREE'
      : report.roeViolationCount === 0
        ? 'ROE: CLEAN'
        : `ROE LOCKOUTS: ${report.roeViolationCount}`;
    modeRow.append(gradePill, roePill);
    header.append(kicker, title, modeRow);

    const scoreBox = document.createElement('div');
    scoreBox.className = 'go-score-box';
    const leftCol = document.createElement('div');
    leftCol.className = 'go-score-col';
    const leftLbl = document.createElement('span');
    leftLbl.className = 'go-lbl';
    leftLbl.textContent = 'FINAL SCORE';
    const leftVal = document.createElement('span');
    leftVal.className = 'go-score-val';
    leftVal.textContent = this.state.score.toLocaleString('en-US');
    leftCol.append(leftLbl, leftVal);

    const rightCol = document.createElement('div');
    rightCol.className = 'go-score-col right';
    const rightLbl = document.createElement('span');
    rightLbl.className = 'go-lbl';
    rightLbl.textContent = 'MISSION PAYOUT';
    const rightVal = document.createElement('span');
    rightVal.className = 'go-high-val';
    rightVal.textContent = `+CR ${this.state.lastRunCreditsEarned.toLocaleString('en-US')}`;
    rightCol.append(rightLbl, rightVal);
    scoreBox.append(leftCol, rightCol);

    const statsGrid = document.createElement('div');
    statsGrid.className = 'go-stats-grid';
    statsGrid.append(
      makeStatCell('PREP STEPS', `${report.prepDone}/7`, 'cyan'),
      makeStatCell('EXEC STEPS', `${report.execDone}/5`, 'cyan'),
      makeStatCell('POST-MSN', `${report.postDone}/4`, 'gold'),
      makeStatCell('PEAK SYNC', syncStage.label, 'green'),
    );

    // 3-Column After Action Report (AAR) Tallies
    const aarGrid = document.createElement('div');
    aarGrid.className = 'aar-grid';
    aarGrid.append(
      makeAarColumn('POSITIVE', report.aar.positiveOutcomes, report.aar.positiveNotes, 'pos'),
      makeAarColumn('NEGATIVE', report.aar.negativeOutcomes, report.aar.negativeNotes, 'neg'),
      makeAarColumn('IMPROVE', report.aar.improvements, report.aar.improvementNotes, 'imp'),
    );

    const mitreStrip = document.createElement('div');
    mitreStrip.className = `go-emblem-strip${report.unlockedMitreThisRun.length > 0 ? ' won' : ''}`;
    const mLeft = document.createElement('span');
    mLeft.textContent = 'MITRE TTPs THIS RUN';
    const mRight = document.createElement('span');
    mRight.textContent =
      report.unlockedMitreThisRun.length > 0
        ? report.unlockedMitreThisRun.join(', ')
        : 'NONE YET';
    mitreStrip.append(mLeft, mRight);

    const actions = document.createElement('div');
    actions.className = 'go-actions';

    const replayBtn = document.createElement('button');
    replayBtn.type = 'button';
    replayBtn.className = 'go-btn-primary';
    replayBtn.textContent = '▶ REPLAY MISSION';
    replayBtn.addEventListener('click', () => {
      this.audio.playGameStart?.();
      this.close();
      this.onPlayAgain();
    });

    if (this.onOpenToolset) {
      const rackBtn = document.createElement('button');
      rackBtn.type = 'button';
      rackBtn.className = 'go-btn-secondary';
      rackBtn.textContent = '⚙ PELICAN CASE TOOLSET';
      rackBtn.addEventListener('click', () => {
        this.audio.playMenuTick?.();
        this.close();
        this.onOpenToolset?.();
      });
      actions.appendChild(rackBtn);
    }

    const titleBtn = document.createElement('button');
    titleBtn.type = 'button';
    titleBtn.className = 'go-btn-secondary';
    titleBtn.textContent = '◂ MISSION CAROUSEL';
    titleBtn.addEventListener('click', () => {
      this.audio.playMenuTick?.();
      this.close();
      this.onReturnToTitle();
    });

    actions.appendChild(replayBtn);
    actions.appendChild(titleBtn);
    card.append(header, scoreBox, statsGrid, aarGrid, mitreStrip, actions);

    backdrop.appendChild(card);
    this.root.appendChild(backdrop);
  }
}
