import { CANVAS_WIDTH, HUD_HEIGHT, PLAYFIELD_VIEW_HEIGHT, WORLD_HEIGHT, WORLD_WIDTH } from '../../config/constants';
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

/** Deterministic pseudo-random helper for cached conservatory stonework/moss. */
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

    ctx.drawImage(this.getStaticBackdropCanvas(t), 0, 0);
    // Layer 0: 16-bit SNES Tactical Cyber Range playfield floor overlay (crisp, non-occluding)
    drawTable4BackdropOverlay(ctx, WORLD_WIDTH, WORLD_HEIGHT, 0.78);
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
    // Layer 4: Strictly alpha-masked lower tactical armor apron wedges
    drawTable4ApronOverlay(ctx, WORLD_WIDTH, WORLD_HEIGHT);
    this.drawSporeEffectsAndPopups(ctx, engine, state, timeSec);

    ctx.restore();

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

  private getStaticBackdropCanvas(t: typeof TABLE_THEMES.table4): HTMLCanvasElement {
    if (this.staticBackdrop) return this.staticBackdrop;

    const off = document.createElement('canvas');
    off.width = CANVAS_WIDTH;
    off.height = WORLD_HEIGHT;
    const g = off.getContext('2d');
    if (!g) return off;

    // 1. Deep mossy emerald stone base gradient
    const bg = g.createLinearGradient(0, 0, 0, WORLD_HEIGHT);
    bg.addColorStop(0, '#0A1F13');
    bg.addColorStop(0.28, '#163B25');
    bg.addColorStop(0.62, t.base);
    bg.addColorStop(1, '#091A10');
    g.fillStyle = bg;
    g.fillRect(0, 0, CANVAS_WIDTH, WORLD_HEIGHT);

    // 2. Beveled rectangular flagstone masonry courses (x=14..310, y=126..858)
    const rowH = 30;
    const tileW = 42;
    for (let row = 0; row < 25; row++) {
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

        // Natural stone tone variation
        const tone = r < 0.28 ? '#11301E' : r < 0.62 ? '#153A24' : r < 0.86 ? '#194229' : '#1E4C30';
        g.fillStyle = tone;
        g.fillRect(cx0, y, cw, h);

        // Soft top-left bevel highlight & bottom-right shadow edge
        g.fillStyle = 'rgba(140, 230, 115, 0.08)';
        g.fillRect(cx0, y, cw, 2);
        g.fillRect(cx0, y, 2, h);

        g.fillStyle = 'rgba(4, 14, 8, 0.42)';
        g.fillRect(cx0, y + h - 2, cw, 2);
        g.fillRect(cx0 + cw - 2, y, 2, h);

        // Occasional weathered crack
        if (r > 0.78) {
          g.strokeStyle = 'rgba(5, 16, 10, 0.55)';
          g.lineWidth = 1;
          g.beginPath();
          g.moveTo(cx0 + cw * 0.25, y + 2);
          g.lineTo(cx0 + cw * 0.42, y + h * 0.48);
          g.lineTo(cx0 + cw * 0.34, y + h - 3);
          g.stroke();
        }

        // Subtle moss crevice flecks along mortar joints
        if (r < 0.38 || r > 0.82) {
          g.fillStyle = r > 0.82 ? 'rgba(116, 178, 72, 0.32)' : 'rgba(72, 148, 66, 0.26)';
          g.fillRect(cx0 + 3, y - 1, Math.min(cw - 6, 8 + Math.floor(r * 7)), 3);
          g.fillRect(cx0 + Math.floor(cw * 0.6), y + h - 1, 6, 2);
        }
      }
    }

    // 3. Lower-mid concentric circular flagstone courtyard patio centered at (161, 626)
    const patX = 161;
    const patY = 626;
    g.save();
    g.fillStyle = 'rgba(6, 20, 12, 0.38)';
    g.beginPath();
    g.arc(patX, patY, 88, 0, Math.PI * 2);
    g.fill();

    // Outer stone patio slab ring
    g.fillStyle = '#1C482E';
    g.beginPath();
    g.arc(patX, patY, 85, 0, Math.PI * 2);
    g.fill();

    // Alternate wedge tones inside outer ring
    for (let i = 0; i < 8; i++) {
      const a0 = (i * Math.PI) / 4;
      const a1 = a0 + Math.PI / 4;
      g.fillStyle = i % 2 === 0 ? '#1F4F32' : '#184028';
      g.beginPath();
      g.moveTo(patX, patY);
      g.arc(patX, patY, 83, a0, a1);
      g.closePath();
      g.fill();
    }

    // Inner circular stone ring & central keystone
    g.fillStyle = '#235838';
    g.beginPath();
    g.arc(patX, patY, 44, 0, Math.PI * 2);
    g.fill();

    g.fillStyle = '#1B462D';
    g.beginPath();
    g.arc(patX, patY, 20, 0, Math.PI * 2);
    g.fill();

    // Crisp mortar rings & radial stone joints
    g.strokeStyle = '#0A1F13';
    g.lineWidth = 2.2;
    for (const r of [85, 64, 44, 20]) {
      g.beginPath();
      g.arc(patX, patY, r, 0, Math.PI * 2);
      g.stroke();
    }
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      g.beginPath();
      g.moveTo(patX + Math.cos(a) * (i % 2 === 0 ? 20 : 44), patY + Math.sin(a) * (i % 2 === 0 ? 20 : 44));
      g.lineTo(patX + Math.cos(a) * 85, patY + Math.sin(a) * 85);
      g.stroke();
    }

    // Top bevel arcs on circular patio
    g.strokeStyle = 'rgba(140, 230, 115, 0.14)';
    g.lineWidth = 1.4;
    for (const r of [83, 42]) {
      g.beginPath();
      g.arc(patX, patY, r, Math.PI * 1.1, Math.PI * 1.9);
      g.stroke();
    }

    // Patio moss accents along weathered rim
    const mossPts: Array<[number, number, number]> = [
      [-62, -58, 7],
      [68, -48, 6],
      [-74, 44, 6],
      [78, 32, 5],
      [-26, 80, 6],
      [34, 76, 5],
    ];
    for (const [mx, my, mr] of mossPts) {
      g.fillStyle = 'rgba(98, 168, 64, 0.36)';
      g.beginPath();
      g.ellipse(patX + mx, patY + my, mr, mr * 0.55, mx * 0.02, 0, Math.PI * 2);
      g.fill();
    }
    g.restore();

    // 5. Victorian stained-glass conservatory arched upper dome (y = 0..190)
    g.save();
    g.beginPath();
    g.rect(0, 0, CANVAS_WIDTH, 194);
    g.clip();

    // Sunlit pale-aqua/cream skylight glass backdrop outside the cabinet dome
    const skyGrad = g.createRadialGradient(180, 32, 24, 180, 120, 210);
    skyGrad.addColorStop(0, '#EBFCE8');
    skyGrad.addColorStop(0.45, '#9CE3D8');
    skyGrad.addColorStop(0.85, '#5EAFA8');
    skyGrad.addColorStop(1, '#2B6E68');
    g.fillStyle = skyGrad;
    g.fillRect(0, 0, CANVAS_WIDTH, 194);

    // Inner darker green-slate canopy shadow inside the playfield dome arch
    g.fillStyle = '#0F2E1D';
    g.beginPath();
    g.ellipse(180, 180, 168, 166, 0, Math.PI, 0, false);
    g.lineTo(348, 194);
    g.lineTo(12, 194);
    g.closePath();
    g.fill();

    // Translucent sunlit stained-glass wash curving around the top dome rim
    const domeRimGrad = g.createRadialGradient(180, 38, 12, 180, 160, 178);
    domeRimGrad.addColorStop(0, 'rgba(255, 246, 184, 0.34)');
    domeRimGrad.addColorStop(0.45, 'rgba(140, 230, 190, 0.14)');
    domeRimGrad.addColorStop(1, 'rgba(13, 38, 23, 0)');
    g.fillStyle = domeRimGrad;
    g.beginPath();
    g.ellipse(180, 180, 168, 166, 0, Math.PI, 0, false);
    g.lineTo(348, 194);
    g.lineTo(12, 194);
    g.closePath();
    g.fill();

    // Curved transom rings across the stained-glass spandrels (outside the inner arch)
    g.save();
    g.beginPath();
    g.rect(0, 0, CANVAS_WIDTH, 194);
    g.ellipse(180, 180, 168, 166, 0, Math.PI, 0, false);
    g.lineTo(348, 194);
    g.lineTo(12, 194);
    g.closePath();
    g.clip('evenodd');

    g.strokeStyle = '#4A381B';
    g.lineWidth = 3.2;
    for (const rScale of [1.06, 1.18, 1.32, 1.48]) {
      g.beginPath();
      g.ellipse(180, 180, 168 * rScale, 166 * rScale, 0, Math.PI, 0, false);
      g.stroke();
    }
    // Radial brass mullions
    for (let i = 0; i <= 14; i++) {
      const a = Math.PI + (Math.PI * i) / 14;
      g.strokeStyle = '#07170D';
      g.lineWidth = 5;
      g.beginPath();
      g.moveTo(180 + Math.cos(a) * 165, 180 + Math.sin(a) * 163);
      g.lineTo(180 + Math.cos(a) * 280, 180 + Math.sin(a) * 280);
      g.stroke();

      g.strokeStyle = '#8F6F30';
      g.lineWidth = 2.2;
      g.beginPath();
      g.moveTo(180 + Math.cos(a) * 165, 180 + Math.sin(a) * 163);
      g.lineTo(180 + Math.cos(a) * 280, 180 + Math.sin(a) * 280);
      g.stroke();
    }
    g.restore();

    // Soft glass highlight bands curving across upper dome glass panes
    g.strokeStyle = 'rgba(255, 255, 240, 0.28)';
    g.lineWidth = 6;
    g.beginPath();
    g.ellipse(180, 180, 190, 188, 0, Math.PI * 1.12, Math.PI * 1.32);
    g.stroke();
    g.beginPath();
    g.ellipse(180, 180, 190, 188, 0, Math.PI * 1.66, Math.PI * 1.88);
    g.stroke();
    g.restore();

    // 6. Segmented bamboo-stalk right plunger chute backdrop (x=320..348, y=196..856)
    g.save();
    g.fillStyle = '#0C2415';
    g.fillRect(320, 196, 28, 660);

    // Subtle brass vertical trim along chute inner/outer edges
    g.fillStyle = '#7D5E24';
    g.fillRect(320, 196, 2, 660);
    g.fillRect(346, 196, 2, 660);

    // Twin vertical segmented green bamboo stalks
    const drawBambooStalk = (sx: number, sw: number, seed: number): void => {
      const segH = 44;
      for (let y = 196; y < 856; y += segH) {
        const h = Math.min(segH, 856 - y);
        const shade = hash2d(sx, y + seed);
        // Bamboo culm cylinder gradient
        const grad = g.createLinearGradient(sx, y, sx + sw, y);
        grad.addColorStop(0, shade > 0.5 ? '#265E32' : '#1E4F29');
        grad.addColorStop(0.35, '#59B05C');
        grad.addColorStop(0.65, '#3D8C46');
        grad.addColorStop(1, '#163B1F');
        g.fillStyle = grad;
        g.fillRect(sx, y + 1, sw, h - 2);

        // Dark bamboo node ring
        g.fillStyle = '#091A0D';
        g.fillRect(sx - 1, y, sw + 2, 2);
        g.fillStyle = '#8FD67C';
        g.fillRect(sx - 1, y + 2, sw + 2, 1.5);

        // Occasional tiny bamboo side leaf
        if (shade > 0.68 && y > 220 && y < 780) {
          const dir = shade > 0.84 ? 1 : -1;
          g.fillStyle = '#6BC45E';
          g.strokeStyle = '#07170D';
          g.lineWidth = 1;
          g.beginPath();
          g.ellipse(sx + (dir > 0 ? sw + 2 : -2), y + 4, 4.5, 1.8, dir * -0.45, 0, Math.PI * 2);
          g.fill();
          g.stroke();
        }
      }
    };
    drawBambooStalk(324, 8, 1);
    drawBambooStalk(336, 7, 9);
    g.restore();

    // 7. Riveted mahogany-and-brass outer cabinet pilasters (x=0..14 & x=346..360)
    const drawPilaster = (px: number, pw: number): void => {
      const pGrad = g.createLinearGradient(px, 0, px + pw, 0);
      pGrad.addColorStop(0, '#362112');
      pGrad.addColorStop(0.35, '#734B26');
      pGrad.addColorStop(0.7, '#59371A');
      pGrad.addColorStop(1, '#26160B');
      g.fillStyle = pGrad;
      g.fillRect(px, 180, pw, 700);

      // Vertical brass inlay stripe
      g.fillStyle = '#C9A84C';
      g.fillRect(px + (px === 0 ? pw - 3 : 1), 180, 2, 700);

      // Top capital & periodic brass rivets
      g.fillStyle = '#C9A84C';
      g.strokeStyle = '#07170D';
      g.lineWidth = 1.2;
      g.fillRect(px, 178, pw, 8);
      g.strokeRect(px, 178, pw, 8);

      for (let ry = 230; ry < 860; ry += 76) {
        g.fillStyle = '#E8C560';
        g.beginPath();
        g.arc(px + pw * 0.5, ry, 2, 0, Math.PI * 2);
        g.fill();
        g.strokeStyle = '#07170D';
        g.lineWidth = 0.8;
        g.stroke();
      }
    };
    drawPilaster(0, 14);
    drawPilaster(346, 14);

    // Outer conservatory brass & dark-timber dome frame arch
    g.strokeStyle = '#07170D';
    g.lineWidth = 8.5;
    g.beginPath();
    g.moveTo(12, 850);
    g.lineTo(12, 180);
    g.ellipse(180, 180, 168, 166, 0, Math.PI, 0, false);
    g.lineTo(348, 864);
    g.stroke();

    g.strokeStyle = '#734B26';
    g.lineWidth = 5;
    g.stroke();

    g.strokeStyle = '#C9A84C';
    g.lineWidth = 1.8;
    g.beginPath();
    g.moveTo(14, 846);
    g.lineTo(14, 180);
    g.ellipse(180, 180, 166, 164, 0, Math.PI, 0, false);
    g.lineTo(346, 862);
    g.stroke();

    // Plunger Divider Rail (warm mahogany/brass matching cabinet pilasters)
    const divGrad = g.createLinearGradient(310, 0, 320, 0);
    divGrad.addColorStop(0, '#362112');
    divGrad.addColorStop(0.45, '#7A5128');
    divGrad.addColorStop(1, '#26160B');
    g.fillStyle = divGrad;
    g.fillRect(310, 194, 10, 680);
    g.strokeStyle = '#C9A84C';
    g.lineWidth = 1.4;
    g.strokeRect(310, 194, 10, 680);

    // 8. Lush botanical fern fronds & creeping ivy clusters in 3 corners
    const drawFernCluster = (fx: number, fy: number, baseAngle: number, scale: number): void => {
      g.save();
      g.translate(fx, fy);
      g.scale(scale, scale);
      for (const [dAng, len, shade] of [
        [-0.45, 44, '#1F6E38'],
        [-0.1, 52, '#2E8E49'],
        [0.25, 46, '#3FA857'],
        [0.62, 34, '#24733D'],
      ] as const) {
        g.save();
        g.rotate(baseAngle + dAng);
        // Stem
        g.strokeStyle = '#07170D';
        g.lineWidth = 2.6;
        g.beginPath();
        g.moveTo(0, 0);
        g.lineTo(len, 0);
        g.stroke();
        g.strokeStyle = '#6AD16E';
        g.lineWidth = 1.1;
        g.stroke();
        // Paired fern pinnae leaflets
        for (let d = 8; d < len - 2; d += 6) {
          const w = (1 - d / len) * 9 + 2.5;
          g.fillStyle = shade;
          g.strokeStyle = '#07170D';
          g.lineWidth = 0.8;
          for (const s of [-1, 1]) {
            g.beginPath();
            g.ellipse(d, s * w * 0.55, 4.2, w * 0.45, s * 0.55, 0, Math.PI * 2);
            g.fill();
            g.stroke();
          }
        }
        g.restore();
      }
      g.restore();
    };
    // Upper-left corner (above Greenhouse Mart)
    drawFernCluster(20, 186, 0.55, 0.86);
    drawFernCluster(66, 128, 1.15, 0.72);
    // Upper-right corner (above Skyway/Root exit)
    drawFernCluster(296, 118, 2.05, 0.78);
    drawFernCluster(314, 152, 2.55, 0.62);
    // Lower-left corner behind VineNode Kicker
    drawFernCluster(16, 616, -0.82, 0.68);

    // Subtle creeping ivy leaves peeking along top arch edge
    for (const [ix, iy, ia] of [
      [112, 72, 0.6],
      [252, 74, 2.4],
      [22, 232, 0.9],
      [20, 624, -0.4],
    ] as const) {
      g.save();
      g.translate(ix, iy);
      g.rotate(ia);
      g.fillStyle = '#3DA354';
      g.strokeStyle = '#07170D';
      g.lineWidth = 1;
      g.beginPath();
      g.ellipse(0, 0, 5.5, 3, 0, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      g.restore();
    }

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

    // Subtle darkened marble disc backing
    const discGrad = g.createRadialGradient(0, 0, 8, 0, 0, 96);
    discGrad.addColorStop(0, 'rgba(201, 168, 76, 0.14)');
    discGrad.addColorStop(0.6, 'rgba(15, 42, 26, 0.36)');
    discGrad.addColorStop(1, 'rgba(10, 31, 19, 0)');
    g.fillStyle = discGrad;
    g.beginPath();
    g.arc(0, 0, 96, 0, Math.PI * 2);
    g.fill();

    // Solidifying dark-emerald stone backing disc inside inner compass core (r=46)
    // so the underground Root Tunnel trench cleanly disappears beneath the compass centerpiece
    g.fillStyle = 'rgba(14, 38, 24, 0.88)';
    g.beginPath();
    g.arc(0, 0, 46, 0, Math.PI * 2);
    g.fill();

    // Concentric engraved brass rings (r = 26, 46, 70, 92)
    for (const [r, w, col] of [
      [92, 2.2, 'rgba(201, 168, 76, 0.48)'],
      [70, 1.8, 'rgba(201, 168, 76, 0.58)'],
      [46, 2.2, 'rgba(242, 201, 76, 0.62)'],
      [26, 2.0, 'rgba(242, 201, 76, 0.72)'],
    ] as const) {
      g.strokeStyle = '#07170D';
      g.lineWidth = w + 1.8;
      g.beginPath();
      g.arc(0, 0, r, 0, Math.PI * 2);
      g.stroke();

      g.strokeStyle = col;
      g.lineWidth = w;
      g.beginPath();
      g.arc(0, 0, r, 0, Math.PI * 2);
      g.stroke();
    }

    // Engraved degree tick marks between r=70..75
    g.strokeStyle = 'rgba(201, 168, 76, 0.38)';
    g.lineWidth = 1.1;
    for (let i = 0; i < 32; i++) {
      const a = (i * Math.PI * 2) / 32;
      g.beginPath();
      g.moveTo(Math.cos(a) * 67, Math.sin(a) * 67);
      g.lineTo(Math.cos(a) * (i % 4 === 0 ? 77 : 73), Math.sin(a) * (i % 4 === 0 ? 77 : 73));
      g.stroke();
    }

    // 8 Tapered Brass Compass Points (two-tone light/dark beveled halves)
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      const isCardinal = i % 2 === 0;
      const tipR = isCardinal ? 90 : 72;
      const wingW = isCardinal ? 10 : 7;
      g.save();
      g.rotate(a);

      g.fillStyle = isCardinal ? 'rgba(242, 201, 76, 0.78)' : 'rgba(218, 178, 72, 0.58)';
      g.beginPath();
      g.moveTo(22, 0);
      g.lineTo(tipR, 0);
      g.lineTo(28, -wingW);
      g.closePath();
      g.fill();

      g.fillStyle = isCardinal ? 'rgba(138, 106, 40, 0.85)' : 'rgba(112, 84, 30, 0.65)';
      g.beginPath();
      g.moveTo(22, 0);
      g.lineTo(tipR, 0);
      g.lineTo(28, wingW);
      g.closePath();
      g.fill();

      g.strokeStyle = '#07170D';
      g.lineWidth = 1.2;
      g.beginPath();
      g.moveTo(22, 0);
      g.lineTo(28, -wingW);
      g.lineTo(tipR, 0);
      g.lineTo(28, wingW);
      g.closePath();
      g.stroke();
      g.restore();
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
    // 0. Engraved Brass Sun-Compass Medallion layered ABOVE Root Tunnel path
    ctx.drawImage(this.getSunCompassCanvas(), 161 - 110, 356 - 110);

    // 1. Multi-shaft diagonal golden sunbeams gently breathing down from upper skylight
    ctx.save();
    const beamBreath = 0.82 + 0.18 * Math.sin(timeSec * 1.45);
    const shafts: Array<[number, number, number, number, number]> = [
      [108, 44, 56, 360, 0.08],
      [148, 44, 162, 420, 0.11],
      [182, 44, 236, 440, 0.09],
      [216, 44, 304, 380, 0.06],
    ];
    for (const [tx, ty, bx, by, baseA] of shafts) {
      const a = baseA * beamBreath;
      const sg = ctx.createLinearGradient(tx, ty, bx, by);
      sg.addColorStop(0, `rgba(255, 244, 178, ${(a * 1.8).toFixed(3)})`);
      sg.addColorStop(0.55, `rgba(196, 238, 134, ${a.toFixed(3)})`);
      sg.addColorStop(1, 'rgba(13, 38, 23, 0)');
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.moveTo(tx - 14, ty);
      ctx.lineTo(tx + 18, ty);
      ctx.lineTo(bx + 36, by);
      ctx.lineTo(bx - 22, by);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // 2. Center TABLE 4 EMBLEM 04 Stained-Glass Medallion at (161, 466)
    const cx = 161;
    const cy = 466;
    const radial = ctx.createRadialGradient(cx, cy, 10, cx, cy, 80);
    radial.addColorStop(0, 'rgba(140, 230, 115, 0.24)');
    radial.addColorStop(0.6, 'rgba(242, 201, 76, 0.1)');
    radial.addColorStop(1, 'rgba(13, 38, 23, 0)');
    ctx.fillStyle = radial;
    ctx.beginPath();
    ctx.arc(cx, cy, 80, 0, Math.PI * 2);
    ctx.fill();

    // Outer riveted brass bezel framing the 8-petal stained-glass Prism flower
    ctx.fillStyle = '#07170D';
    ctx.beginPath();
    ctx.arc(cx, cy, 56, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#C9A84C';
    ctx.beginPath();
    ctx.arc(cx, cy, 54, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#0E2417';
    ctx.beginPath();
    ctx.arc(cx, cy, 50.5, 0, Math.PI * 2);
    ctx.fill();

    // 8 Stained-glass Prism petals with dark leading lines & bright inner facets
    const petalColors = [
      '#E85D75',
      '#F29A4C',
      '#F2C94C',
      '#8CE673',
      '#48C26A',
      '#4FB3BF',
      '#738ADB',
      '#C473DB',
    ];
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(timeSec * 0.05);
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      ctx.save();
      ctx.rotate(a);

      // Tapered stained-glass petal body
      ctx.fillStyle = petalColors[i];
      ctx.globalAlpha = 0.72;
      ctx.beginPath();
      ctx.moveTo(14, 0);
      ctx.quadraticCurveTo(30, -11.5, 48.5, 0);
      ctx.quadraticCurveTo(30, 11.5, 14, 0);
      ctx.closePath();
      ctx.fill();

      // Inner bright glass highlight sliver
      ctx.fillStyle = '#FFFFFF';
      ctx.globalAlpha = 0.24;
      ctx.beginPath();
      ctx.moveTo(18, -1);
      ctx.quadraticCurveTo(31, -6.5, 43, -1);
      ctx.quadraticCurveTo(31, -1.5, 18, -1);
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = 1;

      // Dark leading line outline
      ctx.strokeStyle = '#07170D';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(14, 0);
      ctx.quadraticCurveTo(30, -11.5, 48.5, 0);
      ctx.quadraticCurveTo(30, 11.5, 14, 0);
      ctx.closePath();
      ctx.stroke();

      // Inner mid-rib vein
      ctx.strokeStyle = 'rgba(255, 248, 220, 0.35)';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(17, 0);
      ctx.lineTo(44, 0);
      ctx.stroke();
      ctx.restore();
    }

    // Small brass bezel rivets around outer rim
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4 + Math.PI / 8;
      ctx.fillStyle = '#FFF0B8';
      ctx.beginPath();
      ctx.arc(Math.cos(a) * 52.3, Math.sin(a) * 52.3, 1.3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Shared center-stage Pinball nestled cleanly inside the Prism flower
    drawCenterStageOrb(ctx, {
      cx,
      cy,
      radius: 17,
      theme: state.getBallColorTheme(),
      recessColor: '#0B2416',
      rimColor: '#F2C94C',
      outlineColor: '#07170D',
    });

    // Subtle table emblem inscription cleanly below the lower Framing Embrace Vine Bridge arc
    drawPixelText(ctx, 'MOCK MISSION', cx, cy + 100, 'rgba(140, 230, 115, 0.78)', 1, 'center');

    // Sim Frenzy floor glow when active
    if (state.frenzyRemainingMs > 0) {
      const fPulse = 0.14 + 0.08 * Math.sin(timeSec * 9);
      ctx.fillStyle = `rgba(242, 201, 76, ${fPulse.toFixed(2)})`;
      ctx.fillRect(14, 140, 296, 660);
      drawPixelText(
        ctx,
        `2X SIM FRENZY ${formatTimerClock(state.frenzyRemainingMs, 0)}`,
        cx,
        cy - 66,
        '#F2C94C',
        1,
        'center',
      );
    }

    // Multi-ball indicator
    if (engine.balls.length > 1) {
      drawPixelText(ctx, 'RED-CELL MULTIBALL!', cx, cy - 58, '#8CE673', 1, 'center');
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
    // 1. Dark earthen trench + bioluminescent braided sap veins + drifting golden spores
    if (pts.length >= 2) {
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      // Dark recessed earthen trench beneath stone cracks
      ctx.beginPath();
      pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.strokeStyle = 'rgba(4, 14, 10, 0.72)';
      ctx.lineWidth = 15;
      ctx.stroke();

      // Soft breathing emerald-moss underglow
      const glowA = rt.active
        ? 0.46 + 0.16 * Math.sin(timeSec * 8)
        : 0.22 + 0.08 * Math.sin(timeSec * 2.6);
      ctx.strokeStyle = `rgba(72, 194, 106, ${glowA.toFixed(2)})`;
      ctx.lineWidth = 10.5;
      ctx.stroke();

      // Static earthy woody side-roots extending subtly into neighboring flagstone joints
      for (let i = 3; i < pts.length - 3; i += 5) {
        const a = pts[i - 1];
        const b = pts[i];
        const segLen = Math.hypot(b.x - a.x, b.y - a.y) || 1;
        const tx = (b.x - a.x) / segLen;
        const ty = (b.y - a.y) / segLen;
        const nx = -ty;
        const ny = tx;
        const side = i % 10 === 3 ? 1 : -1;
        const rootLen = 11 + hash2d(i, 7) * 6;
        const midX = b.x + nx * side * rootLen * 0.55 + tx * 2.5;
        const midY = b.y + ny * side * rootLen * 0.55 + ty * 2.5;
        const endX = b.x + nx * side * rootLen + tx * 6;
        const endY = b.y + ny * side * rootLen + ty * 6;

        ctx.strokeStyle = '#07170D';
        ctx.lineWidth = 3.6;
        ctx.beginPath();
        ctx.moveTo(b.x + nx * side * 3, b.y + ny * side * 3);
        ctx.quadraticCurveTo(midX, midY, endX, endY);
        ctx.stroke();

        ctx.strokeStyle = '#5E3E24';
        ctx.lineWidth = 1.8;
        ctx.stroke();

        ctx.fillStyle = '#6BD66B';
        ctx.beginPath();
        ctx.arc(endX, endY, 1.5, 0, Math.PI * 2);
        ctx.fill();
      }

      // Helper for smooth braided sinusoidal sap vein (zero jagged flicker)
      const drawBraidedSapVein = (
        phaseOffset: number,
        amp: number,
        width: number,
        color: string,
        freq = 0.55,
      ): void => {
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
          const off = Math.sin(i * freq + phaseOffset - timeSec * (rt.active ? 5.2 : 1.4)) * amp * env;
          ctx.lineTo(p.x + nx * off, p.y + ny * off);
        }
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.stroke();
      };

      // Bioluminescent emerald braided vein
      drawBraidedSapVein(Math.PI, 3.0, rt.active ? 3.8 : 2.6, rt.active ? '#8CE673' : '#6BE07C');
      // Warm amber-gold braided vein + bright sunlit core highlight
      drawBraidedSapVein(0, 3.2, rt.active ? 3.2 : 2.2, rt.active ? '#F2C94C' : '#E6B83A');
      drawBraidedSapVein(0, 3.2, rt.active ? 1.4 : 1.0, rt.active ? '#FFF6B8' : '#FFF0A8');

      // Continuous drifting golden spore motes gliding from entry -> exit
      const sporeCount = rt.active ? 11 : 7;
      const sporeSpeed = rt.active ? 0.68 : 0.19;
      for (let i = 0; i < sporeCount; i++) {
        const u = (timeSec * sporeSpeed + i / sporeCount) % 1;
        const fIdx = u * (pts.length - 1);
        const i0 = Math.floor(fIdx);
        const i1 = Math.min(pts.length - 1, i0 + 1);
        const frac = fIdx - i0;
        const px = pts[i0].x + (pts[i1].x - pts[i0].x) * frac;
        const py = pts[i0].y + (pts[i1].y - pts[i0].y) * frac;
        const dx = pts[i1].x - pts[i0].x;
        const dy = pts[i1].y - pts[i0].y;
        const len = Math.hypot(dx, dy) || 1;
        const nx = -dy / len;
        const ny = dx / len;
        const sway = Math.sin(u * Math.PI * 4 + i * 1.9 + timeSec * 2.1) * 3.8;
        const env = Math.sin(u * Math.PI);
        const sx = px + nx * sway;
        const sy = py + ny * sway;

        ctx.fillStyle = `rgba(242, 201, 76, ${((rt.active ? 0.42 : 0.25) * env).toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(sx, sy, rt.active ? 4.0 : 3.1, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = `rgba(255, 246, 184, ${((rt.active ? 0.96 : 0.72) * env).toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(sx, sy, rt.active ? 1.8 : 1.4, 0, Math.PI * 2);
        ctx.fill();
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
    // 2. Mossy Hollow Tree-Log Entrance at rootTunnelEntryPos
    const entryFlash = Math.max(0, Math.min(1, rt.entryFlashMs / 240));
    const entryPulse = 0.45 + 0.35 * Math.sin(timeSec * 4.5);
    ctx.save();
    ctx.translate(entry.x, entry.y);

    // Outer ambient emerald / sunlit amber-gold ring
    ctx.strokeStyle =
      entryFlash > 0.1 || rt.active
        ? `rgba(255, 246, 184, ${(0.58 + entryFlash * 0.38).toFixed(2)})`
        : `rgba(140, 230, 115, ${(0.34 + entryPulse * 0.34).toFixed(2)})`;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(0, 0, entry.radius + 3.4, 0, Math.PI * 2);
    ctx.stroke();

    // Woody root spurs anchored into soil
    ctx.fillStyle = '#4A311D';
    ctx.strokeStyle = '#07170D';
    ctx.lineWidth = 1.2;
    for (const ang of [1.2, 2.3, 3.6, 5.2]) {
      ctx.save();
      ctx.rotate(ang);
      ctx.beginPath();
      ctx.ellipse(entry.radius + 1, 0, 5.2, 2.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Bark hollow-log cylinder body
    ctx.fillStyle = '#5E3E24';
    ctx.strokeStyle = '#07170D';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, 0, entry.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Inner cut wood ring highlight
    ctx.strokeStyle = '#8F633C';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, entry.radius - 2.3, 0, Math.PI * 2);
    ctx.stroke();

    // Mossy green crown hugging upper log lip
    ctx.fillStyle = '#48C26A';
    ctx.beginPath();
    ctx.arc(-5, -entry.radius + 3, 4.5, 0, Math.PI * 2);
    ctx.arc(2, -entry.radius + 2, 5.2, 0, Math.PI * 2);
    ctx.arc(8, -entry.radius + 4, 3.8, 0, Math.PI * 2);
    ctx.fill();

    // Deep underground warm emerald-amber lit burrow pit
    const pitG = ctx.createRadialGradient(0, 0, 1, 0, 0, entry.radius - 4);
    pitG.addColorStop(0, entryFlash > 0.2 ? '#FFF6B8' : '#2C4A22');
    pitG.addColorStop(1, '#040E09');
    ctx.fillStyle = pitG;
    ctx.beginPath();
    ctx.arc(0, 0, entry.radius - 4.2, 0, Math.PI * 2);
    ctx.fill();

    // Subtle up-right chevron pointing into root burrow
    ctx.strokeStyle = entryFlash > 0.1 ? '#FFF6B8' : '#F2C94C';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-3.5, 2.5);
    ctx.lineTo(1.5, -2.5);
    ctx.lineTo(-2.5, -2.5);
    ctx.moveTo(1.5, -2.5);
    ctx.lineTo(1.5, 1.5);
    ctx.stroke();

    drawPixelText(ctx, 'FIBER', 0, entry.radius + 7, entryFlash > 0.1 ? '#FFF6B8' : '#8CE673', 1, 'center');
    ctx.restore();

    // 3. Tangled Sprouting Woody Root Exit at rootTunnelExitPos
    const exitFlash = Math.max(0, Math.min(1, rt.exitFlashMs / 260));
    const exitPulse = 0.4 + 0.35 * Math.sin(timeSec * 4.2 + 1.4);
    ctx.save();
    ctx.translate(exit.x, exit.y);

    // Tangled woody roots fanning outward from exit burrow
    ctx.strokeStyle = '#07170D';
    ctx.lineWidth = 4.2;
    for (const [rx, ry] of [
      [-16, 10],
      [-18, -4],
      [16, 10],
      [18, -2],
      [-6, 18],
      [8, 17],
    ] as const) {
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(rx * 0.45, ry * 0.7, rx, ry);
      ctx.stroke();
    }
    ctx.strokeStyle = '#6B4828';
    ctx.lineWidth = 2;
    for (const [rx, ry] of [
      [-16, 10],
      [-18, -4],
      [16, 10],
      [18, -2],
      [-6, 18],
      [8, 17],
    ] as const) {
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(rx * 0.45, ry * 0.7, rx, ry);
      ctx.stroke();
    }

    ctx.strokeStyle =
      exitFlash > 0.1
        ? `rgba(255, 246, 184, ${(0.58 + exitFlash * 0.4).toFixed(2)})`
        : `rgba(242, 201, 76, ${(0.34 + exitPulse * 0.32).toFixed(2)})`;
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.arc(0, 0, exit.radius + 3, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#11301D';
    ctx.strokeStyle = '#C9A84C';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(0, 0, exit.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = exitFlash > 0.2 ? '#F2C94C' : '#05120A';
    ctx.beginPath();
    ctx.arc(0, 0, exit.radius - 4, 0, Math.PI * 2);
    ctx.fill();

    // Bright sprouting twin leaves emerging from the root hole
    ctx.fillStyle = exitFlash > 0.15 ? '#FFF6B8' : '#8CE673';
    ctx.strokeStyle = '#07170D';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.ellipse(-5, -2.5, 4.8, 2.5, -0.55, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(4.8, -1.5, 4.5, 2.4, 0.45, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Ejection direction chevron (down-left toward BloomCap Spore Bumpers)
    ctx.strokeStyle = `rgba(242, 201, 76, ${(0.52 + exitPulse * 0.4).toFixed(2)})`;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-9, 8);
    ctx.lineTo(-15, 13);
    ctx.moveTo(-14.2, 8.2);
    ctx.lineTo(-15, 13);
    ctx.lineTo(-10.2, 12.6);
    ctx.stroke();
    ctx.restore();

    // 4. Traveling warm golden-emerald sap/pollen orb while ball rides underground
    if (rt.active) {
      if (pts.length >= 2) {
        const count = 5;
        for (let i = 1; i <= count; i++) {
          const tp = Math.max(0, rt.progress - i * 0.05);
          const idx = Math.min(pts.length - 1, Math.floor(tp * (pts.length - 1)));
          const pt = pts[idx];
          const alpha = (1 - i / (count + 1)) * 0.78;
          ctx.fillStyle =
            i % 2 === 0
              ? `rgba(242, 201, 76, ${alpha.toFixed(2)})`
              : `rgba(140, 230, 115, ${alpha.toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, Math.max(2, 6.4 - i * 1.0), 0, Math.PI * 2);
          ctx.fill();
        }
      }

      ctx.fillStyle = 'rgba(140, 230, 115, 0.34)';
      ctx.beginPath();
      ctx.arc(rt.orbX, rt.orbY, 13.5 + Math.sin(timeSec * 20) * 1.6, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = 'rgba(242, 201, 76, 0.72)';
      ctx.beginPath();
      ctx.arc(rt.orbX, rt.orbY, 8.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#FFF6B8';
      ctx.strokeStyle = '#07170D';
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
    // 1. Arched amber-gold sunburst skylight crown at (180, 44) with riveted brass bezel
    const sunPulse = 0.65 + 0.35 * Math.sin(timeSec * 3.8);
    ctx.save();
    const glow = ctx.createRadialGradient(180, 44, 6, 180, 44, 46);
    glow.addColorStop(0, `rgba(255, 242, 166, ${(0.58 * sunPulse).toFixed(2)})`);
    glow.addColorStop(0.55, 'rgba(242, 201, 76, 0.22)');
    glow.addColorStop(1, 'rgba(13, 38, 23, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(180, 44, 46, 0, Math.PI * 2);
    ctx.fill();

    // Sunburst semi-disc crown behind L-E-A-F
    ctx.fillStyle = '#07170D';
    ctx.beginPath();
    ctx.arc(180, 44, 24, 0, Math.PI, true);
    ctx.closePath();
    ctx.fill();

    const sunGrad = ctx.createRadialGradient(180, 44, 3, 180, 44, 22);
    sunGrad.addColorStop(0, engine.sunbeamLaunch.active ? '#FFFFFF' : '#FFF6B8');
    sunGrad.addColorStop(0.6, '#F2C94C');
    sunGrad.addColorStop(1, '#C98F28');
    ctx.fillStyle = sunGrad;
    ctx.beginPath();
    ctx.arc(180, 44, 21.5, 0, Math.PI, true);
    ctx.closePath();
    ctx.fill();

    // Carved sunburst rays
    ctx.strokeStyle = 'rgba(138, 92, 24, 0.52)';
    ctx.lineWidth = 1.2;
    for (let i = 1; i <= 5; i++) {
      const a = Math.PI + (Math.PI * i) / 6;
      ctx.beginPath();
      ctx.moveTo(180 + Math.cos(a) * 6, 44 + Math.sin(a) * 6);
      ctx.lineTo(180 + Math.cos(a) * 21, 44 + Math.sin(a) * 21);
      ctx.stroke();
    }

    // Riveted brass bezel rim
    ctx.strokeStyle = '#C9A84C';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(180, 44, 22, 0, Math.PI, true);
    ctx.closePath();
    ctx.stroke();
    ctx.restore();

    // 2. Canopy Vine Garland arching along r=128 across 232°..296° connecting outer divider tips
    const crownCx = 180;
    const crownCy = 180;
    const garlandStart = (232 * Math.PI) / 180;
    const garlandEnd = (296 * Math.PI) / 180;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(crownCx, crownCy, 128, garlandStart, garlandEnd);
    ctx.strokeStyle = '#07170D';
    ctx.lineWidth = 4.6;
    ctx.stroke();
    ctx.strokeStyle = '#2B7D3E';
    ctx.lineWidth = 2.6;
    ctx.stroke();
    ctx.strokeStyle = '#6AD16E';
    ctx.lineWidth = 1.0;
    ctx.stroke();

    // Small alternating pixel leaves along garland
    for (let i = 0; i < 9; i++) {
      const a = garlandStart + ((garlandEnd - garlandStart) * (i + 0.5)) / 9;
      const side = i % 2 === 0 ? 1 : -1;
      const lx = crownCx + Math.cos(a) * (128 + side * 3.5);
      const ly = crownCy + Math.sin(a) * (128 + side * 3.5);
      ctx.save();
      ctx.translate(lx, ly);
      ctx.rotate(a + Math.PI * 0.5 + side * 0.55);
      ctx.fillStyle = side > 0 ? '#6AD16E' : '#48C26A';
      ctx.strokeStyle = '#07170D';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.ellipse(0, 0, 3.6, 1.9, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();

    // 3. 5 Sprouting Mossy Vine-Post Dividers
    for (const d of engine.topLaneDividers) {
      ctx.save();
      ctx.lineCap = 'round';

      // Sculpted woody-moss stalk
      ctx.beginPath();
      ctx.moveTo(d.a.x, d.a.y);
      ctx.lineTo(d.b.x, d.b.y);
      ctx.strokeStyle = '#07170D';
      ctx.lineWidth = 7.6;
      ctx.stroke();
      ctx.strokeStyle = '#5E3E24';
      ctx.lineWidth = 4.6;
      ctx.stroke();

      // Twisted emerald vine highlight weaving along stalk
      const dx = d.b.x - d.a.x;
      const dy = d.b.y - d.a.y;
      const len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len;
      const ny = dx / len;
      ctx.strokeStyle = '#48C26A';
      ctx.lineWidth = 1.9;
      ctx.beginPath();
      ctx.moveTo(d.a.x, d.a.y);
      ctx.quadraticCurveTo(
        (d.a.x + d.b.x) * 0.5 + nx * 2.2,
        (d.a.y + d.b.y) * 0.5 + ny * 2.2,
        d.b.x,
        d.b.y,
      );
      ctx.stroke();

      // Rounded mossy bud cap on outer (a) tip
      ctx.fillStyle = '#48C26A';
      ctx.strokeStyle = '#07170D';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(d.a.x, d.a.y, 3.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#8CE673';
      ctx.beginPath();
      ctx.arc(d.a.x - 1, d.a.y - 1, 1.5, 0, Math.PI * 2);
      ctx.fill();

      // Pointed twin-leaf emerald sprout finial on inner (b) tip facing BloomCap bumpers
      const tipAng = Math.atan2(dy, dx);
      ctx.save();
      ctx.translate(d.b.x, d.b.y);
      ctx.rotate(tipAng);
      for (const side of [-1, 1] as const) {
        ctx.fillStyle = side > 0 ? '#6AD16E' : '#48C26A';
        ctx.strokeStyle = '#07170D';
        ctx.lineWidth = 1.0;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(4.5, side * 5.2, 8.2, side * 2.2);
        ctx.quadraticCurveTo(4.2, side * 0.4, 0, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
      ctx.restore();
    }

    // 4. 4 Pointed Botanical Emerald Leaf Emblems (L-E-A-F) oriented radially with upright letters
    for (const lane of engine.topLanes) {
      const isSkill = engine.skillShotActive && lane.index === engine.skillShotLane;
      const blink = isSkill && Math.floor(timeSec * 6) % 2 === 0;
      const lit = lane.lit || lane.flashMs > 0;

      ctx.save();
      ctx.translate(lane.x, lane.y);

      // Radiant pollen tick rays during skill-shot blink
      if (blink) {
        ctx.strokeStyle = '#FFF6B8';
        ctx.lineWidth = 1.4;
        for (let r = 0; r < 6; r++) {
          const ra = (r * Math.PI) / 3 + timeSec * 4;
          ctx.beginPath();
          ctx.moveTo(Math.cos(ra) * 11, Math.sin(ra) * 11);
          ctx.lineTo(Math.cos(ra) * 14.5, Math.sin(ra) * 14.5);
          ctx.stroke();
        }
      }

      // Oriented leaf shape (local -y points radially outward along arch)
      ctx.save();
      ctx.rotate(lane.angleRad);

      // Tiny curved stem base
      ctx.strokeStyle = '#07170D';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(0, 8.5);
      ctx.quadraticCurveTo(1.2, 11.2, 0.5, 13.0);
      ctx.stroke();
      ctx.strokeStyle = '#5E3E24';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      // Pointed botanical leaf fill gradient
      const leafG = ctx.createLinearGradient(0, -12, 0, 10);
      if (blink) {
        leafG.addColorStop(0, '#FFFFFF');
        leafG.addColorStop(0.5, '#F2C94C');
        leafG.addColorStop(1, '#B8841E');
      } else if (lit) {
        leafG.addColorStop(0, '#EBFFD6');
        leafG.addColorStop(0.5, '#68EB88');
        leafG.addColorStop(1, '#269447');
      } else {
        leafG.addColorStop(0, '#2D6E42');
        leafG.addColorStop(0.55, '#133A22');
        leafG.addColorStop(1, '#091E12');
      }

      ctx.fillStyle = leafG;
      ctx.strokeStyle = '#07170D';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(0, -12.0);
      ctx.bezierCurveTo(9.8, -5.5, 9.6, 5.8, 0, 9.5);
      ctx.bezierCurveTo(-9.6, 5.8, -9.8, -5.5, 0, -12.0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Subtle center mid-rib & lateral leaf veins
      ctx.strokeStyle = blink
        ? 'rgba(255, 250, 214, 0.72)'
        : lit
          ? 'rgba(235, 255, 214, 0.58)'
          : 'rgba(140, 230, 115, 0.28)';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(0, -10);
      ctx.lineTo(0, 7.8);
      ctx.moveTo(0, -3.5);
      ctx.lineTo(-4.8, -6.2);
      ctx.moveTo(0, -3.5);
      ctx.lineTo(4.8, -6.2);
      ctx.moveTo(0, 2.2);
      ctx.lineTo(-5.0, -0.4);
      ctx.moveTo(0, 2.2);
      ctx.lineTo(5.0, -0.4);
      ctx.stroke();

      // Golden pollen sparkle dots flanking tip when lit
      if (lit && !blink) {
        ctx.fillStyle = '#FFF6B8';
        ctx.fillRect(-4.6, -12.5, 1.8, 1.8);
        ctx.fillRect(2.8, -12.5, 1.8, 1.8);
      }
      ctx.restore();

      // Crisp upright (unrotated) pixel letter
      drawPixelText(
        ctx,
        lane.label,
        0,
        -3,
        blink || lit ? '#07170D' : '#D4EDD9',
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
    // 1. Live One-Way Spring-Hinged Leaf Shooter Gate at (315, 194) -> (348, 146)
    const openAngle = -engine.plungerGateAnim * 0.72;
    ctx.save();
    ctx.translate(315, 194);
    ctx.rotate(openAngle);
    ctx.strokeStyle = '#07170D';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(33, -48);
    ctx.stroke();
    ctx.strokeStyle = engine.plungerGateOpen ? '#8CE673' : '#F2C94C';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(33, -48);
    ctx.stroke();
    // Brass & emerald leaf finial at hinge
    ctx.fillStyle = '#C9A84C';
    ctx.strokeStyle = '#07170D';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(0, 0, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#48C26A';
    ctx.beginPath();
    ctx.arc(0, 0, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 2. Warm mahogany/brass moss-draped inlane guide rails & brass dividers
    const drawRail = (pts: ReadonlyArray<[number, number]>): void => {
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
      ctx.strokeStyle = '#07170D';
      ctx.lineWidth = 8;
      ctx.stroke();

      ctx.strokeStyle = '#754B24';
      ctx.lineWidth = 5;
      ctx.stroke();

      ctx.strokeStyle = '#D9B150';
      ctx.lineWidth = 1.8;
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

    // Brass post caps on top of lane dividers
    for (const [px, py] of [
      [40, 629],
      [282, 629],
    ] as const) {
      ctx.fillStyle = '#F2C94C';
      ctx.strokeStyle = '#07170D';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(px, py, 4.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Small moss cushions draping the inlane rails
    for (const [mx, my] of [
      [42, 712],
      [64, 769],
      [280, 698],
      [258, 769],
    ] as const) {
      ctx.fillStyle = '#4CA652';
      ctx.beginPath();
      ctx.ellipse(mx, my, 5.5, 2.8, mx < 161 ? 0.45 : -0.45, 0, Math.PI * 2);
      ctx.fill();
    }

    // 3. Lower conservatory mahogany-emerald wood aprons with inset antique-brass bevel
    const drawApron = (
      pts: ReadonlyArray<[number, number]>,
      rimStart: [number, number],
      rimEnd: [number, number],
      insetStart: [number, number],
      insetMid: [number, number],
      insetEnd: [number, number],
    ): void => {
      const aGrad = ctx.createLinearGradient(rimStart[0], rimStart[1], rimEnd[0], 880);
      aGrad.addColorStop(0, '#15281C');
      aGrad.addColorStop(1, '#09150E');
      ctx.fillStyle = aGrad;
      ctx.beginPath();
      pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
      ctx.closePath();
      ctx.fill();

      // Subtle inset antique-brass paneling bevel line
      ctx.strokeStyle = '#8E6E30';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(insetStart[0], insetStart[1]);
      ctx.lineTo(insetMid[0], insetMid[1]);
      ctx.lineTo(insetEnd[0], insetEnd[1]);
      ctx.stroke();

      // Outer bevelled brass apron rail
      ctx.strokeStyle = '#07170D';
      ctx.lineWidth = 6.5;
      ctx.beginPath();
      ctx.moveTo(rimStart[0], rimStart[1]);
      ctx.lineTo(rimEnd[0], rimEnd[1]);
      ctx.stroke();

      ctx.strokeStyle = '#C9A84C';
      ctx.lineWidth = 3;
      ctx.stroke();

      ctx.strokeStyle = '#FFF0B8';
      ctx.lineWidth = 1;
      ctx.stroke();
    };
    drawApron(
      [
        [12, 794],
        [118, 856],
        [118, 880],
        [12, 880],
      ],
      [12, 794],
      [118, 856],
      [19, 811],
      [110, 863],
      [110, 876],
    );
    drawApron(
      [
        [310, 794],
        [204, 856],
        [204, 880],
        [310, 880],
      ],
      [310, 794],
      [204, 856],
      [303, 811],
      [212, 863],
      [212, 876],
    );
    ctx.restore();
  }

  private drawGreenhouseMartAndCanopyHollow(
    ctx: CanvasRenderingContext2D,
    engine: Table4Engine,
    timeSec: number,
  ): void {
    // 1. Arched Victorian Glass-and-Brass Gazebo Greenhouse Mart
    const mx = engine.greenhouseMartPos.x;
    const my = engine.greenhouseMartPos.y;
    const mr = engine.greenhouseMartPos.radius;
    const martFlash = engine.martFlashMs > 0;
    const martUnlocked = engine.martUnlocked;
    const martOpen = martUnlocked && engine.martDoorHits >= 2;
    const martOnCd = !martUnlocked && engine.martPostExitCooldownMs > 0;
    ctx.save();
    ctx.translate(mx, my);

    // Subtle ground drop shadow
    ctx.fillStyle = 'rgba(4, 14, 8, 0.45)';
    ctx.beginPath();
    ctx.ellipse(0, 6, mr + 4, mr * 0.72, 0, 0, Math.PI * 2);
    ctx.fill();

    // Warm interior amber lantern glow base
    const lanternPulse = martUnlocked ? 0.7 + 0.3 * Math.sin(timeSec * 5.2) : 0.25;
    const baseG = ctx.createRadialGradient(0, 3, 2, 0, 0, mr + 2);
    baseG.addColorStop(
      0,
      martFlash
        ? '#FFFFFF'
        : martUnlocked
          ? `rgba(255, 224, 130, ${(0.95 * lanternPulse).toFixed(2)})`
          : 'rgba(110, 140, 120, 0.4)',
    );
    baseG.addColorStop(0.55, martOpen ? '#D99E2B' : martUnlocked ? '#9C732C' : '#2E4536');
    baseG.addColorStop(1, '#1E3D29');
    ctx.fillStyle = baseG;
    ctx.strokeStyle = '#07170D';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(0, 0, mr + 1.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Glowing front-facing entry arc indicator when unlocked (down-right doorway cone)
    if (martUnlocked) {
      ctx.save();
      ctx.strokeStyle = martOpen ? '#FFF0A6' : `rgba(242, 201, 76, ${(0.55 + 0.45 * Math.sin(timeSec * 7.5)).toFixed(2)})`;
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, 0, mr + 4.5, 0.45, 1.85);
      ctx.stroke();
      ctx.restore();
    }

    // Brass gazebo ring & glowing arched storefront windows
    ctx.fillStyle = '#5B3D1F';
    ctx.beginPath();
    ctx.arc(0, 6, mr - 2, 0.15, Math.PI - 0.15);
    ctx.fill();

    // Warm cozy amber interior lantern panes below roof rim (visible & bright)
    for (const [lx, ly] of [
      [-8, 6.5],
      [0, 8],
      [8, 6.5],
    ] as const) {
      ctx.fillStyle = martFlash ? 'rgba(255, 255, 255, 0.55)' : 'rgba(242, 201, 76, 0.32)';
      ctx.beginPath();
      ctx.arc(lx, ly, 4.6, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = martFlash ? '#FFFFFF' : '#F2C94C';
      ctx.strokeStyle = '#5B3D1F';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.roundRect(lx - 2.3, ly - 3.6, 4.6, 6.8, [2.2, 2.2, 0.8, 0.8]);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#FFF0A6';
      ctx.fillRect(lx - 1.1, ly - 2.2, 2.2, 3.6);
    }

    // Curved mint-green Victorian glass conservatory roof dome
    const roofG = ctx.createLinearGradient(0, -mr - 3, 0, 1);
    roofG.addColorStop(0, martFlash ? '#FFFFFF' : '#B5F0D2');
    roofG.addColorStop(0.55, '#5BB88E');
    roofG.addColorStop(1, '#266E4C');
    ctx.fillStyle = roofG;
    ctx.strokeStyle = '#07170D';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(0, 0, mr + 1.5, Math.PI, 0, false);
    ctx.quadraticCurveTo(0, 4, -(mr + 1.5), 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Curved brass roof ribs & crown finial
    ctx.strokeStyle = martOpen ? '#FFF0B8' : '#C9A84C';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(0, -mr - 1.5);
    ctx.lineTo(0, 2);
    ctx.ellipse(0, 1, mr * 0.55, mr + 2, 0, Math.PI, 0, false);
    ctx.stroke();

    ctx.fillStyle = '#F2C94C';
    ctx.beginPath();
    ctx.arc(0, -mr - 2, 2.5, 0, Math.PI * 2);
    ctx.fill();

    // Tiny potted greens flanking gazebo base
    for (const px of [-mr - 1, mr + 1]) {
      ctx.fillStyle = '#8C522E';
      ctx.fillRect(px - 2.5, 8, 5, 4);
      ctx.fillStyle = '#48C26A';
      ctx.beginPath();
      ctx.arc(px, 6.5, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }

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
      martOnCd ? '#95B5A2' : !martUnlocked ? '#6E9980' : martOpen ? '#F2C94C' : '#8CE673',
      1,
      'center',
    );

    // 3 Glass Door Lock Pips below
    for (let i = 0; i < 3; i++) {
      const px = (i - 1) * 9;
      const py = mr + 7.5;
      const lit = martUnlocked && i < engine.martDoorHits;
      ctx.fillStyle = lit ? '#F2C94C' : '#102F1C';
      ctx.strokeStyle = lit ? '#FFF6B8' : martUnlocked ? '#6EBF86' : '#264F34';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(px, py, 3.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();

    // 2. Table4Boss Pitcher-Plant Canopy Hollow with Baked 4-Frame Sprite
    const hx = engine.canopyHollowPos.x;
    const hy = engine.canopyHollowPos.y;
    const hr = engine.canopyHollowPos.radius;
    const hollowFlash = engine.hollowFlashMs > 0;
    const nearBoss = engine.hollowHits === 4;
    ctx.save();
    ctx.translate(hx, hy);

    // Pulsing outer canopy ring
    const ringPulse = nearBoss ? 0.65 + 0.35 * Math.sin(timeSec * 8) : 0.35 + 0.15 * Math.sin(timeSec * 3);
    ctx.strokeStyle = nearBoss
      ? `rgba(232, 93, 117, ${ringPulse.toFixed(2)})`
      : `rgba(140, 230, 115, ${ringPulse.toFixed(2)})`;
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.arc(0, 0, hr + 5.5, 0, Math.PI * 2);
    ctx.stroke();

    // Tangled woody vine cradle wrapping pitcher mouth
    ctx.strokeStyle = '#5E3D20';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.arc(0, 2, hr + 2, 0.3, Math.PI - 0.3);
    ctx.stroke();

    // Deep hollow chartreuse/gold pitcher pit
    const pitGrad = ctx.createRadialGradient(0, 0, 2, 0, 0, hr + 1.5);
    pitGrad.addColorStop(0, '#040D07');
    pitGrad.addColorStop(0.65, hollowFlash ? '#8CE673' : '#163B20');
    pitGrad.addColorStop(1, '#9EBA3B');
    ctx.fillStyle = pitGrad;
    ctx.strokeStyle = '#07170D';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, 0, hr + 1.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Baked 4-frame Table4Boss sprite (chomps on hollowFlashMs > 0 or near-boss pulse)
    const vicFrame = resolveTable4FrameIndex(
      engine.elapsedMs,
      engine.hollowFlashMs,
      nearBoss ? 220 : 420,
      nearBoss && Math.floor(timeSec * 4) % 2 === 0,
    );
    drawTable4SpriteFrame(ctx, 'dropC', vicFrame, 0, -1, 0.72);

    // 5 Crimson-Gold Diamond Boss Pips + BOSS!/HOLLOW label shifted upper-left cleanly above PondActor Pond rim (y=244)
    for (let i = 0; i < 5; i++) {
      const px = -38 + i * 7.2;
      const py = 18.5;
      const lit = i < engine.hollowHits;
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = lit ? (nearBoss ? '#E85D75' : '#F2C94C') : '#102F1C';
      ctx.strokeStyle = lit ? '#FFF6B8' : '#2E7346';
      ctx.lineWidth = 1.1;
      ctx.fillRect(-2.3, -2.3, 4.6, 4.6);
      ctx.strokeRect(-2.3, -2.3, 4.6, 4.6);
      ctx.restore();
    }
    drawPixelText(
      ctx,
      nearBoss ? 'BOSS!' : 'OPFOR',
      -23.6,
      24.5,
      nearBoss ? '#E85D75' : '#8CE673',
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

    // 1. Stage 2 Rotating 4-Frame Baked Leaf Stone Crystals
    if (gp.stage === 2) {
      const stoneFrame = resolveTable4FrameIndex(engine.elapsedMs, 0, 210, false, 'spin4');
      for (const stone of gp.leafStones) {
        const sFlash = Math.max(0, Math.min(1, stone.flashMs / 240));
        ctx.save();
        ctx.translate(stone.x, stone.y);

        if (stone.collected) {
          ctx.fillStyle = '#091E12';
          ctx.strokeStyle = sFlash > 0.1 ? '#FFF6B8' : 'rgba(72, 194, 106, 0.42)';
          ctx.lineWidth = sFlash > 0.1 ? 2.2 : 1.4;
          ctx.beginPath();
          ctx.arc(0, 0, 7.5 + sFlash * 6, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        } else {
          // Pulsing beacon ring
          const beacon = 0.4 + 0.4 * Math.sin(timeSec * 6.5 + stone.id * 1.9);
          ctx.strokeStyle = `rgba(140, 230, 115, ${beacon.toFixed(2)})`;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(0, 0, 13 + Math.sin(timeSec * 4 + stone.id) * 1.8, 0, Math.PI * 2);
          ctx.stroke();

          // Ground shadow ellipse
          ctx.fillStyle = 'rgba(4, 14, 8, 0.5)';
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

    // 2. Riveted Brass Base + Soil Bed + Glass Bell-Jar Growth Pedestal Terrarium
    // (Tucked right-wall layout at (304, 386, r=11.5) clips strictly to x <= 310)
    const isTuckedRight = pos.x >= 285;
    ctx.save();
    if (isTuckedRight) {
      ctx.beginPath();
      ctx.rect(0, 0, 310, WORLD_HEIGHT);
      ctx.clip();
    }
    ctx.translate(pos.x, pos.y);

    if (evoFlash > 0.05) {
      ctx.strokeStyle = `rgba(255, 246, 184, ${evoFlash.toFixed(2)})`;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(0, 0, pos.radius + 4 + (1 - evoFlash) * 14, 0, Math.PI * 2);
      ctx.stroke();
    } else if (gp.stage === 2) {
      const auraPulse = 0.45 + 0.35 * Math.sin(timeSec * 5.5);
      ctx.strokeStyle = `rgba(140, 230, 115, ${auraPulse.toFixed(2)})`;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(0, 0, pos.radius + 3.2, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Outer dark outline & riveted brass base collar
    ctx.fillStyle = '#07170D';
    ctx.beginPath();
    ctx.arc(0, 0, pos.radius + 2.6, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = hitFlash > 0.2 ? '#FFF6B8' : '#C9A84C';
    ctx.beginPath();
    ctx.arc(0, 0, pos.radius + 1.4, 0, Math.PI * 2);
    ctx.fill();

    // Base rivets
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      ctx.fillStyle = '#FFF0B8';
      ctx.beginPath();
      ctx.arc(Math.cos(a) * (pos.radius + 0.4), Math.sin(a) * (pos.radius + 0.4), 0.9, 0, Math.PI * 2);
      ctx.fill();
    }

    // Inner glass bell-jar conservatory bed
    const domeGrad = ctx.createRadialGradient(-3, -5, 1.5, 0, 0, pos.radius);
    domeGrad.addColorStop(0, hitFlash > 0.2 ? '#EBFFD6' : '#2E7354');
    domeGrad.addColorStop(0.65, '#123824');
    domeGrad.addColorStop(1, '#081C10');
    ctx.fillStyle = domeGrad;
    ctx.beginPath();
    ctx.arc(0, 0, pos.radius - 1.1, 0, Math.PI * 2);
    ctx.fill();

    // Rich dark soil bed along bottom interior
    ctx.fillStyle = '#4A2F18';
    ctx.beginPath();
    ctx.ellipse(0, pos.radius - 4.4, pos.radius - 3.6, 3.8, 0, 0, Math.PI * 2);
    ctx.fill();

    // Baked 4-frame upgrade sprite scaled compactly for r=11.5 bell-jar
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

    // Crisp translucent glass bell-jar highlight arc over sprite
    ctx.strokeStyle = 'rgba(235, 255, 240, 0.5)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(-1, -1, pos.radius - 2.4, Math.PI * 1.12, Math.PI * 1.62);
    ctx.stroke();

    ctx.strokeStyle = gp.stage === 2 || hitFlash > 0.2 ? '#FFF6B8' : '#F2C94C';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(0, 0, pos.radius - 1.1, 0, Math.PI * 2);
    ctx.stroke();

    // 3 Glowing Stage Pips & label shifted cleanly inward (x <= 308) when tucked against right wall
    const litCount = gp.stage === 2 ? gp.leafStones.filter((s) => s.collected).length : gp.hits;
    if (isTuckedRight) {
      for (let i = 0; i < 3; i++) {
        const px = -pos.radius - 6.5;
        const py = (i - 1) * 7.5;
        const lit = i < litCount;
        ctx.fillStyle = lit ? (gp.stage === 2 ? '#8CE673' : '#F2C94C') : '#102F1C';
        ctx.strokeStyle = lit ? '#FFF6B8' : '#2E7346';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(px, py, 2.7, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      drawPixelText(
        ctx,
        gp.stage === 2 ? 'STONES' : `UPG ${gp.stage + 1}`,
        4,
        -pos.radius - 14.5,
        gp.stage === 2 ? '#8CE673' : '#F2C94C',
        1,
        'right',
      );
    } else {
      for (let i = 0; i < 3; i++) {
        const px = (i - 1) * 9.5;
        const py = i === 1 ? -pos.radius - 7 : -pos.radius - 5.2;
        const lit = i < litCount;
        ctx.fillStyle = lit ? (gp.stage === 2 ? '#8CE673' : '#F2C94C') : '#102F1C';
        ctx.strokeStyle = lit ? '#FFF6B8' : '#2E7346';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(px, py, 3.0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      drawPixelText(
        ctx,
        gp.stage === 2 ? 'STONES' : `UPG ${gp.stage + 1}`,
        0,
        -pos.radius - 15.5,
        gp.stage === 2 ? '#8CE673' : '#F2C94C',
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
    // 1. 360° Rounded Zero-Overlap PondActor Pond Cove (strictly inside x = 275..310, y = 243..341, zero bleed onto bamboo chute)
    ctx.save();
    ctx.beginPath();
    ctx.rect(275, 243, 35, 98);
    ctx.clip();

    // Helper: fully closed 360° rounded kidney/bean pond water shoreline strictly inside x=278..307.5, y=247..337
    const tracePondWater = (): void => {
      ctx.beginPath();
      ctx.moveTo(294, 248.5);
      // Rounded top semicircle -> right shoulder
      ctx.bezierCurveTo(302.5, 248.5, 306.8, 254, 306.8, 263);
      // Gently bowed right shoreline
      ctx.bezierCurveTo(307.2, 279, 307.2, 305, 306.8, 321);
      // Rounded bottom semicircle -> left lower bank
      ctx.bezierCurveTo(306.8, 330, 302.5, 335.5, 294, 335.5);
      ctx.bezierCurveTo(285.5, 335.5, 280.5, 330, 280.2, 321);
      // Gentle S-curve left bank
      ctx.bezierCurveTo(278.5, 308, 284.2, 300, 283.6, 292);
      ctx.bezierCurveTo(284.2, 284, 278.5, 276, 280.2, 263);
      ctx.bezierCurveTo(280.5, 254, 285.5, 248.5, 294, 248.5);
      ctx.closePath();
    };

    // Soft dark mossy stone bed base under pebbles (360° rounded, strictly <= 309.5)
    ctx.fillStyle = '#07170D';
    ctx.beginPath();
    ctx.moveTo(294, 244.5);
    ctx.bezierCurveTo(304.5, 244.5, 309.5, 251, 309.5, 262);
    ctx.bezierCurveTo(309.5, 279, 309.5, 305, 309.5, 322);
    ctx.bezierCurveTo(309.5, 333, 304.5, 339.5, 294, 339.5);
    ctx.bezierCurveTo(283.5, 339.5, 277.2, 333, 276.8, 322);
    ctx.bezierCurveTo(274.8, 308, 280.5, 300, 279.8, 292);
    ctx.bezierCurveTo(280.5, 284, 274.8, 276, 276.8, 262);
    ctx.bezierCurveTo(277.2, 251, 283.5, 244.5, 294, 244.5);
    ctx.closePath();
    ctx.fill();

    // Turquoise / aqua pond water interior
    const waterG = ctx.createLinearGradient(278, 248, 310, 336);
    waterG.addColorStop(0, '#3AB4C8');
    waterG.addColorStop(0.55, '#2E9FB4');
    waterG.addColorStop(1, '#278FA3');
    tracePondWater();
    ctx.fillStyle = waterG;
    ctx.fill();

    // Gentle animated water shimmer streaks clipped inside pond
    ctx.save();
    tracePondWater();
    ctx.clip();
    ctx.strokeStyle = 'rgba(86, 212, 222, 0.55)';
    ctx.lineWidth = 1.4;
    for (let i = 0; i < 4; i++) {
      const sy = 258 + i * 22 + Math.sin(timeSec * 1.9 + i * 1.5) * 1.2;
      const sx = 286 + Math.sin(timeSec * 1.4 + i * 2.1) * 2.5;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + 10, sy);
      ctx.stroke();
    }

    // Two tiny floating pixel lily pads in the gaps between the 3 PondActors
    for (const [lx, ly, rot] of [
      [287, 278, -0.4],
      [299, 306, 0.9],
    ] as const) {
      ctx.save();
      ctx.translate(lx, ly);
      ctx.rotate(rot + Math.sin(timeSec * 2.2 + ly) * 0.08);
      ctx.fillStyle = '#07170D';
      ctx.beginPath();
      ctx.ellipse(0, 0, 4.6, 3.0, 0, 0.35, Math.PI * 2 - 0.35);
      ctx.lineTo(0, 0);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#48C26A';
      ctx.beginPath();
      ctx.ellipse(0, 0, 3.8, 2.3, 0, 0.35, Math.PI * 2 - 0.35);
      ctx.lineTo(0, 0);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#8CE673';
      ctx.lineWidth = 0.8;
      ctx.stroke();
      ctx.restore();
    }

    // 3 Floating PondActors inside the pond aligned with engine.dropTargets[0..2]
    const pondActorXs = [292, 296, 292];
    for (let i = 0; i < engine.dropTargets.length; i++) {
      const dt = engine.dropTargets[i];
      const lx = pondActorXs[i] ?? 294;
      const baseLy = dt.y;
      const ripplePhase = (timeSec * 1.6 + i * 0.37) % 1;

      if (dt.isDown) {
        // Knocked down: PondActor dives underwater — dive splash ripples + submerged silhouette
        ctx.save();
        ctx.strokeStyle = `rgba(220, 250, 255, ${(0.72 * (1 - ripplePhase)).toFixed(2)})`;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.ellipse(lx, baseLy + 1, 5 + ripplePhase * 7, 2.5 + ripplePhase * 3.5, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(200, 245, 252, 0.4)';
        ctx.beginPath();
        ctx.ellipse(lx, baseLy + 1, 4.5, 2.2, 0, 0, Math.PI * 2);
        ctx.stroke();

        ctx.globalAlpha = 0.32;
        ctx.fillStyle = '#1C6E42';
        ctx.beginPath();
        ctx.ellipse(lx, baseLy + 2, 6.2, 3.2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else {
        // Floating active PondActor with gentle vertical bob & concentric pale-aqua ripple ovals
        const bobY = Math.sin(timeSec * 3.4 + dt.id * 2.1) * 1.1;
        const ly = baseLy + bobY;

        ctx.strokeStyle = 'rgba(220, 250, 255, 0.65)';
        ctx.lineWidth = 1.0;
        ctx.beginPath();
        ctx.ellipse(lx, baseLy + 3.5, 8.2 + Math.sin(timeSec * 2.8 + i) * 1.1, 3.3, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(220, 250, 255, 0.35)';
        ctx.beginPath();
        ctx.ellipse(lx, baseLy + 3.5, 10.6 + Math.sin(timeSec * 2.8 + i + 0.9) * 1.0, 4.4, 0, 0, Math.PI * 2);
        ctx.stroke();

        const ltFrame = resolveTable4FrameIndex(engine.elapsedMs, dt.flashMs, 420);
        drawTable4SpriteFrame(ctx, 'pondActor', ltFrame, lx, ly - 1.5, 0.72);
      }
    }
    ctx.restore();

    // 360° Mossy cobblestone rim pebbles wrapping top, right, bottom & left (every sx + rx <= 309.5)
    const rimStones: ReadonlyArray<[number, number, number, number, string]> = [
      // Top arc
      [295, 247, 5.2, 3.3, '#93A096'],
      [286, 249, 4.8, 3.3, '#5B6660'],
      [302.5, 251, 4.6, 3.4, '#76827B'],
      // Right bowed rim
      [306.0, 259, 3.2, 4.4, '#93A096'],
      [306.2, 269, 3.0, 4.6, '#5B6660'],
      [306.2, 279, 3.0, 4.5, '#76827B'],
      [306.0, 289, 3.1, 4.6, '#93A096'],
      [306.0, 299, 3.1, 4.6, '#5B6660'],
      [306.2, 309, 3.0, 4.5, '#76827B'],
      [306.2, 319, 3.0, 4.5, '#93A096'],
      [305.5, 327.5, 3.4, 4.0, '#5B6660'],
      // Bottom arc
      [301, 334, 4.8, 3.3, '#76827B'],
      [292.5, 336.5, 5.4, 3.3, '#93A096'],
      [284.5, 333.5, 4.8, 3.3, '#5B6660'],
      // Left S-curve
      [279.8, 326, 3.6, 4.0, '#76827B'],
      [278.4, 317, 3.4, 4.5, '#93A096'],
      [279.2, 308, 3.3, 4.3, '#76827B'],
      [281.2, 299, 3.3, 4.4, '#5B6660'],
      [281.5, 290, 3.3, 4.5, '#93A096'],
      [280.4, 281, 3.3, 4.2, '#76827B'],
      [278.8, 272, 3.3, 4.4, '#5B6660'],
      [278.4, 263, 3.4, 4.5, '#93A096'],
      [280.2, 254.5, 4.0, 3.6, '#76827B'],
    ];
    for (const [sx, sy, rx, ry, col] of rimStones) {
      ctx.fillStyle = col;
      ctx.strokeStyle = '#07170D';
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.ellipse(sx, sy, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Subtle pebble top glint
      ctx.fillStyle = 'rgba(235, 250, 238, 0.25)';
      ctx.fillRect(Math.round(sx - rx * 0.45), Math.round(sy - ry * 0.45), 2, 1.2);
    }

    // Bright moss tufts & tiny cattails/reeds nestled along both rounded ends & banks
    for (const [mx, my, mr] of [
      [289.5, 246.5, 2.7],
      [304.5, 254.5, 2.4],
      [278.5, 268, 2.3],
      [306.0, 294, 2.2],
      [281.5, 286, 2.2],
      [278.5, 313, 2.4],
      [304.0, 330.5, 2.4],
      [297.5, 336.5, 2.8],
    ] as const) {
      ctx.fillStyle = '#48C26A';
      ctx.beginPath();
      ctx.arc(mx, my, mr, 0, Math.PI * 2);
      ctx.fill();
    }
    // Tiny reeds/cattails peeking at both rounded ends
    for (const [rx, ry, dir] of [
      [283, 252, -1],
      [302, 251, 1],
      [281, 275, -1],
      [282, 329, 1],
      [301, 333, 1],
    ] as const) {
      ctx.strokeStyle = '#2E7D3E';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(rx, ry + 3);
      ctx.lineTo(rx + dir * 2, ry - 4);
      ctx.stroke();
      ctx.fillStyle = '#6E4526';
      ctx.fillRect(rx + dir * 2 - 1, ry - 5, 2, 3);
    }
    ctx.restore();

    // 1b. 3 Beveled Emerald-Gold Lily-Pad Pip Squares at (dt.x, dt.y) (no PondActors on top of squares!)
    ctx.save();
    for (const dt of engine.dropTargets) {
      ctx.save();
      ctx.translate(dt.x, dt.y);
      if (dt.isDown) {
        // Hit (down): 10×20 dark mossy recessed socket with soft teal inner rim & unlit dark-teal center dot
        ctx.fillStyle = '#081B11';
        ctx.strokeStyle = '#07170D';
        ctx.lineWidth = 1.4;
        ctx.fillRect(-5, -10, 10, 20);
        ctx.strokeRect(-5, -10, 10, 20);

        ctx.strokeStyle = '#2C7F78';
        ctx.lineWidth = 1.1;
        ctx.strokeRect(-3.6, -8.6, 7.2, 17.2);

        ctx.fillStyle = '#143A32';
        ctx.beginPath();
        ctx.arc(0, 0, 2.0, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Active (up): 10×21 beveled gold-brass frame, recessed emerald inner pad & faceted aqua water-gem pip
        const isFlash = dt.flashMs > 0;
        ctx.fillStyle = isFlash ? '#FFF6B8' : '#C9A84C';
        ctx.strokeStyle = '#07170D';
        ctx.lineWidth = 1.4;
        ctx.fillRect(-5, -10.5, 10, 21);
        ctx.strokeRect(-5, -10.5, 10, 21);

        // Sunlit top/left brass bevel highlight
        ctx.fillStyle = isFlash ? '#FFFFFF' : '#F2C94C';
        ctx.fillRect(-4, -9.5, 8, 1.8);
        ctx.fillRect(-4, -9.5, 1.6, 19);

        // Recessed emerald inner pad
        const padG = ctx.createLinearGradient(0, -7, 0, 7);
        padG.addColorStop(0, '#5AD168');
        padG.addColorStop(1, '#2E8A4C');
        ctx.fillStyle = padG;
        ctx.fillRect(-3, -7.5, 6, 15);

        // Centered faceted aqua water-gem pip with white top-left glint
        ctx.fillStyle = '#07170D';
        ctx.beginPath();
        ctx.moveTo(0, -3.6);
        ctx.lineTo(3.1, 0);
        ctx.lineTo(0, 3.6);
        ctx.lineTo(-3.1, 0);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#6BF0FF';
        ctx.beginPath();
        ctx.moveTo(0, -2.6);
        ctx.lineTo(2.1, 0);
        ctx.lineTo(0, 2.6);
        ctx.lineTo(-2.1, 0);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(-1.1, -1.6, 1.3, 1.3);
      }
      ctx.restore();
    }
    ctx.restore();

    // 2. Left Pollen Spinner — ~1.4× Larger Double-Sided Emerald Razor-Leaf Vane
    const sx = engine.spinnerPos.x;
    const sy = engine.spinnerPos.y;
    const scaleY = Math.cos(engine.spinnerAngle);
    const frontFace = scaleY >= 0;
    const absY = Math.abs(scaleY);
    const halfH = Math.max(1.8, absY * 8.8); // min edge height ~3.6px
    const spinningFast = Math.abs(engine.spinnerAngVel) > 0.12;
    const charged = state.spinnerCharge >= 100;

    ctx.save();
    ctx.translate(sx, sy);

    // Horizontal antique-brass crossbar axle behind blade
    ctx.strokeStyle = '#07170D';
    ctx.lineWidth = 4.0;
    ctx.beginPath();
    ctx.moveTo(-19.5, 0);
    ctx.lineTo(18.5, 0);
    ctx.stroke();
    ctx.strokeStyle = '#C9A84C';
    ctx.lineWidth = 1.8;
    ctx.stroke();

    // Antique brass side-arm mounting brackets + end rivets
    for (const [bx, bw, rx] of [
      [-21.0, 6.2, -17.9],
      [14.2, 6.0, 17.2],
    ] as const) {
      ctx.fillStyle = '#C9A84C';
      ctx.strokeStyle = '#07170D';
      ctx.lineWidth = 1.3;
      ctx.fillRect(bx, -4, bw, 8);
      ctx.strokeRect(bx, -4, bw, 8);
      ctx.fillStyle = '#FFF0A8';
      ctx.beginPath();
      ctx.arc(rx, 0, 1.4, 0, Math.PI * 2);
      ctx.fill();
    }

    // Sculpted double-sided serrated Razor-Leaf blade (~1.42x)
    const drawLeafPath = (): void => {
      ctx.beginPath();
      ctx.moveTo(-15.8, 0);
      ctx.lineTo(-10.8, -halfH * 0.88);
      ctx.lineTo(-6.8, -halfH * 0.62);
      ctx.lineTo(-1.7, -halfH);
      ctx.lineTo(3.4, -halfH * 0.68);
      ctx.lineTo(8.8, -halfH * 0.92);
      ctx.lineTo(15.8, 0);
      ctx.lineTo(8.8, halfH * 0.92);
      ctx.lineTo(3.4, halfH * 0.68);
      ctx.lineTo(-1.7, halfH);
      ctx.lineTo(-6.8, halfH * 0.62);
      ctx.lineTo(-10.8, halfH * 0.88);
      ctx.closePath();
    };

    const bladeG = ctx.createLinearGradient(0, -halfH, 0, halfH);
    if (frontFace) {
      bladeG.addColorStop(0, '#8CE673');
      bladeG.addColorStop(0.55, '#48C26A');
      bladeG.addColorStop(1, '#2E8A4C');
    } else {
      bladeG.addColorStop(0, '#FFF0A8');
      bladeG.addColorStop(0.55, '#F2C94C');
      bladeG.addColorStop(1, '#C99A2E');
    }
    ctx.fillStyle = bladeG;
    ctx.strokeStyle = '#07170D';
    ctx.lineWidth = 1.4;
    drawLeafPath();
    ctx.fill();
    ctx.stroke();

    // Central midrib & angled lateral leaf veins
    ctx.strokeStyle = frontFace ? '#DDFCC9' : '#2E8A4C';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-13.4, 0);
    ctx.lineTo(13.6, 0);
    if (halfH > 3.0) {
      ctx.moveTo(-5.6, 0);
      ctx.lineTo(-8.8, -halfH * 0.56);
      ctx.moveTo(-5.6, 0);
      ctx.lineTo(-8.8, halfH * 0.56);
      ctx.moveTo(1.7, 0);
      ctx.lineTo(-1.4, -halfH * 0.62);
      ctx.moveTo(1.7, 0);
      ctx.lineTo(-1.4, halfH * 0.62);
      ctx.moveTo(8.2, 0);
      ctx.lineTo(5.4, -halfH * 0.54);
      ctx.moveTo(8.2, 0);
      ctx.lineTo(5.4, halfH * 0.54);
    }
    ctx.stroke();

    // Orbiting golden pollen glint diamonds when spinning fast or fully charged
    if (spinningFast || charged) {
      const sparkSpeed = spinningFast ? 14 : 4.5;
      const sparkCount = spinningFast ? 4 : 3;
      for (let i = 0; i < sparkCount; i++) {
        const a = timeSec * sparkSpeed + (i * Math.PI * 2) / sparkCount;
        const ox = Math.cos(a) * 17.5;
        const oy = Math.sin(a) * (spinningFast ? 10.6 : 8.0);
        const r = i % 2 === 0 ? 2.8 : 2.0;
        ctx.fillStyle = i % 2 === 0 ? '#FFF6B8' : '#F2C94C';
        ctx.beginPath();
        ctx.moveTo(ox, oy - r);
        ctx.lineTo(ox + r * 0.78, oy);
        ctx.lineTo(ox, oy + r);
        ctx.lineTo(ox - r * 0.78, oy);
        ctx.closePath();
        ctx.fill();
      }
    }

    // Mini charge bar cleanly below spinner
    const pct = Math.min(1, state.spinnerCharge / 100);
    ctx.fillStyle = '#091E12';
    ctx.fillRect(-14, 12.5, 28, 5);
    ctx.fillStyle = pct >= 1 && Math.floor(timeSec * 6) % 2 === 0 ? '#FFF6B8' : '#8CE673';
    ctx.fillRect(-14, 12.5, 28 * pct, 5);
    ctx.restore();
  }

  private drawBumpersAndVineKicker(
    ctx: CanvasRenderingContext2D,
    engine: Table4Engine,
    _timeSec: number,
  ): void {
    // 1. 3× BloomCap Spore Bumpers (brass-rimmed base + golden flash + baked sprite)
    for (const b of engine.bumpers) {
      const flash = b.flashMs > 0;
      const scale = flash ? 1.12 : 1;
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.scale(scale, scale);

      // Golden pollen flash halo
      if (flash) {
        ctx.fillStyle = 'rgba(242, 201, 76, 0.5)';
        ctx.beginPath();
        ctx.arc(0, 0, b.radius + 6, 0, Math.PI * 2);
        ctx.fill();
      }

      // Riveted brass-rimmed bumper collar base
      ctx.fillStyle = '#07170D';
      ctx.beginPath();
      ctx.arc(0, 0, b.radius + 2.6, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = flash ? '#FFF6B8' : '#C9A84C';
      ctx.beginPath();
      ctx.arc(0, 0, b.radius + 1.0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#193D27';
      ctx.beginPath();
      ctx.arc(0, 0, b.radius - 1.5, 0, Math.PI * 2);
      ctx.fill();

      const vpFrame = resolveTable4FrameIndex(engine.elapsedMs, b.flashMs, 380);
      drawTable4SpriteFrame(ctx, 'bloomCap', vpFrame, 0, -1, 1.26);
      ctx.restore();
    }

    // 2. VineNode Vine Kicker (riveted brass pedestal collar + baked sprite)
    const kx = engine.vineKickerPos.x;
    const ky = engine.vineKickerPos.y;
    const kr = engine.vineKickerPos.radius;
    const kFlash = engine.vineKickerFlashMs > 0;
    ctx.save();
    ctx.translate(kx, ky);
    ctx.scale(kFlash ? 1.14 : 1, kFlash ? 1.14 : 1);

    if (kFlash) {
      ctx.fillStyle = 'rgba(140, 230, 115, 0.45)';
      ctx.beginPath();
      ctx.arc(0, 0, kr + 5.5, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = '#07170D';
    ctx.beginPath();
    ctx.arc(0, 0, kr + 2.4, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = kFlash ? '#FFF6B8' : '#C9A84C';
    ctx.beginPath();
    ctx.arc(0, 0, kr + 0.8, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#142A3D';
    ctx.beginPath();
    ctx.arc(0, 0, kr - 1.4, 0, Math.PI * 2);
    ctx.fill();

    const tgFrame = resolveTable4FrameIndex(engine.elapsedMs, engine.vineKickerFlashMs, 380);
    drawTable4SpriteFrame(ctx, 'vineNode', tgFrame, 0, 0, 0.74);
    ctx.restore();

    // 2 compact glowing upgrade pips stacked right beside VineNode (2 hits = Ball Upgrade)
    ctx.save();
    for (let i = 0; i < 2; i++) {
      const px = kx + 13;
      const py = ky + (i === 0 ? -5 : 5);
      const lit = i < engine.vineNodeUpgradeHits;
      ctx.fillStyle = lit ? '#F2C94C' : '#102F1C';
      ctx.strokeStyle = lit ? '#FFF6B8' : '#48C26A';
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
    // 1. Faceted Emerald Crystal Slingshots inside beveled brass frames
    for (const s of engine.slingshots) {
      const [v0, v1, v2] = s.vertices;
      const flash = s.flashMs > 0;
      const cx = (v0.x + v1.x + v2.x) / 3;
      const cy = (v0.y + v1.y + v2.y) / 3;
      ctx.save();

      // Beveled brass outer frame
      ctx.beginPath();
      ctx.moveTo(v0.x, v0.y);
      ctx.lineTo(v1.x, v1.y);
      ctx.lineTo(v2.x, v2.y);
      ctx.closePath();
      ctx.lineWidth = 6;
      ctx.strokeStyle = '#07170D';
      ctx.stroke();

      ctx.lineWidth = 3.2;
      ctx.strokeStyle = flash ? '#FFF6B8' : '#D9B150';
      ctx.stroke();

      // Emerald crystal interior facets converging at centroid
      const facetCols = flash
        ? ['#EBFFD6', '#A8FF99', '#6EEB7A']
        : ['#2BD96E', '#1CA656', '#4FF288'];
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

      // Crisp inner crystal highlight sheen
      ctx.strokeStyle = 'rgba(235, 255, 224, 0.48)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(v0.x, v0.y);
      ctx.lineTo(cx, cy);
      ctx.lineTo(v2.x, v2.y);
      ctx.stroke();

      // Crimson-gold corner posts (4px radius matching compact physics corner posts)
      for (const v of s.vertices) {
        ctx.fillStyle = '#E85D75';
        ctx.strokeStyle = '#07170D';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(v.x, v.y, 4.0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#FFF0B8';
        ctx.beginPath();
        ctx.arc(v.x - 1, v.y - 1, 1.3, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 2. A-P-E-X Bottom Rollover Medallions (faceted brass-rimmed emerald orbs)
    for (const lane of engine.bottomLanes) {
      const lit = lane.lit || lane.flashMs > 0;
      ctx.save();
      ctx.translate(lane.x, lane.y);
      ctx.fillStyle = '#07170D';
      ctx.beginPath();
      ctx.arc(0, 0, 10.6, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = lit ? '#FFF6B8' : '#C9A84C';
      ctx.beginPath();
      ctx.arc(0, 0, 9.6, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = lit ? '#68EB88' : '#123821';
      ctx.beginPath();
      ctx.arc(0, 0, 8, 0, Math.PI * 2);
      ctx.fill();
      drawPixelText(ctx, lane.label, 0, -3, lit ? '#07170D' : '#D4EDD9', 1, 'center');
      ctx.restore();
    }

    // 2b. Shared 4-Pinball A-P-E-X Stage Insert Arc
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
      outlineColor: '#07170D',
      trimIdleColor: '#C9A84C',
      trimActiveColor: '#FFF6B8',
      strobeFlashColor: '#8CE673',
      unlitBottomColor: '#163522',
      unlitCenterColor: '#204A30',
      unlitTextColor: '#84A88D',
      litRimColor: '#EBFFD6',
      unlitTopColors: ['#4F2A26', '#1F4A40', '#233320', '#3F2D54'],
      letters: ['S', 'Y', 'N', 'C'],
    });

    // 3. High-contrast sunlit outlane kickback pads (DropA -> DropB sprites)
    const armed = state.spinnerCharge >= 100;
    const drawKickback = (x: number, y: number, flashMs: number): void => {
      ctx.save();
      ctx.translate(x, y);

      ctx.fillStyle = armed ? '#EBFFD6' : '#C8E6B5';
      ctx.strokeStyle = armed ? '#F2C94C' : '#2E7346';
      ctx.lineWidth = 1.9;
      ctx.beginPath();
      ctx.roundRect(-12, -14, 24, 28, 5);
      ctx.fill();
      ctx.stroke();

      if (armed || flashMs > 0) {
        const pulse = 0.6 + 0.4 * Math.sin(timeSec * 8);
        ctx.strokeStyle = `rgba(242, 201, 76, ${pulse.toFixed(2)})`;
        ctx.lineWidth = 2.2;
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

    // 4. Golden Center Drain Pin
    const pinR = state.getEffectiveCenterPinSpec().radius;
    const pinFlashing = engine.centerPinFlashMs > 0;
    if (state.easyMode || pinFlashing) {
      const pulse = pinFlashing ? 0.9 : 0.4 + 0.25 * Math.sin(timeSec * 6);
      ctx.save();
      ctx.strokeStyle = pinFlashing
        ? `rgba(255, 246, 184, ${pulse.toFixed(2)})`
        : `rgba(110, 240, 155, ${pulse.toFixed(2)})`;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(engine.centerPinPos.x, engine.centerPinPos.y, pinR + (pinFlashing ? 4.2 : 3.2), 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    ctx.fillStyle = pinFlashing ? '#FFF6B8' : '#F2C94C';
    ctx.strokeStyle = '#07170D';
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
        vortexName: 'PETAL VORTEX',
        bgDark: '#091F12',
        bgFlash: '#1A4D2E',
        coreColor: '#06140C',
        ringColors: ['#123820', '#1B5430', '#0D2918', '#06140C'],
        armMain: '#8CE673',
        armAlt: '#F2C94C',
        sparkMain: '#EBFFD6',
        sparkAlt: '#FFE27A',
        rimIdle: '#8CE673',
        rimReveal: '#F2C94C',
        textAccent: '#8CE673',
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
    // 1. Bottom-to-top power chevrons cleanly ABOVE the resting ball (y = 746..682)
    if (pullRatio > 0.05) {
      const activeBars = Math.ceil(pullRatio * 5);
      for (let i = 0; i < 5; i++) {
        const cy = 746 - i * 16;
        ctx.strokeStyle = i < activeBars ? '#F2C94C' : 'rgba(72, 194, 106, 0.25)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(cx - 7, cy + 4);
        ctx.lineTo(cx, cy - 2);
        ctx.lineTo(cx + 7, cy + 4);
        ctx.stroke();
      }
    }

    // 2. Compact mossy bamboo landing ledge/floor pad for TunnelActor (x = 321..347, y = 865..874)
    ctx.fillStyle = '#07170D';
    ctx.fillRect(321, 865, 26, 9);
    ctx.fillStyle = '#3C2A1A';
    ctx.fillRect(322, 868, 24, 5);
    ctx.fillStyle = '#2E8A44';
    ctx.fillRect(322, 865, 24, 4);
    ctx.fillStyle = '#5AD168';
    ctx.fillRect(323, 866, 7, 1.5);
    ctx.fillRect(334, 866, 9, 1.5);

    // 3. Helper: 3-pass crisp-outlined emerald vine (zero shadowBlur)
    const strokeCrispVine = (buildPath: () => void): void => {
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      ctx.strokeStyle = '#07170D';
      ctx.lineWidth = 4.6;
      ctx.beginPath();
      buildPath();
      ctx.stroke();

      ctx.strokeStyle = '#247A36';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      buildPath();
      ctx.stroke();

      ctx.save();
      ctx.translate(-0.5, 0);
      ctx.strokeStyle = '#5AD168';
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      buildPath();
      ctx.stroke();
      ctx.restore();
    };

    const drawTipLeaf = (lx: number, ly: number, dir: -1 | 1, tilt: number): void => {
      ctx.save();
      ctx.translate(lx, ly);
      ctx.rotate(dir * tilt);
      ctx.fillStyle = '#2E8A44';
      ctx.strokeStyle = '#07170D';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(0, 2);
      ctx.quadraticCurveTo(dir * 3.8, -1, dir * 2.2, -5.2);
      ctx.quadraticCurveTo(-dir * 1.4, -2.6, 0, 2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    };

    // 4. Dynamic crisp-outlined twin vines anchored from TunnelActor's collar to tipY (before drawBalls)
    if (isWhipShot) {
      // Mid-air X-Ramp Rescue: twin taut vines straight up to projectile
      const px = engine.rescueBoost.projX;
      const py = engine.rescueBoost.projY;
      for (const side of [-1, 1] as const) {
        strokeCrispVine(() => {
          ctx.moveTo(cx + side * 4.5, bodyY - 4);
          ctx.lineTo(px + side * 4, py);
        });
      }
      ctx.fillStyle = '#8CE673';
      ctx.beginPath();
      ctx.arc(px, py, 8.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFF6B8';
      ctx.strokeStyle = '#07170D';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(px, py, 4.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (isLaunching) {
      // Launching: taut vertical twin vines shooting upward + emerald motion streaks
      const tipTop = tipY - 4;
      for (const side of [-1, 1] as const) {
        const vx = cx + side * 5.5;
        strokeCrispVine(() => {
          ctx.moveTo(cx + side * 5, bodyY - 2);
          ctx.lineTo(vx, tipTop);
        });
        drawTipLeaf(vx + side * 1.5, tipTop - 1, side, 0.36);

        // Crisp vertical launch motion streaks
        ctx.strokeStyle = 'rgba(140, 230, 115, 0.55)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(cx + side * 9.5, tipTop + 18);
        ctx.lineTo(cx + side * 9.5, Math.min(bodyY - 12, tipTop + 46));
        ctx.stroke();
      }
    } else {
      // Idle / Pulling cubic Bézier twin vines + cradle saddle under ball bottom
      const t = isPulling ? Math.min(1, rawPull) : 0;
      const bowX = 9.5 + 2.5 * t;
      const lowDip = isPulling ? 8 * t : 0;
      const cradleY = tipY + 1;

      // Subtle connecting horizontal vine cradle saddle directly under the ball
      strokeCrispVine(() => {
        ctx.moveTo(cx - 5.5, cradleY);
        ctx.quadraticCurveTo(cx, tipY + 2.5, cx + 5.5, cradleY);
      });

      for (const side of [-1, 1] as const) {
        const ax = cx + side * 5;
        const ay = bodyY - 2;
        const c1x = Math.max(322.5, Math.min(345.5, cx + side * bowX));
        const c1y = ay + lowDip - (ay - cradleY) * 0.22;
        const c2x = Math.max(322.5, Math.min(345.5, cx + side * (bowX - 1.2)));
        const c2y = cradleY + (ay - cradleY) * 0.34;
        const ex = cx + side * 5.5;
        const ey = cradleY;

        strokeCrispVine(() => {
          ctx.moveTo(ax, ay);
          ctx.bezierCurveTo(c1x, c1y, c2x, c2y, ex, ey);
        });
        // Small flared vine leaf-tips curling gently up/out at (cx ± 7.5, tipY - 3)
        drawTipLeaf(cx + side * 7.2, tipY - 1.5, side, 0.58);
      }
    }

    // 5. Animated 4-frame TunnelActor plunger character sitting cleanly over vine root anchors
    drawTable4SpriteFrame(ctx, 'tunnelActor', frameIdx, cx, bodyY, 1);

    // 6. Weak-pull Mid-Air X-Ramp Rescue Emblem
    if (engine.rescueBoost.armed) {
      const blink = Math.floor(timeSec * 8) % 2 === 0;
      ctx.fillStyle = blink ? '#8CE673' : '#26783E';
      ctx.strokeStyle = '#07170D';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(240, 420, 68, 26, 5);
      ctx.fill();
      ctx.stroke();
      drawPixelText(ctx, 'TAP!', 274, 425, '#07170D', 1, 'center');
      drawPixelText(ctx, 'X-RAMP', 274, 434, '#07170D', 1, 'center');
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
      ctx.strokeStyle = '#07170D';
      ctx.lineWidth = 16;
      ctx.beginPath();
      ctx.arc(cx, cy, radius, startRad, endRad);
      ctx.stroke();

      // 3. Beveled antique brass outer rim + bright upper-edge gold highlight
      ctx.strokeStyle = '#B89238';
      ctx.lineWidth = 13;
      ctx.beginPath();
      ctx.arc(cx, cy, radius, startRad, endRad);
      ctx.stroke();

      ctx.strokeStyle = '#F2C94C';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(cx - 0.8, cy - 1.1, radius + 4.8, startRad, endRad);
      ctx.stroke();

      // 4. Inner dark stone recess groove
      ctx.strokeStyle = '#07170D';
      ctx.lineWidth = 8.8;
      ctx.beginPath();
      ctx.arc(cx, cy, radius, startRad, endRad);
      ctx.stroke();

      // 5. Dark-green carved stone body
      ctx.strokeStyle = '#1B452E';
      ctx.lineWidth = 6.6;
      ctx.beginPath();
      ctx.arc(cx, cy, radius, startRad, endRad);
      ctx.stroke();

      // Thin pale-jade inner stone bevel
      ctx.strokeStyle = 'rgba(140, 230, 115, 0.28)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.arc(cx, cy, radius - 2.3, startRad + 0.06, endRad - 0.06);
      ctx.stroke();

      // Radial stone-block mortar joints
      ctx.strokeStyle = '#091F14';
      ctx.lineWidth = 1.15;
      for (const frac of [0.22, 0.48, 0.74]) {
        const a = startRad + frac * (endRad - startRad);
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * (radius - 3.3), cy + Math.sin(a) * (radius - 3.3));
        ctx.lineTo(cx + Math.cos(a) * (radius + 3.3), cy + Math.sin(a) * (radius + 3.3));
        ctx.stroke();
      }

      // 6. Subtle pixel-art moss clusters tucked organically onto the stone/brass rim
      const mossSpots =
        side === 'left'
          ? [
              { frac: 0.14, rOff: 4.6, rx: 4.2, ry: 2.0 },
              { frac: 0.62, rOff: -4.2, rx: 3.8, ry: 1.8 },
              { frac: 0.86, rOff: 4.4, rx: 3.4, ry: 1.7 },
            ]
          : [
              { frac: 0.16, rOff: -4.2, rx: 3.6, ry: 1.7 },
              { frac: 0.42, rOff: 4.6, rx: 4.2, ry: 2.0 },
              { frac: 0.84, rOff: 4.4, rx: 3.8, ry: 1.8 },
            ];
      for (const m of mossSpots) {
        const a = startRad + m.frac * (endRad - startRad);
        const mx = cx + Math.cos(a) * (radius + m.rOff);
        const my = cy + Math.sin(a) * (radius + m.rOff);
        ctx.save();
        ctx.translate(mx, my);
        ctx.rotate(a + Math.PI * 0.5);
        ctx.fillStyle = '#3FA857';
        ctx.strokeStyle = '#07170D';
        ctx.lineWidth = 0.9;
        ctx.beginPath();
        ctx.ellipse(0, 0, m.rx, m.ry, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#6AD16E';
        ctx.beginPath();
        ctx.ellipse(-1, -0.5, m.rx * 0.45, m.ry * 0.45, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 7. Raised gold rivets centered in both rounded endcaps
      for (const endRadPt of [startRad, endRad]) {
        const rx = cx + Math.cos(endRadPt) * radius;
        const ry = cy + Math.sin(endRadPt) * radius;
        ctx.fillStyle = '#07170D';
        ctx.beginPath();
        ctx.arc(rx, ry, 3.1, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#E8C560';
        ctx.beginPath();
        ctx.arc(rx, ry, 2.1, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FFF6B8';
        ctx.beginPath();
        ctx.arc(rx - 0.6, ry - 0.6, 0.85, 0, Math.PI * 2);
        ctx.fill();
      }

      // 8. Brief bright brass rim glint on hit
      const flashMs = engine.centerNodeWallFlashMs[side];
      if (flashMs > 0) {
        const alpha = Math.min(1, flashMs / 180) * 0.85;
        ctx.strokeStyle = `rgba(255, 246, 184, ${alpha.toFixed(3)})`;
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

    // --- 1. Drop Shadows & Brass Support Stilts Cache (drawn BELOW floor balls) ---
    const shCanvas = document.createElement('canvas');
    shCanvas.width = CANVAS_WIDTH;
    shCanvas.height = WORLD_HEIGHT;
    const sg = shCanvas.getContext('2d');
    if (sg) {
      sg.save();
      sg.lineCap = 'round';
      sg.lineJoin = 'round';

      // Wider offset drop shadows (unified top-left skylight direction)
      for (const pts of [leftPts, rightPts]) {
        if (pts.length < 2) continue;
        sg.beginPath();
        for (let i = 0; i < pts.length; i++) {
          const sx = pts[i].x + 4;
          const sy = pts[i].y + 11;
          if (i === 0) sg.moveTo(sx, sy);
          else sg.lineTo(sx, sy);
        }
        sg.strokeStyle = 'rgba(4, 14, 8, 0.42)';
        sg.lineWidth = 19;
        sg.stroke();

        sg.strokeStyle = 'rgba(2, 10, 5, 0.34)';
        sg.lineWidth = 11;
        sg.stroke();
      }

      // 3 symmetrical vertical brass support stilts per rail anchored to stone-floor foot-pads
      const stiltSpecs: ReadonlyArray<{ idx: number; dropPx: number }> = [
        { idx: 24, dropPx: 28 }, // upper inner bend
        { idx: 14, dropPx: 38 }, // mid outer belly
        { idx: 6, dropPx: 30 },  // lower inward curve
      ];
      const drawStilt = (anchorX: number, anchorY: number, dropPx: number): void => {
        const floorY = anchorY + dropPx;

        // Ground shadow ellipse under foot-pad
        sg.fillStyle = 'rgba(4, 14, 8, 0.5)';
        sg.beginPath();
        sg.ellipse(anchorX + 2.5, floorY + 2, 6.2, 3.0, 0, 0, Math.PI * 2);
        sg.fill();

        // Circular stone-floor brass foot-pad
        sg.fillStyle = '#07170D';
        sg.beginPath();
        sg.ellipse(anchorX, floorY, 5.4, 3.1, 0, 0, Math.PI * 2);
        sg.fill();
        sg.fillStyle = '#C9A84C';
        sg.beginPath();
        sg.ellipse(anchorX, floorY - 0.3, 4.1, 2.2, 0, 0, Math.PI * 2);
        sg.fill();
        sg.fillStyle = '#F2C94C';
        sg.beginPath();
        sg.ellipse(anchorX - 0.8, floorY - 0.9, 2.1, 1.0, 0, 0, Math.PI * 2);
        sg.fill();

        // Vertical brass stilt shaft
        sg.strokeStyle = '#07170D';
        sg.lineWidth = 4.4;
        sg.beginPath();
        sg.moveTo(anchorX, anchorY + 2);
        sg.lineTo(anchorX, floorY - 1);
        sg.stroke();

        sg.strokeStyle = '#9C782C';
        sg.lineWidth = 2.4;
        sg.beginPath();
        sg.moveTo(anchorX, anchorY + 2);
        sg.lineTo(anchorX, floorY - 1);
        sg.stroke();

        sg.strokeStyle = '#FFF0A8';
        sg.lineWidth = 0.95;
        sg.beginPath();
        sg.moveTo(anchorX - 0.7, anchorY + 3);
        sg.lineTo(anchorX - 0.7, floorY - 2);
        sg.stroke();

        // Tiny brass collar bracket meeting rail underside
        sg.fillStyle = '#07170D';
        sg.fillRect(anchorX - 3.6, anchorY + 1, 7.2, 3.6);
        sg.fillStyle = '#E8C560';
        sg.fillRect(anchorX - 2.6, anchorY + 1.8, 5.2, 2.0);
      };

      for (const spec of stiltSpecs) {
        const lp = leftPts[Math.min(leftPts.length - 1, spec.idx)];
        if (!lp) continue;
        drawStilt(lp.x, lp.y, spec.dropPx);
        drawStilt(322 - lp.x, lp.y, spec.dropPx);
      }

      sg.restore();
    }
    this.railwayShadowStiltsCache = shCanvas;

    // --- 2. Overgrown Botanical Twin S-Curve Track Cache (drawn ABOVE floor balls) ---
    const trCanvas = document.createElement('canvas');
    trCanvas.width = CANVAS_WIDTH;
    trCanvas.height = WORLD_HEIGHT;
    const tg = trCanvas.getContext('2d');
    if (tg) {
      const drawScrollFinial = (x: number, y: number, angleRad: number, curlSign: number): void => {
        tg.save();
        tg.translate(x, y);
        tg.rotate(angleRad);
        const cx = 3.2;
        const cy = curlSign * 3.0;
        const r = 2.8;
        const startA = curlSign > 0 ? -Math.PI * 0.55 : Math.PI * 0.55;
        const endA = curlSign > 0 ? Math.PI * 1.1 : -Math.PI * 1.1;

        tg.strokeStyle = '#07170D';
        tg.lineWidth = 3.4;
        tg.lineCap = 'round';
        tg.beginPath();
        tg.arc(cx, cy, r, startA, endA, curlSign < 0);
        tg.stroke();

        tg.strokeStyle = '#F2C94C';
        tg.lineWidth = 1.8;
        tg.beginPath();
        tg.arc(cx, cy, r, startA, endA, curlSign < 0);
        tg.stroke();

        tg.fillStyle = '#FFF6B8';
        tg.beginPath();
        tg.arc(cx + Math.cos(endA) * r, cy + Math.sin(endA) * r, 0.9, 0, Math.PI * 2);
        tg.fill();
        tg.restore();
      };

      const drawFernFrond = (
        fx: number,
        fy: number,
        ang: number,
        len: number,
        shade: string,
      ): void => {
        tg.save();
        tg.translate(fx, fy);
        tg.rotate(ang);
        tg.strokeStyle = '#07170D';
        tg.lineWidth = 1.9;
        tg.beginPath();
        tg.moveTo(0, 0);
        tg.lineTo(len, 0);
        tg.stroke();
        tg.strokeStyle = '#8CE673';
        tg.lineWidth = 0.85;
        tg.stroke();
        for (let d = 3; d < len - 1; d += 3.2) {
          const w = (1 - d / len) * 3.8 + 1.1;
          tg.fillStyle = shade;
          tg.strokeStyle = '#07170D';
          tg.lineWidth = 0.65;
          for (const s of [-1, 1]) {
            tg.beginPath();
            tg.ellipse(d, s * w * 0.52, 2.0, w * 0.48, s * 0.52, 0, Math.PI * 2);
            tg.fill();
            tg.stroke();
          }
        }
        tg.restore();
      };

      const drawBlossom = (bx: number, by: number, petalColor: string): void => {
        tg.save();
        tg.translate(bx, by);
        const petals = 5;
        for (let p = 0; p < petals; p++) {
          const a = (p * Math.PI * 2) / petals;
          const px = Math.cos(a) * 2.1;
          const py = Math.sin(a) * 2.1;
          tg.fillStyle = petalColor;
          tg.strokeStyle = '#07170D';
          tg.lineWidth = 0.6;
          tg.beginPath();
          tg.arc(px, py, 1.4, 0, Math.PI * 2);
          tg.fill();
          tg.stroke();
        }
        tg.fillStyle = '#FFE066';
        tg.beginPath();
        tg.arc(0, 0, 1.15, 0, Math.PI * 2);
        tg.fill();
        tg.restore();
      };

      const drawOvergrownRail = (pts: readonly Vec2[], seedOffset: number, mirrorSign: 1 | -1): void => {
        if (pts.length < 2) return;
        tg.save();
        tg.lineCap = 'round';
        tg.lineJoin = 'round';

        const normals: Vec2[] = [];
        const tangents: Vec2[] = [];
        for (let i = 0; i < pts.length; i++) {
          const prev = pts[Math.max(0, i - 1)];
          const next = pts[Math.min(pts.length - 1, i + 1)];
          const dx = next.x - prev.x;
          const dy = next.y - prev.y;
          const len = Math.hypot(dx, dy) || 1;
          tangents.push({ x: dx / len, y: dy / len });
          normals.push({ x: -dy / len, y: dx / len });
        }

        // a) Uniform ~14px brass/wood cross-rungs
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

            tg.strokeStyle = '#07170D';
            tg.lineWidth = 3.6;
            tg.beginPath();
            tg.moveTo(x0, y0);
            tg.lineTo(x1, y1);
            tg.stroke();

            tg.strokeStyle = '#9C7430';
            tg.lineWidth = 1.9;
            tg.beginPath();
            tg.moveTo(x0, y0);
            tg.lineTo(x1, y1);
            tg.stroke();

            tg.strokeStyle = '#E8C560';
            tg.lineWidth = 0.75;
            tg.beginPath();
            tg.moveTo(x0, y0 - 0.6);
            tg.lineTo(x1, y1 - 0.6);
            tg.stroke();
          }
        }

        // b) Twin golden wireform rails with crisp bright top specular highlights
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
          tg.strokeStyle = '#07170D';
          tg.lineWidth = 4.6;
          tg.stroke();

          tg.strokeStyle = '#C9A84C';
          tg.lineWidth = 2.6;
          tg.stroke();

          traceRail(-0.35, -0.7);
          tg.strokeStyle = '#FFF6B8';
          tg.lineWidth = 1.1;
          tg.stroke();
        }

        // c) Curled open brass scroll finials at BOTH top exit and bottom entry (no top arches)
        const nStart = normals[0];
        const tStart = tangents[0];
        const angStart = Math.atan2(-tStart.y, -tStart.x);
        drawScrollFinial(pts[0].x - nStart.x * halfW, pts[0].y - nStart.y * halfW, angStart, -1);
        drawScrollFinial(pts[0].x + nStart.x * halfW, pts[0].y + nStart.y * halfW, angStart, 1);

        const last = pts.length - 1;
        const nEnd = normals[last];
        const tEnd = tangents[last];
        const angEnd = Math.atan2(tEnd.y, tEnd.x);
        drawScrollFinial(pts[last].x - nEnd.x * halfW, pts[last].y - nEnd.y * halfW, angEnd, -1);
        drawScrollFinial(pts[last].x + nEnd.x * halfW, pts[last].y + nEnd.y * halfW, angEnd, 1);

        // d) Layered weaving vine strands wrapping organically around both rails
        const vineSpecs = [
          { freq: 0.72, phase: 0.2, amp: halfW + 1.8, col: '#1D5E2F', w: 2.2 },
          { freq: 0.94, phase: 2.1, amp: halfW + 1.2, col: '#349448', w: 1.7 },
          { freq: 1.22, phase: 4.0, amp: halfW + 0.6, col: '#6AD16E', w: 1.1 },
        ];
        for (const vs of vineSpecs) {
          const traceVine = (): void => {
            tg.beginPath();
            for (let i = 1; i < pts.length - 1; i++) {
              const weave = Math.sin(i * vs.freq + vs.phase) * vs.amp * mirrorSign;
              const vx = pts[i].x + normals[i].x * weave;
              const vy = pts[i].y + normals[i].y * weave;
              if (i === 1) tg.moveTo(vx, vy);
              else tg.lineTo(vx, vy);
            }
          };
          traceVine();
          tg.strokeStyle = '#07170D';
          tg.lineWidth = vs.w + 1.4;
          tg.stroke();
          tg.strokeStyle = vs.col;
          tg.lineWidth = vs.w;
          tg.stroke();
        }

        // e) Mossy tufts hugging rungs and rail edges
        for (let i = 2; i < pts.length - 2; i += 3) {
          const r = hash2d(i + 5, seedOffset + 11);
          const side = r > 0.5 ? 1 : -1;
          const mx = pts[i].x + normals[i].x * (halfW * side + (r - 0.5) * 4);
          const my = pts[i].y + normals[i].y * (halfW * side + (r - 0.5) * 4);
          tg.fillStyle = r > 0.62 ? '#7AC758' : '#56A844';
          tg.strokeStyle = '#07170D';
          tg.lineWidth = 0.7;
          tg.beginPath();
          tg.ellipse(mx, my, 3.0 + r * 1.4, 1.8 + r * 0.7, r * Math.PI, 0, Math.PI * 2);
          tg.fill();
          tg.stroke();
        }

        // f) Outward-sweeping jagged fern fronds & paired leaf clusters
        const frondIndices = [4, 7, 10, 13, 16, 19, 22, 25, 28];
        for (const fi of frondIndices) {
          if (fi >= pts.length - 2) continue;
          const r = hash2d(fi + 2, seedOffset + 31);
          const baseSide = (fi % 2 === 0 ? -1 : 1) * mirrorSign;
          const outNx = normals[fi].x * baseSide;
          const outNy = normals[fi].y * baseSide;
          const fx = pts[fi].x + outNx * (halfW + 0.6);
          const fy = pts[fi].y + outNy * (halfW + 0.6);
          const outAng = Math.atan2(outNy, outNx) + (r - 0.5) * 0.55;
          const shade = fi % 3 === 0 ? '#1F6E38' : fi % 3 === 1 ? '#2E8E49' : '#48C26A';
          drawFernFrond(fx, fy, outAng, 9.5 + r * 5.0, shade);
        }

        // Secondary crisp paired leaves along the S-curve
        for (let i = 3; i < pts.length - 2; i += 2) {
          const r = hash2d(i * 3, seedOffset + 57);
          const side = (i % 4 === 3 ? 1 : -1) * mirrorSign;
          const lx = pts[i].x + normals[i].x * (halfW + 1.8) * side;
          const ly = pts[i].y + normals[i].y * (halfW + 1.8) * side;
          const tangAng = Math.atan2(tangents[i].y, tangents[i].x);
          tg.fillStyle = r > 0.55 ? '#8CE673' : '#48C26A';
          tg.strokeStyle = '#07170D';
          tg.lineWidth = 0.75;
          tg.beginPath();
          tg.ellipse(lx, ly, 3.2, 1.7, tangAng + side * 0.65, 0, Math.PI * 2);
          tg.fill();
          tg.stroke();
        }

        // g) Sparse small 5-petal pixel blossoms (pastel yellow, coral pink, lavender/blue)
        const blossomColors = ['#FFF08A', '#F28C9F', '#B5C7FF', '#FFF08A', '#F28C9F', '#B5C7FF'];
        const blossomIndices = [5, 11, 15, 20, 24, 29];
        blossomIndices.forEach((bi, bIdx) => {
          if (bi >= pts.length - 1) return;
          const side = (bIdx % 2 === 0 ? 1 : -1) * mirrorSign;
          const bx = pts[bi].x + normals[bi].x * (halfW + 1.6) * side;
          const by = pts[bi].y + normals[bi].y * (halfW + 1.6) * side;
          drawBlossom(bx, by, blossomColors[bIdx % blossomColors.length]);
        });

        tg.restore();
      };

      drawOvergrownRail(leftPts, 17, 1);
      drawOvergrownRail(rightPts, 43, -1);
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
      wrapVines = false,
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

      // Creeping emerald vines & pixel leaves wrapped gently around Vine Bridge
      if (wrapVines) {
        ctx.strokeStyle = '#2B7D3E';
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (let i = 0; i < pts.length; i++) {
          const prev = pts[Math.max(0, i - 1)];
          const next = pts[Math.min(pts.length - 1, i + 1)];
          const dx = next.x - prev.x;
          const dy = next.y - prev.y;
          const len = Math.hypot(dx, dy) || 1;
          const nx = -dy / len;
          const ny = dx / len;
          const weave = Math.sin(i * 0.95) * (halfW + 1.5);
          const vx = pts[i].x + nx * weave;
          const vy = pts[i].y + ny * weave;
          if (i === 0) ctx.moveTo(vx, vy);
          else ctx.lineTo(vx, vy);
        }
        ctx.stroke();

        for (let i = 2; i < pts.length - 2; i += 4) {
          const prev = pts[i - 1];
          const next = pts[i + 1];
          const dx = next.x - prev.x;
          const dy = next.y - prev.y;
          const len = Math.hypot(dx, dy) || 1;
          const nx = -dy / len;
          const ny = dx / len;
          const side = i % 8 === 2 ? 1 : -1;
          ctx.fillStyle = i % 8 === 2 ? '#6AD16E' : '#48C26A';
          ctx.strokeStyle = '#07170D';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.ellipse(
            pts[i].x + nx * (halfW + 2.5) * side,
            pts[i].y + ny * (halfW + 2.5) * side,
            3.6,
            2.1,
            Math.atan2(dy, dx) + side * 0.65,
            0,
            Math.PI * 2,
          );
          ctx.fill();
          ctx.stroke();
        }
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

    // 1. Pedestal3 Outer-Arch Canopy Skyway (antique brass rails + flared crown drop-mouth endcap)
    drawTwinWireform(engine.skywayPoints, '#C9A84C', 'rgba(140, 230, 115, 0.72)', skyGlow);
    if (engine.skywayPoints.length >= 2) {
      const endPt = engine.skywayPoints[engine.skywayPoints.length - 1];
      const prevPt = engine.skywayPoints[engine.skywayPoints.length - 2];
      const exitAngle = Math.atan2(endPt.y - prevPt.y, endPt.x - prevPt.x);
      ctx.save();
      ctx.translate(endPt.x, endPt.y);
      ctx.rotate(exitAngle);
      // Dark recessed drop-mouth throat
      ctx.fillStyle = '#0B2214';
      ctx.strokeStyle = '#07170D';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-2, -8.5);
      ctx.lineTo(6.5, -10.5);
      ctx.lineTo(6.5, 10.5);
      ctx.lineTo(-2, 8.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Flared antique-brass collar rim
      ctx.strokeStyle = skyGlow ? '#FFF6B8' : '#F2C94C';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(-2, -8.5);
      ctx.lineTo(6.5, -10.5);
      ctx.lineTo(6.5, 10.5);
      ctx.lineTo(-2, 8.5);
      ctx.stroke();
      ctx.restore();
    }

    // 2. Elevated Twin S-Curve Overgrown Botanical Railways (cached offscreen, zero shadowBlur)
    this.ensureRailwayCaches(engine);
    if (this.railwayTrackCache) {
      ctx.drawImage(this.railwayTrackCache, 0, 0);
    }

    // Live gold rail highlight pulse when active, flashing, or Combo-Primed
    if (vineGlow) {
      drawRailHighlightPulse(engine.vineBridgeLRPoints, vineRiding || engine.vineBridgeFlashMs > 0);
    }
    if (trellisGlow) {
      drawRailHighlightPulse(
        engine.sunbeamTrellisRLPoints,
        trellisRiding || engine.trellisFlashMs > 0,
      );
    }

    // Upward-pointing yellow entry arrows beneath both bottom mouths (no floating COMBO! circle)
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

    // 4. Open CenterNode Solar Prism Brass Rosette Ring at (161, 356)
    const prism = engine.solarPrismPos;
    const bloomFlash = Math.max(0, Math.min(1, sp.bloomFlashMs / 420));
    const prismActive = vinePrimed || trellisPrimed || bloomFlash > 0.05;
    ctx.save();
    ctx.translate(prism.x, prism.y);

    if (prismActive) {
      const rayAlpha = Math.max(bloomFlash, 0.42 + 0.28 * Math.sin(timeSec * 8));
      const rayCount = 12;
      ctx.save();
      ctx.rotate(timeSec * (bloomFlash > 0.1 ? 3.2 : 0.9));
      ctx.strokeStyle = `rgba(255, 246, 184, ${rayAlpha.toFixed(2)})`;
      ctx.lineWidth = bloomFlash > 0.1 ? 2.4 : 1.6;
      for (let i = 0; i < rayCount; i++) {
        const a = (i * Math.PI * 2) / rayCount;
        const rIn = prism.radius + 1;
        const rOut = prism.radius + (i % 2 === 0 ? 11 + bloomFlash * 8 : 6.5 + bloomFlash * 5);
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * rIn, Math.sin(a) * rIn);
        ctx.lineTo(Math.cos(a) * rOut, Math.sin(a) * rOut);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Open brass rosette petals framing the floor CenterNode without blocking sightlines
    ctx.save();
    ctx.rotate(timeSec * 0.28);
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      ctx.save();
      ctx.rotate(a);
      ctx.fillStyle = bloomFlash > 0.15 ? '#FFF6B8' : prismActive ? '#F2C94C' : '#C9A84C';
      ctx.strokeStyle = '#07170D';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.ellipse(prism.radius - 1.2, 0, 4.8, 2.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();

    ctx.strokeStyle = '#07170D';
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    ctx.arc(0, 0, prism.radius - 3.6, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = bloomFlash > 0.15 ? '#FFF6B8' : '#8CE673';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(0, 0, prism.radius - 3.6, 0, Math.PI * 2);
    ctx.stroke();

    // 10s combo window countdown arc
    if ((vinePrimed || trellisPrimed) && sp.windowMs > 0) {
      const pct = Math.max(0, Math.min(1, sp.windowMs / 10000));
      ctx.strokeStyle = '#FFF6B8';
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
