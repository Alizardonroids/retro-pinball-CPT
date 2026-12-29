import table5PlungerPropUrl from '../../assets/sprites/table5-plunger-prop.png';
import table5SpinnerPropUrl from '../../assets/sprites/table5-spinner-prop.png';

export type Table5SpriteId =
  | 'plungerNode'
  | 'midNode'
  | 'bumperCore'
  | 'dropNode'
  | 'sideNode'
  | 't5_01'
  | 'bossNode'
  | 'flyerNode'
  | 'flyerNodeVariant'
  | 'bonusStar';

export interface Table5SpriteSheet {
  readonly id: Table5SpriteId;
  readonly canvas: HTMLCanvasElement;
  readonly frameW: number;
  readonly frameH: number;
  readonly frameCount: 4;
}

const OUTLINE_RGB: readonly [number, number, number] = [0x08, 0x0d, 0x14];
const sheetCache = new Map<Table5SpriteId, Table5SpriteSheet>();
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
  id: Table5SpriteId,
  frameW: number,
  frameH: number,
  primary: string,
  secondary: string,
  core: string,
  kind: 'hex' | 'oct' | 'star' | 'wing',
): Table5SpriteSheet {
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
      if (kind === 'oct') {
        px(cx - 7, cy - 10, 14, 20, outer);
        px(cx - 10, cy - 7, 20, 14, outer);
        px(cx - 5, cy - 5, 10, 10, '#1B2533');
        px(cx - 2, cy - 2, 4, 4, secondary);
      } else if (kind === 'star') {
        px(cx - 2, cy - 10, 4, 20, outer);
        px(cx - 10, cy - 2, 20, 4, outer);
        px(cx - 5, cy - 5, 10, 10, secondary);
        px(cx - 2, cy - 2, 4, 4, core);
      } else if (kind === 'wing') {
        px(cx - 12, cy - 4, 24, 8, outer);
        px(cx - 6, cy - 9, 12, 18, outer);
        px(cx - 4, cy - 4, 8, 8, '#1B2533');
        px(cx - 2, cy - 2, 4, 4, secondary);
      } else {
        px(cx - 7, cy - 7, 14, 14, outer);
        px(cx - 4, cy - 4, 8, 8, '#1B2533');
        px(cx - 2, cy - 2, 4, 4, secondary);
      }
      applyOnePxOutline(ctx, ox, 0, frameW, frameH);
    }
  }
  return { id, canvas, frameW, frameH, frameCount: 4 };
}

export function getTable5SpriteSheet(id: Table5SpriteId): Table5SpriteSheet {
  const existing = sheetCache.get(id);
  if (existing) return existing;
  let sheet: Table5SpriteSheet;
  switch (id) {
    case 'plungerNode':
      sheet = bakeGeometricSheet(id, 26, 26, '#9BB0C9', '#72D9E6', '#E6FAFF', 'hex');
      break;
    case 'midNode':
      sheet = bakeGeometricSheet(id, 30, 26, '#9BB0C9', '#F0A848', '#FFE4A3', 'oct');
      break;
    case 'bumperCore':
      sheet = bakeGeometricSheet(id, 32, 32, '#9BB0C9', '#F0A848', '#FFE4A3', 'oct');
      break;
    case 'dropNode':
      sheet = bakeGeometricSheet(id, 24, 24, '#72D9E6', '#9BB0C9', '#FFFFFF', 'hex');
      break;
    case 'sideNode':
      sheet = bakeGeometricSheet(id, 30, 28, '#D94B4B', '#9BB0C9', '#FFE4A3', 'wing');
      break;
    case 't5_01':
      sheet = bakeGeometricSheet(id, 26, 24, '#9BB0C9', '#72D9E6', '#FFFFFF', 'hex');
      break;
    case 'bossNode':
      sheet = bakeGeometricSheet(id, 34, 32, '#9BB0C9', '#F0A848', '#E6FAFF', 'oct');
      break;
    case 'flyerNode':
      sheet = bakeGeometricSheet(id, 34, 30, '#9BB0C9', '#72D9E6', '#FFFFFF', 'wing');
      break;
    case 'flyerNodeVariant':
      sheet = bakeGeometricSheet(id, 34, 30, '#F4C852', '#72D9E6', '#FFFFFF', 'wing');
      break;
    case 'bonusStar':
      sheet = bakeGeometricSheet(id, 34, 30, '#FFE4A3', '#72D9E6', '#FFFFFF', 'star');
      break;
  }
  sheetCache.set(id, sheet);
  return sheet;
}

export function resolveTable5FrameIndex(nowMs: number, activeFlashMs = 0, speedMs = 260): number {
  if (activeFlashMs > 0) return 2;
  return Math.floor(Math.max(0, nowMs) / speedMs) % 4;
}

export function drawTable5SpriteFrame(
  ctx: CanvasRenderingContext2D,
  id: Table5SpriteId,
  frameIndex: number,
  cx: number,
  cy: number,
  drawW?: number,
  drawH?: number,
  flipX = false,
): void {
  const sheet = getTable5SpriteSheet(id);
  const f = Math.max(0, Math.min(sheet.frameCount - 1, Math.floor(frameIndex)));
  const w = drawW ?? sheet.frameW;
  const h = drawH ?? sheet.frameH;
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.translate(Math.round(cx), Math.round(cy));
  if (flipX) ctx.scale(-1, 1);
  ctx.drawImage(sheet.canvas, f * sheet.frameW, 0, sheet.frameW, sheet.frameH, -w / 2, -h / 2, w, h);
  ctx.restore();
}

export const TABLE5_PLUNGER_FRAME_W = 64;
export const TABLE5_PLUNGER_FRAME_H = 144;
export const TABLE5_PLUNGER_FRAME_COUNT = 8;
export const TABLE5_PLUNGER_BODY_BOTTOM_Y = 141;
export const TABLE5_PLUNGER_CLAW_SPLIT_Y = 98;
const TABLE5_PLUNGER_BEAM_TOP_Y: Record<1 | 2 | 3 | 4, number> = { 1: 72, 2: 52, 3: 32, 4: 12 };

let plungerImg: HTMLImageElement | null = null;
let plungerLoaded = false;

function ensurePlungerImg(): HTMLImageElement | null {
  if (typeof Image === 'undefined') return null;
  if (plungerImg) return plungerImg;
  const img = new Image();
  img.decoding = 'async';
  img.onload = () => { plungerLoaded = true; };
  img.src = table5PlungerPropUrl;
  plungerImg = img;
  return img;
}

ensurePlungerImg();

export function drawTable5PlungerProp(
  ctx: CanvasRenderingContext2D,
  frame: 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7,
  cx: number,
  anchorBottomY: number,
  scale = 1,
): boolean {
  const img = ensurePlungerImg();
  if (!img || !plungerLoaded || img.naturalWidth === 0) return false;
  const clampedFrame = Math.max(0, Math.min(TABLE5_PLUNGER_FRAME_COUNT - 1, Math.round(frame)));
  const sx = clampedFrame * TABLE5_PLUNGER_FRAME_W;
  const drawW = Math.round(TABLE5_PLUNGER_FRAME_W * scale);
  const drawH = Math.round(TABLE5_PLUNGER_FRAME_H * scale);
  const dx = Math.round(cx - drawW / 2);
  const dy = Math.round(anchorBottomY - TABLE5_PLUNGER_BODY_BOTTOM_Y * scale);
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(img, sx, 0, TABLE5_PLUNGER_FRAME_W, TABLE5_PLUNGER_FRAME_H, dx, dy, drawW, drawH);
  ctx.restore();
  return true;
}

export function drawTable5PlungerPropCharging(
  ctx: CanvasRenderingContext2D,
  frame: 1 | 2 | 3 | 4,
  cx: number,
  anchorBottomY: number,
  beamTopTargetY: number,
): boolean {
  const img = ensurePlungerImg();
  if (!img || !plungerLoaded || img.naturalWidth === 0) return false;
  const sx = frame * TABLE5_PLUNGER_FRAME_W;
  const dx = Math.round(cx - TABLE5_PLUNGER_FRAME_W / 2);
  const clawsY = Math.round(
    anchorBottomY - (TABLE5_PLUNGER_BODY_BOTTOM_Y - TABLE5_PLUNGER_CLAW_SPLIT_Y),
  );
  const bodySrcH = TABLE5_PLUNGER_FRAME_H - TABLE5_PLUNGER_CLAW_SPLIT_Y;
  const srcBeamTop = TABLE5_PLUNGER_BEAM_TOP_Y[frame];
  const srcBeamH = TABLE5_PLUNGER_CLAW_SPLIT_Y - srcBeamTop;
  const dstBeamTop = Math.round(Math.min(clawsY - 6, beamTopTargetY));
  const dstBeamH = Math.max(6, clawsY - dstBeamTop);
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(img, sx, srcBeamTop, TABLE5_PLUNGER_FRAME_W, srcBeamH, dx, dstBeamTop, TABLE5_PLUNGER_FRAME_W, dstBeamH);
  ctx.drawImage(img, sx, TABLE5_PLUNGER_CLAW_SPLIT_Y, TABLE5_PLUNGER_FRAME_W, bodySrcH, dx, clawsY, TABLE5_PLUNGER_FRAME_W, bodySrcH);
  ctx.restore();
  return true;
}

export const TABLE5_SPINNER_FRAME_W = 86;
export const TABLE5_SPINNER_FRAME_H = 48;
export const TABLE5_SPINNER_FRAME_COUNT = 6;

let spinnerImg: HTMLImageElement | null = null;
let spinnerLoaded = false;

function ensureSpinnerImg(): HTMLImageElement | null {
  if (typeof Image === 'undefined') return null;
  if (spinnerImg) return spinnerImg;
  const img = new Image();
  img.decoding = 'async';
  img.onload = () => { spinnerLoaded = true; };
  img.src = table5SpinnerPropUrl;
  spinnerImg = img;
  return img;
}

ensureSpinnerImg();

export function drawTable5SpinnerFrame(
  ctx: CanvasRenderingContext2D,
  frame: 0 | 1 | 2 | 3 | 4 | 5,
  cx: number,
  cy: number,
  drawWidth: number,
): boolean {
  const img = ensureSpinnerImg();
  if (!img || !spinnerLoaded || img.naturalWidth === 0) return false;
  const clampedFrame = Math.max(0, Math.min(TABLE5_SPINNER_FRAME_COUNT - 1, Math.round(frame)));
  const sx = clampedFrame * TABLE5_SPINNER_FRAME_W;
  const drawW = Math.round(drawWidth);
  const drawH = Math.round(TABLE5_SPINNER_FRAME_H * (drawWidth / TABLE5_SPINNER_FRAME_W));
  const dx = Math.round(cx - drawW / 2);
  const dy = Math.round(cy - drawH / 2);
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(img, sx, 0, TABLE5_SPINNER_FRAME_W, TABLE5_SPINNER_FRAME_H, dx, dy, drawW, drawH);
  ctx.restore();
  return true;
}
