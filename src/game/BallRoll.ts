import { BALL_CONFIG } from '../config/constants';

export interface BallRollOrientation {
  /** Unit vector pointing to the center of the topColor hemisphere (+X right, +Y down, +Z toward viewer). */
  px: number;
  py: number;
  pz: number;
  /** Unit vector pointing to the front equatorial latch button (orthogonal to pole). */
  bx: number;
  by: number;
  bz: number;
}

export const BALL_ROLL_SPEED_SCALE = 0.85;
export const BALL_ROLL_MAX_STEP_DIST = 40;
export const BALL_ROLL_MIN_PHYSICS_DIST = 0.06;
export const BALL_ROLL_MIN_PHYSICS_SPEED = 0.18;
export const BALL_ROLL_MIN_KINEMATIC_DIST = 0.02;

export function createBallRoll(): BallRollOrientation {
  return { px: 0, py: -1, pz: 0, bx: 0, by: 0, bz: 1 };
}

export function resetBallRoll(roll: BallRollOrientation): void {
  roll.px = 0;
  roll.py = -1;
  roll.pz = 0;
  roll.bx = 0;
  roll.by = 0;
  roll.bz = 1;
}

export function copyBallRoll(target: BallRollOrientation, source: BallRollOrientation): void {
  target.px = source.px;
  target.py = source.py;
  target.pz = source.pz;
  target.bx = source.bx;
  target.by = source.by;
  target.bz = source.bz;
}

/**
 * Advances true 3D no-slip sphere rolling from a 2D displacement (dx, dy).
 * - Rotates P and B in the (u, +Z) plane where u = (dx, dy) / dist by theta = (dist / radius) * 0.85.
 * - Preserves zero Z-axis spin and smooth C-infinity reversal on bounces.
 * - Pass `speed` for Matter.js physics bodies to suppress resting/cradle micro-jitter;
 *   omit `speed` for kinematic spline rides (ramps/tunnels/roulettes).
 */
export function stepBallRoll(
  roll: BallRollOrientation,
  dx: number,
  dy: number,
  radius: number = BALL_CONFIG.radius,
  speed?: number,
): void {
  const dist = Math.hypot(dx, dy);
  if (!Number.isFinite(dist) || dist >= BALL_ROLL_MAX_STEP_DIST) return;
  if (speed !== undefined) {
    if (dist <= BALL_ROLL_MIN_PHYSICS_DIST || speed <= BALL_ROLL_MIN_PHYSICS_SPEED) return;
  } else {
    if (dist <= BALL_ROLL_MIN_KINEMATIC_DIST) return;
  }

  const ux = dx / dist;
  const uy = dy / dist;
  const theta = (dist / radius) * BALL_ROLL_SPEED_SCALE;
  const c = Math.cos(theta);
  const s = Math.sin(theta);

  // Rotate Pole P in (u, +Z) plane while keeping perpendicular component w = (-uy, ux, 0) unchanged
  const pu = roll.px * ux + roll.py * uy;
  const pw = -roll.px * uy + roll.py * ux;
  const pz = roll.pz;
  const nextPu = pu * c + pz * s;
  const nextPz = -pu * s + pz * c;
  let px = nextPu * ux - pw * uy;
  let py = nextPu * uy + pw * ux;
  let npz = nextPz;

  // Rotate Button B by the exact same 3D rotation
  const bu = roll.bx * ux + roll.by * uy;
  const bw = -roll.bx * uy + roll.by * ux;
  const bz = roll.bz;
  const nextBu = bu * c + bz * s;
  const nextBz = -bu * s + bz * c;
  let bx = nextBu * ux - bw * uy;
  let by = nextBu * uy + bw * ux;
  let nbz = nextBz;

  // Gram-Schmidt orthonormalization prevents long-run floating-point drift
  const pLen = Math.hypot(px, py, npz) || 1;
  px /= pLen;
  py /= pLen;
  npz /= pLen;

  const dot = bx * px + by * py + nbz * npz;
  bx -= dot * px;
  by -= dot * py;
  nbz -= dot * npz;
  const bLen = Math.hypot(bx, by, nbz) || 1;

  roll.px = px;
  roll.py = py;
  roll.pz = npz;
  roll.bx = bx / bLen;
  roll.by = by / bLen;
  roll.bz = nbz / bLen;
}

/**
 * Builds a 3D orientation from decorative (rollAngle, rollPhase) values so
 * non-gameplay showcases (TitleAttractRenderer, TutorialSnapshotRenderer) remain compatible.
 */
export function createBallRollFromLegacyAngles(
  rollAngle: number,
  rollPhase: number,
): BallRollOrientation {
  const cp = Math.cos(rollPhase);
  const sp = Math.sin(rollPhase);
  const ca = Math.cos(rollAngle);
  const sa = Math.sin(rollAngle);
  return {
    px: cp * sa,
    py: -cp * ca,
    pz: sp,
    bx: -sp * sa,
    by: sp * ca,
    bz: cp,
  };
}
