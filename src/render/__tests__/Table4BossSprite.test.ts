import { describe, expect, it } from 'vitest';
import {
  frameIndexToGrid,
  getTable4BossCellAnchor,
  getTable4BossMouthRimWorldPos,
  getTable4BossSourceRect,
  resolveTable4BossPose,
  TABLE4_BOSS_COLS,
  TABLE4_BOSS_DEFEATED_DURATION_MS,
  TABLE4_BOSS_DRAW_H,
  TABLE4_BOSS_DRAW_W,
  TABLE4_BOSS_HURT_FLASH_THRESHOLD_MS,
  TABLE4_BOSS_ROWS,
  TABLE4_BOSS_STATE_FRAME_MAP,
  type Table4BossAnimState,
  type Table4BossPoseInput,
} from '../Table4BossSprite';

function baseInput(overrides: Partial<Table4BossPoseInput> = {}): Table4BossPoseInput {
  return {
    phase: 'ACTIVE',
    phaseTimerMs: 0,
    simTimeMs: 0,
    guardActive: false,
    enraged: false,
    exposedMs: 0,
    stunnedMs: 0,
    flashMs: 0,
    recoilMs: 0,
    slamAttackTelegraphMs: 0,
    slamAttackSlamMs: 0,
    vineGrabPhase: 'IDLE',
    reducedMotion: false,
    ...overrides,
  };
}

describe('Table4BossBossSprite grid & dynamic slicing', () => {
  it('maps every boss state to a valid grid coordinate within [0..3, 0..1]', () => {
    const cases: Array<{ state: Table4BossAnimState; input: Table4BossPoseInput; expectedFrames: number[] }> = [
      { state: 'IDLE', input: baseInput({ simTimeMs: 0 }), expectedFrames: [0, 1] },
      { state: 'GUARD', input: baseInput({ guardActive: true }), expectedFrames: [6] },
      { state: 'TELEGRAPH', input: baseInput({ slamAttackTelegraphMs: 500 }), expectedFrames: [2] },
      { state: 'ATTACK', input: baseInput({ slamAttackSlamMs: 320 }), expectedFrames: [3] },
      { state: 'HURT', input: baseInput({ flashMs: 180 }), expectedFrames: [4] },
      { state: 'STUNNED', input: baseInput({ stunnedMs: 1500 }), expectedFrames: [5] },
      { state: 'DEFEATED', input: baseInput({ phase: 'VICTORY', phaseTimerMs: 400 }), expectedFrames: [7] },
    ];

    for (const { state, input, expectedFrames } of cases) {
      const pose = resolveTable4BossPose(input);
      expect(pose.state).toBe(state);
      expect(expectedFrames).toContain(pose.frameIndex);
      expect(pose.col).toBeGreaterThanOrEqual(0);
      expect(pose.col).toBeLessThan(TABLE4_BOSS_COLS);
      expect(pose.row).toBeGreaterThanOrEqual(0);
      expect(pose.row).toBeLessThan(TABLE4_BOSS_ROWS);
      expect(frameIndexToGrid(pose.frameIndex)).toEqual({ col: pose.col, row: pose.row });

      const [mapCol, mapRow] = TABLE4_BOSS_STATE_FRAME_MAP[state];
      expect(mapCol).toBeGreaterThanOrEqual(0);
      expect(mapCol).toBeLessThan(TABLE4_BOSS_COLS);
      expect(mapRow).toBeGreaterThanOrEqual(0);
      expect(mapRow).toBeLessThan(TABLE4_BOSS_ROWS);
    }
  });

  it('dynamically slices native 1344x756 and resized 672x378 sheets with zero overlap', () => {
    for (const [w, h] of [
      [1344, 756],
      [672, 378],
    ] as const) {
      const expectedW = w / 4;
      const expectedH = h / 2;
      const seen = new Set<string>();
      for (let r = 0; r < TABLE4_BOSS_ROWS; r++) {
        for (let c = 0; c < TABLE4_BOSS_COLS; c++) {
          const rect = getTable4BossSourceRect(c, r, w, h);
          expect(rect.sw).toBe(expectedW);
          expect(rect.sh).toBe(expectedH);
          expect(rect.sx).toBe(c * expectedW);
          expect(rect.sy).toBe(r * expectedH);
          expect(rect.sx + rect.sw).toBeLessThanOrEqual(w);
          expect(rect.sy + rect.sh).toBeLessThanOrEqual(h);
          const key = `${rect.sx},${rect.sy}`;
          expect(seen.has(key)).toBe(false);
          seen.add(key);
        }
      }
      expect(seen.size).toBe(8);
    }

    // Clamps out-of-range grid indices safely
    expect(getTable4BossSourceRect(-2, -1, 1344, 756)).toEqual({ sx: 0, sy: 0, sw: 336, sh: 378 });
    expect(getTable4BossSourceRect(10, 10, 1344, 756)).toEqual({ sx: 1008, sy: 378, sw: 336, sh: 378 });
  });

  it('keeps calibrated body anchors shifted slightly downward to offset hanging vine stem', () => {
    for (let i = 0; i < 8; i++) {
      const a = getTable4BossCellAnchor(i);
      expect(a.ax).toBeGreaterThanOrEqual(0.42);
      expect(a.ax).toBeLessThanOrEqual(0.55);
      expect(a.ay).toBeGreaterThanOrEqual(0.52);
      expect(a.ay).toBeLessThanOrEqual(0.60);
    }
  });
});

describe('resolveTable4BossPose animation state machine', () => {
  it('alternates IDLE frames 0 and 1 at 2.5 FPS (400ms/frame) with ±3px sinusoidal hover bob', () => {
    const seq = [0, 399, 400, 799, 800].map((t) => {
      const p = resolveTable4BossPose(baseInput({ simTimeMs: t }));
      expect(p.state).toBe('IDLE');
      return p.frameIndex;
    });
    expect(seq).toEqual([0, 0, 1, 1, 0]);

    const bobbing = resolveTable4BossPose(baseInput({ simTimeMs: 280 }));
    expect(Math.abs(bobbing.offsetY)).toBeGreaterThan(0);
    expect(Math.abs(bobbing.offsetY)).toBeLessThanOrEqual(3);

    const calm = resolveTable4BossPose(baseInput({ simTimeMs: 280, reducedMotion: true }));
    expect(calm.offsetY).toBe(0);
  });

  it('locks GUARD to frame 6 (2,1) when active and un-enraged, dropping to IDLE otherwise', () => {
    const guard = resolveTable4BossPose(baseInput({ guardActive: true }));
    expect(guard.state).toBe('GUARD');
    expect([guard.col, guard.row]).toEqual([2, 1]);

    expect(resolveTable4BossPose(baseInput({ guardActive: true, enraged: true })).state).toBe('IDLE');
    expect(resolveTable4BossPose(baseInput({ guardActive: true, exposedMs: 500 })).state).toBe('IDLE');
    expect(resolveTable4BossPose(baseInput({ guardActive: false })).state).toBe('IDLE');
  });

  it('uses TELEGRAPH frame 2 (2,0) with 1.0..1.06 scale pulse and mouth glow on Beam Sweep & Vine Lash windup', () => {
    const beamWindup = resolveTable4BossPose(
      baseInput({ simTimeMs: 120, slamAttackTelegraphMs: 600, guardActive: true }),
    );
    expect(beamWindup.state).toBe('TELEGRAPH');
    expect([beamWindup.col, beamWindup.row]).toEqual([2, 0]);
    expect(beamWindup.scale).toBeGreaterThanOrEqual(1.0);
    expect(beamWindup.scale).toBeLessThanOrEqual(1.06);
    expect(beamWindup.telegraphGlowAlpha).toBeGreaterThan(0);

    const vineWindup = resolveTable4BossPose(
      baseInput({ simTimeMs: 60, vineGrabPhase: 'TELEGRAPH', guardActive: true }),
    );
    expect(vineWindup.state).toBe('TELEGRAPH');
  });

  it('uses ATTACK frame 3 (3,0) on Beam Sweep slam and active Vine Grab, anchoring mouth rim left of boss center', () => {
    const beam = resolveTable4BossPose(baseInput({ slamAttackSlamMs: 360 }));
    expect(beam.state).toBe('ATTACK');
    expect([beam.col, beam.row]).toEqual([3, 0]);
    expect(beam.attackBeamAlpha).toBeGreaterThan(0);

    const rim = getTable4BossMouthRimWorldPos(180, 204, beam, TABLE4_BOSS_DRAW_W, TABLE4_BOSS_DRAW_H);
    expect(rim.x).toBeLessThan(180);
    expect(rim.y).toBeLessThan(204);

    const extending = resolveTable4BossPose(baseInput({ vineGrabPhase: 'EXTENDING' }));
    expect(extending.state).toBe('ATTACK');
    expect(extending.attackBeamAlpha).toBe(0);

    const holding = resolveTable4BossPose(baseInput({ vineGrabPhase: 'HOLDING' }));
    expect(holding.state).toBe('ATTACK');
  });

  it('enforces exact priority DEFEATED > STUNNED > HURT > ATTACK > TELEGRAPH > GUARD > IDLE', () => {
    // HURT triggers only when flashMs > 40 (top 180ms of 220ms flash)
    const hurt = resolveTable4BossPose(
      baseInput({
        simTimeMs: 25,
        flashMs: 220,
        slamAttackSlamMs: 300,
        slamAttackTelegraphMs: 400,
        guardActive: true,
      }),
    );
    expect(hurt.state).toBe('HURT');
    expect([hurt.col, hurt.row]).toEqual([0, 1]);
    expect(Math.abs(hurt.offsetX)).toBeGreaterThan(0);
    expect(Math.abs(hurt.offsetX)).toBeLessThanOrEqual(4);
    expect(hurt.hitFlashAlpha).toBeCloseTo(1, 3);

    const hurtReduced = resolveTable4BossPose(
      baseInput({ simTimeMs: 25, flashMs: 220, reducedMotion: true }),
    );
    expect(hurtReduced.offsetX).toBe(0);

    // At or below threshold (or blocked guard hit flashMs === 0), does NOT trigger HURT
    expect(
      resolveTable4BossPose(baseInput({ flashMs: TABLE4_BOSS_HURT_FLASH_THRESHOLD_MS, guardActive: true }))
        .state,
    ).toBe('GUARD');
    expect(resolveTable4BossPose(baseInput({ flashMs: 0, guardActive: true })).state).toBe('GUARD');

    // STUNNED overrides HURT
    const stunned = resolveTable4BossPose(
      baseInput({ stunnedMs: 1200, flashMs: 220, slamAttackSlamMs: 300 }),
    );
    expect(stunned.state).toBe('STUNNED');
    expect([stunned.col, stunned.row]).toEqual([1, 1]);

    // DEFEATED overrides STUNNED + HURT + everything else, dropping +12px & fading over 800ms
    const d0 = resolveTable4BossPose(
      baseInput({ phase: 'VICTORY', phaseTimerMs: 0, stunnedMs: 1000, flashMs: 800 }),
    );
    const dMid = resolveTable4BossPose(
      baseInput({ phase: 'VICTORY', phaseTimerMs: TABLE4_BOSS_DEFEATED_DURATION_MS / 2 }),
    );
    const dEnd = resolveTable4BossPose(
      baseInput({ phase: 'VICTORY', phaseTimerMs: TABLE4_BOSS_DEFEATED_DURATION_MS }),
    );
    const dLate = resolveTable4BossPose(baseInput({ phase: 'VICTORY', phaseTimerMs: 1200 }));

    expect(d0.state).toBe('DEFEATED');
    expect([d0.col, d0.row]).toEqual([3, 1]);
    expect(d0.offsetY).toBeCloseTo(0, 3);
    expect(d0.alpha).toBeCloseTo(1, 3);

    expect(dMid.offsetY).toBeGreaterThan(0);
    expect(dMid.offsetY).toBeLessThan(12);
    expect(dMid.alpha).toBeLessThan(1);
    expect(dMid.alpha).toBeGreaterThan(0.25);

    expect(dEnd.offsetY).toBeCloseTo(12, 3);
    expect(dEnd.alpha).toBeCloseTo(0.25, 3);
    expect(dLate.offsetY).toBeCloseTo(12, 3);
    expect(dLate.alpha).toBeCloseTo(0.25, 3);
  });
});
