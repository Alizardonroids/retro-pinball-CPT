export type Table4SpriteId =
  | 't4_01'
  | 'pedestal2'
  | 'pedestal3'
  | 'pedestal3Variant'
  | 'bloomCap'
  | 'dropA'
  | 'dropB'
  | 'dropC'
  | 'vineNode'
  | 'centerNode'
  | 'tokenShard'
  | 'tunnelActor'
  | 'pondActor';

export interface Table4SpriteSheet {
  readonly id: Table4SpriteId;
  readonly canvas: HTMLCanvasElement;
  readonly frameW: number;
  readonly frameH: number;
  readonly frameCount: 4;
}

const OUTLINE_RGB: readonly [number, number, number] = [0x07, 0x17, 0x0d];
const sheetCache = new Map<Table4SpriteId, Table4SpriteSheet>();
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
  id: Table4SpriteId,
  frameW: number,
  frameH: number,
  primary: string,
  secondary: string,
  core: string,
  kind: 'pedestal' | 'cap' | 'drop' | 'shard',
): Table4SpriteSheet {
  const canvas = document.createElement('canvas');
  canvas.width = frameW * 4;
  canvas.height = frameH;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (ctx) {
    ctx.imageSmoothingEnabled = false;
    for (let f = 0; f < 4; f++) {
      const ox = f * frameW;
      const px: PixelWriter = (x, y, w, h, color) => {
        ctx.fillStyle = color;
        ctx.fillRect(Math.round(ox + x), Math.round(y), Math.round(w), Math.round(h));
      };
      const cx = Math.floor(frameW / 2);
      const cy = Math.floor(frameH / 2) + (f === 1 ? -1 : f === 3 ? 1 : 0);
      const outer = f === 2 ? core : primary;
      if (kind === 'pedestal') {
        const rw = Math.floor(frameW * 0.34);
        const rh = Math.floor(frameH * 0.32);
        px(cx - rw, cy - rh, rw * 2, rh * 2, outer);
        px(cx - rw + 3, cy - rh + 3, rw * 2 - 6, rh * 2 - 6, '#12331E');
        px(cx - 5, cy - 5, 10, 10, secondary);
        px(cx - 2, cy - 2, 4, 4, core);
      } else if (kind === 'cap') {
        px(cx - 8, cy - 8, 16, 16, outer);
        px(cx - 11, cy - 4, 22, 8, outer);
        px(cx - 4, cy - 11, 8, 22, outer);
        px(cx - 4, cy - 4, 8, 8, secondary);
      } else if (kind === 'shard') {
        px(cx - 3, cy - 9, 6, 18, outer);
        px(cx - 6, cy - 5, 12, 10, outer);
        px(cx - 2, cy - 4, 4, 8, core);
      } else {
        px(cx - 6, cy - 6, 12, 12, outer);
        px(cx - 3, cy - 3, 6, 6, secondary);
        px(cx - 1, cy - 1, 2, 2, core);
      }
      applyOnePxOutline(ctx, ox, 0, frameW, frameH);
    }
  }
  return { id, canvas, frameW, frameH, frameCount: 4 };
}

export function getTable4SpriteSheet(id: Table4SpriteId): Table4SpriteSheet {
  const existing = sheetCache.get(id);
  if (existing) return existing;
  let sheet: Table4SpriteSheet;
  switch (id) {
    case 't4_01':
      sheet = bakeGeometricSheet(id, 28, 26, '#48C26A', '#8CE673', '#EBFFD6', 'pedestal');
      break;
    case 'pedestal2':
      sheet = bakeGeometricSheet(id, 30, 28, '#5CE080', '#F2C94C', '#EBFFD6', 'pedestal');
      break;
    case 'pedestal3':
      sheet = bakeGeometricSheet(id, 38, 34, '#48C26A', '#E85D75', '#FFF6B8', 'pedestal');
      break;
    case 'pedestal3Variant':
      sheet = bakeGeometricSheet(id, 38, 34, '#F4C852', '#8CE673', '#FFFFFF', 'pedestal');
      break;
    case 'bloomCap':
      sheet = bakeGeometricSheet(id, 34, 30, '#E85D75', '#F2C94C', '#FFFFFF', 'cap');
      break;
    case 'dropA':
      sheet = bakeGeometricSheet(id, 24, 28, '#8CE673', '#F2C94C', '#FFFFFF', 'drop');
      break;
    case 'dropB':
      sheet = bakeGeometricSheet(id, 28, 26, '#48C26A', '#F2C94C', '#FFFFFF', 'drop');
      break;
    case 'dropC':
      sheet = bakeGeometricSheet(id, 32, 32, '#8CE673', '#E85D75', '#FFF6B8', 'cap');
      break;
    case 'vineNode':
      sheet = bakeGeometricSheet(id, 28, 28, '#48C26A', '#8CE673', '#EBFFD6', 'drop');
      break;
    case 'centerNode':
      sheet = bakeGeometricSheet(id, 28, 30, '#F2C94C', '#48C26A', '#FFFFFF', 'cap');
      break;
    case 'tokenShard':
      sheet = bakeGeometricSheet(id, 22, 26, '#8CE673', '#48C26A', '#FFFFFF', 'shard');
      break;
    case 'tunnelActor':
      sheet = bakeGeometricSheet(id, 26, 26, '#48C26A', '#F2C94C', '#EBFFD6', 'drop');
      break;
    case 'pondActor':
      sheet = bakeGeometricSheet(id, 24, 24, '#5CE1E6', '#48C26A', '#EBFFD6', 'drop');
      break;
  }
  sheetCache.set(id, sheet);
  return sheet;
}

export function resolveTable4FrameIndex(nowMs: number, activeFlashMs = 0, speedMs = 260, _energized = false, _mode?: string): 0 | 1 | 2 | 3 {
  if (activeFlashMs > 0) return 2;
  return (Math.floor(Math.max(0, nowMs) / speedMs) % 4) as 0 | 1 | 2 | 3;
}

export function drawTable4SpriteFrame(
  ctx: CanvasRenderingContext2D,
  id: Table4SpriteId,
  frameIndex: number,
  cx: number,
  cy: number,
  scale = 1,
  drawH?: number,
  flipX = false,
): void {
  const sheet = getTable4SpriteSheet(id);
  const f = Math.max(0, Math.min(sheet.frameCount - 1, Math.floor(frameIndex)));
  const w = drawH !== undefined ? scale : sheet.frameW * scale;
  const h = drawH !== undefined ? drawH : sheet.frameH * scale;
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.translate(Math.round(cx), Math.round(cy));
  if (flipX) ctx.scale(-1, 1);
  ctx.drawImage(sheet.canvas, f * sheet.frameW, 0, sheet.frameW, sheet.frameH, -w / 2, -h / 2, w, h);
  ctx.restore();
}
