import type { RetroAudio } from '../audio/RetroAudio';
import {
  getConsumablesForTable,
  getFieldConsumableSpec,
  getPerksForTable,
  MAX_POCKET_CONSUMABLES,
  type FieldConsumableSpec,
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
 * Pelican Case Toolset & On-Table Armory modal.
 * - `open()` (on-table Armory ONLY): purchasing & equip/lock toggling enabled.
 * - `openStandalone()` (Pause Menu, Selection Screen, Game Over): equip/lock-only;
 *   owned perks sort to the top, unpurchased perks require visiting the Armory.
 */
export class ItemShopModal {
  private readonly root: HTMLElement;
  private readonly engine: Table1Engine;
  private readonly state: GameState;
  private readonly audio: RetroAudio;

  private isOpen = false;
  private allowPurchase = true;
  private activeTab: 'equippables' | 'consumables' = 'equippables';
  private standaloneTableId: TableSlotId | null = null;
  private standaloneOnClose: (() => void) | null = null;
  private selectedIndex = 0;
  private feedback: { headline: string; detail: string; tone?: 'ok' | 'warn' } | null = null;
  private onUpgradeCoreSelected: (() => void) | null = null;
  private onIntelBounty: (() => void) | null = null;
  private bountyUsedThisVisit = false;

  setOnUpgradeCoreSelected(cb: () => void): void {
    this.onUpgradeCoreSelected = cb;
  }

  setOnIntelBounty(cb: (() => void) | null): void {
    this.onIntelBounty = cb;
  }

  markIntelBountyUsed(): void {
    this.bountyUsedThisVisit = true;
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

  private getOrderedPerks(tableId: TableSlotId): ToolsetPerkSpec[] {
    const perks = [...getPerksForTable(tableId)];
    if (this.allowPurchase) return perks;
    const store = this.state.toolsetStore;
    return perks.sort((a, b) => {
      const aEq = store.isEquipped(a.id, tableId) ? 2 : store.isUnlocked(a.id, tableId) ? 1 : 0;
      const bEq = store.isEquipped(b.id, tableId) ? 2 : store.isUnlocked(b.id, tableId) ? 1 : 0;
      return bEq - aEq;
    });
  }

  getIsOpen(): boolean {
    return this.isOpen;
  }

  isPurchaseAllowed(): boolean {
    return this.allowPurchase;
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    if (!this.isOpen) return;
    if (e.code === 'Escape') {
      e.preventDefault();
      this.closeAndEject();
      return;
    }
    const list = this.getOrderedPerks(this.getTargetTableId());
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

  /**
   * On-table Armory entry ONLY: purchasing and equip/lock toggling both enabled.
   */
  open(): void {
    this.standaloneTableId = null;
    this.standaloneOnClose = null;
    this.allowPurchase = true;
    this.activeTab = 'equippables';
    this.bountyUsedThisVisit = false;
    if (!this.isOpen) {
      window.addEventListener('keydown', this.onKeyDown);
    }
    this.isOpen = true;
    this.selectedIndex = 0;
    this.feedback = {
      headline: 'TABLE ARMORY',
      detail: `Pelican Case mods & Table-Unique Field Consumables.`,
      tone: 'ok',
    };
    this.root.classList.remove('hidden');
    this.render();
  }

  /**
   * Standalone Pelican Case Toolset (Pause Menu, Selection Screen, Game Over):
   * Equip/lock-only for owned perks. Unpurchased perks require visiting the on-table Armory.
   */
  openStandalone(tableId: TableSlotId, onClose?: () => void): void {
    this.standaloneTableId = tableId;
    this.standaloneOnClose = onClose ?? null;
    this.allowPurchase = false;
    this.activeTab = 'equippables';
    if (!this.isOpen) {
      window.addEventListener('keydown', this.onKeyDown);
    }
    this.isOpen = true;
    this.selectedIndex = 0;
    this.feedback = {
      headline: 'PELICAN CASE (EQUIP ONLY)',
      detail: 'Toggle owned perks · Visit table Armory to buy new gear.',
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
    this.allowPurchase = true;
    window.removeEventListener('keydown', this.onKeyDown);
    this.audio.stopItemShopMusic();
    this.root.classList.add('hidden');
    this.root.replaceChildren();
  }

  destroy(): void {
    this.forceClose();
    this.root.removeEventListener('pointerdown', this.onRootPointerDown);
  }

  private handleSlotExpansionAction(): void {
    const tid = this.getTargetTableId();
    const store = this.state.toolsetStore;
    haptics.triggerGesture('light');

    const nextCost = store.getNextSlotUpgradeCost(tid);
    const maxCap = store.getMaxPossibleSlots(tid);
    if (nextCost === null) {
      this.audio.playUiDenied?.();
      this.feedback = {
        headline: `MAX CAPACITY (${maxCap}/${maxCap})`,
        detail: 'All Pelican Case slots for this table are already unlocked.',
        tone: 'ok',
      };
      this.render();
      return;
    }

    if (!this.allowPurchase) {
      this.audio.playUiDenied?.();
      this.feedback = {
        headline: 'ARMORY REQUIRED',
        detail: 'Visit the on-table Armory to purchase a Pelican Foam Insert (+1 Slot).',
        tone: 'warn',
      };
      this.render();
      return;
    }

    const res = store.purchaseEquipSlot(tid);
    if (!res.ok) {
      this.audio.playUiDenied?.();
      this.feedback = {
        headline: res.reason === 'maxed' ? `MAX CAPACITY (${maxCap}/${maxCap})` : 'INSUFFICIENT CREDITS',
        detail:
          res.reason === 'maxed'
            ? 'All Pelican Case slots for this table are already unlocked.'
            : `Need ${formatCredits(res.cost)} to install a +1 Slot Foam Insert.`,
        tone: 'warn',
      };
      this.render();
      return;
    }

    this.audio.playItemShopBuy();
    this.feedback = {
      headline: `SLOT EXPANDED (${res.newMaxSlots}/${maxCap})`,
      detail: `Pelican Case now holds up to ${res.newMaxSlots} active perks on this table!`,
      tone: 'ok',
    };
    this.render();
  }

  private handlePerkAction(spec: ToolsetPerkSpec): void {
    const tid = this.getTargetTableId();
    const store = this.state.toolsetStore;
    const maxSlots = store.getMaxEquippedPerks(tid);
    haptics.triggerGesture('light');

    if (!store.isUnlocked(spec.id, tid)) {
      if (!this.allowPurchase) {
        this.audio.playUiDenied?.();
        this.feedback = {
          headline: 'ARMORY REQUIRED',
          detail: `Visit the on-table Armory to purchase ${spec.name}.`,
          tone: 'warn',
        };
        this.render();
        return;
      }
      const res = store.unlockPerk(spec.id, tid);
      if (!res.ok) {
        this.audio.playUiDenied?.();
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
          ? 'Locked into an active Pelican Case slot!'
          : `Loadout full (${maxSlots}/${maxSlots}). Unlock a slot to equip.`,
        tone: 'ok',
      };
      this.render();
      return;
    }

    const res = store.toggleLockPerk(spec.id, tid);
    if (!res.ok && res.reason === 'SLOTS_FULL') {
      this.audio.playUiDenied?.();
      this.feedback = {
        headline: `CASE FULL (${maxSlots}/${maxSlots})`,
        detail: 'Unequip an active perk or buy a +1 Slot Insert.',
        tone: 'warn',
      };
      this.render();
      return;
    }
    this.audio.playPerkToggle?.(Boolean(res.equipped));
    if (tid === this.state.activeTableId) {
      this.engine.syncHardwareMods();
    }
    this.feedback = {
      headline: res.equipped ? `LOCKED IN: ${spec.name}` : `REMOVED: ${spec.name}`,
      detail: spec.description,
      tone: 'ok',
    };
    this.render();
  }

  private handleConsumableAction(spec: FieldConsumableSpec): void {
    haptics.triggerGesture('light');
    if (!this.allowPurchase) {
      this.audio.playUiDenied?.();
      this.feedback = {
        headline: 'ARMORY REQUIRED',
        detail: `Visit the on-table Armory to acquire ${spec.name}.`,
        tone: 'warn',
      };
      this.render();
      return;
    }
    const res = this.state.purchaseFieldConsumable(spec.id);
    if (!res.ok) {
      this.audio.playUiDenied?.();
      this.feedback =
        res.reason === 'LOCKED IN POST-MISSION'
          ? {
              headline: 'LOCKED IN POST-MISSION',
              detail: 'Task-advancing consumables cannot be purchased during Post-Mission finale tasks.',
              tone: 'warn',
            }
          : {
              headline: res.reason ?? 'UNAVAILABLE',
              detail: spec.description,
              tone: 'warn',
            };
      this.render();
      return;
    }
    this.audio.playItemShopBuy();
    this.engine.syncHardwareMods();
    this.feedback = {
      headline: `${spec.trigger === 'pocket' ? 'STOWED' : 'ACTIVE'}: ${spec.name}`,
      detail: res.detail ?? spec.shortEffect,
      tone: 'ok',
    };
    this.render();
  }

  private render(): void {
    if (!this.isOpen) return;
    const tid = this.getTargetTableId();
    const tableSpec = TABLE_CATALOG.find((t) => t.id === tid) ?? TABLE_CATALOG[0];
    const store = this.state.toolsetStore;
    const perks = this.getOrderedPerks(tid);
    const equipped = store.getEquippedPerks(tid);
    const maxSlots = store.getMaxEquippedPerks(tid);
    const maxPossibleSlots = store.getMaxPossibleSlots(tid);
    const nextSlotCost = store.getNextSlotUpgradeCost(tid);
    const balance = store.getBalanceForTable(tid);
    const showTabs = this.allowPurchase;
    const showingConsumables = showTabs && this.activeTab === 'consumables';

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
    title.textContent = this.allowPurchase
      ? '⚙ ARMORY'
      : '⚙ PELICAN CASE TOOLSET';
    const sub = document.createElement('div');
    sub.className = 'toolset-subtitle';
    sub.textContent = this.allowPurchase
      ? `${tableSpec.title} · CASE & CONSUMABLES`
      : `${tableSpec.title} · EQUIP OWNED ONLY`;
    titleWrap.append(title, sub);

    const balPill = document.createElement('div');
    balPill.className = 'mart-money-pill';
    balPill.textContent = formatCredits(balance);
    header.append(titleWrap, balPill);
    card.appendChild(header);

    // Two-tab switcher in On-Table Armory mode
    if (showTabs) {
      const tabs = document.createElement('div');
      tabs.className = 'armory-tabs';
      const eqTab = document.createElement('button');
      eqTab.type = 'button';
      eqTab.className = `armory-tab${!showingConsumables ? ' active' : ''}`;
      eqTab.textContent = `PELICAN CASE (${equipped.length}/${maxSlots})`;
      eqTab.addEventListener('click', () => {
        if (this.activeTab === 'equippables') return;
        this.activeTab = 'equippables';
        this.selectedIndex = 0;
        this.feedback = null;
        this.audio.playMenuTick?.();
        this.render();
      });

      const conTab = document.createElement('button');
      conTab.type = 'button';
      conTab.className = `armory-tab${showingConsumables ? ' active' : ''}`;
      conTab.textContent = `CONSUMABLES (${this.state.pocketConsumables.length}/${MAX_POCKET_CONSUMABLES})`;
      conTab.addEventListener('click', () => {
        if (this.activeTab === 'consumables') return;
        this.activeTab = 'consumables';
        this.selectedIndex = 0;
        this.feedback = null;
        this.audio.playMenuTick?.();
        this.render();
      });

      tabs.append(eqTab, conTab);
      card.appendChild(tabs);
    }

    // Active Slot Bar (Pelican Case) OR Field Pocket Bar (Consumables)
    const slotBar = document.createElement('div');
    slotBar.className = 'toolset-slot-bar';
    const slotLbl = document.createElement('span');
    slotLbl.className = 'toolset-slot-lbl';
    const slotChips = document.createElement('div');
    slotChips.className = 'toolset-slot-chips';

    if (showingConsumables) {
      slotLbl.textContent = `FIELD POCKET ${this.state.pocketConsumables.length}/${MAX_POCKET_CONSUMABLES}`;
      for (let i = 0; i < MAX_POCKET_CONSUMABLES; i++) {
        const cid = this.state.pocketConsumables[i];
        const cspec = cid ? getFieldConsumableSpec(cid) : undefined;
        const chip = document.createElement('span');
        chip.className = `toolset-slot-chip${cspec ? ' filled' : ''}`;
        chip.textContent = cspec ? `[C] ${cspec.hudTag}` : 'EMPTY';
        slotChips.appendChild(chip);
      }
      if (this.state.roeWaiverCharges > 0) {
        const wChip = document.createElement('span');
        wChip.className = 'toolset-slot-chip filled waiver';
        wChip.textContent = `ROE×${this.state.roeWaiverCharges}`;
        slotChips.appendChild(wChip);
      }
    } else {
      slotLbl.textContent = `ACTIVE SLOTS ${equipped.length}/${maxSlots}`;
      for (let i = 0; i < maxSlots; i++) {
        const id = equipped[i];
        const spec = id ? perks.find((p) => p.id === id) : undefined;
        const chip = document.createElement('span');
        chip.className = `toolset-slot-chip${spec ? ' filled' : ''}`;
        chip.textContent = spec ? spec.shortTag : 'EMPTY';
        slotChips.appendChild(chip);
      }
    }
    slotBar.append(slotLbl, slotChips);
    card.appendChild(slotBar);

    // Optional Armory Intel Bounty (on-table Armory ONLY, 1 per visit)
    if (this.allowPurchase && this.onIntelBounty) {
      const bountyBtn = document.createElement('button');
      bountyBtn.type = 'button';
      bountyBtn.className = `armory-bounty-btn${this.bountyUsedThisVisit ? ' claimed' : ''}`;
      bountyBtn.disabled = this.bountyUsedThisVisit;
      bountyBtn.textContent = this.bountyUsedThisVisit
        ? '✓ INTEL BOUNTY CLAIMED THIS VISIT'
        : '⚡ INTEL BOUNTY · PASS +120 CR / MISS -40 CR (15S)';
      bountyBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (this.bountyUsedThisVisit) return;
        haptics.triggerGesture('light');
        this.onIntelBounty?.();
      });
      card.appendChild(bountyBtn);
    }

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

    const list = document.createElement('div');
    list.className = 'toolset-list';

    if (showingConsumables) {
      const items = getConsumablesForTable(tid);
      const uniqueItems = items.filter((c) => c.scope !== 'shared');
      const sharedItems = items.filter((c) => c.scope === 'shared');
      const postTaskLocked = this.state.isPostMissionTaskLockActive();

      if (postTaskLocked) {
        const banner = document.createElement('div');
        banner.className = 'consumable-post-banner';
        banner.textContent = '⚠ POST-MISSION FINALE — +1 TASK consumables locked; complete final tasks on-table.';
        list.appendChild(banner);
      }

      const renderConsumableSection = (labelText: string, group: FieldConsumableSpec[], isUnique: boolean) => {
        if (group.length === 0) return;
        const hdr = document.createElement('div');
        hdr.className = `consumable-sec-hdr${isUnique ? ' unique' : ''}`;
        hdr.textContent = labelText;
        list.appendChild(hdr);

        for (const spec of group) {
          const canAfford = balance >= spec.cost;
          const pocketFull =
            spec.trigger === 'pocket' && this.state.pocketConsumables.length >= MAX_POCKET_CONSUMABLES;
          const isTaskLocked = Boolean(spec.advancesMissionTask && postTaskLocked);
          const row = document.createElement('div');
          row.className = `toolset-row consumable-row${isUnique ? ' unique' : ''}${isTaskLocked ? ' post-locked' : ''}`;
          row.addEventListener('click', () => this.handleConsumableAction(spec));

          const left = document.createElement('div');
          left.className = 'toolset-row-info';
          const top = document.createElement('div');
          top.className = 'toolset-row-top';
          const name = document.createElement('span');
          name.className = 'toolset-row-name';
          name.textContent = `${spec.icon} ${spec.name}`;
          const tag = document.createElement('span');
          tag.className = `toolset-cat ${spec.trigger === 'pocket' ? 'cat-pocket' : 'cat-instant'}`;
          tag.textContent = spec.trigger === 'pocket' ? 'POCKET [C]' : 'INSTANT';
          top.append(name, tag);
          const desc = document.createElement('div');
          desc.className = 'toolset-row-desc';
          desc.textContent = `${spec.shortEffect} · ${spec.description}`;
          left.append(top, desc);

          const buyBtn = document.createElement('button');
          buyBtn.type = 'button';
          buyBtn.className = `toolset-act-btn buy${canAfford && !pocketFull && !isTaskLocked ? '' : ' disabled'}`;
          buyBtn.textContent = isTaskLocked
            ? 'POST LOCK'
            : pocketFull
              ? 'FULL'
              : formatCredits(spec.cost);
          buyBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            this.handleConsumableAction(spec);
          });

          row.append(left, buyBtn);
          list.appendChild(row);
        }
      };

      renderConsumableSection(`★ ${tableSpec.title} UNIQUE GEAR`, uniqueItems, true);
      renderConsumableSection('SHARED FIELD CONSUMABLES', sharedItems, false);
    } else {
      // Dedicated Pelican Case Slot Expansion row at top of equippables list
      const isMaxed = nextSlotCost === null;
      const canAffordSlot = nextSlotCost !== null && balance >= nextSlotCost;
      const armorySlotLocked = !isMaxed && !this.allowPurchase;
      const slotRow = document.createElement('div');
      slotRow.className = `toolset-row slot-upgrade${armorySlotLocked ? ' armory-locked' : ''}`;
      slotRow.addEventListener('click', () => this.handleSlotExpansionAction());

      const slotLeft = document.createElement('div');
      slotLeft.className = 'toolset-row-info';
      const slotTop = document.createElement('div');
      slotTop.className = 'toolset-row-top';
      const slotName = document.createElement('span');
      slotName.className = 'toolset-row-name';
      slotName.textContent = 'PELICAN FOAM INSERT (+1 SLOT)';
      const slotCat = document.createElement('span');
      slotCat.className = 'toolset-cat cat-upgrade';
      slotCat.textContent = 'CASE MOD';
      slotTop.append(slotName, slotCat);
      const slotDesc = document.createElement('div');
      slotDesc.className = 'toolset-row-desc';
      slotDesc.textContent = isMaxed
        ? `SLOTS: ${maxSlots} / ${maxPossibleSlots} · Table capacity maxed!`
        : `SLOTS: ${maxSlots} / ${maxPossibleSlots} · Permanently adds +1 active equip slot on this table.`;
      slotLeft.append(slotTop, slotDesc);

      const slotBtn = document.createElement('button');
      slotBtn.type = 'button';
      if (isMaxed) {
        slotBtn.className = 'toolset-act-btn maxed';
        slotBtn.disabled = true;
        slotBtn.textContent = `MAXED (${maxPossibleSlots}/${maxPossibleSlots})`;
      } else if (armorySlotLocked) {
        slotBtn.className = 'toolset-act-btn armory-only';
        slotBtn.disabled = true;
        slotBtn.textContent = `ARMORY · ${formatCredits(nextSlotCost)}`;
      } else {
        slotBtn.className = `toolset-act-btn buy${canAffordSlot ? '' : ' disabled'}`;
        slotBtn.disabled = !canAffordSlot;
        slotBtn.textContent = `BUY · ${formatCredits(nextSlotCost)}`;
      }
      slotBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.handleSlotExpansionAction();
      });
      slotRow.append(slotLeft, slotBtn);
      list.appendChild(slotRow);

      perks.forEach((spec, idx) => {
        const unlocked = store.isUnlocked(spec.id, tid);
        const isEq = store.isEquipped(spec.id, tid);
        const canAfford = balance >= spec.cost;
        const armoryLocked = !unlocked && !this.allowPurchase;

        const row = document.createElement('div');
        row.className = `toolset-row${idx === this.selectedIndex ? ' selected' : ''}${isEq ? ' equipped' : ''}${armoryLocked ? ' armory-locked' : ''}`;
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
        if (armoryLocked) {
          actionBtn.className = 'toolset-act-btn armory-only';
          actionBtn.textContent = `ARMORY · ${formatCredits(spec.cost)}`;
        } else if (!unlocked) {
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
    }
    card.appendChild(list);

    // Footer
    const footer = document.createElement('div');
    footer.className = 'mart-footer';
    const leaveBtn = document.createElement('button');
    leaveBtn.type = 'button';
    leaveBtn.className = 'mart-leave-btn';
    leaveBtn.textContent = this.allowPurchase ? 'LEAVE ARMORY' : 'DONE';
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
