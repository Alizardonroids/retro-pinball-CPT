import type { TableSlotId } from '../config/tables';
import table1AtlasUrl from '../assets/sprites/table1-compendium-atlas.png';
import table2AtlasUrl from '../assets/sprites/table2-compendium-atlas.png';
import table3AtlasUrl from '../assets/sprites/table3-compendium-atlas.png';
import table4AtlasUrl from '../assets/sprites/table4-compendium-atlas.png';
import table5AtlasUrl from '../assets/sprites/table5-compendium-atlas.png';

export const ATLAS_CELL_SIZE = 128;
export const ATLAS_COLS = 7;

export interface AtlasSpriteEntry {
  readonly col: number;
  readonly row: number;
  readonly sizeScale?: number;
}

export interface AtlasSpriteOptions {
  silhouette?: boolean;
  silhouetteColor?: string;
  flashWhite?: boolean;
  hitFlash?: number;
  isVariant?: boolean;
  bobAmplitude?: number;
  bobSpeed?: number;
  backdrop?: boolean;
  isWarmBackdrop?: boolean;
  sparkle?: boolean;
}

const ATLAS_URLS: Record<TableSlotId, string> = {
  table1: table1AtlasUrl,
  table2: table2AtlasUrl,
  table3: table3AtlasUrl,
  table4: table4AtlasUrl,
  table5: table5AtlasUrl,
};

const ATLAS_COUNTS: Record<TableSlotId, { prefix: string; count: number }> = {
  table1: { prefix: 't1', count: 31 },
  table2: { prefix: 't2', count: 23 },
  table3: { prefix: 't3', count: 25 },
  table4: { prefix: 't4', count: 30 },
  table5: { prefix: 't5', count: 32 },
};

function buildAtlasMap(): Record<TableSlotId, Record<string, AtlasSpriteEntry>> {
  const result = {} as Record<TableSlotId, Record<string, AtlasSpriteEntry>>;
  for (const tableId of Object.keys(ATLAS_COUNTS) as TableSlotId[]) {
    const map: Record<string, AtlasSpriteEntry> = {};
    const { prefix, count } = ATLAS_COUNTS[tableId];
    for (let i = 0; i < count; i++) {
      const id = `${prefix}_${String(i + 1).padStart(2, '0')}`;
      map[id] = {
        col: i % ATLAS_COLS,
        row: Math.floor(i / ATLAS_COLS),
        sizeScale: 1.0,
      };
    }
    result[tableId] = map;
  }
  return result;
}

export const SPECIMEN_ATLAS_MAP: Record<TableSlotId, Record<string, AtlasSpriteEntry>> = buildAtlasMap();

const atlasImages: Partial<Record<TableSlotId, HTMLImageElement>> = {};
const atlasLoaded: Partial<Record<TableSlotId, boolean>> = {};
const atlasLoading: Partial<Record<TableSlotId, boolean>> = {};
const variantCache = new Map<string, HTMLCanvasElement>();
const dataUrlCache = new Map<string, string>();
const readyListeners = new Set<() => void>();

export function onSpecimenAtlasReady(cb: () => void): () => void {
  readyListeners.add(cb);
  return () => {
    readyListeners.delete(cb);
  };
}

function ensureAtlasImage(tableId: TableSlotId): HTMLImageElement | null {
  if (typeof Image === 'undefined') return null;
  if (atlasImages[tableId]) return atlasImages[tableId]!;
  if (atlasLoading[tableId]) return null;
  atlasLoading[tableId] = true;
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => {
    atlasLoaded[tableId] = true;
    atlasImages[tableId] = img;
    for (const cb of readyListeners) {
      try { cb(); } catch { /* ignore */ }
    }
  };
  img.onerror = () => {
    atlasLoaded[tableId] = false;
  };
  img.src = ATLAS_URLS[tableId];
  atlasImages[tableId] = img;
  return img;
}

export function preloadSpecimenAtlas(tableId?: TableSlotId): void {
  if (tableId) {
    ensureAtlasImage(tableId);
    return;
  }
  for (const id of Object.keys(ATLAS_URLS) as TableSlotId[]) {
    ensureAtlasImage(id);
  }
}

export function isSpecimenAtlasLoaded(tableId: TableSlotId): boolean {
  ensureAtlasImage(tableId);
  return Boolean(atlasLoaded[tableId]);
}

function getVariantCanvas(
  tableId: TableSlotId,
  specimenId: string,
  kind: 'silhouette' | 'flashWhite' | 'variant',
  colorHex?: string,
): HTMLCanvasElement | null {
  const entry = SPECIMEN_ATLAS_MAP[tableId]?.[specimenId];
  const img = ensureAtlasImage(tableId);
  if (!entry || !img || !atlasLoaded[tableId] || typeof document === 'undefined') return null;

  const key = `${tableId}:${specimenId}:${kind}:${colorHex ?? ''}`;
  const cached = variantCache.get(key);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = ATLAS_CELL_SIZE;
  canvas.height = ATLAS_CELL_SIZE;
  const cctx = canvas.getContext('2d');
  if (!cctx) return null;

  cctx.drawImage(
    img,
    entry.col * ATLAS_CELL_SIZE,
    entry.row * ATLAS_CELL_SIZE,
    ATLAS_CELL_SIZE,
    ATLAS_CELL_SIZE,
    0,
    0,
    ATLAS_CELL_SIZE,
    ATLAS_CELL_SIZE,
  );

  if (kind === 'silhouette') {
    cctx.globalCompositeOperation = 'source-in';
    cctx.fillStyle = colorHex ?? '#182438';
    cctx.fillRect(0, 0, ATLAS_CELL_SIZE, ATLAS_CELL_SIZE);
    cctx.globalCompositeOperation = 'source-over';
  } else if (kind === 'flashWhite') {
    cctx.globalCompositeOperation = 'source-in';
    cctx.fillStyle = '#FFFFFF';
    cctx.fillRect(0, 0, ATLAS_CELL_SIZE, ATLAS_CELL_SIZE);
    cctx.globalCompositeOperation = 'source-over';
  } else if (kind === 'variant') {
    // Hue-shifted prismatic overlay keeping alpha intact
    cctx.globalCompositeOperation = 'source-atop';
    cctx.fillStyle = 'rgba(244, 200, 82, 0.36)';
    cctx.fillRect(0, 0, ATLAS_CELL_SIZE, ATLAS_CELL_SIZE);
    cctx.globalCompositeOperation = 'source-over';
  }

  variantCache.set(key, canvas);
  return canvas;
}

export function getSpecimenAtlasDataUrl(
  tableId: TableSlotId,
  specimenId: string,
  options?: { silhouette?: boolean; silhouetteColor?: string; isVariant?: boolean },
): string | null {
  const entry = SPECIMEN_ATLAS_MAP[tableId]?.[specimenId];
  const img = ensureAtlasImage(tableId);
  if (!entry || !img || !atlasLoaded[tableId] || typeof document === 'undefined') return null;

  const mode = options?.silhouette
    ? `sil:${options.silhouetteColor ?? '#182438'}`
    : options?.isVariant
      ? 'var'
      : 'base';
  const cacheKey = `${tableId}:${specimenId}:${mode}`;
  const cached = dataUrlCache.get(cacheKey);
  if (cached) return cached;

  let canvas: HTMLCanvasElement;
  if (options?.silhouette) {
    const c = getVariantCanvas(tableId, specimenId, 'silhouette', options.silhouetteColor);
    if (!c) return null;
    canvas = c;
  } else if (options?.isVariant) {
    const c = getVariantCanvas(tableId, specimenId, 'variant');
    if (!c) return null;
    canvas = c;
  } else {
    canvas = document.createElement('canvas');
    canvas.width = ATLAS_CELL_SIZE;
    canvas.height = ATLAS_CELL_SIZE;
    const cctx = canvas.getContext('2d');
    if (!cctx) return null;
    cctx.drawImage(
      img,
      entry.col * ATLAS_CELL_SIZE,
      entry.row * ATLAS_CELL_SIZE,
      ATLAS_CELL_SIZE,
      ATLAS_CELL_SIZE,
      0,
      0,
      ATLAS_CELL_SIZE,
      ATLAS_CELL_SIZE,
    );
  }
  const url = canvas.toDataURL('image/png');
  dataUrlCache.set(cacheKey, url);
  return url;
}

function drawFallbackGeometricToken(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  isVariant: boolean,
): void {
  const r = size * 0.34;
  ctx.save();
  ctx.fillStyle = isVariant ? '#F4C852' : '#5CE1E6';
  ctx.strokeStyle = '#0B101D';
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = -Math.PI / 2 + (i * Math.PI * 2) / 6;
    const px = cx + Math.cos(a) * r;
    const py = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawVariantSparkles(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  timeMs: number,
): void {
  const phase = timeMs * 0.0045;
  ctx.save();
  ctx.fillStyle = '#FFE878';
  for (let i = 0; i < 3; i++) {
    const a = phase + i * ((Math.PI * 2) / 3);
    const sx = cx + Math.cos(a) * (radius * 0.82);
    const sy = cy + Math.sin(a) * (radius * 0.72);
    const s = 2.5 + 1.5 * Math.sin(phase * 2.2 + i);
    ctx.fillRect(Math.round(sx - s), Math.round(sy - 0.8), s * 2, 1.6);
    ctx.fillRect(Math.round(sx - 0.8), Math.round(sy - s), 1.6, s * 2);
  }
  ctx.restore();
}

export function drawSpecimenAtlasSprite(
  ctx: CanvasRenderingContext2D,
  tableId: TableSlotId,
  specimenId: string,
  cx: number,
  cy: number,
  size: number,
  timeMs = 0,
  options?: AtlasSpriteOptions,
): boolean {
  const entry = SPECIMEN_ATLAS_MAP[tableId]?.[specimenId];
  const img = ensureAtlasImage(tableId);
  const drawSize = size * (entry?.sizeScale ?? 1.0);
  const bobAmp = options?.bobAmplitude ?? 0;
  const bobSpeed = options?.bobSpeed ?? 0.0052;
  const bob = timeMs > 0 && bobAmp > 0 ? Math.sin(timeMs * bobSpeed) * bobAmp : 0;
  const y = cy + bob;

  ctx.save();
  ctx.imageSmoothingEnabled = false;

  if (options?.backdrop) {
    if (!options.silhouette) {
      const aura = ctx.createRadialGradient(cx, y + 2, 2, cx, y + 2, drawSize * 0.55);
      if (options.isWarmBackdrop) {
        aura.addColorStop(0, options.isVariant ? 'rgba(255, 224, 102, 0.24)' : 'rgba(255, 118, 42, 0.22)');
        aura.addColorStop(0.65, 'rgba(180, 46, 18, 0.08)');
        aura.addColorStop(1, 'rgba(0, 0, 0, 0)');
      } else {
        aura.addColorStop(0, options.isVariant ? 'rgba(255, 224, 102, 0.22)' : 'rgba(124, 232, 255, 0.16)');
        aura.addColorStop(1, 'rgba(0, 0, 0, 0)');
      }
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(cx, y + 2, drawSize * 0.55, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(8, 10, 18, 0.45)';
    ctx.beginPath();
    ctx.ellipse(cx, y + drawSize * 0.38, drawSize * 0.34, Math.max(2, drawSize * 0.08), 0, 0, Math.PI * 2);
    ctx.fill();
  }

  if (!entry || !img || !atlasLoaded[tableId]) {
    drawFallbackGeometricToken(ctx, cx, y, drawSize, Boolean(options?.isVariant));
    ctx.restore();
    return false;
  }

  const dx = cx - drawSize * 0.5;
  const dy = y - drawSize * 0.5;

  if (options?.silhouette) {
    const sil = getVariantCanvas(tableId, specimenId, 'silhouette', options.silhouetteColor ?? '#182438');
    if (sil) ctx.drawImage(sil, dx, dy, drawSize, drawSize);
    ctx.restore();
    return true;
  }

  if (options?.flashWhite) {
    const fw = getVariantCanvas(tableId, specimenId, 'flashWhite');
    if (fw) ctx.drawImage(fw, dx, dy, drawSize, drawSize);
    ctx.restore();
    return true;
  }

  if (options?.isVariant) {
    const v = getVariantCanvas(tableId, specimenId, 'variant');
    if (v) ctx.drawImage(v, dx, dy, drawSize, drawSize);
  } else {
    ctx.drawImage(
      img,
      entry.col * ATLAS_CELL_SIZE,
      entry.row * ATLAS_CELL_SIZE,
      ATLAS_CELL_SIZE,
      ATLAS_CELL_SIZE,
      dx,
      dy,
      drawSize,
      drawSize,
    );
  }

  const hitFlash = options?.hitFlash ?? 0;
  if (hitFlash > 0) {
    const fw = getVariantCanvas(tableId, specimenId, 'flashWhite');
    if (fw) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, hitFlash);
      ctx.drawImage(fw, dx, dy, drawSize, drawSize);
      ctx.restore();
    }
  }

  if (options?.isVariant && options.sparkle !== false) {
    drawVariantSparkles(ctx, cx, y, drawSize * 0.5, timeMs);
  }

  ctx.restore();
  return true;
}
