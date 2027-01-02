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

describe('Table 4 Tactical Cyber Range / Mock Mission overlay assets & labels', () => {
  it('ships valid 720x1760 RGBA PNG overlays for backdrop and alpha-masked apron', () => {
    const backdrop = readPngHeader('src/assets/sprites/table4-playfield-backdrop.png');
    expect(backdrop.width).toBe(720);
    expect(backdrop.height).toBe(1760);
    expect(backdrop.bitDepth).toBe(8);
    expect(backdrop.colorType).toBe(6);

    const apron = decodeRgbaPng('src/assets/sprites/table4-apron-foreground.png');
    expect(apron.width).toBe(720);
    expect(apron.height).toBe(1760);

    // Exterior pixels across playfield, center hub, flippers, drain pin, kickbacks & plunger chute must stay transparent
    const exteriorSamples: readonly [number, number][] = [
      [360, 400],
      [322, 712],
      [210, 1580],
      [430, 1580],
      [322, 1644],
      [52, 1532],
      [592, 1532],
      [322, 1740],
      [668, 1680],
      [668, 1200],
    ];
    for (const [x, y] of exteriorSamples) {
      expect(alphaAt(apron, x, y), `Apron exterior (${x}, ${y}) must have alpha === 0`).toBe(0);
    }

    // Interior left and right apron wedges must contain opaque armor artwork
    const interiorSamples: readonly [number, number][] = [
      [80, 1720],
      [140, 1730],
      [480, 1730],
      [560, 1720],
    ];
    for (const [x, y] of interiorSamples) {
      expect(alphaAt(apron, x, y), `Apron interior (${x}, ${y}) must be opaque`).toBeGreaterThan(0);
    }
  });

  it('ships valid 1344x756 4x2 RGBA PNG sprite sheet for OPFOR RED CELL OVERLORD boss', () => {
    const boss = decodeRgbaPng('src/assets/sprites/table4-opfor-boss-sheet.png');
    expect(boss.bitDepth).toBe(8);
    expect(boss.colorType).toBe(6);
    expect(boss.width).toBe(1344);
    expect(boss.height).toBe(756);

    const cellW = 336;
    const cellH = 378;
    for (let row = 0; row < 2; row++) {
      for (let col = 0; col < 4; col++) {
        const x0 = col * cellW;
        const y0 = row * cellH;
        expect(alphaAt(boss, x0 + 2, y0 + 2), `Cell (${col},${row}) TL corner transparent`).toBe(0);
        expect(alphaAt(boss, x0 + cellW - 3, y0 + 2), `Cell (${col},${row}) TR corner transparent`).toBe(0);
        expect(alphaAt(boss, x0 + 2, y0 + cellH - 3), `Cell (${col},${row}) BL corner transparent`).toBe(0);
        expect(alphaAt(boss, x0 + cellW - 3, y0 + cellH - 3), `Cell (${col},${row}) BR corner transparent`).toBe(0);

        let opaqueCount = 0;
        for (let y = y0; y < y0 + cellH; y += 4) {
          for (let x = x0; x < x0 + cellW; x += 4) {
            if (alphaAt(boss, x, y) > 0) opaqueCount += 1;
          }
        }
        expect(opaqueCount, `Cell (${col},${row}) must contain sprite pixels`).toBeGreaterThan(250);
      }
    }
  });

  it('ships valid 240x144 RGBA PNG mini previews for all 4 Mock Mission archetypes', () => {
    const scenarioPngs = [
      'src/assets/sprites/table4-sim-mock-hunt.png',
      'src/assets/sprites/table4-sim-mock-pentest.png',
      'src/assets/sprites/table4-sim-mock-ir.png',
      'src/assets/sprites/table4-sim-mock-ot.png',
    ];
    for (const rel of scenarioPngs) {
      const hdr = readPngHeader(rel);
      expect(hdr.width, `${rel} width`).toBe(240);
      expect(hdr.height, `${rel} height`).toBe(144);
      expect(hdr.bitDepth, `${rel} bitDepth`).toBe(8);
      expect(hdr.colorType, `${rel} colorType (RGBA)`).toBe(6);
    }
  });

  it('ships valid 896x640 RGBA compendium atlas for Table 4', () => {
    const hdr = readPngHeader('src/assets/sprites/table4-compendium-atlas.png');
    expect(hdr.width).toBe(896);
    expect(hdr.height).toBe(640);
    expect(hdr.bitDepth).toBe(8);
    expect(hdr.colorType).toBe(6);
  });

  it('removes legacy botanical UI labels from Table 4 and Boss Arena files and uses zero shadowBlur', () => {
    const legacyLabels = [
      "'GREENHOUSE LOCKED'",
      "'GREENHOUSE UNLOCKED!'",
      "'GREENHOUSE EXIT'",
      "'VINE MULTIBALL!'",
      "'VINE LASH!'",
      "'VINE GUARD'",
      "'3X CANOPY MULTIBALL!'",
      "'CANOPY HOLLOW LOCK'",
      "'PONDACTOR BLOOM!'",
      "'SUNBEAM SKILL SHOT!'",
      "'SOLAR BLOOM!'",
      "'LEAF STONE FOUND!'",
      "'LEAF STONES SPAWNED!'",
      "'CROSS-CANOPY COMBO!'",
      "'POLLEN 100%'",
      "'2X SOLAR'",
      "'PETAL VORTEX'",
    ];

    const files = [
      'src/game/tables/Table4Engine.ts',
      'src/render/tables/Table4Renderer.ts',
      'src/game/Table4CompendiumData.ts',
      'src/game/BossArenaConfig.ts',
      'src/game/BossArenaEngine.ts',
      'src/render/BossArenaRenderer.ts',
    ];

    for (const rel of files) {
      const content = fs.readFileSync(path.join(REPO_ROOT, rel), 'utf8');
      for (const banned of legacyLabels) {
        expect(content, `Legacy UI label ${banned} still found in ${rel}`).not.toContain(banned);
      }
    }

    const noShadowBlurFiles = [
      'src/render/tables/Table4Renderer.ts',
      'src/render/tables/Table4SpriteSheets.ts',
      'src/render/tables/Table4ScenarioSelectorRenderer.ts',
      'src/render/BossArenaRenderer.ts',
    ];
    for (const rel of noShadowBlurFiles) {
      const content = fs.readFileSync(path.join(REPO_ROOT, rel), 'utf8');
      expect(content, `ctx.shadowBlur assignment found in ${rel}`).not.toMatch(/\.shadowBlur\s*=/);
    }
  });
});
