export type Table3SpriteId =
  | 'scoutNode'
  | 'capacitorNode'
  | 'sweepA'
  | 'sweepB'
  | 'sweepC'
  | 'bonusOrb'
  | 'bossStage1'
  | 'bossStage2'
  | 'bossStage3'
  | 'kickbackA'
  | 'kickbackB';

export interface Table3SpriteSheet {
  readonly id: Table3SpriteId;
  readonly canvas: HTMLCanvasElement;
  readonly frameW: number;
  readonly frameH: number;
  readonly frameCount: 3 | 4;
}

const OUTLINE_RGB: readonly [number, number, number] = [0x0b, 0x10, 0x1d];
const sheetCache = new Map<Table3SpriteId, Table3SpriteSheet>();
type PixelWriter = (x: number, y: number, w: number, h: number, color: string) => void;

function applyOnePxOutline(ctx: CanvasRenderingContext2D, ox: number, oy: number, w: number, h: number): void {
  const img = ctx.getImageData(ox, oy, w, h);
  const data = img.data;
  const toOutline: number[] = [];
  const alphaAt = (x: number, y: number): number =>
    x < 0 || y < 0 || x >= w || y >= h ? 0 : data[(y * w + x) * 4 + 3];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      if (data[idx + 3] > 0) continue;
      if (alphaAt(x - 1, y) > 0 || alphaAt(x + 1, y) > 0 || alphaAt(x, y - 1) > 0 || alphaAt(x, y + 1) > 0) {
        toOutline.push(idx);
      }
    }
  }
  for (const idx of toOutline) {
    data[idx] = OUTLINE_RGB[0];
    data[idx + 1] = OUTLINE_RGB[1];
    data[idx + 2] = OUTLINE_RGB[2];
    data[idx + 3] = 255;
  }
  ctx.putImageData(img, ox, oy);
}

function bakeGeometricSheet(
  id: Table3SpriteId,
  frameW: number,
  frameH: number,
  frameCount: 3 | 4,
  primary: string,
  secondary: string,
  core: string,
  kind: 'node' | 'sweep' | 'orb' | 'boss',
): Table3SpriteSheet {
  const canvas = document.createElement('canvas');
  canvas.width = frameW * frameCount;
  canvas.height = frameH;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (ctx) {
    ctx.imageSmoothingEnabled = false;
    for (let f = 0; f < frameCount; f++) {
      const ox = f * frameW;
      const px: PixelWriter = (x, y, w, h, color) => {
        ctx.fillStyle = color;
        ctx.fillRect(Math.round(ox + x), Math.round(y), Math.round(w), Math.round(h));
      };
      const cx = Math.floor(frameW / 2);
      const cy = Math.floor(frameH / 2) + (f === 1 ? -1 : 0);
      const lit = f === 2;
      const outer = lit ? core : primary;
      if (kind === 'sweep') {
        px(cx - Math.floor(frameW * 0.36), cy - 3, Math.floor(frameW * 0.72), 6, outer);
        px(cx - 4, cy - 4, 8, 8, secondary);
        px(cx - 2, cy - 2, 4, 4, core);
      } else if (kind === 'orb') {
        px(cx - 6, cy - 6, 12, 12, outer);
        px(cx - 4, cy - 8, 8, 16, outer);
        px(cx - 8, cy - 4, 16, 8, outer);
        px(cx - 3, cy - 3, 6, 6, secondary);
        px(cx - 1, cy - 1, 2, 2, core);
      } else if (kind === 'boss') {
        const hw = Math.floor(frameW * 0.32);
        const hh = Math.floor(frameH * 0.32);
        px(cx - hw, cy - hh, hw * 2, hh * 2, outer);
        px(cx - hw + 3, cy - hh + 3, hw * 2 - 6, hh * 2 - 6, '#1B253A');
        px(cx - 4, cy - 4, 8, 8, secondary);
        px(cx - 2, cy - 2, 4, 4, core);
      } else {
        px(cx - 7, cy - 5, 14, 10, outer);
        px(cx - 5, cy - 7, 10, 14, outer);
        px(cx - 3, cy - 3, 6, 6, secondary);
        px(cx - 1, cy - 1, 2, 2, core);
      }
      applyOnePxOutline(ctx, ox, 0, frameW, frameH);
    }
  }
  return { id, canvas, frameW, frameH, frameCount };
}

export function getTable3SpriteSheet(id: Table3SpriteId): Table3SpriteSheet {
  const existing = sheetCache.get(id);
  if (existing) return existing;
  let sheet: Table3SpriteSheet;
  switch (id) {
    case 'scoutNode':
      sheet = bakeGeometricSheet(id, 24, 24, 3, '#F2C94C', '#5CE1E6', '#FFFFFF', 'node');
      break;
    case 'capacitorNode':
      sheet = bakeGeometricSheet(id, 26, 24, 3, '#FFE066', '#5CE1E6', '#FFFFFF', 'orb');
      break;
    case 'sweepA':
      sheet = bakeGeometricSheet(id, 20, 14, 3, '#5CE1E6', '#F2C94C', '#FFFFFF', 'sweep');
      break;
    case 'sweepB':
      sheet = bakeGeometricSheet(id, 32, 28, 3, '#F2C94C', '#5CE1E6', '#FFFFFF', 'sweep');
      break;
    case 'sweepC':
      sheet = bakeGeometricSheet(id, 36, 20, 3, '#FFE066', '#5CE1E6', '#FFFFFF', 'sweep');
      break;
    case 'bonusOrb':
      sheet = bakeGeometricSheet(id, 24, 24, 4, '#5CE1E6', '#FFE066', '#FFFFFF', 'orb');
      break;
    case 'bossStage1':
      sheet = bakeGeometricSheet(id, 28, 28, 4, '#F2C94C', '#5CE1E6', '#FFFFFF', 'boss');
      break;
    case 'bossStage2':
      sheet = bakeGeometricSheet(id, 32, 32, 4, '#FFE066', '#5CE1E6', '#FFFFFF', 'boss');
      break;
    case 'bossStage3':
      sheet = bakeGeometricSheet(id, 38, 36, 4, '#FF5E3A', '#FFE066', '#FFFFFF', 'boss');
      break;
    case 'kickbackA':
      sheet = bakeGeometricSheet(id, 22, 20, 3, '#5CE1E6', '#F2C94C', '#FFFFFF', 'node');
      break;
    case 'kickbackB':
      sheet = bakeGeometricSheet(id, 22, 24, 3, '#FFE066', '#5CE1E6', '#FFFFFF', 'node');
      break;
  }
  sheetCache.set(id, sheet);
  return sheet;
}

export function resolveThreeFrameIndex(nowMs: number, activeFlashMs = 0, speedMs = 280, _energized = false): 0 | 1 | 2 {
  if (activeFlashMs > 0) return 2;
  return (Math.floor(Math.max(0, nowMs) / speedMs) % 3) as 0 | 1 | 2;
}

export function resolveFourFrameIndex(nowMs: number, activeFlashMs = 0, speedMs = 240, _energized = false, _mode?: string): 0 | 1 | 2 | 3 {
  if (activeFlashMs > 0) return 2;
  return (Math.floor(Math.max(0, nowMs) / speedMs) % 4) as 0 | 1 | 2 | 3;
}

export function drawTable3SpriteFrame(
  ctx: CanvasRenderingContext2D,
  id: Table3SpriteId,
  frameIndex: number,
  cx: number,
  cy: number,
  scale = 1,
  flipOrH?: boolean | number,
  flipXArg = false,
): void {
  const sheet = getTable3SpriteSheet(id);
  const f = Math.max(0, Math.min(sheet.frameCount - 1, Math.floor(frameIndex)));
  const w = typeof flipOrH === 'number' ? scale : sheet.frameW * scale;
  const h = typeof flipOrH === 'number' ? flipOrH : sheet.frameH * scale;
  const flipX = typeof flipOrH === 'boolean' ? flipOrH : flipXArg;
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.translate(Math.round(cx), Math.round(cy));
  if (flipX) ctx.scale(-1, 1);
  ctx.drawImage(sheet.canvas, f * sheet.frameW, 0, sheet.frameW, sheet.frameH, -w / 2, -h / 2, w, h);
  ctx.restore();
}
