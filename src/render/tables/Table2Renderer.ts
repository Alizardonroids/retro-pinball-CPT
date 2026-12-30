import { CANVAS_HEIGHT, CANVAS_WIDTH, HUD_HEIGHT, WORLD_HEIGHT, WORLD_WIDTH } from '../../config/constants';
import { PALETTE, TABLE_THEMES } from '../../config/palette';
import type { Camera } from '../../game/Camera';
import { TABLE2_SPECIMEN_BY_ID } from '../../game/Table2CompendiumData';
import type { GameState } from '../../game/GameState';
import type { Table2Engine } from '../../game/tables/Table2Engine';
import { drawSpecimenSprite } from '../SpecimenSpriteRenderer';
import { drawPinball } from '../BallRenderer';
import { drawCaptureEncounterFrame } from '../CaptureEncounterRenderer';
import { drawCenterStageOrb } from '../CenterStageOrbRenderer';
import { drawCyberRouletteHub } from '../CrewSyncBallSprites';
import { drawCrispFlipper } from '../FlipperRenderer';
import { drawEmblemBallSaver } from '../EmblemSaverRenderer';
import { drawPixelText, formatTimerClock } from '../PixelFont';
import { drawArcLetterPanel } from '../ArcLetterRenderer';
import {
  drawTable2SpriteFrame,
  resolveTable2FrameIndex,
  type Table2SpriteId,
} from './Table2SpriteSheets';

/** Deterministic pseudo-random helper for cached obsidian sanctuary stonework. */
function hash2d(a: number, b: number): number {
  const n = Math.sin(a * 127.1 + b * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

export class Table2Renderer {
  private staticBackdrop: HTMLCanvasElement | null = null;

  private prefersReducedMotion(): boolean {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  render(
    ctx: CanvasRenderingContext2D,
    engine: Table2Engine,
    state: GameState,
    camera: Camera,
  ): void {
    const t = TABLE_THEMES.table2;
    const now = performance.now();
    const reducedMotion = this.prefersReducedMotion();

    ctx.save();
    ctx.fillStyle = '#120809';
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

    // Playfield viewport clip below HUD
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, HUD_HEIGHT, CANVAS_WIDTH, CANVAS_HEIGHT - HUD_HEIGHT);
    ctx.clip();

    ctx.translate(Math.round(camera.shakeX), HUD_HEIGHT - Math.round(camera.cameraY) + Math.round(camera.shakeY));

    // 1. Cached Volcanic Obsidian Sanctuary backdrop + lightweight dynamic floor overlays + Emblem Ball Saver
    ctx.drawImage(this.getStaticBackdropCanvas(), 0, 0);
    this.drawVolcanicFloorDynamic(ctx, now, t, reducedMotion);
    drawEmblemBallSaver(ctx, { tableId: 'table2', state, nowMs: now });

    // 2. Center Volcanic Eruption Pinball Wheel, Core Roulette & Wild Catch Arena + Heat Gauge Meter
    this.drawEruptionWheelAndHeatMeter(ctx, engine, state, now);
    if (engine.volcanoRoulette.phase !== 'IDLE' && engine.fireCatch.phase === 'IDLE' && !state.upgradeModeActive) {
      this.drawCenterVolcanoAndRoulette(ctx, engine, state, now);
    }
    if (engine.fireCatch.phase !== 'IDLE') {
      this.drawFireCatchEncounter(ctx, engine, state, now);
    }

    // 3. Top Core Peak with Lava-Flow F-I-R-E Rollover Crown & Skill Shot Halo
    this.drawFireRollovers(ctx, engine, state, now);

    // 4. PlungerUnit Basalt Smelter Plunger Chute & Sculpted GateCrest Flame-Crest Gate
    this.drawBasaltSmelterChute(ctx, engine, now);
    this.drawGateCrestBlastDoor(ctx, engine, now);

    // 5. Outer volcanic walls, dome arch, & lava-rimmed lower flipper inlanes/apron + A-P-E-X Pinball stage arc
    this.drawWallsAndApron(ctx, engine, t, now);
    this.drawSlingshotsAndArcLanes(ctx, engine, now);
    this.drawMagmaSurgeFX(ctx, engine, now);

    // 6. Raised Rocky Cliffside Table2 Lab Mart, RampCrest Ramp Gate & Fire Berry Pickup
    this.drawTable2Mansion(ctx, engine, now);
    this.drawRampCrestCliffRampAndGate(ctx, engine, now);

    // 7. Mid-Right CaveNode Lava Vent Cave + 3 Boss Pips + Flame Kickout FX
    this.drawCaveNodeLavaCave(ctx, engine, state, now);

    // 8. Left-Mid 3x DropNode Volcanic Burrow Cove & GuardianNode Guardian (beneath balls)
    this.drawDropNodeDropBank(ctx, engine, state, now);
    this.drawGuardianNodeGuardian(ctx, engine, now);

    // 9. 3 Magma Geode Pop Bumpers & Active Fire Berry
    this.drawMagmaBumpers(ctx, engine, now);
    this.drawActiveFireBerry(ctx, engine, now);

    // 10. Right-Orbit TierA1/TierA2 Flame-Wheel Turbine & T2n01->T2n02 Fire-Jets
    this.drawHeatSpinnerAndKickbacks(ctx, engine, state, now);

    // 11. PlungerUnit Plunger & Ember Intercept FX
    this.drawPlungerUnitPlunger(ctx, engine, now);

    // 12. KickerUnit->KickerAlt Magma Ramp, Subterranean Tunnel Conduit & Outside Cliff Path -> Core Crater
    this.drawMagmaTunnelUnderlay(ctx, engine, now);
    this.drawSlantBumpers(ctx, engine, now);
    this.drawCaveNodeamp(ctx, engine, now);
    this.drawFlameSkyway(ctx, engine, now);

    // 13. Flippers & Center Pin
    this.drawFlippersAndPin(ctx, engine);

    // 13b. Patrolling TableBoss2 / rare CrestNode Skyway Boss
    if (engine.fireBoss.active && !state.upgradeModeActive) {
      this.drawFireSkywayBoss(ctx, engine, now);
    }

    // 14. Shared 3D Rolling Pinball(s) (with smooth depth-scale dip inside Crater, CaveNode Cave & Magma Tunnel)
    for (const b of engine.balls) {
      if (engine.isBallInMagmaTunnel(b.body)) continue;
      if (engine.volcanoRoulette.ballCaptured && engine.volcanoRoulette.ballBody === b.body) continue;
      if (engine.fireCatch.ballCaptured && engine.fireCatch.capturedBallBody === b.body) continue;
      if (engine.dropNodeDen.ballInHole && engine.dropNodeDen.ballBody === b.body) continue;
      const inCrater = engine.volcanoCrater.active && engine.volcanoCrater.ballBody === b.body;
      const inCave =
        engine.lavaCave.ballBody === b.body &&
        (engine.lavaCave.stage === 'swallow' || engine.lavaCave.stage === 'charge');
      if (inCave && engine.lavaCave.stage === 'charge') continue;

      let ballScale = 1;
      let ballAlpha = 1;
      if (inCrater) {
        const vc = engine.volcanoCrater;
        if (vc.stage === 'approach') {
          ballScale = 1 - Math.min(1, vc.stageElapsedMs / 180) * 0.24;
        } else if (vc.stage === 'rumble') {
          ballScale = 0.76;
        } else if (vc.stage === 'erupt') {
          ballScale = 0.76 + Math.min(1, vc.stageElapsedMs / 110) * 0.24;
        }
      } else if (inCave) {
        const u = Math.min(1, engine.lavaCave.stageElapsedMs / 170);
        ballScale = 1 - u * 0.34;
        ballAlpha = 1 - u * 0.55;
      } else if (engine.caveNodeamp.active && engine.caveNodeamp.ballBody === b.body) {
        const u = engine.caveNodeamp.u;
        const tStart = engine.caveNodeamp.tunnelStartU;
        if (u >= tStart - 0.03 && u < tStart + 0.02) {
          const k = Math.max(0, Math.min(1, (u - (tStart - 0.03)) / 0.05));
          ballScale = 1 - k * 0.42;
          ballAlpha = 1 - k * 0.55;
        } else if (u > 0.97) {
          const k = Math.max(0, Math.min(1, (u - 0.97) / 0.03));
          ballScale = 0.65 + k * 0.35;
          ballAlpha = 0.5 + k * 0.5;
        }
      }
      ctx.save();
      if (ballAlpha < 1) ctx.globalAlpha = ballAlpha;
      if (ballScale !== 1) {
        ctx.translate(b.body.position.x, b.body.position.y);
        ctx.scale(ballScale, ballScale);
        ctx.translate(-b.body.position.x, -b.body.position.y);
      }
      drawPinball(ctx, {
        x: b.body.position.x,
        y: b.body.position.y,
        vx: b.body.velocity.x,
        vy: b.body.velocity.y,
        ballRoll: b.roll,
        theme: state.getBallColorTheme(),
        elevatedOnRamp: engine.isBallElevated(b.body),
      });
      ctx.restore();
    }

    // 15. Ember mid-air intercept projectile & splat burst
    this.drawEmberInterceptFX(ctx, engine, now);

    // 16. Floating score pops
    for (const pop of state.popups) {
      drawPixelText(ctx, pop.text, Math.round(pop.x), Math.round(pop.y), pop.color, 1, 'center', PALETTE.BLACK);
    }

    ctx.restore();
    ctx.restore();
  }

  /** Reusable multi-layer sculpted obsidian & forged-bronze contour with smooth rounded joints */
  private drawBasaltContour(
    ctx: CanvasRenderingContext2D,
    tracePath: () => void,
    opts: { width: number; stoneColor?: string; highlightColor?: string; glowColor?: string },
  ): void {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    ctx.beginPath();
    tracePath();
    ctx.strokeStyle = '#120504';
    ctx.lineWidth = opts.width + 4.4;
    ctx.stroke();

    ctx.strokeStyle = opts.stoneColor ?? '#2C1311';
    ctx.lineWidth = opts.width + 1.2;
    ctx.stroke();

    ctx.strokeStyle = opts.highlightColor ?? '#B86B2E';
    ctx.lineWidth = Math.max(1.4, opts.width * 0.42);
    ctx.stroke();

    if (opts.glowColor) {
      ctx.strokeStyle = opts.glowColor;
      ctx.lineWidth = 1.1;
      ctx.stroke();
    }
    ctx.restore();
  }

  /** Lazily cached 360×880 Volcanic Obsidian Sanctuary & Forged Bronze static backdrop */
  private getStaticBackdropCanvas(): HTMLCanvasElement {
    if (this.staticBackdrop) return this.staticBackdrop;

    const off = document.createElement('canvas');
    off.width = WORLD_WIDTH;
    off.height = WORLD_HEIGHT;
    const g = off.getContext('2d');
    if (!g) return off;

    // 1. Deep charcoal-obsidian vertical gradient so red/white Pinballs pop effortlessly
    const bg = g.createLinearGradient(0, 0, 0, WORLD_HEIGHT);
    bg.addColorStop(0, '#160B0C');
    bg.addColorStop(0.42, '#1E0F10');
    bg.addColorStop(0.76, '#180B0C');
    bg.addColorStop(1, '#120809');
    g.fillStyle = bg;
    g.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);

    // 2. Deterministic beveled obsidian flagstone masonry courses (x=14..310, y=132..858)
    const tones = ['#170C0D', '#1D0F10', '#241213', '#2A1516'] as const;
    const rowH = 30;
    const tileW = 42;
    for (let row = 0; row < 25; row++) {
      const y = 132 + row * rowH;
      const offset = (row % 2) * (tileW * 0.5);
      for (let col = -1; col < 8; col++) {
        const x = 14 + col * tileW + offset;
        const r = hash2d(col + 11, row + 19);
        const w = tileW - 2;
        const h = rowH - 2;
        if (x + w < 14 || x > 312) continue;
        const cx0 = Math.max(14, x);
        const cw = Math.min(312, x + w) - cx0;
        if (cw <= 2) continue;

        const toneIdx = r < 0.30 ? 0 : r < 0.62 ? 1 : r < 0.86 ? 2 : 3;
        g.fillStyle = tones[toneIdx];
        g.fillRect(cx0, y, cw, h);

        // Subtle ash-slate top-left bevel highlight
        g.fillStyle = 'rgba(210, 175, 160, 0.06)';
        g.fillRect(cx0, y, cw, 2);
        g.fillRect(cx0, y, 2, h);

        // Deep mortar shadow along bottom-right edges
        g.fillStyle = 'rgba(6, 2, 2, 0.55)';
        g.fillRect(cx0, y + h - 2, cw, 2);
        g.fillRect(cx0 + cw - 2, y, 2, h);

        // Occasional hairline basalt crack
        if (r > 0.79) {
          g.strokeStyle = 'rgba(8, 2, 2, 0.62)';
          g.lineWidth = 1;
          g.beginPath();
          g.moveTo(cx0 + cw * 0.28, y + 2);
          g.lineTo(cx0 + cw * 0.44, y + h * 0.52);
          g.lineTo(cx0 + cw * 0.35, y + h - 3);
          g.stroke();
        }
      }
    }

    // 3. Hexagonal basalt masonry inlay band across upper sanctuary terrace (y=192..340)
    const hexR = 14;
    const hexW = hexR * 1.732;
    const hexStepY = hexR * 1.5;
    g.save();
    g.beginPath();
    g.rect(16, 190, 294, 152);
    g.clip();
    for (let hr = 0; hr < 11; hr++) {
      const hy = 196 + hr * hexStepY;
      const hxOff = (hr % 2) * (hexW * 0.5);
      for (let hc = 0; hc < 13; hc++) {
        const hx = 18 + hc * hexW + hxOff;
        const n = hash2d(hc + 41, hr + 53);
        if (n < 0.36) continue;
        g.beginPath();
        for (let k = 0; k < 6; k++) {
          const a = (k * Math.PI) / 3 - Math.PI / 6;
          const px = hx + Math.cos(a) * (hexR - 1.2);
          const py = hy + Math.sin(a) * (hexR - 1.2);
          if (k === 0) g.moveTo(px, py);
          else g.lineTo(px, py);
        }
        g.closePath();
        g.fillStyle = n > 0.72 ? 'rgba(42, 21, 22, 0.55)' : 'rgba(29, 15, 16, 0.45)';
        g.fill();
        g.strokeStyle = 'rgba(6, 2, 2, 0.45)';
        g.lineWidth = 1;
        g.stroke();
      }
    }
    g.restore();

    // 4. Carved Mt. Table2 Sanctuary upper basalt ridge relief & dark dome backdrop
    g.save();
    g.beginPath();
    g.rect(0, 0, WORLD_WIDTH, 196);
    g.clip();

    // Subtle dark obsidian outer vault spandrels outside dome arch
    g.fillStyle = '#0E0607';
    g.fillRect(0, 0, WORLD_WIDTH, 196);

    const innerDome = g.createRadialGradient(180, 62, 16, 180, 148, 178);
    innerDome.addColorStop(0, '#2C1414');
    innerDome.addColorStop(0.55, '#1D0E0F');
    innerDome.addColorStop(1, '#120809');
    g.fillStyle = innerDome;
    g.beginPath();
    g.ellipse(180, 180, 168, 166, 0, Math.PI, 0, false);
    g.lineTo(348, 196);
    g.lineTo(12, 196);
    g.closePath();
    g.fill();

    // Subtle riveted radial bronze transom seams in upper dome spandrels
    g.save();
    g.beginPath();
    g.rect(0, 0, WORLD_WIDTH, 196);
    g.ellipse(180, 180, 168, 166, 0, Math.PI, 0, false);
    g.lineTo(348, 196);
    g.lineTo(12, 196);
    g.closePath();
    g.clip('evenodd');
    for (let i = 0; i <= 12; i++) {
      const a = Math.PI + (Math.PI * i) / 12;
      g.strokeStyle = '#381C15';
      g.lineWidth = 2.4;
      g.beginPath();
      g.moveTo(180 + Math.cos(a) * 165, 180 + Math.sin(a) * 163);
      g.lineTo(180 + Math.cos(a) * 260, 180 + Math.sin(a) * 260);
      g.stroke();
    }
    g.restore();
    g.restore();

    // Distant calm basalt ridge relief beneath the core crest (kept dark for ball contrast)
    g.fillStyle = 'rgba(34, 15, 16, 0.72)';
    g.beginPath();
    g.moveTo(14, 344);
    g.quadraticCurveTo(48, 298, 78, 288);
    g.quadraticCurveTo(104, 282, 126, 304);
    g.quadraticCurveTo(148, 248, 168, 240);
    g.quadraticCurveTo(192, 248, 214, 292);
    g.quadraticCurveTo(238, 266, 264, 270);
    g.quadraticCurveTo(292, 282, 312, 344);
    g.closePath();
    g.fill();
    g.strokeStyle = 'rgba(184, 107, 46, 0.16)';
    g.lineWidth = 1.4;
    g.lineJoin = 'round';
    g.stroke();

    // 5. Circular dark-obsidian sanctuary courtyard dais centered at (161, 472) with 8 forged-bronze radial inlay sarcs
    const daisX = 161;
    const daisY = 472;
    g.save();
    g.fillStyle = 'rgba(6, 2, 2, 0.52)';
    g.beginPath();
    g.arc(daisX, daisY, 94, 0, Math.PI * 2);
    g.fill();

    g.fillStyle = '#1B0D0E';
    g.beginPath();
    g.arc(daisX, daisY, 90, 0, Math.PI * 2);
    g.fill();

    // Alternate calm obsidian stone wedges inside dais
    for (let i = 0; i < 8; i++) {
      const a0 = (i * Math.PI) / 4;
      const a1 = a0 + Math.PI / 4;
      g.fillStyle = i % 2 === 0 ? '#201011' : '#180B0C';
      g.beginPath();
      g.moveTo(daisX, daisY);
      g.arc(daisX, daisY, 88, a0, a1);
      g.closePath();
      g.fill();
    }

    // Inner dais stone ring
    g.fillStyle = '#160B0C';
    g.beginPath();
    g.arc(daisX, daisY, 64, 0, Math.PI * 2);
    g.fill();

    // 8 subtle forged-bronze radial inlay sarcs
    g.strokeStyle = 'rgba(184, 107, 46, 0.24)';
    g.lineWidth = 1.8;
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      g.beginPath();
      g.moveTo(daisX + Math.cos(a) * 56, daisY + Math.sin(a) * 56);
      g.lineTo(daisX + Math.cos(a) * 88, daisY + Math.sin(a) * 88);
      g.stroke();
    }

    // Crisp mortar rings & forged-bronze rim inlay
    g.strokeStyle = '#0D0404';
    g.lineWidth = 2.4;
    for (const r of [90, 64]) {
      g.beginPath();
      g.arc(daisX, daisY, r, 0, Math.PI * 2);
      g.stroke();
    }
    g.strokeStyle = 'rgba(232, 168, 76, 0.22)';
    g.lineWidth = 1.2;
    g.beginPath();
    g.arc(daisX, daisY, 89, Math.PI * 1.12, Math.PI * 1.88);
    g.stroke();
    g.restore();

    // 6. Muted recessed amber magma fissures strictly along perimeter stonework (never across center lane!)
    const perimeterCracks: readonly [number, number, number, number, number, number][] = [
      [18, 226, 44, 248, 62, 240],
      [252, 232, 282, 258, 304, 252],
      [18, 524, 46, 548, 66, 538],
      [256, 536, 282, 562, 306, 554],
      [18, 616, 42, 636, 36, 666],
      [284, 614, 274, 638, 298, 662],
    ];
    g.save();
    g.lineCap = 'round';
    g.lineJoin = 'round';
    for (const [x1, y1, x2, y2, x3, y3] of perimeterCracks) {
      g.strokeStyle = 'rgba(10, 3, 3, 0.72)';
      g.lineWidth = 5.4;
      g.beginPath();
      g.moveTo(x1, y1);
      g.quadraticCurveTo(x2, y2, x3, y3);
      g.stroke();

      g.strokeStyle = 'rgba(184, 107, 46, 0.28)';
      g.lineWidth = 2.2;
      g.stroke();

      g.strokeStyle = 'rgba(255, 168, 76, 0.22)';
      g.lineWidth = 0.9;
      g.stroke();
    }
    g.restore();

    // 7. Dark obsidian lower drain aprons flanking the drain (matches angled apron walls cleanly)
    const drawLowerApron = (pts: readonly [number, number][]): void => {
      g.save();
      g.beginPath();
      g.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
      g.closePath();
      g.fillStyle = '#140909';
      g.fill();
      g.strokeStyle = '#120504';
      g.lineWidth = 2;
      g.stroke();
      // Subtle forged-bronze trim line along upper apron bevel
      g.strokeStyle = 'rgba(184, 107, 46, 0.34)';
      g.lineWidth = 1.2;
      g.beginPath();
      g.moveTo(pts[0][0], pts[0][1]);
      g.lineTo(pts[1][0], pts[1][1]);
      g.lineTo(pts[2][0], pts[2][1]);
      g.stroke();
      g.restore();
    };
    drawLowerApron([
      [12, 782],
      [29, 804],
      [118, 856],
      [118, 880],
      [12, 880],
    ]);
    drawLowerApron([
      [310, 782],
      [293, 804],
      [204, 856],
      [204, 880],
      [310, 880],
    ]);

    // 8. High-contrast warm sandstone-amber recessed pads beneath both outlane kickbacks (26, 766) & (296, 766)
    for (const [kx, ky] of [
      [26, 766],
      [296, 766],
    ] as const) {
      g.save();
      g.translate(kx, ky);
      g.fillStyle = '#120504';
      g.beginPath();
      g.roundRect(-14, -16, 28, 32, 7);
      g.fill();

      const padGrad = g.createLinearGradient(0, -14, 0, 14);
      padGrad.addColorStop(0, '#7A4222');
      padGrad.addColorStop(1, '#4D2A1A');
      g.fillStyle = padGrad;
      g.beginPath();
      g.roundRect(-12, -14, 24, 28, 5.5);
      g.fill();

      g.strokeStyle = '#D98C3E';
      g.lineWidth = 1.3;
      g.beginPath();
      g.roundRect(-10.5, -12.5, 21, 25, 4.5);
      g.stroke();
      g.restore();
    }

    // 9. Plunger chute obsidian recess backing (x=320..348, y=194..860)
    g.fillStyle = '#140808';
    g.fillRect(320, 194, 28, 666);

    // 10. Riveted forged-bronze outer wall moldings (pilasters x=0..14 & x=346..360)
    const drawBronzePilaster = (px: number, pw: number): void => {
      const pGrad = g.createLinearGradient(px, 0, px + pw, 0);
      pGrad.addColorStop(0, '#2C1311');
      pGrad.addColorStop(0.35, '#734020');
      pGrad.addColorStop(0.7, '#47201B');
      pGrad.addColorStop(1, '#1A0B0A');
      g.fillStyle = pGrad;
      g.fillRect(px, 180, pw, 700);

      // Vertical forged-bronze inlay stripe
      g.fillStyle = '#B86B2E';
      g.fillRect(px + (px === 0 ? pw - 3 : 1), 180, 2, 700);
      g.fillStyle = '#E8A84C';
      g.fillRect(px + (px === 0 ? pw - 2 : 1), 180, 0.8, 700);

      // Capital plate & periodic bronze rivets
      g.fillStyle = '#B86B2E';
      g.strokeStyle = '#120504';
      g.lineWidth = 1.2;
      g.fillRect(px, 178, pw, 8);
      g.strokeRect(px, 178, pw, 8);

      for (let ry = 228; ry < 860; ry += 72) {
        g.fillStyle = '#120504';
        g.beginPath();
        g.arc(px + pw * 0.5, ry, 2.6, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = '#E8A84C';
        g.beginPath();
        g.arc(px + pw * 0.5, ry, 1.6, 0, Math.PI * 2);
        g.fill();
      }
    };
    drawBronzePilaster(0, 14);
    drawBronzePilaster(346, 14);

    // Outer forged-bronze dome arch molding
    g.strokeStyle = '#120504';
    g.lineWidth = 8.4;
    g.beginPath();
    g.moveTo(12, 858);
    g.lineTo(12, 180);
    g.ellipse(180, 180, 168, 166, 0, Math.PI, 0, false);
    g.lineTo(348, 864);
    g.stroke();

    g.strokeStyle = '#47201B';
    g.lineWidth = 5;
    g.stroke();

    g.strokeStyle = '#B86B2E';
    g.lineWidth = 1.8;
    g.stroke();

    // Forged-bronze plunger divider molding
    const divGrad = g.createLinearGradient(310, 0, 320, 0);
    divGrad.addColorStop(0, '#2C1311');
    divGrad.addColorStop(0.5, '#6B381E');
    divGrad.addColorStop(1, '#1A0B0A');
    g.fillStyle = divGrad;
    g.fillRect(310, 194, 10, 680);
    g.strokeStyle = '#B86B2E';
    g.lineWidth = 1.3;
    g.strokeRect(310, 194, 10, 680);

    this.staticBackdrop = off;
    return off;
  }

  /** Lightweight dynamic floor overlays: perimeter fissure pulse, shot chevrons, capped embers */
  private drawVolcanicFloorDynamic(
    ctx: CanvasRenderingContext2D,
    now: number,
    t: typeof TABLE_THEMES.table2,
    reducedMotion: boolean,
  ): void {
    ctx.save();

    // Subtle warm radial shimmer beneath central dais (calm dark center for ball visibility)
    const daisPulse = reducedMotion ? 0.12 : 0.10 + Math.sin(now * 0.0028) * 0.03;
    const centerGlow = ctx.createRadialGradient(161, 472, 34, 161, 472, 98);
    centerGlow.addColorStop(0, `rgba(255, 107, 43, ${daisPulse})`);
    centerGlow.addColorStop(0.65, `rgba(184, 107, 46, ${daisPulse * 0.45})`);
    centerGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = centerGlow;
    ctx.fillRect(60, 370, 204, 204);

    // Muted directional shot-guide chevrons on the playfield floor
    const drawLaneChevron = (cx: number, cy: number, ang: number, color: string): void => {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(ang);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(0, -7);
      ctx.lineTo(6, 5);
      ctx.lineTo(0, 2);
      ctx.lineTo(-6, 5);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    };
    const arrowPulse = reducedMotion ? 0.28 : 0.24 + Math.sin(now * 0.0055) * 0.12;
    drawLaneChevron(84, 344, -0.35, `rgba(255, 224, 102, ${arrowPulse})`);
    drawLaneChevron(138, 286, -0.34, `rgba(255, 107, 43, ${arrowPulse})`);
    drawLaneChevron(192, 368, 0.12, `rgba(232, 168, 76, ${arrowPulse})`);
    drawLaneChevron(90, 514, 0.82, `rgba(232, 168, 76, ${arrowPulse * 0.85})`);

    // Subtle pulsing amber perimeter fissure cores (never bright red/orange across center lane)
    const pulse = reducedMotion ? 0.24 : 0.18 + Math.sin(now * 0.0032) * 0.10;
    const perimeterCracks: readonly [number, number, number, number, number, number][] = [
      [18, 226, 44, 248, 62, 240],
      [252, 232, 282, 258, 304, 252],
      [18, 524, 46, 548, 66, 538],
      [256, 536, 282, 562, 306, 554],
    ];
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const [x1, y1, x2, y2, x3, y3] of perimeterCracks) {
      ctx.strokeStyle = `rgba(255, 168, 76, ${pulse})`;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.quadraticCurveTo(x2, y2, x3, y3);
      ctx.stroke();
    }

    // Capped drifting ambient ember sparks (paused under prefers-reduced-motion)
    if (!reducedMotion) {
      for (let i = 0; i < 16; i++) {
        const ex = 22 + ((i * 51 + Math.sin(now * 0.0018 + i) * 12) % 284);
        const ey = WORLD_HEIGHT - ((now * (0.02 + (i % 3) * 0.008) + i * 62) % (WORLD_HEIGHT - 64));
        ctx.fillStyle = i % 3 === 0 ? 'rgba(255, 224, 102, 0.38)' : 'rgba(255, 107, 43, 0.28)';
        ctx.fillRect(Math.round(ex), Math.round(ey), 2, 2);
      }
    }
    ctx.strokeStyle = t.waveLine;
    ctx.restore();
  }

  private drawEruptionWheelAndHeatMeter(
    ctx: CanvasRenderingContext2D,
    engine: Table2Engine,
    state: GameState,
    now: number,
  ): void {
    const w = engine.eruptionWheel;
    const wheelFlash = w.flashMs > 0;
    ctx.save();
    ctx.translate(w.x, w.y);

    // Outer forged-bronze caldera bezel with 8 rotating ember studs (keeps HEAT GAUGE at y=544 clear)
    const stageR = 50;
    const studR = stageR + 5.5;
    ctx.fillStyle = '#120504';
    ctx.beginPath();
    ctx.arc(0, 0, studR + 2.8, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = wheelFlash ? '#FFF6B8' : '#B86B2E';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(0, 0, studR, 0, Math.PI * 2);
    ctx.stroke();

    for (let i = 0; i < 8; i++) {
      const a = w.angleRad + (i * Math.PI) / 4;
      ctx.fillStyle = wheelFlash ? '#FFFFFF' : i % 2 === 0 ? '#FFE066' : '#E8A84C';
      ctx.beginPath();
      ctx.arc(Math.cos(a) * studR, Math.sin(a) * studR, 1.9, 0, Math.PI * 2);
      ctx.fill();
    }

    // Shared clean Table1-style center Pinball stage graphic (no text / multiplier bars)
    drawCenterStageOrb(ctx, {
      cx: 0,
      cy: 0,
      radius: stageR,
      theme: state.getBallColorTheme(),
      recessColor: '#180B0C',
      rimColor: wheelFlash ? '#FFF6B8' : '#B86B2E',
      outlineColor: '#120504',
    });
    ctx.restore();

    // 8-segment Volcanic Heat Furnace Meter below wheel (forged-bronze & obsidian frame)
    const mx = 118;
    const my = 544;
    const mw = 86;
    const mh = 13;
    const isFull = state.isKickbackArmed();
    const pulse = Math.floor(now / 120) % 2 === 0;

    ctx.save();
    ctx.fillStyle = '#120504';
    ctx.fillRect(mx - 2.5, my - 2.5, mw + 5, mh + 5);
    ctx.fillStyle = '#2C1311';
    ctx.fillRect(mx, my, mw, mh);

    const segs = 8;
    const lit = isFull ? segs : Math.floor((state.spinnerCharge / 100) * segs);
    for (let i = 0; i < segs; i++) {
      const sx = mx + 3 + i * 10.2;
      if (i < lit) {
        ctx.fillStyle = isFull && pulse ? '#FFF6B8' : i > 5 ? '#FF6B2B' : '#E8A84C';
        ctx.fillRect(sx, my + 2, 8, mh - 4);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
        ctx.fillRect(sx, my + 2, 8, 2);
      } else {
        ctx.fillStyle = '#47201B';
        ctx.fillRect(sx, my + 2, 8, mh - 4);
      }
    }
    ctx.strokeStyle = isFull ? '#FFE066' : '#B86B2E';
    ctx.lineWidth = 1.6;
    ctx.strokeRect(mx - 0.5, my - 0.5, mw + 1, mh + 1);
    // Corner bronze rivets
    ctx.fillStyle = '#E8A84C';
    ctx.fillRect(mx - 1.5, my - 1.5, 2, 2);
    ctx.fillRect(mx + mw - 0.5, my - 1.5, 2, 2);
    ctx.fillRect(mx - 1.5, my + mh - 0.5, 2, 2);
    ctx.fillRect(mx + mw - 0.5, my + mh - 0.5, 2, 2);
    drawPixelText(
      ctx,
      isFull ? 'OVERHEAT!' : 'HEAT GAUGE',
      161,
      my + 19,
      isFull ? '#FFE066' : '#FFB84D',
      1,
      'center',
      PALETTE.BLACK,
    );
    ctx.restore();
  }

  private drawFireRollovers(
    ctx: CanvasRenderingContext2D,
    engine: Table2Engine,
    state: GameState,
    now: number,
  ): void {
    const vc = engine.volcanoCrater;
    const rumbling = vc.active && vc.rumbleMs > 0;
    const erupting = vc.eruptFlashMs > 0;
    const flowPulse = rumbling || erupting ? 1.18 : 0.72 + Math.sin(now * 0.008) * 0.2;
    const flowScroll = (now * (rumbling ? 0.065 : 0.03)) % 16;

    // === GRAND TOP-ARCH CORE (shifted +28px right to vc.x=220) & 4 LOWERED 26PX-WIDE LAVA RIVERS ===
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const summitGlow = ctx.createRadialGradient(vc.x, vc.y, 8, vc.x, vc.y + 12, rumbling || erupting ? 104 : 88);
    summitGlow.addColorStop(0, `rgba(255, 236, 130, ${Math.min(0.85, 0.45 * flowPulse)})`);
    summitGlow.addColorStop(0.45, `rgba(255, 86, 34, ${Math.min(0.68, 0.32 * flowPulse)})`);
    summitGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = summitGlow;
    ctx.fillRect(vc.x - 106, 16, 214, 166);

    // Smoothly sculpted obsidian volcanic sanctuary cone centered on vc.x (clears plunger divider cleanly on right)
    ctx.fillStyle = rumbling ? '#47201B' : '#2C1311';
    ctx.strokeStyle = '#120504';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(vc.x - 90, 168);
    ctx.quadraticCurveTo(vc.x - 70, 118, vc.x - 40, 62);
    ctx.quadraticCurveTo(vc.x - 30, 46, vc.x - 18, 51);
    ctx.quadraticCurveTo(vc.x, 46, vc.x + 18, 51);
    ctx.quadraticCurveTo(vc.x + 30, 46, vc.x + 40, 62);
    ctx.quadraticCurveTo(vc.x + 70, 118, vc.x + 88, 168);
    ctx.quadraticCurveTo(vc.x, 154, vc.x - 90, 168);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Soft sculpted basalt shoulder ridges & forged-bronze trim inlay
    ctx.strokeStyle = '#592920';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(vc.x - 36, 62);
    ctx.quadraticCurveTo(vc.x - 56, 108, vc.x - 74, 148);
    ctx.moveTo(vc.x + 36, 62);
    ctx.quadraticCurveTo(vc.x + 56, 108, vc.x + 72, 148);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(232, 168, 76, 0.42)';
    ctx.lineWidth = 1.1;
    ctx.stroke();

    // Wide smoking molten caldera cauldron at summit (vc.x, 56) with forged-bronze rim
    ctx.fillStyle = '#120504';
    ctx.beginPath();
    ctx.ellipse(vc.x, vc.y, 31.5, 11.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#B86B2E';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.ellipse(vc.x, vc.y, 30, 10.4, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = erupting ? '#FFFFFF' : rumbling ? '#FF9F1C' : '#E64622';
    ctx.beginPath();
    ctx.ellipse(vc.x, vc.y, rumbling ? 28 : 26, rumbling ? 9.5 : 8.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = rumbling || erupting ? '#FFFFFF' : '#FFE066';
    ctx.beginPath();
    ctx.ellipse(vc.x, vc.y - 0.5, rumbling ? 18 : 15, rumbling ? 5 : 4, 0, 0, Math.PI * 2);
    ctx.fill();

    // Rising volcanic sparks & ash puffs above caldera
    const sparkCount = rumbling || erupting ? 10 : 5;
    for (let i = 0; i < sparkCount; i++) {
      const p = ((now * (rumbling ? 0.0032 : 0.0014) + i * (1 / sparkCount)) % 1);
      ctx.fillStyle = `rgba(255, 232, 128, ${(1 - p) * 0.9})`;
      ctx.fillRect(
        Math.round(vc.x - 24 + (i * 48) / sparkCount + Math.sin(p * 6 + i) * 4),
        Math.round(48 - p * (rumbling ? 22 : 16)),
        2,
        2,
      );
    }

    // 4 DISTINCT 3-TONE ANIMATED LAVA RIVERS carved down the Grand Core slopes through F / I / R / E
    // Indicator tracks the exact lane the ball will enter: live plunger pull -> committed targetLaneIndex -> idle Skill Shot target
    const isCommitted = vc.launchArmed || vc.active || vc.eruptFlashMs > 0;
    const isAimingPlunger =
      !isCommitted &&
      engine.plunger.isDragging &&
      engine.plunger.pullRatio > 0.06 &&
      engine.isBallInPlungerLane();
    const entryLaneIndex = isCommitted
      ? vc.targetLaneIndex
      : isAimingPlunger
        ? engine.getVolcanoLaneForPower(engine.plunger.pullRatio)
        : -1;
    const showSkillTarget =
      !isCommitted &&
      (state.phase === 'READY' || state.skillShotRemainingMs > 0) &&
      vc.skillShotLaneIndex >= 0;
    const skillBlink = Math.floor(now / 140) % 2 === 0;
    for (const lane of engine.topLanes) {
      const isEntryLane = entryLaneIndex === lane.index;
      const isSkillLane = showSkillTarget && lane.index === vc.skillShotLaneIndex;
      const shouldBlinkEntry = isEntryLane || (!isAimingPlunger && !isCommitted && isSkillLane);
      const isBlinkingNow = shouldBlinkEntry && skillBlink;
      const isHot = lane.lit || lane.flashMs > 0 || isBlinkingNow;
      const startX = vc.x + (lane.x - vc.x) * 0.22;
      const startY = vc.y + 5;
      const ctrlX = vc.x + (lane.x - vc.x) * 0.72;
      const ctrlY = vc.y + 38;
      const endX = lane.x;
      const endY = lane.y + 18;

      // Layer 1: Dark charred riverbed trench
      ctx.strokeStyle = '#120403';
      ctx.lineWidth = isHot ? 15.5 : 13.5;
      ctx.beginPath();
      ctx.moveTo(startX, startY);
      ctx.quadraticCurveTo(ctrlX, ctrlY, endX, endY);
      ctx.stroke();

      // Layer 2: Deep crimson-orange molten lava banks
      ctx.strokeStyle = isBlinkingNow
        ? '#FF9F1C'
        : isHot
          ? '#FF5E24'
          : '#B8341A';
      ctx.lineWidth = isHot ? 11.2 : 9.4;
      ctx.stroke();

      // Layer 3: Bright animated orange-gold flowing magma core
      ctx.strokeStyle = isBlinkingNow ? '#FFF6B8' : isHot ? '#FFE066' : '#FF8C32';
      ctx.lineWidth = isHot ? 5.2 : 3.8;
      ctx.setLineDash([8, 8]);
      ctx.lineDashOffset = -flowScroll;
      ctx.stroke();

      // Layer 4: Incandescent white-gold hot streak when lit or blinking target
      if (isHot) {
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 1.8;
        ctx.setLineDash([4, 12]);
        ctx.lineDashOffset = -flowScroll * 1.4;
        ctx.stroke();
      }
      ctx.setLineDash([]);
    }

    // 5 sculpted rounded-cap obsidian & forged-bronze posts splitting the 4 wide F-I-R-E lava rivers
    for (const div of engine.topLaneDividers) {
      ctx.strokeStyle = '#120504';
      ctx.lineWidth = 9.0;
      ctx.beginPath();
      ctx.moveTo(div.a.x, div.a.y);
      ctx.lineTo(div.b.x, div.b.y);
      ctx.stroke();

      ctx.strokeStyle = '#47201B';
      ctx.lineWidth = 5.6;
      ctx.beginPath();
      ctx.moveTo(div.a.x, div.a.y);
      ctx.lineTo(div.b.x, div.b.y);
      ctx.stroke();

      // Rounded top & bottom forged-bronze finial caps
      for (const [cx, cy, r] of [
        [div.a.x, div.a.y, div.topRadius],
        [div.b.x, div.b.y, div.botRadius],
      ] as const) {
        ctx.fillStyle = '#120504';
        ctx.beginPath();
        ctx.arc(cx, cy, r + 1.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#B86B2E';
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#E8A84C';
        ctx.beginPath();
        ctx.arc(cx - 0.6, cy - 0.6, r * 0.4, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.strokeStyle = '#B86B2E';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(div.a.x, div.a.y);
      ctx.lineTo(div.b.x, div.b.y);
      ctx.stroke();
    }
    ctx.restore();

    for (const lane of engine.topLanes) {
      const isEntryLane = entryLaneIndex === lane.index;
      const isSkillLane = showSkillTarget && lane.index === vc.skillShotLaneIndex;
      const shouldBlinkEntry = isEntryLane || (!isAimingPlunger && !isCommitted && isSkillLane);
      const isBlinkingNow = shouldBlinkEntry && skillBlink;
      const isSkillHintRing = isAimingPlunger && isSkillLane && !isEntryLane;
      ctx.save();
      if (isBlinkingNow) {
        ctx.strokeStyle = isSkillLane && isEntryLane ? '#7CFFB2' : '#FFF29C';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(lane.x, lane.y, 13.5, 0, Math.PI * 2);
        ctx.stroke();
      } else if (isSkillHintRing) {
        // Steady gold bonus ring showing where the Skill Shot bonus sits while aiming
        ctx.strokeStyle = 'rgba(255, 224, 102, 0.72)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(lane.x, lane.y, 13.2, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.fillStyle = '#140504';
      ctx.beginPath();
      ctx.arc(lane.x, lane.y, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle =
        lane.flashMs > 0
          ? '#FFF6B8'
          : isBlinkingNow
            ? '#FFE066'
            : lane.lit
              ? '#FF6B2B'
              : '#4E1F17';
      ctx.beginPath();
      ctx.arc(lane.x, lane.y, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = isBlinkingNow || isSkillHintRing || lane.lit ? '#FFE066' : '#D9722E';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      drawPixelText(
        ctx,
        lane.label,
        Math.round(lane.x),
        Math.round(lane.y - 3),
        lane.lit || isBlinkingNow ? '#140504' : '#FFF0D8',
        1,
        'center',
      );
      ctx.restore();
    }
  }

  private drawSlingshotsAndArcLanes(ctx: CanvasRenderingContext2D, engine: Table2Engine, now: number): void {
    // Lower A-P-E-X outlane/inlane rollover medallions
    for (const lane of engine.arcLanes) {
      ctx.save();
      ctx.fillStyle = '#140605';
      ctx.beginPath();
      ctx.arc(lane.x, lane.y, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = lane.flashMs > 0 ? '#FFF6B8' : lane.lit ? '#FF9F1C' : '#441B14';
      ctx.beginPath();
      ctx.arc(lane.x, lane.y, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = lane.lit ? '#FFE066' : '#B5582C';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      drawPixelText(ctx, lane.label, Math.round(lane.x), Math.round(lane.y - 3), lane.lit ? '#160806' : '#F4D6C6', 1, 'center');
      ctx.restore();
    }

    // Left & right Table1-spec elastic bow-flex volcanic slingshots
    for (const sling of engine.slingshots) {
      const [v0, v1, v2] = sling.vertices;
      const flashing = sling.flashMs > 0;
      const isChainGlow = flashing && sling.chainLevel >= 2;
      const kickerA = v0;
      const kickerB = v2;
      const outerCorner = v1;

      let flexOffset = 0;
      if (sling.flexMs > 0) {
        const prog = 1 - Math.min(1, sling.flexMs / 220);
        flexOffset = Math.sin(prog * Math.PI * 2.5) * (1 - prog) * 7.5;
      }

      ctx.save();
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';

      // Soft volcanic floor drop shadow
      ctx.save();
      ctx.translate(2, 3);
      ctx.fillStyle = 'rgba(14, 4, 3, 0.48)';
      ctx.beginPath();
      ctx.moveTo(v0.x, v0.y);
      ctx.lineTo(v1.x, v1.y);
      ctx.lineTo(v2.x, v2.y);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // Basalt obsidian casing & forged-bronze bevel triangle
      ctx.beginPath();
      ctx.moveTo(v0.x, v0.y);
      ctx.lineTo(outerCorner.x, outerCorner.y);
      ctx.lineTo(v2.x, v2.y);
      ctx.closePath();
      ctx.fillStyle = isChainGlow ? '#592616' : flashing ? '#73311A' : '#2C1311';
      ctx.fill();
      ctx.lineWidth = 4.6;
      ctx.strokeStyle = '#120504';
      ctx.stroke();
      ctx.lineWidth = 2.2;
      ctx.strokeStyle = isChainGlow ? '#FFE066' : flashing ? '#FFF6B8' : '#B86B2E';
      ctx.stroke();

      // Inner glowing magma gem accent with bronze bezel
      const cx = (v0.x + v1.x + v2.x) / 3;
      const cy = (v0.y + v1.y + v2.y) / 3;
      ctx.fillStyle = '#120504';
      ctx.beginPath();
      ctx.arc(cx, cy, 5.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = isChainGlow ? '#FFF29C' : flashing ? '#FFF6B8' : '#FF6B2B';
      ctx.beginPath();
      ctx.arc(cx, cy, 4.1, 0, Math.PI * 2);
      ctx.fill();

      // Elastic bowed active kicker band along hypotenuse (flexes along sling.normal on impact!)
      const midX = (kickerA.x + kickerB.x) * 0.5 + sling.normal.x * flexOffset;
      const midY = (kickerA.y + kickerB.y) * 0.5 + sling.normal.y * flexOffset;

      ctx.strokeStyle = '#120504';
      ctx.lineWidth = 5.6;
      ctx.beginPath();
      ctx.moveTo(kickerA.x, kickerA.y);
      ctx.quadraticCurveTo(midX, midY, kickerB.x, kickerB.y);
      ctx.stroke();

      ctx.strokeStyle = isChainGlow ? '#FFE066' : flashing ? '#FFFFFF' : '#FF6B2B';
      ctx.lineWidth = 3.4;
      ctx.beginPath();
      ctx.moveTo(kickerA.x, kickerA.y);
      ctx.quadraticCurveTo(midX, midY, kickerB.x, kickerB.y);
      ctx.stroke();

      ctx.strokeStyle = flashing ? '#FFFFFF' : '#FFE066';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(kickerA.x, kickerA.y);
      ctx.quadraticCurveTo(midX, midY, kickerB.x, kickerB.y);
      ctx.stroke();

      // Crisp forged-bronze corner rivet pegs
      for (const v of [v0, v1, v2]) {
        ctx.fillStyle = '#120504';
        ctx.beginPath();
        ctx.arc(v.x, v.y, 4.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = isChainGlow ? '#FFE066' : flashing ? '#FFFFFF' : '#E8A84C';
        ctx.beginPath();
        ctx.arc(v.x, v.y, 2.9, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FFF8D6';
        ctx.beginPath();
        ctx.arc(v.x - 0.6, v.y - 0.6, 1.0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Curved 4-Pinball A-P-E-X stage light insert arc between Heat Gauge & slingshots (Table1 port)
    this.drawLowerArcInsertPanel(ctx, engine, now);
  }

  private drawLowerArcInsertPanel(
    ctx: CanvasRenderingContext2D,
    engine: Table2Engine,
    now: number,
  ): void {
    const arcActivated = engine.volcanoRoulette.phase !== 'IDLE';
    drawArcLetterPanel(ctx, {
      cx: 161,
      arcCenterY: 716,
      arcRadius: 104,
      orbRadius: 10.5,
      litLaneCount: engine.arcLanes.filter((l) => l.lit).length,
      arcActivated,
      nowMs: now,
      outlineColor: '#120504',
      trimIdleColor: '#B86B2E',
      trimActiveColor: PALETTE.WHITE,
      strobeFlashColor: '#FFE066',
      unlitBottomColor: '#32201C',
      unlitCenterColor: '#42261F',
      unlitTextColor: '#B57B62',
      litRimColor: '#FFE8A8',
      ribbonAlpha: 0.56,
      unlitTopColors: ['#5E2420', '#253D57', '#241B19', '#442654'],
      letters: ['V', 'U', 'L', 'N'],
    });
  }

  private drawBasaltSmelterChute(ctx: CanvasRenderingContext2D, engine: Table2Engine, now: number): void {
    const leftX = 320;
    const rightX = 348;
    const topY = 194;
    const bottomY = 860;
    const pull = Math.max(0, Math.min(1, engine.plunger.visualPullRatio));

    // Pressurized obsidian-and-bronze smelter chamber
    const chamberGrad = ctx.createLinearGradient(leftX, topY, rightX, topY);
    chamberGrad.addColorStop(0, '#140808');
    chamberGrad.addColorStop(0.35, '#2C1311');
    chamberGrad.addColorStop(0.55, '#381816');
    chamberGrad.addColorStop(1, '#140808');
    ctx.fillStyle = chamberGrad;
    ctx.fillRect(leftX, topY, rightX - leftX, bottomY - topY);

    // Subtle glass specular highlight strip
    ctx.fillStyle = 'rgba(232, 168, 76, 0.08)';
    ctx.fillRect(leftX + 5, topY + 6, 4, bottomY - topY - 12);

    // Rising magma bubbles inside the pressurized tube (paused under reduced motion)
    if (!this.prefersReducedMotion()) {
      for (let i = 0; i < 6; i++) {
        const bx = leftX + 7 + ((i * 7) % 14);
        const by = bottomY - 40 - ((now * (0.045 + (i % 3) * 0.015) + i * 110) % (bottomY - topY - 70));
        ctx.fillStyle = 'rgba(255, 168, 76, 0.32)';
        ctx.beginPath();
        ctx.arc(bx, by, 1.5 + (i % 2), 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Forged-bronze side rails
    ctx.fillStyle = '#B86B2E';
    ctx.fillRect(leftX, topY, 2.5, bottomY - topY);
    ctx.fillRect(rightX - 2.5, topY, 2.5, bottomY - topY);
    ctx.fillStyle = '#E8A84C';
    ctx.fillRect(leftX + 1, topY, 1, bottomY - topY);

    // Forged barrel clamp bands with bronze rivet bolts
    for (let by = topY + 46; by < bottomY - 56; by += 82) {
      ctx.fillStyle = '#120504';
      ctx.fillRect(leftX, by - 1, rightX - leftX, 7);
      ctx.fillStyle = '#47201B';
      ctx.fillRect(leftX, by, rightX - leftX, 5);
      ctx.fillStyle = '#B86B2E';
      ctx.fillRect(leftX + 2, by + 1, rightX - leftX - 4, 2);
      ctx.fillStyle = '#E8A84C';
      ctx.fillRect(leftX + 3, by + 1.5, 2, 2);
      ctx.fillRect(rightX - 5, by + 1.5, 2, 2);
    }

    // Depth scale ticks along right rail
    ctx.fillStyle = 'rgba(255, 198, 120, 0.35)';
    for (let ty = topY + 26; ty < bottomY - 70; ty += 20) {
      ctx.fillRect(rightX - 6, ty, 3, 1);
    }

    // Power-charge chevrons
    for (let i = 0; i < 8; i++) {
      const frac = i / 7;
      const cy = 735 - frac * 485;
      const lit = pull > 0.04 && pull >= frac * 0.92;
      ctx.strokeStyle = engine.rescueBoost.armed
        ? Math.sin(now * 0.015 + i) > 0
          ? '#FFE066'
          : '#F2643B'
        : lit
          ? '#FFE066'
          : 'rgba(255, 148, 77, 0.42)';
      ctx.lineWidth = lit ? 2.2 : 1.4;
      ctx.beginPath();
      ctx.moveTo(329, cy + 3);
      ctx.lineTo(334, cy - 2.5);
      ctx.lineTo(339, cy + 3);
      ctx.stroke();
    }
  }

  private drawGateCrestBlastDoor(
    ctx: CanvasRenderingContext2D,
    engine: Table2Engine,
    now: number,
  ): void {
    const hingeX = 315;
    const hingeY = 194;
    const latchX = 345;
    const latchY = 148;
    const gateLen = Math.hypot(latchX - hingeX, latchY - hingeY);
    const closedAngle = Math.atan2(latchY - hingeY, latchX - hingeX);

    const g = engine.plungerGate;
    // Smoothstep swing flush upward along divider (zero protrusion into core/orbit)
    const easedOpen = g.openProgress * g.openProgress * (3 - 2 * g.openProgress);
    const openOffsetRad = -0.60 * easedOpen;
    const recoilNorm = g.snapRecoilMs / 220;
    const recoilOsc = recoilNorm > 0 ? Math.sin(recoilNorm * Math.PI * 3.5) * 0.14 * recoilNorm : 0;
    const angle = closedAngle + openOffsetRad + recoilOsc;
    const isFlash = g.flashMs > 0;
    const isClosedEnough = g.openProgress < 0.28;

    ctx.save();

    // 1. Forged-bronze catch-latch socket mounted on the outer dome rim at (345, 148)
    ctx.fillStyle = '#B86B2E';
    ctx.strokeStyle = '#120504';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(latchX, latchY, 3.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = isClosedEnough ? '#FFE066' : '#2C1311';
    ctx.beginPath();
    ctx.arc(latchX, latchY, 1.5, 0, Math.PI * 2);
    ctx.fill();

    // 2. Subtle open-chute clearance guide dashes while gate is pivoted open
    if (g.openProgress > 0.35) {
      ctx.save();
      ctx.globalAlpha = 0.28 * g.openProgress;
      ctx.strokeStyle = '#E8A84C';
      ctx.lineWidth = 1.2;
      ctx.setLineDash([3, 4]);
      ctx.beginPath();
      ctx.moveTo(hingeX, hingeY);
      ctx.lineTo(latchX, latchY);
      ctx.stroke();
      ctx.restore();
    }

    // 3. Riveted forged-bronze one-way blast gate + GateCrest Crest sprite
    ctx.save();
    ctx.translate(hingeX, hingeY);
    ctx.rotate(angle);

    // Drop shadow underneath gate
    ctx.save();
    ctx.translate(1.5, 2.5);
    ctx.fillStyle = 'rgba(10, 3, 2, 0.48)';
    ctx.beginPath();
    ctx.roundRect(1, -5.6, gateLen - 2, 11.2, 4.5);
    ctx.fill();
    ctx.restore();

    // Obsidian & forged-bronze armored one-way flap
    ctx.fillStyle = isFlash ? '#FFF6B8' : '#2C1311';
    ctx.strokeStyle = '#120504';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.roundRect(1, -5.2, gateLen - 2, 10.4, 4);
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = isFlash ? '#FFFFFF' : '#B86B2E';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(2.5, -3.7, gateLen - 5, 7.4, 3);
    ctx.stroke();

    // Riveted bronze armor studs along flap edges
    for (const sx of [8, 15, 41, 48]) {
      ctx.fillStyle = '#120504';
      ctx.beginPath();
      ctx.arc(sx, 0, 2.0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = isFlash ? '#FFFFFF' : '#E8A84C';
      ctx.beginPath();
      ctx.arc(sx, 0, 1.1, 0, Math.PI * 2);
      ctx.fill();
    }

    // GateCrest Flame-Crest pixel-art sprite (F2 flare when open/flashing, F3 snap recoil)
    const gateCrestFrame: 0 | 1 | 2 | 3 =
      isFlash || g.openProgress > 0.65
        ? 2
        : g.snapRecoilMs > 0
          ? 3
          : g.eyeBlinkMs > 0
            ? 1
            : resolveTable2FrameIndex(now, 0, 1100, 3);
    drawTable2SpriteFrame(ctx, 'gateCrest', gateCrestFrame, gateLen * 0.51, -1.2, 0.96);

    ctx.restore();

    // 4. Forged-bronze & obsidian hinge collar at (315, 194)
    ctx.fillStyle = '#120504';
    ctx.beginPath();
    ctx.arc(hingeX, hingeY, 5.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#B86B2E';
    ctx.beginPath();
    ctx.arc(hingeX, hingeY, 3.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#F5C469';
    ctx.beginPath();
    ctx.arc(hingeX - 1, hingeY - 1, 1.4, 0, Math.PI * 2);
    ctx.fill();

    // 5. Animated ember burst sparks on latch or live-ball deflection
    for (const sp of g.sparks) {
      const a = Math.max(0, Math.min(1, sp.lifeMs / sp.maxLifeMs));
      ctx.globalAlpha = a;
      ctx.fillStyle = sp.color;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, 1.4 + a * 1.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawWallsAndApron(
    ctx: CanvasRenderingContext2D,
    engine: Table2Engine,
    t: typeof TABLE_THEMES.table2,
    now: number,
  ): void {
    const flowOffset = (now * 0.025) % 18;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Outer cabinet wall & upper dome rim — forged-bronze & obsidian molding contour
    this.drawBasaltContour(
      ctx,
      () => {
        ctx.moveTo(12, 860);
        ctx.lineTo(12, 180);
        for (const pt of engine.archPoints) ctx.lineTo(pt.x, pt.y);
        ctx.lineTo(348, 860);
      },
      { width: 4.5, stoneColor: '#47201B', highlightColor: '#B86B2E' },
    );

    // Plunger divider with rounded forged-bronze cap finial
    this.drawBasaltContour(
      ctx,
      () => {
        ctx.moveTo(315, 194);
        ctx.lineTo(315, 866);
      },
      { width: 4.6, stoneColor: '#2C1311', highlightColor: '#B86B2E' },
    );

    // Smoothed curved fillets connecting side walls cleanly into lower obsidian drain aprons
    this.drawBasaltContour(
      ctx,
      () => {
        ctx.moveTo(12, 774);
        ctx.quadraticCurveTo(12, 794, 29, 804);
        ctx.lineTo(118, 856);
        ctx.moveTo(310, 774);
        ctx.quadraticCurveTo(310, 794, 293, 804);
        ctx.lineTo(204, 856);
      },
      { width: 4.8, stoneColor: '#2C1311', highlightColor: '#B86B2E' },
    );

    // Inline animated magma flow channels tracing the actual A-P-E-X rollover ball trajectories
    const drawInlineLaneFlow = (trace: () => void): void => {
      ctx.beginPath();
      trace();
      ctx.strokeStyle = 'rgba(24, 7, 5, 0.72)';
      ctx.lineWidth = 7.4;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(184, 56, 27, 0.52)';
      ctx.lineWidth = 4.2;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255, 168, 66, 0.62)';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([7, 9]);
      ctx.lineDashOffset = -flowOffset * 1.1;
      ctx.stroke();
      ctx.setLineDash([]);
    };

    // P & E outlane flows ending cleanly inside T2n01 kickback pads
    drawInlineLaneFlow(() => {
      ctx.moveTo(26, 636);
      ctx.lineTo(26, 748);
    });
    drawInlineLaneFlow(() => {
      ctx.moveTo(296, 636);
      ctx.lineTo(296, 748);
    });
    // O & K inlane flows curving naturally onto left & right main flippers
    drawInlineLaneFlow(() => {
      ctx.moveTo(56, 636);
      ctx.lineTo(56, 744);
      ctx.quadraticCurveTo(56, 764, 94, 782);
    });
    drawInlineLaneFlow(() => {
      ctx.moveTo(266, 636);
      ctx.lineTo(266, 744);
      ctx.quadraticCurveTo(266, 764, 228, 782);
    });

    // Smooth curved obsidian-and-bronze O & K divider rails meeting the flipper pivots cleanly
    const drawLavaRail = (pts: readonly [number, number][]): void => {
      const [p0, p1, p2] = pts;
      const elbowX = p1[0] * 0.65 + p2[0] * 0.35;
      const elbowY = p1[1] * 0.65 + p2[1] * 0.35;
      const trace = (): void => {
        ctx.moveTo(p0[0], p0[1]);
        ctx.lineTo(p1[0], p1[1] - 16);
        ctx.quadraticCurveTo(p1[0], p1[1], elbowX, elbowY);
        ctx.lineTo(p2[0], p2[1]);
      };
      ctx.beginPath();
      trace();
      ctx.strokeStyle = '#120504';
      ctx.lineWidth = 8.4;
      ctx.stroke();
      ctx.strokeStyle = '#47201B';
      ctx.lineWidth = 5.0;
      ctx.stroke();
      ctx.strokeStyle = '#B86B2E';
      ctx.lineWidth = 1.9;
      ctx.stroke();
    };

    drawLavaRail([
      [40, 626],
      [40, 754],
      [96, 790],
    ]);
    drawLavaRail([
      [282, 626],
      [282, 754],
      [226, 790],
    ]);

    ctx.strokeStyle = t.outline;
    ctx.restore();
  }

  private drawMagmaSurgeFX(
    ctx: CanvasRenderingContext2D,
    engine: Table2Engine,
    now: number,
  ): void {
    const ms = engine.magmaSurge;
    if (ms.flashMs <= 0 && ms.sparks.length === 0) return;

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (ms.flashMs > 0) {
      const prog = Math.max(0, Math.min(1, ms.flashMs / 420));
      const mx = (ms.fromX + ms.toX) * 0.5;
      const my = 682 - Math.sin(prog * Math.PI) * 18;
      const flicker = Math.sin(now * 0.08) * 3.5;

      // 3-layer blazing thermal arc bridging slingshots across EMBLEM 02
      ctx.globalAlpha = prog * 0.92;
      ctx.strokeStyle = '#E6392E';
      ctx.lineWidth = 10 * prog + 2;
      ctx.beginPath();
      ctx.moveTo(ms.fromX, ms.fromY);
      ctx.quadraticCurveTo(mx, my + flicker, ms.toX, ms.toY);
      ctx.stroke();

      ctx.strokeStyle = '#FF9F1C';
      ctx.lineWidth = 5.5 * prog + 1;
      ctx.stroke();

      ctx.strokeStyle = '#FFF6B8';
      ctx.lineWidth = 2.4 * prog;
      ctx.stroke();

      // Rising upward thermal surge chevron launching out of center emblem
      const lift = (1 - prog) * 44;
      ctx.strokeStyle = '#FFF6B8';
      ctx.lineWidth = 2.8;
      for (const dy of [0, 12]) {
        ctx.beginPath();
        ctx.moveTo(145, 650 - lift + dy);
        ctx.lineTo(161, 634 - lift + dy);
        ctx.lineTo(177, 650 - lift + dy);
        ctx.stroke();
      }
    }

    if (ms.sparks.length > 0) {
      for (const sp of ms.sparks) {
        const a = Math.max(0, Math.min(1, sp.lifeMs / sp.maxLifeMs));
        ctx.globalAlpha = a;
        ctx.fillStyle = sp.color;
        ctx.fillRect(Math.round(sp.x - 1.5), Math.round(sp.y - 1.5), 3, 3);
      }
    }
    ctx.restore();
  }

  private drawTable2Mansion(ctx: CanvasRenderingContext2D, engine: Table2Engine, now: number): void {
    const m = engine.mansion;
    const flash = m.flashMs > 0;
    const unlocked = engine.rampCrestGate.open;
    const openPulse = unlocked && Math.floor(now / 180) % 2 === 0;
    ctx.save();
    ctx.translate(m.x, m.y);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Warm volcanic caldera glow framing the unified Lab Mart & CaveNode Cave cliff massif
    ctx.fillStyle = unlocked ? 'rgba(255, 224, 102, 0.22)' : 'rgba(255, 118, 42, 0.16)';
    ctx.beginPath();
    ctx.ellipse(8, 36, 48, 56, 0, 0, Math.PI * 2);
    ctx.fill();

    // Grounded drop shadow under the unified basalt cliff massif
    ctx.fillStyle = 'rgba(12, 3, 2, 0.58)';
    ctx.beginPath();
    ctx.ellipse(8, 106, 52, 16, 0, 0, Math.PI * 2);
    ctx.fill();

    // Grand unified volcanic obsidian cliff massif: Lab Mart summit -> left RampCrest face -> lower-right Boss Cave arch
    ctx.fillStyle = flash ? '#6A2E20' : '#2C1311';
    ctx.strokeStyle = '#120504';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-29, 14);
    ctx.quadraticCurveTo(-36, 44, -36, 86);
    ctx.quadraticCurveTo(-36, 114, -22, 122);
    ctx.quadraticCurveTo(-8, 116, 4, 104);
    ctx.quadraticCurveTo(18, 114, 38, 112);
    ctx.quadraticCurveTo(56, 108, 58, 88);
    ctx.quadraticCurveTo(58, 62, 42, 40);
    ctx.quadraticCurveTo(33, 25, 29, 14);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Layered obsidian crag shelves & rocky cliff facets across summit and lower-right shoulder
    ctx.fillStyle = '#47201B';
    ctx.beginPath();
    ctx.moveTo(-27, 16);
    ctx.lineTo(-12, 24);
    ctx.lineTo(-22, 68);
    ctx.lineTo(-32, 62);
    ctx.closePath();
    ctx.moveTo(27, 16);
    ctx.lineTo(10, 26);
    ctx.lineTo(14, 54);
    ctx.lineTo(36, 56);
    ctx.lineTo(44, 42);
    ctx.closePath();
    ctx.moveTo(6, 58);
    ctx.quadraticCurveTo(30, 50, 52, 66);
    ctx.quadraticCurveTo(40, 74, 24, 72);
    ctx.closePath();
    ctx.fill();

    // Cliff ledge rim & forged-bronze shelf trim highlights
    ctx.strokeStyle = '#B86B2E';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-26, 17);
    ctx.quadraticCurveTo(0, 21, 26, 17);
    ctx.moveTo(-29, 44);
    ctx.lineTo(-18, 48);
    ctx.moveTo(14, 34);
    ctx.quadraticCurveTo(31, 40, 40, 52);
    ctx.moveTo(4, 62);
    ctx.quadraticCurveTo(30, 54, 50, 68);
    ctx.stroke();

    // Glowing magma fissure veins running down from beneath Lab Mart toward the cave shoulder
    const veinAlpha = 0.48 + Math.sin(now * 0.005) * 0.2;
    ctx.strokeStyle = `rgba(255, 130, 42, ${veinAlpha})`;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-22, 24);
    ctx.lineTo(-25, 48);
    ctx.lineTo(-29, 76);
    ctx.moveTo(18, 22);
    ctx.lineTo(26, 38);
    ctx.lineTo(42, 56);
    ctx.stroke();

    // Stone chimney + drifting smoke puffs perched on the cliff roof
    ctx.fillStyle = '#3B1B17';
    ctx.strokeStyle = '#140605';
    ctx.lineWidth = 1.3;
    ctx.fillRect(11, -34, 7, 14);
    ctx.strokeRect(11, -34, 7, 14);
    for (let i = 0; i < 3; i++) {
      const phase = ((now * 0.0012 + i * 0.33) % 1);
      ctx.fillStyle = `rgba(220, 175, 155, ${0.42 * (1 - phase)})`;
      ctx.beginPath();
      ctx.arc(14.5 + Math.sin(phase * 4) * 2.5, -36 - phase * 12, 2.2 + phase * 2.6, 0, Math.PI * 2);
      ctx.fill();
    }

    // Obsidian stone cliffside Lab Mart building walls + forged-bronze pilasters
    ctx.fillStyle = flash ? '#FFF2B2' : '#3B1B18';
    ctx.strokeStyle = '#120504';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.roundRect(-24, -15, 48, 30, 3);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = flash ? '#FFFFFF' : '#B86B2E';
    ctx.fillRect(-22, -13, 3.2, 26);
    ctx.fillRect(-1.5, -13, 3, 18);
    ctx.fillRect(18.8, -13, 3.2, 26);

    // Forged-bronze & terracotta pitched roof
    ctx.fillStyle = flash ? '#FFE066' : '#73291E';
    ctx.beginPath();
    ctx.moveTo(-28, -13);
    ctx.lineTo(0, -31);
    ctx.lineTo(28, -13);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#E8A84C';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-20, -17);
    ctx.lineTo(20, -17);
    ctx.moveTo(-11, -23);
    ctx.lineTo(11, -23);
    ctx.stroke();

    // Glowing Lab Mart specimen windows
    const glow = Math.sin(now * 0.006) > 0;
    for (const wx of [-12, 12]) {
      ctx.fillStyle = '#120504';
      ctx.fillRect(wx - 5, -10, 10, 10);
      ctx.fillStyle = glow ? '#FFE066' : '#E8A84C';
      ctx.fillRect(wx - 4, -9, 8, 8);
      ctx.fillStyle = '#2C1311';
      ctx.fillRect(wx - 0.5, -9, 1, 8);
      ctx.fillRect(wx - 4, -5, 8, 1);
    }

    // Crisp forged-bronze marquee banner
    ctx.fillStyle = '#120504';
    ctx.fillRect(-25, 5, 50, 11);
    ctx.strokeStyle = unlocked ? (openPulse ? '#7CFFB2' : '#FFE066') : '#E8A84C';
    ctx.lineWidth = unlocked ? 1.4 : 1.1;
    ctx.strokeRect(-25, 5, 50, 11);
    drawPixelText(
      ctx,
      unlocked ? 'ARMORY ON' : 'ARMORY',
      0,
      7.5,
      unlocked ? (openPulse ? '#7CFFB2' : '#FFF6B8') : '#FFF6B8',
      0.9,
      'center',
    );
    ctx.restore();
  }

  private drawRampCrestCliffRampAndGate(
    ctx: CanvasRenderingContext2D,
    engine: Table2Engine,
    now: number,
  ): void {
    const eg = engine.rampCrestGate;
    const pts = engine.cliffMartRamp.path;
    const flash = engine.cliffMartRamp.flashMs > 0 || eg.unlockFlashMs > 0;
    const openFrac = eg.openProgress;
    const flowScroll = (now * 0.032) % 16;

    // 1. Carved basalt cliff ramp ascending from (84, 266) up to the Lab Mart stone threshold (below marquee)
    if (pts.length >= 2) {
      const topCutoffY = engine.mansion.y + 26;
      const visPts = pts.map((p) => (p.y < topCutoffY ? { x: p.x, y: topCutoffY } : p));
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(visPts[0].x, visPts[0].y);
      for (let i = 1; i < visPts.length; i++) ctx.lineTo(visPts[i].x, visPts[i].y);

      ctx.strokeStyle = '#140504';
      ctx.lineWidth = 20;
      ctx.stroke();
      ctx.strokeStyle = eg.open ? '#4A1D15' : '#31120E';
      ctx.lineWidth = 15.5;
      ctx.stroke();

      // Inner molten ember tread streak
      ctx.strokeStyle = flash ? '#FFF6B8' : eg.open ? '#FF7B25' : '#7A2E1E';
      ctx.lineWidth = eg.open ? 6.5 : 4.2;
      ctx.setLineDash([7, 7]);
      ctx.lineDashOffset = -flowScroll;
      ctx.stroke();
      ctx.setLineDash([]);

      // Twin bronze handrails along ramp edges
      for (const ox of [-7.5, 7.5]) {
        ctx.beginPath();
        ctx.moveTo(visPts[0].x + ox, visPts[0].y);
        for (let i = 1; i < visPts.length; i++) ctx.lineTo(visPts[i].x + ox, visPts[i].y);
        ctx.strokeStyle = eg.open ? '#FFE066' : '#B55B24';
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }
      ctx.restore();
    }

    // 2. Twin blazing flame pillars parting when RampCrest unlocks the Cliff Ramp
    if (openFrac > 0.05) {
      const flicker = Math.sin(now * 0.025) * 2.2;
      const pH = (12 + flicker * 0.6) * openFrac;
      ctx.save();
      for (const sx of [-13, 13]) {
        ctx.fillStyle = '#FF5722';
        ctx.beginPath();
        ctx.moveTo(eg.x + sx - 4, eg.y + 4);
        ctx.quadraticCurveTo(eg.x + sx, eg.y - pH - 4, eg.x + sx + 4, eg.y + 4);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#FFF6B8';
        ctx.beginPath();
        ctx.moveTo(eg.x + sx - 2, eg.y + 3);
        ctx.quadraticCurveTo(eg.x + sx, eg.y - pH * 0.55, eg.x + sx + 2, eg.y + 3);
        ctx.closePath();
        ctx.fill();
      }

      // Pulsing upward ramp chevrons when open
      const arrowPulse = 0.65 + Math.sin(now * 0.012) * 0.35;
      ctx.strokeStyle = `rgba(255, 242, 156, ${arrowPulse})`;
      ctx.lineWidth = 2.0;
      for (const dy of [-4, 4]) {
        ctx.beginPath();
        ctx.moveTo(eg.x - 5, eg.y + dy + 3);
        ctx.lineTo(eg.x, eg.y + dy - 3);
        ctx.lineTo(eg.x + 5, eg.y + dy + 3);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 3. RampCrest Guardian Crest sprite (stands at (76, 256) when locked; steps aside to (54, 250) when open)
    const rampCrestX = eg.x - openFrac * 22;
    const rampCrestY = eg.y - openFrac * 6;
    const bounceP = eg.bounceMs > 0 ? Math.sin((eg.bounceMs / 320) * Math.PI) : 0;
    const breathe = Math.sin(now * 0.005) * 0.8;
    const sx = 1 + bounceP * 0.16;
    const sy = 1 - bounceP * 0.14;

    ctx.save();
    ctx.translate(rampCrestX, rampCrestY + breathe);
    ctx.scale(sx, sy);

    // Forged-bronze sanctuary gate medallion behind RampCrest
    ctx.fillStyle = '#120504';
    ctx.beginPath();
    ctx.arc(0, 0, 16.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = eg.open ? '#FFE066' : '#B86B2E';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, 0, 14.8, 0, Math.PI * 2);
    ctx.stroke();

    // Warm core guardian aura
    ctx.fillStyle = eg.open ? 'rgba(255, 224, 102, 0.24)' : 'rgba(255, 107, 43, 0.18)';
    ctx.beginPath();
    ctx.arc(0, 0, 18, 0, Math.PI * 2);
    ctx.fill();

    const rampCrestFrame: 0 | 1 | 2 | 3 =
      eg.unlockFlashMs > 0 || eg.bounceMs > 0
        ? 2
        : eg.open
          ? 3
          : resolveTable2FrameIndex(now, 0, 1000, 5);
    drawTable2SpriteFrame(ctx, 'rampCrest', rampCrestFrame, 0, 0, 1.02);

    // 3 Berry progress pips tucked cleanly above RampCrest's crown while gate is locked
    if (!eg.open) {
      const pipColors = ['#FF4D4D', '#62E0D0', '#FFA336'];
      for (let i = 0; i < eg.berriesRequired; i++) {
        const px = (i - 1) * 9;
        const py = -18;
        const lit = i < eg.berriesCollected;
        ctx.fillStyle = '#120504';
        ctx.beginPath();
        ctx.arc(px, py, 3.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = lit ? pipColors[i] : '#47201B';
        ctx.beginPath();
        ctx.arc(px, py, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();

    // 4. RampCrest gate ember sparks
    if (eg.sparks.length > 0) {
      ctx.save();
      for (const sp of eg.sparks) {
        const a = Math.max(0, Math.min(1, sp.lifeMs / sp.maxLifeMs));
        ctx.globalAlpha = a;
        ctx.fillStyle = sp.color;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, 1.5 + a, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  private drawActiveFireBerry(
    ctx: CanvasRenderingContext2D,
    engine: Table2Engine,
    _now: number,
  ): void {
    const berry = engine.rampCrestGate.activeBerry;
    if (!berry) return;

    const popProgress = 1 - Math.min(1, berry.spawnAnimMs / 260);
    const scale = popProgress < 1 ? 0.35 + popProgress * 0.78 - Math.sin(popProgress * Math.PI) * 0.13 : 1;
    const bobY = Math.sin(berry.bobPhase) * 2.2;
    const pulse = 0.5 + 0.5 * Math.sin(berry.bobPhase * 1.8);

    ctx.save();
    ctx.translate(Math.round(berry.x), Math.round(berry.y + bobY));
    ctx.scale(scale, scale);

    // Glowing Fire Berry pickup ring
    ctx.strokeStyle =
      berry.kind === 'cheri' ? '#FF5E7E' : berry.kind === 'rawst' ? '#62E8D8' : '#FFA938';
    ctx.globalAlpha = 0.5 + pulse * 0.4;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 1, 12 + pulse * 2.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;

    if (berry.kind === 'cheri') {
      // Twin crimson Cheri Berries with curved stems
      ctx.strokeStyle = '#3DA64C';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-3.5, 0);
      ctx.quadraticCurveTo(0, -8, 1, -9);
      ctx.moveTo(4, 1);
      ctx.quadraticCurveTo(2, -7, 1, -9);
      ctx.stroke();

      for (const [cx, cy] of [
        [-3.6, 2.6],
        [3.6, 3.2],
      ] as const) {
        ctx.fillStyle = '#5E0E14';
        ctx.beginPath();
        ctx.arc(cx, cy, 5.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#E82C3C';
        ctx.beginPath();
        ctx.arc(cx, cy, 4.1, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FF9EA8';
        ctx.beginPath();
        ctx.arc(cx - 1.3, cy - 1.3, 1.4, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (berry.kind === 'rawst') {
      // Cool mint-teal Rawst Berry (cures burns!)
      ctx.fillStyle = '#154F52';
      ctx.beginPath();
      ctx.arc(0, 2, 8.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#47C9BA';
      ctx.beginPath();
      ctx.arc(0, 2, 6.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#B8FFF5';
      ctx.beginPath();
      ctx.arc(-2.2, -0.4, 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#2CA358';
      ctx.beginPath();
      ctx.ellipse(-3, -6.5, 3.4, 1.8, -0.4, 0, Math.PI * 2);
      ctx.ellipse(3, -6.5, 3.4, 1.8, 0.4, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Spicy fiery-orange Tamato Berry
      ctx.fillStyle = '#6B180B';
      ctx.beginPath();
      ctx.ellipse(0, 2.5, 8.0, 6.8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#F2542D';
      ctx.beginPath();
      ctx.ellipse(0, 2.5, 6.6, 5.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFE066';
      ctx.beginPath();
      ctx.arc(-2.4, 0.5, 2.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#48C262';
      ctx.beginPath();
      ctx.moveTo(-5, -3);
      ctx.lineTo(0, -8);
      ctx.lineTo(5, -3);
      ctx.lineTo(0, -1);
      ctx.closePath();
      ctx.fill();
    }

    // Twinkling pixel sparkle
    const sparkX = 9;
    const sparkY = -7 + Math.sin(berry.bobPhase * 2.2) * 1.5;
    ctx.fillStyle = PALETTE.WHITE;
    ctx.globalAlpha = 0.55 + pulse * 0.45;
    ctx.fillRect(sparkX - 1, sparkY - 3, 2, 6);
    ctx.fillRect(sparkX - 3, sparkY - 1, 6, 2);
    ctx.restore();
  }

  private drawCaveNodeLavaCave(
    ctx: CanvasRenderingContext2D,
    engine: Table2Engine,
    state: GameState,
    now: number,
  ): void {
    const c = engine.lavaCave;
    const isCatchPaused = engine.fireCatch.phase !== 'IDLE' || state.upgradeModeActive;
    const isSealed = c.rockHits < c.rockHitsRequired;
    const flash = c.flashMs > 0;
    const rockFlash = c.rockCrackFlashMs > 0;
    const stage = c.stage;
    const isSwallow = stage === 'swallow';
    const isCharge = stage === 'charge';
    const isKickout = stage === 'kickout';
    const chargeProg = isCharge ? Math.min(1, c.stageElapsedMs / 260) : 0;
    const kickProg = isKickout ? Math.max(0, 1 - c.stageElapsedMs / 340) : 0;
    const rockJitter =
      c.rockShakeMs > 0
        ? Math.sin(c.rockShakeMs * 0.22) * (c.rockShakeMs / 240) * 2.2
        : 0;

    ctx.save();
    ctx.translate(c.x, c.y);
    if (isCatchPaused) {
      ctx.globalAlpha = 0.65;
    }
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Warm outer flame glow during charge / kickout or rock shatter blast
    if (!isCatchPaused && (isCharge || isKickout || isSwallow || c.rockBreakAnimMs > 0)) {
      const breakGlow = c.rockBreakAnimMs > 0 ? Math.min(1, c.rockBreakAnimMs / 520) * 0.72 : 0;
      const glowAlpha = Math.max(
        breakGlow,
        isKickout ? kickProg * 0.65 : isCharge ? 0.35 + chargeProg * 0.4 : 0.25,
      );
      const caveGlow = ctx.createRadialGradient(0, 4, 4, 0, 6, 44);
      caveGlow.addColorStop(0, `rgba(255, 240, 140, ${glowAlpha})`);
      caveGlow.addColorStop(0.55, `rgba(255, 86, 30, ${glowAlpha * 0.65})`);
      caveGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = caveGlow;
      ctx.beginPath();
      ctx.arc(0, 6, 44, 0, Math.PI * 2);
      ctx.fill();
    }

    // Obsidian-and-bronze cavern arch recessed directly into the Lab Mart cliff massif
    ctx.fillStyle = '#2C1311';
    ctx.strokeStyle = '#120504';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-24, 15);
    ctx.quadraticCurveTo(-25, -4, -15, -18);
    ctx.quadraticCurveTo(0, -24, 15, -18);
    ctx.quadraticCurveTo(25, -4, 24, 15);
    ctx.quadraticCurveTo(18, 21, 0, 21);
    ctx.quadraticCurveTo(-18, 21, -24, 15);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Forged-bronze reinforced stone overhang brow & corner rivets
    ctx.strokeStyle = isCharge || isKickout ? '#FFE066' : '#B86B2E';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.arc(0, 2, 20.5, Math.PI * 1.04, Math.PI * 1.96);
    ctx.stroke();
    for (const [rx, ry] of [
      [-18, -6],
      [0, -18],
      [18, -6],
    ] as const) {
      ctx.fillStyle = '#120504';
      ctx.beginPath();
      ctx.arc(rx, ry, 2.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#E8A84C';
      ctx.beginPath();
      ctx.arc(rx, ry, 1.1, 0, Math.PI * 2);
      ctx.fill();
    }

    // Dark magma cavern mouth + molten lava pool
    ctx.fillStyle = flash && !isCharge && !isSealed ? '#FFF2B2' : isCharge ? '#3A0E07' : '#120403';
    ctx.beginPath();
    ctx.arc(0, 4, 16, 0, Math.PI * 2);
    ctx.fill();

    if (isSealed) {
      // === 3-HIT CRACKED VOLCANIC BOULDER SEAL ===
      ctx.save();
      ctx.translate(rockJitter, Math.abs(rockJitter) * 0.35);

      // Craggy dark basalt boulder wedged in cavern mouth
      ctx.fillStyle = rockFlash ? '#9E462C' : '#3E1812';
      ctx.strokeStyle = '#140504';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(-16, 13);
      ctx.quadraticCurveTo(-18, 1, -13, -8);
      ctx.quadraticCurveTo(-4, -14, 4, -12);
      ctx.quadraticCurveTo(15, -10, 17, 1);
      ctx.quadraticCurveTo(17, 12, 11, 16);
      ctx.quadraticCurveTo(0, 18, -11, 16);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Facet highlight on upper-left boulder ridge
      ctx.fillStyle = rockFlash ? '#FFF0B8' : '#6A2A1E';
      ctx.beginPath();
      ctx.moveTo(-12, -4);
      ctx.quadraticCurveTo(-4, -11, 6, -9);
      ctx.quadraticCurveTo(2, -3, -8, 1);
      ctx.closePath();
      ctx.fill();

      // Escalating glowing magma cracks inside boulder (1/3 -> 2/3)
      if (c.rockHits >= 1) {
        const crackPulse = 0.72 + Math.sin(now * 0.012) * 0.28;
        ctx.strokeStyle = c.rockHits >= 2 ? '#FF5E24' : '#E06428';
        ctx.lineWidth = c.rockHits >= 2 ? 3.2 : 1.8;
        ctx.beginPath();
        ctx.moveTo(-2, -10);
        ctx.lineTo(2, -2);
        ctx.lineTo(-4, 4);
        ctx.lineTo(1, 13);
        if (c.rockHits >= 2) {
          ctx.moveTo(2, -2);
          ctx.lineTo(11, 2);
          ctx.moveTo(-4, 4);
          ctx.lineTo(-12, 7);
        }
        ctx.stroke();

        ctx.strokeStyle = c.rockHits >= 2 ? `rgba(255, 246, 184, ${crackPulse})` : '#FFE066';
        ctx.lineWidth = c.rockHits >= 2 ? 1.5 : 0.9;
        ctx.stroke();

        // At 2/3 cracks, Table2Boss's glowing fiery eyes peek through the fissure!
        if (c.rockHits >= 2) {
          ctx.fillStyle = '#FFF6B8';
          ctx.fillRect(-5.5, 0, 3.2, 2.2);
          ctx.fillRect(2.5, 0, 3.2, 2.2);
        }
      }
      ctx.restore();
    } else {
      // === OPEN BOSS2CORE CAVE MOUTH ===
      // Charge-up pulsing rings inside cavern mouth
      if (isCharge || isSwallow) {
        const rPulse = isCharge ? 14 - chargeProg * 7 : 12;
        ctx.strokeStyle = isCharge ? '#FFE066' : '#FF7B25';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(0, 4, Math.max(3, rPulse), 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.fillStyle = isCharge || isKickout ? 'rgba(255, 196, 72, 0.92)' : 'rgba(255, 115, 45, 0.72)';
      ctx.beginPath();
      ctx.ellipse(0, 14, isCharge ? 16 : 14, 4.4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFF6B8';
      ctx.beginPath();
      ctx.ellipse(0, 14, isCharge ? 10 : 8, 2.0, 0, 0, Math.PI * 2);
      ctx.fill();

      // CaveNode/Table2Boss pixel-art sprite inside cavern mouth
      const bob = isCharge
        ? Math.sin(now * 0.08) * 1.1
        : isKickout
          ? 0
          : Math.sin(now * 0.005) * 1.1;
      const caveNodeShiftY = isCharge ? 2.5 * chargeProg : isKickout ? 4.8 * kickProg : 0;
      const caveNodeShiftX = isKickout ? 2.8 * kickProg : 0;
      const caveNodeScale = (isCharge ? 1 + chargeProg * 0.1 : isKickout ? 1 + kickProg * 0.16 : 1) * 1.04;
      const bossReady = c.caveNodeSpawns >= 2;
      const caveNodeFrame: 0 | 1 | 2 | 3 =
        isCharge || flash || (bossReady && Math.floor(now / 260) % 2 === 0)
          ? 2
          : isKickout
            ? 3
            : resolveTable2FrameIndex(now, 0, 920, 7);

      ctx.save();
      ctx.translate(caveNodeShiftX, caveNodeShiftY + bob);
      drawTable2SpriteFrame(ctx, 'caveNode', caveNodeFrame, 0, 2, caveNodeScale);
      ctx.restore();
    }

    // Subtle ember-barrier bars across mouth when paused during Capture Mode
    if (isCatchPaused) {
      ctx.strokeStyle = 'rgba(255, 224, 102, 0.7)';
      ctx.lineWidth = 1.6;
      for (const bx of [-7, 0, 7]) {
        ctx.beginPath();
        ctx.moveTo(bx, -9);
        ctx.lineTo(bx, 15);
        ctx.stroke();
      }
    }

    // Expanding shatter shockwave ring when boulder breaks on hit 3
    if (c.rockBreakAnimMs > 0) {
      const frac = 1 - c.rockBreakAnimMs / 520;
      ctx.save();
      ctx.globalAlpha = (1 - frac) * 0.9;
      ctx.strokeStyle = '#FFF29C';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(0, 4, 14 + frac * 26, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 3-Layer Directional Flamethrower Blast Cone on Kickout!
    if (isKickout && kickProg > 0.02) {
      const blastAngle = Math.atan2(c.kickVy, c.kickVx);
      const coneLen = 28 + kickProg * 44;
      const coneW = 8 + kickProg * 11;
      const flicker = Math.sin(now * 0.08) * 2.4;

      ctx.save();
      ctx.translate(6, 12);
      ctx.rotate(blastAngle);

      // Expanding heat shockwave ring racing forward
      const ringDist = (1 - kickProg) * 34 + 6;
      const ringR = 5 + (1 - kickProg) * 14;
      ctx.save();
      ctx.globalAlpha = kickProg * 0.85;
      ctx.strokeStyle = '#FFF29C';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.ellipse(ringDist, 0, ringR * 0.45, ringR, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // Layer 1: Outer crimson flame blast
      ctx.fillStyle = `rgba(230, 57, 46, ${kickProg * 0.9})`;
      ctx.beginPath();
      ctx.moveTo(0, -coneW * 0.42);
      ctx.quadraticCurveTo(coneLen * 0.55, -coneW * 1.1, coneLen, flicker);
      ctx.quadraticCurveTo(coneLen * 0.55, coneW * 1.1, 0, coneW * 0.42);
      ctx.closePath();
      ctx.fill();

      // Layer 2: Mid bright orange jet
      ctx.fillStyle = `rgba(255, 159, 28, ${kickProg * 0.95})`;
      ctx.beginPath();
      ctx.moveTo(0, -coneW * 0.28);
      ctx.quadraticCurveTo(coneLen * 0.48, -coneW * 0.72, coneLen * 0.82, flicker * 0.6);
      ctx.quadraticCurveTo(coneLen * 0.48, coneW * 0.72, 0, coneW * 0.28);
      ctx.closePath();
      ctx.fill();

      // Layer 3: Incandescent white-gold core
      ctx.fillStyle = `rgba(255, 248, 200, ${kickProg})`;
      ctx.beginPath();
      ctx.moveTo(0, -coneW * 0.14);
      ctx.quadraticCurveTo(coneLen * 0.34, -coneW * 0.32, coneLen * 0.54, 0);
      ctx.quadraticCurveTo(coneLen * 0.34, coneW * 0.32, 0, coneW * 0.14);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // 3 Pips below cave: Boulder Crack Pips (sealed) or CaveNode Boss Pips (open)
    const pipY = 26;
    ctx.fillStyle = 'rgba(18, 5, 4, 0.85)';
    ctx.beginPath();
    ctx.roundRect(-22, pipY - 6, 44, 12, 4);
    ctx.fill();
    ctx.strokeStyle = isSealed ? '#B8622A' : '#9E4524';
    ctx.lineWidth = 1;
    ctx.stroke();

    if (isSealed) {
      const rockCount = Math.max(0, Math.min(3, c.rockHits));
      for (let i = 0; i < 3; i++) {
        const gx = (i - 1) * 12;
        const broken = i < rockCount;
        ctx.fillStyle = '#140504';
        ctx.beginPath();
        ctx.arc(gx, pipY, 4.1, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = broken ? '#FFE066' : '#6A3224';
        ctx.beginPath();
        ctx.arc(gx, pipY, 2.8, 0, Math.PI * 2);
        ctx.fill();
        if (broken) {
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(gx - 0.8, pipY - 1.2, 1.6, 1.4);
        }
      }
      drawPixelText(
        ctx,
        isCatchPaused ? 'PAUSED' : rockCount >= 2 ? 'CRACK 2/3' : `ROCK ${rockCount}/3`,
        0,
        36,
        isCatchPaused ? '#B89A82' : rockCount >= 2 ? '#FFF29C' : '#FFB84D',
        1,
        'center',
        PALETTE.BLACK,
      );
    } else {
      const bossCount = Math.max(0, Math.min(3, c.caveNodeSpawns));
      const isBossNext = bossCount >= 2;
      const beaconPulse = 0.55 + Math.sin(now * 0.013) * 0.45;

      for (let i = 0; i < 3; i++) {
        const gx = (i - 1) * 12;
        const isLit = i < bossCount;
        const isNextBeacon = isBossNext && i === 2;

        if (!isCatchPaused && (isLit || isNextBeacon)) {
          ctx.save();
          ctx.globalAlpha = isNextBeacon ? 0.72 * beaconPulse : 0.48;
          ctx.fillStyle = isNextBeacon ? '#FFE066' : '#FF4500';
          ctx.beginPath();
          ctx.arc(gx, pipY, isNextBeacon ? 6.5 + beaconPulse * 1.8 : 5.6, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }

        ctx.fillStyle = '#140504';
        ctx.beginPath();
        ctx.moveTo(gx, pipY - 4.8);
        ctx.lineTo(gx + 4.4, pipY);
        ctx.lineTo(gx, pipY + 4.8);
        ctx.lineTo(gx - 4.4, pipY);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = isLit
          ? '#FF4D2E'
          : isNextBeacon
            ? beaconPulse > 0.62
              ? '#FFF29C'
              : '#FF6B35'
            : '#5E241A';
        ctx.beginPath();
        ctx.moveTo(gx, pipY - 3.4);
        ctx.lineTo(gx + 3.1, pipY);
        ctx.lineTo(gx, pipY + 3.4);
        ctx.lineTo(gx - 3.1, pipY);
        ctx.closePath();
        ctx.fill();

        if (isLit || isNextBeacon) {
          ctx.fillStyle = isNextBeacon && beaconPulse > 0.7 ? '#FFFFFF' : '#FFE89C';
          ctx.fillRect(gx - 1, pipY - 1.5, 2, 1.8);
        }
      }

      drawPixelText(
        ctx,
        isCatchPaused ? 'PAUSED' : isBossNext ? 'BOSS NEXT' : 'BOSS2CORE',
        0,
        36,
        isCatchPaused ? '#B89A82' : isBossNext ? (beaconPulse > 0.6 ? '#FFF29C' : '#FF8C3B') : '#FFD28A',
        1,
        'center',
        PALETTE.BLACK,
      );
    }
    ctx.restore();

    // World-space tumbling volcanic basalt shards when boulder shatters
    if (c.rockShards.length > 0) {
      ctx.save();
      for (const sh of c.rockShards) {
        const a = Math.max(0, Math.min(1, sh.lifeMs / sh.maxLifeMs));
        ctx.save();
        ctx.globalAlpha = a;
        ctx.translate(sh.x, sh.y);
        ctx.rotate(sh.rot);
        ctx.fillStyle = sh.color;
        ctx.strokeStyle = '#140504';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(-sh.size * 0.55, -sh.size * 0.4);
        ctx.lineTo(sh.size * 0.5, -sh.size * 0.5);
        ctx.lineTo(sh.size * 0.6, sh.size * 0.4);
        ctx.lineTo(-sh.size * 0.35, sh.size * 0.5);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
    }

    // World-space ember kickout sparks from CaveNode Cave
    if (c.sparks.length > 0) {
      ctx.save();
      for (const sp of c.sparks) {
        const a = Math.max(0, Math.min(1, sp.lifeMs / sp.maxLifeMs));
        ctx.globalAlpha = a;
        ctx.fillStyle = sp.color;
        ctx.fillRect(Math.round(sp.x - sp.size * 0.5), Math.round(sp.y - sp.size * 0.5), sp.size, sp.size);
      }
      ctx.restore();
    }
  }

  private drawDropNodeDropBank(
    ctx: CanvasRenderingContext2D,
    engine: Table2Engine,
    state: GameState,
    now: number,
  ): void {
    const vd = engine.dropNodeDen;
    const frenzyActive = engine.guardianNodeFrenzy.phase !== 'idle';
    // Sculpted -9 deg outward-slanted volcanic basalt burrow den with glowing magma fissures, amber crystals & Top Chimney Vent
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Subtle warm volcanic hearth floor glow spilling out from the DropNode Burrow Den
    const hearthGrad = ctx.createRadialGradient(30, 410, 8, 38, 410, 56);
    hearthGrad.addColorStop(0, frenzyActive ? 'rgba(255, 224, 102, 0.28)' : 'rgba(255, 118, 42, 0.22)');
    hearthGrad.addColorStop(1, 'rgba(255, 90, 24, 0)');
    ctx.fillStyle = hearthGrad;
    ctx.beginPath();
    ctx.ellipse(38, 410, 38, 72, 0, 0, Math.PI * 2);
    ctx.fill();

    // Sculpted basalt rock den housing (backstop -> rounded pocket lips -> outward-sloping bottom wedge)
    ctx.fillStyle = '#2B100C';
    ctx.strokeStyle = '#140504';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(13, 336);
    ctx.quadraticCurveTo(32, 340, 42, 353);
    ctx.quadraticCurveTo(39, 372, 35, 390);
    ctx.quadraticCurveTo(33, 412, 30, 432);
    ctx.quadraticCurveTo(28, 458, 32, 479);
    ctx.lineTo(13, 496);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Inner layered volcanic rock strata facet
    ctx.fillStyle = '#4A1B14';
    ctx.beginPath();
    ctx.moveTo(15, 340);
    ctx.lineTo(39, 354);
    ctx.lineTo(29, 475);
    ctx.lineTo(15, 484);
    ctx.closePath();
    ctx.fill();

    // Glowing magma vein cracks running through the basalt outcrop
    const magmaPulse = 0.65 + Math.sin(now * 0.005) * 0.25;
    ctx.save();
    ctx.globalAlpha = frenzyActive ? 0.95 : magmaPulse;
    ctx.strokeStyle = frenzyActive ? '#FFE066' : '#FF7B25';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(16, 350);
    ctx.lineTo(26, 368);
    ctx.lineTo(20, 390);
    ctx.lineTo(25, 412);
    ctx.lineTo(18, 442);
    ctx.lineTo(22, 474);
    ctx.stroke();
    ctx.restore();

    // Glowing amber crystal clusters jutting from rock shoulders between burrows
    for (const [cx, cy, ang, sc] of [
      [21, 390, -0.45, 0.85],
      [18, 432, -0.35, 0.8],
      [18, 482, 0.5, 0.9],
    ] as const) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(ang);
      ctx.scale(sc, sc);
      ctx.fillStyle = frenzyActive ? '#FFF6B8' : '#FF9F1C';
      ctx.strokeStyle = '#140504';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(-3, 2);
      ctx.lineTo(0, -6.5);
      ctx.lineTo(3.5, 1.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FFE89C';
      ctx.fillRect(-0.8, -3.5, 1.4, 3.2);
      ctx.restore();
    }

    // Helper drawing the crisp DropNode / Variant DropNode pixel-art sprite peeking out of a burrow or chimney
    const drawBurrowDropNode = (variant: boolean, flash: boolean, isPushing: boolean, prog: number): void => {
      const shiftX = -10 + prog * 23 + (isPushing ? 2.5 : 0);
      const bobY = isPushing ? 0 : Math.sin(now * 0.006 + prog * 4) * 0.8 * prog;
      const dropNodeId: Table2SpriteId = variant ? 'dropTargetVariant' : 'dropTarget';
      const dropNodeFrame: 0 | 1 | 2 | 3 = flash || isPushing ? 2 : resolveTable2FrameIndex(now, 0, 960, variant ? 11 : 4);
      drawTable2SpriteFrame(ctx, dropNodeId, dropNodeFrame, shiftX, bobY, 0.96);
    };

    // 2. Three dark recessed basalt burrow mouths + animated DropNode poking out / hiding / shoving ball out
    for (const dt of engine.dropTargets) {
      const holeX = dt.holeX;
      const holeY = dt.holeY;
      const isActiveBurrow = vd.holeIndex === dt.id && vd.phase !== 'IDLE';
      const isSideActive = isActiveBurrow && (vd.exitMode === 'side' || vd.phase === 'SWALLOWING');
      const isPushingSide = isActiveBurrow && vd.exitMode === 'side' && vd.phase === 'DROPNODE_PUSH';
      const p = isActiveBurrow
        ? vd.exitMode === 'side'
          ? Math.min(1.08, vd.pushProgress * 1.08)
          : 0
        : dt.arcProgress;
      const hitFlash = dt.flashMs > 0 || (isSideActive && vd.flashMs > 0);

      ctx.save();
      ctx.translate(holeX, holeY);
      ctx.rotate(dt.angleRad);

      // Outer basalt burrow rim bevel
      ctx.fillStyle = '#1E0A07';
      ctx.beginPath();
      ctx.ellipse(0, 0, 8.6, 14.0, 0, 0, Math.PI * 2);
      ctx.fill();

      // Subtle pulsing ember rim highlight when burrow is empty & enterable
      if (dt.isDown && !frenzyActive && !state.upgradeModeActive) {
        const pulse = 0.34 + 0.2 * Math.sin(now * 0.006 + dt.id * 1.4);
        ctx.strokeStyle = dt.isVariant ? '#FFE066' : '#FF7B25';
        ctx.globalAlpha = pulse;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.ellipse(0.5, 0, 8.0, 13.4, 0, -Math.PI * 0.55, Math.PI * 0.55);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }

      // Deep dark burrow interior
      ctx.fillStyle = '#0D0302';
      ctx.beginPath();
      ctx.ellipse(-0.5, 0, 7.4, 12.4, 0, 0, Math.PI * 2);
      ctx.fill();

      // Deeper shadow back wall
      ctx.fillStyle = '#050101';
      ctx.beginPath();
      ctx.ellipse(-1.8, 0, 4.8, 9.6, 0, 0, Math.PI * 2);
      ctx.fill();

      // Clip DropNode & swallowed Pinball so they physically slide inside the basalt burrow behind the left rim
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(-4.5, -18);
      ctx.lineTo(36, -18);
      ctx.lineTo(36, 18);
      ctx.lineTo(-4.5, 18);
      ctx.arc(-0.5, 0, 12.4, Math.PI * 0.58, -Math.PI * 0.58, false);
      ctx.closePath();
      ctx.clip();

      if (p > 0.03) {
        drawBurrowDropNode(dt.isVariant, hitFlash, isPushingSide, p);
      } else {
        // Subtle tiny rising ember inside the dark burrow while DropNode hides inside
        const ePhase = (now * 0.002 + dt.id * 0.37) % 1;
        ctx.fillStyle = dt.isVariant ? '#FFE066' : '#FF7B25';
        ctx.globalAlpha = (1 - ePhase) * 0.72;
        ctx.beginPath();
        ctx.arc(1, 5 - ePhase * 11, 1.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      }

      if (isSideActive && vd.ballInHole && vd.ballBody) {
        const ballScale = Math.max(0.72, 1 - vd.ballDepth * 0.28);
        const bx = vd.ballBody.position.x;
        const by = vd.ballBody.position.y;
        const bInst = engine.balls.find((b) => b.body === vd.ballBody);
        ctx.save();
        ctx.rotate(-dt.angleRad);
        ctx.translate(-holeX, -holeY);
        ctx.translate(bx, by);
        ctx.scale(ballScale, ballScale);
        ctx.translate(-bx, -by);
        drawPinball(ctx, {
          x: bx,
          y: by,
          vx: vd.ballBody.velocity.x,
          vy: vd.ballBody.velocity.y,
          ballRoll: bInst?.roll ?? engine.ballRoll,
          theme: state.getBallColorTheme(),
          elevatedOnRamp: false,
        });
        if (vd.ballDepth > 0.1) {
          ctx.fillStyle = '#0D0302';
          ctx.globalAlpha = Math.min(0.62, vd.ballDepth * 0.62);
          ctx.beginPath();
          ctx.arc(bx, by, 9, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = 1;
        }
        ctx.restore();
      }

      ctx.restore(); // end burrow clip

      // Front left basalt rim overlapping the left half of the burrow for 3D depth
      ctx.strokeStyle = frenzyActive ? '#D99B38' : '#7A3020';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.ellipse(-0.5, 0, 8.0, 13.2, 0, Math.PI * 0.56, Math.PI * 1.44);
      ctx.stroke();

      ctx.strokeStyle = '#140504';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.ellipse(-0.5, 0, 7.4, 12.4, 0, Math.PI * 0.52, Math.PI * 1.48);
      ctx.stroke();

      ctx.restore();
    }

    // 3. Top Flame Chimney Vent on DropNode Den (40% top exit launching straight up into HeatNode Skyway!)
    const topX = vd.topHoleX;
    const topY = vd.topHoleY;
    const topTilt = 0.08;
    const isTopSpoutActive =
      vd.exitMode === 'top' && (vd.phase === 'DROPNODE_PUSH' || vd.phase === 'DROPNODE_RETREAT');
    const activeTopTarget = vd.holeIndex >= 0 ? engine.dropTargets[vd.holeIndex] : undefined;

    ctx.save();
    ctx.translate(topX, topY);
    ctx.rotate(topTilt);

    ctx.fillStyle = '#1E0A07';
    ctx.beginPath();
    ctx.ellipse(0, 0, 11.5, 6.2, 0, 0, Math.PI * 2);
    ctx.fill();

    if (isTopSpoutActive || (vd.exitMode === 'top' && vd.phase === 'SWALLOWING')) {
      const pulse = 0.5 + 0.4 * Math.sin(now * 0.025);
      ctx.strokeStyle = activeTopTarget?.isVariant ? '#FFE066' : '#FF7B25';
      ctx.globalAlpha = pulse;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.ellipse(0, 0, 11.0, 5.8, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    ctx.fillStyle = '#0D0302';
    ctx.beginPath();
    ctx.ellipse(0, 0.5, 9.5, 4.8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#050101';
    ctx.beginPath();
    ctx.ellipse(0, 1.4, 6.5, 3.2, 0, 0, Math.PI * 2);
    ctx.fill();

    if (isTopSpoutActive) {
      const topP = Math.min(1.08, vd.pushProgress * 1.08);
      const isPushingTop = vd.phase === 'DROPNODE_PUSH';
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
        ctx.rotate(-Math.PI * 0.5);
        drawBurrowDropNode(Boolean(activeTopTarget?.isVariant), vd.flashMs > 0, isPushingTop, topP);
        ctx.restore();
      }

      if (vd.ballInHole && vd.ballBody) {
        const ballScale = Math.max(0.72, 1 - vd.ballDepth * 0.28);
        const bx = vd.ballBody.position.x;
        const by = vd.ballBody.position.y;
        const bInst = engine.balls.find((b) => b.body === vd.ballBody);
        ctx.save();
        ctx.rotate(-topTilt);
        ctx.translate(-topX, -topY);
        ctx.translate(bx, by);
        ctx.scale(ballScale, ballScale);
        ctx.translate(-bx, -by);
        drawPinball(ctx, {
          x: bx,
          y: by,
          vx: vd.ballBody.velocity.x,
          vy: vd.ballBody.velocity.y,
          ballRoll: bInst?.roll ?? engine.ballRoll,
          theme: state.getBallColorTheme(),
          elevatedOnRamp: false,
        });
        if (vd.ballDepth > 0.1) {
          ctx.fillStyle = '#0D0302';
          ctx.globalAlpha = Math.min(0.52, vd.ballDepth * 0.52);
          ctx.beginPath();
          ctx.arc(bx, by, 9, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = 1;
        }
        ctx.restore();
      }
      ctx.restore(); // end top chimney clip
    } else {
      const ePhase = (now * 0.0018 + 0.5) % 1;
      ctx.fillStyle = '#FF7B25';
      ctx.globalAlpha = (1 - ePhase) * 0.58;
      ctx.beginPath();
      ctx.arc(0, 1 - ePhase * 9, 1.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    ctx.strokeStyle = '#7A3020';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.ellipse(0, 0.5, 10.2, 5.2, 0, Math.PI * 0.08, Math.PI * 0.92);
    ctx.stroke();

    ctx.strokeStyle = '#140504';
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.ellipse(0, 0.5, 9.5, 4.8, 0, Math.PI * 0.06, Math.PI * 0.94);
    ctx.stroke();
    ctx.restore();

    // World-space ember burst sparks when DropNode burrows swallow or push out a ball
    if (vd.sparks.length > 0) {
      ctx.save();
      for (const sp of vd.sparks) {
        const a = Math.max(0, Math.min(1, sp.lifeMs / sp.maxLifeMs));
        ctx.globalAlpha = a;
        ctx.fillStyle = sp.color;
        ctx.fillRect(Math.round(sp.x - 1.5), Math.round(sp.y - 1.5), 3, 3);
      }
      ctx.restore();
    }

    if (!frenzyActive) {
      drawPixelText(ctx, '3X DROPNODE', 58, 494, '#FFE066', 1, 'center', PALETTE.BLACK);
    }
    ctx.restore();
  }

  private drawGuardianNodeGuardian(
    ctx: CanvasRenderingContext2D,
    engine: Table2Engine,
    now: number,
  ): void {
    const nf = engine.guardianNodeFrenzy;
    if (nf.phase === 'idle') return;

    const recFrac = nf.recoilMs > 0 ? Math.sin((nf.recoilMs / 200) * Math.PI) : 0;
    const cx = nf.x + nf.recoilX * recFrac;
    const cy = nf.y + nf.recoilY * recFrac;
    const isFlash = nf.flashMs > 0;

    ctx.save();

    if (nf.phase === 'emerge') {
      const t = Math.min(1, nf.phagliderAapsedMs / nf.emergeDurationMs);
      // Phase 1 (0..45%): 3 converging amber flame ribbons from the 3 slanted DropNode slots
      if (t < 0.55) {
        const ribP = Math.min(1, t / 0.45);
        ctx.save();
        ctx.lineCap = 'round';
        for (const [sx, sy] of [
          [50, 368],
          [45, 410],
          [40, 452],
        ] as const) {
          const tipX = sx + (cx - sx) * ribP;
          const tipY = sy + (cy - sy) * ribP;
          ctx.strokeStyle = 'rgba(255, 110, 40, 0.72)';
          ctx.lineWidth = 4.5 * (1 - ribP * 0.3);
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.quadraticCurveTo((sx + cx) * 0.5 + 14, (sy + cy) * 0.5, tipX, tipY);
          ctx.stroke();

          ctx.strokeStyle = '#FFF6B8';
          ctx.lineWidth = 1.8;
          ctx.stroke();
        }
        ctx.restore();
      }

      // Spinning golden flame vortex + core burst flash
      const vortexAlpha = t < 0.5 ? t * 1.8 : Math.max(0, 1 - (t - 0.5) * 1.8);
      if (vortexAlpha > 0.02) {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.globalAlpha = vortexAlpha;
        const vGrad = ctx.createRadialGradient(0, 0, 2, 0, 0, 32);
        vGrad.addColorStop(0, 'rgba(255, 250, 210, 0.92)');
        vGrad.addColorStop(0.5, 'rgba(255, 159, 28, 0.55)');
        vGrad.addColorStop(1, 'rgba(230, 57, 46, 0)');
        ctx.fillStyle = vGrad;
        ctx.beginPath();
        ctx.arc(0, 0, 32, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = '#FFE066';
        ctx.lineWidth = 2.2;
        for (let k = 0; k < 3; k++) {
          const a0 = t * Math.PI * 5 + (k * Math.PI * 2) / 3;
          ctx.beginPath();
          ctx.arc(0, 0, 10 + t * 20, a0, a0 + 1.45);
          ctx.stroke();
        }
        ctx.restore();
      }

      // Phase 2 (22%..100%): Elastic GuardianNode scale-in + tail unfurl
      if (t > 0.22) {
        const sp = Math.min(1, (t - 0.22) / 0.78);
        const overshoot = sp < 0.7 ? (sp / 0.7) * 1.12 : 1.12 - ((sp - 0.7) / 0.3) * 0.12;
        const scale = 0.25 + overshoot * 0.75;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.scale(scale, scale);
        this.drawGuardianNodeSprite(ctx, now, Math.min(1, sp * 1.15));
        ctx.restore();
      }
    } else if (nf.phase === 'active') {
      const hoverY = Math.sin(now * 0.0042) * 2.2;

      // Soft mystical golden heat halo behind GuardianNode
      const aura = ctx.createRadialGradient(cx, cy + hoverY, 4, cx, cy + hoverY, 34);
      aura.addColorStop(0, isFlash ? 'rgba(255, 255, 255, 0.75)' : 'rgba(255, 240, 160, 0.38)');
      aura.addColorStop(0.55, isFlash ? 'rgba(255, 224, 102, 0.45)' : 'rgba(255, 140, 42, 0.18)');
      aura.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(cx, cy + hoverY, 34, 0, Math.PI * 2);
      ctx.fill();

      // GuardianNode guardian sprite (9 animated tails) + hit recoil squash
      ctx.save();
      ctx.translate(cx, cy + hoverY);
      if (recFrac > 0) {
        ctx.scale(1 + recFrac * 0.1, 1 - recFrac * 0.08);
      }
      this.drawGuardianNodeSprite(ctx, now, 1);
      ctx.restore();

      // 3 Will-O-Wisp hit progress pips cleanly above GuardianNode
      for (let i = 0; i < nf.hitsRequired; i++) {
        const px = cx - 9 + i * 9;
        const py = cy - 30;
        const lit = i < nf.hits;
        ctx.fillStyle = '#140504';
        ctx.beginPath();
        ctx.arc(px, py, 3.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = lit ? '#FFF6B8' : '#4A1F14';
        ctx.beginPath();
        ctx.arc(px, py, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }

      // 6 orbiting Will-O-Wisp golden flame orbs
      for (let i = 0; i < 6; i++) {
        const ang = now * 0.0028 + (i * Math.PI * 2) / 6;
        const wx = cx + Math.cos(ang) * 24;
        const wy = cy + hoverY + Math.sin(ang) * 27;
        ctx.fillStyle = 'rgba(255, 110, 40, 0.55)';
        ctx.beginPath();
        ctx.arc(wx, wy, 3.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FFF6B8';
        ctx.beginPath();
        ctx.arc(wx, wy, 1.5, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (nf.phase === 'vanish') {
      const t = Math.min(1, nf.phagliderAapsedMs / nf.vanishDurationMs);
      const scale = Math.max(0.1, 1 - t * 0.8);
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - t);
      ctx.translate(cx, cy - t * 8);
      ctx.scale(scale, scale);
      this.drawGuardianNodeSprite(ctx, now, 1 - t * 0.6);
      ctx.restore();

      // Rising spiral of golden fire petals & ember sparks
      for (let i = 0; i < 9; i++) {
        const ang = t * Math.PI * 4 + (i * Math.PI * 2) / 9;
        const rad = 8 + t * 24;
        const px = cx + Math.cos(ang) * rad;
        const py = cy + Math.sin(ang) * rad - t * 18;
        ctx.globalAlpha = Math.max(0, 1 - t);
        ctx.fillStyle = i % 2 === 0 ? '#FFF6B8' : '#FF7B25';
        ctx.fillRect(Math.round(px - 1.5), Math.round(py - 1.5), 3, 3);
      }
      ctx.globalAlpha = 1;
    }

    // Crisp 2X/3X GUARDIANNODE countdown readout below den
    const secs = Math.max(0, Math.ceil(nf.remainingMs / 1000));
    const urgentBlink = secs <= 3 && Math.floor(now / 120) % 2 === 0;
    const label = nf.phase === 'vanish' ? 'GUARDIANNODE!' : `${nf.scoreMult}X GUARDIANNODE ${formatTimerClock(nf.remainingMs, 0)}`;
    drawPixelText(
      ctx,
      label,
      68,
      488,
      urgentBlink ? '#FFFFFF' : nf.scoreMult >= 3 ? '#FFF6B8' : '#FFE066',
      1,
      'center',
      PALETTE.BLACK,
    );
    ctx.restore();
  }

  private drawGuardianNodeSprite(
    ctx: CanvasRenderingContext2D,
    now: number,
    unfurl: number,
  ): void {
    const frame = unfurl < 0.9 ? 2 : resolveTable2FrameIndex(now, 0, 980, 9);
    drawTable2SpriteFrame(ctx, 'guardianNode', frame, 0, 0, 1.18 * (0.85 + 0.15 * unfurl));
  }

  private drawMagmaBumpers(ctx: CanvasRenderingContext2D, engine: Table2Engine, now: number): void {
    for (const b of engine.bumpers) {
      const flash = b.flashMs > 0;
      const pulse = flash ? 1.10 : 1 + Math.sin(now * 0.006 + b.id * 1.3) * 0.02;
      const spriteScale = (b.radius * 2.15) / 32;
      const frame = resolveTable2FrameIndex(now, b.flashMs, 950, b.id * 3);

      ctx.save();
      ctx.translate(Math.round(b.x), Math.round(b.y));

      // Grounded drop shadow & recessed dark obsidian collar ring
      ctx.fillStyle = 'rgba(8, 2, 2, 0.56)';
      ctx.beginPath();
      ctx.arc(1.5, 3, b.radius + 4.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#120504';
      ctx.beginPath();
      ctx.arc(0, 0, b.radius + 3.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#241110';
      ctx.beginPath();
      ctx.arc(0, 0, b.radius + 1.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = flash ? '#FFE066' : '#B86B2E';
      ctx.lineWidth = flash ? 2.0 : 1.4;
      ctx.beginPath();
      ctx.arc(0, 0, b.radius + 2.0, 0, Math.PI * 2);
      ctx.stroke();

      // Subtle warm ember ring when hit (zero shadowBlur!)
      if (flash) {
        const frac = Math.max(0, Math.min(1, b.flashMs / 180));
        ctx.strokeStyle = `rgba(255, 224, 102, ${(frac * 0.85).toFixed(2)})`;
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.arc(0, 0, b.radius + 4 + (1 - frac) * 7, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Top-down BumperCore volcanic tortoise shell bumper sprite (F2 blazing coal vents on impact!)
      ctx.save();
      ctx.scale(pulse, pulse);
      drawTable2SpriteFrame(ctx, 'bumperCore', frame, 0, 0, spriteScale);
      ctx.restore();

      // Deterministic expanding pixel smoke/ash puffs & gold sparks on impact (purely from b.flashMs)
      if (flash) {
        const prog = 1 - Math.max(0, Math.min(1, b.flashMs / 180));
        const puffAlpha = Math.max(0, 1 - prog);
        for (let i = 0; i < 6; i++) {
          const ang = (i * Math.PI) / 3 + b.id * 0.7;
          const dist = b.radius * 0.78 + prog * 13;
          const px = Math.round(Math.cos(ang) * dist);
          const py = Math.round(Math.sin(ang) * dist);
          ctx.globalAlpha = puffAlpha * 0.85;
          ctx.fillStyle = i % 2 === 0 ? '#78625C' : '#4A3A36';
          const sz = Math.round(4 - prog * 1.5);
          ctx.fillRect(px - sz / 2, py - sz / 2, sz, sz);
        }
        for (let i = 0; i < 4; i++) {
          const ang = (i * Math.PI) / 2 + 0.45 + b.id;
          const dist = b.radius * 0.9 + prog * 16;
          const sx = Math.round(Math.cos(ang) * dist);
          const sy = Math.round(Math.sin(ang) * dist);
          ctx.globalAlpha = puffAlpha;
          ctx.fillStyle = i % 2 === 0 ? '#FFE066' : '#FF6B2B';
          ctx.fillRect(sx - 1, sy - 1, 2, 2);
        }
        ctx.globalAlpha = 1;
      }

      ctx.restore();
    }
  }

  private drawHeatSpinnerAndKickbacks(
    ctx: CanvasRenderingContext2D,
    engine: Table2Engine,
    state: GameState,
    now: number,
  ): void {
    const sp = engine.heatSpinner;
    const isOverheat = state.isKickbackArmed();
    const spinIntensity = Math.min(1, Math.abs(sp.angularVelocity) / 0.85);
    const chargeRatio = Math.max(0, Math.min(1, state.spinnerCharge / 100));
    const wheelAngle = sp.angleRad + (isOverheat ? now * 0.0022 : 0);
    const flash = sp.flashMs > 0;

    // === TierA1 -> TierA2 Flame-Wheel Turbine at (266, 434) ===
    ctx.save();
    ctx.translate(sp.x, sp.y);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Soft radial heat glow behind turbine
    const glowR = sp.radius + 10 + spinIntensity * 6;
    const wheelGlow = ctx.createRadialGradient(0, 0, 4, 0, 0, glowR);
    if (isOverheat) {
      wheelGlow.addColorStop(0, 'rgba(130, 244, 255, 0.45)');
      wheelGlow.addColorStop(0.55, 'rgba(255, 224, 102, 0.25)');
    } else {
      wheelGlow.addColorStop(0, `rgba(255, 196, 82, ${0.2 + chargeRatio * 0.25 + spinIntensity * 0.2})`);
      wheelGlow.addColorStop(0.6, 'rgba(242, 92, 42, 0.14)');
    }
    wheelGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = wheelGlow;
    ctx.beginPath();
    ctx.arc(0, 0, glowR, 0, Math.PI * 2);
    ctx.fill();

    // Recessed obsidian & forged-bronze turbine bezel
    ctx.fillStyle = '#120504';
    ctx.beginPath();
    ctx.arc(0, 0, sp.radius + 2.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2C1311';
    ctx.strokeStyle = isOverheat ? '#FFE066' : '#B86B2E';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(0, 0, sp.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 8 forged-bronze bezel rivets
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      ctx.fillStyle = isOverheat ? '#FFF6B8' : '#E8A84C';
      ctx.beginPath();
      ctx.arc(Math.cos(a) * (sp.radius - 1.5), Math.sin(a) * (sp.radius - 1.5), 1.3, 0, Math.PI * 2);
      ctx.fill();
    }

    // 6 curved spinning flame blades
    const bladeExtend = 4.5 + spinIntensity * 5.5 + (isOverheat ? 3.5 : chargeRatio * 2.5);
    ctx.save();
    ctx.rotate(wheelAngle);
    for (let i = 0; i < 6; i++) {
      ctx.save();
      ctx.rotate((i * Math.PI) / 3);
      ctx.fillStyle = flash
        ? '#FFFFFF'
        : isOverheat
          ? '#4CE0FF'
          : '#E64622';
      ctx.strokeStyle = '#140504';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(8, -2.8);
      ctx.quadraticCurveTo(13 + bladeExtend * 0.55, -7.2, 11 + bladeExtend, -1.5);
      ctx.quadraticCurveTo(13 + bladeExtend * 0.45, 3.6, 8, 2.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Inner bright flame core inside blade
      ctx.fillStyle = flash
        ? '#FFFFFF'
        : isOverheat
          ? '#FFF6B8'
          : '#FFE066';
      ctx.beginPath();
      ctx.moveTo(9, -1.4);
      ctx.quadraticCurveTo(12 + bladeExtend * 0.4, -4.0, 10 + bladeExtend * 0.72, -0.5);
      ctx.quadraticCurveTo(12 + bladeExtend * 0.3, 1.8, 9, 1.4);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();

    // Flying ember spark motes around rim when spinning
    if (spinIntensity > 0.15 || isOverheat) {
      const count = isOverheat ? 6 : 4;
      for (let i = 0; i < count; i++) {
        const sa = wheelAngle * 1.4 + (i * Math.PI * 2) / count;
        const sr = sp.radius + 3 + ((now * 0.02 + i * 3) % 5);
        ctx.fillStyle = isOverheat ? '#FFF8D6' : '#FFE066';
        ctx.fillRect(Math.round(Math.cos(sa) * sr - 1), Math.round(Math.sin(sa) * sr - 1), 2, 2);
      }
    }

    // Center hub medallion (r = 12): TierA1 -> TierA2 at 100% OVERHEAT
    ctx.fillStyle = '#120504';
    ctx.beginPath();
    ctx.arc(0, 0, 12.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = isOverheat ? '#1B1D36' : '#2C1311';
    ctx.beginPath();
    ctx.arc(0, 0, 10.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = isOverheat ? '#FFE066' : '#B86B2E';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    const hubSpriteId: Table2SpriteId = isOverheat ? 'tierA2' : 'tierA1';
    const hubFrame: 0 | 1 | 2 | 3 =
      flash || spinIntensity > 0.45
        ? 2
        : isOverheat
          ? resolveTable2FrameIndex(now, 0, 760, 2)
          : resolveTable2FrameIndex(now, 0, 960, 1);
    drawTable2SpriteFrame(ctx, hubSpriteId, hubFrame, 0, 0, isOverheat ? 0.90 : 0.92);

    ctx.restore();
    drawPixelText(
      ctx,
      isOverheat ? 'TIERA2 MAX' : 'FLAME WHEEL',
      sp.x - 10,
      sp.y + 27,
      isOverheat ? (Math.floor(now / 150) % 2 === 0 ? '#FFF6B8' : '#72F2FF') : '#FFD28A',
      1,
      'center',
      PALETTE.BLACK,
    );

    // T2n01 -> T2n02 Outlane Fire-Jets over baked warm sandstone-amber recessed pads
    const armed = state.isKickbackArmed();
    const flicker = Math.sin(now * 0.022);
    for (const kb of engine.kickbacks) {
      ctx.save();
      ctx.translate(kb.x, kb.y);

      // Subtle armed rim highlight accentuating the baked warm sandstone-amber pad beneath
      if (armed || kb.flashMs > 0) {
        ctx.strokeStyle = kb.flashMs > 0 ? '#FFFFFF' : flicker > 0 ? '#FFE066' : '#FF6B2B';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.roundRect(-11.5, -13.5, 23, 27, 5);
        ctx.stroke();

        // Crisp upward flame-jet plume when armed/kicking
        const plumeH = kb.flashMs > 0 ? 28 : 16 + flicker * 3;
        ctx.fillStyle = '#FF6B2B';
        ctx.beginPath();
        ctx.moveTo(-6, -12);
        ctx.quadraticCurveTo(0, -14 - plumeH, 6, -12);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#FFE066';
        ctx.beginPath();
        ctx.moveTo(-3.2, -12);
        ctx.quadraticCurveTo(0, -12 - plumeH * 0.62, 3.2, -12);
        ctx.closePath();
        ctx.fill();
      }

      const kbSpriteId: Table2SpriteId = armed ? 'tierB2' : 't2_01';
      const kbFrame = resolveTable2FrameIndex(now, kb.flashMs, armed ? 800 : 1000, kb.side === 'left' ? 3 : 8);
      drawTable2SpriteFrame(ctx, kbSpriteId, kbFrame, 0, -1, 0.96, {
        flipX: kb.side === 'right',
      });

      ctx.restore();
    }
  }

  private drawPlungerUnitPlunger(ctx: CanvasRenderingContext2D, engine: Table2Engine, now: number): void {
    const rawPull = engine.plunger.visualPullRatio;
    const pull = Math.max(0, Math.min(1, rawPull));
    const pullPx = Math.max(-0.16, Math.min(1, rawPull)) * engine.plunger.maxPullPx;
    const tipY = engine.plunger.restingY + 2 + pullPx;
    const ox = 334;

    const blastFrac = Math.max(0, Math.min(1, engine.plunger.blastMs / 240));
    const blastPower = Math.max(0.25, engine.plunger.blastPower);
    const emberArmed = engine.rescueBoost.armed;
    const emberRecoil = Math.max(0, Math.min(1, engine.rescueBoost.recoilMs / 280));
    const activeBurst = Math.max(blastFrac, emberRecoil);

    // 3-Stage charge heat thresholds: Stage 1 (0..35%), Stage 2 (35..75%), Stage 3 (75..100%)
    const stage2 = pull > 0.35;
    const stage3 = pull > 0.75;
    const isIdle = pull < 0.04 && activeBurst === 0;

    // Subtle idle breathing and Stage 3 full-charge tension tremble
    const breath = isIdle ? Math.sin(now * 0.0042) * 0.8 : 0;
    const trembleX = stage3 ? Math.sin(now * 0.095) * (0.6 + (pull - 0.75) * 2.4) : 0;

    // Squash while crouching to charge; stretch upward on Fire-Breath Pounce release
    const scaleX = activeBurst > 0 ? 1 - activeBurst * 0.14 : 1 + pull * 0.16;
    const scaleY = activeBurst > 0 ? 1 + activeBurst * 0.24 : 1 - pull * 0.22;

    ctx.save();

    // 1. Anchored volcanic basalt base pad at chute floor (spring completely removed!)
    const baseY = 856;
    ctx.fillStyle = '#140504';
    ctx.beginPath();
    ctx.roundRect(ox - 11, baseY - 2, 22, 6, 2);
    ctx.fill();
    ctx.fillStyle = stage3 ? '#8F341A' : '#4E1D14';
    ctx.fillRect(ox - 9.5, baseY - 1, 19, 3);

    // 2. Dynamic 3-Tone Flame Cradle rising from PlungerUnit up to the Pinball (compresses & intensifies on pull!)
    const mouthY = baseY - 24 + pull * 4;
    const ballBottomY = tipY - 2;
    if (activeBurst === 0) {
      const flameH = Math.max(10, mouthY - ballBottomY + 4);
      const widthScale = 1 + pull * 0.55;
      const baseW = (6.2 + Math.sin(now * 0.02) * 0.6) * widthScale;
      const sway = Math.sin(now * 0.015) * (1.4 - pull * 0.7);
      const cradleY = Math.min(mouthY - 6, ballBottomY);

      // Soft warm glow around the flame column & Pinball cradle
      const colMidY = (mouthY + cradleY) * 0.5;
      const glowR = Math.max(14, flameH * 0.65);
      const colGlow = ctx.createRadialGradient(ox, colMidY, 2, ox, colMidY, glowR);
      colGlow.addColorStop(0, stage3 ? 'rgba(255, 240, 150, 0.45)' : 'rgba(255, 168, 66, 0.30)');
      colGlow.addColorStop(0.6, 'rgba(230, 72, 34, 0.14)');
      colGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = colGlow;
      ctx.beginPath();
      ctx.arc(ox, colMidY, glowR, 0, Math.PI * 2);
      ctx.fill();

      // Outer crimson-orange flame column from PlungerUnit up to Pinball underside
      ctx.fillStyle = stage3 ? '#FF5E24' : '#E6392E';
      ctx.beginPath();
      ctx.moveTo(ox - baseW * 0.85, mouthY + 2);
      ctx.quadraticCurveTo(ox - baseW * 1.15 + sway * 0.4, colMidY, ox - baseW * 0.82, cradleY - 1);
      ctx.quadraticCurveTo(ox, cradleY + 5, ox + baseW * 0.82, cradleY - 1);
      ctx.quadraticCurveTo(ox + baseW * 1.15 + sway * 0.4, colMidY, ox + baseW * 0.85, mouthY + 2);
      ctx.closePath();
      ctx.fill();

      // Mid bright orange-amber flame core
      ctx.fillStyle = stage3 ? '#FFE066' : '#FF9F1C';
      ctx.beginPath();
      ctx.moveTo(ox - baseW * 0.56, mouthY + 1);
      ctx.quadraticCurveTo(ox - baseW * 0.72 + sway * 0.6, colMidY, ox - baseW * 0.52, cradleY + 1);
      ctx.quadraticCurveTo(ox, cradleY + 5.5, ox + baseW * 0.52, cradleY + 1);
      ctx.quadraticCurveTo(ox + baseW * 0.72 + sway * 0.6, colMidY, ox + baseW * 0.56, mouthY + 1);
      ctx.closePath();
      ctx.fill();

      // Inner incandescent golden-white core
      ctx.fillStyle = stage3 ? '#FFFFFF' : '#FFF6C4';
      ctx.beginPath();
      ctx.moveTo(ox - baseW * 0.28, mouthY);
      ctx.quadraticCurveTo(ox - baseW * 0.34 + sway * 0.3, colMidY + 2, ox, cradleY + 4);
      ctx.quadraticCurveTo(ox + baseW * 0.34 + sway * 0.3, colMidY + 2, ox + baseW * 0.28, mouthY);
      ctx.closePath();
      ctx.fill();

      // Subtle rising flame wisps curling around the Pinball rim
      for (let i = 0; i < (stage2 ? 4 : 2); i++) {
        const p = ((now * (stage2 ? 0.0028 : 0.0016) + i * 0.33) % 1);
        const wx = ox + Math.sin(p * 7 + i * 2.1) * (5 + pull * 3);
        const wy = mouthY - p * (flameH + 8);
        ctx.fillStyle = `rgba(255, 232, 128, ${(1 - p) * 0.85})`;
        ctx.fillRect(Math.round(wx), Math.round(wy), 2, 2);
      }
    }

    // 3. Layered Flamethrower Plume + Expanding Shockwave Ring on Release / TAP! EMBER!
    if (activeBurst > 0) {
      const plumeH = (34 + blastPower * 54) * (0.45 + activeBurst * 0.55);
      const plumeW = (6.5 + blastPower * 4.5) * activeBurst;
      const flicker = Math.sin(now * 0.05) * 1.8;
      const burstMouthY = baseY - 24;

      // Expanding heat shockwave ring
      const ringR = 5 + (1 - activeBurst) * 16;
      ctx.save();
      ctx.globalAlpha = activeBurst * 0.85;
      ctx.strokeStyle = '#FFF29C';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(ox, burstMouthY - 10 - (1 - activeBurst) * 22, ringR, ringR * 0.45, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // Outer crimson fire-breath plume
      ctx.fillStyle = `rgba(230, 57, 46, ${activeBurst * 0.9})`;
      ctx.beginPath();
      ctx.moveTo(ox - plumeW * 0.6, burstMouthY);
      ctx.quadraticCurveTo(ox - plumeW * 1.2, burstMouthY - plumeH * 0.55, ox + flicker, burstMouthY - plumeH);
      ctx.quadraticCurveTo(ox + plumeW * 1.2, burstMouthY - plumeH * 0.55, ox + plumeW * 0.6, burstMouthY);
      ctx.closePath();
      ctx.fill();

      // Mid orange fire core
      ctx.fillStyle = `rgba(255, 159, 28, ${activeBurst * 0.95})`;
      ctx.beginPath();
      ctx.moveTo(ox - plumeW * 0.42, burstMouthY);
      ctx.quadraticCurveTo(ox - plumeW * 0.78, burstMouthY - plumeH * 0.48, ox + flicker * 0.6, burstMouthY - plumeH * 0.82);
      ctx.quadraticCurveTo(ox + plumeW * 0.78, burstMouthY - plumeH * 0.48, ox + plumeW * 0.42, burstMouthY);
      ctx.closePath();
      ctx.fill();

      // Inner white-gold core jet
      ctx.fillStyle = `rgba(255, 248, 200, ${activeBurst})`;
      ctx.beginPath();
      ctx.moveTo(ox - plumeW * 0.22, burstMouthY);
      ctx.quadraticCurveTo(ox - plumeW * 0.35, burstMouthY - plumeH * 0.32, ox, burstMouthY - plumeH * 0.52);
      ctx.quadraticCurveTo(ox + plumeW * 0.35, burstMouthY - plumeH * 0.32, ox + plumeW * 0.22, burstMouthY);
      ctx.closePath();
      ctx.fill();

      // Rising launch ember sparks
      for (let i = 0; i < 6; i++) {
        const sx = ox + Math.sin(i * 2.1 + now * 0.03) * (4 + (1 - activeBurst) * 6);
        const sy = burstMouthY - (1 - activeBurst) * (plumeH * 0.9 + i * 7) - i * 4;
        ctx.fillStyle = i % 2 === 0 ? '#FFF6B8' : '#FF7B25';
        ctx.fillRect(Math.round(sx), Math.round(sy), 2, 2);
      }
    }

    // 4. Stage 3 Overcharge Flame Aura & Rising Charge Sparks around PlungerUnit
    if (stage3) {
      const auraPulse = 0.32 + Math.sin(now * 0.025) * 0.14;
      const aura = ctx.createRadialGradient(ox, baseY - 14, 3, ox, baseY - 14, 18);
      aura.addColorStop(0, `rgba(255, 240, 140, ${auraPulse + 0.2})`);
      aura.addColorStop(0.55, `rgba(255, 102, 36, ${auraPulse})`);
      aura.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(ox, baseY - 14, 18, 0, Math.PI * 2);
      ctx.fill();
    }

    // 5. PlungerUnit pixel-art sprite grounded firmly at baseY = 856 (squash on pull, stretch on pounce!)
    ctx.translate(ox + trembleX, baseY);
    ctx.scale(scaleX, scaleY);
    const plungerUnitFrame: 0 | 1 | 2 | 3 =
      activeBurst > 0
        ? 3
        : pull > 0.12 || emberArmed
          ? 2
          : resolveTable2FrameIndex(now, 0, 1050, 0);
    drawTable2SpriteFrame(ctx, 'plungerPiston', plungerUnitFrame, 0, -14 + breath, 1.02);

    ctx.restore();
  }

  /** Draws an open see-through forged-bronze twin-rail wireform with floor drop shadow, stilts, foot-pads & 18px cross-rungs */
  private drawTwinWireform(
    ctx: CanvasRenderingContext2D,
    pts: readonly { x: number; y: number }[],
    halfWidth: number,
    rungSpacing: number,
    railColor: string,
    highlightColor: string,
    glowColor: string,
  ): void {
    if (pts.length < 2) return;
    const leftRail: { x: number; y: number }[] = [];
    const rightRail: { x: number; y: number }[] = [];

    for (let i = 0; i < pts.length; i++) {
      const pPrev = pts[Math.max(0, i - 1)];
      const pNext = pts[Math.min(pts.length - 1, i + 1)];
      const dx = pNext.x - pPrev.x;
      const dy = pNext.y - pPrev.y;
      const len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len;
      const ny = dx / len;
      leftRail.push({ x: pts[i].x + nx * halfWidth, y: pts[i].y + ny * halfWidth });
      rightRail.push({ x: pts[i].x - nx * halfWidth, y: pts[i].y - ny * halfWidth });
    }

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // 1. Offset dark floor drop shadow (+3, +5) for crisp elevated height separation
    ctx.save();
    ctx.translate(3, 5);
    ctx.strokeStyle = 'rgba(8, 2, 2, 0.56)';
    ctx.lineWidth = halfWidth * 2 + 2.4;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.stroke();
    ctx.restore();

    // 2. Forged-bronze support stilts anchored to riveted circular floor foot-pads along the curve
    for (let i = 2; i < pts.length - 1; i += 4) {
      const p = pts[i];
      const footX = p.x + 2;
      const footY = p.y + 8;

      // Circular riveted floor foot-pad
      ctx.fillStyle = '#120504';
      ctx.beginPath();
      ctx.ellipse(footX, footY, 5.0, 3.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#47201B';
      ctx.beginPath();
      ctx.ellipse(footX, footY, 3.6, 2.1, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#E8A84C';
      ctx.fillRect(footX - 2, footY - 0.6, 1.2, 1.2);
      ctx.fillRect(footX + 0.8, footY - 0.6, 1.2, 1.2);

      // Angled forged-bronze stilt strut rising from foot-pad to rail center
      ctx.strokeStyle = '#120504';
      ctx.lineWidth = 3.8;
      ctx.beginPath();
      ctx.moveTo(footX, footY);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
      ctx.strokeStyle = '#B86B2E';
      ctx.lineWidth = 1.8;
      ctx.stroke();
    }

    ctx.strokeStyle = glowColor;
    ctx.lineWidth = halfWidth * 2 + 3.2;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.stroke();

    // 3. Uniform arc-length cross-rungs (18px spacing)
    let accum = 0;
    for (let i = 1; i < pts.length; i++) {
      const segDx = pts[i].x - pts[i - 1].x;
      const segDy = pts[i].y - pts[i - 1].y;
      const segLen = Math.hypot(segDx, segDy);
      if (segLen < 0.01) continue;
      let d = rungSpacing - accum;
      while (d <= segLen) {
        const t = d / segLen;
        const lx = leftRail[i - 1].x + (leftRail[i].x - leftRail[i - 1].x) * t;
        const ly = leftRail[i - 1].y + (leftRail[i].y - leftRail[i - 1].y) * t;
        const rx = rightRail[i - 1].x + (rightRail[i].x - rightRail[i - 1].x) * t;
        const ry = rightRail[i - 1].y + (rightRail[i].y - rightRail[i - 1].y) * t;
        ctx.strokeStyle = '#120504';
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.moveTo(lx, ly);
        ctx.lineTo(rx, ry);
        ctx.stroke();
        ctx.strokeStyle = railColor;
        ctx.lineWidth = 1.6;
        ctx.stroke();
        d += rungSpacing;
      }
      accum = segLen - (d - rungSpacing);
    }

    // 4. Twin outer forged-bronze rails with #120504 ink stroke & warm gold #F5C469 inner highlight
    for (const rail of [leftRail, rightRail]) {
      ctx.beginPath();
      ctx.moveTo(rail[0].x, rail[0].y);
      for (let i = 1; i < rail.length; i++) ctx.lineTo(rail[i].x, rail[i].y);
      ctx.strokeStyle = '#120504';
      ctx.lineWidth = 4.4;
      ctx.stroke();
      ctx.strokeStyle = railColor;
      ctx.lineWidth = 2.4;
      ctx.stroke();
      ctx.strokeStyle = highlightColor;
      ctx.lineWidth = 0.95;
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawMagmaTunnelUnderlay(
    ctx: CanvasRenderingContext2D,
    engine: Table2Engine,
    now: number,
  ): void {
    const r = engine.caveNodeamp;
    const entry = r.tunnelEntry;
    const exit = r.tunnelExit;
    const tProg = engine.getMagmaTunnelProgress();
    const inTunnel = tProg >= 0;

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // 1. Recessed iron floor inspection grate revealing glowing magma conduits beneath midRightFlipper
    const ctrlX = 290;
    const ctrlY = 558;
    const gratePts: { x: number; y: number }[] = [];
    for (let i = 0; i <= 14; i++) {
      const t = i / 14;
      const mt = 1 - t;
      gratePts.push({
        x: mt * mt * entry.x + 2 * mt * t * ctrlX + t * t * exit.x,
        y: mt * mt * (entry.y + 4) + 2 * mt * t * ctrlY + t * t * (exit.y - 4),
      });
    }

    // Outer recessed bronze trench frame
    ctx.beginPath();
    ctx.moveTo(entry.x, entry.y + 4);
    ctx.quadraticCurveTo(ctrlX, ctrlY, exit.x, exit.y - 4);
    ctx.strokeStyle = '#120504';
    ctx.lineWidth = 15.5;
    ctx.stroke();
    ctx.strokeStyle = '#47201B';
    ctx.lineWidth = 12.2;
    ctx.stroke();
    ctx.strokeStyle = '#140605';
    ctx.lineWidth = 9.2;
    ctx.stroke();

    // Glowing molten magma conduit underneath grate
    ctx.strokeStyle = inTunnel ? 'rgba(255, 168, 76, 0.72)' : 'rgba(217, 94, 38, 0.36)';
    ctx.lineWidth = 5.4;
    ctx.stroke();
    ctx.strokeStyle = inTunnel ? 'rgba(255, 240, 150, 0.92)' : 'rgba(255, 168, 76, 0.48)';
    ctx.lineWidth = 2.0;
    ctx.setLineDash([6, 6]);
    ctx.lineDashOffset = -((now * (inTunnel ? 0.08 : 0.025)) % 24);
    ctx.stroke();
    ctx.setLineDash([]);

    // Transverse iron floor grate slats spanning the trench
    ctx.strokeStyle = '#2B1B19';
    ctx.lineWidth = 1.8;
    for (let i = 1; i < gratePts.length - 1; i++) {
      const pPrev = gratePts[i - 1];
      const pNext = gratePts[i + 1];
      const dx = pNext.x - pPrev.x;
      const dy = pNext.y - pPrev.y;
      const len = Math.hypot(dx, dy) || 1;
      const nx = (-dy / len) * 4.8;
      const ny = (dx / len) * 4.8;
      ctx.beginPath();
      ctx.moveTo(gratePts[i].x - nx, gratePts[i].y - ny);
      ctx.lineTo(gratePts[i].x + nx, gratePts[i].y + ny);
      ctx.stroke();
    }

    // Travelling molten energy pulse racing beneath midRightFlipper when ball traverses underground
    if (inTunnel) {
      const mt = 1 - tProg;
      const px = mt * mt * entry.x + 2 * mt * tProg * ctrlX + tProg * tProg * exit.x;
      const py = mt * mt * (entry.y + 4) + 2 * mt * tProg * ctrlY + tProg * tProg * (exit.y - 4);
      const orbGlow = ctx.createRadialGradient(px, py, 2, px, py, 16);
      orbGlow.addColorStop(0, 'rgba(255, 248, 200, 0.95)');
      orbGlow.addColorStop(0.5, 'rgba(255, 120, 38, 0.65)');
      orbGlow.addColorStop(1, 'rgba(255, 120, 38, 0)');
      ctx.fillStyle = orbGlow;
      ctx.beginPath();
      ctx.arc(px, py, 16, 0, Math.PI * 2);
      ctx.fill();
    }

    // 2. Riveted forged-bronze Entry Portal (296, 494) & Exit Portal (266, 624) feeding K inlane
    const drawPortal = (px: number, py: number, isEntry: boolean): void => {
      const activeGlow = inTunnel || (engine.caveNodeamp.active && !isEntry);
      ctx.fillStyle = '#120504';
      ctx.beginPath();
      ctx.ellipse(px, py, 13.4, 9.8, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#2C1311';
      ctx.strokeStyle = activeGlow ? '#FFE066' : '#B86B2E';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.ellipse(px, py, 11.4, 8.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#120403';
      ctx.beginPath();
      ctx.ellipse(px, py + 1.2, 7.6, 5.2, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = activeGlow ? '#FFE066' : 'rgba(255, 120, 42, 0.72)';
      ctx.beginPath();
      ctx.ellipse(px, py + 2.2, 4.8, 2.2, 0, 0, Math.PI * 2);
      ctx.fill();

      // Downward tunnel direction chevron
      ctx.strokeStyle = activeGlow ? '#FFFFFF' : '#FFB84D';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(px - 3.5, py - 2.5);
      ctx.lineTo(px, py + 1.0);
      ctx.lineTo(px + 3.5, py - 2.5);
      ctx.stroke();
    };

    drawPortal(entry.x, entry.y, true);
    drawPortal(exit.x, exit.y, false);
    ctx.restore();
  }

  private drawCaveNodeamp(ctx: CanvasRenderingContext2D, engine: Table2Engine, now: number): void {
    const pts = engine.caveNodeamp.path;
    if (pts.length < 4) return;
    const rapid = engine.caveNodeamp.isKickerAlt;
    const flash = engine.caveNodeamp.flashMs > 0;
    const splitIdx = Math.max(2, Math.floor(pts.length * 0.42));
    const endVisIdx = Math.max(splitIdx + 2, Math.min(pts.length, engine.caveNodeamp.tunnelStartIdx + 1));
    const lavaPts = pts.slice(0, splitIdx + 1);
    const wirePts = pts.slice(splitIdx, endVisIdx);
    const flowScroll = (now * 0.036) % 18;

    // 1. Right descent leg (open forged-bronze twin wireform stops cleanly at tunnelEntry above midRightFlipper)
    this.drawTwinWireform(
      ctx,
      wirePts,
      5.5,
      18,
      flash ? '#FFFFFF' : rapid ? '#E8A84C' : '#B86B2E',
      rapid ? '#FFF6B8' : '#F5C469',
      rapid ? 'rgba(255, 224, 102, 0.18)' : 'rgba(184, 107, 46, 0.14)',
    );

    // 2. Ascent & upper apex (animated molten lava-flow trough!)
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(lavaPts[0].x, lavaPts[0].y);
    for (let i = 1; i < lavaPts.length; i++) ctx.lineTo(lavaPts[i].x, lavaPts[i].y);

    // Charred obsidian outer trough banks
    ctx.strokeStyle = '#140504';
    ctx.lineWidth = 15.5;
    ctx.stroke();
    ctx.strokeStyle = '#521D13';
    ctx.lineWidth = 12.2;
    ctx.stroke();

    // Glowing translucent magma river bed
    ctx.strokeStyle = flash ? '#FFFFFF' : rapid ? '#FFAE2B' : '#E85322';
    ctx.lineWidth = 8.4;
    ctx.stroke();

    // Animated surging molten gold-orange lava streaks
    ctx.strokeStyle = rapid ? '#FFF8C4' : '#FFE066';
    ctx.lineWidth = 3.2;
    ctx.setLineDash([9, 9]);
    ctx.lineDashOffset = -flowScroll;
    ctx.stroke();
    ctx.setLineDash([]);

    // Angled basalt funnel cheeks framing the generous 22px KickerUnit entrance
    this.drawBasaltContour(
      ctx,
      () => {
        ctx.moveTo(174, 356);
        ctx.lineTo(182, 336);
        ctx.moveTo(218, 354);
        ctx.lineTo(210, 336);
      },
      { width: 3.2, stoneColor: '#5A2218', highlightColor: '#D96B27', glowColor: '#FFE082' },
    );

    // Glowing double directional flame chevrons inviting left-flipper & mid-paddle shots
    const ex = engine.caveNodeamp.entranceX;
    const ey = engine.caveNodeamp.entranceY;
    const pulse = Math.sin(now * 0.011) > 0;
    ctx.strokeStyle = pulse ? '#FFF6B8' : '#FF8C32';
    ctx.lineWidth = 2.1;
    for (const dy of [4, 12]) {
      ctx.beginPath();
      ctx.moveTo(ex - 6, ey + dy + 4);
      ctx.lineTo(ex, ey + dy - 3);
      ctx.lineTo(ex + 6, ey + dy + 4);
      ctx.stroke();
    }

    drawPixelText(ctx, rapid ? 'KICKERALT' : 'KICKERUNIT', ex, ey + 24, '#FFE066', 1, 'center', PALETTE.BLACK);
    ctx.restore();

    // 3. KickerUnit -> KickerAlt Ramp-Kicker Equine Sprite & Hoof-Impact Flame Sparks
    this.drawKickerUnitRampKicker(ctx, engine, now);
  }

  private drawKickerUnitRampKicker(
    ctx: CanvasRenderingContext2D,
    engine: Table2Engine,
    now: number,
  ): void {
    const r = engine.caveNodeamp;
    const pt = engine.kickerUnitTarget;
    const rapid = r.isKickerAlt;
    const kickProg = r.kickMs > 0 ? Math.sin((r.kickMs / 460) * Math.PI) : 0;
    const recFrac = pt.recoilMs > 0 ? Math.sin((pt.recoilMs / 190) * Math.PI) : 0;
    const isHitFlash = pt.flashMs > 0;
    const breath = kickProg === 0 ? Math.sin(now * 0.005) * 0.85 : 0;

    const px = pt.x + kickProg * 4 + pt.recoilX * recFrac;
    const py = pt.y + breath - kickProg * 3.5 + pt.recoilY * recFrac;

    ctx.save();
    // Kick ember sparks surging up the ramp & tunnel exit
    if (r.kickSparks.length > 0) {
      for (const sp of r.kickSparks) {
        const a = Math.max(0, Math.min(1, sp.lifeMs / sp.maxLifeMs));
        ctx.globalAlpha = a;
        ctx.fillStyle = sp.color;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, 1.6, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    // Hoof-impact fiery shockwave crescent right at ramp mouth (194, 336)
    if (kickProg > 0.1) {
      ctx.save();
      ctx.globalAlpha = kickProg * 0.9;
      ctx.strokeStyle = '#FFF6B8';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(193, 336, 7 + (1 - kickProg) * 10, -Math.PI * 0.45, Math.PI * 0.35);
      ctx.stroke();
      ctx.restore();
    }

    // 3 glowing hit pips cleanly beneath KickerUnit (tracks 3-hit KickerAlt Blaze)
    for (let i = 0; i < pt.hitsRequired; i++) {
      const pipX = pt.x - 9 + i * 9;
      const pipY = pt.y + 20;
      const lit = i < pt.hits;
      ctx.fillStyle = '#140504';
      ctx.beginPath();
      ctx.arc(pipX, pipY, 3.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = lit ? '#FFE066' : '#4A1F14';
      ctx.beginPath();
      ctx.arc(pipX, pipY, 2.1, 0, Math.PI * 2);
      ctx.fill();
    }

    const rampSpriteId: Table2SpriteId = rapid ? 'kickerB' : 'kickerA';
    const rampFrame: 0 | 1 | 2 | 3 =
      kickProg > 0.15 || isHitFlash
        ? 2
        : resolveTable2FrameIndex(now, 0, rapid ? 800 : 940, 6);
    ctx.translate(px, py);
    ctx.scale(1 + recFrac * 0.08, 1 - recFrac * 0.08);
    ctx.rotate(-kickProg * 0.22);

    // Subtle warm heat halo behind KickerUnit / KickerAlt
    const aura = ctx.createRadialGradient(1, 0, 2, 1, 0, 20);
    aura.addColorStop(
      0,
      isHitFlash
        ? 'rgba(255, 255, 255, 0.55)'
        : kickProg > 0
          ? 'rgba(255, 224, 102, 0.36)'
          : 'rgba(255, 118, 42, 0.22)',
    );
    aura.addColorStop(1, 'rgba(255, 90, 24, 0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(1, 0, 20, 0, Math.PI * 2);
    ctx.fill();

    drawTable2SpriteFrame(ctx, rampSpriteId, rampFrame, 0, 0, rapid ? 1.14 : 1.12);

    ctx.restore();
  }

  private drawFlameSkyway(ctx: CanvasRenderingContext2D, engine: Table2Engine, now: number): void {
    const pts = engine.flameSkyway.path;
    if (pts.length < 2) return;
    const flash = engine.flameSkyway.flashMs > 0;

    // Forged-bronze twin wireform curving up and over into the Core Crater
    this.drawTwinWireform(
      ctx,
      pts,
      4.5,
      18,
      flash ? '#FFFFFF' : '#B86B2E',
      '#F5C469',
      'rgba(184, 107, 46, 0.14)',
    );

    // Racing molten ember light beads surging up the outside cliff path into the Core Crater
    ctx.save();
    for (let k = 0; k < 3; k++) {
      const u = ((now * 0.00038 + k / 3) % 1);
      const idx = Math.min(pts.length - 1, Math.floor(u * (pts.length - 1)));
      const p = pts[idx];
      ctx.fillStyle = 'rgba(255, 224, 102, 0.9)';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 2.3, 0, Math.PI * 2);
      ctx.fill();
    }

    // Pulsing Magma Updraft Boost vent at the cliff path entrance (30, 294)
    const sx = engine.flameSkyway.entranceX;
    const sy = engine.flameSkyway.entranceY;
    const pulse = 0.55 + Math.sin(now * 0.011) * 0.45;
    const ventGlow = ctx.createRadialGradient(sx, sy, 2, sx, sy, 18);
    ventGlow.addColorStop(0, `rgba(255, 224, 102, ${0.42 * pulse})`);
    ventGlow.addColorStop(0.6, 'rgba(255, 92, 36, 0.18)');
    ventGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = ventGlow;
    ctx.beginPath();
    ctx.arc(sx, sy, 18, 0, Math.PI * 2);
    ctx.fill();

    // Animated rising updraft chevrons inviting upper-left & upper-right flipper shots
    ctx.strokeStyle = pulse > 0.6 ? '#FFF6B8' : '#FF8C32';
    ctx.lineWidth = 1.9;
    ctx.lineCap = 'round';
    for (const dy of [-5, 3]) {
      ctx.beginPath();
      ctx.moveTo(sx - 5, sy + dy + 3);
      ctx.lineTo(sx, sy + dy - 2.5);
      ctx.lineTo(sx + 5, sy + dy + 3);
      ctx.stroke();
    }

    // 3 TableBoss2/CrestNode Boss trigger pips stacked neatly beside the Magma Updraft vent
    for (let i = 0; i < 3; i++) {
      const px = sx + 18;
      const py = sy - 9 + i * 9;
      const lit = i < engine.flameSkyway.trips;
      ctx.fillStyle = '#140504';
      ctx.beginPath();
      ctx.arc(px, py, 3.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = lit ? (Math.sin(now * 0.014) > 0 ? '#FFF29C' : '#FF6B35') : '#4E1F17';
      ctx.beginPath();
      ctx.arc(px, py, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawSlantBumpers(ctx: CanvasRenderingContext2D, engine: Table2Engine, now: number): void {
    const allLit = engine.slantBumpers.length > 0 && engine.slantBumpers.every((k) => k.lit);
    const pulse = Math.floor(now / 120) % 2 === 0;

    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    for (const k of engine.slantBumpers) {
      const isFlashing = k.flashMs > 0;
      const recoilProg = k.recoilMs > 0 ? 1 - Math.min(1, k.recoilMs / 220) : 0;
      const recoilDist = k.recoilMs > 0 ? Math.sin(recoilProg * Math.PI) * 3.0 : 0;
      const rx = k.x - k.kickNormal.x * recoilDist;
      const ry = k.y - k.kickNormal.y * recoilDist;
      const hw = k.width * 0.5;
      const hh = k.height * 0.5;
      const wallX = k.side === 'left' ? 12 : 310;

      // 1. Wall-anchored obsidian mounting bracket flush to side wall (zero trap gap behind bumper)
      ctx.fillStyle = '#2C1311';
      ctx.beginPath();
      ctx.moveTo(wallX, k.y - 14);
      ctx.lineTo(k.x + (k.side === 'left' ? 1 : -1), k.y - 11);
      ctx.lineTo(k.x + (k.side === 'left' ? 5 : -5), k.y + 13);
      ctx.lineTo(wallX, k.y + 15);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#120504';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.strokeStyle = '#B86B2E';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(wallX + (k.side === 'left' ? 1 : -1), k.y - 12);
      ctx.lineTo(k.x + (k.side === 'left' ? 0.5 : -0.5), k.y - 9.5);
      ctx.stroke();

      // 2. Recoil-animated forged-bronze & obsidian volcanic slant shield
      ctx.save();
      ctx.translate(rx, ry);
      ctx.rotate(k.angle);

      // Soft drop shadow
      ctx.fillStyle = '#120504';
      ctx.globalAlpha = 0.44;
      ctx.beginPath();
      ctx.roundRect(-hw + 1, -hh + 2, k.width, k.height, 4);
      ctx.fill();
      ctx.globalAlpha = 1;

      // Outer dark matte obsidian outline
      ctx.fillStyle = '#120504';
      ctx.beginPath();
      ctx.roundRect(-hw - 1.2, -hh - 1.2, k.width + 2.4, k.height + 2.4, 4.8);
      ctx.fill();

      // Forged bronze / obsidian shield fill
      ctx.fillStyle = isFlashing
        ? allLit && pulse
          ? '#FFFFFF'
          : '#FFF3A8'
        : k.lit
          ? '#B86B2E'
          : '#47201B';
      ctx.beginPath();
      ctx.roundRect(-hw, -hh, k.width, k.height, 4);
      ctx.fill();

      // Glowing molten-ember front kicking strip
      const faceX = k.side === 'left' ? hw - 3.4 : -hw + 1.0;
      ctx.fillStyle = isFlashing
        ? '#FFFFFF'
        : k.lit
          ? '#FFE066'
          : '#FF6B2B';
      ctx.beginPath();
      ctx.roundRect(faceX, -hh + 4, 2.4, k.height - 8, 1.2);
      ctx.fill();

      // Twin bronze rivets at top & bottom of the slant bumper
      for (const py of [-hh + 4.5, hh - 4.5]) {
        ctx.fillStyle = '#120504';
        ctx.beginPath();
        ctx.arc(0, py, 2.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = k.lit || isFlashing ? '#FFF3A8' : '#E8A84C';
        ctx.beginPath();
        ctx.arc(0, py, 1.3, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    }

    // Pixel ember sparks emitted on slant-bumper hits
    for (const sp of engine.slantSparks) {
      const alpha = Math.max(0, Math.min(1, sp.lifeMs / sp.maxLifeMs));
      ctx.globalAlpha = alpha;
      ctx.fillStyle = sp.color;
      const sz = alpha > 0.55 ? 3 : 2;
      ctx.fillRect(Math.round(sp.x - sz * 0.5), Math.round(sp.y - sz * 0.5), sz, sz);
    }

    ctx.restore();
  }

  private drawFlippersAndPin(ctx: CanvasRenderingContext2D, engine: Table2Engine): void {
    // Wall-mounted obsidian/forged-bronze pivot housings for the steep flush upper flippers
    for (const [hx, hy] of [
      [14, engine.midLeftFlipper.pivotY],
      [308, engine.midRightFlipper.pivotY],
    ] as const) {
      ctx.save();
      ctx.fillStyle = '#120504';
      ctx.beginPath();
      ctx.arc(hx, hy, 7.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#47201B';
      ctx.beginPath();
      ctx.arc(hx, hy, 5.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#B86B2E';
      ctx.lineWidth = 1.3;
      ctx.stroke();
      ctx.restore();
    }

    for (const f of [engine.leftFlipper, engine.rightFlipper, engine.midLeftFlipper, engine.midRightFlipper]) {
      drawCrispFlipper(ctx, {
        pivotX: f.pivotX,
        pivotY: f.pivotY,
        angle: f.currentAngle,
        length: f.length,
        thickness: f.thickness,
        side: f.side,
        variant: 'table2',
      });
    }

    // Table1-spec Center Drain Pin (upgradeable Lv. 1..2 + Easy Mode halo + hit flash)
    ctx.save();
    const px = Math.round(engine.centerPin.x);
    const py = Math.round(engine.centerPin.y);
    const hit = engine.centerPin.flashMs > 0;
    const baseR = engine.state.getEffectiveCenterPinSpec().radius;
    const pinR = hit ? baseR + 1 : baseR;
    const pinLv = engine.state.shopStore.getModLevel('reinforcedPin');

    if (engine.state.easyMode) {
      const pulse = 0.4 + 0.25 * Math.sin(performance.now() * 0.006);
      ctx.strokeStyle = `rgba(110, 240, 155, ${pulse.toFixed(2)})`;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(px, py, pinR + 3.2, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = '#140504';
    ctx.beginPath();
    ctx.arc(px + 1, py + 2, pinR + 1, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#140504';
    ctx.beginPath();
    ctx.arc(px, py, pinR + 1.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = hit ? '#FFFFFF' : '#FF5A2E';
    ctx.beginPath();
    ctx.arc(px, py, pinR, 0, Math.PI * 2);
    ctx.fill();

    if (pinLv > 0 && !hit) {
      ctx.strokeStyle = PALETTE.YELLOW;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(px, py, pinR - 0.6, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.fillStyle = hit ? '#FF5A2E' : '#FFF6B8';
    ctx.fillRect(px - 1, py - 1, 2, 2);

    if (pinLv > 0) {
      const bx = px + pinR + 5;
      const by = py - 5;
      const bw = 18;
      const bh = 10;
      ctx.fillStyle = '#140504';
      ctx.fillRect(bx - 1, by - 1, bw + 2, bh + 2);
      ctx.fillStyle = '#2B100C';
      ctx.fillRect(bx, by, bw, bh);
      ctx.strokeStyle = PALETTE.YELLOW;
      ctx.lineWidth = 1;
      ctx.strokeRect(bx + 0.5, by + 0.5, bw - 1, bh - 1);
      for (let i = 0; i < 2; i++) {
        ctx.fillStyle = i < pinLv ? PALETTE.YELLOW : '#5E241A';
        ctx.fillRect(bx + 4 + i * 6, by + 3, 4, 4);
      }
    }
    ctx.restore();
  }

  private drawCenterVolcanoAndRoulette(
    ctx: CanvasRenderingContext2D,
    engine: Table2Engine,
    state: GameState,
    now: number,
  ): void {
    const vr = engine.volcanoRoulette;
    if (vr.phase === 'IDLE') return;

    const cx = vr.x;
    const cy = vr.y;
    const r = 52;
    const pulse = Math.floor(now / 150) % 2 === 0;

    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    if (vr.phase === 'ACTIVE' || vr.phase === 'MELTING' || vr.phase === 'ERUPTING') {
      // === BUBBLING CORE CALDERA IN THE CENTERPIECE EMBLEM ===
      if (vr.phase === 'ACTIVE' && vr.pullActive) {
        const pullWave = 58 + ((now * 0.06) % 28);
        ctx.strokeStyle = '#FFE066';
        ctx.lineWidth = 1.8;
        ctx.globalAlpha = 0.25 + vr.pullStrength * 0.5;
        ctx.beginPath();
        ctx.arc(cx, cy, pullWave, 0, Math.PI * 2);
        ctx.stroke();

        // Twin curved molten lava-pull wake streams tethering the captured trajectory into the caldera
        const bx = vr.pullBallX;
        const by = vr.pullBallY;
        const midX1 = (bx + cx) * 0.5 + (by - cy) * 0.16;
        const midY1 = (by + cy) * 0.5 - (bx - cx) * 0.16;
        const midX2 = (bx + cx) * 0.5 - (by - cy) * 0.12;
        const midY2 = (by + cy) * 0.5 + (bx - cx) * 0.12;
        ctx.save();
        ctx.globalAlpha = 0.4 + vr.pullStrength * 0.52;
        ctx.setLineDash([5, 5]);
        ctx.lineDashOffset = -(now * 0.08);
        ctx.strokeStyle = '#FF9F1C';
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.quadraticCurveTo(midX1, midY1, cx, cy);
        ctx.stroke();
        ctx.strokeStyle = '#FFF6B8';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.quadraticCurveTo(midX2, midY2, cx, cy);
        ctx.stroke();
        ctx.restore();
      }
      ctx.strokeStyle = pulse ? '#FFF6B8' : '#FF6B35';
      ctx.lineWidth = vr.phase === 'ACTIVE' ? 2.8 : 3.6;
      ctx.globalAlpha = vr.phase === 'ACTIVE' ? 0.88 : 1;
      ctx.beginPath();
      ctx.arc(cx, cy, r + 4, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;

      // Craggy dark basalt core crater rim ring
      ctx.fillStyle = '#140504';
      ctx.beginPath();
      ctx.arc(cx, cy, r + 2, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.clip();

      // Deep molten caldera backdrop
      ctx.fillStyle = vr.flashMs > 0 ? '#7A200E' : '#3B0D06';
      ctx.fillRect(cx - r, cy - r, r * 2, r * 2);

      // Concentric glowing magma rings
      const lavaRings = [46, 36, 25, 14];
      const lavaColors = ['#66160A', '#A82810', '#D9411A', '#FF7A22'];
      for (let i = 0; i < lavaRings.length; i++) {
        const wobble = Math.sin(vr.spinPhase * 2.1 + i * 1.5) * 1.6;
        ctx.fillStyle = lavaColors[i];
        ctx.beginPath();
        ctx.arc(cx, cy, lavaRings[i] + wobble, 0, Math.PI * 2);
        ctx.fill();
      }

      // 4 Rotating Convection Magma Currents spiraling into caldera core
      for (let arm = 0; arm < 4; arm++) {
        const baseAng = vr.spinPhase + (arm * Math.PI) / 2;
        const isMain = arm % 2 === 0;
        ctx.strokeStyle = isMain ? '#FFA93A' : '#E04D1F';
        ctx.lineWidth = isMain ? 4.0 : 2.8;
        ctx.beginPath();
        for (let step = 0; step <= 20; step++) {
          const f = step / 20;
          const rad = 7 + f * (r - 7);
          const ang = baseAng - f * 2.35;
          const px = cx + Math.cos(ang) * rad;
          const py = cy + Math.sin(ang) * rad;
          if (step === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();

        if (isMain) {
          ctx.strokeStyle = '#FFF6B8';
          ctx.globalAlpha = 0.65;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          for (let step = 3; step <= 16; step++) {
            const f = step / 20;
            const rad = 7 + f * (r - 7);
            const ang = baseAng + 0.14 - f * 2.35;
            const px = cx + Math.cos(ang) * rad;
            const py = cy + Math.sin(ang) * rad;
            if (step === 3) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.stroke();
          ctx.globalAlpha = 1;
        }
      }

      // Bubbling magma blisters popping across the lava surface
      for (let b = 0; b < 6; b++) {
        const bPhase = ((now * 0.0014 + b * 0.19) % 1);
        const bAng = b * 1.05 + vr.spinPhase * 0.35;
        const bDist = 14 + ((b * 13) % 28);
        const bx = cx + Math.cos(bAng) * bDist;
        const by = cy + Math.sin(bAng) * bDist;
        const bRad = 2.0 + Math.sin(bPhase * Math.PI) * 3.4;
        ctx.fillStyle = bPhase > 0.72 ? '#FFF6B8' : '#FFB84D';
        ctx.globalAlpha = (1 - bPhase * 0.65) * 0.85;
        ctx.beginPath();
        ctx.arc(bx, by, bRad, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // Incandescent molten core core eye
      const coreGrad = ctx.createRadialGradient(cx, cy, 1, cx, cy, 13);
      coreGrad.addColorStop(0, '#FFFCE0');
      coreGrad.addColorStop(0.55, '#FFD147');
      coreGrad.addColorStop(1, '#FF5A1F');
      ctx.fillStyle = coreGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, 11.5, 0, Math.PI * 2);
      ctx.fill();

      // Pinball spiraling down and melting into incandescent lava!
      const capBody = vr.ballBody ?? engine.ball;
      if (vr.ballCaptured && (vr.phase === 'MELTING' || vr.phase === 'ERUPTING')) {
        const capInst = engine.balls.find((b) => b.body === capBody);
        const bx = capBody.position.x;
        const by = capBody.position.y;
        const scale = Math.max(0.32, 1 - vr.ballDepth * 0.68);
        ctx.save();
        ctx.translate(bx, by);
        ctx.scale(scale, scale);
        ctx.translate(-bx, -by);
        drawPinball(ctx, {
          x: bx,
          y: by,
          vx: 0,
          vy: 0,
          ballRoll: capInst?.roll ?? engine.ballRoll,
          theme: state.getBallColorTheme(),
          elevatedOnRamp: false,
        });
        if (vr.ballDepth > 0.08) {
          // Molten orange-gold heat melt wash submerging the Pinball into the magma
          ctx.fillStyle = vr.ballDepth > 0.68 ? '#FF9F1C' : '#FF5A1F';
          ctx.globalAlpha = Math.min(0.84, vr.ballDepth * 0.84);
          ctx.beginPath();
          ctx.arc(bx, by, 9, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#FFF6B8';
          ctx.globalAlpha = Math.min(0.9, vr.ballDepth);
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.arc(bx, by, 8.5 + (1 - vr.ballDepth) * 3, 0, Math.PI * 2);
          ctx.stroke();
          ctx.globalAlpha = 1;
        }
        ctx.restore();
      }

      // Flying core ember sparks
      for (const em of vr.embers) {
        ctx.globalAlpha = Math.max(0, Math.min(1, em.lifeMs / em.maxLifeMs));
        ctx.fillStyle = em.color;
        ctx.beginPath();
        ctx.arc(em.x, em.y, em.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // Explosive white-gold lava geyser burst ring on ERUPTING!
      if (vr.phase === 'ERUPTING') {
        const burstProg = Math.min(1, vr.timerMs / 240);
        ctx.strokeStyle = '#FFF6B8';
        ctx.lineWidth = 3.8 * (1 - burstProg * 0.45);
        ctx.globalAlpha = 1 - burstProg * 0.45;
        ctx.beginPath();
        ctx.arc(cx, cy, 12 + burstProg * 40, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }

      ctx.restore();

      if (vr.phase === 'ACTIVE') {
        drawPixelText(
          ctx,
          pulse ? 'ROULETTE' : 'CORE',
          cx,
          cy - 32,
          pulse ? PALETTE.WHITE : '#FFE066',
          1,
          'center',
          '#140504',
        );
      }

      ctx.restore();
      return;
    }

    // === ROULETTE & REVEAL PHASE: 9/10-SLICE RETRO specimen BONUS WHEEL ===
    const options = engine.getActiveVolcanoOptions();
    const count = options.length;
    const slice = (Math.PI * 2) / count;
    const isReveal = vr.phase === 'REVEAL';

    ctx.fillStyle = '#120504';
    ctx.beginPath();
    ctx.arc(cx, cy, r + 5.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = isReveal ? (pulse ? PALETTE.WHITE : '#FFE066') : '#B86B2E';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(cx, cy, r + 4, 0, Math.PI * 2);
    ctx.stroke();

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(vr.wheelAngle);

    for (let i = 0; i < count; i++) {
      const opt = options[i];
      const a0 = i * slice - slice * 0.5;
      const a1 = a0 + slice;
      const isWinner = isReveal && i === vr.selectedIndex;

      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, r, a0, a1);
      ctx.closePath();
      ctx.fillStyle = isWinner && pulse ? PALETTE.WHITE : opt.color;
      ctx.fill();
      ctx.strokeStyle = '#140504';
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
        isWinner && pulse ? '#140504' : PALETTE.WHITE,
        1,
        'center',
        isWinner && pulse ? undefined : '#140504',
      );
      ctx.restore();

      const px = Math.cos(a0) * (r - 3.5);
      const py = Math.sin(a0) * (r - 3.5);
      ctx.fillStyle = '#FFE066';
      ctx.strokeStyle = '#140504';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(px, py, 2.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();

    // Center Cyber-Tactical Energy Core hub cap
    drawCyberRouletteHub(ctx, cx, cy, 13.5, state.getBallColorTheme().id, {
      outlineColor: '#140504',
      pulseHighlight: isReveal && pulse,
    });

    // Fixed Top Golden Pointer Triangle
    ctx.beginPath();
    ctx.moveTo(cx, cy - r + 7);
    ctx.lineTo(cx - 8, cy - r - 9);
    ctx.lineTo(cx + 8, cy - r - 9);
    ctx.closePath();
    ctx.fillStyle = isReveal && pulse ? PALETTE.WHITE : '#FFE066';
    ctx.fill();
    ctx.strokeStyle = '#140504';
    ctx.lineWidth = 1.8;
    ctx.stroke();

    // First-tap flipper brake prompt above the pointer
    if (!isReveal) {
      drawPixelText(
        ctx,
        vr.brakeUsed ? 'BRAKED!' : 'FLIPPER: SLOW',
        cx,
        cy - r - 20,
        vr.brakeUsed ? '#FFE066' : pulse ? PALETTE.WHITE : '#FF9F1C',
        0.9,
        'center',
        '#140504',
      );
    }

    // Crisp Live Prize Readout Pill below wheel (fits cleanly above y=544 Heat Gauge)
    const activeOpt = options[vr.currentIndex] ?? options[0];
    const pillW = 86;
    const pillH = 15;
    const pillX = Math.round(cx - pillW / 2);
    const pillY = Math.round(cy + r + 4);
    ctx.fillStyle = '#140504';
    ctx.fillRect(pillX - 1, pillY - 1, pillW + 2, pillH + 2);
    ctx.fillStyle = isReveal ? (pulse ? '#FFE066' : activeOpt.color) : '#240A06';
    ctx.fillRect(pillX, pillY, pillW, pillH);
    ctx.strokeStyle = isReveal ? PALETTE.WHITE : activeOpt.color;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(pillX + 0.5, pillY + 0.5, pillW - 1, pillH - 1);
    drawPixelText(
      ctx,
      activeOpt.label,
      cx,
      pillY + 4,
      isReveal && pulse ? '#140504' : PALETTE.WHITE,
      1,
      'center',
      isReveal && pulse ? undefined : '#140504',
    );

    ctx.restore();
  }

  private drawFireCatchEncounter(
    ctx: CanvasRenderingContext2D,
    engine: Table2Engine,
    _state: GameState,
    now: number,
  ): void {
    const fc = engine.fireCatch;
    if (fc.phase === 'IDLE' || !fc.spec) return;

    const spec = fc.spec;
    drawCaptureEncounterFrame(ctx, {
      cx: fc.x,
      cy: fc.y,
      phase: fc.phase,
      phaseTimerMs: fc.phaseTimerMs,
      timeRemainingMs: fc.timeRemainingMs,
      durationMs: fc.durationMs,
      hits: fc.hits,
      maxHits: fc.hitsRequired,
      isRetry: fc.isRetry,
      isVariant: fc.isVariant,
      alreadyCaught: fc.alreadyCaught,
      speciesName: spec.name,
      flashMs: fc.flashMs,
      recoilMs: fc.recoilMs,
      wobbleAngle: fc.wobbleAngle,
      catchBallTheme: fc.catchBallTheme,
      outlineColor: '#140504',
      accentColor: '#FF8C32',
      accentRgb: '255, 140, 50',
      pipDimColor: '#4E1F17',
      nowMs: now,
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

  private drawFireSkywayBoss(
    ctx: CanvasRenderingContext2D,
    engine: Table2Engine,
    now: number,
  ): void {
    const fb = engine.fireBoss;
    const isCrestNode = fb.species === 't2_13';
    const flash = fb.flashMs > 0 && Math.floor(now / 45) % 2 === 0;
    const recoilY = fb.recoilMs > 0 ? -Math.sin((fb.recoilMs / 180) * Math.PI) * 5 : 0;
    const flap = Math.sin(fb.wingPhase);
    const flicker = Math.sin(now * 0.028);

    ctx.save();
    ctx.translate(Math.round(fb.x), Math.round(fb.y + recoilY));

    // Soft volcanic heat aura under boss
    ctx.save();
    ctx.globalAlpha = fb.isVariant ? 0.38 : isCrestNode ? 0.34 : 0.24;
    ctx.fillStyle = fb.isVariant ? '#FFF29C' : isCrestNode ? '#FFE066' : '#FF5722';
    ctx.beginPath();
    ctx.ellipse(0, 6, 30, 18, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    const spec = TABLE2_SPECIMEN_BY_ID[fb.species];
    drawSpecimenSprite(ctx, spec, {
      x: 0,
      y: 1,
      scale: 1.52,
      isVariant: fb.isVariant,
      silhouette: false,
      wingFlap: flap,
      flameFlicker: flicker,
      flashWhite: flash,
    });

    if (fb.isVariant && Math.floor(now / 160) % 2 === 0) {
      ctx.fillStyle = '#FFF6B8';
      ctx.fillRect(-25, -20, 3, 3);
      ctx.fillRect(22, -14, 3, 3);
    }

    // === Boss Name, Countdown & Segmented 8-HP Bar ===
    const barW = 54;
    const barH = 6;
    const barX = -barW / 2;
    const barY = -34;
    const clock = formatTimerClock(fb.timeRemainingMs, 0);
    const titlePrefix = fb.isVariant ? '* ' : '';
    const title = `${titlePrefix}${isCrestNode ? 'CRESTNODE' : 'TABLEBOSS2'} ${clock}`;

    drawPixelText(
      ctx,
      title,
      0,
      barY - 9,
      fb.isVariant ? '#FFF6B8' : isCrestNode ? '#FFF29C' : '#FFB84D',
      1,
      'center',
      PALETTE.BLACK,
    );

    // HP Bar Frame
    ctx.fillStyle = '#160806';
    ctx.fillRect(barX - 1, barY - 1, barW + 2, barH + 2);
    ctx.fillStyle = '#2B100C';
    ctx.fillRect(barX, barY, barW, barH);

    // Segmented HP blocks
    const segGap = 1;
    const segW = (barW - segGap * (fb.maxHp - 1)) / fb.maxHp;
    for (let i = 0; i < fb.maxHp; i++) {
      if (i < fb.hp) {
        ctx.fillStyle = flash
          ? '#FFFFFF'
          : fb.hp <= 2
            ? '#FF3B30'
            : isCrestNode
              ? '#FFE066'
              : '#FF7B25';
        ctx.fillRect(barX + i * (segW + segGap), barY, segW, barH);
      }
    }

    ctx.restore();
  }

  private drawEmberInterceptFX(ctx: CanvasRenderingContext2D, engine: Table2Engine, _now: number): void {
    const oz = engine.rescueBoost;
    if (oz.armed && !oz.orbActive) {
      const py = Math.max(245, Math.min(730, Math.round(engine.ball.position.y)));
      ctx.fillStyle = 'rgba(42, 12, 8, 0.9)';
      ctx.strokeStyle = '#FFB84D';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect(236, py - 12, 76, 22, 4);
      ctx.fill();
      ctx.stroke();
      drawPixelText(ctx, 'TAP!', 274, py - 9, '#FFF29C', 1, 'center', PALETTE.BLACK);
      drawPixelText(ctx, 'EMBER!', 274, py + 1, '#FF9F1C', 1, 'center', PALETTE.BLACK);
    }
    if (oz.orbActive) {
      ctx.fillStyle = '#FF6B35';
      ctx.beginPath();
      ctx.arc(oz.orbX, oz.orbY, 7.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFF6B8';
      ctx.beginPath();
      ctx.arc(oz.orbX, oz.orbY, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}
