import Matter from 'matter-js';
import {
  BALL_CONFIG,
  COLLISION_CATEGORY,
  FLIPPER_CONFIG,
  GAME_RULES,
  NUDGE_CONFIG,
} from '../config/constants';
import {
  copyBallRoll,
  createBallRoll,
  resetBallRoll,
  stepBallRoll,
  type BallRollOrientation,
} from './BallRoll';
import type { BossArenaThemeConfig } from './BossArenaConfig';

const DEG_TO_RAD = Math.PI / 180;

export type BossArenaPhase = 'IDLE' | 'ENTERING' | 'ACTIVE' | 'VICTORY' | 'TIMEOUT' | 'EXITING';

export interface BossArenaResult {
  won: boolean;
  resetByDrains: boolean;
  damageDealt: number;
  isVariant: boolean;
  config: BossArenaThemeConfig;
}

export interface BossArenaCenterPinSpec {
  baseRadius: number;
  kickBonus: number;
  variantOddsMult?: number;
}

export interface BossArenaCallbacks {
  onWarp: () => void;
  onBossHit: (damage: number, isCrit: boolean, x: number, y: number) => void;
  onGuardBlock: (x: number, y: number) => void;
  onPillarShatter: (x: number, y: number) => void;
  onWhirlpoolSpawn: () => void;
  onPowerSlamTelegraph: () => void;
  onPowerSlamSlam: () => void;
  onFlipperSwing: () => void;
  onFlipperRelease?: () => void;
  onCenterPinHit?: () => void;
  onEnraged?: () => void;
  onDrainPenalty: () => void;
  onVictory: (result: BossArenaResult) => void;
  onTimeout: (result: BossArenaResult) => void;
  onExitComplete: (result: BossArenaResult) => void;
  onShake: (intensity: number, durationMs: number) => void;
  onHaptic: (ms: number) => void;
  onNudge?: () => void;
}

export interface BossArenaPillar {
  id: 'left' | 'right';
  x: number;
  y: number;
  radius: number;
  body: Matter.Body;
  flashMs: number;
  recoilMs: number;
  lit: boolean;
  hits: number;
}

export interface BossArenaExtraBall {
  body: Matter.Body;
  roll: BallRollOrientation;
  rollPhase: number;
  rollAngle: number;
  prevX: number;
  prevY: number;
  spawnSide: 'left' | 'right';
}

export type VineGrabPhase = 'IDLE' | 'TELEGRAPH' | 'EXTENDING' | 'HOLDING' | 'RETRACTING';

export interface BossArenaVineGrabState {
  phase: VineGrabPhase;
  timerMs: number;
  durationMs: number;
  cooldownMs: number;
  targetBallId: number;
  side: -1 | 1;
  tipX: number;
  tipY: number;
  holdAnchorX: number;
  holdAnchorY: number;
  throwAngleRad: number;
  throwSpeed: number;
  lastThrowHistory: { vx: number; vy: number; speed: number; angleDeg: number }[];
}

export interface BossArenaFireball {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  deflected: boolean;
  lifeMs: number;
  trail: { x: number; y: number }[];
}

export interface BossArenaWhirlpool {
  x: number;
  y: number;
  radius: number;
  spinSign: number;
}

interface ArenaFlipper {
  side: 'left' | 'right';
  body: Matter.Body;
  pivotX: number;
  pivotY: number;
  length: number;
  thickness: number;
  restAngle: number;
  activeAngle: number;
  currentAngle: number;
  angularVelocity: number;
  pressed: boolean;
  pulseMs: number;
}

export interface BossArenaFloatingPop {
  x: number;
  y: number;
  text: string;
  color: string;
  lifeMs: number;
  maxLifeMs: number;
}

export interface BossArenaSpark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  size: number;
  lifeMs: number;
  maxLifeMs: number;
}

export interface BossArenaElectricArc {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color: string;
  coreColor: string;
  width: number;
  lifeMs: number;
  maxLifeMs: number;
  seed: number;
  jitter: number;
}

export interface BossArenaElectricRing {
  x: number;
  y: number;
  startR: number;
  maxR: number;
  color: string;
  lifeMs: number;
  maxLifeMs: number;
}

export interface BossArenaElectricCircuitState {
  leftCoilMs: number;
  rightCoilMs: number;
  leftWallMs: number;
  rightWallMs: number;
  bossOverloadMs: number;
  ceilingProngFlashMs: number[];
  deflectorFlashMs: [number, number];
  studFlashMs: [number, number, number, number];
  vortexSurgeMs: [number, number];
}

export interface BossArenaFireStream {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color: string;
  coreColor: string;
  width: number;
  lifeMs: number;
  maxLifeMs: number;
  seed: number;
  arch: number;
}

export interface BossArenaFireRing {
  x: number;
  y: number;
  startR: number;
  maxR: number;
  color: string;
  lifeMs: number;
  maxLifeMs: number;
}

export interface BossArenaFireVolcanoState {
  leftPillarMs: number;
  rightPillarMs: number;
  leftVeinMs: number;
  rightVeinMs: number;
  leftWaterfallMs: number;
  rightWaterfallMs: number;
  leftCrystalMs: number;
  rightCrystalMs: number;
  bossOverloadMs: number;
  deflectorFlashMs: [number, number];
  studFlashMs: [number, number, number, number];
  ventFlareMs: [number, number];
  cannonRecoilMs: [number, number];
  cannonMuzzleFlashMs: [number, number];
}

export interface BossArenaWaterStream {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color: string;
  coreColor: string;
  width: number;
  lifeMs: number;
  maxLifeMs: number;
  seed: number;
  arch: number;
}

export interface BossArenaWaterRing {
  x: number;
  y: number;
  startR: number;
  maxR: number;
  color: string;
  lifeMs: number;
  maxLifeMs: number;
}

export interface BossArenaAmbientParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  lifeMs: number;
  maxLifeMs: number;
  wobblePhase: number;
  kind: 'wake' | 'burst' | 'silt';
}

export interface BossArenaWaterCavernState {
  leftRubyMs: number;
  rightRubyMs: number;
  leftCoralMs: number;
  rightCoralMs: number;
  causticFlareMs: number;
  bossOverloadMs: number;
  geyserFlareMs: number;
  deflectorFlashMs: [number, number];
  studFlashMs: [number, number, number, number];
  vortexSurgeMs: [number, number];
}

export interface BossArenaGrassStream {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color: string;
  coreColor: string;
  width: number;
  lifeMs: number;
  maxLifeMs: number;
  seed: number;
  arch: number;
}

export interface BossArenaGrassRing {
  x: number;
  y: number;
  startR: number;
  maxR: number;
  color: string;
  lifeMs: number;
  maxLifeMs: number;
}

export interface BossArenaGrassCanopyState {
  leftRuneMs: number;
  rightRuneMs: number;
  leftWallMs: number;
  rightWallMs: number;
  bossOverloadMs: number;
  deflectorFlashMs: [number, number];
  studFlashMs: [number, number, number, number];
  vortexSurgeMs: [number, number];
  ventFlareMs: [number, number];
  vineLashFlashMs: number;
}

export interface BossArenaSteelStream {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color: string;
  coreColor: string;
  width: number;
  lifeMs: number;
  maxLifeMs: number;
  seed: number;
  arch: number;
}

export interface BossArenaSteelRing {
  x: number;
  y: number;
  startR: number;
  maxR: number;
  color: string;
  lifeMs: number;
  maxLifeMs: number;
}

export type Table5BossPosture = 'coiled' | 'gliding';
export type Table5BossMoveMode = 'hover' | 'glide' | 'turn';
export type Table5BurrowPhase = 'SURFACE' | 'DIVING' | 'TUNNELING' | 'EMERGING';

export interface BossArenaSteelFoundryState {
  leftAnvilMs: number;
  rightAnvilMs: number;
  leftWallMs: number;
  rightWallMs: number;
  bossOverloadMs: number;
  studFlashMs: [number, number, number, number];
  magSurgeSide: -1 | 0 | 1;
  magSurgeActiveMs: number;
  magSurgeCooldownMs: number;
  magSurgeFlipped: boolean;
  magSurgeDwellByBallMs: Map<number, number>;
  ventFlareMs: [number, number];
  table5BossPosture: Table5BossPosture;
  table5BossMoveMode: Table5BossMoveMode;
  table5BossModeTimerMs: number;
  table5BossFacingDir: -1 | 1;
  table5BossSweepCount: number;
  burrowPhase: Table5BurrowPhase;
  burrowTimerMs: number;
  burrowCooldownMs: number;
  burrowStartX: number;
  burrowStartY: number;
  burrowTargetX: number;
  burrowTargetY: number;
  burrowTrail: Array<{ x: number; y: number }>;
}

export interface ElectricArchProngSpec {
  x: number;
  y: number;
  angle: number;
}

export interface ElectricWallStudSpec {
  x: number;
  y: number;
  side: 1 | -1;
}

/** 8 overhead emitter prongs aligned to the dome arch (cx=180, cy=225, rx=162, ry=117), flanking the spotlight. */
export const ELECTRIC_CEILING_PRONGS: readonly ElectricArchProngSpec[] = (() => {
  const cx = 180;
  const cy = 225;
  const rx = 162;
  const ry = 117;
  const cosList = [-0.78, -0.62, -0.45, -0.28, 0.28, 0.45, 0.62, 0.78];
  return cosList.map((c) => {
    const s = -Math.sqrt(1 - c * c);
    return {
      x: cx + rx * c,
      y: cy + ry * s,
      angle: Math.atan2(s / ry, c / rx),
    };
  });
})();

/** 4 beveled gold wall capacitor studs framing the Tesla Vault upper coils & lower flipper bay. */
export const ELECTRIC_WALL_STUDS: readonly ElectricWallStudSpec[] = [
  { x: 18, y: 318, side: 1 },
  { x: 18, y: 558, side: 1 },
  { x: 342, y: 318, side: -1 },
  { x: 342, y: 558, side: -1 },
];

/** 4 beveled glowing orange-gold wall studs framing the Volcanic Caldera pillars & lower flipper bay. */
export const FIRE_WALL_STUDS: readonly ElectricWallStudSpec[] = [
  { x: 18, y: 318, side: 1 },
  { x: 18, y: 558, side: 1 },
  { x: 342, y: 318, side: -1 },
  { x: 342, y: 558, side: -1 },
];

/** 4 glowing cyan triangular wall studs framing the Abyssal Cavern coral ledges & stone deflectors. */
export const WATER_WALL_STUDS: readonly ElectricWallStudSpec[] = [
  { x: 18, y: 312, side: 1 },
  { x: 18, y: 472, side: 1 },
  { x: 342, y: 312, side: -1 },
  { x: 342, y: 472, side: -1 },
];

/** 4 glowing mint-emerald wall side studs framing the Canopy Temple runes & deflectors. */
export const GRASS_WALL_STUDS: readonly ElectricWallStudSpec[] = [
  { x: 18, y: 318, side: 1 },
  { x: 18, y: 468, side: 1 },
  { x: 342, y: 318, side: -1 },
  { x: 342, y: 468, side: -1 },
];

/** 4 beveled amber-cyan electromagnet wall studs framing the Iron Foundry coils & deflectors. */
export const STEEL_WALL_STUDS: readonly ElectricWallStudSpec[] = [
  { x: 18, y: 318, side: 1 },
  { x: 18, y: 468, side: 1 },
  { x: 342, y: 318, side: -1 },
  { x: 342, y: 468, side: -1 },
];

export const ARENA_WIDTH = 360;
export const ARENA_TOP = 64;
export const ARENA_HEIGHT = 640;

export class BossArenaEngine {
  readonly matterEngine: Matter.Engine;
  readonly world: Matter.World;
  readonly callbacks: BossArenaCallbacks;

  config: BossArenaThemeConfig | null = null;
  phase: BossArenaPhase = 'IDLE';
  phaseTimerMs = 0;
  transitionProgress = 0; // 0..1 during ENTERING / EXITING
  simTimeMs = 0;

  timeRemainingMs = 60_000;
  easyMode = false;
  hp = 12;
  maxHp = 12;
  drains = 0;
  maxDrains = GAME_RULES.BOSS_MAX_DRAINS;
  resetByDrains = false;
  isVariant = false;
  drainPenaltyFlashMs = 0;
  relaunchTimerMs = 0;

  ball!: Matter.Body;
  readonly ballRoll: BallRollOrientation = createBallRoll();
  ballRollPhase = 0;
  ballRollAngle = 0;
  private prevBallX = 306;
  private prevBallY = 512;
  readonly extraBalls: BossArenaExtraBall[] = [];
  get extraBall(): Matter.Body | null {
    return this.extraBalls[0]?.body ?? null;
  }
  multiballTimerMs = 0;
  leftFlipper!: ArenaFlipper;
  rightFlipper!: ArenaFlipper;
  centerPinBody!: Matter.Body;
  readonly centerPin = { x: 180, y: 598, radius: 4, flashMs: 0 };
  bossBody!: Matter.Body;
  readonly pillars: BossArenaPillar[] = [];
  readonly archPoints: { x: number; y: number }[] = [];
  readonly whirlpools: BossArenaWhirlpool[] = [
    { x: 108, y: 386, radius: 44, spinSign: 1 },
    { x: 252, y: 386, radius: 44, spinSign: -1 },
  ];
  readonly fireballs: BossArenaFireball[] = [];
  readonly floatingPops: BossArenaFloatingPop[] = [];
  readonly sparks: BossArenaSpark[] = [];
  readonly electricArcs: BossArenaElectricArc[] = [];
  readonly electricRings: BossArenaElectricRing[] = [];
  readonly electricCircuit: BossArenaElectricCircuitState = {
    leftCoilMs: 0,
    rightCoilMs: 0,
    leftWallMs: 0,
    rightWallMs: 0,
    bossOverloadMs: 0,
    ceilingProngFlashMs: [0, 0, 0, 0, 0, 0, 0, 0],
    deflectorFlashMs: [0, 0],
    studFlashMs: [0, 0, 0, 0],
    vortexSurgeMs: [0, 0],
  };
  readonly fireStreams: BossArenaFireStream[] = [];
  readonly fireRings: BossArenaFireRing[] = [];
  readonly fireVolcano: BossArenaFireVolcanoState = {
    leftPillarMs: 0,
    rightPillarMs: 0,
    leftVeinMs: 0,
    rightVeinMs: 0,
    leftWaterfallMs: 0,
    rightWaterfallMs: 0,
    leftCrystalMs: 0,
    rightCrystalMs: 0,
    bossOverloadMs: 0,
    deflectorFlashMs: [0, 0],
    studFlashMs: [0, 0, 0, 0],
    ventFlareMs: [0, 0],
    cannonRecoilMs: [0, 0],
    cannonMuzzleFlashMs: [0, 0],
  };
  readonly waterStreams: BossArenaWaterStream[] = [];
  readonly waterRings: BossArenaWaterRing[] = [];
  readonly waterBubbles: BossArenaAmbientParticle[] = [];
  readonly waterCavern: BossArenaWaterCavernState = {
    leftRubyMs: 0,
    rightRubyMs: 0,
    leftCoralMs: 0,
    rightCoralMs: 0,
    causticFlareMs: 0,
    bossOverloadMs: 0,
    geyserFlareMs: 0,
    deflectorFlashMs: [0, 0],
    studFlashMs: [0, 0, 0, 0],
    vortexSurgeMs: [0, 0],
  };
  readonly grassStreams: BossArenaGrassStream[] = [];
  readonly grassRings: BossArenaGrassRing[] = [];
  readonly grassCanopy: BossArenaGrassCanopyState = {
    leftRuneMs: 0,
    rightRuneMs: 0,
    leftWallMs: 0,
    rightWallMs: 0,
    bossOverloadMs: 0,
    deflectorFlashMs: [0, 0],
    studFlashMs: [0, 0, 0, 0],
    vortexSurgeMs: [0, 0],
    ventFlareMs: [0, 0],
    vineLashFlashMs: 0,
  };
  readonly steelStreams: BossArenaSteelStream[] = [];
  readonly steelRings: BossArenaSteelRing[] = [];
  readonly steelFoundry: BossArenaSteelFoundryState = {
    leftAnvilMs: 0,
    rightAnvilMs: 0,
    leftWallMs: 0,
    rightWallMs: 0,
    bossOverloadMs: 0,
    studFlashMs: [0, 0, 0, 0],
    magSurgeSide: 0,
    magSurgeActiveMs: 0,
    magSurgeCooldownMs: 3600,
    magSurgeFlipped: false,
    magSurgeDwellByBallMs: new Map<number, number>(),
    ventFlareMs: [0, 0],
    table5BossPosture: 'coiled',
    table5BossMoveMode: 'hover',
    table5BossModeTimerMs: 700,
    table5BossFacingDir: -1,
    table5BossSweepCount: 0,
    burrowPhase: 'SURFACE',
    burrowTimerMs: 0,
    burrowCooldownMs: 7800,
    burrowStartX: 180,
    burrowStartY: 204,
    burrowTargetX: 248,
    burrowTargetY: 204,
    burrowTrail: [],
  };
  readonly vineGrab: BossArenaVineGrabState = {
    phase: 'IDLE',
    timerMs: 0,
    durationMs: 0,
    cooldownMs: 4200,
    targetBallId: -1,
    side: 1,
    tipX: 200,
    tipY: 208,
    holdAnchorX: 224,
    holdAnchorY: 236,
    throwAngleRad: 0,
    throwSpeed: 0,
    lastThrowHistory: [],
  };
  activeWhirlpoolIndex = -1;
  activeWhirlpoolPull = 0;

  readonly boss = {
    x: 180,
    y: 204,
    radius: 34,
    dir: 1,
    flashMs: 0,
    recoilMs: 0,
    recoilX: 0,
    recoilY: 0,
    guardActive: true,
    guardCycleMs: 0,
    stunnedMs: 0,
    exposedMs: 0, // 2X critical crown exposure after PowerSlam Slam
    enraged: false,
    whirlpoolCooldownMs: 3600,
    whirlpoolActiveMs: 0,
    slamAttackCooldownMs: 3200,
    slamAttackTelegraphMs: 0,
    slamAttackSlamMs: 0,
    shockwaveRadius: 0,
    slamX: 180,
    slamY: 238,
    animPhase: 0,
    movePhase: 0,
    pattern: 'figure8' as 'figure8' | 'arcSweep',
    patternTimerMs: 0,
    dodgeTimerMs: 0,
    dodgeDurationMs: 640,
    dodgeStartX: 180,
    dodgeStartY: 204,
    dodgeTargetX: 180,
    dodgeTargetY: 204,
    lungeOffsetY: 0,
  };

  private lastBossHitByBallMs = new Map<number, number>();
  private lastPillarHitByBallMs = new Map<number, number>();
  private lastFlipperStrikeMs = new Map<string, number>();
  private lastFlipperBodyStrikeMs = new Map<string, number>();
  private lastElectricWallFxMs = { left: -Infinity, right: -Infinity };
  private electricVortexArcCooldownMs = 0;
  private electricArcSeedCounter = 1;
  private lastFireWallFxMs = { left: -Infinity, right: -Infinity };
  private fireStreamSeedCounter = 1;
  private fireCannonToggle: 0 | 1 = 0;
  private lastWaterWallFxMs = { left: -Infinity, right: -Infinity };
  private waterStreamSeedCounter = 1;
  private waterBallWakeCooldownMs = 0;
  private waterBossMoveBubbleCooldownMs = 0;
  private lastGrassWallFxMs = { left: -Infinity, right: -Infinity };
  private grassStreamSeedCounter = 1;
  private grassVortexStreamCooldownMs = 0;
  private lastSteelWallFxMs = { left: -Infinity, right: -Infinity };
  private steelStreamSeedCounter = 1;
  private steelLastMagSurgeSide: -1 | 1 = -1;
  private steelMagSparkCooldownMs = 0;
  private prevBossX = 180;
  private prevBossY = 204;
  private stunCooldownMs = 0;
  private whirlpoolDwellByBallMs = new Map<number, number>();
  private fireballCooldownMs = 2400;
  private nudgeCooldownMs = 0;
  private centerPinBaseRadius = 4;
  private centerPinKickBonus = 0;
  private pendingResult: BossArenaResult | null = null;
  private currentShotScale = 1.0;
  private currentSpeedScale = 1.0;

  constructor(callbacks: BossArenaCallbacks) {
    this.callbacks = callbacks;
    this.matterEngine = Matter.Engine.create({
      gravity: { x: 0, y: 0.82, scale: 0.001 },
      positionIterations: 8,
      velocityIterations: 6,
    });
    this.world = this.matterEngine.world;

    this.buildArenaGeometry();
    this.buildFlippers();
    this.buildCenterDrainPin();
    this.buildBossAndPillars();
    this.buildBall();
    this.registerCollisions();
  }

  isActive(): boolean {
    return this.phase !== 'IDLE';
  }

  start(
    config: BossArenaThemeConfig,
    easyMode = false,
    centerPinSpec?: BossArenaCenterPinSpec,
    ballStageIndex = 0,
  ): void {
    this.config = config;
    this.easyMode = easyMode;
    const stageIdx = Math.max(
      0,
      Math.min(GAME_RULES.BALL_STAGE_BOSS_HP.length - 1, Math.floor(ballStageIndex)),
    );
    this.currentStageIndex = stageIdx;
    const moveScale = this.getBossMoveSpeedScale();
    const tempoScale = this.getBossTempoScale();
    this.centerPinBaseRadius = centerPinSpec?.baseRadius ?? 4;
    this.centerPinKickBonus = centerPinSpec?.kickBonus ?? 0;
    this.centerPin.flashMs = 0;
    this.syncCenterPinBody();
    this.phase = 'ENTERING';
    this.phaseTimerMs = 0;
    this.transitionProgress = 0;
    const baseStageHp = GAME_RULES.BALL_STAGE_BOSS_HP[0] ?? 14;
    const configDelta = Math.max(0, config.maxHp - baseStageHp);
    const scaledMaxHp = (GAME_RULES.BALL_STAGE_BOSS_HP[stageIdx] ?? baseStageHp) + configDelta;
    this.maxHp = scaledMaxHp;
    this.hp = scaledMaxHp;
    if (this.bossBody) {
      this.bossBody.collisionFilter.mask = COLLISION_CATEGORY.BALL;
    }
    this.drains = 0;
    this.maxDrains = GAME_RULES.BOSS_MAX_DRAINS;
    this.resetByDrains = false;
    this.timeRemainingMs = easyMode
      ? Math.max(config.durationMs, GAME_RULES.EASY_MODE_BOSS_DURATION_MS)
      : config.durationMs;
    const variantMult = Math.max(1, centerPinSpec?.variantOddsMult ?? 1);
    this.isVariant = Math.random() < Math.min(0.65, 0.14 * variantMult);
    this.drainPenaltyFlashMs = 0;
    this.relaunchTimerMs = 0;
    this.multiballTimerMs = 0;
    this.clearExtraBall();
    this.fireballs.length = 0;
    this.fireballCooldownMs = Math.round(2400 / tempoScale);
    this.lastBossHitByBallMs.clear();
    this.lastPillarHitByBallMs.clear();
    this.lastFlipperBodyStrikeMs.clear();
    this.nudgeCooldownMs = 0;
    this.pendingResult = null;
    this.floatingPops.length = 0;
    this.sparks.length = 0;
    this.resetElectricFxState();
    this.resetFireFxState();
    this.resetWaterFxState();
    this.resetGrassFxState();
    this.resetSteelFxState(Math.round(3600 / tempoScale));
    this.resetVineGrab(Math.round(4200 / tempoScale));
    this.vineGrab.lastThrowHistory.length = 0;

    this.boss.x = 180;
    this.boss.y = 204;
    this.prevBossX = 180;
    this.prevBossY = 204;
    this.boss.dir = 1;
    this.boss.flashMs = 0;
    this.boss.recoilMs = 0;
    this.boss.recoilX = 0;
    this.boss.recoilY = 0;
    this.boss.guardActive = true;
    this.boss.guardCycleMs = 0;
    this.boss.stunnedMs = 0;
    this.stunCooldownMs = 0;
    this.boss.exposedMs = 0;
    this.boss.enraged = false;
    this.boss.whirlpoolCooldownMs = Math.round(3400 / tempoScale);
    this.boss.whirlpoolActiveMs = 0;
    this.boss.slamAttackCooldownMs = Math.round(2800 / tempoScale);
    this.boss.slamAttackTelegraphMs = 0;
    this.boss.slamAttackSlamMs = 0;
    this.boss.shockwaveRadius = 0;
    this.boss.slamX = 180;
    this.boss.slamY = 238;
    this.boss.movePhase = 0;
    this.boss.pattern = 'figure8';
    this.boss.patternTimerMs = 0;
    this.boss.dodgeTimerMs = 0;
    this.boss.dodgeDurationMs = Math.round(640 / moveScale);
    this.boss.dodgeStartX = 180;
    this.boss.dodgeStartY = 204;
    this.boss.dodgeTargetX = 180;
    this.boss.dodgeTargetY = 204;
    this.boss.lungeOffsetY = 0;
    this.activeWhirlpoolIndex = -1;
    this.activeWhirlpoolPull = 0;
    this.whirlpoolDwellByBallMs.clear();
    this.lastFlipperStrikeMs.clear();

    for (const p of this.pillars) {
      p.flashMs = 0;
      p.recoilMs = 0;
      p.lit = false;
      p.hits = 0;
    }

    this.leftFlipper.pressed = false;
    this.rightFlipper.pressed = false;
    this.leftFlipper.pulseMs = 0;
    this.rightFlipper.pulseMs = 0;
    this.leftFlipper.body.collisionFilter.mask = COLLISION_CATEGORY.BALL;
    this.rightFlipper.body.collisionFilter.mask = COLLISION_CATEGORY.BALL;
    this.syncFlipperToAngle(this.leftFlipper, this.leftFlipper.restAngle);
    this.syncFlipperToAngle(this.rightFlipper, this.rightFlipper.restAngle);

    this.spawnBallFromGeyser();
    this.callbacks.onWarp();
  }

  abort(): void {
    this.phase = 'IDLE';
    this.pendingResult = null;
    this.nudgeCooldownMs = 0;
    this.multiballTimerMs = 0;
    this.clearExtraBall();
    this.fireballs.length = 0;
    this.resetElectricFxState();
    this.resetFireFxState();
    this.resetWaterFxState();
    this.resetGrassFxState();
    this.resetSteelFxState(3600);
    this.resetVineGrab(4200);
    if (this.bossBody) {
      this.bossBody.collisionFilter.mask = COLLISION_CATEGORY.BALL;
    }
    this.whirlpoolDwellByBallMs.clear();
    this.leftFlipper.pressed = false;
    this.rightFlipper.pressed = false;
    this.leftFlipper.pulseMs = 0;
    this.rightFlipper.pulseMs = 0;
  }

  setLeftFlipper(pressed: boolean): void {
    if (this.phase === 'ACTIVE') {
      if (pressed && !this.leftFlipper.pressed) {
        this.leftFlipper.pulseMs = 70;
        this.callbacks.onFlipperSwing();
      } else if (!pressed && this.leftFlipper.pressed) {
        this.callbacks.onFlipperRelease?.();
      }
    }
    this.leftFlipper.pressed = pressed;
  }

  setRightFlipper(pressed: boolean): void {
    if (this.phase === 'ACTIVE') {
      if (pressed && !this.rightFlipper.pressed) {
        this.rightFlipper.pulseMs = 70;
        this.callbacks.onFlipperSwing();
      } else if (!pressed && this.rightFlipper.pressed) {
        this.callbacks.onFlipperRelease?.();
      }
    }
    this.rightFlipper.pressed = pressed;
  }

  applyNudge(dirX: number, dirY: number): void {
    if (this.phase !== 'ACTIVE' || this.relaunchTimerMs > 0 || this.nudgeCooldownMs > 0) return;
    this.nudgeCooldownMs = NUDGE_CONFIG.cooldownMs;
    const mag = Math.hypot(dirX, dirY) || 1;
    const nx = dirX / mag;
    const ny = dirY / mag;
    for (const bBody of this.getActiveBalls()) {
      Matter.Body.setVelocity(bBody, {
        x: bBody.velocity.x + nx * NUDGE_CONFIG.impulseX,
        y: bBody.velocity.y + ny * NUDGE_CONFIG.impulseY + NUDGE_CONFIG.upwardBias,
      });
    }
    this.callbacks.onNudge?.();
    this.callbacks.onShake(NUDGE_CONFIG.shakeIntensity, NUDGE_CONFIG.shakeDurationMs);
    this.callbacks.onHaptic(NUDGE_CONFIG.hapticMs);
  }

  private currentStageIndex = 0;
  private bonusDamage = 0;

  setBonusDamage(bonus: number): void {
    this.bonusDamage = Math.max(0, Math.floor(bonus));
  }

  applyIntelBreachBuff(): void {
    this.boss.guardActive = false;
    this.boss.exposedMs = Math.max(this.boss.exposedMs, 6000);
    this.timeRemainingMs += 8000;
    this.floatingPops.push({
      x: this.boss.x,
      y: this.boss.y - 40,
      text: 'BREACH EXPOSED! +8S',
      color: '#6CE69A',
      lifeMs: 1400,
      maxLifeMs: 1400,
    });
  }

  applyIntelBreachPenalty(): void {
    this.hp += 2;
    this.maxHp += 2;
    this.timeRemainingMs = Math.max(25_000, this.timeRemainingMs - 5000);
    this.floatingPops.push({
      x: this.boss.x,
      y: this.boss.y - 40,
      text: 'FIREWALL +2 HP · -5S',
      color: '#FF8A75',
      lifeMs: 1400,
      maxLifeMs: 1400,
    });
  }

  step(
    fixedDtMs: number,
    shotScale = 1.0,
    easyMode?: boolean,
    ballSpeedScale = 1.0,
    ballStageIndex = 0,
  ): void {
    if (this.phase === 'IDLE' || !this.config) return;
    if (easyMode !== undefined && easyMode !== this.easyMode) {
      this.easyMode = easyMode;
      this.syncCenterPinBody();
    }
    this.currentShotScale = shotScale;
    this.currentSpeedScale = ballSpeedScale;
    this.currentStageIndex = ballStageIndex;
    this.simTimeMs += fixedDtMs;
    this.boss.animPhase += fixedDtMs * 0.005;
    if (this.nudgeCooldownMs > 0) {
      this.nudgeCooldownMs = Math.max(0, this.nudgeCooldownMs - fixedDtMs);
    }
    if (this.centerPin.flashMs > 0) {
      this.centerPin.flashMs = Math.max(0, this.centerPin.flashMs - fixedDtMs);
    }

    // Decay floating pops & hit sparks
    for (let i = this.floatingPops.length - 1; i >= 0; i--) {
      const pop = this.floatingPops[i];
      pop.lifeMs -= fixedDtMs;
      pop.y -= fixedDtMs * 0.022;
      if (pop.lifeMs <= 0) this.floatingPops.splice(i, 1);
    }
    const sparkStep = fixedDtMs / 16.666;
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const sp = this.sparks[i];
      sp.lifeMs -= fixedDtMs;
      sp.x += sp.vx * sparkStep;
      sp.y += sp.vy * sparkStep;
      sp.vx *= 0.94;
      sp.vy *= 0.94;
      if (sp.lifeMs <= 0) this.sparks.splice(i, 1);
    }
    if (this.drainPenaltyFlashMs > 0) {
      this.drainPenaltyFlashMs = Math.max(0, this.drainPenaltyFlashMs - fixedDtMs);
    }
    this.decayElectricFx(fixedDtMs);
    this.decayFireFx(fixedDtMs);
    this.decayWaterFx(fixedDtMs);
    this.decayGrassFx(fixedDtMs);
    this.decaySteelFx(fixedDtMs);

    if (this.phase === 'ENTERING') {
      this.phaseTimerMs += fixedDtMs;
      this.transitionProgress = Math.min(1, this.phaseTimerMs / 650);
      if (this.phaseTimerMs >= 650) {
        this.phase = 'ACTIVE';
        this.phaseTimerMs = 0;
        this.transitionProgress = 0;
      }
      return;
    }

    if (this.phase === 'EXITING') {
      this.phaseTimerMs += fixedDtMs;
      this.transitionProgress = Math.min(1, this.phaseTimerMs / 650);
      if (this.phaseTimerMs >= 650) {
        const res = this.pendingResult;
        this.phase = 'IDLE';
        this.pendingResult = null;
        if (res) this.callbacks.onExitComplete(res);
      }
      return;
    }

    if (this.phase === 'VICTORY' || this.phase === 'TIMEOUT') {
      this.phaseTimerMs += fixedDtMs;
      if (this.boss.flashMs > 0) this.boss.flashMs = Math.max(0, this.boss.flashMs - fixedDtMs);
      if (this.phaseTimerMs >= 1450) {
        this.phase = 'EXITING';
        this.phaseTimerMs = 0;
        this.transitionProgress = 0;
        this.callbacks.onWarp();
      }
      return;
    }

    // ACTIVE boss battle
    this.timeRemainingMs = Math.max(0, this.timeRemainingMs - fixedDtMs);
    if (this.timeRemainingMs <= 0) {
      this.finishArena(false);
      return;
    }

    const prevLeftAngle = this.leftFlipper.currentAngle;
    const prevRightAngle = this.rightFlipper.currentAngle;
    if (this.multiballTimerMs > 0) {
      this.multiballTimerMs = Math.max(0, this.multiballTimerMs - fixedDtMs);
    }
    this.updateFlippers(fixedDtMs);
    this.updateBossAI(fixedDtMs);
    this.updateFireballs(fixedDtMs);

    if (this.relaunchTimerMs > 0) {
      this.relaunchTimerMs = Math.max(0, this.relaunchTimerMs - fixedDtMs);
      if (this.relaunchTimerMs === 0) {
        this.spawnBallFromGeyser();
      }
      if (this.extraBalls.length === 0) {
        this.activeWhirlpoolIndex = -1;
        this.activeWhirlpoolPull = 0;
        this.whirlpoolDwellByBallMs.clear();
        return;
      }
    }

    // Apply strong swirling Whirlpool Current vortex forces + per-ball anti-stall eject (non-Fire arenas)
    this.activeWhirlpoolIndex = -1;
    this.activeWhirlpoolPull = 0;
    const preVortexBalls = this.getActiveBalls();
    const heldBallId = this.vineGrab.phase === 'HOLDING' ? this.vineGrab.targetBallId : -1;
    const ballsInAnyVortex = new Set<number>();
    if (this.config.tableId !== 'table2' && this.config.tableId !== 'table5' && this.boss.whirlpoolActiveMs > 0) {
      for (let idx = 0; idx < this.whirlpools.length; idx++) {
        const wp = this.whirlpools[idx];
        const maxRange = wp.radius * 1.85;
        for (const bBody of preVortexBalls) {
          if (bBody.id === heldBallId) continue;
          const dx = bBody.position.x - wp.x;
          const dy = bBody.position.y - wp.y;
          const dist = Math.hypot(dx, dy);
          if (dist < maxRange && dist > 1) {
            ballsInAnyVortex.add(bBody.id);
            const falloff = Math.pow(1 - dist / maxRange, 0.72);
            this.activeWhirlpoolIndex = idx;
            this.activeWhirlpoolPull = Math.max(this.activeWhirlpoolPull, falloff);
            if (this.isElectricArena()) {
              this.electricCircuit.vortexSurgeMs[idx] = Math.max(
                this.electricCircuit.vortexSurgeMs[idx],
                220,
              );
              this.electricVortexArcCooldownMs -= fixedDtMs;
              if (this.electricVortexArcCooldownMs <= 0) {
                this.electricVortexArcCooldownMs = 110;
                this.spawnElectricArc(
                  wp.x,
                  wp.y,
                  bBody.position.x,
                  bBody.position.y,
                  Math.random() < 0.35 ? '#FFE066' : '#5CE1E6',
                  '#FFFFFF',
                  2.0,
                  165,
                  10,
                );
              }
            } else if (this.isWaterArena()) {
              this.waterCavern.vortexSurgeMs[idx] = Math.max(
                this.waterCavern.vortexSurgeMs[idx],
                220,
              );
            } else if (this.isGrassArena()) {
              this.grassCanopy.vortexSurgeMs[idx] = Math.max(
                this.grassCanopy.vortexSurgeMs[idx],
                220,
              );
              this.grassVortexStreamCooldownMs -= fixedDtMs;
              if (this.grassVortexStreamCooldownMs <= 0) {
                this.grassVortexStreamCooldownMs = 130;
                this.spawnGrassStream(
                  wp.x,
                  wp.y,
                  bBody.position.x,
                  bBody.position.y,
                  Math.random() < 0.35 ? '#FFE885' : '#8CE673',
                  '#FFFFFF',
                  2.0,
                  180,
                  12,
                );
              }
            }

            const tx = (-dy / dist) * wp.spinSign;
            const ty = (dx / dist) * wp.spinSign;
            const ix = -dx / dist;
            const iy = -dy / dist;

            const inwardW = dist >= 20 ? 0.56 : 0.12;
            const tangW = dist >= 20 ? 0.44 : 0.88;
            const mag = dist >= 20 ? 0.00285 * falloff : 0.0024;
            Matter.Body.applyForce(bBody, bBody.position, {
              x: (ix * inwardW + tx * tangW) * mag,
              y: (iy * inwardW + ty * tangW) * mag,
            });
            Matter.Body.setAngularVelocity(
              bBody,
              bBody.angularVelocity + wp.spinSign * 0.035 * falloff,
            );

            if (dist < wp.radius * 0.75) {
              const prevDwell = this.whirlpoolDwellByBallMs.get(bBody.id) ?? 0;
              const nextDwell = prevDwell + fixedDtMs;
              if (nextDwell >= 650) {
                const curSpeed = Math.hypot(bBody.velocity.x, bBody.velocity.y);
                const ejectSpeed = Math.max(8.5, curSpeed);
                const ex = tx * 0.78 - ix * 0.62;
                const ey = ty * 0.78 - iy * 0.62;
                const eNorm = Math.hypot(ex, ey) || 1;
                Matter.Body.setVelocity(bBody, {
                  x: (ex / eNorm) * ejectSpeed,
                  y: (ey / eNorm) * ejectSpeed,
                });
                if (this.isElectricArena()) {
                  this.spawnElectricRing(wp.x, wp.y, 14, 54, '#FFE066', 280);
                  for (let a = 0; a < 2; a++) {
                    const ang = Math.atan2(ey, ex) + (a === 0 ? -0.45 : 0.45);
                    this.spawnElectricArc(
                      wp.x,
                      wp.y,
                      wp.x + Math.cos(ang) * 52,
                      wp.y + Math.sin(ang) * 52,
                      a === 0 ? '#FFE066' : '#5CE1E6',
                      '#FFFFFF',
                      2.4,
                      240,
                      11,
                    );
                  }
                  this.spawnSparks(wp.x, wp.y, 8, '#FFE066', '#5CE1E6');
                } else if (this.isWaterArena()) {
                  this.spawnWaterRing(wp.x, wp.y, 14, 54, '#54ECFF', 300);
                  this.spawnAmbientParticles(wp.x, wp.y, 8, 'burst', 1.4);
                  this.spawnSparks(wp.x, wp.y, 8, '#B5F8FF', '#54ECFF');
                } else if (this.isGrassArena()) {
                  this.spawnGrassRing(wp.x, wp.y, 14, 54, '#8CE673', 280);
                  this.spawnGrassRing(wp.x, wp.y, 10, 38, '#FFE885', 220);
                  this.spawnSparks(wp.x, wp.y, 8, '#8CE673', '#FFE885');
                }
                this.whirlpoolDwellByBallMs.set(bBody.id, 0);
              } else {
                this.whirlpoolDwellByBallMs.set(bBody.id, nextDwell);
              }
            }
          }
        }
      }
    }
    for (const [bId, dwell] of this.whirlpoolDwellByBallMs.entries()) {
      if (!ballsInAnyVortex.has(bId)) {
        const next = dwell - fixedDtMs * 2;
        if (next <= 0) this.whirlpoolDwellByBallMs.delete(bId);
        else this.whirlpoolDwellByBallMs.set(bId, next);
      }
    }

    // Steel Arena Phase 1 Magnetic Polarity Surge (lateral coil pull + 650ms wall-dwell anti-stall release)
    if (this.isSteelArena()) {
      this.applySteelMagSurgeForces(fixedDtMs, preVortexBalls);
    }

    const activeBalls = this.getActiveBalls();
    const preStepByBall = new Map<number, { x: number; y: number }>();
    for (const bBody of activeBalls) {
      preStepByBall.set(bBody.id, { x: bBody.position.x, y: bBody.position.y });
    }
    const physicsDt = this.easyMode ? fixedDtMs * GAME_RULES.EASY_MODE_SPEED_SCALE : fixedDtMs;
    Matter.Engine.update(this.matterEngine, physicsDt);

    // Re-pin held Vine Grab ball immediately after physics step so gravity never drifts it
    if (this.isGrassArena() && this.vineGrab.phase === 'HOLDING') {
      const held = this.getActiveBalls().find((b) => b.id === this.vineGrab.targetBallId);
      if (held) {
        Matter.Body.setPosition(held, { x: this.vineGrab.tipX, y: this.vineGrab.tipY });
        Matter.Body.setVelocity(held, { x: 0, y: 0 });
        Matter.Body.setAngularVelocity(held, 0);
      }
    }

    for (const bBody of activeBalls) {
      if (this.vineGrab.phase === 'HOLDING' && bBody.id === this.vineGrab.targetBallId) continue;
      const pre = preStepByBall.get(bBody.id);
      const px = pre?.x ?? bBody.position.x;
      const py = pre?.y ?? bBody.position.y;
      this.guardBallAgainstFlipper(this.leftFlipper, bBody, px, py);
      this.guardBallAgainstFlipper(this.rightFlipper, bBody, px, py);
    }
    void prevLeftAngle;
    void prevRightAngle;

    // Lower-arena approach damper + roll kinematics + max speed clamp for ALL active balls
    const stageIdx = Math.max(
      0,
      Math.min(GAME_RULES.BALL_STAGE_APPROACH_Y.length - 1, this.currentStageIndex),
    );
    const arenaTriggerY = (GAME_RULES.BALL_STAGE_APPROACH_Y[stageIdx] ?? 670) - 210;
    const approachMaxVy = GAME_RULES.BALL_STAGE_APPROACH_MAX_VY[stageIdx] ?? 11.2;
    const approachDamping = GAME_RULES.BALL_STAGE_APPROACH_DAMPING[stageIdx] ?? 0.988;
    const maxSpd = 17.5;
    for (const bBody of activeBalls) {
      if (this.vineGrab.phase === 'HOLDING' && bBody.id === this.vineGrab.targetBallId) continue;
      if (bBody.position.y > arenaTriggerY && bBody.velocity.y > approachMaxVy) {
        Matter.Body.setVelocity(bBody, {
          x: bBody.velocity.x,
          y: bBody.velocity.y * approachDamping,
        });
      }
      const extraEntry = this.extraBalls.find((e) => e.body === bBody);
      const prevX = extraEntry ? extraEntry.prevX : this.prevBallX;
      const prevY = extraEntry ? extraEntry.prevY : this.prevBallY;
      const stepDx = bBody.position.x - prevX;
      const stepDy = bBody.position.y - prevY;
      const spd = Math.hypot(bBody.velocity.x, bBody.velocity.y);
      stepBallRoll(
        extraEntry ? extraEntry.roll : this.ballRoll,
        stepDx,
        stepDy,
        BALL_CONFIG.radius,
        spd,
      );
      if (extraEntry) {
        extraEntry.prevX = bBody.position.x;
        extraEntry.prevY = bBody.position.y;
      } else {
        this.prevBallX = bBody.position.x;
        this.prevBallY = bBody.position.y;
      }

      if (spd > maxSpd) {
        const k = maxSpd / spd;
        Matter.Body.setVelocity(bBody, {
          x: bBody.velocity.x * k,
          y: bBody.velocity.y * k,
        });
      }
    }

    // Underwater Pinball bubble wake trail (Water arena only, zero physics impact)
    if (this.isWaterArena() && this.phase === 'ACTIVE') {
      this.waterBallWakeCooldownMs -= fixedDtMs;
      if (this.waterBallWakeCooldownMs <= 0) {
        let emitted = false;
        for (const bBody of activeBalls) {
          const spd = Math.hypot(bBody.velocity.x, bBody.velocity.y);
          if (spd > 3.2) {
            const inv = 1 / spd;
            const trailX = bBody.position.x - bBody.velocity.x * inv * (BALL_CONFIG.radius * 0.72);
            const trailY = bBody.position.y - bBody.velocity.y * inv * (BALL_CONFIG.radius * 0.72);
            const count = spd > 9.5 ? 2 : 1;
            for (let i = 0; i < count; i++) {
              this.spawnAmbientParticle(
                trailX + (Math.random() - 0.5) * 6,
                trailY + (Math.random() - 0.5) * 6,
                -bBody.velocity.x * 0.04 + (Math.random() - 0.5) * 0.35,
                -0.45 - Math.random() * 0.65,
                1.4 + Math.random() * 1.4,
                480 + Math.random() * 280,
                'wake',
              );
            }
            emitted = true;
          }
        }
        this.waterBallWakeCooldownMs = emitted ? 55 : 30;
      }
    }

    // Center drain check (Multiball-aware: extraBalls drain penalty-free; primary promotes extraBalls[0] if multiball ended)
    for (let i = this.extraBalls.length - 1; i >= 0; i--) {
      const eb = this.extraBalls[i];
      if (eb.body.position.y > ARENA_HEIGHT - 6) {
        if (this.vineGrab.targetBallId === eb.body.id) {
          this.resetVineGrab(2500);
        }
        if (this.multiballTimerMs > 0) {
          const sx = eb.spawnSide === 'left' ? 54 : 296;
          const sy = eb.spawnSide === 'left' ? 512 : 502;
          const vx = eb.spawnSide === 'left' ? 4.2 : -4.8;
          const vy = eb.spawnSide === 'left' ? -11.5 : -12.0;
          Matter.Body.setPosition(eb.body, { x: sx, y: sy });
          Matter.Body.setVelocity(eb.body, { x: vx, y: vy });
          Matter.Body.setAngularVelocity(eb.body, 0);
          eb.prevX = sx;
          eb.prevY = sy;
          if (this.isGrassArena()) {
            this.grassCanopy.ventFlareMs[eb.spawnSide === 'left' ? 0 : 1] = 420;
            this.spawnGrassRing(sx, sy, 6, 26, '#8CE673', 260);
          } else if (this.isSteelArena()) {
            this.steelFoundry.ventFlareMs[eb.spawnSide === 'left' ? 0 : 1] = 420;
            this.spawnSteelRing(sx, sy, 6, 26, '#72D9E6', 260);
          }
        } else {
          this.lastBossHitByBallMs.delete(eb.body.id);
          this.lastPillarHitByBallMs.delete(eb.body.id);
          this.whirlpoolDwellByBallMs.delete(eb.body.id);
          this.steelFoundry.magSurgeDwellByBallMs.delete(eb.body.id);
          Matter.World.remove(this.world, eb.body);
          this.extraBalls.splice(i, 1);
        }
      }
    }

    if (this.relaunchTimerMs <= 0 && this.ball.position.y > ARENA_HEIGHT - 6) {
      if (this.extraBalls.length > 0) {
        if (this.multiballTimerMs > 0) {
          if (this.vineGrab.targetBallId === this.ball.id) {
            this.resetVineGrab(2500);
          }
          this.spawnBallFromGeyser();
        } else {
          // Promote surviving extra ball into primary ball slot with zero drain penalty
          const promo = this.extraBalls.shift()!;
          Matter.Body.setPosition(this.ball, {
            x: promo.body.position.x,
            y: promo.body.position.y,
          });
          Matter.Body.setVelocity(this.ball, {
            x: promo.body.velocity.x,
            y: promo.body.velocity.y,
          });
          Matter.Body.setAngularVelocity(this.ball, promo.body.angularVelocity);
          copyBallRoll(this.ballRoll, promo.roll);
          this.ballRollPhase = promo.rollPhase;
          this.ballRollAngle = promo.rollAngle;
          this.prevBallX = promo.body.position.x;
          this.prevBallY = promo.body.position.y;
          if (this.vineGrab.targetBallId === promo.body.id) {
            this.vineGrab.targetBallId = this.ball.id;
          }
          this.lastBossHitByBallMs.delete(promo.body.id);
          this.lastPillarHitByBallMs.delete(promo.body.id);
          this.whirlpoolDwellByBallMs.delete(promo.body.id);
          this.steelFoundry.magSurgeDwellByBallMs.delete(promo.body.id);
          Matter.World.remove(this.world, promo.body);
        }
      } else {
        if (this.vineGrab.targetBallId === this.ball.id) {
          this.resetVineGrab(2500);
        }
        this.drains += 1;
        this.drainPenaltyFlashMs = 700;
        this.callbacks.onDrainPenalty();
        if (this.drains >= this.maxDrains) {
          this.addPop(180, 565, '3 DRAINS - RESET!', '#FF7070');
          this.finishArena(false, true);
          return;
        }
        this.timeRemainingMs = Math.max(1000, this.timeRemainingMs - this.config.drainPenaltyMs);
        this.relaunchTimerMs = 800;
        const left = this.maxDrains - this.drains;
        this.addPop(180, 565, `-${Math.round(this.config.drainPenaltyMs / 1000)}S (${left} LEFT)`, '#FF7070');
        Matter.Body.setPosition(this.ball, { x: 312, y: 525 });
        Matter.Body.setVelocity(this.ball, { x: 0, y: 0 });
      }
    }
  }

  /** Helper for headless testing or debug: deal direct damage */
  debugDamageBoss(amount: number): void {
    if (this.phase !== 'ACTIVE') return;
    this.applyBossDamage(amount, false);
  }

  /** Helper for headless testing or debug: deterministically showcase Electric Cave Boss charge FX */
  debugTriggerElectricShowcase(mode: 'coil' | 'vortex' | 'slam' | 'guard'): void {
    if (!this.isElectricArena() || this.phase !== 'ACTIVE') return;
    if (mode === 'coil') {
      const leftCoil = this.pillars[0];
      if (!leftCoil) return;
      leftCoil.flashMs = 240;
      leftCoil.recoilMs = 180;
      this.boss.guardActive = false;
      this.boss.stunnedMs = 2200;
      this.addPop(this.boss.x, this.boss.y - 68, this.config!.pillarLabel, '#7CFFF4');
      this.triggerElectricCoilEmblem(leftCoil);
      this.spawnSparks(leftCoil.x, leftCoil.y, 12, '#5CE1E6', '#FFE066');
    } else if (mode === 'vortex') {
      this.boss.whirlpoolActiveMs = 4500;
      const wp = this.whirlpools[0];
      this.activeWhirlpoolIndex = 0;
      this.activeWhirlpoolPull = 0.85;
      this.electricCircuit.vortexSurgeMs[0] = 600;
      this.electricCircuit.vortexSurgeMs[1] = 450;
      Matter.Body.setPosition(this.ball, { x: wp.x + 34, y: wp.y - 22 });
      Matter.Body.setVelocity(this.ball, { x: -2.2, y: 3.1 });
      this.addPop(180, 342, this.config!.phase1AttackLabel, '#6DF8FF');
      this.spawnElectricArc(wp.x, wp.y, this.ball.position.x, this.ball.position.y, '#5CE1E6', '#FFFFFF', 2.4, 420, 11);
      this.spawnElectricArc(wp.x, wp.y, this.ball.position.x, this.ball.position.y, '#FFE066', '#FFFFFF', 1.6, 360, 14);
      this.spawnElectricRing(wp.x, wp.y, 14, 52, '#5CE1E6', 320);
    } else if (mode === 'slam') {
      this.boss.enraged = true;
      this.boss.guardActive = false;
      this.boss.stunnedMs = 0;
      this.boss.exposedMs = 3000;
      this.boss.slamAttackTelegraphMs = 0;
      this.boss.slamAttackSlamMs = 380;
      this.boss.shockwaveRadius = 78;
      this.boss.slamX = this.boss.x;
      this.boss.slamY = this.boss.y + 28;
      this.addPop(this.boss.x, this.boss.y - 68, this.config!.phase2AttackLabel, '#FFE066');
      this.triggerElectricOverloadBurst(this.boss.slamX, this.boss.slamY, true);
      this.spawnSparks(this.boss.slamX, this.boss.slamY, 16, '#FFE066', '#5CE1E6');
    } else {
      this.boss.enraged = false;
      this.boss.stunnedMs = 0;
      this.boss.exposedMs = 0;
      this.boss.guardActive = true;
      this.boss.whirlpoolActiveMs = 0;
      this.boss.slamAttackSlamMs = 0;
      this.boss.slamAttackTelegraphMs = 0;
    }
  }

  /** Helper for headless testing or debug: deterministically showcase Fire Cave Boss Table2Boss & Volcanic Emblems */
  debugTriggerFireShowcase(mode: 'pillar' | 'multiball' | 'fireball' | 'slam' | 'guard'): void {
    if (!this.isFireArena() || this.phase !== 'ACTIVE') return;
    if (mode === 'pillar') {
      const leftPillar = this.pillars[0];
      if (!leftPillar) return;
      leftPillar.lit = true;
      leftPillar.flashMs = 260;
      leftPillar.recoilMs = 180;
      if (this.pillars[1]) this.pillars[1].lit = false;
      this.boss.guardActive = false;
      this.boss.stunnedMs = 2200;
      this.addPop(this.boss.x, this.boss.y - 68, this.config!.pillarLabel, '#FFE066');
      this.triggerFirePillarEmblem(leftPillar);
      this.spawnSparks(leftPillar.x, leftPillar.y, 12, '#FFE066', '#FF6B24');
    } else if (mode === 'multiball') {
      for (const p of this.pillars) {
        p.lit = true;
        p.flashMs = 260;
      }
      if (!this.extraBall) this.spawnExtraBallFromLeftVent();
      this.multiballTimerMs = 10_000;
      this.addPop(180, 340, 'MAGMA MULTIBALL!', '#FFE066');
      this.triggerFireMultiballEruption();
    } else if (mode === 'fireball') {
      this.boss.enraged = false;
      this.boss.guardActive = false;
      this.boss.stunnedMs = 0;
      this.boss.slamAttackTelegraphMs = 0;
      this.boss.slamAttackSlamMs = 0;
      this.fireballs.length = 0;
      this.fireVolcano.cannonRecoilMs[0] = 280;
      this.fireVolcano.cannonRecoilMs[1] = 280;
      this.fireVolcano.cannonMuzzleFlashMs[0] = 360;
      this.fireVolcano.cannonMuzzleFlashMs[1] = 360;
      this.fireballs.push(
        {
          x: this.boss.x - 28,
          y: this.boss.y + 42,
          vx: -62,
          vy: 148,
          radius: 10,
          deflected: false,
          lifeMs: 4200,
          trail: [
            { x: this.boss.x - 26, y: this.boss.y + 12 },
            { x: this.boss.x - 27, y: this.boss.y + 22 },
            { x: this.boss.x - 27, y: this.boss.y + 32 },
          ],
        },
        {
          x: this.boss.x + 28,
          y: this.boss.y + 42,
          vx: 62,
          vy: 148,
          radius: 10,
          deflected: false,
          lifeMs: 4200,
          trail: [
            { x: this.boss.x + 26, y: this.boss.y + 12 },
            { x: this.boss.x + 27, y: this.boss.y + 22 },
            { x: this.boss.x + 27, y: this.boss.y + 32 },
          ],
        },
      );
      this.spawnFireRing(this.boss.x - 26, this.boss.y + 10, 6, 30, '#FFE066', 320);
      this.spawnFireRing(this.boss.x + 26, this.boss.y + 10, 6, 30, '#FFE066', 320);
      this.addPop(this.boss.x, this.boss.y - 68, this.config!.phase1AttackLabel, '#FF9F1C');
    } else if (mode === 'slam') {
      this.boss.enraged = true;
      this.boss.guardActive = false;
      this.boss.stunnedMs = 0;
      this.boss.exposedMs = 3000;
      this.boss.slamAttackTelegraphMs = 0;
      this.boss.slamAttackSlamMs = 380;
      this.boss.shockwaveRadius = 82;
      this.boss.slamX = this.boss.x;
      this.boss.slamY = this.boss.y + 28;
      this.fireVolcano.cannonRecoilMs[0] = 320;
      this.fireVolcano.cannonRecoilMs[1] = 320;
      this.fireVolcano.cannonMuzzleFlashMs[0] = 360;
      this.fireVolcano.cannonMuzzleFlashMs[1] = 360;
      this.addPop(this.boss.x, this.boss.y - 68, this.config!.phase2AttackLabel, '#FFE066');
      this.triggerFireVolcanoEruption(this.boss.slamX, this.boss.slamY, true);
      this.spawnSparks(this.boss.slamX, this.boss.slamY, 16, '#FFE066', '#FF4E14');
    } else {
      this.boss.enraged = false;
      this.boss.stunnedMs = 0;
      this.boss.exposedMs = 0;
      this.boss.guardActive = true;
      this.boss.slamAttackSlamMs = 0;
      this.boss.slamAttackTelegraphMs = 0;
      this.fireballs.length = 0;
      this.spawnFireRing(this.boss.x, this.boss.y + 8, 12, 36, '#FF9F1C', 280);
    }
  }

  /** Helper for headless testing or debug: deterministically showcase Water Cave Boss Boss1Core & Hydro Emblems */
  debugTriggerWaterShowcase(mode: 'ruby' | 'whirlpool' | 'slam' | 'guard' | 'stun'): void {
    if (!this.isWaterArena() || this.phase !== 'ACTIVE') return;
    if (mode === 'ruby') {
      const leftRuby = this.pillars[0];
      if (!leftRuby) return;
      leftRuby.flashMs = 260;
      leftRuby.recoilMs = 180;
      this.boss.enraged = false;
      this.boss.guardActive = false;
      this.boss.stunnedMs = 2400;
      this.addPop(this.boss.x, this.boss.y - 54, this.config!.pillarLabel, '#7CFFF4');
      this.triggerWaterRubyEmblem(leftRuby);
      this.spawnSparks(leftRuby.x, leftRuby.y, 12, '#7DF3FF', '#FF6B8A');
    } else if (mode === 'whirlpool') {
      this.boss.enraged = false;
      this.boss.stunnedMs = 0;
      this.boss.whirlpoolActiveMs = 4500;
      const wp = this.whirlpools[0];
      this.activeWhirlpoolIndex = 0;
      this.activeWhirlpoolPull = 0.85;
      this.waterCavern.vortexSurgeMs[0] = 600;
      this.waterCavern.vortexSurgeMs[1] = 450;
      Matter.Body.setPosition(this.ball, { x: wp.x + 34, y: wp.y - 22 });
      Matter.Body.setVelocity(this.ball, { x: -2.2, y: 3.1 });
      this.addPop(180, 342, this.config!.phase1AttackLabel, '#7DF3FF');
      this.spawnWaterStream(wp.x, wp.y, this.ball.position.x, this.ball.position.y, '#54ECFF', '#FFFFFF', 2.4, 420, 14);
      this.spawnWaterRing(wp.x, wp.y, 14, 54, '#54ECFF', 340);
      this.spawnAmbientParticles(wp.x, wp.y, 10, 'burst', 1.2);
    } else if (mode === 'slam') {
      this.boss.enraged = true;
      this.boss.guardActive = false;
      this.boss.stunnedMs = 0;
      this.boss.exposedMs = 3000;
      this.boss.slamAttackTelegraphMs = 0;
      this.boss.slamAttackSlamMs = 380;
      this.boss.shockwaveRadius = 82;
      this.boss.slamX = this.boss.x;
      this.boss.slamY = this.boss.y + 28;
      this.addPop(this.boss.x, this.boss.y - 54, this.config!.phase2AttackLabel, '#FFE066');
      this.triggerWaterSlamSurge(this.boss.slamX, this.boss.slamY, true);
      this.spawnSparks(this.boss.slamX, this.boss.slamY, 16, '#7DF3FF', '#FFE866');
    } else if (mode === 'stun') {
      this.boss.enraged = false;
      this.boss.guardActive = false;
      this.boss.exposedMs = 0;
      this.boss.stunnedMs = 2800;
      this.boss.whirlpoolActiveMs = 0;
      this.boss.slamAttackSlamMs = 0;
      this.boss.slamAttackTelegraphMs = 0;
      this.waterCavern.causticFlareMs = 460;
      this.waterCavern.leftRubyMs = 320;
      this.waterCavern.rightRubyMs = 320;
      this.spawnAmbientParticles(this.boss.x, this.boss.y - 10, 8, 'burst', 1.0);
    } else {
      this.boss.enraged = false;
      this.boss.stunnedMs = 0;
      this.boss.exposedMs = 0;
      this.boss.guardActive = true;
      this.boss.whirlpoolActiveMs = 0;
      this.boss.slamAttackSlamMs = 0;
      this.boss.slamAttackTelegraphMs = 0;
      this.spawnWaterRing(this.boss.x, this.boss.y + 8, 12, 38, '#54ECFF', 300);
      this.spawnAmbientParticles(this.boss.x, this.boss.y + 8, 6, 'burst', 0.9);
    }
  }

  /** Helper for headless testing or debug: deterministically showcase Grass Canopy Temple Table4Boss FX & Vine Grab */
  debugTriggerGrassShowcase(
    mode: 'guard' | 'vineGrab' | 'vineThrow' | 'pillar' | 'multiball' | 'vortex' | 'slam',
  ): void {
    if (!this.isGrassArena() || this.phase !== 'ACTIVE') return;
    if (mode === 'guard') {
      this.resetVineGrab(4200);
      this.boss.enraged = false;
      this.boss.stunnedMs = 0;
      this.boss.exposedMs = 0;
      this.boss.guardActive = true;
      this.boss.whirlpoolActiveMs = 0;
      this.boss.slamAttackSlamMs = 0;
      this.boss.slamAttackTelegraphMs = 0;
      this.spawnGrassRing(this.boss.x, this.boss.y + 10, 14, 42, '#8CE673', 300);
      this.spawnSparks(this.boss.x, this.boss.y + 10, 6, '#8CE673', '#FFE885');
    } else if (mode === 'vineGrab') {
      this.boss.stunnedMs = 0;
      this.boss.slamAttackTelegraphMs = 0;
      this.boss.slamAttackSlamMs = 0;
      const side: -1 | 1 = 1;
      const anchorX = Math.max(44, Math.min(316, this.boss.x + side * 48));
      const anchorY = Math.max(152, Math.min(410, this.boss.y + 36));
      Matter.Body.setPosition(this.ball, { x: anchorX, y: anchorY });
      Matter.Body.setVelocity(this.ball, { x: 0, y: 0 });
      this.vineGrab.phase = 'HOLDING';
      this.vineGrab.durationMs = 500;
      this.vineGrab.timerMs = 500;
      this.vineGrab.targetBallId = this.ball.id;
      this.vineGrab.side = side;
      this.vineGrab.holdAnchorX = anchorX;
      this.vineGrab.holdAnchorY = anchorY;
      this.vineGrab.tipX = anchorX;
      this.vineGrab.tipY = anchorY;
      this.grassCanopy.vineLashFlashMs = 500;
      this.addPop(anchorX, anchorY - 18, 'GRABBED!', '#FFE885');
      this.spawnGrassRing(anchorX, anchorY, 8, 28, '#8CE673', 280);
      this.spawnSparks(anchorX, anchorY, 8, '#8CE673', '#FFE885');
    } else if (mode === 'vineThrow') {
      this.boss.stunnedMs = 0;
      const side: -1 | 1 = 1;
      const anchorX = Math.max(44, Math.min(316, this.boss.x + side * 48));
      const anchorY = Math.max(152, Math.min(410, this.boss.y + 36));
      Matter.Body.setPosition(this.ball, { x: anchorX, y: anchorY });
      Matter.Body.setVelocity(this.ball, { x: 0, y: 0 });
      this.vineGrab.phase = 'HOLDING';
      this.vineGrab.durationMs = 500;
      this.vineGrab.timerMs = 1;
      this.vineGrab.targetBallId = this.ball.id;
      this.vineGrab.side = side;
      this.vineGrab.holdAnchorX = anchorX;
      this.vineGrab.holdAnchorY = anchorY;
      this.vineGrab.tipX = anchorX;
      this.vineGrab.tipY = anchorY;
      this.updateVineGrab(16);
    } else if (mode === 'pillar') {
      const leftPillar = this.pillars[0];
      if (!leftPillar) return;
      leftPillar.hits = 1;
      leftPillar.lit = false;
      leftPillar.flashMs = 260;
      leftPillar.recoilMs = 180;
      this.boss.guardActive = false;
      this.boss.stunnedMs = 2200;
      this.addPop(leftPillar.x, leftPillar.y - 24, 'RUNE 1/2', '#FFE885');
      this.addPop(this.boss.x, this.boss.y - 68, this.config!.pillarLabel, '#8CE673');
      this.triggerGrassRuneEmblem(leftPillar);
      this.spawnSparks(leftPillar.x, leftPillar.y, 12, '#8CE673', '#FFE885');
    } else if (mode === 'multiball') {
      for (const p of this.pillars) {
        p.hits = 0;
        p.lit = true;
        p.flashMs = 260;
      }
      if (!this.extraBalls.some((e) => e.spawnSide === 'left')) this.spawnExtraBall('left');
      if (!this.extraBalls.some((e) => e.spawnSide === 'right')) this.spawnExtraBall('right');
      this.multiballTimerMs = 10_000;
      this.addPop(180, 326, '3X RANGE MULTIBALL!', '#FFE885');
      this.triggerGrassMultiballBloom();
    } else if (mode === 'vortex') {
      this.boss.enraged = false;
      this.boss.stunnedMs = 0;
      this.boss.whirlpoolActiveMs = 4500;
      const wp = this.whirlpools[0];
      this.activeWhirlpoolIndex = 0;
      this.activeWhirlpoolPull = 0.85;
      this.grassCanopy.vortexSurgeMs[0] = 600;
      this.grassCanopy.vortexSurgeMs[1] = 450;
      Matter.Body.setPosition(this.ball, { x: wp.x + 34, y: wp.y - 22 });
      Matter.Body.setVelocity(this.ball, { x: -2.2, y: 3.1 });
      this.addPop(180, 342, this.config!.phase1AttackLabel, '#8CE673');
      this.spawnGrassStream(wp.x, wp.y, this.ball.position.x, this.ball.position.y, '#8CE673', '#FFFFFF', 2.4, 420, 14);
      this.spawnGrassRing(wp.x, wp.y, 14, 54, '#8CE673', 340);
      this.spawnSparks(wp.x, wp.y, 10, '#8CE673', '#FFE885');
    } else if (mode === 'slam') {
      this.boss.enraged = true;
      this.boss.guardActive = false;
      this.boss.stunnedMs = 0;
      this.boss.exposedMs = 3000;
      this.boss.slamAttackTelegraphMs = 0;
      this.boss.slamAttackSlamMs = 380;
      this.boss.shockwaveRadius = 82;
      this.boss.slamX = this.boss.x;
      this.boss.slamY = this.boss.y + 28;
      this.addPop(this.boss.x, this.boss.y - 68, this.config!.phase2AttackLabel, '#FFE885');
      this.triggerGrassOverloadBurst(this.boss.slamX, this.boss.slamY, true);
      this.spawnSparks(this.boss.slamX, this.boss.slamY, 16, '#FFE885', '#8CE673');
    }
  }

  private buildArenaGeometry(): void {
    const WALL = COLLISION_CATEGORY.WALL;
    const addWall = (
      x1: number,
      y1: number,
      x2: number,
      y2: number,
      thickness = 16,
      rest = 0.45,
      label = 'arena-wall',
    ) => {
      const dx = x2 - x1;
      const dy = y2 - y1;
      const len = Math.hypot(dx, dy);
      const body = Matter.Bodies.rectangle((x1 + x2) * 0.5, (y1 + y2) * 0.5, len + 2, thickness, {
        isStatic: true,
        angle: Math.atan2(dy, dx),
        restitution: rest,
        friction: 0.01,
        label,
        collisionFilter: { category: WALL, mask: COLLISION_CATEGORY.BALL },
      });
      Matter.World.add(this.world, body);
    };

    // Upper cavern dome arch spanning (18, 225) -> (180, 108) -> (342, 225)
    const cx = 180;
    const cy = 225;
    const rx = 162;
    const ry = 117;
    const segs = 24;
    for (let i = 0; i <= segs; i++) {
      const theta = Math.PI + (Math.PI * i) / segs;
      this.archPoints.push({ x: cx + Math.cos(theta) * rx, y: cy + Math.sin(theta) * ry });
    }
    for (let i = 0; i < segs; i++) {
      const a = this.archPoints[i];
      const b = this.archPoints[i + 1];
      addWall(a.x, a.y, b.x, b.y, 18, 0.35);
    }

    // Left & right cavern side walls
    addWall(18, 225, 18, 488, 18, 0.4);
    addWall(342, 225, 342, 488, 18, 0.4);

    // Sloped rocky cavern ledges feeding cleanly into the centered 54x12 main-table flippers
    addWall(18, 486, 115, 566, 14, 0.25);
    addWall(342, 486, 245, 566, 14, 0.25);

    // Subtle side wall deflectors above the flippers to keep shots lively
    addWall(18, 392, 42, 428, 10, 0.65, 'arena-deflector:left');
    addWall(342, 392, 318, 428, 10, 0.65, 'arena-deflector:right');
  }

  private buildFlippers(): void {
    const create = (side: 'left' | 'right', pivotX: number, pivotY: number): ArenaFlipper => {
      const length = FLIPPER_CONFIG.length;
      const thickness = FLIPPER_CONFIG.thickness;
      const restAngle =
        side === 'left'
          ? FLIPPER_CONFIG.restAngleDeg * DEG_TO_RAD
          : Math.PI - FLIPPER_CONFIG.restAngleDeg * DEG_TO_RAD;
      const activeAngle =
        side === 'left'
          ? FLIPPER_CONFIG.activeAngleDeg * DEG_TO_RAD
          : Math.PI - FLIPPER_CONFIG.activeAngleDeg * DEG_TO_RAD;

      const offset = length * 0.5 - thickness * 0.5;
      const body = Matter.Bodies.rectangle(
        pivotX + Math.cos(restAngle) * offset,
        pivotY + Math.sin(restAngle) * offset,
        length,
        thickness,
        {
          isStatic: true,
          angle: restAngle,
          chamfer: { radius: thickness * 0.48 },
          restitution: FLIPPER_CONFIG.restitution,
          friction: 0.03,
          label: `arena-flipper:${side}`,
          collisionFilter: { category: COLLISION_CATEGORY.PLAYFIELD, mask: COLLISION_CATEGORY.BALL },
        },
      );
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
        pulseMs: 0,
      };
    };

    this.leftFlipper = create('left', 115, 566);
    this.rightFlipper = create('right', 245, 566);
  }

  private buildCenterDrainPin(): void {
    this.centerPin.radius = this.centerPinBaseRadius + (this.easyMode ? GAME_RULES.EASY_MODE_CENTER_PIN_RADIUS_BONUS : 0);
    this.centerPinBody = Matter.Bodies.circle(
      this.centerPin.x,
      this.centerPin.y,
      this.centerPin.radius,
      {
        isStatic: true,
        restitution: this.easyMode ? 0.96 : 0.92,
        friction: 0.01,
        label: 'arena-center-pin',
        collisionFilter: {
          category: COLLISION_CATEGORY.PLAYFIELD,
          mask: COLLISION_CATEGORY.BALL,
        },
      },
    );
    Matter.World.add(this.world, this.centerPinBody);
  }

  private syncCenterPinBody(): void {
    const desiredRadius =
      this.centerPinBaseRadius + (this.easyMode ? GAME_RULES.EASY_MODE_CENTER_PIN_RADIUS_BONUS : 0);
    const desiredRest = this.easyMode ? 0.96 : 0.92;
    if (
      this.centerPin.radius !== desiredRadius ||
      (this.centerPinBody && this.centerPinBody.restitution !== desiredRest)
    ) {
      if (this.centerPinBody) {
        Matter.World.remove(this.world, this.centerPinBody);
      }
      this.centerPin.radius = desiredRadius;
      this.centerPinBody = Matter.Bodies.circle(this.centerPin.x, this.centerPin.y, desiredRadius, {
        isStatic: true,
        restitution: desiredRest,
        friction: 0.01,
        label: 'arena-center-pin',
        collisionFilter: {
          category: COLLISION_CATEGORY.PLAYFIELD,
          mask: COLLISION_CATEGORY.BALL,
        },
      });
      Matter.World.add(this.world, this.centerPinBody);
    }
  }

  private buildBossAndPillars(): void {
    this.bossBody = Matter.Bodies.circle(this.boss.x, this.boss.y, this.boss.radius, {
      isStatic: true,
      restitution: 0.85,
      friction: 0.01,
      label: 'arena-boss',
      collisionFilter: { category: COLLISION_CATEGORY.PLAYFIELD, mask: COLLISION_CATEGORY.BALL },
    });
    Matter.World.add(this.world, this.bossBody);

    const pillarSpecs: { id: 'left' | 'right'; x: number; y: number }[] = [
      { id: 'left', x: 74, y: 290 },
      { id: 'right', x: 286, y: 290 },
    ];
    for (const sp of pillarSpecs) {
      const body = Matter.Bodies.circle(sp.x, sp.y, 18, {
        isStatic: true,
        restitution: 0.92,
        friction: 0.01,
        label: `arena-pillar:${sp.id}`,
        collisionFilter: { category: COLLISION_CATEGORY.PLAYFIELD, mask: COLLISION_CATEGORY.BALL },
      });
      Matter.World.add(this.world, body);
      this.pillars.push({
        id: sp.id,
        x: sp.x,
        y: sp.y,
        radius: 18,
        body,
        flashMs: 0,
        recoilMs: 0,
        lit: false,
        hits: 0,
      });
    }
  }

  getActiveBalls(): Matter.Body[] {
    const out: Matter.Body[] = [];
    if (this.relaunchTimerMs <= 0) out.push(this.ball);
    for (const eb of this.extraBalls) out.push(eb.body);
    return out;
  }

  private clearExtraBall(): void {
    for (const eb of this.extraBalls) {
      this.lastBossHitByBallMs.delete(eb.body.id);
      this.lastPillarHitByBallMs.delete(eb.body.id);
      this.whirlpoolDwellByBallMs.delete(eb.body.id);
      this.steelFoundry.magSurgeDwellByBallMs.delete(eb.body.id);
      Matter.World.remove(this.world, eb.body);
    }
    this.extraBalls.length = 0;
  }

  private spawnExtraBall(side: 'left' | 'right'): BossArenaExtraBall | null {
    if (this.extraBalls.length >= 2) return null;
    const sx = side === 'left' ? 54 : 296;
    const sy = side === 'left' ? 512 : 502;
    const vx = side === 'left' ? 4.2 : -4.8;
    const vy = side === 'left' ? -11.5 : -12.0;
    const body = Matter.Bodies.circle(sx, sy, BALL_CONFIG.radius, {
      restitution: 0.45,
      friction: 0.008,
      frictionAir: 0.0007,
      density: 0.0025,
      label: 'arena-extra-ball',
      collisionFilter: {
        category: COLLISION_CATEGORY.BALL,
        mask: COLLISION_CATEGORY.WALL | COLLISION_CATEGORY.PLAYFIELD | COLLISION_CATEGORY.BALL,
      },
    });
    Matter.World.add(this.world, body);
    Matter.Body.setVelocity(body, { x: vx, y: vy });
    const entry: BossArenaExtraBall = {
      body,
      roll: createBallRoll(),
      rollPhase: 0,
      rollAngle: 0,
      prevX: sx,
      prevY: sy,
      spawnSide: side,
    };
    this.extraBalls.push(entry);
    if (this.isGrassArena()) {
      this.grassCanopy.ventFlareMs[side === 'left' ? 0 : 1] = 480;
      this.spawnGrassRing(sx, sy, 6, 30, '#8CE673', 300);
      this.spawnSparks(sx, sy, 6, '#8CE673', '#FFE885');
    } else if (this.isSteelArena()) {
      this.steelFoundry.ventFlareMs[side === 'left' ? 0 : 1] = 480;
      this.spawnSteelRing(sx, sy, 6, 32, '#72D9E6', 300);
      this.spawnSparks(sx, sy, 6, '#F0A848', '#72D9E6');
    }
    return entry;
  }

  private spawnExtraBallFromLeftVent(): void {
    if (this.extraBall) return;
    this.spawnExtraBall('left');
  }

  private buildBall(): void {
    this.ball = Matter.Bodies.circle(312, 520, BALL_CONFIG.radius, {
      restitution: 0.45,
      friction: 0.008,
      frictionAir: 0.0007,
      density: 0.0025,
      label: 'arena-ball',
      collisionFilter: {
        category: COLLISION_CATEGORY.BALL,
        mask: COLLISION_CATEGORY.WALL | COLLISION_CATEGORY.PLAYFIELD | COLLISION_CATEGORY.BALL,
      },
    });
    Matter.World.add(this.world, this.ball);
  }

  private spawnBallFromGeyser(): void {
    Matter.Body.setPosition(this.ball, { x: 306, y: 512 });
    Matter.Body.setVelocity(this.ball, { x: -4.2, y: -11.5 });
    Matter.Body.setAngularVelocity(this.ball, 0);
    resetBallRoll(this.ballRoll);
    this.ballRollPhase = 0;
    this.ballRollAngle = 0;
    this.prevBallX = 306;
    this.prevBallY = 512;
    if (this.isFireArena()) {
      this.fireVolcano.ventFlareMs[1] = 480;
      this.spawnFireRing(306, 514, 6, 28, '#FF8C24', 280);
      this.spawnSparks(306, 514, 6, '#FFE066', '#FF5722');
    } else if (this.isWaterArena()) {
      this.waterCavern.geyserFlareMs = 460;
      this.spawnWaterRing(306, 514, 6, 32, '#54ECFF', 320);
      this.spawnAmbientParticles(306, 514, 6, 'burst', 1.1);
      this.spawnSparks(306, 514, 5, '#B5F8FF', '#54ECFF');
    } else if (this.isGrassArena()) {
      this.grassCanopy.ventFlareMs[1] = 480;
      this.spawnGrassRing(306, 514, 6, 32, '#8CE673', 320);
      this.spawnSparks(306, 514, 6, '#8CE673', '#FFE885');
    } else if (this.isSteelArena()) {
      this.steelFoundry.ventFlareMs[1] = 480;
      this.spawnSteelRing(306, 514, 6, 32, '#72D9E6', 320);
      this.spawnSparks(306, 514, 6, '#F0A848', '#72D9E6');
    }
  }

  private registerCollisions(): void {
    Matter.Events.on(this.matterEngine, 'collisionStart', (event) => {
      if (this.phase !== 'ACTIVE') return;
      for (const pair of event.pairs) {
        const a = pair.bodyA;
        const b = pair.bodyB;
        const aIsBall = a.label === 'arena-ball' || a.label === 'arena-extra-ball';
        const bIsBall = b.label === 'arena-ball' || b.label === 'arena-extra-ball';
        if (aIsBall && bIsBall) {
          this.callbacks.onHaptic(8);
          continue;
        }
        const ballBody = aIsBall ? a : bIsBall ? b : null;
        const other = aIsBall ? b : bIsBall ? a : null;
        if (!ballBody || !other) continue;

        if (other.label === 'arena-boss') {
          this.onBossContact(ballBody);
        } else if (other.label.startsWith('arena-pillar:')) {
          const id = other.label.split(':')[1] as 'left' | 'right';
          const pillar = this.pillars.find((p) => p.id === id);
          if (pillar) this.onPillarContact(pillar, ballBody);
        } else if (other.label.startsWith('arena-flipper:')) {
          const side = other.label.split(':')[1] as 'left' | 'right';
          this.onFlipperContact(side === 'left' ? this.leftFlipper : this.rightFlipper, ballBody);
        } else if (other.label === 'arena-center-pin') {
          this.onCenterPinContact(ballBody);
        } else if (this.isElectricArena()) {
          if (other.label.startsWith('arena-deflector:')) {
            const side = other.label.split(':')[1] as 'left' | 'right';
            this.onElectricDeflectorContact(side, ballBody);
          } else if (other.label === 'arena-wall') {
            this.onElectricWallContact(ballBody);
          }
        } else if (this.isFireArena()) {
          if (other.label.startsWith('arena-deflector:')) {
            const side = other.label.split(':')[1] as 'left' | 'right';
            this.onFireDeflectorContact(side, ballBody);
          } else if (other.label === 'arena-wall') {
            this.onFireWallContact(ballBody);
          }
        } else if (this.isWaterArena()) {
          if (other.label.startsWith('arena-deflector:')) {
            const side = other.label.split(':')[1] as 'left' | 'right';
            this.onWaterDeflectorContact(side, ballBody);
          } else if (other.label === 'arena-wall') {
            this.onWaterWallContact(ballBody);
          }
        } else if (this.isGrassArena()) {
          if (other.label.startsWith('arena-deflector:')) {
            const side = other.label.split(':')[1] as 'left' | 'right';
            this.onGrassDeflectorContact(side, ballBody);
          } else if (other.label === 'arena-wall') {
            this.onGrassWallContact(ballBody);
          }
        } else if (this.isSteelArena()) {
          if (other.label.startsWith('arena-deflector:')) {
            const side = other.label.split(':')[1] as 'left' | 'right';
            this.onSteelDeflectorContact(side, ballBody);
          } else if (other.label === 'arena-wall') {
            this.onSteelWallContact(ballBody);
          }
        }
      }
    });
  }

  private onCenterPinContact(ballBody: Matter.Body): void {
    this.centerPin.flashMs = 150;
    const dx = ballBody.position.x - this.centerPin.x;
    const dy = ballBody.position.y - this.centerPin.y;
    const dist = Math.hypot(dx, dy) || 1;
    const nx = dx / dist;
    const ny = dy / dist;

    // Identical main-table upper-half center pin rebound assist
    if (ny < -0.15) {
      const vel = Matter.Body.getVelocity(ballBody);
      const kickBonus = this.centerPinKickBonus;
      const kick = Math.max(
        6.8 + kickBonus,
        Math.min(10.5 + kickBonus, Math.hypot(vel.x, vel.y) * 0.85 + 2.5 + kickBonus),
      );
      Matter.Body.setVelocity(ballBody, {
        x: nx * kick * 0.85,
        y: Math.min(-(5.5 + kickBonus * 0.6), ny * kick),
      });
      if (this.isElectricArena()) {
        this.spawnElectricRing(this.centerPin.x, this.centerPin.y, 5, 28, '#5CE1E6', 220);
        this.spawnElectricArc(
          this.centerPin.x - 10,
          this.centerPin.y - 2,
          this.centerPin.x,
          this.centerPin.y - 14,
          '#5CE1E6',
          '#FFFFFF',
          1.8,
          170,
          6,
        );
        this.spawnElectricArc(
          this.centerPin.x + 10,
          this.centerPin.y - 2,
          this.centerPin.x,
          this.centerPin.y - 14,
          '#FFE066',
          '#FFFFFF',
          1.5,
          170,
          6,
        );
        this.spawnSparks(this.centerPin.x, this.centerPin.y, 6, '#5CE1E6', '#FFE066');
      } else if (this.isFireArena()) {
        this.spawnFireRing(this.centerPin.x, this.centerPin.y, 5, 26, '#FF8C24', 220);
        this.spawnSparks(this.centerPin.x, this.centerPin.y, 6, '#FFE066', '#FF5722');
      } else if (this.isWaterArena()) {
        this.spawnWaterRing(this.centerPin.x, this.centerPin.y, 5, 28, '#54ECFF', 240);
        this.spawnAmbientParticles(this.centerPin.x, this.centerPin.y, 4, 'burst', 0.85);
        this.spawnSparks(this.centerPin.x, this.centerPin.y, 5, '#B5F8FF', '#54ECFF');
      } else if (this.isGrassArena()) {
        this.spawnGrassRing(this.centerPin.x, this.centerPin.y, 5, 28, '#8CE673', 240);
        this.spawnSparks(this.centerPin.x, this.centerPin.y, 6, '#8CE673', '#FFE885');
      } else if (this.isSteelArena()) {
        this.spawnSteelRing(this.centerPin.x, this.centerPin.y, 5, 28, '#72D9E6', 240);
        this.spawnSparks(this.centerPin.x, this.centerPin.y, 6, '#F0A848', '#72D9E6');
      }
      this.callbacks.onCenterPinHit?.();
      this.callbacks.onHaptic(15);
      this.callbacks.onShake(1, 70);
    }
  }

  private onFlipperContact(flipper: ArenaFlipper, ballBody: Matter.Body): void {
    if (this.vineGrab.phase === 'HOLDING' && ballBody.id === this.vineGrab.targetBallId) return;
    const strikeKey = `${flipper.side}:${ballBody.id}`;
    const prevStrike = this.lastFlipperStrikeMs.get(strikeKey) ?? -Infinity;
    if (this.simTimeMs - prevStrike < 95) return;

    const isRising =
      (flipper.side === 'left' && flipper.angularVelocity < -0.02) ||
      (flipper.side === 'right' && flipper.angularVelocity > 0.02);

    if (isRising) {
      const proj = this.projectPointOnFlipper(
        flipper,
        flipper.currentAngle,
        ballBody.position.x,
        ballBody.position.y,
      );
      this.applyFlipperShotVelocity(flipper, ballBody, proj.t, flipper.currentAngle, flipper.angularVelocity);
    } else if (flipper.pressed && Math.abs(flipper.angularVelocity) < 0.02) {
      // Exact main-table cradle / live-catch damping on a stationary held-up flipper
      const up = this.getFlipperUpNormal(flipper.side, flipper.currentAngle);
      const tx = -up.y;
      const ty = up.x;
      const vel = ballBody.velocity;
      const vn = vel.x * up.x + vel.y * up.y;
      const vt = vel.x * tx + vel.y * ty;
      if (vn < 0) {
        const dampedVn = -vn * 0.12;
        const dampedVt = vt * 0.84;
        Matter.Body.setVelocity(ballBody, {
          x: tx * dampedVt + up.x * dampedVn,
          y: ty * dampedVt + up.y * dampedVn,
        });
      }
    }
  }

  private getFlipperUpNormal(side: 'left' | 'right', angle: number): { x: number; y: number } {
    if (side === 'left') {
      return { x: Math.sin(angle), y: -Math.cos(angle) };
    }
    return { x: -Math.sin(angle), y: Math.cos(angle) };
  }

  private projectPointOnFlipper(
    flipper: ArenaFlipper,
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
    flipper: ArenaFlipper,
    ballBody: Matter.Body,
    hitT: number,
    hitAngle: number,
    delta: number,
  ): void {
    this.lastFlipperStrikeMs.set(`${flipper.side}:${ballBody.id}`, this.simTimeMs);
    this.lastFlipperBodyStrikeMs.set(flipper.side, this.simTimeMs);
    flipper.body.collisionFilter.mask = 0;

    const clampedT = Math.max(0, Math.min(1, hitT));
    const swingSpan = flipper.activeAngle - flipper.restAngle || 1;
    const swingFrac = Math.max(0, Math.min(1, (hitAngle - flipper.restAngle) / swingSpan));
    const timingBiasDeg = (swingFrac - 0.5) * 2.4;

    const magDeg = -6 + clampedT * 40 + timingBiasDeg;
    const aimDeg =
      flipper.side === 'left'
        ? Math.max(-8, Math.min(34, magDeg))
        : Math.max(-34, Math.min(8, -magDeg));

    const aimRad = aimDeg * DEG_TO_RAD;
    const leverRatio = Math.max(0.22, clampedT);
    const stageComp = Math.min(1.85, 1 / Math.max(0.5, this.currentSpeedScale));
    const normalizedDelta = Math.abs(delta) / stageComp;
    const speedFactor = Math.max(0.75, Math.min(1.08, normalizedDelta / 0.35));
    const kickMag = (12.1 + leverRatio * 5.0) * speedFactor * this.currentShotScale;

    Matter.Body.setVelocity(ballBody, {
      x: Math.sin(aimRad) * kickMag,
      y: -Math.cos(aimRad) * kickMag,
    });
    if (this.isElectricArena()) {
      this.spawnElectricRing(ballBody.position.x, ballBody.position.y, 4, 18, '#5CE1E6', 150);
      this.spawnSparks(ballBody.position.x, ballBody.position.y, 4, '#5CE1E6', '#FFE066');
    } else if (this.isFireArena()) {
      this.spawnFireRing(ballBody.position.x, ballBody.position.y, 4, 18, '#FF8C24', 150);
      this.spawnSparks(ballBody.position.x, ballBody.position.y, 4, '#FFE066', '#FF5722');
    } else if (this.isWaterArena()) {
      this.spawnWaterRing(ballBody.position.x, ballBody.position.y, 4, 20, '#54ECFF', 180);
      this.spawnAmbientParticles(ballBody.position.x, ballBody.position.y, 3, 'wake', 0.85);
      this.spawnSparks(ballBody.position.x, ballBody.position.y, 3, '#B5F8FF', '#54ECFF');
    } else if (this.isGrassArena()) {
      this.spawnGrassRing(ballBody.position.x, ballBody.position.y, 4, 18, '#8CE673', 160);
      this.spawnSparks(ballBody.position.x, ballBody.position.y, 4, '#8CE673', '#FFE885');
    } else if (this.isSteelArena()) {
      this.spawnSteelRing(ballBody.position.x, ballBody.position.y, 4, 18, '#72D9E6', 160);
      this.spawnSparks(ballBody.position.x, ballBody.position.y, 4, '#F0A848', '#72D9E6');
    }
    this.callbacks.onHaptic(15);
    this.callbacks.onShake(1, 65);
  }

  private guardBallAgainstFlipper(
    flipper: ArenaFlipper,
    ballBody: Matter.Body,
    prevX: number,
    prevY: number,
  ): void {
    const prevStrike = this.lastFlipperStrikeMs.get(`${flipper.side}:${ballBody.id}`) ?? -Infinity;
    if (this.simTimeMs - prevStrike < 55) return;

    const reach = flipper.length - flipper.thickness;
    const minDist = BALL_CONFIG.radius + flipper.thickness * 0.5;
    const bx = ballBody.position.x;
    const by = ballBody.position.y;
    if (Math.hypot(bx - flipper.pivotX, by - flipper.pivotY) > reach + minDist + 14) return;

    const a = flipper.currentAngle;
    const up = this.getFlipperUpNormal(flipper.side, a);
    const prevProj = this.projectPointOnFlipper(flipper, a, prevX, prevY);
    const currProj = this.projectPointOnFlipper(flipper, a, bx, by);

    const prevSigned = (prevX - prevProj.cx) * up.x + (prevY - prevProj.cy) * up.y;
    const currSigned = (bx - currProj.cx) * up.x + (by - currProj.cy) * up.y;
    const currDist = Math.hypot(bx - currProj.cx, by - currProj.cy);

    const crossedTop =
      prevSigned >= -1 && currSigned < minDist && currProj.rawT >= -0.18 && currProj.rawT <= 1.05;
    const deeplyEmbedded =
      currDist < minDist - 0.5 && prevSigned >= -2 && currProj.rawT >= -0.18 && currProj.rawT <= 1.05;
    if (!crossedTop && !deeplyEmbedded) return;

    Matter.Body.setPosition(ballBody, {
      x: currProj.cx + up.x * (minDist + 0.3),
      y: currProj.cy + up.y * (minDist + 0.3),
    });

    const vel = Matter.Body.getVelocity(ballBody);
    const vn = vel.x * up.x + vel.y * up.y;
    if (vn < 0) {
      const isHeldCradle = flipper.pressed && Math.abs(flipper.angularVelocity) < 0.02;
      const isGentleRoll = !flipper.pressed && Math.abs(vn) < 5.5;
      const restitution = isHeldCradle ? 0.12 : isGentleRoll ? 0.22 : FLIPPER_CONFIG.restitution;
      const tx = -up.y;
      const ty = up.x;
      const vt = vel.x * tx + vel.y * ty;
      const nextVt = isHeldCradle ? vt * 0.84 : vt;
      const nextVn = -vn * restitution;
      Matter.Body.setVelocity(ballBody, {
        x: tx * nextVt + up.x * nextVn,
        y: ty * nextVt + up.y * nextVn,
      });
    }
  }

  private onPillarContact(pillar: BossArenaPillar, ballBody: Matter.Body): void {
    const now = this.simTimeMs;
    const lastHit = this.lastPillarHitByBallMs.get(ballBody.id) ?? -Infinity;
    if (now - lastHit < 220) return;
    this.lastPillarHitByBallMs.set(ballBody.id, now);

    pillar.flashMs = 240;
    pillar.recoilMs = 180;

    // Crisp outward bumper deflection from pillar (no homing lock-on loop into the boss)
    const bx = ballBody.position.x - pillar.x;
    const by = ballBody.position.y - pillar.y;
    const bDist = Math.hypot(bx, by) || 1;
    const inwardBiasX = pillar.id === 'left' ? 1.8 : -1.8;
    Matter.Body.setVelocity(ballBody, {
      x: (bx / bDist) * 8.2 + inwardBiasX,
      y: (by / bDist) * 8.2,
    });

    const isFire = this.config?.tableId === 'table2';
    const isElectric = this.isElectricArena();
    const isWater = this.isWaterArena();
    const isGrass = this.isGrassArena();
    const isSteel = this.isSteelArena();
    // Shatter guard & apply brief 2.4s stun with stun-immunity cooldown to prevent stunlock
    const canStun = this.boss.stunnedMs <= 0 && this.stunCooldownMs <= 0;
    const brokeGuard = this.boss.guardActive;
    if (brokeGuard) {
      this.boss.guardActive = false;
    }

    if (isFire) {
      pillar.lit = true;
      this.triggerFirePillarEmblem(pillar);
      if (this.pillars.every((p) => p.lit) && !this.extraBall) {
        for (const p of this.pillars) p.lit = false;
        this.spawnExtraBallFromLeftVent();
        this.multiballTimerMs = 10_000;
        this.addPop(180, 340, 'MAGMA MULTIBALL!', '#FFE066');
        this.spawnSparks(pillar.x, pillar.y, 12, '#FFE066', '#FF6B35');
        this.triggerFireMultiballEruption();
        this.callbacks.onWhirlpoolSpawn();
        this.callbacks.onShake(2.8, 160);
        this.callbacks.onHaptic(26);
        return;
      }
    } else if (isGrass) {
      this.triggerGrassRuneEmblem(pillar);
      pillar.hits = Math.min(2, pillar.hits + 1);
      pillar.lit = pillar.hits >= 2;
      if (this.pillars.every((p) => p.hits >= 2) && this.extraBalls.length < 2) {
        for (const p of this.pillars) {
          p.hits = 0;
          p.lit = false;
        }
        const order: ('left' | 'right')[] = ['left', 'right'];
        for (const side of order) {
          if (this.extraBalls.length >= 2) break;
          if (!this.extraBalls.some((e) => e.spawnSide === side)) {
            this.spawnExtraBall(side);
          }
        }
        this.multiballTimerMs = 10_000;
        this.addPop(180, 326, '3X RANGE MULTIBALL!', '#FFE885');
        this.spawnSparks(pillar.x, pillar.y, 14, '#FFE885', '#8CE673');
        this.triggerGrassMultiballBloom();
        this.callbacks.onWhirlpoolSpawn();
        this.callbacks.onShake(2.8, 170);
        this.callbacks.onHaptic(28);
        return;
      }
      this.addPop(
        pillar.x,
        pillar.y - 24,
        pillar.hits === 1 ? 'RUNE 1/2' : 'RUNE MAX!',
        '#FFE885',
      );
    } else if (isSteel) {
      pillar.hits = Math.min(3, pillar.hits + 1);
      pillar.lit = pillar.hits >= 3;
      if (pillar.hits < 3) {
        this.triggerSteelAnvilEmblem(pillar, false);
        this.addPop(pillar.x, pillar.y - 24, `RELAY ${pillar.hits}/3`, '#F2C94C');
      } else {
        // Hit 3: RELAY TRIP! Stun Sandworm (1800ms) & spawn extra ball capped at 2 balls total
        pillar.hits = 0;
        pillar.lit = false;
        this.triggerSteelAnvilEmblem(pillar, true);
        if (canStun) {
          this.boss.stunnedMs = 1800;
          this.stunCooldownMs = 6500;
        }
        this.addPop(pillar.x, pillar.y - 24, 'RELAY TRIP!', '#FFE4A3');
        if (this.extraBalls.length < 1) {
          const spawnSide: 'left' | 'right' = pillar.id === 'left' ? 'left' : 'right';
          const spawned = this.spawnExtraBall(spawnSide);
          this.multiballTimerMs = 10_000;
          if (spawned) {
            this.addPop(180, 326, '2-BALL BUS MULTIBALL!', '#FFE4A3');
            this.triggerSteelMultiballEruption();
            this.callbacks.onWhirlpoolSpawn();
          }
        }
        this.spawnSparks(pillar.x, pillar.y, 14, '#FFE4A3', '#72D9E6');
        this.callbacks.onPillarShatter(pillar.x, pillar.y);
        this.callbacks.onShake(2.8, 170);
        this.callbacks.onHaptic(28);
        return;
      }
    }

    if (canStun) {
      this.boss.stunnedMs = 2400;
      this.stunCooldownMs = 6500;
      if (this.config && !isSteel) {
        this.addPop(
          this.boss.x,
          this.boss.y - (isElectric ? 68 : isFire ? 68 : isGrass ? 68 : isWater ? 54 : 38),
          this.config.pillarLabel,
          isFire ? '#FFE066' : isGrass ? '#8CE673' : '#7CFFF4',
        );
      }
    } else if (brokeGuard && this.config && !isSteel) {
      this.addPop(
        this.boss.x,
        this.boss.y - (isElectric ? 68 : isFire ? 68 : isGrass ? 68 : isWater ? 54 : 38),
        this.config.pillarLabel,
        isFire ? '#FFE066' : isGrass ? '#8CE673' : '#7CFFF4',
      );
    }
    this.spawnSparks(
      pillar.x,
      pillar.y,
      isElectric || isWater || isGrass || isSteel ? 12 : 10,
      isFire ? '#FFE066' : isElectric ? '#5CE1E6' : isGrass ? '#8CE673' : isWater ? '#7DF3FF' : isSteel ? '#F0A848' : '#7CFFF4',
      isFire ? '#FF6B35' : isElectric ? '#FFE066' : isGrass ? '#FFE885' : isWater ? '#FF6B8A' : isSteel ? '#72D9E6' : '#FF9AA8',
    );
    if (isElectric) {
      this.triggerElectricCoilEmblem(pillar);
    } else if (isWater) {
      this.triggerWaterRubyEmblem(pillar);
    }
    this.callbacks.onPillarShatter(pillar.x, pillar.y);
    this.callbacks.onShake(2.0, 100);
    this.callbacks.onHaptic(16);
  }

  private onBossContact(ballBody: Matter.Body): void {
    if (this.vineGrab.phase === 'HOLDING' && ballBody.id === this.vineGrab.targetBallId) return;
    if (
      this.isSteelArena() &&
      (this.steelFoundry.burrowPhase === 'DIVING' || this.steelFoundry.burrowPhase === 'TUNNELING')
    ) {
      return;
    }
    const now = this.simTimeMs;
    const lastHit = this.lastBossHitByBallMs.get(ballBody.id) ?? -Infinity;
    if (now - lastHit < 260) return;
    this.lastBossHitByBallMs.set(ballBody.id, now);

    const dx = ballBody.position.x - this.boss.x;
    const dy = ballBody.position.y - this.boss.y;
    const dist = Math.hypot(dx, dy) || 1;
    const nx = dx / dist;
    const ny = dy / dist;

    // Bounce ball crisply away from boss
    Matter.Body.setVelocity(ballBody, {
      x: nx * 10.2,
      y: Math.max(4.5, ny * 10.2),
    });

    // Check Phase 1 Guard (blocks straight-on front hits from below when not stunned/exposed)
    const isFrontHit = dy > 10 && Math.abs(dx) < 24;
    if (this.boss.guardActive && this.boss.stunnedMs <= 0 && this.boss.exposedMs <= 0 && isFrontHit) {
      this.addPop(this.boss.x, this.boss.y + 20, 'GUARDED!', '#FFE08A');
      this.spawnSparks(
        ballBody.position.x,
        ballBody.position.y,
        9,
        this.isElectricArena() ? '#5CE1E6' : '#FFF5B8',
        this.isElectricArena() ? '#FFE066' : '#FFBE4F',
      );
      if (this.isElectricArena()) {
        this.electricCircuit.bossOverloadMs = Math.max(this.electricCircuit.bossOverloadMs, 240);
        this.spawnElectricRing(ballBody.position.x, ballBody.position.y, 8, 32, '#5CE1E6', 220);
        this.spawnElectricArc(
          this.boss.x - 24,
          this.boss.y + 18,
          ballBody.position.x,
          ballBody.position.y,
          '#5CE1E6',
          '#FFFFFF',
          2.0,
          200,
          8,
        );
        this.spawnElectricArc(
          this.boss.x + 24,
          this.boss.y + 18,
          ballBody.position.x,
          ballBody.position.y,
          '#FFE066',
          '#FFFFFF',
          1.8,
          200,
          8,
        );
      } else if (this.isFireArena()) {
        this.fireVolcano.bossOverloadMs = Math.max(this.fireVolcano.bossOverloadMs, 240);
        this.spawnFireRing(ballBody.position.x, ballBody.position.y, 8, 32, '#FF9F1C', 220);
        this.spawnSparks(ballBody.position.x, ballBody.position.y, 6, '#FFE066', '#FF4E14');
      } else if (this.isWaterArena()) {
        this.waterCavern.bossOverloadMs = Math.max(this.waterCavern.bossOverloadMs, 240);
        this.spawnWaterRing(ballBody.position.x, ballBody.position.y, 8, 34, '#7DF3FF', 240);
        this.spawnAmbientParticles(ballBody.position.x, ballBody.position.y, 6, 'burst', 0.9);
      } else if (this.isGrassArena()) {
        this.grassCanopy.bossOverloadMs = Math.max(this.grassCanopy.bossOverloadMs, 240);
        this.spawnGrassRing(ballBody.position.x, ballBody.position.y, 8, 34, '#8CE673', 240);
        this.spawnSparks(ballBody.position.x, ballBody.position.y, 6, '#8CE673', '#FFE885');
      } else if (this.isSteelArena()) {
        this.steelFoundry.bossOverloadMs = Math.max(this.steelFoundry.bossOverloadMs, 240);
        this.spawnSteelRing(ballBody.position.x, ballBody.position.y, 8, 34, '#72D9E6', 240);
        this.spawnSparks(ballBody.position.x, ballBody.position.y, 7, '#72D9E6', '#F0A848');
      }
      this.boss.recoilMs = 110;
      this.boss.recoilX = -nx * 2.5;
      this.boss.recoilY = -ny * 2.5;
      this.callbacks.onGuardBlock(ballBody.position.x, ballBody.position.y);
      this.callbacks.onShake(1.4, 70);
      this.callbacks.onHaptic(10);
      return;
    }

    const isCrit = this.boss.exposedMs > 0;
    const baseDmg = this.getStageBaseDamage();
    const dmg = isCrit ? baseDmg * 2 : baseDmg;
    this.boss.recoilMs = isCrit ? 210 : 155;
    this.boss.recoilX = -nx * (isCrit ? 6.5 : 4.2);
    this.boss.recoilY = -ny * (isCrit ? 6.5 : 4.2);
    this.spawnSparks(
      ballBody.position.x,
      ballBody.position.y,
      isCrit ? 16 : 10,
      isCrit ? '#FFE866' : this.isElectricArena() ? '#5CE1E6' : '#6DF8FF',
      isCrit ? (this.isElectricArena() ? '#5CE1E6' : '#FFFFFF') : '#FFE0A3',
    );
    if (this.isElectricArena()) {
      this.electricCircuit.bossOverloadMs = Math.max(
        this.electricCircuit.bossOverloadMs,
        isCrit ? 520 : 360,
      );
      this.spawnElectricRing(
        this.boss.x,
        this.boss.y,
        isCrit ? 14 : 12,
        isCrit ? 68 : 48,
        isCrit ? '#FFE066' : '#5CE1E6',
        isCrit ? 340 : 260,
      );
      if (isCrit) {
        for (let i = 0; i < this.electricCircuit.ceilingProngFlashMs.length; i++) {
          this.electricCircuit.ceilingProngFlashMs[i] = Math.max(
            this.electricCircuit.ceilingProngFlashMs[i],
            450,
          );
        }
        this.electricCircuit.leftCoilMs = Math.max(this.electricCircuit.leftCoilMs, 380);
        this.electricCircuit.rightCoilMs = Math.max(this.electricCircuit.rightCoilMs, 380);
        for (const pil of this.pillars) {
          this.spawnElectricArc(this.boss.x, this.boss.y, pil.x, pil.y, '#FFE066', '#FFFFFF', 2.4, 300, 14);
        }
        for (const prongIdx of [2, 5]) {
          const prong = ELECTRIC_CEILING_PRONGS[prongIdx];
          this.spawnElectricArc(this.boss.x, this.boss.y - 16, prong.x, prong.y + 12, '#5CE1E6', '#FFFFFF', 2.0, 280, 12);
        }
      } else {
        for (let a = 0; a < 3; a++) {
          const ang = Math.atan2(ny, nx) + (a - 1) * 0.9;
          this.spawnElectricArc(
            this.boss.x + Math.cos(ang) * 14,
            this.boss.y + Math.sin(ang) * 14,
            this.boss.x + Math.cos(ang) * 52,
            this.boss.y + Math.sin(ang) * 52,
            a === 1 ? '#FFE066' : '#5CE1E6',
            '#FFFFFF',
            2.0,
            230,
            10,
          );
        }
      }
    } else if (this.isFireArena()) {
      this.fireVolcano.bossOverloadMs = Math.max(
        this.fireVolcano.bossOverloadMs,
        isCrit ? 520 : 320,
      );
      this.spawnFireRing(
        this.boss.x,
        this.boss.y,
        isCrit ? 14 : 10,
        isCrit ? 68 : 44,
        isCrit ? '#FFE066' : '#FF7B24',
        isCrit ? 340 : 240,
      );
      if (isCrit) {
        this.fireVolcano.leftVeinMs = Math.max(this.fireVolcano.leftVeinMs, 480);
        this.fireVolcano.rightVeinMs = Math.max(this.fireVolcano.rightVeinMs, 480);
        this.fireVolcano.leftWaterfallMs = Math.max(this.fireVolcano.leftWaterfallMs, 520);
        this.fireVolcano.rightWaterfallMs = Math.max(this.fireVolcano.rightWaterfallMs, 520);
        for (const pil of this.pillars) {
          this.spawnFireStream(this.boss.x, this.boss.y, pil.x, pil.y, '#FF7B24', '#FFF0A8', 2.6, 320, 14);
        }
      }
    } else if (this.isWaterArena()) {
      const wc = this.waterCavern;
      wc.bossOverloadMs = Math.max(wc.bossOverloadMs, isCrit ? 520 : 320);
      this.spawnWaterRing(
        this.boss.x,
        this.boss.y,
        isCrit ? 14 : 10,
        isCrit ? 70 : 44,
        isCrit ? '#FFE866' : '#54ECFF',
        isCrit ? 360 : 250,
      );
      this.spawnAmbientParticles(this.boss.x, this.boss.y, isCrit ? 14 : 8, 'burst', isCrit ? 1.3 : 1.0);
      if (isCrit) {
        wc.causticFlareMs = Math.max(wc.causticFlareMs, 560);
        wc.leftRubyMs = Math.max(wc.leftRubyMs, 460);
        wc.rightRubyMs = Math.max(wc.rightRubyMs, 460);
        wc.leftCoralMs = Math.max(wc.leftCoralMs, 480);
        wc.rightCoralMs = Math.max(wc.rightCoralMs, 480);
        this.spawnWaterRing(this.boss.x, this.boss.y, 10, 48, '#54ECFF', 280);
        for (const pil of this.pillars) {
          this.spawnWaterStream(pil.x, pil.y, this.boss.x, this.boss.y, '#54ECFF', '#FFFFFF', 2.6, 340, 14);
        }
      }
    } else if (this.isGrassArena()) {
      const gc = this.grassCanopy;
      gc.bossOverloadMs = Math.max(gc.bossOverloadMs, isCrit ? 520 : 320);
      this.spawnGrassRing(
        this.boss.x,
        this.boss.y,
        isCrit ? 14 : 10,
        isCrit ? 70 : 44,
        isCrit ? '#FFE885' : '#8CE673',
        isCrit ? 360 : 250,
      );
      if (isCrit) {
        gc.leftRuneMs = Math.max(gc.leftRuneMs, 460);
        gc.rightRuneMs = Math.max(gc.rightRuneMs, 460);
        gc.leftWallMs = Math.max(gc.leftWallMs, 480);
        gc.rightWallMs = Math.max(gc.rightWallMs, 480);
        for (const pil of this.pillars) {
          this.spawnGrassStream(pil.x, pil.y, this.boss.x, this.boss.y, '#8CE673', '#FFE885', 2.6, 340, 14);
        }
      }
    } else if (this.isSteelArena()) {
      const sf = this.steelFoundry;
      sf.bossOverloadMs = Math.max(sf.bossOverloadMs, isCrit ? 540 : 340);
      this.spawnSteelRing(
        this.boss.x,
        this.boss.y,
        isCrit ? 14 : 10,
        isCrit ? 72 : 46,
        isCrit ? '#FFE4A3' : '#F0A848',
        isCrit ? 360 : 260,
      );
      if (isCrit) {
        sf.leftAnvilMs = Math.max(sf.leftAnvilMs, 460);
        sf.rightAnvilMs = Math.max(sf.rightAnvilMs, 460);
        sf.leftWallMs = Math.max(sf.leftWallMs, 480);
        sf.rightWallMs = Math.max(sf.rightWallMs, 480);
        for (const pil of this.pillars) {
          this.spawnSteelStream(pil.x, pil.y, this.boss.x, this.boss.y, '#F0A848', '#FFE4A3', 2.8, 340, 14);
        }
        this.spawnSparks(this.boss.x, this.boss.y, 12, '#FFE4A3', '#72D9E6');
      } else {
        this.spawnSparks(this.boss.x, this.boss.y, 8, '#F0A848', '#72D9E6');
      }
    }
    this.applyBossDamage(dmg, isCrit);
  }

  private getStageBaseDamage(): number {
    const idx = Math.max(0, Math.min(GAME_RULES.BALL_STAGE_BOSS_DAMAGE.length - 1, this.currentStageIndex));
    return (GAME_RULES.BALL_STAGE_BOSS_DAMAGE[idx] ?? 1) + this.bonusDamage;
  }

  private getBossMoveSpeedScale(): number {
    const idx = Math.max(
      0,
      Math.min(GAME_RULES.BALL_STAGE_BOSS_SPEED_SCALES.length - 1, this.currentStageIndex),
    );
    const base = GAME_RULES.BALL_STAGE_BOSS_SPEED_SCALES[idx] ?? 1.0;
    return this.easyMode ? base * 0.88 : base;
  }

  private getBossTempoScale(): number {
    const idx = Math.max(
      0,
      Math.min(GAME_RULES.BALL_STAGE_BOSS_TEMPO_SCALES.length - 1, this.currentStageIndex),
    );
    const base = GAME_RULES.BALL_STAGE_BOSS_TEMPO_SCALES[idx] ?? 1.0;
    return this.easyMode ? base * 0.90 : base;
  }

  private applyBossDamage(dmg: number, isCrit: boolean): void {
    this.hp = Math.max(0, this.hp - dmg);
    this.boss.flashMs = 220;
    this.addPop(
      this.boss.x,
      this.boss.y - 26,
      isCrit ? `CRIT -${dmg}!` : `-${dmg} HP`,
      isCrit ? '#FFE066' : '#6DF8FF',
    );
    this.callbacks.onBossHit(dmg, isCrit, this.boss.x, this.boss.y);
    this.callbacks.onShake(isCrit ? 3.5 : 2.2, isCrit ? 150 : 100);
    this.callbacks.onHaptic(isCrit ? 28 : 18);

    // Enter Phase 2 Enraged at <= 50% HP!
    if (!this.boss.enraged && this.hp > 0 && this.hp <= Math.floor(this.maxHp / 2)) {
      this.boss.enraged = true;
      this.boss.guardActive = false;
      this.boss.slamAttackCooldownMs = Math.round(1100 / this.getBossTempoScale());
      this.addPop(180, 150, 'ENRAGED!', '#FF6B4A');
      if (this.isElectricArena()) {
        this.triggerElectricOverloadBurst(this.boss.x, this.boss.y, false);
      } else if (this.isFireArena()) {
        this.triggerFireVolcanoEruption(this.boss.x, this.boss.y, false);
      } else if (this.isWaterArena()) {
        this.triggerWaterSlamSurge(this.boss.x, this.boss.y, false);
      } else if (this.isGrassArena()) {
        this.triggerGrassOverloadBurst(this.boss.x, this.boss.y, false);
      } else if (this.isSteelArena()) {
        this.triggerSteelOverloadBurst(this.boss.x, this.boss.y, false);
      }
      this.callbacks.onShake(3.2, 180);
      this.callbacks.onEnraged?.();
    }

    // Reactive post-hit diagonal dodge-scuttle across the cavern
    const b = this.boss;
    if (
      this.hp > 0 &&
      b.stunnedMs <= 0 &&
      b.slamAttackTelegraphMs <= 0 &&
      b.slamAttackSlamMs <= 0
    ) {
      const goRight = b.x < 180;
      let targetX = (goRight ? 202 : 114) + Math.random() * 44;
      let targetY = 174 + Math.random() * 80;
      if (Math.hypot(targetX - b.x, targetY - b.y) < 65) {
        targetX = goRight ? 246 : 114;
        targetY = b.y > 214 ? 176 : 250;
      }
      b.dodgeDurationMs = Math.round((b.enraged ? 480 : 640) / this.getBossMoveSpeedScale());
      b.dodgeTimerMs = b.dodgeDurationMs;
      b.dodgeStartX = b.x;
      b.dodgeStartY = b.y;
      b.dodgeTargetX = targetX;
      b.dodgeTargetY = targetY;
    }

    if (this.hp <= 0) {
      this.finishArena(true);
    }
  }

  private clampBossPosition(): void {
    const b = this.boss;
    b.x = Math.max(96, Math.min(264, b.x));
    b.y = Math.max(166, Math.min(282, b.y));

    // Stay safely inside the upper cavern dome arch
    if (b.y < 225) {
      const ex = (b.x - 180) / 116;
      const ey = (b.y - 225) / 72;
      const eMagSq = ex * ex + ey * ey;
      if (eMagSq > 1) {
        const s = 1 / Math.sqrt(eMagSq);
        b.x = 180 + ex * s * 116;
        b.y = 225 + ey * s * 72;
      }
    }

    // Maintain clear ball corridor around the twin coral stalagmite pillars
    for (const pil of this.pillars) {
      const dx = b.x - pil.x;
      const dy = b.y - pil.y;
      const dist = Math.hypot(dx, dy) || 1;
      const minClear = b.radius + pil.radius + 20;
      if (dist < minClear) {
        b.x = pil.x + (dx / dist) * minClear;
        b.y = pil.y + (dy / dist) * minClear;
      }
    }
  }

  private updateBossAI(fixedDtMs: number): void {
    const b = this.boss;
    const dtSec = fixedDtMs / 1000;
    const moveScale = this.getBossMoveSpeedScale();
    const tempoScale = this.getBossTempoScale();

    if (b.flashMs > 0) b.flashMs = Math.max(0, b.flashMs - fixedDtMs);
    if (b.recoilMs > 0) b.recoilMs = Math.max(0, b.recoilMs - fixedDtMs);
    if (b.stunnedMs > 0) b.stunnedMs = Math.max(0, b.stunnedMs - fixedDtMs);
    if (this.stunCooldownMs > 0) this.stunCooldownMs = Math.max(0, this.stunCooldownMs - fixedDtMs);
    if (b.exposedMs > 0) b.exposedMs = Math.max(0, b.exposedMs - fixedDtMs);

    for (const p of this.pillars) {
      if (p.flashMs > 0) p.flashMs = Math.max(0, p.flashMs - fixedDtMs);
      if (p.recoilMs > 0) p.recoilMs = Math.max(0, p.recoilMs - fixedDtMs);
    }

    // Dynamic 2D Multi-Pattern Patrol / Lunge / Reactive Scuttle
    if (b.stunnedMs > 0) {
      // Hold stunned base position with mild shiver
      b.x += Math.sin(this.simTimeMs * 0.04) * 1.5 * dtSec * 8;
      b.lungeOffsetY *= 0.88;
    } else if (b.slamAttackTelegraphMs > 0) {
      // Rear up briefly (-10px) then lunge forward/downward (+26px) toward slam
      const prog = Math.max(0, Math.min(1, 1 - b.slamAttackTelegraphMs / 850));
      const targetLunge =
        prog < 0.45 ? -10 * (prog / 0.45) : -10 + 36 * ((prog - 0.45) / 0.55);
      const deltaLunge = targetLunge - b.lungeOffsetY;
      b.lungeOffsetY = targetLunge;
      b.y += deltaLunge;
    } else if (b.slamAttackSlamMs > 0) {
      // Ease lunge offset smoothly back toward zero after impact
      const prevLunge = b.lungeOffsetY;
      b.lungeOffsetY *= 0.86;
      b.y += b.lungeOffsetY - prevLunge;
    } else if (b.dodgeTimerMs > 0) {
      b.dodgeTimerMs = Math.max(0, b.dodgeTimerMs - fixedDtMs);
      const u = 1 - b.dodgeTimerMs / Math.max(1, b.dodgeDurationMs);
      const eased = 1 - Math.pow(1 - u, 3);
      const destX = b.dodgeStartX + (b.dodgeTargetX - b.dodgeStartX) * eased;
      const destY = b.dodgeStartY + (b.dodgeTargetY - b.dodgeStartY) * eased;
      b.dir = destX >= b.x ? 1 : -1;
      if (this.isSteelArena()) {
        const sf = this.steelFoundry;
        sf.table5BossFacingDir = b.dodgeTargetX >= b.dodgeStartX ? 1 : -1;
        if (b.dodgeTimerMs === 0) {
          sf.table5BossPosture = 'gliding';
          sf.table5BossMoveMode = 'glide';
          sf.table5BossModeTimerMs = 0;
        }
      }
      b.x = destX;
      b.y = destY;
      b.lungeOffsetY = 0;
    } else if (this.isSteelArena()) {
      // Sandworm Armored Burrow / Sub-Floor Ambush state machine + tightened hover/glide cadence
      const sf = this.steelFoundry;
      b.lungeOffsetY = 0;
      b.movePhase += dtSec * (b.enraged ? 2.4 : 1.7) * moveScale;

      if (sf.burrowPhase === 'DIVING') {
        sf.burrowTimerMs = Math.max(0, sf.burrowTimerMs - fixedDtMs);
        this.bossBody.collisionFilter.mask = 0;
        if (sf.burrowTimerMs <= 0) {
          sf.burrowPhase = 'TUNNELING';
          sf.burrowTimerMs = b.enraged ? 600 : 750;
        }
      } else if (sf.burrowPhase === 'TUNNELING') {
        const dur = b.enraged ? 600 : 750;
        sf.burrowTimerMs = Math.max(0, sf.burrowTimerMs - fixedDtMs);
        const u = Math.max(0, Math.min(1, 1 - sf.burrowTimerMs / dur));
        b.x = sf.burrowStartX + (sf.burrowTargetX - sf.burrowStartX) * u;
        b.y = sf.burrowStartY + (sf.burrowTargetY - sf.burrowStartY) * u;
        b.dir = sf.burrowTargetX >= sf.burrowStartX ? 1 : -1;
        this.bossBody.collisionFilter.mask = 0;
        const lastCrumb = sf.burrowTrail[sf.burrowTrail.length - 1];
        if (!lastCrumb || Math.hypot(b.x - lastCrumb.x, b.y - lastCrumb.y) >= 8) {
          sf.burrowTrail.push({ x: b.x, y: b.y });
          if (sf.burrowTrail.length > 16) sf.burrowTrail.shift();
        }
        if (sf.burrowTimerMs <= 0) {
          sf.burrowPhase = 'EMERGING';
          sf.burrowTimerMs = 320;
          b.x = sf.burrowTargetX;
          b.y = sf.burrowTargetY;
          this.bossBody.collisionFilter.mask = COLLISION_CATEGORY.BALL;
          this.addPop(b.x, b.y - 46, 'BREACH ERUPTION!', '#F2C94C');
          this.triggerSteelOverloadBurst(b.x, b.y, false);
          this.callbacks.onPowerSlamSlam();
          this.callbacks.onShake(3.6, 170);
          this.callbacks.onHaptic(26);
          for (const bBody of this.getActiveBalls()) {
            const dx = bBody.position.x - b.x;
            const dy = bBody.position.y - b.y;
            const dist = Math.hypot(dx, dy) || 1;
            if (dist < 135) {
              Matter.Body.setVelocity(bBody, {
                x: (dx / dist) * 7.2,
                y: Math.max(5.2, (dy / dist) * 7.8),
              });
            }
          }
        }
      } else if (sf.burrowPhase === 'EMERGING') {
        sf.burrowTimerMs = Math.max(0, sf.burrowTimerMs - fixedDtMs);
        this.bossBody.collisionFilter.mask = COLLISION_CATEGORY.BALL;
        if (sf.burrowTimerMs <= 0) {
          sf.burrowPhase = 'SURFACE';
          sf.burrowCooldownMs = Math.round((b.enraged ? 5800 : 7800) / tempoScale);
          sf.burrowTrail.length = 0;
        }
      } else {
        this.bossBody.collisionFilter.mask = COLLISION_CATEGORY.BALL;
        if (
          b.stunnedMs <= 0 &&
          b.slamAttackTelegraphMs <= 0 &&
          b.slamAttackSlamMs <= 0 &&
          b.exposedMs <= 0
        ) {
          sf.burrowCooldownMs -= fixedDtMs;
          if (sf.burrowCooldownMs <= 0) {
            sf.burrowPhase = 'DIVING';
            sf.burrowTimerMs = 380;
            sf.burrowStartX = b.x;
            sf.burrowStartY = b.y;
            sf.burrowTargetX = b.x < 180 ? 248 : 112;
            sf.burrowTargetY = 184 + Math.random() * 58;
            sf.burrowTrail = [{ x: b.x, y: b.y }];
            this.bossBody.collisionFilter.mask = 0;
            this.addPop(b.x, b.y - 46, 'SUB-FLOOR DIVE!', '#F2C94C');
            this.spawnSteelRing(b.x, b.y, 12, 54, '#F2C94C', 320);
          }
        }

        if (sf.burrowPhase === 'SURFACE') {
          if (sf.table5BossMoveMode === 'hover') {
            sf.table5BossPosture = 'coiled';
            b.y += (204 - b.y) * Math.min(1, dtSec * 3.2);
            sf.table5BossModeTimerMs = Math.max(0, sf.table5BossModeTimerMs - fixedDtMs);
            if (sf.table5BossModeTimerMs <= 0) {
              sf.table5BossMoveMode = 'glide';
              sf.table5BossPosture = 'gliding';
              sf.table5BossFacingDir = b.x >= 180 ? -1 : 1;
              b.dir = sf.table5BossFacingDir;
            }
          } else if (sf.table5BossMoveMode === 'turn') {
            sf.table5BossPosture = 'gliding';
            b.x += sf.table5BossFacingDir * 14 * dtSec;
            sf.table5BossModeTimerMs = Math.max(0, sf.table5BossModeTimerMs - fixedDtMs);
            if (sf.table5BossModeTimerMs <= 0) {
              sf.table5BossFacingDir = sf.table5BossFacingDir === -1 ? 1 : -1;
              b.dir = sf.table5BossFacingDir;
              sf.table5BossSweepCount += 1;
              if (sf.table5BossSweepCount >= 2) {
                sf.table5BossSweepCount = 0;
                sf.table5BossMoveMode = 'hover';
                sf.table5BossPosture = 'coiled';
                sf.table5BossModeTimerMs = Math.round((b.enraged ? 480 : 700) / tempoScale);
              } else {
                sf.table5BossMoveMode = 'glide';
                sf.table5BossPosture = 'gliding';
              }
            }
          } else {
            sf.table5BossPosture = 'gliding';
            const glideSpeed = (b.enraged ? 158 : 114) * moveScale;
            b.dir = sf.table5BossFacingDir;
            b.x += sf.table5BossFacingDir * glideSpeed * dtSec;
            const targetY = 204 + Math.sin(b.movePhase) * (b.enraged ? 26 : 18);
            b.y += (targetY - b.y) * Math.min(1, dtSec * 4.5);

            const LEFT_RAIL_BOUND = 108;
            const RIGHT_RAIL_BOUND = 252;
            if (
              (sf.table5BossFacingDir === -1 && b.x <= LEFT_RAIL_BOUND) ||
              (sf.table5BossFacingDir === 1 && b.x >= RIGHT_RAIL_BOUND)
            ) {
              b.x = sf.table5BossFacingDir === -1 ? LEFT_RAIL_BOUND : RIGHT_RAIL_BOUND;
              sf.table5BossMoveMode = 'turn';
              sf.table5BossModeTimerMs = 110;
            }
          }
        }
      }
    } else {
      b.lungeOffsetY = 0;
      b.movePhase += dtSec * (b.enraged ? 1.55 : 1.05) * moveScale;
      b.patternTimerMs += fixedDtMs;
      const switchMs = Math.round((b.enraged ? 4800 : 6200) / tempoScale);
      if (b.patternTimerMs >= switchMs) {
        b.patternTimerMs = 0;
        b.pattern = b.pattern === 'figure8' ? 'arcSweep' : 'figure8';
      }

      const ph = b.movePhase;
      let tx: number;
      let ty: number;
      if (b.pattern === 'figure8') {
        tx = 180 + Math.sin(ph) * (b.enraged ? 82 : 72);
        ty = 212 + Math.sin(ph * 2) * (b.enraged ? 44 : 34);
      } else {
        const sx = Math.sin(ph * 0.85);
        tx = 180 + sx * (b.enraged ? 84 : 74);
        ty = 252 - sx * sx * 76 + Math.cos(ph * 1.7) * 10;
      }

      const dx = tx - b.x;
      const dy = ty - b.y;
      const dist = Math.hypot(dx, dy);
      const maxStep = (b.enraged ? 145 : 98) * moveScale * dtSec;
      if (dist > 0.01) {
        const step = Math.min(dist, maxStep);
        b.dir = dx >= 0 ? 1 : -1;
        b.x += (dx / dist) * step;
        b.y += (dy / dist) * step;
      }
    }

    this.clampBossPosition();
    Matter.Body.setPosition(this.bossBody, { x: b.x, y: b.y });

    // Underwater Boss1Core scuttle silt & micro-bubble puffs (Water arena only)
    if (this.isWaterArena()) {
      const moveDist = Math.hypot(b.x - this.prevBossX, b.y - this.prevBossY);
      const moveSpeed = dtSec > 0 ? moveDist / dtSec : 0;
      this.waterBossMoveBubbleCooldownMs -= fixedDtMs;
      if (this.waterBossMoveBubbleCooldownMs <= 0 && (moveSpeed > 45 || b.dodgeTimerMs > 0) && b.stunnedMs <= 0) {
        const footSide = Math.random() < 0.5 ? -1 : 1;
        for (let i = 0; i < 2; i++) {
          this.spawnAmbientParticle(
            b.x + footSide * (12 + Math.random() * 14),
            b.y + 18 + Math.random() * 6,
            -footSide * (0.4 + Math.random() * 0.6),
            -0.18 + (Math.random() - 0.5) * 0.35,
            2.4 + Math.random() * 2.2,
            460 + Math.random() * 260,
            'silt',
          );
        }
        this.spawnAmbientParticle(
          b.x + (Math.random() - 0.5) * 28,
          b.y + 12 + Math.random() * 8,
          (Math.random() - 0.5) * 0.4,
          -0.65 - Math.random() * 0.55,
          1.4 + Math.random() * 1.4,
          560 + Math.random() * 320,
          'burst',
        );
        this.waterBossMoveBubbleCooldownMs = b.dodgeTimerMs > 0 ? 85 : 130;
      }
      this.prevBossX = b.x;
      this.prevBossY = b.y;
    }

    const isFire = this.config?.tableId === 'table2';
    if (isFire) {
      if (b.stunnedMs <= 0) {
        b.guardCycleMs += fixedDtMs;
        if (b.guardCycleMs >= Math.round(3200 / tempoScale)) {
          b.guardCycleMs = 0;
          b.guardActive = !b.guardActive;
        }
      }
      this.fireballCooldownMs -= fixedDtMs;
      if (this.fireballCooldownMs <= 0 && b.stunnedMs <= 0 && b.slamAttackTelegraphMs <= 0) {
        const count = b.enraged ? 2 : 1;
        for (let k = 0; k < count; k++) {
          const cannonIdx: 0 | 1 = count === 2 ? (k as 0 | 1) : this.fireCannonToggle;
          if (count === 1) {
            this.fireCannonToggle = this.fireCannonToggle === 0 ? 1 : 0;
          }
          const side = cannonIdx === 0 ? -1 : 1;
          const muzzleX = b.x + side * 26;
          const muzzleY = b.y + 8;
          const targetX = count === 2 ? (k === 0 ? 112 : 248) : 100 + Math.random() * 160;
          const dx = targetX - muzzleX;
          const dy = 480 - muzzleY;
          const d = Math.hypot(dx, dy) || 1;
          const speed = (b.enraged ? 168 : 148) * Math.min(1.28, 1 + (moveScale - 1) * 0.62);
          this.fireVolcano.cannonRecoilMs[cannonIdx] = 240;
          this.fireVolcano.cannonMuzzleFlashMs[cannonIdx] = 280;
          this.spawnFireRing(muzzleX, muzzleY, 5, 24, '#FFE066', 240);
          this.spawnSparks(muzzleX, muzzleY, 6, '#FFE066', '#FF5722');
          this.fireballs.push({
            x: muzzleX,
            y: muzzleY,
            vx: (dx / d) * speed,
            vy: (dy / d) * speed,
            radius: 10,
            deflected: false,
            lifeMs: 4200,
            trail: [],
          });
        }
        this.fireballCooldownMs = Math.round((b.enraged ? 3400 : 3800) / tempoScale);
        this.addPop(b.x, b.y + 38, 'FIREBALL!', '#FF9F1C');
        this.callbacks.onWhirlpoolSpawn();
      }
    }

    // Phase 1: Guard cycling + Whirlpool Currents (non-Fire/non-Steel) or Magnetic Polarity Surge (Steel)
    if (!b.enraged) {
      if (!isFire) {
        if (b.stunnedMs <= 0) {
          b.guardCycleMs += fixedDtMs;
          if (b.guardCycleMs >= Math.round(3200 / tempoScale)) {
            b.guardCycleMs = 0;
            b.guardActive = !b.guardActive;
          }
        }

        if (this.isSteelArena()) {
          const sf = this.steelFoundry;
          if (sf.magSurgeActiveMs > 0) {
            sf.magSurgeActiveMs = Math.max(0, sf.magSurgeActiveMs - fixedDtMs);
            if (sf.magSurgeActiveMs === 0) {
              sf.magSurgeSide = 0;
            }
          } else {
            sf.magSurgeCooldownMs -= fixedDtMs;
            if (sf.magSurgeCooldownMs <= 0) {
              this.steelLastMagSurgeSide = this.steelLastMagSurgeSide === -1 ? 1 : -1;
              sf.magSurgeSide = this.steelLastMagSurgeSide;
              sf.magSurgeActiveMs = 1700;
              sf.magSurgeCooldownMs = Math.round(4800 / tempoScale);
              if (sf.magSurgeSide === -1) {
                sf.leftWallMs = Math.max(sf.leftWallMs, 1700);
                sf.studFlashMs[0] = Math.max(sf.studFlashMs[0], 500);
                sf.studFlashMs[1] = Math.max(sf.studFlashMs[1], 500);
              } else {
                sf.rightWallMs = Math.max(sf.rightWallMs, 1700);
                sf.studFlashMs[2] = Math.max(sf.studFlashMs[2], 500);
                sf.studFlashMs[3] = Math.max(sf.studFlashMs[3], 500);
              }
              const coilX = sf.magSurgeSide === -1 ? 26 : 334;
              this.spawnSteelRing(coilX, 352, 10, 56, '#72D9E6', 380);
              this.spawnSparks(coilX, 352, 8, '#72D9E6', '#E6FAFF');
              if (this.config) this.addPop(180, 342, this.config.phase1AttackLabel, '#72D9E6');
              this.callbacks.onWhirlpoolSpawn();
            }
          }
        } else if (b.whirlpoolActiveMs > 0) {
          b.whirlpoolActiveMs = Math.max(0, b.whirlpoolActiveMs - fixedDtMs);
        } else {
          b.whirlpoolCooldownMs -= fixedDtMs;
          if (b.whirlpoolCooldownMs <= 0) {
            b.whirlpoolActiveMs = 4500;
            b.whirlpoolCooldownMs = Math.round(6200 / tempoScale);
            if (this.config) this.addPop(180, 350, this.config.phase1AttackLabel, '#6DF8FF');
            this.callbacks.onWhirlpoolSpawn();
          }
        }
      }
    } else {
      // Phase 2 Enraged: Telegraphed PowerSlam/Fire Punch/Heavy Slam Shockwave -> 3s 2X Crown/Jaw Exposure!
      if (b.whirlpoolActiveMs > 0) {
        b.whirlpoolActiveMs = Math.max(0, b.whirlpoolActiveMs - fixedDtMs);
      }
      if (this.isSteelArena()) {
        // Phase 2 Enraged Dual-Polarity Overload: keep surges cycling with mid-surge polarity flip!
        const sf = this.steelFoundry;
        if (sf.magSurgeActiveMs > 0) {
          sf.magSurgeActiveMs = Math.max(0, sf.magSurgeActiveMs - fixedDtMs);
          if (sf.magSurgeActiveMs > 0 && sf.magSurgeActiveMs <= 1200 && !sf.magSurgeFlipped) {
            sf.magSurgeSide = sf.magSurgeSide === -1 ? 1 : -1;
            sf.magSurgeFlipped = true;
            if (sf.magSurgeSide === -1) {
              sf.leftWallMs = Math.max(sf.leftWallMs, 1200);
              sf.studFlashMs[0] = Math.max(sf.studFlashMs[0], 500);
              sf.studFlashMs[1] = Math.max(sf.studFlashMs[1], 500);
            } else {
              sf.rightWallMs = Math.max(sf.rightWallMs, 1200);
              sf.studFlashMs[2] = Math.max(sf.studFlashMs[2], 500);
              sf.studFlashMs[3] = Math.max(sf.studFlashMs[3], 500);
            }
            const flipCoilX = sf.magSurgeSide === -1 ? 26 : 334;
            this.spawnSteelRing(flipCoilX, 352, 10, 62, '#F2C94C', 400);
            this.spawnSparks(flipCoilX, 352, 10, '#F2C94C', '#72D9E6');
            this.addPop(180, 342, 'POLARITY FLIP!', '#F2C94C');
            this.callbacks.onWhirlpoolSpawn();
          } else if (sf.magSurgeActiveMs === 0) {
            sf.magSurgeSide = 0;
            sf.magSurgeFlipped = false;
          }
        } else {
          sf.magSurgeCooldownMs -= fixedDtMs;
          if (sf.magSurgeCooldownMs <= 0) {
            this.steelLastMagSurgeSide = this.steelLastMagSurgeSide === -1 ? 1 : -1;
            sf.magSurgeSide = this.steelLastMagSurgeSide;
            sf.magSurgeActiveMs = 2400;
            sf.magSurgeFlipped = false;
            sf.magSurgeCooldownMs = Math.round(4200 / tempoScale);
            if (sf.magSurgeSide === -1) {
              sf.leftWallMs = Math.max(sf.leftWallMs, 1200);
              sf.studFlashMs[0] = Math.max(sf.studFlashMs[0], 500);
              sf.studFlashMs[1] = Math.max(sf.studFlashMs[1], 500);
            } else {
              sf.rightWallMs = Math.max(sf.rightWallMs, 1200);
              sf.studFlashMs[2] = Math.max(sf.studFlashMs[2], 500);
              sf.studFlashMs[3] = Math.max(sf.studFlashMs[3], 500);
            }
            const coilX = sf.magSurgeSide === -1 ? 26 : 334;
            this.spawnSteelRing(coilX, 352, 10, 56, '#72D9E6', 380);
            this.spawnSparks(coilX, 352, 8, '#72D9E6', '#F2C94C');
            if (this.config) this.addPop(180, 342, this.config.phase1AttackLabel, '#72D9E6');
            this.callbacks.onWhirlpoolSpawn();
          }
        }
      }
      if (b.slamAttackSlamMs > 0) {
        b.slamAttackSlamMs = Math.max(0, b.slamAttackSlamMs - fixedDtMs);
        const frac = 1 - b.slamAttackSlamMs / 480;
        b.shockwaveRadius = frac * 170;
      } else if (b.slamAttackTelegraphMs > 0) {
        b.slamAttackTelegraphMs = Math.max(0, b.slamAttackTelegraphMs - fixedDtMs);
        b.slamX = b.x;
        b.slamY = b.y + 28;
        if (b.slamAttackTelegraphMs === 0) {
          // SLAM!
          b.slamAttackSlamMs = 480;
          b.shockwaveRadius = 12;
          b.slamX = b.x;
          b.slamY = b.y + 28;
          b.exposedMs = this.isSteelArena() ? 1800 : 3000;
          if (this.config) {
            this.addPop(
              b.x,
              b.y - (this.isElectricArena() ? 68 : this.isFireArena() ? 68 : this.isWaterArena() ? 54 : this.isSteelArena() ? 56 : 34),
              this.config.phase2AttackLabel,
              this.isWaterArena() ? '#7DF3FF' : this.isSteelArena() ? '#F0A848' : '#FFB84D',
            );
          }
          if (this.isElectricArena()) {
            this.triggerElectricOverloadBurst(b.slamX, b.slamY, true);
          } else if (this.isFireArena()) {
            this.fireVolcano.cannonRecoilMs[0] = 320;
            this.fireVolcano.cannonRecoilMs[1] = 320;
            this.fireVolcano.cannonMuzzleFlashMs[0] = 360;
            this.fireVolcano.cannonMuzzleFlashMs[1] = 360;
            this.triggerFireVolcanoEruption(b.slamX, b.slamY, true);
          } else if (this.isWaterArena()) {
            this.triggerWaterSlamSurge(b.slamX, b.slamY, true);
          } else if (this.isGrassArena()) {
            this.triggerGrassOverloadBurst(b.slamX, b.slamY, true);
          } else if (this.isSteelArena()) {
            this.triggerSteelOverloadBurst(b.slamX, b.slamY, true);
          }
          this.callbacks.onPowerSlamSlam();
          this.callbacks.onShake(4.2, 200);
          this.callbacks.onHaptic(32);

          // Knock nearby active balls back toward flippers if within shockwave zone
          for (const bBody of this.getActiveBalls()) {
            const dx = bBody.position.x - b.slamX;
            const dy = bBody.position.y - b.slamY;
            const dist = Math.hypot(dx, dy) || 1;
            if (dist < 175) {
              Matter.Body.setVelocity(bBody, {
                x: (dx / dist) * 6.5,
                y: Math.max(5.5, (dy / dist) * 8.5),
              });
            }
          }
        }
      } else {
        b.slamAttackCooldownMs -= fixedDtMs;
        if (b.slamAttackCooldownMs <= 0 && b.stunnedMs <= 0) {
          b.slamAttackTelegraphMs = 850;
          b.slamAttackCooldownMs = Math.round(5400 / tempoScale);
          b.lungeOffsetY = 0;
          b.slamX = b.x;
          b.slamY = b.y + 28;
          this.callbacks.onPowerSlamTelegraph();
        }
      }
    }

    if (this.isGrassArena()) {
      this.updateVineGrab(fixedDtMs);
    }
  }

  private updateFireballs(fixedDtMs: number): void {
    if (this.fireballs.length === 0) return;
    const dtSec = fixedDtMs / 1000;
    const activeBalls = this.getActiveBalls();

    for (let i = this.fireballs.length - 1; i >= 0; i--) {
      const fb = this.fireballs[i];
      fb.lifeMs -= fixedDtMs;
      fb.trail.push({ x: fb.x, y: fb.y });
      if (fb.trail.length > 7) fb.trail.shift();

      if (fb.deflected) {
        const dx = this.boss.x - fb.x;
        const dy = this.boss.y - fb.y;
        const dist = Math.hypot(dx, dy) || 1;
        fb.vx = (dx / dist) * 460;
        fb.vy = (dy / dist) * 460;
        fb.x += fb.vx * dtSec;
        fb.y += fb.vy * dtSec;

        if (dist <= this.boss.radius + fb.radius) {
          const ndx = fb.vx / 460;
          const ndy = fb.vy / 460;
          this.fireballs.splice(i, 1);
          this.boss.guardActive = false;
          this.boss.stunnedMs = Math.max(this.boss.stunnedMs, 1800);
          this.boss.recoilMs = 210;
          this.boss.recoilX = ndx * 6.5;
          this.boss.recoilY = ndy * 6.5;
          this.spawnSparks(fb.x, fb.y, 16, '#FFE866', '#FF6B35');
          if (this.isFireArena()) {
            this.triggerFireVolcanoEruption(this.boss.x, this.boss.y, false);
          }
          this.addPop(this.boss.x, this.boss.y - 68, 'FIREBALL CRIT!', '#FFE066');
          this.applyBossDamage(this.getStageBaseDamage() * 2, true);
          if (this.phase !== 'ACTIVE') return;
        } else if (fb.lifeMs <= 0) {
          this.fireballs.splice(i, 1);
        }
      } else {
        fb.x += fb.vx * dtSec;
        fb.y += fb.vy * dtSec;

        let deflectedByBall = false;
        for (const bBody of activeBalls) {
          const dx = bBody.position.x - fb.x;
          const dy = bBody.position.y - fb.y;
          const dist = Math.hypot(dx, dy);
          if (dist <= fb.radius + BALL_CONFIG.radius + 4) {
            fb.deflected = true;
            fb.lifeMs = 2200;
            const btx = this.boss.x - fb.x;
            const bty = this.boss.y - fb.y;
            const bDist = Math.hypot(btx, bty) || 1;
            fb.vx = (btx / bDist) * 460;
            fb.vy = (bty / bDist) * 460;

            const nx = dist > 0.01 ? dx / dist : 0;
            const ny = dist > 0.01 ? dy / dist : 1;
            const curSpd = Math.hypot(bBody.velocity.x, bBody.velocity.y);
            const kick = Math.max(8.2, Math.min(12.0, curSpd * 0.92 + 2.0));
            Matter.Body.setVelocity(bBody, { x: nx * kick, y: ny * kick });

            this.addPop(fb.x, fb.y - 16, 'DEFLECT!', '#FFE066');
            this.spawnSparks(fb.x, fb.y, 10, '#FFE866', '#FFFFFF');
            if (this.isFireArena()) {
              this.spawnFireRing(fb.x, fb.y, 8, 34, '#FFE066', 260);
              this.fireVolcano.bossOverloadMs = Math.max(this.fireVolcano.bossOverloadMs, 260);
            }
            this.callbacks.onPillarShatter(fb.x, fb.y);
            this.callbacks.onShake(2.0, 95);
            this.callbacks.onHaptic(16);
            deflectedByBall = true;
            break;
          }
        }
        if (deflectedByBall) continue;

        if (fb.y > 525 || fb.x < 16 || fb.x > 344 || fb.lifeMs <= 0) {
          this.spawnSparks(fb.x, fb.y, 5, '#FF8C3B', '#FFD166');
          this.fireballs.splice(i, 1);
        }
      }
    }
  }

  private updateFlippers(fixedDtMs: number): void {
    const stageComp = Math.min(1.85, 1 / Math.max(0.5, this.currentSpeedScale));
    const stepScale = fixedDtMs / (1000 / 120);
    const activeBalls = this.getActiveBalls();
    for (const f of [this.leftFlipper, this.rightFlipper]) {
      const effectivePressed = f.pressed || f.pulseMs > 0;
      const target = effectivePressed ? f.activeAngle : f.restAngle;
      const baseStep = effectivePressed ? FLIPPER_CONFIG.upSpeedRad : FLIPPER_CONFIG.returnSpeedRad;
      const maxStep = baseStep * stageComp * stepScale;
      const prevAngle = f.currentAngle;
      const diff = target - prevAngle;
      const delta = Math.abs(diff) <= maxStep ? diff : Math.sign(diff) * maxStep;
      const nextAngle = prevAngle + delta;
      f.angularVelocity = delta;
      this.syncFlipperToAngle(f, nextAngle);

      if (f.pulseMs > 0) {
        f.pulseMs = Math.max(0, f.pulseMs - fixedDtMs);
        if (!f.pressed && Math.abs(nextAngle - f.activeAngle) < 0.01) {
          f.pulseMs = 0;
        }
      }

      const prevBodyStrikeMs = this.lastFlipperBodyStrikeMs.get(f.side) ?? -Infinity;
      const inLaunchGrace = this.simTimeMs - prevBodyStrikeMs < 45;
      f.body.collisionFilter.mask = inLaunchGrace ? 0 : COLLISION_CATEGORY.BALL;

      // Continuous swept capsule collision prevents a fast-rising flipper from jumping past any ball
      if (Math.abs(delta) < 0.0005 || inLaunchGrace) continue;

      const isRising =
        (f.side === 'left' && delta < -0.001) || (f.side === 'right' && delta > 0.001);
      if (!isRising) continue;

      const reach = f.length - f.thickness;
      const minDist = BALL_CONFIG.radius + f.thickness * 0.5;
      const subSteps = Math.max(2, Math.ceil(Math.abs(delta) / 0.04));

      for (const ballBody of activeBalls) {
        if (this.vineGrab.phase === 'HOLDING' && ballBody.id === this.vineGrab.targetBallId) {
          continue;
        }
        const strikeKey = `${f.side}:${ballBody.id}`;
        const prevSweptStrike = this.lastFlipperStrikeMs.get(strikeKey) ?? -Infinity;
        if (this.simTimeMs - prevSweptStrike < 95) continue;

        const bx = ballBody.position.x;
        const by = ballBody.position.y;
        if (Math.hypot(bx - f.pivotX, by - f.pivotY) > reach + minDist + 6) continue;

        const prevUp = this.getFlipperUpNormal(f.side, prevAngle);
        const prevProj = this.projectPointOnFlipper(f, prevAngle, bx, by);
        const prevSignedDist = (bx - prevProj.cx) * prevUp.x + (by - prevProj.cy) * prevUp.y;
        if (prevSignedDist < -f.thickness * 0.35) continue;

        let hitT = -1;
        let hitAngle = prevAngle;
        for (let s = 1; s <= subSteps; s++) {
          const a = prevAngle + (delta * s) / subSteps;
          const proj = this.projectPointOnFlipper(f, a, bx, by);
          const up = this.getFlipperUpNormal(f.side, a);
          const dx = bx - proj.cx;
          const dy = by - proj.cy;
          const dist = Math.hypot(dx, dy);
          const signed = dx * up.x + dy * up.y;
          const withinSpan = proj.rawT >= -0.22 && proj.rawT <= 1.06;
          if (withinSpan && (dist < minDist || (prevSignedDist >= -2 && signed < minDist))) {
            hitT = proj.t;
            hitAngle = a;
            break;
          }
        }
        if (hitT < 0) continue;

        const finalUp = this.getFlipperUpNormal(f.side, nextAngle);
        const finalCx = f.pivotX + Math.cos(nextAngle) * (hitT * reach);
        const finalCy = f.pivotY + Math.sin(nextAngle) * (hitT * reach);
        const pushDist = minDist + 1.4;
        const rawPushX = finalCx + finalUp.x * pushDist;
        const clampedPushX = Math.max(
          18 + BALL_CONFIG.radius + 1,
          Math.min(342 - BALL_CONFIG.radius - 1, rawPushX),
        );
        Matter.Body.setPosition(ballBody, {
          x: clampedPushX,
          y: finalCy + finalUp.y * pushDist,
        });

        this.applyFlipperShotVelocity(f, ballBody, hitT, hitAngle, delta);
      }
    }
  }

  private syncFlipperToAngle(f: ArenaFlipper, angle: number): void {
    f.currentAngle = angle;
    const offset = f.length * 0.5 - f.thickness * 0.5;
    Matter.Body.setPosition(f.body, {
      x: f.pivotX + Math.cos(angle) * offset,
      y: f.pivotY + Math.sin(angle) * offset,
    });
    Matter.Body.setAngle(f.body, angle);
  }

  private finishArena(won: boolean, resetByDrains = false): void {
    if (!this.config) return;
    this.multiballTimerMs = 0;
    this.clearExtraBall();
    this.fireballs.length = 0;
    this.resetVineGrab(4200);
    this.whirlpoolDwellByBallMs.clear();
    this.steelFoundry.magSurgeActiveMs = 0;
    this.steelFoundry.magSurgeSide = 0;
    this.steelFoundry.magSurgeDwellByBallMs.clear();
    this.resetByDrains = !won && resetByDrains;
    this.phase = won ? 'VICTORY' : 'TIMEOUT';
    this.phaseTimerMs = 0;
    const result: BossArenaResult = {
      won,
      resetByDrains: this.resetByDrains,
      damageDealt: this.resetByDrains ? 0 : this.maxHp - this.hp,
      isVariant: this.isVariant,
      config: this.config,
    };
    this.pendingResult = result;
    if (won) {
      this.boss.flashMs = 800;
      this.callbacks.onVictory(result);
    } else {
      this.callbacks.onTimeout(result);
    }
  }

  private isElectricArena(): boolean {
    return this.config?.tableId === 'table3';
  }

  private resetElectricFxState(): void {
    this.electricArcs.length = 0;
    this.electricRings.length = 0;
    const ec = this.electricCircuit;
    ec.leftCoilMs = 0;
    ec.rightCoilMs = 0;
    ec.leftWallMs = 0;
    ec.rightWallMs = 0;
    ec.bossOverloadMs = 0;
    for (let i = 0; i < ec.ceilingProngFlashMs.length; i++) ec.ceilingProngFlashMs[i] = 0;
    ec.deflectorFlashMs[0] = 0;
    ec.deflectorFlashMs[1] = 0;
    ec.studFlashMs[0] = 0;
    ec.studFlashMs[1] = 0;
    ec.studFlashMs[2] = 0;
    ec.studFlashMs[3] = 0;
    ec.vortexSurgeMs[0] = 0;
    ec.vortexSurgeMs[1] = 0;
    this.lastElectricWallFxMs.left = -Infinity;
    this.lastElectricWallFxMs.right = -Infinity;
    this.electricVortexArcCooldownMs = 0;
  }

  private decayElectricFx(fixedDtMs: number): void {
    for (let i = this.electricArcs.length - 1; i >= 0; i--) {
      this.electricArcs[i].lifeMs -= fixedDtMs;
      if (this.electricArcs[i].lifeMs <= 0) this.electricArcs.splice(i, 1);
    }
    for (let i = this.electricRings.length - 1; i >= 0; i--) {
      this.electricRings[i].lifeMs -= fixedDtMs;
      if (this.electricRings[i].lifeMs <= 0) this.electricRings.splice(i, 1);
    }
    const ec = this.electricCircuit;
    if (ec.leftCoilMs > 0) ec.leftCoilMs = Math.max(0, ec.leftCoilMs - fixedDtMs);
    if (ec.rightCoilMs > 0) ec.rightCoilMs = Math.max(0, ec.rightCoilMs - fixedDtMs);
    if (ec.leftWallMs > 0) ec.leftWallMs = Math.max(0, ec.leftWallMs - fixedDtMs);
    if (ec.rightWallMs > 0) ec.rightWallMs = Math.max(0, ec.rightWallMs - fixedDtMs);
    if (ec.bossOverloadMs > 0) ec.bossOverloadMs = Math.max(0, ec.bossOverloadMs - fixedDtMs);
    for (let i = 0; i < ec.ceilingProngFlashMs.length; i++) {
      if (ec.ceilingProngFlashMs[i] > 0) {
        ec.ceilingProngFlashMs[i] = Math.max(0, ec.ceilingProngFlashMs[i] - fixedDtMs);
      }
    }
    for (let i = 0; i < 2; i++) {
      if (ec.deflectorFlashMs[i] > 0) {
        ec.deflectorFlashMs[i] = Math.max(0, ec.deflectorFlashMs[i] - fixedDtMs);
      }
      if (ec.vortexSurgeMs[i] > 0) {
        ec.vortexSurgeMs[i] = Math.max(0, ec.vortexSurgeMs[i] - fixedDtMs);
      }
    }
    for (let i = 0; i < 4; i++) {
      if (ec.studFlashMs[i] > 0) {
        ec.studFlashMs[i] = Math.max(0, ec.studFlashMs[i] - fixedDtMs);
      }
    }
  }

  private spawnElectricArc(
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    color: string,
    coreColor: string,
    width: number,
    lifeMs: number,
    jitter: number,
  ): void {
    this.electricArcSeedCounter = (this.electricArcSeedCounter + 1) % 10000;
    this.electricArcs.push({
      x1,
      y1,
      x2,
      y2,
      color,
      coreColor,
      width,
      lifeMs,
      maxLifeMs: lifeMs,
      seed: this.electricArcSeedCounter * 37.3 + this.simTimeMs * 0.13,
      jitter,
    });
    if (this.electricArcs.length > 28) {
      this.electricArcs.splice(0, this.electricArcs.length - 28);
    }
  }

  private spawnElectricRing(
    x: number,
    y: number,
    startR: number,
    maxR: number,
    color: string,
    lifeMs: number,
  ): void {
    this.electricRings.push({ x, y, startR, maxR, color, lifeMs, maxLifeMs: lifeMs });
    if (this.electricRings.length > 16) {
      this.electricRings.splice(0, this.electricRings.length - 16);
    }
  }

  private triggerElectricCoilEmblem(pillar: BossArenaPillar): void {
    const ec = this.electricCircuit;
    const isLeft = pillar.id === 'left';
    if (isLeft) {
      ec.leftCoilMs = 560;
      ec.leftWallMs = Math.max(ec.leftWallMs, 420);
      ec.studFlashMs[0] = Math.max(ec.studFlashMs[0], 360);
      for (let i = 0; i < 4; i++) ec.ceilingProngFlashMs[i] = Math.max(ec.ceilingProngFlashMs[i], 440);
    } else {
      ec.rightCoilMs = 560;
      ec.rightWallMs = Math.max(ec.rightWallMs, 420);
      ec.studFlashMs[2] = Math.max(ec.studFlashMs[2], 360);
      for (let i = 4; i < 8; i++) ec.ceilingProngFlashMs[i] = Math.max(ec.ceilingProngFlashMs[i], 440);
    }
    ec.bossOverloadMs = Math.max(ec.bossOverloadMs, 380);

    // 3 jagged arcs leaping from hit Tesla Coil directly into Boss3Core
    this.spawnElectricArc(pillar.x, pillar.y, this.boss.x, this.boss.y, '#5CE1E6', '#FFFFFF', 2.8, 380, 15);
    this.spawnElectricArc(pillar.x, pillar.y, this.boss.x, this.boss.y - 8, '#5CE1E6', '#FFFFFF', 2.0, 320, 18);
    this.spawnElectricArc(pillar.x, pillar.y, this.boss.x, this.boss.y + 6, '#FFE066', '#FFFFFF', 1.8, 340, 13);

    // Secondary jump from coil outward to the upper gold wall capacitor stud
    const stud = ELECTRIC_WALL_STUDS[isLeft ? 0 : 2];
    this.spawnElectricArc(pillar.x, pillar.y, stud.x, stud.y, '#FFE066', '#FFFFFF', 1.8, 280, 8);

    // Twin concentric shockwave rings at the coil
    this.spawnElectricRing(pillar.x, pillar.y, 16, 52, '#5CE1E6', 300);
    this.spawnElectricRing(pillar.x, pillar.y, 12, 36, '#FFE066', 240);
  }

  private triggerElectricOverloadBurst(cx: number, cy: number, includeCoils: boolean): void {
    const ec = this.electricCircuit;
    ec.bossOverloadMs = Math.max(ec.bossOverloadMs, 560);
    ec.leftCoilMs = Math.max(ec.leftCoilMs, 520);
    ec.rightCoilMs = Math.max(ec.rightCoilMs, 520);
    ec.leftWallMs = Math.max(ec.leftWallMs, 420);
    ec.rightWallMs = Math.max(ec.rightWallMs, 420);
    for (let i = 0; i < ec.ceilingProngFlashMs.length; i++) {
      ec.ceilingProngFlashMs[i] = Math.max(ec.ceilingProngFlashMs[i], 520);
    }
    this.spawnElectricRing(cx, cy, 14, 78, '#FFE066', 360);
    this.spawnElectricRing(cx, cy, 10, 56, '#5CE1E6', 300);
    for (let a = 0; a < 6; a++) {
      const ang = (Math.PI * 2 * a) / 6 + 0.25;
      this.spawnElectricArc(
        cx + Math.cos(ang) * 14,
        cy + Math.sin(ang) * 14,
        cx + Math.cos(ang) * 76,
        cy + Math.sin(ang) * 76,
        a % 2 === 0 ? '#FFE066' : '#5CE1E6',
        '#FFFFFF',
        2.4,
        340,
        14,
      );
    }
    if (includeCoils) {
      for (const pil of this.pillars) {
        this.spawnElectricArc(cx, cy, pil.x, pil.y, '#5CE1E6', '#FFFFFF', 2.0, 320, 14);
      }
    }
  }

  private onElectricDeflectorContact(side: 'left' | 'right', ballBody: Matter.Body): void {
    const ec = this.electricCircuit;
    const isLeft = side === 'left';
    ec.deflectorFlashMs[isLeft ? 0 : 1] = 340;
    ec.studFlashMs[isLeft ? 1 : 3] = Math.max(ec.studFlashMs[isLeft ? 1 : 3], 320);
    if (isLeft) ec.leftWallMs = Math.max(ec.leftWallMs, 420);
    else ec.rightWallMs = Math.max(ec.rightWallMs, 420);

    const bx = ballBody.position.x;
    const by = ballBody.position.y;
    this.spawnElectricRing(bx, by, 6, 26, '#5CE1E6', 220);
    const x1 = isLeft ? 18 : 342;
    const x2 = isLeft ? 42 : 318;
    this.spawnElectricArc(x1, 392, x2, 428, '#5CE1E6', '#FFFFFF', 2.2, 220, 7);
    this.spawnElectricArc(bx, by, x1, 392, '#FFE066', '#FFFFFF', 1.5, 190, 6);
    this.spawnSparks(bx, by, 6, '#5CE1E6', '#FFE066');
  }

  private onElectricWallContact(ballBody: Matter.Body): void {
    const bx = ballBody.position.x;
    const by = ballBody.position.y;
    const side: 'left' | 'right' = bx < 180 ? 'left' : 'right';
    const now = this.simTimeMs;
    if (now - this.lastElectricWallFxMs[side] < 140) return;
    this.lastElectricWallFxMs[side] = now;

    const ec = this.electricCircuit;
    if (side === 'left') ec.leftWallMs = Math.max(ec.leftWallMs, 340);
    else ec.rightWallMs = Math.max(ec.rightWallMs, 340);

    if (by < 210) {
      let bestIdx = 0;
      let bestD = Infinity;
      for (let i = 0; i < ELECTRIC_CEILING_PRONGS.length; i++) {
        const pr = ELECTRIC_CEILING_PRONGS[i];
        const d = Math.hypot(pr.x - bx, pr.y - by);
        if (d < bestD) {
          bestD = d;
          bestIdx = i;
        }
      }
      ec.ceilingProngFlashMs[bestIdx] = Math.max(ec.ceilingProngFlashMs[bestIdx], 320);
      const pr = ELECTRIC_CEILING_PRONGS[bestIdx];
      this.spawnElectricArc(bx, by, pr.x, pr.y + 8, '#5CE1E6', '#FFFFFF', 1.8, 190, 6);
    } else {
      const studIdx = side === 'left' ? (by < 440 ? 0 : 1) : by < 440 ? 2 : 3;
      ec.studFlashMs[studIdx] = Math.max(ec.studFlashMs[studIdx], 300);
      const stud = ELECTRIC_WALL_STUDS[studIdx];
      this.spawnElectricArc(bx, by, stud.x, stud.y, '#FFE066', '#FFFFFF', 1.7, 190, 6);
    }
    this.spawnElectricRing(bx, by, 5, 20, '#5CE1E6', 180);
    this.spawnSparks(bx, by, 5, '#5CE1E6', '#FFE066');
  }

  private isFireArena(): boolean {
    return this.config?.tableId === 'table2';
  }

  private resetFireFxState(): void {
    this.fireStreams.length = 0;
    this.fireRings.length = 0;
    const fv = this.fireVolcano;
    fv.leftPillarMs = 0;
    fv.rightPillarMs = 0;
    fv.leftVeinMs = 0;
    fv.rightVeinMs = 0;
    fv.leftWaterfallMs = 0;
    fv.rightWaterfallMs = 0;
    fv.leftCrystalMs = 0;
    fv.rightCrystalMs = 0;
    fv.bossOverloadMs = 0;
    fv.deflectorFlashMs[0] = 0;
    fv.deflectorFlashMs[1] = 0;
    fv.studFlashMs[0] = 0;
    fv.studFlashMs[1] = 0;
    fv.studFlashMs[2] = 0;
    fv.studFlashMs[3] = 0;
    fv.ventFlareMs[0] = 0;
    fv.ventFlareMs[1] = 0;
    fv.cannonRecoilMs[0] = 0;
    fv.cannonRecoilMs[1] = 0;
    fv.cannonMuzzleFlashMs[0] = 0;
    fv.cannonMuzzleFlashMs[1] = 0;
    this.lastFireWallFxMs.left = -Infinity;
    this.lastFireWallFxMs.right = -Infinity;
    this.fireCannonToggle = 0;
  }

  private decayFireFx(fixedDtMs: number): void {
    for (let i = this.fireStreams.length - 1; i >= 0; i--) {
      this.fireStreams[i].lifeMs -= fixedDtMs;
      if (this.fireStreams[i].lifeMs <= 0) this.fireStreams.splice(i, 1);
    }
    for (let i = this.fireRings.length - 1; i >= 0; i--) {
      this.fireRings[i].lifeMs -= fixedDtMs;
      if (this.fireRings[i].lifeMs <= 0) this.fireRings.splice(i, 1);
    }
    const fv = this.fireVolcano;
    if (fv.leftPillarMs > 0) fv.leftPillarMs = Math.max(0, fv.leftPillarMs - fixedDtMs);
    if (fv.rightPillarMs > 0) fv.rightPillarMs = Math.max(0, fv.rightPillarMs - fixedDtMs);
    if (fv.leftVeinMs > 0) fv.leftVeinMs = Math.max(0, fv.leftVeinMs - fixedDtMs);
    if (fv.rightVeinMs > 0) fv.rightVeinMs = Math.max(0, fv.rightVeinMs - fixedDtMs);
    if (fv.leftWaterfallMs > 0) fv.leftWaterfallMs = Math.max(0, fv.leftWaterfallMs - fixedDtMs);
    if (fv.rightWaterfallMs > 0) fv.rightWaterfallMs = Math.max(0, fv.rightWaterfallMs - fixedDtMs);
    if (fv.leftCrystalMs > 0) fv.leftCrystalMs = Math.max(0, fv.leftCrystalMs - fixedDtMs);
    if (fv.rightCrystalMs > 0) fv.rightCrystalMs = Math.max(0, fv.rightCrystalMs - fixedDtMs);
    if (fv.bossOverloadMs > 0) fv.bossOverloadMs = Math.max(0, fv.bossOverloadMs - fixedDtMs);
    for (let i = 0; i < 2; i++) {
      if (fv.deflectorFlashMs[i] > 0) {
        fv.deflectorFlashMs[i] = Math.max(0, fv.deflectorFlashMs[i] - fixedDtMs);
      }
      if (fv.ventFlareMs[i] > 0) {
        fv.ventFlareMs[i] = Math.max(0, fv.ventFlareMs[i] - fixedDtMs);
      }
      if (fv.cannonRecoilMs[i] > 0) {
        fv.cannonRecoilMs[i] = Math.max(0, fv.cannonRecoilMs[i] - fixedDtMs);
      }
      if (fv.cannonMuzzleFlashMs[i] > 0) {
        fv.cannonMuzzleFlashMs[i] = Math.max(0, fv.cannonMuzzleFlashMs[i] - fixedDtMs);
      }
    }
    for (let i = 0; i < 4; i++) {
      if (fv.studFlashMs[i] > 0) {
        fv.studFlashMs[i] = Math.max(0, fv.studFlashMs[i] - fixedDtMs);
      }
    }
  }

  private spawnFireStream(
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    color: string,
    coreColor: string,
    width: number,
    lifeMs: number,
    arch: number,
  ): void {
    this.fireStreamSeedCounter = (this.fireStreamSeedCounter + 1) % 10000;
    this.fireStreams.push({
      x1,
      y1,
      x2,
      y2,
      color,
      coreColor,
      width,
      lifeMs,
      maxLifeMs: lifeMs,
      seed: this.fireStreamSeedCounter * 41.7 + this.simTimeMs * 0.11,
      arch,
    });
    if (this.fireStreams.length > 26) {
      this.fireStreams.splice(0, this.fireStreams.length - 26);
    }
  }

  private spawnFireRing(
    x: number,
    y: number,
    startR: number,
    maxR: number,
    color: string,
    lifeMs: number,
  ): void {
    this.fireRings.push({ x, y, startR, maxR, color, lifeMs, maxLifeMs: lifeMs });
    if (this.fireRings.length > 18) {
      this.fireRings.splice(0, this.fireRings.length - 18);
    }
  }

  private triggerFirePillarEmblem(pillar: BossArenaPillar): void {
    const fv = this.fireVolcano;
    const isLeft = pillar.id === 'left';
    if (isLeft) {
      fv.leftPillarMs = 580;
      fv.leftVeinMs = Math.max(fv.leftVeinMs, 520);
      fv.leftWaterfallMs = Math.max(fv.leftWaterfallMs, 640);
      fv.leftCrystalMs = Math.max(fv.leftCrystalMs, 560);
      fv.studFlashMs[0] = Math.max(fv.studFlashMs[0], 380);
    } else {
      fv.rightPillarMs = 580;
      fv.rightVeinMs = Math.max(fv.rightVeinMs, 520);
      fv.rightWaterfallMs = Math.max(fv.rightWaterfallMs, 640);
      fv.rightCrystalMs = Math.max(fv.rightCrystalMs, 560);
      fv.studFlashMs[2] = Math.max(fv.studFlashMs[2], 380);
    }
    fv.bossOverloadMs = Math.max(fv.bossOverloadMs, 420);

    // 3 arcing molten ember streams leaping from struck magma rock into Table2Boss
    this.spawnFireStream(pillar.x, pillar.y, this.boss.x, this.boss.y, '#FF6B1A', '#FFF2A8', 3.0, 420, 16);
    this.spawnFireStream(pillar.x, pillar.y, this.boss.x, this.boss.y - 10, '#FF9F1C', '#FFFFFF', 2.1, 360, -22);
    this.spawnFireStream(pillar.x, pillar.y, this.boss.x, this.boss.y + 8, '#FF4500', '#FFE066', 2.2, 390, 12);

    // Secondary flare jump outward to upper wall stud
    const stud = FIRE_WALL_STUDS[isLeft ? 0 : 2];
    this.spawnFireStream(pillar.x, pillar.y, stud.x, stud.y, '#FFE066', '#FFFFFF', 1.8, 280, 8);

    // Twin concentric molten shock rings at the pillar
    this.spawnFireRing(pillar.x, pillar.y, 16, 54, '#FF7B24', 320);
    this.spawnFireRing(pillar.x, pillar.y, 12, 38, '#FFE066', 250);
  }

  private triggerFireMultiballEruption(): void {
    const fv = this.fireVolcano;
    fv.leftPillarMs = 700;
    fv.rightPillarMs = 700;
    fv.leftVeinMs = 750;
    fv.rightVeinMs = 750;
    fv.leftWaterfallMs = 900;
    fv.rightWaterfallMs = 900;
    fv.leftCrystalMs = 750;
    fv.rightCrystalMs = 750;
    fv.ventFlareMs[0] = 650;
    fv.bossOverloadMs = 600;

    this.spawnFireRing(54, 514, 10, 62, '#FFE066', 420);
    this.spawnFireRing(54, 514, 6, 40, '#FF5722', 320);
    for (const pil of this.pillars) {
      this.spawnFireRing(pil.x, pil.y, 14, 58, '#FFE066', 360);
      this.spawnFireStream(pil.x, pil.y, 54, 514, '#FF7B24', '#FFE066', 2.2, 420, pil.id === 'left' ? -18 : 24);
      this.spawnFireStream(pil.x, pil.y, this.boss.x, this.boss.y, '#FF5722', '#FFF2A8', 2.6, 400, 14);
    }
    this.spawnSparks(54, 514, 14, '#FFE066', '#FF4E14');
  }

  private triggerFireVolcanoEruption(cx: number, cy: number, includePillars: boolean): void {
    const fv = this.fireVolcano;
    fv.bossOverloadMs = Math.max(fv.bossOverloadMs, 600);
    fv.leftVeinMs = Math.max(fv.leftVeinMs, 620);
    fv.rightVeinMs = Math.max(fv.rightVeinMs, 620);
    fv.leftWaterfallMs = Math.max(fv.leftWaterfallMs, 760);
    fv.rightWaterfallMs = Math.max(fv.rightWaterfallMs, 760);
    fv.leftCrystalMs = Math.max(fv.leftCrystalMs, 580);
    fv.rightCrystalMs = Math.max(fv.rightCrystalMs, 580);

    this.spawnFireRing(cx, cy, 14, 82, '#FFE066', 380);
    this.spawnFireRing(cx, cy, 10, 58, '#FF5722', 320);
    for (let a = 0; a < 6; a++) {
      const ang = (Math.PI * 2 * a) / 6 + 0.3;
      this.spawnFireStream(
        cx + Math.cos(ang) * 14,
        cy + Math.sin(ang) * 14,
        cx + Math.cos(ang) * 78,
        cy + Math.sin(ang) * 78,
        a % 2 === 0 ? '#FFE066' : '#FF5722',
        '#FFFFFF',
        2.6,
        360,
        14,
      );
    }
    if (includePillars) {
      for (const pil of this.pillars) {
        this.spawnFireStream(cx, cy, pil.x, pil.y, '#FF7B24', '#FFF2A8', 2.4, 340, 14);
      }
    }
  }

  private onFireDeflectorContact(side: 'left' | 'right', ballBody: Matter.Body): void {
    const fv = this.fireVolcano;
    const isLeft = side === 'left';
    fv.deflectorFlashMs[isLeft ? 0 : 1] = 340;
    fv.studFlashMs[isLeft ? 1 : 3] = Math.max(fv.studFlashMs[isLeft ? 1 : 3], 320);
    if (isLeft) fv.leftVeinMs = Math.max(fv.leftVeinMs, 380);
    else fv.rightVeinMs = Math.max(fv.rightVeinMs, 380);

    const bx = ballBody.position.x;
    const by = ballBody.position.y;
    this.spawnFireRing(bx, by, 6, 26, '#FF8C24', 220);
    const x1 = isLeft ? 18 : 342;
    const x2 = isLeft ? 42 : 318;
    this.spawnFireStream(x1, 392, x2, 428, '#FF6B1A', '#FFE066', 2.2, 220, 6);
    this.spawnSparks(bx, by, 6, '#FFE066', '#FF4E14');
  }

  private onFireWallContact(ballBody: Matter.Body): void {
    const bx = ballBody.position.x;
    const by = ballBody.position.y;
    const side: 'left' | 'right' = bx < 180 ? 'left' : 'right';
    const now = this.simTimeMs;
    if (now - this.lastFireWallFxMs[side] < 140) return;
    this.lastFireWallFxMs[side] = now;

    const fv = this.fireVolcano;
    if (side === 'left') {
      fv.leftVeinMs = Math.max(fv.leftVeinMs, 360);
      if (by < 290) fv.leftCrystalMs = Math.max(fv.leftCrystalMs, 320);
    } else {
      fv.rightVeinMs = Math.max(fv.rightVeinMs, 360);
      if (by < 290) fv.rightCrystalMs = Math.max(fv.rightCrystalMs, 320);
    }
    const studIdx = side === 'left' ? (by < 440 ? 0 : 1) : by < 440 ? 2 : 3;
    fv.studFlashMs[studIdx] = Math.max(fv.studFlashMs[studIdx], 300);
    this.spawnFireRing(bx, by, 5, 22, '#FF8C24', 180);
    this.spawnSparks(bx, by, 5, '#FFE066', '#FF5722');
  }

  private isWaterArena(): boolean {
    return this.config?.tableId === 'table1';
  }

  private resetWaterFxState(): void {
    this.waterStreams.length = 0;
    this.waterRings.length = 0;
    this.waterBubbles.length = 0;
    const wc = this.waterCavern;
    wc.leftRubyMs = 0;
    wc.rightRubyMs = 0;
    wc.leftCoralMs = 0;
    wc.rightCoralMs = 0;
    wc.causticFlareMs = 0;
    wc.bossOverloadMs = 0;
    wc.geyserFlareMs = 0;
    wc.deflectorFlashMs[0] = 0;
    wc.deflectorFlashMs[1] = 0;
    wc.studFlashMs[0] = 0;
    wc.studFlashMs[1] = 0;
    wc.studFlashMs[2] = 0;
    wc.studFlashMs[3] = 0;
    wc.vortexSurgeMs[0] = 0;
    wc.vortexSurgeMs[1] = 0;
    this.lastWaterWallFxMs.left = -Infinity;
    this.lastWaterWallFxMs.right = -Infinity;
    this.waterBallWakeCooldownMs = 0;
    this.waterBossMoveBubbleCooldownMs = 0;
    this.prevBossX = 180;
    this.prevBossY = 204;
  }

  private decayWaterFx(fixedDtMs: number): void {
    const dtStep = fixedDtMs / 16.666;
    for (let i = this.waterStreams.length - 1; i >= 0; i--) {
      this.waterStreams[i].lifeMs -= fixedDtMs;
      if (this.waterStreams[i].lifeMs <= 0) this.waterStreams.splice(i, 1);
    }
    for (let i = this.waterRings.length - 1; i >= 0; i--) {
      this.waterRings[i].lifeMs -= fixedDtMs;
      if (this.waterRings[i].lifeMs <= 0) this.waterRings.splice(i, 1);
    }
    for (let i = this.waterBubbles.length - 1; i >= 0; i--) {
      const bub = this.waterBubbles[i];
      bub.lifeMs -= fixedDtMs;
      bub.wobblePhase += fixedDtMs * 0.008;
      if (bub.kind === 'silt') {
        bub.x += bub.vx * dtStep;
        bub.y += bub.vy * dtStep;
        bub.vx *= 0.94;
        bub.vy *= 0.94;
      } else {
        bub.x += (bub.vx + Math.sin(bub.wobblePhase) * 0.28) * dtStep;
        bub.y += bub.vy * dtStep;
        bub.vx *= 0.96;
        bub.vy -= 0.008 * dtStep;
      }
      if (bub.lifeMs <= 0 || bub.y < ARENA_TOP + 42) {
        this.waterBubbles.splice(i, 1);
      }
    }
    const wc = this.waterCavern;
    if (wc.leftRubyMs > 0) wc.leftRubyMs = Math.max(0, wc.leftRubyMs - fixedDtMs);
    if (wc.rightRubyMs > 0) wc.rightRubyMs = Math.max(0, wc.rightRubyMs - fixedDtMs);
    if (wc.leftCoralMs > 0) wc.leftCoralMs = Math.max(0, wc.leftCoralMs - fixedDtMs);
    if (wc.rightCoralMs > 0) wc.rightCoralMs = Math.max(0, wc.rightCoralMs - fixedDtMs);
    if (wc.causticFlareMs > 0) wc.causticFlareMs = Math.max(0, wc.causticFlareMs - fixedDtMs);
    if (wc.bossOverloadMs > 0) wc.bossOverloadMs = Math.max(0, wc.bossOverloadMs - fixedDtMs);
    if (wc.geyserFlareMs > 0) wc.geyserFlareMs = Math.max(0, wc.geyserFlareMs - fixedDtMs);
    for (let i = 0; i < 2; i++) {
      if (wc.deflectorFlashMs[i] > 0) {
        wc.deflectorFlashMs[i] = Math.max(0, wc.deflectorFlashMs[i] - fixedDtMs);
      }
      if (wc.vortexSurgeMs[i] > 0) {
        wc.vortexSurgeMs[i] = Math.max(0, wc.vortexSurgeMs[i] - fixedDtMs);
      }
    }
    for (let i = 0; i < 4; i++) {
      if (wc.studFlashMs[i] > 0) {
        wc.studFlashMs[i] = Math.max(0, wc.studFlashMs[i] - fixedDtMs);
      }
    }
  }

  private spawnWaterStream(
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    color: string,
    coreColor: string,
    width: number,
    lifeMs: number,
    arch: number,
  ): void {
    this.waterStreamSeedCounter = (this.waterStreamSeedCounter + 1) % 10000;
    this.waterStreams.push({
      x1,
      y1,
      x2,
      y2,
      color,
      coreColor,
      width,
      lifeMs,
      maxLifeMs: lifeMs,
      seed: this.waterStreamSeedCounter * 31.9 + this.simTimeMs * 0.09,
      arch,
    });
    if (this.waterStreams.length > 24) {
      this.waterStreams.splice(0, this.waterStreams.length - 24);
    }
  }

  private spawnWaterRing(
    x: number,
    y: number,
    startR: number,
    maxR: number,
    color: string,
    lifeMs: number,
  ): void {
    this.waterRings.push({ x, y, startR, maxR, color, lifeMs, maxLifeMs: lifeMs });
    if (this.waterRings.length > 18) {
      this.waterRings.splice(0, this.waterRings.length - 18);
    }
  }

  private spawnAmbientParticle(
    x: number,
    y: number,
    vx: number,
    vy: number,
    radius: number,
    lifeMs: number,
    kind: BossArenaAmbientParticle['kind'],
  ): void {
    this.waterBubbles.push({
      x,
      y,
      vx,
      vy,
      radius,
      lifeMs,
      maxLifeMs: lifeMs,
      wobblePhase: Math.random() * Math.PI * 2,
      kind,
    });
    if (this.waterBubbles.length > 48) {
      this.waterBubbles.splice(0, this.waterBubbles.length - 48);
    }
  }

  private spawnAmbientParticles(
    x: number,
    y: number,
    count: number,
    kind: BossArenaAmbientParticle['kind'],
    speedScale = 1,
  ): void {
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / Math.max(1, count) + (Math.random() - 0.5) * 0.5;
      const spd = (kind === 'silt' ? 0.8 + Math.random() * 1.4 : 0.9 + Math.random() * 1.8) * speedScale;
      this.spawnAmbientParticle(
        x + Math.cos(ang) * (2 + Math.random() * 4),
        y + Math.sin(ang) * (2 + Math.random() * 4),
        Math.cos(ang) * spd,
        Math.sin(ang) * spd - (kind === 'silt' ? 0.08 : 0.55),
        kind === 'silt' ? 2.2 + Math.random() * 2.0 : 1.5 + Math.random() * 2.1,
        kind === 'silt' ? 420 + Math.random() * 220 : 520 + Math.random() * 340,
        kind,
      );
    }
  }

  private triggerWaterRubyEmblem(pillar: BossArenaPillar): void {
    const wc = this.waterCavern;
    const isLeft = pillar.id === 'left';
    if (isLeft) {
      wc.leftRubyMs = 580;
      wc.leftCoralMs = Math.max(wc.leftCoralMs, 560);
      wc.studFlashMs[0] = Math.max(wc.studFlashMs[0], 380);
    } else {
      wc.rightRubyMs = 580;
      wc.rightCoralMs = Math.max(wc.rightCoralMs, 560);
      wc.studFlashMs[2] = Math.max(wc.studFlashMs[2], 380);
    }
    wc.causticFlareMs = Math.max(wc.causticFlareMs, 520);
    wc.bossOverloadMs = Math.max(wc.bossOverloadMs, 420);

    // 3 curved hydro-bubble streams surging from the struck ruby gem into Boss1Core
    this.spawnWaterStream(pillar.x, pillar.y, this.boss.x, this.boss.y, '#54ECFF', '#FFFFFF', 3.0, 420, isLeft ? -16 : 16);
    this.spawnWaterStream(pillar.x, pillar.y, this.boss.x, this.boss.y - 10, '#FF5C7A', '#FFD6E0', 2.2, 370, isLeft ? 22 : -22);
    this.spawnWaterStream(pillar.x, pillar.y, this.boss.x, this.boss.y + 8, '#36C8E0', '#E0FEFF', 2.2, 390, isLeft ? -10 : 10);

    // Secondary hydro flash to the upper cyan wall stud
    const stud = WATER_WALL_STUDS[isLeft ? 0 : 2];
    this.spawnWaterStream(pillar.x, pillar.y, stud.x, stud.y, '#54ECFF', '#FFFFFF', 1.8, 280, 6);

    // Twin cyan & rose pressure ripple rings + rising bubbles
    this.spawnWaterRing(pillar.x, pillar.y, 16, 56, '#54ECFF', 340);
    this.spawnWaterRing(pillar.x, pillar.y, 12, 38, '#FF5C7A', 260);
    this.spawnAmbientParticles(pillar.x, pillar.y, 10, 'burst', 1.25);
  }

  private triggerWaterSlamSurge(cx: number, cy: number, includePillars: boolean): void {
    const wc = this.waterCavern;
    wc.bossOverloadMs = Math.max(wc.bossOverloadMs, 600);
    wc.causticFlareMs = Math.max(wc.causticFlareMs, 680);
    wc.leftRubyMs = Math.max(wc.leftRubyMs, 520);
    wc.rightRubyMs = Math.max(wc.rightRubyMs, 520);
    wc.leftCoralMs = Math.max(wc.leftCoralMs, 560);
    wc.rightCoralMs = Math.max(wc.rightCoralMs, 560);

    this.spawnWaterRing(cx, cy, 14, 86, '#7DF3FF', 400);
    this.spawnWaterRing(cx, cy, 10, 60, '#FFFFFF', 320);
    for (let a = 0; a < 6; a++) {
      const ang = (Math.PI * 2 * a) / 6 + 0.3;
      this.spawnWaterStream(
        cx + Math.cos(ang) * 14,
        cy + Math.sin(ang) * 14,
        cx + Math.cos(ang) * 78,
        cy + Math.sin(ang) * 78,
        a % 2 === 0 ? '#7DF3FF' : '#36C8E0',
        '#FFFFFF',
        2.5,
        360,
        12,
      );
    }
    this.spawnAmbientParticles(cx, cy, 14, 'burst', 1.45);
    this.spawnAmbientParticles(cx, cy + 12, 8, 'silt', 1.3);
    if (includePillars) {
      for (const pil of this.pillars) {
        this.spawnWaterStream(cx, cy, pil.x, pil.y, '#54ECFF', '#FFFFFF', 2.2, 340, 14);
      }
    }
  }

  private onWaterDeflectorContact(side: 'left' | 'right', ballBody: Matter.Body): void {
    const wc = this.waterCavern;
    const isLeft = side === 'left';
    wc.deflectorFlashMs[isLeft ? 0 : 1] = 340;
    wc.studFlashMs[isLeft ? 1 : 3] = Math.max(wc.studFlashMs[isLeft ? 1 : 3], 320);
    if (isLeft) wc.leftCoralMs = Math.max(wc.leftCoralMs, 380);
    else wc.rightCoralMs = Math.max(wc.rightCoralMs, 380);

    const bx = ballBody.position.x;
    const by = ballBody.position.y;
    this.spawnWaterRing(bx, by, 6, 28, '#54ECFF', 240);
    const x1 = isLeft ? 18 : 342;
    const x2 = isLeft ? 42 : 318;
    this.spawnWaterStream(x1, 392, x2, 428, '#54ECFF', '#E0FEFF', 2.1, 220, 6);
    this.spawnAmbientParticles(bx, by, 5, 'burst', 0.95);
    this.spawnSparks(bx, by, 5, '#B5F8FF', '#54ECFF');
  }

  private onWaterWallContact(ballBody: Matter.Body): void {
    const bx = ballBody.position.x;
    const by = ballBody.position.y;
    const side: 'left' | 'right' = bx < 180 ? 'left' : 'right';
    const now = this.simTimeMs;
    if (now - this.lastWaterWallFxMs[side] < 140) return;
    this.lastWaterWallFxMs[side] = now;

    const wc = this.waterCavern;
    if (side === 'left') wc.leftCoralMs = Math.max(wc.leftCoralMs, 320);
    else wc.rightCoralMs = Math.max(wc.rightCoralMs, 320);
    if (by < 210) {
      wc.causticFlareMs = Math.max(wc.causticFlareMs, 340);
    }
    const studIdx = side === 'left' ? (by < 395 ? 0 : 1) : by < 395 ? 2 : 3;
    wc.studFlashMs[studIdx] = Math.max(wc.studFlashMs[studIdx], 300);
    this.spawnWaterRing(bx, by, 5, 24, '#54ECFF', 210);
    this.spawnAmbientParticles(bx, by, 4, 'burst', 0.8);
    this.spawnSparks(bx, by, 4, '#B5F8FF', '#54ECFF');
  }

  private isGrassArena(): boolean {
    return this.config?.tableId === 'table4';
  }

  isSteelArena(): boolean {
    return this.config?.tableId === 'table5';
  }

  private resetSteelFxState(magCooldownMs = 3600): void {
    this.steelStreams.length = 0;
    this.steelRings.length = 0;
    const sf = this.steelFoundry;
    sf.leftAnvilMs = 0;
    sf.rightAnvilMs = 0;
    sf.leftWallMs = 0;
    sf.rightWallMs = 0;
    sf.bossOverloadMs = 0;
    sf.studFlashMs[0] = 0;
    sf.studFlashMs[1] = 0;
    sf.studFlashMs[2] = 0;
    sf.studFlashMs[3] = 0;
    sf.magSurgeSide = 0;
    sf.magSurgeActiveMs = 0;
    sf.magSurgeCooldownMs = magCooldownMs;
    sf.magSurgeFlipped = false;
    sf.magSurgeDwellByBallMs.clear();
    sf.ventFlareMs[0] = 0;
    sf.ventFlareMs[1] = 0;
    sf.table5BossPosture = 'coiled';
    sf.table5BossMoveMode = 'hover';
    sf.table5BossModeTimerMs = 700;
    sf.table5BossFacingDir = -1;
    sf.table5BossSweepCount = 0;
    sf.burrowPhase = 'SURFACE';
    sf.burrowTimerMs = 0;
    sf.burrowCooldownMs = Math.round(7800 / this.getBossTempoScale());
    sf.burrowStartX = 180;
    sf.burrowStartY = 204;
    sf.burrowTargetX = 248;
    sf.burrowTargetY = 204;
    sf.burrowTrail = [];
    this.lastSteelWallFxMs.left = -Infinity;
    this.lastSteelWallFxMs.right = -Infinity;
    this.steelLastMagSurgeSide = -1;
    this.steelMagSparkCooldownMs = 0;
  }

  private decaySteelFx(fixedDtMs: number): void {
    for (let i = this.steelStreams.length - 1; i >= 0; i--) {
      this.steelStreams[i].lifeMs -= fixedDtMs;
      if (this.steelStreams[i].lifeMs <= 0) this.steelStreams.splice(i, 1);
    }
    for (let i = this.steelRings.length - 1; i >= 0; i--) {
      this.steelRings[i].lifeMs -= fixedDtMs;
      if (this.steelRings[i].lifeMs <= 0) this.steelRings.splice(i, 1);
    }
    const sf = this.steelFoundry;
    if (sf.leftAnvilMs > 0) sf.leftAnvilMs = Math.max(0, sf.leftAnvilMs - fixedDtMs);
    if (sf.rightAnvilMs > 0) sf.rightAnvilMs = Math.max(0, sf.rightAnvilMs - fixedDtMs);
    if (sf.leftWallMs > 0) sf.leftWallMs = Math.max(0, sf.leftWallMs - fixedDtMs);
    if (sf.rightWallMs > 0) sf.rightWallMs = Math.max(0, sf.rightWallMs - fixedDtMs);
    if (sf.bossOverloadMs > 0) sf.bossOverloadMs = Math.max(0, sf.bossOverloadMs - fixedDtMs);
    for (let i = 0; i < 2; i++) {
      if (sf.ventFlareMs[i] > 0) sf.ventFlareMs[i] = Math.max(0, sf.ventFlareMs[i] - fixedDtMs);
    }
    for (let i = 0; i < 4; i++) {
      if (sf.studFlashMs[i] > 0) sf.studFlashMs[i] = Math.max(0, sf.studFlashMs[i] - fixedDtMs);
    }
  }

  private spawnSteelStream(
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    color: string,
    coreColor: string,
    width: number,
    lifeMs: number,
    arch: number,
  ): void {
    this.steelStreamSeedCounter = (this.steelStreamSeedCounter + 1) % 10000;
    this.steelStreams.push({
      x1,
      y1,
      x2,
      y2,
      color,
      coreColor,
      width,
      lifeMs,
      maxLifeMs: lifeMs,
      seed: this.steelStreamSeedCounter * 41.7 + this.simTimeMs * 0.12,
      arch,
    });
    if (this.steelStreams.length > 24) {
      this.steelStreams.splice(0, this.steelStreams.length - 24);
    }
  }

  private spawnSteelRing(
    x: number,
    y: number,
    startR: number,
    maxR: number,
    color: string,
    lifeMs: number,
  ): void {
    this.steelRings.push({ x, y, startR, maxR, color, lifeMs, maxLifeMs: lifeMs });
    if (this.steelRings.length > 18) {
      this.steelRings.splice(0, this.steelRings.length - 18);
    }
  }

  private applySteelMagSurgeForces(fixedDtMs: number, activeBalls: Matter.Body[]): void {
    const sf = this.steelFoundry;
    const side = sf.magSurgeSide;
    if (sf.magSurgeActiveMs <= 0 || side === 0) {
      for (const [bId, dwell] of sf.magSurgeDwellByBallMs.entries()) {
        const next = dwell - fixedDtMs * 2;
        if (next <= 0) sf.magSurgeDwellByBallMs.delete(bId);
        else sf.magSurgeDwellByBallMs.set(bId, next);
      }
      return;
    }

    const dtRatio = fixedDtMs / 16.666;
    const coilX = side === -1 ? 26 : 334;
    const nearWallBalls = new Set<number>();
    this.steelMagSparkCooldownMs -= fixedDtMs;

    for (const bBody of activeBalls) {
      // Stronger curved lateral magnetic pull (0.24 P1 / 0.28 P2 accel per step)
      const dyToCoil = 352 - bBody.position.y;
      const vertCurl = Math.max(-0.03, Math.min(0.03, dyToCoil * 0.00035));
      const magAccel = this.boss.enraged ? 0.28 : 0.24;
      const nextVx = bBody.velocity.x + side * magAccel * dtRatio;
      const nextVy = bBody.velocity.y + vertCurl * dtRatio;
      Matter.Body.setVelocity(bBody, { x: nextVx, y: nextVy });

      if (this.steelMagSparkCooldownMs <= 0 && Math.abs(bBody.position.y - 352) < 160) {
        this.spawnSteelStream(
          coilX,
          352,
          bBody.position.x,
          bBody.position.y,
          '#72D9E6',
          '#E6FAFF',
          1.8,
          170,
          side * -14,
        );
      }

      const nearWall =
        (side === -1 && bBody.position.x < 48) || (side === 1 && bBody.position.x > 312);
      if (nearWall) {
        nearWallBalls.add(bBody.id);
        const nextDwell = (sf.magSurgeDwellByBallMs.get(bBody.id) ?? 0) + fixedDtMs;
        if (nextDwell >= 650) {
          // 650ms wall-dwell anti-stall release so balls never stick to walls
          const ejectX = -side * Math.max(7.2, Math.abs(bBody.velocity.x) * 0.75);
          const ejectY = Math.min(-4.8, bBody.velocity.y - 3.2);
          Matter.Body.setVelocity(bBody, { x: ejectX, y: ejectY });
          this.spawnSteelRing(bBody.position.x, bBody.position.y, 10, 46, '#72D9E6', 280);
          this.spawnSparks(bBody.position.x, bBody.position.y, 8, '#72D9E6', '#F0A848');
          sf.magSurgeDwellByBallMs.set(bBody.id, 0);
        } else {
          sf.magSurgeDwellByBallMs.set(bBody.id, nextDwell);
        }
      }
    }

    if (this.steelMagSparkCooldownMs <= 0) {
      this.steelMagSparkCooldownMs = 170;
    }

    for (const [bId, dwell] of sf.magSurgeDwellByBallMs.entries()) {
      if (!nearWallBalls.has(bId)) {
        const next = dwell - fixedDtMs * 2;
        if (next <= 0) sf.magSurgeDwellByBallMs.delete(bId);
        else sf.magSurgeDwellByBallMs.set(bId, next);
      }
    }
  }

  private triggerSteelAnvilEmblem(pillar: BossArenaPillar, shattered: boolean): void {
    const sf = this.steelFoundry;
    const isLeft = pillar.id === 'left';
    if (isLeft) {
      sf.leftAnvilMs = shattered ? 680 : 480;
      sf.leftWallMs = Math.max(sf.leftWallMs, 520);
      sf.studFlashMs[0] = Math.max(sf.studFlashMs[0], 380);
    } else {
      sf.rightAnvilMs = shattered ? 680 : 480;
      sf.rightWallMs = Math.max(sf.rightWallMs, 520);
      sf.studFlashMs[2] = Math.max(sf.studFlashMs[2], 380);
    }
    sf.bossOverloadMs = Math.max(sf.bossOverloadMs, shattered ? 560 : 340);

    const stud = STEEL_WALL_STUDS[isLeft ? 0 : 2];
    this.spawnSteelStream(pillar.x, pillar.y, stud.x, stud.y, '#72D9E6', '#E6FAFF', 2.0, 260, 8);
    this.spawnSteelStream(
      pillar.x,
      pillar.y,
      this.boss.x,
      this.boss.y,
      '#F0A848',
      '#FFE4A3',
      shattered ? 3.2 : 2.4,
      shattered ? 440 : 340,
      isLeft ? -16 : 16,
    );
    if (shattered) {
      this.spawnSteelStream(
        pillar.x,
        pillar.y,
        this.boss.x,
        this.boss.y - 10,
        '#72D9E6',
        '#FFFFFF',
        2.4,
        380,
        isLeft ? 20 : -20,
      );
      this.spawnSteelRing(pillar.x, pillar.y, 16, 62, '#FFE4A3', 360);
      this.spawnSteelRing(pillar.x, pillar.y, 12, 42, '#72D9E6', 280);
    } else {
      this.spawnSteelRing(pillar.x, pillar.y, 12, 44, '#F0A848', 280);
    }
  }

  private triggerSteelMultiballEruption(): void {
    const sf = this.steelFoundry;
    sf.leftAnvilMs = 700;
    sf.rightAnvilMs = 700;
    sf.leftWallMs = 750;
    sf.rightWallMs = 750;
    sf.bossOverloadMs = 620;
    sf.ventFlareMs[0] = 650;
    sf.ventFlareMs[1] = 650;

    this.spawnSteelRing(54, 512, 10, 60, '#72D9E6', 420);
    this.spawnSteelRing(306, 512, 10, 60, '#72D9E6', 420);
    for (const pil of this.pillars) {
      this.spawnSteelRing(pil.x, pil.y, 14, 58, '#FFE4A3', 360);
      this.spawnSteelStream(pil.x, pil.y, 180, 340, '#F0A848', '#FFE4A3', 2.6, 420, pil.id === 'left' ? -18 : 18);
      this.spawnSteelStream(pil.x, pil.y, this.boss.x, this.boss.y, '#72D9E6', '#FFFFFF', 2.6, 400, 14);
    }
    this.spawnSparks(180, 340, 16, '#F0A848', '#72D9E6');
  }

  private triggerSteelOverloadBurst(cx: number, cy: number, includePillars: boolean): void {
    const sf = this.steelFoundry;
    sf.bossOverloadMs = Math.max(sf.bossOverloadMs, 640);
    sf.leftAnvilMs = Math.max(sf.leftAnvilMs, 540);
    sf.rightAnvilMs = Math.max(sf.rightAnvilMs, 540);
    sf.leftWallMs = Math.max(sf.leftWallMs, 580);
    sf.rightWallMs = Math.max(sf.rightWallMs, 580);

    this.spawnSteelRing(cx, cy, 14, 92, '#F0A848', 420);
    this.spawnSteelRing(cx, cy, 10, 64, '#FF5E3A', 340);
    this.spawnSteelRing(cx, cy, 18, 108, '#72D9E6', 460);
    for (let a = 0; a < 6; a++) {
      const ang = (Math.PI * 2 * a) / 6 + 0.26;
      this.spawnSteelStream(
        cx + Math.cos(ang) * 14,
        cy + Math.sin(ang) * 14,
        cx + Math.cos(ang) * 84,
        cy + Math.sin(ang) * 84,
        a % 2 === 0 ? '#F0A848' : '#72D9E6',
        '#FFE4A3',
        2.6,
        360,
        12,
      );
    }
    this.spawnSparks(cx, cy, 16, '#F0A848', '#FF5E3A');
    if (includePillars) {
      for (const pil of this.pillars) {
        this.spawnSteelStream(cx, cy, pil.x, pil.y, '#F0A848', '#FFE4A3', 2.4, 350, 14);
      }
    }
  }

  private onSteelDeflectorContact(side: 'left' | 'right', ballBody: Matter.Body): void {
    const sf = this.steelFoundry;
    const isLeft = side === 'left';
    sf.studFlashMs[isLeft ? 1 : 3] = Math.max(sf.studFlashMs[isLeft ? 1 : 3], 340);
    if (isLeft) sf.leftWallMs = Math.max(sf.leftWallMs, 380);
    else sf.rightWallMs = Math.max(sf.rightWallMs, 380);

    const bx = ballBody.position.x;
    const by = ballBody.position.y;
    this.spawnSteelRing(bx, by, 6, 30, '#72D9E6', 240);
    const x1 = isLeft ? 18 : 342;
    const x2 = isLeft ? 42 : 318;
    this.spawnSteelStream(x1, 392, x2, 428, '#F0A848', '#FFE4A3', 2.2, 220, 6);
    this.spawnSparks(bx, by, 6, '#F0A848', '#72D9E6');
  }

  private onSteelWallContact(ballBody: Matter.Body): void {
    const bx = ballBody.position.x;
    const by = ballBody.position.y;
    const side: 'left' | 'right' = bx < 180 ? 'left' : 'right';
    const now = this.simTimeMs;
    if (now - this.lastSteelWallFxMs[side] < 140) return;
    this.lastSteelWallFxMs[side] = now;

    const sf = this.steelFoundry;
    if (side === 'left') sf.leftWallMs = Math.max(sf.leftWallMs, 320);
    else sf.rightWallMs = Math.max(sf.rightWallMs, 320);
    const studIdx = side === 'left' ? (by < 395 ? 0 : 1) : by < 395 ? 2 : 3;
    sf.studFlashMs[studIdx] = Math.max(sf.studFlashMs[studIdx], 320);
    this.spawnSteelRing(bx, by, 5, 24, by < 395 ? '#F0A848' : '#72D9E6', 210);
    this.spawnSparks(bx, by, 5, '#F0A848', '#72D9E6');
  }

  /** Helper for headless testing or debug: deterministically showcase Steel Iron Foundry FX & mechanics */
  debugTriggerSteelShowcase(
    mode: 'surge' | 'phase2Surge' | 'burrow' | 'anvilCrack' | 'anvilShatter' | 'slam' | 'guard',
  ): void {
    if (!this.isSteelArena() || this.phase !== 'ACTIVE') return;
    const sf = this.steelFoundry;
    if (mode === 'surge') {
      this.boss.enraged = false;
      this.boss.stunnedMs = 0;
      sf.magSurgeSide = -1;
      sf.magSurgeActiveMs = 1700;
      sf.magSurgeFlipped = false;
      sf.leftWallMs = 1700;
      sf.studFlashMs[0] = 500;
      sf.studFlashMs[1] = 500;
      this.addPop(180, 342, this.config!.phase1AttackLabel, '#72D9E6');
      this.spawnSteelRing(26, 352, 10, 56, '#72D9E6', 380);
      this.spawnSteelStream(26, 352, this.ball.position.x, this.ball.position.y, '#72D9E6', '#E6FAFF', 2.2, 340, 14);
    } else if (mode === 'phase2Surge') {
      this.boss.enraged = true;
      this.boss.stunnedMs = 0;
      sf.magSurgeSide = 1;
      sf.magSurgeActiveMs = 1100;
      sf.magSurgeFlipped = true;
      sf.rightWallMs = 1200;
      sf.studFlashMs[2] = 500;
      sf.studFlashMs[3] = 500;
      this.addPop(180, 342, 'POLARITY FLIP!', '#F2C94C');
      this.spawnSteelRing(334, 352, 10, 62, '#F2C94C', 400);
    } else if (mode === 'burrow') {
      this.boss.enraged = true;
      this.boss.stunnedMs = 0;
      sf.burrowPhase = 'TUNNELING';
      sf.burrowTimerMs = 400;
      sf.burrowStartX = 112;
      sf.burrowStartY = 204;
      sf.burrowTargetX = 248;
      sf.burrowTargetY = 212;
      sf.burrowTrail = [
        { x: 112, y: 204 },
        { x: 132, y: 206 },
        { x: 152, y: 208 },
        { x: 172, y: 209 },
        { x: 192, y: 210 },
      ];
      this.boss.x = 192;
      this.boss.y = 210;
      this.bossBody.collisionFilter.mask = 0;
    } else if (mode === 'anvilCrack') {
      const leftAnvil = this.pillars[0];
      if (!leftAnvil) return;
      leftAnvil.hits = 2;
      leftAnvil.flashMs = 260;
      leftAnvil.recoilMs = 180;
      this.boss.guardActive = false;
      this.boss.stunnedMs = 1800;
      this.addPop(leftAnvil.x, leftAnvil.y - 24, 'RELAY 2/3', '#F2C94C');
      this.triggerSteelAnvilEmblem(leftAnvil, false);
      this.spawnSparks(leftAnvil.x, leftAnvil.y, 12, '#F0A848', '#72D9E6');
    } else if (mode === 'anvilShatter') {
      const leftAnvil = this.pillars[0];
      if (!leftAnvil) return;
      leftAnvil.hits = 0;
      leftAnvil.lit = false;
      leftAnvil.flashMs = 260;
      leftAnvil.recoilMs = 180;
      this.boss.guardActive = false;
      this.boss.stunnedMs = 1800;
      if (this.extraBalls.length < 1) this.spawnExtraBall('left');
      this.multiballTimerMs = 10_000;
      this.addPop(leftAnvil.x, leftAnvil.y - 24, 'RELAY TRIP!', '#FFE4A3');
      this.addPop(180, 326, '2-BALL BUS MULTIBALL!', '#FFE4A3');
      this.triggerSteelAnvilEmblem(leftAnvil, true);
      this.triggerSteelMultiballEruption();
    } else if (mode === 'slam') {
      this.boss.enraged = true;
      this.boss.guardActive = false;
      this.boss.stunnedMs = 0;
      this.boss.exposedMs = 1800;
      this.boss.slamAttackTelegraphMs = 0;
      this.boss.slamAttackSlamMs = 380;
      this.boss.shockwaveRadius = 86;
      this.boss.slamX = this.boss.x;
      this.boss.slamY = this.boss.y + 28;
      this.addPop(this.boss.x, this.boss.y - 56, this.config!.phase2AttackLabel, '#F0A848');
      this.triggerSteelOverloadBurst(this.boss.slamX, this.boss.slamY, true);
    } else {
      this.boss.enraged = false;
      this.boss.stunnedMs = 0;
      this.boss.exposedMs = 0;
      this.boss.guardActive = true;
      sf.magSurgeSide = 0;
      sf.magSurgeActiveMs = 0;
      sf.magSurgeFlipped = false;
      sf.burrowPhase = 'SURFACE';
      sf.burrowTrail = [];
      this.bossBody.collisionFilter.mask = COLLISION_CATEGORY.BALL;
      this.spawnSteelRing(this.boss.x, this.boss.y + 8, 12, 38, '#72D9E6', 300);
    }
  }

  private resetVineGrab(cooldownMs = 4200): void {
    this.vineGrab.phase = 'IDLE';
    this.vineGrab.timerMs = 0;
    this.vineGrab.durationMs = 0;
    this.vineGrab.cooldownMs = cooldownMs;
    this.vineGrab.targetBallId = -1;
    this.vineGrab.tipX = this.boss.x + this.vineGrab.side * 20;
    this.vineGrab.tipY = this.boss.y + 4;
    this.vineGrab.throwAngleRad = 0;
    this.vineGrab.throwSpeed = 0;
  }

  private resetGrassFxState(): void {
    this.grassStreams.length = 0;
    this.grassRings.length = 0;
    const gc = this.grassCanopy;
    gc.leftRuneMs = 0;
    gc.rightRuneMs = 0;
    gc.leftWallMs = 0;
    gc.rightWallMs = 0;
    gc.bossOverloadMs = 0;
    gc.deflectorFlashMs[0] = 0;
    gc.deflectorFlashMs[1] = 0;
    gc.studFlashMs[0] = 0;
    gc.studFlashMs[1] = 0;
    gc.studFlashMs[2] = 0;
    gc.studFlashMs[3] = 0;
    gc.vortexSurgeMs[0] = 0;
    gc.vortexSurgeMs[1] = 0;
    gc.ventFlareMs[0] = 0;
    gc.ventFlareMs[1] = 0;
    gc.vineLashFlashMs = 0;
    this.lastGrassWallFxMs.left = -Infinity;
    this.lastGrassWallFxMs.right = -Infinity;
    this.grassVortexStreamCooldownMs = 0;
  }

  private decayGrassFx(fixedDtMs: number): void {
    for (let i = this.grassStreams.length - 1; i >= 0; i--) {
      this.grassStreams[i].lifeMs -= fixedDtMs;
      if (this.grassStreams[i].lifeMs <= 0) this.grassStreams.splice(i, 1);
    }
    for (let i = this.grassRings.length - 1; i >= 0; i--) {
      this.grassRings[i].lifeMs -= fixedDtMs;
      if (this.grassRings[i].lifeMs <= 0) this.grassRings.splice(i, 1);
    }
    const gc = this.grassCanopy;
    if (gc.leftRuneMs > 0) gc.leftRuneMs = Math.max(0, gc.leftRuneMs - fixedDtMs);
    if (gc.rightRuneMs > 0) gc.rightRuneMs = Math.max(0, gc.rightRuneMs - fixedDtMs);
    if (gc.leftWallMs > 0) gc.leftWallMs = Math.max(0, gc.leftWallMs - fixedDtMs);
    if (gc.rightWallMs > 0) gc.rightWallMs = Math.max(0, gc.rightWallMs - fixedDtMs);
    if (gc.bossOverloadMs > 0) gc.bossOverloadMs = Math.max(0, gc.bossOverloadMs - fixedDtMs);
    if (gc.vineLashFlashMs > 0) gc.vineLashFlashMs = Math.max(0, gc.vineLashFlashMs - fixedDtMs);
    for (let i = 0; i < 2; i++) {
      if (gc.deflectorFlashMs[i] > 0) {
        gc.deflectorFlashMs[i] = Math.max(0, gc.deflectorFlashMs[i] - fixedDtMs);
      }
      if (gc.vortexSurgeMs[i] > 0) {
        gc.vortexSurgeMs[i] = Math.max(0, gc.vortexSurgeMs[i] - fixedDtMs);
      }
      if (gc.ventFlareMs[i] > 0) {
        gc.ventFlareMs[i] = Math.max(0, gc.ventFlareMs[i] - fixedDtMs);
      }
    }
    for (let i = 0; i < 4; i++) {
      if (gc.studFlashMs[i] > 0) {
        gc.studFlashMs[i] = Math.max(0, gc.studFlashMs[i] - fixedDtMs);
      }
    }
  }

  private spawnGrassStream(
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    color: string,
    coreColor: string,
    width: number,
    lifeMs: number,
    arch: number,
  ): void {
    this.grassStreamSeedCounter = (this.grassStreamSeedCounter + 1) % 10000;
    this.grassStreams.push({
      x1,
      y1,
      x2,
      y2,
      color,
      coreColor,
      width,
      lifeMs,
      maxLifeMs: lifeMs,
      seed: this.grassStreamSeedCounter * 43.1 + this.simTimeMs * 0.11,
      arch,
    });
    if (this.grassStreams.length > 24) {
      this.grassStreams.splice(0, this.grassStreams.length - 24);
    }
  }

  private spawnGrassRing(
    x: number,
    y: number,
    startR: number,
    maxR: number,
    color: string,
    lifeMs: number,
  ): void {
    this.grassRings.push({ x, y, startR, maxR, color, lifeMs, maxLifeMs: lifeMs });
    if (this.grassRings.length > 18) {
      this.grassRings.splice(0, this.grassRings.length - 18);
    }
  }

  private triggerGrassRuneEmblem(pillar: BossArenaPillar): void {
    const gc = this.grassCanopy;
    const isLeft = pillar.id === 'left';
    if (isLeft) {
      gc.leftRuneMs = 580;
      gc.leftWallMs = Math.max(gc.leftWallMs, 520);
      gc.studFlashMs[0] = Math.max(gc.studFlashMs[0], 380);
    } else {
      gc.rightRuneMs = 580;
      gc.rightWallMs = Math.max(gc.rightWallMs, 520);
      gc.studFlashMs[2] = Math.max(gc.studFlashMs[2], 380);
    }
    gc.bossOverloadMs = Math.max(gc.bossOverloadMs, 420);

    this.spawnGrassStream(pillar.x, pillar.y, this.boss.x, this.boss.y, '#8CE673', '#FFFFFF', 2.8, 420, isLeft ? -16 : 16);
    this.spawnGrassStream(pillar.x, pillar.y, this.boss.x, this.boss.y - 10, '#F2C94C', '#FFF6B8', 2.2, 360, isLeft ? 22 : -22);
    const stud = GRASS_WALL_STUDS[isLeft ? 0 : 2];
    this.spawnGrassStream(pillar.x, pillar.y, stud.x, stud.y, '#8CE673', '#FFFFFF', 1.8, 280, 6);

    this.spawnGrassRing(pillar.x, pillar.y, 16, 56, '#8CE673', 340);
    this.spawnGrassRing(pillar.x, pillar.y, 12, 38, '#F2C94C', 260);
  }

  private triggerGrassMultiballBloom(): void {
    const gc = this.grassCanopy;
    gc.leftRuneMs = 700;
    gc.rightRuneMs = 700;
    gc.leftWallMs = 750;
    gc.rightWallMs = 750;
    gc.ventFlareMs[0] = 650;
    gc.ventFlareMs[1] = 650;
    gc.bossOverloadMs = 600;

    this.spawnGrassRing(54, 512, 10, 60, '#8CE673', 420);
    this.spawnGrassRing(296, 502, 10, 60, '#8CE673', 420);
    for (const pil of this.pillars) {
      this.spawnGrassRing(pil.x, pil.y, 14, 58, '#FFE885', 360);
      this.spawnGrassStream(pil.x, pil.y, 180, 340, '#8CE673', '#FFE885', 2.4, 420, pil.id === 'left' ? -18 : 18);
      this.spawnGrassStream(pil.x, pil.y, this.boss.x, this.boss.y, '#F2C94C', '#FFFFFF', 2.6, 400, 14);
    }
    this.spawnSparks(180, 340, 14, '#8CE673', '#FFE885');
  }

  private triggerGrassOverloadBurst(cx: number, cy: number, includePillars: boolean): void {
    const gc = this.grassCanopy;
    gc.bossOverloadMs = Math.max(gc.bossOverloadMs, 600);
    gc.leftRuneMs = Math.max(gc.leftRuneMs, 520);
    gc.rightRuneMs = Math.max(gc.rightRuneMs, 520);
    gc.leftWallMs = Math.max(gc.leftWallMs, 560);
    gc.rightWallMs = Math.max(gc.rightWallMs, 560);

    this.spawnGrassRing(cx, cy, 14, 86, '#FFE885', 400);
    this.spawnGrassRing(cx, cy, 10, 60, '#8CE673', 320);
    for (let a = 0; a < 6; a++) {
      const ang = (Math.PI * 2 * a) / 6 + 0.3;
      this.spawnGrassStream(
        cx + Math.cos(ang) * 14,
        cy + Math.sin(ang) * 14,
        cx + Math.cos(ang) * 78,
        cy + Math.sin(ang) * 78,
        a % 2 === 0 ? '#FFE885' : '#8CE673',
        '#FFFFFF',
        2.5,
        360,
        12,
      );
    }
    if (includePillars) {
      for (const pil of this.pillars) {
        this.spawnGrassStream(cx, cy, pil.x, pil.y, '#8CE673', '#FFE885', 2.2, 340, 14);
      }
    }
  }

  private onGrassDeflectorContact(side: 'left' | 'right', ballBody: Matter.Body): void {
    const gc = this.grassCanopy;
    const isLeft = side === 'left';
    gc.deflectorFlashMs[isLeft ? 0 : 1] = 340;
    gc.studFlashMs[isLeft ? 1 : 3] = Math.max(gc.studFlashMs[isLeft ? 1 : 3], 320);
    if (isLeft) gc.leftWallMs = Math.max(gc.leftWallMs, 380);
    else gc.rightWallMs = Math.max(gc.rightWallMs, 380);

    const bx = ballBody.position.x;
    const by = ballBody.position.y;
    this.spawnGrassRing(bx, by, 6, 28, '#8CE673', 240);
    const x1 = isLeft ? 18 : 342;
    const x2 = isLeft ? 42 : 318;
    this.spawnGrassStream(x1, 392, x2, 428, '#8CE673', '#FFE885', 2.1, 220, 6);
    this.spawnSparks(bx, by, 6, '#8CE673', '#FFE885');
  }

  private onGrassWallContact(ballBody: Matter.Body): void {
    const bx = ballBody.position.x;
    const by = ballBody.position.y;
    const side: 'left' | 'right' = bx < 180 ? 'left' : 'right';
    const now = this.simTimeMs;
    if (now - this.lastGrassWallFxMs[side] < 140) return;
    this.lastGrassWallFxMs[side] = now;

    const gc = this.grassCanopy;
    if (side === 'left') gc.leftWallMs = Math.max(gc.leftWallMs, 320);
    else gc.rightWallMs = Math.max(gc.rightWallMs, 320);
    const studIdx = side === 'left' ? (by < 395 ? 0 : 1) : by < 395 ? 2 : 3;
    gc.studFlashMs[studIdx] = Math.max(gc.studFlashMs[studIdx], 300);
    this.spawnGrassRing(bx, by, 5, 22, '#8CE673', 200);
    this.spawnSparks(bx, by, 4, '#8CE673', '#FFE885');
  }

  private updateVineGrab(fixedDtMs: number): void {
    const vg = this.vineGrab;
    const b = this.boss;
    const tempoScale = this.getBossTempoScale();
    const activeBalls = this.getActiveBalls();

    if (vg.phase === 'IDLE') {
      vg.tipX = b.x + vg.side * 20;
      vg.tipY = b.y + 4;
      if (b.stunnedMs <= 0 && b.slamAttackTelegraphMs <= 0 && b.slamAttackSlamMs <= 0) {
        vg.cooldownMs -= fixedDtMs;
        if (vg.cooldownMs <= 0) {
          let bestBall: Matter.Body | null = null;
          let bestDist = Infinity;
          for (const ballBody of activeBalls) {
            if (ballBody.position.y > 120 && ballBody.position.y < 460) {
              const d = Math.hypot(ballBody.position.x - b.x, ballBody.position.y - b.y);
              if (d < bestDist) {
                bestDist = d;
                bestBall = ballBody;
              }
            }
          }
          if (bestBall) {
            vg.phase = 'TELEGRAPH';
            vg.durationMs = 420;
            vg.timerMs = 420;
            vg.targetBallId = bestBall.id;
            vg.side = bestBall.position.x < b.x ? -1 : 1;
            vg.tipX = b.x + vg.side * 22;
            vg.tipY = b.y + 4;
            this.grassCanopy.vineLashFlashMs = 420;
            this.addPop(b.x, b.y - 48, 'FIBER TETHER!', '#8CE673');
            this.spawnGrassRing(b.x + vg.side * 22, b.y + 4, 8, 30, '#8CE673', 280);
            this.callbacks.onPowerSlamTelegraph();
          } else {
            vg.cooldownMs = 500;
          }
        }
      }
      return;
    }

    const target = activeBalls.find((ballBody) => ballBody.id === vg.targetBallId) ?? null;

    if (vg.phase === 'TELEGRAPH') {
      if (b.stunnedMs > 0 || !target) {
        this.resetVineGrab(2000);
        return;
      }
      vg.timerMs -= fixedDtMs;
      const pulse = Math.sin(this.simTimeMs * 0.03) * 4;
      vg.tipX = b.x + vg.side * (24 + pulse);
      vg.tipY = b.y + 4 + Math.cos(this.simTimeMs * 0.025) * 3;
      if (vg.timerMs <= 0) {
        if (target.position.y >= 490) {
          vg.phase = 'RETRACTING';
          vg.durationMs = 220;
          vg.timerMs = 220;
          vg.cooldownMs = 3500;
        } else {
          vg.phase = 'EXTENDING';
          vg.durationMs = 150;
          vg.timerMs = 150;
        }
      }
      return;
    }

    if (vg.phase === 'EXTENDING') {
      if (b.stunnedMs > 0 || !target) {
        vg.phase = 'RETRACTING';
        vg.durationMs = 220;
        vg.timerMs = 220;
        vg.cooldownMs = 3500;
        return;
      }
      vg.timerMs -= fixedDtMs;
      const t = Math.max(0, Math.min(1, 1 - vg.timerMs / Math.max(1, vg.durationMs)));
      const sx = b.x + vg.side * 22;
      const sy = b.y + 4;
      vg.tipX = sx + (target.position.x - sx) * t;
      vg.tipY = sy + (target.position.y - sy) * t;
      if (vg.timerMs <= 0) {
        vg.phase = 'HOLDING';
        vg.durationMs = 500;
        vg.timerMs = 500;
        vg.holdAnchorX = Math.max(48, Math.min(312, b.x + vg.side * 44));
        vg.holdAnchorY = Math.max(156, Math.min(410, b.y + 32));
        Matter.Body.setPosition(target, { x: vg.holdAnchorX, y: vg.holdAnchorY });
        Matter.Body.setVelocity(target, { x: 0, y: 0 });
        Matter.Body.setAngularVelocity(target, 0);
        vg.tipX = vg.holdAnchorX;
        vg.tipY = vg.holdAnchorY;
        this.addPop(vg.holdAnchorX, vg.holdAnchorY - 18, 'GRABBED!', '#FFE885');
        this.spawnSparks(vg.holdAnchorX, vg.holdAnchorY, 8, '#8CE673', '#FFE885');
        this.callbacks.onHaptic(18);
        this.callbacks.onShake(1.8, 90);
      }
      return;
    }

    if (vg.phase === 'HOLDING') {
      if (b.stunnedMs > 0 || !target) {
        if (target) {
          Matter.Body.setVelocity(target, { x: vg.side * 4.5, y: -5.0 });
        }
        vg.phase = 'RETRACTING';
        vg.durationMs = 220;
        vg.timerMs = 220;
        vg.cooldownMs = 3500;
        return;
      }

      vg.timerMs -= fixedDtMs;
      let ax = Math.max(44, Math.min(316, b.x + vg.side * 44));
      let ay = Math.max(152, Math.min(410, b.y + 32));

      // Push safe anchor clear of boss & pillars
      const bossMin = b.radius + BALL_CONFIG.radius + 6;
      const bdx = ax - b.x;
      const bdy = ay - b.y;
      const bDist = Math.hypot(bdx, bdy) || 1;
      if (bDist < bossMin) {
        ax = b.x + (bdx / bDist) * bossMin;
        ay = b.y + (bdy / bDist) * bossMin;
      }
      for (const pil of this.pillars) {
        const pilMin = pil.radius + BALL_CONFIG.radius + 6;
        const pdx = ax - pil.x;
        const pdy = ay - pil.y;
        const pDist = Math.hypot(pdx, pdy) || 1;
        if (pDist < pilMin) {
          ax = pil.x + (pdx / pDist) * pilMin;
          ay = pil.y + (pdy / pDist) * pilMin;
        }
      }
      ax = Math.max(44, Math.min(316, ax));
      ay = Math.max(152, Math.min(410, ay));

      const jitterX = Math.sin(this.simTimeMs * 0.045) * 3.5;
      const jitterY = Math.cos(this.simTimeMs * 0.052) * 3.5;
      vg.holdAnchorX = ax;
      vg.holdAnchorY = ay;
      vg.tipX = ax + jitterX;
      vg.tipY = ay + jitterY;

      Matter.Body.setPosition(target, { x: vg.tipX, y: vg.tipY });
      Matter.Body.setVelocity(target, { x: 0, y: 0 });
      Matter.Body.setAngularVelocity(target, 0);

      if (vg.timerMs <= 0) {
        // Random safe throw across 304° fan strictly excluding [68°, 112°] drain cone
        const deg = 118 + Math.random() * 304;
        const normDeg = ((deg % 360) + 360) % 360;
        const rad = normDeg * DEG_TO_RAD;
        const spd = 10.5 + Math.random() * 4.3;

        let rx = Math.max(34, Math.min(326, vg.tipX));
        let ry = Math.max(145, Math.min(440, vg.tipY));
        const rbdx = rx - b.x;
        const rbdy = ry - b.y;
        const rbDist = Math.hypot(rbdx, rbdy) || 1;
        if (rbDist < bossMin) {
          rx = b.x + (rbdx / rbDist) * bossMin;
          ry = b.y + (rbdy / rbDist) * bossMin;
        }
        for (const pil of this.pillars) {
          const pilMin = pil.radius + BALL_CONFIG.radius + 6;
          const rpdx = rx - pil.x;
          const rpdy = ry - pil.y;
          const rpDist = Math.hypot(rpdx, rpdy) || 1;
          if (rpDist < pilMin) {
            rx = pil.x + (rpdx / rpDist) * pilMin;
            ry = pil.y + (rpdy / rpDist) * pilMin;
          }
        }
        rx = Math.max(34, Math.min(326, rx));
        ry = Math.max(145, Math.min(440, ry));

        const vx = Math.cos(rad) * spd;
        const vy = Math.sin(rad) * spd;
        Matter.Body.setPosition(target, { x: rx, y: ry });
        Matter.Body.setVelocity(target, { x: vx, y: vy });
        vg.throwAngleRad = rad;
        vg.throwSpeed = spd;
        vg.lastThrowHistory.push({ vx, vy, speed: spd, angleDeg: normDeg });
        if (vg.lastThrowHistory.length > 50) vg.lastThrowHistory.shift();

        this.addPop(rx, ry - 18, 'FLUNG!', '#8CE673');
        this.spawnGrassRing(rx, ry, 10, 44, '#FFE885', 300);
        this.spawnGrassStream(b.x + vg.side * 20, b.y + 4, rx, ry, '#8CE673', '#FFE885', 2.6, 260, 12);
        this.spawnSparks(rx, ry, 12, '#8CE673', '#FFE885');
        this.callbacks.onPowerSlamSlam();
        this.callbacks.onShake(2.4, 130);
        this.callbacks.onHaptic(22);

        vg.phase = 'RETRACTING';
        vg.durationMs = 220;
        vg.timerMs = 220;
        vg.cooldownMs = Math.round((b.enraged ? 4600 : 5600) / tempoScale);
      }
      return;
    }

    if (vg.phase === 'RETRACTING') {
      vg.timerMs -= fixedDtMs;
      const t = Math.max(0, Math.min(1, 1 - vg.timerMs / Math.max(1, vg.durationMs)));
      const endX = b.x + vg.side * 20;
      const endY = b.y + 4;
      vg.tipX += (endX - vg.tipX) * t;
      vg.tipY += (endY - vg.tipY) * t;
      if (vg.timerMs <= 0) {
        vg.phase = 'IDLE';
        vg.timerMs = 0;
        vg.targetBallId = -1;
      }
    }
  }

  private addPop(x: number, y: number, text: string, color: string): void {
    this.floatingPops.push({ x, y, text, color, lifeMs: 950, maxLifeMs: 950 });
  }

  private spawnSparks(x: number, y: number, count: number, colorA: string, colorB: string): void {
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.45;
      const spd = 2.4 + Math.random() * 4.2;
      this.sparks.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        color: i % 2 === 0 ? colorA : colorB,
        size: 1.8 + Math.random() * 1.6,
        lifeMs: 260 + Math.random() * 160,
        maxLifeMs: 420,
      });
    }
    if (this.sparks.length > 48) {
      this.sparks.splice(0, this.sparks.length - 48);
    }
  }
}
