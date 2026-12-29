import table5BossSheetUrl from '../assets/sprites/table5-boss-sheet.png';

export const TABLE5_BOSS_COLS = 3;
export const TABLE5_BOSS_ROWS = 4;
export const TABLE5_BOSS_DEFAULT_SHEET_WIDTH = 1200;
export const TABLE5_BOSS_DEFAULT_SHEET_HEIGHT = 1600;
export const TABLE5_BOSS_DEFAULT_FRAME_W = 400;
export const TABLE5_BOSS_DEFAULT_FRAME_H = 400;

export const TABLE5_BOSS_COILED_DRAW_SIZE = 128;
export const TABLE5_BOSS_DASH_DRAW_SIZE = 138;
export const TABLE5_BOSS_GLIDE_DRAW_SIZE = 148;

export const TABLE5_BOSS_IDLE_FPS = 5;
export const TABLE5_BOSS_GLIDE_FPS = 7;

export const TABLE5_BOSS_IDLE_SEQUENCE: readonly (readonly [number, number])[] = [
  [0, 0],
  [1, 0],
  [2, 0],
  [1, 0],
];

export const TABLE5_BOSS_GLIDE_SEQUENCE: readonly (readonly [number, number])[] = [
  [0, 2],
  [1, 2],
  [2, 2],
  [1, 2],
];

/** Normalized cyan-eye hotspots inside attack cells (0,1) coiled & (1,3) gliding. */
export const TABLE5_BOSS_COILED_ATTACK_EYE = { u: 0.317, v: 0.436 } as const;
export const TABLE5_BOSS_GLIDE_ATTACK_EYE = { u: 0.228, v: 0.480 } as const;

export interface Table5BossSourceRect {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
}

export interface Table5BossCellAnchor {
  ax: number; // normalized 0..1 within cell width (native left-facing sprite)
  ay: number; // normalized 0..1 within cell height
}

/**
 * Per-cell calibrated head/front-segment anchors across the 3x4 master sheet so
 * trailing tail undulation never shifts the Matter.js collider (boss.x, boss.y).
 */
export const TABLE5_BOSS_CELL_ANCHORS: Readonly<Record<string, Table5BossCellAnchor>> = {
  '0,0': { ax: 0.40, ay: 0.51 }, // coiled neutral
  '1,0': { ax: 0.42, ay: 0.49 }, // coiled head lifted
  '2,0': { ax: 0.39, ay: 0.48 }, // coiled tilted forward
  '0,1': { ax: 0.39, ay: 0.47 }, // coiled attack roar
  '1,1': { ax: 0.41, ay: 0.45 }, // coiled stun / hit recoil
  '2,1': { ax: 0.35, ay: 0.51 }, // side dash
  '0,2': { ax: 0.34, ay: 0.49 }, // glide neck crest
  '1,2': { ax: 0.34, ay: 0.50 }, // glide mid-body arch
  '2,2': { ax: 0.34, ay: 0.52 }, // glide rear crest / tail flick
  '0,3': { ax: 0.36, ay: 0.51 }, // glide pivot / bank turn
  '1,3': { ax: 0.33, ay: 0.50 }, // glide attack roar
  '2,3': { ax: 0.35, ay: 0.49 }, // glide stun / hit recoil
};

export function getTable5BossSourceRect(
  col: number,
  row: number,
  sheetWidth = TABLE5_BOSS_DEFAULT_SHEET_WIDTH,
  sheetHeight = TABLE5_BOSS_DEFAULT_SHEET_HEIGHT,
): Table5BossSourceRect {
  const c = Math.max(0, Math.min(TABLE5_BOSS_COLS - 1, Math.floor(col)));
  const r = Math.max(0, Math.min(TABLE5_BOSS_ROWS - 1, Math.floor(row)));
  const sw = Math.floor(sheetWidth / TABLE5_BOSS_COLS);
  const sh = Math.floor(sheetHeight / TABLE5_BOSS_ROWS);
  return {
    sx: c * sw,
    sy: r * sh,
    sw,
    sh,
  };
}

export function getTable5BossCellAnchor(col: number, row: number): Table5BossCellAnchor {
  const c = Math.max(0, Math.min(TABLE5_BOSS_COLS - 1, Math.floor(col)));
  const r = Math.max(0, Math.min(TABLE5_BOSS_ROWS - 1, Math.floor(row)));
  return TABLE5_BOSS_CELL_ANCHORS[`${c},${r}`] ?? { ax: 0.38, ay: 0.49 };
}

export type Table5BossAnimState = 'idle' | 'glide' | 'turn' | 'dash' | 'attack' | 'stunned';
export type Table5BossPosture = 'coiled' | 'gliding';
export type Table5BossMoveMode = 'hover' | 'glide' | 'turn';

export interface Table5BossPoseInput {
  simTimeMs: number;
  stunnedMs: number;
  flashMs: number;
  recoilMs: number;
  slamAttackTelegraphMs: number;
  slamAttackSlamMs: number;
  magSurgeActiveMs: number;
  dodgeTimerMs: number;
  dodgeDurationMs: number;
  posture: Table5BossPosture;
  moveMode: Table5BossMoveMode;
  facingDir: -1 | 1;
  reducedMotion: boolean;
  sheetWidth?: number;
  sheetHeight?: number;
}

export interface Table5BossPose {
  state: Table5BossAnimState;
  posture: Table5BossPosture;
  col: number;
  row: number;
  facingDir: -1 | 1;
  drawSize: number;
  bobY: number;
  shakeX: number;
  scaleX: number;
  scaleY: number;
  hitFlashAlpha: number;
  eyeGlowAlpha: number;
  eyeLocalUV: { readonly u: number; readonly v: number } | null;
  anchor: Table5BossCellAnchor;
  sourceRect: Table5BossSourceRect;
}

export function resolveTable5BossPose(input: Table5BossPoseInput): Table5BossPose {
  const {
    simTimeMs,
    stunnedMs,
    flashMs,
    recoilMs,
    slamAttackTelegraphMs,
    slamAttackSlamMs,
    magSurgeActiveMs,
    dodgeTimerMs,
    posture,
    moveMode,
    facingDir,
    reducedMotion,
    sheetWidth = TABLE5_BOSS_DEFAULT_SHEET_WIDTH,
    sheetHeight = TABLE5_BOSS_DEFAULT_SHEET_HEIGHT,
  } = input;

  const hitFlashAlpha = Math.max(0, Math.min(1, flashMs / 180));
  const isGliding = posture === 'gliding';

  // Priority 1: stunned / initial hit impact recoil -> (2,3) gliding, (1,1) coiled
  if (stunnedMs > 0 || flashMs > 80) {
    const col = isGliding ? 2 : 1;
    const row = isGliding ? 3 : 1;
    const hitIntensity = Math.max(
      Math.max(0, Math.min(1, flashMs / 200)),
      Math.max(0, Math.min(1, recoilMs / 180)),
    );
    const shakeX = reducedMotion ? 0 : Math.sin(simTimeMs * 0.085) * 3.8 * hitIntensity;
    return {
      state: 'stunned',
      posture,
      col,
      row,
      facingDir,
      drawSize: isGliding ? TABLE5_BOSS_GLIDE_DRAW_SIZE : TABLE5_BOSS_COILED_DRAW_SIZE,
      bobY: 0,
      shakeX,
      scaleX: 1 + (reducedMotion ? 0 : hitIntensity * 0.05),
      scaleY: 1 - (reducedMotion ? 0 : hitIntensity * 0.04),
      hitFlashAlpha,
      eyeGlowAlpha: 0,
      eyeLocalUV: null,
      anchor: getTable5BossCellAnchor(col, row),
      sourceRect: getTable5BossSourceRect(col, row, sheetWidth, sheetHeight),
    };
  }

  // Priority 2: attack roar / lunge -> (1,3) gliding, (0,1) coiled
  if (slamAttackTelegraphMs > 0 || slamAttackSlamMs > 0 || magSurgeActiveMs > 1050) {
    const col = isGliding ? 1 : 0;
    const row = isGliding ? 3 : 1;
    let attackIntensity = 0.7;
    if (slamAttackSlamMs > 0 || magSurgeActiveMs > 1450) {
      attackIntensity = 1.0;
    } else if (slamAttackTelegraphMs > 0) {
      const prog = Math.max(0, Math.min(1, 1 - slamAttackTelegraphMs / 850));
      attackIntensity = 0.45 + 0.55 * prog;
    } else if (magSurgeActiveMs > 1050) {
      attackIntensity = Math.max(0.45, Math.min(1, (magSurgeActiveMs - 1050) / 400));
    }
    const eyeGlowAlpha = 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(simTimeMs * 0.032));
    const scalePunch = reducedMotion ? 1.02 : 1.04 + 0.07 * attackIntensity;
    return {
      state: 'attack',
      posture,
      col,
      row,
      facingDir,
      drawSize: isGliding ? TABLE5_BOSS_GLIDE_DRAW_SIZE : TABLE5_BOSS_COILED_DRAW_SIZE,
      bobY: 0,
      shakeX: 0,
      scaleX: scalePunch,
      scaleY: scalePunch,
      hitFlashAlpha,
      eyeGlowAlpha,
      eyeLocalUV: isGliding ? TABLE5_BOSS_GLIDE_ATTACK_EYE : TABLE5_BOSS_COILED_ATTACK_EYE,
      anchor: getTable5BossCellAnchor(col, row),
      sourceRect: getTable5BossSourceRect(col, row, sheetWidth, sheetHeight),
    };
  }

  // Priority 3: fast horizontal dodge reposition -> (2,1)
  if (dodgeTimerMs > 0) {
    const col = 2;
    const row = 1;
    return {
      state: 'dash',
      posture: 'gliding',
      col,
      row,
      facingDir,
      drawSize: TABLE5_BOSS_DASH_DRAW_SIZE,
      bobY: 0,
      shakeX: 0,
      scaleX: reducedMotion ? 1 : 1.05,
      scaleY: reducedMotion ? 1 : 0.95,
      hitFlashAlpha,
      eyeGlowAlpha: 0,
      eyeLocalUV: null,
      anchor: getTable5BossCellAnchor(col, row),
      sourceRect: getTable5BossSourceRect(col, row, sheetWidth, sheetHeight),
    };
  }

  // Priority 4: rail-bound pivot / bank turn -> (0,3)
  if (moveMode === 'turn') {
    const col = 0;
    const row = 3;
    return {
      state: 'turn',
      posture: 'gliding',
      col,
      row,
      facingDir,
      drawSize: TABLE5_BOSS_GLIDE_DRAW_SIZE,
      bobY: 0,
      shakeX: 0,
      scaleX: reducedMotion ? 1 : 0.96,
      scaleY: reducedMotion ? 1 : 1.03,
      hitFlashAlpha,
      eyeGlowAlpha: 0,
      eyeLocalUV: null,
      anchor: getTable5BossCellAnchor(col, row),
      sourceRect: getTable5BossSourceRect(col, row, sheetWidth, sheetHeight),
    };
  }

  // Priority 5: gliding rail patrol wave loop -> Row 2 (0,2)->(1,2)->(2,2)->(1,2) at 7 FPS
  if (moveMode === 'glide' || isGliding) {
    const frameDurationMs = 1000 / TABLE5_BOSS_GLIDE_FPS;
    const step = Math.floor(Math.max(0, simTimeMs) / frameDurationMs) % TABLE5_BOSS_GLIDE_SEQUENCE.length;
    const [col, row] = TABLE5_BOSS_GLIDE_SEQUENCE[step];
    return {
      state: 'glide',
      posture: 'gliding',
      col,
      row,
      facingDir,
      drawSize: TABLE5_BOSS_GLIDE_DRAW_SIZE,
      bobY: 0,
      shakeX: 0,
      scaleX: 1,
      scaleY: 1,
      hitFlashAlpha,
      eyeGlowAlpha: 0,
      eyeLocalUV: null,
      anchor: getTable5BossCellAnchor(col, row),
      sourceRect: getTable5BossSourceRect(col, row, sheetWidth, sheetHeight),
    };
  }

  // Default: coiled idle / hover sway -> Row 0 (0,0)->(1,0)->(2,0)->(1,0) at 5 FPS
  const frameDurationMs = 1000 / TABLE5_BOSS_IDLE_FPS;
  const step = Math.floor(Math.max(0, simTimeMs) / frameDurationMs) % TABLE5_BOSS_IDLE_SEQUENCE.length;
  const [col, row] = TABLE5_BOSS_IDLE_SEQUENCE[step];
  const bobY = reducedMotion ? 0 : Math.sin(simTimeMs * 0.0052) * 3.0;
  return {
    state: 'idle',
    posture: 'coiled',
    col,
    row,
    facingDir,
    drawSize: TABLE5_BOSS_COILED_DRAW_SIZE,
    bobY,
    shakeX: 0,
    scaleX: 1,
    scaleY: 1,
    hitFlashAlpha,
    eyeGlowAlpha: 0,
    eyeLocalUV: null,
    anchor: getTable5BossCellAnchor(col, row),
    sourceRect: getTable5BossSourceRect(col, row, sheetWidth, sheetHeight),
  };
}

// ---------------------------------------------------------------------------
// Preloaded Chrome Table5Boss 3x4 Master Sheet + Lazy Variant Gold Variant Cache
// ---------------------------------------------------------------------------

let table5BossImg: HTMLImageElement | null = null;
let table5BossReady = false;
let variantSheetCanvas: HTMLCanvasElement | null = null;

function initTable5BossSheet(): void {
  if (typeof Image === 'undefined') return;
  const img = new Image();
  img.decoding = 'async';
  img.onload = () => {
    table5BossReady = true;
  };
  img.src = table5BossSheetUrl;
  if (typeof img.decode === 'function') {
    img
      .decode()
      .then(() => {
        table5BossReady = true;
      })
      .catch(() => {
        // onload fallback handles completion
      });
  }
  table5BossImg = img;
}

initTable5BossSheet();

export function isTable5BossSheetReady(): boolean {
  return table5BossReady && table5BossImg !== null && table5BossImg.naturalWidth > 0;
}

function getVariantSheetCanvas(): HTMLCanvasElement | null {
  if (variantSheetCanvas) return variantSheetCanvas;
  if (!isTable5BossSheetReady() || !table5BossImg) return null;
  if (typeof document === 'undefined') return null;

  const w = table5BossImg.naturalWidth;
  const h = table5BossImg.naturalHeight;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true });
  if (!g) return null;

  g.drawImage(table5BossImg, 0, 0, w, h);
  const imgData = g.getImageData(0, 0, w, h);
  const d = imgData.data;

  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] === 0) continue;

    const r = d[i];
    const gr = d[i + 1];
    const b = d[i + 2];
    const lum = 0.299 * r + 0.587 * gr + 0.114 * b;

    // Preserve dark ink outlines
    if (lum < 48) continue;
    // Preserve bright cyan glowing eyes
    if (b > 175 && gr > 175 && b - r > 35) continue;

    // Remap metallic steel/chrome armor to warm metallic gold
    d[i] = Math.min(255, Math.round(lum * 1.18 + 26));
    d[i + 1] = Math.min(255, Math.round(lum * 0.98 + 10));
    d[i + 2] = Math.min(255, Math.round(lum * 0.42));
  }

  g.putImageData(imgData, 0, 0);
  variantSheetCanvas = c;
  return variantSheetCanvas;
}

/**
 * Draws the Chrome Table5Boss master sprite cell centered on its calibrated
 * head/front-segment anchor at (x, y), flipping horizontally around x when
 * facingDir === 1 so Table5Boss always leads with its head. Zero shadowBlur.
 */
export function drawTable5BossSprite(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  pose: Table5BossPose,
  isVariant: boolean,
): boolean {
  if (!isTable5BossSheetReady() || !table5BossImg) return false;
  const source: CanvasImageSource = (isVariant ? getVariantSheetCanvas() : null) ?? table5BossImg;
  const rect = getTable5BossSourceRect(
    pose.col,
    pose.row,
    table5BossImg.naturalWidth,
    table5BossImg.naturalHeight,
  );
  const drawSize = pose.drawSize;
  const dx = -pose.anchor.ax * drawSize;
  const dy = -pose.anchor.ay * drawSize;

  ctx.save();
  ctx.translate(x + pose.shakeX, y + pose.bobY);
  ctx.scale(pose.facingDir === 1 ? -1 : 1, 1);
  ctx.scale(pose.scaleX, pose.scaleY);

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, rect.sx, rect.sy, rect.sw, rect.sh, dx, dy, drawSize, drawSize);

  // Brief cyan eye-glow burst on attack cells (0,1 coiled / 1,3 gliding), zero shadowBlur
  if (pose.eyeGlowAlpha > 0.02 && pose.state === 'attack' && pose.eyeLocalUV) {
    const ex = dx + pose.eyeLocalUV.u * drawSize;
    const ey = dy + pose.eyeLocalUV.v * drawSize;
    const rOuter = 13 + pose.eyeGlowAlpha * 7;
    const grad = ctx.createRadialGradient(ex, ey, 1.5, ex, ey, rOuter);
    grad.addColorStop(0, `rgba(235, 255, 255, ${(0.88 * pose.eyeGlowAlpha).toFixed(2)})`);
    grad.addColorStop(0.45, `rgba(98, 232, 255, ${(0.52 * pose.eyeGlowAlpha).toFixed(2)})`);
    grad.addColorStop(1, 'rgba(98, 232, 255, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(ex, ey, rOuter, 0, Math.PI * 2);
    ctx.fill();
  }

  // Additive silhouette impact flash on hit (illuminates only opaque sprite pixels)
  if (pose.hitFlashAlpha > 0.05) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.35 * pose.hitFlashAlpha;
    ctx.drawImage(source, rect.sx, rect.sy, rect.sw, rect.sh, dx, dy, drawSize, drawSize);
    ctx.restore();
  }

  ctx.restore();
  return true;
}

// ---------------------------------------------------------------------------
// Lightweight Ambient Drifting Forge Sparks (Capped, Low-Alpha, Reduced-Motion Safe)
// ---------------------------------------------------------------------------

export const MAX_ARENA_SPARKS = 18;

export interface ForgeSpark {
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

const SPARK_COLORS = ['#FFB84D', '#FF8C2E', '#FFE29A'] as const;

export class ArenaSparkField {
  readonly sparks: ForgeSpark[] = [];
  private spawnAccumMs = 0;

  private spawnSpark(): void {
    if (this.sparks.length >= MAX_ARENA_SPARKS) return;
    const roll = Math.random();
    let x: number;
    let y: number;
    if (roll < 0.40) {
      x = 44 + Math.random() * 44;
      y = 458 + Math.random() * 40;
    } else if (roll < 0.80) {
      x = 272 + Math.random() * 44;
      y = 458 + Math.random() * 40;
    } else if (roll < 0.92) {
      x = 142 + Math.random() * 76;
      y = 610 + Math.random() * 24;
    } else {
      x = 116 + Math.random() * 44;
      y = 212 + Math.random() * 40;
    }

    const maxLifeMs = 2400 + Math.random() * 2600;
    this.sparks.push({
      x,
      y,
      baseX: x,
      vy: -(12 + Math.random() * 16),
      swayAmp: 3 + Math.random() * 6,
      swayFreq: 0.0016 + Math.random() * 0.0018,
      phase: Math.random() * Math.PI * 2,
      radius: 0.9 + Math.random() * 1.0,
      alpha: 0.14 + Math.random() * 0.24,
      lifeMs: maxLifeMs,
      maxLifeMs,
      color: SPARK_COLORS[Math.floor(Math.random() * SPARK_COLORS.length)],
    });
  }

  update(dtMs: number, reducedMotion: boolean): void {
    if (reducedMotion || dtMs <= 0) return;
    const clampedDt = Math.min(50, dtMs);
    const dtSec = clampedDt / 1000;

    this.spawnAccumMs += clampedDt;
    while (this.spawnAccumMs >= 160 && this.sparks.length < MAX_ARENA_SPARKS) {
      this.spawnAccumMs -= 160;
      this.spawnSpark();
    }
    if (this.sparks.length >= MAX_ARENA_SPARKS) {
      this.spawnAccumMs = 0;
    }

    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const sp = this.sparks[i];
      sp.lifeMs -= clampedDt;
      if (sp.lifeMs <= 0 || sp.y < 110) {
        this.sparks.splice(i, 1);
        continue;
      }
      sp.y += sp.vy * dtSec;
      sp.phase += sp.swayFreq * clampedDt;
      sp.x = sp.baseX + Math.sin(sp.phase) * sp.swayAmp;
    }
  }

  render(ctx: CanvasRenderingContext2D, reducedMotion: boolean): void {
    if (reducedMotion || this.sparks.length === 0) return;
    ctx.save();
    for (const sp of this.sparks) {
      const lifeRatio = Math.max(0, Math.min(1, sp.lifeMs / Math.max(1, sp.maxLifeMs)));
      const fadeIn = Math.min(1, (1 - lifeRatio) * 5);
      const fadeOut = Math.min(1, lifeRatio * 2.5);
      ctx.globalAlpha = sp.alpha * fadeIn * fadeOut;
      ctx.fillStyle = sp.color;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, sp.radius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}
