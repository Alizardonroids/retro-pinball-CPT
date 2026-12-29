import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(scriptDir, '..');
const spritesDir = path.join(rootDir, 'src', 'assets', 'sprites');
const publicDir = path.join(rootDir, 'public');

// ---------------------------------------------------------------------------
// Minimal zero-dependency RGBA PNG encoder (IHDR + zlib IDAT + IEND)
// ---------------------------------------------------------------------------
const CRC_TABLE = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let k = 0; k < 8; k++) {
    c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  }
  CRC_TABLE[i] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePng(width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * (stride + 1);
    raw[rowStart] = 0; // filter type None
    Buffer.from(rgba.buffer, rgba.byteOffset + y * stride, stride).copy(raw, rowStart + 1);
  }
  const idat = zlib.deflateSync(raw, { level: 6 });
  return Buffer.concat([signature, pngChunk('IHDR', ihdr), pngChunk('IDAT', idat), pngChunk('IEND', Buffer.alloc(0))]);
}

// ---------------------------------------------------------------------------
// Compact 5x7 pixel bitmap font for readable cell labels
// ---------------------------------------------------------------------------
const FONT_5X7 = {
  ' ': [0, 0, 0, 0, 0, 0, 0],
  '-': [0, 0, 0, 31, 0, 0, 0],
  '/': [1, 2, 4, 8, 16, 0, 0],
  '.': [0, 0, 0, 0, 0, 12, 12],
  '0': [14, 17, 19, 21, 25, 17, 14],
  '1': [4, 12, 4, 4, 4, 4, 14],
  '2': [14, 17, 1, 6, 8, 16, 31],
  '3': [30, 1, 1, 14, 1, 1, 30],
  '4': [2, 6, 10, 18, 31, 2, 2],
  '5': [31, 16, 30, 1, 1, 17, 14],
  '6': [14, 16, 30, 17, 17, 17, 14],
  '7': [31, 1, 2, 4, 8, 8, 8],
  '8': [14, 17, 17, 14, 17, 17, 14],
  '9': [14, 17, 17, 15, 1, 2, 12],
  A: [14, 17, 17, 31, 17, 17, 17],
  B: [30, 17, 17, 30, 17, 17, 30],
  C: [14, 17, 16, 16, 16, 17, 14],
  D: [28, 18, 17, 17, 17, 18, 28],
  E: [31, 16, 16, 30, 16, 16, 31],
  F: [31, 16, 16, 30, 16, 16, 16],
  G: [14, 17, 16, 23, 17, 17, 15],
  H: [17, 17, 17, 31, 17, 17, 17],
  I: [14, 4, 4, 4, 4, 4, 14],
  J: [7, 2, 2, 2, 18, 18, 12],
  K: [17, 18, 20, 24, 20, 18, 17],
  L: [16, 16, 16, 16, 16, 16, 31],
  M: [17, 27, 21, 21, 17, 17, 17],
  N: [17, 25, 21, 19, 17, 17, 17],
  O: [14, 17, 17, 17, 17, 17, 14],
  P: [30, 17, 17, 30, 16, 16, 16],
  Q: [14, 17, 17, 17, 21, 18, 13],
  R: [30, 17, 17, 30, 20, 18, 17],
  S: [15, 16, 16, 14, 1, 1, 30],
  T: [31, 4, 4, 4, 4, 4, 4],
  U: [17, 17, 17, 17, 17, 17, 14],
  V: [17, 17, 17, 17, 17, 10, 4],
  W: [17, 17, 17, 21, 21, 27, 17],
  X: [17, 17, 10, 4, 10, 17, 17],
  Y: [17, 17, 10, 4, 4, 4, 4],
  Z: [31, 1, 2, 4, 8, 16, 31],
};

// ---------------------------------------------------------------------------
// Software rasterizer helpers
// ---------------------------------------------------------------------------
function hex(h, a = 255) {
  const s = h.replace('#', '');
  return [
    parseInt(s.slice(0, 2), 16),
    parseInt(s.slice(2, 4), 16),
    parseInt(s.slice(4, 6), 16),
    a,
  ];
}

function createCanvas(width, height) {
  const data = new Uint8Array(width * height * 4);

  function setPixel(x, y, color) {
    const ix = Math.round(x);
    const iy = Math.round(y);
    if (ix < 0 || iy < 0 || ix >= width || iy >= height) return;
    const idx = (iy * width + ix) * 4;
    const sa = color[3] / 255;
    if (sa >= 0.999) {
      data[idx] = color[0];
      data[idx + 1] = color[1];
      data[idx + 2] = color[2];
      data[idx + 3] = 255;
      return;
    }
    const da = data[idx + 3] / 255;
    const oa = sa + da * (1 - sa);
    if (oa <= 0) return;
    data[idx] = Math.round((color[0] * sa + data[idx] * da * (1 - sa)) / oa);
    data[idx + 1] = Math.round((color[1] * sa + data[idx + 1] * da * (1 - sa)) / oa);
    data[idx + 2] = Math.round((color[2] * sa + data[idx + 2] * da * (1 - sa)) / oa);
    data[idx + 3] = Math.round(oa * 255);
  }

  function fillRect(x, y, w, h, color) {
    const x0 = Math.max(0, Math.floor(x));
    const y0 = Math.max(0, Math.floor(y));
    const x1 = Math.min(width, Math.ceil(x + w));
    const y1 = Math.min(height, Math.ceil(y + h));
    for (let py = y0; py < y1; py++) {
      for (let px = x0; px < x1; px++) setPixel(px, py, color);
    }
  }

  function strokeRect(x, y, w, h, thickness, color) {
    fillRect(x, y, w, thickness, color);
    fillRect(x, y + h - thickness, w, thickness, color);
    fillRect(x, y, thickness, h, color);
    fillRect(x + w - thickness, y, thickness, h, color);
  }

  function fillCircle(cx, cy, r, color) {
    const r2 = r * r;
    const x0 = Math.max(0, Math.floor(cx - r));
    const y0 = Math.max(0, Math.floor(cy - r));
    const x1 = Math.min(width - 1, Math.ceil(cx + r));
    const y1 = Math.min(height - 1, Math.ceil(cy + r));
    for (let py = y0; py <= y1; py++) {
      for (let px = x0; px <= x1; px++) {
        const dx = px - cx;
        const dy = py - cy;
        if (dx * dx + dy * dy <= r2) setPixel(px, py, color);
      }
    }
  }

  function strokeCircle(cx, cy, r, thickness, color) {
    const ro2 = (r + thickness * 0.5) ** 2;
    const ri2 = Math.max(0, r - thickness * 0.5) ** 2;
    const x0 = Math.max(0, Math.floor(cx - r - thickness));
    const y0 = Math.max(0, Math.floor(cy - r - thickness));
    const x1 = Math.min(width - 1, Math.ceil(cx + r + thickness));
    const y1 = Math.min(height - 1, Math.ceil(cy + r + thickness));
    for (let py = y0; py <= y1; py++) {
      for (let px = x0; px <= x1; px++) {
        const d2 = (px - cx) ** 2 + (py - cy) ** 2;
        if (d2 <= ro2 && d2 >= ri2) setPixel(px, py, color);
      }
    }
  }

  function fillPolygon(pts, color) {
    let minY = height, maxY = 0;
    for (const [, y] of pts) {
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
    const y0 = Math.max(0, Math.floor(minY));
    const y1 = Math.min(height - 1, Math.ceil(maxY));
    for (let y = y0; y <= y1; y++) {
      const xs = [];
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        const [xi, yi] = pts[i];
        const [xj, yj] = pts[j];
        if ((yi > y) !== (yj > y)) {
          xs.push(((xj - xi) * (y - yi)) / (yj - yi) + xi);
        }
      }
      xs.sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        const sx = Math.max(0, Math.floor(xs[k]));
        const ex = Math.min(width - 1, Math.ceil(xs[k + 1]));
        for (let x = sx; x <= ex; x++) setPixel(x, y, color);
      }
    }
  }

  function fillRegularPoly(cx, cy, r, sides, rotRad, color) {
    const pts = [];
    for (let i = 0; i < sides; i++) {
      const a = rotRad + (i * Math.PI * 2) / sides;
      pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
    }
    fillPolygon(pts, color);
  }

  function drawLine(x0, y0, x1, y1, thickness, color) {
    const steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0)));
    const half = Math.max(0, Math.floor(thickness / 2));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const px = Math.round(x0 + (x1 - x0) * t);
      const py = Math.round(y0 + (y1 - y0) * t);
      fillRect(px - half, py - half, thickness, thickness, color);
    }
  }

  function drawText(text, cx, cy, scale, color) {
    const upper = String(text).toUpperCase();
    const charW = 6 * scale;
    const totalW = upper.length * charW - scale;
    let x = Math.round(cx - totalW / 2);
    const y = Math.round(cy - (7 * scale) / 2);
    for (const ch of upper) {
      const glyph = FONT_5X7[ch] ?? FONT_5X7[' '];
      for (let r = 0; r < 7; r++) {
        const bits = glyph[r];
        for (let c = 0; c < 5; c++) {
          if ((bits >> (4 - c)) & 1) {
            fillRect(x + c * scale, y + r * scale, scale, scale, color);
          }
        }
      }
      x += charW;
    }
  }

  return { width, height, data, setPixel, fillRect, strokeRect, fillCircle, strokeCircle, fillPolygon, fillRegularPoly, drawLine, drawText };
}

function writePng(outPath, canvas) {
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, encodePng(canvas.width, canvas.height, canvas.data));
  console.log(`wrote ${path.relative(rootDir, outPath)} (${canvas.width}x${canvas.height})`);
}

// ---------------------------------------------------------------------------
// 1. Generate 5 Compendium Sprite Atlases (128x128 cells, 7 columns)
// ---------------------------------------------------------------------------
const ATLAS_SPECS = [
  { file: 'table1-compendium-atlas.png', prefix: '1', count: 31, rows: 5, primary: '#3EC4D4', dark: '#102C42', light: '#B8F2FF' },
  { file: 'table2-compendium-atlas.png', prefix: '2', count: 23, rows: 4, primary: '#F2643B', dark: '#36130E', light: '#FFD4B3' },
  { file: 'table3-compendium-atlas.png', prefix: '3', count: 25, rows: 4, primary: '#F2C94C', dark: '#1A243B', light: '#FFF3BD' },
  { file: 'table4-compendium-atlas.png', prefix: '4', count: 30, rows: 5, primary: '#48C26A', dark: '#102D1C', light: '#C8F7D2' },
  { file: 'table5-compendium-atlas.png', prefix: '5', count: 32, rows: 5, primary: '#9BB0C9', dark: '#182230', light: '#E3ECF5' },
];

for (const spec of ATLAS_SPECS) {
  const cols = 7;
  const cell = 128;
  const canvas = createCanvas(cols * cell, spec.rows * cell);
  const bg = hex(spec.dark, 255);
  const primary = hex(spec.primary, 255);
  const light = hex(spec.light, 255);
  const outline = hex('#080C12', 255);
  const dim = hex('#FFFFFF', 70);

  for (let i = 0; i < spec.count; i++) {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const ox = col * cell;
    const oy = row * cell;
    const cx = ox + cell / 2;
    const cy = oy + cell / 2 - 4;
    const tier = i % 3;

    // Transparent cell background outside token badge so silhouettes stay crisp
    // Draw outer geometric token matching specimen index
    const sides = 3 + ((i + Number(spec.prefix)) % 5); // triangle..heptagon
    const radius = 38 + tier * 3;
    canvas.fillRegularPoly(cx, cy, radius + 4, sides, -Math.PI / 2, outline);
    canvas.fillRegularPoly(cx, cy, radius, sides, -Math.PI / 2, bg);
    canvas.fillRegularPoly(cx, cy, radius - 6, sides, -Math.PI / 2, primary);
    canvas.fillCircle(cx, cy, 18, bg);
    canvas.strokeCircle(cx, cy, 18, 3, light);
    if (tier >= 1) {
      canvas.strokeCircle(cx, cy, radius + 7, 2, light);
    }
    if (tier >= 2) {
      canvas.fillRect(cx - 28, cy - 2, 56, 4, light);
    }
    // Cell index label centered cleanly inside badge
    const label = `${spec.prefix}-${String(i + 1).padStart(2, '0')}`;
    canvas.drawText(label, cx, cy, 2, light);
    // Subtle corner alignment tick
    canvas.strokeRect(ox + 2, oy + 2, cell - 4, cell - 4, 1, dim);
  }
  writePng(path.join(spritesDir, spec.file), canvas);
}

// ---------------------------------------------------------------------------
// 2. Generate 4x2 Boss Sheets (1344x756 -> 336x378 cells) for Table 2 & Table 4
// ---------------------------------------------------------------------------
const BOSS_4X2_LABELS = ['IDLE A', 'IDLE B', 'CHARGE', 'ATTACK', 'HURT', 'STUN', 'GUARD', 'DOWN'];
const BOSS_4X2_ANCHORS = [
  [0.484, 0.578], [0.484, 0.578], [0.532, 0.583], [0.537, 0.601],
  [0.494, 0.580], [0.460, 0.562], [0.508, 0.585], [0.482, 0.590],
];

function generate4x2BossSheet(filename, titleTag, primaryHex, secondaryHex, darkHex, coreHex) {
  const cols = 4, rows = 2, cw = 336, ch = 378;
  const canvas = createCanvas(cols * cw, rows * ch);
  const primary = hex(primaryHex);
  const secondary = hex(secondaryHex);
  const dark = hex(darkHex);
  const core = hex(coreHex);
  const outline = hex('#080C12');
  const guide = hex('#FFFFFF', 55);

  for (let idx = 0; idx < 8; idx++) {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const ox = col * cw;
    const oy = row * ch;
    const [ax, ay] = BOSS_4X2_ANCHORS[idx];
    const cx = Math.round(ox + ax * cw);
    const cy = Math.round(oy + ay * ch);
    const bodyColor = idx === 4 ? hex('#FFF0B8') : idx === 6 ? hex('#6E859E') : primary;

    // Subtle frame corner marks
    canvas.strokeRect(ox + 6, oy + 6, cw - 12, ch - 12, 2, guide);

    // Shoulder / side emitter pods
    const podOffsetY = idx === 2 ? -18 : idx === 3 ? -8 : idx === 7 ? 24 : 0;
    const podW = idx === 6 ? 132 : 98;
    canvas.fillRegularPoly(cx - podW, cy + podOffsetY, 44, 6, Math.PI / 6, outline);
    canvas.fillRegularPoly(cx - podW, cy + podOffsetY, 38, 6, Math.PI / 6, secondary);
    canvas.fillRegularPoly(cx + podW, cy + podOffsetY, 44, 6, Math.PI / 6, outline);
    canvas.fillRegularPoly(cx + podW, cy + podOffsetY, 38, 6, Math.PI / 6, secondary);

    // Main geometric boss torso
    const squash = idx === 7 ? 0.78 : idx === 5 ? 0.92 : 1;
    const r = Math.round(104 * squash);
    canvas.fillRegularPoly(cx, cy, r + 10, 8, Math.PI / 8, outline);
    canvas.fillRegularPoly(cx, cy, r, 8, Math.PI / 8, bodyColor);
    canvas.fillRegularPoly(cx, cy, Math.round(r * 0.72), 8, Math.PI / 8, dark);

    // Center core / state indicator
    const coreR = idx === 2 || idx === 3 ? 42 : 30;
    canvas.fillCircle(cx, cy, coreR, idx === 3 ? core : secondary);
    canvas.strokeCircle(cx, cy, coreR + 8, 5, core);

    if (idx === 6) {
      // Shield crossbars in GUARD frame
      canvas.fillRect(cx - 72, cy - 10, 144, 20, core);
      canvas.fillRect(cx - 10, cy - 72, 20, 144, core);
    }

    canvas.drawText(`${titleTag}`, cx, oy + 46, 3, core);
    canvas.drawText(BOSS_4X2_LABELS[idx], cx, oy + ch - 46, 3, hex('#FFFFFF'));
  }
  writePng(path.join(spritesDir, filename), canvas);
}

generate4x2BossSheet('table2-boss-sheet.png', 'BOSS 02', '#E85332', '#FFB84D', '#2D100C', '#FFF0A8');
generate4x2BossSheet('table4-boss-sheet.png', 'BOSS 04', '#48C26A', '#F2C94C', '#0E2918', '#EBFFD6');

// ---------------------------------------------------------------------------
// 3. Generate 3x4 Boss Sheet (1200x1600 -> 400x400 cells) for Table 5
// ---------------------------------------------------------------------------
{
  const cols = 3, rows = 4, cw = 400, ch = 400;
  const canvas = createCanvas(cols * cw, rows * ch);
  const labels = [
    'COIL 0', 'COIL 1', 'COIL 2',
    'ATTACK', 'STUN', 'DASH',
    'GLIDE 0', 'GLIDE 1', 'GLIDE 2',
    'TURN', 'G-ATK', 'G-STUN',
  ];
  const primary = hex('#9BB0C9');
  const dark = hex('#1B2533');
  const accent = hex('#72D9E6');
  const amber = hex('#F0A848');
  const outline = hex('#080C12');
  const guide = hex('#FFFFFF', 55);

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const idx = r * cols + c;
      const ox = c * cw;
      const oy = r * ch;
      const cx = ox + Math.round(cw * 0.39);
      const cy = oy + Math.round(ch * 0.50);
      canvas.strokeRect(ox + 6, oy + 6, cw - 12, ch - 12, 2, guide);

      // Trailing articulated chassis segments
      const isGlide = r >= 2;
      const segs = isGlide ? 3 : 2;
      for (let s = segs; s >= 1; s--) {
        const sx = cx + s * (isGlide ? 64 : 46);
        const sy = cy + Math.round(Math.sin(s * 1.4 + c) * (isGlide ? 22 : 16));
        const sr = 58 - s * 8;
        canvas.fillRegularPoly(sx, sy, sr + 8, 6, 0, outline);
        canvas.fillRegularPoly(sx, sy, sr, 6, 0, dark);
        canvas.fillRegularPoly(sx, sy, sr - 10, 6, 0, primary);
      }

      // Head core segment (faces left natively, matching Table5BossSprite flip math)
      const headColor = idx === 4 || idx === 11 ? amber : primary;
      canvas.fillRegularPoly(cx, cy, 86, 6, Math.PI / 6, outline);
      canvas.fillRegularPoly(cx, cy, 76, 6, Math.PI / 6, headColor);
      canvas.fillRegularPoly(cx, cy, 52, 6, Math.PI / 6, dark);
      // Glowing cyan optic node
      canvas.fillCircle(cx - 24, cy - 10, 14, idx === 3 || idx === 10 ? amber : accent);
      canvas.strokeCircle(cx - 24, cy - 10, 20, 4, hex('#E6FAFF'));

      canvas.drawText('BOSS 05', ox + cw / 2, oy + 44, 3, accent);
      canvas.drawText(labels[idx], ox + cw / 2, oy + ch - 44, 3, hex('#FFFFFF'));
    }
  }
  writePng(path.join(spritesDir, 'table5-boss-sheet.png'), canvas);
}

// ---------------------------------------------------------------------------
// 4. Generate Table 5 Plunger (512x144) & Spinner (516x48) Prop Strips
// ---------------------------------------------------------------------------
{
  const plunger = createCanvas(512, 144);
  const dark = hex('#182230');
  const steel = hex('#9BB0C9');
  const accent = hex('#72D9E6');
  const amber = hex('#F0A848');
  const outline = hex('#080C12');
  // 8 frames across 512px (64x144 each; body in y=98..141, beam emitter slice above y=98)
  for (let f = 0; f < 8; f++) {
    const ox = f * 64;
    const cx = ox + 32;
    const lift = f === 6 ? -10 : 0;
    const bodyTop = 100 + lift;
    if (f >= 1 && f <= 4) {
      const beamTop = Math.max(8, 92 - f * 20);
      plunger.fillRect(cx - 9, beamTop, 18, 98 - beamTop, accent);
      plunger.fillRect(cx - 4, beamTop, 8, 98 - beamTop, hex('#E6FAFF'));
    }
    plunger.fillRect(cx - 20, bodyTop, 40, 41, outline);
    plunger.fillRect(cx - 17, bodyTop + 3, 34, 35, steel);
    plunger.fillRect(cx - 11, bodyTop + 10, 22, 12, dark);
    plunger.fillRect(cx - 6, bodyTop + 13, 12, 6, f >= 2 && f <= 5 ? amber : accent);
    plunger.drawText(`P${f}`, cx, bodyTop + 30, 1, hex('#FFFFFF'));
  }
  writePng(path.join(spritesDir, 'table5-plunger-prop.png'), plunger);

  const spinner = createCanvas(516, 48);
  const frames = 6;
  const fw = 86;
  for (let f = 0; f < frames; f++) {
    const ox = f * fw;
    const cx = ox + fw / 2;
    const scaleH = Math.max(6, Math.round(36 * Math.abs(Math.cos((f / frames) * Math.PI))));
    spinner.fillRect(cx - 32, 24 - scaleH / 2 - 2, 64, scaleH + 4, outline);
    spinner.fillRect(cx - 29, 24 - scaleH / 2, 58, scaleH, f % 2 === 0 ? steel : accent);
    if (scaleH >= 18) {
      spinner.fillRect(cx - 16, 22, 32, 4, dark);
    }
  }
  writePng(path.join(spritesDir, 'table5-spinner-prop.png'), spinner);
}

// ---------------------------------------------------------------------------
// 5. Generate PWA Icons & public/icon.svg (geometric retro pinball emblem)
// ---------------------------------------------------------------------------
function drawAppIcon(size, maskable = false) {
  const canvas = createCanvas(size, size);
  const bg = hex('#0B111D');
  const ring = hex('#1E3557');
  const gold = hex('#F2C94C');
  const cyan = hex('#3EC4D4');
  const slate = hex('#9BB0C9');
  const white = hex('#EDEAE0');
  const cx = size / 2;
  const cy = size / 2;
  const scale = maskable ? 0.72 : 0.88;
  const r = size * 0.42 * scale;

  canvas.fillRect(0, 0, size, size, bg);
  canvas.strokeCircle(cx, cy, r * 1.12, Math.max(3, Math.round(size * 0.03)), gold);
  canvas.fillCircle(cx, cy, r, ring);

  // Two angled flippers
  const fy = cy + r * 0.42;
  canvas.drawLine(cx - r * 0.56, fy - r * 0.18, cx - r * 0.10, fy + r * 0.14, Math.max(4, Math.round(size * 0.055)), white);
  canvas.drawLine(cx + r * 0.56, fy - r * 0.18, cx + r * 0.10, fy + r * 0.14, Math.max(4, Math.round(size * 0.055)), white);

  // Geometric steel pinball above flippers
  const by = cy - r * 0.16;
  canvas.fillCircle(cx, by, r * 0.34, slate);
  canvas.strokeCircle(cx, by, r * 0.34, Math.max(2, Math.round(size * 0.02)), cyan);
  canvas.fillCircle(cx - r * 0.11, by - r * 0.11, r * 0.09, white);

  // Side accent bumpers
  canvas.fillCircle(cx - r * 0.46, cy - r * 0.36, r * 0.11, cyan);
  canvas.fillCircle(cx + r * 0.46, cy - r * 0.36, r * 0.11, gold);

  return canvas;
}

writePng(path.join(publicDir, 'apple-touch-icon.png'), drawAppIcon(180, false));
writePng(path.join(publicDir, 'icon-192.png'), drawAppIcon(192, false));
writePng(path.join(publicDir, 'icon-512.png'), drawAppIcon(512, false));
writePng(path.join(publicDir, 'icon-maskable-512.png'), drawAppIcon(512, true));

const iconSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <defs>
    <radialGradient id="bg" cx="50%" cy="35%" r="70%">
      <stop offset="0%" stop-color="#1E3557" />
      <stop offset="100%" stop-color="#0B111D" />
    </radialGradient>
  </defs>
  <rect width="512" height="512" rx="96" fill="url(#bg)" />
  <circle cx="256" cy="256" r="204" fill="none" stroke="#F2C94C" stroke-width="14" opacity="0.92" />
  <circle cx="256" cy="256" r="180" fill="#132238" />
  <circle cx="170" cy="176" r="24" fill="#3EC4D4" />
  <circle cx="342" cy="176" r="24" fill="#F2C94C" />
  <circle cx="256" cy="218" r="64" fill="#9BB0C9" stroke="#3EC4D4" stroke-width="10" />
  <circle cx="234" cy="196" r="16" fill="#EDEAE0" opacity="0.85" />
  <line x1="142" y1="312" x2="234" y2="366" stroke="#EDEAE0" stroke-width="26" stroke-linecap="round" />
  <line x1="370" y1="312" x2="278" y2="366" stroke="#EDEAE0" stroke-width="26" stroke-linecap="round" />
</svg>
`;
fs.writeFileSync(path.join(publicDir, 'icon.svg'), iconSvg, 'utf8');
console.log('wrote public/icon.svg');
