import { GAME_RULES } from '../config/constants';
import type { GameState } from '../game/GameState';
import { drawPixelText, formatTimerClock } from './PixelFont';

export type EmblemTableId = 'table1' | 'table2' | 'table3' | 'table4' | 'table5';

export interface EmblemSaverOptions {
  tableId: EmblemTableId;
  state: GameState;
  nowMs: number;
  cx?: number;
  cy?: number;
  outerR?: number;
}

interface EmblemThemePalette {
  haloInner: string;
  haloMid: string;
  trackOuter: string;
  trackOuterIdle: string;
  ringFull: string;
  ringLow: string;
  ringExpireBright: string;
  ringExpireDark: string;
  cavityActive: string;
  cavityIdle: string;
  outlineActive: string;
  outlineIdle: string;
  idleCore: string;
  timerColor: string;
  timerUrgent: string;
  idleLabelColor: string;
  shadowColor: string;
}

const EMBLEM_PALETTES: Record<EmblemTableId, EmblemThemePalette> = {
  table1: {
    haloInner: 'rgba(79, 212, 232, ',
    haloMid: 'rgba(32, 128, 196, 0.11)',
    trackOuter: 'rgba(92, 214, 232, 0.24)',
    trackOuterIdle: 'rgba(92, 214, 232, 0.13)',
    ringFull: '#6CD6DC',
    ringLow: '#2E9BD1',
    ringExpireBright: '#E8FCFF',
    ringExpireDark: '#D95D4E',
    cavityActive: 'rgba(12, 46, 78, 0.50)',
    cavityIdle: 'rgba(32, 118, 170, 0.16)',
    outlineActive: 'rgba(126, 234, 245, 0.72)',
    outlineIdle: 'rgba(92, 200, 224, 0.22)',
    idleCore: 'rgba(126, 234, 245, 0.18)',
    timerColor: '#8CECF5',
    timerUrgent: '#FF8A7A',
    idleLabelColor: 'rgba(158, 197, 214, 0.42)',
    shadowColor: '#0A1624',
  },
  table2: {
    haloInner: 'rgba(255, 168, 56, ',
    haloMid: 'rgba(230, 57, 46, 0.10)',
    trackOuter: 'rgba(255, 152, 66, 0.24)',
    trackOuterIdle: 'rgba(255, 152, 66, 0.14)',
    ringFull: '#FFE066',
    ringLow: '#FF7B25',
    ringExpireBright: '#FFF6B8',
    ringExpireDark: '#FF4D2E',
    cavityActive: 'rgba(92, 24, 14, 0.45)',
    cavityIdle: 'rgba(242, 92, 42, 0.14)',
    outlineActive: 'rgba(255, 184, 77, 0.68)',
    outlineIdle: 'rgba(255, 184, 77, 0.20)',
    idleCore: 'rgba(255, 224, 102, 0.18)',
    timerColor: '#FFE082',
    timerUrgent: '#FF8A5B',
    idleLabelColor: 'rgba(214, 176, 158, 0.42)',
    shadowColor: '#140504',
  },
  table3: {
    haloInner: 'rgba(255, 224, 102, ',
    haloMid: 'rgba(92, 225, 230, 0.11)',
    trackOuter: 'rgba(242, 201, 76, 0.24)',
    trackOuterIdle: 'rgba(242, 201, 76, 0.13)',
    ringFull: '#FFE066',
    ringLow: '#5CE1E6',
    ringExpireBright: '#FFFFFF',
    ringExpireDark: '#E04848',
    cavityActive: 'rgba(30, 42, 70, 0.54)',
    cavityIdle: 'rgba(242, 201, 76, 0.14)',
    outlineActive: 'rgba(255, 232, 118, 0.72)',
    outlineIdle: 'rgba(242, 201, 76, 0.22)',
    idleCore: 'rgba(255, 232, 118, 0.18)',
    timerColor: '#FFE066',
    timerUrgent: '#FF8080',
    idleLabelColor: 'rgba(168, 183, 204, 0.42)',
    shadowColor: '#070B14',
  },
  table4: {
    haloInner: 'rgba(140, 230, 115, ',
    haloMid: 'rgba(242, 201, 76, 0.10)',
    trackOuter: 'rgba(140, 230, 115, 0.24)',
    trackOuterIdle: 'rgba(140, 230, 115, 0.13)',
    ringFull: '#8CE673',
    ringLow: '#F2C94C',
    ringExpireBright: '#EBFFD6',
    ringExpireDark: '#D94B5A',
    cavityActive: 'rgba(18, 52, 28, 0.52)',
    cavityIdle: 'rgba(72, 194, 106, 0.15)',
    outlineActive: 'rgba(184, 245, 138, 0.68)',
    outlineIdle: 'rgba(140, 230, 115, 0.22)',
    idleCore: 'rgba(242, 201, 76, 0.18)',
    timerColor: '#B8F59A',
    timerUrgent: '#FF8A96',
    idleLabelColor: 'rgba(166, 199, 174, 0.42)',
    shadowColor: '#07170D',
  },
  table5: {
    haloInner: 'rgba(155, 176, 201, ',
    haloMid: 'rgba(114, 217, 230, 0.10)',
    trackOuter: 'rgba(155, 176, 201, 0.24)',
    trackOuterIdle: 'rgba(155, 176, 201, 0.13)',
    ringFull: '#72D9E6',
    ringLow: '#F0A848',
    ringExpireBright: '#E6FAFF',
    ringExpireDark: '#D94B4B',
    cavityActive: 'rgba(20, 29, 41, 0.56)',
    cavityIdle: 'rgba(155, 176, 201, 0.14)',
    outlineActive: 'rgba(114, 217, 230, 0.72)',
    outlineIdle: 'rgba(155, 176, 201, 0.22)',
    idleCore: 'rgba(240, 168, 72, 0.18)',
    timerColor: '#E6FAFF',
    timerUrgent: '#FF9A7A',
    idleLabelColor: 'rgba(159, 176, 199, 0.42)',
    shadowColor: '#0B1017',
  },
};

export function drawEmblemBallSaver(
  ctx: CanvasRenderingContext2D,
  opts: EmblemSaverOptions,
): void {
  const cx = opts.cx ?? 161;
  const cy = opts.cy ?? 734;
  const outerR = opts.outerR ?? 22;
  const state = opts.state;
  const p = EMBLEM_PALETTES[opts.tableId];
  const remaining = Math.max(0, state.ballSaverRemainingMs);
  const maxDuration = Math.max(1000, state.shopStore.getBallSaverDurationMs() + (state.easyMode ? GAME_RULES.EASY_MODE_BALL_SAVER_BONUS_MS : 0));
  const active = remaining > 0;
  const expiring = active && remaining <= 3500;
  const frac = Math.min(1, remaining / maxDuration);
  const pulse = 0.5 + 0.5 * Math.sin(opts.nowMs * (expiring ? 0.022 : 0.008));

  ctx.save();
  if (active) {
    const grad = ctx.createRadialGradient(cx, cy, 4, cx, cy, outerR + 10);
    grad.addColorStop(0, `${p.haloInner}${(0.18 + pulse * 0.14).toFixed(3)})`);
    grad.addColorStop(0.65, p.haloMid);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, outerR + 10, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.strokeStyle = active ? p.trackOuter : p.trackOuterIdle;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.arc(cx, cy, outerR, 0, Math.PI * 2);
  ctx.stroke();

  // 8 crisp radial tactical containment ticks around the ball-saver bezel
  ctx.strokeStyle = active ? p.outlineActive : p.outlineIdle;
  ctx.lineWidth = 1.4;
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * (outerR + 1.5), cy + Math.sin(a) * (outerR + 1.5));
    ctx.lineTo(cx + Math.cos(a) * (outerR + (i % 2 === 0 ? 4.5 : 3)), cy + Math.sin(a) * (outerR + (i % 2 === 0 ? 4.5 : 3)));
    ctx.stroke();
  }

  if (active) {
    ctx.strokeStyle = expiring
      ? pulse > 0.5
        ? p.ringExpireBright
        : p.ringExpireDark
      : frac > 0.35
        ? p.ringFull
        : p.ringLow;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.arc(cx, cy, outerR, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * frac);
    ctx.stroke();
  }

  // Unified Cyber-Tactical Hex-Shield cavity (replaces mismatched polygon emblems)
  ctx.fillStyle = active ? p.cavityActive : p.cavityIdle;
  ctx.strokeStyle = active ? p.outlineActive : p.outlineIdle;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 3;
    const hx = cx + Math.cos(a) * (outerR * 0.72);
    const hy = cy + Math.sin(a) * (outerR * 0.72);
    if (i === 0) ctx.moveTo(hx, hy);
    else ctx.lineTo(hx, hy);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  if (active) {
    const text = formatTimerClock(remaining);
    drawPixelText(ctx, text, cx, cy - 2.5, expiring ? p.timerUrgent : p.timerColor, 1, 'center');
  } else {
    drawPixelText(ctx, 'SAVE', cx, cy - 2.5, p.idleLabelColor, 1, 'center');
  }
  ctx.restore();
}
