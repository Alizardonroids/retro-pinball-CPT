import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const TEST_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(TEST_DIR, '..', '..', '..');

// Base64-encoded audit banlist so raw repository scans do not self-match this test file.
const ENCODED_TERMS: readonly string[] = [
  'YWdncm9u',
  'YW1waGFyb3M=',
  'YW11bGV0Y29pbg==',
  'YXJjYW5pbmU=',
  'YXJvbg==',
  'YmFzdGlvZG9u',
  'YmF5bGVlZg==',
  'YmVsZHVt',
  'YmVsbG9zc29t',
  'YmVsbHNwcm91dA==',
  'YmxhaW5l',
  'Ymxhc3RvaXNl',
  'YnJvbnpvbmc=',
  'YnJvbnpvcg==',
  'YnJ1eGlzaA==',
  'YnVkZXc=',
  'YnVsYmFzYXVy',
  'Y2Fybml2aW5l',
  'Y2FzY2FkZSBiYWRnZQ==',
  'Y2VsYWRvbg==',
  'Y2VsZWJp',
  'Y2VydWxlYW4=',
  'Y2hhcml6YXJk',
  'Y2hhcm1hbmRlcg==',
  'Y2hhcm1lbGVvbg==',
  'Y2hlcnViaQ==',
  'Y2hpa29yaXRh',
  'Y2hpbWNoYXI=',
  'Y2hpbmNob3U=',
  'Y2lubmFiYXI=',
  'Y2xveXN0ZXI=',
  'Y29pbmNhc2U=',
  'Y3JhYmhhbW1lcg==',
  'Y3luZGFxdWls',
  'ZGVkZW5uZQ==',
  'ZGV3Z29uZw==',
  'ZGlhbGdh',
  'ZWVsZWt0cmlr',
  'ZWVsZWt0cm9zcw==',
  'ZWV2ZWU=',
  'ZWxlY3RhYnV6eg==',
  'ZWxlY3RpdmlyZQ==',
  'ZWxlY3Ryb2Rl',
  'ZWxla2lk',
  'ZW1wb2xlb24=',
  'ZW50ZWk=',
  'ZXJpa2E=',
  'ZXZvc3RvbmU=',
  'ZXhlZ2djdXRl',
  'ZXhlZ2d1dG9y',
  'ZmVlYmFz',
  'ZmxhYWZmeQ==',
  'ZmxhcmVvbg==',
  'Zm9ycmV0cmVzcw==',
  'ZnJlc2h3YXRlcg==',
  'Z2FtZWZyZWFr',
  'Z2xvb20=',
  'Z29sZGVlbg==',
  'Z29sZHVjaw==',
  'Z3JlYXRiYWxs',
  'Z3Jvd2xpdGhl',
  'Z3VhcmRzcGVj',
  'Z3lhcg==',
  'Z3lhcmFkb3M=',
  'Z3ltIGVkaXRpb24=',
  'aGVhdHJhbg==',
  'aG9lbm4=',
  'aG9wcGlw',
  'aG9yc2Vh',
  'aG91bmRvb20=',
  'aG91bmRvdXI=',
  'aXZ5c2F1cg==',
  'amFzbWluZQ==',
  'amlyYWNoaQ==',
  'am9odG8=',
  'am9sdGVvbg==',
  'anVtcGx1ZmY=',
  'a2FidXRv',
  'a2FidXRvcHM=',
  'a2FudG8=',
  'a2luZ2xlcg==',
  'a3JhYmJ5',
  'bGFpcm9u',
  'bGFudHVybg==',
  'bGFwcmFz',
  'bG90YWQ=',
  'bHVjYXJpbw==',
  'bHVyZW1vZHVsZQ==',
  'bHV4aW8=',
  'bHV4cmF5',
  'bWFnYnk=',
  'bWFnY2FyZ28=',
  'bWFnaWthcnA=',
  'bWFnbWFy',
  'bWFnbW9ydGFy',
  'bWFnbmVtaXRl',
  'bWFnbmV0b24=',
  'bWFnbmV6b25l',
  'bWFyZWVw',
  'bWFydDpsb2Nr',
  'bWFzdGVyYmFsbA==',
  'bWF3aWxl',
  'bWVnYW5pdW0=',
  'bWV0YWdyb3Nz',
  'bWV0YW5n',
  'bWlsb3RpYw==',
  'bWluZXJhbCBiYWRnZQ==',
  'bWlzdHk=',
  'bW9sdHJlcw==',
  'bmluZXRhbGVz',
  'bmludGVuZG8=',
  'bm9zZXBhc3M=',
  'b2N0YXpvb2th',
  'b2RkaXNo',
  'b2xpdmluZQ==',
  'b21hbnl0ZQ==',
  'b25peA==',
  'cGFjaGlyaXN1',
  'cGFyYXM=',
  'cGFyYXNlY3Q=',
  'cGljaHU=',
  'cGlrYWNodQ==',
  'cGluZWNv',
  'cGlwbHVw',
  'cG9rZSByb3VsZXR0ZQ==',
  'cG9rZWJhbGw=',
  'cG9rZWRleA==',
  'cG9rZWRvbGxhcg==',
  'cG9rZWx1cmU=',
  'cG9rZW1hcnQ=',
  'cG9rZW1vbg==',
  'cG9rw6k=',
  'cG9rw6liYWxs',
  'cG9rw6lkZXg=',
  'cG9rw6lkb2xsYXI=',
  'cG9rw6ltYXJ0',
  'cG9rw6ltb24=',
  'cG9saXdhZw==',
  'cG9saXdoaXJs',
  'cG9saXdyYXRo',
  'cG9ueXRh',
  'cHJpbnBsdXA=',
  'cHJvYm9wYXNz',
  'cHN5ZHVjaw==',
  'cXVpbGF2YQ==',
  'cmFpY2h1',
  'cmFpa291',
  'cmFpbmJvdyBiYWRnZQ==',
  'cmFwaWRhc2g=',
  'cmFyZWNhbmR5',
  'cmVnaXN0ZWVs',
  'cmVzZXQgZGV4',
  'cmVzZXQgbWFydA==',
  'cmlvbHU=',
  'cm90b20=',
  'c2Npem9y',
  'c2N5dGhlcg==',
  'c2VhZHJh',
  'c2VlbA==',
  'c2hheW1pbg==',
  'c2hlbGxkZXI=',
  'c2hpZWxkb24=',
  'c2hpbmllcw==',
  'c2hpbng=',
  'c2hpbnljaGFybQ==',
  'c2lscGg=',
  'c2lubm9o',
  'c2thcm1vcnk=',
  'c2tpcGxvb20=',
  'c2xvd2Jybw==',
  'c2xvd3Bva2U=',
  'c2x1Z21h',
  'c25pdnk=',
  'c25vdmVy',
  'c29sYXJiZWFt',
  'c3F1aXJ0bGU=',
  'c3Rhcm1pZQ==',
  'c3Rhcnl1',
  'c3RlZWxpeA==',
  'c3VuZmxvcmE=',
  'c3Vua2Vybg==',
  'dGFibGUgdGFibGU=',
  'dGFuZ2VsYQ==',
  'dGVudGFjb29s',
  'dGVudGFjcnVlbA==',
  'dGVzdCBtYXJ0',
  'dGh1bmRlciBiYWRnZQ==',
  'dGh1bmRlcnB1bmNo',
  'dG9ya29hbA==',
  'dHVydHdpZw==',
  'dHluYW1v',
  'dHlwaGxvc2lvbg==',
  'dWx0cmFiYWxs',
  'dW5vdmE=',
  'dmFwb3Jlb24=',
  'dmVudXNhdXI=',
  'dmVybWlsaW9u',
  'dmljdHJlZWJlbA==',
  'dmlsZXBsdW1l',
  'dmluZSB3aGlw',
  'dm9sY2FubyBiYWRnZQ==',
  'dm9sdCBtYXJ0',
  'dm9sdG9yYg==',
  'dnVscGl4',
  'd2FpbG1lcg==',
  'd2FydG9ydGxl',
  'd2VlcGluYmVsbA==',
  'eGF0dGFjaw==',
  'emFwZG9z',
  '4oK9',
];

const EXPECTED_PNG_DIMS: readonly (readonly [string, number, number])[] = [
  ['src/assets/sprites/table1-compendium-atlas.png', 896, 640],
  ['src/assets/sprites/table2-compendium-atlas.png', 896, 512],
  ['src/assets/sprites/table3-compendium-atlas.png', 896, 512],
  ['src/assets/sprites/table4-compendium-atlas.png', 896, 640],
  ['src/assets/sprites/table5-compendium-atlas.png', 896, 640],
  ['src/assets/sprites/table2-boss-sheet.png', 1344, 756],
  ['src/assets/sprites/table4-boss-sheet.png', 1344, 756],
  ['src/assets/sprites/table5-boss-sheet.png', 1200, 1600],
  ['src/assets/sprites/table5-plunger-prop.png', 512, 144],
  ['src/assets/sprites/table5-spinner-prop.png', 516, 48],
  ['public/apple-touch-icon.png', 180, 180],
  ['public/favicon-32.png', 32, 32],
  ['public/icon-192.png', 192, 192],
  ['public/icon-512.png', 512, 512],
  ['public/icon-maskable-512.png', 512, 512],
];

const TEXT_EXT_RE = /\.(ts|tsx|js|jsx|mjs|cjs|css|html|json|webmanifest|md|svg)$/i;
const IGNORE_DIRS = new Set(['node_modules', 'dist', '.git']);

function collectRepoFiles(dir: string, out: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (IGNORE_DIRS.has(entry.name)) continue;
      collectRepoFiles(path.join(dir, entry.name), out);
    } else {
      out.push(path.join(dir, entry.name));
    }
  }
  return out;
}

function readPngDims(filePath: string): { width: number; height: number } {
  const buf = fs.readFileSync(filePath);
  expect(buf.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))).toBe(true);
  return {
    width: buf.readUInt32BE(16),
    height: buf.readUInt32BE(20),
  };
}

describe('CleanBaseline IP-cleanliness & asset integrity', () => {
  it('contains zero legacy franchise identifiers in filenames or text files', () => {
    const terms = ENCODED_TERMS.map((b) => Buffer.from(b, 'base64').toString('utf8'));
    const files = collectRepoFiles(REPO_ROOT);
    const hits: string[] = [];

    for (const absPath of files) {
      const rel = path.relative(REPO_ROOT, absPath).replace(/\\/g, '/');
      if (rel === 'package-lock.json') continue;
      const relLower = rel.toLowerCase();
      for (const term of terms) {
        if (relLower.includes(term)) {
          hits.push(`[filename] ${rel} matched "${term}"`);
        }
      }
      if (!TEXT_EXT_RE.test(rel)) continue;
      const content = fs.readFileSync(absPath, 'utf8');
      const lines = content.split(/\r?\n/);
      for (let i = 0; i < lines.length; i++) {
        const lineLower = lines[i].toLowerCase();
        for (const term of terms) {
          if (lineLower.includes(term)) {
            hits.push(`${rel}:${i + 1} matched "${term}"`);
            break;
          }
        }
      }
    }

    expect(hits, hits.slice(0, 40).join('\n')).toEqual([]);
  });

  it('ships all 15 PNG assets at exact expected IHDR pixel dimensions', () => {
    for (const [rel, expectedW, expectedH] of EXPECTED_PNG_DIMS) {
      const abs = path.join(REPO_ROOT, rel);
      expect(fs.existsSync(abs), `Missing ${rel}`).toBe(true);
      const { width, height } = readPngDims(abs);
      expect({ rel, width, height }).toEqual({ rel, width: expectedW, height: expectedH });
    }
  });

  it('uses CPT Pinball public branding and wires favicon-32.png without legacy icon.svg', () => {
    const manifest = JSON.parse(
      fs.readFileSync(path.join(REPO_ROOT, 'public/manifest.webmanifest'), 'utf8'),
    ) as { name: string; short_name: string };
    expect(manifest.name).toBe('CPT Pinball');
    expect(manifest.short_name).toBe('CPT Pinball');

    const indexHtml = fs.readFileSync(path.join(REPO_ROOT, 'index.html'), 'utf8');
    expect(indexHtml).toContain('<title>CPT Pinball</title>');
    expect(indexHtml).toContain('<meta name="apple-mobile-web-app-title" content="CPT Pinball" />');
    expect(indexHtml).toContain('href="/favicon-32.png"');
    expect(indexHtml).not.toContain('/icon.svg');

    const notFoundHtml = fs.readFileSync(path.join(REPO_ROOT, 'public/404.html'), 'utf8');
    expect(notFoundHtml).toContain('CPT Pinball');

    const sw = fs.readFileSync(path.join(REPO_ROOT, 'public/sw.js'), 'utf8');
    expect(sw).toContain("'/favicon-32.png'");
    expect(sw).not.toContain("'/icon.svg'");
    expect(fs.existsSync(path.join(REPO_ROOT, 'public/icon.svg'))).toBe(false);
  });
});
