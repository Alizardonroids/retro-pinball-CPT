import { HUD_HEIGHT } from '../config/constants';
import { drawPixelText, measurePixelTextWidth } from './PixelFont';

export interface MissionFeatureAnchor {
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  readonly arrowDir?: 'up' | 'down' | 'left' | 'right';
}

/**
 * Draws pulsing world-space target rings, corner reticle brackets, and bouncing
 * directional chevrons around the playfield feature required for the next mission task.
 * Uses zero shadowBlur for 60fps mobile Canvas 2D performance.
 */
export function renderMissionBeaconsWorld(
  ctx: CanvasRenderingContext2D,
  anchors: readonly MissionFeatureAnchor[],
  _featureLabel: string,
  timeMs: number,
): void {
  if (anchors.length === 0) return;
  const pulse = 0.5 + 0.5 * Math.sin(timeMs * 0.0085);
  const fastPulse = Math.floor(timeMs / 240) % 2 === 0;
  const bounce = Math.sin(timeMs * 0.011) * 4.5;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  for (const a of anchors) {
    const r = a.radius + pulse * 6;
    const bracketR = a.radius + 7 + pulse * 3;
    const arm = Math.max(5, Math.min(9, a.radius * 0.42));

    // Soft expanding target ring
    ctx.strokeStyle = fastPulse ? 'rgba(255, 224, 102, 0.92)' : 'rgba(62, 196, 212, 0.85)';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.arc(a.x, a.y, r, 0, Math.PI * 2);
    ctx.stroke();

    // Inner tight accent ring
    ctx.strokeStyle = 'rgba(255, 248, 204, 0.45)';
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.arc(a.x, a.y, Math.max(4, a.radius + 1), 0, Math.PI * 2);
    ctx.stroke();

    // Four crisp corner targeting brackets
    ctx.strokeStyle = fastPulse ? '#FFF6B8' : '#FFE066';
    ctx.lineWidth = 1.8;
    const corners: readonly [number, number][] = [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ];
    for (const [sx, sy] of corners) {
      const cx = a.x + sx * bracketR;
      const cy = a.y + sy * bracketR;
      ctx.beginPath();
      ctx.moveTo(cx - sx * arm, cy);
      ctx.lineTo(cx, cy);
      ctx.lineTo(cx, cy - sy * arm);
      ctx.stroke();
    }

    // Animated directional chevron pointing into the target anchor
    const dir = a.arrowDir ?? 'down';
    const dist = a.radius + 13 + bounce;
    let tipX = a.x;
    let tipY = a.y - dist;
    let dx1 = -5;
    let dy1 = -6;
    let dx2 = 5;
    let dy2 = -6;
    if (dir === 'up') {
      tipY = a.y + dist;
      dy1 = 6;
      dy2 = 6;
    } else if (dir === 'left') {
      tipX = a.x + dist;
      tipY = a.y;
      dx1 = 6;
      dy1 = -5;
      dx2 = 6;
      dy2 = 5;
    } else if (dir === 'right') {
      tipX = a.x - dist;
      tipY = a.y;
      dx1 = -6;
      dy1 = -5;
      dx2 = -6;
      dy2 = 5;
    }

    ctx.strokeStyle = '#080E18';
    ctx.lineWidth = 3.8;
    ctx.beginPath();
    ctx.moveTo(tipX + dx1, tipY + dy1);
    ctx.lineTo(tipX, tipY);
    ctx.lineTo(tipX + dx2, tipY + dy2);
    ctx.stroke();

    ctx.strokeStyle = fastPulse ? '#FFE066' : '#7EE0F0';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(tipX + dx1, tipY + dy1);
    ctx.lineTo(tipX, tipY);
    ctx.lineTo(tipX + dx2, tipY + dy2);
    ctx.stroke();
  }

  ctx.restore();
}

/**
 * Draws a compact screen-space directional edge indicator when ALL active
 * mission target anchors sit above or below the current camera viewport.
 */
export function renderMissionEdgeIndicator(
  ctx: CanvasRenderingContext2D,
  anchors: readonly MissionFeatureAnchor[],
  featureLabel: string,
  cameraY: number,
  viewWidth: number,
  viewHeight: number,
  timeMs: number,
): void {
  if (anchors.length === 0) return;

  const viewTop = cameraY + 18;
  const viewBottom = cameraY + viewHeight - 36;

  let anyVisible = false;
  let aboveCount = 0;
  let belowCount = 0;
  for (const a of anchors) {
    if (a.y + a.radius >= viewTop && a.y - a.radius <= viewBottom) {
      anyVisible = true;
      break;
    }
    if (a.y < viewTop) aboveCount += 1;
    else belowCount += 1;
  }
  if (anyVisible) return;

  const isAbove = aboveCount >= belowCount;
  const pulse = Math.floor(timeMs / 260) % 2 === 0;
  const text = `${isAbove ? '▲' : '▼'} SHOOT ${featureLabel}`;
  const pillW = Math.min(viewWidth - 20, measurePixelTextWidth(text, 1) + 18);
  const pillH = 16;
  const pillX = Math.round((viewWidth - pillW) / 2);
  const pillY = isAbove ? HUD_HEIGHT + 24 : HUD_HEIGHT + viewHeight - 58;

  ctx.save();
  ctx.fillStyle = pulse ? 'rgba(64, 48, 8, 0.92)' : 'rgba(14, 28, 46, 0.92)';
  ctx.fillRect(pillX, pillY, pillW, pillH);
  ctx.strokeStyle = pulse ? '#FFE066' : '#3EC4D4';
  ctx.lineWidth = 1.4;
  ctx.strokeRect(pillX + 0.5, pillY + 0.5, pillW - 1, pillH - 1);

  drawPixelText(
    ctx,
    text,
    viewWidth / 2,
    pillY + 5,
    pulse ? '#FFF6B8' : '#A8ECFA',
    1,
    'center',
    '#080E18',
  );
  ctx.restore();
}
