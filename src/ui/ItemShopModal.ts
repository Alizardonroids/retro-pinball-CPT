import type { RetroAudio } from '../audio/RetroAudio';
import {
  getPerksForTable,
  MAX_EQUIPPED_PERKS,
  type ToolsetPerkSpec,
} from '../config/cptConfig';
import { TABLE_CATALOG, type TableSlotId } from '../config/tables';
import type { GameState } from '../game/GameState';
import type { Table1Engine } from '../game/tables/Table1Engine';
import { haptics } from '../input/HapticsManager';

function formatCredits(amount: number): string {
  return `CR ${amount.toLocaleString('en-US')}`;
}

/**
 * Passive Lockable Toolset Perk Rack (replaces baseline Item Shop).
 * Per-table isolated Credit wallet & unlocks with a 4-slot active locked loadout.
 * Supports both in-table Shop-door access (ejects ball on close) and standalone
 * access from the Mission Carousel / Pause menu.
 */
export class ItemShopModal {
  private readonly root: HTMLElement;
  private readonly engine: Table1Engine;
  private readonly state: GameState;
  private readonly audio: RetroAudio;

  private isOpen = false;
  private standaloneTableId: TableSlotId | null = null;
  private standaloneOnClose: (() => void) | null = null;
  private selectedIndex = 0;
  private feedback: { headline: string; detail: string; tone?: 'ok' | 'warn' } | null = null;
  private onUpgradeCoreSelected: (() => void) | null = null;

  setOnUpgradeCoreSelected(cb: () => void): void {
    this.onUpgradeCoreSelected = cb;
  }

  private readonly onRootPointerDown = (e: Event): void => {
    e.stopPropagation();
  };

  constructor(
    root: HTMLElement,
    engine: Table1Engine,
    state: GameState,
    audio: RetroAudio,
  ) {
    this.root = root;
    this.engine = engine;
    this.state = state;
    this.audio = audio;
    this.root.addEventListener('pointerdown', this.onRootPointerDown);
  }

  private getTargetTableId(): TableSlotId {
    return this.standaloneTableId ?? this.state.activeTableId;
  }

  getIsOpen(): boolean {
    return this.isOpen;
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    if (!this.isOpen) return;
    if (e.code === 'Escape') {
      e.preventDefault();
      this.closeAndEject();
      return;
    }
    const list = getPerksForTable(this.getTargetTableId());
    if (e.code === 'ArrowUp' || e.code === 'KeyW') {
      e.preventDefault();
      this.selectedIndex = (this.selectedIndex - 1 + list.length) % list.length;
      this.feedback = null;
      this.render();
      return;
    }
    if (e.code === 'ArrowDown' || e.code === 'KeyS') {
      e.preventDefault();
      this.selectedIndex = (this.selectedIndex + 1) % list.length;
      this.feedback = null;
      this.render();
      return;
    }
    if (e.code === 'Enter') {
      e.preventDefault();
      const spec = list[this.selectedIndex];
      if (spec) this.handlePerkAction(spec);
    }
  };

  open(): void {
    this.standaloneTableId = null;
    this.standaloneOnClose = null;
    if (!this.isOpen) {
      window.addEventListener('keydown', this.onKeyDown);
    }
    this.isOpen = true;
    this.selectedIndex = 0;
    this.feedback = {
      headline: 'CPT TOOLSET RACK',
      detail: `Unlock perks & lock up to ${MAX_EQUIPPED_PERKS} active passive mods.`,
      tone: 'ok',
    };
    this.root.classList.remove('hidden');
    this.render();
  }

  openStandalone(tableId: TableSlotId, onClose?: () => void): void {
    this.standaloneTableId = tableId;
    this.standaloneOnClose = onClose ?? null;
    if (!this.isOpen) {
      window.addEventListener('keydown', this.onKeyDown);
    }
    this.isOpen = true;
    this.selectedIndex = 0;
    const spec = TABLE_CATALOG.find((t) => t.id === tableId);
    this.feedback = {
      headline: `${spec?.title ?? tableId.toUpperCase()} ARMORY`,
      detail: `Isolated wallet · Lock up to ${MAX_EQUIPPED_PERKS} passive perks.`,
      tone: 'ok',
    };
    this.root.classList.remove('hidden');
    this.render();
  }

  closeAndEject(): void {
    if (!this.isOpen) return;
    const wasStandalone = this.standaloneTableId !== null;
    const cb = this.standaloneOnClose;
    this.forceClose();
    if (wasStandalone) {
      cb?.();
    } else {
      this.engine.ejectFromItemShop();
    }
  }

  suspendForSubModal(): void {
    if (!this.isOpen) return;
    this.isOpen = false;
    window.removeEventListener('keydown', this.onKeyDown);
    this.root.classList.add('hidden');
    this.root.replaceChildren();
  }

  resumeFromSubModal(feedback?: { headline: string; detail: string }): void {
    if (!this.isOpen) {
      window.addEventListener('keydown', this.onKeyDown);
    }
    this.isOpen = true;
    this.feedback = feedback ? { ...feedback, tone: 'ok' } : null;
    this.root.classList.remove('hidden');
    this.render();
  }

  forceClose(): void {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.standaloneTableId = null;
    this.standaloneOnClose = null;
    window.removeEventListener('keydown', this.onKeyDown);
    this.audio.stopItemShopMusic();
    this.root.classList.add('hidden');
    this.root.replaceChildren();
  }

  destroy(): void {
    this.forceClose();
    this.root.removeEventListener('pointerdown', this.onRootPointerDown);
  }

  private handlePerkAction(spec: ToolsetPerkSpec): void {
    const tid = this.getTargetTableId();
    const store = this.state.toolsetStore;
    haptics.triggerGesture('light');

    if (!store.isUnlocked(spec.id, tid)) {
      const res = store.unlockPerk(spec.id, tid);
      if (!res.ok) {
        this.audio.playMenuTick?.();
        this.feedback = {
          headline: 'INSUFFICIENT CREDITS',
          detail: `Need ${formatCredits(spec.cost)} to unlock ${spec.name}.`,
          tone: 'warn',
        };
        this.render();
        return;
      }
      this.audio.playItemShopBuy();
      if (tid === this.state.activeTableId) {
        this.engine.syncHardwareMods();
      }
      this.feedback = {
        headline: `UNLOCKED: ${spec.name}`,
        detail: res.autoEquipped
          ? 'Locked into an active loadout slot!'
          : `Loadout full (${MAX_EQUIPPED_PERKS}/${MAX_EQUIPPED_PERKS}). Unlock a slot to equip.`,
        tone: 'ok',
      };
      this.render();
      return;
    }

    const res = store.toggleLockPerk(spec.id, tid);
    if (!res.ok && res.reason === 'SLOTS_FULL') {
      this.audio.playMenuTick?.();
      this.feedback = {
        headline: `LOADOUT FULL (${MAX_EQUIPPED_PERKS}/${MAX_EQUIPPED_PERKS})`,
        detail: 'Unequip an active perk first to lock this modifier.',
        tone: 'warn',
      };
      this.render();
      return;
    }
    this.audio.playMenuTick?.();
    if (tid === this.state.activeTableId) {
      this.engine.syncHardwareMods();
    }
    this.feedback = {
      headline: res.equipped ? `LOCKED IN: ${spec.name}` : `UNLOCKED SLOT: ${spec.name}`,
      detail: spec.description,
      tone: 'ok',
    };
    this.render();
  }

  private render(): void {
    if (!this.isOpen) return;
    const tid = this.getTargetTableId();
    const tableSpec = TABLE_CATALOG.find((t) => t.id === tid) ?? TABLE_CATALOG[0];
    const store = this.state.toolsetStore;
    const perks = getPerksForTable(tid);
    const equipped = store.getEquippedPerks(tid);
    const balance = store.getBalanceForTable(tid);

    this.root.replaceChildren();

    const backdrop = document.createElement('div');
    backdrop.className = 'mart-backdrop';

    const card = document.createElement('div');
    card.className = 'mart-card toolset-card';

    // Header
    const header = document.createElement('div');
    header.className = 'mart-header';
    const titleWrap = document.createElement('div');
    titleWrap.className = 'toolset-title-wrap';
    const title = document.createElement('div');
    title.className = 'mart-title';
    title.textContent = '⚙ TOOLSET RACK';
    const sub = document.createElement('div');
    sub.className = 'toolset-subtitle';
    sub.textContent = `${tableSpec.title} · ${perks.length} PERKS`;
    titleWrap.append(title, sub);

    const balPill = document.createElement('div');
    balPill.className = 'mart-money-pill';
    balPill.textContent = formatCredits(balance);
    header.append(titleWrap, balPill);
    card.appendChild(header);

    // 4-Slot Active Loadout Bar
    const slotBar = document.createElement('div');
    slotBar.className = 'toolset-slot-bar';
    const slotLbl = document.createElement('span');
    slotLbl.className = 'toolset-slot-lbl';
    slotLbl.textContent = `ACTIVE SLOTS ${equipped.length}/${MAX_EQUIPPED_PERKS}`;
    const slotChips = document.createElement('div');
    slotChips.className = 'toolset-slot-chips';
    for (let i = 0; i < MAX_EQUIPPED_PERKS; i++) {
      const id = equipped[i];
      const spec = id ? perks.find((p) => p.id === id) : undefined;
      const chip = document.createElement('span');
      chip.className = `toolset-slot-chip${spec ? ' filled' : ''}`;
      chip.textContent = spec ? spec.shortTag : 'EMPTY';
      slotChips.appendChild(chip);
    }
    slotBar.append(slotLbl, slotChips);
    card.appendChild(slotBar);

    // Feedback strip
    if (this.feedback) {
      const fb = document.createElement('div');
      fb.className = `toolset-feedback${this.feedback.tone === 'warn' ? ' warn' : ''}`;
      const fbH = document.createElement('strong');
      fbH.textContent = this.feedback.headline;
      const fbD = document.createElement('span');
      fbD.textContent = this.feedback.detail;
      fb.append(fbH, fbD);
      card.appendChild(fb);
    }

    // Perk List
    const list = document.createElement('div');
    list.className = 'toolset-list';
    perks.forEach((spec, idx) => {
      const unlocked = store.isUnlocked(spec.id, tid);
      const isEq = store.isEquipped(spec.id, tid);
      const canAfford = balance >= spec.cost;

      const row = document.createElement('div');
      row.className = `toolset-row${idx === this.selectedIndex ? ' selected' : ''}${isEq ? ' equipped' : ''}`;
      row.addEventListener('click', () => {
        this.selectedIndex = idx;
        this.handlePerkAction(spec);
      });

      const left = document.createElement('div');
      left.className = 'toolset-row-info';
      const top = document.createElement('div');
      top.className = 'toolset-row-top';
      const name = document.createElement('span');
      name.className = 'toolset-row-name';
      name.textContent = spec.name;
      const cat = document.createElement('span');
      cat.className = `toolset-cat cat-${spec.category.toLowerCase()}`;
      cat.textContent = spec.category;
      top.append(name, cat);
      const desc = document.createElement('div');
      desc.className = 'toolset-row-desc';
      desc.textContent = spec.description;
      left.append(top, desc);

      const actionBtn = document.createElement('button');
      actionBtn.type = 'button';
      if (!unlocked) {
        actionBtn.className = `toolset-act-btn buy${canAfford ? '' : ' disabled'}`;
        actionBtn.textContent = formatCredits(spec.cost);
      } else if (isEq) {
        actionBtn.className = 'toolset-act-btn locked';
        actionBtn.textContent = 'LOCKED ✓';
      } else {
        actionBtn.className = 'toolset-act-btn equip';
        actionBtn.textContent = 'EQUIP';
      }
      actionBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.selectedIndex = idx;
        this.handlePerkAction(spec);
      });

      row.append(left, actionBtn);
      list.appendChild(row);
    });
    card.appendChild(list);

    // Footer
    const footer = document.createElement('div');
    footer.className = 'mart-footer';
    const leaveBtn = document.createElement('button');
    leaveBtn.type = 'button';
    leaveBtn.className = 'mart-leave-btn';
    leaveBtn.textContent = this.standaloneTableId ? 'DONE' : 'LEAVE RACK';
    leaveBtn.addEventListener('click', () => this.closeAndEject());
    footer.appendChild(leaveBtn);

    if (this.onUpgradeCoreSelected && !this.standaloneTableId) {
      // Kept for type-compat; upgrade trigger remains available in-table
    }

    card.appendChild(footer);
    backdrop.appendChild(card);
    this.root.appendChild(backdrop);
  }
}
