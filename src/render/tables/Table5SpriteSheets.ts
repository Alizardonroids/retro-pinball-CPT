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

function makeSheet(
  id: Table5SpriteId,
  frameW: number,
  frameH: number,
  drawFrame: (px: PixelWriter, f: number, w: number, h: number) => void,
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
      drawFrame(px, f, frameW, frameH);
      applyOnePxOutline(ctx, ox, 0, frameW, frameH);
    }
  }
  return { id, canvas, frameW, frameH, frameCount: 4 };
}

// Core SCADA palette: #151A20 (deep ESD), #2C343E (slate steel), #98AABF (cool highlight), #F2C94C (safety gold), #72D9E6 (HMI cyan)
export function getTable5SpriteSheet(id: Table5SpriteId): Table5SpriteSheet {
  const existing = sheetCache.get(id);
  if (existing) return existing;
  let sheet: Table5SpriteSheet;
  switch (id) {
    case 'plungerNode':
      // SIS Interlock Relay (standby): dark steel housing, dim amber pilot LED, screw terminals
      sheet = makeSheet(id, 26, 26, (px, f) => {
        const led = f === 2 ? '#F2C94C' : f === 1 ? '#9E7D28' : '#665422';
        px(6, 5, 14, 16, '#2C343E');
        px(7, 6, 12, 2, '#98AABF');
        px(7, 18, 12, 2, '#151A20');
        // Screw terminals top & bottom
        px(8, 3, 3, 2, '#98AABF');
        px(15, 3, 3, 2, '#98AABF');
        px(8, 21, 3, 2, '#98AABF');
        px(15, 21, 3, 2, '#98AABF');
        // Recessed relay window & contacts
        px(8, 9, 10, 8, '#151A20');
        px(9, 10, 3, 6, '#506073');
        px(14, 10, 3, 6, '#506073');
        px(11, 12, 4, 2, f === 2 ? '#72D9E6' : '#98AABF');
        // Standby pilot LED
        px(16, 7, 2, 2, led);
        px(8, 7, 2, 2, '#3C4856');
      });
      break;
    case 'midNode':
      // SIS Interlock Relay (armed 100%): energized gold solenoid & bright cyan bus rails
      sheet = makeSheet(id, 30, 26, (px, f) => {
        const pulse = f === 2 ? '#FFFFFF' : f % 2 === 1 ? '#FFE4A3' : '#F2C94C';
        const arc = f === 2 ? '#FFFFFF' : '#72D9E6';
        px(5, 4, 20, 18, '#2C343E');
        px(6, 5, 18, 2, '#98AABF');
        px(4, 9, 22, 8, '#151A20');
        // Twin copper/gold solenoid windings
        px(7, 7, 6, 12, '#B88D2A');
        px(8, 8, 4, 10, pulse);
        px(17, 7, 6, 12, '#B88D2A');
        px(18, 8, 4, 10, pulse);
        // Active center interlock bus bar
        px(12, 10, 6, 6, '#151A20');
        px(13, 11, 4, 4, arc);
        // Corner brass terminals
        px(6, 2, 3, 2, '#F2C94C');
        px(21, 2, 3, 2, '#F2C94C');
        px(6, 22, 3, 2, '#F2C94C');
        px(21, 22, 3, 2, '#F2C94C');
      });
      break;
    case 'bumperCore':
      // Industrial Transformer / PLC Relay Coil
      sheet = makeSheet(id, 32, 32, (px, f) => {
        const coil = f === 2 ? '#FFF2B2' : f === 1 ? '#FFE078' : '#F2C94C';
        const ring = f === 2 ? '#72D9E6' : '#98AABF';
        // Octagonal steel heatsink fins
        px(10, 4, 12, 24, '#2C343E');
        px(4, 10, 24, 12, '#2C343E');
        px(7, 7, 18, 18, '#414F5E');
        // Outer cooling ribs
        px(12, 5, 8, 2, ring);
        px(12, 25, 8, 2, '#151A20');
        px(5, 12, 2, 8, ring);
        px(25, 12, 2, 8, '#151A20');
        // Recessed laminated core
        px(9, 9, 14, 14, '#151A20');
        // Wound amber-gold transformer coils
        px(10, 10, 12, 3, '#A87D22');
        px(10, 19, 12, 3, '#A87D22');
        px(10, 11, 12, 2, coil);
        px(10, 19, 12, 2, coil);
        px(11, 14, 10, 4, '#2C343E');
        // Cyan center telemetry LED
        px(14, 14, 4, 4, f === 2 ? '#FFFFFF' : '#72D9E6');
        px(15, 15, 2, 2, '#E6FAFF');
        // 4 corner bolts
        px(8, 8, 2, 2, '#98AABF');
        px(22, 8, 2, 2, '#98AABF');
        px(8, 22, 2, 2, '#98AABF');
        px(22, 22, 2, 2, '#98AABF');
      });
      break;
    case 'dropNode':
      // DIN-Rail Circuit Breaker / Safety PLC I/O Blade
      sheet = makeSheet(id, 24, 24, (px, f) => {
        const hit = f === 2;
        const led = hit ? '#FFFFFF' : f === 1 ? '#72D9E6' : '#F2C94C';
        px(6, 2, 12, 20, '#2C343E');
        px(7, 3, 10, 2, '#98AABF');
        px(7, 19, 10, 2, '#151A20');
        // Recessed breaker channel
        px(8, 6, 8, 12, '#151A20');
        // Hazard toggle latch
        px(8, hit ? 11 : 8, 8, 4, hit ? '#FFE4A3' : '#F2C94C');
        px(9, hit ? 12 : 9, 6, 1, '#151A20');
        // Top DIN status LED
        px(10, 4, 4, 2, led);
        // Side rail clip notches
        px(4, 9, 2, 6, '#98AABF');
        px(18, 9, 2, 6, '#98AABF');
      });
      break;
    case 'sideNode':
      // Uplink Bus Clamp Sensor
      sheet = makeSheet(id, 30, 28, (px, f) => {
        const glow = f === 2 ? '#FFFFFF' : f === 1 ? '#FFE4A3' : '#F2C94C';
        const optic = f === 2 ? '#E6FAFF' : '#72D9E6';
        // Twin armored cable clamp jaws
        px(4, 8, 8, 14, '#2C343E');
        px(18, 8, 8, 14, '#2C343E');
        px(5, 9, 6, 2, '#98AABF');
        px(19, 9, 6, 2, '#98AABF');
        // Center bridge yoke
        px(10, 5, 10, 12, '#414F5E');
        px(11, 6, 8, 2, '#98AABF');
        // Hazard clamp bands
        px(5, 16, 6, 3, glow);
        px(19, 16, 6, 3, glow);
        // Central fiber sensor optic
        px(12, 10, 6, 6, '#151A20');
        px(13, 11, 4, 4, optic);
        px(14, 12, 2, 2, '#FFFFFF');
      });
      break;
    case 't5_01':
      // RTU Bus-Lock Sentinel (rotating cyan radar/bus indicator)
      sheet = makeSheet(id, 26, 24, (px, f) => {
        px(6, 4, 14, 16, '#2C343E');
        px(7, 5, 12, 2, '#98AABF');
        px(4, 8, 2, 8, '#98AABF');
        px(20, 8, 2, 8, '#98AABF');
        // CRT radar window
        px(8, 8, 10, 8, '#151A20');
        // Rotating scan dot
        const sx = f === 0 ? 9 : f === 1 ? 14 : f === 2 ? 14 : 9;
        const sy = f === 0 || f === 1 ? 9 : 13;
        px(12, 11, 2, 2, '#F2C94C');
        px(sx, sy, 3, 2, '#72D9E6');
        px(sx + 1, sy, 1, 1, '#FFFFFF');
        // Top antenna nubs
        px(9, 2, 2, 2, '#F2C94C');
        px(15, 2, 2, 2, '#72D9E6');
        // Bottom DIN latch
        px(9, 18, 8, 2, '#151A20');
        px(11, 18, 4, 2, '#98AABF');
      });
      break;
    case 'bossNode':
      // PLC Core Breach Module (pulsing substation core relay pod)
      sheet = makeSheet(id, 34, 32, (px, f) => {
        const core = f === 2 ? '#FFFFFF' : f === 1 ? '#FFE4A3' : '#F2C94C';
        const eye = f === 2 ? '#E6FAFF' : '#72D9E6';
        px(9, 5, 16, 22, '#2C343E');
        px(5, 10, 24, 12, '#2C343E');
        px(10, 6, 14, 2, '#98AABF');
        // Side armor brackets
        px(6, 12, 3, 8, '#98AABF');
        px(25, 12, 3, 8, '#98AABF');
        // Hazard dorsal chevrons
        px(11, 8, 4, 2, '#F2C94C');
        px(19, 8, 4, 2, '#F2C94C');
        px(11, 22, 4, 2, '#F2C94C');
        px(19, 22, 4, 2, '#F2C94C');
        // Armored cavity + glowing substation core
        px(11, 11, 12, 10, '#151A20');
        px(12, 12, 10, 8, core);
        px(14, 14, 6, 4, '#151A20');
        px(15, 15, 4, 2, eye);
        // Bottom connector teeth
        px(11, 26, 3, 3, '#98AABF');
        px(16, 26, 2, 3, '#F2C94C');
        px(20, 26, 3, 3, '#98AABF');
      });
      break;
    case 'flyerNode':
      // FROSTYGOOP (Modbus TCP malware drone): icy-cyan/steel body, pulsing antenna & thruster
      sheet = makeSheet(id, 34, 30, (px, f) => {
        const hover = f === 1 ? -1 : f === 3 ? 1 : 0;
        const glow = f === 2 ? '#FFFFFF' : '#72D9E6';
        // Twin steel thruster wings
        px(4, 12 + hover, 26, 6, '#2C343E');
        px(5, 11 + hover, 6, 2, '#98AABF');
        px(23, 11 + hover, 6, 2, '#98AABF');
        px(6, 18 + hover, 4, f % 2 === 0 ? 3 : 5, '#72D9E6');
        px(24, 18 + hover, 4, f % 2 === 0 ? 3 : 5, '#72D9E6');
        // Central armored PLC chassis
        px(10, 8 + hover, 14, 12, '#414F5E');
        px(11, 7 + hover, 12, 2, '#98AABF');
        px(10, 18 + hover, 14, 2, '#151A20');
        // Top Modbus telemetry antenna
        px(16, 3 + hover, 2, 4, '#98AABF');
        px(15, 2 + hover, 4, 2, f === 2 ? '#F2C94C' : glow);
        // Visor sensor array
        px(12, 11 + hover, 10, 5, '#151A20');
        px(13, 12 + hover, 3, 3, glow);
        px(18, 12 + hover, 3, 3, glow);
        px(16, 13 + hover, 2, 1, '#F2C94C');
        // Lower mandible claws
        px(12, 20 + hover, 3, 3, '#98AABF');
        px(19, 20 + hover, 3, 3, '#98AABF');
      });
      break;
    case 'flyerNodeVariant':
      // FROSTYGOOP (prismatic/overdrive gold variant)
      sheet = makeSheet(id, 34, 30, (px, f) => {
        const hover = f === 1 ? -1 : f === 3 ? 1 : 0;
        const glow = f === 2 ? '#FFFFFF' : '#72D9E6';
        px(4, 12 + hover, 26, 6, '#B88D2A');
        px(5, 11 + hover, 6, 2, '#FFE4A3');
        px(23, 11 + hover, 6, 2, '#FFE4A3');
        px(6, 18 + hover, 4, f % 2 === 0 ? 3 : 5, '#F2C94C');
        px(24, 18 + hover, 4, f % 2 === 0 ? 3 : 5, '#F2C94C');
        px(10, 8 + hover, 14, 12, '#F2C94C');
        px(11, 7 + hover, 12, 2, '#FFF2B2');
        px(10, 18 + hover, 14, 2, '#6E5010');
        px(16, 3 + hover, 2, 4, '#FFE4A3');
        px(15, 2 + hover, 4, 2, glow);
        px(12, 11 + hover, 10, 5, '#151A20');
        px(13, 12 + hover, 3, 3, glow);
        px(18, 12 + hover, 3, 3, glow);
        px(12, 20 + hover, 3, 3, '#FFE4A3');
        px(19, 20 + hover, 3, 3, '#FFE4A3');
      });
      break;
    case 'bonusStar':
      // PLC ROOTKIT: armored hexagonal firmware chip-spider with gold pins & cyan traces
      sheet = makeSheet(id, 34, 30, (px, f) => {
        const legOff = f % 2 === 0 ? 0 : 1;
        const core = f === 2 ? '#FFFFFF' : '#72D9E6';
        // Gold IC spider pins protruding left & right
        for (let i = 0; i < 4; i++) {
          const ly = 7 + i * 4;
          const dy = i % 2 === 0 ? -legOff : legOff;
          px(4, ly + dy, 5, 2, '#F2C94C');
          px(25, ly + dy, 5, 2, '#F2C94C');
        }
        // Top & bottom pins
        px(12, 3, 2, 4, '#F2C94C');
        px(20, 3, 2, 4, '#F2C94C');
        px(12, 23, 2, 4, '#F2C94C');
        px(20, 23, 2, 4, '#F2C94C');
        // Dark armored IC die housing
        px(9, 6, 16, 18, '#2C343E');
        px(10, 7, 14, 16, '#151A20');
        px(10, 6, 14, 2, '#98AABF');
        // Glowing cyan circuit traces & corrupted amber core
        px(12, 9, 10, 2, '#72D9E6');
        px(12, 19, 10, 2, '#72D9E6');
        px(12, 11, 2, 8, '#72D9E6');
        px(20, 11, 2, 8, '#72D9E6');
        px(14, 12, 6, 6, '#F2C94C');
        px(15, 13, 4, 4, core);
      });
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

// Legacy prop exports preserved so baseline references stay intact (retired from Table5Renderer runtime draw).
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
