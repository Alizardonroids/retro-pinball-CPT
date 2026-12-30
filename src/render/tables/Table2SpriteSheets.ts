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
      if (
        alphaAt(x - 1, y) > 0 ||
        alphaAt(x + 1, y) > 0 ||
        alphaAt(x, y - 1) > 0 ||
        alphaAt(x, y + 1) > 0
      ) {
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

function bakeCustomSheet(
  id: Table2SpriteId,
  frameW: number,
  frameH: number,
  drawFrame: (px: PixelWriter, f: 0 | 1 | 2 | 3, cx: number, cy: number) => void,
): Table2SpriteSheet {
  const canvas = document.createElement('canvas');
  canvas.width = frameW * 4;
  canvas.height = frameH;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (ctx) {
    ctx.imageSmoothingEnabled = false;
    const cx = Math.floor(frameW / 2);
    const cy = Math.floor(frameH / 2);
    for (let f = 0; f < 4; f++) {
      const ox = f * frameW;
      const px: PixelWriter = (x, y, w, h, color) => {
        ctx.fillStyle = color;
        ctx.fillRect(Math.round(ox + x), Math.round(y), Math.round(w), Math.round(h));
      };
      drawFrame(px, f as 0 | 1 | 2 | 3, cx, cy);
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
      // Exploit Core Hex Node (32x32): dark crimson-steel hex housing, #F2643B coil pins, #FFE066 core flash
      sheet = bakeCustomSheet(id, 32, 32, (px, f, cx, cy) => {
        const lit = f === 2;
        const pulse = f === 1 ? '#FF8759' : f === 3 ? '#D94B26' : '#F2643B';
        const trim = lit ? '#FFFFFF' : '#FFE066';
        // Hex casing
        px(cx - 7, cy - 11, 14, 22, lit ? '#F2643B' : '#3D120C');
        px(cx - 11, cy - 7, 22, 14, lit ? '#F2643B' : '#3D120C');
        px(cx - 10, cy - 9, 20, 18, lit ? '#FFE066' : '#572017');
        // Corner brass pins
        px(cx - 8, cy - 8, 2, 2, trim);
        px(cx + 6, cy - 8, 2, 2, trim);
        px(cx - 8, cy + 6, 2, 2, trim);
        px(cx + 6, cy + 6, 2, 2, trim);
        // Inner dark socket
        px(cx - 6, cy - 6, 12, 12, '#1C0806');
        // Glowing hex core ring
        px(cx - 4, cy - 5, 8, 10, lit ? '#FFFFFF' : pulse);
        px(cx - 5, cy - 3, 10, 6, lit ? '#FFFFFF' : pulse);
        px(cx - 2, cy - 2, 4, 4, lit ? '#FFE066' : '#1C0806');
        px(cx - 1, cy - 1, 2, 2, '#FFE066');
      });
      break;

    case 'plungerPiston':
      // Coilgun Capacitor Launcher Core (28x30): stacked copper-gold rail coils + plasma tip
      sheet = bakeCustomSheet(id, 28, 30, (px, f, cx, cy) => {
        const lit = f === 2;
        const bob = f === 1 ? -1 : f === 3 ? 1 : 0;
        const y0 = cy + bob;
        // Outer rail frame
        px(cx - 8, y0 - 8, 16, 18, '#3D120C');
        px(cx - 6, y0 - 10, 12, 22, '#240B08');
        // 3 capacitor coil bands
        px(cx - 9, y0 - 6, 18, 3, lit ? '#FFFFFF' : '#FFE066');
        px(cx - 9, y0 - 1, 18, 3, lit || f === 1 ? '#FFE066' : '#F2643B');
        px(cx - 9, y0 + 4, 18, 3, lit ? '#FFFFFF' : '#B84724');
        // Central plasma barrel
        px(cx - 3, y0 - 11, 6, 20, '#1C0806');
        px(cx - 2, y0 - 10, 4, 14, lit ? '#FFFFFF' : '#F2643B');
        px(cx - 1, y0 - 12, 2, 5, '#FFE066');
      });
      break;

    case 'gateCrest':
      // One-Way Air-Gap Diode Flap (34x26): crimson-steel chevron lock flap
      sheet = bakeCustomSheet(id, 34, 26, (px, f, cx, cy) => {
        const lit = f === 2;
        const recoil = f === 3 ? 2 : f === 1 ? -1 : 0;
        px(cx - 13, cy - 6 + recoil, 26, 12, '#3D120C');
        px(cx - 11, cy - 8 + recoil, 22, 16, '#260C09');
        px(cx - 10, cy - 3 + recoil, 20, 6, lit ? '#FFFFFF' : '#F2643B');
        px(cx - 12, cy - 1 + recoil, 24, 2, lit ? '#FFE066' : '#D94B26');
        // Twin sensor diodes
        px(cx - 7, cy - 5 + recoil, 4, 4, '#FFE066');
        px(cx + 3, cy - 5 + recoil, 4, 4, '#FFE066');
        px(cx - 6, cy - 4 + recoil, 2, 2, lit ? '#FFFFFF' : '#1C0806');
        px(cx + 4, cy - 4 + recoil, 2, 2, lit ? '#FFFFFF' : '#1C0806');
      });
      break;

    case 'rampCrest':
      // Air-Gap Blast Door Security Lock Emblem (34x28)
      sheet = bakeCustomSheet(id, 34, 28, (px, f, cx, cy) => {
        const lit = f === 2;
        const open = f === 1 ? 1 : 0;
        // Heavy shield frame
        px(cx - 11, cy - 9, 22, 16, '#3D120C');
        px(cx - 9, cy - 11, 18, 20, '#4E1810');
        px(cx - 7, cy - 7, 14, 12, '#1C0806');
        // Padlock shackle / blast clamp
        px(cx - 5, cy - 10 - open, 10, 4, lit ? '#FFFFFF' : '#FFE066');
        px(cx - 5, cy - 7 - open, 2, 4, '#FFE066');
        px(cx + 3, cy - 7 - open, 2, 4, '#FFE066');
        // Lock body
        px(cx - 5, cy - 4, 10, 9, lit ? '#FFE066' : '#F2643B');
        px(cx - 2, cy - 1, 4, 4, '#1C0806');
        px(cx - 1, cy - 2, 2, 2, '#FFE066');
        // Side hazard ticks
        px(cx - 13, cy - 2, 2, 4, '#FFE066');
        px(cx + 11, cy - 2, 2, 4, '#FFE066');
      });
      break;

    case 'caveNode':
      // MSF Exploit Terminal Core (32x30): armored CRT rack + glowing amber skull/console face
      sheet = bakeCustomSheet(id, 32, 30, (px, f, cx, cy) => {
        const lit = f === 2;
        const scan = f === 1 ? -1 : f === 3 ? 1 : 0;
        // Terminal chassis
        px(cx - 11, cy - 10, 22, 20, '#3D120C');
        px(cx - 9, cy - 12, 18, 24, '#240B08');
        // Beveled CRT screen bezel
        px(cx - 8, cy - 8, 16, 13, '#572017');
        px(cx - 7, cy - 7, 14, 11, '#120504');
        // Glowing prompt bars / skull optic
        px(cx - 5, cy - 5, 4, 3, lit ? '#FFFFFF' : '#FFE066');
        px(cx + 1, cy - 5, 4, 3, lit ? '#FFFFFF' : '#FFE066');
        px(cx - 4, cy + scan, 8, 2, lit ? '#FFE066' : '#F2643B');
        px(cx - 5, cy + 2, 3, 1, '#F2643B');
        px(cx + 2, cy + 2, 3, 1, '#F2643B');
        // Status LED strip below screen
        px(cx - 7, cy + 7, 3, 2, f % 2 === 0 ? '#FFE066' : '#F2643B');
        px(cx - 2, cy + 7, 4, 2, lit ? '#FFFFFF' : '#F2643B');
        px(cx + 4, cy + 7, 3, 2, f % 2 === 1 ? '#FFE066' : '#B84724');
      });
      break;

    case 'dropTarget':
    case 'dropTargetVariant': {
      // Bastion Host Node Target (24x24) — gold Variant when boosted
      const isVar = id === 'dropTargetVariant';
      sheet = bakeCustomSheet(id, 24, 24, (px, f, cx, cy) => {
        const lit = f === 2;
        const bob = f === 1 ? -1 : f === 3 ? 1 : 0;
        const frameCol = isVar ? '#B57C12' : '#3D120C';
        const glowCol = lit ? '#FFFFFF' : isVar ? '#FFE066' : '#F2643B';
        const eyeCol = lit ? '#FFE066' : isVar ? '#FFFFFF' : '#FFE066';
        // Hex server node housing
        px(cx - 6, cy - 8 + bob, 12, 16, frameCol);
        px(cx - 8, cy - 5 + bob, 16, 10, frameCol);
        px(cx - 5, cy - 5 + bob, 10, 10, '#1C0806');
        // Glowing port lights
        px(cx - 4, cy - 3 + bob, 8, 2, glowCol);
        px(cx - 4, cy + 1 + bob, 8, 2, isVar ? '#F2643B' : '#FFE066');
        px(cx - 2, cy - 6 + bob, 4, 2, eyeCol);
      });
      break;
    }

    case 'guardianNode':
      // PRIV-ESC Guardian Laser Turret (34x30): rotating dual-emitter red-team turret
      sheet = bakeCustomSheet(id, 34, 30, (px, f, cx, cy) => {
        const lit = f === 2;
        const shift = f === 1 ? 1 : f === 3 ? -1 : 0;
        // Base turret mount
        px(cx - 10, cy + 2, 20, 9, '#3D120C');
        px(cx - 8, cy - 7, 16, 14, '#4E1810');
        // Side laser pods
        px(cx - 13, cy - 4 + shift, 5, 8, '#2A0D0A');
        px(cx + 8, cy - 4 - shift, 5, 8, '#2A0D0A');
        px(cx - 14, cy - 2 + shift, 2, 4, lit ? '#FFFFFF' : '#FFE066');
        px(cx + 12, cy - 2 - shift, 2, 4, lit ? '#FFFFFF' : '#FFE066');
        // Armored visor & core lens
        px(cx - 6, cy - 5, 12, 7, '#1C0806');
        px(cx - 5, cy - 3, 10, 3, lit ? '#FFFFFF' : '#F2643B');
        px(cx - 2, cy - 4, 4, 5, '#FFE066');
        // Antenna crown
        px(cx - 1, cy - 11, 2, 4, '#FFE066');
      });
      break;

    case 'tierA1':
    case 'tierA2': {
      // Hash Cracker Flywheel Gear Hub (26x26 / 28x28)
      const isMax = id === 'tierA2';
      const sz = isMax ? 28 : 26;
      sheet = bakeCustomSheet(id, sz, sz, (px, f, cx, cy) => {
        const lit = f === 2;
        const teethCol = lit ? '#FFFFFF' : isMax ? '#FFE066' : '#F2643B';
        const bodyCol = isMax ? '#5C1B12' : '#3D120C';
        const off = f % 2 === 0 ? 0 : 1;
        // Gear teeth
        px(cx - 2 + off, cy - 9, 4, 18, teethCol);
        px(cx - 9, cy - 2 + off, 18, 4, teethCol);
        // Inner armored drum
        px(cx - 6, cy - 6, 12, 12, bodyCol);
        px(cx - 4, cy - 4, 8, 8, '#1C0806');
        px(cx - 2, cy - 2, 4, 4, lit ? '#FFFFFF' : isMax ? '#FFE066' : '#F2643B');
      });
      break;
    }

    case 't2_01':
    case 'tierB2': {
      // Proxy Outlane Kickback Emitter Node (24x26 / 26x28)
      const isArmed = id === 'tierB2';
      const w = isArmed ? 26 : 24;
      const h = isArmed ? 28 : 26;
      sheet = bakeCustomSheet(id, w, h, (px, f, cx, cy) => {
        const lit = f === 2;
        const pulse = f === 1 ? -1 : 0;
        px(cx - 7, cy - 6 + pulse, 14, 14, '#3D120C');
        px(cx - 5, cy - 9 + pulse, 10, 4, lit ? '#FFFFFF' : isArmed ? '#FFE066' : '#F2643B');
        px(cx - 3, cy - 11 + pulse, 6, 2, '#FFE066');
        px(cx - 5, cy - 4 + pulse, 10, 9, '#1C0806');
        px(cx - 3, cy - 2 + pulse, 6, 5, lit ? '#FFFFFF' : isArmed ? '#F2643B' : '#B84724');
        px(cx - 1, cy - 1 + pulse, 2, 3, '#FFE066');
      });
      break;
    }

    case 'kickerA':
    case 'kickerB': {
      // MSF Payload Kicker Rail Module (28x28 / 32x30)
      const isBoost = id === 'kickerB';
      const w = isBoost ? 32 : 28;
      const h = isBoost ? 30 : 28;
      sheet = bakeCustomSheet(id, w, h, (px, f, cx, cy) => {
        const lit = f === 2;
        const bob = f === 1 ? -1 : f === 3 ? 1 : 0;
        // Angled armor module
        px(cx - 9, cy - 7 + bob, 18, 14, isBoost ? '#5C1B12' : '#3D120C');
        px(cx - 11, cy - 4 + bob, 22, 8, '#260C09');
        // Upward payload chevron bars
        px(cx - 6, cy - 5 + bob, 12, 2, lit ? '#FFFFFF' : '#FFE066');
        px(cx - 4, cy - 8 + bob, 8, 2, isBoost ? '#FFE066' : '#F2643B');
        px(cx - 6, cy - 1 + bob, 12, 3, lit ? '#FFE066' : '#F2643B');
        px(cx - 5, cy + 4 + bob, 10, 2, isBoost ? '#FFE066' : '#B84724');
        // Side capacitor caps
        px(cx - 10, cy - 2 + bob, 3, 4, '#FFE066');
        px(cx + 7, cy - 2 + bob, 3, 4, '#FFE066');
      });
      break;
    }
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
