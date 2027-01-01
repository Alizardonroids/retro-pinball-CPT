import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(scriptDir, '..');
const publicDir = path.join(rootDir, 'public');

const defaultMasterPath = path.join(
  'C:\\Users\\Nasser\\.gemini\\antigravity\\brain\\304e845a-347c-4aaf-9993-5aac8d2e5fb1\\scratch\\app-icon-master.png',
);
const masterPath = process.argv[2] ? path.resolve(process.argv[2]) : defaultMasterPath;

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
  const idat = zlib.deflateSync(raw, { level: 9 });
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
  if (colorType === 6) {
    rgba.set(recon);
  } else {
    for (let i = 0; i < width * height; i++) {
      rgba[i * 4] = recon[i * 3];
      rgba[i * 4 + 1] = recon[i * 3 + 1];
      rgba[i * 4 + 2] = recon[i * 3 + 2];
      rgba[i * 4 + 3] = 255;
    }
  }
  return { width, height, rgba };
}

// ---------------------------------------------------------------------------
// High-quality area-average (box-weighted) opaque downsampler
// ---------------------------------------------------------------------------
function downsampleOpaque(src, dstW, dstH) {
  const { width: srcW, height: srcH, rgba: srcRgba } = src;
  const out = new Uint8Array(dstW * dstH * 4);
  const scaleX = srcW / dstW;
  const scaleY = srcH / dstH;

  for (let dy = 0; dy < dstH; dy++) {
    const sy0 = dy * scaleY;
    const sy1 = (dy + 1) * scaleY;
    const yStart = Math.max(0, Math.floor(sy0));
    const yEnd = Math.min(srcH, Math.ceil(sy1));

    for (let dx = 0; dx < dstW; dx++) {
      const sx0 = dx * scaleX;
      const sx1 = (dx + 1) * scaleX;
      const xStart = Math.max(0, Math.floor(sx0));
      const xEnd = Math.min(srcW, Math.ceil(sx1));

      let r = 0;
      let g = 0;
      let b = 0;
      let wSum = 0;

      for (let sy = yStart; sy < yEnd; sy++) {
        const wy = Math.min(sy + 1, sy1) - Math.max(sy, sy0);
        if (wy <= 0) continue;
        const rowOffset = sy * srcW * 4;
        for (let sx = xStart; sx < xEnd; sx++) {
          const wx = Math.min(sx + 1, sx1) - Math.max(sx, sx0);
          if (wx <= 0) continue;
          const w = wx * wy;
          const idx = rowOffset + sx * 4;
          r += srcRgba[idx] * w;
          g += srcRgba[idx + 1] * w;
          b += srcRgba[idx + 2] * w;
          wSum += w;
        }
      }

      const oIdx = (dy * dstW + dx) * 4;
      out[oIdx] = Math.min(255, Math.max(0, Math.round(r / wSum)));
      out[oIdx + 1] = Math.min(255, Math.max(0, Math.round(g / wSum)));
      out[oIdx + 2] = Math.min(255, Math.max(0, Math.round(b / wSum)));
      out[oIdx + 3] = 255;
    }
  }
  return { width: dstW, height: dstH, rgba: out };
}

function sampleMedianBorderColor(img, band = 12) {
  const rs = [];
  const gs = [];
  const bs = [];
  for (let y = 0; y < img.height; y++) {
    for (let x = 0; x < img.width; x++) {
      if (x >= band && x < img.width - band && y >= band && y < img.height - band) continue;
      const i = (y * img.width + x) * 4;
      rs.push(img.rgba[i]);
      gs.push(img.rgba[i + 1]);
      bs.push(img.rgba[i + 2]);
    }
  }
  rs.sort((a, b) => a - b);
  gs.sort((a, b) => a - b);
  bs.sort((a, b) => a - b);
  const mid = Math.floor(rs.length / 2);
  return [rs[mid], gs[mid], bs[mid]];
}

/**
 * Generates a 512x512 maskable safe-zone icon by scaling the master square
 * into a centered tile (420x420) over the seamless sampled dark-navy base
 * color and gently feathering the outer 18px of the tile so Android
 * circle/squircle masks never clip the emblem or show mirrored bezel edges
 * or rectangular seams.
 */
function buildMaskable512(master, innerSize = 420) {
  const size = 512;
  const pad = Math.floor((size - innerSize) / 2);
  const feather = 18;
  const tile = downsampleOpaque(master, innerSize, innerSize);
  const [baseR, baseG, baseB] = sampleMedianBorderColor(tile, 10);
  const out = new Uint8Array(size * size * 4);

  for (let y = 0; y < size; y++) {
    const ty = y - pad;
    for (let x = 0; x < size; x++) {
      const tx = x - pad;
      const dstIdx = (y * size + x) * 4;

      if (tx < 0 || tx >= innerSize || ty < 0 || ty >= innerSize) {
        out[dstIdx] = baseR;
        out[dstIdx + 1] = baseG;
        out[dstIdx + 2] = baseB;
        out[dstIdx + 3] = 255;
        continue;
      }

      const srcIdx = (ty * innerSize + tx) * 4;
      const sr = tile.rgba[srcIdx];
      const sg = tile.rgba[srcIdx + 1];
      const sb = tile.rgba[srcIdx + 2];

      const edgeDist = Math.min(tx, innerSize - 1 - tx, ty, innerSize - 1 - ty);
      if (edgeDist < feather) {
        // Blend only dark background pixels cleanly; keep bright bezel metal crisp if ever touched
        const lum = sr * 0.299 + sg * 0.587 + sb * 0.114;
        if (lum < 48) {
          const t = edgeDist / feather;
          const smooth = t * t * (3 - 2 * t);
          out[dstIdx] = Math.round(baseR * (1 - smooth) + sr * smooth);
          out[dstIdx + 1] = Math.round(baseG * (1 - smooth) + sg * smooth);
          out[dstIdx + 2] = Math.round(baseB * (1 - smooth) + sb * smooth);
          out[dstIdx + 3] = 255;
          continue;
        }
      }

      out[dstIdx] = sr;
      out[dstIdx + 1] = sg;
      out[dstIdx + 2] = sb;
      out[dstIdx + 3] = 255;
    }
  }
  return { width: size, height: size, rgba: out };
}

function writeIcon(relName, img) {
  const outPath = path.join(publicDir, relName);
  fs.writeFileSync(outPath, encodePng(img.width, img.height, img.rgba));
  const sizeBytes = fs.statSync(outPath).size;
  console.log(`Wrote public/${relName} (${img.width}x${img.height}, ${sizeBytes} bytes)`);
}

function main() {
  if (!fs.existsSync(masterPath)) {
    throw new Error(`Master PNG not found: ${masterPath}`);
  }
  const master = decodePng(masterPath);
  if (master.width !== master.height) {
    throw new Error(`Master icon must be square, got ${master.width}x${master.height}`);
  }
  console.log(`Loaded master icon: ${masterPath} (${master.width}x${master.height})`);

  writeIcon('icon-512.png', downsampleOpaque(master, 512, 512));
  writeIcon('icon-192.png', downsampleOpaque(master, 192, 192));
  writeIcon('apple-touch-icon.png', downsampleOpaque(master, 180, 180));
  writeIcon('favicon-32.png', downsampleOpaque(master, 32, 32));
  writeIcon('icon-maskable-512.png', buildMaskable512(master, 420));
}

main();
