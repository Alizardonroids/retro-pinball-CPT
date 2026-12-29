export type HapticGestureIntensity = 'light' | 'medium' | 'heavy';

const HAPTICS_STORAGE_KEY = 'retro-pinball-baseline:haptics:v1';
const GESTURE_DEBOUNCE_MS = 35;
const COLLISION_MIN_INTERVAL_MS = 25;

interface NativeHapticWindow extends Window {
  webkit?: {
    messageHandlers?: {
      haptic?: {
        postMessage: (payload: unknown) => void;
      };
    };
  };
}

export class HapticsManager {
  private enabled: boolean;
  private readonly canVibrate: boolean;
  private readonly isIOS: boolean;
  private switchContainer: HTMLDivElement | null = null;
  private switchLabel: HTMLLabelElement | null = null;
  private lastProxyActive: boolean | null = null;
  private lastGameplayActive = false;
  private lastGestureMs = -Infinity;
  private lastCollisionMs = -Infinity;

  constructor() {
    this.enabled = this.loadPreference();
    this.canVibrate = typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
    this.isIOS = this.detectIOS();
  }

  private loadPreference(): boolean {
    try {
      const raw = window.localStorage.getItem(HAPTICS_STORAGE_KEY);
      if (raw === '0') return false;
      if (raw === '1') return true;
      return true;
    } catch {
      return true;
    }
  }

  private savePreference(): void {
    try {
      window.localStorage.setItem(HAPTICS_STORAGE_KEY, this.enabled ? '1' : '0');
    } catch {
      // Ignore storage errors (e.g., private mode quota)
    }
  }

  private detectIOS(): boolean {
    if (typeof navigator === 'undefined') return false;
    const ua = navigator.userAgent ?? '';
    const platform = navigator.platform ?? '';
    const maxTouchPoints = navigator.maxTouchPoints ?? 0;
    return /iPad|iPhone|iPod/.test(ua) || (platform === 'MacIntel' && maxTouchPoints > 1);
  }

  private ensureSwitchMounted(): void {
    if (this.switchLabel || typeof document === 'undefined' || !document.body) return;
    const existingLabel = document.querySelector<HTMLLabelElement>('label[for="rp-haptic-switch"]');
    if (existingLabel && existingLabel.dataset.rpFallback === '1') {
      this.switchLabel = existingLabel;
      return;
    }

    const host = document.getElementById('cabinet-stage') ?? document.body;
    const container = document.createElement('div');
    container.setAttribute('aria-hidden', 'true');
    // Keep inside viewport with tiny non-zero opacity & unclipped geometry so iOS Safari 17.4+ honors Taptic pulses.
    container.style.position = 'absolute';
    container.style.bottom = '0';
    container.style.right = '0';
    container.style.width = '2px';
    container.style.height = '2px';
    container.style.opacity = '0.001';
    container.style.pointerEvents = 'none';
    container.style.zIndex = '0';

    const makeSwitch = (id: string): HTMLInputElement => {
      const input = document.createElement('input');
      input.type = 'checkbox';
      input.id = id;
      input.setAttribute('switch', '');
      input.setAttribute('aria-hidden', 'true');
      input.tabIndex = -1;
      input.style.width = '1px';
      input.style.height = '1px';
      input.style.margin = '0';
      input.style.padding = '0';
      input.style.position = 'absolute';
      input.style.bottom = '0';
      input.style.right = '0';
      return input;
    };

    const inputLeft = makeSwitch('rp-haptic-switch');
    const inputRight = makeSwitch('rp-haptic-switch-r');

    const label = document.createElement('label');
    label.htmlFor = 'rp-haptic-switch';
    label.dataset.rpFallback = '1';
    label.setAttribute('aria-hidden', 'true');
    label.style.position = 'absolute';
    label.style.width = '1px';
    label.style.height = '1px';

    container.append(inputLeft, inputRight, label);
    host.appendChild(container);
    this.switchContainer = container;
    this.switchLabel = label;
  }

  private postNativeBridge(payload: unknown): void {
    if (typeof window === 'undefined') return;
    try {
      const w = window as NativeHapticWindow;
      w.webkit?.messageHandlers?.haptic?.postMessage(payload);
    } catch {
      // Ignore bridge errors
    }
  }

  isIOSDevice(): boolean {
    return this.isIOS;
  }

  isEnabled(): boolean {
    return this.enabled;
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    this.savePreference();
    if (this.lastProxyActive !== null) {
      this.lastProxyActive = null;
      this.syncProxyOverlay(this.lastGameplayActive);
    }
  }

  syncProxyOverlay(gameplayActive: boolean): void {
    this.lastGameplayActive = gameplayActive;
    const shouldActivate = this.isIOS && this.enabled && gameplayActive;
    if (this.lastProxyActive === shouldActivate) return;
    this.lastProxyActive = shouldActivate;
    if (typeof document === 'undefined') return;
    if (shouldActivate) {
      this.ensureSwitchMounted();
    }
    const layer = document.getElementById('haptic-proxy-layer');
    if (layer) {
      layer.classList.toggle('active', shouldActivate);
    }
  }

  triggerTestPulse(): void {
    this.ensureSwitchMounted();
    this.postNativeBridge({ type: 'medium', gesture: true, test: true });
    if (this.canVibrate) {
      try {
        navigator.vibrate(18);
      } catch {
        // Ignore browser vibration restrictions
      }
      return;
    }
    if (this.isIOS) {
      try {
        this.switchLabel?.click();
      } catch {
        // Ignore synthetic click errors
      }
    }
  }

  toggle(): boolean {
    this.setEnabled(!this.enabled);
    return this.enabled;
  }

  triggerGesture(intensity: HapticGestureIntensity = 'light'): void {
    if (!this.enabled) return;
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (now - this.lastGestureMs < GESTURE_DEBOUNCE_MS) return;
    this.lastGestureMs = now;

    this.postNativeBridge({ type: intensity, gesture: true });

    if (this.canVibrate) {
      const durationMs = intensity === 'heavy' ? 26 : intensity === 'medium' ? 16 : 10;
      try {
        navigator.vibrate(durationMs);
      } catch {
        // Ignore browser vibration restrictions
      }
      return;
    }

    if (this.isIOS) {
      try {
        this.ensureSwitchMounted();
        this.switchLabel?.click();
      } catch {
        // Ignore synthetic click errors
      }
    }
  }

  triggerCollision(durationMs = 15): void {
    if (!this.enabled) return;
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (now - this.lastCollisionMs < COLLISION_MIN_INTERVAL_MS) return;
    this.lastCollisionMs = now;

    const ms = Math.max(6, Math.min(60, Math.round(durationMs)));
    this.postNativeBridge({ durationMs: ms, gesture: false });

    if (this.canVibrate) {
      try {
        navigator.vibrate(ms);
      } catch {
        // Ignore browser vibration restrictions
      }
    }
  }

  mountForTesting(): void {
    this.ensureSwitchMounted();
  }

  destroy(): void {
    const layer = typeof document !== 'undefined' ? document.getElementById('haptic-proxy-layer') : null;
    layer?.classList.remove('active');
    this.lastProxyActive = null;
    this.switchContainer?.remove();
    this.switchContainer = null;
    this.switchLabel = null;
  }
}

export const haptics = new HapticsManager();
