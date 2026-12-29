import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');

describe('Crew Sync Energy Core assets and motif replacement', () => {
  it('ships 4 valid 128x128 PNG sprites for all Crew Sync stages', () => {
    for (let i = 1; i <= 4; i++) {
      const spritePath = path.join(REPO_ROOT, 'src', 'assets', 'sprites', `crew-sync-ball-${i}.png`);
      expect(fs.existsSync(spritePath)).toBe(true);
      const buf = fs.readFileSync(spritePath);
      expect(buf.subarray(0, 8)).toEqual(
        Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      );
      expect(buf.readUInt32BE(16)).toBe(128);
      expect(buf.readUInt32BE(20)).toBe(128);
    }
  });

  it('maps per-table bottom arc letters and removes legacy split-hemisphere roulette hubs', () => {
    const expectedLetters: Record<string, string> = {
      'Table1Renderer.ts': "['H', 'U', 'N', 'T']",
      'Table2Renderer.ts': "['V', 'U', 'L', 'N']",
      'Table3Renderer.ts': "['D', 'F', 'I', 'R']",
      'Table4Renderer.ts': "['S', 'Y', 'N', 'C']",
      'Table5Renderer.ts': "['G', 'R', 'I', 'D']",
    };
    for (const [file, token] of Object.entries(expectedLetters)) {
      const src = fs.readFileSync(path.join(REPO_ROOT, 'src', 'render', 'tables', file), 'utf8');
      expect(src).toContain(`letters: ${token}`);
      expect(src).not.toContain('Center mini Pinball hub cap');
      expect(src).not.toContain('Center Electric Pinball hub cap');
    }

    const rouletteSrc = fs.readFileSync(
      path.join(REPO_ROOT, 'src', 'render', 'CenterRouletteRenderer.ts'),
      'utf8',
    );
    expect(rouletteSrc).toContain('drawCyberRouletteHub');
    expect(rouletteSrc).not.toContain('#D9423A');
  });
});
