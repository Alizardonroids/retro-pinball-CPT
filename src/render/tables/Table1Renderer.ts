import {
  BALL_CONFIG,
  CANVAS_WIDTH,
  HUD_HEIGHT,
  PLAYFIELD_VIEW_HEIGHT,
  WORLD_HEIGHT,
  WORLD_WIDTH,
} from '../../config/constants';
import { PALETTE, TABLE_THEMES, type TableThemePalette } from '../../config/palette';
import type { Camera } from '../../game/Camera';
import type { GameState } from '../../game/GameState';
import type { Table1Engine } from '../../game/tables/Table1Engine';
import { TABLE1_SPECIMEN_BY_ID } from '../../game/Table1CompendiumData';
import type { FlipperEntity } from '../../game/types';
import { drawPinball } from '../BallRenderer';
import { drawCaptureEncounterFrame } from '../CaptureEncounterRenderer';
import { drawCenterStageOrb } from '../CenterStageOrbRenderer';
import { drawCrewSyncCoreIcon, drawCyberRouletteHub } from '../CrewSyncBallSprites';
import { drawEmblemBallSaver } from '../EmblemSaverRenderer';
import { drawPixelText, formatTimerClock } from '../PixelFont';
import { drawArcLetterPanel } from '../ArcLetterRenderer';
import { drawSpecimenSprite } from '../SpecimenSpriteRenderer';

export class Table1Renderer {
  render(
    ctx: CanvasRenderingContext2D,
    engine: Table1Engine,
    state: GameState,
    camera: Camera,
  ): void {
    ctx.save();

    // Clip strictly to the 360x576 playfield viewport below the 64px HUD
    ctx.beginPath();
    ctx.rect(0, HUD_HEIGHT, CANVAS_WIDTH, PLAYFIELD_VIEW_HEIGHT);
    ctx.clip();

    // Rounded integer camera transform prevents 1px pixel shimmer
    const translateX = Math.round(camera.shakeX);
    const translateY = HUD_HEIGHT - Math.round(camera.cameraY) + Math.round(camera.shakeY);
    ctx.translate(translateX, translateY);

    const t = TABLE_THEMES[state.theme];

    this.drawPlayfieldBase(ctx, engine, state, t);
    this.drawCenterWhirlpoolAndRoulette(ctx, engine, state, t);
    this.drawCenterCatchMode(ctx, engine, state, t);
    this.drawUnderwaterCave(ctx, engine, state, t);
    this.drawTopRolloverLanes(ctx, engine, state, t);
    this.drawBottomArcLanes(ctx, engine, t);
    this.drawOutlaneKickbacks(ctx, engine, state, t);
    this.drawSpinnerChargeMeter(ctx, engine, state, t);
    this.drawPlungerChute(ctx, engine, t);
    this.drawRampFloorShadow(ctx, engine, t);
    this.drawStaticWalls(ctx, engine, t);
    if (t.id === 'table1') {
      this.drawLowerApronReefForeground(ctx, t);
    }
    this.drawTopLanePosts(ctx, engine, state, t);
    this.drawPlungerGate(ctx, engine, t);
    this.drawItemShopBuilding(ctx, engine, state, t);
    this.drawItemShopCannon(ctx, engine, t);
    this.drawDropTargets(ctx, engine, state, t);
    this.drawSideBossA(ctx, engine, t);
    this.drawBoss1Core(ctx, engine, t);
    this.drawSlingshots(ctx, engine, t);
    this.drawReefKickers(ctx, engine, t);
    this.drawBumpers(ctx, engine, t);
    this.drawSpinner(ctx, engine, t);
    this.drawPlunger(ctx, engine, t);
    this.drawFlippers(ctx, engine, t);
    this.drawCenterDrainPin(ctx, engine, state, t);
    this.drawActiveBerry(ctx, engine, t);
    if (!state.upgradeModeActive) {
      this.drawTableBoss1Boss(ctx, engine, t);
    }

    // Layering: ball underneath elevated wireforms when on PLAYFIELD, inside jet tube / crystal skyway when elevated
    // (When swallowed inside the Underwater Cave, drawUnderwaterCave renders the ball right in front of CaveTarget!)
    if (engine.ballOnRamp) {
      this.drawWireformRamp(ctx, engine, state, t);
      this.drawBall(ctx, engine, state, true);
      this.drawJetTubeOverlay(ctx, engine, state, t);
      this.drawSkywayRampBase(ctx, engine, state, t);
      this.drawSkywayRampOverlay(ctx, engine, state, t);
    } else if (engine.skyway.active) {
      this.drawWireformRamp(ctx, engine, state, t);
      this.drawJetTubeOverlay(ctx, engine, state, t);
      this.drawSkywayRampBase(ctx, engine, state, t);
      this.drawBall(ctx, engine, state, true);
      this.drawSkywayRampOverlay(ctx, engine, state, t);
    } else {
      if (
        !engine.underwaterCave.ballInCave &&
        !engine.holeTargetCove.ballInHole &&
        !engine.rampGateGate.sideCatchActive &&
        !engine.whirlpool.ballCaptured &&
        !engine.catchMode.ballCaptured &&
        !engine.frenzyTarget.ballCaptured &&
        !engine.itemShop.cannonBallHeld
      ) {
        this.drawBall(ctx, engine, state, false);
      }
      this.drawWireformRamp(ctx, engine, state, t);
      this.drawJetTubeOverlay(ctx, engine, state, t);
      this.drawSkywayRampBase(ctx, engine, state, t);
      this.drawSkywayRampOverlay(ctx, engine, state, t);
    }

    this.drawRescueBoostFX(ctx, engine, t);

    this.drawRampGateRampGate(ctx, engine, state, t);

    if (state.theme === 'table1') {
      this.drawAmbientParticles(ctx, state, t);
    }

    this.drawScorePopups(ctx, state);

    ctx.restore();

    if (state.frenzyRemainingMs > 0) {
      this.drawDazzlingFrenzyOverlay(ctx, state);
    }
  }

  private drawPlayfieldBase(
    ctx: CanvasRenderingContext2D,
    engine: Table1Engine,
    state: GameState,
    t: TableThemePalette,
  ): void {
    // Playfield base
    ctx.fillStyle = t.base;
    ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);

    // Recessed main table surface inside outer walls (smooth true ellipse arch)
    ctx.fillStyle = t.recess;
    ctx.beginPath();
    ctx.moveTo(12, 868);
    ctx.lineTo(12, 180);
    ctx.ellipse(180, 180, 168, 166, 0, Math.PI, Math.PI * 2);
    ctx.lineTo(348, 868);
    ctx.closePath();
    ctx.fill();

    // Inner deck core panel
    ctx.fillStyle = t.panelCore;
    ctx.fillRect(20, 184, 286, 650);

    // Subtle animated drifting wave lines & concentric water ripples in Water Theme
    if (t.id === 'table1') {
      this.drawWaterDeckSurface(ctx, t);
    }

    // Recessed left orbit lane track
    ctx.fillStyle = t.recess;
    ctx.fillRect(14, 186, 48, 224);

    // Recessed plunger lane channel
    ctx.fillStyle = t.recess;
    ctx.fillRect(320, 178, 28, 680);

    // Recessed inlanes & outlanes shading
    ctx.fillStyle = t.recess;
    ctx.fillRect(14, 626, 24, 170);
    ctx.fillRect(42, 626, 28, 134);
    ctx.fillRect(252, 626, 28, 134);
    ctx.fillRect(284, 626, 24, 170);

    // Seabed seaweed tufts, scallop shells, conches, sand dollars & starfish across Water-Table deck
    if (t.id === 'table1') {
      this.drawTableSeaweedAndShells(ctx, t);
    }

    // Centerpiece ball emblem & integrated multiplier lamps
    this.drawCenterTableArt(ctx, state, t);

    // Center ramp entrance arrows (pulses golden MART when Sunken Pirate Ship Treasure Chest is open!)
    const martOpen = state.itemShopOpen;
    const martPulse = Math.floor(performance.now() / 160) % 2 === 0;
    this.drawChevronUp(
      ctx,
      196,
      372,
      martOpen ? (martPulse ? '#F4C852' : t.accentSecondary) : t.accentPrimary,
    );
    this.drawChevronUp(
      ctx,
      196,
      358,
      martOpen ? (martPulse ? t.white : '#F4C852') : t.white,
    );
    drawPixelText(
      ctx,
      martOpen ? 'ARMORY' : 'RAMP',
      196,
      384,
      martOpen ? '#F4C852' : t.accentPrimary,
      1,
      'center',
    );

    // 3-pip Hydro Tube Loop counter below RAMP (3 loops -> TableBoss1 Boss!)
    const rampPipsFilled =
      engine.tableBoss1Boss.phase !== 'IDLE' ? 3 : state.hydroLoopCount;
    const tableBoss1BossActive = engine.tableBoss1Boss.phase !== 'IDLE';
    const rampPipPulse = Math.floor(performance.now() / 150) % 2 === 0;
    for (let i = 0; i < 3; i++) {
      const px = 188 + i * 8;
      const py = 396;
      const lit = i < rampPipsFilled;
      ctx.fillStyle = t.outline;
      ctx.beginPath();
      ctx.arc(px, py, 2.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = lit
        ? tableBoss1BossActive && rampPipPulse
          ? '#FFF6B8'
          : '#6CD6DC'
        : '#122E40';
      ctx.beginPath();
      ctx.arc(px, py, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }

    // Left spinner lane arrows
    this.drawChevronUp(ctx, 38, 376, t.accentSecondary);
    this.drawChevronUp(ctx, 38, 362, state.skillShotRemainingMs > 0 ? t.white : t.accentSecondary);
    drawPixelText(ctx, 'SPIN', 38, 390, t.accentSecondary, 1, 'center');

    // HoleTarget coral reef bank label (mid-right)
    drawPixelText(ctx, '3X BANK', 252, 480, t.accentSecondary, 1, 'center');

    // Animated lower basin caustic web, sunbeam shafts behind EMBLEM 01 & rising ambient bubbles
    if (t.id === 'table1') {
      this.drawLowerPlayfieldAtmosphere(ctx, t);
    }

    // Unified EMBLEM 01 Ball Saver Gauge centered below the A-P-E-X arc
    drawEmblemBallSaver(ctx, { tableId: 'table1', state, nowMs: performance.now() });

    // Smooth outer cabinet arch trim
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.strokeStyle = t.accentPrimary;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(12, 868);
    ctx.lineTo(12, 180);
    ctx.ellipse(180, 180, 168, 166, 0, Math.PI, Math.PI * 2);
    ctx.lineTo(348, 868);
    ctx.stroke();

    // Inner dark outline on cabinet trim
    ctx.strokeStyle = t.outline;
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  private drawWaterDeckSurface(ctx: CanvasRenderingContext2D, t: TableThemePalette): void {
    const time = performance.now() * 0.0012;
    ctx.save();
    ctx.beginPath();
    ctx.rect(20, 184, 286, 650);
    ctx.clip();

    // Soft drifting matte wave lines across the ocean-slate floor
    ctx.strokeStyle = t.waveLine;
    ctx.lineWidth = 1.5;
    for (let row = 0; row < 11; row++) {
      const baseY = 212 + row * 56;
      const phase = time + row * 0.9;
      ctx.beginPath();
      for (let x = 22; x <= 304; x += 18) {
        const wy = baseY + Math.sin(x * 0.045 + phase) * 3.5;
        if (x === 22) ctx.moveTo(x, wy);
        else ctx.lineTo(x, wy);
      }
      ctx.stroke();
    }

    // Subtle slow concentric water ripples expanding around centerpiece Pinball
    ctx.strokeStyle = t.rippleStroke;
    ctx.lineWidth = 1.25;
    for (let ring = 0; ring < 2; ring++) {
      const prog = ((time * 0.22 + ring * 0.5) % 1);
      const rad = 66 + prog * 46;
      ctx.globalAlpha = (1 - prog) * 0.45;
      ctx.beginPath();
      ctx.arc(161, 466, rad, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  private drawTableSeaweedAndShells(ctx: CanvasRenderingContext2D, t: TableThemePalette): void {
    const now = performance.now();
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    const drawSeaweedTuft = (
      x: number,
      y: number,
      blades: readonly { angle: number; len: number; w: number; light?: boolean }[],
      phaseOff: number,
    ): void => {
      // Soft seabed root pebble shadow
      ctx.fillStyle = '#0D2638';
      ctx.beginPath();
      ctx.ellipse(x, y + 2, 9, 3.2, 0, 0, Math.PI * 2);
      ctx.fill();
      for (let i = 0; i < blades.length; i++) {
        const b = blades[i];
        const sway = Math.sin(now * 0.002 + phaseOff + i * 1.1) * 0.09;
        this.drawKelpBlade(
          ctx,
          x + (i - (blades.length - 1) * 0.5) * 3.5,
          y,
          b.angle,
          b.len,
          b.w,
          sway,
          b.light ? '#257054' : '#18503E',
          b.light ? '#4CAE7E' : '#318564',
          t.outline,
        );
      }
    };

    // 1. Swaying Seaweed Clusters tucked gracefully along open playfield margins & seabed corners
    drawSeaweedTuft(
      34,
      206,
      [
        { angle: -1.72, len: 24, w: 4.5 },
        { angle: -1.35, len: 28, w: 5.0, light: true },
        { angle: -1.02, len: 20, w: 4.2 },
      ],
      0.3,
    );
    drawSeaweedTuft(
      292,
      258,
      [
        { angle: -2.05, len: 22, w: 4.4 },
        { angle: -1.68, len: 29, w: 5.2, light: true },
        { angle: -1.32, len: 21, w: 4.0 },
      ],
      1.7,
    );
    drawSeaweedTuft(
      294,
      324,
      [
        { angle: -1.92, len: 20, w: 4.2 },
        { angle: -1.52, len: 25, w: 4.6, light: true },
      ],
      2.6,
    );
    drawSeaweedTuft(
      290,
      512,
      [
        { angle: -1.96, len: 21, w: 4.3 },
        { angle: -1.58, len: 26, w: 4.8, light: true },
        { angle: -1.24, len: 18, w: 3.9 },
      ],
      3.4,
    );
    drawSeaweedTuft(
      110,
      374,
      [
        { angle: -1.82, len: 19, w: 4.0 },
        { angle: -1.42, len: 23, w: 4.5, light: true },
      ],
      4.1,
    );
    drawSeaweedTuft(
      238,
      588,
      [
        { angle: -1.88, len: 18, w: 3.9 },
        { angle: -1.46, len: 22, w: 4.3, light: true },
      ],
      5.0,
    );
    drawSeaweedTuft(
      34,
      834,
      [
        { angle: -1.42, len: 22, w: 4.5 },
        { angle: -1.05, len: 26, w: 4.8, light: true },
      ],
      0.9,
    );
    drawSeaweedTuft(
      286,
      834,
      [
        { angle: -2.08, len: 26, w: 4.8, light: true },
        { angle: -1.72, len: 22, w: 4.5 },
      ],
      2.1,
    );

    // 2. Crisp Retro Scallop Shells, Spiral Conches, Sand Dollars & Starfish across the seabed
    const drawScallop = (x: number, y: number, rot: number, fill: string, hi: string, sc = 1): void => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rot);
      ctx.scale(sc, sc);
      ctx.beginPath();
      ctx.moveTo(0, 4.5);
      ctx.quadraticCurveTo(-7.5, 1.5, -6.5, -3.5);
      ctx.quadraticCurveTo(-3, -6.5, 0, -5.8);
      ctx.quadraticCurveTo(3, -6.5, 6.5, -3.5);
      ctx.quadraticCurveTo(7.5, 1.5, 0, 4.5);
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.strokeStyle = t.outline;
      ctx.lineWidth = 1.1;
      ctx.stroke();

      // Fan ribs
      ctx.strokeStyle = hi;
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(0, 3.2);
      ctx.lineTo(-3.6, -3.2);
      ctx.moveTo(0, 3.2);
      ctx.lineTo(0, -4.4);
      ctx.moveTo(0, 3.2);
      ctx.lineTo(3.6, -3.2);
      ctx.stroke();
      ctx.restore();
    };

    const drawConch = (x: number, y: number, rot: number, fill: string, stripe: string): void => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rot);
      ctx.beginPath();
      ctx.moveTo(-7, 0);
      ctx.quadraticCurveTo(-3, -5.5, 4, -3.5);
      ctx.quadraticCurveTo(8, -1.5, 8.5, 0.5);
      ctx.quadraticCurveTo(5, 4.5, -2.5, 4.2);
      ctx.quadraticCurveTo(-6.5, 3, -7, 0);
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.strokeStyle = t.outline;
      ctx.lineWidth = 1.1;
      ctx.stroke();

      // Spiral ridge bands
      ctx.strokeStyle = stripe;
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.moveTo(-2.5, -3.5);
      ctx.quadraticCurveTo(-1, 0, -2.5, 3.4);
      ctx.moveTo(1.8, -3.2);
      ctx.quadraticCurveTo(3.2, 0, 1.5, 3.1);
      ctx.stroke();
      ctx.restore();
    };

    const drawSandDollar = (x: number, y: number, r = 5.4): void => {
      ctx.save();
      ctx.translate(x, y);
      ctx.fillStyle = '#D7D5C4';
      ctx.strokeStyle = t.outline;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#9E9B89';
      ctx.lineWidth = 0.9;
      for (let i = 0; i < 5; i++) {
        const a = (i * Math.PI * 2) / 5 - Math.PI / 2;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a) * (r * 0.65), Math.sin(a) * (r * 0.65));
        ctx.stroke();
      }
      ctx.restore();
    };

    const drawStarfish = (x: number, y: number, rot: number, fill: string, r = 5.6): void => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rot);
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = (i * Math.PI) / 5 - Math.PI / 2;
        const rad = i % 2 === 0 ? r : r * 0.44;
        if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
        else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
      }
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.strokeStyle = t.outline;
      ctx.lineWidth = 1.05;
      ctx.stroke();
      ctx.restore();
    };

    // Upper-left & mid-left seabed shells
    drawScallop(36, 256, -0.35, '#E3A4A0', '#F5D5D0', 0.95);
    drawConch(44, 424, 0.4, '#E8C97E', '#B5893D');
    drawSandDollar(114, 548, 5.2);
    drawScallop(136, 368, 0.28, '#D7C4E6', '#EFE6F7', 0.88);

    // Mid-right open ocean floor shells (below Pirate Ship & around HoleTarget Reef)
    drawScallop(268, 258, 0.3, '#E8C97E', '#FAF0CE', 1.0);
    drawStarfish(282, 286, 0.4, '#DF6C58', 5.4);
    drawConch(270, 316, -0.45, '#E3A4A0', '#B36763');
    drawSandDollar(276, 514, 5.5);
    drawScallop(250, 584, -0.25, '#A9D6D9', '#E0F4F5', 0.92);

    ctx.restore();
  }

  private drawLowerPlayfieldAtmosphere(ctx: CanvasRenderingContext2D, t: TableThemePalette): void {
    const now = performance.now();
    const time = now * 0.001;

    ctx.save();
    ctx.beginPath();
    ctx.rect(12, 594, 300, 276);
    ctx.clip();

    // 1. Five soft breathing diagonal sunbeams descending behind the EMBLEM 01 saver
    const rayConfigs = [
      { topX: 118, topW: 16, botX: 72, botW: 38, alpha: 0.055, phase: 0.0 },
      { topX: 138, topW: 20, botX: 118, botW: 44, alpha: 0.072, phase: 1.1 },
      { topX: 161, topW: 24, botX: 161, botW: 54, alpha: 0.088, phase: 2.2 },
      { topX: 184, topW: 20, botX: 204, botW: 44, alpha: 0.072, phase: 3.3 },
      { topX: 204, topW: 16, botX: 250, botW: 38, alpha: 0.055, phase: 4.4 },
    ];
    for (const r of rayConfigs) {
      const sway = Math.sin(time * 0.55 + r.phase) * 5.0;
      const breathe = 0.78 + 0.22 * Math.sin(time * 0.9 + r.phase * 0.8);
      const grad = ctx.createLinearGradient(0, 596, 0, 768);
      grad.addColorStop(0, `rgba(124, 236, 250, ${(r.alpha * breathe).toFixed(3)})`);
      grad.addColorStop(0.55, `rgba(82, 206, 232, ${(r.alpha * 0.45 * breathe).toFixed(3)})`);
      grad.addColorStop(1, 'rgba(82, 206, 232, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(r.topX - r.topW * 0.5 + sway * 0.35, 596);
      ctx.lineTo(r.topX + r.topW * 0.5 + sway * 0.35, 596);
      ctx.lineTo(r.botX + r.botW * 0.5 + sway, 768);
      ctx.lineTo(r.botX - r.botW * 0.5 + sway, 768);
      ctx.closePath();
      ctx.fill();
    }

    // 2. Translucent turquoise underwater caustic / ripple web drifting across the lower basin
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const d1 = Math.sin(time * 0.72) * 5.5;
    const d2 = Math.cos(time * 0.64) * 4.5;
    const d3 = Math.sin(time * 0.58 + 1.4) * 4.0;
    const causticPaths: readonly (readonly [number, number])[][] = [
      // Upper-mid basin web below slingshots & saver
      [
        [16, 738 + d2 * 0.5],
        [58, 728 + d1 * 0.6],
        [98, 742 - d2 * 0.5],
        [136, 724 + d3 * 0.7],
        [161, 744 + d1 * 0.4],
        [192, 722 - d3 * 0.6],
        [228, 740 + d2 * 0.6],
        [268, 728 - d1 * 0.5],
        [308, 740 + d3 * 0.5],
      ],
      // Connecting vertical-ish branching veins
      [
        [98, 742 - d2 * 0.5],
        [84, 766 + d3 * 0.5],
        [114, 782 - d1 * 0.4],
        [148, 768 + d2 * 0.6],
        [161, 744 + d1 * 0.4],
      ],
      [
        [228, 740 + d2 * 0.6],
        [240, 766 - d3 * 0.5],
        [208, 782 + d1 * 0.4],
        [176, 768 - d2 * 0.6],
        [161, 744 + d1 * 0.4],
      ],
      // Lower central ripple veins behind drain pin
      [
        [114, 782 - d1 * 0.4],
        [134, 808 + d2 * 0.5],
        [161, 796 - d3 * 0.5],
        [188, 808 - d2 * 0.5],
        [208, 782 + d1 * 0.4],
      ],
      // Subtle floor web left/right of flippers
      [
        [20, 760 + d1 * 0.4],
        [54, 774 - d3 * 0.4],
        [84, 766 + d3 * 0.5],
      ],
      [
        [304, 760 - d1 * 0.4],
        [270, 774 + d3 * 0.4],
        [240, 766 - d3 * 0.5],
      ],
      // Wide lower floor caustic arc above apron
      [
        [18, 846 + d3 * 0.4],
        [68, 856 - d2 * 0.5],
        [118, 842 + d1 * 0.4],
        [161, 856 - d3 * 0.4],
        [204, 842 - d1 * 0.4],
        [254, 856 + d2 * 0.5],
        [304, 846 - d3 * 0.4],
      ],
      // Upper caustic tendrils framing the slingshots
      [
        [16, 628 + d2 * 0.5],
        [46, 616 - d1 * 0.4],
        [82, 626 + d3 * 0.4],
        [124, 608 - d2 * 0.5],
      ],
      [
        [306, 628 - d2 * 0.5],
        [276, 616 + d1 * 0.4],
        [240, 626 - d3 * 0.4],
        [198, 608 + d2 * 0.5],
      ],
    ];

    // Secondary soft wide halo stroke
    ctx.strokeStyle = 'rgba(64, 198, 224, 0.065)';
    ctx.lineWidth = 4.2;
    for (const pts of causticPaths) {
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) {
        const prev = pts[i - 1];
        const curr = pts[i];
        const mx = (prev[0] + curr[0]) * 0.5;
        const my = (prev[1] + curr[1]) * 0.5;
        ctx.quadraticCurveTo(prev[0], prev[1], mx, my);
      }
      ctx.lineTo(pts[pts.length - 1][0], pts[pts.length - 1][1]);
      ctx.stroke();
    }

    // Crisp bright turquoise filament web
    ctx.strokeStyle = 'rgba(104, 232, 246, 0.13)';
    ctx.lineWidth = 1.4;
    for (const pts of causticPaths) {
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) {
        const prev = pts[i - 1];
        const curr = pts[i];
        const mx = (prev[0] + curr[0]) * 0.5;
        const my = (prev[1] + curr[1]) * 0.5;
        ctx.quadraticCurveTo(prev[0], prev[1], mx, my);
      }
      ctx.lineTo(pts[pts.length - 1][0], pts[pts.length - 1][1]);
      ctx.stroke();
    }

    // 3. Tiny rising ambient underwater bubbles above LampA outlane bays & near flipper basin
    const bubbleSpecs = [
      // Left outlane LampA stream
      { x: 24, baseY: 752, span: 44, r: 2.3, speed: 14, phase: 0.0 },
      { x: 29, baseY: 748, span: 42, r: 1.5, speed: 18, phase: 1.6 },
      { x: 21, baseY: 742, span: 36, r: 1.9, speed: 12, phase: 3.1 },
      { x: 27, baseY: 738, span: 34, r: 1.2, speed: 21, phase: 4.5 },
      // Right outlane LampA stream
      { x: 296, baseY: 752, span: 44, r: 2.2, speed: 15, phase: 0.9 },
      { x: 291, baseY: 748, span: 40, r: 1.6, speed: 19, phase: 2.3 },
      { x: 300, baseY: 742, span: 36, r: 1.9, speed: 13, phase: 3.8 },
      { x: 294, baseY: 738, span: 34, r: 1.2, speed: 20, phase: 5.0 },
      // Subtle lower basin bubbles flanking flippers
      { x: 96, baseY: 774, span: 34, r: 1.5, speed: 13, phase: 1.2 },
      { x: 103, baseY: 778, span: 32, r: 1.1, speed: 16, phase: 3.4 },
      { x: 224, baseY: 774, span: 34, r: 1.5, speed: 14, phase: 2.0 },
      { x: 217, baseY: 778, span: 32, r: 1.1, speed: 17, phase: 4.1 },
    ];
    for (const b of bubbleSpecs) {
      const prog = ((time * (b.speed / b.span) + b.phase * 0.27) % 1);
      const by = b.baseY - prog * b.span;
      const bx = b.x + Math.sin(time * 2.1 + b.phase) * 2.2;
      const alpha = Math.sin(prog * Math.PI) * 0.58;
      if (alpha <= 0.04) continue;
      ctx.globalAlpha = alpha;
      ctx.fillStyle = 'rgba(128, 240, 252, 0.22)';
      ctx.strokeStyle = '#9BF4FC';
      ctx.lineWidth = 0.85;
      ctx.beginPath();
      ctx.arc(bx, by, b.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = t.white;
      ctx.fillRect(Math.round(bx - b.r * 0.4), Math.round(by - b.r * 0.4), 1, 1);
    }

    ctx.globalAlpha = 1;
    ctx.restore();
  }

  private drawLowerApronReefForeground(ctx: CanvasRenderingContext2D, t: TableThemePalette): void {
    const now = performance.now();
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    const drawSeabedShadow = (x: number, y: number, rx: number, ry: number): void => {
      ctx.fillStyle = 'rgba(7, 20, 32, 0.58)';
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
    };

    const drawPebble = (x: number, y: number, rx: number, ry: number, fill: string, hi: string): void => {
      ctx.fillStyle = fill;
      ctx.strokeStyle = t.outline;
      ctx.lineWidth = 0.95;
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = hi;
      ctx.beginPath();
      ctx.ellipse(x - rx * 0.22, y - ry * 0.28, rx * 0.45, ry * 0.32, -0.2, 0, Math.PI * 2);
      ctx.fill();
    };

    const drawCoralBranch = (
      x: number,
      y: number,
      sc: number,
      flipX: number,
      fill: string,
      hi: string,
    ): void => {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(sc * flipX, sc);
      ctx.strokeStyle = t.outline;
      ctx.lineWidth = 4.6;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(-2, -9, -6, -16);
      ctx.moveTo(-3, -10);
      ctx.quadraticCurveTo(-9, -12, -12, -17);
      ctx.moveTo(-1, -7);
      ctx.quadraticCurveTo(5, -12, 6, -19);
      ctx.moveTo(3, -13);
      ctx.quadraticCurveTo(9, -15, 11, -18);
      ctx.stroke();

      ctx.strokeStyle = fill;
      ctx.lineWidth = 2.8;
      ctx.stroke();

      ctx.strokeStyle = hi;
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.moveTo(-1.5, -2);
      ctx.quadraticCurveTo(-3, -9, -6, -15.5);
      ctx.moveTo(-0.5, -8);
      ctx.quadraticCurveTo(4.2, -12, 5.8, -18.2);
      ctx.stroke();
      ctx.restore();
    };

    const drawAnemonePuff = (x: number, y: number, r: number, fill: string, tip: string): void => {
      ctx.save();
      ctx.translate(x, y);
      const count = 7;
      for (let i = 0; i < count; i++) {
        const a = Math.PI + (i / (count - 1)) * Math.PI;
        const sway = Math.sin(now * 0.0028 + i * 0.9 + x * 0.08) * 0.12;
        const tx = Math.cos(a + sway) * r;
        const ty = Math.sin(a + sway) * r * 0.95;
        ctx.strokeStyle = t.outline;
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * r * 0.25, 0);
        ctx.lineTo(tx, ty);
        ctx.stroke();
        ctx.strokeStyle = fill;
        ctx.lineWidth = 1.8;
        ctx.stroke();
        ctx.fillStyle = tip;
        ctx.beginPath();
        ctx.arc(tx, ty, 1.15, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    };

    const drawBrainCoral = (x: number, y: number, rx: number, ry: number, fill: string, ridge: string): void => {
      ctx.save();
      ctx.translate(x, y);
      ctx.fillStyle = fill;
      ctx.strokeStyle = t.outline;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, Math.PI, Math.PI * 2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = ridge;
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.arc(-rx * 0.35, -ry * 0.35, rx * 0.22, 0.2, Math.PI * 1.1);
      ctx.moveTo(rx * 0.05, -ry * 0.7);
      ctx.quadraticCurveTo(rx * 0.38, -ry * 0.48, rx * 0.18, -ry * 0.18);
      ctx.stroke();
      ctx.restore();
    };

    const drawScallop = (x: number, y: number, rot: number, fill: string, hi: string, sc = 1): void => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rot);
      ctx.scale(sc, sc);
      ctx.beginPath();
      ctx.moveTo(0, 4.5);
      ctx.quadraticCurveTo(-7.2, 1.4, -6.2, -3.5);
      ctx.quadraticCurveTo(-2.8, -6.4, 0, -5.6);
      ctx.quadraticCurveTo(2.8, -6.4, 6.2, -3.5);
      ctx.quadraticCurveTo(7.2, 1.4, 0, 4.5);
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.strokeStyle = t.outline;
      ctx.lineWidth = 1.05;
      ctx.stroke();
      ctx.strokeStyle = hi;
      ctx.lineWidth = 0.85;
      ctx.beginPath();
      ctx.moveTo(0, 3.0);
      ctx.lineTo(-3.2, -3.0);
      ctx.moveTo(0, 3.0);
      ctx.lineTo(0, -4.1);
      ctx.moveTo(0, 3.0);
      ctx.lineTo(3.2, -3.0);
      ctx.stroke();
      ctx.restore();
    };

    const drawConch = (x: number, y: number, rot: number, fill: string, stripe: string): void => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rot);
      ctx.beginPath();
      ctx.moveTo(-6.8, 0);
      ctx.quadraticCurveTo(-2.8, -5.2, 3.8, -3.2);
      ctx.quadraticCurveTo(7.6, -1.4, 8.2, 0.5);
      ctx.quadraticCurveTo(4.8, 4.2, -2.4, 4.0);
      ctx.quadraticCurveTo(-6.2, 2.8, -6.8, 0);
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.strokeStyle = t.outline;
      ctx.lineWidth = 1.05;
      ctx.stroke();
      ctx.strokeStyle = stripe;
      ctx.lineWidth = 0.95;
      ctx.beginPath();
      ctx.moveTo(-2.2, -3.2);
      ctx.quadraticCurveTo(-0.8, 0, -2.2, 3.2);
      ctx.moveTo(1.8, -3.0);
      ctx.quadraticCurveTo(3.0, 0, 1.5, 2.9);
      ctx.stroke();
      ctx.restore();
    };

    const drawStarfish = (x: number, y: number, rot: number, fill: string, hi: string, r = 5.4): void => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rot);
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = (i * Math.PI) / 5 - Math.PI / 2;
        const rad = i % 2 === 0 ? r : r * 0.43;
        if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
        else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
      }
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.strokeStyle = t.outline;
      ctx.lineWidth = 1.0;
      ctx.stroke();
      ctx.fillStyle = hi;
      ctx.beginPath();
      ctx.arc(0, 0, 1.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };

    const drawKelpCluster = (
      x: number,
      y: number,
      blades: readonly { angle: number; len: number; w: number; light?: boolean }[],
      phaseOff: number,
    ): void => {
      for (let i = 0; i < blades.length; i++) {
        const b = blades[i];
        const sway = Math.sin(now * 0.0019 + phaseOff + i * 1.15) * 0.075;
        this.drawKelpBlade(
          ctx,
          x + (i - (blades.length - 1) * 0.5) * 3.6,
          y,
          b.angle,
          b.len,
          b.w,
          sway,
          b.light ? '#2A7F5E' : '#18523E',
          b.light ? '#56C48D' : '#338A68',
          t.outline,
        );
      }
    };

    // Dark seabed sand shadows beneath both apron flora shelves
    drawSeabedShadow(56, 850, 44, 14);
    drawSeabedShadow(266, 850, 44, 14);

    // === LEFT APRON REEF FLORA (hugging (12,794)->(118,856), clear of flippers & LampA) ===
    // Teal & coral accents sprouting along the sloped rail
    drawCoralBranch(28, 822, 0.85, 1, '#E06B65', '#F7B4AC');
    drawCoralBranch(58, 830, 0.92, -1, '#428C96', '#88D4DB');
    drawBrainCoral(68, 836, 9, 7, '#EA8B7B', '#FAD0C4');
    drawAnemonePuff(86, 845, 7.5, '#E490A4', '#FFD4E0');
    drawCoralBranch(97, 844, 0.65, 1, '#3B8A72', '#7ED4B8');

    // Tall swaying kelp clusters anchored along left corner & seabed edge
    drawKelpCluster(
      34,
      834,
      [
        { angle: -1.85, len: 28, w: 4.5 },
        { angle: -1.52, len: 36, w: 5.0, light: true },
        { angle: -1.2, len: 30, w: 4.4 },
      ],
      0.4,
    );
    drawKelpCluster(
      48,
      842,
      [
        { angle: -1.68, len: 24, w: 4.0 },
        { angle: -1.32, len: 28, w: 4.4, light: true },
      ],
      1.6,
    );

    // Left foreground pebbles, shells & starfish resting cleanly flanking NUDGE
    drawPebble(24, 846, 5.5, 3.2, '#4A6170', '#7B98A8');
    drawPebble(38, 858, 6.2, 3.6, '#5D7380', '#8EA8B5');
    drawPebble(68, 862, 4.8, 2.8, '#8C7B65', '#BBA689');
    drawPebble(100, 858, 6.5, 3.8, '#627685', '#96AEB8');
    drawScallop(44, 840, -0.35, '#EBADAF', '#FDE2E3', 0.9);
    drawConch(56, 854, 0.28, '#EBC76E', '#B58833');
    drawStarfish(78, 854, -0.3, '#DF5C4E', '#FFABA0', 5.2);

    // === RIGHT APRON REEF FLORA (mirrored around x = 161, hugging (310,794)->(204,856)) ===
    drawCoralBranch(294, 822, 0.85, -1, '#E06B65', '#F7B4AC');
    drawCoralBranch(266, 828, 0.95, 1, '#E06B65', '#F7B4AC');
    drawBrainCoral(252, 834, 8.5, 6.5, '#D8A24A', '#F7D794');
    drawAnemonePuff(234, 844, 7.2, '#EB9F5E', '#FFE2BC');
    drawCoralBranch(222, 844, 0.65, -1, '#3B8A72', '#7ED4B8');

    drawKelpCluster(
      286,
      834,
      [
        { angle: -1.94, len: 30, w: 4.4 },
        { angle: -1.62, len: 36, w: 5.0, light: true },
        { angle: -1.28, len: 28, w: 4.5 },
      ],
      2.1,
    );
    drawKelpCluster(
      272,
      842,
      [
        { angle: -1.82, len: 28, w: 4.4, light: true },
        { angle: -1.46, len: 24, w: 4.0 },
      ],
      3.5,
    );

    // Right foreground pebbles, shells & starfish resting cleanly flanking NUDGE
    drawPebble(298, 846, 5.5, 3.2, '#4A6170', '#7B98A8');
    drawPebble(284, 858, 6.0, 3.5, '#8C7B65', '#BBA689');
    drawPebble(254, 862, 5.0, 2.9, '#5D7380', '#8EA8B5');
    drawPebble(222, 858, 6.5, 3.8, '#627685', '#96AEB8');
    drawScallop(276, 840, 0.35, '#EBADAF', '#FDE2E3', 0.9);
    drawConch(246, 854, -0.32, '#E6B89C', '#A66F52');
    drawStarfish(258, 846, 0.25, '#DF5C4E', '#FFABA0', 4.6);
    drawStarfish(272, 856, -0.4, '#F2C94C', '#FFF0B3', 5.4);

    ctx.restore();
  }

  private drawCenterTableArt(
    ctx: CanvasRenderingContext2D,
    state: GameState,
    t: TableThemePalette,
  ): void {
    const cx = 161;
    const cy = 466;
    const radius = 56;

    // Clean matte retro Pinball stage centerpiece (no multiplier lamps)
    drawCenterStageOrb(ctx, {
      cx,
      cy,
      radius,
      theme: state.getBallColorTheme(),
      recessColor: t.recess,
      rimColor: t.accentPrimaryDark,
      outlineColor: t.outline,
    });

    // Extra ball indicator bar neatly centered below the Pinball centerpiece
    const ebLit = state.extraBallAwarded;
    const ebY = cy + radius + 12;
    ctx.fillStyle = ebLit ? t.accentSecondary : t.recess;
    ctx.fillRect(Math.round(cx - 32), Math.round(ebY), 64, 13);
    ctx.strokeStyle = ebLit ? t.white : t.accentSecondaryDark;
    ctx.lineWidth = 1;
    ctx.strokeRect(Math.round(cx - 32) + 0.5, Math.round(ebY) + 0.5, 63, 12);
    drawPixelText(
      ctx,
      '25K XTRA',
      cx,
      ebY + 4,
      ebLit ? t.white : t.muted,
      1,
      'center',
    );

    // Skill shot indicator near top arch (cleanly positioned above the raised top lanes)
    if (state.skillShotRemainingMs > 0) {
      const blink = Math.floor(state.skillShotRemainingMs / 120) % 2 === 0;
      if (blink) {
        drawPixelText(ctx, 'SKILL SHOT', 161, 34, t.accentSecondary, 1, 'center', t.outline);
      }
    }
  }

  private drawCenterWhirlpoolAndRoulette(
    ctx: CanvasRenderingContext2D,
    engine: Table1Engine,
    state: GameState,
    t: TableThemePalette,
  ): void {
    const wp = engine.whirlpool;
    if (wp.phase === 'IDLE') return;
    if (wp.phase === 'ACTIVE' && (engine.catchMode.phase !== 'IDLE' || state.upgradeModeActive)) return;

    const cx = wp.x;
    const cy = wp.y;
    const r = 55;
    const now = performance.now();
    const pulse = Math.floor(now / 150) % 2 === 0;

    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    if (wp.phase === 'ACTIVE' || wp.phase === 'SUCKING' || wp.phase === 'SPITTING') {
      // === SWIRLING OCEAN WHIRLPOOL VORTEX INSIDE THE LARGE CENTERPIECE pinball ===
      // Outer inviting glowing turquoise suction halo
      ctx.strokeStyle = pulse ? PALETTE.WHITE : '#4FB3BF';
      ctx.lineWidth = wp.phase === 'ACTIVE' ? 2.6 : 3.4;
      ctx.globalAlpha = wp.phase === 'ACTIVE' ? 0.85 : 1;
      ctx.beginPath();
      ctx.arc(cx, cy, r + 4, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;

      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.clip();

      // Deep oceanic vortex backdrop (blends cleanly over centerpiece Pinball)
      ctx.fillStyle = wp.flashMs > 0 ? '#185978' : '#0B2B44';
      ctx.globalAlpha = wp.phase === 'ACTIVE' ? 0.84 : 0.94;
      ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
      ctx.globalAlpha = 1;

      // Concentric depth rings pulling inward
      const ringRadii = [48, 36, 24, 14];
      const ringColors = ['#134968', '#1B6688', '#0D3654', '#041220'];
      for (let i = 0; i < ringRadii.length; i++) {
        const wobble = Math.sin(wp.spinPhase * 2 + i * 1.4) * 1.6;
        ctx.fillStyle = ringColors[i];
        ctx.beginPath();
        ctx.arc(cx, cy, ringRadii[i] + wobble, 0, Math.PI * 2);
        ctx.fill();
      }

      // 4 Rotating Logarithmic Spiral Water Arms + Foam Streaks!
      for (let arm = 0; arm < 4; arm++) {
        const baseAng = wp.spinPhase + (arm * Math.PI) / 2;
        const isMainArm = arm % 2 === 0;

        ctx.strokeStyle = isMainArm ? '#6CD6DC' : '#2C8BA8';
        ctx.lineWidth = isMainArm ? 4.2 : 3.0;
        ctx.beginPath();
        for (let step = 0; step <= 22; step++) {
          const f = step / 22;
          const rad = 7 + f * (r - 6);
          const ang = baseAng - f * 2.55;
          const px = cx + Math.cos(ang) * rad;
          const py = cy + Math.sin(ang) * rad;
          if (step === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();

        // Crisp white foam crest riding the leading spiral arm
        if (isMainArm) {
          ctx.strokeStyle = PALETTE.WHITE;
          ctx.globalAlpha = 0.72;
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          for (let step = 3; step <= 19; step++) {
            const f = step / 22;
            const rad = 7 + f * (r - 6);
            const ang = baseAng + 0.14 - f * 2.55;
            const px = cx + Math.cos(ang) * rad;
            const py = cy + Math.sin(ang) * rad;
            if (step === 3) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.stroke();
          ctx.globalAlpha = 1;
        }
      }

      // Orbiting white foam bubbles spiraling into the eye
      for (let b = 0; b < 6; b++) {
        const phase = ((wp.spinPhase * 0.45 + b / 6) % 1 + 1) % 1;
        const rad = (1 - phase) * (r - 10) + 7;
        const ang = wp.spinPhase * 1.4 + b * 1.05 - phase * 2.4;
        ctx.fillStyle = PALETTE.WHITE;
        ctx.globalAlpha = 0.8 * (1 - phase * 0.4);
        ctx.beginPath();
        ctx.arc(cx + Math.cos(ang) * rad, cy + Math.sin(ang) * rad, 1.5 + (1 - phase) * 1.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // Pitch-black center vortex abyss eye
      ctx.fillStyle = '#030C18';
      ctx.beginPath();
      ctx.arc(cx, cy, 11.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#4FB3BF';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Render the shrinking/spiraling Pinball plunging down into (or bursting out of) the whirlpool eye!
      if (wp.ballCaptured && (wp.phase === 'SUCKING' || wp.phase === 'SPITTING')) {
        const bx = engine.ball.position.x;
        const by = engine.ball.position.y;
        const scale = Math.max(0.32, 1 - wp.ballDepth * 0.68);
        ctx.save();
        ctx.translate(bx, by);
        ctx.scale(scale, scale);
        ctx.translate(-bx, -by);
        this.drawBall(ctx, engine, state, false);
        if (wp.ballDepth > 0.1) {
          ctx.fillStyle = '#041220';
          ctx.globalAlpha = Math.min(0.68, wp.ballDepth * 0.68);
          ctx.beginPath();
          ctx.arc(bx, by, BALL_CONFIG.radius + 1, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = 1;
        }
        ctx.restore();
      }

      // Explosive white water-geyser burst ring when spitting the ball back out!
      if (wp.phase === 'SPITTING') {
        const burstProg = Math.min(1, wp.timerMs / 240);
        ctx.strokeStyle = PALETTE.WHITE;
        ctx.lineWidth = 3.5 * (1 - burstProg * 0.5);
        ctx.globalAlpha = 1 - burstProg * 0.5;
        ctx.beginPath();
        ctx.arc(cx, cy, 12 + burstProg * 42, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }

      ctx.restore();

      // Crisp inviting "WHIRLPOOL" emblem below centerpiece while ACTIVE
      if (wp.phase === 'ACTIVE') {
        drawPixelText(
          ctx,
          pulse ? 'ROULETTE' : 'WHIRLPOOL',
          cx,
          cy - 34,
          pulse ? PALETTE.WHITE : '#9CEAEF',
          1,
          'center',
          t.outline,
        );
      }

      ctx.restore();
      return;
    }

    // === ROULETTE & REVEAL PHASE: 6-SLICE RETRO specimen BONUS WHEEL ===
    const options = engine.getActiveWhirlpoolOptions();
    const count = options.length;
    const slice = (Math.PI * 2) / count;
    const isReveal = wp.phase === 'REVEAL';

    // Outer metallic dark bezel + pulsing border ring
    ctx.fillStyle = t.outline;
    ctx.beginPath();
    ctx.arc(cx, cy, r + 5, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = isReveal ? (pulse ? PALETTE.WHITE : '#F4C852') : '#4FB3BF';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(cx, cy, r + 4, 0, Math.PI * 2);
    ctx.stroke();

    // Rotating 6-slice colored roulette wheel
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(wp.wheelAngle);

    for (let i = 0; i < count; i++) {
      const opt = options[i];
      const a0 = i * slice - slice * 0.5;
      const a1 = a0 + slice;
      const isWinner = isReveal && i === wp.selectedIndex;

      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, r, a0, a1);
      ctx.closePath();
      ctx.fillStyle = isWinner && pulse ? PALETTE.WHITE : opt.color;
      ctx.fill();
      ctx.strokeStyle = t.outline;
      ctx.lineWidth = 1.8;
      ctx.stroke();

      // Crisp short prize tag centered in each wedge
      const midA = i * slice;
      const tx = Math.cos(midA) * (r * 0.62);
      const ty = Math.sin(midA) * (r * 0.62);
      ctx.save();
      ctx.translate(tx, ty);
      ctx.rotate(midA + Math.PI / 2);
      drawPixelText(
        ctx,
        opt.shortLabel,
        0,
        -3,
        isWinner && pulse ? t.outline : PALETTE.WHITE,
        1,
        'center',
        isWinner && pulse ? undefined : t.outline,
      );
      ctx.restore();

      // Perimeter brass roulette peg at each slice boundary
      const px = Math.cos(a0) * (r - 3.5);
      const py = Math.sin(a0) * (r - 3.5);
      ctx.fillStyle = '#F4C852';
      ctx.strokeStyle = t.outline;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(px, py, 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();

    // Center Cyber-Tactical Energy Core hub cap
    drawCyberRouletteHub(ctx, cx, cy, 13.5, state.getBallColorTheme().id, {
      outlineColor: t.outline,
      pulseHighlight: isReveal && pulse,
    });

    // Fixed Top Golden Pointer Triangle pointing down at active wedge!
    ctx.beginPath();
    ctx.moveTo(cx, cy - r + 7);
    ctx.lineTo(cx - 8, cy - r - 9);
    ctx.lineTo(cx + 8, cy - r - 9);
    ctx.closePath();
    ctx.fillStyle = isReveal && pulse ? PALETTE.WHITE : '#F4C852';
    ctx.fill();
    ctx.strokeStyle = t.outline;
    ctx.lineWidth = 1.8;
    ctx.stroke();

    // First-tap flipper brake prompt above the roulette pointer while spinning
    if (!isReveal) {
      drawPixelText(
        ctx,
        wp.brakeUsed ? 'BRAKED!' : 'FLIPPER: SLOW',
        cx,
        cy - r - 20,
        wp.brakeUsed ? '#F4C852' : pulse ? PALETTE.WHITE : t.charge,
        0.9,
        'center',
        t.outline,
      );
    }

    // Crisp Live Prize Readout Pill right below the roulette wheel (y = 528)
    const activeOpt = options[wp.currentIndex] ?? options[0];
    const pillW = 86;
    const pillH = 16;
    const pillX = Math.round(cx - pillW / 2);
    const pillY = Math.round(cy + r + 8);
    ctx.fillStyle = t.outline;
    ctx.fillRect(pillX - 1, pillY - 1, pillW + 2, pillH + 2);
    ctx.fillStyle = isReveal ? (pulse ? '#F4C852' : activeOpt.color) : '#122233';
    ctx.fillRect(pillX, pillY, pillW, pillH);
    ctx.strokeStyle = isReveal ? PALETTE.WHITE : activeOpt.color;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(pillX + 0.5, pillY + 0.5, pillW - 1, pillH - 1);
    drawPixelText(
      ctx,
      activeOpt.label,
      cx,
      pillY + 5,
      isReveal && pulse ? t.outline : PALETTE.WHITE,
      1,
      'center',
      isReveal && pulse ? undefined : t.outline,
    );

    ctx.restore();
  }

  private drawCenterCatchMode(
    ctx: CanvasRenderingContext2D,
    engine: Table1Engine,
    _state: GameState,
    t: TableThemePalette,
  ): void {
    const cm = engine.catchMode;
    if (cm.phase === 'IDLE' || !cm.speciesId) return;

    const spec = TABLE1_SPECIMEN_BY_ID[cm.speciesId];
    const speciesId = cm.speciesId;
    const now = performance.now();

    drawCaptureEncounterFrame(ctx, {
      cx: cm.x,
      cy: cm.y,
      phase: cm.phase,
      phaseTimerMs: cm.phaseTimerMs,
      timeRemainingMs: cm.timeRemainingMs,
      durationMs: cm.durationMs,
      hits: cm.hits,
      maxHits: 3,
      isRetry: cm.isRetry,
      isVariant: cm.isVariant,
      alreadyCaught: cm.alreadyCaught,
      speciesName: spec.name,
      flashMs: cm.flashMs,
      recoilMs: cm.recoilMs,
      wobbleAngle: cm.wobbleAngle,
      catchBallTheme: cm.catchBallTheme,
      outlineColor: t.outline,
      accentColor: '#6CD6DC',
      accentRgb: '108, 214, 220',
      pipDimColor: '#183C54',
      nowMs: now,
      drawSprite: (sx, sy, scale, isUnknown, showVariant) => {
        drawSpecimenSprite(ctx, speciesId, {
          x: sx,
          y: sy,
          scale,
          isVariant: showVariant,
          silhouette: isUnknown,
          hitFlash: cm.flashMs > 0,
          now,
          outlineColor: t.outline,
        });
      },
    });
  }

  private drawTopRolloverLanes(
    ctx: CanvasRenderingContext2D,
    engine: Table1Engine,
    state: GameState,
    t: TableThemePalette,
  ): void {
    const allLit = engine.topLanes.length > 0 && engine.topLanes.every((l) => l.lit);
    const activeTheme = state.getBallColorTheme();
    const isWater = t.id === 'table1';
    const now = performance.now();

    ctx.save();

    if (isWater) {
      // Soft curved reef tide-channel halo uniting the 4 arch-hugging B-A-L-L gates
      ctx.save();
      ctx.strokeStyle = t.recess;
      ctx.lineWidth = 26;
      ctx.lineCap = 'round';
      ctx.globalAlpha = 0.65;
      ctx.beginPath();
      ctx.arc(180, 180, 116, (233 * Math.PI) / 180, (295 * Math.PI) / 180);
      ctx.stroke();

      // Subtle inner tide-line highlight along the curved channel
      ctx.strokeStyle = allLit ? t.charge : t.waveLine;
      ctx.lineWidth = 1.2;
      ctx.globalAlpha = allLit ? 0.55 : 0.75;
      ctx.beginPath();
      ctx.arc(180, 180, 116, (235 * Math.PI) / 180, (293 * Math.PI) / 180);
      ctx.stroke();
      ctx.restore();
    }

    for (const lane of engine.topLanes) {
      const lx = Math.round(lane.x);
      const ly = Math.round(lane.y);
      const waveBoost = allLit ? Math.sin(now * 0.016 - lane.index * 1.15) : 0;

      if (isWater) {
        // Soft recessed seabed cradle beneath each pearl medallion
        ctx.fillStyle = t.outline;
        ctx.globalAlpha = 0.45;
        ctx.beginPath();
        ctx.arc(lx, ly + 1, 11.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;

        // Scalloped clam-shell rim (8 rounded lobes)
        const rimColor =
          lane.flashMs > 0
            ? t.white
            : lane.lit
              ? allLit && waveBoost > 0.35
                ? t.white
                : '#D9D2C0'
              : '#274A66';
        ctx.fillStyle = t.outline;
        for (let b = 0; b < 8; b++) {
          const a = (b / 8) * Math.PI * 2 + (lane.angleRad ?? 0);
          ctx.beginPath();
          ctx.arc(lx + Math.cos(a) * 8.8, ly + Math.sin(a) * 8.8, 2.8, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = rimColor;
        for (let b = 0; b < 8; b++) {
          const a = (b / 8) * Math.PI * 2 + (lane.angleRad ?? 0);
          ctx.beginPath();
          ctx.arc(lx + Math.cos(a) * 8.4, ly + Math.sin(a) * 8.4, 2.0, 0, Math.PI * 2);
          ctx.fill();
        }

        // Outer dark ring + glowing pearl medallion core
        ctx.fillStyle = t.outline;
        ctx.beginPath();
        ctx.arc(lx, ly, 9.2, 0, Math.PI * 2);
        ctx.fill();

        let fill: string = t.recess;
        let innerRing: string = '#26536E';
        let textColor: string = t.muted;

        if (lane.flashMs > 0) {
          fill = t.white;
          innerRing = t.charge;
          textColor = t.outline;
        } else if (lane.lit) {
          fill = allLit ? (waveBoost > 0.45 ? t.white : activeTheme.topColor) : t.charge;
          innerRing = t.white;
          textColor = allLit && waveBoost > 0.45 ? t.outline : t.white;
        }

        ctx.fillStyle = fill;
        ctx.beginPath();
        ctx.arc(lx, ly, 8.2, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = innerRing;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(lx, ly, 7.1, 0, Math.PI * 2);
        ctx.stroke();

        // Pearl specular highlight arc when lit
        if (lane.lit && lane.flashMs === 0) {
          ctx.strokeStyle = t.white;
          ctx.globalAlpha = 0.7;
          ctx.lineWidth = 1.3;
          ctx.beginPath();
          ctx.arc(lx, ly, 5.4, -Math.PI * 0.85, -Math.PI * 0.25);
          ctx.stroke();
          ctx.globalAlpha = 1;

          // Gentle rising micro-bubbles drifting upward from lit pearl pads
          for (let k = 0; k < 2; k++) {
            const phase = ((now * 0.0014 + lane.index * 0.37 + k * 0.52) % 1);
            const bx = lx + (k === 0 ? -3.5 : 3.5) + Math.sin(phase * 6 + lane.index) * 1.6;
            const by = ly - 6 - phase * 12;
            const br = 1.6 - phase * 0.7;
            ctx.fillStyle = k === 0 ? t.white : t.charge;
            ctx.globalAlpha = (1 - phase) * 0.75;
            ctx.beginPath();
            ctx.arc(bx, by, br, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.globalAlpha = 1;
        }

        // Crisp upright pixel letter
        drawPixelText(ctx, lane.label, lx, ly - 2, textColor, 1, 'center');

        // Expanding water ripple ring when a ball glides through
        if (lane.rippleMs && lane.rippleMs > 0) {
          const maxMs = allLit ? 560 : 420;
          const prog = 1 - Math.min(1, lane.rippleMs / maxMs);
          const ripR = 9 + prog * 13;
          ctx.strokeStyle = prog < 0.35 ? t.white : t.charge;
          ctx.lineWidth = Math.max(0.8, 1.8 - prog * 1.1);
          ctx.globalAlpha = (1 - prog) * 0.85;
          ctx.beginPath();
          ctx.arc(lx, ly, ripR, 0, Math.PI * 2);
          ctx.stroke();
          ctx.globalAlpha = 1;
        }
      } else {
        // Classic retro theme: clean matte angled lane pills aligned to the smooth curved arch
        const pillW = 16;
        const pillH = 20;
        let fill: string = t.recess;
        let border: string = t.accentSecondaryDark;
        let textColor: string = t.muted;

        if (lane.flashMs > 0) {
          fill = t.white;
          border = t.outline;
          textColor = t.outline;
        } else if (lane.lit) {
          fill = allLit ? activeTheme.topColor : t.accentSecondary;
          border = t.white;
          textColor = t.white;
        }

        ctx.save();
        ctx.translate(lx, ly);
        ctx.rotate(lane.angleRad ?? 0);
        ctx.fillStyle = t.outline;
        ctx.fillRect(-pillW / 2 - 1, -pillH / 2 - 1, pillW + 2, pillH + 2);
        ctx.fillStyle = fill;
        ctx.fillRect(-pillW / 2, -pillH / 2, pillW, pillH);
        ctx.strokeStyle = border;
        ctx.lineWidth = 1;
        ctx.strokeRect(-pillW / 2 + 0.5, -pillH / 2 + 0.5, pillW - 1, pillH - 1);
        if (lane.lit && lane.flashMs === 0) {
          ctx.fillStyle = t.white;
          ctx.fillRect(-pillW / 2 + 3, -pillH / 2 + 2, pillW - 6, 2);
        }
        ctx.restore();

        drawPixelText(ctx, lane.label, lx, ly - 2, textColor, 1, 'center');
      }
    }

    ctx.restore();
  }

  private drawTopLanePosts(
    ctx: CanvasRenderingContext2D,
    engine: Table1Engine,
    state: GameState,
    t: TableThemePalette,
  ): void {
    const isWater = t.id === 'table1';
    const allLit = engine.topLanes.length > 0 && engine.topLanes.every((l) => l.lit);
    const now = performance.now();
    const sway = Math.sin(now * 0.0032) * 1.4;

    ctx.save();
    for (const post of engine.topLanePosts) {
      const dx = post.botX - post.topX;
      const dy = post.botY - post.topY;
      const len = Math.hypot(dx, dy);
      const rTop = post.topRadius;
      const rBot = post.botRadius;

      // Helper to trace a smooth tapered teardrop capsule from x=0 (top) to x=len (bottom)
      const traceTeardrop = (expand: number): void => {
        const rt = rTop + expand;
        const rb = rBot + expand;
        ctx.beginPath();
        ctx.arc(0, 0, rt, Math.PI * 0.5, Math.PI * 1.5);
        ctx.lineTo(len, -rb);
        ctx.arc(len, 0, rb, -Math.PI * 0.5, Math.PI * 0.5);
        ctx.closePath();
      };

      if (isWater) {
        // Subtle swaying kelp sprig tucked on outer flanks of posts 0 and 4
        if (post.index === 0 || post.index === engine.topLanePosts.length - 1) {
          const dir = post.index === 0 ? -1 : 1;
          ctx.save();
          ctx.strokeStyle = '#1E5B49';
          ctx.lineWidth = 2.6;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(post.botX + dir * 2, post.botY + 1);
          ctx.quadraticCurveTo(
            post.botX + dir * 8 + sway * 0.5,
            post.botY - 3,
            post.botX + dir * 10 + sway,
            post.botY - 10,
          );
          ctx.stroke();
          ctx.strokeStyle = '#338C6E';
          ctx.lineWidth = 1.2;
          ctx.stroke();
          ctx.restore();
        }

        // Soft seabed shadow under the coral post
        ctx.save();
        ctx.translate(post.topX + 1.5, post.topY + 2.5);
        ctx.rotate(post.angleRad);
        ctx.fillStyle = t.outline;
        ctx.globalAlpha = 0.4;
        traceTeardrop(0.6);
        ctx.fill();
        ctx.restore();

        // Sculpted Reef Coral Teardrop Fin
        ctx.save();
        ctx.translate(post.topX, post.topY);
        ctx.rotate(post.angleRad);

        // Dark matte outline
        ctx.fillStyle = t.outline;
        traceTeardrop(1.2);
        ctx.fill();

        // Reef coral body (subtle tonal variation between outer & inner coral fins)
        const coralBase = post.index % 2 === 0 ? '#D46252' : '#DF7862';
        const coralLight = allLit && Math.floor(now / 120) % 2 === 0 ? t.white : '#F2B19B';
        ctx.fillStyle = coralBase;
        traceTeardrop(0);
        ctx.fill();

        // Highlight ridge along upper flank of the coral fin
        ctx.strokeStyle = coralLight;
        ctx.lineWidth = 1.25;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(2, -rTop * 0.45);
        ctx.lineTo(len - 2, -rBot * 0.45);
        ctx.stroke();

        // Tiny pale barnacle / coral polyp dots for organic pixel-matte texture
        ctx.fillStyle = '#EDEAE0';
        ctx.fillRect(Math.round(len * 0.25), 0, 1.5, 1.5);
        ctx.fillRect(Math.round(len * 0.62), -1, 1.5, 1.5);
        ctx.fillStyle = '#8F3329';
        ctx.fillRect(Math.round(len * 0.45), 1, 1.5, 1.5);

        // Rounded coral pearl-tip cap at top entry
        ctx.fillStyle = allLit ? t.charge : '#F2B19B';
        ctx.beginPath();
        ctx.arc(0.5, 0, 1.4, 0, Math.PI * 2);
        ctx.fill();

        ctx.restore();
      } else {
        // Classic retro angled tapered pinball posts
        ctx.save();
        ctx.translate(post.topX, post.topY);
        ctx.rotate(post.angleRad);
        ctx.fillStyle = t.outline;
        traceTeardrop(1.1);
        ctx.fill();
        ctx.fillStyle = t.accentPrimary;
        traceTeardrop(0);
        ctx.fill();
        ctx.strokeStyle = t.white;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(1, -1);
        ctx.lineTo(len - 1, -1);
        ctx.stroke();
        ctx.restore();
      }
    }
    ctx.restore();
    void state;
  }

  private drawBottomArcLanes(
    ctx: CanvasRenderingContext2D,
    engine: Table1Engine,
    t: TableThemePalette,
  ): void {
    const now = performance.now();
    const arcActivated =
      engine.whirlpool.phase !== 'IDLE' ||
      (engine.bottomLanes.length === 4 && engine.bottomLanes.every((l) => l.lit));
    const strobeOn = Math.floor(now / 130) % 2 === 0;

    for (const lane of engine.bottomLanes) {
      const lx = Math.round(lane.x);
      const ly = Math.round(lane.y);

      ctx.fillStyle = t.outline;
      ctx.fillRect(lx - 1, ly - 15, 2, 30);

      const pillW = 16;
      const pillH = 20;
      const px = lx - Math.round(pillW / 2);
      const py = ly - Math.round(pillH / 2);

      let fill: string = t.recess;
      let border: string = t.accentSecondaryDark;
      let textColor: string = t.muted;

      if ((arcActivated && strobeOn) || (lane.flashMs > 0 && lane.lit)) {
        fill = t.white;
        border = t.outline;
        textColor = t.outline;
      } else if (lane.lit || arcActivated) {
        fill = arcActivated ? '#F4C852' : t.accentSecondary;
        border = t.white;
        textColor = arcActivated ? t.outline : t.white;
      }

      ctx.fillStyle = t.outline;
      ctx.fillRect(px - 1, py - 1, pillW + 2, pillH + 2);

      ctx.fillStyle = fill;
      ctx.fillRect(px, py, pillW, pillH);

      ctx.strokeStyle = border;
      ctx.lineWidth = 1;
      ctx.strokeRect(px + 0.5, py + 0.5, pillW - 1, pillH - 1);

      if ((lane.lit || arcActivated) && lane.flashMs === 0 && !(arcActivated && strobeOn)) {
        ctx.fillStyle = t.white;
        ctx.fillRect(px + 3, py + 2, pillW - 6, 2);
      }

      drawPixelText(ctx, lane.label, lx, ly - 2, textColor, 1, 'center');
    }

    // Lower-center playfield A-P-E-X light insert arc (above BALL SAVER, between slingshots)
    this.drawLowerArcInsertPanel(ctx, engine, t, now, arcActivated, strobeOn);
  }

  private drawLowerArcInsertPanel(
    ctx: CanvasRenderingContext2D,
    engine: Table1Engine,
    t: TableThemePalette,
    now: number,
    arcActivated: boolean,
    _strobeOn: boolean,
  ): void {
    drawArcLetterPanel(ctx, {
      cx: 161,
      arcCenterY: 716,
      arcRadius: 104,
      orbRadius: 10.5,
      litLaneCount: engine.bottomLanes.filter((l) => l.lit).length,
      arcActivated,
      nowMs: now,
      outlineColor: t.outline,
      trimIdleColor: t.accentSecondaryDark,
      trimActiveColor: t.white,
      unlitBottomColor: '#263647',
      unlitCenterColor: '#334659',
      unlitTextColor: t.muted,
      litRimColor: '#E6F7FA',
      letters: ['H', 'U', 'N', 'T'],
    });
  }

  private drawSpinnerChargeMeter(
    ctx: CanvasRenderingContext2D,
    engine: Table1Engine,
    state: GameState,
    t: TableThemePalette,
  ): void {
    // Horizontal charge meter neatly centered right under the 25K XTRA sign
    const cx = 161;
    const mw = 74;
    const mh = 15;
    const mx = Math.round(cx - mw / 2);
    const my = 554;
    const charge = state.spinnerCharge;
    const isFull = state.isKickbackArmed();
    const isCharging = Math.abs(engine.spinner.angularVelocity) > 0.04;
    const now = performance.now();
    const pulse = Math.floor(now / 120) % 2 === 0;
    const isWater = t.id === 'table1';

    ctx.save();
    // End cap / pressure nozzle on right side
    ctx.fillStyle = t.outline;
    ctx.fillRect(mx + mw, my + 4, 4, 7);
    ctx.fillStyle = isFull ? t.charge : t.muted;
    ctx.fillRect(mx + mw, my + 5, 3, 5);

    // Outer housing + recessed body
    ctx.fillStyle = t.outline;
    ctx.fillRect(mx - 1, my - 1, mw + 2, mh + 2);
    ctx.fillStyle = t.recess;
    ctx.fillRect(mx, my, mw, mh);

    // Frame border
    ctx.strokeStyle = isFull ? (pulse ? t.white : t.charge) : t.chargeDark;
    ctx.lineWidth = 1;
    ctx.strokeRect(mx + 0.5, my + 0.5, mw - 1, mh - 1);

    // 8 segmented charge bars filling left-to-right
    const segments = 8;
    const padX = 3;
    const padY = 2;
    const innerW = mw - padX * 2;
    const segPitch = innerW / segments;
    const segW = Math.max(4, segPitch - 2);
    const litCount = isFull
      ? segments
      : Math.min(segments - 1, Math.floor((charge / 100) * segments));

    for (let i = 0; i < segments; i++) {
      const sx = mx + padX + i * segPitch + 1;
      const lit = i < litCount;
      if (lit) {
        const isLeading = i === litCount - 1 && isCharging;
        ctx.fillStyle =
          isFull && pulse ? t.white : isLeading ? t.white : t.charge;
      } else {
        ctx.fillStyle = t.outline;
      }
      ctx.fillRect(Math.round(sx), my + padY, Math.round(segW), mh - padY * 2);

      // Subtle white foam bubble dot inside lit water-pressure cells
      if (isWater && lit && (i + Math.floor(now / 180)) % 3 === 0) {
        ctx.fillStyle = t.white;
        ctx.fillRect(Math.round(sx) + 1, my + padY + 1, 2, 2);
      }
    }

    // Active indicator across meter while charging or full
    if (isFull || (isCharging && charge > 0)) {
      if (isWater) {
        // Animated aqua wave crest foam ripple along meter
        ctx.strokeStyle = pulse ? t.white : t.charge;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        const fillW = Math.max(4, (charge / 100) * innerW);
        const waveEnd = mx + padX + fillW;
        for (let wx = mx + padX; wx <= waveEnd; wx += 4) {
          const wy = my + mh * 0.5 + Math.sin(wx * 0.45 - now * 0.014) * 2.5;
          if (wx === mx + padX) ctx.moveTo(wx, wy);
          else ctx.lineTo(wx, wy);
        }
        ctx.stroke();
      } else {
        const sparkX = isFull ? mx + mw - 8 : mx + padX + Math.max(1, litCount) * segPitch;
        ctx.strokeStyle = pulse ? PALETTE.WHITE : PALETTE.YELLOW;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        const j1 = ((Math.floor(now / 55) % 3) - 1) * 2.2;
        const j2 = (((Math.floor(now / 70) + 1) % 3) - 1) * 2.2;
        ctx.moveTo(sparkX - 2, my + 2);
        ctx.lineTo(sparkX + 2, my + mh * 0.4 + j1);
        ctx.lineTo(sparkX - 2, my + mh * 0.65 + j2);
        ctx.lineTo(sparkX + 1, my + mh - 2);
        ctx.stroke();
      }
    }

    // Icon + label beneath meter (Water droplet + HYDRO vs Lightning + CHARGE)
    const labelY = my + mh + 6;
    const iconX = cx - 20;
    ctx.fillStyle = isFull ? (pulse ? t.white : t.charge) : t.chargeDark;
    if (isWater) {
      // Crisp matte water droplet icon
      ctx.beginPath();
      ctx.moveTo(iconX, labelY - 2);
      ctx.quadraticCurveTo(iconX + 4, labelY + 3, iconX, labelY + 6.5);
      ctx.quadraticCurveTo(iconX - 4, labelY + 3, iconX, labelY - 2);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.moveTo(iconX + 1, labelY - 2);
      ctx.lineTo(iconX - 3, labelY + 3);
      ctx.lineTo(iconX, labelY + 3);
      ctx.lineTo(iconX - 1, labelY + 7);
      ctx.lineTo(iconX + 3, labelY + 2);
      ctx.lineTo(iconX, labelY + 2);
      ctx.closePath();
      ctx.fill();
    }

    drawPixelText(
      ctx,
      isWater ? (isFull ? 'MAX HYD' : 'HYDRO') : isFull ? 'MAX CHG' : 'CHARGE',
      cx + 5,
      labelY,
      isFull ? t.charge : t.muted,
      1,
      'center',
    );

    // Purchased Item Shop upgrade indicators flanking the Hydro Charge Meter
    const turbineLv = state.shopStore.getModLevel('chargeTurbine');
    if (turbineLv > 0) {
      // Left micro-emblem: Charge Turbine (Lv. 1..3)
      const bx = mx - 26;
      const by = my + 1;
      const bw = 22;
      const bh = 13;
      ctx.fillStyle = t.outline;
      ctx.fillRect(bx - 1, by - 1, bw + 2, bh + 2);
      ctx.fillStyle = t.recess;
      ctx.fillRect(bx, by, bw, bh);
      ctx.strokeStyle = PALETTE.YELLOW;
      ctx.lineWidth = 1;
      ctx.strokeRect(bx + 0.5, by + 0.5, bw - 1, bh - 1);
      drawPixelText(ctx, 'TRB', bx + bw / 2, by + 2, PALETTE.YELLOW, 0.72, 'center');
      for (let i = 0; i < 3; i++) {
        ctx.fillStyle = i < turbineLv ? PALETTE.YELLOW : t.outline;
        ctx.fillRect(bx + 4 + i * 5, by + bh - 4, 3, 2);
      }
    }

    const primeLv = state.shopStore.getModLevel('autoPrimeCore');
    if (primeLv > 0) {
      // Right micro-emblem: Auto-Prime Core (Lv. 1..2)
      const bx = mx + mw + 7;
      const by = my + 1;
      const bw = 22;
      const bh = 13;
      ctx.fillStyle = t.outline;
      ctx.fillRect(bx - 1, by - 1, bw + 2, bh + 2);
      ctx.fillStyle = t.recess;
      ctx.fillRect(bx, by, bw, bh);
      ctx.strokeStyle = t.charge;
      ctx.lineWidth = 1;
      ctx.strokeRect(bx + 0.5, by + 0.5, bw - 1, bh - 1);
      drawPixelText(ctx, 'PRM', bx + bw / 2, by + 2, t.charge, 0.72, 'center');
      for (let i = 0; i < 2; i++) {
        ctx.fillStyle = i < primeLv ? t.charge : t.outline;
        ctx.fillRect(bx + 6 + i * 7, by + bh - 4, 4, 2);
      }
    }

    ctx.restore();
  }

  private drawOutlaneKickbacks(
    ctx: CanvasRenderingContext2D,
    engine: Table1Engine,
    state: GameState,
    t: TableThemePalette,
  ): void {
    const armed = state.isKickbackArmed();
    const now = performance.now();
    const tick = Math.floor(now / 60);
    const isWater = t.id === 'table1';

    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    for (const kb of engine.kickbacks) {
      const leftX = kb.x - 11;
      const rightX = kb.x + 11;
      const cy = kb.y;
      const firing = kb.flashMs > 0;
      const evolving = kb.upgradeFlashMs > 0;

      if (isWater) {
        const chargeFrac = Math.max(0, Math.min(1, state.spinnerCharge / 100));
        const phase = now * 0.008 + (kb.side === 'right' ? 2.1 : 0);
        const bobY = Math.sin(phase) * 1.4;
        const px = Math.round(kb.x);
        const py = Math.round(cy + 2 + bobY);

        // High-contrast sunlit seafoam-sand outlane bay backing so deep-blue LampA & LampB pop clearly!
        ctx.save();
        ctx.fillStyle = armed || firing ? '#2F8796' : '#1E5A6B';
        ctx.strokeStyle = armed || firing ? '#FFE45E' : '#6CC8D6';
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.roundRect(kb.x - 12, cy - 16, 24, 30, 6);
        ctx.fill();
        ctx.stroke();

        // Warm pale seafoam-pearl inner spotlight disc behind the Specimen silhouette
        ctx.fillStyle = armed || firing ? 'rgba(226, 250, 245, 0.36)' : 'rgba(182, 236, 242, 0.24)';
        ctx.beginPath();
        ctx.ellipse(kb.x, cy + 1, 9.5, 11, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // Tall crackling Volt-Hydro Beam shooting straight up the outlane when firing!
        if (firing) {
          const f = kb.flashMs / 340;
          ctx.save();
          ctx.fillStyle = '#4FD9E8';
          ctx.globalAlpha = 0.78 * f + 0.15;
          ctx.fillRect(kb.x - 6, cy - 54, 12, 54);
          ctx.fillStyle = PALETTE.WHITE;
          ctx.globalAlpha = 0.9;
          ctx.fillRect(kb.x - 2.2, cy - 58, 4.4, 58);

          // Jagged high-voltage yellow lightning bolt coiled up the Volt-Hydro beam
          ctx.strokeStyle = '#FFE45E';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(kb.x, cy - 4);
          for (let seg = 1; seg <= 6; seg++) {
            const zig = (seg % 2 === 0 ? 1 : -1) * (4.5 + ((tick + seg * 3) % 3));
            ctx.lineTo(kb.x + zig, cy - 4 - seg * 8.5);
          }
          ctx.stroke();
          ctx.restore();
        }

        // Electric-aqua upgrade pop ring when LampA -> LampB at 100%
        if (evolving) {
          const ef = 1 - kb.upgradeFlashMs / 520;
          ctx.save();
          ctx.strokeStyle = ef < 0.5 ? '#FFE45E' : '#6CD6DC';
          ctx.globalAlpha = (1 - ef) * 0.9;
          ctx.lineWidth = 2.6;
          ctx.beginPath();
          ctx.arc(px, py - 2, 7 + ef * 16, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }

        if (armed || firing) {
          // === LAMPB (100% Armed / Firing) ===
          // Subtle glowing Volt-Hydro static arc spanning the outlane
          const arcPhase = tick + (kb.side === 'right' ? 3 : 0);
          ctx.strokeStyle = firing ? PALETTE.WHITE : '#FFE45E';
          ctx.lineWidth = firing ? 2.2 : 1.3;
          ctx.beginPath();
          ctx.moveTo(leftX + 1, cy - 8);
          for (let s = 1; s < 4; s++) {
            const frac = s / 4;
            const ax = leftX + 1 + (rightX - leftX - 2) * frac;
            const ay = cy - 8 + (((arcPhase * 7 + s * 11) % 7) - 3) * (firing ? 2.2 : 1.1);
            ctx.lineTo(ax, ay);
          }
          ctx.lineTo(rightX - 1, cy - 8);
          ctx.stroke();

          // LampB's single arching dorsal light antenna & bright glowing lantern orb
          ctx.strokeStyle = '#18376B';
          ctx.lineWidth = 2.6;
          ctx.beginPath();
          ctx.moveTo(px, py - 6.5);
          ctx.quadraticCurveTo(px + (kb.side === 'left' ? 4 : -4), py - 15.5, px, py - 16.8);
          ctx.stroke();

          // Single radiant pulsing golden-white lantern orb + halo
          const orbPulse = 0.5 + 0.5 * Math.sin(now * 0.015);
          const ox = px;
          const oy = py - 16.8;
          ctx.fillStyle = '#FFE45E';
          ctx.globalAlpha = 0.48 + orbPulse * 0.35;
          ctx.beginPath();
          ctx.arc(ox, oy, 5.8 + orbPulse * 1.8, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = 1;
          ctx.fillStyle = firing ? PALETTE.WHITE : '#FFF5A8';
          ctx.strokeStyle = t.outline;
          ctx.lineWidth = 0.9;
          ctx.beginPath();
          ctx.arc(ox, oy, 3.0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          // Larger LampB side flippers
          ctx.fillStyle = '#1C417D';
          ctx.strokeStyle = t.outline;
          ctx.lineWidth = 0.9;
          ctx.beginPath();
          ctx.ellipse(px - 11.2, py + 1.2, 3.8, 2.2, -0.35, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.beginPath();
          ctx.ellipse(px + 11.2, py + 1.2, 3.8, 2.2, 0.35, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          // Enlarged sleek oval deep-blue LampB body
          ctx.fillStyle = firing ? PALETTE.WHITE : '#26539E';
          ctx.strokeStyle = t.outline;
          ctx.lineWidth = 1.35;
          ctx.beginPath();
          ctx.ellipse(px, py, 11.8, 7.6, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          // Signature pale-yellow oval LampB face mask
          if (!firing) {
            ctx.fillStyle = '#FFF0A6';
            ctx.beginPath();
            ctx.ellipse(px, py - 0.5, 8.4, 4.4, 0, 0, Math.PI * 2);
            ctx.fill();
          }

          // Cute bright coral-red LampB eyes & cheerful smile
          ctx.fillStyle = firing ? '#26539E' : '#E84A43';
          ctx.beginPath();
          ctx.arc(px - 4.0, py - 0.8, 1.7, 0, Math.PI * 2);
          ctx.arc(px + 4.0, py - 0.8, 1.7, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = PALETTE.WHITE;
          ctx.fillRect(px - 4.7, py - 1.7, 1.0, 1.0);
          ctx.fillRect(px + 3.3, py - 1.7, 1.0, 1.0);
        } else {
          // === LAMPA (0%-99% Charging) ===
          // Twin curved antennae tipped with yellow lantern bulbs brightening with Hydro Charge!
          ctx.strokeStyle = '#193561';
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.moveTo(px - 3, py - 4);
          ctx.quadraticCurveTo(px - 8, py - 11, px - 6, py - 13);
          ctx.moveTo(px + 3, py - 4);
          ctx.quadraticCurveTo(px + 8, py - 11, px + 6, py - 13);
          ctx.stroke();

          // Glowing lantern bulbs scaling smoothly with chargeFrac (0..1)
          const bulbPulse = 0.5 + 0.5 * Math.sin(now * 0.01);
          for (const ox of [px - 6, px + 6]) {
            const oy = py - 13;
            if (chargeFrac > 0.05) {
              ctx.fillStyle = '#FFE45E';
              ctx.globalAlpha = 0.16 + chargeFrac * 0.45 + bulbPulse * 0.14 * chargeFrac;
              ctx.beginPath();
              ctx.arc(ox, oy, 2.5 + chargeFrac * 3.8, 0, Math.PI * 2);
              ctx.fill();
              ctx.globalAlpha = 1;
            }
            ctx.fillStyle = chargeFrac > 0.4 ? '#FFE45E' : '#B89B38';
            ctx.strokeStyle = t.outline;
            ctx.lineWidth = 0.8;
            ctx.beginPath();
            ctx.arc(ox, oy, 2.1, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
          }

          // Little yellow LampA side fins
          ctx.fillStyle = '#E6C64C';
          ctx.beginPath();
          ctx.ellipse(px - 8.2, py + 1, 2.6, 1.5, -0.3, 0, Math.PI * 2);
          ctx.ellipse(px + 8.2, py + 1, 2.6, 1.5, 0.3, 0, Math.PI * 2);
          ctx.fill();

          // Cute round deep-blue LampA body
          ctx.fillStyle = '#2B4F8C';
          ctx.strokeStyle = t.outline;
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.ellipse(px, py, 8.0, 6.4, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          // Dorsal sheen
          ctx.fillStyle = '#4A79C2';
          ctx.beginPath();
          ctx.ellipse(px - 1.5, py - 2.6, 3.6, 1.6, -0.15, 0, Math.PI * 2);
          ctx.fill();

          // Signature yellow "+" LampA eyes!
          ctx.fillStyle = '#FFE45E';
          for (const ex of [px - 3.2, px + 3.2]) {
            ctx.fillRect(ex - 0.6, py - 2.1, 1.2, 3.4);
            ctx.fillRect(ex - 1.7, py - 1.0, 3.4, 1.2);
          }
        }
        continue;
      }

      // Classic theme: side mounts & yellow static electric arcs
      ctx.fillStyle = t.outline;
      ctx.fillRect(leftX - 1, cy - 5, 4, 10);
      ctx.fillRect(rightX - 3, cy - 5, 4, 10);

      ctx.fillStyle = firing ? t.white : armed ? t.charge : t.chargeDark;
      ctx.fillRect(leftX, cy - 4, 2.5, 8);
      ctx.fillRect(rightX - 2.5, cy - 4, 2.5, 8);

      ctx.fillStyle = firing ? t.charge : t.recess;
      ctx.fillRect(leftX + 3, cy - 2, rightX - leftX - 6, 4);

      if (armed || firing) {
        if (false) {
          // Pressurized bubbling aqua geyser jet when armed / firing
          const phase = now * 0.012 + (kb.side === 'right' ? 2 : 0);
          // Bubbling foam surface at nozzle
          ctx.fillStyle = firing ? t.white : t.charge;
          for (let b = 0; b < 3; b++) {
            const bx = leftX + 5 + b * 6;
            const lift = ((phase * 6 + b * 2.5) % 8);
            const br = firing ? 2.6 : 1.7;
            ctx.beginPath();
            ctx.arc(bx, cy - lift, br, 0, Math.PI * 2);
            ctx.fill();
          }

          // Smooth aqua jet line across nozzle
          ctx.strokeStyle = t.white;
          ctx.lineWidth = firing ? 2.4 : 1.4;
          ctx.beginPath();
          ctx.moveTo(leftX + 3, cy);
          ctx.quadraticCurveTo(kb.x, cy - 3 - Math.sin(phase) * 2, rightX - 3, cy);
          ctx.stroke();

          // High-pressure upward water-geyser plume when kicking the ball back up!
          if (firing) {
            ctx.fillStyle = t.charge;
            ctx.globalAlpha = 0.85;
            ctx.fillRect(kb.x - 5, cy - 42, 10, 42);
            ctx.fillStyle = t.white;
            ctx.fillRect(kb.x - 2, cy - 46, 4, 46);
            ctx.globalAlpha = 1;
          }
        } else {
          // Classic yellow crackling static electric arcs
          const phase = tick + (kb.side === 'right' ? 3 : 0);
          const drawBolt = (yOffset: number, color: string, width: number): void => {
            ctx.strokeStyle = color;
            ctx.lineWidth = width;
            ctx.beginPath();
            ctx.moveTo(leftX + 2, cy + yOffset);
            const steps = 4;
            for (let s = 1; s < steps; s++) {
              const frac = s / steps;
              const px = leftX + 2 + (rightX - leftX - 4) * frac;
              const jitter = (((phase * 7 + s * 13) % 7) - 3) * (firing ? 2.4 : 1.35);
              ctx.lineTo(px, cy + yOffset + jitter);
            }
            ctx.lineTo(rightX - 2, cy + yOffset);
            ctx.stroke();
          };

          drawBolt(-1.5, PALETTE.YELLOW, firing ? 2.6 : 1.8);
          drawBolt(1.5, PALETTE.WHITE, firing ? 1.8 : 1.1);

          if (firing) {
            ctx.strokeStyle = PALETTE.WHITE;
            ctx.lineWidth = 2.2;
            ctx.beginPath();
            ctx.moveTo(kb.x, cy);
            ctx.lineTo(kb.x - 4, cy - 14);
            ctx.lineTo(kb.x + 3, cy - 26);
            ctx.lineTo(kb.x, cy - 42);
            ctx.stroke();

            ctx.strokeStyle = PALETTE.YELLOW;
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.moveTo(kb.x - 5, cy - 2);
            ctx.lineTo(kb.x + 4, cy - 18);
            ctx.lineTo(kb.x - 2, cy - 34);
            ctx.stroke();
          }
        }
      }
    }

    ctx.restore();
  }

  private drawAmbientParticles(
    ctx: CanvasRenderingContext2D,
    state: GameState,
    t: TableThemePalette,
  ): void {
    if (!state.bubbles.length) return;
    ctx.save();
    for (const b of state.bubbles) {
      const alpha = Math.max(0, Math.min(0.85, (b.lifeMs / b.maxLifeMs) * 0.9));
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = t.charge;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = t.white;
      ctx.fillRect(Math.round(b.x - b.radius * 0.45), Math.round(b.y - b.radius * 0.45), 1.5, 1.5);
    }
    ctx.restore();
  }

  private drawChevronUp(ctx: CanvasRenderingContext2D, x: number, y: number, color: string): void {
    const rx = Math.round(x);
    const ry = Math.round(y);
    ctx.fillStyle = color;
    ctx.fillRect(rx - 1, ry, 2, 2);
    ctx.fillRect(rx - 3, ry + 2, 2, 2);
    ctx.fillRect(rx + 1, ry + 2, 2, 2);
    ctx.fillRect(rx - 5, ry + 4, 2, 2);
    ctx.fillRect(rx + 3, ry + 4, 2, 2);
  }

  private drawStaticWalls(
    ctx: CanvasRenderingContext2D,
    engine: Table1Engine,
    t: TableThemePalette,
  ): void {
    for (const seg of engine.staticWallVisuals) {
      // Sculpted coral reef renders directly over the target-backing geometry in drawDropTargets
      if (seg.kind === 'target-backing') continue;
      ctx.save();
      ctx.translate(Math.round(seg.x), Math.round(seg.y));
      ctx.rotate(seg.angle);

      let fill: string = t.accentPrimaryDark;
      let trim: string = t.accentPrimary;

      if (seg.kind === 'apron') {
        fill = t.recess;
        trim = t.accentPrimary;
      } else if (seg.kind === 'plunger-divider') {
        fill = t.accentPrimaryDark;
        trim = t.accentPrimary;
      } else if (seg.kind === 'wall') {
        fill = t.base;
        trim = t.accentPrimary;
      }

      const hw = Math.round(seg.width / 2);
      const hh = Math.round(seg.height / 2);
      ctx.fillStyle = fill;
      ctx.fillRect(-hw, -hh, Math.round(seg.width), Math.round(seg.height));

      ctx.strokeStyle = trim;
      ctx.lineWidth = 1;
      ctx.strokeRect(-hw + 0.5, -hh + 0.5, Math.round(seg.width) - 1, Math.round(seg.height) - 1);

      ctx.restore();
    }
  }

  private drawPlungerGate(
    ctx: CanvasRenderingContext2D,
    engine: Table1Engine,
    t: TableThemePalette,
  ): void {
    const hingeX = 315;
    const hingeY = 194;
    const latchX = 345;
    const latchY = 148;
    const gateLen = Math.hypot(latchX - hingeX, latchY - hingeY); // ~54.9px
    const closedAngle = Math.atan2(latchY - hingeY, latchX - hingeX); // ~-0.993 rad (-57 deg)

    const g = engine.plungerGate;
    // Ease open swing ~65 deg counter-clockwise (pivoted flush upward along divider so chute is wide open)
    const easedOpen = g.openProgress * g.openProgress * (3 - 2 * g.openProgress);
    const openOffsetRad = -1.06 * easedOpen;
    // Damped spring-bounce shudder when snapping shut or deflecting a live ball
    const recoilNorm = g.snapRecoilMs / 220;
    const recoilOsc = recoilNorm > 0 ? Math.sin(recoilNorm * Math.PI * 3.5) * 0.14 * recoilNorm : 0;
    const currentAngle = closedAngle + openOffsetRad + recoilOsc;
    const isFlash = g.flashMs > 0;
    const isClosedEnough = g.openProgress < 0.28;

    ctx.save();

    // 1. Small brass catch-latch socket mounted on the outer dome rim at (345, 148)
    ctx.fillStyle = '#B88D38';
    ctx.strokeStyle = t.outline;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.arc(latchX, latchY, 3.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = isClosedEnough ? '#6DF8FF' : '#254257';
    ctx.beginPath();
    ctx.arc(latchX, latchY, 1.4, 0, Math.PI * 2);
    ctx.fill();

    // 2. Subtle open-chute clearance guide dashes while gate is pivoted open
    if (g.openProgress > 0.35) {
      ctx.save();
      ctx.globalAlpha = 0.25 * g.openProgress;
      ctx.strokeStyle = '#6DF8FF';
      ctx.lineWidth = 1.2;
      ctx.setLineDash([3, 4]);
      ctx.beginPath();
      ctx.moveTo(hingeX, hingeY);
      ctx.lineTo(latchX, latchY);
      ctx.stroke();
      ctx.restore();
    }

    // 3. ClampB-Inspired Spiky Shell Flap pivoting cleanly around the brass hinge pin
    ctx.save();
    ctx.translate(hingeX, hingeY);
    ctx.rotate(currentAngle);

    // Subtle shadow underneath the shell flap
    ctx.save();
    ctx.translate(1.5, 2.5);
    ctx.fillStyle = 'rgba(4, 12, 24, 0.34)';
    ctx.beginPath();
    ctx.roundRect(1, -5.5, gateLen - 2, 11, 5);
    ctx.fill();
    ctx.restore();

    // Pale ivory ClampB horn spikes protruding along the outer playfield-facing lip (-Y side)
    const spikePositions = [11, 22, 33, 44];
    for (let i = 0; i < spikePositions.length; i++) {
      const sx = spikePositions[i];
      const spikeH = i === 1 || i === 2 ? 6.2 : 4.8;
      ctx.fillStyle = isFlash ? '#FFFFFF' : '#EDE7D6';
      ctx.strokeStyle = t.outline;
      ctx.lineWidth = 1.05;
      ctx.beginPath();
      ctx.moveTo(sx - 3.0, -3.5);
      ctx.lineTo(sx + 0.4, -3.5 - spikeH);
      ctx.lineTo(sx + 3.2, -3.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Main lavender-purple ClampB clam shell body
    const shellBase = isFlash ? '#E6D6FF' : '#6F55A6';
    const shellMid = isFlash ? '#F5EEFF' : '#9474CC';
    const shellHighlight = isFlash ? '#FFFFFF' : '#C8B0F5';

    ctx.fillStyle = shellBase;
    ctx.strokeStyle = t.outline;
    ctx.lineWidth = 1.35;
    ctx.beginPath();
    ctx.moveTo(1, 0);
    ctx.quadraticCurveTo(gateLen * 0.25, -6.4, gateLen * 0.52, -6.2);
    ctx.quadraticCurveTo(gateLen * 0.82, -5.8, gateLen - 1, -1.2);
    ctx.lineTo(gateLen - 1, 2.6);
    ctx.quadraticCurveTo(gateLen * 0.55, 5.4, 2, 3.6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Ridged scalloped shell ribs curving across the ClampB armor
    ctx.fillStyle = shellMid;
    ctx.beginPath();
    ctx.moveTo(4, -0.5);
    ctx.quadraticCurveTo(gateLen * 0.5, -4.6, gateLen - 4, -0.4);
    ctx.lineTo(gateLen - 5, 1.8);
    ctx.quadraticCurveTo(gateLen * 0.5, 3.4, 5, 2.0);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = t.outline;
    ctx.lineWidth = 0.85;
    for (const rx of [14, 24, 34, 43]) {
      ctx.beginPath();
      ctx.moveTo(rx, -4.4);
      ctx.quadraticCurveTo(rx + 1.5, -0.5, rx - 0.5, 3.0);
      ctx.stroke();
    }

    // Bright upper lavender specular edge
    ctx.strokeStyle = shellHighlight;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(6, -3.8);
    ctx.quadraticCurveTo(gateLen * 0.5, -5.2, gateLen - 7, -2.2);
    ctx.stroke();

    // Dark inner-shell crevice + peeking ClampB eyes when snapped shut
    if (isClosedEnough) {
      ctx.fillStyle = '#151226';
      ctx.beginPath();
      ctx.ellipse(gateLen * 0.5, 0.2, 10.5, 2.5, 0, 0, Math.PI * 2);
      ctx.fill();

      const blinking = g.eyeBlinkMs > 120;
      if (!blinking) {
        // Twin fierce pinpoint ClampB eye glints
        ctx.fillStyle = isFlash ? '#6DF8FF' : '#FFFDF5';
        ctx.fillRect(gateLen * 0.5 - 5.2, -0.9, 2.8, 1.8);
        ctx.fillRect(gateLen * 0.5 + 2.4, -0.9, 2.8, 1.8);
        ctx.fillStyle = '#1A142B';
        ctx.fillRect(gateLen * 0.5 - 4.0, -0.5, 1.1, 1.1);
        ctx.fillRect(gateLen * 0.5 + 3.0, -0.5, 1.1, 1.1);
      } else {
        // Brief happy/guarded squint line on snap-shut or bounce impact
        ctx.strokeStyle = '#C8B0F5';
        ctx.lineWidth = 0.9;
        ctx.beginPath();
        ctx.moveTo(gateLen * 0.5 - 5.2, 0.2);
        ctx.lineTo(gateLen * 0.5 - 2.2, 0.2);
        ctx.moveTo(gateLen * 0.5 + 2.2, 0.2);
        ctx.lineTo(gateLen * 0.5 + 5.2, 0.2);
        ctx.stroke();
      }
    }

    ctx.restore();

    // 4. Riveted brass hinge collar at (315, 194)
    ctx.fillStyle = '#D8AE48';
    ctx.strokeStyle = t.outline;
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.arc(hingeX, hingeY, 4.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#FFF3B0';
    ctx.beginPath();
    ctx.arc(hingeX - 0.9, hingeY - 0.9, 1.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  private drawItemShopBuilding(
    ctx: CanvasRenderingContext2D,
    engine: Table1Engine,
    state: GameState,
    t: TableThemePalette,
  ): void {
    // Sunken Pirate Ship Item Shop nestled in the upper-right area above the plunger exit
    const cx = engine.itemShop.x;
    const cy = engine.itemShop.y;
    const open = state.itemShopOpen || state.phase === 'ITEM_SHOP';
    const openAmt = engine.itemShop.chestOpenProgress;
    const flash = engine.itemShop.flashMs > 0;
    const now = performance.now();
    const pulse = Math.floor(now / 180) % 2 === 0;
    const sway = Math.sin(now * 0.0022) * 2.2;

    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    // Enlarge the Sunken Pirate Ship (1.28x) so it commands the upper-right corner cleanly above the plunger exit
    const recoilTilt =
      engine.itemShop.recoilMs > 0
        ? Math.sin((engine.itemShop.recoilMs / 260) * Math.PI * 2) * 0.085
        : 0;
    ctx.translate(cx, cy);
    ctx.rotate(recoilTilt);
    ctx.scale(1.28, 1.28);
    ctx.translate(-cx, -cy);

    // 1. Dark sunken seabed shadow beneath the shipwreck
    ctx.fillStyle = t.id === 'table1' ? '#0C2538' : '#1E222B';
    ctx.beginPath();
    ctx.ellipse(cx + 1, cy + 25, 34, 9, -0.06, 0, Math.PI * 2);
    ctx.fill();

    // 2. Snapped timber mast, angled yardarm, tattered sea-bleached sail & Arc-Jolly-Roger flag (behind ball orbit)
    ctx.save();
    ctx.translate(cx + 3, cy - 16);

    // Crooked weathered mainmast rising gently into open upper-right water (well below outer arch!)
    ctx.strokeStyle = t.outline;
    ctx.lineWidth = 5.2;
    ctx.beginPath();
    ctx.moveTo(0, 6);
    ctx.lineTo(3, -34);
    ctx.stroke();
    ctx.strokeStyle = '#6B4226';
    ctx.lineWidth = 3;
    ctx.stroke();

    // Angled broken yardarm spar
    ctx.strokeStyle = t.outline;
    ctx.lineWidth = 3.8;
    ctx.beginPath();
    ctx.moveTo(-16, -21);
    ctx.lineTo(18, -26);
    ctx.stroke();
    ctx.strokeStyle = '#7D5033';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Tattered billowing sea-bleached pirate sail swaying gently in the underwater current
    ctx.beginPath();
    ctx.moveTo(-14, -20);
    ctx.lineTo(16, -25);
    ctx.quadraticCurveTo(18 + sway * 0.6, -12, 13 + sway, -5);
    ctx.lineTo(7 + sway * 0.8, -9);
    ctx.lineTo(1 + sway * 0.9, -4);
    ctx.lineTo(-5 + sway * 0.7, -8);
    ctx.lineTo(-12 + sway * 0.5, -5);
    ctx.quadraticCurveTo(-15, -12, -14, -20);
    ctx.closePath();
    ctx.fillStyle = open ? '#E3DEC8' : '#BDBCA8';
    ctx.fill();
    ctx.strokeStyle = t.outline;
    ctx.lineWidth = 1.25;
    ctx.stroke();

    // Subtle sail seam stripe + weathered sea-stain
    ctx.strokeStyle = '#8F968E';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-4, -21);
    ctx.lineTo(-3 + sway * 0.6, -8);
    ctx.moveTo(6, -23);
    ctx.lineTo(7 + sway * 0.8, -9);
    ctx.stroke();

    // Fluttering dark-navy Arc-Jolly-Roger pirate pennant at masthead!
    ctx.beginPath();
    ctx.moveTo(3, -34);
    ctx.quadraticCurveTo(11, -36 + sway * 0.35, 19, -32 + sway * 0.5);
    ctx.lineTo(15, -29 + sway * 0.45);
    ctx.lineTo(19, -26 + sway * 0.5);
    ctx.quadraticCurveTo(11, -28 + sway * 0.25, 3, -27);
    ctx.closePath();
    ctx.fillStyle = '#192231';
    ctx.fill();
    ctx.strokeStyle = t.outline;
    ctx.lineWidth = 1.1;
    ctx.stroke();

    // Tiny retro Pinball skull-emblem on the pirate pennant
    ctx.fillStyle = PALETTE.WHITE;
    ctx.beginPath();
    ctx.arc(9.5, -30.5 + sway * 0.25, 2.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.RED;
    ctx.beginPath();
    ctx.arc(9.5, -30.5 + sway * 0.25, 2.2, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 3. Weathered Sunken Pirate Ship Wooden Hull (x: ~244..304, y: ~126..176)
    // Protruding wooden bowsprit pointing down-left toward mid-playfield
    ctx.strokeStyle = t.outline;
    ctx.lineWidth = 4.6;
    ctx.beginPath();
    ctx.moveTo(cx - 24, cy + 4);
    ctx.lineTo(cx - 35, cy - 3);
    ctx.stroke();
    ctx.strokeStyle = '#7D5033';
    ctx.lineWidth = 2.4;
    ctx.stroke();

    // Raised stern captain's quarterdeck cabin (upper-right)
    ctx.beginPath();
    ctx.moveTo(cx + 12, cy - 16);
    ctx.lineTo(cx + 28, cy - 20);
    ctx.lineTo(cx + 30, cy + 12);
    ctx.lineTo(cx + 12, cy + 14);
    ctx.closePath();
    ctx.fillStyle = '#54321D';
    ctx.fill();
    ctx.strokeStyle = t.outline;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Gold stern rail trim & two glowing amber captain-cabin portholes
    ctx.strokeStyle = '#C9963B';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(cx + 13, cy - 15);
    ctx.lineTo(cx + 27, cy - 18.5);
    ctx.stroke();

    for (const [px, py] of [
      [cx + 18.5, cy - 6],
      [cx + 24.5, cy - 7.5],
    ]) {
      ctx.fillStyle = t.outline;
      ctx.beginPath();
      ctx.arc(px, py, 2.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = open ? (pulse ? '#FFF0A8' : '#E8B955') : '#B38736';
      ctx.beginPath();
      ctx.arc(px, py, 1.7, 0, Math.PI * 2);
      ctx.fill();
    }

    // Main sunken wooden hull body (curved keel matching physics bounds x:248..300, y:126..174)
    ctx.beginPath();
    ctx.moveTo(cx - 27, cy + 1);
    ctx.lineTo(cx + 26, cy - 2);
    ctx.quadraticCurveTo(cx + 29, cy + 14, cx + 22, cy + 20);
    ctx.quadraticCurveTo(cx + 1, cy + 28, cx - 22, cy + 20);
    ctx.quadraticCurveTo(cx - 28, cy + 13, cx - 27, cy + 1);
    ctx.closePath();
    ctx.fillStyle = flash ? PALETTE.WHITE : '#6B4226';
    ctx.fill();
    ctx.strokeStyle = t.outline;
    ctx.lineWidth = 1.7;
    ctx.stroke();

    // Lower darker oak hull shadow band + plank seam stripes
    ctx.beginPath();
    ctx.moveTo(cx - 25, cy + 11);
    ctx.quadraticCurveTo(cx, cy + 16, cx + 25, cy + 10);
    ctx.quadraticCurveTo(cx + 24, cy + 18, cx + 21, cy + 19.5);
    ctx.quadraticCurveTo(cx + 1, cy + 27, cx - 21, cy + 19.5);
    ctx.quadraticCurveTo(cx - 25, cy + 16, cx - 25, cy + 11);
    ctx.closePath();
    ctx.fillStyle = '#472916';
    ctx.fill();

    ctx.strokeStyle = '#3B2111';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx - 25, cy + 6);
    ctx.quadraticCurveTo(cx, cy + 10, cx + 26, cy + 5);
    ctx.moveTo(cx - 23, cy + 13);
    ctx.quadraticCurveTo(cx, cy + 18, cx + 24, cy + 12);
    ctx.stroke();

    // Upper deck gunwale oak trim strip
    ctx.strokeStyle = '#9C6B43';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx - 25, cy + 2);
    ctx.lineTo(cx + 25, cy - 1);
    ctx.stroke();

    // Brass cannon ports along the sunken broadside
    for (const [bx, by] of [
      [cx - 17, cy + 9.5],
      [cx + 16, cy + 8],
    ]) {
      ctx.fillStyle = t.outline;
      ctx.fillRect(bx - 2.5, by - 2.5, 5, 5);
      ctx.fillStyle = '#C9963B';
      ctx.fillRect(bx - 1.5, by - 1.5, 3, 3);
    }

    // Small clinging reef coral & barnacles on the sunken hull keel
    ctx.fillStyle = '#D9534F';
    ctx.strokeStyle = t.outline;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(cx + 22, cy + 17, 3.2, 0, Math.PI * 2);
    ctx.arc(cx + 25.5, cy + 14, 2.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#4FB3BF';
    ctx.beginPath();
    ctx.arc(cx - 20, cy + 18, 2.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Crisp weathered ARMORY plaque centered on the pirate ship's hull
    drawPixelText(
      ctx,
      'ARMORY',
      cx,
      cy + 14.5,
      flash ? PALETTE.BLUE_DARK : open ? (pulse ? PALETTE.WHITE : '#F4C852') : '#D9CBB2',
      1,
      'center',
      t.outline,
    );

    // 4. INTERACTIVE TREASURE CHEST ON THE OPEN DECK (opens to admit ball into Item Shop!)
    const chestX = cx - 2;
    const chestY = cy - 4;
    const cw = 26;
    const ch = 13;

    // Subtle glowing treasure portal aura behind open chest
    if (openAmt > 0.05) {
      ctx.save();
      ctx.globalAlpha = openAmt * (pulse ? 0.55 : 0.36);
      ctx.fillStyle = '#F4C852';
      ctx.beginPath();
      ctx.ellipse(chestX, chestY - 4, 17, 11, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = t.accentSecondary;
      ctx.beginPath();
      ctx.ellipse(chestX, chestY - 3, 11, 7, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Hinged domed oak & gold-banded chest lid (swings open upward & back as openAmt goes 0 -> 1!)
    const lidLift = openAmt * 11.5;
    const lidHeight = 9 - openAmt * 1.5;
    ctx.save();
    ctx.translate(chestX, chestY - 3 - lidLift);

    // Open chest lid inner lining (visible when swung up)
    if (openAmt > 0.1) {
      ctx.fillStyle = '#3B2111';
      ctx.strokeStyle = t.outline;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.rect(-cw * 0.5, 0, cw, 4.5 * openAmt);
      ctx.fill();
      ctx.stroke();
    }

    // Domed wooden chest lid exterior
    ctx.beginPath();
    ctx.moveTo(-cw * 0.5, 0);
    ctx.quadraticCurveTo(-cw * 0.5, -lidHeight, 0, -lidHeight - 1);
    ctx.quadraticCurveTo(cw * 0.5, -lidHeight, cw * 0.5, 0);
    ctx.closePath();
    ctx.fillStyle = flash ? PALETTE.WHITE : '#8A5229';
    ctx.fill();
    ctx.strokeStyle = t.outline;
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // Gold iron straps across domed lid
    ctx.fillStyle = '#E0AF46';
    ctx.fillRect(-cw * 0.36, -lidHeight + 1.5, 3, lidHeight - 1.5);
    ctx.fillRect(cw * 0.36 - 3, -lidHeight + 1.5, 3, lidHeight - 1.5);
    ctx.strokeStyle = t.outline;
    ctx.lineWidth = 1;
    ctx.strokeRect(-cw * 0.36, -lidHeight + 1.5, 3, lidHeight - 1.5);
    ctx.strokeRect(cw * 0.36 - 3, -lidHeight + 1.5, 3, lidHeight - 1.5);
    ctx.restore();

    // Glowing gold coins, jewels & Item Shop portal inside the open chest mouth!
    if (openAmt > 0.08) {
      const mouthH = Math.max(3, openAmt * 10);
      ctx.fillStyle = '#1B110B';
      ctx.fillRect(chestX - cw * 0.46, chestY - 3 - mouthH * 0.65, cw * 0.92, mouthH);

      // Heaped golden coins & turquoise/ruby gems glistening inside
      for (const [gx, gy, gr, gc] of [
        [-7, -4.5, 2.6, '#F4C852'],
        [-2.5, -6, 2.8, '#FFE98A'],
        [2.5, -5.5, 2.7, '#F4C852'],
        [7, -4, 2.4, '#4FB3BF'],
        [0, -3.8, 2.3, '#E04E31'],
      ] as const) {
        ctx.fillStyle = gc;
        ctx.beginPath();
        ctx.arc(chestX + gx, chestY + gy * openAmt, gr * Math.min(1, openAmt * 1.2), 0, Math.PI * 2);
        ctx.fill();
      }

      // Sparkling turquoise entry shimmer when chest is wide open
      if (open && pulse) {
        ctx.fillStyle = PALETTE.WHITE;
        ctx.fillRect(chestX - 6, chestY - 8, 2, 2);
        ctx.fillRect(chestX + 4, chestY - 9, 2, 2);
      }
    }

    // Treasure Chest front wooden coffer base
    ctx.fillStyle = flash ? PALETTE.WHITE : '#7A4723';
    ctx.strokeStyle = t.outline;
    ctx.lineWidth = 1.4;
    ctx.fillRect(chestX - cw * 0.5, chestY - 3, cw, ch);
    ctx.strokeRect(chestX - cw * 0.5, chestY - 3, cw, ch);

    // Gold vertical corner bands & rim trim on chest front
    ctx.fillStyle = '#E0AF46';
    ctx.fillRect(chestX - cw * 0.36, chestY - 3, 3, ch);
    ctx.fillRect(chestX + cw * 0.36 - 3, chestY - 3, 3, ch);
    ctx.fillRect(chestX - cw * 0.5, chestY - 3, cw, 2.2);
    ctx.strokeStyle = t.outline;
    ctx.lineWidth = 1;
    ctx.strokeRect(chestX - cw * 0.36, chestY - 3, 3, ch);
    ctx.strokeRect(chestX + cw * 0.36 - 3, chestY - 3, 3, ch);

    // Gleaming brass padlock clasp (locked when closed; unlatched & glowing when open)
    ctx.fillStyle = open ? (pulse ? PALETTE.WHITE : '#FFE98A') : '#E0AF46';
    ctx.strokeStyle = t.outline;
    ctx.lineWidth = 1.1;
    ctx.fillRect(chestX - 3, chestY - 4.5, 6, 5.5);
    ctx.strokeRect(chestX - 3, chestY - 4.5, 6, 5.5);
    ctx.fillStyle = open ? t.accentSecondary : t.outline;
    ctx.fillRect(chestX - 0.8, chestY - 2.8, 1.6, 2.3);

    ctx.restore();
  }

  private drawItemShopCannon(
    ctx: CanvasRenderingContext2D,
    engine: Table1Engine,
    t: TableThemePalette,
  ): void {
    const pm = engine.itemShop;
    if (pm.cannonExtend <= 0.01 && pm.cannonMuzzleFlashMs <= 0) return;

    const now = performance.now();
    // Anchor at the lower-left broadside gunport of the Sunken Pirate Ship
    const portX = pm.x - 16; // 258
    const portY = pm.y + 14; // 160
    const aimAngle = Math.atan2(7.4, -1.25); // Firing vector down-left into open water
    const slide = pm.cannonExtend * 17 - pm.cannonRecoil * 6.5;

    ctx.save();
    ctx.translate(portX, portY);
    ctx.rotate(aimAngle);

    // Dark gunport recess behind the sliding cannon barrel
    ctx.fillStyle = t.outline;
    ctx.beginPath();
    ctx.arc(0, 0, 6.2, 0, Math.PI * 2);
    ctx.fill();

    // Sliding cast-iron tapered pirate cannon barrel
    if (pm.cannonExtend > 0.01) {
      ctx.save();
      ctx.translate(slide, 0);

      // Barrel body (tapers slightly toward flared muzzle)
      ctx.fillStyle = '#2B313C';
      ctx.strokeStyle = t.outline;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-12, -5.6);
      ctx.lineTo(7, -4.4);
      ctx.lineTo(10, -5.8);
      ctx.lineTo(12, -5.8);
      ctx.lineTo(12, 5.8);
      ctx.lineTo(10, 5.8);
      ctx.lineTo(7, 4.4);
      ctx.lineTo(-12, 5.6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Metallic highlight stripe along upper barrel
      ctx.fillStyle = '#566173';
      ctx.fillRect(-10, -3.6, 17, 2.2);

      // Twin golden brass reinforcing bands
      ctx.fillStyle = '#E0AF46';
      ctx.fillRect(-7, -5.4, 2.8, 10.8);
      ctx.fillRect(2, -4.7, 2.6, 9.4);
      ctx.fillRect(9.8, -5.6, 2.2, 11.2);

      // Dark hollow muzzle bore
      ctx.fillStyle = '#10141C';
      ctx.fillRect(10.8, -3.2, 1.8, 6.4);

      // Sizzling sparkling fuse during AIMING phase!
      if (pm.cannonPhase === 'AIMING') {
        const spark = 0.5 + 0.5 * Math.sin(now * 0.06);
        ctx.strokeStyle = '#C9963B';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.moveTo(-9, -4.5);
        ctx.quadraticCurveTo(-13, -9, -11, -12);
        ctx.stroke();

        ctx.fillStyle = spark > 0.5 ? '#FFF399' : '#FF7B2E';
        ctx.beginPath();
        ctx.arc(-11, -12, 2.6 + spark * 1.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = PALETTE.WHITE;
        ctx.fillRect(-12, -13, 2, 2);
      }

      ctx.restore();
    }

    // Fiery starburst muzzle flash & expanding underwater cannon smoke rings!
    if (pm.cannonMuzzleFlashMs > 0) {
      const f = pm.cannonMuzzleFlashMs / 280; // 1 -> 0
      const muzzleX = slide + 13;

      // Expanding smoke / water-blast rings
      ctx.save();
      ctx.strokeStyle = '#E6F7FA';
      ctx.globalAlpha = f * 0.78;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(muzzleX + (1 - f) * 14, 0, 5 + (1 - f) * 14, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = f * 0.52;
      ctx.fillStyle = '#CFE9F2';
      ctx.beginPath();
      ctx.arc(muzzleX + (1 - f) * 9, -4 - (1 - f) * 4, 3.5 + (1 - f) * 3, 0, Math.PI * 2);
      ctx.arc(muzzleX + (1 - f) * 9, 4 + (1 - f) * 4, 3.5 + (1 - f) * 3, 0, Math.PI * 2);
      ctx.fill();

      // Fiery golden-orange muzzle starburst
      ctx.globalAlpha = Math.min(1, f * 1.25);
      ctx.fillStyle = '#FF7B2E';
      ctx.beginPath();
      ctx.moveTo(muzzleX - 1, 0);
      ctx.lineTo(muzzleX + 12 * f + 6, -6 * f - 2);
      ctx.lineTo(muzzleX + 7 * f + 4, 0);
      ctx.lineTo(muzzleX + 16 * f + 7, 0);
      ctx.lineTo(muzzleX + 7 * f + 4, 0);
      ctx.lineTo(muzzleX + 12 * f + 6, 6 * f + 2);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#FFF3A8';
      ctx.beginPath();
      ctx.arc(muzzleX + 3, 0, 4.5 * f + 1.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    ctx.restore();
  }

  private drawRampFloorShadow(
    ctx: CanvasRenderingContext2D,
    engine: Table1Engine,
    t: TableThemePalette,
  ): void {
    const pts = engine.rampPath;
    if (pts.length < 2) return;

    ctx.save();
    ctx.strokeStyle = t.accentPrimaryDark;
    ctx.lineWidth = 26;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.globalAlpha = 0.28;
    ctx.beginPath();
    ctx.moveTo(pts[0].x + 4, pts[0].y + 6);
    for (let i = 1; i < pts.length; i++) {
      ctx.lineTo(pts[i].x + 4, pts[i].y + 6);
    }
    ctx.stroke();

    // Sleek slim Branch Hydro Tube floor shadow leading to enlarged Sunken Pirate Ship
    const branch = engine.itemShopBranchPath;
    if (branch.length >= 3) {
      ctx.lineWidth = 14;
      ctx.beginPath();
      ctx.moveTo(branch[0].x + 3, branch[0].y + 5);
      ctx.quadraticCurveTo(branch[1].x + 3, branch[1].y + 5, branch[2].x + 3, branch[2].y + 5);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawWireformRamp(
    ctx: CanvasRenderingContext2D,
    engine: Table1Engine,
    state: GameState,
    t: TableThemePalette,
  ): void {
    const isWater = t.id === 'table1';
    const path = engine.rampPath;
    if (path.length < 2) return;

    const leftPts: { x: number; y: number }[] = [];
    const rightPts: { x: number; y: number }[] = [];

    for (let i = 0; i < path.length; i++) {
      const prev = path[Math.max(0, i - 1)];
      const next = path[Math.min(path.length - 1, i + 1)];
      const dx = next.x - prev.x;
      const dy = next.y - prev.y;
      const len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len;
      const ny = dx / len;
      const w = path[i].halfWidth;
      leftPts.push({ x: path[i].x + nx * w, y: path[i].y + ny * w });
      rightPts.push({ x: path[i].x - nx * w, y: path[i].y - ny * w });
    }

    // Two hydro jet tubes replace ramp spans:
    // - Ascent Tube (FrenzyTarget + kelp): indices 1..3 ((204,284) -> (208,224) -> (204,162))
    // - Descent Tube (MiniTargetA + kelp): indices 9..11 ((76,382) -> (70,476) -> (62,568))
    const ascStart = 1;
    const ascEnd = 3;
    const descStart = 9;
    const descEnd = 11;

    // Subtle translucent aqua-pipe water bed for open wire sections in Water Theme
    if (isWater) {
      ctx.save();
      ctx.strokeStyle = t.accentPrimary;
      ctx.globalAlpha = 0.2;
      ctx.lineWidth = 22;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (const seg of [
        path.slice(0, ascStart + 1),
        path.slice(ascEnd, descStart + 1),
        path.slice(descEnd),
      ]) {
        if (seg.length < 2) continue;
        ctx.beginPath();
        ctx.moveTo(seg[0].x, seg[0].y);
        for (let i = 1; i < seg.length; i++) {
          ctx.lineTo(seg[i].x, seg[i].y);
        }
        ctx.stroke();
      }
      ctx.restore();
    }

    // Wireform cross-ties on non-tube sections
    ctx.strokeStyle = isWater ? t.accentSecondaryDark : t.accentPrimaryDark;
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    for (let i = 0; i < path.length; i++) {
      if ((i > ascStart && i < ascEnd) || (i > descStart && i < descEnd)) continue;
      ctx.beginPath();
      ctx.moveTo(leftPts[i].x, leftPts[i].y);
      ctx.lineTo(rightPts[i].x, rightPts[i].y);
      ctx.stroke();
    }

    const drawRailPolyline = (
      pts: { x: number; y: number }[],
      ox: number,
      oy: number,
      color: string,
      width: number,
    ): void => {
      if (pts.length < 2) return;
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(pts[0].x + ox, pts[0].y + oy);
      for (let i = 1; i < pts.length - 1; i++) {
        const midX = (pts[i].x + pts[i + 1].x) * 0.5 + ox;
        const midY = (pts[i].y + pts[i + 1].y) * 0.5 + oy;
        ctx.quadraticCurveTo(pts[i].x + ox, pts[i].y + oy, midX, midY);
      }
      const last = pts[pts.length - 1];
      ctx.lineTo(last.x + ox, last.y + oy);
      ctx.stroke();
    };

    const railColor = engine.ballOnRamp ? t.white : isWater ? t.accentSecondary : t.accentPrimary;
    const railSegments = [
      leftPts.slice(0, ascStart + 1),
      rightPts.slice(0, ascStart + 1),
      leftPts.slice(ascEnd, descStart + 1),
      rightPts.slice(ascEnd, descStart + 1),
      leftPts.slice(descEnd),
      rightPts.slice(descEnd),
    ];
    for (const pts of railSegments) {
      drawRailPolyline(pts, 2, 3, t.accentPrimaryDark, 4);
      drawRailPolyline(pts, 0, 0, t.outline, 5);
      drawRailPolyline(pts, 0, 0, railColor, 3);
    }

    // Draw all three Hydro Jet Tubes' back glass walls, rushing water currents & back kelp behind the ball
    const branchActive = engine.isBallInItemShopBranchTube() || state.itemShopOpen;
    this.drawJetTubeBackForSpan(ctx, path, ascStart, engine.isBallInAscentJetTube(), t, 1.0);
    // Compact slim Hydro Tube Branch leading into the enlarged Sunken Pirate Ship
    this.drawJetTubeBackForSpan(ctx, engine.itemShopBranchPath, 0, branchActive, t, 0.56);
    // Back coils of MiniBossA wrapping BEHIND the Descent Hydro Tube!
    this.drawMiniBossATubeWrap(ctx, engine, t, 'back');
    this.drawJetTubeBackForSpan(ctx, path, descStart, engine.isBallInJetTube(), t, 1.0);

    // Animated Y-junction diverter flap inside the upper Ascent Tube (pivots right toward Pirate Ship when open!)
    if (engine.itemShopBranchPath.length >= 3) {
      const open = state.itemShopOpen;
      const pulse = Math.floor(performance.now() / 160) % 2 === 0;
      const j = engine.itemShopBranchPath[0];
      ctx.save();
      ctx.translate(j.x, j.y);
      ctx.rotate(open ? -0.62 : -1.52);
      ctx.fillStyle = t.outline;
      ctx.fillRect(-2, -3.5, 16, 7);
      ctx.fillStyle = open ? (pulse ? PALETTE.WHITE : '#F4C852') : '#4FB3BF';
      ctx.fillRect(-1, -2.2, 14, 4.4);
      ctx.fillStyle = t.outline;
      ctx.beginPath();
      ctx.arc(0, 0, 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  private sampleJetTube(
    path: Table1Engine['rampPath'],
    startIdx: number,
    frac: number,
  ): { x: number; y: number; tx: number; ty: number; nx: number; ny: number } {
    const p0 = path[startIdx];
    const p1 = path[startIdx + 1];
    const p2 = path[startIdx + 2];
    const f = Math.max(0, Math.min(1, frac));
    const u = 1 - f;
    const x = u * u * p0.x + 2 * u * f * p1.x + f * f * p2.x;
    const y = u * u * p0.y + 2 * u * f * p1.y + f * f * p2.y;
    const dx = 2 * u * (p1.x - p0.x) + 2 * f * (p2.x - p1.x);
    const dy = 2 * u * (p1.y - p0.y) + 2 * f * (p2.y - p1.y);
    const len = Math.hypot(dx, dy) || 1;
    const tx = dx / len;
    const ty = dy / len;
    // Always orient normal (nx, ny) consistently toward screen-RIGHT (+x) for clean glass highlights & kelp placement
    const sign = ty >= 0 ? 1 : -1;
    return { x, y, tx, ty, nx: ty * sign, ny: -tx * sign };
  }

  private drawKelpBlade(
    ctx: CanvasRenderingContext2D,
    baseX: number,
    baseY: number,
    angleRad: number,
    length: number,
    width: number,
    sway: number,
    fillColor: string,
    veinColor: string,
    outlineColor: string,
  ): void {
    ctx.save();
    ctx.translate(baseX, baseY);
    ctx.rotate(angleRad + sway);

    const w = width;
    const l = length;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(l * 0.25, -w, l * 0.55, -w * 0.45, l * 0.72, -w * 0.75);
    ctx.quadraticCurveTo(l * 0.92, -w * 0.35, l, 0);
    ctx.quadraticCurveTo(l * 0.88, w * 0.42, l * 0.68, w * 0.72);
    ctx.bezierCurveTo(l * 0.48, w * 0.42, l * 0.25, w * 0.95, 0, 0);
    ctx.closePath();

    ctx.fillStyle = fillColor;
    ctx.fill();
    ctx.strokeStyle = outlineColor;
    ctx.lineWidth = 1.25;
    ctx.stroke();

    // Organic central kelp midrib vein
    ctx.strokeStyle = veinColor;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(1.5, 0);
    ctx.quadraticCurveTo(l * 0.45, -w * 0.14, l * 0.86, 0);
    ctx.stroke();

    ctx.restore();
  }

  private drawJetTubeBackForSpan(
    ctx: CanvasRenderingContext2D,
    path: Table1Engine['rampPath'],
    startIdx: number,
    active: boolean,
    t: TableThemePalette,
    tubeScale = 1.0,
  ): void {
    if (path.length < startIdx + 3) return;
    const p0 = path[startIdx];
    const p1 = path[startIdx + 1];
    const p2 = path[startIdx + 2];
    const now = performance.now();

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Back dark kelp fronds peeking out from behind the main glass tubes (omitted on slim branch tube)
    if (tubeScale >= 0.8) {
      const phaseOff = startIdx * 0.7;
      const swayA = Math.sin(now * 0.0024 + phaseOff) * 0.09;
      const swayB = Math.sin(now * 0.0029 + 1.4 + phaseOff) * 0.09;
      const pBack1 = this.sampleJetTube(path, startIdx, 0.24);
      const pBack2 = this.sampleJetTube(path, startIdx, 0.44);
      const pBack3 = this.sampleJetTube(path, startIdx, 0.76);

      this.drawKelpBlade(ctx, pBack1.x + 8, pBack1.y - 2, -0.55, 21, 5.8, swayA, '#174B3A', '#2B7A5B', t.outline);
      this.drawKelpBlade(ctx, pBack2.x + 7, pBack2.y + 4, 0.42, 22, 5.8, -swayB, '#174B3A', '#2B7A5B', t.outline);
      this.drawKelpBlade(ctx, pBack3.x + 7, pBack3.y - 2, -0.25, 18, 5.2, swayA, '#174B3A', '#2B7A5B', t.outline);
    }

    // Outer dark casing shadow & glass tube back wall (butt caps terminate flush inside top/bottom collars)
    ctx.save();
    ctx.lineCap = 'butt';
    ctx.strokeStyle = t.outline;
    ctx.lineWidth = 31 * tubeScale;
    ctx.beginPath();
    ctx.moveTo(p0.x, p0.y);
    ctx.quadraticCurveTo(p1.x, p1.y, p2.x, p2.y);
    ctx.stroke();

    // Translucent deep aqua tube interior
    ctx.strokeStyle = active ? '#1F6E8C' : '#13465E';
    ctx.lineWidth = 26 * tubeScale;
    ctx.beginPath();
    ctx.moveTo(p0.x, p0.y);
    ctx.quadraticCurveTo(p1.x, p1.y, p2.x, p2.y);
    ctx.stroke();

    // Inner bright aqua water core
    ctx.strokeStyle = active ? '#4FB3BF' : '#236D87';
    ctx.globalAlpha = active ? 0.68 : 0.42;
    ctx.lineWidth = 18 * tubeScale;
    ctx.beginPath();
    ctx.moveTo(p0.x, p0.y);
    ctx.quadraticCurveTo(p1.x, p1.y, p2.x, p2.y);
    ctx.stroke();
    ctx.restore();
    ctx.globalAlpha = 1;

    // Animated rushing hydro jet stream lines & micro-bubbles flowing along the ball's travel direction
    const flowSpeed = active ? 0.0026 : 0.0011;
    const streakCount = tubeScale < 0.8 ? 3 : startIdx === 1 ? 4 : 5;
    for (let k = 0; k < streakCount; k++) {
      const f0 = ((now * flowSpeed + k / streakCount) % 0.86) + 0.04;
      const f1 = Math.min(0.96, f0 + 0.1);
      const laneOff = ((k % 3) - 1) * 5.2 * tubeScale;
      const a = this.sampleJetTube(path, startIdx, f0);
      const b = this.sampleJetTube(path, startIdx, f1);

      ctx.strokeStyle = active ? t.white : '#6CD6DC';
      ctx.globalAlpha = active ? 0.8 : 0.45;
      ctx.lineWidth = (active ? 2 : 1.3) * Math.max(0.75, tubeScale);
      ctx.beginPath();
      ctx.moveTo(a.x + a.nx * laneOff, a.y + a.ny * laneOff);
      ctx.lineTo(b.x + b.nx * laneOff, b.y + b.ny * laneOff);
      ctx.stroke();

      ctx.fillStyle = t.white;
      ctx.beginPath();
      ctx.arc(b.x + b.nx * laneOff, b.y + b.ny * laneOff, (active ? 1.5 : 1.1) * Math.max(0.8, tubeScale), 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.globalAlpha = 1;
    ctx.restore();
  }

  private drawJetTubeGlassAndCollars(
    ctx: CanvasRenderingContext2D,
    path: Table1Engine['rampPath'],
    startIdx: number,
    active: boolean,
    t: TableThemePalette,
    tubeScale = 1.0,
  ): void {
    const p0 = path[startIdx];
    const p1 = path[startIdx + 1];
    const p2 = path[startIdx + 2];

    // Translucent glass front glaze (butt caps flush inside collars so ball visibly zooms INSIDE the tube)
    ctx.save();
    ctx.lineCap = 'butt';
    ctx.strokeStyle = active ? 'rgba(108, 214, 220, 0.28)' : 'rgba(79, 179, 191, 0.18)';
    ctx.lineWidth = 24 * tubeScale;
    ctx.beginPath();
    ctx.moveTo(p0.x, p0.y);
    ctx.quadraticCurveTo(p1.x, p1.y, p2.x, p2.y);
    ctx.stroke();
    ctx.restore();

    // Crisp left & right glass tube edge rails + vertical glass sheen reflection
    const drawOffsetCurve = (offsetPx: number, color: string, width: number, alpha = 1): void => {
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.beginPath();
      for (let i = 0; i <= 14; i++) {
        const s = this.sampleJetTube(path, startIdx, i / 14);
        const px = s.x + s.nx * offsetPx;
        const py = s.y + s.ny * offsetPx;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
      ctx.restore();
    };

    drawOffsetCurve(-13.5 * tubeScale, active ? t.white : '#4FB3BF', Math.max(1.5, 2.2 * tubeScale), 0.9);
    drawOffsetCurve(13.5 * tubeScale, active ? t.white : '#2A7FA8', Math.max(1.5, 2.2 * tubeScale), 0.9);
    drawOffsetCurve(-7.5 * tubeScale, t.white, Math.max(1.8, 3.2 * tubeScale), active ? 0.42 : 0.24);
    drawOffsetCurve(8.5 * tubeScale, '#6CD6DC', Math.max(1.0, 1.4 * tubeScale), 0.22);

    // Subtle curved acrylic glass pressure ribs across the front of the tube
    const ribs = tubeScale < 0.8 ? [0.5] : startIdx === 1 ? [0.28, 0.72] : [0.22, 0.5, 0.78];
    for (const frac of ribs) {
      const s = this.sampleJetTube(path, startIdx, frac);
      ctx.strokeStyle = active ? t.white : '#6CD6DC';
      ctx.globalAlpha = active ? 0.65 : 0.35;
      ctx.lineWidth = Math.max(1.2, 1.6 * tubeScale);
      ctx.beginPath();
      ctx.moveTo(s.x - s.nx * (12.5 * tubeScale), s.y - s.ny * (12.5 * tubeScale));
      ctx.quadraticCurveTo(
        s.x + s.tx * (4.5 * tubeScale),
        s.y + s.ty * (4.5 * tubeScale),
        s.x + s.nx * (12.5 * tubeScale),
        s.y + s.ny * (12.5 * tubeScale),
      );
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // Pressurized Intake & Exhaust Collars anchoring the jet tube to the wire rails
    const drawCollar = (frac: number): void => {
      const s = this.sampleJetTube(path, startIdx, frac);
      const ang = Math.atan2(s.ny, s.nx);
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(ang);
      ctx.scale(tubeScale, tubeScale);

      ctx.fillStyle = t.outline;
      ctx.fillRect(-17.5, -5.5, 35, 11);
      ctx.fillStyle = '#1B5675';
      ctx.fillRect(-16.5, -4.5, 33, 9);
      ctx.fillStyle = active ? t.white : '#4FB3BF';
      ctx.fillRect(-15.5, -2, 31, 3);
      ctx.fillStyle = t.outline;
      ctx.fillRect(-13.5, -1.5, 2.5, 3);
      ctx.fillRect(11, -1.5, 2.5, 3);
      ctx.restore();
    };
    drawCollar(0.01);
    drawCollar(0.99);
  }

  private drawJetTubeOverlay(
    ctx: CanvasRenderingContext2D,
    engine: Table1Engine,
    state: GameState,
    t: TableThemePalette,
  ): void {
    const path = engine.rampPath;
    if (path.length < 12) return;
    const now = performance.now();

    // === A. ASCENT HYDRO TUBE (indices 1..3) + KELP + PEEKING FRENZYTARGET ===
    {
      const startIdx = 1;
      const active = engine.isBallInAscentJetTube();
      const flutterBoost = active ? 2.4 : 1;

      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      this.drawJetTubeGlassAndCollars(ctx, path, startIdx, active, t);

      const sway1 = Math.sin(now * 0.0025 * flutterBoost + 1.1) * 0.08;
      const sway2 = Math.sin(now * 0.003 * flutterBoost + 2.6) * 0.09;
      const sway3 = Math.sin(now * 0.0023 * flutterBoost + 0.4) * 0.08;

      // Kelp vine coiling up around the ascending hydro tube
      const k0 = this.sampleJetTube(path, startIdx, 0.12);
      const k1 = this.sampleJetTube(path, startIdx, 0.42);
      const k2 = this.sampleJetTube(path, startIdx, 0.72);
      const k3 = this.sampleJetTube(path, startIdx, 0.9);
      ctx.strokeStyle = t.outline;
      ctx.lineWidth = 5.2;
      ctx.beginPath();
      ctx.moveTo(k0.x - 10, k0.y);
      ctx.bezierCurveTo(k1.x + 14, k1.y + 6, k2.x - 13, k2.y - 6, k3.x + 10, k3.y);
      ctx.stroke();
      ctx.strokeStyle = '#257054';
      ctx.lineWidth = 3.0;
      ctx.stroke();
      ctx.strokeStyle = '#48A874';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      // Left-flank & lower-right kelp blades
      const lowLeft = this.sampleJetTube(path, startIdx, 0.18);
      const highLeft = this.sampleJetTube(path, startIdx, 0.82);
      this.drawKelpBlade(ctx, lowLeft.x - 6, lowLeft.y, Math.PI - 0.3, 15, 4.6, sway3, '#2A7C59', '#52B378', t.outline);
      this.drawKelpBlade(ctx, highLeft.x - 6, highLeft.y, Math.PI + 0.25, 15, 4.6, -sway2, '#2A7C59', '#52B378', t.outline);

      // Kelp pocket on right flank around FrenzyTarget (frac = 0.50 -> (208, 224), open channel to Item Shop at x=266!)
      const bruxAnchor = this.sampleJetTube(path, startIdx, 0.5);
      this.drawKelpBlade(ctx, bruxAnchor.x + 5, bruxAnchor.y - 10, -0.78, 22, 6.0, sway1, '#246D50', '#48A874', t.outline);
      this.drawKelpBlade(ctx, bruxAnchor.x + 5, bruxAnchor.y + 10, 0.78, 22, 6.0, sway2, '#246D50', '#48A874', t.outline);

      // Vibrant FrenzyTarget sticking its face out between the swaying kelp fronds!
      this.drawPeekingFrenzyTarget(
        ctx,
        engine,
        state,
        bruxAnchor.x + 16,
        bruxAnchor.y,
        now,
        active,
        t.outline,
      );

      // Foreground kelp fronds framing FrenzyTarget's brow & chin so it truly peeks out from between the kelp
      this.drawKelpBlade(ctx, bruxAnchor.x + 2, bruxAnchor.y - 13, -0.32, 18, 5.0, sway2, '#349166', '#6CD19B', t.outline);
      this.drawKelpBlade(ctx, bruxAnchor.x + 2, bruxAnchor.y + 11, 0.34, 18, 5.0, -sway1, '#349166', '#6CD19B', t.outline);

      // 3 Prism hit progress pips rendered cleanly in front of the kelp below FrenzyTarget's chin
      const bruxPipColors = ['#3BF7FF', '#FFE14D', '#FF2EA6'];
      const bruxLit = engine.frenzyTarget.phase === 'CHOMPING' ? 3 : engine.frenzyTarget.hits;
      for (let i = 0; i < 3; i++) {
        const px = bruxAnchor.x + 11 + i * 6.5;
        const py = bruxAnchor.y + 15.5;
        const lit = i < bruxLit;
        ctx.fillStyle = t.outline;
        ctx.beginPath();
        ctx.arc(px, py, 3.0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = lit ? bruxPipColors[i] : '#293B52';
        ctx.beginPath();
        ctx.arc(px, py, 2.0, 0, Math.PI * 2);
        ctx.fill();
      }

      for (const [bx, by] of [
        [bruxAnchor.x + 6, bruxAnchor.y - 10],
        [bruxAnchor.x + 6, bruxAnchor.y + 10],
      ]) {
        ctx.fillStyle = '#6CD19B';
        ctx.strokeStyle = t.outline;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(bx, by, 2.1, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }

    // === B. DESCENT HYDRO TUBE (indices 9..11) + KELP + PEEKING MINITARGETA ===
    {
      const startIdx = 9;
      const active = engine.isBallInJetTube();
      const flutterBoost = active ? 2.4 : 1;

      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      this.drawJetTubeGlassAndCollars(ctx, path, startIdx, active, t);

      const sway1 = Math.sin(now * 0.0026 * flutterBoost) * 0.08;
      const sway2 = Math.sin(now * 0.0031 * flutterBoost + 1.8) * 0.09;
      const sway3 = Math.sin(now * 0.0022 * flutterBoost + 3.2) * 0.08;

      // Curving kelp vine wrapping organically around the descent glass tube
      ctx.strokeStyle = t.outline;
      ctx.lineWidth = 5.4;
      ctx.beginPath();
      const k0 = this.sampleJetTube(path, startIdx, 0.92);
      const k1 = this.sampleJetTube(path, startIdx, 0.68);
      const k2 = this.sampleJetTube(path, startIdx, 0.42);
      const k3 = this.sampleJetTube(path, startIdx, 0.16);
      ctx.moveTo(k0.x - 10, k0.y - 2);
      ctx.bezierCurveTo(k1.x + 14, k1.y + 8, k2.x - 14, k2.y + 10, k3.x + 10, k3.y - 4);
      ctx.stroke();
      ctx.strokeStyle = '#257054';
      ctx.lineWidth = 3.2;
      ctx.stroke();
      ctx.strokeStyle = '#48A874';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      // Lower-tube & upper-left kelp clusters (positioned clear of the Upper-Left Flipper tip!)
      const lowerRight = this.sampleJetTube(path, startIdx, 0.74);
      const lowerLeft = this.sampleJetTube(path, startIdx, 0.84);
      const upperLeft = this.sampleJetTube(path, startIdx, 0.14);
      this.drawKelpBlade(ctx, upperLeft.x - 7, upperLeft.y, Math.PI + 0.25, 16, 4.8, sway3, '#2A7C59', '#52B378', t.outline);
      this.drawKelpBlade(ctx, lowerLeft.x - 6, lowerLeft.y, Math.PI - 0.35, 17, 5.0, sway3, '#2A7C59', '#52B378', t.outline);
      this.drawKelpBlade(ctx, lowerRight.x + 6, lowerRight.y, 0.45, 21, 5.8, sway2, '#2A7C59', '#52B378', t.outline);
      this.drawKelpBlade(ctx, lowerRight.x + 2, lowerRight.y + 8, 1.05, 16, 4.8, -sway1, '#399669', '#73CFA0', t.outline);

      // Mid-kelp cluster behind MiniTargetA's neck
      const miniTargetAAnchor = this.sampleJetTube(path, startIdx, 0.28);
      this.drawKelpBlade(ctx, miniTargetAAnchor.x + 4, miniTargetAAnchor.y - 10, -0.82, 22, 6.2, sway1, '#246D50', '#48A874', t.outline);
      this.drawKelpBlade(ctx, miniTargetAAnchor.x + 5, miniTargetAAnchor.y + 9, 0.76, 21, 5.8, sway2, '#246D50', '#48A874', t.outline);

      // MiniTargetA sticking its goofy face out right between the swaying kelp blades (hides when MiniBossA emerges!)
      if (engine.miniBossA.phase === 'IDLE') {
        this.drawPeekingMiniTargetA(
          ctx,
          miniTargetAAnchor.x + 15,
          miniTargetAAnchor.y,
          now,
          active,
          engine.miniTargetA.flashMs > 0,
          engine.miniTargetA.recoilMs,
          t.outline,
        );
      }

      // Foreground kelp blades overlapping MiniTargetA's neck/chin & top of brow
      this.drawKelpBlade(ctx, miniTargetAAnchor.x + 2, miniTargetAAnchor.y - 14, -0.34, 19, 5.2, sway2, '#349166', '#6CD19B', t.outline);
      this.drawKelpBlade(ctx, miniTargetAAnchor.x + 1, miniTargetAAnchor.y + 11, 0.34, 18, 5.0, -sway1, '#349166', '#6CD19B', t.outline);
      for (const [bx, by] of [
        [miniTargetAAnchor.x + 5, miniTargetAAnchor.y - 10],
        [miniTargetAAnchor.x + 6, miniTargetAAnchor.y + 9],
        [lowerRight.x + 5, lowerRight.y + 2],
      ]) {
        ctx.fillStyle = '#6CD19B';
        ctx.strokeStyle = t.outline;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(bx, by, 2.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      // 3 Prism-Scale progress pips above MiniTargetA's kelp pocket (1/3, 2/3, 3/3 -> MiniBossA!)
      const miniTargetAHits = engine.miniTargetA.hits;
      const pipPulse = Math.floor(now / 150) % 2 === 0;
      for (let i = 0; i < 3; i++) {
        const px = miniTargetAAnchor.x + 9 + i * 7;
        const py = miniTargetAAnchor.y - 21;
        const lit = i < miniTargetAHits || engine.miniBossA.phase !== 'IDLE';
        ctx.fillStyle = t.outline;
        ctx.beginPath();
        ctx.arc(px, py, 3.0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = lit ? (engine.miniBossA.phase !== 'IDLE' && pipPulse ? PALETTE.WHITE : '#E26D7D') : '#122E40';
        ctx.beginPath();
        ctx.arc(px, py, 1.9, 0, Math.PI * 2);
        ctx.fill();
        if (lit) {
          ctx.fillStyle = '#8AE3EB';
          ctx.fillRect(px - 0.8, py - 1.1, 1.2, 1.2);
        }
      }

      // Front coils, graceful head & iridescent mosaic fan tail of MiniBossA wrapping around the Descent Hydro Tube!
      this.drawMiniBossATubeWrap(ctx, engine, t, 'front');
      ctx.restore();
    }

    // === C. SLIM ITEM_SHOP BRANCH HYDRO TUBE (Main Ramp -> Enlarged Sunken Pirate Ship) ===
    const branch = engine.itemShopBranchPath;
    if (branch.length >= 3) {
      const branchActive = engine.isBallInItemShopBranchTube() || state.itemShopOpen;
      const flutterBoost = branchActive ? 2.1 : 1;
      const swayB = Math.sin(now * 0.0028 * flutterBoost + 0.9) * 0.08;

      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      this.drawJetTubeGlassAndCollars(ctx, branch, 0, branchActive, t, 0.56);

      // Delicate kelp tendril coiling gently along the slim branch pipe
      const b0 = this.sampleJetTube(branch, 0, 0.22);
      const b1 = this.sampleJetTube(branch, 0, 0.54);
      const b2 = this.sampleJetTube(branch, 0, 0.84);
      ctx.strokeStyle = t.outline;
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(b0.x - 1, b0.y - 6);
      ctx.quadraticCurveTo(b1.x, b1.y + 7, b2.x, b2.y - 5.5);
      ctx.stroke();
      ctx.strokeStyle = '#257054';
      ctx.lineWidth = 1.8;
      ctx.stroke();

      // Tiny swaying kelp leaves hugging the slim branch pipe
      this.drawKelpBlade(ctx, b1.x - 1, b1.y - 6, -2.1, 9.5, 3.0, swayB, '#2A7C59', '#52B378', t.outline);
      this.drawKelpBlade(ctx, b2.x - 3, b2.y + 5.5, 0.85, 9, 2.8, -swayB, '#2A7C59', '#52B378', t.outline);

      // Pulsing golden flow chevrons inside the slim branch tube whenever the Pirate Ship Treasure Chest is OPEN
      if (state.itemShopOpen) {
        const pulse = Math.floor(now / 160) % 2 === 0;
        for (const frac of [0.36, 0.68]) {
          const pt = this.sampleJetTube(branch, 0, frac);
          const ang = Math.atan2(pt.ty, pt.tx);
          ctx.save();
          ctx.translate(pt.x, pt.y);
          ctx.rotate(ang);
          ctx.strokeStyle = (frac < 0.5 ? pulse : !pulse) ? PALETTE.WHITE : '#F4C852';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(-2.4, -3.2);
          ctx.lineTo(2.2, 0);
          ctx.lineTo(-2.4, 3.2);
          ctx.stroke();
          ctx.restore();
        }
      }
      ctx.restore();
    }
  }

  private drawMiniBossATubeWrap(
    ctx: CanvasRenderingContext2D,
    engine: Table1Engine,
    t: TableThemePalette,
    pass: 'back' | 'front',
  ): void {
    const m = engine.miniBossA;
    if (m.phase === 'IDLE' || m.emergeProgress <= 0.02) return;
    const path = engine.rampPath;
    if (path.length < 12) return;

    const now = performance.now();
    const hitFlash = m.flashMs > 0;
    const prog = m.emergeProgress;
    const wave = m.wavePhase;

    const cream = hitFlash ? PALETTE.WHITE : '#F0E4C4';
    const creamShade = hitFlash ? '#F5EFE0' : '#C9B58C';
    const pink = hitFlash ? PALETTE.WHITE : '#E26D7D';
    const pinkShade = hitFlash ? '#FADBE0' : '#B54356';
    const scaleBlue = hitFlash ? PALETTE.WHITE : '#4C9BD6';
    const scaleLight = hitFlash ? PALETTE.WHITE : '#8AE3EB';

    // Sample helical wrap along Descent Hydro Tube (indices 9..11):
    // u = 0 (tail near lower tube frac=0.86) -> u = 1 (head curving out near upper kelp frac=0.22)
    // Emerges smoothly outward from MiniTargetA's kelp pocket (frac=0.28) as prog goes 0 -> 1!
    const sampleCoil = (u: number): { x: number; y: number; z: number; radius: number } => {
      const targetFrac = 0.86 - u * 0.64; // 0.86 down to 0.22
      const tubeFrac = 0.28 + (targetFrac - 0.28) * prog;
      const tube = this.sampleJetTube(path, 9, tubeFrac);
      const turns = 2.15;
      const theta = -0.35 + u * Math.PI * 2 * turns;
      const wrapR = (17.5 + Math.sin(u * Math.PI) * 2.5) * (0.35 + 0.65 * prog);
      const sway = Math.sin(wave * 1.4 + u * 6.5) * 1.6 * prog;
      // Curve head cleanly out to the right into open water at u -> 1!
      const headReach = Math.pow(Math.max(0, (u - 0.82) / 0.18), 1.4) * 14 * prog;
      const tailReach = Math.pow(Math.max(0, (0.16 - u) / 0.16), 1.3) * 10 * prog;
      const x = tube.x + Math.cos(theta) * wrapR + headReach + tailReach + sway;
      const y = tube.y + Math.sin(theta) * 4.2 + Math.cos(wave + u * 5) * 1.1;
      const z = Math.sin(theta) + (u > 0.86 || u < 0.14 ? 0.6 : 0);
      const taper = 0.68 + Math.sin(u * Math.PI) * 0.32;
      return { x, y, z, radius: (6.2 * taper) * (0.55 + 0.45 * prog) };
    };

    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    const steps = 38;
    const pts = [];
    for (let i = 0; i <= steps; i++) {
      pts.push(sampleCoil(i / steps));
    }

    // Draw overlapping serpentine body discs strictly belonging to the requested depth pass ('back' vs 'front')
    for (let i = 0; i <= steps; i++) {
      const p = pts[i];
      const isFront = p.z >= 0;
      if ((pass === 'front') !== isFront) continue;

      const u = i / steps;
      const inTailBand = u < 0.34;
      const baseFill = inTailBand ? (i % 2 === 0 ? scaleBlue : pink) : pass === 'back' ? creamShade : cream;

      // Crisp dark silhouette + body fill
      ctx.fillStyle = t.outline;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius + 1.4, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = baseFill;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      ctx.fill();

      // Iridescent scale shimmer / pink lateral accent stripe along lower tail & mid body
      if (inTailBand && pass === 'front' && i % 3 === 0) {
        ctx.fillStyle = scaleLight;
        ctx.beginPath();
        ctx.arc(p.x + 1.2, p.y - 1.2, p.radius * 0.42, 0, Math.PI * 2);
        ctx.fill();
      } else if (!inTailBand && pass === 'front' && i % 4 === 0) {
        // Subtle pink lateral diamond accent on MiniBossA's cream body
        ctx.fillStyle = pink;
        ctx.beginPath();
        ctx.ellipse(p.x + 1.6, p.y, 1.8, 1.2, 0.3, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    if (pass === 'front') {
      // 1. ICONIC IRIDESCENT MOSAIC FAN TAIL at lower-right (u = 0)
      const tailPt = pts[0];
      const fanScale = 0.4 + 0.6 * prog;
      const fanFlutter = Math.sin(wave * 1.8) * 0.14;
      ctx.save();
      ctx.translate(tailPt.x + 2, tailPt.y + 1);
      ctx.rotate(0.45 + fanFlutter);
      ctx.scale(fanScale, fanScale);

      const lobes = [
        { ang: -0.52, len: 18, w: 5.2, col: scaleBlue },
        { ang: -0.18, len: 21, w: 5.8, col: scaleLight },
        { ang: 0.18, len: 21, w: 5.8, col: scaleBlue },
        { ang: 0.52, len: 18, w: 5.2, col: scaleLight },
      ];
      for (const lobe of lobes) {
        ctx.save();
        ctx.rotate(lobe.ang);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(lobe.len * 0.65, -lobe.w, lobe.len, 0);
        ctx.quadraticCurveTo(lobe.len * 0.65, lobe.w, 0, 0);
        ctx.closePath();
        ctx.fillStyle = lobe.col;
        ctx.fill();
        ctx.strokeStyle = t.outline;
        ctx.lineWidth = 1.25;
        ctx.stroke();

        // Pink/crimson mosaic rim tip on each fan feather
        ctx.beginPath();
        ctx.arc(lobe.len * 0.7, 0, 2.3, 0, Math.PI * 2);
        ctx.fillStyle = pink;
        ctx.fill();
        ctx.strokeStyle = t.outline;
        ctx.lineWidth = 0.9;
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();

      // 2. GRACEFUL MINIBOSSA HEAD WITH FLOWING CORAL-PINK BROW CRESTS (u = 1)
      const headPt = pts[steps];
      const headScale = 0.5 + 0.5 * prog;
      const headBob = Math.sin(wave * 1.5) * 1.4;
      ctx.save();
      ctx.translate(headPt.x + 1, headPt.y + headBob);
      ctx.scale(headScale, headScale);

      // Long flowing twin coral-pink hair-like brow fins sweeping gracefully back & down
      for (const [dy, len, swayMul] of [
        [-5, 22, 1],
        [-2.5, 19, -0.8],
      ] as const) {
        const s = Math.sin(wave * 2.0 + dy) * 3.2 * swayMul;
        ctx.beginPath();
        ctx.moveTo(-2, dy);
        ctx.bezierCurveTo(-11, dy - 7 + s * 0.4, -18, dy + 2 + s, -len, dy + 8 + s);
        ctx.quadraticCurveTo(-13, dy + 6 + s * 0.5, -3, dy + 2.5);
        ctx.closePath();
        ctx.fillStyle = dy < -3 ? pink : pinkShade;
        ctx.fill();
        ctx.strokeStyle = t.outline;
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }

      // Delicate pink cheek/ear streamer
      ctx.beginPath();
      ctx.moveTo(-2, 3);
      ctx.quadraticCurveTo(-10, 8, -14, 13 + Math.sin(wave * 2.2) * 2);
      ctx.quadraticCurveTo(-6, 10, 0, 5);
      ctx.closePath();
      ctx.fillStyle = pink;
      ctx.fill();
      ctx.strokeStyle = t.outline;
      ctx.lineWidth = 1.1;
      ctx.stroke();

      // Slender cream-ivory MiniBossA head & graceful pointed snout facing right into playfield
      ctx.beginPath();
      ctx.moveTo(-6, -4.5);
      ctx.quadraticCurveTo(2, -7.5, 10.5, -1.5);
      ctx.quadraticCurveTo(13, 0.5, 9.5, 3);
      ctx.quadraticCurveTo(2, 5.5, -6, 3.5);
      ctx.closePath();
      ctx.fillStyle = cream;
      ctx.fill();
      ctx.strokeStyle = t.outline;
      ctx.lineWidth = 1.4;
      ctx.stroke();

      // Elegant pink brow crest curving over eye
      ctx.strokeStyle = pink;
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(-4, -4.5);
      ctx.quadraticCurveTo(2, -6.5, 7, -3);
      ctx.stroke();

      // Expressive ruby MiniBossA eye (squints when hit!)
      if (hitFlash || m.hitAwarded) {
        ctx.strokeStyle = t.outline;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(1.5, -2.5);
        ctx.lineTo(4.5, -0.5);
        ctx.lineTo(1.5, 1.2);
        ctx.stroke();
      } else {
        ctx.fillStyle = '#D93B52';
        ctx.strokeStyle = t.outline;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.ellipse(3.5, -1.0, 2.2, 1.7, -0.15, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = PALETTE.WHITE;
        ctx.fillRect(3.7, -1.9, 1.1, 1.1);
      }

      // Subtle shimmering water-prism sparkles floating around MiniBossA while WAITING
      if (m.phase === 'WAITING') {
        const sp = Math.floor(now / 170) % 2 === 0;
        ctx.fillStyle = sp ? PALETTE.WHITE : scaleLight;
        ctx.fillRect(12, -9, 2.2, 2.2);
        ctx.fillRect(-10, -11, 2, 2);
        ctx.fillRect(10, 9, 2, 2);
      }
      ctx.restore();

      // Crisp live 3-hit progress + 5s countdown emblem above MiniBossA's head while WAITING!
      if (m.phase === 'WAITING') {
        const waitClock = formatTimerClock(m.waitDurationMs - m.timerMs, 1);
        const pulse = Math.floor(now / 160) % 2 === 0;
        drawPixelText(
          ctx,
          `${m.hits}/3 ${waitClock}`,
          headPt.x + 12,
          headPt.y - 16,
          pulse ? PALETTE.WHITE : '#8AE3EB',
          1,
          'center',
          t.outline,
        );
      }
    }

    ctx.restore();
  }

  private drawPeekingFrenzyTarget(
    ctx: CanvasRenderingContext2D,
    _engine: Table1Engine,
    _state: GameState,
    bx: number,
    by: number,
    now: number,
    excited: boolean,
    outlineColor: string,
  ): void {
    const bob = Math.sin(now * 0.008) * (excited ? 2.5 : 1.2);
    ctx.save();
    ctx.translate(Math.round(bx), Math.round(by + bob));
    ctx.fillStyle = outlineColor;
    ctx.beginPath();
    ctx.arc(0, 0, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = excited ? '#FFE066' : '#D66BA0';
    ctx.beginPath();
    ctx.arc(0, 0, 9.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0A1624';
    ctx.fillRect(-5, -2, 10, 4);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(-3, -1, 6, 2);
    ctx.restore();
  }

  private drawDazzlingFrenzyOverlay(
    ctx: CanvasRenderingContext2D,
    state: GameState,
  ): void {
    const remMs = state.frenzyRemainingMs;
    if (remMs <= 0) return;

    const now = performance.now();
    const cycle = (now * 0.004) % 3;
    const col =
      cycle < 1 ? '#FF2EA6' : cycle < 2 ? '#3BF7FF' : '#FFE14D';
    const pulse = 0.5 + 0.5 * Math.sin(now * 0.012);

    ctx.save();
    // Subtle iridescent edge shimmer inside the playfield viewport
    ctx.strokeStyle = col;
    ctx.globalAlpha = 0.26 + pulse * 0.24;
    ctx.lineWidth = 4;
    ctx.strokeRect(2, HUD_HEIGHT + 2, CANVAS_WIDTH - 4, PLAYFIELD_VIEW_HEIGHT - 4);

    // Compact live 2X DAZZLING countdown emblem tucked top-left below the HUD
    const clock = formatTimerClock(remMs, 0);
    const pillX = 10;
    const pillY = HUD_HEIGHT + 8;
    const pillW = 114;
    const pillH = 16;
    ctx.globalAlpha = 0.92;
    ctx.fillStyle = '#181028';
    ctx.fillRect(pillX, pillY, pillW, pillH);
    ctx.strokeStyle = col;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(pillX, pillY, pillW, pillH);
    ctx.globalAlpha = 1;

    drawPixelText(
      ctx,
      `2X DAZZLE ${clock}`,
      pillX + pillW * 0.5,
      pillY + 4,
      col,
      1,
      'center',
      PALETTE.BLACK,
    );
    ctx.restore();
  }

  private drawUnderwaterCave(
    ctx: CanvasRenderingContext2D,
    engine: Table1Engine,
    state: GameState,
    t: TableThemePalette,
  ): void {
    const cave = engine.underwaterCave;
    const isCatchPaused = engine.catchMode.phase !== 'IDLE';
    const cx = cave.x;
    const cy = cave.y - 2;
    const now = performance.now();
    const caveScale = 1.3;

    ctx.save();
    if (isCatchPaused) {
      ctx.globalAlpha = 0.65;
    }
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.translate(cx, cy);
    ctx.scale(caveScale, caveScale);
    ctx.translate(-cx, -cy);

    // 1. Soft recessed sandy seabed floor spilling out from the cave entrance
    ctx.fillStyle = t.id === 'table1' ? '#173A4F' : '#252A34';
    ctx.beginPath();
    ctx.ellipse(cx, cy + 20, 32, 13, 0, 0, Math.PI * 2);
    ctx.fill();

    // 2. Sculpted outer underwater cavern rock mound (lower-left of the 3 bumpers!)
    ctx.beginPath();
    ctx.moveTo(cx - 28, cy + 20);
    ctx.quadraticCurveTo(cx - 33, cy + 2, cx - 24, cy - 16);
    ctx.quadraticCurveTo(cx - 14, cy - 30, cx + 2, cy - 28);
    ctx.quadraticCurveTo(cx + 20, cy - 26, cx + 27, cy - 10);
    ctx.quadraticCurveTo(cx + 32, cy + 6, cx + 26, cy + 20);
    ctx.quadraticCurveTo(cx, cy + 24, cx - 28, cy + 20);
    ctx.closePath();
    ctx.fillStyle = '#143749';
    ctx.fill();
    ctx.strokeStyle = t.outline;
    ctx.lineWidth = 1.8;
    ctx.stroke();

    // Lit upper rock arch strata highlights for matte retro depth
    ctx.beginPath();
    ctx.moveTo(cx - 22, cy - 10);
    ctx.quadraticCurveTo(cx - 11, cy - 25, cx + 4, cy - 24);
    ctx.quadraticCurveTo(cx + 18, cy - 21, cx + 23, cy - 8);
    ctx.quadraticCurveTo(cx + 12, cy - 16, cx, cy - 15);
    ctx.quadraticCurveTo(cx - 13, cy - 15, cx - 22, cy - 10);
    ctx.closePath();
    ctx.fillStyle = '#205369';
    ctx.fill();

    // 3. Deep dark underwater cave opening with shadowy abyss core
    ctx.beginPath();
    ctx.moveTo(cx - 17, cy + 17);
    ctx.quadraticCurveTo(cx - 19, cy - 8, cx, cy - 11);
    ctx.quadraticCurveTo(cx + 19, cy - 8, cx + 17, cy + 17);
    ctx.quadraticCurveTo(cx, cy + 21, cx - 17, cy + 17);
    ctx.closePath();
    ctx.fillStyle = '#06111D';
    ctx.fill();
    ctx.strokeStyle = t.outline;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Deeper inner pitch-black cavern tunnel core
    ctx.beginPath();
    ctx.ellipse(cx, cy + 4, 11.5, 11.5, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#02070E';
    ctx.fill();

    // Subtle peering CaveTarget eyes blinking inside the dark tunnel when IDLE
    if (cave.phase === 'IDLE' && engine.boss1Core.phase === 'IDLE') {
      const blinkCycle = now % 3600;
      const eyesOpen = blinkCycle < 3420;
      if (eyesOpen) {
        ctx.fillStyle = '#EDEAE0';
        ctx.beginPath();
        ctx.arc(cx - 4.2, cy + 3.5, 2.0, 0, Math.PI * 2);
        ctx.arc(cx + 4.2, cy + 3.5, 2.0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#16181D';
        ctx.beginPath();
        ctx.arc(cx - 4.0, cy + 4.0, 0.95, 0, Math.PI * 2);
        ctx.arc(cx + 4.0, cy + 4.0, 0.95, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Faint mystic underwater cavern shimmer (brightens when active/flashing) + slow rising bubbles
    const shimmer = cave.flashMs > 0 ? 0.55 : 0.22 + Math.sin(now * 0.0025) * 0.08;
    ctx.fillStyle = cave.flashMs > 0 ? t.white : '#4FB3BF';
    ctx.globalAlpha = shimmer;
    ctx.beginPath();
    ctx.ellipse(cx, cy + 14, 12, 3.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;

    // Clipped cave interior for CaveTarget scuttling out & pushing the Pinball forward!
    if (cave.ballInCave || cave.caveTargetProgress > 0.02) {
      ctx.save();
      // Clip top to cave arch so CaveTarget emerges from *inside* the rock tunnel, while open below so claws thrust out!
      ctx.beginPath();
      ctx.moveTo(cx - 26, cy + 34);
      ctx.lineTo(cx - 17, cy + 16);
      ctx.quadraticCurveTo(cx - 19, cy - 8, cx, cy - 11);
      ctx.quadraticCurveTo(cx + 19, cy - 8, cx + 17, cy + 16);
      ctx.lineTo(cx + 26, cy + 34);
      ctx.closePath();
      ctx.clip();

      // Draw CaveTarget emerging behind the ball and shoving with its giant claws!
      if (cave.caveTargetProgress > 0.02 && engine.boss1Core.phase === 'IDLE') {
        this.drawCaveCaveTarget(
          ctx,
          cx,
          cy - 1 + cave.caveTargetProgress * 12,
          cave.caveTargetProgress,
          cave.caveTargetClawThrust,
          now,
          t.outline,
        );
      }

      // Draw the swallowed/pushed Pinball inside the enlarged cave mouth at its true physical size
      if (cave.ballInCave) {
        const scale = Math.max(0.72, 1 - cave.ballDepth * 0.28);
        const bx = engine.ball.position.x;
        const by = engine.ball.position.y;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.scale(1 / caveScale, 1 / caveScale);
        ctx.translate(-cx, -cy);
        ctx.translate(bx, by);
        ctx.scale(scale, scale);
        ctx.translate(-bx, -by);
        this.drawBall(ctx, engine, state, false);
        if (cave.ballDepth > 0.1) {
          ctx.fillStyle = '#030810';
          ctx.globalAlpha = Math.min(0.62, cave.ballDepth * 0.62);
          ctx.beginPath();
          ctx.arc(bx, by, BALL_CONFIG.radius + 1, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = 1;
        }
        ctx.restore();
      }
      ctx.restore();
    }

    for (let i = 0; i < 2; i++) {
      const prog = ((now * 0.00055 + i * 0.52) % 1);
      const bx = cx + (i === 0 ? -5 : 4) + Math.sin(prog * 6 + i) * 2;
      const by = cy + 12 - prog * 22;
      ctx.strokeStyle = '#6CD6DC';
      ctx.globalAlpha = (1 - prog) * 0.65;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(bx, by, 1.3 + i * 0.4, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // 4. Lush Coral Reef Clusters framing the underwater cave!
    const drawBranchCoral = (
      x: number,
      y: number,
      scale: number,
      color: string,
      tipColor: string,
      flipX = 1,
    ): void => {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(flipX * scale, scale);
      ctx.strokeStyle = t.outline;
      ctx.lineWidth = 4.2;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(-2, -9);
      ctx.moveTo(-1, -4);
      ctx.lineTo(-7, -8);
      ctx.moveTo(-1, -5);
      ctx.lineTo(5, -10);
      ctx.stroke();

      ctx.strokeStyle = color;
      ctx.lineWidth = 2.4;
      ctx.stroke();

      ctx.fillStyle = tipColor;
      for (const [tx, ty] of [
        [-2, -9],
        [-7, -8],
        [5, -10],
      ]) {
        ctx.beginPath();
        ctx.arc(tx, ty, 1.4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    };

    // Staghorn pink-coral left crest, golden fan coral right, seafoam coral top-right, violet anemone lower-left
    drawBranchCoral(cx - 21, cy - 13, 1.0, '#D95D4E', '#F2A08D', 1);
    drawBranchCoral(cx + 18, cy - 14, 0.95, '#4FB3BF', '#A3EAEF', -1);
    drawBranchCoral(cx + 25, cy + 4, 0.9, '#D69A42', '#F2D583', -1);
    drawBranchCoral(cx - 25, cy + 8, 0.85, '#8F5EB0', '#CAA0E8', 1);

    // 5. Detailed Retro Sea Shells & Tiny Starfish scattered around the cave!
    // Pink/Cream ribbed Scallop Shell (bottom-left of cave entrance)
    const drawScallopShell = (sx: number, sy: number, rot: number, fill: string, shade: string): void => {
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(rot);
      ctx.fillStyle = fill;
      ctx.strokeStyle = t.outline;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(0, 3.5);
      ctx.lineTo(-5.5, -1.2);
      ctx.quadraticCurveTo(-3.2, -5.2, 0, -5.4);
      ctx.quadraticCurveTo(3.2, -5.2, 5.5, -1.2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Fan ribs
      ctx.strokeStyle = shade;
      ctx.lineWidth = 0.85;
      ctx.beginPath();
      ctx.moveTo(0, 2.8);
      ctx.lineTo(-2.8, -3.5);
      ctx.moveTo(0, 2.8);
      ctx.lineTo(0, -4.4);
      ctx.moveTo(0, 2.8);
      ctx.lineTo(2.8, -3.5);
      ctx.stroke();
      ctx.restore();
    };

    // Warm Sand-Gold Spiral Conch Shell (bottom-right of cave entrance)
    const drawSpiralShell = (sx: number, sy: number, rot: number): void => {
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(rot);
      ctx.fillStyle = '#E6C64C';
      ctx.strokeStyle = t.outline;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(-6, 1.5);
      ctx.quadraticCurveTo(-1, -4.5, 5.5, -1.5);
      ctx.quadraticCurveTo(6.5, 3.2, 1, 4.2);
      ctx.quadraticCurveTo(-3.5, 4.2, -6, 1.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Spiral whorl ridges
      ctx.strokeStyle = '#9E7926';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.arc(1.2, 0.8, 2.4, -0.4, Math.PI * 1.4);
      ctx.stroke();
      ctx.fillStyle = '#F7E7A8';
      ctx.fillRect(-1.5, -1.4, 2, 1.2);
      ctx.restore();
    };

    // Cute 5-arm Coral Starfish perched on left cave rock
    const drawStarfish = (sx: number, sy: number, r: number): void => {
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(0.25);
      ctx.fillStyle = '#E47B52';
      ctx.strokeStyle = t.outline;
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const ang = (i * Math.PI) / 5 - Math.PI / 2;
        const rad = i % 2 === 0 ? r : r * 0.45;
        const px = Math.cos(ang) * rad;
        const py = Math.sin(ang) * rad;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#F5C4A1';
      ctx.fillRect(-0.8, -0.8, 1.6, 1.6);
      ctx.restore();
    };

    drawScallopShell(cx - 21, cy + 21, -0.25, '#F0B6AD', '#BD766D');
    drawSpiralShell(cx + 21, cy + 20, 0.2);
    drawScallopShell(cx + 22, cy - 11, 0.4, '#C8B0E6', '#856BA6');
    drawScallopShell(cx - 2, cy + 26, 0.12, '#EDEAE0', '#A8A398');
    drawStarfish(cx - 24, cy - 2, 4.4);

    // 3 pearl progress pips along the upper arch of CaveTarget Cove (1/3, 2/3, 3/3 -> Boss1Core!)
    const boss1CoreOut = engine.boss1Core.phase !== 'IDLE';
    const pipPulse = Math.floor(now / 160) % 2 === 0;
    const pipPositions = [
      [cx - 10, cy - 20],
      [cx, cy - 22.5],
      [cx + 10, cy - 20],
    ];
    for (let i = 0; i < 3; i++) {
      const [px, py] = pipPositions[i];
      const lit = boss1CoreOut || i < cave.caveTargetHits;
      ctx.fillStyle = t.outline;
      ctx.beginPath();
      ctx.arc(px, py, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = boss1CoreOut
        ? pipPulse
          ? PALETTE.WHITE
          : '#E35336'
        : lit
          ? '#E35336'
          : '#163A4D';
      ctx.beginPath();
      ctx.arc(px, py, 2.1, 0, Math.PI * 2);
      ctx.fill();
      if (lit) {
        ctx.fillStyle = PALETTE.WHITE;
        ctx.fillRect(px - 1, py - 1.2, 1.2, 1.2);
      }
    }

    // Tiny seabed pebbles around the cave threshold
    ctx.fillStyle = '#4FB3BF';
    ctx.fillRect(cx - 12, cy + 24, 2, 2);
    ctx.fillRect(cx + 10, cy + 25, 2, 2);
    ctx.fillStyle = '#E88B72';
    ctx.fillRect(cx + 4, cy - 25, 2, 2);

    ctx.restore();

    // 6. Boss1Core Boss Cavern Pip Counter (world-space, right beneath the enlarged CaveTarget Cave entrance)
    // Tracks 3 normal Boss1Core spawns -> 3rd spawn plunges into Boss1Core's Abyssal Cavern!
    const bossCount = Math.max(0, Math.min(3, engine.boss1CoreSpawnCount));
    const isBossNext = bossCount >= 2;
    const bossPipY = cy + 43; // ~333, cleanly below enlarged cave floor (324)
    const beaconPulse = 0.55 + Math.sin(now * 0.012) * 0.45;

    ctx.save();
    for (let i = 0; i < 3; i++) {
      const gx = cx + (i - 1) * 12;
      const gy = bossPipY;
      const isLit = i < bossCount;
      const isNextBeacon = isBossNext && i === 2;

      // Subtle glowing halo behind lit gems or pulsing 3rd BOSS-NEXT socket
      if (isLit || isNextBeacon) {
        ctx.save();
        ctx.globalAlpha = isNextBeacon ? 0.55 * beaconPulse : 0.35;
        ctx.fillStyle = isNextBeacon ? '#D49EFF' : '#FF6B4A';
        ctx.beginPath();
        ctx.arc(gx, gy, isNextBeacon ? 6.2 + beaconPulse * 1.4 : 5.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Dark slate diamond bezel socket
      ctx.fillStyle = t.outline;
      ctx.beginPath();
      ctx.moveTo(gx, gy - 4.8);
      ctx.lineTo(gx + 4.4, gy);
      ctx.lineTo(gx, gy + 4.8);
      ctx.lineTo(gx - 4.4, gy);
      ctx.closePath();
      ctx.fill();

      // Faceted crimson-orange Boss1Core gem (or pulsing amber-violet 3rd beacon when 2/3)
      ctx.fillStyle = isLit
        ? '#FF6B4A'
        : isNextBeacon
          ? beaconPulse > 0.65
            ? '#FFE066'
            : '#A66EFF'
          : '#163547';
      ctx.beginPath();
      ctx.moveTo(gx, gy - 3.3);
      ctx.lineTo(gx + 3.0, gy);
      ctx.lineTo(gx, gy + 3.3);
      ctx.lineTo(gx - 3.0, gy);
      ctx.closePath();
      ctx.fill();

      // Gold specular core highlight on lit / pulsing gems
      if (isLit || isNextBeacon) {
        ctx.fillStyle = isLit ? '#FFE89C' : '#FFFFFF';
        ctx.fillRect(gx - 1, gy - 1.4, 2, 1.8);
      }
    }

    drawPixelText(
      ctx,
      'BOSS',
      Math.round(cx),
      Math.round(bossPipY + 7),
      isBossNext ? (beaconPulse > 0.6 ? '#FFE066' : '#FFB86B') : bossCount > 0 ? '#F2A08D' : '#527E94',
      1,
      'center',
      PALETTE.BLACK,
    );
    ctx.restore();
  }

  private drawCaveCaveTarget(
    ctx: CanvasRenderingContext2D,
    kx: number,
    ky: number,
    progress: number,
    thrust: number,
    now: number,
    outlineColor: string,
  ): void {
    const scuttleX = Math.sin(now * 0.03) * 1.1 * progress;
    const clawReach = thrust * 6.5;

    ctx.save();
    ctx.translate(kx + scuttleX, ky);

    // 4 thin scuttling crab legs on left & right sides
    ctx.strokeStyle = outlineColor;
    ctx.lineWidth = 2.6;
    for (const side of [-1, 1]) {
      const legWave = Math.sin(now * 0.035 + side) * 1.4;
      ctx.beginPath();
      ctx.moveTo(side * 6, 1);
      ctx.lineTo(side * 12, 3.5 + legWave);
      ctx.moveTo(side * 6, 4);
      ctx.lineTo(side * 11, 7.5 - legWave);
      ctx.stroke();

      ctx.strokeStyle = '#E35336';
      ctx.lineWidth = 1.25;
      ctx.stroke();
      ctx.strokeStyle = outlineColor;
      ctx.lineWidth = 2.6;
    }

    // Two iconic giant CaveTarget pincer claws reaching downward/forward to push the ball!
    for (const side of [-1, 1]) {
      const armX = side * (9.2 - thrust * 1.4);
      const clawY = 5.5 + clawReach;

      // Claw arm segment
      ctx.strokeStyle = outlineColor;
      ctx.lineWidth = 3.6;
      ctx.beginPath();
      ctx.moveTo(side * 6.5, 0);
      ctx.quadraticCurveTo(side * 11.5, 2.5, armX, clawY - 2);
      ctx.stroke();
      ctx.strokeStyle = '#E35336';
      ctx.lineWidth = 2.0;
      ctx.stroke();

      // Giant pincer mit (red outer half + cream inner jaw)
      ctx.save();
      ctx.translate(armX, clawY);
      ctx.rotate(side * (-0.28 + thrust * 0.22));

      // Outer bright red pincer curve
      ctx.fillStyle = '#E35336';
      ctx.strokeStyle = outlineColor;
      ctx.lineWidth = 1.15;
      ctx.beginPath();
      ctx.ellipse(side * 0.8, 1.5, 4.2, 5.2, side * 0.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Cream inner pincer lower tip + open snap notch
      ctx.fillStyle = '#F0DFB8';
      ctx.beginPath();
      ctx.arc(-side * 0.6, 3.8, 2.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Crisp pincer notch line
      ctx.strokeStyle = outlineColor;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(-side * 1.2, 1.8);
      ctx.lineTo(side * 1.0, 5.2);
      ctx.stroke();
      ctx.restore();
    }

    // Classic Gen-1 CaveTarget oval carapace (bright red-orange top + warm cream lower jaw!)
    ctx.fillStyle = '#E35336';
    ctx.strokeStyle = outlineColor;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    // Little pointy top head crests + rounded shell
    ctx.moveTo(-7.5, -1.5);
    ctx.lineTo(-5.2, -7.2);
    ctx.lineTo(-2.4, -4.6);
    ctx.quadraticCurveTo(0, -6.2, 2.4, -4.6);
    ctx.lineTo(5.2, -7.2);
    ctx.lineTo(7.5, -1.5);
    ctx.quadraticCurveTo(8.2, 4.8, 0, 5.8);
    ctx.quadraticCurveTo(-8.2, 4.8, -7.5, -1.5);
    ctx.closePath();
    ctx.fill();

    // Clipped cream-tan lower jaw with iconic zigzag sawtooth mouth ridge!
    ctx.save();
    ctx.clip();
    ctx.fillStyle = '#F0DFB8';
    ctx.beginPath();
    ctx.moveTo(-9, 0.8);
    ctx.lineTo(-5, 2.4);
    ctx.lineTo(-2.5, 0.4);
    ctx.lineTo(0, 2.6);
    ctx.lineTo(2.5, 0.4);
    ctx.lineTo(5, 2.4);
    ctx.lineTo(9, 0.8);
    ctx.lineTo(9, 8);
    ctx.lineTo(-9, 8);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = outlineColor;
    ctx.lineWidth = 0.9;
    ctx.stroke();
    ctx.restore();

    // Re-stroke crisp carapace outline
    ctx.strokeStyle = outlineColor;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(-7.5, -1.5);
    ctx.lineTo(-5.2, -7.2);
    ctx.lineTo(-2.4, -4.6);
    ctx.quadraticCurveTo(0, -6.2, 2.4, -4.6);
    ctx.lineTo(5.2, -7.2);
    ctx.lineTo(7.5, -1.5);
    ctx.quadraticCurveTo(8.2, 4.8, 0, 5.8);
    ctx.quadraticCurveTo(-8.2, 4.8, -7.5, -1.5);
    ctx.closePath();
    ctx.stroke();

    // Expressive stalked white eyes focused on the ball!
    for (const side of [-1, 1]) {
      ctx.fillStyle = PALETTE.WHITE;
      ctx.strokeStyle = outlineColor;
      ctx.lineWidth = 1.05;
      ctx.beginPath();
      ctx.arc(side * 3.4, -2.5, 2.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = PALETTE.BLACK;
      ctx.beginPath();
      ctx.arc(side * 3.3, -2.0, 1.05, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  private drawPeekingMiniTargetA(
    ctx: CanvasRenderingContext2D,
    fx: number,
    fy: number,
    now: number,
    excited: boolean,
    hitFlash: boolean,
    recoilMs: number,
    outlineColor: string,
  ): void {
    const rx = recoilMs > 0 ? Math.sin(now * 0.06) * 2 : 0;
    ctx.save();
    ctx.translate(Math.round(fx + rx), Math.round(fy));
    ctx.fillStyle = outlineColor;
    ctx.fillRect(-10, -10, 20, 20);
    ctx.fillStyle = hitFlash ? PALETTE.WHITE : excited ? '#F4C852' : '#4FB3BF';
    ctx.fillRect(-8, -8, 16, 16);
    ctx.fillStyle = '#0A1624';
    ctx.fillRect(-4, -4, 8, 8);
    ctx.fillStyle = '#EDEAE0';
    ctx.fillRect(-2, -2, 4, 4);
    ctx.restore();
  }

  private drawDropTargets(
    ctx: CanvasRenderingContext2D,
    engine: Table1Engine,
    state: GameState,
    t: TableThemePalette,
  ): void {
    const now = performance.now();

    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    // 1. Sculpted Coral Reef rock bank flush against the right plunger divider (x = 310, y = 334..488)
    // Concave recessed scallops wrap the 3 holes while rounded coral ribs protrude cleanly between them
    ctx.beginPath();
    ctx.moveTo(310, 334);
    ctx.quadraticCurveTo(296, 344, 282, 360);
    ctx.quadraticCurveTo(292, 377, 286, 395);
    ctx.quadraticCurveTo(297, 413, 291, 431);
    ctx.quadraticCurveTo(301, 449, 293, 464);
    ctx.quadraticCurveTo(301, 476, 310, 488);
    ctx.closePath();
    ctx.fillStyle = '#1B495A';
    ctx.fill();
    ctx.strokeStyle = t.outline;
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Layered lighter reef rock shelf facets for matte retro depth
    ctx.beginPath();
    ctx.moveTo(309, 342);
    ctx.quadraticCurveTo(300, 353, 293, 366);
    ctx.quadraticCurveTo(299, 396, 301, 428);
    ctx.quadraticCurveTo(302, 456, 309, 480);
    ctx.closePath();
    ctx.fillStyle = '#266173';
    ctx.fill();

    // Decorative coral reef branches & sea fans around the holes
    const drawCoralBranch = (bx: number, by: number, color: string, tipColor: string, dir = -1): void => {
      ctx.strokeStyle = t.outline;
      ctx.lineWidth = 4.2;
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.lineTo(bx + dir * 5, by - 5);
      ctx.moveTo(bx + dir * 2, by - 2);
      ctx.lineTo(bx + dir * 7, by - 1);
      ctx.stroke();

      ctx.strokeStyle = color;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.lineTo(bx + dir * 5, by - 5);
      ctx.moveTo(bx + dir * 2, by - 2);
      ctx.lineTo(bx + dir * 7, by - 1);
      ctx.stroke();

      ctx.fillStyle = tipColor;
      ctx.beginPath();
      ctx.arc(bx + dir * 5, by - 5, 1.5, 0, Math.PI * 2);
      ctx.arc(bx + dir * 7, by - 1, 1.4, 0, Math.PI * 2);
      ctx.fill();
    };

    drawCoralBranch(303, 364, '#D95D4E', '#F09A84', -1);
    drawCoralBranch(305, 396, '#4FB3BF', '#9DE2E8', -1);
    drawCoralBranch(306, 432, '#D95D4E', '#F09A84', -1);
    drawCoralBranch(304, 474, '#D69A42', '#F0CF7B', -1);

    // Subtle reef pebbles / coral polyp spots
    ctx.fillStyle = '#4FB3BF';
    ctx.fillRect(302, 368, 2, 2);
    ctx.fillRect(304, 416, 2, 2);
    ctx.fillRect(303, 460, 2, 2);
    ctx.fillStyle = '#E88B72';
    ctx.fillRect(298, 394, 2, 2);
    ctx.fillRect(300, 434, 2, 2);

    // 2. Three dark reef cave holes + animated HoleTargets poking out / hiding inside / shoving ball out
    for (const target of engine.dropTargets) {
      const holeX = target.x + 16;
      const holeY = target.y + 1;
      const isActiveCoveHole =
        engine.holeTargetCove.holeIndex === target.index && engine.holeTargetCove.phase !== 'IDLE';
      const isSideActive =
        isActiveCoveHole &&
        (engine.holeTargetCove.exitMode === 'side' || engine.holeTargetCove.phase === 'SWALLOWING');
      const isPushingSide =
        isActiveCoveHole &&
        engine.holeTargetCove.exitMode === 'side' &&
        engine.holeTargetCove.phase === 'HOLETARGET_PUSH';
      const p = isActiveCoveHole
        ? engine.holeTargetCove.exitMode === 'side'
          ? Math.min(1.08, engine.holeTargetCove.pushProgress * 1.08)
          : 0
        : target.arcProgress;
      const hitFlash = target.flashMs > 0 || (isSideActive && engine.holeTargetCove.flashMs > 0);

      ctx.save();
      ctx.translate(holeX, holeY);
      ctx.rotate(target.angle);

      // Outer coral rim bevel around the hole
      ctx.fillStyle = '#123240';
      ctx.beginPath();
      ctx.ellipse(0, 0, 8.6, 14.2, 0, 0, Math.PI * 2);
      ctx.fill();

      // Subtle pulsing aqua cave-mouth highlight when hole is empty & enterable
      if (target.isDown && !engine.sideBossA.active) {
        const pulse = 0.28 + 0.16 * Math.sin(now * 0.006 + target.index * 1.4);
        ctx.strokeStyle = '#6CD6DC';
        ctx.globalAlpha = pulse;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.ellipse(-0.5, 0, 8.0, 13.4, 0, Math.PI * 0.45, Math.PI * 1.55);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }

      // Deep dark cave interior
      ctx.fillStyle = '#07111C';
      ctx.beginPath();
      ctx.ellipse(0.5, 0, 7.4, 12.6, 0, 0, Math.PI * 2);
      ctx.fill();

      // Deeper shadow back wall
      ctx.fillStyle = '#03080F';
      ctx.beginPath();
      ctx.ellipse(1.8, 0, 4.8, 9.8, 0, 0, Math.PI * 2);
      ctx.fill();

      // Clip HoleTarget & swallowed Pinball so they physically slide inside the coral hole behind the right rim
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(4.5, -18);
      ctx.lineTo(-36, -18);
      ctx.lineTo(-36, 18);
      ctx.lineTo(4.5, 18);
      ctx.arc(0.5, 0, 12.6, Math.PI * 0.42, -Math.PI * 0.42, true);
      ctx.closePath();
      ctx.clip();

      if (p > 0.03) {
        this.drawHoleTargetSprite(
          ctx,
          now,
          target.index,
          Boolean(target.isVariant),
          hitFlash,
          target.isDown,
          isPushingSide,
          p,
        );
      } else {
        // Subtle tiny rising bubble inside the dark cave hole while HoleTarget is hiding inside
        const bPhase = (now * 0.002 + target.index * 0.37) % 1;
        ctx.strokeStyle = '#4FB3BF';
        ctx.globalAlpha = (1 - bPhase) * 0.65;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(-1, 5 - bPhase * 11, 1.4, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }

      if (isSideActive && engine.holeTargetCove.ballInHole) {
        const ballScale = Math.max(0.72, 1 - engine.holeTargetCove.ballDepth * 0.28);
        const bx = engine.ball.position.x;
        const by = engine.ball.position.y;
        ctx.save();
        ctx.rotate(-target.angle);
        ctx.translate(-holeX, -holeY);
        ctx.translate(bx, by);
        ctx.scale(ballScale, ballScale);
        ctx.translate(-bx, -by);
        this.drawBall(ctx, engine, state, false);
        if (engine.holeTargetCove.ballDepth > 0.1) {
          ctx.fillStyle = '#030810';
          ctx.globalAlpha = Math.min(0.62, engine.holeTargetCove.ballDepth * 0.62);
          ctx.beginPath();
          ctx.arc(bx, by, BALL_CONFIG.radius + 1, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = 1;
        }
        ctx.restore();
      }

      ctx.restore(); // end hole clip

      // 3. Front coral rock rim overlapping the right half of the cave opening for 3D depth
      ctx.strokeStyle = '#2A6E7A';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.ellipse(0.5, 0, 8.0, 13.4, 0, -Math.PI * 0.44, Math.PI * 0.44);
      ctx.stroke();

      ctx.strokeStyle = t.outline;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.ellipse(0.5, 0, 7.4, 12.6, 0, -Math.PI * 0.48, Math.PI * 0.48);
      ctx.stroke();

      ctx.restore();
    }

    // 4. Top Spout Chimney Hole on HoleTarget Cove (one-way exit spitting straight up to Crystal Skyway!)
    const mc = engine.holeTargetCove;
    const topX = mc.topHoleX;
    const topY = mc.topHoleY;
    const topTilt = -0.12;
    const isTopSpoutActive =
      mc.exitMode === 'top' && (mc.phase === 'HOLETARGET_PUSH' || mc.phase === 'HOLETARGET_RETREAT');
    const activeTopTarget =
      mc.holeIndex >= 0 ? engine.dropTargets[mc.holeIndex] : undefined;

    ctx.save();
    ctx.translate(topX, topY);
    ctx.rotate(topTilt);

    // Outer coral chimney rim bevel
    ctx.fillStyle = '#123240';
    ctx.beginPath();
    ctx.ellipse(0, 0, 11.5, 6.2, 0, 0, Math.PI * 2);
    ctx.fill();

    // Pulsing aqua geyser rim when HoleTarget is about to spit upward
    if (isTopSpoutActive || (mc.exitMode === 'top' && mc.phase === 'SWALLOWING')) {
      const pulse = 0.5 + 0.4 * Math.sin(now * 0.025);
      ctx.strokeStyle = '#6CD6DC';
      ctx.globalAlpha = pulse;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.ellipse(0, 0, 11.0, 5.8, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    // Deep dark chimney interior
    ctx.fillStyle = '#07111C';
    ctx.beginPath();
    ctx.ellipse(0, 0.5, 9.5, 4.8, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#03080F';
    ctx.beginPath();
    ctx.ellipse(0, 1.4, 6.5, 3.2, 0, 0, Math.PI * 2);
    ctx.fill();

    if (isTopSpoutActive) {
      const topP = Math.min(1.08, mc.pushProgress * 1.08);
      const isPushingTop = mc.phase === 'HOLETARGET_PUSH';
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(-18, 2.5);
      ctx.lineTo(-18, -38);
      ctx.lineTo(18, -38);
      ctx.lineTo(18, 2.5);
      ctx.ellipse(0, 0.5, 9.5, 4.8, 0, 0, Math.PI);
      ctx.closePath();
      ctx.clip();

      if (topP > 0.03) {
        ctx.save();
        ctx.rotate(Math.PI * 0.5);
        this.drawHoleTargetSprite(
          ctx,
          now,
          activeTopTarget?.index ?? 0,
          Boolean(activeTopTarget?.isVariant),
          mc.flashMs > 0,
          true,
          isPushingTop,
          topP,
        );
        ctx.restore();
      }

      if (mc.ballInHole) {
        const ballScale = Math.max(0.72, 1 - mc.ballDepth * 0.28);
        const bx = engine.ball.position.x;
        const by = engine.ball.position.y;
        ctx.save();
        ctx.rotate(-topTilt);
        ctx.translate(-topX, -topY);
        ctx.translate(bx, by);
        ctx.scale(ballScale, ballScale);
        ctx.translate(-bx, -by);
        this.drawBall(ctx, engine, state, false);
        if (mc.ballDepth > 0.1) {
          ctx.fillStyle = '#030810';
          ctx.globalAlpha = Math.min(0.52, mc.ballDepth * 0.52);
          ctx.beginPath();
          ctx.arc(bx, by, BALL_CONFIG.radius + 1, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = 1;
        }
        ctx.restore();
      }

      ctx.restore(); // end top spout clip
    } else {
      // Subtle rising bubble hinting at the top Skyway spout
      const bPhase = (now * 0.0018 + 0.5) % 1;
      ctx.strokeStyle = '#4FB3BF';
      ctx.globalAlpha = (1 - bPhase) * 0.55;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(0, 1 - bPhase * 9, 1.3, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    // Front lower coral lip overlapping bottom of top spout for 3D depth
    ctx.strokeStyle = '#2A6E7A';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.ellipse(0, 0.5, 10.2, 5.2, 0, Math.PI * 0.08, Math.PI * 0.92);
    ctx.stroke();

    ctx.strokeStyle = t.outline;
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.ellipse(0, 0.5, 9.5, 4.8, 0, Math.PI * 0.06, Math.PI * 0.94);
    ctx.stroke();

    ctx.restore();

    ctx.restore();
  }

  private drawHoleTargetSprite(
    ctx: CanvasRenderingContext2D,
    _now: number,
    _targetIndex: number,
    isGold: boolean,
    hitFlash: boolean,
    isDown: boolean,
    isPushing: boolean,
    _p: number,
  ): void {
    const h = isDown ? 5 : isPushing ? 12 : 16;
    ctx.save();
    ctx.fillStyle = '#0A1624';
    ctx.fillRect(-9, -h / 2 - 1, 18, h + 2);
    ctx.fillStyle = hitFlash ? PALETTE.WHITE : isGold ? '#F2C94C' : '#E8734A';
    ctx.fillRect(-7, -h / 2 + 1, 14, Math.max(2, h - 2));
    if (!isDown) {
      ctx.fillStyle = '#0A1624';
      ctx.fillRect(-4, -2, 8, 4);
    }
    ctx.restore();
  }

  private drawSideBossA(
    ctx: CanvasRenderingContext2D,
    engine: Table1Engine,
    t: TableThemePalette,
  ): void {
    const g = engine.sideBossA;
    if (!g.active) return;
    const hitFlash = g.flashMs > 0;
    const segCount = 10;
    ctx.save();
    ctx.beginPath();
    ctx.rect(12, 260, 286, 320);
    ctx.clip();
    for (let i = segCount; i >= 0; i--) {
      const frac = i / segCount;
      const u = g.headU - frac * g.bodyLenU;
      if (u <= 0.02 || u >= 0.98) continue;
      const pt = engine.sampleSideBossASpline(u);
      const r = i === 0 ? 14 : Math.max(6, 12 - frac * 5);
      ctx.fillStyle = t.outline;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, r + 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = hitFlash ? PALETTE.WHITE : g.isVariant ? '#D63838' : '#2B77B8';
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
      ctx.fill();
      if (i === 0) {
        ctx.fillStyle = '#6CD6DC';
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  private drawBoss1Core(
    ctx: CanvasRenderingContext2D,
    engine: Table1Engine,
    t: TableThemePalette,
  ): void {
    const k = engine.boss1Core;
    if (k.phase === 'IDLE') return;
    const hitFlash = k.flashMs > 0;
    const scale = 0.58 + 0.42 * k.emergeProgress;
    const r = 18 * scale;
    ctx.save();
    ctx.translate(Math.round(k.x), Math.round(k.y));
    ctx.fillStyle = t.outline;
    ctx.beginPath();
    ctx.arc(0, 0, r + 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = hitFlash ? PALETTE.WHITE : '#E04E31';
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0A1624';
    ctx.fillRect(-r * 0.45, -r * 0.25, r * 0.9, r * 0.5);
    ctx.fillStyle = '#FFE066';
    ctx.fillRect(-r * 0.28, -2, r * 0.56, 4);
    ctx.restore();
  }

  private drawSlingshots(
    ctx: CanvasRenderingContext2D,
    engine: Table1Engine,
    t: TableThemePalette,
  ): void {
    const isWater = t.id === 'table1';

    // Helper to trace a triangle with smooth rounded corners
    const traceRoundedTri = (v0: { x: number; y: number }, v1: { x: number; y: number }, v2: { x: number; y: number }, rad: number): void => {
      const pts = [v0, v1, v2];
      ctx.beginPath();
      for (let i = 0; i < 3; i++) {
        const prev = pts[(i + 2) % 3];
        const curr = pts[i];
        const next = pts[(i + 1) % 3];
        const d1x = prev.x - curr.x;
        const d1y = prev.y - curr.y;
        const l1 = Math.hypot(d1x, d1y) || 1;
        const d2x = next.x - curr.x;
        const d2y = next.y - curr.y;
        const l2 = Math.hypot(d2x, d2y) || 1;
        const r = Math.min(rad, l1 * 0.35, l2 * 0.35);
        const p1x = curr.x + (d1x / l1) * r;
        const p1y = curr.y + (d1y / l1) * r;
        const p2x = curr.x + (d2x / l2) * r;
        const p2y = curr.y + (d2y / l2) * r;
        if (i === 0) ctx.moveTo(p1x, p1y);
        else ctx.lineTo(p1x, p1y);
        ctx.quadraticCurveTo(curr.x, curr.y, p2x, p2y);
      }
      ctx.closePath();
    };

    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    for (const sling of engine.slingshots) {
      const verts = sling.vertices;
      const isLit = sling.flashMs > 0;
      const flexMs = sling.flexMs ?? 0;
      const chainLv = sling.chainLevel ?? 0;
      const isChainGlow = isLit && chainLv >= 2;

      const kickerA = verts[0];
      const kickerB = sling.side === 'left' ? verts[2] : verts[1];
      const outerCorner = sling.side === 'left' ? verts[1] : verts[2];

      // Elastic kicker-band bow-flex offset along kickNormal when triggered
      let flexOffset = 0;
      if (flexMs > 0) {
        const prog = 1 - Math.min(1, flexMs / 220);
        flexOffset = Math.sin(prog * Math.PI * 2.5) * (1 - prog) * 7.5;
      }

      if (isWater) {
        // 1. Soft seabed drop shadow
        ctx.save();
        ctx.translate(2, 3);
        ctx.fillStyle = t.outline;
        ctx.globalAlpha = 0.44;
        traceRoundedTri(verts[0], verts[1], verts[2], 4);
        ctx.fill();
        ctx.restore();

        // 2. Sleek coral-salmon / terracotta ribbed sail body matching reference art
        const sailGrad = ctx.createLinearGradient(
          outerCorner.x,
          outerCorner.y,
          (kickerA.x + kickerB.x) * 0.5,
          (kickerA.y + kickerB.y) * 0.5,
        );
        if (isChainGlow) {
          sailGrad.addColorStop(0, '#D49428');
          sailGrad.addColorStop(1, '#F8D866');
        } else if (isLit) {
          sailGrad.addColorStop(0, '#DC7362');
          sailGrad.addColorStop(1, '#F9C4B4');
        } else {
          sailGrad.addColorStop(0, '#AD463E');
          sailGrad.addColorStop(0.65, '#D96D5A');
          sailGrad.addColorStop(1, '#E68A75');
        }
        ctx.fillStyle = sailGrad;
        traceRoundedTri(verts[0], verts[1], verts[2], 4);
        ctx.fill();

        // Clipped crisp radiating sail ribs fanning from outerCorner to the cyan kick-rail
        ctx.save();
        traceRoundedTri(verts[0], verts[1], verts[2], 4);
        ctx.clip();

        // Subtle dark depth edge behind outer side
        ctx.strokeStyle = 'rgba(18, 28, 42, 0.25)';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(kickerA.x, kickerA.y);
        ctx.lineTo(outerCorner.x, outerCorner.y);
        ctx.lineTo(kickerB.x, kickerB.y);
        ctx.stroke();

        // Radiating sail rib lines
        ctx.strokeStyle = isChainGlow ? '#FFF7CE' : isLit ? '#FFFFFF' : '#F4B6A4';
        ctx.globalAlpha = isLit ? 0.85 : 0.62;
        ctx.lineWidth = 1.25;
        for (const frac of [0.18, 0.34, 0.5, 0.66, 0.82]) {
          const tx = kickerA.x + (kickerB.x - kickerA.x) * frac;
          const ty = kickerA.y + (kickerB.y - kickerA.y) * frac;
          ctx.beginPath();
          ctx.moveTo(outerCorner.x, outerCorner.y);
          ctx.lineTo(tx, ty);
          ctx.stroke();
        }
        ctx.restore();

        // Crisp dark matte housing outline
        ctx.strokeStyle = t.outline;
        ctx.lineWidth = 2.0;
        traceRoundedTri(verts[0], verts[1], verts[2], 4);
        ctx.stroke();

        // 3. Bright Cyan-White Kick-Rail along the active diagonal face (with live bow-flex!)
        const midX = (kickerA.x + kickerB.x) * 0.5 + sling.kickNormal.x * flexOffset;
        const midY = (kickerA.y + kickerB.y) * 0.5 + sling.kickNormal.y * flexOffset;

        // Dark outer rail casing
        ctx.strokeStyle = t.outline;
        ctx.lineWidth = 5.8;
        ctx.beginPath();
        ctx.moveTo(kickerA.x, kickerA.y);
        ctx.quadraticCurveTo(midX, midY, kickerB.x, kickerB.y);
        ctx.stroke();

        // Bright cyan / gold-breakout rail fill
        ctx.strokeStyle = isChainGlow ? '#FFE066' : isLit ? t.white : '#6CE6F5';
        ctx.lineWidth = 3.6;
        ctx.beginPath();
        ctx.moveTo(kickerA.x, kickerA.y);
        ctx.quadraticCurveTo(midX, midY, kickerB.x, kickerB.y);
        ctx.stroke();

        // Crisp bright white-cyan inner specular core
        ctx.strokeStyle = '#E8FCFF';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.moveTo(kickerA.x, kickerA.y);
        ctx.quadraticCurveTo(midX, midY, kickerB.x, kickerB.y);
        ctx.stroke();

        // 4. Vivid Golden-Yellow Corner Post Caps at all 3 tips
        for (const v of verts) {
          ctx.fillStyle = t.outline;
          ctx.beginPath();
          ctx.arc(v.x, v.y, 4.5, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = isChainGlow ? '#FFF2A6' : isLit ? t.white : '#F5C942';
          ctx.beginPath();
          ctx.arc(v.x, v.y, 3.3, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = '#FFF9D6';
          ctx.beginPath();
          ctx.arc(v.x - 0.8, v.y - 0.8, 1.15, 0, Math.PI * 2);
          ctx.fill();
        }
      } else {
        // Classic retro matte arcade slingshot with elastic band-flex
        ctx.fillStyle = t.recess;
        traceRoundedTri(verts[0], verts[1], verts[2], 5);
        ctx.fill();
        ctx.strokeStyle = t.outline;
        ctx.lineWidth = 2;
        ctx.stroke();

        const midX = (kickerA.x + kickerB.x) * 0.5 + sling.kickNormal.x * flexOffset;
        const midY = (kickerA.y + kickerB.y) * 0.5 + sling.kickNormal.y * flexOffset;
        ctx.strokeStyle = isChainGlow ? PALETTE.YELLOW : isLit ? t.white : t.danger;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(kickerA.x, kickerA.y);
        ctx.quadraticCurveTo(midX, midY, kickerB.x, kickerB.y);
        ctx.stroke();

        for (const v of verts) {
          ctx.fillStyle = t.outline;
          ctx.beginPath();
          ctx.arc(v.x, v.y, 4, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = isLit ? t.danger : t.muted;
          ctx.beginPath();
          ctx.arc(v.x, v.y, 2.8, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    ctx.restore();
  }

  private drawReefKickers(
    ctx: CanvasRenderingContext2D,
    engine: Table1Engine,
    t: TableThemePalette,
  ): void {
    const isWater = t.id === 'table1';
    const allLit = engine.reefKickers.length > 0 && engine.reefKickers.every((k) => k.lit);
    const now = performance.now();
    const pulse = Math.floor(now / 120) % 2 === 0;

    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    for (const k of engine.reefKickers) {
      const isFlashing = k.flashMs > 0;
      const recoilProg = k.recoilMs > 0 ? 1 - Math.min(1, k.recoilMs / 220) : 0;
      const recoilDist = k.recoilMs > 0 ? Math.sin(recoilProg * Math.PI) * 3.2 : 0;
      const rx = k.x - k.kickNormal.x * recoilDist;
      const ry = k.y - k.kickNormal.y * recoilDist;
      const hw = k.width * 0.5;
      const hh = k.height * 0.5;
      const wallX = k.side === 'left' ? 12 : 310;

      // 1. Slim anchored reef-rock bracket tucked flush to side wall (clear of Outlane P & E paths)
      ctx.fillStyle = isWater ? '#153A52' : t.recess;
      ctx.beginPath();
      ctx.moveTo(wallX, k.y - 15);
      ctx.lineTo(k.x, k.y - 12);
      ctx.lineTo(k.x + (k.side === 'left' ? 5 : -5), k.y + 14);
      ctx.lineTo(wallX, k.y + 16);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = t.outline;
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // 2. Sculpted Coral-Shield Standup Pad (recoil-animated along -kickNormal)
      ctx.save();
      ctx.translate(rx, ry);
      ctx.rotate(k.angle);

      // Soft drop shadow
      ctx.fillStyle = t.outline;
      ctx.globalAlpha = 0.4;
      ctx.beginPath();
      ctx.roundRect(-hw + 1, -hh + 2, k.width, k.height, 4.5);
      ctx.fill();
      ctx.globalAlpha = 1;

      // Outer dark matte outline
      ctx.fillStyle = t.outline;
      ctx.beginPath();
      ctx.roundRect(-hw - 1.2, -hh - 1.2, k.width + 2.4, k.height + 2.4, 5.2);
      ctx.fill();

      // Pad body fill
      ctx.fillStyle = isFlashing
        ? allLit && pulse
          ? '#F4C852'
          : t.white
        : isWater
          ? k.lit
            ? '#E07B66'
            : '#C45748'
          : k.lit
            ? t.accentSecondary
            : t.accentPrimary;
      ctx.beginPath();
      ctx.roundRect(-hw, -hh, k.width, k.height, 4.5);
      ctx.fill();

      // Glowing aqua-pearl / gold impact strip along the front kicking face
      const faceX = k.side === 'left' ? hw - 3.6 : -hw + 1.2;
      ctx.fillStyle = isFlashing
        ? allLit
          ? t.white
          : '#F4C852'
        : k.lit
          ? isWater
            ? t.charge
            : t.white
          : isWater
            ? '#265872'
            : t.recess;
      ctx.beginPath();
      ctx.roundRect(faceX, -hh + 4, 2.6, k.height - 8, 1.3);
      ctx.fill();

      // Twin pearl/gold rivets at top & bottom of the coral shield
      for (const py of [-hh + 4.5, hh - 4.5]) {
        ctx.fillStyle = t.outline;
        ctx.beginPath();
        ctx.arc(0, py, 2.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = k.lit || isFlashing ? '#F4C852' : '#EDEAE0';
        ctx.beginPath();
        ctx.arc(0, py, 1.4, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    }

    ctx.restore();
  }

  private drawBumpers(
    ctx: CanvasRenderingContext2D,
    engine: Table1Engine,
    t: TableThemePalette,
  ): void {
    const isWater = t.id === 'table1';

    for (const bumper of engine.bumpers) {
      const bx = Math.round(bumper.x);
      const by = Math.round(bumper.y);
      const hit = bumper.flashMs > 0;
      const r = hit ? bumper.radius + 2 : bumper.radius;

      // Ground shadow
      ctx.fillStyle = t.outline;
      ctx.beginPath();
      ctx.arc(bx + 2, by + 3, r, 0, Math.PI * 2);
      ctx.fill();

      // Outer cap
      ctx.fillStyle = hit ? t.dangerDark : t.danger;
      ctx.beginPath();
      ctx.arc(bx, by, r, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = t.outline;
      ctx.lineWidth = 1.5;
      ctx.stroke();

      if (isWater) {
        // Coral sea-urchin / shell radial ridges
        ctx.strokeStyle = hit ? t.white : t.dangerDark;
        ctx.lineWidth = 2;
        for (let k = 0; k < 8; k++) {
          const ang = (k * Math.PI) / 4;
          ctx.beginPath();
          ctx.moveTo(bx + Math.cos(ang) * 7, by + Math.sin(ang) * 7);
          ctx.lineTo(bx + Math.cos(ang) * (r - 2), by + Math.sin(ang) * (r - 2));
          ctx.stroke();
        }

        // Seafoam inner shell ring
        ctx.fillStyle = hit ? t.white : t.accentSecondary;
        ctx.beginPath();
        ctx.arc(bx, by, 9, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = t.outline;
        ctx.lineWidth = 1;
        ctx.stroke();

        // Matte pearl center
        ctx.fillStyle = hit ? t.danger : t.white;
        ctx.beginPath();
        ctx.arc(bx, by, 4.5, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Classic matte retro bumper
        ctx.fillStyle = hit ? PALETTE.WHITE : PALETTE.RED_DARK;
        ctx.beginPath();
        ctx.arc(bx, by, r - 5, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = hit ? PALETTE.RED : PALETTE.WHITE;
        ctx.beginPath();
        ctx.arc(bx, by, 7, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = PALETTE.BLACK;
        ctx.fillRect(bx - 1, by - 4, 2, 8);
        ctx.fillRect(bx - 4, by - 1, 8, 2);
      }
    }
  }

  private drawSpinner(
    ctx: CanvasRenderingContext2D,
    engine: Table1Engine,
    t: TableThemePalette,
  ): void {
    const sp = engine.spinner;
    const sx = sp.x;
    const sy = sp.y;
    const halfW = sp.width / 2;
    const radius = 14;

    const cosA = Math.cos(sp.angleRad);
    const sinA = Math.sin(sp.angleRad);
    const absCos = Math.abs(cosA);
    const absVel = Math.abs(sp.angularVelocity);

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (absVel > 0.35) {
      ctx.strokeStyle = t.white;
      ctx.globalAlpha = Math.min(0.28, absVel * 0.22);
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.ellipse(sx, sy, radius + 1.5, Math.max(3, radius * 0.85), 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    ctx.fillStyle = t.outline;
    ctx.fillRect(sx - halfW - 3.5, sy - 4.5, 5, 9);
    ctx.fillRect(sx + halfW - 1.5, sy - 4.5, 5, 9);
    ctx.fillStyle = t.accentPrimary;
    ctx.fillRect(sx - halfW - 2.5, sy - 3.5, 3, 7);
    ctx.fillRect(sx + halfW - 0.5, sy - 3.5, 3, 7);

    ctx.fillStyle = t.outline;
    ctx.fillRect(sx - halfW, sy - 1.5, sp.width, 3);
    ctx.fillStyle = t.muted;
    ctx.fillRect(sx - halfW, sy - 0.75, sp.width, 1.5);

    ctx.fillStyle = t.outline;
    ctx.globalAlpha = 0.35;
    ctx.beginPath();
    ctx.ellipse(sx + 1.5, sy + 4, radius, Math.max(2, radius * absCos), 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;

    ctx.save();
    ctx.translate(sx, sy);

    const rimShiftY = sinA * 2.2;
    const scaleY = Math.max(0.12, absCos);

    ctx.save();
    ctx.translate(0, rimShiftY);
    ctx.scale(1, scaleY);
    ctx.fillStyle = PALETTE.BLACK;
    ctx.beginPath();
    ctx.arc(0, 0, radius + 1, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.MUTED;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.scale(1, scaleY);

    ctx.fillStyle = PALETTE.BLACK;
    ctx.beginPath();
    ctx.arc(0, 0, radius + 1, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.clip();

    const frontFace = cosA >= 0;
    const faceTier = frontFace ? 'tier-1' : 'tier-2';

    // Crisp Cyber-Tactical Energy Core spinner vane (zero legacy split-hemisphere look)
    drawCrewSyncCoreIcon(ctx, 0, 0, radius - 0.5, faceTier, {
      scale: 1.06,
      alpha: sp.flashMs > 0 ? 1 : frontFace ? 0.96 : 0.85,
    });

    if (sp.flashMs > 0) {
      ctx.fillStyle = PALETTE.WHITE;
      ctx.globalAlpha = 0.48;
      ctx.fillRect(-radius, -radius, radius * 2, radius * 2);
      ctx.globalAlpha = 1;
    }

    if (absCos < 0.92) {
      ctx.fillStyle = sinA > 0 ? 'rgba(237, 234, 224, 0.14)' : 'rgba(10, 14, 22, 0.24)';
      ctx.fillRect(-radius, -radius, radius * 2, radius * 2);
    }

    ctx.strokeStyle = frontFace ? '#38D4EC' : '#FF8C2E';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, 0, radius - 0.8, 0, Math.PI * 2);
    ctx.stroke();

    ctx.restore();

    ctx.fillStyle = PALETTE.BLACK;
    ctx.beginPath();
    ctx.arc(0, 0, 3.6, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = frontFace ? '#C4FAFF' : '#FFE082';
    ctx.beginPath();
    ctx.arc(0, 0, 1.9, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
    ctx.restore();
  }

  private drawPlungerChute(
    ctx: CanvasRenderingContext2D,
    engine: Table1Engine,
    t: TableThemePalette,
  ): void {
    const leftX = 320;
    const rightX = 348;
    const centerX = 334;
    const topY = 194;
    const bottomY = 860;
    const chuteW = rightX - leftX;
    const chuteH = bottomY - topY;
    const now = performance.now();
    const pull = Math.max(0, Math.min(1, engine.plunger.visualPullRatio));
    const isWater = t.id === 'table1';
    const ozArmed = engine.rescueBoost.armed;

    ctx.save();

    // 1. Sunken pressurized glass hydro-barrel interior
    const bgGrad = ctx.createLinearGradient(leftX, topY, rightX, topY);
    if (isWater) {
      bgGrad.addColorStop(0, '#092235');
      bgGrad.addColorStop(0.24, '#113A54');
      bgGrad.addColorStop(0.5, '#0D2E45');
      bgGrad.addColorStop(0.8, '#13425E');
      bgGrad.addColorStop(1, '#081D2E');
    } else {
      bgGrad.addColorStop(0, '#12161E');
      bgGrad.addColorStop(0.5, '#1B222E');
      bgGrad.addColorStop(1, '#10141C');
    }
    ctx.fillStyle = bgGrad;
    ctx.fillRect(leftX, topY, chuteW, chuteH);

    // Subtle glass vertical specular reflection streaks
    ctx.fillStyle = isWater ? 'rgba(130, 238, 255, 0.11)' : 'rgba(255, 255, 255, 0.08)';
    ctx.fillRect(leftX + 3, topY + 4, 2.2, chuteH - 12);
    ctx.fillStyle = isWater ? 'rgba(130, 238, 255, 0.06)' : 'rgba(255, 255, 255, 0.04)';
    ctx.fillRect(rightX - 5.5, topY + 4, 1.5, chuteH - 12);

    // 2. Subtle rising underwater bubble stream inside the glass barrel
    if (isWater) {
      const bubbleSpeed = 0.055 + pull * 0.09 + (ozArmed ? 0.08 : 0);
      for (let i = 0; i < 9; i++) {
        const phase = ((now * bubbleSpeed + i * 74) % (chuteH - 48));
        const by = bottomY - 38 - phase;
        const bx = centerX + Math.sin(now * 0.004 + i * 1.9) * 6.5;
        const br = 1.2 + (i % 3) * 0.65;
        ctx.fillStyle = ozArmed ? 'rgba(182, 134, 255, 0.34)' : 'rgba(128, 240, 255, 0.28)';
        ctx.beginPath();
        ctx.arc(bx, by, br, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 3. Riveted brass rail trim along both inner chute walls + horizontal reinforcement bands
    const brassDark = isWater ? '#7C5D22' : '#586273';
    const brassMid = isWater ? '#D8AE48' : '#9AA6B8';
    const brassHi = isWater ? '#FFF2B8' : '#E6EDF7';

    // Side brass trim rails
    ctx.fillStyle = brassDark;
    ctx.fillRect(leftX, topY, 2.5, chuteH);
    ctx.fillRect(rightX - 2.5, topY, 2.5, chuteH);
    ctx.fillStyle = brassMid;
    ctx.fillRect(leftX + 0.5, topY, 1.2, chuteH);
    ctx.fillRect(rightX - 1.7, topY, 1.2, chuteH);

    // Horizontal brass barrel bands + rivets every 82px
    for (let bandY = topY + 48; bandY < bottomY - 56; bandY += 82) {
      ctx.fillStyle = 'rgba(8, 20, 32, 0.45)';
      ctx.fillRect(leftX + 2, bandY + 2, chuteW - 4, 4);

      ctx.fillStyle = brassDark;
      ctx.fillRect(leftX + 1, bandY, chuteW - 2, 4.5);
      ctx.fillStyle = brassMid;
      ctx.fillRect(leftX + 2, bandY + 0.8, chuteW - 4, 2.2);
      ctx.fillStyle = brassHi;
      ctx.fillRect(leftX + 4, bandY + 1, chuteW - 8, 0.9);

      // Side brass rivets
      ctx.fillStyle = brassHi;
      ctx.fillRect(leftX + 3, bandY + 1.4, 1.5, 1.5);
      ctx.fillRect(rightX - 4.5, bandY + 1.4, 1.5, 1.5);
    }

    // 4. Pressurized depth-gauge tick marks along the walls
    for (let ty = topY + 20; ty < bottomY - 40; ty += 20.5) {
      const major = Math.round((ty - topY) / 20.5) % 4 === 0;
      const tickW = major ? 3.5 : 2;
      ctx.fillStyle = major
        ? isWater
          ? 'rgba(116, 232, 245, 0.45)'
          : 'rgba(200, 215, 235, 0.4)'
        : 'rgba(116, 232, 245, 0.2)';
      ctx.fillRect(leftX + 3, Math.round(ty), tickW, 1.2);
      ctx.fillRect(rightX - 3 - tickW, Math.round(ty), tickW, 1.2);
    }

    // 5. Glowing power-charge chevrons lighting up bottom-to-top as you pull Octillery back (or pulsing violet when Rescue Boost is armed!)
    const chevronCount = 8;
    const chevBottomY = 735;
    const chevTopY = 250;
    const pulseWave = (now * 0.008) % chevronCount;
    for (let i = 0; i < chevronCount; i++) {
      const frac = i / (chevronCount - 1); // 0 = bottom, 1 = top
      const cy = chevBottomY - frac * (chevBottomY - chevTopY);
      const litByPull = pull > 0.04 && pull >= frac * 0.92;
      const litByArmed = ozArmed && Math.abs(((pulseWave - i + chevronCount) % chevronCount)) < 2.2;
      const idleShimmer = pull <= 0.04 && !ozArmed && Math.abs(((now * 0.003) % chevronCount) - i) < 1.0;

      ctx.strokeStyle = ozArmed
        ? litByArmed
          ? '#D4B0FF'
          : 'rgba(130, 82, 224, 0.35)'
        : litByPull
          ? frac > 0.78
            ? '#FF6B6B'
            : frac > 0.45
              ? '#FFE066'
              : '#6DF8FF'
          : idleShimmer
            ? 'rgba(109, 248, 255, 0.34)'
            : 'rgba(42, 108, 138, 0.28)';
      ctx.lineWidth = litByPull || litByArmed ? 2.1 : 1.3;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(centerX - 5.5, cy + 3);
      ctx.lineTo(centerX, cy - 2.5);
      ctx.lineTo(centerX + 5.5, cy + 3);
      ctx.stroke();
    }

    // 6. Coral-rimmed reef socket cradling Octillery at the bottom of the chute
    if (isWater) {
      ctx.fillStyle = '#173E56';
      ctx.strokeStyle = t.outline;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(leftX + 1, bottomY + 3);
      ctx.lineTo(leftX + 2, bottomY - 14);
      ctx.lineTo(leftX + 8, bottomY - 7);
      ctx.lineTo(rightX - 8, bottomY - 7);
      ctx.lineTo(rightX - 2, bottomY - 14);
      ctx.lineTo(rightX - 1, bottomY + 3);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Tiny coral-pink rim accent polyps on the base socket
      ctx.fillStyle = '#E06D7A';
      for (const [cx, cy, r] of [
        [leftX + 4.5, bottomY - 10, 2.0],
        [leftX + 7.5, bottomY - 6, 1.5],
        [rightX - 4.5, bottomY - 10, 2.0],
        [rightX - 7.5, bottomY - 6, 1.5],
      ]) {
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.restore();
  }

  private drawRescueBoostFX(
    ctx: CanvasRenderingContext2D,
    engine: Table1Engine,
    t: TableThemePalette,
  ): void {
    const oz = engine.rescueBoost;
    const now = performance.now();

    ctx.save();

    // 1. Armed Rescue Boost snout charge ring + pulsing "RESCUE BOOST!" tap prompt beside chute
    if (oz.armed && !oz.orbActive) {
      const pulse = 0.65 + Math.sin(now * 0.018) * 0.35;
      const sx = BALL_CONFIG.spawnX;
      const sy = engine.plunger.restingY - 2;

      ctx.save();
      ctx.globalAlpha = 0.75 * pulse;
      ctx.strokeStyle = '#B884FF';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(sx, sy, 8.5 + pulse * 3.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(130, 72, 238, 0.35)';
      ctx.beginPath();
      ctx.arc(sx, sy, 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Compact floating tap prompt cleanly to the left of the chute divider
      const promptY = Math.max(245, Math.min(730, Math.round(engine.ball.position.y)));
      ctx.fillStyle = 'rgba(20, 14, 42, 0.88)';
      ctx.strokeStyle = '#C49BFF';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect(236, promptY - 12, 76, 22, 4);
      ctx.fill();
      ctx.stroke();

      drawPixelText(ctx, 'TAP!', 274, promptY - 9, '#FFF29C', 1, 'center', PALETTE.BLACK);
      drawPixelText(ctx, 'RESCUE BOOST', 274, promptY + 1, '#D8BCFF', 1, 'center', PALETTE.BLACK);
    }

    // 2. Trailing dark-indigo ink droplets
    for (const d of oz.trail) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, d.alpha);
      ctx.fillStyle = '#3A1D6E';
      ctx.strokeStyle = '#9E6EFF';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // 3. Glowing Dark-Indigo Ink Cannonball projectile flying up the chute
    if (oz.orbActive) {
      const ox = oz.orbX;
      const oy = oz.orbY;

      // Outer violet aura
      ctx.fillStyle = 'rgba(132, 76, 240, 0.42)';
      ctx.beginPath();
      ctx.arc(ox, oy, 10.5, 0, Math.PI * 2);
      ctx.fill();

      // Main dark-indigo ink orb
      ctx.fillStyle = '#241247';
      ctx.strokeStyle = '#B788FF';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(ox, oy, 7.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Glowing cyan-violet pressurized core
      ctx.fillStyle = '#8CF2FF';
      ctx.beginPath();
      ctx.arc(ox - 1.2, oy - 1.5, 2.7, 0, Math.PI * 2);
      ctx.fill();
    }

    // 4. Mid-air ink-splat ring explosion on intercept!
    if (oz.splatMs > 0) {
      const frac = 1 - oz.splatMs / 420; // 0 -> 1
      const alpha = Math.max(0, 1 - frac);
      const ringR = 8 + frac * 24;

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = '#C8A6FF';
      ctx.lineWidth = Math.max(1, 3.2 * (1 - frac));
      ctx.beginPath();
      ctx.arc(oz.splatX, oz.splatY, ringR, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = '#6DF8FF';
      ctx.lineWidth = Math.max(0.8, 1.8 * (1 - frac));
      ctx.beginPath();
      ctx.arc(oz.splatX, oz.splatY, ringR * 0.68, 0, Math.PI * 2);
      ctx.stroke();

      // 6 radial ink-splat droplets bursting outward
      for (let i = 0; i < 6; i++) {
        const ang = (Math.PI * 2 * i) / 6 + 0.3;
        const dist = 6 + frac * 22;
        const dx = oz.splatX + Math.cos(ang) * dist;
        const dy = oz.splatY + Math.sin(ang) * dist;
        ctx.fillStyle = i % 2 === 0 ? '#2E1659' : '#7B46E0';
        ctx.strokeStyle = t.outline;
        ctx.lineWidth = 0.9;
        ctx.beginPath();
        ctx.arc(dx, dy, Math.max(1.2, 3.6 * (1 - frac * 0.55)), 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }

    ctx.restore();
  }

  private drawPlunger(
    ctx: CanvasRenderingContext2D,
    engine: Table1Engine,
    t: TableThemePalette,
  ): void {
    const laneX = BALL_CONFIG.spawnX;
    const p = engine.plunger;
    const clampedPull = Math.max(-0.14, Math.min(1, p.visualPullRatio));
    const tremor =
      p.isDragging && clampedPull > 0.85
        ? Math.sin(performance.now() * 0.055) * 0.7 * ((clampedPull - 0.85) / 0.15)
        : 0;

    const pullPx = clampedPull * p.maxPullPx + tremor;
    const tipY = p.restingY + 2 + pullPx;
    const baseY = 860;

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    for (let i = 1; i <= 4; i++) {
      const tickY = p.restingY + 6 + (p.maxPullPx * i) / 4;
      const reached = clampedPull >= i / 4 - 0.04;
      ctx.fillStyle = reached ? (i === 4 ? t.danger : t.accentPrimary) : t.outline;
      ctx.fillRect(321, Math.round(tickY), 3, 1.5);
      ctx.fillRect(344, Math.round(tickY), 3, 1.5);
    }

    if (t.id === 'table1') {
      this.drawOctilleryPlunger(ctx, engine, t, tipY, baseY, clampedPull);
      ctx.restore();
      return;
    }

    ctx.fillStyle = t.outline;
    ctx.fillRect(laneX - 11, baseY - 2, 22, 9);
    ctx.fillStyle = t.accentPrimaryDark;
    ctx.fillRect(laneX - 10, baseY - 1, 20, 7);
    ctx.fillStyle = t.accentPrimary;
    ctx.fillRect(laneX - 10, baseY - 1, 20, 2);

    const springTopY = tipY + 9;
    const springBottomY = baseY - 2;
    const springSpan = Math.max(8, springBottomY - springTopY);
    const turns = 7;
    const coilRadiusX = 7.2 + Math.max(0, clampedPull) * 0.9;
    const coilPitch = springSpan / turns;

    ctx.strokeStyle = t.outline;
    ctx.lineWidth = 2.4;
    for (let i = 0; i < turns; i++) {
      const y0 = springTopY + i * coilPitch;
      const yMid = y0 + coilPitch * 0.5;
      ctx.beginPath();
      ctx.moveTo(laneX + coilRadiusX, y0 + coilPitch * 0.25);
      ctx.quadraticCurveTo(laneX, yMid - coilPitch * 0.15, laneX - coilRadiusX, yMid + coilPitch * 0.15);
      ctx.stroke();
    }

    ctx.fillStyle = t.outline;
    ctx.fillRect(laneX - 3.5, tipY + 7, 7, Math.max(4, baseY - tipY - 5));
    ctx.fillStyle = t.muted;
    ctx.fillRect(laneX - 2.5, tipY + 7, 5, Math.max(4, baseY - tipY - 5));
    ctx.fillStyle = t.white;
    ctx.fillRect(laneX - 1.5, tipY + 7, 1.5, Math.max(4, baseY - tipY - 5));

    const frontColor = clampedPull > 0.78 ? t.danger : clampedPull > 0.45 ? t.white : t.muted;
    for (let i = 0; i < turns; i++) {
      const y0 = springTopY + i * coilPitch;
      const yNext = y0 + coilPitch;
      ctx.strokeStyle = t.outline;
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(laneX - coilRadiusX, y0 + coilPitch * 0.35);
      ctx.quadraticCurveTo(laneX, y0 + coilPitch * 0.85, laneX + coilRadiusX, yNext + coilPitch * 0.05);
      ctx.stroke();

      ctx.strokeStyle = frontColor;
      ctx.lineWidth = 1.75;
      ctx.beginPath();
      ctx.moveTo(laneX - coilRadiusX, y0 + coilPitch * 0.35);
      ctx.quadraticCurveTo(laneX, y0 + coilPitch * 0.85, laneX + coilRadiusX, yNext + coilPitch * 0.05);
      ctx.stroke();
    }

    const headX = laneX - 9.5;
    const headW = 19;
    ctx.fillStyle = t.outline;
    ctx.beginPath();
    ctx.roundRect(headX - 1, tipY - 1, headW + 2, 11, 3);
    ctx.fill();

    ctx.fillStyle = p.isDragging && clampedPull > 0.7 ? t.danger : t.accentPrimary;
    ctx.beginPath();
    ctx.roundRect(headX, tipY, headW, 9, 2.5);
    ctx.fill();

    ctx.fillStyle = t.white;
    ctx.fillRect(headX + 2, tipY + 1, headW - 4, 2.5);

    ctx.fillStyle = t.muted;
    ctx.fillRect(headX + 1, tipY + 6.5, headW - 2, 2);

    ctx.restore();
  }

  private drawOctilleryPlunger(
    ctx: CanvasRenderingContext2D,
    engine: Table1Engine,
    t: TableThemePalette,
    tipY: number,
    baseY: number,
    clampedPull: number,
  ): void {
    const p = engine.plunger;
    const pullNorm = Math.max(0, Math.min(1, clampedPull));
    const ox = 334.5; // Symmetrical center of the 28px plunger lane (x: 320..348)
    const now = performance.now();

    const bodyTopY = tipY + 4;
    const bodyBottomY = baseY - 2;
    const availH = Math.max(12, bodyBottomY - bodyTopY);
    const bodyCenterY = bodyTopY + availH * 0.54;
    const bodyRy = Math.max(6.5, Math.min(20, availH * 0.48));
    const bodyRx = Math.min(11.4, 8.6 + pullNorm * 2.5);

    const coralMain = '#D64538';
    const coralDark = '#9E2B23';
    const coralLight = '#EA6E5C';
    const spotGold = '#EBC244';

    // 1. Subtle recessed seabed base pad at bottom of chute
    ctx.fillStyle = t.outline;
    ctx.fillRect(322, baseY - 2, 25, 8);
    ctx.fillStyle = '#153A52';
    ctx.fillRect(323, baseY - 1, 23, 6);
    ctx.fillStyle = '#2A6D8C';
    ctx.fillRect(323, baseY - 1, 23, 2);

    // 2. Brief compact water splash puff blasting straight up out of Octillery's snout on release!
    if (p.blastMs > 0) {
      const frac = 1 - p.blastMs / 240; // 0 -> 1
      const alpha = Math.max(0, 1 - frac * 1.1);
      const puffH = (12 + p.blastPower * 16) * (0.45 + frac * 0.75);
      const puffW = (5.5 + p.blastPower * 3.2) * (1 - frac * 0.25);

      ctx.save();
      ctx.globalAlpha = alpha;
      // Outer turquoise splash plume
      ctx.fillStyle = '#4FB3BF';
      ctx.beginPath();
      ctx.moveTo(ox - 3.5, tipY);
      ctx.quadraticCurveTo(ox - puffW, tipY - puffH * 0.55, ox, tipY - puffH);
      ctx.quadraticCurveTo(ox + puffW, tipY - puffH * 0.55, ox + 3.5, tipY);
      ctx.closePath();
      ctx.fill();

      // Inner bright foam-white core
      ctx.fillStyle = PALETTE.WHITE;
      ctx.beginPath();
      ctx.moveTo(ox - 2, tipY);
      ctx.quadraticCurveTo(ox - puffW * 0.45, tipY - puffH * 0.45, ox, tipY - puffH * 0.76);
      ctx.quadraticCurveTo(ox + puffW * 0.45, tipY - puffH * 0.45, ox + 2, tipY);
      ctx.closePath();
      ctx.fill();

      // 3 crisp mini splash droplets popping out of the puff
      for (const [dx, dy, r] of [
        [-puffW * 0.75, -puffH * 0.65, 1.8],
        [puffW * 0.75, -puffH * 0.72, 1.7],
        [0, -puffH - 3.5, 1.9],
      ]) {
        ctx.fillStyle = PALETTE.WHITE;
        ctx.beginPath();
        ctx.arc(ox + dx, tipY + dy, r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 3. Curled Octillery tentacles bracing against the chute floor & walls (spread wider on pull!)
    const tentSpread = 7.8 + pullNorm * 2.4;
    const tentWiggle = !p.isDragging ? Math.sin(now * 0.005) * 0.7 : 0;
    for (const side of [-1, 1]) {
      ctx.fillStyle = coralDark;
      ctx.strokeStyle = t.outline;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.ellipse(
        ox + side * tentSpread,
        bodyBottomY - 3.5,
        3.8,
        3.2 + (1 - pullNorm) * 1.2,
        side * (0.4 + tentWiggle * 0.08),
        0,
        Math.PI * 2,
      );
      ctx.fill();
      ctx.stroke();

      // Tiny pale suction cups on underside of curled tentacle tips
      ctx.fillStyle = '#F0DFB8';
      ctx.beginPath();
      ctx.arc(ox + side * (tentSpread + 0.8), bodyBottomY - 2.2, 1.3, 0, Math.PI * 2);
      ctx.fill();
    }

    // Center bracing front tentacles
    for (const side of [-1, 1]) {
      ctx.fillStyle = coralMain;
      ctx.strokeStyle = t.outline;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.ellipse(ox + side * 4.0, bodyBottomY - 2.8, 3.3, 2.7, side * 0.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // 4. Plump Coral-Red Octillery Dome Body (squishes smoothly downward as pull increases!)
    ctx.fillStyle = coralMain;
    ctx.strokeStyle = t.outline;
    ctx.lineWidth = 1.45;
    ctx.beginPath();
    ctx.ellipse(ox, bodyCenterY, bodyRx, bodyRy, 0, 0, Math.PI * 2);
    ctx.fill();

    // Clipped subtle lower shading + upper highlight
    ctx.save();
    ctx.clip();
    ctx.fillStyle = coralDark;
    ctx.fillRect(ox - bodyRx, bodyCenterY + bodyRy * 0.35, bodyRx * 2, bodyRy);
    ctx.fillStyle = coralLight;
    ctx.beginPath();
    ctx.ellipse(ox - 2.5, bodyCenterY - bodyRy * 0.35, bodyRx * 0.45, bodyRy * 0.28, -0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.strokeStyle = t.outline;
    ctx.lineWidth = 1.45;
    ctx.beginPath();
    ctx.ellipse(ox, bodyCenterY, bodyRx, bodyRy, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Two iconic golden-yellow Octillery forehead bumps!
    const bumpY = bodyCenterY + bodyRy * 0.25;
    for (const bx of [ox - 4.4, ox + 4.4]) {
      ctx.fillStyle = spotGold;
      ctx.strokeStyle = t.outline;
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.ellipse(bx, bumpY, 2.0, Math.max(1.2, 2.0 - pullNorm * 0.5), 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Expressive yellow Octillery eyes looking straight up at the Pinball!
    const eyeY = bodyCenterY - bodyRy * 0.18;
    const eyeH = Math.max(1.3, 2.3 - pullNorm * 0.85); // Narrows into focused squint at high pull!
    for (const side of [-1, 1]) {
      const ex = ox + side * 4.2;
      ctx.fillStyle = '#FFE27A';
      ctx.strokeStyle = t.outline;
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.ellipse(ex, eyeY, 2.3, eyeH, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = t.outline;
      ctx.beginPath();
      ctx.arc(ex, eyeY - 0.3, Math.min(1.1, eyeH * 0.65), 0, Math.PI * 2);
      ctx.fill();
    }

    // 5. Iconic Tubular Octillery Cannon Snout aimed STRAIGHT UP right underneath the ball!
    const snoutX = ox; // Centered seamlessly on Octillery's coral-red dome
    const snoutW = 8.4;
    const snoutH = Math.max(6.5, 12.5 - pullNorm * 3.0);
    const snoutTop = tipY - 0.5;

    ctx.fillStyle = coralMain;
    ctx.strokeStyle = t.outline;
    ctx.lineWidth = 1.35;
    ctx.beginPath();
    ctx.roundRect(snoutX - snoutW * 0.5, snoutTop, snoutW, snoutH, 2.5);
    ctx.fill();
    ctx.stroke();

    // Flared cannon muzzle rim & dark water-barrel opening at top of snout
    ctx.fillStyle = coralLight;
    ctx.strokeStyle = t.outline;
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.roundRect(snoutX - snoutW * 0.58, snoutTop - 1.2, snoutW * 1.16, 3.8, 1.8);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = p.blastMs > 0 ? '#6CD6DC' : '#1B1116';
    ctx.fillRect(snoutX - 2.6, snoutTop - 0.2, 5.2, 1.8);
  }

  private drawFlippers(
    ctx: CanvasRenderingContext2D,
    engine: Table1Engine,
    t: TableThemePalette,
  ): void {
    this.drawSingleFlipper(ctx, engine.leftFlipper, t);
    this.drawSingleFlipper(ctx, engine.rightFlipper, t);
    const timeSec = performance.now() * 0.001;
    this.drawVirtualUpperFlipper(ctx, engine.upperLeftFlipper, t, timeSec);
    this.drawVirtualUpperFlipper(ctx, engine.upperRightFlipper, t, timeSec);
  }

  private drawVirtualUpperFlipper(
    ctx: CanvasRenderingContext2D,
    f: FlipperEntity,
    t: TableThemePalette,
    timeSec: number,
  ): void {
    const active = f.pressed;
    const phaseFlash = Math.max(0, Math.min(1, (f.phaseFlashMs ?? 0) / 150));
    const reach = f.length - f.thickness;
    const rBase = f.thickness * 0.52;
    const rTip = f.thickness * 0.36;

    ctx.save();
    // 1. Wall-mounted dark-navy & gold-ringed hydro-emitter pivot socket
    ctx.beginPath();
    ctx.arc(f.pivotX, f.pivotY, 7.8, 0, Math.PI * 2);
    ctx.fillStyle = '#0F2438';
    ctx.fill();
    ctx.strokeStyle = t.outline;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(f.pivotX, f.pivotY, 5.4, 0, Math.PI * 2);
    ctx.strokeStyle = '#D9A834';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(f.pivotX, f.pivotY, 2.8, 0, Math.PI * 2);
    ctx.fillStyle = active || phaseFlash > 0.15 ? '#E8FCFF' : '#5CE1F0';
    ctx.fill();

    // 2. Tapered translucent Aqua/Hydro-Glass blade
    ctx.save();
    ctx.translate(f.pivotX, f.pivotY);
    ctx.rotate(f.currentAngle);

    ctx.beginPath();
    ctx.arc(0, 0, rBase, Math.PI * 0.5, Math.PI * 1.5);
    ctx.lineTo(reach, -rTip);
    ctx.arc(reach, 0, rTip, -Math.PI * 0.5, Math.PI * 0.5);
    ctx.closePath();

    const fillAlpha = Math.min(0.76, (active ? 0.56 : 0.24) + phaseFlash * 0.38);
    ctx.fillStyle = active
      ? `rgba(114, 242, 250, ${fillAlpha.toFixed(2)})`
      : `rgba(92, 225, 240, ${fillAlpha.toFixed(2)})`;
    ctx.fill();

    if (active || phaseFlash > 0.2) {
      ctx.strokeStyle = active ? '#E8FCFF' : '#7DF4FF';
      ctx.lineWidth = 1.9;
      ctx.stroke();
    } else {
      ctx.strokeStyle = '#6CE6F5';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 3]);
      ctx.lineDashOffset = -timeSec * 16;
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Inner shimmering aqua current core line
    ctx.strokeStyle = active ? '#E8FCFF' : phaseFlash > 0.15 ? '#FFFFFF' : 'rgba(130, 240, 250, 0.78)';
    ctx.lineWidth = active ? 2.0 : 1.3;
    ctx.beginPath();
    ctx.moveTo(4, 0);
    const segs = 4;
    for (let i = 1; i < segs; i++) {
      const x = 4 + ((reach - 6) * i) / segs;
      const wave = Math.sin(timeSec * 14 + i * 2.1 + (f.side === 'right' ? 1.7 : 0)) * (active ? 1.6 : 0.9);
      ctx.lineTo(x, wave);
    }
    ctx.lineTo(reach - 1, 0);
    ctx.stroke();
    ctx.restore();

    // 3. World-space upward pass-through chevrons (unambiguously point UP on BOTH left & right flippers!)
    if (!active) {
      const chevAlpha = Math.min(1, 0.44 + 0.24 * Math.sin(timeSec * 4.8) + phaseFlash * 0.42);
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

  private drawCenterDrainPin(
    ctx: CanvasRenderingContext2D,
    engine: Table1Engine,
    state: GameState,
    t: TableThemePalette,
  ): void {
    const pin = engine.centerPin;
    const px = Math.round(pin.x);
    const py = Math.round(pin.y);
    const hit = pin.flashMs > 0;
    const baseR = state.getEffectiveCenterPinSpec().radius;
    const r = hit ? baseR + 1 : baseR;
    const pinLv = state.shopStore.getModLevel('reinforcedPin');

    if (state.easyMode) {
      const pulse = 0.4 + 0.25 * Math.sin(performance.now() * 0.006);
      ctx.save();
      ctx.strokeStyle = `rgba(110, 240, 155, ${pulse.toFixed(2)})`;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(px, py, r + 3.2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    ctx.fillStyle = t.outline;
    ctx.beginPath();
    ctx.arc(px + 1, py + 2, r + 1, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = t.outline;
    ctx.beginPath();
    ctx.arc(px, py, r + 1, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = hit ? t.white : t.danger;
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fill();

    // Subtle golden reinforcement ring around upgraded Center Drain Pin
    if (pinLv > 0 && !hit) {
      ctx.strokeStyle = PALETTE.YELLOW;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(px, py, r - 0.6, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.fillStyle = hit ? t.danger : t.white;
    ctx.fillRect(px - 1, py - 1, 2, 2);

    // Compact upgrade indicator right next to the Center Drain Pin when purchased (Lv. 1..2)
    if (pinLv > 0) {
      const bx = px + r + 5;
      const by = py - 5;
      const bw = 18;
      const bh = 10;
      ctx.fillStyle = t.outline;
      ctx.fillRect(bx - 1, by - 1, bw + 2, bh + 2);
      ctx.fillStyle = t.recess;
      ctx.fillRect(bx, by, bw, bh);
      ctx.strokeStyle = PALETTE.YELLOW;
      ctx.lineWidth = 1;
      ctx.strokeRect(bx + 0.5, by + 0.5, bw - 1, bh - 1);
      for (let i = 0; i < 2; i++) {
        ctx.fillStyle = i < pinLv ? PALETTE.YELLOW : t.outline;
        ctx.fillRect(bx + 4 + i * 6, by + 3, 4, 4);
      }
    }
  }

  private drawSingleFlipper(
    ctx: CanvasRenderingContext2D,
    flipper: FlipperEntity,
    t: TableThemePalette,
  ): void {
    ctx.save();
    ctx.translate(Math.round(flipper.pivotX), Math.round(flipper.pivotY));
    ctx.rotate(flipper.currentAngle);

    const rBase = Math.round(flipper.thickness * 0.52);
    const rTip = Math.round(flipper.thickness * 0.38);
    const reach = Math.round(flipper.length - flipper.thickness);

    const traceBody = (pad: number): void => {
      ctx.beginPath();
      ctx.arc(0, 0, rBase + pad, Math.PI * 0.5, Math.PI * 1.5);
      ctx.arc(reach, 0, rTip + pad, -Math.PI * 0.5, Math.PI * 0.5);
      ctx.closePath();
    };

    traceBody(1);
    ctx.fillStyle = t.outline;
    ctx.fill();

    traceBody(0);
    ctx.fillStyle = t.accentPrimary;
    ctx.fill();

    ctx.beginPath();
    ctx.arc(0, 0, rBase - 2, Math.PI * 0.5, Math.PI * 1.5);
    ctx.arc(reach, 0, Math.max(2, rTip - 2), -Math.PI * 0.5, Math.PI * 0.5);
    ctx.closePath();
    ctx.fillStyle = t.white;
    ctx.fill();

    ctx.fillStyle = t.accentPrimaryDark;
    ctx.beginPath();
    ctx.arc(0, 0, 3, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  private drawBall(
    ctx: CanvasRenderingContext2D,
    engine: Table1Engine,
    state: GameState,
    elevatedOnRamp: boolean,
  ): void {
    drawPinball(ctx, {
      x: engine.ball.position.x,
      y: engine.ball.position.y,
      vx: engine.ball.velocity.x,
      vy: engine.ball.velocity.y,
      ballRoll: engine.ballRoll,
      theme: state.getBallColorTheme(),
      elevatedOnRamp,
    });
  }

  private drawActiveBerry(
    ctx: CanvasRenderingContext2D,
    engine: Table1Engine,
    t: typeof TABLE_THEMES[keyof typeof TABLE_THEMES],
  ): void {
    const berry = engine.rampGateGate.activeBerry;
    if (!berry) return;

    const popProgress = 1 - Math.min(1, berry.spawnAnimMs / 260);
    const scale = popProgress < 1 ? 0.35 + popProgress * 0.78 - Math.sin(popProgress * Math.PI) * 0.13 : 1;
    const bobY = Math.sin(berry.bobPhase) * 2.2;
    const pulse = 0.5 + 0.5 * Math.sin(berry.bobPhase * 1.8);

    const bx = Math.round(berry.x);
    const by = Math.round(berry.y + bobY);

    ctx.save();
    ctx.translate(bx, by);
    ctx.scale(scale, scale);

    // Glowing aqua/gold pickup beacon ring underneath
    ctx.strokeStyle = berry.kind === 'oran' ? '#6CD6DC' : berry.kind === 'pecha' ? '#FFA8CC' : '#FFE066';
    ctx.globalAlpha = 0.45 + pulse * 0.4;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 1, 12 + pulse * 2.5, 0, Math.PI * 2);
    ctx.stroke();

    // Subtle soft aura fill
    ctx.fillStyle = t.accentPrimary;
    ctx.globalAlpha = 0.16 + pulse * 0.12;
    ctx.beginPath();
    ctx.arc(0, 1, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;

    // Classic Specimen Berry sprite (Oran / Pecha / Sitrus)
    if (berry.kind === 'oran') {
      // Sky-blue rounded Oran Berry
      ctx.fillStyle = '#184A85';
      ctx.beginPath();
      ctx.arc(0, 2, 8.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#3898E8';
      ctx.beginPath();
      ctx.arc(0, 2, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#8CD4FF';
      ctx.beginPath();
      ctx.arc(-2.5, -0.5, 2.4, 0, Math.PI * 2);
      ctx.fill();
      // Cute subtle bumpy dimples
      ctx.fillStyle = '#246EB5';
      ctx.fillRect(2, 3, 2, 2);
      ctx.fillRect(-3, 4, 2, 2);
    } else if (berry.kind === 'pecha') {
      // Soft-pink Pecha Berry (plump peach silhouette)
      ctx.fillStyle = '#8F2952';
      ctx.beginPath();
      ctx.arc(-2.5, 2, 6.2, 0, Math.PI * 2);
      ctx.arc(2.5, 2, 6.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#F47CA8';
      ctx.beginPath();
      ctx.arc(-2.2, 2, 5, 0, Math.PI * 2);
      ctx.arc(2.2, 2, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFC2DA';
      ctx.beginPath();
      ctx.arc(-3, -0.5, 2.1, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Golden-yellow Sitrus Berry (plump pear silhouette)
      ctx.fillStyle = '#8C620E';
      ctx.beginPath();
      ctx.ellipse(0, 3, 7.8, 6.8, 0, 0, Math.PI * 2);
      ctx.arc(0, -2, 4.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#F5C430';
      ctx.beginPath();
      ctx.ellipse(0, 3, 6.5, 5.6, 0, 0, Math.PI * 2);
      ctx.arc(0, -2, 3.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFF2A6';
      ctx.beginPath();
      ctx.arc(-2.5, 1, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Crisp green berry stem & leaves
    ctx.fillStyle = '#226B36';
    ctx.fillRect(-1, -9, 2, 4);
    ctx.fillStyle = '#48C262';
    ctx.beginPath();
    ctx.ellipse(-4, -7.5, 3.6, 1.9, -0.45, 0, Math.PI * 2);
    ctx.ellipse(4, -7.5, 3.6, 1.9, 0.45, 0, Math.PI * 2);
    ctx.fill();

    // Twinkling pixel sparkle
    const sparkX = 9;
    const sparkY = -8 + Math.sin(berry.bobPhase * 2.2) * 1.5;
    ctx.fillStyle = PALETTE.WHITE;
    ctx.globalAlpha = 0.55 + pulse * 0.45;
    ctx.fillRect(sparkX - 1, sparkY - 3, 2, 6);
    ctx.fillRect(sparkX - 3, sparkY - 1, 6, 2);

    ctx.restore();
  }

  private drawRampGateRampGate(
    ctx: CanvasRenderingContext2D,
    engine: Table1Engine,
    _state: GameState,
    t: typeof TABLE_THEMES[keyof typeof TABLE_THEMES],
  ): void {
    const wg = engine.rampGateGate;
    const open = wg.mouthOpenProgress;
    const now = performance.now();
    const bob = Math.sin(now * 0.0042) * 1.4;
    ctx.save();
    ctx.translate(Math.round(wg.x), Math.round(wg.y + bob));
    ctx.fillStyle = t.outline;
    ctx.beginPath();
    ctx.arc(0, 0, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = open > 0.4 ? '#4FB3BF' : '#2A7FA8';
    ctx.beginPath();
    ctx.arc(0, 0, 23, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0A1624';
    ctx.fillRect(-16, -6 - open * 5, 32, 12 + open * 10);
    ctx.fillStyle = open > 0.4 ? '#FFE066' : '#9EC5D6';
    ctx.fillRect(-10, -2, 20, 4);
    ctx.restore();
  }

  private drawSkywayPathStroke(
    ctx: CanvasRenderingContext2D,
    pts: readonly { x: number; y: number }[],
  ): void {
    if (pts.length < 2) return;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) {
      ctx.lineTo(pts[i].x, pts[i].y);
    }
    ctx.stroke();
  }

  private sampleWireformOffsets(
    pts: readonly { x: number; y: number }[],
    halfWidth: number,
  ): { left: { x: number; y: number }[]; right: { x: number; y: number }[] } {
    const left: { x: number; y: number }[] = [];
    const right: { x: number; y: number }[] = [];
    for (let i = 0; i < pts.length; i++) {
      const prev = pts[Math.max(0, i - 1)];
      const next = pts[Math.min(pts.length - 1, i + 1)];
      const dx = next.x - prev.x;
      const dy = next.y - prev.y;
      const len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len;
      const ny = dx / len;
      left.push({ x: pts[i].x + nx * halfWidth, y: pts[i].y + ny * halfWidth });
      right.push({ x: pts[i].x - nx * halfWidth, y: pts[i].y - ny * halfWidth });
    }
    return { left, right };
  }

  private drawSkywayRockSupport(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    angle: number,
    scale: number,
    isWater: boolean,
    outline: string,
  ): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.scale(scale, scale);

    // Layered underwater reef-rock crag anchored to the plain outer wall
    ctx.fillStyle = isWater ? '#16344B' : '#2A313D';
    ctx.strokeStyle = outline;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(-11, 7);
    ctx.lineTo(-9, -4);
    ctx.lineTo(-3, -9);
    ctx.lineTo(5, -7);
    ctx.lineTo(11, -1);
    ctx.lineTo(10, 7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Faceted rock ridge mid-tone
    ctx.fillStyle = isWater ? '#295773' : '#404A5C';
    ctx.beginPath();
    ctx.moveTo(-7, 4);
    ctx.lineTo(-5, -4);
    ctx.lineTo(1, -6);
    ctx.lineTo(6, -2);
    ctx.lineTo(4, 4);
    ctx.closePath();
    ctx.fill();

    // Seafoam / mossy rock highlight edge
    ctx.fillStyle = isWater ? '#4D94A8' : '#6A7890';
    ctx.fillRect(-5, -5.5, 6, 2);

    // Tiny barnacle / coral accent tuft on Water theme
    if (isWater) {
      ctx.fillStyle = '#E06D7A';
      ctx.beginPath();
      ctx.arc(-6, 2, 1.8, 0, Math.PI * 2);
      ctx.arc(-3.5, 3.2, 1.3, 0, Math.PI * 2);
      ctx.fill();
    }

    // Riveted brass rail stanchion bracket bolted into the rock crag
    ctx.fillStyle = '#D8AE48';
    ctx.strokeStyle = outline;
    ctx.lineWidth = 1;
    ctx.fillRect(-2.5, -2.5, 5, 5);
    ctx.strokeRect(-2.5, -2.5, 5, 5);
    ctx.fillStyle = '#FFF3B0';
    ctx.fillRect(-1, -1, 2, 2);

    ctx.restore();
  }

  private drawSkywayWireformTrack(
    ctx: CanvasRenderingContext2D,
    pts: readonly { x: number; y: number }[],
    halfWidth: number,
    alpha: number,
    isActiveGlow: boolean,
    isWater: boolean,
    outline: string,
  ): void {
    if (pts.length < 2) return;
    const { left, right } = this.sampleWireformOffsets(pts, halfWidth);

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Subtle see-through crystal-water shimmer along the active branch center (never opaque!)
    if (isActiveGlow) {
      ctx.strokeStyle = isWater ? 'rgba(90, 242, 255, 0.22)' : 'rgba(210, 224, 245, 0.18)';
      ctx.lineWidth = halfWidth * 1.45;
      this.drawSkywayPathStroke(ctx, pts);
    }

    // Delicate transverse cross-rungs spaced evenly by cumulative arc length (~18px) around the smooth curve
    const rungSpacing = 18;
    let distSinceRung = rungSpacing * 0.55;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const segLen = Math.hypot(b.x - a.x, b.y - a.y);
      if (segLen < 0.001) continue;
      let cursor = rungSpacing - distSinceRung;
      while (cursor <= segLen) {
        const f = cursor / segLen;
        const lx = left[i].x + (left[i + 1].x - left[i].x) * f;
        const ly = left[i].y + (left[i + 1].y - left[i].y) * f;
        const rx = right[i].x + (right[i + 1].x - right[i].x) * f;
        const ry = right[i].y + (right[i + 1].y - right[i].y) * f;

        ctx.strokeStyle = outline;
        ctx.lineWidth = 2.3;
        ctx.beginPath();
        ctx.moveTo(lx, ly);
        ctx.lineTo(rx, ry);
        ctx.stroke();

        ctx.strokeStyle = isWater ? '#C99E3C' : '#9AA6B8';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(lx, ly);
        ctx.lineTo(rx, ry);
        ctx.stroke();

        cursor += rungSpacing;
      }
      distSinceRung = segLen - (cursor - rungSpacing);
    }

    // Twin outer wireform rails: crisp dark outline -> polished brass/pearl -> bright metallic sheen
    for (const rail of [left, right]) {
      // Soft offset drop shadow only under the thin rail
      ctx.save();
      ctx.translate(1.5, 3);
      ctx.strokeStyle = 'rgba(4, 14, 26, 0.28)';
      ctx.lineWidth = 3.2;
      this.drawSkywayPathStroke(ctx, rail);
      ctx.restore();

      ctx.strokeStyle = outline;
      ctx.lineWidth = 3.6;
      this.drawSkywayPathStroke(ctx, rail);

      ctx.strokeStyle = isWater
        ? isActiveGlow
          ? '#F2CA63'
          : '#B89442'
        : isActiveGlow
          ? '#D8E0EB'
          : '#8D99AB';
      ctx.lineWidth = 2.0;
      this.drawSkywayPathStroke(ctx, rail);

      ctx.strokeStyle = isWater ? '#FFF6D4' : '#FFFFFF';
      ctx.lineWidth = 0.75;
      this.drawSkywayPathStroke(ctx, rail);
    }

    ctx.restore();
  }

  private drawSkywayRampBase(
    ctx: CanvasRenderingContext2D,
    engine: Table1Engine,
    state: GameState,
    t: TableThemePalette,
  ): void {
    const sw = engine.skyway;
    const isWater = t.id === 'table1';
    const isFlipperActive = sw.diverterRoute === 'flipper';
    const now = performance.now();

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // 1. Sculpted underwater reef-rock crag supports anchored flush along the curved outer dome & plain side walls
    const rockSupports: [number, number, number, number][] = [
      [325, 178, -Math.PI * 0.5, 0.9],   // Right dome base above plunger exit
      [304, 96, -0.96, 0.86],            // Upper-right dome curve (aligned to arch tangent)
      [246, 39, -0.44, 0.82],            // Upper-right crown rim
      [112, 39, 0.44, 0.82],             // Upper-left crown rim
      [41, 108, 1.06, 0.86],             // Upper-left dome curve below shoulder diverter
      [19, 192, Math.PI * 0.5, 0.9],     // Left upper plain wall
      [21, 272, Math.PI * 0.5, 0.88],    // Left mid plain wall anchoring rail above Pinball Spinner
    ];
    for (const [rx, ry, rang, rscale] of rockSupports) {
      this.drawSkywayRockSupport(ctx, rx, ry, rang, rscale, isWater, t.outline);
    }

    // 2. Open see-through Twin-Rail Crystal & Brass Wireform tracks
    this.drawSkywayWireformTrack(ctx, sw.entryPath, 5.4, 0.96, true, isWater, t.outline);
    this.drawSkywayWireformTrack(
      ctx,
      sw.flipperPath,
      5.2,
      isFlipperActive ? 0.95 : 0.45,
      isFlipperActive,
      isWater,
      t.outline,
    );
    this.drawSkywayWireformTrack(
      ctx,
      sw.bumperPath,
      5.2,
      !isFlipperActive ? 0.95 : 0.45,
      !isFlipperActive,
      isWater,
      t.outline,
    );

    // 3. Sculpted TableBoss1 Fin-Arch Entrance Collar on right wall below Pirate Ship
    ctx.save();
    ctx.translate(sw.entranceX, sw.entranceY);
    ctx.rotate(-0.2);
    const pulse = 0.72 + Math.sin(now * 0.008) * 0.28;

    // Twin TableBoss1 fin-frill wings framing the entrance arch
    ctx.fillStyle = isWater ? '#38B8D6' : '#7D8FA6';
    ctx.strokeStyle = t.outline;
    ctx.lineWidth = 1.2;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(side * 10, -2);
      ctx.quadraticCurveTo(side * 17, -7, side * 14, 3);
      ctx.lineTo(side * 9, 4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Brass-framed crystal entry portal
    ctx.fillStyle = isWater ? '#0B2C42' : '#1E2530';
    ctx.strokeStyle = sw.flashMs > 0 ? '#FFF6B8' : '#F2CA63';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-11, -5.5, 22, 11, 5);
    ctx.fill();
    ctx.stroke();

    // Pulsing golden entry chevron just below mouth
    ctx.strokeStyle = `rgba(255, 234, 138, ${pulse.toFixed(2)})`;
    ctx.lineWidth = 1.9;
    ctx.beginPath();
    ctx.moveTo(-5.5, 12.5);
    ctx.lineTo(0, 7);
    ctx.lineTo(5.5, 12.5);
    ctx.stroke();
    ctx.restore();

    // 4. 3 Faceted Diamond Capture Mode Crystal Pips stacked along right rim (3 Skyway trips -> Capture Mode!)
    const pipsFilled =
      engine.catchMode.phase !== 'IDLE' ? 3 : state.skywayPipCount;
    const catchActive = engine.catchMode.phase !== 'IDLE';
    for (let i = 0; i < 3; i++) {
      const px = 304;
      const py = 272 - i * 13;
      const lit = i < pipsFilled;
      ctx.save();
      ctx.translate(px, py);
      ctx.fillStyle = '#091C2E';
      ctx.beginPath();
      ctx.moveTo(0, -5.5);
      ctx.lineTo(4.6, 0);
      ctx.lineTo(0, 5.5);
      ctx.lineTo(-4.6, 0);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = lit
        ? catchActive && Math.floor(now / 150) % 2 === 0
          ? '#FF88B4'
          : '#5AF2FF'
        : '#1E465E';
      ctx.beginPath();
      ctx.moveTo(0, -3.9);
      ctx.lineTo(3.2, 0);
      ctx.lineTo(0, 3.9);
      ctx.lineTo(-3.2, 0);
      ctx.closePath();
      ctx.fill();

      if (lit) {
        ctx.strokeStyle = '#F2CA63';
        ctx.lineWidth = 1.05;
        ctx.stroke();
        ctx.fillStyle = PALETTE.WHITE;
        ctx.fillRect(-1, -2.5, 1.5, 1.5);
      }
      ctx.restore();
    }

    ctx.restore();
  }

  private drawSkywayRampOverlay(
    ctx: CanvasRenderingContext2D,
    engine: Table1Engine,
    _state: GameState,
    t: TableThemePalette,
  ): void {
    const sw = engine.skyway;
    const isFlipperActive = sw.diverterRoute === 'flipper';

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Animated directional flow chevrons gliding along entry + active branch
    const drawFlowChevrons = (pts: readonly { x: number; y: number }[], count: number, color: string): void => {
      for (let k = 0; k < count; k++) {
        const u = (sw.flowPhase + k / count) % 1;
        const idxF = u * (pts.length - 1);
        const i0 = Math.min(pts.length - 2, Math.floor(idxF));
        const frac = idxF - i0;
        const a = pts[i0];
        const b = pts[i0 + 1];
        const cx = a.x + (b.x - a.x) * frac;
        const cy = a.y + (b.y - a.y) * frac;
        const ang = Math.atan2(b.y - a.y, b.x - a.x);
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(ang);
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(-2.6, -2.8);
        ctx.lineTo(2.4, 0);
        ctx.lineTo(-2.6, 2.8);
        ctx.stroke();
        ctx.restore();
      }
    };

    ctx.globalAlpha = 0.85;
    drawFlowChevrons(sw.entryPath, 3, '#FFE88A');
    ctx.globalAlpha = 0.78;
    drawFlowChevrons(
      isFlipperActive ? sw.flipperPath : sw.bumperPath,
      isFlipperActive ? 3 : 1,
      isFlipperActive ? '#FFE88A' : '#6DF8FF',
    );

    // Mechanical Brass Pivot Gate + Crystal Crown Hub on upper-left shoulder (clear of B-A-L-L!)
    ctx.globalAlpha = 1;
    ctx.save();
    ctx.translate(sw.diverterX, sw.diverterY);

    // Pivoting brass diverter vane swinging physically between FLIPPER (outer-left wall) and BUMPERS (inner drop chute)
    const vaneAngle = isFlipperActive ? 2.27 : 0.98;
    ctx.save();
    ctx.rotate(vaneAngle);
    ctx.fillStyle = sw.diverterFlashMs > 0 ? '#FFF6B8' : '#E5BA54';
    ctx.strokeStyle = t.outline;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(-2, -2.4, 15, 4.8, 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FFF7D1';
    ctx.fillRect(1, -1.2, 10, 1.2);
    ctx.restore();

    // Circular brass & crystal crown pivot hub
    ctx.fillStyle = sw.diverterFlashMs > 0 ? '#FFF6B8' : '#10344C';
    ctx.strokeStyle = isFlipperActive ? '#FFE066' : '#5AF2FF';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 7.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Faceted center crystal jewel
    ctx.fillStyle = isFlipperActive ? '#FFE066' : '#6DF8FF';
    ctx.beginPath();
    ctx.moveTo(0, -4);
    ctx.lineTo(3.5, 0);
    ctx.lineTo(0, 4);
    ctx.lineTo(-3.5, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    if (sw.active) {
      drawPixelText(
        ctx,
        isFlipperActive ? 'FLIPPER' : 'BUMPERS',
        Math.round(sw.diverterX),
        Math.round(sw.diverterY + 13),
        isFlipperActive ? PALETTE.YELLOW : PALETTE.WHITE,
        1,
        'center',
        PALETTE.BLACK,
      );
    }

    ctx.restore();
  }

  private drawTableBoss1Boss(
    ctx: CanvasRenderingContext2D,
    engine: Table1Engine,
    t: TableThemePalette,
  ): void {
    const vb = engine.tableBoss1Boss;
    if (vb.phase === 'IDLE') return;
    const scale = Math.max(0.05, vb.emergeProgress);
    const isEnraged = vb.hits >= 4;
    const r = vb.radius * scale;
    const hitFlash = vb.flashMs > 0;
    ctx.save();
    ctx.translate(Math.round(vb.x), Math.round(vb.y + Math.sin(vb.wavePhase) * 2));
    ctx.fillStyle = t.outline;
    ctx.beginPath();
    ctx.arc(0, 0, r + 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = hitFlash ? PALETTE.WHITE : vb.isVariant ? '#A855F7' : isEnraged ? '#FF5B4D' : '#3EC4D4';
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = -Math.PI / 2 + (i * Math.PI * 2) / 6;
      const vx = Math.cos(a) * r;
      const vy = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(vx, vy);
      else ctx.lineTo(vx, vy);
    }
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#0A1624';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.48, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.WHITE;
    ctx.fillRect(-4, -4, 8, 8);

    // HP pip bar & countdown clock
    const pipW = 5;
    const pipGap = 2;
    const totalW = vb.maxHits * pipW + (vb.maxHits - 1) * pipGap;
    const hpRem = Math.max(0, vb.maxHits - vb.hits);
    ctx.fillStyle = '#0A1624';
    ctx.fillRect(-totalW / 2 - 2, -r - 13, totalW + 4, 7);
    for (let i = 0; i < vb.maxHits; i++) {
      ctx.fillStyle = i < hpRem ? (isEnraged ? '#FF5B4D' : '#6CD6DC') : '#1B3A54';
      ctx.fillRect(-totalW / 2 + i * (pipW + pipGap), -r - 11.5, pipW, 4);
    }
    drawPixelText(ctx, formatTimerClock(vb.timeRemainingMs, 0), 0, r + 6, '#EDEAE0', 1, 'center', '#0A1624');
    ctx.restore();
  }

  private drawScorePopups(ctx: CanvasRenderingContext2D, state: GameState): void {
    for (const popup of state.popups) {
      drawPixelText(
        ctx,
        popup.text,
        Math.round(popup.x),
        Math.round(popup.y),
        popup.color,
        1,
        'center',
        PALETTE.BLACK,
      );
    }
  }
}
