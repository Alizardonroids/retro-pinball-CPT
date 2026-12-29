import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import swSource from '../../../public/sw.js?raw';
import type { RetroAudio } from '../../audio/RetroAudio';
import { Camera } from '../Camera';
import { GameState } from '../GameState';
import { Table2Engine } from '../tables/Table2Engine';

const FIRE_SAVE_KEY = 'retro-pinball-baseline:save:table2:v1';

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
    clear: () => {
      store.clear();
    },
    key: (index: number) => Array.from(store.keys())[index] ?? null,
    get length() {
      return store.size;
    },
  };
}

function createAudioMock(): RetroAudio {
  return new Proxy(
    {},
    {
      get: () => vi.fn(),
    },
  ) as unknown as RetroAudio;
}

describe('v8.8.1 audit hardening invariants', () => {
  const originalWindow = (globalThis as { window?: unknown }).window;

  beforeEach(() => {
    const localStorage = createMemoryLocalStorage();
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      writable: true,
      value: { localStorage },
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
  });

  it('hardens public/sw.js against Cloudflare /index.html redirects and deferred waitUntil', () => {
    const sw = swSource;

    expect(sw).toContain("const CORE_ASSETS = ['/', '/manifest.webmanifest'];");
    expect(sw).not.toContain("'/index.html'");
    expect(sw).toContain('function safeCachePut(');
    expect(sw).toContain('.catch(');
    expect(sw).toContain('!res.redirected');
    expect(sw).toContain("caches.match('/')");

    const fetchStart = sw.indexOf("self.addEventListener('fetch'");
    expect(fetchStart).toBeGreaterThan(-1);
    const fetchHandler = sw.slice(fetchStart);
    expect(fetchHandler).not.toContain('event.waitUntil(');
  });

  it('caps GameState.popups at 32 via addScore and updateTimers', () => {
    const state = new GameState();
    for (let i = 0; i < 50; i++) {
      state.addScore(100, false, 100, 100);
    }
    expect(state.popups.length).toBeLessThanOrEqual(32);

    for (let i = 0; i < 50; i++) {
      state.popups.push({
        x: 50,
        y: 50,
        text: `+${i}`,
        color: '#FFFFFF',
        lifeMs: 500,
        maxLifeMs: 500,
      });
    }
    state.updateTimers(16);
    expect(state.popups.length).toBe(32);
  });

  it('preserves FIRE_SAVE_KEY on resume and restores or derives ballColorMultiplier', () => {
    const state = new GameState();
    state.setActiveTable('table2');
    const engine = new Table2Engine(state, createAudioMock(), new Camera());

    state.phase = 'PLAYING';
    state.score = 12500;
    state.ballColorIndex = 2;
    state.ballColorMultiplier = 3;
    engine.saveRunState('table2');

    const rawAfterSave = window.localStorage.getItem(FIRE_SAVE_KEY);
    expect(rawAfterSave).not.toBeNull();
    expect(JSON.parse(rawAfterSave!).ballColorMultiplier).toBe(3);

    state.ballColorIndex = 0;
    state.ballColorMultiplier = 1;
    expect(engine.loadSavedRunState('table2')).toBe(true);
    expect(window.localStorage.getItem(FIRE_SAVE_KEY)).not.toBeNull();
    expect(state.ballColorIndex).toBe(2);
    expect(state.ballColorMultiplier).toBe(3);
    expect(state.score).toBe(12500);

    // Legacy v8.8.0 save without ballColorMultiplier
    window.localStorage.setItem(
      FIRE_SAVE_KEY,
      JSON.stringify({
        score: 8000,
        ballNumber: 2,
        ballsTotal: 3,
        multiplier: 2,
        ballColorIndex: 2,
      }),
    );
    expect(engine.loadSavedRunState('table2')).toBe(true);
    expect(window.localStorage.getItem(FIRE_SAVE_KEY)).not.toBeNull();
    expect(state.ballColorIndex).toBe(2);
    expect(state.ballColorMultiplier).toBe(3);
  });
});
