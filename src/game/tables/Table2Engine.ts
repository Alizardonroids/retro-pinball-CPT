import Matter from 'matter-js';
import type { RetroAudio } from '../../audio/RetroAudio';
import { classifyThreatAudioTier } from '../../audio/CyberSfxVoices';
import {
  BALL_CONFIG,
  COLLISION_CATEGORY,
  DEFAULT_TUNING,
  FLIPPER_CONFIG,
  GAME_RULES,
  NUDGE_CONFIG,
  PHYSICS_DEFAULTS,
  CREDIT_REWARDS,
  SCORE_VALUES,
  WORLD_HEIGHT,
} from '../../config/constants';
import type { PinballTargetKind } from '../../config/cptConfig';
import { PALETTE } from '../../config/palette';
import type { MissionFeatureAnchor } from '../../render/MissionBeaconRenderer';
import type { TableSlotId } from '../../config/tables';
import type { SavedRunPreview } from '../../ui/TitleScreenModal';
import {
  copyBallRoll,
  createBallRoll,
  resetBallRoll,
  stepBallRoll,
  type BallRollOrientation,
} from '../BallRoll';
import { getBossArenaConfig } from '../BossArenaConfig';
import { BossArenaEngine, type BossArenaResult } from '../BossArenaEngine';
import { selectLowestBallCameraTarget, type Camera, type CameraTarget } from '../Camera';
import { CATCH_PATROL_BOUNDS, initCatchPatrol, stepCatchPatrol } from '../CatchPatrol';
import { getUpgradableCandidates, isStage2Specimen } from '../UpgradeSystem';
import type { Table2SpecimenSpec } from '../Table2CompendiumData';
import { haptics } from '../../input/HapticsManager';
import { BALL_COLOR_THEMES, type GameState } from '../GameState';
import { CONSUMABLE_CATALOG } from '../ItemShopStore';
import {
  isPlainObject,
  safeBool,
  safeFloat,
  safeInt,
  sanitizeConsumablePurchases,
} from '../storageSanitizers';
import type { BallColorTheme, FlipperEntity, TelemetrySnapshot, Vec2 } from '../types';

const DEG_TO_RAD = Math.PI / 180;
const FIRE_SAVE_KEY = 'retro-pinball-baseline:save:table2:v1';
const BALL_COLLISION_MASK =
  COLLISION_CATEGORY.WALL | COLLISION_CATEGORY.PLAYFIELD | COLLISION_CATEGORY.BALL;

export interface FireBumper {
  id: number;
  x: number;
  y: number;
  radius: number;
  body: Matter.Body;
  flashMs: number;
}

export interface FireDropTarget {
  id: number;
  x: number;
  y: number;
  holeX: number;
  holeY: number;
  angleRad: number;
  body: Matter.Body;
  isDown: boolean;
  downAtMs: number;
  isVariant: boolean;
  flashMs: number;
  arcProgress: number;
}

export interface FireRolloverLane {
  index: number;
  label: string;
  x: number;
  y: number;
  angleRad: number;
  lit: boolean;
  flashMs: number;
  body: Matter.Body;
}

export interface FireSlingshot {
  side: 'left' | 'right';
  vertices: readonly [Vec2, Vec2, Vec2];
  normal: Vec2;
  flashMs: number;
  flexMs: number;
  chainLevel: number;
}

export interface FireSlantBumper {
  id: number;
  side: 'left' | 'right';
  body: Matter.Body;
  x: number;
  y: number;
  width: number;
  height: number;
  angle: number;
  kickNormal: Vec2;
  lit: boolean;
  flashMs: number;
  recoilMs: number;
}

export interface FireBerryEntity {
  kind: 'cheri' | 'rawst' | 'tamato';
  name: string;
  x: number;
  y: number;
  spawnAnimMs: number;
  bobPhase: number;
}

const FIRE_BERRY_SEQUENCE: readonly { kind: FireBerryEntity['kind']; name: string }[] = [
  { kind: 'cheri', name: 'SSH KEY' },
  { kind: 'rawst', name: 'NTLM HASH' },
  { kind: 'tamato', name: 'TGT TICKET' },
];

const FIRE_BERRY_SPAWN_SPOTS: readonly { x: number; y: number }[] = [
  { x: 112, y: 344 },
  { x: 146, y: 358 },
  { x: 102, y: 416 },
  { x: 218, y: 416 },
  { x: 108, y: 508 },
  { x: 214, y: 508 },
  { x: 161, y: 586 },
  { x: 118, y: 616 },
  { x: 204, y: 616 },
  { x: 174, y: 184 },
];

export interface FireLaneDivider {
  a: Vec2;
  b: Vec2;
  topRadius: number;
  botRadius: number;
}

export interface FireBallInstance {
  body: Matter.Body;
  roll: BallRollOrientation;
  rollPhase: number;
  rollAngle: number;
  prevX: number;
  prevY: number;
}

export interface FireSkywayBoss {
  active: boolean;
  species: 't2_03' | 't2_13';
  isVariant: boolean;
  x: number;
  y: number;
  vx: number;
  hp: number;
  maxHp: number;
  timeRemainingMs: number;
  durationMs: number;
  flashMs: number;
  recoilMs: number;
  wingPhase: number;
  radius: number;
}

export type FireRouletteBonusId =
  | 'jackpot'
  | 'credits'
  | 'ballUpgrade'
  | 'ballSaver'
  | 'hydroFull'
  | 'extraBall'
  | 'catchMode'
  | 'itemShop'
  | 'abyssalBoss'
  | 'evoMode';

export interface FireRouletteOption {
  readonly id: FireRouletteBonusId;
  readonly label: string;
  readonly shortLabel: string;
  readonly color: string;
}

export const FIRE_ROULETTE_EVO_OPTION: FireRouletteOption = {
  id: 'evoMode',
  label: 'UPG MODE!',
  shortLabel: 'UPG',
  color: '#E07A2E',
};

export const FIRE_ROULETTE_OPTIONS: readonly FireRouletteOption[] = [
  { id: 'jackpot', label: '+5000 PTS', shortLabel: '5K', color: '#E04E31' },
  { id: 'credits', label: '+350P HAUL', shortLabel: '350P', color: '#D69A1E' },
  { id: 'ballUpgrade', label: 'BALL UP!', shortLabel: 'UP', color: '#2F78C4' },
  { id: 'ballSaver', label: 'SAVER MAX', shortLabel: 'SVR', color: '#39A3B0' },
  { id: 'hydroFull', label: 'PWR 100%', shortLabel: 'PWR', color: '#E86C28' },
  { id: 'extraBall', label: '+1 BALL!', shortLabel: '1UP', color: '#8F54D9' },
  { id: 'catchMode', label: 'CAPTURE MODE!', shortLabel: 'IDX', color: '#D6457A' },
  { id: 'itemShop', label: 'ARMORY!', shortLabel: 'ARM', color: '#2455A6' },
  { id: 'abyssalBoss', label: 'FIN7 BOSS!', shortLabel: 'FIN7', color: '#8E38B8' },
] as const;

export type FireCatchPhase = 'IDLE' | 'APPEARING' | 'ACTIVE' | 'WOBBLING' | 'CAUGHT' | 'FLEEING';

export interface FireCatchEncounter {
  active: boolean;
  phase: FireCatchPhase;
  spec: Table2SpecimenSpec | null;
  isVariant: boolean;
  alreadyCaught: boolean;
  x: number;
  y: number;
  vx: number;
  patrolPhase: number;
  hits: number;
  hitsRequired: number;
  isRetry: boolean;
  timeRemainingMs: number;
  durationMs: number;
  phaseTimerMs: number;
  wobbleCount: number;
  wobblesDone: number;
  willCatch: boolean;
  usedMartTier4Ball: boolean;
  catchBallTheme: BallColorTheme;
  wobbleAngle: number;
  ballCaptured: boolean;
  capturedBallBody: Matter.Body | null;
  flashMs: number;
  recoilMs: number;
  radius: number;
}

/**
 * Standalone Table 2 physical playfield engine (Milestone 1).
 * Distinct volcanic layout: upper-left Table2 Mansion Lab, center-right KickerUnit->KickerAlt Magma Ramp,
 * left-mid 3x DropNode Volcanic Den Drop Bank, mid-right CaveNode Lava Vent Cave, right-orbit Heat Spinner,
 * PlungerUnit Basalt Smelter Plunger with Ember mid-air intercept, and HeatNode Flame Skyway.
 * Pre-structured with `balls: FireBallInstance[]` for Milestone 2 2-Ball Core Eruption Multiball.
 */
export class Table2Engine {
  readonly engine: Matter.Engine;
  readonly world: Matter.World;
  readonly state: GameState;
  readonly audio: RetroAudio;
  readonly camera: Camera;
  readonly tuning = { ...DEFAULT_TUNING };
  readonly bossArena: BossArenaEngine;

  readonly archPoints: Vec2[] = [];
  readonly bumpers: FireBumper[] = [];
  readonly dropTargets: FireDropTarget[] = [];
  readonly topLanes: FireRolloverLane[] = [];
  readonly topLaneDividers: FireLaneDivider[] = [];
  readonly arcLanes: FireRolloverLane[] = [];
  readonly slingshots: FireSlingshot[] = [];
  readonly slantBumpers: FireSlantBumper[] = [];
  readonly slantSparks: { x: number; y: number; vx: number; vy: number; lifeMs: number; maxLifeMs: number; color: string }[] = [];
  readonly kickbacks = [
    { side: 'left' as const, x: 26, y: 766, width: 24, height: 18, flashMs: 0 },
    { side: 'right' as const, x: 296, y: 766, width: 24, height: 18, flashMs: 0 },
  ];

  /** Multi-ball ready array (Milestone 1 uses 1 primary ball; Milestone 2 spawns 2nd ball here) */
  readonly balls: FireBallInstance[] = [];
  ball!: Matter.Body;
  readonly ballRoll: BallRollOrientation = createBallRoll();
  ballRollPhase = 0;
  ballRollAngle = 0;

  leftFlipper!: FlipperEntity;
  rightFlipper!: FlipperEntity;
  midLeftFlipper!: FlipperEntity;
  midRightFlipper!: FlipperEntity;
  plungerGateBody!: Matter.Body;
  plungerGateOpen = true;
  plungerTipBody!: Matter.Body;
  private ballSaverAutoLaunchMs = 0;
  centerPinBody!: Matter.Body;
  rampCrestGateBody!: Matter.Body;
  lavaCaveSealBody!: Matter.Body;
  readonly plungerGate = {
    openProgress: 1,
    snapRecoilMs: 0,
    flashMs: 0,
    eyeBlinkMs: 0,
    sparks: [] as { x: number; y: number; vx: number; vy: number; lifeMs: number; maxLifeMs: number; color: string }[],
  };

  readonly plunger = {
    pullRatio: 0,
    visualPullRatio: 0,
    springVelocity: 0,
    isDragging: false,
    restingY: 792,
    maxPullPx: 54,
    blastMs: 0,
    blastPower: 0,
  };

  /** PlungerUnit Ember / Flamethrower mid-air chute intercept (reuses InputManager rescueBoost hook) */
  readonly rescueBoost = {
    launchedOnce: false,
    armed: false,
    orbActive: false,
    orbX: BALL_CONFIG.spawnX as number,
    orbY: 750,
    orbVy: -26,
    trail: [] as { x: number; y: number; r: number; alpha: number }[],
    splatMs: 0,
    splatX: BALL_CONFIG.spawnX as number,
    splatY: 420,
    recoilMs: 0,
  };

  readonly centerPin = { x: 161, y: 822, radius: 4, flashMs: 0 };

  readonly mansion = { x: 92, y: 132, width: 48, height: 38, flashMs: 0, doorHits: 0 };
  readonly rampCrestGate = {
    x: 76,
    y: 256,
    berriesCollected: 0,
    berriesRequired: 3,
    open: false,
    openProgress: 0,
    bounceMs: 0,
    unlockFlashMs: 0,
    berryRespawnDelayMs: 0,
    lastSpotIndex: -1,
    activeBerry: null as FireBerryEntity | null,
    sparks: [] as { x: number; y: number; vx: number; vy: number; lifeMs: number; maxLifeMs: number; color: string }[],
  };
  readonly cliffMartRamp = {
    entranceX: 76,
    entranceY: 256,
    active: false,
    ballBody: null as Matter.Body | null,
    u: 0,
    flashMs: 0,
    path: [] as Vec2[],
  };
  readonly volcanoCrater = {
    x: 220,
    y: 56,
    launchArmed: false,
    active: false,
    stage: 'idle' as 'idle' | 'approach' | 'rumble' | 'erupt',
    stageElapsedMs: 0,
    entryX: 274,
    entryY: 64,
    exitX: 220,
    exitY: 102,
    ballBody: null as Matter.Body | null,
    rumbleMs: 0,
    eruptFlashMs: 0,
    targetLaneIndex: 3,
    skillShotLaneIndex: -1,
    lastLaunchPower: 0.5,
  };
  readonly caveNodeamp = {
    entranceX: 196,
    entranceY: 338,
    active: false,
    ballBody: null as Matter.Body | null,
    u: 0,
    climbs: 0,
    isKickerAlt: false,
    flashMs: 0,
    kickMs: 0,
    kickSparks: [] as { x: number; y: number; vx: number; vy: number; lifeMs: number; maxLifeMs: number; color: string }[],
    tunnelEntry: { x: 296, y: 494 },
    tunnelExit: { x: 266, y: 624 },
    tunnelStartIdx: 0,
    tunnelStartU: 0.72,
    path: [] as Vec2[],
  };
  readonly magmaSurge = {
    flashMs: 0,
    fromX: 88,
    fromY: 685,
    toX: 234,
    toY: 685,
    sparks: [] as { x: number; y: number; vx: number; vy: number; lifeMs: number; maxLifeMs: number; color: string }[],
  };
  readonly lavaCave = {
    x: 122,
    y: 224,
    hits: 0,
    caveNodeSpawns: 0,
    rockHits: 0,
    rockHitsRequired: 3,
    rockCrackFlashMs: 0,
    rockShakeMs: 0,
    rockBreakAnimMs: 0,
    rockShards: [] as {
      x: number;
      y: number;
      vx: number;
      vy: number;
      rot: number;
      vrot: number;
      size: number;
      lifeMs: number;
      maxLifeMs: number;
      color: string;
    }[],
    flashMs: 0,
    stage: 'idle' as 'idle' | 'swallow' | 'charge' | 'kickout',
    stageElapsedMs: 0,
    ballBody: null as Matter.Body | null,
    entryX: 122,
    entryY: 224,
    kickVx: 3.8,
    kickVy: 7.4,
    sparks: [] as { x: number; y: number; vx: number; vy: number; lifeMs: number; maxLifeMs: number; size: number; color: string }[],
  };
  readonly flameSkyway = {
    entranceX: 30,
    entranceY: 294,
    active: false,
    ballBody: null as Matter.Body | null,
    u: 0,
    trips: 0,
    flashMs: 0,
    path: [] as Vec2[],
  };
  readonly fireBoss: FireSkywayBoss = {
    active: false,
    species: 't2_03',
    isVariant: false,
    x: 161,
    y: 368,
    vx: 64,
    hp: 8,
    maxHp: 8,
    timeRemainingMs: 0,
    durationMs: 40_000,
    flashMs: 0,
    recoilMs: 0,
    wingPhase: 0,
    radius: 24,
  };
  readonly fireCatch: FireCatchEncounter = {
    active: false,
    phase: 'IDLE',
    spec: null,
    isVariant: false,
    alreadyCaught: false,
    x: 159,
    y: 468,
    vx: 58,
    patrolPhase: 0,
    hits: 0,
    hitsRequired: 3,
    isRetry: false,
    timeRemainingMs: 0,
    durationMs: GAME_RULES.CAPTURE_MODE_DURATION_MS,
    phaseTimerMs: 0,
    wobbleCount: 0,
    wobblesDone: 0,
    willCatch: false,
    usedMartTier4Ball: false,
    catchBallTheme: BALL_COLOR_THEMES[0],
    wobbleAngle: 0,
    ballCaptured: false,
    capturedBallBody: null,
    flashMs: 0,
    recoilMs: 0,
    radius: 24,
  };
  readonly heatSpinner = {
    x: 266,
    y: 434,
    radius: 20,
    angleRad: 0,
    angularVelocity: 0,
    flashMs: 0,
  };
  readonly eruptionWheel = {
    x: 161,
    y: 472,
    radius: 44,
    angleRad: 0,
    flashMs: 0,
  };
  readonly volcanoRoulette = {
    x: 161,
    y: 472,
    phase: 'IDLE' as 'IDLE' | 'ACTIVE' | 'MELTING' | 'ROULETTE' | 'REVEAL' | 'ERUPTING',
    timerMs: 0,
    spinPhase: 0,
    ballCaptured: false,
    ballBody: null as Matter.Body | null,
    ballDepth: 0,
    meltStartRadius: 0,
    meltStartAngle: 0,
    pullActive: false,
    pullBallX: 161,
    pullBallY: 472,
    pullStrength: 0,
    wheelAngle: 0,
    wheelVel: 0,
    brakeUsed: false,
    currentIndex: 0,
    selectedIndex: 0,
    rewardAwarded: false,
    flashMs: 0,
    embers: [] as {
      x: number;
      y: number;
      vx: number;
      vy: number;
      r: number;
      lifeMs: number;
      maxLifeMs: number;
      color: string;
    }[],
  };
  readonly kickerUnitTarget = {
    x: 166,
    y: 330,
    radius: 14,
    hits: 0,
    hitsRequired: 3,
    flashMs: 0,
    recoilMs: 0,
    recoilX: 0,
    recoilY: 0,
  };
  readonly guardianNodeFrenzy = {
    remainingMs: 0,
    durationMs: 12_000,
    phase: 'idle' as 'idle' | 'emerge' | 'active' | 'vanish',
    phagliderAapsedMs: 0,
    emergeDurationMs: 1050,
    vanishDurationMs: 650,
    x: 62,
    y: 412,
    radius: 16,
    hits: 0,
    hitsRequired: 3,
    scoreMult: 2,
    flashMs: 0,
    recoilMs: 0,
    recoilX: 0,
    recoilY: 0,
  };
  readonly dropNodeDen = {
    phase: 'IDLE' as 'IDLE' | 'SWALLOWING' | 'DROPNODE_PUSH' | 'DROPNODE_RETREAT',
    holeIndex: -1,
    timerMs: 0,
    ballInHole: false,
    ballBody: null as Matter.Body | null,
    ballDepth: 0,
    pushProgress: 0,
    flashMs: 0,
    exitMode: 'side' as 'side' | 'top',
    topHoleX: 30,
    topHoleY: 344,
    sparks: [] as { x: number; y: number; vx: number; vy: number; lifeMs: number; maxLifeMs: number; color: string }[],
  };
  private denGuardianNodeGuard!: Matter.Body;
  private lastDropNodeHoleEjectMs = -Infinity;
  private dropNodeCoveStallMs = new Map<number, number>();

  private simTimeMs = 0;
  private nudgeCooldownMs = 0;
  private lastBumperHitMs = new Map<number, number>();
  private lastSlingshotHitMs = new Map<string, number>();
  private slingshotChainCount = 0;
  private lastAnySlingshotHitMs = -Infinity;
  private lastSlantBumperHitMs = new Map<string, number>();
  private slantChainCount = 0;
  private lastAnySlantHitMs = -Infinity;
  private slantResetTimerMs = 0;
  private pendingSlantResolutions: { body: Matter.Body; pos?: Vec2; vel: Vec2 }[] = [];
  private lastFlipperStrikeMs = new Map<string, number>();
  private lastFlipperBodyStrikeMs = new Map<string, number>();
  private lastFireBossHitMs = new Map<number, number>();
  private lastFireCatchHitMs = new Map<number, number>();
  private lastKickerUnitHitMs = new Map<number, number>();
  private lastGuardianNodeHitMs = new Map<number, number>();
  private activeRolloverSensors = new Set<string>();
  private lastRolloverTriggerMs = new Map<string, number>();
  private lastKickbackHitMs = -Infinity;
  private lastSpinnerContactMs = -Infinity;
  private lastCaveHitMs = -Infinity;
  private lastCaveRockHitMs = -Infinity;
  private lastMansionHitMs = -Infinity;
  private lastRampExitMs = -Infinity;
  private lastSkywayExitMs = -Infinity;
  private lastCliffMartExitMs = -Infinity;
  private lastRampCrestBounceMs = -Infinity;
  private lastPlungerGateHitMs = -Infinity;
  private lastCenterPinHitMs = new Map<number, number>();
  private mansionBall: Matter.Body | null = null;
  private cameraFocusBallId: number | null = null;
  private firstSpinnerPassUsedThisBall = false;
  private spinnerPassChargeScale = 0.5;
  private dropBankResetTimerMs = 0;
  private rouletteItemShopQueued = false;
  private rouletteBossArenaQueued = false;
  private rouletteEvoModeQueued = false;
  private rouletteCatchQueued = false;
  private rouletteDeferredByCatch = false;
  private fireBossDeferredByCatch = false;
  private activeVolcanoOptions: readonly FireRouletteOption[] = FIRE_ROULETTE_OPTIONS;

  onOpenItemShop: (() => void) | null = null;
  onCloseItemShop: (() => void) | null = null;

  setOnOpenItemShop(cb: () => void): void {
    this.onOpenItemShop = cb;
  }

  setOnCloseItemShop(cb: () => void): void {
    this.onCloseItemShop = cb;
  }

  constructor(state: GameState, audio: RetroAudio, camera: Camera) {
    this.state = state;
    this.audio = audio;
    this.camera = camera;

    this.bossArena = new BossArenaEngine({
      onWarp: () => this.audio.playTableBossCue('warp', 'table2'),
      onBossHit: (_d, c, x, y) => {
        this.state.addScore(SCORE_VALUES.CAVE_BOSS_HIT, true, x, y, '#FFE066');
        this.state.shopStore.addCredits(CREDIT_REWARDS.CAVE_BOSS_HIT);
        this.audio.playTableBossCue(c ? 'crit' : 'hit', 'table2');
      },
      onGuardBlock: () => this.audio.playTableBossCue('guardBlock', 'table2'),
      onPillarShatter: () => this.audio.playTableBossCue('pillarShatter', 'table2'),
      onWhirlpoolSpawn: () => this.audio.playTableBossCue('hazardSpawn', 'table2'),
      onPowerSlamTelegraph: () => this.audio.playTableBossCue('telegraph', 'table2'),
      onPowerSlamSlam: () => this.audio.playTableBossCue('slam', 'table2'),
      onFlipperSwing: () => this.audio.playFlipperUp(),
      onFlipperRelease: () => this.audio.playFlipperDown(),
      onCenterPinHit: () => this.audio.playSlingshot(),
      onEnraged: () => {
        this.audio.setBossMusicEnraged(true);
        this.audio.playTableBossCue('enraged', 'table2');
      },
      onDrainPenalty: () => this.audio.playTilt(),
      onVictory: () => this.audio.playTableBossCue('victory', 'table2'),
      onTimeout: () => this.audio.playBallLost(false),
      onExitComplete: (result) => this.handleBossArenaExit(result),
      onShake: (i, d) => this.camera.triggerShake(i, d),
      onHaptic: (ms) => this.triggerHaptic(ms),
      onNudge: () => this.audio.playNudge(),
    });

    this.engine = Matter.Engine.create({
      gravity: { x: 0, y: this.tuning.gravityY, scale: 0.001 },
      positionIterations: PHYSICS_DEFAULTS.positionIterations,
      velocityIterations: PHYSICS_DEFAULTS.velocityIterations,
    });
    this.world = this.engine.world;

    this.buildOuterWallsAndArch();
    this.buildPlungerLaneAndGate();
    this.buildInlanesOutlanesAndApron();
    this.buildSlingshots();
    this.buildSlantBumpers();
    this.buildArcRolloverLanes();
    this.buildFireRolloverLanes();
    this.buildMagmaBumpers();
    this.buildDropNodeDropTargets();
    this.buildMansionAndLavaCave();
    this.buildCaveNodeampAndFlameSkyway();
    this.buildHeatSpinnerAndKickbacks();
    this.buildFlippers();
    this.buildCenterDrainPin();
    this.buildPrimaryBall();
    this.registerCollisions();
    this.syncHardwareMods();
    this.resetRampCrestGate();
  }

  isBossArenaActive(): boolean {
    return this.bossArena.isActive();
  }

  enterBossArena(): void {
    if (this.bossArena.isActive()) return;
    if (this.state.phase === 'GAME_OVER' || this.state.phase === 'BONUS_TALLY') return;
    this.rouletteDeferredByCatch = false;
    this.fireBossDeferredByCatch = false;
    this.stopFireCatch(false);
    this.resetVolcanoRoulette();
    this.resetDropNodeDen();
    this.clearExtraBalls();
    this.releaseGuidedRails();
    this.state.phase = 'PLAYING';
    this.plungerGateOpen = false;
    this.plungerGateBody.collisionFilter.mask = COLLISION_CATEGORY.BALL;
    this.audio.stopItemShopMusic();
    this.audio.startBossMusic('cave', false);
    this.bossArena.start(getBossArenaConfig('table2'), this.state.easyMode, {
      baseRadius: this.state.shopStore.getCenterPinRadius(),
      kickBonus: this.state.shopStore.getCenterPinKickBonus(),
      variantOddsMult: this.state.shopStore.getVariantOddsMultiplier(),
    }, this.state.ballColorIndex);
  }

  startCatchModeFromLure(): boolean {
    if (
      this.fireBoss.active ||
      this.bossArena.isActive() ||
      this.fireCatch.phase !== 'IDLE' ||
      this.state.upgradeModeActive
    ) {
      return false;
    }
    this.startFireCatchMode();
    return this.fireCatch.phase !== 'IDLE';
  }

  triggerTestCatchMode(): void {
    const fc = this.fireCatch;
    if (fc.phase === 'ACTIVE' && fc.spec) {
      fc.hits = fc.hitsRequired;
      fc.willCatch = true;
      fc.wobbleCount = 3;
      fc.wobblesDone = 0;
      fc.wobbleAngle = 0;
      fc.phase = 'WOBBLING';
      fc.phaseTimerMs = 0;
      fc.ballCaptured = true;
      fc.capturedBallBody = this.ball;
      this.ball.collisionFilter.mask = COLLISION_CATEGORY.WALL;
      Matter.Body.setPosition(this.ball, { x: fc.x, y: fc.y });
      Matter.Body.setVelocity(this.ball, { x: 0, y: 0 });
      Matter.Body.setAngularVelocity(this.ball, 0);
      if (this.balls[0]) {
        this.balls[0].prevX = fc.x;
        this.balls[0].prevY = fc.y;
      }
      this.audio.stopCaptureModeMusic();
      this.audio.setAmbientMusicDucked(true);
      this.audio.playPinballWobble();
      return;
    }
    if (
      this.state.phase === 'READY' ||
      this.state.phase === 'GAME_OVER' ||
      this.state.phase === 'BONUS_TALLY' ||
      this.isBallInPlungerLane()
    ) {
      if (this.state.phase === 'GAME_OVER' || this.state.phase === 'BONUS_TALLY') {
        this.restartGame();
      }
      this.state.phase = 'PLAYING';
      this.plungerGateOpen = false;
      this.plungerGateBody.collisionFilter.mask = COLLISION_CATEGORY.BALL;
      Matter.Body.setPosition(this.ball, { x: 140, y: 640 });
      Matter.Body.setVelocity(this.ball, { x: 1.2, y: -4.5 });
    }
    this.startFireCatchMode();
  }

  triggerTestWhirlpool(): void {
    this.debugTriggerRoulette();
  }

  get bottomLanes(): FireRolloverLane[] {
    return this.arcLanes;
  }

  getTelemetry(): TelemetrySnapshot {
    const pos = this.ball.position;
    const vel = this.ball.velocity;
    return {
      ballX: pos.x,
      ballY: pos.y,
      ballVx: vel.x,
      ballVy: vel.y,
      ballSpeed: Math.hypot(vel.x, vel.y),
      cameraY: this.camera.cameraY,
      onRamp: this.caveNodeamp.active || this.flameSkyway.active || this.cliffMartRamp.active,
      inPlungerLane: this.isBallInPlungerLane(),
      tiltMeter: this.state.tiltMeter,
      isTilted: this.state.isTilted,
      phase: this.state.phase,
    };
  }

  debugStartTableBoss1Boss(): void {
    this.debugStartFireBoss();
  }

  debugStartAbyssalBoss(): void {
    if (this.state.phase === 'GAME_OVER' || this.state.phase === 'BONUS_TALLY') {
      this.restartGame();
    }
    this.enterBossArena();
  }

  debugStartMultiball(): void {
    if (this.state.phase === 'READY' || this.state.phase === 'GAME_OVER' || this.state.phase === 'BONUS_TALLY') {
      if (this.state.phase !== 'READY') this.restartGame();
      this.state.phase = 'PLAYING';
      this.plungerGateOpen = false;
      this.plungerGateBody.collisionFilter.mask = COLLISION_CATEGORY.BALL;
      Matter.Body.setPosition(this.ball, { x: 140, y: 640 });
      Matter.Body.setVelocity(this.ball, { x: 1.5, y: -5.0 });
    }
    this.spawnMultiball();
  }

  debugStartFireBoss(species?: 't2_03' | 't2_13'): void {
    if (this.state.phase === 'READY' || this.state.phase === 'GAME_OVER' || this.state.phase === 'BONUS_TALLY') {
      if (this.state.phase !== 'READY') this.restartGame();
      this.state.phase = 'PLAYING';
      this.plungerGateOpen = false;
      this.plungerGateBody.collisionFilter.mask = COLLISION_CATEGORY.BALL;
      Matter.Body.setPosition(this.ball, { x: 140, y: 640 });
      Matter.Body.setVelocity(this.ball, { x: 1.2, y: -4.5 });
    }
    this.spawnFireBoss(species);
  }

  debugTriggerRoulette(): void {
    if (this.state.phase === 'GAME_OVER' || this.state.phase === 'BONUS_TALLY') {
      this.restartGame();
    }
    if (this.state.phase === 'READY') {
      this.state.phase = 'PLAYING';
      this.plungerGateOpen = false;
      this.plungerGateBody.collisionFilter.mask = COLLISION_CATEGORY.BALL;
    }
    this.stopFireCatch(false);
    this.clearExtraBalls();
    this.releaseGuidedRails();
    for (const lane of this.arcLanes) lane.lit = true;
    this.eruptionWheel.flashMs = 600;
    this.activateVolcanoRoulette();
    Matter.Body.setPosition(this.ball, { x: this.volcanoRoulette.x, y: this.volcanoRoulette.y + 12 });
    Matter.Body.setVelocity(this.ball, { x: 0, y: 0 });
  }

  getActiveVolcanoOptions(): readonly FireRouletteOption[] {
    return this.activeVolcanoOptions;
  }

  isBallInPlungerLane(): boolean {
    return this.isBodyInPlungerLane(this.ball);
  }

  private isBallHeldForCamera(body: Matter.Body): boolean {
    if (this.volcanoRoulette.ballCaptured && this.volcanoRoulette.ballBody === body) return true;
    if (this.fireCatch.ballCaptured && this.fireCatch.capturedBallBody === body) return true;
    if (this.dropNodeDen.ballInHole && this.dropNodeDen.ballBody === body) return true;
    if (
      this.lavaCave.ballBody === body &&
      (this.lavaCave.stage === 'swallow' || this.lavaCave.stage === 'charge')
    ) {
      return true;
    }
    if (this.volcanoCrater.active && this.volcanoCrater.ballBody === body) return true;
    if (this.mansionBall === body) return true;
    return false;
  }

  getCameraTarget(): CameraTarget {
    if (this.balls.length === 0) {
      this.cameraFocusBallId = this.ball?.id ?? null;
      return {
        position: this.ball.position,
        velocity: this.ball.velocity,
        isMultiball: false,
      };
    }
    const { target, focusId } = selectLowestBallCameraTarget(
      this.balls.map((inst) => ({
        id: inst.body.id,
        position: inst.body.position,
        velocity: inst.body.velocity,
        isHeld: this.isBallHeldForCamera(inst.body),
      })),
      this.cameraFocusBallId,
    );
    this.cameraFocusBallId = focusId;
    return target;
  }

  isBodyInPlungerLane(body: Matter.Body): boolean {
    return body.position.x > 316 && body.position.y > 165;
  }

  isBallElevated(body: Matter.Body): boolean {
    return (
      (this.caveNodeamp.active && this.caveNodeamp.ballBody === body) ||
      (this.flameSkyway.active && this.flameSkyway.ballBody === body) ||
      (this.cliffMartRamp.active && this.cliffMartRamp.ballBody === body) ||
      (this.volcanoCrater.active && this.volcanoCrater.ballBody === body) ||
      (this.volcanoRoulette.ballCaptured && this.volcanoRoulette.ballBody === body) ||
      (this.fireCatch.ballCaptured && this.fireCatch.capturedBallBody === body) ||
      (this.dropNodeDen.ballInHole && this.dropNodeDen.ballBody === body) ||
      (this.lavaCave.ballBody === body && (this.lavaCave.stage === 'swallow' || this.lavaCave.stage === 'charge'))
    );
  }

  isBallInAscentJetTube(): boolean {
    return this.caveNodeamp.active;
  }

  isBallInMagmaTunnel(body: Matter.Body): boolean {
    const r = this.caveNodeamp;
    return r.active && r.ballBody === body && r.u >= r.tunnelStartU + 0.02 && r.u <= 0.97;
  }

  getMagmaTunnelProgress(): number {
    const r = this.caveNodeamp;
    if (!r.active || r.u < r.tunnelStartU) return -1;
    const denom = Math.max(0.01, 1 - r.tunnelStartU);
    return Math.max(0, Math.min(1, (r.u - r.tunnelStartU) / denom));
  }

  syncHardwareMods(): void {
    this.bossArena.setBonusDamage(
      this.state.toolsetStore.getBossBonusDamage('table2') + this.state.tempBossBonusDamage,
    );
    const pinSpec = this.state.getEffectiveCenterPinSpec();
    const desiredRadius = pinSpec.radius;
    if (this.centerPin.radius !== desiredRadius || !this.centerPinBody) {
      if (this.centerPinBody) {
        Matter.World.remove(this.world, this.centerPinBody);
      }
      this.centerPin.radius = desiredRadius;
      this.centerPinBody = Matter.Bodies.circle(
        this.centerPin.x,
        this.centerPin.y,
        desiredRadius,
        {
          isStatic: true,
          restitution: this.state.easyMode ? 0.96 : 0.92,
          friction: 0.01,
          label: 'center-pin',
          collisionFilter: { category: COLLISION_CATEGORY.PLAYFIELD, mask: COLLISION_CATEGORY.BALL },
        },
      );
      Matter.World.add(this.world, this.centerPinBody);
    }
    if (this.rampCrestGateBody) {
      this.rampCrestGateBody.collisionFilter.mask = this.rampCrestGate.open ? 0 : COLLISION_CATEGORY.BALL;
    }
    this.state.itemShopOpen = this.rampCrestGate.open;
  }

  ejectFromItemShop(): void {
    this.exitItemShop();
  }

  exitItemShop(): void {
    if (this.state.phase !== 'ITEM_SHOP') return;
    this.state.phase = 'PLAYING';
    this.mansion.doorHits = 0;
    this.audio.stopItemShopMusic();
    const targetBall = this.mansionBall && this.balls.some((b) => b.body === this.mansionBall)
      ? this.mansionBall
      : this.ball;
    this.mansionBall = null;
    this.resetRampCrestGate();

    const vc = this.volcanoCrater;
    if (!vc.active) {
      vc.launchArmed = false;
      vc.active = true;
      vc.stage = 'approach';
      vc.stageElapsedMs = 0;
      vc.entryX = this.mansion.x + 12;
      vc.entryY = this.mansion.y - 16;
      vc.ballBody = targetBall;
      vc.rumbleMs = 0;
      vc.targetLaneIndex = Math.floor(Math.random() * 4);
      targetBall.collisionFilter.mask = 0;
      Matter.Body.setPosition(targetBall, { x: vc.entryX, y: vc.entryY });
      Matter.Body.setVelocity(targetBall, { x: 0, y: 0 });
      this.audio.playSkywayLaunch();
    } else {
      targetBall.collisionFilter.mask = BALL_COLLISION_MASK;
      Matter.Body.setPosition(targetBall, { x: this.mansion.x + 28, y: this.mansion.y + 34 });
      Matter.Body.setVelocity(targetBall, { x: 4.5, y: 5.5 });
    }
  }

  restartGame(): void {
    this.clearSavedRunState();
    this.resetRunPlayfield();
  }

  private resetRunPlayfield(): void {
    const wasArenaActive = this.bossArena.isActive();
    this.bossArena.abort();
    if (!wasArenaActive && this.fireBoss.active) {
      this.audio.stopBossMusic();
    }
    this.clearExtraBalls();
    this.releaseGuidedRails();
    this.onCloseItemShop?.();
    this.state.resetGame();
    this.state.activeTableId = 'table2';
    this.state.theme = 'table2';
    this.syncHardwareMods();
    this.caveNodeamp.climbs = 0;
    this.caveNodeamp.isKickerAlt = false;
    this.caveNodeamp.kickMs = 0;
    this.caveNodeamp.kickSparks = [];
    this.magmaSurge.flashMs = 0;
    this.magmaSurge.sparks = [];
    this.lastFlipperStrikeMs.clear();
    this.lastFlipperBodyStrikeMs.clear();
    this.slingshotChainCount = 0;
    this.lastAnySlingshotHitMs = -Infinity;
    this.lastSlantBumperHitMs.clear();
    this.slantChainCount = 0;
    this.lastAnySlantHitMs = -Infinity;
    this.slantResetTimerMs = 0;
    this.pendingSlantResolutions.length = 0;
    this.slantSparks.length = 0;
    for (const sb of this.slantBumpers) {
      sb.lit = false;
      sb.flashMs = 0;
      sb.recoilMs = 0;
    }
    this.flameSkyway.trips = 0;
    this.cliffMartRamp.flashMs = 0;
    this.lavaCave.hits = 0;
    this.lavaCave.caveNodeSpawns = 0;
    this.lavaCave.rockHits = 0;
    this.lavaCave.rockCrackFlashMs = 0;
    this.lavaCave.rockShakeMs = 0;
    this.lavaCave.rockBreakAnimMs = 0;
    this.lavaCave.rockShards = [];
    this.lavaCave.stage = 'idle';
    this.lavaCave.stageElapsedMs = 0;
    this.lavaCave.ballBody = null;
    this.lavaCave.sparks = [];
    if (this.lavaCaveSealBody) {
      this.lavaCaveSealBody.collisionFilter.mask = COLLISION_CATEGORY.BALL;
    }
    this.rouletteDeferredByCatch = false;
    this.fireBossDeferredByCatch = false;
    this.mansion.doorHits = 0;
    this.centerPin.flashMs = 0;
    this.lastCenterPinHitMs.clear();
    this.resetRampCrestGate();
    this.volcanoCrater.launchArmed = false;
    this.volcanoCrater.active = false;
    this.volcanoCrater.stage = 'idle';
    this.volcanoCrater.stageElapsedMs = 0;
    this.volcanoCrater.ballBody = null;
    this.volcanoCrater.rumbleMs = 0;
    this.volcanoCrater.eruptFlashMs = 0;
    this.kickerUnitTarget.hits = 0;
    this.kickerUnitTarget.flashMs = 0;
    this.kickerUnitTarget.recoilMs = 0;
    this.kickerUnitTarget.recoilX = 0;
    this.kickerUnitTarget.recoilY = 0;
    this.lastKickerUnitHitMs.clear();
    this.guardianNodeFrenzy.remainingMs = 0;
    this.guardianNodeFrenzy.durationMs = 12_000;
    this.guardianNodeFrenzy.phase = 'idle';
    this.guardianNodeFrenzy.phagliderAapsedMs = 0;
    this.guardianNodeFrenzy.hits = 0;
    this.guardianNodeFrenzy.scoreMult = 2;
    this.guardianNodeFrenzy.flashMs = 0;
    this.guardianNodeFrenzy.recoilMs = 0;
    this.guardianNodeFrenzy.recoilX = 0;
    this.guardianNodeFrenzy.recoilY = 0;
    this.lastGuardianNodeHitMs.clear();
    this.plungerGate.eyeBlinkMs = 0;
    this.plungerGate.sparks = [];
    this.fireBoss.active = false;
    this.fireBoss.timeRemainingMs = 0;
    this.fireBoss.flashMs = 0;
    this.fireBoss.recoilMs = 0;
    this.lastFireBossHitMs.clear();
    this.resetVolcanoRoulette();
    this.stopFireCatch(false);
    this.dropNodeCoveStallMs.clear();
    for (const lane of this.topLanes) lane.lit = false;
    for (const lane of this.arcLanes) lane.lit = false;
    this.activeRolloverSensors.clear();
    this.lastRolloverTriggerMs.clear();
    this.resetDropTargets();
    this.spawnBallInPlunger();
  }

  spawnBallInPlunger(): void {
    this.ballSaverAutoLaunchMs = 0;
    this.clearExtraBalls();
    this.releaseGuidedRails();
    this.resetVolcanoRoulette();
    this.dropNodeCoveStallMs.clear();
    this.firstSpinnerPassUsedThisBall = false;
    this.rescueBoost.launchedOnce = false;
    this.rescueBoost.armed = false;
    this.rescueBoost.orbActive = false;
    this.rescueBoost.trail = [];
    this.rescueBoost.splatMs = 0;
    this.rescueBoost.recoilMs = 0;
    this.plungerGateOpen = true;
    this.plungerGate.openProgress = 1;
    this.plungerGate.eyeBlinkMs = 0;
    this.plungerGate.sparks = [];
    this.plungerGateBody.collisionFilter.mask = 0;
    this.ball.collisionFilter.mask = BALL_COLLISION_MASK;
    this.volcanoCrater.launchArmed = false;
    this.volcanoCrater.active = false;
    this.volcanoCrater.stage = 'idle';
    this.volcanoCrater.stageElapsedMs = 0;
    this.volcanoCrater.ballBody = null;
    this.volcanoCrater.rumbleMs = 0;
    this.volcanoCrater.skillShotLaneIndex = Math.floor(Math.random() * 4);
    this.resetRampCrestGate();

    const spawnY = this.plunger.restingY - BALL_CONFIG.radius - 2;
    Matter.Body.setPosition(this.ball, { x: BALL_CONFIG.spawnX, y: spawnY });
    Matter.Body.setVelocity(this.ball, { x: 0, y: 0 });
    Matter.Body.setAngularVelocity(this.ball, 0);
    this.cameraFocusBallId = this.ball.id;
    resetBallRoll(this.ballRoll);
    this.ballRollPhase = 0;
    this.ballRollAngle = 0;
    if (this.balls[0]) {
      resetBallRoll(this.balls[0].roll);
      this.balls[0].rollPhase = 0;
      this.balls[0].rollAngle = 0;
      this.balls[0].prevX = BALL_CONFIG.spawnX;
      this.balls[0].prevY = spawnY;
    }
    this.state.phase = 'READY';
    this.setPlungerPull(0, false);
  }

  setFlipperPressed(side: 'left' | 'right', pressed: boolean): void {
    if (this.bossArena.isActive()) {
      if (side === 'left') this.bossArena.setLeftFlipper(pressed);
      else this.bossArena.setRightFlipper(pressed);
      return;
    }
    const f = side === 'left' ? this.leftFlipper : this.rightFlipper;
    const eff = this.state.isTilted ? false : pressed;
    if (eff && this.volcanoRoulette.phase === 'ROULETTE') {
      this.brakeVolcanoRoulette();
    }
    if (side === 'left') {
      this.midLeftFlipper.pressed = eff;
    } else {
      this.midRightFlipper.pressed = eff;
    }
    if (f.pressed === eff) return;
    f.pressed = eff;
    if (eff) {
      this.audio.playFlipperUp();
      this.triggerHaptic(14);
      // Rotate top F-I-R-E and lower A-P-E-X lanes on flipper press
      const lits = this.topLanes.map((l) => l.lit);
      for (let i = 0; i < this.topLanes.length; i++) {
        const src = side === 'left' ? (i + 1) % lits.length : (i - 1 + lits.length) % lits.length;
        this.topLanes[i].lit = lits[src];
      }
      const arcLits = this.arcLanes.map((l) => l.lit);
      for (let i = 0; i < this.arcLanes.length; i++) {
        const src =
          side === 'left' ? (i + 1) % arcLits.length : (i - 1 + arcLits.length) % arcLits.length;
        this.arcLanes[i].lit = arcLits[src];
      }
    } else {
      this.audio.playFlipperDown();
    }
  }

  setPlungerPull(ratio: number, dragging: boolean): void {
    if (this.ballSaverAutoLaunchMs > 0) return;
    if (this.rescueBoost.orbActive) return;
    if (dragging && this.rescueBoost.armed && this.isBallInPlungerLane()) {
      this.fireRescueBoost();
      return;
    }
    this.plunger.pullRatio = Math.max(0, Math.min(1, ratio));
    this.plunger.isDragging = dragging;
    if (dragging) this.plunger.springVelocity = 0;
    this.syncPlungerTipBody();
  }

  fireRescueBoost(): boolean {
    if (this.ballSaverAutoLaunchMs > 0) return false;
    if (!this.rescueBoost.armed || this.rescueBoost.orbActive || !this.isBallInPlungerLane()) return false;
    const oz = this.rescueBoost;
    oz.armed = false;
    oz.orbActive = true;
    oz.orbX = BALL_CONFIG.spawnX;
    oz.orbY = this.plunger.restingY - 8;
    oz.orbVy = -26;
    oz.trail = [];
    oz.recoilMs = 280;
    this.plunger.pullRatio = 0;
    this.plunger.isDragging = false;
    this.plunger.springVelocity = -18;
    this.audio.playRescueBoostFire();
    this.triggerHaptic(14);
    return true;
  }

  releasePlunger(): void {
    if (this.ballSaverAutoLaunchMs > 0) return;
    if (this.rescueBoost.orbActive || this.rescueBoost.recoilMs > 0) {
      this.plunger.pullRatio = 0;
      this.plunger.isDragging = false;
      return;
    }
    const power = Math.max(this.plunger.pullRatio, Math.max(0, this.plunger.visualPullRatio));
    this.plunger.pullRatio = 0;
    this.plunger.isDragging = false;
    this.plunger.springVelocity = -(10.5 + power * 14.0);

    if (!this.isBallInPlungerLane() || power < 0.06) {
      Matter.Body.setPosition(this.plungerTipBody, { x: BALL_CONFIG.spawnX, y: this.plunger.restingY + 8 });
      return;
    }
    if (this.state.phase === 'GAME_OVER' || this.state.phase === 'BONUS_TALLY') return;

    this.state.phase = 'PLAYING';
    const launchY = Math.min(this.ball.position.y, this.plunger.restingY - BALL_CONFIG.radius - 2);
    Matter.Body.setPosition(this.ball, { x: BALL_CONFIG.spawnX, y: launchY });
    Matter.Body.setPosition(this.plungerTipBody, {
      x: BALL_CONFIG.spawnX,
      y: this.plunger.restingY + 8 + this.plunger.maxPullPx,
    });

    const impulse = Math.min(PHYSICS_DEFAULTS.plungerMaxImpulse, 10.2 + power * (22.8 - 10.2));
    Matter.Body.setVelocity(this.ball, { x: 0, y: -impulse });
    this.plunger.blastMs = 240;
    this.plunger.blastPower = power;
    this.volcanoCrater.lastLaunchPower = power;
    this.volcanoCrater.targetLaneIndex = this.getVolcanoLaneForPower(power);
    this.volcanoCrater.launchArmed = true;
    this.rescueBoost.launchedOnce = true;
    this.rescueBoost.armed = false;
    this.audio.playPlungerLaunch(power);
    this.camera.triggerShake(power > 0.65 ? 1.5 : 1, 75);
    this.state.armSkillShot();
  }

  applyNudge(dirX: number, dirY: number): void {
    if (this.bossArena.isActive()) {
      if (this.state.isRoeEnforced() && this.state.registerNudge()) {
        this.audio.playTilt();
        this.bossArena.setLeftFlipper(false);
        this.bossArena.setRightFlipper(false);
        this.camera.triggerShake(NUDGE_CONFIG.tiltShakeIntensity, NUDGE_CONFIG.tiltShakeDurationMs);
        this.triggerHaptic(NUDGE_CONFIG.tiltHapticMs);
        return;
      }
      if (!this.state.isTilted) {
        this.bossArena.applyNudge(dirX, dirY);
      }
      return;
    }
    if (this.state.phase !== 'PLAYING' || this.isBallInPlungerLane() || this.state.isTilted) return;
    if (this.nudgeCooldownMs > 0) return;
    this.nudgeCooldownMs = NUDGE_CONFIG.cooldownMs;
    const tilted = this.state.registerNudge();
    if (tilted) {
      this.audio.playTilt();
      this.leftFlipper.pressed = false;
      this.rightFlipper.pressed = false;
      this.midLeftFlipper.pressed = false;
      this.midRightFlipper.pressed = false;
      this.camera.triggerShake(NUDGE_CONFIG.tiltShakeIntensity, NUDGE_CONFIG.tiltShakeDurationMs);
      this.triggerHaptic(NUDGE_CONFIG.tiltHapticMs);
      return;
    }
    const mag = Math.hypot(dirX, dirY) || 1;
    const nx = dirX / mag;
    const ny = dirY / mag;
    for (const bInst of this.balls) {
      if (this.isBallElevated(bInst.body) || this.isBodyInPlungerLane(bInst.body)) continue;
      Matter.Body.setVelocity(bInst.body, {
        x: bInst.body.velocity.x + nx * NUDGE_CONFIG.impulseX,
        y: bInst.body.velocity.y + ny * NUDGE_CONFIG.impulseY + NUDGE_CONFIG.upwardBias,
      });
    }
    this.state.nudgeFlashMs = NUDGE_CONFIG.flashMs;
    this.audio.playNudge();
    this.camera.triggerShake(NUDGE_CONFIG.shakeIntensity, NUDGE_CONFIG.shakeDurationMs);
    this.triggerHaptic(NUDGE_CONFIG.hapticMs);
  }

  step(fixedDtMs: number): void {
    if (this.state.phase === 'ITEM_SHOP' || this.state.phase === 'PAUSED') return;
    if (this.bossArena.isActive()) {
      this.bossArena.step(
        fixedDtMs,
        this.state.getBallShotScale(),
        this.state.easyMode,
        this.state.getBallSpeedScale(),
        this.state.ballColorIndex,
      );
      return;
    }

    this.simTimeMs += fixedDtMs;
    const dtSec = fixedDtMs / 1000;
    this.engine.gravity.y = this.tuning.gravityY;
    if (this.nudgeCooldownMs > 0) this.nudgeCooldownMs = Math.max(0, this.nudgeCooldownMs - fixedDtMs);
    if (this.guardianNodeFrenzy.phase === 'emerge') {
      this.guardianNodeFrenzy.phagliderAapsedMs += fixedDtMs;
      this.guardianNodeFrenzy.remainingMs = Math.max(0, this.guardianNodeFrenzy.remainingMs - fixedDtMs);
      if (this.guardianNodeFrenzy.phagliderAapsedMs >= this.guardianNodeFrenzy.emergeDurationMs) {
        this.guardianNodeFrenzy.phase = 'active';
        this.guardianNodeFrenzy.phagliderAapsedMs = 0;
      }
    } else if (this.guardianNodeFrenzy.phase === 'active') {
      this.guardianNodeFrenzy.phagliderAapsedMs += fixedDtMs;
      this.guardianNodeFrenzy.remainingMs = Math.max(0, this.guardianNodeFrenzy.remainingMs - fixedDtMs);
      if (this.guardianNodeFrenzy.remainingMs <= 0) {
        this.guardianNodeFrenzy.phase = 'vanish';
        this.guardianNodeFrenzy.phagliderAapsedMs = 0;
      }
    } else if (this.guardianNodeFrenzy.phase === 'vanish') {
      this.guardianNodeFrenzy.phagliderAapsedMs += fixedDtMs;
      if (this.guardianNodeFrenzy.phagliderAapsedMs >= this.guardianNodeFrenzy.vanishDurationMs) {
        this.guardianNodeFrenzy.phase = 'idle';
        this.guardianNodeFrenzy.phagliderAapsedMs = 0;
        this.guardianNodeFrenzy.durationMs = 12_000;
        this.guardianNodeFrenzy.hits = 0;
        this.guardianNodeFrenzy.scoreMult = 2;
        this.guardianNodeFrenzy.flashMs = 0;
        this.guardianNodeFrenzy.recoilMs = 0;
        this.resetDropTargets();
        this.audio.playDropTargetHit();
      }
    } else if (this.guardianNodeFrenzy.remainingMs > 0) {
      this.guardianNodeFrenzy.remainingMs = Math.max(0, this.guardianNodeFrenzy.remainingMs - fixedDtMs);
    }

    if (this.state.getEffectiveCenterPinSpec().radius !== this.centerPin.radius) {
      this.syncHardwareMods();
    }

    // Decay visual flashes
    for (const b of this.bumpers) if (b.flashMs > 0) b.flashMs = Math.max(0, b.flashMs - fixedDtMs);
    for (const s of this.slingshots) {
      if (s.flashMs > 0) s.flashMs = Math.max(0, s.flashMs - fixedDtMs);
      if (s.flexMs > 0) s.flexMs = Math.max(0, s.flexMs - fixedDtMs);
    }
    for (const sb of this.slantBumpers) {
      if (sb.flashMs > 0) sb.flashMs = Math.max(0, sb.flashMs - fixedDtMs);
      if (sb.recoilMs > 0) sb.recoilMs = Math.max(0, sb.recoilMs - fixedDtMs);
    }
    if (this.slantResetTimerMs > 0) {
      this.slantResetTimerMs = Math.max(0, this.slantResetTimerMs - fixedDtMs);
      if (this.slantResetTimerMs <= 0) {
        for (const sb of this.slantBumpers) sb.lit = false;
      }
    }
    if (this.slantSparks.length > 0) {
      const sStep = fixedDtMs / 16.666;
      for (let i = this.slantSparks.length - 1; i >= 0; i--) {
        const sp = this.slantSparks[i];
        sp.x += sp.vx * sStep;
        sp.y += sp.vy * sStep;
        sp.vx *= Math.pow(0.94, sStep);
        sp.vy = sp.vy * Math.pow(0.95, sStep) + 0.035 * sStep;
        sp.lifeMs -= fixedDtMs;
        if (sp.lifeMs <= 0) this.slantSparks.splice(i, 1);
      }
    }
    for (const d of this.dropTargets) {
      if (d.flashMs > 0) d.flashMs = Math.max(0, d.flashMs - fixedDtMs);
      const targetArc = d.isDown ? 0 : 1;
      if (d.arcProgress > targetArc) {
        d.arcProgress = Math.max(targetArc, d.arcProgress - fixedDtMs * 0.0085);
      } else if (d.arcProgress < targetArc) {
        d.arcProgress = Math.min(targetArc, d.arcProgress + fixedDtMs * 0.0085);
      }
    }
    for (const l of this.topLanes) if (l.flashMs > 0) l.flashMs = Math.max(0, l.flashMs - fixedDtMs);
    for (const p of this.arcLanes) if (p.flashMs > 0) p.flashMs = Math.max(0, p.flashMs - fixedDtMs);
    for (const k of this.kickbacks) if (k.flashMs > 0) k.flashMs = Math.max(0, k.flashMs - fixedDtMs);
    if (this.centerPin.flashMs > 0) this.centerPin.flashMs = Math.max(0, this.centerPin.flashMs - fixedDtMs);
    if (this.mansion.flashMs > 0) this.mansion.flashMs = Math.max(0, this.mansion.flashMs - fixedDtMs);
    if (this.volcanoCrater.eruptFlashMs > 0) {
      this.volcanoCrater.eruptFlashMs = Math.max(0, this.volcanoCrater.eruptFlashMs - fixedDtMs);
    }
    if (this.lavaCave.flashMs > 0) this.lavaCave.flashMs = Math.max(0, this.lavaCave.flashMs - fixedDtMs);
    if (this.caveNodeamp.flashMs > 0) this.caveNodeamp.flashMs = Math.max(0, this.caveNodeamp.flashMs - fixedDtMs);
    if (this.caveNodeamp.kickMs > 0) this.caveNodeamp.kickMs = Math.max(0, this.caveNodeamp.kickMs - fixedDtMs);
    if (this.caveNodeamp.kickSparks.length > 0) {
      const kStep = fixedDtMs / 16.666;
      for (let i = this.caveNodeamp.kickSparks.length - 1; i >= 0; i--) {
        const sp = this.caveNodeamp.kickSparks[i];
        sp.x += sp.vx * kStep;
        sp.y += sp.vy * kStep;
        sp.vx *= Math.pow(0.95, kStep);
        sp.vy *= Math.pow(0.96, kStep);
        sp.lifeMs -= fixedDtMs;
        if (sp.lifeMs <= 0) this.caveNodeamp.kickSparks.splice(i, 1);
      }
    }
    if (this.magmaSurge.flashMs > 0) this.magmaSurge.flashMs = Math.max(0, this.magmaSurge.flashMs - fixedDtMs);
    if (this.magmaSurge.sparks.length > 0) {
      const mStep = fixedDtMs / 16.666;
      for (let i = this.magmaSurge.sparks.length - 1; i >= 0; i--) {
        const sp = this.magmaSurge.sparks[i];
        sp.x += sp.vx * mStep;
        sp.y += sp.vy * mStep;
        sp.vx *= Math.pow(0.95, mStep);
        sp.vy += 0.04 * mStep;
        sp.lifeMs -= fixedDtMs;
        if (sp.lifeMs <= 0) this.magmaSurge.sparks.splice(i, 1);
      }
    }
    if (this.flameSkyway.flashMs > 0) this.flameSkyway.flashMs = Math.max(0, this.flameSkyway.flashMs - fixedDtMs);
    if (this.cliffMartRamp.flashMs > 0) this.cliffMartRamp.flashMs = Math.max(0, this.cliffMartRamp.flashMs - fixedDtMs);
    if (this.heatSpinner.flashMs > 0) this.heatSpinner.flashMs = Math.max(0, this.heatSpinner.flashMs - fixedDtMs);
    if (this.eruptionWheel.flashMs > 0) this.eruptionWheel.flashMs = Math.max(0, this.eruptionWheel.flashMs - fixedDtMs);
    this.eruptionWheel.angleRad += dtSec * 0.65;

    if (this.dropBankResetTimerMs > 0) {
      this.dropBankResetTimerMs -= fixedDtMs;
      if (this.dropBankResetTimerMs <= 0) this.resetDropTargets();
    }

    this.updateBallSaverAutoLaunch(fixedDtMs);
    this.updatePlungerSpring(fixedDtMs);
    const prevLeftAngle = this.leftFlipper.currentAngle;
    const prevRightAngle = this.rightFlipper.currentAngle;
    const prevMidLeftAngle = this.midLeftFlipper.currentAngle;
    const prevMidRightAngle = this.midRightFlipper.currentAngle;
    this.updateFlipper(this.leftFlipper);
    this.updateFlipper(this.rightFlipper);
    this.updateFlipper(this.midLeftFlipper);
    this.updateFlipper(this.midRightFlipper);
    this.updateHeatSpinner(fixedDtMs);

    const prevPositions = new Map<number, { x: number; y: number }>();
    let hasFreeBall = false;
    for (const bInst of this.balls) {
      prevPositions.set(bInst.body.id, { x: bInst.body.position.x, y: bInst.body.position.y });
      if (!this.isBallElevated(bInst.body)) hasFreeBall = true;
    }

    if (hasFreeBall) {
      Matter.Engine.update(this.engine, fixedDtMs);
      if (this.pendingSlantResolutions.length > 0) {
        for (const res of this.pendingSlantResolutions) {
          if (this.isBallElevated(res.body)) continue;
          if (res.pos) Matter.Body.setPosition(res.body, res.pos);
          Matter.Body.setVelocity(res.body, res.vel);
        }
        this.pendingSlantResolutions.length = 0;
      }
      for (const bInst of this.balls) {
        if (this.isBallElevated(bInst.body)) continue;
        const prev = prevPositions.get(bInst.body.id);
        const px = prev?.x ?? bInst.body.position.x;
        const py = prev?.y ?? bInst.body.position.y;
        this.guardBallAgainstFlipper(bInst.body, this.leftFlipper, px, py, prevLeftAngle);
        this.guardBallAgainstFlipper(bInst.body, this.rightFlipper, px, py, prevRightAngle);
        this.guardBallAgainstFlipper(bInst.body, this.midLeftFlipper, px, py, prevMidLeftAngle);
        this.guardBallAgainstFlipper(bInst.body, this.midRightFlipper, px, py, prevMidRightAngle);
      }
    }

    this.updateGuidedRails(fixedDtMs);
    this.updateVolcanoCrater(fixedDtMs);
    this.updateLavaCave(fixedDtMs);
    this.updateDropNodeDen(fixedDtMs);
    this.updateRampCrestGate(fixedDtMs);

    // Lower-playfield approach damper + max speed clamp + rolling kinematics for ALL balls
    const approachDamper = this.state.getApproachDamper();
    for (const bInst of this.balls) {
      const body = bInst.body;
      const guided = this.isBallElevated(body);
      if (!guided) {
        let vx = body.velocity.x;
        let vy = body.velocity.y;
        if (
          !this.isBodyInPlungerLane(body) &&
          body.position.y > approachDamper.triggerY &&
          vy > approachDamper.maxVy
        ) {
          vy *= approachDamper.damping;
          Matter.Body.setVelocity(body, { x: vx, y: vy });
        }
        const spd = Math.hypot(vx, vy);
        if (spd > BALL_CONFIG.maxSpeed) {
          const k = BALL_CONFIG.maxSpeed / spd;
          Matter.Body.setVelocity(body, { x: vx * k, y: vy * k });
        }
      }

      const dx = body.position.x - bInst.prevX;
      const dy = body.position.y - bInst.prevY;
      bInst.prevX = body.position.x;
      bInst.prevY = body.position.y;
      stepBallRoll(
        bInst.roll,
        dx,
        dy,
        BALL_CONFIG.radius,
        guided ? undefined : Math.hypot(body.velocity.x, body.velocity.y),
      );
    }
    if (this.balls[0]) {
      copyBallRoll(this.ballRoll, this.balls[0].roll);
      this.ballRollPhase = this.balls[0].rollPhase;
      this.ballRollAngle = this.balls[0].rollAngle;
    }

    // Resume deferred Core Roulette or Skyway Boss once Upgrade Mode & Capture Mode are clear
    if (
      !this.state.upgradeModeActive &&
      this.fireCatch.phase === 'IDLE' &&
      this.state.phase === 'PLAYING' &&
      !this.bossArena.isActive()
    ) {
      if (this.rouletteDeferredByCatch) {
        this.rouletteDeferredByCatch = false;
        if (this.volcanoRoulette.phase === 'IDLE') {
          this.eruptionWheel.flashMs = 600;
          this.state.awardArcVolcanoOpen(161, 472);
          this.audio.playTopLanesComplete();
          this.activateVolcanoRoulette();
        }
      } else if (this.fireBossDeferredByCatch) {
        this.fireBossDeferredByCatch = false;
        if (!this.fireBoss.active) {
          this.spawnFireBoss();
        }
      }
    }

    // Patrolling TableBoss2 / rare CrestNode Skyway Boss, Center Core Roulette, Wild Fire Capture Mode & KickerUnit/GuardianNode targets
    this.updateFireBoss(fixedDtMs);
    this.updateVolcanoRoulette(fixedDtMs);
    this.updateFireCatch(fixedDtMs);
    this.updateKickerUnitAndGuardianNodeHits(fixedDtMs);

    // Plunger tip restore & strict one-way GateCrest Blast-Door latch (never re-opens mid-play)
    if (!this.plunger.isDragging && this.ball.position.y < this.plunger.restingY - 22) {
      if (this.plungerTipBody.position.y > this.plunger.restingY + 9) {
        Matter.Body.setPosition(this.plungerTipBody, { x: BALL_CONFIG.spawnX, y: this.plunger.restingY + 8 });
      }
    }
    if (this.plungerGateOpen && this.ball.position.x < 306 && this.ball.position.y < 175) {
      this.plungerGateOpen = false;
      this.plungerGateBody.collisionFilter.mask = COLLISION_CATEGORY.BALL;
    }
    if (this.plungerGateOpen) {
      this.plungerGate.openProgress = Math.min(1, this.plungerGate.openProgress + dtSec * 6.5);
    } else if (this.plungerGate.openProgress > 0) {
      this.plungerGate.openProgress = Math.max(0, this.plungerGate.openProgress - dtSec * 12);
      if (this.plungerGate.openProgress === 0) {
        this.plungerGate.snapRecoilMs = 220;
        this.plungerGate.eyeBlinkMs = 260;
        this.spawnPlungerGateSparks(345, 148, 4, false);
        this.audio.playShellSnap(false);
      }
    }
    if (this.plungerGate.snapRecoilMs > 0) this.plungerGate.snapRecoilMs = Math.max(0, this.plungerGate.snapRecoilMs - fixedDtMs);
    if (this.plungerGate.flashMs > 0) this.plungerGate.flashMs = Math.max(0, this.plungerGate.flashMs - fixedDtMs);
    if (this.plungerGate.eyeBlinkMs > 0) this.plungerGate.eyeBlinkMs = Math.max(0, this.plungerGate.eyeBlinkMs - fixedDtMs);
    if (this.plungerGate.sparks.length > 0) {
      const sparkStep = fixedDtMs / 16.666;
      for (let i = this.plungerGate.sparks.length - 1; i >= 0; i--) {
        const sp = this.plungerGate.sparks[i];
        sp.x += sp.vx * sparkStep;
        sp.y += sp.vy * sparkStep;
        sp.vy += 0.08 * sparkStep;
        sp.lifeMs -= fixedDtMs;
        if (sp.lifeMs <= 0) this.plungerGate.sparks.splice(i, 1);
      }
    }

    // PlungerUnit Ember mid-air intercept update
    this.updateEmberIntercept(fixedDtMs, dtSec);

    // Multi-ball aware drain check: only end turn when the LAST ball drains
    for (let i = this.balls.length - 1; i >= 0; i--) {
      const bInst = this.balls[i];
      if (!this.isBodyInPlungerLane(bInst.body) && bInst.body.position.y > WORLD_HEIGHT - 4) {
        if (this.balls.length > 1) {
          this.removeBallAt(i);
        } else {
          this.handleDrain();
          break;
        }
      }
    }
  }

  getMissionFeatureAnchors(kind: PinballTargetKind): MissionFeatureAnchor[] {
    switch (kind) {
      case 'rollovers': {
        const unlit = this.topLanes.filter((l) => !l.lit);
        const list = unlit.length > 0 ? unlit : this.topLanes;
        return list.map((l) => ({ x: l.x, y: l.y, radius: 14, arrowDir: 'down' as const }));
      }
      case 'drop_targets': {
        const up = this.dropTargets.filter((d) => !d.isDown);
        const list = up.length > 0 ? up : this.dropTargets;
        return list.map((d) => ({ x: d.x, y: d.y, radius: 15, arrowDir: 'right' as const }));
      }
      case 'spinner_orbit':
        return [{ x: this.heatSpinner.x, y: this.heatSpinner.y, radius: 20, arrowDir: 'down' }];
      case 'ramp':
        return [{ x: this.caveNodeamp.path[0]?.x ?? 206, y: this.caveNodeamp.path[0]?.y ?? 348, radius: 20, arrowDir: 'up' }];
      case 'skyway_ramp':
        return [{ x: this.flameSkyway.path[0]?.x ?? 76, y: this.flameSkyway.path[0]?.y ?? 256, radius: 20, arrowDir: 'up' }];
      case 'bumpers':
        return this.bumpers.map((b) => ({ x: b.x, y: b.y, radius: b.radius + 4, arrowDir: 'down' as const }));
      case 'center_pocket':
        return [
          { x: this.volcanoRoulette.x, y: this.volcanoRoulette.y, radius: 22, arrowDir: 'down' },
          { x: this.lavaCave.x, y: this.lavaCave.y, radius: 18, arrowDir: 'left' },
        ];
      case 'armory_door':
        return [{ x: this.mansion.x, y: this.mansion.y, radius: 22, arrowDir: 'down' }];
      case 'capture_or_boss':
        if (this.fireCatch.phase !== 'IDLE') {
          return [{ x: this.fireCatch.x, y: this.fireCatch.y, radius: 26, arrowDir: 'down' }];
        }
        if (this.fireBoss.active) {
          return [{ x: this.fireBoss.x, y: this.fireBoss.y, radius: 26, arrowDir: 'down' }];
        }
        return [
          { x: this.flameSkyway.path[0]?.x ?? 76, y: this.flameSkyway.path[0]?.y ?? 256, radius: 20, arrowDir: 'up' },
          { x: this.caveNodeamp.path[0]?.x ?? 206, y: this.caveNodeamp.path[0]?.y ?? 348, radius: 20, arrowDir: 'up' },
        ];
    }
  }

  saveRunState(_tableId: TableSlotId = 'table2'): void {
    if (!this.state.hasActiveRunToSave()) return;
    try {
      const payload = {
        score: this.state.score,
        ballNumber: this.state.ballNumber,
        ballsTotal: this.state.ballsTotal,
        multiplier: this.state.multiplier,
        ballColorIndex: this.state.ballColorIndex,
        ballColorMultiplier: this.state.ballColorMultiplier,
        spinnerCharge: this.state.spinnerCharge,
        powerBoostActive: this.state.powerBoostActive,
        creditBoostActive: this.state.creditBoostActive,
        guaranteedCaptureActive: this.state.guaranteedCaptureActive,
        ballSaverRemainingMs: this.state.ballSaverRemainingMs,
        runConsumablePurchases: { ...this.state.runConsumablePurchases },
        lavaCaveHits: this.lavaCave.hits,
        caveNodeSpawns: this.lavaCave.caveNodeSpawns,
        lavaCaveRockHits: this.lavaCave.rockHits,
        rampClimbs: this.caveNodeamp.climbs,
        mansionDoorHits: this.mansion.doorHits,
        rampCrestBerries: this.rampCrestGate.berriesCollected,
        cptMission: this.state.mission.serialize(),
        fieldGear: this.state.serializeFieldGear(),
      };
      window.localStorage.setItem(FIRE_SAVE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage errors
    }
  }

  getSavedRunSummary(_tableId: TableSlotId = 'table2'): SavedRunPreview | null {
    try {
      const raw = window.localStorage.getItem(FIRE_SAVE_KEY);
      if (!raw) return null;
      const data = JSON.parse(raw) as unknown;
      if (!isPlainObject(data)) return null;
      if (typeof data.score !== 'number' || !Number.isFinite(data.score)) return null;
      if (typeof data.ballNumber !== 'number' || !Number.isFinite(data.ballNumber)) return null;
      const ballsTotal = safeInt(data.ballsTotal, 1, 20, GAME_RULES.INITIAL_BALLS);
      return {
        score: safeInt(data.score, 0, 999_999_999, 0),
        ballNumber: safeInt(data.ballNumber, 1, ballsTotal, 1),
        ballsTotal,
      };
    } catch {
      return null;
    }
  }

  loadSavedRunState(_tableId: TableSlotId = 'table2'): boolean {
    try {
      const raw = window.localStorage.getItem(FIRE_SAVE_KEY);
      if (!raw) return false;
      const data = JSON.parse(raw) as unknown;
      if (!isPlainObject(data)) return false;
      this.resetRunPlayfield();
      const ballsTotal = safeInt(data.ballsTotal, 1, 20, GAME_RULES.INITIAL_BALLS);
      this.state.score = safeInt(data.score, 0, 999_999_999, 0);
      this.state.ballsTotal = ballsTotal;
      this.state.ballNumber = safeInt(data.ballNumber, 1, ballsTotal, 1);
      this.state.multiplier = safeInt(data.multiplier, 1, GAME_RULES.MAX_MULTIPLIER, 1);
      if (data.cptMission) {
        this.state.mission.hydrate(data.cptMission);
      }
      if (data.fieldGear) {
        this.state.hydrateFieldGear(data.fieldGear);
      }
      this.state.ballColorIndex = safeInt(data.ballColorIndex, 0, 3, 0);
      const fallbackBallMult = Math.min(GAME_RULES.MAX_MULTIPLIER, this.state.ballColorIndex + 1);
      this.state.ballColorMultiplier = safeInt(
        data.ballColorMultiplier,
        1,
        GAME_RULES.MAX_MULTIPLIER,
        fallbackBallMult,
      );
      const validConsumableIds = new Set<string>(CONSUMABLE_CATALOG.map((c) => c.id));
      this.state.spinnerCharge = safeFloat(data.spinnerCharge, 0, 100, 0);
      this.state.powerBoostActive = safeBool(data.powerBoostActive, false);
      this.state.creditBoostActive = safeBool(data.creditBoostActive, false);
      this.state.guaranteedCaptureActive = safeBool(data.guaranteedCaptureActive, false);
      this.state.shopStore.setTemporaryCreditMultiplier(this.state.creditBoostActive ? 2 : 1);
      if (data.ballSaverRemainingMs !== undefined) {
        this.state.ballSaverRemainingMs = safeFloat(data.ballSaverRemainingMs, 0, 60_000, 0);
      }
      this.state.runConsumablePurchases = sanitizeConsumablePurchases(
        data.runConsumablePurchases,
        validConsumableIds,
      );
      this.lavaCave.hits = safeInt(data.lavaCaveHits, 0, 20, 0);
      this.lavaCave.caveNodeSpawns = safeInt(data.caveNodeSpawns, 0, 20, 0);
      this.lavaCave.rockHits = safeInt(data.lavaCaveRockHits, 0, this.lavaCave.rockHitsRequired, 0);
      if (this.lavaCaveSealBody) {
        this.lavaCaveSealBody.collisionFilter.mask =
          this.lavaCave.rockHits < this.lavaCave.rockHitsRequired ? COLLISION_CATEGORY.BALL : 0;
      }
      this.caveNodeamp.climbs = safeInt(data.rampClimbs, 0, 20, 0);
      this.mansion.doorHits = safeInt(data.mansionDoorHits, 0, 2, 0);
      const berries = safeInt(data.rampCrestBerries, 0, this.rampCrestGate.berriesRequired, 0);
      this.rampCrestGate.berriesCollected = berries;
      this.rampCrestGate.open = berries >= this.rampCrestGate.berriesRequired;
      this.rampCrestGate.openProgress = this.rampCrestGate.open ? 1 : 0;
      if (this.rampCrestGate.open) {
        this.rampCrestGate.activeBerry = null;
      } else {
        this.spawnNextFireBerry();
      }
      this.syncHardwareMods();
      return true;
    } catch {
      return false;
    }
  }

  clearSavedRunState(): void {
    try {
      window.localStorage.removeItem(FIRE_SAVE_KEY);
    } catch {
      // Ignore
    }
  }

  private handleDrain(): void {
    if (this.state.canSaveBall()) {
      this.audio.playBallSaved();
      this.camera.triggerShake(1.5, 95);
      this.triggerHaptic(20);
      this.state.showBanner('BALL SAVED!', 'COIL AUTO-LAUNCH!', PALETTE.WHITE, '#FF9F1C', 1600);
      this.spawnBallInPlunger();
      this.state.phase = 'PLAYING';
      this.ballSaverAutoLaunchMs = GAME_RULES.BALL_SAVER_AUTO_LAUNCH_MS;
      return;
    }
    const res = this.state.onBallDrain();
    for (const p of this.arcLanes) p.lit = false;
    this.activeRolloverSensors.clear();
    if (this.guardianNodeFrenzy.phase !== 'idle' || this.guardianNodeFrenzy.remainingMs > 0) {
      this.guardianNodeFrenzy.remainingMs = 0;
      this.guardianNodeFrenzy.durationMs = 12_000;
      this.guardianNodeFrenzy.phase = 'idle';
      this.guardianNodeFrenzy.phagliderAapsedMs = 0;
      this.guardianNodeFrenzy.hits = 0;
      this.guardianNodeFrenzy.scoreMult = 2;
      this.guardianNodeFrenzy.flashMs = 0;
      this.guardianNodeFrenzy.recoilMs = 0;
      this.resetDropTargets();
    }
    if (this.fireBoss.active) {
      this.audio.stopBossMusic();
    }
    this.fireBoss.active = false;
    this.rouletteDeferredByCatch = false;
    this.fireBossDeferredByCatch = false;
    this.resetVolcanoRoulette();
    this.stopFireCatch(false);
    if (res.gameOver) {
      this.clearSavedRunState();
    }
    this.audio.playBallLost(res.gameOver);
    this.camera.triggerShake(2, 120);
  }

  private createBallBody(x: number, y: number): Matter.Body {
    return Matter.Bodies.circle(x, y, BALL_CONFIG.radius, {
      label: 'pinball',
      restitution: BALL_CONFIG.restitution,
      friction: BALL_CONFIG.friction,
      frictionAir: BALL_CONFIG.frictionAir,
      density: BALL_CONFIG.density,
      collisionFilter: {
        category: COLLISION_CATEGORY.BALL,
        mask: BALL_COLLISION_MASK,
      },
    });
  }

  private spawnMultiball(): void {
    if (this.balls.length >= 2) return;
    const spawnX = this.lavaCave.x + 8;
    const spawnY = this.lavaCave.y + 18;
    const body = this.createBallBody(spawnX, spawnY);
    Matter.World.add(this.world, body);
    Matter.Body.setVelocity(body, { x: 4.8, y: 5.4 });
    this.balls.push({
      body,
      roll: createBallRoll(),
      rollPhase: 0,
      rollAngle: 0,
      prevX: spawnX,
      prevY: spawnY,
    });
    this.lavaCave.flashMs = 360;
    this.state.ballSaverRemainingMs = Math.max(this.state.ballSaverRemainingMs, 6000);
    this.audio.playMultiballLaunch('table2');
    this.camera.triggerShake(3.0, 180);
    this.triggerHaptic(32);
    this.state.showBanner('C2 MULTIBALL!', '2-BALL EXPLOIT!', PALETTE.WHITE, '#F2643B', 2200);
  }

  private removeBallAt(index: number): void {
    const [removed] = this.balls.splice(index, 1);
    if (!removed) return;
    if (this.caveNodeamp.ballBody === removed.body) {
      this.caveNodeamp.active = false;
      this.caveNodeamp.ballBody = null;
    }
    if (this.flameSkyway.ballBody === removed.body) {
      this.flameSkyway.active = false;
      this.flameSkyway.ballBody = null;
    }
    if (this.cliffMartRamp.ballBody === removed.body) {
      this.cliffMartRamp.active = false;
      this.cliffMartRamp.ballBody = null;
    }
    if (this.lavaCave.ballBody === removed.body) {
      this.lavaCave.stage = 'idle';
      this.lavaCave.stageElapsedMs = 0;
      this.lavaCave.ballBody = null;
    }
    if (this.dropNodeDen.ballBody === removed.body) {
      this.resetDropNodeDen();
    }
    this.dropNodeCoveStallMs.delete(removed.body.id);
    if (this.mansionBall === removed.body) {
      this.mansionBall = null;
    }
    if (this.cameraFocusBallId === removed.body.id) {
      this.cameraFocusBallId = null;
    }
    if (this.volcanoRoulette.ballBody === removed.body) {
      this.resetVolcanoRoulette();
    }
    if (this.fireCatch.capturedBallBody === removed.body) {
      this.fireCatch.ballCaptured = false;
      this.fireCatch.capturedBallBody = null;
    }
    this.lastFireBossHitMs.delete(removed.body.id);
    this.lastCenterPinHitMs.delete(removed.body.id);
    this.lastKickerUnitHitMs.delete(removed.body.id);
    this.lastGuardianNodeHitMs.delete(removed.body.id);
    Matter.World.remove(this.world, removed.body);
    if (this.balls.length > 0) {
      this.ball = this.balls[0].body;
    }
  }

  private clearExtraBalls(): void {
    while (this.balls.length > 1) {
      this.removeBallAt(this.balls.length - 1);
    }
    if (this.balls[0]) {
      this.ball = this.balls[0].body;
    }
  }

  private releaseGuidedRails(): void {
    if (this.caveNodeamp.ballBody) {
      this.caveNodeamp.ballBody.collisionFilter.mask = BALL_COLLISION_MASK;
    }
    if (this.flameSkyway.ballBody) {
      this.flameSkyway.ballBody.collisionFilter.mask = BALL_COLLISION_MASK;
    }
    if (this.cliffMartRamp.ballBody) {
      this.cliffMartRamp.ballBody.collisionFilter.mask = BALL_COLLISION_MASK;
    }
    if (this.volcanoCrater.ballBody) {
      this.volcanoCrater.ballBody.collisionFilter.mask = BALL_COLLISION_MASK;
    }
    if (this.lavaCave.ballBody) {
      this.lavaCave.ballBody.collisionFilter.mask = BALL_COLLISION_MASK;
    }
    this.resetDropNodeDen();
    if (this.volcanoRoulette.ballBody) {
      this.volcanoRoulette.ballBody.collisionFilter.mask = BALL_COLLISION_MASK;
    }
    if (this.fireCatch.capturedBallBody) {
      this.fireCatch.capturedBallBody.collisionFilter.mask = BALL_COLLISION_MASK;
    }
    this.fireCatch.ballCaptured = false;
    this.fireCatch.capturedBallBody = null;
    this.caveNodeamp.active = false;
    this.caveNodeamp.ballBody = null;
    this.flameSkyway.active = false;
    this.flameSkyway.ballBody = null;
    this.cliffMartRamp.active = false;
    this.cliffMartRamp.ballBody = null;
    this.cliffMartRamp.u = 0;
    this.volcanoCrater.active = false;
    this.volcanoCrater.stage = 'idle';
    this.volcanoCrater.stageElapsedMs = 0;
    this.volcanoCrater.ballBody = null;
    this.volcanoCrater.rumbleMs = 0;
    this.lavaCave.stage = 'idle';
    this.lavaCave.stageElapsedMs = 0;
    this.lavaCave.ballBody = null;
    this.lavaCave.sparks = [];
  }

  private handleBossArenaExit(result: BossArenaResult): void {
    this.audio.stopBossMusic();
    const cfg = result.config;
    const ex = cfg.exitOrigin.x;
    const ey = cfg.exitOrigin.y;

    if (result.won) {
      this.state.recordBossVictory('table2');
      const catchRes = this.state.table2Compendium.markCaught('t2_10', result.isVariant);
      this.state.completeChallenge('bossBreaker', ex, ey - 10);
      this.state.addScore(cfg.victoryScore, false, ex, ey - 20, '#FFE066');
      this.state.shopStore.addCredits(cfg.victoryMoney);
      this.state.awardTopLanesComplete(ex, ey - 10);
      this.state.ballSaverRemainingMs = Math.max(this.state.ballSaverRemainingMs, cfg.victoryBallSaverMs);
      const dexTag = catchRes.isNewEntry ? ' · NEW IDX!' : catchRes.isNewVariant ? ' · PRISMATIC!' : '';
      this.state.showBanner(
        result.isVariant ? `PRISMATIC ${cfg.compendiumName} BEAT!` : `${cfg.bossName} BEAT!`,
        `+${cfg.victoryScore.toLocaleString()}  +${cfg.victoryMoney}P${dexTag}`,
        PALETTE.WHITE,
        '#FFE066',
        2400,
      );
    } else if (result.resetByDrains) {
      this.state.ballSaverRemainingMs = Math.max(this.state.ballSaverRemainingMs, cfg.timeoutBallSaverMs);
      this.state.showBanner(
        `${cfg.bossName} RESET!`,
        '3 DRAINS - FULL HP',
        PALETTE.WHITE,
        '#FF4500',
        2100,
      );
    } else {
      const pts = result.damageDealt * cfg.timeoutPerHpScore;
      const cash = result.damageDealt * cfg.timeoutPerHpMoney;
      if (pts > 0) this.state.addScore(pts, false, ex, ey - 20, '#FF9F1C');
      if (cash > 0) this.state.shopStore.addCredits(cash);
      this.state.ballSaverRemainingMs = Math.max(this.state.ballSaverRemainingMs, cfg.timeoutBallSaverMs);
      this.state.showBanner(
        `${cfg.bossName} ESCAPED!`,
        pts > 0 ? `DAMAGE BONUS +${pts.toLocaleString()}` : 'BACK TO MAIN TABLE',
        PALETTE.WHITE,
        '#FF6B35',
        1800,
      );
    }

    this.clearExtraBalls();
    this.lavaCave.rockHits = 0;
    this.lavaCave.rockCrackFlashMs = 0;
    this.lavaCave.rockShakeMs = 0;
    this.lavaCave.rockBreakAnimMs = 0;
    this.lavaCave.rockShards = [];
    if (this.lavaCaveSealBody) {
      this.lavaCaveSealBody.collisionFilter.mask = COLLISION_CATEGORY.BALL;
    }
    this.ball.collisionFilter.mask = BALL_COLLISION_MASK;
    Matter.Body.setPosition(this.ball, { x: ex, y: ey + 20 });
    Matter.Body.setVelocity(this.ball, { x: 3.6, y: 6.2 });
    Matter.Body.setAngularVelocity(this.ball, 0);
    if (this.balls[0]) {
      this.balls[0].prevX = ex;
      this.balls[0].prevY = ey + 20;
    }
  }

  private spawnFireBoss(forcedSpecies?: 't2_03' | 't2_13'): void {
    this.stopFireCatch(false);
    const fb = this.fireBoss;
    fb.species = forcedSpecies ?? (Math.random() < 0.18 ? 't2_13' : 't2_03');
    fb.isVariant = this.state.rollVariant(GAME_RULES.TABLE_BOSS_VARIANT_CHANCE);
    this.state.table2Compendium.markSeen(fb.species);
    fb.active = true;
    fb.x = 161;
    fb.y = 368;
    fb.vx = (Math.random() < 0.5 ? 1 : -1) * (fb.species === 't2_13' ? 78 : 64);
    fb.maxHp = 8;
    fb.hp = 8;
    fb.durationMs = 40_000;
    fb.timeRemainingMs = 40_000;
    fb.flashMs = 300;
    fb.recoilMs = 0;
    fb.wingPhase = 0;
    this.lastFireBossHitMs.clear();

    this.audio.playMiniBossSpawn('table2');
    this.audio.startBossMusic('main', false);
    this.camera.triggerShake(2.6, 160);
    this.triggerHaptic(28);
    this.state.showBanner(
      fb.species === 't2_13' ? 'RARE CRACKMAPEXEC!' : 'BLOODHOUND BOSS!',
      '8 HP · 40S UPLINK DUEL!',
      PALETTE.WHITE,
      fb.species === 't2_13' ? '#FFE066' : '#F2643B',
      2200,
    );
  }

  private updateFireBoss(fixedDtMs: number): void {
    const fb = this.fireBoss;
    if (!fb.active || this.state.upgradeModeActive) return;

    const dtSec = fixedDtMs / 1000;
    fb.wingPhase = (fb.wingPhase + dtSec * (fb.species === 't2_13' ? 8.5 : 6.2)) % (Math.PI * 2);
    if (fb.flashMs > 0) fb.flashMs = Math.max(0, fb.flashMs - fixedDtMs);
    if (fb.recoilMs > 0) fb.recoilMs = Math.max(0, fb.recoilMs - fixedDtMs);

    const isRidingRail = this.caveNodeamp.active || this.flameSkyway.active || this.cliffMartRamp.active;
    if (!isRidingRail) {
      fb.timeRemainingMs = Math.max(0, fb.timeRemainingMs - fixedDtMs);
    }
    if (fb.timeRemainingMs <= 0) {
      fb.active = false;
      this.audio.stopBossMusic();
      this.state.showBanner(
        fb.species === 't2_13' ? 'CRACKMAPEXEC EVADED!' : 'BLOODHOUND EVADED!',
        'C2 UPLINK RESET',
        PALETTE.WHITE,
        '#F2643B',
        1800,
      );
      return;
    }

    // Patrol smoothly across the mid-upper playfield
    fb.x += fb.vx * dtSec;
    if (fb.x < 92) {
      fb.x = 92;
      fb.vx = Math.abs(fb.vx);
    } else if (fb.x > 230) {
      fb.x = 230;
      fb.vx = -Math.abs(fb.vx);
    }
    fb.y = 368 + Math.sin(fb.wingPhase * 0.7) * 12;

    // Check collisions against all active non-guided balls
    const hitDist = fb.radius + BALL_CONFIG.radius;
    for (const bInst of this.balls) {
      const body = bInst.body;
      if (this.isBallElevated(body) || this.isBodyInPlungerLane(body)) continue;
      const dx = body.position.x - fb.x;
      const dy = body.position.y - fb.y;
      const dist = Math.hypot(dx, dy);
      if (dist <= hitDist) {
        const lastHit = this.lastFireBossHitMs.get(body.id) ?? -Infinity;
        if (this.simTimeMs - lastHit < 220) continue;
        this.lastFireBossHitMs.set(body.id, this.simTimeMs);

        // Deflect ball cleanly outward
        const nx = dist > 0.01 ? dx / dist : 0;
        const ny = dist > 0.01 ? dy / dist : 1;
        const kick = Math.max(10.5, Math.hypot(body.velocity.x, body.velocity.y) * 1.05);
        Matter.Body.setPosition(body, {
          x: fb.x + nx * (hitDist + 1.5),
          y: fb.y + ny * (hitDist + 1.5),
        });
        Matter.Body.setVelocity(body, { x: nx * kick, y: ny * kick });

        fb.hp = Math.max(0, fb.hp - 1);
        fb.flashMs = 200;
        fb.recoilMs = 180;
        if (fb.hp > 0 && fb.hp <= Math.floor(fb.maxHp / 2)) {
          this.audio.setBossMusicEnraged(true);
        }
        this.audio.playSideBossAHit();
        this.camera.triggerShake(2.2, 110);
        this.triggerHaptic(18);

        this.state.shopStore.addCredits(CREDIT_REWARDS.TABLE_BOSS_HIT);
        this.state.addScore(
          SCORE_VALUES.TABLE_BOSS_HIT,
          true,
          fb.x,
          fb.y - 26,
          fb.species === 't2_13' ? '#FFE066' : '#FF6B35',
        );

        if (fb.hp <= 0) {
          fb.active = false;
          this.audio.stopBossMusic();
          const catchRes = isStage2Specimen('table2', fb.species)
            ? null
            : this.state.table2Compendium.markCaught(fb.species, fb.isVariant);
          this.state.completeChallenge('bossBreaker', fb.x, fb.y - 16);
          const bossMult = fb.isVariant ? 2 : 1;
          const rewardPts = SCORE_VALUES.TABLE_BOSS_DEFEAT * bossMult;
          const rewardP = CREDIT_REWARDS.TABLE_BOSS_DEFEAT * bossMult;
          this.state.addScore(rewardPts, false, fb.x, fb.y - 24, '#FFE066');
          this.state.shopStore.addCredits(rewardP);
          this.audio.playRouletteWin();
          this.camera.triggerShake(3.2, 220);
          this.triggerHaptic(36);
          const dexTag = catchRes
            ? catchRes.isNewEntry
              ? ' · NEW IDX!'
              : catchRes.isNewVariant
                ? ' · PRISMATIC!'
                : ''
            : '';
          this.state.showBanner(
            `${fb.isVariant ? 'PRISMATIC ' : ''}${fb.species === 't2_13' ? 'CRACKMAPEXEC' : 'BLOODHOUND'} PWNED!`,
            `+${rewardPts.toLocaleString()} PTS  +${rewardP.toLocaleString()}P${dexTag}`,
            PALETTE.WHITE,
            '#FFE066',
            2600,
          );
          return;
        }
      }
    }
  }

  private startFireCatchMode(): void {
    if (
      this.fireBoss.active ||
      this.bossArena.isActive() ||
      this.fireCatch.phase !== 'IDLE' ||
      this.state.upgradeModeActive
    ) {
      return;
    }
    const spec = this.state.table2Compendium.pickRandomEncounter();
    const isVariant = this.state.rollVariant(GAME_RULES.CAPTURE_VARIANT_CHANCE);
    const alreadyCaught = this.state.table2Compendium.getEntry(spec.id).caught;
    this.state.table2Compendium.markSeen(spec.id);

    const fc = this.fireCatch;
    const patrol = initCatchPatrol(CATCH_PATROL_BOUNDS.table2);
    fc.active = true;
    fc.phase = 'APPEARING';
    fc.spec = spec;
    fc.isVariant = isVariant;
    fc.alreadyCaught = alreadyCaught;
    fc.x = patrol.x;
    fc.y = patrol.y;
    fc.vx = patrol.vx;
    fc.patrolPhase = patrol.patrolPhase;
    fc.hits = 0;
    fc.hitsRequired = 3;
    fc.isRetry = false;
    fc.durationMs = this.state.shopStore.getCaptureModeDurationMs();
    fc.timeRemainingMs = fc.durationMs;
    fc.phaseTimerMs = 0;
    fc.wobbleCount = 0;
    fc.wobblesDone = 0;
    fc.willCatch = false;
    fc.usedMartTier4Ball = false;
    fc.catchBallTheme = this.state.getBallColorTheme();
    fc.wobbleAngle = 0;
    fc.ballCaptured = false;
    fc.capturedBallBody = null;
    fc.flashMs = 260;
    fc.recoilMs = 0;
    this.lastFireCatchHitMs.clear();

    this.audio.playThreatEncounterStart(classifyThreatAudioTier(spec), 'table2');
    if (isVariant && alreadyCaught) {
      this.audio.playVariantSparkle();
    }
    this.camera.triggerShake(2.0, 120);
    this.triggerHaptic(20);
    const startTitle = alreadyCaught
      ? isVariant
        ? `PRISMATIC ${spec.name}!`
        : `WILD ${spec.name}!`
      : 'WILD TABLE 2 SPECIMEN!';
    this.state.showBanner(
      startTitle,
      'HIT 3X TO CATCH!',
      PALETTE.WHITE,
      isVariant && alreadyCaught ? '#FFE066' : '#FF7B25',
      2000,
    );
  }

  private stopFireCatch(showEscapeBanner: boolean, allowResumeDeferred = false): void {
    const fc = this.fireCatch;
    if (fc.phase === 'IDLE' && !fc.active) return;
    const patrol = initCatchPatrol(CATCH_PATROL_BOUNDS.table2);
    fc.x = patrol.x;
    fc.y = patrol.y;
    fc.vx = patrol.vx;
    fc.patrolPhase = patrol.patrolPhase;
    const name = fc.spec?.name ?? 'specimen';
    if (fc.ballCaptured && fc.capturedBallBody) {
      fc.capturedBallBody.collisionFilter.mask = BALL_COLLISION_MASK;
    }
    fc.active = false;
    fc.phase = 'IDLE';
    fc.spec = null;
    fc.isVariant = false;
    fc.hits = 0;
    fc.isRetry = false;
    fc.timeRemainingMs = 0;
    fc.phaseTimerMs = 0;
    fc.wobbleCount = 0;
    fc.wobblesDone = 0;
    fc.willCatch = false;
    fc.wobbleAngle = 0;
    fc.ballCaptured = false;
    fc.capturedBallBody = null;
    fc.flashMs = 0;
    fc.recoilMs = 0;
    this.lastFireCatchHitMs.clear();
    this.audio.stopCaptureModeMusic();
    this.audio.setAmbientMusicDucked(false);
    if (showEscapeBanner) {
      this.state.showBanner(`${name} FLED!`, 'RIDE EXPLOIT RAMP 3X', PALETTE.WHITE, '#F2643B', 1600);
    }
    if (
      allowResumeDeferred &&
      this.state.phase === 'PLAYING' &&
      !this.bossArena.isActive() &&
      !this.state.upgradeModeActive
    ) {
      if (this.rouletteDeferredByCatch) {
        this.rouletteDeferredByCatch = false;
        if (this.volcanoRoulette.phase === 'IDLE') {
          this.eruptionWheel.flashMs = 600;
          this.state.awardArcVolcanoOpen(161, 472);
          this.audio.playTopLanesComplete();
          this.activateVolcanoRoulette();
        }
      } else if (this.fireBossDeferredByCatch) {
        this.fireBossDeferredByCatch = false;
        if (!this.fireBoss.active) {
          this.spawnFireBoss();
        }
      }
    }
  }

  private spitBallFromCatchCenter(): void {
    const fc = this.fireCatch;
    const body = fc.capturedBallBody ?? this.ball;
    const dirX = Math.random() < 0.5 ? -1 : 1;
    const spitVx = dirX * (2.6 + Math.random() * 1.4);
    const spitVy = -(9.4 + Math.random() * 1.4);
    fc.ballCaptured = false;
    fc.capturedBallBody = null;
    this.lastFireCatchHitMs.set(body.id, this.simTimeMs + 220);
    body.collisionFilter.mask = BALL_COLLISION_MASK;
    Matter.Body.setPosition(body, { x: fc.x, y: fc.y - 14 });
    Matter.Body.setVelocity(body, { x: spitVx, y: spitVy });
    const inst = this.balls.find((b) => b.body === body);
    if (inst) {
      inst.prevX = fc.x;
      inst.prevY = fc.y - 14;
    }
  }

  private updateFireCatch(fixedDtMs: number): void {
    const fc = this.fireCatch;
    if (fc.phase === 'IDLE' || !fc.spec) return;

    if (fc.flashMs > 0) fc.flashMs = Math.max(0, fc.flashMs - fixedDtMs);
    if (fc.recoilMs > 0) fc.recoilMs = Math.max(0, fc.recoilMs - fixedDtMs);

    fc.phaseTimerMs += fixedDtMs;
    const spec = fc.spec;

    if (fc.phase === 'APPEARING') {
      if (fc.phaseTimerMs >= 420) {
        fc.phase = 'ACTIVE';
        fc.phaseTimerMs = 0;
        this.audio.startCaptureModeMusic(fc.isRetry || fc.timeRemainingMs <= 8000);
      }
      return;
    }

    if (fc.phase === 'ACTIVE') {
      const isRidingRail = this.caveNodeamp.active || this.flameSkyway.active || this.cliffMartRamp.active;
      if (!isRidingRail && !this.volcanoRoulette.ballCaptured && !this.state.isTilted) {
        stepCatchPatrol(fc, CATCH_PATROL_BOUNDS.table2, fixedDtMs / 1000);
        fc.timeRemainingMs = Math.max(0, fc.timeRemainingMs - fixedDtMs);
      } else if (!isRidingRail && !this.volcanoRoulette.ballCaptured) {
        fc.timeRemainingMs = Math.max(0, fc.timeRemainingMs - fixedDtMs);
      }
      if (fc.timeRemainingMs <= 8000 && !this.audio.isCaptureModeMusicUrgent()) {
        this.audio.setCaptureMusicUrgent(true);
      }
      if (fc.timeRemainingMs <= 0) {
        fc.phase = 'FLEEING';
        fc.phaseTimerMs = 0;
        this.audio.stopCaptureModeMusic();
        const isUnknown = !fc.alreadyCaught && fc.hits === 0 && !fc.isRetry;
        this.state.showBanner(
          isUnknown ? 'WILD specimen FLED!' : `${spec.name} FLED!`,
          'TIME EXPIRED',
          PALETTE.WHITE,
          '#FF6B35',
          1600,
        );
        return;
      }

      if (
        this.state.phase === 'PLAYING' &&
        !this.volcanoRoulette.ballCaptured &&
        !this.state.isTilted
      ) {
        const hitDist = fc.radius + BALL_CONFIG.radius;
        for (const bInst of this.balls) {
          const body = bInst.body;
          if (this.isBallElevated(body) || this.isBodyInPlungerLane(body)) continue;
          const dx = body.position.x - fc.x;
          const dy = body.position.y - fc.y;
          const dist = Math.hypot(dx, dy);
          if (dist <= hitDist) {
            const lastHit = this.lastFireCatchHitMs.get(body.id) ?? -Infinity;
            if (this.simTimeMs - lastHit < 180) continue;
            this.lastFireCatchHitMs.set(body.id, this.simTimeMs);

            const nx = dist > 0.01 ? dx / dist : 0;
            const ny = dist > 0.01 ? dy / dist : -1;
            const kick = Math.max(10.5, Math.min(13.8, Math.hypot(body.velocity.x, body.velocity.y) * 1.05 + 3.2));
            Matter.Body.setPosition(body, {
              x: fc.x + nx * (hitDist + 1.5),
              y: fc.y + ny * (hitDist + 1.5),
            });
            Matter.Body.setVelocity(body, { x: nx * kick, y: ny * kick });

            fc.hits += 1;
            fc.flashMs = 240;
            fc.recoilMs = 340;

            const requiredHits = fc.isRetry ? 1 : fc.hitsRequired;
            if (fc.hits >= requiredHits) {
              const roll = this.state.resolveCatchRoll();
              fc.willCatch = roll.willCatch;
              fc.usedMartTier4Ball = roll.usedMartTier4Ball;
              fc.catchBallTheme = roll.effectiveBallTheme;
              fc.wobbleCount = fc.willCatch ? 3 : 1 + Math.floor(Math.random() * 2);
              fc.wobblesDone = 0;
              fc.wobbleAngle = 0;
              fc.phase = 'WOBBLING';
              fc.phaseTimerMs = 0;
              fc.ballCaptured = true;
              fc.capturedBallBody = body;
              body.collisionFilter.mask = COLLISION_CATEGORY.WALL;
              Matter.Body.setPosition(body, { x: fc.x, y: fc.y });
              Matter.Body.setVelocity(body, { x: 0, y: 0 });
              Matter.Body.setAngularVelocity(body, 0);
              bInst.prevX = fc.x;
              bInst.prevY = fc.y;

              this.audio.stopCaptureModeMusic();
              this.audio.setAmbientMusicDucked(true);
              this.audio.playPinballWobble();
              this.triggerHaptic(18);
              this.camera.triggerShake(1.4, 95);
              return;
            }

            this.audio.playDropTargetHit();
            if (fc.hits === 1 && !fc.alreadyCaught && fc.isVariant) {
              this.audio.playVariantSparkle();
            }
            this.camera.triggerShake(1.6, 95);
            this.triggerHaptic(16);
            const mult = this.getGuardianNodeMultiplier();
            this.state.shopStore.addCredits(CREDIT_REWARDS.CAPTURE_HIT);
            const hitPts = this.state.addScore(SCORE_VALUES.CAPTURE_HIT * mult, true, fc.x, fc.y - 22, '#FFE066');
            this.state.reportMissionEvent('capture_or_boss', fc.x, fc.y);
            const revealPrefix = fc.hits === 1 && !fc.alreadyCaught && fc.isVariant ? 'PRISMATIC ' : '';
            this.state.showBanner(
              `${revealPrefix}${spec.name} HIT ${fc.hits}/${requiredHits}!`,
              `+${hitPts}  +${CREDIT_REWARDS.CAPTURE_HIT}P`,
              PALETTE.WHITE,
              '#FF7B25',
              1050,
            );
            return;
          }
        }
      }
      return;
    }

    if (fc.phase === 'WOBBLING') {
      const capBody = fc.capturedBallBody ?? this.ball;
      const wobbleDur = 540;
      const doneNow = Math.floor(fc.phaseTimerMs / wobbleDur);
      const localFrac = (fc.phaseTimerMs % wobbleDur) / wobbleDur;
      fc.wobbleAngle = Math.sin(localFrac * Math.PI * 2) * 0.44 * (1 - localFrac * 0.22);

      Matter.Body.setPosition(capBody, { x: fc.x, y: fc.y });
      Matter.Body.setVelocity(capBody, { x: 0, y: 0 });
      const inst = this.balls.find((b) => b.body === capBody);
      if (inst) {
        inst.prevX = fc.x;
        inst.prevY = fc.y;
      }

      if (doneNow > fc.wobblesDone) {
        fc.wobblesDone = doneNow;
        if (fc.wobblesDone < fc.wobbleCount) {
          this.audio.playPinballWobble();
          this.triggerHaptic(12);
        }
      }

      if (fc.wobblesDone >= fc.wobbleCount) {
        fc.wobbleAngle = 0;
        if (fc.willCatch) {
          fc.phase = 'CAUGHT';
          fc.phaseTimerMs = 0;
          fc.flashMs = 520;
          this.audio.playSpecimenCaught();
          this.triggerHaptic(28);
          this.camera.triggerShake(2.2, 150);

          const catchRes = this.state.table2Compendium.markCaught(spec.id, fc.isVariant);
          const bonusMult = catchRes.isNewEntry || fc.isVariant ? 2 : 1;
          const pts = this.state.addScore(SCORE_VALUES.CAPTURE_SUCCESS * bonusMult, true, fc.x, fc.y - 24, '#FFE066');
          const rewardP = CREDIT_REWARDS.CAPTURE_SUCCESS * bonusMult;
          this.state.shopStore.addCredits(rewardP);
          this.state.completeChallenge('wildCatch', fc.x, fc.y - 12);
          this.state.reportMissionEvent('capture_or_boss', fc.x, fc.y);
          this.state.catchRateBonus = 0;
          if (fc.usedMartTier4Ball) {
            this.state.guaranteedCaptureActive = false;
          }
          const tag = catchRes.isNewEntry ? 'NEW IDX!' : fc.isVariant ? 'PRISMATIC!' : 'CAUGHT!';
          this.state.showBanner(
            `${fc.isVariant ? 'PRISMATIC ' : ''}${spec.name} ${tag}`,
            `+${pts.toLocaleString()} PTS  +${rewardP}P`,
            PALETTE.WHITE,
            '#FFE066',
            2400,
          );
        } else {
          this.audio.playSpecimenBrokeFree();
          this.triggerHaptic(20);
          this.camera.triggerShake(1.6, 110);
          this.spitBallFromCatchCenter();
          if (!fc.isRetry && fc.timeRemainingMs > 1500) {
            fc.isRetry = true;
            fc.hits = 0;
            fc.phase = 'ACTIVE';
            fc.phaseTimerMs = 0;
            fc.flashMs = 260;
            this.audio.setAmbientMusicDucked(false);
            this.audio.startCaptureModeMusic(true);
            this.state.showBanner('IT BROKE FREE!', 'FINAL CHANCE! HIT 1X!', PALETTE.WHITE, PALETTE.RED, 1650);
          } else {
            fc.phase = 'FLEEING';
            fc.phaseTimerMs = 0;
            this.state.showBanner('IT BROKE FREE!', `${spec.name} FLED!`, PALETTE.WHITE, PALETTE.RED, 1650);
          }
        }
      }
      return;
    }

    if (fc.phase === 'CAUGHT') {
      const capBody = fc.capturedBallBody ?? this.ball;
      Matter.Body.setPosition(capBody, { x: fc.x, y: fc.y });
      Matter.Body.setVelocity(capBody, { x: 0, y: 0 });
      const inst = this.balls.find((b) => b.body === capBody);
      if (inst) {
        inst.prevX = fc.x;
        inst.prevY = fc.y;
      }
      if (fc.phaseTimerMs >= 950) {
        this.spitBallFromCatchCenter();
        this.audio.playWhirlpoolSpit();
        this.stopFireCatch(false, true);
      }
      return;
    }

    if (fc.phase === 'FLEEING') {
      if (fc.phaseTimerMs >= 600) {
        this.stopFireCatch(false, true);
      }
    }
  }

  private getGuardianNodeMultiplier(): number {
    // GuardianNode Frenzy now syncs into state.frenzyRemainingMs so all 5 tables share the 2X cap (16X max)
    return 1;
  }

  private updateKickerUnitAndGuardianNodeHits(fixedDtMs: number): void {
    const pt = this.kickerUnitTarget;
    const nf = this.guardianNodeFrenzy;
    if (pt.flashMs > 0) pt.flashMs = Math.max(0, pt.flashMs - fixedDtMs);
    if (pt.recoilMs > 0) pt.recoilMs = Math.max(0, pt.recoilMs - fixedDtMs);
    if (nf.flashMs > 0) nf.flashMs = Math.max(0, nf.flashMs - fixedDtMs);
    if (nf.recoilMs > 0) nf.recoilMs = Math.max(0, nf.recoilMs - fixedDtMs);

    if (this.state.phase !== 'PLAYING' || this.state.isTilted) return;

    for (const bInst of this.balls) {
      const body = bInst.body;
      if (this.isBallElevated(body) || this.isBodyInPlungerLane(body)) continue;

      // 1. KickerUnit / KickerAlt solid bumper-style target (3 hits -> KickerAlt Blaze)
      const pdx = body.position.x - pt.x;
      const pdy = body.position.y - pt.y;
      const pDist = Math.hypot(pdx, pdy);
      const pHitDist = pt.radius + BALL_CONFIG.radius;
      if (pDist <= pHitDist) {
        const lastHit = this.lastKickerUnitHitMs.get(body.id) ?? -Infinity;
        if (this.simTimeMs - lastHit >= 180) {
          this.lastKickerUnitHitMs.set(body.id, this.simTimeMs);
          const nx = pDist > 0.01 ? pdx / pDist : -0.6;
          const ny = pDist > 0.01 ? pdy / pDist : 0.8;
          const spd = Math.hypot(body.velocity.x, body.velocity.y);
          const kick = Math.max(9.5, Math.min(13.0, spd * 1.05 + 2.5));
          Matter.Body.setPosition(body, {
            x: pt.x + nx * (pHitDist + 1.5),
            y: pt.y + ny * (pHitDist + 1.5),
          });
          Matter.Body.setVelocity(body, { x: nx * kick, y: ny * kick });

          pt.flashMs = 200;
          pt.recoilMs = 190;
          pt.recoilX = -nx * 3.5;
          pt.recoilY = -ny * 3.5;
          this.caveNodeamp.kickMs = Math.max(this.caveNodeamp.kickMs, 260);
          const secondaryColors = ['#FFF6B8', '#FFE066', '#FF9F1C', '#FF4D2E'];
          for (let i = 0; i < 8; i++) {
            const ang = (Math.PI * 2 * i) / 8 + (Math.random() - 0.5) * 0.4;
            const sp = 1.6 + Math.random() * 2.4;
            const life = 220 + Math.random() * 140;
            this.caveNodeamp.kickSparks.push({
              x: pt.x + nx * pt.radius,
              y: pt.y + ny * pt.radius,
              vx: Math.cos(ang) * sp,
              vy: Math.sin(ang) * sp,
              lifeMs: life,
              maxLifeMs: life,
              color: secondaryColors[i % secondaryColors.length],
            });
          }

          pt.hits += 1;
          if (pt.hits >= pt.hitsRequired) {
            pt.hits = 0;
            this.caveNodeamp.isKickerAlt = true;
            this.caveNodeamp.climbs = Math.max(this.caveNodeamp.climbs, 3);
            this.state.table2Compendium.markSeen('t2_09');
            this.state.addScore(SCORE_VALUES.MINI_BOSS_HIT, true, pt.x, pt.y - 22, '#FFE066');
            this.state.shopStore.addCredits(CREDIT_REWARDS.MINI_BOSS_HIT);
            const full = this.state.addSpinnerCharge(50);
            if (full) {
              this.audio.playElectricChargeFull();
            }
            this.audio.playRouletteWin();
            this.camera.triggerShake(2.6, 150);
            this.triggerHaptic(26);
            this.state.showBanner(
              'MSF OVERCLOCK!',
              `+${SCORE_VALUES.MINI_BOSS_HIT.toLocaleString()} PTS · +${CREDIT_REWARDS.MINI_BOSS_HIT}P · +50% PWR`,
              PALETTE.WHITE,
              '#FFE066',
              2100,
            );
            if (!this.caveNodeamp.active) {
              this.caveNodeamp.active = true;
              this.caveNodeamp.ballBody = body;
              this.caveNodeamp.u = 0;
              this.caveNodeamp.flashMs = 300;
              this.caveNodeamp.kickMs = 460;
              body.collisionFilter.mask = 0;
              Matter.Body.setVelocity(body, { x: 0, y: 0 });
              this.audio.playSkywayLaunch();
            }
          } else {
            this.audio.playPopBumper();
            this.camera.triggerShake(1.3, 75);
            this.triggerHaptic(14);
            this.state.addScore(350 * this.getGuardianNodeMultiplier(), true, pt.x, pt.y - 18, '#FF9F1C');
          }
          continue;
        }
      }

      // 2. GuardianNode Guardian solid target during active Frenzy (3 hits -> Will-O-Wisp Jackpot)
      if (nf.phase === 'active') {
        const ndx = body.position.x - nf.x;
        const ndy = body.position.y - nf.y;
        const nDist = Math.hypot(ndx, ndy);
        const nHitDist = nf.radius + BALL_CONFIG.radius;
        if (nDist <= nHitDist) {
          const lastHit = this.lastGuardianNodeHitMs.get(body.id) ?? -Infinity;
          if (this.simTimeMs - lastHit >= 180) {
            this.lastGuardianNodeHitMs.set(body.id, this.simTimeMs);
            const nx = nDist > 0.01 ? ndx / nDist : 1;
            const ny = nDist > 0.01 ? ndy / nDist : -0.2;
            const spd = Math.hypot(body.velocity.x, body.velocity.y);
            const kick = Math.max(9.8, Math.min(13.2, spd * 1.05 + 2.6));
            Matter.Body.setPosition(body, {
              x: nf.x + nx * (nHitDist + 1.5),
              y: nf.y + ny * (nHitDist + 1.5),
            });
            Matter.Body.setVelocity(body, { x: nx * kick, y: ny * kick });

            nf.flashMs = 210;
            nf.recoilMs = 200;
            nf.recoilX = -nx * 3.8;
            nf.recoilY = -ny * 3.8;

            nf.hits += 1;
            if (nf.hits >= nf.hitsRequired) {
              nf.hits = 0;
              nf.scoreMult = 2;
              nf.remainingMs += 6000;
              nf.durationMs = Math.max(nf.durationMs, nf.remainingMs);
              this.state.frenzyRemainingMs = Math.max(
                this.state.frenzyRemainingMs,
                nf.remainingMs,
              );
              const catchRes = this.state.table2Compendium.markCaught('t2_05', false);
              this.state.addScore(SCORE_VALUES.MINI_BOSS_HIT, true, nf.x + 12, nf.y - 24, '#FFE066');
              this.state.shopStore.addCredits(CREDIT_REWARDS.MINI_BOSS_HIT);
              this.audio.playSpecimenCaught();
              this.camera.triggerShake(2.8, 170);
              this.triggerHaptic(30);
              const dexTag = catchRes.isNewEntry ? ' · NEW IDX!' : ' · CAUGHT!';
              this.state.showBanner(
                'DOMAIN ADMIN JACKPOT!',
                `+${SCORE_VALUES.MINI_BOSS_HIT.toLocaleString()} PTS · +${CREDIT_REWARDS.MINI_BOSS_HIT}P · +6S 2X${dexTag}`,
                PALETTE.WHITE,
                '#FFE066',
                2400,
              );
            } else {
              this.audio.playDropTargetHit();
              this.camera.triggerShake(1.5, 85);
              this.triggerHaptic(15);
              this.state.addScore(500 * this.getGuardianNodeMultiplier(), true, nf.x + 12, nf.y - 18, '#FFE066');
            }
          }
        }
      }
    }
  }

  private activateVolcanoRoulette(): void {
    const vr = this.volcanoRoulette;
    vr.phase = 'ACTIVE';
    vr.timerMs = 0;
    vr.ballCaptured = false;
    vr.ballBody = null;
    vr.ballDepth = 0;
    vr.pullActive = false;
    vr.pullStrength = 0;
    vr.rewardAwarded = false;
    vr.flashMs = 280;
    this.spawnVolcanoEmbers(vr.x, vr.y, 12);
  }

  private resetVolcanoRoulette(): void {
    const vr = this.volcanoRoulette;
    if (vr.ballCaptured && vr.ballBody) {
      vr.ballBody.collisionFilter.mask = BALL_COLLISION_MASK;
    }
    vr.phase = 'IDLE';
    vr.timerMs = 0;
    vr.ballCaptured = false;
    vr.ballBody = null;
    vr.ballDepth = 0;
    vr.pullActive = false;
    vr.pullStrength = 0;
    vr.wheelVel = 0;
    vr.brakeUsed = false;
    vr.rewardAwarded = false;
    vr.flashMs = 0;
    vr.embers = [];
    this.rouletteItemShopQueued = false;
    this.rouletteBossArenaQueued = false;
    this.rouletteEvoModeQueued = false;
    this.rouletteCatchQueued = false;
    this.activeVolcanoOptions = FIRE_ROULETTE_OPTIONS;
  }

  private spawnVolcanoEmbers(x: number, y: number, count: number): void {
    const colors = ['#FFF6B8', '#FFE066', '#FF9F1C', '#FF4D2E'];
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 0.6 + Math.random() * 2.2;
      const life = 260 + Math.random() * 280;
      this.volcanoRoulette.embers.push({
        x: x + (Math.random() - 0.5) * 14,
        y: y + (Math.random() - 0.5) * 14,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 0.7,
        r: 1.5 + Math.random() * 1.8,
        lifeMs: life,
        maxLifeMs: life,
        color: colors[i % colors.length],
      });
    }
  }

  private getVolcanoRouletteIndexForAngle(wheelAngle: number): number {
    const count = this.activeVolcanoOptions.length;
    const slice = (Math.PI * 2) / count;
    const twoPi = Math.PI * 2;
    const rel = (((-Math.PI / 2 - wheelAngle) % twoPi) + twoPi) % twoPi;
    return Math.floor(((rel + slice * 0.5) % twoPi) / slice) % count;
  }

  private brakeVolcanoRoulette(): boolean {
    const vr = this.volcanoRoulette;
    if (vr.phase !== 'ROULETTE' || vr.brakeUsed) return false;
    vr.brakeUsed = true;
    vr.wheelVel *= 0.68;
    vr.flashMs = 180;
    this.audio.playRouletteTick(0.22);
    this.triggerHaptic(18);
    return true;
  }

  private openItemShopFromRoulette(): void {
    this.ball.collisionFilter.mask = BALL_COLLISION_MASK;
    Matter.Body.setPosition(this.ball, { x: this.mansion.x + 12, y: this.mansion.y + 18 });
    Matter.Body.setVelocity(this.ball, { x: 0, y: 0 });
    this.mansionBall = this.ball;
    this.mansion.flashMs = 320;
    this.state.phase = 'ITEM_SHOP';
    this.state.itemShopOpen = true;
    this.audio.startItemShopMusic();
    this.onOpenItemShop?.();
  }

  private updateVolcanoRoulette(fixedDtMs: number): void {
    const vr = this.volcanoRoulette;
    if (vr.embers.length > 0) {
      const step = fixedDtMs / 16.666;
      for (let i = vr.embers.length - 1; i >= 0; i--) {
        const em = vr.embers[i];
        em.x += em.vx * step;
        em.y += em.vy * step;
        em.vx *= Math.pow(0.95, step);
        em.vy -= 0.03 * step;
        em.lifeMs -= fixedDtMs;
        if (em.lifeMs <= 0) vr.embers.splice(i, 1);
      }
    }
    if (vr.flashMs > 0) {
      vr.flashMs = Math.max(0, vr.flashMs - fixedDtMs);
    }
    if (vr.phase === 'IDLE') return;

    // Pause Core Roulette completely (animation, timer, embers & suction) while Wild Capture Mode or Upgrade Mode owns play
    if (vr.phase === 'ACTIVE' && (this.fireCatch.phase !== 'IDLE' || this.state.upgradeModeActive)) {
      vr.pullActive = false;
      vr.pullStrength = 0;
      return;
    }

    vr.spinPhase += fixedDtMs * (vr.phase === 'MELTING' ? 0.015 : vr.phase === 'ERUPTING' ? -0.018 : 0.0085);
    vr.timerMs += fixedDtMs;

    // Pause suction during Wild Capture Mode, Upgrade Mode, active Skyway Boss, or 2-ball Multiball
    if (vr.phase === 'ACTIVE') {
      vr.pullActive = false;
      vr.pullStrength = 0;
      if (Math.random() < 0.14) {
        const ang = Math.random() * Math.PI * 2;
        const rad = 12 + Math.random() * 30;
        this.spawnVolcanoEmbers(vr.x + Math.cos(ang) * rad, vr.y + Math.sin(ang) * rad, 1);
      }
      if (
        this.balls.length > 1 ||
        this.fireCatch.phase !== 'IDLE' ||
        this.state.upgradeModeActive ||
        this.fireBoss.active ||
        this.state.phase !== 'PLAYING' ||
        this.state.isTilted ||
        this.isBallElevated(this.ball) ||
        this.isBodyInPlungerLane(this.ball)
      ) {
        return;
      }

      const dx = vr.x - this.ball.position.x;
      const dy = vr.y - this.ball.position.y;
      const dist = Math.hypot(dx, dy);

      if (dist < 92 && dist > 1) {
        const nx = dx / dist;
        const ny = dy / dist;
        const tx = -ny;
        const ty = nx;
        const falloff = Math.pow(1 - dist / 92, 0.75);
        const strength = 0.22 + falloff * 0.72;
        const damp = 0.968 - falloff * 0.025;
        const vel = Matter.Body.getVelocity(this.ball);
        Matter.Body.setVelocity(this.ball, {
          x: vel.x * damp + (nx * 0.88 + tx * 0.36) * strength,
          y: vel.y * damp + (ny * 0.88 + ty * 0.36) * strength,
        });
        vr.pullActive = true;
        vr.pullBallX = this.ball.position.x;
        vr.pullBallY = this.ball.position.y;
        vr.pullStrength = falloff;
      }

      if (dist <= 36) {
        vr.phase = 'MELTING';
        vr.timerMs = 0;
        vr.ballCaptured = true;
        vr.ballBody = this.ball;
        vr.ballDepth = 0;
        vr.pullActive = false;
        vr.pullStrength = 0;
        vr.meltStartRadius = Math.max(10, dist);
        vr.meltStartAngle = Math.atan2(this.ball.position.y - vr.y, this.ball.position.x - vr.x);
        vr.flashMs = 260;

        this.ball.collisionFilter.mask = COLLISION_CATEGORY.WALL;
        Matter.Body.setVelocity(this.ball, { x: 0, y: 0 });
        Matter.Body.setAngularVelocity(this.ball, 0);
        this.audio.playWhirlpoolSuck();
        this.triggerHaptic(18);
        this.camera.triggerShake(1.4, 120);
        this.spawnVolcanoEmbers(vr.x, vr.y, 12);
      }
      return;
    }

    const capBody = vr.ballBody ?? this.ball;
    const capInst = this.balls.find((b) => b.body === capBody);

    if (vr.phase === 'MELTING') {
      const dur = 680;
      const frac = Math.min(1, vr.timerMs / dur);
      const ease = frac * frac;
      vr.ballDepth = frac;
      const rad = vr.meltStartRadius * (1 - ease);
      const ang = vr.meltStartAngle + frac * Math.PI * 3.8;
      const bx = vr.x + Math.cos(ang) * rad;
      const by = vr.y + Math.sin(ang) * rad;
      if (capInst) {
        stepBallRoll(capInst.roll, bx - capInst.prevX, by - capInst.prevY, BALL_CONFIG.radius);
      }
      Matter.Body.setPosition(capBody, { x: bx, y: by });
      Matter.Body.setVelocity(capBody, { x: 0, y: 0 });
      if (capInst) {
        capInst.prevX = bx;
        capInst.prevY = by;
      }
      if (Math.random() < 0.32) {
        this.spawnVolcanoEmbers(bx, by, 1);
      }

      if (vr.timerMs >= dur) {
        this.activeVolcanoOptions =
          getUpgradableCandidates(this.state, 'table2').length > 0
            ? [...FIRE_ROULETTE_OPTIONS, FIRE_ROULETTE_EVO_OPTION]
            : FIRE_ROULETTE_OPTIONS;
        vr.wheelAngle = -Math.PI / 2 - Math.random() * Math.PI * 2;
        vr.wheelVel = 0.0235;
        vr.brakeUsed = false;
        vr.currentIndex = this.getVolcanoRouletteIndexForAngle(vr.wheelAngle);
        vr.selectedIndex = vr.currentIndex;
        vr.rewardAwarded = false;
        vr.phase = 'ROULETTE';
        vr.timerMs = 0;
        vr.flashMs = 200;
        this.audio.playRouletteTick(1);
      }
      return;
    }

    if (vr.phase === 'ROULETTE') {
      const stepScale = fixedDtMs / (1000 / 120);
      vr.wheelAngle += vr.wheelVel * fixedDtMs;
      const drag = vr.brakeUsed ? 0.9905 : 0.9938;
      vr.wheelVel *= Math.pow(drag, stepScale);

      const idx = this.getVolcanoRouletteIndexForAngle(vr.wheelAngle);
      if (idx !== vr.currentIndex) {
        vr.currentIndex = idx;
        this.audio.playRouletteTick(Math.min(1, vr.wheelVel / 0.022));
        this.triggerHaptic(8);
      }

      Matter.Body.setPosition(capBody, { x: vr.x, y: vr.y });
      Matter.Body.setVelocity(capBody, { x: 0, y: 0 });
      if (capInst) {
        capInst.prevX = vr.x;
        capInst.prevY = vr.y;
      }

      if (vr.wheelVel <= 0.00048 || vr.timerMs >= 4200) {
        vr.wheelVel = 0;
        vr.selectedIndex = this.getVolcanoRouletteIndexForAngle(vr.wheelAngle);
        vr.currentIndex = vr.selectedIndex;
        vr.phase = 'REVEAL';
        vr.timerMs = 0;
        vr.flashMs = 520;
        if (!vr.rewardAwarded) {
          vr.rewardAwarded = true;
          const won = this.activeVolcanoOptions[vr.selectedIndex] ?? FIRE_ROULETTE_OPTIONS[0];
          this.state.awardWhirlpoolRouletteBonus(won.id, vr.x, vr.y);
          if (won.id === 'catchMode' && this.fireCatch.phase === 'IDLE') {
            this.rouletteCatchQueued = true;
          } else if (won.id === 'itemShop') {
            this.rouletteItemShopQueued = true;
          } else if (won.id === 'abyssalBoss') {
            this.rouletteBossArenaQueued = true;
          } else if (won.id === 'evoMode') {
            this.rouletteEvoModeQueued = true;
          }
          this.audio.playRouletteWin();
          this.triggerHaptic(26);
          this.camera.triggerShake(1.8, 120);
          this.spawnVolcanoEmbers(vr.x, vr.y, 14);
        }
      }
      return;
    }

    if (vr.phase === 'REVEAL') {
      const dur = 950;
      Matter.Body.setPosition(capBody, { x: vr.x, y: vr.y });
      Matter.Body.setVelocity(capBody, { x: 0, y: 0 });
      if (capInst) {
        capInst.prevX = vr.x;
        capInst.prevY = vr.y;
      }
      if (vr.timerMs >= dur) {
        if (this.rouletteItemShopQueued) {
          this.resetVolcanoRoulette();
          for (const l of this.arcLanes) l.lit = false;
          this.openItemShopFromRoulette();
          return;
        }
        if (this.rouletteBossArenaQueued) {
          this.resetVolcanoRoulette();
          for (const l of this.arcLanes) l.lit = false;
          this.enterBossArena();
          return;
        }
        vr.phase = 'ERUPTING';
        vr.timerMs = 0;
        vr.flashMs = 260;
      }
      return;
    }

    if (vr.phase === 'ERUPTING') {
      const dur = 240;
      const frac = Math.min(1, vr.timerMs / dur);
      vr.ballDepth = Math.max(0, 1 - frac);
      Matter.Body.setPosition(capBody, { x: vr.x, y: vr.y - frac * 10 });
      Matter.Body.setVelocity(capBody, { x: 0, y: 0 });
      if (capInst) {
        capInst.prevX = vr.x;
        capInst.prevY = vr.y - frac * 10;
      }

      if (vr.timerMs >= dur) {
        const dirX = Math.random() < 0.5 ? -1 : 1;
        const spitVx = dirX * (2.6 + Math.random() * 1.4);
        const spitVy = -(9.8 + Math.random() * 1.4);
        vr.ballCaptured = false;
        vr.ballBody = null;
        vr.ballDepth = 0;
        capBody.collisionFilter.mask = BALL_COLLISION_MASK;
        Matter.Body.setPosition(capBody, { x: vr.x, y: vr.y - 12 });
        Matter.Body.setVelocity(capBody, { x: spitVx, y: spitVy });
        if (capInst) {
          capInst.prevX = vr.x;
          capInst.prevY = vr.y - 12;
        }

        this.audio.playWhirlpoolSpit();
        this.triggerHaptic(22);
        this.camera.triggerShake(1.8, 100);
        this.spawnVolcanoEmbers(vr.x, vr.y, 16);

        const shouldQueueCatch = this.rouletteCatchQueued;
        const shouldQueueEvo = this.rouletteEvoModeQueued;
        this.resetVolcanoRoulette();
        for (const l of this.arcLanes) l.lit = false;
        if (shouldQueueCatch) {
          this.startFireCatchMode();
        } else if (shouldQueueEvo) {
          this.state.upgradeModeQueued = true;
        }
      }
    }
  }

  getVolcanoLaneForPower(power: number): number {
    if (power < 0.68) return 3;
    if (power < 0.79) return 2;
    if (power < 0.90) return 1;
    return 0;
  }

  private updateEmberIntercept(fixedDtMs: number, dtSec: number): void {
    const oz = this.rescueBoost;
    const inChute = this.isBallInPlungerLane();
    if (!inChute) {
      oz.launchedOnce = false;
      oz.armed = false;
    } else if (oz.launchedOnce && !oz.armed && !oz.orbActive) {
      if (this.ball.velocity.y > 0.35 && this.ball.position.y < this.plunger.restingY - 36) {
        oz.armed = true;
      }
    } else if (oz.armed && this.ball.position.y >= this.plunger.restingY - BALL_CONFIG.radius - 6 && Math.abs(this.ball.velocity.y) < 0.85) {
      oz.armed = false;
      oz.launchedOnce = false;
    }

    if (oz.orbActive) {
      oz.orbY += oz.orbVy * (fixedDtMs / 16.666);
      oz.trail.push({ x: oz.orbX + (Math.random() - 0.5) * 4, y: oz.orbY + 5, r: 2.5, alpha: 0.92 });
      if (oz.trail.length > 12) oz.trail.shift();
      if (inChute && oz.orbY <= this.ball.position.y + BALL_CONFIG.radius + 10) {
        oz.orbActive = false;
        oz.armed = false;
        oz.launchedOnce = false;
        oz.splatMs = 400;
        oz.splatX = this.ball.position.x;
        oz.splatY = this.ball.position.y;
        Matter.Body.setVelocity(this.ball, { x: 0, y: -23.5 });
        this.volcanoCrater.lastLaunchPower = 0.85;
        this.volcanoCrater.targetLaneIndex = this.getVolcanoLaneForPower(0.85);
        this.volcanoCrater.launchArmed = true;
        this.audio.playRescueBoostImpact();
        this.camera.triggerShake(2.4, 120);
        this.state.showBanner('INJECT BOOST!', 'RAIL INTERCEPT!', PALETTE.WHITE, '#F2643B', 1100);
      } else if (oz.orbY < 165) {
        oz.orbActive = false;
      }
    }
    for (let i = oz.trail.length - 1; i >= 0; i--) {
      oz.trail[i].alpha -= dtSec * 3.1;
      if (oz.trail[i].alpha <= 0) oz.trail.splice(i, 1);
    }
    if (oz.splatMs > 0) oz.splatMs = Math.max(0, oz.splatMs - fixedDtMs);
    if (oz.recoilMs > 0) oz.recoilMs = Math.max(0, oz.recoilMs - fixedDtMs);
  }

  private updateVolcanoCrater(fixedDtMs: number): void {
    const vc = this.volcanoCrater;
    if (
      this.state.phase !== 'READY' &&
      this.state.skillShotRemainingMs <= 0 &&
      !vc.launchArmed &&
      !vc.active
    ) {
      vc.skillShotLaneIndex = -1;
    }

    // 1. Smooth 3-stage crater animation: APPROACH (180ms arc) -> RUMBLE (240ms) -> ERUPT (135ms river glide)
    if (vc.active && vc.ballBody) {
      const body = vc.ballBody;
      vc.stageElapsedMs += fixedDtMs;

      if (vc.stage === 'approach') {
        const dur = 180;
        const u = Math.min(1, vc.stageElapsedMs / dur);
        // Smooth ease-out quadratic Bézier curving naturally over the rim into the crater mouth
        const e = 1 - (1 - u) * (1 - u);
        const ctrlX = (vc.entryX + vc.x) * 0.5;
        const ctrlY = Math.min(vc.entryY, vc.y) - 12;
        const mt = 1 - e;
        const px = mt * mt * vc.entryX + 2 * mt * e * ctrlX + e * e * vc.x;
        const py = mt * mt * vc.entryY + 2 * mt * e * ctrlY + e * e * vc.y;
        Matter.Body.setPosition(body, { x: px, y: py });
        Matter.Body.setVelocity(body, { x: 0, y: 0 });
        if (u >= 1) {
          vc.stage = 'rumble';
          vc.stageElapsedMs = 0;
          vc.rumbleMs = 240;
          this.audio.playPopBumper();
          this.camera.triggerShake(1.2, 160);
        }
        return;
      }

      if (vc.stage === 'rumble') {
        vc.rumbleMs = Math.max(0, vc.rumbleMs - fixedDtMs);
        const jitterX = (Math.random() - 0.5) * 2.0;
        const jitterY = (Math.random() - 0.5) * 1.4;
        Matter.Body.setPosition(body, { x: vc.x + jitterX, y: vc.y + jitterY });
        Matter.Body.setVelocity(body, { x: 0, y: 0 });

        if (vc.rumbleMs <= 0) {
          vc.stage = 'erupt';
          vc.stageElapsedMs = 0;
          vc.eruptFlashMs = 300;
          const lane = this.topLanes[vc.targetLaneIndex] ?? this.topLanes[2];
          if (lane) {
            const dirX = -Math.sin(lane.angleRad);
            const dirY = Math.cos(lane.angleRad);
            vc.exitX = lane.x - dirX * 14;
            vc.exitY = lane.y - dirY * 14;
          } else {
            vc.exitX = vc.x;
            vc.exitY = 122;
          }
          this.audio.playSkywayLaunch();
          this.camera.triggerShake(1.8, 100);
          this.triggerHaptic(16);
        }
        return;
      }

      if (vc.stage === 'erupt') {
        const dur = 135;
        const u = Math.min(1, vc.stageElapsedMs / dur);
        // Smooth curved glide down the target lava river centerline so outer lanes (F/E) clear adjacent posts cleanly
        const e = u * u * (3 - 2 * u);
        const lane = this.topLanes[vc.targetLaneIndex] ?? this.topLanes[2];
        const ctrlX = lane ? lane.x : vc.exitX;
        const ctrlY = vc.y + 38;
        const mt = 1 - e;
        const px = mt * mt * vc.x + 2 * mt * e * ctrlX + e * e * vc.exitX;
        const py = mt * mt * vc.y + 2 * mt * e * ctrlY + e * e * vc.exitY;
        Matter.Body.setPosition(body, { x: px, y: py });
        Matter.Body.setVelocity(body, { x: 0, y: 0 });

        if (u >= 1) {
          vc.active = false;
          vc.stage = 'idle';
          vc.stageElapsedMs = 0;
          vc.ballBody = null;
          body.collisionFilter.mask = BALL_COLLISION_MASK;

          if (lane) {
            const dirX = -Math.sin(lane.angleRad);
            const dirY = Math.cos(lane.angleRad);
            Matter.Body.setVelocity(body, { x: dirX * 6.6, y: dirY * 6.6 });
          } else {
            Matter.Body.setVelocity(body, { x: 0, y: 6.4 });
          }
        }
        return;
      }
      return;
    }

    // 2. Capture launched ball curving out of the shooter gate across the top core arch
    if (!vc.launchArmed) return;
    const b = this.ball;
    if (this.isBallElevated(b) || this.isBodyInPlungerLane(b)) return;

    // If ball drops below the upper arch without reaching the summit, disarm cleanly
    if (b.position.y > 185) {
      vc.launchArmed = false;
      return;
    }

    if (b.position.x < 276 && b.position.y < 112) {
      vc.launchArmed = false;
      vc.active = true;
      vc.stage = 'approach';
      vc.stageElapsedMs = 0;
      vc.entryX = b.position.x;
      vc.entryY = b.position.y;
      vc.ballBody = b;
      vc.rumbleMs = 0;
      vc.targetLaneIndex = this.getVolcanoLaneForPower(vc.lastLaunchPower);
      b.collisionFilter.mask = 0;
      Matter.Body.setVelocity(b, { x: 0, y: 0 });
      // Latch the one-way shooter gate shut now that the ball is curving into the Core
      this.plungerGateOpen = false;
      this.plungerGateBody.collisionFilter.mask = COLLISION_CATEGORY.BALL;
    }
  }

  private spawnPlungerGateSparks(x: number, y: number, count: number, outward: boolean): void {
    const colors = ['#FFF6B8', '#FFE066', '#FF9F1C', '#FF5E24'];
    for (let i = 0; i < count; i++) {
      const life = 220 + Math.random() * 160;
      this.plungerGate.sparks.push({
        x: x + (Math.random() - 0.5) * 8,
        y: y + (Math.random() - 0.5) * 8,
        vx: outward ? -1.6 - Math.random() * 2.6 : (Math.random() - 0.5) * 2.4,
        vy: outward ? -2.4 + Math.random() * 3.8 : -1.8 + Math.random() * 2.2,
        lifeMs: life,
        maxLifeMs: life,
        color: colors[i % colors.length],
      });
    }
  }

  private updateLavaCave(fixedDtMs: number): void {
    const c = this.lavaCave;
    if (c.rockCrackFlashMs > 0) c.rockCrackFlashMs = Math.max(0, c.rockCrackFlashMs - fixedDtMs);
    if (c.rockShakeMs > 0) c.rockShakeMs = Math.max(0, c.rockShakeMs - fixedDtMs);
    if (c.rockBreakAnimMs > 0) c.rockBreakAnimMs = Math.max(0, c.rockBreakAnimMs - fixedDtMs);
    if (this.lavaCaveSealBody) {
      this.lavaCaveSealBody.collisionFilter.mask =
        c.rockHits < c.rockHitsRequired ? COLLISION_CATEGORY.BALL : 0;
    }
    if (c.rockShards.length > 0) {
      const step = fixedDtMs / 16.666;
      for (let i = c.rockShards.length - 1; i >= 0; i--) {
        const sh = c.rockShards[i];
        sh.x += sh.vx * step;
        sh.y += sh.vy * step;
        sh.vy += 0.14 * step;
        sh.rot += sh.vrot * step;
        sh.lifeMs -= fixedDtMs;
        if (sh.lifeMs <= 0) c.rockShards.splice(i, 1);
      }
    }
    if (c.sparks.length > 0) {
      const step = fixedDtMs / 16.666;
      for (let i = c.sparks.length - 1; i >= 0; i--) {
        const sp = c.sparks[i];
        sp.x += sp.vx * step;
        sp.y += sp.vy * step;
        sp.vx *= Math.pow(0.96, step);
        sp.vy *= Math.pow(0.96, step);
        sp.lifeMs -= fixedDtMs;
        if (sp.lifeMs <= 0) c.sparks.splice(i, 1);
      }
    }

    if (c.stage === 'idle') return;
    c.stageElapsedMs += fixedDtMs;

    if (c.stage === 'swallow') {
      const body = c.ballBody;
      if (!body) {
        c.stage = 'idle';
        c.stageElapsedMs = 0;
        return;
      }
      const dur = 170;
      const u = Math.min(1, c.stageElapsedMs / dur);
      const e = 1 - (1 - u) * (1 - u);
      Matter.Body.setPosition(body, {
        x: c.entryX + (c.x - c.entryX) * e,
        y: c.entryY + (c.y + 4 - c.entryY) * e,
      });
      Matter.Body.setVelocity(body, { x: 0, y: 0 });
      if (u >= 1) {
        c.stage = 'charge';
        c.stageElapsedMs = 0;
        c.flashMs = 260;
        this.audio.playBoss1CoreEmerge();
        this.camera.triggerShake(1.4, 180);
      }
      return;
    }

    if (c.stage === 'charge') {
      const body = c.ballBody;
      if (!body) {
        c.stage = 'idle';
        c.stageElapsedMs = 0;
        return;
      }
      const jitterX = (Math.random() - 0.5) * 1.6;
      const jitterY = (Math.random() - 0.5) * 1.4;
      Matter.Body.setPosition(body, { x: c.x + jitterX, y: c.y + 4 + jitterY });
      Matter.Body.setVelocity(body, { x: 0, y: 0 });

      if (c.stageElapsedMs >= 260) {
        c.stage = 'kickout';
        c.stageElapsedMs = 0;
        c.flashMs = 320;
        c.ballBody = null;
        body.collisionFilter.mask = BALL_COLLISION_MASK;
        const exitX = c.x + 8;
        const exitY = c.y + 18;
        Matter.Body.setPosition(body, { x: exitX, y: exitY });
        Matter.Body.setVelocity(body, { x: c.kickVx, y: c.kickVy });

        // Directional flamethrower spark shower behind the blasted ball
        const baseAngle = Math.atan2(c.kickVy, c.kickVx);
        const colors = ['#FFF6C4', '#FFE066', '#FF9F1C', '#FF4D2E'];
        for (let i = 0; i < 12; i++) {
          const ang = baseAngle + (Math.random() - 0.5) * 0.72;
          const spd = 2.6 + Math.random() * 4.4;
          const life = 220 + Math.random() * 220;
          c.sparks.push({
            x: exitX + (Math.random() - 0.5) * 6,
            y: exitY + (Math.random() - 0.5) * 6,
            vx: Math.cos(ang) * spd,
            vy: Math.sin(ang) * spd,
            lifeMs: life,
            maxLifeMs: life,
            size: i % 3 === 0 ? 3 : 2,
            color: colors[i % colors.length],
          });
        }

        this.audio.playSkywayLaunch();
        this.camera.triggerShake(2.4, 140);
        this.triggerHaptic(22);

        const mult = this.getGuardianNodeMultiplier();
        c.hits += 1;
        this.state.shopStore.addCredits(CREDIT_REWARDS.CAVE_ENTRY);
        this.state.reportMissionEvent('center_pocket', c.x, c.y);
        if (c.hits === 2) {
          this.state.addScore(SCORE_VALUES.CAVE_ENTRY * mult, true, c.x, c.y - 14, '#FFB84D');
          if (this.balls.length < 2) {
            this.spawnMultiball();
          }
        } else if (c.hits >= 3) {
          c.hits = 0;
          c.caveNodeSpawns += 1;
          this.state.addScore(SCORE_VALUES.CAVE_ENTRY * mult, true, c.x, c.y - 16, '#FF6B35');
          if (c.caveNodeSpawns >= 3) {
            c.caveNodeSpawns = 0;
            this.enterBossArena();
          } else {
            this.state.showBanner(
              'MSF SHELL POPPED!',
              `+${(SCORE_VALUES.CAVE_ENTRY * mult).toLocaleString()} PTS  +${CREDIT_REWARDS.CAVE_ENTRY}P (${c.caveNodeSpawns}/3 BOSS)`,
              PALETTE.WHITE,
              '#F2643B',
              1600,
            );
          }
        } else {
          this.state.addScore(SCORE_VALUES.CAVE_ENTRY * mult, true, c.x, c.y - 14, '#FFB84D');
        }
      }
      return;
    }

    if (c.stage === 'kickout' && c.stageElapsedMs >= 340) {
      c.stage = 'idle';
      c.stageElapsedMs = 0;
    }
  }

  private updateGuidedRails(fixedDtMs: number): void {
    const dtSec = fixedDtMs / 1000;
    if (this.caveNodeamp.active && this.caveNodeamp.ballBody) {
      const body = this.caveNodeamp.ballBody;
      this.caveNodeamp.u += dtSec * 1.15;
      const pt = this.samplePath(this.caveNodeamp.path, Math.min(1, this.caveNodeamp.u));
      Matter.Body.setPosition(body, pt);
      Matter.Body.setVelocity(body, { x: 0, y: 0 });
      if (this.caveNodeamp.u >= 1) {
        this.caveNodeamp.active = false;
        this.caveNodeamp.ballBody = null;
        this.lastRampExitMs = this.simTimeMs;
        body.collisionFilter.mask = BALL_COLLISION_MASK;
        // Pop out cleanly from the Subterranean Magma Tunnel Exit Portal down the right K inlane
        Matter.Body.setPosition(body, {
          x: this.caveNodeamp.tunnelExit.x,
          y: this.caveNodeamp.tunnelExit.y,
        });
        Matter.Body.setVelocity(body, { x: 0, y: 5.8 });
        const exitColors = ['#FFF6B8', '#FFE066', '#FF9F1C', '#FF5E24'];
        for (let i = 0; i < 8; i++) {
          const ang = Math.PI * 0.25 + Math.random() * Math.PI * 0.5;
          const spd = 1.4 + Math.random() * 2.2;
          const life = 220 + Math.random() * 140;
          this.caveNodeamp.kickSparks.push({
            x: this.caveNodeamp.tunnelExit.x + (Math.random() - 0.5) * 6,
            y: this.caveNodeamp.tunnelExit.y,
            vx: Math.cos(ang) * spd * 0.7,
            vy: Math.sin(ang) * spd,
            lifeMs: life,
            maxLifeMs: life,
            color: exitColors[i % exitColors.length],
          });
        }
        this.caveNodeamp.climbs += 1;
        this.caveNodeamp.isKickerAlt = this.caveNodeamp.climbs >= 3;
        const mult = this.getGuardianNodeMultiplier();
        this.state.rampCompletions += 1;
        this.state.addScore(SCORE_VALUES.UPPER_RAMP * mult, true, pt.x, pt.y - 16, '#FF9F1C');
        this.state.shopStore.addCredits(CREDIT_REWARDS.RAMP_COMPLETE);
        this.state.reportMissionEvent('ramp', pt.x, pt.y);
        this.audio.playPopBumper();
        this.audio.playRampComplete();
        if (
          this.caveNodeamp.climbs % 3 === 0 &&
          !this.fireCatch.active &&
          !this.fireBoss.active &&
          !this.state.upgradeModeActive
        ) {
          const canUpgrade = getUpgradableCandidates(this.state, 'table2').length > 0;
          if (canUpgrade && Math.random() < 0.4) {
            this.state.upgradeModeQueued = true;
            this.audio.playTopLanesComplete();
            this.state.showBanner(
              'MSF UPG SURGE!',
              'CHOOSE A TOOL TO UPGRADE!',
              PALETTE.WHITE,
              '#FFE066',
              1800,
            );
          } else {
            this.startFireCatchMode();
          }
        }
      }
    }
    if (this.flameSkyway.active && this.flameSkyway.ballBody) {
      const body = this.flameSkyway.ballBody;
      this.flameSkyway.u += dtSec * 1.05;
      const pt = this.samplePath(this.flameSkyway.path, Math.min(1, this.flameSkyway.u));
      Matter.Body.setPosition(body, pt);
      Matter.Body.setVelocity(body, { x: 0, y: 0 });
      if (this.flameSkyway.u >= 1) {
        this.flameSkyway.active = false;
        this.flameSkyway.ballBody = null;
        this.lastSkywayExitMs = this.simTimeMs;
        this.flameSkyway.trips += 1;
        const mult = this.getGuardianNodeMultiplier();
        this.state.rampCompletions += 1;
        this.state.addScore(SCORE_VALUES.SKYWAY_RAMP * mult, true, pt.x, pt.y - 12, '#FFB84D');
        this.state.shopStore.addCredits(CREDIT_REWARDS.SKYWAY_RAMP);
        this.state.reportMissionEvent('skyway_ramp', pt.x, pt.y);
        this.audio.playRampComplete();
        if (this.flameSkyway.trips >= 3) {
          this.flameSkyway.trips = 0;
          if (this.fireCatch.phase !== 'IDLE' || this.state.upgradeModeActive) {
            this.fireBossDeferredByCatch = true;
            this.state.showBanner(
              'UPLINK BOSS QUEUED!',
              this.state.upgradeModeActive ? 'AFTER UPG MODE' : 'AFTER CAPTURE MODE',
              PALETTE.WHITE,
              '#FFE066',
              1500,
            );
          } else if (!this.fireBoss.active) {
            this.spawnFireBoss();
          }
        }
        const vc = this.volcanoCrater;
        if (!vc.active) {
          vc.launchArmed = false;
          vc.active = true;
          vc.stage = 'rumble';
          vc.stageElapsedMs = 0;
          vc.rumbleMs = 220;
          vc.ballBody = body;
          vc.targetLaneIndex = Math.floor(Math.random() * 4);
          body.collisionFilter.mask = 0;
          Matter.Body.setPosition(body, { x: vc.x, y: vc.y });
          Matter.Body.setVelocity(body, { x: 0, y: 0 });
        } else {
          body.collisionFilter.mask = BALL_COLLISION_MASK;
          Matter.Body.setPosition(body, { x: vc.x, y: 92 });
          Matter.Body.setVelocity(body, { x: (Math.random() - 0.5) * 2.5, y: 6.4 });
        }
      }
    }
    if (this.cliffMartRamp.active && this.cliffMartRamp.ballBody) {
      const body = this.cliffMartRamp.ballBody;
      this.cliffMartRamp.u += dtSec * 1.55;
      const pt = this.samplePath(this.cliffMartRamp.path, Math.min(1, this.cliffMartRamp.u));
      Matter.Body.setPosition(body, pt);
      Matter.Body.setVelocity(body, { x: 0, y: 0 });
      if (this.cliffMartRamp.u >= 1) {
        this.cliffMartRamp.active = false;
        this.cliffMartRamp.ballBody = null;
        this.lastCliffMartExitMs = this.simTimeMs;
        this.mansion.flashMs = 320;
        this.mansionBall = body;
        this.state.phase = 'ITEM_SHOP';
        this.state.itemShopOpen = true;
        this.audio.startItemShopMusic();
        this.onOpenItemShop?.();
      }
    }
  }

  private resetRampCrestGate(): void {
    const eg = this.rampCrestGate;
    eg.berriesCollected = 0;
    eg.open = false;
    eg.openProgress = 0;
    eg.bounceMs = 0;
    eg.unlockFlashMs = 0;
    eg.berryRespawnDelayMs = 0;
    eg.lastSpotIndex = -1;
    eg.activeBerry = null;
    eg.sparks = [];
    if (this.rampCrestGateBody) {
      this.rampCrestGateBody.collisionFilter.mask = COLLISION_CATEGORY.BALL;
    }
    this.state.itemShopOpen = false;
    this.spawnNextFireBerry();
  }

  private spawnNextFireBerry(): void {
    const eg = this.rampCrestGate;
    if (eg.open || eg.berriesCollected >= eg.berriesRequired) {
      eg.activeBerry = null;
      return;
    }
    const spec = FIRE_BERRY_SEQUENCE[eg.berriesCollected % FIRE_BERRY_SEQUENCE.length];
    const candidates: number[] = [];
    for (let i = 0; i < FIRE_BERRY_SPAWN_SPOTS.length; i++) {
      if (i === eg.lastSpotIndex) continue;
      const spot = FIRE_BERRY_SPAWN_SPOTS[i];
      const farFromAllBalls = this.balls.every(
        (bInst) => Math.hypot(bInst.body.position.x - spot.x, bInst.body.position.y - spot.y) >= 55,
      );
      if (farFromAllBalls) candidates.push(i);
    }
    const pickIdx =
      candidates.length > 0
        ? candidates[Math.floor(Math.random() * candidates.length)]
        : (eg.lastSpotIndex + 1) % FIRE_BERRY_SPAWN_SPOTS.length;
    const spot = FIRE_BERRY_SPAWN_SPOTS[pickIdx];
    eg.lastSpotIndex = pickIdx;
    eg.activeBerry = {
      kind: spec.kind,
      name: spec.name,
      x: spot.x,
      y: spot.y,
      spawnAnimMs: 260,
      bobPhase: Math.random() * Math.PI * 2,
    };
  }

  private spawnRampCrestSparks(x: number, y: number, count: number): void {
    const colors = ['#FFF6B8', '#FFE066', '#FF9F1C', '#E63946'];
    for (let i = 0; i < count; i++) {
      const ang = (i * Math.PI * 2) / Math.max(1, count) + (Math.random() - 0.5) * 0.4;
      const spd = 1.6 + Math.random() * 2.6;
      const life = 240 + Math.random() * 180;
      this.rampCrestGate.sparks.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        lifeMs: life,
        maxLifeMs: life,
        color: colors[i % colors.length],
      });
    }
  }

  private updateRampCrestGate(fixedDtMs: number): void {
    const eg = this.rampCrestGate;
    if (this.rampCrestGateBody) {
      this.rampCrestGateBody.collisionFilter.mask = eg.open ? 0 : COLLISION_CATEGORY.BALL;
    }
    if (eg.bounceMs > 0) eg.bounceMs = Math.max(0, eg.bounceMs - fixedDtMs);
    if (eg.unlockFlashMs > 0) eg.unlockFlashMs = Math.max(0, eg.unlockFlashMs - fixedDtMs);

    const targetOpen = eg.open ? 1 : 0;
    const stepRate = fixedDtMs / 320;
    if (eg.openProgress < targetOpen) {
      eg.openProgress = Math.min(1, eg.openProgress + stepRate);
    } else if (eg.openProgress > targetOpen) {
      eg.openProgress = Math.max(0, eg.openProgress - stepRate);
    }

    if (eg.sparks.length > 0) {
      const step = fixedDtMs / 16.666;
      for (let i = eg.sparks.length - 1; i >= 0; i--) {
        const sp = eg.sparks[i];
        sp.x += sp.vx * step;
        sp.y += sp.vy * step;
        sp.vx *= Math.pow(0.95, step);
        sp.vy *= Math.pow(0.95, step);
        sp.lifeMs -= fixedDtMs;
        if (sp.lifeMs <= 0) eg.sparks.splice(i, 1);
      }
    }

    if (eg.berryRespawnDelayMs > 0) {
      eg.berryRespawnDelayMs = Math.max(0, eg.berryRespawnDelayMs - fixedDtMs);
      if (eg.berryRespawnDelayMs === 0 && !eg.open && !eg.activeBerry) {
        this.spawnNextFireBerry();
      }
    }

    const berry = eg.activeBerry;
    if (!berry) return;
    if (berry.spawnAnimMs > 0) berry.spawnAnimMs = Math.max(0, berry.spawnAnimMs - fixedDtMs);
    berry.bobPhase += fixedDtMs * 0.0055;

    if (this.state.phase !== 'PLAYING' || this.state.isTilted) return;
    for (const bInst of this.balls) {
      const body = bInst.body;
      if (this.isBallElevated(body) || this.isBodyInPlungerLane(body)) continue;
      if (Math.hypot(body.position.x - berry.x, body.position.y - berry.y) <= 21) {
        eg.berriesCollected = Math.min(eg.berriesRequired, eg.berriesCollected + 1);
        eg.activeBerry = null;
        this.state.shopStore.addCredits(CREDIT_REWARDS.BONUS_PICKUP);
        const mult = this.getGuardianNodeMultiplier();
        const pts = this.state.addScore(300 * mult, true, berry.x, berry.y - 14, '#FFE066');
        this.spawnRampCrestSparks(berry.x, berry.y, 10);
        if (eg.berriesCollected >= eg.berriesRequired) {
          eg.open = true;
          eg.unlockFlashMs = 700;
          this.state.itemShopOpen = true;
          this.state.table2Compendium.markSeen('t2_22');
          this.audio.playTopLanesComplete();
          this.triggerHaptic(24);
          this.camera.triggerShake(1.8, 120);
          this.spawnRampCrestSparks(eg.x, eg.y, 14);
          this.state.showBanner('AIR-GAP OPEN!', 'ENTER RAMP TO ARMORY!', PALETTE.WHITE, '#FFE066', 1900);
        } else {
          eg.berryRespawnDelayMs = 180;
          this.audio.playTopLaneLit(eg.berriesCollected);
          this.triggerHaptic(12);
          this.state.showBanner(
            `${berry.name} ${eg.berriesCollected}/${eg.berriesRequired}!`,
            `KEY ACCEPTED +${pts} +${CREDIT_REWARDS.BONUS_PICKUP}P`,
            PALETTE.WHITE,
            '#FF9F1C',
            1250,
          );
        }
        return;
      }
    }
  }

  private samplePath(pts: readonly Vec2[], u: number): Vec2 {
    const idxF = Math.max(0, Math.min(1, u)) * (pts.length - 1);
    const i0 = Math.min(pts.length - 2, Math.floor(idxF));
    const f = idxF - i0;
    return {
      x: pts[i0].x + (pts[i0 + 1].x - pts[i0].x) * f,
      y: pts[i0].y + (pts[i0 + 1].y - pts[i0].y) * f,
    };
  }

  private updateHeatSpinner(fixedDtMs: number): void {
    const stepScale = fixedDtMs / (1000 / 120);
    const absVel = Math.abs(this.heatSpinner.angularVelocity);
    if (absVel < 0.008) {
      this.heatSpinner.angularVelocity = 0;
      return;
    }
    const prev = Math.floor(this.heatSpinner.angleRad / Math.PI);
    this.heatSpinner.angleRad += this.heatSpinner.angularVelocity * stepScale;
    const next = Math.floor(this.heatSpinner.angleRad / Math.PI);
    this.heatSpinner.angularVelocity *= Math.pow(0.99, stepScale);

    const turns = Math.abs(next - prev);
    if (turns > 0 && absVel > 0.09) {
      this.audio.playSpinnerTick(Math.min(1, absVel / 1.1), 'table2');
      const gain =
        this.state.shopStore.getSpinnerChargePerHalfTurn() *
        this.state.toolsetStore.getSpinnerChargeMultiplier() *
        this.spinnerPassChargeScale *
        this.state.getBallStageSpinnerChargeScale();
      const full = this.state.addSpinnerCharge(turns * gain);
      if (full) {
        this.audio.playElectricChargeFull();
        this.state.showBanner('OVERCLOCK!', 'V & N PROXY ARMED!', PALETTE.WHITE, '#F2643B', 1500);
      }
      const mult = this.getGuardianNodeMultiplier();
      this.state.addScore(
        SCORE_VALUES.SPINNER_HALF_TURN * turns * mult,
        true,
        this.heatSpinner.x - 18,
        this.heatSpinner.y - 12,
        '#FFB84D',
      );
    }
  }

  private updateBallSaverAutoLaunch(fixedDtMs: number): void {
    if (this.ballSaverAutoLaunchMs <= 0) return;
    if (!this.isBallInPlungerLane()) {
      this.ballSaverAutoLaunchMs = 0;
      this.plunger.pullRatio = 0;
      this.plunger.isDragging = false;
      return;
    }
    this.ballSaverAutoLaunchMs = Math.max(0, this.ballSaverAutoLaunchMs - fixedDtMs);
    const power = GAME_RULES.BALL_SAVER_AUTO_LAUNCH_POWER;
    if (this.ballSaverAutoLaunchMs > 0) {
      const progress = 1 - this.ballSaverAutoLaunchMs / GAME_RULES.BALL_SAVER_AUTO_LAUNCH_MS;
      const pull = Math.min(1, progress * 1.15) * power;
      this.plunger.pullRatio = pull;
      this.plunger.visualPullRatio = pull;
      this.plunger.isDragging = true;
      this.plunger.springVelocity = 0;
      this.syncPlungerTipBody();
      return;
    }

    this.plunger.pullRatio = 0;
    this.plunger.isDragging = false;
    this.plunger.springVelocity = -(10.5 + power * 14.0);
    this.plunger.blastMs = 240;
    this.plunger.blastPower = power;
    this.plungerGateOpen = true;
    this.plungerGateBody.collisionFilter.mask = 0;

    const launchY = Math.min(this.ball.position.y, this.plunger.restingY - BALL_CONFIG.radius - 2);
    Matter.Body.setPosition(this.ball, { x: BALL_CONFIG.spawnX, y: launchY });
    Matter.Body.setPosition(this.plungerTipBody, {
      x: BALL_CONFIG.spawnX,
      y: this.plunger.restingY + 8 + this.plunger.maxPullPx,
    });
    const variance = 1 + (Math.random() - 0.5) * 0.03;
    const impulse = Math.min(
      PHYSICS_DEFAULTS.plungerMaxImpulse,
      (10.2 + power * (22.8 - 10.2)) * variance,
    );
    Matter.Body.setVelocity(this.ball, { x: 0, y: -impulse });
    this.rescueBoost.launchedOnce = true;
    this.rescueBoost.armed = false;
    this.audio.playPlungerLaunch(power);
    this.camera.triggerShake(1.5, 75);
    this.triggerHaptic(18);
    this.state.phase = 'PLAYING';
  }

  private updatePlungerSpring(fixedDtMs: number): void {
    const dt = fixedDtMs / 1000;
    if (this.plunger.blastMs > 0) this.plunger.blastMs = Math.max(0, this.plunger.blastMs - fixedDtMs);
    if (this.plunger.isDragging) {
      this.plunger.visualPullRatio += (this.plunger.pullRatio - this.plunger.visualPullRatio) * Math.min(1, dt * 28);
    } else {
      const accel = -180 * this.plunger.visualPullRatio - 16 * this.plunger.springVelocity;
      this.plunger.springVelocity += accel * dt;
      this.plunger.visualPullRatio += this.plunger.springVelocity * dt;
      if (Math.abs(this.plunger.visualPullRatio) < 0.004 && Math.abs(this.plunger.springVelocity) < 0.05) {
        this.plunger.visualPullRatio = 0;
        this.plunger.springVelocity = 0;
      }
    }
  }

  private syncPlungerTipBody(): void {
    const eff = Math.max(0, this.plunger.visualPullRatio);
    const tipCenterY = this.plunger.restingY + 8 + eff * this.plunger.maxPullPx;
    Matter.Body.setPosition(this.plungerTipBody, { x: BALL_CONFIG.spawnX, y: tipCenterY });
    if (this.plunger.isDragging && this.isBallInPlungerLane() && this.ball.position.y > this.plunger.restingY - 30) {
      Matter.Body.setPosition(this.ball, { x: BALL_CONFIG.spawnX, y: tipCenterY - 6 - BALL_CONFIG.radius - 0.5 });
      Matter.Body.setVelocity(this.ball, { x: 0, y: 0 });
    }
  }

  private getFlipperUpNormal(side: 'left' | 'right', angle: number): Vec2 {
    if (side === 'left') {
      return { x: Math.sin(angle), y: -Math.cos(angle) };
    }
    return { x: -Math.sin(angle), y: Math.cos(angle) };
  }

  private projectPointOnFlipper(
    flipper: FlipperEntity,
    angle: number,
    px: number,
    py: number,
  ): { cx: number; cy: number; t: number; rawT: number } {
    const reach = flipper.length - flipper.thickness;
    const dirX = Math.cos(angle);
    const dirY = Math.sin(angle);
    const relX = px - flipper.pivotX;
    const relY = py - flipper.pivotY;
    const rawT = reach > 0 ? (relX * dirX + relY * dirY) / reach : 0;
    const t = Math.max(0, Math.min(1, rawT));
    return {
      cx: flipper.pivotX + dirX * (t * reach),
      cy: flipper.pivotY + dirY * (t * reach),
      t,
      rawT,
    };
  }

  private applyFlipperShotVelocity(
    ballBody: Matter.Body,
    flipper: FlipperEntity,
    hitT: number,
    hitAngle: number,
    delta: number,
  ): void {
    const strikeKey = `${flipper.body.label}:${ballBody.id}`;
    this.lastFlipperStrikeMs.set(strikeKey, this.simTimeMs);
    this.lastFlipperBodyStrikeMs.set(flipper.body.label, this.simTimeMs);
    flipper.body.collisionFilter.mask = 0;

    const clampedT = Math.max(0, Math.min(1, hitT));
    const swingSpan = flipper.activeAngle - flipper.restAngle || 1;
    const swingFrac = Math.max(0, Math.min(1, (hitAngle - flipper.restAngle) / swingSpan));
    const timingBiasDeg = (swingFrac - 0.5) * 2.4;

    const isMidLeft = flipper === this.midLeftFlipper;
    const isMidRight = flipper === this.midRightFlipper;
    const rawAimDeg = isMidLeft
      ? 18 + clampedT * 34 + timingBiasDeg
      : isMidRight
        ? -(18 + clampedT * 34) + timingBiasDeg
        : flipper.side === 'left'
          ? -6 + clampedT * 40 + timingBiasDeg
          : 6 - clampedT * 40 + timingBiasDeg;
    const aimRad = rawAimDeg * DEG_TO_RAD;

    const leverRatio = Math.max(0.22, clampedT);
    const stageComp = Math.min(1.85, 1 / Math.max(0.5, this.state.getBallSpeedScale()));
    const normalizedDelta = Math.abs(delta) / stageComp;
    const speedFactor = Math.max(0.78, Math.min(1.08, normalizedDelta / 0.35));
    const baseKick = isMidLeft
      ? 11.4 + leverRatio * 4.4
      : isMidRight
        ? 12.2 + leverRatio * 4.8
        : 12.1 + leverRatio * 5.0;
    const kickMag = baseKick * speedFactor * this.state.getBallShotScale();

    Matter.Body.setVelocity(ballBody, {
      x: Math.sin(aimRad) * kickMag,
      y: -Math.cos(aimRad) * kickMag,
    });
    this.triggerHaptic(14);
    this.camera.triggerShake(0.9, 55);
  }

  private updateFlipper(flipper: FlipperEntity): void {
    const active = flipper.pressed && !this.state.isTilted;
    const target = active ? flipper.activeAngle : flipper.restAngle;
    const stageComp = Math.min(1.85, 1 / Math.max(0.5, this.state.getBallSpeedScale()));
    const maxStep = (active ? this.tuning.flipperUpSpeedRad : FLIPPER_CONFIG.returnSpeedRad) * stageComp;
    const prev = flipper.currentAngle;
    const diff = target - prev;
    const delta = Math.abs(diff) <= maxStep ? diff : Math.sign(diff) * maxStep;
    const nextAngle = prev + delta;
    flipper.currentAngle = nextAngle;
    flipper.angularVelocity = delta;
    const off = flipper.length * 0.5 - flipper.thickness * 0.5;
    Matter.Body.setPosition(flipper.body, {
      x: flipper.pivotX + Math.cos(nextAngle) * off,
      y: flipper.pivotY + Math.sin(nextAngle) * off,
    });
    Matter.Body.setAngle(flipper.body, nextAngle);
    Matter.Body.setAngularVelocity(flipper.body, delta);

    const prevBodyStrikeMs = this.lastFlipperBodyStrikeMs.get(flipper.body.label) ?? -Infinity;
    const inLaunchGrace = this.simTimeMs - prevBodyStrikeMs < 45;
    flipper.body.collisionFilter.mask = inLaunchGrace ? 0 : COLLISION_CATEGORY.BALL;

    // Pre-step sub-stepped swept capsule collision prevents a fast-rising flipper from jumping past any ball
    if (Math.abs(delta) < 0.0005 || inLaunchGrace) return;
    const isRising =
      (flipper.side === 'left' && delta < -0.001) ||
      (flipper.side === 'right' && delta > 0.001);
    if (!isRising) return;

    const reach = flipper.length - flipper.thickness;
    const minDist = BALL_CONFIG.radius + flipper.thickness * 0.5;
    const subSteps = Math.max(2, Math.ceil(Math.abs(delta) / 0.04));

    for (const bInst of this.balls) {
      const ballBody = bInst.body;
      if (this.isBallElevated(ballBody) || this.isBodyInPlungerLane(ballBody)) continue;

      const strikeKey = `${flipper.body.label}:${ballBody.id}`;
      const prevBallStrike = this.lastFlipperStrikeMs.get(strikeKey) ?? -Infinity;
      if (this.simTimeMs - prevBallStrike < 95) continue;

      const bx = ballBody.position.x;
      const by = ballBody.position.y;
      if (Math.hypot(bx - flipper.pivotX, by - flipper.pivotY) > reach + minDist + 8) continue;

      const prevUp = this.getFlipperUpNormal(flipper.side, prev);
      const prevProj = this.projectPointOnFlipper(flipper, prev, bx, by);
      const prevSignedDist = (bx - prevProj.cx) * prevUp.x + (by - prevProj.cy) * prevUp.y;
      if (prevSignedDist < -flipper.thickness * 0.35) continue;

      let hitT = -1;
      let hitAngle = prev;
      for (let s = 1; s <= subSteps; s++) {
        const a = prev + (delta * s) / subSteps;
        const proj = this.projectPointOnFlipper(flipper, a, bx, by);
        const up = this.getFlipperUpNormal(flipper.side, a);
        const dx = bx - proj.cx;
        const dy = by - proj.cy;
        const dist = Math.hypot(dx, dy);
        const signed = dx * up.x + dy * up.y;

        if (proj.rawT >= -0.22 && proj.rawT <= 1.06 && (dist < minDist || (prevSignedDist >= -2 && signed < minDist))) {
          hitT = proj.t;
          hitAngle = a;
          break;
        }
      }

      if (hitT < 0) continue;

      const finalUp = this.getFlipperUpNormal(flipper.side, nextAngle);
      const finalCx = flipper.pivotX + Math.cos(nextAngle) * (hitT * reach);
      const finalCy = flipper.pivotY + Math.sin(nextAngle) * (hitT * reach);
      const pushDist = minDist + 1.4;
      const clampedPushX = Math.max(
        12 + BALL_CONFIG.radius + 0.5,
        Math.min(310 - BALL_CONFIG.radius - 0.5, finalCx + finalUp.x * pushDist),
      );
      Matter.Body.setPosition(ballBody, {
        x: clampedPushX,
        y: finalCy + finalUp.y * pushDist,
      });
      this.applyFlipperShotVelocity(ballBody, flipper, hitT, hitAngle, delta);
    }
  }

  private guardBallAgainstFlipper(
    ballBody: Matter.Body,
    flipper: FlipperEntity,
    prevX: number,
    prevY: number,
    prevAngle: number,
  ): void {
    const strikeKey = `${flipper.body.label}:${ballBody.id}`;
    const prevStrike = this.lastFlipperStrikeMs.get(strikeKey) ?? -Infinity;
    if (this.simTimeMs - prevStrike < 55) return;

    const reach = flipper.length - flipper.thickness;
    const minDist = BALL_CONFIG.radius + flipper.thickness * 0.5;
    const bx = ballBody.position.x;
    const by = ballBody.position.y;
    if (Math.hypot(bx - flipper.pivotX, by - flipper.pivotY) > reach + minDist + 24) return;

    const a = flipper.currentAngle;
    const disp = Math.hypot(bx - prevX, by - prevY);
    const subSteps = Math.max(1, Math.ceil(disp / (minDist * 0.65)));

    let hitProj: { cx: number; cy: number; t: number; rawT: number } | null = null;
    let hitUp: Vec2 | null = null;
    let hitAngle = a;

    for (let s = 1; s <= subSteps; s++) {
      const f = s / subSteps;
      const sx = prevX + (bx - prevX) * f;
      const sy = prevY + (by - prevY) * f;
      const pf = (s - 1) / subSteps;
      const px = prevX + (bx - prevX) * pf;
      const py = prevY + (by - prevY) * pf;

      const stepAngle = prevAngle + (a - prevAngle) * f;
      const stepPrevAngle = prevAngle + (a - prevAngle) * pf;
      const upStep = this.getFlipperUpNormal(flipper.side, stepAngle);
      const prevUpStep = this.getFlipperUpNormal(flipper.side, stepPrevAngle);

      const prevProj = this.projectPointOnFlipper(flipper, stepPrevAngle, px, py);
      const currProj = this.projectPointOnFlipper(flipper, stepAngle, sx, sy);

      const prevSigned = (px - prevProj.cx) * prevUpStep.x + (py - prevProj.cy) * prevUpStep.y;
      const currSigned = (sx - currProj.cx) * upStep.x + (sy - currProj.cy) * upStep.y;
      const currDist = Math.hypot(sx - currProj.cx, sy - currProj.cy);

      const inSpan =
        (currProj.rawT >= -0.20 && currProj.rawT <= 1.08) ||
        (prevProj.rawT >= -0.20 && prevProj.rawT <= 1.08);
      if (!inSpan) continue;

      const crossedTop = prevSigned >= -3.5 && currSigned < minDist;
      const deeplyEmbedded = currDist < minDist - 0.25 && prevSigned >= -minDist;
      if (crossedTop || deeplyEmbedded) {
        hitProj = currProj;
        hitUp = upStep;
        hitAngle = stepAngle;
        break;
      }
    }

    if (!hitProj || !hitUp) return;

    const finalUp = this.getFlipperUpNormal(flipper.side, a);
    const finalProj = this.projectPointOnFlipper(flipper, a, hitProj.cx, hitProj.cy);
    const clampedPushX = Math.max(
      12 + BALL_CONFIG.radius + 0.5,
      Math.min(310 - BALL_CONFIG.radius - 0.5, finalProj.cx + finalUp.x * (minDist + 0.4)),
    );
    Matter.Body.setPosition(ballBody, {
      x: clampedPushX,
      y: finalProj.cy + finalUp.y * (minDist + 0.4),
    });

    const isRising =
      (flipper.side === 'left' && flipper.angularVelocity < -0.02) ||
      (flipper.side === 'right' && flipper.angularVelocity > 0.02);
    if (isRising) {
      this.applyFlipperShotVelocity(ballBody, flipper, finalProj.t, hitAngle, flipper.angularVelocity);
      return;
    }

    const vn = ballBody.velocity.x * finalUp.x + ballBody.velocity.y * finalUp.y;
    if (vn < 0) {
      const isHeld = flipper.pressed && Math.abs(flipper.angularVelocity) < 0.02;
      const isGentleRoll = !flipper.pressed && Math.abs(vn) < 5.5;
      const rest = isHeld ? 0.12 : isGentleRoll ? 0.22 : FLIPPER_CONFIG.restitution;
      const tx = -finalUp.y;
      const ty = finalUp.x;
      const vt = (ballBody.velocity.x * tx + ballBody.velocity.y * ty) * (isHeld ? 0.84 : 1);
      Matter.Body.setVelocity(ballBody, {
        x: tx * vt + finalUp.x * -vn * rest,
        y: ty * vt + finalUp.y * -vn * rest,
      });
    }
  }

  private addWallBetween(a: Vec2, b: Vec2, thickness = 10, rest = 0.4, label = 'wall'): void {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy);
    const body = Matter.Bodies.rectangle((a.x + b.x) * 0.5, (a.y + b.y) * 0.5, len + 2, thickness, {
      isStatic: true,
      angle: Math.atan2(dy, dx),
      restitution: rest,
      friction: 0.002,
      frictionStatic: 0.002,
      label,
      collisionFilter: { category: COLLISION_CATEGORY.WALL, mask: COLLISION_CATEGORY.BALL },
    });
    Matter.World.add(this.world, body);
  }

  private buildOuterWallsAndArch(): void {
    this.addWallBetween({ x: 2, y: 180 }, { x: 2, y: 880 }, 20, 0.4);
    this.addWallBetween({ x: 358, y: 180 }, { x: 358, y: 880 }, 20, 0.4);
    this.addWallBetween({ x: 0, y: -10 }, { x: 360, y: -10 }, 24, 0.4, 'hidden');
    this.addWallBetween({ x: 0, y: WORLD_HEIGHT + 24 }, { x: 360, y: WORLD_HEIGHT + 24 }, 24, 0.2, 'hidden');

    const cx = 180;
    const cy = 180;
    const rx = 168;
    const ry = 166;
    const segs = 36;
    for (let i = 0; i <= segs; i++) {
      const t = Math.PI + (Math.PI * i) / segs;
      this.archPoints.push({ x: cx + Math.cos(t) * rx, y: cy + Math.sin(t) * ry });
    }
    // Offset arch colliders outward (matching Table1 spec) so chute exit at x=320..348 has zero protruding lip
    const segThickness = 22;
    for (let i = 0; i < segs; i++) {
      const a = this.archPoints[i];
      const b = this.archPoints[i + 1];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len = Math.hypot(dx, dy);
      const angle = Math.atan2(dy, dx);
      const nx = dy / len;
      const ny = -dx / len;
      const midX = (a.x + b.x) * 0.5 + nx * (segThickness * 0.5);
      const midY = (a.y + b.y) * 0.5 + ny * (segThickness * 0.5);
      const archSeg = Matter.Bodies.rectangle(midX, midY, len + 0.4, segThickness, {
        isStatic: true,
        angle,
        restitution: 0.0,
        friction: 0,
        frictionStatic: 0,
        slop: 0.005,
        label: 'arch',
        collisionFilter: {
          category: COLLISION_CATEGORY.WALL,
          mask: COLLISION_CATEGORY.BALL,
        },
      });
      Matter.World.add(this.world, archSeg);
    }
  }

  private buildPlungerLaneAndGate(): void {
    this.addWallBetween({ x: 315, y: 194 }, { x: 315, y: 874 }, 10, 0.4);
    const dividerCap = Matter.Bodies.circle(315, 194, 5, {
      isStatic: true,
      restitution: 0.4,
      label: 'plunger-divider-cap',
      collisionFilter: { category: COLLISION_CATEGORY.PLAYFIELD, mask: COLLISION_CATEGORY.BALL },
    });
    Matter.World.add(this.world, dividerCap);
    this.plungerTipBody = Matter.Bodies.rectangle(BALL_CONFIG.spawnX, this.plunger.restingY + 8, 22, 12, {
      isStatic: true,
      restitution: 0.15,
      label: 'plunger-tip',
      collisionFilter: { category: COLLISION_CATEGORY.PLAYFIELD, mask: COLLISION_CATEGORY.BALL },
    });
    Matter.World.add(this.world, this.plungerTipBody);
    this.addWallBetween({ x: 320, y: 864 }, { x: 350, y: 864 }, 16, 0.15, 'plunger-floor');

    const p1 = { x: 314, y: 195 };
    const p2 = { x: 347, y: 145 };
    this.plungerGateBody = Matter.Bodies.rectangle(
      (p1.x + p2.x) * 0.5,
      (p1.y + p2.y) * 0.5,
      Math.hypot(p2.x - p1.x, p2.y - p1.y) + 6,
      10,
      {
        isStatic: true,
        angle: Math.atan2(p2.y - p1.y, p2.x - p1.x),
        restitution: 0.35,
        friction: 0,
        label: 'plunger-gate',
        collisionFilter: { category: COLLISION_CATEGORY.PLAYFIELD, mask: 0 },
      },
    );
    Matter.World.add(this.world, this.plungerGateBody);
  }

  private buildInlanesOutlanesAndApron(): void {
    this.addWallBetween({ x: 40, y: 626 }, { x: 40, y: 754 }, 6, 0.35);
    this.addWallBetween({ x: 40, y: 754 }, { x: FLIPPER_CONFIG.leftPivotX, y: FLIPPER_CONFIG.pivotY }, 8, 0.25);
    this.addWallBetween({ x: 282, y: 626 }, { x: 282, y: 754 }, 6, 0.35);
    this.addWallBetween({ x: 282, y: 754 }, { x: FLIPPER_CONFIG.rightPivotX, y: FLIPPER_CONFIG.pivotY }, 8, 0.25);
    this.addWallBetween({ x: 12, y: 794 }, { x: 118, y: 856 }, 12, 0.2, 'apron');
    this.addWallBetween({ x: 310, y: 794 }, { x: 204, y: 856 }, 12, 0.2, 'apron');
  }

  private buildSlingshots(): void {
    // Table1 exact mirrored classic arcade slingshot triangles (gives wide 32px O/K inlanes)
    const leftVerts: readonly [Vec2, Vec2, Vec2] = [
      { x: 72, y: 638 },
      { x: 72, y: 714 },
      { x: 104, y: 732 },
    ];
    const rightVerts: readonly [Vec2, Vec2, Vec2] = [
      { x: 250, y: 638 },
      { x: 250, y: 714 },
      { x: 218, y: 732 },
    ];

    const addSling = (side: 'left' | 'right', verts: readonly [Vec2, Vec2, Vec2], normal: Vec2): void => {
      const [top, outerBot, innerBot] = verts;
      // Smooth rounded corner posts (r = 3.5) with damped restitution so balls don't ping-pong post-to-post
      for (const v of verts) {
        const post = Matter.Bodies.circle(v.x, v.y, 3.5, {
          isStatic: true,
          restitution: 0.30,
          friction: 0.01,
          frictionStatic: 0.01,
          label: `slingshot-post:${side}`,
          collisionFilter: { category: COLLISION_CATEGORY.WALL, mask: COLLISION_CATEGORY.BALL },
        });
        Matter.World.add(this.world, post);
      }
      // Passive vertical outer wall & bottom slope
      this.addWallBetween({ x: top.x, y: top.y + 3 }, { x: outerBot.x, y: outerBot.y - 3 }, 6, 0.35, `slingshot-side:${side}`);
      this.addWallBetween(outerBot, innerBot, 6, 0.35, `slingshot-side:${side}`);

      // Active hypotenuse kicker band
      this.addWallBetween(top, innerBot, 6, PHYSICS_DEFAULTS.slingshotRestitution, `fire-slingshot:${side}`);

      this.slingshots.push({
        side,
        vertices: verts,
        normal,
        flashMs: 0,
        flexMs: 0,
        chainLevel: 0,
      });
    };

    // Steeper ~50 deg upward normal clears the opposite slingshot cleanly and feeds mid-playfield shots
    addSling('left', leftVerts, { x: 0.64, y: -0.77 });
    addSling('right', rightVerts, { x: -0.64, y: -0.77 });
  }

  private buildSlantBumpers(): void {
    const specs: {
      id: number;
      side: 'left' | 'right';
      x: number;
      y: number;
      angle: number;
      kickNormal: Vec2;
    }[] = [
      {
        id: 1,
        side: 'left',
        x: 17,
        y: 595,
        angle: -0.34,
        kickNormal: { x: Math.cos(-0.34), y: Math.sin(-0.34) },
      },
      {
        id: 2,
        side: 'right',
        x: 305,
        y: 595,
        angle: 0.34,
        kickNormal: { x: -Math.cos(0.34), y: -Math.sin(0.34) },
      },
    ];

    for (const sp of specs) {
      const width = 9;
      const height = 28;
      const body = Matter.Bodies.rectangle(sp.x, sp.y, width, height, {
        isStatic: true,
        angle: sp.angle,
        chamfer: { radius: 4 },
        restitution: 0.65,
        friction: 0.005,
        frictionStatic: 0.005,
        label: `fire-slant-bumper:${sp.id}`,
        collisionFilter: {
          category: COLLISION_CATEGORY.PLAYFIELD,
          mask: COLLISION_CATEGORY.BALL,
        },
      });
      Matter.World.add(this.world, body);
      this.slantBumpers.push({
        id: sp.id,
        side: sp.side,
        body,
        x: sp.x,
        y: sp.y,
        width,
        height,
        angle: sp.angle,
        kickNormal: sp.kickNormal,
        lit: false,
        flashMs: 0,
        recoilMs: 0,
      });
    }
  }

  private buildArcRolloverLanes(): void {
    const specs = [
      { label: 'V', x: 26, y: 690 },
      { label: 'U', x: 56, y: 690 },
      { label: 'L', x: 266, y: 690 },
      { label: 'N', x: 296, y: 690 },
    ];
    specs.forEach((sp, i) => {
      const body = Matter.Bodies.circle(sp.x, sp.y, 11, {
        isStatic: true,
        isSensor: true,
        label: `arc-lane:${i}`,
        collisionFilter: { category: COLLISION_CATEGORY.PLAYFIELD, mask: COLLISION_CATEGORY.BALL },
      });
      Matter.World.add(this.world, body);
      this.arcLanes.push({
        index: i,
        label: sp.label,
        x: sp.x,
        y: sp.y,
        angleRad: 0,
        lit: false,
        flashMs: 0,
        body,
      });
    });
  }

  private buildFireRolloverLanes(): void {
    // Lowered & widened F-I-R-E lava-river lanes shifted +28px right (26px clear width, rounded-cap tapered posts)
    const postXs = [158, 189, 220, 251, 282];
    const splayDeg = [7, 3.5, 0, -3.5, -7];
    const laneSplayDeg = [5.25, 1.75, -1.75, -5.25];
    const yMidAt = (x: number): number => 140 + Math.pow((x - 220) / 62, 2) * 7;
    const halfLen = 11;
    const topRadius = 2.6;
    const botRadius = 3.2;
    const labels = ['ML', 'CL', 'NA', 'HA'];

    for (let i = 0; i < postXs.length; i++) {
      const cx = postXs[i];
      const cy = yMidAt(cx);
      const segAngle = (90 + splayDeg[i]) * DEG_TO_RAD;
      const cos = Math.cos(segAngle);
      const sin = Math.sin(segAngle);
      const a = { x: cx - cos * halfLen, y: cy - sin * halfLen };
      const b = { x: cx + cos * halfLen, y: cy + sin * halfLen };

      const coreSeg = Matter.Bodies.rectangle(cx, cy, halfLen * 2, 5.0, {
        isStatic: true,
        angle: segAngle,
        restitution: 0.35,
        friction: 0.02,
        frictionStatic: 0.02,
        label: 'fire-lane-post',
        collisionFilter: { category: COLLISION_CATEGORY.PLAYFIELD, mask: COLLISION_CATEGORY.BALL },
      });
      const topCap = Matter.Bodies.circle(a.x, a.y, topRadius, {
        isStatic: true,
        restitution: 0.35,
        friction: 0.02,
        frictionStatic: 0.02,
        label: 'fire-lane-post',
        collisionFilter: { category: COLLISION_CATEGORY.PLAYFIELD, mask: COLLISION_CATEGORY.BALL },
      });
      const botCap = Matter.Bodies.circle(b.x, b.y, botRadius, {
        isStatic: true,
        restitution: 0.35,
        friction: 0.02,
        frictionStatic: 0.02,
        label: 'fire-lane-post',
        collisionFilter: { category: COLLISION_CATEGORY.PLAYFIELD, mask: COLLISION_CATEGORY.BALL },
      });
      Matter.World.add(this.world, [coreSeg, topCap, botCap]);
      this.topLaneDividers.push({ a, b, topRadius, botRadius });
    }

    for (let i = 0; i < labels.length; i++) {
      const x = (postXs[i] + postXs[i + 1]) * 0.5;
      const y = yMidAt(x);
      const body = Matter.Bodies.circle(x, y, 13, {
        isStatic: true,
        isSensor: true,
        label: `fire-lane:${i}`,
        collisionFilter: { category: COLLISION_CATEGORY.PLAYFIELD, mask: COLLISION_CATEGORY.BALL },
      });
      Matter.World.add(this.world, body);
      this.topLanes.push({
        index: i,
        label: labels[i],
        x,
        y,
        angleRad: (laneSplayDeg[i] ?? 0) * DEG_TO_RAD,
        lit: false,
        flashMs: 0,
        body,
      });
    }
  }

  private buildMagmaBumpers(): void {
    const specs = [
      { id: 1, x: 208, y: 214, r: 16 },
      { id: 2, x: 266, y: 226, r: 16 },
      { id: 3, x: 236, y: 280, r: 16 },
    ];
    for (const sp of specs) {
      const body = Matter.Bodies.circle(sp.x, sp.y, sp.r, {
        isStatic: true,
        restitution: 1.05,
        label: `fire-bumper:${sp.id}`,
        collisionFilter: { category: COLLISION_CATEGORY.PLAYFIELD, mask: COLLISION_CATEGORY.BALL },
      });
      Matter.World.add(this.world, body);
      this.bumpers.push({ id: sp.id, x: sp.x, y: sp.y, radius: sp.r, body, flashMs: 0 });
    }
  }

  private buildDropNodeDropTargets(): void {
    // Low-friction +6.79 deg sloped volcanic burrow den along left wall + outward-sloping basalt ribs & wedge
    // (mirrors Table1 Reef's HoleTarget Cove with top Flame Chimney Vent aimed at HeatNode Skyway)
    const denAngle = Math.atan2(10, 84); // +6.79 deg (+0.1185 rad), aligned with (50,368)->(45,410)->(40,452)
    const addCoveWall = (a: Vec2, b: Vec2, thickness: number, rest: number, label: string): void => {
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len = Math.hypot(dx, dy);
      const body = Matter.Bodies.rectangle((a.x + b.x) * 0.5, (a.y + b.y) * 0.5, len + 2, thickness, {
        isStatic: true,
        angle: Math.atan2(dy, dx),
        restitution: rest,
        friction: 0.002,
        frictionStatic: 0.002,
        label,
        collisionFilter: { category: COLLISION_CATEGORY.PLAYFIELD, mask: COLLISION_CATEGORY.BALL },
      });
      Matter.World.add(this.world, body);
    };

    // Thick solid sloped backing slab tucked between y=346..474 (zero tunneling behind cove, uniform 13px depth)
    const backW = 28;
    const backCx = 18 - (backW / 2) * Math.cos(denAngle);
    const backCy = 411 - (backW / 2) * Math.sin(denAngle);
    const backingBlock = Matter.Bodies.rectangle(backCx, backCy, backW, 128, {
      isStatic: true,
      angle: denAngle,
      restitution: 0.58,
      friction: 0.002,
      frictionStatic: 0.002,
      label: 'dropNode-backing',
      collisionFilter: { category: COLLISION_CATEGORY.PLAYFIELD, mask: COLLISION_CATEGORY.BALL },
    });

    // Steep downward-right top bevel capping the backing slab cleanly
    addCoveWall({ x: 10, y: 332 }, { x: 44, y: 353 }, 10, 0.55, 'dropNode-bevel');

    const ribOpts: Matter.IBodyDefinition = {
      isStatic: true,
      restitution: 0.55,
      friction: 0.002,
      frictionStatic: 0.002,
      label: 'dropNode-backing',
      collisionFilter: { category: COLLISION_CATEGORY.PLAYFIELD, mask: COLLISION_CATEGORY.BALL },
    };
    // Outward-sloping (+35 deg down-right) rounded basalt ribs so gravity drains balls back into play
    const ribs = [
      Matter.Bodies.circle(24, 386, 5.0, ribOpts),
      Matter.Bodies.circle(34, 393, 5.0, ribOpts),
      Matter.Bodies.circle(19, 428, 5.0, ribOpts),
      Matter.Bodies.circle(29, 435, 5.0, ribOpts),
    ];

    // Outward-sloping solid bottom basalt wedge eliminating the lower V-pit
    addCoveWall({ x: 10, y: 465 }, { x: 32, y: 479 }, 8, 0.55, 'dropNode-bevel');
    addCoveWall({ x: 32, y: 479 }, { x: 10, y: 498 }, 8, 0.55, 'dropNode-bevel');
    const bottomWedgeFill = Matter.Bodies.circle(17, 480, 7, ribOpts);

    // Aligned GuardianNode guard sealing y=351..471 flush with the target bank during Frenzy
    this.denGuardianNodeGuard = Matter.Bodies.rectangle(38, 411, 14, 120, {
      isStatic: true,
      angle: denAngle,
      restitution: 0.65,
      friction: 0.002,
      frictionStatic: 0.002,
      label: 'dropNode-backing',
      collisionFilter: { category: COLLISION_CATEGORY.PLAYFIELD, mask: 0 },
    });
    Matter.World.add(this.world, [backingBlock, ...ribs, bottomWedgeFill, this.denGuardianNodeGuard]);

    const positions = [
      { x: 50, y: 368, holeX: 36, holeY: 369 },
      { x: 45, y: 410, holeX: 31, holeY: 411 },
      { x: 40, y: 452, holeX: 26, holeY: 453 },
    ];
    positions.forEach((pos, i) => {
      const body = Matter.Bodies.rectangle(pos.x, pos.y, 12, 30, {
        isStatic: true,
        angle: denAngle,
        chamfer: { radius: 3 },
        friction: 0.002,
        frictionStatic: 0.002,
        restitution: 0.65,
        label: `dropNode-target:${i}`,
        collisionFilter: { category: COLLISION_CATEGORY.PLAYFIELD, mask: COLLISION_CATEGORY.BALL },
      });
      const holeSensor = Matter.Bodies.circle(pos.holeX, pos.holeY, 13.5, {
        isStatic: true,
        isSensor: true,
        label: `dropNode-hole:${i}`,
        collisionFilter: { category: COLLISION_CATEGORY.PLAYFIELD, mask: COLLISION_CATEGORY.BALL },
      });
      Matter.World.add(this.world, [body, holeSensor]);
      this.dropTargets.push({
        id: i,
        x: pos.x,
        y: pos.y,
        holeX: pos.holeX,
        holeY: pos.holeY,
        angleRad: denAngle,
        body,
        isDown: false,
        downAtMs: -Infinity,
        isVariant: false,
        flashMs: 0,
        arcProgress: 1,
      });
    });
    this.rollDropNodeBankVariant();
  }

  private rollDropNodeBankVariant(): void {
    const isVariantBank = Math.random() < 0.25;
    const variantIdx = isVariantBank ? Math.floor(Math.random() * this.dropTargets.length) : -1;
    this.dropTargets.forEach((t, idx) => {
      t.isVariant = idx === variantIdx;
    });
  }

  private spawnDropNodeSparks(x: number, y: number, count: number, variant = false): void {
    const colors = variant
      ? ['#FFFFFF', '#FFF6B8', '#FFE066', '#E6B63A']
      : ['#FFF6B8', '#FFE066', '#FF9F1C', '#FF4D2E'];
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 1.4 + Math.random() * 2.8;
      const life = 220 + Math.random() * 200;
      this.dropNodeDen.sparks.push({
        x: x + (Math.random() - 0.5) * 8,
        y: y + (Math.random() - 0.5) * 8,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 0.4,
        lifeMs: life,
        maxLifeMs: life,
        color: colors[i % colors.length],
      });
    }
  }

  private resetDropNodeDen(): void {
    const vd = this.dropNodeDen;
    if (vd.ballInHole && vd.ballBody) {
      vd.ballBody.collisionFilter.mask = BALL_COLLISION_MASK;
    }
    vd.phase = 'IDLE';
    vd.holeIndex = -1;
    vd.timerMs = 0;
    vd.ballInHole = false;
    vd.ballBody = null;
    vd.ballDepth = 0;
    vd.pushProgress = 0;
    vd.flashMs = 0;
    vd.exitMode = 'side';
  }

  private onDropNodeHoleEntered(holeIndex: number, ballBody: Matter.Body): void {
    const target = this.dropTargets[holeIndex];
    if (!target || !target.isDown) return;
    if (this.state.phase !== 'PLAYING' || this.state.isTilted) return;
    if (
      this.guardianNodeFrenzy.phase !== 'idle' ||
      this.dropBankResetTimerMs > 0 ||
      this.state.upgradeModeActive
    ) {
      return;
    }
    if (this.dropNodeDen.phase !== 'IDLE') return;
    if (this.isBallElevated(ballBody) || this.isBodyInPlungerLane(ballBody)) return;
    if (this.fireCatch.ballCaptured || this.volcanoRoulette.ballCaptured) return;
    if (this.simTimeMs - target.downAtMs < 260) return;
    if (this.simTimeMs - this.lastDropNodeHoleEjectMs < 650) return;

    const vd = this.dropNodeDen;
    vd.phase = 'SWALLOWING';
    vd.holeIndex = holeIndex;
    vd.timerMs = 0;
    vd.ballInHole = true;
    vd.ballBody = ballBody;
    vd.ballDepth = 0;
    vd.pushProgress = 0;
    vd.flashMs = 180;
    vd.exitMode = Math.random() < 0.4 ? 'top' : 'side';

    ballBody.collisionFilter.mask = 0;
    Matter.Body.setVelocity(ballBody, { x: 0, y: 0 });
    Matter.Body.setAngularVelocity(ballBody, 0);

    this.audio.playCaveEnter();
    this.triggerHaptic(12);
    this.spawnDropNodeSparks(target.holeX + 4, target.holeY, 7, target.isVariant);
  }

  private getDropNodeCoveFrontX(y: number): number {
    return 50 - ((y - 368) / 84) * 10;
  }

  private isInDropNodeCoveZone(x: number, y: number): boolean {
    return y >= 340 && y <= 488 && x < this.getDropNodeCoveFrontX(y) + 6;
  }

  private ejectBallsFromDropNodeCove(singleBody?: Matter.Body): void {
    const targets = singleBody ? [singleBody] : this.balls.map((b) => b.body);
    for (const body of targets) {
      if (this.isBallElevated(body) || this.isBodyInPlungerLane(body)) continue;
      if (!this.isInDropNodeCoveZone(body.position.x, body.position.y)) continue;

      const frontX = this.getDropNodeCoveFrontX(body.position.y);
      const outX = Math.max(frontX + 12, body.position.x + 10);
      const outY = Math.max(352, Math.min(472, body.position.y));
      Matter.Body.setPosition(body, { x: outX, y: outY });
      const inst = this.balls.find((b) => b.body === body);
      if (inst) {
        inst.prevX = outX;
        inst.prevY = outY;
      }
      this.dropNodeCoveStallMs.set(body.id, 0);

      if (this.state.isTilted) {
        Matter.Body.setVelocity(body, { x: 4.5, y: 2.5 });
      } else {
        Matter.Body.setVelocity(body, {
          x: 7.4 + Math.random() * 1.4,
          y: -(1.8 + Math.random() * 1.4),
        });
        this.dropNodeDen.flashMs = Math.max(this.dropNodeDen.flashMs, 180);
        this.spawnDropNodeSparks(outX - 6, outY, 8, false);
        this.audio.playCaveTargetPush();
        this.triggerHaptic(14);
      }
    }
  }

  private updateDropNodeCoveAntiStall(fixedDtMs: number): void {
    if (this.state.phase !== 'PLAYING') {
      this.dropNodeCoveStallMs.clear();
      return;
    }
    for (const bInst of this.balls) {
      const body = bInst.body;
      if (this.isBallElevated(body) || this.isBodyInPlungerLane(body)) {
        this.dropNodeCoveStallMs.set(body.id, 0);
        continue;
      }
      const speed = Math.hypot(body.velocity.x, body.velocity.y);
      if (this.isInDropNodeCoveZone(body.position.x, body.position.y) && speed < 1.35) {
        const nextMs = (this.dropNodeCoveStallMs.get(body.id) ?? 0) + fixedDtMs;
        if (nextMs >= 450) {
          this.ejectBallsFromDropNodeCove(body);
        } else {
          this.dropNodeCoveStallMs.set(body.id, nextMs);
        }
      } else {
        this.dropNodeCoveStallMs.set(body.id, 0);
      }
    }
  }

  private updateDropNodeDen(fixedDtMs: number): void {
    if (this.denGuardianNodeGuard) {
      const shouldSeal = this.guardianNodeFrenzy.phase !== 'idle';
      if (shouldSeal && this.denGuardianNodeGuard.collisionFilter.mask === 0) {
        this.ejectBallsFromDropNodeCove();
      }
      this.denGuardianNodeGuard.collisionFilter.mask = shouldSeal ? COLLISION_CATEGORY.BALL : 0;
    }

    const vd = this.dropNodeDen;
    if (vd.flashMs > 0) {
      vd.flashMs = Math.max(0, vd.flashMs - fixedDtMs);
    }
    if (vd.sparks.length > 0) {
      const step = fixedDtMs / 16.666;
      for (let i = vd.sparks.length - 1; i >= 0; i--) {
        const sp = vd.sparks[i];
        sp.x += sp.vx * step;
        sp.y += sp.vy * step;
        sp.vx *= Math.pow(0.95, step);
        sp.vy *= Math.pow(0.95, step);
        sp.lifeMs -= fixedDtMs;
        if (sp.lifeMs <= 0) vd.sparks.splice(i, 1);
      }
    }

    if (vd.phase === 'IDLE') {
      if (
        this.state.phase === 'PLAYING' &&
        !this.state.isTilted &&
        this.guardianNodeFrenzy.phase === 'idle' &&
        this.dropBankResetTimerMs <= 0 &&
        !this.state.upgradeModeActive &&
        !this.fireCatch.ballCaptured &&
        !this.volcanoRoulette.ballCaptured
      ) {
        for (const bInst of this.balls) {
          const body = bInst.body;
          if (this.isBallElevated(body) || this.isBodyInPlungerLane(body)) continue;
          for (const t of this.dropTargets) {
            if (!t.isDown) continue;
            if (Math.hypot(body.position.x - t.holeX, body.position.y - t.holeY) <= 14.5) {
              this.onDropNodeHoleEntered(t.id, body);
              this.updateDropNodeCoveAntiStall(fixedDtMs);
              return;
            }
          }
        }
      }
      this.updateDropNodeCoveAntiStall(fixedDtMs);
      return;
    }

    const target = this.dropTargets[vd.holeIndex];
    const body = vd.ballBody;
    if (!target || (vd.ballInHole && !body)) {
      this.resetDropNodeDen();
      return;
    }

    const capInst = body ? this.balls.find((b) => b.body === body) : undefined;
    const holeX = target.holeX;
    const holeY = target.holeY;
    vd.timerMs += fixedDtMs;

    if (vd.phase === 'SWALLOWING' && body) {
      const dur = 180;
      const frac = Math.min(1, vd.timerMs / dur);
      vd.ballDepth = frac;
      const targetX = holeX - 1;
      const targetY = holeY;
      const bx = body.position.x + (targetX - body.position.x) * 0.28;
      const by = body.position.y + (targetY - body.position.y) * 0.28;
      Matter.Body.setPosition(body, { x: bx, y: by });
      Matter.Body.setVelocity(body, { x: 0, y: 0 });
      if (capInst) {
        capInst.prevX = bx;
        capInst.prevY = by;
      }

      if (vd.timerMs >= dur) {
        vd.phase = 'DROPNODE_PUSH';
        vd.timerMs = 0;
        if (vd.exitMode === 'top') {
          Matter.Body.setPosition(body, { x: vd.topHoleX, y: vd.topHoleY + 4 });
          if (capInst) {
            capInst.prevX = vd.topHoleX;
            capInst.prevY = vd.topHoleY + 4;
          }
          this.spawnDropNodeSparks(vd.topHoleX, vd.topHoleY, 6, target.isVariant);
        }
      }
      return;
    }

    if (vd.phase === 'DROPNODE_PUSH' && body) {
      const dur = 240;
      const frac = Math.min(1, vd.timerMs / dur);
      vd.pushProgress = frac;
      const pushBack = Math.max(0, (frac - 0.25) / 0.75);
      vd.ballDepth = Math.max(0, 1 - pushBack);

      if (vd.exitMode === 'top') {
        const bx = vd.topHoleX;
        const by = vd.topHoleY + 4 - pushBack * 22;
        Matter.Body.setPosition(body, { x: bx, y: by });
        Matter.Body.setVelocity(body, { x: 0, y: 0 });
        if (capInst) {
          capInst.prevX = bx;
          capInst.prevY = by;
        }

        if (vd.timerMs >= dur) {
          vd.ballInHole = false;
          vd.ballBody = null;
          vd.ballDepth = 0;
          vd.pushProgress = 1;
          vd.flashMs = 220;
          target.flashMs = 200;
          vd.phase = 'DROPNODE_RETREAT';
          vd.timerMs = 0;
          this.lastDropNodeHoleEjectMs = this.simTimeMs;

          body.collisionFilter.mask = BALL_COLLISION_MASK;
          const ejectX = vd.topHoleX;
          const ejectY = 326;
          const vx = (Math.random() - 0.5) * 0.4;
          const vy = -(13.8 + Math.random() * 0.8);
          Matter.Body.setPosition(body, { x: ejectX, y: ejectY });
          Matter.Body.setVelocity(body, { x: vx, y: vy });
          if (capInst) {
            capInst.prevX = ejectX;
            capInst.prevY = ejectY;
          }

          const mult = this.getGuardianNodeMultiplier();
          const xAtk = this.state.powerBoostActive ? 2 : 1;
          const variantMult = target.isVariant ? 2 : 1;
          this.state.addScore(
            SCORE_VALUES.TOP_SPIT * mult * xAtk * variantMult,
            true,
            ejectX + 18,
            ejectY - 12,
            target.isVariant ? '#FFE066' : '#FF9F1C',
          );
          this.state.popups.push({
            x: ejectX + 26,
            y: ejectY - 26,
            text: 'UPLINK SPIT!',
            color: target.isVariant ? '#FFE066' : '#FFB84D',
            lifeMs: 950,
            maxLifeMs: 950,
          });
          this.audio.playCaveTargetPush();
          if (target.isVariant) {
            this.audio.playVariantSparkle();
          }
          this.triggerHaptic(20);
          this.camera.triggerShake(1.7, 95);
          this.spawnDropNodeSparks(ejectX, ejectY, target.isVariant ? 16 : 12, target.isVariant);
        }
        return;
      }

      const bx = holeX - 1 + pushBack * 19;
      const by = holeY - pushBack * 2;
      Matter.Body.setPosition(body, { x: bx, y: by });
      Matter.Body.setVelocity(body, { x: 0, y: 0 });
      if (capInst) {
        capInst.prevX = bx;
        capInst.prevY = by;
      }

      if (vd.timerMs >= dur) {
        vd.ballInHole = false;
        vd.ballBody = null;
        vd.ballDepth = 0;
        vd.pushProgress = 1;
        vd.flashMs = 200;
        target.flashMs = 200;
        vd.phase = 'DROPNODE_RETREAT';
        vd.timerMs = 0;
        this.lastDropNodeHoleEjectMs = this.simTimeMs;

        body.collisionFilter.mask = BALL_COLLISION_MASK;
        const ejectX = holeX + 20;
        const ejectY = holeY - 2;
        const vx = 7.8 + Math.random() * 1.6;
        const vy = -(1.4 + Math.random() * 1.8) + (vd.holeIndex - 1) * 0.55;
        Matter.Body.setPosition(body, { x: ejectX, y: ejectY });
        Matter.Body.setVelocity(body, { x: vx, y: vy });
        if (capInst) {
          capInst.prevX = ejectX;
          capInst.prevY = ejectY;
        }

        const mult = this.getGuardianNodeMultiplier();
        const xAtk = this.state.powerBoostActive ? 2 : 1;
        const variantMult = target.isVariant ? 2 : 1;
        this.state.addScore(
          SCORE_VALUES.HOLE_PUSH * mult * xAtk * variantMult,
          true,
          ejectX + 12,
          ejectY - 12,
          target.isVariant ? '#FFE066' : '#FF9F1C',
        );
        this.audio.playCaveTargetPush();
        if (target.isVariant) {
          this.audio.playVariantSparkle();
        }
        this.triggerHaptic(18);
        this.camera.triggerShake(1.4, 85);
        this.spawnDropNodeSparks(ejectX, ejectY, target.isVariant ? 14 : 10, target.isVariant);
      }
      return;
    }

    if (vd.phase === 'DROPNODE_RETREAT') {
      const dur = 200;
      const frac = Math.min(1, vd.timerMs / dur);
      vd.pushProgress = Math.max(0, 1 - frac);
      if (vd.timerMs >= dur) {
        this.resetDropNodeDen();
      }
    }
    this.updateDropNodeCoveAntiStall(fixedDtMs);
  }

  private buildMansionAndLavaCave(): void {
    // Unified Rocky Cliffside Lab Mart massif plateau + seamless basalt shoulder curving into CaveNode's Boss Cave
    const mansionBody = Matter.Bodies.rectangle(this.mansion.x, this.mansion.y + 14, 58, 52, {
      isStatic: true,
      chamfer: { radius: 14 },
      friction: 0.002,
      frictionStatic: 0.002,
      restitution: 0.62,
      label: 'table2-mansion',
      collisionFilter: { category: COLLISION_CATEGORY.PLAYFIELD, mask: COLLISION_CATEGORY.BALL },
    });
    Matter.World.add(this.world, mansionBody);

    // Outer right cliff shoulder connecting Lab Mart plateau seamlessly around CaveNode's integrated cave arch
    this.addWallBetween({ x: 116, y: 168 }, { x: 134, y: 186 }, 7, 0.55, 'lava-cave-roof');
    this.addWallBetween({ x: 134, y: 186 }, { x: 146, y: 206 }, 7, 0.55, 'lava-cave-roof');
    this.addWallBetween({ x: 146, y: 206 }, { x: 148, y: 224 }, 7, 0.55, 'lava-cave-roof');
    // Left rock buttress separating RampCrest Ramp from Boss Cave brow
    this.addWallBetween({ x: 96, y: 212 }, { x: 106, y: 198 }, 7, 0.55, 'lava-cave-roof');
    this.addWallBetween({ x: 106, y: 198 }, { x: 122, y: 196 }, 7, 0.55, 'lava-cave-roof');
    this.addWallBetween({ x: 122, y: 196 }, { x: 136, y: 202 }, 7, 0.55, 'lava-cave-roof');

    this.lavaCaveSealBody = Matter.Bodies.circle(this.lavaCave.x, this.lavaCave.y + 4, 18, {
      isStatic: true,
      restitution: 0.72,
      friction: 0.004,
      frictionStatic: 0.004,
      label: 'lava-cave-seal',
      collisionFilter: { category: COLLISION_CATEGORY.PLAYFIELD, mask: COLLISION_CATEGORY.BALL },
    });

    const caveSensor = Matter.Bodies.circle(this.lavaCave.x, this.lavaCave.y + 4, 15.5, {
      isStatic: true,
      isSensor: true,
      label: 'lava-cave',
      collisionFilter: { category: COLLISION_CATEGORY.PLAYFIELD, mask: COLLISION_CATEGORY.BALL },
    });
    Matter.World.add(this.world, [this.lavaCaveSealBody, caveSensor]);
  }

  private buildCaveNodeampAndFlameSkyway(): void {
    // KickerUnit -> KickerAlt smooth C1-continuous sweeping Magma Ramp (center-right -> apex -> right inlane feed)
    const cubic = (p0: Vec2, p1: Vec2, p2: Vec2, p3: Vec2, steps: number): Vec2[] => {
      const out: Vec2[] = [];
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const mt = 1 - t;
        out.push({
          x: mt * mt * mt * p0.x + 3 * mt * mt * t * p1.x + 3 * mt * t * t * p2.x + t * t * t * p3.x,
          y: mt * mt * mt * p0.y + 3 * mt * mt * t * p1.y + 3 * mt * t * t * p2.y + t * t * t * p3.y,
        });
      }
      return out;
    };
    // KickerUnit -> KickerAlt smooth C1-continuous Magma Ramp (visible wireform stops at tunnelEntry above midRightFlipper, then runs underground to K inlane)
    const ascent = cubic(
      { x: 196, y: 338 },
      { x: 202, y: 250 },
      { x: 228, y: 206 },
      { x: 256, y: 206 },
      10,
    );
    const visibleDescent = cubic(
      { x: 256, y: 206 },
      { x: 296, y: 212 },
      { x: 304, y: 360 },
      this.caveNodeamp.tunnelEntry,
      10,
    );
    const tunnelLeg = cubic(
      this.caveNodeamp.tunnelEntry,
      { x: 292, y: 540 },
      { x: 274, y: 586 },
      this.caveNodeamp.tunnelExit,
      6,
    );
    this.caveNodeamp.path = [...ascent, ...visibleDescent.slice(1), ...tunnelLeg.slice(1)];
    this.caveNodeamp.tunnelStartIdx = ascent.length + visibleDescent.length - 2;
    this.caveNodeamp.tunnelStartU = this.caveNodeamp.tunnelStartIdx / (this.caveNodeamp.path.length - 1);
    // Subtle angled low-friction basalt funnel cheeks guiding left-flipper & mid-paddle shots into KickerUnit Ramp
    this.addWallBetween({ x: 174, y: 356 }, { x: 182, y: 336 }, 5, 0.25, 'ramp-funnel');
    this.addWallBetween({ x: 218, y: 354 }, { x: 210, y: 336 }, 5, 0.25, 'ramp-funnel');

    const rampSensor = Matter.Bodies.circle(this.caveNodeamp.entranceX + 2, this.caveNodeamp.entranceY, 18, {
      isStatic: true,
      isSensor: true,
      label: 'magma-ramp',
      collisionFilter: { category: COLLISION_CATEGORY.PLAYFIELD, mask: COLLISION_CATEGORY.BALL },
    });
    Matter.World.add(this.world, rampSensor);

    // Outside Cliff Path: Magma Updraft Boost at (30, 294) -> climbs outside cliff around top-left arch directly into shifted Core Crater (220, 56)
    const cliffArchPts: Vec2[] = [];
    for (let i = 0; i <= 16; i++) {
      const theta = -Math.PI + (Math.PI * 0.56 * i) / 16;
      cliffArchPts.push({ x: 180 + Math.cos(theta) * 156, y: 180 + Math.sin(theta) * 154 });
    }
    this.flameSkyway.path = [
      { x: 30, y: 294 },
      { x: 24, y: 240 },
      { x: 23, y: 184 },
      ...cliffArchPts,
      ...cubic(
        cliffArchPts[cliffArchPts.length - 1],
        { x: 216, y: 26 },
        { x: 219, y: 40 },
        { x: this.volcanoCrater.x, y: this.volcanoCrater.y },
        5,
      ).slice(1),
    ];
    const skySensor = Matter.Bodies.circle(this.flameSkyway.entranceX, this.flameSkyway.entranceY, 15, {
      isStatic: true,
      isSensor: true,
      label: 'flame-skyway',
      collisionFilter: { category: COLLISION_CATEGORY.PLAYFIELD, mask: COLLISION_CATEGORY.BALL },
    });
    Matter.World.add(this.world, skySensor);

    // RampCrest Berry-Locked Cliff Ramp climbing directly up the left rock face to the Lab Mart threshold
    this.cliffMartRamp.path = cubic(
      { x: this.rampCrestGate.x, y: this.rampCrestGate.y },
      { x: 79, y: 222 },
      { x: 83, y: 186 },
      { x: this.mansion.x - 6, y: this.mansion.y + 20 },
      12,
    );
    this.rampCrestGateBody = Matter.Bodies.circle(this.rampCrestGate.x, this.rampCrestGate.y - 4, 14, {
      isStatic: true,
      restitution: 0.72,
      friction: 0.004,
      frictionStatic: 0.004,
      label: 'rampCrest-gate',
      collisionFilter: { category: COLLISION_CATEGORY.PLAYFIELD, mask: COLLISION_CATEGORY.BALL },
    });
    const cliffMartSensor = Matter.Bodies.circle(this.cliffMartRamp.entranceX, this.cliffMartRamp.entranceY + 4, 18, {
      isStatic: true,
      isSensor: true,
      label: 'cliff-mart-ramp',
      collisionFilter: { category: COLLISION_CATEGORY.PLAYFIELD, mask: COLLISION_CATEGORY.BALL },
    });
    Matter.World.add(this.world, [this.rampCrestGateBody, cliffMartSensor]);
  }

  private buildHeatSpinnerAndKickbacks(): void {
    const spinBody = Matter.Bodies.circle(this.heatSpinner.x, this.heatSpinner.y, this.heatSpinner.radius, {
      isStatic: true,
      isSensor: true,
      label: 'heat-spinner',
      collisionFilter: { category: COLLISION_CATEGORY.PLAYFIELD, mask: COLLISION_CATEGORY.BALL },
    });
    Matter.World.add(this.world, spinBody);

    for (const kb of this.kickbacks) {
      const kbBody = Matter.Bodies.rectangle(kb.x, kb.y, kb.width, kb.height, {
        isStatic: true,
        isSensor: true,
        label: `fire-kickback:${kb.side}`,
        collisionFilter: { category: COLLISION_CATEGORY.PLAYFIELD, mask: COLLISION_CATEGORY.BALL },
      });
      Matter.World.add(this.world, kbBody);
    }
  }

  private buildFlippers(): void {
    const create = (
      side: 'left' | 'right',
      pivotX: number,
      pivotY: number = FLIPPER_CONFIG.pivotY,
      length: number = FLIPPER_CONFIG.length,
      thickness: number = FLIPPER_CONFIG.thickness,
      label = `flipper:${side}`,
      restDeg: number = FLIPPER_CONFIG.restAngleDeg,
      activeDeg: number = FLIPPER_CONFIG.activeAngleDeg,
    ): FlipperEntity => {
      const restAngle = side === 'left' ? restDeg * DEG_TO_RAD : Math.PI - restDeg * DEG_TO_RAD;
      const activeAngle = side === 'left' ? activeDeg * DEG_TO_RAD : Math.PI - activeDeg * DEG_TO_RAD;
      const off = length * 0.5 - thickness * 0.5;
      const body = Matter.Bodies.rectangle(
        pivotX + Math.cos(restAngle) * off,
        pivotY + Math.sin(restAngle) * off,
        length,
        thickness,
        {
          isStatic: true,
          chamfer: { radius: thickness * 0.48 },
          restitution: FLIPPER_CONFIG.restitution,
          label,
          collisionFilter: { category: COLLISION_CATEGORY.PLAYFIELD, mask: COLLISION_CATEGORY.BALL },
        },
      );
      Matter.Body.setAngle(body, restAngle);
      Matter.World.add(this.world, body);
      return {
        side,
        body,
        pivotX,
        pivotY,
        length,
        thickness,
        restAngle,
        activeAngle,
        currentAngle: restAngle,
        angularVelocity: 0,
        pressed: false,
      };
    };
    this.leftFlipper = create('left', FLIPPER_CONFIG.leftPivotX);
    this.rightFlipper = create('right', FLIPPER_CONFIG.rightPivotX);
    // Flush wall-mounted upper flippers resting steeply along left/right walls so lower A-P-E-X lanes stay 100% open
    this.midLeftFlipper = create('left', 16, 536, 44, 10, 'flipper:mid-left', 72, -28);
    this.midRightFlipper = create('right', 306, 536, 44, 10, 'flipper:mid-right', 72, -28);
  }

  private buildCenterDrainPin(): void {
    this.centerPin.radius = this.state.getEffectiveCenterPinSpec().radius;
    this.centerPinBody = Matter.Bodies.circle(this.centerPin.x, this.centerPin.y, this.centerPin.radius, {
      isStatic: true,
      restitution: this.state.easyMode ? 0.96 : 0.92,
      friction: 0.01,
      label: 'center-pin',
      collisionFilter: { category: COLLISION_CATEGORY.PLAYFIELD, mask: COLLISION_CATEGORY.BALL },
    });
    Matter.World.add(this.world, this.centerPinBody);
  }

  private buildPrimaryBall(): void {
    const spawnY = this.plunger.restingY - BALL_CONFIG.radius - 2;
    this.ball = this.createBallBody(BALL_CONFIG.spawnX, spawnY);
    Matter.World.add(this.world, this.ball);
    this.balls.push({ body: this.ball, roll: createBallRoll(), rollPhase: 0, rollAngle: 0, prevX: BALL_CONFIG.spawnX, prevY: spawnY });
  }

  private resetDropTargets(): void {
    this.resetDropNodeDen();
    if (this.state.phase === 'PLAYING') {
      this.ejectBallsFromDropNodeCove();
    }
    for (const t of this.dropTargets) {
      t.isDown = false;
      t.downAtMs = -Infinity;
      t.flashMs = 0;
      t.arcProgress = 1;
      t.body.collisionFilter.mask = COLLISION_CATEGORY.BALL;
    }
    this.rollDropNodeBankVariant();
  }

  private registerCollisions(): void {
    Matter.Events.on(this.engine, 'collisionEnd', (ev) => {
      for (const pair of ev.pairs) {
        const a = pair.bodyA;
        const b = pair.bodyB;
        const ballBody = a.label === 'pinball' ? a : b.label === 'pinball' ? b : null;
        const other = a.label === 'pinball' ? b : b.label === 'pinball' ? a : null;
        if (!ballBody || !other) continue;
        if (other.label.startsWith('fire-lane:') || other.label.startsWith('arc-lane:')) {
          this.activeRolloverSensors.delete(`${ballBody.id}:${other.label}`);
        }
      }
    });

    Matter.Events.on(this.engine, 'collisionStart', (ev) => {
      for (const pair of ev.pairs) {
        const a = pair.bodyA;
        const b = pair.bodyB;
        const aIsBall = a.label === 'pinball';
        const bIsBall = b.label === 'pinball';
        if (aIsBall && bIsBall) {
          // Ball-vs-ball collision in 2-Ball Core Eruption Multiball
          this.triggerHaptic(8);
          continue;
        }
        const ballBody = aIsBall ? a : bIsBall ? b : null;
        const other = aIsBall ? b : bIsBall ? a : null;
        if (!ballBody || !other) continue;
        const lbl = other.label;

        if (lbl === 'plunger-gate' && !this.plungerGateOpen) {
          if (this.simTimeMs - this.lastPlungerGateHitMs > 90) {
            this.lastPlungerGateHitMs = this.simTimeMs;
            this.plungerGate.flashMs = 185;
            this.plungerGate.snapRecoilMs = 220;
            this.plungerGate.eyeBlinkMs = 280;
            this.spawnPlungerGateSparks(330, 171, 7, true);
            this.audio.playShellSnap(true);
            this.triggerHaptic(10);
            const mult = this.getGuardianNodeMultiplier();
            this.state.addScore(SCORE_VALUES.POP_BUMPER * mult, true, 320, 166, '#FFE066');
          }
          continue;
        }

        if (lbl.startsWith('fire-bumper:')) {
          const id = Number(lbl.split(':')[1]);
          const bmp = this.bumpers.find((x) => x.id === id);
          if (bmp && this.simTimeMs - (this.lastBumperHitMs.get(id) ?? -Infinity) > 40) {
            this.lastBumperHitMs.set(id, this.simTimeMs);
            bmp.flashMs = 150;
            const dx = ballBody.position.x - bmp.x;
            const dy = ballBody.position.y - bmp.y;
            const d = Math.hypot(dx, dy) || 1;
            Matter.Body.setVelocity(ballBody, { x: (dx / d) * this.tuning.bumperKickSpeed, y: (dy / d) * this.tuning.bumperKickSpeed });
            this.audio.playPopBumper();
            const mult = this.getGuardianNodeMultiplier();
            const xAtk = this.state.powerBoostActive ? 2 : 1;
            this.state.shopStore.addCredits(CREDIT_REWARDS.POP_BUMPER);
            this.state.addScore(SCORE_VALUES.POP_BUMPER * mult * xAtk, true, bmp.x, bmp.y - 18, '#FF6B35');
            this.state.reportMissionEvent('bumpers', bmp.x, bmp.y);
          }
        } else if (lbl === 'center-pin') {
          const prevPinMs = this.lastCenterPinHitMs.get(ballBody.id) ?? -Infinity;
          if (this.simTimeMs - prevPinMs >= 65) {
            this.lastCenterPinHitMs.set(ballBody.id, this.simTimeMs);
            this.centerPin.flashMs = 150;
            const dx = ballBody.position.x - this.centerPin.x;
            const dy = ballBody.position.y - this.centerPin.y;
            const dist = Math.hypot(dx, dy) || 1;
            const nx = dx / dist;
            const ny = dy / dist;
            if (ny < -0.15 && !this.state.isTilted) {
              const kickBonus = this.state.shopStore.getCenterPinKickBonus();
              const spd = Math.hypot(ballBody.velocity.x, ballBody.velocity.y);
              const kick = Math.max(
                6.8 + kickBonus,
                Math.min(10.5 + kickBonus, spd * 0.85 + 2.5 + kickBonus),
              );
              Matter.Body.setVelocity(ballBody, {
                x: nx * kick * 0.85,
                y: Math.min(-(5.5 + kickBonus * 0.6), ny * kick),
              });
              this.audio.playSlingshot();
              this.triggerHaptic(15);
              this.camera.triggerShake(1, 70);
            }
          }
        } else if (lbl.startsWith('fire-slingshot:')) {
          if (this.state.isTilted) continue;
          const side = lbl.split(':')[1] as 'left' | 'right';
          const sling = this.slingshots.find((s) => s.side === side);
          const onActiveSide =
            sling != null &&
            ((side === 'left' && ballBody.position.x > sling.vertices[0].x + 2) ||
              (side === 'right' && ballBody.position.x < sling.vertices[0].x - 2));
          if (sling && onActiveSide && this.simTimeMs - (this.lastSlingshotHitMs.get(side) ?? -Infinity) > 45) {
            this.lastSlingshotHitMs.set(side, this.simTimeMs);

            if (this.simTimeMs - this.lastAnySlingshotHitMs < 2200) {
              this.slingshotChainCount += 1;
            } else {
              this.slingshotChainCount = 1;
            }
            this.lastAnySlingshotHitMs = this.simTimeMs;

            const inVel = ballBody.velocity;
            const inSpeed = Math.hypot(inVel.x, inVel.y);
            const speedBonus = Math.max(0, Math.min(2.6, (inSpeed - 2.0) * 0.24));
            const scatter = 0.94 + Math.random() * 0.12;
            const kick = (PHYSICS_DEFAULTS.slingshotKickSpeed * 1.15 + speedBonus) * scatter;
            const cx = (sling.vertices[0].x + sling.vertices[2].x) * 0.5;
            const cy = (sling.vertices[0].y + sling.vertices[2].y) * 0.5;
            const mult = this.getGuardianNodeMultiplier();

            // Magma Surge: 2nd consecutive slingshot bounce ignites a blazing cross-slingshot arc & super-launches upward!
            if (this.slingshotChainCount >= 2) {
              this.slingshotChainCount = 0;
              const oppSling = this.slingshots.find((s) => s.side !== side);
              if (oppSling) {
                oppSling.flashMs = 240;
                oppSling.flexMs = 240;
                oppSling.chainLevel = 3;
              }
              const breakX =
                sling.normal.x * (1.2 + Math.random() * 1.2) + (Math.random() - 0.5) * 0.5;
              const breakY = -(13.2 + Math.random() * 1.4);
              Matter.Body.setVelocity(ballBody, { x: breakX, y: breakY });

              this.magmaSurge.flashMs = 420;
              this.magmaSurge.fromX = side === 'left' ? 88 : 234;
              this.magmaSurge.fromY = 685;
              this.magmaSurge.toX = side === 'left' ? 234 : 88;
              this.magmaSurge.toY = 685;
              const surgeColors = ['#FFF6B8', '#FFE066', '#FF9F1C', '#FF4D2E'];
              for (let i = 0; i < 14; i++) {
                const tFrac = i / 13;
                const life = 260 + Math.random() * 180;
                this.magmaSurge.sparks.push({
                  x: 88 + (234 - 88) * tFrac + (Math.random() - 0.5) * 10,
                  y: 682 - Math.sin(tFrac * Math.PI) * 32 + (Math.random() - 0.5) * 6,
                  vx: (Math.random() - 0.5) * 1.6,
                  vy: -2.2 - Math.random() * 2.6,
                  lifeMs: life,
                  maxLifeMs: life,
                  color: surgeColors[i % surgeColors.length],
                });
              }

              sling.flashMs = 240;
              sling.flexMs = 240;
              sling.chainLevel = 3;
              this.audio.playSkywayLaunch();
              this.triggerHaptic(22);
              this.camera.triggerShake(2.2, 120);
              this.state.addSpinnerCharge(15);
              this.state.addScore(500 * mult, true, 161, 636, '#FFF29C');
              this.state.showBanner('PAYLOAD ARC!', '+500 PTS · +15% PWR', PALETTE.WHITE, '#F2643B', 1350);
            } else {
              const angleJitter = (Math.random() - 0.5) * 0.17;
              const cosA = Math.cos(angleJitter);
              const sinA = Math.sin(angleJitter);
              const rotX = sling.normal.x * cosA - sling.normal.y * sinA;
              const rotY = Math.min(-0.52, sling.normal.x * sinA + sling.normal.y * cosA);
              const nLen = Math.hypot(rotX, rotY) || 1;
              const jNx = rotX / nLen;
              const jNy = rotY / nLen;
              Matter.Body.setVelocity(ballBody, {
                x: jNx * kick,
                y: jNy * kick + Math.max(-0.8, Math.min(1.2, inVel.y * 0.14)),
              });

              sling.flashMs = 150;
              sling.flexMs = 220;
              sling.chainLevel = 1;
              this.audio.playSlingshot();
              this.triggerHaptic(15);
              this.camera.triggerShake(1.5, 85);
              this.state.addScore(SCORE_VALUES.SLINGSHOT * mult, true, cx, cy - 14, '#FF9F1C');
            }
          }
        } else if (lbl.startsWith('fire-slant-bumper:')) {
          if (this.state.isTilted || this.isBallElevated(ballBody)) continue;
          const id = Number(lbl.split(':')[1]);
          const kicker = this.slantBumpers.find((k) => k.id === id);
          const strikeKey = `${id}:${ballBody.id}`;
          if (kicker && this.simTimeMs - (this.lastSlantBumperHitMs.get(strikeKey) ?? -Infinity) > 120) {
            this.lastSlantBumperHitMs.set(strikeKey, this.simTimeMs);
            const inVel = ballBody.velocity;
            const inSpeed = Math.hypot(inVel.x, inVel.y);

            if (this.simTimeMs - this.lastAnySlantHitMs < 1600) {
              this.slantChainCount += 1;
            } else {
              this.slantChainCount = 1;
            }
            this.lastAnySlantHitMs = this.simTimeMs;

            if (inVel.y < -3.5) {
              const dirX = kicker.side === 'left' ? 1 : -1;
              const clearX =
                kicker.side === 'left'
                  ? Math.max(ballBody.position.x, kicker.x + 17)
                  : Math.min(ballBody.position.x, kicker.x - 17);
              this.pendingSlantResolutions.push({
                body: ballBody,
                pos: {
                  x: clearX,
                  y: Math.min(ballBody.position.y, kicker.y + 12),
                },
                vel: {
                  x: dirX * 8.8,
                  y: -12.8,
                },
              });
              this.slantChainCount = 0;
            } else if (this.slantChainCount >= 2) {
              this.slantChainCount = 0;
              const dirX = kicker.side === 'left' ? 1 : -1;
              this.pendingSlantResolutions.push({
                body: ballBody,
                vel: {
                  x: dirX * (4.0 + Math.random() * 0.8),
                  y: -(11.2 + Math.random() * 1.0),
                },
              });
            } else {
              const speedBonus = Math.max(0, Math.min(3.2, (inSpeed - 2.0) * 0.28));
              const scatter = 0.95 + Math.random() * 0.1;
              const kick = (6.4 + speedBonus) * scatter;
              this.pendingSlantResolutions.push({
                body: ballBody,
                vel: {
                  x: kicker.kickNormal.x * kick,
                  y: Math.min(-3.8, kicker.kickNormal.y * kick),
                },
              });
            }

            kicker.flashMs = 200;
            kicker.recoilMs = 220;
            const secondaryColors = ['#FFF6B8', '#FFE066', '#FF9F1C', '#FF4D2E'];
            const baseAng = Math.atan2(kicker.kickNormal.y, kicker.kickNormal.x);
            for (let i = 0; i < 7; i++) {
              if (this.slantSparks.length >= 40) break;
              const ang = baseAng + (Math.random() - 0.5) * 0.95;
              const spd = 1.6 + Math.random() * 2.2;
              const life = 180 + Math.random() * 130;
              this.slantSparks.push({
                x: kicker.x + kicker.kickNormal.x * 5,
                y: kicker.y + kicker.kickNormal.y * 5 + (Math.random() - 0.5) * 8,
                vx: Math.cos(ang) * spd,
                vy: Math.sin(ang) * spd,
                lifeMs: life,
                maxLifeMs: life,
                color: secondaryColors[i % secondaryColors.length],
              });
            }

            const mult = this.getGuardianNodeMultiplier();
            this.state.addScore(
              SCORE_VALUES.SIDE_KICKER_HIT * mult,
              true,
              kicker.x + kicker.kickNormal.x * 12,
              kicker.y - 6,
              '#FFB84D',
            );

            let completedPair = false;
            if (this.slantResetTimerMs <= 0 && !kicker.lit) {
              kicker.lit = true;
              if (this.slantBumpers.every((k) => k.lit)) {
                completedPair = true;
                this.slantResetTimerMs = 560;
                for (const k of this.slantBumpers) k.flashMs = 520;
                this.state.addSpinnerCharge(10);
                this.state.shopStore.addCredits(CREDIT_REWARDS.SIDE_KICKER_PAIR_BONUS);
                this.state.addScore(SCORE_VALUES.SIDE_KICKER_PAIR_BONUS * mult, true, 161, 576, '#FFE066');
                this.audio.playBankClear();
              }
            }
            if (!completedPair) {
              this.audio.playSlingshot();
            }
            this.triggerHaptic(14);
            this.camera.triggerShake(1.2, 75);
          }
        } else if (lbl.startsWith('fire-lane:')) {
          const key = `${ballBody.id}:${lbl}`;
          const lastMs = this.lastRolloverTriggerMs.get(key) ?? -Infinity;
          if (!this.activeRolloverSensors.has(key) && this.simTimeMs - lastMs >= 45) {
            this.activeRolloverSensors.add(key);
            this.lastRolloverTriggerMs.set(key, this.simTimeMs);
            const idx = Number(lbl.split(':')[1]);
            const lane = this.topLanes[idx];
            if (lane) {
              const wasLit = lane.lit;
              lane.lit = true;
              lane.flashMs = 200;
              this.audio.playTopLaneLit(idx);
              const mult = this.getGuardianNodeMultiplier();
              this.state.addScore(SCORE_VALUES.TOP_LANE * mult, true, lane.x, lane.y, '#FFB84D');
              if (
                this.state.skillShotRemainingMs > 0 &&
                idx === this.volcanoCrater.skillShotLaneIndex
              ) {
                this.volcanoCrater.skillShotLaneIndex = -1;
                this.state.skillShotRemainingMs = 0;
                this.state.addScore(SCORE_VALUES.SKILL_SHOT, true, lane.x, lane.y - 16, '#FFF29C');
                this.state.shopStore.addCredits(CREDIT_REWARDS.SKILL_SHOT);
                this.audio.playRouletteWin();
                this.state.showBanner(
                  'NMAP SKILL SHOT!',
                  `+${SCORE_VALUES.SKILL_SHOT.toLocaleString()} PTS  +${CREDIT_REWARDS.SKILL_SHOT}P`,
                  PALETTE.WHITE,
                  '#FFE066',
                  1700,
                );
              }
              if (!wasLit && this.topLanes.every((l) => l.lit)) {
                for (const l of this.topLanes) l.lit = false;
                this.state.awardTopLanesComplete(this.volcanoCrater.x, 110);
              }
            }
          }
        } else if (lbl.startsWith('arc-lane:')) {
          if (this.state.isTilted || this.volcanoRoulette.phase !== 'IDLE') continue;
          const key = `${ballBody.id}:${lbl}`;
          const lastMs = this.lastRolloverTriggerMs.get(key) ?? -Infinity;
          if (!this.activeRolloverSensors.has(key) && this.simTimeMs - lastMs >= 45) {
            this.activeRolloverSensors.add(key);
            this.lastRolloverTriggerMs.set(key, this.simTimeMs);
            const idx = Number(lbl.split(':')[1]);
            const lane = this.arcLanes[idx];
            if (lane) {
              const wasLit = lane.lit;
              lane.lit = true;
              lane.flashMs = 220;
              this.audio.playTopLaneLit(idx);
              this.state.addScore(SCORE_VALUES.APEX_LANE, true, lane.x, lane.y - 12, '#FFB84D');
              if (!wasLit && this.arcLanes.every((l) => l.lit)) {
                if (this.fireCatch.phase !== 'IDLE' || this.state.upgradeModeActive) {
                  this.rouletteDeferredByCatch = true;
                  this.state.popups.push({
                    x: 161,
                    y: 448,
                    text: 'ROULETTE QUEUED!',
                    color: '#FFE066',
                    lifeMs: 950,
                    maxLifeMs: 950,
                  });
                } else {
                  this.eruptionWheel.flashMs = 600;
                  this.state.awardArcVolcanoOpen(161, 472);
                  this.audio.playTopLanesComplete();
                  this.activateVolcanoRoulette();
                }
              }
            }
          }
        } else if (lbl.startsWith('dropNode-target:')) {
          const idx = Number(lbl.split(':')[1]);
          const dt = this.dropTargets[idx];
          if (dt && !dt.isDown) {
            dt.isDown = true;
            dt.downAtMs = this.simTimeMs;
            dt.flashMs = 180;
            dt.body.collisionFilter.mask = 0;
            this.audio.playDropTargetHit();
            const xAtk = this.state.powerBoostActive ? 2 : 1;
            const variantMult = dt.isVariant ? 2 : 1;
            this.state.shopStore.addCredits(CREDIT_REWARDS.DROP_TARGET);
            this.state.addScore(
              SCORE_VALUES.DROP_TARGET * xAtk * variantMult,
              true,
              dt.x + 14,
              dt.y,
              dt.isVariant ? '#FFE066' : '#FF9F1C',
            );
            if (!this.dropTargets.every((x) => x.isDown)) {
              this.state.reportMissionEvent('drop_targets', dt.x, dt.y);
            }
            if (dt.isVariant) {
              this.audio.playVariantSparkle();
            }
            this.spawnDropNodeSparks(dt.holeX, dt.holeY, dt.isVariant ? 10 : 6, dt.isVariant);
            if (this.dropTargets.every((x) => x.isDown)) {
              this.resetDropNodeDen();
              this.ejectBallsFromDropNodeCove();
              this.guardianNodeFrenzy.durationMs = 12_000;
              this.guardianNodeFrenzy.remainingMs = 12_000;
              this.guardianNodeFrenzy.phase = 'emerge';
              this.guardianNodeFrenzy.phagliderAapsedMs = 0;
              this.guardianNodeFrenzy.hits = 0;
              this.guardianNodeFrenzy.scoreMult = 2;
              this.guardianNodeFrenzy.flashMs = 0;
              this.guardianNodeFrenzy.recoilMs = 0;
              this.state.frenzyRemainingMs = Math.max(
                this.state.frenzyRemainingMs,
                12_000,
              );
              this.state.table2Compendium.markSeen('t2_05');
              this.audio.playRouletteWin();
              this.camera.triggerShake(2.6, 160);
              this.triggerHaptic(28);
              this.state.awardBankClear(60, 412);
              this.state.showBanner('PRIV-ESC FRENZY!', '12S 2X OPS SCORE!', PALETTE.WHITE, '#FFE066', 2000);
            }
          }
        } else if (lbl.startsWith('dropNode-hole:')) {
          const idx = Number(lbl.split(':')[1]);
          this.onDropNodeHoleEntered(idx, ballBody);
        } else if (lbl === 'table2-mansion' && this.simTimeMs - this.lastMansionHitMs > 300) {
          this.lastMansionHitMs = this.simTimeMs;
          this.mansion.flashMs = 180;
          const dx = ballBody.position.x - this.mansion.x;
          const dy = ballBody.position.y - this.mansion.y;
          const d = Math.hypot(dx, dy) || 1;
          Matter.Body.setVelocity(ballBody, {
            x: (dx / d) * 6.8 + 1.4,
            y: Math.max(3.0, (dy / d) * 6.8),
          });
          this.audio.playPopBumper();
          this.triggerHaptic(10);
          const mult = this.getGuardianNodeMultiplier();
          this.state.shopStore.addCredits(CREDIT_REWARDS.SHOP_DOOR_HIT);
          this.state.addScore(SCORE_VALUES.SHOP_DOOR_HIT * mult, true, this.mansion.x, this.mansion.y - 22, '#FFB84D');
          this.state.reportMissionEvent('armory_door', this.mansion.x, this.mansion.y);
        } else if (lbl === 'rampCrest-gate' && !this.rampCrestGate.open && this.simTimeMs - this.lastRampCrestBounceMs > 160) {
          this.lastRampCrestBounceMs = this.simTimeMs;
          const eg = this.rampCrestGate;
          const dx = ballBody.position.x - eg.x;
          const dy = ballBody.position.y - (eg.y - 4);
          const d = Math.hypot(dx, dy) || 1;
          Matter.Body.setVelocity(ballBody, {
            x: (dx / d) * 7.4,
            y: Math.max(2.6, (dy / d) * 7.4),
          });
          eg.bounceMs = 320;
          this.spawnRampCrestSparks(eg.x, eg.y, 7);
          this.audio.playPopBumper();
          this.triggerHaptic(14);
          this.camera.triggerShake(1.2, 80);
          const mult = this.getGuardianNodeMultiplier();
          this.state.addScore(150 * mult, true, eg.x, eg.y - 18, '#FF9F1C');
          const rem = eg.berriesRequired - eg.berriesCollected;
          this.state.popups.push({
            x: eg.x,
            y: eg.y - 22,
            text: `NEED ${rem} KEY${rem === 1 ? '' : 'S'}!`,
            color: PALETTE.YELLOW,
            lifeMs: 850,
            maxLifeMs: 850,
          });
        } else if (lbl === 'cliff-mart-ramp') {
          const eg = this.rampCrestGate;
          if (!eg.open) {
            if (this.simTimeMs - this.lastRampCrestBounceMs > 160) {
              this.lastRampCrestBounceMs = this.simTimeMs;
              Matter.Body.setVelocity(ballBody, {
                x: (Math.random() - 0.5) * 3.0 + 1.2,
                y: 6.4,
              });
              eg.bounceMs = 320;
              this.spawnRampCrestSparks(eg.x, eg.y, 7);
              this.audio.playPopBumper();
              const rem = eg.berriesRequired - eg.berriesCollected;
              this.state.popups.push({
                x: eg.x,
                y: eg.y - 22,
                text: `NEED ${rem} KEY${rem === 1 ? '' : 'S'}!`,
                color: PALETTE.YELLOW,
                lifeMs: 850,
                maxLifeMs: 850,
              });
            }
          } else if (
            !this.cliffMartRamp.active &&
            this.simTimeMs - this.lastCliffMartExitMs > 700 &&
            (ballBody.velocity.y < -0.8 || Math.hypot(ballBody.velocity.x, ballBody.velocity.y) > 2.2)
          ) {
            if (this.state.upgradeModeActive) {
              if (this.simTimeMs - this.lastRampCrestBounceMs > 260) {
                this.lastRampCrestBounceMs = this.simTimeMs;
                Matter.Body.setVelocity(ballBody, { x: 2.2, y: 5.8 });
                eg.bounceMs = 260;
                this.audio.playPopBumper();
                this.state.popups.push({
                  x: eg.x,
                  y: eg.y - 22,
                  text: 'UPG PAUSE',
                  color: '#FFE066',
                  lifeMs: 800,
                  maxLifeMs: 800,
                });
              }
              continue;
            }
            this.cliffMartRamp.active = true;
            this.cliffMartRamp.ballBody = ballBody;
            this.cliffMartRamp.u = 0;
            this.cliffMartRamp.flashMs = 300;
            ballBody.collisionFilter.mask = 0;
            this.spawnRampCrestSparks(eg.x, eg.y, 10);
            this.audio.playSkywayLaunch();
          }
        } else if (lbl === 'lava-cave-seal' && this.lavaCave.rockHits < this.lavaCave.rockHitsRequired) {
          if (this.fireCatch.phase !== 'IDLE' || this.state.upgradeModeActive) {
            if (this.simTimeMs - this.lastCaveRockHitMs > 320) {
              this.lastCaveRockHitMs = this.simTimeMs;
              Matter.Body.setVelocity(ballBody, { x: 4.2, y: 5.4 });
              this.audio.playPopBumper();
              this.state.popups.push({
                x: this.lavaCave.x,
                y: this.lavaCave.y - 22,
                text: this.state.upgradeModeActive ? 'UPG PAUSE' : 'CATCH PAUSE',
                color: '#FFE066',
                lifeMs: 800,
                maxLifeMs: 800,
              });
            }
            continue;
          }
          if (this.simTimeMs - this.lastCaveRockHitMs > 180) {
            this.lastCaveRockHitMs = this.simTimeMs;
            const c = this.lavaCave;
            const dx = ballBody.position.x - c.x;
            const dy = ballBody.position.y - (c.y + 4);
            const dist = Math.hypot(dx, dy) || 1;
            const nx = dx / dist;
            const ny = Math.max(0.25, dy / dist);
            const nLen = Math.hypot(nx, ny) || 1;
            Matter.Body.setVelocity(ballBody, {
              x: (nx / nLen) * 8.4 + 1.2,
              y: (ny / nLen) * 8.4,
            });
            c.rockHits += 1;
            c.rockCrackFlashMs = 260;
            c.rockShakeMs = 240;
            c.flashMs = 220;

            const secondaryColors = ['#FFF6B8', '#FFE066', '#FF9F1C', '#FF5E24'];
            for (let i = 0; i < 8; i++) {
              const ang = Math.random() * Math.PI * 2;
              const spd = 1.8 + Math.random() * 2.8;
              const life = 220 + Math.random() * 160;
              c.sparks.push({
                x: c.x + (Math.random() - 0.5) * 14,
                y: c.y + 4 + (Math.random() - 0.5) * 10,
                vx: Math.cos(ang) * spd,
                vy: Math.sin(ang) * spd,
                lifeMs: life,
                maxLifeMs: life,
                size: 2,
                color: secondaryColors[i % secondaryColors.length],
              });
            }

            const mult = this.getGuardianNodeMultiplier();
            if (c.rockHits >= c.rockHitsRequired) {
              this.lavaCaveSealBody.collisionFilter.mask = 0;
              c.rockBreakAnimMs = 520;
              this.lastCaveHitMs = this.simTimeMs;
              const shardColors = ['#5A2218', '#3A140E', '#7A3022', '#FF9F1C', '#FFE066'];
              for (let i = 0; i < 16; i++) {
                const ang = (Math.PI * 2 * i) / 16 + (Math.random() - 0.5) * 0.35;
                const spd = 2.4 + Math.random() * 3.8;
                const life = 380 + Math.random() * 240;
                c.rockShards.push({
                  x: c.x + Math.cos(ang) * 6,
                  y: c.y + 4 + Math.sin(ang) * 6,
                  vx: Math.cos(ang) * spd,
                  vy: Math.sin(ang) * spd - 1.2,
                  rot: Math.random() * Math.PI * 2,
                  vrot: (Math.random() - 0.5) * 0.34,
                  size: 3 + Math.random() * 3.5,
                  lifeMs: life,
                  maxLifeMs: life,
                  color: shardColors[i % shardColors.length],
                });
              }
              this.audio.playPillarShatter();
              this.camera.triggerShake(3.0, 180);
              this.triggerHaptic(28);
              const pts = this.state.addScore(1000 * mult, true, c.x, c.y - 22, '#FFE066');
              this.state.shopStore.addCredits(50);
              this.state.showBanner(
                'FIREWALL BREACHED!',
                `+${pts.toLocaleString()} PTS · ENTER FOR MULTIBALL & BOSS!`,
                PALETTE.WHITE,
                '#FFE066',
                2000,
              );
            } else {
              this.audio.playShellSnap(true);
              this.camera.triggerShake(1.6, 95);
              this.triggerHaptic(16);
              this.state.addScore(300 * mult, true, c.x, c.y - 20, '#FF9F1C');
              this.state.shopStore.addCredits(20);
              this.state.popups.push({
                x: c.x,
                y: c.y - 24,
                text: `LOCK ${c.rockHits}/${c.rockHitsRequired}!`,
                color: '#FFE066',
                lifeMs: 850,
                maxLifeMs: 850,
              });
            }
          }
        } else if (lbl === 'lava-cave' && this.simTimeMs - this.lastCaveHitMs > 900) {
          if (this.lavaCave.rockHits < this.lavaCave.rockHitsRequired) {
            continue;
          }
          if (this.fireCatch.phase !== 'IDLE' || this.state.upgradeModeActive) {
            this.lastCaveHitMs = this.simTimeMs;
            this.lavaCave.flashMs = 180;
            Matter.Body.setVelocity(ballBody, { x: 4.2, y: 5.4 });
            this.audio.playPopBumper();
            this.state.popups.push({
              x: this.lavaCave.x,
              y: this.lavaCave.y - 22,
              text: this.state.upgradeModeActive ? 'UPG PAUSE' : 'CATCH PAUSE',
              color: '#FFE066',
              lifeMs: 800,
              maxLifeMs: 800,
            });
            continue;
          }
          if (ballBody.velocity.y > 1.8) {
            continue;
          }
          this.lastCaveHitMs = this.simTimeMs;
          if (this.lavaCave.stage !== 'idle') {
            this.lavaCave.flashMs = 140;
            Matter.Body.setVelocity(ballBody, { x: 4.2, y: 6.0 });
            continue;
          }
          this.lavaCave.stage = 'swallow';
          this.lavaCave.stageElapsedMs = 0;
          this.lavaCave.ballBody = ballBody;
          this.lavaCave.entryX = ballBody.position.x;
          this.lavaCave.entryY = ballBody.position.y;
          this.lavaCave.flashMs = 260;
          ballBody.collisionFilter.mask = 0;
          Matter.Body.setVelocity(ballBody, { x: 0, y: 0 });
          this.audio.playPopBumper();
          this.triggerHaptic(12);
        } else if (lbl === 'magma-ramp' && !this.caveNodeamp.active && this.simTimeMs - this.lastRampExitMs > 700 && ballBody.velocity.y < -1.4) {
          this.caveNodeamp.active = true;
          this.caveNodeamp.ballBody = ballBody;
          this.caveNodeamp.u = 0;
          this.caveNodeamp.flashMs = 260;
          this.caveNodeamp.kickMs = 460;
          const colors = ['#FFF6B8', '#FFE066', '#FF9F1C', '#FF4D2E'];
          for (let i = 0; i < 12; i++) {
            const ang = -Math.PI * 0.5 + (Math.random() - 0.5) * 0.65;
            const spd = 2.0 + Math.random() * 2.8;
            const life = 240 + Math.random() * 180;
            this.caveNodeamp.kickSparks.push({
              x: this.caveNodeamp.entranceX + (Math.random() - 0.5) * 8,
              y: this.caveNodeamp.entranceY + 2,
              vx: Math.cos(ang) * spd,
              vy: Math.sin(ang) * spd,
              lifeMs: life,
              maxLifeMs: life,
              color: colors[i % colors.length],
            });
          }
          ballBody.collisionFilter.mask = 0;
          this.audio.playSkywayLaunch();
          this.triggerHaptic(16);
        } else if (lbl === 'flame-skyway' && !this.flameSkyway.active && this.simTimeMs - this.lastSkywayExitMs > 700 && ballBody.velocity.y < -0.6) {
          this.flameSkyway.active = true;
          this.flameSkyway.ballBody = ballBody;
          this.flameSkyway.u = 0;
          this.flameSkyway.flashMs = 260;
          ballBody.collisionFilter.mask = 0;
          this.audio.playSkywayLaunch();
        } else if (lbl === 'heat-spinner' && this.simTimeMs - this.lastSpinnerContactMs > 140) {
          this.lastSpinnerContactMs = this.simTimeMs;
          this.state.reportSpinnerPass(this.heatSpinner.x, this.heatSpinner.y, this.simTimeMs);
          const speed = Math.hypot(ballBody.velocity.x, ballBody.velocity.y);
          const isFirst = !this.firstSpinnerPassUsedThisBall;
          if (isFirst) {
            this.firstSpinnerPassUsedThisBall = true;
            this.state.addSpinnerCharge(45);
          }
          const dir =
            ballBody.velocity.y < -0.5
              ? 1
              : ballBody.velocity.y > 0.5
                ? -1
                : ballBody.velocity.x >= 0
                  ? 1
                  : -1;
          this.heatSpinner.angularVelocity = dir * Math.max(isFirst ? 0.62 : 0.15, Math.min(1.15, speed * 0.08));
          this.spinnerPassChargeScale = isFirst ? 3.2 : Math.max(0.25, Math.min(1.3, speed / 14));
          this.heatSpinner.flashMs = 130;
          this.audio.playSpinnerContact(Math.min(1, speed / 15), 'table2');
        } else if (lbl.startsWith('fire-kickback:') && this.state.isKickbackArmed() && this.simTimeMs - this.lastKickbackHitMs > 280) {
          this.lastKickbackHitMs = this.simTimeMs;
          const side = lbl.split(':')[1] as 'left' | 'right';
          const kb = this.kickbacks.find((k) => k.side === side);
          if (kb) kb.flashMs = 280;
          this.state.consumeKickbackSave(ballBody.position.x, ballBody.position.y);
          this.state.recordKickbackSave();
          Matter.Body.setVelocity(ballBody, { x: side === 'left' ? 0.55 : -0.55, y: -17.2 });
          this.audio.playSlingshot();
          this.camera.triggerShake(2.2, 110);
        }
      }
    });
  }

  private triggerHaptic(ms: number): void {
    haptics.triggerCollision(ms);
  }
}
