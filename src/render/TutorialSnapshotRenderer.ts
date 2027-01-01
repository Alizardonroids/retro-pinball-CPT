import Matter from 'matter-js';
import type { RetroAudio } from '../audio/RetroAudio';
import {
  BALL_CONFIG,
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  HUD_HEIGHT,
  MAX_CAMERA_Y,
} from '../config/constants';
import { TABLE_CATALOG } from '../config/tables';
import { BOSS_ARENA_CONFIGS } from '../game/BossArenaConfig';
import { Camera } from '../game/Camera';
import { UpgradeModeController } from '../game/UpgradeSystem';
import { BALL_COLOR_THEMES, GameState } from '../game/GameState';
import { TABLE1_SPECIMEN_BY_ID } from '../game/Table1CompendiumData';
import { Table1Engine } from '../game/tables/Table1Engine';
import type { TutorialSnapshotProvider } from '../ui/TutorialModal';
import { drawPinball } from './BallRenderer';
import { BossArenaRenderer } from './BossArenaRenderer';
import { UpgradeModeRenderer } from './UpgradeModeRenderer';
import { Table1Renderer } from './tables/Table1Renderer';
import { drawSpecimenSprite } from './SpecimenSpriteRenderer';

interface Sandbox {
  state: GameState;
  camera: Camera;
  engine: Table1Engine;
  playfieldRenderer: Table1Renderer;
  bossArenaRenderer: BossArenaRenderer;
  evoRenderer: UpgradeModeRenderer;
  evoController: UpgradeModeController;
  offscreen: HTMLCanvasElement;
  offCtx: CanvasRenderingContext2D;
  offDpr: number;
}

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));
const lerp = (a: number, b: number, t: number): number => a + (b - a) * clamp01(t);
const easeOutCubic = (t: number): number => 1 - Math.pow(1 - clamp01(t), 3);
const easeInOutSine = (t: number): number => 0.5 - 0.5 * Math.cos(Math.PI * clamp01(t));

/**
 * Renders live, 60fps animated snapshots cropped directly from an isolated
 * Table 1 preview sandbox (never mutating active gameplay or localStorage).
 */
export class TutorialSnapshotRenderer implements TutorialSnapshotProvider {
  private sandbox: Sandbox | null = null;

  private ensureSandbox(dpr: number): Sandbox | null {
    if (typeof document === 'undefined') return null;
    if (this.sandbox) {
      if (this.sandbox.offDpr !== dpr) {
        this.sandbox.offDpr = dpr;
        this.sandbox.offscreen.width = Math.round(CANVAS_WIDTH * dpr);
        this.sandbox.offscreen.height = Math.round(CANVAS_HEIGHT * dpr);
      }
      return this.sandbox;
    }

    const silentAudio = new Proxy(
      {},
      {
        get: () => () => undefined,
      },
    ) as unknown as RetroAudio;

    const state = new GameState();
    state.theme = 'table1';
    state.activeTableId = 'table1';
    state.easyMode = false;
    state.frenzyRemainingMs = 0;
    state.popups = [];
    state.banner = null;

    const camera = new Camera();
    const engine = new Table1Engine(state, silentAudio, camera);
    const playfieldRenderer = new Table1Renderer();
    const bossArenaRenderer = new BossArenaRenderer();
    const evoRenderer = new UpgradeModeRenderer();
    const evoController = new UpgradeModeController(state, silentAudio);

    const offscreen = document.createElement('canvas');
    offscreen.width = Math.round(CANVAS_WIDTH * dpr);
    offscreen.height = Math.round(CANVAS_HEIGHT * dpr);
    const offCtx = offscreen.getContext('2d', { alpha: false });
    if (!offCtx) return null;

    this.sandbox = {
      state,
      camera,
      engine,
      playfieldRenderer,
      bossArenaRenderer,
      evoRenderer,
      evoController,
      offscreen,
      offCtx,
      offDpr: dpr,
    };
    return this.sandbox;
  }

  renderPage(
    ctx: CanvasRenderingContext2D,
    pageIndex: number,
    width: number,
    height: number,
    elapsedMs: number,
    dpr: number,
  ): void {
    const sb = this.ensureSandbox(dpr);
    if (!sb) return;

    ctx.save();
    ctx.fillStyle = '#071120';
    ctx.fillRect(0, 0, width, height);

    this.resetSandboxState(sb);

    switch (pageIndex) {
      case 0:
        this.renderFlippersPage(ctx, sb, width, height, elapsedMs, dpr);
        break;
      case 1:
        this.renderPlungerNudgePage(ctx, sb, width, height, elapsedMs, dpr);
        break;
      case 2:
        this.renderSpinnerKickbackPage(ctx, sb, width, height, elapsedMs, dpr);
        break;
      case 3:
        this.renderCombosStagesPage(ctx, sb, width, height, elapsedMs, dpr);
        break;
      case 4:
        this.renderCatchEvoPage(ctx, sb, width, height, elapsedMs, dpr);
        break;
      case 5:
        this.renderBossesPage(ctx, sb, width, height, elapsedMs, dpr);
        break;
      default:
        this.renderMartTablesPage(ctx, sb, width, height, elapsedMs, dpr);
        break;
    }

    ctx.restore();
  }

  private resetSandboxState(sb: Sandbox): void {
    const { engine, state, evoController } = sb;
    state.theme = 'table1';
    state.activeTableId = 'table1';
    state.easyMode = false;
    state.frenzyRemainingMs = 0;
    state.spinnerCharge = 0;
    state.ballColorIndex = 0;
    state.ballColorMultiplier = 1;
    state.ballSaverRemainingMs = 15000;
    state.multiplier = 1;
    state.comboCount = 0;
    state.hydroLoopCount = 0;
    state.skywayPipCount = 0;
    state.itemShopOpen = false;
    state.phase = 'PLAYING';
    state.popups = [];
    state.banner = null;

    engine.ballOnRamp = false;
    engine.skyway.active = false;
    engine.catchMode.phase = 'IDLE';
    engine.catchMode.speciesId = null;
    engine.catchMode.ballCaptured = false;
    engine.catchMode.flashMs = 0;
    engine.catchMode.recoilMs = 0;
    engine.tableBoss1Boss.phase = 'IDLE';
    engine.tableBoss1Boss.projectiles.length = 0;
    engine.tableBoss1Boss.flashMs = 0;
    engine.rampGateGate.mouthOpen = false;
    engine.rampGateGate.sideCatchActive = false;
    engine.rampGateGate.activeBerry = null;
    engine.underwaterCave.ballInCave = false;
    engine.holeTargetCove.ballInHole = false;
    engine.whirlpool.phase = 'IDLE';
    engine.whirlpool.ballCaptured = false;
    engine.frenzyTarget.ballCaptured = false;
    engine.itemShop.cannonBallHeld = false;
    engine.itemShop.chestOpenProgress = 0;
    engine.itemShop.flashMs = 0;
    engine.itemShop.recoilMs = 0;
    engine.rescueBoost.armed = false;
    engine.rescueBoost.orbActive = false;
    engine.rescueBoost.splatMs = 0;
    engine.rescueBoost.recoilMs = 0;
    engine.rescueBoost.trail.length = 0;
    engine.plunger.pullRatio = 0;
    engine.plunger.visualPullRatio = 0;
    engine.plunger.isDragging = false;
    engine.plunger.blastMs = 0;
    engine.plungerGateOpen = true;
    engine.spinner.angularVelocity = 0;
    engine.spinner.flashMs = 0;
    engine.kickbacks[0].flashMs = 0;
    engine.kickbacks[1].flashMs = 0;
    engine.kickbacks[0].upgradeFlashMs = 0;
    engine.kickbacks[1].upgradeFlashMs = 0;
    engine.leftFlipper.currentAngle = engine.leftFlipper.restAngle;
    engine.rightFlipper.currentAngle = engine.rightFlipper.restAngle;
    engine.upperLeftFlipper.currentAngle = engine.upperLeftFlipper.restAngle;
    engine.upperRightFlipper.currentAngle = engine.upperRightFlipper.restAngle;
    for (const lane of engine.topLanes) {
      lane.lit = false;
      lane.flashMs = 0;
    }
    for (const b of engine.bumpers) {
      b.flashMs = 0;
    }
    evoController.reset();
  }

  private setBall(
    sb: Sandbox,
    x: number,
    y: number,
    vx: number,
    vy: number,
    rollPhase: number,
    rollAngle: number,
  ): void {
    Matter.Body.setPosition(sb.engine.ball, { x, y });
    Matter.Body.setVelocity(sb.engine.ball, { x: vx, y: vy });
    sb.engine.ballRollPhase = rollPhase;
    sb.engine.ballRollAngle = rollAngle;
  }

  private blitPlayfieldCrop(
    dstCtx: CanvasRenderingContext2D,
    sb: Sandbox,
    cropX: number,
    cropY: number,
    cropW: number,
    cropH: number,
    dstX: number,
    dstY: number,
    dstW: number,
    dstH: number,
    dpr: number,
    extraWorldDraw?: (ctx: CanvasRenderingContext2D) => void,
  ): void {
    const camY = Math.max(0, Math.min(MAX_CAMERA_Y, Math.round(cropY - 12)));
    sb.camera.cameraY = camY;
    sb.camera.shakeX = 0;
    sb.camera.shakeY = 0;

    const offCtx = sb.offCtx;
    offCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    offCtx.imageSmoothingEnabled = true;
    offCtx.imageSmoothingQuality = 'high';
    sb.playfieldRenderer.render(offCtx, sb.engine, sb.state, sb.camera);

    if (extraWorldDraw) {
      offCtx.save();
      offCtx.beginPath();
      offCtx.rect(0, HUD_HEIGHT, CANVAS_WIDTH, CANVAS_HEIGHT - HUD_HEIGHT);
      offCtx.clip();
      offCtx.translate(0, HUD_HEIGHT - camY);
      extraWorldDraw(offCtx);
      offCtx.restore();
    }

    const sx = cropX * dpr;
    const sy = (HUD_HEIGHT + (cropY - camY)) * dpr;
    const sw = cropW * dpr;
    const sh = cropH * dpr;

    dstCtx.save();
    dstCtx.beginPath();
    dstCtx.roundRect(dstX, dstY, dstW, dstH, 5);
    dstCtx.clip();
    dstCtx.drawImage(sb.offscreen, sx, sy, sw, sh, dstX, dstY, dstW, dstH);
    dstCtx.strokeStyle = '#2c4c7a';
    dstCtx.lineWidth = 1.5;
    dstCtx.strokeRect(dstX + 0.5, dstY + 0.5, dstW - 1, dstH - 1);
    dstCtx.restore();
  }

  private drawPill(
    ctx: CanvasRenderingContext2D,
    text: string,
    cx: number,
    cy: number,
    accent: string,
    bg = 'rgba(7, 15, 29, 0.90)',
  ): void {
    ctx.save();
    ctx.font = '900 9.5px ui-monospace, Menlo, Consolas, monospace';
    const textW = ctx.measureText(text).width;
    const pw = Math.ceil(textW + 12);
    const ph = 17;
    const px = Math.round(cx - pw / 2);
    const py = Math.round(cy - ph / 2);
    ctx.fillStyle = bg;
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(px, py, pw, ph, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = accent;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, Math.round(cx), Math.round(cy + 0.5));
    ctx.restore();
  }

  // Page 0: Flippers & Cradle Catches
  private renderFlippersPage(
    ctx: CanvasRenderingContext2D,
    sb: Sandbox,
    width: number,
    height: number,
    elapsedMs: number,
    dpr: number,
  ): void {
    const loopT = (elapsedMs % 4400) / 4400;
    const lf = sb.engine.leftFlipper;

    let bx = 56;
    let by = 706;
    let vx = 1;
    let vy = 4;
    let label = 'HOLD LEFT: CRADLE';
    let labelColor = '#7EE8F2';
    let showAimLine = false;
    let leftZoneActive = true;

    if (loopT < 0.30) {
      const k = easeInOutSine(loopT / 0.30);
      bx = lerp(56, 108, k);
      by = lerp(704, 780, k);
      lf.currentAngle = lerp(lf.restAngle, lf.activeAngle, clamp01(loopT / 0.16));
    } else if (loopT < 0.58) {
      bx = 109 + Math.sin((loopT - 0.3) * 18) * 0.5;
      by = 780;
      vx = 0;
      vy = 0;
      lf.currentAngle = lf.activeAngle;
      label = 'CRADLED! AIM SHOT';
      labelColor = '#FFE066';
      showAimLine = true;
    } else if (loopT < 0.66) {
      const k = (loopT - 0.58) / 0.08;
      lf.currentAngle = lerp(lf.activeAngle, lf.restAngle * 0.45, k);
      bx = 114;
      by = 785;
      leftZoneActive = false;
    } else {
      const k = easeOutCubic((loopT - 0.66) / 0.34);
      lf.currentAngle = lerp(lf.restAngle * 0.45, lf.activeAngle, clamp01(k * 3.5));
      bx = lerp(118, 212, k);
      by = lerp(780, 694, k);
      vx = 6;
      vy = -10;
      label = 'SWEET-SPOT LAUNCH!';
      labelColor = '#8CE6A8';
    }

    this.setBall(sb, bx, by, vx, vy, elapsedMs * 0.015, elapsedMs * 0.008);
    this.blitPlayfieldCrop(ctx, sb, 16, 682, 290, 166, 0, 0, width, height, dpr);

    // Subtle touch zone indicator on left side when cradling/firing
    if (leftZoneActive) {
      ctx.save();
      ctx.strokeStyle = 'rgba(126, 232, 242, 0.45)';
      ctx.setLineDash([4, 3]);
      ctx.lineWidth = 1.5;
      ctx.strokeRect(4, 4, width * 0.46, height - 8);
      ctx.restore();
    }

    if (showAimLine) {
      const sx = ((bx - 16) / 290) * width;
      const sy = ((by - 682) / 166) * height;
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 224, 102, 0.75)';
      ctx.setLineDash([5, 4]);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + 92, sy - 86);
      ctx.stroke();
      ctx.restore();
    }

    this.drawPill(ctx, label, width * 0.5, 16, labelColor);
  }

  // Page 1: Plunger, Rescue Boost & Nudge
  private renderPlungerNudgePage(
    ctx: CanvasRenderingContext2D,
    sb: Sandbox,
    width: number,
    height: number,
    elapsedMs: number,
    dpr: number,
  ): void {
    const gap = 6;
    const pw = Math.floor((width - gap) / 2);
    const loopT = (elapsedMs % 5200) / 5200;

    // Left panel: Full analog pull & launch
    if (loopT < 0.56) {
      const pull = easeInOutSine(loopT / 0.56) * 0.92;
      sb.engine.plunger.pullRatio = pull;
      sb.engine.plunger.visualPullRatio = pull;
      sb.engine.plunger.isDragging = true;
      this.setBall(sb, BALL_CONFIG.spawnX, 794 + pull * 46, 0, 0, 0, 0);
    } else {
      const k = easeOutCubic((loopT - 0.56) / 0.44);
      sb.engine.plunger.pullRatio = 0;
      sb.engine.plunger.visualPullRatio = 0;
      sb.engine.plunger.blastMs = k < 0.35 ? 160 : 0;
      this.setBall(sb, BALL_CONFIG.spawnX, lerp(792, 690, k), 0, -16, elapsedMs * 0.02, 0);
    }
    this.blitPlayfieldCrop(ctx, sb, 222, 694, 132, 168, 0, 0, pw, height, dpr);
    this.drawPill(ctx, loopT < 0.56 ? 'DRAG PLUNGER' : 'FULL LAUNCH!', pw * 0.5, 16, '#FFE066');

    // Right panel: Weak pull rescued by Rescue Boost chute tap + Nudge cue
    this.resetSandboxState(sb);
    const rX = pw + gap;
    if (loopT < 0.48) {
      const k = easeOutCubic(loopT / 0.48);
      const y = lerp(742, 646, k);
      sb.engine.rescueBoost.armed = true;
      this.setBall(sb, BALL_CONFIG.spawnX, y, 0, -1.5, elapsedMs * 0.01, 0);
    } else {
      const k = easeOutCubic((loopT - 0.48) / 0.52);
      const y = lerp(646, 560, k);
      sb.engine.rescueBoost.orbActive = k < 0.45;
      sb.engine.rescueBoost.orbX = BALL_CONFIG.spawnX;
      sb.engine.rescueBoost.orbY = lerp(740, 646, clamp01(k / 0.35));
      sb.engine.rescueBoost.splatMs = k > 0.28 && k < 0.72 ? 150 : 0;
      sb.engine.rescueBoost.splatX = BALL_CONFIG.spawnX;
      sb.engine.rescueBoost.splatY = 646;
      sb.engine.rescueBoost.recoilMs = k < 0.3 ? 160 : 0;
      this.setBall(sb, BALL_CONFIG.spawnX, y, 0, -18, elapsedMs * 0.025, 0);
    }
    this.blitPlayfieldCrop(ctx, sb, 222, 568, 132, 168, rX, 0, pw, height, dpr);
    this.drawPill(
      ctx,
      loopT < 0.48 ? 'WEAK PULL? TAP!' : 'RESCUE BOOST SAVE!',
      rX + pw * 0.5,
      16,
      '#D8BCFF',
    );
    this.drawPill(ctx, 'NUDGE ▲ · 3=TILT', rX + pw * 0.5, height - 14, '#FFA488');
  }

  // Page 2: Spinner & Outlane Kickbacks
  private renderSpinnerKickbackPage(
    ctx: CanvasRenderingContext2D,
    sb: Sandbox,
    width: number,
    height: number,
    elapsedMs: number,
    dpr: number,
  ): void {
    const gap = 6;
    const pw = Math.floor((width - gap) / 2);
    const loopT = (elapsedMs % 4600) / 4600;

    // Left panel: Spinner Pass 1
    sb.engine.spinner.angleRad = elapsedMs * 0.024;
    sb.engine.spinner.angularVelocity = loopT > 0.25 ? 1.8 : 0.2;
    sb.engine.spinner.flashMs = loopT > 0.25 && loopT < 0.65 ? 120 : 0;
    sb.state.spinnerCharge = loopT < 0.25 ? 0 : Math.min(100, Math.round(((loopT - 0.25) / 0.35) * 100));
    const sy = lerp(388, 282, loopT);
    this.setBall(sb, 38, sy, 0, -12, elapsedMs * 0.02, 0);
    this.blitPlayfieldCrop(ctx, sb, 4, 274, 118, 132, 0, 0, pw, height, dpr);
    this.drawPill(ctx, 'PASS 1: RIP SPINNER', pw * 0.5, 16, '#7EE8F2');

    // Right panel: Outlane Kickback armed & saving drain
    this.resetSandboxState(sb);
    sb.state.spinnerCharge = 100;
    const rX = pw + gap;
    let ky = 708;
    let kvy = 6;
    if (loopT < 0.46) {
      const k = easeInOutSine(loopT / 0.46);
      ky = lerp(696, 760, k);
    } else {
      const k = easeOutCubic((loopT - 0.46) / 0.54);
      ky = lerp(760, 686, k);
      kvy = -14;
      sb.engine.kickbacks[0].flashMs = k < 0.5 ? 200 : 0;
    }
    this.setBall(sb, 26, ky, 0, kvy, elapsedMs * 0.02, 0);
    this.blitPlayfieldCrop(ctx, sb, 4, 686, 118, 132, rX, 0, pw, height, dpr);
    this.drawPill(
      ctx,
      loopT < 0.46 ? 'KICKBACKS ARMED!' : 'OUTLANE SAVED!',
      rX + pw * 0.5,
      16,
      '#8CE6A8',
    );
  }

  // Page 3: Combos, Ball Stages & Easy Mode
  private renderCombosStagesPage(
    ctx: CanvasRenderingContext2D,
    sb: Sandbox,
    width: number,
    height: number,
    elapsedMs: number,
    dpr: number,
  ): void {
    const topH = 112;
    const loopT = (elapsedMs % 4800) / 4800;
    const activeStage = Math.floor(loopT * 4) % 4;
    sb.state.ballColorIndex = activeStage;

    const litCount = 1 + (Math.floor(loopT * 5) % 4);
    for (let i = 0; i < sb.engine.topLanes.length; i++) {
      sb.engine.topLanes[i].lit = i < litCount;
      sb.engine.topLanes[i].flashMs = i === litCount - 1 ? 140 : 0;
    }
    const activeBumper = Math.floor(loopT * 6) % sb.engine.bumpers.length;
    if (sb.engine.bumpers[activeBumper]) {
      sb.engine.bumpers[activeBumper].flashMs = 130;
    }

    const bx = 136 + Math.sin(loopT * Math.PI * 4) * 34;
    const by = 148 + Math.cos(loopT * Math.PI * 6) * 28;
    this.setBall(sb, bx, by, 4, -4, elapsedMs * 0.02, elapsedMs * 0.01);
    this.blitPlayfieldCrop(ctx, sb, 44, 52, 236, 162, 0, 0, width, topH, dpr);
    this.drawPill(ctx, 'CREW SYNC + COMBOS → 16X', 94, 15, '#FFE066');
    this.drawPill(ctx, '★ EASY MODE', width - 52, 15, '#8CE6A8');

    // Bottom live 3D Ball Stage strip rendered via real BallRenderer
    const barY = topH + 4;
    const barH = height - barY;
    ctx.fillStyle = '#0a1628';
    ctx.strokeStyle = '#2c4c7a';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(0.5, barY + 0.5, width - 1, barH - 1, 5);
    ctx.fill();
    ctx.stroke();

    const labels = ['FORM 1X', 'STORM 2X', 'NORM 3X', 'PERF 4X'];
    const colW = width / 4;
    for (let i = 0; i < 4; i++) {
      const cx = colW * (i + 0.5);
      const cy = barY + 18;
      const isSelected = i === activeStage;
      if (isSelected) {
        ctx.fillStyle = 'rgba(255, 224, 102, 0.14)';
        ctx.strokeStyle = '#FFE066';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.roundRect(colW * i + 4, barY + 4, colW - 8, barH - 8, 4);
        ctx.fill();
        ctx.stroke();
      }
      drawPinball(ctx, {
        x: cx,
        y: cy,
        vx: 0,
        vy: 0,
        ballRollAngle: elapsedMs * 0.002 + i * 0.4,
        ballRollPhase: elapsedMs * 0.004 + i * 0.8,
        theme: BALL_COLOR_THEMES[i],
      });
      ctx.font = '900 8.5px ui-monospace, Menlo, Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = isSelected ? '#FFE066' : '#DCE6F5';
      ctx.fillText(labels[i], cx, barY + barH - 10);
    }
  }

  // Page 4: Wild Catch & TTP Escalation
  private renderCatchEvoPage(
    ctx: CanvasRenderingContext2D,
    sb: Sandbox,
    width: number,
    height: number,
    elapsedMs: number,
    dpr: number,
  ): void {
    const gap = 6;
    const pw = Math.floor((width - gap) / 2);
    const loopT = (elapsedMs % 5200) / 5200;

    // Left panel: Table1 Wild Catch Bay with CenterFloat (and Variant shimmer on 2nd half)
    sb.engine.catchMode.phase = 'ACTIVE';
    sb.engine.catchMode.speciesId = 't1_26';
    sb.engine.catchMode.isVariant = loopT > 0.5;
    sb.engine.catchMode.hits = Math.min(3, Math.floor(loopT * 4));
    sb.engine.catchMode.timeRemainingMs = Math.round((1 - loopT * 0.55) * 30000);
    sb.engine.catchMode.flashMs = (loopT * 4) % 1 < 0.2 ? 120 : 0;

    const hitPhase = loopT * 3;
    const angle = hitPhase * Math.PI * 2;
    const bx = 161 + Math.cos(angle) * 34;
    const by = 466 + Math.sin(angle) * 28;
    this.setBall(sb, bx, by, -Math.sin(angle) * 8, Math.cos(angle) * 8, elapsedMs * 0.02, angle);
    this.blitPlayfieldCrop(ctx, sb, 92, 396, 138, 142, 0, 0, pw, height, dpr);
    this.drawPill(
      ctx,
      sb.engine.catchMode.isVariant ? 'PRISMATIC WILD CATCH!' : '3× SKYWAY → CATCH',
      pw * 0.5,
      16,
      sb.engine.catchMode.isVariant ? '#FFE066' : '#7EE8F2',
    );

    // Right panel: TTP Orb Hunt & Silhouette Escalation Morph
    this.resetSandboxState(sb);
    const rX = pw + gap;
    if (loopT < 0.55) {
      const k = loopT / 0.55;
      sb.evoController.phase = 'HUNTING';
      sb.evoController.candidate = {
        tableId: 'table1',
        fromId: 't1_01',
        fromName: TABLE1_SPECIMEN_BY_ID.t1_01.name,
        toId: 't1_02',
        toName: TABLE1_SPECIMEN_BY_ID.t1_02.name,
        isVariant: false,
        isNewUpgrade: true,
      };
      const collected = k > 0.72;
      sb.evoController.orbs = [
        {
          id: 1,
          x: 161,
          y: 458,
          collected,
          collectFlashMs: collected ? Math.max(0, 450 - (k - 0.72) * 1600) : 0,
          phaseOffset: 0,
        },
      ];
      sb.evoController.elapsedMs = elapsedMs;
      const orbBallX = lerp(110, 176, clamp01(k / 0.85));
      const orbBallY = lerp(512, 446, clamp01(k / 0.85));
      this.setBall(sb, orbBallX, orbBallY, 5, -6, elapsedMs * 0.02, 0);

      this.blitPlayfieldCrop(ctx, sb, 92, 396, 138, 142, rX, 0, pw, height, dpr, (offCtx) => {
        sb.evoRenderer.render(offCtx, sb.evoController, sb.camera, true);
      });
    } else {
      const k = (loopT - 0.55) / 0.45;
      this.setBall(sb, 120, 520, 0, 0, 0, 0);
      this.blitPlayfieldCrop(ctx, sb, 92, 396, 138, 142, rX, 0, pw, height, dpr, (offCtx) => {
        const upgraded = k > 0.55;
        const flashSil = !upgraded && Math.floor(elapsedMs / 95) % 2 === 0;
        offCtx.save();
        offCtx.fillStyle = 'rgba(10, 22, 42, 0.88)';
        offCtx.strokeStyle = upgraded ? '#8CE6A8' : '#FFE066';
        offCtx.lineWidth = 2.5;
        offCtx.beginPath();
        offCtx.arc(161, 466, 36, 0, Math.PI * 2);
        offCtx.fill();
        offCtx.stroke();
        drawSpecimenSprite(offCtx, upgraded ? 't1_02' : 't1_01', {
          x: 161,
          y: 468,
          scale: 1.55,
          silhouette: flashSil,
          now: elapsedMs,
        });
        offCtx.restore();
      });
    }
    this.drawPill(ctx, 'TTP ORBS → ESCALATE!', rX + pw * 0.5, 16, '#8CE6A8');
  }

  // Page 5: Table Bosses & Cave Boss Arenas
  private renderBossesPage(
    ctx: CanvasRenderingContext2D,
    sb: Sandbox,
    width: number,
    height: number,
    elapsedMs: number,
    dpr: number,
  ): void {
    const gap = 6;
    const pw = Math.floor((width - gap) / 2);
    const loopT = (elapsedMs % 5000) / 5000;

    // Left panel: TableBoss1 Main Table Boss
    const vb = sb.engine.tableBoss1Boss;
    vb.phase = 'ACTIVE';
    vb.emergeProgress = 1;
    vb.hits = 2;
    vb.x = 161 + Math.sin(loopT * Math.PI * 2) * 32;
    vb.y = 520;
    vb.wavePhase = elapsedMs * 0.006;
    vb.flashMs = loopT > 0.42 && loopT < 0.56 ? 120 : 0;
    vb.projectiles = [
      {
        x: vb.x - 16,
        y: vb.y + 34 + (loopT * 40) % 36,
        vx: -0.5,
        vy: 2.2,
        radius: 6,
        lifeMs: 900,
        maxLifeMs: 1200,
        hitBall: false,
      },
    ];
    this.setBall(sb, vb.x + 12, lerp(602, 542, Math.abs(Math.sin(loopT * Math.PI * 2))), 0, -9, elapsedMs * 0.02, 0);
    this.blitPlayfieldCrop(ctx, sb, 82, 446, 158, 168, 0, 0, pw, height, dpr);
    this.drawPill(ctx, '3× HYDRO → TABLEBOSS1', pw * 0.5, 16, '#7EE8F2');

    // Right panel: Cave Boss Arena (Abyssal Boss1Core)
    const rX = pw + gap;
    const arena = sb.engine.bossArena;
    const prevConfig = arena.config;
    const prevPhase = arena.phase;
    const prevHp = arena.hp;
    const prevMaxHp = arena.maxHp;
    const prevTimer = arena.timeRemainingMs;
    const prevWhirl = arena.boss.whirlpoolActiveMs;
    const prevBx = arena.boss.x;
    const prevBy = arena.boss.y;
    const prevGuard = arena.boss.guardActive;

    arena.config = BOSS_ARENA_CONFIGS.table1 ?? null;
    arena.phase = 'ACTIVE';
    arena.hp = 8;
    arena.maxHp = 12;
    arena.timeRemainingMs = 46000;
    arena.boss.whirlpoolActiveMs = 4000;
    arena.boss.x = 180 + Math.sin(loopT * Math.PI * 2) * 44;
    arena.boss.y = 204 + Math.cos(loopT * Math.PI * 4) * 14;
    arena.boss.animPhase = elapsedMs * 0.005;
    arena.boss.guardActive = loopT < 0.45;
    arena.boss.flashMs = loopT > 0.65 && loopT < 0.78 ? 120 : 0;
    Matter.Body.setPosition(arena.ball, {
      x: 180 + Math.sin(loopT * Math.PI * 2) * 26,
      y: lerp(496, 250, Math.abs(Math.sin(loopT * Math.PI * 2))),
    });
    Matter.Body.setVelocity(arena.ball, { x: 2, y: -10 });

    const offCtx = sb.offCtx;
    offCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    offCtx.imageSmoothingEnabled = true;
    offCtx.imageSmoothingQuality = 'high';
    sb.bossArenaRenderer.render(offCtx, arena, sb.state);

    ctx.save();
    ctx.beginPath();
    ctx.roundRect(rX, 0, pw, height, 5);
    ctx.clip();
    ctx.drawImage(
      sb.offscreen,
      26 * dpr,
      118 * dpr,
      308 * dpr,
      364 * dpr,
      rX,
      0,
      pw,
      height,
    );
    ctx.strokeStyle = '#2c4c7a';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(rX + 0.5, 0.5, pw - 1, height - 1);
    ctx.restore();

    arena.config = prevConfig;
    arena.phase = prevPhase;
    arena.hp = prevHp;
    arena.maxHp = prevMaxHp;
    arena.timeRemainingMs = prevTimer;
    arena.boss.whirlpoolActiveMs = prevWhirl;
    arena.boss.x = prevBx;
    arena.boss.y = prevBy;
    arena.boss.guardActive = prevGuard;

    this.drawPill(ctx, 'CAVE BOSS ARENA', rX + pw * 0.5, 16, '#FFA488');
  }

  // Page 6: Item Shop, Tables & Challenges
  private renderMartTablesPage(
    ctx: CanvasRenderingContext2D,
    sb: Sandbox,
    width: number,
    height: number,
    elapsedMs: number,
    dpr: number,
  ): void {
    const gap = 6;
    const lw = Math.floor(width * 0.51);
    const rw = width - lw - gap;
    const loopT = (elapsedMs % 4600) / 4600;

    // Left panel: Real Table1 Item Shop cave & cannon launch
    sb.engine.itemShop.chestOpenProgress = easeInOutSine(Math.sin(loopT * Math.PI));
    sb.engine.itemShop.flashMs = loopT > 0.4 && loopT < 0.7 ? 140 : 0;
    sb.engine.itemShop.recoilMs = loopT > 0.62 && loopT < 0.85 ? 180 : 0;
    if (loopT < 0.62) {
      const k = easeOutCubic(loopT / 0.62);
      this.setBall(sb, lerp(218, 258, k), lerp(196, 152, k), 3, -5, elapsedMs * 0.02, 0);
    } else {
      const k = easeOutCubic((loopT - 0.62) / 0.38);
      this.setBall(sb, lerp(254, 198, k), lerp(158, 212, k), -8, 6, elapsedMs * 0.025, 0);
    }
    this.blitPlayfieldCrop(ctx, sb, 192, 84, 134, 136, 0, 0, lw, height, dpr);
    this.drawPill(ctx, 'TABLE ARMORY', lw * 0.5, 16, '#FFE066');

    // Right panel: 5 Tables + Per-Table Wallet / Daily / Trophies summary
    const rX = lw + gap;
    ctx.save();
    ctx.fillStyle = '#0b1629';
    ctx.strokeStyle = '#2c4c7a';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(rX + 0.5, 0.5, rw - 1, height - 1, 5);
    ctx.fill();
    ctx.stroke();

    ctx.font = '900 9px ui-monospace, Menlo, Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#FFF6C2';
    ctx.fillText('5 TABLES', rX + rw / 2, 16);

    const shortLabels: Record<string, string> = {
      table1: 'T1',
      table2: 'T2',
      table3: 'T3',
      table4: 'T4',
      table5: 'T5',
    };

    const cols = 3;
    TABLE_CATALOG.forEach((spec, idx) => {
      const row = idx < 3 ? 0 : 1;
      const col = idx < 3 ? idx : idx - 3;
      const itemsInRow = row === 0 ? cols : 2;
      const cellW = 38;
      const spacing = 5;
      const rowW = itemsInRow * cellW + (itemsInRow - 1) * spacing;
      const startX = rX + (rw - rowW) / 2;
      const bx = startX + col * (cellW + spacing);
      const by = 27 + row * 31;
      const isLive = spec.status === 'playable';

      ctx.save();
      ctx.fillStyle = isLive ? '#142642' : '#0f1829';
      ctx.strokeStyle = spec.accentColor;
      ctx.lineWidth = isLive ? 1.6 : 1;
      if (!isLive) ctx.setLineDash([3, 2]);
      ctx.beginPath();
      ctx.roundRect(bx, by, cellW, 25, 4);
      ctx.fill();
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.font = '900 7.5px ui-monospace, Menlo, Consolas, monospace';
      ctx.fillStyle = isLive ? '#FFFFFF' : '#8CA4C4';
      ctx.fillText(shortLabels[spec.id] ?? spec.id.toUpperCase(), bx + cellW / 2, by + 10);
      ctx.font = '900 6.5px ui-monospace, Menlo, Consolas, monospace';
      ctx.fillStyle = isLive ? '#8CE6A8' : '#7E93B0';
      ctx.fillText(isLive ? 'LIVE' : 'SOON', bx + cellW / 2, by + 19);
      ctx.restore();
    });

    const emblems = [
      { label: 'PER-TABLE CR  WALLET', color: '#FFE066', y: 103 },
      { label: 'DAILY +CR 1,000', color: '#8CE6A8', y: 126 },
      { label: '30 TROPHIES', color: '#7EE8F2', y: 149 },
    ];
    for (const b of emblems) {
      this.drawPill(ctx, b.label, rX + rw / 2, b.y, b.color, '#13233F');
    }

    ctx.restore();
  }
}
