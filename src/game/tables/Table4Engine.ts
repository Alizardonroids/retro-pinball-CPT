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
import {
  MOCK_MISSION_SCENARIOS,
  type PinballTargetKind,
} from '../../config/cptConfig';
import { PALETTE, syncDocumentTheme } from '../../config/palette';
import type { TableSlotId } from '../../config/tables';
import {
  MOCK_SELECTOR_NEXT_RECT,
  MOCK_SELECTOR_PREV_RECT,
} from '../../render/tables/Table4ScenarioSelectorRenderer';
import type { MissionFeatureAnchor } from '../../render/MissionBeaconRenderer';
import type { SavedRunPreview } from '../../ui/TitleScreenModal';
import {
  createBallRoll,
  stepBallRoll,
  type BallRollOrientation,
} from '../BallRoll';
import { getBossArenaConfig } from '../BossArenaConfig';
import { BossArenaEngine, type BossArenaResult } from '../BossArenaEngine';
import { selectLowestBallCameraTarget, type Camera, type CameraTarget } from '../Camera';
import { CATCH_PATROL_BOUNDS, initCatchPatrol, stepCatchPatrol } from '../CatchPatrol';
import { getUpgradableCandidates, isStage2Specimen } from '../UpgradeSystem';
import type { Table4SpecimenSpec } from '../Table4CompendiumData';
import { formatTimerClock } from '../../render/PixelFont';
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
import type { BallColorTheme, TelemetrySnapshot, TuningConfig, Vec2 } from '../types';

const DEG_TO_RAD = Math.PI / 180;
const GRASS_SAVE_KEY = 'retro-pinball-baseline:save:table4:v1';
const BALL_COLLISION_MASK =
  COLLISION_CATEGORY.WALL | COLLISION_CATEGORY.PLAYFIELD | COLLISION_CATEGORY.BALL;

export interface GrassFlipper {
  side: 'left' | 'right';
  body: Matter.Body;
  pivotX: number;
  pivotY: number;
  length: number;
  thickness: number;
  restAngle: number;
  activeAngle: number;
  currentAngle: number;
  prevAngle: number;
  angularVelocity: number;
  pressed: boolean;
  isVirtualOneWay?: boolean;
  phaseFlashMs?: number;
}

export interface GrassRampRide {
  ballId: number;
  type: 'skyway' | 'vineLR' | 'trellisRL';
  progress: number;
}

export interface GrassLeafStone {
  id: number;
  x: number;
  y: number;
  collected: boolean;
  flashMs: number;
}

export interface GrassBumper {
  id: number;
  x: number;
  y: number;
  radius: number;
  body: Matter.Body;
  flashMs: number;
}

export interface GrassDropTarget {
  id: number;
  x: number;
  y: number;
  body: Matter.Body;
  isDown: boolean;
  flashMs: number;
}

export interface GrassRolloverLane {
  index: number;
  label: string;
  x: number;
  y: number;
  angleRad: number;
  lit: boolean;
  flashMs: number;
  body: Matter.Body;
}

export interface GrassSlingshot {
  side: 'left' | 'right';
  vertices: readonly [Vec2, Vec2, Vec2];
  normal: Vec2;
  flashMs: number;
}

export interface GrassLaneDivider {
  a: Vec2;
  b: Vec2;
}

export interface GrassBallInstance {
  body: Matter.Body;
  roll: BallRollOrientation;
  rollPhase: number;
  rollAngle: number;
  prevX: number;
  prevY: number;
}

export interface GrassSporeBurst {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  lifeMs: number;
  maxLifeMs: number;
  color: string;
}

export interface GrassSkywayBoss {
  active: boolean;
  species: 't4_03' | 't4_24';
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
  bobPhase: number;
  radius: number;
}

export type GrassCatchPhase =
  | 'IDLE'
  | 'APPEARING'
  | 'ACTIVE'
  | 'WOBBLING'
  | 'CAUGHT'
  | 'FLEEING';

export interface GrassCatchEncounter {
  active: boolean;
  phase: GrassCatchPhase;
  phaseTimerMs: number;
  spec: Table4SpecimenSpec | null;
  isVariant: boolean;
  alreadyCaught: boolean;
  x: number;
  y: number;
  vx: number;
  patrolPhase: number;
  hits: number;
  maxHits: number;
  timeRemainingMs: number;
  durationMs: number;
  flashMs: number;
  recoilMs: number;
  wobbleCount: number;
  wobblesDone: number;
  wobbleAngle: number;
  willCatch: boolean;
  usedMartTier4Ball: boolean;
  catchBallTheme: BallColorTheme;
  isRetry: boolean;
  capturedBallId: number | null;
  radius: number;
}

interface GrassSavedRunState {
  version: 1;
  savedAt: number;
  score: number;
  ballNumber: number;
  ballsTotal: number;
  multiplier: number;
  ballColorIndex: number;
  ballColorMultiplier: number;
  spinnerCharge: number;
  skywayPipCount: number;
  hollowHits: number;
  martDoorHits: number;
  martUnlocked?: boolean;
  vineRampTrips: number;
  catchRampProgress?: number;
  topLit: boolean[];
  bottomLit: boolean[];
  dropDown: boolean[];
  skillShotLane: number;
  powerBoostActive?: boolean;
  creditBoostActive?: boolean;
  guaranteedCaptureActive?: boolean;
  ballSaverRemainingMs?: number;
  runConsumablePurchases?: Partial<Record<string, number>>;
  growthStage?: 0 | 1 | 2;
  growthHits?: number;
  leafStonesCollected?: boolean[];
  solarPrismCombos?: number;
  vineNodeUpgradeHits?: number;
  centerNodeHits?: number;
}

const PETAL_EVO_OPTION = { id: 'evoMode', label: 'UPG MODE!', color: '#E07A2E' } as const;

const PETAL_ROULETTE_OPTIONS = [
  { id: 'jackpot', label: '2X OVERCLOCK', color: '#E04E31' },
  { id: 'credits', label: '+350P', color: '#C98A1C' },
  { id: 'ballUpgrade', label: 'BALL UP', color: '#2F78C4' },
  { id: 'ballSaver', label: 'SAVER MAX', color: '#2AA3B5' },
  { id: 'hydroFull', label: 'CHARGE 100%', color: '#3BB06A' },
  { id: 'extraBall', label: '+1 BALL!', color: '#8F54D9' },
  { id: 'catchMode', label: 'CATCH', color: '#D6457A' },
  { id: 'itemShop', label: 'ARMORY', color: '#2455A6' },
  { id: 'abyssalBoss', label: 'BOSS', color: '#B5384B' },
] as const;

type GrassRouletteOption =
  | (typeof PETAL_ROULETTE_OPTIONS)[number]
  | typeof PETAL_EVO_OPTION;
type GrassRouletteBonusId = GrassRouletteOption['id'];

export class Table4Engine {
  readonly engine: Matter.Engine;
  readonly world: Matter.World;
  readonly state: GameState;
  readonly audio: RetroAudio;
  readonly camera: Camera;
  readonly bossArena: BossArenaEngine;

  tuning: TuningConfig = { ...DEFAULT_TUNING };

  ball!: Matter.Body;
  balls: GrassBallInstance[] = [];
  leftFlipper!: GrassFlipper;
  rightFlipper!: GrassFlipper;
  upperLeftFlipper!: GrassFlipper;
  upperRightFlipper!: GrassFlipper;

  bumpers: GrassBumper[] = [];
  dropTargets: GrassDropTarget[] = [];
  topLanes: GrassRolloverLane[] = [];
  bottomLanes: GrassRolloverLane[] = [];
  slingshots: GrassSlingshot[] = [];
  topLaneDividers: GrassLaneDivider[] = [];

  // Approved Table 4 landmark coordinates (v8.4.0 Twin S-Curve Railways layout)
  readonly greenhouseMartPos = { x: 74, y: 256, radius: 17.5 };
  readonly canopyHollowPos = { x: 270, y: 212, radius: 10.5 };
  readonly vineBridgeEntryPos = { x: 118, y: 556, radius: 14 };
  readonly vineRampEntryPos = { x: 118, y: 556, radius: 14 }; // compat alias
  readonly trellisEntryPos = { x: 204, y: 556, radius: 14 };
  readonly solarPrismPos = { x: 161, y: 356, radius: 16 };
  readonly centerNodeWallConfig = {
    cx: 161,
    cy: 356,
    radius: 52,
    thickness: 12,
    halfSpanDeg: 48,
    segments: 8,
  } as const;
  readonly rootTunnelEntryPos = { x: 72, y: 556, radius: 12.5 };
  readonly rootTunnelExitPos = { x: 248, y: 174, radius: 14 };
  readonly growthPedestalPos = { x: 304, y: 386, radius: 11.5 };
  readonly spinnerPos = { x: 34, y: 348, width: 40 };
  readonly vineKickerPos = { x: 14, y: 576, radius: 9 };
  readonly centerPinPos = { x: 161, y: 822 };

  // Ramp, Bridge, Tunnel & Skyway C1-continuous curves
  readonly vineBridgeLRPoints: Vec2[] = [];
  readonly sunbeamTrellisRLPoints: Vec2[] = [];
  readonly rootTunnelPoints: Vec2[] = [];
  readonly vineRampPoints: Vec2[] = []; // compat alias (mirrors vineBridgeLRPoints)
  readonly skywayPoints: Vec2[] = [];

  // Runtime state
  plungerPullRatio = 0;
  plungerVisualPull = 0;
  private plungerSpringVelocity = 0;
  private plungerIsDragging = false;
  readonly plungerCenterX = 334;
  readonly plungerRestingY = 780;
  readonly plungerMaxPullPx = 42;
  private plungerTipBody!: Matter.Body;
  plungerGateOpen = true;
  plungerGateAnim = 0;
  plungerRecoil = 0;
  centerPinFlashMs = 0;
  private ballSaverAutoLaunchMs = 0;
  private plungerGateBody!: Matter.Body;
  private centerPinBody: Matter.Body | null = null;
  private cameraFocusBallId: number | null = null;

  // Player-triggered X-Ramp mid-air chute rescue (compatible with InputManager.rescueBoost)
  rescueBoost = {
    armed: false,
    projectileActive: false,
    projX: 334,
    projY: 790,
    projVy: -24,
    flashMs: 0,
    interceptBurstMs: 0,
    burstX: 334,
    burstY: 420,
    hasLaunchedThisBall: false,
    peakReached: false,
    minYSeen: 770,
  };

  // Guided Sunbeam Launch into L-E-A-F skill shot
  sunbeamLaunch = {
    active: false,
    stage: 'entry' as 'entry' | 'bloom' | 'exit',
    timerMs: 0,
    targetLane: 0,
    startX: 280,
    startY: 50,
    ballScale: 1,
    activeBallIndex: 0,
  };
  skillShotLane = 0;
  skillShotActive = true;

  // Ramp & Skyway ride animations (multiball-safe array + legacy mirror)
  activeRampRides: GrassRampRide[] = [];
  rampRide = {
    active: false,
    type: 'vine' as 'vine' | 'skyway',
    progress: 0,
    ballIndex: 0,
  };
  vineBridgeFlashMs = 0;
  trellisFlashMs = 0;
  centerNodeWallFlashMs = { left: 0, right: 0 };
  solarPrism = {
    primedLane: 'none' as 'none' | 'vineLR' | 'trellisRL',
    windowMs: 0,
    bloomFlashMs: 0,
    combosCompleted: 0,
  };
  rootTunnel = {
    active: false,
    ballId: null as number | null,
    progress: 0,
    orbX: 72,
    orbY: 556,
    entryFlashMs: 0,
    exitFlashMs: 0,
  };
  growthPedestal = {
    stage: 0 as 0 | 1 | 2, // 0=Pedestal1(3), 1=Pedestal2(3), 2=3x Leaf Stones -> Pedestal3 Boss
    hits: 0,
    hitsPerStage: 3,
    flashMs: 0,
    upgradeFlashMs: 0,
    leafStones: [
      { id: 0, x: 76, y: 186, collected: false, flashMs: 0 },
      { id: 1, x: 242, y: 434, collected: false, flashMs: 0 },
      { id: 2, x: 161, y: 626, collected: false, flashMs: 0 },
    ] as GrassLeafStone[],
  };

  // Feature progression
  hollowHits = 0; // 0..5; 3 = 2-Ball Vine Multiball, 5 = Table4Boss's Canopy Hollow Boss Arena
  hollowFlashMs = 0;
  vineNodeUpgradeHits = 0; // 0..1; 2 hits = Ball Upgrade (persists across drains in a run)
  centerNodeHits = 0; // 0..2; 3 hits = 8s 2X Solar Bloom Frenzy

  // Center Petal Vortex Bonus Roulette (triggered by completing bottom A-P-E-X lanes)
  petalRoulette = {
    x: 161,
    y: 466,
    phase: 'IDLE' as 'IDLE' | 'ACTIVE' | 'SUCKING' | 'ROULETTE' | 'REVEAL' | 'SPITTING',
    timerMs: 0,
    spinPhase: 0,
    ballCaptured: false,
    capturedBallId: null as number | null,
    ballDepth: 0,
    suckStartRadius: 24,
    suckStartAngle: 0,
    wheelAngle: -Math.PI / 2,
    wheelVel: 0,
    currentIndex: 0,
    selectedIndex: 0,
    brakeUsed: false,
    rewardAwarded: false,
    flashMs: 0,
  };
  private petalRouletteDeferred = false;
  private rouletteCatchModeQueued = false;
  private rouletteItemShopQueued = false;
  private rouletteBossArenaQueued = false;
  private rouletteEvoModeQueued = false;
  private activePetalRouletteOptions: readonly GrassRouletteOption[] = PETAL_ROULETTE_OPTIONS;
  readonly petalRouletteOptions = PETAL_ROULETTE_OPTIONS;
  martUnlocked = false;
  martDoorHits = 0; // 0..3; 3 = open Range Armory
  martPostExitCooldownMs = 0;
  private mockScenarioLocked = false;
  mockSelectorSwitchFlashMs = 0;
  mockSelectorLeftHeld = false;
  mockSelectorRightHeld = false;
  martFlashMs = 0;
  vineRampTrips = 0;
  catchRampProgress = 0;
  catchPostCooldownMs = 0;
  vineRampFlashMs = 0;
  spinnerAngle = 0;
  spinnerAngVel = 0;
  spinnerFirstPassUsed = false;
  vineKickerFlashMs = 0;

  // Outlane DropA -> DropB kickbacks
  leftKickbackFlashMs = 0;
  rightKickbackFlashMs = 0;
  kickbackUpgradeFlashMs = 0;

  // Visual pollen/spore bursts
  sporeBursts: GrassSporeBurst[] = [];

  // Final Skyway Boss (Pedestal3 / 18% Rare RelicA)
  skywayBoss: GrassSkywayBoss = {
    active: false,
    species: 't4_03',
    isVariant: false,
    x: 170,
    y: 396,
    vx: 62,
    hp: 8,
    maxHp: 8,
    timeRemainingMs: 40_000,
    durationMs: 40_000,
    flashMs: 0,
    recoilMs: 0,
    bobPhase: 0,
    radius: 25,
  };
  private skywayBossHitCooldownMs = 0;
  private skywayBossDeferredByCatch = false;

  // Wild Grass Capture Mode (every 3rd Pedestal1 X-Ramp-Ramp trip)
  catchEncounter: GrassCatchEncounter = {
    active: false,
    phase: 'IDLE',
    phaseTimerMs: 0,
    spec: null,
    isVariant: false,
    alreadyCaught: false,
    x: 139,
    y: 470,
    vx: 58,
    patrolPhase: 0,
    hits: 0,
    maxHits: 3,
    timeRemainingMs: 30_000,
    durationMs: 30_000,
    flashMs: 0,
    recoilMs: 0,
    wobbleCount: 3,
    wobblesDone: 0,
    wobbleAngle: 0,
    willCatch: false,
    usedMartTier4Ball: false,
    catchBallTheme: BALL_COLOR_THEMES[0],
    isRetry: false,
    capturedBallId: null,
    radius: 22,
  };
  private catchHitCooldownMs = 0;

  // Rollover exit tracking & debounces
  private activeTopLaneContacts = new Set<number>();
  private activeBottomLaneContacts = new Set<number>();
  private topLaneDebounceMs = [0, 0, 0, 0];
  private bottomLaneDebounceMs = [0, 0, 0, 0];
  private bumperCooldownMs = [0, 0, 0];
  private slingshotCooldownMs = { left: 0, right: 0 };
  private lastAnySlingHitMs = -Infinity;
  private consecutiveSlingHits = 0;
  private lastKickbackHitMs = -Infinity;
  private hollowCooldownMs = 0;
  private nudgeCooldownMs = 0;
  private martCooldownMs = 0;
  private martRoofSpringCooldownMs = 0;
  private rampCooldownByBallId = new Map<number, number>();
  private rootTunnelCooldownByBallId = new Map<number, number>();
  private growthPedestalCooldownMs = 0;
  private kickbackCooldownMs = { left: 0, right: 0 };
  private vineKickerCooldownMs = 0;
  private centerNodeCooldownMs = 0;
  private centerNodeWallCooldownMs = { left: 0, right: 0 };
  private lastFlipperStrikeMs = new Map<string, number>();
  private lastFlipperBodyStrikeMs = new Map<string, number>();
  private lastCenterPinHitMs = new Map<number, number>();
  private dropBankResetTimerMs = 0;

  // Callbacks
  private onOpenItemShop?: () => void;

  // Telemetry & timers
  elapsedMs = 0;
  private lastStepSpeed = 0;

  constructor(state: GameState, audio: RetroAudio, camera: Camera) {
    this.state = state;
    this.audio = audio;
    this.camera = camera;

    this.engine = Matter.Engine.create({
      gravity: { x: 0, y: DEFAULT_TUNING.gravityY, scale: 0.001 },
      positionIterations: PHYSICS_DEFAULTS.positionIterations,
      velocityIterations: PHYSICS_DEFAULTS.velocityIterations,
    });
    this.world = this.engine.world;

    this.bossArena = new BossArenaEngine({
      onWarp: () => {
        this.audio.playTableBossCue('warp', 'table4');
        if (this.bossArena.phase === 'ENTERING') {
          this.audio.startBossMusic('cave', false);
        }
      },
      onBossHit: (_dmg, crit, x, y) => {
        this.state.addScore(SCORE_VALUES.CAVE_BOSS_HIT, true, x, y, '#8CE673');
        this.state.shopStore.addCredits(CREDIT_REWARDS.CAVE_BOSS_HIT);
        this.audio.playTableBossCue(crit ? 'crit' : 'hit', 'table4');
      },
      onGuardBlock: () => this.audio.playTableBossCue('guardBlock', 'table4'),
      onPillarShatter: () => this.audio.playTableBossCue('pillarShatter', 'table4'),
      onWhirlpoolSpawn: () => this.audio.playTableBossCue('hazardSpawn', 'table4'),
      onPowerSlamTelegraph: () => this.audio.playTableBossCue('telegraph', 'table4'),
      onPowerSlamSlam: () => this.audio.playTableBossCue('slam', 'table4'),
      onFlipperSwing: () => this.audio.playFlipperUp(),
      onFlipperRelease: () => this.audio.playFlipperDown(),
      onCenterPinHit: () => this.audio.playSlingshot(),
      onEnraged: () => {
        this.audio.setBossMusicEnraged(true);
        this.audio.playTableBossCue('enraged', 'table4');
      },
      onDrainPenalty: () => this.audio.playBallLost(false),
      onVictory: (res) => {
        this.state.recordBossVictory('table4');
        this.state.addScore(res.config.victoryScore, false, 180, 260, '#8CE673');
        this.state.shopStore.addCredits(res.config.victoryMoney);
        this.audio.stopBossMusic();
        this.audio.playTableBossCue('victory', 'table4');
      },
      onTimeout: (res) => {
        if (!res.resetByDrains && res.damageDealt > 0) {
          this.state.addScore(
            res.damageDealt * res.config.timeoutPerHpScore,
            false,
            180,
            260,
            PALETTE.MUTED,
          );
          this.state.shopStore.addCredits(res.damageDealt * res.config.timeoutPerHpMoney);
        }
        this.audio.stopBossMusic();
      },
      onExitComplete: (res) => this.handleBossArenaExit(res),
      onShake: (intensity, durationMs) => this.camera.triggerShake(intensity, durationMs),
      onHaptic: (ms) => this.triggerHaptic(ms),
      onNudge: () => this.audio.playNudge(),
    });

    this.buildCurves();
    this.buildCabinet();
    this.buildFlippers();
    this.buildPlayfieldFeatures();
    this.registerCollisions();
    this.spawnBallInPlunger();
  }

  setOnOpenItemShop(cb: () => void): void {
    this.onOpenItemShop = cb;
  }

  setOnCloseItemShop(_cb: () => void): void {
    // Handled via ejectFromItemShop
  }

  isBossArenaActive(): boolean {
    return this.bossArena.isActive();
  }

  private sampleCubicBezier(p0: Vec2, p1: Vec2, p2: Vec2, p3: Vec2, steps: number): Vec2[] {
    const pts: Vec2[] = [];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const mt = 1 - t;
      pts.push({
        x:
          mt * mt * mt * p0.x +
          3 * mt * mt * t * p1.x +
          3 * mt * t * t * p2.x +
          t * t * t * p3.x,
        y:
          mt * mt * mt * p0.y +
          3 * mt * mt * t * p1.y +
          3 * mt * t * t * p2.y +
          t * t * t * p3.y,
      });
    }
    return pts;
  }

  private buildCurves(): void {
    // Pedestal3 Outer-Arch Canopy Skyway: -18° -> -85° dropping gently over L-E-A-F crown (~(193, 30))
    const cx = 180;
    const cy = 180;
    const steps = 16;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const angle = (-18 - t * 67) * DEG_TO_RAD;
      const rx = 148 + t * 2;
      const ry = 151;
      this.skywayPoints.push({
        x: cx + Math.cos(angle) * rx,
        y: cy + Math.sin(angle) * ry,
      });
    }

    // Left S-Curve Elevated Botanical Railway (bottom entry -> outer belly -> curled upper exit)
    const lrSeg1 = this.sampleCubicBezier(
      { x: 118, y: 556 },
      { x: 102, y: 510 },
      { x: 46, y: 472 },
      { x: 48, y: 420 },
      16,
    );
    const lrSeg2 = this.sampleCubicBezier(
      { x: 48, y: 420 },
      { x: 50, y: 368 },
      { x: 78, y: 356 },
      { x: 78, y: 316 },
      16,
    );
    const lrPts = [...lrSeg1, ...lrSeg2.slice(1)];
    this.vineBridgeLRPoints.push(...lrPts);
    this.vineRampPoints.push(...lrPts);

    // Right S-Curve Elevated Botanical Railway (exact horizontal mirror across playfield center x=161)
    this.sunbeamTrellisRLPoints.push(
      ...lrPts.map((p) => ({ x: 322 - p.x, y: p.y })),
    );

    // Subterranean Root Tunnel (below Upper-Left Flipper, under Sun Compass & EMBLEM 04): (72,556) -> (132,488) -> (196,330) -> (248,174)
    this.rootTunnelPoints.push(
      ...this.sampleCubicBezier(
        { x: 72, y: 556 },
        { x: 132, y: 488 },
        { x: 196, y: 330 },
        { x: 248, y: 174 },
        24,
      ),
    );
  }

  private wallSegment(a: Vec2, b: Vec2, thickness = 14, label = 'wall', restitution = 0.4): Matter.Body {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy);
    const angle = Math.atan2(dy, dx);
    return Matter.Bodies.rectangle((a.x + b.x) / 2, (a.y + b.y) / 2, len, thickness, {
      isStatic: true,
      angle,
      label,
      restitution,
      friction: 0.002,
      frictionStatic: 0.002,
      collisionFilter: { category: COLLISION_CATEGORY.WALL },
    });
  }

  private buildCabinet(): void {
    const bodies: Matter.Body[] = [];

    // Outer Left & Right Cabinet Walls
    bodies.push(
      Matter.Bodies.rectangle(2, 530, 20, 720, {
        isStatic: true,
        label: 'wall-left',
        restitution: 0.35,
        friction: 0.002,
        frictionStatic: 0.002,
        collisionFilter: { category: COLLISION_CATEGORY.WALL },
      }),
      Matter.Bodies.rectangle(358, 530, 20, 720, {
        isStatic: true,
        label: 'wall-right',
        restitution: 0.35,
        friction: 0.002,
        frictionStatic: 0.002,
        collisionFilter: { category: COLLISION_CATEGORY.WALL },
      }),
    );

    // Upper Conservatory Dome Arch (36 frictionless segments offset outward so inner surface sits flush at x=12 / x=348)
    const cx = 180;
    const cy = 180;
    const rx = 168;
    const ry = 166;
    const segs = 36;
    const segThickness = 22;
    for (let i = 0; i < segs; i++) {
      const a0 = Math.PI + (i / segs) * Math.PI;
      const a1 = Math.PI + ((i + 1) / segs) * Math.PI;
      const p0 = { x: cx + Math.cos(a0) * rx, y: cy + Math.sin(a0) * ry };
      const p1 = { x: cx + Math.cos(a1) * rx, y: cy + Math.sin(a1) * ry };
      const dx = p1.x - p0.x;
      const dy = p1.y - p0.y;
      const len = Math.hypot(dx, dy);
      const angle = Math.atan2(dy, dx);
      const nx = dy / len;
      const ny = -dx / len;
      const midX = (p0.x + p1.x) * 0.5 + nx * (segThickness * 0.5);
      const midY = (p0.y + p1.y) * 0.5 + ny * (segThickness * 0.5);
      bodies.push(
        Matter.Bodies.rectangle(midX, midY, len + 0.4, segThickness, {
          isStatic: true,
          angle,
          label: 'wall-dome',
          restitution: 0.0,
          friction: 0,
          frictionStatic: 0,
          collisionFilter: { category: COLLISION_CATEGORY.WALL },
        }),
      );
    }

    // Plunger Chute Divider, Rounded Top Cap & Floor
    bodies.push(
      Matter.Bodies.rectangle(315, 534, 10, 680, {
        isStatic: true,
        label: 'wall-plunger-divider',
        restitution: 0.35,
        friction: 0.002,
        frictionStatic: 0.002,
        collisionFilter: { category: COLLISION_CATEGORY.WALL },
      }),
      Matter.Bodies.circle(315, 194, 5, {
        isStatic: true,
        label: 'wall-plunger-divider-cap',
        restitution: 0.4,
        friction: 0.002,
        collisionFilter: { category: COLLISION_CATEGORY.WALL },
      }),
      Matter.Bodies.rectangle(334, 864, 38, 22, {
        isStatic: true,
        label: 'plunger-floor',
        restitution: 0.15,
        friction: 0.05,
        collisionFilter: { category: COLLISION_CATEGORY.WALL },
      }),
    );

    // One-Way Leaf Shooter Gate (hinged at divider top -> sealed flush into outer dome arch)
    {
      const p1 = { x: 315, y: 194 };
      const p2 = { x: 348, y: 146 };
      const dx = p2.x - p1.x;
      const dy = p2.y - p1.y;
      const len = Math.hypot(dx, dy);
      this.plungerGateBody = Matter.Bodies.rectangle(
        (p1.x + p2.x) * 0.5,
        (p1.y + p2.y) * 0.5,
        len + 4,
        8,
        {
          isStatic: true,
          angle: Math.atan2(dy, dx),
          label: 'plunger-gate',
          restitution: 0.35,
          friction: 0,
          collisionFilter: {
            category: COLLISION_CATEGORY.PLAYFIELD,
            mask: 0,
          },
        },
      );
      bodies.push(this.plungerGateBody);
    }

    // Inlane / Outlane Dividers (28px wide O/K inlanes)
    bodies.push(
      Matter.Bodies.rectangle(40, 692, 6, 126, {
        isStatic: true,
        label: 'inlane-left-div',
        restitution: 0.35,
        friction: 0.002,
        frictionStatic: 0.002,
        collisionFilter: { category: COLLISION_CATEGORY.PLAYFIELD },
      }),
      Matter.Bodies.rectangle(282, 692, 6, 126, {
        isStatic: true,
        label: 'inlane-right-div',
        restitution: 0.35,
        friction: 0.002,
        frictionStatic: 0.002,
        collisionFilter: { category: COLLISION_CATEGORY.PLAYFIELD },
      }),
    );

    // Plunger Tip (moves dynamically with pullback & parks during launch)
    this.plungerTipBody = Matter.Bodies.rectangle(
      this.plungerCenterX,
      this.plungerRestingY + 6,
      26,
      12,
      {
        isStatic: true,
        label: 'plunger-tip',
        restitution: 0.15,
        friction: 0.05,
        collisionFilter: { category: COLLISION_CATEGORY.WALL },
      },
    );
    bodies.push(this.plungerTipBody);

    // Inlane Guides & Apron (no solid upper-flipper-feed rail; twin virtual one-way flippers pass rising balls cleanly)
    bodies.push(
      this.wallSegment({ x: 40, y: 754 }, { x: FLIPPER_CONFIG.leftPivotX, y: FLIPPER_CONFIG.pivotY }, 8, 'inlane-guide-left', 0.25),
      this.wallSegment({ x: 282, y: 754 }, { x: FLIPPER_CONFIG.rightPivotX, y: FLIPPER_CONFIG.pivotY }, 8, 'inlane-guide-right', 0.25),
      this.wallSegment({ x: 12, y: 794 }, { x: 118, y: 856 }, 12, 'apron-left', 0.2),
      this.wallSegment({ x: 310, y: 794 }, { x: 204, y: 856 }, 12, 'apron-right', 0.2),
    );

    Matter.Composite.add(this.world, bodies);
    this.syncHardwareMods();
  }

  private buildFlippers(): void {
    const createFlipper = (
      side: 'left' | 'right',
      pivotX: number,
      pivotY: number,
      length: number,
      thickness: number,
      restAngleDeg: number,
      activeAngleDeg: number,
      label: string,
      isVirtualOneWay = false,
    ): GrassFlipper => {
      const restAngle = side === 'left' ? restAngleDeg * DEG_TO_RAD : Math.PI - restAngleDeg * DEG_TO_RAD;
      const activeAngle =
        side === 'left' ? activeAngleDeg * DEG_TO_RAD : Math.PI - activeAngleDeg * DEG_TO_RAD;
      const bodyOffset = length * 0.5 - thickness * 0.5;
      const cx = pivotX + Math.cos(restAngle) * bodyOffset;
      const cy = pivotY + Math.sin(restAngle) * bodyOffset;
      const body = Matter.Bodies.rectangle(cx, cy, length, thickness, {
        isStatic: true,
        angle: restAngle,
        label,
        chamfer: { radius: thickness * 0.48 },
        restitution: FLIPPER_CONFIG.restitution,
        friction: 0.04,
        density: FLIPPER_CONFIG.density,
        collisionFilter: {
          category: COLLISION_CATEGORY.PLAYFIELD,
          mask: isVirtualOneWay ? 0 : COLLISION_CATEGORY.BALL,
        },
      });
      Matter.Composite.add(this.world, body);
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
        isVirtualOneWay,
        phaseFlashMs: 0,
      };
    };

    this.leftFlipper = createFlipper(
      'left',
      FLIPPER_CONFIG.leftPivotX,
      FLIPPER_CONFIG.pivotY,
      FLIPPER_CONFIG.length,
      FLIPPER_CONFIG.thickness,
      FLIPPER_CONFIG.restAngleDeg,
      FLIPPER_CONFIG.activeAngleDeg,
      'flipper-left',
    );
    this.rightFlipper = createFlipper(
      'right',
      FLIPPER_CONFIG.rightPivotX,
      FLIPPER_CONFIG.pivotY,
      FLIPPER_CONFIG.length,
      FLIPPER_CONFIG.thickness,
      FLIPPER_CONFIG.restAngleDeg,
      FLIPPER_CONFIG.activeAngleDeg,
      'flipper-right',
    );
    // Twin Staggered Pass-Through Upper Flippers (rising balls phase cleanly through)
    this.upperLeftFlipper = createFlipper(
      'left',
      20,
      492,
      46,
      11,
      FLIPPER_CONFIG.restAngleDeg,
      FLIPPER_CONFIG.activeAngleDeg,
      'flipper-upper-left',
      true,
    );
    this.upperRightFlipper = createFlipper(
      'right',
      302,
      544,
      46,
      11,
      FLIPPER_CONFIG.restAngleDeg,
      FLIPPER_CONFIG.activeAngleDeg,
      'flipper-upper-right',
      true,
    );
  }

  private buildPlayfieldFeatures(): void {
    const bodies: Matter.Body[] = [];

    // 1. Top L-E-A-F Rollover Crown
    const cx = 180;
    const cy = 180;
    const rOuter = 128;
    const rInner = 104;
    const labels = ['M', 'O', 'C', 'K'];
    const startDeg = 232;
    const endDeg = 296;
    const stepDeg = (endDeg - startDeg) / 4;

    for (let i = 0; i <= 4; i++) {
      const ang = (startDeg + i * stepDeg) * DEG_TO_RAD;
      const a = { x: cx + Math.cos(ang) * rOuter, y: cy + Math.sin(ang) * rOuter };
      const b = { x: cx + Math.cos(ang) * rInner, y: cy + Math.sin(ang) * rInner };
      this.topLaneDividers.push({ a, b });
      bodies.push(this.wallSegment(a, b, 5, `leaf-div-${i}`, 0.45));
    }

    for (let i = 0; i < 4; i++) {
      const midDeg = startDeg + (i + 0.5) * stepDeg;
      const ang = midDeg * DEG_TO_RAD;
      const rMid = (rOuter + rInner) * 0.5;
      const x = cx + Math.cos(ang) * rMid;
      const y = cy + Math.sin(ang) * rMid;
      const sensor = Matter.Bodies.circle(x, y, 10, {
        isStatic: true,
        isSensor: true,
        label: `top-lane-${i}`,
        collisionFilter: { category: COLLISION_CATEGORY.PLAYFIELD },
      });
      bodies.push(sensor);
      this.topLanes.push({
        index: i,
        label: labels[i],
        x,
        y,
        angleRad: ang + Math.PI / 2,
        lit: false,
        flashMs: 0,
        body: sensor,
      });
    }

    // 2. Three BloomCap Spore Bumpers (+25% r=20, widened wedge-free triangle: 25.1px gap)
    const bumperCoords = [
      { x: 120, y: 196, r: 20 },
      { x: 208, y: 196, r: 20 },
      { x: 164, y: 244, r: 20 },
    ];
    bumperCoords.forEach((b, id) => {
      const body = Matter.Bodies.circle(b.x, b.y, b.r, {
        isStatic: true,
        label: `bumper-${id}`,
        restitution: 1.05,
        friction: 0.001,
        collisionFilter: { category: COLLISION_CATEGORY.PLAYFIELD },
      });
      bodies.push(body);
      this.bumpers.push({ id, x: b.x, y: b.y, radius: b.r, body, flashMs: 0 });
    });

    // 3. Greenhouse Mart (Upper-Left, 3-hit glass conservatory door lock)
    bodies.push(
      Matter.Bodies.circle(
        this.greenhouseMartPos.x,
        this.greenhouseMartPos.y,
        this.greenhouseMartPos.radius,
        {
          isStatic: true,
          label: 'greenhouse-mart-door',
          restitution: 0.72,
          friction: 0.002,
          collisionFilter: { category: COLLISION_CATEGORY.PLAYFIELD },
        },
      ),
    );

    // 3b. Center CenterNode Solar Pop Bumper (161, 356, r=14; elevated ramps & Root Tunnel have mask=0)
    bodies.push(
      Matter.Bodies.circle(
        this.solarPrismPos.x,
        this.solarPrismPos.y,
        14,
        {
          isStatic: true,
          label: 'centerNode-bumper',
          restitution: 1.0,
          friction: 0.001,
          collisionFilter: { category: COLLISION_CATEGORY.PLAYFIELD },
        },
      ),
    );

    // 3c. CenterNode Protective Curved Stone-and-Brass Walls (passive deflectors blocking side hits)
    {
      const { cx: wcx, cy: wcy, radius, thickness, halfSpanDeg, segments } = this.centerNodeWallConfig;
      const sides: Array<{ side: 'left' | 'right'; centerDeg: number }> = [
        { side: 'left', centerDeg: 180 },
        { side: 'right', centerDeg: 0 },
      ];
      for (const { side, centerDeg } of sides) {
        const startRad = (centerDeg - halfSpanDeg) * DEG_TO_RAD;
        const endRad = (centerDeg + halfSpanDeg) * DEG_TO_RAD;
        const label = `centerNode-wall-${side}`;
        for (let i = 0; i < segments; i++) {
          const a0 = startRad + (i / segments) * (endRad - startRad);
          const a1 = startRad + ((i + 1) / segments) * (endRad - startRad);
          const p0 = { x: wcx + Math.cos(a0) * radius, y: wcy + Math.sin(a0) * radius };
          const p1 = { x: wcx + Math.cos(a1) * radius, y: wcy + Math.sin(a1) * radius };
          const dx = p1.x - p0.x;
          const dy = p1.y - p0.y;
          const segLen = Math.hypot(dx, dy);
          bodies.push(
            Matter.Bodies.rectangle(
              (p0.x + p1.x) * 0.5,
              (p0.y + p1.y) * 0.5,
              segLen + 1.0,
              thickness,
              {
                isStatic: true,
                angle: Math.atan2(dy, dx),
                label,
                restitution: 0.48,
                friction: 0.002,
                frictionStatic: 0.002,
                collisionFilter: { category: COLLISION_CATEGORY.PLAYFIELD },
              },
            ),
          );
        }
        // Circular endcaps for smooth deflection at open top/bottom vertical lane mouths
        for (const endRadPt of [startRad, endRad]) {
          bodies.push(
            Matter.Bodies.circle(
              wcx + Math.cos(endRadPt) * radius,
              wcy + Math.sin(endRadPt) * radius,
              thickness * 0.5,
              {
                isStatic: true,
                label,
                restitution: 0.48,
                friction: 0.002,
                frictionStatic: 0.002,
                collisionFilter: { category: COLLISION_CATEGORY.PLAYFIELD },
              },
            ),
          );
        }
      }
    }

    // 4. Table4Boss Canopy Hollow Scoop (Upper-Right Skill-Shot Alcove, tighter 10.5px sensor)
    bodies.push(
      Matter.Bodies.circle(
        this.canopyHollowPos.x,
        this.canopyHollowPos.y,
        this.canopyHollowPos.radius,
        {
          isStatic: true,
          isSensor: true,
          label: 'canopy-hollow-scoop',
          collisionFilter: { category: COLLISION_CATEGORY.PLAYFIELD },
        },
      ),
    );

    // 5a. Left->Right Vine Bridge Entry Sensor
    bodies.push(
      Matter.Bodies.circle(
        this.vineBridgeEntryPos.x,
        this.vineBridgeEntryPos.y,
        this.vineBridgeEntryPos.radius,
        {
          isStatic: true,
          isSensor: true,
          label: 'vine-bridge-entry',
          collisionFilter: { category: COLLISION_CATEGORY.PLAYFIELD },
        },
      ),
    );

    // 5b. Right->Left Sunbeam Trellis Entry Sensor
    bodies.push(
      Matter.Bodies.circle(
        this.trellisEntryPos.x,
        this.trellisEntryPos.y,
        this.trellisEntryPos.radius,
        {
          isStatic: true,
          isSensor: true,
          label: 'trellis-entry',
          collisionFilter: { category: COLLISION_CATEGORY.PLAYFIELD },
        },
      ),
    );

    // 5c. Subterranean Root Tunnel Entry Sensor
    bodies.push(
      Matter.Bodies.circle(
        this.rootTunnelEntryPos.x,
        this.rootTunnelEntryPos.y,
        this.rootTunnelEntryPos.radius,
        {
          isStatic: true,
          isSensor: true,
          label: 'root-tunnel-entry',
          collisionFilter: { category: COLLISION_CATEGORY.PLAYFIELD },
        },
      ),
    );

    // 5d. Growth Pedestal (solid bouncy 3-stage upgrade collider)
    bodies.push(
      Matter.Bodies.circle(
        this.growthPedestalPos.x,
        this.growthPedestalPos.y,
        this.growthPedestalPos.radius,
        {
          isStatic: true,
          label: 'growth-pedestal',
          restitution: 0.78,
          friction: 0.002,
          collisionFilter: { category: COLLISION_CATEGORY.PLAYFIELD },
        },
      ),
    );

    // 6. Pedestal3 Outer-Arch Canopy Skyway Entry Sensor
    bodies.push(
      Matter.Bodies.circle(292, 160, 14, {
        isStatic: true,
        isSensor: true,
        label: 'skyway-entry',
        collisionFilter: { category: COLLISION_CATEGORY.PLAYFIELD },
      }),
    );

    // 7. 3× PondActor Drop Bank + Rounded Stone-Cove Pond Backing (strictly inside x <= 310)
    const bankX = 270;
    const bankYs = [264, 292, 320];
    bodies.push(
      Matter.Bodies.rectangle(296, 292, 28, 72, {
        isStatic: true,
        label: 'pondActor-pond-backing',
        restitution: 0.55,
        friction: 0.002,
        frictionStatic: 0.002,
        collisionFilter: { category: COLLISION_CATEGORY.PLAYFIELD },
      }),
      Matter.Bodies.circle(296, 258, 14, {
        isStatic: true,
        label: 'pondActor-pond-rim-top',
        restitution: 0.55,
        friction: 0.002,
        collisionFilter: { category: COLLISION_CATEGORY.PLAYFIELD },
      }),
      Matter.Bodies.circle(296, 326, 14, {
        isStatic: true,
        label: 'pondActor-pond-rim-bot',
        restitution: 0.55,
        friction: 0.002,
        collisionFilter: { category: COLLISION_CATEGORY.PLAYFIELD },
      }),
    );
    bankYs.forEach((y, id) => {
      const body = Matter.Bodies.rectangle(bankX, y, 10, 22, {
        isStatic: true,
        label: `drop-target-${id}`,
        restitution: 0.7,
        friction: 0.002,
        frictionStatic: 0.002,
        collisionFilter: { category: COLLISION_CATEGORY.PLAYFIELD },
      });
      bodies.push(body);
      this.dropTargets.push({ id, x: bankX, y, body, isDown: false, flashMs: 0 });
    });

    // 8. Left Pollen Spinner Sensor (~1.4x widened Razor-Leaf vane)
    bodies.push(
      Matter.Bodies.rectangle(this.spinnerPos.x, this.spinnerPos.y, this.spinnerPos.width, 16, {
        isStatic: true,
        isSensor: true,
        label: 'pollen-spinner',
        collisionFilter: { category: COLLISION_CATEGORY.PLAYFIELD },
      }),
    );

    // 9. Flush Left-Wall VineNode Vine Kicker (14, 576, r=9)
    bodies.push(
      Matter.Bodies.circle(this.vineKickerPos.x, this.vineKickerPos.y, this.vineKickerPos.radius, {
        isStatic: true,
        label: 'vine-kicker',
        restitution: 0.95,
        friction: 0.002,
        collisionFilter: { category: COLLISION_CATEGORY.PLAYFIELD },
      }),
    );

    // 10. Compact Anti-Ping-Pong Vine Slingshots (Table1 & Table3 clearance)
    const leftSlingVerts: readonly [Vec2, Vec2, Vec2] = [
      { x: 72, y: 646 },
      { x: 72, y: 712 },
      { x: 102, y: 728 },
    ];
    const rightSlingVerts: readonly [Vec2, Vec2, Vec2] = [
      { x: 250, y: 646 },
      { x: 250, y: 712 },
      { x: 220, y: 728 },
    ];

    const addSlingshot = (
      side: 'left' | 'right',
      verts: readonly [Vec2, Vec2, Vec2],
      normal: Vec2,
    ): void => {
      for (const v of verts) {
        bodies.push(
          Matter.Bodies.circle(v.x, v.y, 4, {
            isStatic: true,
            label: `sling-post-${side}`,
            restitution: 0.35,
            friction: 0.002,
            frictionStatic: 0.002,
            collisionFilter: { category: COLLISION_CATEGORY.PLAYFIELD },
          }),
        );
      }
      bodies.push(
        this.wallSegment(verts[0], verts[1], 7, `sling-wall-${side}`, 0.4),
        this.wallSegment(verts[1], verts[2], 7, `sling-wall-${side}`, 0.4),
      );
      const topInset = {
        x: verts[0].x + (verts[2].x - verts[0].x) * 0.22,
        y: verts[0].y + (verts[2].y - verts[0].y) * 0.22,
      };
      bodies.push(
        this.wallSegment(verts[0], topInset, 6, `sling-top-passive-${side}`, 0.35),
        this.wallSegment(topInset, verts[2], 7, `sling-kicker-${side}`, 0.75),
      );
      this.slingshots.push({ side, vertices: verts, normal, flashMs: 0 });
    };

    addSlingshot('left', leftSlingVerts, { x: 0.38, y: -0.925 });
    addSlingshot('right', rightSlingVerts, { x: -0.38, y: -0.925 });

    // S-Y-N-C Bottom Rollover Lanes
    const bottomSpec = [
      { label: 'S', x: 26, y: 690 },
      { label: 'Y', x: 54, y: 690 },
      { label: 'N', x: 268, y: 690 },
      { label: 'C', x: 296, y: 690 },
    ];
    bottomSpec.forEach((b, index) => {
      const sensor = Matter.Bodies.rectangle(b.x, b.y, 18, 28, {
        isStatic: true,
        isSensor: true,
        label: `bottom-lane-${index}`,
        collisionFilter: { category: COLLISION_CATEGORY.PLAYFIELD },
      });
      bodies.push(sensor);
      this.bottomLanes.push({
        index,
        label: b.label,
        x: b.x,
        y: b.y,
        angleRad: 0,
        lit: false,
        flashMs: 0,
        body: sensor,
      });
    });

    // 12. Outlane DropA -> DropB Kickback Sensors
    bodies.push(
      Matter.Bodies.rectangle(26, 766, 22, 16, {
        isStatic: true,
        isSensor: true,
        label: 'kickback-left',
        collisionFilter: { category: COLLISION_CATEGORY.PLAYFIELD },
      }),
      Matter.Bodies.rectangle(296, 766, 22, 16, {
        isStatic: true,
        isSensor: true,
        label: 'kickback-right',
        collisionFilter: { category: COLLISION_CATEGORY.PLAYFIELD },
      }),
    );

    Matter.Composite.add(this.world, bodies);
  }

  syncHardwareMods(): void {
    const pinSpec = this.state.getEffectiveCenterPinSpec();
    if (this.centerPinBody) {
      Matter.Composite.remove(this.world, this.centerPinBody);
      this.centerPinBody = null;
    }
    this.centerPinBody = Matter.Bodies.circle(
      this.centerPinPos.x,
      this.centerPinPos.y,
      pinSpec.radius,
      {
        isStatic: true,
        label: 'center-pin',
        restitution: pinSpec.restitution,
        friction: 0.002,
        collisionFilter: { category: COLLISION_CATEGORY.PLAYFIELD },
      },
    );
    Matter.Composite.add(this.world, this.centerPinBody);
  }

  private createBallBody(x: number, y: number): Matter.Body {
    return Matter.Bodies.circle(x, y, BALL_CONFIG.radius, {
      label: 'ball',
      restitution: BALL_CONFIG.restitution,
      friction: BALL_CONFIG.friction,
      frictionStatic: 0.001,
      frictionAir: BALL_CONFIG.frictionAir,
      density: BALL_CONFIG.density,
      slop: 0.01,
      collisionFilter: {
        category: COLLISION_CATEGORY.BALL,
        mask: BALL_COLLISION_MASK,
      },
    });
  }

  spawnBallInPlunger(): void {
    for (const inst of this.balls) {
      Matter.Composite.remove(this.world, inst.body);
    }
    this.balls = [];
    const body = this.createBallBody(
      this.plungerCenterX,
      this.plungerRestingY - BALL_CONFIG.radius - 1,
    );
    Matter.Composite.add(this.world, body);
    this.ball = body;
    this.cameraFocusBallId = body.id;
    this.balls.push({
      body,
      roll: createBallRoll(),
      rollPhase: 0,
      rollAngle: 0,
      prevX: body.position.x,
      prevY: body.position.y,
    });

    this.plungerPullRatio = 0;
    this.plungerVisualPull = 0;
    this.plungerSpringVelocity = 0;
    this.plungerIsDragging = false;
    this.syncPlungerTipBody();
    this.ballSaverAutoLaunchMs = 0;
    this.plungerGateOpen = true;
    this.plungerGateBody.collisionFilter.mask = 0;
    this.spinnerFirstPassUsed = false;
    this.rescueBoost.armed = false;
    this.rescueBoost.projectileActive = false;
    this.rescueBoost.hasLaunchedThisBall = false;
    this.rescueBoost.peakReached = false;
    this.rescueBoost.minYSeen = 770;
    this.sunbeamLaunch.active = false;
    this.activeRampRides = [];
    this.rampCooldownByBallId.clear();
    this.rootTunnelCooldownByBallId.clear();
    this.lastFlipperStrikeMs.clear();
    this.lastFlipperBodyStrikeMs.clear();
    this.syncRampRideMirror();
    this.rootTunnel.active = false;
    this.rootTunnel.ballId = null;
    this.rootTunnel.progress = 0;
    this.skillShotLane = Math.floor(Math.random() * 4);
    this.skillShotActive = true;
    this.state.phase = 'READY';
    this.state.ballSaverRemainingMs = this.state.getEffectiveBallSaverDurationMs();
    if (this.state.easyMode) {
      this.state.spinnerCharge = 100;
    }
  }

  restartGame(): void {
    if (this.bossArena.isActive()) {
      this.bossArena.abort();
    }
    this.state.resetGame();
    this.hollowHits = 0;
    this.vineNodeUpgradeHits = 0;
    this.centerNodeHits = 0;
    this.centerNodeCooldownMs = 0;
    this.centerNodeWallFlashMs = { left: 0, right: 0 };
    this.centerNodeWallCooldownMs = { left: 0, right: 0 };
    this.martUnlocked = false;
    this.martDoorHits = 0;
    this.martPostExitCooldownMs = 0;
    this.martRoofSpringCooldownMs = 0;
    this.state.itemShopOpen = false;
    this.vineRampTrips = 0;
    this.catchRampProgress = 0;
    this.catchPostCooldownMs = 0;
    this.vineBridgeFlashMs = 0;
    this.trellisFlashMs = 0;
    this.solarPrism = {
      primedLane: 'none',
      windowMs: 0,
      bloomFlashMs: 0,
      combosCompleted: 0,
    };
    this.rootTunnel = {
      active: false,
      ballId: null,
      progress: 0,
      orbX: this.rootTunnelEntryPos.x,
      orbY: this.rootTunnelEntryPos.y,
      entryFlashMs: 0,
      exitFlashMs: 0,
    };
    this.growthPedestal = {
      stage: 0,
      hits: 0,
      hitsPerStage: 3,
      flashMs: 0,
      upgradeFlashMs: 0,
      leafStones: [
        { id: 0, x: 76, y: 186, collected: false, flashMs: 0 },
        { id: 1, x: 242, y: 434, collected: false, flashMs: 0 },
        { id: 2, x: 161, y: 626, collected: false, flashMs: 0 },
      ],
    };
    this.lastAnySlingHitMs = -Infinity;
    this.consecutiveSlingHits = 0;
    this.lastKickbackHitMs = -Infinity;
    this.centerPinFlashMs = 0;
    this.lastCenterPinHitMs.clear();
    this.lastFlipperStrikeMs.clear();
    this.lastFlipperBodyStrikeMs.clear();
    this.rootTunnelCooldownByBallId.clear();
    this.cameraFocusBallId = null;
    this.skywayBoss.active = false;
    this.skywayBossDeferredByCatch = false;
    this.petalRouletteDeferred = false;
    this.resetPetalRoulette();
    this.resetCatchEncounter();
    this.topLanes.forEach((l) => {
      l.lit = false;
      l.flashMs = 0;
    });
    this.bottomLanes.forEach((l) => {
      l.lit = false;
      l.flashMs = 0;
    });
    this.resetDropBank(false);
    this.mockScenarioLocked = false;
    this.mockSelectorSwitchFlashMs = 0;
    this.mockSelectorLeftHeld = false;
    this.mockSelectorRightHeld = false;
    syncDocumentTheme('table4', this.state.getActiveOtSiteId(), this.state.getActiveMockScenarioId());
    this.syncHardwareMods();
    this.clearSavedRunState();
    this.spawnBallInPlunger();
    this.state.showBanner(
      'MOCK MISSION',
      'SELECT SIM OR LAUNCH TO DEPLOY!',
      PALETTE.WHITE,
      '#48C26A',
      2200,
    );
  }

  isScenarioSelectorOpen(): boolean {
    return (
      !this.mockScenarioLocked &&
      this.state.activeTableId === 'table4' &&
      this.state.phase === 'READY' &&
      this.state.ballNumber === 1 &&
      !this.bossArena.isActive() &&
      this.isBallInPlungerLane()
    );
  }

  cycleMockScenario(dir: -1 | 1): void {
    if (!this.isScenarioSelectorOpen()) return;
    const len = MOCK_MISSION_SCENARIOS.length;
    const currentIdx = Math.max(
      0,
      MOCK_MISSION_SCENARIOS.findIndex((s) => s.id === this.state.getActiveMockScenarioId()),
    );
    const nextScenario = MOCK_MISSION_SCENARIOS[(currentIdx + dir + len) % len];
    this.state.setMockScenarioId(nextScenario.id);
    syncDocumentTheme('table4', this.state.getActiveOtSiteId(), nextScenario.id);
    this.mockSelectorSwitchFlashMs = 160;
    this.audio.playMenuTick?.();
    this.triggerHaptic(12);
  }

  handleScenarioSelectorTap(canvasX: number, canvasY: number): boolean {
    if (!this.isScenarioSelectorOpen()) return false;
    const pad = 6;
    const hit = (r: { readonly x: number; readonly y: number; readonly w: number; readonly h: number }) =>
      canvasX >= r.x - pad &&
      canvasX <= r.x + r.w + pad &&
      canvasY >= r.y - pad &&
      canvasY <= r.y + r.h + pad;
    if (hit(MOCK_SELECTOR_PREV_RECT)) {
      this.cycleMockScenario(-1);
      return true;
    }
    if (hit(MOCK_SELECTOR_NEXT_RECT)) {
      this.cycleMockScenario(1);
      return true;
    }
    return false;
  }

  private isBallRidingOrTunneling(ballId: number): boolean {
    if (this.rootTunnel.active && this.rootTunnel.ballId === ballId) return true;
    return this.activeRampRides.some((r) => r.ballId === ballId);
  }

  private syncRampRideMirror(): void {
    const first = this.activeRampRides[0];
    if (!first) {
      this.rampRide.active = false;
      this.rampRide.progress = 0;
      this.rampRide.ballIndex = 0;
      return;
    }
    const idx = this.balls.findIndex((b) => b.body.id === first.ballId);
    this.rampRide.active = true;
    this.rampRide.type = first.type === 'skyway' ? 'skyway' : 'vine';
    this.rampRide.progress = first.progress;
    this.rampRide.ballIndex = Math.max(0, idx);
  }

  isBallInPlungerLane(): boolean {
    if (
      this.bossArena.isActive() ||
      this.sunbeamLaunch.active ||
      this.isBallRidingOrTunneling(this.ball.id)
    ) {
      return false;
    }
    return this.ball.position.x > 316 && this.ball.position.y > 190;
  }

  private isBallHeldForCamera(body: Matter.Body): boolean {
    if (this.petalRoulette.capturedBallId === body.id) return true;
    if (this.catchEncounter.capturedBallId === body.id) return true;
    if (
      this.sunbeamLaunch.active &&
      this.balls[this.sunbeamLaunch.activeBallIndex]?.body.id === body.id
    ) {
      return true;
    }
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

  private syncPlungerTipBody(): void {
    const effectivePull = Math.max(0, Math.min(1, this.plungerVisualPull));
    const tipCenterY = this.plungerRestingY + 6 + effectivePull * this.plungerMaxPullPx;
    Matter.Body.setPosition(this.plungerTipBody, {
      x: this.plungerCenterX,
      y: tipCenterY,
    });

    if (
      this.plungerIsDragging &&
      this.isBallInPlungerLane() &&
      this.ball.position.y > this.plungerRestingY - 30
    ) {
      const ballSeatY = tipCenterY - 6 - BALL_CONFIG.radius - 0.5;
      Matter.Body.setPosition(this.ball, {
        x: this.plungerCenterX,
        y: ballSeatY,
      });
      Matter.Body.setVelocity(this.ball, { x: 0, y: 0 });
    }
  }

  setPlungerPull(ratio: number, dragging = false): void {
    if (this.ballSaverAutoLaunchMs > 0) return;
    if (this.rescueBoost.projectileActive) return;
    if (dragging && this.rescueBoost.armed && this.isBallInPlungerLane()) {
      this.fireRescueBoost();
      return;
    }
    this.plungerPullRatio = Math.max(0, Math.min(1, ratio));
    this.plungerIsDragging = dragging;
    if (dragging) {
      this.plungerSpringVelocity = 0;
    }
    this.syncPlungerTipBody();
  }

  releasePlunger(): void {
    if (this.ballSaverAutoLaunchMs > 0) return;
    const power = Math.max(this.plungerPullRatio, Math.max(0, this.plungerVisualPull));
    this.plungerPullRatio = 0;
    this.plungerIsDragging = false;
    this.plungerSpringVelocity = -(11.5 + power * 15.0);

    if (!this.isBallInPlungerLane() || power <= 0.04) {
      Matter.Body.setPosition(this.plungerTipBody, {
        x: this.plungerCenterX,
        y: this.plungerRestingY + 6,
      });
      return;
    }
    const launchY = Math.min(
      this.ball.position.y,
      this.plungerRestingY - BALL_CONFIG.radius - 1.5,
    );
    Matter.Body.setPosition(this.ball, {
      x: this.plungerCenterX,
      y: launchY,
    });
    Matter.Body.setPosition(this.plungerTipBody, {
      x: this.plungerCenterX,
      y: this.plungerRestingY + 6 + this.plungerMaxPullPx + 10,
    });

    const impulse = 10.2 + power * 12.6;
    Matter.Body.setVelocity(this.ball, { x: 0, y: -impulse });
    this.plungerRecoil = power;
    this.rescueBoost.hasLaunchedThisBall = true;
    this.rescueBoost.peakReached = false;
    this.rescueBoost.minYSeen = this.ball.position.y;
    this.rescueBoost.armed = false;
    if (this.state.phase === 'READY') {
      this.mockScenarioLocked = true;
      this.mockSelectorLeftHeld = false;
      this.mockSelectorRightHeld = false;
      this.state.phase = 'PLAYING';
    }
    this.audio.playPlungerLaunch(power);
  }

  fireRescueBoost(): boolean {
    if (this.ballSaverAutoLaunchMs > 0) return false;
    if (!this.rescueBoost.armed || this.rescueBoost.projectileActive) return false;
    this.rescueBoost.armed = false;
    this.rescueBoost.projectileActive = true;
    this.rescueBoost.projX = this.plungerCenterX;
    this.rescueBoost.projY = this.plungerRestingY - 12;
    this.rescueBoost.projVy = -26;
    this.rescueBoost.flashMs = 300;
    this.audio.playPlungerLaunch(0.95);
    return true;
  }

  setFlipperPressed(side: 'left' | 'right', pressed: boolean): void {
    if (this.bossArena.isActive()) {
      if (side === 'left') this.bossArena.setLeftFlipper(pressed);
      else this.bossArena.setRightFlipper(pressed);
      return;
    }
    if (this.isScenarioSelectorOpen()) {
      if (side === 'left') {
        const wasHeld = this.mockSelectorLeftHeld;
        this.mockSelectorLeftHeld = pressed;
        if (pressed && !wasHeld) this.cycleMockScenario(-1);
      } else {
        const wasHeld = this.mockSelectorRightHeld;
        this.mockSelectorRightHeld = pressed;
        if (pressed && !wasHeld) this.cycleMockScenario(1);
      }
      return;
    }
    const eff = this.state.isTilted ? false : pressed;
    if (side === 'left') {
      const wasPressed = this.leftFlipper.pressed;
      if (eff && !wasPressed) {
        if (this.petalRoulette.phase === 'ROULETTE') {
          this.brakePetalRoulette();
        }
        this.rotateLaneLights(-1);
        this.audio.playFlipperUp();
        this.triggerHaptic(15);
      } else if (!eff && wasPressed) {
        this.audio.playFlipperDown();
      }
      this.leftFlipper.pressed = eff;
      this.upperLeftFlipper.pressed = eff;
    } else {
      const wasPressed = this.rightFlipper.pressed;
      if (eff && !wasPressed) {
        if (this.petalRoulette.phase === 'ROULETTE') {
          this.brakePetalRoulette();
        }
        this.rotateLaneLights(1);
        this.audio.playFlipperUp();
        this.triggerHaptic(15);
      } else if (!eff && wasPressed) {
        this.audio.playFlipperDown();
      }
      this.rightFlipper.pressed = eff;
      this.upperRightFlipper.pressed = eff;
    }
  }

  releaseAllFlippers(): void {
    this.leftFlipper.pressed = false;
    this.rightFlipper.pressed = false;
    this.upperLeftFlipper.pressed = false;
    this.upperRightFlipper.pressed = false;
    this.bossArena.setLeftFlipper(false);
    this.bossArena.setRightFlipper(false);
    this.mockSelectorLeftHeld = false;
    this.mockSelectorRightHeld = false;
  }

  private rotateLaneLights(dir: -1 | 1): void {
    const rotate = (lanes: GrassRolloverLane[]): void => {
      const vals = lanes.map((l) => l.lit);
      for (let i = 0; i < lanes.length; i++) {
        lanes[i].lit = vals[(i - dir + lanes.length) % lanes.length];
      }
    };
    rotate(this.topLanes);
    rotate(this.bottomLanes);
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
      this.releaseAllFlippers();
      this.audio.playTilt();
      this.camera.triggerShake(NUDGE_CONFIG.tiltShakeIntensity, NUDGE_CONFIG.tiltShakeDurationMs);
      this.triggerHaptic(NUDGE_CONFIG.tiltHapticMs);
      return;
    }
    for (const inst of this.balls) {
      if (inst.body.position.x > 316 && inst.body.position.y > 190) continue;
      if (this.isBallRidingOrTunneling(inst.body.id)) continue;
      if (this.sunbeamLaunch.active && this.balls[this.sunbeamLaunch.activeBallIndex]?.body === inst.body) continue;
      Matter.Body.setVelocity(inst.body, {
        x: inst.body.velocity.x + nx * NUDGE_CONFIG.impulseX,
        y: inst.body.velocity.y + ny * NUDGE_CONFIG.impulseY + NUDGE_CONFIG.upwardBias,
      });
    }
    this.state.nudgeFlashMs = NUDGE_CONFIG.flashMs;
    this.audio.playNudge();
    this.camera.triggerShake(NUDGE_CONFIG.shakeIntensity, NUDGE_CONFIG.shakeDurationMs);
    this.triggerHaptic(NUDGE_CONFIG.hapticMs);
  }

  setGravityY(g: number): void {
    this.engine.gravity.y = g;
    this.tuning.gravityY = g;
  }

  isFrontFacingMartHit(pos: Vec2): boolean {
    const dx = pos.x - this.greenhouseMartPos.x;
    const dy = pos.y - this.greenhouseMartPos.y;
    const dist = Math.hypot(dx, dy) || 1;
    // Front storefront faces down-right toward center playfield & flippers
    return (dx / dist) * 0.42 + (dy / dist) * 0.91 >= 0.45;
  }

  getActivePetalRouletteOptions(): readonly GrassRouletteOption[] {
    return this.activePetalRouletteOptions;
  }

  ejectFromItemShop(): void {
    this.martUnlocked = false;
    this.martDoorHits = 0;
    this.martPostExitCooldownMs = GAME_RULES.SHOP_POST_EXIT_COOLDOWN_MS;
    this.martCooldownMs = 1000;
    this.state.itemShopOpen = false;
    this.state.phase = 'PLAYING';
    Matter.Body.setPosition(this.ball, {
      x: this.greenhouseMartPos.x + 16,
      y: this.greenhouseMartPos.y + 18,
    });
    Matter.Body.setVelocity(this.ball, { x: 5.2, y: 6.4 });
    this.martFlashMs = 450;
    this.spawnSporeBurst(this.greenhouseMartPos.x, this.greenhouseMartPos.y, '#8CE673', 10);
    this.state.showBanner('RANGE ARMORY EXIT', 'SIM PACK RESTOCKED!', PALETTE.WHITE, '#48C26A', 1400);
  }

  private registerCollisions(): void {
    Matter.Events.on(this.engine, 'collisionStart', (event) => {
      for (const pair of event.pairs) {
        const isA = pair.bodyA.label === 'ball';
        const isB = pair.bodyB.label === 'ball';
        if (!isA && !isB) continue;
        const ballBody = isA ? pair.bodyA : pair.bodyB;
        const other = isA ? pair.bodyB : pair.bodyA;
        this.handleBallCollision(ballBody, other);
      }
    });

    Matter.Events.on(this.engine, 'collisionEnd', (event) => {
      for (const pair of event.pairs) {
        const other =
          pair.bodyA.label === 'ball'
            ? pair.bodyB
            : pair.bodyB.label === 'ball'
              ? pair.bodyA
              : null;
        if (!other) continue;
        if (other.label.startsWith('top-lane-')) {
          this.activeTopLaneContacts.delete(Number(other.label.slice(9)));
        } else if (other.label.startsWith('bottom-lane-')) {
          this.activeBottomLaneContacts.delete(Number(other.label.slice(12)));
        }
      }
    });
  }

  private handleBallCollision(ballBody: Matter.Body, other: Matter.Body): void {
    const label = other.label;

    if (label === 'center-pin') {
      const prev = this.lastCenterPinHitMs.get(ballBody.id) ?? -Infinity;
      if (this.elapsedMs - prev < 65) return;
      this.lastCenterPinHitMs.set(ballBody.id, this.elapsedMs);
      this.centerPinFlashMs = 200;
      const dx = ballBody.position.x - this.centerPinPos.x;
      const dy = ballBody.position.y - this.centerPinPos.y;
      const dist = Math.hypot(dx, dy) || 1;
      const nx = dx / dist;
      const ny = dy / dist;
      if (ny < -0.15 && !this.state.isTilted) {
        const spd = Math.hypot(ballBody.velocity.x, ballBody.velocity.y);
        const kickBonus = this.state.shopStore.getCenterPinKickBonus();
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
      return;
    }

    if (label.startsWith('bumper-')) {
      const id = Number(label.slice(7));
      if (this.bumperCooldownMs[id] > 0) return;
      this.bumperCooldownMs[id] = 90;
      const b = this.bumpers[id];
      b.flashMs = 220;
      const dx = ballBody.position.x - b.x;
      const dy = ballBody.position.y - b.y;
      const dist = Math.hypot(dx, dy) || 1;
      const kick = 10.6;
      Matter.Body.setVelocity(ballBody, { x: (dx / dist) * kick, y: (dy / dist) * kick });
      const xAtk = this.state.powerBoostActive ? 2 : 1;
      this.state.addScore(SCORE_VALUES.POP_BUMPER * xAtk, true, b.x, b.y - 12, '#F2C94C');
      this.state.shopStore.addCredits(CREDIT_REWARDS.POP_BUMPER);
      this.skillShotActive = false;
      this.audio.playPopBumper();
      this.triggerHaptic(15);
      this.spawnSporeBurst(b.x, b.y, '#F2C94C', 7);
      this.state.reportMissionEvent('bumpers', b.x, b.y);
      return;
    }

    if (label.startsWith('top-lane-')) {
      const idx = Number(label.slice(9));
      if (this.activeTopLaneContacts.has(idx) || this.topLaneDebounceMs[idx] > 0) return;
      this.activeTopLaneContacts.add(idx);
      this.topLaneDebounceMs[idx] = 45;
      const lane = this.topLanes[idx];
      lane.lit = true;
      lane.flashMs = 350;
      if (this.skillShotActive && idx === this.skillShotLane) {
        this.skillShotActive = false;
        this.state.addScore(SCORE_VALUES.SKILL_SHOT, true, lane.x, lane.y, '#F2C94C');
        this.state.shopStore.addCredits(CREDIT_REWARDS.SKILL_SHOT);
        this.spawnSporeBurst(lane.x, lane.y, '#8CE673', 9);
        this.state.showBanner(
          'RANGE SKILL SHOT!',
          `+${SCORE_VALUES.SKILL_SHOT.toLocaleString()} PTS · +${CREDIT_REWARDS.SKILL_SHOT}P`,
          PALETTE.WHITE,
          '#F2C94C',
          2000,
        );
      } else {
        this.skillShotActive = false;
        this.state.addScore(SCORE_VALUES.TOP_LANE, true, lane.x, lane.y, '#8CE673');
      }
      this.audio.playTopLaneLit(idx);
      this.triggerHaptic(12);
      if (this.topLanes.every((l) => l.lit)) {
        this.topLanes.forEach((l) => (l.lit = false));
        this.state.awardTopLanesComplete(180, 120);
        this.state.reportMissionEvent('rollovers', 180, 120);
        this.audio.playTopLanesComplete();
        this.triggerHaptic(20);
      }
      return;
    }

    if (label.startsWith('bottom-lane-')) {
      const idx = Number(label.slice(12));
      if (
        this.state.isTilted ||
        this.petalRoulette.phase !== 'IDLE' ||
        this.petalRouletteDeferred
      ) {
        return;
      }
      if (this.activeBottomLaneContacts.has(idx) || this.bottomLaneDebounceMs[idx] > 0) return;
      this.activeBottomLaneContacts.add(idx);
      this.bottomLaneDebounceMs[idx] = 45;
      const lane = this.bottomLanes[idx];
      lane.lit = true;
      lane.flashMs = 350;
      this.state.addScore(SCORE_VALUES.APEX_LANE, true, lane.x, lane.y, '#8CE673');
      this.audio.playTopLaneLit(idx);
      this.triggerHaptic(12);
      if (this.bottomLanes.every((l) => l.lit)) {
        this.audio.playTopLanesComplete();
        this.triggerHaptic(20);
        if (
          this.petalRoulette.phase !== 'IDLE' ||
          this.catchEncounter.active ||
          this.skywayBoss.active ||
          this.state.upgradeModeActive ||
          this.bossArena.isActive()
        ) {
          this.petalRouletteDeferred = true;
          this.state.showBanner('ROULETTE QUEUED!', 'FINISH CURRENT MODE', PALETTE.WHITE, '#8CE673', 1600);
        } else {
          this.activatePetalRoulette();
        }
      }
      return;
    }

    if (label === 'sling-kicker-left' || label === 'sling-kicker-right') {
      const side = label === 'sling-kicker-left' ? 'left' : 'right';
      if (this.slingshotCooldownMs[side] > 0 || this.state.isTilted) return;
      const sling = this.slingshots.find((s) => s.side === side)!;

      // Exact v7.39.1 active inner diagonal face check (passive top 22% tip & underside edge)
      // Note: in Table4Engine both left & right verts are ordered [top, botOuter, botInner]
      const topVert = sling.vertices[0];
      const botInnerVert = sling.vertices[2];
      const passiveTopCutoffY = topVert.y + (botInnerVert.y - topVert.y) * 0.22;
      const bx = ballBody.position.x;
      const by = ballBody.position.y;
      const hypDx = Math.abs(botInnerVert.x - topVert.x);
      const hypDy = botInnerVert.y - topVert.y;
      const onOutwardHypotenuse =
        side === 'left'
          ? bx > topVert.x + 2 && (bx - topVert.x) * hypDy - (by - topVert.y) * hypDx > 0
          : bx < topVert.x - 2 && (topVert.x - bx) * hypDy - (by - topVert.y) * hypDx > 0;
      const onActiveSide = onOutwardHypotenuse && by >= passiveTopCutoffY && by <= botInnerVert.y - 2;
      if (!onActiveSide) return;

      this.slingshotCooldownMs[side] = 95;
      const now = this.elapsedMs;

      // Track rapid back-and-forth slingshot chains: break out cleanly on hit #2 (zero 3-bounce ping-pong)
      if (now - this.lastAnySlingHitMs < 1100) {
        this.consecutiveSlingHits += 1;
      } else {
        this.consecutiveSlingHits = 1;
      }
      this.lastAnySlingHitMs = now;

      // Crisp solenoid kick with steep upward arc verified in Matter.js to clear the opposite outlane mouth
      const inVel = ballBody.velocity;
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
        const breakX =
          sling.normal.x * (2.2 + Math.random() * 1.4) + (Math.random() - 0.5) * 0.5;
        const breakY = -(11.6 + Math.random() * 1.6);
        Matter.Body.setVelocity(ballBody, { x: breakX, y: breakY });
      } else {
        // Subtle ±4.0° angular jitter clamped steeply upward (rotY <= -0.89); center-field rescue pop for 2.0s after kickback saves
        const inPostKickbackGrace = now - this.lastKickbackHitMs < 2000;
        const kick = inPostKickbackGrace ? Math.min(13.8, kickBase * 1.06) : kickBase;
        const angleJitter = (Math.random() - 0.5) * 0.14;
        const cosA = Math.cos(angleJitter);
        const sinA = Math.sin(angleJitter);
        let rotX = sling.normal.x * cosA - sling.normal.y * sinA;
        let rotY = sling.normal.x * sinA + sling.normal.y * cosA;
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
        Matter.Body.setVelocity(ballBody, {
          x: jNx * kick,
          y: jNy * kick + upwardCarryY,
        });
      }

      sling.flashMs = chainHitLevel >= 2 ? 200 : 145;
      this.audio.playSlingshot();
      this.triggerHaptic(chainHitLevel >= 2 ? 20 : 15);
      this.camera.triggerShake(chainHitLevel >= 2 ? 1.8 : 1.4, 85);

      const cx = (topVert.x + botInnerVert.x) * 0.5;
      const cy = (topVert.y + botInnerVert.y) * 0.5;
      this.spawnSporeBurst(
        cx + sling.normal.x * 4,
        cy + sling.normal.y * 4,
        '#8CE673',
        chainHitLevel >= 2 ? 10 : 6,
      );
      this.state.addScore(
        SCORE_VALUES.SLINGSHOT,
        true,
        cx,
        cy - 10,
        '#8CE673',
      );
      return;
    }

    if (label === 'centerNode-wall-left' || label === 'centerNode-wall-right') {
      const side = label.endsWith('left') ? 'left' : 'right';
      if (!this.isBallRidingOrTunneling(ballBody.id) && this.centerNodeWallCooldownMs[side] <= 0) {
        this.centerNodeWallCooldownMs[side] = 90;
        this.centerNodeWallFlashMs[side] = 180;
        this.audio.playShellSnap(false);
        this.triggerHaptic(8);
      }
      return;
    }

    if (label === 'centerNode-bumper') {
      if (
        this.centerNodeCooldownMs > 0 ||
        this.state.isTilted ||
        this.isBallRidingOrTunneling(ballBody.id)
      ) {
        return;
      }
      this.centerNodeCooldownMs = 110;
      this.solarPrism.bloomFlashMs = Math.max(this.solarPrism.bloomFlashMs, 420);

      // Drain-safe outward pop kick
      const sdx = ballBody.position.x - this.solarPrismPos.x;
      const sdy = ballBody.position.y - this.solarPrismPos.y;
      const sDist = Math.hypot(sdx, sdy) || 1;
      let nx = sdx / sDist;
      let ny = sdy / sDist;
      if (ny > 0.65 && Math.abs(nx) < 0.35) {
        nx = (nx >= 0 ? 1 : -1) * 0.48;
        const nLen = Math.hypot(nx, ny) || 1;
        nx /= nLen;
        ny /= nLen;
      }
      const kick = 9.6;
      Matter.Body.setVelocity(ballBody, { x: nx * kick, y: ny * kick });

      const xAtk = this.state.powerBoostActive ? 2 : 1;
      this.state.addScore(250 * xAtk, true, this.solarPrismPos.x, this.solarPrismPos.y - 16, '#FFE066');
      this.state.shopStore.addCredits(15);
      this.addPollenCharge(12);
      this.spawnSporeBurst(this.solarPrismPos.x, this.solarPrismPos.y, '#FFE066', 8);
      this.audio.playPopBumper();
      this.triggerHaptic(16);
      this.camera.triggerShake(1.3, 80);

      this.centerNodeHits += 1;
      if (this.centerNodeHits >= 3) {
        this.centerNodeHits = 0;
        this.solarPrism.bloomFlashMs = 700;
        this.state.frenzyRemainingMs = Math.max(this.state.frenzyRemainingMs, 8_000);
        this.state.addScore(1500 * xAtk, true, this.solarPrismPos.x, this.solarPrismPos.y - 26, '#FFE066');
        this.state.shopStore.addCredits(40);
        this.spawnSporeBurst(this.solarPrismPos.x, this.solarPrismPos.y, '#FFE066', 14);
        this.audio.playBankClear();
        this.triggerHaptic(22);
        this.camera.triggerShake(1.8, 110);
        this.state.showBanner(
          'CORE OVERDRIVE!',
          '8S 2X SIM FRENZY!',
          PALETTE.WHITE,
          '#F2C94C',
          2000,
        );
      }
      return;
    }

    if (label === 'vine-kicker') {
      if (this.vineKickerCooldownMs > 0) return;
      this.vineKickerCooldownMs = 140;
      this.vineKickerFlashMs = 240;
      Matter.Body.setVelocity(ballBody, { x: 6.2, y: -9.4 });
      this.state.addScore(300, true, this.vineKickerPos.x, this.vineKickerPos.y - 12, '#8CE673');
      this.addPollenCharge(10);
      this.spawnSporeBurst(this.vineKickerPos.x, this.vineKickerPos.y, '#48C26A', 6);
      this.audio.playPopBumper();
      this.triggerHaptic(16);
      if (!this.state.isTilted) {
        this.vineNodeUpgradeHits += 1;
        if (this.vineNodeUpgradeHits >= 2) {
          this.vineNodeUpgradeHits = 0;
          this.state.awardTopLanesComplete(this.vineKickerPos.x + 22, this.vineKickerPos.y - 14);
          this.audio.playTopLanesComplete();
          this.spawnSporeBurst(this.vineKickerPos.x + 8, this.vineKickerPos.y, '#F2C94C', 10);
          this.triggerHaptic(22);
        } else {
          this.state.popups.push({
            x: this.vineKickerPos.x + 22,
            y: this.vineKickerPos.y - 22,
            text: 'UPGRADE 1/2',
            color: '#F2C94C',
            lifeMs: 850,
            maxLifeMs: 850,
          });
        }
      }
      return;
    }

    if (label === 'pollen-spinner') {
      const speed = Math.hypot(ballBody.velocity.x, ballBody.velocity.y);
      if (speed < 2.5) return;
      this.skillShotActive = false;
      this.spinnerAngVel = Math.min(28, Math.max(this.spinnerAngVel, speed * 1.45 + 6));
      if (!this.spinnerFirstPassUsed) {
        this.spinnerFirstPassUsed = true;
        this.addPollenCharge(35);
      }
      const chargeScale = this.state.getBallStageSpinnerChargeScale();
      this.addPollenCharge(Math.min(24, speed * 1.15 * chargeScale));
      this.state.reportSpinnerPass(this.spinnerPos.x, this.spinnerPos.y, this.elapsedMs);
      this.state.addScore(
        SCORE_VALUES.SPINNER_HALF_TURN,
        true,
        this.spinnerPos.x + 12,
        this.spinnerPos.y,
        '#F2C94C',
      );
      this.audio.playSpinnerTick(Math.min(1, speed / 18));
      this.triggerHaptic(8);
      return;
    }

    if (label.startsWith('drop-target-')) {
      const id = Number(label.slice(12));
      const dt = this.dropTargets[id];
      if (!dt || dt.isDown) return;
      dt.isDown = true;
      dt.flashMs = 300;
      dt.body.collisionFilter.mask = 0;
      const xAtk = this.state.powerBoostActive ? 2 : 1;
      this.state.addScore(SCORE_VALUES.DROP_TARGET * xAtk, true, dt.x - 16, dt.y, '#8CE673');
      this.state.shopStore.addCredits(CREDIT_REWARDS.DROP_TARGET);
      this.addPollenCharge(12);
      this.spawnSporeBurst(dt.x, dt.y, '#F2C94C', 5);
      this.audio.playDropTargetHit();
      this.triggerHaptic(15);
      this.state.reportMissionEvent('drop_targets', dt.x, dt.y);
      if (this.dropTargets.every((t) => t.isDown)) {
        this.dropBankResetTimerMs = 1400;
        this.state.bankClears += 1;
        this.state.frenzyRemainingMs = Math.max(this.state.frenzyRemainingMs, 12_000);
        this.state.addScore(SCORE_VALUES.BANK_CLEAR, true, 248, 292, '#8CE673');
        this.state.shopStore.addCredits(CREDIT_REWARDS.BANK_CLEAR);
        this.audio.playBankClear();
        this.triggerHaptic(22);
        this.state.showBanner(
          'INJECT BANK CLEAR!',
          '12S 2X SIM FRENZY!',
          PALETTE.WHITE,
          '#8CE673',
          2200,
        );
      }
      return;
    }

    if (label === 'canopy-hollow-scoop') {
      this.triggerCanopyHollowScoop(ballBody);
      return;
    }

    if (label === 'greenhouse-mart-door') {
      const mdx = ballBody.position.x - this.greenhouseMartPos.x;
      const mdy = ballBody.position.y - this.greenhouseMartPos.y;
      const mDist = Math.hypot(mdx, mdy) || 1;
      const mnx = mdx / mDist;
      const mny = mdy / mDist;
      if (mny <= -0.25) {
        if (this.martRoofSpringCooldownMs <= 0 && !this.state.isTilted) {
          this.martRoofSpringCooldownMs = 180;
          this.martFlashMs = 200;
          const springVx = Math.max(
            -1.0,
            Math.min(1.4, mnx * 1.4 + 0.1 + (Math.random() - 0.5) * 0.8),
          );
          const springVy = -(13.2 + Math.random() * 1.8);
          Matter.Body.setVelocity(ballBody, { x: springVx, y: springVy });
          this.spawnSporeBurst(
            this.greenhouseMartPos.x,
            this.greenhouseMartPos.y - 16,
            '#8CE673',
            7,
          );
          this.state.addScore(
            SCORE_VALUES.POP_BUMPER,
            true,
            this.greenhouseMartPos.x,
            this.greenhouseMartPos.y - 22,
            '#8CE673',
          );
          this.audio.playPopBumper();
          this.triggerHaptic(14);
          this.camera.triggerShake(1.2, 70);
        }
        return;
      }
      if (this.martCooldownMs > 0) return;
      if (!this.martUnlocked) {
        this.martCooldownMs = 450;
        this.martFlashMs = 220;
        this.spawnSporeBurst(this.greenhouseMartPos.x, this.greenhouseMartPos.y, '#5BB88E', 4);
        this.audio.playDropTargetHit();
        this.state.showBanner(
          'RANGE ARMORY LOCKED',
          this.martPostExitCooldownMs > 0
            ? `RESTOCKING ${formatTimerClock(this.martPostExitCooldownMs, 1)}`
            : 'FIBER CONDUIT TO UNLOCK!',
          PALETTE.WHITE,
          '#48C26A',
          1200,
        );
        this.state.reportMissionEvent('armory_door', this.greenhouseMartPos.x, this.greenhouseMartPos.y);
        return;
      }
      if (!this.isFrontFacingMartHit(ballBody.position)) {
        return;
      }
      this.martCooldownMs = GAME_RULES.SHOP_DOOR_HIT_DEBOUNCE_MS;
      this.martFlashMs = 300;
      this.spawnSporeBurst(this.greenhouseMartPos.x, this.greenhouseMartPos.y, '#8CE673', 6);
      if (this.state.upgradeModeActive && this.martDoorHits >= 2) {
        Matter.Body.setVelocity(ballBody, { x: -4.2, y: 5.4 });
        this.audio.playPopBumper();
        this.state.popups.push({
          x: this.greenhouseMartPos.x,
          y: this.greenhouseMartPos.y - 18,
          text: 'UPG PAUSE',
          color: '#FFE066',
          lifeMs: 800,
          maxLifeMs: 800,
        });
        return;
      }
      this.martDoorHits += 1;
      this.state.reportMissionEvent('armory_door', this.greenhouseMartPos.x, this.greenhouseMartPos.y);
      if (this.martDoorHits < 3) {
        this.state.addScore(SCORE_VALUES.SHOP_DOOR_HIT, true, this.greenhouseMartPos.x, this.greenhouseMartPos.y, '#8CE673');
        this.state.shopStore.addCredits(CREDIT_REWARDS.SHOP_DOOR_HIT);
        this.state.showBanner(
          'ARMORY',
          `FRONT DOOR ${this.martDoorHits}/3`,
          PALETTE.WHITE,
          '#8CE673',
          1300,
        );
        this.audio.playDropTargetHit();
      } else {
        this.martCooldownMs = 1500;
        this.state.itemShopOpen = true;
        this.state.phase = 'ITEM_SHOP';
        this.audio.playItemShopOpen();
        this.onOpenItemShop?.();
      }
      return;
    }

    if (label === 'vine-bridge-entry') {
      if (ballBody.velocity.y > -2.5) return;
      this.startRampRide(ballBody, 'vineLR');
      return;
    }

    if (label === 'trellis-entry') {
      if (ballBody.velocity.y > -2.5) return;
      this.startRampRide(ballBody, 'trellisRL');
      return;
    }

    if (label === 'root-tunnel-entry') {
      if (ballBody.velocity.y >= -2.0) return;
      if (
        this.rootTunnel.active ||
        (this.rootTunnelCooldownByBallId.get(ballBody.id) ?? 0) > 0 ||
        this.isBallRidingOrTunneling(ballBody.id)
      ) {
        return;
      }
      this.enterRootTunnel(ballBody);
      return;
    }

    if (label === 'growth-pedestal') {
      if (this.growthPedestalCooldownMs > 0) return;
      this.growthPedestalCooldownMs = 140;
      const dx = ballBody.position.x - this.growthPedestalPos.x;
      const dy = ballBody.position.y - this.growthPedestalPos.y;
      const dist = Math.hypot(dx, dy) || 1;
      const spd = Math.hypot(ballBody.velocity.x, ballBody.velocity.y);
      const kick = Math.max(7.8, Math.min(10.8, spd * 0.92 + 3.2));
      const rawNx = dx / dist;
      const nx = Math.min(-0.35, rawNx);
      const ny = dy / dist;
      const nLen = Math.hypot(nx, ny) || 1;
      Matter.Body.setVelocity(ballBody, {
        x: (nx / nLen) * kick,
        y: (ny / nLen) * kick,
      });
      const xAtk = this.state.powerBoostActive ? 2 : 1;
      this.state.addScore(
        SCORE_VALUES.DROP_TARGET * xAtk,
        true,
        this.growthPedestalPos.x - 16,
        this.growthPedestalPos.y - 16,
        '#8CE673',
      );
      this.state.shopStore.addCredits(CREDIT_REWARDS.DROP_TARGET);
      this.audio.playPopBumper();
      this.triggerHaptic(14);
      this.spawnSporeBurst(this.growthPedestalPos.x, this.growthPedestalPos.y, '#8CE673', 7);
      this.advanceGrowthPedestal(1);
      return;
    }

    if (label === 'skyway-entry') {
      if (ballBody.velocity.y > -3.0) return;
      this.startRampRide(ballBody, 'skyway');
      return;
    }

    if (label === 'kickback-left' || label === 'kickback-right') {
      const side = label === 'kickback-left' ? 'left' : 'right';
      if (this.kickbackCooldownMs[side] > 0 || this.state.spinnerCharge < 100) return;
      this.kickbackCooldownMs[side] = 1000;
      this.lastKickbackHitMs = this.elapsedMs;
      this.state.spinnerCharge = 0;
      if (side === 'left') this.leftKickbackFlashMs = 550;
      else this.rightKickbackFlashMs = 550;
      Matter.Body.setVelocity(ballBody, {
        x: side === 'left' ? 3.4 : -3.4,
        y: -17.5,
      });
      this.spawnSporeBurst(ballBody.position.x, ballBody.position.y, '#8CE673', 10);
      this.state.showBanner(
        'KICKBACK SAVE!',
        'RANGE KICKER FIRED!',
        PALETTE.WHITE,
        '#48C26A',
        1800,
      );
      this.audio.playElectricKickback();
      this.state.recordKickbackSave();
    }
  }

  private triggerCanopyHollowScoop(ballBody: Matter.Body): void {
    if (
      this.hollowCooldownMs > 0 ||
      this.bossArena.isActive() ||
      ballBody.position.x > 306 ||
      this.isBallRidingOrTunneling(ballBody.id)
    ) {
      return;
    }
    const approachSpeed = Math.hypot(ballBody.velocity.x, ballBody.velocity.y);
    if (ballBody.velocity.y >= -1.0 && approachSpeed < 4.5) {
      return;
    }
    this.hollowCooldownMs = 1400;
    if (this.catchEncounter.active || this.state.upgradeModeActive) {
      this.hollowFlashMs = 220;
      Matter.Body.setPosition(ballBody, {
        x: this.canopyHollowPos.x - 16,
        y: this.canopyHollowPos.y + 18,
      });
      Matter.Body.setVelocity(ballBody, { x: -5.0, y: 5.8 });
      this.audio.playPopBumper();
      this.state.popups.push({
        x: this.canopyHollowPos.x,
        y: this.canopyHollowPos.y - 18,
        text: this.state.upgradeModeActive ? 'UPG PAUSE' : 'CATCH PAUSE',
        color: '#FFE066',
        lifeMs: 800,
        maxLifeMs: 800,
      });
      return;
    }
    this.hollowFlashMs = 450;
    this.hollowHits += 1;
    this.state.reportMissionEvent('center_pocket', this.canopyHollowPos.x, this.canopyHollowPos.y);
    this.state.addScore(SCORE_VALUES.CAVE_ENTRY, true, this.canopyHollowPos.x, this.canopyHollowPos.y, '#F2C94C');
    this.state.shopStore.addCredits(CREDIT_REWARDS.CAVE_ENTRY);
    this.spawnSporeBurst(this.canopyHollowPos.x, this.canopyHollowPos.y, '#8CE673', 10);
    this.audio.playCaveEnter();

    if (this.hollowHits >= 5) {
      this.hollowHits = 0;
      this.bossArena.start(getBossArenaConfig('table4'), this.state.easyMode, {
        baseRadius: this.state.shopStore.getCenterPinRadius(),
        kickBonus: this.state.shopStore.getCenterPinKickBonus(),
        variantOddsMult: this.state.shopStore.getVariantOddsMultiplier(),
      }, this.state.ballColorIndex);
      return;
    }
    if (this.hollowHits === 3 && this.balls.length < 2) {
      this.spawnMultiball();
    } else {
      this.state.showBanner(
        'OPFOR CORE LOCK',
        `OVERLORD CHARGE ${this.hollowHits}/5`,
        PALETTE.WHITE,
        '#F2C94C',
        1700,
      );
    }
    Matter.Body.setPosition(ballBody, {
      x: this.canopyHollowPos.x - 16,
      y: this.canopyHollowPos.y + 18,
    });
    Matter.Body.setVelocity(ballBody, { x: -5.0, y: 5.8 });
  }

  private addPollenCharge(amount: number): void {
    const wasArmed = this.state.spinnerCharge >= 100;
    this.state.spinnerCharge = Math.min(100, this.state.spinnerCharge + amount);
    if (!wasArmed && this.state.spinnerCharge >= 100) {
      this.kickbackUpgradeFlashMs = 700;
      this.audio.playElectricChargeFull();
      this.state.showBanner(
        'KICKER ARMED!',
        'OUTLANE KICKBACKS READY!',
        PALETTE.WHITE,
        '#48C26A',
        1700,
      );
    }
  }

  private spawnMultiball(): void {
    const extra = this.createBallBody(
      this.canopyHollowPos.x - 18,
      this.canopyHollowPos.y + 12,
    );
    Matter.Body.setVelocity(extra, { x: -5.4, y: 4.2 });
    Matter.Composite.add(this.world, extra);
    this.balls.push({
      body: extra,
      roll: createBallRoll(),
      rollPhase: 0,
      rollAngle: 0,
      prevX: extra.position.x,
      prevY: extra.position.y,
    });
    this.audio.playMultiballLaunch('table4');
    this.state.showBanner(
      'RED-CELL MULTIBALL!',
      '2-BALL RANGE FRENZY!',
      PALETTE.WHITE,
      '#F2C94C',
      2400,
    );
  }

  private resetDropBank(announce: boolean): void {
    for (const dt of this.dropTargets) {
      dt.isDown = false;
      dt.flashMs = 0;
      dt.body.collisionFilter.mask = 0xffffffff;
    }
    if (announce) {
      this.state.showBanner('INJECT BANK RESET', 'CLEAR ALL 3 FOR 2X!', PALETTE.WHITE, '#48C26A', 1200);
    }
  }

  private spawnSporeBurst(x: number, y: number, color: string, count: number): void {
    for (let i = 0; i < count; i++) {
      if (this.sporeBursts.length >= 48) this.sporeBursts.shift();
      const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.5;
      const spd = 28 + Math.random() * 44;
      const maxLifeMs = 320 + Math.random() * 260;
      this.sporeBursts.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        radius: 1.8 + Math.random() * 2.2,
        lifeMs: maxLifeMs,
        maxLifeMs,
        color,
      });
    }
  }

  private startRampRide(ballBody: Matter.Body, type: GrassRampRide['type']): void {
    if (this.isBallRidingOrTunneling(ballBody.id)) return;
    if ((this.rampCooldownByBallId.get(ballBody.id) ?? 0) > 0) return;

    this.rampCooldownByBallId.set(ballBody.id, type === 'skyway' ? 2000 : 1200);
    ballBody.collisionFilter.mask = 0;
    Matter.Body.setVelocity(ballBody, { x: 0, y: 0 });
    this.activeRampRides.push({ ballId: ballBody.id, type, progress: 0 });
    this.syncRampRideMirror();
    this.state.rampCompletions += 1;
    this.audio.playRampComplete();

    if (type === 'skyway') {
      this.state.skywayPipCount += 1;
      this.state.addScore(SCORE_VALUES.SKYWAY_RAMP, true, 180, 48, '#F2C94C');
      this.state.shopStore.addCredits(CREDIT_REWARDS.SKYWAY_RAMP);
      this.state.reportMissionEvent('skyway_ramp', 180, 48);
      if (this.state.skywayPipCount >= 3 && !this.skywayBoss.active) {
        this.state.skywayPipCount = 0;
        if (this.catchEncounter.active || this.state.upgradeModeActive) {
          this.skywayBossDeferredByCatch = true;
          this.state.showBanner(
            'OPFOR DRONE QUEUED!',
            this.state.upgradeModeActive ? 'AFTER UPG MODE' : 'AFTER CAPTURE MODE',
            PALETTE.WHITE,
            '#48C26A',
            1500,
          );
        } else {
          this.startSkywayBoss();
        }
      } else {
        this.state.showBanner(
          'DATA SKYWAY!',
          `DRONE CHARGE ${this.state.skywayPipCount}/3`,
          PALETTE.WHITE,
          '#48C26A',
          1700,
        );
      }
      return;
    }

    // Cross-Canopy X-Bridge ('vineLR' | 'trellisRL')
    const entryPos = type === 'vineLR' ? this.vineBridgeEntryPos : this.trellisEntryPos;
    if (type === 'vineLR') {
      this.vineBridgeFlashMs = 450;
    } else {
      this.trellisFlashMs = 450;
    }
    this.vineRampFlashMs = 400;
    this.vineRampTrips += 1;
    this.state.addScore(SCORE_VALUES.UPPER_RAMP, true, entryPos.x, entryPos.y - 20, '#8CE673');
    this.state.shopStore.addCredits(CREDIT_REWARDS.RAMP_COMPLETE);
    this.state.reportMissionEvent(type === 'vineLR' ? 'ramp' : 'skyway_ramp', entryPos.x, entryPos.y);
    this.addPollenCharge(18);
    this.spawnSporeBurst(entryPos.x, entryPos.y, type === 'vineLR' ? '#48C26A' : '#F2C94C', 7);

    let triggeredCombo = false;
    const opposite: 'vineLR' | 'trellisRL' = type === 'vineLR' ? 'trellisRL' : 'vineLR';
    if (this.solarPrism.primedLane === type && this.solarPrism.windowMs > 0) {
      triggeredCombo = true;
      this.triggerCrossCanopyCombo();
    } else {
      this.solarPrism.primedLane = opposite;
      this.solarPrism.windowMs = 10_000;
    }

    const canProgressCatch =
      !this.catchEncounter.active &&
      !this.skywayBoss.active &&
      !this.state.upgradeModeActive &&
      this.catchPostCooldownMs <= 0;
    if (canProgressCatch) {
      this.catchRampProgress += 1;
    }
    if (canProgressCatch && this.catchRampProgress >= GAME_RULES.RAMP_TRIPS_FOR_CAPTURE) {
      this.catchRampProgress = 0;
      this.startCatchEncounter();
    } else if (!triggeredCombo) {
      const label = type === 'vineLR' ? 'RED-TEAM RAILWAY' : 'BLUE-TEAM RAILWAY';
      const primeHint = opposite === 'trellisRL' ? 'HIT BLUE RAIL FOR COMBO!' : 'HIT RED RAIL FOR COMBO!';
      const sub = canProgressCatch
        ? `${primeHint} · CATCH ${this.catchRampProgress}/${GAME_RULES.RAMP_TRIPS_FOR_CAPTURE}`
        : primeHint;
      this.state.showBanner(label, sub, PALETTE.WHITE, type === 'vineLR' ? '#8CE673' : '#F2C94C', 1650);
    }
  }

  private triggerCrossCanopyCombo(): void {
    this.solarPrism.primedLane = 'none';
    this.solarPrism.windowMs = 0;
    this.solarPrism.bloomFlashMs = 650;
    this.solarPrism.combosCompleted += 1;
    this.state.addScore(2500, true, this.solarPrismPos.x, this.solarPrismPos.y - 14, '#FFE066');
    this.state.shopStore.addCredits(90);
    this.addPollenCharge(25);
    this.spawnSporeBurst(this.solarPrismPos.x, this.solarPrismPos.y, '#FFE066', 14);
    this.audio.playBankClear();
    this.triggerHaptic(22);
    this.camera.triggerShake(1.8, 110);
    this.advanceGrowthPedestal(1);

    if (this.solarPrism.combosCompleted % 2 === 0) {
      this.state.frenzyRemainingMs = Math.max(this.state.frenzyRemainingMs, 12_000);
      this.state.showBanner(
        'DUAL-RAIL COMBO!',
        '12S 2X SIM FRENZY!',
        PALETTE.WHITE,
        '#FFE066',
        2300,
      );
    } else {
      this.state.showBanner(
        'DUAL-RAIL COMBO!',
        '+2,500 · +90P · +1 GROWTH',
        PALETTE.WHITE,
        '#FFE066',
        2000,
      );
    }
  }

  private enterRootTunnel(ballBody: Matter.Body): void {
    this.rootTunnel.active = true;
    this.rootTunnel.ballId = ballBody.id;
    this.rootTunnel.progress = 0;
    this.rootTunnel.orbX = this.rootTunnelEntryPos.x;
    this.rootTunnel.orbY = this.rootTunnelEntryPos.y;
    this.rootTunnel.entryFlashMs = 450;
    ballBody.collisionFilter.mask = 0;
    Matter.Body.setVelocity(ballBody, { x: 0, y: 0 });
    this.state.addScore(
      SCORE_VALUES.CAVE_ENTRY,
      true,
      this.rootTunnelEntryPos.x,
      this.rootTunnelEntryPos.y - 12,
      '#8CE673',
    );
    this.state.shopStore.addCredits(CREDIT_REWARDS.CAVE_ENTRY);
    this.spawnSporeBurst(this.rootTunnelEntryPos.x, this.rootTunnelEntryPos.y, '#8CE673', 9);
    this.audio.playCaveEnter();
    this.triggerHaptic(18);

    // Light first unlit L-E-A-F rollover lane (or +1000 bonus if all lit)
    const unlit = this.topLanes.find((l) => !l.lit);
    if (unlit) {
      unlit.lit = true;
      unlit.flashMs = 400;
      if (this.topLanes.every((l) => l.lit)) {
        this.topLanes.forEach((l) => (l.lit = false));
        this.state.awardTopLanesComplete(180, 120);
        this.audio.playTopLanesComplete();
      }
    } else {
      this.state.addScore(1000, true, 180, 90, '#F2C94C');
    }

    this.state.showBanner('DARK-FIBER CONDUIT!', 'SURFACING AT NODES', PALETTE.WHITE, '#48C26A', 1500);
    this.state.reportMissionEvent('center_pocket', this.rootTunnelEntryPos.x, this.rootTunnelEntryPos.y);
    this.advanceGrowthPedestal(1);
  }

  private collectLeafStone(stone: GrassLeafStone): void {
    if (stone.collected) return;
    stone.collected = true;
    stone.flashMs = 500;
    this.growthPedestal.flashMs = 300;
    this.state.addScore(1000, true, stone.x, stone.y - 12, '#F2C94C');
    this.state.shopStore.addCredits(CREDIT_REWARDS.BONUS_PICKUP * 2);
    this.addPollenCharge(15);
    this.spawnSporeBurst(stone.x, stone.y, '#F2C94C', 10);
    this.audio.playTopLaneLit(Math.min(3, stone.id + 1));
    this.triggerHaptic(16);

    const remaining = this.growthPedestal.leafStones.filter((s) => !s.collected).length;
    if (remaining === 0) {
      if (this.catchEncounter.active || this.state.upgradeModeActive || this.bossArena.isActive()) {
        this.skywayBossDeferredByCatch = true;
        this.state.showBanner(
          'DRONE BOSS AWAKENS!',
          this.state.upgradeModeActive ? 'AFTER UPG MODE' : 'AFTER CAPTURE MODE',
          PALETTE.WHITE,
          '#F2C94C',
          1700,
        );
      } else {
        this.startSkywayBoss();
      }
    } else {
      this.state.showBanner(
        'DRILL TOKEN FOUND!',
        `${3 - remaining}/3 COLLECTED`,
        PALETTE.WHITE,
        '#F2C94C',
        1250,
      );
    }
  }

  private resetGrowthPedestal(): void {
    this.growthPedestal.stage = 0;
    this.growthPedestal.hits = 0;
    this.growthPedestal.upgradeFlashMs = 0;
    this.growthPedestal.leafStones.forEach((s) => {
      s.collected = false;
      s.flashMs = 0;
    });
    this.state.skywayPipCount = 0;
  }

  advanceGrowthPedestal(amount = 1): void {
    this.growthPedestal.flashMs = 300;
    for (let i = 0; i < amount; i++) {
      if (this.skywayBoss.active || this.skywayBossDeferredByCatch) {
        this.state.addScore(750, true, this.growthPedestalPos.x, this.growthPedestalPos.y - 16, '#F2C94C');
        continue;
      }
      if (this.growthPedestal.stage === 0) {
        this.growthPedestal.hits += 1;
        if (this.growthPedestal.hits >= this.growthPedestal.hitsPerStage) {
          this.growthPedestal.stage = 1;
          this.growthPedestal.hits = 0;
          this.growthPedestal.upgradeFlashMs = 700;
          this.state.skywayPipCount = 1;
          this.spawnSporeBurst(this.growthPedestalPos.x, this.growthPedestalPos.y, '#48C26A', 12);
          this.audio.playTopLanesComplete();
          this.triggerHaptic(22);
          this.state.showBanner(
            'STAGING RIG TIER 2!',
            'HIT RIG 3X FOR TOKENS',
            PALETTE.WHITE,
            '#48C26A',
            1800,
          );
        }
      } else if (this.growthPedestal.stage === 1) {
        this.growthPedestal.hits += 1;
        if (this.growthPedestal.hits >= this.growthPedestal.hitsPerStage) {
          this.growthPedestal.stage = 2;
          this.growthPedestal.hits = 0;
          this.growthPedestal.upgradeFlashMs = 750;
          this.state.skywayPipCount = 2;
          this.growthPedestal.leafStones.forEach((s) => {
            s.collected = false;
            s.flashMs = 450;
          });
          this.spawnSporeBurst(this.growthPedestalPos.x, this.growthPedestalPos.y, '#F2C94C', 14);
          this.audio.playBankClear();
          this.triggerHaptic(24);
          this.state.showBanner(
            'DRILL TOKENS SPAWNED!',
            'COLLECT 3 FOR OPFOR DRONE!',
            PALETTE.WHITE,
            '#F2C94C',
            2100,
          );
        }
      } else {
        const nextStone = this.growthPedestal.leafStones.find((s) => !s.collected);
        if (nextStone) {
          this.collectLeafStone(nextStone);
        }
      }
    }
  }

  private startSkywayBoss(): void {
    this.resetGrowthPedestal();
    const isRelicA = Math.random() < 0.18;
    const isVariant = this.state.rollVariant(0.15);
    this.skywayBoss = {
      active: true,
      species: isRelicA ? 't4_24' : 't4_03',
      isVariant,
      x: 170,
      y: 396,
      vx: isRelicA ? 76 : 62,
      hp: 8,
      maxHp: 8,
      timeRemainingMs: 40_000,
      durationMs: 40_000,
      flashMs: 350,
      recoilMs: 0,
      bobPhase: 0,
      radius: 25,
    };
    this.skywayBossHitCooldownMs = 0;
    this.audio.playMiniBossSpawn('table4');
    if (isVariant) this.audio.playVariantSparkle(0.15);
    const title = `${isVariant ? '★ APEX ' : ''}${isRelicA ? 'RED-CELL SWARM' : 'OPFOR SKYWAY DRONE'}!`;
    this.state.showBanner(title, 'HIT 8X FOR +25,000 PTS!', PALETTE.WHITE, '#F2C94C', 2400);
  }

  startCatchModeFromLure(): boolean {
    if (
      this.catchEncounter.active ||
      this.skywayBoss.active ||
      this.bossArena.isActive() ||
      this.state.upgradeModeActive
    ) {
      return false;
    }
    this.startCatchEncounter();
    return this.catchEncounter.active;
  }

  private triggerHaptic(durationMs = 15): void {
    haptics.triggerCollision(durationMs);
  }

  private releaseCapturedCatchBall(spitDownward = false): void {
    const id = this.catchEncounter.capturedBallId;
    if (id === null) return;
    const cap = this.balls.find((b) => b.body.id === id);
    if (cap) {
      cap.body.collisionFilter.mask = BALL_COLLISION_MASK;
      if (spitDownward) {
        const enc = this.catchEncounter;
        const releaseX = enc.x;
        const releaseY = enc.y - 16;
        const dirX = Math.random() < 0.5 ? -1 : 1;
        const spitVx = dirX * (2.6 + Math.random() * 1.4);
        const spitVy = -(9.0 + Math.random() * 1.4);
        Matter.Body.setPosition(cap.body, { x: releaseX, y: releaseY });
        Matter.Body.setVelocity(cap.body, { x: spitVx, y: spitVy });
        cap.prevX = releaseX;
        cap.prevY = releaseY;
        this.catchHitCooldownMs = Math.max(this.catchHitCooldownMs, 500);
      }
    }
    this.catchEncounter.capturedBallId = null;
  }

  private resetCatchEncounter(): void {
    this.releaseCapturedCatchBall(false);
    const enc = this.catchEncounter;
    enc.active = false;
    enc.phase = 'IDLE';
    enc.phaseTimerMs = 0;
    enc.spec = null;
    enc.hits = 0;
    enc.wobbleCount = 3;
    enc.wobblesDone = 0;
    enc.wobbleAngle = 0;
    enc.willCatch = false;
    enc.usedMartTier4Ball = false;
    enc.isRetry = false;
    enc.capturedBallId = null;
    this.audio.stopCaptureModeMusic();
    this.audio.setAmbientMusicDucked(false);
  }

  private startCatchEncounter(): void {
    if (this.state.upgradeModeActive) return;
    const spec = this.state.table4Compendium.pickRandomEncounter();
    const alreadyCaught = this.state.table4Compendium.getEntry(spec.id).caught;
    const isVariant = this.state.rollVariant(0.1);
    this.state.table4Compendium.markSeen(spec.id);
    const durationMs = this.state.shopStore.getCaptureModeDurationMs();
    const patrol = initCatchPatrol(CATCH_PATROL_BOUNDS.table4);
    this.catchEncounter = {
      active: true,
      phase: 'APPEARING',
      phaseTimerMs: 0,
      spec,
      isVariant,
      alreadyCaught,
      x: patrol.x,
      y: patrol.y,
      vx: patrol.vx,
      patrolPhase: patrol.patrolPhase,
      hits: 0,
      maxHits: 3,
      timeRemainingMs: durationMs,
      durationMs,
      flashMs: 320,
      recoilMs: 0,
      wobbleCount: 3,
      wobblesDone: 0,
      wobbleAngle: 0,
      willCatch: false,
      usedMartTier4Ball: false,
      catchBallTheme: this.state.getBallColorTheme(),
      isRetry: false,
      capturedBallId: null,
      radius: 22,
    };
    this.catchHitCooldownMs = 0;
    this.triggerHaptic(20);
    this.audio.playThreatEncounterStart(classifyThreatAudioTier(spec), 'table4');
    if (isVariant && alreadyCaught) this.audio.playVariantSparkle(0.12);
    const catchTitle = alreadyCaught
      ? `${isVariant ? '★ PRISMATIC ' : ''}${spec.name} APPEARED!`
      : 'WILD TABLE 4 SPECIMEN!';
    this.state.showBanner(
      catchTitle,
      'HIT 3X TO CATCH!',
      PALETTE.WHITE,
      '#8CE673',
      2200,
    );
  }

  private stepBossAndCatchEncounters(fixedDtMs: number): void {
    const dtSec = fixedDtMs / 1000;
    const pausedForRide = this.rampRide.active || this.sunbeamLaunch.active;

    if (
      this.skywayBossDeferredByCatch &&
      !this.catchEncounter.active &&
      !this.state.upgradeModeActive &&
      !this.skywayBoss.active &&
      !this.bossArena.isActive()
    ) {
      this.skywayBossDeferredByCatch = false;
      this.startSkywayBoss();
    }

    // 1. Pedestal3 / 18% Rare RelicA Final Skyway Boss
    if (this.skywayBoss.active && !this.state.upgradeModeActive) {
      const boss = this.skywayBoss;
      this.skywayBossHitCooldownMs = Math.max(0, this.skywayBossHitCooldownMs - fixedDtMs);
      boss.flashMs = Math.max(0, boss.flashMs - fixedDtMs);
      boss.recoilMs = Math.max(0, boss.recoilMs - fixedDtMs);
      boss.bobPhase += dtSec * 7.5;
      boss.x += boss.vx * dtSec;
      if (boss.x < 74) {
        boss.x = 74;
        boss.vx = Math.abs(boss.vx);
      } else if (boss.x > 246) {
        boss.x = 246;
        boss.vx = -Math.abs(boss.vx);
      }
      if (!pausedForRide) {
        boss.timeRemainingMs -= fixedDtMs;
      }
      if (boss.timeRemainingMs <= 0) {
        boss.active = false;
        this.state.showBanner(
          `${boss.species.toUpperCase()} FLED!`,
          'RIDE SKYWAY 3X TO SUMMON AGAIN',
          PALETTE.WHITE,
          '#A6C7AE',
          1800,
        );
      } else if (this.skywayBossHitCooldownMs <= 0 && !pausedForRide) {
        for (const inst of this.balls) {
          if (this.isBallRidingOrTunneling(inst.body.id)) continue;
          const dx = inst.body.position.x - boss.x;
          const dy = inst.body.position.y - boss.y;
          const dist = Math.hypot(dx, dy);
          if (dist < boss.radius + BALL_CONFIG.radius + 4) {
            this.skywayBossHitCooldownMs = 260;
            boss.hp -= 1;
            boss.flashMs = 240;
            boss.recoilMs = 180;
            const nx = dx / (dist || 1);
            const ny = dy / (dist || 1);
            Matter.Body.setVelocity(inst.body, { x: nx * 10.2, y: Math.max(4.5, ny * 10.2) });
            this.camera.triggerShake(1.8, 100);
            this.triggerHaptic(18);
            this.spawnSporeBurst(boss.x, boss.y, '#F2C94C', 10);
            this.audio.playSideBossAHit();
            this.state.reportMissionEvent('capture_or_boss', boss.x, boss.y);
            if (boss.hp <= 0) {
              boss.active = false;
              const mult = boss.isVariant ? 2 : 1;
              const rewardPts = SCORE_VALUES.TABLE_BOSS_DEFEAT * mult;
              const rewardP = CREDIT_REWARDS.TABLE_BOSS_DEFEAT * mult;
              this.state.addScore(rewardPts, false, boss.x, boss.y - 10, '#F2C94C');
              this.state.shopStore.addCredits(rewardP);
              if (!isStage2Specimen('table4', boss.species)) {
                this.state.table4Compendium.markCaught(boss.species, boss.isVariant);
              }
              this.state.completeChallenge('bossBreaker', boss.x, boss.y);
              this.audio.playBankClear();
              this.triggerHaptic(30);
              this.state.showBanner(
                `${boss.species === 't4_24' ? 'RED-CELL SWARM' : 'OPFOR DRONE'} DEFEATED!`,
                `+${rewardPts.toLocaleString('en-US')} PTS · +${rewardP.toLocaleString('en-US')}P`,
                PALETTE.WHITE,
                '#F2C94C',
                2600,
              );
            } else {
              this.state.shopStore.addCredits(CREDIT_REWARDS.TABLE_BOSS_HIT);
              this.state.addScore(SCORE_VALUES.TABLE_BOSS_HIT, true, boss.x, boss.y - 16, '#F2C94C');
            }
            break;
          }
        }
      }
    }

    // 2. Wild Grass Capture Mode (full rolling wobble, universal stage odds, retry parity)
    if (this.catchEncounter.active && this.catchEncounter.spec) {
      const enc = this.catchEncounter;
      const spec = this.catchEncounter.spec;
      this.catchHitCooldownMs = Math.max(0, this.catchHitCooldownMs - fixedDtMs);
      enc.flashMs = Math.max(0, enc.flashMs - fixedDtMs);
      enc.recoilMs = Math.max(0, enc.recoilMs - fixedDtMs);
      enc.phaseTimerMs += fixedDtMs;

      if (enc.phase === 'APPEARING') {
        if (enc.phaseTimerMs >= 420) {
          enc.phase = 'ACTIVE';
          enc.phaseTimerMs = 0;
          this.audio.startCaptureModeMusic(enc.isRetry || enc.timeRemainingMs <= 8000);
        }
      } else if (enc.phase === 'ACTIVE') {
        if (!pausedForRide && !this.state.isTilted) {
          stepCatchPatrol(enc, CATCH_PATROL_BOUNDS.table4, dtSec);
        }
        if (!pausedForRide) {
          enc.timeRemainingMs = Math.max(0, enc.timeRemainingMs - fixedDtMs);
        }
        if (enc.timeRemainingMs <= 8000 && !this.audio.isCaptureModeMusicUrgent()) {
          this.audio.setCaptureMusicUrgent(true);
        }
        if (enc.timeRemainingMs <= 0) {
          enc.phase = 'FLEEING';
          enc.phaseTimerMs = 0;
          this.audio.stopCaptureModeMusic();
          const isUnknown = !enc.alreadyCaught && enc.hits === 0 && !enc.isRetry;
          this.state.showBanner(
            isUnknown ? 'WILD OPFOR FLED!' : `${spec.name} FLED!`,
            'RIDE DATA RAILWAY AGAIN',
            PALETTE.WHITE,
            '#A6C7AE',
            1700,
          );
        } else if (this.catchHitCooldownMs <= 0 && !pausedForRide) {
          for (const inst of this.balls) {
            if (this.isBallRidingOrTunneling(inst.body.id)) continue;
            const dx = inst.body.position.x - enc.x;
            const dy = inst.body.position.y - enc.y;
            const dist = Math.hypot(dx, dy);
            if (dist < enc.radius + BALL_CONFIG.radius + 4) {
              this.catchHitCooldownMs = 240;
              enc.hits += 1;
              enc.flashMs = 240;
              enc.recoilMs = 340;
              const nx = dx / (dist || 1);
              const ny = dy / (dist || 1);
              Matter.Body.setVelocity(inst.body, { x: nx * 9.4, y: Math.max(4.0, ny * 9.4) });
              this.spawnSporeBurst(enc.x, enc.y, '#8CE673', 8);
              this.state.reportMissionEvent('capture_or_boss', enc.x, enc.y);

              const requiredHits = enc.isRetry ? 1 : enc.maxHits;
              if (enc.hits >= requiredHits) {
                const roll = this.state.resolveCatchRoll();
                enc.willCatch = roll.willCatch;
                enc.usedMartTier4Ball = roll.usedMartTier4Ball;
                enc.catchBallTheme = roll.effectiveBallTheme;
                enc.wobbleCount = enc.willCatch ? 3 : 1 + Math.floor(Math.random() * 2);
                enc.wobblesDone = 0;
                enc.wobbleAngle = 0;
                enc.phase = 'WOBBLING';
                enc.phaseTimerMs = 0;
                enc.capturedBallId = inst.body.id;
                inst.body.collisionFilter.mask = COLLISION_CATEGORY.WALL;
                Matter.Body.setPosition(inst.body, { x: enc.x, y: enc.y });
                Matter.Body.setVelocity(inst.body, { x: 0, y: 0 });
                Matter.Body.setAngularVelocity(inst.body, 0);
                inst.prevX = enc.x;
                inst.prevY = enc.y;

                this.audio.stopCaptureModeMusic();
                this.audio.setAmbientMusicDucked(true);
                this.audio.playPinballWobble();
                this.triggerHaptic(18);
                this.camera.triggerShake(1.3, 90);
              } else {
                this.audio.playDropTargetHit();
                if (enc.hits === 1 && !enc.alreadyCaught && enc.isVariant) {
                  this.audio.playVariantSparkle(0.12);
                }
                this.triggerHaptic(16);
                this.camera.triggerShake(1.4, 90);
                this.state.shopStore.addCredits(CREDIT_REWARDS.CAPTURE_HIT);
                const pts = this.state.addScore(SCORE_VALUES.CAPTURE_HIT, true, enc.x, enc.y - 12, '#8CE673');
                if (enc.hits === 1 && !enc.alreadyCaught) {
                  this.state.showBanner(
                    `${enc.isVariant ? '★ PRISMATIC ' : ''}${spec.name} 1/3!`,
                    `+${pts} PTS`,
                    PALETTE.WHITE,
                    '#8CE673',
                    1050,
                  );
                }
              }
              break;
            }
          }
        }
      } else if (enc.phase === 'WOBBLING') {
        const wobbleDur = 540;
        const doneNow = Math.floor(enc.phaseTimerMs / wobbleDur);
        const localFrac = (enc.phaseTimerMs % wobbleDur) / wobbleDur;
        enc.wobbleAngle = Math.sin(localFrac * Math.PI * 2) * 0.42 * (1 - localFrac * 0.25);

        const cap = this.balls.find((b) => b.body.id === enc.capturedBallId);
        if (cap) {
          Matter.Body.setPosition(cap.body, { x: enc.x, y: enc.y });
          Matter.Body.setVelocity(cap.body, { x: 0, y: 0 });
          cap.prevX = enc.x;
          cap.prevY = enc.y;
        }

        if (doneNow > enc.wobblesDone) {
          enc.wobblesDone = doneNow;
          if (enc.wobblesDone < enc.wobbleCount) {
            this.audio.playPinballWobble();
            this.triggerHaptic(12);
          }
        }

        if (enc.wobblesDone >= enc.wobbleCount) {
          enc.wobbleAngle = 0;
          if (enc.willCatch) {
            enc.phase = 'CAUGHT';
            enc.phaseTimerMs = 0;
            enc.flashMs = 520;
            const catchRes = this.state.table4Compendium.markCaught(spec.id, enc.isVariant);
            const mult = catchRes.isNewEntry || enc.isVariant ? 2 : 1;
            this.state.runSpecimensCaught += 1;
            this.audio.playSpecimenCaught();
            this.triggerHaptic(28);
            this.camera.triggerShake(2.0, 140);
            this.state.addScore(SCORE_VALUES.CAPTURE_SUCCESS * mult, true, enc.x, enc.y, '#8CE673');
            this.state.shopStore.addCredits(CREDIT_REWARDS.CAPTURE_SUCCESS * mult);
            this.state.completeChallenge('wildCatch', enc.x, enc.y);
            this.state.catchRateBonus = 0;
            if (enc.usedMartTier4Ball) {
              this.state.guaranteedCaptureActive = false;
            }
            this.state.showBanner(
              `GOTCHA! ${enc.isVariant ? '★ ' : ''}${spec.name}!`,
              'REGISTERED IN TABLE 4 INDEX!',
              PALETTE.WHITE,
              '#8CE673',
              2500,
            );
          } else {
            this.audio.playSpecimenBrokeFree();
            this.triggerHaptic(20);
            this.camera.triggerShake(1.6, 110);
            this.releaseCapturedCatchBall(true);
            if (!enc.isRetry) {
              enc.isRetry = true;
              enc.hits = 0;
              enc.timeRemainingMs = Math.max(enc.timeRemainingMs, 6000);
              enc.phase = 'ACTIVE';
              enc.phaseTimerMs = 0;
              enc.flashMs = 260;
              this.audio.setAmbientMusicDucked(false);
              this.audio.startCaptureModeMusic(true);
              this.state.showBanner(
                'IT BROKE FREE!',
                'FINAL CHANCE! HIT 1X!',
                PALETTE.WHITE,
                '#A83232',
                1650,
              );
            } else {
              enc.phase = 'FLEEING';
              enc.phaseTimerMs = 0;
              this.state.showBanner(
                'IT BROKE FREE!',
                `${spec.name} FLED!`,
                PALETTE.WHITE,
                '#A83232',
                1650,
              );
            }
          }
        }
      } else if (enc.phase === 'CAUGHT') {
        const cap = this.balls.find((b) => b.body.id === enc.capturedBallId);
        if (cap) {
          Matter.Body.setPosition(cap.body, { x: enc.x, y: enc.y });
          Matter.Body.setVelocity(cap.body, { x: 0, y: 0 });
          cap.prevX = enc.x;
          cap.prevY = enc.y;
        }
        if (enc.phaseTimerMs >= 1600) {
          this.releaseCapturedCatchBall(true);
          this.resetCatchEncounter();
          this.catchPostCooldownMs = GAME_RULES.CAPTURE_POST_END_COOLDOWN_MS;
          if (this.skywayBossDeferredByCatch && !this.skywayBoss.active && !this.state.upgradeModeActive) {
            this.skywayBossDeferredByCatch = false;
            this.startSkywayBoss();
          }
        }
      } else if (enc.phase === 'FLEEING') {
        if (enc.phaseTimerMs >= 600) {
          this.resetCatchEncounter();
          this.catchPostCooldownMs = GAME_RULES.CAPTURE_POST_END_COOLDOWN_MS;
          if (this.skywayBossDeferredByCatch && !this.skywayBoss.active && !this.state.upgradeModeActive) {
            this.skywayBossDeferredByCatch = false;
            this.startSkywayBoss();
          }
        }
      }
    }
  }

  private handleBossArenaExit(res: BossArenaResult): void {
    if (res.won) {
      this.state.completeChallenge('bossBreaker', this.canopyHollowPos.x, this.canopyHollowPos.y);
      this.state.awardTopLanesComplete(this.canopyHollowPos.x, this.canopyHollowPos.y);
    } else if (res.resetByDrains) {
      this.state.showBanner(
        `${res.config.bossName} RESET!`,
        '3 DRAINS - FULL HP',
        '#FFFFFF',
        '#D94B5A',
        2100,
      );
    }
    this.hollowCooldownMs = 1500;
    Matter.Body.setPosition(this.ball, {
      x: this.canopyHollowPos.x - 16,
      y: this.canopyHollowPos.y + 18,
    });
    Matter.Body.setVelocity(this.ball, { x: -5.2, y: 6.0 });
    this.state.ballSaverRemainingMs = Math.max(
      this.state.ballSaverRemainingMs,
      res.won ? res.config.victoryBallSaverMs : res.config.timeoutBallSaverMs,
    );
  }

  private getFlipperUpNormal(side: 'left' | 'right', angle: number): Vec2 {
    if (side === 'left') {
      return { x: Math.sin(angle), y: -Math.cos(angle) };
    }
    return { x: -Math.sin(angle), y: Math.cos(angle) };
  }

  private projectPointOnFlipper(
    f: GrassFlipper,
    angle: number,
    px: number,
    py: number,
  ): { cx: number; cy: number; t: number; rawT: number } {
    const reach = f.length - f.thickness;
    const dirX = Math.cos(angle);
    const dirY = Math.sin(angle);
    const relX = px - f.pivotX;
    const relY = py - f.pivotY;
    const rawT = reach > 0 ? (relX * dirX + relY * dirY) / reach : 0;
    const t = Math.max(0, Math.min(1, rawT));
    return {
      cx: f.pivotX + dirX * (t * reach),
      cy: f.pivotY + dirY * (t * reach),
      t,
      rawT,
    };
  }

  private applyFlipperShotVelocity(
    ballBody: Matter.Body,
    f: GrassFlipper,
    hitT: number,
    hitAngle: number,
    delta: number,
  ): void {
    this.lastFlipperStrikeMs.set(`${f.body.label}:${ballBody.id}`, this.elapsedMs);
    this.lastFlipperBodyStrikeMs.set(f.body.label, this.elapsedMs);
    f.body.collisionFilter.mask = 0;

    const isUpper = f.body.label.includes('upper');
    const clampedT = Math.max(0, Math.min(1, hitT));
    const swingSpan = f.activeAngle - f.restAngle || 1;
    const swingFrac = Math.max(0, Math.min(1, (hitAngle - f.restAngle) / swingSpan));
    const timingBiasDeg = (swingFrac - 0.5) * 2.4;

    let aimDeg: number;
    if (!isUpper) {
      const magDeg = -6 + clampedT * 40 + timingBiasDeg;
      aimDeg =
        f.side === 'left'
          ? Math.max(-8, Math.min(34, magDeg))
          : Math.max(-34, Math.min(8, -magDeg));
    } else if (f.side === 'left') {
      aimDeg = Math.max(0, Math.min(52, clampedT * 52 + timingBiasDeg));
    } else {
      aimDeg = Math.max(-42, Math.min(4, 4 - clampedT * 46 - timingBiasDeg));
    }

    const aimRad = aimDeg * DEG_TO_RAD;
    const leverRatio = Math.max(0.22, clampedT);
    const stageComp = Math.min(1.85, 1 / Math.max(0.5, this.state.getBallSpeedScale()));
    const normalizedDelta = Math.abs(delta) / stageComp;
    const speedFactor = Math.max(0.75, Math.min(1.08, normalizedDelta / 0.35));
    const kickMag = (12.1 + leverRatio * 5.0) * speedFactor * this.state.getBallShotScale();

    Matter.Body.setVelocity(ballBody, {
      x: Math.sin(aimRad) * kickMag,
      y: -Math.cos(aimRad) * kickMag,
    });
    this.triggerHaptic(15);
    this.camera.triggerShake(1, 65);
  }

  private stepFlipper(f: GrassFlipper, fixedDtMs: number, speedScale: number): void {
    if (f.phaseFlashMs && f.phaseFlashMs > 0) {
      f.phaseFlashMs = Math.max(0, f.phaseFlashMs - fixedDtMs);
    }
    const active = f.pressed && !this.state.isTilted;
    const targetAngle = active ? f.activeAngle : f.restAngle;
    const stageComp = Math.min(1.85, 1 / Math.max(0.5, speedScale));
    const stepScale = fixedDtMs / (1000 / 120);
    const maxStep =
      (active ? this.tuning.flipperUpSpeedRad : FLIPPER_CONFIG.returnSpeedRad) *
      stageComp *
      stepScale;

    const prevAngle = f.currentAngle;
    f.prevAngle = prevAngle;
    const diff = targetAngle - prevAngle;
    const delta = Math.abs(diff) <= maxStep ? diff : Math.sign(diff) * maxStep;

    const nextAngle = prevAngle + delta;
    f.currentAngle = nextAngle;
    f.angularVelocity = delta;

    const bodyOffset = f.length * 0.5 - f.thickness * 0.5;
    Matter.Body.setPosition(f.body, {
      x: f.pivotX + Math.cos(nextAngle) * bodyOffset,
      y: f.pivotY + Math.sin(nextAngle) * bodyOffset,
    });
    Matter.Body.setAngle(f.body, nextAngle);
    Matter.Body.setAngularVelocity(f.body, delta);

    const prevBodyStrike = this.lastFlipperBodyStrikeMs.get(f.body.label) ?? -Infinity;
    const inLaunchGrace = this.elapsedMs - prevBodyStrike < 45;
    f.body.collisionFilter.mask =
      f.isVirtualOneWay || inLaunchGrace ? 0 : COLLISION_CATEGORY.BALL;

    // Pre-step sub-stepped swept capsule strike for fast-rising blades
    if (this.sunbeamLaunch.active || Math.abs(delta) < 0.0005 || inLaunchGrace) return;
    const isRising =
      (f.side === 'left' && delta < -0.001) ||
      (f.side === 'right' && delta > 0.001);
    if (!isRising) return;

    const reach = f.length - f.thickness;
    const minDist = BALL_CONFIG.radius + f.thickness * 0.5;
    const subSteps = Math.max(2, Math.ceil(Math.abs(delta) / 0.04));

    for (const inst of this.balls) {
      const b = inst.body;
      if (this.isBallRidingOrTunneling(b.id)) continue;
      if (
        this.catchEncounter.capturedBallId === b.id ||
        this.petalRoulette.capturedBallId === b.id
      ) {
        continue;
      }
      if (b.position.x > 316 && b.position.y > 190) continue;

      const prevBallStrike =
        this.lastFlipperStrikeMs.get(`${f.body.label}:${b.id}`) ?? -Infinity;
      if (this.elapsedMs - prevBallStrike < 95) continue;

      const bx = b.position.x;
      const by = b.position.y;
      if (Math.hypot(bx - f.pivotX, by - f.pivotY) > reach + minDist + 6) continue;

      const prevUp = this.getFlipperUpNormal(f.side, prevAngle);
      const prevProj = this.projectPointOnFlipper(f, prevAngle, bx, by);
      const prevSignedDist = (bx - prevProj.cx) * prevUp.x + (by - prevProj.cy) * prevUp.y;
      if (f.isVirtualOneWay) {
        if (prevSignedDist < 0 || (b.velocity.y < -0.8 && prevSignedDist < minDist * 0.45)) {
          f.phaseFlashMs = Math.max(f.phaseFlashMs ?? 0, 150);
          continue;
        }
      } else if (prevSignedDist < -f.thickness * 0.35) {
        continue;
      }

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
      const clampedPushX = Math.max(
        12 + BALL_CONFIG.radius + 0.5,
        Math.min(310 - BALL_CONFIG.radius - 0.5, finalCx + finalUp.x * pushDist),
      );
      Matter.Body.setPosition(b, {
        x: clampedPushX,
        y: finalCy + finalUp.y * pushDist,
      });
      this.applyFlipperShotVelocity(b, f, hitT, hitAngle, delta);
    }
  }

  private guardBallAgainstFlipper(inst: GrassBallInstance, f: GrassFlipper): void {
    const b = inst.body;
    if (this.isBallRidingOrTunneling(b.id)) return;
    if (
      this.catchEncounter.capturedBallId === b.id ||
      this.petalRoulette.capturedBallId === b.id
    ) {
      return;
    }

    const prevStrike =
      this.lastFlipperStrikeMs.get(`${f.body.label}:${b.id}`) ?? -Infinity;
    if (this.elapsedMs - prevStrike < 55) return;

    const reach = f.length - f.thickness;
    const minDist = BALL_CONFIG.radius + f.thickness * 0.5;
    const bx = b.position.x;
    const by = b.position.y;
    if (Math.hypot(bx - f.pivotX, by - f.pivotY) > reach + minDist + 14) return;

    const a = f.currentAngle;
    const prevA = f.prevAngle ?? a;
    const up = this.getFlipperUpNormal(f.side, a);
    const prevUp = this.getFlipperUpNormal(f.side, prevA);
    const prevProj = this.projectPointOnFlipper(f, prevA, inst.prevX, inst.prevY);
    const currProj = this.projectPointOnFlipper(f, a, bx, by);

    const prevSigned = (inst.prevX - prevProj.cx) * prevUp.x + (inst.prevY - prevProj.cy) * prevUp.y;
    const currSigned = (bx - currProj.cx) * up.x + (by - currProj.cy) * up.y;
    const currDist = Math.hypot(bx - currProj.cx, by - currProj.cy);

    if (f.isVirtualOneWay) {
      const sweptThrough =
        prevSigned >= 0 && currSigned < minDist && currProj.rawT > 0.02 && currProj.rawT < 0.99;
      if (currDist >= minDist && !sweptThrough) return;

      const comingFromBelow =
        prevSigned < 0 ||
        (currSigned < 0 && !sweptThrough) ||
        (b.velocity.y < -0.8 && prevSigned < minDist * 0.45);
      if (comingFromBelow) {
        f.phaseFlashMs = Math.max(f.phaseFlashMs ?? 0, 150);
        return;
      }
    } else {
      const crossedTop =
        prevSigned >= -1 && currSigned < minDist && currProj.rawT >= -0.18 && currProj.rawT <= 1.05;
      const deeplyEmbedded =
        currDist < minDist - 0.5 &&
        prevSigned >= -2 &&
        currProj.rawT >= -0.18 &&
        currProj.rawT <= 1.05;
      if (!crossedTop && !deeplyEmbedded) return;
    }

    // Project cleanly onto top striking face
    Matter.Body.setPosition(b, {
      x: currProj.cx + up.x * (minDist + 0.3),
      y: currProj.cy + up.y * (minDist + 0.3),
    });

    const isSwingingUp =
      (f.side === 'left' && f.angularVelocity < -0.001) ||
      (f.side === 'right' && f.angularVelocity > 0.001);
    if (isSwingingUp) {
      this.applyFlipperShotVelocity(b, f, currProj.t, a, f.angularVelocity);
      return;
    }

    const vel = Matter.Body.getVelocity(b);
    const vn = vel.x * up.x + vel.y * up.y;
    if (vn < 0) {
      const isHeldCradle = f.pressed && Math.abs(f.angularVelocity) < 0.02;
      const isGentleRoll = !f.pressed && Math.abs(vn) < 5.5;
      const restitution = isHeldCradle ? 0.12 : isGentleRoll ? 0.22 : FLIPPER_CONFIG.restitution;
      const tx = -up.y;
      const ty = up.x;
      const vt = vel.x * tx + vel.y * ty;
      const nextVt = isHeldCradle ? vt * 0.84 : vt;
      const nextVn = -vn * restitution;
      Matter.Body.setVelocity(b, {
        x: tx * nextVt + up.x * nextVn,
        y: ty * nextVt + up.y * nextVn,
      });
    }
  }

  step(fixedDtMs: number): void {
    this.elapsedMs += fixedDtMs;

    if (this.state.phase === 'ITEM_SHOP' || this.state.phase === 'PAUSED') {
      return;
    }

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

    const dtSec = fixedDtMs / 1000;
    const speedScale = this.state.phase === 'PLAYING' ? this.state.getBallSpeedScale() : 1;

    for (let i = 0; i < 3; i++) {
      this.bumperCooldownMs[i] = Math.max(0, this.bumperCooldownMs[i] - fixedDtMs);
      this.bumpers[i].flashMs = Math.max(0, this.bumpers[i].flashMs - fixedDtMs);
    }
    for (let i = 0; i < 4; i++) {
      this.topLaneDebounceMs[i] = Math.max(0, this.topLaneDebounceMs[i] - fixedDtMs);
      this.topLanes[i].flashMs = Math.max(0, this.topLanes[i].flashMs - fixedDtMs);
      this.bottomLaneDebounceMs[i] = Math.max(0, this.bottomLaneDebounceMs[i] - fixedDtMs);
      this.bottomLanes[i].flashMs = Math.max(0, this.bottomLanes[i].flashMs - fixedDtMs);
    }
    for (const s of this.slingshots) s.flashMs = Math.max(0, s.flashMs - fixedDtMs);
    this.slingshotCooldownMs.left = Math.max(0, this.slingshotCooldownMs.left - fixedDtMs);
    this.slingshotCooldownMs.right = Math.max(0, this.slingshotCooldownMs.right - fixedDtMs);
    this.hollowCooldownMs = Math.max(0, this.hollowCooldownMs - fixedDtMs);
    this.nudgeCooldownMs = Math.max(0, this.nudgeCooldownMs - fixedDtMs);
    this.mockSelectorSwitchFlashMs = Math.max(0, this.mockSelectorSwitchFlashMs - fixedDtMs);
    this.hollowFlashMs = Math.max(0, this.hollowFlashMs - fixedDtMs);
    this.martCooldownMs = Math.max(0, this.martCooldownMs - fixedDtMs);
    this.martRoofSpringCooldownMs = Math.max(0, this.martRoofSpringCooldownMs - fixedDtMs);
    this.martPostExitCooldownMs = Math.max(0, this.martPostExitCooldownMs - fixedDtMs);
    this.catchPostCooldownMs = Math.max(0, this.catchPostCooldownMs - fixedDtMs);
    this.martFlashMs = Math.max(0, this.martFlashMs - fixedDtMs);
    this.vineRampFlashMs = Math.max(0, this.vineRampFlashMs - fixedDtMs);
    this.vineBridgeFlashMs = Math.max(0, this.vineBridgeFlashMs - fixedDtMs);
    this.trellisFlashMs = Math.max(0, this.trellisFlashMs - fixedDtMs);
    if (this.solarPrism.windowMs > 0) {
      this.solarPrism.windowMs = Math.max(0, this.solarPrism.windowMs - fixedDtMs);
      if (this.solarPrism.windowMs === 0) this.solarPrism.primedLane = 'none';
    }
    this.solarPrism.bloomFlashMs = Math.max(0, this.solarPrism.bloomFlashMs - fixedDtMs);
    this.centerPinFlashMs = Math.max(0, this.centerPinFlashMs - fixedDtMs);
    for (const [ballId, cd] of this.rootTunnelCooldownByBallId.entries()) {
      const next = cd - fixedDtMs;
      if (next <= 0) this.rootTunnelCooldownByBallId.delete(ballId);
      else this.rootTunnelCooldownByBallId.set(ballId, next);
    }
    this.rootTunnel.entryFlashMs = Math.max(0, this.rootTunnel.entryFlashMs - fixedDtMs);
    this.rootTunnel.exitFlashMs = Math.max(0, this.rootTunnel.exitFlashMs - fixedDtMs);
    this.growthPedestalCooldownMs = Math.max(0, this.growthPedestalCooldownMs - fixedDtMs);
    this.growthPedestal.flashMs = Math.max(0, this.growthPedestal.flashMs - fixedDtMs);
    this.growthPedestal.upgradeFlashMs = Math.max(0, this.growthPedestal.upgradeFlashMs - fixedDtMs);
    for (const stone of this.growthPedestal.leafStones) {
      stone.flashMs = Math.max(0, stone.flashMs - fixedDtMs);
    }
    for (const [ballId, cd] of this.rampCooldownByBallId.entries()) {
      const next = cd - fixedDtMs;
      if (next <= 0) this.rampCooldownByBallId.delete(ballId);
      else this.rampCooldownByBallId.set(ballId, next);
    }
    this.kickbackCooldownMs.left = Math.max(0, this.kickbackCooldownMs.left - fixedDtMs);
    this.kickbackCooldownMs.right = Math.max(0, this.kickbackCooldownMs.right - fixedDtMs);
    this.leftKickbackFlashMs = Math.max(0, this.leftKickbackFlashMs - fixedDtMs);
    this.rightKickbackFlashMs = Math.max(0, this.rightKickbackFlashMs - fixedDtMs);
    this.kickbackUpgradeFlashMs = Math.max(0, this.kickbackUpgradeFlashMs - fixedDtMs);
    this.vineKickerCooldownMs = Math.max(0, this.vineKickerCooldownMs - fixedDtMs);
    this.centerNodeCooldownMs = Math.max(0, this.centerNodeCooldownMs - fixedDtMs);
    this.centerNodeWallCooldownMs.left = Math.max(0, this.centerNodeWallCooldownMs.left - fixedDtMs);
    this.centerNodeWallCooldownMs.right = Math.max(0, this.centerNodeWallCooldownMs.right - fixedDtMs);
    this.centerNodeWallFlashMs.left = Math.max(0, this.centerNodeWallFlashMs.left - fixedDtMs);
    this.centerNodeWallFlashMs.right = Math.max(0, this.centerNodeWallFlashMs.right - fixedDtMs);
    this.vineKickerFlashMs = Math.max(0, this.vineKickerFlashMs - fixedDtMs);
    this.plungerRecoil = Math.max(0, this.plungerRecoil - dtSec * 4.5);
    this.updateBallSaverAutoLaunch(fixedDtMs);
    if (this.plungerIsDragging) {
      const stiffnessFollow = 1 - Math.exp(-26 * dtSec);
      this.plungerVisualPull += (this.plungerPullRatio - this.plungerVisualPull) * stiffnessFollow;
      this.syncPlungerTipBody();
    } else if (
      Math.abs(this.plungerVisualPull) > 0.002 ||
      Math.abs(this.plungerSpringVelocity) > 0.01
    ) {
      const k = 340;
      const damping = 13.5;
      const accel = -k * this.plungerVisualPull - damping * this.plungerSpringVelocity;
      this.plungerSpringVelocity += accel * dtSec;
      this.plungerVisualPull += this.plungerSpringVelocity * dtSec;
      if (this.plungerVisualPull < -0.14) {
        this.plungerVisualPull = -0.14;
        this.plungerSpringVelocity *= -0.35;
      }
    } else {
      this.plungerVisualPull = 0;
      this.plungerSpringVelocity = 0;
    }

    if (this.dropBankResetTimerMs > 0) {
      this.dropBankResetTimerMs -= fixedDtMs;
      if (this.dropBankResetTimerMs <= 0) this.resetDropBank(true);
    }
    for (const dt of this.dropTargets) dt.flashMs = Math.max(0, dt.flashMs - fixedDtMs);

    for (let i = this.sporeBursts.length - 1; i >= 0; i--) {
      const p = this.sporeBursts[i];
      p.lifeMs -= fixedDtMs;
      p.x += p.vx * dtSec;
      p.y += p.vy * dtSec;
      p.vx *= 0.96;
      p.vy *= 0.96;
      if (p.lifeMs <= 0) this.sporeBursts.splice(i, 1);
    }

    this.spinnerAngle += this.spinnerAngVel * dtSec;
    this.spinnerAngVel *= Math.pow(0.28, dtSec);
    if (this.spinnerAngVel < 0.05) this.spinnerAngVel = 0;

    this.stepFlipper(this.leftFlipper, fixedDtMs, speedScale);
    this.stepFlipper(this.rightFlipper, fixedDtMs, speedScale);
    this.stepFlipper(this.upperLeftFlipper, fixedDtMs, speedScale);
    this.stepFlipper(this.upperRightFlipper, fixedDtMs, speedScale);

    if (this.sunbeamLaunch.active) {
      this.stepSunbeamLaunch(fixedDtMs);
      return;
    }

    if (this.activeRampRides.length > 0) {
      this.stepRampRides(fixedDtMs);
    }

    if (this.rootTunnel.active) {
      this.stepRootTunnel(fixedDtMs);
    }

    this.stepPetalRoulette(fixedDtMs);

    for (const inst of this.balls) {
      inst.prevX = inst.body.position.x;
      inst.prevY = inst.body.position.y;
    }

    // main.ts already scales accumulator by speedScale (no double slow-motion)
    Matter.Engine.update(this.engine, fixedDtMs);

    // Restore plunger tip to resting height once launching ball clears above it
    if (!this.plungerIsDragging && this.ball.position.y < this.plungerRestingY - 22) {
      if (this.plungerTipBody.position.y > this.plungerRestingY + 7) {
        Matter.Body.setPosition(this.plungerTipBody, {
          x: this.plungerCenterX,
          y: this.plungerRestingY + 6,
        });
      }
    }

    // One-way Leaf Shooter Gate: latches shut permanently once ball exits shooter chute (never re-opens during active play)
    const bPos = this.ball.position;
    if (this.plungerGateOpen && bPos.x < 306) {
      this.plungerGateOpen = false;
      this.plungerGateBody.collisionFilter.mask = COLLISION_CATEGORY.BALL;
    }
    this.plungerGateAnim += ((this.plungerGateOpen ? 1 : 0) - this.plungerGateAnim) * Math.min(1, dtSec * 14);

    // Clear weak-pull launch tracking once the ball leaves the plunger chute into the main playfield
    if (this.rescueBoost.hasLaunchedThisBall && !this.isBallInPlungerLane() && bPos.x < 306) {
      this.rescueBoost.hasLaunchedThisBall = false;
    }

    // Weak-pull mid-air X-Ramp chute rescue
    if (this.rescueBoost.hasLaunchedThisBall && this.isBallInPlungerLane()) {
      if (bPos.y < this.rescueBoost.minYSeen) this.rescueBoost.minYSeen = bPos.y;
      if (this.ball.velocity.y > 0.5 && this.rescueBoost.minYSeen < 720) {
        this.rescueBoost.peakReached = true;
        if (!this.rescueBoost.projectileActive && bPos.y < 740) {
          this.rescueBoost.armed = true;
        }
      }
      if (bPos.y > 756) {
        this.rescueBoost.armed = false;
      }
    } else {
      this.rescueBoost.armed = false;
    }

    if (this.rescueBoost.projectileActive) {
      this.rescueBoost.projY += this.rescueBoost.projVy * dtSec * 60;
      if (Math.abs(this.rescueBoost.projY - bPos.y) < 26 && this.isBallInPlungerLane()) {
        this.rescueBoost.projectileActive = false;
        this.rescueBoost.interceptBurstMs = 420;
        this.rescueBoost.burstX = bPos.x;
        this.rescueBoost.burstY = bPos.y;
        Matter.Body.setVelocity(this.ball, { x: 0, y: -21.5 });
        this.camera.triggerShake(2, 120);
        this.spawnSporeBurst(bPos.x, bPos.y, '#8CE673', 10);
        this.state.showBanner('X-RAMP!', 'MID-AIR CHUTE BOOST!', PALETTE.WHITE, '#8CE673', 1600);
      } else if (this.rescueBoost.projY < 140) {
        this.rescueBoost.projectileActive = false;
      }
    }
    this.rescueBoost.interceptBurstMs = Math.max(0, this.rescueBoost.interceptBurstMs - fixedDtMs);
    this.rescueBoost.flashMs = Math.max(0, this.rescueBoost.flashMs - fixedDtMs);

    const approachDamper = this.state.getApproachDamper();
    const drainedIndices: number[] = [];
    for (let i = 0; i < this.balls.length; i++) {
      const inst = this.balls[i];
      if (
        this.catchEncounter.capturedBallId !== null &&
        inst.body.id === this.catchEncounter.capturedBallId
      ) {
        continue;
      }
      if (this.isBallRidingOrTunneling(inst.body.id)) {
        continue;
      }
      const body = inst.body;
      // Multiball-safe anti-tunneling guard for the closed one-way chute gate
      if (
        !this.plungerGateOpen &&
        body.position.x > 312 &&
        body.position.y > 150 &&
        body.position.y < 230
      ) {
        Matter.Body.setPosition(body, { x: 304, y: body.position.y });
        Matter.Body.setVelocity(body, {
          x: -Math.max(3.5, Math.abs(body.velocity.x)),
          y: body.velocity.y,
        });
      }
      const vx = body.velocity.x;
      const vy = body.velocity.y;
      const speed = Math.hypot(vx, vy);

      // Lower-playfield approach damper for deliberate shots (vertical-only)
      if (body.position.y > approachDamper.triggerY && vy > approachDamper.maxVy && body.position.x < 312) {
        Matter.Body.setVelocity(body, { x: vx, y: vy * approachDamper.damping });
      }
      if (speed > BALL_CONFIG.maxSpeed) {
        const s = BALL_CONFIG.maxSpeed / speed;
        Matter.Body.setVelocity(body, { x: vx * s, y: vy * s });
      }

      this.guardBallAgainstFlipper(inst, this.leftFlipper);
      this.guardBallAgainstFlipper(inst, this.rightFlipper);
      this.guardBallAgainstFlipper(inst, this.upperLeftFlipper);
      this.guardBallAgainstFlipper(inst, this.upperRightFlipper);

      // Canopy Hollow strict direct scoop capture (aimed shots only; no magnetic funnel pull)
      if (
        this.hollowCooldownMs <= 0 &&
        !this.bossArena.isActive() &&
        !this.state.isTilted &&
        body.position.x < 306 &&
        this.petalRoulette.capturedBallId !== body.id
      ) {
        const hdx = this.canopyHollowPos.x - body.position.x;
        const hdy = this.canopyHollowPos.y - body.position.y;
        const hDist = Math.hypot(hdx, hdy);
        if (hDist <= this.canopyHollowPos.radius + 1.5) {
          this.triggerCanopyHollowScoop(body);
          if (this.bossArena.isActive()) break;
        }
      }

      // Stage 2 Growth Pedestal Leaf Stone pickup check (18px radius)
      if (
        this.growthPedestal.stage === 2 &&
        !this.skywayBoss.active &&
        this.petalRoulette.capturedBallId !== body.id &&
        !(body.position.x > 316 && body.position.y > 190)
      ) {
        for (const stone of this.growthPedestal.leafStones) {
          if (stone.collected) continue;
          if (Math.hypot(body.position.x - stone.x, body.position.y - stone.y) < 18) {
            this.collectLeafStone(stone);
          }
        }
      }

      const moveDx = body.position.x - inst.prevX;
      const moveDy = body.position.y - inst.prevY;
      const currSpeed = Math.hypot(body.velocity.x, body.velocity.y);
      const isScripted =
        this.petalRoulette.capturedBallId === body.id ||
        this.activeRampRides.some((r) => r.ballId === body.id) ||
        (this.rootTunnel.active && this.rootTunnel.ballId === body.id);
      if (!isScripted) {
        stepBallRoll(inst.roll, moveDx, moveDy, BALL_CONFIG.radius, currSpeed);
      }

      if (body.position.y > WORLD_HEIGHT + 24) {
        drainedIndices.push(i);
      }
    }

    this.lastStepSpeed = Math.hypot(this.ball.velocity.x, this.ball.velocity.y);
    this.stepBossAndCatchEncounters(fixedDtMs);

    if (drainedIndices.length > 0) {
      for (let k = drainedIndices.length - 1; k >= 0; k--) {
        const idx = drainedIndices[k];
        if (this.balls.length > 1) {
          const drainedId = this.balls[idx].body.id;
          this.activeRampRides = this.activeRampRides.filter((r) => r.ballId !== drainedId);
          this.rampCooldownByBallId.delete(drainedId);
          this.rootTunnelCooldownByBallId.delete(drainedId);
          if (this.cameraFocusBallId === drainedId) {
            this.cameraFocusBallId = null;
          }
          if (this.rootTunnel.active && this.rootTunnel.ballId === drainedId) {
            this.rootTunnel.active = false;
            this.rootTunnel.ballId = null;
            this.rootTunnel.progress = 0;
          }
          this.syncRampRideMirror();
          Matter.Composite.remove(this.world, this.balls[idx].body);
          this.balls.splice(idx, 1);
          this.ball = this.balls[0].body;
        } else {
          this.handleLastBallDrain();
        }
      }
    }
  }

  private stepSunbeamLaunch(fixedDtMs: number): void {
    const sun = this.sunbeamLaunch;
    sun.timerMs += fixedDtMs;
    const target = this.topLanes[sun.targetLane];

    if (sun.stage === 'entry') {
      const t = Math.min(1, sun.timerMs / 180);
      const x = sun.startX + (180 - sun.startX) * t;
      const y = sun.startY + (36 - sun.startY) * t;
      if (this.balls[0]) {
        stepBallRoll(
          this.balls[0].roll,
          x - this.ball.position.x,
          y - this.ball.position.y,
          BALL_CONFIG.radius,
        );
      }
      Matter.Body.setPosition(this.ball, { x, y });
      Matter.Body.setVelocity(this.ball, { x: 0, y: 0 });
      sun.ballScale = 1 - 0.24 * t;
      if (t >= 1) {
        sun.stage = 'bloom';
        sun.timerMs = 0;
        this.camera.triggerShake(1.4, 90);
      }
    } else if (sun.stage === 'bloom') {
      Matter.Body.setPosition(this.ball, { x: 180, y: 36 });
      sun.ballScale = 0.76;
      if (sun.timerMs >= 240) {
        sun.stage = 'exit';
        sun.timerMs = 0;
        this.spawnSporeBurst(180, 36, '#F2C94C', 8);
      }
    } else {
      const t = Math.min(1, sun.timerMs / 110);
      const x = 180 + (target.x - 180) * t;
      const y = 36 + (target.y - 36) * t;
      if (this.balls[0]) {
        stepBallRoll(
          this.balls[0].roll,
          x - this.ball.position.x,
          y - this.ball.position.y,
          BALL_CONFIG.radius,
        );
      }
      Matter.Body.setPosition(this.ball, { x, y });
      sun.ballScale = 0.76 + 0.24 * t;
      if (t >= 1) {
        sun.active = false;
        sun.ballScale = 1;
        Matter.Body.setVelocity(this.ball, { x: (target.x - 180) * 0.04, y: 4.8 });
      }
    }
  }

  private stepRampRides(fixedDtMs: number): void {
    for (let r = this.activeRampRides.length - 1; r >= 0; r--) {
      const ride = this.activeRampRides[r];
      const inst = this.balls.find((b) => b.body.id === ride.ballId);
      if (!inst) {
        this.activeRampRides.splice(r, 1);
        continue;
      }
      const pts =
        ride.type === 'skyway'
          ? this.skywayPoints
          : ride.type === 'vineLR'
            ? this.vineBridgeLRPoints
            : this.sunbeamTrellisRLPoints;
      const speed = ride.type === 'skyway' ? 0.0018 : 0.0016;
      ride.progress = Math.min(1, ride.progress + fixedDtMs * speed);

      const idxF = ride.progress * (pts.length - 1);
      const i0 = Math.floor(idxF);
      const i1 = Math.min(pts.length - 1, i0 + 1);
      const frac = idxF - i0;
      const x = pts[i0].x + (pts[i1].x - pts[i0].x) * frac;
      const y = pts[i0].y + (pts[i1].y - pts[i0].y) * frac;
      const dx = x - inst.prevX;
      const dy = y - inst.prevY;
      stepBallRoll(inst.roll, dx, dy, BALL_CONFIG.radius);
      Matter.Body.setPosition(inst.body, { x, y });
      Matter.Body.setVelocity(inst.body, { x: 0, y: 0 });
      inst.prevX = x;
      inst.prevY = y;

      if (ride.progress >= 1) {
        inst.body.collisionFilter.mask = BALL_COLLISION_MASK;
        if (ride.type === 'skyway') {
          Matter.Body.setVelocity(inst.body, {
            x: -1.6 + (Math.random() - 0.5) * 4.4,
            y: 2.4,
          });
        } else if (ride.type === 'vineLR') {
          Matter.Body.setVelocity(inst.body, {
            x: 1.6 + (Math.random() - 0.5) * 1.4,
            y: -(9.8 + Math.random() * 1.2),
          });
          this.spawnSporeBurst(x, y, '#8CE673', 6);
        } else {
          Matter.Body.setVelocity(inst.body, {
            x: -(1.6 + (Math.random() - 0.5) * 1.4),
            y: -(9.8 + Math.random() * 1.2),
          });
          this.spawnSporeBurst(x, y, '#F2C94C', 6);
        }
        this.activeRampRides.splice(r, 1);
      }
    }
    this.syncRampRideMirror();
  }

  private stepRootTunnel(fixedDtMs: number): void {
    const rt = this.rootTunnel;
    if (!rt.active || rt.ballId === null) return;
    const inst = this.balls.find((b) => b.body.id === rt.ballId);
    if (!inst) {
      rt.active = false;
      rt.ballId = null;
      rt.progress = 0;
      return;
    }

    rt.progress = Math.min(1, rt.progress + fixedDtMs / 520);
    const pts = this.rootTunnelPoints;
    const idxF = rt.progress * (pts.length - 1);
    const i0 = Math.floor(idxF);
    const i1 = Math.min(pts.length - 1, i0 + 1);
    const frac = idxF - i0;
    const x = pts[i0].x + (pts[i1].x - pts[i0].x) * frac;
    const y = pts[i0].y + (pts[i1].y - pts[i0].y) * frac;
    rt.orbX = x;
    rt.orbY = y;
    stepBallRoll(inst.roll, x - inst.prevX, y - inst.prevY, BALL_CONFIG.radius);
    Matter.Body.setPosition(inst.body, { x, y });
    Matter.Body.setVelocity(inst.body, { x: 0, y: 0 });
    inst.prevX = x;
    inst.prevY = y;

    if (rt.progress >= 1) {
      inst.body.collisionFilter.mask = BALL_COLLISION_MASK;
      this.rootTunnelCooldownByBallId.set(inst.body.id, 2500);
      Matter.Body.setPosition(inst.body, {
        x: this.rootTunnelExitPos.x,
        y: this.rootTunnelExitPos.y,
      });
      // Always launch upward toward L-E-A-F rollovers with natural spread between rollover drops & BloomCap/Hollow ricochets
      const vx = 0.2 + Math.random() * 2.6; // [+0.2, +2.8]
      const vy = -(13.4 + Math.random() * 2.8); // [-16.2, -13.4]
      Matter.Body.setVelocity(inst.body, { x: vx, y: vy });
      inst.prevX = this.rootTunnelExitPos.x;
      inst.prevY = this.rootTunnelExitPos.y;
      rt.active = false;
      rt.ballId = null;
      rt.progress = 0;
      rt.exitFlashMs = 500;
      this.spawnSporeBurst(this.rootTunnelExitPos.x, this.rootTunnelExitPos.y, '#8CE673', 10);
      this.audio.playWhirlpoolSpit();
      this.triggerHaptic(16);
      this.camera.triggerShake(1.4, 85);
      if (!this.martUnlocked && this.martPostExitCooldownMs <= 0) {
        this.martUnlocked = true;
        this.martDoorHits = 0;
        this.state.itemShopOpen = true;
        this.martFlashMs = 500;
        this.state.showBanner(
          'RANGE ARMORY UNLOCKED!',
          'AIM FRONT DOOR 3X TO ENTER!',
          PALETTE.WHITE,
          '#F2C94C',
          1800,
        );
      }
    }
  }

  private updateBallSaverAutoLaunch(fixedDtMs: number): void {
    if (this.ballSaverAutoLaunchMs <= 0) return;
    if (!this.isBallInPlungerLane()) {
      this.ballSaverAutoLaunchMs = 0;
      this.plungerPullRatio = 0;
      return;
    }
    this.ballSaverAutoLaunchMs = Math.max(0, this.ballSaverAutoLaunchMs - fixedDtMs);
    const power = GAME_RULES.BALL_SAVER_AUTO_LAUNCH_POWER;
    const seatY = this.plungerRestingY - BALL_CONFIG.radius - 1;
    if (this.ballSaverAutoLaunchMs > 0) {
      const progress = 1 - this.ballSaverAutoLaunchMs / GAME_RULES.BALL_SAVER_AUTO_LAUNCH_MS;
      const pull = Math.min(1, progress * 1.15) * power;
      this.plungerPullRatio = pull;
      this.plungerVisualPull = pull;
      this.plungerSpringVelocity = 0;
      this.syncPlungerTipBody();
      Matter.Body.setPosition(this.ball, {
        x: this.plungerCenterX,
        y: seatY + pull * 24,
      });
      Matter.Body.setVelocity(this.ball, { x: 0, y: 0 });
      return;
    }

    this.plungerPullRatio = 0;
    this.plungerRecoil = 1;
    this.plungerSpringVelocity = -(11.5 + power * 15.0);
    this.plungerGateOpen = true;
    this.plungerGateBody.collisionFilter.mask = 0;
    Matter.Body.setPosition(this.ball, {
      x: this.plungerCenterX,
      y: Math.min(seatY, this.plungerRestingY - BALL_CONFIG.radius - 1.5),
    });
    Matter.Body.setPosition(this.plungerTipBody, {
      x: this.plungerCenterX,
      y: this.plungerRestingY + 6 + this.plungerMaxPullPx + 10,
    });
    const variance = 1 + (Math.random() - 0.5) * 0.03;
    const impulse = Math.min(BALL_CONFIG.maxSpeed, (10.2 + power * 12.6) * variance);
    Matter.Body.setVelocity(this.ball, { x: 0, y: -impulse });
    this.rescueBoost.hasLaunchedThisBall = true;
    this.rescueBoost.peakReached = false;
    this.rescueBoost.minYSeen = this.ball.position.y;
    this.rescueBoost.armed = false;
    this.audio.playPlungerLaunch(power);
    this.camera.triggerShake(1.5, 75);
    this.triggerHaptic(18);
    this.state.phase = 'PLAYING';
  }

  private handleLastBallDrain(): void {
    if (this.state.canSaveBall()) {
      this.audio.playBallSaved();
      this.camera.triggerShake(1.5, 95);
      this.triggerHaptic(20);
      this.state.showBanner('BALL SAVED!', 'RANGE AUTO-LAUNCH!', PALETTE.WHITE, '#48C26A', 1600);
      this.spawnBallInPlunger();
      this.state.phase = 'PLAYING';
      this.ballSaverAutoLaunchMs = GAME_RULES.BALL_SAVER_AUTO_LAUNCH_MS;
      return;
    }

    this.bottomLanes.forEach((l) => (l.lit = false));
    this.martUnlocked = false;
    this.martDoorHits = 0;
    this.state.itemShopOpen = false;
    this.activeRampRides = [];
    this.rampCooldownByBallId.clear();
    this.syncRampRideMirror();
    this.rootTunnel.active = false;
    this.rootTunnel.ballId = null;
    this.rootTunnel.progress = 0;
    this.solarPrism.primedLane = 'none';
    this.solarPrism.windowMs = 0;
    this.skywayBoss.active = false;
    this.skywayBossDeferredByCatch = false;
    this.petalRouletteDeferred = false;
    this.resetPetalRoulette();
    if (this.catchEncounter.active) {
      this.resetCatchEncounter();
    }

    this.camera.triggerShake(2, 120);
    this.triggerHaptic(24);
    const drainRes = this.state.onBallDrain();
    if (drainRes.gameOver) {
      this.clearSavedRunState();
    }
    this.audio.playBallLost(drainRes.gameOver);
  }

  getTelemetry(): TelemetrySnapshot {
    const pos = this.ball.position;
    const vel = this.ball.velocity;
    return {
      ballX: pos.x,
      ballY: pos.y,
      ballVx: vel.x,
      ballVy: vel.y,
      ballSpeed: Number(this.lastStepSpeed.toFixed(1)),
      cameraY: this.camera.cameraY,
      onRamp: this.activeRampRides.length > 0 || this.rootTunnel.active,
      inPlungerLane: this.isBallInPlungerLane(),
      tiltMeter: this.state.tiltMeter,
      isTilted: this.state.isTilted,
      phase: this.state.phase,
    };
  }

  // Debug drawer compatibility hooks
  debugStartAbyssalBoss(): void {
    this.bossArena.start(getBossArenaConfig('table4'), this.state.easyMode, {
      baseRadius: this.state.shopStore.getCenterPinRadius(),
      kickBonus: this.state.shopStore.getCenterPinKickBonus(),
      variantOddsMult: this.state.shopStore.getVariantOddsMultiplier(),
    }, this.state.ballColorIndex);
  }
  debugStartTableBoss1Boss(): void {
    this.startSkywayBoss();
  }
  debugLaunchSkyway(): void {
    this.rampCooldownByBallId.delete(this.ball.id);
    this.startRampRide(this.ball, 'skyway');
  }
  triggerTestRampShot(): void {
    this.rampCooldownByBallId.delete(this.ball.id);
    this.startRampRide(this.ball, 'vineLR');
  }
  debugTriggerRootTunnel(): void {
    this.rootTunnelCooldownByBallId.delete(this.ball.id);
    this.rootTunnel.active = false;
    this.rootTunnel.ballId = null;
    this.enterRootTunnel(this.ball);
  }
  debugTriggerCrossCombo(): void {
    this.solarPrism.primedLane = 'trellisRL';
    this.solarPrism.windowMs = 10_000;
    this.triggerCrossCanopyCombo();
  }
  debugAdvanceGrowthPedestal(): void {
    this.advanceGrowthPedestal(1);
  }
  triggerTestItemShop(): void {
    this.state.itemShopOpen = true;
    this.state.phase = 'ITEM_SHOP';
    this.onOpenItemShop?.();
  }
  triggerTestCatchMode(): void {
    this.startCatchEncounter();
  }
  private resetBottomLanes(): void {
    this.bottomLanes.forEach((l) => {
      l.lit = false;
      l.flashMs = 0;
    });
  }

  private activatePetalRoulette(): void {
    this.petalRouletteDeferred = false;
    const pr = this.petalRoulette;
    pr.phase = 'ACTIVE';
    pr.timerMs = 0;
    pr.ballCaptured = false;
    pr.capturedBallId = null;
    pr.ballDepth = 0;
    pr.rewardAwarded = false;
    pr.wheelVel = 0;
    pr.brakeUsed = false;
    pr.flashMs = 280;
    this.state.addScore(SCORE_VALUES.APEX_COMPLETE, true, pr.x, pr.y, '#8CE673');
    this.state.shopStore.addCredits(CREDIT_REWARDS.APEX_LANES_COMPLETE);
    this.state.showBanner('PETAL VORTEX OPEN!', 'AIM CENTER pinball', PALETTE.WHITE, '#8CE673', 2000);
  }

  private releaseCapturedPetalBall(eject = false): void {
    const pr = this.petalRoulette;
    if (pr.capturedBallId === null) return;
    const found = this.balls.find((inst) => inst.body.id === pr.capturedBallId)?.body;
    pr.capturedBallId = null;
    pr.ballCaptured = false;
    if (!found) return;
    found.collisionFilter.mask = BALL_COLLISION_MASK;
    if (eject) {
      const dirX = Math.random() < 0.5 ? -1 : 1;
      Matter.Body.setPosition(found, { x: pr.x, y: pr.y - 12 });
      Matter.Body.setVelocity(found, {
        x: dirX * (2.6 + Math.random() * 1.4),
        y: -(9.8 + Math.random() * 1.4),
      });
    }
  }

  private resetPetalRoulette(): void {
    this.releaseCapturedPetalBall(false);
    const pr = this.petalRoulette;
    pr.phase = 'IDLE';
    pr.timerMs = 0;
    pr.ballCaptured = false;
    pr.capturedBallId = null;
    pr.ballDepth = 0;
    pr.rewardAwarded = false;
    pr.wheelVel = 0;
    pr.brakeUsed = false;
    pr.flashMs = 0;
    this.rouletteCatchModeQueued = false;
    this.rouletteItemShopQueued = false;
    this.rouletteBossArenaQueued = false;
    this.rouletteEvoModeQueued = false;
    this.activePetalRouletteOptions = PETAL_ROULETTE_OPTIONS;
  }

  private getPetalRouletteIndexForAngle(wheelAngle: number): number {
    const count = this.activePetalRouletteOptions.length;
    const slice = (Math.PI * 2) / count;
    const twoPi = Math.PI * 2;
    const rel = (((-Math.PI / 2 - wheelAngle) % twoPi) + twoPi) % twoPi;
    return Math.floor(((rel + slice * 0.5) % twoPi) / slice) % count;
  }

  private brakePetalRoulette(): boolean {
    const pr = this.petalRoulette;
    if (pr.phase !== 'ROULETTE' || pr.brakeUsed) return false;
    pr.brakeUsed = true;
    pr.wheelVel *= 0.68;
    pr.flashMs = 180;
    this.audio.playRouletteTick(0.22);
    this.triggerHaptic(18);
    return true;
  }

  private stepPetalRoulette(fixedDtMs: number): void {
    const pr = this.petalRoulette;
    if (pr.flashMs > 0) pr.flashMs = Math.max(0, pr.flashMs - fixedDtMs);

    if (
      pr.phase === 'IDLE' &&
      this.petalRouletteDeferred &&
      !this.catchEncounter.active &&
      !this.skywayBoss.active &&
      !this.state.upgradeModeActive &&
      !this.bossArena.isActive()
    ) {
      this.petalRouletteDeferred = false;
      this.activatePetalRoulette();
      return;
    }

    if (pr.phase === 'IDLE') return;
    if (
      pr.phase === 'ACTIVE' &&
      (this.catchEncounter.active || this.skywayBoss.active || this.state.upgradeModeActive || this.bossArena.isActive())
    ) {
      return;
    }

    pr.spinPhase += fixedDtMs * (pr.phase === 'SUCKING' ? 0.015 : pr.phase === 'SPITTING' ? -0.018 : 0.0085);
    pr.timerMs += fixedDtMs;

    if (pr.phase === 'ACTIVE') {
      if (this.state.phase !== 'PLAYING' || this.rampRide.active || this.state.isTilted) return;
      for (const inst of this.balls) {
        const b = inst.body;
        if (this.isBallRidingOrTunneling(b.id)) continue;
        if (b.position.x > 314 && b.position.y > 190) continue;
        const dx = pr.x - b.position.x;
        const dy = pr.y - b.position.y;
        const dist = Math.hypot(dx, dy);
        if (dist < 68 && dist > 1) {
          const nx = dx / dist;
          const ny = dy / dist;
          const strength = (1 - dist / 68) * 0.42;
          Matter.Body.setVelocity(b, {
            x: b.velocity.x * 0.985 + (nx * 0.82 - ny * 0.32) * strength,
            y: b.velocity.y * 0.985 + (ny * 0.82 + nx * 0.32) * strength,
          });
        }
        if (dist <= 28) {
          pr.phase = 'SUCKING';
          pr.timerMs = 0;
          pr.ballCaptured = true;
          pr.capturedBallId = b.id;
          pr.ballDepth = 0;
          pr.suckStartRadius = Math.max(10, dist);
          pr.suckStartAngle = Math.atan2(b.position.y - pr.y, b.position.x - pr.x);
          pr.flashMs = 260;
          b.collisionFilter.mask = COLLISION_CATEGORY.WALL;
          Matter.Body.setVelocity(b, { x: 0, y: 0 });
          Matter.Body.setAngularVelocity(b, 0);
          this.audio.playWhirlpoolSuck();
          this.triggerHaptic(18);
          this.camera.triggerShake(1.3, 120);
          break;
        }
      }
      return;
    }

    const cap = this.balls.find((inst) => inst.body.id === pr.capturedBallId) ?? null;

    if (pr.phase === 'SUCKING') {
      const dur = 680;
      const frac = Math.min(1, pr.timerMs / dur);
      const ease = frac * frac;
      pr.ballDepth = frac;
      const rad = pr.suckStartRadius * (1 - ease);
      const ang = pr.suckStartAngle + frac * Math.PI * 3.8;
      if (cap) {
        const bx = pr.x + Math.cos(ang) * rad;
        const by = pr.y + Math.sin(ang) * rad;
        stepBallRoll(cap.roll, bx - cap.prevX, by - cap.prevY, BALL_CONFIG.radius);
        Matter.Body.setPosition(cap.body, { x: bx, y: by });
        Matter.Body.setVelocity(cap.body, { x: 0, y: 0 });
        cap.prevX = bx;
        cap.prevY = by;
      }
      if (pr.timerMs >= dur) {
        this.activePetalRouletteOptions =
          getUpgradableCandidates(this.state, 'table4').length > 0
            ? [...PETAL_ROULETTE_OPTIONS, PETAL_EVO_OPTION]
            : PETAL_ROULETTE_OPTIONS;
        pr.wheelAngle = -Math.PI / 2 - Math.random() * Math.PI * 2;
        pr.wheelVel = 0.0235;
        pr.brakeUsed = false;
        pr.currentIndex = this.getPetalRouletteIndexForAngle(pr.wheelAngle);
        pr.selectedIndex = pr.currentIndex;
        pr.rewardAwarded = false;
        pr.phase = 'ROULETTE';
        pr.timerMs = 0;
        pr.flashMs = 200;
        this.audio.playRouletteTick(1);
      }
      return;
    }

    if (pr.phase === 'ROULETTE') {
      const stepScale = fixedDtMs / (1000 / 120);
      pr.wheelAngle += pr.wheelVel * fixedDtMs;
      const drag = pr.brakeUsed ? 0.9905 : 0.9938;
      pr.wheelVel *= Math.pow(drag, stepScale);
      const idx = this.getPetalRouletteIndexForAngle(pr.wheelAngle);
      if (idx !== pr.currentIndex) {
        pr.currentIndex = idx;
        this.audio.playRouletteTick(Math.min(1, pr.wheelVel / 0.022));
        this.triggerHaptic(8);
      }
      if (cap) {
        Matter.Body.setPosition(cap.body, { x: pr.x, y: pr.y });
        Matter.Body.setVelocity(cap.body, { x: 0, y: 0 });
        cap.prevX = pr.x;
        cap.prevY = pr.y;
      }
      if (pr.wheelVel <= 0.00048 || pr.timerMs >= 4200) {
        pr.wheelVel = 0;
        pr.selectedIndex = this.getPetalRouletteIndexForAngle(pr.wheelAngle);
        pr.currentIndex = pr.selectedIndex;
        pr.phase = 'REVEAL';
        pr.timerMs = 0;
        pr.flashMs = 520;
        if (!pr.rewardAwarded) {
          pr.rewardAwarded = true;
          const won = this.activePetalRouletteOptions[pr.selectedIndex] ?? PETAL_ROULETTE_OPTIONS[0];
          const wonId: GrassRouletteBonusId = won.id;
          this.state.awardWhirlpoolRouletteBonus(wonId, pr.x, pr.y);
          if (wonId === 'jackpot') {
            this.state.frenzyRemainingMs = Math.max(this.state.frenzyRemainingMs, 12_000);
          } else if (wonId === 'catchMode' && !this.catchEncounter.active) {
            this.rouletteCatchModeQueued = true;
          } else if (wonId === 'itemShop') {
            this.rouletteItemShopQueued = true;
          } else if (wonId === 'abyssalBoss') {
            this.rouletteBossArenaQueued = true;
          } else if (wonId === 'evoMode') {
            this.rouletteEvoModeQueued = true;
          } else if (wonId === 'hydroFull') {
            this.kickbackUpgradeFlashMs = 700;
            this.audio.playElectricChargeFull();
          }
          this.audio.playRouletteWin();
          this.triggerHaptic(26);
          this.camera.triggerShake(1.8, 120);
        }
      }
      return;
    }

    if (pr.phase === 'REVEAL') {
      if (cap) {
        Matter.Body.setPosition(cap.body, { x: pr.x, y: pr.y });
        Matter.Body.setVelocity(cap.body, { x: 0, y: 0 });
        cap.prevX = pr.x;
        cap.prevY = pr.y;
      }
      if (pr.timerMs >= 950) {
        if (this.rouletteItemShopQueued) {
          this.releaseCapturedPetalBall(true);
          this.resetPetalRoulette();
          this.resetBottomLanes();
          this.martCooldownMs = 1500;
          this.state.itemShopOpen = true;
          this.state.phase = 'ITEM_SHOP';
          this.audio.playItemShopOpen();
          this.onOpenItemShop?.();
          return;
        }
        if (this.rouletteBossArenaQueued) {
          this.releaseCapturedPetalBall(true);
          this.resetPetalRoulette();
          this.resetBottomLanes();
          this.debugStartAbyssalBoss();
          return;
        }
        pr.phase = 'SPITTING';
        pr.timerMs = 0;
        pr.flashMs = 260;
      }
      return;
    }

    if (pr.phase === 'SPITTING') {
      const dur = 240;
      const frac = Math.min(1, pr.timerMs / dur);
      pr.ballDepth = Math.max(0, 1 - frac);
      if (cap) {
        const spitY = pr.y - frac * 10;
        stepBallRoll(cap.roll, pr.x - cap.prevX, spitY - cap.prevY, BALL_CONFIG.radius);
        Matter.Body.setPosition(cap.body, { x: pr.x, y: spitY });
        Matter.Body.setVelocity(cap.body, { x: 0, y: 0 });
        cap.prevX = pr.x;
        cap.prevY = spitY;
      }
      if (pr.timerMs >= dur) {
        const shouldStartCatch = this.rouletteCatchModeQueued;
        const shouldQueueEvo = this.rouletteEvoModeQueued;
        this.releaseCapturedPetalBall(true);
        this.audio.playWhirlpoolSpit();
        this.triggerHaptic(22);
        this.camera.triggerShake(1.8, 100);
        this.resetPetalRoulette();
        this.resetBottomLanes();
        if (shouldStartCatch) {
          this.startCatchEncounter();
        } else if (shouldQueueEvo) {
          this.state.upgradeModeQueued = true;
        }
      }
    }
  }

  triggerTestWhirlpool(): void {
    this.bottomLanes.forEach((l) => (l.lit = true));
    this.activatePetalRoulette();
  }
  triggerTestSideBossA(): void {
    this.spawnMultiball();
  }
  triggerTestBoss1Core(): void {
    this.debugStartAbyssalBoss();
  }
  triggerTestMiniBossA(): void {
    this.triggerTestRampShot();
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
        return [{ x: this.spinnerPos.x, y: this.spinnerPos.y, radius: 18, arrowDir: 'down' }];
      case 'ramp':
        return [{ x: this.vineBridgeEntryPos.x, y: this.vineBridgeEntryPos.y, radius: 20, arrowDir: 'up' }];
      case 'skyway_ramp':
        return [
          { x: this.trellisEntryPos.x, y: this.trellisEntryPos.y, radius: 20, arrowDir: 'up' },
          { x: this.skywayPoints[0]?.x ?? 290, y: this.skywayPoints[0]?.y ?? 218, radius: 20, arrowDir: 'up' },
        ];
      case 'bumpers':
        return this.bumpers.map((b) => ({ x: b.x, y: b.y, radius: b.radius + 4, arrowDir: 'down' as const }));
      case 'center_pocket':
        return [
          { x: this.canopyHollowPos.x, y: this.canopyHollowPos.y, radius: 20, arrowDir: 'down' },
          { x: this.rootTunnelEntryPos.x, y: this.rootTunnelEntryPos.y, radius: 18, arrowDir: 'up' },
        ];
      case 'armory_door':
        return [{ x: this.greenhouseMartPos.x, y: this.greenhouseMartPos.y, radius: 22, arrowDir: 'left' }];
      case 'capture_or_boss':
        if (this.catchEncounter.active) {
          return [{ x: this.catchEncounter.x, y: this.catchEncounter.y, radius: 26, arrowDir: 'down' }];
        }
        if (this.skywayBoss.active) {
          return [{ x: this.skywayBoss.x, y: this.skywayBoss.y, radius: 26, arrowDir: 'down' }];
        }
        return [
          { x: this.canopyHollowPos.x, y: this.canopyHollowPos.y, radius: 22, arrowDir: 'down' },
          { x: this.vineBridgeEntryPos.x, y: this.vineBridgeEntryPos.y, radius: 20, arrowDir: 'up' },
        ];
    }
  }

  // Per-table Save/Resume persistence
  saveRunState(tableId: TableSlotId = 'table4'): void {
    if (tableId !== 'table4' || !this.state.hasActiveRunToSave()) return;
    const payload: GrassSavedRunState = {
      version: 1,
      savedAt: Date.now(),
      score: this.state.score,
      ballNumber: this.state.ballNumber,
      ballsTotal: this.state.ballsTotal,
      multiplier: this.state.multiplier,
      ballColorIndex: this.state.ballColorIndex,
      ballColorMultiplier: this.state.ballColorMultiplier,
      spinnerCharge: this.state.spinnerCharge,
      skywayPipCount: this.state.skywayPipCount,
      hollowHits: this.hollowHits,
      martDoorHits: this.martDoorHits,
      martUnlocked: this.martUnlocked,
      vineRampTrips: this.vineRampTrips,
      catchRampProgress: this.catchRampProgress,
      topLit: this.topLanes.map((l) => l.lit),
      bottomLit: this.bottomLanes.map((l) => l.lit),
      dropDown: this.dropTargets.map((d) => d.isDown),
      skillShotLane: this.skillShotLane,
      powerBoostActive: this.state.powerBoostActive,
      creditBoostActive: this.state.creditBoostActive,
      guaranteedCaptureActive: this.state.guaranteedCaptureActive,
      ballSaverRemainingMs: this.state.ballSaverRemainingMs,
      runConsumablePurchases: { ...this.state.runConsumablePurchases },
      growthStage: this.growthPedestal.stage,
      growthHits: this.growthPedestal.hits,
      leafStonesCollected: this.growthPedestal.leafStones.map((s) => s.collected),
      solarPrismCombos: this.solarPrism.combosCompleted,
      vineNodeUpgradeHits: this.vineNodeUpgradeHits,
      centerNodeHits: this.centerNodeHits,
    };
    try {
      window.localStorage.setItem(GRASS_SAVE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage errors
    }
  }

  loadSavedRunState(tableId: TableSlotId = 'table4'): boolean {
    if (tableId !== 'table4') return false;
    try {
      const raw = window.localStorage.getItem(GRASS_SAVE_KEY);
      if (!raw) return false;
      const saved = JSON.parse(raw) as unknown;
      if (!isPlainObject(saved) || saved.version !== 1) return false;
      const ballsTotal = safeInt(saved.ballsTotal, 1, 20, GAME_RULES.INITIAL_BALLS);
      this.state.resetGame();
      this.state.score = safeInt(saved.score, 0, 999_999_999, 0);
      this.state.ballsTotal = ballsTotal;
      this.state.ballNumber = safeInt(saved.ballNumber, 1, ballsTotal, 1);
      this.state.multiplier = safeInt(saved.multiplier, 1, GAME_RULES.MAX_MULTIPLIER, 1);
      this.state.ballColorIndex = safeInt(saved.ballColorIndex, 0, 3, 0);
      this.state.ballColorMultiplier = safeInt(saved.ballColorMultiplier, 1, GAME_RULES.MAX_MULTIPLIER, 1);
      const validConsumableIds = new Set<string>(CONSUMABLE_CATALOG.map((c) => c.id));
      this.state.spinnerCharge = safeFloat(saved.spinnerCharge, 0, 100, 0);
      this.state.powerBoostActive = safeBool(saved.powerBoostActive, false);
      this.state.creditBoostActive = safeBool(saved.creditBoostActive, false);
      this.state.guaranteedCaptureActive = safeBool(saved.guaranteedCaptureActive, false);
      this.state.shopStore.setTemporaryCreditMultiplier(this.state.creditBoostActive ? 2 : 1);
      if (saved.ballSaverRemainingMs !== undefined) {
        this.state.ballSaverRemainingMs = safeFloat(saved.ballSaverRemainingMs, 0, 60_000, 0);
      }
      this.state.runConsumablePurchases = sanitizeConsumablePurchases(
        saved.runConsumablePurchases,
        validConsumableIds,
      );
      this.state.skywayPipCount = safeInt(saved.skywayPipCount, 0, 2, 0);
      this.hollowHits = safeInt(saved.hollowHits, 0, 4, 0);
      this.vineNodeUpgradeHits = safeInt(saved.vineNodeUpgradeHits, 0, 1, 0);
      this.centerNodeHits = safeInt(saved.centerNodeHits, 0, 2, 0);
      this.martDoorHits = safeInt(saved.martDoorHits, 0, 2, 0);
      this.martUnlocked = safeBool(saved.martUnlocked, false);
      this.state.itemShopOpen = this.martUnlocked;
      this.vineRampTrips = safeInt(saved.vineRampTrips, 0, 99_999, 0);
      this.catchRampProgress = safeInt(
        saved.catchRampProgress,
        0,
        GAME_RULES.RAMP_TRIPS_FOR_CAPTURE - 1,
        0,
      );
      this.growthPedestal.stage = safeInt(saved.growthStage, 0, 2, 0) as 0 | 1 | 2;
      this.growthPedestal.hits = safeInt(saved.growthHits, 0, this.growthPedestal.hitsPerStage, 0);
      const savedStones = Array.isArray(saved.leafStonesCollected) ? saved.leafStonesCollected : [];
      this.growthPedestal.leafStones.forEach((s, i) => {
        s.collected = safeBool(savedStones[i], false);
        s.flashMs = 0;
      });
      this.solarPrism.combosCompleted = safeInt(saved.solarPrismCombos, 0, 99_999, 0);
      this.solarPrism.primedLane = 'none';
      this.solarPrism.windowMs = 0;
      const topLit = Array.isArray(saved.topLit) ? saved.topLit : [];
      const bottomLit = Array.isArray(saved.bottomLit) ? saved.bottomLit : [];
      const dropDown = Array.isArray(saved.dropDown) ? saved.dropDown : [];
      this.topLanes.forEach((l, i) => (l.lit = safeBool(topLit[i], false)));
      this.bottomLanes.forEach((l, i) => (l.lit = safeBool(bottomLit[i], false)));
      this.dropTargets.forEach((d, i) => {
        d.isDown = safeBool(dropDown[i], false);
        d.body.collisionFilter.mask = d.isDown ? 0 : 0xffffffff;
      });
      this.syncHardwareMods();
      this.mockScenarioLocked = true;
      this.mockSelectorSwitchFlashMs = 0;
      this.mockSelectorLeftHeld = false;
      this.mockSelectorRightHeld = false;
      this.spawnBallInPlunger();
      return true;
    } catch {
      return false;
    }
  }

  getSavedRunSummary(tableId: TableSlotId = 'table4'): SavedRunPreview | null {
    if (tableId !== 'table4') return null;
    try {
      const raw = window.localStorage.getItem(GRASS_SAVE_KEY);
      if (!raw) return null;
      const saved = JSON.parse(raw) as unknown;
      if (!isPlainObject(saved) || saved.version !== 1) return null;
      if (typeof saved.score !== 'number' || !Number.isFinite(saved.score)) return null;
      const ballsTotal = safeInt(saved.ballsTotal, 1, 20, GAME_RULES.INITIAL_BALLS);
      return {
        score: safeInt(saved.score, 0, 999_999_999, 0),
        ballNumber: safeInt(saved.ballNumber, 1, ballsTotal, 1),
        ballsTotal,
      };
    } catch {
      return null;
    }
  }

  private clearSavedRunState(): void {
    try {
      window.localStorage.removeItem(GRASS_SAVE_KEY);
    } catch {
      // Ignore storage errors
    }
  }
}
