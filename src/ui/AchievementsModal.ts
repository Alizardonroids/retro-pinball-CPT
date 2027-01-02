import type { RetroAudio } from '../audio/RetroAudio';
import type { TableSlotId } from '../config/tables';
import type { GameState } from '../game/GameState';
import { TABLE1_SPECIMEN_ROSTER } from '../game/Table1CompendiumData';
import { TABLE2_SPECIMEN_ROSTER } from '../game/Table2CompendiumData';
import { TABLE3_SPECIMEN_ROSTER } from '../game/Table3CompendiumData';
import { TABLE4_SPECIMEN_ROSTER } from '../game/Table4CompendiumData';
import { TABLE5_SPECIMEN_ROSTER } from '../game/Table5CompendiumData';
import type { CompendiumEntryState, SpecimenRarity } from '../game/types';
import {
  getSpecimenAtlasDataUrl,
  onSpecimenAtlasReady,
  preloadSpecimenAtlas,
} from '../render/SpecimenAtlasRenderer';

type ThreatIntelTableId = 'table1' | 'table2' | 'table3' | 'table4' | 'table5';

interface ThreatIntelEntrySpec {
  readonly id: string;
  readonly entryNumber: string;
  readonly name: string;
  readonly rarity: SpecimenRarity;
  readonly flavorText: string;
}

const THREAT_INTEL_TABS: readonly {
  readonly id: ThreatIntelTableId;
  readonly label: string;
  readonly total: number;
}[] = [
  { id: 'table1', label: 'HUNT', total: TABLE1_SPECIMEN_ROSTER.length },
  { id: 'table2', label: 'PENTEST', total: TABLE2_SPECIMEN_ROSTER.length },
  { id: 'table3', label: 'IR', total: TABLE3_SPECIMEN_ROSTER.length },
  { id: 'table4', label: 'MOCK', total: TABLE4_SPECIMEN_ROSTER.length },
  { id: 'table5', label: 'OT/ICS', total: TABLE5_SPECIMEN_ROSTER.length },
];

export interface ThreatIntelCaptureSummary {
  readonly caught: number;
  readonly seen: number;
  readonly variants: number;
  readonly total: number;
  readonly percent: number;
}

/**
 * Aggregated live capture statistics across all 5 active CPT mission tables (141 encounters).
 */
export function getThreatIntelCaptureSummary(state: GameState): ThreatIntelCaptureSummary {
  const stats = [
    state.table1Compendium.getStats(),
    state.table2Compendium.getStats(),
    state.table3Compendium.getStats(),
    state.table4Compendium.getStats(),
    state.table5Compendium.getStats(),
  ];
  let caught = 0;
  let seen = 0;
  let variants = 0;
  let total = 0;
  for (const s of stats) {
    caught += s.caught;
    seen += s.seen;
    variants += s.variants;
    total += s.total;
  }
  return {
    caught,
    seen,
    variants,
    total,
    percent: total > 0 ? Math.round((caught / total) * 100) : 0,
  };
}

function getTableRoster(tableId: ThreatIntelTableId): readonly ThreatIntelEntrySpec[] {
  if (tableId === 'table1') return TABLE1_SPECIMEN_ROSTER;
  if (tableId === 'table2') return TABLE2_SPECIMEN_ROSTER;
  if (tableId === 'table3') return TABLE3_SPECIMEN_ROSTER;
  if (tableId === 'table4') return TABLE4_SPECIMEN_ROSTER;
  return TABLE5_SPECIMEN_ROSTER;
}

function getTableStats(state: GameState, tableId: ThreatIntelTableId) {
  if (tableId === 'table1') return state.table1Compendium.getStats();
  if (tableId === 'table2') return state.table2Compendium.getStats();
  if (tableId === 'table3') return state.table3Compendium.getStats();
  if (tableId === 'table4') return state.table4Compendium.getStats();
  return state.table5Compendium.getStats();
}

function getTableEntry(
  state: GameState,
  tableId: ThreatIntelTableId,
  id: string,
): CompendiumEntryState {
  if (tableId === 'table1') {
    return state.table1Compendium.getEntry(id as Parameters<typeof state.table1Compendium.getEntry>[0]);
  }
  if (tableId === 'table2') {
    return state.table2Compendium.getEntry(id as Parameters<typeof state.table2Compendium.getEntry>[0]);
  }
  if (tableId === 'table3') {
    return state.table3Compendium.getEntry(id as Parameters<typeof state.table3Compendium.getEntry>[0]);
  }
  if (tableId === 'table4') {
    return state.table4Compendium.getEntry(id as Parameters<typeof state.table4Compendium.getEntry>[0]);
  }
  return state.table5Compendium.getEntry(id as Parameters<typeof state.table5Compendium.getEntry>[0]);
}

function isActiveIntelTable(id?: TableSlotId): id is ThreatIntelTableId {
  return (
    id === 'table1' ||
    id === 'table2' ||
    id === 'table3' ||
    id === 'table4' ||
    id === 'table5'
  );
}

/**
 * THREAT INTEL modal: Capture Mechanic Compendium browsing all 141
 * Malware, OpFor & APT encounters across all 5 active CPT mission tables.
 */
export class AchievementsModal {
  private readonly root: HTMLElement;
  private readonly state: GameState;
  private readonly audio: RetroAudio;
  private isOpen = false;
  private activeTableTab: ThreatIntelTableId = 'table1';
  private onCloseCb: (() => void) | null = null;
  private unsubAtlas: (() => void) | null = null;

  constructor(root: HTMLElement, state: GameState, audio: RetroAudio) {
    this.root = root;
    this.state = state;
    this.audio = audio;
  }

  getIsOpen(): boolean {
    return this.isOpen;
  }

  open(tableIdOrClose?: TableSlotId | (() => void), onClose?: () => void): void {
    if (typeof tableIdOrClose === 'function') {
      this.onCloseCb = tableIdOrClose;
    } else {
      if (isActiveIntelTable(tableIdOrClose)) {
        this.activeTableTab = tableIdOrClose;
      } else if (isActiveIntelTable(this.state.activeTableId)) {
        this.activeTableTab = this.state.activeTableId;
      }
      this.onCloseCb = onClose ?? null;
    }
    if (!this.isOpen) {
      window.addEventListener('keydown', this.onKeyDown);
      this.unsubAtlas = onSpecimenAtlasReady(() => {
        if (this.isOpen) this.render();
      });
    }
    preloadSpecimenAtlas(this.activeTableTab);
    this.isOpen = true;
    this.root.classList.remove('hidden');
    this.render();
  }

  close(): void {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.unsubAtlas?.();
    this.unsubAtlas = null;
    window.removeEventListener('keydown', this.onKeyDown);
    this.root.classList.add('hidden');
    this.root.replaceChildren();
    const cb = this.onCloseCb;
    this.onCloseCb = null;
    cb?.();
  }

  destroy(): void {
    this.close();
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
    const summary = getThreatIntelCaptureSummary(this.state);

    this.root.replaceChildren();

    const backdrop = document.createElement('div');
    backdrop.className = 'ach-backdrop';
    backdrop.addEventListener('pointerdown', (e) => e.stopPropagation());
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) this.close();
    });

    const card = document.createElement('div');
    card.className = 'ach-card t-intel-card';

    const header = document.createElement('div');
    header.className = 'ach-header';
    const title = document.createElement('span');
    title.className = 'ach-title';
    title.textContent = '★ THREAT INTEL';
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'ach-close-btn';
    closeBtn.textContent = 'CLOSE';
    closeBtn.addEventListener('click', () => this.close());
    header.append(title, closeBtn);
    card.appendChild(header);

    const summaryEl = document.createElement('div');
    summaryEl.className = 'ach-summary';

    const summaryTop = document.createElement('div');
    summaryTop.className = 'ach-summary-top';
    const capTxt = document.createElement('span');
    capTxt.textContent = `CAPTURED: ${summary.caught} / ${summary.total} (${summary.percent}%)`;

    const subCounts = document.createElement('span');
    subCounts.className = 'ach-medal-counts';
    const seenSpan = document.createElement('span');
    seenSpan.className = 'ach-tier-silver';
    seenSpan.textContent = `SEEN:${summary.seen}`;
    const varSpan = document.createElement('span');
    varSpan.className = 'ach-tier-gold';
    varSpan.textContent = `★VAR:${summary.variants}`;
    subCounts.append(seenSpan, varSpan);
    summaryTop.append(capTxt, subCounts);

    const barTrack = document.createElement('div');
    barTrack.className = 'ach-bar-track';
    const barFill = document.createElement('div');
    barFill.className = 'ach-bar-fill';
    barFill.style.width = `${summary.percent}%`;
    barTrack.appendChild(barFill);

    summaryEl.append(summaryTop, barTrack);
    card.appendChild(summaryEl);

    const tabs = document.createElement('div');
    tabs.className = 'ach-tabs t-intel-tabs';
    for (const tab of THREAT_INTEL_TABS) {
      const ts = getTableStats(this.state, tab.id);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `ach-tab${this.activeTableTab === tab.id ? ' active' : ''}`;
      btn.textContent = `${tab.label} (${ts.caught}/${tab.total})`;
      btn.addEventListener('click', () => {
        if (this.activeTableTab === tab.id) return;
        this.activeTableTab = tab.id;
        preloadSpecimenAtlas(tab.id);
        this.audio.playMenuTick?.();
        this.render();
      });
      tabs.appendChild(btn);
    }
    card.appendChild(tabs);

    const list = document.createElement('div');
    list.className = 'ach-list';
    const roster = getTableRoster(this.activeTableTab);

    for (const spec of roster) {
      const entry = getTableEntry(this.state, this.activeTableTab, spec.id);
      const identified = entry.seen || entry.caught;

      const row = document.createElement('div');
      row.className = `ach-item t-intel-row${entry.caught ? ' unlocked' : entry.seen ? ' seen' : ''}`;

      const spriteBox = document.createElement('div');
      spriteBox.className = `t-intel-sprite-box${entry.caught ? ' caught' : entry.seen ? ' seen' : ''}`;
      const spriteUrl = getSpecimenAtlasDataUrl(this.activeTableTab, spec.id, {
        silhouette: !identified,
        silhouetteColor: '#2a3548',
        isVariant: entry.variantCaught,
      });
      if (spriteUrl) {
        const img = document.createElement('img');
        img.className = 't-intel-sprite-img';
        img.src = spriteUrl;
        img.alt = identified ? spec.name : 'Unknown threat';
        spriteBox.appendChild(img);
      }
      const badge = document.createElement('span');
      badge.className = `t-intel-num${entry.caught ? ' caught' : entry.seen ? ' seen' : ''}`;
      badge.textContent = spec.entryNumber;
      spriteBox.appendChild(badge);

      const body = document.createElement('div');
      body.className = 'ach-info';

      const nameRow = document.createElement('div');
      nameRow.className = 'ach-name-row';
      const nameSpan = document.createElement('span');
      nameSpan.className = 'ach-name';
      nameSpan.textContent = identified ? spec.name : '??? CLASSIFIED';

      const statusPill = document.createElement('span');
      statusPill.className = `t-intel-status${entry.caught ? ' caught' : entry.seen ? ' seen' : ''}`;
      statusPill.textContent = entry.caught
        ? `✓ ${entry.caughtCount}x`
        : entry.seen
          ? 'SEEN'
          : 'UNSEEN';
      nameRow.append(nameSpan, statusPill);

      const descRow = document.createElement('div');
      descRow.className = 'ach-desc';
      descRow.textContent = identified
        ? spec.flavorText
        : 'Trigger Capture Mode on this table to identify this threat.';

      const metaRow = document.createElement('div');
      metaRow.className = 't-intel-meta-row';
      const raritySpan = document.createElement('span');
      raritySpan.className = `t-intel-rarity rar-${spec.rarity.toLowerCase()}`;
      raritySpan.textContent = spec.rarity;
      metaRow.appendChild(raritySpan);

      if (entry.variantCaught) {
        const varPill = document.createElement('span');
        varPill.className = 't-intel-var-pill';
        varPill.textContent = '★ VARIANT';
        metaRow.appendChild(varPill);
      }

      body.append(nameRow, descRow, metaRow);
      row.append(spriteBox, body);
      list.appendChild(row);
    }

    card.appendChild(list);
    backdrop.appendChild(card);
    this.root.appendChild(backdrop);
  }
}
