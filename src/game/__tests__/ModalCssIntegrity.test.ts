import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const TEST_DIR = path.dirname(fileURLToPath(import.meta.url));
const STYLES_CSS_PATH = path.resolve(TEST_DIR, '..', '..', 'styles.css');

describe('ModalCssIntegrity', () => {
  const css = fs.readFileSync(STYLES_CSS_PATH, 'utf8');

  it('keeps #intel-check-root and #intel-drill-root hidden from touch/pointer events when closed', () => {
    expect(css).toMatch(
      /#intel-check-root\.hidden,\s*#intel-drill-root\.hidden\s*\{[^}]*display:\s*none;/,
    );
    expect(css).toMatch(
      /#intel-check-root\.hidden,\s*#intel-drill-root\.hidden\s*\{[^}]*pointer-events:\s*none;/,
    );
    expect(css).not.toMatch(
      /#intel-check-root,\s*#intel-drill-root\s*\{[^}]*position:\s*fixed/,
    );
  });

  it('keeps .intel-backdrop overlay-scoped and allows touch scrolling on .intel-card', () => {
    expect(css).toMatch(/\.intel-backdrop\s*\{[^}]*position:\s*fixed/);
    expect(css).toMatch(/\.intel-backdrop\s*\{[^}]*z-index:\s*\d+/);
    expect(css).toMatch(/\.intel-backdrop\s*\{[^}]*pointer-events:\s*auto/);
    expect(css).toMatch(/\.intel-card\s*\{[^}]*touch-action:\s*pan-y/);
  });

  it('uses expanded responsive sizing, hybrid readable typography, and comfortable tap targets on Intel modals and Armory bounty button', () => {
    expect(css).toMatch(/\.intel-card\s*\{[^}]*max-width:\s*680px/);
    expect(css).not.toMatch(/\.intel-card\s*\{[^}]*max-width:\s*344px/);
    expect(css).toMatch(/\.intel-prompt\s*\{[^}]*font-family:\s*var\(--intel-sans\)/);
    expect(css).toMatch(/\.intel-prompt\s*\{[^}]*font-size:\s*clamp\(/);
    expect(css).toMatch(/\.intel-choice-btn\s*\{[^}]*font-family:\s*var\(--intel-sans\)/);
    expect(css).toMatch(/\.intel-choice-btn\s*\{[^}]*font-size:\s*clamp\(/);
    expect(css).toMatch(/\.intel-choice-btn\s*\{[^}]*min-height:\s*48px/);
    expect(css).toMatch(/\.armory-bounty-btn\s*\{[^}]*min-height:\s*36px/);
  });

  it('explicitly hides persistent full-viewport modal roots when .hidden is set', () => {
    for (const selector of [
      '.shop-root.hidden',
      '.pause-root.hidden',
      '.title-root.hidden',
      '.splash-root.hidden',
      '.compendium-root.hidden',
    ]) {
      const escaped = selector.replace(/\./g, '\\.');
      expect(css).toMatch(new RegExp(`${escaped}\\s*\\{[^}]*display:\\s*none;`));
    }
  });
});
