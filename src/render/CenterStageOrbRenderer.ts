import { PALETTE } from '../config/palette';
import type { PinballTheme } from './BallRenderer';
import { drawCrewSyncCoreIcon, getCrewSyncCoreSpec } from './CrewSyncBallSprites';

export interface CenterStageOrbOptions {
  cx: number;
  cy: number;
  radius: number;
  theme: PinballTheme;
  recessColor: string;
  rimColor: string;
  outlineColor?: string;
  alpha?: number;
}

/**
 * Shared Cyber-Tactical Center Playfield Core Medallion reflecting the active
 * Crew Sync Nano Banana Energy Core sprite inside a precision tactical bezel.
 */
export function drawCenterStageOrb(
  ctx: CanvasRenderingContext2D,
  opts: CenterStageOrbOptions,
): void {
  const rx = Math.round(opts.cx);
  const ry = Math.round(opts.cy);
  const r = opts.radius;
  const scale = r / 56;
  const core = getCrewSyncCoreSpec(opts.theme.id);
  const outline = opts.outlineColor ?? PALETTE.BLACK;
  const alpha = opts.alpha ?? 0.90;

  ctx.save();

  // Outer recessed circular housing
  ctx.fillStyle = opts.recessColor;
  ctx.beginPath();
  ctx.arc(rx, ry, r + 5.5, 0, Math.PI * 2);
  ctx.fill();

  // Octagonal tactical armor frame ring
  ctx.strokeStyle = opts.rimColor;
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = Math.PI / 8 + (i * Math.PI) / 4;
    const px = rx + Math.cos(a) * (r + 5.5);
    const py = ry + Math.sin(a) * (r + 5.5);
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.stroke();

  // 8 crisp calibration ticks along the outer tactical bezel
  ctx.strokeStyle = core.primary;
  ctx.globalAlpha = Math.min(1, alpha * 0.9);
  ctx.lineWidth = Math.max(1.4, 2.2 * scale);
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    const r0 = r + 0.5;
    const r1 = r + (i % 2 === 0 ? 5.2 : 3.4);
    ctx.beginPath();
    ctx.moveTo(rx + Math.cos(a) * r0, ry + Math.sin(a) * r0);
    ctx.lineTo(rx + Math.cos(a) * r1, ry + Math.sin(a) * r1);
    ctx.stroke();
  }

  // Dark inner collar
  ctx.globalAlpha = alpha;
  ctx.fillStyle = outline;
  ctx.beginPath();
  ctx.arc(rx, ry, r + 1.5, 0, Math.PI * 2);
  ctx.fill();

  // Crew Sync Nano Banana Core sprite at full medallion detail
  drawCrewSyncCoreIcon(ctx, rx, ry, r, core.tierId, {
    scale: 1.02,
    alpha: 1,
  });

  // Crisp inner tactical accent rim
  ctx.strokeStyle = core.primary;
  ctx.globalAlpha = alpha * 0.72;
  ctx.lineWidth = Math.max(1.2, 1.8 * scale);
  ctx.beginPath();
  ctx.arc(rx, ry, r - 0.5, 0, Math.PI * 2);
  ctx.stroke();

  // Subtle corner bracket accents (4 quadrants)
  ctx.strokeStyle = core.accent;
  ctx.globalAlpha = alpha * 0.85;
  ctx.lineWidth = Math.max(1.2, 1.6 * scale);
  const brR = r - 3.5 * scale;
  for (let i = 0; i < 4; i++) {
    const mid = Math.PI / 4 + i * (Math.PI / 2);
    ctx.beginPath();
    ctx.arc(rx, ry, brR, mid - 0.16, mid + 0.16);
    ctx.stroke();
  }

  ctx.restore();
}
