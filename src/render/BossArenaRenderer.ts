import { PALETTE, TABLE_THEMES } from '../config/palette';
import type { BossArenaEngine } from '../game/BossArenaEngine';
import {
  ARENA_HEIGHT,
  ARENA_TOP,
  ARENA_WIDTH,
  ELECTRIC_CEILING_PRONGS,
  ELECTRIC_WALL_STUDS,
  FIRE_WALL_STUDS,
  GRASS_WALL_STUDS,
  STEEL_WALL_STUDS,
} from '../game/BossArenaEngine';
import type { GameState } from '../game/GameState';
import { drawPinball } from './BallRenderer';
import {
  drawTable5BossSprite,
  ArenaSparkField,
  resolveTable5BossPose,
} from './Table5BossSprite';
import {
  ArenaEmberField,
  drawTable2BossBossSprite,
  TABLE2_BOSS_DRAW_H,
  TABLE2_BOSS_DRAW_W,
  resolveTable2BossPose,
} from './Table2BossSprite';
import {
  drawTable4BossBossSprite,
  preloadTable4BossBossSprite,
  resolveTable4BossPose,
  TABLE4_BOSS_DRAW_H,
  TABLE4_BOSS_DRAW_W,
} from './Table4BossSprite';
import {
  ArenaDataMoteField,
  drawTable3BossSprite,
  preloadTable3BossSprite,
  resolveTable3BossPose,
  TABLE3_BOSS_DRAW_H,
  TABLE3_BOSS_DRAW_W,
} from './Table3BossSprite';
import { drawCrispFlipper } from './FlipperRenderer';
import { drawPixelText, formatTimerClock } from './PixelFont';

export class BossArenaRenderer {
  private fireCalderaStaticCache: HTMLCanvasElement | null = null;
  private readonly calderaEmbers = new ArenaEmberField();
  private readonly dfirDataMotes = new ArenaDataMoteField();
  private grassTempleStaticCache: HTMLCanvasElement | null = null;
  private steelFoundryStaticCache: HTMLCanvasElement | null = null;
  private steelForgeSparks = new ArenaSparkField();
  private steelLastBackdropMs = 0;
  private reducedMotionQuery: MediaQueryList | null = null;
  private onReducedMotionChange: ((e: MediaQueryListEvent) => void) | null = null;
  private reducedMotion = false;

  constructor() {
    preloadTable3BossSprite();
    preloadTable4BossBossSprite();
  }

  private isReducedMotion(): boolean {
    if (!this.reducedMotionQuery && typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      try {
        const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
        this.reducedMotionQuery = mq;
        this.reducedMotion = mq.matches;
        this.onReducedMotionChange = (e: MediaQueryListEvent): void => {
          this.reducedMotion = e.matches;
        };
        if (typeof mq.addEventListener === 'function') {
          mq.addEventListener('change', this.onReducedMotionChange);
        }
      } catch {
        this.reducedMotion = false;
      }
    }
    return this.reducedMotion;
  }

  destroy(): void {
    if (
      this.reducedMotionQuery &&
      this.onReducedMotionChange &&
      typeof this.reducedMotionQuery.removeEventListener === 'function'
    ) {
      this.reducedMotionQuery.removeEventListener('change', this.onReducedMotionChange);
    }
    this.reducedMotionQuery = null;
    this.onReducedMotionChange = null;
  }

  render(ctx: CanvasRenderingContext2D, arena: BossArenaEngine, state: GameState): void {
    const cfg = arena.config;
    if (!cfg) return;
    const p = cfg.palette;
    const isFire = cfg.tableId === 'table2';
    const isElectric = cfg.tableId === 'table3';
    const isWater = cfg.tableId === 'table1';
    const isGrass = cfg.tableId === 'table4';
    const isSteel = cfg.tableId === 'table5';
    const now = performance.now();

    ctx.save();

    // 1. Deep subterranean cavern backdrop
    if (isElectric) {
      this.drawElectricVaultBackdrop(ctx, arena, p, now);
    } else if (isFire) {
      this.drawFireCalderaBackdrop(ctx, arena, p, now);
    } else if (isWater) {
      this.drawWaterCavernBackdrop(ctx, arena, p, now);
    } else if (isGrass) {
      this.drawGrassTempleBackdrop(ctx, arena, p, now);
    } else if (isSteel) {
      this.drawSteelFoundryBackdrop(ctx, arena, p, now);
    } else {
      const bg = ctx.createLinearGradient(0, ARENA_TOP, 0, ARENA_HEIGHT);
      bg.addColorStop(0, p.backdropTop);
      bg.addColorStop(0.55, p.backdropBottom);
      bg.addColorStop(1, isFire ? '#100302' : '#04121E');
      ctx.fillStyle = bg;
      ctx.fillRect(0, ARENA_TOP, ARENA_WIDTH, ARENA_HEIGHT - ARENA_TOP);

      // Ceiling light shaft (sunlit cavern exit for water, molten caldera chimney glow for fire)
      const exitBright = arena.phase === 'VICTORY' ? 0.52 : 0.18;
      const shaftGrad = ctx.createLinearGradient(180, ARENA_TOP + 34, 180, 320);
      shaftGrad.addColorStop(
        0,
        isFire ? `rgba(255, 132, 48, ${exitBright})` : `rgba(110, 245, 255, ${exitBright})`,
      );
      shaftGrad.addColorStop(1, isFire ? 'rgba(255, 80, 24, 0)' : 'rgba(110, 245, 255, 0)');
      ctx.fillStyle = shaftGrad;
      ctx.beginPath();
      ctx.moveTo(148, ARENA_TOP + 42);
      ctx.lineTo(212, ARENA_TOP + 42);
      ctx.lineTo(258, 320);
      ctx.lineTo(102, 320);
      ctx.closePath();
      ctx.fill();

      // Cavern / caldera floor contour
      ctx.fillStyle = p.floorColor;
      ctx.beginPath();
      ctx.ellipse(180, 420, 152, 165, 0, 0, Math.PI * 2);
      ctx.fill();

      // Drifting ambient cavern particles (bubbles/spores for water, rising glowing volcanic embers for fire)
      for (let i = 0; i < 14; i++) {
        const bx = 36 + ((i * 53 + Math.sin(now * 0.0012 + i) * 14) % 288);
        const speed = isFire ? 0.024 + (i % 3) * 0.009 : 0.018 + (i % 3) * 0.007;
        const by = ARENA_HEIGHT - 30 - ((now * speed + i * 47) % 490);
        ctx.fillStyle = isFire
          ? i % 2 === 0
            ? 'rgba(255, 160, 56, 0.34)'
            : 'rgba(255, 232, 130, 0.24)'
          : i % 2 === 0
            ? 'rgba(95, 242, 255, 0.22)'
            : 'rgba(165, 250, 255, 0.15)';
        ctx.beginPath();
        ctx.arc(bx, by, 1.3 + (i % 3) * 0.55, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 2. Sculpted rocky cavern walls
    if (isElectric) {
      this.drawElectricVaultWalls(ctx, arena, p, now);
    } else if (isFire) {
      this.drawFireCalderaWalls(ctx, arena, p, now);
    } else if (isWater) {
      this.drawWaterCavernWalls(ctx, arena, p, now);
    } else if (isGrass) {
      this.drawGrassTempleWalls(ctx, arena, p, now);
    } else if (isSteel) {
      this.drawSteelFoundryWalls(ctx, arena, p, now);
    } else {
      this.drawCavernWalls(ctx, arena, p, now);
    }

    // 3. Swirling Whirlpool / Briar Vortex Currents / Steel Magnetic Polarity Surge
    if (isElectric) {
      this.drawElectricWhirlpools(ctx, arena, p, now);
    } else if (isGrass) {
      this.drawGrassBriarVortices(ctx, arena, p, now);
    } else if (isSteel) {
      this.drawSteelMagSurgeFX(ctx, arena, p, now);
    } else if (arena.boss.whirlpoolActiveMs > 0) {
      this.drawWhirlpools(ctx, arena, p, now);
    }

    // 4. Phase 2 PowerSlam Slam Telegraph & Expanding Shockwave Ring + Fireball Orbs
    this.drawPowerSlamFX(ctx, arena, p, now);
    this.drawFireballs(ctx, arena, now);

    // 5. Twin Pillars
    if (isElectric) {
      this.drawElectricPillars(ctx, arena, p, now);
    } else if (isFire) {
      this.drawFireMagmaPillars(ctx, arena, p, now);
    } else if (isWater) {
      this.drawWaterRubyPillars(ctx, arena, p, now);
    } else if (isGrass) {
      this.drawGrassRunePillars(ctx, arena, p, now);
    } else if (isSteel) {
      this.drawSteelAnvilPillars(ctx, arena, p, now);
    } else {
      this.drawPillars(ctx, arena, p, now);
    }

    // 6. Glowing Cave-Floor Auto-Relaunch Pads
    if (isFire) {
      this.drawFireRelaunchVents(ctx, arena, p, now);
    } else if (isWater) {
      this.drawWaterRelaunchGeyser(ctx, arena, p, now);
    } else if (isGrass) {
      this.drawGrassRelaunchVents(ctx, arena, p, now);
    } else if (isSteel) {
      this.drawSteelRelaunchVents(ctx, arena, p, now);
    } else {
      this.drawRelaunchGeyser(ctx, arena, p, now);
    }

    // 7. Giant Patrolling Boss (dispatched by speciesId for multi-table reuse!)
    if (cfg.bossArchetypeId === 'boss1') {
      this.drawAbyssalBoss1Core(ctx, arena, p, now);
    } else if (cfg.bossArchetypeId === 'boss2') {
      this.drawVolcanicTable2Boss(ctx, arena, p, now);
    } else if (cfg.bossArchetypeId === 'boss3') {
      this.drawVoltBoss3Core(ctx, arena, p, now);
    } else if (cfg.bossArchetypeId === 'boss4') {
      this.drawOvergrownTable4Boss(ctx, arena, p, now);
    } else if (cfg.bossArchetypeId === 'boss5') {
      this.drawSteelBurrowFX(ctx, arena, now);
      this.drawTable5Boss(ctx, arena, p, now);
    }

    // 8. Bottom Flippers & Center Drain Pin
    this.drawFlippers(ctx, arena);
    this.drawCenterPin(ctx, arena, state);

    // 9. Pinballs (drawn using active Ball Stage theme)
    if (arena.relaunchTimerMs <= 0) {
      this.drawArenaBall(ctx, arena, state);
    }
    for (const eb of arena.extraBalls) {
      drawPinball(ctx, {
        x: eb.body.position.x,
        y: eb.body.position.y,
        vx: eb.body.velocity.x,
        vy: eb.body.velocity.y,
        ballRoll: eb.roll,
        theme: state.getBallColorTheme(),
        elevatedOnRamp: false,
      });
    }

    // 9a. Grass Vine Grab coils overlay (wraps tightly around held Pinball)
    if (isGrass && arena.vineGrab.phase === 'HOLDING') {
      this.drawGrassVineHoldCoils(ctx, arena, now);
    }

    // 9b. Directional impact, guard-clang, pillar-shatter, and 2X crit spark particles
    for (const sp of arena.sparks) {
      const alpha = Math.max(0, Math.min(1, sp.lifeMs / 240));
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = sp.color;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, sp.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 9c. Table-specific arena reactive FX
    if (isElectric) {
      this.drawElectricChargeFX(ctx, arena);
    } else if (isFire) {
      this.drawFireVolcanoFX(ctx, arena, now);
    } else if (isWater) {
      this.drawWaterCavernFX(ctx, arena, now);
    } else if (isGrass) {
      this.drawGrassCanopyFX(ctx, arena, now);
    } else if (isSteel) {
      this.drawSteelFoundryEmblems(ctx, arena, now);
    }

    // 10. Floating damage / status pops
    for (const pop of arena.floatingPops) {
      const alpha = Math.max(0, Math.min(1, pop.lifeMs / 350));
      ctx.save();
      ctx.globalAlpha = alpha;
      drawPixelText(ctx, pop.text, Math.round(pop.x), Math.round(pop.y), pop.color, 1, 'center', PALETTE.BLACK);
      ctx.restore();
    }

    // 11. Top Cavern Boss HUD (Title, 12-segment HP bar, & 60s countdown timer)
    this.drawBossHud(ctx, arena, p);

    // 12. Victory / Timeout Overlay Banner
    if (arena.phase === 'VICTORY' || arena.phase === 'TIMEOUT') {
      ctx.fillStyle = isFire ? 'rgba(24, 6, 4, 0.78)' : 'rgba(4, 14, 26, 0.72)';
      ctx.fillRect(28, 300, 304, 62);
      ctx.strokeStyle = arena.phase === 'VICTORY' ? '#FFE066' : '#FF7070';
      ctx.lineWidth = 2;
      ctx.strokeRect(28, 300, 304, 62);
      drawPixelText(
        ctx,
        arena.phase === 'VICTORY'
          ? `${cfg.bossName} DEFEATED!`
          : arena.resetByDrains
            ? 'BOSS RESET! 3 DRAINS'
            : `${cfg.bossName} ESCAPED!`,
        180,
        314,
        arena.phase === 'VICTORY' ? '#FFE066' : '#FF8A8A',
        1,
        'center',
        PALETTE.BLACK,
      );
      drawPixelText(
        ctx,
        arena.phase === 'VICTORY'
          ? `+${cfg.victoryScore.toLocaleString()} PTS  +${cfg.victoryMoney}P`
          : arena.resetByDrains
            ? 'FULL HP RESTORED - RETURNING...'
            : 'RETURNING TO MAIN TABLE...',
        180,
        336,
        PALETTE.WHITE,
        1,
        'center',
        PALETTE.BLACK,
      );
    }

    // 13. Swirling Abyssal Vortex Warp Transition (ENTERING / EXITING)
    if (arena.phase === 'ENTERING' || arena.phase === 'EXITING') {
      this.drawVortexTransition(ctx, arena, p, now);
    }

    ctx.restore();
  }

  private drawElectricVaultBackdrop(
    ctx: CanvasRenderingContext2D,
    arena: BossArenaEngine,
    p: NonNullable<BossArenaEngine['config']>['palette'],
    now: number,
  ): void {
    const ec = arena.electricCircuit;
    const bg = ctx.createLinearGradient(0, ARENA_TOP, 0, ARENA_HEIGHT);
    bg.addColorStop(0, '#09101E');
    bg.addColorStop(0.5, '#0D172B');
    bg.addColorStop(1, '#070D19');
    ctx.fillStyle = bg;
    ctx.fillRect(0, ARENA_TOP, ARENA_WIDTH, ARENA_HEIGHT - ARENA_TOP);

    // Subtle deep circular vault bay floor contour
    ctx.fillStyle = '#0A1324';
    ctx.beginPath();
    ctx.ellipse(180, 420, 154, 178, 0, 0, Math.PI * 2);
    ctx.fill();

    // Crisp translucent slate-teal center spotlight shaft onto Boss3Core
    const overloadBoost = Math.min(1, ec.bossOverloadMs / 420);
    const exitBright = arena.phase === 'VICTORY' ? 0.42 : 0.16 + overloadBoost * 0.14;
    const shaftGrad = ctx.createLinearGradient(180, ARENA_TOP + 36, 180, 290);
    shaftGrad.addColorStop(0, `rgba(92, 168, 196, ${exitBright})`);
    shaftGrad.addColorStop(0.75, `rgba(56, 112, 138, ${exitBright * 0.55})`);
    shaftGrad.addColorStop(1, 'rgba(36, 78, 102, 0)');
    ctx.fillStyle = shaftGrad;
    ctx.beginPath();
    ctx.moveTo(148, ARENA_TOP + 40);
    ctx.lineTo(212, ARENA_TOP + 40);
    ctx.lineTo(256, 292);
    ctx.quadraticCurveTo(180, 260, 104, 292);
    ctx.closePath();
    ctx.fill();

    // Helper: draw PCB circuit trace + circular terminal pad, lighting up with traveling current on hit
    const drawTrace = (
      pts: readonly [number, number][],
      pulseMs: number,
      maxMs: number,
      goldAccent = false,
    ): void => {
      const active = Math.min(1, pulseMs / maxMs);
      ctx.save();
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      // Base recessed slate trace
      ctx.strokeStyle = active > 0.01 ? 'rgba(42, 86, 128, 0.95)' : 'rgba(34, 52, 82, 0.72)';
      ctx.lineWidth = active > 0.01 ? 2.1 : 1.4;
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
      ctx.stroke();

      // Energized glowing pulse trace
      if (active > 0.01) {
        const pulseCol = goldAccent ? '#FFE066' : '#5CE1E6';
        ctx.globalAlpha = 0.25 + active * 0.65;
        ctx.strokeStyle = pulseCol;
        ctx.lineWidth = 3.2;
        ctx.stroke();

        ctx.globalAlpha = Math.min(1, active * 1.1);
        ctx.strokeStyle = '#E8FFFF';
        ctx.lineWidth = 1.2;
        ctx.setLineDash([7, 9]);
        ctx.lineDashOffset = -(now * 0.14);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // Circular terminal pad node at last point
      const end = pts[pts.length - 1];
      ctx.globalAlpha = active > 0.01 ? 0.95 : 0.7;
      ctx.fillStyle = active > 0.01 ? (goldAccent ? '#FFE066' : '#5CE1E6') : '#0A1324';
      ctx.strokeStyle = active > 0.01 ? '#FFFFFF' : 'rgba(54, 82, 122, 0.85)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(end[0], end[1], active > 0.01 ? 2.6 : 2.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    };

    const leftWallP = Math.max(ec.leftWallMs, ec.leftCoilMs * 0.7);
    const rightWallP = Math.max(ec.rightWallMs, ec.rightCoilMs * 0.7);
    const leftVortexP = Math.max(ec.vortexSurgeMs[0], ec.leftCoilMs * 0.65);
    const rightVortexP = Math.max(ec.vortexSurgeMs[1], ec.rightCoilMs * 0.65);

    // Upper dome diagonal PCB traces (left & right mirrored)
    drawTrace([[58, 178], [76, 196], [102, 196]], ec.ceilingProngFlashMs[0], 440);
    drawTrace([[36, 206], [64, 206], [76, 218], [104, 218]], leftWallP, 420);
    drawTrace([[26, 228], [52, 228], [64, 238], [88, 238]], leftWallP, 420, true);

    drawTrace([[302, 178], [284, 196], [258, 196]], ec.ceilingProngFlashMs[7], 440);
    drawTrace([[324, 206], [296, 206], [284, 218], [256, 218]], rightWallP, 420);
    drawTrace([[334, 228], [308, 228], [296, 238], [272, 238]], rightWallP, 420, true);

    // Coil-to-vortex & coil-to-wall conduit traces
    drawTrace([[74, 316], [74, 336], [88, 350]], leftVortexP, 520);
    drawTrace([[48, 290], [34, 290], [22, 318]], ec.leftCoilMs, 520, true);
    drawTrace([[286, 316], [286, 336], [272, 350]], rightVortexP, 520);
    drawTrace([[312, 290], [326, 290], [338, 318]], ec.rightCoilMs, 520, true);

    // Mid-to-lower side wall capacitor traces
    drawTrace([[26, 358], [46, 358], [64, 376]], leftVortexP, 480);
    drawTrace([[24, 412], [50, 412], [68, 430], [72, 462]], ec.leftWallMs, 420);
    drawTrace([[58, 438], [40, 456], [40, 492], [22, 512]], ec.leftWallMs, 420, true);

    drawTrace([[334, 358], [314, 358], [296, 376]], rightVortexP, 480);
    drawTrace([[336, 412], [310, 412], [292, 430], [288, 462]], ec.rightWallMs, 420);
    drawTrace([[302, 438], [320, 456], [320, 492], [338, 512]], ec.rightWallMs, 420, true);

    // Recessed industrial louver vent panels on left & right walls above both coils
    for (const [vx, litMs] of [
      [33, ec.leftCoilMs],
      [313, ec.rightCoilMs],
    ] as const) {
      const lit = litMs > 0;
      ctx.fillStyle = lit ? '#1F3A54' : '#131E33';
      ctx.fillRect(vx, 246, 14, 24);
      ctx.strokeStyle = lit ? '#5CE1E6' : '#263856';
      ctx.lineWidth = 1;
      ctx.strokeRect(vx + 0.5, 246.5, 13, 23);
      for (let slot = 0; slot < 4; slot++) {
        const sy = 250 + slot * 5;
        ctx.fillStyle = lit ? '#8FF6FF' : '#2B3F60';
        ctx.fillRect(vx + 2, sy, 6, 2);
        ctx.fillRect(vx + 10, sy, 2, 2);
      }
    }

    // Drifting ambient forensic telemetry data motes (capped, zero shadowBlur)
    this.dfirDataMotes.updateAndDraw(
      ctx,
      ARENA_WIDTH,
      ARENA_TOP,
      ARENA_HEIGHT - ARENA_TOP,
      now,
      this.isReducedMotion(),
      overloadBoost,
    );
    void p;
  }

  private drawElectricVaultWalls(
    ctx: CanvasRenderingContext2D,
    arena: BossArenaEngine,
    p: NonNullable<BossArenaEngine['config']>['palette'],
    now: number,
  ): void {
    const ec = arena.electricCircuit;
    ctx.save();

    // Outer steel-navy vault shell
    ctx.fillStyle = '#131C30';
    ctx.beginPath();
    ctx.moveTo(0, ARENA_TOP);
    ctx.lineTo(ARENA_WIDTH, ARENA_TOP);
    ctx.lineTo(ARENA_WIDTH, ARENA_HEIGHT);
    ctx.lineTo(342, ARENA_HEIGHT);
    ctx.lineTo(342, 225);
    for (let i = arena.archPoints.length - 1; i >= 0; i--) {
      ctx.lineTo(arena.archPoints[i].x, arena.archPoints[i].y);
    }
    ctx.lineTo(18, 225);
    ctx.lineTo(18, ARENA_HEIGHT);
    ctx.lineTo(0, ARENA_HEIGHT);
    ctx.closePath();
    ctx.fill();

    // Subtle darkened pocket triangles beneath the angled lower flipper ledges
    ctx.fillStyle = '#090F1D';
    ctx.beginPath();
    ctx.moveTo(18, 486);
    ctx.lineTo(115, 566);
    ctx.lineTo(115, ARENA_HEIGHT);
    ctx.lineTo(18, ARENA_HEIGHT);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(342, 486);
    ctx.lineTo(245, 566);
    ctx.lineTo(245, ARENA_HEIGHT);
    ctx.lineTo(342, ARENA_HEIGHT);
    ctx.closePath();
    ctx.fill();

    // Twin sleek blue-steel arch & outer side rails matching reference frame (true ellipse normal for seamless shoulder join)
    const traceOuterFrame = (inset: number): void => {
      const rx2 = 162 * 162;
      const ry2 = 117 * 117;
      ctx.beginPath();
      ctx.moveTo(18 - inset, ARENA_HEIGHT);
      ctx.lineTo(18 - inset, 225);
      for (const pt of arena.archPoints) {
        const nx = (pt.x - 180) / rx2;
        const ny = (pt.y - 225) / ry2;
        const mag = Math.hypot(nx, ny) || 1;
        ctx.lineTo(pt.x + (nx / mag) * inset, pt.y + (ny / mag) * inset);
      }
      ctx.lineTo(342 + inset, 225);
      ctx.lineTo(342 + inset, ARENA_HEIGHT);
    };

    // Dark recessed rail groove
    traceOuterFrame(2.5);
    ctx.strokeStyle = '#070B14';
    ctx.lineWidth = 9;
    ctx.stroke();

    // Outer steel-blue trim line
    traceOuterFrame(5.5);
    ctx.strokeStyle = '#334B78';
    ctx.lineWidth = 2.2;
    ctx.stroke();

    // Inner bright rail line (pulses cyan when walls take a hit!)
    const railGlow = Math.max(ec.leftWallMs, ec.rightWallMs) / 420;
    traceOuterFrame(-0.5);
    ctx.strokeStyle = railGlow > 0.05 ? '#5CE1E6' : '#4C6DA1';
    ctx.lineWidth = railGlow > 0.05 ? 2.4 : 1.7;
    ctx.stroke();

    // Crisp outer rim shadow line along inner edge
    traceOuterFrame(-2);
    ctx.strokeStyle = '#070B14';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Angled lower metallic blue-steel flipper guide ledges (matching exact physics walls)
    for (const [x1, y1, x2, y2] of [
      [18, 486, 115, 566],
      [342, 486, 245, 566],
    ]) {
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#070B14';
      ctx.lineWidth = 8.5;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
      ctx.strokeStyle = '#2E456B';
      ctx.lineWidth = 4.6;
      ctx.stroke();
      ctx.strokeStyle = '#6A92C9';
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }

    // 8 Overhead Optical Isolation Scanners flanking the airlock spotlight
    for (let i = 0; i < ELECTRIC_CEILING_PRONGS.length; i++) {
      const pr = ELECTRIC_CEILING_PRONGS[i];
      const flash = Math.min(1, ec.ceilingProngFlashMs[i] / 440);
      const pulse = 0.72 + Math.sin(now * 0.008 + i * 0.9) * 0.28;

      ctx.save();
      ctx.translate(pr.x, pr.y);

      // Dark brushed-steel scanner housing
      ctx.fillStyle = '#162440';
      ctx.strokeStyle = '#0B101D';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-7, -2);
      ctx.lineTo(7, -2);
      ctx.lineTo(5, 8);
      ctx.lineTo(-5, 8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Optical scanner beam cone halo (multi-pass, zero shadowBlur)
      ctx.fillStyle = flash > 0.05 ? `rgba(242, 201, 76, ${0.28 + flash * 0.35})` : `rgba(62, 196, 212, ${0.18 * pulse})`;
      ctx.beginPath();
      ctx.arc(0, 13, flash > 0.05 ? 11 : 8, 0, Math.PI * 2);
      ctx.fill();

      // Downward optical lens prism
      ctx.fillStyle = flash > 0.2 ? '#FFE680' : '#3EC4D4';
      ctx.strokeStyle = '#0B101D';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(-5.2, 7.5);
      ctx.lineTo(5.2, 7.5);
      ctx.lineTo(0, 20);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Inner forensic beam core
      ctx.fillStyle = flash > 0.2 ? '#FFFFFF' : '#CCF9FF';
      ctx.beginPath();
      ctx.moveTo(-2.6, 8.5);
      ctx.lineTo(2.6, 8.5);
      ctx.lineTo(0, 15.5);
      ctx.closePath();
      ctx.fill();

      ctx.restore();
    }

    // 4 Beveled Amber Lockdown Wall Bolts framing the isolation towers & flipper bay
    for (let i = 0; i < ELECTRIC_WALL_STUDS.length; i++) {
      const stud = ELECTRIC_WALL_STUDS[i];
      const flash = Math.min(1, ec.studFlashMs[i] / 320);
      const s = stud.side;
      ctx.save();
      ctx.translate(stud.x, stud.y);

      if (flash > 0.05) {
        ctx.fillStyle = `rgba(255, 224, 102, ${0.32 * flash})`;
        ctx.beginPath();
        ctx.arc(s * 3, 0, 13 + flash * 4, 0, Math.PI * 2);
        ctx.fill();
      }

      // Outer gold trapezoid wedge
      ctx.fillStyle = flash > 0.2 ? '#FFF6B8' : '#D9AB3B';
      ctx.strokeStyle = '#070B14';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-s * 1, -13);
      ctx.lineTo(s * 6, -6);
      ctx.lineTo(s * 6, 6);
      ctx.lineTo(-s * 1, 13);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Lower darker brass bevel facet
      ctx.fillStyle = flash > 0.2 ? '#FFE066' : '#9B711B';
      ctx.beginPath();
      ctx.moveTo(-s * 1, 2);
      ctx.lineTo(s * 6, 2);
      ctx.lineTo(s * 6, 6);
      ctx.lineTo(-s * 1, 13);
      ctx.closePath();
      ctx.fill();

      // Upper bright gold specular bevel
      ctx.fillStyle = '#FFF2A8';
      ctx.beginPath();
      ctx.moveTo(0, -10);
      ctx.lineTo(s * 4.5, -5);
      ctx.lineTo(s * 4.5, -1);
      ctx.lineTo(0, -1);
      ctx.closePath();
      ctx.fill();

      ctx.restore();
    }

    // 2 Sleek Rounded Metallic Blue-Steel Angled Deflectors (exact physics segments)
    for (const [idx, x1, y1, x2, y2] of [
      [0, 18, 392, 42, 428],
      [1, 342, 392, 318, 428],
    ] as const) {
      const flash = Math.min(1, ec.deflectorFlashMs[idx] / 340);
      ctx.save();
      ctx.lineCap = 'round';
      if (flash > 0.05) {
        ctx.strokeStyle = `rgba(92, 225, 230, ${0.42 * flash})`;
        ctx.lineWidth = 16;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
      }
      ctx.strokeStyle = '#070B14';
      ctx.lineWidth = 10.5;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
      ctx.strokeStyle = flash > 0.2 ? '#5CE1E6' : '#4E6E9E';
      ctx.lineWidth = 6.2;
      ctx.stroke();
      ctx.strokeStyle = flash > 0.2 ? '#FFFFFF' : '#94BCEB';
      ctx.lineWidth = 2.0;
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();
    void p;
  }

  private drawElectricWhirlpools(
    ctx: CanvasRenderingContext2D,
    arena: BossArenaEngine,
    p: NonNullable<BossArenaEngine['config']>['palette'],
    now: number,
  ): void {
    const isActive = arena.boss.whirlpoolActiveMs > 0;
    const fade = isActive ? Math.min(1, arena.boss.whirlpoolActiveMs / 600) : 0;
    const ec = arena.electricCircuit;
    ctx.save();

    for (let idx = 0; idx < arena.whirlpools.length; idx++) {
      const wp = arena.whirlpools[idx];
      const isPulling = isActive && arena.activeWhirlpoolIndex === idx && arena.activeWhirlpoolPull > 0;
      const pull = isPulling ? arena.activeWhirlpoolPull : 0;
      const surge = Math.min(1, ec.vortexSurgeMs[idx] / 260);

      ctx.save();
      ctx.translate(wp.x, wp.y);

      // Always-visible dormant dashed PCB boundary ring & recessed floor socket
      const ringAlpha = isActive ? 0.55 * fade + surge * 0.35 : 0.24;
      ctx.save();
      ctx.globalAlpha = ringAlpha;
      ctx.strokeStyle = isActive ? '#5CE1E6' : '#3C5F87';
      ctx.lineWidth = isActive ? 1.4 : 1.1;
      ctx.setLineDash([4, 5]);
      ctx.beginPath();
      ctx.arc(0, 0, wp.radius + 3, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      // Tiny socket PCB anchor dot above/below each vortex
      for (const ang of [Math.PI * 0.5, -Math.PI * 0.5]) {
        ctx.fillStyle = isActive ? '#5CE1E6' : '#2E466B';
        ctx.beginPath();
        ctx.arc(Math.cos(ang) * (wp.radius + 7), Math.sin(ang) * (wp.radius + 7), 1.6, 0, Math.PI * 2);
        ctx.fill();
      }

      if (isActive) {
        ctx.globalAlpha = (0.85 + pull * 0.15) * fade;

        // Recessed dark vortex core gradient
        const coreGrad = ctx.createRadialGradient(0, 0, 2, 0, 0, wp.radius * 1.12);
        coreGrad.addColorStop(0, 'rgba(6, 14, 28, 0.85)');
        coreGrad.addColorStop(0.55, 'rgba(18, 62, 92, 0.42)');
        coreGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = coreGrad;
        ctx.beginPath();
        ctx.arc(0, 0, wp.radius * 1.12, 0, Math.PI * 2);
        ctx.fill();

        // Active pull pulse ring
        if (isPulling || surge > 0.1) {
          const pulseR = wp.radius * (1.06 + 0.16 * Math.sin(now * 0.025));
          ctx.strokeStyle = '#5CE1E6';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(0, 0, pulseR, 0, Math.PI * 2);
          ctx.stroke();
        }

        // 3 outer cyan broken spinning arcs + 2 inner warm-gold broken spinning arcs (matching reference!)
        const arcSpecs = [
          { r: 38, col: '#5CE1E6', w: 2.0, span: Math.PI * 1.45, spd: 0.0046, off: 0.4 },
          { r: 31, col: '#89F3FA', w: 1.7, span: Math.PI * 1.55, spd: 0.0062, off: 2.3 },
          { r: 24, col: '#5CE1E6', w: 1.5, span: Math.PI * 1.38, spd: 0.0078, off: 4.1 },
          { r: 17, col: '#E8BD4A', w: 2.3, span: Math.PI * 1.35, spd: -0.0085, off: 1.1 },
          { r: 10, col: '#F5D46A', w: 2.5, span: Math.PI * 1.42, spd: -0.0112, off: 3.4 },
        ];
        for (const spec of arcSpecs) {
          ctx.save();
          ctx.rotate(now * spec.spd * wp.spinSign + spec.off);
          ctx.strokeStyle = spec.col;
          ctx.lineWidth = spec.w;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.arc(0, 0, spec.r, 0, spec.span);
          ctx.stroke();
          ctx.restore();
        }

        // Orbiting bright white energy beads
        for (let b = 0; b < 6; b++) {
          const ang = now * (0.0065 + (b % 2) * 0.003) * wp.spinSign + (b * Math.PI * 2) / 6;
          const br = 12 + b * 5.2;
          ctx.fillStyle = '#FFFFFF';
          ctx.beginPath();
          ctx.arc(Math.cos(ang) * br, Math.sin(ang) * br, b % 2 === 0 ? 1.8 : 1.3, 0, Math.PI * 2);
          ctx.fill();
        }
      } else {
        // Subtle calm concentric dormant grooves so the floor reads like reference coils at rest
        ctx.globalAlpha = 0.22;
        ctx.strokeStyle = '#3B6488';
        ctx.lineWidth = 1.1;
        for (const r of [14, 24, 34]) {
          ctx.beginPath();
          ctx.arc(0, 0, r, 0.2 + idx, 0.2 + idx + Math.PI * 1.35);
          ctx.stroke();
        }
      }

      ctx.restore();

      // Subtle dashed wake behind live chain-lightning when pulling the ball
      if (isPulling && arena.relaunchTimerMs <= 0) {
        ctx.save();
        ctx.globalAlpha = (0.35 + pull * 0.45) * fade;
        ctx.strokeStyle = '#5CE1E6';
        ctx.lineWidth = 1.4;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(arena.ball.position.x, arena.ball.position.y);
        ctx.lineTo(wp.x, wp.y);
        ctx.stroke();
        ctx.restore();
      }
    }

    ctx.restore();
    void p;
  }

  private drawElectricPillars(
    ctx: CanvasRenderingContext2D,
    arena: BossArenaEngine,
    p: NonNullable<BossArenaEngine['config']>['palette'],
    now: number,
  ): void {
    const drawHex = (r: number): void => {
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = -Math.PI / 6 + (i * Math.PI) / 3;
        const px = Math.cos(a) * r;
        const py = Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
    };

    for (const pil of arena.pillars) {
      const scale = pil.recoilMs > 0 ? 1 + (pil.recoilMs / 180) * 0.16 : 1;
      const isFlash = pil.flashMs > 0;
      const surgeMs = pil.id === 'left' ? arena.electricCircuit.leftCoilMs : arena.electricCircuit.rightCoilMs;
      const surge = Math.min(1, surgeMs / 520);
      const pulse = 0.72 + Math.sin(now * 0.008 + (pil.id === 'left' ? 0 : 1.5)) * 0.28;

      ctx.save();
      ctx.translate(pil.x, pil.y);
      ctx.scale(scale, scale);

      // Soft multi-pass outer cyan optical isolation halo (zero shadowBlur)
      ctx.fillStyle = isFlash
        ? 'rgba(242, 201, 76, 0.30)'
        : `rgba(62, 196, 212, ${(0.14 + surge * 0.16) * pulse})`;
      ctx.beginPath();
      ctx.arc(0, 0, pil.radius + 9 + surge * 3, 0, Math.PI * 2);
      ctx.fill();

      // Recessed dark navy Write-Blocker mount socket
      ctx.fillStyle = '#0B101D';
      ctx.beginPath();
      ctx.arc(0, 0, pil.radius + 2.5, 0, Math.PI * 2);
      ctx.fill();

      // Rotating segmented #3EC4D4 optical isolation ring
      ctx.save();
      ctx.rotate(now * (pil.id === 'left' ? 0.0022 : -0.0022));
      ctx.strokeStyle = isFlash ? '#FFE680' : '#3EC4D4';
      ctx.lineWidth = 2.4;
      for (let i = 0; i < 3; i++) {
        const a0 = (i * Math.PI * 2) / 3 + 0.18;
        ctx.beginPath();
        ctx.arc(0, 0, pil.radius + 2.5, a0, a0 + Math.PI * 0.42);
        ctx.stroke();
      }
      ctx.restore();

      // Armored hexagonal Write-Blocker Isolation Tower chassis
      ctx.fillStyle = isFlash ? '#FFF2A8' : '#2B4675';
      ctx.strokeStyle = '#0B101D';
      ctx.lineWidth = 1.6;
      drawHex(15.2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#162440';
      drawHex(12.2);
      ctx.fill();

      // Recessed inner write-lock chamber
      ctx.fillStyle = '#0B101D';
      drawHex(9.2);
      ctx.fill();

      // Amber #F2C94C write-lock padlock/chevron core
      ctx.strokeStyle = isFlash ? '#FFFFFF' : '#F2C94C';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(0, -1.5, 3.2, Math.PI, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = isFlash ? '#FFFFFF' : '#F2C94C';
      ctx.fillRect(-4.5, -1.5, 9, 6.5);
      ctx.fillStyle = '#0B101D';
      ctx.fillRect(-1.2, 0.5, 2.4, 2.8);

      // Radial optical telemetry ticks while active or hit
      if (isFlash || surge > 0.15) {
        ctx.strokeStyle = isFlash ? '#FFE066' : '#8FF2FF';
        ctx.lineWidth = 1.4;
        for (let k = 0; k < 6; k++) {
          const ang = now * 0.004 + (k * Math.PI) / 3;
          ctx.beginPath();
          ctx.moveTo(Math.cos(ang) * (pil.radius + 4), Math.sin(ang) * (pil.radius + 4));
          ctx.lineTo(Math.cos(ang) * (pil.radius + 10), Math.sin(ang) * (pil.radius + 10));
          ctx.stroke();
        }
      }

      ctx.restore();
    }
    void p;
  }

  private drawElectricChargeFX(ctx: CanvasRenderingContext2D, arena: BossArenaEngine): void {
    // 1. Crisp expanding optical data-pulse rings
    for (const ring of arena.electricRings) {
      const prog = 1 - ring.lifeMs / Math.max(1, ring.maxLifeMs);
      const r = ring.startR + (ring.maxR - ring.startR) * (1 - Math.pow(1 - prog, 2));
      const alpha = Math.max(0, 1 - prog);
      ctx.save();
      ctx.globalAlpha = alpha * 0.85;
      ctx.strokeStyle = ring.color;
      ctx.lineWidth = 2.4 * alpha + 0.9;
      ctx.beginPath();
      ctx.arc(ring.x, ring.y, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = alpha * 0.9;
      ctx.strokeStyle = '#E8FFFF';
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.arc(ring.x, ring.y, r * 0.94, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 2. Crisp dual-rail forensic optical containment beams + traveling data-pulse pips
    const now = performance.now();
    for (const arc of arena.electricArcs) {
      const alpha = Math.max(0, Math.min(1, arc.lifeMs / Math.max(1, arc.maxLifeMs)));
      const dx = arc.x2 - arc.x1;
      const dy = arc.y2 - arc.y1;
      const dist = Math.hypot(dx, dy) || 1;
      const nx = (-dy / dist) * 2.2;
      const ny = (dx / dist) * 2.2;

      ctx.save();
      ctx.lineCap = 'round';
      // Wide soft outer optical beam glow (zero shadowBlur)
      ctx.globalAlpha = alpha * 0.34;
      ctx.strokeStyle = arc.color;
      ctx.lineWidth = arc.width * 3.0;
      ctx.beginPath();
      ctx.moveTo(arc.x1, arc.y1);
      ctx.lineTo(arc.x2, arc.y2);
      ctx.stroke();

      // Dual parallel containment rails in #3EC4D4 / arc color
      ctx.globalAlpha = Math.min(1, alpha * 0.95);
      ctx.strokeStyle = arc.color;
      ctx.lineWidth = Math.max(1.1, arc.width * 0.65);
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(arc.x1 + nx * s, arc.y1 + ny * s);
        ctx.lineTo(arc.x2 + nx * s, arc.y2 + ny * s);
        ctx.stroke();
      }

      // Crisp inner beam core
      ctx.strokeStyle = '#E8FFFF';
      ctx.lineWidth = Math.max(0.8, arc.width * 0.4);
      ctx.beginPath();
      ctx.moveTo(arc.x1, arc.y1);
      ctx.lineTo(arc.x2, arc.y2);
      ctx.stroke();

      // Traveling amber/cyan data-pulse pips along the optical beam
      for (let p = 0; p < 3; p++) {
        const u = (now * 0.0045 + p / 3 + (arc.seed % 1)) % 1;
        const px = arc.x1 + dx * u;
        const py = arc.y1 + dy * u;
        ctx.fillStyle = p % 2 === 0 ? '#F2C94C' : '#FFFFFF';
        ctx.fillRect(Math.round(px - 1.5), Math.round(py - 1.5), 3, 3);
      }
      ctx.restore();
    }
  }

  /**
   * Lazily cached 360x640 Volcanic Obsidian Sanctuary & Forged Bronze static caldera backdrop
   * (zero shadowBlur): canyon walls, carved terraced basalt ledges, forged-bronze ceiling arch &
   * chimney aperture, weathered dark-obsidian hexagonal/flagstone crater basin deck with subtle
   * scuffs & bolted forged-bronze center combat ring, crystal plinth bases, and recessed iron
   * floor grates beneath both relaunch vents at (54, 514) & (306, 514).
   */
  private ensureFireCalderaStaticCache(): HTMLCanvasElement {
    if (this.fireCalderaStaticCache) return this.fireCalderaStaticCache;

    const c = document.createElement('canvas');
    c.width = ARENA_WIDTH;
    c.height = ARENA_HEIGHT;
    const g = c.getContext('2d');
    if (!g) return c;

    const hash2 = (x: number, y: number): number => {
      const h = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
      return h - Math.floor(h);
    };

    const drawRockPoly = (
      pts: readonly [number, number][],
      fill: string,
      edge?: string,
      lw = 1.3,
    ): void => {
      g.fillStyle = fill;
      g.beginPath();
      g.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
      g.closePath();
      g.fill();
      if (edge) {
        g.strokeStyle = edge;
        g.lineWidth = lw;
        g.stroke();
      }
    };

    // 1. Deep volcanic obsidian sanctuary backdrop
    const bg = g.createLinearGradient(0, ARENA_TOP, 0, ARENA_HEIGHT);
    bg.addColorStop(0, '#140809');
    bg.addColorStop(0.28, '#210E0E');
    bg.addColorStop(0.58, '#170A0B');
    bg.addColorStop(1, '#100606');
    g.fillStyle = bg;
    g.fillRect(0, ARENA_TOP, ARENA_WIDTH, ARENA_HEIGHT - ARENA_TOP);

    // 2. Distant terraced obsidian canyon silhouette behind Table2Boss
    drawRockPoly(
      [[18, 260], [74, 200], [128, 224], [176, 184], [228, 212], [280, 184], [342, 240], [342, 314], [18, 314]],
      '#281211',
      '#120504',
      1.2,
    );
    // Subtle carved horizontal strata on distant canyon walls
    g.strokeStyle = 'rgba(184, 107, 46, 0.14)';
    g.lineWidth = 1.1;
    g.beginPath();
    g.moveTo(46, 228);
    g.lineTo(118, 228);
    g.moveTo(240, 222);
    g.lineTo(318, 222);
    g.stroke();

    // 3. Forged-bronze ceiling arch & chimney opening (142..218)
    g.fillStyle = '#180A09';
    g.fillRect(142, ARENA_TOP, 76, 46);
    // Warm recessed chimney flue gradient
    const flueG = g.createLinearGradient(180, ARENA_TOP + 6, 180, ARENA_TOP + 46);
    flueG.addColorStop(0, '#4A1F10');
    flueG.addColorStop(0.65, '#9A4A1C');
    flueG.addColorStop(1, '#D97C28');
    g.fillStyle = flueG;
    g.fillRect(148, ARENA_TOP + 22, 64, 22);
    // Forged-bronze chimney collar lintel & brackets
    g.fillStyle = '#6E3E1B';
    g.strokeStyle = '#120504';
    g.lineWidth = 1.6;
    g.beginPath();
    g.roundRect(136, ARENA_TOP + 34, 88, 12, 3);
    g.fill();
    g.stroke();
    g.fillStyle = '#B86B2E';
    g.fillRect(138, ARENA_TOP + 36, 84, 4);
    g.fillStyle = '#E8A84C';
    g.fillRect(140, ARENA_TOP + 36.5, 80, 1.5);
    // Bronze rivets along chimney lintel
    for (const rx of [144, 162, 180, 198, 216]) {
      g.fillStyle = '#120504';
      g.beginPath();
      g.arc(rx, ARENA_TOP + 42, 2.0, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#E8A84C';
      g.beginPath();
      g.arc(rx - 0.3, ARENA_TOP + 41.7, 1.0, 0, Math.PI * 2);
      g.fill();
    }

    // 4. Carved terraced obsidian-basalt cliff ledges framing left & right lava waterfall chutes
    // Left cliff backing & stepped masonry terraces
    drawRockPoly(
      [[18, 146], [86, 140], [116, 166], [134, 210], [138, 270], [18, 288]],
      '#2B1311',
      '#120504',
      1.4,
    );
    drawRockPoly(
      [[18, 164], [62, 158], [88, 176], [118, 176], [128, 212], [18, 224]],
      '#3B1A16',
      '#120504',
      1.3,
    );
    // Forged-bronze retaining edge trim along left cliff terrace
    g.strokeStyle = '#B86B2E';
    g.lineWidth = 2.0;
    g.beginPath();
    g.moveTo(42, 162);
    g.lineTo(86, 176);
    g.lineTo(116, 176);
    g.moveTo(90, 213);
    g.lineTo(126, 213);
    g.stroke();
    g.strokeStyle = '#E8A84C';
    g.lineWidth = 0.85;
    g.beginPath();
    g.moveTo(46, 161.2);
    g.lineTo(85, 175.2);
    g.lineTo(115, 175.2);
    g.stroke();

    // Right cliff backing & stepped masonry terraces
    drawRockPoly(
      [[342, 148], [282, 144], [262, 174], [248, 218], [244, 274], [342, 292]],
      '#2B1311',
      '#120504',
      1.4,
    );
    drawRockPoly(
      [[342, 180], [296, 176], [278, 204], [254, 216], [250, 258], [342, 268]],
      '#3B1A16',
      '#120504',
      1.3,
    );
    g.strokeStyle = '#B86B2E';
    g.lineWidth = 2.0;
    g.beginPath();
    g.moveTo(318, 179);
    g.lineTo(296, 177);
    g.lineTo(278, 204);
    g.moveTo(276, 226);
    g.lineTo(256, 218);
    g.stroke();
    g.strokeStyle = '#E8A84C';
    g.lineWidth = 0.85;
    g.beginPath();
    g.moveTo(315, 178.2);
    g.lineTo(297, 176.2);
    g.lineTo(279, 203.2);
    g.stroke();

    // Midground craggy basalt fore-spires flanking the basin
    drawRockPoly([[52, 268], [72, 214], [84, 228], [92, 272]], '#2F1512', '#120504', 1.3);
    drawRockPoly([[72, 214], [78, 230], [84, 268], [68, 268]], '#4D231C');
    drawRockPoly([[262, 270], [272, 224], [282, 236], [288, 272]], '#2F1512', '#120504', 1.3);
    drawRockPoly([[272, 224], [277, 240], [281, 270], [269, 270]], '#4D231C');

    // 5. Weathered dark-obsidian hexagonal/flagstone crater basin deck (#180B0C-#221011)
    g.save();
    g.beginPath();
    g.ellipse(180, 444, 158, 176, 0, 0, Math.PI * 2);
    g.clip();

    const floorGrad = g.createRadialGradient(180, 412, 24, 180, 440, 182);
    floorGrad.addColorStop(0, '#221011');
    floorGrad.addColorStop(0.62, '#1C0D0E');
    floorGrad.addColorStop(1, '#14090A');
    g.fillStyle = floorGrad;
    g.fillRect(16, 260, 328, 370);

    // Interlocking dark-obsidian hexagonal basalt tiles with subtle scuffs & bevel highlights
    const hexR = 20;
    const hexW = Math.sqrt(3) * hexR;
    const hexH = 1.5 * hexR;
    const shades = ['#180B0C', '#1A0C0D', '#1D0E0F', '#200F10', '#221011'] as const;
    for (let row = 0; row < 14; row++) {
      const cy = 268 + row * hexH;
      const rowShift = (row % 2) * (hexW * 0.5);
      for (let col = -1; col < 12; col++) {
        const cx = 18 + col * hexW + rowShift;
        const h = hash2(col + 3.1, row + 7.7);
        const shade = shades[Math.min(shades.length - 1, Math.floor(h * shades.length))];
        g.beginPath();
        for (let k = 0; k < 6; k++) {
          const a = Math.PI / 6 + (k * Math.PI) / 3;
          const vx = cx + Math.cos(a) * (hexR - 0.9);
          const vy = cy + Math.sin(a) * (hexR - 0.9);
          if (k === 0) g.moveTo(vx, vy);
          else g.lineTo(vx, vy);
        }
        g.closePath();
        g.fillStyle = shade;
        g.fill();
        g.strokeStyle = 'rgba(10, 3, 3, 0.72)';
        g.lineWidth = 1.1;
        g.stroke();

        // Subtle ash-slate top-left bevel catchlight
        g.strokeStyle = 'rgba(218, 184, 168, 0.055)';
        g.lineWidth = 0.8;
        g.beginPath();
        g.moveTo(cx - hexW * 0.45, cy - hexR * 0.42);
        g.lineTo(cx, cy - hexR * 0.9);
        g.lineTo(cx + hexW * 0.45, cy - hexR * 0.42);
        g.stroke();

        // Occasional hairline basalt scuff/crack
        if (h > 0.78) {
          g.strokeStyle = 'rgba(8, 2, 2, 0.55)';
          g.lineWidth = 0.75;
          g.beginPath();
          g.moveTo(cx - 6, cy - 3 + h * 4);
          g.lineTo(cx + 1, cy + 2);
          g.lineTo(cx + 7, cy - 1);
          g.stroke();
        }
      }
    }

    // Soft overhang shadow arc along top lip of crater basin
    const rimGrad = g.createLinearGradient(0, 260, 0, 316);
    rimGrad.addColorStop(0, 'rgba(10, 3, 3, 0.62)');
    rimGrad.addColorStop(1, 'rgba(24, 11, 12, 0)');
    g.fillStyle = rimGrad;
    g.beginPath();
    g.ellipse(180, 290, 148, 34, 0, Math.PI, Math.PI * 2);
    g.fill();

    // 6. Bolted forged-bronze center combat ring (high contrast calm center for Pinball & pillars)
    const ringCx = 180;
    const ringCy = 412;
    g.strokeStyle = '#120504';
    g.lineWidth = 14;
    g.beginPath();
    g.arc(ringCx, ringCy, 86, 0, Math.PI * 2);
    g.stroke();

    g.strokeStyle = '#4B2814';
    g.lineWidth = 10;
    g.beginPath();
    g.arc(ringCx, ringCy, 86, 0, Math.PI * 2);
    g.stroke();

    g.strokeStyle = '#B86B2E';
    g.lineWidth = 2.0;
    g.beginPath();
    g.arc(ringCx, ringCy, 91, 0, Math.PI * 2);
    g.stroke();
    g.beginPath();
    g.arc(ringCx, ringCy, 81, 0, Math.PI * 2);
    g.stroke();

    g.strokeStyle = 'rgba(232, 168, 76, 0.42)';
    g.lineWidth = 1.0;
    g.beginPath();
    g.arc(ringCx, ringCy, 86, 0, Math.PI * 2);
    g.stroke();

    // 8 radial seam ticks & 12 forged-bronze rivets around the combat ring
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      g.strokeStyle = '#120504';
      g.lineWidth = 1.8;
      g.beginPath();
      g.moveTo(ringCx + Math.cos(a) * 80.5, ringCy + Math.sin(a) * 80.5);
      g.lineTo(ringCx + Math.cos(a) * 91.5, ringCy + Math.sin(a) * 91.5);
      g.stroke();
    }
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI * 2) / 12 + Math.PI / 12;
      const rx = ringCx + Math.cos(a) * 86;
      const ry = ringCy + Math.sin(a) * 86;
      g.fillStyle = '#120504';
      g.beginPath();
      g.arc(rx, ry, 2.3, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#E8A84C';
      g.beginPath();
      g.arc(rx - 0.35, ry - 0.35, 1.15, 0, Math.PI * 2);
      g.fill();
    }

    // Subtle inner bronze sanctuary emblem ring
    g.strokeStyle = 'rgba(184, 107, 46, 0.24)';
    g.lineWidth = 1.4;
    g.beginPath();
    g.arc(ringCx, ringCy, 28, 0, Math.PI * 2);
    g.stroke();
    g.strokeStyle = 'rgba(232, 168, 76, 0.14)';
    g.lineWidth = 1.0;
    g.beginPath();
    g.moveTo(ringCx - 34, ringCy);
    g.lineTo(ringCx - 20, ringCy);
    g.moveTo(ringCx + 20, ringCy);
    g.lineTo(ringCx + 34, ringCy);
    g.moveTo(ringCx, ringCy - 34);
    g.lineTo(ringCx, ringCy - 20);
    g.moveTo(ringCx, ringCy + 20);
    g.lineTo(ringCx, ringCy + 34);
    g.stroke();

    // 7. Recessed iron floor grates baked beneath both relaunch vents at (54, 514) & (306, 514)
    const drawRecessedGrate = (gx: number, gy: number): void => {
      g.save();
      g.translate(gx, gy);
      // Outer recessed iron flange plate
      g.fillStyle = '#120706';
      g.strokeStyle = '#090202';
      g.lineWidth = 1.6;
      g.beginPath();
      g.arc(0, 0, 17.5, 0, Math.PI * 2);
      g.fill();
      g.stroke();

      // Forged-bronze bezel ring
      g.strokeStyle = '#6E3E1B';
      g.lineWidth = 2.6;
      g.beginPath();
      g.arc(0, 0, 15.6, 0, Math.PI * 2);
      g.stroke();
      g.strokeStyle = '#B86B2E';
      g.lineWidth = 0.9;
      g.beginPath();
      g.arc(0, 0, 16.2, 0, Math.PI * 2);
      g.stroke();

      // Deep dark iron pit
      g.fillStyle = '#0B0303';
      g.beginPath();
      g.arc(0, 0, 13.5, 0, Math.PI * 2);
      g.fill();

      // Slotted iron grate bars inside pit
      g.strokeStyle = '#2B1713';
      g.lineWidth = 1.8;
      for (const oy of [-8, -4, 0, 4, 8]) {
        const hw = Math.sqrt(Math.max(1, 13 * 13 - oy * oy));
        g.beginPath();
        g.moveTo(-hw, oy);
        g.lineTo(hw, oy);
        g.stroke();
      }
      g.strokeStyle = '#3B211A';
      g.lineWidth = 1.2;
      g.beginPath();
      g.moveTo(0, -13);
      g.lineTo(0, 13);
      g.stroke();

      // 4 forged-bronze perimeter rivets
      for (let i = 0; i < 4; i++) {
        const a = Math.PI / 4 + (i * Math.PI) / 2;
        const rx = Math.cos(a) * 15.6;
        const ry = Math.sin(a) * 15.6;
        g.fillStyle = '#120504';
        g.beginPath();
        g.arc(rx, ry, 1.8, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = '#E8A84C';
        g.beginPath();
        g.arc(rx - 0.25, ry - 0.25, 0.9, 0, Math.PI * 2);
        g.fill();
      }
      g.restore();
    };
    drawRecessedGrate(54, 514);
    drawRecessedGrate(306, 514);

    g.restore(); // end basin clip

    // 8. Baked obsidian crystal plinth bases perched above left & right pillars
    const drawPlinth = (cx: number, cy: number, flip: 1 | -1): void => {
      g.save();
      g.translate(cx, cy);
      g.scale(flip, 1);
      drawRockPoly([[-22, 8], [-12, -2], [14, -1], [24, 9], [16, 18], [-18, 16]], '#2C1412', '#120504', 1.3);
      drawRockPoly([[-12, -2], [14, -1], [10, 6], [-10, 6]], '#51241B');
      g.strokeStyle = '#B86B2E';
      g.lineWidth = 1.1;
      g.beginPath();
      g.moveTo(-12, -2);
      g.lineTo(14, -1);
      g.stroke();
      g.restore();
    };
    drawPlinth(48, 250, 1);
    drawPlinth(314, 256, -1);

    this.fireCalderaStaticCache = c;
    return c;
  }

  private drawFireCalderaBackdrop(
    ctx: CanvasRenderingContext2D,
    arena: BossArenaEngine,
    p: NonNullable<BossArenaEngine['config']>['palette'],
    now: number,
  ): void {
    const fv = arena.fireVolcano;
    const reduced = this.isReducedMotion();
    const tNow = reduced ? 0 : now;
    const overloadBoost = Math.min(1, fv.bossOverloadMs / 520);
    const leftFlowSurge = Math.min(1, fv.leftWaterfallMs / 640);
    const rightFlowSurge = Math.min(1, fv.rightWaterfallMs / 640);
    const leftCrysSurge = Math.min(1, fv.leftCrystalMs / 560);
    const rightCrysSurge = Math.min(1, fv.rightCrystalMs / 560);
    const leftVentFlare = Math.min(1, fv.ventFlareMs[0] / 650);
    const rightVentFlare = Math.min(1, fv.ventFlareMs[1] / 480);

    // 1. Blit cached 360x640 obsidian sanctuary, canyon ledges, forged-bronze arch, basin deck & floor grates
    ctx.drawImage(this.ensureFireCalderaStaticCache(), 0, 0);

    // 2. Soft warm amber horizon haze behind Table2Boss (reactive to boss overload)
    const hazeGrad = ctx.createRadialGradient(180, 232, 24, 180, 232, 165);
    hazeGrad.addColorStop(0, `rgba(255, 130, 44, ${(0.20 + overloadBoost * 0.18).toFixed(3)})`);
    hazeGrad.addColorStop(0.6, `rgba(148, 48, 18, ${(0.12 + overloadBoost * 0.08).toFixed(3)})`);
    hazeGrad.addColorStop(1, 'rgba(20, 6, 4, 0)');
    ctx.fillStyle = hazeGrad;
    ctx.fillRect(18, 108, 324, 215);

    // 3. Chimney light shaft beaming from the forged-bronze ceiling aperture
    const beamBreath = reduced ? 1 : 0.88 + Math.sin(tNow * 0.0022) * 0.12;
    const exitBright = (arena.phase === 'VICTORY' ? 0.44 : 0.18 + overloadBoost * 0.18) * beamBreath;
    const shaftGrad = ctx.createLinearGradient(180, ARENA_TOP + 38, 180, 306);
    shaftGrad.addColorStop(0, `rgba(255, 198, 96, ${exitBright.toFixed(3)})`);
    shaftGrad.addColorStop(0.55, `rgba(255, 118, 36, ${(exitBright * 0.52).toFixed(3)})`);
    shaftGrad.addColorStop(1, 'rgba(255, 80, 24, 0)');
    ctx.fillStyle = shaftGrad;
    ctx.beginPath();
    ctx.moveTo(146, ARENA_TOP + 42);
    ctx.lineTo(214, ARENA_TOP + 42);
    ctx.lineTo(268, 306);
    ctx.lineTo(92, 306);
    ctx.closePath();
    ctx.fill();

    // 4. Twin Animated Crimson-Amber Data/Packet Streams + glowing bus splash nodes
    const drawLavaStream = (
      xTop: number,
      yTop: number,
      xBot: number,
      yBot: number,
      wTop: number,
      wBot: number,
      surge: number,
      phase: number,
    ): void => {
      ctx.save();
      ctx.strokeStyle = `rgba(242, 100, 59, ${(0.24 + surge * 0.28).toFixed(3)})`;
      ctx.lineWidth = wBot + 8 + surge * 4;
      ctx.lineCap = 'butt';
      ctx.beginPath();
      ctx.moveTo(xTop, yTop);
      ctx.lineTo(xBot, yBot);
      ctx.stroke();

      // Recessed dark server conduit
      ctx.fillStyle = '#1C0806';
      ctx.beginPath();
      ctx.moveTo(xTop - wTop * 0.58, yTop);
      ctx.lineTo(xTop + wTop * 0.58, yTop);
      ctx.lineTo(xBot + wBot * 0.58, yBot);
      ctx.lineTo(xBot - wBot * 0.58, yBot);
      ctx.closePath();
      ctx.fill();

      // Streaming glowing amber/gold packet bars
      const spd = 0.0022 + surge * 0.0028;
      const len = yBot - yTop;
      for (let s = 0; s < 5; s++) {
        const t0 = ((tNow * spd + s * 0.2 + phase) % 1);
        const t1 = Math.min(1, t0 + 0.14);
        const sx0 = xTop + (xBot - xTop) * t0;
        const sy0 = yTop + len * t0;
        const sx1 = xTop + (xBot - xTop) * t1;
        const sy1 = yTop + len * t1;
        const laneOff = ((s % 3) - 1) * (wTop * 0.28);
        ctx.strokeStyle = s % 2 === 0 ? '#FFE066' : '#F2643B';
        ctx.lineWidth = 2.0 + (s % 2) * 0.6;
        ctx.beginPath();
        ctx.moveTo(sx0 + laneOff, sy0);
        ctx.lineTo(sx1 + laneOff, sy1);
        ctx.stroke();
      }
      ctx.restore();
    };

    const drawLavaPool = (px: number, py: number, rx: number, ry: number, surge: number, phase: number): void => {
      const pulse = reduced ? 0.9 : 0.8 + Math.sin(tNow * 0.008 + phase) * 0.2;
      // Glowing server bus junction pad
      ctx.fillStyle = `rgba(242, 100, 59, ${((0.26 + surge * 0.28) * pulse).toFixed(3)})`;
      ctx.beginPath();
      ctx.ellipse(px, py, rx * 1.4, ry * 1.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1C0806';
      ctx.strokeStyle = surge > 0.2 ? '#FFE066' : '#F2643B';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.rect(px - rx, py - ry, rx * 2, ry * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = surge > 0.2 ? '#FFF7C2' : '#FFE066';
      ctx.fillRect(px - rx * 0.55 * pulse, py - 1.2, rx * 1.1 * pulse, 2.4);
    };

    const drawSteamWisps = (sx: number, sy: number, count: number, surge: number, phase: number): void => {
      if (reduced) return;
      // Rising digital spark motes above bus junction pads
      for (let i = 0; i < count; i++) {
        const prog = (tNow * (0.0008 + surge * 0.0005) + i / count + phase) % 1;
        const wx = sx + Math.sin(prog * 5.2 + i * 1.7 + phase) * 6;
        const wy = sy - prog * (26 + surge * 10);
        ctx.save();
        ctx.globalAlpha = Math.sin(prog * Math.PI) * (0.4 + surge * 0.35);
        ctx.fillStyle = i % 2 === 0 ? '#FFE066' : '#F2643B';
        ctx.fillRect(Math.round(wx - 1), Math.round(wy - 1), 2, 2);
        ctx.restore();
      }
    };

    // Left two-tier lava waterfall
    drawLavaStream(86, 170, 96, 198, 8, 11, leftFlowSurge, 0.1);
    drawLavaPool(98, 200, 10, 3.8, leftFlowSurge, 0.4);
    drawLavaStream(102, 200, 106, 238, 10, 14, leftFlowSurge, 0.55);
    drawLavaPool(106, 240, 17, 5.5, leftFlowSurge, 1.1);
    drawSteamWisps(90, 184, 3, leftFlowSurge, 0.2);
    drawSteamWisps(108, 230, 3, leftFlowSurge, 0.7);

    // Hit-reactive branching molten floor crack extending inward from left pool
    ctx.save();
    ctx.strokeStyle = `rgba(255, 115, 28, ${(0.36 + leftFlowSurge * 0.42).toFixed(3)})`;
    ctx.lineWidth = 4.0;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(98, 246);
    ctx.lineTo(116, 256);
    ctx.lineTo(100, 266);
    ctx.moveTo(116, 256);
    ctx.lineTo(138, 262);
    ctx.stroke();
    ctx.strokeStyle = leftFlowSurge > 0.2 ? '#FFF5B8' : '#FFB83B';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();

    // Right ledge lava waterfall
    drawLavaStream(292, 204, 294, 242, 9, 13, rightFlowSurge, 0.35);
    drawLavaPool(294, 244, 15, 5.0, rightFlowSurge, 2.0);
    drawSteamWisps(292, 224, 3, rightFlowSurge, 1.3);

    // 5. Hit-reactive furnace grate underglow beneath (54, 514) & (306, 514)
    const grateWave = reduced ? 0.5 : 0.5 + 0.5 * Math.sin(tNow * 0.0042);
    const drawGrateUnderglow = (gx: number, gy: number, flare: number, active: boolean): void => {
      const intensity = Math.min(1, 0.18 + 0.12 * grateWave + (active ? 0.24 : 0) + flare * 0.36 + overloadBoost * 0.18);
      const gg = ctx.createRadialGradient(gx, gy, 2, gx, gy, 30);
      gg.addColorStop(0, `rgba(255, 178, 62, ${intensity.toFixed(3)})`);
      gg.addColorStop(0.5, `rgba(235, 86, 18, ${(intensity * 0.45).toFixed(3)})`);
      gg.addColorStop(1, 'rgba(235, 86, 18, 0)');
      ctx.fillStyle = gg;
      ctx.beginPath();
      ctx.arc(gx, gy, 30, 0, Math.PI * 2);
      ctx.fill();
    };
    const multiActive = Boolean(arena.extraBall) || arena.multiballTimerMs > 0;
    drawGrateUnderglow(54, 514, leftVentFlare, multiActive);
    drawGrateUnderglow(306, 514, rightVentFlare, arena.relaunchTimerMs > 0);

    // 6. Hit-reactive Twin Armored Server Rack Nodes flanking (48, 250) and (314, 256)
    const drawAmberCrystalCluster = (cx: number, cy: number, flip: 1 | -1, surge: number, phase: number): void => {
      const shimmer = reduced ? 0.85 : 0.72 + Math.sin(tNow * 0.005 + phase) * 0.28;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(flip, 1);

      ctx.fillStyle = `rgba(242, 100, 59, ${((0.2 + surge * 0.3) * shimmer).toFixed(3)})`;
      ctx.beginPath();
      ctx.ellipse(0, -6, 18 + surge * 4, 15 + surge * 3, 0, 0, Math.PI * 2);
      ctx.fill();

      // Armored server rack cabinet
      ctx.fillStyle = '#2A0D0A';
      ctx.strokeStyle = '#120504';
      ctx.lineWidth = 1.6;
      ctx.fillRect(-12, -20, 24, 26);
      ctx.strokeRect(-12, -20, 24, 26);
      ctx.strokeStyle = surge > 0.2 ? '#FFE066' : '#B86B2E';
      ctx.lineWidth = 1.1;
      ctx.strokeRect(-10, -18, 20, 22);
      // Rack LED strips
      for (let r = 0; r < 4; r++) {
        const ly = -15 + r * 5;
        ctx.fillStyle = '#120504';
        ctx.fillRect(-8, ly, 16, 3);
        ctx.fillStyle = surge > 0.2 || r === Math.floor((tNow / 240) % 4) ? '#FFE066' : '#F2643B';
        ctx.fillRect(-6, ly + 0.7, 5, 1.6);
        ctx.fillStyle = '#F2643B';
        ctx.fillRect(1, ly + 0.7, 5, 1.6);
      }
      ctx.restore();
    };

    drawAmberCrystalCluster(48, 250, 1, leftCrysSurge, 0);
    drawAmberCrystalCluster(314, 256, -1, rightCrysSurge, 1.8);

    // 7. Capped low-alpha drifting caldera embers (paused cleanly when reducedMotion is true)
    this.calderaEmbers.updateAndDraw(
      ctx,
      ARENA_WIDTH,
      ARENA_TOP,
      ARENA_HEIGHT - ARENA_TOP,
      now,
      reduced,
      overloadBoost,
    );
    void p;
  }

  private drawFireCalderaWalls(
    ctx: CanvasRenderingContext2D,
    arena: BossArenaEngine,
    p: NonNullable<BossArenaEngine['config']>['palette'],
    now: number,
  ): void {
    const fv = arena.fireVolcano;
    const reduced = this.isReducedMotion();
    const tNow = reduced ? 0 : now;
    const leftVeinSurge = Math.min(1, fv.leftVeinMs / 520);
    const rightVeinSurge = Math.min(1, fv.rightVeinMs / 520);
    ctx.save();

    // 1. Outer dark obsidian volcanic shell masking outside exact physics arch & side walls
    ctx.fillStyle = '#14090A';
    ctx.beginPath();
    ctx.moveTo(0, ARENA_TOP);
    ctx.lineTo(ARENA_WIDTH, ARENA_TOP);
    ctx.lineTo(ARENA_WIDTH, ARENA_HEIGHT);
    ctx.lineTo(342, ARENA_HEIGHT);
    ctx.lineTo(342, 225);
    for (let i = arena.archPoints.length - 1; i >= 0; i--) {
      ctx.lineTo(arena.archPoints[i].x, arena.archPoints[i].y);
    }
    ctx.lineTo(18, 225);
    ctx.lineTo(18, ARENA_HEIGHT);
    ctx.lineTo(0, ARENA_HEIGHT);
    ctx.closePath();
    ctx.fill();

    // Darkened obsidian shadow pockets below angled flipper ledges
    ctx.fillStyle = '#0D0505';
    ctx.beginPath();
    ctx.moveTo(18, 486);
    ctx.lineTo(115, 566);
    ctx.lineTo(115, ARENA_HEIGHT);
    ctx.lineTo(18, ARENA_HEIGHT);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(342, 486);
    ctx.lineTo(245, 566);
    ctx.lineTo(245, ARENA_HEIGHT);
    ctx.lineTo(342, ARENA_HEIGHT);
    ctx.closePath();
    ctx.fill();

    // 2. Prominent branched glowing molten lava veins in top-left & top-right obsidian corners
    const drawMoltenVein = (pts: readonly [number, number][], surge: number, baseW: number, phase: number): void => {
      const pulse = reduced ? 0.8 : 0.72 + Math.sin(tNow * 0.006 + phase) * 0.28;
      const intensity = Math.min(1, pulse * 0.75 + surge * 0.65);
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      const trace = (): void => {
        ctx.beginPath();
        ctx.moveTo(pts[0][0], pts[0][1]);
        for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
      };

      ctx.strokeStyle = `rgba(255, 88, 18, ${(0.20 + intensity * 0.26).toFixed(3)})`;
      ctx.lineWidth = baseW * 3.8 + surge * 3;
      trace();
      ctx.stroke();

      ctx.strokeStyle = surge > 0.15 ? '#FF9E2C' : '#E85A18';
      ctx.lineWidth = baseW * 1.7;
      trace();
      ctx.stroke();

      ctx.strokeStyle = intensity > 0.75 ? '#FFF5B8' : '#FFD15C';
      ctx.lineWidth = Math.max(0.9, baseW * 0.72);
      trace();
      ctx.stroke();
      ctx.restore();
    };

    drawMoltenVein([[6, 118], [26, 126], [38, 112], [58, 108], [84, 114], [98, 106]], leftVeinSurge, 2.2, 0.2);
    drawMoltenVein([[38, 112], [44, 134], [30, 152], [12, 160]], leftVeinSurge, 1.9, 0.9);
    drawMoltenVein([[58, 108], [68, 126], [82, 132]], leftVeinSurge, 1.4, 1.4);
    drawMoltenVein([[4, 146], [24, 148], [30, 152]], leftVeinSurge, 1.5, 2.0);
    drawMoltenVein([[4, 344], [12, 368], [8, 412]], leftVeinSurge, 1.0, 0.5);

    drawMoltenVein([[354, 120], [334, 128], [322, 114], [302, 108], [276, 116], [262, 106]], rightVeinSurge, 2.2, 1.1);
    drawMoltenVein([[322, 114], [316, 136], [330, 154], [348, 162]], rightVeinSurge, 1.9, 1.8);
    drawMoltenVein([[302, 108], [292, 128], [278, 134]], rightVeinSurge, 1.4, 2.3);
    drawMoltenVein([[356, 148], [336, 150], [330, 154]], rightVeinSurge, 1.5, 2.7);
    drawMoltenVein([[356, 352], [348, 378], [352, 424]], rightVeinSurge, 1.0, 1.5);

    // 3. Seamless Double-Rail Forged-Bronze Volcanic Arch & Side Frame
    const traceOuterFrame = (inset: number): void => {
      const rx2 = 162 * 162;
      const ry2 = 117 * 117;
      ctx.beginPath();
      ctx.moveTo(18 - inset, ARENA_HEIGHT);
      ctx.lineTo(18 - inset, 225);
      for (const pt of arena.archPoints) {
        const nx = (pt.x - 180) / rx2;
        const ny = (pt.y - 225) / ry2;
        const mag = Math.hypot(nx, ny) || 1;
        ctx.lineTo(pt.x + (nx / mag) * inset, pt.y + (ny / mag) * inset);
      }
      ctx.lineTo(342 + inset, 225);
      ctx.lineTo(342 + inset, ARENA_HEIGHT);
    };

    // Deep obsidian groove
    traceOuterFrame(2.5);
    ctx.strokeStyle = '#120504';
    ctx.lineWidth = 9.5;
    ctx.stroke();

    // Outer forged-bronze shoulder bevel
    traceOuterFrame(5.5);
    ctx.strokeStyle = '#6E3E1B';
    ctx.lineWidth = 2.6;
    ctx.stroke();

    // Inner bright forged-bronze rail (flashes amber-gold on wall strikes!)
    const railGlow = Math.max(leftVeinSurge, rightVeinSurge);
    traceOuterFrame(-0.5);
    ctx.strokeStyle = railGlow > 0.12 ? '#FFE066' : '#B86B2E';
    ctx.lineWidth = railGlow > 0.12 ? 2.5 : 1.9;
    ctx.stroke();

    // Specular gold inner edge catchlight
    traceOuterFrame(0.8);
    ctx.strokeStyle = railGlow > 0.12 ? '#FFF4B0' : '#E8A84C';
    ctx.lineWidth = 0.85;
    ctx.stroke();

    // Crisp ink rim shadow line
    traceOuterFrame(-2.0);
    ctx.strokeStyle = '#120504';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Riveted forged-bronze fasteners along straight left & right side walls
    for (const ry of [246, 294, 342, 456, 514, 574]) {
      for (const rx of [12.5, 347.5]) {
        ctx.fillStyle = '#120504';
        ctx.beginPath();
        ctx.arc(rx, ry, 2.0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#E8A84C';
        ctx.beginPath();
        ctx.arc(rx - 0.3, ry - 0.3, 0.95, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 4. Angled Lower Obsidian & Forged-Bronze Flipper Guide Ledges (exact physics walls)
    for (const [x1, y1, x2, y2] of [
      [18, 486, 115, 566],
      [342, 486, 245, 566],
    ]) {
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#120504';
      ctx.lineWidth = 9.0;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
      ctx.strokeStyle = '#5C3016';
      ctx.lineWidth = 5.0;
      ctx.stroke();
      ctx.strokeStyle = '#B86B2E';
      ctx.lineWidth = 2.2;
      ctx.stroke();
      ctx.strokeStyle = '#E8A84C';
      ctx.lineWidth = 0.9;
      ctx.stroke();
    }

    // 5. Overhead Downward Laser Emitters flanking the FIN7 server-vault aperture
    const emitters: readonly [number, number, number, number, boolean][] = [
      [56, 146, 11, 24, false],
      [78, 128, 14, 30, true],
      [104, 114, 12, 26, true],
      [130, 108, 11, 22, true],
      [230, 108, 12, 26, true],
      [256, 114, 13, 30, true],
      [284, 129, 13, 28, false],
      [308, 148, 10, 22, false],
    ];
    for (const [sx, sy, sw, sh, litRight] of emitters) {
      // Armored emitter housing
      ctx.fillStyle = '#3D120C';
      ctx.strokeStyle = '#120504';
      ctx.lineWidth = 1.2;
      ctx.fillRect(sx - sw * 0.45, sy, sw * 0.9, Math.min(10, sh * 0.42));
      ctx.strokeRect(sx - sw * 0.45, sy, sw * 0.9, Math.min(10, sh * 0.42));
      // Gold nozzle lens
      const nozzleY = sy + Math.min(10, sh * 0.42);
      ctx.fillStyle = '#FFE066';
      ctx.fillRect(sx - 2.5, nozzleY - 1, 5, 2.5);
      // Faint downward crimson-amber scanning beam
      const beamAlpha = reduced ? 0.24 : (0.18 + Math.sin(tNow * 0.008 + sx * 0.1) * 0.1);
      ctx.strokeStyle = `rgba(242, 100, 59, ${beamAlpha.toFixed(3)})`;
      ctx.lineWidth = litRight ? 2.4 : 1.6;
      ctx.beginPath();
      ctx.moveTo(sx, nozzleY + 1);
      ctx.lineTo(sx, sy + sh + 10);
      ctx.stroke();
      ctx.strokeStyle = `rgba(255, 224, 102, ${(beamAlpha * 0.9).toFixed(3)})`;
      ctx.lineWidth = 0.8;
      ctx.stroke();
    }

    // 6. 4 Beveled Forged-Bronze & Amber-Gold Wall Studs framing pillars & flipper bay
    for (let i = 0; i < FIRE_WALL_STUDS.length; i++) {
      const stud = FIRE_WALL_STUDS[i];
      const flash = Math.min(1, fv.studFlashMs[i] / 320);
      const s = stud.side;
      ctx.save();
      ctx.translate(stud.x, stud.y);

      if (flash > 0.05) {
        ctx.fillStyle = `rgba(255, 196, 68, ${(0.36 * flash).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(s * 3, 0, 14 + flash * 4, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.fillStyle = flash > 0.2 ? '#FFF4B0' : '#B86B2E';
      ctx.strokeStyle = '#120504';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-s * 1, -13);
      ctx.lineTo(s * 6, -6);
      ctx.lineTo(s * 6, 6);
      ctx.lineTo(-s * 1, 13);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = flash > 0.2 ? '#FFD166' : '#6E3E1B';
      ctx.beginPath();
      ctx.moveTo(-s * 1, 2);
      ctx.lineTo(s * 6, 2);
      ctx.lineTo(s * 6, 6);
      ctx.lineTo(-s * 1, 13);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#FFE066';
      ctx.beginPath();
      ctx.moveTo(0, -10);
      ctx.lineTo(s * 4.5, -5);
      ctx.lineTo(s * 4.5, -1);
      ctx.lineTo(0, -1);
      ctx.closePath();
      ctx.fill();

      ctx.restore();
    }

    // 7. 2 Sleek Obsidian & Forged-Bronze Angled Side Deflectors (exact physics segments)
    for (const [idx, x1, y1, x2, y2] of [
      [0, 18, 392, 42, 428],
      [1, 342, 392, 318, 428],
    ] as const) {
      const flash = Math.min(1, fv.deflectorFlashMs[idx] / 340);
      ctx.save();
      ctx.lineCap = 'round';
      if (flash > 0.05) {
        ctx.strokeStyle = `rgba(255, 168, 52, ${(0.44 * flash).toFixed(3)})`;
        ctx.lineWidth = 16;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
      }
      ctx.strokeStyle = '#120504';
      ctx.lineWidth = 11.0;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
      ctx.strokeStyle = flash > 0.2 ? '#FF9E2C' : '#5C3016';
      ctx.lineWidth = 6.4;
      ctx.stroke();
      ctx.strokeStyle = flash > 0.2 ? '#FFF6B8' : '#E8A84C';
      ctx.lineWidth = 2.0;
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();
    void p;
  }

  private drawFireMagmaPillars(
    ctx: CanvasRenderingContext2D,
    arena: BossArenaEngine,
    p: NonNullable<BossArenaEngine['config']>['palette'],
    now: number,
  ): void {
    const reduced = this.isReducedMotion();

    for (const pil of arena.pillars) {
      const scale = pil.recoilMs > 0 ? 1 + (pil.recoilMs / 180) * 0.16 : 1;
      const isFlash = pil.flashMs > 0;
      const isLit = pil.lit;
      const surgeMs = pil.id === 'left' ? arena.fireVolcano.leftPillarMs : arena.fireVolcano.rightPillarMs;
      const surge = Math.min(1, surgeMs / 580);
      const pulse = reduced ? 0.9 : 0.78 + Math.sin(now * 0.008 + (pil.id === 'left' ? 0 : 1.7)) * 0.22;

      ctx.save();
      ctx.translate(pil.x, pil.y);
      ctx.scale(scale, scale);

      // Luminous golden-amber multi-pass halo when LIT or surging (zero shadowBlur!)
      if (isLit || isFlash || surge > 0.08) {
        ctx.fillStyle = `rgba(255, 196, 62, ${((0.24 + surge * 0.22) * pulse).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(0, 0, pil.radius + 11 + surge * 4, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = 'rgba(255, 108, 32, 0.12)';
        ctx.beginPath();
        ctx.arc(0, 0, pil.radius + 6, 0, Math.PI * 2);
        ctx.fill();
      }

      // Outer forged-bronze bolted socket bezel
      ctx.fillStyle = '#180A09';
      ctx.beginPath();
      ctx.arc(0, 0, pil.radius + 4.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#120504';
      ctx.lineWidth = 6.2;
      ctx.beginPath();
      ctx.arc(0, 0, pil.radius + 3.2, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = isFlash ? '#FFFFFF' : isLit ? '#E8A84C' : '#6E3E1B';
      ctx.lineWidth = isLit ? 4.4 : 3.8;
      ctx.beginPath();
      ctx.arc(0, 0, pil.radius + 3.2, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = isFlash ? '#FFFFFF' : isLit ? '#FFF4B0' : '#B86B2E';
      ctx.lineWidth = isLit ? 1.8 : 1.2;
      ctx.beginPath();
      ctx.arc(0, 0, pil.radius + 3.2, 0, Math.PI * 2);
      ctx.stroke();

      // 5 forged-bronze bezel rivets
      for (let i = 0; i < 5; i++) {
        const a = Math.PI / 2 + (i * Math.PI * 2) / 5;
        const rx = Math.cos(a) * (pil.radius + 3.2);
        const ry = Math.sin(a) * (pil.radius + 3.2);
        ctx.fillStyle = '#120504';
        ctx.beginPath();
        ctx.arc(rx, ry, 1.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = isLit ? '#FFE875' : '#E8A84C';
        ctx.beginPath();
        ctx.arc(rx - 0.2, ry - 0.2, 0.75, 0, Math.PI * 2);
        ctx.fill();
      }

      // Armored octagonal encrypted firewall node core
      const drawOctagon = (r: number): void => {
        ctx.beginPath();
        for (let i = 0; i < 8; i++) {
          const a = Math.PI / 8 + (i * Math.PI * 2) / 8;
          const px = Math.cos(a) * r;
          const py = Math.sin(a) * r;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
      };
      ctx.fillStyle = isFlash ? '#FFFFFF' : '#1C0806';
      ctx.strokeStyle = isFlash ? '#FFFFFF' : isLit ? '#FFE066' : '#F2643B';
      ctx.lineWidth = isLit ? 2.2 : 1.6;
      drawOctagon(15.2);
      ctx.fill();
      ctx.stroke();

      // Inner crimson armor bezel + glowing hex firewall ring
      ctx.fillStyle = isLit ? '#5C1B12' : '#3D120C';
      drawOctagon(11.6);
      ctx.fill();
      ctx.strokeStyle = isLit ? '#FFF6B8' : '#FFE066';
      ctx.lineWidth = isLit ? 1.8 : 1.2;
      drawOctagon(7.8);
      ctx.stroke();
      ctx.fillStyle = isLit ? '#FFE066' : '#F2643B';
      ctx.beginPath();
      ctx.arc(0, 0, isLit ? 3.8 : 2.8, 0, Math.PI * 2);
      ctx.fill();

      if (isLit) {
        drawPixelText(ctx, 'LIT', 0, 26, '#FFE875', 1, 'center', '#120504');
      }

      ctx.restore();
    }
    void p;
  }

  private drawFireRelaunchVents(
    ctx: CanvasRenderingContext2D,
    arena: BossArenaEngine,
    p: NonNullable<BossArenaEngine['config']>['palette'],
    now: number,
  ): void {
    const reduced = this.isReducedMotion();
    const drawGrate = (gx: number, gy: number, active: boolean, flare: number): void => {
      const pulse = active ? 0.92 : reduced ? 0.52 : 0.44 + Math.sin(now * 0.007 + gx * 0.05) * 0.18;
      const r = active ? 13 : 10.5;
      ctx.save();
      ctx.translate(gx, gy);

      // Soft outer molten amber floor glow
      ctx.fillStyle = `rgba(255, 138, 36, ${((0.20 + flare * 0.34) * pulse).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(0, 0, r + 6 + flare * 5, 0, Math.PI * 2);
      ctx.fill();

      // Recessed dark magma shaft & forged-bronze collar ring
      ctx.fillStyle = '#140605';
      ctx.strokeStyle = '#120504';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = active || flare > 0.2 ? '#FFE066' : '#B86B2E';
      ctx.lineWidth = active || flare > 0.2 ? 2.2 : 1.7;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = active || flare > 0.2 ? '#FFF5B8' : '#E8A84C';
      ctx.lineWidth = 0.75;
      ctx.beginPath();
      ctx.arc(0, 0, r + 0.5, 0, Math.PI * 2);
      ctx.stroke();

      // Glowing ember grate slits inside iron housing
      ctx.strokeStyle = active || flare > 0.2 ? '#FFF5B8' : '#FF8C24';
      ctx.globalAlpha = Math.min(1, pulse + flare * 0.4);
      ctx.lineWidth = 1.6;
      for (const oy of [-4, 0, 4]) {
        const hw = Math.sqrt(Math.max(1, (r - 2.6) * (r - 2.6) - oy * oy));
        ctx.beginPath();
        ctx.moveTo(-hw, oy);
        ctx.lineTo(hw, oy);
        ctx.stroke();
      }
      ctx.restore();
    };

    const multiActive = Boolean(arena.extraBall) || arena.multiballTimerMs > 0;
    const leftFlare = Math.min(1, arena.fireVolcano.ventFlareMs[0] / 650);
    const rightFlare = Math.min(1, arena.fireVolcano.ventFlareMs[1] / 480);
    drawGrate(54, 514, multiActive, leftFlare);
    drawGrate(306, 514, arena.relaunchTimerMs > 0, rightFlare);
    void p;
  }

  private drawFireVolcanoFX(
    ctx: CanvasRenderingContext2D,
    arena: BossArenaEngine,
    now: number,
  ): void {
    // 1. Expanding molten shock rings
    for (const ring of arena.fireRings) {
      const prog = 1 - ring.lifeMs / Math.max(1, ring.maxLifeMs);
      const r = ring.startR + (ring.maxR - ring.startR) * (1 - Math.pow(1 - prog, 2));
      const alpha = Math.max(0, 1 - prog);
      ctx.save();
      ctx.globalAlpha = alpha * 0.85;
      ctx.strokeStyle = ring.color;
      ctx.lineWidth = 3.0 * alpha + 1.0;
      ctx.beginPath();
      ctx.arc(ring.x, ring.y, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = alpha * 0.92;
      ctx.strokeStyle = '#FFF7C2';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.arc(ring.x, ring.y, r * 0.93, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 2. Arcing fiery magma-ember streams leaping between pillars, vents & Table2Boss
    for (const st of arena.fireStreams) {
      const alpha = Math.max(0, Math.min(1, st.lifeMs / Math.max(1, st.maxLifeMs)));
      const dx = st.x2 - st.x1;
      const dy = st.y2 - st.y1;
      const dist = Math.hypot(dx, dy) || 1;
      const nx = -dy / dist;
      const ny = dx / dist;
      const flicker = Math.floor(now / 45);
      const segs = 7;

      const pts: [number, number][] = [];
      for (let i = 0; i <= segs; i++) {
        const t = i / segs;
        const arcOff = Math.sin(t * Math.PI) * st.arch;
        const hash = Math.sin(st.seed + i * 17.3 + flicker * 6.1) * 43758.5453;
        const jitter = i === 0 || i === segs ? 0 : ((hash - Math.floor(hash)) * 2 - 1) * 5.2;
        pts.push([st.x1 + dx * t + nx * (arcOff + jitter), st.y1 + dy * t + ny * (arcOff + jitter)]);
      }

      const trace = (): void => {
        ctx.beginPath();
        ctx.moveTo(pts[0][0], pts[0][1]);
        for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
      };

      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      // Wide fiery glow stroke
      ctx.globalAlpha = alpha * 0.38;
      ctx.strokeStyle = st.color;
      ctx.lineWidth = st.width * 2.8;
      trace();
      ctx.stroke();

      // Main magma ribbon
      ctx.globalAlpha = Math.min(1, alpha * 1.1);
      ctx.strokeStyle = st.color;
      ctx.lineWidth = st.width;
      trace();
      ctx.stroke();

      // White-hot molten core
      ctx.strokeStyle = st.coreColor;
      ctx.lineWidth = Math.max(1.0, st.width * 0.45);
      trace();
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawWaterCavernBackdrop(
    ctx: CanvasRenderingContext2D,
    arena: BossArenaEngine,
    _p: NonNullable<BossArenaEngine['config']>['palette'],
    now: number,
  ): void {
    const wc = arena.waterCavern;
    const causticBoost = Math.min(1, wc.causticFlareMs / 560);
    const overloadBoost = Math.min(1, wc.bossOverloadMs / 520);
    const victoryBoost = arena.phase === 'VICTORY' ? 0.28 : 0;
    const glowBoost = Math.min(1, causticBoost * 0.5 + overloadBoost * 0.35 + victoryBoost);

    // 1. Deep cyber-navy mainframe vault gradient
    const bg = ctx.createLinearGradient(0, ARENA_TOP, 0, ARENA_HEIGHT);
    bg.addColorStop(0, '#0C1E33');
    bg.addColorStop(0.28, '#0A1A2D');
    bg.addColorStop(0.68, '#071322');
    bg.addColorStop(1, '#040B14');
    ctx.fillStyle = bg;
    ctx.fillRect(0, ARENA_TOP, ARENA_WIDTH, ARENA_HEIGHT - ARENA_TOP);

    // 2. Crisp recessed mainframe floor tile grid
    ctx.strokeStyle = `rgba(62, 196, 212, ${(0.08 + glowBoost * 0.08).toFixed(3)})`;
    ctx.lineWidth = 1;
    for (let x = 24; x < ARENA_WIDTH; x += 28) {
      ctx.beginPath();
      ctx.moveTo(x, ARENA_TOP);
      ctx.lineTo(x, ARENA_HEIGHT);
      ctx.stroke();
    }
    for (let y = ARENA_TOP + 24; y < ARENA_HEIGHT; y += 28) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(ARENA_WIDTH, y);
      ctx.stroke();
    }

    // 3. Glowing teal PCB floor conduit traces converging under APT29 C2 Core
    ctx.strokeStyle = overloadBoost > 0.15 ? 'rgba(255, 77, 94, 0.28)' : 'rgba(62, 196, 212, 0.22)';
    ctx.lineWidth = 2;
    const cx = ARENA_WIDTH * 0.5;
    for (const dx of [-110, -56, 56, 110]) {
      ctx.beginPath();
      ctx.moveTo(cx + dx, ARENA_TOP + 36);
      ctx.lineTo(cx + dx * 0.72, 310);
      ctx.lineTo(cx + dx * 0.35, 355);
      ctx.lineTo(cx + dx * 0.35, ARENA_HEIGHT - 20);
      ctx.stroke();
    }

    // 4. Concentric tactical radar lock-on floor rings centered beneath the C2 boss
    const ringPulse = 0.5 + 0.5 * Math.sin(now * 0.003);
    ctx.strokeStyle = overloadBoost > 0.15 ? '#FF4D5E' : '#3EC4D4';
    for (const rad of [54, 92, 128]) {
      ctx.globalAlpha = 0.12 + ringPulse * 0.08 + glowBoost * 0.1;
      ctx.lineWidth = rad === 92 ? 1.8 : 1.2;
      ctx.beginPath();
      ctx.arc(cx, 274, rad, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // 5. Overhead horizontal server rack bus bars at rear bulkhead
    ctx.fillStyle = '#0F253E';
    ctx.fillRect(16, ARENA_TOP + 12, ARENA_WIDTH - 32, 30);
    ctx.strokeStyle = '#3EC4D4';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(16, ARENA_TOP + 12, ARENA_WIDTH - 32, 30);
    for (let i = 0; i < 16; i++) {
      const lx = 26 + i * 20;
      const lit = (Math.floor(now / 240) + i) % 3 === 0;
      ctx.fillStyle = overloadBoost > 0.2 ? '#FF4D5E' : lit ? '#3EC4D4' : '#183654';
      ctx.fillRect(lx, ARENA_TOP + 22, 8, 4);
      ctx.fillStyle = (Math.floor(now / 380) + i * 2) % 4 === 0 ? '#FFE066' : '#152E4A';
      ctx.fillRect(lx, ARENA_TOP + 30, 8, 4);
    }
  }

  private drawWaterCavernWalls(
    ctx: CanvasRenderingContext2D,
    arena: BossArenaEngine,
    _p: NonNullable<BossArenaEngine['config']>['palette'],
    now: number,
  ): void {
    const wc = arena.waterCavern;
    const leftSurge = Math.min(1, wc.leftCoralMs / 560);
    const rightSurge = Math.min(1, wc.rightCoralMs / 560);

    const drawRackWall = (isLeft: boolean, surge: number): void => {
      const x = isLeft ? 0 : ARENA_WIDTH - 18;
      const innerX = isLeft ? 18 : ARENA_WIDTH - 18;

      ctx.save();
      // Armored steel server-rack wall slab
      ctx.fillStyle = '#0E2238';
      ctx.fillRect(x, ARENA_TOP, 18, ARENA_HEIGHT - ARENA_TOP);

      // Glowing inner containment rail
      ctx.fillStyle = surge > 0.15 ? '#FFE066' : '#3EC4D4';
      ctx.fillRect(isLeft ? innerX - 2.5 : innerX, ARENA_TOP, 2.5, ARENA_HEIGHT - ARENA_TOP);

      // Blinking vertical server rack LED bays along wall
      for (let ry = ARENA_TOP + 26; ry < ARENA_HEIGHT - 24; ry += 28) {
        ctx.fillStyle = '#071322';
        ctx.fillRect(x + 3, ry, 12, 20);
        for (let row = 0; row < 3; row++) {
          const lit = (Math.floor(now / 260) + row + Math.floor(ry / 28) + (isLeft ? 0 : 1)) % 3 === 0;
          ctx.fillStyle = surge > 0.2 ? '#FF4D5E' : lit ? '#3EC4D4' : '#1A3958';
          ctx.fillRect(x + 5, ry + 3 + row * 5.5, 4.5, 2.5);
          ctx.fillStyle = row === 1 && !lit ? '#FFE066' : '#142A42';
          ctx.fillRect(x + 10.5, ry + 3 + row * 5.5, 2.5, 2.5);
        }
      }
      ctx.restore();
    };

    drawRackWall(true, leftSurge);
    drawRackWall(false, rightSurge);

    // Top steel bulkhead bumper frame
    ctx.fillStyle = '#0F253E';
    ctx.fillRect(0, ARENA_TOP, ARENA_WIDTH, 10);
    ctx.fillStyle = '#3EC4D4';
    ctx.fillRect(0, ARENA_TOP + 9, ARENA_WIDTH, 2);
  }

  private drawWaterRubyPillars(
    ctx: CanvasRenderingContext2D,
    arena: BossArenaEngine,
    _p: NonNullable<BossArenaEngine['config']>['palette'],
    now: number,
  ): void {
    const drawHex = (r: number): void => {
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = -Math.PI / 2 + (i * Math.PI * 2) / 6;
        const vx = Math.cos(a) * r;
        const vy = Math.sin(a) * r;
        if (i === 0) ctx.moveTo(vx, vy);
        else ctx.lineTo(vx, vy);
      }
      ctx.closePath();
    };

    for (let i = 0; i < arena.pillars.length; i++) {
      const pil = arena.pillars[i];
      const hit = pil.flashMs > 0;
      const r = hit ? pil.radius + 2 : pil.radius;
      const pulse = 0.5 + 0.5 * Math.sin(now * 0.008 + i * 2.1);

      ctx.save();
      ctx.translate(Math.round(pil.x), Math.round(pil.y));

      // Floor energy aura
      ctx.strokeStyle = hit ? '#FFFFFF' : '#3EC4D4';
      ctx.globalAlpha = 0.25 + pulse * 0.25;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, r + 5 + pulse * 2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;

      // Dark outer hex casing
      ctx.fillStyle = '#06111F';
      drawHex(r + 2.5);
      ctx.fill();

      // Armored steel pylon body
      ctx.fillStyle = hit ? '#FFFFFF' : '#1B3652';
      drawHex(r);
      ctx.fill();
      ctx.strokeStyle = hit ? '#FFE066' : '#FF4D5E';
      ctx.lineWidth = 1.6;
      ctx.stroke();

      // Pulsing firewall core
      ctx.fillStyle = hit ? '#FFE066' : '#FF4D5E';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.48, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.22, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }
  }

  private drawWaterRelaunchGeyser(
    ctx: CanvasRenderingContext2D,
    arena: BossArenaEngine,
    _p: NonNullable<BossArenaEngine['config']>['palette'],
    now: number,
  ): void {
    const active = arena.relaunchTimerMs > 0;
    const flare = Math.min(1, arena.waterCavern.geyserFlareMs / 460);
    const pulse = active ? 0.92 : 0.45 + Math.sin(now * 0.006) * 0.2;
    const gx = 180;
    const gy = 592;

    ctx.save();
    ctx.translate(gx, gy);

    // Concentric EMP launch pad rings
    ctx.strokeStyle = active ? '#FFE066' : '#3EC4D4';
    ctx.globalAlpha = pulse * 0.8;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(0, 0, 26 + flare * 10, 10 + flare * 4, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#0D263E';
    ctx.globalAlpha = 0.9;
    ctx.beginPath();
    ctx.ellipse(0, 0, 18, 7, 0, 0, Math.PI * 2);
    ctx.fill();

    // Vertical EMP pulse beam while relaunching
    if (active || flare > 0.05) {
      ctx.fillStyle = active ? 'rgba(62, 196, 212, 0.34)' : 'rgba(62, 196, 212, 0.16)';
      ctx.fillRect(-10, -76, 20, 76);
      ctx.fillStyle = '#FFFFFF';
      ctx.globalAlpha = 0.5 + flare * 0.4;
      ctx.fillRect(-2, -68, 4, 68);
    }

    ctx.globalAlpha = 1;
    ctx.restore();
  }

  private drawWaterCavernFX(
    ctx: CanvasRenderingContext2D,
    arena: BossArenaEngine,
    now: number,
  ): void {
    // 1. Floating square digital packet motes (replaces silt bubbles)
    for (let i = 0; i < arena.waterBubbles.length; i++) {
      const bub = arena.waterBubbles[i];
      const frac = Math.max(0, Math.min(1, bub.lifeMs / bub.maxLifeMs));
      const sz = Math.max(1.5, bub.radius * 1.15);
      ctx.save();
      ctx.globalAlpha = frac * 0.7;
      ctx.fillStyle = i % 3 === 0 ? '#FFE066' : '#3EC4D4';
      ctx.fillRect(Math.round(bub.x - sz * 0.5), Math.round(bub.y - sz * 0.5), sz, sz);
      ctx.restore();
    }

    // 2. Subtle horizontal cyber-telemetry scanlines
    ctx.save();
    ctx.fillStyle = 'rgba(62, 196, 212, 0.045)';
    const shift = Math.floor(now * 0.03) % 10;
    for (let y = ARENA_TOP + shift; y < ARENA_HEIGHT; y += 10) {
      ctx.fillRect(18, y, ARENA_WIDTH - 36, 1);
    }
    ctx.restore();
  }

  private drawCavernWalls(
    ctx: CanvasRenderingContext2D,
    arena: BossArenaEngine,
    p: NonNullable<BossArenaEngine['config']>['palette'],
    now: number,
  ): void {
    // Outer rocky cavern shell framing the dome & sides
    ctx.save();
    ctx.fillStyle = p.wallDark;
    ctx.beginPath();
    ctx.moveTo(0, ARENA_TOP);
    ctx.lineTo(ARENA_WIDTH, ARENA_TOP);
    ctx.lineTo(ARENA_WIDTH, ARENA_HEIGHT);
    ctx.lineTo(245, ARENA_HEIGHT);
    ctx.lineTo(245, 570);
    ctx.lineTo(342, 488);
    for (let i = arena.archPoints.length - 1; i >= 0; i--) {
      ctx.lineTo(arena.archPoints[i].x, arena.archPoints[i].y);
    }
    ctx.lineTo(18, 488);
    ctx.lineTo(115, 570);
    ctx.lineTo(115, ARENA_HEIGHT);
    ctx.lineTo(0, ARENA_HEIGHT);
    ctx.closePath();
    ctx.fill();

    // Inner mid-tone rocky rim highlight
    ctx.strokeStyle = p.wallHighlight;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(115, 566);
    ctx.lineTo(18, 486);
    ctx.lineTo(18, 225);
    for (const pt of arena.archPoints) {
      ctx.lineTo(pt.x, pt.y);
    }
    ctx.lineTo(342, 486);
    ctx.lineTo(245, 566);
    ctx.stroke();

    ctx.strokeStyle = '#06111D';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Jagged subterranean stalactites hanging from the upper cavern ceiling
    const stalactites: [number, number, number, number][] = [
      [62, 148, 12, 22],
      [104, 124, 10, 18],
      [256, 124, 10, 18],
      [298, 148, 12, 22],
    ];
    for (const [sx, sy, sw, sh] of stalactites) {
      ctx.fillStyle = p.wallMid;
      ctx.strokeStyle = '#06111D';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(sx - sw * 0.5, sy);
      ctx.lineTo(sx + sw * 0.5, sy);
      ctx.lineTo(sx, sy + sh);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Glowing cyan bioluminescent crystal veins embedded in the side cave walls
    const pulse = 0.65 + Math.sin(now * 0.005) * 0.35;
    for (const [vx, vy, side] of [
      [12, 310, 1],
      [12, 430, 1],
      [348, 310, -1],
      [348, 430, -1],
    ] as const) {
      ctx.save();
      ctx.globalAlpha = pulse;
      ctx.fillStyle = p.crystalGlow;
      ctx.beginPath();
      ctx.moveTo(vx, vy - 10);
      ctx.lineTo(vx + side * 8, vy - 2);
      ctx.lineTo(vx + side * 5, vy + 9);
      ctx.lineTo(vx, vy + 12);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = p.crystalCore;
      ctx.fillRect(vx + (side > 0 ? 1 : -4), vy - 3, 3, 6);
      ctx.restore();
    }

    // Side wall deflector rocks above the flipper ledges
    for (const [x1, y1, x2, y2] of [
      [18, 392, 42, 428],
      [342, 392, 318, 428],
    ]) {
      ctx.strokeStyle = '#06111D';
      ctx.lineWidth = 10;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
      ctx.strokeStyle = p.wallHighlight;
      ctx.lineWidth = 5;
      ctx.stroke();
    }

    ctx.restore();
  }

  private drawWhirlpools(
    ctx: CanvasRenderingContext2D,
    arena: BossArenaEngine,
    p: NonNullable<BossArenaEngine['config']>['palette'],
    now: number,
  ): void {
    const fade = Math.min(1, arena.boss.whirlpoolActiveMs / 600);
    const isFire = arena.config?.tableId === 'table2';
    ctx.save();

    for (let idx = 0; idx < arena.whirlpools.length; idx++) {
      const wp = arena.whirlpools[idx];
      const isPulling = arena.activeWhirlpoolIndex === idx && arena.activeWhirlpoolPull > 0;
      const pull = isPulling ? arena.activeWhirlpoolPull : 0;
      const waterSurge = !isFire && arena.config?.tableId === 'table1'
        ? Math.min(1, arena.waterCavern.vortexSurgeMs[idx] / 260)
        : 0;

      ctx.save();
      ctx.globalAlpha = Math.min(1, (0.82 + pull * 0.16 + waterSurge * 0.14) * fade);
      ctx.translate(wp.x, wp.y);

      // Recessed deep vortex core gradient
      const coreGrad = ctx.createRadialGradient(0, 0, 2, 0, 0, wp.radius * 1.15);
      coreGrad.addColorStop(0, isFire ? 'rgba(20, 4, 2, 0.72)' : 'rgba(2, 10, 20, 0.72)');
      coreGrad.addColorStop(0.45, isFire ? 'rgba(110, 24, 10, 0.32)' : 'rgba(14, 72, 102, 0.34)');
      coreGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = coreGrad;
      ctx.beginPath();
      ctx.arc(0, 0, wp.radius * 1.15, 0, Math.PI * 2);
      ctx.fill();

      // Active outer reach & pull-ripple feedback when the ball enters the vortex field
      if (isPulling || waterSurge > 0.1) {
        const pulseR = wp.radius * (1.1 + 0.32 * Math.sin(now * 0.02));
        ctx.strokeStyle = p.hazardSecondary;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(0, 0, pulseR, 0, Math.PI * 2);
        ctx.stroke();
      }

      // 4 multi-speed concentric current arcs
      for (let ring = 0; ring < 4; ring++) {
        ctx.save();
        ctx.rotate(now * (0.0055 + (3 - ring) * 0.0022) * wp.spinSign);
        const r = 8 + ring * 11;
        ctx.strokeStyle = ring < 2 ? p.hazardSecondary : p.hazardPrimary;
        ctx.lineWidth = 2.6 - ring * 0.42;
        ctx.beginPath();
        ctx.arc(0, 0, r, ring * 1.35, ring * 1.35 + Math.PI * 1.42);
        ctx.stroke();
        ctx.restore();
      }

      // Orbiting cyan/gold data packets (table1) or foam beads
      for (let b = 0; b < 5; b++) {
        const ang = now * (0.007 + (b % 2) * 0.003) * wp.spinSign + (b * Math.PI * 2) / 5;
        const br = 12 + b * 6.8;
        if (arena.config?.tableId === 'table1') {
          ctx.fillStyle = b % 2 === 0 ? '#3EC4D4' : '#FFE066';
          ctx.fillRect(Math.cos(ang) * br - 2, Math.sin(ang) * br - 2, 4, 4);
        } else {
          ctx.fillStyle = '#FFFFFF';
          ctx.beginPath();
          ctx.arc(Math.cos(ang) * br, Math.sin(ang) * br, 1.4 + (b % 2) * 0.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      ctx.restore();

      // Subtle curved water-wake lines pulling between the ball and active whirlpool eye
      if (isPulling && arena.relaunchTimerMs <= 0) {
        const bx = arena.ball.position.x;
        const by = arena.ball.position.y;
        const midX = (wp.x + bx) * 0.5 + (by - wp.y) * 0.14 * wp.spinSign;
        const midY = (wp.y + by) * 0.5 - (bx - wp.x) * 0.14 * wp.spinSign;
        ctx.save();
        ctx.globalAlpha = (0.35 + pull * 0.5) * fade;
        ctx.strokeStyle = p.hazardSecondary;
        ctx.lineWidth = 1.6;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.quadraticCurveTo(midX, midY, wp.x, wp.y);
        ctx.stroke();
        ctx.restore();
      }
    }
    ctx.restore();
  }

  private drawPowerSlamFX(
    ctx: CanvasRenderingContext2D,
    arena: BossArenaEngine,
    p: NonNullable<BossArenaEngine['config']>['palette'],
    now: number,
  ): void {
    const b = arena.boss;
    // Telegraph warning ring on cave floor
    if (b.slamAttackTelegraphMs > 0) {
      const pulse = 0.55 + Math.sin(now * 0.03) * 0.45;
      ctx.save();
      ctx.globalAlpha = pulse;
      ctx.strokeStyle = p.shockwaveSecondary;
      ctx.lineWidth = 2.4;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.arc(b.slamX, b.slamY, 42, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255, 82, 58, 0.22)';
      ctx.fill();
      ctx.restore();
    }

    // Expanding PowerSlam / Overload ground-slam shockwave ring
    if (b.slamAttackSlamMs > 0) {
      const alpha = b.slamAttackSlamMs / 480;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = p.shockwavePrimary;
      ctx.lineWidth = 4.5 * alpha + 1;
      ctx.beginPath();
      ctx.arc(b.slamX, b.slamY, b.shockwaveRadius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = p.shockwaveSecondary;
      ctx.lineWidth = 2.2 * alpha + 0.5;
      ctx.beginPath();
      ctx.arc(b.slamX, b.slamY, b.shockwaveRadius * 0.72, 0, Math.PI * 2);
      ctx.stroke();
      if (arena.config?.tableId === 'table3') {
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        const spikes = 16;
        for (let i = 0; i <= spikes; i++) {
          const ang = (i / spikes) * Math.PI * 2 + now * 0.008;
          const r = b.shockwaveRadius * (i % 2 === 0 ? 1.04 : 0.91);
          const px = b.slamX + Math.cos(ang) * r;
          const py = b.slamY + Math.sin(ang) * r;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.stroke();
      } else if (arena.config?.tableId === 'table2') {
        ctx.strokeStyle = '#FFF5B8';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        const spikes = 14;
        for (let i = 0; i <= spikes; i++) {
          const ang = (i / spikes) * Math.PI * 2 + now * 0.004;
          const r = b.shockwaveRadius * (i % 2 === 0 ? 1.07 : 0.89);
          const px = b.slamX + Math.cos(ang) * r;
          const py = b.slamY + Math.sin(ang) * r;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.stroke();
        // Glowing radial molten fissure cracks
        ctx.strokeStyle = '#FF7B24';
        ctx.lineWidth = 1.4;
        for (let k = 0; k < 6; k++) {
          const ang = (Math.PI * 2 * k) / 6 + 0.35;
          ctx.beginPath();
          ctx.moveTo(b.slamX + Math.cos(ang) * 14, b.slamY + Math.sin(ang) * 14);
          ctx.lineTo(
            b.slamX + Math.cos(ang + 0.14) * b.shockwaveRadius * 0.55,
            b.slamY + Math.sin(ang + 0.14) * b.shockwaveRadius * 0.55,
          );
          ctx.lineTo(
            b.slamX + Math.cos(ang) * b.shockwaveRadius * 0.96,
            b.slamY + Math.sin(ang) * b.shockwaveRadius * 0.96,
          );
          ctx.stroke();
        }
      } else if (arena.config?.tableId === 'table1') {
        // Pressurized underwater bubble-crest droplets ringing the PowerSlam shockwave
        for (let k = 0; k < 14; k++) {
          const ang = (Math.PI * 2 * k) / 14 + now * 0.004;
          const br = b.shockwaveRadius * (k % 2 === 0 ? 1.03 : 0.88);
          const bx = b.slamX + Math.cos(ang) * br;
          const by = b.slamY + Math.sin(ang) * br;
          ctx.fillStyle = k % 2 === 0 ? '#FFFFFF' : '#A6F7FF';
          ctx.beginPath();
          ctx.arc(bx, by, k % 2 === 0 ? 2.1 : 1.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }
  }

  private drawFireballs(
    ctx: CanvasRenderingContext2D,
    arena: BossArenaEngine,
    now: number,
  ): void {
    if (arena.fireballs.length === 0) return;
    ctx.save();
    for (const fb of arena.fireballs) {
      // Ember / homing gold streak trail
      for (let i = 0; i < fb.trail.length; i++) {
        const pt = fb.trail[i];
        const frac = (i + 1) / (fb.trail.length + 1);
        ctx.globalAlpha = frac * (fb.deflected ? 0.72 : 0.48);
        ctx.fillStyle = fb.deflected ? '#FFF6B8' : '#FF5722';
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, fb.radius * frac * 0.75, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      const pulse = 1 + Math.sin(now * 0.03 + fb.x) * 0.14;
      const r = fb.radius * pulse;
      const aura = ctx.createRadialGradient(fb.x, fb.y, 1.5, fb.x, fb.y, r * 1.9);
      if (fb.deflected) {
        aura.addColorStop(0, 'rgba(255, 255, 255, 0.98)');
        aura.addColorStop(0.45, 'rgba(255, 224, 102, 0.82)');
        aura.addColorStop(1, 'rgba(255, 159, 28, 0)');
      } else {
        aura.addColorStop(0, 'rgba(255, 232, 130, 0.95)');
        aura.addColorStop(0.5, 'rgba(255, 87, 34, 0.75)');
        aura.addColorStop(1, 'rgba(255, 34, 0, 0)');
      }
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(fb.x, fb.y, r * 1.9, 0, Math.PI * 2);
      ctx.fill();

      // Core orb
      ctx.fillStyle = fb.deflected ? '#FFFFFF' : '#2D0A06';
      ctx.strokeStyle = fb.deflected ? '#FFE066' : '#FF8C3B';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.arc(fb.x, fb.y, fb.radius * 0.72, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = fb.deflected ? '#FFE066' : '#FFF6B8';
      ctx.beginPath();
      ctx.arc(fb.x - 1.5, fb.y - 1.5, fb.radius * 0.34, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawPillars(
    ctx: CanvasRenderingContext2D,
    arena: BossArenaEngine,
    p: NonNullable<BossArenaEngine['config']>['palette'],
    now: number,
  ): void {
    const isFire = arena.config?.tableId === 'table2';
    for (const pil of arena.pillars) {
      const scale = pil.recoilMs > 0 ? 1 + (pil.recoilMs / 180) * 0.16 : 1;
      const isFlash = pil.flashMs > 0;
      const isLit = isFire && pil.lit;
      ctx.save();
      ctx.translate(pil.x, pil.y);
      ctx.scale(scale, scale);

      // Glowing stalagmite / obsidian thermal aura
      ctx.fillStyle = isFlash
        ? 'rgba(255, 242, 178, 0.45)'
        : isLit
          ? 'rgba(255, 224, 102, 0.44)'
          : isFire
            ? 'rgba(255, 159, 28, 0.24)'
            : 'rgba(79, 230, 245, 0.18)';
      ctx.beginPath();
      ctx.arc(0, 0, pil.radius + (isLit ? 7 : 5) + Math.sin(now * 0.008) * 1.5, 0, Math.PI * 2);
      ctx.fill();

      // Rocky stalagmite base ring
      ctx.fillStyle = isLit ? '#5E2414' : p.pillarBase;
      ctx.strokeStyle = isLit ? '#FFE066' : '#06111D';
      ctx.lineWidth = isLit ? 2.4 : 2;
      ctx.beginPath();
      ctx.arc(0, 0, pil.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Faceted glowing crystal core
      ctx.fillStyle = isFlash || isLit ? p.pillarFlash : p.pillarCrystal;
      ctx.strokeStyle = '#06111D';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(0, -12);
      ctx.lineTo(10, -2);
      ctx.lineTo(7, 10);
      ctx.lineTo(-7, 10);
      ctx.lineTo(-10, -2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(-3, -7, 4, 4);

      if (isLit) {
        drawPixelText(ctx, 'LIT', 0, 22, '#FFE066', 1, 'center', PALETTE.BLACK);
      }

      ctx.restore();
    }
  }

  private drawRelaunchGeyser(
    ctx: CanvasRenderingContext2D,
    arena: BossArenaEngine,
    p: NonNullable<BossArenaEngine['config']>['palette'],
    now: number,
  ): void {
    const active = arena.relaunchTimerMs > 0;
    const isFire = arena.config?.tableId === 'table2';
    const pulse = active ? 0.85 : 0.35 + Math.sin(now * 0.006) * 0.15;
    ctx.save();
    ctx.globalAlpha = pulse;
    ctx.strokeStyle = p.crystalGlow;
    ctx.lineWidth = active ? 2.4 : 1.4;
    ctx.beginPath();
    ctx.arc(306, 514, active ? 13 : 9, 0, Math.PI * 2);
    ctx.stroke();

    if (isFire) {
      const multiActive = Boolean(arena.extraBall) || arena.multiballTimerMs > 0;
      ctx.globalAlpha = multiActive ? 0.85 : 0.32 + Math.sin(now * 0.006 + 1.2) * 0.14;
      ctx.strokeStyle = multiActive ? '#FFE066' : p.crystalGlow;
      ctx.lineWidth = multiActive ? 2.4 : 1.4;
      ctx.beginPath();
      ctx.arc(54, 514, multiActive ? 13 : 9, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  /**
   * Air-Gapped Quarantine Chamber boss renderer: renders the 4x2 LAZARUS GROUP
   * cyber-wiper mainframe sprite sheet with calibrated anchors, zero shadowBlur,
   * and an upgraded procedural fallback while decoding.
   */
  private drawVoltBoss3Core(
    ctx: CanvasRenderingContext2D,
    arena: BossArenaEngine,
    p: NonNullable<BossArenaEngine['config']>['palette'],
    now: number,
  ): void {
    const boss = arena.boss;
    const pose = resolveTable3BossPose({
      phase: arena.phase,
      phaseTimerMs: arena.phaseTimerMs,
      simTimeMs: arena.simTimeMs,
      guardActive: boss.guardActive,
      enraged: boss.enraged,
      exposedMs: boss.exposedMs,
      stunnedMs: boss.stunnedMs,
      flashMs: boss.flashMs,
      recoilMs: boss.recoilMs,
      recoilX: boss.recoilX,
      recoilY: boss.recoilY,
      slamAttackTelegraphMs: boss.slamAttackTelegraphMs,
      slamAttackSlamMs: boss.slamAttackSlamMs,
      bossOverloadMs: arena.electricCircuit.bossOverloadMs,
      reducedMotion: this.isReducedMotion(),
    });

    // Subtle grounded chamber floor shadow beneath hovering mainframe
    ctx.save();
    ctx.fillStyle = 'rgba(4, 8, 16, 0.48)';
    ctx.beginPath();
    ctx.ellipse(
      Math.round(boss.x + pose.offsetX),
      Math.round(boss.y + boss.radius * 0.92 + 6),
      boss.radius * 1.05,
      8.5,
      0,
      0,
      Math.PI * 2,
    );
    ctx.fill();
    ctx.restore();

    const drewSheet = drawTable3BossSprite(
      ctx,
      boss.x,
      boss.y,
      pose,
      arena.isVariant,
      TABLE3_BOSS_DRAW_W,
      TABLE3_BOSS_DRAW_H,
    );
    if (drewSheet) {
      // Subtle translucent cyan hex firewall aura when guard is active & sprite is visible
      if (boss.guardActive && !boss.enraged && boss.exposedMs <= 0) {
        ctx.save();
        ctx.strokeStyle = 'rgba(62, 196, 212, 0.65)';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(boss.x + pose.offsetX, boss.y + pose.offsetY, boss.radius + 12, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      return;
    }

    // Procedural DFIR LAZARUS GROUP fallback while sprite sheet decodes
    const bx = Math.round(boss.x + pose.offsetX);
    const by = Math.round(boss.y + pose.offsetY);
    const r = boss.radius;
    const hit = boss.flashMs > 0;
    const enraged = boss.enraged;
    const pulse = 0.5 + 0.5 * Math.sin(now * (enraged ? 0.018 : 0.008));

    ctx.save();
    ctx.translate(bx, by);
    const podColor = hit ? '#FFFFFF' : enraged ? '#FF5E3A' : '#3EC4D4';
    for (const side of [-1, 1]) {
      ctx.fillStyle = '#0B101D';
      ctx.fillRect(side * (r + 12) - 9, -18, 18, 36);
      ctx.fillStyle = podColor;
      ctx.fillRect(side * (r + 12) - 6, -15, 12, 30);
    }
    ctx.fillStyle = '#0B101D';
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

    ctx.fillStyle = hit ? '#FFFFFF' : enraged ? '#E04848' : '#162440';
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = -Math.PI / 2 + (i * Math.PI * 2) / 6;
      const vx = Math.cos(a) * (r - 1);
      const vy = Math.sin(a) * (r - 1);
      if (i === 0) ctx.moveTo(vx, vy);
      else ctx.lineTo(vx, vy);
    }
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = enraged ? '#FF5E3A' : '#F2C94C';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = '#0B101D';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.56, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = hit ? '#FFFFFF' : pulse > 0.45 ? '#F2C94C' : podColor;
    ctx.fillRect(-13, -4, 26, 8);
    ctx.fillRect(-4, -13, 8, 26);

    if (boss.guardActive) {
      ctx.strokeStyle = '#3EC4D4';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, r + 9, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
    void p;
  }

  private drawAbyssalBoss1Core(
    ctx: CanvasRenderingContext2D,
    arena: BossArenaEngine,
    _p: NonNullable<BossArenaEngine['config']>['palette'],
    now: number,
  ): void {
    // Upgraded 16-bit APT29 Cozy Bear C2 Server Boss
    const boss = arena.boss;
    const bx = Math.round(boss.x);
    const by = Math.round(boss.y + Math.sin(now * 0.0055) * 2.5);
    const r = boss.radius;
    const hit = boss.flashMs > 0;
    const enraged = boss.enraged;
    const shift = Math.sin(now * 0.009) * 3;

    ctx.save();
    ctx.translate(bx, by);

    // Grounded mainframe shadow
    ctx.fillStyle = 'rgba(2, 8, 16, 0.58)';
    ctx.beginPath();
    ctx.ellipse(0, r * 0.92, r * 1.15, 9, 0, 0, Math.PI * 2);
    ctx.fill();

    // Tethered cyber data-conduit cables linking side shield turrets
    for (const side of [-1, 1]) {
      const sx = side * (r + 14);
      const sy = -4 + shift * side;
      ctx.strokeStyle = enraged ? '#FF4D5E' : '#3EC4D4';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(side * (r * 0.65), 0);
      ctx.lineTo(sx, sy);
      ctx.stroke();

      // Side hex firewall shield turret node
      ctx.fillStyle = '#06111F';
      ctx.beginPath();
      ctx.arc(sx, sy, 15, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = hit ? '#FFFFFF' : enraged ? '#FF4D5E' : '#1E3C5C';
      ctx.beginPath();
      ctx.arc(sx, sy, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = enraged ? '#FFE066' : '#3EC4D4';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.fillStyle = enraged ? '#FFE066' : '#FF4D5E';
      ctx.fillRect(sx - 4, sy - 3, 8, 6);
    }

    // Rotating outer firewall shield segments
    ctx.save();
    ctx.rotate(now * (enraged ? 0.005 : 0.0028));
    ctx.strokeStyle = boss.guardActive ? '#FFE066' : enraged ? '#FF4D5E' : '#3EC4D4';
    ctx.lineWidth = boss.guardActive ? 3.5 : 2.2;
    for (let i = 0; i < 4; i++) {
      const a0 = (i * Math.PI) / 2 + 0.18;
      ctx.beginPath();
      ctx.arc(0, 0, r + 9, a0, a0 + Math.PI * 0.32);
      ctx.stroke();
    }
    ctx.restore();

    // Main hex-armored crimson/navy APT29 C2 Core Chassis
    ctx.fillStyle = '#040C17';
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = Math.PI / 8 + (i * Math.PI * 2) / 8;
      const vx = Math.cos(a) * (r + 3.5);
      const vy = Math.sin(a) * (r + 3.5);
      if (i === 0) ctx.moveTo(vx, vy);
      else ctx.lineTo(vx, vy);
    }
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = hit ? '#FFFFFF' : enraged ? '#4A1826' : '#152B44';
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = Math.PI / 8 + (i * Math.PI * 2) / 8;
      const vx = Math.cos(a) * r;
      const vy = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(vx, vy);
      else ctx.lineTo(vx, vy);
    }
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = enraged ? '#FF4D5E' : '#3EC4D4';
    ctx.lineWidth = 2.0;
    ctx.stroke();

    // Glowing crimson optical matrix core
    ctx.fillStyle = '#060F1A';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.58, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = hit ? '#FFFFFF' : '#FF4D5E';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.36, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = enraged ? '#FFE066' : '#FFFFFF';
    ctx.fillRect(-r * 0.22, -2.5, r * 0.44, 5);
    ctx.restore();
  }

  /**
   * 4x2 transparent Nano Banana Table2Boss Boss sprite sheet renderer
   * (dynamic slicing, calibrated anchor, lazy Variant cache, zero shadowBlur).
   */
  private drawVolcanicTable2Boss(
    ctx: CanvasRenderingContext2D,
    arena: BossArenaEngine,
    p: NonNullable<BossArenaEngine['config']>['palette'],
    now: number,
  ): void {
    const b = arena.boss;
    const fv = arena.fireVolcano;
    const isExposed = b.exposedMs > 0;
    const reduced = this.isReducedMotion();
    const tNow = reduced ? 0 : now;

    const pose = resolveTable2BossPose({
      phase: arena.phase,
      phaseTimerMs: arena.phaseTimerMs,
      simTimeMs: arena.simTimeMs,
      guardActive: b.guardActive,
      enraged: b.enraged,
      exposedMs: b.exposedMs,
      stunnedMs: b.stunnedMs,
      flashMs: b.flashMs,
      recoilMs: b.recoilMs,
      recoilX: b.recoilX,
      recoilY: b.recoilY,
      slamAttackTelegraphMs: b.slamAttackTelegraphMs,
      slamAttackSlamMs: b.slamAttackSlamMs,
      cannonRecoilMs: fv.cannonRecoilMs,
      cannonMuzzleFlashMs: fv.cannonMuzzleFlashMs,
      reducedMotion: reduced,
    });
    const isDefeated = pose.state === 'DEFEATED';
    const isStunned = pose.state === 'STUNNED';
    const isGuarding = pose.state === 'GUARD';

    // 1. Grounded dark obsidian caldera floor shadow
    ctx.save();
    ctx.globalAlpha = 0.56 * pose.alpha;
    ctx.fillStyle = '#0A0302';
    ctx.beginPath();
    ctx.ellipse(b.x + pose.offsetX, b.y + pose.offsetY + 34, 34, 11, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 2. Phase 2 enraged molten aura behind sprite (zero shadowBlur)
    if (b.enraged && !isDefeated) {
      const auraPulse = reduced ? 0.36 : 0.32 + 0.16 * Math.sin(tNow * 0.018);
      const aura = ctx.createRadialGradient(
        b.x + pose.offsetX,
        b.y + pose.offsetY,
        12,
        b.x + pose.offsetX,
        b.y + pose.offsetY,
        58,
      );
      aura.addColorStop(0, `rgba(255, 198, 72, ${(auraPulse * 0.85).toFixed(3)})`);
      aura.addColorStop(0.55, `rgba(255, 78, 24, ${(auraPulse * 0.72).toFixed(3)})`);
      aura.addColorStop(1, 'rgba(18, 5, 4, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(b.x + pose.offsetX, b.y + pose.offsetY, 58, 0, Math.PI * 2);
      ctx.fill();
    }

    // 3. Dynamically sliced 4x2 Table2Boss sprite sheet (crisp minimal silhouette fallback while decoding)
    const drewSprite = drawTable2BossBossSprite(
      ctx,
      b.x,
      b.y,
      pose,
      arena.isVariant,
      TABLE2_BOSS_DRAW_W,
      TABLE2_BOSS_DRAW_H,
    );

    if (!drewSprite) {
      ctx.save();
      ctx.globalAlpha = pose.alpha;
      ctx.translate(b.x + pose.offsetX, b.y + pose.offsetY);
      ctx.scale(pose.scale, pose.scale);

      const fallbackGrad = ctx.createRadialGradient(-8, -6, 4, 0, 4, 30);
      if (arena.isVariant) {
        fallbackGrad.addColorStop(0, '#FF8EC7');
        fallbackGrad.addColorStop(1, '#8A1E56');
      } else {
        fallbackGrad.addColorStop(0, '#FF6B4A');
        fallbackGrad.addColorStop(1, '#991F14');
      }
      ctx.fillStyle = fallbackGrad;
      ctx.strokeStyle = '#120504';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.ellipse(0, 4, 24, 22, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#F2D04B';
      ctx.beginPath();
      ctx.ellipse(-22, 2, 10, 7, 0.25, 0, Math.PI * 2);
      ctx.ellipse(22, 2, 10, 7, -0.25, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#FF9F1C';
      ctx.beginPath();
      ctx.ellipse(0, -20, 9, 10, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    if (isDefeated) return;

    // 4. Combat readability overlays on top of sprite (zero shadowBlur)
    ctx.save();
    ctx.translate(b.x + pose.offsetX, b.y + pose.offsetY);

    // FIREWALL GUARD amber hex shield arc when guarding
    if (isGuarding) {
      ctx.strokeStyle = 'rgba(255, 138, 36, 0.34)';
      ctx.lineWidth = 6.4;
      ctx.beginPath();
      ctx.arc(0, 8, 38, 0.14 * Math.PI, 0.86 * Math.PI);
      ctx.stroke();

      ctx.strokeStyle = '#E8A84C';
      ctx.lineWidth = 2.6;
      ctx.stroke();

      ctx.setLineDash([5, 5]);
      ctx.lineDashOffset = reduced ? 0 : -(tNow * 0.04);
      ctx.strokeStyle = '#FFF5B8';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // 2X CRIT! golden crown halo when exposed
    if (isExposed) {
      const pulse = reduced ? 0.85 : 0.72 + Math.sin(tNow * 0.025) * 0.28;
      ctx.save();
      ctx.globalAlpha = pulse;
      ctx.strokeStyle = '#FFE866';
      ctx.lineWidth = 2.1;
      ctx.beginPath();
      ctx.ellipse(0, -34, 15, 5.2, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Orbiting stun stars when stunned
    if (isStunned) {
      for (let st = 0; st < 3; st++) {
        const ang = (reduced ? 0 : tNow * 0.008) + (st * Math.PI * 2) / 3;
        ctx.fillStyle = st % 2 === 0 ? '#FFE866' : '#FF8C24';
        ctx.strokeStyle = '#120504';
        ctx.lineWidth = 1.0;
        ctx.beginPath();
        ctx.arc(Math.cos(ang) * 24, -40 + Math.sin(ang) * 6, 3.0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }

    // Phase 2 rising embers around enraged Table2Boss
    if (b.enraged && !reduced) {
      for (let e = 0; e < 5; e++) {
        const prog = (tNow * 0.0024 + e * 0.21) % 1;
        const ex = -22 + e * 11 + Math.sin(prog * 7 + e) * 4;
        const ey = -14 - prog * 28;
        ctx.save();
        ctx.globalAlpha = (1 - prog) * 0.8;
        ctx.fillStyle = e % 2 === 0 ? '#FFE866' : '#FF5A1F';
        ctx.beginPath();
        ctx.arc(ex, ey, 1.8 + (1 - prog) * 1.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    // Crisp status callout tag cleanly above flame crest
    if (isExposed) {
      drawPixelText(ctx, '2X CRIT!', 0, -58, '#FFE866', 1, 'center', PALETTE.BLACK);
    } else if (isStunned) {
      drawPixelText(ctx, 'STUNNED!', 0, -58, '#FFAE42', 1, 'center', PALETTE.BLACK);
    } else if (isGuarding) {
      drawPixelText(ctx, 'FIREWALL GUARD', 0, -58, '#FFE066', 1, 'center', PALETTE.BLACK);
    }

    ctx.restore();
    void p;
  }


  /**
   * Table 4 Temple Cave offscreen static masonry, ferns, monstera, hanging vines & mushrooms (zero shadowBlur).
   */
  private ensureGrassTempleStaticCache(arena: BossArenaEngine): HTMLCanvasElement {
    if (this.grassTempleStaticCache) return this.grassTempleStaticCache;

    const c = document.createElement('canvas');
    c.width = ARENA_WIDTH;
    c.height = ARENA_HEIGHT;
    const g = c.getContext('2d');
    if (!g) return c;

    // 1. Deep recessed emerald cave floor gradient
    const bg = g.createLinearGradient(0, ARENA_TOP, 0, ARENA_HEIGHT);
    bg.addColorStop(0, '#06180F');
    bg.addColorStop(0.32, '#092115');
    bg.addColorStop(0.75, '#0E2B1C');
    bg.addColorStop(1, '#07180F');
    g.fillStyle = bg;
    g.fillRect(0, ARENA_TOP, ARENA_WIDTH, ARENA_HEIGHT - ARENA_TOP);

    // Subtle soft cave basin contour
    const floorGrad = g.createRadialGradient(180, 405, 16, 180, 415, 186);
    floorGrad.addColorStop(0, '#123824');
    floorGrad.addColorStop(0.68, '#0B2417');
    floorGrad.addColorStop(1, 'rgba(6, 24, 15, 0)');
    g.fillStyle = floorGrad;
    g.beginPath();
    g.ellipse(180, 415, 160, 195, 0, 0, Math.PI * 2);
    g.fill();

    // 2. Outer carved Aztec / temple stone masonry shell
    g.save();
    g.fillStyle = '#122E1E';
    g.beginPath();
    g.moveTo(0, ARENA_TOP);
    g.lineTo(ARENA_WIDTH, ARENA_TOP);
    g.lineTo(ARENA_WIDTH, ARENA_HEIGHT);
    g.lineTo(342, ARENA_HEIGHT);
    g.lineTo(342, 225);
    for (let i = arena.archPoints.length - 1; i >= 0; i--) {
      g.lineTo(arena.archPoints[i].x, arena.archPoints[i].y);
    }
    g.lineTo(18, 225);
    g.lineTo(18, ARENA_HEIGHT);
    g.lineTo(0, ARENA_HEIGHT);
    g.closePath();
    g.fill();

    // Darkened stone lower apron pockets beneath angled flipper ledges
    g.beginPath();
    g.moveTo(18, 486);
    g.lineTo(115, 566);
    g.lineTo(115, ARENA_HEIGHT);
    g.lineTo(18, ARENA_HEIGHT);
    g.closePath();
    g.fill();
    g.beginPath();
    g.moveTo(342, 486);
    g.lineTo(245, 566);
    g.lineTo(245, ARENA_HEIGHT);
    g.lineTo(342, ARENA_HEIGHT);
    g.closePath();
    g.fill();

    // Clip masonry blocks strictly to outer wall shell & lower aprons
    g.beginPath();
    g.rect(0, ARENA_TOP, ARENA_WIDTH, ARENA_HEIGHT - ARENA_TOP);
    g.moveTo(18, 486);
    g.lineTo(18, 225);
    for (const pt of arena.archPoints) g.lineTo(pt.x, pt.y);
    g.lineTo(342, 225);
    g.lineTo(342, 486);
    g.lineTo(245, 566);
    g.lineTo(245, ARENA_HEIGHT);
    g.lineTo(115, ARENA_HEIGHT);
    g.lineTo(115, 566);
    g.closePath();
    g.clip('evenodd');

    // Stone brick courses + mortar lines
    const bH = 22;
    const bW = 28;
    for (let row = 0; row < 28; row++) {
      const y = ARENA_TOP + row * bH;
      const off = (row % 2) * (bW * 0.5);
      for (let col = -1; col < 14; col++) {
        const x = col * bW + off;
        const hash = Math.sin((col + 2.3) * 127.1 + (row + 4.1) * 311.7) * 43758.5453;
        const r = hash - Math.floor(hash);
        g.fillStyle = r < 0.3 ? '#143322' : r < 0.72 ? '#193D29' : '#1D4730';
        g.fillRect(x + 1, y + 1, bW - 2, bH - 2);
        // Top-left bevel highlight
        g.fillStyle = 'rgba(127, 245, 162, 0.08)';
        g.fillRect(x + 1, y + 1, bW - 2, 1.5);
        g.fillRect(x + 1, y + 1, 1.5, bH - 2);
        // Bottom-right mortar shadow
        g.fillStyle = '#0B1E13';
        g.fillRect(x, y + bH - 1.5, bW, 1.5);
        g.fillRect(x + bW - 1.5, y, 1.5, bH);
      }
    }

    // Engraved Aztec square-spiral & stepped glyphs along left/right columns & lower aprons
    const drawGlyph = (gx: number, gy: number, sz: number): void => {
      g.strokeStyle = 'rgba(10, 26, 17, 0.72)';
      g.lineWidth = 1.6;
      g.beginPath();
      g.moveTo(gx - sz, gy - sz);
      g.lineTo(gx + sz, gy - sz);
      g.lineTo(gx + sz, gy + sz);
      g.lineTo(gx - sz + 3, gy + sz);
      g.lineTo(gx - sz + 3, gy - sz + 3.5);
      g.lineTo(gx + sz - 3.5, gy - sz + 3.5);
      g.lineTo(gx + sz - 3.5, gy + sz - 3.5);
      g.stroke();

      g.strokeStyle = 'rgba(127, 245, 162, 0.09)';
      g.lineWidth = 0.8;
      g.strokeRect(gx - sz - 0.5, gy - sz - 0.5, sz * 2 + 1, sz * 2 + 1);
    };
    for (const [gx, gy, sz] of [
      [8, 128, 5.5],
      [350, 128, 5.5],
      [8, 286, 5.5],
      [350, 286, 5.5],
      [8, 444, 5.5],
      [350, 444, 5.5],
      [42, 548, 8],
      [74, 566, 7],
      [318, 548, 8],
      [286, 566, 7],
      [34, 598, 7],
      [326, 598, 7],
    ] as const) {
      drawGlyph(gx, gy, sz);
    }
    g.restore();

    // 3. Hanging moss drapes & vine curtains from upper dome arch
    const drawHangingVines = (sx: number, sy: number, len: number, curve: number): void => {
      g.strokeStyle = '#07170D';
      g.lineWidth = 3.2;
      g.beginPath();
      g.moveTo(sx, sy);
      g.quadraticCurveTo(sx + curve, sy + len * 0.5, sx + curve * 0.3, sy + len);
      g.stroke();

      g.strokeStyle = '#337542';
      g.lineWidth = 1.6;
      g.stroke();

      for (let d = 10; d < len; d += 12) {
        const t = d / len;
        const lx = sx + curve * (1 - t) * t * 2 + curve * 0.3 * t;
        const ly = sy + d;
        const side = Math.round(d / 12) % 2 === 0 ? 1 : -1;
        g.fillStyle = side > 0 ? '#3E994F' : '#266B36';
        g.strokeStyle = '#07170D';
        g.lineWidth = 0.9;
        g.beginPath();
        g.ellipse(lx + side * 4.5, ly, 4.4, 2.2, side * 0.55, 0, Math.PI * 2);
        g.fill();
        g.stroke();
      }
    };
    drawHangingVines(78, 128, 54, 14);
    drawHangingVines(104, 114, 62, -10);
    drawHangingVines(256, 114, 58, 12);
    drawHangingVines(284, 130, 50, -14);

    // Tattered moss curtains
    const drawMossDrape = (mx: number, my: number, mw: number, mh: number): void => {
      g.fillStyle = '#2B6135';
      g.beginPath();
      g.moveTo(mx, my);
      g.lineTo(mx + mw, my);
      for (let i = 4; i >= 0; i--) {
        const tx = mx + (mw * i) / 4;
        const drop = (i % 2 === 0 ? 1 : 0.55) * mh;
        g.lineTo(tx, my + drop);
      }
      g.closePath();
      g.fill();

      g.fillStyle = '#47944C';
      g.fillRect(mx + 2, my, mw - 4, 4);
    };
    drawMossDrape(68, 122, 26, 22);
    drawMossDrape(262, 120, 28, 24);
    drawMossDrape(52, 512, 34, 16);
    drawMossDrape(272, 512, 36, 16);

    // 4. Lush layered jungle ferns sweeping from upper arch shoulders
    const drawFern = (fx: number, fy: number, angle: number, scale: number): void => {
      g.save();
      g.translate(fx, fy);
      g.scale(scale, scale);
      g.rotate(angle);
      const len = 46;
      g.strokeStyle = '#07170D';
      g.lineWidth = 2.6;
      g.beginPath();
      g.moveTo(0, 0);
      g.quadraticCurveTo(len * 0.5, -5, len, 2);
      g.stroke();
      g.strokeStyle = '#56BA66';
      g.lineWidth = 1.1;
      g.stroke();
      for (let d = 7; d < len - 2; d += 5.5) {
        const w = (1 - d / len) * 9 + 2.5;
        for (const s of [-1, 1]) {
          g.fillStyle = s > 0 ? '#2E8744' : '#3EA856';
          g.strokeStyle = '#07170D';
          g.lineWidth = 0.7;
          g.beginPath();
          g.ellipse(d, s * w * 0.52, 4.2, w * 0.42, s * 0.58, 0, Math.PI * 2);
          g.fill();
          g.stroke();
        }
      }
      g.restore();
    };
    drawFern(16, 198, 0.35, 0.96);
    drawFern(12, 226, -0.15, 0.85);
    drawFern(344, 198, Math.PI - 0.35, 0.96);
    drawFern(348, 226, Math.PI + 0.15, 0.85);

    // 5. Broad tropical & perforated monstera leaves flanking mid/lower walls
    const drawMonsteraLeaf = (lx: number, ly: number, ang: number, sz: number): void => {
      g.save();
      g.translate(lx, ly);
      g.rotate(ang);
      g.fillStyle = '#1D5E32';
      g.strokeStyle = '#07170D';
      g.lineWidth = 1.4;
      g.beginPath();
      g.moveTo(0, 0);
      g.bezierCurveTo(-sz * 0.85, -sz * 0.3, -sz * 0.9, -sz * 1.15, 0, -sz * 1.4);
      g.bezierCurveTo(sz * 0.9, -sz * 1.15, sz * 0.85, -sz * 0.3, 0, 0);
      g.closePath();
      g.fill();
      g.stroke();

      // Perforation notches
      g.fillStyle = '#0B2114';
      for (const s of [-1, 1]) {
        g.beginPath();
        g.ellipse(s * sz * 0.45, -sz * 0.62, sz * 0.2, sz * 0.08, s * 0.35, 0, Math.PI * 2);
        g.fill();
        g.beginPath();
        g.ellipse(s * sz * 0.38, -sz * 0.96, sz * 0.18, sz * 0.07, s * 0.4, 0, Math.PI * 2);
        g.fill();
      }
      // Central leaf vein
      g.strokeStyle = '#4EBA66';
      g.lineWidth = 1.1;
      g.beginPath();
      g.moveTo(0, -1);
      g.lineTo(0, -sz * 1.28);
      g.stroke();
      g.restore();
    };
    drawMonsteraLeaf(26, 368, 0.72, 22);
    drawMonsteraLeaf(334, 368, -0.72, 22);
    drawMonsteraLeaf(28, 492, 0.55, 25);
    drawMonsteraLeaf(332, 492, -0.55, 25);
    drawMonsteraLeaf(58, 536, 0.95, 20);
    drawMonsteraLeaf(302, 536, -0.95, 20);

    this.grassTempleStaticCache = c;
    return c;
  }

  private drawGrassTempleBackdrop(
    ctx: CanvasRenderingContext2D,
    arena: BossArenaEngine,
    _p: NonNullable<BossArenaEngine['config']>['palette'],
    now: number,
  ): void {
    // 1. Blit cached static carved temple masonry, jungle ferns, monstera & hanging vines
    ctx.drawImage(this.ensureGrassTempleStaticCache(arena), 0, 0);

    // 2. Animated volumetric overhead skylight sunbeam shaft (142..218 widening to 88..272)
    const beamBreath = 0.8 + Math.sin(now * 0.0018) * 0.2;
    const beamAlpha = (arena.phase === 'VICTORY' ? 0.38 : 0.19) * beamBreath;
    const shaftG = ctx.createLinearGradient(180, ARENA_TOP + 34, 180, 355);
    shaftG.addColorStop(0, `rgba(218, 252, 188, ${beamAlpha.toFixed(3)})`);
    shaftG.addColorStop(0.55, `rgba(116, 224, 148, ${(beamAlpha * 0.58).toFixed(3)})`);
    shaftG.addColorStop(1, 'rgba(9, 33, 21, 0)');
    ctx.fillStyle = shaftG;
    ctx.beginPath();
    ctx.moveTo(142, ARENA_TOP + 36);
    ctx.lineTo(218, ARENA_TOP + 36);
    ctx.lineTo(272, 355);
    ctx.lineTo(88, 355);
    ctx.closePath();
    ctx.fill();

    // 3. Subtle pulsing golden-amber & aqua-mint bioluminescent mushrooms along lower corners
    const mushrooms: Array<[number, number, number, 'gold' | 'aqua']> = [
      [34, 344, 0.85, 'aqua'],
      [42, 352, 0.65, 'aqua'],
      [62, 514, 0.9, 'gold'],
      [71, 520, 0.68, 'gold'],
      [294, 516, 0.95, 'gold'],
      [304, 522, 0.72, 'gold'],
      [322, 350, 0.8, 'aqua'],
      [48, 594, 1.0, 'aqua'],
      [58, 600, 0.74, 'aqua'],
      [314, 596, 0.95, 'aqua'],
    ];
    for (let i = 0; i < mushrooms.length; i++) {
      const [mx, my, sc, kind] = mushrooms[i];
      const pulse = 0.65 + 0.35 * Math.sin(now * 0.0038 + i * 1.3);
      ctx.save();
      ctx.translate(mx, my);
      ctx.scale(sc, sc);
      ctx.fillStyle =
        kind === 'gold'
          ? `rgba(242, 201, 76, ${(0.22 * pulse).toFixed(2)})`
          : `rgba(110, 245, 200, ${(0.24 * pulse).toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(0, -3, 8.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#D8E0C0';
      ctx.fillRect(-1.4, -2, 2.8, 6);
      ctx.fillStyle = kind === 'gold' ? '#F2C94C' : '#6DF5C8';
      ctx.strokeStyle = '#07170D';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(0, -2, 4.8, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = kind === 'gold' ? '#FFF6B8' : '#D8FFF0';
      ctx.fillRect(-2, -5.2, 1.4, 1.4);
      ctx.fillRect(1.2, -4.4, 1.2, 1.2);
      ctx.restore();
    }

    // 4. Drifting golden pollen / botanical spore motes
    for (let i = 0; i < 16; i++) {
      const bx = 36 + ((i * 53 + Math.sin(now * 0.0012 + i) * 14) % 288);
      const by = ARENA_HEIGHT - 32 - ((now * (0.014 + (i % 3) * 0.006) + i * 47) % 490);
      ctx.fillStyle =
        i % 3 === 0
          ? 'rgba(255, 232, 133, 0.38)'
          : i % 3 === 1
            ? 'rgba(127, 245, 162, 0.28)'
            : 'rgba(184, 250, 255, 0.2)';
      ctx.beginPath();
      ctx.arc(bx, by, 1.2 + (i % 3) * 0.45, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private drawGrassTempleWalls(
    ctx: CanvasRenderingContext2D,
    arena: BossArenaEngine,
    _p: NonNullable<BossArenaEngine['config']>['palette'],
    now: number,
  ): void {
    const gc = arena.grassCanopy;
    ctx.save();

    const traceFrame = (inset: number): void => {
      const rx2 = 162 * 162;
      const ry2 = 117 * 117;
      ctx.beginPath();
      ctx.moveTo(18 - inset, ARENA_HEIGHT);
      ctx.lineTo(18 - inset, 225);
      for (const pt of arena.archPoints) {
        const nx = (pt.x - 180) / rx2;
        const ny = (pt.y - 225) / ry2;
        const mag = Math.hypot(nx, ny) || 1;
        ctx.lineTo(pt.x + (nx / mag) * inset, pt.y + (ny / mag) * inset);
      }
      ctx.lineTo(342 + inset, 225);
      ctx.lineTo(342 + inset, ARENA_HEIGHT);
    };

    // Dark recessed stone groove + glowing emerald inner arch/side border rail
    traceFrame(1.5);
    ctx.strokeStyle = '#07170D';
    ctx.lineWidth = 7.5;
    ctx.stroke();

    const wallFlash = Math.max(gc.leftWallMs, gc.rightWallMs) / 420;
    traceFrame(-0.5);
    ctx.strokeStyle = wallFlash > 0.08 ? '#B8FFD0' : '#34B865';
    ctx.lineWidth = wallFlash > 0.08 ? 3.2 : 2.2;
    ctx.stroke();

    traceFrame(-1.2);
    ctx.strokeStyle = wallFlash > 0.08 ? '#FFFFFF' : '#7FF5A2';
    ctx.lineWidth = 1.0;
    ctx.stroke();

    // 4 Downward emerald arch chevron triangles along upper dome
    for (const [cx, cy] of [
      [104, 128],
      [150, 114],
      [210, 114],
      [256, 128],
    ] as const) {
      ctx.fillStyle = '#2B9452';
      ctx.strokeStyle = '#07170D';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(cx - 5, cy - 3);
      ctx.lineTo(cx + 5, cy - 3);
      ctx.lineTo(cx, cy + 9);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#7FF5A2';
      ctx.beginPath();
      ctx.moveTo(cx - 2.4, cy - 1.5);
      ctx.lineTo(cx + 2.4, cy - 1.5);
      ctx.lineTo(cx, cy + 5);
      ctx.closePath();
      ctx.fill();
    }

    // 4 Glowing mint-emerald wall side triangles (GRASS_WALL_STUDS)
    for (let i = 0; i < GRASS_WALL_STUDS.length; i++) {
      const stud = GRASS_WALL_STUDS[i];
      const flash = Math.min(1, gc.studFlashMs[i] / 320);
      const s = stud.side;
      ctx.save();
      ctx.translate(stud.x, stud.y);
      if (flash > 0.05) {
        ctx.fillStyle = `rgba(127, 245, 162, ${(0.38 * flash).toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(s * 3, 0, 13 + flash * 4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = flash > 0.2 ? '#FFFFFF' : '#34B865';
      ctx.strokeStyle = '#07170D';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-s * 1, -12);
      ctx.lineTo(s * 8, 0);
      ctx.lineTo(-s * 1, 12);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = flash > 0.2 ? '#FFE885' : '#A6FFC0';
      ctx.beginPath();
      ctx.moveTo(s * 0.5, -6.5);
      ctx.lineTo(s * 5.2, 0);
      ctx.lineTo(s * 0.5, 6.5);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // Angled lower flipper guide ledges with mossy fringe
    for (const [x1, y1, x2, y2] of [
      [18, 486, 115, 566],
      [342, 486, 245, 566],
    ] as const) {
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#07170D';
      ctx.lineWidth = 8.5;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
      ctx.strokeStyle = '#245938';
      ctx.lineWidth = 4.6;
      ctx.stroke();
      ctx.strokeStyle = '#7FF5A2';
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }

    // Sleek glowing emerald angled mid-wall deflectors (exact physics segments)
    for (const [idx, x1, y1, x2, y2] of [
      [0, 18, 392, 42, 428],
      [1, 342, 392, 318, 428],
    ] as const) {
      const flash = Math.min(1, gc.deflectorFlashMs[idx] / 340);
      ctx.save();
      ctx.lineCap = 'round';
      if (flash > 0.05) {
        ctx.strokeStyle = `rgba(127, 245, 162, ${(0.46 * flash).toFixed(2)})`;
        ctx.lineWidth = 15;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
      }
      ctx.strokeStyle = '#07170D';
      ctx.lineWidth = 10.5;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
      ctx.strokeStyle = flash > 0.2 ? '#A6FFC0' : '#2C8A50';
      ctx.lineWidth = 6.2;
      ctx.stroke();
      ctx.strokeStyle = flash > 0.2 ? '#FFFFFF' : '#7FF5A2';
      ctx.lineWidth = 2.0;
      ctx.stroke();
      ctx.restore();
    }

    // Subtle creeping border vines along side walls
    ctx.strokeStyle = '#3DA354';
    ctx.lineWidth = 1.4;
    const sway = Math.sin(now * 0.0022) * 1.4;
    ctx.beginPath();
    ctx.moveTo(18, 260);
    ctx.bezierCurveTo(26, 286, 12 + sway, 326, 18, 360);
    ctx.moveTo(342, 260);
    ctx.bezierCurveTo(334, 286, 348 - sway, 326, 342, 360);
    ctx.stroke();

    ctx.restore();
  }

  private drawGrassBriarVortices(
    ctx: CanvasRenderingContext2D,
    arena: BossArenaEngine,
    _p: NonNullable<BossArenaEngine['config']>['palette'],
    now: number,
  ): void {
    const isActive = arena.boss.whirlpoolActiveMs > 0;
    const fade = isActive ? Math.min(1, arena.boss.whirlpoolActiveMs / 600) : 0;
    const gc = arena.grassCanopy;

    for (let idx = 0; idx < arena.whirlpools.length; idx++) {
      const wp = arena.whirlpools[idx];
      const surge = Math.min(1, gc.vortexSurgeMs[idx] / 260);
      const isPulling = isActive && arena.activeWhirlpoolIndex === idx && arena.activeWhirlpoolPull > 0;
      const rot = now * (isActive ? 0.0036 + surge * 0.003 : 0.0005) * wp.spinSign;

      ctx.save();
      ctx.translate(wp.x, wp.y);

      // Faint recessed cave basin shadow
      ctx.fillStyle = isActive ? `rgba(7, 24, 14, ${(0.55 * fade).toFixed(2)})` : 'rgba(6, 20, 12, 0.28)';
      ctx.beginPath();
      ctx.arc(0, 0, wp.radius + 2, 0, Math.PI * 2);
      ctx.fill();

      // Emerald pull indicator ring when active
      if (isActive || surge > 0.05) {
        const ringAlpha = Math.min(0.9, 0.35 * fade + surge * 0.45 + (isPulling ? 0.2 : 0));
        ctx.strokeStyle = `rgba(127, 245, 162, ${ringAlpha.toFixed(2)})`;
        ctx.lineWidth = isPulling ? 2.0 : 1.3;
        ctx.setLineDash([6, 6]);
        ctx.lineDashOffset = -now * 0.04 * wp.spinSign;
        ctx.beginPath();
        ctx.arc(0, 0, wp.radius + 3.5, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // Swirling woody-olive thorny briar/vine spiral (subtly dormant at rest, fierce when active)
      ctx.save();
      ctx.rotate(rot);
      ctx.globalAlpha = isActive ? 0.92 : 0.44;
      const strandColors = ['#2D3F1C', '#4E6831', '#7A9446', '#A8B862'];
      for (let s = 0; s < 5; s++) {
        ctx.save();
        ctx.rotate((s * Math.PI * 2) / 5);
        // Dark vine outline
        ctx.strokeStyle = '#182410';
        ctx.lineWidth = isActive ? 4.4 : 3.2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        for (let k = 0; k <= 12; k++) {
          const t = k / 12;
          const a = t * Math.PI * 1.45;
          const rr = 9 + t * (wp.radius - 11);
          const vx = Math.cos(a) * rr;
          const vy = Math.sin(a) * rr;
          if (k === 0) ctx.moveTo(vx, vy);
          else ctx.lineTo(vx, vy);
        }
        ctx.stroke();

        // Olive-brown core strand
        ctx.strokeStyle = strandColors[s % strandColors.length];
        ctx.lineWidth = isActive ? 2.2 : 1.6;
        ctx.stroke();

        // Sharp pale-gold thorns along spiral strand
        if (isActive || s % 2 === 0) {
          ctx.fillStyle = '#E6D48A';
          for (const k of [4, 8, 11]) {
            const t = k / 12;
            const a = t * Math.PI * 1.45;
            const rr = 9 + t * (wp.radius - 11);
            const tx = Math.cos(a) * rr;
            const ty = Math.sin(a) * rr;
            ctx.beginPath();
            ctx.moveTo(tx, ty);
            ctx.lineTo(tx + Math.cos(a - 0.5) * 5.2, ty + Math.sin(a - 0.5) * 5.2);
            ctx.lineTo(tx + Math.cos(a + 0.15) * 2.2, ty + Math.sin(a + 0.15) * 2.2);
            ctx.closePath();
            ctx.fill();
          }
        }
        ctx.restore();
      }
      ctx.restore();

      // Subtle motion arcs framing active briar vortex
      if (isActive) {
        ctx.strokeStyle = `rgba(168, 184, 98, ${(0.42 * fade).toFixed(2)})`;
        ctx.lineWidth = 1.2;
        for (let a = 0; a < 3; a++) {
          const base = now * 0.004 * wp.spinSign + (a * Math.PI * 2) / 3;
          ctx.beginPath();
          ctx.arc(0, 0, wp.radius - 1, base, base + 0.72);
          ctx.stroke();
        }
      }
      ctx.restore();
    }
  }

  private drawGrassRunePillars(
    ctx: CanvasRenderingContext2D,
    arena: BossArenaEngine,
    _p: NonNullable<BossArenaEngine['config']>['palette'],
    now: number,
  ): void {
    const drawPentagon = (r: number): void => {
      ctx.beginPath();
      for (let i = 0; i < 5; i++) {
        const a = -Math.PI / 2 + (i * Math.PI * 2) / 5;
        const px = Math.cos(a) * r;
        const py = Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
    };

    for (const pil of arena.pillars) {
      const scale = pil.recoilMs > 0 ? 1 + (pil.recoilMs / 180) * 0.16 : 1;
      const isFlash = pil.flashMs > 0;
      const hits = pil.hits ?? (pil.lit ? 2 : 0);
      const isCharged = pil.lit || hits >= 2;
      const pulse = 0.72 + Math.sin(now * 0.008 + (pil.id === 'left' ? 0 : 1.5)) * 0.28;

      ctx.save();
      ctx.translate(pil.x, pil.y);
      ctx.scale(scale, scale);

      // Escalating outer aura (0 steady, 1 pulsing amber-gold, 2 roaring emerald-gold)
      if (isCharged || isFlash) {
        ctx.fillStyle = isFlash
          ? 'rgba(255, 240, 166, 0.42)'
          : `rgba(127, 245, 162, ${(0.28 * pulse + 0.14).toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(0, 0, pil.radius + 11 + pulse * 3, 0, Math.PI * 2);
        ctx.fill();
      } else if (hits === 1) {
        ctx.fillStyle = `rgba(242, 201, 76, ${(0.22 * pulse + 0.12).toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(0, 0, pil.radius + 8 + pulse * 2, 0, Math.PI * 2);
        ctx.fill();
      }

      // Recessed dark-teal circular beveled stone socket
      ctx.fillStyle = '#071A15';
      ctx.strokeStyle = '#04100C';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, pil.radius + 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Ancient golden glyph ring
      ctx.strokeStyle = isCharged ? '#7FF5A2' : '#C9A84C';
      ctx.lineWidth = isCharged ? 2.4 : 1.8;
      ctx.beginPath();
      ctx.arc(0, 0, pil.radius - 0.5, 0, Math.PI * 2);
      ctx.stroke();

      // Tiny carved rune tick marks around socket rim
      ctx.strokeStyle = isCharged ? '#FFE885' : '#9E7823';
      ctx.lineWidth = 1.2;
      for (let t = 0; t < 8; t++) {
        const a = (t * Math.PI) / 4 + now * (isCharged ? 0.0025 : 0.0005);
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * (pil.radius - 3.6), Math.sin(a) * (pil.radius - 3.6));
        ctx.lineTo(Math.cos(a) * (pil.radius - 1.2), Math.sin(a) * (pil.radius - 1.2));
        ctx.stroke();
      }

      // Bright faceted golden PENTAGONAL rune medallion
      ctx.fillStyle = isFlash ? '#FFFFFF' : '#B57C14';
      ctx.strokeStyle = '#07170D';
      ctx.lineWidth = 1.5;
      drawPentagon(pil.radius - 5);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = isFlash ? '#FFFFFF' : '#F2C94C';
      drawPentagon(pil.radius - 7.5);
      ctx.fill();

      ctx.fillStyle = '#FFE885';
      drawPentagon(pil.radius - 11.2);
      ctx.fill();

      // Dual rune charge pips neatly below socket (0/2, 1/2, 2/2)
      for (let i = 0; i < 2; i++) {
        const lit = i < hits;
        ctx.fillStyle = lit ? (isCharged ? '#7FF5A2' : '#FFE885') : '#0B2418';
        ctx.strokeStyle = lit ? '#FFFFFF' : '#3C6B50';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.arc((i === 0 ? -5.5 : 5.5), pil.radius + 7.5, 2.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  private drawGrassRelaunchVents(
    ctx: CanvasRenderingContext2D,
    arena: BossArenaEngine,
    _p: NonNullable<BossArenaEngine['config']>['palette'],
    now: number,
  ): void {
    const gc = arena.grassCanopy;
    const leftBright = arena.multiballTimerMs > 0 || arena.pillars.some((pil) => (pil.hits ?? 0) >= 1);
    const vents: Array<{ x: number; y: number; flare: number; active: boolean }> = [
      { x: 54, y: 512, flare: Math.min(1, gc.ventFlareMs[0] / 360), active: leftBright },
      { x: 306, y: 512, flare: Math.min(1, gc.ventFlareMs[1] / 360), active: true },
    ];

    for (const v of vents) {
      const pulse = 0.55 + 0.45 * Math.sin(now * 0.008);
      ctx.save();
      ctx.translate(v.x, v.y);

      if (v.flare > 0.05) {
        ctx.strokeStyle = `rgba(127, 245, 162, ${(0.8 * v.flare).toFixed(2)})`;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(0, 0, 12 + (1 - v.flare) * 16, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.fillStyle = v.active ? `rgba(52, 184, 101, ${(0.28 + 0.22 * pulse).toFixed(2)})` : 'rgba(20, 56, 36, 0.45)';
      ctx.strokeStyle = v.active ? '#7FF5A2' : '#2C6140';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(0, 0, 13, 6.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Tiny sprouting vine leaf pair
      ctx.fillStyle = v.active ? '#8CE673' : '#2C6E40';
      ctx.beginPath();
      ctx.ellipse(-4, -3, 3.8, 1.8, -0.5, 0, Math.PI * 2);
      ctx.ellipse(4, -3, 3.8, 1.8, 0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  private drawGrassCanopyFX(
    ctx: CanvasRenderingContext2D,
    arena: BossArenaEngine,
    _now: number,
  ): void {
    // Expanding emerald/gold shock rings
    for (const ring of arena.grassRings) {
      const t = 1 - Math.max(0, ring.lifeMs) / Math.max(1, ring.maxLifeMs);
      const r = ring.startR + (ring.maxR - ring.startR) * t;
      ctx.save();
      ctx.globalAlpha = Math.max(0, (1 - t) * 0.85);
      ctx.strokeStyle = ring.color;
      ctx.lineWidth = Math.max(1, 3.2 * (1 - t));
      ctx.beginPath();
      ctx.arc(ring.x, ring.y, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Curved organic vine-energy streams with bright pollen cores
    for (const st of arena.grassStreams) {
      const alpha = Math.max(0, Math.min(1, st.lifeMs / Math.max(1, st.maxLifeMs)));
      const mx = (st.x1 + st.x2) * 0.5;
      const my = (st.y1 + st.y2) * 0.5;
      const dx = st.x2 - st.x1;
      const dy = st.y2 - st.y1;
      const len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len;
      const ny = dx / len;
      const cx = mx + nx * st.arch;
      const cy = my + ny * st.arch;

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.lineCap = 'round';
      ctx.strokeStyle = st.color;
      ctx.lineWidth = st.width + 1.6;
      ctx.beginPath();
      ctx.moveTo(st.x1, st.y1);
      ctx.quadraticCurveTo(cx, cy, st.x2, st.y2);
      ctx.stroke();

      ctx.strokeStyle = st.coreColor;
      ctx.lineWidth = Math.max(1, st.width * 0.45);
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawGrassVineHoldCoils(
    ctx: CanvasRenderingContext2D,
    arena: BossArenaEngine,
    now: number,
  ): void {
    const vg = arena.vineGrab;
    const held = arena.getActiveBalls().find((body) => body.id === vg.targetBallId);
    const hx = held ? held.position.x : vg.tipX;
    const hy = held ? held.position.y : vg.tipY;
    const wobble = Math.sin(now * 0.028) * 1.2;
    ctx.save();
    ctx.translate(hx, hy);
    ctx.strokeStyle = '#07170D';
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    ctx.ellipse(0, 0, 10.5, 5.2 + wobble * 0.3, 0.45, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(0, 0, 10.5, 5.2 - wobble * 0.3, -0.55, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#7FF5A2';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.ellipse(0, 0, 10.5, 5.2 + wobble * 0.3, 0.45, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(0, 0, 10.5, 5.2 - wobble * 0.3, -0.55, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  /**
   * Overgrown Table4Boss Boss rendered from the 4x2 transparent sprite sheet
   * (dynamic slicing, calibrated body anchor, lazy Variant cache, zero shadowBlur).
   */
  private drawOvergrownTable4Boss(
    ctx: CanvasRenderingContext2D,
    arena: BossArenaEngine,
    p: NonNullable<BossArenaEngine['config']>['palette'],
    now: number,
  ): void {
    const b = arena.boss;
    const vg = arena.vineGrab;
    const isExposed = b.exposedMs > 0 || (b.enraged && !b.guardActive);
    const reduced = this.isReducedMotion();

    const pose = resolveTable4BossPose({
      phase: arena.phase,
      phaseTimerMs: arena.phaseTimerMs,
      simTimeMs: arena.simTimeMs,
      guardActive: b.guardActive,
      enraged: b.enraged,
      exposedMs: b.exposedMs,
      stunnedMs: b.stunnedMs,
      flashMs: b.flashMs,
      recoilMs: b.recoilMs,
      slamAttackTelegraphMs: b.slamAttackTelegraphMs,
      slamAttackSlamMs: b.slamAttackSlamMs,
      vineGrabPhase: vg.phase,
      reducedMotion: reduced,
    });
    const isDefeated = pose.state === 'DEFEATED';
    const isStunned = pose.state === 'STUNNED';
    const isGuarding = pose.state === 'GUARD';

    // 1. Articulated curling emerald Vine Grab tentacle drawn in world space behind/to ball
    if (vg.phase !== 'IDLE' && !isDefeated) {
      const sx = b.x + vg.side * 22;
      const sy = b.y + pose.offsetY + 4;
      const tx = vg.tipX;
      const ty = vg.tipY;
      const mx = (sx + tx) * 0.5 + vg.side * Math.sin(now * 0.018) * 14;
      const my = (sy + ty) * 0.5 - 12;

      ctx.save();
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#07170D';
      ctx.lineWidth = 7.4;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.quadraticCurveTo(mx, my, tx, ty);
      ctx.stroke();

      ctx.strokeStyle = vg.phase === 'TELEGRAPH' ? '#FFE885' : '#2C8C4E';
      ctx.lineWidth = 4.2;
      ctx.stroke();

      ctx.strokeStyle = '#7FF5A2';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Leaf barbs along the whipping vine
      for (const t of [0.3, 0.58, 0.8]) {
        const lx = (1 - t) * (1 - t) * sx + 2 * (1 - t) * t * mx + t * t * tx;
        const ly = (1 - t) * (1 - t) * sy + 2 * (1 - t) * t * my + t * t * ty;
        ctx.fillStyle = '#48C26A';
        ctx.strokeStyle = '#07170D';
        ctx.lineWidth = 0.9;
        ctx.beginPath();
        ctx.ellipse(lx + vg.side * 4, ly, 4, 2, t * 2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      if (vg.phase === 'TELEGRAPH') {
        ctx.strokeStyle = '#FFE885';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(tx, ty, 8 + Math.sin(now * 0.03) * 2.5, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 2. Phase 2 enraged Beam Sweep aura behind sprite (zero shadowBlur)
    if (b.enraged && !isDefeated) {
      const auraPulse = reduced ? 0.36 : 0.32 + 0.18 * Math.sin(now * 0.015);
      const aura = ctx.createRadialGradient(b.x, b.y + pose.offsetY, 12, b.x, b.y + pose.offsetY, 56);
      aura.addColorStop(0, `rgba(242, 201, 76, ${auraPulse.toFixed(2)})`);
      aura.addColorStop(0.65, `rgba(232, 93, 117, ${(auraPulse * 0.7).toFixed(2)})`);
      aura.addColorStop(1, 'rgba(8, 28, 16, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(b.x, b.y + pose.offsetY, 56, 0, Math.PI * 2);
      ctx.fill();
    }

    // 3. Dynamically sliced 4x2 Table4Boss sprite sheet (minimal silhouette fallback if still decoding)
    const drewSprite = drawTable4BossBossSprite(
      ctx,
      b.x,
      b.y,
      pose,
      arena.isVariant,
      TABLE4_BOSS_DRAW_W,
      TABLE4_BOSS_DRAW_H,
    );

    if (!drewSprite) {
      ctx.save();
      ctx.globalAlpha = pose.alpha;
      ctx.translate(b.x + pose.offsetX, b.y + pose.offsetY);
      ctx.scale(pose.scale, pose.scale);

      const fallbackGrad = ctx.createRadialGradient(-8, -4, 4, 0, 4, 30);
      if (arena.isVariant) {
        fallbackGrad.addColorStop(0, '#C8FF8A');
        fallbackGrad.addColorStop(1, '#487A2C');
      } else {
        fallbackGrad.addColorStop(0, '#FFF28A');
        fallbackGrad.addColorStop(1, '#A6881E');
      }
      ctx.fillStyle = fallbackGrad;
      ctx.strokeStyle = '#07170D';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.ellipse(0, 4, 24, 28, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#38A854';
      ctx.beginPath();
      ctx.ellipse(0, -24, 24, 8, -0.05, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    if (isDefeated) return;

    // 4. Combat readability overlays on top of sprite
    ctx.save();
    ctx.translate(b.x + pose.offsetX, b.y + pose.offsetY);

    // Subtle braided emerald crescent shield arc when guarding
    if (isGuarding) {
      ctx.strokeStyle = 'rgba(127, 245, 162, 0.30)';
      ctx.lineWidth = 6.5;
      ctx.beginPath();
      ctx.arc(0, 8, 36, 0.16 * Math.PI, 0.84 * Math.PI);
      ctx.stroke();

      ctx.strokeStyle = '#7FF5A2';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(0, 8, 36, 0.16 * Math.PI, 0.84 * Math.PI);
      ctx.stroke();
    }

    // Phase 2 Exposed 2X CRIT! halo above crown
    if (isExposed) {
      ctx.strokeStyle = '#FFE27A';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, -34, 12 + (reduced ? 0 : Math.sin(now * 0.02) * 2), 0, Math.PI * 2);
      ctx.stroke();
    }

    // Orbiting white stun orbs alongside frame 5 (stunned)
    if (isStunned) {
      for (let i = 0; i < 3; i++) {
        const a = now * 0.008 + (i * Math.PI * 2) / 3;
        ctx.fillStyle = p.crystalCore;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * 24, -44 + Math.sin(a) * 6, 3.0, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    if (isExposed) {
      drawPixelText(ctx, '2X CRIT!', 0, -62, '#FFE866', 1, 'center', PALETTE.BLACK);
    } else if (isStunned) {
      drawPixelText(ctx, 'STUNNED!', 0, -62, '#8CE673', 1, 'center', PALETTE.BLACK);
    } else if (isGuarding) {
      drawPixelText(ctx, 'HEX GUARD', 0, -62, '#8CE673', 1, 'center', PALETTE.BLACK);
    }

    ctx.restore();
  }

  /**
   * Lazily cached 360x640 Table 5 Industrial Foundry static layer (zero shadowBlur):
   * weathered diamond-plate steel plates, bolted I-beam trusses behind the boss rail,
   * three recessed iron floor grates + drain pit with warm molten amber furnace underglow,
   * copper/hydraulic side conduits, lower-right pressure gauge, scuffed yellow-and-black
   * hazard striping, and cool overhead steel-blue spotlights.
   */
  private ensureSteelFoundryStaticCache(arena: BossArenaEngine): HTMLCanvasElement {
    if (this.steelFoundryStaticCache) return this.steelFoundryStaticCache;

    const c = document.createElement('canvas');
    c.width = ARENA_WIDTH;
    c.height = ARENA_HEIGHT;
    const g = c.getContext('2d');
    if (!g) return c;

    // 1. Deep SCADA Substation Control Grid backdrop gradient
    const bg = g.createLinearGradient(0, ARENA_TOP, 0, ARENA_HEIGHT);
    bg.addColorStop(0, '#12161C');
    bg.addColorStop(0.28, '#151A20');
    bg.addColorStop(0.72, '#1A212A');
    bg.addColorStop(1, '#101419');
    g.fillStyle = bg;
    g.fillRect(0, ARENA_TOP, ARENA_WIDTH, ARENA_HEIGHT - ARENA_TOP);

    // 2. Brushed ESD steel deck plates (4x8 bolted grid with subtle telemetry seams & rivets)
    const cols = 4;
    const rows = 8;
    const plateW = (ARENA_WIDTH - 36) / cols;
    const plateH = (ARENA_HEIGHT - ARENA_TOP - 24) / rows;
    for (let r = 0; r < rows; r++) {
      for (let col = 0; col < cols; col++) {
        const px = 18 + col * plateW;
        const py = ARENA_TOP + 22 + r * plateH;
        const shadeIdx = (r * 3 + col * 5) % 3;
        g.fillStyle = shadeIdx === 0 ? '#242B34' : shadeIdx === 1 ? '#1F262E' : '#28303A';
        g.fillRect(px + 1, py + 1, plateW - 2, plateH - 2);

        // Embossed diagonal diamond-plate tread lozenges
        const stepX = 10;
        const stepY = 10;
        for (let ty = py + 8; ty < py + plateH - 6; ty += stepY) {
          const rowOdd = Math.floor((ty - py) / stepY) % 2 === 1;
          for (let tx = px + 8; tx < px + plateW - 6; tx += stepX) {
            const ang = (Math.floor((tx - px) / stepX) + (rowOdd ? 1 : 0)) % 2 === 0 ? 0.785 : -0.785;
            g.save();
            g.translate(tx, ty);
            g.rotate(ang);
            g.fillStyle = 'rgba(10, 14, 18, 0.34)';
            g.fillRect(-2.6, -0.7, 5.2, 2.0);
            g.fillStyle = 'rgba(152, 170, 191, 0.14)';
            g.fillRect(-2.6, -1.2, 5.2, 1.1);
            g.restore();
          }
        }

        // Subtle ESD cable-trace floor grooves
        const seed = r * 17 + col * 31;
        g.fillStyle = seed % 2 === 0 ? 'rgba(114, 217, 230, 0.04)' : 'rgba(10, 14, 20, 0.18)';
        g.fillRect(px + 4 + (seed % 18), py + 6 + ((seed * 3) % 24), 16, 2);
        g.fillStyle = 'rgba(242, 201, 76, 0.04)';
        g.fillRect(px + plateW - 22 - (seed % 10), py + plateH - 18, 14, 2);

        // Beveled dark weld seams + cool steel edge highlight
        g.strokeStyle = '#0D1117';
        g.lineWidth = 1.8;
        g.strokeRect(px + 0.5, py + 0.5, plateW - 1, plateH - 1);
        g.strokeStyle = 'rgba(152, 170, 191, 0.16)';
        g.lineWidth = 1;
        g.beginPath();
        g.moveTo(px + 2, py + plateH - 2);
        g.lineTo(px + 2, py + 2);
        g.lineTo(px + plateW - 2, py + 2);
        g.stroke();

        // Corner rivets
        for (const [rx, ry] of [
          [px + 5.5, py + 5.5],
          [px + plateW - 5.5, py + 5.5],
          [px + 5.5, py + plateH - 5.5],
          [px + plateW - 5.5, py + plateH - 5.5],
        ] as const) {
          g.fillStyle = '#0B0F14';
          g.beginPath();
          g.arc(rx + 0.6, ry + 0.6, 1.9, 0, Math.PI * 2);
          g.fill();
          g.fillStyle = '#5C6D80';
          g.beginPath();
          g.arc(rx, ry, 1.6, 0, Math.PI * 2);
          g.fill();
          g.fillStyle = '#98AABF';
          g.beginPath();
          g.arc(rx - 0.4, ry - 0.4, 0.55, 0, Math.PI * 2);
          g.fill();
        }
      }
    }

    // Subtle SCADA deck tone vignette + crisp amber-gold HMI bus ring
    const floorGrad = g.createRadialGradient(180, 392, 16, 180, 392, 150);
    floorGrad.addColorStop(0, 'rgba(44, 52, 62, 0.28)');
    floorGrad.addColorStop(0.65, 'rgba(21, 26, 32, 0.18)');
    floorGrad.addColorStop(1, 'rgba(10, 14, 20, 0.34)');
    g.fillStyle = floorGrad;
    g.fillRect(18, ARENA_TOP + 22, ARENA_WIDTH - 36, ARENA_HEIGHT - ARENA_TOP - 24);

    // Crisp amber/cyan SCADA substation center bus ring
    g.strokeStyle = 'rgba(242, 201, 76, 0.48)';
    g.lineWidth = 1.6;
    g.beginPath();
    g.arc(180, 392, 86, 0, Math.PI * 2);
    g.stroke();
    g.strokeStyle = 'rgba(114, 217, 230, 0.32)';
    g.lineWidth = 1;
    g.beginPath();
    g.arc(180, 392, 82, 0, Math.PI * 2);
    g.stroke();

    // 3. Recessed PLC Server Rack Vents (replaces molten orange furnace grates)
    const drawPlcRackVent = (x: number, y: number, w: number, h: number): void => {
      g.fillStyle = 'rgba(10, 14, 18, 0.65)';
      g.fillRect(x - 4, y - 4, w + 8, h + 8);

      g.fillStyle = '#1C232B';
      g.strokeStyle = '#090C11';
      g.lineWidth = 1.8;
      g.fillRect(x - 2, y - 2, w + 4, h + 4);
      g.strokeRect(x - 2, y - 2, w + 4, h + 4);

      g.save();
      g.beginPath();
      g.rect(x + 2, y + 2, w - 4, h - 4);
      g.clip();
      g.fillStyle = '#11161C';
      g.fillRect(x + 2, y + 2, w - 4, h - 4);

      // Horizontal 1U server rack louvers & tiny status LEDs
      for (let ry = y + 5; ry < y + h - 4; ry += 7) {
        g.fillStyle = '#2C343E';
        g.fillRect(x + 4, ry, w - 8, 4.5);
        g.fillStyle = '#151A20';
        g.fillRect(x + 6, ry + 1.5, w - 18, 1.5);
        g.fillStyle = ((ry >> 2) % 2 === 0) ? '#72D9E6' : '#F2C94C';
        g.fillRect(x + w - 10, ry + 1.2, 2.5, 2);
      }
      g.restore();

      g.strokeStyle = 'rgba(152, 170, 191, 0.35)';
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(x - 1, y + h + 1);
      g.lineTo(x - 1, y - 1);
      g.lineTo(x + w + 1, y - 1);
      g.stroke();

      g.fillStyle = '#98AABF';
      for (const [bx, by] of [
        [x + 1, y + 1],
        [x + w - 1, y + 1],
        [x + 1, y + h - 1],
        [x + w - 1, y + h - 1],
      ] as const) {
        g.beginPath();
        g.arc(bx, by, 1.3, 0, Math.PI * 2);
        g.fill();
      }
    };

    // Upper PLC rack vent behind boss rail, plus lower-left and lower-right rack bays
    drawPlcRackVent(112, 208, 52, 42);
    drawPlcRackVent(40, 450, 52, 52);
    drawPlcRackVent(268, 450, 52, 52);

    // Subtle cool cyan/amber telemetry glow rising from bottom drain pit below flippers
    const pitGrad = g.createLinearGradient(180, ARENA_HEIGHT, 180, 574);
    pitGrad.addColorStop(0, 'rgba(114, 217, 230, 0.28)');
    pitGrad.addColorStop(0.55, 'rgba(44, 52, 62, 0.16)');
    pitGrad.addColorStop(1, 'rgba(21, 26, 32, 0)');
    g.fillStyle = pitGrad;
    g.fillRect(114, 574, 132, ARENA_HEIGHT - 574);

    // 4. Bolted Steel I-Beam Trusses & Upper-Left Cross-Brace behind boss rail
    // Recessed dark structural pit behind girders
    g.fillStyle = 'rgba(10, 14, 20, 0.36)';
    g.fillRect(18, 144, ARENA_WIDTH - 36, 120);

    // Upper-left bolted X-brace steel framing
    g.save();
    g.strokeStyle = '#0D1218';
    g.lineWidth = 10;
    g.beginPath();
    g.moveTo(28, 166);
    g.lineTo(106, 248);
    g.moveTo(106, 166);
    g.lineTo(28, 248);
    g.stroke();
    g.strokeStyle = '#4A3932';
    g.lineWidth = 6;
    g.stroke();
    g.strokeStyle = 'rgba(148, 124, 108, 0.35)';
    g.lineWidth = 1.6;
    g.stroke();
    // Vertical left truss column
    g.fillStyle = '#2B3645';
    g.fillRect(58, 164, 10, 86);
    g.strokeStyle = '#0D1218';
    g.lineWidth = 1.4;
    g.strokeRect(58, 164, 10, 86);
    // Bolted gusset plate at center X intersection
    g.fillStyle = '#3B4859';
    g.fillRect(55, 198, 22, 18);
    g.strokeRect(55, 198, 22, 18);
    g.fillStyle = '#8A9BB0';
    for (const [bx, by] of [
      [59, 202],
      [73, 202],
      [59, 212],
      [73, 212],
    ] as const) {
      g.beginPath();
      g.arc(bx, by, 1.3, 0, Math.PI * 2);
      g.fill();
    }
    g.restore();

    const drawIBeamGirder = (y: number, h: number): void => {
      // Drop shadow beneath girder
      g.fillStyle = 'rgba(6, 9, 13, 0.55)';
      g.fillRect(18, y + h, ARENA_WIDTH - 36, 4);

      g.fillStyle = '#0B0F15';
      g.fillRect(18, y - 1, ARENA_WIDTH - 36, h + 2);
      g.fillStyle = '#283340';
      g.fillRect(18, y, ARENA_WIDTH - 36, h);

      // Diagonal truss cross-braces
      g.strokeStyle = '#3E4D60';
      g.lineWidth = 2.4;
      g.beginPath();
      for (let x = 22; x < ARENA_WIDTH - 24; x += 26) {
        g.moveTo(x, y + 4);
        g.lineTo(x + 13, y + h - 4);
        g.lineTo(x + 26, y + 4);
      }
      g.stroke();

      // Top & bottom bolted I-beam flanges
      g.fillStyle = '#4B5B6E';
      g.fillRect(18, y, ARENA_WIDTH - 36, 4);
      g.fillStyle = '#6B7E94';
      g.fillRect(18, y, ARENA_WIDTH - 36, 1.2);
      g.fillStyle = '#1B232E';
      g.fillRect(18, y + h - 4, ARENA_WIDTH - 36, 4);

      // Flange bolts
      g.fillStyle = '#9BB0C9';
      for (let x = 26; x < ARENA_WIDTH - 22; x += 26) {
        g.fillRect(x - 1, y + 1.2, 2, 2);
        g.fillRect(x - 1, y + h - 3.2, 2, 2);
      }
    };
    drawIBeamGirder(148, 18);
    drawIBeamGirder(248, 16);

    // 5. Outer heavy riveted gunmetal foundry shell
    g.fillStyle = '#1A222D';
    g.beginPath();
    g.moveTo(0, ARENA_TOP);
    g.lineTo(ARENA_WIDTH, ARENA_TOP);
    g.lineTo(ARENA_WIDTH, ARENA_HEIGHT);
    g.lineTo(342, ARENA_HEIGHT);
    g.lineTo(342, 225);
    for (let i = arena.archPoints.length - 1; i >= 0; i--) {
      g.lineTo(arena.archPoints[i].x, arena.archPoints[i].y);
    }
    g.lineTo(18, 225);
    g.lineTo(18, ARENA_HEIGHT);
    g.lineTo(0, ARENA_HEIGHT);
    g.closePath();
    g.fill();

    // Dark recessed steel corner plates outside the dome arch
    g.strokeStyle = 'rgba(130, 152, 178, 0.16)';
    g.lineWidth = 1;
    g.strokeRect(2.5, ARENA_TOP + 2.5, 355, ARENA_HEIGHT - ARENA_TOP - 5);

    // Recessed lower foundry pocket aprons beneath flipper chutes
    for (const [ax, bx] of [
      [18, 115],
      [342, 245],
    ] as const) {
      g.fillStyle = '#151B23';
      g.beginPath();
      g.moveTo(ax, 486);
      g.lineTo(bx, 566);
      g.lineTo(bx, ARENA_HEIGHT);
      g.lineTo(ax, ARENA_HEIGHT);
      g.closePath();
      g.fill();
    }

    // 6. Weathered Copper / Hydraulic Side Conduits
    const drawPipe = (pts: readonly (readonly [number, number])[], width = 5): void => {
      g.save();
      g.lineCap = 'round';
      g.lineJoin = 'round';
      // Dark outline & drop shadow
      g.strokeStyle = '#090C11';
      g.lineWidth = width + 2.6;
      g.beginPath();
      g.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
      g.stroke();
      // Brushed steel conduit base
      g.strokeStyle = '#3B4856';
      g.lineWidth = width;
      g.stroke();
      // Cool steel highlight
      g.strokeStyle = '#98AABF';
      g.lineWidth = Math.max(1.2, width * 0.42);
      g.stroke();
      g.restore();

      // Elbow / union collars at interior vertices
      for (let i = 1; i < pts.length - 1; i++) {
        const [vx, vy] = pts[i];
        g.fillStyle = '#382B22';
        g.strokeStyle = '#090C11';
        g.lineWidth = 1.1;
        g.beginPath();
        g.arc(vx, vy, width * 0.72, 0, Math.PI * 2);
        g.fill();
        g.stroke();
      }
    };

    // Upper outer arch corner copper conduits
    drawPipe([[10, 66], [10, 118], [26, 118], [26, 152]], 4.5);
    drawPipe([[22, 66], [22, 98], [46, 98]], 3.6);
    drawPipe([[350, 66], [350, 118], [334, 118], [334, 152]], 4.5);
    drawPipe([[338, 66], [338, 98], [314, 98]], 3.6);

    // Mid-wall hydraulic manifolds framing electromagnet housings (recessed cleanly at outer edges)
    drawPipe([[18, 306], [28, 306], [28, 336], [20, 336]], 4.2);
    drawPipe([[18, 368], [30, 368], [30, 404], [18, 404]], 4.2);
    drawPipe([[342, 306], [332, 306], [332, 336], [340, 336]], 4.2);
    drawPipe([[342, 368], [330, 368], [330, 404], [342, 404]], 4.2);

    // Lower-left & lower-right apron pocket hydraulic pipe runs
    drawPipe([[18, 560], [56, 560], [56, 608], [18, 608]], 4.8);
    drawPipe([[36, 578], [76, 578], [76, 640]], 4.0);
    drawPipe([[24, 622], [96, 622], [96, 640]], 3.6);

    drawPipe([[342, 562], [308, 562], [308, 640]], 4.8);
    drawPipe([[342, 594], [282, 594], [282, 640]], 4.2);
    drawPipe([[270, 616], [326, 616], [326, 640]], 3.6);

    // Detailed Lower-Right Pressure Gauge (cx=298, cy=594, r=9)
    const gx = 298;
    const gy = 594;
    const gr = 9;
    g.fillStyle = '#090C11';
    g.beginPath();
    g.arc(gx + 0.8, gy + 1.2, gr + 2, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#4B5868';
    g.strokeStyle = '#090C11';
    g.lineWidth = 1.4;
    g.beginPath();
    g.arc(gx, gy, gr + 1.4, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    // Dial face
    g.fillStyle = '#E6E2D5';
    g.beginPath();
    g.arc(gx, gy, gr - 1.2, 0, Math.PI * 2);
    g.fill();
    // High-pressure gold arc
    g.strokeStyle = '#F2C94C';
    g.lineWidth = 1.8;
    g.beginPath();
    g.arc(gx, gy, gr - 3.2, -0.5, 0.7);
    g.stroke();
    // Subtle dark tick marks
    g.strokeStyle = '#2B2F36';
    g.lineWidth = 0.9;
    for (let t = 0; t < 7; t++) {
      const a = Math.PI * 0.75 + (t * Math.PI * 1.5) / 6;
      g.beginPath();
      g.moveTo(gx + Math.cos(a) * (gr - 4.4), gy + Math.sin(a) * (gr - 4.4));
      g.lineTo(gx + Math.cos(a) * (gr - 2.0), gy + Math.sin(a) * (gr - 2.0));
      g.stroke();
    }
    // Needle & center brass pin
    g.strokeStyle = '#181C22';
    g.lineWidth = 1.4;
    g.beginPath();
    g.moveTo(gx, gy);
    g.lineTo(gx + 4.4, gy - 3.2);
    g.stroke();
    g.fillStyle = '#B87C44';
    g.beginPath();
    g.arc(gx, gy, 1.6, 0, Math.PI * 2);
    g.fill();

    // 7. Scuffed Yellow-and-Black Hazard Striping
    const drawScuffedHazardStrip = (
      x1: number,
      y1: number,
      x2: number,
      y2: number,
      width: number,
      alpha = 1,
    ): void => {
      g.save();
      g.globalAlpha = alpha;
      const dx = x2 - x1;
      const dy = y2 - y1;
      const len = Math.hypot(dx, dy);
      g.translate(x1, y1);
      g.rotate(Math.atan2(dy, dx));
      g.beginPath();
      g.rect(0, -width * 0.5, len, width);
      g.clip();
      g.fillStyle = '#151A22';
      g.fillRect(0, -width * 0.5, len, width);
      g.fillStyle = '#D89C24';
      for (let sx = -12; sx < len + 16; sx += 15) {
        g.beginPath();
        g.moveTo(sx, width * 0.5);
        g.lineTo(sx + 7.5, width * 0.5);
        g.lineTo(sx + 13.5, -width * 0.5);
        g.lineTo(sx + 6, -width * 0.5);
        g.closePath();
        g.fill();
      }
      // Subtle steel scuff wear chips along hazard paint
      g.fillStyle = 'rgba(28, 34, 42, 0.55)';
      for (let sx = 6; sx < len - 6; sx += 23) {
        g.fillRect(sx, -width * 0.4, 5, 2.2);
        g.fillRect(sx + 10, width * 0.1, 4, 2);
      }
      g.restore();
    };

    // Upper arch header strip, mid-chamber weathered bands, and lower flipper guide rails
    drawScuffedHazardStrip(36, 136, 324, 136, 7, 0.92);
    drawScuffedHazardStrip(22, 352, 92, 352, 7, 0.56);
    drawScuffedHazardStrip(268, 352, 338, 352, 7, 0.56);
    drawScuffedHazardStrip(20, 492, 113, 570, 8, 0.95);
    drawScuffedHazardStrip(340, 492, 247, 570, 8, 0.95);

    // 8. Mounted Left & Right Electromagnet Coil Housings (centered at y=352)
    for (const side of [-1, 1] as const) {
      const cx = side === -1 ? 16 : 344;
      const cy = 352;
      g.save();
      g.translate(cx, cy);

      g.fillStyle = '#2B3645';
      g.strokeStyle = '#090C11';
      g.lineWidth = 1.6;
      g.beginPath();
      g.rect(side === -1 ? -4 : -12, -24, 16, 48);
      g.fill();
      g.stroke();

      for (const ry of [-14, -5, 4, 13] as const) {
        g.fillStyle = '#B88D2A';
        g.fillRect(side === -1 ? 2 : -14, ry - 3, 12, 6);
        g.fillStyle = '#F2C94C';
        g.fillRect(side === -1 ? 4 : -12, ry - 2, 8, 2);
      }

      // Cyan insulator pole cap
      g.fillStyle = '#1B3A4A';
      g.strokeStyle = '#090C11';
      g.lineWidth = 1.4;
      g.fillRect(side === -1 ? 10 : -18, -11, 8, 22);
      g.strokeRect(side === -1 ? 10 : -18, -11, 8, 22);
      g.fillStyle = '#72D9E6';
      g.fillRect(side === -1 ? 14 : -17, -8, 3, 16);

      g.fillStyle = '#94A6BC';
      for (const by of [-20, 20] as const) {
        g.beginPath();
        g.arc(side === -1 ? 2 : -2, by, 1.6, 0, Math.PI * 2);
        g.fill();
      }
      g.restore();
    }

    // 9. Twin Cool Overhead Steel-Blue Spotlights (contrasting warm rising amber glow)
    for (const [sx, tx1, tx2] of [
      [152, 82, 206],
      [208, 154, 278],
    ] as const) {
      const spot = g.createLinearGradient(sx, 108, (tx1 + tx2) * 0.5, 312);
      spot.addColorStop(0, 'rgba(138, 212, 248, 0.22)');
      spot.addColorStop(0.55, 'rgba(98, 178, 224, 0.09)');
      spot.addColorStop(1, 'rgba(98, 178, 224, 0)');
      g.fillStyle = spot;
      g.beginPath();
      g.moveTo(sx - 18, 108);
      g.lineTo(sx + 18, 108);
      g.lineTo(tx2, 312);
      g.lineTo(tx1, 312);
      g.closePath();
      g.fill();
    }

    this.steelFoundryStaticCache = c;
    return c;
  }

  private drawSteelFoundryBackdrop(
    ctx: CanvasRenderingContext2D,
    arena: BossArenaEngine,
    _p: NonNullable<BossArenaEngine['config']>['palette'],
    now: number,
  ): void {
    ctx.drawImage(this.ensureSteelFoundryStaticCache(arena), 0, 0);

    const sf = arena.steelFoundry;
    const reduced = this.isReducedMotion();
    const overload = Math.min(1, sf.bossOverloadMs / 520);
    const dtMs = this.steelLastBackdropMs > 0 ? Math.min(50, Math.max(0, now - this.steelLastBackdropMs)) : 16.67;
    this.steelLastBackdropMs = now;

    // Blinking SCADA PLC server rack telemetry LEDs over the three recessed rack vents
    const wave = reduced ? 0.5 : 0.5 + 0.5 * Math.sin(now * 0.0046);
    const glowAlpha = 0.14 + 0.12 * wave + overload * 0.22;
    ctx.save();
    for (const [gx, gy, gw, gh] of [
      [112, 208, 52, 42],
      [40, 450, 52, 52],
      [268, 450, 52, 52],
    ] as const) {
      const cx = gx + gw * 0.5;
      const cy = gy + gh * 0.55;
      const gg = ctx.createRadialGradient(cx, cy, 4, cx, cy, gw * 0.85);
      gg.addColorStop(0, `rgba(114, 217, 230, ${glowAlpha.toFixed(2)})`);
      gg.addColorStop(0.6, `rgba(242, 201, 76, ${(glowAlpha * 0.35).toFixed(2)})`);
      gg.addColorStop(1, 'rgba(21, 26, 32, 0)');
      ctx.fillStyle = gg;
      ctx.beginPath();
      ctx.arc(cx, cy, gw * 0.85, 0, Math.PI * 2);
      ctx.fill();

      // Blinking 1U status LED dots
      for (let row = 0; row < 4; row++) {
        const ly = gy + 7 + row * 9;
        if (ly > gy + gh - 6) break;
        const on = reduced || ((Math.floor(now / 260) + row + gx) % 3 !== 0);
        ctx.fillStyle = on ? (row % 2 === 0 ? '#72D9E6' : '#F2C94C') : '#151A20';
        ctx.fillRect(gx + 8, ly, 3, 2);
        ctx.fillRect(gx + gw - 12, ly, 3, 2);
      }
    }

    // Subtle lower drain-pit cyan/amber bus pulse
    const pitGlow = ctx.createRadialGradient(180, 628, 6, 180, 628, 72);
    pitGlow.addColorStop(0, `rgba(114, 217, 230, ${(0.18 + 0.12 * wave).toFixed(2)})`);
    pitGlow.addColorStop(1, 'rgba(21, 26, 32, 0)');
    ctx.fillStyle = pitGlow;
    ctx.beginPath();
    ctx.arc(180, 628, 72, 0, Math.PI * 2);
    ctx.fill();

    // Cool overhead steel-blue spotlight surge on overload / victory
    if (overload > 0.04 || arena.phase === 'VICTORY') {
      const boost = arena.phase === 'VICTORY' ? 0.18 : 0.12 * overload;
      const sg = ctx.createLinearGradient(180, 108, 180, 300);
      sg.addColorStop(0, `rgba(148, 224, 255, ${boost.toFixed(2)})`);
      sg.addColorStop(1, 'rgba(148, 224, 255, 0)');
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.moveTo(126, 108);
      ctx.lineTo(234, 108);
      ctx.lineTo(278, 300);
      ctx.lineTo(82, 300);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // Ambient low-alpha drifting forge sparks rising from lower grates (paused when reduced-motion is enabled)
    this.steelForgeSparks.update(dtMs, reduced);
    this.steelForgeSparks.render(ctx, reduced);
  }

  private drawSteelFoundryWalls(
    ctx: CanvasRenderingContext2D,
    arena: BossArenaEngine,
    _p: NonNullable<BossArenaEngine['config']>['palette'],
    now: number,
  ): void {
    const sf = arena.steelFoundry;
    const reduced = this.isReducedMotion();
    ctx.save();

    // Reinforced amber-lit segmented side rails along both outer walls (x=4..16, x=344..356)
    const railStartY = 220;
    const railEndY = 548;
    const segCount = 14;
    const segH = (railEndY - railStartY) / segCount;
    for (const side of [-1, 1] as const) {
      const rx = side === -1 ? 4 : 344;
      const wallMs = side === -1 ? sf.leftWallMs : sf.rightWallMs;
      const wallFlash = Math.min(1, wallMs / 420);
      const isSurgeSide = sf.magSurgeActiveMs > 0 && sf.magSurgeSide === side;

      // Dark iron vertical rail housing
      ctx.fillStyle = '#141920';
      ctx.strokeStyle = '#070A0E';
      ctx.lineWidth = 1.4;
      ctx.fillRect(rx, railStartY - 3, 12, railEndY - railStartY + 6);
      ctx.strokeRect(rx, railStartY - 3, 12, railEndY - railStartY + 6);

      for (let i = 0; i < segCount; i++) {
        const sy = railStartY + i * segH + 2;
        const sh = segH - 4.5;
        const phase = reduced ? 0.6 : 0.5 + 0.5 * Math.sin(now * 0.0046 - i * 0.42);
        const lit = 0.55 + 0.35 * phase;

        // Ambient soft glow spill onto adjacent steel plate (zero shadowBlur)
        const spillX = side === -1 ? rx + 12 : rx - 14;
        const spillGrad = ctx.createLinearGradient(
          side === -1 ? spillX : spillX + 14,
          0,
          side === -1 ? spillX + 14 : spillX,
          0,
        );
        if (isSurgeSide || wallFlash > 0.25) {
          spillGrad.addColorStop(0, `rgba(114, 217, 230, ${(0.22 + wallFlash * 0.20).toFixed(2)})`);
          spillGrad.addColorStop(1, 'rgba(114, 217, 230, 0)');
        } else {
          spillGrad.addColorStop(0, `rgba(242, 201, 76, ${(0.14 * lit).toFixed(2)})`);
          spillGrad.addColorStop(1, 'rgba(242, 201, 76, 0)');
        }
        ctx.fillStyle = spillGrad;
        ctx.fillRect(spillX, sy - 1, 14, sh + 2);

        // Segmented glowing light cell
        ctx.fillStyle = isSurgeSide || wallFlash > 0.35 ? '#35A9C4' : '#A68324';
        ctx.fillRect(rx + 2, sy, 8, sh);
        ctx.fillStyle =
          isSurgeSide || wallFlash > 0.35
            ? `rgba(196, 248, 255, ${(0.72 + 0.28 * phase).toFixed(2)})`
            : `rgba(242, 201, 76, ${(0.72 + 0.28 * phase).toFixed(2)})`;
        ctx.fillRect(rx + 2.8, sy + 1.2, 6.4, sh - 2.4);
        ctx.fillStyle = isSurgeSide || wallFlash > 0.35 ? '#F2FEFF' : '#FFF2B2';
        ctx.fillRect(rx + 4.2, sy + 2.8, 3.4, Math.max(2, sh - 5.6));

        // Bolted iron bracket divider cap between cells
        ctx.fillStyle = '#2B3645';
        ctx.fillRect(rx - 0.5, sy + sh + 0.6, 13, 2.2);
      }
    }

    const traceFrame = (inset: number): void => {
      const rx2 = 162 * 162;
      const ry2 = 117 * 117;
      ctx.beginPath();
      ctx.moveTo(18 - inset, ARENA_HEIGHT);
      ctx.lineTo(18 - inset, 225);
      for (const pt of arena.archPoints) {
        const nx = (pt.x - 180) / rx2;
        const ny = (pt.y - 225) / ry2;
        const mag = Math.hypot(nx, ny) || 1;
        ctx.lineTo(pt.x + (nx / mag) * inset, pt.y + (ny / mag) * inset);
      }
      ctx.lineTo(342 + inset, 225);
      ctx.lineTo(342 + inset, ARENA_HEIGHT);
    };

    // Dark recessed steel bumper groove
    traceFrame(1.8);
    ctx.strokeStyle = '#070B11';
    ctx.lineWidth = 8.5;
    ctx.stroke();

    // Outer metallic gunmetal frame
    traceFrame(4.8);
    ctx.strokeStyle = '#4A5B6E';
    ctx.lineWidth = 2.4;
    ctx.stroke();

    // Reactive inner rim lighting (cool steel-blue at rest, cyan flare on Magnetic Surge / wall hit)
    const wallFlash = Math.max(sf.leftWallMs, sf.rightWallMs) / 420;
    traceFrame(-0.5);
    ctx.strokeStyle = wallFlash > 0.08 ? '#72D9E6' : '#6CC2DF';
    ctx.lineWidth = wallFlash > 0.08 ? 2.8 : 1.9;
    ctx.stroke();

    // Angled lower riveted flipper guide rails
    for (const [x1, y1, x2, y2] of [
      [18, 486, 115, 566],
      [342, 486, 245, 566],
    ] as const) {
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#070B11';
      ctx.lineWidth = 8.5;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
      ctx.strokeStyle = '#384B63';
      ctx.lineWidth = 4.8;
      ctx.stroke();
      ctx.strokeStyle = '#F0A848';
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }

    // Steel angled mid-wall deflectors (matching exact physics segments)
    for (const [sideIdx, x1, y1, x2, y2] of [
      [0, 18, 392, 42, 428],
      [1, 342, 392, 318, 428],
    ] as const) {
      const flash = Math.min(1, sf.studFlashMs[sideIdx === 0 ? 1 : 3] / 340);
      ctx.save();
      ctx.lineCap = 'round';
      if (flash > 0.05) {
        ctx.strokeStyle = `rgba(114, 217, 230, ${(0.44 * flash).toFixed(2)})`;
        ctx.lineWidth = 15;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
      }
      ctx.strokeStyle = '#070B11';
      ctx.lineWidth = 10.5;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
      ctx.strokeStyle = flash > 0.2 ? '#72D9E6' : '#4E627A';
      ctx.lineWidth = 6.2;
      ctx.stroke();
      ctx.strokeStyle = flash > 0.2 ? '#FFE4A3' : '#9BB0C9';
      ctx.lineWidth = 1.9;
      ctx.stroke();
      ctx.restore();
    }

    // 4 Beveled amber-cyan electromagnet wall studs (STEEL_WALL_STUDS)
    for (let i = 0; i < STEEL_WALL_STUDS.length; i++) {
      const stud = STEEL_WALL_STUDS[i];
      const flash = Math.min(1, sf.studFlashMs[i] / 320);
      const s = stud.side;
      ctx.save();
      ctx.translate(stud.x, stud.y);

      if (flash > 0.05) {
        ctx.fillStyle = `rgba(114, 217, 230, ${(0.34 * flash).toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(s * 3, 0, 13 + flash * 4, 0, Math.PI * 2);
        ctx.fill();
      }

      // Outer beveled steel-amber wedge
      ctx.fillStyle = flash > 0.2 ? '#FFE4A3' : '#D99132';
      ctx.strokeStyle = '#070B11';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-s * 1, -13);
      ctx.lineTo(s * 7, -6);
      ctx.lineTo(s * 7, 6);
      ctx.lineTo(-s * 1, 13);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Lower darker gunmetal bevel
      ctx.fillStyle = flash > 0.2 ? '#F0A848' : '#7D4E16';
      ctx.beginPath();
      ctx.moveTo(-s * 1, 2);
      ctx.lineTo(s * 7, 2);
      ctx.lineTo(s * 7, 6);
      ctx.lineTo(-s * 1, 13);
      ctx.closePath();
      ctx.fill();

      // Glowing cyan electromagnet center core
      ctx.fillStyle = flash > 0.2 ? '#FFFFFF' : '#72D9E6';
      ctx.beginPath();
      ctx.moveTo(s * 1, -5.5);
      ctx.lineTo(s * 5.2, -2);
      ctx.lineTo(s * 5.2, 2);
      ctx.lineTo(s * 1, 5.5);
      ctx.closePath();
      ctx.fill();

      ctx.restore();
    }

    ctx.restore();
  }

  private drawSteelAnvilPillars(
    ctx: CanvasRenderingContext2D,
    arena: BossArenaEngine,
    _p: NonNullable<BossArenaEngine['config']>['palette'],
    now: number,
  ): void {
    const sf = arena.steelFoundry;

    for (const pil of arena.pillars) {
      const scale = pil.recoilMs > 0 ? 1 + (pil.recoilMs / 180) * 0.16 : 1;
      const isFlash = pil.flashMs > 0;
      const hits = pil.hits ?? 0;
      const surgeMs = pil.id === 'left' ? sf.leftAnvilMs : sf.rightAnvilMs;
      const surge = Math.min(1, surgeMs / 560);
      const pulse = 0.72 + Math.sin(now * 0.0085 + (pil.id === 'left' ? 0 : 1.7)) * 0.28;

      ctx.save();
      ctx.translate(pil.x, pil.y);
      ctx.scale(scale, scale);

      // Multi-pass amber/cyan impact aura (zero blur filters)
      if (hits >= 1 || surge > 0.05 || isFlash) {
        const alpha = isFlash ? 0.44 : Math.max(surge * 0.34, hits >= 1 ? 0.22 * pulse + 0.1 : 0);
        ctx.fillStyle = hits >= 1 ? `rgba(240, 168, 72, ${alpha.toFixed(2)})` : `rgba(114, 217, 230, ${alpha.toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(0, 0, pil.radius + 10 + pulse * 3, 0, Math.PI * 2);
        ctx.fill();
      }

      // Heavy bolted octagonal steel socket base
      ctx.fillStyle = '#182230';
      ctx.strokeStyle = '#070B11';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = Math.PI / 8 + (i * Math.PI) / 4;
        const px = Math.cos(a) * (pil.radius + 3.5);
        const py = Math.sin(a) * (pil.radius + 3.5);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Inner glowing amber/cyan rim ring
      ctx.strokeStyle = isFlash ? '#FFFFFF' : hits >= 1 ? '#F0A848' : '#72D9E6';
      ctx.lineWidth = hits >= 1 || surge > 0.1 ? 2.4 : 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, pil.radius - 1, 0, Math.PI * 2);
      ctx.stroke();

      // DIN-Rail Isolator Relay Pylon (replaces forged anvil silhouette)
      ctx.fillStyle = isFlash ? '#FFFFFF' : '#2C343E';
      ctx.strokeStyle = '#070B11';
      ctx.lineWidth = 1.4;
      ctx.fillRect(-10, -11, 20, 22);
      ctx.strokeRect(-10, -11, 20, 22);

      // DIN rail metal clips & top steel header
      ctx.fillStyle = isFlash ? '#FFFFFF' : '#98AABF';
      ctx.fillRect(-9, -10, 18, 3);
      ctx.fillRect(-12, -3, 2, 6);
      ctx.fillRect(10, -3, 2, 6);

      // Recessed relay breaker core & amber/cyan toggle switch
      ctx.fillStyle = '#151A20';
      ctx.fillRect(-7, -5, 14, 12);
      ctx.fillStyle = isFlash ? '#FFFFFF' : hits >= 1 ? '#F2C94C' : '#72D9E6';
      ctx.fillRect(-5, hits >= 1 ? 1 : -3, 10, 4);

      // Glowing yellow/cyan overload fault crack when relay is tripped (1/2)
      if (hits >= 1) {
        ctx.strokeStyle = '#FFE4A3';
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.moveTo(-2, -10);
        ctx.lineTo(2, -1);
        ctx.lineTo(-3, 4);
        ctx.lineTo(1, 10);
        ctx.stroke();
        ctx.strokeStyle = '#F2C94C';
        ctx.lineWidth = 1.0;
        ctx.stroke();
      }

      // 4 socket corner rivets
      ctx.fillStyle = '#8FA6C2';
      for (const [rx, ry] of [
        [-11, -11],
        [11, -11],
        [-11, 11],
        [11, 11],
      ] as const) {
        ctx.beginPath();
        ctx.arc(rx, ry, 1.4, 0, Math.PI * 2);
        ctx.fill();
      }

      // Triple relay hit pips neatly below socket (0/3, 1/3, 2/3)
      for (let i = 0; i < 3; i++) {
        const lit = i < hits;
        ctx.fillStyle = lit ? (hits >= 2 ? '#FFE4A3' : '#F2C94C') : '#101824';
        ctx.strokeStyle = lit ? '#FFE4A3' : '#4A5F78';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.arc((i - 1) * 7.5, pil.radius + 7.5, 2.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      // Extra crack spark arcs on 2/3 relay stress
      if (hits >= 2) {
        ctx.strokeStyle = '#72D9E6';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(-8, -6);
        ctx.lineTo(-2, 0);
        ctx.lineTo(-9, 6);
        ctx.moveTo(8, -5);
        ctx.lineTo(3, 1);
        ctx.lineTo(9, 7);
        ctx.stroke();
      }

      ctx.restore();
    }
  }

  private drawSteelRelaunchVents(
    ctx: CanvasRenderingContext2D,
    arena: BossArenaEngine,
    _p: NonNullable<BossArenaEngine['config']>['palette'],
    now: number,
  ): void {
    const sf = arena.steelFoundry;
    const leftActive = arena.multiballTimerMs > 0 || arena.pillars.some((pil) => (pil.hits ?? 0) >= 1);
    const vents: Array<{ x: number; y: number; flare: number; active: boolean }> = [
      { x: 54, y: 512, flare: Math.min(1, sf.ventFlareMs[0] / 360), active: leftActive },
      { x: 306, y: 512, flare: Math.min(1, sf.ventFlareMs[1] / 360), active: true },
    ];

    for (const v of vents) {
      const pulse = 0.55 + 0.45 * Math.sin(now * 0.008);
      ctx.save();
      ctx.translate(v.x, v.y);

      if (v.flare > 0.05) {
        ctx.strokeStyle = `rgba(114, 217, 230, ${(0.82 * v.flare).toFixed(2)})`;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(0, 0, 12 + (1 - v.flare) * 16, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.fillStyle = v.active ? `rgba(114, 217, 230, ${(0.24 + 0.18 * pulse).toFixed(2)})` : 'rgba(20, 32, 46, 0.55)';
      ctx.strokeStyle = v.active ? '#72D9E6' : '#3B4F69';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(0, 0, 13, 6.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Industrial steel grate bars
      ctx.strokeStyle = '#0B111A';
      ctx.lineWidth = 1.2;
      for (const gx of [-6, 0, 6] as const) {
        ctx.beginPath();
        ctx.moveTo(gx, -5);
        ctx.lineTo(gx, 5);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  private drawSteelMagSurgeFX(
    ctx: CanvasRenderingContext2D,
    arena: BossArenaEngine,
    _p: NonNullable<BossArenaEngine['config']>['palette'],
    now: number,
  ): void {
    const sf = arena.steelFoundry;
    const side = sf.magSurgeSide;
    if (sf.magSurgeActiveMs <= 0 || side === 0) return;

    const fade = Math.min(1, sf.magSurgeActiveMs / 280);
    const coilX = side === -1 ? 26 : 334;
    const coilY = 352;
    const pulse = 0.65 + 0.35 * Math.sin(now * 0.024);

    ctx.save();
    ctx.globalAlpha = fade;

    // Pulsing cyan electromagnet coil halo (multi-pass, zero blur filters)
    const halo = ctx.createRadialGradient(coilX, coilY, 4, coilX, coilY, 64 + pulse * 18);
    halo.addColorStop(0, 'rgba(230, 250, 255, 0.55)');
    halo.addColorStop(0.35, 'rgba(114, 217, 230, 0.32)');
    halo.addColorStop(1, 'rgba(114, 217, 230, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(coilX, coilY, 64 + pulse * 18, 0, Math.PI * 2);
    ctx.fill();

    // Sweeping curved dual-polarity magnetic field lines across the chamber
    const flipped = arena.boss.enraged && sf.magSurgeFlipped;
    for (let i = 0; i < 6; i++) {
      const phase = ((now * 0.0022 + i / 6) % 1);
      // Travel from far side toward active electromagnet coil to signal pull direction
      const dist = (1 - phase) * 290;
      const fx = side === -1 ? coilX + dist : coilX - dist;
      const arcR = 46 + (1 - phase) * 140;
      const startAng = side === -1 ? Math.PI - 0.55 : -0.55;
      const endAng = side === -1 ? Math.PI + 0.55 : 0.55;

      ctx.strokeStyle = flipped
        ? i % 2 === 0
          ? 'rgba(242, 201, 76, 0.62)'
          : 'rgba(114, 217, 230, 0.44)'
        : i % 2 === 0
          ? 'rgba(114, 217, 230, 0.52)'
          : 'rgba(230, 250, 255, 0.36)';
      ctx.lineWidth = i % 2 === 0 ? 2.1 : 1.4;
      ctx.beginPath();
      ctx.arc(coilX, coilY, Math.max(24, arcR), startAng, endAng);
      ctx.stroke();

      // Subtle chevron pull indicator near mid-chamber
      if (i % 2 === 0) {
        const ay = coilY + (i - 2) * 24;
        ctx.strokeStyle = flipped ? 'rgba(242, 201, 76, 0.78)' : 'rgba(114, 217, 230, 0.65)';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(fx - side * 6, ay - 5);
        ctx.lineTo(fx, ay);
        ctx.lineTo(fx - side * 6, ay + 5);
        ctx.stroke();
      }
    }

    ctx.restore();
  }

  private drawSteelFoundryEmblems(
    ctx: CanvasRenderingContext2D,
    arena: BossArenaEngine,
    _now: number,
  ): void {
    // Expanding molten amber & cyan shock rings
    for (const ring of arena.steelRings) {
      const t = 1 - Math.max(0, ring.lifeMs) / Math.max(1, ring.maxLifeMs);
      const r = ring.startR + (ring.maxR - ring.startR) * t;
      ctx.save();
      ctx.globalAlpha = Math.max(0, (1 - t) * 0.88);
      ctx.strokeStyle = ring.color;
      ctx.lineWidth = Math.max(1, 3.4 * (1 - t));
      ctx.beginPath();
      ctx.arc(ring.x, ring.y, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Curved molten amber/cyan spark & slag emblems
    for (const st of arena.steelStreams) {
      const alpha = Math.max(0, Math.min(1, st.lifeMs / Math.max(1, st.maxLifeMs)));
      const mx = (st.x1 + st.x2) * 0.5;
      const my = (st.y1 + st.y2) * 0.5;
      const dx = st.x2 - st.x1;
      const dy = st.y2 - st.y1;
      const len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len;
      const ny = dx / len;
      const cx = mx + nx * st.arch;
      const cy = my + ny * st.arch;

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.lineCap = 'round';
      ctx.strokeStyle = st.color;
      ctx.lineWidth = st.width + 1.8;
      ctx.beginPath();
      ctx.moveTo(st.x1, st.y1);
      ctx.quadraticCurveTo(cx, cy, st.x2, st.y2);
      ctx.stroke();

      ctx.strokeStyle = st.coreColor;
      ctx.lineWidth = Math.max(1, st.width * 0.45);
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawSteelBurrowFX(
    ctx: CanvasRenderingContext2D,
    arena: BossArenaEngine,
    now: number,
  ): void {
    const sf = arena.steelFoundry;
    if (sf.burrowPhase === 'SURFACE') return;
    const reduced = this.isReducedMotion();
    const pulse = reduced ? 0.75 : 0.5 + 0.5 * Math.sin(now * 0.02);

    ctx.save();

    // 1. Entry grate breach hole at dive start
    ctx.fillStyle = '#090D14';
    ctx.strokeStyle = '#F2C94C';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(sf.burrowStartX, sf.burrowStartY + 10, 24, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 2. Glowing amber/cyan subterranean trench trail
    if (sf.burrowTrail.length >= 2) {
      ctx.strokeStyle = 'rgba(242, 201, 76, 0.52)';
      ctx.lineWidth = 12;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      sf.burrowTrail.forEach((pt, idx) =>
        idx === 0 ? ctx.moveTo(pt.x, pt.y + 8) : ctx.lineTo(pt.x, pt.y + 8),
      );
      ctx.stroke();
      ctx.strokeStyle = '#72D9E6';
      ctx.lineWidth = 3;
      ctx.setLineDash([6, 6]);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // 3. Warning eruption target reticle at opposite flank
    const tx = sf.burrowTargetX;
    const ty = sf.burrowTargetY;
    const retR = 26 + pulse * 6;
    ctx.strokeStyle = `rgba(242, 201, 76, ${(0.6 + pulse * 0.4).toFixed(2)})`;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(tx, ty, retR, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#72D9E6';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(tx - retR - 5, ty);
    ctx.lineTo(tx - 10, ty);
    ctx.moveTo(tx + 10, ty);
    ctx.lineTo(tx + retR + 5, ty);
    ctx.moveTo(tx, ty - retR - 5);
    ctx.lineTo(tx, ty - 10);
    ctx.moveTo(tx, ty + 10);
    ctx.lineTo(tx, ty + retR + 5);
    ctx.stroke();

    if (sf.burrowPhase === 'DIVING' || sf.burrowPhase === 'TUNNELING') {
      drawPixelText(ctx, 'BREACH!', Math.round(tx), Math.round(ty - retR - 10), '#F2C94C', 0.9, 'center', PALETTE.BLACK);
    }

    ctx.restore();
  }

  /**
   * Chrome Table5Boss Boss rendered from the 1248x832 transparent sprite sheet (3x2, 416x416/cell)
   * with state machine (idle / dash / attack / stunned), lazy Variant gold cache, and layered
   * combat readability overlays (zero shadowBlur). Matter.js collider stays centered at (b.x, b.y).
   */
  private drawTable5Boss(
    ctx: CanvasRenderingContext2D,
    arena: BossArenaEngine,
    p: NonNullable<BossArenaEngine['config']>['palette'],
    now: number,
  ): void {
    const b = arena.boss;
    const isStunned = b.stunnedMs > 0;
    const isPhase2 = b.enraged;
    const isExposed = b.exposedMs > 0 || (b.enraged && !b.guardActive);
    const isGuarding = b.guardActive && !isStunned && !isExposed && !b.enraged;
    const reduced = this.isReducedMotion();

    const sf = arena.steelFoundry;
    if (sf.burrowPhase === 'TUNNELING') {
      // Boss is submerged beneath floor grates — render moving subterranean tremor marker only
      ctx.save();
      ctx.fillStyle = 'rgba(242, 201, 76, 0.55)';
      ctx.beginPath();
      ctx.ellipse(b.x, b.y + 8, 16, 7, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return;
    }

    let burrowScale = 1;
    let burrowOffsetY = 0;
    if (sf.burrowPhase === 'DIVING') {
      const f = Math.max(0, Math.min(1, 1 - sf.burrowTimerMs / 380));
      burrowScale = Math.max(0.25, 1 - f * 0.75);
      burrowOffsetY = f * 18;
    } else if (sf.burrowPhase === 'EMERGING') {
      const f = Math.max(0, Math.min(1, 1 - sf.burrowTimerMs / 320));
      burrowScale = Math.min(1.12, 0.35 + f * 0.77);
      burrowOffsetY = (1 - f) * 18;
    }

    const pose = resolveTable5BossPose({
      simTimeMs: arena.simTimeMs,
      stunnedMs: b.stunnedMs,
      flashMs: b.flashMs,
      recoilMs: b.recoilMs,
      slamAttackTelegraphMs: b.slamAttackTelegraphMs,
      slamAttackSlamMs: b.slamAttackSlamMs,
      magSurgeActiveMs: sf.magSurgeActiveMs,
      dodgeTimerMs: b.dodgeTimerMs,
      dodgeDurationMs: b.dodgeDurationMs,
      posture: sf.table5BossPosture,
      moveMode: sf.table5BossMoveMode,
      facingDir: sf.table5BossFacingDir,
      reducedMotion: reduced,
    });

    ctx.save();
    if (burrowScale !== 1 || burrowOffsetY !== 0) {
      ctx.translate(b.x, b.y + burrowOffsetY);
      ctx.scale(burrowScale, burrowScale);
      ctx.translate(-b.x, -b.y);
    }

    // 1. Phase 2 Grid Overload Aura behind sprite
    if (isPhase2) {
      const pulse = reduced ? 0.72 : 0.55 + 0.45 * Math.sin(now * 0.014);
      const aura = ctx.createRadialGradient(b.x, b.y, 10, b.x, b.y, 58);
      aura.addColorStop(0, `rgba(242, 201, 76, ${(0.38 * pulse).toFixed(2)})`);
      aura.addColorStop(0.6, `rgba(114, 217, 230, ${(0.22 * pulse).toFixed(2)})`);
      aura.addColorStop(1, 'rgba(21, 26, 32, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(b.x, b.y, 58, 0, Math.PI * 2);
      ctx.fill();
    }

    // 2. Preloaded Chrome Table5Boss 3x4 master sprite sheet (fallback silhouette if still decoding on frame 0)
    const drewSprite = drawTable5BossSprite(ctx, b.x, b.y, pose, arena.isVariant);
    if (!drewSprite) {
      ctx.fillStyle = arena.isVariant ? '#E6C245' : '#96AABF';
      ctx.strokeStyle = '#090D14';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(b.x + pose.shakeX, b.y + pose.bobY, 28, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // 3. Combat readability overlays centered on collider (b.x, b.y)
    if (isGuarding) {
      ctx.strokeStyle = '#72D9E6';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.arc(b.x, b.y + 6, 38, Math.PI * 0.14, Math.PI * 0.86);
      ctx.stroke();
    }

    if (isExposed) {
      const pulse = reduced ? 0.78 : 0.6 + 0.4 * Math.sin(now * 0.016);
      ctx.strokeStyle = `rgba(255, 228, 163, ${pulse.toFixed(2)})`;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(b.x, b.y + 4, 22 + pulse * 4, 0, Math.PI * 2);
      ctx.stroke();
    }

    if (isStunned) {
      for (let i = 0; i < 3; i++) {
        const a = (reduced ? 0 : now * 0.009) + (i * Math.PI * 2) / 3;
        const ox = b.x + Math.cos(a) * 24;
        const oy = b.y - 40 + Math.sin(a) * 6;
        ctx.fillStyle = '#090D14';
        ctx.beginPath();
        ctx.arc(ox, oy, 4.1, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = p.crystalCore;
        ctx.beginPath();
        ctx.arc(ox, oy, 3.0, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    const labelY = Math.round(b.y - 54);
    if (isExposed) {
      drawPixelText(ctx, '2X CRIT!', Math.round(b.x), labelY, '#FFE866', 1, 'center', PALETTE.BLACK);
    } else if (isStunned) {
      drawPixelText(ctx, 'STUNNED!', Math.round(b.x), labelY, '#72D9E6', 1, 'center', PALETTE.BLACK);
    } else if (isGuarding) {
      drawPixelText(ctx, 'BUS SHIELD', Math.round(b.x), labelY, '#72D9E6', 1, 'center', PALETTE.BLACK);
    }

    ctx.restore();
  }

  private drawFlippers(ctx: CanvasRenderingContext2D, arena: BossArenaEngine): void {
    const tid = arena.config?.tableId;
    const variant =
      tid === 'table2'
        ? 'table2'
        : tid === 'table3'
          ? 'table3'
          : tid === 'table4'
            ? 'table4'
            : tid === 'table5'
              ? 'table5'
              : 'table1';
    for (const f of [arena.leftFlipper, arena.rightFlipper]) {
      drawCrispFlipper(ctx, {
        pivotX: f.pivotX,
        pivotY: f.pivotY,
        angle: f.currentAngle,
        length: f.length,
        thickness: f.thickness,
        side: f.side,
        variant,
      });
    }
  }

  private drawCenterPin(
    ctx: CanvasRenderingContext2D,
    arena: BossArenaEngine,
    state: GameState,
  ): void {
    const tid = arena.config?.tableId;
    const pin = arena.centerPin;
    const px = Math.round(pin.x);
    const py = Math.round(pin.y);
    const hit = pin.flashMs > 0;
    const baseR = pin.radius;
    const r = hit ? baseR + 1 : baseR;
    const pinLv = state.shopStore.getModLevel('reinforcedPin');

    ctx.save();
    if (state.easyMode) {
      const pulse = 0.4 + 0.25 * Math.sin(performance.now() * 0.006);
      ctx.strokeStyle = `rgba(110, 240, 155, ${pulse.toFixed(2)})`;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(px, py, r + 3.2, 0, Math.PI * 2);
      ctx.stroke();
    }

    if (!tid || tid === 'table1') {
      const t = TABLE_THEMES.table1;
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

      if (pinLv > 0 && !hit) {
        ctx.strokeStyle = PALETTE.YELLOW;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(px, py, r - 0.6, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.fillStyle = hit ? t.danger : t.white;
      ctx.fillRect(px - 1, py - 1, 2, 2);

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
      ctx.restore();
      return;
    }

    const outlineCol = tid === 'table2' ? '#140504' : '#06111D';
    const fillCol = hit ? PALETTE.WHITE : tid === 'table2' ? '#FF6B35' : arena.config?.palette.hpFill ?? '#45D9E8';
    ctx.fillStyle = outlineCol;
    ctx.beginPath();
    ctx.arc(px, py, r + 1.8, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = fillCol;
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fill();

    if (pinLv > 0 && !hit) {
      ctx.strokeStyle = PALETTE.YELLOW;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(px, py, r - 0.6, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.fillStyle = hit ? '#FF6B35' : '#FFF6B8';
    ctx.beginPath();
    ctx.arc(px - 1, py - 1, r * 0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawArenaBall(ctx: CanvasRenderingContext2D, arena: BossArenaEngine, state: GameState): void {
    drawPinball(ctx, {
      x: arena.ball.position.x,
      y: arena.ball.position.y,
      vx: arena.ball.velocity.x,
      vy: arena.ball.velocity.y,
      ballRoll: arena.ballRoll,
      theme: state.getBallColorTheme(),
      elevatedOnRamp: false,
    });
  }

  private drawBossHud(
    ctx: CanvasRenderingContext2D,
    arena: BossArenaEngine,
    p: NonNullable<BossArenaEngine['config']>['palette'],
  ): void {
    const cfg = arena.config!;
    const isFire = cfg.tableId === 'table2';
    const isGrass = cfg.tableId === 'table4';
    ctx.save();
    ctx.fillStyle = isFire
      ? 'rgba(26, 7, 5, 0.88)'
      : isGrass
        ? 'rgba(7, 26, 15, 0.88)'
        : 'rgba(4, 15, 28, 0.85)';
    ctx.fillRect(16, ARENA_TOP + 6, 328, 34);
    ctx.strokeStyle = arena.boss.enraged ? p.hpRageFill : p.crystalGlow;
    ctx.lineWidth = 1.4;
    ctx.strokeRect(16, ARENA_TOP + 6, 328, 34);

    // Boss name + 3 drain-life pips + timer
    drawPixelText(ctx, cfg.bossName, 24, ARENA_TOP + 12, '#FFFFFF', 1, 'left', PALETTE.BLACK);
    const remainingLives = Math.max(0, arena.maxDrains - arena.drains);
    const flashDrain = arena.drainPenaltyFlashMs > 0;
    for (let i = 0; i < arena.maxDrains; i++) {
      const pipX = 264 + i * 12;
      const pipY = ARENA_TOP + 15;
      const alive = i < remainingLives;
      ctx.fillStyle = PALETTE.BLACK;
      ctx.beginPath();
      ctx.arc(pipX, pipY, 4.4, 0, Math.PI * 2);
      ctx.fill();
      if (alive) {
        ctx.fillStyle = flashDrain ? '#FF6B6B' : p.hpFill;
        ctx.beginPath();
        ctx.arc(pipX, pipY, 3.1, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = PALETTE.WHITE;
        ctx.fillRect(Math.round(pipX - 1.5), Math.round(pipY - 1.5), 1.5, 1.5);
      } else {
        ctx.fillStyle = flashDrain ? '#992222' : '#261C20';
        ctx.beginPath();
        ctx.arc(pipX, pipY, 2.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#FF5B5B';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(pipX - 2, pipY - 2);
        ctx.lineTo(pipX + 2, pipY + 2);
        ctx.moveTo(pipX + 2, pipY - 2);
        ctx.lineTo(pipX - 2, pipY + 2);
        ctx.stroke();
      }
    }
    const timerStr = formatTimerClock(arena.timeRemainingMs, 0);
    const timerColor =
      arena.drainPenaltyFlashMs > 0 || arena.timeRemainingMs < 10_000 ? '#FF6B6B' : '#FFE066';
    drawPixelText(ctx, timerStr, 336, ARENA_TOP + 12, timerColor, 1, 'right', PALETTE.BLACK);

    // Scaled segmented HP bar (14 / 22 / 30 / 36 segments by ball stage) + 50% Enraged threshold notch
    const barX = 24;
    const barY = ARENA_TOP + 25;
    const barW = 312;
    const gap = arena.maxHp > 18 ? 1 : 2;
    const segW = (barW - (arena.maxHp - 1) * gap) / arena.maxHp;
    for (let i = 0; i < arena.maxHp; i++) {
      const filled = i < arena.hp;
      ctx.fillStyle = filled
        ? arena.boss.enraged
          ? p.hpRageFill
          : p.hpFill
        : isFire
          ? '#3A1410'
          : isGrass
            ? '#123320'
            : '#13283A';
      ctx.fillRect(barX + i * (segW + gap), barY, segW, 9);
    }
    ctx.fillStyle = arena.boss.enraged ? '#FFFFFF' : '#FFE066';
    ctx.fillRect(Math.round(barX + barW * 0.5), barY - 1, 1, 11);

    if (arena.multiballTimerMs > 0) {
      const mbBlink = Math.floor(performance.now() / 160) % 2 === 0;
      const mbClock = formatTimerClock(arena.multiballTimerMs, 1);
      const mbCount = Math.max(2, arena.getActiveBalls().length);
      const pillW = 118;
      const pillH = 13;
      const pillX = Math.round(180 - pillW / 2);
      const pillY = Math.round(ARENA_TOP + 56 - pillH / 2);
      const pillFill = isFire
        ? 'rgba(26, 7, 5, 0.88)'
        : isGrass
          ? 'rgba(7, 26, 15, 0.88)'
          : 'rgba(4, 15, 28, 0.85)';

      ctx.fillStyle = pillFill;
      ctx.beginPath();
      ctx.roundRect(pillX, pillY, pillW, pillH, 6);
      ctx.fill();
      ctx.strokeStyle = p.crystalGlow;
      ctx.lineWidth = 1;
      ctx.stroke();

      drawPixelText(
        ctx,
        `${mbCount}X MULTIBALL ${mbClock}`,
        180,
        pillY + 4,
        mbBlink ? '#FFFFFF' : '#FFE066',
        1,
        'center',
        PALETTE.BLACK,
      );
    }
    ctx.restore();
  }

  private drawVortexTransition(
    ctx: CanvasRenderingContext2D,
    arena: BossArenaEngine,
    p: NonNullable<BossArenaEngine['config']>['palette'],
    now: number,
  ): void {
    const t = arena.phase === 'ENTERING' ? 1 - arena.transitionProgress : arena.transitionProgress;
    ctx.save();
    ctx.globalAlpha = Math.min(1, t * 1.15);
    ctx.fillStyle = p.vortexOuter;
    ctx.fillRect(0, ARENA_TOP, ARENA_WIDTH, ARENA_HEIGHT - ARENA_TOP);

    ctx.translate(180, 350);
    ctx.rotate(now * 0.015);
    for (let r = 0; r < 5; r++) {
      ctx.strokeStyle = p.vortexInner;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, (25 + r * 36) * (0.4 + t * 0.8), r, r + Math.PI * 1.4);
      ctx.stroke();
    }
    ctx.restore();
  }
}
