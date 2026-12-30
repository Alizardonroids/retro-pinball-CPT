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
import {
  drawTable1ApronOverlay,
  drawTable1BackdropOverlay,
  preloadTable1Overlays,
} from './Table1OverlayAssets';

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
    if (t.id === 'table1') {
      preloadTable1Overlays();
    }

    // Playfield base — deep cyber-navy SOC Command Deck
    ctx.fillStyle = t.id === 'table1' ? '#0A1829' : t.base;
    ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);

    // Hybrid Nano Banana 16-bit SOC backdrop overlay (with procedural fallback if not yet decoded)
    const hasBackdrop =
      t.id === 'table1' && drawTable1BackdropOverlay(ctx, WORLD_WIDTH, WORLD_HEIGHT);

    if (!hasBackdrop) {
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
    }

    // Subtle animated PCB traces, radar sweep rings & deck telemetry on Table 1
    if (t.id === 'table1') {
      this.drawWaterDeckSurface(ctx, t);
      this.drawTableSeaweedAndShells(ctx, t);
    }

    // Centerpiece ball emblem & integrated multiplier lamps
    this.drawCenterTableArt(ctx, state, t);

    // Center ramp entrance arrows (pulses gold when Armory Vault hatch is open)
    const martOpen = state.itemShopOpen;
    const martPulse = Math.floor(performance.now() / 160) % 2 === 0;
    this.drawChevronUp(
      ctx,
      196,
      372,
      martOpen ? (martPulse ? '#FFE066' : '#3EC4D4') : '#3EC4D4',
    );
    this.drawChevronUp(
      ctx,
      196,
      358,
      martOpen ? (martPulse ? t.white : '#FFE066') : t.white,
    );
    drawPixelText(
      ctx,
      martOpen ? 'ARMORY' : 'FIBER',
      196,
      384,
      martOpen ? '#FFE066' : '#3EC4D4',
      1,
      'center',
    );

    // 3-pip Fiber Conduit Loop counter below FIBER (3 loops -> APT Drone Boss)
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
          : '#3EC4D4'
        : '#0E2238';
      ctx.beginPath();
      ctx.arc(px, py, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }

    // Left spinner lane arrows
    this.drawChevronUp(ctx, 38, 376, '#3EC4D4');
    this.drawChevronUp(ctx, 38, 362, state.skillShotRemainingMs > 0 ? t.white : '#3EC4D4');
    drawPixelText(ctx, 'SPIN', 38, 390, '#3EC4D4', 1, 'center');

    // 3-Port Switch Rack label (mid-right)
    drawPixelText(ctx, '3X RACK', 252, 480, '#3EC4D4', 1, 'center');

    // Animated lower SOC telemetry scanlines & radar accents behind EMBLEM 01
    if (t.id === 'table1') {
      this.drawLowerPlayfieldAtmosphere(ctx, t);
    }

    // Unified EMBLEM 01 Ball Saver Gauge centered below the H-U-N-T arc
    drawEmblemBallSaver(ctx, { tableId: 'table1', state, nowMs: performance.now() });

    // Smooth outer cyber-bezel cabinet arch trim
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.strokeStyle = t.id === 'table1' ? '#3EC4D4' : t.accentPrimary;
    ctx.lineWidth = hasBackdrop ? 2.5 : 4;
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

  private drawWaterDeckSurface(ctx: CanvasRenderingContext2D, _t: TableThemePalette): void {
    const time = performance.now() * 0.0014;
    ctx.save();
    ctx.beginPath();
    ctx.rect(20, 184, 286, 650);
    ctx.clip();

    // Subtle animated SIEM radar sweep rings around center Data Sink (161,466)
    ctx.strokeStyle = '#3EC4D4';
    ctx.lineWidth = 1.2;
    for (let ring = 0; ring < 2; ring++) {
      const prog = (time * 0.25 + ring * 0.5) % 1;
      const rad = 60 + prog * 48;
      ctx.globalAlpha = (1 - prog) * 0.26;
      ctx.beginPath();
      ctx.arc(161, 466, rad, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  private drawTableSeaweedAndShells(ctx: CanvasRenderingContext2D, _t: TableThemePalette): void {
    // Subtle pulsing PCB circuit nodes along deck edges (replaces organic floor props)
    const now = performance.now();
    const nodes: readonly [number, number][] = [
      [36, 256],
      [44, 424],
      [114, 548],
      [136, 368],
      [268, 258],
      [282, 286],
      [270, 316],
      [276, 514],
      [250, 584],
    ];
    ctx.save();
    for (let i = 0; i < nodes.length; i++) {
      const [nx, ny] = nodes[i];
      const pulse = 0.35 + 0.55 * (0.5 + 0.5 * Math.sin(now * 0.003 + i * 1.1));
      ctx.fillStyle = i % 3 === 0 ? '#FFE066' : '#3EC4D4';
      ctx.globalAlpha = pulse;
      ctx.fillRect(nx - 1.5, ny - 1.5, 3, 3);
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  private drawLowerPlayfieldAtmosphere(ctx: CanvasRenderingContext2D, _t: TableThemePalette): void {
    const time = performance.now() * 0.001;
    ctx.save();
    ctx.beginPath();
    ctx.rect(12, 594, 300, 276);
    ctx.clip();

    // Subtle vertical cyber telemetry scanlines behind EMBLEM 01
    ctx.strokeStyle = 'rgba(62, 196, 212, 0.09)';
    ctx.lineWidth = 1;
    for (let x = 36; x <= 284; x += 31) {
      ctx.beginPath();
      ctx.moveTo(x, 600);
      ctx.lineTo(x, 820);
      ctx.stroke();
    }

    // Subtle drifting data motes flanking flippers
    const specs = [
      { x: 24, baseY: 752, span: 42, speed: 18, phase: 0.0 },
      { x: 296, baseY: 752, span: 42, speed: 19, phase: 1.4 },
      { x: 96, baseY: 774, span: 34, speed: 15, phase: 2.1 },
      { x: 224, baseY: 774, span: 34, speed: 16, phase: 3.3 },
    ];
    for (const b of specs) {
      const prog = (time * (b.speed / b.span) + b.phase * 0.27) % 1;
      const by = b.baseY - prog * b.span;
      const alpha = Math.sin(prog * Math.PI) * 0.5;
      if (alpha <= 0.04) continue;
      ctx.globalAlpha = alpha;
      ctx.fillStyle = '#3EC4D4';
      ctx.fillRect(Math.round(b.x), Math.round(by), 2, 2);
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  private drawLowerApronReefForeground(ctx: CanvasRenderingContext2D, t: TableThemePalette): void {
    // Hybrid Nano Banana lower cyber-apron foreground overlay (alpha-masked outside apron polygons)
    const hasApron = drawTable1ApronOverlay(ctx, WORLD_WIDTH, WORLD_HEIGHT);
    const now = performance.now();
    const pulse = Math.floor(now / 360) % 2 === 0;

    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    if (!hasApron) {
      // Clean procedural cyber-armor fallback when overlay PNG is not yet decoded
      ctx.fillStyle = '#0E2238';
      ctx.beginPath();
      ctx.moveTo(0, 794);
      ctx.lineTo(12, 794);
      ctx.lineTo(118, 856);
      ctx.lineTo(118, 880);
      ctx.lineTo(0, 880);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(310, 794);
      ctx.lineTo(320, 794);
      ctx.lineTo(320, 880);
      ctx.lineTo(204, 880);
      ctx.lineTo(204, 856);
      ctx.closePath();
      ctx.fill();
    }

    // Crisp beveled LED trim strips hugging both lower diagonal apron edges
    ctx.strokeStyle = t.outline;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(12, 794);
    ctx.lineTo(118, 856);
    ctx.moveTo(310, 794);
    ctx.lineTo(204, 856);
    ctx.stroke();

    ctx.strokeStyle = pulse ? '#3EC4D4' : '#FFE066';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(14, 795.5);
    ctx.lineTo(116, 855);
    ctx.moveTo(308, 795.5);
    ctx.lineTo(206, 855);
    ctx.stroke();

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
      // === SPINNING SIEM RADAR / DATA-SINK VORTEX ===
      ctx.strokeStyle = pulse ? PALETTE.WHITE : '#3EC4D4';
      ctx.lineWidth = wp.phase === 'ACTIVE' ? 2.4 : 3.4;
      ctx.globalAlpha = wp.phase === 'ACTIVE' ? 0.88 : 1;
      ctx.beginPath();
      ctx.arc(cx, cy, r + 4, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;

      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.clip();

      // Deep SOC cyber-navy radar core backdrop
      ctx.fillStyle = wp.flashMs > 0 ? '#184A6A' : '#091A2E';
      ctx.globalAlpha = wp.phase === 'ACTIVE' ? 0.88 : 0.96;
      ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
      ctx.globalAlpha = 1;

      // Crosshair tactical radar grid lines
      ctx.strokeStyle = 'rgba(62, 196, 212, 0.25)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(cx - r, cy);
      ctx.lineTo(cx + r, cy);
      ctx.moveTo(cx, cy - r);
      ctx.lineTo(cx, cy + r);
      ctx.stroke();

      // Concentric SIEM radar rings
      for (const ringR of [48, 36, 24, 14]) {
        const wobble = Math.sin(wp.spinPhase * 2 + ringR * 0.1) * 1.1;
        ctx.strokeStyle = ringR === 14 ? '#FF4D5E' : '#1E5B78';
        ctx.lineWidth = ringR === 36 ? 1.6 : 1.1;
        ctx.beginPath();
        ctx.arc(cx, cy, ringR + wobble, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Rotating SIEM radar sweep wedge
      const sweepAng = wp.spinPhase * 1.2;
      ctx.fillStyle = 'rgba(62, 196, 212, 0.26)';
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, r, sweepAng - 0.65, sweepAng);
      ctx.closePath();
      ctx.fill();

      // 4 Spinning Digital Data-Sink Arcs pulling inward
      for (let arm = 0; arm < 4; arm++) {
        const baseAng = wp.spinPhase + (arm * Math.PI) / 2;
        const isMain = arm % 2 === 0;
        ctx.strokeStyle = isMain ? '#3EC4D4' : '#FFE066';
        ctx.lineWidth = isMain ? 3.2 : 2.0;
        ctx.setLineDash(isMain ? [7, 4] : [4, 6]);
        ctx.beginPath();
        for (let step = 0; step <= 20; step++) {
          const f = step / 20;
          const rad = 8 + f * (r - 8);
          const ang = baseAng - f * 2.4;
          const px = cx + Math.cos(ang) * rad;
          const py = cy + Math.sin(ang) * rad;
          if (step === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
      }
      ctx.setLineDash([]);

      // Orbiting cyan/gold telemetry data-packet squares spiraling into the data sink
      for (let b = 0; b < 6; b++) {
        const phase = ((wp.spinPhase * 0.45 + b / 6) % 1 + 1) % 1;
        const rad = (1 - phase) * (r - 10) + 8;
        const ang = wp.spinPhase * 1.4 + b * 1.05 - phase * 2.3;
        ctx.fillStyle = b % 2 === 0 ? '#3EC4D4' : '#FFE066';
        ctx.globalAlpha = 0.85 * (1 - phase * 0.35);
        const s = b % 2 === 0 ? 3 : 2.5;
        ctx.fillRect(cx + Math.cos(ang) * rad - s * 0.5, cy + Math.sin(ang) * rad - s * 0.5, s, s);
      }
      ctx.globalAlpha = 1;

      // Dark center sink aperture with crimson threat ring
      ctx.fillStyle = '#030A14';
      ctx.beginPath();
      ctx.arc(cx, cy, 11.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = pulse ? '#FFE066' : '#3EC4D4';
      ctx.lineWidth = 1.6;
      ctx.stroke();

      // Render shrinking/spiraling ball plunging into (or ejecting from) the data sink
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

      // EMP shockwave ring when spitting the ball back out
      if (wp.phase === 'SPITTING') {
        const burstProg = Math.min(1, wp.timerMs / 240);
        ctx.strokeStyle = '#3EC4D4';
        ctx.lineWidth = 3.5 * (1 - burstProg * 0.5);
        ctx.globalAlpha = 1 - burstProg * 0.5;
        ctx.beginPath();
        ctx.arc(cx, cy, 12 + burstProg * 42, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }

      ctx.restore();

      // Crisp inviting "DATA SINK" label while ACTIVE
      if (wp.phase === 'ACTIVE') {
        drawPixelText(
          ctx,
          pulse ? 'ROULETTE' : 'DATA SINK',
          cx,
          cy - 34,
          pulse ? PALETTE.WHITE : '#3EC4D4',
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
      // Sleek fiber-optic sensor channel halo uniting the 4 arch-hugging rollover pads
      ctx.save();
      ctx.strokeStyle = '#0E2238';
      ctx.lineWidth = 26;
      ctx.lineCap = 'round';
      ctx.globalAlpha = 0.78;
      ctx.beginPath();
      ctx.arc(180, 180, 116, (233 * Math.PI) / 180, (295 * Math.PI) / 180);
      ctx.stroke();

      ctx.strokeStyle = allLit ? '#FFE066' : '#3EC4D4';
      ctx.lineWidth = 1.4;
      ctx.globalAlpha = allLit ? 0.85 : 0.45;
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
        // Fiber Sensor Pad recessed octagonal socket
        ctx.fillStyle = '#081422';
        ctx.beginPath();
        ctx.arc(lx, ly + 1, 11.2, 0, Math.PI * 2);
        ctx.fill();

        const rimColor =
          lane.flashMs > 0
            ? t.white
            : lane.lit
              ? allLit && waveBoost > 0.35
                ? '#FFE066'
                : '#3EC4D4'
              : '#1D3E5E';
        ctx.fillStyle = '#0A1829';
        ctx.beginPath();
        ctx.arc(lx, ly, 10.2, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = rimColor;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(lx, ly, 9.2, 0, Math.PI * 2);
        ctx.stroke();

        let fill: string = '#0E2238';
        let innerRing: string = '#1D4463';
        let textColor: string = '#5F8AA8';

        if (lane.flashMs > 0) {
          fill = t.white;
          innerRing = '#3EC4D4';
          textColor = '#0A1829';
        } else if (lane.lit) {
          fill = allLit ? (waveBoost > 0.45 ? '#FFE066' : activeTheme.topColor) : '#1D6B82';
          innerRing = t.white;
          textColor = allLit && waveBoost > 0.45 ? '#0A1829' : t.white;
        }

        ctx.fillStyle = fill;
        ctx.beginPath();
        ctx.arc(lx, ly, 8.2, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = innerRing;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(lx, ly, 6.8, 0, Math.PI * 2);
        ctx.stroke();

        // Corner LED notch pips when lit
        if (lane.lit && lane.flashMs === 0) {
          ctx.fillStyle = allLit ? '#FFE066' : '#3EC4D4';
          ctx.fillRect(lx - 1, ly - 9.8, 2, 2);
          ctx.fillRect(lx - 1, ly + 7.8, 2, 2);
        }

        // Crisp upright pixel letter
        drawPixelText(ctx, lane.label, lx, ly - 2, textColor, 1, 'center');

        // Expanding cyan telemetry pulse ring when triggered
        if (lane.rippleMs && lane.rippleMs > 0) {
          const maxMs = allLit ? 560 : 420;
          const prog = 1 - Math.min(1, lane.rippleMs / maxMs);
          const ripR = 9 + prog * 13;
          ctx.strokeStyle = prog < 0.35 ? t.white : '#3EC4D4';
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
        // Armored Cyber-Fin Divider Posts along the top rollover arc
        ctx.save();
        ctx.translate(post.topX + 1.5, post.topY + 2.5);
        ctx.rotate(post.angleRad);
        ctx.fillStyle = 'rgba(4, 10, 20, 0.52)';
        traceTeardrop(0.6);
        ctx.fill();
        ctx.restore();

        ctx.save();
        ctx.translate(post.topX, post.topY);
        ctx.rotate(post.angleRad);

        // Dark gunmetal outer housing
        ctx.fillStyle = '#071220';
        traceTeardrop(1.2);
        ctx.fill();

        // Steel-slate armored divider fin
        const finBase = post.index % 2 === 0 ? '#1F3A56' : '#284B6E';
        const finGlow = allLit && Math.floor(now / 120) % 2 === 0 ? '#FFE066' : '#3EC4D4';
        ctx.fillStyle = finBase;
        traceTeardrop(0);
        ctx.fill();

        // Glowing cyan/gold LED spine strip
        ctx.strokeStyle = finGlow;
        ctx.lineWidth = 1.4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(2.5, 0);
        ctx.lineTo(len - 2.5, 0);
        ctx.stroke();

        // Brushed steel rivets
        ctx.fillStyle = '#7FB6D4';
        ctx.fillRect(Math.round(len * 0.25), -1, 1.5, 1.5);
        ctx.fillRect(Math.round(len * 0.65), -1, 1.5, 1.5);

        // Tip beacon node
        ctx.fillStyle = allLit ? '#FFE066' : '#3EC4D4';
        ctx.beginPath();
        ctx.arc(0.5, 0, 1.5, 0, Math.PI * 2);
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

    // Icon + label beneath meter (Lightning signal pulse + CHARGE)
    const labelY = my + mh + 6;
    const iconX = cx - 22;
    ctx.fillStyle = isFull ? (pulse ? t.white : '#FFE066') : '#3EC4D4';
    ctx.beginPath();
    ctx.moveTo(iconX + 1, labelY - 2);
    ctx.lineTo(iconX - 3, labelY + 3);
    ctx.lineTo(iconX, labelY + 3);
    ctx.lineTo(iconX - 1, labelY + 7);
    ctx.lineTo(iconX + 3, labelY + 2);
    ctx.lineTo(iconX, labelY + 2);
    ctx.closePath();
    ctx.fill();

    drawPixelText(
      ctx,
      isFull ? 'MAX CHG' : 'CHARGE',
      cx + 5,
      labelY,
      isFull ? '#FFE066' : '#3EC4D4',
      1,
      'center',
    );
    void isWater;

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
        const px = Math.round(kb.x);
        const py = Math.round(cy + 2);

        // Recessed armored capacitor turret bay
        ctx.save();
        ctx.fillStyle = '#0A192B';
        ctx.strokeStyle = armed || firing ? '#FFE066' : '#3EC4D4';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.roundRect(kb.x - 12, cy - 16, 24, 30, 4);
        ctx.fill();
        ctx.stroke();

        // Vertical charge level bar strip along outer edge
        const barH = Math.round(22 * (armed ? 1 : chargeFrac));
        ctx.fillStyle = '#0E2238';
        ctx.fillRect(kb.side === 'left' ? kb.x - 10 : kb.x + 8, cy - 12, 2, 22);
        if (barH > 0) {
          ctx.fillStyle = armed || firing ? '#FFE066' : '#3EC4D4';
          ctx.fillRect(kb.side === 'left' ? kb.x - 10 : kb.x + 8, cy + 10 - barH, 2, barH);
        }
        ctx.restore();

        // High-energy EMP Rail-Coil Beam shooting straight up outlane when firing
        if (firing) {
          const f = kb.flashMs / 340;
          ctx.save();
          ctx.fillStyle = '#3EC4D4';
          ctx.globalAlpha = 0.72 * f + 0.16;
          ctx.fillRect(kb.x - 6, cy - 58, 12, 56);
          ctx.fillStyle = PALETTE.WHITE;
          ctx.globalAlpha = 0.92;
          ctx.fillRect(kb.x - 2, cy - 62, 4, 60);

          // Twin electromagnetic wave rings rising along beam
          ctx.strokeStyle = '#FFE066';
          ctx.lineWidth = 1.6;
          for (let rIdx = 0; rIdx < 3; rIdx++) {
            const ry = cy - 10 - rIdx * 18 - (1 - f) * 10;
            ctx.beginPath();
            ctx.ellipse(kb.x, ry, 7 + rIdx * 1.5, 2.5, 0, 0, Math.PI * 2);
            ctx.stroke();
          }
          ctx.restore();
        }

        // Capacitor Overcharge upgrade ring (Lv1 -> Lv2 at 100%)
        if (evolving) {
          const ef = 1 - kb.upgradeFlashMs / 520;
          ctx.save();
          ctx.strokeStyle = ef < 0.5 ? '#FFE066' : '#3EC4D4';
          ctx.globalAlpha = (1 - ef) * 0.92;
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.arc(px, py - 2, 7 + ef * 16, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }

        // Static electric arc barrier across outlane when armed
        if (armed || firing) {
          const arcPhase = tick + (kb.side === 'right' ? 3 : 0);
          ctx.strokeStyle = firing ? PALETTE.WHITE : '#FFE066';
          ctx.lineWidth = firing ? 2.2 : 1.3;
          ctx.beginPath();
          ctx.moveTo(leftX + 2, cy - 9);
          for (let s = 1; s < 4; s++) {
            const frac = s / 4;
            const ax = leftX + 2 + (rightX - leftX - 4) * frac;
            const ay = cy - 9 + (((arcPhase * 7 + s * 11) % 7) - 3) * (firing ? 2.0 : 1.0);
            ctx.lineTo(ax, ay);
          }
          ctx.lineTo(rightX - 2, cy - 9);
          ctx.stroke();
        }

        // === Capacitor Turret Housing (Lv1 Charge Coil / Lv2 Overcharged Rail-Coil) ===
        ctx.fillStyle = '#071220';
        ctx.fillRect(px - 7, py - 1, 14, 10);
        ctx.fillStyle = '#1D334D';
        ctx.fillRect(px - 6, py, 12, 8);
        ctx.strokeStyle = '#3EC4D4';
        ctx.lineWidth = 0.9;
        ctx.strokeRect(px - 6, py, 12, 8);

        // Twin railgun prongs pointing straight up the outlane
        const prongColor = armed || firing ? '#FFE066' : '#5F8AA8';
        ctx.fillStyle = '#071220';
        ctx.fillRect(px - 6, py - 10, 4, 10);
        ctx.fillRect(px + 2, py - 10, 4, 10);
        ctx.fillStyle = armed ? '#324E6E' : '#243C57';
        ctx.fillRect(px - 5, py - 9, 2.5, 9);
        ctx.fillRect(px + 2.5, py - 9, 2.5, 9);
        ctx.fillStyle = prongColor;
        ctx.fillRect(px - 5, py - 9, 2.5, armed ? 3 : 1.5);
        ctx.fillRect(px + 2.5, py - 9, 2.5, armed ? 3 : 1.5);

        // Glowing central plasma capacitor core
        const orbPulse = 0.5 + 0.5 * Math.sin(now * (armed ? 0.018 : 0.008));
        ctx.fillStyle = armed || firing ? '#FFE066' : '#3EC4D4';
        ctx.globalAlpha = armed ? 0.55 + orbPulse * 0.4 : 0.25 + chargeFrac * 0.55;
        ctx.beginPath();
        ctx.arc(px, py - 4, armed ? 4.4 + orbPulse * 1.2 : 2.6 + chargeFrac * 1.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.fillStyle = firing ? PALETTE.WHITE : armed ? '#FFF5B0' : '#8CF2FF';
        ctx.beginPath();
        ctx.arc(px, py - 4, armed ? 2.2 : 1.6, 0, Math.PI * 2);
        ctx.fill();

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
    _t: TableThemePalette,
  ): void {
    if (!state.bubbles.length) return;
    ctx.save();
    for (let i = 0; i < state.bubbles.length; i++) {
      const b = state.bubbles[i];
      const alpha = Math.max(0, Math.min(0.62, (b.lifeMs / b.maxLifeMs) * 0.65));
      const sz = Math.max(1.5, Math.round(b.radius * 1.15));
      ctx.globalAlpha = alpha;
      ctx.fillStyle = i % 4 === 0 ? '#FFE066' : '#3EC4D4';
      ctx.fillRect(Math.round(b.x), Math.round(b.y), sz, sz);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(Math.round(b.x), Math.round(b.y), 1, 1);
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
    const gateLen = Math.hypot(latchX - hingeX, latchY - hingeY);
    const closedAngle = Math.atan2(latchY - hingeY, latchX - hingeX);

    const g = engine.plungerGate;
    const easedOpen = g.openProgress * g.openProgress * (3 - 2 * g.openProgress);
    const openOffsetRad = -1.06 * easedOpen;
    const recoilNorm = g.snapRecoilMs / 220;
    const recoilOsc = recoilNorm > 0 ? Math.sin(recoilNorm * Math.PI * 3.5) * 0.14 * recoilNorm : 0;
    const currentAngle = closedAngle + openOffsetRad + recoilOsc;
    const isFlash = g.flashMs > 0;
    const isClosedEnough = g.openProgress < 0.28;

    ctx.save();

    // 1. Armored magnetic latch socket at outer rim (345, 148)
    ctx.fillStyle = '#1D334D';
    ctx.strokeStyle = t.outline;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.arc(latchX, latchY, 3.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = isClosedEnough ? '#FF4D5E' : '#3EC4D4';
    ctx.beginPath();
    ctx.arc(latchX, latchY, 1.6, 0, Math.PI * 2);
    ctx.fill();

    // 2. Open-chute clearance telemetry guide dashes
    if (g.openProgress > 0.35) {
      ctx.save();
      ctx.globalAlpha = 0.28 * g.openProgress;
      ctx.strokeStyle = '#3EC4D4';
      ctx.lineWidth = 1.2;
      ctx.setLineDash([3, 4]);
      ctx.beginPath();
      ctx.moveTo(hingeX, hingeY);
      ctx.lineTo(latchX, latchY);
      ctx.stroke();
      ctx.restore();
    }

    // 3. Armored Firewall Airlock Flap pivoting around the steel hinge pin
    ctx.save();
    ctx.translate(hingeX, hingeY);
    ctx.rotate(currentAngle);

    ctx.save();
    ctx.translate(1.5, 2.5);
    ctx.fillStyle = 'rgba(4, 10, 20, 0.42)';
    ctx.beginPath();
    ctx.roundRect(1, -5, gateLen - 2, 10, 2.5);
    ctx.fill();
    ctx.restore();

    // Main beveled gunmetal airlock gate blade
    ctx.fillStyle = isFlash ? PALETTE.WHITE : '#1F3652';
    ctx.strokeStyle = t.outline;
    ctx.lineWidth = 1.35;
    ctx.beginPath();
    ctx.roundRect(1, -4.6, gateLen - 2, 9.2, 2.5);
    ctx.fill();
    ctx.stroke();

    // Top armored bevel strip
    ctx.fillStyle = isFlash ? '#E8FCFF' : '#34587D';
    ctx.fillRect(3, -3.4, gateLen - 6, 2.2);

    // Hazard diagonal stripe segments
    ctx.fillStyle = isClosedEnough ? '#FF4D5E' : '#3EC4D4';
    for (let sx = 9; sx < gateLen - 10; sx += 11) {
      ctx.fillRect(sx, -1.0, 5.5, 3.0);
    }

    // Twin Firewall Status LEDs (crimson when locked shut, cyan when open)
    const ledCol = isClosedEnough ? (isFlash ? '#FFE066' : '#FF4D5E') : '#3EC4D4';
    ctx.fillStyle = '#071220';
    ctx.fillRect(gateLen * 0.5 - 7, -1.8, 14, 3.6);
    ctx.fillStyle = ledCol;
    ctx.fillRect(gateLen * 0.5 - 5.5, -0.9, 4, 1.8);
    ctx.fillRect(gateLen * 0.5 + 1.5, -0.9, 4, 1.8);

    ctx.restore();

    // 4. Riveted steel hinge collar at (315, 194)
    ctx.fillStyle = '#2B4A6E';
    ctx.strokeStyle = t.outline;
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.arc(hingeX, hingeY, 4.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = isClosedEnough ? '#FFE066' : '#3EC4D4';
    ctx.beginPath();
    ctx.arc(hingeX, hingeY, 1.8, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  private drawItemShopBuilding(
    ctx: CanvasRenderingContext2D,
    engine: Table1Engine,
    state: GameState,
    t: TableThemePalette,
  ): void {
    // Tactical SOC Armory / Fly-Away Kit Vault in the upper-right bay
    const cx = engine.itemShop.x;
    const cy = engine.itemShop.y;
    const open = state.itemShopOpen || state.phase === 'ITEM_SHOP';
    const openAmt = engine.itemShop.chestOpenProgress;
    const flash = engine.itemShop.flashMs > 0;
    const now = performance.now();
    const pulse = Math.floor(now / 180) % 2 === 0;
    const dishSweep = Math.sin(now * 0.0024) * 0.35;

    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    const recoilTilt =
      engine.itemShop.recoilMs > 0
        ? Math.sin((engine.itemShop.recoilMs / 260) * Math.PI * 2) * 0.055
        : 0;
    ctx.translate(cx, cy);
    ctx.rotate(recoilTilt);
    ctx.scale(1.24, 1.24);
    ctx.translate(-cx, -cy);

    // 1. Grounded armored bunker shadow
    ctx.fillStyle = 'rgba(4, 12, 22, 0.72)';
    ctx.beginPath();
    ctx.roundRect(cx - 31, cy + 16, 62, 13, 4);
    ctx.fill();

    // 2. Comms Mast, Blinking Red Telemetry Beacon & Sweeping Radar Dish on roof
    ctx.save();
    ctx.translate(cx + 12, cy - 17);
    ctx.strokeStyle = t.outline;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, 4);
    ctx.lineTo(0, -24);
    ctx.stroke();
    ctx.strokeStyle = '#3B5C7D';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Crossbar
    ctx.strokeStyle = '#294461';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-7, -15);
    ctx.lineTo(7, -15);
    ctx.stroke();

    // Blinking apex telemetry beacon
    const beaconOn = Math.floor(now / 420) % 2 === 0;
    ctx.fillStyle = open ? (pulse ? '#FFE066' : '#3EC4D4') : beaconOn ? '#FF4D5E' : '#5E1B24';
    ctx.beginPath();
    ctx.arc(0, -25, 2.6, 0, Math.PI * 2);
    ctx.fill();
    if (beaconOn || open) {
      ctx.globalAlpha = 0.35;
      ctx.beginPath();
      ctx.arc(0, -25, 5.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    // Sweeping parabolic radar dish mounted left of mast
    ctx.save();
    ctx.translate(-14, -3);
    ctx.rotate(-0.45 + dishSweep);
    ctx.fillStyle = '#243C57';
    ctx.strokeStyle = t.outline;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(0, 0, 8, Math.PI * 0.15, Math.PI * 0.95);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#3EC4D4';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-2, -6);
    ctx.stroke();
    ctx.fillStyle = open ? '#FFE066' : '#3EC4D4';
    ctx.fillRect(-3, -7, 2, 2);
    ctx.restore();
    ctx.restore();

    // 3. Armored Dark-Navy Server Bunker Chassis
    ctx.fillStyle = flash ? PALETTE.WHITE : '#12263D';
    ctx.strokeStyle = t.outline;
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    ctx.roundRect(cx - 29, cy - 17, 58, 40, 4);
    ctx.fill();
    ctx.stroke();

    // Beveled roof deck plating
    ctx.fillStyle = '#1E3C5C';
    ctx.fillRect(cx - 27, cy - 15, 54, 7);
    ctx.fillStyle = open ? '#FFE066' : '#3EC4D4';
    ctx.fillRect(cx - 27, cy - 15, 54, 1.5);

    // Side vertical server rack vents with blinking LEDs
    for (const side of [-1, 1]) {
      const rx = cx + side * 22;
      ctx.fillStyle = '#091626';
      ctx.fillRect(rx - 4, cy - 6, 8, 18);
      for (let row = 0; row < 4; row++) {
        const lit = (Math.floor(now / 260) + row + (side > 0 ? 1 : 0)) % 3 === 0;
        ctx.fillStyle = lit ? (open ? '#FFE066' : '#3EC4D4') : '#1E465E';
        ctx.fillRect(rx - 2.5, cy - 4 + row * 4, 2, 2);
        ctx.fillStyle = row === 0 && !open ? '#FF4D5E' : '#1E465E';
        ctx.fillRect(rx + 0.5, cy - 4 + row * 4, 2, 2);
      }
    }

    // Crisp ARMORY bezel nameplate
    ctx.fillStyle = '#091626';
    ctx.fillRect(cx - 22, cy + 12, 44, 9);
    ctx.strokeStyle = open ? (pulse ? '#FFE066' : '#3EC4D4') : '#294A6B';
    ctx.lineWidth = 1;
    ctx.strokeRect(cx - 22, cy + 12, 44, 9);
    drawPixelText(
      ctx,
      'ARMORY',
      cx,
      cy + 14.5,
      flash ? '#0A1829' : open ? (pulse ? PALETTE.WHITE : '#FFE066') : '#89BDD9',
      1,
      'center',
      t.outline,
    );

    // 4. Sliding Hydraulic Blast-Bay Hatch (chestOpenProgress 0 -> 1)
    const bayX = cx - 15;
    const bayY = cy - 7;
    const bw = 30;
    const bh = 16;

    // Dark recessed vault interior
    ctx.fillStyle = '#060F1A';
    ctx.fillRect(bayX, bayY, bw, bh);

    // Glowing Fly-Away Kit / Toolset gear modules inside when open
    if (openAmt > 0.08) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, openAmt * 1.15);
      // Radial vault glow
      ctx.fillStyle = 'rgba(62, 196, 212, 0.28)';
      ctx.fillRect(bayX + 1, bayY + 1, bw - 2, bh - 2);
      // Toolset Pelican case modules inside
      ctx.fillStyle = '#FFE066';
      ctx.fillRect(bayX + 4, bayY + 6, 8, 7);
      ctx.fillStyle = '#3EC4D4';
      ctx.fillRect(bayX + 14, bayY + 5, 11, 8);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(bayX + 6, bayY + 7, 4, 2);
      ctx.fillRect(bayX + 16, bayY + 6, 5, 2);
      ctx.restore();
    }

    // Twin sliding blast doors retracting left & right
    const doorW = Math.max(0, (bw * 0.5) * (1 - openAmt * 0.88));
    if (doorW > 0.6) {
      ctx.fillStyle = flash ? PALETTE.WHITE : '#274666';
      ctx.strokeStyle = t.outline;
      ctx.lineWidth = 1.1;
      // Left sliding door
      ctx.fillRect(bayX, bayY, doorW, bh);
      ctx.strokeRect(bayX, bayY, doorW, bh);
      // Right sliding door
      ctx.fillRect(bayX + bw - doorW, bayY, doorW, bh);
      ctx.strokeRect(bayX + bw - doorW, bayY, doorW, bh);
      // Hazard center seal stripes
      ctx.fillStyle = open ? '#3EC4D4' : '#FFE066';
      if (doorW > 3) {
        ctx.fillRect(bayX + doorW - 2.2, bayY + 2, 1.8, bh - 4);
        ctx.fillRect(bayX + bw - doorW + 0.4, bayY + 2, 1.8, bh - 4);
      }
    }

    // Outer hatch frame
    ctx.strokeStyle = open ? (pulse ? '#FFFFFF' : '#FFE066') : '#3EC4D4';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(bayX, bayY, bw, bh);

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
    const portX = pm.x - 16;
    const portY = pm.y + 14;
    const aimAngle = Math.atan2(7.4, -1.25);
    const slide = pm.cannonExtend * 17 - pm.cannonRecoil * 6.5;

    ctx.save();
    ctx.translate(portX, portY);
    ctx.rotate(aimAngle);

    // Armored emitter mount socket
    ctx.fillStyle = '#071220';
    ctx.beginPath();
    ctx.arc(0, 0, 6.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#3EC4D4';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Retractable Electromagnetic Railgun Launcher
    if (pm.cannonExtend > 0.01) {
      ctx.save();
      ctx.translate(slide, 0);

      // Core plasma capacitor rail spine
      ctx.fillStyle = '#153352';
      ctx.fillRect(-10, -2.5, 21, 5);
      ctx.fillStyle = pm.cannonPhase === 'AIMING' ? '#FFE066' : '#3EC4D4';
      ctx.fillRect(-8, -1.2, 19, 2.4);

      // Twin parallel dark-steel magnetic rails
      ctx.fillStyle = '#243C57';
      ctx.strokeStyle = t.outline;
      ctx.lineWidth = 1.2;
      ctx.fillRect(-12, -5.8, 24, 3.4);
      ctx.strokeRect(-12, -5.8, 24, 3.4);
      ctx.fillRect(-12, 2.4, 24, 3.4);
      ctx.strokeRect(-12, 2.4, 24, 3.4);

      // Coil rings
      ctx.fillStyle = '#3EC4D4';
      ctx.fillRect(-6, -5.4, 2.2, 10.8);
      ctx.fillRect(2, -5.4, 2.2, 10.8);
      ctx.fillRect(9.5, -5.8, 2.2, 11.6);

      // Charging electric arc spanning rails during AIMING
      if (pm.cannonPhase === 'AIMING') {
        const spark = 0.5 + 0.5 * Math.sin(now * 0.055);
        ctx.strokeStyle = spark > 0.5 ? '#FFFFFF' : '#3EC4D4';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(-4, -2.5);
        ctx.lineTo(1, 2.0 * (spark > 0.5 ? 1 : -1));
        ctx.lineTo(6, -1.8 * (spark > 0.5 ? -1 : 1));
        ctx.lineTo(12, 0);
        ctx.stroke();
      }

      ctx.restore();
    }

    // Expanding EMP plasma muzzle flash & electromagnetic rings
    if (pm.cannonMuzzleFlashMs > 0) {
      const f = pm.cannonMuzzleFlashMs / 280;
      const muzzleX = slide + 13;

      ctx.save();
      ctx.strokeStyle = '#3EC4D4';
      ctx.globalAlpha = f * 0.85;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.ellipse(muzzleX + (1 - f) * 12, 0, 4 + (1 - f) * 7, 6 + (1 - f) * 13, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = '#FFE066';
      ctx.globalAlpha = f * 0.65;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(muzzleX + (1 - f) * 6, 0, 3 + (1 - f) * 4, 4 + (1 - f) * 9, 0, 0, Math.PI * 2);
      ctx.stroke();

      // Core plasma flash
      ctx.globalAlpha = Math.min(1, f * 1.25);
      ctx.fillStyle = '#3EC4D4';
      ctx.beginPath();
      ctx.arc(muzzleX + 2, 0, 6 * f + 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(muzzleX + 2, 0, 3.5 * f + 1, 0, Math.PI * 2);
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

    // Two fiber-optic data conduits replace ramp spans:
    // - Ascent Conduit (SIEM Alert Node): indices 1..3 ((204,284) -> (208,224) -> (204,162))
    // - Descent Conduit (Malware Dropper Node + Cyber Worm): indices 9..11 ((76,382) -> (70,476) -> (62,568))
    const ascStart = 1;
    const ascEnd = 3;
    const descStart = 9;
    const descEnd = 11;

    // Subtle recessed glowing conduit track bed for open wire sections
    if (isWater) {
      ctx.save();
      ctx.strokeStyle = '#3EC4D4';
      ctx.globalAlpha = 0.14;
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

    // Draw all three Fiber-Optic Data Conduits' back walls & flowing data packets behind the ball
    const branchActive = engine.isBallInItemShopBranchTube() || state.itemShopOpen;
    this.drawJetTubeBackForSpan(ctx, path, ascStart, engine.isBallInAscentJetTube(), t, 1.0);
    // Compact slim Fiber Conduit Branch leading into the Tactical SOC Armory Vault
    this.drawJetTubeBackForSpan(ctx, engine.itemShopBranchPath, 0, branchActive, t, 0.56);
    // Back coils of the Cyber Worm wrapping BEHIND the Descent Fiber Conduit!
    this.drawMiniBossATubeWrap(ctx, engine, t, 'back');
    this.drawJetTubeBackForSpan(ctx, path, descStart, engine.isBallInJetTube(), t, 1.0);

    // Animated Y-junction routing diverter vane inside the upper Ascent Conduit (pivots right toward Armory when open!)
    if (engine.itemShopBranchPath.length >= 3) {
      const open = state.itemShopOpen;
      const pulse = Math.floor(performance.now() / 160) % 2 === 0;
      const j = engine.itemShopBranchPath[0];
      ctx.save();
      ctx.translate(j.x, j.y);
      ctx.rotate(open ? -0.62 : -1.52);
      ctx.fillStyle = t.outline;
      ctx.fillRect(-2, -3.5, 16, 7);
      ctx.fillStyle = open ? (pulse ? PALETTE.WHITE : '#FFE066') : '#3EC4D4';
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
    // Repurposed as a braided cyber patch-cable / conduit clamp strap
    ctx.save();
    ctx.translate(baseX, baseY);
    ctx.rotate(angleRad + sway * 0.25);

    const w = Math.max(2, width * 0.6);
    const l = Math.max(6, length * 0.85);
    ctx.strokeStyle = outlineColor;
    ctx.lineWidth = w + 1.8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(l * 0.5, -w * 0.7, l, 0);
    ctx.stroke();

    ctx.strokeStyle = fillColor === '#174B3A' ? '#1B3652' : '#244A6E';
    ctx.lineWidth = w;
    ctx.stroke();

    // Glowing fiber-optic core thread along strap
    ctx.strokeStyle = veinColor === '#2B7A5B' ? '#2A8AA6' : '#3EC4D4';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Metallic connector jack tip
    ctx.fillStyle = '#FFE066';
    ctx.fillRect(l - 2, -1.6, 2.6, 3.2);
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

    // Subtle mounting bracket struts behind main fiber-optic conduits
    if (tubeScale >= 0.8) {
      for (const frac of [0.24, 0.52, 0.78]) {
        const pt = this.sampleJetTube(path, startIdx, frac);
        ctx.fillStyle = '#0B1A2B';
        ctx.strokeStyle = t.outline;
        ctx.lineWidth = 1;
        ctx.fillRect(pt.x - 16, pt.y - 3, 32, 6);
        ctx.strokeRect(pt.x - 16, pt.y - 3, 32, 6);
        ctx.fillStyle = '#3EC4D4';
        ctx.fillRect(pt.x - 14, pt.y - 1, 2, 2);
        ctx.fillRect(pt.x + 12, pt.y - 1, 2, 2);
      }
    }

    // Outer armored dark housing & translucent fiber glass conduit back wall
    ctx.save();
    ctx.lineCap = 'butt';
    ctx.strokeStyle = '#06111F';
    ctx.lineWidth = 31 * tubeScale;
    ctx.beginPath();
    ctx.moveTo(p0.x, p0.y);
    ctx.quadraticCurveTo(p1.x, p1.y, p2.x, p2.y);
    ctx.stroke();

    // Deep cyber-navy glass conduit interior
    ctx.strokeStyle = active ? '#154D6B' : '#0D2940';
    ctx.lineWidth = 26 * tubeScale;
    ctx.beginPath();
    ctx.moveTo(p0.x, p0.y);
    ctx.quadraticCurveTo(p1.x, p1.y, p2.x, p2.y);
    ctx.stroke();

    // Inner glowing fiber core channel
    ctx.strokeStyle = active ? '#3EC4D4' : '#1E6480';
    ctx.globalAlpha = active ? 0.55 : 0.34;
    ctx.lineWidth = 16 * tubeScale;
    ctx.beginPath();
    ctx.moveTo(p0.x, p0.y);
    ctx.quadraticCurveTo(p1.x, p1.y, p2.x, p2.y);
    ctx.stroke();
    ctx.restore();
    ctx.globalAlpha = 1;

    // Animated rushing cyan/gold digital data packets flowing inside the fiber conduit
    const flowSpeed = active ? 0.0028 : 0.0012;
    const streakCount = tubeScale < 0.8 ? 3 : startIdx === 1 ? 4 : 5;
    for (let k = 0; k < streakCount; k++) {
      const f0 = ((now * flowSpeed + k / streakCount) % 0.86) + 0.04;
      const f1 = Math.min(0.96, f0 + 0.09);
      const laneOff = ((k % 3) - 1) * 5.2 * tubeScale;
      const a = this.sampleJetTube(path, startIdx, f0);
      const b = this.sampleJetTube(path, startIdx, f1);
      const pktCol = k % 3 === 0 ? '#FFE066' : active ? '#FFFFFF' : '#3EC4D4';

      ctx.strokeStyle = pktCol;
      ctx.globalAlpha = active ? 0.85 : 0.48;
      ctx.lineWidth = (active ? 2.0 : 1.3) * Math.max(0.75, tubeScale);
      ctx.beginPath();
      ctx.moveTo(a.x + a.nx * laneOff, a.y + a.ny * laneOff);
      ctx.lineTo(b.x + b.nx * laneOff, b.y + b.ny * laneOff);
      ctx.stroke();

      // Crisp rectangular data-packet pulse head
      const ps = (active ? 2.8 : 2.1) * Math.max(0.8, tubeScale);
      ctx.fillStyle = pktCol;
      ctx.fillRect(b.x + b.nx * laneOff - ps * 0.5, b.y + b.ny * laneOff - ps * 0.5, ps, ps);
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

    // Translucent fiber-glass front glaze
    ctx.save();
    ctx.lineCap = 'butt';
    ctx.strokeStyle = active ? 'rgba(62, 196, 212, 0.24)' : 'rgba(62, 196, 212, 0.14)';
    ctx.lineWidth = 24 * tubeScale;
    ctx.beginPath();
    ctx.moveTo(p0.x, p0.y);
    ctx.quadraticCurveTo(p1.x, p1.y, p2.x, p2.y);
    ctx.stroke();
    ctx.restore();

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

    drawOffsetCurve(-13.5 * tubeScale, active ? t.white : '#3EC4D4', Math.max(1.5, 2.2 * tubeScale), 0.9);
    drawOffsetCurve(13.5 * tubeScale, active ? '#FFE066' : '#1E6480', Math.max(1.5, 2.2 * tubeScale), 0.9);
    drawOffsetCurve(-7.5 * tubeScale, t.white, Math.max(1.4, 2.6 * tubeScale), active ? 0.36 : 0.2);

    // Riveted steel conduit clamp rings
    const ribs = tubeScale < 0.8 ? [0.5] : startIdx === 1 ? [0.28, 0.72] : [0.22, 0.5, 0.78];
    for (const frac of ribs) {
      const s = this.sampleJetTube(path, startIdx, frac);
      ctx.strokeStyle = active ? '#FFE066' : '#325375';
      ctx.globalAlpha = active ? 0.85 : 0.65;
      ctx.lineWidth = Math.max(1.6, 2.2 * tubeScale);
      ctx.beginPath();
      ctx.moveTo(s.x - s.nx * (13.5 * tubeScale), s.y - s.ny * (13.5 * tubeScale));
      ctx.lineTo(s.x + s.nx * (13.5 * tubeScale), s.y + s.ny * (13.5 * tubeScale));
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // Armored Steel End-Flange Collars anchoring the fiber conduit
    const drawCollar = (frac: number): void => {
      const s = this.sampleJetTube(path, startIdx, frac);
      const ang = Math.atan2(s.ny, s.nx);
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(ang);
      ctx.scale(tubeScale, tubeScale);

      ctx.fillStyle = '#071220';
      ctx.fillRect(-17.5, -5.5, 35, 11);
      ctx.fillStyle = '#1D334D';
      ctx.fillRect(-16.5, -4.5, 33, 9);
      ctx.fillStyle = active ? '#FFE066' : '#3EC4D4';
      ctx.fillRect(-15.5, -1.5, 31, 2.5);
      // Corner steel rivets
      ctx.fillStyle = '#9BC2DB';
      ctx.fillRect(-14.5, -3.5, 2, 2);
      ctx.fillRect(12.5, -3.5, 2, 2);
      ctx.fillRect(-14.5, 1.5, 2, 2);
      ctx.fillRect(12.5, 1.5, 2, 2);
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

      // Coral reef -> Braided cyber patch-cable clamp around Ascent Conduit
      const k0 = this.sampleJetTube(path, startIdx, 0.12);
      const k1 = this.sampleJetTube(path, startIdx, 0.42);
      const k2 = this.sampleJetTube(path, startIdx, 0.72);
      const k3 = this.sampleJetTube(path, startIdx, 0.9);
      ctx.strokeStyle = '#071220';
      ctx.lineWidth = 4.6;
      ctx.beginPath();
      ctx.moveTo(k0.x - 10, k0.y);
      ctx.bezierCurveTo(k1.x + 14, k1.y + 6, k2.x - 13, k2.y - 6, k3.x + 10, k3.y);
      ctx.stroke();
      ctx.strokeStyle = '#1E3C5C';
      ctx.lineWidth = 2.6;
      ctx.stroke();
      ctx.strokeStyle = '#3EC4D4';
      ctx.lineWidth = 1.0;
      ctx.stroke();

      const lowLeft = this.sampleJetTube(path, startIdx, 0.18);
      const highLeft = this.sampleJetTube(path, startIdx, 0.82);
      this.drawKelpBlade(ctx, lowLeft.x - 6, lowLeft.y, Math.PI - 0.3, 12, 4.0, sway3, '#174B3A', '#2B7A5B', t.outline);
      this.drawKelpBlade(ctx, highLeft.x - 6, highLeft.y, Math.PI + 0.25, 12, 4.0, -sway2, '#174B3A', '#2B7A5B', t.outline);

      // Node mount socket flanking SIEM Alert Overclock Node (208, 224)
      const bruxAnchor = this.sampleJetTube(path, startIdx, 0.5);
      this.drawKelpBlade(ctx, bruxAnchor.x + 5, bruxAnchor.y - 10, -0.78, 16, 4.6, sway1, '#246D50', '#48A874', t.outline);
      this.drawKelpBlade(ctx, bruxAnchor.x + 5, bruxAnchor.y + 10, 0.78, 16, 4.6, sway2, '#246D50', '#48A874', t.outline);

      // SIEM Alert Overclock Node peeking cleanly from conduit socket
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

      // 3 Overclock pip LEDs rendered below node
      const bruxPipColors = ['#3EC4D4', '#FFE066', '#FF4D5E'];
      const bruxLit = engine.frenzyTarget.phase === 'CHOMPING' ? 3 : engine.frenzyTarget.hits;
      for (let i = 0; i < 3; i++) {
        const px = bruxAnchor.x + 11 + i * 6.5;
        const py = bruxAnchor.y + 15.5;
        const lit = i < bruxLit;
        ctx.fillStyle = t.outline;
        ctx.beginPath();
        ctx.arc(px, py, 3.0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = lit ? bruxPipColors[i] : '#172C44';
        ctx.beginPath();
        ctx.arc(px, py, 2.0, 0, Math.PI * 2);
        ctx.fill();
      }

      for (const [bx, by] of [
        [bruxAnchor.x + 6, bruxAnchor.y - 10],
        [bruxAnchor.x + 6, bruxAnchor.y + 10],
      ]) {
        ctx.fillStyle = '#3EC4D4';
        ctx.strokeStyle = t.outline;
        ctx.lineWidth = 1;
        ctx.fillRect(bx - 2, by - 2, 4, 4);
        ctx.strokeRect(bx - 2, by - 2, 4, 4);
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

      // Braided patch-cable harness wrapping around the Descent Fiber Conduit
      ctx.strokeStyle = '#071220';
      ctx.lineWidth = 4.8;
      ctx.beginPath();
      const k0 = this.sampleJetTube(path, startIdx, 0.92);
      const k1 = this.sampleJetTube(path, startIdx, 0.68);
      const k2 = this.sampleJetTube(path, startIdx, 0.42);
      const k3 = this.sampleJetTube(path, startIdx, 0.16);
      ctx.moveTo(k0.x - 10, k0.y - 2);
      ctx.bezierCurveTo(k1.x + 14, k1.y + 8, k2.x - 14, k2.y + 10, k3.x + 10, k3.y - 4);
      ctx.stroke();
      ctx.strokeStyle = '#1E3C5C';
      ctx.lineWidth = 2.6;
      ctx.stroke();
      ctx.strokeStyle = '#3EC4D4';
      ctx.lineWidth = 1.0;
      ctx.stroke();

      const lowerRight = this.sampleJetTube(path, startIdx, 0.74);
      const lowerLeft = this.sampleJetTube(path, startIdx, 0.84);
      const upperLeft = this.sampleJetTube(path, startIdx, 0.14);
      this.drawKelpBlade(ctx, upperLeft.x - 7, upperLeft.y, Math.PI + 0.25, 13, 4.0, sway3, '#174B3A', '#2B7A5B', t.outline);
      this.drawKelpBlade(ctx, lowerLeft.x - 6, lowerLeft.y, Math.PI - 0.35, 13, 4.0, sway3, '#174B3A', '#2B7A5B', t.outline);
      this.drawKelpBlade(ctx, lowerRight.x + 6, lowerRight.y, 0.45, 15, 4.6, sway2, '#246D50', '#48A874', t.outline);

      // Conduit junction box around Glitchy Malware Dropper Node
      const miniTargetAAnchor = this.sampleJetTube(path, startIdx, 0.28);
      this.drawKelpBlade(ctx, miniTargetAAnchor.x + 4, miniTargetAAnchor.y - 10, -0.82, 16, 4.6, sway1, '#246D50', '#48A874', t.outline);
      this.drawKelpBlade(ctx, miniTargetAAnchor.x + 5, miniTargetAAnchor.y + 9, 0.76, 16, 4.6, sway2, '#246D50', '#48A874', t.outline);

      // Malware Dropper Node peeking out from conduit port (hides when Cyber Worm emerges)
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

      for (const [bx, by] of [
        [miniTargetAAnchor.x + 5, miniTargetAAnchor.y - 10],
        [miniTargetAAnchor.x + 6, miniTargetAAnchor.y + 9],
        [lowerRight.x + 5, lowerRight.y + 2],
      ]) {
        ctx.fillStyle = '#3EC4D4';
        ctx.strokeStyle = t.outline;
        ctx.lineWidth = 1;
        ctx.fillRect(bx - 2, by - 2, 4, 4);
        ctx.strokeRect(bx - 2, by - 2, 4, 4);
      }

      // 3 Threat progress pips above Malware Dropper Node (3/3 -> Cyber Worm!)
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
        ctx.fillStyle = lit ? (engine.miniBossA.phase !== 'IDLE' && pipPulse ? PALETTE.WHITE : '#FF4D5E') : '#122E40';
        ctx.beginPath();
        ctx.arc(px, py, 1.9, 0, Math.PI * 2);
        ctx.fill();
        if (lit) {
          ctx.fillStyle = '#FFE066';
          ctx.fillRect(px - 0.8, py - 1.1, 1.2, 1.2);
        }
      }

      // Front coils, visor head & glitch tail of the Armored Cyber Worm wrapping the Descent Conduit
      this.drawMiniBossATubeWrap(ctx, engine, t, 'front');
      ctx.restore();
    }

    // === C. SLIM ITEM_SHOP BRANCH HYDRO TUBE (Main Ramp -> Enlarged Sunken Pirate Ship) ===
    const branch = engine.itemShopBranchPath;
    if (branch.length >= 3) {
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      this.drawJetTubeGlassAndCollars(ctx, branch, 0, engine.isBallInItemShopBranchTube() || state.itemShopOpen, t, 0.56);

      // Cyber patch-cable clamp along slim Armory branch conduit
      const b0 = this.sampleJetTube(branch, 0, 0.22);
      const b1 = this.sampleJetTube(branch, 0, 0.54);
      const b2 = this.sampleJetTube(branch, 0, 0.84);
      ctx.strokeStyle = '#071220';
      ctx.lineWidth = 3.0;
      ctx.beginPath();
      ctx.moveTo(b0.x - 1, b0.y - 6);
      ctx.quadraticCurveTo(b1.x, b1.y + 7, b2.x, b2.y - 5.5);
      ctx.stroke();
      ctx.strokeStyle = '#3EC4D4';
      ctx.lineWidth = 1.4;
      ctx.stroke();

      // Glowing golden routing chevrons inside the slim branch conduit whenever Armory Vault is OPEN
      if (state.itemShopOpen) {
        const pulse = Math.floor(now / 160) % 2 === 0;
        for (const frac of [0.36, 0.68]) {
          const pt = this.sampleJetTube(branch, 0, frac);
          const ang = Math.atan2(pt.ty, pt.tx);
          ctx.save();
          ctx.translate(pt.x, pt.y);
          ctx.rotate(ang);
          ctx.strokeStyle = (frac < 0.5 ? pulse : !pulse) ? PALETTE.WHITE : '#FFE066';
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

    // Armored Cyber-Malware Worm palette (dark-slate & gunmetal chassis, cyan/crimson plating)
    const plateDark = hitFlash ? PALETTE.WHITE : '#1D2C3F';
    const plateMid = hitFlash ? '#E8FCFF' : '#324A63';
    const trimCyan = hitFlash ? PALETTE.WHITE : '#3EC4D4';
    const trimRed = hitFlash ? '#FFE066' : '#FF4D5E';
    const jointGlow = hitFlash ? '#FFE066' : (Math.floor(now / 140) % 2 === 0 ? '#3EC4D4' : '#7BF7FF');

    // Exact helical wrap sampling along Descent Conduit (indices 9..11), 2.15 turns
    const sampleCoil = (u: number): { x: number; y: number; z: number; radius: number } => {
      const targetFrac = 0.86 - u * 0.64; // 0.86 down to 0.22
      const tubeFrac = 0.28 + (targetFrac - 0.28) * prog;
      const tube = this.sampleJetTube(path, 9, tubeFrac);
      const turns = 2.15;
      const theta = -0.35 + u * Math.PI * 2 * turns;
      const wrapR = (17.5 + Math.sin(u * Math.PI) * 2.5) * (0.35 + 0.65 * prog);
      const sway = Math.sin(wave * 1.4 + u * 6.5) * 1.6 * prog;
      const headReach = Math.pow(Math.max(0, (u - 0.82) / 0.18), 1.4) * 14 * prog;
      const tailReach = Math.pow(Math.max(0, (0.16 - u) / 0.16), 1.3) * 10 * prog;
      const x = tube.x + Math.cos(theta) * wrapR + headReach + tailReach + sway;
      const y = tube.y + Math.sin(theta) * 4.2 + Math.cos(wave + u * 5) * 1.1;
      const z = Math.sin(theta) + (u > 0.86 || u < 0.14 ? 0.6 : 0);
      const taper = 0.68 + Math.sin(u * Math.PI) * 0.32;
      return { x, y, z, radius: 6.2 * taper * (0.55 + 0.45 * prog) };
    };

    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    const steps = 38;
    const pts: { x: number; y: number; z: number; radius: number }[] = [];
    for (let i = 0; i <= steps; i++) {
      pts.push(sampleCoil(i / steps));
    }

    // Draw interlocking armored worm segments sorted into 'back' and 'front' passes
    for (let i = 0; i <= steps; i++) {
      const p = pts[i];
      const isFront = p.z >= 0;
      if ((pass === 'front') !== isFront) continue;

      const u = i / steps;
      const r = p.radius;
      const isRingJoint = i % 3 === 0;
      const isTailZone = u < 0.25;

      // Dark outer silhouette
      ctx.fillStyle = '#050C16';
      ctx.beginPath();
      ctx.arc(p.x, p.y, r + 1.6, 0, Math.PI * 2);
      ctx.fill();

      // Interlocking gunmetal/slate chassis plate
      ctx.fillStyle = pass === 'back' ? plateDark : isRingJoint ? plateDark : plateMid;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fill();

      if (pass === 'front') {
        if (isRingJoint) {
          // Glowing pulsing circuit-node joint band
          ctx.fillStyle = isTailZone ? trimRed : jointGlow;
          ctx.beginPath();
          ctx.arc(p.x + 1.1, p.y - 0.6, Math.max(1.5, r * 0.36), 0, Math.PI * 2);
          ctx.fill();
        } else {
          // Armored dorsal bevel & alternating crimson/cyan malware trim stripe
          ctx.fillStyle = i % 2 === 0 ? trimCyan : trimRed;
          ctx.fillRect(p.x - r * 0.35, p.y - r * 0.72, r * 0.7, 1.8);
          ctx.fillStyle = '#6D8AA8';
          ctx.fillRect(p.x - r * 0.25, p.y - r * 0.3, r * 0.5, 1.2);
        }
      }
    }

    if (pass === 'front') {
      // 1. FLICKERING GLITCH-CODE / BINARY DATA-PACKET TAIL (u = 0)
      const tailPt = pts[0];
      const tailScale = 0.45 + 0.55 * prog;
      const glitchTick = Math.floor(now / 85);
      ctx.save();
      ctx.translate(tailPt.x + 2, tailPt.y + 1);
      ctx.rotate(0.4 + Math.sin(wave * 1.9) * 0.14);
      ctx.scale(tailScale, tailScale);

      // Trailing digital packet tail shards
      for (let g = 0; g < 6; g++) {
        const dist = 4 + g * 3.8;
        const jY = (((glitchTick + g * 5) % 5) - 2) * 1.6;
        const sz = Math.max(2, 5.2 - g * 0.55);
        ctx.fillStyle = g % 2 === 0 ? trimCyan : trimRed;
        ctx.globalAlpha = Math.max(0.35, 1 - g * 0.12);
        ctx.fillRect(dist, jY - sz * 0.5, sz, sz);
        if (g < 3) {
          ctx.fillStyle = PALETTE.WHITE;
          ctx.fillRect(dist + 0.5, jY - 0.8, 1.5, 1.5);
        }
      }
      ctx.globalAlpha = 1;

      // Armored stinger housing base
      ctx.fillStyle = '#050C16';
      ctx.beginPath();
      ctx.moveTo(-2, -4);
      ctx.lineTo(10, 0);
      ctx.lineTo(-2, 4);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = trimRed;
      ctx.beginPath();
      ctx.moveTo(-1, -2.5);
      ctx.lineTo(7, 0);
      ctx.lineTo(-1, 2.5);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // 2. MENACING ARMORED CYBER-WORM HEAD with twin red-visor scanner & snapping pincer mandibles (u = 1)
      const headPt = pts[steps];
      const headScale = 0.55 + 0.45 * prog;
      const headBob = Math.sin(wave * 1.6) * 1.4;
      const jawSnap = Math.abs(Math.sin(now * 0.011)) * 0.34;
      ctx.save();
      ctx.translate(headPt.x + 1, headPt.y + headBob);
      ctx.scale(headScale, headScale);

      // Swept-back fiber-optic cyber antennae
      for (const [dir, len] of [[-1, 18], [1, 15]] as const) {
        const tipSway = Math.sin(wave * 2.2 + dir) * 2.6;
        ctx.strokeStyle = '#050C16';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(-3, dir * 4);
        ctx.quadraticCurveTo(-11, dir * 9 + tipSway * 0.4, -len, dir * 7 + tipSway);
        ctx.stroke();
        ctx.strokeStyle = trimCyan;
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.fillStyle = trimRed;
        ctx.fillRect(-len - 1.5, dir * 7 + tipSway - 1.5, 3, 3);
      }

      // Snapping metallic pincer mandibles
      for (const side of [-1, 1]) {
        ctx.save();
        ctx.translate(7.5, side * 3.2);
        ctx.rotate(side * (0.28 + jawSnap));
        ctx.fillStyle = '#050C16';
        ctx.beginPath();
        ctx.moveTo(0, -2.0);
        ctx.lineTo(9.5, side * -1.4);
        ctx.lineTo(5.5, side * 2.2);
        ctx.lineTo(0, 1.8);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = hitFlash ? PALETTE.WHITE : '#9BC2DB';
        ctx.beginPath();
        ctx.moveTo(0.8, -1.0);
        ctx.lineTo(7.8, side * -0.9);
        ctx.lineTo(4.6, side * 1.4);
        ctx.lineTo(0.8, 1.0);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      // Hex-armored Cyber-Worm Cranium
      ctx.fillStyle = '#050C16';
      ctx.beginPath();
      ctx.moveTo(-8, -6.5);
      ctx.lineTo(4, -7.2);
      ctx.lineTo(10.5, -2.8);
      ctx.lineTo(10.5, 2.8);
      ctx.lineTo(4, 7.2);
      ctx.lineTo(-8, 6.5);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = plateMid;
      ctx.beginPath();
      ctx.moveTo(-6.5, -5.2);
      ctx.lineTo(3.5, -5.8);
      ctx.lineTo(9.0, -2.0);
      ctx.lineTo(9.0, 2.0);
      ctx.lineTo(3.5, 5.8);
      ctx.lineTo(-6.5, 5.2);
      ctx.closePath();
      ctx.fill();

      // Cyan armor cheek stripe
      ctx.fillStyle = trimCyan;
      ctx.fillRect(-5, -5.0, 7, 1.8);
      ctx.fillRect(-5, 3.2, 7, 1.8);

      // Twin glowing red-visor scanner eyes
      ctx.fillStyle = '#050C16';
      ctx.fillRect(1, -4.4, 6.5, 3.2);
      ctx.fillRect(1, 1.2, 6.5, 3.2);
      ctx.fillStyle = hitFlash ? '#FFE066' : trimRed;
      const scanOff = Math.round(Math.sin(now * 0.018) * 1.5);
      ctx.fillRect(2 + Math.max(0, scanOff), -3.8, 4.2, 2.0);
      ctx.fillRect(2 + Math.max(0, scanOff), 1.8, 4.2, 2.0);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(4.5, -3.5, 1.3, 1.2);
      ctx.fillRect(4.5, 2.1, 1.3, 1.2);

      // Glitch sparks while active & WAITING for hits
      if (m.phase === 'WAITING') {
        const sp = Math.floor(now / 110) % 2 === 0;
        ctx.fillStyle = sp ? trimCyan : '#FFE066';
        ctx.fillRect(13, -8, 2.5, 2.5);
        ctx.fillRect(-10, -10, 2.2, 2.2);
        ctx.fillRect(12, 8, 2.2, 2.2);
      }
      ctx.restore();

      // Live 3-hit progress + countdown clock above Cyber Worm head
      if (m.phase === 'WAITING') {
        const waitClock = formatTimerClock(m.waitDurationMs - m.timerMs, 1);
        const pulse = Math.floor(now / 160) % 2 === 0;
        drawPixelText(
          ctx,
          `${m.hits}/3 ${waitClock}`,
          headPt.x + 12,
          headPt.y - 16,
          pulse ? PALETTE.WHITE : '#3EC4D4',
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
    // SIEM Alert Overclock Node
    const bob = Math.sin(now * 0.009) * (excited ? 2.2 : 1.0);
    const pulse = Math.floor(now / 150) % 2 === 0;
    ctx.save();
    ctx.translate(Math.round(bx), Math.round(by + bob));

    // Spinning telemetry reticle ring
    ctx.save();
    ctx.rotate(now * 0.004);
    ctx.strokeStyle = excited ? '#FFE066' : '#3EC4D4';
    ctx.lineWidth = 1.2;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.arc(0, 0, 12.8, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Armored diamond alert beacon housing
    ctx.fillStyle = outlineColor;
    ctx.beginPath();
    ctx.moveTo(0, -11);
    ctx.lineTo(11, 0);
    ctx.lineTo(0, 11);
    ctx.lineTo(-11, 0);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = excited ? '#FFE066' : '#244A6E';
    ctx.beginPath();
    ctx.moveTo(0, -8.5);
    ctx.lineTo(8.5, 0);
    ctx.lineTo(0, 8.5);
    ctx.lineTo(-8.5, 0);
    ctx.closePath();
    ctx.fill();

    // Pulsing SIEM amber/cyan alert core
    ctx.fillStyle = '#091626';
    ctx.fillRect(-4.5, -4.5, 9, 9);
    ctx.fillStyle = pulse ? '#FFE066' : '#FF4D5E';
    ctx.fillRect(-2.5, -2.5, 5, 5);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
  }

  private drawDazzlingFrenzyOverlay(
    ctx: CanvasRenderingContext2D,
    state: GameState,
  ): void {
    const remMs = state.frenzyRemainingMs;
    if (remMs <= 0) return;

    const now = performance.now();
    const col = Math.floor(now / 180) % 2 === 0 ? '#3EC4D4' : '#FFE066';
    const pulse = 0.5 + 0.5 * Math.sin(now * 0.012);

    ctx.save();
    // Subtle cyber-scanline overclock shimmer inside playfield viewport
    ctx.fillStyle = 'rgba(62, 196, 212, 0.06)';
    const scanOffset = Math.floor(now * 0.04) % 8;
    for (let sy = HUD_HEIGHT + scanOffset; sy < HUD_HEIGHT + PLAYFIELD_VIEW_HEIGHT; sy += 8) {
      ctx.fillRect(0, sy, CANVAS_WIDTH, 1);
    }

    ctx.strokeStyle = col;
    ctx.globalAlpha = 0.32 + pulse * 0.28;
    ctx.lineWidth = 4;
    ctx.strokeRect(2, HUD_HEIGHT + 2, CANVAS_WIDTH - 4, PLAYFIELD_VIEW_HEIGHT - 4);

    // Compact live 2X OVERCLOCK countdown pill tucked top-left below the HUD
    const clock = formatTimerClock(remMs, 0);
    const pillX = 10;
    const pillY = HUD_HEIGHT + 8;
    const pillW = 128;
    const pillH = 16;
    ctx.globalAlpha = 0.94;
    ctx.fillStyle = '#091829';
    ctx.fillRect(pillX, pillY, pillW, pillH);
    ctx.strokeStyle = col;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(pillX, pillY, pillW, pillH);
    ctx.globalAlpha = 1;

    drawPixelText(
      ctx,
      `2X OVERCLOCK ${clock}`,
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

    // 1. Dark-Web C2 Bunker floor threshold spilling out of server vault bay
    ctx.fillStyle = t.id === 'table1' ? '#0B1D30' : '#252A34';
    ctx.beginPath();
    ctx.ellipse(cx, cy + 20, 32, 13, 0, 0, Math.PI * 2);
    ctx.fill();

    // 2. Armored Cyber-Blast Tunnel Housing (lower-left of the 3 radar bumpers)
    ctx.beginPath();
    ctx.moveTo(cx - 28, cy + 20);
    ctx.lineTo(cx - 28, cy - 10);
    ctx.lineTo(cx - 16, cy - 26);
    ctx.lineTo(cx + 16, cy - 26);
    ctx.lineTo(cx + 28, cy - 10);
    ctx.lineTo(cx + 28, cy + 20);
    ctx.closePath();
    ctx.fillStyle = '#12263D';
    ctx.fill();
    ctx.strokeStyle = t.outline;
    ctx.lineWidth = 1.8;
    ctx.stroke();

    // Beveled gunmetal upper blast-arch trim
    ctx.beginPath();
    ctx.moveTo(cx - 24, cy - 9);
    ctx.lineTo(cx - 14, cy - 22);
    ctx.lineTo(cx + 14, cy - 22);
    ctx.lineTo(cx + 24, cy - 9);
    ctx.lineTo(cx + 18, cy - 5);
    ctx.lineTo(cx - 18, cy - 5);
    ctx.closePath();
    ctx.fillStyle = '#203E5E';
    ctx.fill();
    ctx.strokeStyle = '#3EC4D4';
    ctx.lineWidth = 1.0;
    ctx.stroke();

    // 3. Dark intrusion server bay opening
    ctx.beginPath();
    ctx.moveTo(cx - 17, cy + 17);
    ctx.lineTo(cx - 17, cy - 4);
    ctx.lineTo(cx - 10, cy - 11);
    ctx.lineTo(cx + 10, cy - 11);
    ctx.lineTo(cx + 17, cy - 4);
    ctx.lineTo(cx + 17, cy + 17);
    ctx.closePath();
    ctx.fillStyle = '#060E1A';
    ctx.fill();
    ctx.strokeStyle = '#FF4D5E';
    ctx.lineWidth = 1.3;
    ctx.stroke();

    // Blinking server rack LED strips flanking deep vault interior
    for (const side of [-1, 1]) {
      for (let row = 0; row < 4; row++) {
        const lit = (Math.floor(now / 260) + row + (side > 0 ? 2 : 0)) % 3 === 0;
        ctx.fillStyle = lit ? (row === 1 ? '#FF4D5E' : '#3EC4D4') : '#163048';
        ctx.fillRect(cx + side * 12 - 1, cy - 4 + row * 4.5, 2.2, 2);
      }
    }

    // Deeper inner pitch-black server tunnel core
    ctx.beginPath();
    ctx.ellipse(cx, cy + 4, 10.5, 10.5, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#02070E';
    ctx.fill();

    // Twin red Sentinel Bot optical sensors peeking from dark vault when IDLE
    if (cave.phase === 'IDLE' && engine.boss1Core.phase === 'IDLE') {
      const blinkCycle = now % 3200;
      if (blinkCycle < 3000) {
        ctx.fillStyle = '#FF4D5E';
        ctx.fillRect(cx - 6, cy + 2.5, 3.2, 2);
        ctx.fillRect(cx + 2.8, cy + 2.5, 3.2, 2);
        ctx.fillStyle = '#FFE066';
        ctx.fillRect(cx - 5, cy + 2.8, 1.2, 1.2);
        ctx.fillRect(cx + 3.8, cy + 2.8, 1.2, 1.2);
      }
    }

    // Subtle crimson/cyan bay threshold floor scan glow
    const shimmer = cave.flashMs > 0 ? 0.65 : 0.24 + Math.sin(now * 0.003) * 0.08;
    ctx.fillStyle = cave.flashMs > 0 ? t.white : '#FF4D5E';
    ctx.globalAlpha = shimmer;
    ctx.fillRect(cx - 13, cy + 14, 26, 2.8);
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

    // Digital packet flicker rising from vault mouth (replaces bubbles)
    for (let i = 0; i < 2; i++) {
      const prog = (now * 0.00075 + i * 0.52) % 1;
      const bx = cx + (i === 0 ? -5 : 4);
      const by = cy + 12 - prog * 22;
      ctx.fillStyle = i === 0 ? '#3EC4D4' : '#FF4D5E';
      ctx.globalAlpha = (1 - prog) * 0.65;
      ctx.fillRect(Math.round(bx), Math.round(by), 2, 2);
    }
    ctx.globalAlpha = 1;

    // 4. Armored hazard brackets & telemetry beacon studs framing the C2 Bunker
    for (const side of [-1, 1]) {
      ctx.fillStyle = '#1D334D';
      ctx.strokeStyle = t.outline;
      ctx.lineWidth = 1.1;
      ctx.fillRect(cx + side * 24 - 2.5, cy - 4, 5, 16);
      ctx.strokeRect(cx + side * 24 - 2.5, cy - 4, 5, 16);
      ctx.fillStyle = Math.floor(now / 360 + (side > 0 ? 1 : 0)) % 2 === 0 ? '#FF4D5E' : '#FFE066';
      ctx.fillRect(cx + side * 24 - 1.2, cy - 2, 2.4, 2.4);
      ctx.fillStyle = '#3EC4D4';
      ctx.fillRect(cx + side * 24 - 1.2, cy + 8, 2.4, 2.4);
    }

    // Caution threshold hash marks across bunker sill
    ctx.fillStyle = '#FFE066';
    for (let hx = -12; hx <= 8; hx += 8) {
      ctx.fillRect(cx + hx, cy + 18, 4.5, 1.8);
    }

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
    // Hostile Cyber-Claw Sentinel Bot emerging from the Dark-Web C2 Bunker
    const jitterX = Math.sin(now * 0.03) * 0.9 * progress;
    const clawReach = thrust * 6.8;

    ctx.save();
    ctx.translate(kx + jitterX, ky);

    // Stabilizer hydraulic legs
    ctx.strokeStyle = outlineColor;
    ctx.lineWidth = 2.6;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(side * 6, 0);
      ctx.lineTo(side * 12, 5);
      ctx.stroke();
      ctx.strokeStyle = '#324A63';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.strokeStyle = outlineColor;
      ctx.lineWidth = 2.6;
    }

    // Articulated Twin Hydraulic Pincer Arms reaching forward to shove ball out
    for (const side of [-1, 1]) {
      const armX = side * (9.2 - thrust * 1.4);
      const clawY = 5.5 + clawReach;

      ctx.strokeStyle = outlineColor;
      ctx.lineWidth = 3.8;
      ctx.beginPath();
      ctx.moveTo(side * 6.5, -1);
      ctx.lineTo(side * 11, 2.2);
      ctx.lineTo(armX, clawY - 2);
      ctx.stroke();
      ctx.strokeStyle = '#3D5B7A';
      ctx.lineWidth = 2.0;
      ctx.stroke();

      // Mechanical pincer claw head
      ctx.save();
      ctx.translate(armX, clawY);
      ctx.rotate(side * (-0.25 + thrust * 0.2));
      ctx.fillStyle = '#1D2C3F';
      ctx.strokeStyle = outlineColor;
      ctx.lineWidth = 1.15;
      ctx.beginPath();
      ctx.moveTo(-3.5, -2.5);
      ctx.lineTo(3.5, -2.5);
      ctx.lineTo(4.2, 5.2);
      ctx.lineTo(1.2, 2.6);
      ctx.lineTo(-1.2, 2.6);
      ctx.lineTo(-4.2, 5.2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FF4D5E';
      ctx.fillRect(-1.5, -1.5, 3, 2);
      ctx.restore();
    }

    // Armored Slate/Crimson Sentinel Bot Chassis
    ctx.fillStyle = '#1D2C3F';
    ctx.strokeStyle = outlineColor;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-8, -5);
    ctx.lineTo(-4, -7.5);
    ctx.lineTo(4, -7.5);
    ctx.lineTo(8, -5);
    ctx.lineTo(8, 4.5);
    ctx.lineTo(0, 6.2);
    ctx.lineTo(-8, 4.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Crimson chest armor chevron
    ctx.fillStyle = '#FF4D5E';
    ctx.fillRect(-6, -4.5, 12, 2.4);
    ctx.fillStyle = '#3EC4D4';
    ctx.fillRect(-3.5, 2.0, 7, 1.8);

    // Threat Scanner Visor slit
    ctx.fillStyle = '#070E18';
    ctx.fillRect(-5.8, -1.4, 11.6, 3.4);
    ctx.fillStyle = '#FF4D5E';
    const sweepX = Math.round(Math.sin(now * 0.015) * 2.5);
    ctx.fillRect(-2 + sweepX, -0.6, 4, 1.8);
    ctx.fillStyle = '#FFE066';
    ctx.fillRect(-0.8 + sweepX, -0.4, 1.6, 1.2);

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
    // Glitchy Malware Dropper Node (3 hits summon Cyber Worm!)
    const rx = recoilMs > 0 ? Math.sin(now * 0.07) * 2.4 : 0;
    const glitchShift = Math.floor(now / 120) % 5 === 0 ? 1.5 : 0;
    ctx.save();
    ctx.translate(Math.round(fx + rx), Math.round(fy));
    ctx.fillStyle = outlineColor;
    ctx.fillRect(-10, -10, 20, 20);
    ctx.fillStyle = hitFlash ? PALETTE.WHITE : excited ? '#FF4D5E' : '#1D334D';
    ctx.fillRect(-8, -8, 16, 16);
    // Glitch scan slice
    ctx.fillStyle = '#3EC4D4';
    ctx.fillRect(-8 + glitchShift, -2, 16, 2.5);
    ctx.fillStyle = '#091626';
    ctx.fillRect(-5, -5, 10, 10);
    // Twin red threat visor eyes
    ctx.fillStyle = hitFlash ? '#FFE066' : '#FF4D5E';
    ctx.fillRect(-3.5, -2.5, 2.5, 2.5);
    ctx.fillRect(1.0, -2.5, 2.5, 2.5);
    ctx.fillStyle = '#3EC4D4';
    ctx.fillRect(-3, 2, 6, 1.5);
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

    // 1. Armored 3-Port Switch Rack / Patch Bay housing flush against plunger divider (x = 310, y = 334..488)
    ctx.fillStyle = '#0F2238';
    ctx.strokeStyle = t.outline;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(288, 334, 22, 154, 3);
    ctx.fill();
    ctx.stroke();

    // Brushed steel face plate trim
    ctx.fillStyle = '#1B3857';
    ctx.fillRect(292, 340, 17, 142);

    // Rack screw rivets & port status LEDs
    for (const ry of [364, 396, 432, 474]) {
      ctx.fillStyle = '#3EC4D4';
      ctx.fillRect(304, ry, 2.4, 2.4);
      ctx.fillStyle = '#9BC2DB';
      ctx.fillRect(294, ry, 2, 2);
    }
    ctx.fillStyle = Math.floor(now / 280) % 2 === 0 ? '#FFE066' : '#3EC4D4';
    ctx.fillRect(302, 368, 2, 2);
    ctx.fillRect(302, 416, 2, 2);
    ctx.fillStyle = '#FF4D5E';
    ctx.fillRect(302, 460, 2, 2);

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
    now: number,
    targetIndex: number,
    isGold: boolean,
    hitFlash: boolean,
    isDown: boolean,
    isPushing: boolean,
    _p: number,
  ): void {
    // Pop-Up Intrusion Port-Blocker / Malware Daemon module
    const h = isDown ? 5 : isPushing ? 13 : 16;
    const blink = Math.floor(now / 180 + targetIndex) % 2 === 0;
    ctx.save();
    ctx.fillStyle = '#06111F';
    ctx.fillRect(-9, -h / 2 - 1, 18, h + 2);
    ctx.fillStyle = hitFlash ? PALETTE.WHITE : isGold ? '#FFE066' : '#E8734A';
    ctx.fillRect(-7, -h / 2 + 1, 14, Math.max(2, h - 2));
    // Armored bevel ridge
    ctx.fillStyle = hitFlash ? '#FFFFFF' : isGold ? '#FFF4B8' : '#FFA86B';
    ctx.fillRect(-6, -h / 2 + 1.5, 12, 2);
    if (!isDown) {
      // Recessed threat-visor slot
      ctx.fillStyle = '#091626';
      ctx.fillRect(-5, -2.2, 10, 4.4);
      ctx.fillStyle = blink ? '#FF4D5E' : '#3EC4D4';
      ctx.fillRect(-3.5, -1.0, 2.6, 2.0);
      ctx.fillRect(0.9, -1.0, 2.6, 2.0);
    }
    ctx.restore();
  }

  private drawSideBossA(
    ctx: CanvasRenderingContext2D,
    engine: Table1Engine,
    t: TableThemePalette,
  ): void {
    // Lateral-Movement Botnet Packet Train convoy
    const g = engine.sideBossA;
    if (!g.active) return;
    const hitFlash = g.flashMs > 0;
    const segCount = 10;
    const now = performance.now();
    ctx.save();
    ctx.beginPath();
    ctx.rect(12, 260, 286, 320);
    ctx.clip();

    // First draw crackling energy tethers linking the drone convoy
    const pts: { x: number; y: number; r: number }[] = [];
    for (let i = 0; i <= segCount; i++) {
      const frac = i / segCount;
      const u = g.headU - frac * g.bodyLenU;
      if (u <= 0.02 || u >= 0.98) continue;
      const pt = engine.sampleSideBossASpline(u);
      pts.push({ x: pt.x, y: pt.y, r: i === 0 ? 14 : Math.max(6, 11.5 - frac * 4.5) });
    }
    if (pts.length >= 2) {
      ctx.strokeStyle = g.isVariant ? '#FFE066' : '#3EC4D4';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) {
        ctx.lineTo(pts[i].x, pts[i].y);
      }
      ctx.stroke();
    }

    // Draw armored hexagonal drone nodes from tail to lead command drone
    for (let i = pts.length - 1; i >= 0; i--) {
      const pt = pts[i];
      const r = pt.r;
      const isHead = i === 0;
      ctx.fillStyle = t.outline;
      ctx.beginPath();
      ctx.moveTo(pt.x - r - 1.5, pt.y);
      ctx.lineTo(pt.x - (r + 1.5) * 0.5, pt.y - r - 1);
      ctx.lineTo(pt.x + (r + 1.5) * 0.5, pt.y - r - 1);
      ctx.lineTo(pt.x + r + 1.5, pt.y);
      ctx.lineTo(pt.x + (r + 1.5) * 0.5, pt.y + r + 1);
      ctx.lineTo(pt.x - (r + 1.5) * 0.5, pt.y + r + 1);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = hitFlash ? PALETTE.WHITE : g.isVariant ? '#A83254' : '#1E3C5C';
      ctx.beginPath();
      ctx.moveTo(pt.x - r, pt.y);
      ctx.lineTo(pt.x - r * 0.5, pt.y - r + 0.5);
      ctx.lineTo(pt.x + r * 0.5, pt.y - r + 0.5);
      ctx.lineTo(pt.x + r, pt.y);
      ctx.lineTo(pt.x + r * 0.5, pt.y + r - 0.5);
      ctx.lineTo(pt.x - r * 0.5, pt.y + r - 0.5);
      ctx.closePath();
      ctx.fill();

      if (isHead) {
        ctx.fillStyle = '#091626';
        ctx.fillRect(pt.x - 6, pt.y - 4, 12, 8);
        ctx.fillStyle = Math.floor(now / 120) % 2 === 0 ? '#FF4D5E' : '#FFE066';
        ctx.fillRect(pt.x - 4, pt.y - 2, 8, 4);
      } else {
        ctx.fillStyle = i % 2 === 0 ? '#3EC4D4' : '#FF4D5E';
        ctx.fillRect(pt.x - 2.5, pt.y - 2.5, 5, 5);
      }
    }
    ctx.restore();
  }

  private drawBoss1Core(
    ctx: CanvasRenderingContext2D,
    engine: Table1Engine,
    t: TableThemePalette,
  ): void {
    // Pulsing APT29 C2 Core Emblem
    const k = engine.boss1Core;
    if (k.phase === 'IDLE') return;
    const hitFlash = k.flashMs > 0;
    const scale = 0.58 + 0.42 * k.emergeProgress;
    const r = 18 * scale;
    const now = performance.now();
    ctx.save();
    ctx.translate(Math.round(k.x), Math.round(k.y));

    // Rotating outer cyber containment ring
    ctx.save();
    ctx.rotate(now * 0.003);
    ctx.strokeStyle = hitFlash ? PALETTE.WHITE : '#3EC4D4';
    ctx.lineWidth = 2;
    ctx.setLineDash([7, 4]);
    ctx.beginPath();
    ctx.arc(0, 0, r + 4.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Armored octagon reactor shell
    ctx.fillStyle = t.outline;
    ctx.beginPath();
    ctx.arc(0, 0, r + 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = hitFlash ? PALETTE.WHITE : '#1B2E45';
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#FF4D5E';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Crimson optical threat eye matrix
    ctx.fillStyle = '#091626';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.58, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = hitFlash ? '#FFE066' : '#FF4D5E';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.36, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FFE066';
    ctx.fillRect(-r * 0.16, -2, r * 0.32, 4);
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
        // 1. Armored Firewall Deflector Shield drop shadow
        ctx.save();
        ctx.translate(2, 3);
        ctx.fillStyle = 'rgba(4, 10, 20, 0.56)';
        traceRoundedTri(verts[0], verts[1], verts[2], 4);
        ctx.fill();
        ctx.restore();

        // 2. Dark cyber-navy beveled steel chassis
        const shieldGrad = ctx.createLinearGradient(
          outerCorner.x,
          outerCorner.y,
          (kickerA.x + kickerB.x) * 0.5,
          (kickerA.y + kickerB.y) * 0.5,
        );
        if (isChainGlow) {
          shieldGrad.addColorStop(0, '#5C4410');
          shieldGrad.addColorStop(1, '#FFE066');
        } else if (isLit) {
          shieldGrad.addColorStop(0, '#1B4B6B');
          shieldGrad.addColorStop(1, '#3EC4D4');
        } else {
          shieldGrad.addColorStop(0, '#0E2238');
          shieldGrad.addColorStop(0.65, '#183654');
          shieldGrad.addColorStop(1, '#244C73');
        }
        ctx.fillStyle = shieldGrad;
        traceRoundedTri(verts[0], verts[1], verts[2], 4);
        ctx.fill();

        // Clipped hexagonal-grid energy lines inside the shield
        ctx.save();
        traceRoundedTri(verts[0], verts[1], verts[2], 4);
        ctx.clip();
        ctx.strokeStyle = isChainGlow ? '#FFF7CE' : isLit ? '#FFFFFF' : '#3EC4D4';
        ctx.globalAlpha = isLit ? 0.85 : 0.42;
        ctx.lineWidth = 1.1;
        for (const frac of [0.2, 0.38, 0.56, 0.74]) {
          const tx = kickerA.x + (kickerB.x - kickerA.x) * frac;
          const ty = kickerA.y + (kickerB.y - kickerA.y) * frac;
          ctx.beginPath();
          ctx.moveTo(outerCorner.x, outerCorner.y);
          ctx.lineTo(tx, ty);
          ctx.stroke();
        }
        ctx.restore();

        // Crisp dark outline
        ctx.strokeStyle = t.outline;
        ctx.lineWidth = 2.0;
        traceRoundedTri(verts[0], verts[1], verts[2], 4);
        ctx.stroke();

        // 3. Glowing cyan/gold energy bumper rail along active diagonal face
        const midX = (kickerA.x + kickerB.x) * 0.5 + sling.kickNormal.x * flexOffset;
        const midY = (kickerA.y + kickerB.y) * 0.5 + sling.kickNormal.y * flexOffset;

        ctx.strokeStyle = '#071220';
        ctx.lineWidth = 5.6;
        ctx.beginPath();
        ctx.moveTo(kickerA.x, kickerA.y);
        ctx.quadraticCurveTo(midX, midY, kickerB.x, kickerB.y);
        ctx.stroke();

        ctx.strokeStyle = isChainGlow ? '#FFE066' : isLit ? t.white : '#3EC4D4';
        ctx.lineWidth = 3.4;
        ctx.beginPath();
        ctx.moveTo(kickerA.x, kickerA.y);
        ctx.quadraticCurveTo(midX, midY, kickerB.x, kickerB.y);
        ctx.stroke();

        ctx.strokeStyle = '#E8FCFF';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(kickerA.x, kickerA.y);
        ctx.quadraticCurveTo(midX, midY, kickerB.x, kickerB.y);
        ctx.stroke();

        // 4. Riveted Cyber-Bolt Post Caps
        for (const v of verts) {
          ctx.fillStyle = '#071220';
          ctx.beginPath();
          ctx.arc(v.x, v.y, 4.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = isChainGlow ? '#FFE066' : isLit ? t.white : '#3EC4D4';
          ctx.beginPath();
          ctx.arc(v.x, v.y, 3.0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#0E2238';
          ctx.beginPath();
          ctx.arc(v.x, v.y, 1.3, 0, Math.PI * 2);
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

      // 1. Anchored steel firewall bracket tucked flush to side wall
      ctx.fillStyle = isWater ? '#0E2238' : t.recess;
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

      // 2. Armored Firewall Deflector Pad
      ctx.save();
      ctx.translate(rx, ry);
      ctx.rotate(k.angle);

      ctx.fillStyle = t.outline;
      ctx.globalAlpha = 0.44;
      ctx.beginPath();
      ctx.roundRect(-hw + 1, -hh + 2, k.width, k.height, 3.5);
      ctx.fill();
      ctx.globalAlpha = 1;

      ctx.fillStyle = '#071220';
      ctx.beginPath();
      ctx.roundRect(-hw - 1.2, -hh - 1.2, k.width + 2.4, k.height + 2.4, 4.2);
      ctx.fill();

      ctx.fillStyle = isFlashing
        ? allLit && pulse
          ? '#FFE066'
          : t.white
        : isWater
          ? k.lit
            ? '#24587A'
            : '#163452'
          : k.lit
            ? t.accentSecondary
            : t.accentPrimary;
      ctx.beginPath();
      ctx.roundRect(-hw, -hh, k.width, k.height, 3.5);
      ctx.fill();

      // Glowing energy impact strip along active kicking face
      const faceX = k.side === 'left' ? hw - 3.6 : -hw + 1.2;
      ctx.fillStyle = isFlashing
        ? allLit
          ? t.white
          : '#FFE066'
        : k.lit
          ? '#3EC4D4'
          : '#1D4463';
      ctx.beginPath();
      ctx.roundRect(faceX, -hh + 4, 2.6, k.height - 8, 1.3);
      ctx.fill();

      // Top & bottom corner LED bolts
      for (const py of [-hh + 4.5, hh - 4.5]) {
        ctx.fillStyle = '#071220';
        ctx.beginPath();
        ctx.arc(0, py, 2.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = k.lit || isFlashing ? '#FFE066' : '#3EC4D4';
        ctx.beginPath();
        ctx.arc(0, py, 1.3, 0, Math.PI * 2);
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
        // Radar Sensor Node Pop Bumper
        const now = performance.now();
        ctx.fillStyle = '#0B1A2B';
        ctx.beginPath();
        ctx.arc(bx, by, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = hit ? '#FFE066' : '#3EC4D4';
        ctx.lineWidth = 2;
        ctx.stroke();

        // Subtle rotating radar sweep arc inside dome
        const sweepA = now * 0.004 + bx * 0.08;
        ctx.fillStyle = hit ? 'rgba(255, 224, 102, 0.55)' : 'rgba(62, 196, 212, 0.34)';
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.arc(bx, by, r - 2, sweepA - 0.8, sweepA);
        ctx.closePath();
        ctx.fill();

        // Inner concentric radar reticle rings
        ctx.strokeStyle = hit ? PALETTE.WHITE : '#246B85';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(bx, by, r * 0.62, 0, Math.PI * 2);
        ctx.stroke();

        // Crosshair ticks
        ctx.strokeStyle = '#3EC4D4';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(bx - r + 4, by);
        ctx.lineTo(bx + r - 4, by);
        ctx.moveTo(bx, by - r + 4);
        ctx.lineTo(bx, by + r - 4);
        ctx.stroke();

        // Glowing central node core
        ctx.fillStyle = hit ? PALETTE.WHITE : '#FFE066';
        ctx.beginPath();
        ctx.arc(bx, by, 4.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#071220';
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.fillStyle = hit ? '#FF4D5E' : '#0E2238';
        ctx.beginPath();
        ctx.arc(bx, by, 2.0, 0, Math.PI * 2);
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

    // 2. Subtle rising digital data packet ticks inside Packet-Injector Launch Rail
    if (isWater) {
      const pktSpeed = 0.06 + pull * 0.1 + (ozArmed ? 0.09 : 0);
      for (let i = 0; i < 9; i++) {
        const phase = (now * pktSpeed + i * 74) % (chuteH - 48);
        const by = bottomY - 38 - phase;
        const bx = centerX + ((i % 3) - 1) * 6;
        const sz = i % 3 === 0 ? 2.4 : 1.8;
        ctx.fillStyle = ozArmed ? 'rgba(255, 224, 102, 0.45)' : 'rgba(62, 196, 212, 0.34)';
        ctx.fillRect(Math.round(bx - sz * 0.5), Math.round(by - sz * 0.5), sz, sz);
      }
    }

    // 3. Armored steel cyber-rail trim along inner chute walls + horizontal conduit clamps
    const railDark = isWater ? '#0E2238' : '#586273';
    const railMid = isWater ? '#294D70' : '#9AA6B8';
    const railHi = isWater ? '#3EC4D4' : '#E6EDF7';

    ctx.fillStyle = railDark;
    ctx.fillRect(leftX, topY, 2.5, chuteH);
    ctx.fillRect(rightX - 2.5, topY, 2.5, chuteH);
    ctx.fillStyle = railMid;
    ctx.fillRect(leftX + 0.5, topY, 1.2, chuteH);
    ctx.fillRect(rightX - 1.7, topY, 1.2, chuteH);

    // Horizontal steel conduit clamp bands + cyan micro-LEDs every 82px
    for (let bandY = topY + 48; bandY < bottomY - 56; bandY += 82) {
      ctx.fillStyle = 'rgba(4, 10, 20, 0.55)';
      ctx.fillRect(leftX + 2, bandY + 2, chuteW - 4, 4);

      ctx.fillStyle = railDark;
      ctx.fillRect(leftX + 1, bandY, chuteW - 2, 4.5);
      ctx.fillStyle = railMid;
      ctx.fillRect(leftX + 2, bandY + 0.8, chuteW - 4, 2.2);
      ctx.fillStyle = railHi;
      ctx.fillRect(leftX + 3, bandY + 1.4, 2, 1.6);
      ctx.fillRect(rightX - 5, bandY + 1.4, 2, 1.6);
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

    // 6. Armored piston dock base at bottom of Packet-Injector Launch Rail
    if (isWater) {
      ctx.fillStyle = '#0E2238';
      ctx.strokeStyle = '#3EC4D4';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(leftX + 1, bottomY + 3);
      ctx.lineTo(leftX + 2, bottomY - 12);
      ctx.lineTo(leftX + 7, bottomY - 6);
      ctx.lineTo(rightX - 7, bottomY - 6);
      ctx.lineTo(rightX - 2, bottomY - 12);
      ctx.lineTo(rightX - 1, bottomY + 3);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#FFE066';
      ctx.fillRect(leftX + 3, bottomY - 9, 2.5, 2.5);
      ctx.fillRect(rightX - 5.5, bottomY - 9, 2.5, 2.5);
    }

    ctx.restore();
  }

  private drawRescueBoostFX(
    ctx: CanvasRenderingContext2D,
    engine: Table1Engine,
    _t: TableThemePalette,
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

    // 2. Trailing EMP Signal Pulse droplets
    for (const d of oz.trail) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, d.alpha);
      ctx.fillStyle = '#3EC4D4';
      ctx.strokeStyle = '#FFE066';
      ctx.lineWidth = 0.8;
      ctx.fillRect(d.x - d.r * 0.7, d.y - d.r * 0.7, d.r * 1.4, d.r * 1.4);
      ctx.restore();
    }

    // 3. Glowing EMP Signal Pulse orb flying up the launch rail
    if (oz.orbActive) {
      const ox = oz.orbX;
      const oy = oz.orbY;

      ctx.fillStyle = 'rgba(62, 196, 212, 0.36)';
      ctx.beginPath();
      ctx.arc(ox, oy, 11, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#FFE066';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(ox, oy, 8.2, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = '#3EC4D4';
      ctx.beginPath();
      ctx.arc(ox, oy, 5.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(ox - 1, oy - 1, 2.4, 0, Math.PI * 2);
      ctx.fill();
    }

    // 4. Expanding EMP shockwave ring burst on intercept!
    if (oz.splatMs > 0) {
      const frac = 1 - oz.splatMs / 420;
      const alpha = Math.max(0, 1 - frac);
      const ringR = 8 + frac * 24;

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = '#3EC4D4';
      ctx.lineWidth = Math.max(1, 3.2 * (1 - frac));
      ctx.beginPath();
      ctx.arc(oz.splatX, oz.splatY, ringR, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = '#FFE066';
      ctx.lineWidth = Math.max(0.8, 1.8 * (1 - frac));
      ctx.beginPath();
      ctx.arc(oz.splatX, oz.splatY, ringR * 0.68, 0, Math.PI * 2);
      ctx.stroke();

      for (let i = 0; i < 6; i++) {
        const ang = (Math.PI * 2 * i) / 6 + 0.3;
        const dist = 6 + frac * 22;
        const dx = oz.splatX + Math.cos(ang) * dist;
        const dy = oz.splatY + Math.sin(ang) * dist;
        ctx.fillStyle = i % 2 === 0 ? '#3EC4D4' : '#FFE066';
        ctx.fillRect(dx - 2, dy - 2, 4, 4);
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
      this.drawCoilPistonPlunger(ctx, engine, t, tipY, baseY, clampedPull);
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

  private drawCoilPistonPlunger(
    ctx: CanvasRenderingContext2D,
    engine: Table1Engine,
    t: TableThemePalette,
    tipY: number,
    baseY: number,
    clampedPull: number,
  ): void {
    // Cyber-Pneumatic Coil Piston Launcher
    const p = engine.plunger;
    const pullNorm = Math.max(0, Math.min(1, clampedPull));
    const px = 334.5;

    // 1. Anchored steel base plate
    ctx.fillStyle = '#071220';
    ctx.fillRect(322, baseY - 2, 25, 8);
    ctx.fillStyle = '#1D334D';
    ctx.fillRect(323, baseY - 1, 23, 6);
    ctx.fillStyle = '#3EC4D4';
    ctx.fillRect(323, baseY - 1, 23, 2);

    // 2. Cyan/gold spark launch burst on release
    if (p.blastMs > 0) {
      const frac = 1 - p.blastMs / 240;
      const alpha = Math.max(0, 1 - frac * 1.1);
      const plumeH = (12 + p.blastPower * 18) * (0.45 + frac * 0.75);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = '#3EC4D4';
      ctx.beginPath();
      ctx.moveTo(px - 5, tipY);
      ctx.lineTo(px, tipY - plumeH);
      ctx.lineTo(px + 5, tipY);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(px - 1.5, tipY - plumeH * 0.75, 3, plumeH * 0.75);
      ctx.strokeStyle = '#FFE066';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(px, tipY - plumeH * 0.35, 7 + frac * 4, 2.5, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 3. Central hydraulic piston rod
    const rodTop = tipY + 8;
    const rodH = Math.max(6, baseY - rodTop - 1);
    ctx.fillStyle = '#071220';
    ctx.fillRect(px - 3.5, rodTop, 7, rodH);
    ctx.fillStyle = '#4B6987';
    ctx.fillRect(px - 2.2, rodTop, 4.4, rodH);
    ctx.fillStyle = '#8BC4E0';
    ctx.fillRect(px - 1.2, rodTop, 1.4, rodH);

    // 4. Compressing steel electromagnetic coils
    const coilTop = tipY + 10;
    const coilSpan = Math.max(6, baseY - coilTop - 3);
    const turns = 7;
    const pitch = coilSpan / turns;
    const coilColor = pullNorm > 0.78 ? '#FF4D5E' : pullNorm > 0.45 ? '#FFE066' : '#3EC4D4';

    for (let i = 0; i < turns; i++) {
      const cy = coilTop + i * pitch;
      ctx.strokeStyle = t.outline;
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(px - 8.5, cy);
      ctx.lineTo(px + 8.5, cy + pitch * 0.55);
      ctx.stroke();

      ctx.strokeStyle = i % 2 === 0 ? '#9BC2DB' : coilColor;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(px - 8.5, cy);
      ctx.lineTo(px + 8.5, cy + pitch * 0.55);
      ctx.stroke();
    }

    // 5. Armored Cyber-Pneumatic Piston Head & Glowing Capacitor Ring
    ctx.fillStyle = '#071220';
    ctx.beginPath();
    ctx.roundRect(px - 10.5, tipY - 1, 21, 11, 2.5);
    ctx.fill();
    ctx.fillStyle = pullNorm > 0.78 ? '#FF4D5E' : '#1E3C5C';
    ctx.beginPath();
    ctx.roundRect(px - 9.5, tipY, 19, 9, 2);
    ctx.fill();
    ctx.fillStyle = coilColor;
    ctx.fillRect(px - 8.5, tipY + 1.5, 17, 2.4);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(px - 6, tipY + 1.8, 12, 1.0);
    ctx.fillStyle = '#9BC2DB';
    ctx.fillRect(px - 8.5, tipY + 6.2, 17, 1.6);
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

    // Cyber Intel Pickup sprites: PCAP PACKET ('oran'), IOC TOKEN ('pecha'), SIEM LOG ('sitrus')
    if (berry.kind === 'oran') {
      // PCAP PACKET: glowing cyan isometric data packet cube
      ctx.fillStyle = '#0A253A';
      ctx.fillRect(-8, -6, 16, 15);
      ctx.fillStyle = '#3EC4D4';
      ctx.fillRect(-6.5, -4.5, 13, 12);
      ctx.fillStyle = '#8CF2FF';
      ctx.fillRect(-6.5, -4.5, 13, 3.5);
      ctx.fillStyle = '#0A1829';
      ctx.fillRect(-4, 0.5, 8, 2);
      ctx.fillRect(-4, 4, 5, 2);
      ctx.fillStyle = '#FFE066';
      ctx.fillRect(3, 4, 2, 2);
    } else if (berry.kind === 'pecha') {
      // IOC TOKEN: glowing magenta/crimson diamond indicator badge
      ctx.fillStyle = '#3D0F24';
      ctx.beginPath();
      ctx.moveTo(0, -9);
      ctx.lineTo(9, 1);
      ctx.lineTo(0, 10);
      ctx.lineTo(-9, 1);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#FF4D8D';
      ctx.beginPath();
      ctx.moveTo(0, -7);
      ctx.lineTo(7, 1);
      ctx.lineTo(0, 8);
      ctx.lineTo(-7, 1);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#FFE0EC';
      ctx.fillRect(-1.5, -2.5, 3, 7);
      ctx.fillStyle = '#091626';
      ctx.fillRect(-1, -1.5, 2, 3);
    } else {
      // SIEM LOG: glowing gold encrypted data cartridge
      ctx.fillStyle = '#4A3408';
      ctx.fillRect(-8, -7, 16, 16);
      ctx.fillStyle = '#FFE066';
      ctx.fillRect(-6.5, -5.5, 13, 13);
      ctx.fillStyle = '#FFF6C2';
      ctx.fillRect(-6.5, -5.5, 13, 3);
      ctx.fillStyle = '#0E2238';
      ctx.fillRect(-4, -1, 8, 6);
      ctx.fillStyle = '#3EC4D4';
      ctx.fillRect(-2.5, 0.5, 5, 1.5);
      ctx.fillRect(-2.5, 3, 3.5, 1.5);
    }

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
    // Armored Blast-Shutter Portal guarding the Fiber Conduit
    const wg = engine.rampGateGate;
    const open = wg.mouthOpenProgress;
    const now = performance.now();
    const pulse = Math.floor(now / 180) % 2 === 0;

    ctx.save();
    ctx.translate(Math.round(wg.x), Math.round(wg.y));

    // Outer octagonal steel frame
    ctx.fillStyle = t.outline;
    ctx.beginPath();
    ctx.arc(0, 0, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1D334D';
    ctx.beginPath();
    ctx.arc(0, 0, 23, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = open > 0.4 ? (pulse ? '#FFE066' : '#3EC4D4') : '#FF4D5E';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Recessed cyan conduit portal interior
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, 18.5, 0, Math.PI * 2);
    ctx.clip();

    ctx.fillStyle = '#061220';
    ctx.fillRect(-19, -19, 38, 38);
    if (open > 0.05) {
      ctx.fillStyle = 'rgba(62, 196, 212, 0.42)';
      ctx.beginPath();
      ctx.arc(0, 0, 17 * open, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#3EC4D4';
      ctx.beginPath();
      ctx.arc(0, 0, 10 * open, 0, Math.PI * 2);
      ctx.fill();
    }

    // Sliding mechanical iris shutter plates (top & bottom retracting with mouthOpenProgress)
    const shutterOffset = open * 16.5;
    ctx.fillStyle = '#274666';
    ctx.strokeStyle = '#071220';
    ctx.lineWidth = 1.2;
    ctx.fillRect(-20, -20 - shutterOffset, 40, 20.5);
    ctx.strokeRect(-20, -20 - shutterOffset, 40, 20.5);
    ctx.fillRect(-20, -0.5 + shutterOffset, 40, 20.5);
    ctx.strokeRect(-20, -0.5 + shutterOffset, 40, 20.5);

    // Hazard center lip LEDs
    ctx.fillStyle = open > 0.4 ? '#3EC4D4' : '#FFE066';
    ctx.fillRect(-12, -1.8 - shutterOffset, 24, 1.8);
    ctx.fillRect(-12, shutterOffset, 24, 1.8);
    ctx.restore();

    // Perimeter status rivets
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2 + Math.PI / 4;
      ctx.fillStyle = open > 0.4 ? '#3EC4D4' : '#FFE066';
      ctx.beginPath();
      ctx.arc(Math.cos(a) * 20.8, Math.sin(a) * 20.8, 1.6, 0, Math.PI * 2);
      ctx.fill();
    }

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
    // Riveted server-rack steel stanchion bracket anchoring overhead Fiber-Optic Bus
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.scale(scale, scale);

    ctx.fillStyle = isWater ? '#12263D' : '#2A313D';
    ctx.strokeStyle = outline;
    ctx.lineWidth = 1.3;
    ctx.fillRect(-10, -6, 20, 12);
    ctx.strokeRect(-10, -6, 20, 12);

    ctx.fillStyle = isWater ? '#203E5E' : '#404A5C';
    ctx.fillRect(-8, -4, 16, 8);

    // Status micro-LEDs & steel corner bolts
    ctx.fillStyle = '#3EC4D4';
    ctx.fillRect(-7, -2.5, 2.2, 2.2);
    ctx.fillRect(4.8, -2.5, 2.2, 2.2);
    ctx.fillStyle = '#FFE066';
    ctx.fillRect(-2.5, -2.5, 5, 5);
    ctx.strokeStyle = outline;
    ctx.lineWidth = 0.9;
    ctx.strokeRect(-2.5, -2.5, 5, 5);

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

        ctx.strokeStyle = isWater ? '#3EC4D4' : '#9AA6B8';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(lx, ly);
        ctx.lineTo(rx, ry);
        ctx.stroke();

        cursor += rungSpacing;
      }
      distSinceRung = segLen - (cursor - rungSpacing);
    }

    // Twin outer Fiber-Optic Overhead Bus rails: dark outline -> cyber-steel/cyan -> specular core
    for (const rail of [left, right]) {
      ctx.save();
      ctx.translate(1.5, 3);
      ctx.strokeStyle = 'rgba(4, 14, 26, 0.34)';
      ctx.lineWidth = 3.2;
      this.drawSkywayPathStroke(ctx, rail);
      ctx.restore();

      ctx.strokeStyle = outline;
      ctx.lineWidth = 3.6;
      this.drawSkywayPathStroke(ctx, rail);

      ctx.strokeStyle = isWater
        ? isActiveGlow
          ? '#3EC4D4'
          : '#235A7A'
        : isActiveGlow
          ? '#D8E0EB'
          : '#8D99AB';
      ctx.lineWidth = 2.0;
      this.drawSkywayPathStroke(ctx, rail);

      ctx.strokeStyle = isWater ? (isActiveGlow ? '#E8FCFF' : '#7FD9E6') : '#FFFFFF';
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

    // 3. Armored Cyber-Portal Intake Arch on right wall below Armory Vault
    ctx.save();
    ctx.translate(sw.entranceX, sw.entranceY);
    ctx.rotate(-0.2);
    const pulse = 0.72 + Math.sin(now * 0.008) * 0.28;

    // Armored steel side fins framing the overhead bus intake
    ctx.fillStyle = isWater ? '#1D334D' : '#7D8FA6';
    ctx.strokeStyle = t.outline;
    ctx.lineWidth = 1.2;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(side * 10, -4);
      ctx.lineTo(side * 16, -6);
      ctx.lineTo(side * 15, 4);
      ctx.lineTo(side * 10, 5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Cyan-trimmed cyber entry portal housing
    ctx.fillStyle = isWater ? '#091829' : '#1E2530';
    ctx.strokeStyle = sw.flashMs > 0 ? '#FFE066' : '#3EC4D4';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-11, -5.5, 22, 11, 3);
    ctx.fill();
    ctx.stroke();

    // Pulsing cyan/gold entry chevron just below mouth
    ctx.strokeStyle = `rgba(62, 196, 212, ${pulse.toFixed(2)})`;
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

    // Illuminated LED Routing Diverter Gate on upper-left shoulder
    ctx.globalAlpha = 1;
    ctx.save();
    ctx.translate(sw.diverterX, sw.diverterY);

    // Pivoting armored cyber diverter vane swinging between FLIPPER and BUMPERS
    const vaneAngle = isFlipperActive ? 2.27 : 0.98;
    ctx.save();
    ctx.rotate(vaneAngle);
    ctx.fillStyle = sw.diverterFlashMs > 0 ? '#FFFFFF' : '#244A6E';
    ctx.strokeStyle = t.outline;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(-2, -2.6, 15, 5.2, 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = isFlipperActive ? '#FFE066' : '#3EC4D4';
    ctx.fillRect(1, -1.2, 11, 2.2);
    ctx.restore();

    // Circular cyber-steel LED hub
    ctx.fillStyle = sw.diverterFlashMs > 0 ? '#FFF6B8' : '#0B1A2B';
    ctx.strokeStyle = isFlipperActive ? '#FFE066' : '#3EC4D4';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 7.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Center LED indicator diamond
    ctx.fillStyle = isFlipperActive ? '#FFE066' : '#3EC4D4';
    ctx.beginPath();
    ctx.moveTo(0, -3.8);
    ctx.lineTo(3.5, 0);
    ctx.lineTo(0, 3.8);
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
    // 16-bit Rogue APT Command Drone
    const vb = engine.tableBoss1Boss;
    if (vb.phase === 'IDLE') return;
    const scale = Math.max(0.05, vb.emergeProgress);
    const isEnraged = vb.hits >= 4;
    const r = vb.radius * scale;
    const hitFlash = vb.flashMs > 0;
    const now = performance.now();
    const bob = Math.sin(vb.wavePhase) * 2;
    const wingFlutter = Math.sin(now * 0.008) * 0.14;

    ctx.save();
    ctx.translate(Math.round(vb.x), Math.round(vb.y + bob));

    // Ion thruster glow vents below wings
    ctx.fillStyle = isEnraged ? 'rgba(255, 77, 94, 0.55)' : 'rgba(62, 196, 212, 0.5)';
    for (const side of [-1, 1]) {
      const rx = Math.max(1, r * 0.24);
      const ry = Math.max(1, r * 0.35 + Math.sin(now * 0.03) * 1.5);
      ctx.beginPath();
      ctx.ellipse(side * (r * 0.85), r * 0.7, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Articulated scanning turret wings
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.rotate(side * (0.1 + wingFlutter));
      ctx.fillStyle = t.outline;
      ctx.beginPath();
      ctx.moveTo(side * (r * 0.45), -r * 0.45);
      ctx.lineTo(side * (r * 1.48), -r * 0.22);
      ctx.lineTo(side * (r * 1.32), r * 0.42);
      ctx.lineTo(side * (r * 0.42), r * 0.45);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = hitFlash ? PALETTE.WHITE : vb.isVariant ? '#6B33A8' : '#1E3C5C';
      ctx.beginPath();
      ctx.moveTo(side * (r * 0.52), -r * 0.35);
      ctx.lineTo(side * (r * 1.38), -r * 0.16);
      ctx.lineTo(side * (r * 1.24), r * 0.32);
      ctx.lineTo(side * (r * 0.48), r * 0.34);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = isEnraged ? '#FF4D5E' : '#3EC4D4';
      ctx.fillRect(side > 0 ? r * 0.72 : -r * 1.18, -2, r * 0.46, 3.2);
      ctx.restore();
    }

    // Outer hex-armored dark-navy/crimson command chassis
    ctx.fillStyle = t.outline;
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = -Math.PI / 2 + (i * Math.PI * 2) / 6;
      const vx = Math.cos(a) * (r + 3);
      const vy = Math.sin(a) * (r + 3);
      if (i === 0) ctx.moveTo(vx, vy);
      else ctx.lineTo(vx, vy);
    }
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = hitFlash ? PALETTE.WHITE : vb.isVariant ? '#9E4BE8' : isEnraged ? '#3A1924' : '#152B44';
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
    ctx.strokeStyle = isEnraged ? '#FF4D5E' : '#3EC4D4';
    ctx.lineWidth = 1.8;
    ctx.stroke();

    // Glowing red/cyan optical core
    ctx.fillStyle = '#07101C';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.52, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = isEnraged ? '#FF4D5E' : '#3EC4D4';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.34, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.WHITE;
    ctx.fillRect(-3, -3, 6, 6);

    // HP pip bar & countdown clock
    const pipW = 5;
    const pipGap = 2;
    const totalW = vb.maxHits * pipW + (vb.maxHits - 1) * pipGap;
    const hpRem = Math.max(0, vb.maxHits - vb.hits);
    ctx.fillStyle = '#07101C';
    ctx.fillRect(-totalW / 2 - 2, -r - 13, totalW + 4, 7);
    for (let i = 0; i < vb.maxHits; i++) {
      ctx.fillStyle = i < hpRem ? (isEnraged ? '#FF4D5E' : '#3EC4D4') : '#1B3A54';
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
