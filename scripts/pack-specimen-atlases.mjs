import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(scriptDir, '..');
const spritesDir = path.join(rootDir, 'src', 'assets', 'sprites');
const defaultSheetsDir = path.join(
  'C:\\Users\\Nasser\\.gemini\\antigravity\\brain\\304e845a-347c-4aaf-9993-5aac8d2e5fb1\\scratch\\specimen-sheets',
);
const sheetsDir = process.argv[2] ? path.resolve(process.argv[2]) : defaultSheetsDir;

// ---------------------------------------------------------------------------
// Zero-dependency PNG decoder/encoder (8-bit RGB/RGBA, filters 0..4)
// ---------------------------------------------------------------------------
const CRC_TABLE = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  CRC_TABLE[i] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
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
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0;
    Buffer.from(rgba.buffer, rgba.byteOffset + y * stride, stride).copy(raw, y * (stride + 1) + 1);
  }
  const idat = zlib.deflateSync(raw, { level: 6 });
  return Buffer.concat([sig, pngChunk('IHDR', ihdr), pngChunk('IDAT', idat), pngChunk('IEND', Buffer.alloc(0))]);
}

function paethPredictor(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

function decodePng(filePath) {
  const buf = fs.readFileSync(filePath);
  const sig = [137, 80, 78, 71, 13, 10, 26, 10];
  for (let i = 0; i < 8; i++) {
    if (buf[i] !== sig[i]) throw new Error(`Invalid PNG signature: ${filePath}`);
  }
  let offset = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  const idatParts = [];
  while (offset < buf.length) {
    const length = buf.readUInt32BE(offset);
    const type = buf.toString('ascii', offset + 4, offset + 8);
    const data = buf.subarray(offset + 8, offset + 8 + length);
    offset += 12 + length;
    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      bitDepth = data[8];
      colorType = data[9];
      if (bitDepth !== 8 || (colorType !== 6 && colorType !== 2)) {
        throw new Error(`Unsupported PNG format (${bitDepth}-bit, colorType=${colorType}): ${filePath}`);
      }
    } else if (type === 'IDAT') {
      idatParts.push(data);
    } else if (type === 'IEND') {
      break;
    }
  }
  const bpp = colorType === 6 ? 4 : 3;
  const stride = width * bpp;
  const inflated = zlib.inflateSync(Buffer.concat(idatParts));
  const recon = new Uint8Array(width * height * bpp);
  for (let y = 0; y < height; y++) {
    const rowStart = y * (stride + 1);
    const filter = inflated[rowStart];
    const outStart = y * stride;
    for (let x = 0; x < stride; x++) {
      const raw = inflated[rowStart + 1 + x];
      const a = x >= bpp ? recon[outStart + x - bpp] : 0;
      const b = y > 0 ? recon[outStart - stride + x] : 0;
      const c = y > 0 && x >= bpp ? recon[outStart - stride + x - bpp] : 0;
      let val = raw;
      if (filter === 1) val = (raw + a) & 0xff;
      else if (filter === 2) val = (raw + b) & 0xff;
      else if (filter === 3) val = (raw + ((a + b) >> 1)) & 0xff;
      else if (filter === 4) val = (raw + paethPredictor(a, b, c)) & 0xff;
      recon[outStart + x] = val;
    }
  }
  const rgba = new Uint8Array(width * height * 4);
  if (bpp === 4) {
    rgba.set(recon);
  } else {
    for (let i = 0, j = 0; i < recon.length; i += 3, j += 4) {
      rgba[j] = recon[i];
      rgba[j + 1] = recon[i + 1];
      rgba[j + 2] = recon[i + 2];
      rgba[j + 3] = 255;
    }
  }
  return { width, height, rgba };
}

// ---------------------------------------------------------------------------
// JPEG-safe #FF00FF Magenta Chroma Keying + Fringe Despill + Tight Pack
// ---------------------------------------------------------------------------
function isMagentaBg(r, g, b) {
  if (r >= 175 && b >= 175 && g <= 115 && (r - g) >= 95 && (b - g) >= 95) return true;
  const dr = r - 255;
  const dg = g;
  const db = b - 255;
  return g < 120 && (dr * dr + dg * dg + db * db) <= 95 * 95;
}

function keyOutMagentaCell(srcRgba, srcW, sx, sy, cw, ch) {
  const out = new Uint8Array(cw * ch * 4);
  for (let y = 0; y < ch; y++) {
    for (let x = 0; x < cw; x++) {
      const si = ((sy + y) * srcW + (sx + x)) * 4;
      const di = (y * cw + x) * 4;
      out[di] = srcRgba[si];
      out[di + 1] = srcRgba[si + 1];
      out[di + 2] = srcRgba[si + 2];
      out[di + 3] = srcRgba[si + 3];
    }
  }

  // Border-seeded flood fill removes contiguous outer magenta background only
  const visited = new Uint8Array(cw * ch);
  const queue = new Int32Array(cw * ch);
  let head = 0;
  let tail = 0;

  const trySeed = (x, y) => {
    const p = y * cw + x;
    if (visited[p]) return;
    const di = p * 4;
    if (out[di + 3] === 0 || isMagentaBg(out[di], out[di + 1], out[di + 2])) {
      visited[p] = 1;
      queue[tail++] = p;
    }
  };

  for (let x = 0; x < cw; x++) {
    trySeed(x, 0);
    trySeed(x, ch - 1);
  }
  for (let y = 0; y < ch; y++) {
    trySeed(0, y);
    trySeed(cw - 1, y);
  }

  while (head < tail) {
    const p = queue[head++];
    out[p * 4 + 3] = 0;
    const x = p % cw;
    const y = (p - x) / cw;
    if (x > 0) trySeed(x - 1, y);
    if (x < cw - 1) trySeed(x + 1, y);
    if (y > 0) trySeed(x, y - 1);
    if (y < ch - 1) trySeed(x, y + 1);
  }

  // Also clear large trapped interior magenta pockets (e.g. between spider legs / rings)
  for (let p = 0; p < cw * ch; p++) {
    const di = p * 4;
    if (out[di + 3] === 0) continue;
    const r = out[di];
    const g = out[di + 1];
    const b = out[di + 2];
    if (r >= 210 && b >= 210 && g <= 65 && (r - g) >= 165 && (b - g) >= 165) {
      out[di + 3] = 0;
    }
  }

  // 2-pass boundary despill/alpha-cleanup for JPEG magenta ringing
  for (let pass = 0; pass < 2; pass++) {
    const toClear = [];
    for (let y = 0; y < ch; y++) {
      for (let x = 0; x < cw; x++) {
        const p = y * cw + x;
        const di = p * 4;
        if (out[di + 3] === 0) continue;
        let touchesTrans = false;
        if (x > 0 && out[(p - 1) * 4 + 3] === 0) touchesTrans = true;
        else if (x < cw - 1 && out[(p + 1) * 4 + 3] === 0) touchesTrans = true;
        else if (y > 0 && out[(p - cw) * 4 + 3] === 0) touchesTrans = true;
        else if (y < ch - 1 && out[(p + cw) * 4 + 3] === 0) touchesTrans = true;
        if (!touchesTrans) continue;

        const r = out[di];
        const g = out[di + 1];
        const b = out[di + 2];
        const magExcess = Math.min(r, b) - g;
        if (magExcess >= 48 && g <= 130) {
          toClear.push(p);
        } else if (magExcess >= 22) {
          // Neutralize subtle magenta fringe toward luminance/green
          const cap = Math.min(r, b, g + 16);
          out[di] = Math.min(r, cap);
          out[di + 2] = Math.min(b, cap);
        }
      }
    }
    for (const p of toClear) {
      out[p * 4 + 3] = 0;
    }
  }

  return out;
}

function packCellTo128(cellRgba, cw, ch, targetMax = 112, cellSize = 128) {
  let minX = cw;
  let minY = ch;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < ch; y++) {
    for (let x = 0; x < cw; x++) {
      if (cellRgba[(y * cw + x) * 4 + 3] >= 32) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < minX || maxY < minY) {
    return { rgba: new Uint8Array(cellSize * cellSize * 4), coverage: 0, empty: true };
  }
  const bw = maxX - minX + 1;
  const bh = maxY - minY + 1;
  const scale = Math.min(targetMax / bw, targetMax / bh);
  const dw = Math.max(1, Math.round(bw * scale));
  const dh = Math.max(1, Math.round(bh * scale));
  const offX = Math.floor((cellSize - dw) / 2);
  const offY = Math.floor((cellSize - dh) / 2);

  const dst = new Uint8Array(cellSize * cellSize * 4);
  let opaqueCount = 0;

  // Box-average downscale preserving sharp pixel art edges
  for (let dy = 0; dy < dh; dy++) {
    const sy0 = minY + (dy / dh) * bh;
    const sy1 = minY + ((dy + 1) / dh) * bh;
    const iy0 = Math.max(minY, Math.floor(sy0));
    const iy1 = Math.min(maxY, Math.ceil(sy1) - 1);
    for (let dx = 0; dx < dw; dx++) {
      const sx0 = minX + (dx / dw) * bw;
      const sx1 = minX + ((dx + 1) / dw) * bw;
      const ix0 = Math.max(minX, Math.floor(sx0));
      const ix1 = Math.min(maxX, Math.ceil(sx1) - 1);

      let sumR = 0;
      let sumG = 0;
      let sumB = 0;
      let sumA = 0;
      let count = 0;
      for (let sy = iy0; sy <= iy1; sy++) {
        for (let sx = ix0; sx <= ix1; sx++) {
          const si = (sy * cw + sx) * 4;
          const a = cellRgba[si + 3];
          sumA += a;
          if (a > 0) {
            sumR += cellRgba[si] * a;
            sumG += cellRgba[si + 1] * a;
            sumB += cellRgba[si + 2] * a;
          }
          count++;
        }
      }
      const avgA = count > 0 ? sumA / count : 0;
      const di = ((offY + dy) * cellSize + (offX + dx)) * 4;
      if (avgA >= 120 && sumA > 0) {
        dst[di] = Math.round(sumR / sumA);
        dst[di + 1] = Math.round(sumG / sumA);
        dst[di + 2] = Math.round(sumB / sumA);
        dst[di + 3] = 255;
        opaqueCount++;
      }
    }
  }

  return {
    rgba: dst,
    coverage: opaqueCount / (cellSize * cellSize),
    empty: opaqueCount === 0,
  };
}

// ---------------------------------------------------------------------------
// Atlas packing definitions (supports incremental packing if some sheets missing)
// ---------------------------------------------------------------------------
const ATLAS_COLS = 7;
const CELL_SIZE = 128;

const TABLES = [
  {
    id: 'table1',
    file: 'table1-compendium-atlas.png',
    width: 896,
    height: 640,
    totalSprites: 31,
    sheets: [
      { file: 't1_sheet1.png', startIdx: 0, count: 8 },
      { file: 't1_sheet2.png', startIdx: 8, count: 8 },
      { file: 't1_sheet3.png', startIdx: 16, count: 8 },
      { file: 't1_sheet4.png', startIdx: 24, count: 7 },
    ],
  },
  {
    id: 'table2',
    file: 'table2-compendium-atlas.png',
    width: 896,
    height: 512,
    totalSprites: 23,
    sheets: [
      { file: 't2_sheet1.png', startIdx: 0, count: 8 },
      { file: 't2_sheet2.png', startIdx: 8, count: 8 },
      { file: 't2_sheet3.png', startIdx: 16, count: 7 },
    ],
  },
  {
    id: 'table3',
    file: 'table3-compendium-atlas.png',
    width: 896,
    height: 512,
    totalSprites: 25,
    sheets: [
      { file: 't3_sheet1.png', startIdx: 0, count: 8 },
      { file: 't3_sheet2.png', startIdx: 8, count: 8 },
      { file: 't3_sheet3.png', startIdx: 16, count: 8 },
      { file: 't3_sheet4.png', startIdx: 24, count: 1 },
    ],
  },
  {
    id: 'table4',
    file: 'table4-compendium-atlas.png',
    width: 896,
    height: 640,
    totalSprites: 30,
    sheets: [
      { file: 't4_sheet1.png', startIdx: 0, count: 8 },
      { file: 't4_sheet2.png', startIdx: 8, count: 8 },
      { file: 't4_sheet3.png', startIdx: 16, count: 8 },
      { file: 't4_sheet4.png', startIdx: 24, count: 6 },
    ],
  },
  {
    id: 'table5',
    file: 'table5-compendium-atlas.png',
    width: 896,
    height: 640,
    totalSprites: 32,
    sheets: [
      { file: 't5_sheet1.png', startIdx: 0, count: 8 },
      { file: 't5_sheet2.png', startIdx: 8, count: 8 },
      { file: 't5_sheet3.png', startIdx: 16, count: 8 },
      { file: 't5_sheet4.png', startIdx: 24, count: 8 },
    ],
  },
];

let totalPacked = 0;
let totalMissing = 0;

for (const tbl of TABLES) {
  const outPath = path.join(spritesDir, tbl.file);
  const existing = fs.existsSync(outPath) ? decodePng(outPath) : null;
  const atlas = new Uint8Array(tbl.width * tbl.height * 4);
  if (existing && existing.width === tbl.width && existing.height === tbl.height) {
    atlas.set(existing.rgba);
  }

  let tablePacked = 0;
  let tableSkipped = 0;

  for (const sheet of tbl.sheets) {
    const sheetPath = path.join(sheetsDir, sheet.file);
    if (!fs.existsSync(sheetPath)) {
      tableSkipped += sheet.count;
      totalMissing += sheet.count;
      continue;
    }

    const src = decodePng(sheetPath);
    const cols = sheet.count === 1 && Math.abs(src.width - src.height) < 120 ? 1 : 4;
    const rows = cols === 1 ? 1 : 2;
    const cellW = Math.floor(src.width / cols);
    const cellH = Math.floor(src.height / rows);

    for (let i = 0; i < sheet.count; i++) {
      const sc = i % cols;
      const sr = Math.floor(i / cols);
      const inset = 4;
      const keyed = keyOutMagentaCell(
        src.rgba,
        src.width,
        sc * cellW + inset,
        sr * cellH + inset,
        cellW - inset * 2,
        cellH - inset * 2,
      );
      const packed = packCellTo128(keyed, cellW - inset * 2, cellH - inset * 2, 112, CELL_SIZE);
      if (packed.empty || packed.coverage > 0.95) {
        throw new Error(
          `Bad keying/coverage for ${tbl.id} #${sheet.startIdx + i + 1} (${sheet.file} cell ${i}): coverage=${(packed.coverage * 100).toFixed(1)}%`,
        );
      }

      const atlasIdx = sheet.startIdx + i;
      const ac = atlasIdx % ATLAS_COLS;
      const ar = Math.floor(atlasIdx / ATLAS_COLS);
      const ox = ac * CELL_SIZE;
      const oy = ar * CELL_SIZE;

      for (let y = 0; y < CELL_SIZE; y++) {
        for (let x = 0; x < CELL_SIZE; x++) {
          const si = (y * CELL_SIZE + x) * 4;
          const di = ((oy + y) * tbl.width + (ox + x)) * 4;
          atlas[di] = packed.rgba[si];
          atlas[di + 1] = packed.rgba[si + 1];
          atlas[di + 2] = packed.rgba[si + 2];
          atlas[di + 3] = packed.rgba[si + 3];
        }
      }
      tablePacked++;
      totalPacked++;
      console.log(
        `  packed ${tbl.id}_${String(atlasIdx + 1).padStart(2, '0')} <- ${sheet.file}[${i}] (${(packed.coverage * 100).toFixed(1)}% cov)`,
      );
    }
  }

  if (tablePacked > 0) {
    fs.writeFileSync(outPath, encodePng(tbl.width, tbl.height, atlas));
    console.log(
      `wrote ${path.relative(rootDir, outPath)} (${tbl.width}x${tbl.height}) — ${tablePacked} packed, ${tableSkipped} kept existing`,
    );
  } else {
    console.log(`skipped ${path.relative(rootDir, outPath)} — no new sheets found`);
  }
}

console.log(`Done: ${totalPacked} sprites packed, ${totalMissing} awaiting sheets.`);
