// Crisp 3x5 bitmap pixel font for retro DMD & canvas callouts
const GLYPHS_3X5: Record<string, string[]> = {
  '0': ['111', '101', '101', '101', '111'],
  '1': ['010', '110', '010', '010', '111'],
  '2': ['111', '001', '111', '100', '111'],
  '3': ['111', '001', '111', '001', '111'],
  '4': ['101', '101', '111', '001', '001'],
  '5': ['111', '100', '111', '001', '111'],
  '6': ['111', '100', '111', '101', '111'],
  '7': ['111', '001', '001', '010', '010'],
  '8': ['111', '101', '111', '101', '111'],
  '9': ['111', '101', '111', '001', '111'],
  A: ['010', '101', '111', '101', '101'],
  B: ['110', '101', '110', '101', '110'],
  C: ['111', '100', '100', '100', '111'],
  D: ['110', '101', '101', '101', '110'],
  E: ['111', '100', '110', '100', '111'],
  F: ['111', '100', '110', '100', '100'],
  G: ['111', '100', '101', '101', '111'],
  H: ['101', '101', '111', '101', '101'],
  I: ['111', '010', '010', '010', '111'],
  J: ['001', '001', '001', '101', '111'],
  K: ['101', '101', '110', '101', '101'],
  L: ['100', '100', '100', '100', '111'],
  M: ['101', '111', '111', '101', '101'],
  N: ['111', '101', '101', '101', '101'],
  O: ['111', '101', '101', '101', '111'],
  P: ['111', '101', '111', '100', '100'],
  Q: ['111', '101', '101', '111', '001'],
  R: ['110', '101', '110', '101', '101'],
  S: ['111', '100', '111', '001', '111'],
  T: ['111', '010', '010', '010', '010'],
  U: ['101', '101', '101', '101', '111'],
  V: ['101', '101', '101', '101', '010'],
  W: ['101', '101', '111', '111', '101'],
  X: ['101', '101', '010', '101', '101'],
  Y: ['101', '101', '010', '010', '010'],
  Z: ['111', '001', '010', '100', '111'],
  '+': ['000', '010', '111', '010', '000'],
  '-': ['000', '000', '111', '000', '000'],
  '!': ['010', '010', '010', '000', '010'],
  '?': ['110', '001', '010', '000', '010'],
  '%': ['101', '001', '010', '100', '101'],
  '/': ['001', '001', '010', '100', '100'],
  ':': ['000', '010', '000', '010', '000'],
  '.': ['000', '000', '000', '000', '010'],
  ',': ['000', '000', '000', '010', '100'],
  '>': ['100', '010', '001', '010', '100'],
  '*': ['010', '111', '010', '101', '000'],
  ' ': ['000', '000', '000', '000', '000'],
};

export function measurePixelTextWidth(text: string, scale = 1): number {
  if (!text.length) return 0;
  return (text.length * 4 - 1) * scale;
}

/**
 * Formats a millisecond duration as a crisp digital clock string (M:SS, e.g. 1:00, 0:15, 0:08, 0:00).
 * Eliminates ambiguity between '5' and 'S' in the 3x5 bitmap pixel font.
 */
export function formatTimerClock(ms: number, minSeconds = 0): string {
  const totalSecs = Math.max(minSeconds, Math.ceil(ms / 1000));
  const mins = Math.floor(totalSecs / 60);
  const secs = totalSecs % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export function drawPixelText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  color: string,
  scale = 1,
  align: 'left' | 'center' | 'right' = 'left',
  shadowColor?: string,
): void {
  const upper = text.toUpperCase();
  const width = measurePixelTextWidth(upper, scale);

  let startX = Math.round(x);
  if (align === 'center') {
    startX = Math.round(x - width / 2);
  } else if (align === 'right') {
    startX = Math.round(x - width);
  }
  const startY = Math.round(y);

  const renderPass = (ox: number, oy: number, fill: string): void => {
    ctx.fillStyle = fill;
    let cursorX = startX + ox;
    for (let i = 0; i < upper.length; i++) {
      const ch = upper[i];
      const glyph = GLYPHS_3X5[ch] ?? GLYPHS_3X5[' '];
      for (let row = 0; row < 5; row++) {
        const line = glyph[row];
        for (let col = 0; col < 3; col++) {
          if (line[col] === '1') {
            ctx.fillRect(cursorX + col * scale, startY + oy + row * scale, scale, scale);
          }
        }
      }
      cursorX += 4 * scale;
    }
  };

  if (shadowColor) {
    renderPass(scale, scale, shadowColor);
  }
  renderPass(0, 0, color);
}
