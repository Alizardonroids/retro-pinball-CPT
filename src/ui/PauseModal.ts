import { APP_VERSION } from '../config/constants';
import { getOtIcsSiteSpec } from '../config/cptConfig';
import { TABLE_CATALOG, type TableSlotId } from '../config/tables';
import {
  TABLE3_MUSIC_TRACK_CATALOG,
  type Table3MusicTrackId,
} from '../audio/Table3AudioTracks';
import { TABLE2_AUDIO_TRACKS, type Table2AudioTrackId } from '../audio/Table2AudioTracks';
import { TABLE4_MUSIC_TRACK_CATALOG, type Table4MusicTrackId } from '../audio/Table4AudioTracks';
import { TABLE5_MUSIC_TRACK_CATALOG, type Table5MusicTrackId } from '../audio/Table5AudioTracks';
import type { RetroAudio, SfxCategory } from '../audio/RetroAudio';
import type { GameState } from '../game/GameState';
import type { Table1Engine } from '../game/tables/Table1Engine';
import { MUSIC_TRACK_CATALOG } from '../game/ItemShopStore';
import { CREW_SYNC_SPRITE_URLS, normalizeCrewSyncTierId } from '../render/CrewSyncBallSprites';
import { haptics } from '../input/HapticsManager';
import { requiresIosMotionPermission } from '../input/InputManager';
import type { HudSettings, MusicTrackId } from '../game/types';
import { getThreatIntelCaptureSummary } from './AchievementsModal';

export type PauseSettingAction = 'mute' | 'crt' | 'motion' | 'haptics';

export class PauseModal {
  private readonly root: HTMLElement;
  private readonly engine: Table1Engine;
  private readonly state: GameState;
  private readonly audio: RetroAudio;
  private readonly settings: HudSettings;
  private readonly onToggleSetting: (id: PauseSettingAction) => void | Promise<void>;
  private readonly onOpenCompendium?: () => void;
  private readonly onReturnToTitle?: () => void;
  private readonly onOpenAchievements?: () => void;
  private readonly onOpenTutorial?: () => void;
  private onOpenToolset?: () => void;
  private onOpenIntelDrill?: () => void;

  setOnOpenToolset(cb: () => void): void {
    this.onOpenToolset = cb;
  }

  setOnOpenIntelDrill(cb: () => void): void {
    this.onOpenIntelDrill = cb;
  }

  private isOpen = false;
  private activeView: 'main' | 'options' | 'sound' = 'main';
  private soundReturnView: 'main' | 'options' = 'main';
  private standaloneSoundBack: (() => void) | null = null;
  private soundPreviewTableId: TableSlotId | null = null;

  private readonly onRootPointerDown = (e: PointerEvent): void => {
    e.stopPropagation();
    if (e.target === this.root) {
      if (this.standaloneSoundBack) {
        this.closeStandaloneSound();
      } else {
        this.resume();
      }
    }
  };

  constructor(
    root: HTMLElement,
    engine: Table1Engine,
    state: GameState,
    audio: RetroAudio,
    settings: HudSettings,
    onToggleSetting: (id: PauseSettingAction) => void | Promise<void>,
    onOpenCompendium?: () => void,
    onReturnToTitle?: () => void,
    onOpenAchievements?: () => void,
    onOpenTutorial?: () => void,
  ) {
    this.root = root;
    this.engine = engine;
    this.state = state;
    this.audio = audio;
    this.settings = settings;
    this.onToggleSetting = onToggleSetting;
    this.onOpenCompendium = onOpenCompendium;
    this.onReturnToTitle = onReturnToTitle;
    this.onOpenAchievements = onOpenAchievements;
    this.onOpenTutorial = onOpenTutorial;

    // Prevent clicks/touches inside the pause menu from reaching the canvas underneath;
    // tapping the dimmed backdrop outside the card resumes cleanly
    this.root.addEventListener('pointerdown', this.onRootPointerDown);
  }

  getIsOpen(): boolean {
    return this.isOpen;
  }

  refreshIfOpen(): void {
    if (this.isOpen) {
      this.render();
    }
  }

  toggle(): void {
    if (this.isOpen) {
      this.resume();
    } else {
      this.open();
    }
  }

  open(): void {
    if (this.isOpen || this.state.phase === 'ITEM_SHOP') return;
    if (!this.state.pauseGame()) return;
    this.engine.releaseAllFlippers();
    this.audio.setCatchMusicPaused(true);
    this.isOpen = true;
    this.activeView = 'main';
    this.soundReturnView = 'main';
    this.standaloneSoundBack = null;
    this.soundPreviewTableId = null;
    this.root.classList.remove('hidden');
    this.render();
  }

  resume(): void {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.activeView = 'main';
    this.soundReturnView = 'main';
    this.standaloneSoundBack = null;
    this.soundPreviewTableId = null;
    this.audio.setCatchMusicPaused(false);
    this.root.classList.add('hidden');
    this.root.replaceChildren();
    this.state.resumeGame();
  }

  isStandaloneSoundOpen(): boolean {
    return this.isOpen && this.standaloneSoundBack !== null;
  }

  closeStandaloneSound(): boolean {
    if (!this.isOpen || !this.standaloneSoundBack) return false;
    const cb = this.standaloneSoundBack;
    this.isOpen = false;
    this.standaloneSoundBack = null;
    this.soundPreviewTableId = null;
    this.root.classList.add('hidden');
    this.root.replaceChildren();
    cb();
    return true;
  }

  openSoundFromTitle(onBack: () => void, tableId?: TableSlotId): void {
    this.isOpen = true;
    this.activeView = 'sound';
    this.standaloneSoundBack = onBack;
    this.soundPreviewTableId = tableId ?? null;
    this.root.classList.remove('hidden');
    this.render();
  }

  forceClose(): void {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.activeView = 'main';
    this.soundReturnView = 'main';
    this.standaloneSoundBack = null;
    this.soundPreviewTableId = null;
    this.audio.setCatchMusicPaused(false);
    this.root.classList.add('hidden');
    this.root.replaceChildren();
  }

  destroy(): void {
    this.forceClose();
    this.root.removeEventListener('pointerdown', this.onRootPointerDown);
  }

  private handleRestart(): void {
    this.forceClose();
    this.engine.restartGame();
  }

  private render(): void {
    if (!this.isOpen) return;

    if (this.activeView === 'options') {
      this.renderOptionsSubmenu();
      return;
    }

    if (this.activeView === 'sound') {
      this.renderSoundSubmenu();
      return;
    }

    const ballTheme = this.state.getBallColorTheme();
    const speedScale = this.state.getBallSpeedScale().toFixed(2);
    const credits = this.state.shopStore.getBalance();
    const totalMult = this.state.getTotalMultiplier();
    const tableSpec =
      TABLE_CATALOG.find((t) => t.id === this.state.activeTableId) ?? TABLE_CATALOG[0];

    this.root.replaceChildren();

    const card = document.createElement('div');
    card.className = 'pause-card';

    // Header with retro Pinball icon (pinned at top)
    const header = document.createElement('div');
    header.className = 'pause-header';

    const titleWrap = document.createElement('div');
    titleWrap.className = 'pause-title-wrap';
    const ballIcon = document.createElement('img');
    ballIcon.className = 'pause-pinball-icon';
    ballIcon.src = CREW_SYNC_SPRITE_URLS[normalizeCrewSyncTierId(ballTheme.id)];
    ballIcon.alt = '';
    ballIcon.setAttribute('aria-hidden', 'true');
    const pauseTitle = document.createElement('span');
    pauseTitle.className = 'pause-title';
    pauseTitle.textContent = 'PAUSED';
    titleWrap.append(ballIcon, pauseTitle);

    const stagePill = document.createElement('div');
    stagePill.className = 'pause-stage-pill';
    stagePill.textContent = `BALL ${this.state.ballNumber}/${this.state.ballsTotal} · ${ballTheme.name}`;

    header.appendChild(titleWrap);
    header.appendChild(stagePill);
    card.appendChild(header);

    // Scrollable middle body so every option, challenge, and daily goal is reachable on mobile
    const body = document.createElement('div');
    body.className = 'pause-body';

    // Quick run summary strip
    const stats = document.createElement('div');
    stats.className = 'pause-stats';
    const statItems = [
      { label: 'SCORE', value: String(this.state.score).padStart(7, '0') },
      { label: 'CREDITS', value: `${credits} CR ` },
      { label: 'MULT', value: `${totalMult}X` },
      { label: 'SPEED', value: `${speedScale}X` },
    ];
    for (const item of statItems) {
      const box = document.createElement('div');
      box.className = 'pause-stat-box';
      const lbl = document.createElement('div');
      lbl.className = 'pause-stat-label';
      lbl.textContent = item.label;
      const val = document.createElement('div');
      val.className = 'pause-stat-value';
      val.textContent = item.value;
      box.appendChild(lbl);
      box.appendChild(val);
      stats.appendChild(box);
    }
    body.appendChild(stats);

    // Live CPT Mission Phases & Sub-Tasks checklist (PREP 7, EXEC 5, POST-MISSION 4)
    const queue = this.state.mission.getQueue();
    const mState = this.state.mission.getState();
    const counts = this.state.mission.getPhaseCounts();
    const siteTag =
      tableSpec.id === 'table5' ? ` · ${getOtIcsSiteSpec(mState.otSiteId).hudTag}` : '';

    const chBox = document.createElement('div');
    chBox.className = 'pause-challenges-box pause-mission-box';
    const chHead = document.createElement('div');
    chHead.className = 'pause-challenges-head';
    const chHeadLeft = document.createElement('span');
    chHeadLeft.textContent = `${tableSpec.title}${siteTag} MISSION`;
    const chHeadRight = document.createElement('span');
    chHeadRight.className =
      counts.totalDone >= queue.length ? 'pause-emblem-won' : 'pause-emblem-goal';
    chHeadRight.textContent = `${counts.totalDone}/${queue.length} DONE`;
    chHead.append(chHeadLeft, chHeadRight);
    chBox.appendChild(chHead);

    const phases: {
      id: 'PREP' | 'EXEC' | 'POST_MISSION';
      label: string;
      done: number;
      total: number;
    }[] = [
      { id: 'PREP', label: 'PREP', done: counts.prepDone, total: 7 },
      { id: 'EXEC', label: 'EXEC', done: counts.execDone, total: 5 },
      { id: 'POST_MISSION', label: 'POST-MISSION', done: counts.postDone, total: 4 },
    ];

    const chList = document.createElement('div');
    chList.className = 'pause-challenges-list pause-mission-list';

    for (const phase of phases) {
      const pHead = document.createElement('div');
      pHead.className = `pause-phase-head${phase.done >= phase.total ? ' done' : mState.phase === phase.id ? ' active' : ''}`;
      const pLbl = document.createElement('span');
      pLbl.textContent = phase.label;
      const pCnt = document.createElement('span');
      pCnt.textContent = `${phase.done}/${phase.total}`;
      pHead.append(pLbl, pCnt);
      chList.appendChild(pHead);

      queue.forEach((step, idx) => {
        if (step.phase !== phase.id) return;
        const isDone = mState.completedStepIds.includes(step.id);
        const isCurrent = mState.phase !== 'COMPLETE' && mState.objectiveIndex === idx;
        const isMissed = !isDone && idx < mState.objectiveIndex;

        const row = document.createElement('div');
        row.className = `pause-challenge-row pause-mission-row${
          isDone ? ' done' : isCurrent ? ' active' : isMissed ? ' missed' : ''
        }`;

        const left = document.createElement('span');
        left.className = 'pause-mission-label';
        const prefix = isDone ? '☑' : isCurrent ? '▶' : isMissed ? '✕' : '☐';
        left.textContent = `${prefix} ${step.shortLabel}`;

        const right = document.createElement('span');
        right.className = 'pause-mission-status';
        if (isDone) {
          right.textContent = 'DONE';
        } else if (isCurrent) {
          const timerTxt =
            step.phase === 'POST_MISSION' && mState.postStageRemainingMs > 0
              ? ` · ${Math.ceil(mState.postStageRemainingMs / 1000)}s`
              : '';
          right.textContent = `${mState.objectiveProgress}/${step.requiredHits}${timerTxt}`;
        } else if (isMissed) {
          right.textContent = 'MISSED';
        } else {
          right.textContent =
            step.mitreCode ?? (step.phase === 'POST_MISSION' ? 'TIMED' : `${step.requiredHits} HITS`);
        }

        row.append(left, right);
        chList.appendChild(row);
      });
    }
    chBox.appendChild(chList);

    // Daily Pinball Challenge row inside Pause menu
    const daily = this.state.dailyChallengeStore.getStatus();
    const dailyRow = document.createElement('div');
    dailyRow.className = `pause-challenge-row pause-challenge-row-daily${daily.completed ? ' done' : ''}`;
    const dailyRight = daily.completed
      ? `DONE (+CR ${daily.rewardCredits})`
      : `${daily.progress.toLocaleString('en-US')}/${daily.spec.target.toLocaleString('en-US')} · +CR ${daily.rewardCredits}`;
    const dailyLeftSpan = document.createElement('span');
    dailyLeftSpan.textContent = `${daily.completed ? '☑' : '★'} DAILY: ${daily.spec.title}`;
    const dailyRightSpan = document.createElement('span');
    dailyRightSpan.textContent = dailyRight;
    dailyRow.append(dailyLeftSpan, dailyRightSpan);
    chBox.appendChild(dailyRow);

    body.appendChild(chBox);

    // Hint text + live build version emblem
    const hint = document.createElement('div');
    hint.className = 'pause-hint';
    hint.textContent = `TAP MENU OR ESC / P TO RESUME · v${APP_VERSION}`;
    body.appendChild(hint);

    card.appendChild(body);

    // Action buttons (pinned at bottom)
    const footer = document.createElement('div');
    footer.className = 'pause-footer';

    const resumeBtn = document.createElement('button');
    resumeBtn.type = 'button';
    resumeBtn.className = 'pause-primary-btn';
    resumeBtn.textContent = 'RESUME GAME';
    resumeBtn.addEventListener('click', () => {
      haptics.triggerGesture('light');
      this.resume();
    });

    const achSummary = this.state.achievementStore.getSummary();
    const dexBtn = document.createElement('button');
    dexBtn.type = 'button';
    dexBtn.className = 'pause-dex-btn';
    dexBtn.textContent = `MISSION LOG (${achSummary.unlockedCount}/${achSummary.totalCount})`;
    dexBtn.addEventListener('click', () => {
      this.resume();
      this.onOpenCompendium?.();
    });

    const cap = getThreatIntelCaptureSummary(this.state);
    const achBtn = document.createElement('button');
    achBtn.type = 'button';
    achBtn.className = 'pause-dex-btn';
    achBtn.textContent = `★ THREAT INTEL (${cap.caught}/${cap.total})`;
    achBtn.addEventListener('click', () => {
      this.onOpenAchievements?.();
    });

    const quickRow = document.createElement('div');
    quickRow.className = 'pause-footer-row';
    quickRow.appendChild(dexBtn);
    if (this.onOpenAchievements) {
      quickRow.appendChild(achBtn);
    } else {
      dexBtn.classList.add('pause-grid-span-full');
    }

    const utilityRow = document.createElement('div');
    utilityRow.className = 'pause-footer-row';

    const optionsBtn = document.createElement('button');
    optionsBtn.type = 'button';
    optionsBtn.className = 'pause-secondary-btn';
    optionsBtn.textContent = '⚙ OPTIONS ▸';
    optionsBtn.addEventListener('click', () => {
      haptics.triggerGesture('light');
      this.activeView = 'options';
      this.render();
    });
    utilityRow.appendChild(optionsBtn);

    if (this.onOpenToolset) {
      const rackBtn = document.createElement('button');
      rackBtn.type = 'button';
      rackBtn.className = 'pause-secondary-btn';
      rackBtn.textContent = `⚙ TOOLSET (${this.state.toolsetStore.getEquippedCount()}/${this.state.toolsetStore.getMaxEquippedPerks()})`;
      rackBtn.addEventListener('click', () => {
        this.onOpenToolset?.();
      });
      utilityRow.appendChild(rackBtn);
    } else {
      optionsBtn.classList.add('pause-grid-span-full');
    }

    const restartBtn = document.createElement('button');
    restartBtn.type = 'button';
    restartBtn.className = 'pause-secondary-btn';
    restartBtn.textContent = 'RESTART MISSION';
    restartBtn.addEventListener('click', () => this.handleRestart());

    footer.appendChild(resumeBtn);
    footer.appendChild(quickRow);
    footer.appendChild(utilityRow);
    footer.appendChild(restartBtn);

    if (this.onReturnToTitle) {
      const titleBtn = document.createElement('button');
      titleBtn.type = 'button';
      titleBtn.className = 'pause-secondary-btn pause-title-return-btn';
      titleBtn.textContent = '◂ RETURN TO TITLE';
      titleBtn.addEventListener('click', () => {
        this.resume();
        this.onReturnToTitle?.();
      });
      footer.appendChild(titleBtn);
    }

    card.appendChild(footer);

    this.root.appendChild(card);
  }

  private renderOptionsSubmenu(): void {
    const ballTheme = this.state.getBallColorTheme();
    const tableSpec =
      TABLE_CATALOG.find((t) => t.id === this.state.activeTableId) ?? TABLE_CATALOG[0];

    this.root.replaceChildren();

    const card = document.createElement('div');
    card.className = 'pause-card';

    // Header
    const header = document.createElement('div');
    header.className = 'pause-header';

    const titleWrap = document.createElement('div');
    titleWrap.className = 'pause-title-wrap';
    const ballIcon = document.createElement('img');
    ballIcon.className = 'pause-pinball-icon';
    ballIcon.src = CREW_SYNC_SPRITE_URLS[normalizeCrewSyncTierId(ballTheme.id)];
    ballIcon.alt = '';
    ballIcon.setAttribute('aria-hidden', 'true');
    const optionsTitle = document.createElement('span');
    optionsTitle.className = 'pause-title';
    optionsTitle.textContent = 'OPTIONS';
    titleWrap.append(ballIcon, optionsTitle);

    const backToMain = (): void => {
      haptics.triggerGesture('light');
      this.activeView = 'main';
      this.render();
    };

    const backPill = document.createElement('button');
    backPill.type = 'button';
    backPill.className = 'pause-toggle-btn';
    backPill.textContent = '◂ BACK';
    backPill.addEventListener('click', backToMain);

    header.appendChild(titleWrap);
    header.appendChild(backPill);
    card.appendChild(header);

    const body = document.createElement('div');
    body.className = 'pause-body';

    const settingsWrap = document.createElement('div');
    settingsWrap.className = 'pause-settings';

    const sectionTitle = document.createElement('div');
    sectionTitle.className = 'pause-section-title';
    sectionTitle.textContent = `${tableSpec.title} OPTIONS`;
    settingsWrap.appendChild(sectionTitle);

    const needsIosTap = !this.settings.motionNudgeEnabled && requiresIosMotionPermission();
    const rows: {
      id: PauseSettingAction;
      label: string;
      value: string;
      active: boolean;
      disabled?: boolean;
    }[] = [
      {
        id: 'crt',
        label: 'CRT SCANLINES',
        value: this.settings.crtScanlines ? 'ON' : 'OFF',
        active: this.settings.crtScanlines,
      },
      {
        id: 'motion',
        label: 'SHAKE NUDGE',
        value: this.settings.motionNudgeEnabled
          ? 'ON'
          : needsIosTap
            ? 'TAP TO ENABLE'
            : 'OFF',
        active: this.settings.motionNudgeEnabled,
      },
      {
        id: 'haptics',
        label: 'HAPTICS',
        value: this.settings.hapticsEnabled ? 'ON' : 'OFF',
        active: this.settings.hapticsEnabled,
      },
    ];

    for (const r of rows) {
      const row = document.createElement('div');
      row.className = 'pause-setting-row';

      const lbl = document.createElement('span');
      lbl.className = 'pause-setting-label';
      lbl.textContent = r.label;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `pause-toggle-btn${r.active ? ' active' : ''}`;
      btn.textContent = r.value;
      if (r.disabled) {
        btn.disabled = true;
      } else {
        btn.addEventListener('click', () => {
          if (r.id !== 'haptics') {
            haptics.triggerGesture('light');
          }
          void Promise.resolve(this.onToggleSetting(r.id))
            .then(() => this.render())
            .catch(() => {});
        });
      }

      row.appendChild(lbl);
      if (r.id === 'haptics') {
        haptics.mountForTesting();
        const actions = document.createElement('div');
        actions.className = 'pause-haptic-actions';
        const testLabel = document.createElement('label');
        testLabel.htmlFor = 'rp-haptic-switch';
        testLabel.className = 'pause-toggle-btn pause-haptic-test-btn';
        testLabel.textContent = 'TEST';
        testLabel.setAttribute('aria-label', 'Test Haptic Feedback');
        testLabel.addEventListener('click', () => {
          haptics.triggerTestPulse();
        });
        actions.append(btn, testLabel);
        row.appendChild(actions);
      } else {
        row.appendChild(btn);
      }
      settingsWrap.appendChild(row);
    }

    // Difficulty (Normal / Easy Mode) row
    const diffRow = document.createElement('div');
    diffRow.className = 'pause-setting-row';
    const diffLbl = document.createElement('span');
    diffLbl.className = 'pause-setting-label';
    diffLbl.textContent = 'DIFFICULTY';
    const diffBtn = document.createElement('button');
    diffBtn.type = 'button';
    const isEasyActive = this.state.easyMode;
    const isEasyPref = this.state.easyModePreferred;
    diffBtn.className = `pause-toggle-btn${isEasyActive ? ' active' : ''}`;
    diffBtn.textContent = !isEasyActive
      ? 'NORMAL'
      : isEasyPref
        ? 'EASY'
        : 'NORMAL (NEXT)';
    diffBtn.addEventListener('click', () => {
      haptics.triggerGesture('light');
      if (!this.state.easyMode) {
        this.state.enableEasyModeMidRun();
        this.engine.syncHardwareMods();
      } else {
        this.state.setEasyModePreference(!this.state.easyModePreferred);
      }
      this.render();
    });
    diffRow.appendChild(diffLbl);
    diffRow.appendChild(diffBtn);
    settingsWrap.appendChild(diffRow);

    // In-Run Tactical Intel Checks toggle row
    const intelRow = document.createElement('div');
    intelRow.className = 'pause-setting-row';
    const intelLbl = document.createElement('span');
    intelLbl.className = 'pause-setting-label';
    intelLbl.textContent = 'INTEL CHECKS';
    const intelBtn = document.createElement('button');
    intelBtn.type = 'button';
    const intelOn = this.state.knowledgeStore.isInRunChecksEnabled();
    intelBtn.className = `pause-toggle-btn${intelOn ? ' active' : ''}`;
    intelBtn.textContent = intelOn ? 'ON' : 'OFF';
    intelBtn.addEventListener('click', () => {
      haptics.triggerGesture('light');
      this.state.knowledgeStore.setInRunChecksEnabled(!intelOn);
      this.render();
    });
    intelRow.append(intelLbl, intelBtn);
    settingsWrap.appendChild(intelRow);

    if (this.onOpenIntelDrill) {
      const drillRow = document.createElement('div');
      drillRow.className = 'pause-setting-row';
      const drillLbl = document.createElement('span');
      drillLbl.className = 'pause-setting-label';
      drillLbl.textContent = 'INTEL DRILL';
      const drillBtn = document.createElement('button');
      drillBtn.type = 'button';
      drillBtn.className = 'pause-toggle-btn active';
      drillBtn.textContent = 'PRACTICE ▸';
      drillBtn.addEventListener('click', () => {
        this.audio.unlock();
        this.audio.playMenuTick?.();
        this.onOpenIntelDrill?.();
      });
      drillRow.append(drillLbl, drillBtn);
      settingsWrap.appendChild(drillRow);
    }

    // Consolidated Sound & Music submenu trigger row
    const soundRow = document.createElement('div');
    soundRow.className = 'pause-setting-row';
    const soundLbl = document.createElement('span');
    soundLbl.className = 'pause-setting-label';
    soundLbl.textContent = 'SOUND & MUSIC';
    const soundBtn = document.createElement('button');
    soundBtn.type = 'button';
    soundBtn.className = `pause-toggle-btn${this.settings.muted ? '' : ' active'}`;
    soundBtn.textContent = this.settings.muted ? 'MUTED ▸' : 'SFX ▸';
    soundBtn.addEventListener('click', () => {
      haptics.triggerGesture('light');
      this.soundReturnView = 'options';
      this.activeView = 'sound';
      this.render();
    });
    soundRow.appendChild(soundLbl);
    soundRow.appendChild(soundBtn);
    settingsWrap.appendChild(soundRow);

    if (this.onOpenTutorial) {
      const tutRow = document.createElement('div');
      tutRow.className = 'pause-setting-row';
      const tutLbl = document.createElement('span');
      tutLbl.className = 'pause-setting-label';
      tutLbl.textContent = 'HOW TO PLAY';
      const tutBtn = document.createElement('button');
      tutBtn.type = 'button';
      tutBtn.className = 'pause-toggle-btn active';
      tutBtn.textContent = 'GUIDE ▸';
      tutBtn.addEventListener('click', () => {
        this.audio.unlock();
        this.audio.playMenuTick?.();
        this.onOpenTutorial?.();
      });
      tutRow.appendChild(tutLbl);
      tutRow.appendChild(tutBtn);
      settingsWrap.appendChild(tutRow);
    }

    body.appendChild(settingsWrap);
    card.appendChild(body);

    const footer = document.createElement('div');
    footer.className = 'pause-footer';

    const backBtn = document.createElement('button');
    backBtn.type = 'button';
    backBtn.className = 'pause-primary-btn';
    backBtn.textContent = '◂ BACK TO MENU';
    backBtn.addEventListener('click', backToMain);

    const resumeBtn = document.createElement('button');
    resumeBtn.type = 'button';
    resumeBtn.className = 'pause-secondary-btn';
    resumeBtn.textContent = 'RESUME GAME';
    resumeBtn.addEventListener('click', () => {
      haptics.triggerGesture('light');
      this.resume();
    });

    footer.appendChild(backBtn);
    footer.appendChild(resumeBtn);
    card.appendChild(footer);

    this.root.appendChild(card);
  }

  private renderSoundSubmenu(): void {
    this.root.replaceChildren();

    const card = document.createElement('div');
    card.className = 'pause-card';

    // Header
    const header = document.createElement('div');
    header.className = 'pause-header';

    const titleWrap = document.createElement('div');
    titleWrap.className = 'pause-title-wrap';
    const ballIcon = document.createElement('img');
    ballIcon.className = 'pause-pinball-icon';
    ballIcon.src = CREW_SYNC_SPRITE_URLS[normalizeCrewSyncTierId(this.state.getBallColorTheme().id)];
    ballIcon.alt = '';
    ballIcon.setAttribute('aria-hidden', 'true');
    const soundTitle = document.createElement('span');
    soundTitle.className = 'pause-title';
    soundTitle.textContent = 'SOUND';
    titleWrap.append(ballIcon, soundTitle);

    const closeSoundView = (): void => {
      if (this.closeStandaloneSound()) return;
      this.activeView = this.soundReturnView;
      this.render();
    };

    const backPill = document.createElement('button');
    backPill.type = 'button';
    backPill.className = 'pause-toggle-btn';
    backPill.textContent = '◂ BACK';
    backPill.addEventListener('click', closeSoundView);

    header.appendChild(titleWrap);
    header.appendChild(backPill);
    card.appendChild(header);

    const body = document.createElement('div');
    body.className = 'pause-body';

    const settingsWrap = document.createElement('div');
    settingsWrap.className = 'pause-settings';

    const sectionTitle = document.createElement('div');
    sectionTitle.className = 'pause-section-title';
    sectionTitle.textContent = 'AUDIO & VOLUME MIXER';
    settingsWrap.appendChild(sectionTitle);

    // Master mute row
    const muteRow = document.createElement('div');
    muteRow.className = 'pause-setting-row';
    const muteLbl = document.createElement('span');
    muteLbl.className = 'pause-setting-label';
    muteLbl.textContent = 'ALL SOUND';
    const muteBtn = document.createElement('button');
    muteBtn.type = 'button';
    muteBtn.className = `pause-toggle-btn${!this.settings.muted ? ' active' : ''}`;
    muteBtn.textContent = this.settings.muted ? 'MUTED' : 'ON';
    muteBtn.addEventListener('click', () => {
      void Promise.resolve(this.onToggleSetting('mute'))
        .then(() => this.render())
        .catch(() => {});
    });
    muteRow.appendChild(muteLbl);
    muteRow.appendChild(muteBtn);
    settingsWrap.appendChild(muteRow);

    const renderSlider = (s: { id: SfxCategory; label: string; desc: string }): void => {
      const box = document.createElement('div');
      box.className = 'pause-slider-row';

      const topLine = document.createElement('div');
      topLine.className = 'pause-slider-top';

      const lbl = document.createElement('span');
      lbl.className = 'pause-setting-label';
      lbl.textContent = s.label;

      const pct = Math.round(this.audio.getSfxVolume(s.id) * 100);
      const valSpan = document.createElement('span');
      valSpan.className = 'pause-slider-val';
      valSpan.textContent = `${pct}%`;

      topLine.appendChild(lbl);
      topLine.appendChild(valSpan);

      const input = document.createElement('input');
      input.type = 'range';
      input.min = '0';
      input.max = '100';
      input.step = '5';
      input.value = String(pct);
      input.className = 'pause-slider-input';
      input.setAttribute('aria-label', s.label);
      input.addEventListener('input', () => {
        const nextPct = Number(input.value);
        valSpan.textContent = `${nextPct}%`;
        this.audio.setSfxVolume(s.id, nextPct / 100);
      });
      input.addEventListener('change', () => {
        if (!this.settings.muted && Number(input.value) > 0) {
          this.audio.playSfxPreview(s.id);
        }
      });

      const sub = document.createElement('div');
      sub.className = 'pause-slider-desc';
      sub.textContent = s.desc;

      box.appendChild(topLine);
      box.appendChild(input);
      box.appendChild(sub);
      settingsWrap.appendChild(box);
    };

    const activeTable = this.soundPreviewTableId ?? this.state.activeTableId;
    const isFireTable = activeTable === 'table2';

    // Separate Music Volume section
    const musicHeader = document.createElement('div');
    musicHeader.className = 'pause-section-title';
    musicHeader.textContent = 'MUSIC';
    settingsWrap.appendChild(musicHeader);

    renderSlider({
      id: 'music',
      label: 'MUSIC VOLUME',
      desc: 'Lo-Fi table soundtrack, Capture Mode, Armory & Boss music',
    });

    // Separate Sound Effects section (including Special SFX)
    const sfxHeader = document.createElement('div');
    sfxHeader.className = 'pause-section-title';
    sfxHeader.textContent = 'SOUND EFFECTS';
    settingsWrap.appendChild(sfxHeader);

    const sfxSliders: { id: SfxCategory; label: string; desc: string }[] = [
      {
        id: 'special',
        label: 'SPECIAL SFX',
        desc: 'MiniBossA, SideBossA, Roulette, Catch, Upgrade, Boss & drains',
      },
      { id: 'flipper', label: 'FLIPPER SFX', desc: 'Flipper snaps & release clicks' },
      { id: 'bumper', label: 'BUMPER SFX', desc: 'Pop bumpers & slingshot hits' },
      {
        id: 'point',
        label: 'POINT SFX',
        desc: isFireTable
          ? 'Lanes, targets, spinner, ramp & lab'
          : 'Lanes, targets, spinner, ramp & orbs',
      },
    ];

    for (const s of sfxSliders) {
      renderSlider(s);
    }

    // Jukebox Track Selector
    const jukeboxTitle = document.createElement('div');
    jukeboxTitle.className = 'pause-section-title pause-jukebox-title';
    const jukeboxLv = this.state.shopStore.getModLevelForTable(activeTable, 'soundJukebox');
    const jukeboxName =
      activeTable === 'table2'
        ? 'PENTEST JUKEBOX'
        : activeTable === 'table3'
          ? 'IR JUKEBOX'
          : activeTable === 'table4'
            ? 'SYNTH JUKEBOX'
            : activeTable === 'table5'
              ? 'OT / ICS JUKEBOX'
              : 'THREAT HUNT JUKEBOX';

    const trackGrid = document.createElement('div');
    trackGrid.className = 'pause-jukebox-grid';

    const renderThreeTrackJukebox = (
      tracks: readonly { readonly id: string; readonly name: string; readonly desc: string }[],
      selectedId: string,
      onSelect: (id: string, unlockedCount: number) => void,
    ): void => {
      const unlockedCount = Math.min(tracks.length, jukeboxLv + 1);
      jukeboxTitle.textContent = `${jukeboxName} (${unlockedCount}/${tracks.length} UNLOCKED)`;
      settingsWrap.appendChild(jukeboxTitle);

      tracks.forEach((track, idx) => {
        const unlocked = idx < unlockedCount;
        const active = selectedId === track.id;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `pause-track-btn${active ? ' active' : ''}${!unlocked ? ' locked' : ''}`;
        btn.disabled = !unlocked;
        btn.title = unlocked ? track.desc : `Unlock with JUKEBOX LV.${idx}`;
        const nameSpan = document.createElement('span');
        nameSpan.className = 'pause-track-name';
        nameSpan.textContent = unlocked ? `${active ? '▶ ' : ''}${track.name}` : track.name;
        btn.appendChild(nameSpan);
        if (!unlocked) {
          const lockSpan = document.createElement('span');
          lockSpan.className = 'pause-track-lock';
          lockSpan.textContent = `LV.${idx}`;
          btn.appendChild(lockSpan);
        }
        if (unlocked) {
          btn.addEventListener('click', () => {
            onSelect(track.id, unlockedCount);
            this.render();
          });
        }
        trackGrid.appendChild(btn);
      });

      const shuffleUnlocked = unlockedCount >= 2;
      const shuffleActive = selectedId === 'shuffle';
      const shuffleBtn = document.createElement('button');
      shuffleBtn.type = 'button';
      shuffleBtn.className = `pause-track-btn pause-track-shuffle${shuffleActive ? ' active' : ''}${!shuffleUnlocked ? ' locked' : ''}`;
      shuffleBtn.disabled = !shuffleUnlocked;
      const sName = document.createElement('span');
      sName.className = 'pause-track-name';
      sName.textContent = shuffleUnlocked
        ? `${shuffleActive ? '▶ ' : ''}SHUFFLE UNLOCKED (${unlockedCount})`
        : 'SHUFFLE';
      shuffleBtn.appendChild(sName);
      if (!shuffleUnlocked) {
        const sLock = document.createElement('span');
        sLock.className = 'pause-track-lock';
        sLock.textContent = 'LV.1';
        shuffleBtn.appendChild(sLock);
      }
      if (shuffleUnlocked) {
        shuffleBtn.addEventListener('click', () => {
          onSelect('shuffle', unlockedCount);
          this.render();
        });
      }
      trackGrid.appendChild(shuffleBtn);
      settingsWrap.appendChild(trackGrid);

      if (unlockedCount < tracks.length) {
        const hint = document.createElement('div');
        hint.className = 'pause-slider-desc';
        hint.textContent = 'Buy JUKEBOX in the table Armory to unlock more tracks';
        settingsWrap.appendChild(hint);
      }
    };

    if (activeTable === 'table2') {
      renderThreeTrackJukebox(
        TABLE2_AUDIO_TRACKS.map((t) => ({ id: t.id, name: t.name, desc: t.description })),
        this.audio.getFireTrackSelection(),
        (id, count) => {
          this.audio.setFireTrackSelection(id as Table2AudioTrackId | 'shuffle', count);
          if (id === 'shuffle') this.audio.rotateFireShuffleTrack();
          if (!this.settings.muted && this.audio.getSfxVolume('music') > 0) {
            this.audio.playFireTrackPreview(
              id === 'shuffle' ? this.audio.getActiveFireTrack() : (id as Table2AudioTrackId),
            );
          }
        },
      );
    } else if (activeTable === 'table3') {
      renderThreeTrackJukebox(
        TABLE3_MUSIC_TRACK_CATALOG.map((t) => ({ id: t.id, name: t.name, desc: t.subtitle })),
        this.audio.getElectricTrackSelection(),
        (id, count) => {
          this.audio.setElectricTrackSelection(id as Table3MusicTrackId | 'shuffle', count);
          if (!this.settings.muted && this.audio.getSfxVolume('music') > 0) {
            this.audio.playElectricTrackPreview(
              id === 'shuffle' ? this.audio.getActiveElectricTrack() : (id as Table3MusicTrackId),
            );
          }
        },
      );
    } else if (activeTable === 'table4') {
      renderThreeTrackJukebox(
        TABLE4_MUSIC_TRACK_CATALOG.map((t) => ({ id: t.id, name: t.name, desc: t.subtitle })),
        this.audio.getGrassTrackSelection(),
        (id, count) => {
          this.audio.setGrassTrackSelection(id as Table4MusicTrackId | 'shuffle', count);
          if (!this.settings.muted && this.audio.getSfxVolume('music') > 0) {
            this.audio.playGrassTrackPreview(
              id === 'shuffle' ? this.audio.getActiveGrassTrack() : (id as Table4MusicTrackId),
            );
          }
        },
      );
    } else if (activeTable === 'table5') {
      renderThreeTrackJukebox(
        TABLE5_MUSIC_TRACK_CATALOG.map((t) => ({ id: t.id, name: t.name, desc: t.subtitle })),
        this.audio.getSteelTrackSelection(),
        (id, count) => {
          this.audio.setSteelTrackSelection(id as Table5MusicTrackId | 'shuffle', count);
          if (!this.settings.muted && this.audio.getSfxVolume('music') > 0) {
            this.audio.playSteelTrackPreview(
              id === 'shuffle' ? this.audio.getActiveSteelTrack() : (id as Table5MusicTrackId),
            );
          }
        },
      );
    } else {
      jukeboxTitle.textContent = `${jukeboxName} (${jukeboxLv + 1}/4 UNLOCKED)`;
      settingsWrap.appendChild(jukeboxTitle);

      const selectedTrack = this.state.shopStore.getSelectedMusicTrackForTable('table1');
      const unlockedTracks = this.state.shopStore.getUnlockedMusicTracksForTable('table1');

      const selectTrack = (id: MusicTrackId): void => {
        if (!this.state.shopStore.setSelectedMusicTrackForTable('table1', id)) return;
        const unlocked = this.state.shopStore.getUnlockedMusicTracksForTable('table1');
        this.audio.setMusicSelection(id, unlocked);
        if (id === 'shuffle') {
          this.audio.rotateShuffleTrack(unlocked);
        }
        if (!this.settings.muted && this.audio.getSfxVolume('music') > 0) {
          const previewId = id === 'shuffle' ? this.audio.getActivePlayableTrack() : id;
          this.audio.playMusicTrackPreview(previewId);
        }
        this.render();
      };

      for (const track of MUSIC_TRACK_CATALOG) {
        const unlocked = this.state.shopStore.isMusicTrackUnlockedForTable('table1', track.id);
        const active = selectedTrack === track.id;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `pause-track-btn${active ? ' active' : ''}${!unlocked ? ' locked' : ''}`;
        btn.disabled = !unlocked;
        btn.title = unlocked ? track.subtitle : `Unlock with Sound Jukebox LV.${track.requiredLevel}`;
        const nameSpan = document.createElement('span');
        nameSpan.className = 'pause-track-name';
        nameSpan.textContent = unlocked ? `${active ? '▶ ' : ''}${track.name}` : track.name;
        btn.appendChild(nameSpan);
        if (!unlocked) {
          const lockSpan = document.createElement('span');
          lockSpan.className = 'pause-track-lock';
          lockSpan.textContent = `LV.${track.requiredLevel}`;
          btn.appendChild(lockSpan);
        }
        if (unlocked) {
          btn.addEventListener('click', () => selectTrack(track.id));
        }
        trackGrid.appendChild(btn);
      }

      const shuffleUnlocked = unlockedTracks.length >= 2;
      const shuffleActive = selectedTrack === 'shuffle';
      const shuffleBtn = document.createElement('button');
      shuffleBtn.type = 'button';
      shuffleBtn.className = `pause-track-btn pause-track-shuffle${shuffleActive ? ' active' : ''}${!shuffleUnlocked ? ' locked' : ''}`;
      shuffleBtn.disabled = !shuffleUnlocked;
      const sName = document.createElement('span');
      sName.className = 'pause-track-name';
      sName.textContent = shuffleUnlocked
        ? `${shuffleActive ? '▶ ' : ''}SHUFFLE UNLOCKED (${unlockedTracks.length})`
        : 'SHUFFLE';
      shuffleBtn.appendChild(sName);
      if (!shuffleUnlocked) {
        const sLock = document.createElement('span');
        sLock.className = 'pause-track-lock';
        sLock.textContent = 'LV.1';
        shuffleBtn.appendChild(sLock);
      }
      if (shuffleUnlocked) {
        shuffleBtn.addEventListener('click', () => selectTrack('shuffle'));
      }
      trackGrid.appendChild(shuffleBtn);
      settingsWrap.appendChild(trackGrid);

      if (jukeboxLv < 3) {
        const hint = document.createElement('div');
        hint.className = 'pause-slider-desc';
        hint.textContent = 'Buy Sound Jukebox in the table Armory to unlock more tracks';
        settingsWrap.appendChild(hint);
      }
    }

    body.appendChild(settingsWrap);
    card.appendChild(body);

    const footer = document.createElement('div');
    footer.className = 'pause-footer';

    const resetBtn = document.createElement('button');
    resetBtn.type = 'button';
    resetBtn.className = 'pause-secondary-btn';
    resetBtn.textContent = 'RESET 100%';
    resetBtn.addEventListener('click', () => {
      this.audio.resetSfxVolumes();
      this.audio.playSfxPreview('point');
      this.render();
    });

    const doneBtn = document.createElement('button');
    doneBtn.type = 'button';
    doneBtn.className = 'pause-primary-btn';
    doneBtn.textContent = this.standaloneSoundBack
      ? '◂ BACK TO TITLE'
      : this.soundReturnView === 'options'
        ? '◂ BACK TO OPTIONS'
        : '◂ BACK TO MENU';
    doneBtn.addEventListener('click', closeSoundView);

    footer.appendChild(doneBtn);
    footer.appendChild(resetBtn);
    card.appendChild(footer);

    this.root.appendChild(card);
  }
}
