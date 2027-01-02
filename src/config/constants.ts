export const APP_VERSION = '2.0.3';

export const CANVAS_WIDTH = 360;
export const CANVAS_HEIGHT = 640;
export const HUD_HEIGHT = 64;
export const PLAYFIELD_VIEW_HEIGHT = CANVAS_HEIGHT - HUD_HEIGHT; // 576

export const WORLD_WIDTH = 360;
export const WORLD_HEIGHT = 880;
export const MAX_CAMERA_Y = WORLD_HEIGHT - PLAYFIELD_VIEW_HEIGHT; // 304
export const LOWER_THIRD_PIN_Y = WORLD_HEIGHT - 260; // 620

export const FIXED_STEP_HZ = 120;
export const FIXED_DT_MS = 1000 / FIXED_STEP_HZ;
export const MAX_FRAME_DELTA_MS = 50;

export const COLLISION_CATEGORY = {
  WALL: 0x0001,
  PLAYFIELD: 0x0002,
  RAMP: 0x0004,
  BALL: 0x0008,
} as const;

export const BALL_CONFIG = {
  radius: 8,
  restitution: 0.45,
  friction: 0.001,
  frictionAir: 0.0008,
  density: 0.004,
  maxSpeed: 22,
  spawnX: 337,
  spawnY: 794,
} as const;

export const FLIPPER_CONFIG = {
  length: 54,
  thickness: 12,
  restAngleDeg: 28,
  activeAngleDeg: -32,
  upSpeedRad: 0.38,
  returnSpeedRad: 0.22,
  restitution: 0.35,
  density: 0.05,
  leftPivotX: 96,
  rightPivotX: 226,
  pivotY: 790,
} as const;

export const DEFAULT_TUNING = {
  gravityY: 0.85,
  flipperUpSpeedRad: FLIPPER_CONFIG.upSpeedRad,
  bumperKickSpeed: 11.0,
  cameraLerp: 0.12,
} as const;

export const PHYSICS_DEFAULTS = {
  positionIterations: 10,
  velocityIterations: 8,
  bumperRestitution: 0.8,
  slingshotRestitution: 0.5,
  slingshotKickSpeed: 4.1,
  plungerMaxImpulse: 24.0,
  rampEntryMinVy: -3.0,
  plungerLaneDividerX: 314,
} as const;

export const NUDGE_CONFIG = {
  impulseX: 3.8,
  impulseY: 3.4,
  upwardBias: -1.2,
  cooldownMs: 220,
  flashMs: 150,
  shakeIntensity: 2,
  shakeDurationMs: 110,
  hapticMs: 15,
  tiltShakeIntensity: 2,
  tiltShakeDurationMs: 220,
  tiltHapticMs: 35,
} as const;

export const SCORE_VALUES = {
  POP_BUMPER: 100,
  SLINGSHOT: 50,
  SPINNER_HALF_TURN: 25,
  DROP_TARGET: 250,
  HOLE_PUSH: 250,
  TOP_SPIT: 350,
  TOP_LANE: 150,
  TOP_LANES_COMPLETE: 500,
  APEX_LANE: 150,
  APEX_COMPLETE: 2000,
  KICKBACK_SAVE: 500,
  UPPER_RAMP: 1500,
  SKYWAY_RAMP: 1400,
  CAVE_ENTRY: 1400,
  SHOP_DOOR_HIT: 600,
  TABLE_BOSS_HIT: 1400,
  TABLE_BOSS_DEFEAT: 25000,
  CAVE_BOSS_HIT: 750,
  MINI_BOSS_HIT: 2500,
  FRENZY_TARGET_HIT: 500,
  FRENZY_TRIGGER: 2500,
  SIDE_KICKER_HIT: 300,
  SIDE_KICKER_PAIR_BONUS: 1000,
  CAPTURE_HIT: 750,
  CAPTURE_SUCCESS: 3000,
  SKILL_SHOT: 2000,
  BANK_CLEAR: 1000,
  BONUS_UNIT: 500,
  EXTRA_BALL_THRESHOLD: 60000,
} as const;

export const GAME_RULES = {
  INITIAL_BALLS: 3,
  MAX_MULTIPLIER: 4,
  MAX_TOTAL_MULTIPLIER: 16,
  COMBO_WINDOW_MS: 4500,
  BALL_STAGE_SPEED_SCALES: [0.62, 0.68, 0.71, 0.74] as readonly number[],
  BALL_STAGE_SHOT_SCALES: [0.95, 0.98, 1.00, 1.01] as readonly number[],
  BALL_STAGE_SPINNER_CHARGE_SCALES: [1.0, 1.35, 1.75, 2.25] as readonly number[],
  BALL_STAGE_CAPTURE_RATES: [0.45, 0.65, 0.85, 1.0] as readonly [number, number, number, number],
  BALL_STAGE_BOSS_DAMAGE: [1, 2, 3, 4] as readonly [number, number, number, number],
  BALL_STAGE_BOSS_HP: [14, 22, 30, 36] as readonly [number, number, number, number],
  BALL_STAGE_BOSS_SPEED_SCALES: [1.0, 1.15, 1.30, 1.45] as readonly [number, number, number, number],
  BALL_STAGE_BOSS_TEMPO_SCALES: [1.0, 1.08, 1.16, 1.24] as readonly [number, number, number, number],
  BOSS_MAX_DRAINS: 3,
  BALL_STAGE_APPROACH_Y: [670, 670, 650, 645] as readonly number[],
  BALL_STAGE_APPROACH_MAX_VY: [11.2, 11.2, 10.4, 9.8] as readonly number[],
  BALL_STAGE_APPROACH_DAMPING: [0.988, 0.988, 0.980, 0.974] as readonly number[],
  SKILL_SHOT_WINDOW_MS: 3000,
  BALL_SAVER_DURATION_MS: 15000,
  TILT_THRESHOLD: 3,
  TILT_DECAY_PER_SEC: 0.36,
  TILT_LOCK_DURATION_MS: 5000,
  BONUS_TALLY_DURATION_MS: 2000,
  DROP_BANK_RESET_DELAY_MS: 450,
  LOOP_COUNT_FOR_BOSS: 3,
  SKYWAY_PIPS_FOR_CAPTURE: 3,
  TABLE_BOSS_MAX_HITS: 7,
  TABLE_BOSS_DURATION_MS: 60000,
  TABLE_BOSS_VARIANT_CHANCE: 0.15,
  TABLE_BOSS_VICTORY_SAVER_MS: 15000,
  CAPTURE_MODE_DURATION_MS: 30000,
  RAMP_TRIPS_FOR_CAPTURE: 6,
  SHOP_POST_EXIT_COOLDOWN_MS: 30_000,
  CAPTURE_POST_END_COOLDOWN_MS: 30_000,
  SHOP_DOOR_HIT_DEBOUNCE_MS: 600,
  FRENZY_DURATION_MS: 12000,
  CAPTURE_VARIANT_CHANCE: 0.1,
  CAPTURE_STAGE1_SPAWN_CHANCE: 0.12,
  HIGH_SCORE_STORAGE_KEY: 'retro-pinball-baseline:highscore:v1',
  EASY_MODE_STORAGE_KEY: 'retro-pinball-baseline:easy_mode:v1',
  EASY_MODE_SPEED_SCALE: 0.85,
  EASY_MODE_BALL_SAVER_BONUS_MS: 10000,
  EASY_MODE_EXIT_SAVER_MS: 6000,
  EASY_MODE_CENTER_PIN_RADIUS_BONUS: 3,
  EASY_MODE_CENTER_PIN_RESTITUTION: 0.78,
  EASY_MODE_BOSS_DURATION_MS: 75000,
  BALL_SAVER_AUTO_LAUNCH_MS: 260,
  BALL_SAVER_AUTO_LAUNCH_POWER: 0.92,
  THEME_STORAGE_KEY: 'retro-pinball-baseline:theme:v1',
  ITEM_SHOP_STORAGE_KEY: 'retro-pinball-baseline:shop:v1',
  COMPENDIUM_STORAGE_KEY: 'retro-pinball-baseline:compendium:table1:v1',
  RUN_SAVE_STORAGE_KEY: 'retro-pinball-baseline:save:table1:v1',
  CPT_MISSION_LOG_STORAGE_KEY: 'cpt-pinball:mission-log:v1',
  CPT_OT_SITE_STORAGE_KEY: 'cpt-pinball:ot-site:v1',
  CPT_MOCK_SCENARIO_STORAGE_KEY: 'cpt_pinball_mock_scenario_v1',
  CPT_TOOLSET_STORAGE_KEY: 'cpt-pinball:toolset:v1',
  CPT_MITRE_ACHIEVEMENTS_STORAGE_KEY: 'cpt-pinball:mitre-achievements:v1',
  CPT_THREAT_INTEL_STORAGE_KEY: 'cpt-pinball:threat-intel:v1',
  CPT_KNOWLEDGE_STORAGE_KEY: 'retro-pinball-cpt:knowledge:v1',
} as const;

export const CREDIT_REWARDS = {
  POP_BUMPER: 2,
  DROP_TARGET: 5,
  SKILL_SHOT: 20,
  SHOP_DOOR_HIT: 12,
  SIDE_KICKER_PAIR_BONUS: 25,
  RAMP_COMPLETE: 30,
  SKYWAY_RAMP: 35,
  CAVE_ENTRY: 30,
  TABLE_BOSS_HIT: 18,
  TABLE_BOSS_DEFEAT: 550,
  CAVE_BOSS_HIT: 10,
  MINI_BOSS_HIT: 75,
  FRENZY_TARGET_HIT: 10,
  FRENZY_TRIGGER: 75,
  CAPTURE_HIT: 12,
  CAPTURE_SUCCESS: 135,
  BANK_CLEAR: 55,
  BALL_LANES_COMPLETE: 50,
  APEX_LANES_COMPLETE: 65,
  KICKBACK_SAVE: 18,
  BONUS_PICKUP: 10,
  COMBO_BONUS: 25,
  ROULETTE_HAUL: 175,
  CHALLENGE_CAPTURE: 75,
  CHALLENGE_BOSS_BREAKER: 100,
  CHALLENGE_COMBO_ACE: 75,
  CHALLENGE_EMBLEM_SWEEP: 250,
  SCORE_DIVISOR_ON_GAME_OVER: 200,
} as const;
