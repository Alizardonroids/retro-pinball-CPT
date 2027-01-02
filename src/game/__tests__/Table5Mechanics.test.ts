import Matter from 'matter-js';
import { describe, expect, it, vi } from 'vitest';
import type { RetroAudio } from '../../audio/RetroAudio';
import { FIXED_DT_MS, WORLD_HEIGHT } from '../../config/constants';
import { getBossArenaConfig } from '../BossArenaConfig';
import { BossArenaEngine } from '../BossArenaEngine';
import { Camera } from '../Camera';
import { GameState } from '../GameState';
import { Table5Engine } from '../tables/Table5Engine';

function createAudioMock(): RetroAudio {
  return new Proxy(
    {},
    {
      get: () => vi.fn(),
    },
  ) as unknown as RetroAudio;
}

function createTable5() {
  const state = new GameState();
  state.setActiveTable('table5');
  const engine = new Table5Engine(state, createAudioMock(), new Camera());
  state.phase = 'PLAYING';
  state.ballSaverRemainingMs = 0;
  return { state, engine };
}

function stepMs(engine: { step: (dt: number) => void }, totalMs: number): void {
  const steps = Math.max(1, Math.round(totalMs / FIXED_DT_MS));
  for (let i = 0; i < steps; i++) {
    engine.step(FIXED_DT_MS);
  }
}

function createBossArena() {
  return new BossArenaEngine({
    onWarp: vi.fn(),
    onBossHit: vi.fn(),
    onGuardBlock: vi.fn(),
    onPillarShatter: vi.fn(),
    onWhirlpoolSpawn: vi.fn(),
    onPowerSlamTelegraph: vi.fn(),
    onPowerSlamSlam: vi.fn(),
    onFlipperSwing: vi.fn(),
    onDrainPenalty: vi.fn(),
    onVictory: vi.fn(),
    onTimeout: vi.fn(),
    onExitComplete: vi.fn(),
    onShake: vi.fn(),
    onHaptic: vi.fn(),
  });
}

describe('Table 5 OT/ICS overhaul mechanics', () => {
  describe('OT-Bus Conduit 50/50 exit routing', () => {
    it('alternates exiting upward toward upper rollovers and downward into bumpers', () => {
      const { engine } = createTable5();
      expect(engine.otBusNextExitUp).toBe(true);

      // 1st transit exits UP
      const inst = engine.balls[0];
      inst.layer = 'tunnel';
      engine.activeTunnelRides.push({
        ballId: inst.body.id,
        progress: 0.99,
        orbX: engine.tunnelExitPos.x,
        orbY: engine.tunnelExitPos.y,
      });
      // Pin gravity effect minimal by checking immediately after 1 step
      engine.step(FIXED_DT_MS);
      expect(engine.otBusLastExitDir).toBe('up');
      expect(engine.otBusNextExitUp).toBe(false);
      expect(inst.body.velocity.y).toBeLessThan(-5);

      // 2nd transit exits DOWN
      inst.layer = 'tunnel';
      engine.activeTunnelRides.push({
        ballId: inst.body.id,
        progress: 0.99,
        orbX: engine.tunnelExitPos.x,
        orbY: engine.tunnelExitPos.y,
      });
      engine.step(FIXED_DT_MS);
      expect(engine.otBusLastExitDir).toBe('down');
      expect(engine.otBusNextExitUp).toBe(true);
      expect(inst.body.velocity.y).toBeGreaterThan(2);
    });
  });

  describe('PLC Core physical ball-lock socket', () => {
    it('locks Ball 1 inside PLC Core, spawns Ball 2 in plunger without incrementing ballNumber, and releases on 2nd hit', () => {
      const { state, engine } = createTable5();
      const startBallNumber = state.ballNumber;
      const ball1 = engine.balls[0].body;
      engine.otFacilityLocked = true;

      // Move ball 1 into PLC Core
      Matter.Body.setPosition(ball1, { x: engine.foundryPos.x, y: engine.foundryPos.y });
      Matter.Body.setVelocity(ball1, { x: 0, y: 0 });
      engine.step(FIXED_DT_MS);

      expect(engine.plcCoreLock.lockedBallId).toBe(ball1.id);
      expect(engine.balls).toHaveLength(2);
      expect(state.ballNumber).toBe(startBallNumber);
      expect(engine.plungerGateOpen).toBe(true);
      expect(engine.isBallInPlungerLane()).toBe(true);
      expect(engine.isOtFacilitySelectorOpen()).toBe(false);

      // Launch ball 2 and keep ball 1 pinned
      engine.setPlungerPull(0.9, true);
      engine.releasePlunger();
      stepMs(engine, 120);
      expect(Math.hypot(ball1.position.x - engine.foundryPos.x, ball1.position.y - engine.foundryPos.y)).toBeLessThan(1);

      // Hit 2 with ball 2 releases locked ball into 2-ball multiball
      const ball2 = engine.balls.find((b) => b.body.id !== ball1.id)!.body;
      stepMs(engine, 1100);
      Matter.Body.setPosition(ball2, { x: engine.foundryPos.x, y: engine.foundryPos.y });
      Matter.Body.setVelocity(ball2, { x: 0, y: 0 });
      engine.step(FIXED_DT_MS);

      expect(engine.plcCoreLock.lockedBallId).toBeNull();
      expect(engine.foundryHits).toBe(2);
      expect(engine.balls).toHaveLength(2);
      expect(ball1.velocity.y).toBeGreaterThan(2);

      // Hit 3 starts Sandworm Boss Arena
      stepMs(engine, 1300);
      Matter.Body.setPosition(ball2, { x: engine.foundryPos.x, y: engine.foundryPos.y });
      Matter.Body.setVelocity(ball2, { x: 0, y: 0 });
      engine.step(FIXED_DT_MS);
      expect(engine.bossArena.isActive()).toBe(true);
    });

    it('deploys locked ball with 4s failsafe ball saver if free ball drains without saver', () => {
      const { state, engine } = createTable5();
      engine.otFacilityLocked = true;
      expect(engine.debugLockPlcCore()).toBe(true);
      const lockedId = engine.plcCoreLock.lockedBallId!;
      const freeBall = engine.balls.find((b) => b.body.id !== lockedId)!.body;
      state.ballSaverRemainingMs = 0;

      Matter.Body.setPosition(freeBall, { x: 160, y: WORLD_HEIGHT + 40 });
      engine.step(FIXED_DT_MS);

      expect(engine.plcCoreLock.lockedBallId).toBeNull();
      expect(engine.balls).toHaveLength(1);
      expect(engine.balls[0].body.id).toBe(lockedId);
      expect(state.ballSaverRemainingMs).toBeGreaterThanOrEqual(3900);
      expect(state.phase).toBe('PLAYING');
    });

    it('keeps PLC Core lock intact and relaunches plunger ball if free ball drains with saver active', () => {
      const { state, engine } = createTable5();
      engine.otFacilityLocked = true;
      expect(engine.debugLockPlcCore()).toBe(true);
      const lockedId = engine.plcCoreLock.lockedBallId!;
      const freeBall = engine.balls.find((b) => b.body.id !== lockedId)!.body;
      state.ballSaverRemainingMs = 8000;

      Matter.Body.setPosition(freeBall, { x: 160, y: WORLD_HEIGHT + 40 });
      engine.step(FIXED_DT_MS);

      expect(engine.plcCoreLock.lockedBallId).toBe(lockedId);
      expect(engine.balls).toHaveLength(2);
      expect(engine.isBallInPlungerLane()).toBe(true);
    });

    it('releases locked ball when clearing the DIN breaker bank', () => {
      const { engine } = createTable5();
      engine.otFacilityLocked = true;
      expect(engine.debugLockPlcCore()).toBe(true);
      const lockedId = engine.plcCoreLock.lockedBallId!;
      const freeBall = engine.balls.find((b) => b.body.id !== lockedId)!.body;

      // Mark first two breakers down and collide with the 3rd
      engine.dropTargets[0].isDown = true;
      engine.dropTargets[0].body.collisionFilter.mask = 0;
      engine.dropTargets[1].isDown = true;
      engine.dropTargets[1].body.collisionFilter.mask = 0;
      const third = engine.dropTargets[2];
      Matter.Body.setPosition(freeBall, { x: third.x - 10, y: third.y });
      Matter.Body.setVelocity(freeBall, { x: 10, y: 0 });
      stepMs(engine, 40);

      expect(engine.plcCoreLock.lockedBallId).toBeNull();
      expect(engine.foundryHits).toBe(2);
    });
  });

  describe('#2 OT Busway (skywayPoints) -> upper rollovers', () => {
    it('ends at overhead drop nozzle (224, 38) while leaving mezzanineExitPoints untouched at (186, 392)', () => {
      const { engine } = createTable5();
      const skyEnd = engine.skywayPoints[engine.skywayPoints.length - 1];
      const mezzEnd = engine.mezzanineExitPoints[engine.mezzanineExitPoints.length - 1];
      expect(skyEnd.x).toBe(224);
      expect(skyEnd.y).toBe(38);
      expect(mezzEnd.x).toBe(186);
      expect(mezzEnd.y).toBe(392);
    });

    it('drops ball onto main layer at (224, 38) heading left/down across ML/CL/NA/HA rollovers', () => {
      const { engine } = createTable5();
      engine.debugLaunchSkyway();
      stepMs(engine, 580);
      const inst = engine.balls[0];
      expect(inst.layer).toBe('main');
      expect(inst.body.position.x).toBeLessThan(224);
      expect(inst.body.position.y).toBeGreaterThanOrEqual(38);
      expect(inst.body.velocity.x).toBeLessThan(-1);
      expect(inst.body.velocity.y).toBeGreaterThan(0);
    });
  });

  describe('Top-of-cove SCADA Arc Micro-Bumper', () => {
    it('replaces drop-bank-bevel-top with active cove-roof-bumper and cove-roof-bridge wall', () => {
      const { engine } = createTable5();
      const allBodies = Matter.Composite.allBodies(engine.world);
      expect(allBodies.find((b) => b.label === 'drop-bank-bevel-top')).toBeUndefined();
      expect(allBodies.find((b) => b.label === 'cove-roof-bumper')).toBeDefined();
      expect(allBodies.find((b) => b.label === 'cove-roof-bridge')).toBeDefined();
    });

    it('kicks balls up-left, awards +350 score, and adds +5% rotor charge', () => {
      const { state, engine } = createTable5();
      state.spinnerCharge = 0;
      const startScore = state.score;
      const b = engine.balls[0].body;
      Matter.Body.setPosition(b, {
        x: engine.coveRoofBumperPos.x - 16,
        y: engine.coveRoofBumperPos.y - 16,
      });
      Matter.Body.setVelocity(b, { x: 8, y: 8 });
      stepMs(engine, 50);

      expect(engine.coveRoofBumperFlashMs).toBeGreaterThan(0);
      expect(b.velocity.x).toBeLessThan(-4);
      expect(b.velocity.y).toBeLessThan(-3);
      expect(state.score - startScore).toBeGreaterThanOrEqual(350);
      expect(state.spinnerCharge).toBe(5);
    });
  });

  describe('Right-side Servo Magnet Arm / Substation Crane', () => {
    it('deploys when breakers clear, charges & slingshots a captured ball, awards bonuses, and resets breakers', () => {
      const { state, engine } = createTable5();
      state.spinnerCharge = 0;
      state.multiplier = 1;
      const startCredits = state.shopStore.getBalance();
      const startScore = state.score;

      // Trigger breaker bank clear
      engine.dropTargets[0].isDown = true;
      engine.dropTargets[0].body.collisionFilter.mask = 0;
      engine.dropTargets[1].isDown = true;
      engine.dropTargets[1].body.collisionFilter.mask = 0;
      const third = engine.dropTargets[2];
      const ball = engine.balls[0].body;
      Matter.Body.setPosition(ball, { x: third.x - 10, y: third.y });
      Matter.Body.setVelocity(ball, { x: 10, y: 0 });
      stepMs(engine, 40);

      expect(engine.servoCrane.phase).toBe('EXTENDING');
      expect(engine.dropTargets.every((d) => d.isDown)).toBe(true);

      // Finish extending into READY
      stepMs(engine, 320);
      expect(engine.servoCrane.phase).toBe('READY');

      // Feed ball into claw capture radius
      Matter.Body.setPosition(ball, { x: engine.servoCrane.clawX, y: engine.servoCrane.clawY });
      Matter.Body.setVelocity(ball, { x: 0, y: 0 });
      engine.step(FIXED_DT_MS);
      expect(engine.servoCrane.phase).toBe('CHARGING');
      expect(engine.servoCrane.grabbedBallId).toBe(ball.id);

      // Finish charging -> SLINGING -> launch -> RETRACTING -> STOWED
      stepMs(engine, 640);
      expect(engine.servoCrane.phase).toBe('SLINGING');
      expect(state.spinnerCharge).toBe(50);
      expect(state.multiplier).toBe(2);
      expect(state.shopStore.getBalance() - startCredits).toBeGreaterThanOrEqual(75);
      expect(state.score - startScore).toBeGreaterThanOrEqual(2500);

      stepMs(engine, 280);
      expect(engine.servoCrane.phase).toBe('RETRACTING');
      expect(engine.servoCrane.grabbedBallId).toBeNull();
      expect(ball.velocity.x).toBeLessThan(-6);
      expect(ball.velocity.y).toBeLessThan(-6);

      stepMs(engine, 340);
      expect(engine.servoCrane.phase).toBe('STOWED');
      expect(engine.dropTargets.every((d) => !d.isDown)).toBe(true);
    });

    it('retracts cleanly and resets DIN breakers if 16s READY window expires', () => {
      const { engine } = createTable5();
      engine.debugTriggerServoCrane(false);
      // Park ball safely atop a closed flipper cradle so it does not drain while testing the 16s timeout
      for (let t = 0; t < 16_400; t += 100) {
        Matter.Body.setPosition(engine.balls[0].body, { x: 80, y: 500 });
        Matter.Body.setVelocity(engine.balls[0].body, { x: 0, y: 0 });
        stepMs(engine, 100);
      }
      expect(engine.servoCrane.phase).toBe('STOWED');
      expect(engine.dropTargets.every((d) => !d.isDown)).toBe(true);
    });
  });

  describe('Harder Sandworm (APT44) Boss Arena (Table 5 only)', () => {
    it('scales Table 5 HP from 22 while keeping Table 1 at 14', () => {
      const arena = createBossArena();
      arena.start(getBossArenaConfig('table5'), false, undefined, 0);
      expect(arena.maxHp).toBe(22);
      arena.start(getBossArenaConfig('table5'), false, undefined, 1);
      expect(arena.maxHp).toBe(30); // BALL_STAGE_BOSS_HP[1] (22) + configDelta (8)

      arena.start(getBossArenaConfig('table1'), false, undefined, 0);
      expect(arena.maxHp).toBe(14);
      arena.start(getBossArenaConfig('table1'), false, undefined, 1);
      expect(arena.maxHp).toBe(22);
    });

    it('requires 3 hits per Relay Pillar, stuns 1800ms, and caps Table 5 arena multiball at 2 balls', () => {
      const arena = createBossArena();
      arena.start(getBossArenaConfig('table5'), false, undefined, 0);
      stepMs(arena, 900); // finish ENTERING transition
      expect(arena.phase).toBe('ACTIVE');

      const pillar = arena.pillars[0];
      // Hit 1
      Matter.Body.setPosition(arena.ball, { x: pillar.x, y: pillar.y + 20 });
      Matter.Body.setVelocity(arena.ball, { x: 0, y: -12 });
      stepMs(arena, 40);
      expect(pillar.hits).toBe(1);
      expect(arena.extraBalls).toHaveLength(0);

      // Hit 2
      stepMs(arena, 260);
      Matter.Body.setPosition(arena.ball, { x: pillar.x, y: pillar.y + 20 });
      Matter.Body.setVelocity(arena.ball, { x: 0, y: -12 });
      stepMs(arena, 40);
      expect(pillar.hits).toBe(2);
      expect(arena.extraBalls).toHaveLength(0);

      // Hit 3 -> trip, stun 1800ms, spawn 1 extra ball (2 total)
      stepMs(arena, 260);
      Matter.Body.setPosition(arena.ball, { x: pillar.x, y: pillar.y + 20 });
      Matter.Body.setVelocity(arena.ball, { x: 0, y: -12 });
      stepMs(arena, 40);
      expect(pillar.hits).toBe(0);
      expect(arena.extraBalls).toHaveLength(1);
      expect(arena.boss.stunnedMs).toBeGreaterThan(1650);
      expect(arena.boss.stunnedMs).toBeLessThanOrEqual(1800);

      // Trip opposite pillar too -> still capped at 1 extra ball (2 total)
      const rightPillar = arena.pillars[1];
      for (let h = 0; h < 3; h++) {
        stepMs(arena, 260);
        Matter.Body.setPosition(arena.ball, { x: rightPillar.x, y: rightPillar.y + 20 });
        Matter.Body.setVelocity(arena.ball, { x: 0, y: -12 });
        stepMs(arena, 40);
      }
      expect(arena.extraBalls).toHaveLength(1);
    });

    it('makes Sandworm invulnerable while burrowing/tunneling and restores collision on eruption', () => {
      const arena = createBossArena();
      arena.start(getBossArenaConfig('table5'), false, undefined, 0);
      stepMs(arena, 900);

      arena.debugTriggerSteelShowcase('burrow');
      expect(arena.steelFoundry.burrowPhase).toBe('TUNNELING');
      expect(arena.bossBody.collisionFilter.mask).toBe(0);

      // Step through remaining tunnel duration -> EMERGING -> SURFACE (keeping ball aloft to avoid drain/timeout noise)
      Matter.Body.setPosition(arena.ball, { x: 180, y: 380 });
      Matter.Body.setVelocity(arena.ball, { x: 0, y: -2 });
      stepMs(arena, 450);
      expect(arena.steelFoundry.burrowPhase).toBe('EMERGING');
      expect(arena.bossBody.collisionFilter.mask).not.toBe(0);

      stepMs(arena, 420);
      expect(arena.steelFoundry.burrowPhase).toBe('SURFACE');
    });

    it('keeps Mag Surge active in Phase 2 with mid-surge polarity flip and 1800ms post-slam crit window', () => {
      const arena = createBossArena();
      arena.start(getBossArenaConfig('table5'), false, undefined, 0);
      stepMs(arena, 900);

      // Force Phase 2 Enraged with surge active
      arena.boss.enraged = true;
      arena.boss.guardActive = false;
      arena.steelFoundry.magSurgeSide = -1;
      arena.steelFoundry.magSurgeActiveMs = 1250;
      arena.steelFoundry.magSurgeFlipped = false;

      stepMs(arena, 100);
      expect(arena.steelFoundry.magSurgeFlipped).toBe(true);
      expect(arena.steelFoundry.magSurgeSide).toBe(1);

      // Verify post-slam exposedMs is 1800ms on Table 5
      arena.debugTriggerSteelShowcase('slam');
      expect(arena.boss.exposedMs).toBeLessThanOrEqual(1800);
      expect(arena.boss.exposedMs).toBeGreaterThan(1500);
    });
  });
});
