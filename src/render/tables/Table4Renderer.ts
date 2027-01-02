import { CANVAS_WIDTH, HUD_HEIGHT, PLAYFIELD_VIEW_HEIGHT, WORLD_HEIGHT, WORLD_WIDTH } from '../../config/constants';
import { getMockScenarioSpec } from '../../config/cptConfig';
import { PALETTE, TABLE_THEMES } from '../../config/palette';
import { TABLE4_SPECIMEN_BY_ID } from '../../game/Table4CompendiumData';
import type { Camera } from '../../game/Camera';
import type { GameState } from '../../game/GameState';
import type { Table4Engine } from '../../game/tables/Table4Engine';
import type { Vec2 } from '../../game/types';
import { drawPinball } from '../BallRenderer';
import { drawCaptureEncounterFrame } from '../CaptureEncounterRenderer';
import { drawCenterBonusRoulette } from '../CenterRouletteRenderer';
import { drawCenterStageOrb } from '../CenterStageOrbRenderer';
import { drawCrispFlipper } from '../FlipperRenderer';
import { drawSpecimenSprite } from '../SpecimenSpriteRenderer';
import { drawEmblemBallSaver } from '../EmblemSaverRenderer';
import { drawPixelText, formatTimerClock } from '../PixelFont';
import { drawArcLetterPanel } from '../ArcLetterRenderer';
import {
  drawTable4ApronOverlay,
  drawTable4BackdropOverlay,
  preloadTable4Overlays,
} from './Table4OverlayAssets';
import { drawTable4ScenarioSelector } from './Table4ScenarioSelectorRenderer';
import { drawTable4SpriteFrame, resolveTable4FrameIndex } from './Table4SpriteSheets';

/** Deterministic pseudo-random helper for cached cyber-range deck plating. */
function hash2d(a: number, b: number): number {
  const n = Math.sin(a * 127.1 + b * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

export class Table4Renderer {
  private staticBackdrop: HTMLCanvasElement | null = null;
  private sunCompassCache: HTMLCanvasElement | null = null;
  private railwayShadowStiltsCache: HTMLCanvasElement | null = null;
  private railwayTrackCache: HTMLCanvasElement | null = null;

  constructor() {
    preloadTable4Overlays();
  }

  render(
    ctx: CanvasRenderingContext2D,
    engine: Table4Engine,
    state: GameState,
    camera: Camera,
  ): void {
    const t = TABLE_THEMES.table4;
    const timeSec = engine.elapsedMs / 1000;

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, HUD_HEIGHT, CANVAS_WIDTH, PLAYFIELD_VIEW_HEIGHT);
    ctx.clip();

    ctx.translate(camera.shakeX, HUD_HEIGHT - camera.cameraY + camera.shakeY);

    // Layer 0: 16-bit SNES NORAD Tactical Holodeck playfield backdrop overlay (procedural fallback)
    const drewBackdrop = drawTable4BackdropOverlay(ctx, WORLD_WIDTH, WORLD_HEIGHT);
    if (!drewBackdrop) {
      ctx.drawImage(this.getStaticBackdropCanvas(t), 0, 0);
    }
    this.drawRootTunnelPath(ctx, engine, timeSec);
    this.drawSunbeamsAndFloorMedallions(ctx, engine, state, timeSec);
    this.drawRootTunnelPortalsAndOrb(ctx, engine, timeSec);
    this.drawTopCrownAndLanes(ctx, engine, timeSec);
    this.drawCabinetWalls(ctx, engine, timeSec);
    this.drawGreenhouseMartAndCanopyHollow(ctx, engine, timeSec);
    this.drawGrowthPedestalAndLeafStones(ctx, engine, timeSec);
    this.drawDropBankAndSpinner(ctx, engine, state, timeSec);
    this.drawBumpersAndVineKicker(ctx, engine, timeSec);
    this.drawLowerBayAndKickbacks(ctx, engine, state, timeSec);
    this.drawBambooPlungerChute(ctx, engine, timeSec);
    this.drawFlippers(ctx, engine, timeSec);
    this.drawCenterNodeCenterpiece(ctx, engine, timeSec);
    this.drawCenterNodeProtectiveWalls(ctx, engine);
    this.drawPetalRoulette(ctx, engine, state, timeSec);
    this.drawRailwayShadowsAndStilts(ctx, engine);
    this.drawBalls(ctx, engine, state);
    this.drawSkywayBossAndCatch(ctx, engine, state, timeSec);
    this.drawWireforms(ctx, engine, state, timeSec);
    this.drawElevatedBalls(ctx, engine, state);
    // Layer 4: Strictly alpha-masked dual green-CRT lower tactical armor apron wedges
    const drewApron = drawTable4ApronOverlay(ctx, WORLD_WIDTH, WORLD_HEIGHT);
    if (!drewApron) {
      this.drawApronFallback(ctx);
    }
    this.drawSporeEffectsAndPopups(ctx, engine, state, timeSec);

    ctx.restore();

    // Screen-space active Mock Mission scenario accent stripes & nameplate
    this.drawMockScenarioOverlay(ctx, state);

    // Screen-space Ball 1 pre-launch retro CRT exercise selector
    if (engine.isScenarioSelectorOpen()) {
      drawTable4ScenarioSelector(
        ctx,
        state,
        engine.elapsedMs,
        engine.mockSelectorSwitchFlashMs,
        engine.mockSelectorLeftHeld,
        engine.mockSelectorRightHeld,
      );
    }
  }

  private drawMockScenarioOverlay(ctx: CanvasRenderingContext2D, state: GameState): void {
    const scenario = getMockScenarioSpec(state.getActiveMockScenarioId());
    ctx.save();
    // Subtle scenario-colored rail accent stripes on left & right screen edges
    ctx.fillStyle = scenario.accentColor;
    ctx.globalAlpha = 0.48;
    ctx.fillRect(0, HUD_HEIGHT + 18, 2.5, PLAYFIELD_VIEW_HEIGHT - 18);
    ctx.fillRect(CANVAS_WIDTH - 2.5, HUD_HEIGHT + 18, 2.5, PLAYFIELD_VIEW_HEIGHT - 18);
    ctx.globalAlpha = 1;

    // Compact olive-gunmetal scenario nameplate centered above NUDGE bar (y = 587)
    const w = 178;
    const h = 15;
    const x = Math.round((CANVAS_WIDTH - w) / 2);
    const y = 587;
    ctx.fillStyle = 'rgba(13, 24, 18, 0.94)';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = scenario.accentColor;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
    ctx.strokeStyle = 'rgba(72, 194, 106, 0.28)';
    ctx.lineWidth = 0.75;
    ctx.strokeRect(x + 2.5, y + 2.5, w - 5, h - 5);
    // Active scenario LED beacon dots flanking label
    ctx.fillStyle = scenario.accentColor;
    ctx.fillRect(x + 5, y + 5.5, 4, 4);
    ctx.fillRect(x + w - 9, y + 5.5, 4, 4);
    drawPixelText(
      ctx,
      scenario.marqueeLabel,
      CANVAS_WIDTH / 2,
      y + 5,
      '#DDF5E2',
      1,
      'center',
    );
    ctx.restore();
  }

  private getStaticBackdropCanvas(_t: typeof TABLE_THEMES.table4): HTMLCanvasElement {
    if (this.staticBackdrop) return this.staticBackdrop;

    const off = document.createElement('canvas');
    off.width = CANVAS_WIDTH;
    off.height = WORLD_HEIGHT;
    const g = off.getContext('2d');
    if (!g) return off;

    // 1. NORAD dark olive-gunmetal & deep emerald armor deck gradient
    const bg = g.createLinearGradient(0, 0, 0, WORLD_HEIGHT);
    bg.addColorStop(0, '#0D1713');
    bg.addColorStop(0.28, '#14241C');
    bg.addColorStop(0.62, '#101F18');
    bg.addColorStop(1, '#09120E');
    g.fillStyle = bg;
    g.fillRect(0, 0, CANVAS_WIDTH, WORLD_HEIGHT);

    // 2. Staggered olive-gunmetal riveted steel floor plates (x=14..310, y=126..858)
    const rowH = 32;
    const tileW = 44;
    for (let row = 0; row < 24; row++) {
      const y = 126 + row * rowH;
      const offset = (row % 2) * (tileW * 0.5);
      for (let col = -1; col < 8; col++) {
        const x = 14 + col * tileW + offset;
        const r = hash2d(col + 3, row + 7);
        const w = tileW - 2;
        const h = rowH - 2;
        if (x + w < 14 || x > 312) continue;
        const cx0 = Math.max(14, x);
        const cw = Math.min(312, x + w) - cx0;
        if (cw <= 2) continue;

        const tone = r < 0.28 ? '#13221B' : r < 0.62 ? '#16271F' : r < 0.86 ? '#1A2D24' : '#1E3329';
        g.fillStyle = tone;
        g.fillRect(cx0, y, cw, h);

        // Brushed armor bevel highlight & dark seam shadow
        g.fillStyle = 'rgba(130, 214, 154, 0.06)';
        g.fillRect(cx0, y, cw, 1.5);
        g.fillRect(cx0, y, 1.5, h);
        g.fillStyle = 'rgba(3, 8, 6, 0.52)';
        g.fillRect(cx0, y + h - 1.5, cw, 1.5);
        g.fillRect(cx0 + cw - 1.5, y, 1.5, h);

        // Corner rivets
        if (cw > 12) {
          g.fillStyle = 'rgba(72, 194, 106, 0.14)';
          g.fillRect(cx0 + 3, y + 3, 1.5, 1.5);
          g.fillRect(cx0 + cw - 5, y + 3, 1.5, 1.5);
          g.fillRect(cx0 + 3, y + h - 5, 1.5, 1.5);
          g.fillRect(cx0 + cw - 5, y + h - 5, 1.5, 1.5);
        }
      }
    }

    // Subtle phosphor-emerald holographic grid lines
    g.strokeStyle = 'rgba(72, 194, 106, 0.09)';
    g.lineWidth = 1;
    for (let gx = 24; gx < 310; gx += 24) {
      g.beginPath();
      g.moveTo(gx, 126);
      g.lineTo(gx, 860);
      g.stroke();
    }
    for (let gy = 140; gy < 860; gy += 24) {
      g.beginPath();
      g.moveTo(14, gy);
      g.lineTo(310, gy);
      g.stroke();
    }

    // 3. Lower-mid octagonal radar pad centered at (161, 626)
    const patX = 161;
    const patY = 626;
    g.save();
    g.fillStyle = 'rgba(6, 14, 10, 0.45)';
    g.beginPath();
    g.arc(patX, patY, 86, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = 'rgba(72, 194, 106, 0.28)';
    g.lineWidth = 1.6;
    for (const r of [84, 62, 42, 20]) {
      g.beginPath();
      g.arc(patX, patY, r, 0, Math.PI * 2);
      g.stroke();
    }
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      g.beginPath();
      g.moveTo(patX + Math.cos(a) * 20, patY + Math.sin(a) * 20);
      g.lineTo(patX + Math.cos(a) * 84, patY + Math.sin(a) * 84);
      g.stroke();
    }
    g.restore();

    // 4. Armored upper bunker dome arch (y = 0..194)
    g.save();
    g.beginPath();
    g.rect(0, 0, CANVAS_WIDTH, 194);
    g.clip();
    const skyGrad = g.createRadialGradient(180, 32, 20, 180, 120, 210);
    skyGrad.addColorStop(0, '#1D3A2A');
    skyGrad.addColorStop(0.55, '#11241A');
    skyGrad.addColorStop(1, '#09120E');
    g.fillStyle = skyGrad;
    g.fillRect(0, 0, CANVAS_WIDTH, 194);

    g.fillStyle = '#0D1C15';
    g.beginPath();
    g.ellipse(180, 180, 168, 166, 0, Math.PI, 0, false);
    g.lineTo(348, 194);
    g.lineTo(12, 194);
    g.closePath();
    g.fill();

    // Subtle radar sector arcs around upper spandrel
    g.strokeStyle = 'rgba(72, 194, 106, 0.25)';
    g.lineWidth = 1.6;
    for (let i = 0; i <= 12; i++) {
      const a = Math.PI + (Math.PI * i) / 12;
      g.beginPath();
      g.moveTo(180 + Math.cos(a) * 168, 180 + Math.sin(a) * 166);
      g.lineTo(180 + Math.cos(a) * 260, 180 + Math.sin(a) * 260);
      g.stroke();
    }
    g.restore();

    // 5. Dark brushed-steel right plunger chute (x=320..348, y=196..856)
    g.save();
    g.fillStyle = '#0B1310';
    g.fillRect(320, 196, 28, 660);
    g.fillStyle = '#33483C';
    g.fillRect(320, 196, 2, 660);
    g.fillRect(346, 196, 2, 660);
    // Steel hazard lane tick bars
    for (let y = 212; y < 840; y += 28) {
      g.fillStyle = 'rgba(72, 194, 106, 0.16)';
      g.fillRect(324, y, 20, 2);
      g.fillStyle = 'rgba(242, 154, 76, 0.14)';
      g.fillRect(328, y + 12, 12, 1);
    }
    g.restore();

    // 6. Riveted olive-gunmetal outer pilasters (x=0..14 & x=346..360)
    const drawPilaster = (px: number, pw: number): void => {
      const pGrad = g.createLinearGradient(px, 0, px + pw, 0);
      pGrad.addColorStop(0, '#101A16');
      pGrad.addColorStop(0.4, '#24352C');
      pGrad.addColorStop(0.75, '#1B2822');
      pGrad.addColorStop(1, '#0B120F');
      g.fillStyle = pGrad;
      g.fillRect(px, 180, pw, 700);
      g.fillStyle = '#48C26A';
      g.globalAlpha = 0.65;
      g.fillRect(px + (px === 0 ? pw - 2.5 : 0.5), 180, 1.5, 700);
      g.globalAlpha = 1;
      for (let ry = 220; ry < 860; ry += 64) {
        g.fillStyle = '#F29A4C';
        g.beginPath();
        g.arc(px + pw * 0.5, ry, 1.6, 0, Math.PI * 2);
        g.fill();
      }
    };
    drawPilaster(0, 14);
    drawPilaster(346, 14);

    // Outer gunmetal steel frame arch
    g.strokeStyle = '#060C09';
    g.lineWidth = 8.5;
    g.beginPath();
    g.moveTo(12, 850);
    g.lineTo(12, 180);
    g.ellipse(180, 180, 168, 166, 0, Math.PI, 0, false);
    g.lineTo(348, 864);
    g.stroke();

    g.strokeStyle = '#2B3E34';
    g.lineWidth = 5;
    g.stroke();

    g.strokeStyle = '#48C26A';
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(14, 846);
    g.lineTo(14, 180);
    g.ellipse(180, 180, 166, 164, 0, Math.PI, 0, false);
    g.lineTo(346, 862);
    g.stroke();

    // Plunger Divider Rail (armored gunmetal + emerald trim)
    const divGrad = g.createLinearGradient(310, 0, 320, 0);
    divGrad.addColorStop(0, '#101A16');
    divGrad.addColorStop(0.5, '#2E4237');
    divGrad.addColorStop(1, '#0C1410');
    g.fillStyle = divGrad;
    g.fillRect(310, 194, 10, 680);
    g.strokeStyle = '#48C26A';
    g.lineWidth = 1.2;
    g.strokeRect(310, 194, 10, 680);

    this.staticBackdrop = off;
    return off;
  }

  private getSunCompassCanvas(): HTMLCanvasElement {
    if (this.sunCompassCache) return this.sunCompassCache;

    const off = document.createElement('canvas');
    off.width = 220;
    off.height = 220;
    const g = off.getContext('2d');
    if (!g) return off;

    g.save();
    g.translate(110, 110);

    // Recessed dark holo-radar deck backing
    const discGrad = g.createRadialGradient(0, 0, 10, 0, 0, 96);
    discGrad.addColorStop(0, 'rgba(72, 194, 106, 0.16)');
    discGrad.addColorStop(0.6, 'rgba(12, 26, 20, 0.42)');
    discGrad.addColorStop(1, 'rgba(9, 18, 14, 0)');
    g.fillStyle = discGrad;
    g.beginPath();
    g.arc(0, 0, 96, 0, Math.PI * 2);
    g.fill();

    // Solid core recess masking fiber conduit underneath holo-core
    g.fillStyle = 'rgba(10, 22, 17, 0.92)';
    g.beginPath();
    g.arc(0, 0, 46, 0, Math.PI * 2);
    g.fill();

    // Concentric tactical radar range rings
    for (const [r, w, col] of [
      [92, 1.8, 'rgba(72, 194, 106, 0.45)'],
      [70, 1.5, 'rgba(92, 225, 230, 0.42)'],
      [46, 2.0, 'rgba(72, 194, 106, 0.72)'],
      [26, 1.6, 'rgba(242, 154, 76, 0.65)'],
    ] as const) {
      g.strokeStyle = col;
      g.lineWidth = w;
      g.beginPath();
      g.arc(0, 0, r, 0, Math.PI * 2);
      g.stroke();
    }

    // Azimuth degree ticks & crosshair axes
    g.strokeStyle = 'rgba(72, 194, 106, 0.42)';
    g.lineWidth = 1.0;
    for (let i = 0; i < 36; i++) {
      const a = (i * Math.PI * 2) / 36;
      const major = i % 3 === 0;
      g.beginPath();
      g.moveTo(Math.cos(a) * (major ? 66 : 69), Math.sin(a) * (major ? 66 : 69));
      g.lineTo(Math.cos(a) * (major ? 78 : 74), Math.sin(a) * (major ? 78 : 74));
      g.stroke();
    }
    // 8 crisp tactical bracket crosshairs
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      const isCard = i % 2 === 0;
      g.strokeStyle = isCard ? 'rgba(242, 154, 76, 0.6)' : 'rgba(92, 225, 230, 0.42)';
      g.lineWidth = isCard ? 1.8 : 1.1;
      g.beginPath();
      g.moveTo(Math.cos(a) * 28, Math.sin(a) * 28);
      g.lineTo(Math.cos(a) * (isCard ? 90 : 72), Math.sin(a) * (isCard ? 90 : 72));
      g.stroke();
    }
    g.restore();

    this.sunCompassCache = off;
    return off;
  }

  private drawSunbeamsAndFloorMedallions(
    ctx: CanvasRenderingContext2D,
    engine: Table4Engine,
    state: GameState,
    timeSec: number,
  ): void {
    // 0. Tactical Holo-Radar Reticle centered at Holo-Scenario Core (161, 356)
    ctx.drawImage(this.getSunCompassCanvas(), 161 - 110, 356 - 110);

    // 1. Subtle rotating radar sweep sector over holo-core (zero shadowBlur)
    ctx.save();
    ctx.translate(161, 356);
    const sweepAng = timeSec * 1.1;
    ctx.fillStyle = 'rgba(72, 194, 106, 0.08)';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, 88, sweepAng - 0.38, sweepAng);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(140, 240, 170, 0.32)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(sweepAng) * 88, Math.sin(sweepAng) * 88);
    ctx.stroke();
    ctx.restore();

    // 2. Center TABLE 4 Octagonal Tactical Telemetry Ring at (161, 466)
    const cx = 161;
    const cy = 466;
    const radial = ctx.createRadialGradient(cx, cy, 10, cx, cy, 78);
    radial.addColorStop(0, 'rgba(72, 194, 106, 0.22)');
    radial.addColorStop(0.6, 'rgba(92, 225, 230, 0.08)');
    radial.addColorStop(1, 'rgba(9, 18, 14, 0)');
    ctx.fillStyle = radial;
    ctx.beginPath();
    ctx.arc(cx, cy, 78, 0, Math.PI * 2);
    ctx.fill();

    // Octagonal armored gunmetal bezel
    const traceOctagon = (rad: number, oxOff = 0, oyOff = 0): void => {
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4 + Math.PI / 8;
        const ox = cx + oxOff + Math.cos(a) * rad;
        const oy = cy + oyOff + Math.sin(a) * rad;
        if (i === 0) ctx.moveTo(ox, oy);
        else ctx.lineTo(ox, oy);
      }
      ctx.closePath();
    };
    // Grounded offset deck drop-shadow & dark gunmetal floor mounting flange
    ctx.fillStyle = 'rgba(2, 8, 5, 0.45)';
    traceOctagon(62, 2, 3);
    ctx.fill();
    ctx.strokeStyle = '#264234';
    ctx.lineWidth = 2.0;
    traceOctagon(60);
    ctx.stroke();

    ctx.fillStyle = '#07110C';
    traceOctagon(57);
    ctx.fill();
    ctx.fillStyle = '#2A3D33';
    traceOctagon(54);
    ctx.fill();
    ctx.strokeStyle = '#48C26A';
    ctx.lineWidth = 1.8;
    traceOctagon(54);
    ctx.stroke();
    ctx.fillStyle = '#0D1B14';
    traceOctagon(49);
    ctx.fill();

    // 8 Alternating Red-Team / Blue-Team / Cyber-Range telemetry segments
    const segColors = [
      '#E85D75',
      '#F29A4C',
      '#48C26A',
      '#5CE1E6',
      '#48C26A',
      '#5CE1E6',
      '#F29A4C',
      '#E85D75',
    ];
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(timeSec * 0.06);
    for (let i = 0; i < 8; i++) {
      const a0 = (i * Math.PI) / 4 - 0.24;
      const a1 = (i * Math.PI) / 4 + 0.24;
      ctx.strokeStyle = segColors[i];
      ctx.globalAlpha = 0.68;
      ctx.lineWidth = 7.5;
      ctx.beginPath();
      ctx.arc(0, 0, 34, a0, a1);
      ctx.stroke();

      ctx.strokeStyle = '#07110C';
      ctx.globalAlpha = 1;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(0, 0, 38, a0, a1);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, 30, a0, a1);
      ctx.stroke();
    }
    // Corner hex bolts around octagonal bezel
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4 + Math.PI / 8;
      ctx.fillStyle = i % 2 === 0 ? '#F29A4C' : '#48C26A';
      ctx.fillRect(Math.cos(a) * 51.5 - 1.2, Math.sin(a) * 51.5 - 1.2, 2.4, 2.4);
    }
    ctx.restore();

    // Shared center-stage Pinball nestled cleanly inside the tactical ring
    drawCenterStageOrb(ctx, {
      cx,
      cy,
      radius: 17,
      theme: state.getBallColorTheme(),
      recessColor: '#0A1A12',
      rimColor: '#48C26A',
      outlineColor: '#060D09',
    });

    // Subtle table emblem inscription cleanly below lower rail arc
    drawPixelText(ctx, 'MOCK MISSION', cx, cy + 100, 'rgba(72, 194, 106, 0.85)', 1, 'center');

    // Sim Frenzy floor glow when active
    if (state.frenzyRemainingMs > 0) {
      const fPulse = 0.14 + 0.08 * Math.sin(timeSec * 9);
      ctx.fillStyle = `rgba(242, 154, 76, ${fPulse.toFixed(2)})`;
      ctx.fillRect(14, 140, 296, 660);
      drawPixelText(
        ctx,
        `2X SIM FRENZY ${formatTimerClock(state.frenzyRemainingMs, 0)}`,
        cx,
        cy - 66,
        '#F29A4C',
        1,
        'center',
      );
    }

    // Multi-ball indicator
    if (engine.balls.length > 1) {
      drawPixelText(ctx, 'RED-CELL MULTIBALL!', cx, cy - 58, '#48C26A', 1, 'center');
    }
  }

  private drawRootTunnelPath(
    ctx: CanvasRenderingContext2D,
    engine: Table4Engine,
    timeSec: number,
  ): void {
    const pts = engine.rootTunnelPoints;
    const rt = engine.rootTunnel;

    ctx.save();
    // Sub-floor Dark-Fiber Conduit: recessed steel duct, braided emerald/cyan optical lines & data packets
    if (pts.length >= 2) {
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      ctx.beginPath();
      pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.strokeStyle = 'rgba(5, 11, 8, 0.85)';
      ctx.lineWidth = 14;
      ctx.stroke();

      ctx.strokeStyle = '#1E2E26';
      ctx.lineWidth = 10.5;
      ctx.stroke();

      const glowA = rt.active
        ? 0.55 + 0.2 * Math.sin(timeSec * 8)
        : 0.24 + 0.08 * Math.sin(timeSec * 2.6);
      ctx.strokeStyle = `rgba(72, 194, 106, ${glowA.toFixed(2)})`;
      ctx.lineWidth = 7.5;
      ctx.stroke();

      // Steel conduit mounting clamps perpendicular to duct
      ctx.strokeStyle = '#364F42';
      ctx.lineWidth = 2.2;
      for (let i = 3; i < pts.length - 3; i += 6) {
        const a = pts[i - 1];
        const b = pts[i];
        const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
        const nx = -(b.y - a.y) / len;
        const ny = (b.x - a.x) / len;
        ctx.beginPath();
        ctx.moveTo(b.x - nx * 7.5, b.y - ny * 7.5);
        ctx.lineTo(b.x + nx * 7.5, b.y + ny * 7.5);
        ctx.stroke();
      }

      const drawFiberStrand = (phaseOffset: number, amp: number, width: number, color: string): void => {
        ctx.beginPath();
        for (let i = 0; i < pts.length; i++) {
          const p = pts[i];
          if (i === 0 || i === pts.length - 1) {
            if (i === 0) ctx.moveTo(p.x, p.y);
            else ctx.lineTo(p.x, p.y);
            continue;
          }
          const prev = pts[i - 1];
          const next = pts[i + 1];
          const dx = next.x - prev.x;
          const dy = next.y - prev.y;
          const len = Math.hypot(dx, dy) || 1;
          const nx = -dy / len;
          const ny = dx / len;
          const env = Math.sin((i / (pts.length - 1)) * Math.PI);
          const off = Math.sin(i * 0.52 + phaseOffset - timeSec * (rt.active ? 5.2 : 1.5)) * amp * env;
          ctx.lineTo(p.x + nx * off, p.y + ny * off);
        }
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.stroke();
      };

      drawFiberStrand(Math.PI, 2.5, rt.active ? 3.2 : 2.1, rt.active ? '#8CE6A8' : '#48C26A');
      drawFiberStrand(0, 2.5, rt.active ? 2.8 : 1.9, rt.active ? '#A8F5FF' : '#5CE1E6');

      // Gliding optical data packets along fiber conduit
      const pktCount = rt.active ? 10 : 6;
      const pktSpeed = rt.active ? 0.72 : 0.22;
      for (let i = 0; i < pktCount; i++) {
        const u = (timeSec * pktSpeed + i / pktCount) % 1;
        const fIdx = u * (pts.length - 1);
        const i0 = Math.floor(fIdx);
        const i1 = Math.min(pts.length - 1, i0 + 1);
        const frac = fIdx - i0;
        const px = pts[i0].x + (pts[i1].x - pts[i0].x) * frac;
        const py = pts[i0].y + (pts[i1].y - pts[i0].y) * frac;
        ctx.fillStyle = i % 2 === 0 ? '#5CE1E6' : '#48C26A';
        ctx.fillRect(Math.round(px - 1.5), Math.round(py - 1.5), 3, 3);
      }
    }
    ctx.restore();
  }

  private drawRootTunnelPortalsAndOrb(
    ctx: CanvasRenderingContext2D,
    engine: Table4Engine,
    timeSec: number,
  ): void {
    const pts = engine.rootTunnelPoints;
    const rt = engine.rootTunnel;
    const entry = engine.rootTunnelEntryPos;
    const exit = engine.rootTunnelExitPos;

    ctx.save();
    // Bolted steel Dark-Fiber Conduit Entry Port
    const entryFlash = Math.max(0, Math.min(1, rt.entryFlashMs / 240));
    const entryPulse = 0.45 + 0.35 * Math.sin(timeSec * 4.5);
    ctx.save();
    ctx.translate(entry.x, entry.y);

    ctx.strokeStyle =
      entryFlash > 0.1 || rt.active
        ? `rgba(168, 245, 255, ${(0.62 + entryFlash * 0.35).toFixed(2)})`
        : `rgba(92, 225, 230, ${(0.36 + entryPulse * 0.34).toFixed(2)})`;
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.arc(0, 0, entry.radius + 3.4, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#24352C';
    ctx.strokeStyle = '#060C09';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, 0, entry.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = '#5CE1E6';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, 0, entry.radius - 2.4, 0, Math.PI * 2);
    ctx.stroke();

    const pitG = ctx.createRadialGradient(0, 0, 1, 0, 0, entry.radius - 4);
    pitG.addColorStop(0, entryFlash > 0.2 ? '#E8FCFF' : '#133C42');
    pitG.addColorStop(1, '#040B0D');
    ctx.fillStyle = pitG;
    ctx.beginPath();
    ctx.arc(0, 0, entry.radius - 4.2, 0, Math.PI * 2);
    ctx.fill();

    // 4 Corner flange bolts
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2 + Math.PI / 4;
      ctx.fillStyle = '#F29A4C';
      ctx.fillRect(Math.cos(a) * (entry.radius - 1) - 1, Math.sin(a) * (entry.radius - 1) - 1, 2, 2);
    }

    // Up-right directional chevron into conduit
    ctx.strokeStyle = entryFlash > 0.1 ? '#FFFFFF' : '#5CE1E6';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-3.5, 2.5);
    ctx.lineTo(1.5, -2.5);
    ctx.lineTo(-2.5, -2.5);
    ctx.moveTo(1.5, -2.5);
    ctx.lineTo(1.5, 1.5);
    ctx.stroke();

    drawPixelText(ctx, 'FIBER', 0, entry.radius + 7, entryFlash > 0.1 ? '#E8FCFF' : '#5CE1E6', 1, 'center');
    ctx.restore();

    // Bolted steel Dark-Fiber Conduit Exit Port
    const exitFlash = Math.max(0, Math.min(1, rt.exitFlashMs / 260));
    const exitPulse = 0.4 + 0.35 * Math.sin(timeSec * 4.2 + 1.4);
    ctx.save();
    ctx.translate(exit.x, exit.y);

    ctx.strokeStyle =
      exitFlash > 0.1
        ? `rgba(168, 245, 255, ${(0.62 + exitFlash * 0.35).toFixed(2)})`
        : `rgba(72, 194, 106, ${(0.34 + exitPulse * 0.32).toFixed(2)})`;
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.arc(0, 0, exit.radius + 3, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#1E2E26';
    ctx.strokeStyle = '#48C26A';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(0, 0, exit.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = exitFlash > 0.2 ? '#5CE1E6' : '#06110D';
    ctx.beginPath();
    ctx.arc(0, 0, exit.radius - 4, 0, Math.PI * 2);
    ctx.fill();

    // Corner rivets
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      ctx.fillStyle = '#F29A4C';
      ctx.fillRect(Math.cos(a) * (exit.radius - 1.5) - 1, Math.sin(a) * (exit.radius - 1.5) - 1, 2, 2);
    }

    // Ejection direction chevron (down-left toward Sim Node Bumpers)
    ctx.strokeStyle = `rgba(92, 225, 230, ${(0.58 + exitPulse * 0.38).toFixed(2)})`;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-9, 8);
    ctx.lineTo(-15, 13);
    ctx.moveTo(-14.2, 8.2);
    ctx.lineTo(-15, 13);
    ctx.lineTo(-10.2, 12.6);
    ctx.stroke();
    ctx.restore();

    // Traveling optical data pulse while ball rides sub-floor conduit
    if (rt.active) {
      if (pts.length >= 2) {
        const count = 5;
        for (let i = 1; i <= count; i++) {
          const tp = Math.max(0, rt.progress - i * 0.05);
          const idx = Math.min(pts.length - 1, Math.floor(tp * (pts.length - 1)));
          const pt = pts[idx];
          const alpha = (1 - i / (count + 1)) * 0.8;
          ctx.fillStyle =
            i % 2 === 0
              ? `rgba(92, 225, 230, ${alpha.toFixed(2)})`
              : `rgba(72, 194, 106, ${alpha.toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, Math.max(2, 6.2 - i * 1.0), 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.fillStyle = 'rgba(92, 225, 230, 0.36)';
      ctx.beginPath();
      ctx.arc(rt.orbX, rt.orbY, 13 + Math.sin(timeSec * 20) * 1.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#E8FCFF';
      ctx.strokeStyle = '#060C09';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(rt.orbX, rt.orbY, 4.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    ctx.restore();
  }

  private drawTopCrownAndLanes(
    ctx: CanvasRenderingContext2D,
    engine: Table4Engine,
    timeSec: number,
  ): void {
    // 0. Recessed curved gunmetal channel housing the 4 M-O-C-K lanes & 5 dividers
    const chCx = 180;
    const chCy = 180;
    const chStart = (228 * Math.PI) / 180;
    const chEnd = (300 * Math.PI) / 180;
    ctx.save();
    ctx.beginPath();
    ctx.arc(chCx, chCy, 131, chStart, chEnd);
    ctx.arc(chCx, chCy, 99, chEnd, chStart, true);
    ctx.closePath();
    ctx.fillStyle = 'rgba(6, 14, 10, 0.72)';
    ctx.fill();
    ctx.strokeStyle = '#2A4738';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    // 6 subtle steel rivets along outer channel lip
    for (let i = 0; i < 6; i++) {
      const a = chStart + ((chEnd - chStart) * (i + 0.5)) / 6;
      const rx = chCx + Math.cos(a) * 127;
      const ry = chCy + Math.sin(a) * 127;
      ctx.fillStyle = '#3E5E4D';
      ctx.fillRect(rx - 1, ry - 1, 2, 2);
    }
    ctx.restore();

    // 1. Tactical Range Crown Beacon at (180, 44)
    const beaconPulse = 0.65 + 0.35 * Math.sin(timeSec * 3.8);
    ctx.save();
    const glow = ctx.createRadialGradient(180, 44, 4, 180, 44, 44);
    glow.addColorStop(0, `rgba(72, 194, 106, ${(0.45 * beaconPulse).toFixed(2)})`);
    glow.addColorStop(0.55, 'rgba(242, 154, 76, 0.16)');
    glow.addColorStop(1, 'rgba(9, 18, 14, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(180, 44, 44, 0, Math.PI * 2);
    ctx.fill();

    // Gunmetal semi-octagonal beacon housing
    ctx.fillStyle = '#060C09';
    ctx.beginPath();
    ctx.arc(180, 44, 24, 0, Math.PI, true);
    ctx.closePath();
    ctx.fill();

    const coreGrad = ctx.createRadialGradient(180, 44, 2, 180, 44, 22);
    coreGrad.addColorStop(0, engine.sunbeamLaunch.active ? '#E8FCFF' : '#8CE6A8');
    coreGrad.addColorStop(0.6, '#48C26A');
    coreGrad.addColorStop(1, '#1B4A2E');
    ctx.fillStyle = coreGrad;
    ctx.beginPath();
    ctx.arc(180, 44, 21, 0, Math.PI, true);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = '#F29A4C';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.arc(180, 44, 22, 0, Math.PI, true);
    ctx.closePath();
    ctx.stroke();
    ctx.restore();

    // 2. Armored Range Bus Rail arching along r=128 across 232°..296°
    const crownCx = 180;
    const crownCy = 180;
    const garlandStart = (232 * Math.PI) / 180;
    const garlandEnd = (296 * Math.PI) / 180;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(crownCx, crownCy, 128, garlandStart, garlandEnd);
    ctx.strokeStyle = '#060C09';
    ctx.lineWidth = 4.6;
    ctx.stroke();
    ctx.strokeStyle = '#2B3E34';
    ctx.lineWidth = 2.8;
    ctx.stroke();
    ctx.strokeStyle = '#48C26A';
    ctx.lineWidth = 1.0;
    ctx.stroke();
    // Amber LED marker nodes along arch
    for (let i = 0; i < 5; i++) {
      const a = garlandStart + ((garlandEnd - garlandStart) * i) / 4;
      ctx.fillStyle = '#F29A4C';
      ctx.fillRect(crownCx + Math.cos(a) * 128 - 1.5, crownCy + Math.sin(a) * 128 - 1.5, 3, 3);
    }
    ctx.restore();

    // 3. 5 Gunmetal Steel Lane Dividers with amber LED tips
    for (const d of engine.topLaneDividers) {
      ctx.save();
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(d.a.x, d.a.y);
      ctx.lineTo(d.b.x, d.b.y);
      ctx.strokeStyle = '#060C09';
      ctx.lineWidth = 7.4;
      ctx.stroke();
      ctx.strokeStyle = '#2D4237';
      ctx.lineWidth = 4.4;
      ctx.stroke();
      ctx.strokeStyle = '#48C26A';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      // Amber cap LEDs on outer & inner tips
      for (const tip of [d.a, d.b]) {
        ctx.fillStyle = '#060C09';
        ctx.beginPath();
        ctx.arc(tip.x, tip.y, 3.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#F29A4C';
        ctx.beginPath();
        ctx.arc(tip.x, tip.y, 2.0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 4. 4 Hexagonal Cyber-Range Rollover Pads (M-O-C-K)
    for (const lane of engine.topLanes) {
      const isSkill = engine.skillShotActive && lane.index === engine.skillShotLane;
      const blink = isSkill && Math.floor(timeSec * 6) % 2 === 0;
      const lit = lane.lit || lane.flashMs > 0;

      ctx.save();
      ctx.translate(lane.x, lane.y);

      if (blink) {
        ctx.strokeStyle = '#F29A4C';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(0, 0, 12.5, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.save();
      ctx.rotate(lane.angleRad);
      const traceHex = (rad: number): void => {
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
          const a = (i * Math.PI) / 3 - Math.PI / 6;
          const hx = Math.cos(a) * rad;
          const hy = Math.sin(a) * rad;
          if (i === 0) ctx.moveTo(hx, hy);
          else ctx.lineTo(hx, hy);
        }
        ctx.closePath();
      };
      ctx.fillStyle = blink ? '#F29A4C' : lit ? '#48C26A' : '#14261D';
      ctx.strokeStyle = blink ? '#FFF0D6' : lit ? '#8CE6A8' : '#335942';
      ctx.lineWidth = 1.5;
      traceHex(10);
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      drawPixelText(
        ctx,
        lane.label,
        0,
        -3,
        blink || lit ? '#060C09' : '#BFE8CA',
        1,
        'center',
      );
      ctx.restore();
    }
  }

  private drawCabinetWalls(
    ctx: CanvasRenderingContext2D,
    engine: Table4Engine,
    _timeSec: number,
  ): void {
    ctx.save();
    // 1. Armored Gunmetal One-Way Spring Shooter Gate at (315, 194) -> (348, 146)
    const openAngle = -engine.plungerGateAnim * 0.72;
    ctx.save();
    ctx.translate(315, 194);
    ctx.rotate(openAngle);
    ctx.strokeStyle = '#060C09';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(33, -48);
    ctx.stroke();
    ctx.strokeStyle = engine.plungerGateOpen ? '#48C26A' : '#F29A4C';
    ctx.lineWidth = 3.0;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(33, -48);
    ctx.stroke();
    // Steel hinge bolt
    ctx.fillStyle = '#2B3E34';
    ctx.strokeStyle = '#060C09';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(0, 0, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#48C26A';
    ctx.beginPath();
    ctx.arc(0, 0, 2.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 2. Brushed-steel armored inlane guide rails & dividers
    const drawRail = (pts: ReadonlyArray<[number, number]>): void => {
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
      ctx.strokeStyle = '#060C09';
      ctx.lineWidth = 8;
      ctx.stroke();
      ctx.strokeStyle = '#2A3D33';
      ctx.lineWidth = 5;
      ctx.stroke();
      ctx.strokeStyle = '#48C26A';
      ctx.lineWidth = 1.4;
      ctx.stroke();
    };
    drawRail([
      [40, 629],
      [40, 754],
      [96, 790],
    ]);
    drawRail([
      [282, 629],
      [282, 754],
      [226, 790],
    ]);

    // Steel post caps with amber indicator pips on lane dividers
    for (const [px, py] of [
      [40, 629],
      [282, 629],
    ] as const) {
      ctx.fillStyle = '#F29A4C';
      ctx.strokeStyle = '#060C09';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(px, py, 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawApronFallback(ctx: CanvasRenderingContext2D): void {
    // Sleek olive-gunmetal console apron fallback drawn only before PNG overlay finishes decoding
    const drawApron = (
      pts: ReadonlyArray<[number, number]>,
      rimStart: [number, number],
      rimEnd: [number, number],
    ): void => {
      const aGrad = ctx.createLinearGradient(rimStart[0], rimStart[1], rimEnd[0], 880);
      aGrad.addColorStop(0, '#16261E');
      aGrad.addColorStop(1, '#09120E');
      ctx.fillStyle = aGrad;
      ctx.beginPath();
      pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = '#060C09';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(rimStart[0], rimStart[1]);
      ctx.lineTo(rimEnd[0], rimEnd[1]);
      ctx.stroke();
      ctx.strokeStyle = '#48C26A';
      ctx.lineWidth = 2.0;
      ctx.stroke();
    };
    ctx.save();
    drawApron([[12, 794], [118, 856], [118, 880], [12, 880]], [12, 794], [118, 856]);
    drawApron([[310, 794], [204, 856], [204, 880], [310, 880]], [310, 794], [204, 856]);
    ctx.restore();
  }

  private drawGreenhouseMartAndCanopyHollow(
    ctx: CanvasRenderingContext2D,
    engine: Table4Engine,
    timeSec: number,
  ): void {
    // 1. Tactical Range Armory Bunker
    const mx = engine.greenhouseMartPos.x;
    const my = engine.greenhouseMartPos.y;
    const mr = engine.greenhouseMartPos.radius;
    const martFlash = engine.martFlashMs > 0;
    const martUnlocked = engine.martUnlocked;
    const martOpen = martUnlocked && engine.martDoorHits >= 2;
    const martOnCd = !martUnlocked && engine.martPostExitCooldownMs > 0;
    ctx.save();
    ctx.translate(mx, my);

    // Grounded offset deck drop-shadow & bolted gunmetal mounting baseplate
    ctx.fillStyle = 'rgba(2, 8, 5, 0.55)';
    ctx.beginPath();
    ctx.arc(2, 3, mr + 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#122019';
    ctx.strokeStyle = '#314A3D';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, 0, mr + 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    for (let i = 0; i < 4; i++) {
      const ra = (i * Math.PI) / 2 + Math.PI / 4;
      ctx.fillStyle = '#4A6958';
      ctx.fillRect(Math.cos(ra) * (mr + 1.8) - 1, Math.sin(ra) * (mr + 1.8) - 1, 2, 2);
    }

    ctx.fillStyle = 'rgba(4, 10, 7, 0.55)';
    ctx.beginPath();
    ctx.ellipse(0, 6, mr + 4, mr * 0.72, 0, 0, Math.PI * 2);
    ctx.fill();

    // Armored steel housing base
    ctx.fillStyle = martFlash ? '#E8FCFF' : '#1A2B22';
    ctx.strokeStyle = '#060C09';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(0, 0, mr + 1.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Status beacon ring when unlocked
    if (martUnlocked) {
      ctx.strokeStyle = martOpen ? '#F29A4C' : `rgba(72, 194, 106, ${(0.55 + 0.45 * Math.sin(timeSec * 7.5)).toFixed(2)})`;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(0, 0, mr + 4.4, 0.45, 1.85);
      ctx.stroke();
    }

    // Bunker armor cap & recessed illuminated phosphor CRT window slits
    ctx.fillStyle = '#2B3F34';
    ctx.strokeStyle = martOpen ? '#F29A4C' : '#48C26A';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.roundRect(-mr + 3, -mr + 5, (mr - 3) * 2, mr + 3, 4);
    ctx.fill();
    ctx.stroke();

    for (const lx of [-8, 0, 8]) {
      ctx.fillStyle = martFlash ? '#FFFFFF' : martOpen ? '#F29A4C' : martUnlocked ? '#48C26A' : '#183324';
      ctx.fillRect(lx - 2.4, -2, 4.8, 7);
    }

    // Roof vents & top status diode
    ctx.fillStyle = '#111D17';
    ctx.fillRect(-10, -10, 20, 4);
    ctx.fillStyle = martOpen ? '#F29A4C' : martUnlocked ? '#48C26A' : '#3C5948';
    ctx.beginPath();
    ctx.arc(0, -mr - 1.5, 2.5, 0, Math.PI * 2);
    ctx.fill();

    drawPixelText(
      ctx,
      martOnCd
        ? `CD ${formatTimerClock(engine.martPostExitCooldownMs, 1)}`
        : !martUnlocked
          ? 'LOCK'
          : martOpen
            ? 'OPEN'
            : 'ARMORY',
      0,
      -mr - 11,
      martOnCd ? '#8EA89A' : !martUnlocked ? '#5E806E' : martOpen ? '#F29A4C' : '#48C26A',
      1,
      'center',
    );

    for (let i = 0; i < 3; i++) {
      const px = (i - 1) * 9;
      const py = mr + 7.5;
      const lit = martUnlocked && i < engine.martDoorHits;
      ctx.fillStyle = lit ? '#F29A4C' : '#0E1F16';
      ctx.strokeStyle = lit ? '#FFE6C2' : martUnlocked ? '#48C26A' : '#264432';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(px, py, 3.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();

    // 2. Armored OpFor Core Scoop
    const hx = engine.canopyHollowPos.x;
    const hy = engine.canopyHollowPos.y;
    const hr = engine.canopyHollowPos.radius;
    const hollowFlash = engine.hollowFlashMs > 0;
    const nearBoss = engine.hollowHits === 4;
    ctx.save();
    ctx.translate(hx, hy);

    // Recessed dark floor shadow & bolted gunmetal deck collar
    ctx.fillStyle = 'rgba(2, 8, 5, 0.6)';
    ctx.beginPath();
    ctx.arc(1.5, 2.5, hr + 4.0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#111E17';
    ctx.strokeStyle = '#335040';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, 0, hr + 4.0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    for (let i = 0; i < 4; i++) {
      const ra = (i * Math.PI) / 2 + Math.PI / 4;
      ctx.fillStyle = '#4D6D5B';
      ctx.fillRect(Math.cos(ra) * (hr + 1.6) - 1, Math.sin(ra) * (hr + 1.6) - 1, 2, 2);
    }

    const ringPulse = nearBoss ? 0.65 + 0.35 * Math.sin(timeSec * 8) : 0.4 + 0.18 * Math.sin(timeSec * 3);
    ctx.strokeStyle = nearBoss
      ? `rgba(232, 93, 117, ${ringPulse.toFixed(2)})`
      : `rgba(72, 194, 106, ${ringPulse.toFixed(2)})`;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(0, 0, hr + 5.5, 0, Math.PI * 2);
    ctx.stroke();

    const pitGrad = ctx.createRadialGradient(0, 0, 2, 0, 0, hr + 1.5);
    pitGrad.addColorStop(0, '#040907');
    pitGrad.addColorStop(0.68, hollowFlash ? '#E85D75' : '#26141A');
    pitGrad.addColorStop(1, '#3D2A2E');
    ctx.fillStyle = pitGrad;
    ctx.strokeStyle = nearBoss ? '#E85D75' : '#F29A4C';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(0, 0, hr + 1.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    const vicFrame = resolveTable4FrameIndex(
      engine.elapsedMs,
      engine.hollowFlashMs,
      nearBoss ? 220 : 420,
      nearBoss && Math.floor(timeSec * 4) % 2 === 0,
    );
    drawTable4SpriteFrame(ctx, 'dropC', vicFrame, 0, -1, 0.72);

    for (let i = 0; i < 5; i++) {
      const px = -41 + i * 7.2;
      const py = 14.5;
      const lit = i < engine.hollowHits;
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = lit ? (nearBoss ? '#E85D75' : '#F29A4C') : '#0E1F16';
      ctx.strokeStyle = lit ? '#FFE6C2' : '#2E6342';
      ctx.lineWidth = 1.1;
      ctx.fillRect(-2.3, -2.3, 4.6, 4.6);
      ctx.strokeRect(-2.3, -2.3, 4.6, 4.6);
      ctx.restore();
    }
    drawPixelText(
      ctx,
      nearBoss ? 'BOSS!' : 'OPFOR',
      -26.6,
      20.5,
      nearBoss ? '#E85D75' : '#48C26A',
      1,
      'center',
    );
    ctx.restore();
  }

  private drawGrowthPedestalAndLeafStones(
    ctx: CanvasRenderingContext2D,
    engine: Table4Engine,
    timeSec: number,
  ): void {
    const pos = engine.growthPedestalPos;
    const gp = engine.growthPedestal;
    const hitFlash = Math.max(0, Math.min(1, gp.flashMs / 180));
    const evoFlash = Math.max(0, Math.min(1, gp.upgradeFlashMs / 500));

    // 1. Stage 2 Drill Tokens
    if (gp.stage === 2) {
      const stoneFrame = resolveTable4FrameIndex(engine.elapsedMs, 0, 210, false, 'spin4');
      for (const stone of gp.leafStones) {
        const sFlash = Math.max(0, Math.min(1, stone.flashMs / 240));
        ctx.save();
        ctx.translate(stone.x, stone.y);

        if (stone.collected) {
          ctx.fillStyle = '#091610';
          ctx.strokeStyle = sFlash > 0.1 ? '#FFE6C2' : 'rgba(72, 194, 106, 0.42)';
          ctx.lineWidth = sFlash > 0.1 ? 2.2 : 1.4;
          ctx.beginPath();
          ctx.arc(0, 0, 7.5 + sFlash * 6, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        } else {
          const beacon = 0.4 + 0.4 * Math.sin(timeSec * 6.5 + stone.id * 1.9);
          ctx.strokeStyle = `rgba(242, 154, 76, ${beacon.toFixed(2)})`;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(0, 0, 13 + Math.sin(timeSec * 4 + stone.id) * 1.8, 0, Math.PI * 2);
          ctx.stroke();

          ctx.fillStyle = 'rgba(4, 10, 7, 0.55)';
          ctx.beginPath();
          ctx.ellipse(0, 12, 7.5, 2.8, 0, 0, Math.PI * 2);
          ctx.fill();

          const bobY = Math.sin(timeSec * 4.5 + stone.id * 2.1) * 2.2;
          const perStoneFrame = ((stoneFrame + stone.id) % 4) as 0 | 1 | 2 | 3;
          drawTable4SpriteFrame(ctx, 'tokenShard', perStoneFrame, 0, bobY, 0.96);
        }
        ctx.restore();
      }
    }

    // 2. Armored Readiness Staging Rig Holo-Chamber
    const isTuckedRight = pos.x >= 285;
    ctx.save();
    if (isTuckedRight) {
      ctx.beginPath();
      ctx.rect(0, 0, 310, WORLD_HEIGHT);
      ctx.clip();
    }
    ctx.translate(pos.x, pos.y);

    if (evoFlash > 0.05) {
      ctx.strokeStyle = `rgba(242, 154, 76, ${evoFlash.toFixed(2)})`;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(0, 0, pos.radius + 4 + (1 - evoFlash) * 14, 0, Math.PI * 2);
      ctx.stroke();
    } else if (gp.stage === 2) {
      const auraPulse = 0.45 + 0.35 * Math.sin(timeSec * 5.5);
      ctx.strokeStyle = `rgba(72, 194, 106, ${auraPulse.toFixed(2)})`;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(0, 0, pos.radius + 3.2, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Gunmetal collar base
    ctx.fillStyle = '#060C09';
    ctx.beginPath();
    ctx.arc(0, 0, pos.radius + 2.6, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = hitFlash > 0.2 ? '#FFE6C2' : '#2E4539';
    ctx.beginPath();
    ctx.arc(0, 0, pos.radius + 1.4, 0, Math.PI * 2);
    ctx.fill();

    // Inner recessed holo-pad
    const domeGrad = ctx.createRadialGradient(-2, -3, 1.5, 0, 0, pos.radius);
    domeGrad.addColorStop(0, hitFlash > 0.2 ? '#E8FCFF' : '#204A38');
    domeGrad.addColorStop(0.7, '#0F261C');
    domeGrad.addColorStop(1, '#07120D');
    ctx.fillStyle = domeGrad;
    ctx.beginPath();
    ctx.arc(0, 0, pos.radius - 1.1, 0, Math.PI * 2);
    ctx.fill();

    const stageId = gp.stage === 2 ? 'pedestal3' : gp.stage === 1 ? 'pedestal2' : 't4_01';
    const stageScale = isTuckedRight
      ? gp.stage === 2
        ? 0.68
        : gp.stage === 1
          ? 0.76
          : 0.8
      : gp.stage === 2
        ? 0.78
        : gp.stage === 1
          ? 0.9
          : 0.95;
    const stageFrame = resolveTable4FrameIndex(
      engine.elapsedMs,
      Math.max(gp.flashMs, gp.upgradeFlashMs),
      380,
    );
    drawTable4SpriteFrame(ctx, stageId, stageFrame, isTuckedRight ? -1 : 0, -1, stageScale);

    ctx.strokeStyle = gp.stage === 2 || hitFlash > 0.2 ? '#FFE6C2' : '#F29A4C';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(0, 0, pos.radius - 1.1, 0, Math.PI * 2);
    ctx.stroke();

    const litCount = gp.stage === 2 ? gp.leafStones.filter((s) => s.collected).length : gp.hits;
    if (isTuckedRight) {
      for (let i = 0; i < 3; i++) {
        const px = -pos.radius - 6.5;
        const py = (i - 1) * 7.5;
        const lit = i < litCount;
        ctx.fillStyle = lit ? (gp.stage === 2 ? '#48C26A' : '#F29A4C') : '#0E1F16';
        ctx.strokeStyle = lit ? '#FFE6C2' : '#2E6342';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(px, py, 2.7, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      drawPixelText(
        ctx,
        gp.stage === 2 ? 'DRILL' : `UPG ${gp.stage + 1}`,
        4,
        -pos.radius - 14.5,
        gp.stage === 2 ? '#48C26A' : '#F29A4C',
        1,
        'right',
      );
    } else {
      for (let i = 0; i < 3; i++) {
        const px = (i - 1) * 9.5;
        const py = i === 1 ? -pos.radius - 7 : -pos.radius - 5.2;
        const lit = i < litCount;
        ctx.fillStyle = lit ? (gp.stage === 2 ? '#48C26A' : '#F29A4C') : '#0E1F16';
        ctx.strokeStyle = lit ? '#FFE6C2' : '#2E6342';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(px, py, 3.0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      drawPixelText(
        ctx,
        gp.stage === 2 ? 'DRILL' : `UPG ${gp.stage + 1}`,
        0,
        -pos.radius - 15.5,
        gp.stage === 2 ? '#48C26A' : '#F29A4C',
        1,
        'center',
      );
    }
    ctx.restore();
  }

  private drawDropBankAndSpinner(
    ctx: CanvasRenderingContext2D,
    engine: Table4Engine,
    state: GameState,
    timeSec: number,
  ): void {
    // 1. Recessed Tactical Inject Server Bay / Cooling Vent Housing (x = 275..310, y = 243..341)
    ctx.save();
    ctx.beginPath();
    ctx.rect(275, 243, 35, 98);
    ctx.clip();

    // Outer recessed steel housing frame
    ctx.fillStyle = '#070E0B';
    ctx.fillRect(276, 245, 33, 94);
    ctx.fillStyle = '#182620';
    ctx.fillRect(277.5, 246.5, 30, 91);
    ctx.strokeStyle = '#335243';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(277.5, 246.5, 30, 91);

    // Subtle amber hazard corner ticks
    ctx.fillStyle = '#F29A4C';
    ctx.fillRect(277, 246, 5, 2);
    ctx.fillRect(303, 246, 5, 2);
    ctx.fillRect(277, 336, 5, 2);
    ctx.fillRect(303, 336, 5, 2);

    // Cooling vent louver lines inside bay
    ctx.fillStyle = '#0D1713';
    for (let vy = 250; vy <= 334; vy += 4) {
      ctx.fillRect(280, vy, 25, 1.5);
    }

    // 3 Server Rack Nodes aligned with engine.dropTargets[0..2]
    for (let i = 0; i < engine.dropTargets.length; i++) {
      const dt = engine.dropTargets[i];
      const lx = 294;
      const ly = dt.y;

      if (dt.isDown) {
        ctx.fillStyle = '#0A130F';
        ctx.strokeStyle = '#264234';
        ctx.lineWidth = 1;
        ctx.fillRect(lx - 9, ly - 8, 18, 16);
        ctx.strokeRect(lx - 9, ly - 8, 18, 16);
        ctx.fillStyle = '#48C26A';
        ctx.fillRect(lx - 5, ly - 1, 10, 2);
      } else {
        const pulse = 0.55 + 0.45 * Math.sin(timeSec * 5 + i * 1.4);
        ctx.fillStyle = '#1E3329';
        ctx.strokeStyle = `rgba(92, 225, 230, ${pulse.toFixed(2)})`;
        ctx.lineWidth = 1.1;
        ctx.fillRect(lx - 9.5, ly - 8.5, 19, 17);
        ctx.strokeRect(lx - 9.5, ly - 8.5, 19, 17);

        const ltFrame = resolveTable4FrameIndex(engine.elapsedMs, dt.flashMs, 420);
        drawTable4SpriteFrame(ctx, 'pondActor', ltFrame, lx, ly - 0.5, 0.68);
      }
    }
    ctx.restore();

    // 1b. 3 Armored Drop-Target Blades at (dt.x, dt.y)
    ctx.save();
    for (const dt of engine.dropTargets) {
      ctx.save();
      ctx.translate(dt.x, dt.y);
      if (dt.isDown) {
        ctx.fillStyle = '#08120E';
        ctx.strokeStyle = '#2A4A3A';
        ctx.lineWidth = 1.2;
        ctx.fillRect(-5, -10, 10, 20);
        ctx.strokeRect(-5, -10, 10, 20);
        ctx.fillStyle = '#1B3A2C';
        ctx.fillRect(-2, -2, 4, 4);
      } else {
        const isFlash = dt.flashMs > 0;
        ctx.fillStyle = isFlash ? '#FFE6C2' : '#2C4237';
        ctx.strokeStyle = '#060C09';
        ctx.lineWidth = 1.4;
        ctx.fillRect(-5, -10.5, 10, 21);
        ctx.strokeRect(-5, -10.5, 10, 21);

        ctx.fillStyle = isFlash ? '#FFFFFF' : '#F29A4C';
        ctx.fillRect(-4, -9.5, 8, 2);
        ctx.fillRect(-4, 7.5, 8, 2);

        ctx.fillStyle = isFlash ? '#E8FCFF' : '#5CE1E6';
        ctx.fillRect(-2.5, -5.5, 5, 11);
        ctx.fillStyle = '#0A1A16';
        ctx.fillRect(-1, -3, 2, 6);
      }
      ctx.restore();
    }
    ctx.restore();

    // 2. Left Telemetry Signal Rotor Vane Spinner
    const sx = engine.spinnerPos.x;
    const sy = engine.spinnerPos.y;
    const scaleY = Math.cos(engine.spinnerAngle);
    const frontFace = scaleY >= 0;
    const absY = Math.abs(scaleY);
    const halfH = Math.max(1.8, absY * 8.4);
    const spinningFast = Math.abs(engine.spinnerAngVel) > 0.12;
    const charged = state.spinnerCharge >= 100;

    ctx.save();
    ctx.translate(sx, sy);

    // Steel crossbar axle
    ctx.strokeStyle = '#060C09';
    ctx.lineWidth = 4.0;
    ctx.beginPath();
    ctx.moveTo(-19.5, 0);
    ctx.lineTo(18.5, 0);
    ctx.stroke();
    ctx.strokeStyle = '#6A8276';
    ctx.lineWidth = 1.8;
    ctx.stroke();

    // Gunmetal side-arm mounting brackets + amber bolts
    for (const [bx, bw, rx] of [
      [-21.0, 6.2, -17.9],
      [14.2, 6.0, 17.2],
    ] as const) {
      ctx.fillStyle = '#2B3E34';
      ctx.strokeStyle = '#060C09';
      ctx.lineWidth = 1.3;
      ctx.fillRect(bx, -4, bw, 8);
      ctx.strokeRect(bx, -4, bw, 8);
      ctx.fillStyle = '#F29A4C';
      ctx.fillRect(rx - 1, -1, 2, 2);
    }

    // Rectangular louvered radar signal rotor vane
    const vaneG = ctx.createLinearGradient(0, -halfH, 0, halfH);
    if (frontFace) {
      vaneG.addColorStop(0, '#5CE1E6');
      vaneG.addColorStop(0.5, '#1B4A48');
      vaneG.addColorStop(1, '#48C26A');
    } else {
      vaneG.addColorStop(0, '#F29A4C');
      vaneG.addColorStop(0.5, '#4A2B14');
      vaneG.addColorStop(1, '#F2C94C');
    }
    ctx.fillStyle = vaneG;
    ctx.strokeStyle = '#060C09';
    ctx.lineWidth = 1.4;
    ctx.fillRect(-15, -halfH, 30, halfH * 2);
    ctx.strokeRect(-15, -halfH, 30, halfH * 2);

    // Waveform chevron line across rotor face
    ctx.strokeStyle = frontFace ? '#E8FCFF' : '#FFF0D6';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(-12, 0);
    ctx.lineTo(-5, -halfH * 0.45);
    ctx.lineTo(0, halfH * 0.45);
    ctx.lineTo(6, -halfH * 0.45);
    ctx.lineTo(12, 0);
    ctx.stroke();

    // Orbiting telemetry glint pips when spinning fast or charged
    if (spinningFast || charged) {
      const sparkSpeed = spinningFast ? 14 : 4.5;
      const sparkCount = spinningFast ? 4 : 3;
      for (let i = 0; i < sparkCount; i++) {
        const a = timeSec * sparkSpeed + (i * Math.PI * 2) / sparkCount;
        const ox = Math.cos(a) * 17;
        const oy = Math.sin(a) * (spinningFast ? 10 : 7.5);
        ctx.fillStyle = i % 2 === 0 ? '#5CE1E6' : '#F29A4C';
        ctx.fillRect(Math.round(ox - 1.5), Math.round(oy - 1.5), 3, 3);
      }
    }

    // Mini telemetry charge bar below spinner
    const pct = Math.min(1, state.spinnerCharge / 100);
    ctx.fillStyle = '#091410';
    ctx.fillRect(-14, 12.5, 28, 5);
    ctx.fillStyle = pct >= 1 && Math.floor(timeSec * 6) % 2 === 0 ? '#F29A4C' : '#48C26A';
    ctx.fillRect(-14, 12.5, 28 * pct, 5);
    ctx.restore();
  }

  private drawBumpersAndVineKicker(
    ctx: CanvasRenderingContext2D,
    engine: Table4Engine,
    _timeSec: number,
  ): void {
    // 1. 3× Sim Node Bumpers (armored olive-gunmetal & phosphor-emerald collars)
    for (const b of engine.bumpers) {
      const flash = b.flashMs > 0;
      const scale = flash ? 1.12 : 1;
      ctx.save();
      ctx.translate(b.x, b.y);
      // Fixed floor-bolted shadow & riveted gunmetal mounting collar beneath bumper cap
      ctx.fillStyle = 'rgba(2, 8, 5, 0.55)';
      ctx.beginPath();
      ctx.arc(2, 3, b.radius + 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#122019';
      ctx.strokeStyle = '#335040';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(0, 0, b.radius + 4.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      for (let i = 0; i < 4; i++) {
        const ra = (i * Math.PI) / 2 + Math.PI / 4;
        ctx.fillStyle = '#537360';
        ctx.fillRect(Math.cos(ra) * (b.radius + 2.8) - 1, Math.sin(ra) * (b.radius + 2.8) - 1, 2, 2);
      }

      ctx.scale(scale, scale);

      if (flash) {
        ctx.fillStyle = 'rgba(242, 154, 76, 0.45)';
        ctx.beginPath();
        ctx.arc(0, 0, b.radius + 6, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.fillStyle = '#060C09';
      ctx.beginPath();
      ctx.arc(0, 0, b.radius + 2.6, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = flash ? '#FFE6C2' : '#354F41';
      ctx.beginPath();
      ctx.arc(0, 0, b.radius + 1.0, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = flash ? '#F29A4C' : '#48C26A';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(0, 0, b.radius + 0.5, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = '#112219';
      ctx.beginPath();
      ctx.arc(0, 0, b.radius - 1.5, 0, Math.PI * 2);
      ctx.fill();

      const vpFrame = resolveTable4FrameIndex(engine.elapsedMs, b.flashMs, 380);
      drawTable4SpriteFrame(ctx, 'bloomCap', vpFrame, 0, -1, 1.26);
      ctx.restore();
    }

    // 2. Range Kicker (gunmetal armored collar)
    const kx = engine.vineKickerPos.x;
    const ky = engine.vineKickerPos.y;
    const kr = engine.vineKickerPos.radius;
    const kFlash = engine.vineKickerFlashMs > 0;
    ctx.save();
    ctx.translate(kx, ky);
    // Floor-bolted shadow & riveted gunmetal mounting collar
    ctx.fillStyle = 'rgba(2, 8, 5, 0.55)';
    ctx.beginPath();
    ctx.arc(1.5, 2.5, kr + 4.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#122019';
    ctx.strokeStyle = '#335040';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(0, 0, kr + 4.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.scale(kFlash ? 1.14 : 1, kFlash ? 1.14 : 1);

    if (kFlash) {
      ctx.fillStyle = 'rgba(72, 194, 106, 0.45)';
      ctx.beginPath();
      ctx.arc(0, 0, kr + 5.5, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = '#060C09';
    ctx.beginPath();
    ctx.arc(0, 0, kr + 2.4, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = kFlash ? '#FFE6C2' : '#354F41';
    ctx.beginPath();
    ctx.arc(0, 0, kr + 0.8, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#10242A';
    ctx.beginPath();
    ctx.arc(0, 0, kr - 1.4, 0, Math.PI * 2);
    ctx.fill();

    const tgFrame = resolveTable4FrameIndex(engine.elapsedMs, engine.vineKickerFlashMs, 380);
    drawTable4SpriteFrame(ctx, 'vineNode', tgFrame, 0, 0, 0.74);
    ctx.restore();

    // 2 compact upgrade pips beside Range Kicker
    ctx.save();
    for (let i = 0; i < 2; i++) {
      const px = kx + 13;
      const py = ky + (i === 0 ? -5 : 5);
      const lit = i < engine.vineNodeUpgradeHits;
      ctx.fillStyle = lit ? '#F29A4C' : '#0E1F16';
      ctx.strokeStyle = lit ? '#FFE6C2' : '#48C26A';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.arc(px, py, 2.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawLowerBayAndKickbacks(
    ctx: CanvasRenderingContext2D,
    engine: Table4Engine,
    state: GameState,
    timeSec: number,
  ): void {
    // 1. Armored olive-gunmetal & phosphor-emerald slingshots
    for (const s of engine.slingshots) {
      const [v0, v1, v2] = s.vertices;
      const flash = s.flashMs > 0;
      const cx = (v0.x + v1.x + v2.x) / 3;
      const cy = (v0.y + v1.y + v2.y) / 3;
      ctx.save();
      // Grounded dark deck drop-shadow & beveled gunmetal floor mounting flange
      ctx.save();
      ctx.translate(2, 4);
      ctx.beginPath();
      ctx.moveTo(v0.x, v0.y);
      ctx.lineTo(v1.x, v1.y);
      ctx.lineTo(v2.x, v2.y);
      ctx.closePath();
      ctx.fillStyle = 'rgba(2, 8, 5, 0.58)';
      ctx.fill();
      ctx.restore();

      ctx.beginPath();
      ctx.moveTo(v0.x, v0.y);
      ctx.lineTo(v1.x, v1.y);
      ctx.lineTo(v2.x, v2.y);
      ctx.closePath();
      ctx.lineJoin = 'round';
      ctx.lineWidth = 9.5;
      ctx.strokeStyle = '#294436';
      ctx.stroke();
      ctx.lineWidth = 6;
      ctx.strokeStyle = '#060C09';
      ctx.stroke();

      ctx.lineWidth = 3.2;
      ctx.strokeStyle = flash ? '#F29A4C' : '#48C26A';
      ctx.stroke();

      const facetCols = flash
        ? ['#FFF0D6', '#F29A4C', '#48C26A']
        : ['#1D362A', '#14261E', '#264536'];
      const verts = [v0, v1, v2];
      for (let i = 0; i < 3; i++) {
        const a = verts[i];
        const b = verts[(i + 1) % 3];
        ctx.fillStyle = facetCols[i];
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.lineTo(cx, cy);
        ctx.closePath();
        ctx.fill();
      }

      ctx.strokeStyle = 'rgba(72, 194, 106, 0.38)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(v0.x, v0.y);
      ctx.lineTo(cx, cy);
      ctx.lineTo(v2.x, v2.y);
      ctx.stroke();

      // Corner anchor bolts (amber-capped steel posts)
      for (const v of s.vertices) {
        ctx.fillStyle = '#F29A4C';
        ctx.strokeStyle = '#060C09';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(v.x, v.y, 4.0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#FFF0D6';
        ctx.beginPath();
        ctx.arc(v.x - 1, v.y - 1, 1.1, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 2. S-Y-N-C Bottom Rollover Pads
    for (const lane of engine.bottomLanes) {
      const lit = lane.lit || lane.flashMs > 0;
      ctx.save();
      ctx.translate(lane.x, lane.y);
      // Recessed dark steel backing bezel & offset shadow
      ctx.fillStyle = 'rgba(2, 8, 5, 0.5)';
      ctx.beginPath();
      ctx.arc(1.5, 2, 12.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0E1A14';
      ctx.strokeStyle = '#294436';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(0, 0, 12.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#060C09';
      ctx.beginPath();
      ctx.arc(0, 0, 10.6, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = lit ? '#F29A4C' : '#354F41';
      ctx.beginPath();
      ctx.arc(0, 0, 9.6, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = lit ? '#48C26A' : '#10241A';
      ctx.beginPath();
      ctx.arc(0, 0, 8, 0, Math.PI * 2);
      ctx.fill();
      drawPixelText(ctx, lane.label, 0, -3, lit ? '#060C09' : '#BFE8CA', 1, 'center');
      ctx.restore();
    }

    // 2b. Shared 4-Pinball S-Y-N-C Stage Insert Arc
    const arcActivated =
      engine.petalRoulette.phase !== 'IDLE' ||
      (engine.bottomLanes.length === 4 && engine.bottomLanes.every((l) => l.lit));
    drawArcLetterPanel(ctx, {
      cx: 161,
      arcCenterY: 716,
      arcRadius: 104,
      orbRadius: 10.5,
      litLaneCount: engine.bottomLanes.filter((l) => l.lit).length,
      arcActivated,
      nowMs: timeSec * 1000,
      outlineColor: '#060C09',
      trimIdleColor: '#3B5C4A',
      trimActiveColor: '#F29A4C',
      strobeFlashColor: '#48C26A',
      unlitBottomColor: '#0F2219',
      unlitCenterColor: '#193326',
      unlitTextColor: '#7EA68C',
      litRimColor: '#E8FCFF',
      unlitTopColors: ['#4A2428', '#1A3E42', '#1F3624', '#382C4C'],
      letters: ['S', 'Y', 'N', 'C'],
    });

    // 3. Armored outlane kickback pads (gunmetal + phosphor-emerald)
    const armed = state.spinnerCharge >= 100;
    const drawKickback = (x: number, y: number, flashMs: number): void => {
      ctx.save();
      ctx.translate(x, y);

      // Offset dark floor shadow & mounting plate
      ctx.fillStyle = 'rgba(2, 8, 5, 0.55)';
      ctx.beginPath();
      ctx.roundRect(-12, -13.5, 27, 31, 5);
      ctx.fill();
      ctx.fillStyle = '#0D1913';
      ctx.strokeStyle = '#274234';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect(-13.5, -15.5, 27, 31, 5);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = armed ? '#1F4D34' : '#14241C';
      ctx.strokeStyle = armed ? '#48C26A' : '#324C3E';
      ctx.lineWidth = 1.9;
      ctx.beginPath();
      ctx.roundRect(-12, -14, 24, 28, 4);
      ctx.fill();
      ctx.stroke();

      if (armed || flashMs > 0) {
        const pulse = 0.6 + 0.4 * Math.sin(timeSec * 8);
        ctx.strokeStyle = `rgba(242, 154, 76, ${pulse.toFixed(2)})`;
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.arc(0, 0, 13.5, 0, Math.PI * 2);
        ctx.stroke();

        const wbFrame = resolveTable4FrameIndex(engine.elapsedMs, flashMs, 380);
        drawTable4SpriteFrame(ctx, 'dropB', wbFrame, 0, 0, 0.85);
      } else {
        const bsFrame = resolveTable4FrameIndex(engine.elapsedMs, 0, 440);
        drawTable4SpriteFrame(ctx, 'dropA', bsFrame, 0, 1, 0.78);
      }
      ctx.restore();
    };
    drawKickback(26, 766, engine.leftKickbackFlashMs);
    drawKickback(296, 766, engine.rightKickbackFlashMs);

    // 4. Amber-Gold Center Drain Pin
    const pinR = state.getEffectiveCenterPinSpec().radius;
    const pinFlashing = engine.centerPinFlashMs > 0;
    if (state.easyMode || pinFlashing) {
      const pulse = pinFlashing ? 0.9 : 0.4 + 0.25 * Math.sin(timeSec * 6);
      ctx.save();
      ctx.strokeStyle = pinFlashing
        ? `rgba(255, 230, 194, ${pulse.toFixed(2)})`
        : `rgba(72, 194, 106, ${pulse.toFixed(2)})`;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(engine.centerPinPos.x, engine.centerPinPos.y, pinR + (pinFlashing ? 4.2 : 3.2), 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    ctx.fillStyle = pinFlashing ? '#FFE6C2' : '#F29A4C';
    ctx.strokeStyle = '#060C09';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(engine.centerPinPos.x, engine.centerPinPos.y, pinR, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 5. Shared Unified EMBLEM 04 Ball Saver Gauge
    drawEmblemBallSaver(ctx, { tableId: 'table4', state, nowMs: timeSec * 1000 });
  }

  private drawPetalRoulette(
    ctx: CanvasRenderingContext2D,
    engine: Table4Engine,
    state: GameState,
    timeSec: number,
  ): void {
    const pr = engine.petalRoulette;
    if (pr.phase === 'IDLE') return;
    if (
      pr.phase === 'ACTIVE' &&
      (engine.catchEncounter.active || engine.skywayBoss.active || state.upgradeModeActive)
    ) {
      return;
    }
    const cap = engine.balls.find((inst) => inst.body.id === pr.capturedBallId);
    drawCenterBonusRoulette(
      ctx,
      pr,
      engine.getActivePetalRouletteOptions(),
      {
        vortexName: 'SIM VORTEX',
        bgDark: '#0A1611',
        bgFlash: '#173828',
        coreColor: '#060D09',
        ringColors: ['#11281D', '#193C2A', '#0D1E16', '#060D09'],
        armMain: '#48C26A',
        armAlt: '#F29A4C',
        sparkMain: '#E8FCFF',
        sparkAlt: '#FFE6C2',
        rimIdle: '#48C26A',
        rimReveal: '#F29A4C',
        textAccent: '#48C26A',
      },
      timeSec,
      cap
        ? {
            x: cap.body.position.x,
            y: cap.body.position.y,
            vx: cap.body.velocity.x,
            vy: cap.body.velocity.y,
            roll: cap.roll,
            ballTheme: state.getBallColorTheme(),
          }
        : null,
    );
  }

  private drawBambooPlungerChute(
    ctx: CanvasRenderingContext2D,
    engine: Table4Engine,
    timeSec: number,
  ): void {
    const cx = engine.plungerCenterX;
    const restY = engine.plungerRestingY;
    const maxPull = engine.plungerMaxPullPx;
    const rawPull = engine.plungerVisualPull || engine.plungerPullRatio;
    const pullRatio = Math.max(0, engine.plungerPullRatio);
    const pullClamped = Math.max(-0.22, Math.min(1.04, rawPull));
    const tipY = restY + pullClamped * maxPull;

    const isWhipShot = engine.rescueBoost.projectileActive;
    const isLaunching = rawPull < -0.02 || engine.plungerRecoil > 0.14 || isWhipShot;
    const isPulling = !isLaunching && rawPull > 0.08;

    let frameIdx: 0 | 1 | 2 | 3;
    let bodyY: number;
    if (isLaunching) {
      frameIdx = 3;
      bodyY = 848 - Math.min(8, engine.plungerRecoil * 10);
    } else if (isPulling) {
      frameIdx = 2;
      bodyY = 856 + pullClamped * 5;
    } else {
      frameIdx = timeSec % 3.2 > 3.02 ? 1 : 0;
      bodyY = 854 + Math.sin(timeSec * 3.2) * 0.8;
    }

    ctx.save();
    // 1. Bottom-to-top power chevrons cleanly above resting ball
    if (pullRatio > 0.05) {
      const activeBars = Math.ceil(pullRatio * 5);
      for (let i = 0; i < 5; i++) {
        const cy = 746 - i * 16;
        ctx.strokeStyle = i < activeBars ? '#F29A4C' : 'rgba(72, 194, 106, 0.25)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(cx - 7, cy + 4);
        ctx.lineTo(cx, cy - 2);
        ctx.lineTo(cx + 7, cy + 4);
        ctx.stroke();
      }
    }

    // 2. Dark steel tactical launch rail floor pad (x = 321..347, y = 865..874)
    ctx.fillStyle = '#060C09';
    ctx.fillRect(321, 865, 26, 9);
    ctx.fillStyle = '#1E2E26';
    ctx.fillRect(322, 866, 24, 7);
    ctx.fillStyle = '#48C26A';
    ctx.fillRect(323, 866, 6, 1.5);
    ctx.fillRect(339, 866, 6, 1.5);
    ctx.fillStyle = '#F29A4C';
    ctx.fillRect(331, 866, 6, 1.5);

    // 3. Helper: 3-pass armored fiber tether cable (zero shadowBlur)
    const strokeFiberCable = (buildPath: () => void): void => {
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = '#060C09';
      ctx.lineWidth = 4.4;
      ctx.beginPath();
      buildPath();
      ctx.stroke();
      ctx.strokeStyle = '#2B4237';
      ctx.lineWidth = 2.6;
      ctx.stroke();
      ctx.strokeStyle = '#5CE1E6';
      ctx.lineWidth = 1.0;
      ctx.stroke();
    };

    const drawClampNode = (lx: number, ly: number): void => {
      ctx.fillStyle = '#060C09';
      ctx.fillRect(lx - 2.5, ly - 2.5, 5, 5);
      ctx.fillStyle = '#F29A4C';
      ctx.fillRect(lx - 1.5, ly - 1.5, 3, 3);
    };

    // 4. Twin armored fiber tether cables anchored to launch cradle tipY
    if (isWhipShot) {
      const px = engine.rescueBoost.projX;
      const py = engine.rescueBoost.projY;
      for (const side of [-1, 1] as const) {
        strokeFiberCable(() => {
          ctx.moveTo(cx + side * 4.5, bodyY - 4);
          ctx.lineTo(px + side * 4, py);
        });
      }
      ctx.fillStyle = '#5CE1E6';
      ctx.beginPath();
      ctx.arc(px, py, 8.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#E8FCFF';
      ctx.strokeStyle = '#060C09';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(px, py, 4.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (isLaunching) {
      const tipTop = tipY - 4;
      for (const side of [-1, 1] as const) {
        const vx = cx + side * 5.5;
        strokeFiberCable(() => {
          ctx.moveTo(cx + side * 5, bodyY - 2);
          ctx.lineTo(vx, tipTop);
        });
        drawClampNode(vx, tipTop);
        ctx.strokeStyle = 'rgba(92, 225, 230, 0.55)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(cx + side * 9.5, tipTop + 18);
        ctx.lineTo(cx + side * 9.5, Math.min(bodyY - 12, tipTop + 46));
        ctx.stroke();
      }
    } else {
      const t = isPulling ? Math.min(1, rawPull) : 0;
      const bowX = 9.5 + 2.5 * t;
      const lowDip = isPulling ? 8 * t : 0;
      const cradleY = tipY + 1;

      strokeFiberCable(() => {
        ctx.moveTo(cx - 5.5, cradleY);
        ctx.lineTo(cx + 5.5, cradleY);
      });

      for (const side of [-1, 1] as const) {
        const ax = cx + side * 5;
        const ay = bodyY - 2;
        const c1x = Math.max(322.5, Math.min(345.5, cx + side * bowX));
        const c1y = ay + lowDip - (ay - cradleY) * 0.22;
        const c2x = Math.max(322.5, Math.min(345.5, cx + side * (bowX - 1.2)));
        const c2y = cradleY + (ay - cradleY) * 0.34;
        strokeFiberCable(() => {
          ctx.moveTo(ax, ay);
          ctx.bezierCurveTo(c1x, c1y, c2x, c2y, cx + side * 5.5, cradleY);
        });
        drawClampNode(cx + side * 6.5, cradleY);
      }
    }

    // 5. Animated 4-frame TunnelActor launch unit sprite
    drawTable4SpriteFrame(ctx, 'tunnelActor', frameIdx, cx, bodyY, 1);

    // 6. Weak-pull Mid-Air X-Ramp Rescue Emblem
    if (engine.rescueBoost.armed) {
      const blink = Math.floor(timeSec * 8) % 2 === 0;
      ctx.fillStyle = blink ? '#48C26A' : '#1E4F32';
      ctx.strokeStyle = '#060C09';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(240, 420, 68, 26, 4);
      ctx.fill();
      ctx.stroke();
      drawPixelText(ctx, 'TAP!', 274, 425, '#060C09', 1, 'center');
      drawPixelText(ctx, 'X-RAMP', 274, 434, '#060C09', 1, 'center');
    }

    ctx.restore();
  }

  private drawFlippers(
    ctx: CanvasRenderingContext2D,
    engine: Table4Engine,
    timeSec: number,
  ): void {
    const drawMain = (f: Table4Engine['leftFlipper']): void => {
      drawCrispFlipper(ctx, {
        pivotX: f.pivotX,
        pivotY: f.pivotY,
        angle: f.currentAngle,
        length: f.length,
        thickness: f.thickness,
        side: f.side,
        variant: 'table4',
      });
    };
    drawMain(engine.leftFlipper);
    drawMain(engine.rightFlipper);
    this.drawVirtualUpperFlipper(ctx, engine.upperLeftFlipper, timeSec);
    this.drawVirtualUpperFlipper(ctx, engine.upperRightFlipper, timeSec);
  }

  private drawVirtualUpperFlipper(
    ctx: CanvasRenderingContext2D,
    f: Table4Engine['upperLeftFlipper'],
    timeSec: number,
  ): void {
    const active = f.pressed;
    const phaseFlash = Math.max(0, Math.min(1, (f.phaseFlashMs ?? 0) / 150));
    const reach = f.length - f.thickness;
    const rBase = f.thickness * 0.52;
    const rTip = f.thickness * 0.36;

    ctx.save();
    // 1. Riveted brass pivot socket with glowing cyan-emerald core
    ctx.beginPath();
    ctx.arc(f.pivotX, f.pivotY, 8, 0, Math.PI * 2);
    ctx.fillStyle = '#0B2416';
    ctx.fill();
    ctx.strokeStyle = '#07170D';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(f.pivotX, f.pivotY, 5.6, 0, Math.PI * 2);
    ctx.strokeStyle = '#D9B150';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(f.pivotX, f.pivotY, 2.8, 0, Math.PI * 2);
    ctx.fillStyle = active || phaseFlash > 0.15 ? '#E8FCFF' : '#5CE1E6';
    ctx.fill();

    // 2. Translucent cyan-emerald crystal leaf blade
    ctx.save();
    ctx.translate(f.pivotX, f.pivotY);
    ctx.rotate(f.currentAngle);

    ctx.beginPath();
    ctx.arc(0, 0, rBase, Math.PI * 0.5, Math.PI * 1.5);
    ctx.lineTo(reach, -rTip);
    ctx.arc(reach, 0, rTip, -Math.PI * 0.5, Math.PI * 0.5);
    ctx.closePath();

    const fillAlpha = Math.min(0.8, (active ? 0.62 : 0.32) + phaseFlash * 0.36);
    const bladeG = ctx.createLinearGradient(0, -rBase, 0, rBase);
    bladeG.addColorStop(0, active ? `rgba(184, 250, 255, ${fillAlpha.toFixed(2)})` : `rgba(92, 225, 230, ${fillAlpha.toFixed(2)})`);
    bladeG.addColorStop(1, `rgba(140, 230, 115, ${(fillAlpha * 0.85).toFixed(2)})`);
    ctx.fillStyle = bladeG;
    ctx.fill();

    if (active || phaseFlash > 0.2) {
      ctx.strokeStyle = active ? '#E8FCFF' : '#F2C94C';
      ctx.lineWidth = 1.9;
      ctx.stroke();
    } else {
      ctx.strokeStyle = '#5CE1E6';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 3]);
      ctx.lineDashOffset = -timeSec * 16;
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Central leaf-vein spine + angled lateral veins
    ctx.strokeStyle = active ? '#FFFFFF' : 'rgba(232, 252, 255, 0.82)';
    ctx.lineWidth = active ? 1.8 : 1.2;
    ctx.beginPath();
    ctx.moveTo(4, 0);
    ctx.lineTo(reach - 1, 0);
    for (const vx of [11, 18, 25]) {
      ctx.moveTo(vx, 0);
      ctx.lineTo(vx + 3, -3.2);
      ctx.moveTo(vx, 0);
      ctx.lineTo(vx + 3, 3.2);
    }
    ctx.stroke();
    ctx.restore();

    // 3. World-space upward pass-through chevrons on BOTH sides when idle
    if (!active) {
      const chevAlpha = Math.min(1, 0.48 + 0.24 * Math.sin(timeSec * 4.8) + phaseFlash * 0.4);
      ctx.strokeStyle = `rgba(232, 252, 255, ${chevAlpha.toFixed(2)})`;
      ctx.lineWidth = 1.25;
      for (const dist of [14, 26]) {
        const cx = f.pivotX + Math.cos(f.currentAngle) * dist;
        const cy = f.pivotY + Math.sin(f.currentAngle) * dist;
        ctx.beginPath();
        ctx.moveTo(cx - 2.6, cy + 1.6);
        ctx.lineTo(cx, cy - 2.0);
        ctx.lineTo(cx + 2.6, cy + 1.6);
        ctx.stroke();
      }
    }

    ctx.restore();
  }

  private drawCenterNodeCenterpiece(
    ctx: CanvasRenderingContext2D,
    engine: Table4Engine,
    _timeSec: number,
  ): void {
    const sp = engine.solarPrism;
    const vinePrimed = sp.primedLane === 'vineLR' && sp.windowMs > 0;
    const trellisPrimed = sp.primedLane === 'trellisRL' && sp.windowMs > 0;
    const sfFrame = resolveTable4FrameIndex(
      engine.elapsedMs,
      sp.bloomFlashMs,
      420,
      vinePrimed || trellisPrimed,
    );
    const px = engine.solarPrismPos.x;
    const py = engine.solarPrismPos.y;
    const popHit = sp.bloomFlashMs > 200;
    // Subtle dark emerald floor medallion disc so CenterNode pops cleanly beneath X-wireforms
    ctx.save();
    if (popHit) {
      ctx.strokeStyle = 'rgba(255, 224, 102, 0.85)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(px, py, 17.5, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(8, 28, 16, 0.72)';
    ctx.beginPath();
    ctx.arc(px, py, 14.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = popHit ? '#FFF6B8' : '#C9A84C';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // 3 compact golden sun-petal pips below medallion (3 hits = Solar Bloom 8s 2X Frenzy)
    for (let i = 0; i < 3; i++) {
      const pipX = px + (i - 1) * 7;
      const pipY = py + 18.5;
      const lit = i < engine.centerNodeHits;
      ctx.fillStyle = lit ? '#FFE066' : '#102F1C';
      ctx.strokeStyle = lit ? '#FFF6B8' : '#6EBF86';
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.arc(pipX, pipY, 2.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();

    ctx.save();
    ctx.translate(px, py);
    if (popHit) ctx.scale(1.14, 1.14);
    drawTable4SpriteFrame(
      ctx,
      'centerNode',
      sfFrame,
      0,
      0,
      0.85,
    );
    ctx.restore();
  }

  private drawCenterNodeProtectiveWalls(
    ctx: CanvasRenderingContext2D,
    engine: Table4Engine,
  ): void {
    const { cx, cy, radius, halfSpanDeg } = engine.centerNodeWallConfig;
    const degToRad = Math.PI / 180;
    const sides: Array<{ side: 'left' | 'right'; centerDeg: number }> = [
      { side: 'left', centerDeg: 180 },
      { side: 'right', centerDeg: 0 },
    ];

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    for (const { side, centerDeg } of sides) {
      const startRad = (centerDeg - halfSpanDeg) * degToRad;
      const endRad = (centerDeg + halfSpanDeg) * degToRad;

      // 1. Offset drop shadow grounded on compass floor
      ctx.strokeStyle = 'rgba(4, 14, 8, 0.52)';
      ctx.lineWidth = 15;
      ctx.beginPath();
      ctx.arc(cx + 2, cy + 5, radius, startRad, endRad);
      ctx.stroke();

      // 2. Crisp dark outer pixel-art outline
      ctx.strokeStyle = '#060C09';
      ctx.lineWidth = 16;
      ctx.beginPath();
      ctx.arc(cx, cy, radius, startRad, endRad);
      ctx.stroke();

      // 3. Armored gunmetal steel outer rim + phosphor-emerald edge highlight
      ctx.strokeStyle = '#2B3E34';
      ctx.lineWidth = 13;
      ctx.beginPath();
      ctx.arc(cx, cy, radius, startRad, endRad);
      ctx.stroke();

      ctx.strokeStyle = '#48C26A';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(cx - 0.5, cy - 0.6, radius + 4.8, startRad, endRad);
      ctx.stroke();

      // 4. Inner dark recess channel
      ctx.strokeStyle = '#060C09';
      ctx.lineWidth = 8.8;
      ctx.beginPath();
      ctx.arc(cx, cy, radius, startRad, endRad);
      ctx.stroke();

      // 5. Armored slate-emerald shield body
      ctx.strokeStyle = '#182C23';
      ctx.lineWidth = 6.6;
      ctx.beginPath();
      ctx.arc(cx, cy, radius, startRad, endRad);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(92, 225, 230, 0.35)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.arc(cx, cy, radius - 2.3, startRad + 0.06, endRad - 0.06);
      ctx.stroke();

      // Armor plate seam joints
      ctx.strokeStyle = '#091410';
      ctx.lineWidth = 1.15;
      for (const frac of [0.22, 0.48, 0.74]) {
        const a = startRad + frac * (endRad - startRad);
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * (radius - 3.3), cy + Math.sin(a) * (radius - 3.3));
        ctx.lineTo(cx + Math.cos(a) * (radius + 3.3), cy + Math.sin(a) * (radius + 3.3));
        ctx.stroke();
      }

      // 6. Raised amber status LEDs recessed along shield arc
      for (const frac of [0.2, 0.5, 0.8]) {
        const a = startRad + frac * (endRad - startRad);
        const mx = cx + Math.cos(a) * radius;
        const my = cy + Math.sin(a) * radius;
        ctx.fillStyle = side === 'left' ? '#E85D75' : '#5CE1E6';
        ctx.fillRect(mx - 1.3, my - 1.3, 2.6, 2.6);
      }

      // 7. Steel bolt endcaps centered at both arc termini
      for (const endRadPt of [startRad, endRad]) {
        const rx = cx + Math.cos(endRadPt) * radius;
        const ry = cy + Math.sin(endRadPt) * radius;
        ctx.fillStyle = '#060C09';
        ctx.beginPath();
        ctx.arc(rx, ry, 3.1, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#F29A4C';
        ctx.beginPath();
        ctx.arc(rx, ry, 2.0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FFF0D6';
        ctx.beginPath();
        ctx.arc(rx - 0.5, ry - 0.5, 0.8, 0, Math.PI * 2);
        ctx.fill();
      }

      // 8. Brief bright phosphor flash on shield impact
      const flashMs = engine.centerNodeWallFlashMs[side];
      if (flashMs > 0) {
        const alpha = Math.min(1, flashMs / 180) * 0.85;
        ctx.strokeStyle = `rgba(232, 252, 255, ${alpha.toFixed(3)})`;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(cx, cy, radius + 5.6, startRad, endRad);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(cx, cy, radius - 5.6, startRad, endRad);
        ctx.stroke();
      }
    }

    ctx.restore();
  }

  private ensureRailwayCaches(engine: Table4Engine): void {
    if (this.railwayShadowStiltsCache && this.railwayTrackCache) return;

    const leftPts = engine.vineBridgeLRPoints;
    const rightPts = engine.sunbeamTrellisRLPoints;
    const halfW = 6.5;

    // --- 1. Drop Shadows & Gunmetal Steel Support Stilts Cache (drawn BELOW floor balls) ---
    const shCanvas = document.createElement('canvas');
    shCanvas.width = CANVAS_WIDTH;
    shCanvas.height = WORLD_HEIGHT;
    const sg = shCanvas.getContext('2d');
    if (sg) {
      sg.save();
      sg.lineCap = 'round';
      sg.lineJoin = 'round';

      for (const pts of [leftPts, rightPts]) {
        if (pts.length < 2) continue;
        sg.beginPath();
        for (let i = 0; i < pts.length; i++) {
          const sx = pts[i].x + 4;
          const sy = pts[i].y + 11;
          if (i === 0) sg.moveTo(sx, sy);
          else sg.lineTo(sx, sy);
        }
        sg.strokeStyle = 'rgba(3, 8, 6, 0.48)';
        sg.lineWidth = 19;
        sg.stroke();
        sg.strokeStyle = 'rgba(2, 6, 4, 0.36)';
        sg.lineWidth = 11;
        sg.stroke();
      }

      // 3 symmetrical vertical gunmetal steel support stilts per rail
      const stiltSpecs: ReadonlyArray<{ idx: number; dropPx: number }> = [
        { idx: 24, dropPx: 28 },
        { idx: 14, dropPx: 38 },
        { idx: 6, dropPx: 30 },
      ];
      const drawStilt = (anchorX: number, anchorY: number, dropPx: number, accent: string): void => {
        const floorY = anchorY + dropPx;

        sg.fillStyle = 'rgba(3, 8, 6, 0.55)';
        sg.beginPath();
        sg.ellipse(anchorX + 2.5, floorY + 2, 6.2, 3.0, 0, 0, Math.PI * 2);
        sg.fill();

        // Bolted steel foot-pad
        sg.fillStyle = '#060C09';
        sg.beginPath();
        sg.ellipse(anchorX, floorY, 5.4, 3.1, 0, 0, Math.PI * 2);
        sg.fill();
        sg.fillStyle = '#2B3E34';
        sg.beginPath();
        sg.ellipse(anchorX, floorY - 0.3, 4.1, 2.2, 0, 0, Math.PI * 2);
        sg.fill();
        sg.fillStyle = accent;
        sg.fillRect(anchorX - 1.5, floorY - 1.0, 3, 1.4);

        // Vertical gunmetal steel stilt shaft
        sg.strokeStyle = '#060C09';
        sg.lineWidth = 4.4;
        sg.beginPath();
        sg.moveTo(anchorX, anchorY + 2);
        sg.lineTo(anchorX, floorY - 1);
        sg.stroke();
        sg.strokeStyle = '#33483C';
        sg.lineWidth = 2.4;
        sg.stroke();
        sg.strokeStyle = '#6B8878';
        sg.lineWidth = 0.9;
        sg.beginPath();
        sg.moveTo(anchorX - 0.7, anchorY + 3);
        sg.lineTo(anchorX - 0.7, floorY - 2);
        sg.stroke();

        // Collar clamp bracket
        sg.fillStyle = '#060C09';
        sg.fillRect(anchorX - 3.6, anchorY + 1, 7.2, 3.6);
        sg.fillStyle = accent;
        sg.fillRect(anchorX - 2.6, anchorY + 1.8, 5.2, 2.0);
      };

      for (const spec of stiltSpecs) {
        const lp = leftPts[Math.min(leftPts.length - 1, spec.idx)];
        if (!lp) continue;
        drawStilt(lp.x, lp.y, spec.dropPx, '#E85D75');
        drawStilt(322 - lp.x, lp.y, spec.dropPx, '#5CE1E6');
      }
      sg.restore();
    }
    this.railwayShadowStiltsCache = shCanvas;

    // --- 2. Red-Team / Blue-Team Armored Fiber-Optic S-Curve Data Railways ---
    const trCanvas = document.createElement('canvas');
    trCanvas.width = CANVAS_WIDTH;
    trCanvas.height = WORLD_HEIGHT;
    const tg = trCanvas.getContext('2d');
    if (tg) {
      const drawFiberRail = (
        pts: readonly Vec2[],
        railMain: string,
        railHighlight: string,
        rungCol: string,
        ledCol: string,
      ): void => {
        if (pts.length < 2) return;
        tg.save();
        tg.lineCap = 'round';
        tg.lineJoin = 'round';

        const normals: Vec2[] = [];
        for (let i = 0; i < pts.length; i++) {
          const prev = pts[Math.max(0, i - 1)];
          const next = pts[Math.min(pts.length - 1, i + 1)];
          const dx = next.x - prev.x;
          const dy = next.y - prev.y;
          const len = Math.hypot(dx, dy) || 1;
          normals.push({ x: -dy / len, y: dx / len });
        }

        // a) Uniform ~14px steel tie-brackets with center fiber LED pip
        let accum = 0;
        for (let i = 1; i < pts.length; i++) {
          const a = pts[i - 1];
          const b = pts[i];
          const segLen = Math.hypot(b.x - a.x, b.y - a.y) || 1;
          accum += segLen;
          if (accum >= 14) {
            accum = 0;
            const n = normals[i];
            const x0 = b.x - n.x * halfW;
            const y0 = b.y - n.y * halfW;
            const x1 = b.x + n.x * halfW;
            const y1 = b.y + n.y * halfW;
            tg.strokeStyle = '#060C09';
            tg.lineWidth = 3.8;
            tg.beginPath();
            tg.moveTo(x0, y0);
            tg.lineTo(x1, y1);
            tg.stroke();
            tg.strokeStyle = rungCol;
            tg.lineWidth = 2.0;
            tg.stroke();
            tg.fillStyle = ledCol;
            tg.fillRect(Math.round(b.x - 1), Math.round(b.y - 1), 2, 2);
          }
        }

        // b) Twin armored fiber-optic wireform rails
        for (const side of [-1, 1] as const) {
          const traceRail = (offX: number, offY: number): void => {
            tg.beginPath();
            for (let i = 0; i < pts.length; i++) {
              const rx = pts[i].x + normals[i].x * halfW * side + offX;
              const ry = pts[i].y + normals[i].y * halfW * side + offY;
              if (i === 0) tg.moveTo(rx, ry);
              else tg.lineTo(rx, ry);
            }
          };
          traceRail(0, 0);
          tg.strokeStyle = '#060C09';
          tg.lineWidth = 4.6;
          tg.stroke();
          tg.strokeStyle = railMain;
          tg.lineWidth = 2.6;
          tg.stroke();
          traceRail(-0.3, -0.6);
          tg.strokeStyle = railHighlight;
          tg.lineWidth = 1.05;
          tg.stroke();
        }

        // c) Bolted steel terminal collars at top exit and bottom entry
        for (const idx of [0, pts.length - 1]) {
          const p = pts[idx];
          const n = normals[idx];
          for (const side of [-1, 1] as const) {
            const cx = p.x + n.x * halfW * side;
            const cy = p.y + n.y * halfW * side;
            tg.fillStyle = '#060C09';
            tg.fillRect(cx - 2.6, cy - 2.6, 5.2, 5.2);
            tg.fillStyle = railHighlight;
            tg.fillRect(cx - 1.4, cy - 1.4, 2.8, 2.8);
          }
        }
        tg.restore();
      };

      // Red-Team Fiber Railway (left S-curve: crimson #E85D75 / amber #F29A4C)
      drawFiberRail(leftPts, '#E85D75', '#F29A4C', '#384640', '#F29A4C');
      // Blue-Team Fiber Railway (right S-curve: cyan #5CE1E6 / phosphor emerald #48C26A)
      drawFiberRail(rightPts, '#5CE1E6', '#48C26A', '#2B3E36', '#48C26A');
    }
    this.railwayTrackCache = trCanvas;
  }

  private drawRailwayShadowsAndStilts(
    ctx: CanvasRenderingContext2D,
    engine: Table4Engine,
  ): void {
    this.ensureRailwayCaches(engine);
    if (this.railwayShadowStiltsCache) {
      ctx.drawImage(this.railwayShadowStiltsCache, 0, 0);
    }
  }

  private drawBalls(ctx: CanvasRenderingContext2D, engine: Table4Engine, state: GameState): void {
    const ridingIds = new Set(engine.activeRampRides.map((r) => r.ballId));
    for (let i = 0; i < engine.balls.length; i++) {
      const inst = engine.balls[i];
      if (
        engine.catchEncounter.capturedBallId !== null &&
        inst.body.id === engine.catchEncounter.capturedBallId
      ) {
        continue;
      }
      if (
        engine.petalRoulette.capturedBallId !== null &&
        inst.body.id === engine.petalRoulette.capturedBallId
      ) {
        continue;
      }
      if (engine.rootTunnel.active && inst.body.id === engine.rootTunnel.ballId) {
        continue;
      }
      if (ridingIds.has(inst.body.id)) {
        continue;
      }
      const scale =
        engine.sunbeamLaunch.active && i === engine.sunbeamLaunch.activeBallIndex
          ? engine.sunbeamLaunch.ballScale
          : 1;
      ctx.save();
      ctx.translate(inst.body.position.x, inst.body.position.y);
      ctx.scale(scale, scale);
      drawPinball(ctx, {
        x: 0,
        y: 0,
        vx: inst.body.velocity.x,
        vy: inst.body.velocity.y,
        ballRoll: inst.roll,
        theme: state.getBallColorTheme(),
        elevatedOnRamp: false,
      });
      ctx.restore();
    }
  }

  private drawElevatedBalls(
    ctx: CanvasRenderingContext2D,
    engine: Table4Engine,
    state: GameState,
  ): void {
    if (engine.activeRampRides.length === 0) return;
    const ridingIds = new Set(engine.activeRampRides.map((r) => r.ballId));
    for (let i = 0; i < engine.balls.length; i++) {
      const inst = engine.balls[i];
      if (!ridingIds.has(inst.body.id)) continue;
      ctx.save();
      ctx.translate(inst.body.position.x, inst.body.position.y);
      drawPinball(ctx, {
        x: 0,
        y: 0,
        vx: inst.body.velocity.x,
        vy: inst.body.velocity.y,
        ballRoll: inst.roll,
        theme: state.getBallColorTheme(),
        elevatedOnRamp: true,
      });
      ctx.restore();
    }
  }

  private drawSkywayBossAndCatch(
    ctx: CanvasRenderingContext2D,
    engine: Table4Engine,
    state: GameState,
    timeSec: number,
  ): void {
    // 1. Pedestal3 / 18% Rare RelicA Final Skyway Boss
    if (engine.skywayBoss.active && !state.upgradeModeActive) {
      const boss = engine.skywayBoss;
      const spec = TABLE4_SPECIMEN_BY_ID[boss.species];
      const bobY = Math.sin(boss.bobPhase) * 3.5;
      const squash = boss.recoilMs > 0 ? 0.86 : 1;
      const stretch = boss.recoilMs > 0 ? 1.14 : 1;

      ctx.save();
      ctx.translate(boss.x, boss.y + bobY);

      const aura = ctx.createRadialGradient(0, 0, 6, 0, 0, 34);
      aura.addColorStop(
        0,
        boss.flashMs > 0 ? 'rgba(255, 246, 184, 0.72)' : 'rgba(140, 230, 115, 0.34)',
      );
      aura.addColorStop(1, 'rgba(13, 38, 23, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(0, 0, 34, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.scale(stretch, squash);
      if (boss.species === 't4_03') {
        const vFrame = resolveTable4FrameIndex(engine.elapsedMs, boss.flashMs, 340);
        drawTable4SpriteFrame(ctx, boss.isVariant ? 'pedestal3Variant' : 'pedestal3', vFrame, 0, 0, 1.48);
      } else {
        drawSpecimenSprite(ctx, spec, 0, 0, {
          scale: 1.55,
          isVariant: boss.isVariant,
          nowMs: engine.elapsedMs,
        });
      }
      ctx.restore();

      const barW = 54;
      const barX = -barW / 2;
      const barY = -36;
      ctx.fillStyle = '#07170D';
      ctx.fillRect(barX - 1, barY - 1, barW + 2, 7);
      const segW = (barW - (boss.maxHp - 1)) / boss.maxHp;
      for (let i = 0; i < boss.maxHp; i++) {
        ctx.fillStyle = i < boss.hp ? (boss.hp <= 2 ? '#E85D75' : '#8CE673') : '#183D24';
        ctx.fillRect(barX + i * (segW + 1), barY, segW, 5);
      }
      drawPixelText(
        ctx,
        `${boss.isVariant ? '★' : ''}${boss.species.toUpperCase()} ${formatTimerClock(boss.timeRemainingMs, 0)}`,
        0,
        barY - 8,
        '#F2C94C',
        1,
        'center',
      );
      ctx.restore();
    }

    // 2. Wild Grass Capture Mode
    if (engine.catchEncounter.active && engine.catchEncounter.spec) {
      const enc = engine.catchEncounter;
      const spec = engine.catchEncounter.spec;
      drawCaptureEncounterFrame(ctx, {
        cx: enc.x,
        cy: enc.y,
        phase: enc.phase,
        phaseTimerMs: enc.phaseTimerMs,
        timeRemainingMs: enc.timeRemainingMs,
        durationMs: enc.durationMs,
        hits: enc.hits,
        maxHits: enc.maxHits,
        isRetry: enc.isRetry,
        isVariant: enc.isVariant,
        alreadyCaught: enc.alreadyCaught,
        speciesName: spec.name,
        flashMs: enc.flashMs,
        recoilMs: enc.recoilMs,
        wobbleAngle: enc.wobbleAngle,
        catchBallTheme: enc.catchBallTheme,
        outlineColor: '#07170D',
        accentColor: '#8CE673',
        accentRgb: '140, 230, 115',
        pipDimColor: '#102F1C',
        labelColor: '#8CE673',
        nowMs: timeSec * 1000,
        drawSprite: (sx, sy, scale, isUnknown, showVariant) => {
          drawSpecimenSprite(ctx, spec, sx, sy, {
            scale,
            silhouette: isUnknown,
            isVariant: showVariant,
            nowMs: engine.elapsedMs,
          });
        },
      });
    }
  }

  private drawWireforms(
    ctx: CanvasRenderingContext2D,
    engine: Table4Engine,
    state: GameState,
    timeSec: number,
  ): void {
    const drawTwinWireform = (
      pts: readonly Vec2[],
      railColor: string,
      rungColor: string,
      glowActive: boolean,
      shadowOffset?: { x: number; y: number },
    ): void => {
      if (pts.length < 2) return;
      ctx.save();
      const halfW = 7;

      // Subtle drop-shadow separation underneath elevated bridges
      if (shadowOffset) {
        ctx.save();
        ctx.strokeStyle = 'rgba(4, 14, 8, 0.36)';
        ctx.lineWidth = 15;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        for (let i = 0; i < pts.length; i++) {
          const sx = pts[i].x + shadowOffset.x;
          const sy = pts[i].y + shadowOffset.y;
          if (i === 0) ctx.moveTo(sx, sy);
          else ctx.lineTo(sx, sy);
        }
        ctx.stroke();
        ctx.restore();
      }

      // Uniform ~18px cross-rungs (open see-through wireform)
      let accum = 0;
      ctx.strokeStyle = glowActive ? 'rgba(255, 246, 184, 0.88)' : rungColor;
      ctx.lineWidth = 2;
      for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1];
        const b = pts[i];
        const segLen = Math.hypot(b.x - a.x, b.y - a.y) || 1;
        accum += segLen;
        if (accum >= 18) {
          accum = 0;
          const nx = -(b.y - a.y) / segLen;
          const ny = (b.x - a.x) / segLen;
          ctx.beginPath();
          ctx.moveTo(b.x - nx * halfW, b.y - ny * halfW);
          ctx.lineTo(b.x + nx * halfW, b.y + ny * halfW);
          ctx.stroke();
        }
      }

      // Twin metallic rails
      for (const side of [-1, 1]) {
        ctx.beginPath();
        for (let i = 0; i < pts.length; i++) {
          const prev = pts[Math.max(0, i - 1)];
          const next = pts[Math.min(pts.length - 1, i + 1)];
          const dx = next.x - prev.x;
          const dy = next.y - prev.y;
          const len = Math.hypot(dx, dy) || 1;
          const nx = -dy / len;
          const ny = dx / len;
          const rx = pts[i].x + nx * halfW * side;
          const ry = pts[i].y + ny * halfW * side;
          if (i === 0) ctx.moveTo(rx, ry);
          else ctx.lineTo(rx, ry);
        }
        ctx.strokeStyle = '#07170D';
        ctx.lineWidth = 4.4;
        ctx.stroke();
        ctx.strokeStyle = glowActive ? '#FFF6B8' : railColor;
        ctx.lineWidth = 2.2;
        ctx.stroke();
      }
      ctx.restore();
    };

    const drawUpwardEntryArrow = (
      x: number,
      y: number,
      primed: boolean,
      activeGlow: boolean,
    ): void => {
      const bobY = primed ? -Math.abs(Math.sin(timeSec * 7.5)) * 2.0 : 0;
      const pulseA = primed ? 0.8 + 0.2 * Math.sin(timeSec * 10) : activeGlow ? 0.95 : 0.92;
      ctx.save();
      ctx.translate(x, y + bobY);
      ctx.globalAlpha = pulseA;
      ctx.fillStyle = primed || activeGlow ? '#FFF6B8' : '#F2C94C';
      ctx.strokeStyle = '#07170D';
      ctx.lineWidth = 1.6;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(0, -10.5);
      ctx.lineTo(-6.2, 1.5);
      ctx.lineTo(6.2, 1.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Subtle inner gold highlight sliver
      ctx.fillStyle = '#FFFCE0';
      ctx.beginPath();
      ctx.moveTo(0, -7.8);
      ctx.lineTo(-2.5, -1.2);
      ctx.lineTo(0, -2.0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    };

    const drawRailHighlightPulse = (pts: readonly Vec2[], strong: boolean): void => {
      if (pts.length < 2) return;
      const pulse = strong
        ? 0.52 + 0.34 * Math.sin(timeSec * 11)
        : 0.36 + 0.26 * Math.sin(timeSec * 8);
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      const normals: Vec2[] = [];
      for (let i = 0; i < pts.length; i++) {
        const prev = pts[Math.max(0, i - 1)];
        const next = pts[Math.min(pts.length - 1, i + 1)];
        const dx = next.x - prev.x;
        const dy = next.y - prev.y;
        const len = Math.hypot(dx, dy) || 1;
        normals.push({ x: -dy / len, y: dx / len });
      }
      ctx.strokeStyle = `rgba(255, 246, 184, ${pulse.toFixed(3)})`;
      ctx.lineWidth = strong ? 3.2 : 2.3;
      for (const side of [-1, 1] as const) {
        ctx.beginPath();
        for (let i = 0; i < pts.length; i++) {
          const rx = pts[i].x + normals[i].x * 6.5 * side;
          const ry = pts[i].y + normals[i].y * 6.5 * side;
          if (i === 0) ctx.moveTo(rx, ry);
          else ctx.lineTo(rx, ry);
        }
        ctx.stroke();
      }
      ctx.restore();
    };

    const sp = engine.solarPrism;
    const skyGlow = engine.activeRampRides.some((r) => r.type === 'skyway');
    const vineRiding = engine.activeRampRides.some((r) => r.type === 'vineLR');
    const trellisRiding = engine.activeRampRides.some((r) => r.type === 'trellisRL');
    const vinePrimed = sp.primedLane === 'vineLR' && sp.windowMs > 0;
    const trellisPrimed = sp.primedLane === 'trellisRL' && sp.windowMs > 0;
    const vineGlow = vineRiding || engine.vineBridgeFlashMs > 0 || vinePrimed;
    const trellisGlow = trellisRiding || engine.trellisFlashMs > 0 || trellisPrimed;

    // 1. Armored Gunmetal/Emerald Skyway Wireform
    drawTwinWireform(engine.skywayPoints, '#3B5C4A', 'rgba(72, 194, 106, 0.72)', skyGlow);
    if (engine.skywayPoints.length >= 2) {
      const endPt = engine.skywayPoints[engine.skywayPoints.length - 1];
      const prevPt = engine.skywayPoints[engine.skywayPoints.length - 2];
      const exitAngle = Math.atan2(endPt.y - prevPt.y, endPt.x - prevPt.x);
      ctx.save();
      ctx.translate(endPt.x, endPt.y);
      ctx.rotate(exitAngle);
      ctx.fillStyle = '#08120D';
      ctx.strokeStyle = '#060C09';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-2, -8.5);
      ctx.lineTo(6.5, -10.5);
      ctx.lineTo(6.5, 10.5);
      ctx.lineTo(-2, 8.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = skyGlow ? '#E8FCFF' : '#F29A4C';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-2, -8.5);
      ctx.lineTo(6.5, -10.5);
      ctx.lineTo(6.5, 10.5);
      ctx.lineTo(-2, 8.5);
      ctx.stroke();
      ctx.restore();
    }

    // 2. Elevated Red-Team / Blue-Team Fiber-Optic S-Curve Data Railways
    this.ensureRailwayCaches(engine);
    if (this.railwayTrackCache) {
      ctx.drawImage(this.railwayTrackCache, 0, 0);
    }

    if (vineGlow) {
      drawRailHighlightPulse(engine.vineBridgeLRPoints, vineRiding || engine.vineBridgeFlashMs > 0);
    }
    if (trellisGlow) {
      drawRailHighlightPulse(
        engine.sunbeamTrellisRLPoints,
        trellisRiding || engine.trellisFlashMs > 0,
      );
    }

    drawUpwardEntryArrow(
      engine.vineBridgeEntryPos.x,
      engine.vineBridgeEntryPos.y + 12,
      vinePrimed,
      vineRiding || engine.vineBridgeFlashMs > 0,
    );
    drawUpwardEntryArrow(
      engine.trellisEntryPos.x,
      engine.trellisEntryPos.y + 12,
      trellisPrimed,
      trellisRiding || engine.trellisFlashMs > 0,
    );

    // 4. 8-Node Tactical Holo-Core Bracket Ring at (161, 356)
    const prism = engine.solarPrismPos;
    const bloomFlash = Math.max(0, Math.min(1, sp.bloomFlashMs / 420));
    const prismActive = vinePrimed || trellisPrimed || bloomFlash > 0.05;
    ctx.save();
    ctx.translate(prism.x, prism.y);

    if (prismActive) {
      const rayAlpha = Math.max(bloomFlash, 0.42 + 0.28 * Math.sin(timeSec * 8));
      const rayCount = 8;
      ctx.save();
      ctx.rotate(timeSec * (bloomFlash > 0.1 ? 3.2 : 0.9));
      ctx.strokeStyle = `rgba(92, 225, 230, ${rayAlpha.toFixed(2)})`;
      ctx.lineWidth = bloomFlash > 0.1 ? 2.2 : 1.5;
      for (let i = 0; i < rayCount; i++) {
        const a = (i * Math.PI * 2) / rayCount;
        const rIn = prism.radius + 1;
        const rOut = prism.radius + (i % 2 === 0 ? 10 + bloomFlash * 6 : 6 + bloomFlash * 4);
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * rIn, Math.sin(a) * rIn);
        ctx.lineTo(Math.cos(a) * rOut, Math.sin(a) * rOut);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 8 Tactical bracket nodes rotating around Holo-Scenario Core
    ctx.save();
    ctx.rotate(timeSec * 0.35);
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      ctx.save();
      ctx.rotate(a);
      ctx.fillStyle = bloomFlash > 0.15 ? '#E8FCFF' : i % 2 === 0 ? '#48C26A' : '#F29A4C';
      ctx.strokeStyle = '#060C09';
      ctx.lineWidth = 1.0;
      ctx.fillRect(prism.radius - 3.6, -1.8, 5.2, 3.6);
      ctx.strokeRect(prism.radius - 3.6, -1.8, 5.2, 3.6);
      ctx.restore();
    }
    ctx.restore();

    ctx.strokeStyle = '#060C09';
    ctx.lineWidth = 4.0;
    ctx.beginPath();
    ctx.arc(0, 0, prism.radius - 3.6, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = bloomFlash > 0.15 ? '#E8FCFF' : '#48C26A';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(0, 0, prism.radius - 3.6, 0, Math.PI * 2);
    ctx.stroke();

    // 10s combo window countdown arc
    if ((vinePrimed || trellisPrimed) && sp.windowMs > 0) {
      const pct = Math.max(0, Math.min(1, sp.windowMs / 10000));
      ctx.strokeStyle = '#F29A4C';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(0, 0, prism.radius + 3.4, -Math.PI * 0.5, -Math.PI * 0.5 + pct * Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();

    // Skyway 3-Pip Progress at upper-right entry
    for (let i = 0; i < 3; i++) {
      const lit = i < state.skywayPipCount;
      ctx.fillStyle = lit ? '#F2C94C' : '#102F1C';
      ctx.strokeStyle = lit ? '#FFF6B8' : '#2E7346';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(280 + i * 9, 176, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }

  private drawSporeEffectsAndPopups(
    ctx: CanvasRenderingContext2D,
    engine: Table4Engine,
    state: GameState,
    _timeSec: number,
  ): void {
    for (const p of engine.sporeBursts) {
      const alpha = Math.max(0, p.lifeMs / p.maxLifeMs);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    for (const pop of state.popups) {
      const alpha = Math.max(0, pop.lifeMs / pop.maxLifeMs);
      ctx.save();
      ctx.globalAlpha = alpha;
      drawPixelText(ctx, pop.text, pop.x, pop.y, pop.color || PALETTE.WHITE, 1, 'center');
      ctx.restore();
    }
  }
}
