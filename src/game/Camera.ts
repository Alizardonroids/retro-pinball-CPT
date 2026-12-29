import {
  LOWER_THIRD_PIN_Y,
  MAX_CAMERA_Y,
  PLAYFIELD_VIEW_HEIGHT,
} from '../config/constants';
import type { Vec2 } from './types';

export interface CameraTarget {
  readonly position: Vec2;
  readonly velocity: Vec2;
  readonly isMultiball?: boolean;
}

export interface CameraBallCandidate {
  readonly id: number;
  readonly position: Vec2;
  readonly velocity: Vec2;
  readonly isHeld?: boolean;
}

export const MULTIBALL_CAMERA_HYSTERESIS_PX = 16;

export function selectLowestBallCameraTarget(
  balls: readonly CameraBallCandidate[],
  previousFocusId: number | null,
): { target: CameraTarget; focusId: number | null } {
  if (balls.length === 0) {
    return {
      target: {
        position: { x: 180, y: LOWER_THIRD_PIN_Y },
        velocity: { x: 0, y: 0 },
        isMultiball: false,
      },
      focusId: null,
    };
  }
  if (balls.length === 1) {
    const only = balls[0];
    return {
      target: { position: only.position, velocity: only.velocity, isMultiball: false },
      focusId: only.id,
    };
  }

  const live = balls.filter((b) => !b.isHeld);
  const pool = live.length > 0 ? live : balls;

  let lowest = pool[0];
  for (let i = 1; i < pool.length; i++) {
    if (pool[i].position.y > lowest.position.y) {
      lowest = pool[i];
    }
  }

  let current =
    previousFocusId !== null
      ? pool.find((b) => b.id === previousFocusId) ?? null
      : null;

  if (
    !current ||
    lowest.position.y > current.position.y + MULTIBALL_CAMERA_HYSTERESIS_PX ||
    (lowest.position.y > current.position.y &&
      lowest.velocity.y > 1.5 &&
      current.velocity.y <= 0)
  ) {
    current = lowest;
  }

  return {
    target: { position: current.position, velocity: current.velocity, isMultiball: true },
    focusId: current.id,
  };
}

export class Camera {
  cameraY: number = MAX_CAMERA_Y;
  shakeX = 0;
  shakeY = 0;

  private shakeMagnitude = 0;
  private shakeTimerMs = 0;
  private shakeDurationMs = 90;

  reset(): void {
    this.cameraY = MAX_CAMERA_Y;
    this.shakeX = 0;
    this.shakeY = 0;
    this.shakeMagnitude = 0;
    this.shakeTimerMs = 0;
  }

  triggerShake(magnitudePx: number, durationMs = 90): void {
    const clamped = Math.max(1, Math.min(2, Math.round(magnitudePx)));
    this.shakeMagnitude = Math.max(this.shakeMagnitude, clamped);
    this.shakeDurationMs = Math.max(durationMs, 40);
    this.shakeTimerMs = Math.max(this.shakeTimerMs, durationMs);
  }

  update(
    ballPos: Vec2,
    ballVel: Vec2,
    inPlungerLane: boolean,
    dtMs: number,
    cameraLerp: number,
    isMultiball = false,
  ): void {
    const rawLookAhead = ballVel.y * 5;
    const lookAhead = isMultiball ? Math.max(0, rawLookAhead) : rawLookAhead;
    const rawTarget = ballPos.y + lookAhead - PLAYFIELD_VIEW_HEIGHT * 0.45;
    const shouldPinBottom = inPlungerLane || ballPos.y > LOWER_THIRD_PIN_Y;

    const targetY = shouldPinBottom
      ? MAX_CAMERA_Y
      : Math.max(0, Math.min(MAX_CAMERA_Y, rawTarget));

    // Frame-rate independent equivalent of cameraY += (targetY - cameraY) * cameraLerp at 60Hz
    const frames = Math.max(0.1, dtMs / (1000 / 60));
    const effectiveLerp = 1 - Math.pow(1 - Math.max(0.01, Math.min(0.95, cameraLerp)), frames);
    this.cameraY += (targetY - this.cameraY) * effectiveLerp;

    // Update tactile 1-2px screen shake
    if (this.shakeTimerMs > 0) {
      this.shakeTimerMs = Math.max(0, this.shakeTimerMs - dtMs);
      const decay = this.shakeTimerMs / this.shakeDurationMs;
      const amp = Math.max(1, Math.round(this.shakeMagnitude * decay));
      this.shakeX = Math.round((Math.random() * 2 - 1) * amp);
      this.shakeY = Math.round((Math.random() * 2 - 1) * amp);
      if (this.shakeTimerMs === 0) {
        this.shakeMagnitude = 0;
        this.shakeX = 0;
        this.shakeY = 0;
      }
    }
  }
}
