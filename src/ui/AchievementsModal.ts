import type { RetroAudio } from '../audio/RetroAudio';
import {
  ACHIEVEMENT_CATALOG,
  ACHIEVEMENT_CATEGORIES,
  type AchievementCategory,
} from '../game/AchievementData';
import type { GameState } from '../game/GameState';

export class AchievementsModal {
  private readonly root: HTMLElement;
  private readonly state: GameState;
  private readonly audio: RetroAudio;
  private isOpen = false;
  private activeCategory: AchievementCategory = 'apts';
  private onCloseCb: (() => void) | null = null;

  constructor(root: HTMLElement, state: GameState, audio: RetroAudio) {
    this.root = root;
    this.state = state;
    this.audio = audio;
  }

  getIsOpen(): boolean {
    return this.isOpen;
  }

  open(onClose?: () => void): void {
    if (!this.isOpen) {
      window.addEventListener('keydown', this.onKeyDown);
    }
    this.isOpen = true;
    this.onCloseCb = onClose ?? null;
    this.root.classList.remove('hidden');
    this.render();
  }

  close(): void {
    if (!this.isOpen) return;
    this.isOpen = false;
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
    const store = this.state.achievementStore;
    const summary = store.getSummary();

    this.root.replaceChildren();

    const backdrop = document.createElement('div');
    backdrop.className = 'ach-backdrop';
    backdrop.addEventListener('pointerdown', (e) => e.stopPropagation());
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) this.close();
    });

    const card = document.createElement('div');
    card.className = 'ach-card';

    const header = document.createElement('div');
    header.className = 'ach-header';
    const title = document.createElement('span');
    title.className = 'ach-title';
    title.textContent = '★ THREAT ACTORS & MALWARE';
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
    const unlockedTxt = document.createElement('span');
    unlockedTxt.textContent = `TRACKED: ${summary.unlockedCount} / ${summary.totalCount} (${summary.percent}%)`;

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

    const tabs = document.createElement('div');
    tabs.className = 'ach-tabs';
    for (const cat of ACHIEVEMENT_CATEGORIES) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `ach-tab${this.activeCategory === cat.id ? ' active' : ''}`;
      btn.textContent = cat.label;
      btn.addEventListener('click', () => {
        if (this.activeCategory === cat.id) return;
        this.activeCategory = cat.id;
        this.audio.playMenuTick?.();
        this.render();
      });
      tabs.appendChild(btn);
    }
    card.appendChild(tabs);

    const list = document.createElement('div');
    list.className = 'ach-list';
    const items = ACHIEVEMENT_CATALOG.filter((a) => a.category === this.activeCategory);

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

      const body = document.createElement('div');
      body.className = 'ach-info';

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

      body.append(nameRow, descRow, metaRow);
      row.append(medal, body);
      list.appendChild(row);
    }

    card.appendChild(list);
    backdrop.appendChild(card);
    this.root.appendChild(backdrop);
  }
}
