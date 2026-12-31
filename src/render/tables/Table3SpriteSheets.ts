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

// Shared DFIR Containment & Forensics Lab 16-bit palette
const NAVY_DARK = '#0F1829';
const NAVY_MID = '#162440';
const STEEL_DARK = '#25395E';
const STEEL_MID = '#3A5685';
const STEEL_HI = '#6989BA';
const CYAN_DARK = '#1C7182';
const CYAN_MID = '#3EC4D4';
const CYAN_HI = '#8FF2FF';
const AMBER_DARK = '#A67A19';
const AMBER_MID = '#F2C94C';
const AMBER_HI = '#FFE680';
const ALERT_DARK = '#8C232A';
const ALERT_MID = '#E04848';
const ALERT_HI = '#FF8A80';
const WHITE_CORE = '#F8FCFF';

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

function bakeCustomSheet(
  id: Table3SpriteId,
  frameW: number,
  frameH: number,
  frameCount: 3 | 4,
  drawFrame: (px: PixelWriter, f: number, cx: number, cy: number) => void,
): Table3SpriteSheet {
  const canvas = document.createElement('canvas');
  canvas.width = frameW * frameCount;
  canvas.height = frameH;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (ctx) {
    ctx.imageSmoothingEnabled = false;
    const cx = Math.floor(frameW / 2);
    const cy = Math.floor(frameH / 2);
    for (let f = 0; f < frameCount; f++) {
      const ox = f * frameW;
      const px: PixelWriter = (x, y, w, h, color) => {
        ctx.fillStyle = color;
        ctx.fillRect(Math.round(ox + x), Math.round(y), Math.round(w), Math.round(h));
      };
      drawFrame(px, f, cx, cy);
      applyOnePxOutline(ctx, ox, 0, frameW, frameH);
    }
  }
  return { id, canvas, frameW, frameH, frameCount };
}

/** EDR Triage Probe sensor drone (24x24, 3f) */
function drawScoutNode(px: PixelWriter, f: number, cx: number, cy: number): void {
  const bob = f === 1 ? -1 : 0;
  const lit = f === 2;
  const y = cy + bob;
  // Twin side telemetry wings
  px(cx - 9, y - 2, 3, 5, STEEL_DARK);
  px(cx + 6, y - 2, 3, 5, STEEL_DARK);
  px(cx - 9, y - 1, 2, 2, lit ? AMBER_HI : CYAN_MID);
  px(cx + 7, y - 1, 2, 2, lit ? AMBER_HI : CYAN_MID);
  // Top scanner mast & amber alert LED
  px(cx - 1, y - 9, 2, 4, STEEL_MID);
  px(cx - 2, y - 10, 4, 2, lit ? WHITE_CORE : f === 1 ? AMBER_HI : AMBER_MID);
  // Armored navy hexagonal drone hull
  px(cx - 5, y - 5, 10, 10, NAVY_MID);
  px(cx - 6, y - 3, 12, 6, STEEL_MID);
  px(cx - 4, y - 4, 8, 2, STEEL_HI);
  // Recessed dark sensor lens
  px(cx - 4, y - 2, 8, 4, NAVY_DARK);
  // Sweeping cyan scanner bar
  const scanX = f === 0 ? cx - 3 : f === 1 ? cx - 1 : cx - 3;
  px(scanX, y - 1, lit ? 6 : 3, 2, lit ? WHITE_CORE : CYAN_HI);
  if (!lit) px(cx - 3, y, 6, 1, CYAN_DARK);
  // Bottom thruster vents
  px(cx - 3, y + 5, 2, 2, STEEL_DARK);
  px(cx + 1, y + 5, 2, 2, STEEL_DARK);
  px(cx - 2, y + 7, 1, 1, CYAN_MID);
  px(cx + 1, y + 7, 1, 1, CYAN_MID);
}

/** Air-Gap Sandbox Containment Core (26x24, 3f) */
function drawCapacitorNode(px: PixelWriter, f: number, cx: number, cy: number): void {
  const lit = f === 2;
  const shift = f === 1 ? -1 : 0;
  // Steel base brackets
  px(cx - 9, cy + 5, 18, 4, STEEL_DARK);
  px(cx - 7, cy + 4, 14, 2, STEEL_HI);
  // Outer containment pillar posts
  px(cx - 9, cy - 7, 3, 12, STEEL_MID);
  px(cx + 6, cy - 7, 3, 12, STEEL_MID);
  px(cx - 9, cy - 7, 2, 3, AMBER_MID);
  px(cx + 7, cy - 7, 2, 3, AMBER_MID);
  // Top armor cap
  px(cx - 8, cy - 9, 16, 3, STEEL_DARK);
  px(cx - 6, cy - 9, 12, 1, STEEL_HI);
  // Glass isolation chamber
  px(cx - 6, cy - 6, 12, 10, NAVY_DARK);
  // Suspended energy core + vertical cyan/amber laser bars
  px(cx - 3, cy - 3 + shift, 6, 6, lit ? WHITE_CORE : CYAN_MID);
  px(cx - 2, cy - 2 + shift, 4, 4, lit ? AMBER_HI : CYAN_HI);
  px(cx - 1, cy - 1 + shift, 2, 2, WHITE_CORE);
  px(cx - 5, cy - 5, 1, 8, lit ? AMBER_HI : CYAN_DARK);
  px(cx + 4, cy - 5, 1, 8, lit ? AMBER_HI : CYAN_DARK);
  // Status LEDs along base
  px(cx - 6, cy + 6, 2, 2, f === 0 ? CYAN_HI : AMBER_MID);
  px(cx - 1, cy + 6, 2, 2, lit ? WHITE_CORE : CYAN_MID);
  px(cx + 4, cy + 6, 2, 2, f === 1 ? AMBER_HI : CYAN_MID);
}

/** Firewalled Drive-Bay Blade (20x14, 3f) */
function drawSweepA(px: PixelWriter, f: number, cx: number, cy: number): void {
  const lit = f === 2;
  // Server sled outer housing
  px(cx - 8, cy - 4, 16, 8, STEEL_DARK);
  px(cx - 7, cy - 4, 14, 2, STEEL_HI);
  px(cx - 7, cy - 2, 14, 5, NAVY_MID);
  // Drive bay handle grip (left edge)
  px(cx - 8, cy - 2, 2, 4, AMBER_MID);
  // Recessed louver slots
  px(cx - 4, cy - 1, 8, 1, NAVY_DARK);
  px(cx - 4, cy + 1, 8, 1, NAVY_DARK);
  // Pulsing status LED strip (right)
  px(cx + 5, cy - 2, 2, 2, lit ? WHITE_CORE : f === 1 ? AMBER_HI : CYAN_HI);
  px(cx + 5, cy + 1, 2, 1, lit ? AMBER_HI : CYAN_MID);
  // Glowing front barrier bar
  px(cx - 5, cy - 3, 10, 1, lit ? WHITE_CORE : CYAN_MID);
}

/** Cryptolocker Daemon Core (32x28, 3f) */
function drawSweepB(px: PixelWriter, f: number, cx: number, cy: number): void {
  const lit = f === 2;
  const bob = f === 1 ? -1 : 0;
  const y = cy + bob;
  // Side locking fins / heatsinks
  px(cx - 13, y - 5, 4, 10, STEEL_DARK);
  px(cx + 9, y - 5, 4, 10, STEEL_DARK);
  px(cx - 12, y - 3, 2, 6, lit ? AMBER_HI : ALERT_MID);
  px(cx + 10, y - 3, 2, 6, lit ? AMBER_HI : ALERT_MID);
  // Octagonal armored navy server core
  px(cx - 9, y - 9, 18, 18, NAVY_MID);
  px(cx - 10, y - 6, 20, 12, STEEL_MID);
  px(cx - 6, y - 10, 12, 20, STEEL_MID);
  px(cx - 7, y - 8, 14, 16, NAVY_DARK);
  // Corner amber lock bolts
  px(cx - 8, y - 7, 2, 2, AMBER_MID);
  px(cx + 6, y - 7, 2, 2, AMBER_MID);
  px(cx - 8, y + 5, 2, 2, AMBER_MID);
  px(cx + 6, y + 5, 2, 2, AMBER_MID);
  // Glowing amber padlock reticle center
  px(cx - 4, y - 5, 8, 3, lit ? WHITE_CORE : AMBER_HI);
  px(cx - 3, y - 4, 6, 2, NAVY_DARK);
  px(cx - 5, y - 2, 10, 7, lit ? WHITE_CORE : AMBER_MID);
  px(cx - 4, y - 1, 8, 5, lit ? AMBER_HI : ALERT_MID);
  px(cx - 1, y, 2, 3, NAVY_DARK);
  // Cyan encryption rim ticks
  px(cx - 1, y - 9, 2, 2, CYAN_HI);
  px(cx - 1, y + 7, 2, 2, CYAN_HI);
}

/** Cybernetic Ransomware Worm Head (36x20, 3f) */
function drawSweepC(px: PixelWriter, f: number, cx: number, cy: number): void {
  const lit = f === 2;
  const jawOpen = f === 1 ? 1 : 0;
  // Twin armored navy carapace plates
  px(cx - 13, cy - 6, 20, 12, NAVY_MID);
  px(cx - 11, cy - 7, 16, 3, STEEL_HI);
  px(cx - 12, cy - 4, 18, 8, STEEL_MID);
  // Rear spine collar links
  px(cx - 16, cy - 4, 4, 8, STEEL_DARK);
  px(cx - 15, cy - 2, 2, 4, AMBER_MID);
  // Glowing cyan spine trace
  px(cx - 11, cy - 1, 10, 2, lit ? WHITE_CORE : CYAN_HI);
  // Amber/crimson encryption eyes
  px(cx - 1, cy - 5, 4, 3, lit ? WHITE_CORE : ALERT_MID);
  px(cx, cy - 4, 2, 1, AMBER_HI);
  px(cx - 1, cy + 2, 4, 3, lit ? WHITE_CORE : ALERT_MID);
  px(cx, cy + 3, 2, 1, AMBER_HI);
  // Forehead visor slit
  px(cx + 3, cy - 3, 4, 6, NAVY_DARK);
  px(cx + 4, cy - 2, 2, 4, lit ? WHITE_CORE : AMBER_HI);
  // Twin cyan payload mandibles extending right
  px(cx + 7, cy - 7 - jawOpen, 7, 3, STEEL_HI);
  px(cx + 12, cy - 6 - jawOpen, 4, 2, lit ? WHITE_CORE : CYAN_HI);
  px(cx + 7, cy + 4 + jawOpen, 7, 3, STEEL_HI);
  px(cx + 12, cy + 4 + jawOpen, 4, 2, lit ? WHITE_CORE : CYAN_HI);
  // Inner payload emitter core
  px(cx + 8, cy - 1, 3, 2, lit ? WHITE_CORE : AMBER_HI);
}

/** Suspicious Alert Pod / Forensic Disk Image Cartridge (24x24, 4f) */
function drawBonusOrb(px: PixelWriter, f: number, cx: number, cy: number): void {
  const pulse = f === 2;
  const spinShift = f % 2;
  // 3.5" Forensic Disk Image Cartridge outer steel shell
  px(cx - 7, cy - 8, 14, 16, STEEL_DARK);
  px(cx - 6, cy - 7, 12, 14, NAVY_MID);
  // Top metallic shutter slider
  px(cx - 5, cy - 8, 9, 5, STEEL_HI);
  px(cx - 2 + spinShift, cy - 7, 3, 3, NAVY_DARK);
  // Gold write-protect tab corner
  px(cx + 4, cy + 5, 2, 2, pulse ? WHITE_CORE : AMBER_HI);
  // Label area with glowing forensic cyan/amber platter readout
  px(cx - 5, cy - 1, 10, 7, pulse ? AMBER_MID : STEEL_MID);
  px(cx - 4, cy, 8, 5, NAVY_DARK);
  // Inner disk read glint bar
  px(cx - 3, cy + 1, f === 1 ? 6 : 4, 1, pulse ? WHITE_CORE : CYAN_HI);
  px(cx - 3, cy + 3, 5, 1, f === 3 ? AMBER_HI : CYAN_MID);
}

/** Staged Dropper Node (28x28, 4f) */
function drawBossStage1(px: PixelWriter, f: number, cx: number, cy: number): void {
  const bob = f === 1 ? -1 : 0;
  const lit = f === 2;
  const y = cy + bob;
  // Compact armored payload canister
  px(cx - 7, y - 8, 14, 16, STEEL_DARK);
  px(cx - 8, y - 5, 16, 10, STEEL_MID);
  px(cx - 6, y - 7, 12, 14, NAVY_MID);
  // Top amber blinking beacon dome
  px(cx - 3, y - 11, 6, 3, lit ? WHITE_CORE : f === 1 ? AMBER_HI : AMBER_DARK);
  px(cx - 1, y - 10, 2, 1, WHITE_CORE);
  // Center warning stripe
  px(cx - 6, y - 2, 12, 5, NAVY_DARK);
  px(cx - 4, y - 1, 8, 3, lit ? WHITE_CORE : f === 3 ? ALERT_HI : AMBER_MID);
  px(cx - 2, y, 4, 1, lit ? AMBER_HI : CYAN_HI);
  // Lower thruster fins
  px(cx - 6, y + 8, 3, 3, STEEL_DARK);
  px(cx + 3, y + 8, 3, 3, STEEL_DARK);
  px(cx - 5, y + 10, 1, 1, CYAN_MID);
  px(cx + 4, y + 10, 1, 1, CYAN_MID);
}

/** Active Locker Payload (32x32, 4f) */
function drawBossStage2(px: PixelWriter, f: number, cx: number, cy: number): void {
  const lit = f === 2;
  const wingSpread = f === 1 ? 1 : 0;
  // Twin armored wings
  px(cx - 13 - wingSpread, cy - 6, 5, 12, STEEL_DARK);
  px(cx + 8 + wingSpread, cy - 6, 5, 12, STEEL_DARK);
  px(cx - 12 - wingSpread, cy - 4, 3, 8, lit ? AMBER_HI : CYAN_MID);
  px(cx + 9 + wingSpread, cy - 4, 3, 8, lit ? AMBER_HI : CYAN_MID);
  // Main payload hull
  px(cx - 9, cy - 10, 18, 20, STEEL_MID);
  px(cx - 7, cy - 8, 14, 16, NAVY_MID);
  px(cx - 6, cy - 10, 12, 2, STEEL_HI);
  // Corner rivets
  px(cx - 8, cy - 8, 2, 2, AMBER_MID);
  px(cx + 6, cy - 8, 2, 2, AMBER_MID);
  px(cx - 8, cy + 6, 2, 2, AMBER_MID);
  px(cx + 6, cy + 6, 2, 2, AMBER_MID);
  // Glowing amber-crimson padlock core
  px(cx - 4, cy - 6, 8, 4, lit ? WHITE_CORE : AMBER_HI);
  px(cx - 2, cy - 4, 4, 2, NAVY_DARK);
  px(cx - 5, cy - 2, 10, 8, ALERT_DARK);
  px(cx - 4, cy - 1, 8, 6, lit ? WHITE_CORE : f === 3 ? ALERT_HI : ALERT_MID);
  px(cx - 2, cy + 1, 4, 2, AMBER_HI);
}

/** WIPER CORE Field Boss (38x36, 4f) */
function drawBossStage3(px: PixelWriter, f: number, cx: number, cy: number): void {
  const lit = f === 2;
  const shift = f === 1 ? -1 : 0;
  const y = cy + shift;
  // Twin heavy cyan/amber emitter wings
  px(cx - 17, y - 9, 6, 18, STEEL_DARK);
  px(cx + 11, y - 9, 6, 18, STEEL_DARK);
  px(cx - 16, y - 7, 4, 14, lit ? WHITE_CORE : STEEL_MID);
  px(cx + 12, y - 7, 4, 14, lit ? WHITE_CORE : STEEL_MID);
  px(cx - 16, y - 3, 4, 6, lit ? AMBER_HI : CYAN_HI);
  px(cx + 12, y - 3, 4, 6, lit ? AMBER_HI : CYAN_HI);
  // Outer armored mainframe bezel
  px(cx - 12, y - 12, 24, 24, NAVY_DARK);
  px(cx - 11, y - 13, 22, 26, STEEL_MID);
  px(cx - 9, y - 11, 18, 22, NAVY_MID);
  // Top crown crest fins
  px(cx - 7, y - 15, 4, 3, AMBER_MID);
  px(cx + 3, y - 15, 4, 3, AMBER_MID);
  px(cx - 2, y - 16, 4, 4, lit ? WHITE_CORE : CYAN_HI);
  // Shielded amber rim corner armor
  px(cx - 11, y - 11, 4, 4, AMBER_MID);
  px(cx + 7, y - 11, 4, 4, AMBER_MID);
  px(cx - 11, y + 7, 4, 4, AMBER_MID);
  px(cx + 7, y + 7, 4, 4, AMBER_MID);
  // Central recessed reactor bay
  px(cx - 7, y - 7, 14, 14, NAVY_DARK);
  // Pulsing crimson wiper eye core
  px(cx - 5, y - 5, 10, 10, ALERT_DARK);
  px(cx - 4, y - 4, 8, 8, lit ? WHITE_CORE : f === 3 ? AMBER_HI : ALERT_MID);
  px(cx - 5, y - 1, 10, 2, lit ? WHITE_CORE : f === 1 ? CYAN_HI : AMBER_HI);
  px(cx - 1, y - 2, 2, 4, WHITE_CORE);
  // Bottom exhaust fins
  px(cx - 6, y + 12, 3, 3, STEEL_DARK);
  px(cx + 3, y + 12, 3, 3, STEEL_DARK);
  px(cx - 5, y + 14, 1, 2, CYAN_HI);
  px(cx + 4, y + 14, 1, 2, CYAN_HI);
}

/** Write-Blocker Pad (22x20, 3f) */
function drawKickbackA(px: PixelWriter, f: number, cx: number, cy: number): void {
  const lit = f === 2;
  // Hardware forensic bridge plate
  px(cx - 8, cy - 5, 16, 11, STEEL_DARK);
  px(cx - 7, cy - 4, 14, 9, NAVY_MID);
  px(cx - 7, cy - 5, 14, 2, STEEL_HI);
  // Shield / write-lock chevron emblem
  px(cx - 4, cy - 2, 8, 4, lit ? WHITE_CORE : CYAN_MID);
  px(cx - 2, cy - 1, 4, 2, NAVY_DARK);
  // Corner LEDs
  px(cx - 6, cy + 2, 2, 2, f === 1 ? AMBER_HI : CYAN_HI);
  px(cx + 4, cy + 2, 2, 2, lit ? WHITE_CORE : AMBER_MID);
}

/** Armed Recovery Piston (22x24, 3f) */
function drawKickbackB(px: PixelWriter, f: number, cx: number, cy: number): void {
  const lit = f === 2;
  const lift = f === 1 ? -1 : 0;
  // Lower spring-loaded housing
  px(cx - 7, cy + 3, 14, 6, STEEL_DARK);
  px(cx - 5, cy + 4, 10, 4, NAVY_MID);
  // Electromagnetic coil rings
  px(cx - 4, cy - 2 + lift, 8, 5, STEEL_MID);
  px(cx - 4, cy + lift, 8, 1, lit ? WHITE_CORE : CYAN_HI);
  px(cx - 4, cy + 2 + lift, 8, 1, CYAN_MID);
  // Amber chevron striker cap
  px(cx - 7, cy - 6 + lift, 14, 4, lit ? WHITE_CORE : AMBER_MID);
  px(cx - 4, cy - 9 + lift, 8, 3, lit ? WHITE_CORE : AMBER_HI);
  px(cx - 2, cy - 10 + lift, 4, 1, WHITE_CORE);
  // Base LEDs
  px(cx - 5, cy + 6, 2, 2, CYAN_HI);
  px(cx + 3, cy + 6, 2, 2, AMBER_HI);
}

export function getTable3SpriteSheet(id: Table3SpriteId): Table3SpriteSheet {
  const existing = sheetCache.get(id);
  if (existing) return existing;
  let sheet: Table3SpriteSheet;
  switch (id) {
    case 'scoutNode':
      sheet = bakeCustomSheet(id, 24, 24, 3, drawScoutNode);
      break;
    case 'capacitorNode':
      sheet = bakeCustomSheet(id, 26, 24, 3, drawCapacitorNode);
      break;
    case 'sweepA':
      sheet = bakeCustomSheet(id, 20, 14, 3, drawSweepA);
      break;
    case 'sweepB':
      sheet = bakeCustomSheet(id, 32, 28, 3, drawSweepB);
      break;
    case 'sweepC':
      sheet = bakeCustomSheet(id, 36, 20, 3, drawSweepC);
      break;
    case 'bonusOrb':
      sheet = bakeCustomSheet(id, 24, 24, 4, drawBonusOrb);
      break;
    case 'bossStage1':
      sheet = bakeCustomSheet(id, 28, 28, 4, drawBossStage1);
      break;
    case 'bossStage2':
      sheet = bakeCustomSheet(id, 32, 32, 4, drawBossStage2);
      break;
    case 'bossStage3':
      sheet = bakeCustomSheet(id, 38, 36, 4, drawBossStage3);
      break;
    case 'kickbackA':
      sheet = bakeCustomSheet(id, 22, 20, 3, drawKickbackA);
      break;
    case 'kickbackB':
      sheet = bakeCustomSheet(id, 22, 24, 3, drawKickbackB);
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
