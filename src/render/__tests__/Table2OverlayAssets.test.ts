import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { describe, expect, it } from 'vitest';

const REPO_ROOT = path.resolve(__dirname, '..', '..', '..');
const PNG_MAGIC = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

interface DecodedPng {
  width: number;
  height: number;
  bitDepth: number;
  colorType: number;
  pixels: Buffer;
}

function readPngHeader(relPath: string): {
  width: number;
  height: number;
  bitDepth: number;
  colorType: number;
} {
  const fullPath = path.join(REPO_ROOT, relPath);
  expect(fs.existsSync(fullPath), `Missing PNG asset: ${relPath}`).toBe(true);
  const buf = fs.readFileSync(fullPath);
  expect(buf.subarray(0, 8).equals(PNG_MAGIC), `Invalid PNG signature: ${relPath}`).toBe(true);
  const ihdrLen = buf.readUInt32BE(8);
  expect(ihdrLen).toBe(13);
  expect(buf.subarray(12, 16).toString('ascii')).toBe('IHDR');
  return {
    width: buf.readUInt32BE(16),
    height: buf.readUInt32BE(20),
    bitDepth: buf[24],
    colorType: buf[25],
  };
}

function paethPredictor(a: number, b: number, c: number): number {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

function decodeRgbaPng(relPath: string): DecodedPng {
  const fullPath = path.join(REPO_ROOT, relPath);
  const buf = fs.readFileSync(fullPath);
  expect(buf.subarray(0, 8).equals(PNG_MAGIC), `Invalid PNG signature: ${relPath}`).toBe(true);

  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  const idatChunks: Buffer[] = [];

  let offset = 8;
  while (offset < buf.length) {
    const len = buf.readUInt32BE(offset);
    const type = buf.subarray(offset + 4, offset + 8).toString('ascii');
    const data = buf.subarray(offset + 8, offset + 8 + len);
    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      bitDepth = data[8];
      colorType = data[9];
    } else if (type === 'IDAT') {
      idatChunks.push(data);
    } else if (type === 'IEND') {
      break;
    }
    offset += 12 + len;
  }

  expect(colorType).toBe(6);
  expect(bitDepth).toBe(8);
  const bpp = 4;
  const stride = width * bpp;
  const raw = zlib.inflateSync(Buffer.concat(idatChunks));
  const pixels = Buffer.alloc(height * stride);

  let src = 0;
  for (let y = 0; y < height; y++) {
    const filter = raw[src++];
    const rowStart = y * stride;
    for (let x = 0; x < stride; x++) {
      const val = raw[src++];
      const left = x >= bpp ? pixels[rowStart + x - bpp] : 0;
      const up = y > 0 ? pixels[rowStart - stride + x] : 0;
      const upLeft = y > 0 && x >= bpp ? pixels[rowStart - stride + x - bpp] : 0;
      let recon = val;
      if (filter === 1) recon = (val + left) & 0xff;
      else if (filter === 2) recon = (val + up) & 0xff;
      else if (filter === 3) recon = (val + ((left + up) >> 1)) & 0xff;
      else if (filter === 4) recon = (val + paethPredictor(left, up, upLeft)) & 0xff;
      pixels[rowStart + x] = recon;
    }
  }

  return { width, height, bitDepth, colorType, pixels };
}

function alphaAt(img: DecodedPng, x: number, y: number): number {
  return img.pixels[(y * img.width + x) * 4 + 3];
}

describe('Table 2 Exploit Foundry overlay assets & labels', () => {
  it('ships valid 720x1760 RGBA PNG overlays for backdrop and alpha-masked apron', () => {
    const backdrop = readPngHeader('src/assets/sprites/table2-playfield-backdrop.png');
    expect(backdrop.width).toBe(720);
    expect(backdrop.height).toBe(1760);
    expect(backdrop.bitDepth).toBe(8);
    expect(backdrop.colorType).toBe(6);

    const apron = decodeRgbaPng('src/assets/sprites/table2-apron-foreground.png');
    expect(apron.width).toBe(720);
    expect(apron.height).toBe(1760);

    // Exterior pixels across playfield, flippers, drain pin, kickbacks & plunger chute must stay transparent
    const exteriorSamples: readonly [number, number][] = [
      [360, 400], // center playfield
      [360, 944], // C2 vortex dais
      [320, 1520], // center drain pin area
      [210, 1600], // left flipper area
      [430, 1600], // right flipper area
      [52, 1532], // left V kickback
      [592, 1532], // right N kickback
      [668, 1680], // plunger chute
      [668, 1200], // mid plunger chute
      [320, 1740], // center drain gap
    ];
    for (const [x, y] of exteriorSamples) {
      expect(alphaAt(apron, x, y), `Apron exterior (${x}, ${y}) must have alpha === 0`).toBe(0);
    }

    // Interior left and right apron wedges must contain opaque pixel artwork
    const interiorSamples: readonly [number, number][] = [
      [80, 1720],
      [140, 1730],
      [500, 1730],
      [570, 1720],
    ];
    for (const [x, y] of interiorSamples) {
      expect(alphaAt(apron, x, y), `Apron interior (${x}, ${y}) must be opaque`).toBeGreaterThan(0);
    }
  });

  it('ships valid 4x2 RGBA PNG sprite sheet for FIN7 Intrusion boss', () => {
    const boss = readPngHeader('src/assets/sprites/table2-fin7-boss-sheet.png');
    expect(boss.bitDepth).toBe(8);
    expect(boss.colorType).toBe(6);
    expect(boss.width % 4).toBe(0);
    expect(boss.height % 2).toBe(0);
    expect(boss.width).toBe(1344);
    expect(boss.height).toBe(756);
  });

  it('removes legacy volcanic & placeholder UI labels from Table 2 renderer, engine, state, and boss arena', () => {
    const legacyLabels = [
      "'MAGMA GUARD'",
      "'TABLEBOSS2'",
      "'CRESTNODE'",
      "'TABLEBOSS2 BOSS!'",
      "'RARE CRESTNODE APPEARS!'",
      "'CHERI BERRY'",
      "'RAWST BERRY'",
      "'TAMATO BERRY'",
      "'EMBER!'",
      "'BOSS2CORE'",
      "'MAGMA CAVERN!'",
      "'GUARDIANNODE FRENZY!'",
      "'3X DROPNODE'",
      "'FLAME WHEEL'",
      "'TIERA2 MAX'",
      "'HEAT GAUGE'",
      "'OVERHEAT!'",
      "'MAGMA SURGE!'",
      "'RAMPCREST GATE OPEN!'",
      "'KICKERUNIT'",
      "'KICKERALT'",
      "'CAVENODE ERUPTS!'",
      "'WILL-O-WISP JACKPOT!'",
      "'EMBER AUTO-LAUNCH!'",
      "'EMBER BLAST!'",
    ];

    const files = [
      'src/render/tables/Table2Renderer.ts',
      'src/game/tables/Table2Engine.ts',
      'src/game/GameState.ts',
      'src/render/BossArenaRenderer.ts',
    ];

    for (const rel of files) {
      const content = fs.readFileSync(path.join(REPO_ROOT, rel), 'utf8');
      for (const banned of legacyLabels) {
        expect(content, `Legacy UI label "${banned}" still found in ${rel}`).not.toContain(banned);
      }
    }
  });
});
