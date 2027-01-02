import {
  BALL_CONFIG,
  CANVAS_WIDTH,
  HUD_HEIGHT,
  PLAYFIELD_VIEW_HEIGHT,
  WORLD_HEIGHT,
  WORLD_WIDTH,
} from '../../config/constants';
import { getOtIcsSiteSpec } from '../../config/cptConfig';
import type { Camera } from '../../game/Camera';
import type { GameState } from '../../game/GameState';
import { TABLE5_SPECIMEN_BY_ID } from '../../game/Table5CompendiumData';
import type {
  Table5Engine,
  SteelBallInstance,
  SteelFlipper,
} from '../../game/tables/Table5Engine';
import type { Vec2 } from '../../game/types';
import { drawPinball } from '../BallRenderer';
import { drawCaptureEncounterFrame } from '../CaptureEncounterRenderer';
import { drawCenterBonusRoulette } from '../CenterRouletteRenderer';
import { drawCenterStageOrb } from '../CenterStageOrbRenderer';
import { drawCrispFlipper } from '../FlipperRenderer';
import { drawEmblemBallSaver } from '../EmblemSaverRenderer';
import { drawPixelText, formatTimerClock } from '../PixelFont';
import { drawArcLetterPanel } from '../ArcLetterRenderer';
import { drawSpecimenSprite } from '../SpecimenSpriteRenderer';
import { preloadTable5FacilityPreviews } from './Table5FacilityAssets';
import { drawTable5FacilitySelector } from './Table5FacilitySelectorRenderer';
import {
  drawTable5ApronOverlay,
  drawTable5BackdropOverlay,
  preloadTable5Overlays,
} from './Table5OverlayAssets';
import {
  drawTable5SpriteFrame,
  resolveTable5FrameIndex,
  type Table5SpriteId,
} from './Table5SpriteSheets';

/** Deterministic pseudo-random helper for cached steel plate toning and rivets. */
function hash2d(a: number, b: number): number {
  const n = Math.sin(a * 127.1 + b * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

/**
 * SCADA / Industrial Control Deck renderer for Table 5 (OT / ICS).
 *
 * Strict 3-tier depth-ordered pipeline with Hybrid Overlay architecture and zero glow blur:
 *   Layer 0: 720x1760 pixel-art SCADA backdrop overlay (with procedural fallback)
 *   Layer 1: Tier 0 Sub-Floor OT Fieldbus Conduit (balls underneath inspection grates)
 *   Layer 2: Tier 1 Main Deck features, flippers, main balls, roulette, catch & field mini-boss
 *   Layer 3: Tier 2 Raised HMI Deck mezzanine, Uplink ramp, OT Busway & elevated balls
 *   Layer 4: Alpha-masked dual SCADA operator console apron foreground overlay
 *   Layer 5: Telemetry sparks, floating popups & screen-space overdrive / site marquee overlays
 */
export class Table5Renderer {
  private staticBackdrop: HTMLCanvasElement | null = null;

  constructor() {
    preloadTable5Overlays();
    preloadTable5FacilityPreviews();
  }

  render(
    ctx: CanvasRenderingContext2D,
    engine: Table5Engine,
    state: GameState,
    camera: Camera,
  ): void {
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, HUD_HEIGHT, CANVAS_WIDTH, PLAYFIELD_VIEW_HEIGHT);
    ctx.clip();

    const offsetY = HUD_HEIGHT - camera.cameraY + camera.shakeY;
    const offsetX = camera.shakeX;
    ctx.translate(offsetX, offsetY);

    const tSec = engine.elapsedMs / 1000;

    // Layer 0: Crisp 16-bit SNES SCADA backdrop overlay (procedural fallback until decoded)
    const drewBackdrop = drawTable5BackdropOverlay(ctx, WORLD_WIDTH, WORLD_HEIGHT);
    if (!drewBackdrop) {
      ctx.drawImage(this.getStaticBackdropCanvas(), 0, 0);
    }

    // Layer 1: Tier 0 Sub-Floor OT Fieldbus Conduit (balls render BELOW grates)
    this.drawSubFloorConduitTunnel(ctx, engine, state, tSec);

    // Layer 2: Tier 1 Main Deck
    this.drawMainDeckInlays(ctx, engine, state, tSec);
    this.drawCabinetFrameAndBlastGate(ctx, engine, tSec);
    this.drawTopCrownLanes(ctx, engine, tSec);
    this.drawTable5BossFoundry(ctx, engine, state, tSec);
    this.drawBumperCoreBumpers(ctx, engine, tSec);
    this.drawForgeSpinner(ctx, engine, state, tSec);
    this.drawDropTargetDropBank(ctx, engine, state, tSec);
    this.drawLighthouseMart(ctx, engine, tSec);
    this.drawMagKicker(ctx, engine, tSec);
    this.drawSlingshotsAndBottomLanes(ctx, engine, state, tSec);
    drawEmblemBallSaver(ctx, { tableId: 'table5', state, nowMs: tSec * 1000 });
    this.drawCenterPin(ctx, engine, state, tSec);
    this.drawPlungerNodePlungerChute(ctx, engine, tSec);
    this.drawMainAndVirtualFlippers(ctx, engine, tSec);
    this.drawForgeRoulette(ctx, engine, state, tSec);
    this.drawMainDeckBalls(ctx, engine, state);
    this.drawSkywayBossAndCatch(ctx, engine, state, tSec);

    // Layer 3: Tier 2 Raised Split-Level HMI Deck Mezzanine & Smooth Gradual Ramps
    this.drawMezzanineAndRampsLayer(ctx, engine, state, tSec);
    this.drawElevatedBalls(ctx, engine, state);

    // Layer 4: Alpha-masked dual SCADA operator console apron foreground overlay
    drawTable5ApronOverlay(ctx, WORLD_WIDTH, WORLD_HEIGHT);

    // Layer 5: Bus sparks, telemetry puffs & floating popups
    this.drawSparksAndPopups(ctx, engine, state);

    ctx.restore();

    // Screen-space OT / ICS facility theme accent frame & site marquee badge
    this.drawOtIcsOverlay(ctx, state);

    // Screen-space 2X Bus Frenzy & HMI Deck Overdrive indicators
    if (state.frenzyRemainingMs > 0 || engine.mezzanineOverdriveMs > 0) {
      this.drawStatusOverlays(ctx, engine, state);
    }

    // Screen-space Ball 1 pre-launch retro CRT ICS facility selector
    if (engine.isOtFacilitySelectorOpen()) {
      drawTable5FacilitySelector(
        ctx,
        state,
        engine.elapsedMs,
        engine.otSelectorSwitchFlashMs,
        engine.otSelectorLeftHeld,
        engine.otSelectorRightHeld,
      );
    }
  }

  private drawOtIcsOverlay(ctx: CanvasRenderingContext2D, state: GameState): void {
    const site = getOtIcsSiteSpec(state.getActiveOtSiteId());
    ctx.save();
    // Subtle site-colored rail accent stripes on left & right screen edges
    ctx.fillStyle = site.palette.accentPrimary;
    ctx.globalAlpha = 0.5;
    ctx.fillRect(0, HUD_HEIGHT + 18, 2.5, PLAYFIELD_VIEW_HEIGHT - 18);
    ctx.fillRect(CANVAS_WIDTH - 2.5, HUD_HEIGHT + 18, 2.5, PLAYFIELD_VIEW_HEIGHT - 18);
    ctx.globalAlpha = 1;

    // Compact illuminated gunmetal facility nameplate centered near bottom above nudge bar
    const w = 176;
    const h = 15;
    const x = Math.round((CANVAS_WIDTH - w) / 2);
    const y = 587;
    ctx.fillStyle = 'rgba(15, 20, 26, 0.92)';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = site.palette.accentPrimary;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.lineWidth = 0.75;
    ctx.strokeRect(x + 2.5, y + 2.5, w - 5, h - 5);
    // Active site LED beacon dots flanking label
    ctx.fillStyle = site.palette.accentPrimary;
    ctx.fillRect(x + 5, y + 5.5, 4, 4);
    ctx.fillRect(x + w - 9, y + 5.5, 4, 4);
    drawPixelText(
      ctx,
      `ICS: ${site.marqueeLabel}`,
      CANVAS_WIDTH / 2,
      y + 5,
      site.palette.charge,
      1,
      'center',
    );
    ctx.restore();
  }

  // ---------------------------------------------------------------------------
  // LAYER 0: Lazily cached 360x880 Heavy Industrial Arc-Foundry backdrop
  // ---------------------------------------------------------------------------
  private getStaticBackdropCanvas(): HTMLCanvasElement {
    if (this.staticBackdrop) return this.staticBackdrop;

    const off = document.createElement('canvas');
    off.width = WORLD_WIDTH;
    off.height = WORLD_HEIGHT;
    const g = off.getContext('2d');
    if (!g) return off;

    // 1. Pure neutral brushed gunmetal steel foundation gradient
    const bg = g.createLinearGradient(0, 0, 0, WORLD_HEIGHT);
    bg.addColorStop(0, '#1A2026');
    bg.addColorStop(0.28, '#29323C');
    bg.addColorStop(0.68, '#232B34');
    bg.addColorStop(1, '#161B21');
    g.fillStyle = bg;
    g.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);

    // 2. Staggered 46x36 weathered brushed gunmetal steel floor plates with weld seams, rivets & oil patina
    const plateW = 46;
    const plateH = 36;
    for (let row = 0; row < 25; row++) {
      const y = row * plateH;
      const offset = (row % 2) * (plateW * 0.5);
      for (let col = -1; col < 9; col++) {
        const x = 12 + col * plateW - offset;
        if (x + plateW < 12 || x > 312) continue;
        const x0 = Math.max(12, x);
        const w = Math.min(312, x + plateW) - x0;
        const h = Math.min(WORLD_HEIGHT, y + plateH) - y;
        if (w < 4 || h < 4) continue;

        const r = hash2d(col + 11, row + 17);
        const baseColor =
          r < 0.24 ? '#28303A' : r < 0.56 ? '#2E3743' : r < 0.84 ? '#343E4B' : '#3A4552';
        g.fillStyle = baseColor;
        g.fillRect(x0 + 1, y + 1, w - 2, h - 2);

        // Directional brushed steel sheen lines (neutral gunmetal grain)
        g.fillStyle = 'rgba(218, 226, 234, 0.042)';
        for (let sy = y + 4; sy < y + h - 3; sy += 5) {
          g.fillRect(x0 + 2, sy, w - 4, 1);
        }
        if (r > 0.58) {
          g.strokeStyle = 'rgba(226, 232, 240, 0.05)';
          g.lineWidth = 1;
          g.beginPath();
          g.moveTo(x0 + 4, y + h - 4);
          g.lineTo(x0 + Math.min(w - 4, 24), y + 4);
          g.stroke();
        }

        // Subtle warm oil/rust edge patina on perimeter & lower plates
        const isPerimeter = x0 <= 48 || x0 + w >= 274 || y >= 560 || (y >= 170 && y <= 240);
        if (isPerimeter && r > 0.28) {
          const patinaStrength = y >= 620 ? 0.1 : 0.06;
          const patina = g.createRadialGradient(
            x0 + (r > 0.6 ? w * 0.82 : w * 0.18),
            y + (hash2d(row, col) > 0.5 ? h * 0.85 : h * 0.15),
            2,
            x0 + w * 0.5,
            y + h * 0.5,
            Math.max(w, h) * 0.72,
          );
          patina.addColorStop(0, `rgba(110, 118, 128, ${(patinaStrength * (0.7 + r * 0.5)).toFixed(3)})`);
          patina.addColorStop(1, 'rgba(110, 118, 128, 0)');
          g.fillStyle = patina;
          g.fillRect(x0 + 1, y + 1, w - 2, h - 2);
        }

        // Weld seam groove + crisp top/left bevel highlight
        g.strokeStyle = '#0D1116';
        g.lineWidth = 1.5;
        g.strokeRect(x0 + 0.5, y + 0.5, w - 1, h - 1);

        g.fillStyle = 'rgba(208, 218, 228, 0.12)';
        g.fillRect(x0 + 1, y + 1, w - 2, 1);
        g.fillRect(x0 + 1, y + 1, 1, h - 2);

        g.fillStyle = 'rgba(8, 11, 15, 0.48)';
        g.fillRect(x0 + 1, y + h - 2, w - 2, 1);
        g.fillRect(x0 + w - 2, y + 1, 1, h - 2);

        // 4 corner rivets per full-enough plate
        if (w >= 18 && h >= 18) {
          const rivetCoords: Array<[number, number]> = [
            [x0 + 4.5, y + 4.5],
            [x0 + w - 4.5, y + 4.5],
            [x0 + 4.5, y + h - 4.5],
            [x0 + w - 4.5, y + h - 4.5],
          ];
          for (const [rx, ry] of rivetCoords) {
            g.fillStyle = '#0E1217';
            g.beginPath();
            g.arc(rx, ry, 1.8, 0, Math.PI * 2);
            g.fill();
            g.fillStyle = '#8E9CAD';
            g.beginPath();
            g.arc(rx - 0.3, ry - 0.3, 1.05, 0, Math.PI * 2);
            g.fill();
          }
        }
      }
    }

    // 2b. Diamond-tread steel checkerplate patches clipped cleanly inside cabinet arch
    g.save();
    g.beginPath();
    g.ellipse(180, 180, 160, 158, 0, Math.PI, Math.PI * 2, false);
    g.lineTo(310, 180);
    g.lineTo(310, WORLD_HEIGHT);
    g.lineTo(12, WORLD_HEIGHT);
    g.lineTo(12, 180);
    g.closePath();
    g.clip();
    // Upper dome flank checkerplates
    this.drawDiamondTreadPatch(g, 16, 90, 80, 100);
    this.drawDiamondTreadPatch(g, 240, 80, 68, 95);
    // Lower slingshot outer bay checkerplates
    this.drawDiamondTreadPatch(g, 14, 600, 54, 65);
    this.drawDiamondTreadPatch(g, 254, 600, 54, 65);
    g.restore();

    // 3. Outer upper-dome steel truss spandrels + Arched Steel Dome Skylight Crown
    g.save();
    g.beginPath();
    g.rect(0, 0, WORLD_WIDTH, 194);
    g.ellipse(180, 180, 168, 166, 0, Math.PI, 0, false);
    g.lineTo(348, 194);
    g.lineTo(12, 194);
    g.closePath();
    g.clip('evenodd');

    g.fillStyle = '#0A0F17';
    g.fillRect(0, 0, WORLD_WIDTH, 194);

    // Subtle diagonal steel cross-truss ribs in dome corners
    g.strokeStyle = '#1C2736';
    g.lineWidth = 3;
    for (let i = -20; i < 380; i += 22) {
      g.beginPath();
      g.moveTo(i, 0);
      g.lineTo(i - 90, 194);
      g.stroke();
      g.beginPath();
      g.moveTo(i, 0);
      g.lineTo(i + 90, 194);
      g.stroke();
    }

    // Subtle recessed molten-amber furnace grates in top-left & top-right spandrels
    this.drawFurnaceGrateVent(g, 8, 10, 62, 40);
    this.drawFurnaceGrateVent(g, 290, 10, 62, 40);
    g.restore();

    // Arched Steel Dome Skylight Crown (6 curved glowing pale-cyan glass panes recessed in arch bezel)
    this.drawDomeSkylightCrown(g);

    // 4. Recessed playfield side-bay trim panels & Left-Wall Armored Flipper Cradle
    g.fillStyle = 'rgba(7, 11, 17, 0.34)';
    g.fillRect(12, 240, 26, 200);
    g.fillRect(284, 344, 26, 134);
    g.strokeStyle = 'rgba(130, 156, 186, 0.14)';
    g.lineWidth = 1;
    g.strokeRect(12.5, 240.5, 25, 199);
    g.strokeRect(284.5, 344.5, 25, 133);

    // Left-Wall Armored Flipper Cradle along x=12..38, y=428..538 framing Upper-Left Virtual Flipper (20, 486)
    this.drawLeftFlipperCradle(g);

    // 5. Recessed shooter-chute backing trough & dark low-contrast industrial piping (x=320..348, y=270..640)
    g.fillStyle = '#0D131B';
    g.fillRect(320, 194, 28, 676);
    g.fillStyle = '#151E2A';
    g.fillRect(322, 194, 24, 676);
    this.drawChuteIndustrialPiping(g);

    // Subtle chute wall rivets
    for (let ry = 224; ry < 854; ry += 42) {
      for (const rx of [323, 345]) {
        g.fillStyle = '#070B11';
        g.beginPath();
        g.arc(rx, ry, 1.4, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = '#4B617A';
        g.beginPath();
        g.arc(rx - 0.2, ry - 0.2, 0.85, 0, Math.PI * 2);
        g.fill();
      }
    }

    // 6. Structural I-beam steel girders along perimeter rails & divider
    this.drawIBeamVertical(g, 0, 180, 12, 700);
    this.drawIBeamVertical(g, 348, 180, 12, 700);
    this.drawIBeamVertical(g, 310, 194, 10, 680);

    // 7. Crisp yellow-black industrial hazard chevrons around key foundry mouths
    // Sub-Floor Tunnel Hatch (72, 554)
    this.drawHazardChevronStrip(g, 49, 572, 46, 6);
    // Plunger floor caution strip
    this.drawHazardChevronStrip(g, 320, 862, 28, 7);

    // 8. Lower aprons with weathered bulkheads & machined-steel Hydraulic Piston Struts
    const drawBulkhead = (pts: ReadonlyArray<[number, number]>): void => {
      g.beginPath();
      pts.forEach(([px, py], i) => (i === 0 ? g.moveTo(px, py) : g.lineTo(px, py)));
      g.closePath();
      const bh = g.createLinearGradient(0, 782, 0, 880);
      bh.addColorStop(0, '#222F3D');
      bh.addColorStop(0.55, '#19232F');
      bh.addColorStop(1, '#121922');
      g.fillStyle = bh;
      g.fill();
      // Subtle rust patina wash in lower outer corners
      const pGrad = g.createRadialGradient(
        pts[0][0] < 160 ? 28 : 294,
        858,
        6,
        pts[0][0] < 160 ? 28 : 294,
        858,
        68,
      );
      pGrad.addColorStop(0, 'rgba(138, 78, 36, 0.22)');
      pGrad.addColorStop(1, 'rgba(138, 78, 36, 0)');
      g.fillStyle = pGrad;
      g.fill();
      g.strokeStyle = '#080D14';
      g.lineWidth = 4;
      g.stroke();
      g.strokeStyle = '#6D829C';
      g.lineWidth = 2;
      g.stroke();
    };
    drawBulkhead([
      [12, 782],
      [96, 846],
      [96, 880],
      [12, 880],
    ]);
    drawBulkhead([
      [310, 782],
      [226, 846],
      [226, 880],
      [310, 880],
    ]);

    // Diagonal machined-steel hydraulic piston struts linking outer bulkheads to flipper corners (96,846) & (226,846)
    this.drawHydraulicPistonStrut(g, 24, 804, 96, 846, true);
    this.drawHydraulicPistonStrut(g, 298, 804, 226, 846, false);

    // Subtle bulkhead corner bolts
    for (const [bx, by] of [
      [18, 796],
      [18, 868],
      [88, 868],
      [304, 796],
      [304, 868],
      [234, 868],
    ] as const) {
      g.fillStyle = '#080D14';
      g.beginPath();
      g.arc(bx, by, 2.2, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#8FA4BE';
      g.beginPath();
      g.arc(bx - 0.4, by - 0.4, 1.3, 0, Math.PI * 2);
      g.fill();
    }

    // 9. Very subtle outer-wall vertical vignette so center deck feels wide & crisp
    const vigL = g.createLinearGradient(12, 0, 40, 0);
    vigL.addColorStop(0, 'rgba(6, 10, 15, 0.35)');
    vigL.addColorStop(1, 'rgba(6, 10, 15, 0)');
    g.fillStyle = vigL;
    g.fillRect(12, 180, 28, 690);

    const vigR = g.createLinearGradient(310, 0, 282, 0);
    vigR.addColorStop(0, 'rgba(6, 10, 15, 0.35)');
    vigR.addColorStop(1, 'rgba(6, 10, 15, 0)');
    g.fillStyle = vigR;
    g.fillRect(282, 180, 28, 690);

    this.staticBackdrop = off;
    return off;
  }

  /** Shared diagonal yellow-black industrial hazard stripe painter for currently clipped shape. */
  private fillHazardStripes(
    g: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    period = 9,
    yellow = '#C9962B',
    dark = '#121820',
  ): void {
    g.fillStyle = dark;
    g.fillRect(x, y, w, h);
    g.fillStyle = yellow;
    const stripeW = period * 0.48;
    const slant = h * 0.72;
    for (let sx = x - slant - period; sx < x + w + slant + period; sx += period) {
      g.beginPath();
      g.moveTo(sx, y + h);
      g.lineTo(sx + stripeW, y + h);
      g.lineTo(sx + stripeW + slant, y);
      g.lineTo(sx + slant, y);
      g.closePath();
      g.fill();
    }
  }

  /** Raised diamond-tread steel checkerplate patch matching concept art flanks & outer bays. */
  private drawDiamondTreadPatch(
    g: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
  ): void {
    g.save();
    g.fillStyle = '#263443';
    g.fillRect(x, y, w, h);

    g.beginPath();
    g.rect(x + 1, y + 1, w - 2, h - 2);
    g.clip();

    const stepX = 11;
    const stepY = 11;
    for (let row = 0; row * stepY < h + stepY; row++) {
      for (let col = 0; col * stepX < w + stepX; col++) {
        const cx = x + col * stepX + (row % 2) * (stepX * 0.5);
        const cy = y + row * stepY;
        const angle = (row + col) % 2 === 0 ? Math.PI * 0.25 : -Math.PI * 0.25;
        g.save();
        g.translate(cx, cy);
        g.rotate(angle);
        // Dark recess shadow on lower-right
        g.fillStyle = 'rgba(7, 11, 17, 0.58)';
        g.beginPath();
        g.ellipse(0.9, 1.0, 3.6, 1.35, 0, 0, Math.PI * 2);
        g.fill();
        // Metallic raised lug highlight
        g.fillStyle = 'rgba(130, 158, 188, 0.42)';
        g.beginPath();
        g.ellipse(0, 0, 3.3, 1.15, 0, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = 'rgba(210, 228, 246, 0.24)';
        g.fillRect(-1.8, -0.7, 3.2, 0.65);
        g.restore();
      }
    }
    g.restore();

    // Subtle weld border & 4 corner rivets
    g.strokeStyle = '#080D14';
    g.lineWidth = 1.2;
    g.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
    g.strokeStyle = 'rgba(165, 192, 220, 0.16)';
    g.lineWidth = 0.8;
    g.strokeRect(x + 1.5, y + 1.5, w - 3, h - 3);
  }

  /** Arched Steel Dome Skylight Crown: 6 curved glowing pale-cyan glass panes inside outer bezel. */
  private drawDomeSkylightCrown(g: CanvasRenderingContext2D): void {
    const cx = 180;
    const cy = 180;
    const outerRx = 171;
    const outerRy = 169;
    const innerRx = 151;
    const innerRy = 149;
    const paneOuterRx = 167.5;
    const paneOuterRy = 165.5;
    const paneInnerRx = 154.5;
    const paneInnerRy = 152.5;

    // Outer recessed steel frame housing
    g.save();
    g.strokeStyle = '#080D14';
    g.lineWidth = 22;
    g.beginPath();
    g.ellipse(cx, cy, (outerRx + innerRx) * 0.5, (outerRy + innerRy) * 0.5, 0, Math.PI, Math.PI * 2);
    g.stroke();

    g.strokeStyle = '#3B4D61';
    g.lineWidth = 18.5;
    g.stroke();

    // 6 wide, bright glowing pale-cyan skylight glass panes spanning the arch
    const totalStart = Math.PI * 1.08;
    const totalEnd = Math.PI * 1.92;
    const paneCount = 6;
    const gap = 0.036;
    const segSpan = (totalEnd - totalStart) / paneCount;

    for (let i = 0; i < paneCount; i++) {
      const a0 = totalStart + i * segSpan + gap * 0.5;
      const a1 = totalStart + (i + 1) * segSpan - gap * 0.5;

      g.beginPath();
      g.ellipse(cx, cy, paneOuterRx, paneOuterRy, 0, a0, a1, false);
      g.ellipse(cx, cy, paneInnerRx, paneInnerRy, 0, a1, a0, true);
      g.closePath();

      const midA = (a0 + a1) * 0.5;
      const gx = cx + Math.cos(midA) * 161;
      const gy = cy + Math.sin(midA) * 159;
      const glassGrad = g.createRadialGradient(gx, gy, 3, gx, gy, 44);
      glassGrad.addColorStop(0, '#ECFCFF');
      glassGrad.addColorStop(0.52, '#A2E3F7');
      glassGrad.addColorStop(1, '#58A7C7');
      g.fillStyle = glassGrad;
      g.fill();

      // Crisp dark steel pane frame border
      g.strokeStyle = '#080D14';
      g.lineWidth = 1.4;
      g.stroke();

      // Inner specular glass bevel highlight along upper edge
      g.strokeStyle = 'rgba(255, 255, 255, 0.82)';
      g.lineWidth = 1.4;
      g.beginPath();
      g.ellipse(cx, cy, paneOuterRx - 2.0, paneOuterRy - 2.0, 0, a0 + 0.02, a1 - 0.02, false);
      g.stroke();
    }

    // Riveted dark steel mullions cleanly separating the 6 panes
    for (let i = 0; i <= paneCount; i++) {
      const a = totalStart + i * segSpan;
      const x1 = cx + Math.cos(a) * (innerRx - 0.5);
      const y1 = cy + Math.sin(a) * (innerRy - 0.5);
      const x2 = cx + Math.cos(a) * (outerRx + 0.5);
      const y2 = cy + Math.sin(a) * (outerRy + 0.5);
      g.strokeStyle = '#080D14';
      g.lineWidth = 3.8;
      g.beginPath();
      g.moveTo(x1, y1);
      g.lineTo(x2, y2);
      g.stroke();
      g.strokeStyle = '#758CA6';
      g.lineWidth = 1.4;
      g.stroke();
    }
    g.restore();
  }

  /** Angled bolted steel bulkhead cradle along left wall (x=12..38, y=428..538) framing Upper-Left Flipper (20,486). */
  private drawLeftFlipperCradle(g: CanvasRenderingContext2D): void {
    g.save();
    g.beginPath();
    g.moveTo(12, 428);
    g.lineTo(24, 428);
    g.lineTo(36, 456);
    g.lineTo(36, 512);
    g.lineTo(24, 538);
    g.lineTo(12, 538);
    g.closePath();

    const cradleG = g.createLinearGradient(12, 0, 38, 0);
    cradleG.addColorStop(0, '#1B2531');
    cradleG.addColorStop(0.55, '#334354');
    cradleG.addColorStop(1, '#202B38');
    g.fillStyle = cradleG;
    g.fill();

    g.strokeStyle = '#080D14';
    g.lineWidth = 2.6;
    g.stroke();

    // Warm brass/bronze bevel trim strip along angled faces
    g.strokeStyle = '#A67C3A';
    g.lineWidth = 1.6;
    g.beginPath();
    g.moveTo(23, 430);
    g.lineTo(34, 457);
    g.lineTo(34, 511);
    g.lineTo(23, 536);
    g.stroke();

    // Dark recessed flipper pivot pocket slot
    g.fillStyle = '#0B121B';
    g.beginPath();
    g.roundRect(14, 464, 16, 42, 4);
    g.fill();
    g.strokeStyle = '#4B617A';
    g.lineWidth = 1.2;
    g.stroke();

    // Steel mounting bolts
    for (const [bx, by] of [
      [18, 436],
      [29, 460],
      [29, 508],
      [18, 530],
    ] as const) {
      g.fillStyle = '#080D14';
      g.beginPath();
      g.arc(bx, by, 2.0, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#A6BBD4';
      g.beginPath();
      g.arc(bx - 0.3, by - 0.3, 1.0, 0, Math.PI * 2);
      g.fill();
    }
    g.restore();
  }

  /** Dark, low-contrast industrial piping recessed in shooter-chute trough (x=320..348, y=270..640). */
  private drawChuteIndustrialPiping(g: CanvasRenderingContext2D): void {
    g.save();
    g.beginPath();
    g.rect(320, 260, 28, 385);
    g.clip();

    // Subtle warm recessed furnace slit near upper chute gate (y=282)
    const slit = g.createRadialGradient(334, 286, 2, 334, 286, 18);
    slit.addColorStop(0, 'rgba(218, 128, 42, 0.24)');
    slit.addColorStop(1, 'rgba(218, 128, 42, 0)');
    g.fillStyle = slit;
    g.fillRect(320, 268, 28, 36);

    // Secondary background vertical pipe (left)
    const p1 = g.createLinearGradient(324, 0, 331, 0);
    p1.addColorStop(0, '#131B24');
    p1.addColorStop(0.45, '#2A3644');
    p1.addColorStop(1, '#101720');
    g.fillStyle = p1;
    g.fillRect(324, 272, 6, 362);

    // Primary layered vertical pipe (right, curving in/out via elbows)
    const p2 = g.createLinearGradient(336, 0, 344, 0);
    p2.addColorStop(0, '#151E28');
    p2.addColorStop(0.4, '#364657');
    p2.addColorStop(0.75, '#24303D');
    p2.addColorStop(1, '#111821');
    g.fillStyle = p2;
    g.fillRect(336, 318, 7.5, 290);

    // Horizontal elbow cross-connectors & small pressure valve drums
    const drawFlange = (fx: number, fy: number, fw: number, fh: number, brass = false): void => {
      g.fillStyle = '#0B1017';
      g.fillRect(fx - 1, fy - 1, fw + 2, fh + 2);
      g.fillStyle = brass ? '#5E482A' : '#3C4D5F';
      g.fillRect(fx, fy, fw, fh);
      g.fillStyle = brass ? '#82643B' : '#52677D';
      g.fillRect(fx, fy, fw, 1);
    };

    // Elbow at top of right pipe (y=318)
    g.strokeStyle = '#0B1017';
    g.lineWidth = 9;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(327, 308);
    g.quadraticCurveTo(339, 308, 339.5, 324);
    g.stroke();
    g.strokeStyle = '#2E3D4D';
    g.lineWidth = 5.5;
    g.stroke();

    // Cross-pipe bridge & valve drum mid-chute (y=412)
    g.fillStyle = '#263342';
    g.fillRect(322, 410, 22, 6);
    g.strokeStyle = '#0B1017';
    g.lineWidth = 1;
    g.strokeRect(322, 410, 22, 6);
    // Low-contrast valve drum
    g.fillStyle = '#1F2A36';
    g.beginPath();
    g.roundRect(327, 456, 12, 24, 3);
    g.fill();
    g.strokeStyle = '#38495C';
    g.lineWidth = 1;
    g.stroke();
    // Subtle dark amber gauge lens
    g.fillStyle = 'rgba(186, 126, 56, 0.36)';
    g.beginPath();
    g.arc(333, 468, 3, 0, Math.PI * 2);
    g.fill();

    // Bottom elbow joint exiting around y=608
    g.strokeStyle = '#0B1017';
    g.lineWidth = 9;
    g.beginPath();
    g.moveTo(339.5, 592);
    g.quadraticCurveTo(339.5, 616, 322, 616);
    g.stroke();
    g.strokeStyle = '#2D3C4C';
    g.lineWidth = 5.5;
    g.stroke();

    // Flange collars along pipes
    drawFlange(323, 294, 8, 4, true);
    drawFlange(323, 366, 8, 3.5);
    drawFlange(335, 344, 9.5, 4);
    drawFlange(335, 428, 9.5, 3.5, true);
    drawFlange(335, 514, 9.5, 4);
    drawFlange(335, 578, 9.5, 3.5);
    drawFlange(323, 540, 8, 3.5);
    g.restore();
  }

  /** Diagonal machined-steel hydraulic piston strut linking outer bulkhead to flipper corner. */
  private drawHydraulicPistonStrut(
    g: CanvasRenderingContext2D,
    outerX: number,
    outerY: number,
    innerX: number,
    innerY: number,
    isLeft: boolean,
  ): void {
    const dx = innerX - outerX;
    const dy = innerY - outerY;
    const len = Math.hypot(dx, dy) || 1;
    const angle = Math.atan2(dy, dx);

    g.save();
    g.translate(outerX, outerY);
    g.rotate(angle);

    // 1. Weathered bronze/brass anchor bracket at outer bulkhead wall
    g.fillStyle = '#080D14';
    g.beginPath();
    g.roundRect(-6, -7, 13, 14, 2);
    g.fill();
    g.fillStyle = '#8C6938';
    g.beginPath();
    g.roundRect(-4.5, -5.5, 10, 11, 1.5);
    g.fill();
    g.fillStyle = '#C49A52';
    g.fillRect(-3.5, -4.5, 8, 2);

    // 2. Dark ribbed coupling boot (0.08..0.18)
    const bootX = len * 0.08;
    const bootW = len * 0.12;
    g.fillStyle = '#0E141C';
    g.fillRect(bootX, -4.8, bootW, 9.6);
    g.fillStyle = '#2F3E4E';
    for (let rx = bootX + 1.5; rx < bootX + bootW - 1; rx += 2.8) {
      g.fillRect(rx, -4.2, 1.4, 8.4);
    }

    // 3. Machined-steel hydraulic cylinder barrel (0.20..0.58)
    const cylX = len * 0.2;
    const cylW = len * 0.38;
    const barrelG = g.createLinearGradient(0, -6.5, 0, 6.5);
    barrelG.addColorStop(0, '#2B3A4A');
    barrelG.addColorStop(0.28, '#95ABC4');
    barrelG.addColorStop(0.56, '#50647A');
    barrelG.addColorStop(0.85, '#344455');
    barrelG.addColorStop(1, '#18212B');
    g.fillStyle = '#080D14';
    g.beginPath();
    g.roundRect(cylX - 1, -7.2, cylW + 2, 14.4, 2);
    g.fill();
    g.fillStyle = barrelG;
    g.beginPath();
    g.roundRect(cylX, -5.8, cylW, 11.6, 1.5);
    g.fill();

    // Bronze collar rings at cylinder ends
    for (const cx of [cylX + 1, cylX + cylW - 5]) {
      g.fillStyle = '#9C753C';
      g.fillRect(cx, -6.2, 4, 12.4);
      g.fillStyle = '#D4AA5C';
      g.fillRect(cx + 0.6, -5.5, 2.8, 2.2);
    }

    // 4. Gleaming chrome piston shaft (0.58..0.88)
    const rodX = cylX + cylW;
    const rodW = len * 0.32;
    const rodG = g.createLinearGradient(0, -3.2, 0, 3.2);
    rodG.addColorStop(0, '#4F647A');
    rodG.addColorStop(0.32, '#EEF6FC');
    rodG.addColorStop(0.62, '#9FB5CC');
    rodG.addColorStop(1, '#2B3947');
    g.fillStyle = '#080D14';
    g.fillRect(rodX, -4.1, rodW, 8.2);
    g.fillStyle = rodG;
    g.fillRect(rodX, -2.8, rodW, 5.6);

    // 5. Bronze/brass anchor pivot bracket bolted to flipper corner
    const pivX = len - 3;
    g.fillStyle = '#080D14';
    g.beginPath();
    g.arc(pivX, 0, 7.6, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#997238';
    g.beginPath();
    g.arc(pivX, 0, 6.0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#D8B268';
    g.beginPath();
    g.arc(pivX - (isLeft ? 1 : -1), -1, 3.2, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#182230';
    g.beginPath();
    g.arc(pivX, 0, 1.8, 0, Math.PI * 2);
    g.fill();

    g.restore();
  }

  private drawIBeamVertical(
    g: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
  ): void {
    const beamGrad = g.createLinearGradient(x, 0, x + w, 0);
    beamGrad.addColorStop(0, '#1B2534');
    beamGrad.addColorStop(0.28, '#5E738E');
    beamGrad.addColorStop(0.55, '#33445B');
    beamGrad.addColorStop(0.85, '#6C83A0');
    beamGrad.addColorStop(1, '#101721');
    g.fillStyle = beamGrad;
    g.fillRect(x, y, w, h);

    // Flange dark bevel lines
    g.fillStyle = '#070B11';
    g.fillRect(x, y, 1, h);
    g.fillRect(x + w - 1, y, 1, h);

    // Cross-web rivets every 34px
    for (let ry = y + 18; ry < y + h - 8; ry += 34) {
      g.fillStyle = '#080D14';
      g.beginPath();
      g.arc(x + w * 0.5, ry, 1.8, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#A6BBD4';
      g.beginPath();
      g.arc(x + w * 0.5 - 0.3, ry - 0.3, 1.0, 0, Math.PI * 2);
      g.fill();
    }
  }

  private drawHazardChevronStrip(
    g: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
  ): void {
    g.save();
    g.fillStyle = '#090D14';
    g.fillRect(x - 1, y - 1, w + 2, h + 2);
    g.beginPath();
    g.rect(x, y, w, h);
    g.clip();

    g.fillStyle = '#181E26';
    g.fillRect(x, y, w, h);

    g.fillStyle = '#C9962B';
    const step = 10;
    for (let sx = x - h; sx < x + w + h; sx += step) {
      g.beginPath();
      g.moveTo(sx, y + h);
      g.lineTo(sx + 4.5, y + h);
      g.lineTo(sx + 4.5 + h * 0.8, y);
      g.lineTo(sx + h * 0.8, y);
      g.closePath();
      g.fill();
    }
    g.restore();
  }

  private drawFurnaceGrateVent(
    g: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
  ): void {
    g.save();
    g.fillStyle = '#151A20';
    g.fillRect(x, y, w, h);
    for (let ly = y + 3; ly < y + h - 2; ly += 6) {
      g.fillStyle = '#2C343E';
      g.fillRect(x + 2, ly, w - 4, 4);
      g.fillStyle = '#151A20';
      g.fillRect(x + 4, ly + 1, w - 14, 1.5);
      g.fillStyle = ((ly >> 2) % 2 === 0) ? '#72D9E6' : '#F2C94C';
      g.fillRect(x + w - 7, ly + 1, 3, 2);
    }
    g.strokeStyle = '#98AABF';
    g.lineWidth = 1.2;
    g.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
    g.restore();
  }

  // ---------------------------------------------------------------------------
  // LAYER 1: Tier 0 Sub-Floor Steel Conduit Tunnel (balls beneath diamond grates)
  // ---------------------------------------------------------------------------
  private drawSubFloorConduitTunnel(
    ctx: CanvasRenderingContext2D,
    engine: Table5Engine,
    state: GameState,
    tSec: number,
  ): void {
    const pts = engine.steelTunnelPoints;
    const entry = engine.tunnelEntryPos;
    const exit = engine.tunnelExitPos;
    const active = engine.activeTunnelRides.length > 0;

    if (pts.length >= 2) {
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      // 1. Deep recessed steel conduit trench floor
      ctx.beginPath();
      pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.strokeStyle = '#070B11';
      ctx.lineWidth = 24;
      ctx.stroke();

      ctx.strokeStyle = '#142332';
      ctx.lineWidth = 18;
      ctx.stroke();

      // Subtle translucent cyan-glass core backing
      ctx.strokeStyle = active
        ? `rgba(92, 212, 232, ${(0.36 + 0.14 * Math.sin(tSec * 10)).toFixed(2)})`
        : 'rgba(66, 152, 184, 0.24)';
      ctx.lineWidth = 13;
      ctx.stroke();

      // 1b. Glowing internal amber/copper induction coil rings inside the glass tube
      let coilAccum = 0;
      for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1];
        const b = pts[i];
        const segLen = Math.hypot(b.x - a.x, b.y - a.y) || 1;
        coilAccum += segLen;
        if (coilAccum >= 18) {
          coilAccum = 0;
          const tx = (b.x - a.x) / segLen;
          const ty = (b.y - a.y) / segLen;
          const nx = -ty;
          const ny = tx;
          const isCopper = i % 2 === 0;
          const pulseA = active ? 0.85 : 0.45 + 0.18 * Math.sin(tSec * 3.8 + i * 0.7);
          ctx.strokeStyle = isCopper
            ? `rgba(240, 162, 64, ${pulseA.toFixed(2)})`
            : `rgba(114, 217, 230, ${(pulseA * 0.9).toFixed(2)})`;
          ctx.lineWidth = isCopper ? 2.6 : 1.8;
          ctx.beginPath();
          ctx.moveTo(b.x - nx * 7.2, b.y - ny * 7.2);
          ctx.lineTo(b.x + nx * 7.2, b.y + ny * 7.2);
          ctx.stroke();
          if (isCopper) {
            ctx.strokeStyle = `rgba(255, 224, 138, ${(pulseA * 0.75).toFixed(2)})`;
            ctx.lineWidth = 0.9;
            ctx.beginPath();
            ctx.moveTo(b.x - nx * 5.2, b.y - ny * 5.2);
            ctx.lineTo(b.x + nx * 5.2, b.y + ny * 5.2);
            ctx.stroke();
          }
        }
      }

      // 2. Traveling cyan/amber pressure pulses inside pipe (under glass & grates!)
      const pulseCount = active ? 6 : 3;
      const pulseSpeed = active ? 0.85 : 0.24;
      for (let i = 0; i < pulseCount; i++) {
        const u = (tSec * pulseSpeed + i / pulseCount) % 1;
        const fIdx = u * (pts.length - 1);
        const i0 = Math.floor(fIdx);
        const i1 = Math.min(pts.length - 1, i0 + 1);
        const frac = fIdx - i0;
        const px = pts[i0].x + (pts[i1].x - pts[i0].x) * frac;
        const py = pts[i0].y + (pts[i1].y - pts[i0].y) * frac;
        const isAmber = i % 2 === 1;
        ctx.fillStyle = isAmber
          ? active
            ? 'rgba(245, 178, 76, 0.76)'
            : 'rgba(240, 168, 72, 0.36)'
          : active
            ? 'rgba(130, 232, 248, 0.8)'
            : 'rgba(114, 217, 230, 0.4)';
        ctx.beginPath();
        ctx.arc(px, py, active ? 4.4 : 3.0, 0, Math.PI * 2);
        ctx.fill();
      }

      // 3. Render tunnel-layer balls UNDERNEATH the cyan glass highlights, diamond grates & collars!
      const theme = state.getBallColorTheme();
      const drawnTunnelIds = new Set<number>();
      for (const inst of engine.balls) {
        if (inst.layer !== 'tunnel') continue;
        drawnTunnelIds.add(inst.body.id);
        ctx.save();
        ctx.translate(inst.body.position.x, inst.body.position.y);
        ctx.scale(inst.elevationScale || 0.86, inst.elevationScale || 0.86);
        ctx.globalAlpha = 0.9;
        drawPinball(ctx, {
          x: 0,
          y: 0,
          vx: inst.body.velocity.x,
          vy: inst.body.velocity.y,
          ballRoll: inst.roll,
          theme,
          elevatedOnRamp: false,
        });
        ctx.restore();
      }

      // Fallback glowing pressure orb for any tunnel ride whose ball isn't on layer==='tunnel'
      for (const ride of engine.activeTunnelRides) {
        if (drawnTunnelIds.has(ride.ballId)) continue;
        ctx.fillStyle = 'rgba(114, 217, 230, 0.56)';
        ctx.beginPath();
        ctx.arc(ride.orbX, ride.orbY, 7.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FFE4A3';
        ctx.beginPath();
        ctx.arc(ride.orbX, ride.orbY, 3.6, 0, Math.PI * 2);
        ctx.fill();
      }

      // 4. Translucent cyan-glass tint + twin specular pale-cyan glass rail highlights OVER balls
      ctx.save();
      ctx.beginPath();
      pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.strokeStyle = 'rgba(122, 224, 242, 0.16)';
      ctx.lineWidth = 15;
      ctx.stroke();

      // Twin specular pale-cyan glass rail streaks offset along normal
      for (const side of [-1, 1] as const) {
        ctx.beginPath();
        for (let i = 0; i < pts.length; i++) {
          const prev = pts[Math.max(0, i - 1)];
          const next = pts[Math.min(pts.length - 1, i + 1)];
          const dx = next.x - prev.x;
          const dy = next.y - prev.y;
          const len = Math.hypot(dx, dy) || 1;
          const nx = -dy / len;
          const ny = dx / len;
          const rx = pts[i].x + nx * 6.5 * side;
          const ry = pts[i].y + ny * 6.5 * side;
          if (i === 0) ctx.moveTo(rx, ry);
          else ctx.lineTo(rx, ry);
        }
        ctx.strokeStyle =
          side < 0 ? 'rgba(208, 248, 255, 0.62)' : 'rgba(130, 224, 242, 0.42)';
        ctx.lineWidth = side < 0 ? 1.5 : 1.2;
        ctx.stroke();
      }

      // Diagonal diamond-grate inspection lattice over conduit glass
      ctx.strokeStyle = 'rgba(175, 200, 224, 0.24)';
      ctx.lineWidth = 1.05;
      let accum = 0;
      for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1];
        const b = pts[i];
        const segLen = Math.hypot(b.x - a.x, b.y - a.y) || 1;
        accum += segLen;
        if (accum >= 14) {
          accum = 0;
          const tx = (b.x - a.x) / segLen;
          const ty = (b.y - a.y) / segLen;
          const nx = -ty;
          const ny = tx;
          ctx.beginPath();
          ctx.moveTo(b.x - nx * 8.2 - tx * 4, b.y - ny * 8.2 - ty * 4);
          ctx.lineTo(b.x + nx * 8.2 + tx * 4, b.y + ny * 8.2 + ty * 4);
          ctx.moveTo(b.x + nx * 8.2 - tx * 4, b.y + ny * 8.2 - ty * 4);
          ctx.lineTo(b.x - nx * 8.2 + tx * 4, b.y - ny * 8.2 + ty * 4);
          ctx.stroke();
        }
      }

      // Heavy bolted metallic pipe clamp collars every ~34px
      accum = 0;
      for (let i = 1; i < pts.length - 1; i++) {
        const a = pts[i - 1];
        const b = pts[i];
        const segLen = Math.hypot(b.x - a.x, b.y - a.y) || 1;
        accum += segLen;
        if (accum >= 34) {
          accum = 0;
          const tx = (b.x - a.x) / segLen;
          const ty = (b.y - a.y) / segLen;
          const nx = -ty;
          const ny = tx;
          ctx.strokeStyle = '#080D14';
          ctx.lineWidth = 5.4;
          ctx.beginPath();
          ctx.moveTo(b.x - nx * 10.6, b.y - ny * 10.6);
          ctx.lineTo(b.x + nx * 10.6, b.y + ny * 10.6);
          ctx.stroke();
          ctx.strokeStyle = '#7389A3';
          ctx.lineWidth = 2.6;
          ctx.stroke();
          ctx.strokeStyle = '#DCE8F5';
          ctx.lineWidth = 0.8;
          ctx.stroke();

          // Corner flange bolts
          for (const side of [-1, 1] as const) {
            ctx.fillStyle = '#080D14';
            ctx.beginPath();
            ctx.arc(b.x + nx * 10 * side, b.y + ny * 10 * side, 1.9, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#DCE8F5';
            ctx.beginPath();
            ctx.arc(b.x + nx * 10 * side - 0.3, b.y + ny * 10 * side - 0.3, 1.0, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
      ctx.restore();
      ctx.restore();
    }

    // 5. Sub-Floor Tunnel Entry Hatch at (72, 554) with luminous dashed cyan target ring
    const entryFlash = Math.max(0, Math.min(1, engine.tunnelEntryFlashMs / 240));
    const entryPulse = 0.5 + 0.5 * Math.sin(tSec * 4.6);
    ctx.save();
    ctx.translate(entry.x, entry.y);

    // Outer luminous dashed cyan target ring
    ctx.save();
    ctx.rotate(tSec * 0.65);
    ctx.setLineDash([6.5, 4]);
    ctx.strokeStyle =
      entryFlash > 0.1 || active
        ? `rgba(255, 228, 163, ${(0.72 + entryFlash * 0.28).toFixed(2)})`
        : `rgba(148, 240, 255, ${(0.52 + entryPulse * 0.36).toFixed(2)})`;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(0, 0, entry.radius + 5.2, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    // Steel bezel ring
    ctx.strokeStyle =
      entryFlash > 0.1 || active
        ? `rgba(255, 228, 163, ${(0.55 + entryFlash * 0.4).toFixed(2)})`
        : `rgba(114, 217, 230, ${(0.38 + entryPulse * 0.24).toFixed(2)})`;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(0, 0, entry.radius + 2.4, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#253245';
    ctx.strokeStyle = '#070B11';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, entry.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Recessed dark shaft throat
    ctx.fillStyle = entryFlash > 0.2 ? '#72D9E6' : '#05080E';
    ctx.beginPath();
    ctx.arc(0, 0, entry.radius - 3.5, 0, Math.PI * 2);
    ctx.fill();

    // Up-right directional intake chevron
    ctx.strokeStyle = entryFlash > 0.1 ? '#070B11' : '#F0A848';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-3.5, 2.5);
    ctx.lineTo(2, -3);
    ctx.moveTo(-1.5, -3);
    ctx.lineTo(2, -3);
    ctx.lineTo(2, 0.5);
    ctx.stroke();

    // 4 hatch bolts
    for (let k = 0; k < 4; k++) {
      const a = Math.PI / 4 + (k * Math.PI) / 2;
      ctx.fillStyle = '#9BB0C9';
      ctx.beginPath();
      ctx.arc(
        Math.cos(a) * (entry.radius - 1.7),
        Math.sin(a) * (entry.radius - 1.7),
        1.1,
        0,
        Math.PI * 2,
      );
      ctx.fill();
    }
    drawPixelText(
      ctx,
      'OT BUS',
      0,
      entry.radius + 14,
      entryFlash > 0.1 ? '#FFE4A3' : '#72D9E6',
      0.9,
      'center',
      '#151A20',
    );
    ctx.restore();

    // 6. Sub-Floor Tunnel Exit Hatch at (238, 178) with luminous dashed cyan target ring
    const exitFlash = Math.max(0, Math.min(1, engine.tunnelExitFlashMs / 260));
    const exitPulse = 0.5 + 0.5 * Math.sin(tSec * 4.2 + 1.2);
    ctx.save();
    ctx.translate(exit.x, exit.y);

    ctx.save();
    ctx.rotate(-tSec * 0.58);
    ctx.setLineDash([6.5, 4]);
    ctx.strokeStyle =
      exitFlash > 0.1
        ? `rgba(255, 228, 163, ${(0.76 + exitFlash * 0.24).toFixed(2)})`
        : `rgba(148, 240, 255, ${(0.48 + exitPulse * 0.34).toFixed(2)})`;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(0, 0, exit.radius + 4.8, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    ctx.fillStyle = '#202D3E';
    ctx.strokeStyle = '#72D9E6';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, 0, exit.radius - 0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = exitFlash > 0.2 ? '#F0A848' : '#05080E';
    ctx.beginPath();
    ctx.arc(0, 0, exit.radius - 4.2, 0, Math.PI * 2);
    ctx.fill();

    // Exit grate slits
    ctx.strokeStyle = exitFlash > 0.2 ? '#FFE4A3' : '#526882';
    ctx.lineWidth = 1.2;
    for (const dy of [-4, 0, 4]) {
      ctx.beginPath();
      ctx.moveTo(-6, dy);
      ctx.lineTo(6, dy);
      ctx.stroke();
    }

    // Illuminated UP / DN directional route indicator bezel (50/50 alternating OT-Bus exit)
    const exitUp = engine.otBusNextExitUp;
    const indY = exitUp ? -exit.radius - 13 : exit.radius + 11;
    const indColor = exitFlash > 0.15 ? '#FFF2B2' : exitUp ? '#72D9E6' : '#F2C94C';
    ctx.fillStyle = '#080D14';
    ctx.fillRect(-13, indY - 6, 26, 12);
    ctx.strokeStyle = indColor;
    ctx.lineWidth = 1.1;
    ctx.strokeRect(-12.5, indY - 5.5, 25, 11);

    // Mini chevron next to UP/DN label
    ctx.strokeStyle = indColor;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    if (exitUp) {
      ctx.moveTo(-9, indY + 1.5);
      ctx.lineTo(-6.5, indY - 2);
      ctx.lineTo(-4, indY + 1.5);
    } else {
      ctx.moveTo(-9, indY - 1.5);
      ctx.lineTo(-6.5, indY + 2);
      ctx.lineTo(-4, indY - 1.5);
    }
    ctx.stroke();
    drawPixelText(ctx, exitUp ? 'UP' : 'DN', 4, indY - 2.5, indColor, 0.72, 'center');
    ctx.restore();
  }

  // ---------------------------------------------------------------------------
  // LAYER 2: Tier 1 Main Deck
  // ---------------------------------------------------------------------------
  private drawMainDeckInlays(
    ctx: CanvasRenderingContext2D,
    engine: Table5Engine,
    state: GameState,
    tSec: number,
  ): void {
    const cx = 161;
    const cy = 466;
    const pulse = 0.5 + 0.5 * Math.sin(tSec * 2.6);

    // 16-tooth machined steel mechanical gear medallion (concept art centerpiece)
    const teeth = 16;
    const outerR = 62;
    const rootR = 53;
    const halfToothTip = (Math.PI * 2) / (teeth * 4.2);
    const halfToothBase = (Math.PI * 2) / (teeth * 2.9);

    ctx.save();
    ctx.translate(cx, cy);

    // Soft grounded contact shadow ring beneath gear
    ctx.fillStyle = 'rgba(5, 8, 13, 0.52)';
    ctx.beginPath();
    ctx.arc(0, 2, outerR + 3, 0, Math.PI * 2);
    ctx.fill();

    // 16 beveled machined steel gear teeth path
    ctx.beginPath();
    for (let i = 0; i < teeth; i++) {
      const a = (i * Math.PI * 2) / teeth;
      const a0 = a - halfToothBase;
      const a1 = a - halfToothTip;
      const a2 = a + halfToothTip;
      const a3 = a + halfToothBase;
      if (i === 0) ctx.moveTo(Math.cos(a0) * rootR, Math.sin(a0) * rootR);
      else ctx.lineTo(Math.cos(a0) * rootR, Math.sin(a0) * rootR);
      ctx.lineTo(Math.cos(a1) * outerR, Math.sin(a1) * outerR);
      ctx.lineTo(Math.cos(a2) * outerR, Math.sin(a2) * outerR);
      ctx.lineTo(Math.cos(a3) * rootR, Math.sin(a3) * rootR);
    }
    ctx.closePath();

    const gearGrad = ctx.createRadialGradient(-16, -18, 14, 0, 0, outerR + 4);
    gearGrad.addColorStop(0, '#7E93AB');
    gearGrad.addColorStop(0.55, '#4A5D73');
    gearGrad.addColorStop(1, '#293746');
    ctx.fillStyle = gearGrad;
    ctx.fill();

    // Crisp 1px dark steel outer outline (#080D14)
    ctx.strokeStyle = '#080D14';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Beveled specular highlight edges on upper-left gear tooth faces
    ctx.strokeStyle = 'rgba(218, 236, 252, 0.34)';
    ctx.lineWidth = 1;
    for (let i = 0; i < teeth; i++) {
      const a = (i * Math.PI * 2) / teeth;
      if (Math.sin(a) <= 0.35 || Math.cos(a) <= 0.15) {
        const a1 = a - halfToothTip;
        const a2 = a + halfToothTip;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a1) * (outerR - 1), Math.sin(a1) * (outerR - 1));
        ctx.lineTo(Math.cos(a2) * (outerR - 1), Math.sin(a2) * (outerR - 1));
        ctx.stroke();
      }
    }

    // Recessed dark groove framing glowing cyan segmented inner ring
    ctx.fillStyle = '#0B121B';
    ctx.beginPath();
    ctx.arc(0, 0, 56, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#080D14';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // 8 glowing cyan segmented inner ring arcs (visible cleanly outside radius 48 ball!)
    const segCount = 8;
    const segGap = 0.18;
    for (let i = 0; i < segCount; i++) {
      const sa = (i * Math.PI * 2) / segCount + segGap * 0.5;
      const ea = ((i + 1) * Math.PI * 2) / segCount - segGap * 0.5;
      ctx.strokeStyle = `rgba(114, 217, 230, ${(0.58 + pulse * 0.34).toFixed(2)})`;
      ctx.lineWidth = 3.2;
      ctx.lineCap = 'butt';
      ctx.beginPath();
      ctx.arc(0, 0, 53.6, sa, ea);
      ctx.stroke();

      ctx.strokeStyle = `rgba(222, 250, 255, ${(0.45 + pulse * 0.35).toFixed(2)})`;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.arc(0, 0, 53.6, sa + 0.03, ea - 0.03);
      ctx.stroke();
    }

    ctx.restore();

    // Keep Center Stage Pinball (radius: 48) crisp, clean and readable!
    drawCenterStageOrb(ctx, {
      cx,
      cy,
      radius: 48,
      theme: state.getBallColorTheme(),
      recessColor: '#0C131E',
      rimColor: '#5D7792',
      outlineColor: '#080D14',
    });

    // 8 radial metallic sarc brackets framing the perimeter collar (never covering Pinball interior)
    ctx.save();
    ctx.translate(cx, cy);
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI * 2) / 8;
      ctx.save();
      ctx.rotate(a);

      // Tapered beveled metallic sarc lug gripping from outer gear collar (59.5) to ball rim (48.5)
      ctx.beginPath();
      ctx.moveTo(48.5, -2.1);
      ctx.lineTo(59.5, -3.2);
      ctx.lineTo(59.5, 3.2);
      ctx.lineTo(48.5, 2.1);
      ctx.closePath();
      const spG = ctx.createLinearGradient(0, -3.2, 0, 3.2);
      spG.addColorStop(0, '#9FB4CC');
      spG.addColorStop(0.5, '#687E96');
      spG.addColorStop(1, '#314254');
      ctx.fillStyle = spG;
      ctx.fill();
      ctx.strokeStyle = '#080D14';
      ctx.lineWidth = 1;
      ctx.stroke();

      // Tiny bronze/chrome sarc collar rivet
      ctx.fillStyle = '#080D14';
      ctx.beginPath();
      ctx.arc(55.5, 0, 1.8, 0, Math.PI * 2);
      ctx.fill();
      gDot(ctx, 55.2, -0.3, 1.0, '#DCE8F5');
      ctx.restore();
    }
    ctx.restore();

    drawPixelText(ctx, 'OT / ICS', cx, 537, 'rgba(152, 170, 191, 0.68)', 1.1, 'center');
    drawPixelText(ctx, 'SCADA 05', cx, 548, 'rgba(242, 201, 76, 0.64)', 0.9, 'center');

    if (engine.balls.length > 1) {
      drawPixelText(ctx, 'BUS MULTIBALL!', cx, cy - 69, '#72D9E6', 1, 'center');
    }
  }

  private drawCabinetFrameAndBlastGate(
    ctx: CanvasRenderingContext2D,
    engine: Table5Engine,
    tSec: number,
  ): void {
    // Outer dome arch bezel highlights cleanly framing the 6 recessed pale-cyan skylight panes
    ctx.strokeStyle = '#080D14';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.ellipse(180, 180, 171.5, 169.5, 0, Math.PI, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#9BB2C8';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(180, 180, 150.5, 148.5, 0, Math.PI, Math.PI * 2);
    ctx.stroke();

    // Dynamic pale-cyan skylight shimmer pulses aligned inside the 6 wide panes
    const glint = 0.2 + 0.16 * Math.sin(tSec * 2.8);
    const totalStart = Math.PI * 1.08;
    const totalEnd = Math.PI * 1.92;
    const segSpan = (totalEnd - totalStart) / 6;
    ctx.strokeStyle = `rgba(232, 252, 255, ${glint.toFixed(2)})`;
    ctx.lineWidth = 4.0;
    for (let i = 0; i < 6; i++) {
      const a0 = totalStart + i * segSpan + 0.032;
      const a1 = totalStart + (i + 1) * segSpan - 0.032;
      ctx.beginPath();
      ctx.ellipse(180, 180, 161, 159, 0, a0, a1, false);
      ctx.stroke();
    }

    // Rounded divider cap at (315, 194)
    ctx.fillStyle = '#070B11';
    ctx.beginPath();
    ctx.arc(315, 194, 6.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#8FA4BE';
    ctx.beginPath();
    ctx.arc(315, 194, 4.4, 0, Math.PI * 2);
    ctx.fill();
    gDot(ctx, 314, 193, 1.8, '#E6F1FC');

    // Sealed one-way iron blast gate: (315, 194) -> (348, 146)
    const gateAngle = -0.58 * engine.plungerGateAnim;
    ctx.save();
    ctx.translate(315, 194);
    ctx.rotate(gateAngle);
    ctx.strokeStyle = '#070B11';
    ctx.lineWidth = 7.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(33, -48);
    ctx.stroke();

    ctx.strokeStyle = engine.plungerGateOpen ? '#72D9E6' : '#F0A848';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(33, -48);
    ctx.stroke();

    // Latch indicator rivets along gate bar
    ctx.fillStyle = engine.plungerGateOpen ? '#E6FAFF' : '#FFE4A3';
    for (const frac of [0.28, 0.56, 0.84]) {
      ctx.beginPath();
      ctx.arc(33 * frac, -48 * frac, 1.3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Crisp riveted inlane steel guide rails & apron feed rails
    const drawRail = (ax: number, ay: number, bx: number, by: number): void => {
      ctx.strokeStyle = '#070B11';
      ctx.lineWidth = 8;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(bx, by);
      ctx.stroke();

      ctx.strokeStyle = '#7D93AE';
      ctx.lineWidth = 4.2;
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(bx, by);
      ctx.stroke();

      ctx.strokeStyle = '#DCE8F5';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(bx, by);
      ctx.stroke();

      // End post caps
      for (const [px, py] of [
        [ax, ay],
        [bx, by],
      ] as const) {
        ctx.fillStyle = '#070B11';
        ctx.beginPath();
        ctx.arc(px, py, 3.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#C9D8EB';
        ctx.beginPath();
        ctx.arc(px, py, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    drawRail(40, 629, 40, 754);
    drawRail(282, 629, 282, 754);
    drawRail(40, 754, 96, 788);
    drawRail(282, 754, 226, 788);
  }

  private drawTopCrownLanes(
    ctx: CanvasRenderingContext2D,
    engine: Table5Engine,
    tSec: number,
  ): void {
    // Riveted steel crown arch strip behind I-R-O-N rollover lanes
    ctx.save();
    ctx.strokeStyle = '#070B11';
    ctx.lineWidth = 26;
    ctx.beginPath();
    ctx.arc(180, 180, 116, Math.PI * 1.23, Math.PI * 1.77);
    ctx.stroke();

    ctx.strokeStyle = '#212E40';
    ctx.lineWidth = 21;
    ctx.stroke();

    ctx.strokeStyle = '#5B708B';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(180, 180, 127, Math.PI * 1.23, Math.PI * 1.77);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(180, 180, 105, Math.PI * 1.23, Math.PI * 1.77);
    ctx.stroke();
    ctx.restore();

    // Soft translucent cyan spotlight cones projecting downward from each I-R-O-N rollover
    for (const lane of engine.topLanes) {
      const isSkill = engine.skillShotActive && lane.index === engine.skillShotLane;
      const baseAlpha = isSkill
        ? 0.26 + 0.12 * Math.sin(tSec * 9.5)
        : lane.lit
          ? 0.22
          : 0.11;
      const dx = lane.x - 180;
      const dy = lane.y - 180;
      const len = Math.hypot(dx, dy) || 1;
      const ux = -dx / len;
      const uy = -dy / len;
      const nx = -uy;
      const ny = ux;
      const coneLen = lane.lit || isSkill ? 68 : 48;
      const coneG = ctx.createLinearGradient(
        lane.x,
        lane.y,
        lane.x + ux * coneLen,
        lane.y + uy * coneLen,
      );
      if (isSkill) {
        coneG.addColorStop(0, `rgba(245, 192, 86, ${baseAlpha.toFixed(2)})`);
        coneG.addColorStop(1, 'rgba(245, 192, 86, 0)');
      } else {
        coneG.addColorStop(0, `rgba(128, 236, 255, ${baseAlpha.toFixed(2)})`);
        coneG.addColorStop(1, 'rgba(114, 217, 230, 0)');
      }
      ctx.fillStyle = coneG;
      ctx.beginPath();
      ctx.moveTo(lane.x - nx * 8, lane.y - ny * 8);
      ctx.lineTo(lane.x + nx * 8, lane.y + ny * 8);
      ctx.lineTo(lane.x + ux * coneLen + nx * 24, lane.y + uy * coneLen + ny * 24);
      ctx.lineTo(lane.x + ux * coneLen - nx * 24, lane.y + uy * coneLen - ny * 24);
      ctx.closePath();
      ctx.fill();
    }

    // Yellow-black diagonal hazard-striped crown lane divider fins
    for (const div of engine.topLaneDividers) {
      const dx = div.b.x - div.a.x;
      const dy = div.b.y - div.a.y;
      const len = Math.hypot(dx, dy) || 1;
      const angle = Math.atan2(dy, dx);
      const midX = (div.a.x + div.b.x) * 0.5;
      const midY = (div.a.y + div.b.y) * 0.5;
      const finW = len + 4;
      const finH = 7.4;

      ctx.save();
      ctx.translate(midX, midY);
      ctx.rotate(angle);

      ctx.beginPath();
      ctx.roundRect(-finW * 0.5, -finH * 0.5, finW, finH, 3);
      ctx.save();
      ctx.clip();
      this.fillHazardStripes(ctx, -finW * 0.5, -finH * 0.5, finW, finH, 7.5, '#D49E2A', '#121820');
      ctx.restore();

      // Fresh path after fillHazardStripes so outline wraps the fin cleanly (never a leftover stripe)
      ctx.beginPath();
      ctx.roundRect(-finW * 0.5, -finH * 0.5, finW, finH, 3);
      ctx.strokeStyle = '#080D14';
      ctx.lineWidth = 1.8;
      ctx.stroke();

      // Specular metallic top lip bevel + end bolt caps
      ctx.strokeStyle = 'rgba(220, 236, 250, 0.28)';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(-finW * 0.5 + 3, -finH * 0.5 + 1);
      ctx.lineTo(finW * 0.5 - 3, -finH * 0.5 + 1);
      ctx.stroke();

      for (const ex of [-finW * 0.5 + 2.4, finW * 0.5 - 2.4]) {
        gDot(ctx, ex, 0, 1.3, '#C9D8EB');
      }
      ctx.restore();
    }

    // Bright glowing cyan jewel rollover lenses with crisp letters
    for (const lane of engine.topLanes) {
      const isSkill = engine.skillShotActive && lane.index === engine.skillShotLane;
      const flash = lane.flashMs > 0;
      const blink = isSkill && Math.sin(tSec * 12) > 0;

      // Soft outer halo ring (no glow blur)
      ctx.fillStyle = flash
        ? 'rgba(255, 255, 255, 0.42)'
        : blink
          ? 'rgba(245, 178, 72, 0.36)'
          : lane.lit
            ? 'rgba(114, 230, 250, 0.36)'
            : 'rgba(114, 217, 230, 0.16)';
      ctx.beginPath();
      ctx.arc(lane.x, lane.y, 13.8, 0, Math.PI * 2);
      ctx.fill();

      // Recessed dark steel lens bezel
      ctx.fillStyle = '#080D14';
      ctx.beginPath();
      ctx.arc(lane.x, lane.y, 10.6, 0, Math.PI * 2);
      ctx.fill();

      // Glowing multi-stop jewel dome fill
      const jewelG = ctx.createRadialGradient(
        lane.x - 2,
        lane.y - 2,
        1,
        lane.x,
        lane.y,
        9.4,
      );
      if (flash) {
        jewelG.addColorStop(0, '#FFFFFF');
        jewelG.addColorStop(1, '#BCEFFA');
      } else if (blink) {
        jewelG.addColorStop(0, '#FFF5C2');
        jewelG.addColorStop(0.55, '#F0A848');
        jewelG.addColorStop(1, '#9E5814');
      } else if (lane.lit) {
        jewelG.addColorStop(0, '#FFFFFF');
        jewelG.addColorStop(0.45, '#8CEEFF');
        jewelG.addColorStop(1, '#1F8EA8');
      } else {
        jewelG.addColorStop(0, '#A8ECFA');
        jewelG.addColorStop(0.55, '#3E9AB5');
        jewelG.addColorStop(1, '#164257');
      }
      ctx.fillStyle = jewelG;
      ctx.beginPath();
      ctx.arc(lane.x, lane.y, 9.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = lane.lit || blink ? '#E6FAFF' : '#7EC8DC';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      // Specular crescent highlight on upper-left lens dome
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.arc(lane.x, lane.y, 6.8, Math.PI * 1.12, Math.PI * 1.56);
      ctx.stroke();

      drawPixelText(
        ctx,
        lane.label,
        lane.x,
        lane.y - 3,
        lane.lit || blink || flash ? '#080D14' : '#0B1622',
        1.25,
        'center',
      );
    }

    // Decorative forge rivet cap at top-center crown
    ctx.fillStyle = '#070B11';
    ctx.beginPath();
    ctx.arc(180, 34, 7.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#F0A848';
    ctx.beginPath();
    ctx.arc(180, 34, 4.8, 0, Math.PI * 2);
    ctx.fill();
    gDot(ctx, 179, 33, 2, '#FFF2C6');
  }

  private drawTable5BossFoundry(
    ctx: CanvasRenderingContext2D,
    engine: Table5Engine,
    state: GameState,
    tSec: number,
  ): void {
    const { x, y, radius } = engine.foundryPos;
    const flash = engine.foundryFlashMs > 0;
    const readyForBoss = engine.foundryHits === 2;
    const pulse = 0.5 + 0.5 * Math.sin(tSec * (readyForBoss ? 10 : 3.6));

    ctx.save();
    ctx.translate(x, y);

    // Grounded contact shadow & cool SCADA amber/cyan aura (zero molten orange)
    const aura = ctx.createRadialGradient(0, 0, radius - 4, 0, 0, radius + 16);
    aura.addColorStop(0, flash ? 'rgba(255, 255, 255, 0.85)' : readyForBoss ? 'rgba(242, 201, 76, 0.56)' : 'rgba(114, 217, 230, 0.42)');
    aura.addColorStop(
      0.58,
      readyForBoss
        ? `rgba(242, 201, 76, ${(0.28 + pulse * 0.24).toFixed(2)})`
        : 'rgba(44, 52, 62, 0.22)',
    );
    aura.addColorStop(1, 'rgba(21, 26, 32, 0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(0, 0, radius + 16, 0, Math.PI * 2);
    ctx.fill();

    // Thick brushed-steel circular PLC vault bezel (outer r = radius + 7.5 = 23.5)
    const outerR = radius + 7.5;
    const innerR = radius - 1.5;
    ctx.fillStyle = '#080D14';
    ctx.beginPath();
    ctx.arc(0, 0, outerR + 1.4, 0, Math.PI * 2);
    ctx.fill();

    const ringG = ctx.createRadialGradient(-6, -8, innerR - 2, 0, 0, outerR + 2);
    ringG.addColorStop(0, flash ? '#FFFFFF' : '#98AABF');
    ringG.addColorStop(0.55, '#4A5868');
    ringG.addColorStop(1, '#2C343E');
    ctx.fillStyle = ringG;
    ctx.beginPath();
    ctx.arc(0, 0, outerR, 0, Math.PI * 2);
    ctx.fill();

    // Chamfer inner bevel lip
    ctx.strokeStyle = '#080D14';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, 0, innerR + 1.2, 0, Math.PI * 2);
    ctx.stroke();

    // 8 perimeter rivets on steel vault ring
    const rivetR = (outerR + innerR) * 0.5 + 0.6;
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI * 2) / 8 + Math.PI / 8;
      const rx = Math.cos(a) * rivetR;
      const ry = Math.sin(a) * rivetR;
      ctx.fillStyle = '#080D14';
      ctx.beginPath();
      ctx.arc(rx, ry, 2.0, 0, Math.PI * 2);
      ctx.fill();
      gDot(ctx, rx - 0.35, ry - 0.35, 1.05, '#DCE8F5');
    }

    // Layered deep ESD & cyan/gold PLC Core glow cavity
    const coreG = ctx.createRadialGradient(0, 2, 1.2, 0, 0, innerR);
    if (flash) {
      coreG.addColorStop(0, '#FFFFFF');
      coreG.addColorStop(0.5, '#E6FAFF');
      coreG.addColorStop(1, '#72D9E6');
    } else if (readyForBoss) {
      coreG.addColorStop(0, '#FFF8CC');
      coreG.addColorStop(0.38, '#F2C94C');
      coreG.addColorStop(0.75, '#7E6118');
      coreG.addColorStop(1, '#151A20');
    } else {
      coreG.addColorStop(0, '#E6FAFF');
      coreG.addColorStop(0.38, '#72D9E6');
      coreG.addColorStop(0.76, '#1E4E60');
      coreG.addColorStop(1, '#151A20');
    }
    ctx.fillStyle = coreG;
    ctx.beginPath();
    ctx.arc(0, 0, innerR, 0, Math.PI * 2);
    ctx.fill();

    // Subtle pulsing PLC core telemetry ring inside cavity
    ctx.strokeStyle = readyForBoss
      ? `rgba(255, 242, 178, ${(0.55 + pulse * 0.35).toFixed(2)})`
      : `rgba(230, 250, 255, ${(0.45 + pulse * 0.3).toFixed(2)})`;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(0, 0, 5.5 + pulse * 2.2, 0, Math.PI * 2);
    ctx.stroke();

    // Baked 4-frame PLC Core breach module sprite (shifted slightly up when holding locked ball)
    const isLocked = engine.plcCoreLock.lockedBallId !== null;
    const stFrame = resolveTable5FrameIndex(tSec * 1000, engine.foundryFlashMs, 240);
    drawTable5SpriteFrame(ctx, 'bossNode', stFrame, 0, isLocked ? -15 : -10, 28, 26);

    // Physical locked pinball seated inside glowing clamp cavity with 4 steel jaws
    if (isLocked) {
      const lockedInst = engine.balls.find((b) => b.body.id === engine.plcCoreLock.lockedBallId);
      if (lockedInst) {
        drawPinball(ctx, {
          x: 0,
          y: 0,
          vx: 0,
          vy: 0,
          ballRoll: lockedInst.roll,
          theme: state.getBallColorTheme(),
          elevatedOnRamp: false,
        });
      }
      // 4 closed gunmetal/yellow clamp jaws gripping ball perimeter
      for (const aDeg of [45, 135, 225, 315]) {
        ctx.save();
        ctx.rotate((aDeg * Math.PI) / 180);
        ctx.fillStyle = '#080D14';
        ctx.fillRect(6.5, -3.4, 9.5, 6.8);
        ctx.fillStyle = '#2C343E';
        ctx.fillRect(7.4, -2.5, 7.6, 5.0);
        ctx.fillStyle = '#F2C94C';
        ctx.fillRect(7.4, -2.5, 2.6, 5.0);
        ctx.restore();
      }
      // Pulsing cyan containment lock arcs
      ctx.strokeStyle =
        engine.plcCoreLock.lockFlashMs > 0
          ? '#FFFFFF'
          : `rgba(114, 217, 230, ${(0.65 + pulse * 0.35).toFixed(2)})`;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(0, 0, BALL_CONFIG.radius + 3.2, tSec * 3.0, tSec * 3.0 + Math.PI * 0.55);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(
        0,
        0,
        BALL_CONFIG.radius + 3.2,
        tSec * 3.0 + Math.PI,
        tSec * 3.0 + Math.PI * 1.55,
      );
      ctx.stroke();
    }

    // 3 Amber-Cyan Diamond Boss Pips below scoop
    for (let i = 0; i < 3; i++) {
      const px = (i - 1) * 11;
      const py = radius + 12.5;
      const lit = i < engine.foundryHits;
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = lit ? (readyForBoss ? '#F2C94C' : '#72D9E6') : '#151A20';
      ctx.strokeStyle = lit ? '#FFF2B2' : '#98AABF';
      ctx.lineWidth = 1.2;
      ctx.fillRect(-3.2, -3.2, 6.4, 6.4);
      ctx.strokeRect(-3.2, -3.2, 6.4, 6.4);
      ctx.restore();
    }

    drawPixelText(
      ctx,
      readyForBoss ? 'BOSS!' : isLocked ? 'LOCKED!' : 'PLC CORE',
      0,
      -outerR - 8,
      readyForBoss || isLocked ? '#F2C94C' : '#72D9E6',
      0.95,
      'center',
      '#151A20',
    );
    ctx.restore();
  }

  private drawBumperCoreBumpers(
    ctx: CanvasRenderingContext2D,
    engine: Table5Engine,
    tSec: number,
  ): void {
    for (const b of engine.bumpers) {
      const flash = b.flashMs > 0;
      const scale = flash ? 1.12 : 1;
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.scale(scale, scale);

      if (flash) {
        ctx.fillStyle = 'rgba(240, 168, 72, 0.45)';
        ctx.beginPath();
        ctx.arc(0, 0, b.radius + 6, 0, Math.PI * 2);
        ctx.fill();
      }

      // Riveted anvil shock base collar
      ctx.fillStyle = '#070B11';
      ctx.beginPath();
      ctx.arc(0, 0, b.radius + 2.4, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = flash ? '#FFE4A3' : '#7289A3';
      ctx.beginPath();
      ctx.arc(0, 0, b.radius + 0.8, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#141E2B';
      ctx.beginPath();
      ctx.arc(0, 0, b.radius - 1.6, 0, Math.PI * 2);
      ctx.fill();

      // Baked 4-frame Industrial Transformer / PLC Relay Coil sprite
      const frFrame = resolveTable5FrameIndex(tSec * 1000, b.flashMs, 260);
      drawTable5SpriteFrame(ctx, 'bumperCore', frFrame, 0, 0, 30, 30);
      ctx.restore();
    }
  }

  private drawForgeSpinner(
    ctx: CanvasRenderingContext2D,
    engine: Table5Engine,
    state: GameState,
    tSec: number,
  ): void {
    // Hero Animation 2: Rotating HMI Bus-Gate Rotor Spinner (legacy table5-spinner-prop.png retired)
    const { x, y, width } = engine.spinnerPos;
    const rawCos = Math.cos(engine.spinnerAngle);
    const scaleY = Math.max(0.18, Math.abs(rawCos));
    const frontFace = rawCos >= 0;
    const spinningFast = Math.abs(engine.spinnerAngVel) > 14;
    const charged = state.spinnerCharge >= 100;

    ctx.save();
    ctx.translate(x, y);

    const halfW = width * 0.5 - 2;
    const halfH = Math.max(2.6, 8.2 * scaleY);

    // Recessed dark slot beneath rotor
    ctx.fillStyle = '#080D14';
    ctx.fillRect(-halfW, -9, halfW * 2, 18);

    // Machined brushed-steel mounting brackets flanking rotor axle
    for (const side of [-1, 1] as const) {
      const fx = side < 0 ? -halfW - 4 : halfW - 0.5;
      ctx.fillStyle = '#080D14';
      ctx.fillRect(fx - 1, -10, 6, 20);
      ctx.fillStyle = '#2C343E';
      ctx.fillRect(fx, -9, 4, 18);
      ctx.fillStyle = '#98AABF';
      ctx.fillRect(fx, -9, 4, 2);
      gDot(ctx, fx + 2, -6, 0.9, '#98AABF');
      gDot(ctx, fx + 2, 6, 0.9, '#98AABF');
    }

    // Center steel axle shaft
    ctx.fillStyle = '#98AABF';
    ctx.fillRect(-halfW - 1, -1.5, halfW * 2 + 2, 3);

    // Foreshortened ribbed #98AABF / #F2C94C HMI bus-gate rotor blades
    ctx.fillStyle = '#151A20';
    ctx.fillRect(-halfW, -halfH, halfW * 2, halfH * 2);

    ctx.save();
    ctx.beginPath();
    ctx.rect(-halfW + 1, -halfH + 1, halfW * 2 - 2, Math.max(1, halfH * 2 - 2));
    ctx.clip();
    this.fillHazardStripes(
      ctx,
      -halfW,
      -halfH,
      halfW * 2,
      halfH * 2,
      8,
      spinningFast ? '#FFF2B2' : frontFace ? '#F2C94C' : '#9E7D28',
      '#151A20',
    );
    // Horizontal steel cooling ribs
    ctx.fillStyle = 'rgba(152, 170, 191, 0.48)';
    ctx.fillRect(-halfW, -halfH * 0.65, halfW * 2, 1.5);
    ctx.fillRect(-halfW, halfH * 0.35, halfW * 2, 1.5);
    ctx.restore();

    ctx.strokeStyle = '#080D14';
    ctx.lineWidth = 1.6;
    ctx.strokeRect(-halfW, -halfH, halfW * 2, halfH * 2);

    // Scrolling Modbus telemetry LEDs across rotor face
    const ledCount = 5;
    for (let i = 0; i < ledCount; i++) {
      const lx = -halfW + 6 + i * ((halfW * 2 - 12) / (ledCount - 1));
      const lit = spinningFast
        ? ((Math.floor(tSec * 24) + i) % 2 === 0)
        : ((Math.floor(tSec * 6) + i) % ledCount === 0);
      ctx.fillStyle = lit ? (charged ? '#F2C94C' : '#72D9E6') : '#151A20';
      ctx.fillRect(lx - 1.5, -1.5, 3, 3);
    }

    drawPixelText(ctx, 'BUS', 0, -22, '#72D9E6', 0.85, 'center', '#151A20');

    // Widened PLC charge bar below rotor brackets
    const pct = Math.max(0, Math.min(1, state.spinnerCharge / 100));
    ctx.fillStyle = '#080D14';
    ctx.fillRect(-19, 17, 38, 6);
    ctx.fillStyle = '#151A20';
    ctx.fillRect(-18, 18, 36, 4);
    ctx.fillStyle = pct >= 1 && Math.floor(tSec * 6) % 2 === 0 ? '#F2C94C' : '#72D9E6';
    ctx.fillRect(-18, 18, 36 * pct, 4);
    ctx.restore();
  }

  private drawDropTargetDropBank(
    ctx: CanvasRenderingContext2D,
    engine: Table5Engine,
    state: GameState,
    tSec: number,
  ): void {
    // Bolted brushed-steel industrial mounting block (x=270..308, y=358..454)
    ctx.save();
    const blkX = 270;
    const blkY = 358;
    const blkW = 38;
    const blkH = 96;

    // Grounded shadow behind block
    ctx.fillStyle = 'rgba(5, 8, 13, 0.45)';
    ctx.fillRect(blkX - 2, blkY + 2, blkW + 2, blkH);

    // Brushed steel block body
    const blkG = ctx.createLinearGradient(blkX, blkY, blkX + blkW, blkY);
    blkG.addColorStop(0, '#5A7088');
    blkG.addColorStop(0.28, '#8BA2BA');
    blkG.addColorStop(0.7, '#4F647A');
    blkG.addColorStop(1, '#2D3C4D');
    ctx.fillStyle = blkG;
    ctx.fillRect(blkX, blkY, blkW, blkH);

    // Subtle horizontal brushed grain & panel dividers separating 3 DropTarget stations
    ctx.fillStyle = 'rgba(224, 240, 252, 0.14)';
    for (let gy = blkY + 4; gy < blkY + blkH - 3; gy += 4) {
      ctx.fillRect(blkX + 2, gy, blkW - 4, 1);
    }
    for (const seamY of [392, 420]) {
      ctx.fillStyle = '#080D14';
      ctx.fillRect(blkX, seamY, blkW, 1.6);
      ctx.fillStyle = 'rgba(210, 228, 246, 0.25)';
      ctx.fillRect(blkX + 1, seamY + 1.6, blkW - 2, 0.9);
    }

    // Crisp outer border outline
    ctx.strokeStyle = '#080D14';
    ctx.lineWidth = 2;
    ctx.strokeRect(blkX, blkY, blkW, blkH);

    // Zero-stick recessed steel backing rail right inside x=298
    ctx.strokeStyle = '#070B11';
    ctx.lineWidth = 8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(298, 362);
    ctx.lineTo(298, 450);
    ctx.stroke();

    ctx.strokeStyle = '#7C92AD';
    ctx.lineWidth = 4;
    ctx.stroke();

    // Steel mounting block corner & divider rivets
    for (const ry of [363, 386, 398, 414, 426, 449]) {
      for (const rx of [274.5, 304]) {
        ctx.fillStyle = '#080D14';
        ctx.beginPath();
        ctx.arc(rx, ry, 1.7, 0, Math.PI * 2);
        ctx.fill();
        gDot(ctx, rx - 0.3, ry - 0.3, 0.95, '#DCE8F5');
      }
    }

    // Anti-trap bottom bevel cap
    ctx.fillStyle = '#070B11';
    ctx.beginPath();
    ctx.arc(298, 452, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#F0A848';
    ctx.beginPath();
    ctx.arc(298, 452, 2.2, 0, Math.PI * 2);
    ctx.fill();

    // Opened energized bay glow behind DIN breakers when Servo Magnet Crane is deployed
    const crane = engine.servoCrane;
    if (crane.phase !== 'STOWED') {
      const bayPulse = 0.5 + 0.5 * Math.sin(tSec * 9);
      ctx.fillStyle = '#070B11';
      ctx.fillRect(272, 368, 34, 76);
      ctx.fillStyle =
        crane.phase === 'CHARGING'
          ? `rgba(242, 201, 76, ${(0.35 + bayPulse * 0.25).toFixed(2)})`
          : `rgba(114, 217, 230, ${(0.22 + bayPulse * 0.16).toFixed(2)})`;
      ctx.fillRect(274, 370, 30, 72);
      ctx.strokeStyle = crane.phase === 'CHARGING' ? '#F2C94C' : '#72D9E6';
      ctx.lineWidth = 1.4;
      ctx.strokeRect(273, 369, 32, 74);
    }

    for (const dt of engine.dropTargets) {
      ctx.save();
      ctx.translate(dt.x, dt.y);

      // Recessed dark steel slot housing each DropTarget drop target
      ctx.fillStyle = '#090F17';
      ctx.strokeStyle = '#253344';
      ctx.lineWidth = 1.2;
      ctx.fillRect(-7.5, -11.5, 15, 23);
      ctx.strokeRect(-7.5, -11.5, 15, 23);

      if (dt.isDown) {
        ctx.fillStyle = '#1E2D3E';
        ctx.fillRect(-3.5, -7, 7, 14);
      } else {
        if (dt.flashMs > 0) {
          ctx.fillStyle = 'rgba(114, 217, 230, 0.44)';
          ctx.beginPath();
          ctx.arc(0, 0, 14, 0, Math.PI * 2);
          ctx.fill();
        }
        // Baked 4-frame DIN-Rail Circuit Breaker sprite
        const arFrame = resolveTable5FrameIndex(tSec * 1000, dt.flashMs, 260);
        drawTable5SpriteFrame(ctx, 'dropNode', arFrame, 0, 0, 18, 22);
      }
      ctx.restore();
    }

    // Top-of-Cove Sloped Hazard Bridge Wall (294, 344) -> (311, 358)
    ctx.save();
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#080D14';
    ctx.lineWidth = 9.5;
    ctx.beginPath();
    ctx.moveTo(294, 344);
    ctx.lineTo(311, 358);
    ctx.stroke();
    ctx.strokeStyle = '#F2C94C';
    ctx.lineWidth = 5.4;
    ctx.stroke();
    ctx.strokeStyle = '#151A20';
    ctx.lineWidth = 2.0;
    ctx.setLineDash([4, 4]);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    // Top-of-Cove Anti-Stuck SCADA Arc Micro-Bumper at (292, 356, r = 12.5)
    const mb = engine.coveRoofBumperPos;
    const mbFlash = engine.coveRoofBumperFlashMs > 0;
    const mbScale = mbFlash ? 1.14 : 1.0;
    ctx.save();
    ctx.translate(mb.x, mb.y);
    ctx.scale(mbScale, mbScale);
    if (mbFlash) {
      ctx.fillStyle = 'rgba(242, 201, 76, 0.48)';
      ctx.beginPath();
      ctx.arc(0, 0, mb.radius + 6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#080D14';
    ctx.beginPath();
    ctx.arc(0, 0, mb.radius + 1.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = mbFlash ? '#FFF2B2' : '#98AABF';
    ctx.beginPath();
    ctx.arc(0, 0, mb.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#151A20';
    ctx.beginPath();
    ctx.arc(0, 0, mb.radius - 2.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = mbFlash ? '#FFFFFF' : '#72D9E6';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(0, 0, mb.radius - 5.2, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = mbFlash ? '#FFFFFF' : '#F2C94C';
    ctx.beginPath();
    ctx.arc(0, 0, 3.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Articulated Servo Magnet Arm / Substation Crane Toy
    if (crane.phase !== 'STOWED') {
      const ax = engine.servoCraneAnchor.x;
      const ay = engine.servoCraneAnchor.y;
      const cx = crane.clawX;
      const cy = crane.clawY;
      const cPulse = 0.5 + 0.5 * Math.sin(tSec * 12);

      // Capture halo in READY state
      if (crane.phase === 'READY') {
        ctx.save();
        ctx.strokeStyle = `rgba(114, 217, 230, ${(0.45 + cPulse * 0.45).toFixed(2)})`;
        ctx.lineWidth = 1.8;
        ctx.setLineDash([5, 3]);
        ctx.beginPath();
        ctx.arc(cx, cy, 20 + cPulse * 2.5, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }

      // Telescoping steel hydraulic boom arm
      ctx.save();
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#080D14';
      ctx.lineWidth = 11.5;
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(cx, cy);
      ctx.stroke();
      ctx.strokeStyle = '#98AABF';
      ctx.lineWidth = 7.2;
      ctx.stroke();
      ctx.strokeStyle = '#F2C94C';
      ctx.lineWidth = 3.2;
      ctx.setLineDash([5, 4]);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      // Anchor pivot turret inside cove
      ctx.fillStyle = '#080D14';
      ctx.beginPath();
      ctx.arc(ax, ay, 8.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#2C343E';
      ctx.beginPath();
      ctx.arc(ax, ay, 6.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#F2C94C';
      ctx.beginPath();
      ctx.arc(ax, ay, 2.8, 0, Math.PI * 2);
      ctx.fill();

      // Electrified pincer claw + held ball
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(crane.swingAngle);

      if (crane.phase === 'CHARGING') {
        ctx.fillStyle = `rgba(242, 201, 76, ${(0.32 + cPulse * 0.28).toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(0, 0, 18 + cPulse * 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#72D9E6';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(0, 0, 13 + cPulse * 2, tSec * 6, tSec * 6 + Math.PI * 1.1);
        ctx.stroke();
      }

      // Twin magnetic pincer jaws
      for (const side of [-1, 1] as const) {
        ctx.fillStyle = '#080D14';
        ctx.beginPath();
        ctx.moveTo(4, side * 5);
        ctx.lineTo(-9, side * 12);
        ctx.lineTo(-14, side * 6);
        ctx.lineTo(-9, side * 4);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = crane.phase === 'CHARGING' ? '#F2C94C' : '#72D9E6';
        ctx.beginPath();
        ctx.moveTo(2, side * 5.2);
        ctx.lineTo(-8, side * 10);
        ctx.lineTo(-11.5, side * 6.4);
        ctx.lineTo(-8, side * 5.2);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();

      // Render grabbed ball cradled cleanly inside pincers
      if (crane.grabbedBallId !== null) {
        const held = engine.balls.find((b) => b.body.id === crane.grabbedBallId);
        if (held) {
          drawPinball(ctx, {
            x: held.body.position.x,
            y: held.body.position.y,
            vx: 0,
            vy: 0,
            ballRoll: held.roll,
            theme: state.getBallColorTheme(),
            elevatedOnRamp: false,
          });
        }
      }

      // Crisp PixelFont status badge (no unsupported glyphs)
      const label =
        crane.phase === 'CHARGING'
          ? 'CHARGE!'
          : crane.phase === 'SLINGING'
            ? 'LAUNCH!'
            : `CRANE ${Math.ceil(crane.readyRemainingMs / 1000)}S`;
      drawPixelText(
        ctx,
        label,
        cx,
        cy - 22,
        crane.phase === 'CHARGING' ? '#F2C94C' : '#72D9E6',
        0.78,
        'center',
        '#151A20',
      );
    }
    ctx.restore();
  }

  private drawLighthouseMart(
    ctx: CanvasRenderingContext2D,
    engine: Table5Engine,
    tSec: number,
  ): void {
    const { x, y, radius } = engine.lighthouseMartPos;
    const flash = engine.martFlashMs > 0;
    const martUnlocked = engine.martUnlocked;
    const unlocked = martUnlocked && engine.martDoorHits >= 2;
    const martOnCd = !martUnlocked && engine.martPostExitCooldownMs > 0;
    const beaconAngle = tSec * (martUnlocked ? 2.6 : 1.0);
    const openFrac = martUnlocked ? Math.min(1, engine.martDoorHits / 3) : 0;

    ctx.save();
    ctx.translate(x, y);

    // Rotating industrial warning beacon cone (dimmed when locked)
    ctx.save();
    ctx.rotate(beaconAngle);
    const cone = ctx.createLinearGradient(0, 0, 28, 0);
    cone.addColorStop(
      0,
      unlocked
        ? 'rgba(255, 226, 138, 0.56)'
        : martUnlocked
          ? 'rgba(240, 168, 72, 0.36)'
          : 'rgba(110, 135, 160, 0.16)',
    );
    cone.addColorStop(1, 'rgba(240, 168, 72, 0)');
    ctx.fillStyle = cone;
    ctx.beginPath();
    ctx.moveTo(0, -2.5);
    ctx.lineTo(28, -9);
    ctx.lineTo(28, 9);
    ctx.lineTo(0, 2.5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Yellow-black diagonal hazard-striped circular collar ring around vault pad
    const collarOuter = radius + 6;
    const collarInner = radius - 0.5;
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, collarOuter, 0, Math.PI * 2);
    ctx.arc(0, 0, collarInner, 0, Math.PI * 2, true);
    ctx.clip('evenodd');
    this.fillHazardStripes(
      ctx,
      -collarOuter,
      -collarOuter,
      collarOuter * 2,
      collarOuter * 2,
      8.5,
      '#D49E2A',
      '#121820',
    );
    ctx.restore();
    ctx.strokeStyle = '#080D14';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(0, 0, collarOuter, 0, Math.PI * 2);
    ctx.stroke();

    // Armored steel vault pad
    ctx.fillStyle = '#141D28';
    ctx.strokeStyle = flash ? '#FFFFFF' : unlocked ? '#F0A848' : '#7D93AE';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Recessed warm amber Mart supply bay behind blast doors
    ctx.save();
    ctx.beginPath();
    ctx.rect(-10, -10, 20, 20);
    ctx.clip();

    ctx.fillStyle = unlocked ? '#FFE08A' : '#2C2214';
    ctx.fillRect(-10, -10, 20, 20);
    ctx.fillStyle = '#F0A848';
    ctx.fillRect(-6, -4, 12, 10);

    // Split sliding armored steel blast doors
    const slide = openFrac * 8.5;
    for (const side of [-1, 1] as const) {
      const dx = side < 0 ? -10 - slide : slide;
      ctx.fillStyle = '#4B617D';
      ctx.fillRect(dx, -10, 10, 20);
      ctx.fillStyle = '#8FA4BE';
      ctx.fillRect(dx + (side < 0 ? 8 : 0), -10, 2, 20);
      // Hazard stripe inside door lip
      ctx.fillStyle = '#D94B4B';
      ctx.fillRect(dx + 1, 2, 8, 3);
    }
    ctx.restore();

    // Vault door frame border
    ctx.strokeStyle = '#070B11';
    ctx.lineWidth = 1.6;
    ctx.strokeRect(-10, -10, 20, 20);

    // Glowing amber dome warning beacon seated at top rim (y - radius - 1)
    const beaconY = -radius - 1;
    const beaconPulse = 0.55 + 0.45 * Math.sin(tSec * (unlocked ? 10 : 6));
    // Soft outer beacon halo (zero glow blur)
    ctx.fillStyle = `rgba(255, 174, 52, ${(0.24 + beaconPulse * 0.24).toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(0, beaconY - 3, 9.2, 0, Math.PI * 2);
    ctx.fill();

    // Beacon dark steel collar base
    ctx.fillStyle = '#080D14';
    ctx.beginPath();
    ctx.roundRect(-5.8, beaconY - 1.2, 11.6, 4.4, 1.4);
    ctx.fill();
    ctx.fillStyle = '#6E859E';
    ctx.fillRect(-4.6, beaconY - 0.4, 9.2, 2.2);

    // Domed amber warning bulb
    const bulbG = ctx.createRadialGradient(-1.2, beaconY - 5, 0.8, 0, beaconY - 3.5, 5.4);
    if (unlocked || Math.sin(tSec * 7) > -0.25) {
      bulbG.addColorStop(0, '#FFF8CC');
      bulbG.addColorStop(0.5, '#FFB836');
      bulbG.addColorStop(1, '#B84B14');
    } else {
      bulbG.addColorStop(0, '#FFAA52');
      bulbG.addColorStop(1, '#6E2610');
    }
    ctx.fillStyle = bulbG;
    ctx.strokeStyle = '#080D14';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(0, beaconY - 1.2, 4.4, Math.PI, Math.PI * 2);
    ctx.lineTo(4.4, beaconY - 0.8);
    ctx.lineTo(-4.4, beaconY - 0.8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Specular glint on dome
    gDot(ctx, -1.6, beaconY - 3.6, 1.0, '#FFFFFF');

    // Glowing left / lower-left directional blast-door entry arc when unlocked
    if (martUnlocked) {
      ctx.save();
      ctx.strokeStyle = unlocked
        ? '#FFF0A6'
        : `rgba(240, 168, 72, ${(0.55 + 0.45 * Math.sin(tSec * 7.5)).toFixed(2)})`;
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, 0, collarOuter + 3, 2.0, 3.35);
      ctx.stroke();
      ctx.restore();
    }

    // 3 Vault Lock Pips
    for (let i = 0; i < 3; i++) {
      const lit = martUnlocked && i < engine.martDoorHits;
      ctx.fillStyle = lit ? '#F0A848' : '#182230';
      ctx.strokeStyle = lit ? '#FFE4A3' : martUnlocked ? '#DCE8F5' : '#4A5F78';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc((i - 1) * 9, collarOuter + 6.5, 2.7, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    drawPixelText(
      ctx,
      martOnCd
        ? `CD ${formatTimerClock(engine.martPostExitCooldownMs, 1)}`
        : !martUnlocked
          ? 'LOCK'
          : unlocked
            ? 'ARMORY:ON'
            : 'ARMORY',
      0,
      collarOuter + 14.5,
      martOnCd ? '#8EA4BC' : !martUnlocked ? '#607891' : unlocked ? '#FFE4A3' : '#F0A848',
      0.9,
      'center',
    );
    ctx.restore();
  }

  private drawMagKicker(
    ctx: CanvasRenderingContext2D,
    engine: Table5Engine,
    tSec: number,
  ): void {
    const pulse = 0.5 + 0.5 * Math.sin(tSec * 5.2);
    const drawKicker = (
      pos: { x: number; y: number; radius: number },
      flashMs: number,
      dir: 1 | -1,
    ): void => {
      const flash = flashMs > 0;
      const push = flash ? 4 : 0;

      ctx.save();
      ctx.translate(pos.x, pos.y);
      ctx.scale(dir, 1);

      // Flush recessed wall hydraulic housing
      ctx.fillStyle = '#0B1119';
      ctx.fillRect(-6, -pos.radius - 5, 10, (pos.radius + 5) * 2);
      ctx.strokeStyle = '#5B708B';
      ctx.lineWidth = 1.4;
      ctx.strokeRect(-6, -pos.radius - 5, 10, (pos.radius + 5) * 2);

      // Hydraulic piston twin rods
      ctx.fillStyle = '#9BB0C9';
      ctx.fillRect(-3, -4.5, 6 + push, 2.4);
      ctx.fillRect(-3, 2.1, 6 + push, 2.4);

      // Angled up-inward kicker bumper pad
      ctx.fillStyle = flash ? '#FFFFFF' : '#253447';
      ctx.strokeStyle = flash ? '#FFE4A3' : '#72D9E6';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(push * 0.6, 0, pos.radius, -Math.PI * 0.55, Math.PI * 0.55);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = `rgba(240, 168, 72, ${(0.55 + pulse * 0.45).toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(push * 0.6 + 2.5, 0, 3.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    };

    drawKicker(engine.magKickerPos, engine.magKickerFlashMs, 1);
    drawKicker(engine.rightMagKickerPos, engine.rightMagKickerFlashMs, -1);
  }

  private drawSlingshotsAndBottomLanes(
    ctx: CanvasRenderingContext2D,
    engine: Table5Engine,
    state: GameState,
    tSec: number,
  ): void {
    // Compact riveted steel slingshots with solid brushed gunmetal housing, hazard inner bumper bands & molten-amber edge glow
    for (const sling of engine.slingshots) {
      const [a, b, c] = sling.vertices;
      const flash = sling.flashMs > 0;
      ctx.save();

      // 1. High-visibility safety amber outer edge glow along kicking hypotenuse (a -> c)
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(c.x, c.y);
      ctx.strokeStyle = flash ? 'rgba(255, 242, 178, 0.65)' : 'rgba(242, 201, 76, 0.36)';
      ctx.lineWidth = 11;
      ctx.stroke();
      ctx.strokeStyle = flash ? 'rgba(255, 255, 255, 0.78)' : 'rgba(242, 201, 76, 0.52)';
      ctx.lineWidth = 6.5;
      ctx.stroke();

      // Subtle amber bottom-lip glint along (b -> c)
      ctx.beginPath();
      ctx.moveTo(b.x, b.y);
      ctx.lineTo(c.x, c.y);
      ctx.strokeStyle = flash ? 'rgba(255, 242, 178, 0.55)' : 'rgba(114, 217, 230, 0.28)';
      ctx.lineWidth = 6.0;
      ctx.stroke();

      // 2. Bold outer steel housing drop outline (all 3 sides a -> b -> c)
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.lineTo(c.x, c.y);
      ctx.closePath();
      ctx.strokeStyle = '#080D14';
      ctx.lineWidth = 7.4;
      ctx.stroke();

      ctx.strokeStyle = flash ? '#F0B642' : '#8FA4BE';
      ctx.lineWidth = 3.4;
      ctx.stroke();

      // 3. Solid high-contrast brushed gunmetal triangular plate fill (clearly pops off dark deck)
      const plateG = ctx.createLinearGradient(
        Math.min(a.x, b.x, c.x),
        a.y,
        Math.max(a.x, b.x, c.x),
        c.y,
      );
      plateG.addColorStop(0, flash ? '#B8893A' : '#8DA4BA');
      plateG.addColorStop(0.5, flash ? '#825F28' : '#5E748B');
      plateG.addColorStop(1, flash ? '#593F1C' : '#3B4E62');
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.lineTo(c.x, c.y);
      ctx.closePath();
      ctx.fillStyle = plateG;
      ctx.fill();

      // 4. Clipped yellow-black diagonal hazard-striped inner bumper band along TRUE perpendicular of (a -> c)
      const hdx = c.x - a.x;
      const hdy = c.y - a.y;
      const hlen = Math.hypot(hdx, hdy) || 1;
      let px = -hdy / hlen;
      let py = hdx / hlen;
      const midX = (a.x + c.x) * 0.5;
      const midY = (a.y + c.y) * 0.5;
      if ((b.x - midX) * px + (b.y - midY) * py < 0) {
        px = -px;
        py = -py;
      }
      const bandInner = 1.6;
      const bandOuter = 9.2;

      ctx.save();
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.lineTo(c.x, c.y);
      ctx.closePath();
      ctx.clip();

      ctx.beginPath();
      ctx.moveTo(a.x + px * bandInner, a.y + py * bandInner);
      ctx.lineTo(c.x + px * bandInner, c.y + py * bandInner);
      ctx.lineTo(c.x + px * bandOuter, c.y + py * bandOuter);
      ctx.lineTo(a.x + px * bandOuter, a.y + py * bandOuter);
      ctx.closePath();
      ctx.clip();

      const minX = Math.min(a.x, b.x, c.x) - 4;
      const minY = Math.min(a.y, b.y, c.y) - 4;
      const maxX = Math.max(a.x, b.x, c.x) + 4;
      const maxY = Math.max(a.y, b.y, c.y) + 4;
      this.fillHazardStripes(
        ctx,
        minX,
        minY,
        maxX - minX,
        maxY - minY,
        8.2,
        flash ? '#FFE082' : '#D49E2A',
        '#121820',
      );
      ctx.restore();

      // Inner dark seam + bright bevel dividing hazard band from brushed steel plate
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.lineTo(c.x, c.y);
      ctx.closePath();
      ctx.clip();
      ctx.beginPath();
      ctx.moveTo(a.x + px * bandOuter, a.y + py * bandOuter);
      ctx.lineTo(c.x + px * bandOuter, c.y + py * bandOuter);
      ctx.strokeStyle = '#080D14';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(232, 244, 255, 0.35)';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(a.x + px * (bandOuter + 1.2), a.y + py * (bandOuter + 1.2));
      ctx.lineTo(c.x + px * (bandOuter + 1.2), c.y + py * (bandOuter + 1.2));
      ctx.stroke();
      ctx.restore();

      // 5. Crisp re-stroked outer bevel frame around ALL 3 triangle edges (a -> b -> c)
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.lineTo(c.x, c.y);
      ctx.closePath();
      ctx.strokeStyle = '#080D14';
      ctx.lineWidth = 1.8;
      ctx.stroke();

      // 6. Bright safety-gold active inner kicking edge core (a -> c)
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(c.x, c.y);
      ctx.strokeStyle = flash ? '#FFFFFF' : '#F2C94C';
      ctx.lineWidth = 3.0;
      ctx.stroke();

      ctx.strokeStyle = '#FFF4C4';
      ctx.lineWidth = 1.05;
      ctx.stroke();

      // 7. 4px riveted steel corner posts at all 3 vertices (a, b, c)
      for (const v of sling.vertices) {
        ctx.fillStyle = '#080D14';
        ctx.beginPath();
        ctx.arc(v.x, v.y, 4.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = flash ? '#FFE4A3' : '#C9D8EB';
        ctx.beginPath();
        ctx.arc(v.x, v.y, 3.0, 0, Math.PI * 2);
        ctx.fill();
        gDot(ctx, v.x - 0.8, v.y - 0.8, 1.0, '#FFFFFF');
      }
      ctx.restore();
    }

    // A-P-E-X bottom rollover lanes with crisp glowing cyan jewel lenses
    for (const lane of engine.bottomLanes) {
      const flash = lane.flashMs > 0;
      ctx.fillStyle = lane.lit || flash ? 'rgba(114, 232, 250, 0.34)' : 'rgba(100, 210, 235, 0.15)';
      ctx.beginPath();
      ctx.arc(lane.x, lane.y, 13.0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#080D14';
      ctx.beginPath();
      ctx.arc(lane.x, lane.y, 10.6, 0, Math.PI * 2);
      ctx.fill();

      const lensG = ctx.createRadialGradient(
        lane.x - 2,
        lane.y - 2,
        1,
        lane.x,
        lane.y,
        9.4,
      );
      if (flash) {
        lensG.addColorStop(0, '#FFFFFF');
        lensG.addColorStop(1, '#BCEFFA');
      } else if (lane.lit) {
        lensG.addColorStop(0, '#FFFFFF');
        lensG.addColorStop(0.45, '#8CEEFF');
        lensG.addColorStop(1, '#1F8EA8');
      } else {
        lensG.addColorStop(0, '#9AE6F7');
        lensG.addColorStop(0.55, '#3489A4');
        lensG.addColorStop(1, '#15384B');
      }
      ctx.fillStyle = lensG;
      ctx.beginPath();
      ctx.arc(lane.x, lane.y, 9.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = lane.lit ? '#E6FAFF' : '#7BC4D8';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.arc(lane.x, lane.y, 6.6, Math.PI * 1.12, Math.PI * 1.56);
      ctx.stroke();

      drawPixelText(
        ctx,
        lane.label,
        lane.x,
        lane.y - 3,
        '#080D14',
        1.15,
        'center',
      );
    }

    // Shared 4-Pinball A-P-E-X Stage Insert Arc
    const arcActivated =
      engine.forgeRoulette.phase !== 'IDLE' ||
      (engine.bottomLanes.length === 4 && engine.bottomLanes.every((l) => l.lit));
    drawArcLetterPanel(ctx, {
      cx: 161,
      arcCenterY: 716,
      arcRadius: 104,
      orbRadius: 10.5,
      litLaneCount: engine.bottomLanes.filter((l) => l.lit).length,
      arcActivated,
      nowMs: tSec * 1000,
      outlineColor: '#080D14',
      trimIdleColor: '#5A708A',
      trimActiveColor: '#E6FAFF',
      strobeFlashColor: '#F0A848',
      unlitBottomColor: '#222F42',
      unlitCenterColor: '#2E3F57',
      unlitTextColor: '#8EA3BD',
      litRimColor: '#72D9E6',
      unlitTopColors: ['#4D2A2E', '#254261', '#1D2530', '#3F2D54'],
      letters: ['G', 'R', 'I', 'D'],
    });

    // High-contrast cyan-steel riveted outlane kickback pads: plungerNode (uncharged) -> midNode (armed 100%)
    const armed = state.spinnerCharge >= 100;
    const chargeFrac = Math.max(0, Math.min(1, state.spinnerCharge / 100));
    const drawKickback = (kx: number, ky: number, flashMs: number): void => {
      const flash = flashMs > 0;
      ctx.save();
      ctx.translate(kx, ky);

      ctx.fillStyle = armed ? '#D8F8FF' : '#8BA4BA';
      ctx.strokeStyle = flash ? '#FFFFFF' : armed ? '#72D9E6' : '#3C5069';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-12, -14, 24, 28, 5);
      ctx.fill();
      ctx.stroke();

      // Corner pad rivets
      for (const [rx, ry] of [
        [-9, -11],
        [9, -11],
        [-9, 11],
        [9, 11],
      ] as const) {
        gDot(ctx, rx, ry, 1.0, '#182230');
      }

      // Upgrade charge ring
      if (chargeFrac > 0) {
        ctx.strokeStyle = armed ? '#F0A848' : '#1E6F82';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(0, 0, 12.6, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * chargeFrac);
        ctx.stroke();
      }

      if (armed || flash) {
        const glow = 0.55 + 0.45 * Math.sin(tSec * 8);
        ctx.strokeStyle = `rgba(240, 168, 72, ${glow.toFixed(2)})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, 14.2, 0, Math.PI * 2);
        ctx.stroke();

        const mtFrame = resolveTable5FrameIndex(tSec * 1000, flashMs, 240);
        drawTable5SpriteFrame(ctx, 'midNode', mtFrame, 0, 0, 24, 21);
      } else {
        const bdFrame = resolveTable5FrameIndex(tSec * 1000, 0, 360);
        drawTable5SpriteFrame(ctx, 'plungerNode', bdFrame, 0, 0.5, 22, 22);
      }
      ctx.restore();
    };

    drawKickback(26, 766, engine.leftKickbackFlashMs);
    drawKickback(296, 766, engine.rightKickbackFlashMs);
  }

  private drawCenterPin(
    ctx: CanvasRenderingContext2D,
    engine: Table5Engine,
    state: GameState,
    tSec: number,
  ): void {
    const r = state.getEffectiveCenterPinSpec().radius;
    const { x, y } = engine.centerPinPos;
    const flashing = engine.centerPinFlashMs > 0;

    if (state.easyMode || flashing) {
      const pulse = flashing ? 0.92 : 0.4 + 0.25 * Math.sin(tSec * 6);
      ctx.save();
      ctx.strokeStyle = flashing
        ? `rgba(255, 228, 163, ${pulse.toFixed(2)})`
        : `rgba(110, 240, 155, ${pulse.toFixed(2)})`;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(x, y, r + (flashing ? 4.4 : 3.2), 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    ctx.fillStyle = flashing ? '#FFE4A3' : '#C9D8EB';
    ctx.strokeStyle = '#070B11';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = flashing ? '#FFFFFF' : '#72D9E6';
    ctx.beginPath();
    ctx.arc(x, y, Math.max(1.5, r * 0.42), 0, Math.PI * 2);
    ctx.fill();
  }

  private drawPlungerNodePlungerChute(
    ctx: CanvasRenderingContext2D,
    engine: Table5Engine,
    tSec: number,
  ): void {
    // Hero Animation 1: Servo-Actuated Industrial Breaker Plunger (legacy table5-plunger-prop.png retired)
    const cx = engine.plungerCenterX;
    const restY = engine.plungerRestingY;
    const maxPull = engine.plungerMaxPullPx;
    const pullRatio = Math.max(0, Math.min(1, engine.plungerPullRatio));
    const isFlashShot = engine.rescueBoost.projectileActive;
    const interceptMs = engine.rescueBoost.interceptBurstMs;
    const isLaunching = isFlashShot || interceptMs > 0 || engine.plungerRecoil > 0.1;
    const isPulling = !isLaunching && pullRatio > 0.04;

    // Machined piston head Y matches exact physics seat/pull
    const pistonTopY = isPulling
      ? restY + 2 - pullRatio * maxPull
      : isLaunching
        ? restY - 18 * Math.min(1, engine.plungerRecoil + (isFlashShot ? 0.6 : 0))
        : restY + 2 + Math.sin(tSec * 3.4) * 1.0;

    ctx.save();

    // 1. Depth tick marks & PLC solenoid coil strips lining the shooter channel
    ctx.strokeStyle = 'rgba(152, 170, 191, 0.30)';
    ctx.lineWidth = 1;
    for (let y = 260; y <= 760; y += 36) {
      ctx.beginPath();
      ctx.moveTo(321, y);
      ctx.lineTo(326, y);
      ctx.moveTo(342, y);
      ctx.lineTo(347, y);
      ctx.stroke();
    }

    // 2. Rising #72D9E6 -> #F2C94C segmented PLC charge bars on left/right rails
    const totalBars = 6;
    const litBars = isLaunching ? totalBars : Math.ceil(pullRatio * totalBars);
    for (let i = 0; i < totalBars; i++) {
      const by = 824 - i * 20;
      const lit = i < litBars;
      const color = i >= 4 ? '#F2C94C' : '#72D9E6';
      ctx.fillStyle = '#080D14';
      ctx.fillRect(321, by, 4, 12);
      ctx.fillRect(343, by, 4, 12);
      ctx.fillStyle = lit ? color : '#1F2A36';
      ctx.fillRect(322, by + 1, 2, 10);
      ctx.fillRect(344, by + 1, 2, 10);
    }

    // 3. Upward chevron indicators above max-charge ball seat
    if (isPulling) {
      const litChev = Math.ceil(pullRatio * 5);
      for (let i = 0; i < 5; i++) {
        const cy = 692 - i * 16;
        ctx.strokeStyle = i < litChev ? '#F2C94C' : 'rgba(114, 217, 230, 0.24)';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(cx - 7, cy + 4);
        ctx.lineTo(cx, cy - 2);
        ctx.lineTo(cx + 7, cy + 4);
        ctx.stroke();
      }
    }

    // 4. Servo-actuated steel piston shaft, solenoid spring coils & breaker head
    ctx.save();
    ctx.beginPath();
    ctx.rect(320, 194, 28, 684);
    ctx.clip();

    // Base servo housing anchored at chute floor
    ctx.fillStyle = '#080D14';
    ctx.fillRect(cx - 12, 840, 24, 26);
    ctx.fillStyle = '#2C343E';
    ctx.fillRect(cx - 10, 842, 20, 22);
    ctx.fillStyle = '#F2C94C';
    ctx.fillRect(cx - 10, 844, 20, 3);
    ctx.fillStyle = '#98AABF';
    ctx.fillRect(cx - 8, 850, 16, 2);

    // Chrome piston shaft linking base to head
    const shaftH = Math.max(8, 842 - pistonTopY);
    ctx.fillStyle = '#080D14';
    ctx.fillRect(cx - 5, pistonTopY + 4, 10, shaftH);
    ctx.fillStyle = '#6E8096';
    ctx.fillRect(cx - 3.5, pistonTopY + 4, 7, shaftH);
    ctx.fillStyle = '#DCE8F5';
    ctx.fillRect(cx - 2, pistonTopY + 4, 2, shaftH);

    // Horizontal solenoid coil rings compressed/expanded along shaft
    const ringCount = 5;
    for (let i = 0; i < ringCount; i++) {
      const ry = pistonTopY + 12 + ((i + 0.5) / ringCount) * Math.max(12, shaftH - 12);
      if (ry > 838) continue;
      ctx.fillStyle = '#080D14';
      ctx.fillRect(cx - 8, ry - 2, 16, 4);
      ctx.fillStyle = isLaunching || pullRatio > 0.72 ? '#F2C94C' : '#72D9E6';
      ctx.fillRect(cx - 6.5, ry - 1, 13, 2);
    }

    // Machined breaker plunger head plate
    ctx.fillStyle = '#080D14';
    ctx.fillRect(cx - 11, pistonTopY - 2, 22, 12);
    ctx.fillStyle = '#98AABF';
    ctx.fillRect(cx - 9.5, pistonTopY, 19, 8);
    ctx.fillStyle = '#2C343E';
    ctx.fillRect(cx - 9.5, pistonTopY + 5, 19, 3);
    ctx.fillStyle = isLaunching ? '#FFFFFF' : isPulling ? '#F2C94C' : '#72D9E6';
    ctx.fillRect(cx - 7, pistonTopY + 1, 14, 2.5);

    // Recoil discharge capacitor arc pulse
    if (isLaunching) {
      const blastG = ctx.createLinearGradient(0, pistonTopY, 0, pistonTopY - 58);
      blastG.addColorStop(0, 'rgba(242, 201, 76, 0.90)');
      blastG.addColorStop(0.45, 'rgba(114, 217, 230, 0.58)');
      blastG.addColorStop(1, 'rgba(114, 217, 230, 0)');
      ctx.fillStyle = blastG;
      ctx.fillRect(cx - 10, pistonTopY - 58, 20, 58);
    }
    ctx.restore();

    // 5. Weak-pull BUS SURGE mid-air capacitor rescue emblem & upper pulse
    if (engine.rescueBoost.armed) {
      const blink = Math.floor(tSec * 8) % 2 === 0;
      ctx.fillStyle = blink ? '#F2C94C' : '#2C343E';
      ctx.strokeStyle = '#080D14';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(236, 420, 72, 26, 5);
      ctx.fill();
      ctx.stroke();
      drawPixelText(ctx, 'TAP!', 272, 425, blink ? '#151A20' : '#E6FAFF', 1, 'center');
      drawPixelText(ctx, 'BUS SURGE', 272, 434, blink ? '#151A20' : '#F2C94C', 0.85, 'center');
    }
    if (engine.rescueBoost.projectileActive) {
      const px = engine.rescueBoost.projX;
      const py = engine.rescueBoost.projY;
      ctx.strokeStyle = '#72D9E6';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(cx, pistonTopY);
      ctx.lineTo(px, py);
      ctx.stroke();
      ctx.strokeStyle = '#F2C94C';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(cx, pistonTopY);
      ctx.lineTo(px, py);
      ctx.stroke();

      ctx.fillStyle = '#FFFFFF';
      ctx.strokeStyle = '#080D14';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(px, py, 6.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    ctx.restore();
  }

  private drawMainAndVirtualFlippers(
    ctx: CanvasRenderingContext2D,
    engine: Table5Engine,
    tSec: number,
  ): void {
    // Main left & right industrial steel flippers
    drawCrispFlipper(ctx, {
      pivotX: engine.leftFlipper.pivotX,
      pivotY: engine.leftFlipper.pivotY,
      angle: engine.leftFlipper.currentAngle,
      length: engine.leftFlipper.length,
      thickness: engine.leftFlipper.thickness,
      side: engine.leftFlipper.side,
      variant: 'table5',
    });
    drawCrispFlipper(ctx, {
      pivotX: engine.rightFlipper.pivotX,
      pivotY: engine.rightFlipper.pivotY,
      angle: engine.rightFlipper.currentAngle,
      length: engine.rightFlipper.length,
      thickness: engine.rightFlipper.thickness,
      side: engine.rightFlipper.side,
      variant: 'table5',
    });

    // Translucent Upper-Left Virtual Pass-Through Flipper
    if (engine.upperLeftFlipper) {
      this.drawVirtualUpperLeftFlipper(ctx, engine.upperLeftFlipper, tSec);
    }
  }

  private drawVirtualUpperLeftFlipper(
    ctx: CanvasRenderingContext2D,
    f: SteelFlipper,
    tSec: number,
  ): void {
    const active = f.pressed;
    const phaseFlash = Math.max(0, Math.min(1, (f.phaseFlashMs ?? 0) / 150));
    const reach = f.length - f.thickness;
    const rBase = f.thickness * 0.52;
    const rTip = f.thickness * 0.36;

    ctx.save();
    // 1. Cyan-steel emitter socket bolted to left bulkhead
    ctx.beginPath();
    ctx.arc(f.pivotX, f.pivotY, 8.2, 0, Math.PI * 2);
    ctx.fillStyle = '#0B1420';
    ctx.fill();
    ctx.strokeStyle = '#070B11';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(f.pivotX, f.pivotY, 5.8, 0, Math.PI * 2);
    ctx.strokeStyle = '#8FA4BE';
    ctx.lineWidth = 1.8;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(f.pivotX, f.pivotY, 2.8, 0, Math.PI * 2);
    ctx.fillStyle = active || phaseFlash > 0.15 ? '#FFFFFF' : '#72D9E6';
    ctx.fill();

    // 2. Translucent cyan-steel blade with dashed luminous rim
    ctx.save();
    ctx.translate(f.pivotX, f.pivotY);
    ctx.rotate(f.currentAngle);

    ctx.beginPath();
    ctx.arc(0, 0, rBase, Math.PI * 0.5, Math.PI * 1.5);
    ctx.lineTo(reach, -rTip);
    ctx.arc(reach, 0, rTip, -Math.PI * 0.5, Math.PI * 0.5);
    ctx.closePath();

    const fillAlpha = Math.min(0.84, (active ? 0.64 : 0.32) + phaseFlash * 0.38);
    const bladeG = ctx.createLinearGradient(0, -rBase, 0, rBase);
    bladeG.addColorStop(
      0,
      active
        ? `rgba(218, 248, 255, ${fillAlpha.toFixed(2)})`
        : `rgba(114, 217, 230, ${fillAlpha.toFixed(2)})`,
    );
    bladeG.addColorStop(1, `rgba(128, 166, 204, ${(fillAlpha * 0.85).toFixed(2)})`);
    ctx.fillStyle = bladeG;
    ctx.fill();

    if (active || phaseFlash > 0.2) {
      ctx.strokeStyle = active ? '#FFFFFF' : '#F0A848';
      ctx.lineWidth = 2;
      ctx.stroke();
    } else {
      ctx.strokeStyle = '#72D9E6';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([4, 3]);
      ctx.lineDashOffset = -tSec * 16;
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Central emitter spine + diagonal truss lines
    ctx.strokeStyle = active ? '#FFFFFF' : 'rgba(230, 250, 255, 0.84)';
    ctx.lineWidth = active ? 1.8 : 1.2;
    ctx.beginPath();
    ctx.moveTo(4, 0);
    ctx.lineTo(reach - 1, 0);
    for (const vx of [11, 19, 27]) {
      ctx.moveTo(vx, 0);
      ctx.lineTo(vx + 3, -3);
      ctx.moveTo(vx, 0);
      ctx.lineTo(vx + 3, 3);
    }
    ctx.stroke();
    ctx.restore();

    // 3. Upward pass-through chevrons along resting blade
    if (!active) {
      const chevAlpha = Math.min(1, 0.5 + 0.24 * Math.sin(tSec * 4.8) + phaseFlash * 0.36);
      ctx.strokeStyle = `rgba(230, 250, 255, ${chevAlpha.toFixed(2)})`;
      ctx.lineWidth = 1.3;
      for (const dist of [14, 27]) {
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

  private drawMainDeckBalls(
    ctx: CanvasRenderingContext2D,
    engine: Table5Engine,
    state: GameState,
  ): void {
    const ridingIds = new Set(engine.activeRampRides.map((r) => r.ballId));
    const tunnelIds = new Set(engine.activeTunnelRides.map((r) => r.ballId));
    const theme = state.getBallColorTheme();

    for (const inst of engine.balls) {
      if (
        engine.catchEncounter.capturedBallId !== null &&
        inst.body.id === engine.catchEncounter.capturedBallId
      ) {
        continue;
      }
      if (
        engine.forgeRoulette.capturedBallId !== null &&
        inst.body.id === engine.forgeRoulette.capturedBallId
      ) {
        continue;
      }
      if (
        engine.plcCoreLock.lockedBallId !== null &&
        inst.body.id === engine.plcCoreLock.lockedBallId
      ) {
        continue;
      }
      if (
        engine.servoCrane.grabbedBallId !== null &&
        inst.body.id === engine.servoCrane.grabbedBallId
      ) {
        continue;
      }
      if (inst.layer === 'tunnel' || tunnelIds.has(inst.body.id)) continue;
      if (inst.layer === 'mezzanine' || ridingIds.has(inst.body.id)) continue;

      const s = inst.elevationScale || 1;
      ctx.save();
      ctx.translate(inst.body.position.x, inst.body.position.y);
      ctx.scale(s, s);
      drawPinball(ctx, {
        x: 0,
        y: 0,
        vx: inst.body.velocity.x,
        vy: inst.body.velocity.y,
        ballRoll: inst.roll,
        theme,
        elevatedOnRamp: false,
      });
      ctx.restore();
    }
  }

  private drawForgeRoulette(
    ctx: CanvasRenderingContext2D,
    engine: Table5Engine,
    state: GameState,
    tSec: number,
  ): void {
    const fr = engine.forgeRoulette;
    if (fr.phase === 'IDLE') return;
    if (
      fr.phase === 'ACTIVE' &&
      (engine.catchEncounter.active || engine.skywayBoss.active || state.upgradeModeActive)
    ) {
      return;
    }
    const cap = engine.balls.find((inst) => inst.body.id === fr.capturedBallId);
    drawCenterBonusRoulette(
      ctx,
      fr,
      engine.getActiveForgeRouletteOptions(),
      {
        vortexName: 'OT BUS VORTEX',
        bgDark: '#151A20',
        bgFlash: '#2C343E',
        coreColor: '#0B1017',
        ringColors: ['#151A20', '#2C343E', '#1A222C', '#0B1017'],
        armMain: '#72D9E6',
        armAlt: '#F2C94C',
        sparkMain: '#E6FAFF',
        sparkAlt: '#FFE4A3',
        rimIdle: '#72D9E6',
        rimReveal: '#F2C94C',
        textAccent: '#72D9E6',
      },
      tSec,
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

  private drawSkywayBossAndCatch(
    ctx: CanvasRenderingContext2D,
    engine: Table5Engine,
    state: GameState,
    tSec: number,
  ): void {
    // 1. FlyerNode / Variant FlyerNode / 18% Rare BonusStar Skyway Boss
    if (engine.skywayBoss.active && !state.upgradeModeActive) {
      const boss = engine.skywayBoss;
      const spec = TABLE5_SPECIMEN_BY_ID[boss.species];
      const bobY = Math.sin(boss.bobPhase) * 3.5;
      const squash = boss.recoilMs > 0 ? 0.86 : 1;
      const stretch = boss.recoilMs > 0 ? 1.14 : 1;

      ctx.save();
      ctx.translate(boss.x, boss.y + bobY);

      const auraColor =
        boss.species === 't5_19'
          ? 'rgba(245, 230, 154, 0.36)'
          : boss.isVariant
            ? 'rgba(204, 198, 92, 0.34)'
            : 'rgba(114, 217, 230, 0.32)';
      const aura = ctx.createRadialGradient(0, 0, 4, 0, 0, boss.radius + 11);
      aura.addColorStop(0, boss.flashMs > 0 ? 'rgba(255,255,255,0.82)' : auraColor);
      aura.addColorStop(1, 'rgba(11,16,23,0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(0, 0, boss.radius + 11, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.scale(stretch, squash);
      const spriteId: Table5SpriteId =
        boss.species === 't5_19'
          ? 'bonusStar'
          : boss.isVariant
            ? 'flyerNodeVariant'
            : 'flyerNode';
      const bossFrame = resolveTable5FrameIndex(tSec * 1000, boss.flashMs, 160);
      drawTable5SpriteFrame(ctx, spriteId, bossFrame, 0, 0, 44, 38);
      ctx.restore();

      // Segmented Boss HP bar + countdown timer
      const barW = 56;
      const segW = barW / boss.maxHp;
      ctx.fillStyle = '#070B11';
      ctx.fillRect(-barW / 2 - 2, -boss.radius - 13, barW + 4, 8);
      for (let i = 0; i < boss.maxHp; i++) {
        ctx.fillStyle = i < boss.hp ? (boss.hp <= 2 ? '#D94B4B' : '#72D9E6') : '#212D3F';
        ctx.fillRect(-barW / 2 + i * segW + 0.6, -boss.radius - 11.5, segW - 1.2, 5);
      }
      const clock = formatTimerClock(boss.timeRemainingMs, 0);
      drawPixelText(
        ctx,
        `${boss.isVariant ? '*' : ''}${spec.name} ${clock}`,
        0,
        boss.radius + 6,
        boss.species === 't5_19' ? '#F5E69A' : '#72D9E6',
        1.0,
        'center',
        '#080D14',
      );
      ctx.restore();
    }

    // 2. Wild Steel Capture Mode Encounter
    if (engine.catchEncounter.active && engine.catchEncounter.spec) {
      const enc = engine.catchEncounter;
      const spec = enc.spec;
      if (!spec) return;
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
        outlineColor: '#080D14',
        accentColor: '#72D9E6',
        accentRgb: '114, 217, 230',
        pipDimColor: '#1B2534',
        labelColor: '#72D9E6',
        nowMs: tSec * 1000,
        drawSprite: (sx, sy, scale, isUnknown, showVariant) => {
          drawSpecimenSprite(ctx, spec, sx, sy, {
            silhouette: isUnknown,
            isVariant: showVariant,
            scale,
            nowMs: engine.elapsedMs,
          });
        },
      });
    }
  }

  // ---------------------------------------------------------------------------
  // LAYER 3: Tier 2 Raised Split-Level Mezzanine & Smooth Gradual Ramps
  // ---------------------------------------------------------------------------
  private drawMezzanineAndRampsLayer(
    ctx: CanvasRenderingContext2D,
    engine: Table5Engine,
    state: GameState,
    tSec: number,
  ): void {
    const mb = engine.mezzanineBounds;
    const mw = mb.maxX - mb.minX;
    const mh = mb.maxY - mb.minY;
    const odActive = engine.mezzanineOverdriveMs > 0;
    const odPulse = 0.5 + 0.5 * Math.sin(tSec * 9);

    // 1. Subtle floor drop shadow cast by raised mezzanine & riveted girder piers
    ctx.save();
    ctx.fillStyle = 'rgba(4, 7, 12, 0.34)';
    ctx.beginPath();
    ctx.roundRect(mb.minX + 5, mb.minY + 7, mw, mh, 6);
    ctx.fill();

    // Girder support piers anchored down to Main Deck
    const piers: Array<[number, number]> = [
      [mb.minX + 6, mb.minY + 6],
      [mb.maxX - 6, mb.minY + 6],
      [mb.minX + 6, mb.maxY - 6],
      [mb.maxX - 6, mb.maxY - 6],
    ];
    for (const [px, py] of piers) {
      ctx.fillStyle = '#070B11';
      ctx.fillRect(px - 3, py, 6, 10);
      ctx.fillStyle = '#4B617D';
      ctx.fillRect(px - 2, py, 4, 9);
    }

    // 2. Smooth Gradual Uplink Bus Ramp: (86,392) -> (224,246)
    const forgeGlow =
      engine.activeRampRides.some((r) => r.type === 'forgeClimb') || engine.forgeRampFlashMs > 0;
    this.drawGirderRamp(
      ctx,
      engine.forgeRampPoints,
      forgeGlow ? '#FFF2B2' : '#F2C94C',
      '#72D9E6',
      '#2C343E',
      6.5,
      { x: 3, y: 5 },
    );

    // Uplink Bus armored cable-tray clamp collar at (86, 392)
    const rx = engine.forgeRampEntryPos.x;
    const ry = engine.forgeRampEntryPos.y;
    const rPulse = 0.5 + 0.5 * Math.sin(tSec * 6.5);
    ctx.save();
    ctx.translate(rx, ry);

    for (const side of [-1, 1] as const) {
      ctx.save();
      ctx.scale(side, 1);
      ctx.beginPath();
      ctx.moveTo(0, 16);
      ctx.quadraticCurveTo(10, 14, 15, 4);
      ctx.quadraticCurveTo(19, -6, 11, -16);
      ctx.quadraticCurveTo(11, -6, 8, 1);
      ctx.quadraticCurveTo(6, 7, 0, 9);
      ctx.closePath();

      const clawG = ctx.createLinearGradient(0, -16, 16, 14);
      clawG.addColorStop(0, forgeGlow ? '#FFF2B2' : '#F2C94C');
      clawG.addColorStop(0.55, forgeGlow ? '#98AABF' : '#4A5868');
      clawG.addColorStop(1, '#2C343E');
      ctx.fillStyle = clawG;
      ctx.fill();
      ctx.strokeStyle = '#080D14';
      ctx.lineWidth = 1.6;
      ctx.stroke();

      ctx.strokeStyle = forgeGlow ? '#FFFFFF' : 'rgba(114, 217, 230, 0.72)';
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.moveTo(11.5, -13);
      ctx.quadraticCurveTo(15.5, -4, 12.2, 4.5);
      ctx.stroke();
      ctx.restore();
    }

    ctx.fillStyle = '#080D14';
    ctx.beginPath();
    ctx.arc(0, 11, 5.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = forgeGlow ? '#FFF2B2' : '#F2C94C';
    ctx.beginPath();
    ctx.arc(0, 11, 3.4, 0, Math.PI * 2);
    ctx.fill();
    gDot(ctx, -0.8, 10.2, 1.1, '#FFFFFF');

    ctx.strokeStyle = `rgba(242, 201, 76, ${(0.6 + rPulse * 0.4).toFixed(2)})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-4.5, 4);
    ctx.lineTo(0, -3);
    ctx.lineTo(4.5, 4);
    ctx.stroke();

    const scFrame = resolveTable5FrameIndex(tSec * 1000, engine.forgeRampFlashMs, 220);
    drawTable5SpriteFrame(ctx, 'sideNode', scFrame, 0, -14, 26, 24);
    ctx.restore();
    drawPixelText(ctx, 'UPLINK', rx, ry + 20, '#F2C94C', 0.9, 'center', '#151A20');

    // 3. Semi-transparent diamond-mesh steel-grate Mezzanine deck (Main Deck visible below!)
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(mb.minX, mb.minY, mw, mh, 6);
    ctx.clip();

    // Subtle smoked-slate translucent wash so deck & conduit read clearly underneath
    ctx.fillStyle = odActive
      ? `rgba(26, 60, 78, ${(0.36 + odPulse * 0.12).toFixed(2)})`
      : 'rgba(18, 28, 42, 0.30)';
    ctx.fillRect(mb.minX, mb.minY, mw, mh);

    // Diamond-mesh steel grate lattice
    ctx.strokeStyle = odActive
      ? `rgba(114, 217, 230, ${(0.42 + odPulse * 0.22).toFixed(2)})`
      : 'rgba(175, 198, 224, 0.28)';
    ctx.lineWidth = 1;
    const step = 10;
    for (let d = -mh; d < mw + mh; d += step) {
      ctx.beginPath();
      ctx.moveTo(mb.minX + d, mb.minY);
      ctx.lineTo(mb.minX + d + mh, mb.maxY);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(mb.minX + d + mh, mb.minY);
      ctx.lineTo(mb.minX + d, mb.maxY);
      ctx.stroke();
    }
    ctx.restore();

    // Crisp yellow-black diagonal hazard-striped steel perimeter border around Mezzanine
    const borderW = 5.4;
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(mb.minX, mb.minY, mw, mh, 6);
    ctx.roundRect(
      mb.minX + borderW,
      mb.minY + borderW,
      mw - borderW * 2,
      mh - borderW * 2,
      3,
    );
    ctx.clip('evenodd');
    this.fillHazardStripes(
      ctx,
      mb.minX,
      mb.minY,
      mw,
      mh,
      9,
      odActive ? '#FFE082' : '#C9962B',
      '#121820',
    );
    ctx.restore();

    // Crisp #080D14 outer and inner perimeter outlines
    ctx.strokeStyle = '#080D14';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.roundRect(mb.minX, mb.minY, mw, mh, 6);
    ctx.stroke();

    ctx.strokeStyle = odActive ? '#72D9E6' : '#080D14';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.roundRect(
      mb.minX + borderW,
      mb.minY + borderW,
      mw - borderW * 2,
      mh - borderW * 2,
      3,
    );
    ctx.stroke();

    // Corner girder bolts
    for (const [bx, by] of [
      [mb.minX + 3, mb.minY + 3],
      [mb.maxX - 3, mb.minY + 3],
      [mb.minX + 3, mb.maxY - 3],
      [mb.maxX - 3, mb.maxY - 3],
    ] as const) {
      ctx.fillStyle = '#080D14';
      ctx.beginPath();
      ctx.arc(bx, by, 2.2, 0, Math.PI * 2);
      ctx.fill();
      gDot(ctx, bx - 0.3, by - 0.3, 1.15, odActive ? '#FFE4A3' : '#DCE8F5');
    }

    drawPixelText(
      ctx,
      odActive ? 'HMI 2X!' : 'HMI DECK',
      mb.minX + mw * 0.5,
      mb.minY + 9,
      odActive ? '#FFE4A3' : 'rgba(218, 232, 248, 0.86)',
      0.85,
      'center',
      '#151A20',
    );

    // 4. 2x Bright orange-cyan ringed Mezzanine Coil Targets at (216, 266) & (216, 300)
    for (const coil of engine.mezzanineCoils) {
      const lit = coil.lit || odActive;
      const flash = coil.flashMs > 0;
      const cPulse = 0.5 + 0.5 * Math.sin(tSec * 7 + coil.id * 1.4);

      ctx.save();
      ctx.translate(coil.x, coil.y);
      // Warm orange outer halo ring
      ctx.fillStyle = flash
        ? 'rgba(255, 255, 255, 0.58)'
        : `rgba(255, 148, 38, ${(lit ? 0.38 : 0.24 + cPulse * 0.14).toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(0, 0, coil.radius + 4.8, 0, Math.PI * 2);
      ctx.fill();

      // Dark outer rim
      ctx.fillStyle = '#080D14';
      ctx.beginPath();
      ctx.arc(0, 0, coil.radius + 1.4, 0, Math.PI * 2);
      ctx.fill();

      // Bright orange outer coil ring
      ctx.strokeStyle = flash ? '#FFFFFF' : '#FF9E2C';
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.arc(0, 0, coil.radius - 0.8, 0, Math.PI * 2);
      ctx.stroke();

      // Machined dark steel separator ring
      ctx.fillStyle = '#182433';
      ctx.beginPath();
      ctx.arc(0, 0, coil.radius - 2.6, 0, Math.PI * 2);
      ctx.fill();

      // Glowing cyan inner coil core lens
      const coreG = ctx.createRadialGradient(-1, -1, 0.6, 0, 0, coil.radius - 3.6);
      coreG.addColorStop(0, '#FFFFFF');
      coreG.addColorStop(0.5, lit ? '#8CEEFF' : '#5FD8EA');
      coreG.addColorStop(1, '#1B7B94');
      ctx.fillStyle = coreG;
      ctx.beginPath();
      ctx.arc(0, 0, coil.radius - 3.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 5. Elevated OrbitNode MAG-LOCK Catcher at (258, 252)
    this.drawMagLockCatcher(ctx, engine, tSec);

    // 6. Mezzanine Upper-Right Flipper at (296, 324) in industrial cyan-chrome
    if (engine.upperRightFlipper) {
      // Riveted pivot mounting bracket on mezzanine edge
      ctx.fillStyle = '#070B11';
      ctx.beginPath();
      ctx.arc(engine.upperRightFlipper.pivotX, engine.upperRightFlipper.pivotY, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#72D9E6';
      ctx.beginPath();
      ctx.arc(engine.upperRightFlipper.pivotX, engine.upperRightFlipper.pivotY, 6.2, 0, Math.PI * 2);
      ctx.fill();

      drawCrispFlipper(ctx, {
        pivotX: engine.upperRightFlipper.pivotX,
        pivotY: engine.upperRightFlipper.pivotY,
        angle: engine.upperRightFlipper.currentAngle,
        length: engine.upperRightFlipper.length,
        thickness: engine.upperRightFlipper.thickness,
        side: engine.upperRightFlipper.side,
        variant: 'table5',
      });
    }

    // 7. Angled yellow-black hazard-walled brushed-amber Mezzanine Open Descent Chute: (216,340) -> (186,392)
    const exitGlow = engine.activeRampRides.some((r) => r.type === 'mezzanineExit');
    this.drawAmberHazardDescentChute(ctx, engine.mezzanineExitPoints, exitGlow);
    // Open exit lip collar at (216, 340) + subtle downward drop arrow
    ctx.save();
    ctx.translate(engine.mezzanineExitPos.x, engine.mezzanineExitPos.y);
    ctx.strokeStyle = exitGlow ? '#FFE4A3' : '#F0B642';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 8.2, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    if (engine.mezzanineExitPoints.length >= 2) {
      const end = engine.mezzanineExitPoints[engine.mezzanineExitPoints.length - 1];
      const bob = Math.sin(tSec * 5.2) * 2;
      ctx.save();
      ctx.translate(end.x, end.y + 8 + bob);
      ctx.strokeStyle = `rgba(245, 198, 92, ${(0.62 + 0.32 * Math.sin(tSec * 5.2)).toFixed(2)})`;
      ctx.lineWidth = 1.9;
      ctx.beginPath();
      ctx.moveTo(-4, -2);
      ctx.lineTo(0, 2.5);
      ctx.lineTo(4, -2);
      ctx.stroke();
      ctx.restore();
    }

    // 8. Outer-Arch Chrome Girder Skyway (18px riveted cross-rungs)
    const skyGlow = engine.activeRampRides.some((r) => r.type === 'skyway');
    this.drawGirderRamp(
      ctx,
      engine.skywayPoints,
      skyGlow ? '#FFE4A3' : '#9BB0C9',
      '#E6F1FC',
      '#4B617D',
      7,
      { x: 2, y: 4 },
    );

    // Skyway Entry Collar at (288, 222) + animated up-right intake chevron + 3 Skyway Progress Pips
    const sPulse = 0.5 + 0.5 * Math.sin(tSec * 6.5);
    const sBob = Math.sin(tSec * 6.5) * 1.6;
    ctx.save();
    ctx.translate(engine.skywayEntryPos.x, engine.skywayEntryPos.y);
    ctx.strokeStyle = skyGlow ? '#FFE4A3' : '#72D9E6';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(0, 0, 12, Math.PI * 0.85, Math.PI * 2.15);
    ctx.stroke();
    ctx.save();
    ctx.rotate(Math.PI * 0.25);
    ctx.translate(0, -1.5 - sBob);
    ctx.strokeStyle = skyGlow
      ? '#FFE4A3'
      : `rgba(114, 217, 230, ${(0.55 + sPulse * 0.45).toFixed(2)})`;
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-4, 2.5);
    ctx.lineTo(0, -2.5);
    ctx.lineTo(4, 2.5);
    ctx.stroke();
    ctx.restore();
    ctx.restore();

    // #2 OT Busway Overhead Drop Nozzle Collar above ML/CL/NA/HA crown at (224, 38)
    const dn = engine.skywayDropNozzlePos;
    const dnBob = Math.sin(tSec * 6.0) * 1.8;
    ctx.save();
    ctx.translate(dn.x, dn.y);
    ctx.fillStyle = '#080D14';
    ctx.fillRect(-10, -6, 20, 11);
    ctx.fillStyle = '#2C343E';
    ctx.fillRect(-8.5, -4.5, 17, 8);
    ctx.fillStyle = skyGlow ? '#FFE4A3' : '#72D9E6';
    ctx.fillRect(-6, -1.5, 12, 3);
    ctx.strokeStyle = skyGlow ? '#FFE4A3' : '#72D9E6';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-4.5, 9 + dnBob);
    ctx.lineTo(0, 14 + dnBob);
    ctx.lineTo(4.5, 9 + dnBob);
    ctx.stroke();
    ctx.restore();

    for (let i = 0; i < 3; i++) {
      const lit = i < state.skywayPipCount;
      ctx.fillStyle = lit ? '#72D9E6' : '#1E2A3B';
      ctx.strokeStyle = '#C9D8EB';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(274 + i * 10, 198, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    ctx.restore();
  }

  private drawMagLockCatcher(
    ctx: CanvasRenderingContext2D,
    engine: Table5Engine,
    tSec: number,
  ): void {
    const { x, y, radius } = engine.magLockPos;
    const holding = engine.magLockHold.active;
    const flash = engine.magLockFlashMs > 0;
    const pulse = 0.5 + 0.5 * Math.sin(tSec * (holding ? 18 : 4.5));

    ctx.save();
    ctx.translate(x, y);

    // Pulsing electromagnetic cyan flux ring
    ctx.strokeStyle = holding
      ? `rgba(114, 217, 230, ${(0.68 + pulse * 0.3).toFixed(2)})`
      : `rgba(114, 217, 230, ${(0.24 + pulse * 0.16).toFixed(2)})`;
    ctx.lineWidth = holding ? 2.4 : 1.5;
    ctx.beginPath();
    ctx.arc(0, 0, radius + 4 + pulse * 3.5, 0, Math.PI * 2);
    ctx.stroke();

    // Base coil housing
    ctx.fillStyle = '#0F1824';
    ctx.strokeStyle = flash ? '#FFFFFF' : '#72D9E6';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Red/Blue polarity arcs
    ctx.lineWidth = 3.2;
    ctx.strokeStyle = '#D94B4B';
    ctx.beginPath();
    ctx.arc(0, 0, radius - 3.6, Math.PI * 0.65, Math.PI * 1.35);
    ctx.stroke();
    ctx.strokeStyle = '#4D82B8';
    ctx.beginPath();
    ctx.arc(0, 0, radius - 3.6, -Math.PI * 0.35, Math.PI * 0.35);
    ctx.stroke();

    // Baked 4-frame RTU Bus-Lock sentinel sprite
    const mgFrame = resolveTable5FrameIndex(tSec * 1000, engine.magLockFlashMs, 280);
    drawTable5SpriteFrame(ctx, 't5_01', mgFrame, 0, -1, 24, 22);

    // 3 Bus-Lock pips
    for (let i = 0; i < 3; i++) {
      const lit = i < engine.magLockCount;
      ctx.fillStyle = lit ? '#72D9E6' : '#151A20';
      ctx.strokeStyle = '#98AABF';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc((i - 1) * 9, radius + 6.5, 2.7, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    drawPixelText(ctx, 'BUS-LOCK', 0, radius + 14, '#72D9E6', 0.85, 'center');
    ctx.restore();
  }

  /** Angled yellow-black hazard-walled brushed-amber metal chute trough off mezzanine edge. */
  private drawAmberHazardDescentChute(
    ctx: CanvasRenderingContext2D,
    pts: readonly Vec2[],
    glow: boolean,
  ): void {
    if (pts.length < 2) return;
    const innerHalf = 7.2;
    const wallThick = 4.4;
    const leftIn: Vec2[] = [];
    const leftOut: Vec2[] = [];
    const rightIn: Vec2[] = [];
    const rightOut: Vec2[] = [];

    for (let i = 0; i < pts.length; i++) {
      const prev = pts[Math.max(0, i - 1)];
      const next = pts[Math.min(pts.length - 1, i + 1)];
      const dx = next.x - prev.x;
      const dy = next.y - prev.y;
      const len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len;
      const ny = dx / len;
      leftIn.push({ x: pts[i].x + nx * innerHalf, y: pts[i].y + ny * innerHalf });
      leftOut.push({
        x: pts[i].x + nx * (innerHalf + wallThick),
        y: pts[i].y + ny * (innerHalf + wallThick),
      });
      rightIn.push({ x: pts[i].x - nx * innerHalf, y: pts[i].y - ny * innerHalf });
      rightOut.push({
        x: pts[i].x - nx * (innerHalf + wallThick),
        y: pts[i].y - ny * (innerHalf + wallThick),
      });
    }

    const start = pts[0];
    const end = pts[pts.length - 1];

    // Drop shadow cast beneath chute trough
    ctx.save();
    ctx.strokeStyle = 'rgba(4, 7, 12, 0.42)';
    ctx.lineWidth = (innerHalf + wallThick) * 2 + 2;
    ctx.lineCap = 'butt';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x + 3, p.y + 5) : ctx.lineTo(p.x + 3, p.y + 5)));
    ctx.stroke();
    ctx.restore();

    // Brushed-amber metal trough floor polygon
    ctx.save();
    ctx.beginPath();
    leftIn.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    for (let i = rightIn.length - 1; i >= 0; i--) ctx.lineTo(rightIn[i].x, rightIn[i].y);
    ctx.closePath();

    const floorG = ctx.createLinearGradient(start.x, start.y, end.x, end.y);
    floorG.addColorStop(0, glow ? '#FFE49C' : '#9E6E1A');
    floorG.addColorStop(0.5, glow ? '#F5C452' : '#D49E2A');
    floorG.addColorStop(1, glow ? '#FFF2C2' : '#E8BA4C');
    ctx.fillStyle = floorG;
    ctx.fill();

    // Subtle lengthwise brushed specular sheen inside amber trough
    ctx.strokeStyle = 'rgba(255, 244, 198, 0.45)';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.stroke();
    ctx.restore();

    // Raised yellow-black hazard-striped side walls
    const drawHazardWall = (inner: Vec2[], outer: Vec2[]): void => {
      ctx.save();
      ctx.beginPath();
      inner.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      for (let i = outer.length - 1; i >= 0; i--) ctx.lineTo(outer[i].x, outer[i].y);
      ctx.closePath();

      ctx.save();
      ctx.clip();
      const allPts = [...inner, ...outer];
      const minX = Math.min(...allPts.map((p) => p.x)) - 2;
      const minY = Math.min(...allPts.map((p) => p.y)) - 2;
      const maxX = Math.max(...allPts.map((p) => p.x)) + 2;
      const maxY = Math.max(...allPts.map((p) => p.y)) + 2;
      this.fillHazardStripes(
        ctx,
        minX,
        minY,
        maxX - minX,
        maxY - minY,
        7.5,
        glow ? '#FFE082' : '#D49E2A',
        '#121820',
      );
      ctx.restore();

      // Fresh wall polygon path after fillHazardStripes so outline wraps the wall (never a stray diagonal stripe)
      ctx.beginPath();
      inner.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      for (let i = outer.length - 1; i >= 0; i--) ctx.lineTo(outer[i].x, outer[i].y);
      ctx.closePath();
      ctx.strokeStyle = '#080D14';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.restore();
    };

    drawHazardWall(leftIn, leftOut);
    drawHazardWall(rightIn, rightOut);

    // Subtle mouth lip accent line at open bottom end
    ctx.strokeStyle = '#080D14';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(leftIn[leftIn.length - 1].x, leftIn[leftIn.length - 1].y);
    ctx.lineTo(rightIn[rightIn.length - 1].x, rightIn[rightIn.length - 1].y);
    ctx.stroke();
  }

  private drawGirderRamp(
    ctx: CanvasRenderingContext2D,
    pts: readonly Vec2[],
    railColor: string,
    highlightColor: string,
    rungColor: string,
    halfWidth: number,
    shadowOffset?: { x: number; y: number },
  ): void {
    if (pts.length < 2) return;
    const leftPts: Vec2[] = [];
    const rightPts: Vec2[] = [];
    for (let i = 0; i < pts.length; i++) {
      const prev = pts[Math.max(0, i - 1)];
      const next = pts[Math.min(pts.length - 1, i + 1)];
      const dx = next.x - prev.x;
      const dy = next.y - prev.y;
      const len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len;
      const ny = dx / len;
      leftPts.push({ x: pts[i].x + nx * halfWidth, y: pts[i].y + ny * halfWidth });
      rightPts.push({ x: pts[i].x - nx * halfWidth, y: pts[i].y - ny * halfWidth });
    }

    // Subtle elevation drop shadow onto lower deck
    if (shadowOffset) {
      ctx.save();
      ctx.strokeStyle = 'rgba(4, 7, 12, 0.34)';
      ctx.lineWidth = halfWidth * 2 + 2;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      pts.forEach((p, i) =>
        i === 0
          ? ctx.moveTo(p.x + shadowOffset.x, p.y + shadowOffset.y)
          : ctx.lineTo(p.x + shadowOffset.x, p.y + shadowOffset.y),
      );
      ctx.stroke();
      ctx.restore();
    }

    // Uniform ~18px riveted cross-rungs (open see-through girder struts)
    ctx.strokeStyle = rungColor;
    ctx.lineWidth = 2;
    let accum = 0;
    for (let i = 1; i < pts.length; i++) {
      accum += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
      if (accum >= 18) {
        accum = 0;
        ctx.beginPath();
        ctx.moveTo(leftPts[i].x, leftPts[i].y);
        ctx.lineTo(rightPts[i].x, rightPts[i].y);
        ctx.stroke();
      }
    }

    const strokeRail = (rail: Vec2[]): void => {
      ctx.strokeStyle = '#070B11';
      ctx.lineWidth = 4.4;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      rail.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.stroke();

      ctx.strokeStyle = railColor;
      ctx.lineWidth = 2.2;
      ctx.stroke();

      ctx.strokeStyle = highlightColor;
      ctx.lineWidth = 0.85;
      ctx.stroke();
    };

    strokeRail(leftPts);
    strokeRail(rightPts);
  }

  private drawElevatedBalls(
    ctx: CanvasRenderingContext2D,
    engine: Table5Engine,
    state: GameState,
  ): void {
    const ridingIds = new Set(engine.activeRampRides.map((r) => r.ballId));
    const theme = state.getBallColorTheme();

    for (const inst of engine.balls) {
      if (
        engine.catchEncounter.capturedBallId !== null &&
        inst.body.id === engine.catchEncounter.capturedBallId
      ) {
        continue;
      }
      if (
        engine.forgeRoulette.capturedBallId !== null &&
        inst.body.id === engine.forgeRoulette.capturedBallId
      ) {
        continue;
      }
      if (
        engine.plcCoreLock.lockedBallId !== null &&
        inst.body.id === engine.plcCoreLock.lockedBallId
      ) {
        continue;
      }
      if (
        engine.servoCrane.grabbedBallId !== null &&
        inst.body.id === engine.servoCrane.grabbedBallId
      ) {
        continue;
      }
      if (inst.layer !== 'mezzanine' && !ridingIds.has(inst.body.id)) continue;

      this.drawScaledElevatedBall(ctx, inst, theme);
    }
  }

  private drawScaledElevatedBall(
    ctx: CanvasRenderingContext2D,
    inst: SteelBallInstance,
    theme: ReturnType<GameState['getBallColorTheme']>,
  ): void {
    const scale = inst.elevationScale || 1.14;
    const heightFrac = Math.max(0, Math.min(1, (scale - 1) / 0.14));
    const bx = inst.body.position.x;
    const by = inst.body.position.y;

    // Widening soft drop-shadow offset reflecting elevation height above Main Deck
    ctx.save();
    ctx.fillStyle = `rgba(3, 6, 10, ${(0.28 + heightFrac * 0.22).toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(
      bx + 2.5 + heightFrac * 4.5,
      by + 3.5 + heightFrac * 6.5,
      BALL_CONFIG.radius * (1 + heightFrac * 0.08),
      0,
      Math.PI * 2,
    );
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.translate(bx, by);
    ctx.scale(scale, scale);
    drawPinball(ctx, {
      x: 0,
      y: 0,
      vx: inst.body.velocity.x,
      vy: inst.body.velocity.y,
      ballRoll: inst.roll,
      theme,
      elevatedOnRamp: true,
    });
    ctx.restore();
  }

  // ---------------------------------------------------------------------------
  // LAYER 4: Forge sparks, steam puffs, floating popups & screen overlays
  // ---------------------------------------------------------------------------
  private drawSparksAndPopups(
    ctx: CanvasRenderingContext2D,
    engine: Table5Engine,
    state: GameState,
  ): void {
    for (const p of engine.sparks) {
      const alpha = Math.max(0, p.lifeMs / p.maxLifeMs);
      ctx.fillStyle = p.color;
      ctx.globalAlpha = alpha;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    for (const pop of state.popups) {
      const alpha = Math.max(0, Math.min(1, pop.lifeMs / 600));
      ctx.globalAlpha = alpha;
      drawPixelText(ctx, pop.text, pop.x, pop.y, pop.color, 1.2, 'center');
    }
    ctx.globalAlpha = 1;
  }

  private drawStatusOverlays(
    ctx: CanvasRenderingContext2D,
    engine: Table5Engine,
    state: GameState,
  ): void {
    const now = performance.now();
    const pulse = 0.5 + 0.5 * Math.sin(now * 0.012);
    const col = pulse > 0.5 ? '#F0A848' : '#72D9E6';

    let nextY = HUD_HEIGHT + 8;

    if (state.frenzyRemainingMs > 0) {
      ctx.save();
      ctx.strokeStyle = col;
      ctx.globalAlpha = 0.22 + pulse * 0.2;
      ctx.lineWidth = 4;
      ctx.strokeRect(2, HUD_HEIGHT + 2, CANVAS_WIDTH - 4, PLAYFIELD_VIEW_HEIGHT - 4);

      const clock = formatTimerClock(state.frenzyRemainingMs, 1);
      const pillX = 10;
      const pillW = 128;
      const pillH = 16;
      ctx.globalAlpha = 0.92;
      ctx.fillStyle = '#0D131C';
      ctx.fillRect(pillX, nextY, pillW, pillH);
      ctx.strokeStyle = col;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(pillX, nextY, pillW, pillH);
      ctx.globalAlpha = 1;
      drawPixelText(
        ctx,
        `2X BUS FRENZY ${clock}`,
        pillX + pillW * 0.5,
        nextY + 4,
        col,
        1,
        'center',
        '#151A20',
      );
      ctx.restore();
      nextY += 20;
    }

    if (engine.mezzanineOverdriveMs > 0) {
      ctx.save();
      const clock = formatTimerClock(engine.mezzanineOverdriveMs, 1);
      const pillX = 10;
      const pillW = 126;
      const pillH = 15;
      ctx.globalAlpha = 0.9;
      ctx.fillStyle = '#151A20';
      ctx.fillRect(pillX, nextY, pillW, pillH);
      ctx.strokeStyle = '#72D9E6';
      ctx.lineWidth = 1.4;
      ctx.strokeRect(pillX, nextY, pillW, pillH);
      ctx.globalAlpha = 1;
      drawPixelText(
        ctx,
        `HMI OVERDRIVE ${clock}`,
        pillX + pillW * 0.5,
        nextY + 3.5,
        '#72D9E6',
        0.9,
        'center',
        '#151A20',
      );
      ctx.restore();
    }
  }
}

/** Crisp circular rivet/dot helper. */
function gDot(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  color: string,
): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}
