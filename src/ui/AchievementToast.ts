import type { AchievementSpec } from '../game/AchievementData';

export interface ToastPayload {
  kicker: string;
  name: string;
  rewardCredits: number;
  tier: 'bronze' | 'silver' | 'gold';
}

export class AchievementToast {
  private readonly wrap: HTMLElement;
  private readonly queue: ToastPayload[] = [];
  private activeTimer: ReturnType<typeof setTimeout> | null = null;
  private hideTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    this.wrap = document.createElement('div');
    this.wrap.className = 'ach-toast-wrap';
    document.body.appendChild(this.wrap);
  }

  enqueue(spec: AchievementSpec): void {
    this.enqueueCustom({
      kicker: 'ACHIEVEMENT UNLOCKED!',
      name: spec.name,
      rewardCredits: spec.rewardCredits,
      tier: spec.tier,
    });
  }

  enqueueCustom(payload: ToastPayload): void {
    this.queue.push(payload);
    if (this.activeTimer === null) {
      this.showNext();
    }
  }

  destroy(): void {
    if (this.activeTimer !== null) {
      clearTimeout(this.activeTimer);
      this.activeTimer = null;
    }
    if (this.hideTimer !== null) {
      clearTimeout(this.hideTimer);
      this.hideTimer = null;
    }
    this.queue.length = 0;
    this.wrap.replaceChildren();
    this.wrap.remove();
  }

  private showNext(): void {
    const next = this.queue.shift();
    if (!next) {
      this.activeTimer = null;
      this.wrap.replaceChildren();
      return;
    }

    const toast = document.createElement('div');
    toast.className = `ach-toast tier-${next.tier}`;

    const icon = document.createElement('span');
    icon.className = `ach-toast-icon ach-tier-${next.tier}`;
    icon.textContent = '★';

    const body = document.createElement('div');
    body.className = 'ach-toast-body';
    const kicker = document.createElement('div');
    kicker.className = 'ach-toast-kicker';
    kicker.textContent = next.kicker;
    const name = document.createElement('div');
    name.className = 'ach-toast-name';
    name.textContent = next.name;
    body.append(kicker, name);

    const reward = document.createElement('span');
    reward.className = 'ach-toast-reward';
    reward.textContent = `+CR ${next.rewardCredits}`;

    toast.append(icon, body, reward);

    this.wrap.replaceChildren(toast);

    requestAnimationFrame(() => {
      toast.classList.add('show');
    });

    this.hideTimer = setTimeout(() => {
      toast.classList.remove('show');
    }, 2850);

    this.activeTimer = setTimeout(() => {
      this.activeTimer = null;
      if (this.hideTimer) {
        clearTimeout(this.hideTimer);
        this.hideTimer = null;
      }
      this.showNext();
    }, 3150);
  }
}
