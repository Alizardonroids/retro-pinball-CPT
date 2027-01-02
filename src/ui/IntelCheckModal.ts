import type { RetroAudio } from '../audio/RetroAudio';
import {
  KNOWLEDGE_DOMAIN_LABELS,
  KNOWLEDGE_PILLAR_LABELS,
  KNOWLEDGE_TIER_LABELS,
  type KnowledgeQuestionSpec,
} from '../config/knowledgeCatalog';
import { haptics } from '../input/HapticsManager';

export type IntelCheckKind = 'phase_exec' | 'phase_post' | 'armory_bounty' | 'boss_breach';

export interface IntelCheckEvaluation {
  effectText: string;
  masteryCredits: number;
  firstTimeMastered: boolean;
}

export interface IntelCheckOpenOptions {
  kind: IntelCheckKind;
  question: KnowledgeQuestionSpec;
  timeLimitSec?: number;
  stakesSummary: string;
  onEvaluate: (isCorrect: boolean, timedOut: boolean) => IntelCheckEvaluation;
  onContinue: (isCorrect: boolean, timedOut: boolean) => void;
}

interface ShuffledChoice {
  text: string;
  isCorrect: boolean;
}

const KIND_LABELS: Record<IntelCheckKind, { badge: string; tone: string }> = {
  phase_exec: { badge: 'EXEC CLEARANCE', tone: 'kind-exec' },
  phase_post: { badge: 'POST-MISSION DEBRIEF', tone: 'kind-post' },
  armory_bounty: { badge: 'ARMORY INTEL BOUNTY', tone: 'kind-bounty' },
  boss_breach: { badge: 'BOSS PRE-BREACH', tone: 'kind-boss' },
};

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

/**
 * In-run high-stakes Tactical Intel Check modal (15s countdown).
 * Always pauses on a 1-line Intel Brief reveal screen before resuming physics.
 * Escape does NOT bypass an active timed check.
 */
export class IntelCheckModal {
  private readonly root: HTMLElement;
  private readonly audio: RetroAudio;

  private isOpen = false;
  private options: IntelCheckOpenOptions | null = null;
  private choices: ShuffledChoice[] = [];
  private timeLimitMs = 15_000;
  private remainingMs = 15_000;
  private lastTickSec = 6;
  private timerHandle: number | null = null;

  private revealed = false;
  private chosenIndex: number | null = null;
  private wasCorrect = false;
  private timedOut = false;
  private evaluation: IntelCheckEvaluation | null = null;

  private timerFillEl: HTMLElement | null = null;
  private timerTextEl: HTMLElement | null = null;

  private readonly onRootPointerDown = (e: Event): void => {
    e.stopPropagation();
  };

  constructor(root: HTMLElement, audio: RetroAudio) {
    this.root = root;
    this.audio = audio;
    this.root.addEventListener('pointerdown', this.onRootPointerDown);
  }

  getIsOpen(): boolean {
    return this.isOpen;
  }

  open(options: IntelCheckOpenOptions): void {
    this.stopTimer();
    this.options = options;
    this.choices = shuffleChoices(options.question);
    this.timeLimitMs = Math.max(5, options.timeLimitSec ?? 15) * 1000;
    this.remainingMs = this.timeLimitMs;
    this.lastTickSec = Math.ceil(this.timeLimitMs / 1000);
    this.revealed = false;
    this.chosenIndex = null;
    this.wasCorrect = false;
    this.timedOut = false;
    this.evaluation = null;

    if (!this.isOpen) {
      window.addEventListener('keydown', this.onKeyDown);
    }
    this.isOpen = true;
    this.root.classList.remove('hidden');
    this.audio.playIntelCheckOpen();
    this.render();
    this.startTimer();
  }

  forceClose(): void {
    this.stopTimer();
    if (!this.isOpen) return;
    this.isOpen = false;
    this.options = null;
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

  private startTimer(): void {
    this.stopTimer();
    const tickMs = 100;
    this.timerHandle = window.setInterval(() => {
      if (!this.isOpen || this.revealed) {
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
    const secStr = `${Math.ceil(this.remainingMs / 1000)}s`;
    const urgent = this.remainingMs <= 5000 && !this.revealed;
    if (this.timerFillEl) {
      this.timerFillEl.style.width = `${pct.toFixed(1)}%`;
      this.timerFillEl.classList.toggle('urgent', urgent);
    }
    if (this.timerTextEl) {
      this.timerTextEl.textContent = secStr;
      this.timerTextEl.classList.toggle('urgent', urgent);
    }
  }

  private submitAnswer(choiceIndex: number | null, isTimeout: boolean): void {
    if (!this.isOpen || this.revealed || !this.options) return;
    this.stopTimer();
    this.revealed = true;
    this.timedOut = isTimeout;
    this.chosenIndex = choiceIndex;
    this.wasCorrect = !isTimeout && choiceIndex !== null && Boolean(this.choices[choiceIndex]?.isCorrect);

    if (this.wasCorrect) {
      haptics.triggerGesture('light');
      this.audio.playIntelAnswerCorrect();
    } else {
      haptics.triggerGesture('heavy');
      this.audio.playIntelAnswerWrong();
    }

    this.evaluation = this.options.onEvaluate(this.wasCorrect, isTimeout);
    this.render();
  }

  private handleContinue(): void {
    if (!this.isOpen || !this.revealed || !this.options) return;
    const cb = this.options.onContinue;
    const ok = this.wasCorrect;
    const to = this.timedOut;
    this.forceClose();
    cb(ok, to);
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    if (!this.isOpen) return;
    if (!this.revealed) {
      if (e.code === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        return;
      }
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

    if (e.code === 'Enter' || e.code === 'Space' || e.code === 'Escape') {
      e.preventDefault();
      this.handleContinue();
    }
  };

  private render(): void {
    if (!this.isOpen || !this.options) return;
    const { question, kind, stakesSummary } = this.options;
    const meta = KIND_LABELS[kind];

    this.root.replaceChildren();

    const backdrop = document.createElement('div');
    backdrop.className = 'intel-backdrop';

    const card = document.createElement('div');
    card.className = `intel-card ${meta.tone}`;

    // Header
    const header = document.createElement('div');
    header.className = 'intel-header';
    const badge = document.createElement('span');
    badge.className = `intel-kind-badge ${meta.tone}`;
    badge.textContent = meta.badge;
    const timerTxt = document.createElement('span');
    timerTxt.className = `intel-timer-text${this.remainingMs <= 5000 && !this.revealed ? ' urgent' : ''}`;
    timerTxt.textContent = this.revealed ? (this.timedOut ? '0s' : 'LOCKED') : `${Math.ceil(this.remainingMs / 1000)}s`;
    this.timerTextEl = timerTxt;
    header.append(badge, timerTxt);
    card.appendChild(header);

    // Timer bar
    const track = document.createElement('div');
    track.className = 'intel-timer-track';
    const fill = document.createElement('div');
    const pct = this.timeLimitMs > 0 ? Math.max(0, (this.remainingMs / this.timeLimitMs) * 100) : 0;
    fill.className = `intel-timer-fill${this.remainingMs <= 5000 && !this.revealed ? ' urgent' : ''}`;
    fill.style.width = `${pct.toFixed(1)}%`;
    this.timerFillEl = fill;
    track.appendChild(fill);
    card.appendChild(track);

    // Chip row (Domain / Pillar / Tier)
    const chips = document.createElement('div');
    chips.className = 'intel-chip-row';
    const domChip = document.createElement('span');
    domChip.className = 'intel-meta-chip';
    domChip.textContent = KNOWLEDGE_DOMAIN_LABELS[question.domain];
    const pilChip = document.createElement('span');
    pilChip.className = 'intel-meta-chip';
    pilChip.textContent = KNOWLEDGE_PILLAR_LABELS[question.pillar];
    const tierChip = document.createElement('span');
    tierChip.className = `intel-meta-chip tier-${question.tier}`;
    tierChip.textContent = KNOWLEDGE_TIER_LABELS[question.tier];
    chips.append(domChip, pilChip, tierChip);
    card.appendChild(chips);

    // Stakes strip
    const stakes = document.createElement('div');
    stakes.className = 'intel-stakes-bar';
    stakes.textContent = stakesSummary;
    card.appendChild(stakes);

    // Question prompt
    const promptEl = document.createElement('div');
    promptEl.className = 'intel-prompt';
    promptEl.textContent = question.prompt;
    card.appendChild(promptEl);

    // Optional monospace snippet
    if (question.snippet) {
      const snip = document.createElement('pre');
      snip.className = 'intel-snippet';
      snip.textContent = question.snippet;
      card.appendChild(snip);
    }

    // 4 shuffled choices
    const choicesWrap = document.createElement('div');
    choicesWrap.className = 'intel-choices';
    this.choices.forEach((choice, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'intel-choice-btn';
      if (this.revealed) {
        btn.disabled = true;
        if (choice.isCorrect) {
          btn.classList.add('correct');
        } else if (idx === this.chosenIndex) {
          btn.classList.add('wrong');
        } else {
          btn.classList.add('dimmed');
        }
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

    // Reveal Intel Brief + Continue
    if (this.revealed && this.evaluation) {
      const briefBox = document.createElement('div');
      briefBox.className = `intel-brief-box${this.wasCorrect ? ' pass' : ' miss'}`;

      const outcomeHead = document.createElement('div');
      outcomeHead.className = 'intel-outcome-head';
      outcomeHead.textContent = this.wasCorrect
        ? '✓ INTEL VERIFIED'
        : this.timedOut
          ? '⏱ TIME EXPIRED'
          : '✕ INTEL MISMATCH';

      const rewardsRow = document.createElement('div');
      rewardsRow.className = 'intel-rewards-row';
      const effectPill = document.createElement('span');
      effectPill.className = `intel-effect-pill${this.wasCorrect ? ' pass' : ' miss'}`;
      effectPill.textContent = this.evaluation.effectText;
      rewardsRow.appendChild(effectPill);

      if (this.evaluation.firstTimeMastered && this.evaluation.masteryCredits > 0) {
        const masteryPill = document.createElement('span');
        masteryPill.className = 'intel-mastery-pill';
        masteryPill.textContent = `★ FIRST MASTERY +${this.evaluation.masteryCredits} CR`;
        rewardsRow.appendChild(masteryPill);
      }

      const briefTxt = document.createElement('div');
      briefTxt.className = 'intel-brief-text';
      briefTxt.textContent = question.intelBrief;

      const contBtn = document.createElement('button');
      contBtn.type = 'button';
      contBtn.className = 'intel-continue-btn';
      contBtn.textContent = 'CONTINUE ▸';
      contBtn.addEventListener('click', () => this.handleContinue());

      briefBox.append(outcomeHead, rewardsRow, briefTxt, contBtn);
      card.appendChild(briefBox);
      window.requestAnimationFrame(() => {
        briefBox.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' });
      });
    }

    backdrop.appendChild(card);
    this.root.appendChild(backdrop);
  }
}
