import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const REPO_ROOT = path.resolve(__dirname, '..', '..', '..');
const PNG_MAGIC = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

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

describe('Table 1 Cyber-SOC overlay assets & labels', () => {
  it('ships valid 720x1760 RGBA PNG overlays for backdrop and alpha-masked apron', () => {
    const backdrop = readPngHeader('src/assets/sprites/table1-playfield-backdrop.png');
    expect(backdrop.width).toBe(720);
    expect(backdrop.height).toBe(1760);
    expect(backdrop.bitDepth).toBe(8);

    const apron = readPngHeader('src/assets/sprites/table1-apron-foreground.png');
    expect(apron.width).toBe(720);
    expect(apron.height).toBe(1760);
    expect(apron.bitDepth).toBe(8);
    expect(apron.colorType).toBe(6); // RGBA required for true alpha transparency
  });

  it('removes legacy nautical & placeholder UI labels from Table 1 renderer, engine, and state', () => {
    const legacyLabels = [
      "'WHIRLPOOL'",
      "'WHIRLPOOL OPEN!'",
      'ORAN BERRY',
      'PECHA BERRY',
      'SITRUS BERRY',
      '2X DAZZLE',
      'MINIBOSSA APPEARS',
      'MINIBOSSA 3/3',
      'MINIBOSSA +1 BALL',
      'TABLEBOSS1 BOSS',
      'TABLEBOSS1 DEFEATED',
      'TABLEBOSS1 FLED',
      'TABLEBOSS1 READY',
      'SIDEBOSSA!',
      'SIDEBOSSA HIT',
      'SIDEBOSSA BONUS',
      'LAMPB ARMED',
      'LAMPB SAVE',
      'PSYCHIC FANGS!',
      'REEF PAIR!',
    ];

    const files = [
      'src/render/tables/Table1Renderer.ts',
      'src/game/tables/Table1Engine.ts',
      'src/game/GameState.ts',
    ];

    for (const rel of files) {
      const content = fs.readFileSync(path.join(REPO_ROOT, rel), 'utf8');
      for (const banned of legacyLabels) {
        expect(content, `Legacy UI label "${banned}" still found in ${rel}`).not.toContain(banned);
      }
    }
  });
});
