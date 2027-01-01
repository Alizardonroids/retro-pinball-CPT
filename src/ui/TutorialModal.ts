import type { RetroAudio } from '../audio/RetroAudio';

const SNAPSHOT_WIDTH = 308;
const SNAPSHOT_HEIGHT = 168;

export interface TutorialSnapshotProvider {
  renderPage(
    ctx: CanvasRenderingContext2D,
    pageIndex: number,
    width: number,
    height: number,
    elapsedMs: number,
    dpr: number,
  ): void;
}

interface TutorialTip {
  readonly head: string;
  readonly text: string;
  readonly accent: string;
}

interface TutorialPage {
  readonly title: string;
  readonly tips: readonly TutorialTip[];
}

const TUTORIAL_PAGES: readonly TutorialPage[] = [
  {
    title: '1. FLIPPERS & CRADLE CATCHES',
    tips: [
      {
        head: 'FLIPPERS & AIMED SHOTS',
        text: 'Tap left or right side (or press A/D, ◀/▶). Hold a flipper up to cradle the Pinball, then release and snap for clean aimed shots.',
        accent: '#3EC4D4',
      },
      {
        head: 'CENTER PIN & SLINGSHOTS',
        text: 'The Center Drain Pin softens middle drops, while lower slingshots kick the ball back up into play.',
        accent: '#F2C94C',
      },
    ],
  },
  {
    title: '2. PLUNGER, RESCUE BOOST & NUDGE',
    tips: [
      {
        head: 'ANALOG LAUNCH & CHUTE RESCUE',
        text: 'Drag down & release the plunger chute (or hold Space). Under-pulled? Tap the shooter chute mid-air for a mid-air rescue boost!',
        accent: '#F2C94C',
      },
      {
        head: 'NUDGE & 3-STRIKE TILT',
        text: 'Tap HUD NUDGE, swipe up, or press ▲/W to bump away from drains. Careful: 3 rapid nudges trigger TILT!',
        accent: '#F2643B',
      },
    ],
  },
  {
    title: '3. SPINNER & OUTLANE KICKBACKS',
    tips: [
      {
        head: 'PASS 1 ARMS BOTH KICKBACKS',
        text: 'Your first spinner rip on every ball instantly arms BOTH Left & Right Outlane Kickbacks to save side drains.',
        accent: '#3EC4D4',
      },
      {
        head: 'RE-CHARGING KICKBACKS',
        text: 'After a kickback fires, rip the spinner again to re-arm it—higher Ball Stages charge the meter faster.',
        accent: '#8CE6A8',
      },
    ],
  },
  {
    title: '4. COMBOS, BALL STAGES & EASY',
    tips: [
      {
        head: 'MULTIPLIERS & BALL UPGRADES',
        text: 'Clear B-A-L-L & A-P-E-X lanes and chain ramps to hit 16X combos and upgrade TIER 1 → TIER 2 → TIER 3 → TIER 4.',
        accent: '#F2C94C',
      },
      {
        head: 'BALL SAVER & ★ EASY MODE',
        text: 'Every launch grants 15s of Ball Saver. Toggle ★ EASY MODE for a 25s saver, calmer speed, wider center pin & pre-armed kickbacks.',
        accent: '#48C26A',
      },
    ],
  },
  {
    title: '5. WILD CATCH & TTP ESCALATION',
    tips: [
      {
        head: 'CAPTURE MODE & VARIANTS',
        text: 'Clear 3 outer Skyway trips (or table ramps) to summon a Wild Specimen in the center bay. Hit it 3× to catch—watch for Variants!',
        accent: '#3EC4D4',
      },
      {
        head: 'TTP ORB ESCALATION HUNTS',
        text: 'Land on Roulette UPG or visit the table Armory, pick a caught target, and sweep 3 glowing TTP Orbs before time runs out.',
        accent: '#8CE6A8',
      },
    ],
  },
  {
    title: '6. TABLE BOSSES & BOSS ARENAS',
    tips: [
      {
        head: 'MAIN PLAYFIELD BOSSES',
        text: 'Complete 3 inner Hydro Ramp loops to battle TableBoss1 on Table 1—each table features its own signature showdown.',
        accent: '#7EE8F2',
      },
      {
        head: 'SINGLE-SCREEN BOSS ARENAS',
        text: 'Trigger Cave Boss Gates to warp into dedicated Boss Arenas like Abyssal Boss1Core with full flippers, hazards, and big payouts.',
        accent: '#F2643B',
      },
    ],
  },
  {
    title: '7. ARMORY, TABLES & CHALLENGES',
    tips: [
      {
        head: 'TABLES & ARMORY (CR)',
        text: 'Unlock perks inside the on-table Armory using isolated table CR. Equip or toggle owned gear anytime from the Pelican Case Toolset!',
        accent: '#F2C94C',
      },
      {
        head: 'DAILY STREAKS & 30 TROPHIES',
        text: 'Check the Daily Challenge on the Table Select card for +CR 250 to +CR 500 streaks and unlock 30 persistent career Trophies!',
        accent: '#8CE6A8',
      },
    ],
  },
];

/**
 * 7-page swipeable & keyboard-navigable Tutorial modal featuring enlarged
 * mobile-friendly typography and live animated Table 1 table demos.
 * Accessible from both the Splash Title Screen and the Pause Menu.
 */
export class TutorialModal {
  private readonly root: HTMLElement;
  private readonly audio: RetroAudio;
  private readonly snapshotProvider?: TutorialSnapshotProvider;

  private isOpen = false;
  private pageIndex = 0;
  private swipeStartX: number | null = null;
  private rafId: number | null = null;
  private pageStartMs = 0;
  private snapshotCtx: CanvasRenderingContext2D | null = null;
  private snapshotDpr = 2;

  private readonly onRootPointerDown = (e: PointerEvent): void => {
    e.stopPropagation();
    if (e.target === this.root.firstElementChild) {
      this.close();
      return;
    }
    this.swipeStartX = e.clientX;
  };

  private readonly onRootPointerUp = (e: PointerEvent): void => {
    e.stopPropagation();
    if (this.swipeStartX === null) return;
    const dx = e.clientX - this.swipeStartX;
    this.swipeStartX = null;
    if (Math.abs(dx) >= 40) {
      this.stepPage(dx < 0 ? 1 : -1);
    }
  };

  private readonly onRootClick = (e: Event): void => {
    e.stopPropagation();
  };

  constructor(
    root: HTMLElement,
    audio: RetroAudio,
    snapshotProvider?: TutorialSnapshotProvider,
  ) {
    this.root = root;
    this.audio = audio;
    this.snapshotProvider = snapshotProvider;

    this.root.addEventListener('pointerdown', this.onRootPointerDown);
    this.root.addEventListener('pointerup', this.onRootPointerUp);
    this.root.addEventListener('click', this.onRootClick);
  }

  getIsOpen(): boolean {
    return this.isOpen;
  }

  open(startPage = 0): void {
    this.stopAnimation();
    if (!this.isOpen) {
      window.addEventListener('keydown', this.onKeyDown);
    }
    this.isOpen = true;
    this.pageIndex = Math.max(0, Math.min(TUTORIAL_PAGES.length - 1, startPage));
    this.pageStartMs = performance.now();
    this.root.classList.remove('hidden');
    this.render();
    this.startAnimation();
  }

  close(): void {
    this.stopAnimation();
    if (!this.isOpen) return;
    this.isOpen = false;
    window.removeEventListener('keydown', this.onKeyDown);
    this.swipeStartX = null;
    this.snapshotCtx = null;
    this.root.classList.add('hidden');
    this.root.replaceChildren();
  }

  destroy(): void {
    this.close();
    this.root.removeEventListener('pointerdown', this.onRootPointerDown);
    this.root.removeEventListener('pointerup', this.onRootPointerUp);
    this.root.removeEventListener('click', this.onRootClick);
  }

  private startAnimation(): void {
    if (this.rafId !== null) return;
    const loop = (nowMs: number): void => {
      if (!this.isOpen) {
        this.rafId = null;
        return;
      }
      this.drawSnapshotFrame(nowMs);
      this.rafId = window.requestAnimationFrame(loop);
    };
    this.rafId = window.requestAnimationFrame(loop);
  }

  private stopAnimation(): void {
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  private drawSnapshotFrame(nowMs: number): void {
    if (!this.snapshotCtx || !this.snapshotProvider) return;
    const elapsedMs = Math.max(0, nowMs - this.pageStartMs);
    this.snapshotCtx.setTransform(this.snapshotDpr, 0, 0, this.snapshotDpr, 0, 0);
    this.snapshotCtx.imageSmoothingEnabled = true;
    this.snapshotCtx.imageSmoothingQuality = 'high';
    this.snapshotProvider.renderPage(
      this.snapshotCtx,
      this.pageIndex,
      SNAPSHOT_WIDTH,
      SNAPSHOT_HEIGHT,
      elapsedMs,
      this.snapshotDpr,
    );
  }

  private stepPage(delta: number): void {
    const next = this.pageIndex + delta;
    if (next < 0 || next >= TUTORIAL_PAGES.length) return;
    this.pageIndex = next;
    this.pageStartMs = performance.now();
    this.audio.unlock();
    this.audio.playMenuTick();
    this.render();
  }

  private setPage(idx: number): void {
    if (idx === this.pageIndex || idx < 0 || idx >= TUTORIAL_PAGES.length) return;
    this.pageIndex = idx;
    this.pageStartMs = performance.now();
    this.audio.unlock();
    this.audio.playMenuTick();
    this.render();
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    if (!this.isOpen) return;
    if (e.code === 'Escape') {
      e.preventDefault();
      this.close();
    } else if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
      e.preventDefault();
      this.stepPage(-1);
    } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
      e.preventDefault();
      this.stepPage(1);
    }
  };

  private render(): void {
    if (!this.isOpen) return;
    const page = TUTORIAL_PAGES[this.pageIndex] ?? TUTORIAL_PAGES[0];
    const isFirst = this.pageIndex === 0;
    const isLast = this.pageIndex === TUTORIAL_PAGES.length - 1;

    this.root.replaceChildren();

    const backdrop = document.createElement('div');
    backdrop.className = 'tut-backdrop';
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) this.close();
    });

    const card = document.createElement('div');
    card.className = 'tut-card';

    // Header
    const header = document.createElement('div');
    header.className = 'tut-header';
    const headerLeft = document.createElement('div');
    headerLeft.className = 'tut-header-left';
    const kicker = document.createElement('span');
    kicker.className = 'tut-kicker';
    kicker.textContent = '? HOW TO PLAY';
    const counter = document.createElement('span');
    counter.className = 'tut-counter';
    counter.textContent = `${this.pageIndex + 1} / ${TUTORIAL_PAGES.length}`;
    headerLeft.append(kicker, counter);
    header.appendChild(headerLeft);
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'tut-close-btn';
    closeBtn.setAttribute('aria-label', 'Close Tutorial');
    closeBtn.textContent = '✕';
    closeBtn.addEventListener('click', () => this.close());
    header.appendChild(closeBtn);
    card.appendChild(header);

    // Body
    const body = document.createElement('div');
    body.className = 'tut-body';

    const titleEl = document.createElement('div');
    titleEl.className = 'tut-page-title';
    titleEl.textContent = page.title;
    body.appendChild(titleEl);

    const diagram = document.createElement('div');
    diagram.className = 'tut-diagram';

    this.snapshotDpr = Math.min(3, Math.max(2, window.devicePixelRatio || 2));
    const snapCanvas = document.createElement('canvas');
    snapCanvas.className = 'tut-snapshot-canvas';
    snapCanvas.width = Math.round(SNAPSHOT_WIDTH * this.snapshotDpr);
    snapCanvas.height = Math.round(SNAPSHOT_HEIGHT * this.snapshotDpr);
    snapCanvas.setAttribute('aria-hidden', 'true');
    const snapCtx = snapCanvas.getContext('2d', { alpha: false });
    this.snapshotCtx = snapCtx;

    const caption = document.createElement('div');
    caption.className = 'tut-demo-caption';
    caption.textContent = 'TABLE 1 · LIVE DEMO';

    diagram.appendChild(snapCanvas);
    diagram.appendChild(caption);
    body.appendChild(diagram);

    // Draw initial frame synchronously so there is zero blank flash on page change
    this.drawSnapshotFrame(performance.now());

    const tips = document.createElement('div');
    tips.className = 'tut-tips';
    for (const tip of page.tips) {
      const box = document.createElement('div');
      box.className = 'tut-tip';
      box.style.setProperty('--tip-accent', tip.accent);
      const head = document.createElement('div');
      head.className = 'tut-tip-head';
      head.textContent = tip.head;
      const text = document.createElement('div');
      text.className = 'tut-tip-text';
      text.textContent = tip.text;
      box.append(head, text);
      tips.appendChild(box);
    }
    body.appendChild(tips);
    card.appendChild(body);

    // Dots
    const dots = document.createElement('div');
    dots.className = 'tut-dots';
    TUTORIAL_PAGES.forEach((p, idx) => {
      const dot = document.createElement('button');
      dot.type = 'button';
      dot.className = `tut-dot${idx === this.pageIndex ? ' active' : ''}`;
      dot.setAttribute('aria-label', `Tutorial page ${idx + 1}: ${p.title}`);
      dot.addEventListener('click', () => this.setPage(idx));
      dots.appendChild(dot);
    });
    card.appendChild(dots);

    // Footer Navigation
    const footer = document.createElement('div');
    footer.className = 'tut-footer';

    const prevBtn = document.createElement('button');
    prevBtn.type = 'button';
    prevBtn.className = 'tut-nav-btn prev';
    prevBtn.disabled = isFirst;
    prevBtn.textContent = '◂ PREV';
    prevBtn.addEventListener('click', () => this.stepPage(-1));

    const nextBtn = document.createElement('button');
    nextBtn.type = 'button';
    nextBtn.className = 'tut-nav-btn next';
    nextBtn.textContent = isLast ? 'GOT IT!' : 'NEXT ▸';
    nextBtn.addEventListener('click', () => {
      if (isLast) {
        this.audio.unlock();
        this.audio.playMenuTick();
        this.close();
      } else {
        this.stepPage(1);
      }
    });

    footer.appendChild(prevBtn);
    footer.appendChild(nextBtn);
    card.appendChild(footer);

    backdrop.appendChild(card);
    this.root.appendChild(backdrop);
  }
}
