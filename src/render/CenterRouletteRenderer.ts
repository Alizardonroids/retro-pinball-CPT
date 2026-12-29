import type { BallRollOrientation } from '../game/BallRoll';
import { drawPinball, type PinballTheme } from './BallRenderer';
import { drawCyberRouletteHub } from './CrewSyncBallSprites';
import { drawPixelText } from './PixelFont';

export interface CenterRouletteSlice {
  readonly id: string;
  readonly label: string;
  readonly color: string;
}

export interface CenterRouletteRenderState {
  x: number;
  y: number;
  phase: 'IDLE' | 'ACTIVE' | 'SUCKING' | 'ROULETTE' | 'REVEAL' | 'SPITTING';
  timerMs: number;
  spinPhase: number;
  ballCaptured: boolean;
  ballDepth: number;
  wheelAngle: number;
  currentIndex: number;
  selectedIndex: number;
  brakeUsed: boolean;
  flashMs: number;
}

export interface CenterRouletteTheme {
  vortexName: string;
  bgDark: string;
  bgFlash: string;
  coreColor: string;
  ringColors: readonly [string, string, string, string];
  armMain: string;
  armAlt: string;
  sparkMain: string;
  sparkAlt: string;
  rimIdle: string;
  rimReveal: string;
  textAccent: string;
}

export function drawCenterBonusRoulette(
  ctx: CanvasRenderingContext2D,
  rState: CenterRouletteRenderState,
  options: readonly CenterRouletteSlice[],
  theme: CenterRouletteTheme,
  timeSec: number,
  capturedBall?: {
    x: number;
    y: number;
    vx: number;
    vy: number;
    roll?: BallRollOrientation;
    rollAngle?: number;
    rollPhase?: number;
    ballTheme: PinballTheme;
  } | null,
): void {
  if (rState.phase === 'IDLE') return;

  const cx = rState.x;
  const cy = rState.y;
  const r = 52;
  const pulse = Math.floor(timeSec * 7) % 2 === 0;

  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  if (rState.phase === 'ACTIVE' || rState.phase === 'SUCKING' || rState.phase === 'SPITTING') {
    ctx.strokeStyle = pulse ? theme.rimReveal : theme.rimIdle;
    ctx.lineWidth = rState.phase === 'ACTIVE' ? 2.6 : 3.4;
    ctx.globalAlpha = rState.phase === 'ACTIVE' ? 0.88 : 1;
    ctx.beginPath();
    ctx.arc(cx, cy, r + 4, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;

    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.clip();

    ctx.fillStyle = rState.flashMs > 0 ? theme.bgFlash : theme.bgDark;
    ctx.globalAlpha = rState.phase === 'ACTIVE' ? 0.88 : 0.96;
    ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
    ctx.globalAlpha = 1;

    const ringRadii = [46, 34, 23, 13];
    for (let i = 0; i < ringRadii.length; i++) {
      const wobble = Math.sin(rState.spinPhase * 2 + i * 1.4) * 1.5;
      ctx.fillStyle = theme.ringColors[i];
      ctx.beginPath();
      ctx.arc(cx, cy, ringRadii[i] + wobble, 0, Math.PI * 2);
      ctx.fill();
    }

    for (let arm = 0; arm < 4; arm++) {
      const baseAng = rState.spinPhase + (arm * Math.PI) / 2;
      const isMain = arm % 2 === 0;
      ctx.strokeStyle = isMain ? theme.armMain : theme.armAlt;
      ctx.lineWidth = isMain ? 3.2 : 2.2;
      ctx.beginPath();
      for (let step = 0; step <= 14; step++) {
        const f = step / 14;
        const rad = 8 + f * (r - 8);
        const ang = baseAng - f * 2.45;
        const px = cx + Math.cos(ang) * rad;
        const py = cy + Math.sin(ang) * rad;
        if (step === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }

    for (let b = 0; b < 6; b++) {
      const phase = (((rState.spinPhase * 0.45 + b / 6) % 1) + 1) % 1;
      const rad = (1 - phase) * (r - 10) + 7;
      const ang = rState.spinPhase * 1.4 + b * 1.05 - phase * 2.4;
      ctx.fillStyle = b % 2 === 0 ? theme.sparkMain : theme.sparkAlt;
      ctx.globalAlpha = 0.85 * (1 - phase * 0.4);
      ctx.fillRect(
        Math.round(cx + Math.cos(ang) * rad - 1.5),
        Math.round(cy + Math.sin(ang) * rad - 1.5),
        3,
        3,
      );
    }
    ctx.globalAlpha = 1;

    ctx.fillStyle = theme.coreColor;
    ctx.beginPath();
    ctx.arc(cx, cy, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = theme.armMain;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    if (rState.ballCaptured && capturedBall && (rState.phase === 'SUCKING' || rState.phase === 'SPITTING')) {
      const scale = Math.max(0.32, 1 - rState.ballDepth * 0.68);
      ctx.save();
      ctx.translate(capturedBall.x, capturedBall.y);
      ctx.scale(scale, scale);
      ctx.translate(-capturedBall.x, -capturedBall.y);
      drawPinball(ctx, {
        x: capturedBall.x,
        y: capturedBall.y,
        vx: capturedBall.vx,
        vy: capturedBall.vy,
        ballRoll: capturedBall.roll,
        ballRollAngle: capturedBall.rollAngle,
        ballRollPhase: capturedBall.rollPhase,
        theme: capturedBall.ballTheme,
        elevatedOnRamp: false,
      });
      ctx.restore();
    }

    if (rState.phase === 'SPITTING') {
      const burstProg = Math.min(1, rState.timerMs / 240);
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 3.2 * (1 - burstProg * 0.5);
      ctx.globalAlpha = 1 - burstProg * 0.5;
      ctx.beginPath();
      ctx.arc(cx, cy, 12 + burstProg * 40, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    ctx.restore();

    if (rState.phase === 'ACTIVE') {
      drawPixelText(
        ctx,
        pulse ? 'ROULETTE' : theme.vortexName,
        cx,
        cy - 34,
        pulse ? '#FFFFFF' : theme.textAccent,
        1,
        'center',
        theme.coreColor,
      );
    }

    ctx.restore();
    return;
  }

  // === ROULETTE & REVEAL PHASE: 6-SLICE BONUS WHEEL ===
  const count = Math.max(1, options.length);
  const slice = (Math.PI * 2) / count;
  const isReveal = rState.phase === 'REVEAL';

  ctx.fillStyle = theme.coreColor;
  ctx.beginPath();
  ctx.arc(cx, cy, r + 5, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = isReveal ? (pulse ? '#FFFFFF' : theme.rimReveal) : theme.rimIdle;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(cx, cy, r + 4, 0, Math.PI * 2);
  ctx.stroke();

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rState.wheelAngle);
  for (let i = 0; i < count; i++) {
    const opt = options[i];
    const a0 = i * slice - slice * 0.5;
    const a1 = a0 + slice;
    const selected = i === (isReveal ? rState.selectedIndex : rState.currentIndex);

    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, r, a0, a1);
    ctx.closePath();
    ctx.fillStyle = selected && isReveal ? (pulse ? '#FFF8CC' : opt.color) : opt.color;
    ctx.fill();
    ctx.strokeStyle = theme.coreColor;
    ctx.lineWidth = 1.6;
    ctx.stroke();

    ctx.save();
    ctx.rotate(i * slice);
    drawPixelText(ctx, opt.label, r * 0.59, -2.5, selected && isReveal ? '#0B1017' : '#FFFFFF', 0.9, 'center', '#070B14');
    ctx.restore();
  }
  ctx.restore();

  // Center Cyber-Tactical Energy Core hub
  drawCyberRouletteHub(ctx, cx, cy, 13, capturedBall?.ballTheme.id ?? 'tier-1', {
    outlineColor: theme.coreColor,
    pulseHighlight: isReveal && pulse,
  });

  // Top pointer triangle
  ctx.fillStyle = '#FFE066';
  ctx.strokeStyle = theme.coreColor;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(cx, cy - r + 4);
  ctx.lineTo(cx - 6, cy - r - 8);
  ctx.lineTo(cx + 6, cy - r - 8);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  if (isReveal) {
    const won = options[rState.selectedIndex] ?? options[0];
    drawPixelText(ctx, won.label, cx, cy + r + 8, theme.rimReveal, 1.1, 'center', theme.coreColor);
  } else if (!rState.brakeUsed) {
    drawPixelText(ctx, pulse ? 'FLIP=BRAKE' : 'SPINNING!', cx, cy + r + 8, theme.textAccent, 1, 'center', theme.coreColor);
  }

  ctx.restore();
}
