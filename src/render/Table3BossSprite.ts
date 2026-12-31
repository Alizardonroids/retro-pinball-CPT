import table3BossSheetUrl from '../assets/sprites/table3-lazarus-boss-sheet.png';
import type { BossArenaPhase } from '../game/BossArenaEngine';

export const TABLE3_BOSS_COLS = 4;
export const TABLE3_BOSS_ROWS = 2;
export const TABLE3_BOSS_DRAW_W = 116;
export const TABLE3_BOSS_DRAW_H = 122;
export const TABLE3_BOSS_IDLE_FPS = 2.5;
export const TABLE3_BOSS_HURT_DURATION_MS = 180;
/** Top 180ms of BossArenaEngine's 220ms damage flash triggers HURT frame (blocked guard hits have flashMs === 0). */
export const TABLE3_BOSS_HURT_FLASH_THRESHOLD_MS = 40;
export const TABLE3_BOSS_DEFEATED_DURATION_MS = 800;

const OVERLOAD_BURST_MAX_MS = 420;
const RECOIL_DURATION_REF_MS = 210;
const RECOIL_VISUAL_SCALE = 0.65;

/** Normalized twin wiper-emitter hotspots calibrated from the 1344x756 (336x378 cell) LAZARUS GROUP sheet. */
export const TABLE3_BOSS_TELEGRAPH_LEFT_EMITTER = { x: 0.145, y: 0.445 } as const;
export const TABLE3_BOSS_TELEGRAPH_RIGHT_EMITTER = { x: 0.855, y: 0.445 } as const;
export const TABLE3_BOSS_ATTACK_LEFT_MUZZLE = { x: 0.195, y: 0.495 } as const;
export const TABLE3_BOSS_ATTACK_RIGHT_MUZZLE = { x: 0.805, y: 0.495 } as const;

export type Table3BossAnimState =
  | 'IDLE'
  | 'GUARD'
  | 'TELEGRAPH'
  | 'ATTACK'
  | 'HURT'
  | 'STUNNED'
  | 'DEFEATED';

export const TABLE3_BOSS_STATE_FRAME_MAP: Readonly<
  Record<Table3BossAnimState, readonly [number, number]>
> = {
  IDLE: [0, 0], // alternates with (1, 0) at 2.5 FPS
  TELEGRAPH: [2, 0],
  ATTACK: [3, 0],
  HURT: [0, 1],
  STUNNED: [1, 1],
  GUARD: [2, 1],
  DEFEATED: [3, 1],
};

export interface Table3BossSourceRect {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
}

export interface Table3BossCellAnchor {
  ax: number; // normalized 0..1 within cell width
  ay: number; // normalized 0..1 within cell height
}

/**
 * Per-frame calibrated anchors derived from opaque sprite centroids of the
 * 1344x756 (336x378 cell) transparent LAZARUS GROUP sheet so the mainframe torso
 * stays locked onto the Matter.js collider (boss.x, boss.y, radius = 34) across all 8 poses.
 */
export const TABLE3_BOSS_CELL_ANCHORS: Readonly<Record<number, Table3BossCellAnchor>> = {
  0: { ax: 0.499, ay: 0.487 }, // Idle A (matched with Idle B for zero-jitter 2.5 FPS loop)
  1: { ax: 0.499, ay: 0.487 }, // Idle B
  2: { ax: 0.497, ay: 0.475 }, // Telegraph (twin wiper emitters charging)
  3: { ax: 0.499, ay: 0.483 }, // Attack (twin wiper emitters firing)
  4: { ax: 0.484, ay: 0.457 }, // Hurt (armor spark recoil)
  5: { ax: 0.491, ay: 0.498 }, // Stunned (overloaded chassis)
  6: { ax: 0.524, ay: 0.456 }, // Guard (hex firewall shield raised)
  7: { ax: 0.483, ay: 0.553 }, // Defeated (powered-down hull)
};

export function frameIndexToGrid(frameIndex: number): { col: number; row: number } {
  const maxIdx = TABLE3_BOSS_COLS * TABLE3_BOSS_ROWS - 1;
  const clamped = Math.max(0, Math.min(maxIdx, Math.floor(frameIndex)));
  return {
    col: clamped % TABLE3_BOSS_COLS,
    row: Math.floor(clamped / TABLE3_BOSS_COLS),
  };
}

/**
 * Dynamically slices a cell from any image resolution using cols=4, rows=2
 * so resizing or re-compressing the PNG never breaks frame cropping.
 */
export function getTable3BossSourceRect(
  col: number,
  row: number,
  imgWidth: number,
  imgHeight: number,
): Table3BossSourceRect {
  const c = Math.max(0, Math.min(TABLE3_BOSS_COLS - 1, Math.floor(col)));
  const r = Math.max(0, Math.min(TABLE3_BOSS_ROWS - 1, Math.floor(row)));
  const frameW = imgWidth / TABLE3_BOSS_COLS;
  const frameH = imgHeight / TABLE3_BOSS_ROWS;
  return {
    sx: c * frameW,
    sy: r * frameH,
    sw: frameW,
    sh: frameH,
  };
}

export function getTable3BossCellAnchor(frameIndex: number): Table3BossCellAnchor {
  const maxIdx = TABLE3_BOSS_COLS * TABLE3_BOSS_ROWS - 1;
  const clamped = Math.max(0, Math.min(maxIdx, Math.floor(frameIndex)));
  return TABLE3_BOSS_CELL_ANCHORS[clamped] ?? { ax: 0.5, ay: 0.5 };
}

export interface Table3BossPoseInput {
  phase: BossArenaPhase;
  phaseTimerMs: number;
  simTimeMs: number;
  guardActive: boolean;
  enraged: boolean;
  exposedMs: number;
  stunnedMs: number;
  flashMs: number;
  recoilMs: number;
  recoilX: number;
  recoilY: number;
  slamAttackTelegraphMs: number;
  slamAttackSlamMs: number;
  bossOverloadMs: number;
  reducedMotion: boolean;
}

export interface Table3BossPose {
  state: Table3BossAnimState;
  frameIndex: number;
  col: number;
  row: number;
  offsetX: number;
  offsetY: number;
  scale: number;
  alpha: number;
  telegraphGlowAlpha: number;
  emitterBurstAlpha: number;
  hitFlashAlpha: number;
  anchor: Table3BossCellAnchor;
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function buildPose(
  state: Table3BossAnimState,
  frameIndex: number,
  partial: Partial<Omit<Table3BossPose, 'state' | 'frameIndex' | 'col' | 'row' | 'anchor'>> = {},
): Table3BossPose {
  const { col, row } = frameIndexToGrid(frameIndex);
  return {
    state,
    frameIndex,
    col,
    row,
    offsetX: partial.offsetX ?? 0,
    offsetY: partial.offsetY ?? 0,
    scale: partial.scale ?? 1,
    alpha: partial.alpha ?? 1,
    telegraphGlowAlpha: partial.telegraphGlowAlpha ?? 0,
    emitterBurstAlpha: partial.emitterBurstAlpha ?? 0,
    hitFlashAlpha: partial.hitFlashAlpha ?? 0,
    anchor: getTable3BossCellAnchor(frameIndex),
  };
}

/**
 * Pure animation state machine mapping BossArenaEngine fields onto the 4x2 LAZARUS GROUP sheet.
 * Priority: DEFEATED > STUNNED > HURT > ATTACK > TELEGRAPH > GUARD > IDLE.
 */
export function resolveTable3BossPose(input: Table3BossPoseInput): Table3BossPose {
  const {
    phase,
    phaseTimerMs,
    simTimeMs,
    guardActive,
    enraged,
    exposedMs,
    stunnedMs,
    flashMs,
    recoilMs,
    recoilX,
    recoilY,
    slamAttackTelegraphMs,
    slamAttackSlamMs,
    bossOverloadMs,
    reducedMotion,
  } = input;

  // 1. DEFEATED (frame 7, col=3, row=1): +10px drop & fade over 800ms
  if (phase === 'VICTORY') {
    const t = clamp01(phaseTimerMs / TABLE3_BOSS_DEFEATED_DURATION_MS);
    const eased = 1 - (1 - t) * (1 - t);
    return buildPose('DEFEATED', 7, {
      offsetY: 10 * eased,
      alpha: 1 - 0.75 * eased,
    });
  }

  // Gentle directional recoil offset scaled from BossArenaEngine recoil fields
  const recoilFrac = reducedMotion ? 0 : clamp01(recoilMs / RECOIL_DURATION_REF_MS) * RECOIL_VISUAL_SCALE;
  const rOffX = recoilFrac > 0 ? recoilX * recoilFrac : 0;
  const rOffY = recoilFrac > 0 ? recoilY * recoilFrac : 0;

  // 2. STUNNED (frame 5, col=1, row=1): subtle sway while chassis shorts out
  if (stunnedMs > 0) {
    const swayX = reducedMotion ? 0 : Math.sin(simTimeMs * 0.006) * 2.2;
    return buildPose('STUNNED', 5, {
      offsetX: swayX + rOffX,
      offsetY: rOffY,
    });
  }

  // 3. HURT (frame 4, col=0, row=1): ±4px jitter + additive white flash
  if (flashMs > TABLE3_BOSS_HURT_FLASH_THRESHOLD_MS) {
    const hurtFrac = clamp01(
      (flashMs - TABLE3_BOSS_HURT_FLASH_THRESHOLD_MS) / TABLE3_BOSS_HURT_DURATION_MS,
    );
    const jitterX = reducedMotion ? 0 : Math.sin(simTimeMs * 0.095) * 4 * hurtFrac;
    return buildPose('HURT', 4, {
      offsetX: jitterX + rOffX,
      offsetY: rOffY,
      hitFlashAlpha: hurtFrac,
    });
  }

  // 4. ATTACK (frame 3, col=3, row=0): Data Purge slam burst or Overload emitter pulse
  const isSlamBurst = slamAttackSlamMs > 240;
  const isOverloadBurst = bossOverloadMs > 200;
  if (isSlamBurst || isOverloadBurst) {
    const slamAlpha = isSlamBurst ? clamp01((slamAttackSlamMs - 200) / 180) : 0;
    const ovAlpha = isOverloadBurst ? clamp01(bossOverloadMs / OVERLOAD_BURST_MAX_MS) : 0;
    return buildPose('ATTACK', 3, {
      offsetX: rOffX,
      offsetY: rOffY,
      emitterBurstAlpha: Math.max(slamAlpha, ovAlpha),
    });
  }

  // 5. TELEGRAPH (frame 2, col=2, row=0): 1.0 -> 1.06 scale pulse & twin-emitter charge glow
  if (slamAttackTelegraphMs > 0) {
    const pulse = reducedMotion ? 0.5 : 0.5 + 0.5 * Math.sin(simTimeMs * 0.024);
    return buildPose('TELEGRAPH', 2, {
      offsetX: rOffX,
      offsetY: rOffY,
      scale: 1 + 0.06 * pulse,
      telegraphGlowAlpha: 0.55 + 0.45 * pulse,
    });
  }

  // 6. GUARD (frame 6, col=2, row=1): hex firewall shield raised while active & un-enraged
  if (guardActive && !enraged && exposedMs <= 0) {
    return buildPose('GUARD', 6, {
      offsetX: rOffX,
      offsetY: rOffY,
    });
  }

  // 7. IDLE (frames 0 & 1, col=0..1, row=0): 2.5 FPS alternation + ±2.5px hover bob
  const frameDurationMs = 1000 / TABLE3_BOSS_IDLE_FPS;
  const frameIndex = Math.floor(Math.max(0, simTimeMs) / frameDurationMs) % 2;
  const bobY = reducedMotion ? 0 : Math.sin(simTimeMs * 0.0055) * 2.5;
  return buildPose('IDLE', frameIndex, {
    offsetX: rOffX,
    offsetY: bobY + rOffY,
  });
}

// ---------------------------------------------------------------------------
// Preloaded Sprite Sheet + Lazy Cached Offscreen Variant Palette Remap
// ---------------------------------------------------------------------------

let table3BossImg: HTMLImageElement | null = null;
let table3BossReady = false;
let table3BossLoadPromise: Promise<void> | null = null;
let variantTable3BossCanvas: HTMLCanvasElement | null = null;

export function preloadTable3BossSprite(): Promise<void> {
  if (table3BossLoadPromise) return table3BossLoadPromise;
  if (typeof Image === 'undefined') {
    table3BossLoadPromise = Promise.resolve();
    return table3BossLoadPromise;
  }

  table3BossLoadPromise = new Promise<void>((resolve) => {
    const img = new Image();
    img.decoding = 'async';
    let settled = false;
    const finish = (): void => {
      if (settled) return;
      settled = true;
      if (img.naturalWidth > 0) table3BossReady = true;
      resolve();
    };
    img.onload = finish;
    img.onerror = finish;
    img.src = table3BossSheetUrl;
    if (typeof img.decode === 'function') {
      img.decode().then(finish).catch(() => {
        // onload / onerror fallback handles resolution
      });
    }
    table3BossImg = img;
  });
  return table3BossLoadPromise;
}

preloadTable3BossSprite();

export function isTable3BossSheetReady(): boolean {
  return table3BossReady && table3BossImg !== null && table3BossImg.naturalWidth > 0;
}

/**
 * Lazily caches a crimson/violet Variant LAZARUS GROUP sheet while preserving dark outlines,
 * glowing amber visor/core rings, and bright white energy bursts.
 */
function getVariantTable3BossSheetCanvas(): HTMLCanvasElement | null {
  if (variantTable3BossCanvas) return variantTable3BossCanvas;
  if (!isTable3BossSheetReady() || !table3BossImg) return null;
  if (typeof document === 'undefined') return null;

  const w = table3BossImg.naturalWidth;
  const h = table3BossImg.naturalHeight;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true });
  if (!g) return null;

  g.drawImage(table3BossImg, 0, 0, w, h);
  const imgData = g.getImageData(0, 0, w, h);
  const d = imgData.data;

  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] === 0) continue;
    const r = d[i];
    const gr = d[i + 1];
    const b = d[i + 2];
    const lum = 0.299 * r + 0.587 * gr + 0.114 * b;
    // Preserve dark outlines & glowing amber/white cores
    if (lum < 34) continue;
    if (r > 210 && gr > 170) continue;
    // Remap cool navy-blue armor plates toward crimson-violet threat hue
    if (b > r + 18 && b > gr + 6) {
      const shade = Math.max(0.45, Math.min(1.2, lum / 96));
      d[i] = Math.min(255, Math.round(0x8a * shade + 12));
      d[i + 1] = Math.min(255, Math.round(0x2d * shade));
      d[i + 2] = Math.min(255, Math.round(0x6e * shade + 18));
    }
  }

  g.putImageData(imgData, 0, 0);
  variantTable3BossCanvas = c;
  return variantTable3BossCanvas;
}

function drawEmitterGlow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  alpha: number,
  radiusBase: number,
  radiusScale: number,
  isTelegraph: boolean,
): void {
  if (alpha <= 0.02) return;
  const rOuter = radiusBase + alpha * radiusScale;
  const grad = ctx.createRadialGradient(x, y, 1.5, x, y, rOuter);
  if (isTelegraph) {
    grad.addColorStop(0, `rgba(255, 250, 214, ${(0.9 * alpha).toFixed(2)})`);
    grad.addColorStop(0.45, `rgba(242, 201, 76, ${(0.62 * alpha).toFixed(2)})`);
    grad.addColorStop(1, 'rgba(62, 196, 212, 0)');
  } else {
    grad.addColorStop(0, `rgba(240, 255, 255, ${(0.95 * alpha).toFixed(2)})`);
    grad.addColorStop(0.42, `rgba(62, 196, 212, ${(0.72 * alpha).toFixed(2)})`);
    grad.addColorStop(0.78, `rgba(242, 201, 76, ${(0.34 * alpha).toFixed(2)})`);
    grad.addColorStop(1, 'rgba(62, 196, 212, 0)');
  }
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(x, y, rOuter, 0, Math.PI * 2);
  ctx.fill();
}

/**
 * Renders the dynamically sliced 4x2 LAZARUS GROUP sprite centered around (cx, cy)
 * with zero shadowBlur. Returns false while decoding so procedural fallback runs.
 */
export function drawTable3BossSprite(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  pose: Table3BossPose,
  isVariant: boolean,
  drawW = TABLE3_BOSS_DRAW_W,
  drawH = TABLE3_BOSS_DRAW_H,
): boolean {
  if (!isTable3BossSheetReady() || !table3BossImg) return false;
  const source: CanvasImageSource = (isVariant ? getVariantTable3BossSheetCanvas() : null) ?? table3BossImg;
  const { sx, sy, sw, sh } = getTable3BossSourceRect(
    pose.col,
    pose.row,
    table3BossImg.naturalWidth,
    table3BossImg.naturalHeight,
  );
  const dx = -pose.anchor.ax * drawW;
  const dy = -pose.anchor.ay * drawH;

  ctx.save();
  ctx.globalAlpha = pose.alpha;
  ctx.translate(cx + pose.offsetX, cy + pose.offsetY);
  ctx.scale(pose.scale, pose.scale);

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, sx, sy, sw, sh, dx, dy, drawW, drawH);

  // Additive twin-emitter charge glow during TELEGRAPH
  if (pose.telegraphGlowAlpha > 0.02 && pose.state === 'TELEGRAPH') {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    drawEmitterGlow(
      ctx,
      dx + TABLE3_BOSS_TELEGRAPH_LEFT_EMITTER.x * drawW,
      dy + TABLE3_BOSS_TELEGRAPH_LEFT_EMITTER.y * drawH,
      pose.telegraphGlowAlpha,
      11,
      11,
      true,
    );
    drawEmitterGlow(
      ctx,
      dx + TABLE3_BOSS_TELEGRAPH_RIGHT_EMITTER.x * drawW,
      dy + TABLE3_BOSS_TELEGRAPH_RIGHT_EMITTER.y * drawH,
      pose.telegraphGlowAlpha,
      11,
      11,
      true,
    );
    ctx.restore();
  }

  // Additive twin-emitter burst glow during ATTACK
  if (pose.state === 'ATTACK' && pose.emitterBurstAlpha > 0.02) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    drawEmitterGlow(
      ctx,
      dx + TABLE3_BOSS_ATTACK_LEFT_MUZZLE.x * drawW,
      dy + TABLE3_BOSS_ATTACK_LEFT_MUZZLE.y * drawH,
      pose.emitterBurstAlpha,
      12,
      14,
      false,
    );
    drawEmitterGlow(
      ctx,
      dx + TABLE3_BOSS_ATTACK_RIGHT_MUZZLE.x * drawW,
      dy + TABLE3_BOSS_ATTACK_RIGHT_MUZZLE.y * drawH,
      pose.emitterBurstAlpha,
      12,
      14,
      false,
    );
    ctx.restore();
  }

  // Additive white silhouette flash overlay on HURT
  if (pose.hitFlashAlpha > 0.05 && pose.state === 'HURT') {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = pose.alpha * 0.42 * pose.hitFlashAlpha;
    ctx.drawImage(source, sx, sy, sw, sh, dx, dy, drawW, drawH);
    ctx.restore();
  }

  ctx.restore();
  return true;
}

// ---------------------------------------------------------------------------
// Ambient Drifting Forensic Telemetry Data Motes (Capped, Zero shadowBlur)
// ---------------------------------------------------------------------------

interface DataMote {
  x: number;
  y: number;
  baseX: number;
  vy: number;
  swayAmp: number;
  swayFreq: number;
  phase: number;
  radius: number;
  alpha: number;
  lifeMs: number;
  maxLifeMs: number;
  color: string;
}

const DATA_MOTE_COLORS = ['#3EC4D4', '#F2C94C', '#FFE066', '#8FF2FF'] as const;

export class ArenaDataMoteField {
  static readonly MAX_MOTES = 22;

  private readonly motes: DataMote[] = [];
  private lastNowMs = 0;
  private spawnAccumMs = 0;
  private seeded = false;

  private seed(width: number, topY: number, height: number): void {
    this.seeded = true;
    const count = Math.min(ArenaDataMoteField.MAX_MOTES, 14);
    for (let i = 0; i < count; i++) {
      const mote = this.createMote(width, topY, height);
      mote.y = topY + Math.random() * Math.max(1, height);
      mote.lifeMs = Math.random() * mote.maxLifeMs;
      this.motes.push(mote);
    }
  }

  private createMote(width: number, topY: number, height: number): DataMote {
    const roll = Math.random();
    let x: number;
    let y: number;
    if (roll < 0.36) {
      x = 14 + Math.random() * Math.max(20, width * 0.22);
      y = topY + height * (0.4 + Math.random() * 0.6);
    } else if (roll < 0.72) {
      x = width - 14 - Math.random() * Math.max(20, width * 0.22);
      y = topY + height * (0.4 + Math.random() * 0.6);
    } else {
      x = 24 + Math.random() * Math.max(24, width - 48);
      y = topY + height * (0.78 + Math.random() * 0.22);
    }

    const maxLifeMs = 2200 + Math.random() * 2200;
    return {
      x,
      y,
      baseX: x,
      vy: -(14 + Math.random() * 20),
      swayAmp: 2.5 + Math.random() * 6,
      swayFreq: 0.0016 + Math.random() * 0.0022,
      phase: Math.random() * Math.PI * 2,
      radius: 0.9 + Math.random() * 1.25,
      alpha: 0.16 + Math.random() * 0.26,
      lifeMs: maxLifeMs,
      maxLifeMs,
      color: DATA_MOTE_COLORS[Math.floor(Math.random() * DATA_MOTE_COLORS.length)],
    };
  }

  updateAndDraw(
    ctx: CanvasRenderingContext2D,
    width: number,
    topY: number,
    height: number,
    nowMs: number,
    reducedMotion: boolean,
    overloadBoost = 0,
  ): void {
    if (reducedMotion || width <= 0 || height <= 0) {
      this.lastNowMs = nowMs;
      return;
    }

    if (!this.seeded) {
      this.seed(width, topY, height);
    }

    const rawDt = this.lastNowMs > 0 ? nowMs - this.lastNowMs : 16.67;
    this.lastNowMs = nowMs;
    const clampedDt = Math.max(0, Math.min(50, rawDt));
    const boost = clamp01(overloadBoost);
    const speedMult = 1 + boost * 0.65;
    const alphaMult = 1 + boost * 0.35;
    const spawnIntervalMs = Math.max(70, 145 - boost * 60);

    if (clampedDt > 0) {
      this.spawnAccumMs += clampedDt;
      while (
        this.spawnAccumMs >= spawnIntervalMs &&
        this.motes.length < ArenaDataMoteField.MAX_MOTES
      ) {
        this.spawnAccumMs -= spawnIntervalMs;
        this.motes.push(this.createMote(width, topY, height));
      }
      if (this.motes.length >= ArenaDataMoteField.MAX_MOTES) {
        this.spawnAccumMs = 0;
      }

      const dtSec = clampedDt / 1000;
      for (let i = this.motes.length - 1; i >= 0; i--) {
        const m = this.motes[i];
        m.lifeMs -= clampedDt;
        if (m.lifeMs <= 0 || m.y < topY + 6) {
          this.motes.splice(i, 1);
          continue;
        }
        m.y += m.vy * speedMult * dtSec;
        m.phase += m.swayFreq * clampedDt;
        m.x = m.baseX + Math.sin(m.phase) * m.swayAmp;
      }
    }

    if (this.motes.length === 0) return;

    ctx.save();
    for (const m of this.motes) {
      const lifeRatio = clamp01(m.lifeMs / Math.max(1, m.maxLifeMs));
      const fadeIn = Math.min(1, (1 - lifeRatio) * 5);
      const fadeOut = Math.min(1, lifeRatio * 2.5);
      ctx.globalAlpha = Math.min(0.65, m.alpha * alphaMult * fadeIn * fadeOut);
      ctx.fillStyle = m.color;
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.radius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  getMoteCount(): number {
    return this.motes.length;
  }
}
