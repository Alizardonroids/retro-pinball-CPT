import type { RetroAudio } from '../audio/RetroAudio';
import { APP_VERSION, CANVAS_HEIGHT, CANVAS_WIDTH } from '../config/constants';
import { hasUnseenReleaseNotes } from '../config/releaseNotes';
import { TABLE_CATALOG } from '../config/tables';
import type { HudSettings } from '../game/types';
import { TitleAttractRenderer } from '../render/TitleAttractRenderer';

export function formatSplashLiveTag(
  catalog: readonly { readonly status: 'playable' | 'coming_soon' }[] = TABLE_CATALOG,
): string {
  const playableCount = catalog.filter((t) => t.status === 'playable').length;
  const soonCount = catalog.length - playableCount;
  const tableWord = playableCount === 1 ? 'TABLE' : 'TABLES';
  if (soonCount > 0) {
    return `${playableCount} ${tableWord} LIVE · ${soonCount} COMING SOON`;
  }
  return `ALL ${playableCount} ${tableWord} LIVE`;
}

const ELEM_SHORT_LABEL: Record<string, string> = {
  table1: 'HUNT',
  table2: 'PENT',
  table3: 'IR',
  table4: 'MOCK',
  table5: 'OT',
};

/**
 * Full-screen animated 5-Element Title Screen shown on launch ahead of the
 * Table Selector Hub. Renders the 5-element Canvas attract scene behind a bold
 * retro marquee, pulsing "TAP HERE TO START" CTA, Tutorial button, and Mute toggle.
 */
export class SplashTitleModal {
  private readonly root: HTMLElement;
  private readonly audio: RetroAudio;
  private readonly settings: HudSettings;
  private readonly onStart: () => void;
  private readonly onOpenTutorial: () => void;
  private readonly onToggleMute: () => void | Promise<void>;
  private readonly onOpenChangelog?: () => void;
  private readonly renderer = new TitleAttractRenderer();

  private isOpen = false;
  private isTransitioning = false;
  private rafId: number | null = null;
  private transitionTimer: ReturnType<typeof setTimeout> | null = null;
  private lastFrameMs = 0;

  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private dpr = 2;
  private muteBtn: HTMLButtonElement | null = null;
  private updatesBtn: HTMLButtonElement | null = null;
  private verBtn: HTMLButtonElement | null = null;
  private nowPlayingEl: HTMLDivElement | null = null;
  private lastNowPlayingKey = '';
  private lastUnlockedState: boolean | null = null;
  private unlockingViaMuteBtn = false;

  private readonly onRootPointerDown = (e: Event): void => {
    e.stopPropagation();
  };

  private readonly onRootClick = (e: MouseEvent): void => {
    e.stopPropagation();
    const target = e.target as HTMLElement | null;
    if (target?.closest('.splash-utility-bar, .splash-ver-pill')) return;
    this.handleStart();
  };

  constructor(
    root: HTMLElement,
    audio: RetroAudio,
    settings: HudSettings,
    onStart: () => void,
    onOpenTutorial: () => void,
    onToggleMute: () => void | Promise<void>,
    onOpenChangelog?: () => void,
  ) {
    this.root = root;
    this.audio = audio;
    this.settings = settings;
    this.onStart = onStart;
    this.onOpenTutorial = onOpenTutorial;
    this.onToggleMute = onToggleMute;
    this.onOpenChangelog = onOpenChangelog;

    this.root.addEventListener('pointerdown', this.onRootPointerDown);
    this.root.addEventListener('click', this.onRootClick);
  }

  getIsOpen(): boolean {
    return this.isOpen;
  }

  open(): void {
    this.clearTimers();
    if (!this.isOpen) {
      window.addEventListener('keydown', this.onKeyDown);
    }
    this.isOpen = true;
    this.isTransitioning = false;
    this.renderer.reset();
    this.root.classList.remove('hidden', 'starting');
    this.lastUnlockedState = null;
    this.lastNowPlayingKey = '';
    this.unlockingViaMuteBtn = false;
    this.buildDom();
    this.syncChangelogEmblem();
    this.syncMuteState();
    this.syncNowPlaying();
    this.lastFrameMs = performance.now();
    this.rafId = window.requestAnimationFrame(this.tick);
  }

  close(): void {
    this.clearTimers();
    if (!this.isOpen) return;
    this.isOpen = false;
    window.removeEventListener('keydown', this.onKeyDown);
    this.isTransitioning = false;
    this.root.classList.remove('starting');
    this.root.classList.add('hidden');
    this.root.replaceChildren();
    this.canvas = null;
    this.ctx = null;
    this.muteBtn = null;
    this.updatesBtn = null;
    this.verBtn = null;
    this.nowPlayingEl = null;
  }

  destroy(): void {
    this.close();
    this.root.removeEventListener('pointerdown', this.onRootPointerDown);
    this.root.removeEventListener('click', this.onRootClick);
  }

  syncChangelogEmblem(): void {
    const unseen = hasUnseenReleaseNotes(APP_VERSION);
    this.updatesBtn?.classList.toggle('has-new', unseen);
    this.verBtn?.classList.toggle('has-new', unseen);
  }

  syncMuteState(): void {
    if (!this.muteBtn) return;
    const muted = this.settings.muted || this.audio.isMuted();
    const unlocked = this.audio.isAudioUnlocked();
    const needsUnlock = !muted && !unlocked;
    this.lastUnlockedState = unlocked;

    if (needsUnlock) {
      this.muteBtn.textContent = '🎵 MUSIC';
    } else {
      this.muteBtn.textContent = muted ? '🔇 MUTED' : '🔊 SOUND';
    }
    this.muteBtn.classList.toggle('muted', muted);
    this.muteBtn.classList.toggle('needs-unlock', needsUnlock);
    this.muteBtn.setAttribute('aria-pressed', String(muted));
    this.syncNowPlaying();
  }

  private syncNowPlaying(): void {
    if (!this.nowPlayingEl) return;
    const muted = this.settings.muted || this.audio.isMuted();
    const unlocked = this.audio.isAudioUnlocked();
    const np = this.audio.getTitleMedleyNowPlaying();
    const key = `${muted ? 'M' : unlocked ? 'P' : 'U'}:${np.tableId}:${np.trackName}`;
    if (key === this.lastNowPlayingKey) return;
    this.lastNowPlayingKey = key;

    this.nowPlayingEl.classList.toggle('muted', muted);
    this.nowPlayingEl.classList.toggle('awaiting', !muted && !unlocked);
    this.nowPlayingEl.style.setProperty('--np-accent', muted ? '#e05347' : np.accent);
    if (muted) {
      this.nowPlayingEl.textContent = '♪ MUSIC MUTED';
    } else if (!unlocked) {
      this.nowPlayingEl.textContent = '♪ TAP FOR MUSIC — 5-TABLE LO-FI SYNTH MEDLEY';
    } else {
      this.nowPlayingEl.textContent = `♪ ${np.tableLabel} · ${np.trackName}`;
    }
  }

  private clearTimers(): void {
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.transitionTimer !== null) {
      clearTimeout(this.transitionTimer);
      this.transitionTimer = null;
    }
  }

  private buildDom(): void {
    this.root.replaceChildren();

    this.dpr = Math.min(3, Math.max(2, window.devicePixelRatio || 2));
    const canvas = document.createElement('canvas');
    canvas.className = 'splash-canvas';
    canvas.width = Math.round(CANVAS_WIDTH * this.dpr);
    canvas.height = Math.round(CANVAS_HEIGHT * this.dpr);
    canvas.setAttribute('aria-hidden', 'true');
    const ctx = canvas.getContext('2d', { alpha: false });
    if (ctx) {
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
    }
    this.canvas = canvas;
    this.ctx = ctx;

    const ui = document.createElement('div');
    ui.className = 'splash-ui';

    // Top Retro Arcade Marquee
    const marquee = document.createElement('div');
    marquee.className = 'splash-marquee';

    const tagRow = document.createElement('div');
    tagRow.className = 'splash-tag-row';
    const liveTag = document.createElement('span');
    liveTag.className = 'splash-live-tag';
    liveTag.textContent = formatSplashLiveTag(TABLE_CATALOG);

    const verBtn = document.createElement('button');
    verBtn.type = 'button';
    verBtn.className = 'splash-ver-pill';
    verBtn.setAttribute('aria-label', "View What's New Changelog");
    verBtn.appendChild(document.createTextNode(`★ v${APP_VERSION}`));
    const verDot = document.createElement('span');
    verDot.className = 'changelog-new-dot';
    verDot.setAttribute('aria-hidden', 'true');
    verBtn.appendChild(verDot);
    verBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
    verBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.openChangelog();
    });
    this.verBtn = verBtn;
    tagRow.append(liveTag, verBtn);

    const logoMain = document.createElement('div');
    logoMain.className = 'splash-logo-main';
    logoMain.textContent = 'CPT Pinball';

    const logoSub = document.createElement('div');
    logoSub.className = 'splash-logo-sub';
    logoSub.textContent = '★ 16-BIT CYBER OPS ★';

    const elemStrip = document.createElement('div');
    elemStrip.className = 'splash-elem-strip';
    for (const t of TABLE_CATALOG) {
      const label = ELEM_SHORT_LABEL[t.id] ?? t.id.toUpperCase();
      const pill = document.createElement('span');
      pill.className = `splash-elem-pill${t.status === 'playable' ? ' live' : ' soon'}`;
      pill.style.setProperty('--pill-accent', t.accentColor);
      const dot = document.createElement('span');
      dot.className = 'splash-elem-dot';
      pill.append(dot, document.createTextNode(label));
      elemStrip.appendChild(pill);
    }

    marquee.append(tagRow, logoMain, logoSub, elemStrip);

    // Bottom CTA + Utility Bar
    const footerZone = document.createElement('div');
    footerZone.className = 'splash-footer-zone';

    const startBtn = document.createElement('button');
    startBtn.type = 'button';
    startBtn.className = 'splash-cta-btn';
    const ctaMain = document.createElement('span');
    ctaMain.className = 'splash-cta-main';
    ctaMain.textContent = '▶ TAP HERE TO START';
    const ctaSub = document.createElement('span');
    ctaSub.className = 'splash-cta-sub';
    ctaSub.textContent = 'TAP ANYWHERE OR PRESS ENTER';
    startBtn.append(ctaMain, ctaSub);

    const nowPlayingEl = document.createElement('div');
    nowPlayingEl.className = 'splash-now-playing';
    nowPlayingEl.setAttribute('aria-live', 'polite');
    this.nowPlayingEl = nowPlayingEl;

    const utilityBar = document.createElement('div');
    utilityBar.className = 'splash-utility-bar';
    utilityBar.addEventListener('pointerdown', (e) => e.stopPropagation());
    utilityBar.addEventListener('click', (e) => e.stopPropagation());

    const tutorialBtn = document.createElement('button');
    tutorialBtn.type = 'button';
    tutorialBtn.className = 'splash-util-btn tutorial';
    tutorialBtn.textContent = '? TUTORIAL';
    tutorialBtn.addEventListener('click', () => this.openTutorial());

    const updatesBtn = document.createElement('button');
    updatesBtn.type = 'button';
    updatesBtn.className = 'splash-util-btn updates';
    updatesBtn.appendChild(document.createTextNode('★ UPDATES'));
    const updDot = document.createElement('span');
    updDot.className = 'changelog-new-dot';
    updDot.setAttribute('aria-hidden', 'true');
    updatesBtn.appendChild(updDot);
    updatesBtn.addEventListener('click', () => this.openChangelog());
    this.updatesBtn = updatesBtn;

    const muteBtn = document.createElement('button');
    muteBtn.type = 'button';
    muteBtn.className = 'splash-util-btn mute';
    muteBtn.addEventListener('pointerdown', () => {
      if (!this.lastUnlockedState) {
        this.unlockingViaMuteBtn = true;
      }
    });
    muteBtn.addEventListener('click', () => this.toggleMute());
    this.muteBtn = muteBtn;

    utilityBar.appendChild(tutorialBtn);
    utilityBar.appendChild(updatesBtn);
    utilityBar.appendChild(muteBtn);

    footerZone.appendChild(startBtn);
    footerZone.appendChild(nowPlayingEl);
    footerZone.appendChild(utilityBar);

    ui.appendChild(marquee);
    ui.appendChild(footerZone);

    this.root.appendChild(canvas);
    this.root.appendChild(ui);
  }

  private tick = (nowMs: number): void => {
    if (!this.isOpen) return;
    const rawDelta = nowMs - this.lastFrameMs;
    this.lastFrameMs = nowMs;
    const dtMs = Math.min(50, Math.max(0, rawDelta));

    if (this.audio.isAudioUnlocked() !== this.lastUnlockedState) {
      this.syncMuteState();
    } else {
      this.syncNowPlaying();
    }

    if (this.ctx && this.canvas) {
      this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      this.ctx.imageSmoothingEnabled = true;
      this.ctx.lineJoin = 'round';
      this.ctx.lineCap = 'round';
      this.renderer.render(this.ctx, nowMs, dtMs, this.settings.crtScanlines);
    }

    this.rafId = window.requestAnimationFrame(this.tick);
  };

  private handleStart(): void {
    if (!this.isOpen || this.isTransitioning) return;
    this.isTransitioning = true;
    this.audio.unlock();
    this.audio.playGameStart();
    this.renderer.triggerStartBurst();
    this.root.classList.add('starting');

    this.transitionTimer = setTimeout(() => {
      this.close();
      this.onStart();
    }, 180);
  }

  private openTutorial(): void {
    if (!this.isOpen || this.isTransitioning) return;
    this.audio.unlock();
    this.audio.playMenuTick();
    this.onOpenTutorial();
  }

  private openChangelog(): void {
    if (!this.isOpen || this.isTransitioning) return;
    this.audio.unlock();
    this.audio.playMenuTick();
    this.onOpenChangelog?.();
  }

  private toggleMute(): void {
    if (!this.isOpen || this.isTransitioning) return;
    const muted = this.settings.muted || this.audio.isMuted();
    const wasUnlocked = this.audio.isAudioUnlocked();
    const sameGestureUnlock =
      this.unlockingViaMuteBtn || performance.now() - this.audio.getUnlockedAtMs() < 50;
    this.unlockingViaMuteBtn = false;
    this.audio.unlock();
    this.audio.startTitleMusic();
    if (!muted && (!wasUnlocked || sameGestureUnlock)) {
      // First tap unlocks Web Audio cleanly on Splash without muting or leaving Splash
      this.syncMuteState();
      return;
    }
    void Promise.resolve(this.onToggleMute())
      .then(() => {
        this.syncMuteState();
      })
      .catch(() => {});
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    if (!this.isOpen || this.isTransitioning) return;
    if (document.querySelector('#tutorial-root:not(.hidden), #changelog-root:not(.hidden)')) return;

    if (e.code === 'Enter' || e.code === 'Space') {
      e.preventDefault();
      this.handleStart();
    } else if (e.code === 'KeyH' || e.code === 'Slash') {
      e.preventDefault();
      this.openTutorial();
    } else if (e.code === 'KeyU') {
      e.preventDefault();
      this.openChangelog();
    } else if (e.code === 'KeyM') {
      e.preventDefault();
      this.toggleMute();
    }
  };
}
