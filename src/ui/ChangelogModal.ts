import type { RetroAudio } from '../audio/RetroAudio';
import { APP_VERSION } from '../config/constants';
import {
  markReleaseNotesSeen,
  RELEASE_NOTES,
  type ReleaseNoteBadge,
} from '../config/releaseNotes';

const EMBLEM_STYLE: Record<ReleaseNoteBadge, { color: string; bg: string; accent: string }> = {
  NEW: { color: '#071610', bg: '#8ce6a8', accent: '#8ce6a8' },
  TABLE1: { color: '#061a2b', bg: '#7ee8f2', accent: '#3ec4d4' },
  TABLE2: { color: '#240b06', bg: '#ff8a5b', accent: '#f2643b' },
  TABLE3: { color: '#241b04', bg: '#ffe066', accent: '#f2c94c' },
  TABLE4: { color: '#071c10', bg: '#6ee794', accent: '#48c26a' },
  TABLE5: { color: '#0e1724', bg: '#b8cbe0', accent: '#9bb0c9' },
  AUDIO: { color: '#1b1133', bg: '#d3b2ff', accent: '#b884ff' },
  FEEL: { color: '#241b04', bg: '#ffe066', accent: '#f2c94c' },
  MODES: { color: '#0a1f16', bg: '#7ae8b2', accent: '#48c26a' },
};

/**
 * Concise, player-facing What's New Changelog modal accessible from the
 * Splash Title Screen and Table Select Hub.
 */
export class ChangelogModal {
  private readonly root: HTMLElement;
  private readonly audio: RetroAudio;
  private readonly onSeen?: () => void;
  private isOpen = false;

  constructor(root: HTMLElement, audio: RetroAudio, onSeen?: () => void) {
    this.root = root;
    this.audio = audio;
    this.onSeen = onSeen;

    this.root.addEventListener('pointerdown', this.stopProp);
    this.root.addEventListener('click', this.stopProp);
  }

  private stopProp = (e: Event): void => {
    e.stopPropagation();
  };

  getIsOpen(): boolean {
    return this.isOpen;
  }

  open(): void {
    if (!this.isOpen) {
      window.addEventListener('keydown', this.onKeyDown);
    }
    this.isOpen = true;
    markReleaseNotesSeen(APP_VERSION);
    this.onSeen?.();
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
    this.root.removeEventListener('pointerdown', this.stopProp);
    this.root.removeEventListener('click', this.stopProp);
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    if (!this.isOpen) return;
    if (e.code === 'Escape') {
      e.preventDefault();
      this.audio.unlock();
      this.audio.playMenuTick();
      this.close();
    }
  };

  private render(): void {
    if (!this.isOpen) return;
    this.root.replaceChildren();

    const backdrop = document.createElement('div');
    backdrop.className = 'chg-backdrop';
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) {
        this.audio.unlock();
        this.audio.playMenuTick();
        this.close();
      }
    });

    const card = document.createElement('div');
    card.className = 'chg-card';

    const header = document.createElement('div');
    header.className = 'chg-header';
    const headerLeft = document.createElement('div');
    headerLeft.className = 'chg-header-left';
    const titleSpan = document.createElement('span');
    titleSpan.className = 'chg-title';
    titleSpan.textContent = "★ WHAT'S NEW";
    const verSpan = document.createElement('span');
    verSpan.className = 'chg-ver-tag';
    verSpan.textContent = `v${APP_VERSION}`;
    headerLeft.append(titleSpan, verSpan);
    header.appendChild(headerLeft);

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'chg-close-btn';
    closeBtn.setAttribute('aria-label', 'Close Updates');
    closeBtn.textContent = '✕';
    closeBtn.addEventListener('click', () => {
      this.audio.unlock();
      this.audio.playMenuTick();
      this.close();
    });
    header.appendChild(closeBtn);
    card.appendChild(header);

    const body = document.createElement('div');
    body.className = 'chg-body';

    RELEASE_NOTES.forEach((entry, index) => {
      const style = EMBLEM_STYLE[entry.badge];
      const item = document.createElement('article');
      item.className = `chg-entry${index === 0 ? ' latest' : ''}`;
      item.style.setProperty('--chg-accent', style.accent);

      const top = document.createElement('div');
      top.className = 'chg-entry-top';

      const meta = document.createElement('div');
      meta.className = 'chg-entry-meta';
      const ver = document.createElement('span');
      ver.className = 'chg-entry-ver';
      ver.textContent = `v${entry.version}`;
      const date = document.createElement('span');
      date.className = 'chg-entry-date';
      date.textContent = entry.date;
      meta.append(ver, date);

      const emblems = document.createElement('div');
      emblems.className = 'chg-entry-emblems';
      if (index === 0) {
        const latestPill = document.createElement('span');
        latestPill.className = 'chg-latest-pill';
        latestPill.textContent = 'LATEST';
        emblems.appendChild(latestPill);
      }
      const catPill = document.createElement('span');
      catPill.className = 'chg-cat-pill';
      catPill.style.background = style.bg;
      catPill.style.color = style.color;
      catPill.textContent = entry.badge;
      emblems.appendChild(catPill);

      top.append(meta, emblems);

      const headline = document.createElement('div');
      headline.className = 'chg-headline';
      headline.textContent = entry.headline;

      const list = document.createElement('ul');
      list.className = 'chg-list';
      for (const line of entry.highlights) {
        const li = document.createElement('li');
        li.textContent = line;
        list.appendChild(li);
      }

      item.append(top, headline, list);
      body.appendChild(item);
    });

    card.appendChild(body);

    const footer = document.createElement('div');
    footer.className = 'chg-footer';
    const closeCta = document.createElement('button');
    closeCta.type = 'button';
    closeCta.className = 'chg-close-cta';
    closeCta.textContent = 'CLOSE';
    closeCta.addEventListener('click', () => {
      this.audio.unlock();
      this.audio.playMenuTick();
      this.close();
    });
    footer.appendChild(closeCta);
    card.appendChild(footer);

    backdrop.appendChild(card);
    this.root.appendChild(backdrop);
  }
}
