import { BALL_CONFIG, CANVAS_HEIGHT, CANVAS_WIDTH } from '../config/constants';
import { TABLE_CATALOG, type TableSlotId } from '../config/tables';
import { createBallRoll, resetBallRoll, stepBallRoll } from '../game/BallRoll';
import { drawPinball, type PinballTheme } from './BallRenderer';
import { drawCrispFlipper } from './FlipperRenderer';
import { drawMissionEmblemCanvas } from './MissionEmblemRenderer';

const ATTRACT_BALL_THEMES: readonly PinballTheme[] = [
  {
    id: 'tier-1',
    name: 'FORMING',
    topColor: '#38D4EC',
    bottomColor: '#12263A',
    bottomShade: '#0B1826',
    bannerColor: '#38D4EC',
  },
  {
    id: 'tier-2',
    name: 'STORMING',
    topColor: '#FF8C2E',
    bottomColor: '#291811',
    bottomShade: '#190E09',
    bannerColor: '#FF8C2E',
  },
  {
    id: 'tier-3',
    name: 'NORMING',
    topColor: '#38D98A',
    bottomColor: '#0E2820',
    bottomShade: '#081A14',
    bannerColor: '#F2C94C',
  },
  {
    id: 'tier-4',
    name: 'PERFORMING',
    topColor: '#A855F7',
    bottomColor: '#1E1133',
    bottomShade: '#120920',
    bannerColor: '#A855F7',
  },
];

interface AttractParticle {
  element: TableSlotId;
  color: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  phase: number;
}

interface MatrixColumn {
  x: number;
  y: number;
  speed: number;
  length: number;
  seed: number;
  color: string;
}

const ELEMENT_ORDER: readonly TableSlotId[] = ['table1', 'table2', 'table3', 'table4', 'table5'];

function buildMatrixColumns(): MatrixColumn[] {
  const cols: MatrixColumn[] = [];
  const spacing = 14;
  const count = Math.floor(CANVAS_WIDTH / spacing);
  const colors = ['#38D4EC', '#38D98A', '#5CE1E6'];
  for (let i = 0; i < count; i++) {
    const seedA = ((i * 89 + 17) % 97) / 97;
    const seedB = ((i * 53 + 29) % 83) / 83;
    cols.push({
      x: 9 + i * spacing,
      y: seedA * (CANVAS_HEIGHT + 220) - 110,
      speed: 24 + seedB * 34,
      length: 10 + (i % 8),
      seed: i * 131 + 17,
      color: colors[i % colors.length],
    });
  }
  return cols;
}

function buildInitialParticles(): AttractParticle[] {
  const list: AttractParticle[] = [];
  for (let i = 0; i < 20; i++) {
    const element = ELEMENT_ORDER[i % ELEMENT_ORDER.length];
    const spec = TABLE_CATALOG.find((t) => t.id === element) ?? TABLE_CATALOG[0];
    // Deterministic seeded scatter across the 360x640 stage (4 miniature orb emblems per table)
    const seedA = ((i * 73 + 19) % 100) / 100;
    const seedB = ((i * 137 + 41) % 100) / 100;
    const seedC = ((i * 53 + 7) % 100) / 100;
    list.push({
      element,
      color: spec.accentColor,
      x: 20 + seedA * (CANVAS_WIDTH - 40),
      y: 28 + seedB * (CANVAS_HEIGHT - 56),
      vx: (seedC - 0.5) * 10,
      vy: -(9 + seedA * 9),
      size: 7.2 + (i % 4) * 1.1,
      phase: seedA * Math.PI * 2,
    });
  }
  return list;
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return `rgba(62, 196, 212, ${alpha})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/**
 * Pure 360x640 Canvas 2D arcade attract scene capturing all 5 CPT missions:
 * pronounced Matrix binary rain, drifting miniature mission orb emblems,
 * 5 orbiting tactical mission medallions, a central 3D rolling Crew Sync ball,
 * and snapping retro flippers.
 */
export class TitleAttractRenderer {
  private readonly particles: AttractParticle[] = buildInitialParticles();
  private readonly matrixColumns: MatrixColumn[] = buildMatrixColumns();
  private readonly attractBallRoll = createBallRoll();
  private startBurstTimerMs = 0;
  private lastStageIdx = 0;
  private stageFlashMs = 0;

  triggerStartBurst(): void {
    this.startBurstTimerMs = 260;
  }

  reset(): void {
    this.startBurstTimerMs = 0;
    this.stageFlashMs = 0;
    resetBallRoll(this.attractBallRoll);
  }

  render(
    ctx: CanvasRenderingContext2D,
    nowMs: number,
    dtMs: number,
    crtScanlines: boolean,
  ): void {
    const dtSec = Math.min(0.05, Math.max(0, dtMs / 1000));
    if (this.startBurstTimerMs > 0) {
      this.startBurstTimerMs = Math.max(0, this.startBurstTimerMs - dtMs);
    }
    if (this.stageFlashMs > 0) {
      this.stageFlashMs = Math.max(0, this.stageFlashMs - dtMs);
    }

    const orbitCx = 180;
    const orbitCy = 276;
    const orbitRx = 96;
    const orbitRy = 68;
    const baseOrbitAngle = nowMs * 0.00038;

    // 1. Deep arcade cabinet backdrop + subtle retro pixel grid
    const bgGrad = ctx.createRadialGradient(orbitCx, orbitCy, 24, orbitCx, orbitCy, 360);
    bgGrad.addColorStop(0, '#132442');
    bgGrad.addColorStop(0.55, '#0B1528');
    bgGrad.addColorStop(1, '#050A14');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

    ctx.strokeStyle = 'rgba(140, 185, 230, 0.045)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let gx = 0; gx <= CANVAS_WIDTH; gx += 24) {
      ctx.moveTo(gx + 0.5, 0);
      ctx.lineTo(gx + 0.5, CANVAS_HEIGHT);
    }
    for (let gy = 0; gy <= CANVAS_HEIGHT; gy += 24) {
      ctx.moveTo(0, gy + 0.5);
      ctx.lineTo(CANVAS_WIDTH, gy + 0.5);
    }
    ctx.stroke();

    // 1b. Subtle vertical Matrix-style streaming binary code behind rings & orbs
    this.updateAndDrawMatrixRain(ctx, nowMs, dtSec);

    // 2. Five slowly rotating translucent elemental aura slices
    const wedgeCount = TABLE_CATALOG.length;
    const wedgeSpan = (Math.PI * 2) / wedgeCount;
    for (let i = 0; i < wedgeCount; i++) {
      const spec = TABLE_CATALOG[i];
      const angle = baseOrbitAngle + i * wedgeSpan - Math.PI * 0.5;
      // Brighten gently when this element's medallion sweeps near top-center (-PI/2)
      const topProximity = Math.max(0, Math.cos(angle + Math.PI * 0.5));
      const alpha = (spec.status === 'playable' ? 0.14 : 0.09) + topProximity * 0.09;

      ctx.save();
      ctx.beginPath();
      ctx.moveTo(orbitCx, orbitCy);
      ctx.arc(orbitCx, orbitCy, 270, angle - wedgeSpan * 0.46, angle + wedgeSpan * 0.46);
      ctx.closePath();
      const wedgeGrad = ctx.createRadialGradient(orbitCx, orbitCy, 16, orbitCx, orbitCy, 260);
      wedgeGrad.addColorStop(0, hexToRgba(spec.accentColor, alpha * 1.4));
      wedgeGrad.addColorStop(0.65, hexToRgba(spec.accentColor, alpha * 0.45));
      wedgeGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = wedgeGrad;
      ctx.fill();
      ctx.restore();
    }

    // 3. Drifting miniature tactical orb emblems (4 per mission table)
    this.updateAndDrawParticles(ctx, nowMs, dtSec);

    // 4. Orbit ring track + 20 blinking chase LEDs cycling all 5 table accents
    ctx.save();
    ctx.strokeStyle = 'rgba(200, 224, 248, 0.16)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.ellipse(orbitCx, orbitCy, orbitRx, orbitRy, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(10, 18, 32, 0.72)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(orbitCx, orbitCy, orbitRx, orbitRy, 0, 0, Math.PI * 2);
    ctx.stroke();

    const chaseStep = Math.floor(nowMs / 130);
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * Math.PI * 2;
      const lx = orbitCx + Math.cos(a) * orbitRx;
      const ly = orbitCy + Math.sin(a) * orbitRy;
      const spec = TABLE_CATALOG[i % TABLE_CATALOG.length];
      const lit = (i + chaseStep) % 4 === 0;
      ctx.fillStyle = lit ? spec.accentColor : hexToRgba(spec.accentColor, 0.25);
      ctx.beginPath();
      ctx.arc(lx, ly, lit ? 2.4 : 1.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // 5. Center 3D rolling Crew Sync Core cycling FORMING -> STORMING -> NORMING -> PERFORMING
    const stageIdx = Math.floor(nowMs / 3200) % ATTRACT_BALL_THEMES.length;
    if (stageIdx !== this.lastStageIdx) {
      this.lastStageIdx = stageIdx;
      this.stageFlashMs = 360;
    }
    const activeTheme = ATTRACT_BALL_THEMES[stageIdx] ?? ATTRACT_BALL_THEMES[0];
    const ballY = orbitCy + Math.sin(nowMs * 0.0032) * 3.5;

    const haloGrad = ctx.createRadialGradient(orbitCx, ballY, 8, orbitCx, ballY, 44);
    haloGrad.addColorStop(0, hexToRgba(activeTheme.bannerColor, 0.42));
    haloGrad.addColorStop(0.6, hexToRgba(activeTheme.bannerColor, 0.14));
    haloGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = haloGrad;
    ctx.beginPath();
    ctx.arc(orbitCx, ballY, 44, 0, Math.PI * 2);
    ctx.fill();

    if (this.stageFlashMs > 0) {
      const t = 1 - this.stageFlashMs / 360;
      ctx.strokeStyle = hexToRgba('#FFF6C2', (1 - t) * 0.85);
      ctx.lineWidth = 2.5 * (1 - t) + 0.5;
      ctx.beginPath();
      ctx.arc(orbitCx, ballY, 20 + t * 34, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Advance true 3D tumbling orientation with gentle figure-8 synthetic velocity
    stepBallRoll(
      this.attractBallRoll,
      Math.cos(nowMs * 0.0011) * dtSec * 14,
      Math.sin(nowMs * 0.0017) * dtSec * 18,
      BALL_CONFIG.radius,
    );

    ctx.save();
    ctx.translate(orbitCx, ballY);
    ctx.scale(2.35, 2.35);
    drawPinball(ctx, {
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      ballRoll: this.attractBallRoll,
      theme: activeTheme,
    });
    ctx.restore();

    // 6. Five orbiting iconic Table Specimen medallions (back-to-front by Y for depth)
    const nodes = TABLE_CATALOG.map((spec, idx) => {
      const angle = baseOrbitAngle + idx * wedgeSpan - Math.PI * 0.5;
      return {
        spec,
        x: orbitCx + Math.cos(angle) * orbitRx,
        y: orbitCy + Math.sin(angle) * orbitRy,
      };
    }).sort((a, b) => a.y - b.y);

    for (const node of nodes) {
      this.drawOrbitMedallion(ctx, node.spec.id, node.spec.accentColor, node.spec.status === 'playable', node.x, node.y, nowMs);
    }

    // 7. Snapping retro pinball flipper bay + angled metallic rails (y = 432)
    this.drawAttractFlipperBay(ctx, nowMs);

    // 8. Top & bottom contrast vignettes so DOM marquee and CTA stay razor-sharp
    const topVig = ctx.createLinearGradient(0, 0, 0, 146);
    topVig.addColorStop(0, 'rgba(5, 10, 20, 0.92)');
    topVig.addColorStop(0.75, 'rgba(5, 10, 20, 0.55)');
    topVig.addColorStop(1, 'rgba(5, 10, 20, 0)');
    ctx.fillStyle = topVig;
    ctx.fillRect(0, 0, CANVAS_WIDTH, 146);

    const botVig = ctx.createLinearGradient(0, 472, 0, CANVAS_HEIGHT);
    botVig.addColorStop(0, 'rgba(5, 10, 20, 0)');
    botVig.addColorStop(0.32, 'rgba(5, 10, 20, 0.72)');
    botVig.addColorStop(1, 'rgba(5, 10, 20, 0.96)');
    ctx.fillStyle = botVig;
    ctx.fillRect(0, 472, CANVAS_WIDTH, CANVAS_HEIGHT - 472);

    // 9. Optional CRT scanlines matching live gameplay setting
    if (crtScanlines) {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.16)';
      for (let sy = 0; sy < CANVAS_HEIGHT; sy += 3) {
        ctx.fillRect(0, sy, CANVAS_WIDTH, 1);
      }
    }
  }

  private updateAndDrawMatrixRain(
    ctx: CanvasRenderingContext2D,
    nowMs: number,
    dtSec: number,
  ): void {
    const stepY = 10;
    const tick = Math.floor(nowMs / 200);
    ctx.save();
    ctx.font = '700 9px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const col of this.matrixColumns) {
      col.y += col.speed * dtSec;
      const maxSpan = CANVAS_HEIGHT + col.length * stepY + 28;
      if (col.y > maxSpan) {
        col.y = -stepY * 2;
      }
      for (let j = 0; j < col.length; j++) {
        const gy = col.y - j * stepY;
        if (gy < -10 || gy > CANVAS_HEIGHT + 10) continue;
        const bit = ((col.seed + j * 13 + (j === 0 ? tick : Math.floor(tick / 2))) & 1) === 0 ? '0' : '1';
        const fade = 1 - j / col.length;
        if (j === 0) {
          ctx.fillStyle = '#E6FEFF';
          ctx.globalAlpha = 0.58;
        } else if (j === 1) {
          ctx.fillStyle = '#9DF5FF';
          ctx.globalAlpha = 0.42;
        } else {
          ctx.fillStyle = col.color;
          ctx.globalAlpha = 0.09 + fade * 0.29;
        }
        ctx.fillText(bit, col.x, Math.round(gy));
      }
    }
    ctx.restore();
  }

  private updateAndDrawParticles(
    ctx: CanvasRenderingContext2D,
    nowMs: number,
    dtSec: number,
  ): void {
    for (const p of this.particles) {
      p.x += (p.vx + Math.sin(nowMs * 0.0018 + p.phase) * 7) * dtSec;
      p.y += p.vy * dtSec;

      const pad = p.size + 6;
      if (p.y < -pad) p.y = CANVAS_HEIGHT + pad;
      if (p.y > CANVAS_HEIGHT + pad) p.y = -pad;
      if (p.x < -pad) p.x = CANVAS_WIDTH + pad;
      if (p.x > CANVAS_WIDTH + pad) p.x = -pad;

      const pulse = 0.38 + 0.3 * Math.sin(nowMs * 0.0038 + p.phase);
      ctx.save();
      ctx.globalAlpha = pulse;

      // Soft outer halo ring
      ctx.fillStyle = hexToRgba(p.color, 0.2);
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size + 2.5, 0, Math.PI * 2);
      ctx.fill();

      // Dark miniature orb disc + crisp mission accent border
      ctx.fillStyle = '#0A1322';
      ctx.strokeStyle = p.color;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Shared tactical mission emblem scaled cleanly inside the orb
      drawMissionEmblemCanvas(ctx, p.element, p.x, p.y, p.size - 1.2, p.color, nowMs);
      ctx.restore();
    }
  }

  private drawOrbitMedallion(
    ctx: CanvasRenderingContext2D,
    id: TableSlotId,
    accent: string,
    isPlayable: boolean,
    cx: number,
    cy: number,
    nowMs: number,
  ): void {
    const r = 24;
    ctx.save();

    // Soft outer glow
    ctx.fillStyle = hexToRgba(accent, isPlayable ? 0.24 : 0.14);
    ctx.beginPath();
    ctx.arc(cx, cy, r + 5, 0, Math.PI * 2);
    ctx.fill();

    // Medallion disc
    ctx.fillStyle = '#0B1424';
    ctx.strokeStyle = accent;
    ctx.lineWidth = isPlayable ? 2.2 : 1.6;
    if (!isPlayable) {
      ctx.setLineDash([4, 3]);
    }
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.setLineDash([]);

    // Inner bevel ring
    ctx.strokeStyle = hexToRgba('#FFFFFF', 0.16);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(cx, cy, r - 2.5, 0, Math.PI * 2);
    ctx.stroke();

    // Shared bespoke tactical mission emblem (matches Selection Screen SVG identically)
    drawMissionEmblemCanvas(ctx, id, cx, cy, r - 3.5, accent, nowMs);

    ctx.restore();
  }

  private drawAttractFlipperBay(ctx: CanvasRenderingContext2D, nowMs: number): void {
    const pivotY = 432;
    const leftPivotX = 96;
    const rightPivotX = 264;

    // Periodic attract-mode snap choreography every 1.7s, or instant dual snap on start burst
    const cycleMs = 1700;
    const phase = Math.floor(nowMs / cycleMs) % 3;
    const localT = (nowMs % cycleMs) / cycleMs;
    const snapPulse = localT < 0.16 ? Math.sin((localT / 0.16) * Math.PI) : 0;

    let leftSnap = phase === 0 || phase === 2 ? snapPulse : 0;
    let rightSnap = phase === 1 || phase === 2 ? snapPulse : 0;
    if (this.startBurstTimerMs > 0) {
      const burst = Math.sin((this.startBurstTimerMs / 260) * Math.PI);
      leftSnap = Math.max(leftSnap, burst);
      rightSnap = Math.max(rightSnap, burst);
    }

    const leftAngle = ((26 - 54 * leftSnap) * Math.PI) / 180;
    const rightAngle = ((154 + 54 * rightSnap) * Math.PI) / 180;

    const variantIdx = Math.floor(nowMs / 2600) % ELEMENT_ORDER.length;
    const variant = ELEMENT_ORDER[variantIdx];
    const activeSpec = TABLE_CATALOG.find((t) => t.id === variant) ?? TABLE_CATALOG[0];

    ctx.save();

    // Angled metallic pinball inlane guide rails framing both flippers
    const drawGuideRail = (x0: number, y0: number, x1: number, y1: number): void => {
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#08101C';
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();

      ctx.strokeStyle = '#536A88';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();

      ctx.strokeStyle = activeSpec.accentColor;
      ctx.globalAlpha = 0.72;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(x0, y0 - 1);
      ctx.lineTo(x1, y1 - 1);
      ctx.stroke();
      ctx.globalAlpha = 1;
    };

    drawGuideRail(32, 396, leftPivotX, pivotY);
    drawGuideRail(328, 396, rightPivotX, pivotY);

    // Center glowing drain post between flipper tips
    ctx.fillStyle = '#08101C';
    ctx.beginPath();
    ctx.arc(180, 456, 7.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = activeSpec.accentColor;
    ctx.beginPath();
    ctx.arc(180, 456, 4.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FFF6C2';
    ctx.beginPath();
    ctx.arc(179, 455, 1.8, 0, Math.PI * 2);
    ctx.fill();

    // Celebratory shockwave ring when user taps Start
    if (this.startBurstTimerMs > 0) {
      const p = 1 - this.startBurstTimerMs / 260;
      ctx.strokeStyle = hexToRgba('#FFF6C2', (1 - p) * 0.9);
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(180, 424, 24 + p * 96, 0, Math.PI * 2);
      ctx.stroke();
    }

    drawCrispFlipper(ctx, {
      pivotX: leftPivotX,
      pivotY,
      angle: leftAngle,
      length: 62,
      thickness: 12,
      side: 'left',
      variant,
    });
    drawCrispFlipper(ctx, {
      pivotX: rightPivotX,
      pivotY,
      angle: rightAngle,
      length: 62,
      thickness: 12,
      side: 'right',
      variant,
    });

    ctx.restore();
  }
}
