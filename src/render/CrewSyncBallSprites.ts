import crewSyncBall1Url from '../assets/sprites/crew-sync-ball-1.png';
import crewSyncBall2Url from '../assets/sprites/crew-sync-ball-2.png';
import crewSyncBall3Url from '../assets/sprites/crew-sync-ball-3.png';
import crewSyncBall4Url from '../assets/sprites/crew-sync-ball-4.png';

export type CrewSyncTierId = 'tier-1' | 'tier-2' | 'tier-3' | 'tier-4';

export interface CrewSyncCoreVisualSpec {
  readonly tierId: CrewSyncTierId;
  readonly url: string;
  readonly light: string;
  readonly primary: string;
  readonly accent: string;
  readonly dark: string;
}

export const CREW_SYNC_SPRITE_URLS: Record<CrewSyncTierId, string> = {
  'tier-1': crewSyncBall1Url,
  'tier-2': crewSyncBall2Url,
  'tier-3': crewSyncBall3Url,
  'tier-4': crewSyncBall4Url,
};

const CORE_SPECS: Record<CrewSyncTierId, CrewSyncCoreVisualSpec> = {
  'tier-1': {
    tierId: 'tier-1',
    url: crewSyncBall1Url,
    light: '#9EF0FF',
    primary: '#38D4EC',
    accent: '#C4FAFF',
    dark: '#12263A',
  },
  'tier-2': {
    tierId: 'tier-2',
    url: crewSyncBall2Url,
    light: '#FFD29E',
    primary: '#FF8C2E',
    accent: '#FFE082',
    dark: '#291811',
  },
  'tier-3': {
    tierId: 'tier-3',
    url: crewSyncBall3Url,
    light: '#9EFFCD',
    primary: '#38D98A',
    accent: '#F2C94C',
    dark: '#0E2820',
  },
  'tier-4': {
    tierId: 'tier-4',
    url: crewSyncBall4Url,
    light: '#E3BFFF',
    primary: '#A855F7',
    accent: '#FFE066',
    dark: '#1E1133',
  },
};

export function normalizeCrewSyncTierId(tierId: string): CrewSyncTierId {
  if (tierId === 'tier-2' || tierId === 'tier-3' || tierId === 'tier-4') {
    return tierId;
  }
  return 'tier-1';
}

export function getCrewSyncCoreSpec(tierId: string): CrewSyncCoreVisualSpec {
  return CORE_SPECS[normalizeCrewSyncTierId(tierId)];
}

const imageCache: Partial<Record<CrewSyncTierId, HTMLImageElement>> = {};

export function getCrewSyncBallSprite(tierId: string): HTMLImageElement | null {
  if (typeof Image === 'undefined') return null;
  const key = normalizeCrewSyncTierId(tierId);
  let img = imageCache[key];
  if (!img) {
    img = new Image();
    img.decoding = 'async';
    img.src = CREW_SYNC_SPRITE_URLS[key];
    imageCache[key] = img;
  }
  return img.complete && img.naturalWidth > 0 ? img : null;
}

/**
 * Eagerly warm the 4 Crew Sync sprite images in browser environments so the
 * first gameplay frame has crisp decoded textures ready.
 */
export function preloadCrewSyncBallSprites(): void {
  if (typeof Image === 'undefined') return;
  for (const key of ['tier-1', 'tier-2', 'tier-3', 'tier-4'] as const) {
    getCrewSyncBallSprite(key);
  }
}

export interface DrawCrewSyncCoreOptions {
  rotationRad?: number;
  offsetX?: number;
  offsetY?: number;
  scale?: number;
  alpha?: number;
  dimmed?: boolean;
}

function drawProceduralCoreFallback(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  spec: CrewSyncCoreVisualSpec,
): void {
  ctx.fillStyle = spec.dark;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = spec.primary;
  ctx.lineWidth = Math.max(1.2, radius * 0.16);
  ctx.beginPath();
  ctx.arc(cx, cy, radius * 0.72, 0, Math.PI * 2);
  ctx.stroke();

  const cr = radius * 0.36;
  ctx.fillStyle = spec.accent;
  ctx.beginPath();
  ctx.moveTo(cx, cy - cr);
  ctx.lineTo(cx + cr, cy);
  ctx.lineTo(cx, cy + cr);
  ctx.lineTo(cx - cr, cy);
  ctx.closePath();
  ctx.fill();
}

/**
 * Renders the active Crew Sync Cyber-Tactical Energy Core sprite clipped
 * cleanly inside a circular boundary at (cx, cy, radius). Falls back to a
 * crisp geometric core vector until the PNG finishes decoding (or in SSR/tests).
 */
export function drawCrewSyncCoreIcon(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  tierId: string,
  opts: DrawCrewSyncCoreOptions = {},
): void {
  const spec = getCrewSyncCoreSpec(tierId);
  const img = getCrewSyncBallSprite(spec.tierId);
  const alpha = opts.alpha ?? 1;
  const scale = opts.scale ?? 1;
  const offX = opts.offsetX ?? 0;
  const offY = opts.offsetY ?? 0;
  const rot = opts.rotationRad ?? 0;

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.clip();

  if (img) {
    ctx.save();
    ctx.translate(cx + offX, cy + offY);
    if (rot !== 0) ctx.rotate(rot);
    const drawR = radius * scale;
    ctx.drawImage(img, -drawR, -drawR, drawR * 2, drawR * 2);
    ctx.restore();
  } else {
    ctx.save();
    ctx.translate(cx + offX, cy + offY);
    if (rot !== 0) ctx.rotate(rot);
    drawProceduralCoreFallback(ctx, 0, 0, radius * scale, spec);
    ctx.restore();
  }

  if (opts.dimmed) {
    ctx.fillStyle = 'rgba(8, 12, 20, 0.58)';
    ctx.fillRect(cx - radius - 1, cy - radius - 1, (radius + 1) * 2, (radius + 1) * 2);
  }

  ctx.restore();
}

/**
 * Draws the Crew Sync core emblem projected through an arbitrary 2D affine matrix
 * representing the tangent plane of a rolling 3D sphere pole. Falls back to the
 * crisp geometric core vector if the PNG has not decoded yet.
 */
export function drawCrewSyncCoreProjected(
  ctx: CanvasRenderingContext2D,
  tierId: string,
  m11: number,
  m12: number,
  m21: number,
  m22: number,
  dx: number,
  dy: number,
  alpha: number,
): void {
  const spec = getCrewSyncCoreSpec(tierId);
  const img = getCrewSyncBallSprite(spec.tierId);

  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.transform(m11, m12, m21, m22, dx, dy);
  ctx.beginPath();
  ctx.arc(0, 0, 1, 0, Math.PI * 2);
  ctx.clip();

  if (img) {
    ctx.drawImage(img, -1.08, -1.08, 2.16, 2.16);
  } else {
    drawProceduralCoreFallback(ctx, 0, 0, 1, spec);
  }

  // Crisp machined bezel ring around the embedded pole emblem
  ctx.strokeStyle = spec.dark;
  ctx.lineWidth = 0.14;
  ctx.beginPath();
  ctx.arc(0, 0, 0.98, 0, Math.PI * 2);
  ctx.stroke();

  ctx.restore();
}

/**
 * Shared Cyber-Tactical roulette wheel center cap replacing all legacy
 * split-hemisphere hubs across Tables 1-5 and CenterRouletteRenderer.
 */
export function drawCyberRouletteHub(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  tierId: string,
  opts: {
    outlineColor: string;
    pulseHighlight?: boolean;
  },
): void {
  const spec = getCrewSyncCoreSpec(tierId);

  ctx.save();
  // Outer octagonal tactical collar
  ctx.fillStyle = opts.outlineColor;
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = Math.PI / 8 + (i * Math.PI) / 4;
    const px = cx + Math.cos(a) * (radius + 1.5);
    const py = cy + Math.sin(a) * (radius + 1.5);
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();

  // Accent bevel ring
  ctx.strokeStyle = opts.pulseHighlight ? '#FFF8CC' : spec.primary;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(cx, cy, radius - 0.3, 0, Math.PI * 2);
  ctx.stroke();

  // Crew Sync Nano Banana core sprite inside hub
  drawCrewSyncCoreIcon(ctx, cx, cy, radius - 1.5, spec.tierId, {
    scale: 1.06,
  });

  if (opts.pulseHighlight) {
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(cx, cy, radius - 1.5, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.restore();
}

preloadCrewSyncBallSprites();
