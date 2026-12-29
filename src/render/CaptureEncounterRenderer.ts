import { PALETTE } from '../config/palette';
import type { CaptureModePhase } from '../game/types';
import {
  drawCapturedMiniBadge,
  drawRollingCaptureOrb,
  type PinballTheme,
} from './BallRenderer';
import { drawPixelText, formatTimerClock, measurePixelTextWidth } from './PixelFont';

export interface CaptureEncounterFrameOptions {
  cx: number;
  cy: number;
  phase: CaptureModePhase;
  phaseTimerMs: number;
  timeRemainingMs: number;
  durationMs: number;
  hits: number;
  maxHits: number;
  isRetry: boolean;
  isVariant: boolean;
  alreadyCaught: boolean;
  speciesName: string;
  flashMs: number;
  recoilMs: number;
  wobbleAngle: number;
  catchBallTheme: PinballTheme;
  outlineColor: string;
  accentColor: string;
  accentRgb: string;
  pipDimColor: string;
  labelColor?: string;
  nowMs: number;
  drawSprite: (x: number, y: number, scale: number, isUnknown: boolean, showVariant: boolean) => void;
}

export const CATCH_TARGET_RING_RADIUS = 28;
export const CATCH_TIMER_RING_RADIUS = 31;

/**
 * Compact, clear-view Capture Mode target ring shared across all 5 Specimen tables.
 * Uses a translucent glowing halo + thin countdown arc instead of a giant opaque disc,
 * keeping surrounding bumpers, caves, ramps, and the center Pinball visible underneath.
 */
export function drawCaptureEncounterFrame(
  ctx: CanvasRenderingContext2D,
  opts: CaptureEncounterFrameOptions,
): void {
  const { cx, cy, phase } = opts;
  if (phase === 'IDLE') return;

  const isUnknown = !opts.alreadyCaught && opts.hits === 0 && !opts.isRetry;
  const showVariant = opts.isVariant && !isUnknown;
  const pulse = Math.floor(opts.nowMs / 150) % 2 === 0;
  const timeFrac = Math.max(0, Math.min(1, opts.timeRemainingMs / Math.max(1000, opts.durationMs)));
  const remSecs = Math.max(0, Math.ceil(opts.timeRemainingMs / 1000));
  const ringR = CATCH_TARGET_RING_RADIUS;
  const timerR = CATCH_TIMER_RING_RADIUS;

  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Soft translucent target halo (never obscures surrounding table art)
  const haloGrad = ctx.createRadialGradient(cx, cy, 4, cx, cy, ringR);
  if (opts.flashMs > 0) {
    haloGrad.addColorStop(0, 'rgba(255, 252, 232, 0.56)');
    haloGrad.addColorStop(0.7, `rgba(${opts.accentRgb}, 0.34)`);
    haloGrad.addColorStop(1, `rgba(${opts.accentRgb}, 0.08)`);
  } else if (showVariant) {
    haloGrad.addColorStop(0, 'rgba(244, 200, 82, 0.44)');
    haloGrad.addColorStop(0.68, 'rgba(18, 22, 34, 0.28)');
    haloGrad.addColorStop(1, 'rgba(244, 200, 82, 0.08)');
  } else {
    haloGrad.addColorStop(0, `rgba(${opts.accentRgb}, 0.38)`);
    haloGrad.addColorStop(0.68, 'rgba(12, 18, 30, 0.26)');
    haloGrad.addColorStop(1, `rgba(${opts.accentRgb}, 0.06)`);
  }
  ctx.fillStyle = haloGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, ringR, 0, Math.PI * 2);
  ctx.fill();

  // Subtle thin inner target reticle ring
  ctx.strokeStyle = showVariant
    ? 'rgba(244, 200, 82, 0.52)'
    : `rgba(${opts.accentRgb}, 0.48)`;
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  ctx.arc(cx, cy, 21, 0, Math.PI * 2);
  ctx.stroke();

  // Compact outer countdown progress arc track
  ctx.strokeStyle = opts.outlineColor;
  ctx.globalAlpha = 0.72;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(cx, cy, timerR, 0, Math.PI * 2);
  ctx.stroke();
  ctx.globalAlpha = 1;

  const timerColor =
    phase === 'CAUGHT'
      ? '#52C47B'
      : remSecs <= 7
        ? pulse
          ? PALETTE.WHITE
          : PALETTE.RED
        : showVariant
          ? '#F4C852'
          : opts.accentColor;
  ctx.strokeStyle = timerColor;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, cy, timerR, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * timeFrac);
  ctx.stroke();

  if (phase === 'APPEARING' || phase === 'ACTIVE' || phase === 'FLEEING') {
    const appearScale =
      phase === 'APPEARING'
        ? 0.3 + 0.7 * Math.min(1, opts.phaseTimerMs / 420)
        : phase === 'FLEEING'
          ? Math.max(0.15, 1 - opts.phaseTimerMs / 600)
          : 1;
    const recoilHop = opts.recoilMs > 0 ? -Math.sin((opts.recoilMs / 340) * Math.PI) * 6 : 0;

    if (phase === 'FLEEING') {
      ctx.globalAlpha = Math.max(0.1, 1 - opts.phaseTimerMs / 600);
    }

    if (isUnknown) {
      const mist = ctx.createRadialGradient(cx, cy + 1, 3, cx, cy + 1, 24);
      mist.addColorStop(0, 'rgba(185, 228, 245, 0.34)');
      mist.addColorStop(1, 'rgba(185, 228, 245, 0)');
      ctx.fillStyle = mist;
      ctx.beginPath();
      ctx.arc(cx, cy + 1, 24, 0, Math.PI * 2);
      ctx.fill();
    }

    opts.drawSprite(cx, cy + 1 + recoilHop, 1.32 * appearScale, isUnknown, showVariant);
    ctx.globalAlpha = 1;

    if (showVariant && pulse) {
      ctx.fillStyle = '#FFF6B8';
      ctx.fillRect(cx - 19, cy - 16, 3, 3);
      ctx.fillRect(cx + 16, cy - 11, 3, 3);
    }

    // Hit pips (or FINAL HIT! on retry) cleanly above the ring
    if (opts.isRetry) {
      drawPixelText(
        ctx,
        'FINAL HIT!',
        cx,
        cy - 39,
        pulse ? PALETTE.WHITE : '#FFE066',
        1,
        'center',
        opts.outlineColor,
      );
    } else {
      const spacing = 11;
      const startX = cx - ((opts.maxHits - 1) * spacing) / 2;
      for (let i = 0; i < opts.maxHits; i++) {
        const px = startX + i * spacing;
        const py = cy - 35;
        ctx.fillStyle = opts.outlineColor;
        ctx.beginPath();
        ctx.arc(px, py, 4.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = i < opts.hits ? '#FFE066' : opts.pipDimColor;
        ctx.beginPath();
        ctx.arc(px, py, 2.9, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Compact dark-outlined readout pill underneath the ring
    const labelText = `${isUnknown ? 'WILD ???' : opts.speciesName} ${formatTimerClock(opts.timeRemainingMs, 0)}`;
    const textW = measurePixelTextWidth(labelText, 1);
    const iconPad = opts.alreadyCaught ? 10 : 0;
    const pillW = textW + iconPad + 10;
    const pillH = 12;
    const pillX = Math.round(cx - pillW / 2);
    const pillY = Math.round(cy + 31);

    ctx.fillStyle = 'rgba(10, 14, 24, 0.84)';
    ctx.fillRect(pillX, pillY, pillW, pillH);
    ctx.strokeStyle = showVariant ? '#F4C852' : opts.outlineColor;
    ctx.lineWidth = 1;
    ctx.strokeRect(pillX + 0.5, pillY + 0.5, pillW - 1, pillH - 1);

    const textOffsetX = opts.alreadyCaught ? 5 : 0;
    drawPixelText(
      ctx,
      labelText,
      cx + textOffsetX,
      pillY + 3,
      showVariant ? '#FFE27A' : (opts.labelColor ?? PALETTE.WHITE),
      1,
      'center',
      opts.outlineColor,
    );
    if (opts.alreadyCaught) {
      drawCapturedMiniBadge(ctx, cx + textOffsetX - textW / 2 - 6, pillY + 5.5);
    }
  } else {
    // WOBBLING / CAUGHT: 3D rolling Pinball capture animation
    drawRollingCaptureOrb(ctx, {
      cx,
      cy: cy + 2,
      radius: 20,
      rollOffsetRad: opts.wobbleAngle,
      theme: opts.catchBallTheme,
      phase: phase === 'CAUGHT' ? 'CAUGHT' : 'WOBBLING',
      flashPulse: phase === 'CAUGHT' ? opts.flashMs > 0 && pulse : pulse,
      outlineColor: opts.outlineColor,
    });

    if (phase === 'CAUGHT') {
      for (const [sx, sy] of [
        [-20, -20],
        [0, -27],
        [20, -20],
      ]) {
        ctx.fillStyle = pulse ? PALETTE.WHITE : '#FFE066';
        ctx.strokeStyle = opts.outlineColor;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(cx + sx, cy + sy - 4.5);
        ctx.lineTo(cx + sx + 1.6, cy + sy - 1.6);
        ctx.lineTo(cx + sx + 4.5, cy + sy);
        ctx.lineTo(cx + sx + 1.6, cy + sy + 1.6);
        ctx.lineTo(cx + sx, cy + sy + 4.5);
        ctx.lineTo(cx + sx - 1.6, cy + sy + 1.6);
        ctx.lineTo(cx + sx - 4.5, cy + sy);
        ctx.lineTo(cx + sx - 1.6, cy + sy - 1.6);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    }

    const statusText = phase === 'CAUGHT' ? 'GOTCHA!' : 'CATCHING...';
    const textW = measurePixelTextWidth(statusText, 1);
    const pillW = textW + 10;
    const pillH = 12;
    const pillX = Math.round(cx - pillW / 2);
    const pillY = Math.round(cy + 31);

    ctx.fillStyle = 'rgba(10, 14, 24, 0.86)';
    ctx.fillRect(pillX, pillY, pillW, pillH);
    ctx.strokeStyle = phase === 'CAUGHT' ? '#52C47B' : opts.outlineColor;
    ctx.lineWidth = 1;
    ctx.strokeRect(pillX + 0.5, pillY + 0.5, pillW - 1, pillH - 1);

    drawPixelText(
      ctx,
      statusText,
      cx,
      pillY + 3,
      phase === 'CAUGHT' ? '#FFE27A' : (opts.labelColor ?? PALETTE.WHITE),
      1,
      'center',
      opts.outlineColor,
    );
  }

  ctx.restore();
}
