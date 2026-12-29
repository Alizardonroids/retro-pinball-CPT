export type Table2SpriteId =
  | 'bumperCore'
  | 'plungerPiston'
  | 'gateCrest'
  | 'rampCrest'
  | 'caveNode'
  | 'dropTarget'
  | 'dropTargetVariant'
  | 'guardianNode'
  | 'tierA1'
  | 'tierA2'
  | 't2_01'
  | 'tierB2'
  | 'kickerA'
  | 'kickerB';

export interface Table2SpriteSheet {
  readonly id: Table2SpriteId;
  readonly canvas: HTMLCanvasElement;
  readonly frameW: number;
  readonly frameH: number;
  readonly frameCount: 4;
}

const OUTLINE_RGB: readonly [number, number, number] = [0x12, 0x05, 0x04];
const sheetCache = new Map<Table2SpriteId, Table2SpriteSheet>();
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
  id: Table2SpriteId,
  frameW: number,
  frameH: number,
  primary: string,
  secondary: string,
  core: string,
  shape: 'diamond' | 'oct' | 'crest' | 'bar',
): Table2SpriteSheet {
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
      const bob = f === 1 ? -1 : f === 3 ? 1 : 0;
      const lit = f === 2;
      const outer = lit ? core : primary;
      const inner = lit ? secondary : '#2D100C';
      const cx = Math.floor(frameW / 2);
      const cy = Math.floor(frameH / 2) + bob;
      if (shape === 'diamond') {
        px(cx - 4, cy - 8, 8, 16, outer);
        px(cx - 8, cy - 4, 16, 8, outer);
        px(cx - 3, cy - 3, 6, 6, inner);
        px(cx - 1, cy - 1, 2, 2, core);
      } else if (shape === 'oct') {
        px(cx - 6, cy - 10, 12, 20, outer);
        px(cx - 10, cy - 6, 20, 12, outer);
        px(cx - 5, cy - 5, 10, 10, inner);
        px(cx - 2, cy - 2, 4, 4, secondary);
      } else if (shape === 'crest') {
        px(cx - 11, cy - 7, 22, 12, outer);
        px(cx - 7, cy - 10, 14, 18, outer);
        px(cx - 6, cy - 4, 12, 7, inner);
        px(cx - 2, cy - 2, 4, 4, core);
      } else {
        px(cx - 8, cy - 9, 16, 18, outer);
        px(cx - 5, cy - 5, 10, 10, inner);
        px(cx - 3, cy - 1, 6, 3, core);
      }
      applyOnePxOutline(ctx, ox, 0, frameW, frameH);
    }
  }
  return { id, canvas, frameW, frameH, frameCount: 4 };
}

export function getTable2SpriteSheet(id: Table2SpriteId): Table2SpriteSheet {
  const existing = sheetCache.get(id);
  if (existing) return existing;
  let sheet: Table2SpriteSheet;
  switch (id) {
    case 'bumperCore':
      sheet = bakeGeometricSheet(id, 32, 32, '#E85332', '#FFB84D', '#FFF0A8', 'oct');
      break;
    case 'plungerPiston':
      sheet = bakeGeometricSheet(id, 28, 30, '#F2643B', '#FFD166', '#FFFFFF', 'bar');
      break;
    case 'gateCrest':
      sheet = bakeGeometricSheet(id, 34, 26, '#E85332', '#FFD166', '#FFF0A8', 'crest');
      break;
    case 'rampCrest':
      sheet = bakeGeometricSheet(id, 34, 28, '#D93B2B', '#FFB347', '#FFF0A8', 'crest');
      break;
    case 'caveNode':
      sheet = bakeGeometricSheet(id, 32, 30, '#F26A2E', '#FF9F1C', '#FFF0A8', 'oct');
      break;
    case 'dropTarget':
      sheet = bakeGeometricSheet(id, 24, 24, '#F2643B', '#FFD166', '#FFFFFF', 'diamond');
      break;
    case 'dropTargetVariant':
      sheet = bakeGeometricSheet(id, 24, 24, '#F4C852', '#FFF5C2', '#FFFFFF', 'diamond');
      break;
    case 'guardianNode':
      sheet = bakeGeometricSheet(id, 34, 30, '#FFB84D', '#F2643B', '#FFFFFF', 'crest');
      break;
    case 'tierA1':
      sheet = bakeGeometricSheet(id, 26, 26, '#F2643B', '#FFB84D', '#FFF2B2', 'diamond');
      break;
    case 'tierA2':
      sheet = bakeGeometricSheet(id, 28, 28, '#D93B2B', '#FFD166', '#FFFFFF', 'oct');
      break;
    case 't2_01':
      sheet = bakeGeometricSheet(id, 24, 26, '#FF7B24', '#FFE066', '#FFFFFF', 'diamond');
      break;
    case 'tierB2':
      sheet = bakeGeometricSheet(id, 26, 28, '#E63946', '#FFB347', '#FFFFFF', 'oct');
      break;
    case 'kickerA':
      sheet = bakeGeometricSheet(id, 28, 28, '#FFB84D', '#F2643B', '#FFFFFF', 'bar');
      break;
    case 'kickerB':
      sheet = bakeGeometricSheet(id, 32, 30, '#FFE066', '#E85332', '#FFFFFF', 'bar');
      break;
  }
  sheetCache.set(id, sheet);
  return sheet;
}

export function resolveTable2FrameIndex(nowMs: number, activeFlashMs = 0, speedMs = 260, phaseOffset = 0): 0 | 1 | 2 | 3 {
  if (activeFlashMs > 0) return 2;
  return ((Math.floor(Math.max(0, nowMs) / speedMs) + phaseOffset) % 4) as 0 | 1 | 2 | 3;
}

export function drawTable2SpriteFrame(
  ctx: CanvasRenderingContext2D,
  id: Table2SpriteId,
  frameIndex: number,
  cx: number,
  cy: number,
  scale = 1,
  opts?: number | { flipX?: boolean; alpha?: number },
  flipXArg = false,
): void {
  const sheet = getTable2SpriteSheet(id);
  const f = Math.max(0, Math.min(sheet.frameCount - 1, Math.floor(frameIndex)));
  const isObj = typeof opts === 'object' && opts !== null;
  const w = typeof opts === 'number' ? scale : sheet.frameW * scale;
  const h = typeof opts === 'number' ? opts : sheet.frameH * scale;
  const flipX = isObj ? Boolean(opts.flipX) : flipXArg;
  ctx.save();
  if (isObj && opts.alpha !== undefined) ctx.globalAlpha = opts.alpha;
  ctx.imageSmoothingEnabled = false;
  ctx.translate(Math.round(cx), Math.round(cy));
  if (flipX) ctx.scale(-1, 1);
  ctx.drawImage(sheet.canvas, f * sheet.frameW, 0, sheet.frameW, sheet.frameH, -w / 2, -h / 2, w, h);
  ctx.restore();
}
