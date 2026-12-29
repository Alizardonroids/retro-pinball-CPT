import type { RetroAudio } from '../audio/RetroAudio';
import type { UpgradeCandidate } from '../game/UpgradeSystem';
import type { GameState } from '../game/GameState';
import { haptics } from '../input/HapticsManager';

export class UpgradePickerModal {
  private readonly root: HTMLElement;
  private readonly state: GameState;
  private readonly audio: RetroAudio;
  private isOpen = false;
  private pausedBySelf = false;
  private onCancelHandler: (() => void) | null = null;

  private onKeyDown = (e: KeyboardEvent): void => {
    if (!this.isOpen) return;
    if (e.code === 'Escape') {
      e.preventDefault();
      const cb = this.onCancelHandler;
      haptics.triggerGesture('light');
      this.close();
      cb?.();
    }
  };

  constructor(root: HTMLElement, state: GameState, audio: RetroAudio) {
    this.root = root;
    this.state = state;
    this.audio = audio;
  }

  getIsOpen(): boolean {
    return this.isOpen;
  }

  open(
    candidates: readonly UpgradeCandidate[],
    onSelect: (chosen: UpgradeCandidate) => void,
    onCancel: () => void,
    cancelLabel = 'SKIP (+2,000 PTS)',
  ): void {
    if (this.isOpen || candidates.length === 0) return;
    this.pausedBySelf = false;
    if (this.state.phase === 'PLAYING' || this.state.phase === 'READY') {
      this.pausedBySelf = this.state.pauseGame();
    }
    this.isOpen = true;
    this.onCancelHandler = onCancel;
    window.addEventListener('keydown', this.onKeyDown);
    this.root.replaceChildren();

    const backdrop = document.createElement('div');
    backdrop.className = 'upgrade-picker-backdrop';
    backdrop.addEventListener('pointerdown', (e) => e.stopPropagation());

    const card = document.createElement('div');
    card.className = 'upgrade-picker-card';

    const header = document.createElement('div');
    header.className = 'upgrade-picker-header';
    const titleSpan = document.createElement('span');
    titleSpan.className = 'upgrade-picker-title';
    titleSpan.textContent = '★ UPGRADE MODE';
    const huntTag = document.createElement('span');
    huntTag.className = 'upgrade-picker-hunt-tag';
    huntTag.textContent = '30S EXP HUNT';
    header.append(titleSpan, huntTag);
    card.appendChild(header);

    const sub = document.createElement('div');
    sub.className = 'upgrade-picker-sub';
    sub.textContent = 'Pick a caught Specimen to upgrade! Collect 3 glowing EXP Orbs on the playfield to trigger its Upgrade Morph.';
    card.appendChild(sub);

    const list = document.createElement('div');
    list.className = 'upgrade-picker-list';

    for (const c of candidates.slice(0, 8)) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'upgrade-picker-item';
      const names = document.createElement('span');
      names.className = 'upgrade-picker-names';
      const prefix = document.createTextNode(`${c.isVariant ? '★ ' : ''}${c.fromName}`);
      const arrow = document.createElement('span');
      arrow.className = 'upgrade-picker-arrow';
      arrow.textContent = '→';
      const suffix = document.createTextNode(c.toName);
      names.append(prefix, arrow, suffix);

      const emblem = document.createElement('span');
      if (c.isNewUpgrade) {
        emblem.className = 'upgrade-picker-emblem';
        emblem.textContent = 'NEW IDX!';
      } else {
        emblem.className = 'upgrade-picker-bonus';
        emblem.textContent = '+10K';
      }

      btn.append(names, emblem);
      btn.addEventListener('click', () => {
        haptics.triggerGesture('medium');
        this.audio.playMenuTick?.();
        this.close();
        onSelect(c);
      });
      list.appendChild(btn);
    }
    card.appendChild(list);

    const footer = document.createElement('div');
    footer.className = 'upgrade-picker-footer';
    const skipBtn = document.createElement('button');
    skipBtn.type = 'button';
    skipBtn.className = 'upgrade-picker-skip';
    skipBtn.textContent = cancelLabel;
    skipBtn.addEventListener('click', () => {
      haptics.triggerGesture('light');
      this.close();
      onCancel();
    });
    footer.appendChild(skipBtn);
    card.appendChild(footer);

    backdrop.appendChild(card);
    this.root.appendChild(backdrop);
    this.root.classList.remove('hidden');
  }

  close(): void {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.onCancelHandler = null;
    window.removeEventListener('keydown', this.onKeyDown);
    this.root.classList.add('hidden');
    this.root.replaceChildren();
    if (this.pausedBySelf) {
      this.pausedBySelf = false;
      this.state.resumeGame();
    }
  }

  destroy(): void {
    this.close();
  }
}
