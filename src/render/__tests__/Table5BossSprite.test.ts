import { describe, expect, it } from 'vitest';
import {
  ArenaSparkField,
  getTable5BossCellAnchor,
  getTable5BossSourceRect,
  MAX_ARENA_SPARKS,
  resolveTable5BossPose,
  TABLE5_BOSS_CELL_ANCHORS,
  TABLE5_BOSS_COILED_ATTACK_EYE,
  TABLE5_BOSS_COILED_DRAW_SIZE,
  TABLE5_BOSS_COLS,
  TABLE5_BOSS_DASH_DRAW_SIZE,
  TABLE5_BOSS_DEFAULT_FRAME_H,
  TABLE5_BOSS_DEFAULT_FRAME_W,
  TABLE5_BOSS_DEFAULT_SHEET_HEIGHT,
  TABLE5_BOSS_DEFAULT_SHEET_WIDTH,
  TABLE5_BOSS_GLIDE_ATTACK_EYE,
  TABLE5_BOSS_GLIDE_DRAW_SIZE,
  TABLE5_BOSS_ROWS,
  type Table5BossPoseInput,
} from '../Table5BossSprite';

function baseInput(overrides: Partial<Table5BossPoseInput> = {}): Table5BossPoseInput {
  return {
    simTimeMs: 0,
    stunnedMs: 0,
    flashMs: 0,
    recoilMs: 0,
    slamAttackTelegraphMs: 0,
    slamAttackSlamMs: 0,
    magSurgeActiveMs: 0,
    dodgeTimerMs: 0,
    dodgeDurationMs: 640,
    posture: 'coiled',
    moveMode: 'hover',
    facingDir: -1,
    reducedMotion: false,
    ...overrides,
  };
}

describe('Table5BossSprite 3x4 master sheet slicing & anchors', () => {
  it('supports default 1200x1600 (400x400/cell) and 1248x1664 (416x416/cell) cleanly', () => {
    expect(TABLE5_BOSS_COLS).toBe(3);
    expect(TABLE5_BOSS_ROWS).toBe(4);
    expect(TABLE5_BOSS_COLS * TABLE5_BOSS_DEFAULT_FRAME_W).toBe(TABLE5_BOSS_DEFAULT_SHEET_WIDTH);
    expect(TABLE5_BOSS_ROWS * TABLE5_BOSS_DEFAULT_FRAME_H).toBe(TABLE5_BOSS_DEFAULT_SHEET_HEIGHT);

    for (const [sheetW, sheetH, cellW, cellH] of [
      [1200, 1600, 400, 400],
      [1248, 1664, 416, 416],
    ] as const) {
      const seen = new Set<string>();
      for (let r = 0; r < TABLE5_BOSS_ROWS; r++) {
        for (let c = 0; c < TABLE5_BOSS_COLS; c++) {
          const rect = getTable5BossSourceRect(c, r, sheetW, sheetH);
          expect(rect).toEqual({ sx: c * cellW, sy: r * cellH, sw: cellW, sh: cellH });
          expect(rect.sx + rect.sw).toBeLessThanOrEqual(sheetW);
          expect(rect.sy + rect.sh).toBeLessThanOrEqual(sheetH);
          const key = `${rect.sx},${rect.sy}`;
          expect(seen.has(key)).toBe(false);
          seen.add(key);
        }
      }
      expect(seen.size).toBe(12);
    }

    expect(getTable5BossSourceRect(-1, -2, 1200, 1600)).toEqual({ sx: 0, sy: 0, sw: 400, sh: 400 });
    expect(getTable5BossSourceRect(99, 99, 1248, 1664)).toEqual({ sx: 832, sy: 1248, sw: 416, sh: 416 });
  });

  it('keeps all 12 head/front-segment anchors tightly bounded for jitter-free collider alignment', () => {
    expect(Object.keys(TABLE5_BOSS_CELL_ANCHORS)).toHaveLength(12);
    for (let r = 0; r < TABLE5_BOSS_ROWS; r++) {
      for (let c = 0; c < TABLE5_BOSS_COLS; c++) {
        const a = getTable5BossCellAnchor(c, r);
        expect(a.ax).toBeGreaterThanOrEqual(0.30);
        expect(a.ax).toBeLessThanOrEqual(0.45);
        expect(a.ay).toBeGreaterThanOrEqual(0.43);
        expect(a.ay).toBeLessThanOrEqual(0.54);
      }
    }
  });
});

describe('resolveTable5BossPose 12-frame state machine', () => {
  it('loops Row 0 coiled idle (0,0)->(1,0)->(2,0)->(1,0) at 5 FPS with sine bob', () => {
    const seq = [0, 200, 400, 600, 800].map((t) => {
      const p = resolveTable5BossPose(baseInput({ simTimeMs: t, posture: 'coiled', moveMode: 'hover' }));
      expect(p.state).toBe('idle');
      expect(p.drawSize).toBe(TABLE5_BOSS_COILED_DRAW_SIZE);
      return [p.col, p.row];
    });
    expect(seq).toEqual([
      [0, 0],
      [1, 0],
      [2, 0],
      [1, 0],
      [0, 0],
    ]);

    expect(resolveTable5BossPose(baseInput({ simTimeMs: 300 })).bobY).not.toBe(0);
    expect(resolveTable5BossPose(baseInput({ simTimeMs: 300, reducedMotion: true })).bobY).toBe(0);
  });

  it('loops Row 2 glide wave (0,2)->(1,2)->(2,2)->(1,2) at 7 FPS with compensated head scale', () => {
    const stepMs = 1000 / 7;
    const seq = [0, 1, 2, 3, 4].map((i) => {
      const p = resolveTable5BossPose(
        baseInput({ simTimeMs: i * stepMs + 1, posture: 'gliding', moveMode: 'glide', facingDir: 1 }),
      );
      expect(p.state).toBe('glide');
      expect(p.drawSize).toBe(TABLE5_BOSS_GLIDE_DRAW_SIZE);
      expect(p.facingDir).toBe(1);
      expect(p.bobY).toBe(0);
      return [p.col, p.row];
    });
    expect(seq).toEqual([
      [0, 2],
      [1, 2],
      [2, 2],
      [1, 2],
      [0, 2],
    ]);
  });

  it('holds (0,3) bank turn with facingDir in both directions', () => {
    const turnLeft = resolveTable5BossPose(
      baseInput({ posture: 'gliding', moveMode: 'turn', facingDir: -1 }),
    );
    expect(turnLeft.state).toBe('turn');
    expect([turnLeft.col, turnLeft.row]).toEqual([0, 3]);
    expect(turnLeft.facingDir).toBe(-1);
    expect(turnLeft.drawSize).toBe(TABLE5_BOSS_GLIDE_DRAW_SIZE);

    const turnRight = resolveTable5BossPose(
      baseInput({ posture: 'gliding', moveMode: 'turn', facingDir: 1 }),
    );
    expect(turnRight.state).toBe('turn');
    expect([turnRight.col, turnRight.row]).toEqual([0, 3]);
    expect(turnRight.facingDir).toBe(1);
  });

  it('holds (2,1) for side dash', () => {
    const dash = resolveTable5BossPose(
      baseInput({ dodgeTimerMs: 320, facingDir: 1, posture: 'coiled', moveMode: 'hover' }),
    );
    expect(dash.state).toBe('dash');
    expect([dash.col, dash.row]).toEqual([2, 1]);
    expect(dash.drawSize).toBe(TABLE5_BOSS_DASH_DRAW_SIZE);
    expect(dash.facingDir).toBe(1);
  });

  it('selects posture-aware attack frames: (0,1) coiled vs (1,3) gliding with matching eye hotspots', () => {
    const coiledSlam = resolveTable5BossPose(
      baseInput({ posture: 'coiled', moveMode: 'hover', slamAttackSlamMs: 300, simTimeMs: 120 }),
    );
    expect(coiledSlam.state).toBe('attack');
    expect([coiledSlam.col, coiledSlam.row]).toEqual([0, 1]);
    expect(coiledSlam.drawSize).toBe(TABLE5_BOSS_COILED_DRAW_SIZE);
    expect(coiledSlam.eyeLocalUV).toEqual(TABLE5_BOSS_COILED_ATTACK_EYE);
    expect(coiledSlam.eyeGlowAlpha).toBeGreaterThan(0);

    const glideSlam = resolveTable5BossPose(
      baseInput({ posture: 'gliding', moveMode: 'glide', slamAttackTelegraphMs: 420, simTimeMs: 120 }),
    );
    expect(glideSlam.state).toBe('attack');
    expect([glideSlam.col, glideSlam.row]).toEqual([1, 3]);
    expect(glideSlam.drawSize).toBe(TABLE5_BOSS_GLIDE_DRAW_SIZE);
    expect(glideSlam.eyeLocalUV).toEqual(TABLE5_BOSS_GLIDE_ATTACK_EYE);
    expect(glideSlam.eyeGlowAlpha).toBeGreaterThan(0);

    const surgeRoar = resolveTable5BossPose(
      baseInput({ posture: 'gliding', moveMode: 'glide', magSurgeActiveMs: 1450 }),
    );
    expect(surgeRoar.state).toBe('attack');
    expect([surgeRoar.col, surgeRoar.row]).toEqual([1, 3]);

    const surgeTail = resolveTable5BossPose(
      baseInput({ posture: 'gliding', moveMode: 'glide', magSurgeActiveMs: 900 }),
    );
    expect(surgeTail.state).toBe('glide');
  });

  it('selects posture-aware stunned frames: (1,1) coiled vs (2,3) gliding and hands off to dash -> glide', () => {
    const coiledStun = resolveTable5BossPose(
      baseInput({ posture: 'coiled', stunnedMs: 1800, flashMs: 180, recoilMs: 150, simTimeMs: 37 }),
    );
    expect(coiledStun.state).toBe('stunned');
    expect([coiledStun.col, coiledStun.row]).toEqual([1, 1]);
    expect(coiledStun.drawSize).toBe(TABLE5_BOSS_COILED_DRAW_SIZE);
    expect(Math.abs(coiledStun.shakeX)).toBeGreaterThan(0);

    const glideStun = resolveTable5BossPose(
      baseInput({ posture: 'gliding', moveMode: 'glide', flashMs: 160, recoilMs: 120, dodgeTimerMs: 480, simTimeMs: 37 }),
    );
    expect(glideStun.state).toBe('stunned');
    expect([glideStun.col, glideStun.row]).toEqual([2, 3]);
    expect(glideStun.drawSize).toBe(TABLE5_BOSS_GLIDE_DRAW_SIZE);

    const reducedStun = resolveTable5BossPose(
      baseInput({ posture: 'gliding', stunnedMs: 1500, flashMs: 180, reducedMotion: true, simTimeMs: 37 }),
    );
    expect(reducedStun.shakeX).toBe(0);

    const postFlashDash = resolveTable5BossPose(
      baseInput({ posture: 'gliding', flashMs: 40, dodgeTimerMs: 320, facingDir: 1 }),
    );
    expect(postFlashDash.state).toBe('dash');
    expect([postFlashDash.col, postFlashDash.row]).toEqual([2, 1]);

    const backToGlide = resolveTable5BossPose(
      baseInput({ posture: 'gliding', moveMode: 'glide', facingDir: 1 }),
    );
    expect(backToGlide.state).toBe('glide');
  });
});

describe('ArenaSparkField ambient sparks', () => {
  it('caps particle count at MAX_ARENA_SPARKS with low alpha across 10 seconds', () => {
    const field = new ArenaSparkField();
    for (let i = 0; i < 600; i++) {
      field.update(16.67, false);
      expect(field.sparks.length).toBeLessThanOrEqual(MAX_ARENA_SPARKS);
    }
    expect(field.sparks.length).toBeGreaterThan(0);
    for (const sp of field.sparks) {
      expect(sp.alpha).toBeGreaterThanOrEqual(0.14);
      expect(sp.alpha).toBeLessThanOrEqual(0.42);
    }
  });

  it('pauses completely when reducedMotion is enabled', () => {
    const field = new ArenaSparkField();
    for (let i = 0; i < 60; i++) {
      field.update(16.67, false);
    }
    const snapshot = field.sparks.map((s) => ({ x: s.x, y: s.y, lifeMs: s.lifeMs }));
    expect(snapshot.length).toBeGreaterThan(0);

    for (let i = 0; i < 60; i++) {
      field.update(16.67, true);
    }
    expect(field.sparks.length).toBe(snapshot.length);
    for (let i = 0; i < snapshot.length; i++) {
      expect(field.sparks[i].x).toBe(snapshot[i].x);
      expect(field.sparks[i].y).toBe(snapshot[i].y);
      expect(field.sparks[i].lifeMs).toBe(snapshot[i].lifeMs);
    }

    const emptyField = new ArenaSparkField();
    emptyField.update(32, true);
    expect(emptyField.sparks.length).toBe(0);
  });
});
