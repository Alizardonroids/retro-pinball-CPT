import { describe, expect, it } from 'vitest';
import {
  BALL_ROLL_MAX_STEP_DIST,
  BALL_ROLL_MIN_KINEMATIC_DIST,
  BALL_ROLL_MIN_PHYSICS_DIST,
  BALL_ROLL_MIN_PHYSICS_SPEED,
  copyBallRoll,
  createBallRoll,
  createBallRollFromLegacyAngles,
  resetBallRoll,
  stepBallRoll,
} from '../BallRoll';

function expectOrthonormal(r: { px: number; py: number; pz: number; bx: number; by: number; bz: number }): void {
  const pLen = Math.hypot(r.px, r.py, r.pz);
  const bLen = Math.hypot(r.bx, r.by, r.bz);
  const dot = r.px * r.bx + r.py * r.by + r.pz * r.bz;
  expect(pLen).toBeCloseTo(1, 6);
  expect(bLen).toBeCloseTo(1, 6);
  expect(Math.abs(dot)).toBeLessThan(1e-6);
}

describe('BallRoll 3D no-slip kinematics', () => {
  it('initializes and resets to upright front-facing pose', () => {
    const roll = createBallRoll();
    expect(roll).toEqual({ px: 0, py: -1, pz: 0, bx: 0, by: 0, bz: 1 });

    stepBallRoll(roll, 3, 4);
    expect(roll.bz).not.toBe(1);

    resetBallRoll(roll);
    expect(roll).toEqual({ px: 0, py: -1, pz: 0, bx: 0, by: 0, bz: 1 });
  });

  it('rolls straight down (+Y) bringing top hemisphere forward and button down', () => {
    const roll = createBallRoll();
    stepBallRoll(roll, 0, 4);
    expect(roll.bx).toBeCloseTo(0, 9);
    expect(roll.by).toBeGreaterThan(0);
    expect(roll.px).toBeCloseTo(0, 9);
    expect(roll.pz).toBeGreaterThan(0);
    expectOrthonormal(roll);
  });

  it('rolls straight up (-Y) like a plunger launch moving button up and top hemisphere back', () => {
    const roll = createBallRoll();
    stepBallRoll(roll, 0, -4);
    expect(roll.bx).toBeCloseTo(0, 9);
    expect(roll.by).toBeLessThan(0);
    expect(roll.px).toBeCloseTo(0, 9);
    expect(roll.pz).toBeLessThan(0);
    expectOrthonormal(roll);
  });

  it('rolls straight right (+X) and left (-X) keeping pole vertical with zero Z-spin', () => {
    const right = createBallRoll();
    stepBallRoll(right, 4, 0);
    expect(right.px).toBeCloseTo(0, 9);
    expect(right.py).toBeCloseTo(-1, 9);
    expect(right.pz).toBeCloseTo(0, 9);
    expect(right.bx).toBeGreaterThan(0);
    expect(right.by).toBeCloseTo(0, 9);
    expectOrthonormal(right);

    const left = createBallRoll();
    stepBallRoll(left, -4, 0);
    expect(left.px).toBeCloseTo(0, 9);
    expect(left.py).toBeCloseTo(-1, 9);
    expect(left.pz).toBeCloseTo(0, 9);
    expect(left.bx).toBeLessThan(0);
    expect(left.by).toBeCloseTo(0, 9);
    expectOrthonormal(left);
  });

  it('rolls diagonally strictly parallel to travel vector with zero 90-degree offset', () => {
    const roll = createBallRoll();
    stepBallRoll(roll, 3, 4);
    const cross = Math.abs(roll.bx * 4 - roll.by * 3);
    expect(cross).toBeLessThan(1e-9);
    expect(roll.bx * 3 + roll.by * 4).toBeGreaterThan(0);
    expectOrthonormal(roll);
  });

  it('reverses smoothly on exact 180-degree bounce back', () => {
    const roll = createBallRoll();
    stepBallRoll(roll, 3, -2);
    stepBallRoll(roll, -3, 2);
    expect(roll.px).toBeCloseTo(0, 9);
    expect(roll.py).toBeCloseTo(-1, 9);
    expect(roll.pz).toBeCloseTo(0, 9);
    expect(roll.bx).toBeCloseTo(0, 9);
    expect(roll.by).toBeCloseTo(0, 9);
    expect(roll.bz).toBeCloseTo(1, 9);
  });

  it('enforces resting-jitter deadzones, kinematic threshold, and teleport guard', () => {
    const roll = createBallRoll();

    // Physics deadzone: dist <= minDist
    stepBallRoll(roll, BALL_ROLL_MIN_PHYSICS_DIST, 0, 8, 5);
    expect(roll).toEqual(createBallRoll());

    // Physics deadzone: speed <= minSpeed
    stepBallRoll(roll, 1, 0, 8, BALL_ROLL_MIN_PHYSICS_SPEED);
    expect(roll).toEqual(createBallRoll());

    // Teleport guard
    stepBallRoll(roll, BALL_ROLL_MAX_STEP_DIST, 0);
    expect(roll).toEqual(createBallRoll());
    stepBallRoll(roll, BALL_ROLL_MAX_STEP_DIST + 10, 0, 8, 10);
    expect(roll).toEqual(createBallRoll());

    // Kinematic deadzone: dist <= 0.02 ignored, dist = 0.04 moves
    stepBallRoll(roll, BALL_ROLL_MIN_KINEMATIC_DIST, 0);
    expect(roll).toEqual(createBallRoll());
    stepBallRoll(roll, 0.04, 0);
    expect(roll.bx).toBeGreaterThan(0);
    expectOrthonormal(roll);

    // Physics valid step moves
    resetBallRoll(roll);
    stepBallRoll(roll, 0.2, 0, 8, 1.0);
    expect(roll.bx).toBeGreaterThan(0);
  });

  it('copies orientation values independently without aliasing', () => {
    const src = createBallRoll();
    stepBallRoll(src, 2, 5);
    const dst = createBallRoll();
    copyBallRoll(dst, src);
    expect(dst).toEqual(src);

    stepBallRoll(src, -3, 1);
    expect(dst.bx).not.toBe(src.bx);
  });

  it('converts legacy (rollAngle, rollPhase) angles to orthonormal frames', () => {
    const upright = createBallRollFromLegacyAngles(0, 0);
    expect(upright.px).toBeCloseTo(0, 9);
    expect(upright.py).toBeCloseTo(-1, 9);
    expect(upright.pz).toBeCloseTo(0, 9);
    expect(upright.bx).toBeCloseTo(0, 9);
    expect(upright.by).toBeCloseTo(0, 9);
    expect(upright.bz).toBeCloseTo(1, 9);

    for (const ang of [-1.2, -0.3, 0, 0.7, 2.4]) {
      for (const ph of [-2.1, -0.5, 0, 0.8, 1.57, 3.14]) {
        expectOrthonormal(createBallRollFromLegacyAngles(ang, ph));
      }
    }
  });

  it('stays orthonormal over 100,000 pseudo-random steps', () => {
    const roll = createBallRoll();
    let seed = 0x12345678;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return (seed / 0xffffffff) * 2 - 1;
    };
    for (let i = 0; i < 100_000; i++) {
      stepBallRoll(roll, rand() * 8, rand() * 8);
    }
    expectOrthonormal(roll);
  });
});
