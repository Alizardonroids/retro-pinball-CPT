import { BALL_CONFIG } from '../config/constants';
import { PALETTE } from '../config/palette';
import {
  createBallRollFromLegacyAngles,
  type BallRollOrientation,
} from '../game/BallRoll';
import type { BALL_COLOR_THEMES } from '../game/GameState';
import { drawCrewSyncCoreIcon, getCrewSyncCoreSpec } from './CrewSyncBallSprites';

export type PinballTheme = (typeof BALL_COLOR_THEMES)[number];

export interface DrawPinballParams {
  x: number;
  y: number;
  vx: number;
  vy: number;
  ballRoll?: BallRollOrientation;
  ballRollAngle?: number;
  ballRollPhase?: number;
  theme: PinballTheme;
  elevatedOnRamp?: boolean;
}

/**
 * Shared 3D roll-projected Crew Sync Cyber-Tactical Energy Core pinball renderer
 * used identically by all 5 main playfields, Boss Arenas, Title Attract, and Tutorial.
 */
export function drawPinball(ctx: CanvasRenderingContext2D, params: DrawPinballParams): void {
  const { x: bxPos, y: byPos, vx, vy, theme, elevatedOnRamp = false } = params;
  const roll =
    params.ballRoll ??
    createBallRollFromLegacyAngles(params.ballRollAngle ?? 0, params.ballRollPhase ?? 0);
  const r = BALL_CONFIG.radius;
  const core = getCrewSyncCoreSpec(theme.id);

  const speed = Math.hypot(vx, vy);
  if (speed > 6) {
    const nx = vx / speed;
    const ny = vy / speed;
    const trailColor =
      core.tierId === 'tier-4'
        ? '#D9B6FF'
        : core.tierId === 'tier-3'
          ? '#38D98A'
          : core.tierId === 'tier-2'
            ? '#FF8C2E'
            : '#38D4EC';
    ctx.fillStyle = trailColor;
    ctx.globalAlpha = core.tierId === 'tier-1' ? 0.42 : 0.62;
    ctx.fillRect(Math.round(bxPos - nx * 10 - 1), Math.round(byPos - ny * 10 - 1), 2.5, 2.5);
    if (speed > 10 || core.tierId !== 'tier-1') {
      ctx.globalAlpha = core.tierId === 'tier-4' ? 0.46 : 0.30;
      ctx.fillRect(Math.round(bxPos - nx * 16 - 1), Math.round(byPos - ny * 16 - 1), 2, 2);
    }
    if (core.tierId === 'tier-3' || core.tierId === 'tier-4') {
      ctx.fillStyle = core.accent;
      ctx.globalAlpha = 0.56;
      ctx.fillRect(Math.round(bxPos - nx * 21 - 1), Math.round(byPos - ny * 21 - 1), 2, 2);
    }
    ctx.globalAlpha = 1;
  }

  // Crew Sync outer energy ring (Norming & Performing stages — zero shadowBlur)
  if (core.tierId === 'tier-4') {
    const pulse = (performance.now() * 0.012) % (Math.PI * 2);
    ctx.strokeStyle = Math.sin(pulse) > 0 ? '#D9B6FF' : '#FFE066';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(bxPos, byPos, r + 2.8, 0, Math.PI * 2);
    ctx.stroke();
  } else if (core.tierId === 'tier-3') {
    ctx.strokeStyle = '#F2C94C';
    ctx.lineWidth = 1.05;
    ctx.beginPath();
    ctx.arc(bxPos, byPos, r + 2.2, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Crisp grounded drop shadow
  const shadowOffX = elevatedOnRamp ? 4 : 2;
  const shadowOffY = elevatedOnRamp ? 6 : 2;
  ctx.fillStyle = PALETTE.BLACK;
  ctx.globalAlpha = elevatedOnRamp ? 0.55 : 0.45;
  ctx.beginPath();
  ctx.arc(bxPos + shadowOffX, byPos + shadowOffY, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;

  // Matte 1px dark outer pixel border
  ctx.fillStyle = PALETTE.BLACK;
  ctx.beginPath();
  ctx.arc(bxPos, byPos, r + 1, 0, Math.PI * 2);
  ctx.fill();

  const { px, py, bx, by, bz } = roll;
  const rollRot = Math.atan2(bx, -by);
  const parallaxX = px * r * 0.28;
  const parallaxY = py * r * 0.28;

  ctx.save();
  ctx.beginPath();
  ctx.arc(bxPos, byPos, r, 0, Math.PI * 2);
  ctx.clip();

  // Dark alloy interior backing so parallax edge shifts never reveal gaps
  ctx.fillStyle = core.dark;
  ctx.fillRect(bxPos - r - 1, byPos - r - 1, (r + 1) * 2, (r + 1) * 2);

  // Direct Nano Banana Crew Sync Energy Core sprite with 3D roll parallax + rotation
  drawCrewSyncCoreIcon(ctx, bxPos, byPos, r, core.tierId, {
    offsetX: parallaxX,
    offsetY: parallaxY,
    rotationRad: rollRot,
    scale: 1.24,
  });

  // Subtle 3D orbital telemetry pip projected on the front hemisphere for unmistakable roll cue
  if (bz > 0.12) {
    const pipX = bxPos + bx * r * 0.72;
    const pipY = byPos + by * r * 0.72;
    ctx.fillStyle = '#080D14';
    ctx.fillRect(Math.round(pipX - 1.5), Math.round(pipY - 1.5), 3, 3);
    ctx.fillStyle = core.accent;
    ctx.fillRect(Math.round(pipX - 0.8), Math.round(pipY - 0.8), 1.6, 1.6);
  }

  ctx.restore();

  // Crisp bottom-right curvature shadow & top-left specular glint
  ctx.strokeStyle = 'rgba(10, 14, 22, 0.34)';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(bxPos, byPos, r - 0.8, 0.15 * Math.PI, 0.74 * Math.PI);
  ctx.stroke();

  ctx.fillStyle = PALETTE.WHITE;
  ctx.fillRect(Math.round(bxPos - 4), Math.round(byPos - 5), 2, 2);
}

export interface DrawRollingCaptureOrbParams {
  cx: number;
  cy: number;
  radius: number;
  rollOffsetRad: number;
  theme: PinballTheme;
  phase: 'WOBBLING' | 'CAUGHT';
  flashPulse?: boolean;
  outlineColor?: string;
}

/**
 * Shared Cyber-Tactical Containment Core orb for Capture Mode across all 5 tables.
 */
export function drawRollingCaptureOrb(
  ctx: CanvasRenderingContext2D,
  params: DrawRollingCaptureOrbParams,
): void {
  const {
    cx,
    cy,
    radius,
    rollOffsetRad,
    theme,
    phase,
    flashPulse = false,
    outlineColor = PALETTE.BLACK,
  } = params;

  const core = getCrewSyncCoreSpec(theme.id);
  const rollShiftX = rollOffsetRad * radius * 0.56;
  const rollHopY = -Math.abs(Math.sin(rollOffsetRad * 1.5)) * 2.2;
  const bx = cx + rollShiftX;
  const by = cy + rollHopY;

  ctx.save();
  ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
  ctx.beginPath();
  ctx.ellipse(bx, cy + radius * 0.92, radius * 0.78, radius * 0.24, 0, 0, Math.PI * 2);
  ctx.fill();

  // Outer rotating segmented containment ring
  const ringColor =
    phase === 'CAUGHT' ? '#38D98A' : flashPulse ? '#FFE066' : core.primary;
  ctx.strokeStyle = outlineColor;
  ctx.lineWidth = Math.max(4, radius * 0.22);
  ctx.beginPath();
  ctx.arc(bx, by, radius + 2.5, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = ringColor;
  ctx.lineWidth = Math.max(2, radius * 0.12);
  for (let i = 0; i < 4; i++) {
    const a0 = rollOffsetRad * 0.8 + i * (Math.PI / 2) + 0.16;
    const a1 = a0 + Math.PI / 2 - 0.32;
    ctx.beginPath();
    ctx.arc(bx, by, radius + 2.5, a0, a1);
    ctx.stroke();
  }

  ctx.fillStyle = outlineColor;
  ctx.beginPath();
  ctx.arc(bx, by, radius + 1.2, 0, Math.PI * 2);
  ctx.fill();

  drawCrewSyncCoreIcon(ctx, bx, by, radius, core.tierId, {
    rotationRad: rollOffsetRad * 0.65,
    scale: 1.04,
  });

  if (flashPulse) {
    ctx.save();
    ctx.globalAlpha = phase === 'CAUGHT' ? 0.38 : 0.24;
    ctx.fillStyle = phase === 'CAUGHT' ? '#38D98A' : PALETTE.WHITE;
    ctx.beginPath();
    ctx.arc(bx, by, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  ctx.fillStyle = PALETTE.WHITE;
  ctx.beginPath();
  ctx.arc(bx - radius * 0.38, by - radius * 0.40, Math.max(1.5, radius * 0.08), 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

/**
 * Draws a crisp 7px mini check-diamond badge next to already-captured specimens.
 */
export function drawCapturedMiniBadge(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
): void {
  const ibx = Math.round(cx);
  const iby = Math.round(cy);
  ctx.save();
  ctx.fillStyle = '#0B101D';
  ctx.beginPath();
  ctx.moveTo(ibx, iby - 4.5);
  ctx.lineTo(ibx + 4.5, iby);
  ctx.lineTo(ibx, iby + 4.5);
  ctx.lineTo(ibx - 4.5, iby);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#38D98A';
  ctx.beginPath();
  ctx.moveTo(ibx, iby - 3.0);
  ctx.lineTo(ibx + 3.0, iby);
  ctx.lineTo(ibx, iby + 3.0);
  ctx.lineTo(ibx - 3.0, iby);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}
