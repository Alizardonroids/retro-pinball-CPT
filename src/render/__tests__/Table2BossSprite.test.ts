import { describe, expect, it, vi } from 'vitest';
import {
  ArenaEmberField,
  frameIndexToGrid,
  getTable2BossCellAnchor,
  getTable2BossSourceRect,
  TABLE2_BOSS_COLS,
  TABLE2_BOSS_DEFEATED_DURATION_MS,
  TABLE2_BOSS_HURT_FLASH_THRESHOLD_MS,
  TABLE2_BOSS_ROWS,
  TABLE2_BOSS_STATE_FRAME_MAP,
  resolveTable2BossPose,
  type Table2BossAnimState,
  type Table2BossPoseInput,
} from '../Table2BossSprite';

function baseInput(overrides: Partial<Table2BossPoseInput> = {}): Table2BossPoseInput {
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
    cannonRecoilMs: [0, 0],
    cannonMuzzleFlashMs: [0, 0],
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

describe('Table2BossBossSprite grid, slicing & anchors', () => {
  it('maps every boss state to a valid grid coordinate within [0..3, 0..1]', () => {
    const cases: Array<{ state: Table2BossAnimState; input: Table2BossPoseInput; expectedFrames: number[] }> = [
      { state: 'IDLE', input: baseInput({ simTimeMs: 0 }), expectedFrames: [0, 1] },
      { state: 'GUARD', input: baseInput({ guardActive: true }), expectedFrames: [6] },
      { state: 'TELEGRAPH', input: baseInput({ slamAttackTelegraphMs: 500 }), expectedFrames: [2] },
      { state: 'ATTACK', input: baseInput({ slamAttackSlamMs: 320 }), expectedFrames: [3] },
      { state: 'HURT', input: baseInput({ flashMs: 180 }), expectedFrames: [4] },
      { state: 'STUNNED', input: baseInput({ stunnedMs: 1500 }), expectedFrames: [5] },
      { state: 'DEFEATED', input: baseInput({ phase: 'VICTORY', phaseTimerMs: 400 }), expectedFrames: [7] },
    ];

    for (const { state, input, expectedFrames } of cases) {
      const pose = resolveTable2BossPose(input);
      expect(pose.state).toBe(state);
      expect(expectedFrames).toContain(pose.frameIndex);
      expect(pose.col).toBeGreaterThanOrEqual(0);
      expect(pose.col).toBeLessThan(TABLE2_BOSS_COLS);
      expect(pose.row).toBeGreaterThanOrEqual(0);
      expect(pose.row).toBeLessThan(TABLE2_BOSS_ROWS);
      expect(frameIndexToGrid(pose.frameIndex)).toEqual({ col: pose.col, row: pose.row });

      const [mapCol, mapRow] = TABLE2_BOSS_STATE_FRAME_MAP[state];
      expect(mapCol).toBeGreaterThanOrEqual(0);
      expect(mapCol).toBeLessThan(TABLE2_BOSS_COLS);
      expect(mapRow).toBeGreaterThanOrEqual(0);
      expect(mapRow).toBeLessThan(TABLE2_BOSS_ROWS);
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
      for (let r = 0; r < TABLE2_BOSS_ROWS; r++) {
        for (let c = 0; c < TABLE2_BOSS_COLS; c++) {
          const rect = getTable2BossSourceRect(c, r, w, h);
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

    expect(getTable2BossSourceRect(-3, -2, 1024, 512)).toEqual({ sx: 0, sy: 0, sw: 256, sh: 256 });
    expect(getTable2BossSourceRect(12, 9, 1024, 512)).toEqual({ sx: 768, sy: 256, sw: 256, sh: 256 });
  });

  it('keeps all calibrated cell anchors strictly inside [0.35..0.65]', () => {
    for (let i = 0; i < TABLE2_BOSS_COLS * TABLE2_BOSS_ROWS; i++) {
      const a = getTable2BossCellAnchor(i);
      expect(a.ax).toBeGreaterThanOrEqual(0.35);
      expect(a.ax).toBeLessThanOrEqual(0.65);
      expect(a.ay).toBeGreaterThanOrEqual(0.35);
      expect(a.ay).toBeLessThanOrEqual(0.65);
    }
  });
});

describe('resolveTable2BossPose animation state machine', () => {
  it('alternates IDLE frames 0 and 1 at 2.5 FPS (400ms/frame) with ±2.5px bob', () => {
    const seq = [0, 399, 400, 799, 800].map((t) => {
      const p = resolveTable2BossPose(baseInput({ simTimeMs: t }));
      expect(p.state).toBe('IDLE');
      return p.frameIndex;
    });
    expect(seq).toEqual([0, 0, 1, 1, 0]);

    const bobbing = resolveTable2BossPose(baseInput({ simTimeMs: 280 }));
    expect(Math.abs(bobbing.offsetY)).toBeGreaterThan(0);
    expect(Math.abs(bobbing.offsetY)).toBeLessThanOrEqual(2.5);

    const calm = resolveTable2BossPose(baseInput({ simTimeMs: 280, reducedMotion: true }));
    expect(calm.offsetY).toBe(0);
  });

  it('triggers ATTACK on slam burst (>240ms) and Fireball Volley cannonRecoilMs / cannonMuzzleFlashMs', () => {
    // Slam <= 240ms does NOT trigger ATTACK on its own
    expect(resolveTable2BossPose(baseInput({ slamAttackSlamMs: 240 })).state).toBe('IDLE');

    const slam = resolveTable2BossPose(baseInput({ slamAttackSlamMs: 360 }));
    expect(slam.state).toBe('ATTACK');
    expect([slam.col, slam.row]).toEqual([3, 0]);
    expect(slam.leftMuzzleAlpha).toBeGreaterThan(0.5);
    expect(slam.rightMuzzleAlpha).toBeGreaterThan(0.5);

    // Independent left cannon recoil
    const leftRecoil = resolveTable2BossPose(baseInput({ cannonRecoilMs: [200, 0] }));
    expect(leftRecoil.state).toBe('ATTACK');

    // Independent right cannon recoil
    const rightRecoil = resolveTable2BossPose(baseInput({ cannonRecoilMs: [0, 180] }));
    expect(rightRecoil.state).toBe('ATTACK');

    // Independent left muzzle flash
    const leftFlash = resolveTable2BossPose(baseInput({ cannonMuzzleFlashMs: [360, 0] }));
    expect(leftFlash.state).toBe('ATTACK');
    expect(leftFlash.leftMuzzleAlpha).toBeCloseTo(1, 3);
    expect(leftFlash.rightMuzzleAlpha).toBe(0);

    // Independent right muzzle flash
    const rightFlash = resolveTable2BossPose(baseInput({ cannonMuzzleFlashMs: [0, 180] }));
    expect(rightFlash.state).toBe('ATTACK');
    expect(rightFlash.leftMuzzleAlpha).toBe(0);
    expect(rightFlash.rightMuzzleAlpha).toBeCloseTo(0.5, 3);
  });

  it('locks GUARD to frame 6 (2,1) only while active, un-enraged, and not exposed', () => {
    const guard = resolveTable2BossPose(baseInput({ guardActive: true }));
    expect(guard.state).toBe('GUARD');
    expect([guard.col, guard.row]).toEqual([2, 1]);

    expect(resolveTable2BossPose(baseInput({ guardActive: true, enraged: true })).state).toBe('IDLE');
    expect(resolveTable2BossPose(baseInput({ guardActive: true, exposedMs: 300 })).state).toBe('IDLE');
    expect(resolveTable2BossPose(baseInput({ guardActive: false })).state).toBe('IDLE');
  });

  it('uses TELEGRAPH frame 2 (2,0) with 1.0..1.06 scale pulse and charge glow', () => {
    const tele = resolveTable2BossPose(
      baseInput({ simTimeMs: 120, slamAttackTelegraphMs: 500, guardActive: true }),
    );
    expect(tele.state).toBe('TELEGRAPH');
    expect([tele.col, tele.row]).toEqual([2, 0]);
    expect(tele.scale).toBeGreaterThanOrEqual(1.0);
    expect(tele.scale).toBeLessThanOrEqual(1.06);
    expect(tele.telegraphGlowAlpha).toBeGreaterThan(0);
  });

  it('enforces priority DEFEATED > STUNNED > HURT > ATTACK > TELEGRAPH > GUARD > IDLE and recoil offset', () => {
    const hurt = resolveTable2BossPose(
      baseInput({
        simTimeMs: 25,
        flashMs: 220,
        slamAttackSlamMs: 360,
        slamAttackTelegraphMs: 400,
        cannonMuzzleFlashMs: [200, 200],
        guardActive: true,
      }),
    );
    expect(hurt.state).toBe('HURT');
    expect([hurt.col, hurt.row]).toEqual([0, 1]);
    expect(Math.abs(hurt.offsetX)).toBeGreaterThan(0);
    expect(Math.abs(hurt.offsetX)).toBeLessThanOrEqual(4);
    expect(hurt.hitFlashAlpha).toBeCloseTo(1, 3);

    const hurtReduced = resolveTable2BossPose(
      baseInput({ simTimeMs: 25, flashMs: 220, recoilMs: 210, recoilX: 6, recoilY: -4, reducedMotion: true }),
    );
    expect(hurtReduced.offsetX).toBe(0);
    expect(hurtReduced.offsetY).toBe(0);

    // Blocked guard hits (flashMs === 0) or at/below threshold stay in GUARD
    expect(
      resolveTable2BossPose(baseInput({ flashMs: TABLE2_BOSS_HURT_FLASH_THRESHOLD_MS, guardActive: true }))
        .state,
    ).toBe('GUARD');
    expect(resolveTable2BossPose(baseInput({ flashMs: 0, guardActive: true })).state).toBe('GUARD');

    // Directional recoil applies cleanly on non-reduced motion
    const recoiled = resolveTable2BossPose(
      baseInput({ guardActive: true, recoilMs: 210, recoilX: 5, recoilY: -3 }),
    );
    expect(recoiled.offsetX).toBeGreaterThan(0);
    expect(recoiled.offsetY).toBeLessThan(0);

    // STUNNED overrides HURT and sways subtly when motion allowed
    const stunned = resolveTable2BossPose(
      baseInput({ simTimeMs: 200, stunnedMs: 1200, flashMs: 220, slamAttackSlamMs: 360 }),
    );
    expect(stunned.state).toBe('STUNNED');
    expect([stunned.col, stunned.row]).toEqual([1, 1]);
    expect(Math.abs(stunned.offsetX)).toBeGreaterThan(0);

    const stunnedCalm = resolveTable2BossPose(
      baseInput({ simTimeMs: 200, stunnedMs: 1200, reducedMotion: true }),
    );
    expect(stunnedCalm.offsetX).toBe(0);

    // DEFEATED overrides everything, drops +10px and fades over 800ms
    const d0 = resolveTable2BossPose(
      baseInput({ phase: 'VICTORY', phaseTimerMs: 0, stunnedMs: 1200, flashMs: 800 }),
    );
    const dMid = resolveTable2BossPose(
      baseInput({ phase: 'VICTORY', phaseTimerMs: TABLE2_BOSS_DEFEATED_DURATION_MS / 2 }),
    );
    const dEnd = resolveTable2BossPose(
      baseInput({ phase: 'VICTORY', phaseTimerMs: TABLE2_BOSS_DEFEATED_DURATION_MS }),
    );
    const dLate = resolveTable2BossPose(baseInput({ phase: 'VICTORY', phaseTimerMs: 1400 }));

    expect(d0.state).toBe('DEFEATED');
    expect([d0.col, d0.row]).toEqual([3, 1]);
    expect(d0.offsetY).toBeCloseTo(0, 3);
    expect(d0.alpha).toBeCloseTo(1, 3);

    expect(dMid.offsetY).toBeGreaterThan(0);
    expect(dMid.offsetY).toBeLessThan(10);
    expect(dMid.alpha).toBeLessThan(1);
    expect(dMid.alpha).toBeGreaterThan(0.25);

    expect(dEnd.offsetY).toBeCloseTo(10, 3);
    expect(dEnd.alpha).toBeCloseTo(0.25, 3);
    expect(dLate.offsetY).toBeCloseTo(10, 3);
    expect(dLate.alpha).toBeCloseTo(0.25, 3);
  });
});

describe('ArenaEmberField', () => {
  it('pauses cleanly and draws nothing when reducedMotion is true', () => {
    const field = new ArenaEmberField();
    const ctx = mockCanvasCtx();
    field.updateAndDraw(ctx, 360, 64, 576, 1000, true, 0.5);
    expect(field.getEmberCount()).toBe(0);
    expect(ctx.arc).not.toHaveBeenCalled();
  });

  it('caps ember count at MAX_EMBERS (22) over extended simulation', () => {
    const field = new ArenaEmberField();
    const ctx = mockCanvasCtx();
    for (let t = 16; t <= 12000; t += 48) {
      field.updateAndDraw(ctx, 360, 64, 576, t, false, 1);
      expect(field.getEmberCount()).toBeLessThanOrEqual(ArenaEmberField.MAX_EMBERS);
    }
    expect(field.getEmberCount()).toBeGreaterThan(0);
    expect(ctx.arc).toHaveBeenCalled();
  });
});
