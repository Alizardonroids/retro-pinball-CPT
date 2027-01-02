import { getMockScenarioSpec, getOtIcsSiteSpec, OT_ICS_SITES } from '../config/cptConfig';
import {
  KNOWLEDGE_DOMAIN_LABELS,
  KNOWLEDGE_PILLAR_LABELS,
  type KnowledgeDomain,
  type KnowledgePillar,
} from '../config/knowledgeCatalog';
import { MITRE_TTP_CATALOG } from '../config/mitreCatalog';
import { TABLE_CATALOG, type TableSlotId } from '../config/tables';
import {
  ACHIEVEMENT_CATALOG,
  ACHIEVEMENT_CATEGORIES,
  type AchievementCategory,
} from '../game/AchievementData';
import type { GameState } from '../game/GameState';
import type { Table1Engine } from '../game/tables/Table1Engine';

type LogTab = 'achievements' | 'grades' | 'aars' | 'mitre' | 'intel';
type AchievementFilter = 'all' | AchievementCategory;

/**
 * MISSION LOG modal: unified Achievements & CPT Mission Records hub.
 * - ACHIEVEMENTS: 32 Threat Actors & Malware career achievements + G/S/B summary
 * - GRADES: Persisted S/A/B/C Log Grades across all 4 tables & 5 OT/ICS sites
 * - AAR HISTORY: Recent After Action Reports with POS / NEG / IMP tallies
 * - MITRE TTPs: All 22 MITRE ATT&CK / ICS T-codes unlocked from missions
 */
export class CompendiumModal {
  private readonly root: HTMLElement;
  private readonly engine: Table1Engine;
  private readonly state: GameState;

  private isOpen = false;
  private activeTab: LogTab = 'achievements';
  private activeAchFilter: AchievementFilter = 'all';
  private pausedByUs = false;
  private onOpenIntelDrill?: () => void;

  setOnOpenIntelDrill(cb: () => void): void {
    this.onOpenIntelDrill = cb;
  }

  private readonly onRootPointerDown = (e: Event): void => {
    e.stopPropagation();
  };

  constructor(root: HTMLElement, engine: Table1Engine, state: GameState) {
    this.root = root;
    this.engine = engine;
    this.state = state;
    this.root.addEventListener('pointerdown', this.onRootPointerDown);
  }

  getIsOpen(): boolean {
    return this.isOpen;
  }

  toggle(): void {
    if (this.isOpen) this.close();
    else this.open();
  }

  open(_tableId?: TableSlotId): void {
    if (this.isOpen) return;
    if (this.state.phase === 'PLAYING' || this.state.phase === 'READY') {
      this.pausedByUs = this.state.pauseGame();
      if (this.pausedByUs) this.engine.releaseAllFlippers();
    } else {
      this.pausedByUs = false;
    }
    this.isOpen = true;
    window.addEventListener('keydown', this.onKeyDown);
    this.root.classList.remove('hidden');
    this.render();
  }

  close(): void {
    if (!this.isOpen) return;
    this.forceClose();
    if (this.pausedByUs) {
      this.pausedByUs = false;
      this.state.resumeGame();
    }
  }

  forceClose(): void {
    if (!this.isOpen) return;
    this.isOpen = false;
    window.removeEventListener('keydown', this.onKeyDown);
    this.root.classList.add('hidden');
    this.root.replaceChildren();
  }

  destroy(): void {
    this.forceClose();
    this.root.removeEventListener('pointerdown', this.onRootPointerDown);
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    if (!this.isOpen) return;
    if (e.code === 'Escape') {
      e.preventDefault();
      this.close();
    }
  };

  private render(): void {
    if (!this.isOpen) return;
    this.root.replaceChildren();

    const backdrop = document.createElement('div');
    backdrop.className = 'ach-backdrop';
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) this.close();
    });

    const card = document.createElement('div');
    card.className = 'ach-card mlog-card';

    const header = document.createElement('div');
    header.className = 'ach-header';
    const title = document.createElement('span');
    title.className = 'ach-title';
    title.textContent = '📋 MISSION LOG';
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'ach-close-btn';
    closeBtn.textContent = 'CLOSE';
    closeBtn.addEventListener('click', () => this.close());
    header.append(title, closeBtn);
    card.appendChild(header);

    const tabs = document.createElement('div');
    tabs.className = 'ach-tabs mlog-tabs-5';
    const tabDefs: { id: LogTab; label: string }[] = [
      { id: 'achievements', label: 'ACHIEV' },
      { id: 'grades', label: 'GRADES' },
      { id: 'aars', label: 'AAR' },
      { id: 'mitre', label: 'MITRE' },
      { id: 'intel', label: 'INTEL' },
    ];
    for (const td of tabDefs) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `ach-tab${this.activeTab === td.id ? ' active' : ''}`;
      btn.textContent = td.label;
      btn.addEventListener('click', () => {
        if (this.activeTab === td.id) return;
        this.activeTab = td.id;
        this.render();
      });
      tabs.appendChild(btn);
    }
    card.appendChild(tabs);

    const body = document.createElement('div');
    body.className = 'ach-list';

    if (this.activeTab === 'achievements') {
      const store = this.state.achievementStore;
      const summary = store.getSummary();

      const summaryEl = document.createElement('div');
      summaryEl.className = 'ach-summary mlog-ach-summary';

      const summaryTop = document.createElement('div');
      summaryTop.className = 'ach-summary-top';
      const unlockedTxt = document.createElement('span');
      unlockedTxt.textContent = `UNLOCKED: ${summary.unlockedCount} / ${summary.totalCount} (${summary.percent}%)`;

      const medalCounts = document.createElement('span');
      medalCounts.className = 'ach-medal-counts';
      const gSpan = document.createElement('span');
      gSpan.className = 'ach-tier-gold';
      gSpan.textContent = `G:${summary.goldCount}`;
      const sSpan = document.createElement('span');
      sSpan.className = 'ach-tier-silver';
      sSpan.textContent = `S:${summary.silverCount}`;
      const bSpan = document.createElement('span');
      bSpan.className = 'ach-tier-bronze';
      bSpan.textContent = `B:${summary.bronzeCount}`;
      medalCounts.append(gSpan, sSpan, bSpan);
      summaryTop.append(unlockedTxt, medalCounts);

      const barTrack = document.createElement('div');
      barTrack.className = 'ach-bar-track';
      const barFill = document.createElement('div');
      barFill.className = 'ach-bar-fill';
      barFill.style.width = `${summary.percent}%`;
      barTrack.appendChild(barFill);

      summaryEl.append(summaryTop, barTrack);
      card.appendChild(summaryEl);

      // Category filter pill strip
      const filterRow = document.createElement('div');
      filterRow.className = 'mlog-filter-row';
      const filterDefs: { id: AchievementFilter; label: string }[] = [
        { id: 'all', label: 'ALL' },
        ...ACHIEVEMENT_CATEGORIES.map((c) => ({ id: c.id, label: c.label })),
      ];
      for (const fd of filterDefs) {
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = `mlog-filter-chip${this.activeAchFilter === fd.id ? ' active' : ''}`;
        chip.textContent = fd.label;
        chip.addEventListener('click', () => {
          if (this.activeAchFilter === fd.id) return;
          this.activeAchFilter = fd.id;
          this.render();
        });
        filterRow.appendChild(chip);
      }
      card.appendChild(filterRow);

      const items =
        this.activeAchFilter === 'all'
          ? ACHIEVEMENT_CATALOG
          : ACHIEVEMENT_CATALOG.filter((a) => a.category === this.activeAchFilter);

      for (const spec of items) {
        const unlocked = store.isUnlocked(spec.id);
        const count = store.getTaskCount(spec.id);

        const row = document.createElement('div');
        row.className = `ach-item${unlocked ? ' unlocked' : ''}`;

        const medal = document.createElement('div');
        medal.className = `ach-medal ${unlocked ? `tier-${spec.tier}` : 'locked'}`;
        medal.textContent = spec.badge;
        medal.style.flex = '0 0 46px';
        medal.style.width = '46px';
        medal.style.height = '24px';
        medal.style.borderRadius = '4px';
        medal.style.fontSize = '8px';
        medal.style.letterSpacing = '0.04em';

        const info = document.createElement('div');
        info.className = 'ach-info';

        const nameRow = document.createElement('div');
        nameRow.className = 'ach-name-row';
        const nameSpan = document.createElement('span');
        nameSpan.className = 'ach-name';
        nameSpan.textContent = spec.name;
        const rewardSpan = document.createElement('span');
        rewardSpan.className = 'ach-reward';
        rewardSpan.textContent = unlocked ? `✓ ${count}x` : `+${spec.rewardCredits} CR`;
        nameRow.append(nameSpan, rewardSpan);

        const descRow = document.createElement('div');
        descRow.className = 'ach-desc';
        descRow.textContent = `${spec.classification} — ${spec.description}`;

        const metaRow = document.createElement('div');
        metaRow.className = 'ach-meta-row';
        const statusSpan = document.createElement('span');
        statusSpan.className = 'ach-desc';
        statusSpan.style.fontSize = '7px';
        statusSpan.style.color = unlocked ? '#8ce6a8' : '#7c93b5';
        statusSpan.textContent = unlocked
          ? `TRACKED · +${spec.rewardCredits} CR AWARDED`
          : `${spec.tier.toUpperCase()} TIER · LOCKED`;
        metaRow.appendChild(statusSpan);

        info.append(nameRow, descRow, metaRow);
        row.append(medal, info);
        body.appendChild(row);
      }
    } else if (this.activeTab === 'grades') {
      for (const spec of TABLE_CATALOG) {
        if (spec.status !== 'playable') continue;
        const rec = this.state.missionLog.getTableGradeRecord(spec.id);
        const row = document.createElement('div');
        row.className = 'mlog-row';

        const gradeBadge = document.createElement('div');
        gradeBadge.className = `mlog-grade ${rec.bestGrade ? `grade-${rec.bestGrade.toLowerCase()}` : 'none'}`;
        gradeBadge.textContent = rec.bestGrade ?? '--';

        const info = document.createElement('div');
        info.className = 'mlog-info';
        const nm = document.createElement('div');
        nm.className = 'mlog-name';
        nm.textContent = `${spec.title} (${spec.roeEnforced ? 'ROE ENFORCED' : 'ROE FREE'})`;
        const meta = document.createElement('div');
        meta.className = 'mlog-meta';
        meta.textContent = `BEST ${rec.bestPercent}% · HI ${rec.bestScore.toLocaleString('en-US')} · CLEARS ${rec.completions}/${rec.runs}`;
        info.append(nm, meta);
        row.append(gradeBadge, info);
        body.appendChild(row);
      }

      const sec = document.createElement('div');
      sec.className = 'mlog-section-lbl';
      sec.textContent = 'OT / ICS SITE GRADES';
      body.appendChild(sec);

      for (const site of OT_ICS_SITES) {
        const rec = this.state.missionLog.getOtSiteGradeRecord(site.id);
        const row = document.createElement('div');
        row.className = 'mlog-row compact';
        const gradeBadge = document.createElement('div');
        gradeBadge.className = `mlog-grade sm ${rec.bestGrade ? `grade-${rec.bestGrade.toLowerCase()}` : 'none'}`;
        gradeBadge.textContent = rec.bestGrade ?? '--';
        const info = document.createElement('div');
        info.className = 'mlog-info';
        const nm = document.createElement('div');
        nm.className = 'mlog-name';
        nm.textContent = site.name;
        const meta = document.createElement('div');
        meta.className = 'mlog-meta';
        meta.textContent = `BEST ${rec.bestPercent}% · CLEARS ${rec.completions}/${rec.runs}`;
        info.append(nm, meta);
        row.append(gradeBadge, info);
        body.appendChild(row);
      }
    } else if (this.activeTab === 'aars') {
      const aars = this.state.missionLog.getRecentAars();
      if (aars.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'mlog-empty';
        empty.textContent = 'No After Action Reports logged yet. Finish a mission or complete a run to record grades!';
        body.appendChild(empty);
      } else {
        for (const entry of aars) {
          const spec = TABLE_CATALOG.find((t) => t.id === entry.tableId);
          const siteStr = entry.otSiteId
            ? ` · ${getOtIcsSiteSpec(entry.otSiteId).shortName}`
            : entry.mockScenarioId
              ? ` · ${getMockScenarioSpec(entry.mockScenarioId).shortName}`
              : '';
          const row = document.createElement('div');
          row.className = 'mlog-row';
          const gradeBadge = document.createElement('div');
          gradeBadge.className = `mlog-grade grade-${entry.grade.toLowerCase()}`;
          gradeBadge.textContent = entry.grade;
          const info = document.createElement('div');
          info.className = 'mlog-info';
          const nm = document.createElement('div');
          nm.className = 'mlog-name';
          nm.textContent = `${spec?.title ?? entry.tableId}${siteStr} (${entry.gradePercent}%)`;
          const meta = document.createElement('div');
          meta.className = 'mlog-meta';
          meta.textContent = `+${entry.positiveOutcomes} POS · -${entry.negativeOutcomes} NEG · ${entry.improvements} IMP · ${entry.mitreCount} TTPs`;
          info.append(nm, meta);
          row.append(gradeBadge, info);
          body.appendChild(row);
        }
      }
    } else if (this.activeTab === 'mitre') {
      const log = this.state.missionLog;
      for (const spec of MITRE_TTP_CATALOG) {
        const unlocked = log.isMitreUnlocked(spec.code);
        const count = log.getMitreCount(spec.code);
        const row = document.createElement('div');
        row.className = `mlog-row compact${unlocked ? ' unlocked' : ''}`;
        const codeBadge = document.createElement('div');
        codeBadge.className = `mlog-code${unlocked ? ' on' : ''}`;
        codeBadge.textContent = spec.code;
        const info = document.createElement('div');
        info.className = 'mlog-info';
        const nm = document.createElement('div');
        nm.className = 'mlog-name';
        nm.textContent = unlocked ? `${spec.name} (${count}x)` : spec.name;
        const meta = document.createElement('div');
        meta.className = 'mlog-meta';
        meta.textContent = `${spec.tactic} · ${spec.description}`;
        info.append(nm, meta);
        row.append(codeBadge, info);
        body.appendChild(row);
      }
    } else {
      const kSum = this.state.knowledgeStore.getSummary();
      const summaryEl = document.createElement('div');
      summaryEl.className = 'ach-summary mlog-ach-summary';
      const topRow = document.createElement('div');
      topRow.className = 'ach-summary-top';
      const leftTxt = document.createElement('span');
      leftTxt.textContent = `RANK: ${kSum.certRank} (${kSum.masteredCount}/${kSum.totalCount})`;
      const rightTxt = document.createElement('span');
      rightTxt.textContent = `${kSum.percent}% · ACC ${kSum.totalAttempts > 0 ? `${kSum.accuracyPercent}%` : '--'}`;
      topRow.append(leftTxt, rightTxt);
      const barTrack = document.createElement('div');
      barTrack.className = 'ach-bar-track';
      const barFill = document.createElement('div');
      barFill.className = 'ach-bar-fill';
      barFill.style.width = `${kSum.percent}%`;
      barTrack.appendChild(barFill);
      const missedNote = document.createElement('div');
      missedNote.className = 'mlog-meta';
      missedNote.style.marginTop = '3px';
      missedNote.textContent = `MISSED TO REVIEW: ${kSum.missedCount} · DAILY STREAK: ${this.state.knowledgeStore.getDailyDrillStreak()}D`;
      summaryEl.append(topRow, barTrack, missedNote);
      body.appendChild(summaryEl);

      if (this.onOpenIntelDrill) {
        const launchBtn = document.createElement('button');
        launchBtn.type = 'button';
        launchBtn.className = 'intel-continue-btn mlog-drill-launch-btn';
        launchBtn.textContent = '🎓 LAUNCH INTEL DRILL';
        launchBtn.addEventListener('click', () => {
          this.close();
          this.onOpenIntelDrill?.();
        });
        body.appendChild(launchBtn);
      }

      const domHdr = document.createElement('div');
      domHdr.className = 'mlog-section-lbl';
      domHdr.textContent = 'MASTERY BY DOMAIN';
      body.appendChild(domHdr);

      const domains: readonly KnowledgeDomain[] = [
        'table1',
        'table2',
        'table3',
        'table4',
        'table5',
        'shared',
      ];
      for (const dom of domains) {
        const stat = kSum.byDomain[dom];
        const pct = stat.total > 0 ? Math.round((stat.mastered / stat.total) * 100) : 0;
        const row = document.createElement('div');
        row.className = `mlog-row compact${pct >= 100 ? ' unlocked' : ''}`;
        const badge = document.createElement('div');
        badge.className = `mlog-code${pct >= 100 ? ' on' : ''}`;
        badge.textContent = `${pct}%`;
        const info = document.createElement('div');
        info.className = 'mlog-info';
        const nm = document.createElement('div');
        nm.className = 'mlog-name';
        nm.textContent = KNOWLEDGE_DOMAIN_LABELS[dom];
        const meta = document.createElement('div');
        meta.className = 'mlog-meta';
        meta.textContent = `${stat.mastered}/${stat.total} MASTERED`;
        info.append(nm, meta);
        row.append(badge, info);
        body.appendChild(row);
      }

      const pilHdr = document.createElement('div');
      pilHdr.className = 'mlog-section-lbl';
      pilHdr.textContent = 'MASTERY BY PILLAR';
      body.appendChild(pilHdr);

      const pillars: readonly KnowledgePillar[] = ['mitre_ttp', 'apt_malware', 'tool_cli', 'triage_log'];
      for (const pil of pillars) {
        const stat = kSum.byPillar[pil];
        const pct = stat.total > 0 ? Math.round((stat.mastered / stat.total) * 100) : 0;
        const row = document.createElement('div');
        row.className = `mlog-row compact${pct >= 100 ? ' unlocked' : ''}`;
        const badge = document.createElement('div');
        badge.className = `mlog-code${pct >= 100 ? ' on' : ''}`;
        badge.textContent = `${stat.mastered}/${stat.total}`;
        const info = document.createElement('div');
        info.className = 'mlog-info';
        const nm = document.createElement('div');
        nm.className = 'mlog-name';
        nm.textContent = KNOWLEDGE_PILLAR_LABELS[pil];
        const meta = document.createElement('div');
        meta.className = 'mlog-meta';
        meta.textContent = `${pct}% MASTERED`;
        info.append(nm, meta);
        row.append(badge, info);
        body.appendChild(row);
      }
    }

    card.appendChild(body);
    backdrop.appendChild(card);
    this.root.appendChild(backdrop);
  }
}
