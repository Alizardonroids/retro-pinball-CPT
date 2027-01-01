import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { RetroAudio } from '../../audio/RetroAudio';
import { GameState } from '../GameState';
import type { Table1Engine } from '../tables/Table1Engine';
import type { HudSettings } from '../types';
import { PauseModal } from '../../ui/PauseModal';
import { TitleScreenModal } from '../../ui/TitleScreenModal';

type Listener = (event: unknown) => void;

class MockClassList {
  private readonly set = new Set<string>();
  add(...names: string[]): void {
    names.forEach((n) => this.set.add(n));
  }
  remove(...names: string[]): void {
    names.forEach((n) => this.set.delete(n));
  }
  contains(name: string): boolean {
    return this.set.has(name);
  }
}

class MockElement {
  readonly tagName: string;
  className = '';
  textContent = '';
  type = '';
  disabled = false;
  title = '';
  src = '';
  alt = '';
  htmlFor = '';
  min = '';
  max = '';
  step = '';
  value = '';
  readonly dataset: Record<string, string> = {};
  readonly classList = new MockClassList();
  readonly attributes = new Map<string, string>();
  readonly listeners = new Map<string, Listener[]>();
  readonly children: MockElement[] = [];
  readonly style: Record<string, unknown> & {
    props: Map<string, string>;
    setProperty: (k: string, v: string) => void;
    getPropertyValue: (k: string) => string;
  } = {
    props: new Map<string, string>(),
    setProperty: (k: string, v: string) => {
      this.style.props.set(k, v);
    },
    getPropertyValue: (k: string) => this.style.props.get(k) ?? '',
  };

  constructor(tagName: string) {
    this.tagName = tagName.toUpperCase();
  }

  setAttribute(name: string, value: string): void {
    this.attributes.set(name, value);
  }

  getAttribute(name: string): string | null {
    return this.attributes.get(name) ?? null;
  }

  appendChild(child: MockElement): MockElement {
    this.children.push(child);
    return child;
  }

  append(...nodes: (MockElement | string)[]): void {
    for (const node of nodes) {
      if (typeof node === 'string') {
        const text = new MockElement('#text');
        text.textContent = node;
        this.children.push(text);
      } else {
        this.children.push(node);
      }
    }
  }

  replaceChildren(...nodes: (MockElement | string)[]): void {
    this.children.length = 0;
    this.append(...nodes);
  }

  addEventListener(type: string, cb: Listener): void {
    const arr = this.listeners.get(type) ?? [];
    arr.push(cb);
    this.listeners.set(type, arr);
  }

  removeEventListener(type: string, cb: Listener): void {
    const arr = this.listeners.get(type);
    if (!arr) return;
    this.listeners.set(
      type,
      arr.filter((fn) => fn !== cb),
    );
  }

  dispatch(type: string, event: Record<string, unknown> = {}): void {
    const arr = this.listeners.get(type) ?? [];
    const payload = {
      target: this,
      stopPropagation: () => {},
      preventDefault: () => {},
      ...event,
    };
    for (const fn of [...arr]) {
      fn(payload);
    }
  }

  click(): void {
    if (this.disabled) return;
    this.dispatch('click');
  }

  collectAll(): MockElement[] {
    const out: MockElement[] = [this];
    for (const child of this.children) {
      out.push(...child.collectAll());
    }
    return out;
  }

  findByText(substr: string): MockElement[] {
    return this.collectAll().filter(
      (el) => el.tagName !== '#TEXT' && el.textContent.includes(substr),
    );
  }

  findButton(substr: string): MockElement | undefined {
    return this.collectAll().find(
      (el) => el.tagName === 'BUTTON' && el.textContent.includes(substr),
    );
  }

  querySelector(selector: string): MockElement | null {
    if (selector.startsWith('.')) {
      const cls = selector.slice(1);
      return (
        this.collectAll().find((el) =>
          el.className.split(/\s+/).includes(cls),
        ) ?? null
      );
    }
    return null;
  }
}

function createMemoryLocalStorage() {
  const store = new Map<string, string>();
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, String(value));
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
    clear: () => store.clear(),
    key: (index: number) => Array.from(store.keys())[index] ?? null,
    get length() {
      return store.size;
    },
  };
}

function createStubAudio(): RetroAudio {
  return {
    unlock: vi.fn(),
    playMenuTick: vi.fn(),
    playGameStart: vi.fn(),
    stopTitleMusic: vi.fn(),
    setCatchMusicPaused: vi.fn(),
    getSfxVolume: () => 1,
    setSfxVolume: vi.fn(),
    playSfxPreview: vi.fn(),
    resetSfxVolumes: vi.fn(),
    playMusicTrackPreview: vi.fn(),
    setMusicSelection: vi.fn(),
    rotateShuffleTrack: vi.fn(),
    getActivePlayableTrack: () => 't1Track1',
    getFireTrackSelection: () => 't2Track1',
    setFireTrackSelection: vi.fn(),
    rotateFireShuffleTrack: vi.fn(),
    getActiveFireTrack: () => 't2Track1',
    playFireTrackPreview: vi.fn(),
    getElectricTrackSelection: () => 't3Track1',
    setElectricTrackSelection: vi.fn(),
    getActiveElectricTrack: () => 't3Track1',
    playElectricTrackPreview: vi.fn(),
    getGrassTrackSelection: () => 't4Track1',
    setGrassTrackSelection: vi.fn(),
    getActiveGrassTrack: () => 't4Track1',
    playGrassTrackPreview: vi.fn(),
    getSteelTrackSelection: () => 't5Track1',
    setSteelTrackSelection: vi.fn(),
    getActiveSteelTrack: () => 't5Track1',
    playSteelTrackPreview: vi.fn(),
  } as unknown as RetroAudio;
}

describe('PauseModal & TitleScreenModal UI flows', () => {
  const originalWindow = (globalThis as { window?: unknown }).window;
  const originalDocument = (globalThis as { document?: unknown }).document;
  let windowListeners: Map<string, Listener[]>;

  beforeEach(() => {
    windowListeners = new Map();
    const localStorage = createMemoryLocalStorage();
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      writable: true,
      value: {
        localStorage,
        addEventListener: (type: string, cb: Listener) => {
          const arr = windowListeners.get(type) ?? [];
          arr.push(cb);
          windowListeners.set(type, arr);
        },
        removeEventListener: (type: string, cb: Listener) => {
          const arr = windowListeners.get(type);
          if (!arr) return;
          windowListeners.set(
            type,
            arr.filter((fn) => fn !== cb),
          );
        },
      },
    });
    Object.defineProperty(globalThis, 'document', {
      configurable: true,
      writable: true,
      value: {
        createElement: (tag: string) => new MockElement(tag),
        createTextNode: (txt: string) => {
          const el = new MockElement('#text');
          el.textContent = txt;
          return el;
        },
        createElementNS: (_ns: string, tag: string) => new MockElement(tag),
        querySelector: () => null,
        getElementById: () => null,
        body: new MockElement('body'),
      },
    });
  });

  afterEach(() => {
    if (originalWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      Object.defineProperty(globalThis, 'window', {
        configurable: true,
        writable: true,
        value: originalWindow,
      });
    }
    if (originalDocument === undefined) {
      delete (globalThis as { document?: unknown }).document;
    } else {
      Object.defineProperty(globalThis, 'document', {
        configurable: true,
        writable: true,
        value: originalDocument,
      });
    }
  });

  const dispatchWindowKey = (code: string): void => {
    const arr = windowListeners.get('keydown') ?? [];
    const ev = { code, preventDefault: vi.fn() };
    for (const fn of [...arr]) fn(ev);
  };

  it('keeps options out of PauseModal main view and navigates Main <-> Options <-> Sound cleanly', () => {
    const root = new MockElement('div');
    const state = new GameState();
    state.phase = 'PLAYING';
    const audio = createStubAudio();
    const engine = {
      releaseAllFlippers: vi.fn(),
      syncHardwareMods: vi.fn(),
      restartGame: vi.fn(),
    } as unknown as Table1Engine;
    const settings: HudSettings = {
      theme: 'table1',
      muted: false,
      crtScanlines: false,
      motionNudgeEnabled: false,
      hapticsEnabled: true,
    };

    const modal = new PauseModal(
      root as unknown as HTMLElement,
      engine,
      state,
      audio,
      settings,
      vi.fn(),
      vi.fn(),
      vi.fn(),
      vi.fn(),
      vi.fn(),
    );
    modal.setOnOpenToolset(vi.fn());
    modal.setOnOpenIntelDrill(vi.fn());

    modal.open();

    // Main view pins OPTIONS & TOOLSET in footer without inline option rows
    expect(root.findButton('OPTIONS')).toBeDefined();
    expect(root.findButton('TOOLSET (0/4)')).toBeDefined();
    expect(root.findByText('CRT SCANLINES')).toHaveLength(0);
    expect(root.findByText('SHAKE NUDGE')).toHaveLength(0);
    expect(root.findByText('HAPTICS')).toHaveLength(0);
    expect(root.findByText('DIFFICULTY')).toHaveLength(0);
    expect(root.findByText('INTEL CHECKS')).toHaveLength(0);
    expect(root.findByText('SOUND & MUSIC')).toHaveLength(0);

    // Navigate Main -> Options
    root.findButton('OPTIONS')?.click();
    for (const label of [
      'CRT SCANLINES',
      'SHAKE NUDGE',
      'HAPTICS',
      'DIFFICULTY',
      'INTEL CHECKS',
      'INTEL DRILL',
      'SOUND & MUSIC',
      'HOW TO PLAY',
    ]) {
      expect(root.findByText(label).length).toBeGreaterThan(0);
    }

    // Navigate Options -> Sound & Music -> Back returns to Options
    root.findButton('SFX ▸')?.click();
    expect(root.findByText('AUDIO & VOLUME MIXER').length).toBeGreaterThan(0);
    const backToOptions = root.findButton('BACK TO OPTIONS');
    expect(backToOptions).toBeDefined();
    backToOptions?.click();
    expect(root.findByText('CRT SCANLINES').length).toBeGreaterThan(0);

    // Header back returns Options -> Main
    root.findButton('◂ BACK')?.click();
    expect(root.findButton('OPTIONS')).toBeDefined();
    expect(root.findByText('CRT SCANLINES')).toHaveLength(0);

    // Standalone sound from title calls callback directly
    const onTitleBack = vi.fn();
    modal.resume();
    modal.openSoundFromTitle(onTitleBack, 'table1');
    expect(root.findButton('BACK TO TITLE')).toBeDefined();
    root.findButton('BACK TO TITLE')?.click();
    expect(onTitleBack).toHaveBeenCalledTimes(1);
  });

  it('shows NEW GAME when a table has economy progress and gates reset behind confirmation', () => {
    const root = new MockElement('div');
    const state = new GameState();
    state.toolsetStore.addCredits(1200, true, 'table1');
    const audio = createStubAudio();
    const onResume = vi.fn();
    const onPlayNew = vi.fn();

    const modal = new TitleScreenModal(
      root as unknown as HTMLElement,
      state,
      audio,
      () => null,
      onResume,
      onPlayNew,
      vi.fn(),
      vi.fn(),
    );

    modal.open();

    // Even without a saved run, economy progress shows NEW GAME
    const newGameBtn = root.findButton('NEW GAME');
    expect(newGameBtn).toBeDefined();
    expect(root.querySelector('.three-col')).not.toBeNull();

    // Open confirmation overlay
    newGameBtn?.click();
    expect(root.findByText('START NEW GAME?').length).toBeGreaterThan(0);

    // Enter / Space / ArrowRight do nothing while confirmation is open
    dispatchWindowKey('ArrowRight');
    dispatchWindowKey('Enter');
    dispatchWindowKey('Space');
    expect(onPlayNew).not.toHaveBeenCalled();

    // Escape cancels cleanly without starting a new game
    dispatchWindowKey('Escape');
    expect(root.findByText('START NEW GAME?')).toHaveLength(0);
    expect(onPlayNew).not.toHaveBeenCalled();

    // Cancel button also closes confirmation safely
    root.findButton('NEW GAME')?.click();
    expect(root.findByText('START NEW GAME?').length).toBeGreaterThan(0);
    root.findButton('CANCEL')?.click();
    expect(root.findByText('START NEW GAME?')).toHaveLength(0);
    expect(onPlayNew).not.toHaveBeenCalled();

    // Confirm triggers resetEconomy = true
    root.findButton('NEW GAME')?.click();
    root.findButton('RESET & START')?.click();
    expect(onPlayNew).toHaveBeenCalledWith('table1', true);

    // Re-open and click normal PLAY -> resetEconomy = false
    onPlayNew.mockClear();
    modal.open();
    root.findButton('PLAY THREAT HUNTING')?.click();
    expect(onPlayNew).toHaveBeenCalledWith('table1', false);
  });
});
