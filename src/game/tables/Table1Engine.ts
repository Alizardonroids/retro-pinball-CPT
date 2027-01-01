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
  WORLD_WIDTH,
} from '../../config/constants';
import type { PinballTargetKind } from '../../config/cptConfig';
import { PALETTE } from '../../config/palette';
import type { MissionFeatureAnchor } from '../../render/MissionBeaconRenderer';
import {
  createBallRoll,
  resetBallRoll,
  stepBallRoll,
  type BallRollOrientation,
} from '../BallRoll';
import { getBossArenaConfig, type BossArenaTableId } from '../BossArenaConfig';
import { BossArenaEngine, type BossArenaResult } from '../BossArenaEngine';
import type { Camera } from '../Camera';
import { CATCH_PATROL_BOUNDS, initCatchPatrol, stepCatchPatrol } from '../CatchPatrol';
import { getUpgradableCandidates } from '../UpgradeSystem';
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
import type {
  BallColorTheme,
  BumperEntity,
  CaptureModePhase,
  DropTargetEntity,
  FlipperEntity,
  PlungerState,
  RampPathPoint,
  SideKickerEntity,
  RolloverLaneEntity,
  SlingshotEntity,
  SpinnerEntity,
  TelemetrySnapshot,
  TopLanePostEntity,
  TuningConfig,
  Vec2,
  Table1SpecimenId,
} from '../types';
import { TABLE1_SPECIMEN_BY_ID } from '../Table1CompendiumData';

const DEG_TO_RAD = Math.PI / 180;

export interface StaticWallSegment {
  x: number;
  y: number;
  width: number;
  height: number;
  angle: number;
  kind: 'wall' | 'guide' | 'apron' | 'plunger-divider' | 'target-backing';
}

export interface WhirlpoolBonusOption {
  readonly id:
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
  readonly label: string;
  readonly shortLabel: string;
  readonly color: string;
}

export const WHIRLPOOL_EVO_OPTION: WhirlpoolBonusOption = {
  id: 'evoMode',
  label: 'UPG MODE!',
  shortLabel: 'UPG',
  color: '#E07A2E',
};

export const WHIRLPOOL_ROULETTE_OPTIONS: readonly WhirlpoolBonusOption[] = [
  { id: 'jackpot', label: '+5000 PTS', shortLabel: '5K', color: '#E04E31' },
  { id: 'credits', label: '+350P HAUL', shortLabel: '350P', color: '#E0A82E' },
  { id: 'ballUpgrade', label: 'BALL UP!', shortLabel: 'UP', color: '#2F78C4' },
  { id: 'ballSaver', label: 'SAVER MAX', shortLabel: 'SVR', color: '#39A3B0' },
  { id: 'hydroFull', label: 'CHARGE 100%', shortLabel: 'CHG', color: '#399968' },
  { id: 'extraBall', label: '+1 BALL!', shortLabel: '1UP', color: '#8F54D9' },
  { id: 'catchMode', label: 'CAPTURE MODE!', shortLabel: 'IDX', color: '#D6457A' },
  { id: 'itemShop', label: 'ARMORY!', shortLabel: 'ARM', color: '#2455A6' },
  { id: 'abyssalBoss', label: 'C2 BOSS!', shortLabel: 'BOSS', color: '#8E38B8' },
] as const;

export interface ActiveBerryEntity {
  kind: 'oran' | 'pecha' | 'sitrus';
  name: string;
  x: number;
  y: number;
  spawnAnimMs: number;
  bobPhase: number;
}

const BERRY_SEQUENCE: readonly { kind: ActiveBerryEntity['kind']; name: string }[] = [
  { kind: 'oran', name: 'PCAP PACKET' },
  { kind: 'pecha', name: 'IOC TOKEN' },
  { kind: 'sitrus', name: 'SIEM LOG' },
];

const BERRY_SPAWN_SPOTS: readonly { x: number; y: number }[] = [
  { x: 108, y: 405 },
  { x: 162, y: 396 },
  { x: 224, y: 416 },
  { x: 112, y: 492 },
  { x: 212, y: 496 },
  { x: 161, y: 556 },
  { x: 118, y: 584 },
  { x: 206, y: 584 },
  { x: 145, y: 306 },
  { x: 248, y: 274 },
];

export class Table1Engine {
  readonly engine: Matter.Engine;
  readonly world: Matter.World;
  readonly ball: Matter.Body;

  readonly tuning: TuningConfig = { ...DEFAULT_TUNING };

  readonly bumpers: BumperEntity[] = [];
  readonly slingshots: SlingshotEntity[] = [];
  readonly reefKickers: SideKickerEntity[] = [];
  readonly dropTargets: DropTargetEntity[] = [];
  readonly topLanes: RolloverLaneEntity[] = [];
  readonly topLanePosts: TopLanePostEntity[] = [];
  readonly bottomLanes: RolloverLaneEntity[] = [];
  readonly staticWallVisuals: StaticWallSegment[] = [];
  readonly archPoints: Vec2[] = [];
  readonly rampPath: RampPathPoint[] = [];
  readonly itemShopBranchPath: RampPathPoint[] = [];

  leftFlipper!: FlipperEntity;
  rightFlipper!: FlipperEntity;
  upperLeftFlipper!: FlipperEntity;
  upperRightFlipper!: FlipperEntity;
  spinner!: SpinnerEntity;

  plungerGateBody!: Matter.Body;
  plungerGateOpen = true;
  readonly plungerGate = {
    openProgress: 1, // 1 = pivoted open along divider, 0 = snapped shut across chute
    snapRecoilMs: 0,
    flashMs: 0,
    eyeBlinkMs: 0,
  };
  readonly rescueBoost = {
    launchedOnce: false, // true after a plunger release while ball remains in chute
    armed: false,        // true when a weak-launched ball peaks & falls back down inside chute
    orbActive: false,    // true while glowing dark-indigo ink orb is flying up the chute
    orbX: BALL_CONFIG.spawnX as number,
    orbY: 750,
    orbVy: -26,
    trail: [] as { x: number; y: number; r: number; alpha: number }[],
    splatMs: 0,          // >0 during mid-air ink-splat ring explosion
    splatX: BALL_CONFIG.spawnX as number,
    splatY: 420,
    recoilMs: 0,         // Octillery cannon firing puff/recoil animation
  };
  readonly bossArena: BossArenaEngine;
  boss1CoreSpawnCount = 0;
  private rouletteBossArenaQueued = false;
  private lastPlungerGateHitMs = -Infinity;
  plungerTipBody!: Matter.Body;
  centerPinBody!: Matter.Body;
  readonly centerPin = { x: 161, y: 822, radius: 4, flashMs: 0 };
  readonly kickbacks = [
    { side: 'left' as const, x: 26, y: 766, width: 24, height: 18, flashMs: 0, upgradeFlashMs: 0 },
    { side: 'right' as const, x: 296, y: 766, width: 24, height: 18, flashMs: 0, upgradeFlashMs: 0 },
  ];
  readonly itemShop = {
    x: 274,
    y: 146,
    width: 68,
    height: 54,
    gateX: 242,
    gateY: 148,
    chestOpenProgress: 0,
    flashMs: 0,
    recoilMs: 0,
    cannonPhase: 'IDLE' as 'IDLE' | 'AIMING' | 'RETRACTING',
    cannonTimerMs: 0,
    cannonExtend: 0,
    cannonRecoil: 0,
    cannonMuzzleFlashMs: 0,
    cannonBallHeld: false,
  };
  readonly underwaterCave = {
    x: 124,
    y: 292,
    phase: 'IDLE' as 'IDLE' | 'SWALLOWING' | 'CAVETARGET_EMERGE' | 'CAVETARGET_RETREAT',
    timerMs: 0,
    ballInCave: false,
    ballDepth: 0,
    caveTargetProgress: 0,
    caveTargetClawThrust: 0,
    caveTargetHits: 0, // 0..3; 3rd hit summons Boss1Core!
    flashMs: 0,
  };
  readonly boss1Core = {
    phase: 'IDLE' as 'IDLE' | 'EMERGING' | 'ACTIVE' | 'RETREATING',
    timerMs: 0,
    x: 124,
    y: 294,
    emergeProgress: 0,
    wavePhase: 0,
    hitAwarded: false,
    flashMs: 0,
  };
  readonly sideBossA = {
    active: false,
    isVariant: false,
    headU: 0,
    bodyLenU: 0.62,
    hitAwarded: false,
    flashMs: 0,
    wavePhase: 0,
  };
  readonly holeTargetCove = {
    phase: 'IDLE' as 'IDLE' | 'SWALLOWING' | 'HOLETARGET_PUSH' | 'HOLETARGET_RETREAT',
    holeIndex: -1,
    timerMs: 0,
    ballInHole: false,
    ballDepth: 0,
    pushProgress: 0,
    flashMs: 0,
    exitMode: 'side' as 'side' | 'top',
    topHoleX: 294,
    topHoleY: 344,
  };
  private lastHoleTargetHoleEjectMs = -Infinity;
  private reefSideBossAGuard: Matter.Body | null = null;
  private rampGateLeftCheekBody: Matter.Body | null = null;
  private rampGateRightCheekBody: Matter.Body | null = null;
  readonly whirlpool = {
    x: 161,
    y: 466,
    phase: 'IDLE' as 'IDLE' | 'ACTIVE' | 'SUCKING' | 'ROULETTE' | 'REVEAL' | 'SPITTING',
    timerMs: 0,
    spinPhase: 0,
    ballCaptured: false,
    ballDepth: 0,
    suckStartRadius: 28,
    suckStartAngle: 0,
    wheelAngle: -Math.PI / 2,
    wheelVel: 0,
    brakeUsed: false,
    startWheelAngle: -Math.PI / 2,
    targetWheelAngle: -Math.PI / 2,
    selectedIndex: 0,
    currentIndex: 0,
    rewardAwarded: false,
    flashMs: 0,
  };
  readonly catchMode = {
    x: 176,
    y: 468,
    vx: 58,
    patrolPhase: 0,
    phase: 'IDLE' as CaptureModePhase,
    speciesId: null as Table1SpecimenId | null,
    isVariant: false,
    alreadyCaught: false,
    hits: 0,
    isRetry: false,
    timeRemainingMs: 0,
    durationMs: GAME_RULES.CAPTURE_MODE_DURATION_MS as number,
    phaseTimerMs: 0,
    wobbleCount: 0,
    wobblesDone: 0,
    willCatch: false,
    usedMartTier4Ball: false,
    catchBallTheme: BALL_COLOR_THEMES[0] as BallColorTheme,
    wobbleAngle: 0,
    ballCaptured: false,
    flashMs: 0,
    recoilMs: 0,
    queuedStart: false,
  };
  readonly miniTargetA = {
    x: 88,
    y: 434,
    radius: 9.5,
    hits: 0, // 0..3; 3rd hit summons MiniBossA!
    flashMs: 0,
    recoilMs: 0,
  };
  readonly frenzyTarget = {
    x: 222,
    y: 224,
    radius: 10.5,
    hits: 0, // 0..3; 3rd hit triggers Psychic Fangs chomp & 12s 2X Dazzling Frenzy!
    phase: 'IDLE' as 'IDLE' | 'CHOMPING' | 'SPITTING',
    phaseTimerMs: 0,
    ballCaptured: false,
    flashMs: 0,
    recoilMs: 0,
    jawSnapMs: 0,
    prismWaveMs: 0,
  };
  readonly miniBossA = {
    phase: 'IDLE' as 'IDLE' | 'EMERGING' | 'WAITING' | 'RETREATING',
    timerMs: 0,
    waitDurationMs: 5000,
    emergeProgress: 0,
    wavePhase: 0,
    hits: 0, // Requires 3 hits to upgrade ball & reset!
    hitAwarded: false,
    flashMs: 0,
  };
  readonly skyway = {
    entranceX: 292,
    entranceY: 294,
    diverterX: 60.5,
    diverterY: 81.0,
    active: false,
    stage: 'IDLE' as 'IDLE' | 'ENTRY' | 'BRANCH',
    branch: 'bumper' as 'flipper' | 'bumper',
    diverterRoute: 'bumper' as 'flipper' | 'bumper',
    u: 0, // 0..1 along current spline segment
    // Populated smoothly in buildSkywayRamp() to follow the exact concentric contour of the upper arch
    entryPath: [] as Vec2[],
    flipperPath: [] as Vec2[],
    bumperPath: [] as Vec2[],
    flashMs: 0,
    diverterFlashMs: 0,
    flowPhase: 0,
  };
  readonly tableBoss1Boss = {
    phase: 'IDLE' as 'IDLE' | 'EMERGING' | 'ACTIVE' | 'DEFEATED' | 'RETREATING',
    x: 161,
    y: 535,
    radius: 22,
    dir: 1,
    speed: 44,
    hits: 0,
    maxHits: GAME_RULES.TABLE_BOSS_MAX_HITS,
    timeRemainingMs: 0,
    phaseTimerMs: 0,
    emergeProgress: 0,
    isVariant: false,
    queuedStart: false,
    attackCooldownMs: 2400,
    telegraphMs: 0,
    telegraphTargetX: 161,
    telegraphTargetY: 660,
    flashMs: 0,
    recoilMs: 0,
    wavePhase: 0,
    projectiles: [] as {
      x: number;
      y: number;
      vx: number;
      vy: number;
      radius: number;
      lifeMs: number;
      maxLifeMs: number;
      hitBall: boolean;
    }[],
  };
  miniTargetABody!: Matter.Body;
  frenzyTargetBody!: Matter.Body;
  skywayEntranceSensor!: Matter.Body;
  itemShopGateBody!: Matter.Body;
  itemShopDoorSensor!: Matter.Body;
  underwaterCaveSensor!: Matter.Body;
  rampEntranceSensor!: Matter.Body;
  rampExitSensor!: Matter.Body;
  drainSensor!: Matter.Body;

  readonly plunger: PlungerState = {
    pullRatio: 0,
    visualPullRatio: 0,
    springVelocity: 0,
    isDragging: false,
    restingY: 804,
    maxPullPx: 46,
    blastMs: 0,
    blastPower: 0,
  };

  ballOnRamp = false;
  ballOnItemShopBranch = false;
  private ballSaverAutoLaunchMs = 0;
  private ascentJetSfxPlayed = false;
  private branchJetSfxPlayed = false;
  private descentJetSfxPlayed = false;
  private miniBossAHitThisRamp = false;
  rampClearedApex = false;
  rampElapsedMs = 0;
  dropBankResetTimerMs = 0;
  topLanesResetTimerMs = 0;
  bottomLanesResetTimerMs = 0;
  reefKickersResetTimerMs = 0;
  private onOpenItemShop: (() => void) | null = null;
  private onCloseItemShop: (() => void) | null = null;

  // Visual 3D no-slip rolling state driven by physical ball displacement
  readonly ballRoll: BallRollOrientation = createBallRoll();
  ballRollPhase = 0;
  ballRollAngle = 0;
  private prevBallX: number = BALL_CONFIG.spawnX;
  private prevBallY: number = BALL_CONFIG.spawnY;

  private readonly state: GameState;
  private readonly audio: RetroAudio;
  private readonly camera: Camera;
  readonly rampGateGate = {
    x: 198,
    y: 326,
    berriesCollected: 0,
    berriesRequired: 3,
    mouthOpen: false,
    mouthOpenProgress: 0,
    bounceMs: 0,
    gulpMs: 0,
    unlockFlashMs: 0,
    berryRespawnDelayMs: 0,
    lastSpotIndex: -1,
    activeBerry: null as ActiveBerryEntity | null,
    sideCatchActive: false,
    sideCatchDir: 0 as -1 | 0 | 1,
    sideCatchTimerMs: 0,
    sideTurnMs: 0,
    sideCatchEntrySpeed: 0,
  };

  private drainHandledThisBall = false;
  private simTimeMs = 0;
  private lastBumperHitMs = new Map<number, number>();
  private lastSlingHitMs = new Map<number, number>();
  private lastReefKickerHitMs = new Map<number, number>();
  private consecutiveSlingHits = 0;
  private lastAnySlingHitMs = -Infinity;
  private lastLaneHitMs = new Map<number, number>();
  private lastBottomLaneHitMs = new Map<number, number>();
  private activeTopLaneContacts = new Set<number>();
  private activeBottomLaneContacts = new Set<number>();
  private rouletteItemShopQueued = false;
  private rouletteEvoModeQueued = false;
  private whirlpoolDeferredByCatch = false;
  private whirlpoolDeferredByEvo = false;
  private activeWhirlpoolOptions: readonly WhirlpoolBonusOption[] = WHIRLPOOL_ROULETTE_OPTIONS;
  private lastKickbackHitMs = -Infinity;
  private wasKickbackArmed = false;
  private lastCaveEjectMs = -Infinity;
  private lastRampExitMs = -Infinity;
  private lastMiniTargetAHitMs = -Infinity;
  private lastFrenzyTargetHitMs = -Infinity;
  private lastPirateShipHitMs = -Infinity;
  private lastSideBossAHitMs = -Infinity;
  private lastMiniBossAHitMs = -Infinity;
  private lastCatchHitMs = -Infinity;
  private lastSkywayExitMs = -Infinity;
  private lastTableBoss1HitMs = -Infinity;
  private lastFlipperStrikeMs = new Map<string, number>();
  private lastRampGateBounceMs = -Infinity;
  private lastSpinnerContactMs = -Infinity;
  private spinnerPassChargeScale = 0.5;
  private firstSpinnerPassUsedThisBall = false;
  private nudgeCooldownMs = 0;

  constructor(state: GameState, audio: RetroAudio, camera: Camera) {
    this.state = state;
    this.audio = audio;
    this.camera = camera;

    this.bossArena = new BossArenaEngine({
      onWarp: () => this.audio.playTableBossCue('warp', 'table1'),
      onBossHit: (_dmg, isCrit, x, y) => {
        this.state.addScore(SCORE_VALUES.CAVE_BOSS_HIT, true, x, y, PALETTE.BLUE);
        this.state.shopStore.addCredits(CREDIT_REWARDS.CAVE_BOSS_HIT);
        this.audio.playTableBossCue(isCrit ? 'crit' : 'hit', 'table1');
      },
      onGuardBlock: () => this.audio.playTableBossCue('guardBlock', 'table1'),
      onPillarShatter: () => this.audio.playTableBossCue('pillarShatter', 'table1'),
      onWhirlpoolSpawn: () => this.audio.playTableBossCue('hazardSpawn', 'table1'),
      onPowerSlamTelegraph: () => this.audio.playTableBossCue('telegraph', 'table1'),
      onPowerSlamSlam: () => this.audio.playTableBossCue('slam', 'table1'),
      onFlipperSwing: () => this.audio.playFlipperUp(),
      onFlipperRelease: () => this.audio.playFlipperDown(),
      onCenterPinHit: () => this.audio.playSlingshot(),
      onEnraged: () => {
        this.audio.setBossMusicEnraged(true);
        this.audio.playTableBossCue('enraged', 'table1');
      },
      onDrainPenalty: () => this.audio.playTilt(),
      onVictory: () => this.audio.playTableBossCue('victory', 'table1'),
      onTimeout: () => this.audio.playBallLost(false),
      onExitComplete: (result) => this.handleBossArenaExit(result),
      onShake: (intensity, durationMs) => this.camera.triggerShake(intensity, durationMs),
      onHaptic: (ms) => this.triggerHaptic(ms),
      onNudge: () => this.audio.playNudge(),
    });

    this.engine = Matter.Engine.create({
      gravity: { x: 0, y: this.tuning.gravityY, scale: 0.001 },
      positionIterations: PHYSICS_DEFAULTS.positionIterations,
      velocityIterations: PHYSICS_DEFAULTS.velocityIterations,
    });
    this.world = this.engine.world;

    // Build table geometry
    this.buildOuterWallsAndArch();
    this.buildPlungerLaneAndGate();
    this.buildInlanesOutlanesAndApron();
    this.buildTopRolloverLanes();
    this.buildBottomArcLanes();
    this.buildOutlaneKickbacks();
    this.buildBumpers();
    this.buildSlingshots();
    this.buildReefKickers();
    this.buildSpinner();
    this.buildDropTargets();
    this.buildUpperWireformRamp();
    this.buildSkywayRamp();
    this.buildItemShopKiosk();
    this.buildUnderwaterCave();
    this.buildMiniTargetATarget();
    this.buildFrenzyTargetTarget();
    this.buildFlippers();
    this.buildCenterDrainPin();
    this.buildDrainSensor();

    // Create pinball
    this.ball = Matter.Bodies.circle(
      BALL_CONFIG.spawnX,
      BALL_CONFIG.spawnY,
      BALL_CONFIG.radius,
      {
        label: 'pinball',
        restitution: BALL_CONFIG.restitution,
        friction: BALL_CONFIG.friction,
        frictionAir: BALL_CONFIG.frictionAir,
        frictionStatic: 0.001,
        density: BALL_CONFIG.density,
        slop: 0.01,
        collisionFilter: {
          category: COLLISION_CATEGORY.BALL,
          mask: COLLISION_CATEGORY.WALL | COLLISION_CATEGORY.PLAYFIELD,
        },
      },
    );
    Matter.World.add(this.world, this.ball);

    this.registerCollisionHandlers();
    this.syncHardwareMods();
    this.spawnBallInPlunger();
  }

  setOnOpenItemShop(cb: () => void): void {
    this.onOpenItemShop = cb;
  }

  setOnCloseItemShop(cb: () => void): void {
    this.onCloseItemShop = cb;
  }

  private addStaticSegment(
    x: number,
    y: number,
    width: number,
    height: number,
    angle: number,
    category: number,
    kind: StaticWallSegment['kind'] | 'hidden',
    restitution = 0.45,
    label = 'wall',
  ): Matter.Body {
    const body = Matter.Bodies.rectangle(x, y, width, height, {
      isStatic: true,
      angle,
      restitution,
      friction: 0.004,
      label,
      collisionFilter: {
        category,
        mask: COLLISION_CATEGORY.BALL,
      },
    });
    Matter.World.add(this.world, body);
    if (kind !== 'hidden') {
      this.staticWallVisuals.push({ x, y, width, height, angle, kind });
    }
    return body;
  }

  private addWallBetween(
    p1: Vec2,
    p2: Vec2,
    thickness: number,
    category: number,
    kind: StaticWallSegment['kind'] | 'hidden',
    restitution = 0.45,
    label = 'wall',
  ): Matter.Body {
    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    const len = Math.hypot(dx, dy);
    const cx = (p1.x + p2.x) * 0.5;
    const cy = (p1.y + p2.y) * 0.5;
    const angle = Math.atan2(dy, dx);
    return this.addStaticSegment(cx, cy, len + 2, thickness, angle, category, kind, restitution, label);
  }

  private buildOuterWallsAndArch(): void {
    const WALL = COLLISION_CATEGORY.WALL;
    const wallThickness = 20;

    // Left outer wall (inner face at x = 12)
    this.addStaticSegment(2, 530, wallThickness, 710, 0, WALL, 'wall', 0.4);
    // Right outer wall (inner face at x = 348)
    this.addStaticSegment(358, 530, wallThickness, 710, 0, WALL, 'wall', 0.4);
    // Top cap backup wall above arch
    this.addStaticSegment(WORLD_WIDTH / 2, -10, WORLD_WIDTH + 40, 24, 0, WALL, 'hidden', 0.4);
    // Bottom catch wall below drain sensor
    this.addStaticSegment(WORLD_WIDTH / 2, WORLD_HEIGHT + 24, WORLD_WIDTH + 40, 24, 0, WALL, 'hidden', 0.2);

    // Curved upper arch spanning (12, 180) -> (180, 14) -> (348, 180)
    // Seamless frictionless curve with chord length > max ball step so fast balls glide cleanly without catching seams
    const cx = 180;
    const cy = 180;
    const rx = 168;
    const ry = 166;
    const segments = 36;

    for (let i = 0; i <= segments; i++) {
      const t = Math.PI + (Math.PI * i) / segments;
      this.archPoints.push({
        x: cx + Math.cos(t) * rx,
        y: cy + Math.sin(t) * ry,
      });
    }

    const segThickness = 22;
    for (let i = 0; i < segments; i++) {
      const a = this.archPoints[i];
      const b = this.archPoints[i + 1];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len = Math.hypot(dx, dy);
      const angle = Math.atan2(dy, dx);
      // Outward normal (away from center)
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
          category: WALL,
          mask: COLLISION_CATEGORY.BALL,
        },
      });
      Matter.World.add(this.world, archSeg);
    }
  }

  private buildPlungerLaneAndGate(): void {
    const PLAYFIELD = COLLISION_CATEGORY.PLAYFIELD;

    // Divider wall between main playfield (left face x=310) and plunger lane (right face x=320)
    // Ends at y = 194 so exiting balls ride the outer arch curve smoothly with zero pinch
    this.addStaticSegment(315, 525, 10, 662, 0, PLAYFIELD, 'plunger-divider', 0.4);

    // Rounded top cap on plunger divider so balls never balance on it
    const cap = Matter.Bodies.circle(315, 194, 5, {
      isStatic: true,
      restitution: 0.4,
      collisionFilter: { category: PLAYFIELD, mask: COLLISION_CATEGORY.BALL },
    });
    Matter.World.add(this.world, cap);

    // Plunger floor stopper (moves downward with pullRatio; clears out of way during launch)
    this.plungerTipBody = Matter.Bodies.rectangle(BALL_CONFIG.spawnX, this.plunger.restingY + 8, 26, 12, {
      isStatic: true,
      restitution: 0.15,
      friction: 0.2,
      label: 'plunger-tip',
      collisionFilter: {
        category: PLAYFIELD,
        mask: COLLISION_CATEGORY.BALL,
      },
    });
    Matter.World.add(this.world, this.plungerTipBody);

    // Permanent solid base floor at the bottom of the plunger lane so balls can never drain there
    this.addStaticSegment(BALL_CONFIG.spawnX, 864, 30, 16, 0, PLAYFIELD, 'hidden', 0.15, 'plunger-floor');

    // Open, pinch-free one-way plunger gate right at shooter exit: (315, 194) -> outer arch (345, 148)
    const p1 = { x: 315, y: 194 };
    const p2 = { x: 345, y: 148 };
    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    const len = Math.hypot(dx, dy);
    this.plungerGateBody = Matter.Bodies.rectangle(
      (p1.x + p2.x) * 0.5,
      (p1.y + p2.y) * 0.5,
      len + 4,
      6,
      {
        isStatic: true,
        angle: Math.atan2(dy, dx),
        restitution: 0.35,
        friction: 0,
        label: 'plunger-gate',
        collisionFilter: {
          category: PLAYFIELD,
          mask: 0, // Open while ball is in plunger lane
        },
      },
    );
    Matter.World.add(this.world, this.plungerGateBody);
  }

  private buildInlanesOutlanesAndApron(): void {
    const PLAYFIELD = COLLISION_CATEGORY.PLAYFIELD;

    // Left orbit inner guide wall (frames the spinner lane on x: 12..64)
    this.addWallBetween({ x: 64, y: 244 }, { x: 64, y: 390 }, 7, PLAYFIELD, 'guide', 0.45);
    // Upper-left gentle deflector guide above spinner entrance (leaves generous clearance to upper-left bumper pocket)
    this.addWallBetween({ x: 64, y: 244 }, { x: 76, y: 198 }, 7, PLAYFIELD, 'guide', 0.45);
    // (Upper-right area above the plunger exit is now occupied by the Sunken Pirate Ship Item Shop!)

    // Left inlane/outlane divider (x = 40, y = 626..754 -> 26px inlane & 25px outlane clearance)
    this.addWallBetween({ x: 40, y: 626 }, { x: 40, y: 754 }, 6, PLAYFIELD, 'guide', 0.35);
    // Left inlane feed rail smoothly meeting left flipper pivot (96, 790)
    this.addWallBetween({ x: 40, y: 754 }, { x: FLIPPER_CONFIG.leftPivotX, y: FLIPPER_CONFIG.pivotY }, 8, PLAYFIELD, 'guide', 0.25);

    // Right inlane/outlane divider (mirrored around x = 161 -> x = 282)
    this.addWallBetween({ x: 282, y: 626 }, { x: 282, y: 754 }, 6, PLAYFIELD, 'guide', 0.35);
    // Right inlane feed rail smoothly meeting right flipper pivot (226, 790)
    this.addWallBetween({ x: 282, y: 754 }, { x: FLIPPER_CONFIG.rightPivotX, y: FLIPPER_CONFIG.pivotY }, 8, PLAYFIELD, 'guide', 0.25);

    // Lower aprons channeling drained outlane balls into center drain trough
    this.addWallBetween({ x: 12, y: 794 }, { x: 118, y: 856 }, 12, PLAYFIELD, 'apron', 0.2);
    this.addWallBetween({ x: 310, y: 794 }, { x: 204, y: 856 }, 12, PLAYFIELD, 'apron', 0.2);
  }

  private buildTopRolloverLanes(): void {
    const PLAYFIELD = COLLISION_CATEGORY.PLAYFIELD;
    // Arch-hugging concentric fan matching the top cabinet arch (center 180,180; rx 168, ry 166)
    // Leaves ~49px smooth orbit highway above the tips and generous clearance to pop bumpers below
    const arcCx = 180;
    const arcCy = 180;
    const postAnglesDeg = [230, 247, 264, 281, 298];
    const rOuter = 128;
    const rInner = 104;
    const topRadius = 2.6;
    const botRadius = 3.4;

    // 5 shorter, tapered teardrop coral posts (smooth low-friction rounded caps, no boxy wall rattle)
    for (let i = 0; i < postAnglesDeg.length; i++) {
      const rad = postAnglesDeg[i] * DEG_TO_RAD;
      const cos = Math.cos(rad);
      const sin = Math.sin(rad);
      const topX = arcCx + cos * rOuter;
      const topY = arcCy + sin * rOuter;
      const botX = arcCx + cos * rInner;
      const botY = arcCy + sin * rInner;

      const dx = botX - topX;
      const dy = botY - topY;
      const len = Math.hypot(dx, dy);
      const segAngle = Math.atan2(dy, dx);

      const coreSeg = Matter.Bodies.rectangle((topX + botX) * 0.5, (topY + botY) * 0.5, len, 5.4, {
        isStatic: true,
        angle: segAngle,
        restitution: 0.35,
        friction: 0.02,
        frictionStatic: 0.02,
        label: 'top-lane-post',
        collisionFilter: { category: PLAYFIELD, mask: COLLISION_CATEGORY.BALL },
      });
      const topCap = Matter.Bodies.circle(topX, topY, topRadius, {
        isStatic: true,
        restitution: 0.35,
        friction: 0.02,
        frictionStatic: 0.02,
        label: 'top-lane-post',
        collisionFilter: { category: PLAYFIELD, mask: COLLISION_CATEGORY.BALL },
      });
      const botCap = Matter.Bodies.circle(botX, botY, botRadius, {
        isStatic: true,
        restitution: 0.35,
        friction: 0.02,
        frictionStatic: 0.02,
        label: 'top-lane-post',
        collisionFilter: { category: PLAYFIELD, mask: COLLISION_CATEGORY.BALL },
      });
      Matter.World.add(this.world, [coreSeg, topCap, botCap]);

      this.topLanePosts.push({
        index: i,
        topX,
        topY,
        botX,
        botY,
        angleRad: segAngle,
        topRadius,
        botRadius,
      });
    }

    // 4 circular rollover sensors & pearl medallions spelling B-A-L-L along the curved crown
    const labels = ['ML', 'CL', 'NA', 'HA'];
    const rMid = (rOuter + rInner) * 0.5;
    for (let i = 0; i < labels.length; i++) {
      const midDeg = (postAnglesDeg[i] + postAnglesDeg[i + 1]) * 0.5;
      const midRad = midDeg * DEG_TO_RAD;
      const cx = arcCx + Math.cos(midRad) * rMid;
      const cy = arcCy + Math.sin(midRad) * rMid;
      const sensorRadius = 13;
      const body = Matter.Bodies.circle(cx, cy, sensorRadius, {
        isStatic: true,
        isSensor: true,
        label: `top-lane:${i}`,
        collisionFilter: {
          category: PLAYFIELD,
          mask: COLLISION_CATEGORY.BALL,
        },
      });
      Matter.World.add(this.world, body);
      this.topLanes.push({
        index: i,
        label: labels[i],
        body,
        x: cx,
        y: cy,
        width: sensorRadius * 2,
        height: sensorRadius * 2,
        lit: false,
        flashMs: 0,
        angleRad: midRad + Math.PI * 0.5, // Tangent angle along the top arch
        rippleMs: 0,
      });
    }
  }

  private buildBottomArcLanes(): void {
    const PLAYFIELD = COLLISION_CATEGORY.PLAYFIELD;
    const specs = [
      { label: 'H', x: 26, y: 690 }, // Left outlane
      { label: 'U', x: 56, y: 690 }, // Left inlane
      { label: 'N', x: 266, y: 690 }, // Right inlane
      { label: 'T', x: 296, y: 690 }, // Right outlane
    ];

    specs.forEach((spec, i) => {
      // Span the full 30px vertical rollover slot line (y = 675..705) so grazing or rolling over
      // from either the top or the bottom reliably triggers the A-P-E-X lane
      const width = 22;
      const height = 32;
      const body = Matter.Bodies.rectangle(spec.x, spec.y, width, height, {
        isStatic: true,
        isSensor: true,
        label: `bottom-lane:${i}`,
        collisionFilter: {
          category: PLAYFIELD,
          mask: COLLISION_CATEGORY.BALL,
        },
      });
      Matter.World.add(this.world, body);
      this.bottomLanes.push({
        index: i,
        label: spec.label,
        body,
        x: spec.x,
        y: spec.y,
        width,
        height,
        lit: false,
        flashMs: 0,
      });
    });
  }

  private buildOutlaneKickbacks(): void {
    const PLAYFIELD = COLLISION_CATEGORY.PLAYFIELD;
    for (const kb of this.kickbacks) {
      const sensor = Matter.Bodies.rectangle(kb.x, kb.y, kb.width, kb.height, {
        isStatic: true,
        isSensor: true,
        label: `kickback:${kb.side}`,
        collisionFilter: {
          category: PLAYFIELD,
          mask: COLLISION_CATEGORY.BALL,
        },
      });
      Matter.World.add(this.world, sensor);
    }
  }

  private buildBumpers(): void {
    // Upper-left bumper pocket fed directly by B-A-L-L rollovers & Left Spinner Orbit,
    // leaving the center-upper playfield completely clear for the Center Ramp!
    const specs = [
      { id: 1, x: 108, y: 164, radius: 18, isUpper: true },
      { id: 2, x: 164, y: 158, radius: 18, isUpper: true },
      { id: 3, x: 128, y: 218, radius: 18, isUpper: false },
    ];

    for (const spec of specs) {
      const body = Matter.Bodies.circle(spec.x, spec.y, spec.radius, {
        isStatic: true,
        restitution: PHYSICS_DEFAULTS.bumperRestitution,
        friction: 0.01,
        label: `bumper:${spec.id}`,
        collisionFilter: {
          category: COLLISION_CATEGORY.PLAYFIELD,
          mask: COLLISION_CATEGORY.BALL,
        },
      });
      Matter.World.add(this.world, body);
      this.bumpers.push({
        id: spec.id,
        body,
        x: spec.x,
        y: spec.y,
        radius: spec.radius,
        isUpper: spec.isUpper,
        flashMs: 0,
      });
    }
  }

  private buildSlingshots(): void {
    const createSling = (
      id: number,
      side: 'left' | 'right',
      verts: Vec2[],
      kickNormal: Vec2,
    ): void => {
      const cx = (verts[0].x + verts[1].x + verts[2].x) / 3;
      const cy = (verts[0].y + verts[1].y + verts[2].y) / 3;
      const localVerts = verts.map((v) => ({ x: v.x - cx, y: v.y - cy }));
      const body = Matter.Bodies.fromVertices(cx, cy, [localVerts], {
        isStatic: true,
        restitution: PHYSICS_DEFAULTS.slingshotRestitution,
        friction: 0.01,
        label: `slingshot:${id}`,
        collisionFilter: {
          category: COLLISION_CATEGORY.PLAYFIELD,
          mask: COLLISION_CATEGORY.BALL,
        },
      });
      // Ensure body centroid aligns with intended world vertices
      const actualVerts = body.vertices.map((v) => ({ x: v.x, y: v.y }));
      const offsetX = verts[0].x - actualVerts[0].x;
      const offsetY = verts[0].y - actualVerts[0].y;
      Matter.Body.translate(body, { x: offsetX, y: offsetY });
      Matter.World.add(this.world, body);

      // Smooth rounded corner posts (r = 3.5) at all 3 tips so balls glide cleanly without snagging
      for (const v of verts) {
        const peg = Matter.Bodies.circle(v.x, v.y, 3.5, {
          isStatic: true,
          restitution: 0.45,
          friction: 0.01,
          frictionStatic: 0.01,
          label: 'slingshot-peg',
          collisionFilter: {
            category: COLLISION_CATEGORY.PLAYFIELD,
            mask: COLLISION_CATEGORY.BALL,
          },
        });
        Matter.World.add(this.world, peg);
      }

      this.slingshots.push({
        id,
        side,
        body,
        vertices: verts,
        kickNormal,
        flashMs: 0,
        flexMs: 0,
        chainLevel: 0,
      });
    };

    // Left compact classic arcade slingshot (y = 638..732, x = 72..104, mirrored around x = 161)
    createSling(
      1,
      'left',
      [
        { x: 72, y: 638 },
        { x: 72, y: 714 },
        { x: 104, y: 732 },
      ],
      { x: 0.38, y: -0.925 },
    );

    // Right compact classic arcade slingshot (mirrored cleanly around x = 161)
    createSling(
      2,
      'right',
      [
        { x: 250, y: 638 },
        { x: 218, y: 732 },
        { x: 250, y: 714 },
      ],
      { x: -0.38, y: -0.925 },
    );
  }

  private buildReefKickers(): void {
    const PLAYFIELD = COLLISION_CATEGORY.PLAYFIELD;
    const specs: {
      id: number;
      side: 'left' | 'right';
      x: number;
      y: number;
      angle: number;
      kickNormal: Vec2;
    }[] = [
      {
        // Left angled coral-shield kicker tucked tight on x = 12 below Upper-Left Flipper (clear of Outlane P geyser!)
        id: 1,
        side: 'left',
        x: 18,
        y: 556,
        angle: -0.34,
        kickNormal: { x: Math.cos(-0.34), y: Math.sin(-0.34) }, // up-right into mid-playfield
      },
      {
        // Right angled coral-shield kicker tucked tight on x = 310 below Upper-Right Flipper (deflects Outlane E geyser cleanly past flipper tip!)
        id: 2,
        side: 'right',
        x: 305,
        y: 590,
        angle: 0.28,
        kickNormal: { x: -Math.cos(0.28), y: -Math.sin(0.28) }, // up-left into mid-playfield
      },
    ];

    for (const sp of specs) {
      const width = 9;
      const height = 32;
      const body = Matter.Bodies.rectangle(sp.x, sp.y, width, height, {
        isStatic: true,
        angle: sp.angle,
        chamfer: { radius: 4 },
        restitution: 0.65,
        friction: 0.01,
        frictionStatic: 0.01,
        label: `reef-kicker:${sp.id}`,
        collisionFilter: {
          category: PLAYFIELD,
          mask: COLLISION_CATEGORY.BALL,
        },
      });
      Matter.World.add(this.world, body);

      this.reefKickers.push({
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

  private buildSpinner(): void {
    const x = 38;
    const y = 338;
    const width = 44;
    const body = Matter.Bodies.rectangle(x, y, width, 8, {
      isStatic: true,
      isSensor: true,
      label: 'spinner',
      collisionFilter: {
        category: COLLISION_CATEGORY.PLAYFIELD,
        mask: COLLISION_CATEGORY.BALL,
      },
    });
    Matter.World.add(this.world, body);

    this.spinner = {
      body,
      x,
      y,
      width,
      angleRad: 0,
      angularVelocity: 0,
      accumulatedHalfTurns: 0,
      flashMs: 0,
    };
  }

  private buildDropTargets(): void {
    const PLAYFIELD = COLLISION_CATEGORY.PLAYFIELD;
    const angle = 0.14; // Angled slightly inward toward left flipper
    // Mid-right Coral Reef & 3 HoleTargets (positioned cleanly between Item Shop above and Upper-Right Flipper below)
    const positions = [
      { x: 274, y: 376 },
      { x: 279, y: 412 },
      { x: 284, y: 448 },
    ];

    // Deep low-friction backstop hugging the plunger divider (x = 310) behind the 3 recessed HoleTarget holes,
    // plus rounded low-friction coral ribs between holes so balls can enter empty holes & rebound cleanly!
    const reefBackstop = this.addStaticSegment(307, 414, 6, 112, 0, PLAYFIELD, 'target-backing', 0.58);
    reefBackstop.friction = 0.002;
    reefBackstop.frictionStatic = 0.002;
    const roofP1 = { x: 310, y: 334 };
    const roofP2 = { x: 282, y: 360 };
    const rdx = roofP2.x - roofP1.x;
    const rdy = roofP2.y - roofP1.y;
    const rLen = Math.hypot(rdx, rdy);
    const roofSlope = Matter.Bodies.rectangle(
      (roofP1.x + roofP2.x) * 0.5 + 3,
      (roofP1.y + roofP2.y) * 0.5 + 2,
      rLen + 4,
      12,
      {
        isStatic: true,
        angle: Math.atan2(rdy, rdx),
        restitution: 0.6,
        friction: 0.002,
        frictionStatic: 0.002,
        label: 'target-backing',
        collisionFilter: { category: PLAYFIELD, mask: COLLISION_CATEGORY.BALL },
      },
    );
    const roofFill = Matter.Bodies.polygon(302, 355, 3, 12, {
      isStatic: true,
      restitution: 0.55,
      friction: 0.002,
      frictionStatic: 0.002,
      label: 'target-backing',
      collisionFilter: { category: PLAYFIELD, mask: COLLISION_CATEGORY.BALL },
    });
    // Rounded coral pocket ribs between Hole 0/1 and Hole 1/2 (create genuine recessed holes)
    const ribOpts: Matter.IBodyDefinition = {
      isStatic: true,
      restitution: 0.55,
      friction: 0.002,
      frictionStatic: 0.002,
      label: 'target-backing',
      collisionFilter: { category: PLAYFIELD, mask: COLLISION_CATEGORY.BALL },
    };
    const rib01Front = Matter.Bodies.circle(291, 395, 5.5, ribOpts);
    const rib01Fill = Matter.Bodies.circle(301, 395, 5.5, ribOpts);
    const rib12Front = Matter.Bodies.circle(296, 431, 5.5, ribOpts);
    const rib12Fill = Matter.Bodies.circle(304, 431, 5.5, ribOpts);
    // Smooth low-friction lower taper from (293, 464) -> (310, 488) flush into the divider wall
    const botP1 = { x: 293, y: 464 };
    const botP2 = { x: 310, y: 488 };
    const bdx = botP2.x - botP1.x;
    const bdy = botP2.y - botP1.y;
    const bLen = Math.hypot(bdx, bdy);
    const bottomSlope = Matter.Bodies.rectangle(
      (botP1.x + botP2.x) * 0.5 + 2,
      (botP1.y + botP2.y) * 0.5 - 2,
      bLen + 2,
      9,
      {
        isStatic: true,
        angle: Math.atan2(bdy, bdx),
        chamfer: { radius: 4 },
        restitution: 0.5,
        friction: 0.002,
        frictionStatic: 0.002,
        label: 'target-backing',
        collisionFilter: { category: PLAYFIELD, mask: COLLISION_CATEGORY.BALL },
      },
    );
    // Active only during SideBossA so balls bounce cleanly off the reef instead of entering inactive holes
    this.reefSideBossAGuard = Matter.Bodies.rectangle(289, 413, 8, 92, {
      isStatic: true,
      angle,
      restitution: 0.65,
      friction: 0.002,
      frictionStatic: 0.002,
      label: 'target-backing',
      collisionFilter: { category: PLAYFIELD, mask: 0 },
    });
    Matter.World.add(this.world, [
      roofSlope,
      roofFill,
      rib01Front,
      rib01Fill,
      rib12Front,
      rib12Fill,
      bottomSlope,
      this.reefSideBossAGuard,
    ]);

    positions.forEach((pos, index) => {
      const width = 10;
      const height = 26;
      const body = Matter.Bodies.rectangle(pos.x, pos.y, width, height, {
        isStatic: true,
        angle,
        restitution: 0.65,
        friction: 0.004,
        frictionStatic: 0.004,
        label: `drop-target:${index}`,
        collisionFilter: {
          category: PLAYFIELD,
          mask: COLLISION_CATEGORY.BALL,
        },
      });
      const holeSensor = Matter.Bodies.circle(pos.x + 14, pos.y + 1, 11.5, {
        isStatic: true,
        isSensor: true,
        label: `holeTarget-hole:${index}`,
        collisionFilter: {
          category: PLAYFIELD,
          mask: COLLISION_CATEGORY.BALL,
        },
      });
      Matter.World.add(this.world, [body, holeSensor]);

      this.dropTargets.push({
        index,
        body,
        x: pos.x,
        y: pos.y,
        width,
        height,
        angle,
        isDown: false,
        downAtMs: -Infinity,
        isVariant: false,
        flashMs: 0,
        arcProgress: 1,
      });
    });
    this.rollHoleTargetBankVariant();
  }

  private rollHoleTargetBankVariant(): void {
    const isVariantBank = Math.random() < 0.25;
    const variantIdx = isVariantBank ? Math.floor(Math.random() * this.dropTargets.length) : -1;
    this.dropTargets.forEach((t, idx) => {
      t.isVariant = idx === variantIdx;
    });
  }

  private buildUpperWireformRamp(): void {
    // Center wireform spine: rises cleanly through open center-upper playfield (clear of Upper-Left Bumpers & Item Shop),
    // arcs gracefully under B-A-L-L, descends at x = 76 (clear of Spinner at x = 38!), and feeds Left Inlane "O" (58, 654).
    const spine: RampPathPoint[] = [
      { x: 196, y: 344, halfWidth: 14 },
      { x: 204, y: 284, halfWidth: 14 },
      { x: 208, y: 224, halfWidth: 14 },
      { x: 204, y: 162, halfWidth: 14 },
      { x: 184, y: 120, halfWidth: 14 },
      { x: 134, y: 116, halfWidth: 14 },
      { x: 88, y: 140, halfWidth: 13 },
      { x: 76, y: 198, halfWidth: 13 },
      { x: 76, y: 286, halfWidth: 13 },
      { x: 76, y: 382, halfWidth: 13 },
      { x: 70, y: 476, halfWidth: 13 },
      { x: 62, y: 568, halfWidth: 13 },
      { x: 58, y: 654, halfWidth: 14 },
    ];
    this.rampPath.push(...spine);

    // Compact, sleek branching Hydro Tube splitting off the upper Ascent Tube into the enlarged Sunken Pirate Ship
    this.itemShopBranchPath.push(
      { x: 206, y: 170, halfWidth: 9 },
      { x: 223, y: 156, halfWidth: 9 },
      { x: 242, y: 149, halfWidth: 9 },
    );

    const RAMP = COLLISION_CATEGORY.RAMP;
    const railThickness = 6;

    for (let i = 0; i < spine.length - 1; i++) {
      const a = spine[i];
      const b = spine[i + 1];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len = Math.hypot(dx, dy);
      const nx = -dy / len;
      const ny = dx / len;
      const offset = (a.halfWidth + b.halfWidth) * 0.5 + railThickness * 0.5;

      const outerWall = this.addWallBetween(
        { x: a.x + nx * offset, y: a.y + ny * offset },
        { x: b.x + nx * offset, y: b.y + ny * offset },
        railThickness,
        RAMP,
        'hidden',
        0.05,
        'ramp-rail',
      );
      outerWall.friction = 0;
      outerWall.frictionStatic = 0;

      const innerWall = this.addWallBetween(
        { x: a.x - nx * offset, y: a.y - ny * offset },
        { x: b.x - nx * offset, y: b.y - ny * offset },
        railThickness,
        RAMP,
        'hidden',
        0.05,
        'ramp-rail',
      );
      innerWall.friction = 0;
      innerWall.frictionStatic = 0;
    }

    // Center ramp entrance sensor spanning the full 28px wireform mouth (funnels real shots from all 4 flippers)
    this.rampEntranceSensor = Matter.Bodies.rectangle(198, 330, 30, 22, {
      isStatic: true,
      isSensor: true,
      angle: -0.1,
      label: 'ramp-entrance:main',
      collisionFilter: {
        category: COLLISION_CATEGORY.PLAYFIELD,
        mask: COLLISION_CATEGORY.BALL,
      },
    });
    Matter.World.add(this.world, this.rampEntranceSensor);

    // Solid low-friction RampGate top crown + dynamic cheeks (solid when closed, side-catch sensors when open!)
    const crownBody = Matter.Bodies.circle(198, 313, 12, {
      isStatic: true,
      restitution: 0.72,
      friction: 0.004,
      frictionStatic: 0.004,
      label: 'rampGate-body',
      collisionFilter: {
        category: COLLISION_CATEGORY.PLAYFIELD,
        mask: COLLISION_CATEGORY.BALL,
      },
    });
    const cheekOpts: Matter.IBodyDefinition = {
      isStatic: true,
      restitution: 0.72,
      friction: 0.004,
      frictionStatic: 0.004,
      collisionFilter: {
        category: COLLISION_CATEGORY.PLAYFIELD,
        mask: COLLISION_CATEGORY.BALL,
      },
    };
    this.rampGateLeftCheekBody = Matter.Bodies.circle(180, 324, 8, {
      ...cheekOpts,
      label: 'rampGate-cheek:left',
    });
    this.rampGateRightCheekBody = Matter.Bodies.circle(216, 324, 8, {
      ...cheekOpts,
      label: 'rampGate-cheek:right',
    });
    Matter.World.add(this.world, [crownBody, this.rampGateLeftCheekBody, this.rampGateRightCheekBody]);

    // Ramp exit sensor on RAMP layer above left inlane "O"
    this.rampExitSensor = Matter.Bodies.rectangle(58, 650, 32, 16, {
      isStatic: true,
      isSensor: true,
      label: 'ramp-exit',
      collisionFilter: {
        category: COLLISION_CATEGORY.RAMP,
        mask: COLLISION_CATEGORY.BALL,
      },
    });
    Matter.World.add(this.world, this.rampExitSensor);
  }

  private buildItemShopKiosk(): void {
    const PLAYFIELD = COLLISION_CATEGORY.PLAYFIELD;

    // Enlarged Sunken Pirate Ship Item Shop nestled in the upper-right area above the plunger chute exit
    // (x: 242..302, y: 120..174 — leaves >= 31px clear gap to plunger divider cap (315,194) and >= 43px to outer arch!)
    this.addWallBetween({ x: 242, y: 132 }, { x: 274, y: 120 }, 7, PLAYFIELD, 'hidden', 0.45, 'itemshop-wall');
    this.addWallBetween({ x: 274, y: 120 }, { x: 302, y: 132 }, 7, PLAYFIELD, 'hidden', 0.45, 'itemshop-wall');
    this.addWallBetween({ x: 302, y: 132 }, { x: 302, y: 160 }, 7, PLAYFIELD, 'hidden', 0.45, 'itemshop-wall');
    this.addWallBetween({ x: 302, y: 160 }, { x: 274, y: 174 }, 7, PLAYFIELD, 'hidden', 0.45, 'itemshop-wall');
    this.addWallBetween({ x: 274, y: 174 }, { x: 242, y: 166 }, 7, PLAYFIELD, 'hidden', 0.45, 'itemshop-wall');

    for (const pt of [
      { x: 242, y: 132 },
      { x: 274, y: 120 },
      { x: 302, y: 132 },
      { x: 302, y: 160 },
      { x: 274, y: 174 },
      { x: 242, y: 166 },
    ]) {
      const cap = Matter.Bodies.circle(pt.x, pt.y, 3.5, {
        isStatic: true,
        restitution: 0.65,
        label: 'itemshop-wall',
        collisionFilter: { category: PLAYFIELD, mask: COLLISION_CATEGORY.BALL },
      });
      Matter.World.add(this.world, cap);
    }

    // Physical closed Treasure Chest barrier on the ship's left deck opening (closed until Main Ramp unlocks Item Shop)
    this.itemShopGateBody = Matter.Bodies.rectangle(
      this.itemShop.gateX,
      this.itemShop.gateY,
      7,
      34,
      {
        isStatic: true,
        angle: 0,
        restitution: 0.48,
        friction: 0.02,
        label: 'itemshop-gate',
        collisionFilter: {
          category: PLAYFIELD,
          mask: COLLISION_CATEGORY.BALL,
        },
      },
    );
    Matter.World.add(this.world, this.itemShopGateBody);

    // Open Treasure Chest trigger inside the Sunken Pirate Ship deck
    this.itemShopDoorSensor = Matter.Bodies.circle(this.itemShop.x, this.itemShop.y, 16, {
      isStatic: true,
      isSensor: true,
      label: 'itemshop-door',
      collisionFilter: {
        category: PLAYFIELD,
        mask: COLLISION_CATEGORY.BALL,
      },
    });
    Matter.World.add(this.world, this.itemShopDoorSensor);
  }

  private buildUnderwaterCave(): void {
    // Enlarged scoop sensor inside the CaveTarget Cave mouth below-left of the 3 bumpers
    this.underwaterCaveSensor = Matter.Bodies.circle(this.underwaterCave.x, this.underwaterCave.y + 3, 17.5, {
      isStatic: true,
      isSensor: true,
      label: 'underwater-cave',
      collisionFilter: {
        category: COLLISION_CATEGORY.PLAYFIELD,
        mask: COLLISION_CATEGORY.BALL,
      },
    });
    Matter.World.add(this.world, this.underwaterCaveSensor);
  }

  private buildMiniTargetATarget(): void {
    this.miniTargetABody = Matter.Bodies.circle(this.miniTargetA.x, this.miniTargetA.y, this.miniTargetA.radius, {
      isStatic: true,
      restitution: 0.72,
      friction: 0.01,
      label: 'miniTargetA',
      collisionFilter: {
        category: COLLISION_CATEGORY.PLAYFIELD,
        mask: COLLISION_CATEGORY.BALL,
      },
    });
    Matter.World.add(this.world, this.miniTargetABody);
  }

  private buildFrenzyTargetTarget(): void {
    this.frenzyTargetBody = Matter.Bodies.circle(this.frenzyTarget.x, this.frenzyTarget.y, this.frenzyTarget.radius, {
      isStatic: true,
      restitution: 0.72,
      friction: 0.01,
      label: 'frenzyTarget',
      collisionFilter: {
        category: COLLISION_CATEGORY.PLAYFIELD,
        mask: COLLISION_CATEGORY.BALL,
      },
    });
    Matter.World.add(this.world, this.frenzyTargetBody);
  }

  private buildFlippers(): void {
    const createFlipper = (
      side: 'left' | 'right',
      label: string,
      pivotX: number,
      pivotY: number,
      length: number,
      thickness: number,
    ): FlipperEntity => {
      const restAngle =
        side === 'left'
          ? FLIPPER_CONFIG.restAngleDeg * DEG_TO_RAD
          : Math.PI - FLIPPER_CONFIG.restAngleDeg * DEG_TO_RAD;

      const activeAngle =
        side === 'left'
          ? FLIPPER_CONFIG.activeAngleDeg * DEG_TO_RAD
          : Math.PI - FLIPPER_CONFIG.activeAngleDeg * DEG_TO_RAD;

      const bodyOffsetFromPivot = length * 0.5 - thickness * 0.5;
      const cx = pivotX + Math.cos(restAngle) * bodyOffsetFromPivot;
      const cy = pivotY + Math.sin(restAngle) * bodyOffsetFromPivot;

      const body = Matter.Bodies.rectangle(cx, cy, length, thickness, {
        isStatic: true,
        chamfer: { radius: thickness * 0.48 },
        restitution: FLIPPER_CONFIG.restitution,
        friction: 0.04,
        density: FLIPPER_CONFIG.density,
        label,
        collisionFilter: {
          category: COLLISION_CATEGORY.PLAYFIELD,
          mask: COLLISION_CATEGORY.BALL,
        },
      });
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
        prevAngle: restAngle,
        angularVelocity: 0,
        pressed: false,
        isVirtualOneWay: false,
        phaseFlashMs: 0,
      };
    };

    this.leftFlipper = createFlipper(
      'left',
      'flipper:left',
      FLIPPER_CONFIG.leftPivotX,
      FLIPPER_CONFIG.pivotY,
      FLIPPER_CONFIG.length,
      FLIPPER_CONFIG.thickness,
    );
    this.rightFlipper = createFlipper(
      'right',
      'flipper:right',
      FLIPPER_CONFIG.rightPivotX,
      FLIPPER_CONFIG.pivotY,
      FLIPPER_CONFIG.length,
      FLIPPER_CONFIG.thickness,
    );
    // Upper-left virtual one-way hydro-glass flipper below the spinner (lets rising shots pass cleanly through)
    this.upperLeftFlipper = createFlipper('left', 'flipper:upper-left', 18, 478, 46, 11);
    this.upperLeftFlipper.isVirtualOneWay = true;
    this.upperLeftFlipper.phaseFlashMs = 0;
    this.upperLeftFlipper.body.collisionFilter.mask = 0;
    // Staggered upper-right virtual one-way hydro-glass flipper below the Coral Reef HoleTargets
    this.upperRightFlipper = createFlipper('right', 'flipper:upper-right', 302, 555, 46, 11);
    this.upperRightFlipper.isVirtualOneWay = true;
    this.upperRightFlipper.phaseFlashMs = 0;
    this.upperRightFlipper.body.collisionFilter.mask = 0;
  }

  private buildCenterDrainPin(): void {
    this.centerPin.radius = this.state.shopStore.getCenterPinRadius();
    this.centerPinBody = Matter.Bodies.circle(
      this.centerPin.x,
      this.centerPin.y,
      this.centerPin.radius,
      {
        isStatic: true,
        restitution: 0.92,
        friction: 0.01,
        label: 'center-pin',
        collisionFilter: {
          category: COLLISION_CATEGORY.PLAYFIELD,
          mask: COLLISION_CATEGORY.BALL,
        },
      },
    );
    Matter.World.add(this.world, this.centerPinBody);
  }

  syncHardwareMods(): void {
    this.bossArena.setBonusDamage(
      this.state.toolsetStore.getBossBonusDamage('table1') + this.state.tempBossBonusDamage,
    );
    const pinSpec = this.state.getEffectiveCenterPinSpec();
    const desiredRadius = pinSpec.radius;
    if (this.centerPin.radius !== desiredRadius) {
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
          collisionFilter: {
            category: COLLISION_CATEGORY.PLAYFIELD,
            mask: COLLISION_CATEGORY.BALL,
          },
        },
      );
      Matter.World.add(this.world, this.centerPinBody);
    }
    this.syncItemShopGate();
    this.audio.setMusicSelection(
      this.state.shopStore.getSelectedMusicTrack(),
      this.state.shopStore.getUnlockedMusicTracks(),
    );
  }

  syncItemShopGate(): void {
    if (!this.itemShopGateBody) return;
    this.itemShopGateBody.collisionFilter.mask = this.state.itemShopOpen
      ? 0
      : COLLISION_CATEGORY.BALL;
  }

  private buildDrainSensor(): void {
    this.drainSensor = Matter.Bodies.rectangle(161, WORLD_HEIGHT - 8, 170, 16, {
      isStatic: true,
      isSensor: true,
      label: 'drain',
      collisionFilter: {
        category: COLLISION_CATEGORY.PLAYFIELD,
        mask: COLLISION_CATEGORY.BALL,
      },
    });
    Matter.World.add(this.world, this.drainSensor);
  }

  private registerCollisionHandlers(): void {
    Matter.Events.on(this.engine, 'collisionStart', (event) => {
      for (const pair of event.pairs) {
        const a = pair.bodyA;
        const b = pair.bodyB;
        if (a !== this.ball && b !== this.ball) continue;
        const other = a === this.ball ? b : a;
        this.handleBallCollision(other);
      }
    });

    Matter.Events.on(this.engine, 'collisionEnd', (event) => {
      for (const pair of event.pairs) {
        const a = pair.bodyA;
        const b = pair.bodyB;
        if (a !== this.ball && b !== this.ball) continue;
        const other = a === this.ball ? b : a;
        if (other.label.startsWith('top-lane:')) {
          this.activeTopLaneContacts.delete(Number(other.label.split(':')[1]));
        } else if (other.label.startsWith('bottom-lane:')) {
          this.activeBottomLaneContacts.delete(Number(other.label.split(':')[1]));
        }
      }
    });
  }

  private handleBallCollision(other: Matter.Body): void {
    const label = other.label;

    if (label.startsWith('bumper:')) {
      const id = Number(label.split(':')[1]);
      const bumper = this.bumpers.find((item) => item.id === id);
      if (bumper) this.onBumperHit(bumper);
      return;
    }

    if (label.startsWith('slingshot:')) {
      const id = Number(label.split(':')[1]);
      const sling = this.slingshots.find((item) => item.id === id);
      if (sling) this.onSlingshotHit(sling);
      return;
    }

    if (label.startsWith('reef-kicker:')) {
      const id = Number(label.split(':')[1]);
      const kicker = this.reefKickers.find((item) => item.id === id);
      if (kicker) this.onReefKickerHit(kicker);
      return;
    }

    if (label === 'spinner') {
      this.onSpinnerContact();
      return;
    }

    if (label.startsWith('drop-target:')) {
      const idx = Number(label.split(':')[1]);
      const target = this.dropTargets[idx];
      if (target && !target.isDown) this.onDropTargetHit(target);
      return;
    }

    if (label.startsWith('holeTarget-hole:')) {
      const idx = Number(label.split(':')[1]);
      this.onHoleTargetHoleEntered(idx);
      return;
    }

    if (label.startsWith('top-lane:')) {
      const idx = Number(label.split(':')[1]);
      const lane = this.topLanes[idx];
      if (lane) this.onTopLaneRollover(lane);
      return;
    }

    if (label.startsWith('bottom-lane:')) {
      const idx = Number(label.split(':')[1]);
      const lane = this.bottomLanes[idx];
      if (lane) this.onBottomLaneRollover(lane);
      return;
    }

    if (label === 'rampGate-body') {
      this.onRampGateBodyHit();
      return;
    }

    if (label === 'rampGate-cheek:left' || label === 'rampGate-cheek:right') {
      if (this.rampGateGate.mouthOpen) {
        this.tryRampGateSideCatch(label === 'rampGate-cheek:left' ? -1 : 1);
      } else {
        this.onRampGateBodyHit();
      }
      return;
    }

    if (label.startsWith('ramp-entrance:')) {
      this.tryEnterRamp();
      return;
    }

    if (label === 'ramp-exit') {
      this.exitRamp(true);
      return;
    }

    if (label === 'skyway-entrance') {
      this.tryEnterSkyway();
      return;
    }

    if (label === 'itemshop-door') {
      this.onItemShopDoorEntered();
      return;
    }

    if (label === 'underwater-cave') {
      this.onUnderwaterCaveEntered();
      return;
    }

    if (label === 'miniTargetA') {
      this.onMiniTargetAHit();
      return;
    }

    if (label === 'frenzyTarget') {
      this.onFrenzyTargetHit();
      return;
    }

    if (label === 'itemshop-wall') {
      this.onPirateShipHit();
      return;
    }

    if (label.startsWith('flipper:')) {
      const id = label.split(':')[1];
      const flipper =
        id === 'left'
          ? this.leftFlipper
          : id === 'upper-left'
            ? this.upperLeftFlipper
            : id === 'upper-right'
              ? this.upperRightFlipper
              : this.rightFlipper;
      this.onFlipperImpact(flipper);
      return;
    }

    if (label === 'plunger-gate' && !this.plungerGateOpen) {
      const now = this.simTimeMs;
      if (now - this.lastPlungerGateHitMs > 90) {
        this.lastPlungerGateHitMs = now;
        this.plungerGate.flashMs = 175;
        this.plungerGate.snapRecoilMs = 210;
        this.plungerGate.eyeBlinkMs = 280;
        this.audio.playShellSnap(true);
        this.triggerHaptic(10);
        this.state.spawnBubbles(330, 171, 5);
      }
      return;
    }

    if (label === 'center-pin') {
      this.onCenterPinHit();
      return;
    }

    if (label.startsWith('kickback:')) {
      const side = label.split(':')[1] as 'left' | 'right';
      this.onOutlaneKickback(side);
      return;
    }

    if (label === 'drain') {
      this.handleDrain();
    }
  }

  private triggerHaptic(durationMs = 15): void {
    haptics.triggerCollision(durationMs);
  }

  private onBumperHit(bumper: BumperEntity): void {
    const now = this.simTimeMs;
    const prev = this.lastBumperHitMs.get(bumper.id) ?? -Infinity;
    if (now - prev < 35) return;
    this.lastBumperHitMs.set(bumper.id, now);

    // Fixed radial exit impulse
    const dx = this.ball.position.x - bumper.x;
    const dy = this.ball.position.y - bumper.y;
    const dist = Math.hypot(dx, dy) || 1;
    const nx = dx / dist;
    const ny = dy / dist;

    if (!this.state.isTilted) {
      Matter.Body.setVelocity(this.ball, {
        x: nx * this.tuning.bumperKickSpeed,
        y: ny * this.tuning.bumperKickSpeed,
      });

      bumper.flashMs = 140;
      this.audio.playPopBumper();
      this.triggerHaptic(15);
      this.camera.triggerShake(2, 95);

      if (bumper.isUpper) {
        this.state.consumeSkillShotIfActive(bumper.x, bumper.y);
      }
      this.state.spawnBubbles(bumper.x, bumper.y, 6);
      const xAtk = this.state.powerBoostActive ? 2 : 1;
      this.state.shopStore.addCredits(CREDIT_REWARDS.POP_BUMPER);
      this.state.addScore(SCORE_VALUES.POP_BUMPER * xAtk, true, bumper.x, bumper.y - 20, PALETTE.RED);
      this.state.reportMissionEvent('bumpers', bumper.x, bumper.y);
    }
  }

  private onSlingshotHit(sling: SlingshotEntity): void {
    const now = this.simTimeMs;
    const prev = this.lastSlingHitMs.get(sling.id) ?? -Infinity;
    if (now - prev < 95) return;
    this.lastSlingHitMs.set(sling.id, now);

    if (this.state.isTilted) return;

    // Only fire strong slingshot kick on the active inner diagonal face (passive top 22% tip & underside edge)
    const topVert = sling.vertices[0];
    const botInnerVert = sling.side === 'left' ? sling.vertices[2] : sling.vertices[1];
    const passiveTopCutoffY = topVert.y + (botInnerVert.y - topVert.y) * 0.22;
    const bx = this.ball.position.x;
    const by = this.ball.position.y;
    const hypDx = Math.abs(botInnerVert.x - topVert.x);
    const hypDy = botInnerVert.y - topVert.y;
    const onOutwardHypotenuse =
      sling.side === 'left'
        ? bx > topVert.x + 2 && (bx - topVert.x) * hypDy - (by - topVert.y) * hypDx > 0
        : bx < topVert.x - 2 && (topVert.x - bx) * hypDy - (by - topVert.y) * hypDx > 0;
    const onActiveSide = onOutwardHypotenuse && by >= passiveTopCutoffY && by <= botInnerVert.y - 2;

    if (!onActiveSide) return;

    // Track rapid back-and-forth slingshot chains: break out cleanly on hit #2 (zero 3-bounce ping-pong)
    if (now - this.lastAnySlingHitMs < 1100) {
      this.consecutiveSlingHits += 1;
    } else {
      this.consecutiveSlingHits = 1;
    }
    this.lastAnySlingHitMs = now;

    // Crisp solenoid kick with steep upward arc verified in Matter.js to clear the opposite outlane mouth (y = 626)
    const inVel = this.ball.velocity;
    const inSpeed = Math.hypot(inVel.x, inVel.y);
    const speedBonus = Math.max(0, Math.min(2.0, (inSpeed - 2.0) * 0.20));
    const scatter = 0.95 + Math.random() * 0.10;
    const kickBase = Math.max(
      11.2,
      Math.min(13.0, (PHYSICS_DEFAULTS.slingshotKickSpeed * 2.55 + speedBonus) * scatter),
    );
    const chainHitLevel = Math.min(2, this.consecutiveSlingHits);
    if (this.consecutiveSlingHits >= 2) {
      this.consecutiveSlingHits = 0;
      // Immediately break out steeply upward into mid/upper playfield on hit #2
      const breakX =
        sling.kickNormal.x * (2.2 + Math.random() * 1.4) + (Math.random() - 0.5) * 0.5;
      const breakY = -(11.6 + Math.random() * 1.6);
      Matter.Body.setVelocity(this.ball, {
        x: breakX,
        y: breakY,
      });
    } else {
      // Subtle ±4.0° angular jitter clamped steeply upward (rotY <= -0.89); center-field rescue pop for 2.0s after kickback saves
      const inPostKickbackGrace = now - this.lastKickbackHitMs < 2000;
      const kick = inPostKickbackGrace ? Math.min(13.8, kickBase * 1.06) : kickBase;
      const angleJitter = (Math.random() - 0.5) * 0.14;
      const cosA = Math.cos(angleJitter);
      const sinA = Math.sin(angleJitter);
      let rotX = sling.kickNormal.x * cosA - sling.kickNormal.y * sinA;
      let rotY = sling.kickNormal.x * sinA + sling.kickNormal.y * cosA;
      if (inPostKickbackGrace) {
        rotX *= 0.22;
        rotY = Math.min(-0.98, rotY);
      } else {
        rotY = Math.min(-0.89, rotY);
      }
      const nLen = Math.hypot(rotX, rotY) || 1;
      const jNx = rotX / nLen;
      const jNy = rotY / nLen;
      // Never carry downward incoming velocity into the slingshot launch
      const upwardCarryY = Math.max(-0.6, Math.min(0, inVel.y * 0.10));
      Matter.Body.setVelocity(this.ball, {
        x: jNx * kick,
        y: jNy * kick + upwardCarryY,
      });
    }

    sling.flashMs = chainHitLevel >= 2 ? 200 : 145;
    sling.flexMs = 220;
    sling.chainLevel = chainHitLevel;
    this.audio.playSlingshot();
    this.triggerHaptic(chainHitLevel >= 2 ? 20 : 15);
    this.camera.triggerShake(chainHitLevel >= 2 ? 1.8 : 1.4, 85);

    const kickerA = sling.vertices[0];
    const kickerB = sling.side === 'left' ? sling.vertices[2] : sling.vertices[1];
    const cx = (kickerA.x + kickerB.x) * 0.5;
    const cy = (kickerA.y + kickerB.y) * 0.5;
    this.state.spawnBubbles(cx + sling.kickNormal.x * 4, cy + sling.kickNormal.y * 4, chainHitLevel >= 2 ? 10 : 6);
    this.state.addScore(
      SCORE_VALUES.SLINGSHOT,
      true,
      cx,
      cy - 14,
      chainHitLevel >= 2 ? PALETTE.YELLOW : PALETTE.RED,
    );
  }

  private onReefKickerHit(kicker: SideKickerEntity): void {
    const now = this.simTimeMs;
    const prev = this.lastReefKickerHitMs.get(kicker.id) ?? -Infinity;
    if (now - prev < 120) return;
    if (this.ballOnRamp || this.state.isTilted || this.state.phase !== 'PLAYING') return;
    this.lastReefKickerHitMs.set(kicker.id, now);

    // Consistent upward-inward rebound + bounded speed-dependent kickback bonus.
    // Fast upward Outlane P/E Geyser launches get a crisp inward-upward deflection clear of the upper flippers!
    const inVel = this.ball.velocity;
    const inSpeed = Math.hypot(inVel.x, inVel.y);
    if (inVel.y < -4) {
      const dirX = kicker.side === 'right' ? -1 : 1;
      Matter.Body.setVelocity(this.ball, {
        x: dirX * 13.5,
        y: -11.5,
      });
    } else {
      const speedBonus = Math.max(0, Math.min(3.2, (inSpeed - 2.0) * 0.28));
      const scatter = 0.95 + Math.random() * 0.1;
      const kick = (5.6 + speedBonus) * scatter;
      Matter.Body.setVelocity(this.ball, {
        x: kicker.kickNormal.x * kick,
        y: kicker.kickNormal.y * kick,
      });
    }

    kicker.flashMs = 200;
    kicker.recoilMs = 220;
    this.triggerHaptic(15);
    this.camera.triggerShake(1.3, 80);
    this.state.spawnBubbles(kicker.x + kicker.kickNormal.x * 6, kicker.y + kicker.kickNormal.y * 6, 7);

    const hitRes = this.state.awardReefKickerHit(kicker.x + kicker.kickNormal.x * 10, kicker.y);
    let chargeFull = hitRes.chargeBecameFull;

    let completedPair = false;
    if (this.reefKickersResetTimerMs <= 0 && !kicker.lit) {
      kicker.lit = true;
      if (this.reefKickers.every((k) => k.lit)) {
        completedPair = true;
        this.reefKickersResetTimerMs = 560;
        for (const k of this.reefKickers) {
          k.flashMs = 520;
          this.state.spawnBubbles(k.x + k.kickNormal.x * 6, k.y, 6);
        }
        const pairRes = this.state.awardReefKickerPairBonus(161, 540);
        chargeFull = chargeFull || pairRes.chargeBecameFull;
        this.audio.playBankClear();
        this.triggerHaptic(22);
        this.camera.triggerShake(1.8, 110);
      }
    }

    if (!completedPair) {
      this.audio.playSlingshot();
    }
    if (chargeFull) {
      this.audio.playElectricChargeFull();
    }
  }

  resetReefKickers(): void {
    this.reefKickersResetTimerMs = 0;
    for (const k of this.reefKickers) {
      k.lit = false;
      k.flashMs = 0;
      k.recoilMs = 0;
    }
  }

  private onSpinnerContact(): void {
    const now = this.simTimeMs;
    if (now - this.lastSpinnerContactMs < 140) return;
    this.lastSpinnerContactMs = now;
    this.state.reportSpinnerPass(this.spinner.x, this.spinner.y, now);

    // Use raw physics velocity (per-step units matching BALL_CONFIG.maxSpeed),
    // not Matter.Body.getVelocity which doubles values at 120Hz!
    const vel = this.ball.velocity;
    const speed = Math.hypot(vel.x, vel.y);
    const dir = vel.y <= 0 ? 1 : -1;
    const isFirstPass = !this.firstSpinnerPassUsedThisBall;
    if (isFirstPass) {
      this.firstSpinnerPassUsedThisBall = true;
    }

    // First pass per ball gets a rapid-charge surge so outlane kickbacks arm quickly against early drains!
    const spinImpulse = isFirstPass
      ? Math.max(0.62, Math.min(1.15, speed * 0.09))
      : Math.max(0.10, Math.min(1.05, speed * 0.055));
    this.spinnerPassChargeScale = isFirstPass
      ? Math.max(3.0, Math.min(4.0, (speed / 10) * 3.2))
      : Math.max(0.20, Math.min(1.30, speed / 14));

    if (isFirstPass) {
      const becameFull = this.state.addSpinnerCharge(45);
      if (becameFull) {
        this.audio.playElectricChargeFull();
        this.camera.triggerShake(1.5, 95);
        this.triggerHaptic(20);
      }
    }
    // Add organically in direction of ball travel (upward flips forward, downward flips back)
    if (Math.sign(this.spinner.angularVelocity) === dir) {
      this.spinner.angularVelocity = dir * Math.max(Math.abs(this.spinner.angularVelocity), spinImpulse);
    } else {
      this.spinner.angularVelocity = dir * spinImpulse;
    }
    this.spinner.flashMs = 120;

    this.state.consumeSkillShotIfActive(this.spinner.x + 14, this.spinner.y);
  }

  private onDropTargetHit(target: DropTargetEntity): void {
    if (this.state.isTilted) return;

    target.isDown = true;
    target.downAtMs = this.simTimeMs;
    target.flashMs = 160;
    target.body.collisionFilter.mask = 0;

    // Check if all 3 HoleTargets ducked into their coral holes -> summon SideBossA!
    const allCleared = this.dropTargets.every((t) => t.isDown);
    if (!allCleared) {
      this.audio.playDropTargetHit();
      if (target.isVariant) {
        this.audio.playVariantSparkle();
      }
    }
    this.triggerHaptic(15);
    this.camera.triggerShake(1, 75);
    this.state.spawnBubbles(target.x - 4, target.y, target.isVariant ? 12 : 7);
    const xAtk = this.state.powerBoostActive ? 2 : 1;
    const variantMult = target.isVariant ? 2 : 1;
    this.state.shopStore.addCredits(CREDIT_REWARDS.DROP_TARGET);
    this.state.addScore(
      SCORE_VALUES.DROP_TARGET * xAtk * variantMult,
      true,
      target.x - 24,
      target.y,
      target.isVariant ? PALETTE.YELLOW : PALETTE.GREEN,
    );
    if (!allCleared) {
      this.state.reportMissionEvent('drop_targets', target.x, target.y);
    }

    if (allCleared) {
      const bankHadGoldHoleTarget = this.dropTargets.some((t) => t.isVariant);
      this.state.awardBankClear(target.x - 36, target.y - 20);
      this.startSideBossAEvent(bankHadGoldHoleTarget);
    }
  }

  private onTopLaneRollover(lane: RolloverLaneEntity): void {
    const now = this.simTimeMs;
    const prev = this.lastLaneHitMs.get(lane.index) ?? -Infinity;
    if (this.activeTopLaneContacts.has(lane.index) && now - prev < 250) return;
    if (now - prev < 45) return;
    this.activeTopLaneContacts.add(lane.index);
    this.lastLaneHitMs.set(lane.index, now);

    if (this.state.isTilted || this.topLanesResetTimerMs > 0) return;

    lane.rippleMs = 420;
    this.state.spawnBubbles(lane.x, lane.y, 5);

    if (!lane.lit) {
      lane.lit = true;
      lane.flashMs = 220;
      this.audio.playTopLaneLit(lane.index);
      this.triggerHaptic(12);
      this.state.addScore(SCORE_VALUES.TOP_LANE, true, lane.x, lane.y - 16, PALETTE.GREEN);

      if (this.topLanes.every((item) => item.lit)) {
        for (const item of this.topLanes) {
          item.flashMs = 420;
          item.rippleMs = 560;
          this.state.spawnBubbles(item.x, item.y, 4);
        }
        this.audio.playTopLanesComplete();
        this.camera.triggerShake(1.5, 100);
        this.triggerHaptic(20);
        this.state.awardTopLanesComplete(170, 118);
        // Reset the top lanes after a brief celebration flash so the cycle continues
        this.topLanesResetTimerMs = GAME_RULES.DROP_BANK_RESET_DELAY_MS;
      }
    } else {
      // Lane stays lit; passing through again gives a subtle rollover flash & points
      lane.flashMs = 110;
      this.audio.playTopLaneLit(lane.index);
      this.state.addScore(50, true, lane.x, lane.y - 16, PALETTE.WHITE);
    }
  }

  resetTopLanes(): void {
    this.topLanesResetTimerMs = 0;
    this.activeTopLaneContacts.clear();
    for (const lane of this.topLanes) {
      lane.lit = false;
      lane.flashMs = 0;
      lane.rippleMs = 0;
    }
  }

  private onBottomLaneRollover(lane: RolloverLaneEntity): void {
    const now = this.simTimeMs;
    const prev = this.lastBottomLaneHitMs.get(lane.index) ?? -Infinity;
    if (this.activeBottomLaneContacts.has(lane.index) && now - prev < 250) return;
    if (now - prev < 45) return;
    this.activeBottomLaneContacts.add(lane.index);
    this.lastBottomLaneHitMs.set(lane.index, now);

    if (this.state.isTilted || this.bottomLanesResetTimerMs > 0 || this.whirlpool.phase !== 'IDLE') return;

    // Toggle light ON or OFF when ball passes over it in either direction
    lane.lit = !lane.lit;

    if (lane.lit) {
      lane.flashMs = 200;
      this.audio.playTopLaneLit(lane.index);
      this.triggerHaptic(12);
      this.state.addScore(SCORE_VALUES.APEX_LANE, true, lane.x, lane.y - 16, PALETTE.GREEN);

      if (this.bottomLanes.every((item) => item.lit)) {
        for (const item of this.bottomLanes) {
          item.flashMs = 520;
        }
        this.audio.playTopLanesComplete();
        this.camera.triggerShake(1.6, 110);
        this.triggerHaptic(20);
        if (this.catchMode.phase !== 'IDLE' || this.state.upgradeModeActive) {
          if (this.catchMode.phase !== 'IDLE') {
            this.whirlpoolDeferredByCatch = true;
          } else {
            this.whirlpoolDeferredByEvo = true;
          }
          this.state.popups.push({
            x: 161,
            y: 448,
            text: 'ROULETTE QUEUED!',
            color: '#FFE066',
            lifeMs: 950,
            maxLifeMs: 950,
          });
        } else {
          this.state.awardArcWhirlpoolOpen(161, 466);
          this.activateWhirlpool();
        }
      }
    } else {
      lane.flashMs = 90;
      this.audio.playLaneUnlit();
    }
  }

  resetBottomLanes(): void {
    this.bottomLanesResetTimerMs = 0;
    this.activeBottomLaneContacts.clear();
    for (const lane of this.bottomLanes) {
      lane.lit = false;
      lane.flashMs = 0;
    }
  }

  private rotateBottomLanes(direction: 'left' | 'right'): void {
    if (
      this.bottomLanes.length !== 4 ||
      this.state.isTilted ||
      this.bottomLanesResetTimerMs > 0 ||
      this.whirlpool.phase !== 'IDLE'
    ) {
      return;
    }
    const litCount = this.bottomLanes.filter((l) => l.lit).length;
    if (litCount === 0 || litCount === 4) return;

    const prev = this.bottomLanes.map((l) => l.lit);
    if (direction === 'left') {
      // Rotate A-P-E-X lights left (P <- O <- K <- E <- P)
      this.bottomLanes[0].lit = prev[1];
      this.bottomLanes[1].lit = prev[2];
      this.bottomLanes[2].lit = prev[3];
      this.bottomLanes[3].lit = prev[0];
    } else {
      // Rotate A-P-E-X lights right (P -> O -> K -> E -> P)
      this.bottomLanes[0].lit = prev[3];
      this.bottomLanes[1].lit = prev[0];
      this.bottomLanes[2].lit = prev[1];
      this.bottomLanes[3].lit = prev[2];
    }

    for (let i = 0; i < 4; i++) {
      if (this.bottomLanes[i].lit && !prev[i]) {
        this.bottomLanes[i].flashMs = 70;
      }
    }
  }

  private rotateTopLanes(direction: 'left' | 'right'): void {
    const n = this.topLanes.length;
    if (n < 2 || this.state.isTilted || this.topLanesResetTimerMs > 0) return;
    const litCount = this.topLanes.filter((l) => l.lit).length;
    if (litCount === 0 || litCount === n) return;

    const prev = this.topLanes.map((l) => l.lit);
    if (direction === 'left') {
      // Rotate B-A-L-L lights left (B <- A <- L <- L <- B)
      for (let i = 0; i < n; i++) {
        this.topLanes[i].lit = prev[(i + 1) % n];
      }
    } else {
      // Rotate B-A-L-L lights right (B -> A -> L -> L -> B)
      for (let i = 0; i < n; i++) {
        this.topLanes[i].lit = prev[(i - 1 + n) % n];
      }
    }

    for (let i = 0; i < n; i++) {
      if (this.topLanes[i].lit && !prev[i]) {
        this.topLanes[i].flashMs = 70;
      }
    }
  }

  private onRampGateBodyHit(): void {
    const now = this.simTimeMs;
    if (now - this.lastRampGateBounceMs < 140) return;
    if (this.ballOnRamp || this.state.phase !== 'PLAYING' || this.state.isTilted) return;
    this.lastRampGateBounceMs = now;

    // Bouncy whale-skin rebound away from RampGate's dome center
    const dx = this.ball.position.x - this.rampGateGate.x;
    const dy = this.ball.position.y - (this.rampGateGate.y - 2);
    const dist = Math.hypot(dx, dy) || 1;
    const nx = dx / dist;
    const ny = dy / dist;
    const kick = 7.6;
    Matter.Body.setVelocity(this.ball, {
      x: nx * kick,
      y: ny * kick,
    });

    this.rampGateGate.bounceMs = 300;
    this.audio.playPopBumper();
    this.triggerHaptic(12);
    this.camera.triggerShake(1.0, 70);
    this.state.spawnBubbles(this.ball.position.x, this.ball.position.y, 6);
    this.state.addScore(150, true, this.rampGateGate.x, this.rampGateGate.y - 20, PALETTE.BLUE);
  }

  private tryEnterRamp(): void {
    if (this.ballOnRamp || this.state.phase !== 'PLAYING') return;
    if (this.simTimeMs - this.lastRampExitMs < 220) return;
    const vel = Matter.Body.getVelocity(this.ball);
    if (vel.y >= PHYSICS_DEFAULTS.rampEntryMinVy) return;

    // Verify ball center is genuinely aligned inside the 28px rail mouth before switching layers
    const mouthCenterX = 198;
    if (Math.abs(this.ball.position.x - mouthCenterX) > 15) return;

    // RampGate keeps the Hydro Ramp closed until 3 berries are collected on the current ball!
    if (!this.rampGateGate.mouthOpen) {
      if (this.simTimeMs - this.lastRampGateBounceMs < 180) return;
      this.lastRampGateBounceMs = this.simTimeMs;
      const deflectX = this.ball.position.x < mouthCenterX ? -2.2 : 2.2;
      Matter.Body.setPosition(this.ball, {
        x: this.ball.position.x,
        y: Math.max(this.ball.position.y, 344),
      });
      Matter.Body.setVelocity(this.ball, {
        x: deflectX + (Math.random() - 0.5) * 1.1,
        y: Math.max(5.2, Math.min(7.4, Math.abs(vel.y) * 0.42 + 4.4)),
      });
      this.rampGateGate.bounceMs = 340;
      this.audio.playPopBumper();
      this.triggerHaptic(14);
      this.camera.triggerShake(1.2, 80);
      this.state.spawnBubbles(this.rampGateGate.x, this.rampGateGate.y + 12, 8);
      const remaining = this.rampGateGate.berriesRequired - this.rampGateGate.berriesCollected;
      this.state.popups.push({
        x: this.rampGateGate.x,
        y: this.rampGateGate.y - 18,
        text: `NEED ${remaining} BERR${remaining === 1 ? 'Y' : 'IES'}!`,
        color: PALETTE.YELLOW,
        lifeMs: 850,
        maxLifeMs: 850,
      });
      return;
    }

    const entrySpeed = Math.max(15.5, Math.min(20.5, Math.abs(vel.y) * 1.4 + 6.5));
    this.launchBallIntoHydroRamp(entrySpeed, false);
  }

  private launchBallIntoHydroRamp(entrySpeed: number, fromSideCatch = false): void {
    const mouthCenterX = 198;
    this.rampGateGate.gulpMs = fromSideCatch ? Math.max(this.rampGateGate.gulpMs, 280) : 380;
    this.ballOnRamp = true;
    this.ballOnItemShopBranch = false;
    this.ascentJetSfxPlayed = false;
    this.branchJetSfxPlayed = false;
    this.descentJetSfxPlayed = false;
    this.miniBossAHitThisRamp = false;
    this.rampClearedApex = false;
    this.rampElapsedMs = 0;
    this.ball.collisionFilter.mask = COLLISION_CATEGORY.WALL | COLLISION_CATEGORY.RAMP;

    const launchX = fromSideCatch
      ? mouthCenterX
      : mouthCenterX + (this.ball.position.x - mouthCenterX) * 0.4;
    const launchY = fromSideCatch ? 330 : Math.min(this.ball.position.y, 334);
    Matter.Body.setPosition(this.ball, { x: launchX, y: launchY });
    Matter.Body.setVelocity(this.ball, {
      x: 0.9,
      y: -entrySpeed,
    });
    this.prevBallX = launchX;
    this.prevBallY = launchY;
    this.state.spawnBubbles(launchX, launchY, 7);
  }

  private tryRampGateSideCatch(side: -1 | 1): void {
    const wg = this.rampGateGate;
    if (!wg.mouthOpen || wg.sideCatchActive) return;
    if (this.ballOnRamp || this.skyway.active || this.state.phase !== 'PLAYING' || this.state.isTilted) {
      return;
    }
    if (this.simTimeMs - this.lastRampExitMs < 260) return;
    if (
      this.underwaterCave.ballInCave ||
      this.holeTargetCove.ballInHole ||
      this.whirlpool.ballCaptured ||
      this.catchMode.ballCaptured ||
      this.frenzyTarget.ballCaptured ||
      this.itemShop.cannonBallHeld
    ) {
      return;
    }

    const vel = Matter.Body.getVelocity(this.ball);
    wg.sideCatchActive = true;
    wg.sideCatchDir = side;
    wg.sideCatchTimerMs = 0;
    wg.sideTurnMs = 440;
    wg.gulpMs = 440;
    wg.sideCatchEntrySpeed = Math.max(16.0, Math.min(20.5, Math.hypot(vel.x, vel.y) * 1.15 + 7.5));

    this.ball.collisionFilter.mask = COLLISION_CATEGORY.WALL;
    Matter.Body.setVelocity(this.ball, { x: 0, y: 0 });
    Matter.Body.setAngularVelocity(this.ball, 0);

    this.audio.playCaveEnter();
    this.triggerHaptic(14);
    this.state.spawnBubbles(wg.x + side * 16, wg.y + 4, 8);
  }

  private cancelRampGateSideCatch(): void {
    if (this.rampGateGate.sideCatchActive) {
      this.ball.collisionFilter.mask = COLLISION_CATEGORY.WALL | COLLISION_CATEGORY.PLAYFIELD;
    }
    this.rampGateGate.sideCatchActive = false;
    this.rampGateGate.sideCatchDir = 0;
    this.rampGateGate.sideCatchTimerMs = 0;
    this.rampGateGate.sideTurnMs = 0;
    this.rampGateGate.sideCatchEntrySpeed = 0;
  }

  private exitRamp(completed: boolean): void {
    if (!this.ballOnRamp) return;
    const hitMiniBossAOnRamp = this.miniBossAHitThisRamp;
    this.ballOnRamp = false;
    this.ballOnItemShopBranch = false;
    this.ascentJetSfxPlayed = false;
    this.branchJetSfxPlayed = false;
    this.descentJetSfxPlayed = false;
    this.miniBossAHitThisRamp = false;
    this.rampClearedApex = false;
    this.rampElapsedMs = 0;
    this.lastRampExitMs = this.simTimeMs;
    this.ball.collisionFilter.mask = COLLISION_CATEGORY.WALL | COLLISION_CATEGORY.PLAYFIELD;

    if (completed && !this.state.isTilted) {
      this.audio.playRampComplete();
      this.triggerHaptic(15);
      this.camera.triggerShake(1.5, 90);
      this.state.spawnBubbles(58, 650, 9);
      const { triggerTableBoss1 } = this.state.awardRampComplete(
        72,
        626,
        hitMiniBossAOnRamp,
        this.tableBoss1Boss.phase !== 'IDLE',
      );
      if (triggerTableBoss1 && this.tableBoss1Boss.phase === 'IDLE') {
        if (this.catchMode.phase !== 'IDLE' || this.whirlpool.phase !== 'IDLE' || this.state.upgradeModeActive) {
          this.tableBoss1Boss.queuedStart = true;
          this.state.showBanner('APT DRONE READY!', 'BOSS BATTLE NEXT!', PALETTE.WHITE, PALETTE.BLUE, 1600);
        } else {
          this.startTableBoss1Boss();
        }
      }
    }
  }

  private onItemShopDoorEntered(): void {
    if (!this.state.itemShopOpen || this.state.isTilted) return;
    if (this.ballOnRamp && !this.ballOnItemShopBranch) return;
    if (this.state.phase !== 'PLAYING') return;
    if (this.state.upgradeModeActive) {
      if (this.simTimeMs - this.lastCaveEjectMs > 300) {
        this.lastCaveEjectMs = this.simTimeMs;
        this.itemShop.flashMs = 180;
        Matter.Body.setVelocity(this.ball, { x: -4.2, y: 5.2 });
        this.audio.playPopBumper();
        this.state.popups.push({
          x: this.itemShop.x,
          y: this.itemShop.y - 16,
          text: 'UPG PAUSE',
          color: '#FFE066',
          lifeMs: 800,
          maxLifeMs: 800,
        });
      }
      return;
    }
    this.openItemShopFromPlay();
  }

  private openItemShopFromPlay(): void {
    this.ballOnRamp = false;
    this.ballOnItemShopBranch = false;
    this.ascentJetSfxPlayed = false;
    this.branchJetSfxPlayed = false;
    this.descentJetSfxPlayed = false;
    this.rampClearedApex = false;
    this.rampElapsedMs = 0;
    this.state.phase = 'ITEM_SHOP';
    this.itemShop.flashMs = 420;
    this.itemShop.chestOpenProgress = 1;
    this.ball.collisionFilter.mask = COLLISION_CATEGORY.WALL | COLLISION_CATEGORY.PLAYFIELD;
    Matter.Body.setPosition(this.ball, { x: this.itemShop.x, y: this.itemShop.y });
    Matter.Body.setVelocity(this.ball, { x: 0, y: 0 });
    Matter.Body.setAngularVelocity(this.ball, 0);
    this.prevBallX = this.itemShop.x;
    this.prevBallY = this.itemShop.y;

    // Release flippers while the shop modal is open
    this.leftFlipper.pressed = false;
    this.rightFlipper.pressed = false;
    this.upperLeftFlipper.pressed = false;
    this.upperRightFlipper.pressed = false;

    this.audio.playItemShopEnter();
    this.audio.startItemShopMusic();
    this.triggerHaptic(20);
    this.camera.triggerShake(1.2, 85);
    this.state.reportMissionEvent('armory_door', this.itemShop.x, this.itemShop.y);
    this.onOpenItemShop?.();
  }

  private resetItemShopCannon(): void {
    this.itemShop.cannonPhase = 'IDLE';
    this.itemShop.cannonTimerMs = 0;
    this.itemShop.cannonExtend = 0;
    this.itemShop.cannonRecoil = 0;
    this.itemShop.cannonMuzzleFlashMs = 0;
    this.itemShop.cannonBallHeld = false;
  }

  private updateItemShopCannon(fixedDtMs: number): void {
    const pm = this.itemShop;
    if (pm.cannonMuzzleFlashMs > 0) {
      pm.cannonMuzzleFlashMs = Math.max(0, pm.cannonMuzzleFlashMs - fixedDtMs);
    }
    if (pm.cannonRecoil > 0) {
      pm.cannonRecoil = Math.max(0, pm.cannonRecoil - fixedDtMs / 240);
    }
    if (pm.cannonPhase === 'IDLE') return;

    pm.cannonTimerMs += fixedDtMs;

    if (pm.cannonPhase === 'AIMING') {
      pm.cannonExtend = Math.min(1, pm.cannonTimerMs / 230);
      const holdX = 257;
      const holdY = 172 + pm.cannonExtend * 5;
      Matter.Body.setPosition(this.ball, { x: holdX, y: holdY });
      Matter.Body.setVelocity(this.ball, { x: 0, y: 0 });
      this.prevBallX = holdX;
      this.prevBallY = holdY;

      if (pm.cannonTimerMs >= 320) {
        // BOOM! Fire the ball cleanly out of the Pirate Ship cannon down into open water!
        pm.cannonPhase = 'RETRACTING';
        pm.cannonTimerMs = 0;
        pm.cannonBallHeld = false;
        pm.cannonRecoil = 1;
        pm.cannonMuzzleFlashMs = 280;
        pm.flashMs = 280;
        pm.recoilMs = 260;

        const ejectX = 256;
        const ejectY = 188;
        this.ball.collisionFilter.mask = COLLISION_CATEGORY.WALL | COLLISION_CATEGORY.PLAYFIELD;
        Matter.Body.setPosition(this.ball, { x: ejectX, y: ejectY });
        Matter.Body.setVelocity(this.ball, { x: -1.25, y: 7.4 });
        Matter.Body.setAngularVelocity(this.ball, 0);
        this.prevBallX = ejectX;
        this.prevBallY = ejectY;

        this.audio.playCannonFire();
        this.triggerHaptic(28);
        this.camera.triggerShake(2.4, 150);
        this.state.spawnBubbles(ejectX, ejectY, 16);
        this.state.showBanner('RAILGUN LAUNCH!', 'VAULT SEALED', PALETTE.WHITE, PALETTE.BLUE, 1300);
      }
      return;
    }

    if (pm.cannonPhase === 'RETRACTING') {
      pm.cannonExtend = Math.max(0, 1 - pm.cannonTimerMs / 320);
      if (pm.cannonTimerMs >= 320) {
        pm.cannonPhase = 'IDLE';
        pm.cannonTimerMs = 0;
        pm.cannonExtend = 0;
      }
    }
  }

  ejectFromItemShop(): void {
    if (this.state.phase !== 'ITEM_SHOP') return;

    this.audio.stopItemShopMusic();

    // Close the Treasure Chest lid until the player completes the Main Ramp again
    this.state.itemShopOpen = false;
    this.syncHardwareMods();
    this.state.phase = 'PLAYING';
    this.ballOnRamp = false;
    this.ballOnItemShopBranch = false;
    this.ball.collisionFilter.mask = 0;

    // Begin Pirate Ship Cannon slide-out & fire animation!
    this.itemShop.cannonPhase = 'AIMING';
    this.itemShop.cannonTimerMs = 0;
    this.itemShop.cannonExtend = 0;
    this.itemShop.cannonRecoil = 0;
    this.itemShop.cannonMuzzleFlashMs = 0;
    this.itemShop.cannonBallHeld = true;
    Matter.Body.setPosition(this.ball, { x: 257, y: 172 });
    Matter.Body.setVelocity(this.ball, { x: 0, y: 0 });
    Matter.Body.setAngularVelocity(this.ball, 0);
    this.prevBallX = 257;
    this.prevBallY = 172;

    this.audio.playCannonFuse();
  }

  private onUnderwaterCaveEntered(): void {
    if (this.ballOnRamp || this.state.phase !== 'PLAYING' || this.state.isTilted) return;
    if (this.underwaterCave.phase !== 'IDLE' || this.boss1Core.phase !== 'IDLE') return;
    if (this.simTimeMs - this.lastCaveEjectMs < 950) return;

    if (this.catchMode.phase !== 'IDLE' || this.state.upgradeModeActive) {
      this.lastCaveEjectMs = this.simTimeMs;
      this.underwaterCave.flashMs = 180;
      Matter.Body.setVelocity(this.ball, { x: 4.0, y: 5.5 });
      this.audio.playPopBumper();
      this.state.popups.push({
        x: this.underwaterCave.x,
        y: this.underwaterCave.y - 22,
        text: this.state.upgradeModeActive ? 'UPG PAUSE' : 'CATCH PAUSE',
        color: '#FFE066',
        lifeMs: 800,
        maxLifeMs: 800,
      });
      return;
    }

    this.underwaterCave.phase = 'SWALLOWING';
    this.underwaterCave.timerMs = 0;
    this.underwaterCave.ballInCave = true;
    this.underwaterCave.ballDepth = 0;
    this.underwaterCave.caveTargetProgress = 0;
    this.underwaterCave.caveTargetClawThrust = 0;
    this.underwaterCave.flashMs = 200;

    // Hold the ball inside the cave mouth while CaveTarget gets ready to push it back out
    this.ball.collisionFilter.mask = COLLISION_CATEGORY.WALL;
    Matter.Body.setVelocity(this.ball, { x: 0, y: 0 });
    Matter.Body.setAngularVelocity(this.ball, 0);

    this.audio.playCaveEnter();
    this.triggerHaptic(14);
    this.state.spawnBubbles(this.underwaterCave.x, this.underwaterCave.y + 4, 8);
    this.state.reportMissionEvent('center_pocket', this.underwaterCave.x, this.underwaterCave.y);
  }

  private onMiniTargetAHit(): void {
    const now = this.simTimeMs;
    if (now - this.lastMiniTargetAHitMs < 130) return;
    if (this.ballOnRamp || this.state.phase !== 'PLAYING' || this.state.isTilted) return;
    if (this.miniBossA.phase !== 'IDLE') return;
    this.lastMiniTargetAHitMs = now;

    // Lively outward rebound away from MiniTargetA's face so the ball never pins against the kelp
    const dx = this.ball.position.x - this.miniTargetA.x;
    const dy = this.ball.position.y - this.miniTargetA.y;
    const dist = Math.hypot(dx, dy) || 1;
    const nx = dx / dist;
    const ny = dy / dist;
    const kick = 8.4;
    Matter.Body.setVelocity(this.ball, {
      x: nx * kick,
      y: ny * kick,
    });

    this.miniTargetA.flashMs = 220;
    this.miniTargetA.recoilMs = 380;
    this.miniTargetA.hits = Math.min(3, this.miniTargetA.hits + 1);
    if (this.miniTargetA.hits < 3) {
      this.audio.playDropTargetHit();
    }
    this.triggerHaptic(14);
    this.camera.triggerShake(1.2, 80);
    this.state.spawnBubbles(this.miniTargetA.x + 2, this.miniTargetA.y, 8);
    this.state.awardMiniTargetAHit(this.miniTargetA.x + 6, this.miniTargetA.y, this.miniTargetA.hits);

    if (this.miniTargetA.hits >= 3) {
      this.startMiniBossAEvent();
    }
  }

  private onFrenzyTargetHit(): void {
    const now = this.simTimeMs;
    if (now - this.lastFrenzyTargetHitMs < 130) return;
    if (this.ballOnRamp || this.state.phase !== 'PLAYING' || this.state.isTilted) return;
    if (this.frenzyTarget.phase !== 'IDLE') return;
    this.lastFrenzyTargetHitMs = now;

    this.frenzyTarget.hits = Math.min(3, this.frenzyTarget.hits + 1);

    if (this.frenzyTarget.hits >= 3) {
      // 3rd hit: Dramatic Psychic Fangs chomp & 12s 2X Dazzling Frenzy!
      this.frenzyTarget.phase = 'CHOMPING';
      this.frenzyTarget.phaseTimerMs = 0;
      this.frenzyTarget.ballCaptured = true;
      this.frenzyTarget.flashMs = 650;
      this.frenzyTarget.recoilMs = 0;
      this.frenzyTarget.jawSnapMs = 650;
      this.frenzyTarget.prismWaveMs = 980;
      this.ball.collisionFilter.mask = 0;
      Matter.Body.setPosition(this.ball, { x: this.frenzyTarget.x + 12, y: this.frenzyTarget.y + 1 });
      Matter.Body.setVelocity(this.ball, { x: 0, y: 0 });
      Matter.Body.setAngularVelocity(this.ball, 0);
      this.prevBallX = this.frenzyTarget.x + 12;
      this.prevBallY = this.frenzyTarget.y + 1;

      this.audio.playFrenzyTargetChomp();
      this.triggerHaptic(28);
      this.camera.triggerShake(2.2, 160);
      this.state.spawnBubbles(this.frenzyTarget.x + 8, this.frenzyTarget.y, 16);
      this.state.awardFrenzyTargetPsychicFangs(this.frenzyTarget.x + 6, this.frenzyTarget.y);
      return;
    }

    // Hits 1 & 2: lively outward rebound away from FrenzyTarget's face so the ball never pins against the kelp
    const dx = this.ball.position.x - this.frenzyTarget.x;
    const dy = this.ball.position.y - this.frenzyTarget.y;
    const dist = Math.hypot(dx, dy) || 1;
    const nx = dx / dist;
    const ny = dy / dist;
    const kick = 8.6;
    Matter.Body.setVelocity(this.ball, {
      x: nx * kick,
      y: ny * kick,
    });

    this.frenzyTarget.flashMs = 240;
    this.frenzyTarget.recoilMs = 380;
    this.frenzyTarget.jawSnapMs = 320;
    this.audio.playDropTargetHit();
    this.triggerHaptic(14);
    this.camera.triggerShake(1.2, 80);
    this.state.spawnBubbles(this.frenzyTarget.x + 2, this.frenzyTarget.y, 8);
    this.state.awardFrenzyTargetHit(this.frenzyTarget.x + 6, this.frenzyTarget.y, this.frenzyTarget.hits);
  }

  private resetFrenzyTarget(): void {
    this.frenzyTarget.hits = 0;
    this.frenzyTarget.phase = 'IDLE';
    this.frenzyTarget.phaseTimerMs = 0;
    this.frenzyTarget.ballCaptured = false;
    this.frenzyTarget.flashMs = 0;
    this.frenzyTarget.recoilMs = 0;
    this.frenzyTarget.jawSnapMs = 0;
    this.frenzyTarget.prismWaveMs = 0;
  }

  private updateFrenzyTarget(fixedDtMs: number): void {
    const bx = this.frenzyTarget;
    if (bx.flashMs > 0) bx.flashMs = Math.max(0, bx.flashMs - fixedDtMs);
    if (bx.recoilMs > 0) bx.recoilMs = Math.max(0, bx.recoilMs - fixedDtMs);
    if (bx.jawSnapMs > 0) bx.jawSnapMs = Math.max(0, bx.jawSnapMs - fixedDtMs);
    if (bx.prismWaveMs > 0) bx.prismWaveMs = Math.max(0, bx.prismWaveMs - fixedDtMs);

    if (bx.phase === 'CHOMPING') {
      bx.phaseTimerMs += fixedDtMs;
      const chompDur = 650;
      const jitter = Math.sin(bx.phaseTimerMs * 0.06) * 1.1;
      const holdX = bx.x + 12 + jitter;
      const holdY = bx.y + 1;
      Matter.Body.setPosition(this.ball, { x: holdX, y: holdY });
      Matter.Body.setVelocity(this.ball, { x: 0, y: 0 });
      this.prevBallX = holdX;
      this.prevBallY = holdY;

      if (bx.phaseTimerMs >= chompDur) {
        // PSYCHIC SPIT! Blast the ball cleanly down-left into open playfield
        bx.phase = 'SPITTING';
        bx.phaseTimerMs = 0;
        bx.ballCaptured = false;
        bx.hits = 0;
        bx.recoilMs = 260;
        this.lastFrenzyTargetHitMs = this.simTimeMs;

        const spitX = bx.x + 14;
        const spitY = bx.y + 10;
        const spitVx = -(7.4 + Math.random() * 1.4);
        const spitVy = 4.6 + Math.random() * 1.2;
        this.ball.collisionFilter.mask = COLLISION_CATEGORY.WALL | COLLISION_CATEGORY.PLAYFIELD;
        Matter.Body.setPosition(this.ball, { x: spitX, y: spitY });
        Matter.Body.setVelocity(this.ball, { x: spitVx, y: spitVy });
        this.prevBallX = spitX;
        this.prevBallY = spitY;

        this.audio.playFrenzyTargetSpit();
        this.triggerHaptic(22);
        this.camera.triggerShake(1.8, 110);
        this.state.spawnBubbles(spitX, spitY, 14);
      }
      return;
    }

    if (bx.phase === 'SPITTING') {
      bx.phaseTimerMs += fixedDtMs;
      if (bx.phaseTimerMs >= 180) {
        bx.phase = 'IDLE';
        bx.phaseTimerMs = 0;
      }
    }
  }

  private onPirateShipHit(): void {
    const now = this.simTimeMs;
    if (now - this.lastPirateShipHitMs < 140) return;
    if (this.ballOnRamp || this.state.phase !== 'PLAYING' || this.state.isTilted) return;
    this.lastPirateShipHitMs = now;

    // Lively outward rebound away from the shipwreck hull so balls never trap near the plunger exit
    const hullY = this.itemShop.y + 8;
    const dx = this.ball.position.x - this.itemShop.x;
    const dy = this.ball.position.y - hullY;
    const dist = Math.hypot(dx, dy) || 1;
    let nx = dx / dist;
    let ny = dy / dist;
    if (nx > 0.55) {
      // Gently steer right-flank hits downward/left so they stay in active play
      nx = -0.35;
      ny = Math.max(0.65, ny);
      const nLen = Math.hypot(nx, ny);
      nx /= nLen;
      ny /= nLen;
    }
    const kick = 9.0;
    Matter.Body.setVelocity(this.ball, {
      x: nx * kick,
      y: ny * kick,
    });

    this.itemShop.flashMs = 220;
    this.itemShop.recoilMs = 260;
    this.audio.playPirateShipHit();
    this.triggerHaptic(15);
    this.camera.triggerShake(1.4, 85);
    this.state.spawnBubbles(this.itemShop.x, this.itemShop.y + 6, 9);
    this.state.awardPirateShipHit(this.itemShop.x - 4, this.itemShop.y - 10);
    this.state.reportMissionEvent('armory_door', this.itemShop.x, this.itemShop.y);
  }

  private startMiniBossAEvent(): void {
    this.miniBossA.phase = 'EMERGING';
    this.miniBossA.timerMs = 0;
    this.miniBossA.emergeProgress = 0;
    this.miniBossA.wavePhase = 0;
    this.miniBossA.hits = 0;
    this.miniBossA.hitAwarded = false;
    this.miniBossA.flashMs = 240;
    if (this.miniTargetABody) {
      this.miniTargetABody.collisionFilter.mask = 0;
    }

    this.audio.playMiniBossAEmerge();
    this.camera.triggerShake(1.6, 120);
    this.triggerHaptic(22);
    this.state.spawnBubbles(this.miniTargetA.x, this.miniTargetA.y, 14);
  }

  private resetMiniBossA(): void {
    this.miniBossA.phase = 'IDLE';
    this.miniBossA.timerMs = 0;
    this.miniBossA.emergeProgress = 0;
    this.miniBossA.hits = 0;
    this.miniBossA.hitAwarded = false;
    this.miniBossA.flashMs = 0;
    if (this.miniTargetABody) {
      this.miniTargetABody.collisionFilter.mask = COLLISION_CATEGORY.BALL;
    }
  }

  private updateMiniBossA(fixedDtMs: number): void {
    const m = this.miniBossA;
    if (m.phase === 'IDLE') return;

    if (m.flashMs > 0) {
      m.flashMs = Math.max(0, m.flashMs - fixedDtMs);
    }

    // Pause MiniBossA's retreat countdown while a ball is already riding the Main Hydro Tube toward her!
    const holdWaitForIncomingRamp =
      m.phase === 'WAITING' && this.ballOnRamp && !this.ballOnItemShopBranch;
    if (!holdWaitForIncomingRamp) {
      m.timerMs += fixedDtMs;
    }
    m.wavePhase += fixedDtMs * 0.0044;

    if (m.phase === 'EMERGING') {
      const dur = 580;
      m.emergeProgress = Math.min(1, m.timerMs / dur);
      if (Math.random() < 0.14) {
        this.state.spawnBubbles(84, 434 + m.emergeProgress * 70, 1);
      }
      if (m.timerMs >= dur) {
        m.phase = 'WAITING';
        m.timerMs = 0;
        m.emergeProgress = 1;
      }
    } else if (m.phase === 'WAITING') {
      m.emergeProgress = 1;
      if (Math.random() < 0.08) {
        this.state.spawnBubbles(88, 424 + Math.random() * 116, 1);
      }
      if (m.timerMs >= m.waitDurationMs) {
        m.phase = 'RETREATING';
        m.timerMs = 0;
      }
    } else if (m.phase === 'RETREATING') {
      const dur = 540;
      m.emergeProgress = Math.max(0, 1 - m.timerMs / dur);
      if (m.timerMs >= dur) {
        this.resetMiniBossA();
        this.miniTargetA.hits = 0;
      }
      return;
    }

    // Dynamic boss hitbox along MiniBossA's exposed coils, head & mosaic fan tail on the Descent Hydro Tube!
    // 350ms spawn grace after MiniTargetA hit #3 so the rebounding ball does not auto-hit MiniBossA on frame 1!
    const readyForHit =
      m.phase === 'WAITING' || (m.phase === 'EMERGING' && m.timerMs > 350);
    if (
      readyForHit &&
      !m.hitAwarded &&
      this.simTimeMs - this.lastMiniBossAHitMs >= 180 &&
      !this.ballOnRamp &&
      !this.underwaterCave.ballInCave &&
      !this.holeTargetCove.ballInHole &&
      !this.rampGateGate.sideCatchActive &&
      !this.whirlpool.ballCaptured &&
      !this.state.isTilted &&
      this.state.phase === 'PLAYING'
    ) {
      const hitNodes = [
        // Right-side coils, head & mosaic fan tail (open mid-playfield side)
        { x: 94, y: 424, r: 16 }, // Graceful head & brow fins
        { x: 86, y: 454, r: 14 }, // Upper tube coil (right)
        { x: 84, y: 486, r: 14 }, // Mid tube coil (right)
        { x: 82, y: 516, r: 14 }, // Lower tube coil (right)
        { x: 84, y: 542, r: 15 }, // Iridescent mosaic fan tail
        // Left-side coils wrapping around the Descent Hydro Tube (left orbit / spinner side)
        { x: 64, y: 432, r: 15 }, // Upper coil (left)
        { x: 62, y: 466, r: 15 }, // Upper-mid coil (left)
        { x: 60, y: 500, r: 15 }, // Lower-mid coil (left)
        { x: 62, y: 534, r: 15 }, // Lower tail wrap (left)
      ];
      for (const node of hitNodes) {
        const dx = this.ball.position.x - node.x;
        const dy = this.ball.position.y - node.y;
        const dist = Math.hypot(dx, dy);
        if (dist <= BALL_CONFIG.radius + node.r) {
          this.lastMiniBossAHitMs = this.simTimeMs;
          // Deflect cleanly outward from whichever side of the Hydro Tube was struck (left or right!)
          const hitFromLeft = this.ball.position.x < 72;
          const rawNx = dist > 0.01 ? dx / dist : hitFromLeft ? -1 : 1;
          const rawNy = dist > 0.01 ? dy / dist : -0.25;
          const nx = hitFromLeft ? Math.min(-0.4, rawNx) : Math.max(0.45, rawNx);
          const nLen = Math.hypot(nx, rawNy) || 1;
          const curVel = Matter.Body.getVelocity(this.ball);
          const bounceSpeed = Math.max(11.0, Math.min(14.5, Math.hypot(curVel.x, curVel.y) * 1.1 + 3.5));
          Matter.Body.setVelocity(this.ball, {
            x: (nx / nLen) * bounceSpeed,
            y: (rawNy / nLen) * bounceSpeed,
          });

          this.registerMiniBossAHit(node.x, node.y);
          break;
        }
      }
    }
  }

  private registerMiniBossAHit(hitX: number, hitY: number): void {
    const m = this.miniBossA;
    const canHitPhase =
      m.phase === 'WAITING' ||
      m.phase === 'EMERGING' ||
      (m.phase === 'RETREATING' && m.emergeProgress > 0.2);
    if (m.hitAwarded || !canHitPhase || this.state.isTilted) return;
    this.lastMiniBossAHitMs = this.simTimeMs;

    m.hits = Math.min(3, m.hits + 1);
    if (m.hits >= 3) {
      m.hitAwarded = true;
      m.flashMs = 380;
      m.phase = 'RETREATING';
      m.timerMs = 0;

      this.audio.playSideBossAHit();
      this.triggerHaptic(25);
      this.camera.triggerShake(2.1, 130);
      this.state.spawnBubbles(hitX + 4, hitY, 16);
      this.state.awardMiniBossAHit(hitX + 12, hitY, 3);
    } else {
      // Hits 1 & 2: flash, award points, and refresh the 5-second window for the next hit!
      m.flashMs = 260;
      if (m.phase === 'WAITING') {
        m.timerMs = 0;
      }
      this.audio.playDropTargetHit();
      this.triggerHaptic(18);
      this.camera.triggerShake(1.5, 95);
      this.state.spawnBubbles(hitX + 4, hitY, 10);
      this.state.awardMiniBossAHit(hitX + 12, hitY, m.hits);
    }
  }

  private resetUnderwaterCave(): void {
    this.underwaterCave.phase = 'IDLE';
    this.underwaterCave.timerMs = 0;
    this.underwaterCave.ballInCave = false;
    this.underwaterCave.ballDepth = 0;
    this.underwaterCave.caveTargetProgress = 0;
    this.underwaterCave.caveTargetClawThrust = 0;
    this.underwaterCave.flashMs = 0;
  }

  private updateUnderwaterCave(fixedDtMs: number): void {
    const cave = this.underwaterCave;
    if (cave.flashMs > 0) {
      cave.flashMs = Math.max(0, cave.flashMs - fixedDtMs);
    }
    if (cave.phase === 'IDLE') return;

    cave.timerMs += fixedDtMs;

    if (cave.phase === 'SWALLOWING') {
      const dur = 240;
      const frac = Math.min(1, cave.timerMs / dur);
      cave.ballDepth = frac;
      const targetX = cave.x;
      const targetY = cave.y + 6 - frac * 6;
      const bx = this.ball.position.x + (targetX - this.ball.position.x) * 0.25;
      const by = this.ball.position.y + (targetY - this.ball.position.y) * 0.25;
      Matter.Body.setPosition(this.ball, { x: bx, y: by });
      Matter.Body.setVelocity(this.ball, { x: 0, y: 0 });
      this.prevBallX = bx;
      this.prevBallY = by;

      if (cave.timerMs >= dur) {
        cave.phase = 'CAVETARGET_EMERGE';
        cave.timerMs = 0;
      }
      return;
    }

    if (cave.phase === 'CAVETARGET_EMERGE') {
      const dur = 320;
      const frac = Math.min(1, cave.timerMs / dur);
      cave.caveTargetProgress = frac;
      // CaveTarget pushes the ball back forward toward the cave exit as its claws extend!
      const pushBack = Math.max(0, (frac - 0.35) / 0.65);
      cave.ballDepth = Math.max(0, 1 - pushBack * 0.9);
      cave.caveTargetClawThrust = pushBack;

      const bx = cave.x;
      const by = cave.y + pushBack * 17;
      Matter.Body.setPosition(this.ball, { x: bx, y: by });
      Matter.Body.setVelocity(this.ball, { x: 0, y: 0 });
      this.prevBallX = bx;
      this.prevBallY = by;

      if (cave.timerMs >= dur) {
        // BAM! CaveTarget shoves the ball cleanly out of the cave into mid-playfield and awards points!
        cave.ballInCave = false;
        cave.ballDepth = 0;
        cave.caveTargetClawThrust = 1;
        cave.flashMs = 240;
        cave.phase = 'CAVETARGET_RETREAT';
        cave.timerMs = 0;
        this.lastCaveEjectMs = this.simTimeMs;

        this.ball.collisionFilter.mask = COLLISION_CATEGORY.WALL | COLLISION_CATEGORY.PLAYFIELD;
        // CaveTarget randomly throws the ball either down-left or down-right (never a cheap center drain!)
        const throwDir = Math.random() < 0.5 ? -1 : 1;
        const ejectX = cave.x + throwDir * 2;
        const ejectY = cave.y + 22;
        const spreadVx =
          throwDir > 0
            ? 2.6 + (Math.random() - 0.5) * 1.0
            : -(2.4 + (Math.random() - 0.5) * 0.9);
        const ejectVy = 6.2;
        Matter.Body.setPosition(this.ball, { x: ejectX, y: ejectY });
        Matter.Body.setVelocity(this.ball, { x: spreadVx, y: ejectVy });
        this.prevBallX = ejectX;
        this.prevBallY = ejectY;

        cave.caveTargetHits = Math.min(3, cave.caveTargetHits + 1);
        if (cave.caveTargetHits < 3) {
          this.audio.playCaveTargetPush();
        }
        this.triggerHaptic(20);
        this.camera.triggerShake(1.6, 95);
        this.state.spawnBubbles(ejectX, ejectY, 10);

        this.state.awardCaveTargetCave(cave.x, cave.y - 6, cave.caveTargetHits);
        if (cave.caveTargetHits >= 3) {
          this.startBoss1CoreEvent();
        }
      }
      return;
    }

    if (cave.phase === 'CAVETARGET_RETREAT') {
      const dur = 340;
      const frac = Math.min(1, cave.timerMs / dur);
      const retreatFrac = Math.max(0, (frac - 0.25) / 0.75);
      cave.caveTargetProgress = Math.max(0, 1 - retreatFrac);
      cave.caveTargetClawThrust = Math.max(0, 1 - frac * 2.5);

      if (cave.timerMs >= dur) {
        this.resetUnderwaterCave();
    this.resetHoleTargetCove();
    this.cancelRampGateSideCatch();
    this.resetItemShopCannon();
    this.audio.stopItemShopMusic();
      }
    }
  }

  private startBoss1CoreEvent(): void {
    this.boss1CoreSpawnCount += 1;
    // On the 3rd normal Boss1Core spawn from the CaveTarget Cave, plunge into Boss1Core's Abyssal Cavern!
    if (this.boss1CoreSpawnCount >= 3) {
      this.boss1CoreSpawnCount = 0;
      this.enterBossArena('table1');
      return;
    }
    this.boss1Core.phase = 'EMERGING';
    this.boss1Core.timerMs = 0;
    this.boss1Core.x = this.underwaterCave.x;
    this.boss1Core.y = this.underwaterCave.y;
    this.boss1Core.emergeProgress = 0;
    this.boss1Core.wavePhase = 0;
    this.boss1Core.hitAwarded = false;
    this.boss1Core.flashMs = 180;

    this.audio.playBoss1CoreEmerge();
    this.camera.triggerShake(1.9, 130);
    this.triggerHaptic(24);
    this.state.spawnBubbles(this.underwaterCave.x, this.underwaterCave.y + 8, 12);
  }

  private resetBoss1Core(): void {
    this.boss1Core.phase = 'IDLE';
    this.boss1Core.timerMs = 0;
    this.boss1Core.x = this.underwaterCave.x;
    this.boss1Core.y = this.underwaterCave.y;
    this.boss1Core.emergeProgress = 0;
    this.boss1Core.hitAwarded = false;
    this.boss1Core.flashMs = 0;
  }

  private updateBoss1Core(fixedDtMs: number): void {
    const k = this.boss1Core;
    if (k.phase === 'IDLE') return;

    if (k.flashMs > 0) {
      k.flashMs = Math.max(0, k.flashMs - fixedDtMs);
    }

    k.timerMs += fixedDtMs;
    k.wavePhase += fixedDtMs * 0.0042;
    const baseX = this.underwaterCave.x;
    const baseY = this.underwaterCave.y;

    if (k.phase === 'EMERGING') {
      const dur = 440;
      const frac = Math.min(1, k.timerMs / dur);
      k.emergeProgress = frac;
      k.x = baseX;
      k.y = baseY + frac * 30;
      if (k.timerMs >= dur) {
        k.phase = 'ACTIVE';
        k.timerMs = 0;
      }
    } else if (k.phase === 'ACTIVE') {
      k.emergeProgress = 1;
      // Scuttle side-to-side menacingly in open water in front of CaveTarget Cove for 6.5s
      k.x = baseX + 8 + Math.sin(k.wavePhase) * 18;
      k.y = baseY + 30 + Math.cos(k.wavePhase * 2) * 3;
      if (Math.random() < 0.08) {
        this.state.spawnBubbles(k.x + 12, k.y - 4, 1);
      }
      if (k.timerMs >= 6500) {
        k.phase = 'RETREATING';
        k.timerMs = 0;
      }
    } else if (k.phase === 'RETREATING') {
      const dur = 480;
      const frac = Math.min(1, k.timerMs / dur);
      k.emergeProgress = Math.max(0, 1 - frac);
      k.x = k.x + (baseX - k.x) * 0.14;
      k.y = baseY + k.emergeProgress * 30;
      if (k.timerMs >= dur) {
        this.resetBoss1Core();
        this.underwaterCave.caveTargetHits = 0;
      }
      return;
    }

    // Dynamic boss hitbox while Boss1Core is emerged & active!
    // Small 280ms spawn grace after CaveTarget's shove so the ball ejecting from hit #3 doesn't auto-bonk Boss1Core on frame 1!
    const readyForHit =
      k.phase === 'ACTIVE' || (k.phase === 'EMERGING' && k.timerMs > 300);
    if (
      readyForHit &&
      !k.hitAwarded &&
      !this.ballOnRamp &&
      !this.underwaterCave.ballInCave &&
      !this.holeTargetCove.ballInHole &&
      !this.rampGateGate.sideCatchActive &&
      !this.state.isTilted &&
      this.state.phase === 'PLAYING'
    ) {
      const dx = this.ball.position.x - k.x;
      const dy = this.ball.position.y - k.y;
      const dist = Math.hypot(dx, dy);
      const hitRadius = BALL_CONFIG.radius + 18;
      if (dist <= hitRadius) {
        const nx = dist > 0.01 ? dx / dist : 0;
        const ny = dist > 0.01 ? dy / dist : 1;
        const curVel = Matter.Body.getVelocity(this.ball);
        const bounceSpeed = Math.max(11.0, Math.min(14.5, Math.hypot(curVel.x, curVel.y) * 1.1 + 3.5));
        Matter.Body.setVelocity(this.ball, {
          x: nx * bounceSpeed,
          y: ny * bounceSpeed,
        });

        k.hitAwarded = true;
        k.flashMs = 360;
        k.phase = 'RETREATING';
        k.timerMs = 0;
        this.lastCaveEjectMs = this.simTimeMs;

        this.audio.playSideBossAHit();
        this.triggerHaptic(25);
        this.camera.triggerShake(2.2, 130);
        this.state.spawnBubbles(k.x, k.y, 14);
        this.state.awardBoss1CoreHit(k.x, k.y);
      }
    }
  }

  sampleSideBossASpline(u: number): { x: number; y: number; angle: number } {
    // Smooth loop emerging out of Top Coral Hole (302,377) -> arching across mid-playfield -> diving into Bottom Coral Hole (306,449)
    const pts: readonly Vec2[] = [
      { x: 306, y: 377 },
      { x: 274, y: 368 },
      { x: 214, y: 342 },
      { x: 150, y: 392 },
      { x: 158, y: 464 },
      { x: 222, y: 492 },
      { x: 284, y: 454 },
      { x: 310, y: 449 },
    ];
    const segCount = pts.length - 1;
    const clamped = Math.max(0, Math.min(1, u));
    const scaled = clamped * segCount;
    const idx = Math.min(segCount - 1, Math.floor(scaled));
    const t = scaled - idx;

    const p0 = pts[Math.max(0, idx - 1)];
    const p1 = pts[idx];
    const p2 = pts[Math.min(pts.length - 1, idx + 1)];
    const p3 = pts[Math.min(pts.length - 1, idx + 2)];

    const t2 = t * t;
    const t3 = t2 * t;
    // Centripetal-like Catmull-Rom spline position
    const x0 =
      0.5 *
      (2 * p1.x +
        (-p0.x + p2.x) * t +
        (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 +
        (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3);
    const y0 =
      0.5 *
      (2 * p1.y +
        (-p0.y + p2.y) * t +
        (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 +
        (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3);

    // Tangent derivative
    const dx =
      0.5 *
      ((-p0.x + p2.x) +
        2 * (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t +
        3 * (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t2);
    const dy =
      0.5 *
      ((-p0.y + p2.y) +
        2 * (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t +
        3 * (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t2);
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;

    // Gentle serpentine undulation tapering cleanly to 0 at both reef holes
    const holeEnv = Math.sin(Math.PI * clamped);
    const wave = Math.sin(clamped * 15 - this.sideBossA.wavePhase) * 4.5 * holeEnv;
    return {
      x: x0 + nx * wave,
      y: y0 + ny * wave,
      angle: Math.atan2(dy, dx),
    };
  }

  private resetHoleTargetCove(): void {
    if (this.holeTargetCove.ballInHole) {
      this.ball.collisionFilter.mask = COLLISION_CATEGORY.WALL | COLLISION_CATEGORY.PLAYFIELD;
    }
    this.holeTargetCove.phase = 'IDLE';
    this.holeTargetCove.holeIndex = -1;
    this.holeTargetCove.timerMs = 0;
    this.holeTargetCove.ballInHole = false;
    this.holeTargetCove.ballDepth = 0;
    this.holeTargetCove.pushProgress = 0;
    this.holeTargetCove.flashMs = 0;
    this.holeTargetCove.exitMode = 'side';
  }

  private onHoleTargetHoleEntered(holeIndex: number): void {
    const target = this.dropTargets[holeIndex];
    if (!target || !target.isDown) return;
    if (this.state.phase !== 'PLAYING' || this.state.isTilted || this.ballOnRamp || this.skyway.active) {
      return;
    }
    if (this.sideBossA.active || this.dropBankResetTimerMs > 0 || this.state.upgradeModeActive) return;
    if (this.holeTargetCove.phase !== 'IDLE') return;
    if (
      this.underwaterCave.ballInCave ||
      this.rampGateGate.sideCatchActive ||
      this.whirlpool.ballCaptured ||
      this.catchMode.ballCaptured ||
      this.frenzyTarget.ballCaptured ||
      this.itemShop.cannonBallHeld
    ) {
      return;
    }
    if (this.simTimeMs - (target.downAtMs ?? -Infinity) < 260) return;
    if (this.simTimeMs - this.lastHoleTargetHoleEjectMs < 650) return;

    this.holeTargetCove.phase = 'SWALLOWING';
    this.holeTargetCove.holeIndex = holeIndex;
    this.holeTargetCove.timerMs = 0;
    this.holeTargetCove.ballInHole = true;
    this.holeTargetCove.ballDepth = 0;
    this.holeTargetCove.pushProgress = 0;
    this.holeTargetCove.flashMs = 180;
    this.holeTargetCove.exitMode = Math.random() < 0.4 ? 'top' : 'side';

    this.ball.collisionFilter.mask = COLLISION_CATEGORY.WALL;
    Matter.Body.setVelocity(this.ball, { x: 0, y: 0 });
    Matter.Body.setAngularVelocity(this.ball, 0);

    this.audio.playCaveEnter();
    this.triggerHaptic(12);
    this.state.spawnBubbles(target.x + 12, target.y + 1, 7);
  }

  private updateHoleTargetCove(fixedDtMs: number): void {
    if (this.reefSideBossAGuard) {
      this.reefSideBossAGuard.collisionFilter.mask = this.sideBossA.active
        ? COLLISION_CATEGORY.BALL
        : 0;
    }

    const mc = this.holeTargetCove;
    if (mc.flashMs > 0) {
      mc.flashMs = Math.max(0, mc.flashMs - fixedDtMs);
    }

    if (mc.phase === 'IDLE') {
      if (
        this.state.phase === 'PLAYING' &&
        !this.state.isTilted &&
        !this.ballOnRamp &&
        !this.skyway.active &&
        !this.sideBossA.active &&
        !this.state.upgradeModeActive &&
        this.dropBankResetTimerMs <= 0 &&
        !this.underwaterCave.ballInCave &&
        !this.rampGateGate.sideCatchActive &&
        !this.whirlpool.ballCaptured &&
        !this.catchMode.ballCaptured &&
        !this.frenzyTarget.ballCaptured &&
        !this.itemShop.cannonBallHeld
      ) {
        for (const t of this.dropTargets) {
          if (!t.isDown) continue;
          const dist = Math.hypot(
            this.ball.position.x - (t.x + 15),
            this.ball.position.y - (t.y + 1),
          );
          if (dist <= 13) {
            this.onHoleTargetHoleEntered(t.index);
            break;
          }
        }
      }
      return;
    }

    const target = this.dropTargets[mc.holeIndex];
    if (!target) {
      this.resetHoleTargetCove();
      return;
    }

    const holeX = target.x + 16;
    const holeY = target.y + 1;
    mc.timerMs += fixedDtMs;

    if (mc.phase === 'SWALLOWING') {
      const dur = 180;
      const frac = Math.min(1, mc.timerMs / dur);
      mc.ballDepth = frac;
      const targetX = holeX + 1;
      const targetY = holeY;
      const bx = this.ball.position.x + (targetX - this.ball.position.x) * 0.28;
      const by = this.ball.position.y + (targetY - this.ball.position.y) * 0.28;
      Matter.Body.setPosition(this.ball, { x: bx, y: by });
      Matter.Body.setVelocity(this.ball, { x: 0, y: 0 });
      this.prevBallX = bx;
      this.prevBallY = by;

      if (mc.timerMs >= dur) {
        mc.phase = 'HOLETARGET_PUSH';
        mc.timerMs = 0;
        if (mc.exitMode === 'top') {
          Matter.Body.setPosition(this.ball, { x: mc.topHoleX, y: mc.topHoleY + 4 });
          this.prevBallX = mc.topHoleX;
          this.prevBallY = mc.topHoleY + 4;
          this.state.spawnBubbles(mc.topHoleX, mc.topHoleY, 6);
        }
      }
      return;
    }

    if (mc.phase === 'HOLETARGET_PUSH') {
      const dur = 240;
      const frac = Math.min(1, mc.timerMs / dur);
      mc.pushProgress = frac;
      const pushBack = Math.max(0, (frac - 0.25) / 0.75);
      mc.ballDepth = Math.max(0, 1 - pushBack);

      if (mc.exitMode === 'top') {
        const bx = mc.topHoleX - pushBack * 1;
        const by = mc.topHoleY + 4 - pushBack * 22;
        Matter.Body.setPosition(this.ball, { x: bx, y: by });
        Matter.Body.setVelocity(this.ball, { x: 0, y: 0 });
        this.prevBallX = bx;
        this.prevBallY = by;

        if (mc.timerMs >= dur) {
          mc.ballInHole = false;
          mc.ballDepth = 0;
          mc.pushProgress = 1;
          mc.flashMs = 220;
          target.flashMs = 200;
          mc.phase = 'HOLETARGET_RETREAT';
          mc.timerMs = 0;
          this.lastHoleTargetHoleEjectMs = this.simTimeMs;

          this.ball.collisionFilter.mask = COLLISION_CATEGORY.WALL | COLLISION_CATEGORY.PLAYFIELD;
          const ejectX = 293;
          const ejectY = 322;
          const vx = -0.1 + (Math.random() - 0.5) * 0.6;
          const vy = -(13.8 + Math.random() * 0.8);
          Matter.Body.setPosition(this.ball, { x: ejectX, y: ejectY });
          Matter.Body.setVelocity(this.ball, { x: vx, y: vy });
          this.prevBallX = ejectX;
          this.prevBallY = ejectY;

          const xAtk = this.state.powerBoostActive ? 2 : 1;
          const variantMult = target.isVariant ? 2 : 1;
          this.state.addScore(
            SCORE_VALUES.TOP_SPIT * xAtk * variantMult,
            true,
            ejectX - 18,
            ejectY - 14,
            target.isVariant ? PALETTE.YELLOW : PALETTE.BLUE,
          );
          this.state.popups.push({
            x: ejectX - 24,
            y: ejectY - 28,
            text: 'SKYWAY SPIT!',
            color: target.isVariant ? PALETTE.YELLOW : '#6CD6DC',
            lifeMs: 950,
            maxLifeMs: 950,
          });
          this.audio.playCaveTargetPush();
          if (target.isVariant) {
            this.audio.playVariantSparkle();
          }
          this.triggerHaptic(20);
          this.camera.triggerShake(1.7, 95);
          this.state.spawnBubbles(ejectX, ejectY, target.isVariant ? 18 : 14);
        }
        return;
      }

      const bx = holeX + 1 - pushBack * 19;
      const by = holeY - pushBack * 2;
      Matter.Body.setPosition(this.ball, { x: bx, y: by });
      Matter.Body.setVelocity(this.ball, { x: 0, y: 0 });
      this.prevBallX = bx;
      this.prevBallY = by;

      if (mc.timerMs >= dur) {
        mc.ballInHole = false;
        mc.ballDepth = 0;
        mc.pushProgress = 1;
        mc.flashMs = 200;
        target.flashMs = 200;
        mc.phase = 'HOLETARGET_RETREAT';
        mc.timerMs = 0;
        this.lastHoleTargetHoleEjectMs = this.simTimeMs;

        this.ball.collisionFilter.mask = COLLISION_CATEGORY.WALL | COLLISION_CATEGORY.PLAYFIELD;
        const ejectX = holeX - 20;
        const ejectY = holeY - 2;
        const vx = -(7.8 + Math.random() * 1.6);
        const vy = -(1.4 + Math.random() * 1.8) + (mc.holeIndex - 1) * 0.55;
        Matter.Body.setPosition(this.ball, { x: ejectX, y: ejectY });
        Matter.Body.setVelocity(this.ball, { x: vx, y: vy });
        this.prevBallX = ejectX;
        this.prevBallY = ejectY;

        const xAtk = this.state.powerBoostActive ? 2 : 1;
        const variantMult = target.isVariant ? 2 : 1;
        this.state.addScore(
          SCORE_VALUES.HOLE_PUSH * xAtk * variantMult,
          true,
          ejectX - 10,
          ejectY - 12,
          target.isVariant ? PALETTE.YELLOW : PALETTE.BLUE,
        );
        this.audio.playCaveTargetPush();
        if (target.isVariant) {
          this.audio.playVariantSparkle();
        }
        this.triggerHaptic(18);
        this.camera.triggerShake(1.4, 85);
        this.state.spawnBubbles(ejectX, ejectY, target.isVariant ? 14 : 10);
      }
      return;
    }

    if (mc.phase === 'HOLETARGET_RETREAT') {
      const dur = 200;
      const frac = Math.min(1, mc.timerMs / dur);
      mc.pushProgress = Math.max(0, 1 - frac);
      if (mc.timerMs >= dur) {
        this.resetHoleTargetCove();
      }
    }
  }

  private startSideBossAEvent(forceVariant?: boolean): void {
    const isVariant = forceVariant !== undefined ? forceVariant : this.state.rollVariant(0.25);
    this.resetHoleTargetCove();
    this.dropBankResetTimerMs = 0;
    this.sideBossA.active = true;
    this.sideBossA.isVariant = isVariant;
    this.sideBossA.headU = 0;
    this.sideBossA.hitAwarded = false;
    this.lastSideBossAHitMs = -Infinity;
    this.sideBossA.flashMs = isVariant ? 260 : 160;
    this.sideBossA.wavePhase = 0;

    this.audio.playSideBossARoar();
    if (isVariant) {
      this.audio.playVariantSparkle(0.32);
    }
    this.camera.triggerShake(isVariant ? 2.4 : 1.8, 150);
    this.triggerHaptic(24);
    this.state.spawnBubbles(286, 376, isVariant ? 18 : 12);
    this.state.showBanner(
      isVariant ? 'CRITICAL BOTNET!' : 'BOTNET!',
      isVariant ? '2X BONUS + BALL UP!' : 'HIT IT FOR BALL UPGRADE!',
      PALETTE.WHITE,
      isVariant ? PALETTE.RED : PALETTE.BLUE,
      isVariant ? 2000 : 1750,
    );
  }

  private resetSideBossA(): void {
    this.sideBossA.active = false;
    this.sideBossA.isVariant = false;
    this.sideBossA.headU = 0;
    this.sideBossA.hitAwarded = false;
    this.lastSideBossAHitMs = -Infinity;
    this.sideBossA.flashMs = 0;
  }

  private activateWhirlpool(): void {
    this.whirlpool.phase = 'ACTIVE';
    this.whirlpool.timerMs = 0;
    this.whirlpool.ballCaptured = false;
    this.whirlpool.ballDepth = 0;
    this.whirlpool.rewardAwarded = false;
    this.whirlpool.flashMs = 280;
    this.state.spawnBubbles(this.whirlpool.x, this.whirlpool.y, 12);
  }

  resetRampGateGate(): void {
    this.cancelRampGateSideCatch();
    const wg = this.rampGateGate;
    wg.berriesCollected = 0;
    wg.mouthOpen = false;
    wg.mouthOpenProgress = 0;
    wg.bounceMs = 0;
    wg.gulpMs = 0;
    wg.unlockFlashMs = 0;
    wg.berryRespawnDelayMs = 0;
    wg.lastSpotIndex = -1;
    wg.activeBerry = null;
    this.spawnNextBerry();
  }

  private spawnNextBerry(): void {
    const wg = this.rampGateGate;
    if (wg.mouthOpen || wg.berriesCollected >= wg.berriesRequired) {
      wg.activeBerry = null;
      return;
    }
    const spec = BERRY_SEQUENCE[wg.berriesCollected % BERRY_SEQUENCE.length];
    const candidates: number[] = [];
    for (let i = 0; i < BERRY_SPAWN_SPOTS.length; i++) {
      if (i === wg.lastSpotIndex) continue;
      const spot = BERRY_SPAWN_SPOTS[i];
      const distBall = Math.hypot(this.ball.position.x - spot.x, this.ball.position.y - spot.y);
      if (distBall >= 55) candidates.push(i);
    }
    const pickIdx =
      candidates.length > 0
        ? candidates[Math.floor(Math.random() * candidates.length)]
        : (wg.lastSpotIndex + 1) % BERRY_SPAWN_SPOTS.length;
    const spot = BERRY_SPAWN_SPOTS[pickIdx];
    wg.lastSpotIndex = pickIdx;
    wg.activeBerry = {
      kind: spec.kind,
      name: spec.name,
      x: spot.x,
      y: spot.y,
      spawnAnimMs: 260,
      bobPhase: Math.random() * Math.PI * 2,
    };
  }

  private updateRampGateGate(fixedDtMs: number): void {
    const wg = this.rampGateGate;
    if (this.rampGateLeftCheekBody) {
      this.rampGateLeftCheekBody.isSensor = wg.mouthOpen;
    }
    if (this.rampGateRightCheekBody) {
      this.rampGateRightCheekBody.isSensor = wg.mouthOpen;
    }
    if (wg.bounceMs > 0) wg.bounceMs = Math.max(0, wg.bounceMs - fixedDtMs);
    if (wg.gulpMs > 0) wg.gulpMs = Math.max(0, wg.gulpMs - fixedDtMs);
    if (wg.unlockFlashMs > 0) wg.unlockFlashMs = Math.max(0, wg.unlockFlashMs - fixedDtMs);
    if (wg.sideTurnMs > 0) wg.sideTurnMs = Math.max(0, wg.sideTurnMs - fixedDtMs);

    const targetOpen = wg.mouthOpen ? 1 : 0;
    const stepRate = fixedDtMs / 300;
    if (wg.mouthOpenProgress < targetOpen) {
      wg.mouthOpenProgress = Math.min(1, wg.mouthOpenProgress + stepRate);
    } else if (wg.mouthOpenProgress > targetOpen) {
      wg.mouthOpenProgress = Math.max(0, wg.mouthOpenProgress - stepRate);
    }

    if (wg.sideCatchActive) {
      wg.sideCatchTimerMs += fixedDtMs;
      const dur = 160;
      const targetX = wg.x;
      const targetY = wg.y + 4;
      const bx = this.ball.position.x + (targetX - this.ball.position.x) * 0.3;
      const by = this.ball.position.y + (targetY - this.ball.position.y) * 0.3;
      Matter.Body.setPosition(this.ball, { x: bx, y: by });
      Matter.Body.setVelocity(this.ball, { x: 0, y: 0 });
      this.prevBallX = bx;
      this.prevBallY = by;

      if (wg.sideCatchTimerMs >= dur) {
        const entrySpeed = wg.sideCatchEntrySpeed || 17.0;
        wg.sideCatchActive = false;
        wg.sideCatchTimerMs = 0;
        this.launchBallIntoHydroRamp(entrySpeed, true);
        this.camera.triggerShake(1.2, 75);
      }
      return;
    }

    if (
      wg.mouthOpen &&
      this.state.phase === 'PLAYING' &&
      !this.state.isTilted &&
      !this.ballOnRamp &&
      !this.skyway.active &&
      this.ball.position.y >= 316 &&
      !this.underwaterCave.ballInCave &&
      !this.holeTargetCove.ballInHole &&
      !this.whirlpool.ballCaptured &&
      !this.catchMode.ballCaptured &&
      !this.frenzyTarget.ballCaptured &&
      !this.itemShop.cannonBallHeld
    ) {
      const distLeft = Math.hypot(this.ball.position.x - 180, this.ball.position.y - 324);
      const distRight = Math.hypot(this.ball.position.x - 216, this.ball.position.y - 324);
      if (distLeft <= 16.5) {
        this.tryRampGateSideCatch(-1);
        return;
      }
      if (distRight <= 16.5) {
        this.tryRampGateSideCatch(1);
        return;
      }
    }

    if (wg.berryRespawnDelayMs > 0) {
      wg.berryRespawnDelayMs = Math.max(0, wg.berryRespawnDelayMs - fixedDtMs);
      if (wg.berryRespawnDelayMs === 0 && !wg.mouthOpen && !wg.activeBerry) {
        this.spawnNextBerry();
      }
    }

    const berry = wg.activeBerry;
    if (!berry) return;
    if (berry.spawnAnimMs > 0) {
      berry.spawnAnimMs = Math.max(0, berry.spawnAnimMs - fixedDtMs);
    }
    berry.bobPhase += fixedDtMs * 0.0055;

    if (
      this.state.phase === 'PLAYING' &&
      !this.state.isTilted &&
      !this.ballOnRamp &&
      !this.underwaterCave.ballInCave &&
      !this.holeTargetCove.ballInHole &&
      !this.rampGateGate.sideCatchActive &&
      !this.whirlpool.ballCaptured &&
      !this.catchMode.ballCaptured
    ) {
      const dist = Math.hypot(this.ball.position.x - berry.x, this.ball.position.y - berry.y);
      if (dist <= 21) {
        wg.berriesCollected = Math.min(wg.berriesRequired, wg.berriesCollected + 1);
        wg.activeBerry = null;
        this.state.spawnBubbles(berry.x, berry.y, 9);
        this.state.awardBerryPickup(
          berry.name,
          wg.berriesCollected,
          wg.berriesRequired,
          berry.x,
          berry.y,
        );
        if (wg.berriesCollected >= wg.berriesRequired) {
          wg.mouthOpen = true;
          wg.unlockFlashMs = 700;
          this.audio.playTopLanesComplete();
          this.triggerHaptic(22);
          this.camera.triggerShake(1.6, 110);
          this.state.spawnBubbles(wg.x, wg.y, 14);
        } else {
          wg.berryRespawnDelayMs = 180;
          this.audio.playTopLaneLit(wg.berriesCollected);
          this.triggerHaptic(12);
        }
      }
    }
  }

  private resetWhirlpool(): void {
    this.whirlpool.phase = 'IDLE';
    this.whirlpool.timerMs = 0;
    this.whirlpool.ballCaptured = false;
    this.whirlpool.ballDepth = 0;
    this.whirlpool.rewardAwarded = false;
    this.whirlpool.wheelVel = 0;
    this.whirlpool.brakeUsed = false;
    this.whirlpool.flashMs = 0;
    this.rouletteItemShopQueued = false;
    this.rouletteEvoModeQueued = false;
    this.activeWhirlpoolOptions = WHIRLPOOL_ROULETTE_OPTIONS;
  }

  getActiveWhirlpoolOptions(): readonly WhirlpoolBonusOption[] {
    return this.activeWhirlpoolOptions;
  }

  private getRouletteIndexForAngle(wheelAngle: number): number {
    const count = this.activeWhirlpoolOptions.length;
    const slice = (Math.PI * 2) / count;
    const twoPi = Math.PI * 2;
    const rel = (((-Math.PI / 2 - wheelAngle) % twoPi) + twoPi) % twoPi;
    return Math.floor(((rel + slice * 0.5) % twoPi) / slice) % count;
  }

  private updateWhirlpool(fixedDtMs: number): void {
    const wp = this.whirlpool;
    if (wp.flashMs > 0) {
      wp.flashMs = Math.max(0, wp.flashMs - fixedDtMs);
    }
    if (wp.phase === 'IDLE') return;

    // Don't tick or spin Whirlpool while Capture Mode or Upgrade Mode owns the centerpiece / hunt
    if (wp.phase === 'ACTIVE' && (this.catchMode.phase !== 'IDLE' || this.state.upgradeModeActive)) {
      return;
    }

    wp.spinPhase += fixedDtMs * (wp.phase === 'SUCKING' ? 0.015 : wp.phase === 'SPITTING' ? -0.018 : 0.0085);
    wp.timerMs += fixedDtMs;

    if (wp.phase === 'ACTIVE') {
      if (Math.random() < 0.08) {
        const ang = Math.random() * Math.PI * 2;
        const rad = 18 + Math.random() * 32;
        this.state.spawnBubbles(wp.x + Math.cos(ang) * rad, wp.y + Math.sin(ang) * rad, 1);
      }

      if (
        this.state.phase !== 'PLAYING' ||
        this.ballOnRamp ||
        this.underwaterCave.ballInCave ||
        this.holeTargetCove.ballInHole ||
        this.rampGateGate.sideCatchActive ||
        this.state.isTilted
      ) {
        return;
      }

      const dx = wp.x - this.ball.position.x;
      const dy = wp.y - this.ball.position.y;
      const dist = Math.hypot(dx, dy);

      // Swirling ocean vortex gently pulls nearby balls inward toward the Pinball eye
      if (dist < 68 && dist > 1) {
        const nx = dx / dist;
        const ny = dy / dist;
        // Tangential swirl direction (clockwise vortex)
        const tx = -ny;
        const ty = nx;
        const strength = (1 - dist / 68) * 0.42;
        const vel = Matter.Body.getVelocity(this.ball);
        Matter.Body.setVelocity(this.ball, {
          x: vel.x * 0.985 + (nx * 0.82 + tx * 0.32) * strength,
          y: vel.y * 0.985 + (ny * 0.82 + ty * 0.32) * strength,
        });
      }

      // Capture ball once it reaches the swirling inner vortex!
      if (dist <= 28) {
        wp.phase = 'SUCKING';
        wp.timerMs = 0;
        wp.ballCaptured = true;
        wp.ballDepth = 0;
        wp.suckStartRadius = Math.max(10, dist);
        wp.suckStartAngle = Math.atan2(this.ball.position.y - wp.y, this.ball.position.x - wp.x);
        wp.flashMs = 260;

        this.ball.collisionFilter.mask = COLLISION_CATEGORY.WALL;
        Matter.Body.setVelocity(this.ball, { x: 0, y: 0 });
        Matter.Body.setAngularVelocity(this.ball, 0);
        this.audio.playWhirlpoolSuck();
        this.triggerHaptic(18);
        this.camera.triggerShake(1.3, 120);
        this.state.spawnBubbles(wp.x, wp.y, 12);
      }
      return;
    }

    if (wp.phase === 'SUCKING') {
      const dur = 680;
      const frac = Math.min(1, wp.timerMs / dur);
      const ease = frac * frac;
      wp.ballDepth = frac;
      const rad = wp.suckStartRadius * (1 - ease);
      const ang = wp.suckStartAngle + frac * Math.PI * 3.8;
      const bx = wp.x + Math.cos(ang) * rad;
      const by = wp.y + Math.sin(ang) * rad;
      stepBallRoll(this.ballRoll, bx - this.prevBallX, by - this.prevBallY, BALL_CONFIG.radius);
      Matter.Body.setPosition(this.ball, { x: bx, y: by });
      Matter.Body.setVelocity(this.ball, { x: 0, y: 0 });
      this.prevBallX = bx;
      this.prevBallY = by;
      if (Math.random() < 0.25) {
        this.state.spawnBubbles(bx, by, 1);
      }

      if (wp.timerMs >= dur) {
        // Lock in active roulette slices (include UPG MODE! only if a caught TABLE 1 SPECIMEN can upgrade)
        this.activeWhirlpoolOptions =
          getUpgradableCandidates(this.state, 'table1').length > 0
            ? [...WHIRLPOOL_ROULETTE_OPTIONS, WHIRLPOOL_EVO_OPTION]
            : WHIRLPOOL_ROULETTE_OPTIONS;
        // Start spinning the random bonus roulette wheel!
        wp.wheelAngle = -Math.PI / 2 - Math.random() * Math.PI * 2;
        wp.startWheelAngle = wp.wheelAngle;
        wp.wheelVel = 0.0235;
        wp.brakeUsed = false;
        wp.currentIndex = this.getRouletteIndexForAngle(wp.wheelAngle);
        wp.selectedIndex = wp.currentIndex;
        wp.rewardAwarded = false;
        wp.phase = 'ROULETTE';
        wp.timerMs = 0;
        wp.flashMs = 200;
        this.audio.playRouletteTick(1);
      }
      return;
    }

    if (wp.phase === 'ROULETTE') {
      const stepScale = fixedDtMs / (1000 / 120);
      wp.wheelAngle += wp.wheelVel * fixedDtMs;
      const drag = wp.brakeUsed ? 0.9905 : 0.9938;
      wp.wheelVel *= Math.pow(drag, stepScale);

      const idx = this.getRouletteIndexForAngle(wp.wheelAngle);
      if (idx !== wp.currentIndex) {
        wp.currentIndex = idx;
        this.audio.playRouletteTick(Math.min(1, wp.wheelVel / 0.022));
        this.triggerHaptic(8);
      }

      Matter.Body.setPosition(this.ball, { x: wp.x, y: wp.y });
      Matter.Body.setVelocity(this.ball, { x: 0, y: 0 });
      this.prevBallX = wp.x;
      this.prevBallY = wp.y;

      if (wp.wheelVel <= 0.00048 || wp.timerMs >= 4200) {
        wp.wheelVel = 0;
        wp.selectedIndex = this.getRouletteIndexForAngle(wp.wheelAngle);
        wp.currentIndex = wp.selectedIndex;
        wp.phase = 'REVEAL';
        wp.timerMs = 0;
        wp.flashMs = 520;
        if (!wp.rewardAwarded) {
          wp.rewardAwarded = true;
          const won = this.activeWhirlpoolOptions[wp.selectedIndex] ?? WHIRLPOOL_ROULETTE_OPTIONS[0];
          this.state.awardWhirlpoolRouletteBonus(won.id, wp.x, wp.y);
          if (won.id === 'catchMode' && this.catchMode.phase === 'IDLE') {
            this.catchMode.queuedStart = true;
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
          this.state.spawnBubbles(wp.x, wp.y, 14);
        }
      }
      return;
    }

    if (wp.phase === 'REVEAL') {
      const dur = 950;
      Matter.Body.setPosition(this.ball, { x: wp.x, y: wp.y });
      Matter.Body.setVelocity(this.ball, { x: 0, y: 0 });
      this.prevBallX = wp.x;
      this.prevBallY = wp.y;
      if (wp.timerMs >= dur) {
        if (this.rouletteItemShopQueued) {
          this.resetWhirlpool();
          this.resetBottomLanes();
          this.openItemShopFromPlay();
          return;
        }
        if (this.rouletteBossArenaQueued) {
          this.resetWhirlpool();
          this.resetBottomLanes();
          this.rouletteBossArenaQueued = false;
          this.enterBossArena('table1');
          return;
        }
        wp.phase = 'SPITTING';
        wp.timerMs = 0;
        wp.flashMs = 260;
      }
      return;
    }

    if (wp.phase === 'SPITTING') {
      const dur = 240;
      const frac = Math.min(1, wp.timerMs / dur);
      wp.ballDepth = Math.max(0, 1 - frac);
      Matter.Body.setPosition(this.ball, { x: wp.x, y: wp.y - frac * 10 });
      Matter.Body.setVelocity(this.ball, { x: 0, y: 0 });
      this.prevBallX = wp.x;
      this.prevBallY = wp.y - frac * 10;

      if (wp.timerMs >= dur) {
        // GEYSER SPIT! Launch ball cleanly up-angled away from center drain and reset A-P-E-X!
        const dirX = Math.random() < 0.5 ? -1 : 1;
        const spitVx = dirX * (2.6 + Math.random() * 1.4);
        const spitVy = -(9.8 + Math.random() * 1.4);
        wp.ballCaptured = false;
        wp.ballDepth = 0;
        this.ball.collisionFilter.mask = COLLISION_CATEGORY.WALL | COLLISION_CATEGORY.PLAYFIELD;
        Matter.Body.setPosition(this.ball, { x: wp.x, y: wp.y - 12 });
        Matter.Body.setVelocity(this.ball, { x: spitVx, y: spitVy });
        this.prevBallX = wp.x;
        this.prevBallY = wp.y - 12;

        this.audio.playWhirlpoolSpit();
        this.triggerHaptic(22);
        this.camera.triggerShake(1.8, 100);
        this.state.spawnBubbles(wp.x, wp.y, 16);

        const shouldQueueEvo = this.rouletteEvoModeQueued;
        this.resetWhirlpool();
        this.resetBottomLanes();
        if (this.catchMode.queuedStart) {
          this.catchMode.queuedStart = false;
          this.startCatchMode();
        } else if (shouldQueueEvo) {
          this.state.upgradeModeQueued = true;
        }
      }
    }
  }

  private startCatchMode(forceSpeciesId?: Table1SpecimenId, forceVariant?: boolean): void {
    if (this.state.upgradeModeActive && !forceSpeciesId) return;
    const spec = forceSpeciesId
      ? TABLE1_SPECIMEN_BY_ID[forceSpeciesId]
      : this.state.table1Compendium.pickRandomEncounter();
    const isVariant =
      forceVariant !== undefined ? forceVariant : this.state.rollVariant(GAME_RULES.CAPTURE_VARIANT_CHANCE);
    const alreadyCaught = this.state.table1Compendium.getEntry(spec.id).caught;

    this.state.skywayPipCount = 0;
    this.state.table1Compendium.markSeen(spec.id);

    const cm = this.catchMode;
    const patrol = initCatchPatrol(CATCH_PATROL_BOUNDS.table1);
    cm.x = patrol.x;
    cm.y = patrol.y;
    cm.vx = patrol.vx;
    cm.patrolPhase = patrol.patrolPhase;
    cm.phase = 'APPEARING';
    cm.speciesId = spec.id;
    cm.isVariant = isVariant;
    cm.alreadyCaught = alreadyCaught;
    cm.hits = 0;
    cm.isRetry = false;
    cm.durationMs = this.state.shopStore.getCaptureModeDurationMs();
    cm.timeRemainingMs = cm.durationMs;
    cm.phaseTimerMs = 0;
    cm.wobbleCount = 0;
    cm.wobblesDone = 0;
    cm.willCatch = false;
    cm.usedMartTier4Ball = false;
    cm.catchBallTheme = this.state.getBallColorTheme();
    cm.wobbleAngle = 0;
    cm.ballCaptured = false;
    cm.flashMs = 260;
    cm.recoilMs = 0;
    cm.queuedStart = false;

    this.audio.playThreatEncounterStart(classifyThreatAudioTier(spec), 'table1');
    if (isVariant && alreadyCaught) {
      this.audio.playVariantSparkle();
    }
    this.camera.triggerShake(1.6, 120);
    this.triggerHaptic(20);
    this.state.spawnBubbles(cm.x, cm.y, 14);
    const startTitle = alreadyCaught
      ? isVariant
        ? `PRISMATIC ${spec.name}!`
        : `WILD ${spec.name}!`
      : 'WILD TABLE 1 SPECIMEN!';
    this.state.showBanner(
      startTitle,
      'HIT 3X TO CATCH!',
      PALETTE.WHITE,
      isVariant && alreadyCaught ? PALETTE.RED : PALETTE.BLUE,
      2000,
    );
  }

  private resetCatchMode(): void {
    const cm = this.catchMode;
    const patrol = initCatchPatrol(CATCH_PATROL_BOUNDS.table1);
    cm.x = patrol.x;
    cm.y = patrol.y;
    cm.vx = patrol.vx;
    cm.patrolPhase = patrol.patrolPhase;
    cm.phase = 'IDLE';
    cm.speciesId = null;
    cm.isVariant = false;
    cm.hits = 0;
    cm.isRetry = false;
    cm.timeRemainingMs = 0;
    cm.phaseTimerMs = 0;
    cm.wobbleCount = 0;
    cm.wobblesDone = 0;
    cm.willCatch = false;
    cm.wobbleAngle = 0;
    cm.ballCaptured = false;
    cm.flashMs = 0;
    cm.recoilMs = 0;
    this.audio.stopCaptureModeMusic();
    this.audio.setAmbientMusicDucked(false);
  }

  private spitBallFromCatchCenter(): void {
    const cm = this.catchMode;
    const dirX = Math.random() < 0.5 ? -1 : 1;
    const spitVx = dirX * (2.6 + Math.random() * 1.4);
    const spitVy = -(9.4 + Math.random() * 1.4);
    cm.ballCaptured = false;
    this.lastCatchHitMs = this.simTimeMs + 220; // Brief grace so freshly spit ball clears center emblem before retry hit
    this.ball.collisionFilter.mask = COLLISION_CATEGORY.WALL | COLLISION_CATEGORY.PLAYFIELD;
    Matter.Body.setPosition(this.ball, { x: cm.x, y: cm.y - 14 });
    Matter.Body.setVelocity(this.ball, { x: spitVx, y: spitVy });
    this.prevBallX = cm.x;
    this.prevBallY = cm.y - 14;
    this.state.spawnBubbles(cm.x, cm.y, 12);
  }

  private finishCatchMode(openMart = true): void {
    this.resetCatchMode();
    if (openMart && !this.state.isTilted) {
      const opened = this.state.openItemShopAfterCatch();
      if (opened) {
        this.syncItemShopGate();
        this.audio.setMusicSelection(
          this.state.shopStore.getSelectedMusicTrack(),
          this.state.shopStore.getUnlockedMusicTracks(),
        );
        this.itemShop.flashMs = 500;
        this.audio.playItemShopOpen();
        this.state.showBanner('ARMORY OPEN!', 'RAMP TO ARMORY', PALETTE.WHITE, PALETTE.BLUE, 1750);
      }
    }
    if (this.whirlpoolDeferredByCatch && this.state.phase === 'PLAYING' && !this.bossArena.isActive()) {
      this.whirlpoolDeferredByCatch = false;
    this.whirlpoolDeferredByEvo = false;
      if (this.whirlpool.phase === 'IDLE') {
        this.state.awardArcWhirlpoolOpen(161, 466);
        this.activateWhirlpool();
      }
    }
  }

  startCatchModeFromLure(): boolean {
    if (
      this.catchMode.phase !== 'IDLE' ||
      this.tableBoss1Boss.phase !== 'IDLE' ||
      this.bossArena.isActive() ||
      this.state.upgradeModeActive
    ) {
      return false;
    }
    this.startCatchMode();
    return this.catchMode.phase !== 'IDLE';
  }

  private updateCatchMode(fixedDtMs: number): void {
    const cm = this.catchMode;
    if (cm.phase === 'IDLE') return;

    if (cm.flashMs > 0) cm.flashMs = Math.max(0, cm.flashMs - fixedDtMs);
    if (cm.recoilMs > 0) cm.recoilMs = Math.max(0, cm.recoilMs - fixedDtMs);

    cm.phaseTimerMs += fixedDtMs;
    const spec = cm.speciesId ? TABLE1_SPECIMEN_BY_ID[cm.speciesId] : null;
    if (!spec) {
      this.resetCatchMode();
      return;
    }

    if (cm.phase === 'APPEARING') {
      if (cm.phaseTimerMs >= 420) {
        cm.phase = 'ACTIVE';
        cm.phaseTimerMs = 0;
        this.audio.startCaptureModeMusic(cm.isRetry || cm.timeRemainingMs <= 8000);
      }
      return;
    }

    if (cm.phase === 'ACTIVE') {
      if (!cm.ballCaptured && !this.whirlpool.ballCaptured && !this.state.isTilted) {
        stepCatchPatrol(cm, CATCH_PATROL_BOUNDS.table1, fixedDtMs / 1000);
      }
      cm.timeRemainingMs = Math.max(0, cm.timeRemainingMs - fixedDtMs);
      if (cm.timeRemainingMs <= 8000 && !this.audio.isCaptureModeMusicUrgent()) {
        this.audio.setCaptureMusicUrgent(true);
      }
      if (cm.timeRemainingMs <= 0) {
        cm.phase = 'FLEEING';
        cm.phaseTimerMs = 0;
        this.audio.stopCaptureModeMusic();
        const isUnknown = !cm.alreadyCaught && cm.hits === 0 && !cm.isRetry;
        this.state.showBanner(
          isUnknown ? 'WILD specimen FLED!' : `${spec.name} FLED!`,
          'TIME EXPIRED',
          PALETTE.WHITE,
          PALETTE.RED,
          1600,
        );
        return;
      }

      // Dynamic center hitbox for hitting the wild TABLE 1 SPECIMEN!
      if (
        this.state.phase === 'PLAYING' &&
        !this.ballOnRamp &&
        !this.underwaterCave.ballInCave &&
        !this.holeTargetCove.ballInHole &&
        !this.rampGateGate.sideCatchActive &&
        !this.whirlpool.ballCaptured &&
        !this.state.isTilted &&
        this.simTimeMs - this.lastCatchHitMs >= 180
      ) {
        const dx = this.ball.position.x - cm.x;
        const dy = this.ball.position.y - cm.y;
        const dist = Math.hypot(dx, dy);
        if (dist <= BALL_CONFIG.radius + 24) {
          this.lastCatchHitMs = this.simTimeMs;
          const nx = dist > 0.01 ? dx / dist : 0;
          const ny = dist > 0.01 ? dy / dist : -1;
          const curVel = Matter.Body.getVelocity(this.ball);
          const bounceSpeed = Math.max(10.5, Math.min(13.8, Math.hypot(curVel.x, curVel.y) * 1.05 + 3.2));
          Matter.Body.setVelocity(this.ball, {
            x: nx * bounceSpeed,
            y: ny * bounceSpeed,
          });

          cm.hits += 1;
          cm.flashMs = 240;
          cm.recoilMs = 340;
          this.state.spawnBubbles(cm.x, cm.y, 10);

          const requiredHits = cm.isRetry ? 1 : 3;
          if (cm.hits >= requiredHits) {
            // Start Classic Pinball Catch Wobble!
            const roll = this.state.resolveCatchRoll();
            cm.willCatch = roll.willCatch;
            cm.usedMartTier4Ball = roll.usedMartTier4Ball;
            cm.catchBallTheme = roll.effectiveBallTheme;
            cm.wobbleCount = cm.willCatch ? 3 : 1 + Math.floor(Math.random() * 2);
            cm.wobblesDone = 0;
            cm.wobbleAngle = 0;
            cm.phase = 'WOBBLING';
            cm.phaseTimerMs = 0;
            cm.ballCaptured = true;
            this.ball.collisionFilter.mask = COLLISION_CATEGORY.WALL;
            Matter.Body.setPosition(this.ball, { x: cm.x, y: cm.y });
            Matter.Body.setVelocity(this.ball, { x: 0, y: 0 });
            Matter.Body.setAngularVelocity(this.ball, 0);
            this.prevBallX = cm.x;
            this.prevBallY = cm.y;

            this.audio.stopCaptureModeMusic();
            this.audio.setAmbientMusicDucked(true);
            this.audio.playPinballWobble();
            this.triggerHaptic(18);
            this.camera.triggerShake(1.3, 90);
          } else {
            this.audio.playDropTargetHit();
            if (cm.hits === 1 && !cm.alreadyCaught && cm.isVariant) {
              this.audio.playVariantSparkle();
            }
            this.triggerHaptic(16);
            this.camera.triggerShake(1.4, 90);
            const hitName =
              cm.hits === 1 && !cm.alreadyCaught && cm.isVariant ? `PRISMATIC ${spec.name}` : spec.name;
            this.state.awardCatchHit(cm.x, cm.y, hitName, cm.hits, false);
          }
        }
      }
      return;
    }

    if (cm.phase === 'WOBBLING') {
      const wobbleDur = 540;
      const doneNow = Math.floor(cm.phaseTimerMs / wobbleDur);
      const localFrac = (cm.phaseTimerMs % wobbleDur) / wobbleDur;
      // Crisp left-right-center Pinball tilt oscillation
      cm.wobbleAngle = Math.sin(localFrac * Math.PI * 2) * 0.42 * (1 - localFrac * 0.25);

      Matter.Body.setPosition(this.ball, { x: cm.x, y: cm.y });
      Matter.Body.setVelocity(this.ball, { x: 0, y: 0 });
      this.prevBallX = cm.x;
      this.prevBallY = cm.y;

      if (doneNow > cm.wobblesDone) {
        cm.wobblesDone = doneNow;
        if (cm.wobblesDone < cm.wobbleCount) {
          this.audio.playPinballWobble();
          this.triggerHaptic(12);
        }
      }

      if (cm.wobblesDone >= cm.wobbleCount) {
        cm.wobbleAngle = 0;
        if (cm.willCatch) {
          cm.phase = 'CAUGHT';
          cm.phaseTimerMs = 0;
          cm.flashMs = 520;
          this.audio.playSpecimenCaught();
          this.triggerHaptic(28);
          this.camera.triggerShake(2.0, 140);
          this.state.spawnBubbles(cm.x, cm.y, 18);
          this.state.awardCatchSuccess(cm.x, cm.y, spec, cm.isVariant);
          this.state.catchRateBonus = 0;
          if (cm.usedMartTier4Ball) {
            this.state.guaranteedCaptureActive = false;
          }
        } else {
          this.audio.playSpecimenBrokeFree();
          this.triggerHaptic(20);
          this.camera.triggerShake(1.6, 110);
          this.spitBallFromCatchCenter();
          if (!cm.isRetry && cm.timeRemainingMs > 1500) {
            // 1 dramatic final retry hit if time remains on the 30s clock!
            cm.isRetry = true;
            cm.hits = 0;
            cm.phase = 'ACTIVE';
            cm.phaseTimerMs = 0;
            cm.flashMs = 260;
            this.audio.setAmbientMusicDucked(false);
            this.audio.startCaptureModeMusic(true);
            this.state.showBanner('IT BROKE FREE!', 'FINAL CHANCE! HIT 1X!', PALETTE.WHITE, PALETTE.RED, 1650);
          } else {
            cm.phase = 'FLEEING';
            cm.phaseTimerMs = 0;
            this.state.showBanner('IT BROKE FREE!', `${spec.name} FLED!`, PALETTE.WHITE, PALETTE.RED, 1650);
          }
        }
      }
      return;
    }

    if (cm.phase === 'CAUGHT') {
      Matter.Body.setPosition(this.ball, { x: cm.x, y: cm.y });
      Matter.Body.setVelocity(this.ball, { x: 0, y: 0 });
      this.prevBallX = cm.x;
      this.prevBallY = cm.y;
      if (cm.phaseTimerMs >= 950) {
        this.spitBallFromCatchCenter();
        this.audio.playWhirlpoolSpit();
        this.finishCatchMode(true);
      }
      return;
    }

    if (cm.phase === 'FLEEING') {
      if (cm.phaseTimerMs >= 600) {
        this.finishCatchMode(true);
      }
    }
  }

  private updateSideBossA(fixedDtMs: number): void {
    const g = this.sideBossA;
    if (!g.active) return;

    if (g.flashMs > 0) {
      g.flashMs = Math.max(0, g.flashMs - fixedDtMs);
    }

    g.wavePhase += fixedDtMs * 0.0075;
    // Dramatic ~5.0s cruise across mid-playfield (accelerates smoothly back into the bottom hole once bonked!)
    const speedPerSec = g.hitAwarded ? 0.52 : 0.32;
    g.headU += (speedPerSec * fixedDtMs) / 1000;

    // Water splash bubbles at the top exit hole & bottom entry hole while SideBossA passes through
    if (g.headU < g.bodyLenU && Math.random() < 0.14) {
      this.state.spawnBubbles(286, 376, 1);
    }
    if (g.headU > 0.92 && g.headU < 1 + g.bodyLenU && Math.random() < 0.14) {
      this.state.spawnBubbles(294, 449, 1);
    }

    // Dynamic ball collision against SideBossA's currently exposed head & serpentine body segments!
    // Remains physically hittable for multiple bounces, while the main bonus effects only trigger on the first hit.
    if (
      this.simTimeMs - this.lastSideBossAHitMs >= 150 &&
      !this.ballOnRamp &&
      !this.underwaterCave.ballInCave &&
      !this.holeTargetCove.ballInHole &&
      !this.rampGateGate.sideCatchActive &&
      !this.state.isTilted &&
      this.state.phase === 'PLAYING'
    ) {
      const bx = this.ball.position.x;
      const by = this.ball.position.y;
      const sampleCount = 11;
      for (let i = 0; i < sampleCount; i++) {
        const frac = i / (sampleCount - 1); // 0 = head, 1 = tail
        const u = g.headU - frac * g.bodyLenU * 0.88;
        if (u <= 0.05 || u >= 0.95) continue;

        const pt = this.sampleSideBossASpline(u);
        const segRadius = i === 0 ? 14 : Math.max(7.5, 11.5 - frac * 3.5);
        const dx = bx - pt.x;
        const dy = by - pt.y;
        const dist = Math.hypot(dx, dy);
        if (dist <= BALL_CONFIG.radius + segRadius) {
          this.lastSideBossAHitMs = this.simTimeMs;

          // Elastic deflection off SideBossA on every hit
          const nx = dist > 0.01 ? dx / dist : 0;
          const ny = dist > 0.01 ? dy / dist : 1;
          const curVel = Matter.Body.getVelocity(this.ball);
          const bounceSpeed = Math.max(10.5, Math.min(14.5, Math.hypot(curVel.x, curVel.y) * 1.08 + 3.2));
          Matter.Body.setVelocity(this.ball, {
            x: nx * bounceSpeed,
            y: ny * bounceSpeed,
          });

          if (!g.hitAwarded) {
            // First hit: full bonus effects (Ball Stage Upgrade / Extra Ball, 2500/5000 pts, +35/+70P)
            g.hitAwarded = true;
            g.flashMs = 340;
            this.audio.playSideBossAHit();
            this.triggerHaptic(25);
            this.camera.triggerShake(2.2, 130);
            this.state.spawnBubbles(pt.x, pt.y, g.isVariant ? 18 : 14);
            this.state.awardSideBossAHit(pt.x, pt.y, g.isVariant);
          } else {
            // Follow-up hits: lively rebound + small point pop, without repeating the bonus effects
            g.flashMs = 160;
            this.audio.playDropTargetHit();
            this.triggerHaptic(14);
            this.camera.triggerShake(1.1, 70);
            this.state.spawnBubbles(pt.x, pt.y, 7);
            this.state.addScore(g.isVariant ? 500 : 250, true, pt.x, pt.y - 12, g.isVariant ? PALETTE.RED : PALETTE.BLUE);
          }
          break;
        }
      }
    }

    // Once tail fully vanishes into the bottom coral hole, end event and pop the 3 HoleTargets back out!
    if (g.headU >= 1 + g.bodyLenU + 0.04) {
      this.resetSideBossA();
      this.state.spawnBubbles(294, 449, 8);
      this.dropBankResetTimerMs = 320;
    }
  }

  private onFlipperImpact(flipper: FlipperEntity): void {
    if (this.state.isTilted) return;
    // If updateFlipper's swept strike already launched the ball on this swing, do not double-kick
    const now = this.simTimeMs;
    const prevStrike = this.lastFlipperStrikeMs.get(flipper.body.label) ?? -Infinity;
    if (now - prevStrike < 95) return;

    const isMovingUp =
      (flipper.side === 'left' && flipper.angularVelocity < -0.02) ||
      (flipper.side === 'right' && flipper.angularVelocity > 0.02);

    if (isMovingUp) {
      const proj = this.projectPointOnFlipper(
        flipper,
        flipper.currentAngle,
        this.ball.position.x,
        this.ball.position.y,
      );
      this.applyFlipperShotVelocity(flipper, proj.t, flipper.currentAngle, flipper.angularVelocity);
    } else if (flipper.pressed && Math.abs(flipper.angularVelocity) < 0.02) {
      // Pro-pinball cradle / live-catch damping on a stationary held-up flipper
      const up = this.getFlipperUpNormal(flipper.side, flipper.currentAngle);
      const tx = -up.y;
      const ty = up.x;
      const vel = this.ball.velocity;
      const vn = vel.x * up.x + vel.y * up.y;
      const vt = vel.x * tx + vel.y * ty;
      if (vn < 0) {
        const dampedVn = -vn * 0.12;
        const dampedVt = vt * 0.84;
        Matter.Body.setVelocity(this.ball, {
          x: tx * dampedVt + up.x * dampedVn,
          y: ty * dampedVt + up.y * dampedVn,
        });
      }
    }
  }

  private onCenterPinHit(): void {
    this.centerPin.flashMs = 150;
    const dx = this.ball.position.x - this.centerPin.x;
    const dy = this.ball.position.y - this.centerPin.y;
    const dist = Math.hypot(dx, dy) || 1;
    const nx = dx / dist;
    const ny = dy / dist;

    // If the ball strikes the upper half of the center pin, give a lively save rebound back up!
    if (ny < -0.15 && !this.state.isTilted) {
      const vel = Matter.Body.getVelocity(this.ball);
      const kickBonus = this.state.shopStore.getCenterPinKickBonus();
      const kick = Math.max(
        6.8 + kickBonus,
        Math.min(10.5 + kickBonus, Math.hypot(vel.x, vel.y) * 0.85 + 2.5 + kickBonus),
      );
      Matter.Body.setVelocity(this.ball, {
        x: nx * kick * 0.85,
        y: Math.min(-(5.5 + kickBonus * 0.6), ny * kick),
      });
      this.audio.playSlingshot();
      this.triggerHaptic(15);
      this.camera.triggerShake(1, 70);
    }
  }

  private onOutlaneKickback(side: 'left' | 'right'): void {
    if (!this.state.isKickbackArmed()) return;
    const now = this.simTimeMs;
    if (now - this.lastKickbackHitMs < 260) return;
    this.lastKickbackHitMs = now;

    const kb = this.kickbacks.find((item) => item.side === side);
    if (!kb) return;

    kb.flashMs = 340;
    // Push the ball briskly straight back up the outlane into play
    Matter.Body.setVelocity(this.ball, {
      x: side === 'left' ? 0.55 : -0.55,
      y: -17.5,
    });

    this.audio.playElectricKickback();
    this.state.recordKickbackSave();
    this.triggerHaptic(25);
    this.camera.triggerShake(2, 110);
    this.state.spawnBubbles(kb.x, kb.y - 8, 10);
    this.state.consumeKickbackSave(kb.x, kb.y);
  }

  private handleDrain(): void {
    if (this.drainHandledThisBall || this.state.phase === 'GAME_OVER' || this.state.phase === 'BONUS_TALLY') {
      return;
    }

    // Ball Saver: if lit and not tilted, return ball to plunger chute & auto-launch back into play
    if (this.state.canSaveBall()) {
      this.exitRamp(false);
      this.resetSkyway();
      this.resetHoleTargetCove();
      this.cancelRampGateSideCatch();
      this.audio.playBallSaved();
      this.camera.triggerShake(1.5, 95);
      this.triggerHaptic(20);
      this.state.triggerBallSaved();
      this.spawnBallInPlunger(false);
      this.state.phase = 'PLAYING';
      this.ballSaverAutoLaunchMs = GAME_RULES.BALL_SAVER_AUTO_LAUNCH_MS;
      return;
    }

    this.drainHandledThisBall = true;
    this.exitRamp(false);
    this.resetSkyway();
    this.resetHoleTargetCove();
    this.cancelRampGateSideCatch();
    if (this.tableBoss1Boss.phase !== 'IDLE') {
      this.state.hydroLoopCount = 0;
    }
    this.resetTableBoss1Boss();
    this.resetWhirlpool();
    this.resetBottomLanes();
    this.resetAllBosses();
    this.audio.stopCaptureModeMusic();
    this.audio.stopBossMusic();
    this.camera.triggerShake(2, 120);
    const drainRes = this.state.onBallDrain();
    if (drainRes.gameOver) {
      this.clearSavedRunState();
    }
    this.audio.playBallLost(drainRes.gameOver);
  }

  isBossArenaActive(): boolean {
    return this.bossArena.isActive();
  }

  enterBossArena(tableId: BossArenaTableId = 'table1'): void {
    if (this.bossArena.isActive()) return;
    if (this.state.phase === 'GAME_OVER' || this.state.phase === 'BONUS_TALLY') return;
    const cfg = getBossArenaConfig(tableId);
    this.resetUnderwaterCave();
    this.resetBoss1Core();
    this.resetWhirlpool();
    this.whirlpoolDeferredByCatch = false;
    this.whirlpoolDeferredByEvo = false;
    this.state.phase = 'PLAYING';
    this.plungerGateOpen = false;
    this.plungerGateBody.collisionFilter.mask = COLLISION_CATEGORY.BALL;
    this.audio.stopCaptureModeMusic();
    this.audio.stopItemShopMusic();
    this.audio.startBossMusic('cave', false);
    this.bossArena.start(cfg, this.state.easyMode, {
      baseRadius: this.state.shopStore.getCenterPinRadius(),
      kickBonus: this.state.shopStore.getCenterPinKickBonus(),
      variantOddsMult: this.state.shopStore.getVariantOddsMultiplier(),
    }, this.state.ballColorIndex);
  }

  debugStartAbyssalBoss(): void {
    if (this.state.phase === 'GAME_OVER' || this.state.phase === 'BONUS_TALLY') {
      this.restartGame();
    }
    this.enterBossArena('table1');
  }

  private handleBossArenaExit(result: BossArenaResult): void {
    this.audio.stopBossMusic();
    const cfg = result.config;
    const ex = cfg.exitOrigin.x;
    const ey = cfg.exitOrigin.y;

    if (result.won) {
      this.state.recordBossVictory('table1');
      this.state.completeChallenge('bossBreaker', ex, ey - 10);
      this.state.addScore(cfg.victoryScore, false, ex, ey - 20, PALETTE.YELLOW);
      this.state.shopStore.addCredits(cfg.victoryMoney);
      if (cfg.compendiumId) {
        this.state.table1Compendium.markCaught(
          cfg.compendiumId as Parameters<typeof this.state.table1Compendium.markCaught>[0],
          result.isVariant,
        );
      }
      this.state.awardTopLanesComplete(ex, ey - 10);
      this.state.ballSaverRemainingMs = Math.max(this.state.ballSaverRemainingMs, cfg.victoryBallSaverMs);
      this.state.showBanner(
        result.isVariant ? `PRISMATIC ${cfg.compendiumName} BEAT!` : `${cfg.bossName} BEAT!`,
        `+${cfg.victoryScore.toLocaleString()}  +${cfg.victoryMoney}P`,
        PALETTE.WHITE,
        PALETTE.YELLOW,
        2400,
      );
    } else if (result.resetByDrains) {
      this.state.ballSaverRemainingMs = Math.max(this.state.ballSaverRemainingMs, cfg.timeoutBallSaverMs);
      this.state.showBanner(
        `${cfg.bossName} RESET!`,
        '3 DRAINS - FULL HP',
        PALETTE.WHITE,
        PALETTE.RED,
        2100,
      );
    } else {
      const pts = result.damageDealt * cfg.timeoutPerHpScore;
      const cash = result.damageDealt * cfg.timeoutPerHpMoney;
      if (pts > 0) this.state.addScore(pts, false, ex, ey - 20, PALETTE.BLUE);
      if (cash > 0) this.state.shopStore.addCredits(cash);
      this.state.ballSaverRemainingMs = Math.max(this.state.ballSaverRemainingMs, cfg.timeoutBallSaverMs);
      this.state.showBanner(
        `${cfg.bossName} ESCAPED!`,
        pts > 0 ? `DAMAGE BONUS +${pts.toLocaleString()}` : 'BACK TO MAIN TABLE',
        PALETTE.WHITE,
        PALETTE.BLUE,
        1800,
      );
    }

    // Eject ball cleanly right back out of the CaveTarget Cave mouth onto the main table!
    this.ball.collisionFilter.mask = COLLISION_CATEGORY.WALL | COLLISION_CATEGORY.PLAYFIELD;
    Matter.Body.setPosition(this.ball, { x: ex, y: ey + 18 });
    Matter.Body.setVelocity(this.ball, { x: 1.4, y: 7.2 });
    Matter.Body.setAngularVelocity(this.ball, 0);
    this.prevBallX = ex;
    this.prevBallY = ey + 18;
    this.state.spawnBubbles(ex, ey + 12, 16);
    this.camera.triggerShake(2.0, 120);
  }

  setFlipperPressed(side: 'left' | 'right', pressed: boolean): void {
    if (this.bossArena.isActive()) {
      if (side === 'left') this.bossArena.setLeftFlipper(pressed);
      else this.bossArena.setRightFlipper(pressed);
      return;
    }
    const flipper = side === 'left' ? this.leftFlipper : this.rightFlipper;
    const effectivePressed = this.state.isTilted ? false : pressed;
    if (side === 'left') {
      this.upperLeftFlipper.pressed = effectivePressed;
    } else {
      this.upperRightFlipper.pressed = effectivePressed;
    }
    if (flipper.pressed === effectivePressed) return;

    flipper.pressed = effectivePressed;
    if (effectivePressed) {
      this.audio.playFlipperUp();
      this.triggerHaptic(15);
      this.rotateTopLanes(side);
      this.rotateBottomLanes(side);
      this.brakeWhirlpoolRoulette();
      if (this.skyway.active && this.skyway.stage === 'ENTRY') {
        const nextRoute = side === 'left' ? 'flipper' : 'bumper';
        if (this.skyway.diverterRoute !== nextRoute) {
          this.skyway.diverterRoute = nextRoute;
          this.skyway.diverterFlashMs = 200;
          this.audio.playDiverterClick();
        }
      }
    } else {
      this.audio.playFlipperDown();
      if (side === 'left' && this.skyway.active && this.skyway.stage === 'ENTRY') {
        if (this.skyway.diverterRoute !== 'bumper') {
          this.skyway.diverterRoute = 'bumper';
          this.skyway.diverterFlashMs = 160;
          this.audio.playDiverterClick();
        }
      }
    }
  }

  setPlungerPull(ratio: number, dragging: boolean): void {
    // Ignore manual plunger drags/taps while Ball Saver auto-launch wind-up is active
    if (this.ballSaverAutoLaunchMs > 0) return;
    // Never let finger jitter or drag interfere while an Rescue Boost orb is flying up the chute
    if (this.rescueBoost.orbActive) return;
    // Player-triggered Rescue Boost mid-air intercept: tapping/pressing while armed fires immediately!
    if (dragging && this.rescueBoost.armed && this.isBallInPlungerLane()) {
      this.fireRescueBoost();
      return;
    }
    const clamped = Math.max(0, Math.min(1, ratio));
    this.plunger.pullRatio = clamped;
    this.plunger.isDragging = dragging;
    if (dragging) {
      this.plunger.springVelocity = 0;
    }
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
    this.state.spawnBubbles(BALL_CONFIG.spawnX, this.plunger.restingY - 12, 8);
    return true;
  }

  private syncPlungerTipBody(): void {
    const effectivePull = Math.max(0, this.plunger.visualPullRatio);
    const tipCenterY = this.plunger.restingY + 8 + effectivePull * this.plunger.maxPullPx;
    Matter.Body.setPosition(this.plungerTipBody, {
      x: BALL_CONFIG.spawnX,
      y: tipCenterY,
    });

    // Keep ball smoothly seated on top of plunger tip while compressing the spring
    if (
      this.plunger.isDragging &&
      this.isBallInPlungerLane() &&
      this.ball.position.y > this.plunger.restingY - 30
    ) {
      const ballSeatY = tipCenterY - 6 - BALL_CONFIG.radius - 0.5;
      Matter.Body.setPosition(this.ball, {
        x: BALL_CONFIG.spawnX,
        y: ballSeatY,
      });
      Matter.Body.setVelocity(this.ball, { x: 0, y: 0 });
    }
  }

  releasePlunger(): void {
    if (this.ballSaverAutoLaunchMs > 0) return;
    // Never let pointer-up / key-up after an Rescue Boost tap re-trigger a normal plunger push
    if (this.rescueBoost.orbActive || this.rescueBoost.recoilMs > 0) {
      this.plunger.pullRatio = 0;
      this.plunger.isDragging = false;
      return;
    }
    const power = Math.max(this.plunger.pullRatio, Math.max(0, this.plunger.visualPullRatio));
    this.plunger.pullRatio = 0;
    this.plunger.isDragging = false;

    // Kick the visual plunger rod upward into an organic underdamped spring bounce
    this.plunger.springVelocity = -(10.5 + power * 14.0);

    if (!this.isBallInPlungerLane() || power < 0.06) {
      Matter.Body.setPosition(this.plungerTipBody, {
        x: BALL_CONFIG.spawnX,
        y: this.plunger.restingY + 8,
      });
      return;
    }
    if (this.state.phase === 'GAME_OVER' || this.state.phase === 'BONUS_TALLY') return;

    // Position ball cleanly above plunger resting plane before snapping tip back
    const launchY = Math.min(this.ball.position.y, this.plunger.restingY - BALL_CONFIG.radius - 2);
    Matter.Body.setPosition(this.ball, {
      x: BALL_CONFIG.spawnX,
      y: launchY,
    });

    // Keep plunger tip parked safely below the launching ball until ball climbs clear
    Matter.Body.setPosition(this.plungerTipBody, {
      x: BALL_CONFIG.spawnX,
      y: this.plunger.restingY + 8 + this.plunger.maxPullPx,
    });

    // True analog spring impulse: weak pulls (0.06..0.38) peak cleanly inside the chute so Rescue Boost arms,
    // while medium/full pulls (0.48..1.0) glide smoothly over the top arch & B-A-L-L crown!
    const shaped = Math.pow(power, 1.0);
    const variance = 1 + (Math.random() - 0.5) * 0.02;
    const impulse = Math.min(
      PHYSICS_DEFAULTS.plungerMaxImpulse,
      (10.2 + shaped * (22.8 - 10.2)) * variance,
    );
    Matter.Body.setVelocity(this.ball, {
      x: 0,
      y: -impulse,
    });

    this.plunger.blastMs = 240;
    this.plunger.blastPower = power;
    this.rescueBoost.launchedOnce = true;
    this.rescueBoost.armed = false;
    if (this.state.theme === 'table1') {
      this.state.spawnBubbles(BALL_CONFIG.spawnX, this.plunger.restingY - 6, 5 + Math.round(power * 4));
    }
    this.audio.playPlungerLaunch(power);
    this.camera.triggerShake(power > 0.65 ? 1.5 : 1, 75);
    this.state.armSkillShot();
  }

  private unlockRampGateForDebug(): void {
    this.rampGateGate.berriesCollected = this.rampGateGate.berriesRequired;
    this.rampGateGate.mouthOpen = true;
    this.rampGateGate.mouthOpenProgress = 1;
    this.rampGateGate.activeBerry = null;
    this.rampGateGate.berryRespawnDelayMs = 0;
  }

  triggerTestRampShot(): void {
    if (this.state.phase === 'GAME_OVER' || this.state.phase === 'BONUS_TALLY') {
      this.restartGame();
    }
    this.state.phase = 'PLAYING';
    this.plungerGateOpen = false;
    this.plungerGateBody.collisionFilter.mask = COLLISION_CATEGORY.BALL;
    this.ballOnRamp = false;
    this.rampClearedApex = false;
    this.ball.collisionFilter.mask = COLLISION_CATEGORY.WALL | COLLISION_CATEGORY.PLAYFIELD;
    this.unlockRampGateForDebug();

    // Place ball right below center ramp entrance sensor with upward velocity vy < -8
    Matter.Body.setPosition(this.ball, { x: 196, y: 348 });
    Matter.Body.setVelocity(this.ball, { x: 0.8, y: -14.5 });
    this.prevBallX = 196;
    this.prevBallY = 348;
  }

  triggerTestItemShop(): void {
    if (this.state.phase === 'GAME_OVER' || this.state.phase === 'BONUS_TALLY') {
      this.restartGame();
    }
    if (this.state.phase === 'ITEM_SHOP') return;
    this.state.phase = 'PLAYING';
    this.plungerGateOpen = false;
    this.plungerGateBody.collisionFilter.mask = COLLISION_CATEGORY.BALL;
    this.ballOnRamp = false;
    this.ballOnItemShopBranch = false;
    this.ascentJetSfxPlayed = false;
    this.branchJetSfxPlayed = false;
    this.descentJetSfxPlayed = false;
    this.rampClearedApex = false;
    this.rampElapsedMs = 0;
    this.ball.collisionFilter.mask = COLLISION_CATEGORY.WALL | COLLISION_CATEGORY.PLAYFIELD;
    this.unlockRampGateForDebug();

    // Open the Sunken Pirate Ship Treasure Chest and ensure enough CR  to test purchases
    this.state.itemShopOpen = true;
    this.itemShop.chestOpenProgress = 1;
    this.syncItemShopGate();
    this.audio.setMusicSelection(
      this.state.shopStore.getSelectedMusicTrack(),
      this.state.shopStore.getUnlockedMusicTracks(),
    );
    this.itemShop.flashMs = 300;
    if (this.state.shopStore.getBalance() < 3500) {
      this.state.shopStore.addCredits(3500);
    }

    // Shoot ball cleanly up the Main Ramp -> Hydro Tube Branch -> open Treasure Chest!
    Matter.Body.setPosition(this.ball, { x: 197, y: 342 });
    Matter.Body.setVelocity(this.ball, { x: 0.4, y: -16.8 });
    this.prevBallX = 197;
    this.prevBallY = 342;
  }

  triggerTestSideBossA(forceVariant?: boolean): void {
    if (this.state.phase === 'GAME_OVER' || this.state.phase === 'BONUS_TALLY') {
      this.restartGame();
    }
    if (this.state.phase === 'ITEM_SHOP') return;
    this.state.phase = 'PLAYING';
    this.plungerGateOpen = false;
    this.plungerGateBody.collisionFilter.mask = COLLISION_CATEGORY.BALL;
    for (const target of this.dropTargets) {
      target.isDown = true;
      target.arcProgress = 0;
      target.body.collisionFilter.mask = 0;
    }
    this.startSideBossAEvent(forceVariant);
  }

  triggerTestBoss1Core(): void {
    if (this.state.phase === 'GAME_OVER' || this.state.phase === 'BONUS_TALLY') {
      this.restartGame();
    }
    if (this.state.phase === 'ITEM_SHOP') return;
    this.state.phase = 'PLAYING';
    this.plungerGateOpen = false;
    this.plungerGateBody.collisionFilter.mask = COLLISION_CATEGORY.BALL;
    this.underwaterCave.caveTargetHits = 3;
    this.startBoss1CoreEvent();
  }

  triggerTestWhirlpool(): void {
    if (this.state.phase === 'GAME_OVER' || this.state.phase === 'BONUS_TALLY') {
      this.restartGame();
    }
    if (this.state.phase === 'ITEM_SHOP') return;
    this.state.phase = 'PLAYING';
    this.plungerGateOpen = false;
    this.plungerGateBody.collisionFilter.mask = COLLISION_CATEGORY.BALL;
    this.ballOnRamp = false;
    this.ballOnItemShopBranch = false;
    this.resetUnderwaterCave();
    this.resetHoleTargetCove();
    this.cancelRampGateSideCatch();
    this.resetItemShopCannon();
    this.audio.stopItemShopMusic();
    this.ball.collisionFilter.mask = COLLISION_CATEGORY.WALL | COLLISION_CATEGORY.PLAYFIELD;

    for (const lane of this.bottomLanes) {
      lane.lit = true;
      lane.flashMs = 520;
    }
    this.state.awardArcWhirlpoolOpen(this.whirlpool.x, this.whirlpool.y);
    this.activateWhirlpool();
    // Roll ball gently into the swirling center Pinball whirlpool
    Matter.Body.setPosition(this.ball, { x: this.whirlpool.x - 10, y: this.whirlpool.y + 44 });
    Matter.Body.setVelocity(this.ball, { x: 1.2, y: -5.4 });
    this.prevBallX = this.whirlpool.x - 10;
    this.prevBallY = this.whirlpool.y + 44;
  }

  triggerTestMiniBossA(): void {
    if (this.state.phase === 'GAME_OVER' || this.state.phase === 'BONUS_TALLY') {
      this.restartGame();
    }
    if (this.state.phase === 'ITEM_SHOP') return;
    this.state.phase = 'PLAYING';
    this.plungerGateOpen = false;
    this.plungerGateBody.collisionFilter.mask = COLLISION_CATEGORY.BALL;
    this.miniTargetA.hits = 3;
    this.state.showBanner('CYBER WORM!', 'HIT FOR BALL UPGRADE', PALETTE.WHITE, PALETTE.BLUE, 2100);
    this.startMiniBossAEvent();
  }

  triggerTestCatchMode(speciesId?: Table1SpecimenId, forceVariant?: boolean): void {
    if (this.state.phase === 'GAME_OVER' || this.state.phase === 'BONUS_TALLY') {
      this.restartGame();
    }
    if (this.state.phase === 'ITEM_SHOP') return;
    this.state.phase = 'PLAYING';
    this.plungerGateOpen = false;
    this.plungerGateBody.collisionFilter.mask = COLLISION_CATEGORY.BALL;
    this.resetWhirlpool();
    this.startCatchMode(speciesId, forceVariant);
  }

  applyNudge(dirX: number, dirY: number): void {
    if (this.bossArena.isActive()) {
      this.bossArena.applyNudge(dirX, dirY);
      return;
    }
    if (this.nudgeCooldownMs > 0) return;
    if (this.state.phase !== 'PLAYING' || this.isBallInPlungerLane()) return;
    if (this.state.isTilted) return;

    this.nudgeCooldownMs = NUDGE_CONFIG.cooldownMs;
    const mag = Math.hypot(dirX, dirY) || 1;
    const nx = dirX / mag;
    const ny = dirY / mag;

    const tiltedNow = this.state.registerNudge();
    if (tiltedNow) {
      // Lock flippers immediately
      this.leftFlipper.pressed = false;
      this.rightFlipper.pressed = false;
      this.upperLeftFlipper.pressed = false;
      this.upperRightFlipper.pressed = false;
      this.audio.playTilt();
      this.camera.triggerShake(NUDGE_CONFIG.tiltShakeIntensity, NUDGE_CONFIG.tiltShakeDurationMs);
      this.triggerHaptic(NUDGE_CONFIG.tiltHapticMs);
      return;
    }

    Matter.Body.setVelocity(this.ball, {
      x: this.ball.velocity.x + nx * NUDGE_CONFIG.impulseX,
      y: this.ball.velocity.y + ny * NUDGE_CONFIG.impulseY + NUDGE_CONFIG.upwardBias,
    });

    this.state.nudgeFlashMs = NUDGE_CONFIG.flashMs;
    this.audio.playNudge();
    this.camera.triggerShake(NUDGE_CONFIG.shakeIntensity, NUDGE_CONFIG.shakeDurationMs);
    this.triggerHaptic(NUDGE_CONFIG.hapticMs);
  }

  isBallInPlungerLane(): boolean {
    return this.ball.position.x > PHYSICS_DEFAULTS.plungerLaneDividerX && this.ball.position.y > 170;
  }

  private resetAllBosses(): void {
    this.resetSideBossA();
    this.resetAllDropTargets();
    this.resetBoss1Core();
    this.underwaterCave.caveTargetHits = 0;
    this.resetMiniBossA();
    this.miniTargetA.hits = 0;
    this.resetFrenzyTarget();
    this.resetTableBoss1Boss();
  }

  spawnBallInPlunger(resetLanes = true): void {
    this.drainHandledThisBall = false;
    this.ballSaverAutoLaunchMs = 0;
    this.ballOnRamp = false;
    this.ballOnItemShopBranch = false;
    this.ascentJetSfxPlayed = false;
    this.branchJetSfxPlayed = false;
    this.descentJetSfxPlayed = false;
    this.rampClearedApex = false;
    this.resetUnderwaterCave();
    this.resetHoleTargetCove();
    this.cancelRampGateSideCatch();
    this.resetItemShopCannon();
    this.audio.stopItemShopMusic();
    if (resetLanes && this.catchMode.phase !== 'IDLE') {
      this.resetCatchMode();
    }
    this.whirlpoolDeferredByCatch = false;
    this.whirlpoolDeferredByEvo = false;
    if (this.whirlpool.phase !== 'ACTIVE') {
      this.resetWhirlpool();
    }
    this.plungerGateOpen = true;
    this.plungerGateBody.collisionFilter.mask = 0;
    if (resetLanes) {
      this.resetTopLanes();
      this.resetBottomLanes();
      this.resetWhirlpool();
      this.resetRampGateGate();
      this.resetAllBosses();
      this.audio.rotateShuffleTrack(this.state.shopStore.getUnlockedMusicTracks());
    }

    this.ball.collisionFilter.mask = COLLISION_CATEGORY.WALL | COLLISION_CATEGORY.PLAYFIELD;
    Matter.Body.setPosition(this.ball, {
      x: BALL_CONFIG.spawnX,
      y: BALL_CONFIG.spawnY,
    });
    Matter.Body.setVelocity(this.ball, { x: 0, y: 0 });
    Matter.Body.setAngularVelocity(this.ball, 0);
    resetBallRoll(this.ballRoll);
    this.ballRollPhase = 0;
    this.ballRollAngle = 0;
    this.prevBallX = BALL_CONFIG.spawnX;
    this.prevBallY = BALL_CONFIG.spawnY;

    this.plunger.pullRatio = 0;
    this.plunger.visualPullRatio = 0;
    this.plunger.springVelocity = 0;
    this.plunger.isDragging = false;
    this.plunger.blastMs = 0;
    this.plunger.blastPower = 0;
    // Reset Rescue Boost mid-air intercept & first-pass spinner rapid-charge for fresh ball
    this.firstSpinnerPassUsedThisBall = false;
    this.rescueBoost.launchedOnce = false;
    this.rescueBoost.armed = false;
    this.rescueBoost.orbActive = false;
    this.rescueBoost.trail = [];
    this.rescueBoost.splatMs = 0;
    this.rescueBoost.recoilMs = 0;

    this.setPlungerPull(0, false);
    this.leftFlipper.pressed = false;
    this.rightFlipper.pressed = false;
    this.upperLeftFlipper.pressed = false;
    this.upperRightFlipper.pressed = false;
    this.upperLeftFlipper.phaseFlashMs = 0;
    this.upperRightFlipper.phaseFlashMs = 0;
  }

  resetAllDropTargets(): void {
    this.dropBankResetTimerMs = 0;
    this.resetHoleTargetCove();
    for (const target of this.dropTargets) {
      target.isDown = false;
      target.downAtMs = -Infinity;
      target.flashMs = 150;
      target.body.collisionFilter.mask = COLLISION_CATEGORY.BALL;
    }
    this.rollHoleTargetBankVariant();
  }

  restartGame(): void {
    this.bossArena.abort();
    this.boss1CoreSpawnCount = 0;
    this.rouletteBossArenaQueued = false;
    this.whirlpoolDeferredByCatch = false;
    this.whirlpoolDeferredByEvo = false;
    this.clearSavedRunState();
    this.onCloseItemShop?.();
    this.state.resetGame();
    this.syncHardwareMods();
    this.resetSideBossA();
    this.resetBoss1Core();
    this.resetMiniBossA();
    this.resetWhirlpool();
    this.resetCatchMode();
    this.resetRampGateGate();
    this.resetFrenzyTarget();
    this.resetSkyway();
    this.resetTableBoss1Boss();
    this.resetItemShopCannon();
    this.audio.stopItemShopMusic();
    this.audio.stopBossMusic();
    this.catchMode.queuedStart = false;
    this.underwaterCave.caveTargetHits = 0;
    this.miniTargetA.hits = 0;
    this.resetAllDropTargets();
    this.resetBottomLanes();
    this.resetReefKickers();
    this.spinner.angularVelocity = 0;
    this.camera.reset();
    this.spawnBallInPlunger();
  }

  getSavedRunSummary(
    tableId = 'table1',
  ): { score: number; ballNumber: number; ballsTotal: number } | null {
    try {
      const raw = window.localStorage.getItem(GAME_RULES.RUN_SAVE_STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as unknown;
      if (!isPlainObject(parsed) || parsed.tableId !== tableId) return null;
      if (typeof parsed.score !== 'number' || !Number.isFinite(parsed.score)) return null;
      if (typeof parsed.ballNumber !== 'number' || !Number.isFinite(parsed.ballNumber)) return null;
      const ballsTotal = safeInt(parsed.ballsTotal, 1, 20, GAME_RULES.INITIAL_BALLS);
      return {
        score: safeInt(parsed.score, 0, 999_999_999, 0),
        ballNumber: safeInt(parsed.ballNumber, 1, ballsTotal, 1),
        ballsTotal,
      };
    } catch {
      return null;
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
        return list.map((d) => ({ x: d.x, y: d.y, radius: 15, arrowDir: 'left' as const }));
      }
      case 'spinner_orbit':
        return [{ x: this.spinner.x, y: this.spinner.y, radius: 18, arrowDir: 'down' }];
      case 'ramp':
        return [{ x: this.rampPath[0]?.x ?? 196, y: this.rampPath[0]?.y ?? 344, radius: 20, arrowDir: 'up' }];
      case 'skyway_ramp':
        return [{ x: this.skyway.entranceX, y: this.skyway.entranceY, radius: 20, arrowDir: 'up' }];
      case 'bumpers':
        return this.bumpers.map((b) => ({ x: b.x, y: b.y, radius: b.radius + 4, arrowDir: 'down' as const }));
      case 'center_pocket':
        return [
          { x: this.whirlpool.x, y: this.whirlpool.y, radius: 22, arrowDir: 'down' },
          { x: this.underwaterCave.x, y: this.underwaterCave.y, radius: 18, arrowDir: 'left' },
        ];
      case 'armory_door':
        return [{ x: this.itemShop.x - 10, y: this.itemShop.y + 4, radius: 22, arrowDir: 'left' }];
      case 'capture_or_boss':
        if (this.catchMode.phase !== 'IDLE') {
          return [{ x: this.catchMode.x, y: this.catchMode.y, radius: 26, arrowDir: 'down' }];
        }
        if (this.tableBoss1Boss.phase !== 'IDLE') {
          return [{ x: this.tableBoss1Boss.x, y: this.tableBoss1Boss.y, radius: 26, arrowDir: 'down' }];
        }
        return [
          { x: this.skyway.entranceX, y: this.skyway.entranceY, radius: 20, arrowDir: 'up' },
          { x: this.rampPath[0]?.x ?? 196, y: this.rampPath[0]?.y ?? 344, radius: 20, arrowDir: 'up' },
        ];
    }
  }

  hasActiveRunToSave(): boolean {
    if (this.state.phase === 'GAME_OVER' || this.state.phase === 'BONUS_TALLY') return false;
    return (
      this.state.score > 0 ||
      this.state.ballNumber > 1 ||
      this.state.phase === 'PLAYING' ||
      this.state.phase === 'PAUSED'
    );
  }

  saveRunState(tableId = 'table1'): boolean {
    if (!this.hasActiveRunToSave()) return false;
    try {
      const savePhase = this.isBallInPlungerLane() ? 'READY' : 'PLAYING';
      const payload = {
        tableId,
        savedAt: Date.now(),
        phase: savePhase,
        score: this.state.score,
        ballNumber: this.state.ballNumber,
        ballsTotal: this.state.ballsTotal,
        multiplier: this.state.multiplier,
        rampCompletions: this.state.rampCompletions,
        bankClears: this.state.bankClears,
        extraBallAwarded: this.state.extraBallAwarded,
        ballColorIndex: this.state.ballColorIndex,
        ballColorMultiplier: this.state.ballColorMultiplier,
        spinnerCharge: this.state.spinnerCharge,
        itemShopOpen: this.state.itemShopOpen,
        hydroLoopCount: this.state.hydroLoopCount,
        skywayPipCount: this.state.skywayPipCount,
        powerBoostActive: this.state.powerBoostActive,
        creditBoostActive: this.state.creditBoostActive,
        guaranteedCaptureActive: this.state.guaranteedCaptureActive,
        catchRateBonus: this.state.catchRateBonus,
        frenzyRemainingMs: this.state.frenzyRemainingMs,
        ballSaverRemainingMs: this.state.ballSaverRemainingMs,
        runConsumablePurchases: { ...this.state.runConsumablePurchases },
        runChallenges: { ...this.state.runChallenges },
        topLanesLit: this.topLanes.map((l) => l.lit),
        bottomLanesLit: this.bottomLanes.map((l) => l.lit),
        dropTargetsDown: this.dropTargets.map((d) => d.isDown),
        rampGateBerriesCollected: this.rampGateGate.berriesCollected,
        rampGateMouthOpen: this.rampGateGate.mouthOpen,
        miniTargetAHits: this.miniTargetA.hits,
        caveTargetHits: this.underwaterCave.caveTargetHits,
        frenzyTargetHits: this.frenzyTarget.hits,
        ballPos: { x: this.ball.position.x, y: this.ball.position.y },
        ballVel: { x: this.ball.velocity.x, y: this.ball.velocity.y },
        cptMission: this.state.mission.serialize(),
        fieldGear: this.state.serializeFieldGear(),
      };
      window.localStorage.setItem(GAME_RULES.RUN_SAVE_STORAGE_KEY, JSON.stringify(payload));
      return true;
    } catch {
      return false;
    }
  }

  loadSavedRunState(tableId = 'table1'): boolean {
    try {
      const raw = window.localStorage.getItem(GAME_RULES.RUN_SAVE_STORAGE_KEY);
      if (!raw) return false;
      const data = JSON.parse(raw) as unknown;
      if (!isPlainObject(data) || data.tableId !== tableId) return false;

      const validConsumableIds = new Set<string>(CONSUMABLE_CATALOG.map((c) => c.id));
      const ballsTotal = safeInt(data.ballsTotal, 1, 20, GAME_RULES.INITIAL_BALLS);

      this.state.resetGame();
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
      this.state.rampCompletions = safeInt(data.rampCompletions, 0, 99_999, 0);
      this.state.bankClears = safeInt(data.bankClears, 0, 99_999, 0);
      this.state.extraBallAwarded = safeBool(data.extraBallAwarded, false);
      this.state.ballColorIndex = safeInt(data.ballColorIndex, 0, 3, 0);
      this.state.ballColorMultiplier = safeInt(data.ballColorMultiplier, 1, GAME_RULES.MAX_MULTIPLIER, 1);
      this.state.spinnerCharge = safeFloat(data.spinnerCharge, 0, 100, 0);
      this.state.itemShopOpen = safeBool(data.itemShopOpen, false);
      this.state.hydroLoopCount = safeInt(data.hydroLoopCount, 0, GAME_RULES.LOOP_COUNT_FOR_BOSS, 0);
      this.state.skywayPipCount = safeInt(data.skywayPipCount, 0, GAME_RULES.SKYWAY_PIPS_FOR_CAPTURE, 0);
      this.state.powerBoostActive = safeBool(data.powerBoostActive, false);
      this.state.creditBoostActive = safeBool(data.creditBoostActive, false);
      this.state.guaranteedCaptureActive = safeBool(data.guaranteedCaptureActive, false);
      this.state.shopStore.setTemporaryCreditMultiplier(this.state.creditBoostActive ? 2 : 1);
      this.state.catchRateBonus = safeFloat(data.catchRateBonus, 0, 0.4, 0);
      this.state.frenzyRemainingMs = safeFloat(data.frenzyRemainingMs, 0, 60_000, 0);
      this.state.ballSaverRemainingMs = safeFloat(data.ballSaverRemainingMs, 0, 60_000, 0);
      this.state.runConsumablePurchases = sanitizeConsumablePurchases(
        data.runConsumablePurchases,
        validConsumableIds,
      );
      if (isPlainObject(data.runChallenges)) {
        this.state.runChallenges.wildCatch = safeBool(data.runChallenges.wildCatch, false);
        this.state.runChallenges.bossBreaker = safeBool(data.runChallenges.bossBreaker, false);
        this.state.runChallenges.comboAce = safeBool(data.runChallenges.comboAce, false);
        this.state.runChallenges.emblemAwarded = safeBool(
          data.runChallenges.emblemAwarded,
          false,
        );
      }

      this.syncHardwareMods();
      this.resetSideBossA();
      this.resetBoss1Core();
      this.resetMiniBossA();
      this.resetWhirlpool();
      this.resetSkyway();
      this.resetTableBoss1Boss();
      this.resetCatchMode();
      this.resetFrenzyTarget();
      this.resetItemShopCannon();

      if (Array.isArray(data.topLanesLit)) {
        this.topLanes.forEach((l, i) => { l.lit = safeBool((data.topLanesLit as unknown[])[i], false); });
      }
      if (Array.isArray(data.bottomLanesLit)) {
        this.bottomLanes.forEach((l, i) => { l.lit = safeBool((data.bottomLanesLit as unknown[])[i], false); });
      }
      if (Array.isArray(data.dropTargetsDown)) {
        this.dropTargets.forEach((d, i) => {
          d.isDown = safeBool((data.dropTargetsDown as unknown[])[i], false);
          d.body.collisionFilter.mask = d.isDown ? 0 : COLLISION_CATEGORY.BALL;
        });
      }

      this.rampGateGate.berriesCollected = safeInt(
        data.rampGateBerriesCollected,
        0,
        this.rampGateGate.berriesRequired,
        0,
      );
      this.rampGateGate.mouthOpen = safeBool(data.rampGateMouthOpen, false);
      this.rampGateGate.mouthOpenProgress = this.rampGateGate.mouthOpen ? 1 : 0;
      if (this.rampGateGate.mouthOpen) {
        this.rampGateGate.activeBerry = null;
      } else if (!this.rampGateGate.activeBerry) {
        this.spawnNextBerry();
      }

      this.miniTargetA.hits = safeInt(data.miniTargetAHits, 0, 2, 0);
      this.underwaterCave.caveTargetHits = safeInt(data.caveTargetHits, 0, 2, 0);
      this.frenzyTarget.hits = safeInt(data.frenzyTargetHits, 0, 2, 0);

      const ballPos = isPlainObject(data.ballPos) ? data.ballPos : null;
      const ballVel = isPlainObject(data.ballVel) ? data.ballVel : null;
      const rawBx = ballPos ? ballPos.x : NaN;
      const rawBy = ballPos ? ballPos.y : NaN;
      const hasValidPos =
        typeof rawBx === 'number' &&
        typeof rawBy === 'number' &&
        Number.isFinite(rawBx) &&
        Number.isFinite(rawBy) &&
        rawBx >= 12 &&
        rawBx <= 348 &&
        rawBy >= 14 &&
        rawBy <= 835;
      const vx = safeFloat(ballVel?.x, -25, 25, 0);
      const vy = safeFloat(ballVel?.y, -25, 25, 0);
      this.ballOnRamp = false;
      this.ballOnItemShopBranch = false;
      this.ball.collisionFilter.mask = COLLISION_CATEGORY.WALL | COLLISION_CATEGORY.PLAYFIELD;

      if (hasValidPos) {
        const bx = rawBx as number;
        const by = rawBy as number;
        Matter.Body.setPosition(this.ball, { x: bx, y: by });
        Matter.Body.setVelocity(this.ball, { x: vx, y: vy });
        this.prevBallX = bx;
        this.prevBallY = by;
        const inPlunger = this.isBallInPlungerLane();
        this.plungerGateOpen = inPlunger;
        this.plungerGateBody.collisionFilter.mask = inPlunger ? 0 : COLLISION_CATEGORY.BALL;
        this.state.phase = inPlunger ? 'READY' : 'PLAYING';
      } else {
        this.spawnBallInPlunger(false);
        this.state.phase = 'READY';
      }

      return true;
    } catch {
      return false;
    }
  }

  clearSavedRunState(): void {
    try {
      window.localStorage.removeItem(GAME_RULES.RUN_SAVE_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
  }

  setGravityY(value: number): void {
    this.tuning.gravityY = value;
    this.engine.gravity.y = value;
  }

  private brakeWhirlpoolRoulette(): boolean {
    const wp = this.whirlpool;
    if (wp.phase !== 'ROULETTE' || wp.brakeUsed) return false;
    wp.brakeUsed = true;
    wp.wheelVel *= 0.68;
    wp.flashMs = 180;
    this.audio.playRouletteTick(0.22);
    this.triggerHaptic(18);
    return true;
  }

  releaseAllFlippers(): void {
    this.leftFlipper.pressed = false;
    this.rightFlipper.pressed = false;
    this.upperLeftFlipper.pressed = false;
    this.upperRightFlipper.pressed = false;
    this.bossArena.setLeftFlipper(false);
    this.bossArena.setRightFlipper(false);
  }

  step(fixedDtMs: number): void {
    // Freeze table physics cleanly while player is paused or inside the Item Shop shop
    if (this.state.phase === 'ITEM_SHOP' || this.state.phase === 'PAUSED') {
      if (this.itemShop.flashMs > 0) {
        this.itemShop.flashMs = Math.max(0, this.itemShop.flashMs - fixedDtMs);
      }
      if (this.state.phase === 'ITEM_SHOP') {
        this.itemShop.chestOpenProgress = Math.min(1, this.itemShop.chestOpenProgress + fixedDtMs / 240);
      }
      return;
    }

    // While inside a dedicated Boss Level Area (e.g. Boss1Core's Abyssal Cavern), freeze main table & step arena!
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
    this.engine.gravity.y = this.tuning.gravityY;

    if (this.nudgeCooldownMs > 0) {
      this.nudgeCooldownMs = Math.max(0, this.nudgeCooldownMs - fixedDtMs);
    }

    // Update Ball Saver auto-relaunch wind-up & organic plunger spring animation
    this.updateBallSaverAutoLaunch(fixedDtMs);
    this.updatePlungerSpring(fixedDtMs);

    // Update flipper kinematics with continuous swept capsule collision (prevents tunneling)
    this.updateFlipper(this.leftFlipper);
    this.updateFlipper(this.rightFlipper);
    this.updateFlipper(this.upperLeftFlipper);
    this.updateFlipper(this.upperRightFlipper);

    // Keep ball flowing smoothly along upper wireform ramp so it can never stall or snag
    if (this.ballOnRamp) {
      this.updateRampGuidance(fixedDtMs);
    } else if (this.skyway.active) {
      this.updateSkyway(fixedDtMs);
    } else if (
      this.state.phase === 'PLAYING' &&
      !this.underwaterCave.ballInCave &&
      !this.holeTargetCove.ballInHole &&
      !this.rampGateGate.sideCatchActive &&
      Math.abs(this.ball.position.x - 198) <= 15 &&
      this.ball.position.y >= 316 &&
      this.ball.position.y <= 346 &&
      this.ball.velocity.y < PHYSICS_DEFAULTS.rampEntryMinVy
    ) {
      // Continuous mouth capture so angled flipper shots never miss after an early-edge collisionStart
      this.tryEnterRamp();
    } else if (
      this.state.phase === 'PLAYING' &&
      !this.underwaterCave.ballInCave &&
      !this.holeTargetCove.ballInHole &&
      !this.rampGateGate.sideCatchActive &&
      Math.hypot(this.ball.position.x - this.skyway.entranceX, this.ball.position.y - this.skyway.entranceY) <= 18 &&
      (this.ball.velocity.y < -1.8 || (this.ball.velocity.x > 1.8 && this.ball.velocity.y < 2.2))
    ) {
      this.tryEnterSkyway();
    }

    // Update Underwater Cave, HoleTarget Cove, Boss1Core, SideBossA, MiniBossA, Capture Mode, Whirlpool & TableBoss1 Boss
    this.updateSkywayIdle(fixedDtMs);
    this.updateUnderwaterCave(fixedDtMs);
    this.updateHoleTargetCove(fixedDtMs);
    this.updateBoss1Core(fixedDtMs);
    this.updateSideBossA(fixedDtMs);
    this.updateMiniBossA(fixedDtMs);
    if (
      this.catchMode.queuedStart &&
      !this.state.upgradeModeActive &&
      this.catchMode.phase === 'IDLE' &&
      this.whirlpool.phase === 'IDLE' &&
      this.tableBoss1Boss.phase === 'IDLE' &&
      this.state.phase === 'PLAYING' &&
      !this.bossArena.isActive()
    ) {
      this.catchMode.queuedStart = false;
      this.startCatchMode();
    }
    this.updateCatchMode(fixedDtMs);
    if (
      this.whirlpoolDeferredByEvo &&
      !this.state.upgradeModeActive &&
      this.catchMode.phase === 'IDLE' &&
      this.whirlpool.phase === 'IDLE' &&
      this.state.phase === 'PLAYING' &&
      !this.bossArena.isActive()
    ) {
      this.whirlpoolDeferredByEvo = false;
      this.state.awardArcWhirlpoolOpen(161, 466);
      this.activateWhirlpool();
    }
    this.updateWhirlpool(fixedDtMs);
    this.updateRampGateGate(fixedDtMs);
    this.updateFrenzyTarget(fixedDtMs);
    this.updateItemShopCannon(fixedDtMs);
    this.updateTableBoss1Boss(fixedDtMs);

    const preStepBallX = this.ball.position.x;
    const preStepBallY = this.ball.position.y;

    const ballHeldByEvent =
      this.underwaterCave.ballInCave ||
      this.holeTargetCove.ballInHole ||
      this.rampGateGate.sideCatchActive ||
      this.whirlpool.ballCaptured ||
      this.catchMode.ballCaptured ||
      this.frenzyTarget.ballCaptured ||
      this.itemShop.cannonBallHeld ||
      this.skyway.active;
    if (!ballHeldByEvent) {
      Matter.Engine.update(this.engine, fixedDtMs);
    }

    // Post-step continuous segment guard against fast balls tunneling through resting/held flippers
    if (!this.ballOnRamp && !ballHeldByEvent) {
      this.guardBallAgainstFlipper(this.leftFlipper, preStepBallX, preStepBallY);
      this.guardBallAgainstFlipper(this.rightFlipper, preStepBallX, preStepBallY);
      this.guardBallAgainstFlipper(this.upperLeftFlipper, preStepBallX, preStepBallY);
      this.guardBallAgainstFlipper(this.upperRightFlipper, preStepBallX, preStepBallY);
    }

    // Clamp ball speed <= 22 px/step to prevent tunneling
    let vx = this.ball.velocity.x;
    let vy = this.ball.velocity.y;
    // Lower-playfield approach control: stage-aware gentle damping on extreme downward rebounds near flippers
    // so fast Ultra/Master balls remain readable & catchable without slowing upward shots!
    const approachDamper = this.state.getApproachDamper();
    if (
      !this.ballOnRamp &&
      !ballHeldByEvent &&
      !this.isBallInPlungerLane() &&
      this.ball.position.y > approachDamper.triggerY &&
      vy > approachDamper.maxVy
    ) {
      vy *= approachDamper.damping;
      Matter.Body.setVelocity(this.ball, { x: vx, y: vy });
    }
    const speed = Math.hypot(vx, vy);
    if (speed > BALL_CONFIG.maxSpeed) {
      const scale = BALL_CONFIG.maxSpeed / speed;
      Matter.Body.setVelocity(this.ball, { x: vx * scale, y: vy * scale });
    }

    // Update true 3D no-slip rolling orientation from ball displacement
    const stepDx = this.ball.position.x - this.prevBallX;
    const stepDy = this.ball.position.y - this.prevBallY;
    this.prevBallX = this.ball.position.x;
    this.prevBallY = this.ball.position.y;
    stepBallRoll(
      this.ballRoll,
      stepDx,
      stepDy,
      BALL_CONFIG.radius,
      ballHeldByEvent ? undefined : speed,
    );

    // Restore plunger tip to resting height once launching ball clears above it
    if (!this.plunger.isDragging && this.ball.position.y < this.plunger.restingY - 22) {
      if (this.plungerTipBody.position.y > this.plunger.restingY + 9) {
        Matter.Body.setPosition(this.plungerTipBody, {
          x: BALL_CONFIG.spawnX,
          y: this.plunger.restingY + 8,
        });
      }
    }

    // Manage one-way plunger gate (closes naturally once ball clears shooter lane into the upper arch)
    if (this.plungerGateOpen && this.ball.position.x < 306 && this.ball.position.y < 165) {
      this.plungerGateOpen = false;
      this.plungerGateBody.collisionFilter.mask = COLLISION_CATEGORY.BALL;
    }

    // Spring-hinged ClampB shell trapdoor swing, snap-shut recoil, and eye blink timers
    const gateDtSec = fixedDtMs / 1000;
    if (this.plungerGateOpen) {
      this.plungerGate.openProgress = Math.min(1, this.plungerGate.openProgress + gateDtSec * 6.5);
    } else if (this.plungerGate.openProgress > 0) {
      this.plungerGate.openProgress = Math.max(0, this.plungerGate.openProgress - gateDtSec * 12.0);
      if (this.plungerGate.openProgress === 0) {
        this.plungerGate.snapRecoilMs = 220;
        this.plungerGate.eyeBlinkMs = 260;
        this.audio.playShellSnap(false);
        this.state.spawnBubbles(330, 171, 6);
      }
    }
    if (this.plungerGate.snapRecoilMs > 0) {
      this.plungerGate.snapRecoilMs = Math.max(0, this.plungerGate.snapRecoilMs - fixedDtMs);
    }
    if (this.plungerGate.flashMs > 0) {
      this.plungerGate.flashMs = Math.max(0, this.plungerGate.flashMs - fixedDtMs);
    }
    if (this.plungerGate.eyeBlinkMs > 0) {
      this.plungerGate.eyeBlinkMs = Math.max(0, this.plungerGate.eyeBlinkMs - fixedDtMs);
    }

    // Update Rescue Boost mid-air intercept state & ink cannonball projectile
    const oz = this.rescueBoost;
    const inChute = this.isBallInPlungerLane();
    if (!inChute) {
      oz.launchedOnce = false;
      oz.armed = false;
    } else {
      if (oz.launchedOnce && !oz.armed && !oz.orbActive) {
        // Ball peaked on a weak launch and is now falling back down inside the chute -> arm Rescue Boost!
        if (this.ball.velocity.y > 0.35 && this.ball.position.y < this.plunger.restingY - 36) {
          oz.armed = true;
        }
      } else if (
        oz.armed &&
        this.ball.position.y >= this.plunger.restingY - BALL_CONFIG.radius - 6 &&
        Math.abs(this.ball.velocity.y) < 0.85
      ) {
        // Player let the ball settle back onto Octillery -> disarm for normal re-pull
        oz.armed = false;
        oz.launchedOnce = false;
      }
    }

    if (oz.orbActive) {
      oz.orbY += oz.orbVy * (fixedDtMs / 16.666);
      oz.trail.push({
        x: oz.orbX + (Math.random() - 0.5) * 4.5,
        y: oz.orbY + 5,
        r: 2.2 + Math.random() * 1.6,
        alpha: 0.92,
      });
      if (oz.trail.length > 14) oz.trail.shift();

      // Check mid-air intercept against the falling ball inside the shooter chute
      if (inChute && oz.orbY <= this.ball.position.y + BALL_CONFIG.radius + 10) {
        oz.orbActive = false;
        oz.armed = false;
        oz.launchedOnce = false;
        oz.splatMs = 420;
        oz.splatX = this.ball.position.x;
        oz.splatY = this.ball.position.y;
        // Blast ball cleanly up and out through the ClampB gate!
        Matter.Body.setVelocity(this.ball, { x: 0, y: -23.5 });
        this.audio.playRescueBoostImpact();
        this.camera.triggerShake(2.4, 120);
        this.triggerHaptic(22);
        this.state.spawnBubbles(oz.splatX, oz.splatY, 14);
        this.state.showBanner('RESCUE BOOST!', 'MID-AIR BOOST!', PALETTE.WHITE, '#9C6EFF', 1100);
      } else if (oz.orbY < 165) {
        oz.orbActive = false;
      }
    }

    for (let i = oz.trail.length - 1; i >= 0; i--) {
      oz.trail[i].alpha -= gateDtSec * 3.1;
      if (oz.trail[i].alpha <= 0) oz.trail.splice(i, 1);
    }
    if (oz.splatMs > 0) oz.splatMs = Math.max(0, oz.splatMs - fixedDtMs);
    if (oz.recoilMs > 0) oz.recoilMs = Math.max(0, oz.recoilMs - fixedDtMs);

    // Fallback drain check only for main playfield chamber (never inside plunger lane)
    if (!this.isBallInPlungerLane() && this.ball.position.y > WORLD_HEIGHT - 4) {
      this.handleDrain();
    }

    // Update spinner rotation & ticks
    this.updateSpinner(fixedDtMs);

    // Update drop bank reset timer
    if (this.dropBankResetTimerMs > 0) {
      this.dropBankResetTimerMs -= fixedDtMs;
      if (this.dropBankResetTimerMs <= 0) {
        this.resetAllDropTargets();
      }
    }

    // Update top rollover lanes reset timer after ball color change
    if (this.topLanesResetTimerMs > 0) {
      this.topLanesResetTimerMs -= fixedDtMs;
      if (this.topLanesResetTimerMs <= 0) {
        this.resetTopLanes();
      }
    }

    // Update bottom APEX lanes reset timer after all 4 are lit
    if (this.bottomLanesResetTimerMs > 0) {
      this.bottomLanesResetTimerMs -= fixedDtMs;
      if (this.bottomLanesResetTimerMs <= 0) {
        this.resetBottomLanes();
      }
    }

    // Update reef-wall kicker pair reset timer after both kickers are lit
    if (this.reefKickersResetTimerMs > 0) {
      this.reefKickersResetTimerMs -= fixedDtMs;
      if (this.reefKickersResetTimerMs <= 0) {
        this.resetReefKickers();
      }
    }

    // Decay visual hit flashes
    for (const b of this.bumpers) {
      if (b.flashMs > 0) b.flashMs = Math.max(0, b.flashMs - fixedDtMs);
    }
    for (const s of this.slingshots) {
      if (s.flashMs > 0) s.flashMs = Math.max(0, s.flashMs - fixedDtMs);
      if (s.flexMs && s.flexMs > 0) s.flexMs = Math.max(0, s.flexMs - fixedDtMs);
    }
    if (this.upperLeftFlipper.phaseFlashMs && this.upperLeftFlipper.phaseFlashMs > 0) {
      this.upperLeftFlipper.phaseFlashMs = Math.max(0, this.upperLeftFlipper.phaseFlashMs - fixedDtMs);
    }
    if (this.upperRightFlipper.phaseFlashMs && this.upperRightFlipper.phaseFlashMs > 0) {
      this.upperRightFlipper.phaseFlashMs = Math.max(0, this.upperRightFlipper.phaseFlashMs - fixedDtMs);
    }
    for (const rk of this.reefKickers) {
      if (rk.flashMs > 0) rk.flashMs = Math.max(0, rk.flashMs - fixedDtMs);
      if (rk.recoilMs > 0) rk.recoilMs = Math.max(0, rk.recoilMs - fixedDtMs);
    }
    for (const d of this.dropTargets) {
      if (d.flashMs > 0) d.flashMs = Math.max(0, d.flashMs - fixedDtMs);
      if (d.isDown) {
        d.arcProgress = Math.max(0, d.arcProgress - fixedDtMs / 115);
      } else {
        d.arcProgress = Math.min(1, d.arcProgress + fixedDtMs / 170);
      }
    }
    for (const l of this.topLanes) {
      if (l.flashMs > 0) l.flashMs = Math.max(0, l.flashMs - fixedDtMs);
      if (l.rippleMs && l.rippleMs > 0) l.rippleMs = Math.max(0, l.rippleMs - fixedDtMs);
    }
    for (const b of this.bottomLanes) {
      if (b.flashMs > 0) b.flashMs = Math.max(0, b.flashMs - fixedDtMs);
    }
    if (this.spinner.flashMs > 0) {
      this.spinner.flashMs = Math.max(0, this.spinner.flashMs - fixedDtMs);
    }
    if (this.centerPin.flashMs > 0) {
      this.centerPin.flashMs = Math.max(0, this.centerPin.flashMs - fixedDtMs);
    }
    const armedNow = this.state.isKickbackArmed();
    if (armedNow && !this.wasKickbackArmed) {
      for (const kb of this.kickbacks) {
        kb.upgradeFlashMs = 520;
        this.state.spawnBubbles(kb.x, kb.y - 4, 8);
      }
    }
    this.wasKickbackArmed = armedNow;

    for (const kb of this.kickbacks) {
      if (kb.flashMs > 0) kb.flashMs = Math.max(0, kb.flashMs - fixedDtMs);
      if (kb.upgradeFlashMs > 0) kb.upgradeFlashMs = Math.max(0, kb.upgradeFlashMs - fixedDtMs);
    }
    if (this.itemShop.flashMs > 0) {
      this.itemShop.flashMs = Math.max(0, this.itemShop.flashMs - fixedDtMs);
    }
    if (this.itemShop.recoilMs > 0) {
      this.itemShop.recoilMs = Math.max(0, this.itemShop.recoilMs - fixedDtMs);
    }
    const targetChestOpen = this.state.itemShopOpen ? 1 : 0;
    const chestStep = fixedDtMs / 260;
    if (this.itemShop.chestOpenProgress < targetChestOpen) {
      this.itemShop.chestOpenProgress = Math.min(targetChestOpen, this.itemShop.chestOpenProgress + chestStep);
    } else if (this.itemShop.chestOpenProgress > targetChestOpen) {
      this.itemShop.chestOpenProgress = Math.max(targetChestOpen, this.itemShop.chestOpenProgress - chestStep);
    }
    if (this.miniTargetA.flashMs > 0) {
      this.miniTargetA.flashMs = Math.max(0, this.miniTargetA.flashMs - fixedDtMs);
    }
    if (this.miniTargetA.recoilMs > 0) {
      this.miniTargetA.recoilMs = Math.max(0, this.miniTargetA.recoilMs - fixedDtMs);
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
      const tipCenterY = this.plunger.restingY + 8 + pull * this.plunger.maxPullPx;
      Matter.Body.setPosition(this.ball, {
        x: BALL_CONFIG.spawnX,
        y: tipCenterY - 6 - BALL_CONFIG.radius - 0.5,
      });
      Matter.Body.setVelocity(this.ball, { x: 0, y: 0 });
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
    if (this.state.theme === 'table1') {
      this.state.spawnBubbles(BALL_CONFIG.spawnX, this.plunger.restingY - 6, 5 + Math.round(power * 4));
    }
    this.audio.playPlungerLaunch(power);
    this.camera.triggerShake(1.5, 75);
    this.triggerHaptic(18);
    this.state.phase = 'PLAYING';
  }

  private updatePlungerSpring(fixedDtMs: number): void {
    if (this.plunger.blastMs > 0) {
      this.plunger.blastMs = Math.max(0, this.plunger.blastMs - fixedDtMs);
    }
    const dtSec = fixedDtMs / 1000;
    if (this.plunger.isDragging) {
      // Weighted elastic follow while player pulls back the plunger
      const stiffnessFollow = 1 - Math.exp(-26 * dtSec);
      this.plunger.visualPullRatio +=
        (this.plunger.pullRatio - this.plunger.visualPullRatio) * stiffnessFollow;
      this.syncPlungerTipBody();
      return;
    }

    // Underdamped spring-damper oscillation back to 0 on release (overshoots and boings naturally)
    if (
      Math.abs(this.plunger.visualPullRatio) > 0.002 ||
      Math.abs(this.plunger.springVelocity) > 0.01
    ) {
      const k = 340; // Spring stiffness
      const damping = 13.5; // Light mechanical damping for 2-3 organic bounces
      const accel = -k * this.plunger.visualPullRatio - damping * this.plunger.springVelocity;
      this.plunger.springVelocity += accel * dtSec;
      this.plunger.visualPullRatio += this.plunger.springVelocity * dtSec;
      // Clamp maximum upward mechanical stop overshoot
      if (this.plunger.visualPullRatio < -0.14) {
        this.plunger.visualPullRatio = -0.14;
        this.plunger.springVelocity *= -0.35;
      }
    } else {
      this.plunger.visualPullRatio = 0;
      this.plunger.springVelocity = 0;
    }
  }

  private updateFlipper(flipper: FlipperEntity): void {
    const active = flipper.pressed && !this.state.isTilted;
    const targetAngle = active ? flipper.activeAngle : flipper.restAngle;
    // Compensate angular step for ball-stage time scale so flippers feel 100% crisp at EVERY stage!
    const stageCompensation = Math.min(1.85, 1 / Math.max(0.5, this.state.getBallSpeedScale()));
    const baseStep = active ? this.tuning.flipperUpSpeedRad : FLIPPER_CONFIG.returnSpeedRad;
    const maxStep = baseStep * stageCompensation;

    const prevAngle = flipper.currentAngle;
    flipper.prevAngle = prevAngle;
    const diff = targetAngle - prevAngle;
    const delta = Math.abs(diff) <= maxStep ? diff : Math.sign(diff) * maxStep;

    const nextAngle = prevAngle + delta;
    flipper.currentAngle = nextAngle;
    flipper.angularVelocity = delta;

    const offset = flipper.length * 0.5 - flipper.thickness * 0.5;
    const nextX = flipper.pivotX + Math.cos(nextAngle) * offset;
    const nextY = flipper.pivotY + Math.sin(nextAngle) * offset;

    Matter.Body.setPosition(flipper.body, { x: nextX, y: nextY });
    Matter.Body.setAngle(flipper.body, nextAngle);
    Matter.Body.setAngularVelocity(flipper.body, delta);

    // Virtual one-way upper flippers keep mask = 0 permanently so rising balls never collide with Matter body
    const prevStrikeMs = this.lastFlipperStrikeMs.get(flipper.body.label) ?? -Infinity;
    const inLaunchGrace = this.simTimeMs - prevStrikeMs < 45;
    flipper.body.collisionFilter.mask =
      flipper.isVirtualOneWay || inLaunchGrace ? 0 : COLLISION_CATEGORY.BALL;

    // Continuous swept capsule collision prevents a fast-rising flipper from jumping past the ball
    if (this.ballOnRamp || Math.abs(delta) < 0.0005 || inLaunchGrace) return;

    const isRising =
      (flipper.side === 'left' && delta < -0.001) ||
      (flipper.side === 'right' && delta > 0.001);
    if (!isRising) return;

    const reach = flipper.length - flipper.thickness;
    const minDist = BALL_CONFIG.radius + flipper.thickness * 0.5;
    const bx = this.ball.position.x;
    const by = this.ball.position.y;

    // Quick bounding-circle reject
    const distToPivot = Math.hypot(bx - flipper.pivotX, by - flipper.pivotY);
    if (distToPivot > reach + minDist + 6) return;

    // Check which side of the flipper the ball started on before this angular sweep
    const prevUp = this.getFlipperUpNormal(flipper.side, prevAngle);
    const prevProj = this.projectPointOnFlipper(flipper, prevAngle, bx, by);
    const prevSignedDist = (bx - prevProj.cx) * prevUp.x + (by - prevProj.cy) * prevUp.y;
    if (flipper.isVirtualOneWay) {
      // Allow rising balls from below/behind to phase cleanly through even while flipping
      if (prevSignedDist < 0 || (this.ball.velocity.y < -0.8 && prevSignedDist < minDist * 0.45)) {
        flipper.phaseFlashMs = Math.max(flipper.phaseFlashMs ?? 0, 150);
        return;
      }
    } else if (prevSignedDist < -flipper.thickness * 0.35) {
      // Ignore balls that were already well underneath the flipper
      return;
    }

    // Sub-step the angular sweep in ~0.04 rad (~2px tip) increments to catch any swept contact
    const subSteps = Math.max(2, Math.ceil(Math.abs(delta) / 0.04));
    let hitT = -1;
    let hitAngle = prevAngle;
    for (let s = 1; s <= subSteps; s++) {
      const a = prevAngle + (delta * s) / subSteps;
      const proj = this.projectPointOnFlipper(flipper, a, bx, by);
      const up = this.getFlipperUpNormal(flipper.side, a);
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

    if (hitT < 0) return;

    // If this flipper already launched the ball on this swing, do not shove or deflect it on follow-through frames
    const now = this.simTimeMs;
    const prevStrike = this.lastFlipperStrikeMs.get(flipper.body.label) ?? -Infinity;
    if (now - prevStrike < 95) {
      return;
    }

    // Place the ball cleanly on the TOP face at nextAngle so it can never slip underneath
    const finalUp = this.getFlipperUpNormal(flipper.side, nextAngle);
    const finalCx = flipper.pivotX + Math.cos(nextAngle) * (hitT * reach);
    const finalCy = flipper.pivotY + Math.sin(nextAngle) * (hitT * reach);
    const pushDist = minDist + 1.4;
    const rawPushX = finalCx + finalUp.x * pushDist;
    const clampedPushX = Math.max(
      12 + BALL_CONFIG.radius + 0.5,
      Math.min(310 - BALL_CONFIG.radius - 0.5, rawPushX),
    );

    Matter.Body.setPosition(this.ball, {
      x: clampedPushX,
      y: finalCy + finalUp.y * pushDist,
    });

    this.applyFlipperShotVelocity(flipper, hitT, hitAngle, delta);
  }

  private applyFlipperShotVelocity(
    flipper: FlipperEntity,
    hitT: number,
    hitAngle: number,
    delta: number,
  ): void {
    this.lastFlipperStrikeMs.set(flipper.body.label, this.simTimeMs);
    flipper.body.collisionFilter.mask = 0;

    const isUpper = flipper.body.label.includes('upper');
    const clampedT = Math.max(0, Math.min(1, hitT));

    // True pinball projection across all 4 paddles (angle from straight UP; + = right, - = left):
    // Early/base shots fire steep/upward; rolling down to the end/tip projects OUT AND AWAY cross-table!
    // - Bottom Left : -6° (base -> Up-Left/Bumpers) -> +13° (mid -> Center Ramp) -> +34° (tip -> Out & Away to HoleTargets/Item Shop!)
    // - Bottom Right: exact mirror (+6° base -> -13° mid -> -34° tip -> Out & Away to Left Spinner/Upper-Left!)
    // - Upper Left  : +24° (base -> Bumpers, clears (64,390)) -> +44° (mid -> Center Ramp) -> +64° (tip -> Out & Away to HoleTarget Reef!)
    // - Upper Right : -16° (base -> Center Ramp) -> -36° (mid -> Bumpers) -> -56° (tip -> Out & Away to Left Spinner!)
    const swingSpan = flipper.activeAngle - flipper.restAngle || 1;
    const swingFrac = Math.max(0, Math.min(1, (hitAngle - flipper.restAngle) / swingSpan));
    const timingBiasDeg = (swingFrac - 0.5) * 2.4;

    let aimDeg: number;
    if (!isUpper) {
      const magDeg = -6 + clampedT * 40 + timingBiasDeg;
      aimDeg =
        flipper.side === 'left'
          ? Math.max(-8, Math.min(34, magDeg))
          : Math.max(-34, Math.min(8, -magDeg));
    } else if (flipper.side === 'left') {
      // Upper-Left flipper (18, 478): inside edge shoots straight UP into Left Spinner lane (0°..+12°),
      // mid-blade shoots up-right to CaveTarget Cove / Bumpers / Main Ramp (+20°..+32°), tip projects out & away (+38°..+52°)!
      aimDeg = Math.max(0, Math.min(52, clampedT * 52 + timingBiasDeg));
    } else {
      aimDeg = Math.max(-56, Math.min(-16, -(16 + clampedT * 40 + timingBiasDeg)));
    }

    const aimRad = aimDeg * DEG_TO_RAD;
    const leverRatio = Math.max(0.22, clampedT);
    const stageComp = Math.min(1.85, 1 / Math.max(0.5, this.state.getBallSpeedScale()));
    const normalizedDelta = Math.abs(delta) / stageComp;
    const speedFactor = Math.max(0.75, Math.min(1.08, normalizedDelta / 0.35));
    const kickMag = (12.1 + leverRatio * 5.0) * speedFactor * this.state.getBallShotScale();

    const kickVx = Math.sin(aimRad) * kickMag;
    const kickVy = -Math.cos(aimRad) * kickMag;

    Matter.Body.setVelocity(this.ball, { x: kickVx, y: kickVy });
    this.triggerHaptic(15);
    this.camera.triggerShake(1, 65);
  }

  private getFlipperUpNormal(side: 'left' | 'right', angle: number): Vec2 {
    // Unit normal pointing strictly UPWARD from the top striking face of the flipper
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

  private guardBallAgainstFlipper(flipper: FlipperEntity, prevX: number, prevY: number): void {
    // Allow freshly struck balls to launch cleanly without the rising blade clipping them from behind
    const prevStrike = this.lastFlipperStrikeMs.get(flipper.body.label) ?? -Infinity;
    if (this.simTimeMs - prevStrike < 55) return;

    const reach = flipper.length - flipper.thickness;
    const minDist = BALL_CONFIG.radius + flipper.thickness * 0.5;
    const bx = this.ball.position.x;
    const by = this.ball.position.y;

    if (Math.hypot(bx - flipper.pivotX, by - flipper.pivotY) > reach + minDist + 14) return;

    const a = flipper.currentAngle;
    const prevA = flipper.prevAngle ?? a;
    const up = this.getFlipperUpNormal(flipper.side, a);
    const prevUp = this.getFlipperUpNormal(flipper.side, prevA);
    const prevProj = this.projectPointOnFlipper(flipper, prevA, prevX, prevY);
    const currProj = this.projectPointOnFlipper(flipper, a, bx, by);

    const prevSigned = (prevX - prevProj.cx) * prevUp.x + (prevY - prevProj.cy) * prevUp.y;
    const currSigned = (bx - currProj.cx) * up.x + (by - currProj.cy) * up.y;
    const currDist = Math.hypot(bx - currProj.cx, by - currProj.cy);

    if (flipper.isVirtualOneWay) {
      const sweptThrough =
        prevSigned >= 0 && currSigned < minDist && currProj.rawT > 0.02 && currProj.rawT < 0.99;
      if (currDist >= minDist && !sweptThrough) return;

      const comingFromBelow =
        prevSigned < 0 ||
        (currSigned < 0 && !sweptThrough) ||
        (this.ball.velocity.y < -0.8 && prevSigned < minDist * 0.45);
      if (comingFromBelow) {
        flipper.phaseFlashMs = Math.max(flipper.phaseFlashMs ?? 0, 150);
        return;
      }

      // Approaching from above: project cleanly onto top striking face
      Matter.Body.setPosition(this.ball, {
        x: currProj.cx + up.x * (minDist + 0.3),
        y: currProj.cy + up.y * (minDist + 0.3),
      });

      const isSwingingUp =
        (flipper.side === 'left' && flipper.angularVelocity < -0.001) ||
        (flipper.side === 'right' && flipper.angularVelocity > 0.001);
      if (isSwingingUp) {
        this.applyFlipperShotVelocity(flipper, currProj.t, a, flipper.angularVelocity);
        return;
      }

      const vel = Matter.Body.getVelocity(this.ball);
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
        Matter.Body.setVelocity(this.ball, {
          x: tx * nextVt + up.x * nextVn,
          y: ty * nextVt + up.y * nextVn,
        });
      }
      return;
    }

    // Catch fast falling balls that crossed from above the flipper face into/through the flipper in one step
    const crossedTop = prevSigned >= -1 && currSigned < minDist && currProj.rawT >= -0.18 && currProj.rawT <= 1.05;
    const deeplyEmbedded = currDist < minDist - 0.5 && prevSigned >= -2 && currProj.rawT >= -0.18 && currProj.rawT <= 1.05;

    if (!crossedTop && !deeplyEmbedded) return;

    // Project cleanly back onto top surface and reflect velocity along the upward normal
    Matter.Body.setPosition(this.ball, {
      x: currProj.cx + up.x * (minDist + 0.3),
      y: currProj.cy + up.y * (minDist + 0.3),
    });

    const vel = Matter.Body.getVelocity(this.ball);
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
      Matter.Body.setVelocity(this.ball, {
        x: tx * nextVt + up.x * nextVn,
        y: ty * nextVt + up.y * nextVn,
      });
    }
  }

  isBallInAscentJetTube(): boolean {
    if (!this.ballOnRamp || this.rampClearedApex || this.ballOnItemShopBranch) return false;
    const pos = this.ball.position;
    return pos.x > 180 && pos.y >= 158 && pos.y <= 290;
  }

  isBallInItemShopBranchTube(): boolean {
    return this.ballOnRamp && this.ballOnItemShopBranch;
  }

  isBallInJetTube(): boolean {
    if (!this.ballOnRamp || !this.rampClearedApex) return false;
    const pos = this.ball.position;
    return pos.x < 96 && pos.y >= 380 && pos.y <= 570;
  }

  private updateRampGuidance(fixedDtMs: number): void {
    this.rampElapsedMs += fixedDtMs;
    const pos = this.ball.position;
    const vel = Matter.Body.getVelocity(this.ball);

    // Trigger water-boost SFX once as the ball enters each Hydro Jet Tube
    if (!this.ascentJetSfxPlayed && this.isBallInAscentJetTube()) {
      this.ascentJetSfxPlayed = true;
      this.audio.playHydroJetBoost('ascent');
      this.triggerHaptic(12);
    }
    if (!this.branchJetSfxPlayed && this.isBallInItemShopBranchTube()) {
      this.branchJetSfxPlayed = true;
      this.audio.playHydroJetBoost('branch');
      this.triggerHaptic(12);
    }
    if (!this.descentJetSfxPlayed && this.isBallInJetTube()) {
      this.descentJetSfxPlayed = true;
      this.audio.playHydroJetBoost('descent');
      this.triggerHaptic(12);
    }
    // Shooting through the Descent Hydro Tube while MiniBossA is coiled around it counts as a direct hit right at her coils!
    if (
      !this.miniBossAHitThisRamp &&
      this.isBallInJetTube() &&
      pos.y >= 420 &&
      !this.miniBossA.hitAwarded &&
      (this.miniBossA.phase === 'WAITING' ||
        this.miniBossA.phase === 'EMERGING' ||
        (this.miniBossA.phase === 'RETREATING' && this.miniBossA.emergeProgress > 0.2))
    ) {
      this.miniBossAHitThisRamp = true;
      this.registerMiniBossAHit(pos.x, pos.y);
    }

    // Y-junction diverter: when Sunken Pirate Ship Treasure Chest is OPEN, divert Main Ramp ascent into the Hydro Tube branch!
    if (
      !this.ballOnItemShopBranch &&
      !this.rampClearedApex &&
      this.state.itemShopOpen &&
      !this.state.isTilted &&
      pos.x >= 190 &&
      pos.y <= 194 &&
      vel.y < 0
    ) {
      this.ballOnItemShopBranch = true;
      // Release main ramp side walls so the ball curves cleanly through the glass branch tube
      this.ball.collisionFilter.mask = COLLISION_CATEGORY.WALL;
      this.state.spawnBubbles(pos.x, pos.y, 7);
    }

    // Guided Hydro Tube branch flow directly into the Sunken Pirate Ship's open Treasure Chest
    if (this.ballOnItemShopBranch) {
      if (!this.state.itemShopOpen || this.state.isTilted) {
        this.exitRamp(false);
        return;
      }

      const distToChest = Math.hypot(pos.x - this.itemShop.x, pos.y - this.itemShop.y);
      if (pos.x >= this.itemShop.x - 10 || distToChest <= 16) {
        this.onItemShopDoorEntered();
        return;
      }

      // Steer smoothly along the curved branch waypoints into the open chest mouth
      const branchWaypoints: Vec2[] = [
        { x: 205, y: 174 },
        { x: 222, y: 160 },
        { x: 242, y: 151 },
        { x: this.itemShop.x, y: this.itemShop.y },
      ];
      let target = branchWaypoints[branchWaypoints.length - 1];
      for (const wp of branchWaypoints) {
        if (wp.x > pos.x + 8) {
          target = wp;
          break;
        }
      }
      const dx = target.x - pos.x;
      const dy = target.y - pos.y;
      const len = Math.hypot(dx, dy) || 1;
      const speed = 13.2;
      Matter.Body.setVelocity(this.ball, {
        x: (dx / len) * speed,
        y: (dy / len) * speed,
      });

      if (Math.random() < 0.4) {
        this.state.spawnBubbles(pos.x, pos.y, 1);
      }

      if (this.rampElapsedMs > 2500) {
        this.onItemShopDoorEntered();
      }
      return;
    }

    if (pos.x < 106 && pos.y < 165) {
      this.rampClearedApex = true;
    }

    // Failsafe timeout: a normal ramp traversal finishes in ~0.9-1.5s; never allow a ball to stay stuck
    if (this.rampElapsedMs > 3000) {
      this.exitRamp(this.rampClearedApex);
      return;
    }

    // If ball falls backward out of the ramp entrance before clearing apex, revert cleanly to PLAYFIELD
    if (!this.rampClearedApex && pos.y > 356 && pos.x > 160 && vel.y > 1.5) {
      this.exitRamp(false);
      return;
    }

    // Safety exit if ball reaches exit depth cleanly into left inlane
    if (pos.y > 654 && pos.x < 110) {
      this.exitRamp(true);
      return;
    }

    // Active ordered waypoint path from start -> exit
    const activePath = this.rampPath;

    // Find closest line segment along the ramp spine (accurate regardless of waypoint spacing)
    let bestSeg = 0;
    let bestDistSq = Infinity;
    for (let i = 0; i < activePath.length - 1; i++) {
      const a = activePath[i];
      const b = activePath[i + 1];
      const abx = b.x - a.x;
      const aby = b.y - a.y;
      const abLenSq = abx * abx + aby * aby || 1;
      const t = Math.max(0, Math.min(1, ((pos.x - a.x) * abx + (pos.y - a.y) * aby) / abLenSq));
      const cx = a.x + abx * t;
      const cy = a.y + aby * t;
      const dSq = (pos.x - cx) ** 2 + (pos.y - cy) ** 2;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        bestSeg = i;
      }
    }

    // If ball somehow escaped well outside the ramp channel, cleanly drop it back onto PLAYFIELD
    if (bestDistSq > 36 * 36) {
      this.exitRamp(false);
      return;
    }

    // Target the end of the current segment (or the following waypoint if very close to the joint)
    let targetIdx = bestSeg + 1;
    const joint = activePath[targetIdx];
    if (targetIdx < activePath.length - 1 && Math.hypot(joint.x - pos.x, joint.y - pos.y) < 14) {
      targetIdx += 1;
    }
    const nextPt = activePath[targetIdx];
    const dx = nextPt.x - pos.x;
    const dy = nextPt.y - pos.y;
    const len = Math.hypot(dx, dy) || 1;
    const tx = dx / len;
    const ty = dy / len;

    // Forward velocity component along the ramp direction (pressurized Hydro Jet boost in both kelp tubes!)
    const forwardSpeed = vel.x * tx + vel.y * ty;
    const inAscentTube = this.isBallInAscentJetTube();
    const inDescentTube = this.isBallInJetTube();
    const inAnyTube = inAscentTube || inDescentTube;
    const minTargetSpeed = inAscentTube ? 16.0 : inDescentTube ? 15.0 : this.rampClearedApex ? 9.0 : 13.5;

    if (inAnyTube && Math.random() < 0.35) {
      this.state.spawnBubbles(pos.x, pos.y, 1);
    }

    if (forwardSpeed < minTargetSpeed) {
      const boost = inAnyTube ? 1.35 : this.rampClearedApex ? 0.75 : 1.4;
      Matter.Body.setVelocity(this.ball, {
        x: vel.x * 0.9 + tx * boost + (forwardSpeed < 2 ? tx * 2.2 : 0),
        y: vel.y * 0.9 + ty * boost + (forwardSpeed < 2 ? ty * 2.2 : 0),
      });
    }
  }

  private updateSpinner(fixedDtMs: number): void {
    const stepScale = fixedDtMs / (1000 / 120);
    const absVel = Math.abs(this.spinner.angularVelocity);

    // Weighted pendulum settling when slowing down so the spinner naturally wobbles back to upright
    const normAngle = Math.atan2(Math.sin(this.spinner.angleRad), Math.cos(this.spinner.angleRad));
    if (absVel < 0.008 && Math.abs(normAngle) < 0.025) {
      this.spinner.angularVelocity = 0;
      this.spinner.angleRad = Math.round(this.spinner.angleRad / (Math.PI * 2)) * Math.PI * 2;
      return;
    }

    const prevHalfTurns = Math.floor(this.spinner.angleRad / Math.PI);
    this.spinner.angleRad += this.spinner.angularVelocity * stepScale;
    const nextHalfTurns = Math.floor(this.spinner.angleRad / Math.PI);

    // Light bearing friction + gentle gravitational restoring torque at low speeds for organic wobble
    if (absVel < 0.16) {
      this.spinner.angularVelocity -= Math.sin(this.spinner.angleRad) * 0.0042 * stepScale;
      this.spinner.angularVelocity *= Math.pow(0.986, stepScale);
    } else {
      this.spinner.angularVelocity *= Math.pow(0.992, stepScale);
    }

    const turns = Math.abs(nextHalfTurns - prevHalfTurns);
    if (turns > 0 && absVel > 0.09) {
      this.spinner.accumulatedHalfTurns += turns;
      const speedNorm = Math.min(1, absVel / 1.15);
      this.audio.playSpinnerTick(speedNorm);

      // Fill electric/hydro charge meter proportionally to passing ball speed, ball stage (APEX->MASTER), & Charge Turbine mod
      const chargePerHalfTurn =
        this.state.shopStore.getSpinnerChargePerHalfTurn() *
        this.state.toolsetStore.getSpinnerChargeMultiplier() *
        this.spinnerPassChargeScale *
        this.state.getBallStageSpinnerChargeScale();
      const becameFull = this.state.addSpinnerCharge(turns * chargePerHalfTurn);
      if (becameFull) {
        this.audio.playElectricChargeFull();
        this.camera.triggerShake(1.5, 95);
        this.triggerHaptic(20);
      }

      this.state.addScore(
        SCORE_VALUES.SPINNER_HALF_TURN * turns,
        true,
        this.spinner.x + 18,
        this.spinner.y - 10,
        PALETTE.GREEN,
      );
    }
  }

  private buildSkywayRamp(): void {
    const sampleCubic = (
      p0: Vec2,
      p1: Vec2,
      p2: Vec2,
      p3: Vec2,
      steps: number,
      includeStart: boolean,
    ): Vec2[] => {
      const out: Vec2[] = [];
      const start = includeStart ? 0 : 1;
      for (let i = start; i <= steps; i++) {
        const t = i / steps;
        const u = 1 - t;
        out.push({
          x: u * u * u * p0.x + 3 * u * u * t * p1.x + 3 * u * t * t * p2.x + t * t * t * p3.x,
          y: u * u * u * p0.y + 3 * u * u * t * p1.y + 3 * u * t * t * p2.y + t * t * t * p3.y,
        });
      }
      return out;
    };

    // Match the table's exact upper dome ellipse (cx = 180, cy = 180, rx = 168, ry = 166)
    // Route smoothly high ABOVE all 4 B-A-L-L rollovers and place the Diverter Gate on the
    // upper-left shoulder (theta = -140 deg, well left of the B lane) so B-A-L-L is 100% unobstructed!
    const archCx = 180;
    const archCy = 180;
    const archRy = 154; // 12px concentric inset below outer apex y = 14 -> apex at (180, 26)
    const rightRx = 142; // (322, 180) at y = 180: smoothly clears Pirate Ship while hugging outer right dome
    const leftRx = 156;  // (24, 180) at y = 180: 12px concentric inset from left outer wall x = 12
    const diverterTheta = (-140 * Math.PI) / 180; // Upper-left shoulder, 38px left of B rollover post
    const divX = archCx + Math.cos(diverterTheta) * leftRx;
    const divY = archCy + Math.sin(diverterTheta) * archRy;
    this.skyway.diverterX = divX;
    this.skyway.diverterY = divY;

    // 1. Entry path: TableBoss1 Fin-Arch (292, 294) -> right dome (322, 180) -> over top apex (180, 26) -> upper-left shoulder diverter
    const entryLead = sampleCubic(
      { x: 292, y: 294 },
      { x: 306, y: 258 },
      { x: archCx + rightRx, y: 222 },
      { x: archCx + rightRx, y: archCy },
      10,
      true,
    );
    const entryArc: Vec2[] = [];
    const rightArcSteps = 18;
    for (let i = 1; i <= rightArcSteps; i++) {
      const theta = -(Math.PI * 0.5 * i) / rightArcSteps; // 0 -> -PI/2
      entryArc.push({
        x: archCx + Math.cos(theta) * rightRx,
        y: archCy + Math.sin(theta) * archRy,
      });
    }
    const crownToDiverterSteps = 12;
    for (let i = 1; i <= crownToDiverterSteps; i++) {
      const theta = -Math.PI * 0.5 + ((diverterTheta + Math.PI * 0.5) * i) / crownToDiverterSteps; // -PI/2 -> -140 deg
      entryArc.push({
        x: archCx + Math.cos(theta) * leftRx,
        y: archCy + Math.sin(theta) * archRy,
      });
    }
    this.skyway.entryPath = [...entryLead, ...entryArc];

    // 2. Flipper return path: continues seamlessly from upper-left shoulder diverter -> (24, 180) -> ends cleanly ABOVE the Pinball spinner at (28, 304)
    const flipperArc: Vec2[] = [];
    const leftArcSteps = 10;
    for (let i = 0; i <= leftArcSteps; i++) {
      const theta = diverterTheta + ((-Math.PI - diverterTheta) * i) / leftArcSteps; // -140 deg -> -180 deg
      flipperArc.push({
        x: archCx + Math.cos(theta) * leftRx,
        y: archCy + Math.sin(theta) * archRy,
      });
    }
    const flipperDrop = sampleCubic(
      { x: archCx - leftRx, y: archCy },
      { x: archCx - leftRx, y: 224 },
      { x: 25, y: 266 },
      { x: 28, y: 304 },
      8,
      false,
    );
    this.skyway.flipperPath = [...flipperArc, ...flipperDrop];

    // 3. Bumper drop-in path: sleek curved chute peeling down-right from upper-left shoulder into open water above Coral Pop Bumpers
    this.skyway.bumperPath = sampleCubic(
      { x: divX, y: divY },
      { x: divX - 2, y: divY + 18 },
      { x: divX + 12, y: divY + 32 },
      { x: 88, y: 120 },
      10,
      true,
    );

    // Upper-right Crystal Skyway entrance below the Sunken Pirate Ship & above the HoleTarget Reef
    this.skywayEntranceSensor = Matter.Bodies.rectangle(
      this.skyway.entranceX,
      this.skyway.entranceY,
      28,
      24,
      {
        isStatic: true,
        isSensor: true,
        angle: -0.22,
        label: 'skyway-entrance',
        collisionFilter: {
          category: COLLISION_CATEGORY.PLAYFIELD,
          mask: COLLISION_CATEGORY.BALL,
        },
      },
    );
    Matter.World.add(this.world, this.skywayEntranceSensor);
  }

  private samplePolyline(points: readonly Vec2[], u: number): { x: number; y: number; tx: number; ty: number } {
    const clamped = Math.max(0, Math.min(1, u));
    const segLengths: number[] = [];
    let totalLen = 0;
    for (let i = 0; i < points.length - 1; i++) {
      const len = Math.hypot(points[i + 1].x - points[i].x, points[i + 1].y - points[i].y);
      segLengths.push(len);
      totalLen += len;
    }
    if (totalLen <= 0.001) {
      return { x: points[0].x, y: points[0].y, tx: 0, ty: -1 };
    }
    let dist = clamped * totalLen;
    for (let i = 0; i < segLengths.length; i++) {
      const len = segLengths[i];
      if (dist <= len || i === segLengths.length - 1) {
        const t = len > 0 ? Math.max(0, Math.min(1, dist / len)) : 0;
        const a = points[i];
        const b = points[i + 1];
        return {
          x: a.x + (b.x - a.x) * t,
          y: a.y + (b.y - a.y) * t,
          tx: len > 0 ? (b.x - a.x) / len : 0,
          ty: len > 0 ? (b.y - a.y) / len : -1,
        };
      }
      dist -= len;
    }
    const last = points[points.length - 1];
    return { x: last.x, y: last.y, tx: 0, ty: 1 };
  }

  private tryEnterSkyway(): void {
    if (this.ballOnRamp || this.skyway.active || this.state.phase !== 'PLAYING' || this.state.isTilted) return;
    if (this.simTimeMs - this.lastSkywayExitMs < 480) return;

    const vel = this.ball.velocity;
    const entering = vel.y < -1.8 || (vel.x > 1.8 && vel.y < 2.2);
    if (!entering) return;

    this.skyway.active = true;
    this.skyway.stage = 'ENTRY';
    this.skyway.u = 0;
    this.skyway.diverterRoute = this.leftFlipper.pressed ? 'flipper' : 'bumper';
    this.skyway.flashMs = 340;
    this.ball.collisionFilter.mask = 0;
    this.audio.playSkywayLaunch();
    this.triggerHaptic(18);
    this.camera.triggerShake(1.4, 80);
    this.state.spawnBubbles(this.skyway.entranceX, this.skyway.entranceY, 10);
  }

  private updateSkywayIdle(fixedDtMs: number): void {
    this.skyway.flowPhase = (this.skyway.flowPhase + fixedDtMs * 0.0022) % 1;
    if (this.skyway.flashMs > 0) {
      this.skyway.flashMs = Math.max(0, this.skyway.flashMs - fixedDtMs);
    }
    if (this.skyway.diverterFlashMs > 0) {
      this.skyway.diverterFlashMs = Math.max(0, this.skyway.diverterFlashMs - fixedDtMs);
    }
    if (!this.skyway.active) {
      this.skyway.diverterRoute = this.leftFlipper.pressed ? 'flipper' : 'bumper';
    }
  }

  private updateSkyway(fixedDtMs: number): void {
    const sw = this.skyway;
    if (!sw.active) return;

    const dtSec = fixedDtMs / 1000;
    if (sw.stage === 'ENTRY') {
      // Continuously respond to Left Flipper hold until the ball crosses the Diverter Gate
      sw.diverterRoute = this.leftFlipper.pressed ? 'flipper' : 'bumper';
      sw.u += dtSec * 1.48; // ~0.68s climb across the upper-right skyway to the diverter gate
      if (sw.u >= 1) {
        sw.stage = 'BRANCH';
        sw.branch = sw.diverterRoute;
        sw.u = 0;
        sw.diverterFlashMs = 260;
        this.audio.playDiverterClick();
        this.state.spawnBubbles(sw.diverterX, sw.diverterY, 8);
      }
    }

    if (sw.stage === 'ENTRY') {
      const pt = this.samplePolyline(sw.entryPath, sw.u);
      Matter.Body.setPosition(this.ball, { x: pt.x, y: pt.y });
      Matter.Body.setVelocity(this.ball, { x: pt.tx * 9, y: pt.ty * 9 });
      return;
    }

    // BRANCH traversal
    const path = sw.branch === 'flipper' ? sw.flipperPath : sw.bumperPath;
    const speedRate = sw.branch === 'flipper' ? 1.42 : 2.15;
    sw.u += dtSec * speedRate;
    const pt = this.samplePolyline(path, Math.min(1, sw.u));
    Matter.Body.setPosition(this.ball, { x: pt.x, y: pt.y });

    if (sw.u >= 1) {
      const completedRoute = sw.branch;
      sw.active = false;
      sw.stage = 'IDLE';
      sw.u = 0;
      this.lastSkywayExitMs = this.simTimeMs;
      this.ball.collisionFilter.mask = COLLISION_CATEGORY.WALL | COLLISION_CATEGORY.PLAYFIELD;

      if (completedRoute === 'flipper') {
        // Release cleanly right above the Pinball Spinner so the ball rips through the spinner onto the Upper-Left Flipper!
        const exitPt = path[path.length - 1];
        Matter.Body.setPosition(this.ball, { x: exitPt.x, y: exitPt.y });
        Matter.Body.setVelocity(this.ball, { x: 0.25, y: 6.4 });
      } else {
        // Drop cleanly from the upper-left shoulder diverter into the 3 Coral Pop Bumpers (100% clear of B-A-L-L!)
        const exitPt = path[path.length - 1];
        Matter.Body.setPosition(this.ball, { x: exitPt.x, y: exitPt.y });
        Matter.Body.setVelocity(this.ball, { x: 3.6, y: 2.6 });
      }
      Matter.Body.setAngularVelocity(this.ball, 0);
      this.prevBallX = this.ball.position.x;
      this.prevBallY = this.ball.position.y;

      this.audio.playRampComplete();
      this.triggerHaptic(18);
      this.camera.triggerShake(1.6, 95);
      this.state.spawnBubbles(this.ball.position.x, this.ball.position.y, 12);

      const { triggerCatchMode } = this.state.awardSkywayComplete(
        completedRoute,
        this.ball.position.x,
        this.ball.position.y,
        this.catchMode.phase !== 'IDLE',
      );
      if (triggerCatchMode && this.catchMode.phase === 'IDLE') {
        if (this.whirlpool.phase !== 'IDLE' || this.tableBoss1Boss.phase !== 'IDLE' || this.state.upgradeModeActive) {
          this.catchMode.queuedStart = true;
          this.state.showBanner('CATCH READY!', 'WILD ENCOUNTER NEXT!', PALETTE.WHITE, PALETTE.RED, 1600);
        } else {
          this.startCatchMode();
        }
      }
    } else {
      Matter.Body.setVelocity(this.ball, { x: pt.tx * 9, y: pt.ty * 9 });
    }
  }

  private resetSkyway(): void {
    this.skyway.active = false;
    this.skyway.stage = 'IDLE';
    this.skyway.u = 0;
    this.skyway.flashMs = 0;
    this.skyway.diverterFlashMs = 0;
  }

  private startTableBoss1Boss(): void {
    const vb = this.tableBoss1Boss;
    vb.phase = 'EMERGING';
    vb.x = 161;
    vb.y = 535;
    vb.dir = Math.random() < 0.5 ? 1 : -1;
    vb.hits = 0;
    vb.maxHits = GAME_RULES.TABLE_BOSS_MAX_HITS;
    vb.timeRemainingMs = GAME_RULES.TABLE_BOSS_DURATION_MS;
    vb.phaseTimerMs = 0;
    vb.emergeProgress = 0;
    vb.isVariant = this.state.rollVariant(GAME_RULES.TABLE_BOSS_VARIANT_CHANCE);
    vb.queuedStart = false;
    vb.attackCooldownMs = 2200;
    vb.telegraphMs = 0;
    vb.flashMs = 360;
    vb.recoilMs = 0;
    vb.projectiles = [];

    this.audio.playTableBoss1Emerge();
    this.audio.startBossMusic('main', false);
    if (vb.isVariant) {
      this.audio.playVariantSparkle(0.25);
    }
    this.triggerHaptic(32);
    this.camera.triggerShake(2.8, 180);
    this.state.spawnBubbles(vb.x, vb.y, 20);
    this.state.showBanner(
      vb.isVariant ? 'CRITICAL APT DRONE!' : 'APT DRONE BOSS!',
      `HIT ${vb.maxHits} TIMES · DODGE EMP PULSE!`,
      PALETTE.WHITE,
      vb.isVariant ? PALETTE.RED : PALETTE.BLUE,
      2400,
    );
  }

  private resetTableBoss1Boss(): void {
    const vb = this.tableBoss1Boss;
    vb.phase = 'IDLE';
    vb.hits = 0;
    vb.timeRemainingMs = 0;
    vb.phaseTimerMs = 0;
    vb.emergeProgress = 0;
    vb.queuedStart = false;
    vb.telegraphMs = 0;
    vb.flashMs = 0;
    vb.recoilMs = 0;
    vb.projectiles = [];
    this.audio.stopBossMusic();
  }

  private updateTableBoss1Boss(fixedDtMs: number): void {
    const vb = this.tableBoss1Boss;
    if (this.state.upgradeModeActive) return;
    vb.wavePhase = (vb.wavePhase + fixedDtMs * 0.0045) % (Math.PI * 2);
    if (vb.flashMs > 0) vb.flashMs = Math.max(0, vb.flashMs - fixedDtMs);
    if (vb.recoilMs > 0) vb.recoilMs = Math.max(0, vb.recoilMs - fixedDtMs);

    // Start queued TableBoss1 Boss once Capture Mode, Whirlpool & Upgrade Mode are idle
    if (
      vb.phase === 'IDLE' &&
      vb.queuedStart &&
      this.catchMode.phase === 'IDLE' &&
      this.whirlpool.phase === 'IDLE' &&
      !this.state.upgradeModeActive &&
      this.state.phase === 'PLAYING'
    ) {
      this.startTableBoss1Boss();
      return;
    }

    if (vb.phase === 'IDLE') return;

    const dtSec = fixedDtMs / 1000;

    if (vb.phase === 'EMERGING') {
      vb.phaseTimerMs += fixedDtMs;
      vb.emergeProgress = Math.min(1, vb.phaseTimerMs / 650);
      if (vb.emergeProgress >= 1) {
        vb.phase = 'ACTIVE';
        vb.phaseTimerMs = 0;
      }
      return;
    }

    if (vb.phase === 'DEFEATED') {
      vb.phaseTimerMs -= fixedDtMs;
      vb.emergeProgress = Math.max(0, vb.phaseTimerMs / 1350);
      if (vb.phaseTimerMs <= 0) {
        vb.phase = 'IDLE';
        vb.emergeProgress = 0;
        if (this.catchMode.queuedStart && this.whirlpool.phase === 'IDLE' && !this.state.upgradeModeActive) {
          this.catchMode.queuedStart = false;
          this.startCatchMode();
        }
      }
      return;
    }

    if (vb.phase === 'RETREATING') {
      vb.phaseTimerMs -= fixedDtMs;
      vb.emergeProgress = Math.max(0, vb.phaseTimerMs / 650);
      if (vb.phaseTimerMs <= 0) {
        vb.phase = 'IDLE';
        vb.emergeProgress = 0;
        if (this.catchMode.queuedStart && this.whirlpool.phase === 'IDLE' && !this.state.upgradeModeActive) {
          this.catchMode.queuedStart = false;
          this.startCatchMode();
        }
      }
      return;
    }

    // ACTIVE boss phase
    vb.timeRemainingMs = Math.max(0, vb.timeRemainingMs - fixedDtMs);
    if (vb.timeRemainingMs <= 0) {
      vb.phase = 'RETREATING';
      vb.phaseTimerMs = 650;
      vb.projectiles = [];
      this.state.hydroLoopCount = 0;
      this.audio.stopBossMusic();
      this.state.showBanner('APT DRONE FLED!', 'CONDUIT PIPS RESET', PALETTE.WHITE, PALETTE.RED, 1900);
      return;
    }

    // Gentle side-to-side glide in lower-middle open water (x: 106..216)
    const speedBoost = vb.hits >= 4 ? 1.25 : 1;
    const moveFactor = vb.telegraphMs > 0 ? 0.28 : 1;
    vb.x += vb.dir * vb.speed * speedBoost * moveFactor * dtSec;
    if (vb.x >= 216) {
      vb.x = 216;
      vb.dir = -1;
    } else if (vb.x <= 106) {
      vb.x = 106;
      vb.dir = 1;
    }

    // Water Pulse telegraph & firing
    if (vb.telegraphMs > 0) {
      vb.telegraphMs -= fixedDtMs;
      if (vb.telegraphMs <= 0) {
        vb.telegraphMs = 0;
        const dx = vb.telegraphTargetX - vb.x;
        const dy = vb.telegraphTargetY - vb.y;
        const len = Math.hypot(dx, dy) || 1;
        const projSpeed = vb.hits >= 4 ? 235 : 205;
        if (vb.projectiles.length < 3) {
          vb.projectiles.push({
            x: vb.x + (dx / len) * (vb.radius + 4),
            y: vb.y + (dy / len) * (vb.radius + 4),
            vx: (dx / len) * projSpeed,
            vy: (dy / len) * projSpeed,
            radius: 8.5,
            lifeMs: 2600,
            maxLifeMs: 2600,
            hitBall: false,
          });
        }
        this.audio.playTableBoss1Shot();
        this.state.spawnBubbles(vb.x, vb.y, 6);
        vb.attackCooldownMs = vb.hits >= 4 ? 2050 : 2750;
      }
    } else {
      vb.attackCooldownMs -= fixedDtMs;
      if (vb.attackCooldownMs <= 0 && !this.isBallInPlungerLane()) {
        vb.telegraphMs = 540;
        vb.telegraphTargetX = this.ball.position.x;
        vb.telegraphTargetY = this.ball.position.y;
      }
    }

    const ballInteractive =
      this.state.phase === 'PLAYING' &&
      !this.ballOnRamp &&
      !this.skyway.active &&
      !this.underwaterCave.ballInCave &&
      !this.holeTargetCove.ballInHole &&
      !this.rampGateGate.sideCatchActive &&
      !this.whirlpool.ballCaptured &&
      !this.catchMode.ballCaptured &&
      !this.frenzyTarget.ballCaptured &&
      !this.itemShop.cannonBallHeld;

    // Update Water Pulse projectiles & check repel collision with ball
    for (let i = vb.projectiles.length - 1; i >= 0; i--) {
      const p = vb.projectiles[i];
      p.lifeMs -= fixedDtMs;
      p.x += p.vx * dtSec;
      p.y += p.vy * dtSec;

      if (ballInteractive && !p.hitBall) {
        const dx = this.ball.position.x - p.x;
        const dy = this.ball.position.y - p.y;
        const dist = Math.hypot(dx, dy);
        if (dist <= BALL_CONFIG.radius + p.radius) {
          p.hitBall = true;
          // Push ball away from TableBoss1 with slight lateral bias so it doesn't unfairly snipe center drain
          const awayX = this.ball.position.x - vb.x;
          const awayY = this.ball.position.y - vb.y;
          const awayLen = Math.hypot(awayX, awayY) || 1;
          let pushNx = awayX / awayLen;
          const pushNy = awayY / awayLen;
          if (pushNy > 0.35 && Math.abs(pushNx) < 0.38) {
            pushNx = this.ball.position.x >= 161 ? 0.55 : -0.55;
          }
          const pushNorm = Math.hypot(pushNx, pushNy) || 1;
          const repelSpeed = 9.5;
          Matter.Body.setVelocity(this.ball, {
            x: (pushNx / pushNorm) * repelSpeed,
            y: (pushNy / pushNorm) * repelSpeed,
          });
          this.audio.playTableBoss1Repel();
          this.triggerHaptic(22);
          this.camera.triggerShake(2.0, 110);
          this.state.spawnBubbles(p.x, p.y, 12);
        }
      }

      if (p.hitBall || p.lifeMs <= 0 || p.x < 8 || p.x > 312 || p.y < 20 || p.y > 860) {
        vb.projectiles.splice(i, 1);
      }
    }

    // Check direct ball collision with TableBoss1
    if (ballInteractive) {
      const dx = this.ball.position.x - vb.x;
      const dy = this.ball.position.y - vb.y;
      const dist = Math.hypot(dx, dy);
      const minDist = BALL_CONFIG.radius + vb.radius;
      if (dist <= minDist) {
        const nx = dist > 0.001 ? dx / dist : 0;
        const ny = dist > 0.001 ? dy / dist : 1;
        // Separate ball outside TableBoss1 body
        Matter.Body.setPosition(this.ball, {
          x: vb.x + nx * (minDist + 1.5),
          y: vb.y + ny * (minDist + 1.5),
        });
        const curSpeed = Math.hypot(this.ball.velocity.x, this.ball.velocity.y);
        const kick = Math.max(8.5, Math.min(13.5, curSpeed * 0.88 + 4.4));
        Matter.Body.setVelocity(this.ball, { x: nx * kick, y: ny * kick });

        const now = this.simTimeMs;
        if (now - this.lastTableBoss1HitMs >= 220 && !this.state.isTilted) {
          this.lastTableBoss1HitMs = now;
          vb.hits += 1;
          vb.flashMs = 280;
          vb.recoilMs = 220;
          this.state.spawnBubbles(vb.x, vb.y, 14);
          this.triggerHaptic(28);
          this.camera.triggerShake(2.6, 130);

          if (vb.hits >= vb.maxHits) {
            vb.phase = 'DEFEATED';
            vb.phaseTimerMs = 1350;
            vb.projectiles = [];
            this.audio.stopBossMusic();
            this.audio.playTableBoss1Victory();
            if (vb.isVariant) {
              this.audio.playVariantSparkle(0.35);
            }
            this.state.spawnBubbles(vb.x, vb.y, 28);
            this.camera.triggerShake(4.2, 260);
            this.state.awardTableBoss1Defeat(vb.x, vb.y, vb.isVariant);
          } else {
            if (vb.hits >= 4) {
              this.audio.setBossMusicEnraged(true);
            }
            this.audio.playTableBoss1Hit();
            this.state.awardTableBoss1Hit(vb.x, vb.y, vb.hits, vb.maxHits);
          }
        }
      }
    }
  }

  debugLaunchSkyway(route?: 'flipper' | 'bumper'): void {
    if (this.state.phase === 'READY' || this.state.phase === 'GAME_OVER') {
      this.restartGame();
      this.state.phase = 'PLAYING';
      this.plungerGateOpen = false;
      this.plungerGateBody.collisionFilter.mask = COLLISION_CATEGORY.BALL;
    }
    this.exitRamp(false);
    this.resetSkyway();
    if (route === 'flipper') {
      this.leftFlipper.pressed = true;
    } else if (route === 'bumper') {
      this.leftFlipper.pressed = false;
    }
    Matter.Body.setPosition(this.ball, { x: this.skyway.entranceX, y: this.skyway.entranceY + 4 });
    Matter.Body.setVelocity(this.ball, { x: 2.5, y: -10 });
    this.tryEnterSkyway();
  }

  debugStartTableBoss1Boss(): void {
    if (this.state.phase === 'READY' || this.state.phase === 'GAME_OVER') {
      this.restartGame();
      this.state.phase = 'PLAYING';
      this.plungerGateOpen = false;
      this.plungerGateBody.collisionFilter.mask = COLLISION_CATEGORY.BALL;
      Matter.Body.setPosition(this.ball, { x: 140, y: 690 });
      Matter.Body.setVelocity(this.ball, { x: 0.8, y: -4 });
    }
    this.resetCatchMode();
    this.resetWhirlpool();
    this.state.hydroLoopCount = GAME_RULES.LOOP_COUNT_FOR_BOSS;
    this.startTableBoss1Boss();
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
      onRamp: this.ballOnRamp || this.skyway.active,
      inPlungerLane: this.isBallInPlungerLane(),
      tiltMeter: this.state.tiltMeter,
      isTilted: this.state.isTilted,
      phase: this.state.phase,
    };
  }
}
