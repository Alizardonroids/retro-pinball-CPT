import type { RetroAudio } from '../audio/RetroAudio';
import {
  DAILY_DRILL_BONUS_CR,
  KNOWLEDGE_DOMAIN_LABELS,
  KNOWLEDGE_PILLAR_LABELS,
  KNOWLEDGE_TIER_LABELS,
  type KnowledgeDomain,
  type KnowledgeQuestionSpec,
} from '../config/knowledgeCatalog';
import { TABLE_CATALOG, type TableSlotId } from '../config/tables';
import type { GameState } from '../game/GameState';
import type { PreferredKnowledgeTier } from '../game/KnowledgeStore';
import { haptics } from '../input/HapticsManager';

type DrillView = 'lobby' | 'question' | 'debrief';
type DrillMode = 'timed' | 'study' | 'missed';

interface ShuffledChoice {
  text: string;
  isCorrect: boolean;
}

const DOMAIN_FILTERS: readonly { id: KnowledgeDomain | 'all'; label: string }[] = [
  { id: 'all', label: 'ALL' },
  { id: 'table1', label: 'HUNT' },
  { id: 'table2', label: 'PENTEST' },
  { id: 'table3', label: 'IR' },
  { id: 'table4', label: 'MOCK' },
  { id: 'table5', label: 'OT/ICS' },
  { id: 'shared', label: 'CORE/APTs' },
];

const TIER_FILTERS: readonly { id: PreferredKnowledgeTier; label: string }[] = [
  { id: 'adaptive', label: 'ADAPTIVE' },
  { id: 'analyst', label: 'ANALYST' },
  { id: 'senior', label: 'SENIOR' },
  { id: 'lead', label: 'LEAD' },
];

function shuffleChoices(spec: KnowledgeQuestionSpec): ShuffledChoice[] {
  const arr: ShuffledChoice[] = spec.choices.map((text, idx) => ({
    text,
    isCorrect: idx === spec.correctIndex,
  }));
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function isActiveCreditTable(id: TableSlotId): id is 'table1' | 'table2' | 'table3' | 'table4' | 'table5' {
  return (
    id === 'table1' ||
    id === 'table2' ||
    id === 'table3' ||
    id === 'table4' ||
    id === 'table5'
  );
}

/**
 * Standalone Intel Drill & Spaced-Repetition Study modal.
 * Supports 5-question timed drills (1x/day +150 CR bonus), untimed study,
 * and missed-only review across all CPT knowledge domains.
 */
export class IntelDrillModal {
  private readonly root: HTMLElement;
  private readonly state: GameState;
  private readonly audio: RetroAudio;

  private isOpen = false;
  private onCloseCb: (() => void) | null = null;
  private creditTableId: 'table1' | 'table2' | 'table3' | 'table4' | 'table5' = 'table1';
  private view: DrillView = 'lobby';
  private selectedDomain: KnowledgeDomain | 'all' = 'all';
  private selectedTier: PreferredKnowledgeTier = 'adaptive';

  private drillMode: DrillMode = 'timed';
  private drillQuestions: KnowledgeQuestionSpec[] = [];
  private questionIndex = 0;
  private choices: ShuffledChoice[] = [];
  private revealed = false;
  private chosenIndex: number | null = null;
  private wasCorrect = false;
  private timedOut = false;
  private lastMasteryCr = 0;
  private lastFirstMastered = false;

  private correctCount = 0;
  private newlyMasteredCount = 0;
  private masteryCreditsEarned = 0;
  private dailyBonusEarned = 0;

  private readonly timeLimitMs = 15_000;
  private remainingMs = 15_000;
  private lastTickSec = 15;
  private timerHandle: number | null = null;
  private timerFillEl: HTMLElement | null = null;
  private timerTextEl: HTMLElement | null = null;

  private readonly onRootPointerDown = (e: Event): void => {
    e.stopPropagation();
  };

  constructor(root: HTMLElement, state: GameState, audio: RetroAudio) {
    this.root = root;
    this.state = state;
    this.audio = audio;
    this.root.addEventListener('pointerdown', this.onRootPointerDown);
  }

  getIsOpen(): boolean {
    return this.isOpen;
  }

  open(initialTableId: TableSlotId, onClose?: () => void): void {
    this.stopTimer();
    this.onCloseCb = onClose ?? null;
    if (isActiveCreditTable(initialTableId)) {
      this.creditTableId = initialTableId;
      this.selectedDomain = initialTableId;
    } else {
      this.creditTableId = 'table1';
      this.selectedDomain = 'all';
    }
    this.selectedTier = this.state.knowledgeStore.getPreferredTier();
    this.view = 'lobby';

    if (!this.isOpen) {
      window.addEventListener('keydown', this.onKeyDown);
    }
    this.isOpen = true;
    this.root.classList.remove('hidden');
    this.render();
  }

  close(): void {
    if (!this.isOpen) return;
    const cb = this.onCloseCb;
    this.forceClose();
    cb?.();
  }

  forceClose(): void {
    this.stopTimer();
    if (!this.isOpen) return;
    this.isOpen = false;
    this.onCloseCb = null;
    this.timerFillEl = null;
    this.timerTextEl = null;
    window.removeEventListener('keydown', this.onKeyDown);
    this.root.classList.add('hidden');
    this.root.replaceChildren();
  }

  destroy(): void {
    this.forceClose();
    this.root.removeEventListener('pointerdown', this.onRootPointerDown);
  }

  private startDrill(mode: DrillMode): void {
    const missedOnly = mode === 'missed';
    const domain = missedOnly ? 'all' : this.selectedDomain;
    const questions = this.state.knowledgeStore.selectDrillSet({
      domain,
      tier: this.selectedTier,
      count: 5,
      missedOnly,
    });
    if (questions.length === 0) return;

    this.drillMode = mode;
    this.drillQuestions = questions;
    this.questionIndex = 0;
    this.correctCount = 0;
    this.newlyMasteredCount = 0;
    this.masteryCreditsEarned = 0;
    this.dailyBonusEarned = 0;
    this.view = 'question';
    this.prepareCurrentQuestion();
    this.audio.playIntelCheckOpen();
    this.render();
  }

  private prepareCurrentQuestion(): void {
    this.stopTimer();
    const spec = this.drillQuestions[this.questionIndex];
    if (!spec) return;
    this.choices = shuffleChoices(spec);
    this.revealed = false;
    this.chosenIndex = null;
    this.wasCorrect = false;
    this.timedOut = false;
    this.lastMasteryCr = 0;
    this.lastFirstMastered = false;
    this.remainingMs = this.timeLimitMs;
    this.lastTickSec = Math.ceil(this.timeLimitMs / 1000);
    if (this.drillMode === 'timed') {
      this.startTimer();
    }
  }

  private startTimer(): void {
    this.stopTimer();
    const tickMs = 100;
    this.timerHandle = window.setInterval(() => {
      if (!this.isOpen || this.view !== 'question' || this.revealed) {
        this.stopTimer();
        return;
      }
      this.remainingMs = Math.max(0, this.remainingMs - tickMs);
      this.updateTimerBar();
      const secLeft = Math.ceil(this.remainingMs / 1000);
      if (secLeft > 0 && secLeft <= 5 && secLeft < this.lastTickSec) {
        this.lastTickSec = secLeft;
        this.audio.playPostMissionTick();
      }
      if (this.remainingMs <= 0) {
        this.submitAnswer(null, true);
      }
    }, tickMs);
  }

  private stopTimer(): void {
    if (this.timerHandle !== null) {
      window.clearInterval(this.timerHandle);
      this.timerHandle = null;
    }
  }

  private updateTimerBar(): void {
    const pct = this.timeLimitMs > 0 ? Math.max(0, (this.remainingMs / this.timeLimitMs) * 100) : 0;
    const urgent = this.remainingMs <= 5000 && !this.revealed;
    if (this.timerFillEl) {
      this.timerFillEl.style.width = `${pct.toFixed(1)}%`;
      this.timerFillEl.classList.toggle('urgent', urgent);
    }
    if (this.timerTextEl) {
      this.timerTextEl.textContent = `${Math.ceil(this.remainingMs / 1000)}s`;
      this.timerTextEl.classList.toggle('urgent', urgent);
    }
  }

  private submitAnswer(choiceIdx: number | null, isTimeout: boolean): void {
    if (this.view !== 'question' || this.revealed) return;
    const spec = this.drillQuestions[this.questionIndex];
    if (!spec) return;

    this.stopTimer();
    this.revealed = true;
    this.timedOut = isTimeout;
    this.chosenIndex = choiceIdx;
    this.wasCorrect = !isTimeout && choiceIdx !== null && Boolean(this.choices[choiceIdx]?.isCorrect);

    const rec = this.state.knowledgeStore.recordAnswer(spec.id, this.wasCorrect);
    this.lastMasteryCr = rec.masteryCredits;
    this.lastFirstMastered = rec.firstTimeMastered;

    if (this.wasCorrect) {
      this.correctCount += 1;
      haptics.triggerGesture('light');
      this.audio.playIntelAnswerCorrect();
    } else {
      haptics.triggerGesture('heavy');
      this.audio.playIntelAnswerWrong();
    }

    if (rec.firstTimeMastered) {
      this.newlyMasteredCount += 1;
    }
    if (rec.masteryCredits > 0) {
      this.state.toolsetStore.addCredits(rec.masteryCredits, true, this.creditTableId);
      this.masteryCreditsEarned += rec.masteryCredits;
    }
    this.render();
  }

  private advanceQuestion(): void {
    if (this.view !== 'question' || !this.revealed) return;
    if (this.questionIndex + 1 < this.drillQuestions.length) {
      this.questionIndex += 1;
      this.prepareCurrentQuestion();
      this.audio.playMenuTick?.();
      this.render();
      return;
    }

    // Completed drill -> check 1x/day Daily Drill Bonus for timed mode
    this.stopTimer();
    if (this.drillMode === 'timed' && this.drillQuestions.length > 0) {
      const daily = this.state.knowledgeStore.completeDailyDrill();
      if (daily.awarded) {
        this.state.toolsetStore.addCredits(daily.bonusCredits, true, this.creditTableId);
        this.dailyBonusEarned = daily.bonusCredits;
        this.audio.playAchievementUnlock('gold');
      }
    }
    this.view = 'debrief';
    this.render();
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    if (!this.isOpen) return;
    if (e.code === 'Escape') {
      e.preventDefault();
      if (this.view === 'question') {
        this.stopTimer();
        this.view = 'lobby';
        this.render();
      } else {
        this.close();
      }
      return;
    }
    if (this.view !== 'question') return;
    if (!this.revealed) {
      const keyMap: Record<string, number> = {
        Digit1: 0,
        Numpad1: 0,
        Digit2: 1,
        Numpad2: 1,
        Digit3: 2,
        Numpad3: 2,
        Digit4: 3,
        Numpad4: 3,
      };
      if (e.code in keyMap) {
        e.preventDefault();
        this.submitAnswer(keyMap[e.code], false);
      }
      return;
    }
    if (e.code === 'Enter' || e.code === 'Space') {
      e.preventDefault();
      this.advanceQuestion();
    }
  };

  private getCreditTableLabel(): string {
    return TABLE_CATALOG.find((t) => t.id === this.creditTableId)?.title ?? 'THREAT HUNT';
  }

  private render(): void {
    if (!this.isOpen) return;
    this.root.replaceChildren();

    const backdrop = document.createElement('div');
    backdrop.className = 'intel-backdrop';
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop && this.view !== 'question') {
        this.close();
      }
    });

    const card = document.createElement('div');
    card.className = 'intel-card drill-card';

    if (this.view === 'lobby') {
      this.renderLobby(card);
    } else if (this.view === 'question') {
      this.renderQuestion(card);
    } else {
      this.renderDebrief(card);
    }

    backdrop.appendChild(card);
    this.root.appendChild(backdrop);
  }

  private renderLobby(card: HTMLElement): void {
    const store = this.state.knowledgeStore;
    const sum = store.getSummary();
    const dailyDone = store.isDailyDrillCompletedToday();
    const dailyStreak = store.getDailyDrillStreak();
    const checksOn = store.isInRunChecksEnabled();

    const header = document.createElement('div');
    header.className = 'intel-header';
    const title = document.createElement('span');
    title.className = 'intel-drill-title';
    title.textContent = '🎓 INTEL DRILL';
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'ach-close-btn';
    closeBtn.textContent = 'CLOSE';
    closeBtn.addEventListener('click', () => this.close());
    header.append(title, closeBtn);
    card.appendChild(header);

    // Operator Rank & Mastery Summary Card
    const sumCard = document.createElement('div');
    sumCard.className = 'drill-summary-box';
    const sumTop = document.createElement('div');
    sumTop.className = 'drill-summary-top';
    const rankBadge = document.createElement('span');
    rankBadge.className = `drill-rank-badge rank-${sum.certRank.toLowerCase().replace(/\s+/g, '-')}`;
    rankBadge.textContent = sum.certRank;
    const masteryTxt = document.createElement('span');
    masteryTxt.className = 'drill-mastery-stat';
    masteryTxt.textContent = `${sum.masteredCount}/${sum.totalCount} · ${sum.percent}%`;
    sumTop.append(rankBadge, masteryTxt);

    const barTrack = document.createElement('div');
    barTrack.className = 'ach-bar-track';
    const barFill = document.createElement('div');
    barFill.className = 'ach-bar-fill';
    barFill.style.width = `${sum.percent}%`;
    barTrack.appendChild(barFill);

    const subStats = document.createElement('div');
    subStats.className = 'drill-sub-stats';
    subStats.textContent = `ACC: ${sum.totalAttempts > 0 ? `${sum.accuracyPercent}%` : '--'} · MISSED: ${sum.missedCount} · CR → ${this.getCreditTableLabel()}`;
    sumCard.append(sumTop, barTrack, subStats);
    card.appendChild(sumCard);

    // Daily Drill Bonus Strip
    const dailyBar = document.createElement('div');
    dailyBar.className = `drill-daily-bar${dailyDone ? ' done' : ''}`;
    dailyBar.textContent = dailyDone
      ? `✓ DAILY DRILL DONE · ★ ${dailyStreak}D STREAK`
      : `★ DAILY 5-Q TIMED DRILL: +${DAILY_DRILL_BONUS_CR} CR READY`;
    card.appendChild(dailyBar);

    // In-Run Intel Checks toggle
    const toggleRow = document.createElement('div');
    toggleRow.className = 'drill-toggle-row';
    const toggleLbl = document.createElement('span');
    toggleLbl.className = 'drill-toggle-label';
    toggleLbl.textContent = 'IN-RUN INTEL CHECKS';
    const toggleBtn = document.createElement('button');
    toggleBtn.type = 'button';
    toggleBtn.className = `pause-toggle-btn${checksOn ? ' active' : ''}`;
    toggleBtn.textContent = checksOn ? 'ON' : 'OFF';
    toggleBtn.addEventListener('click', () => {
      haptics.triggerGesture('light');
      store.setInRunChecksEnabled(!checksOn);
      this.audio.playMenuTick?.();
      this.render();
    });
    toggleRow.append(toggleLbl, toggleBtn);
    card.appendChild(toggleRow);

    // Domain Filter
    const domLbl = document.createElement('div');
    domLbl.className = 'drill-filter-lbl';
    domLbl.textContent = 'DOMAIN';
    const domRow = document.createElement('div');
    domRow.className = 'drill-chip-grid';
    for (const df of DOMAIN_FILTERS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `mlog-filter-chip${this.selectedDomain === df.id ? ' active' : ''}`;
      btn.textContent = df.label;
      btn.addEventListener('click', () => {
        this.selectedDomain = df.id;
        this.audio.playMenuTick?.();
        this.render();
      });
      domRow.appendChild(btn);
    }
    card.append(domLbl, domRow);

    // Difficulty Tier Filter
    const tierLbl = document.createElement('div');
    tierLbl.className = 'drill-filter-lbl';
    tierLbl.textContent = 'DIFFICULTY';
    const tierRow = document.createElement('div');
    tierRow.className = 'drill-chip-grid tier-grid';
    for (const tf of TIER_FILTERS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `mlog-filter-chip${this.selectedTier === tf.id ? ' active' : ''}`;
      btn.textContent = tf.label;
      btn.addEventListener('click', () => {
        this.selectedTier = tf.id;
        store.setPreferredTier(tf.id);
        this.audio.playMenuTick?.();
        this.render();
      });
      tierRow.appendChild(btn);
    }
    card.append(tierLbl, tierRow);

    // Action Buttons
    const actions = document.createElement('div');
    actions.className = 'drill-actions';

    const timedBtn = document.createElement('button');
    timedBtn.type = 'button';
    timedBtn.className = 'intel-continue-btn drill-primary-btn';
    timedBtn.textContent = dailyDone
      ? '▶ 5-Q TIMED DRILL (15S)'
      : `▶ 5-Q TIMED DRILL (+${DAILY_DRILL_BONUS_CR} CR)`;
    timedBtn.addEventListener('click', () => this.startDrill('timed'));
    actions.appendChild(timedBtn);

    const studyBtn = document.createElement('button');
    studyBtn.type = 'button';
    studyBtn.className = 'title-sec-btn drill-sec-btn';
    studyBtn.textContent = '📖 UNTIMED STUDY (5Q)';
    studyBtn.addEventListener('click', () => this.startDrill('study'));
    actions.appendChild(studyBtn);

    if (sum.missedCount > 0) {
      const missedBtn = document.createElement('button');
      missedBtn.type = 'button';
      missedBtn.className = 'title-sec-btn drill-missed-btn';
      missedBtn.textContent = `↺ DRILL MISSED (${sum.missedCount})`;
      missedBtn.addEventListener('click', () => this.startDrill('missed'));
      actions.appendChild(missedBtn);
    }

    const note = document.createElement('div');
    note.className = 'drill-payout-note';
    note.textContent = '1ST-TIME MASTERY: +35 / +50 / +75 CR · NON-FARMABLE';
    actions.appendChild(note);

    card.appendChild(actions);
  }

  private renderQuestion(card: HTMLElement): void {
    const spec = this.drillQuestions[this.questionIndex];
    if (!spec) {
      this.view = 'lobby';
      this.renderLobby(card);
      return;
    }

    const header = document.createElement('div');
    header.className = 'intel-header';
    const progress = document.createElement('span');
    progress.className = 'intel-kind-badge kind-bounty';
    progress.textContent = `Q ${this.questionIndex + 1}/${this.drillQuestions.length}`;
    const rightWrap = document.createElement('div');
    rightWrap.className = 'drill-q-right';
    if (this.drillMode === 'timed') {
      const timerTxt = document.createElement('span');
      timerTxt.className = `intel-timer-text${this.remainingMs <= 5000 && !this.revealed ? ' urgent' : ''}`;
      timerTxt.textContent = this.revealed ? (this.timedOut ? '0s' : 'LOCKED') : `${Math.ceil(this.remainingMs / 1000)}s`;
      this.timerTextEl = timerTxt;
      rightWrap.appendChild(timerTxt);
    } else {
      const modeBadge = document.createElement('span');
      modeBadge.className = 'intel-meta-chip';
      modeBadge.textContent = this.drillMode === 'missed' ? 'REVIEW' : 'STUDY';
      rightWrap.appendChild(modeBadge);
    }
    const quitBtn = document.createElement('button');
    quitBtn.type = 'button';
    quitBtn.className = 'ach-close-btn';
    quitBtn.textContent = 'QUIT';
    quitBtn.addEventListener('click', () => {
      this.stopTimer();
      this.view = 'lobby';
      this.render();
    });
    rightWrap.appendChild(quitBtn);
    header.append(progress, rightWrap);
    card.appendChild(header);

    if (this.drillMode === 'timed') {
      const track = document.createElement('div');
      track.className = 'intel-timer-track';
      const fill = document.createElement('div');
      const pct = this.timeLimitMs > 0 ? Math.max(0, (this.remainingMs / this.timeLimitMs) * 100) : 0;
      fill.className = `intel-timer-fill${this.remainingMs <= 5000 && !this.revealed ? ' urgent' : ''}`;
      fill.style.width = `${pct.toFixed(1)}%`;
      this.timerFillEl = fill;
      track.appendChild(fill);
      card.appendChild(track);
    } else {
      this.timerFillEl = null;
      this.timerTextEl = null;
    }

    const chips = document.createElement('div');
    chips.className = 'intel-chip-row';
    const domChip = document.createElement('span');
    domChip.className = 'intel-meta-chip';
    domChip.textContent = KNOWLEDGE_DOMAIN_LABELS[spec.domain];
    const pilChip = document.createElement('span');
    pilChip.className = 'intel-meta-chip';
    pilChip.textContent = KNOWLEDGE_PILLAR_LABELS[spec.pillar];
    const tierChip = document.createElement('span');
    tierChip.className = `intel-meta-chip tier-${spec.tier}`;
    tierChip.textContent = KNOWLEDGE_TIER_LABELS[spec.tier];
    chips.append(domChip, pilChip, tierChip);
    card.appendChild(chips);

    const promptEl = document.createElement('div');
    promptEl.className = 'intel-prompt';
    promptEl.textContent = spec.prompt;
    card.appendChild(promptEl);

    if (spec.snippet) {
      const snip = document.createElement('pre');
      snip.className = 'intel-snippet';
      snip.textContent = spec.snippet;
      card.appendChild(snip);
    }

    const choicesWrap = document.createElement('div');
    choicesWrap.className = 'intel-choices';
    this.choices.forEach((choice, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'intel-choice-btn';
      if (this.revealed) {
        btn.disabled = true;
        if (choice.isCorrect) btn.classList.add('correct');
        else if (idx === this.chosenIndex) btn.classList.add('wrong');
        else btn.classList.add('dimmed');
      }
      const keycap = document.createElement('span');
      keycap.className = 'intel-keycap';
      keycap.textContent = String(idx + 1);
      const txt = document.createElement('span');
      txt.className = 'intel-choice-text';
      txt.textContent = choice.text;
      btn.append(keycap, txt);
      if (!this.revealed) {
        btn.addEventListener('click', () => this.submitAnswer(idx, false));
      }
      choicesWrap.appendChild(btn);
    });
    card.appendChild(choicesWrap);

    if (this.revealed) {
      const briefBox = document.createElement('div');
      briefBox.className = `intel-brief-box${this.wasCorrect ? ' pass' : ' miss'}`;
      const outcomeHead = document.createElement('div');
      outcomeHead.className = 'intel-outcome-head';
      outcomeHead.textContent = this.wasCorrect
        ? '✓ CORRECT'
        : this.timedOut
          ? '⏱ TIME EXPIRED'
          : '✕ REVIEW THIS';
      const rewardsRow = document.createElement('div');
      rewardsRow.className = 'intel-rewards-row';
      if (this.lastFirstMastered && this.lastMasteryCr > 0) {
        const pill = document.createElement('span');
        pill.className = 'intel-mastery-pill';
        pill.textContent = `★ FIRST MASTERY +${this.lastMasteryCr} CR`;
        rewardsRow.appendChild(pill);
      } else if (this.wasCorrect) {
        const pill = document.createElement('span');
        pill.className = 'intel-effect-pill pass';
        pill.textContent = 'ALREADY MASTERED';
        rewardsRow.appendChild(pill);
      }
      const briefTxt = document.createElement('div');
      briefTxt.className = 'intel-brief-text';
      briefTxt.textContent = spec.intelBrief;
      const nextBtn = document.createElement('button');
      nextBtn.type = 'button';
      nextBtn.className = 'intel-continue-btn';
      nextBtn.textContent =
        this.questionIndex + 1 < this.drillQuestions.length ? 'NEXT ▸' : 'VIEW DEBRIEF ▸';
      nextBtn.addEventListener('click', () => this.advanceQuestion());
      briefBox.append(outcomeHead);
      if (rewardsRow.childElementCount > 0) briefBox.append(rewardsRow);
      briefBox.append(briefTxt, nextBtn);
      card.appendChild(briefBox);
      window.requestAnimationFrame(() => {
        briefBox.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' });
      });
    }
  }

  private renderDebrief(card: HTMLElement): void {
    const sum = this.state.knowledgeStore.getSummary();
    const totalQ = this.drillQuestions.length;
    const pct = totalQ > 0 ? Math.round((this.correctCount / totalQ) * 100) : 0;
    const totalCr = this.masteryCreditsEarned + this.dailyBonusEarned;

    const header = document.createElement('div');
    header.className = 'intel-header';
    const title = document.createElement('span');
    title.className = 'intel-drill-title';
    title.textContent = '📊 DRILL DEBRIEF';
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'ach-close-btn';
    closeBtn.textContent = 'CLOSE';
    closeBtn.addEventListener('click', () => this.close());
    header.append(title, closeBtn);
    card.appendChild(header);

    const grid = document.createElement('div');
    grid.className = 'drill-debrief-grid';
    const makeStat = (lbl: string, val: string, accent = false): HTMLElement => {
      const box = document.createElement('div');
      box.className = `drill-stat-box${accent ? ' accent' : ''}`;
      const l = document.createElement('span');
      l.className = 'drill-stat-lbl';
      l.textContent = lbl;
      const v = document.createElement('span');
      v.className = 'drill-stat-val';
      v.textContent = val;
      box.append(l, v);
      return box;
    };
    grid.append(
      makeStat('SCORE', `${this.correctCount}/${totalQ} (${pct}%)`),
      makeStat('NEWLY MASTERED', `+${this.newlyMasteredCount}`),
      makeStat('CREDITS EARNED', `+${totalCr} CR`, totalCr > 0),
      makeStat('CERT RANK', sum.certRank),
    );
    card.appendChild(grid);

    if (this.dailyBonusEarned > 0) {
      const bonus = document.createElement('div');
      bonus.className = 'drill-daily-bar';
      bonus.textContent = `★ DAILY BONUS +${this.dailyBonusEarned} CR → ${this.getCreditTableLabel()}`;
      card.appendChild(bonus);
    }

    const barWrap = document.createElement('div');
    barWrap.className = 'drill-summary-box';
    const barLbl = document.createElement('div');
    barLbl.className = 'drill-sub-stats';
    barLbl.textContent = `OVERALL MASTERY: ${sum.masteredCount}/${sum.totalCount} (${sum.percent}%) · CR → ${this.getCreditTableLabel()}`;
    const barTrack = document.createElement('div');
    barTrack.className = 'ach-bar-track';
    const barFill = document.createElement('div');
    barFill.className = 'ach-bar-fill';
    barFill.style.width = `${sum.percent}%`;
    barTrack.appendChild(barFill);
    barWrap.append(barLbl, barTrack);
    card.appendChild(barWrap);

    const actions = document.createElement('div');
    actions.className = 'drill-actions';
    const againBtn = document.createElement('button');
    againBtn.type = 'button';
    againBtn.className = 'intel-continue-btn drill-primary-btn';
    againBtn.textContent = '▶ NEW DRILL';
    againBtn.addEventListener('click', () => this.startDrill(this.drillMode === 'study' ? 'study' : 'timed'));
    actions.appendChild(againBtn);

    if (sum.missedCount > 0) {
      const missedBtn = document.createElement('button');
      missedBtn.type = 'button';
      missedBtn.className = 'title-sec-btn drill-missed-btn';
      missedBtn.textContent = `↺ DRILL MISSED (${sum.missedCount})`;
      missedBtn.addEventListener('click', () => this.startDrill('missed'));
      actions.appendChild(missedBtn);
    }

    const lobbyBtn = document.createElement('button');
    lobbyBtn.type = 'button';
    lobbyBtn.className = 'title-sec-btn drill-sec-btn';
    lobbyBtn.textContent = '◂ BACK TO LOBBY';
    lobbyBtn.addEventListener('click', () => {
      this.view = 'lobby';
      this.render();
    });
    actions.appendChild(lobbyBtn);
    card.appendChild(actions);
  }
}
