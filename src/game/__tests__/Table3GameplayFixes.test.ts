import Matter from 'matter-js';
import { describe, expect, it, vi } from 'vitest';
import type { RetroAudio } from '../../audio/RetroAudio';
import { Camera } from '../Camera';
import { GameState } from '../GameState';
import { Table3Engine } from '../tables/Table3Engine';

function createAudioMock(): RetroAudio {
  return new Proxy(
    {},
    {
      get: () => vi.fn(),
    },
  ) as unknown as RetroAudio;
}

function createTable3() {
  const state = new GameState();
  state.setActiveTable('table3');
  const engine = new Table3Engine(state, createAudioMock(), new Camera());
  state.phase = 'PLAYING';
  return { state, engine };
}

function stepMs(engine: Table3Engine, totalMs: number, stepSizeMs = 1000 / 120): void {
  const steps = Math.max(1, Math.round(totalMs / stepSizeMs));
  for (let i = 0; i < steps; i++) {
    engine.step(stepSizeMs);
  }
}

describe('Table3 gameplay fixes', () => {
  describe('Daemon cove anti-stuck protection', () => {
    it('aligns sweepACoveGuard flush from (280,376) to (292,460)', () => {
      const { engine } = createTable3();
      const guard = Matter.Composite.allBodies(engine.world).find(
        (b) => b.label === 'sweepA-cove-guard',
      );
      expect(guard).toBeDefined();
      const expectedAngle = Math.atan2(460 - 376, 292 - 280);
      expect(guard!.angle).toBeCloseTo(expectedAngle, 3);
      expect(guard!.position.x).toBeCloseTo(286, 1);
      expect(guard!.position.y).toBeCloseTo(418, 1);
      expect(guard!.bounds.min.y).toBeLessThanOrEqual(379);
      expect(guard!.bounds.max.y).toBeGreaterThanOrEqual(457);
    });

    it('ejects a ball trapped inside the cove left of the guard and clear of Daemon on SWEEPB transition', () => {
      const { engine } = createTable3();
      Matter.Body.setPosition(engine.ball, { x: 294, y: 418 });
      Matter.Body.setVelocity(engine.ball, { x: 0, y: 0 });

      engine.debugStartSweepB();

      const afterPos = engine.ball.position;
      const distToDaemon = Math.hypot(
        afterPos.x - engine.sweepACove.sweepB.x,
        afterPos.y - engine.sweepACove.sweepB.y,
      );
      expect(afterPos.x).toBeLessThan(276);
      expect(distToDaemon).toBeGreaterThanOrEqual(26);

      stepMs(engine, 500);
      expect(engine.ball.position.x).toBeLessThan(278);
    });

    it('immediately ejects any ball placed inside the cove during SWEEPB and SWEEPC', () => {
      const { engine } = createTable3();

      engine.debugStartSweepB();
      Matter.Body.setPosition(engine.ball, { x: 296, y: 418 });
      Matter.Body.setVelocity(engine.ball, { x: 0, y: 0 });
      stepMs(engine, 16);
      expect(engine.ball.position.x).toBeLessThan(276);

      // Force SWEEPC transition and verify continuous escape fail-safe
      engine.sweepACove.phase = 'SWEEPC';
      engine.sweepACove.sweepC.active = true;
      Matter.Body.setPosition(engine.ball, { x: 296, y: 422 });
      Matter.Body.setVelocity(engine.ball, { x: 0, y: 0 });
      stepMs(engine, 16);
      expect(engine.ball.position.x).toBeLessThan(276);
    });

    it('ejects a stalled ball dwelling inside the cove during SWEEPA', () => {
      const { engine } = createTable3();
      for (const dt of engine.dropTargets) {
        dt.isDown = true;
        dt.body.collisionFilter.mask = 0;
        dt.pocketCooldownMs = 1500;
      }
      engine.sweepACove.phase = 'SWEEPA';

      // Simulate a ball wedged at low speed inside the cove for > 450ms
      let ejected = false;
      for (let i = 0; i < 80; i++) {
        if (!ejected) {
          Matter.Body.setPosition(engine.ball, { x: 295, y: 418 });
          Matter.Body.setVelocity(engine.ball, { x: 0, y: 0 });
        }
        engine.step(1000 / 120);
        if (engine.ball.position.x < 276 && engine.ball.velocity.x < -5) {
          ejected = true;
          break;
        }
      }

      expect(engine.orbitNodeTraps.length).toBe(0);
      expect(ejected).toBe(true);
      expect(engine.ball.position.x).toBeLessThan(276);
    });
  });

  describe('Imager rail (surgeRamp) upward launch vs skyway downward exit', () => {
    it('launches upward off the Imager rail around the top dome without spinning the left spinner', () => {
      const { engine } = createTable3();
      engine.rampRide = {
        active: true,
        type: 'surge',
        progress: 0.95,
        ballIndex: 0,
      };

      let exited = false;
      let exitVy = 0;
      let minY = 999;
      for (let i = 0; i < 240; i++) {
        engine.step(1000 / 120);
        if (!exited && !engine.rampRide.active) {
          exited = true;
          exitVy = engine.ball.velocity.y;
        }
        if (exited) {
          minY = Math.min(minY, engine.ball.position.y);
          expect(engine.rampRide.type === 'skyway' && engine.rampRide.active).toBe(false);
        }
      }

      expect(exited).toBe(true);
      expect(exitVy).toBeLessThan(-10);
      expect(minY).toBeLessThan(60);
      expect(engine.spinnerAccumulatedHalfTurns).toBe(0);
    });

    it('keeps skyway ramp exiting downward onto the spinner side', () => {
      const { engine } = createTable3();
      engine.rampRide = {
        active: true,
        type: 'skyway',
        progress: 0.95,
        ballIndex: 0,
      };

      let exited = false;
      let exitVy = 0;
      for (let i = 0; i < 120; i++) {
        engine.step(1000 / 120);
        if (!engine.rampRide.active) {
          exited = true;
          exitVy = engine.ball.velocity.y;
          break;
        }
      }

      expect(exited).toBe(true);
      expect(exitVy).toBeGreaterThan(5);
    });
  });

  describe('Upper rollover projection & plunger calibration', () => {
    const cases: Array<{ power: number; laneIndex: number; label: string }> = [
      { power: 0.65, laneIndex: 3, label: 'HA' },
      { power: 0.76, laneIndex: 2, label: 'NA' },
      { power: 0.86, laneIndex: 1, label: 'CL' },
      { power: 0.96, laneIndex: 0, label: 'ML' },
    ];

    for (const tc of cases) {
      it(`projects and lights ${tc.label} (lane ${tc.laneIndex}) at pull=${tc.power}`, () => {
        const { engine } = createTable3();
        engine.spawnBallInPlunger();
        engine.setPlungerPull(tc.power, true);
        stepMs(engine, 150);

        const effectivePull = engine.getEffectivePlungerPull();
        expect(engine.getVoltLaneForPower(effectivePull)).toBe(tc.laneIndex);

        engine.releasePlunger();
        expect(engine.capacitorLaunchArmed).toBe(true);
        expect(engine.capacitorLaunch.targetLane).toBe(tc.laneIndex);

        let sawSkyway = false;
        let sawCapacitorLaunch = false;
        let capTargetLane = -1;
        for (let i = 0; i < 420; i++) {
          engine.step(1000 / 120);
          if (engine.rampRide.active && engine.rampRide.type === 'skyway') {
            sawSkyway = true;
          }
          if (engine.capacitorLaunch.active) {
            sawCapacitorLaunch = true;
            capTargetLane = engine.capacitorLaunch.targetLane;
          }
          if (engine.topLanes[tc.laneIndex].lit && !engine.capacitorLaunch.active) {
            break;
          }
        }

        expect(sawSkyway).toBe(false);
        expect(sawCapacitorLaunch).toBe(true);
        expect(capTargetLane).toBe(tc.laneIndex);
        expect(engine.topLanes[tc.laneIndex].lit).toBe(true);
      });
    }

    it('keeps a light pull (0.35) inside the plunger lane for Rescue Boost', () => {
      const { engine } = createTable3();
      engine.spawnBallInPlunger();
      engine.setPlungerPull(0.35, true);
      stepMs(engine, 150);
      engine.releasePlunger();

      let leftLane = false;
      for (let i = 0; i < 240; i++) {
        engine.step(1000 / 120);
        if (!engine.isBallInPlungerLane()) {
          leftLane = true;
        }
      }

      expect(leftLane).toBe(false);
      expect(engine.capacitorLaunch.active).toBe(false);
    });
  });
});
