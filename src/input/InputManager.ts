import type { RetroAudio } from '../audio/RetroAudio';
import { CANVAS_HEIGHT, CANVAS_WIDTH, HUD_HEIGHT } from '../config/constants';
import type { Camera } from '../game/Camera';
import type { GameState } from '../game/GameState';
import type { Table1Engine } from '../game/tables/Table1Engine';
import type { HudSettings } from '../game/types';
import { getNudgeButtonRect, HUD_BUTTONS, HUD_POCKET_PILL_RECT } from '../render/HudRenderer';

import { haptics } from './HapticsManager';

/** Returns true on iOS Safari 13+ where DeviceMotionEvent requires an explicit user tap gesture. */
export function requiresIosMotionPermission(): boolean {
  if (typeof DeviceMotionEvent === 'undefined') return false;
  const maybeIosMotion = DeviceMotionEvent as unknown as {
    requestPermission?: () => Promise<'granted' | 'denied'>;
  };
  return typeof maybeIosMotion.requestPermission === 'function';
}

interface TrackedPointer {
  id: number;
  role: 'left-flipper' | 'right-flipper' | 'plunger' | 'nudge-swipe';
  startCanvasX: number;
  startCanvasY: number;
  startWorldY: number;
  startTimeMs: number;
  nudged: boolean;
  lastPlungerDetent?: number;
}

export class InputManager {
  private readonly canvas: HTMLCanvasElement;
  private pointerSurface: HTMLElement | null = null;
  private readonly engine: Table1Engine;
  private readonly state: GameState;
  private readonly camera: Camera;
  private readonly audio: RetroAudio;
  private readonly settings: HudSettings;

  private readonly pointers = new Map<number, TrackedPointer>();
  private keyLeft = false;
  private keyRight = false;
  private prevTouchLeft = false;
  private prevTouchRight = false;
  private keySpaceHeld = false;
  private spaceChargeRatio = 0;

  private lastShakeNudgeMs = 0;
  private motionBound = false;
  private lastBossArenaActive = false;
  private onTogglePause: (() => void) | null = null;
  private onToggleCompendium: (() => void) | null = null;
  private isOverlayOpen: (() => boolean) | null = null;

  constructor(
    canvas: HTMLCanvasElement,
    engine: Table1Engine,
    state: GameState,
    camera: Camera,
    audio: RetroAudio,
    settings: HudSettings,
  ) {
    this.canvas = canvas;
    this.engine = engine;
    this.state = state;
    this.camera = camera;
    this.audio = audio;
    this.settings = settings;

    this.bindPointerEvents();
    this.bindKeyboardEvents();
    this.autoBindMotionIfAllowed();
  }

  private autoBindMotionIfAllowed(): void {
    if (
      this.settings.motionNudgeEnabled &&
      !requiresIosMotionPermission() &&
      typeof DeviceMotionEvent !== 'undefined' &&
      !this.motionBound
    ) {
      window.addEventListener('devicemotion', this.onDeviceMotion);
      this.motionBound = true;
    }
  }

  setOnTogglePause(cb: () => void): void {
    this.onTogglePause = cb;
  }

  setOnToggleCompendium(cb: () => void): void {
    this.onToggleCompendium = cb;
  }

  setIsOverlayOpen(cb: () => boolean): void {
    this.isOverlayOpen = cb;
  }

  private clientToCanvas(clientX: number, clientY: number): { canvasX: number; canvasY: number; worldY: number } {
    const rect = this.canvas.getBoundingClientRect();
    const canvasX = ((clientX - rect.left) / Math.max(1, rect.width)) * CANVAS_WIDTH;
    const canvasY = ((clientY - rect.top) / Math.max(1, rect.height)) * CANVAS_HEIGHT;
    const worldY = canvasY - HUD_HEIGHT + this.camera.cameraY;
    return { canvasX, canvasY, worldY };
  }

  private bindPointerEvents(): void {
    const surface = this.canvas.parentElement ?? this.canvas;
    this.pointerSurface = surface;
    surface.addEventListener('pointerdown', this.onPointerDown as EventListener, { passive: false });
    this.canvas.addEventListener('lostpointercapture', this.onPointerUp, { passive: false });
    window.addEventListener('pointermove', this.onPointerMove, { passive: false });
    window.addEventListener('pointerup', this.onPointerUp, { passive: false });
    window.addEventListener('pointercancel', this.onPointerUp, { passive: false });
    window.addEventListener('blur', this.clearAllPointers);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
  }

  private clearAllPointers = (): void => {
    if (this.pointers.size === 0) return;
    this.pointers.clear();
    this.syncFlippers();
  };

  private onVisibilityChange = (): void => {
    if (document.hidden) {
      this.clearAllPointers();
    }
  };

  private bindKeyboardEvents(): void {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
  }

  private onPointerDown = (e: PointerEvent): void => {
    const target = e.target;
    const isHapticProxy =
      target instanceof HTMLElement && target.classList.contains('haptic-proxy-label');
    if (target !== this.canvas && !isHapticProxy) {
      return;
    }

    if (!isHapticProxy) {
      e.preventDefault();
    }
    this.audio.unlock();

    if (!isHapticProxy) {
      try {
        this.canvas.setPointerCapture(e.pointerId);
      } catch {
        // Ignore synthetic events where pointerId cannot be captured
      }
    }

    const { canvasX, canvasY, worldY } = this.clientToCanvas(e.clientX, e.clientY);

    // Check screen-space HUD buttons first (y: 0..64)
    if (canvasY < HUD_HEIGHT) {
      for (const btn of HUD_BUTTONS) {
        if (
          canvasX >= btn.x - 2 &&
          canvasX <= btn.x + btn.w + 2 &&
          canvasY >= btn.y - 2 &&
          canvasY <= btn.y + btn.h + 2
        ) {
          this.handleHudButton(btn.id);
          return;
        }
      }
      return;
    }

    // Ignore gameplay touches while Item Shop or Pause modal is open
    if (this.state.phase === 'ITEM_SHOP' || this.state.phase === 'PAUSED') {
      return;
    }

    // Restart on tap when Game Over
    if (this.state.phase === 'GAME_OVER') {
      this.engine.restartGame();
      return;
    }

    const inBossArena = this.engine.isBossArenaActive();

    // Bottom-left Field Consumable Pocket Deploy pill
    if (!inBossArena && this.state.phase === 'PLAYING' && this.state.pocketConsumables.length > 0) {
      const pr = HUD_POCKET_PILL_RECT;
      if (
        canvasX >= pr.x - 2 &&
        canvasX <= pr.x + pr.w + 2 &&
        canvasY >= pr.y - 2 &&
        canvasY <= pr.y + pr.h + 2
      ) {
        const res = this.state.deployPocketConsumable(0);
        if (res.ok) {
          haptics.triggerGesture('medium');
          this.audio.playConsumableDeploy(res.spec?.id);
          this.engine.syncHardwareMods();
        }
        return;
      }
    }

    // Centered bottom NUDGE button (checked before flipper halves so tapping it never flips)
    const nudgeRect = getNudgeButtonRect(inBossArena);
    const nudgePadX = inBossArena ? 2 : 6;
    const nudgePadY = inBossArena ? 2 : 5;
    if (
      canvasX >= nudgeRect.x - nudgePadX &&
      canvasX <= nudgeRect.x + nudgeRect.w + nudgePadX &&
      canvasY >= nudgeRect.y - nudgePadY &&
      canvasY <= nudgeRect.y + nudgeRect.h + nudgePadY
    ) {
      const jitterX = (Math.random() - 0.5) * 0.45;
      haptics.triggerGesture('heavy');
      this.engine.applyNudge(jitterX, -1);
      return;
    }

    // Direct Rescue Boost mid-air intercept tap (main table only; never hijack Cave Arena right-flipper taps!)
    if (
      !inBossArena &&
      this.engine.isBallInPlungerLane() &&
      this.engine.rescueBoost.armed &&
      !this.engine.rescueBoost.orbActive &&
      canvasX >= 230 &&
      worldY >= 195
    ) {
      haptics.triggerGesture('medium');
      this.engine.fireRescueBoost();
      return;
    }

    // Table 4/5 on-table retro CRT scenario/facility selector prev/next tap targets
    const selectorEngine = this.engine as unknown as {
      isOtFacilitySelectorOpen?: () => boolean;
      handleOtSelectorTap?: (x: number, y: number) => boolean;
      isScenarioSelectorOpen?: () => boolean;
      handleScenarioSelectorTap?: (x: number, y: number) => boolean;
    };
    const otSelectorOpen = !inBossArena && Boolean(selectorEngine.isOtFacilitySelectorOpen?.());
    if (otSelectorOpen && selectorEngine.handleOtSelectorTap?.(canvasX, canvasY)) {
      haptics.triggerGesture('light');
      return;
    }
    const mockSelectorOpen = !inBossArena && Boolean(selectorEngine.isScenarioSelectorOpen?.());
    if (mockSelectorOpen && selectorEngine.handleScenarioSelectorTap?.(canvasX, canvasY)) {
      haptics.triggerGesture('light');
      return;
    }

    // Plunger lane pull-and-release detection using worldY (main table only)
    const inPlungerHitZone =
      !inBossArena && this.engine.isBallInPlungerLane() && canvasX >= 300 && worldY >= 610;

    if (inPlungerHitZone) {
      this.pointers.set(e.pointerId, {
        id: e.pointerId,
        role: 'plunger',
        startCanvasX: canvasX,
        startCanvasY: canvasY,
        startWorldY: worldY,
        startTimeMs: performance.now(),
        nudged: false,
        lastPlungerDetent: 0,
      });
      haptics.triggerGesture('light');
      this.engine.setPlungerPull(0.08, true);
      return;
    }

    // Upper screen swipe-to-nudge zone (tightened above arena dome in Boss Arenas; disabled while OT facility selector is open)
    const swipeCeilingY = inBossArena ? 156 : 236;
    if (!otSelectorOpen && canvasY < swipeCeilingY) {
      this.pointers.set(e.pointerId, {
        id: e.pointerId,
        role: 'nudge-swipe',
        startCanvasX: canvasX,
        startCanvasY: canvasY,
        startWorldY: worldY,
        startTimeMs: performance.now(),
        nudged: false,
      });
      return;
    }

    // Multi-touch left/right flipper halves
    const role = canvasX < CANVAS_WIDTH / 2 ? 'left-flipper' : 'right-flipper';
    this.pointers.set(e.pointerId, {
      id: e.pointerId,
      role,
      startCanvasX: canvasX,
      startCanvasY: canvasY,
      startWorldY: worldY,
      startTimeMs: performance.now(),
      nudged: false,
    });
    this.syncFlippers();
  };

  private onPointerMove = (e: PointerEvent): void => {
    const tracked = this.pointers.get(e.pointerId);
    if (!tracked) return;
    if (e.pointerType === 'mouse' && e.buttons === 0) {
      this.onPointerUp(e);
      return;
    }
    e.preventDefault();

    const { canvasX, canvasY } = this.clientToCanvas(e.clientX, e.clientY);

    if (tracked.role === 'plunger') {
      const pullDeltaY = Math.max(0, canvasY - tracked.startCanvasY);
      const ratio = Math.max(0.08, Math.min(1, pullDeltaY / 95));
      const detent = Math.floor(ratio / 0.2);
      if (detent !== tracked.lastPlungerDetent) {
        tracked.lastPlungerDetent = detent;
        haptics.triggerGesture('light');
      }
      this.engine.setPlungerPull(ratio, true);
      return;
    }

    if (tracked.role === 'nudge-swipe' && !tracked.nudged) {
      const dx = canvasX - tracked.startCanvasX;
      const dy = canvasY - tracked.startCanvasY;
      const dist = Math.hypot(dx, dy);
      const elapsed = performance.now() - tracked.startTimeMs;
      if (dist >= 26 && elapsed <= 450) {
        // Only left, right, or upward swipes nudge the table
        if (Math.abs(dx) >= Math.abs(dy) || dy < -18) {
          tracked.nudged = true;
          haptics.triggerGesture('heavy');
          this.engine.applyNudge(dx, Math.min(0, dy));
        }
      }
    }
  };

  private onPointerUp = (e: PointerEvent): void => {
    try {
      if (this.canvas.hasPointerCapture?.(e.pointerId)) {
        this.canvas.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore synthetic events where pointerId cannot be released
    }
    const tracked = this.pointers.get(e.pointerId);
    if (!tracked) return;
    this.pointers.delete(e.pointerId);

    if (tracked.role === 'plunger') {
      haptics.triggerGesture('medium');
      this.engine.releasePlunger();
      return;
    }

    if (tracked.role === 'left-flipper' || tracked.role === 'right-flipper') {
      this.syncFlippers();
    }
  };

  private onKeyDown = (e: KeyboardEvent): void => {
    this.audio.unlock();

    // Pause gameplay keys while inside the Item Shop shop or Game Over (Escape/Enter/Space owned by those modals)
    if (this.state.phase === 'ITEM_SHOP' || this.state.phase === 'GAME_OVER') {
      return;
    }

    // Escape or P toggles the Pinball Pause Menu (or closes active overlay modal)
    if ((e.code === 'Escape' || e.code === 'KeyP') && !e.repeat) {
      e.preventDefault();
      this.onTogglePause?.();
      return;
    }

    if (this.state.phase === 'PAUSED' || this.isOverlayOpen?.()) {
      return;
    }

    if (
      e.code === 'ArrowLeft' ||
      e.code === 'ArrowRight' ||
      e.code === 'ArrowUp' ||
      e.code === 'Space'
    ) {
      e.preventDefault();
    }

    if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
      this.keyLeft = true;
      this.syncFlippers();
    } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
      this.keyRight = true;
      this.syncFlippers();
    } else if (e.code === 'Space' && !e.repeat) {
      if (!this.engine.isBossArenaActive() && this.engine.isBallInPlungerLane()) {
        if (this.engine.rescueBoost.armed && !this.engine.rescueBoost.orbActive) {
          this.engine.fireRescueBoost();
        } else {
          this.keySpaceHeld = true;
          this.spaceChargeRatio = 0.1;
          this.engine.setPlungerPull(this.spaceChargeRatio, true);
        }
      }
    } else if ((e.code === 'ArrowUp' || e.code === 'KeyW') && !e.repeat) {
      this.engine.applyNudge(0, -1);
    } else if ((e.code === 'ShiftLeft' || e.code === 'KeyZ') && !e.repeat) {
      this.engine.applyNudge(-1, -0.3);
    } else if ((e.code === 'ShiftRight' || e.code === 'Slash') && !e.repeat) {
      this.engine.applyNudge(1, -0.3);
    } else if (e.code === 'KeyM' && !e.repeat) {
      void this.toggleSetting('mute');
    } else if (e.code === 'KeyC' && !e.repeat) {
      if (this.state.phase === 'PLAYING' && this.state.pocketConsumables.length > 0) {
        const res = this.state.deployPocketConsumable(0);
        if (res.ok) {
          haptics.triggerGesture('medium');
          this.audio.playConsumableDeploy(res.spec?.id);
          this.engine.syncHardwareMods();
          return;
        }
      }
      void this.toggleSetting('crt');
    }
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
      this.keyLeft = false;
      this.syncFlippers();
    } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
      this.keyRight = false;
      this.syncFlippers();
    } else if (e.code === 'Space' && this.keySpaceHeld) {
      this.keySpaceHeld = false;
      this.spaceChargeRatio = 0;
      this.engine.releasePlunger();
    }
  };

  private syncFlippers(): void {
    let touchLeft = false;
    let touchRight = false;
    for (const p of this.pointers.values()) {
      if (p.role === 'left-flipper') touchLeft = true;
      if (p.role === 'right-flipper') touchRight = true;
    }
    if ((touchLeft && !this.prevTouchLeft) || (touchRight && !this.prevTouchRight)) {
      haptics.triggerGesture('light');
    }
    this.prevTouchLeft = touchLeft;
    this.prevTouchRight = touchRight;
    this.engine.setFlipperPressed('left', touchLeft || this.keyLeft);
    this.engine.setFlipperPressed('right', touchRight || this.keyRight);
  }

  private handleHudButton(id: 'mute' | 'pause' | 'compendium'): void {
    haptics.triggerGesture('light');
    if (id === 'pause') {
      this.onTogglePause?.();
      return;
    }
    if (id === 'compendium') {
      this.onToggleCompendium?.();
      return;
    }
    void this.toggleSetting(id);
  }

  async toggleSetting(id: 'mute' | 'crt' | 'motion' | 'haptics'): Promise<void> {
    if (id === 'mute') {
      this.settings.muted = this.audio.toggleMute();
    } else if (id === 'crt') {
      this.settings.crtScanlines = !this.settings.crtScanlines;
    } else if (id === 'motion') {
      await this.toggleMotionNudge();
    } else if (id === 'haptics') {
      this.settings.hapticsEnabled = haptics.toggle();
      if (this.settings.hapticsEnabled) {
        haptics.triggerGesture('medium');
      }
    }
  }

  private async toggleMotionNudge(): Promise<void> {
    if (this.settings.motionNudgeEnabled) {
      this.settings.motionNudgeEnabled = false;
      if (this.motionBound) {
        window.removeEventListener('devicemotion', this.onDeviceMotion);
        this.motionBound = false;
      }
      return;
    }

    if (typeof DeviceMotionEvent === 'undefined') {
      return;
    }

    // Explicit iOS Safari 13+ permission request on user gesture
    const maybeIosMotion = DeviceMotionEvent as unknown as {
      requestPermission?: () => Promise<'granted' | 'denied'>;
    };

    if (typeof maybeIosMotion.requestPermission === 'function') {
      try {
        const result = await maybeIosMotion.requestPermission();
        if (result !== 'granted') return;
      } catch {
        return;
      }
    }

    this.settings.motionNudgeEnabled = true;
    if (!this.motionBound) {
      window.addEventListener('devicemotion', this.onDeviceMotion);
      this.motionBound = true;
    }
  }

  private onDeviceMotion = (e: DeviceMotionEvent): void => {
    if (!this.settings.motionNudgeEnabled) return;
    if (this.state.phase !== 'PLAYING' && this.state.phase !== 'READY') return;
    if (this.isOverlayOpen?.()) return;
    const acc = e.acceleration ?? e.accelerationIncludingGravity;
    if (!acc) return;

    const ax = acc.x ?? 0;
    const ay = acc.y ?? 0;
    const mag = Math.hypot(ax, ay);
    const threshold = e.acceleration ? 13 : 22;

    const now = performance.now();
    if (mag >= threshold && now - this.lastShakeNudgeMs > 320) {
      this.lastShakeNudgeMs = now;
      this.engine.applyNudge(ax, Math.min(0, -Math.abs(ay)));
    }
  };

  update(dtMs: number): void {
    const inArena = this.engine.isBossArenaActive();
    if (inArena !== this.lastBossArenaActive) {
      this.lastBossArenaActive = inArena;
      this.clearAllPointers();
    }
    if (this.state.phase === 'ITEM_SHOP' || this.state.phase === 'PAUSED' || this.state.phase === 'GAME_OVER') {
      this.clearAllPointers();
      return;
    }
    // Organic progressive spring compression while Space is held (quick start, heavier resistance near max pull)
    if (this.keySpaceHeld) {
      const remaining = Math.max(0.08, 1 - this.spaceChargeRatio);
      const rate = (0.65 + remaining * 1.65) * (dtMs / 1000);
      this.spaceChargeRatio = Math.min(1, this.spaceChargeRatio + rate);
      this.engine.setPlungerPull(this.spaceChargeRatio, true);
    }
  }

  destroy(): void {
    (this.pointerSurface ?? this.canvas).removeEventListener('pointerdown', this.onPointerDown as EventListener);
    this.pointerSurface = null;
    this.canvas.removeEventListener('lostpointercapture', this.onPointerUp);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerUp);
    window.removeEventListener('blur', this.clearAllPointers);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    if (this.motionBound) {
      window.removeEventListener('devicemotion', this.onDeviceMotion);
      this.motionBound = false;
    }
  }
}
