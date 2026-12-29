import { BALL_CONFIG } from '../config/constants';
import { PALETTE } from '../config/palette';
import {
  createBallRollFromLegacyAngles,
  type BallRollOrientation,
} from '../game/BallRoll';
import type { BALL_COLOR_THEMES } from '../game/GameState';
import {
  drawCrewSyncCoreIcon,
  drawCrewSyncCoreProjected,
  getCrewSyncCoreSpec,
} from './CrewSyncBallSprites';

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

  // Crisp grounded drop shadow (identical silhouette across all 4 Crew Sync stages)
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

  const { px, py, pz, bx, by, bz } = roll;
  // Third orthonormal tangent vector E = B x P completes the 3D rotation frame
  const ex = by * pz - bz * py;
  const ey = bz * px - bx * pz;
  const ez = bx * py - by * px;

  ctx.save();
  ctx.beginPath();
  ctx.arc(bxPos, byPos, r, 0, Math.PI * 2);
  ctx.clip();

  // 1. Brushed stage-tinted metallic alloy sphere body
  const sphereGrad = ctx.createRadialGradient(
    bxPos - r * 0.28,
    byPos - r * 0.3,
    r * 0.08,
    bxPos,
    byPos,
    r * 1.08,
  );
  sphereGrad.addColorStop(0, core.light);
  sphereGrad.addColorStop(0.38, core.primary);
  sphereGrad.addColorStop(0.78, core.dark);
  sphereGrad.addColorStop(1, '#0A0F18');
  ctx.fillStyle = sphereGrad;
  ctx.fillRect(bxPos - r - 1, byPos - r - 1, (r + 1) * 2, (r + 1) * 2);

  // 2. 3D-projected rotating equator (E-B plane) and meridian (P-E plane) seam bands
  const drawSeamCircle = (
    ux: number,
    uy: number,
    uz: number,
    vx: number,
    vy: number,
    vz: number,
  ): void => {
    const segs = 24;
    const seamR = r * 0.96;

    const traceFront = (): void => {
      let drawing = false;
      ctx.beginPath();
      for (let i = 0; i <= segs; i++) {
        const a = (i / segs) * Math.PI * 2;
        const ca = Math.cos(a);
        const sa = Math.sin(a);
        const sz = ca * uz + sa * vz;
        if (sz >= -0.05) {
          const sx = bxPos + (ca * ux + sa * vx) * seamR;
          const sy = byPos + (ca * uy + sa * vy) * seamR;
          if (!drawing) {
            ctx.moveTo(sx, sy);
            drawing = true;
          } else {
            ctx.lineTo(sx, sy);
          }
        } else {
          drawing = false;
        }
      }
      ctx.stroke();
    };

    ctx.strokeStyle = 'rgba(8, 12, 20, 0.55)';
    ctx.lineWidth = 1.1;
    traceFront();

    ctx.save();
    ctx.globalAlpha = 0.35;
    ctx.strokeStyle = core.accent;
    ctx.lineWidth = 0.6;
    traceFront();
    ctx.restore();
  };

  drawSeamCircle(ex, ey, ez, bx, by, bz);
  drawSeamCircle(px, py, pz, ex, ey, ez);

  // 3. Dual-pole affine-projected Nano Banana core emblem (+P and -P)
  const patchR = r * 0.68;
  const centerScale = r * 0.56;
  for (const sign of [1, -1] as const) {
    const poleZ = sign * pz;
    if (poleZ <= 0.08) continue;
    const cx = bxPos + sign * px * centerScale;
    const cy = byPos + sign * py * centerScale;
    // Flip U axis on -P so the antipodal emblem stays right-side-up and unmirrored
    const uX = sign * ex;
    const uY = sign * ey;
    const limbAlpha = Math.min(1, (poleZ - 0.08) / 0.34);
    drawCrewSyncCoreProjected(
      ctx,
      core.tierId,
      uX * patchR,
      uY * patchR,
      bx * patchR,
      by * patchR,
      cx,
      cy,
      limbAlpha,
    );
  }

  // 4. Front-hemisphere rotating telemetry pips on both +B and -B poles
  for (const sign of [1, -1] as const) {
    const pipZ = sign * bz;
    if (pipZ <= 0.12) continue;
    const pipX = bxPos + sign * bx * r * 0.72;
    const pipY = byPos + sign * by * r * 0.72;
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
