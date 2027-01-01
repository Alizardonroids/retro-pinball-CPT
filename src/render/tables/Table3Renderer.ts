import { CANVAS_WIDTH, HUD_HEIGHT, PLAYFIELD_VIEW_HEIGHT, WORLD_HEIGHT } from '../../config/constants';
import { TABLE_THEMES } from '../../config/palette';
import type { Camera } from '../../game/Camera';
import type { GameState } from '../../game/GameState';
import type { Table3Engine } from '../../game/tables/Table3Engine';
import type { Vec2 } from '../../game/types';
import { drawPinball } from '../BallRenderer';
import { drawCaptureEncounterFrame } from '../CaptureEncounterRenderer';
import { drawCenterStageOrb } from '../CenterStageOrbRenderer';
import { drawCrewSyncCoreIcon, drawCyberRouletteHub } from '../CrewSyncBallSprites';
import { drawSpecimenSprite } from '../SpecimenSpriteRenderer';
import { drawCrispFlipper } from '../FlipperRenderer';
import { drawEmblemBallSaver } from '../EmblemSaverRenderer';
import { drawPixelText, formatTimerClock } from '../PixelFont';
import { drawArcLetterPanel } from '../ArcLetterRenderer';
import { TABLE3_SPECIMEN_BY_ID } from '../../game/Table3CompendiumData';
import {
  drawTable3SpriteFrame,
  resolveFourFrameIndex,
  resolveThreeFrameIndex,
} from './Table3SpriteSheets';
import {
  drawTable3ApronOverlay,
  drawTable3BackdropOverlay,
  preloadTable3Overlays,
} from './Table3OverlayAssets';

export class Table3Renderer {
  constructor() {
    preloadTable3Overlays();
  }

  render(
    ctx: CanvasRenderingContext2D,
    engine: Table3Engine,
    state: GameState,
    camera: Camera,
  ): void {
    const t = TABLE_THEMES.table3;
    const timeSec = engine.elapsedMs / 1000;

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, HUD_HEIGHT, CANVAS_WIDTH, PLAYFIELD_VIEW_HEIGHT);
    ctx.clip();

    ctx.translate(camera.shakeX, HUD_HEIGHT - camera.cameraY + camera.shakeY);

    this.drawFloorAndDecor(ctx, engine, state, timeSec, t);
    this.drawVaultRemoteSwitchTraces(ctx, engine, timeSec);
    this.drawRampFloorShadows(ctx, engine);
    this.drawCenterTeslaRoulette(ctx, engine, state, timeSec);
    this.drawCenterCatchEncounter(ctx, engine, state, timeSec);
    this.drawVoltWarpCircuit(ctx, engine, timeSec);
    this.drawTopCrownAndLanes(ctx, engine, timeSec);
    this.drawCabinetWalls(ctx, engine, timeSec);
    this.drawTeslaVaultAndMart(ctx, engine, timeSec);
    this.drawVaultRemoteSwitchPads(ctx, engine, timeSec);
    this.drawTowerCoreTower(ctx, engine, timeSec);
    this.drawDropBankAndSpinner(ctx, engine, state, timeSec);
    this.drawBumpersAndZapSlants(ctx, engine, timeSec);
    this.drawLowerBayAndKickbacks(ctx, engine, state, timeSec);
    this.drawTable3SignatureActors(ctx, engine, state, timeSec);
    this.drawSweepCLoop(ctx, engine, timeSec);
    this.drawCapacitorPlungerChute(ctx, engine, timeSec);
    this.drawFlippers(ctx, engine, timeSec);
    this.drawWireformBase(ctx, engine, state, timeSec);
    this.drawTowerCoreTowerOrb(ctx, engine, timeSec);
    this.drawBalls(ctx, engine, state);
    this.drawDynamoBossOverlay(ctx, engine, timeSec);
    this.drawSkywayBoss(ctx, engine, state);
    this.drawWireformOverlay(ctx, engine, state, timeSec);
    this.drawLightningArcsAndEffects(ctx, engine, state, timeSec);
    this.drawApronForeground(ctx);

    ctx.restore();

    if (engine.shouldShowFeatureLegend()) {
      this.drawFeatureLegendCard(ctx);
    }
  }

  private drawFloorAndDecor(
    ctx: CanvasRenderingContext2D,
    engine: Table3Engine,
    state: GameState,
    timeSec: number,
    t: typeof TABLE_THEMES.table3,
  ): void {
    // Clean-Room DFIR Forensics Lab hybrid backdrop overlay (procedural ESD fallback while decoding)
    const drewBackdrop = drawTable3BackdropOverlay(ctx, CANVAS_WIDTH, WORLD_HEIGHT);
    if (!drewBackdrop) {
      const bg = ctx.createLinearGradient(0, 0, 0, WORLD_HEIGHT);
      bg.addColorStop(0, '#0B101D');
      bg.addColorStop(0.5, t.base);
      bg.addColorStop(1, '#080C17');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, CANVAS_WIDTH, WORLD_HEIGHT);

      // Clean-room anti-static ESD tile grid
      ctx.strokeStyle = 'rgba(22, 36, 64, 0.72)';
      ctx.lineWidth = 1;
      for (let y = 40; y < WORLD_HEIGHT; y += 32) {
        ctx.beginPath();
        ctx.moveTo(14, y);
        ctx.lineTo(312, y);
        ctx.stroke();
      }
      for (let x = 36; x < 312; x += 36) {
        ctx.beginPath();
        ctx.moveTo(x, 120);
        ctx.lineTo(x, 820);
        ctx.stroke();
      }
    }

    // Subtle ambient forensic trace buses feeding the center scanner dais
    const pulse = 0.20 + 0.12 * Math.sin(timeSec * 3.0);
    ctx.strokeStyle = `rgba(62, 196, 212, ${pulse.toFixed(2)})`;
    ctx.lineWidth = 1.4;
    const traces: Vec2[][] = [
      [{ x: 34, y: 536 }, { x: 84, y: 492 }, { x: 161, y: 480 }],
      [{ x: 178, y: 312 }, { x: 178, y: 378 }, { x: 161, y: 455 }],
    ];
    for (const tr of traces) {
      ctx.beginPath();
      tr.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.stroke();
    }

    // Center TABLE 3 Pinball emblem + radiating EMBLEM 03 watermark
    const cx = 161;
    const cy = 480;
    const radial = ctx.createRadialGradient(cx, cy, 8, cx, cy, 88);
    radial.addColorStop(0, 'rgba(242, 201, 76, 0.22)');
    radial.addColorStop(0.6, 'rgba(92, 225, 230, 0.08)');
    radial.addColorStop(1, 'rgba(18, 24, 38, 0)');
    ctx.fillStyle = radial;
    ctx.beginPath();
    ctx.arc(cx, cy, 88, 0, Math.PI * 2);
    ctx.fill();

    // 8-Point Embossed EMBLEM 03 Star Watermark
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(timeSec * 0.08);
    ctx.beginPath();
    for (let i = 0; i < 16; i++) {
      const r = i % 2 === 0 ? 54 : 26;
      const a = (i * Math.PI) / 8;
      const px = Math.cos(a) * r;
      const py = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = 'rgba(242, 201, 76, 0.08)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(242, 201, 76, 0.28)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();

    // Shared clean Table1-style center Pinball stage graphic (layered over EMBLEM 03 star)
    drawCenterStageOrb(ctx, {
      cx,
      cy,
      radius: 52,
      theme: state.getBallColorTheme(),
      recessColor: '#0D1526',
      rimColor: '#D9A834',
      outlineColor: '#0B101D',
    });

    // Frenzy shimmer border if 2X Containment Frenzy is active
    if (state.frenzyRemainingMs > 0) {
      const fPulse = 0.35 + 0.3 * Math.sin(timeSec * 12);
      ctx.strokeStyle = `rgba(62, 196, 212, ${fPulse.toFixed(2)})`;
      ctx.lineWidth = 4;
      ctx.strokeRect(14, 18, 300, 840);
      drawPixelText(
        ctx,
        `2X CONTAIN ${formatTimerClock(state.frenzyRemainingMs, 0)}`,
        cx,
        544,
        '#72F2FA',
        1,
        'center',
        '#0B101D',
      );
    }

    // 8-Segment High-Contrast IMG (Disk Imaging) Gauge along left mid-wall
    const gx = 16;
    const gy = 404;
    const segs = 8;
    const filled = Math.round((state.spinnerCharge / 100) * segs);
    drawPixelText(ctx, 'IMG', gx + 10, gy - 12, '#F2C94C', 1, 'center', '#0B101D');
    for (let i = 0; i < segs; i++) {
      const sy = gy + (segs - 1 - i) * 10;
      const isLit = i < filled;
      ctx.fillStyle = isLit ? (state.spinnerCharge >= 100 ? '#3EC4D4' : '#F2C94C') : '#162440';
      ctx.fillRect(gx + 3, sy, 14, 7);
      ctx.strokeStyle = '#0B101D';
      ctx.lineWidth = 1;
      ctx.strokeRect(gx + 3, sy, 14, 7);
    }

    void engine;
  }

  private drawTopCrownAndLanes(
    ctx: CanvasRenderingContext2D,
    engine: Table3Engine,
    timeSec: number,
  ): void {
    // Top Tesla Arc Crown above V-O-L-T
    const capPulse = 0.55 + 0.35 * Math.sin(timeSec * 7);
    ctx.save();
    ctx.fillStyle = '#1B253A';
    ctx.strokeStyle = '#F2C94C';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(180, 36, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = `rgba(92, 225, 230, ${capPulse.toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(180, 36, 7, 0, Math.PI * 2);
    ctx.fill();

    // 5 Physical V-O-L-T copper/cyan lane dividers
    for (const d of engine.topLaneDividers) {
      ctx.strokeStyle = '#070B14';
      ctx.lineWidth = 7;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(d.a.x, d.a.y);
      ctx.lineTo(d.b.x, d.b.y);
      ctx.stroke();

      ctx.strokeStyle = '#D9A834';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(d.a.x, d.a.y);
      ctx.lineTo(d.b.x, d.b.y);
      ctx.stroke();
    }

    // Live Railgun Slot Aiming Indicator (tracks Volt-Warp rides/bursts -> plunger pull -> committed capacitorLaunch -> skillShot target)
    const warpTargetLanes = new Set<number>();
    for (const ride of engine.voltWarp.rides) {
      warpTargetLanes.add(ride.targetLane);
    }
    for (const burst of engine.voltWarp.exitBursts) {
      warpTargetLanes.add(burst.targetLane);
    }
    const hasWarpTargets = warpTargetLanes.size > 0;

    const isCommitted =
      engine.capacitorLaunch.active ||
      (engine.capacitorLaunchArmed && !engine.isBallInPlungerLane());
    const pull = engine.getEffectivePlungerPull();
    const isAiming =
      !hasWarpTargets &&
      !isCommitted &&
      engine.plungerIsDragging &&
      pull > 0.04 &&
      engine.isBallInPlungerLane();
    const aimedLane = isCommitted
      ? engine.capacitorLaunch.targetLane
      : isAiming
        ? engine.getVoltLaneForPower(pull)
        : -1;
    const blinkTick = Math.floor(timeSec * 8) % 2 === 0;

    // Electric conduit beam(s) from crown emitter (218, 56) during Volt-Warp
    if (hasWarpTargets) {
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (const laneIdx of warpTargetLanes) {
        const wLane = engine.topLanes[laneIdx];
        if (!wLane) continue;
        ctx.strokeStyle = blinkTick ? '#FFF8CC' : '#72F2FA';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(218, 56);
        if (laneIdx <= 1) {
          ctx.lineTo(180, 52);
        }
        ctx.lineTo(wLane.x, wLane.y - 12);
        ctx.stroke();
      }
      ctx.restore();
    } else {
      // Conduit beam from Tesla Arc Crown (180, 36) to the aimed (or active skill shot) ML/CL/NA/HA slot
      const beamTargetIdx =
        aimedLane >= 0 ? aimedLane : engine.skillShotActive ? engine.skillShotLane : -1;
      const beamLane = beamTargetIdx >= 0 ? engine.topLanes[beamTargetIdx] : null;
      if (beamLane) {
        const isAimBeam = aimedLane >= 0;
        const isLockedBeam =
          isAimBeam && engine.skillShotActive && aimedLane === engine.skillShotLane;
        ctx.save();
        ctx.strokeStyle = isLockedBeam
          ? blinkTick
            ? '#FFF8CC'
            : '#FFE066'
          : isAimBeam
            ? blinkTick
              ? '#E4FFFF'
              : '#5CE1E6'
            : 'rgba(242, 201, 76, 0.55)';
        ctx.lineWidth = isAimBeam ? 2.4 : 1.6;
        if (!isAimBeam) ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(180, 48);
        ctx.lineTo(beamLane.x, beamLane.y - 12);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }
    }

    // ML-CL-NA-HA Medallions
    for (const lane of engine.topLanes) {
      const isWarpTarget = warpTargetLanes.has(lane.index);
      const isSkill = !hasWarpTargets && engine.skillShotActive && lane.index === engine.skillShotLane;
      const isAimed = isWarpTarget || lane.index === aimedLane;
      const isLockedOn = !isWarpTarget && lane.index === aimedLane && isSkill;
      const isSecondarySkillHint = isSkill && aimedLane >= 0 && !isAimed;
      const isIdleSkill = isSkill && aimedLane < 0;
      const shouldBlink = isAimed || isIdleSkill;
      const blink = shouldBlink && blinkTick;

      // Crisp outer targeting halo ring
      if (isAimed || isSkill) {
        ctx.beginPath();
        ctx.arc(lane.x, lane.y, 13.2, 0, Math.PI * 2);
        ctx.strokeStyle = isSecondarySkillHint
          ? 'rgba(242, 201, 76, 0.72)'
          : isLockedOn
            ? blinkTick
              ? '#FFF8CC'
              : '#FFE066'
            : isWarpTarget
              ? blinkTick
                ? '#FFE066'
                : '#72F2FA'
              : isAimed
                ? blinkTick
                  ? '#E4FFFF'
                  : '#72F2FA'
                : blinkTick
                  ? '#FFE066'
                  : 'rgba(242, 201, 76, 0.5)';
        ctx.lineWidth = isSecondarySkillHint ? 1.5 : isAimed ? 2.4 : 1.6;
        ctx.stroke();

        // Downward golden/cyan indicator triangle right above the targeted slot
        if (isAimed || isIdleSkill) {
          const arrowX = Math.round(lane.x);
          const arrowY = Math.round(lane.y - 16);
          ctx.fillStyle = isLockedOn
            ? blinkTick
              ? '#FFF8CC'
              : '#FFE066'
            : isWarpTarget
              ? blinkTick
                ? '#FFE066'
                : '#72F2FA'
              : isAimed
                ? blinkTick
                  ? '#E4FFFF'
                  : '#72F2FA'
                : '#FFE066';
          ctx.strokeStyle = '#070B14';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(arrowX, arrowY + 4);
          ctx.lineTo(arrowX - 4, arrowY - 2);
          ctx.lineTo(arrowX + 4, arrowY - 2);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
      }

      ctx.beginPath();
      ctx.arc(lane.x, lane.y, 10, 0, Math.PI * 2);
      ctx.fillStyle = lane.lit
        ? '#F2C94C'
        : isLockedOn
          ? blink
            ? '#FFF8CC'
            : '#FFE066'
          : isWarpTarget
            ? blink
              ? '#FFE066'
              : '#5CE1E6'
            : isAimed
              ? blink
                ? '#E4FFFF'
                : '#5CE1E6'
              : isIdleSkill && blink
                ? '#FFE066'
                : '#162036';
      ctx.fill();
      ctx.strokeStyle =
        lane.lit || isAimed || isIdleSkill
          ? '#FFF8CC'
          : isSecondarySkillHint
            ? '#F2C94C'
            : '#3B5282';
      ctx.lineWidth = 1.6;
      ctx.stroke();

      drawPixelText(
        ctx,
        lane.label,
        lane.x,
        lane.y - 3,
        lane.lit || isAimed || (isIdleSkill && blink)
          ? '#070B14'
          : isSecondarySkillHint
            ? '#FFE066'
            : '#A8B7CC',
        1,
        'center',
      );
    }
    ctx.restore();
  }

  private drawCabinetWalls(
    ctx: CanvasRenderingContext2D,
    engine: Table3Engine,
    timeSec: number,
  ): void {
    ctx.save();
    // Outer steel cabinet rim & upper dome
    ctx.strokeStyle = '#3B5282';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(12, 860);
    ctx.lineTo(12, 180);
    ctx.ellipse(180, 180, 168, 166, 0, Math.PI, Math.PI * 2);
    ctx.lineTo(348, 860);
    ctx.stroke();

    // Inner brushed-gold trim line
    ctx.strokeStyle = 'rgba(242, 201, 76, 0.45)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(14, 860);
    ctx.lineTo(14, 180);
    ctx.ellipse(180, 180, 166, 164, 0, Math.PI, Math.PI * 2);
    ctx.lineTo(346, 860);
    ctx.stroke();

    // Plunger lane divider wall (x = 315)
    ctx.fillStyle = '#233252';
    ctx.fillRect(310, 194, 10, 680);
    ctx.strokeStyle = '#5CE1E6';
    ctx.lineWidth = 1;
    ctx.strokeRect(310.5, 194.5, 9, 679);

    // One-Way Breaker Gate (hinged at 314, 198 -> 349, 142)
    ctx.save();
    ctx.translate(314, 198);
    const openAngle = -engine.plungerGateAnim * 0.72;
    ctx.rotate(openAngle);
    ctx.strokeStyle =
      engine.plungerGateFlashMs > 0
        ? '#FFF8CC'
        : engine.plungerGateOpen
          ? '#5CE1E6'
          : '#F2C94C';
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(35, -56);
    ctx.stroke();
    ctx.fillStyle = '#FFE066';
    ctx.beginPath();
    ctx.arc(0, 0, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Left-orbit vertical ladder conduit framing the Volt Spinner lane (x: 12..56)
    // Styled with twin glowing cyan rails, steel rungs & rounded cyan dome end-cap
    const railX = engine.leftOrbitGuide.a.x;
    const railTopY = engine.leftOrbitGuide.a.y;
    const railBotY = engine.leftOrbitGuide.b.y;
    const railHalfW = 4.6;
    // Deep recessed ladder interior
    ctx.fillStyle = '#0C1824';
    ctx.fillRect(railX - railHalfW, railTopY, railHalfW * 2, railBotY - railTopY);
    // Horizontal cross-rungs along the ladder rail
    ctx.fillStyle = '#26384E';
    for (let ry = railTopY + 6; ry < railBotY - 4; ry += 10) {
      ctx.fillRect(railX - railHalfW + 1, ry, railHalfW * 2 - 2, 2.5);
    }
    // Twin vertical cyan rails with crisp dark outline & bright specular core
    for (const rx of [railX - railHalfW, railX + railHalfW]) {
      ctx.strokeStyle = '#070B14';
      ctx.lineWidth = 4.2;
      ctx.beginPath();
      ctx.moveTo(rx, railTopY);
      ctx.lineTo(rx, railBotY);
      ctx.stroke();
      ctx.strokeStyle = '#5CE1E6';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(rx, railTopY);
      ctx.lineTo(rx, railBotY);
      ctx.stroke();
      ctx.strokeStyle = '#E4FFFF';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(rx, railTopY);
      ctx.lineTo(rx, railBotY);
      ctx.stroke();
    }
    // Rounded glowing cyan dome end-cap with dark steel collar at bottom (56, 388)
    ctx.fillStyle = '#24314A';
    ctx.strokeStyle = '#070B14';
    ctx.lineWidth = 1.6;
    ctx.fillRect(railX - 7, railBotY - 5, 14, 5.5);
    ctx.strokeRect(railX - 7, railBotY - 5, 14, 5.5);
    ctx.beginPath();
    ctx.arc(railX, railBotY, 6, 0, Math.PI);
    ctx.fillStyle = '#5CE1E6';
    ctx.fill();
    ctx.strokeStyle = '#070B14';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.fillStyle = '#E4FFFF';
    ctx.beginPath();
    ctx.arc(railX - 1.5, railBotY + 2, 2.2, 0, Math.PI * 2);
    ctx.fill();

    // Lower inlane/outlane dividers & guide rails (flush to flipper pivots y=790)
    ctx.strokeStyle = '#5CE1E6';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(40, 626);
    ctx.lineTo(40, 754);
    ctx.lineTo(96, 790);
    ctx.moveTo(282, 626);
    ctx.lineTo(282, 754);
    ctx.lineTo(226, 790);
    ctx.stroke();

    // Lower Apron wedges are rendered in drawApronForeground() above flippers/balls so the alpha-masked PNG overlay stays razor-sharp.
    ctx.restore();
    void timeSec;
  }

  private drawApronForeground(ctx: CanvasRenderingContext2D): void {
    // Hybrid alpha-masked DFIR containment apron overlay (strictly alpha=0 outside left/right apron wedges)
    if (drawTable3ApronOverlay(ctx, CANVAS_WIDTH, WORLD_HEIGHT)) {
      return;
    }

    // Procedural brushed-steel containment apron fallback while overlay decodes
    const drawApronPlate = (
      topStart: Vec2,
      topEnd: Vec2,
      botEndX: number,
      botStartX: number,
      stripeDir: 1 | -1,
    ): void => {
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(topStart.x, topStart.y);
      ctx.lineTo(topEnd.x, topEnd.y);
      ctx.lineTo(botEndX, 880);
      ctx.lineTo(botStartX, 880);
      ctx.closePath();
      ctx.fillStyle = '#162440';
      ctx.fill();

      ctx.save();
      ctx.clip();
      ctx.fillStyle = 'rgba(242, 201, 76, 0.25)';
      const minX = Math.min(topStart.x, topEnd.x) - 10;
      const maxX = Math.max(topStart.x, topEnd.x) + 10;
      for (let sx = minX; sx < maxX; sx += 18) {
        ctx.beginPath();
        ctx.moveTo(sx, 788);
        ctx.lineTo(sx + 8, 788);
        ctx.lineTo(sx + 8 + stripeDir * 16, 882);
        ctx.lineTo(sx + stripeDir * 16, 882);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();

      ctx.strokeStyle = '#0B101D';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(topStart.x, topStart.y);
      ctx.lineTo(topEnd.x, topEnd.y);
      ctx.lineTo(botEndX, 880);
      ctx.stroke();

      ctx.strokeStyle = '#3EC4D4';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(topStart.x, topStart.y);
      ctx.lineTo(topEnd.x, topEnd.y);
      ctx.stroke();

      for (const rPt of [topStart, topEnd]) {
        ctx.fillStyle = '#F2C94C';
        ctx.strokeStyle = '#0B101D';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(rPt.x, rPt.y, 3.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    };
    drawApronPlate({ x: 12, y: 794 }, { x: 118, y: 856 }, 118, 0, 1);
    drawApronPlate({ x: 310, y: 794 }, { x: 204, y: 856 }, 204, 310, -1);
  }

  private drawVaultRemoteSwitchTraces(
    ctx: CanvasRenderingContext2D,
    engine: Table3Engine,
    timeSec: number,
  ): void {
    const vx = engine.teslaVaultPos.x;
    const vy = engine.teslaVaultPos.y;
    const pulse = Math.floor(timeSec * 8) % 2 === 0;
    const traceRoutes: readonly Vec2[][] = [
      [{ x: 76, y: 168 }, { x: 112, y: 168 }, { x: 150, y: 212 }, { x: vx, y: vy }],
      [{ x: 82, y: 528 }, { x: 100, y: 492 }, { x: 100, y: 444 }, { x: 142, y: 318 }, { x: vx, y: vy }],
      [{ x: 242, y: 346 }, { x: 222, y: 304 }, { x: 204, y: 260 }, { x: vx, y: vy }],
      [{ x: 246, y: 588 }, { x: 226, y: 512 }, { x: 206, y: 320 }, { x: vx, y: vy }],
    ];

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Recessed floor PCB circuit traces wiring all 4 switches cleanly around center Pinball into Vault (178, 228)
    engine.vaultSwitches.forEach((sw, i) => {
      const pts = traceRoutes[i];
      if (!pts || pts.length < 2) return;
      const trace = (): void => {
        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].y);
        for (let k = 1; k < pts.length; k++) {
          ctx.lineTo(pts[k].x, pts[k].y);
        }
      };

      ctx.strokeStyle = '#070B14';
      ctx.lineWidth = 4.4;
      trace();
      ctx.stroke();

      ctx.strokeStyle = sw.lit ? (pulse ? '#FFE066' : '#5CE1E6') : '#1E2E4A';
      ctx.lineWidth = sw.lit ? 2.1 : 1.5;
      trace();
      ctx.stroke();

      if (sw.lit) {
        ctx.strokeStyle = '#FFF8CC';
        ctx.lineWidth = 1;
        ctx.setLineDash([4, 8]);
        ctx.lineDashOffset = -timeSec * 42;
        trace();
        ctx.stroke();
        ctx.setLineDash([]);
      }
    });
    ctx.restore();
  }

  private drawVaultRemoteSwitchPads(
    ctx: CanvasRenderingContext2D,
    engine: Table3Engine,
    timeSec: number,
  ): void {
    const pulse = Math.floor(timeSec * 8) % 2 === 0;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // 4 Flush octagonal floor pressure-pad remote switches (drawn on top of dirt-path edge for crisp readability)
    engine.vaultSwitches.forEach((sw, i) => {
      const sx = Math.round(sw.x);
      const sy = Math.round(sw.y);
      const r = 10.5;
      const activeFlash = sw.flashMs > 0;

      ctx.save();
      ctx.translate(sx, sy);

      // Outer subtle beacon ring when unlit to draw shots
      if (!sw.lit) {
        const ringAlpha = 0.25 + 0.2 * Math.sin(timeSec * 4.2 + i * 1.5);
        ctx.strokeStyle = `rgba(92, 225, 230, ${ringAlpha.toFixed(2)})`;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(0, 0, r + 3.5, 0, Math.PI * 2);
        ctx.stroke();
      } else if (activeFlash) {
        ctx.strokeStyle = '#FFF8CC';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, r + 5, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Octagonal metallic bezel
      ctx.beginPath();
      for (let k = 0; k < 8; k++) {
        const a = (k * Math.PI) / 4 + Math.PI / 8;
        const px = Math.cos(a) * r;
        const py = Math.sin(a) * r;
        if (k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fillStyle = sw.lit ? (activeFlash ? '#3F4F24' : '#18384A') : '#162033';
      ctx.fill();
      ctx.strokeStyle = '#070B14';
      ctx.lineWidth = 1.8;
      ctx.stroke();
      ctx.strokeStyle = sw.lit ? '#FFE066' : '#3C547A';
      ctx.lineWidth = 1.1;
      ctx.stroke();

      // 4 tiny corner rivets
      ctx.fillStyle = '#6A7B94';
      for (const [rx, ry] of [
        [-5, -5],
        [5, -5],
        [-5, 5],
        [5, 5],
      ]) {
        ctx.fillRect(rx - 0.8, ry - 0.8, 1.6, 1.6);
      }

      // Inner glowing lightning diamond core
      ctx.beginPath();
      ctx.moveTo(0, -5);
      ctx.lineTo(4.5, 0);
      ctx.lineTo(0, 5);
      ctx.lineTo(-4.5, 0);
      ctx.closePath();
      ctx.fillStyle = sw.lit ? (pulse ? '#FFF8CC' : '#FFE066') : '#293D5C';
      ctx.fill();
      ctx.strokeStyle = '#070B14';
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.restore();

      drawPixelText(
        ctx,
        `TR${i + 1}`,
        sx,
        sy + 13,
        sw.lit ? '#FFE066' : '#7B93B3',
        1,
        'center',
        '#0B101D',
      );
    });

    ctx.restore();
  }

  private drawTeslaVaultAndMart(
    ctx: CanvasRenderingContext2D,
    engine: Table3Engine,
    timeSec: number,
  ): void {
    // 1. Center Metallic Vault C2 (178, 228) — sliding double-doors + rising floor entrance
    const vx = engine.teslaVaultPos.x;
    const vy = engine.teslaVaultPos.y;
    const vd = engine.teslaVaultDoor;
    const vFlash = engine.voltVaultFlashMs > 0 || vd.flashMs > 0;
    const pulse = Math.floor(timeSec * 8) % 2 === 0;
    const litCount = engine.vaultSwitches.filter((s) => s.lit).length;

    ctx.save();
    // Heavy riveted circular steel outer flange (r = 21)
    ctx.beginPath();
    ctx.arc(vx, vy, 21.5, 0, Math.PI * 2);
    ctx.fillStyle = '#070B14';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(vx, vy, 20, 0, Math.PI * 2);
    ctx.fillStyle = vFlash ? '#5A6D8A' : '#334259';
    ctx.fill();
    ctx.strokeStyle = vd.phase === 'OPEN' ? (pulse ? '#FFF8CC' : '#FFE066') : '#5CE1E6';
    ctx.lineWidth = vd.phase === 'OPEN' ? 1.8 : 1.1;
    ctx.stroke();

    // 8 rim steel rivets
    for (let r = 0; r < 8; r++) {
      const ang = (r * Math.PI) / 4;
      const rx = vx + Math.cos(ang) * 17.8;
      const ry = vy + Math.sin(ang) * 17.8;
      ctx.fillStyle = '#182233';
      ctx.fillRect(Math.round(rx - 1.2), Math.round(ry - 1.2), 2.4, 2.4);
      ctx.fillStyle = '#7D90AD';
      ctx.fillRect(Math.round(rx - 0.8), Math.round(ry - 0.8), 1.4, 1.4);
    }

    // 4 directional switch-status LEDs around flange (NW, SW, NE, SE)
    const ledAngles = [-Math.PI * 0.75, Math.PI * 0.75, -Math.PI * 0.25, Math.PI * 0.25];
    engine.vaultSwitches.forEach((sw, i) => {
      const ang = ledAngles[i];
      const lx = vx + Math.cos(ang) * 18.2;
      const ly = vy + Math.sin(ang) * 18.2;
      ctx.fillStyle = '#070B14';
      ctx.beginPath();
      ctx.arc(lx, ly, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = sw.lit ? (pulse ? '#FFF8CC' : '#FFE066') : '#162236';
      ctx.beginPath();
      ctx.arc(lx, ly, 2.1, 0, Math.PI * 2);
      ctx.fill();
    });

    // Clipped inner circular Vault bore (r = 16)
    ctx.save();
    ctx.beginPath();
    ctx.arc(vx, vy, 15.8, 0, Math.PI * 2);
    ctx.clip();

    // Deep illuminated sub-floor chamber beneath the sliding doors
    ctx.fillStyle = '#061424';
    ctx.fillRect(vx - 16, vy - 16, 32, 32);
    if (vd.doorSlide > 0.04) {
      ctx.fillStyle = vd.phase === 'OPEN' ? '#134A66' : '#0B2D42';
      ctx.beginPath();
      ctx.arc(vx, vy, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = pulse ? '#FFE066' : '#5CE1E6';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(vx, vy, 10 + Math.sin(timeSec * 8) * 1.4, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Twin metallic sliding half-doors parting from the middle (doorSlide 0 -> 1)
    if (vd.doorSlide < 0.99) {
      const slidePx = vd.doorSlide * 17;
      for (const side of [-1, 1] as const) {
        const dx = side === -1 ? vx - 16 - slidePx : vx + slidePx;
        ctx.fillStyle = vFlash ? '#748AA8' : '#4E607A';
        ctx.fillRect(dx, vy - 16, 16, 32);
        // Brushed steel horizontal seam ribs
        ctx.fillStyle = '#6B7F9E';
        ctx.fillRect(dx, vy - 10, 16, 2);
        ctx.fillRect(dx, vy + 8, 16, 2);
        ctx.fillStyle = '#2B374A';
        ctx.fillRect(dx, vy - 1, 16, 2);
        // Yellow/black hazard edge strip along center meeting seam
        const seamX = side === -1 ? dx + 13.5 : dx;
        for (let hy = vy - 16; hy < vy + 16; hy += 6) {
          ctx.fillStyle = Math.floor((hy - vy) / 6) % 2 === 0 ? '#E5B53B' : '#141C2B';
          ctx.fillRect(seamX, hy, 2.5, 4);
        }
        // Center metallic locking bar pin
        const pinX = side === -1 ? dx + 11 : dx + 3;
        ctx.fillStyle = litCount === 4 ? '#72F2FA' : '#9EB0C9';
        ctx.fillRect(pinX, vy - 2.5, 2, 5);
        ctx.strokeStyle = '#070B14';
        ctx.lineWidth = 1;
        ctx.strokeRect(dx, vy - 16, 16, 32);
      }
    }
    ctx.restore();

    // Animated rising Vault floor entrance scoop (riseProgress 0 -> 1)
    if (vd.riseProgress > 0.02) {
      const liftY = (1 - vd.riseProgress) * 6;
      const collarR = 11.5 + vd.riseProgress * 4;
      const rcx = vx;
      const rcy = vy + liftY;

      // Ground shadow beneath raised lip
      ctx.fillStyle = 'rgba(4, 8, 18, 0.55)';
      ctx.beginPath();
      ctx.ellipse(vx, vy + 3, collarR + 1.5, collarR * 0.88, 0, 0, Math.PI * 2);
      ctx.fill();

      // Hydraulic raised steel/gold collar
      ctx.beginPath();
      ctx.arc(rcx, rcy, collarR, 0, Math.PI * 2);
      ctx.fillStyle = '#081526';
      ctx.fill();
      ctx.strokeStyle = pulse ? '#FFF8CC' : '#F2C94C';
      ctx.lineWidth = 2.4;
      ctx.stroke();

      // Glowing inner vortex ring
      ctx.beginPath();
      ctx.arc(rcx, rcy, Math.max(4, collarR - 4), 0, Math.PI * 2);
      ctx.fillStyle = '#124663';
      ctx.fill();
      ctx.strokeStyle = '#5CE1E6';
      ctx.lineWidth = 1.4;
      ctx.stroke();

      // Peeking BossStage2 silhouette crest when rising/open
      ctx.save();
      ctx.globalAlpha = Math.min(1, vd.riseProgress * 1.15);
      ctx.fillStyle = '#F2C94C';
      ctx.beginPath();
      ctx.arc(rcx, rcy + 2, 7, Math.PI, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0A0E17';
      ctx.fillRect(rcx - 4, rcy - 1.5, 8, 1.8);
      ctx.fillStyle = '#FF5E3A';
      ctx.fillRect(rcx - 3.2, rcy - 0.5, 2, 1.6);
      ctx.fillRect(rcx + 1.2, rcy - 0.5, 2, 1.6);
      ctx.restore();
    }

    const bossReady = engine.voltVaultCycles >= 2;
    drawPixelText(
      ctx,
      vd.phase === 'OPEN'
        ? bossReady
          ? 'BOSS!'
          : 'OPEN!'
        : `ISOL C${engine.voltVaultCycles + 1}`,
      vx,
      vy - 29,
      vd.phase === 'OPEN' ? (pulse ? '#FFF8CC' : '#FFE066') : '#3EC4D4',
      1,
      'center',
      '#0B101D',
    );
    ctx.restore();

    // 2. Clean-Room Evidence Locker Armory Bay (y: 184..248, flush against x=310)
    const mFlash = engine.martFlashMs > 0;
    const fFlash = engine.martFenceFlashMs > 0;
    const fencePowered = engine.martDoorHits < 3;
    const gate = engine.voltMartGatePos;
    const sparkOn = Math.floor(timeSec * 14) % 2 === 0;
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    // Recessed clean-room ESD walkway feeding up from (246, 332) -> front gate (281, 249)
    const traceMartPath = (): void => {
      ctx.beginPath();
      ctx.moveTo(246, 332);
      ctx.bezierCurveTo(256, 308, 274, 282, gate.x, gate.y + 3);
    };
    ctx.strokeStyle = '#0B101D';
    ctx.lineWidth = 14;
    traceMartPath();
    ctx.stroke();
    ctx.strokeStyle = '#1C2E4F';
    ctx.lineWidth = 10.5;
    traceMartPath();
    ctx.stroke();
    ctx.strokeStyle = '#2B4473';
    ctx.lineWidth = 6.5;
    traceMartPath();
    ctx.stroke();
    // Recessed cyan optical guide ticks along walkway
    ctx.fillStyle = '#3EC4D4';
    for (const [px, py] of [
      [248, 326],
      [255, 310],
      [262, 296],
      [268, 282],
      [274, 268],
      [278, 256],
    ]) {
      ctx.fillRect(px, py, 2, 2);
    }

    // Brushed-steel clean-room security deck flush against x = 310 (y: 184..248)
    ctx.fillStyle = '#162440';
    ctx.strokeStyle = '#0B101D';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(310, 184);
    ctx.lineTo(262, 184);
    ctx.lineTo(261, 242);
    ctx.lineTo(268, 248);
    ctx.lineTo(310, 247);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Inner glass/steel containment bay trim
    ctx.fillStyle = '#223659';
    ctx.beginPath();
    ctx.moveTo(309, 188);
    ctx.lineTo(265, 188);
    ctx.lineTo(265, 240);
    ctx.lineTo(270, 244);
    ctx.lineTo(309, 243);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#3EC4D4';
    ctx.fillRect(267, 190, 2, 46);
    ctx.fillRect(267, 189, 41, 2);

    // Clean-Room Evidence Locker Armory housing flush against chute wall
    const bx = 267;
    const by = 192;
    const bw = 42;
    const bh = 42;
    ctx.fillStyle = mFlash ? '#C9E6F2' : '#1E3152';
    ctx.strokeStyle = '#0B101D';
    ctx.lineWidth = 1.6;
    ctx.fillRect(bx, by + 16, bw, bh - 16);
    ctx.strokeRect(bx, by + 16, bw, bh - 16);
    // Steel locker panel ribs
    ctx.fillStyle = '#2E4975';
    ctx.fillRect(bx + 2, by + 24, bw - 4, 1);
    ctx.fillRect(bx + 2, by + 31, bw - 4, 1);
    // Security glass observation window & sliding airlock door
    ctx.fillStyle = engine.martDoorHits >= 2 ? '#8FF2FF' : '#0E243B';
    ctx.fillRect(bx + 5, by + 22, 12, 12);
    ctx.strokeStyle = '#3EC4D4';
    ctx.lineWidth = 1;
    ctx.strokeRect(bx + 5, by + 22, 12, 12);
    ctx.fillStyle = '#121D34';
    ctx.fillRect(bx + 21, by + 22, 14, 18);
    ctx.strokeStyle = '#0B101D';
    ctx.strokeRect(bx + 21, by + 22, 14, 18);
    ctx.fillStyle = '#3EC4D4';
    ctx.fillRect(bx + 27, by + 23, 2, 16);
    // Brushed-steel clean-room header fascia
    ctx.fillStyle = mFlash ? '#72F2FA' : '#1B2E52';
    ctx.fillRect(bx - 1, by, bw + 2, 17);
    ctx.strokeRect(bx - 1, by, bw + 2, 17);
    ctx.fillStyle = '#F2C94C';
    ctx.fillRect(bx, by + 1, bw, 2);
    drawPixelText(ctx, 'ARMORY', bx + 20, by + 6.5, '#FFE066', 0.85, 'center', '#0B101D');

    // Perimeter Electrified Fence segments matching engine martFenceBodies
    const drawFenceSeg = (x1: number, y1: number, x2: number, y2: number): void => {
      ctx.strokeStyle = '#0B101D';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
      ctx.strokeStyle = fencePowered
        ? fFlash || sparkOn
          ? '#72F2FA'
          : '#3B9CB8'
        : '#3B485E';
      ctx.lineWidth = fencePowered ? 2 : 1.5;
      ctx.stroke();
      if (fencePowered && (fFlash || sparkOn)) {
        const mx = (x1 + x2) * 0.5;
        const my = (y1 + y2) * 0.5;
        ctx.fillStyle = '#FFE066';
        ctx.fillRect(Math.round(mx - 1), Math.round(my - 1), 2, 2);
      }
      for (const [px, py] of [
        [x1, y1],
        [x2, y2],
      ]) {
        ctx.fillStyle = '#6A7B94';
        ctx.strokeStyle = '#0B101D';
        ctx.lineWidth = 1;
        ctx.fillRect(px - 2.5, py - 2.5, 5, 5);
        ctx.strokeRect(px - 2.5, py - 2.5, 5, 5);
        if (fencePowered) {
          ctx.fillStyle = fFlash ? '#FFFFFF' : '#FFE066';
          ctx.fillRect(px - 1, py - 1, 2, 2);
        }
      }
    };
    drawFenceSeg(262, 184, 309, 184);
    drawFenceSeg(262, 184, 262, 242);
    drawFenceSeg(262, 242, 268, 248);
    drawFenceSeg(294, 246, 309, 246);

    // Lower-side Front Gate (3 hits power down fence & open Item Shop)
    ctx.save();
    ctx.translate(gate.x, gate.y);
    ctx.rotate(gate.angle);
    ctx.fillStyle = mFlash ? '#FFF8CC' : fencePowered ? '#24354F' : '#1E4A3E';
    ctx.strokeStyle = engine.martDoorHits >= 2 ? '#FFE066' : fencePowered ? '#5CE1E6' : '#6EF09B';
    ctx.lineWidth = 1.6;
    ctx.fillRect(-13, -4.5, 26, 9);
    ctx.strokeRect(-13, -4.5, 26, 9);
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = i < engine.martDoorHits ? '#FFE066' : '#0B101D';
      ctx.fillRect(-9 + i * 7, -2, 4, 4);
    }
    ctx.restore();

    // Twin pulsing upward chevrons along the longer dirt path climb
    const gPulse = 0.5 + 0.48 * Math.sin(timeSec * 7);
    ctx.strokeStyle = `rgba(255, 224, 102, ${gPulse.toFixed(2)})`;
    ctx.lineWidth = 1.6;
    for (const [cx, cy] of [
      [274, 272],
      [262, 304],
    ]) {
      ctx.beginPath();
      ctx.moveTo(cx - 4, cy + 3);
      ctx.lineTo(cx + 1, cy - 3);
      ctx.lineTo(cx + 4, cy + 4);
      ctx.stroke();
    }

    drawPixelText(
      ctx,
      engine.martDoorHits >= 2 ? 'OPEN!' : `${engine.martDoorHits}/3`,
      298,
      255,
      engine.martDoorHits >= 2 ? '#72F2FA' : '#FFE066',
      1,
      'center',
      '#070B14',
    );
    ctx.restore();
  }

  private drawTowerCoreTower(
    ctx: CanvasRenderingContext2D,
    engine: Table3Engine,
    timeSec: number,
  ): void {
    const at = engine.towerCoreTower;
    const tx = Math.round(at.x);
    const ty = Math.round(at.y);
    const orbX = Math.round(at.orbX);
    const orbY = Math.round(at.orbY);
    const baseFlash = at.baseFlashMs > 0;
    const orbFlash = at.orbFlashMs > 0;

    ctx.save();
    // Base grounding shadow pad
    ctx.fillStyle = 'rgba(7, 11, 20, 0.42)';
    ctx.beginPath();
    ctx.ellipse(tx + 2, ty + 15, 19, 10, 0, 0, Math.PI * 2);
    ctx.fill();

    // Circular metal foundation ring
    ctx.fillStyle = baseFlash ? '#465A7D' : '#1E2A40';
    ctx.strokeStyle = '#0B101D';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(tx, ty + 6, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Rotating copper dynamo coils flanking the lower tower base
    const coilPhase = at.dynamoPhase;
    for (const side of [-1, 1]) {
      const cx = tx + side * 12;
      const cy = ty + 6 + Math.round(Math.sin(coilPhase + side) * 1.5);
      ctx.fillStyle = at.orbPips >= 2 || orbFlash ? '#FFE066' : '#D98A34';
      ctx.strokeStyle = '#0B101D';
      ctx.lineWidth = 1.2;
      ctx.fillRect(cx - 3, cy - 5, 6, 10);
      ctx.strokeRect(cx - 3, cy - 5, 6, 10);
      ctx.fillStyle = '#5CE1E6';
      ctx.fillRect(cx - 2, cy - 1, 4, 2);
    }

    // Stacked Forensic Disk Imager Tower (navy/steel disk-array rack + spinning platter reels)
    const tiers = [
      { y: ty + 1, w: 24, h: 7, fill: '#162440', led: '#3EC4D4' },
      { y: ty - 6, w: 22, h: 7, fill: '#0F192E', led: '#F2C94C' },
      { y: ty - 13, w: 20, h: 7, fill: '#162440', led: '#3EC4D4' },
      { y: ty - 20, w: 18, h: 7, fill: '#223659', led: '#F2C94C' },
    ];
    for (let idx = 0; idx < tiers.length; idx++) {
      const tier = tiers[idx];
      ctx.fillStyle = baseFlash ? '#FFF8CC' : tier.fill;
      ctx.strokeStyle = '#0B101D';
      ctx.lineWidth = 1.3;
      ctx.fillRect(Math.round(tx - tier.w / 2), tier.y, tier.w, tier.h);
      ctx.strokeRect(Math.round(tx - tier.w / 2), tier.y, tier.w, tier.h);
      // Drive platter LED strip + spinning read glint
      ctx.fillStyle = orbFlash ? '#FFFFFF' : tier.led;
      ctx.fillRect(Math.round(tx - tier.w / 2 + 2), tier.y + 2, 3, 2);
      const scanX = Math.round(tx - tier.w / 2 + 7 + ((Math.floor(timeSec * 8 + idx * 2) % 4) * 2));
      ctx.fillStyle = at.orbPips >= 1 || orbFlash ? '#8FF2FF' : '#2E4975';
      ctx.fillRect(scanX, tier.y + 2, 3, 2);
    }

    // Twin spinning magnetic platter reels flanking upper imager collar
    for (const side of [-1, 1]) {
      const rx = tx + side * 9;
      const ry = ty - 20;
      ctx.fillStyle = '#0B101D';
      ctx.beginPath();
      ctx.arc(rx, ry, 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#3EC4D4';
      ctx.lineWidth = 1;
      ctx.stroke();
      const spinA = timeSec * (2.5 + at.orbPips * 1.8) * side;
      ctx.strokeStyle = '#F2C94C';
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx + Math.cos(spinA) * 3.2, ry + Math.sin(spinA) * 3.2);
      ctx.stroke();
    }

    // 3 Disk Hash Pips mounted cleanly inside tower base plaque
    for (let i = 0; i < at.orbMaxPips; i++) {
      const px = tx - 10 + i * 7;
      const py = ty + 11;
      ctx.fillStyle = i < at.orbPips ? (at.orbPips >= 2 ? '#FF6B57' : '#F2C94C') : '#0B101D';
      ctx.fillRect(px, py, 5, 4);
      ctx.strokeStyle = '#0B101D';
      ctx.lineWidth = 1;
      ctx.strokeRect(px, py, 5, 4);
    }
    drawPixelText(ctx, 'HASH', tx, ty + 18, at.orbPips > 0 ? '#FFE066' : '#3EC4D4', 1, 'center', '#0B101D');
    ctx.restore();
    void orbX;
    void orbY;
    void orbFlash;
    void timeSec;
  }

  private drawTowerCoreTowerOrb(
    ctx: CanvasRenderingContext2D,
    engine: Table3Engine,
    timeSec: number,
  ): void {
    const at = engine.towerCoreTower;
    const orbX = Math.round(at.orbX);
    const orbY = Math.round(at.orbY);
    const orbFlash = at.orbFlashMs > 0;
    const orbR = 6.5 + at.orbPips * 1.1 + (orbFlash ? 2 : 0);
    const beaconPulse = Math.floor(timeSec * 8) % 2 === 0;
    const orbFill = orbFlash
      ? '#FFFFFF'
      : at.orbPips >= 2
        ? beaconPulse
          ? '#FF5E4D'
          : '#FFE066'
        : at.orbPips === 1
          ? '#FFE066'
          : '#C48A2D';

    ctx.save();
    ctx.fillStyle = orbFill;
    ctx.strokeStyle = '#0B101D';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(orbX, orbY, orbR, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Crisp pixel glint highlight inside orb
    ctx.fillStyle = '#FFFCE6';
    ctx.fillRect(orbX - 2, orbY - 3, 2, 2);

    // Crisp 1px radiating beacon rays scaling with orb pips
    if (at.orbPips >= 1 || orbFlash) {
      const rayCount = orbFlash ? 8 : at.orbPips >= 2 ? 6 : 4;
      ctx.strokeStyle = orbFlash ? '#FFF8CC' : at.orbPips >= 2 ? '#FFE066' : '#5CE1E6';
      ctx.lineWidth = 1.2;
      for (let r = 0; r < rayCount; r++) {
        const ang = timeSec * 2.2 + (r * Math.PI * 2) / rayCount;
        ctx.beginPath();
        ctx.moveTo(orbX + Math.cos(ang) * (orbR + 2), orbY + Math.sin(ang) * (orbR + 2));
        ctx.lineTo(orbX + Math.cos(ang) * (orbR + 6), orbY + Math.sin(ang) * (orbR + 6));
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  private drawDropBankAndSpinner(
    ctx: CanvasRenderingContext2D,
    engine: Table3Engine,
    state: GameState,
    timeSec: number,
  ): void {
    // SweepA Cove — Bolted Submarine Hatches + Underwater Kelp Reef Alcove (Right-Mid)
    const tc = engine.sweepACove;
    const hasActiveTrap = engine.orbitNodeTraps.length > 0;
    const eddyPulse = Math.floor(timeSec * 12) % 2 === 0;
    const topHatch = { x: 296, y: 368 };
    const botHatch = { x: 296, y: 476 };

    ctx.save();
    // 1. Clipped backlit DFIR server-rack Quarantine Breach Chamber between the twin airlock bulkheads
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(310, 366);
    ctx.lineTo(280, 378);
    ctx.lineTo(291, 462);
    ctx.lineTo(310, 478);
    ctx.closePath();
    ctx.clip();

    // Deep backlit clean-room server rack interior
    const rackGrad = ctx.createLinearGradient(280, 366, 310, 478);
    rackGrad.addColorStop(0, tc.phase === 'SWEEPC' || hasActiveTrap ? '#1E2A48' : '#0B1324');
    rackGrad.addColorStop(0.5, tc.phase === 'SWEEPC' || hasActiveTrap ? '#2B3258' : '#12203B');
    rackGrad.addColorStop(1, '#09101E');
    ctx.fillStyle = rackGrad;
    ctx.fillRect(278, 364, 34, 118);

    // Server rack bays & horizontal louver slots hugging x = 310
    ctx.fillStyle = '#162440';
    ctx.fillRect(300, 374, 10, 100);
    for (let sy = 378; sy < 470; sy += 6) {
      ctx.fillStyle = '#0B101D';
      ctx.fillRect(302, sy, 6, 2);
      const blinkIdx = Math.floor(timeSec * 6 + sy * 0.2) % 3;
      ctx.fillStyle =
        tc.phase === 'SWEEPC' || hasActiveTrap
          ? blinkIdx === 0
            ? '#E04848'
            : '#F2C94C'
          : blinkIdx === 0
            ? '#3EC4D4'
            : '#23446E';
      ctx.fillRect(298, sy, 2, 2);
    }

    // Traveling optical data telemetry pulses inside quarantine chamber
    for (let b = 0; b < 7; b++) {
      const bx = Math.round(288 + ((b * 4.5) % 14));
      const by = Math.round(466 - ((timeSec * 22 + b * 14) % 86));
      ctx.fillStyle = b % 2 === 0 ? 'rgba(62, 196, 212, 0.7)' : 'rgba(242, 201, 76, 0.55)';
      ctx.fillRect(bx, by, 2, 4);
    }
    ctx.restore();

    // Angled outer water rim frame
    ctx.strokeStyle = '#070B14';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(310, 366);
    ctx.lineTo(280, 378);
    ctx.lineTo(291, 462);
    ctx.lineTo(310, 478);
    ctx.stroke();
    ctx.strokeStyle = hasActiveTrap ? '#72F2FA' : '#2C8EA8';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(280, 378);
    ctx.lineTo(291, 462);
    ctx.stroke();

    // Concentric glowing cyan bioluminescent orb nodes separating the 3 SweepA slots
    const coilRibs = [
      { x: 293, y: 405 },
      { x: 297, y: 431 },
    ];
    for (const rib of coilRibs) {
      ctx.fillStyle = hasActiveTrap ? 'rgba(255, 224, 102, 0.35)' : 'rgba(92, 225, 230, 0.28)';
      ctx.beginPath();
      ctx.arc(rib.x, rib.y, hasActiveTrap ? 7.5 : 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = hasActiveTrap ? (eddyPulse ? '#FFE066' : '#72F2FA') : '#2CD3E6';
      ctx.beginPath();
      ctx.arc(rib.x, rib.y, 4.0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(rib.x - 1.5, rib.y - 1.5, 3, 3);
    }

    // 3 Animated SweepA Fish drop targets + crisp angled [>] empty slots + eddy catch pockets
    for (const dt of engine.dropTargets) {
      const trap = engine.orbitNodeTraps.find((t) => t.targetId === dt.id);
      if (dt.isDown) {
        ctx.save();
        ctx.translate(dt.x, dt.y);
        ctx.rotate(dt.angle);
        const socketPulse = 0.6 + 0.4 * Math.sin(timeSec * 6 + dt.id * 1.4);
        // Angled hollow cyan [>] slot indicator matching reference image
        ctx.fillStyle = trap ? '#133F52' : '#061B29';
        ctx.strokeStyle = trap
          ? eddyPulse
            ? '#FFE066'
            : '#FFF8CC'
          : tc.phase === 'SWEEPA'
            ? `rgba(92, 225, 230, ${socketPulse.toFixed(2)})`
            : '#1E4C5E';
        ctx.lineWidth = trap ? 2 : 1.6;
        ctx.fillRect(-5, -10, 10, 20);
        ctx.strokeRect(-5, -10, 10, 20);

        if (!trap && tc.phase === 'SWEEPA') {
          ctx.strokeStyle = `rgba(114, 242, 250, ${(0.55 + socketPulse * 0.45).toFixed(2)})`;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(-2, -4);
          ctx.lineTo(2.5, 0);
          ctx.lineTo(-2, 4);
          ctx.stroke();
        }
        ctx.restore();

        // Active electric-water eddy hold charge-up animation
        if (trap) {
          const frac = Math.min(1, trap.timerMs / trap.durationMs);
          ctx.save();
          ctx.strokeStyle = frac > 0.65 ? '#FFE066' : '#72F2FA';
          ctx.lineWidth = 1.5;
          for (const rib of coilRibs) {
            const midX = (rib.x + trap.slotX) * 0.5 + (Math.random() - 0.5) * 6;
            const midY = (rib.y + trap.slotY) * 0.5 + (Math.random() - 0.5) * 6;
            ctx.beginPath();
            ctx.moveTo(rib.x, rib.y);
            ctx.lineTo(midX, midY);
            ctx.lineTo(trap.slotX, trap.slotY);
            ctx.stroke();
          }

          ctx.beginPath();
          ctx.arc(trap.slotX, trap.slotY, 13, 0, Math.PI * 2);
          ctx.strokeStyle = '#070B14';
          ctx.lineWidth = 3.8;
          ctx.stroke();

          ctx.beginPath();
          ctx.arc(trap.slotX, trap.slotY, 13, -Math.PI / 2, -Math.PI / 2 + frac * Math.PI * 2);
          ctx.strokeStyle = frac > 0.78 ? '#FFF8CC' : frac > 0.42 ? '#FFE066' : '#5CE1E6';
          ctx.lineWidth = 2.4;
          ctx.stroke();

          for (let s = 0; s < 4; s++) {
            const spPhase = ((timeSec * 2.8 + s * 0.25) % 1 + 1) % 1;
            const spR = (1 - spPhase) * 18 + 6;
            const spAng = timeSec * 5 + (s * Math.PI) / 2;
            const sx = Math.round(trap.slotX + Math.cos(spAng) * spR - 1);
            const sy = Math.round(trap.slotY + Math.sin(spAng) * spR - 1);
            ctx.fillStyle = s % 2 === 0 ? '#FFE066' : '#72F2FA';
            ctx.fillRect(sx, sy, 2, 2);
          }
          ctx.restore();
        }
        continue;
      }

      // Standing SweepA fish 3-frame sprite with crisp cyan bioluminescent pixel halo
      const tFrame = resolveThreeFrameIndex(engine.elapsedMs + dt.id * 160, dt.flashMs, 360);
      const bobY = Math.sin(timeSec * 4.5 + dt.id * 1.3) * 1.2;
      const fx = Math.round(dt.x - 1);
      const fy = Math.round(dt.y + bobY);
      ctx.save();
      ctx.fillStyle = 'rgba(114, 242, 250, 0.34)';
      ctx.beginPath();
      ctx.ellipse(fx, fy, 11.5, 6.8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(158, 247, 255, 0.55)';
      ctx.fillRect(fx - 12, fy - 3, 1.5, 1.5);
      ctx.fillRect(fx - 10, fy - 6, 1.5, 1.5);
      ctx.restore();
      drawTable3SpriteFrame(ctx, 'sweepA', tFrame, fx, fy, 1);
    }

    // Solid glowing energy seal line across cove when SweepB or SweepC is out
    if (tc.phase !== 'SWEEPA') {
      ctx.strokeStyle = tc.phase === 'SWEEPC' ? '#FFE066' : '#5CE1E6';
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(281, 378);
      ctx.lineTo(291, 460);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // 2. Twin Bolted Circular Industrial Submarine-Hatch Bulkheads capping top & bottom
    const drawSubmarineHatch = (hx: number, hy: number): void => {
      const hr = 16;
      ctx.save();
      ctx.translate(hx, hy);

      // Outer heavy slate flange + dark outline
      ctx.beginPath();
      ctx.arc(0, 0, hr, 0, Math.PI * 2);
      ctx.fillStyle = '#53647A';
      ctx.fill();
      ctx.strokeStyle = '#070B14';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Inner bevel highlight rim
      ctx.beginPath();
      ctx.arc(0, 0, hr - 2, Math.PI * 0.9, Math.PI * 1.9);
      ctx.strokeStyle = '#899BB3';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      // 10 rivets evenly spaced around the circular flange
      for (let r = 0; r < 10; r++) {
        const ang = (r * Math.PI * 2) / 10;
        const rx = Math.round(Math.cos(ang) * (hr - 3.2));
        const ry = Math.round(Math.sin(ang) * (hr - 3.2));
        ctx.fillStyle = '#0B101D';
        ctx.fillRect(rx - 1, ry - 1, 2.2, 2.2);
        ctx.fillStyle = '#9EB0C7';
        ctx.fillRect(rx - 0.5, ry - 0.5, 1.1, 1.1);
      }

      // Recessed inner steel dish
      ctx.beginPath();
      ctx.arc(0, 0, hr - 5.5, 0, Math.PI * 2);
      ctx.fillStyle = '#384659';
      ctx.fill();
      ctx.strokeStyle = '#0B101D';
      ctx.lineWidth = 1.3;
      ctx.stroke();

      // Central sarcd valve wheel (+ sarcs + hub ring)
      ctx.strokeStyle = '#0B101D';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(0, 0, 5.2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = '#7588A1';
      ctx.lineWidth = 1.3;
      ctx.stroke();
      for (let s = 0; s < 4; s++) {
        const ang = (s * Math.PI) / 2;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(ang) * 5.2, Math.sin(ang) * 5.2);
        ctx.stroke();
      }
      ctx.fillStyle = '#1E293B';
      ctx.beginPath();
      ctx.arc(0, 0, 2, 0, Math.PI * 2);
      ctx.fill();

      // Twin rectangular hinged steel clamp brackets bolted flush to chute wall x = 310
      for (const by of [-6, 3]) {
        ctx.fillStyle = '#6A7B94';
        ctx.strokeStyle = '#070B14';
        ctx.lineWidth = 1.2;
        ctx.fillRect(4, by, 11, 3.6);
        ctx.strokeRect(4, by, 11, 3.6);
        ctx.fillStyle = '#1E293B';
        ctx.fillRect(5.5, by + 1.1, 1.4, 1.4);
      }
      ctx.fillStyle = '#4B5B73';
      ctx.fillRect(12, -9, 3, 18);
      ctx.strokeRect(12, -9, 3, 18);
      ctx.restore();
    };
    drawSubmarineHatch(topHatch.x, topHatch.y);
    drawSubmarineHatch(botHatch.x, botHatch.y);

    if (tc.phase !== 'SWEEPC') {
      drawPixelText(
        ctx,
        tc.phase === 'SWEEPB' ? 'DAEMON' : hasActiveTrap ? 'TRAP' : 'ISOL',
        266,
        365,
        tc.phase !== 'SWEEPA' || hasActiveTrap ? '#FFE066' : '#3EC4D4',
        1,
        'center',
        '#0B101D',
      );
    }
    ctx.restore();

    // Left Read-Head Spinner (34, 340, width 38 framed inside left-orbit rail)
    const sx = engine.spinnerPos.x;
    const sy = engine.spinnerPos.y;
    const halfW = Math.round(engine.spinnerPos.width / 2);
    const flapH = Math.max(2, Math.abs(Math.cos(engine.spinnerAngle)) * 11);
    const sFlash = engine.spinnerFlashMs > 0;
    ctx.save();
    ctx.fillStyle = sFlash ? '#FFF8CC' : '#F2C94C';
    ctx.strokeStyle = '#0B101D';
    ctx.lineWidth = 1.5;
    ctx.fillRect(sx - (halfW - 1), sy - flapH / 2, engine.spinnerPos.width - 2, flapH);
    ctx.strokeRect(sx - (halfW - 1), sy - flapH / 2, engine.spinnerPos.width - 2, flapH);
    // Horizontal axle
    ctx.strokeStyle = sFlash ? '#FFFFFF' : '#3EC4D4';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(sx - halfW, sy);
    ctx.lineTo(sx + halfW, sy);
    ctx.stroke();
    drawPixelText(ctx, 'READ', sx, sy + 11, sFlash ? '#FFE066' : '#3EC4D4', 1, 'center', '#0B101D');
    ctx.restore();

    void state;
  }

  private drawBumpersAndZapSlants(
    ctx: CanvasRenderingContext2D,
    engine: Table3Engine,
    timeSec: number,
  ): void {
    // 3× OrbNode / OrbApex Tesla Bumpers
    for (const b of engine.bumpers) {
      const hit = b.flashMs > 0;
      const scale = hit ? 1.12 : 1.0;
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.scale(scale, scale);

      // Cyber-Tactical Arc Relay bumper (replaces legacy split-hemisphere cap)
      ctx.fillStyle = hit ? '#72F2FA' : '#070B14';
      ctx.beginPath();
      for (let k = 0; k < 8; k++) {
        const a = Math.PI / 8 + (k * Math.PI) / 4;
        const bx = Math.cos(a) * (b.radius + 2.5);
        const by = Math.sin(a) * (b.radius + 2.5);
        if (k === 0) ctx.moveTo(bx, by);
        else ctx.lineTo(bx, by);
      }
      ctx.closePath();
      ctx.fill();

      drawCrewSyncCoreIcon(ctx, 0, 0, b.radius, hit ? 'tier-4' : 'tier-1', { scale: 1.05 });

      ctx.strokeStyle = hit ? '#FFE066' : '#5CE1E6';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, b.radius - 0.5, 0, Math.PI * 2);
      ctx.stroke();

      if (hit) {
        ctx.fillStyle = '#FFE066';
        ctx.globalAlpha = 0.35;
        ctx.beginPath();
        ctx.arc(0, 0, b.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      }
      ctx.restore();
    }

    // Mirrored wall-mounted angled ZAP slant bumpers (clear of outlane throats)
    for (const z of engine.zapBumpers) {
      const hit = z.flashMs > 0;
      const recoilDist = z.recoilMs > 0 ? (z.recoilMs / 150) * 2.5 : 0;
      const rx = z.x - z.kickNormal.x * recoilDist;
      const ry = z.y - z.kickNormal.y * recoilDist;
      const hw = z.width / 2;
      const hh = z.height / 2;
      const faceX = z.side === 'left' ? hw - 2.5 : -hw;

      ctx.save();
      ctx.translate(rx, ry);
      ctx.rotate(z.angle);
      ctx.fillStyle = hit ? '#364A73' : '#1A2438';
      ctx.strokeStyle = '#0B101D';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(-hw, -hh, z.width, z.height, 4);
      ctx.fill();
      ctx.stroke();

      // Active front electric strip
      ctx.fillStyle = hit ? '#FFF8CC' : z.lit ? '#FFE066' : '#5CE1E6';
      ctx.fillRect(faceX, -hh + 3, 2.5, z.height - 6);

      // Twin gold mounting rivets
      ctx.fillStyle = '#F2C94C';
      ctx.fillRect(-1.5, -hh + 3, 3, 2.5);
      ctx.fillRect(-1.5, hh - 5.5, 3, 2.5);
      ctx.restore();

      const labelX = z.side === 'left' ? z.x + 17 : z.x - 17;
      drawPixelText(
        ctx,
        z.side === 'left' ? 'HASH' : 'VRFY',
        labelX,
        z.y - 3,
        hit ? '#FFF8CC' : z.lit ? '#FFE066' : '#3EC4D4',
        1,
        'center',
        '#0B101D',
      );
    }

    void timeSec;
  }

  private drawLowerBayAndKickbacks(
    ctx: CanvasRenderingContext2D,
    engine: Table3Engine,
    state: GameState,
    timeSec: number,
  ): void {
    // 1. Balanced ~47° Tesla Slingshots with animated elastic kicker band flex
    for (const s of engine.slingshots) {
      const [v0, v1, v2] = s.vertices;
      const hit = s.flashMs > 0;
      const highChain = hit && s.chainLevel >= 2;
      const flexAmt =
        s.flexMs > 0 ? Math.sin((s.flexMs / 220) * Math.PI * 3) * (s.flexMs / 220) * 4.5 : 0;
      const midX = (v0.x + v2.x) * 0.5 + s.normal.x * flexAmt;
      const midY = (v0.y + v2.y) * 0.5 + s.normal.y * flexAmt;
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(v0.x, v0.y);
      ctx.lineTo(v1.x, v1.y);
      ctx.lineTo(v2.x, v2.y);
      ctx.closePath();
      ctx.fillStyle = highChain ? '#465878' : hit ? '#364A73' : '#1A2438';
      ctx.fill();
      ctx.strokeStyle = '#070B14';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      // Active elastic cyan-gold kicker band with recoil flex
      ctx.strokeStyle = highChain ? '#FFE066' : hit ? '#FFF8CC' : '#5CE1E6';
      ctx.lineWidth = hit ? 4.0 : 3.5;
      ctx.beginPath();
      ctx.moveTo(v0.x, v0.y);
      ctx.quadraticCurveTo(midX, midY, v2.x, v2.y);
      ctx.stroke();

      // Smooth metallic corner posts
      for (const v of s.vertices) {
        ctx.beginPath();
        ctx.arc(v.x, v.y, 3.8, 0, Math.PI * 2);
        ctx.fillStyle = '#F2C94C';
        ctx.fill();
        ctx.strokeStyle = '#070B14';
        ctx.lineWidth = 1.4;
        ctx.stroke();
      }
      ctx.restore();
    }

    // 2. A-P-E-X Bottom Rollover Pills
    for (const lane of engine.bottomLanes) {
      ctx.save();
      ctx.fillStyle = lane.lit ? '#F2C94C' : '#151E30';
      ctx.strokeStyle = lane.lit ? '#FFF8CC' : '#3B5282';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(lane.x - 8, lane.y - 10, 16, 20, 4);
      ctx.fill();
      ctx.stroke();
      drawPixelText(
        ctx,
        lane.label,
        lane.x,
        lane.y - 3,
        lane.lit ? '#070B14' : '#9FB0C7',
        1,
        'center',
      );
      ctx.restore();
    }

    // 3. Table1 Gold-Standard 4-Pinball A-P-E-X Stage Insert Arc (between slingshots)
    const arcActivated =
      engine.teslaRoulette.phase !== 'IDLE' ||
      (engine.bottomLanes.length === 4 && engine.bottomLanes.every((l) => l.lit));
    drawArcLetterPanel(ctx, {
      cx: 161,
      arcCenterY: 716,
      arcRadius: 104,
      orbRadius: 10.5,
      litLaneCount: engine.bottomLanes.filter((l) => l.lit).length,
      arcActivated,
      nowMs: timeSec * 1000,
      outlineColor: '#070B14',
      trimIdleColor: '#3B5282',
      trimActiveColor: '#FFF8CC',
      strobeFlashColor: '#5CE1E6',
      unlitBottomColor: '#1E2A42',
      unlitCenterColor: '#2A3B5E',
      unlitTextColor: '#6F829E',
      litRimColor: '#72F2FA',
      letters: ['D', 'F', 'I', 'R'],
    });

    // 4. High-Contrast Outlane Kickbacks — Animated Pixel-Art CapacitorNode -> TowerCore
    const armed = state.spinnerCharge >= 100;
    const evoFlash = engine.kickbackUpgradeFlashMs > 0;
    const chargeFrac = Math.max(0, Math.min(1, state.spinnerCharge / 100));
    const kickbacks = [
      {
        x: 26,
        y: 766,
        flipX: false,
        flash: engine.leftKickbackFlashMs > 0,
        recoilMs: engine.leftKickbackRecoilMs,
      },
      {
        x: 296,
        y: 766,
        flipX: true,
        flash: engine.rightKickbackFlashMs > 0,
        recoilMs: engine.rightKickbackRecoilMs,
      },
    ];
    for (const kb of kickbacks) {
      const recoilT = Math.max(0, Math.min(1, kb.recoilMs / 340));
      const hopY = recoilT > 0 ? -Math.sin(recoilT * Math.PI) * 8 : Math.sin(timeSec * (armed ? 5.2 : 3.2 + chargeFrac * 3.5)) * (armed ? 1.4 : 0.9);
      const sqX = recoilT > 0 ? 1 - Math.sin(recoilT * Math.PI) * 0.14 : 1;
      const sqY = recoilT > 0 ? 1 + Math.sin(recoilT * Math.PI) * 0.18 : 1;
      const period = armed ? 300 : Math.round(480 - chargeFrac * 240);
      const frame = resolveThreeFrameIndex(
        engine.elapsedMs + (kb.flipX ? 120 : 0),
        kb.flash || recoilT > 0.2 ? 1 : 0,
        period,
        chargeFrac >= 0.7 && !armed,
      );

      ctx.save();
      // Recessed sunlit gold-cyan launch pad
      ctx.fillStyle = armed ? '#1A455C' : '#16253A';
      ctx.beginPath();
      ctx.ellipse(kb.x, kb.y + 4, 12.5, 8.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = armed ? '#FFE066' : '#5CE1E6';
      ctx.lineWidth = armed ? 1.7 : 1.2;
      ctx.stroke();

      // Vertical electric launch streak burst during active kickback save
      if (recoilT > 0.1) {
        ctx.strokeStyle = Math.floor(timeSec * 30) % 2 === 0 ? '#FFF8CC' : '#72F2FA';
        ctx.lineWidth = 1.6;
        for (const ox of [-5, 5]) {
          ctx.beginPath();
          ctx.moveTo(kb.x + ox, kb.y + 2);
          ctx.lineTo(kb.x + ox, kb.y - 26 * recoilT - 8);
          ctx.stroke();
        }
      }

      // Upgrade concentric flash ring when crossing 100% Volt Charge
      if (evoFlash) {
        const ef = 1 - Math.max(0, Math.min(1, engine.kickbackUpgradeFlashMs / 700));
        ctx.save();
        ctx.globalAlpha = 1 - ef;
        ctx.strokeStyle = '#FFE066';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(kb.x, kb.y - 2, 10 + ef * 16, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Pulsing beacon rays behind armed TowerCore
      if (armed) {
        const rayPulse = Math.floor(timeSec * 8) % 2 === 0;
        ctx.strokeStyle = rayPulse ? '#FFE066' : '#5CE1E6';
        ctx.lineWidth = 1;
        for (let r = 0; r < 4; r++) {
          const ang = -Math.PI * 0.85 + r * 0.56 + Math.sin(timeSec * 4) * 0.1;
          ctx.beginPath();
          ctx.moveTo(kb.x + Math.cos(ang) * 11, kb.y - 8 + Math.sin(ang) * 10);
          ctx.lineTo(kb.x + Math.cos(ang) * 15, kb.y - 8 + Math.sin(ang) * 14);
          ctx.stroke();
        }
      } else if (chargeFrac >= 0.25) {
        // Rising crisp cyan static spark pixels as CapacitorNode charges up
        const sparkCount = chargeFrac >= 0.7 ? 3 : 2;
        for (let s = 0; s < sparkCount; s++) {
          const spY = Math.round(kb.y + 2 - ((timeSec * 18 + s * 7) % 16));
          const spX = Math.round(kb.x - 6 + ((s * 6) % 13));
          ctx.fillStyle = s % 2 === 0 ? '#5CE1E6' : '#FFE066';
          ctx.fillRect(spX, spY, 2, 2);
        }
      }

      ctx.save();
      ctx.translate(kb.x, Math.round(kb.y - (armed ? 4 : 2) + hopY));
      ctx.scale(sqX, sqY);
      drawTable3SpriteFrame(
        ctx,
        armed ? 'kickbackB' : 'kickbackA',
        frame,
        0,
        0,
        1,
        kb.flipX,
      );
      ctx.restore();
      ctx.restore();
    }

    // 5. Unified EMBLEM 03 Ball Saver Gauge centered below A-P-E-X arc
    drawEmblemBallSaver(ctx, { tableId: 'table3', state, nowMs: timeSec * 1000 });

    // 6. Center Drain Pin (161, 822)
    const pinLevel = state.shopStore.getModLevel('reinforcedPin');
    const pinR = state.getEffectiveCenterPinSpec().radius;
    const pinFlash = engine.centerPinFlashMs > 0;
    ctx.save();
    if (pinFlash) {
      ctx.strokeStyle = '#5CE1E6';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(engine.centerPinPos.x, engine.centerPinPos.y, pinR + 2.5, 0, Math.PI * 2);
      ctx.stroke();
    } else if (state.easyMode) {
      const pulse = 0.4 + 0.25 * Math.sin(timeSec * 6);
      ctx.strokeStyle = `rgba(110, 240, 155, ${pulse.toFixed(2)})`;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(engine.centerPinPos.x, engine.centerPinPos.y, pinR + 3.2, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(engine.centerPinPos.x, engine.centerPinPos.y, pinR, 0, Math.PI * 2);
    ctx.fillStyle = pinFlash ? '#FFF8CC' : pinLevel > 0 || state.easyMode ? '#F2C94C' : '#9BB0C9';
    ctx.fill();
    ctx.strokeStyle = '#070B14';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();
  }

  private drawCapacitorPlungerChute(
    ctx: CanvasRenderingContext2D,
    engine: Table3Engine,
    timeSec: number,
  ): void {
    const cx = engine.plungerCenterX;
    const rawPull = engine.plungerVisualPull;
    const pull = Math.max(0, Math.min(1, rawPull));
    const pullPx = Math.max(-0.14, Math.min(1, rawPull)) * engine.plungerMaxPullPx;
    const tipY = engine.plungerRestingY + pullPx;
    const baseY = 856;
    const blastFrac = Math.max(0, Math.min(1, engine.plungerBlastMs / 260));
    const burstAmt = Math.max(blastFrac, rawPull < -0.02 ? Math.min(1, -rawPull * 6) : 0);
    const overcharged = pull > 0.70;
    const isIdle = pull < 0.04 && blastFrac === 0;

    // Animated 180° polarity spin-flip across 50% -> 62% pull (OrbNode -> OrbApex)
    const flipT = Math.max(0, Math.min(1, (pull - 0.50) / 0.12));
    const easeFlip = flipT * flipT * (3 - 2 * flipT);
    const isOrbApex = easeFlip > 0.5;
    const isFlipping = flipT > 0.05 && flipT < 0.95;

    const trembleX = overcharged ? Math.sin(timeSec * 85) * (0.7 + (pull - 0.70) * 2.2) : 0;
    const idleBob = isIdle ? Math.sin(timeSec * 3.8) * 0.65 : 0;
    const blink = isIdle && !engine.rescueBoost.armed && Math.floor(timeSec * 6.5) % 24 === 0;

    // Squash while charging; vertical stretch on release recoil
    const scaleX = burstAmt > 0 ? 1 - burstAmt * 0.14 : 1 + pull * 0.16;
    const scaleY = burstAmt > 0 ? 1 + burstAmt * 0.22 : 1 - pull * 0.18;

    ctx.save();
    // 1. Storm-glass linear electromagnetic railgun barrel
    ctx.fillStyle = 'rgba(10, 17, 32, 0.86)';
    ctx.fillRect(320, 198, 26, 658);

    // Twin vertical brushed-copper & cyan-trimmed electromagnetic rails
    ctx.fillStyle = '#3D2E1E';
    ctx.fillRect(320, 198, 3, 658);
    ctx.fillRect(343, 198, 3, 658);
    ctx.fillStyle = overcharged || blastFrac > 0.3 ? '#FFE066' : '#D9A834';
    ctx.fillRect(321, 202, 1.4, 650);
    ctx.fillRect(343.6, 202, 1.4, 650);
    ctx.fillStyle = overcharged || blastFrac > 0.2 ? '#FFF8CC' : 'rgba(92, 225, 230, 0.65)';
    ctx.fillRect(322.6, 202, 1, 650);
    ctx.fillRect(342.4, 202, 1, 650);

    // 2. 6 Sequential bottom-to-top horizontal electromagnetic coil rings with animated pulse wave
    const coilYs = [776, 752, 728, 704, 680, 656];
    const litCount = pull > 0.03 ? Math.ceil(pull * coilYs.length) : 0;
    const waveSpeed = 2.4 + pull * 7.5;
    const scanPhase = (timeSec * waveSpeed) % coilYs.length;
    for (let i = 0; i < coilYs.length; i++) {
      const cy = coilYs[i];
      const isLit = i < litCount || blastFrac > 0.25;
      const distToWave = Math.abs(scanPhase - i);
      const waveHot = distToWave < 0.7 || Math.abs(scanPhase - coilYs.length - i) < 0.7;
      ctx.fillStyle = '#070B14';
      ctx.fillRect(320, cy - 3, 26, 6);
      if (blastFrac > 0.25) {
        ctx.fillStyle = '#FFF8CC';
      } else if (isLit) {
        ctx.fillStyle =
          pull > 0.75 || (waveHot && pull > 0.25)
            ? '#FFF8CC'
            : i >= 3
              ? '#FFE066'
              : '#5CE1E6';
      } else if (waveHot) {
        ctx.fillStyle = 'rgba(92, 225, 230, 0.55)';
      } else {
        ctx.fillStyle = '#1D2940';
      }
      ctx.fillRect(321.5, cy - 1.5, 23, 3);
      if (isLit || waveHot) {
        ctx.fillStyle = '#070B14';
        ctx.fillRect(326, cy - 1.5, 2, 3);
        ctx.fillRect(338, cy - 1.5, 2, 3);
      }
    }

    // Subtle upper depth ticks along upper railgun barrel
    for (let y = 260; y <= 620; y += 64) {
      ctx.fillStyle = 'rgba(217, 168, 52, 0.35)';
      ctx.fillRect(323, y, 4, 2);
      ctx.fillRect(339, y, 4, 2);
    }

    // High-voltage crackling side arcs jumping between rails above 70% pull
    if (overcharged) {
      ctx.strokeStyle = Math.floor(timeSec * 30) % 2 === 0 ? '#72F2FA' : '#FFE066';
      ctx.lineWidth = 1.6;
      for (let a = 0; a < 3; a++) {
        const ay = 668 + a * 38 + Math.sin(timeSec * 40 + a * 2.1) * 8;
        ctx.beginPath();
        ctx.moveTo(322, ay);
        ctx.lineTo(329, ay + (a % 2 === 0 ? -4 : 4));
        ctx.lineTo(337, ay + (a % 2 === 0 ? 3 : -3));
        ctx.lineTo(344, ay);
        ctx.stroke();
      }
    }

    // 3. Telescoping insulated hydraulic-capacitor rod & plasma charge beam
    ctx.fillStyle = '#1E2C47';
    ctx.strokeStyle = '#070B14';
    ctx.lineWidth = 1.5;
    ctx.fillRect(322, baseY - 4, 22, 8);
    ctx.strokeRect(322, baseY - 4, 22, 8);

    const rodTop = tipY + 14;
    const rodH = Math.max(4, baseY - 4 - rodTop);
    ctx.fillStyle = '#263554';
    ctx.fillRect(cx - 5, rodTop, 10, rodH);
    ctx.strokeStyle = '#070B14';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(cx - 5, rodTop, 10, rodH);
    ctx.fillStyle =
      burstAmt > 0.2 || pull > 0.75 ? '#FFF8CC' : pull > 0.35 ? '#FFE066' : '#5CE1E6';
    ctx.fillRect(cx - 2, rodTop + 1, 4, Math.max(2, rodH - 2));

    // 4. Multi-Stage Animated OrbNode -> OrbApex Capacitor Piston Head
    const px = cx + trembleX;
    const py = tipY + 10 + idleBob;
    const pr = 9.5;

    // Rotating dashed electric charge aura ring
    if (pull > 0.08 || burstAmt > 0.15) {
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(timeSec * (2.6 + pull * 10));
      ctx.strokeStyle = overcharged || burstAmt > 0.2 ? '#FFF8CC' : isOrbApex ? '#FFE066' : '#5CE1E6';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.arc(0, 0, pr + 3.2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    // Orbiting cyan static sparks at idle
    if (isIdle) {
      for (let s = 0; s < 2; s++) {
        const ang = timeSec * 2.2 + s * Math.PI;
        const sx = Math.round(px + Math.cos(ang) * (pr + 2.8));
        const sy = Math.round(py + Math.sin(ang) * (pr * 0.78));
        ctx.fillStyle = s === 0 ? '#5CE1E6' : '#FFE066';
        ctx.fillRect(sx - 1, sy - 1, 2, 2);
      }
    }

    // Polarity-flip discharge flash ring + 4 cross-sparks across 50%..62% pull
    if (isFlipping) {
      const fRingR = pr + 2 + flipT * 10;
      ctx.save();
      ctx.globalAlpha = Math.sin(flipT * Math.PI);
      ctx.strokeStyle = '#FFE066';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(px, py, fRingR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = '#72F2FA';
      ctx.lineWidth = 1.5;
      for (let sp = 0; sp < 4; sp++) {
        const sa = sp * (Math.PI * 0.5) + Math.PI * 0.25;
        ctx.beginPath();
        ctx.moveTo(px + Math.cos(sa) * (pr + 1), py + Math.sin(sa) * (pr + 1));
        ctx.lineTo(px + Math.cos(sa) * (fRingR + 3), py + Math.sin(sa) * (fRingR + 3));
        ctx.stroke();
      }
      ctx.restore();
    }

    ctx.save();
    ctx.translate(px, py);
    ctx.scale(scaleX, scaleY);

    // Outer solid backing ring
    ctx.beginPath();
    ctx.arc(0, 0, pr + 1.4, 0, Math.PI * 2);
    ctx.fillStyle = isOrbApex ? '#FFE066' : pull > 0.15 ? '#5CE1E6' : '#070B14';
    ctx.fill();

    // Cyber-Tactical Capacitor Plunger Core (replaces legacy split-hemisphere cap)
    ctx.save();
    ctx.rotate(easeFlip * Math.PI);
    drawCrewSyncCoreIcon(ctx, 0, 0, pr, isOrbApex ? 'tier-3' : pull > 0.45 ? 'tier-2' : 'tier-1', {
      scale: 1.06,
    });
    ctx.restore();

    // Crisp outer rim
    ctx.strokeStyle = isOrbApex ? '#FFE066' : pull > 0.15 ? '#5CE1E6' : '#070B14';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, 0, pr, 0, Math.PI * 2);
    ctx.stroke();

    // Clean upward launch-ready chevron overlay (keeps Crew Sync sprite sharp)
    ctx.strokeStyle = isOrbApex ? '#FFF8CC' : pull > 0.15 ? '#5CE1E6' : '#E6FAFF';
    ctx.lineWidth = 1.6;
    ctx.globalAlpha = blink ? 0.55 : isIdle ? 0.8 : 1;
    ctx.beginPath();
    ctx.moveTo(-4, 1.5);
    ctx.lineTo(0, -3);
    ctx.lineTo(4, 1.5);
    ctx.stroke();
    ctx.globalAlpha = 1;

    // Overdrive crackling sparks around the capacitor rim when charged
    if (isOrbApex && (overcharged || Math.floor(timeSec * 18) % 2 === 0)) {
      ctx.strokeStyle = '#72F2FA';
      ctx.lineWidth = 1.2;
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(side * (pr - 1), 0.5);
        ctx.lineTo(side * (pr + 3), -1.5);
        ctx.lineTo(side * (pr + 1.5), 2.5);
        ctx.stroke();
      }
    }
    ctx.restore();

    // 5. Railgun Firing Flash + expanding circular shockwave ring
    if (engine.plungerBlastMs > 0) {
      const bf = engine.plungerBlastMs / 260;
      const streakH = 120 + engine.plungerBlastPower * 240;
      const sy = Math.max(202, tipY - streakH);
      ctx.save();
      ctx.globalAlpha = bf;
      // Expanding circular discharge ring
      const shockR = 6 + (1 - bf) * 18;
      ctx.strokeStyle = '#FFE066';
      ctx.lineWidth = 2.4 * bf;
      ctx.beginPath();
      ctx.arc(cx, tipY, shockR, 0, Math.PI * 2);
      ctx.stroke();

      // Twin-rail plasma streak
      ctx.strokeStyle = '#5CE1E6';
      ctx.lineWidth = 5 * bf;
      ctx.beginPath();
      ctx.moveTo(324, tipY);
      ctx.lineTo(324, sy);
      ctx.moveTo(342, tipY);
      ctx.lineTo(342, sy);
      ctx.stroke();
      ctx.strokeStyle = '#FFF8CC';
      ctx.lineWidth = 3 * bf;
      ctx.beginPath();
      ctx.moveTo(cx, tipY);
      ctx.lineTo(cx, sy + 20);
      ctx.stroke();
      ctx.restore();
    }

    // Armed TAP! BOOST magnetic tape-drive rescue emblem
    if (engine.rescueBoost.armed) {
      const pulse = 0.7 + 0.3 * Math.sin(timeSec * 12);
      ctx.fillStyle = `rgba(242, 201, 76, ${pulse.toFixed(2)})`;
      ctx.fillRect(240, 622, 76, 22);
      ctx.strokeStyle = '#0B101D';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(240, 622, 76, 22);
      drawPixelText(ctx, 'TAP! BOOST', 278, 629, '#0B101D', 1, 'center');
    }

    // Active crisp jagged cyan/gold Thunderbolt rescue bolt projectile
    if (engine.rescueBoost.projectileActive) {
      const bx = engine.rescueBoost.projX;
      const by = engine.rescueBoost.projY;
      ctx.fillStyle = '#FFE066';
      ctx.beginPath();
      ctx.arc(bx, by, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#5CE1E6';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.strokeStyle = '#FFF8CC';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(bx, by - 14);
      ctx.lineTo(bx - 4, by - 4);
      ctx.lineTo(bx + 4, by + 2);
      ctx.lineTo(bx, by + 12);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawFlippers(
    ctx: CanvasRenderingContext2D,
    engine: Table3Engine,
    timeSec: number,
  ): void {
    drawCrispFlipper(ctx, {
      pivotX: engine.leftFlipper.pivotX,
      pivotY: engine.leftFlipper.pivotY,
      angle: engine.leftFlipper.currentAngle,
      length: engine.leftFlipper.length,
      thickness: engine.leftFlipper.thickness,
      side: 'left',
      variant: 'table3',
    });
    drawCrispFlipper(ctx, {
      pivotX: engine.rightFlipper.pivotX,
      pivotY: engine.rightFlipper.pivotY,
      angle: engine.rightFlipper.currentAngle,
      length: engine.rightFlipper.length,
      thickness: engine.rightFlipper.thickness,
      side: 'right',
      variant: 'table3',
    });
    this.drawVirtualUpperFlipper(ctx, engine, timeSec);
  }

  private drawVirtualUpperFlipper(
    ctx: CanvasRenderingContext2D,
    engine: Table3Engine,
    timeSec: number,
  ): void {
    const f = engine.upperRightFlipper;
    const active = f.pressed;
    const phaseFlash = Math.max(0, Math.min(1, engine.upperFlipperPhaseFlashMs / 150));
    const reach = f.length - f.thickness;
    const rBase = f.thickness * 0.52;
    const rTip = f.thickness * 0.36;

    ctx.save();
    // 1. Compact wall-mounted Amber Laser-Gate emitter housing at pivot (298, 508)
    ctx.beginPath();
    ctx.arc(f.pivotX, f.pivotY, 8.2, 0, Math.PI * 2);
    ctx.fillStyle = '#162440';
    ctx.fill();
    ctx.strokeStyle = '#0B101D';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(f.pivotX, f.pivotY, 5.6, 0, Math.PI * 2);
    ctx.strokeStyle = '#F2C94C';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(f.pivotX, f.pivotY, 3.0, 0, Math.PI * 2);
    ctx.fillStyle = active || phaseFlash > 0 ? '#FFF8CC' : '#F2C94C';
    ctx.fill();

    // 2. Tapered Amber Laser-Gate barrier blade
    ctx.translate(f.pivotX, f.pivotY);
    ctx.rotate(f.currentAngle);

    ctx.beginPath();
    ctx.arc(0, 0, rBase, Math.PI * 0.5, Math.PI * 1.5);
    ctx.lineTo(reach, -rTip);
    ctx.arc(reach, 0, rTip, -Math.PI * 0.5, Math.PI * 0.5);
    ctx.closePath();

    const fillAlpha = Math.min(0.78, (active ? 0.58 : 0.24) + phaseFlash * 0.36);
    ctx.fillStyle = active
      ? `rgba(255, 224, 102, ${fillAlpha.toFixed(2)})`
      : `rgba(242, 201, 76, ${fillAlpha.toFixed(2)})`;
    ctx.fill();

    if (active || phaseFlash > 0.2) {
      ctx.strokeStyle = active ? '#FFF8CC' : '#FFE066';
      ctx.lineWidth = 1.9;
      ctx.stroke();
    } else {
      ctx.strokeStyle = '#F2C94C';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 3]);
      ctx.lineDashOffset = -timeSec * 16;
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Inner amber laser containment core line
    ctx.strokeStyle = active ? '#FFF8CC' : phaseFlash > 0 ? '#FFE066' : 'rgba(242, 201, 76, 0.78)';
    ctx.lineWidth = active ? 2.1 : 1.4;
    ctx.beginPath();
    ctx.moveTo(4, 0);
    ctx.lineTo(reach - 1, 0);
    ctx.stroke();

    // Subtle upward pass-through chevrons signifying one-way virtual blade
    if (!active) {
      const chevAlpha = 0.4 + 0.25 * Math.sin(timeSec * 5);
      ctx.strokeStyle = `rgba(255, 248, 204, ${(chevAlpha + phaseFlash * 0.4).toFixed(2)})`;
      ctx.lineWidth = 1.2;
      for (const cx of [14, 26]) {
        ctx.beginPath();
        ctx.moveTo(cx - 2.5, 1.5);
        ctx.lineTo(cx, -2.5);
        ctx.lineTo(cx + 2.5, 1.5);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  private drawBalls(
    ctx: CanvasRenderingContext2D,
    engine: Table3Engine,
    state: GameState,
  ): void {
    const ballTheme = state.getBallColorTheme();
    const enc = engine.catchEncounter;
    const tr = engine.teslaRoulette;
    const hideCapturedId =
      enc.active && (enc.phase === 'WOBBLING' || enc.phase === 'CAUGHT')
        ? enc.capturedBallId
        : null;
    const hideRouletteId = tr.ballCaptured ? tr.capturedBallId : null;
    for (let i = 0; i < engine.balls.length; i++) {
      const inst = engine.balls[i];
      if (hideCapturedId !== null && inst.body.id === hideCapturedId) continue;
      if (hideRouletteId !== null && inst.body.id === hideRouletteId) continue;
      if (engine.isBallWarping(inst.body.id)) continue;
      const onRamp = engine.rampRide.active && i === engine.rampRide.ballIndex;
      const scale =
        onRamp
          ? 1.10
          : engine.capacitorLaunch.active && i === engine.capacitorLaunch.activeBallIndex
            ? engine.capacitorLaunch.ballScale
            : 1;
      if (onRamp) {
        ctx.save();
        ctx.fillStyle = 'rgba(5, 9, 18, 0.42)';
        ctx.beginPath();
        ctx.ellipse(
          inst.body.position.x + 5,
          inst.body.position.y + 7,
          8.5,
          6.5,
          0,
          0,
          Math.PI * 2,
        );
        ctx.fill();
        ctx.restore();
      }
      ctx.save();
      if (scale !== 1) {
        ctx.translate(inst.body.position.x, inst.body.position.y);
        ctx.scale(scale, scale);
        ctx.translate(-inst.body.position.x, -inst.body.position.y);
      }
      drawPinball(ctx, {
        x: inst.body.position.x,
        y: inst.body.position.y,
        vx: inst.body.velocity.x,
        vy: inst.body.velocity.y,
        ballRoll: inst.roll,
        theme: ballTheme,
        elevatedOnRamp: onRamp,
      });
      ctx.restore();
    }
  }

  private drawCenterTeslaRoulette(
    ctx: CanvasRenderingContext2D,
    engine: Table3Engine,
    state: GameState,
    timeSec: number,
  ): void {
    const tr = engine.teslaRoulette;
    if (tr.phase === 'IDLE') return;
    if (
      tr.phase === 'ACTIVE' &&
      (engine.catchEncounter.active || engine.skywayBoss.active || state.upgradeModeActive)
    ) {
      return;
    }

    const cx = tr.x;
    const cy = tr.y;
    const r = 52;
    const pulse = Math.floor(timeSec * 7) % 2 === 0;

    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    if (tr.phase === 'ACTIVE' || tr.phase === 'SUCKING' || tr.phase === 'SPITTING') {
      // Outer pulsing gold/cyan suction halo
      ctx.strokeStyle = pulse ? '#FFE066' : '#5CE1E6';
      ctx.lineWidth = tr.phase === 'ACTIVE' ? 2.6 : 3.4;
      ctx.globalAlpha = tr.phase === 'ACTIVE' ? 0.88 : 1;
      ctx.beginPath();
      ctx.arc(cx, cy, r + 4, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;

      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.clip();

      ctx.fillStyle = tr.flashMs > 0 ? '#1C3559' : '#0B162B';
      ctx.globalAlpha = tr.phase === 'ACTIVE' ? 0.88 : 0.96;
      ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
      ctx.globalAlpha = 1;

      // Concentric forensic hex-radar calibration rings & crosshairs
      const ringRadii = [46, 34, 23, 13];
      const ringColors = ['#12223C', '#162C4D', '#0E1B33', '#050A14'];
      for (let i = 0; i < ringRadii.length; i++) {
        ctx.fillStyle = ringColors[i];
        ctx.beginPath();
        ctx.arc(cx, cy, ringRadii[i], 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = i % 2 === 0 ? 'rgba(62, 196, 212, 0.32)' : 'rgba(242, 201, 76, 0.24)';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(62, 196, 212, 0.28)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(cx - r, cy);
      ctx.lineTo(cx + r, cy);
      ctx.moveTo(cx, cy - r);
      ctx.lineTo(cx, cy + r);
      ctx.stroke();

      // 4 Rotating smooth forensic hex-radar sweep arms & wedge arcs
      for (let arm = 0; arm < 4; arm++) {
        const baseAng = tr.spinPhase + (arm * Math.PI) / 2;
        const isMain = arm % 2 === 0;
        ctx.strokeStyle = isMain ? '#3EC4D4' : '#F2C94C';
        ctx.lineWidth = isMain ? 2.6 : 1.8;
        ctx.beginPath();
        ctx.arc(cx, cy, isMain ? 40 : 28, baseAng, baseAng + 0.95);
        ctx.stroke();

        ctx.strokeStyle = isMain ? 'rgba(62, 196, 212, 0.85)' : 'rgba(242, 201, 76, 0.72)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(baseAng) * 12, cy + Math.sin(baseAng) * 12);
        ctx.lineTo(cx + Math.cos(baseAng) * (r - 4), cy + Math.sin(baseAng) * (r - 4));
        ctx.stroke();
      }

      // Calibration tick marks along outer rim
      ctx.strokeStyle = 'rgba(62, 196, 212, 0.65)';
      ctx.lineWidth = 1.2;
      for (let t = 0; t < 12; t++) {
        const ta = (t * Math.PI * 2) / 12;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(ta) * (r - 5), cy + Math.sin(ta) * (r - 5));
        ctx.lineTo(cx + Math.cos(ta) * (r - 1), cy + Math.sin(ta) * (r - 1));
        ctx.stroke();
      }

      // Orbiting cyan static sparks spiraling into the capacitor core
      for (let b = 0; b < 6; b++) {
        const phase = ((tr.spinPhase * 0.45 + b / 6) % 1 + 1) % 1;
        const rad = (1 - phase) * (r - 10) + 7;
        const ang = tr.spinPhase * 1.4 + b * 1.05 - phase * 2.4;
        ctx.fillStyle = b % 2 === 0 ? '#72F2FA' : '#FFF8CC';
        ctx.globalAlpha = 0.85 * (1 - phase * 0.4);
        ctx.fillRect(
          Math.round(cx + Math.cos(ang) * rad - 1.5),
          Math.round(cy + Math.sin(ang) * rad - 1.5),
          3,
          3,
        );
      }
      ctx.globalAlpha = 1;

      // Dark center capacitor core
      ctx.fillStyle = '#040812';
      ctx.beginPath();
      ctx.arc(cx, cy, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#5CE1E6';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Spiraling shrinking captured Pinball during SUCKING / SPITTING
      if (tr.ballCaptured && (tr.phase === 'SUCKING' || tr.phase === 'SPITTING')) {
        const cap = engine.balls.find((inst) => inst.body.id === tr.capturedBallId);
        if (cap) {
          const bx = cap.body.position.x;
          const by = cap.body.position.y;
          const scale = Math.max(0.32, 1 - tr.ballDepth * 0.68);
          ctx.save();
          ctx.translate(bx, by);
          ctx.scale(scale, scale);
          ctx.translate(-bx, -by);
          drawPinball(ctx, {
            x: bx,
            y: by,
            vx: cap.body.velocity.x,
            vy: cap.body.velocity.y,
            ballRoll: cap.roll,
            theme: state.getBallColorTheme(),
            elevatedOnRamp: false,
          });
          ctx.restore();
        }
      }

      // Expanding electric burst ring on SPITTING
      if (tr.phase === 'SPITTING') {
        const burstProg = Math.min(1, tr.timerMs / 240);
        ctx.strokeStyle = '#FFF8CC';
        ctx.lineWidth = 3.2 * (1 - burstProg * 0.5);
        ctx.globalAlpha = 1 - burstProg * 0.5;
        ctx.beginPath();
        ctx.arc(cx, cy, 12 + burstProg * 40, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }

      ctx.restore();

      if (tr.phase === 'ACTIVE') {
        drawPixelText(
          ctx,
          pulse ? 'ROULETTE' : 'SCANNER',
          cx,
          cy - 34,
          pulse ? '#FFF8CC' : '#3EC4D4',
          1,
          'center',
          '#0B101D',
        );
      }

      ctx.restore();
      return;
    }

    // === ROULETTE & REVEAL PHASE: ELECTRIC BONUS WHEEL ===
    const options = engine.getActiveTeslaRouletteOptions();
    const count = options.length;
    const slice = (Math.PI * 2) / count;
    const isReveal = tr.phase === 'REVEAL';

    ctx.fillStyle = '#070B14';
    ctx.beginPath();
    ctx.arc(cx, cy, r + 5, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = isReveal ? (pulse ? '#FFF8CC' : '#F2C94C') : '#5CE1E6';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(cx, cy, r + 4, 0, Math.PI * 2);
    ctx.stroke();

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(tr.wheelAngle);
    for (let i = 0; i < count; i++) {
      const opt = options[i];
      const a0 = i * slice - slice * 0.5;
      const a1 = a0 + slice;
      const isWinner = isReveal && i === tr.selectedIndex;

      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, r, a0, a1);
      ctx.closePath();
      ctx.fillStyle = isWinner && pulse ? '#FFF8CC' : opt.color;
      ctx.fill();
      ctx.strokeStyle = '#070B14';
      ctx.lineWidth = 1.8;
      ctx.stroke();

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
        isWinner && pulse ? '#070B14' : '#FFFFFF',
        1,
        'center',
        isWinner && pulse ? undefined : '#070B14',
      );
      ctx.restore();

      const px = Math.cos(a0) * (r - 3.5);
      const py = Math.sin(a0) * (r - 3.5);
      ctx.fillStyle = '#F2C94C';
      ctx.strokeStyle = '#070B14';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(px, py, 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();

    // Center Cyber-Tactical Energy Core hub cap
    drawCyberRouletteHub(ctx, cx, cy, 13.5, state.getBallColorTheme().id, {
      outlineColor: '#070B14',
      pulseHighlight: isReveal && pulse,
    });

    // Fixed top golden downward pointer triangle
    ctx.beginPath();
    ctx.moveTo(cx, cy - r + 7);
    ctx.lineTo(cx - 8, cy - r - 9);
    ctx.lineTo(cx + 8, cy - r - 9);
    ctx.closePath();
    ctx.fillStyle = isReveal && pulse ? '#FFF8CC' : '#F2C94C';
    ctx.fill();
    ctx.strokeStyle = '#070B14';
    ctx.lineWidth = 1.8;
    ctx.stroke();

    if (!isReveal) {
      drawPixelText(
        ctx,
        tr.brakeUsed ? 'BRAKED!' : 'FLIPPER: SLOW',
        cx,
        cy - r - 20,
        tr.brakeUsed ? '#F2C94C' : pulse ? '#FFF8CC' : '#5CE1E6',
        1,
        'center',
        '#070B14',
      );
    }

    // Live prize readout pill below wheel (y = 540)
    const activeOpt = options[tr.currentIndex] ?? options[0];
    const pillW = 86;
    const pillH = 16;
    const pillX = Math.round(cx - pillW / 2);
    const pillY = Math.round(cy + r + 8);
    ctx.fillStyle = '#070B14';
    ctx.fillRect(pillX - 1, pillY - 1, pillW + 2, pillH + 2);
    ctx.fillStyle = isReveal ? (pulse ? '#F2C94C' : activeOpt.color) : '#122038';
    ctx.fillRect(pillX, pillY, pillW, pillH);
    ctx.strokeStyle = isReveal ? '#FFF8CC' : activeOpt.color;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(pillX, pillY, pillW, pillH);
    drawPixelText(
      ctx,
      activeOpt.label,
      cx,
      pillY + 4,
      isReveal && pulse ? '#070B14' : '#FFFFFF',
      1,
      'center',
      isReveal && pulse ? undefined : '#070B14',
    );
    ctx.restore();
  }

  private drawSkywayBoss(
    ctx: CanvasRenderingContext2D,
    engine: Table3Engine,
    state: GameState,
  ): void {
    // 1. BoltApex / Rare WingNode Final Skyway Boss
    if (engine.skywayBoss.active && !state.upgradeModeActive) {
      const boss = engine.skywayBoss;
      const spec = TABLE3_SPECIMEN_BY_ID[boss.species];
      const bobY = Math.sin(boss.wingPhase) * 4;
      const squash = boss.recoilMs > 0 ? 0.88 : 1;

      ctx.save();
      // Electric aura ring
      ctx.beginPath();
      ctx.arc(boss.x, boss.y + bobY, boss.radius + 5, 0, Math.PI * 2);
      ctx.fillStyle = boss.flashMs > 0 ? 'rgba(255, 248, 204, 0.45)' : 'rgba(92, 225, 230, 0.2)';
      ctx.fill();
      ctx.strokeStyle = boss.isVariant ? '#FFF8B8' : '#F2C94C';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.save();
      ctx.translate(boss.x, boss.y + bobY);
      ctx.scale(1 / squash, squash);
      drawSpecimenSprite(ctx, spec, {
        x: 0,
        y: 0,
        scale: 1.5,
        isVariant: boss.isVariant,
        silhouette: false,
      });
      ctx.restore();

      // Segmented HP bar & timer above boss
      const barW = 64;
      const barX = boss.x - barW / 2;
      const barY = boss.y - 36;
      ctx.fillStyle = '#070B14';
      ctx.fillRect(barX - 1, barY - 1, barW + 2, 7);
      const segW = barW / boss.maxHp;
      for (let i = 0; i < boss.maxHp; i++) {
        ctx.fillStyle = i < boss.hp ? (boss.hp <= 2 ? '#E04848' : '#F2C94C') : '#1B253A';
        ctx.fillRect(barX + i * segW + 0.5, barY, segW - 1, 5);
      }
      const bossLabel = spec?.name ?? boss.species.toUpperCase();
      drawPixelText(
        ctx,
        `${bossLabel} ${formatTimerClock(boss.timeRemainingMs, 0)}`,
        boss.x,
        barY - 9,
        '#FFE066',
        1,
        'center',
        '#0B101D',
      );
      ctx.restore();
    }
  }

  private drawCenterCatchEncounter(
    ctx: CanvasRenderingContext2D,
    engine: Table3Engine,
    _state: GameState,
    timeSec: number,
  ): void {
    // 2. Wild Electric Capture Mode Encounter (shared compact clear-view target halo)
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
        outlineColor: '#0B101D',
        accentColor: '#5CE1E6',
        accentRgb: '92, 225, 230',
        pipDimColor: '#1B253A',
        labelColor: '#72F2FA',
        nowMs: timeSec * 1000,
        drawSprite: (sx, sy, scale, isUnknown, showVariant) => {
          drawSpecimenSprite(ctx, spec, {
            x: sx,
            y: sy,
            scale,
            isVariant: showVariant,
            silhouette: isUnknown,
          });
        },
      });
    }
  }

  private drawVoltWarpCircuit(
    ctx: CanvasRenderingContext2D,
    engine: Table3Engine,
    timeSec: number,
  ): void {
    const vw = engine.voltWarp;
    const hasRides = vw.rides.length > 0;
    const isEnergized = vw.lit || hasRides;
    const isGraceOpen = vw.multiballGraceMs > 0;
    const pulse = Math.floor(timeSec * 8) % 2 === 0;

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const tracePath = (list: readonly Vec2[]): void => {
      if (list.length < 2) return;
      ctx.beginPath();
      ctx.moveTo(list[0].x, list[0].y);
      for (let i = 1; i < list.length; i++) {
        ctx.lineTo(list[i].x, list[i].y);
      }
    };

    // PCB bus dark recess border (trunk)
    ctx.strokeStyle = '#070B14';
    ctx.lineWidth = 6.5;
    tracePath(engine.voltWarpTrunkPoints);
    ctx.stroke();

    // Inner copper/cyan circuit trace
    ctx.strokeStyle = hasRides ? '#FFE066' : vw.lit ? '#5CE1E6' : '#1B2E4B';
    ctx.lineWidth = isEnergized ? 3.2 : 2.6;
    tracePath(engine.voltWarpTrunkPoints);
    ctx.stroke();

    // Active branch traces for each concurrent Volt-Warp ride
    for (const ride of vw.rides) {
      const branch = engine.getVoltWarpPathPointsForRide(ride).slice(engine.voltWarpTrunkPoints.length - 1);
      ctx.strokeStyle = '#070B14';
      ctx.lineWidth = 6.2;
      tracePath(branch);
      ctx.stroke();
      ctx.strokeStyle = '#FFE066';
      ctx.lineWidth = 3.0;
      tracePath(branch);
      ctx.stroke();
    }

    if (isEnergized) {
      // Crisp bright centerline
      ctx.strokeStyle = '#FFF8CC';
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 6]);
      ctx.lineDashOffset = -timeSec * (hasRides ? 90 : 32);
      tracePath(engine.voltWarpTrunkPoints);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Solder-pad nodes at each bend of the trunk
    for (let i = 1; i < engine.voltWarpTrunkPoints.length; i++) {
      const p = engine.voltWarpTrunkPoints[i];
      ctx.fillStyle = '#070B14';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 3.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = isEnergized ? (i % 2 === 0 ? '#FFE066' : '#5CE1E6') : '#2C4366';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Top crown emitter node at (218, 56)
    ctx.fillStyle = '#070B14';
    ctx.beginPath();
    ctx.arc(218, 56, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = isEnergized ? (pulse ? '#FFF8CC' : '#5CE1E6') : '#233252';
    ctx.beginPath();
    ctx.arc(218, 56, 3.6, 0, Math.PI * 2);
    ctx.fill();

    // Animated traveling gold pulse beads when lit
    if (isEnergized && engine.voltWarpTrunkPoints.length >= 2) {
      const trunk = engine.voltWarpTrunkPoints;
      const beadCount = hasRides ? 4 : 3;
      const speed = hasRides ? 1.8 : 0.55;
      for (let b = 0; b < beadCount; b++) {
        const u = (timeSec * speed + b / beadCount) % 1;
        const idxF = u * (trunk.length - 1);
        const i0 = Math.floor(idxF);
        const i1 = Math.min(trunk.length - 1, i0 + 1);
        const frac = idxF - i0;
        const bx = trunk[i0].x + (trunk[i1].x - trunk[i0].x) * frac;
        const by = trunk[i0].y + (trunk[i1].y - trunk[i0].y) * frac;
        ctx.fillStyle = '#FFE066';
        ctx.fillRect(Math.round(bx - 1.5), Math.round(by - 1.5), 3, 3);
      }
    }

    // Volt-Warp Gate Socket at (284, 560) below upper-right flipper
    const gx = vw.x;
    const gy = vw.y;
    const r = 13.5;

    // Octagonal copper-coil socket frame
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const ang = (i * Math.PI) / 4 + Math.PI / 8;
      const px = gx + Math.cos(ang) * (r + 1.5);
      const py = gy + Math.sin(ang) * (r + 1.5);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = vw.flashMs > 0 ? '#3D3518' : '#121D33';
    ctx.fill();
    ctx.strokeStyle = '#070B14';
    ctx.lineWidth = 2.4;
    ctx.stroke();
    ctx.strokeStyle = isGraceOpen
      ? pulse
        ? '#FFF8CC'
        : '#FFE066'
      : vw.lit || hasRides
        ? pulse
          ? '#FFE066'
          : '#5CE1E6'
        : '#3B5282';
    ctx.lineWidth = isGraceOpen ? 2.0 : 1.4;
    ctx.stroke();

    // Inner portal disc
    ctx.beginPath();
    ctx.arc(gx, gy, 9.5, 0, Math.PI * 2);
    ctx.fillStyle = vw.lit || hasRides ? '#0E2C42' : '#090F1D';
    ctx.fill();

    if (vw.lit || hasRides) {
      // Swirling electric arcs inside lit portal
      for (let arm = 0; arm < 3; arm++) {
        const ang = timeSec * (isGraceOpen ? 10 : 7) + (arm * Math.PI * 2) / 3;
        ctx.strokeStyle = isGraceOpen || arm === 0 ? '#FFE066' : '#72F2FA';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(gx, gy, 6.2, ang, ang + 1.25);
        ctx.stroke();
      }
      // Animated upward chevron floating above gate
      const chevOff = Math.sin(timeSec * 9) * 1.5;
      ctx.strokeStyle = pulse ? '#FFF8CC' : '#FFE066';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(gx - 4, gy - 17 + chevOff);
      ctx.lineTo(gx, gy - 21 + chevOff);
      ctx.lineTo(gx + 4, gy - 17 + chevOff);
      ctx.stroke();
    } else {
      // Tiny dim unlit core dot
      ctx.fillStyle = '#2C4366';
      ctx.beginPath();
      ctx.arc(gx, gy, 3, 0, Math.PI * 2);
      ctx.fill();
    }

    drawPixelText(
      ctx,
      isGraceOpen ? '2X SAS!' : vw.lit || hasRides ? 'SAS WARP!' : 'SAS WARP',
      gx,
      gy + 17,
      isGraceOpen
        ? pulse
          ? '#FFF8CC'
          : '#FFE066'
        : vw.lit || hasRides
          ? pulse
            ? '#FFE066'
            : '#3EC4D4'
          : '#7B8FA8',
      1,
      'center',
      '#0B101D',
    );
    ctx.restore();
  }

  private drawTable3SignatureActors(
    ctx: CanvasRenderingContext2D,
    engine: Table3Engine,
    state: GameState,
    timeSec: number,
  ): void {
    // 1. ScoutNode — Upper-Left Cheek-Relay Switch Zapper (solid bouncy relay at (98, 242))
    const ds = engine.scoutNodeScout;
    const dx = Math.round(ds.x);
    const dy = Math.round(ds.y);
    const dFrame = resolveThreeFrameIndex(ds.animMs, ds.activeFlashMs, 420, ds.chargeHits >= 1);
    ctx.save();
    ctx.lineWidth = 1;
    // Recessed brass/amber relay bumper pad
    ctx.beginPath();
    ctx.arc(dx, dy, 15.5, 0, Math.PI * 2);
    ctx.fillStyle = ds.activeFlashMs > 0 ? '#3D2E14' : '#162036';
    ctx.fill();
    ctx.strokeStyle = ds.activeFlashMs > 0 || ds.chargeHits >= 1 ? '#FFE066' : '#F2C94C';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(dx, dy, 16.5, 0, Math.PI * 2);
    ctx.strokeStyle = '#0B101D';
    ctx.lineWidth = 1;
    ctx.stroke();

    drawTable3SpriteFrame(ctx, 'scoutNode', dFrame, dx, dy, 1);

    if (ds.activeFlashMs > 0) {
      // Crisp 1px segmented amber whisker-arc pulse (no bloom)
      ctx.strokeStyle = '#FFE066';
      ctx.beginPath();
      ctx.moveTo(dx - 16, dy - 2);
      ctx.lineTo(dx - 22, dy - 4);
      ctx.moveTo(dx - 16, dy + 2);
      ctx.lineTo(dx - 22, dy + 4);
      ctx.moveTo(dx + 16, dy - 2);
      ctx.lineTo(dx + 22, dy - 4);
      ctx.moveTo(dx + 16, dy + 2);
      ctx.lineTo(dx + 22, dy + 4);
      ctx.stroke();
    }
    // 2 crisp cheek-charge pips + RELAY label
    for (let i = 0; i < 2; i++) {
      const px = dx - 7 + i * 8;
      const py = dy + 16;
      ctx.fillStyle = i < ds.chargeHits ? '#FFE066' : '#0E1626';
      ctx.fillRect(px, py, 6, 4);
      ctx.strokeStyle = '#0B101D';
      ctx.strokeRect(px, py, 6, 4);
    }
    drawPixelText(
      ctx,
      'PROBE',
      dx,
      dy - 24,
      ds.activeFlashMs > 0 || ds.chargeHits >= 1 ? '#FFE066' : '#F2C94C',
      1,
      'center',
      '#0B101D',
    );
    ctx.restore();

    // 2. CapacitorNode — Boxless Animated Left-Wall Capacitor Node + Surge-Gated Electric Enclosure
    const mc = engine.capacitorNodeCapacitor;
    const me = engine.capacitorNodeEnclosure;
    const mx = Math.round(mc.x);
    const my = Math.round(mc.y);
    const periodMs = mc.tier === 2 ? 160 : mc.tier === 1 ? 270 : 440;
    const mFrame = resolveThreeFrameIndex(mc.animMs, mc.activeFlashMs, periodMs, mc.tier >= 1);
    const ringRadius = 15 + mc.tier * 2;
    const ringColor =
      mc.tier === 2
        ? Math.floor(timeSec * 8) % 2 === 0
          ? '#FFE066'
          : '#FFF8CC'
        : mc.tier === 1
          ? '#5CE1E6'
          : '#3B5282';

    ctx.save();
    // Subtle circular static floor aura
    ctx.beginPath();
    ctx.arc(mx, my + 2, ringRadius, 0, Math.PI * 2);
    ctx.fillStyle = mc.tier === 2 ? 'rgba(255, 224, 102, 0.22)' : 'rgba(92, 225, 230, 0.14)';
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = ringColor;
    if (mc.tier < 2) {
      ctx.setLineDash([3, 3]);
      ctx.lineDashOffset = -timeSec * (12 + mc.tier * 14);
    }
    ctx.stroke();
    ctx.setLineDash([]);

    // Lively idle wool bounce + energetic hop & squash-and-stretch on hit
    const idleBob = Math.sin(timeSec * (4.0 + mc.tier * 2.5)) * (1.2 + mc.tier * 0.6);
    const hitActive = mc.activeFlashMs > 0;
    const hitFrac = hitActive ? Math.max(0, Math.min(1, mc.activeFlashMs / 260)) : 0;
    const hopY = hitActive ? -Math.sin(hitFrac * Math.PI) * 5 : 0;
    const squashX = hitActive ? 1 + Math.sin(hitFrac * Math.PI) * 0.12 : 1;
    const squashY = hitActive ? 1 - Math.sin(hitFrac * Math.PI) * 0.10 : 1;

    ctx.save();
    ctx.translate(mx, Math.round(my - 1 + idleBob + hopY));
    ctx.scale(squashX, squashY);
    drawTable3SpriteFrame(ctx, 'capacitorNode', mFrame, 0, 0, 1);
    ctx.restore();

    // Orbiting crisp 2x2 static spark pixels scaling by charge tier (2 / 4 / 6)
    const sparkCount = mc.tier === 2 ? 6 : mc.tier === 1 ? 4 : 2;
    const orbitSpeed = 2.6 + mc.tier * 1.4;
    const orbitR = 13 + mc.tier * 2.2;
    for (let s = 0; s < sparkCount; s++) {
      const ang = timeSec * orbitSpeed + (s * Math.PI * 2) / sparkCount;
      const sx = Math.round(mx + Math.cos(ang) * orbitR - 1);
      const sy = Math.round(my + Math.sin(ang) * (orbitR * 0.78) - 1);
      ctx.fillStyle = s % 2 === 0 ? '#5CE1E6' : '#FFE066';
      ctx.fillRect(sx, sy, 2, 2);
    }

    if (mc.tier === 2 || hitActive) {
      ctx.strokeStyle = hitActive ? '#FFF8CC' : '#FFE066';
      ctx.lineWidth = 1;
      for (let a = 0; a < 3; a++) {
        const ang = timeSec * 11 + (a * Math.PI * 2) / 3;
        const r0 = 10;
        const rMid = 14 + ((Math.floor(timeSec * 16 + a) % 2) * 2);
        const r1 = 19;
        ctx.beginPath();
        ctx.moveTo(mx + Math.cos(ang) * r0, my + Math.sin(ang) * r0);
        ctx.lineTo(mx + Math.cos(ang + 0.16) * rMid, my + Math.sin(ang + 0.16) * rMid);
        ctx.lineTo(mx + Math.cos(ang - 0.08) * r1, my + Math.sin(ang - 0.08) * r1);
        ctx.stroke();
      }
    }

    // Steel Paddock Posts & Surge-Gated Electric Enclosure Barrier
    const lockAlpha = Math.max(0, 1 - me.openProgress);
    const posts = [
      { x: 54, y: 516 },
      { x: 54, y: 556 },
    ];
    if (lockAlpha > 0.05) {
      ctx.save();
      ctx.globalAlpha = lockAlpha;
      const barFlash = me.flashMs > 0 || Math.floor(timeSec * 12) % 2 === 0;
      ctx.strokeStyle = '#0B101D';
      ctx.lineWidth = 4.2;
      ctx.beginPath();
      ctx.moveTo(12, 512);
      ctx.lineTo(54, 516);
      ctx.lineTo(54, 556);
      ctx.lineTo(12, 560);
      ctx.stroke();

      ctx.strokeStyle = me.flashMs > 0 ? '#FFF8CC' : barFlash ? '#5CE1E6' : '#3295B5';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Secondary inner electric wire along right gate face
      ctx.strokeStyle = me.flashMs > 0 ? '#FFE066' : '#72F2FA';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(50, 520);
      ctx.lineTo(50, 552);
      ctx.stroke();
      ctx.restore();
    }
    for (const post of posts) {
      ctx.fillStyle = me.open ? '#3E6E5E' : '#55657D';
      ctx.strokeStyle = '#0B101D';
      ctx.lineWidth = 1;
      ctx.fillRect(post.x - 2.5, post.y - 2.5, 5, 5);
      ctx.strokeRect(post.x - 2.5, post.y - 2.5, 5, 5);
      ctx.fillStyle = me.open ? '#6EF09B' : '#FFE066';
      ctx.fillRect(post.x - 1, post.y - 1, 2, 2);
    }

    // 2 crisp 1px-bordered charge-tier indicator pips floating below CapacitorNode
    ctx.lineWidth = 1;
    for (let i = 0; i < 2; i++) {
      const px = mx - 7 + i * 8;
      const py = my + 16;
      const lit = i < mc.tier;
      ctx.fillStyle = lit ? (mc.tier === 2 ? '#FFE066' : '#5CE1E6') : '#0E1626';
      ctx.fillRect(px, py, 6, 4);
      ctx.strokeStyle = '#0B101D';
      ctx.strokeRect(px, py, 6, 4);
    }
    if (!me.open) {
      drawPixelText(ctx, 'IMG 1X', mx + 6, my - 29, '#FFE066', 1, 'center', '#0B101D');
    } else if (mc.tier === 2) {
      const pulseMax = Math.floor(timeSec * 8) % 2 === 0;
      drawPixelText(ctx, 'MAX! HIT', mx + 4, my - 29, pulseMax ? '#FFE066' : '#FFF8CC', 1, 'center', '#0B101D');
    } else {
      drawPixelText(ctx, 'ISOLATE', mx + 4, my - 29, '#3EC4D4', 1, 'center', '#0B101D');
    }
    ctx.restore();

    // 3. Stationary SweepB (outside SweepA Cove after all 3 SweepA cleared; 3 hits -> Looping SweepC)
    const tc = engine.sweepACove;
    if (tc.phase === 'SWEEPB' && !engine.isDynamoHidden()) {
      const ek = tc.sweepB;
      const ex = Math.round(ek.x);
      const ey = Math.round(ek.y);
      const recoilX = ek.recoilMs > 0 ? (Math.floor(timeSec * 40) % 2 === 0 ? -1 : 1) : 0;
      const ekFrame = resolveThreeFrameIndex(ek.animMs, ek.flashMs, 320);

      ctx.save();
      ctx.beginPath();
      ctx.arc(ex, ey, 19, 0, Math.PI * 2);
      ctx.fillStyle = ek.flashMs > 0 ? 'rgba(255, 224, 102, 0.25)' : 'rgba(19, 73, 94, 0.45)';
      ctx.fill();
      ctx.strokeStyle = ek.flashMs > 0 ? '#FFE066' : '#5CE1E6';
      ctx.lineWidth = 1.4;
      ctx.stroke();

      drawTable3SpriteFrame(ctx, 'sweepB', ekFrame, ex + recoilX, ey, 1);

      // 3-pip HP bar below stationary SweepB
      for (let i = 0; i < ek.maxHits; i++) {
        const px = ex - 10 + i * 7;
        const py = ey + 17;
        ctx.fillStyle = i < ek.maxHits - ek.hits ? '#FFE066' : '#0E1626';
        ctx.fillRect(px, py, 5, 4);
        ctx.strokeStyle = '#0B101D';
        ctx.lineWidth = 1;
        ctx.strokeRect(px, py, 5, 4);
      }
      drawPixelText(ctx, `DAEMON`, ex, ey - 24, '#3EC4D4', 1, 'center', '#0B101D');
      ctx.restore();
    }

    // 4. 4-Stage BossStage2 Arena: EGG -> BOSSSTAGE1 -> BOSSSTAGE2 -> STONES -> BOSS3CORE BOSS
    if (engine.isDynamoHidden() || state.upgradeModeActive) return;

    const db = engine.dynamoBoss;
    const bx = Math.round(db.x);
    const by = Math.round(db.y);

    // Draw all 3 compact ball-sized 3D spinning Lightning Stones during STONES stage (plus pop bursts)
    for (const stone of db.lightningStones) {
      if (!stone.collected && db.stage === 'STONES') {
        this.draw3DLightningStone(ctx, stone.x, stone.y, timeSec, stone.phaseOffset, 1, 1);
      } else if (stone.collectPopMs > 0) {
        const frac = 1 - Math.max(0, Math.min(1, stone.collectPopMs / 450));
        this.draw3DLightningStone(
          ctx,
          stone.x,
          stone.y - frac * 14,
          timeSec,
          stone.phaseOffset,
          1 + frac * 0.45,
          1 - frac,
        );
        ctx.save();
        ctx.globalAlpha = 1 - frac;
        ctx.strokeStyle = '#FFE066';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(stone.x, stone.y, 10 + frac * 18, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }

    ctx.save();
    ctx.lineWidth = 1;

    if (
      db.stage === 'EGG' ||
      db.stage === 'BOSSSTAGE1' ||
      db.stage === 'BOSSSTAGE2' ||
      db.stage === 'STONES'
    ) {
      const padR = db.stage === 'EGG' ? 16 : db.stage === 'BOSSSTAGE1' ? 17 : 19;
      ctx.beginPath();
      ctx.arc(bx, by, padR, 0, Math.PI * 2);
      ctx.fillStyle = db.hitFlashMs > 0 ? '#3D3518' : '#151E30';
      ctx.fill();
      ctx.strokeStyle = db.stage === 'STONES' || db.stageHits >= 2 ? '#FFE066' : '#F2C94C';
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(bx, by, padR + 1, 0, Math.PI * 2);
      ctx.strokeStyle = '#0B101D';
      ctx.stroke();

      const spriteId =
        db.stage === 'EGG'
          ? 'bonusOrb'
          : db.stage === 'BOSSSTAGE1'
            ? 'bossStage1'
            : 'bossStage2';
      const period = db.stage === 'EGG' ? 380 : db.stage === 'BOSSSTAGE1' ? 300 : 340;
      const frame = resolveFourFrameIndex(
        db.animMs,
        db.hitFlashMs,
        period,
        db.stage === 'STONES' || db.stageHits >= 2,
        db.stage === 'BOSSSTAGE1' ? 'all4' : 'pingpong',
      );
      drawTable3SpriteFrame(ctx, spriteId, frame, bx, by, 1);

      // 3 crisp 1px-bordered stage charge pips below anchor
      const pipCount = db.stage === 'STONES' ? 3 : db.stageHitsRequired;
      const pipFilled = db.stage === 'STONES' ? db.stonesCollected : db.stageHits;
      const pipW = 6;
      const pipStep = 8;
      const startX = Math.round(bx - (pipCount * pipStep - 2) / 2);
      for (let i = 0; i < pipCount; i++) {
        const px = startX + i * pipStep;
        const py = by + padR + 2;
        ctx.fillStyle =
          i < pipFilled ? (db.stage === 'STONES' ? '#5CE1E6' : '#FFE066') : '#0E1626';
        ctx.fillRect(px, py, pipW, 4);
        ctx.strokeStyle = '#0B101D';
        ctx.strokeRect(px, py, pipW, 4);
      }
      const emblemLabel =
        db.stage === 'EGG'
          ? `TRIAGE ${db.stageHits}/3`
          : db.stage === 'BOSSSTAGE1'
            ? `DROPPER ${db.stageHits}/3`
            : db.stage === 'BOSSSTAGE2'
              ? `LOCKER ${db.stageHits}/3`
              : `IMG ${db.stonesCollected}/3`;
      drawPixelText(
        ctx,
        emblemLabel,
        bx,
        by + padR + 9,
        db.stage === 'STONES' || db.stageHits >= 2 ? '#FFE066' : '#5CE1E6',
        1,
        'center',
        '#0B101D',
      );
    } else if (db.stage === 'EVOLVING') {
      const t = Math.max(0, Math.min(1, db.evoTimerMs / Math.max(1, db.evoDurationMs)));
      const spriteId = t < 0.55 ? 'bossStage2' : 'bossStage3';
      drawTable3SpriteFrame(ctx, spriteId, 3, bx, by, 1);

      if (Math.floor(db.evoTimerMs / 60) % 2 === 0) {
        ctx.fillStyle = '#FFFCE0';
        ctx.fillRect(bx - 16, by - 16, 32, 32);
        ctx.strokeStyle = '#0B101D';
        ctx.strokeRect(bx - 16, by - 16, 32, 32);
      }
    } else {
      // BOSS (Boss3Core) — 4-step sheet (0: stance, 1: tail whip, 2: shield brace, 3: hit recoil)
      const frame = resolveFourFrameIndex(db.animMs, db.hitFlashMs, 380, db.shieldActive, 'boss');
      const recoilX = db.recoilMs > 0 ? (Math.floor(timeSec * 40) % 2 === 0 ? -1 : 1) : 0;
      drawTable3SpriteFrame(ctx, 'bossStage3', frame, bx + recoilX, by, 1);

      if (db.shieldActive) {
        const rOuter = 24;
        ctx.beginPath();
        for (let i = 0; i < 8; i++) {
          const ang = (i * Math.PI) / 4 + Math.PI / 8;
          const vx = Math.round(bx + Math.cos(ang) * rOuter);
          const vy = Math.round(by + Math.sin(ang) * rOuter);
          if (i === 0) ctx.moveTo(vx, vy);
          else ctx.lineTo(vx, vy);
        }
        ctx.closePath();
        ctx.strokeStyle = '#0B101D';
        ctx.stroke();

        const rInner = 23;
        ctx.beginPath();
        for (let i = 0; i < 8; i++) {
          const ang = (i * Math.PI) / 4 + Math.PI / 8;
          const vx = Math.round(bx + Math.cos(ang) * rInner);
          const vy = Math.round(by + Math.sin(ang) * rInner);
          if (i === 0) ctx.moveTo(vx, vy);
          else ctx.lineTo(vx, vy);
        }
        ctx.closePath();
        ctx.strokeStyle = '#5CE1E6';
        ctx.stroke();
      }
    }

    ctx.restore();
  }

  /**
   * Compact ball-sized (~16px) 3D spinning Volt/Lightning Stone collectible
   * modeled on UpgradeModeRenderer's draw3DExpLetters().
   */
  private draw3DLightningStone(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    tSec: number,
    phaseOffset: number,
    scale = 1,
    alpha = 1,
  ): void {
    const bobY = Math.sin(tSec * 4.2 + phaseOffset) * 2.4;
    const spinAngle = tSec * 2.2 + phaseOffset;
    const cosSpin = Math.cos(spinAngle);
    const sinSpin = Math.sin(spinAngle);
    const flipX = Math.max(0.16, Math.abs(cosSpin));
    const isEdgeOn = Math.abs(cosSpin) < 0.28;

    // 3. Draw 3 compact spinning 3D Forensic Disk Image / Hash Drive cartridges during STONES stage
    const traceDrive = (): void => {
      ctx.beginPath();
      ctx.roundRect(-6.5, -7.5, 13, 15, 2);
    };

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, y);

    // Subtle compressing drop shadow
    ctx.fillStyle = 'rgba(5, 8, 16, 0.42)';
    ctx.beginPath();
    ctx.ellipse(0, 10, 8 * scale * (0.45 + 0.55 * flipX), 2.4 * scale, 0, 0, Math.PI * 2);
    ctx.fill();

    // Two orbiting static sparkles
    const sparkleR = 11.5 * scale;
    for (let s = 0; s < 2; s++) {
      const sAng = tSec * 2.8 + phaseOffset + s * Math.PI;
      const sx = Math.round(Math.cos(sAng) * sparkleR - 1);
      const sy = Math.round(bobY + Math.sin(sAng) * (sparkleR * 0.55) - 1);
      ctx.fillStyle = s === 0 ? '#FFE066' : '#72F2FA';
      ctx.fillRect(sx, sy, 2, 2);
    }

    ctx.translate(0, bobY);

    // 3D rotating Forensic Disk Image extrusion stack
    for (const layer of [
      { depth: 3.2, fill: '#0B101D' },
      { depth: 2.0, fill: isEdgeOn ? '#F2C94C' : '#162440' },
      { depth: 1.0, fill: isEdgeOn ? '#FFFCE0' : '#2B4675' },
    ]) {
      ctx.save();
      ctx.translate(sinSpin * layer.depth * scale, layer.depth * 0.35 * scale);
      ctx.scale(scale * flipX, scale);
      traceDrive();
      ctx.fillStyle = layer.fill;
      ctx.fill();
      ctx.restore();
    }

    // Front brushed-steel cartridge face with glowing cyan platter & amber write-protect tab
    ctx.save();
    ctx.scale(scale * flipX, scale);
    const grad = ctx.createLinearGradient(0, -8, 0, 8);
    if (isEdgeOn) {
      grad.addColorStop(0, '#FFFFFF');
      grad.addColorStop(0.5, '#FFF8CC');
      grad.addColorStop(1, '#F2C94C');
    } else {
      grad.addColorStop(0, '#4E6E9E');
      grad.addColorStop(0.5, '#1B2E52');
      grad.addColorStop(1, '#0F1829');
    }
    traceDrive();
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.strokeStyle = isEdgeOn ? '#FFF8CC' : '#0B101D';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Metallic shutter top bar
    ctx.fillStyle = '#9FB0C7';
    ctx.fillRect(-4.5, -7, 8, 4);
    ctx.fillStyle = '#0B101D';
    ctx.fillRect(-1, -6.5, 2.5, 3);
    // Spinning cyan magnetic platter readout window
    ctx.fillStyle = '#0B101D';
    ctx.fillRect(-4.5, -1, 9, 6);
    ctx.fillStyle = '#3EC4D4';
    ctx.fillRect(-3.5, 0.5, 7, 1.8);
    ctx.fillStyle = '#8FF2FF';
    ctx.fillRect(-3.5, 3, 4.5, 1.2);
    // Amber write-protect corner notch
    ctx.fillStyle = '#F2C94C';
    ctx.fillRect(3.2, 4.8, 2, 2);
    ctx.restore();

    ctx.restore();
  }

  /**
   * 26-segment articulated cybernetic Ransomware Worm (WORM):
   * Emerges from Top Optical Airlock (306,377), surges across mid-playfield, dives into Bottom Airlock (310,449).
   * Dark navy armored plating (#162440/#0B101D), pulsing amber/crimson encryption nodes (#F2C94C/#E04848),
   * forensic-cyan spine trace lights (#3EC4D4), and twin glowing cyan payload mandibles.
   */
  private drawSweepCLoop(
    ctx: CanvasRenderingContext2D,
    engine: Table3Engine,
    timeSec: number,
  ): void {
    const el = engine.sweepACove.sweepC;
    if (!el.active) return;

    const hitFlash = el.flashMs > 0;
    const variant = el.isVariant;
    const outline = '#0B101D';
    const plateDark = hitFlash ? '#FFFFFF' : variant ? '#241838' : '#101A2E';
    const plateMid = hitFlash ? '#FFFFFF' : variant ? '#3D2659' : '#1A2D4F';
    const plateHi = hitFlash ? '#FFFFFF' : variant ? '#6E4599' : '#335385';
    const spineCyan = hitFlash ? '#FFFFFF' : '#3EC4D4';
    const nodeAmber = hitFlash ? '#FFFFFF' : '#F2C94C';
    const nodeCrimson = hitFlash ? '#FFFFFF' : '#E04848';
    const pulseTick = Math.floor(timeSec * 8) % 2 === 0;

    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    // Clip cleanly at the Quarantine Data Conduit bulkhead rim (x <= 298)
    ctx.save();
    ctx.beginPath();
    ctx.rect(12, 260, 286, 320);
    ctx.clip();

    const segCount = 26;

    // 1. Floor drop shadow
    ctx.fillStyle = 'rgba(7, 12, 22, 0.44)';
    for (let i = segCount; i >= 0; i--) {
      const frac = i / segCount;
      const u = el.headU - frac * el.bodyLenU;
      if (u <= 0.02 || u >= 0.98) continue;
      const pt = engine.sampleSweepCSpline(u);
      const rad = i === 0 ? 14 : Math.max(6.2, 12.2 - frac * 5.2);
      ctx.beginPath();
      ctx.arc(pt.x + 3.5, pt.y + 5.5, rad, 0, Math.PI * 2);
      ctx.fill();
    }

    // 2. Articulated armored tail stinger
    const tailU = el.headU - el.bodyLenU;
    if (tailU > 0.02 && tailU < 0.98) {
      const tailPt = engine.sampleSweepCSpline(tailU);
      ctx.save();
      ctx.translate(tailPt.x, tailPt.y);
      ctx.rotate(tailPt.angle + Math.PI);
      ctx.fillStyle = plateDark;
      ctx.strokeStyle = outline;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(0, -5);
      ctx.lineTo(14, -2);
      ctx.lineTo(20, 0);
      ctx.lineTo(14, 2);
      ctx.lineTo(0, 5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = pulseTick ? spineCyan : nodeAmber;
      ctx.fillRect(10, -1, 6, 2);
      ctx.restore();
    }

    // 3. Gather 26 articulated armored cybernetic segments
    const segSamples: { x: number; y: number; angle: number; frac: number; rx: number; ry: number; i: number }[] = [];
    for (let i = segCount; i >= 1; i--) {
      const frac = i / segCount;
      const u = el.headU - frac * el.bodyLenU;
      if (u <= 0.02 || u >= 0.98) continue;
      const pt = engine.sampleSweepCSpline(u);
      segSamples.push({
        x: pt.x,
        y: pt.y,
        angle: pt.angle,
        frac,
        rx: Math.max(6.2, 11.4 - frac * 4.2),
        ry: Math.max(5.8, 10.6 - frac * 4.2),
        i,
      });
    }

    // Pass A: dark flexible spine connector links between segments
    ctx.strokeStyle = outline;
    ctx.lineWidth = 7;
    if (segSamples.length > 1) {
      ctx.beginPath();
      ctx.moveTo(segSamples[0].x, segSamples[0].y);
      for (let k = 1; k < segSamples.length; k++) {
        ctx.lineTo(segSamples[k].x, segSamples[k].y);
      }
      ctx.stroke();
      ctx.strokeStyle = spineCyan;
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }

    // Pass B: individual beveled cybernetic navy armor carapace segments
    for (const seg of segSamples) {
      ctx.save();
      ctx.translate(seg.x, seg.y);
      ctx.rotate(seg.angle);

      // Side armor claw fins on every 4th segment
      if (seg.i % 4 === 2 && seg.i < segCount - 2) {
        ctx.fillStyle = plateDark;
        ctx.strokeStyle = outline;
        ctx.lineWidth = 1.1;
        for (const side of [-1, 1]) {
          ctx.beginPath();
          ctx.moveTo(-3, side * (seg.ry - 1));
          ctx.lineTo(2, side * (seg.ry + 4.8));
          ctx.lineTo(5, side * (seg.ry - 1));
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
      }

      // Main chamfered rectangular armor plate
      ctx.fillStyle = seg.i % 2 === 0 ? plateMid : plateDark;
      ctx.strokeStyle = outline;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.roundRect(-seg.rx * 0.72, -seg.ry, seg.rx * 1.44, seg.ry * 2, 3.2);
      ctx.fill();
      ctx.stroke();

      // Top beveled steel highlight strip
      if (!hitFlash) {
        ctx.fillStyle = plateHi;
        ctx.fillRect(-seg.rx * 0.52, -seg.ry + 1.5, seg.rx * 1.04, 2.2);
      }

      // Pulsing amber/crimson encryption link node down the spine
      const waveLit = (Math.floor(timeSec * 12) - seg.i) % 5 === 0;
      const nodeCol = waveLit
        ? nodeAmber
        : seg.i % 3 === 0
          ? nodeCrimson
          : spineCyan;
      ctx.fillStyle = outline;
      ctx.fillRect(-2.6, -2.6, 5.2, 5.2);
      ctx.fillStyle = hitFlash ? '#FFFFFF' : nodeCol;
      ctx.fillRect(-1.8, -1.8, 3.6, 3.6);

      ctx.restore();
    }

    // 4. Armored Cybernetic Ransomware Worm Head + twin glowing cyan payload mandibles
    if (el.headU > 0.02 && el.headU < 0.98) {
      const headPt = engine.sampleSweepCSpline(el.headU);
      const jawOpen = Math.sin(timeSec * 10) * 1.8;

      ctx.save();
      ctx.translate(headPt.x, headPt.y);
      ctx.rotate(headPt.angle);

      // Twin articulated cyan payload mandibles
      for (const side of [-1, 1]) {
        ctx.save();
        ctx.fillStyle = plateHi;
        ctx.strokeStyle = outline;
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.moveTo(8, side * 5);
        ctx.lineTo(22, side * (11 + jawOpen));
        ctx.lineTo(26, side * (4 + jawOpen * 0.5));
        ctx.lineTo(14, side * 2);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Glowing cyan mandible blade edge
        ctx.strokeStyle = hitFlash ? '#FFFFFF' : spineCyan;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(14, side * 2.5);
        ctx.lineTo(25, side * (4.5 + jawOpen * 0.5));
        ctx.stroke();
        ctx.restore();
      }

      // Outer angular armored head carapace
      ctx.fillStyle = plateMid;
      ctx.strokeStyle = outline;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-13, -10);
      ctx.lineTo(4, -12.5);
      ctx.lineTo(13, -7);
      ctx.lineTo(13, 7);
      ctx.lineTo(4, 12.5);
      ctx.lineTo(-13, 10);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Rear steel collar + crest bar
      if (!hitFlash) {
        ctx.fillStyle = plateHi;
        ctx.fillRect(-10, -8, 13, 3);
        ctx.fillStyle = plateDark;
        ctx.fillRect(-10, 4, 16, 4);
      }

      // Twin glowing amber/crimson encryption eyes
      for (const side of [-1, 1]) {
        ctx.fillStyle = outline;
        ctx.fillRect(0, side * 6.5 - 2.6, 7, 5.2);
        ctx.fillStyle = hitFlash ? '#FFFFFF' : nodeCrimson;
        ctx.fillRect(1, side * 6.5 - 1.8, 5, 3.6);
        ctx.fillStyle = hitFlash ? '#FFFFFF' : nodeAmber;
        ctx.fillRect(2, side * 6.5 - 1.0, 3, 2);
      }

      // Glowing central payload emitter core visor
      ctx.fillStyle = outline;
      ctx.fillRect(7, -3.5, 5, 7);
      ctx.fillStyle = hitFlash ? '#FFFFFF' : pulseTick ? '#FFE680' : spineCyan;
      ctx.fillRect(8, -2.5, 3, 5);

      ctx.restore();
    }

    ctx.restore();
    ctx.restore();
  }

  private drawDynamoBossOverlay(
    ctx: CanvasRenderingContext2D,
    engine: Table3Engine,
    timeSec: number,
  ): void {
    if (engine.isDynamoHidden()) return;
    const db = engine.dynamoBoss;
    const bx = Math.round(db.x);
    const by = Math.round(db.y);

    if (db.stage === 'STONES') {
      const pulse = Math.floor(timeSec * 6) % 2 === 0;
      drawPixelText(
        ctx,
        `GET DISKS ${db.stonesCollected}/3!`,
        bx,
        by - 28,
        pulse ? '#FFE066' : '#3EC4D4',
        1,
        'center',
        '#0B101D',
      );
      return;
    }

    if (db.stage === 'EVOLVING') {
      const t = Math.max(0, Math.min(1, db.evoTimerMs / Math.max(1, db.evoDurationMs)));
      const outerR = Math.round(12 + t * 34);
      const innerR = Math.round(8 + t * 24);
      ctx.save();
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(bx, by, outerR, 0, Math.PI * 2);
      ctx.strokeStyle = '#FFF8CC';
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(bx, by, innerR, 0, Math.PI * 2);
      ctx.strokeStyle = '#3EC4D4';
      ctx.stroke();
      drawPixelText(ctx, 'DECRYPTING!', bx, by - 30, '#FFE066', 1, 'center', '#0B101D');
      ctx.restore();
      return;
    }

    if (db.phase !== 'BOSS') return;

    // Segmented 6-pip crisp 1px-outlined HP bar & status emblem above WIPER CORE
    ctx.save();
    ctx.lineWidth = 1;
    const barW = 54;
    const barX = Math.round(bx - barW / 2);
    const barY = Math.round(by - 28);
    ctx.fillStyle = '#0B101D';
    ctx.fillRect(barX - 1, barY - 1, barW + 2, 7);
    const segW = Math.floor(barW / db.maxHp);
    for (let i = 0; i < db.maxHp; i++) {
      ctx.fillStyle = i < db.hp ? (db.hp <= 2 ? '#E04848' : '#F2C94C') : '#162440';
      ctx.fillRect(barX + i * segW + 1, barY, segW - 1, 5);
    }
    ctx.strokeStyle = '#0B101D';
    ctx.strokeRect(barX - 1, barY - 1, barW + 2, 7);

    const clock = formatTimerClock(db.timeRemainingMs, 0);
    drawPixelText(ctx, `WIPER CORE ${clock}`, bx, barY - 9, '#FFE066', 1, 'center', '#0B101D');
    drawPixelText(
      ctx,
      db.shieldActive ? 'FIREWALL' : 'STRIKE!',
      bx,
      by + 24,
      db.shieldActive ? '#3EC4D4' : '#FFE066',
      1,
      'center',
      '#0B101D',
    );
    ctx.restore();
  }

  private drawRampFloorShadows(
    ctx: CanvasRenderingContext2D,
    engine: Table3Engine,
  ): void {
    const strokeShadow = (pts: Vec2[]): void => {
      if (pts.length < 2) return;
      ctx.beginPath();
      ctx.moveTo(pts[0].x + 4, pts[0].y + 6);
      for (let i = 1; i < pts.length; i++) {
        ctx.lineTo(pts[i].x + 4, pts[i].y + 6);
      }
      ctx.stroke();
    };
    ctx.save();
    ctx.strokeStyle = 'rgba(4, 8, 18, 0.34)';
    ctx.lineWidth = 17;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    strokeShadow(engine.skywayPoints);
    strokeShadow(engine.surgeRampPoints);
    ctx.restore();
  }

  private drawWireformBase(
    ctx: CanvasRenderingContext2D,
    engine: Table3Engine,
    state: GameState,
    timeSec: number,
  ): void {
    void state;
    const drawPylon = (x: number, y: number, angle: number): void => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);
      // Dark-outlined steel bracket
      ctx.fillStyle = '#24314A';
      ctx.strokeStyle = '#070B14';
      ctx.lineWidth = 1.4;
      ctx.fillRect(-5, -6, 10, 12);
      ctx.strokeRect(-5, -6, 10, 12);
      // Copper coil ring
      ctx.fillStyle = '#D9A834';
      ctx.fillRect(-6, -2, 12, 4);
      ctx.strokeRect(-6, -2, 12, 4);
      // Glowing cyan insulator pin
      ctx.beginPath();
      ctx.arc(0, 0, 2.1, 0, Math.PI * 2);
      ctx.fillStyle = '#5CE1E6';
      ctx.fill();
      ctx.restore();
    };

    const drawLayeredTrack = (
      pts: Vec2[],
      bedColor: string,
      rungColor: string,
      railColor: string,
      specColor: string,
      pulseColor: string,
      isRiding: boolean,
    ): void => {
      if (pts.length < 2) return;
      const halfW = 5.6;
      const leftRail: Vec2[] = [];
      const rightRail: Vec2[] = [];
      for (let i = 0; i < pts.length; i++) {
        const prev = pts[Math.max(0, i - 1)];
        const next = pts[Math.min(pts.length - 1, i + 1)];
        const dx = next.x - prev.x;
        const dy = next.y - prev.y;
        const len = Math.hypot(dx, dy) || 1;
        const nx = -dy / len;
        const ny = dx / len;
        leftRail.push({ x: pts[i].x + nx * halfW, y: pts[i].y + ny * halfW });
        rightRail.push({ x: pts[i].x - nx * halfW, y: pts[i].y - ny * halfW });
      }

      const tracePath = (list: readonly Vec2[]): void => {
        ctx.beginPath();
        ctx.moveTo(list[0].x, list[0].y);
        for (let i = 1; i < list.length; i++) {
          ctx.lineTo(list[i].x, list[i].y);
        }
      };

      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      // Subtle translucent center energy bed
      ctx.strokeStyle = bedColor;
      ctx.lineWidth = isRiding ? 12.5 : 10.5;
      tracePath(pts);
      ctx.stroke();

      // Uniform ~16px arc-length cross-rungs with dark outline + metallic core
      let accum = 8;
      for (let i = 1; i < pts.length; i++) {
        const seg = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y) || 1;
        accum += seg;
        if (accum >= 16) {
          accum = 0;
          ctx.strokeStyle = '#070B14';
          ctx.lineWidth = 2.8;
          ctx.beginPath();
          ctx.moveTo(leftRail[i].x, leftRail[i].y);
          ctx.lineTo(rightRail[i].x, rightRail[i].y);
          ctx.stroke();

          ctx.strokeStyle = rungColor;
          ctx.lineWidth = 1.3;
          ctx.stroke();
        }
      }

      // Twin offset metallic wireform rails (4 crisp passes: shadow -> outline -> body -> specular)
      for (const rail of [leftRail, rightRail]) {
        ctx.save();
        ctx.translate(1.5, 2.5);
        ctx.strokeStyle = 'rgba(4, 8, 18, 0.32)';
        ctx.lineWidth = 3.2;
        tracePath(rail);
        ctx.stroke();
        ctx.restore();

        ctx.strokeStyle = '#070B14';
        ctx.lineWidth = 3.8;
        tracePath(rail);
        ctx.stroke();

        ctx.strokeStyle = railColor;
        ctx.lineWidth = 2.2;
        tracePath(rail);
        ctx.stroke();

        ctx.strokeStyle = specColor;
        ctx.lineWidth = 0.85;
        tracePath(rail);
        ctx.stroke();
      }

      // Animated directional energy pulse beads (yellow chevrons + glowing cyan track dots)
      const beadCount = isRiding ? 4 : 3;
      const beadSpeed = isRiding ? 0.95 : 0.38;
      for (let b = 0; b < beadCount; b++) {
        const u = (timeSec * beadSpeed + b / beadCount) % 1;
        const idxF = u * (pts.length - 1);
        const i0 = Math.floor(idxF);
        const i1 = Math.min(pts.length - 1, i0 + 1);
        const frac = idxF - i0;
        const bx = pts[i0].x + (pts[i1].x - pts[i0].x) * frac;
        const by = pts[i0].y + (pts[i1].y - pts[i0].y) * frac;
        const dx = pts[i1].x - pts[i0].x;
        const dy = pts[i1].y - pts[i0].y;
        const ang = Math.atan2(dy, dx);
        ctx.save();
        ctx.translate(bx, by);
        ctx.rotate(ang);
        ctx.strokeStyle = '#070B14';
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.moveTo(-3.4, -3.2);
        ctx.lineTo(2.0, 0);
        ctx.lineTo(-3.4, 3.2);
        ctx.stroke();
        ctx.strokeStyle = pulseColor;
        ctx.lineWidth = 1.9;
        ctx.stroke();
        ctx.restore();

        // Trailing glowing cyan circular energy dot along track center
        const uDot = (u + 0.5 / beadCount) % 1;
        const dIdxF = uDot * (pts.length - 1);
        const di0 = Math.floor(dIdxF);
        const di1 = Math.min(pts.length - 1, di0 + 1);
        const df = dIdxF - di0;
        const dbx = pts[di0].x + (pts[di1].x - pts[di0].x) * df;
        const dby = pts[di0].y + (pts[di1].y - pts[di0].y) * df;
        ctx.fillStyle = '#070B14';
        ctx.beginPath();
        ctx.arc(dbx, dby, 3.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#72F2FA';
        ctx.beginPath();
        ctx.arc(dbx, dby, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    };

    // Sculpted Tesla mounting pylons anchoring Skyway & Surge Ramp around TowerCore Tower
    drawPylon(318, 134, -0.95);
    drawPylon(256, 48, -0.45);
    drawPylon(110, 48, 0.45);
    drawPylon(44, 128, 1.05);
    drawPylon(26, 232, Math.PI * 0.5);
    drawPylon(26, 296, Math.PI * 0.5);
    drawPylon(126, 356, 0.0);
    drawPylon(64, 326, -0.78);

    const skywayRiding = engine.rampRide.active && engine.rampRide.type === 'skyway';
    const surgeRiding =
      (engine.rampRide.active && engine.rampRide.type === 'surge') || engine.surgeRampFlashMs > 0;

    // 1. VoltNode Outer-Arch Lightning Skyway (copper-gold rails + cyan rungs)
    drawLayeredTrack(
      engine.skywayPoints,
      skywayRiding ? 'rgba(242, 201, 76, 0.28)' : 'rgba(242, 201, 76, 0.12)',
      '#5CE1E6',
      skywayRiding ? '#FFE066' : '#E5B53B',
      '#FFF8CC',
      '#72F2FA',
      skywayRiding,
    );

    // 2. Surge Ramp 360° Spiral — two depth passes so outer sweeping loop & top S-curve
    // pass cleanly OVER both the inner TowerCore loop and the cyan-capped left-orbit ladder rail!
    const split = Math.max(
      2,
      Math.min(engine.surgeRampPoints.length - 2, engine.surgeRampInnerSplitIndex),
    );
    const innerPts = engine.surgeRampPoints.slice(0, split + 1);
    const outerPts = engine.surgeRampPoints.slice(split);
    const surgeBed = surgeRiding ? 'rgba(18, 60, 74, 0.94)' : 'rgba(12, 26, 38, 0.92)';
    drawLayeredTrack(
      innerPts,
      surgeBed,
      '#D99B30',
      surgeRiding ? '#72F2FA' : '#5CE1E6',
      '#E4FFFF',
      '#FFE066',
      surgeRiding,
    );
    drawLayeredTrack(
      outerPts,
      surgeBed,
      '#D99B30',
      surgeRiding ? '#9EF7FF' : '#5CE1E6',
      '#FFFFFF',
      '#FFE066',
      surgeRiding,
    );
  }

  private drawWireformOverlay(
    ctx: CanvasRenderingContext2D,
    engine: Table3Engine,
    state: GameState,
    timeSec: number,
  ): void {
    const pulse = 0.65 + 0.35 * Math.sin(timeSec * 6.2);

    // 1. Clean-Room Fiber Imaging Loop Entry Arch at (98, 434)
    ctx.save();
    ctx.translate(98, 434);
    ctx.fillStyle = '#2B4675';
    ctx.strokeStyle = '#0B101D';
    ctx.lineWidth = 1.4;
    ctx.fillRect(-15, -6, 5, 16);
    ctx.strokeRect(-15, -6, 5, 16);
    ctx.fillRect(10, -6, 5, 16);
    ctx.strokeRect(10, -6, 5, 16);

    // Optical scanner gantry bar
    ctx.fillStyle = '#162440';
    ctx.fillRect(-18, -12, 36, 7);
    ctx.strokeRect(-18, -12, 36, 7);
    // Clean-room optical corner beacons
    for (const side of [-1, 1]) {
      ctx.fillStyle = '#3EC4D4';
      ctx.fillRect(side * 15 - 2, -11, 4, 5);
      ctx.strokeRect(side * 15 - 2, -11, 4, 5);
    }

    // Pulsing double upward chevrons below arch mouth
    ctx.strokeStyle = `rgba(242, 201, 76, ${pulse.toFixed(2)})`;
    ctx.lineWidth = 1.9;
    for (const oy of [15, 22]) {
      ctx.beginPath();
      ctx.moveTo(-6, oy + 4);
      ctx.lineTo(0, oy - 2);
      ctx.lineTo(6, oy + 4);
      ctx.stroke();
    }

    // Label + 3 Disk Imager Hash Pips
    drawPixelText(ctx, 'IMAGER', 0, -10.5, '#FFE066', 1, 'center', '#0B101D');
    const orbPips = engine.towerCoreTower.orbPips;
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = i < orbPips ? '#FFE066' : '#141D2E';
      ctx.strokeStyle = '#070B14';
      ctx.lineWidth = 1;
      ctx.fillRect(-10 + i * 7.5, -2, 5, 4);
      ctx.strokeRect(-10 + i * 7.5, -2, 5, 4);
    }
    ctx.restore();

    // 2. VoltNode Spiked Crown Skyway Collar at (282, 146) (nudged up dome to clear Item Shop)
    ctx.save();
    ctx.translate(282, 146);
    ctx.rotate(-0.34);
    // Spiked gold/cyan conductor fins
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(side * 8, -2);
      ctx.lineTo(side * 16, -11);
      ctx.lineTo(side * 13, 3);
      ctx.lineTo(side * 7, 4);
      ctx.closePath();
      ctx.fillStyle = '#F2C94C';
      ctx.fill();
      ctx.strokeStyle = '#070B14';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
    // Arch collar bar
    ctx.fillStyle = '#1B253A';
    ctx.strokeStyle = '#5CE1E6';
    ctx.lineWidth = 1.4;
    ctx.fillRect(-10, -7, 20, 6);
    ctx.strokeRect(-10, -7, 20, 6);

    // Pulsing upward directional arrow
    ctx.strokeStyle = `rgba(92, 225, 230, ${pulse.toFixed(2)})`;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-4, 10);
    ctx.lineTo(0, 4);
    ctx.lineTo(4, 10);
    ctx.stroke();
    ctx.restore();

    // Dark-framed 5-pip Skyway Boss charge indicator
    ctx.save();
    ctx.fillStyle = '#0B101D';
    ctx.strokeStyle = '#070B14';
    ctx.lineWidth = 1.4;
    ctx.fillRect(262, 128, 39, 10);
    ctx.strokeRect(262, 128, 39, 10);
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = i < state.skywayPipCount ? '#5CE1E6' : '#1B253A';
      ctx.fillRect(265 + i * 7, 130.5, 5, 5);
    }
    ctx.restore();
  }

  private drawLightningArcsAndEffects(
    ctx: CanvasRenderingContext2D,
    engine: Table3Engine,
    state: GameState,
    timeSec: number,
  ): void {
    // Active lightning arcs
    for (const bolt of engine.lightningBolts) {
      const alpha = Math.max(0, bolt.lifeMs / bolt.maxLifeMs);
      ctx.save();
      ctx.strokeStyle = bolt.color;
      ctx.globalAlpha = alpha;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(bolt.x1, bolt.y1);
      const midX = (bolt.x1 + bolt.x2) / 2 + (Math.random() - 0.5) * 14;
      const midY = (bolt.y1 + bolt.y2) / 2 + (Math.random() - 0.5) * 14;
      ctx.lineTo(midX, midY);
      ctx.lineTo(bolt.x2, bolt.y2);
      ctx.stroke();
      ctx.restore();
    }

    // Active Volt-Warp traveling lightning bolt orbs & crackling tails (supports concurrent multiball warps)
    for (const ride of engine.voltWarp.rides) {
      const head = engine.getVoltWarpHeadPositionForRide(ride);
      const path = engine.getVoltWarpPathPointsForRide(ride);
      if (path.length >= 2) {
        ctx.save();
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        const tailIdx = Math.max(
          0,
          Math.floor(ride.progress * (path.length - 1)) - 2,
        );
        ctx.strokeStyle = '#5CE1E6';
        ctx.lineWidth = 4.2;
        ctx.beginPath();
        ctx.moveTo(path[tailIdx].x, path[tailIdx].y);
        for (let i = tailIdx + 1; i < path.length - 1; i++) {
          if (i / (path.length - 1) <= ride.progress) {
            const jx = (Math.random() - 0.5) * 6;
            const jy = (Math.random() - 0.5) * 6;
            ctx.lineTo(path[i].x + jx, path[i].y + jy);
          }
        }
        ctx.lineTo(head.x, head.y);
        ctx.stroke();

        ctx.strokeStyle = '#FFF8CC';
        ctx.lineWidth = 2;
        ctx.stroke();

        // High-voltage crackling bolt core orb
        ctx.fillStyle = '#5CE1E6';
        ctx.beginPath();
        ctx.arc(head.x, head.y, 9, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FFE066';
        ctx.beginPath();
        ctx.arc(head.x, head.y, 5.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(head.x, head.y, 2.5, 0, Math.PI * 2);
        ctx.fill();

        ctx.restore();
      }
    }

    // Expanding electric rematerialization rings at top V-O-L-T exits
    for (const burst of engine.voltWarp.exitBursts) {
      const frac = 1 - Math.max(0, Math.min(1, burst.lifeMs / Math.max(1, burst.maxLifeMs)));
      ctx.save();
      ctx.strokeStyle = '#FFF8CC';
      ctx.globalAlpha = 1 - frac;
      ctx.lineWidth = 2.6 * (1 - frac * 0.5);
      ctx.beginPath();
      ctx.arc(burst.x, burst.y, 8 + frac * 24, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = '#5CE1E6';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(burst.x, burst.y, 4 + frac * 16, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // OrbitNode Cove discharge shockwave rings & leftward blast chevrons
    for (const blast of engine.orbitNodeBlastEffects) {
      const frac = 1 - Math.max(0, Math.min(1, blast.lifeMs / Math.max(1, blast.maxLifeMs)));
      const alpha = 1 - frac;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = '#FFF8CC';
      ctx.lineWidth = 2.8 * (1 - frac * 0.5);
      ctx.beginPath();
      ctx.arc(blast.x, blast.y, 8 + frac * 28, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = '#5CE1E6';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(blast.x, blast.y, 5 + frac * 18, 0, Math.PI * 2);
      ctx.stroke();
      // Leftward electromagnetic blast chevrons
      ctx.strokeStyle = '#FFE066';
      ctx.lineWidth = 2.0;
      for (const cOff of [10, 20]) {
        const cx = blast.x - cOff - frac * 24;
        ctx.beginPath();
        ctx.moveTo(cx + 5, blast.y - 6);
        ctx.lineTo(cx, blast.y);
        ctx.lineTo(cx + 5, blast.y + 6);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Score popups
    for (const p of state.popups) {
      const alpha = Math.max(0, Math.min(1, p.lifeMs / Math.max(1, p.maxLifeMs)));
      ctx.save();
      ctx.globalAlpha = alpha;
      drawPixelText(ctx, p.text, p.x, p.y, p.color, 1, 'center', '#070B14');
      ctx.restore();
    }

    void timeSec;
  }

  private drawFeatureLegendCard(ctx: CanvasRenderingContext2D): void {
    const x = 22;
    const y = 88;
    const w = 278;
    const h = 123;

    ctx.save();
    ctx.fillStyle = 'rgba(11, 16, 29, 0.94)';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = '#F2C94C';
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);

    // Header + inner rule
    drawPixelText(ctx, 'DFIR LAB GUIDE', x + w / 2, y + 9, '#FFE066', 1, 'center', '#0B101D');
    ctx.fillStyle = '#233252';
    ctx.fillRect(x + 10, y + 21, w - 20, 1);

    const rows: { color: string; text: string }[] = [
      { color: '#3EC4D4', text: 'ISOLATION  - 4 TR OPEN AIRLOCK DOOR' },
      { color: '#F2C94C', text: 'EDR PROBE  - 2 HITS TRIP 1 PAD' },
      { color: '#2B4675', text: 'ARMORY     - PATH TO 3X GLASS GATE' },
      { color: '#FFE066', text: 'IMAGER     - 360 LOOP -> HASH 1-3' },
      { color: '#E04848', text: 'QUARANTINE - 3X -> DAEMON -> WORM' },
    ];
    rows.forEach((row, i) => {
      const ry = y + 30 + i * 15;
      ctx.fillStyle = row.color;
      ctx.fillRect(x + 14, ry + 1, 5, 5);
      ctx.strokeStyle = '#0B101D';
      ctx.strokeRect(x + 14, ry + 1, 5, 5);
      drawPixelText(ctx, row.text, x + 26, ry, '#F5F3E8', 1, 'left', '#0B101D');
    });

    ctx.fillStyle = '#233252';
    ctx.fillRect(x + 10, y + 105, w - 20, 1);
    drawPixelText(ctx, 'PULL TAPE-DRIVE TO PLAY', x + w / 2, y + 111, '#3EC4D4', 1, 'center', '#0B101D');
    ctx.restore();
  }
}
