import {
  drawCrewSyncCoreIcon,
  getCrewSyncCoreSpec,
  type CrewSyncTierId,
} from './CrewSyncBallSprites';
import { drawPixelText } from './PixelFont';

export interface ArcLetterThemeOptions {
  cx?: number;
  arcCenterY?: number;
  arcRadius?: number;
  orbRadius?: number;
  litLaneCount: number;
  arcActivated: boolean;
  nowMs: number;
  outlineColor: string;
  trimIdleColor: string;
  trimActiveColor: string;
  unlitBottomColor: string;
  unlitCenterColor: string;
  unlitTextColor: string;
  litRimColor: string;
  ribbonAlpha?: number;
  unlitTopColors?: readonly [string, string, string, string];
  strobeFlashColor?: string;
  /** Table-specific 4-letter code (HUNT, VULN, DFIR, SYNC, GRID). */
  letters?: readonly [string, string, string, string];
}

const CORE_TIER_ORDER: readonly CrewSyncTierId[] = [
  'tier-1',
  'tier-2',
  'tier-3',
  'tier-4',
] as const;

const ANGLES_DEG = [-28, -9.5, 9.5, 28] as const;
const DEFAULT_LETTERS: readonly [string, string, string, string] = ['S', 'Y', 'N', 'C'];

function drawOctagonPath(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
): void {
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = Math.PI / 8 + (i * Math.PI) / 4;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

/**
 * Shared 4-socket Cyber-Tactical Energy Core stage insert arc.
 * Displays the 4 Crew Sync Nano Banana sprites paired with each table's
 * 4-letter mission code (HUNT, VULN, DFIR, SYNC, GRID).
 * Lights sequentially by total lit bottom lanes so flipper lane-rotation never
 * cycles the graphic.
 */
export function drawArcLetterPanel(
  ctx: CanvasRenderingContext2D,
  opts: ArcLetterThemeOptions,
): void {
  const cx = opts.cx ?? 161;
  const arcCenterY = opts.arcCenterY ?? 748;
  const arcRadius = opts.arcRadius ?? 112;
  const r = opts.orbRadius ?? 10.8;
  const now = opts.nowMs;
  const arcActivated = opts.arcActivated;
  const strobeOn = Math.floor(now / 130) % 2 === 0;
  const pulse = 0.5 + 0.5 * Math.sin(now * 0.014);
  const litTotal = arcActivated ? 4 : Math.max(0, Math.min(4, opts.litLaneCount));
  const strobeColor = opts.strobeFlashColor ?? '#FFE066';
  const letters = opts.letters ?? DEFAULT_LETTERS;

  ctx.save();

  const startRad = (-90 - 34) * (Math.PI / 180);
  const endRad = (-90 + 34) * (Math.PI / 180);
  const ribbonWidth = r >= 10.6 ? 30 : 28;
  const trimOffset = ribbonWidth * 0.5 - 0.5;

  ctx.strokeStyle = opts.outlineColor;
  ctx.lineWidth = ribbonWidth;
  ctx.lineCap = 'round';
  ctx.globalAlpha = opts.ribbonAlpha ?? 0.56;
  ctx.beginPath();
  ctx.arc(cx, arcCenterY, arcRadius, startRad, endRad);
  ctx.stroke();
  ctx.globalAlpha = 1;

  ctx.strokeStyle = arcActivated && strobeOn ? opts.trimActiveColor : opts.trimIdleColor;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(cx, arcCenterY, arcRadius + trimOffset, startRad, endRad);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, arcCenterY, arcRadius - trimOffset, startRad, endRad);
  ctx.stroke();

  for (let i = 0; i < 4; i++) {
    const lit = i < litTotal;
    const deg = ANGLES_DEG[i];
    const rad = (-90 + deg) * (Math.PI / 180);
    const ox = Math.round(cx + Math.cos(rad) * arcRadius);
    const oy = Math.round(arcCenterY + Math.sin(rad) * arcRadius);
    const core = getCrewSyncCoreSpec(CORE_TIER_ORDER[i]);

    // Crisp outer glow ring when lit or activated (zero shadowBlur)
    if (lit || arcActivated) {
      ctx.globalAlpha = arcActivated && strobeOn ? 0.42 : 0.18 + pulse * 0.14;
      ctx.fillStyle = arcActivated && strobeOn ? strobeColor : core.primary;
      drawOctagonPath(ctx, ox, oy, r + 4.8);
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    // Armored octagonal socket bezel
    ctx.fillStyle = opts.outlineColor;
    drawOctagonPath(ctx, ox, oy, r + 2.0);
    ctx.fill();

    // Inner recessed core housing
    ctx.fillStyle = lit ? core.dark : opts.unlitBottomColor;
    ctx.beginPath();
    ctx.arc(ox, oy, r, 0, Math.PI * 2);
    ctx.fill();

    // Crew Sync Nano Banana Energy Core sprite inside socket
    drawCrewSyncCoreIcon(ctx, ox, oy, r - 0.5, core.tierId, {
      scale: 1.06,
      alpha: lit ? 1 : 0.46,
      dimmed: !lit,
    });

    // Rim highlight in core color when lit, muted border when offline
    ctx.strokeStyle = lit ? (arcActivated && strobeOn ? opts.litRimColor : core.primary) : opts.unlitCenterColor;
    ctx.lineWidth = lit ? 1.5 : 1.0;
    drawOctagonPath(ctx, ox, oy, r + 0.9);
    ctx.stroke();

    // Crisp high-contrast letter badge centered over the core
    const boxW = 9;
    const boxH = 10;
    ctx.fillStyle = lit ? 'rgba(6, 10, 18, 0.86)' : 'rgba(8, 12, 20, 0.72)';
    ctx.fillRect(ox - boxW / 2, oy - boxH / 2, boxW, boxH);
    ctx.strokeStyle = lit ? core.accent : 'rgba(130, 150, 175, 0.35)';
    ctx.lineWidth = 0.9;
    ctx.strokeRect(ox - boxW / 2 + 0.4, oy - boxH / 2 + 0.4, boxW - 0.8, boxH - 0.8);

    drawPixelText(
      ctx,
      letters[i],
      ox,
      oy - 2.5,
      lit ? '#FFFFFF' : opts.unlitTextColor,
      1,
      'center',
    );
  }

  ctx.restore();
}
