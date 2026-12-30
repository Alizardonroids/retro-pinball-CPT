import table2BossSheetUrl from '../assets/sprites/table2-fin7-boss-sheet.png';
import type { BossArenaPhase } from '../game/BossArenaEngine';

export const TABLE2_BOSS_COLS = 4;
export const TABLE2_BOSS_ROWS = 2;
export const TABLE2_BOSS_DRAW_W = 116;
export const TABLE2_BOSS_DRAW_H = 122;
export const TABLE2_BOSS_IDLE_FPS = 2.5;
export const TABLE2_BOSS_HURT_DURATION_MS = 180;
/** Top 180ms of BossArenaEngine's 220ms damage flash triggers HURT frame (blocked guard hits have flashMs === 0). */
export const TABLE2_BOSS_HURT_FLASH_THRESHOLD_MS = 40;
export const TABLE2_BOSS_DEFEATED_DURATION_MS = 800;

const CANNON_MUZZLE_FLASH_MAX_MS = 360;
const RECOIL_DURATION_REF_MS = 210;
const RECOIL_VISUAL_SCALE = 0.65;

/** Normalized twin-cannon hotspots calibrated from the 1344x756 (336x378 cell) FIN7 Intrusion sheet. */
export const TABLE2_BOSS_TELEGRAPH_LEFT_CANNON = { x: 0.145, y: 0.515 } as const;
export const TABLE2_BOSS_TELEGRAPH_RIGHT_CANNON = { x: 0.855, y: 0.515 } as const;
export const TABLE2_BOSS_ATTACK_LEFT_MUZZLE = { x: 0.235, y: 0.505 } as const;
export const TABLE2_BOSS_ATTACK_RIGHT_MUZZLE = { x: 0.840, y: 0.505 } as const;

export type Table2BossAnimState =
  | 'IDLE'
  | 'GUARD'
  | 'TELEGRAPH'
  | 'ATTACK'
  | 'HURT'
  | 'STUNNED'
  | 'DEFEATED';

export const TABLE2_BOSS_STATE_FRAME_MAP: Readonly<
  Record<Table2BossAnimState, readonly [number, number]>
> = {
  IDLE: [0, 0], // alternates with (1, 0) at 2.5 FPS
  TELEGRAPH: [2, 0],
  ATTACK: [3, 0],
  HURT: [0, 1],
  STUNNED: [1, 1],
  GUARD: [2, 1],
  DEFEATED: [3, 1],
};

export interface Table2BossSourceRect {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
}

export interface Table2BossCellAnchor {
  ax: number; // normalized 0..1 within cell width
  ay: number; // normalized 0..1 within cell height
}

/**
 * Per-frame calibrated anchors derived from opaque sprite centroids of the
 * 1344x756 (336x378 cell) transparent FIN7 Intrusion sheet so the mech torso
 * stays locked onto the Matter.js collider (boss.x, boss.y, radius = 34) across all 8 poses.
 */
export const TABLE2_BOSS_CELL_ANCHORS: Readonly<Record<number, Table2BossCellAnchor>> = {
  0: { ax: 0.486, ay: 0.468 }, // Idle A (matched with Idle B for zero-jitter 2.5 FPS loop)
  1: { ax: 0.486, ay: 0.468 }, // Idle B
  2: { ax: 0.484, ay: 0.449 }, // Telegraph (twin payload cannons charging)
  3: { ax: 0.420, ay: 0.454 }, // Attack (twin payload cannons firing)
  4: { ax: 0.448, ay: 0.472 }, // Hurt (recoil sparks)
  5: { ax: 0.526, ay: 0.535 }, // Stunned (overloaded chassis)
  6: { ax: 0.513, ay: 0.473 }, // Guard (firewall hex barrier raised)
  7: { ax: 0.477, ay: 0.571 }, // Defeated (shutdown core)
};

export function frameIndexToGrid(frameIndex: number): { col: number; row: number } {
  const maxIdx = TABLE2_BOSS_COLS * TABLE2_BOSS_ROWS - 1;
  const clamped = Math.max(0, Math.min(maxIdx, Math.floor(frameIndex)));
  return {
    col: clamped % TABLE2_BOSS_COLS,
    row: Math.floor(clamped / TABLE2_BOSS_COLS),
  };
}

/**
 * Dynamically slices a cell from any image resolution using cols=4, rows=2
 * so resizing or re-compressing the PNG never breaks frame cropping.
 */
export function getTable2BossSourceRect(
  col: number,
  row: number,
  imgWidth: number,
  imgHeight: number,
): Table2BossSourceRect {
  const c = Math.max(0, Math.min(TABLE2_BOSS_COLS - 1, Math.floor(col)));
  const r = Math.max(0, Math.min(TABLE2_BOSS_ROWS - 1, Math.floor(row)));
  const frameW = imgWidth / TABLE2_BOSS_COLS;
  const frameH = imgHeight / TABLE2_BOSS_ROWS;
  return {
    sx: c * frameW,
    sy: r * frameH,
    sw: frameW,
    sh: frameH,
  };
}

export function getTable2BossCellAnchor(frameIndex: number): Table2BossCellAnchor {
  const maxIdx = TABLE2_BOSS_COLS * TABLE2_BOSS_ROWS - 1;
  const clamped = Math.max(0, Math.min(maxIdx, Math.floor(frameIndex)));
  return TABLE2_BOSS_CELL_ANCHORS[clamped] ?? { ax: 0.50, ay: 0.52 };
}

export interface Table2BossPoseInput {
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
  cannonRecoilMs: readonly [number, number];
  cannonMuzzleFlashMs: readonly [number, number];
  reducedMotion: boolean;
}

export interface Table2BossPose {
  state: Table2BossAnimState;
  frameIndex: number;
  col: number;
  row: number;
  offsetX: number;
  offsetY: number;
  scale: number;
  alpha: number;
  telegraphGlowAlpha: number;
  leftMuzzleAlpha: number;
  rightMuzzleAlpha: number;
  hitFlashAlpha: number;
  anchor: Table2BossCellAnchor;
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function buildPose(
  state: Table2BossAnimState,
  frameIndex: number,
  partial: Partial<Omit<Table2BossPose, 'state' | 'frameIndex' | 'col' | 'row' | 'anchor'>> = {},
): Table2BossPose {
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
    leftMuzzleAlpha: partial.leftMuzzleAlpha ?? 0,
    rightMuzzleAlpha: partial.rightMuzzleAlpha ?? 0,
    hitFlashAlpha: partial.hitFlashAlpha ?? 0,
    anchor: getTable2BossCellAnchor(frameIndex),
  };
}

/**
 * Pure animation state machine mapping BossArenaEngine fields onto the 4x2 Table2Boss sheet.
 * Priority: DEFEATED > STUNNED > HURT > ATTACK > TELEGRAPH > GUARD > IDLE.
 */
export function resolveTable2BossPose(input: Table2BossPoseInput): Table2BossPose {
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
    cannonRecoilMs,
    cannonMuzzleFlashMs,
    reducedMotion,
  } = input;

  // 1. DEFEATED (frame 7, col=3, row=1): +10px drop & fade over 800ms
  if (phase === 'VICTORY') {
    const t = clamp01(phaseTimerMs / TABLE2_BOSS_DEFEATED_DURATION_MS);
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

  // 2. STUNNED (frame 5, col=1, row=1): subtle sway alongside orbiting stun stars
  if (stunnedMs > 0) {
    const swayX = reducedMotion ? 0 : Math.sin(simTimeMs * 0.006) * 2.2;
    return buildPose('STUNNED', 5, {
      offsetX: swayX + rOffX,
      offsetY: rOffY,
    });
  }

  // 3. HURT (frame 4, col=0, row=1): ±4px jitter + additive white flash
  // Blocked guard hits have flashMs === 0, so they fall through to GUARD.
  if (flashMs > TABLE2_BOSS_HURT_FLASH_THRESHOLD_MS) {
    const hurtFrac = clamp01(
      (flashMs - TABLE2_BOSS_HURT_FLASH_THRESHOLD_MS) / TABLE2_BOSS_HURT_DURATION_MS,
    );
    const jitterX = reducedMotion ? 0 : Math.sin(simTimeMs * 0.095) * 4 * hurtFrac;
    return buildPose('HURT', 4, {
      offsetX: jitterX + rOffX,
      offsetY: rOffY,
      hitFlashAlpha: hurtFrac,
    });
  }

  // 4. ATTACK (frame 3, col=3, row=0): Slam burst or Fireball Volley twin cannon firing
  const leftCannonRecoil = cannonRecoilMs[0] ?? 0;
  const rightCannonRecoil = cannonRecoilMs[1] ?? 0;
  const leftMuzzleMs = cannonMuzzleFlashMs[0] ?? 0;
  const rightMuzzleMs = cannonMuzzleFlashMs[1] ?? 0;
  const isSlamBurst = slamAttackSlamMs > 240;

  if (
    isSlamBurst ||
    leftCannonRecoil > 0 ||
    rightCannonRecoil > 0 ||
    leftMuzzleMs > 0 ||
    rightMuzzleMs > 0
  ) {
    const slamBurst = isSlamBurst ? clamp01((slamAttackSlamMs - 200) / 180) : 0;
    const leftMuzzleAlpha = Math.max(slamBurst, clamp01(leftMuzzleMs / CANNON_MUZZLE_FLASH_MAX_MS));
    const rightMuzzleAlpha = Math.max(slamBurst, clamp01(rightMuzzleMs / CANNON_MUZZLE_FLASH_MAX_MS));
    return buildPose('ATTACK', 3, {
      offsetX: rOffX,
      offsetY: rOffY,
      leftMuzzleAlpha,
      rightMuzzleAlpha,
    });
  }

  // 5. TELEGRAPH (frame 2, col=2, row=0): 1.0 -> 1.06 scale pulse & twin-cannon charge glow
  if (slamAttackTelegraphMs > 0) {
    const pulse = reducedMotion ? 0.5 : 0.5 + 0.5 * Math.sin(simTimeMs * 0.024);
    return buildPose('TELEGRAPH', 2, {
      offsetX: rOffX,
      offsetY: rOffY,
      scale: 1 + 0.06 * pulse,
      telegraphGlowAlpha: 0.55 + 0.45 * pulse,
    });
  }

  // 6. GUARD (frame 6, col=2, row=1): arm cannons crossed while unbroken & un-enraged
  if (guardActive && !enraged && exposedMs <= 0) {
    return buildPose('GUARD', 6, {
      offsetX: rOffX,
      offsetY: rOffY,
    });
  }

  // 7. IDLE (frames 0 & 1, col=0..1, row=0): 2.5 FPS alternation + ±2.5px sinusoidal hover bob
  const frameDurationMs = 1000 / TABLE2_BOSS_IDLE_FPS;
  const frameIndex = Math.floor(Math.max(0, simTimeMs) / frameDurationMs) % 2;
  const bobY = reducedMotion ? 0 : Math.sin(simTimeMs * 0.0055) * 2.5;
  return buildPose('IDLE', frameIndex, {
    offsetX: rOffX,
    offsetY: bobY + rOffY,
  });
}

// ---------------------------------------------------------------------------
// Preloaded Sprite Sheet + Lazy Cached Offscreen Gen-4 Variant Variant
// ---------------------------------------------------------------------------

let table2BossImg: HTMLImageElement | null = null;
let table2BossReady = false;
let table2BossLoadPromise: Promise<void> | null = null;
let variantTable2BossCanvas: HTMLCanvasElement | null = null;

export function preloadTable2BossBossSprite(): Promise<void> {
  if (table2BossLoadPromise) return table2BossLoadPromise;
  if (typeof Image === 'undefined') {
    table2BossLoadPromise = Promise.resolve();
    return table2BossLoadPromise;
  }

  table2BossLoadPromise = new Promise<void>((resolve) => {
    const img = new Image();
    img.decoding = 'async';
    let settled = false;
    const finish = (): void => {
      if (settled) return;
      settled = true;
      if (img.naturalWidth > 0) table2BossReady = true;
      resolve();
    };
    img.onload = finish;
    img.onerror = finish;
    img.src = table2BossSheetUrl;
    if (typeof img.decode === 'function') {
      img.decode().then(finish).catch(() => {
        // onload / onerror fallback handles resolution
      });
    }
    table2BossImg = img;
  });
  return table2BossLoadPromise;
}

preloadTable2BossBossSprite();

export function isTable2BossSheetReady(): boolean {
  return table2BossReady && table2BossImg !== null && table2BossImg.naturalWidth > 0;
}

/**
 * Generates and caches a Gen-4 Variant Table2Boss variant by remapping crimson-red
 * body tones toward magenta-pink (#D63E8A family) while preserving dark ink
 * outlines, yellow belly/cannon stripes, and blazing white-gold flame cores.
 */
function getVariantTable2BossSheetCanvas(): HTMLCanvasElement | null {
  if (variantTable2BossCanvas) return variantTable2BossCanvas;
  if (!isTable2BossSheetReady() || !table2BossImg) return null;
  if (typeof document === 'undefined') return null;

  const w = table2BossImg.naturalWidth;
  const h = table2BossImg.naturalHeight;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true });
  if (!g) return null;

  g.drawImage(table2BossImg, 0, 0, w, h);
  const imgData = g.getImageData(0, 0, w, h);
  const d = imgData.data;

  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] === 0) continue;

    const r = d[i];
    const gr = d[i + 1];
    const b = d[i + 2];
    const lum = 0.299 * r + 0.587 * gr + 0.114 * b;

    // Preserve dark ink outlines & gunmetal cannons
    if (lum < 48) continue;
    // Preserve bright white/yellow flame cores & specular highlights
    if (r > 230 && gr > 200) continue;
    // Preserve yellow belly plates & gold cannon bands
    if (r > 155 && gr > 125 && b < 120 && r - gr < 60) continue;
    // Preserve bright orange outer flame tongues
    if (r > 215 && gr > 100 && gr <= 200 && b < 85 && r - gr < 120) continue;

    // Remap crimson-red/coral body & pink snout/legs to Gen-4 Variant magenta-pink (#D63E8A)
    if (r > 105 && r - gr > 34 && r - b > 18) {
      const shade = Math.max(0.42, Math.min(1.18, lum / 128));
      d[i] = Math.min(255, Math.round(0xd6 * shade));
      d[i + 1] = Math.min(255, Math.round(0x3e * shade + b * 0.16));
      d[i + 2] = Math.min(255, Math.round(0x8a * shade + (r - gr) * 0.22));
    }
  }

  g.putImageData(imgData, 0, 0);
  variantTable2BossCanvas = c;
  return variantTable2BossCanvas;
}

function drawCannonBurst(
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
    grad.addColorStop(0, `rgba(255, 255, 232, ${(0.9 * alpha).toFixed(2)})`);
    grad.addColorStop(0.42, `rgba(255, 206, 84, ${(0.62 * alpha).toFixed(2)})`);
    grad.addColorStop(1, 'rgba(255, 92, 24, 0)');
  } else {
    grad.addColorStop(0, `rgba(255, 255, 224, ${(0.94 * alpha).toFixed(2)})`);
    grad.addColorStop(0.38, `rgba(255, 168, 48, ${(0.72 * alpha).toFixed(2)})`);
    grad.addColorStop(0.75, `rgba(232, 68, 22, ${(0.34 * alpha).toFixed(2)})`);
    grad.addColorStop(1, 'rgba(232, 68, 22, 0)');
  }
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(x, y, rOuter, 0, Math.PI * 2);
  ctx.fill();
}

/**
 * Renders the dynamically sliced 4x2 Volcanic Table2Boss sprite centered around (cx, cy)
 * using imageSmoothingEnabled = true and zero shadowBlur. Returns false while decoding.
 */
export function drawTable2BossBossSprite(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  pose: Table2BossPose,
  isVariant: boolean,
  drawW = TABLE2_BOSS_DRAW_W,
  drawH = TABLE2_BOSS_DRAW_H,
): boolean {
  if (!isTable2BossSheetReady() || !table2BossImg) return false;
  const source: CanvasImageSource = (isVariant ? getVariantTable2BossSheetCanvas() : null) ?? table2BossImg;
  const { sx, sy, sw, sh } = getTable2BossSourceRect(
    pose.col,
    pose.row,
    table2BossImg.naturalWidth,
    table2BossImg.naturalHeight,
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

  // Additive twin-cannon plasma/magma charge glow during TELEGRAPH (zero shadowBlur)
  if (pose.telegraphGlowAlpha > 0.02 && pose.state === 'TELEGRAPH') {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    drawCannonBurst(
      ctx,
      dx + TABLE2_BOSS_TELEGRAPH_LEFT_CANNON.x * drawW,
      dy + TABLE2_BOSS_TELEGRAPH_LEFT_CANNON.y * drawH,
      pose.telegraphGlowAlpha,
      12,
      12,
      true,
    );
    drawCannonBurst(
      ctx,
      dx + TABLE2_BOSS_TELEGRAPH_RIGHT_CANNON.x * drawW,
      dy + TABLE2_BOSS_TELEGRAPH_RIGHT_CANNON.y * drawH,
      pose.telegraphGlowAlpha,
      12,
      12,
      true,
    );
    ctx.restore();
  }

  // Additive twin-cannon muzzle bursts synced to Fireball Volley / slam (zero shadowBlur)
  if (pose.state === 'ATTACK' && (pose.leftMuzzleAlpha > 0.02 || pose.rightMuzzleAlpha > 0.02)) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    drawCannonBurst(
      ctx,
      dx + TABLE2_BOSS_ATTACK_LEFT_MUZZLE.x * drawW,
      dy + TABLE2_BOSS_ATTACK_LEFT_MUZZLE.y * drawH,
      pose.leftMuzzleAlpha,
      11,
      15,
      false,
    );
    drawCannonBurst(
      ctx,
      dx + TABLE2_BOSS_ATTACK_RIGHT_MUZZLE.x * drawW,
      dy + TABLE2_BOSS_ATTACK_RIGHT_MUZZLE.y * drawH,
      pose.rightMuzzleAlpha,
      11,
      15,
      false,
    );
    ctx.restore();
  }

  // Additive white silhouette flash overlay on HURT (illuminates only opaque sprite pixels)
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
// Lightweight Ambient Drifting Caldera Embers (Capped, Low-Alpha, Zero shadowBlur)
// ---------------------------------------------------------------------------

interface CalderaEmber {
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

const CALDERA_EMBER_COLORS = ['#FFE066', '#F2643B', '#FFB84D', '#FF784F'] as const;

export class ArenaEmberField {
  static readonly MAX_EMBERS = 22;

  private readonly embers: CalderaEmber[] = [];
  private lastNowMs = 0;
  private spawnAccumMs = 0;
  private seeded = false;

  private seed(width: number, topY: number, height: number): void {
    this.seeded = true;
    const count = Math.min(ArenaEmberField.MAX_EMBERS, 14);
    for (let i = 0; i < count; i++) {
      const ember = this.createEmber(width, topY, height);
      ember.y = topY + Math.random() * Math.max(1, height);
      ember.lifeMs = Math.random() * ember.maxLifeMs;
      this.embers.push(ember);
    }
  }

  private createEmber(width: number, topY: number, height: number): CalderaEmber {
    // Favor caldera perimeter lava chutes and lower furnace grate
    const roll = Math.random();
    let x: number;
    let y: number;
    if (roll < 0.36) {
      x = 12 + Math.random() * Math.max(20, width * 0.2);
      y = topY + height * (0.45 + Math.random() * 0.55);
    } else if (roll < 0.72) {
      x = width - 12 - Math.random() * Math.max(20, width * 0.2);
      y = topY + height * (0.45 + Math.random() * 0.55);
    } else {
      x = 24 + Math.random() * Math.max(24, width - 48);
      y = topY + height * (0.78 + Math.random() * 0.22);
    }

    const maxLifeMs = 2200 + Math.random() * 2400;
    return {
      x,
      y,
      baseX: x,
      vy: -(16 + Math.random() * 22),
      swayAmp: 3 + Math.random() * 7,
      swayFreq: 0.0018 + Math.random() * 0.0022,
      phase: Math.random() * Math.PI * 2,
      radius: 0.9 + Math.random() * 1.35,
      alpha: 0.16 + Math.random() * 0.28,
      lifeMs: maxLifeMs,
      maxLifeMs,
      color: CALDERA_EMBER_COLORS[Math.floor(Math.random() * CALDERA_EMBER_COLORS.length)],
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
        this.embers.length < ArenaEmberField.MAX_EMBERS
      ) {
        this.spawnAccumMs -= spawnIntervalMs;
        this.embers.push(this.createEmber(width, topY, height));
      }
      if (this.embers.length >= ArenaEmberField.MAX_EMBERS) {
        this.spawnAccumMs = 0;
      }

      const dtSec = clampedDt / 1000;
      for (let i = this.embers.length - 1; i >= 0; i--) {
        const em = this.embers[i];
        em.lifeMs -= clampedDt;
        if (em.lifeMs <= 0 || em.y < topY + 6) {
          this.embers.splice(i, 1);
          continue;
        }
        em.y += em.vy * speedMult * dtSec;
        em.phase += em.swayFreq * clampedDt;
        em.x = em.baseX + Math.sin(em.phase) * em.swayAmp;
      }
    }

    if (this.embers.length === 0) return;

    ctx.save();
    for (const em of this.embers) {
      const lifeRatio = clamp01(em.lifeMs / Math.max(1, em.maxLifeMs));
      const fadeIn = Math.min(1, (1 - lifeRatio) * 5);
      const fadeOut = Math.min(1, lifeRatio * 2.5);
      ctx.globalAlpha = Math.min(0.65, em.alpha * alphaMult * fadeIn * fadeOut);
      ctx.fillStyle = em.color;
      ctx.beginPath();
      ctx.arc(em.x, em.y, em.radius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  getEmberCount(): number {
    return this.embers.length;
  }
}
