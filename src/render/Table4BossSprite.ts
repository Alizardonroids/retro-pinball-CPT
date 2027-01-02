import table4BossSheetUrl from '../assets/sprites/table4-opfor-boss-sheet.png';
import type { BossArenaPhase, VineGrabPhase } from '../game/BossArenaEngine';

export const TABLE4_BOSS_COLS = 4;
export const TABLE4_BOSS_ROWS = 2;
/** Exact 336:378 (8:9) cell aspect ratio sized snugly to boss.radius = 34 (68px diameter). */
export const TABLE4_BOSS_DRAW_W = 112;
export const TABLE4_BOSS_DRAW_H = 126;
export const TABLE4_BOSS_IDLE_FPS = 2.5;
export const TABLE4_BOSS_HURT_DURATION_MS = 180;
/** Top 180ms of BossArenaEngine's 220ms damage flash triggers HURT frame (blocked guard hits have flashMs === 0). */
export const TABLE4_BOSS_HURT_FLASH_THRESHOLD_MS = 40;
export const TABLE4_BOSS_DEFEATED_DURATION_MS = 800;

/** Normalized mouth center in frame 2 (telegraph, col=2, row=0) for additive charge glow. */
export const TABLE4_BOSS_TELEGRAPH_MOUTH_CENTER = { x: 0.440, y: 0.323 } as const;
/** Normalized left mouth rim in frame 3 (attack, col=3, row=0) for Beam Sweep / spore burst origin. */
export const TABLE4_BOSS_ATTACK_MOUTH_LEFT_RIM = { x: 0.208, y: 0.386 } as const;

export type Table4BossAnimState =
  | 'IDLE'
  | 'GUARD'
  | 'TELEGRAPH'
  | 'ATTACK'
  | 'HURT'
  | 'STUNNED'
  | 'DEFEATED';

export const TABLE4_BOSS_STATE_FRAME_MAP: Readonly<
  Record<Table4BossAnimState, readonly [number, number]>
> = {
  IDLE: [0, 0], // alternates with (1, 0) at 2.5 FPS
  TELEGRAPH: [2, 0],
  ATTACK: [3, 0],
  HURT: [0, 1],
  STUNNED: [1, 1],
  GUARD: [2, 1],
  DEFEATED: [3, 1],
};

export interface Table4BossSourceRect {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
}

export interface Table4BossCellAnchor {
  ax: number; // normalized 0..1 within cell width
  ay: number; // normalized 0..1 within cell height (shifted slightly down/body-centered so hanging stem sits below collider)
}

/**
 * Per-frame calibrated anchors so the pitcher body stays centered on the Matter.js
 * collider (boss.x, boss.y) while the hanging vine stem drapes below without offset.
 */
export const TABLE4_BOSS_CELL_ANCHORS: Readonly<Record<number, Table4BossCellAnchor>> = {
  0: { ax: 0.50, ay: 0.56 },
  1: { ax: 0.50, ay: 0.55 },
  2: { ax: 0.49, ay: 0.55 },
  3: { ax: 0.46, ay: 0.56 },
  4: { ax: 0.49, ay: 0.55 },
  5: { ax: 0.49, ay: 0.55 },
  6: { ax: 0.50, ay: 0.56 },
  7: { ax: 0.50, ay: 0.58 },
};

export function frameIndexToGrid(frameIndex: number): { col: number; row: number } {
  const maxIdx = TABLE4_BOSS_COLS * TABLE4_BOSS_ROWS - 1;
  const clamped = Math.max(0, Math.min(maxIdx, Math.floor(frameIndex)));
  return {
    col: clamped % TABLE4_BOSS_COLS,
    row: Math.floor(clamped / TABLE4_BOSS_COLS),
  };
}

/**
 * Dynamically slices a cell from any image resolution using cols=4, rows=2
 * so resizing or re-compressing the PNG never breaks frame cropping.
 */
export function getTable4BossSourceRect(
  col: number,
  row: number,
  imgWidth: number,
  imgHeight: number,
): Table4BossSourceRect {
  const c = Math.max(0, Math.min(TABLE4_BOSS_COLS - 1, Math.floor(col)));
  const r = Math.max(0, Math.min(TABLE4_BOSS_ROWS - 1, Math.floor(row)));
  const frameW = imgWidth / TABLE4_BOSS_COLS;
  const frameH = imgHeight / TABLE4_BOSS_ROWS;
  return {
    sx: c * frameW,
    sy: r * frameH,
    sw: frameW,
    sh: frameH,
  };
}

export function getTable4BossCellAnchor(frameIndex: number): Table4BossCellAnchor {
  const maxIdx = TABLE4_BOSS_COLS * TABLE4_BOSS_ROWS - 1;
  const clamped = Math.max(0, Math.min(maxIdx, Math.floor(frameIndex)));
  return TABLE4_BOSS_CELL_ANCHORS[clamped] ?? { ax: 0.50, ay: 0.56 };
}

export interface Table4BossPoseInput {
  phase: BossArenaPhase;
  phaseTimerMs: number;
  simTimeMs: number;
  guardActive: boolean;
  enraged: boolean;
  exposedMs: number;
  stunnedMs: number;
  flashMs: number;
  recoilMs: number;
  slamAttackTelegraphMs: number;
  slamAttackSlamMs: number;
  vineGrabPhase: VineGrabPhase;
  reducedMotion: boolean;
}

export interface Table4BossPose {
  state: Table4BossAnimState;
  frameIndex: number;
  col: number;
  row: number;
  offsetX: number;
  offsetY: number;
  scale: number;
  alpha: number;
  telegraphGlowAlpha: number;
  attackBeamAlpha: number;
  hitFlashAlpha: number;
  anchor: Table4BossCellAnchor;
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function buildPose(
  state: Table4BossAnimState,
  frameIndex: number,
  partial: Partial<Omit<Table4BossPose, 'state' | 'frameIndex' | 'col' | 'row' | 'anchor'>> = {},
): Table4BossPose {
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
    attackBeamAlpha: partial.attackBeamAlpha ?? 0,
    hitFlashAlpha: partial.hitFlashAlpha ?? 0,
    anchor: getTable4BossCellAnchor(frameIndex),
  };
}

/**
 * Pure animation state machine mapping BossArenaEngine fields onto the 4x2 Table4Boss sheet.
 * Priority: DEFEATED > STUNNED > HURT > ATTACK > TELEGRAPH > GUARD > IDLE.
 */
export function resolveTable4BossPose(input: Table4BossPoseInput): Table4BossPose {
  const {
    phase,
    phaseTimerMs,
    simTimeMs,
    guardActive,
    enraged,
    exposedMs,
    stunnedMs,
    flashMs,
    slamAttackTelegraphMs,
    slamAttackSlamMs,
    vineGrabPhase,
    reducedMotion,
  } = input;

  // 1. DEFEATED (frame 7, col=3, row=1): drop +12px Y and fade/settle over 800ms
  if (phase === 'VICTORY') {
    const t = clamp01(phaseTimerMs / TABLE4_BOSS_DEFEATED_DURATION_MS);
    const eased = 1 - (1 - t) * (1 - t);
    return buildPose('DEFEATED', 7, {
      offsetY: 12 * eased,
      alpha: 1 - 0.75 * eased,
    });
  }

  // 2. STUNNED (frame 5, col=1, row=1): full stun duration alongside orbiting stun orbs
  if (stunnedMs > 0) {
    return buildPose('STUNNED', 5);
  }

  // 3. HURT (frame 4, col=0, row=1): 180ms impact override with ±4px jitter + additive white flash
  if (flashMs > TABLE4_BOSS_HURT_FLASH_THRESHOLD_MS) {
    const hurtFrac = clamp01(
      (flashMs - TABLE4_BOSS_HURT_FLASH_THRESHOLD_MS) / TABLE4_BOSS_HURT_DURATION_MS,
    );
    const offsetX = reducedMotion ? 0 : Math.sin(simTimeMs * 0.095) * 4 * hurtFrac;
    return buildPose('HURT', 4, {
      offsetX,
      hitFlashAlpha: hurtFrac,
    });
  }

  // 4. ATTACK (frame 3, col=3, row=0): Beam Sweep slam or active Vine Grab launch/hold
  if (slamAttackSlamMs > 0 || vineGrabPhase === 'EXTENDING' || vineGrabPhase === 'HOLDING') {
    const attackBeamAlpha = slamAttackSlamMs > 0 ? clamp01(slamAttackSlamMs / 480) : 0;
    return buildPose('ATTACK', 3, {
      attackBeamAlpha,
    });
  }

  // 5. TELEGRAPH (frame 2, col=2, row=0): Beam Sweep charge or Vine Lash windup
  if (slamAttackTelegraphMs > 0 || vineGrabPhase === 'TELEGRAPH') {
    const pulse = reducedMotion ? 0.5 : 0.5 + 0.5 * Math.sin(simTimeMs * 0.024);
    return buildPose('TELEGRAPH', 2, {
      scale: 1 + 0.06 * pulse,
      telegraphGlowAlpha: 0.55 + 0.45 * pulse,
    });
  }

  // 6. GUARD (frame 6, col=2, row=1): active Vine Guard while unbroken/un-enraged
  if (guardActive && !enraged && exposedMs <= 0) {
    return buildPose('GUARD', 6);
  }

  // 7. IDLE (frames 0 & 1, col=0..1, row=0): 2.5 FPS alternation + ±3px sinusoidal bob
  const frameDurationMs = 1000 / TABLE4_BOSS_IDLE_FPS;
  const frameIndex = Math.floor(Math.max(0, simTimeMs) / frameDurationMs) % 2;
  const offsetY = reducedMotion ? 0 : Math.sin(simTimeMs * 0.0055) * 3.0;
  return buildPose('IDLE', frameIndex, { offsetY });
}

/**
 * Computes exact world-space coordinates of frame 3's left mouth rim for anchoring
 * beams/projectiles consistently across scale, offset, and hitbox anchor calibration.
 */
export function getTable4BossMouthRimWorldPos(
  bossX: number,
  bossY: number,
  pose: Table4BossPose,
  drawW = TABLE4_BOSS_DRAW_W,
  drawH = TABLE4_BOSS_DRAW_H,
): { x: number; y: number } {
  const localX = (TABLE4_BOSS_ATTACK_MOUTH_LEFT_RIM.x - pose.anchor.ax) * drawW * pose.scale;
  const localY = (TABLE4_BOSS_ATTACK_MOUTH_LEFT_RIM.y - pose.anchor.ay) * drawH * pose.scale;
  return {
    x: bossX + pose.offsetX + localX,
    y: bossY + pose.offsetY + localY,
  };
}

// ---------------------------------------------------------------------------
// Preloaded Sprite Sheet + Lazy Cached Offscreen Variant Variant
// ---------------------------------------------------------------------------

let table4BossImg: HTMLImageElement | null = null;
let table4BossReady = false;
let table4BossLoadPromise: Promise<void> | null = null;
let variantTable4BossCanvas: HTMLCanvasElement | null = null;

export function preloadTable4BossBossSprite(): Promise<void> {
  if (table4BossLoadPromise) return table4BossLoadPromise;
  if (typeof Image === 'undefined') {
    table4BossLoadPromise = Promise.resolve();
    return table4BossLoadPromise;
  }

  table4BossLoadPromise = new Promise<void>((resolve) => {
    const img = new Image();
    img.decoding = 'async';
    let settled = false;
    const finish = (): void => {
      if (settled) return;
      settled = true;
      if (img.naturalWidth > 0) table4BossReady = true;
      resolve();
    };
    img.onload = finish;
    img.onerror = finish;
    img.src = table4BossSheetUrl;
    if (typeof img.decode === 'function') {
      img.decode().then(finish).catch(() => {
        // onload / onerror fallback handles resolution
      });
    }
    table4BossImg = img;
  });
  return table4BossLoadPromise;
}

preloadTable4BossBossSprite();

export function isTable4BossSheetReady(): boolean {
  return table4BossReady && table4BossImg !== null && table4BossImg.naturalWidth > 0;
}

function getVariantTable4BossSheetCanvas(): HTMLCanvasElement | null {
  if (variantTable4BossCanvas) return variantTable4BossCanvas;
  if (!isTable4BossSheetReady() || !table4BossImg) return null;
  if (typeof document === 'undefined') return null;

  const w = table4BossImg.naturalWidth;
  const h = table4BossImg.naturalHeight;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true });
  if (!g) return null;

  g.drawImage(table4BossImg, 0, 0, w, h);
  const imgData = g.getImageData(0, 0, w, h);
  const d = imgData.data;

  for (let i = 0; i < d.length; i += 4) {
    const a = d[i + 3];
    if (a === 0) continue;

    const r = d[i];
    const gr = d[i + 1];
    const b = d[i + 2];
    const lum = 0.299 * r + 0.587 * gr + 0.114 * b;

    // Preserve dark ink outlines
    if (lum < 48) continue;
    // Preserve bright white fangs & specular highlights
    if (r > 225 && gr > 225 && b > 215) continue;

    // Shift crimson/pink mouth rim to Variant Table4Boss's cool teal-blue lips
    if (r > 130 && r - gr > 38 && r - b > 30) {
      d[i] = Math.min(255, Math.round(b * 0.7 + 20));
      d[i + 1] = Math.min(255, Math.round(gr * 1.15 + 35));
      d[i + 2] = Math.min(255, Math.round(r * 0.95 + 35));
      continue;
    }

    // Shift golden-yellow pitcher body toward Variant mint-lime green
    if (r > 140 && gr > 125 && b < 120 && r - b > 45 && Math.abs(r - gr) < 60) {
      d[i] = Math.max(0, Math.round(r * 0.76));
      d[i + 1] = Math.min(255, Math.round(gr * 1.08 + 14));
      d[i + 2] = Math.min(255, Math.round(b * 1.05 + 18));
    }
  }

  g.putImageData(imgData, 0, 0);
  variantTable4BossCanvas = c;
  return variantTable4BossCanvas;
}

/**
 * Renders the dynamically sliced 4x2 Overgrown Table4Boss sprite centered around (x, y)
 * using imageSmoothingEnabled = true and zero shadowBlur. Returns true if drawn.
 */
export function drawTable4BossBossSprite(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  pose: Table4BossPose,
  isVariant: boolean,
  drawW = TABLE4_BOSS_DRAW_W,
  drawH = TABLE4_BOSS_DRAW_H,
): boolean {
  if (!isTable4BossSheetReady() || !table4BossImg) return false;
  const source: CanvasImageSource = (isVariant ? getVariantTable4BossSheetCanvas() : null) ?? table4BossImg;
  const { sx, sy, sw, sh } = getTable4BossSourceRect(
    pose.col,
    pose.row,
    table4BossImg.naturalWidth,
    table4BossImg.naturalHeight,
  );
  const dx = -pose.anchor.ax * drawW;
  const dy = -pose.anchor.ay * drawH;

  ctx.save();
  ctx.globalAlpha = pose.alpha;
  ctx.translate(x + pose.offsetX, y + pose.offsetY);
  ctx.scale(pose.scale, pose.scale);

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, sx, sy, sw, sh, dx, dy, drawW, drawH);

  // Additive yellow-green charge glow aligned to frame 2 mouth center (zero shadowBlur)
  if (pose.telegraphGlowAlpha > 0.02 && pose.state === 'TELEGRAPH') {
    const mx = dx + TABLE4_BOSS_TELEGRAPH_MOUTH_CENTER.x * drawW;
    const my = dy + TABLE4_BOSS_TELEGRAPH_MOUTH_CENTER.y * drawH;
    const rOuter = 20 + pose.telegraphGlowAlpha * 14;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const grad = ctx.createRadialGradient(mx, my, 2, mx, my, rOuter);
    grad.addColorStop(0, `rgba(255, 255, 204, ${(0.85 * pose.telegraphGlowAlpha).toFixed(2)})`);
    grad.addColorStop(0.45, `rgba(198, 255, 77, ${(0.58 * pose.telegraphGlowAlpha).toFixed(2)})`);
    grad.addColorStop(1, 'rgba(140, 230, 115, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(mx, my, rOuter, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Additive yellow/green Beam Sweep & spore blast anchored to frame 3 left mouth rim (zero shadowBlur)
  if (pose.attackBeamAlpha > 0.02 && pose.state === 'ATTACK') {
    const mx = dx + TABLE4_BOSS_ATTACK_MOUTH_LEFT_RIM.x * drawW;
    const my = dy + TABLE4_BOSS_ATTACK_MOUTH_LEFT_RIM.y * drawH;
    const a = pose.attackBeamAlpha;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.translate(mx, my);

    // Muzzle flare
    const flare = ctx.createRadialGradient(0, 0, 1.5, 0, 0, 20 + a * 10);
    flare.addColorStop(0, `rgba(255, 251, 209, ${(0.92 * a).toFixed(2)})`);
    flare.addColorStop(0.5, `rgba(182, 255, 76, ${(0.6 * a).toFixed(2)})`);
    flare.addColorStop(1, 'rgba(140, 230, 115, 0)');
    ctx.fillStyle = flare;
    ctx.beginPath();
    ctx.arc(0, 0, 20 + a * 10, 0, Math.PI * 2);
    ctx.fill();

    // Tapered beam cone angled down-left into the arena
    ctx.rotate(2.38);
    const beamLen = 58 + a * 34;
    ctx.fillStyle = `rgba(182, 255, 76, ${(0.52 * a).toFixed(2)})`;
    ctx.beginPath();
    ctx.moveTo(0, -4.5);
    ctx.lineTo(beamLen, -14 * a - 3);
    ctx.lineTo(beamLen, 14 * a + 3);
    ctx.lineTo(0, 4.5);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = `rgba(255, 251, 209, ${(0.88 * a).toFixed(2)})`;
    ctx.beginPath();
    ctx.moveTo(0, -2.2);
    ctx.lineTo(beamLen * 0.92, -5.5 * a - 1);
    ctx.lineTo(beamLen * 0.92, 5.5 * a + 1);
    ctx.lineTo(0, 2.2);
    ctx.closePath();
    ctx.fill();

    // Bright drifting spore droplets along the beam
    for (let i = 0; i < 4; i++) {
      const dist = 14 + i * 16 + (1 - a) * 18;
      const spread = (i % 2 === 0 ? -1 : 1) * (3 + i * 2.1);
      ctx.fillStyle = `rgba(220, 255, 130, ${(0.82 * a).toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(dist, spread, 2.2 + (i % 2) * 0.9, 0, Math.PI * 2);
      ctx.fill();
    }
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
