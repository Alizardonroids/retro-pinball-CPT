import { getOtIcsSiteSpec, OT_ICS_SITES } from '../config/cptConfig';
import { MITRE_TTP_CATALOG } from '../config/mitreCatalog';
import { TABLE_CATALOG, type TableSlotId } from '../config/tables';
import type { GameState } from '../game/GameState';
import type { Table1Engine } from '../game/tables/Table1Engine';

type LogTab = 'grades' | 'aars' | 'mitre';

/**
 * Repurposed Compendium modal -> CPT Mission Log & MITRE TTP Codex.
 * Displays persisted S/A/B/C Log Grades (by table + all 5 OT/ICS sites),
 * recent After Action Reports, and all 22 MITRE ATT&CK / ICS T-codes.
 */
export class CompendiumModal {
  private readonly root: HTMLElement;
  private readonly engine: Table1Engine;
  private readonly state: GameState;

  private isOpen = false;
  private activeTab: LogTab = 'grades';
  private pausedByUs = false;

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
    title.textContent = '📋 MISSION LOG & CODEX';
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'ach-close-btn';
    closeBtn.textContent = 'CLOSE';
    closeBtn.addEventListener('click', () => this.close());
    header.append(title, closeBtn);
    card.appendChild(header);

    const tabs = document.createElement('div');
    tabs.className = 'ach-tabs mlog-tabs';
    const tabDefs: { id: LogTab; label: string }[] = [
      { id: 'grades', label: 'GRADES' },
      { id: 'aars', label: 'AAR HISTORY' },
      { id: 'mitre', label: 'MITRE TTPs' },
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

    if (this.activeTab === 'grades') {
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
          const siteStr = entry.otSiteId ? ` · ${getOtIcsSiteSpec(entry.otSiteId).shortName}` : '';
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
    } else {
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
    }

    card.appendChild(body);
    backdrop.appendChild(card);
    this.root.appendChild(backdrop);
  }
}
