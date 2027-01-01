import { APP_VERSION } from '../config/constants';
import { getOtIcsSiteSpec, OT_ICS_SITES } from '../config/cptConfig';
import { hasUnseenReleaseNotes } from '../config/releaseNotes';
import { TABLE_CATALOG, type TableSlotId, type TableSpec } from '../config/tables';
import type { RetroAudio } from '../audio/RetroAudio';
import type { GameState } from '../game/GameState';
import { createMissionEmblemSvg } from '../render/MissionEmblemRenderer';
import { getThreatIntelCaptureSummary } from './AchievementsModal';

export interface SavedRunPreview {
  score: number;
  ballNumber: number;
  ballsTotal: number;
}

export class TitleScreenModal {
  private readonly root: HTMLElement;
  private readonly state: GameState;
  private readonly audio: RetroAudio;
  private readonly getSavedRun: (tableId: TableSlotId) => SavedRunPreview | null;
  private readonly onResumeTable: (tableId: TableSlotId) => void;
  private readonly onPlayNewTable: (tableId: TableSlotId, resetEconomy?: boolean) => void;
  private readonly onOpenCompendium: (tableId: TableSlotId) => void;
  private readonly onOpenSound: (tableId: TableSlotId) => void;
  private readonly onOpenAchievements?: (tableId: TableSlotId) => void;
  private readonly onBackToTitle?: () => void;
  private readonly onOpenChangelog?: () => void;
  private readonly onOpenToolset?: (tableId: TableSlotId) => void;
  private readonly onOpenIntelDrill?: (tableId: TableSlotId) => void;

  private isOpen = false;
  private selectedIndex = 0;
  private pendingNewGameTableId: TableSlotId | null = null;
  private swipeStartX: number | null = null;

  private readonly onRootPointerDown = (e: PointerEvent): void => {
    e.stopPropagation();
    if (this.pendingNewGameTableId !== null) return;
    this.swipeStartX = e.clientX;
  };

  private readonly onRootPointerUp = (e: PointerEvent): void => {
    if (this.pendingNewGameTableId !== null) {
      this.swipeStartX = null;
      return;
    }
    if (this.swipeStartX === null) return;
    const dx = e.clientX - this.swipeStartX;
    this.swipeStartX = null;
    if (Math.abs(dx) >= 42) {
      this.stepSelection(dx < 0 ? 1 : -1);
    }
  };

  constructor(
    root: HTMLElement,
    state: GameState,
    audio: RetroAudio,
    getSavedRun: (tableId: TableSlotId) => SavedRunPreview | null,
    onResumeTable: (tableId: TableSlotId) => void,
    onPlayNewTable: (tableId: TableSlotId, resetEconomy?: boolean) => void,
    onOpenCompendium: (tableId: TableSlotId) => void,
    onOpenSound: (tableId: TableSlotId) => void,
    onOpenAchievements?: (tableId: TableSlotId) => void,
    onBackToTitle?: () => void,
    onOpenChangelog?: () => void,
    onOpenToolset?: (tableId: TableSlotId) => void,
    onOpenIntelDrill?: (tableId: TableSlotId) => void,
  ) {
    this.root = root;
    this.state = state;
    this.audio = audio;
    this.getSavedRun = getSavedRun;
    this.onResumeTable = onResumeTable;
    this.onPlayNewTable = onPlayNewTable;
    this.onOpenCompendium = onOpenCompendium;
    this.onOpenSound = onOpenSound;
    this.onOpenAchievements = onOpenAchievements;
    this.onBackToTitle = onBackToTitle;
    this.onOpenChangelog = onOpenChangelog;
    this.onOpenToolset = onOpenToolset;
    this.onOpenIntelDrill = onOpenIntelDrill;

    this.root.addEventListener('pointerdown', this.onRootPointerDown);
    this.root.addEventListener('pointerup', this.onRootPointerUp);
  }

  getIsOpen(): boolean {
    return this.isOpen;
  }

  open(): void {
    if (!this.isOpen) {
      window.addEventListener('keydown', this.onKeyDown);
    }
    this.isOpen = true;
    this.root.classList.remove('hidden');
    this.render();
  }

  close(): void {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.pendingNewGameTableId = null;
    window.removeEventListener('keydown', this.onKeyDown);
    this.root.classList.add('hidden');
    this.root.replaceChildren();
  }

  destroy(): void {
    this.close();
    this.root.removeEventListener('pointerdown', this.onRootPointerDown);
    this.root.removeEventListener('pointerup', this.onRootPointerUp);
  }

  refreshIfOpen(): void {
    if (this.isOpen) {
      this.render();
    }
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    if (!this.isOpen) return;
    // Let overlay modals opened from the Title Screen (Compendium / Sound Mixer / Tutorial / Changelog / Splash) handle their own keys
    if (
      document.querySelector(
        '#splash-root:not(.hidden), #tutorial-root:not(.hidden), #changelog-root:not(.hidden), #pause-root:not(.hidden), #compendium-root:not(.hidden), #achievements-root:not(.hidden), #intel-drill-root:not(.hidden), #intel-check-root:not(.hidden)',
      )
    ) {
      return;
    }

    if (this.pendingNewGameTableId !== null) {
      if (e.code === 'Escape') {
        e.preventDefault();
        this.pendingNewGameTableId = null;
        this.audio.unlock();
        this.audio.playMenuTick?.();
        this.render();
      }
      return;
    }

    if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
      e.preventDefault();
      this.stepSelection(-1);
    } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
      e.preventDefault();
      this.stepSelection(1);
    } else if (e.code === 'Enter' || e.code === 'Space') {
      e.preventDefault();
      this.launchSelected();
    }
  };

  private stepSelection(delta: number): void {
    const len = TABLE_CATALOG.length;
    this.selectedIndex = (this.selectedIndex + delta + len) % len;
    this.audio.unlock();
    this.audio.playMenuTick?.();
    this.render();
  }

  private selectIndex(idx: number): void {
    if (idx === this.selectedIndex) return;
    this.selectedIndex = idx;
    this.audio.unlock();
    this.audio.playMenuTick?.();
    this.render();
  }

  private requestNewGame(tableId: TableSlotId): void {
    this.pendingNewGameTableId = tableId;
    this.audio.unlock();
    this.audio.playMenuTick?.();
    this.render();
  }

  private confirmNewGame(): void {
    const tid = this.pendingNewGameTableId;
    if (!tid) return;
    this.pendingNewGameTableId = null;
    const idx = TABLE_CATALOG.findIndex((t) => t.id === tid);
    if (idx >= 0) {
      this.selectedIndex = idx;
    }
    this.audio.stopTitleMusic();
    this.audio.unlock();
    this.audio.playGameStart?.();
    this.close();
    this.onPlayNewTable(tid, true);
  }

  private launchSelected(forceNew = false): void {
    const spec = TABLE_CATALOG[this.selectedIndex];
    if (!spec || spec.status !== 'playable') return;
    const saved = this.getSavedRun(spec.id);
    this.audio.stopTitleMusic();
    this.audio.unlock();
    this.audio.playGameStart?.();
    this.close();
    if (!forceNew && saved) {
      this.onResumeTable(spec.id);
    } else {
      this.onPlayNewTable(spec.id, forceNew);
    }
  }

  private render(): void {
    if (!this.isOpen) return;
    const spec: TableSpec = TABLE_CATALOG[this.selectedIndex] ?? TABLE_CATALOG[0];
    const isPlayable = spec.status === 'playable';
    const isOt = Boolean(spec.supportsIcsSelector);
    const activeOtSite = isOt ? getOtIcsSiteSpec(this.state.getActiveOtSiteId()) : null;

    this.root.style.setProperty(
      '--title-accent',
      activeOtSite ? activeOtSite.palette.accentPrimary : spec.accentColor,
    );
    this.root.style.setProperty(
      '--title-glow',
      activeOtSite ? activeOtSite.palette.accentGlow : spec.accentGlow,
    );
    this.root.style.setProperty(
      '--title-bg-top',
      activeOtSite ? activeOtSite.palette.bgTop : spec.bgTop,
    );
    this.root.style.setProperty(
      '--title-bg-bottom',
      activeOtSite ? activeOtSite.palette.bgBottom : spec.bgBottom,
    );

    this.root.replaceChildren();

    const shell = document.createElement('div');
    shell.className = 'title-shell';

    // Clean borderless top bar with only TITLE button and version pill
    const hasUnseen = hasUnseenReleaseNotes(APP_VERSION);
    const topBar = document.createElement('div');
    topBar.className = 'title-topbar';
    if (this.onBackToTitle) {
      const backBtn = document.createElement('button');
      backBtn.type = 'button';
      backBtn.className = 'title-back-btn';
      backBtn.textContent = '◂ TITLE';
      backBtn.addEventListener('click', () => {
        this.audio.unlock();
        this.audio.playMenuTick?.();
        this.close();
        this.onBackToTitle?.();
      });
      topBar.appendChild(backBtn);
    } else {
      const spacer = document.createElement('span');
      spacer.className = 'title-arcade-tag';
      spacer.textContent = 'MISSION SELECT';
      topBar.appendChild(spacer);
    }

    const verBtn = document.createElement('button');
    verBtn.type = 'button';
    verBtn.className = `title-ver-pill${hasUnseen ? ' has-new' : ''}`;
    verBtn.setAttribute('aria-label', "View What's New Changelog");
    verBtn.appendChild(document.createTextNode(`★ v${APP_VERSION}`));
    const verDot = document.createElement('span');
    verDot.className = 'changelog-new-dot';
    verDot.setAttribute('aria-hidden', 'true');
    verBtn.appendChild(verDot);
    if (this.onOpenChangelog) {
      verBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.audio.unlock();
        this.audio.playMenuTick?.();
        this.onOpenChangelog?.();
      });
    }
    topBar.appendChild(verBtn);
    shell.appendChild(topBar);

    // Table Selector Carousel Row
    const carouselWrap = document.createElement('div');
    carouselWrap.className = 'title-carousel-wrap';

    const prevBtn = document.createElement('button');
    prevBtn.type = 'button';
    prevBtn.className = 'title-nav-btn';
    prevBtn.setAttribute('aria-label', 'Previous Table');
    prevBtn.textContent = '◀';
    prevBtn.addEventListener('click', () => this.stepSelection(-1));

    const nextBtn = document.createElement('button');
    nextBtn.type = 'button';
    nextBtn.className = 'title-nav-btn';
    nextBtn.setAttribute('aria-label', 'Next Table');
    nextBtn.textContent = '▶';
    nextBtn.addEventListener('click', () => this.stepSelection(1));

    // Table Showcase Card
    const card = document.createElement('div');
    card.className = `title-table-card${isPlayable ? ' playable' : ' upcoming'}${isOt ? ' has-ics' : ''}`;

    const emblemRow = document.createElement('div');
    emblemRow.className = 'title-card-top';
    const citySpan = document.createElement('span');
    citySpan.className = 'title-table-city';
    citySpan.textContent = spec.zoneName;
    const statusPill = document.createElement('span');
    statusPill.className = `title-status-pill${isPlayable ? ' ready' : ''}`;
    statusPill.textContent = isPlayable ? 'PLAYABLE' : 'COMING SOON';
    emblemRow.append(citySpan, statusPill);
    card.appendChild(emblemRow);

    const emblemWrap = document.createElement('div');
    emblemWrap.className = 'title-emblem-wrap';
    emblemWrap.appendChild(
      createMissionEmblemSvg(
        spec.id,
        activeOtSite ? activeOtSite.palette.accentPrimary : spec.accentColor,
      ),
    );
    card.appendChild(emblemWrap);

    const tableTitle = document.createElement('div');
    tableTitle.className = 'title-table-name';
    tableTitle.textContent = spec.title;
    card.appendChild(tableTitle);

    const emblemLabel = document.createElement('div');
    emblemLabel.className = `title-emblem-name${spec.roeEnforced ? ' roe-lock' : ' roe-free'}`;
    emblemLabel.textContent = isPlayable
      ? spec.roeEnforced
        ? '⚠ ROE ENFORCED'
        : '✓ ROE FREE'
      : 'IN PROGRESS';
    card.appendChild(emblemLabel);

    const tagline = document.createElement('div');
    tagline.className = 'title-tagline';
    tagline.textContent = activeOtSite ? activeOtSite.tagline : spec.tagline;
    card.appendChild(tagline);

    // Elevated 5-facility ICS theme selector on OT / ICS (table5)
    if (isOt && activeOtSite) {
      const icsWrap = document.createElement('div');
      icsWrap.className = 'ics-selector-wrap';

      const icsHead = document.createElement('div');
      icsHead.className = 'ics-selector-head';
      const icsLabel = document.createElement('span');
      icsLabel.className = 'ics-selector-label';
      icsLabel.textContent = '⚙ SELECT ICS FACILITY (5)';
      const siteRec = this.state.missionLog.getOtSiteGradeRecord(activeOtSite.id);
      const overallRec = this.state.missionLog.getTableGradeRecord('table5');
      const icsGrades = document.createElement('span');
      icsGrades.className = 'ics-selector-grades';
      icsGrades.textContent = `SITE ${siteRec.bestGrade ?? '--'} · OT ${overallRec.bestGrade ?? '--'}`;
      icsHead.append(icsLabel, icsGrades);

      const icsSub = document.createElement('div');
      icsSub.className = 'ics-selector-sub';
      icsSub.textContent = `ACTIVE: ${activeOtSite.icon} ${activeOtSite.shortName} — SETS OBJECTIVES`;

      const icsGrid = document.createElement('div');
      icsGrid.className = 'ics-selector-grid';
      for (const site of OT_ICS_SITES) {
        const sRec = this.state.missionLog.getOtSiteGradeRecord(site.id);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `ics-site-btn${site.id === activeOtSite.id ? ' active' : ''}`;
        btn.style.setProperty('--site-accent', site.palette.accentPrimary);
        btn.title = `${site.name} — ${site.tagline}`;
        btn.textContent = sRec.bestGrade
          ? `${site.icon} ${site.hudTag} [${sRec.bestGrade}]`
          : `${site.icon} ${site.hudTag}`;
        btn.addEventListener('pointerdown', (e) => e.stopPropagation());
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          this.state.setOtSiteId(site.id);
          this.audio.unlock();
          this.audio.playMenuTick?.();
          this.render();
        });
        icsGrid.appendChild(btn);
      }
      icsWrap.append(icsHead, icsSub, icsGrid);
      card.appendChild(icsWrap);
    }

    // Feature highlight chips
    const chips = document.createElement('div');
    chips.className = 'title-chips';
    for (const h of spec.highlights) {
      const chip = document.createElement('span');
      chip.className = 'title-chip';
      chip.textContent = h;
      chips.appendChild(chip);
    }
    card.appendChild(chips);

    // Live Stats Strip (for playable tables) or Coming Soon Teaser Bar
    const statsBar = document.createElement('div');
    statsBar.className = 'title-stats-bar';
    if (isPlayable) {
      const gradeRec = this.state.missionLog.getTableGradeRecord(spec.id);
      const bal = this.state.toolsetStore.getBalanceForTable(spec.id).toLocaleString('en-US');
      const isEasy = this.state.easyModePreferred;
      const hi = this.state.getHighScoreForTable(spec.id, isEasy).toLocaleString('en-US');
      const makeStat = (lblTxt: string, valTxt: string, extraCls = ''): HTMLElement => {
        const s = document.createElement('div');
        s.className = 'title-stat';
        const l = document.createElement('span');
        l.className = 'title-stat-lbl';
        l.textContent = lblTxt;
        const v = document.createElement('span');
        v.className = `title-stat-val${extraCls ? ` ${extraCls}` : ''}`;
        v.textContent = valTxt;
        s.append(l, v);
        return s;
      };
      const gradeTxt = gradeRec.bestGrade ? `${gradeRec.bestGrade} (${gradeRec.bestPercent}%)` : '--';
      statsBar.append(
        makeStat('GRADE', gradeTxt, gradeRec.bestGrade ? `grade-${gradeRec.bestGrade.toLowerCase()}` : ''),
        makeStat(isEasy ? 'EASY HI' : 'HIGH', hi),
        makeStat('CREDITS', `CR ${bal}`),
      );
    } else {
      const note = document.createElement('div');
      note.className = 'title-coming-note';
      note.textContent = 'NEW CPT MISSION MODULE IN PROGRESS';
      statsBar.appendChild(note);
    }
    card.appendChild(statsBar);

    carouselWrap.appendChild(prevBtn);
    carouselWrap.appendChild(card);
    carouselWrap.appendChild(nextBtn);
    shell.appendChild(carouselWrap);

    // Pagination Dots
    const dots = document.createElement('div');
    dots.className = 'title-dots';
    TABLE_CATALOG.forEach((t, idx) => {
      const dot = document.createElement('button');
      dot.type = 'button';
      dot.className = `title-dot${idx === this.selectedIndex ? ' active' : ''}`;
      dot.style.setProperty('--dot-color', t.accentColor);
      dot.setAttribute('aria-label', `Select ${t.title}`);
      dot.addEventListener('click', () => this.selectIndex(idx));
      dots.appendChild(dot);
    });
    shell.appendChild(dots);

    // Action Buttons
    const savedRun = isPlayable ? this.getSavedRun(spec.id) : null;
    const actions = document.createElement('div');
    actions.className = 'title-actions';

    // Daily Pinball Challenge strip (deterministic local-date goal + streak bonus)
    const daily = this.state.dailyChallengeStore.getStatus();
    const dailyCard = document.createElement('button');
    dailyCard.type = 'button';
    dailyCard.className = `title-daily-card${daily.completed ? ' done' : ''}`;
    const progText = daily.completed
      ? '✓ DONE'
      : `${daily.progress.toLocaleString('en-US')}/${daily.spec.target.toLocaleString('en-US')}`;
    const streakEmblem = daily.streak > 0 ? ` · ★ ${daily.streak}D STREAK` : '';

    const dailyTop = document.createElement('div');
    dailyTop.className = 'title-daily-row';
    const dailyTitle = document.createElement('span');
    dailyTitle.className = `title-daily-title${daily.completed ? ' done' : ''}`;
    dailyTitle.textContent = `DAILY: ${daily.spec.title}${streakEmblem}`;
    const dailyReward = document.createElement('span');
    dailyReward.className = 'title-daily-reward';
    dailyReward.textContent = `+CR ${daily.rewardCredits}`;
    dailyTop.append(dailyTitle, dailyReward);

    const dailySub = document.createElement('div');
    dailySub.className = 'title-daily-sub';
    const dailyDesc = document.createElement('span');
    dailyDesc.textContent = daily.spec.description;
    const dailyProg = document.createElement('span');
    dailyProg.className = `title-daily-prog${daily.completed ? ' done' : ''}`;
    dailyProg.textContent = progText;
    dailySub.append(dailyDesc, dailyProg);

    dailyCard.append(dailyTop, dailySub);
    dailyCard.addEventListener('click', () => {
      if (daily.spec.tableId) {
        const idx = TABLE_CATALOG.findIndex((t) => t.id === daily.spec.tableId);
        if (idx >= 0) this.selectIndex(idx);
      }
    });
    actions.appendChild(dailyCard);

    // NORMAL | EASY Difficulty Segmented Toggle
    const modeRow = document.createElement('div');
    modeRow.className = 'title-mode-toggle';

    const normalBtn = document.createElement('button');
    normalBtn.type = 'button';
    normalBtn.className = `title-mode-btn${!this.state.easyModePreferred ? ' active' : ''}`;
    normalBtn.textContent = 'NORMAL';
    normalBtn.addEventListener('click', () => {
      this.audio.unlock();
      this.audio.playMenuTick?.();
      this.state.setEasyModePreference(false);
      this.render();
    });

    const easyBtn = document.createElement('button');
    easyBtn.type = 'button';
    easyBtn.className = `title-mode-btn easy${this.state.easyModePreferred ? ' active' : ''}`;
    easyBtn.textContent = '★ EASY MODE';
    easyBtn.title = 'Calmer speed, 25s Ball Saver, wider Center Post & pre-armed Kickbacks';
    easyBtn.addEventListener('click', () => {
      this.audio.unlock();
      this.audio.playMenuTick?.();
      this.state.setEasyModePreference(true);
      this.render();
    });

    modeRow.appendChild(normalBtn);
    modeRow.appendChild(easyBtn);
    actions.appendChild(modeRow);

    const playBtn = document.createElement('button');
    playBtn.type = 'button';
    playBtn.className = 'title-play-btn';
    playBtn.disabled = !isPlayable;
    if (!isPlayable) {
      playBtn.textContent = 'COMING SOON';
    } else if (savedRun) {
      playBtn.textContent = `▶ RESUME (B${savedRun.ballNumber}/${savedRun.ballsTotal} · ${savedRun.score.toLocaleString('en-US')})`;
    } else {
      playBtn.textContent = `▶ PLAY ${spec.title}`;
    }
    playBtn.addEventListener('click', () => this.launchSelected(false));

    const showNewGame =
      isPlayable &&
      (Boolean(savedRun) || this.state.toolsetStore.hasTableEconomyProgress(spec.id));
    const subRow = document.createElement('div');
    subRow.className = `title-sub-actions${showNewGame ? ' three-col' : ''}`;

    if (showNewGame) {
      const newGameBtn = document.createElement('button');
      newGameBtn.type = 'button';
      newGameBtn.className = 'title-sec-btn';
      newGameBtn.textContent = 'NEW GAME';
      newGameBtn.addEventListener('click', () => this.requestNewGame(spec.id));
      subRow.appendChild(newGameBtn);
    }

    const dexBtn = document.createElement('button');
    dexBtn.type = 'button';
    dexBtn.className = 'title-sec-btn';
    dexBtn.textContent = 'MISSION LOG';
    dexBtn.addEventListener('click', () => {
      this.audio.unlock();
      this.audio.playMenuTick?.();
      this.onOpenCompendium(spec.id);
    });
    subRow.appendChild(dexBtn);

    const soundBtn = document.createElement('button');
    soundBtn.type = 'button';
    soundBtn.className = 'title-sec-btn';
    soundBtn.textContent = showNewGame ? 'SOUND' : 'SOUND MIXER';
    soundBtn.addEventListener('click', () => {
      this.audio.unlock();
      this.audio.playMenuTick?.();
      this.onOpenSound(spec.id);
    });
    subRow.appendChild(soundBtn);

    if (this.onOpenToolset && isPlayable) {
      const eqCount = this.state.toolsetStore.getEquippedCount(spec.id);
      const maxSlots = this.state.toolsetStore.getMaxEquippedPerks(spec.id);
      const rackBtn = document.createElement('button');
      rackBtn.type = 'button';
      rackBtn.className = 'title-sec-btn';
      rackBtn.classList.add('title-grid-span-full');
      rackBtn.textContent = `⚙ PELICAN CASE TOOLSET (${eqCount}/${maxSlots} LOCKED)`;
      rackBtn.addEventListener('click', () => {
        this.audio.unlock();
        this.audio.playMenuTick?.();
        this.onOpenToolset?.(spec.id);
      });
      subRow.appendChild(rackBtn);
    }

    if (this.onOpenAchievements) {
      const cap = getThreatIntelCaptureSummary(this.state);
      const achBtn = document.createElement('button');
      achBtn.type = 'button';
      achBtn.className = 'title-sec-btn';
      achBtn.classList.add('title-grid-span-full');
      achBtn.textContent = `★ THREAT INTEL (${cap.caught}/${cap.total} · ${cap.percent}%)`;
      achBtn.addEventListener('click', () => {
        this.audio.unlock();
        this.audio.playMenuTick?.();
        this.onOpenAchievements?.(spec.id);
      });
      subRow.appendChild(achBtn);
    }

    if (this.onOpenIntelDrill) {
      const kSum = this.state.knowledgeStore.getSummary();
      const intelBtn = document.createElement('button');
      intelBtn.type = 'button';
      intelBtn.className = 'title-sec-btn title-grid-span-full title-intel-btn';
      intelBtn.textContent = `🎓 INTEL DRILL (${kSum.certRank} · ${kSum.percent}%)`;
      intelBtn.addEventListener('click', () => {
        this.audio.unlock();
        this.audio.playMenuTick?.();
        this.onOpenIntelDrill?.(spec.id);
      });
      subRow.appendChild(intelBtn);
    }

    actions.appendChild(playBtn);
    actions.appendChild(subRow);
    shell.appendChild(actions);

    const foot = document.createElement('div');
    foot.className = 'title-foot-hint';
    foot.textContent = 'SWIPE OR TAP ◀ ▶ TO BROWSE TABLES';
    shell.appendChild(foot);

    this.root.appendChild(shell);

    if (this.pendingNewGameTableId !== null) {
      const confirmSpec =
        TABLE_CATALOG.find((t) => t.id === this.pendingNewGameTableId) ?? spec;
      const backdrop = document.createElement('div');
      backdrop.className = 'title-confirm-backdrop';
      backdrop.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        if (e.target === backdrop) {
          this.pendingNewGameTableId = null;
          this.audio.unlock();
          this.audio.playMenuTick?.();
          this.render();
        }
      });

      const dialog = document.createElement('div');
      dialog.className = 'title-confirm-card';
      dialog.setAttribute('role', 'dialog');
      dialog.setAttribute('aria-modal', 'true');
      dialog.setAttribute('aria-label', 'Start New Game Confirmation');

      const cTitle = document.createElement('div');
      cTitle.className = 'title-confirm-title';
      cTitle.textContent = 'START NEW GAME?';

      const cTable = document.createElement('div');
      cTable.className = 'title-confirm-table';
      cTable.textContent = confirmSpec.title;

      const cCopy = document.createElement('div');
      cCopy.className = 'title-confirm-copy';
      cCopy.textContent = `Resets ${confirmSpec.title} credits to 0 CR, locks unlocked Pelican Case perks, and resets extra equip slots to 4. Mission Log grades, Threat Intel, and other tables are preserved.`;

      const cActions = document.createElement('div');
      cActions.className = 'title-confirm-actions';

      const cancelBtn = document.createElement('button');
      cancelBtn.type = 'button';
      cancelBtn.className = 'title-confirm-cancel-btn';
      cancelBtn.textContent = 'CANCEL';
      cancelBtn.addEventListener('click', () => {
        this.pendingNewGameTableId = null;
        this.audio.unlock();
        this.audio.playMenuTick?.();
        this.render();
      });

      const okBtn = document.createElement('button');
      okBtn.type = 'button';
      okBtn.className = 'title-confirm-ok-btn';
      okBtn.textContent = 'RESET & START';
      okBtn.addEventListener('click', () => this.confirmNewGame());

      cActions.append(cancelBtn, okBtn);
      dialog.append(cTitle, cTable, cCopy, cActions);
      backdrop.appendChild(dialog);
      this.root.appendChild(backdrop);
    }
  }
}
