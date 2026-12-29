import { APP_VERSION } from '../config/constants';
import { getOtIcsSiteSpec, OT_ICS_SITES } from '../config/cptConfig';
import { hasUnseenReleaseNotes } from '../config/releaseNotes';
import { TABLE_CATALOG, type TableSlotId, type TableSpec } from '../config/tables';
import type { RetroAudio } from '../audio/RetroAudio';
import type { GameState } from '../game/GameState';

const SVG_NS = 'http://www.w3.org/2000/svg';

function svgEl(tag: string, attrs: Record<string, string>): SVGElement {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    el.setAttribute(k, v);
  }
  return el;
}

function createElementEmblemSvg(id: TableSlotId, accent: string): SVGSVGElement {
  const svg = svgEl('svg', {
    viewBox: '0 0 64 64',
    class: 'title-emblem-svg',
    'aria-hidden': 'true',
  }) as SVGSVGElement;

  if (id === 'table1') {
    svg.append(
      svgEl('circle', { cx: '32', cy: '32', r: '28', fill: '#0B2D4D', stroke: accent, 'stroke-width': '3' }),
      svgEl('path', {
        d: 'M32 10 C32 10 16 28 16 39 C16 48 23 54 32 54 C41 54 48 48 48 39 C48 28 32 10 32 10 Z',
        fill: accent,
        stroke: '#081C30',
        'stroke-width': '2.5',
      }),
      svgEl('path', {
        d: 'M24 36 C24 30 29 22 31 19 C28 28 28 36 30 43 C26 42 24 40 24 36 Z',
        fill: '#C7F7FF',
        opacity: '0.85',
      }),
      svgEl('circle', { cx: '32', cy: '40', r: '6', fill: '#081C30' }),
      svgEl('circle', { cx: '32', cy: '40', r: '3.5', fill: '#F2F4EC' }),
    );
    return svg;
  }
  if (id === 'table2') {
    svg.append(
      svgEl('circle', { cx: '32', cy: '32', r: '28', fill: '#3B100A', stroke: accent, 'stroke-width': '3' }),
      svgEl('path', {
        d: 'M34 10 C36 20 47 26 47 38 C47 47 40 54 32 54 C23 54 17 47 17 38 C17 29 24 23 26 17 C28 22 31 23 34 10 Z',
        fill: accent,
        stroke: '#1E0704',
        'stroke-width': '2.5',
      }),
      svgEl('path', {
        d: 'M32 28 C35 34 39 37 39 43 C39 48 36 51 32 51 C28 51 25 48 25 43 C25 38 29 34 32 28 Z',
        fill: '#FFE073',
      }),
    );
    return svg;
  }
  if (id === 'table3') {
    svg.append(
      svgEl('circle', { cx: '32', cy: '32', r: '28', fill: '#2E2308', stroke: accent, 'stroke-width': '3' }),
      svgEl('polygon', {
        points: '36,10 18,35 30,35 26,54 46,28 34,28',
        fill: accent,
        stroke: '#1A1404',
        'stroke-width': '2.5',
        'stroke-linejoin': 'round',
      }),
      svgEl('polygon', {
        points: '34,16 24,32 32,32 30,45 40,30 32,30',
        fill: '#FFF7B8',
        opacity: '0.8',
      }),
    );
    return svg;
  }
  if (id === 'table4') {
    svg.append(
      svgEl('circle', { cx: '32', cy: '32', r: '28', fill: '#0C2E19', stroke: accent, 'stroke-width': '3' }),
      svgEl('path', {
        d: 'M16 46 C16 24 30 14 48 14 C48 34 38 48 16 46 Z',
        fill: accent,
        stroke: '#071A0E',
        'stroke-width': '2.5',
      }),
      svgEl('path', {
        d: 'M18 44 L42 20',
        stroke: '#0B3B1E',
        'stroke-width': '3',
        'stroke-linecap': 'round',
      }),
      svgEl('path', {
        d: 'M26 36 L26 27 M33 29 L33 22 M33 29 L41 29',
        stroke: '#C8FAD8',
        'stroke-width': '2',
        'stroke-linecap': 'round',
      }),
    );
    return svg;
  }
  // steel
  svg.append(
    svgEl('circle', { cx: '32', cy: '32', r: '28', fill: '#1C2533', stroke: accent, 'stroke-width': '3' }),
    svgEl('polygon', {
      points: '32,12 49,22 49,42 32,52 15,42 15,22',
      fill: accent,
      stroke: '#0E141C',
      'stroke-width': '2.5',
    }),
    svgEl('polygon', {
      points: '32,18 43,25 43,39 32,46 21,39 21,25',
      fill: '#D8E4F2',
      opacity: '0.5',
    }),
    svgEl('circle', { cx: '32', cy: '32', r: '6', fill: '#1C2533', stroke: '#E8F0FA', 'stroke-width': '2' }),
  );
  return svg;
}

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
  private readonly onPlayNewTable: (tableId: TableSlotId) => void;
  private readonly onOpenCompendium: (tableId: TableSlotId) => void;
  private readonly onOpenSound: (tableId: TableSlotId) => void;
  private readonly onOpenAchievements?: () => void;
  private readonly onBackToTitle?: () => void;
  private readonly onOpenChangelog?: () => void;
  private readonly onOpenToolset?: (tableId: TableSlotId) => void;

  private isOpen = false;
  private selectedIndex = 0;
  private swipeStartX: number | null = null;

  private readonly onRootPointerDown = (e: PointerEvent): void => {
    e.stopPropagation();
    this.swipeStartX = e.clientX;
  };

  private readonly onRootPointerUp = (e: PointerEvent): void => {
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
    onPlayNewTable: (tableId: TableSlotId) => void,
    onOpenCompendium: (tableId: TableSlotId) => void,
    onOpenSound: (tableId: TableSlotId) => void,
    onOpenAchievements?: () => void,
    onBackToTitle?: () => void,
    onOpenChangelog?: () => void,
    onOpenToolset?: (tableId: TableSlotId) => void,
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
        '#splash-root:not(.hidden), #tutorial-root:not(.hidden), #changelog-root:not(.hidden), #pause-root:not(.hidden), #compendium-root:not(.hidden), #achievements-root:not(.hidden)',
      )
    ) {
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
      this.onPlayNewTable(spec.id);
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

    // Top Retro Arcade Marquee Header
    const hasUnseen = hasUnseenReleaseNotes(APP_VERSION);
    const marquee = document.createElement('div');
    marquee.className = 'title-marquee';

    const verRow = document.createElement('div');
    verRow.className = 'title-ver-row';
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
      verRow.appendChild(backBtn);
    } else {
      const arcadeTag = document.createElement('span');
      arcadeTag.className = 'title-arcade-tag';
      arcadeTag.textContent = 'RETRO ARCADE PINBALL';
      verRow.appendChild(arcadeTag);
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
    verRow.appendChild(verBtn);

    const logoMain = document.createElement('div');
    logoMain.className = 'title-logo-main';
    logoMain.textContent = 'CPT Pinball';

    const logoSub = document.createElement('div');
    logoSub.className = 'title-logo-sub';
    logoSub.textContent = '★ MISSION SELECT ★';

    marquee.append(verRow, logoMain, logoSub);
    shell.appendChild(marquee);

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
    card.className = `title-table-card${isPlayable ? ' playable' : ' upcoming'}`;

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
      createElementEmblemSvg(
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

    // Inline 5-facility ICS theme selector on OT / ICS (table5)
    if (isOt && activeOtSite) {
      const icsWrap = document.createElement('div');
      icsWrap.className = 'ics-selector-wrap';
      const icsLabel = document.createElement('div');
      icsLabel.className = 'ics-selector-label';
      const siteRec = this.state.missionLog.getOtSiteGradeRecord(activeOtSite.id);
      const overallRec = this.state.missionLog.getTableGradeRecord('table5');
      icsLabel.textContent = `ICS SITE: ${activeOtSite.shortName} · SITE ${siteRec.bestGrade ?? '--'} / OT ${overallRec.bestGrade ?? '--'}`;
      const icsGrid = document.createElement('div');
      icsGrid.className = 'ics-selector-grid';
      for (const site of OT_ICS_SITES) {
        const sRec = this.state.missionLog.getOtSiteGradeRecord(site.id);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `ics-site-btn${site.id === activeOtSite.id ? ' active' : ''}`;
        btn.style.setProperty('--site-accent', site.palette.accentPrimary);
        btn.textContent = sRec.bestGrade ? `${site.hudTag} [${sRec.bestGrade}]` : site.hudTag;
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
      icsWrap.append(icsLabel, icsGrid);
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

    const subRow = document.createElement('div');
    subRow.className = `title-sub-actions${savedRun ? ' three-col' : ''}`;

    if (savedRun) {
      const newGameBtn = document.createElement('button');
      newGameBtn.type = 'button';
      newGameBtn.className = 'title-sec-btn';
      newGameBtn.textContent = 'NEW GAME';
      newGameBtn.addEventListener('click', () => this.launchSelected(true));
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

    const soundBtn = document.createElement('button');
    soundBtn.type = 'button';
    soundBtn.className = 'title-sec-btn';
    soundBtn.textContent = savedRun ? 'SOUND' : 'SOUND MIXER';
    soundBtn.addEventListener('click', () => {
      this.audio.unlock();
      this.audio.playMenuTick?.();
      this.onOpenSound(spec.id);
    });

    if (this.onOpenToolset && isPlayable) {
      const eqCount = this.state.toolsetStore.getEquippedCount(spec.id);
      const rackBtn = document.createElement('button');
      rackBtn.type = 'button';
      rackBtn.className = 'title-sec-btn';
      rackBtn.classList.add('title-grid-span-full');
      rackBtn.textContent = `⚙ TOOLSET RACK (${eqCount}/4 LOCKED)`;
      rackBtn.addEventListener('click', () => {
        this.audio.unlock();
        this.audio.playMenuTick?.();
        this.onOpenToolset?.(spec.id);
      });
      subRow.appendChild(rackBtn);
    }

    subRow.appendChild(dexBtn);
    subRow.appendChild(soundBtn);

    if (this.onOpenAchievements) {
      const achSummary = this.state.achievementStore.getSummary();
      const achBtn = document.createElement('button');
      achBtn.type = 'button';
      achBtn.className = 'title-sec-btn';
      achBtn.classList.add('title-grid-span-full');
      achBtn.textContent = `★ MITRE T-CODES (${achSummary.unlockedCount}/${achSummary.totalCount} · ${achSummary.percent}%)`;
      achBtn.addEventListener('click', () => {
        this.audio.unlock();
        this.audio.playMenuTick?.();
        this.onOpenAchievements?.();
      });
      subRow.appendChild(achBtn);
    }

    actions.appendChild(playBtn);
    actions.appendChild(subRow);
    shell.appendChild(actions);

    const foot = document.createElement('div');
    foot.className = 'title-foot-hint';
    foot.textContent = 'SWIPE OR TAP ◀ ▶ TO BROWSE TABLES';
    shell.appendChild(foot);

    this.root.appendChild(shell);
  }
}
