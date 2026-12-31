import { describe, expect, it, vi } from 'vitest';
import {
  ArenaDataMoteField,
  frameIndexToGrid,
  getTable3BossCellAnchor,
  getTable3BossSourceRect,
  resolveTable3BossPose,
  TABLE3_BOSS_COLS,
  TABLE3_BOSS_DEFEATED_DURATION_MS,
  TABLE3_BOSS_HURT_FLASH_THRESHOLD_MS,
  TABLE3_BOSS_ROWS,
  TABLE3_BOSS_STATE_FRAME_MAP,
  type Table3BossAnimState,
  type Table3BossPoseInput,
} from '../Table3BossSprite';

function baseInput(overrides: Partial<Table3BossPoseInput> = {}): Table3BossPoseInput {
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
    recoilX: 0,
    recoilY: 0,
    slamAttackTelegraphMs: 0,
    slamAttackSlamMs: 0,
    bossOverloadMs: 0,
    reducedMotion: false,
    ...overrides,
  };
}

function mockCanvasCtx(): CanvasRenderingContext2D {
  return {
    save: vi.fn(),
    restore: vi.fn(),
    beginPath: vi.fn(),
    arc: vi.fn(),
    fill: vi.fn(),
    globalAlpha: 1,
    fillStyle: '',
  } as unknown as CanvasRenderingContext2D;
}

describe('Table3BossSprite grid, slicing & anchors', () => {
  it('maps every boss state to a valid grid coordinate within [0..3, 0..1]', () => {
    const cases: Array<{ state: Table3BossAnimState; input: Table3BossPoseInput; expectedFrames: number[] }> = [
      { state: 'IDLE', input: baseInput({ simTimeMs: 0 }), expectedFrames: [0, 1] },
      { state: 'GUARD', input: baseInput({ guardActive: true }), expectedFrames: [6] },
      { state: 'TELEGRAPH', input: baseInput({ slamAttackTelegraphMs: 500 }), expectedFrames: [2] },
      { state: 'ATTACK', input: baseInput({ slamAttackSlamMs: 320 }), expectedFrames: [3] },
      { state: 'HURT', input: baseInput({ flashMs: 180 }), expectedFrames: [4] },
      { state: 'STUNNED', input: baseInput({ stunnedMs: 1500 }), expectedFrames: [5] },
      { state: 'DEFEATED', input: baseInput({ phase: 'VICTORY', phaseTimerMs: 400 }), expectedFrames: [7] },
    ];

    for (const { state, input, expectedFrames } of cases) {
      const pose = resolveTable3BossPose(input);
      expect(pose.state).toBe(state);
      expect(expectedFrames).toContain(pose.frameIndex);
      expect(pose.col).toBeGreaterThanOrEqual(0);
      expect(pose.col).toBeLessThan(TABLE3_BOSS_COLS);
      expect(pose.row).toBeGreaterThanOrEqual(0);
      expect(pose.row).toBeLessThan(TABLE3_BOSS_ROWS);
      expect(frameIndexToGrid(pose.frameIndex)).toEqual({ col: pose.col, row: pose.row });

      const [mapCol, mapRow] = TABLE3_BOSS_STATE_FRAME_MAP[state];
      expect(mapCol).toBeGreaterThanOrEqual(0);
      expect(mapCol).toBeLessThan(TABLE3_BOSS_COLS);
      expect(mapRow).toBeGreaterThanOrEqual(0);
      expect(mapRow).toBeLessThan(TABLE3_BOSS_ROWS);
    }
  });

  it('dynamically slices multiple resolutions with zero overlap and safe clamping', () => {
    for (const [w, h] of [
      [1408, 768],
      [1344, 756],
      [672, 378],
      [1024, 512],
    ] as const) {
      const expectedW = w / 4;
      const expectedH = h / 2;
      const seen = new Set<string>();
      for (let r = 0; r < TABLE3_BOSS_ROWS; r++) {
        for (let c = 0; c < TABLE3_BOSS_COLS; c++) {
          const rect = getTable3BossSourceRect(c, r, w, h);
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

    expect(getTable3BossSourceRect(-3, -2, 1024, 512)).toEqual({ sx: 0, sy: 0, sw: 256, sh: 256 });
    expect(getTable3BossSourceRect(12, 9, 1024, 512)).toEqual({ sx: 768, sy: 256, sw: 256, sh: 256 });
  });

  it('keeps all calibrated cell anchors strictly inside [0.35..0.65]', () => {
    for (let i = 0; i < TABLE3_BOSS_COLS * TABLE3_BOSS_ROWS; i++) {
      const a = getTable3BossCellAnchor(i);
      expect(a.ax).toBeGreaterThanOrEqual(0.35);
      expect(a.ax).toBeLessThanOrEqual(0.65);
      expect(a.ay).toBeGreaterThanOrEqual(0.35);
      expect(a.ay).toBeLessThanOrEqual(0.65);
    }
  });
});

describe('resolveTable3BossPose animation state machine', () => {
  it('alternates IDLE frames 0 and 1 at 2.5 FPS (400ms/frame) with ±2.5px bob', () => {
    const seq = [0, 399, 400, 799, 800].map((t) => {
      const p = resolveTable3BossPose(baseInput({ simTimeMs: t }));
      expect(p.state).toBe('IDLE');
      return p.frameIndex;
    });
    expect(seq).toEqual([0, 0, 1, 1, 0]);

    const bobbing = resolveTable3BossPose(baseInput({ simTimeMs: 280 }));
    expect(Math.abs(bobbing.offsetY)).toBeGreaterThan(0);
    expect(Math.abs(bobbing.offsetY)).toBeLessThanOrEqual(2.5);

    const calm = resolveTable3BossPose(baseInput({ simTimeMs: 280, reducedMotion: true }));
    expect(calm.offsetY).toBe(0);
  });

  it('triggers ATTACK on slam burst (>240ms) or bossOverloadMs (>200ms)', () => {
    expect(resolveTable3BossPose(baseInput({ slamAttackSlamMs: 240, bossOverloadMs: 200 })).state).toBe('IDLE');

    const slam = resolveTable3BossPose(baseInput({ slamAttackSlamMs: 360 }));
    expect(slam.state).toBe('ATTACK');
    expect([slam.col, slam.row]).toEqual([3, 0]);
    expect(slam.emitterBurstAlpha).toBeGreaterThan(0.5);

    const overload = resolveTable3BossPose(baseInput({ bossOverloadMs: 420 }));
    expect(overload.state).toBe('ATTACK');
    expect([overload.col, overload.row]).toEqual([3, 0]);
    expect(overload.emitterBurstAlpha).toBeCloseTo(1, 3);
  });

  it('locks GUARD to frame 6 (2,1) only while active, un-enraged, and not exposed', () => {
    const guard = resolveTable3BossPose(baseInput({ guardActive: true }));
    expect(guard.state).toBe('GUARD');
    expect([guard.col, guard.row]).toEqual([2, 1]);

    expect(resolveTable3BossPose(baseInput({ guardActive: true, enraged: true })).state).toBe('IDLE');
    expect(resolveTable3BossPose(baseInput({ guardActive: true, exposedMs: 300 })).state).toBe('IDLE');
    expect(resolveTable3BossPose(baseInput({ guardActive: false })).state).toBe('IDLE');
  });

  it('uses TELEGRAPH frame 2 (2,0) with 1.0..1.06 scale pulse and charge glow', () => {
    const tele = resolveTable3BossPose(
      baseInput({ simTimeMs: 120, slamAttackTelegraphMs: 500, guardActive: true }),
    );
    expect(tele.state).toBe('TELEGRAPH');
    expect([tele.col, tele.row]).toEqual([2, 0]);
    expect(tele.scale).toBeGreaterThanOrEqual(1.0);
    expect(tele.scale).toBeLessThanOrEqual(1.06);
    expect(tele.telegraphGlowAlpha).toBeGreaterThan(0);
  });

  it('enforces priority DEFEATED > STUNNED > HURT > ATTACK > TELEGRAPH > GUARD > IDLE and reducedMotion', () => {
    const hurt = resolveTable3BossPose(
      baseInput({
        simTimeMs: 25,
        flashMs: 220,
        slamAttackSlamMs: 360,
        bossOverloadMs: 400,
        slamAttackTelegraphMs: 400,
        guardActive: true,
      }),
    );
    expect(hurt.state).toBe('HURT');
    expect([hurt.col, hurt.row]).toEqual([0, 1]);
    expect(Math.abs(hurt.offsetX)).toBeGreaterThan(0);
    expect(Math.abs(hurt.offsetX)).toBeLessThanOrEqual(4);
    expect(hurt.hitFlashAlpha).toBeCloseTo(1, 3);

    const hurtReduced = resolveTable3BossPose(
      baseInput({ simTimeMs: 25, flashMs: 220, recoilMs: 210, recoilX: 6, recoilY: -4, reducedMotion: true }),
    );
    expect(hurtReduced.offsetX).toBe(0);
    expect(hurtReduced.offsetY).toBe(0);

    expect(
      resolveTable3BossPose(baseInput({ flashMs: TABLE3_BOSS_HURT_FLASH_THRESHOLD_MS, guardActive: true }))
        .state,
    ).toBe('GUARD');

    const stunned = resolveTable3BossPose(
      baseInput({ simTimeMs: 200, stunnedMs: 1200, flashMs: 220, slamAttackSlamMs: 360 }),
    );
    expect(stunned.state).toBe('STUNNED');
    expect([stunned.col, stunned.row]).toEqual([1, 1]);

    const d0 = resolveTable3BossPose(
      baseInput({ phase: 'VICTORY', phaseTimerMs: 0, stunnedMs: 1200, flashMs: 800 }),
    );
    const dEnd = resolveTable3BossPose(
      baseInput({ phase: 'VICTORY', phaseTimerMs: TABLE3_BOSS_DEFEATED_DURATION_MS }),
    );
    expect(d0.state).toBe('DEFEATED');
    expect([d0.col, d0.row]).toEqual([3, 1]);
    expect(d0.offsetY).toBeCloseTo(0, 3);
    expect(d0.alpha).toBeCloseTo(1, 3);
    expect(dEnd.offsetY).toBeCloseTo(10, 3);
    expect(dEnd.alpha).toBeCloseTo(0.25, 3);
  });
});

describe('ArenaDataMoteField', () => {
  it('pauses cleanly and draws nothing when reducedMotion is true', () => {
    const field = new ArenaDataMoteField();
    const ctx = mockCanvasCtx();
    field.updateAndDraw(ctx, 360, 64, 576, 1000, true, 0.5);
    expect(field.getMoteCount()).toBe(0);
    expect(ctx.arc).not.toHaveBeenCalled();
  });

  it('caps mote count at MAX_MOTES (22) over extended simulation', () => {
    const field = new ArenaDataMoteField();
    const ctx = mockCanvasCtx();
    for (let t = 16; t <= 12000; t += 48) {
      field.updateAndDraw(ctx, 360, 64, 576, t, false, 1);
      expect(field.getMoteCount()).toBeLessThanOrEqual(ArenaDataMoteField.MAX_MOTES);
    }
    expect(field.getMoteCount()).toBeGreaterThan(0);
    expect(ctx.arc).toHaveBeenCalled();
  });
});
