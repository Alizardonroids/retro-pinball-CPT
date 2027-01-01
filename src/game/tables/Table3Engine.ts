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
  createBallRoll,
  stepBallRoll,
  type BallRollOrientation,
} from '../BallRoll';
import { getBossArenaConfig } from '../BossArenaConfig';
import { BossArenaEngine, type BossArenaResult } from '../BossArenaEngine';
import { selectLowestBallCameraTarget, type Camera, type CameraTarget } from '../Camera';
import { CATCH_PATROL_BOUNDS, initCatchPatrol, stepCatchPatrol } from '../CatchPatrol';
import { TABLE3_SPECIMEN_BY_ID, type Table3SpecimenSpec } from '../Table3CompendiumData';
import { getUpgradableCandidates, isStage2Specimen } from '../UpgradeSystem';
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
import type { BallColorTheme, TuningConfig, Vec2 } from '../types';

const DEG_TO_RAD = Math.PI / 180;
const ELECTRIC_SAVE_KEY = 'retro-pinball-baseline:save:table3:v1';
const ELECTRIC_LEGEND_SEEN_KEY = 'retro-pinball-baseline:legend:table3:v1';
const BALL_COLLISION_MASK =
  COLLISION_CATEGORY.WALL | COLLISION_CATEGORY.PLAYFIELD | COLLISION_CATEGORY.BALL;

export interface ElectricFlipper {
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
}

export interface ElectricBumper {
  id: number;
  x: number;
  y: number;
  radius: number;
  body: Matter.Body;
  flashMs: number;
}

export interface ElectricZapBumper {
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

export interface ElectricDropTarget {
  id: number;
  x: number;
  y: number;
  angle: number;
  body: Matter.Body;
  isDown: boolean;
  flashMs: number;
  downAtMs: number;
  pocketCooldownMs: number;
}

export interface OrbitNodeTrapState {
  targetId: number;
  ballId: number;
  slotX: number;
  slotY: number;
  timerMs: number;
  durationMs: number;
  midTickPlayed: boolean;
}

export interface OrbitNodeBlastEffect {
  x: number;
  y: number;
  lifeMs: number;
  maxLifeMs: number;
}

export interface VoltWarpRide {
  ballId: number;
  progress: number;
  targetLane: number;
  exitX: number;
  exitY: number;
}

export interface VoltWarpExitBurst {
  x: number;
  y: number;
  targetLane: number;
  lifeMs: number;
  maxLifeMs: number;
}

export interface TeslaRouletteOption {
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

export const TESLA_EVO_OPTION: TeslaRouletteOption = {
  id: 'evoMode',
  label: 'UPG MODE!',
  shortLabel: 'UPG',
  color: '#E07A2E',
};

export const TESLA_ROULETTE_OPTIONS: readonly TeslaRouletteOption[] = [
  { id: 'jackpot', label: '+5000 PTS', shortLabel: '5K', color: '#E04E31' },
  { id: 'credits', label: '+350P HAUL', shortLabel: '350P', color: '#D9A834' },
  { id: 'ballUpgrade', label: 'BALL UP!', shortLabel: 'UP', color: '#2F78C4' },
  { id: 'ballSaver', label: 'SAVER MAX', shortLabel: 'SVR', color: '#2AA3B5' },
  { id: 'hydroFull', label: 'IMG 100%', shortLabel: 'IMG', color: '#3BB06A' },
  { id: 'extraBall', label: '+1 BALL!', shortLabel: '1UP', color: '#8F54D9' },
  { id: 'catchMode', label: 'CAPTURE MODE!', shortLabel: 'IDX', color: '#D6457A' },
  { id: 'itemShop', label: 'ARMORY!', shortLabel: 'ARM', color: '#2455A6' },
  { id: 'abyssalBoss', label: 'BOSS LAB!', shortLabel: 'BOSS', color: '#7A3EB8' },
] as const;

export interface ElectricRolloverLane {
  index: number;
  label: string;
  x: number;
  y: number;
  angleRad: number;
  lit: boolean;
  flashMs: number;
  body: Matter.Body;
}

export interface ElectricSlingshot {
  side: 'left' | 'right';
  vertices: readonly [Vec2, Vec2, Vec2];
  normal: Vec2;
  flashMs: number;
  flexMs: number;
  chainLevel: number;
}

export interface ElectricLaneDivider {
  a: Vec2;
  b: Vec2;
}

export interface ElectricBallInstance {
  body: Matter.Body;
  roll: BallRollOrientation;
  rollPhase: number;
  rollAngle: number;
  prevX: number;
  prevY: number;
}

export interface ElectricLightningBolt {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  lifeMs: number;
  maxLifeMs: number;
  color: string;
}

export interface ElectricSkywayBoss {
  active: boolean;
  species: 't3_02' | 't3_10';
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

export type ElectricCatchPhase =
  | 'IDLE'
  | 'APPEARING'
  | 'ACTIVE'
  | 'WOBBLING'
  | 'CAUGHT'
  | 'FLEEING';

export interface ElectricCatchEncounter {
  active: boolean;
  phase: ElectricCatchPhase;
  phaseTimerMs: number;
  spec: Table3SpecimenSpec | null;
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

export type DynamoStage = 'EGG' | 'BOSSSTAGE1' | 'BOSSSTAGE2' | 'STONES' | 'EVOLVING' | 'BOSS';

export interface LightningStoneItem {
  id: number;
  x: number;
  y: number;
  collected: boolean;
  phaseOffset: number;
  collectPopMs: number;
}

export interface TowerCoreTowerState {
  x: number;
  y: number;
  orbX: number;
  orbY: number;
  orbPips: number;
  orbMaxPips: number;
  orbFlashMs: number;
  baseFlashMs: number;
  baseCooldownMs: number;
  dynamoPhase: number;
  orbStruckThisRide: boolean;
}

export interface CapacitorNodeEnclosureState {
  open: boolean;
  openProgress: number;
  flashMs: number;
  cooldownMs: number;
}

export interface SweepACoveState {
  phase: 'SWEEPA' | 'SWEEPB' | 'SWEEPC';
  sweepB: {
    x: number;
    y: number;
    radius: number;
    hits: number;
    maxHits: number;
    animMs: number;
    flashMs: number;
    recoilMs: number;
    cooldownMs: number;
    body: Matter.Body | null;
  };
  sweepC: {
    active: boolean;
    isVariant: boolean;
    headU: number;
    bodyLenU: number;
    wavePhase: number;
    hitAwarded: boolean;
    flashMs: number;
    lastHitMs: number;
  };
}

interface ElectricSavedRunState {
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
  voltVaultHits: number;
  voltVaultCycles?: number;
  vaultSwitchLit?: boolean[];
  vaultDoorOpen?: boolean;
  martDoorHits: number;
  surgeRampTrips: number;
  towerCoreOrbPips?: number;
  topLit: boolean[];
  bottomLit: boolean[];
  dropDown: boolean[];
  sweepACovePhase?: 'SWEEPA' | 'SWEEPB' | 'SWEEPC';
  sweepBHits?: number;
  skillShotLane: number;
  capacitorNodeTier?: number;
  capacitorNodeProgress?: number;
  dynamoAnchorHits?: number;
  dynamoStage?: DynamoStage;
  dynamoStageHits?: number;
  dynamoStonesCollected?: number;
  dynamoStoneCollectedFlags?: boolean[];
  cptMission?: unknown;
  fieldGear?: unknown;
  powerBoostActive?: boolean;
  creditBoostActive?: boolean;
  guaranteedCaptureActive?: boolean;
  ballSaverRemainingMs?: number;
  runConsumablePurchases?: Partial<Record<string, number>>;
}

export interface VaultSwitchState {
  id: number;
  area: 'NW' | 'SW' | 'NE' | 'SE';
  x: number;
  y: number;
  radius: number;
  lit: boolean;
  flashMs: number;
  debounceMs: number;
}

export interface TeslaVaultDoorState {
  phase: 'LOCKED' | 'OPENING' | 'OPEN' | 'CLOSING';
  doorSlide: number;
  riseProgress: number;
  timerMs: number;
  flashMs: number;
}

export interface ScoutNodeScoutState {
  x: number;
  y: number;
  radius: number;
  animMs: number;
  activeFlashMs: number;
  cycleCount: number;
  chargeHits: number;
  inContact: boolean;
  debounceMs: number;
}

export interface CapacitorNodeCapacitorState {
  x: number;
  y: number;
  radius: number;
  tier: 0 | 1 | 2;
  chargeProgress: number;
  animMs: number;
  activeFlashMs: number;
  cooldownMs: number;
}

export interface DynamoBossState {
  /** Kept in sync for main.ts idle/busy checks: 'ANCHOR' during EGG/BOSSSTAGE1/BOSSSTAGE2/STONES */
  phase: 'ANCHOR' | 'EVOLVING' | 'BOSS';
  stage: DynamoStage;
  x: number;
  y: number;
  vx: number;
  radius: number;
  stageHits: number;
  stageHitsRequired: number;
  anchorHits: number;
  anchorHitsRequired: number;
  lightningStones: LightningStoneItem[];
  stonesCollected: number;
  evoTimerMs: number;
  evoDurationMs: number;
  hp: number;
  maxHp: number;
  timeRemainingMs: number;
  durationMs: number;
  shieldActive: boolean;
  shieldCycleMs: number;
  isVariant: boolean;
  animMs: number;
  hitFlashMs: number;
  recoilMs: number;
  hitCooldownMs: number;
  postDefeatCooldownMs: number;
  deferredByOtherEvent: boolean;
}

export class Table3Engine {
  readonly engine: Matter.Engine;
  readonly world: Matter.World;
  readonly state: GameState;
  readonly audio: RetroAudio;
  readonly camera: Camera;
  readonly bossArena: BossArenaEngine;

  tuning: TuningConfig = { ...DEFAULT_TUNING };

  ball!: Matter.Body;
  balls: ElectricBallInstance[] = [];
  leftFlipper!: ElectricFlipper;
  rightFlipper!: ElectricFlipper;
  upperRightFlipper!: ElectricFlipper;

  bumpers: ElectricBumper[] = [];
  zapBumpers: ElectricZapBumper[] = [];
  dropTargets: ElectricDropTarget[] = [];
  topLanes: ElectricRolloverLane[] = [];
  bottomLanes: ElectricRolloverLane[] = [];
  slingshots: ElectricSlingshot[] = [];
  topLaneDividers: ElectricLaneDivider[] = [];

  // Visual & interactive landmarks
  readonly teslaVaultPos = { x: 178, y: 228, radius: 16 };
  readonly voltMartPos = { x: 288, y: 214, radius: 16 };
  readonly voltMartGatePos = { x: 281, y: 247, angle: -0.18 };
  readonly leftOrbitGuide = { a: { x: 56, y: 236 }, b: { x: 56, y: 388 } };
  readonly spinnerPos = { x: 34, y: 340, width: 38 };
  readonly centerPinPos = { x: 161, y: 822 };
  centerPinFlashMs = 0;
  martFenceFlashMs = 0;
  private martFenceCooldownMs = 0;
  private martFenceBodies: Matter.Body[] = [];

  // Ramp & Skyway paths (C1-continuous curves)
  readonly surgeRampPoints: Vec2[] = [];
  surgeRampInnerSplitIndex = 34;
  readonly skywayPoints: Vec2[] = [];

  // Runtime state
  readonly plungerCenterX = 334;
  readonly plungerRestingY = 802;
  readonly plungerMaxPullPx = 36;
  plungerPullRatio = 0;
  plungerIsDragging = false;
  plungerVisualPull = 0;
  plungerSpringVelocity = 0;
  plungerBlastMs = 0;
  plungerBlastPower = 0;
  private ballSaverAutoLaunchMs = 0;
  plungerGateOpen = true;
  plungerGateAnim = 0;
  plungerGateFlashMs = 0;
  plungerRecoil = 0;
  upperFlipperPhaseFlashMs = 0;
  private plungerTipBody!: Matter.Body;
  private plungerGateBody!: Matter.Body;
  private centerPinBody: Matter.Body | null = null;
  private lastCenterPinHitMs = new Map<number, number>();
  private cameraFocusBallId: number | null = null;
  private featureLegendDismissed = false;
  readonly dropBankAngle = 0.14;

  // Center Electric Tesla Vortex Roulette (triggered by completing bottom A-P-E-X lanes)
  readonly teslaRoulette = {
    x: 161,
    y: 480,
    phase: 'IDLE' as 'IDLE' | 'ACTIVE' | 'SUCKING' | 'ROULETTE' | 'REVEAL' | 'SPITTING',
    timerMs: 0,
    spinPhase: 0,
    ballCaptured: false,
    capturedBallId: null as number | null,
    ballDepth: 0,
    suckStartRadius: 28,
    suckStartAngle: 0,
    wheelAngle: -Math.PI / 2,
    wheelVel: 0,
    brakeUsed: false,
    selectedIndex: 0,
    currentIndex: 0,
    rewardAwarded: false,
    flashMs: 0,
  };
  private activeTeslaRouletteOptions: readonly TeslaRouletteOption[] = TESLA_ROULETTE_OPTIONS;
  private teslaRouletteDeferred = false;
  private rouletteItemShopQueued = false;
  private rouletteBossArenaQueued = false;
  private rouletteEvoModeQueued = false;
  private rouletteCatchModeQueued = false;

  // Charge-gated Volt-Warp Circuit Gate (lower-mid right (284, 560) below upper-right flipper -> top V-O-L-T crown)
  readonly voltWarp = {
    x: 284,
    y: 560,
    radius: 14,
    lit: false,
    multiballGraceMs: 0,
    flashMs: 0,
    rides: [] as VoltWarpRide[],
    exitBursts: [] as VoltWarpExitBurst[],
    ballCooldowns: new Map<number, number>(),
  };
  readonly voltWarpTrunkPoints: readonly Vec2[] = [
    { x: 284, y: 560 },
    { x: 304, y: 544 },
    { x: 306, y: 486 },
    { x: 307, y: 364 },
    { x: 304, y: 176 },
    { x: 288, y: 122 },
    { x: 256, y: 78 },
    { x: 218, y: 56 },
  ];

  // OrbitNode Cove magnetic catch & blast traps on downed drop target slots
  orbitNodeTraps: OrbitNodeTrapState[] = [];
  orbitNodeBlastEffects: OrbitNodeBlastEffect[] = [];

  // Player-triggered Thunderbolt mid-air chute rescue (compatible with InputManager.rescueBoost)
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
    minYSeen: 800,
  };

  // Guided Capacitor Launch into V-O-L-T skill shot
  capacitorLaunch = {
    active: false,
    stage: 'entry' as 'entry' | 'charge' | 'exit',
    timerMs: 0,
    targetLane: 0,
    startX: 280,
    startY: 50,
    ballScale: 1,
    activeBallIndex: 0,
  };
  capacitorLaunchArmed = false;
  skillShotLane = 0;
  skillShotActive = true;
  skillShotWindowMs = 0;

  // Ramp & Skyway ride animations
  rampRide = {
    active: false,
    type: 'surge' as 'surge' | 'skyway',
    progress: 0,
    ballIndex: 0,
  };

  // Feature progression
  voltVaultHits = 0; // Mirrors lit switch count (0..4) for telemetry
  voltVaultCycles = 0; // 0..2; Cycle 1 = Multiball, Cycle 2 = Overcharge + refresh, Cycle 3 = BossStage2 Boss Arena
  voltVaultFlashMs = 0;
  vaultSwitches: VaultSwitchState[] = [
    { id: 0, area: 'NW', x: 76, y: 168, radius: 11, lit: false, flashMs: 0, debounceMs: 0 },
    { id: 1, area: 'SW', x: 82, y: 528, radius: 11, lit: false, flashMs: 0, debounceMs: 0 },
    { id: 2, area: 'NE', x: 242, y: 346, radius: 11, lit: false, flashMs: 0, debounceMs: 0 },
    { id: 3, area: 'SE', x: 246, y: 588, radius: 11, lit: false, flashMs: 0, debounceMs: 0 },
  ];
  teslaVaultDoor: TeslaVaultDoorState = {
    phase: 'LOCKED',
    doorSlide: 0,
    riseProgress: 0,
    timerMs: 0,
    flashMs: 0,
  };
  martDoorHits = 0; // 0..3; 3 = open Item Shop
  martFlashMs = 0;
  surgeRampTrips = 0;
  surgeRampFlashMs = 0;
  spinnerAngle = 0;
  spinnerAngVel = 0;
  spinnerAccumulatedHalfTurns = 0;
  spinnerFlashMs = 0;
  spinnerFirstPassUsed = false;
  private lastSpinnerContactMs = -Infinity;
  private spinnerPassChargeScale = 0.5;

  // Outlane CapacitorNode -> TowerCore kickbacks
  leftKickbackFlashMs = 0;
  rightKickbackFlashMs = 0;
  leftKickbackRecoilMs = 0;
  rightKickbackRecoilMs = 0;
  kickbackUpgradeFlashMs = 0;

  // Visual lightning arcs
  lightningBolts: ElectricLightningBolt[] = [];

  // Additive Table 3 Signature Features (v7.32.0 overhaul)
  scoutNodeScout: ScoutNodeScoutState = {
    x: 98,
    y: 242,
    radius: 14,
    animMs: 0,
    activeFlashMs: 0,
    cycleCount: 0,
    chargeHits: 0,
    inContact: false,
    debounceMs: 0,
  };
  towerCoreTower: TowerCoreTowerState = {
    x: 96,
    y: 356,
    orbX: 96,
    orbY: 330,
    orbPips: 0,
    orbMaxPips: 3,
    orbFlashMs: 0,
    baseFlashMs: 0,
    baseCooldownMs: 0,
    dynamoPhase: 0,
    orbStruckThisRide: false,
  };
  capacitorNodeCapacitor: CapacitorNodeCapacitorState = {
    x: 34,
    y: 536,
    radius: 14,
    tier: 0,
    chargeProgress: 0,
    animMs: 0,
    activeFlashMs: 0,
    cooldownMs: 0,
  };
  capacitorNodeEnclosure: CapacitorNodeEnclosureState = {
    open: false,
    openProgress: 0,
    flashMs: 0,
    cooldownMs: 0,
  };
  private capacitorNodeEnclosureBodies: Matter.Body[] = [];
  sweepACove: SweepACoveState = {
    phase: 'SWEEPA',
    sweepB: {
      x: 254,
      y: 418,
      radius: 17,
      hits: 0,
      maxHits: 3,
      animMs: 0,
      flashMs: 0,
      recoilMs: 0,
      cooldownMs: 0,
      body: null,
    },
    sweepC: {
      active: false,
      isVariant: false,
      headU: 0,
      bodyLenU: 0.62,
      wavePhase: 0,
      hitAwarded: false,
      flashMs: 0,
      lastHitMs: -Infinity,
    },
  };
  private sweepACoveGuard: Matter.Body | null = null;
  private sweepACoveDwellMs = new Map<number, number>();
  dynamoBoss: DynamoBossState = {
    phase: 'ANCHOR',
    stage: 'EGG',
    x: 178,
    y: 378,
    vx: 52,
    radius: 15,
    stageHits: 0,
    stageHitsRequired: 3,
    anchorHits: 0,
    anchorHitsRequired: 3,
    lightningStones: [
      { id: 0, x: 104, y: 526, collected: false, phaseOffset: 0, collectPopMs: 0 },
      { id: 1, x: 228, y: 548, collected: false, phaseOffset: 2.1, collectPopMs: 0 },
      { id: 2, x: 236, y: 336, collected: false, phaseOffset: 4.2, collectPopMs: 0 },
    ],
    stonesCollected: 0,
    evoTimerMs: 0,
    evoDurationMs: 750,
    hp: 6,
    maxHp: 6,
    timeRemainingMs: 38_000,
    durationMs: 38_000,
    shieldActive: false,
    shieldCycleMs: 0,
    isVariant: false,
    animMs: 0,
    hitFlashMs: 0,
    recoilMs: 0,
    hitCooldownMs: 0,
    postDefeatCooldownMs: 0,
    deferredByOtherEvent: false,
  };
  private dynamoBossBody: Matter.Body | null = null;
  private dynamoBossBodyRadius = 15;

  // Final Skyway Boss (BoltApex / 18% Rare WingNode)
  skywayBoss: ElectricSkywayBoss = {
    active: false,
    species: 't3_02',
    isVariant: false,
    x: 180,
    y: 392,
    vx: 64,
    hp: 8,
    maxHp: 8,
    timeRemainingMs: 40_000,
    durationMs: 40_000,
    flashMs: 0,
    recoilMs: 0,
    wingPhase: 0,
    radius: 25,
  };
  private skywayBossHitCooldownMs = 0;
  private skywayBossDeferredByCatch = false;

  // Wild Electric Capture Mode (every 3rd BoltNode Surge Ramp trip)
  catchEncounter: ElectricCatchEncounter = {
    active: false,
    phase: 'IDLE',
    phaseTimerMs: 0,
    spec: null,
    isVariant: false,
    alreadyCaught: false,
    x: 165,
    y: 486,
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
  private activeTopLaneContacts = new Set<string>();
  private activeBottomLaneContacts = new Set<number>();
  private topLaneDebounceMs = [0, 0, 0, 0];
  private bottomLaneDebounceMs = [0, 0, 0, 0];
  private bumperCooldownMs = [0, 0, 0];
  private slingshotCooldownMs = { left: 0, right: 0 };
  private slingshotChainCount = 0;
  private slingshotChainTimerMs = 0;
  private vaultCooldownMs = 0;
  private nudgeCooldownMs = 0;
  private martCooldownMs = 0;
  private rampCooldownMs = 0;
  private skywayCooldownMs = 0;
  private kickbackCooldownMs = { left: 0, right: 0 };
  private lastZapHitMs = new Map<string, number>();
  private lastAnyZapHitMs = -Infinity;
  private zapChainCount = 0;
  private pendingZapResolutions: { body: Matter.Body; pos?: Vec2; vel: Vec2 }[] = [];
  private flipperStrikeCooldownMs = new WeakMap<Matter.Body, number>();
  private dropBankResetTimerMs = 0;

  // Callbacks
  private onOpenItemShop?: () => void;

  // Telemetry & timers
  elapsedMs = 0;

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
        this.audio.playTableBossCue('warp', 'table3');
        if (this.bossArena.phase === 'ENTERING') {
          this.audio.startBossMusic('cave', false);
        }
      },
      onBossHit: (_dmg, crit, x, y) => {
        this.state.addScore(SCORE_VALUES.CAVE_BOSS_HIT, true, x, y, PALETTE.YELLOW);
        this.state.shopStore.addCredits(CREDIT_REWARDS.CAVE_BOSS_HIT);
        this.audio.playTableBossCue(crit ? 'crit' : 'hit', 'table3');
      },
      onGuardBlock: () => this.audio.playTableBossCue('guardBlock', 'table3'),
      onPillarShatter: () => this.audio.playTableBossCue('pillarShatter', 'table3'),
      onWhirlpoolSpawn: () => this.audio.playTableBossCue('hazardSpawn', 'table3'),
      onPowerSlamTelegraph: () => this.audio.playTableBossCue('telegraph', 'table3'),
      onPowerSlamSlam: () => this.audio.playTableBossCue('slam', 'table3'),
      onFlipperSwing: () => this.audio.playFlipperUp(),
      onFlipperRelease: () => this.audio.playFlipperDown(),
      onCenterPinHit: () => this.audio.playSlingshot(),
      onEnraged: () => {
        this.audio.setBossMusicEnraged(true);
        this.audio.playTableBossCue('enraged', 'table3');
      },
      onDrainPenalty: () => this.audio.playBallLost(false),
      onVictory: (res) => {
        this.state.recordBossVictory('table3');
        this.state.addScore(res.config.victoryScore, false, 180, 260, PALETTE.YELLOW);
        this.state.shopStore.addCredits(res.config.victoryMoney);
        this.audio.stopBossMusic();
        this.audio.playTableBossCue('victory', 'table3');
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
    try {
      this.featureLegendDismissed = window.localStorage.getItem(ELECTRIC_LEGEND_SEEN_KEY) === '1';
    } catch {
      this.featureLegendDismissed = false;
    }
    this.spawnBallInPlunger();
  }

  shouldShowFeatureLegend(): boolean {
    return (
      !this.featureLegendDismissed &&
      this.state.phase === 'READY' &&
      this.state.ballNumber === 1 &&
      this.isBallInPlungerLane()
    );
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

  private buildCurves(): void {
    // VoltNode Outer-Arch Lightning Skyway: smooth entry from (282, 146) onto dome path clear of V-O-L-T crown
    const cx = 180;
    const cy = 180;
    this.skywayPoints.push({ x: 282, y: 146 }, { x: 302, y: 126 });
    const steps = 28;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const angle = (-26 - t * 136) * DEG_TO_RAD;
      const rx = 148 + t * 8;
      const ry = 152;
      this.skywayPoints.push({
        x: cx + Math.cos(angle) * rx,
        y: cy + Math.sin(angle) * ry,
      });
    }
    this.skywayPoints.push({ x: 34, y: 245 }, { x: 34, y: 304 });

    // Surge Ramp full 360-degree spiral encircling TowerCore Tower (96, 356)
    // and exiting up-and-over the left-orbit ladder rail (x = 56) into (34, 274) above SPIN
    const loopCtrl: readonly Vec2[] = [
      { x: 98, y: 434 },
      { x: 118, y: 404 },
      { x: 125, y: 368 },
      { x: 122, y: 330 },
      { x: 98, y: 314 },
      { x: 72, y: 326 },
      { x: 64, y: 358 },
      { x: 74, y: 388 },
      { x: 98, y: 396 },
      { x: 124, y: 386 },
      { x: 134, y: 350 },
      { x: 128, y: 306 },
      { x: 102, y: 286 },
      { x: 74, y: 292 },
      { x: 56, y: 298 },
      { x: 40, y: 292 },
      { x: 34, y: 274 },
    ];
    const segCount = loopCtrl.length - 1;
    const totalSamples = 64;
    this.surgeRampInnerSplitIndex = Math.round((8 / segCount) * totalSamples);
    for (let s = 0; s <= totalSamples; s++) {
      const u = (s / totalSamples) * segCount;
      const idx = Math.min(segCount - 1, Math.floor(u));
      const t = u - idx;
      const p0 = loopCtrl[Math.max(0, idx - 1)];
      const p1 = loopCtrl[idx];
      const p2 = loopCtrl[Math.min(segCount, idx + 1)];
      const p3 = loopCtrl[Math.min(segCount, idx + 2)];
      const t2 = t * t;
      const t3 = t2 * t;
      this.surgeRampPoints.push({
        x:
          0.5 *
          (2 * p1.x +
            (-p0.x + p2.x) * t +
            (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 +
            (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
        y:
          0.5 *
          (2 * p1.y +
            (-p0.y + p2.y) * t +
            (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 +
            (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3),
      });
    }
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

    const cx = 180;
    const cy = 180;
    const rx = 168;
    const ry = 166;
    const segs = 36;
    for (let i = 0; i < segs; i++) {
      const a0 = Math.PI + (i / segs) * Math.PI;
      const a1 = Math.PI + ((i + 1) / segs) * Math.PI;
      const p0 = { x: cx + Math.cos(a0) * rx, y: cy + Math.sin(a0) * ry };
      const p1 = { x: cx + Math.cos(a1) * rx, y: cy + Math.sin(a1) * ry };
      bodies.push(this.wallSegment(p0, p1, 18, 'wall-dome', 0.3));
    }

    bodies.push(
      Matter.Bodies.rectangle(315, 534, 10, 680, {
        isStatic: true,
        label: 'wall-plunger-divider',
        restitution: 0.35,
        friction: 0.002,
        frictionStatic: 0.002,
        collisionFilter: { category: COLLISION_CATEGORY.WALL },
      }),
      Matter.Bodies.rectangle(this.plungerCenterX, 868, 38, 22, {
        isStatic: true,
        label: 'plunger-floor',
        restitution: 0.15,
        friction: 0.05,
        collisionFilter: { category: COLLISION_CATEGORY.WALL },
      }),
    );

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

    this.plungerGateBody = this.wallSegment(
      { x: 314, y: 198 },
      { x: 349, y: 142 },
      10,
      'plunger-gate',
      0.4,
    );
    this.plungerGateBody.collisionFilter.mask = 0;
    bodies.push(this.plungerGateBody);

    // Left-orbit inner guide rail framing the Volt Spinner lane (x: 12..56)
    bodies.push(
      this.wallSegment(
        this.leftOrbitGuide.a,
        this.leftOrbitGuide.b,
        6,
        'left-orbit-guide',
        0.45,
      ),
    );

    bodies.push(
      Matter.Bodies.rectangle(40, 690, 6, 128, {
        isStatic: true,
        label: 'inlane-left-div',
        restitution: 0.35,
        friction: 0.002,
        frictionStatic: 0.002,
        collisionFilter: { category: COLLISION_CATEGORY.PLAYFIELD },
      }),
      Matter.Bodies.rectangle(282, 690, 6, 128, {
        isStatic: true,
        label: 'inlane-right-div',
        restitution: 0.35,
        friction: 0.002,
        frictionStatic: 0.002,
        collisionFilter: { category: COLLISION_CATEGORY.PLAYFIELD },
      }),
    );

    bodies.push(
      this.wallSegment(
        { x: 40, y: 754 },
        { x: FLIPPER_CONFIG.leftPivotX, y: FLIPPER_CONFIG.pivotY },
        8,
        'inlane-guide-left',
        0.25,
      ),
      this.wallSegment(
        { x: 282, y: 754 },
        { x: FLIPPER_CONFIG.rightPivotX, y: FLIPPER_CONFIG.pivotY },
        8,
        'inlane-guide-right',
        0.25,
      ),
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
    ): ElectricFlipper => {
      const restAngle = side === 'left' ? restAngleDeg * DEG_TO_RAD : Math.PI - restAngleDeg * DEG_TO_RAD;
      const activeAngle =
        side === 'left' ? activeAngleDeg * DEG_TO_RAD : Math.PI - activeAngleDeg * DEG_TO_RAD;
      const bodyOffset = length * 0.5 - thickness * 0.5;
      const cx = pivotX + Math.cos(restAngle) * bodyOffset;
      const cy = pivotY + Math.sin(restAngle) * bodyOffset;
      const body = Matter.Bodies.rectangle(cx, cy, length, thickness, {
        isStatic: true,
        chamfer: { radius: thickness * 0.48 },
        angle: restAngle,
        label,
        restitution: 0.4,
        friction: 0.02,
        collisionFilter: { category: COLLISION_CATEGORY.PLAYFIELD },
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
    this.upperRightFlipper = createFlipper('right', 298, 508, 44, 11, 34, -28, 'flipper-upper-right');
    // Virtual one-way holographic blade: Matter.js never physically blocks rising shots from below
    this.upperRightFlipper.body.collisionFilter.mask = 0;
  }

  private buildPlayfieldFeatures(): void {
    const bodies: Matter.Body[] = [];

    // 1. Top V-O-L-T Rollover Crown (lowered away from outer arch apex for reliable hits)
    const cx = 180;
    const cy = 198;
    const rOuter = 122;
    const rInner = 94;
    const labels = ['ML', 'CL', 'NA', 'HA'];
    const startDeg = 236;
    const endDeg = 304;
    const stepDeg = (endDeg - startDeg) / 4;

    for (let i = 0; i <= 4; i++) {
      const ang = (startDeg + i * stepDeg) * DEG_TO_RAD;
      const a = { x: cx + Math.cos(ang) * rOuter, y: cy + Math.sin(ang) * rOuter };
      const b = { x: cx + Math.cos(ang) * rInner, y: cy + Math.sin(ang) * rInner };
      this.topLaneDividers.push({ a, b });
      bodies.push(this.wallSegment(a, b, 5, `volt-div-${i}`, 0.45));
    }

    for (let i = 0; i < 4; i++) {
      const midDeg = startDeg + (i + 0.5) * stepDeg;
      const ang = midDeg * DEG_TO_RAD;
      const rMid = (rOuter + rInner) * 0.5;
      const x = cx + Math.cos(ang) * rMid;
      const y = cy + Math.sin(ang) * rMid;
      const sensor = Matter.Bodies.rectangle(x, y, 18, 28, {
        isStatic: true,
        isSensor: true,
        angle: ang + Math.PI / 2,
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

    // 2. Widened Three OrbNode / OrbApex Tesla Bumpers framing Center Vault C2 (178, 228)
    const bumperCoords = [
      { x: 134, y: 198, r: 15.5 },
      { x: 222, y: 198, r: 15.5 },
      { x: 178, y: 282, r: 16 },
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

    // 3. Center Tesla Vault Scoop (178, 228) + 4 Remote Floor Pressure-Pad Switch Sensors
    bodies.push(
      Matter.Bodies.circle(this.teslaVaultPos.x, this.teslaVaultPos.y, this.teslaVaultPos.radius, {
        isStatic: true,
        isSensor: true,
        label: 'tesla-vault-scoop',
        collisionFilter: { category: COLLISION_CATEGORY.PLAYFIELD },
      }),
    );
    for (const sw of this.vaultSwitches) {
      bodies.push(
        Matter.Bodies.circle(sw.x, sw.y, sw.radius, {
          isStatic: true,
          isSensor: true,
          label: `vault-switch-${sw.id}`,
          collisionFilter: { category: COLLISION_CATEGORY.PLAYFIELD },
        }),
      );
    }

    // 4. Table3 ITEM SHOP (Shifted UP against chute wall x=310, longer lower-side path & front gate)
    this.martFenceBodies = [
      this.wallSegment({ x: 262, y: 184 }, { x: 310, y: 184 }, 8, 'volt-mart-fence', 0.78),
      this.wallSegment({ x: 262, y: 184 }, { x: 262, y: 242 }, 8, 'volt-mart-fence', 0.78),
      this.wallSegment({ x: 262, y: 242 }, { x: 268, y: 248 }, 8, 'volt-mart-fence', 0.78),
      this.wallSegment({ x: 294, y: 246 }, { x: 310, y: 246 }, 8, 'volt-mart-fence', 0.78),
    ];
    for (const fb of this.martFenceBodies) {
      fb.collisionFilter.category = COLLISION_CATEGORY.PLAYFIELD;
      bodies.push(fb);
    }
    bodies.push(
      Matter.Bodies.rectangle(this.voltMartGatePos.x, this.voltMartGatePos.y, 26, 10, {
        isStatic: true,
        angle: this.voltMartGatePos.angle,
        label: 'volt-mart-door',
        restitution: 0.72,
        friction: 0.002,
        collisionFilter: { category: COLLISION_CATEGORY.PLAYFIELD },
      }),
      // Solid building core backing inside the rock terrace
      Matter.Bodies.circle(this.voltMartPos.x, this.voltMartPos.y, this.voltMartPos.radius, {
        isStatic: true,
        label: 'volt-mart-fence',
        restitution: 0.72,
        friction: 0.002,
        collisionFilter: { category: COLLISION_CATEGORY.PLAYFIELD },
      }),
    );

    // 5. TowerCore Tower solid base collider + Surge Ramp Entry Sensor at (98, 434)
    bodies.push(
      Matter.Bodies.circle(this.towerCoreTower.x, this.towerCoreTower.y + 6, 14.5, {
        isStatic: true,
        label: 'towerCore-tower-base',
        restitution: 0.78,
        friction: 0.002,
        frictionStatic: 0.002,
        collisionFilter: { category: COLLISION_CATEGORY.PLAYFIELD },
      }),
      Matter.Bodies.circle(98, 434, 16, {
        isStatic: true,
        isSensor: true,
        label: 'surge-ramp-entry',
        collisionFilter: { category: COLLISION_CATEGORY.PLAYFIELD },
      }),
    );

    // 6. VoltNode Outer-Arch Lightning Skyway Entry Sensor (nudged up dome arch to clear shifted Item Shop)
    bodies.push(
      Matter.Bodies.circle(282, 146, 14, {
        isStatic: true,
        isSensor: true,
        label: 'skyway-entry',
        collisionFilter: { category: COLLISION_CATEGORY.PLAYFIELD },
      }),
    );

    // 7. 3× OrbitNode Angled OrbitApex Magnetic Coil Recess (Right-Mid above Upper-Right Flipper)
    const bankAngle = this.dropBankAngle;
    const bankPositions = [
      { x: 278, y: 392 },
      { x: 282, y: 418 },
      { x: 286, y: 444 },
    ];
    bodies.push(
      Matter.Bodies.rectangle(306, 418, 8, 96, {
        isStatic: true,
        label: 'drop-bank-backing',
        restitution: 0.62,
        friction: 0.002,
        frictionStatic: 0.002,
        collisionFilter: { category: COLLISION_CATEGORY.PLAYFIELD },
      }),
      this.wallSegment({ x: 310, y: 364 }, { x: 280, y: 378 }, 8, 'drop-bank-bevel-top', 0.55),
      Matter.Bodies.circle(298, 375, 7, {
        isStatic: true,
        label: 'drop-bank-backing',
        restitution: 0.55,
        friction: 0.002,
        frictionStatic: 0.002,
        collisionFilter: { category: COLLISION_CATEGORY.PLAYFIELD },
      }),
      Matter.Bodies.circle(293, 405, 4.5, {
        isStatic: true,
        label: 'drop-bank-backing',
        restitution: 0.6,
        friction: 0.002,
        frictionStatic: 0.002,
        collisionFilter: { category: COLLISION_CATEGORY.PLAYFIELD },
      }),
      Matter.Bodies.circle(297, 431, 4.5, {
        isStatic: true,
        label: 'drop-bank-backing',
        restitution: 0.6,
        friction: 0.002,
        frictionStatic: 0.002,
        collisionFilter: { category: COLLISION_CATEGORY.PLAYFIELD },
      }),
      this.wallSegment({ x: 292, y: 458 }, { x: 310, y: 484 }, 8, 'drop-bank-bevel-bot', 0.5),
    );
    bankPositions.forEach((pos, id) => {
      const body = Matter.Bodies.rectangle(pos.x, pos.y, 10, 22, {
        isStatic: true,
        angle: bankAngle,
        label: `drop-target-${id}`,
        restitution: 0.7,
        friction: 0.002,
        frictionStatic: 0.002,
        collisionFilter: { category: COLLISION_CATEGORY.PLAYFIELD },
      });
      bodies.push(body);
      // Recessed magnetic catch pocket sensor (active once target is knocked down)
      bodies.push(
        Matter.Bodies.circle(pos.x + 5, pos.y, 12, {
          isStatic: true,
          isSensor: true,
          label: `drop-pocket-${id}`,
          collisionFilter: { category: COLLISION_CATEGORY.PLAYFIELD },
        }),
      );
      this.dropTargets.push({
        id,
        x: pos.x,
        y: pos.y,
        angle: bankAngle,
        body,
        isDown: false,
        flashMs: 0,
        downAtMs: -Infinity,
        pocketCooldownMs: 0,
      });
    });

    // 8. Left Volt Spinner Sensor (framed inside left-orbit lane x: 12..56)
    bodies.push(
      Matter.Bodies.rectangle(this.spinnerPos.x, this.spinnerPos.y, this.spinnerPos.width, 18, {
        isStatic: true,
        isSensor: true,
        label: 'volt-spinner',
        collisionFilter: { category: COLLISION_CATEGORY.PLAYFIELD },
      }),
    );

    // 9. Mirrored Wall-Mounted Angled ZAP Slant Bumpers (clear of both outlane throats)
    const zapSpecs: {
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
        y: 600,
        angle: -0.30,
        kickNormal: { x: Math.cos(-0.30), y: Math.sin(-0.30) },
      },
      {
        id: 2,
        side: 'right',
        x: 305,
        y: 600,
        angle: 0.30,
        kickNormal: { x: -Math.cos(0.30), y: -Math.sin(0.30) },
      },
    ];
    for (const sp of zapSpecs) {
      const width = 9;
      const height = 28;
      const body = Matter.Bodies.rectangle(sp.x, sp.y, width, height, {
        isStatic: true,
        angle: sp.angle,
        chamfer: { radius: 4 },
        restitution: 0.65,
        friction: 0.005,
        frictionStatic: 0.005,
        label: `zap-bumper:${sp.id}`,
        collisionFilter: {
          category: COLLISION_CATEGORY.PLAYFIELD,
          mask: COLLISION_CATEGORY.BALL,
        },
      });
      bodies.push(body);
      this.zapBumpers.push({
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

    // 10. Compact Flipper-Safe Tesla Slingshots (angled bottoms parallel to inlane guides)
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
      this.slingshots.push({ side, vertices: verts, normal, flashMs: 0, flexMs: 0, chainLevel: 0 });
    };

    addSlingshot('left', leftSlingVerts, { x: 0.70, y: -0.71 });
    addSlingshot('right', rightSlingVerts, { x: -0.70, y: -0.71 });

    // D-F-I-R Bottom Rollover Lanes
    const bottomSpec = [
      { label: 'D', x: 26, y: 690 },
      { label: 'F', x: 54, y: 690 },
      { label: 'I', x: 268, y: 690 },
      { label: 'R', x: 296, y: 690 },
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

    // 12. Outlane CapacitorNode -> TowerCore Kickback Sensors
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

    // 13. ScoutNode Upper-Left Cheek-Relay Switch Zapper (solid bouncy relay)
    bodies.push(
      Matter.Bodies.circle(this.scoutNodeScout.x, this.scoutNodeScout.y, this.scoutNodeScout.radius, {
        isStatic: true,
        label: 'scoutNode-scout',
        restitution: 0.82,
        friction: 0.002,
        frictionStatic: 0.002,
        collisionFilter: { category: COLLISION_CATEGORY.PLAYFIELD },
      }),
    );

    // 14. CapacitorNode Left-Wall Static-Charge Capacitor Node + Surge-Gated Enclosure Barrier
    bodies.push(
      Matter.Bodies.circle(
        this.capacitorNodeCapacitor.x,
        this.capacitorNodeCapacitor.y,
        this.capacitorNodeCapacitor.radius,
        {
          isStatic: true,
          label: 'capacitorNode-capacitor',
          restitution: 0.85,
          friction: 0.002,
          frictionStatic: 0.002,
          collisionFilter: { category: COLLISION_CATEGORY.PLAYFIELD },
        },
      ),
    );
    this.capacitorNodeEnclosureBodies = [
      this.wallSegment({ x: 12, y: 512 }, { x: 54, y: 516 }, 6, 'capacitorNode-enclosure', 0.72),
      this.wallSegment({ x: 54, y: 516 }, { x: 54, y: 556 }, 6, 'capacitorNode-enclosure', 0.72),
      this.wallSegment({ x: 54, y: 556 }, { x: 12, y: 560 }, 6, 'capacitorNode-enclosure', 0.72),
    ];
    for (const eb of this.capacitorNodeEnclosureBodies) {
      eb.collisionFilter.category = COLLISION_CATEGORY.PLAYFIELD;
      eb.collisionFilter.mask = COLLISION_CATEGORY.BALL;
      bodies.push(eb);
    }

    // 15. SweepA Cove Guard (seals cove during SweepB & SweepC) + Stationary SweepB Target
    this.sweepACoveGuard = this.wallSegment(
      { x: 280, y: 376 },
      { x: 292, y: 460 },
      8,
      'sweepA-cove-guard',
      0.65,
    );
    this.sweepACoveGuard.collisionFilter = {
      category: COLLISION_CATEGORY.PLAYFIELD,
      mask: 0,
    };
    bodies.push(this.sweepACoveGuard);

    this.sweepACove.sweepB.body = Matter.Bodies.circle(
      this.sweepACove.sweepB.x,
      this.sweepACove.sweepB.y,
      this.sweepACove.sweepB.radius,
      {
        isStatic: true,
        label: 'sweepB-target',
        restitution: 0.75,
        friction: 0.002,
        frictionStatic: 0.002,
        collisionFilter: { category: COLLISION_CATEGORY.PLAYFIELD, mask: 0 },
      },
    );
    bodies.push(this.sweepACove.sweepB.body);

    // 16. 4-Stage BossStage2 Arena (EGG -> BOSSSTAGE1 -> BOSSSTAGE2 -> STONES -> BOSS3CORE BOSS)
    this.dynamoBossBodyRadius = this.dynamoBoss.radius;
    this.dynamoBossBody = Matter.Bodies.circle(
      this.dynamoBoss.x,
      this.dynamoBoss.y,
      this.dynamoBossBodyRadius,
      {
        isStatic: true,
        label: 'dynamo-boss',
        restitution: 0.7,
        friction: 0.002,
        frictionStatic: 0.002,
        collisionFilter: { category: COLLISION_CATEGORY.PLAYFIELD },
      },
    );
    bodies.push(this.dynamoBossBody);

    // 17. Charge-Gated Volt-Warp Circuit Gate (upper-mid right -> top V-O-L-T crown)
    bodies.push(
      Matter.Bodies.circle(this.voltWarp.x, this.voltWarp.y, this.voltWarp.radius, {
        isStatic: true,
        isSensor: true,
        label: 'volt-warp-gate',
        collisionFilter: { category: COLLISION_CATEGORY.PLAYFIELD },
      }),
    );

    Matter.Composite.add(this.world, bodies);
  }

  private setDynamoBossBodyRadius(radius: number): void {
    if (this.dynamoBossBody && this.dynamoBossBodyRadius === radius) return;
    if (this.dynamoBossBody) {
      Matter.Composite.remove(this.world, this.dynamoBossBody);
    }
    this.dynamoBossBodyRadius = radius;
    this.dynamoBossBody = Matter.Bodies.circle(this.dynamoBoss.x, this.dynamoBoss.y, radius, {
      isStatic: true,
      label: 'dynamo-boss',
      restitution: 0.7,
      friction: 0.002,
      frictionStatic: 0.002,
      collisionFilter: { category: COLLISION_CATEGORY.PLAYFIELD },
    });
    Matter.Composite.add(this.world, this.dynamoBossBody);
  }

  private triggerHaptic(durationMs = 15): void {
    haptics.triggerCollision(durationMs);
  }

  syncHardwareMods(): void {
    this.bossArena.setBonusDamage(
      this.state.toolsetStore.getBossBonusDamage('table3') + this.state.tempBossBonusDamage,
    );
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
      frictionAir: BALL_CONFIG.frictionAir,
      density: BALL_CONFIG.density,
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
      this.plungerRestingY - BALL_CONFIG.radius,
    );
    Matter.Composite.add(this.world, body);
    this.ball = body;
    this.balls.push({
      body,
      roll: createBallRoll(),
      rollPhase: 0,
      rollAngle: 0,
      prevX: body.position.x,
      prevY: body.position.y,
    });

    this.resetCatchEncounter();
    this.resetTeslaRoulette();
    this.resetVoltWarpCircuit();
    this.resetOrbitNodeTraps();
    this.capacitorLaunchArmed = false;
    this.sweepACoveDwellMs.clear();
    this.activeTopLaneContacts.clear();
    this.activeBottomLaneContacts.clear();
    this.cameraFocusBallId = body.id;
    this.centerPinFlashMs = 0;
    this.lastCenterPinHitMs.clear();
    this.plungerPullRatio = 0;
    this.plungerIsDragging = false;
    this.plungerVisualPull = 0;
    this.plungerSpringVelocity = 0;
    this.plungerRecoil = 0;
    this.plungerBlastMs = 0;
    this.ballSaverAutoLaunchMs = 0;
    this.upperFlipperPhaseFlashMs = 0;
    Matter.Body.setPosition(this.plungerTipBody, {
      x: this.plungerCenterX,
      y: this.plungerRestingY + 6,
    });
    this.plungerGateOpen = true;
    this.plungerGateFlashMs = 0;
    this.plungerGateBody.collisionFilter.mask = 0;
    this.spinnerAngVel = 0;
    this.spinnerAccumulatedHalfTurns = 0;
    this.spinnerFlashMs = 0;
    this.spinnerFirstPassUsed = false;
    this.lastSpinnerContactMs = -Infinity;
    this.spinnerPassChargeScale = 0.5;
    this.pendingZapResolutions = [];
    this.rescueBoost.armed = false;
    this.rescueBoost.projectileActive = false;
    this.rescueBoost.hasLaunchedThisBall = false;
    this.rescueBoost.peakReached = false;
    this.rescueBoost.minYSeen = 800;
    this.capacitorLaunch.active = false;
    this.capacitorLaunchArmed = false;
    this.sweepACoveDwellMs.clear();
    this.rampRide.active = false;
    this.skillShotLane = Math.floor(Math.random() * 4);
    this.skillShotActive = true;
    this.skillShotWindowMs = 0;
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
    this.voltVaultHits = 0;
    this.voltVaultCycles = 0;
    this.resetVaultSwitchesAndDoor();
    this.martDoorHits = 0;
    this.martFenceFlashMs = 0;
    this.martFenceCooldownMs = 0;
    this.surgeRampTrips = 0;
    this.towerCoreTower.orbPips = 0;
    this.towerCoreTower.orbFlashMs = 0;
    this.towerCoreTower.baseFlashMs = 0;
    this.towerCoreTower.baseCooldownMs = 0;
    this.towerCoreTower.orbStruckThisRide = false;
    this.syncCapacitorNodeEnclosure();
    this.capacitorNodeEnclosure.openProgress = 0;
    this.capacitorNodeEnclosure.flashMs = 0;
    this.capacitorNodeEnclosure.cooldownMs = 0;
    this.skywayBoss.active = false;
    this.skywayBossDeferredByCatch = false;
    this.resetCatchEncounter();
    this.resetTeslaRoulette();
    this.teslaRouletteDeferred = false;
    this.resetVoltWarpCircuit();
    this.resetOrbitNodeTraps();
    this.capacitorLaunchArmed = false;
    this.sweepACoveDwellMs.clear();
    this.voltWarp.lit = false;
    this.voltWarp.flashMs = 0;
    this.cameraFocusBallId = null;
    this.centerPinFlashMs = 0;
    this.lastCenterPinHitMs.clear();
    if (this.dynamoBoss.phase !== 'ANCHOR') {
      this.audio.stopBossMusic();
    }
    this.resetDynamoBossToEgg(0);
    this.capacitorNodeCapacitor.tier = 0;
    this.capacitorNodeCapacitor.chargeProgress = 0;
    this.capacitorNodeCapacitor.activeFlashMs = 0;
    this.capacitorNodeCapacitor.cooldownMs = 0;
    this.leftKickbackFlashMs = 0;
    this.rightKickbackFlashMs = 0;
    this.leftKickbackRecoilMs = 0;
    this.rightKickbackRecoilMs = 0;
    this.kickbackUpgradeFlashMs = 0;
    this.scoutNodeScout.activeFlashMs = 0;
    this.scoutNodeScout.cycleCount = 0;
    this.scoutNodeScout.chargeHits = 0;
    this.scoutNodeScout.inContact = false;
    this.scoutNodeScout.debounceMs = 0;
    this.resetSweepACove();
    this.zapBumpers.forEach((z) => {
      z.lit = false;
      z.flashMs = 0;
      z.recoilMs = 0;
    });
    this.zapChainCount = 0;
    this.audio.stopCaptureModeMusic();
    this.topLanes.forEach((l) => {
      l.lit = false;
      l.flashMs = 0;
    });
    this.bottomLanes.forEach((l) => {
      l.lit = false;
      l.flashMs = 0;
    });
    this.resetDropBank(false);
    this.syncHardwareMods();
    this.clearSavedRunState();
    this.spawnBallInPlunger();
    this.state.showBanner(
      'INCIDENT RESPONSE',
      'ROE FREE · ML/CL/NA/HA READY!',
      '#FFF8CC',
      '#B57C12',
      2200,
    );
  }

  isBallInPlungerLane(): boolean {
    if (this.bossArena.isActive() || this.capacitorLaunch.active || this.rampRide.active) return false;
    return this.ball.position.x > 316 && this.ball.position.y > 190;
  }

  private isBallHeldForCamera(body: Matter.Body): boolean {
    if (this.teslaRoulette.capturedBallId === body.id) return true;
    if (this.catchEncounter.capturedBallId === body.id) return true;
    if (this.orbitNodeTraps.some((t) => t.ballId === body.id)) return true;
    if (this.isBallWarping(body.id)) return true;
    if (
      this.capacitorLaunch.active &&
      this.balls[this.capacitorLaunch.activeBallIndex]?.body.id === body.id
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
      if (this.isBallInPlungerLane()) {
        this.capacitorLaunchArmed = false;
      }
    }
    this.syncPlungerTipBody();
  }

  getEffectivePlungerPull(): number {
    return Math.max(this.plungerPullRatio, Math.max(0, this.plungerVisualPull));
  }

  getVoltLaneForPower(pullRatio: number): number {
    const p = Math.max(0, Math.min(1, pullRatio));
    if (p < 0.71) return 3; // HA
    if (p < 0.81) return 2; // NA
    if (p < 0.91) return 1; // CL
    return 0; // ML
  }

  releasePlunger(): void {
    if (this.ballSaverAutoLaunchMs > 0) return;
    const power = this.getEffectivePlungerPull();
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

    this.capacitorLaunch.targetLane = this.getVoltLaneForPower(power);
    this.capacitorLaunchArmed = true;
    this.ball.collisionFilter.mask = BALL_COLLISION_MASK;
    this.plungerBlastMs = 260;
    this.plungerBlastPower = power;
    const impulse = 10.2 + power * 12.6;
    Matter.Body.setVelocity(this.ball, { x: 0, y: -impulse });
    this.plungerRecoil = power;
    this.skillShotWindowMs = GAME_RULES.SKILL_SHOT_WINDOW_MS;
    if (!this.featureLegendDismissed) {
      this.featureLegendDismissed = true;
      try {
        window.localStorage.setItem(ELECTRIC_LEGEND_SEEN_KEY, '1');
      } catch {
        // Ignore storage errors
      }
    }
    this.rescueBoost.hasLaunchedThisBall = true;
    this.rescueBoost.peakReached = false;
    this.rescueBoost.minYSeen = this.ball.position.y;
    this.rescueBoost.armed = false;
    if (this.state.phase === 'READY') {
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
    this.rescueBoost.projY = 790;
    this.rescueBoost.projVy = -26;
    this.rescueBoost.flashMs = 300;
    this.plungerPullRatio = 0;
    this.plungerIsDragging = false;
    this.plungerSpringVelocity = -16;
    this.audio.playPlungerLaunch(0.95);
    return true;
  }

  setFlipperPressed(side: 'left' | 'right', pressed: boolean): void {
    if (this.bossArena.isActive()) {
      if (side === 'left') this.bossArena.setLeftFlipper(pressed);
      else this.bossArena.setRightFlipper(pressed);
      return;
    }
    if (side === 'left') {
      if (pressed && !this.leftFlipper.pressed) {
        if (this.teslaRoulette.phase === 'ROULETTE') {
          this.brakeTeslaRoulette();
        }
        this.rotateLaneLights(-1);
        this.audio.playFlipperUp();
      }
      this.leftFlipper.pressed = pressed;
    } else {
      if (pressed && !this.rightFlipper.pressed) {
        if (this.teslaRoulette.phase === 'ROULETTE') {
          this.brakeTeslaRoulette();
        }
        this.rotateLaneLights(1);
        this.audio.playFlipperUp();
      }
      this.rightFlipper.pressed = pressed;
      this.upperRightFlipper.pressed = pressed;
    }
  }

  releaseAllFlippers(): void {
    this.leftFlipper.pressed = false;
    this.rightFlipper.pressed = false;
    this.upperRightFlipper.pressed = false;
    this.bossArena.setLeftFlipper(false);
    this.bossArena.setRightFlipper(false);
  }

  private rotateLaneLights(dir: -1 | 1): void {
    const rotate = (lanes: ElectricRolloverLane[]): void => {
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
      if (this.rampRide.active && this.balls[this.rampRide.ballIndex]?.body === inst.body) continue;
      if (this.capacitorLaunch.active && this.balls[this.capacitorLaunch.activeBallIndex]?.body === inst.body) continue;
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

  ejectFromItemShop(): void {
    this.martDoorHits = 0;
    this.martFenceFlashMs = 260;
    this.martCooldownMs = 1000;
    this.state.itemShopOpen = false;
    this.state.phase = 'PLAYING';
    Matter.Body.setPosition(this.ball, { x: this.voltMartGatePos.x - 10, y: this.voltMartGatePos.y + 24 });
    Matter.Body.setVelocity(this.ball, { x: -3.8, y: 6.4 });
    this.martFlashMs = 450;
    this.state.showBanner('ARMORY EXIT', 'SECURITY GLASS LOCKED!', PALETTE.WHITE, '#1E7482', 1400);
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
        const isA = pair.bodyA.label === 'ball';
        const isB = pair.bodyB.label === 'ball';
        if (!isA && !isB) continue;
        const ballBody = isA ? pair.bodyA : pair.bodyB;
        const other = isA ? pair.bodyB : pair.bodyA;
        if (other.label.startsWith('top-lane-')) {
          this.activeTopLaneContacts.delete(`${ballBody.id}:${Number(other.label.slice(9))}`);
        } else if (other.label.startsWith('bottom-lane-')) {
          this.activeBottomLaneContacts.delete(Number(other.label.slice(12)));
        } else if (other.label === 'scoutNode-scout') {
          this.scoutNodeScout.inContact = false;
        }
      }
    });
  }

  private handleBallCollision(ballBody: Matter.Body, other: Matter.Body): void {
    const label = other.label;

    if (label === 'center-pin') {
      const prevPinMs = this.lastCenterPinHitMs.get(ballBody.id) ?? -Infinity;
      if (this.elapsedMs - prevPinMs < 65) return;
      this.lastCenterPinHitMs.set(ballBody.id, this.elapsedMs);
      this.centerPinFlashMs = 150;
      const dx = ballBody.position.x - this.centerPinPos.x;
      const dy = ballBody.position.y - this.centerPinPos.y;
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
      this.state.addScore(SCORE_VALUES.POP_BUMPER * xAtk, true, b.x, b.y - 12, '#FFE066');
      this.state.shopStore.addCredits(CREDIT_REWARDS.POP_BUMPER);
      this.state.reportMissionEvent('bumpers', b.x, b.y);
      this.stepCapacitorNodeCharge(1);
      this.armVoltWarpCircuit();
      this.audio.playPopBumper();
      this.spawnLightningArc(
        b.x,
        b.y,
        this.bumpers[(id + 1) % 3].x,
        this.bumpers[(id + 1) % 3].y,
        '#5CE1E6',
      );
      return;
    }

    if (label.startsWith('top-lane-')) {
      const idx = Number(label.slice(9));
      const contactKey = `${ballBody.id}:${idx}`;
      if (this.activeTopLaneContacts.has(contactKey) || this.topLaneDebounceMs[idx] > 0) return;
      this.activeTopLaneContacts.add(contactKey);
      this.topLaneDebounceMs[idx] = 45;
      const lane = this.topLanes[idx];
      lane.lit = true;
      lane.flashMs = 350;
      if (this.skillShotActive) {
        this.skillShotActive = false;
        this.skillShotWindowMs = 0;
        if (idx === this.skillShotLane) {
          this.state.addScore(SCORE_VALUES.SKILL_SHOT, true, lane.x, lane.y, '#FFE066');
          this.state.shopStore.addCredits(CREDIT_REWARDS.SKILL_SHOT);
          this.state.showBanner(
            'IMAGING SKILL SHOT!',
            `+${SCORE_VALUES.SKILL_SHOT.toLocaleString()} PTS · +${CREDIT_REWARDS.SKILL_SHOT}P`,
            '#FFF8CC',
            '#B57C12',
            2000,
          );
        } else {
          this.state.addScore(SCORE_VALUES.TOP_LANE, true, lane.x, lane.y, '#5CE1E6');
        }
      } else {
        this.state.addScore(SCORE_VALUES.TOP_LANE, true, lane.x, lane.y, '#5CE1E6');
      }
      this.audio.playTopLaneLit(idx);
      if (this.topLanes.every((l) => l.lit)) {
        this.topLanes.forEach((l) => (l.lit = false));
        this.state.awardTopLanesComplete(180, 120);
        this.audio.playTopLanesComplete();
      }
      return;
    }

    if (label.startsWith('bottom-lane-')) {
      const idx = Number(label.slice(12));
      if (
        this.teslaRoulette.phase !== 'IDLE' ||
        this.activeBottomLaneContacts.has(idx) ||
        this.bottomLaneDebounceMs[idx] > 0
      ) {
        return;
      }
      this.activeBottomLaneContacts.add(idx);
      this.bottomLaneDebounceMs[idx] = 45;
      const lane = this.bottomLanes[idx];
      lane.lit = true;
      lane.flashMs = 350;
      this.state.addScore(SCORE_VALUES.APEX_LANE, true, lane.x, lane.y, '#F2C94C');
      this.audio.playTopLaneLit(idx);
      if (this.bottomLanes.every((l) => l.lit)) {
        if (
          this.catchEncounter.active ||
          this.skywayBoss.active ||
          this.state.upgradeModeActive ||
          this.bossArena.isActive()
        ) {
          this.teslaRouletteDeferred = true;
          this.state.showBanner(
            'SCANNER QUEUED!',
            'AFTER CURRENT EVENT',
            '#FFF8CC',
            '#9A6A10',
            1800,
          );
        } else {
          this.state.awardArcTeslaOpen(this.teslaRoulette.x, this.teslaRoulette.y);
          this.activateTeslaRoulette();
        }
        this.audio.playTopLanesComplete();
      }
      return;
    }

    if (label === 'sling-kicker-left' || label === 'sling-kicker-right') {
      const side = label === 'sling-kicker-left' ? 'left' : 'right';
      if (this.slingshotCooldownMs[side] > 0) return;
      if (side === 'left' && ballBody.position.x < 74) return;
      if (side === 'right' && ballBody.position.x > 248) return;
      this.slingshotCooldownMs[side] = 110;
      const sling = this.slingshots.find((s) => s.side === side)!;

      if (this.slingshotChainTimerMs > 0) {
        this.slingshotChainCount += 1;
      } else {
        this.slingshotChainCount = 1;
      }
      this.slingshotChainTimerMs = 1100;

      const inVel = ballBody.velocity;
      const inSpeed = Math.hypot(inVel.x, inVel.y);
      const speedBonus = Math.max(0, Math.min(2.6, (inSpeed - 2.0) * 0.24));
      const scatter = 0.94 + Math.random() * 0.12;
      const kick = Math.max(8.6, (PHYSICS_DEFAULTS.slingshotKickSpeed * 1.75 + speedBonus) * scatter);
      const chainHitLevel = Math.min(2, this.slingshotChainCount);

      if (this.slingshotChainCount >= 2) {
        this.slingshotChainCount = 0;
        const breakX =
          sling.normal.x * (2.6 + Math.random() * 1.8) + (Math.random() - 0.5) * 0.6;
        const breakY = -(11.8 + Math.random() * 1.6);
        Matter.Body.setVelocity(ballBody, { x: breakX, y: breakY });
      } else {
        const angleJitter = (Math.random() - 0.5) * 0.22;
        const cosA = Math.cos(angleJitter);
        const sinA = Math.sin(angleJitter);
        const rotX = sling.normal.x * cosA - sling.normal.y * sinA;
        const rotY = Math.min(-0.58, sling.normal.x * sinA + sling.normal.y * cosA);
        const nLen = Math.hypot(rotX, rotY) || 1;
        const jNx = rotX / nLen;
        const jNy = rotY / nLen;
        Matter.Body.setVelocity(ballBody, {
          x: jNx * kick,
          y: jNy * kick + Math.max(-0.8, Math.min(1.2, inVel.y * 0.14)),
        });
      }

      sling.flashMs = chainHitLevel >= 2 ? 200 : 150;
      sling.flexMs = 220;
      sling.chainLevel = chainHitLevel;
      this.camera.triggerShake(chainHitLevel >= 2 ? 1.8 : 1.3, 80);

      const midX = (sling.vertices[0].x + sling.vertices[2].x) * 0.5;
      const midY = (sling.vertices[0].y + sling.vertices[2].y) * 0.5;
      this.lightningBolts.push({
        x1: midX,
        y1: midY,
        x2: midX + sling.normal.x * 16,
        y2: midY + sling.normal.y * 16,
        lifeMs: 140,
        maxLifeMs: 140,
        color: chainHitLevel >= 2 ? '#FFE066' : '#5CE1E6',
      });

      this.state.addScore(
        SCORE_VALUES.SLINGSHOT,
        true,
        ballBody.position.x,
        ballBody.position.y - 10,
        chainHitLevel >= 2 ? '#FFE066' : '#5CE1E6',
      );
      this.audio.playSlingshot();
      return;
    }

    if (label === 'plunger-gate' && !this.plungerGateOpen) {
      this.plungerGateFlashMs = 180;
      this.audio.playSlingshot();
      return;
    }

    if (label.startsWith('zap-bumper:')) {
      const id = Number(label.split(':')[1]);
      const kicker = this.zapBumpers.find((z) => z.id === id);
      if (!kicker) return;
      const strikeKey = `${id}:${ballBody.id}`;
      const lastHit = this.lastZapHitMs.get(strikeKey) ?? -Infinity;
      if (this.elapsedMs - lastHit <= 120) return;
      this.lastZapHitMs.set(strikeKey, this.elapsedMs);

      const inVel = ballBody.velocity;
      const inSpeed = Math.hypot(inVel.x, inVel.y);
      if (this.elapsedMs - this.lastAnyZapHitMs < 1600) {
        this.zapChainCount += 1;
      } else {
        this.zapChainCount = 1;
      }
      this.lastAnyZapHitMs = this.elapsedMs;

      const dirX = kicker.side === 'left' ? 1 : -1;
      if (inVel.y < -3.5) {
        const clearX =
          kicker.side === 'left'
            ? Math.max(ballBody.position.x, kicker.x + 17)
            : Math.min(ballBody.position.x, kicker.x - 17);
        this.pendingZapResolutions.push({
          body: ballBody,
          pos: { x: clearX, y: Math.min(ballBody.position.y, kicker.y + 8) },
          vel: { x: dirX * 13.5, y: -10.5 },
        });
        this.zapChainCount = 0;
      } else if (this.zapChainCount >= 2) {
        this.zapChainCount = 0;
        this.pendingZapResolutions.push({
          body: ballBody,
          vel: { x: dirX * (4.2 + Math.random() * 0.6), y: -(11.2 + Math.random() * 0.8) },
        });
      } else {
        const speedKick = 9.4 + Math.min(2.6, Math.max(0, (inSpeed - 2) * 0.25));
        this.pendingZapResolutions.push({
          body: ballBody,
          vel: { x: kicker.kickNormal.x * speedKick, y: kicker.kickNormal.y * speedKick },
        });
      }

      kicker.lit = true;
      kicker.flashMs = 240;
      kicker.recoilMs = 150;
      const xAtk = this.state.powerBoostActive ? 2 : 1;
      this.state.addScore(300 * xAtk, true, kicker.x + dirX * 14, kicker.y - 12, '#FFE066');
      this.addVoltCharge(10);
      this.audio.playPopBumper();

      if (this.zapBumpers.every((z) => z.lit)) {
        this.zapBumpers.forEach((z) => (z.lit = false));
        this.state.addScore(SCORE_VALUES.SIDE_KICKER_PAIR_BONUS * xAtk, true, 161, 574, '#5CE1E6');
        this.state.shopStore.addCredits(CREDIT_REWARDS.SIDE_KICKER_PAIR_BONUS);
        this.addVoltCharge(15);
        this.spawnLightningArc(17, 600, 305, 600, '#5CE1E6');
        this.audio.playBankClear();
        this.state.showBanner(
          'HASH PAIR SYNC!',
          '+1,000 PTS · +15% IMG',
          PALETTE.WHITE,
          '#1E7482',
          1600,
        );
      }
      return;
    }

    if (label === 'volt-spinner') {
      if (this.elapsedMs - this.lastSpinnerContactMs < 120) return;
      const speed = Math.hypot(ballBody.velocity.x, ballBody.velocity.y);
      if (speed < 0.8) return;
      this.lastSpinnerContactMs = this.elapsedMs;
      this.state.reportSpinnerPass(this.spinnerPos.x, this.spinnerPos.y, this.elapsedMs);

      const dir = ballBody.velocity.y <= 0 ? 1 : -1;
      const isFirstPass = !this.spinnerFirstPassUsed;
      if (isFirstPass) this.spinnerFirstPassUsed = true;

      const spinImpulse = isFirstPass
        ? Math.max(0.62, Math.min(1.15, speed * 0.09))
        : Math.max(0.14, Math.min(1.05, speed * 0.06));
      this.spinnerPassChargeScale = isFirstPass
        ? Math.max(3.0, Math.min(4.0, (speed / 10) * 3.2))
        : Math.max(0.35, Math.min(1.35, speed / 12));

      if (isFirstPass) {
        this.addVoltCharge(45);
      }
      if (Math.sign(this.spinnerAngVel) === dir) {
        this.spinnerAngVel = dir * Math.max(Math.abs(this.spinnerAngVel), spinImpulse);
      } else {
        this.spinnerAngVel = dir * spinImpulse;
      }
      this.spinnerFlashMs = 140;
      return;
    }

    if (label.startsWith('drop-target-')) {
      if (this.sweepACove.phase !== 'SWEEPA') return;
      const id = Number(label.slice(12));
      const dt = this.dropTargets[id];
      if (!dt || dt.isDown) return;
      dt.isDown = true;
      dt.downAtMs = this.elapsedMs;
      dt.pocketCooldownMs = 0;
      dt.flashMs = 300;
      dt.body.collisionFilter.mask = 0;
      const xAtk = this.state.powerBoostActive ? 2 : 1;
      this.state.addScore(SCORE_VALUES.DROP_TARGET * xAtk, true, dt.x - 16, dt.y, '#5CE1E6');
      this.state.shopStore.addCredits(CREDIT_REWARDS.DROP_TARGET);
      this.state.reportMissionEvent('drop_targets', dt.x, dt.y);
      this.addVoltCharge(12);
      this.stepCapacitorNodeCharge(1);
      this.audio.playDropTargetHit();
      if (this.dropTargets.every((t) => t.isDown)) {
        this.dropBankResetTimerMs = 0;
        this.resetOrbitNodeTraps(true, true);
        this.sweepACove.phase = 'SWEEPB';
        const ek = this.sweepACove.sweepB;
        ek.hits = 0;
        ek.flashMs = 340;
        ek.recoilMs = 0;
        ek.cooldownMs = 180;
        if (this.sweepACoveGuard) {
          this.sweepACoveGuard.collisionFilter.mask = COLLISION_CATEGORY.BALL;
        }
        if (ek.body) {
          ek.body.collisionFilter.mask = 0xffffffff;
        }
        this.ejectBallsInsideSweepACove(true);
        this.state.bankClears += 1;
        this.state.addScore(SCORE_VALUES.BANK_CLEAR, true, 254, 396, '#5CE1E6');
        this.state.shopStore.addCredits(CREDIT_REWARDS.BANK_CLEAR);
        this.armVoltWarpCircuit();
        this.audio.playBankClear();
        this.spawnLightningArc(284, 386, ek.x, ek.y, '#5CE1E6');
        this.spawnLightningArc(288, 444, ek.x, ek.y, '#FFE066');
        this.state.showBanner(
          'DAEMON DETECTED!',
          'HIT 3X TO EXPOSE WORM!',
          PALETTE.WHITE,
          '#1E7482',
          2200,
        );
      }
      return;
    }

    if (label.startsWith('drop-pocket-')) {
      if (this.sweepACove.phase !== 'SWEEPA') return;
      const id = Number(label.slice(12));
      const dt = this.dropTargets[id];
      if (!dt || !dt.isDown) return;
      if (this.elapsedMs - dt.downAtMs < 260 || dt.pocketCooldownMs > 0) return;
      if (this.orbitNodeTraps.some((t) => t.targetId === id || t.ballId === ballBody.id)) return;
      if (this.isBallWarping(ballBody.id) || this.capacitorLaunch.active) return;
      if (ballBody.id === this.teslaRoulette.capturedBallId) return;
      if (ballBody.id === this.catchEncounter.capturedBallId) return;
      if (this.rampRide.active && this.balls[this.rampRide.ballIndex]?.body.id === ballBody.id) {
        return;
      }

      const slotX = dt.x + 4;
      const slotY = dt.y;
      ballBody.collisionFilter.mask = 0;
      Matter.Body.setPosition(ballBody, { x: slotX, y: slotY });
      Matter.Body.setVelocity(ballBody, { x: 0, y: 0 });
      Matter.Body.setAngularVelocity(ballBody, 0);

      this.orbitNodeTraps.push({
        targetId: id,
        ballId: ballBody.id,
        slotX,
        slotY,
        timerMs: 0,
        durationMs: 750,
        midTickPlayed: false,
      });
      dt.flashMs = 320;
      this.audio.playElectricCapacitorStep(1);
      this.triggerHaptic(14);
      this.spawnLightningArc(295, 375, slotX, slotY, '#5CE1E6');
      return;
    }

    if (label === 'sweepB-target') {
      if (this.sweepACove.phase !== 'SWEEPB') return;
      const ek = this.sweepACove.sweepB;
      const rawDx = ballBody.position.x - ek.x;
      const rawDy = ballBody.position.y - ek.y;
      const dist = Math.hypot(rawDx, rawDy) || 1;
      const nx = rawDx / dist;
      const ny = rawDy / dist;
      const sep = ek.radius + BALL_CONFIG.radius + 1.5;
      Matter.Body.setPosition(ballBody, { x: ek.x + nx * sep, y: ek.y + ny * sep });
      Matter.Body.setVelocity(ballBody, { x: nx * 10.2, y: ny * 10.2 });

      if (ek.cooldownMs > 0) return;
      ek.cooldownMs = 200;
      ek.hits += 1;
      ek.flashMs = 260;
      ek.recoilMs = 150;
      const xAtk = this.state.powerBoostActive ? 2 : 1;
      this.state.addScore(500 * xAtk, true, ek.x - 10, ek.y - 16, '#FFE066');
      this.state.shopStore.addCredits(25);
      this.addVoltCharge(12);
      this.stepCapacitorNodeCharge(1);
      this.armVoltWarpCircuit();
      this.audio.playElectricSweepSnap();
      this.triggerHaptic(16);
      this.camera.triggerShake(1.4, 90);
      this.spawnLightningArc(ek.x, ek.y, ballBody.position.x, ballBody.position.y, '#5CE1E6');
      if (ek.hits >= ek.maxHits) {
        this.startSweepCLoop();
      } else {
        this.state.showBanner(
          'DAEMON HIT!',
          `ISOLATE ${ek.hits}/${ek.maxHits} -> WORM!`,
          '#FFF8CC',
          '#1E7482',
          1300,
        );
      }
      return;
    }

    if (label.startsWith('vault-switch-')) {
      const swId = Number(label.slice(13));
      this.activateVaultSwitch(swId, 'BALL');
      return;
    }

    if (label === 'tesla-vault-scoop') {
      if (this.vaultCooldownMs > 0 || this.bossArena.isActive()) return;
      // Closed/sliding metallic floor doors allow ball to roll right across until fully OPEN
      if (this.teslaVaultDoor.phase !== 'OPEN') return;
      this.vaultCooldownMs = 1600;
      const ejectSide = Math.random() < 0.5 ? -1 : 1;
      const ejectX = this.teslaVaultPos.x + ejectSide * 18;
      const ejectY = this.teslaVaultPos.y + 20;

      if (
        this.catchEncounter.active ||
        this.state.upgradeModeActive ||
        this.teslaRoulette.phase !== 'IDLE'
      ) {
        this.voltVaultFlashMs = 220;
        Matter.Body.setPosition(ballBody, { x: ejectX, y: ejectY });
        Matter.Body.setVelocity(ballBody, { x: ejectSide * 3.8, y: 5.8 });
        this.audio.playPopBumper();
        this.state.popups.push({
          x: this.teslaVaultPos.x,
          y: this.teslaVaultPos.y - 22,
          text: this.state.upgradeModeActive
            ? 'UPG PAUSE'
            : this.teslaRoulette.phase !== 'IDLE'
              ? 'ROULETTE'
              : 'CATCH PAUSE',
          color: '#FFE066',
          lifeMs: 800,
          maxLifeMs: 800,
        });
        return;
      }

      this.voltVaultFlashMs = 520;
      this.teslaVaultDoor.flashMs = 520;
      this.voltVaultCycles += 1;
      this.state.addScore(SCORE_VALUES.CAVE_ENTRY, true, this.teslaVaultPos.x, this.teslaVaultPos.y - 12, '#FFE066');
      this.state.shopStore.addCredits(CREDIT_REWARDS.CAVE_ENTRY);
      this.state.reportMissionEvent('center_pocket', this.teslaVaultPos.x, this.teslaVaultPos.y);
      this.audio.playCaveEnter();
      this.triggerHaptic(22);
      this.camera.triggerShake(2.0, 120);

      // 1 entry completes a full Vault Cycle, then retracts scoop, closes doors, & resets switches
      this.teslaVaultDoor.phase = 'CLOSING';
      this.teslaVaultDoor.timerMs = 0;

      if (this.voltVaultCycles >= 3) {
        this.voltVaultCycles = 0;
        this.bossArena.start(getBossArenaConfig('table3'), this.state.easyMode, {
          baseRadius: this.state.shopStore.getCenterPinRadius(),
          kickBonus: this.state.shopStore.getCenterPinKickBonus(),
          variantOddsMult: this.state.shopStore.getVariantOddsMultiplier(),
        }, this.state.ballColorIndex);
        return;
      }
      if (this.voltVaultCycles === 1) {
        if (this.balls.length < 2) {
          this.spawnMultiball();
          this.state.showBanner(
            'AIRLOCK CYCLE 1/3!',
            '2-BALL CONTAINMENT!',
            '#FFF8CC',
            '#B57C12',
            2200,
          );
        } else {
          this.state.addScore(1200, true, this.teslaVaultPos.x, this.teslaVaultPos.y - 16, '#FFE066');
          this.state.shopStore.addCredits(50);
          this.state.showBanner(
            'AIRLOCK CYCLE 1/3!',
            'TRIAGE BOOST ACTIVE!',
            '#FFF8CC',
            '#B57C12',
            1900,
          );
        }
      } else {
        this.state.addScore(1200, true, this.teslaVaultPos.x, this.teslaVaultPos.y - 16, '#5CE1E6');
        this.state.shopStore.addCredits(50);
        this.addVoltCharge(25);
        if (this.balls.length < 2) {
          this.spawnMultiball();
        }
        this.state.showBanner(
          'AIRLOCK CYCLE 2/3!',
          '1 MORE CYCLE FOR LAZARUS!',
          PALETTE.WHITE,
          '#1E7482',
          2200,
        );
      }
      Matter.Body.setPosition(ballBody, { x: ejectX, y: ejectY });
      Matter.Body.setVelocity(ballBody, { x: ejectSide * 3.8, y: 6.2 });
      return;
    }

    if (label === 'volt-mart-fence') {
      if (this.martFenceCooldownMs > 0) return;
      this.martFenceCooldownMs = 260;
      this.martFenceFlashMs = 240;
      const xAtk = this.state.powerBoostActive ? 2 : 1;
      this.state.addScore(150 * xAtk, true, 258, 214, '#5CE1E6');
      this.audio.playElectricScoutPulse();
      this.triggerHaptic(10);
      this.spawnLightningArc(ballBody.position.x, ballBody.position.y, 262, 224, '#5CE1E6');
      if (this.martDoorHits < 3) {
        this.state.popups.push({
          x: 248,
          y: 222,
          text: 'HIT GATE!',
          color: '#FFE066',
          lifeMs: 750,
          maxLifeMs: 750,
        });
      }
      return;
    }

    if (label === 'volt-mart-door') {
      if (this.martCooldownMs > 0) return;
      this.martCooldownMs = 420;
      this.martFlashMs = 300;
      if (this.state.upgradeModeActive && this.martDoorHits >= 2) {
        Matter.Body.setVelocity(ballBody, { x: -4.2, y: 5.4 });
        this.audio.playPopBumper();
        this.state.popups.push({
          x: this.voltMartGatePos.x,
          y: this.voltMartGatePos.y - 18,
          text: 'UPG PAUSE',
          color: '#FFE066',
          lifeMs: 800,
          maxLifeMs: 800,
        });
        return;
      }
      this.martDoorHits += 1;
      if (this.martDoorHits < 3) {
        this.state.addScore(SCORE_VALUES.SHOP_DOOR_HIT, true, this.voltMartGatePos.x, this.voltMartGatePos.y - 10, '#5CE1E6');
        this.state.shopStore.addCredits(CREDIT_REWARDS.SHOP_DOOR_HIT);
        this.state.reportMissionEvent('armory_door', this.voltMartGatePos.x, this.voltMartGatePos.y);
        this.spawnLightningArc(266, 248, 294, 246, '#FFE066');
        this.state.showBanner(
          'ARMORY GATE',
          `GLASS LOCK ${this.martDoorHits}/3`,
          PALETTE.WHITE,
          '#1E7482',
          1300,
        );
        this.audio.playDropTargetHit();
      } else {
        this.martCooldownMs = 1500;
        this.state.itemShopOpen = true;
        this.state.phase = 'ITEM_SHOP';
        this.state.reportMissionEvent('armory_door', this.voltMartGatePos.x, this.voltMartGatePos.y);
        this.audio.playItemShopOpen();
        this.onOpenItemShop?.();
      }
      return;
    }

    if (label === 'towerCore-tower-base') {
      const at = this.towerCoreTower;
      at.baseFlashMs = 200;
      if (at.baseCooldownMs > 0) return;
      at.baseCooldownMs = 600;
      this.state.addScore(150, true, at.x, at.y - 14, '#FFE066');
      this.audio.playPopBumper();
      this.triggerHaptic(10);
      this.state.popups.push({
        x: at.x,
        y: at.y - 26,
        text: 'SURGE RAMP!',
        color: '#FFE066',
        lifeMs: 750,
        maxLifeMs: 750,
      });
      return;
    }

    if (label === 'surge-ramp-entry') {
      if (this.rampCooldownMs > 0 || this.rampRide.active || ballBody.velocity.y > -2.2) return;
      this.rampCooldownMs = 1800;
      this.surgeRampFlashMs = 400;
      this.towerCoreTower.orbStruckThisRide = false;
      const idx = this.balls.findIndex((b) => b.body === ballBody);
      this.rampRide = { active: true, type: 'surge', progress: 0, ballIndex: Math.max(0, idx) };
      this.audio.playElectricScoutPulse();
      this.triggerHaptic(12);
      return;
    }

    if (label === 'skyway-entry') {
      if (
        this.skywayCooldownMs > 0 ||
        this.rampRide.active ||
        this.capacitorLaunchArmed ||
        this.plungerGateOpen ||
        ballBody.velocity.y > -3.0
      ) return;
      this.skywayCooldownMs = 2000;
      const idx = this.balls.findIndex((b) => b.body === ballBody);
      this.rampRide = { active: true, type: 'skyway', progress: 0, ballIndex: Math.max(0, idx) };
      this.state.skywayPipCount += 1;
      this.state.rampCompletions += 1;
      this.state.addScore(SCORE_VALUES.SKYWAY_RAMP, true, 180, 48, '#5CE1E6');
      this.state.shopStore.addCredits(CREDIT_REWARDS.SKYWAY_RAMP);
      this.state.reportMissionEvent('skyway_ramp', 180, 48);
      this.audio.playRampComplete();
      if (this.state.skywayPipCount >= 5 && !this.skywayBoss.active) {
        this.state.skywayPipCount = 0;
        if (this.catchEncounter.active || this.state.upgradeModeActive) {
          this.skywayBossDeferredByCatch = true;
          this.state.showBanner(
            'SKYWAY BOSS QUEUED!',
            this.state.upgradeModeActive ? 'AFTER UPG MODE' : 'AFTER CAPTURE MODE',
            PALETTE.WHITE,
            '#126E82',
            1500,
          );
        } else {
          this.startSkywayBoss();
        }
      } else {
        this.state.showBanner(
          'FIBER BUS RUN!',
          `BOSS CHARGE ${this.state.skywayPipCount}/5`,
          PALETTE.WHITE,
          '#1E7482',
          1700,
        );
      }
      return;
    }

    if (label === 'kickback-left' || label === 'kickback-right') {
      const side = label === 'kickback-left' ? 'left' : 'right';
      if (this.kickbackCooldownMs[side] > 0 || this.state.spinnerCharge < 100) return;
      this.kickbackCooldownMs[side] = 1000;
      this.state.spinnerCharge = 0;
      if (side === 'left') {
        this.leftKickbackFlashMs = 550;
        this.leftKickbackRecoilMs = 340;
      } else {
        this.rightKickbackFlashMs = 550;
        this.rightKickbackRecoilMs = 340;
      }
      Matter.Body.setVelocity(ballBody, {
        x: side === 'left' ? 0.55 : -0.55,
        y: -17.5,
      });
      this.state.showBanner(
        'RECOVERY SAVE!',
        'WRITE-BLOCKER KICKBACK!',
        '#FFF8CC',
        '#1E7482',
        1800,
      );
      this.spawnLightningArc(
        ballBody.position.x,
        ballBody.position.y,
        ballBody.position.x,
        ballBody.position.y - 160,
        '#FFE066',
      );
      this.audio.playElectricKickback();
      this.state.recordKickbackSave();
      return;
    }

    if (label === 'scoutNode-scout') {
      const ds = this.scoutNodeScout;
      if (ds.debounceMs > 0) return;
      ds.debounceMs = 180;
      ds.activeFlashMs = 340;
      ds.chargeHits += 1;

      // Crisp bouncy relay rebound away from ScoutNode
      const dx = ballBody.position.x - ds.x;
      const dy = ballBody.position.y - ds.y;
      const dist = Math.hypot(dx, dy) || 1;
      const nx = dx / dist;
      const ny = dy / dist;
      const curSpd = Math.hypot(ballBody.velocity.x, ballBody.velocity.y);
      const outSpd = Math.max(7.6, Math.min(11.5, curSpd * 1.08));
      this.pendingZapResolutions.push({
        body: ballBody,
        vel: { x: nx * outSpd, y: ny * outSpd },
      });

      const xAtk = this.state.powerBoostActive ? 2 : 1;
      if (ds.chargeHits < 2) {
        this.state.addScore(300 * xAtk, true, ds.x, ds.y - 16, '#FFE066');
        this.state.shopStore.addCredits(15);
        this.addVoltCharge(6);
        this.audio.playElectricScoutPulse();
        this.triggerHaptic(12);
        this.spawnLightningArc(ds.x - 16, ds.y, ds.x + 16, ds.y, '#FFE066');
        this.state.popups.push({
          x: ds.x,
          y: ds.y - 22,
          text: 'CHEEK 1/2!',
          color: '#FFE066',
          lifeMs: 750,
          maxLifeMs: 750,
        });
      } else {
        ds.chargeHits = 0;
        ds.cycleCount += 1;
        this.state.addScore(600 * xAtk, true, ds.x, ds.y - 16, '#FFE066');
        this.state.shopStore.addCredits(30);
        this.addVoltCharge(12);
        this.audio.playElectricCapacitorStep(3);
        this.triggerHaptic(18);
        this.camera.triggerShake(1.4, 85);

        const unlitSw =
          this.teslaVaultDoor.phase === 'LOCKED'
            ? this.vaultSwitches.find((s) => !s.lit)
            : undefined;
        if (unlitSw) {
          this.spawnLightningArc(ds.x, ds.y, unlitSw.x, unlitSw.y, '#FFE066');
          this.spawnLightningArc(ds.x, ds.y, unlitSw.x, unlitSw.y, '#5CE1E6');
          this.activateVaultSwitch(unlitSw.id, 'SCOUTNODE');
        } else {
          this.state.addScore(1200 * xAtk, true, ds.x, ds.y - 26, '#5CE1E6');
          this.addVoltCharge(20);
          this.spawnLightningArc(ds.x, ds.y, this.teslaVaultPos.x, this.teslaVaultPos.y, '#5CE1E6');
          this.state.popups.push({
            x: ds.x,
            y: ds.y - 24,
            text: 'CHEEK OVERLOAD!',
            color: '#5CE1E6',
            lifeMs: 900,
            maxLifeMs: 900,
          });
        }
      }
      return;
    }

    if (label === 'capacitorNode-enclosure') {
      if (this.capacitorNodeEnclosure.open || this.capacitorNodeEnclosure.cooldownMs > 0) return;
      this.capacitorNodeEnclosure.cooldownMs = 350;
      this.capacitorNodeEnclosure.flashMs = 240;
      this.state.addScore(100, true, 46, 512, '#5CE1E6');
      this.audio.playElectricScoutPulse();
      this.triggerHaptic(8);
      this.spawnLightningArc(54, 516, 54, 556, '#5CE1E6');
      this.state.popups.push({
        x: 62,
        y: 506,
        text: 'SURGE 1X!',
        color: '#FFE066',
        lifeMs: 750,
        maxLifeMs: 750,
      });
      return;
    }

    if (label === 'capacitorNode-capacitor') {
      const mc = this.capacitorNodeCapacitor;
      if (mc.cooldownMs > 0) return;
      mc.cooldownMs = 150;
      const dx = ballBody.position.x - mc.x;
      const dy = ballBody.position.y - mc.y;
      const dist = Math.hypot(dx, dy) || 1;
      const nx = dx / dist;
      const ny = dy / dist;
      const sep = mc.radius + BALL_CONFIG.radius + 1;
      Matter.Body.setPosition(ballBody, { x: mc.x + nx * sep, y: mc.y + ny * sep });
      Matter.Body.setVelocity(ballBody, { x: Math.max(4.2, nx * 9.2), y: ny * 9.2 });

      if (mc.tier < 2) {
        mc.activeFlashMs = 260;
        this.state.addScore(300, true, mc.x + 12, mc.y - 14, '#5CE1E6');
        this.state.shopStore.addCredits(15);
        this.stepCapacitorNodeCharge(2);
        this.triggerHaptic(14);
      } else {
        mc.tier = 0;
        mc.chargeProgress = 0;
        mc.activeFlashMs = 380;
        this.state.addScore(1000, true, mc.x + 14, mc.y - 16, '#FFE066');
        this.state.shopStore.addCredits(45);
        this.addVoltCharge(15);
        this.state.multiplier = Math.min(GAME_RULES.MAX_MULTIPLIER, this.state.multiplier + 1);
        this.audio.playElectricCapacitorStep(3);
        this.triggerHaptic(22);
        this.camera.triggerShake(1.8, 100);
        this.spawnLightningArc(mc.x, mc.y, this.dynamoBoss.x, this.dynamoBoss.y, '#5CE1E6');
        this.advanceDynamoFromCapacitorNode();
      }
      return;
    }

    if (label === 'volt-warp-gate') {
      const vw = this.voltWarp;
      if (!vw.lit || this.capacitorLaunch.active) return;
      if (this.isBallWarping(ballBody.id) || this.isBallInOrbitNodeTrap(ballBody.id)) return;
      if ((vw.ballCooldowns.get(ballBody.id) ?? 0) > 0) return;
      if (ballBody.id === this.teslaRoulette.capturedBallId) return;
      if (ballBody.id === this.catchEncounter.capturedBallId) return;
      if (this.rampRide.active && this.balls[this.rampRide.ballIndex]?.body.id === ballBody.id) {
        return;
      }

      const activeTargets = new Set(vw.rides.map((r) => r.targetLane));
      const unlitAvailable = this.topLanes.filter((l) => !l.lit && !activeTargets.has(l.index));
      const unlitAny = this.topLanes.filter((l) => !l.lit);
      const anyAvailable = this.topLanes.filter((l) => !activeTargets.has(l.index));
      const pool =
        unlitAvailable.length > 0
          ? unlitAvailable
          : unlitAny.length > 0
            ? unlitAny
            : anyAvailable.length > 0
              ? anyAvailable
              : this.topLanes;
      const chosen = pool[Math.floor(Math.random() * pool.length)].index;
      const laneAng = (236 + (chosen + 0.5) * 17) * DEG_TO_RAD;
      const exitX = 180 + Math.cos(laneAng) * 126;
      const exitY = 198 + Math.sin(laneAng) * 126;

      ballBody.collisionFilter.mask = 0;
      Matter.Body.setVelocity(ballBody, { x: 0, y: 0 });
      Matter.Body.setAngularVelocity(ballBody, 0);

      vw.rides.push({
        ballId: ballBody.id,
        progress: 0,
        targetLane: chosen,
        exitX,
        exitY,
      });
      vw.ballCooldowns.set(ballBody.id, 2200);
      vw.flashMs = 450;

      if (this.balls.length > 1) {
        if (vw.multiballGraceMs > 0) {
          vw.multiballGraceMs = 0;
          vw.lit = false;
        } else {
          vw.multiballGraceMs = 2500;
          vw.lit = true;
        }
      } else {
        vw.multiballGraceMs = 0;
        vw.lit = false;
      }

      this.state.addScore(1000, true, vw.x, vw.y - 18, '#FFE066');
      this.state.shopStore.addCredits(30);
      this.addVoltCharge(15);
      this.audio.playElectricCapacitorStep(3);
      this.triggerHaptic(18);
      this.camera.triggerShake(1.6, 110);
      this.spawnLightningArc(vw.x, vw.y, 218, 56, '#5CE1E6');
      this.state.showBanner(
        'SAS BUS WARP!',
        vw.multiballGraceMs > 0
          ? 'MULTIBALL: 2ND BALL CAN WARP!'
          : `ROUTING TO ${this.topLanes[chosen].label} SLOT! +1,200`,
        PALETTE.WHITE,
        '#126E82',
        1800,
      );
      return;
    }

    if (label === 'dynamo-boss') {
      const db = this.dynamoBoss;
      if (this.isDynamoHidden()) return;
      // Always apply clean radial outward deflection so balls never trap or wedge
      const rawDx = ballBody.position.x - db.x;
      const rawDy = ballBody.position.y - db.y;
      const dist = Math.hypot(rawDx, rawDy) || 1;
      let nx = rawDx / dist;
      let ny = rawDy / dist;
      if (Math.abs(nx) < 0.15 && ny < 0) {
        nx = rawDx >= 0 ? 0.24 : -0.24;
        const nLen = Math.hypot(nx, ny) || 1;
        nx /= nLen;
        ny /= nLen;
      }
      const isVulnHit = db.phase === 'BOSS' && !db.shieldActive;
      const kickSpeed = isVulnHit ? 10.8 : 9.8;
      const sep = db.radius + BALL_CONFIG.radius + 1.5;
      Matter.Body.setPosition(ballBody, { x: db.x + nx * sep, y: db.y + ny * sep });
      Matter.Body.setVelocity(ballBody, { x: nx * kickSpeed, y: ny * kickSpeed });

      if (db.hitCooldownMs > 0 || db.postDefeatCooldownMs > 0) return;
      db.hitCooldownMs = 220;

      if (db.stage === 'EGG' || db.stage === 'BOSSSTAGE1' || db.stage === 'BOSSSTAGE2') {
        this.advanceDynamoStageHit(ballBody.position.x, ballBody.position.y);
        return;
      }

      if (db.stage === 'STONES') {
        db.hitFlashMs = 220;
        db.recoilMs = 120;
        this.state.addScore(300, true, db.x, db.y - 16, '#5CE1E6');
        this.audio.playElectricBossHit(false);
        this.triggerHaptic(12);
        this.state.popups.push({
          x: db.x,
          y: db.y - 26,
          text: `STONES ${db.stonesCollected}/3!`,
          color: '#72F2FA',
          lifeMs: 700,
          maxLifeMs: 700,
        });
        return;
      }

      if (db.stage === 'EVOLVING') {
        db.hitFlashMs = 160;
        return;
      }

      // BOSS (Boss3Core)
      if (db.shieldActive) {
        db.hitFlashMs = 180;
        this.state.addScore(250, true, db.x, db.y - 18, '#5CE1E6');
        this.audio.playElectricBossHit(false);
        this.triggerHaptic(12);
        this.camera.triggerShake(1.2, 70);
        this.spawnLightningArc(db.x, db.y, ballBody.position.x, ballBody.position.y, '#5CE1E6');
        this.state.popups.push({
          x: db.x,
          y: db.y - 26,
          text: 'GUARDED!',
          color: '#5CE1E6',
          lifeMs: 650,
          maxLifeMs: 650,
        });
        return;
      }

      const dmg = this.state.powerBoostActive ? 2 : 1;
      db.hp = Math.max(0, db.hp - dmg);
      db.hitFlashMs = 280;
      db.recoilMs = 180;
      this.audio.playElectricBossHit(true);
      this.triggerHaptic(20);
      this.camera.triggerShake(2.2, 110);
      this.spawnLightningArc(db.x, db.y, ballBody.position.x, ballBody.position.y, '#FFE066');

      if (db.hp > 0) {
        this.audio.setBossMusicEnraged(db.hp <= 2);
        this.state.addScore(1000, true, db.x, db.y - 18, '#FFE066');
        this.state.shopStore.addCredits(35);
      } else {
        this.audio.stopBossMusic();
        this.audio.playBossDefeatCue();
        const mult = db.isVariant ? 2 : 1;
        this.state.addScore(15_000 * mult, false, db.x, db.y - 16, '#FFE066');
        this.state.shopStore.addCredits(750 * mult);
        this.state.completeChallenge('bossBreaker', db.x, db.y);
        const stageNote = this.upgradeBallStageFromBoss();
        this.triggerHaptic(32);
        this.camera.triggerShake(3.0, 220);
        this.state.showBanner(
          `${db.isVariant ? '★ VARIANT ' : ''}WIPER CORE DEFEATED!`,
          `+${(20_000 * mult).toLocaleString('en-US')} PTS · +${1000 * mult}P${stageNote}`,
          '#FFF8CC',
          '#B57C12',
          2600,
        );
        this.resetDynamoBossToEgg(2400);
      }
      return;
    }
  }

  isDynamoHidden(): boolean {
    return (
      this.skywayBoss.active ||
      this.catchEncounter.active ||
      this.state.upgradeModeActive ||
      this.bossArena.isActive() ||
      this.teslaRoulette.phase !== 'IDLE'
    );
  }

  private stepCapacitorNodeCharge(amount: number): void {
    const mc = this.capacitorNodeCapacitor;
    if (mc.tier >= 2) return;
    mc.chargeProgress += amount;
    while (mc.chargeProgress >= 2 && mc.tier < 2) {
      mc.chargeProgress -= 2;
      mc.tier = (mc.tier + 1) as 0 | 1 | 2;
      mc.activeFlashMs = 260;
      this.audio.playElectricCapacitorStep(mc.tier);
      this.state.popups.push({
        x: mc.x + 12,
        y: mc.y - 20,
        text: mc.tier === 2 ? 'DISCHARGE READY!' : 'STATIC +1',
        color: mc.tier === 2 ? '#FFE066' : '#5CE1E6',
        lifeMs: 850,
        maxLifeMs: 850,
      });
    }
  }

  private upgradeBallStageFromBoss(): string {
    const alreadyMaster = this.state.ballColorIndex >= 3;
    if (!alreadyMaster) {
      this.state.ballColorIndex += 1;
      this.state.ballColorMultiplier = Math.min(
        GAME_RULES.MAX_MULTIPLIER,
        this.state.ballColorMultiplier + 1,
      );
    }
    const theme = this.state.getBallColorTheme();
    return alreadyMaster ? ' · MASTER MAX!' : ` · ${theme.name} BALL!`;
  }

  private syncCapacitorNodeEnclosure(): void {
    const open = this.towerCoreTower.orbPips >= 1;
    this.capacitorNodeEnclosure.open = open;
    const mask = open ? 0 : COLLISION_CATEGORY.BALL;
    for (const eb of this.capacitorNodeEnclosureBodies) {
      eb.collisionFilter.mask = mask;
    }
  }

  private resetSweepACove(): void {
    const tc = this.sweepACove;
    tc.phase = 'SWEEPA';
    tc.sweepB.hits = 0;
    tc.sweepB.flashMs = 0;
    tc.sweepB.recoilMs = 0;
    tc.sweepB.cooldownMs = 0;
    tc.sweepC.active = false;
    tc.sweepC.isVariant = false;
    tc.sweepC.headU = 0;
    tc.sweepC.wavePhase = 0;
    tc.sweepC.hitAwarded = false;
    tc.sweepC.flashMs = 0;
    tc.sweepC.lastHitMs = -Infinity;
    if (this.sweepACoveGuard) {
      this.sweepACoveGuard.collisionFilter.mask = 0;
    }
    if (tc.sweepB.body) {
      tc.sweepB.body.collisionFilter.mask = 0;
    }
  }

  sampleSweepCSpline(u: number): { x: number; y: number; angle: number } {
    // Table1-SideBossA-scale loop emerging from Top Cove (306,377) -> sweeping across mid-playfield -> diving into Bottom Cove (310,449)
    const pts: readonly Vec2[] = [
      { x: 306, y: 377 },
      { x: 274, y: 368 },
      { x: 214, y: 344 },
      { x: 148, y: 394 },
      { x: 156, y: 466 },
      { x: 224, y: 492 },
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

    const holeEnv = Math.sin(Math.PI * clamped);
    const wave = Math.sin(clamped * 15 - this.sweepACove.sweepC.wavePhase) * 4.5 * holeEnv;
    return {
      x: x0 + nx * wave,
      y: y0 + ny * wave,
      angle: Math.atan2(dy, dx),
    };
  }

  private startSweepCLoop(forceVariant?: boolean): void {
    const tc = this.sweepACove;
    const ek = tc.sweepB;
    const el = tc.sweepC;
    if (ek.body) {
      ek.body.collisionFilter.mask = 0;
    }
    if (this.sweepACoveGuard) {
      this.sweepACoveGuard.collisionFilter.mask = COLLISION_CATEGORY.BALL;
    }
    this.dropBankResetTimerMs = 0;
    this.resetOrbitNodeTraps(true, false);
    this.ejectBallsInsideSweepACove(false);
    tc.phase = 'SWEEPC';
    const isVariant = forceVariant !== undefined ? forceVariant : this.state.rollVariant(0.22);
    el.active = true;
    el.isVariant = isVariant;
    el.headU = 0;
    el.wavePhase = 0;
    el.hitAwarded = false;
    el.flashMs = isVariant ? 280 : 180;
    el.lastHitMs = -Infinity;

    this.audio.playSideBossARoar();
    if (isVariant) {
      this.audio.playVariantSparkle(0.3);
    }
    this.camera.triggerShake(isVariant ? 2.4 : 1.8, 150);
    this.triggerHaptic(24);
    this.spawnLightningArc(286, 376, 224, 348, isVariant ? '#FFE066' : '#5CE1E6');
    this.state.showBanner(
      isVariant ? '★ VARIANT WORM!' : 'RANSOMWARE WORM!',
      isVariant ? '2X BONUS + BALL UP + 2X FRENZY!' : 'HIT IT FOR BALL UP + 2X FRENZY!',
      '#FFF8CC',
      isVariant ? '#A83232' : '#1E7482',
      2100,
    );
  }

  private getSweepACoveGuardX(y: number): number {
    const clampedY = Math.max(376, Math.min(460, y));
    return 280 + ((clampedY - 376) / 84) * 12;
  }

  private isBallInSweepACove(pos: Vec2, marginPx = 0): boolean {
    return (
      pos.y >= 364 &&
      pos.y <= 476 &&
      pos.x <= 316 &&
      pos.x >= this.getSweepACoveGuardX(pos.y) - marginPx
    );
  }

  private ejectBallFromSweepACove(inst: ElectricBallInstance, avoidDaemon: boolean): void {
    const pos = inst.body.position;
    const goUpper = pos.y < 418;
    const target = avoidDaemon
      ? { x: 266, y: goUpper ? 378 : 458 }
      : {
          x: Math.min(266, this.getSweepACoveGuardX(pos.y) - 18),
          y: Math.max(380, Math.min(456, pos.y)),
        };
    const velocity = avoidDaemon
      ? { x: -9.5, y: goUpper ? -4.5 : 3.5 }
      : { x: -9.2, y: goUpper ? -3.5 : 2.5 };

    inst.body.collisionFilter.mask = BALL_COLLISION_MASK;
    Matter.Body.setPosition(inst.body, target);
    Matter.Body.setVelocity(inst.body, velocity);
    inst.prevX = target.x;
    inst.prevY = target.y;
    this.sweepACoveDwellMs.delete(inst.body.id);
    this.spawnLightningArc(pos.x, pos.y, target.x, target.y, '#5CE1E6');
  }

  private ejectBallsInsideSweepACove(avoidDaemon: boolean): void {
    for (const inst of this.balls) {
      const id = inst.body.id;
      if (
        this.isBallWarping(id) ||
        this.isBallInOrbitNodeTrap(id) ||
        this.teslaRoulette.capturedBallId === id ||
        this.catchEncounter.capturedBallId === id
      ) {
        continue;
      }
      if (this.isBallInSweepACove(inst.body.position, 6)) {
        this.ejectBallFromSweepACove(inst, avoidDaemon);
      }
    }
  }

  private stepSweepACove(fixedDtMs: number): void {
    const tc = this.sweepACove;
    const ek = tc.sweepB;
    const el = tc.sweepC;

    if (this.sweepACoveGuard) {
      this.sweepACoveGuard.collisionFilter.mask =
        tc.phase === 'SWEEPA' ? 0 : COLLISION_CATEGORY.BALL;
    }
    if (ek.body) {
      ek.body.collisionFilter.mask =
        tc.phase === 'SWEEPB' && !this.isDynamoHidden() ? 0xffffffff : 0;
    }

    if (tc.phase !== 'SWEEPA') {
      for (const inst of this.balls) {
        const id = inst.body.id;
        if (
          this.isBallWarping(id) ||
          this.isBallInOrbitNodeTrap(id) ||
          this.teslaRoulette.capturedBallId === id ||
          this.catchEncounter.capturedBallId === id
        ) {
          this.sweepACoveDwellMs.delete(id);
          continue;
        }
        if (this.isBallInSweepACove(inst.body.position, 4)) {
          this.ejectBallFromSweepACove(inst, tc.phase === 'SWEEPB');
        }
      }
    } else {
      for (const inst of this.balls) {
        const id = inst.body.id;
        if (
          this.isBallWarping(id) ||
          this.isBallInOrbitNodeTrap(id) ||
          this.teslaRoulette.capturedBallId === id ||
          this.catchEncounter.capturedBallId === id ||
          !this.isBallInSweepACove(inst.body.position, 2)
        ) {
          this.sweepACoveDwellMs.delete(id);
          continue;
        }
        const speed = Math.hypot(inst.body.velocity.x, inst.body.velocity.y);
        if (speed < 1.8) {
          const dwell = (this.sweepACoveDwellMs.get(id) ?? 0) + fixedDtMs;
          if (dwell >= 450) {
            this.ejectBallFromSweepACove(inst, false);
          } else {
            this.sweepACoveDwellMs.set(id, dwell);
          }
        } else {
          this.sweepACoveDwellMs.delete(id);
        }
      }
    }

    ek.animMs += fixedDtMs;
    ek.flashMs = Math.max(0, ek.flashMs - fixedDtMs);
    ek.recoilMs = Math.max(0, ek.recoilMs - fixedDtMs);
    ek.cooldownMs = Math.max(0, ek.cooldownMs - fixedDtMs);

    if (tc.phase !== 'SWEEPC' || !el.active) return;

    el.flashMs = Math.max(0, el.flashMs - fixedDtMs);
    el.wavePhase += fixedDtMs * 0.0075;
    if (this.state.phase === 'PLAYING') {
      const speedPerSec = el.hitAwarded ? 0.48 : 0.28;
      el.headU += (speedPerSec * fixedDtMs) / 1000;
    }

    if (
      this.elapsedMs - el.lastHitMs >= 150 &&
      !this.rampRide.active &&
      !this.capacitorLaunch.active &&
      !this.state.isTilted &&
      this.state.phase === 'PLAYING'
    ) {
      const sampleCount = 11;
      for (const inst of this.balls) {
        if (this.isBallWarping(inst.body.id) || this.isBallInOrbitNodeTrap(inst.body.id)) continue;
        if (this.capacitorLaunch.active && inst.body === this.ball) continue;
        const bx = inst.body.position.x;
        const by = inst.body.position.y;
        let hitSeg = false;
        for (let i = 0; i < sampleCount; i++) {
          const frac = i / (sampleCount - 1);
          const u = el.headU - frac * el.bodyLenU * 0.88;
          if (u <= 0.05 || u >= 0.95) continue;
          const pt = this.sampleSweepCSpline(u);
          const segRadius = i === 0 ? 14 : Math.max(7.5, 11.5 - frac * 3.5);
          const dx = bx - pt.x;
          const dy = by - pt.y;
          const dist = Math.hypot(dx, dy);
          if (dist <= BALL_CONFIG.radius + segRadius) {
            el.lastHitMs = this.elapsedMs;
            const nx = dist > 0.01 ? dx / dist : 0;
            const ny = dist > 0.01 ? dy / dist : 1;
            const curVel = inst.body.velocity;
            const bounceSpeed = Math.max(
              10.5,
              Math.min(14.5, Math.hypot(curVel.x, curVel.y) * 1.08 + 3.2),
            );
            Matter.Body.setVelocity(inst.body, {
              x: nx * bounceSpeed,
              y: ny * bounceSpeed,
            });
            this.spawnLightningArc(pt.x, pt.y, bx, by, el.isVariant ? '#FFE066' : '#5CE1E6');

            if (!el.hitAwarded) {
              el.hitAwarded = true;
              el.flashMs = 340;
              const mult = el.isVariant ? 2 : 1;
              const stageNote =
                this.state.ballColorIndex >= 3
                  ? (() => {
                      this.state.addScore(3000 * mult, false, pt.x, pt.y - 24, '#FFE066');
                      return ' · +3K MASTER!';
                    })()
                  : this.upgradeBallStageFromBoss();
              this.state.addScore(SCORE_VALUES.MINI_BOSS_HIT * mult, false, pt.x, pt.y - 10, '#FFE066');
              this.state.shopStore.addCredits(CREDIT_REWARDS.MINI_BOSS_HIT * mult);
              this.state.frenzyRemainingMs = Math.max(
                this.state.frenzyRemainingMs,
                12_000,
              );
              this.armVoltWarpCircuit();
              this.audio.playSideBossAHit();
              this.triggerHaptic(26);
              this.camera.triggerShake(2.2, 130);
              this.state.showBanner(
                el.isVariant ? '★ VARIANT WORM HIT!' : 'WORM QUARANTINED!',
                `+${(3000 * mult).toLocaleString('en-US')} PTS · 2X FRENZY${stageNote}`,
                '#FFF8CC',
                el.isVariant ? '#A83232' : '#1E7482',
                2300,
              );
            } else {
              el.flashMs = 160;
              this.state.addScore(600, true, pt.x, pt.y - 8, '#5CE1E6');
              this.audio.playDropTargetHit();
              this.triggerHaptic(14);
            }
            hitSeg = true;
            break;
          }
        }
        if (hitSeg) break;
      }
    }

    if (el.headU >= 1 + el.bodyLenU) {
      this.resetSweepACove();
      this.sweepACoveDwellMs.clear();
      this.resetDropBank(true);
    }
  }

  private resetLightningStones(): void {
    this.dynamoBoss.stonesCollected = 0;
    for (const s of this.dynamoBoss.lightningStones) {
      s.collected = false;
      s.collectPopMs = 0;
    }
  }

  private advanceDynamoStageHit(hitX: number, hitY: number): void {
    const db = this.dynamoBoss;
    db.hitFlashMs = 260;
    db.recoilMs = 150;
    db.stageHits += 1;
    db.anchorHits = db.stageHits;
    this.audio.playElectricBossHit(false);
    this.triggerHaptic(15);
    this.camera.triggerShake(1.4, 80);
    this.spawnLightningArc(db.x, db.y, hitX, hitY, '#FFE066');

    if (db.stage === 'EGG') {
      this.state.addScore(350, true, db.x, db.y - 16, '#FFE066');
      this.state.shopStore.addCredits(15);
      if (db.stageHits >= db.stageHitsRequired) {
        db.stage = 'BOSSSTAGE1';
        db.stageHits = 0;
        db.anchorHits = 0;
        db.radius = 16;
        this.setDynamoBossBodyRadius(16);
        this.audio.playElectricCapacitorStep(2);
        this.spawnLightningArc(db.x - 18, db.y - 10, db.x + 18, db.y + 10, '#5CE1E6');
        this.state.showBanner('TRIAGE COMPLETE!', 'DROPPER NODE DETECTED!', '#FFF8CC', '#B57C12', 1800);
      }
      return;
    }

    if (db.stage === 'BOSSSTAGE1') {
      this.state.addScore(450, true, db.x, db.y - 16, '#FFE066');
      this.state.shopStore.addCredits(20);
      if (db.stageHits >= db.stageHitsRequired) {
        db.stage = 'BOSSSTAGE2';
        db.stageHits = 0;
        db.anchorHits = 0;
        db.radius = 18;
        this.setDynamoBossBodyRadius(18);
        this.audio.playElectricCapacitorStep(3);
        this.spawnLightningArc(db.x - 22, db.y, db.x + 22, db.y, '#FFE066');
        this.state.showBanner('DROPPER ESCALATED!', 'LOCKER PAYLOAD ACTIVE!', '#FFF8CC', '#B57C12', 1900);
      }
      return;
    }

    if (db.stage === 'BOSSSTAGE2') {
      this.state.addScore(550, true, db.x, db.y - 16, '#FFE066');
      this.state.shopStore.addCredits(25);
      if (db.stageHits >= db.stageHitsRequired) {
        db.stage = 'STONES';
        db.stageHits = 0;
        db.anchorHits = 0;
        this.resetLightningStones();
        this.audio.playBankClear();
        for (const st of db.lightningStones) {
          this.spawnLightningArc(db.x, db.y, st.x, st.y, '#5CE1E6');
        }
        this.state.showBanner(
          'FORENSIC DISK IMAGES!',
          'COLLECT 3 TO EXPOSE WIPER CORE!',
          '#FFF8CC',
          '#1E7482',
          2200,
        );
      }
    }
  }

  private collectLightningStone(stone: LightningStoneItem): void {
    const db = this.dynamoBoss;
    if (stone.collected || db.stage !== 'STONES') return;
    stone.collected = true;
    stone.collectPopMs = 450;
    db.stonesCollected += 1;
    const xAtk = this.state.powerBoostActive ? 2 : 1;
    this.state.addScore(750 * xAtk, true, stone.x, stone.y - 14, '#FFE066');
    this.state.shopStore.addCredits(30);
    this.addVoltCharge(10);
    this.audio.playElectricCapacitorStep(Math.min(3, db.stonesCollected));
    this.triggerHaptic(18);
    this.camera.triggerShake(1.4, 85);
    this.spawnLightningArc(stone.x, stone.y, db.x, db.y, '#5CE1E6');
    db.hitFlashMs = 240;

    if (db.stonesCollected >= 3) {
      this.triggerDynamoUpgrade('3/3 DISK IMAGES!');
    } else {
      this.state.showBanner(
        `DISK IMAGE ${db.stonesCollected}/3!`,
        `${3 - db.stonesCollected} LEFT FOR WIPER CORE!`,
        '#FFF8CC',
        '#1E7482',
        1500,
      );
    }
  }

  private advanceDynamoFromCapacitorNode(): void {
    const db = this.dynamoBoss;
    if (db.stage === 'EGG' || db.stage === 'BOSSSTAGE1' || db.stage === 'BOSSSTAGE2') {
      const prevStage = db.stage;
      this.advanceDynamoStageHit(db.x, db.y);
      if (db.stage === prevStage) {
        const stageLabel =
          prevStage === 'EGG'
            ? 'TRIAGE'
            : prevStage === 'BOSSSTAGE1'
              ? 'DROPPER'
              : 'LOCKER';
        this.state.showBanner(
          'SANDBOX ISOLATION!',
          `${stageLabel} ${db.stageHits}/${db.stageHitsRequired} · ${this.state.multiplier}X!`,
          '#FFF8CC',
          '#B57C12',
          1700,
        );
      }
      return;
    }
    if (db.stage === 'STONES') {
      const nextStone = db.lightningStones.find((s) => !s.collected);
      if (nextStone) {
        this.collectLightningStone(nextStone);
      }
      return;
    }
    if (this.balls.length < 2) {
      this.spawnMultiball();
    } else {
      this.state.showBanner(
        'ISOLATION BOOST!',
        `MULTIPLIER ${this.state.multiplier}X!`,
        '#FFF8CC',
        '#B57C12',
        1800,
      );
    }
  }

  private resetDynamoBossToEgg(postDefeatCooldownMs = 0): void {
    const db = this.dynamoBoss;
    db.phase = 'ANCHOR';
    db.stage = 'EGG';
    db.x = 178;
    db.y = 378;
    db.vx = 52;
    db.radius = 15;
    db.stageHits = 0;
    db.anchorHits = 0;
    this.resetLightningStones();
    db.evoTimerMs = 0;
    db.hp = db.maxHp;
    db.timeRemainingMs = db.durationMs;
    db.shieldActive = false;
    db.shieldCycleMs = 0;
    db.hitFlashMs = 0;
    db.recoilMs = 0;
    db.hitCooldownMs = 0;
    db.postDefeatCooldownMs = postDefeatCooldownMs;
    db.deferredByOtherEvent = false;
    this.setDynamoBossBodyRadius(15);
    if (this.dynamoBossBody) {
      Matter.Body.setPosition(this.dynamoBossBody, { x: db.x, y: db.y });
    }
  }

  private triggerDynamoUpgrade(reason = '3/3 DISK IMAGES!'): void {
    const db = this.dynamoBoss;
    if (this.isDynamoHidden()) {
      db.deferredByOtherEvent = true;
      this.state.showBanner('WIPER CORE QUEUED!', 'AFTER CURRENT EVENT', '#FFF8CC', '#9A6A10', 1600);
      return;
    }
    db.deferredByOtherEvent = false;
    db.phase = 'EVOLVING';
    db.stage = 'EVOLVING';
    db.evoTimerMs = 0;
    db.stageHits = 0;
    db.anchorHits = 0;
    db.x = 178;
    db.y = 378;
    db.vx = 52;
    db.isVariant = this.state.rollVariant(0.15);
    db.hitFlashMs = 300;
    this.audio.startBossMusic('main', false);
    this.audio.playBossUpgradeCue();
    this.triggerHaptic(26);
    this.camera.triggerShake(2.4, 180);
    this.spawnLightningArc(db.x - 24, db.y, db.x + 24, db.y, '#FFE066');
    this.state.showBanner(
      'PAYLOAD DECRYPTING!',
      `WIPER CORE AWAKENS! (${reason})`,
      '#FFF8CC',
      '#B57C12',
      2200,
    );
  }

  private resetVaultSwitchesAndDoor(): void {
    for (const sw of this.vaultSwitches) {
      sw.lit = false;
      sw.flashMs = 0;
      sw.debounceMs = 0;
    }
    this.voltVaultHits = 0;
    this.teslaVaultDoor.phase = 'LOCKED';
    this.teslaVaultDoor.doorSlide = 0;
    this.teslaVaultDoor.riseProgress = 0;
    this.teslaVaultDoor.timerMs = 0;
    this.teslaVaultDoor.flashMs = 0;
  }

  private activateVaultSwitch(index: number, source: 'BALL' | 'SCOUTNODE'): void {
    const sw = this.vaultSwitches[index];
    if (!sw) return;
    if (sw.debounceMs > 0 || sw.lit || this.teslaVaultDoor.phase !== 'LOCKED') return;
    sw.debounceMs = 260;
    sw.lit = true;
    sw.flashMs = 460;
    const xAtk = this.state.powerBoostActive ? 2 : 1;
    this.state.addScore(350 * xAtk, true, sw.x, sw.y - 12, '#5CE1E6');
    this.state.shopStore.addCredits(15);
    this.spawnLightningArc(sw.x, sw.y, this.teslaVaultPos.x, this.teslaVaultPos.y, '#5CE1E6');
    this.audio.playElectricCapacitorStep(Math.min(3, this.vaultSwitches.filter((s) => s.lit).length));
    this.triggerHaptic(12);

    const litCount = this.vaultSwitches.filter((s) => s.lit).length;
    this.voltVaultHits = litCount;

    if (litCount < 4) {
      this.state.showBanner(
        source === 'SCOUTNODE' ? 'EDR PROBE TRIP!' : `TRIAGE PAD ${litCount}/4`,
        source === 'SCOUTNODE'
          ? `PAD ${litCount}/4 ISOLATED!`
          : 'HIT ALL 4 TO OPEN AIRLOCK!',
        PALETTE.WHITE,
        '#126E82',
        1450,
      );
    } else {
      this.teslaVaultDoor.phase = 'OPENING';
      this.teslaVaultDoor.timerMs = 0;
      this.teslaVaultDoor.doorSlide = 0;
      this.teslaVaultDoor.riseProgress = 0;
      this.teslaVaultDoor.flashMs = 600;
      this.audio.playBankClear();
      this.camera.triggerShake(1.8, 120);
      this.triggerHaptic(22);
      this.state.showBanner(
        `AIRLOCK C${this.voltVaultCycles + 1} OPENING!`,
        'SHOOT CENTER HATCH!',
        '#FFF8CC',
        '#B57C12',
        2100,
      );
    }
  }

  private stepTeslaVaultDoor(fixedDtMs: number): void {
    for (const sw of this.vaultSwitches) {
      sw.flashMs = Math.max(0, sw.flashMs - fixedDtMs);
      sw.debounceMs = Math.max(0, sw.debounceMs - fixedDtMs);
    }
    const vd = this.teslaVaultDoor;
    vd.flashMs = Math.max(0, vd.flashMs - fixedDtMs);
    if (vd.phase === 'OPENING') {
      vd.timerMs += fixedDtMs;
      if (vd.timerMs <= 450) {
        const t = vd.timerMs / 450;
        vd.doorSlide = t * t * (3 - 2 * t);
        vd.riseProgress = 0;
      } else if (vd.timerMs <= 900) {
        const t = (vd.timerMs - 450) / 450;
        vd.doorSlide = 1;
        vd.riseProgress = t * t * (3 - 2 * t);
      } else {
        vd.doorSlide = 1;
        vd.riseProgress = 1;
        vd.phase = 'OPEN';
        vd.timerMs = 0;
      }
    } else if (vd.phase === 'CLOSING') {
      vd.timerMs += fixedDtMs;
      if (vd.timerMs <= 325) {
        const t = vd.timerMs / 325;
        vd.riseProgress = 1 - t * t * (3 - 2 * t);
        vd.doorSlide = 1;
      } else if (vd.timerMs <= 650) {
        const t = (vd.timerMs - 325) / 325;
        vd.riseProgress = 0;
        vd.doorSlide = 1 - t * t * (3 - 2 * t);
      } else {
        this.resetVaultSwitchesAndDoor();
      }
    }
  }

  private stepTable3SignatureFeatures(fixedDtMs: number): void {
    const dtSec = fixedDtMs / 1000;
    const pausedForRide = this.rampRide.active || this.capacitorLaunch.active;

    // 0. Center Tesla Vault door slide/rise & 4 remote switch timers
    this.stepTeslaVaultDoor(fixedDtMs);

    // 1. ScoutNode Cheek-Relay timers
    this.scoutNodeScout.animMs += fixedDtMs;
    this.scoutNodeScout.activeFlashMs = Math.max(0, this.scoutNodeScout.activeFlashMs - fixedDtMs);
    this.scoutNodeScout.debounceMs = Math.max(0, this.scoutNodeScout.debounceMs - fixedDtMs);

    // 2. TowerCore Tower dynamo & orb timers
    const at = this.towerCoreTower;
    at.orbFlashMs = Math.max(0, at.orbFlashMs - fixedDtMs);
    at.baseFlashMs = Math.max(0, at.baseFlashMs - fixedDtMs);
    at.baseCooldownMs = Math.max(0, at.baseCooldownMs - fixedDtMs);
    at.dynamoPhase += dtSec * (2.6 + at.orbPips * 1.4);

    // 3. CapacitorNode capacitor & enclosure timers
    this.capacitorNodeCapacitor.animMs += fixedDtMs;
    this.capacitorNodeCapacitor.activeFlashMs = Math.max(0, this.capacitorNodeCapacitor.activeFlashMs - fixedDtMs);
    this.capacitorNodeCapacitor.cooldownMs = Math.max(0, this.capacitorNodeCapacitor.cooldownMs - fixedDtMs);
    this.capacitorNodeEnclosure.flashMs = Math.max(0, this.capacitorNodeEnclosure.flashMs - fixedDtMs);
    this.capacitorNodeEnclosure.cooldownMs = Math.max(0, this.capacitorNodeEnclosure.cooldownMs - fixedDtMs);
    const encTarget = this.capacitorNodeEnclosure.open ? 1 : 0;
    this.capacitorNodeEnclosure.openProgress +=
      (encTarget - this.capacitorNodeEnclosure.openProgress) * Math.min(1, dtSec * 8);

    // 4. SweepA Cove -> SweepB -> Enlarged Looping SweepC
    this.stepSweepACove(fixedDtMs);

    // 5. 4-Stage BossStage2 Arena & Spinning Lightning Stones
    const db = this.dynamoBoss;
    const hidden = this.isDynamoHidden();
    if (this.dynamoBossBody) {
      this.dynamoBossBody.collisionFilter.mask = hidden ? 0 : 0xffffffff;
    }
    for (const stone of db.lightningStones) {
      if (stone.collectPopMs > 0) {
        stone.collectPopMs = Math.max(0, stone.collectPopMs - fixedDtMs);
      }
    }
    if (hidden) return;

    if (db.deferredByOtherEvent && db.stage !== 'BOSS' && db.stage !== 'EVOLVING') {
      db.deferredByOtherEvent = false;
      this.triggerDynamoUpgrade('DEFERRED CHARGE!');
    }

    db.animMs += fixedDtMs;
    db.hitFlashMs = Math.max(0, db.hitFlashMs - fixedDtMs);
    db.recoilMs = Math.max(0, db.recoilMs - fixedDtMs);
    db.hitCooldownMs = Math.max(0, db.hitCooldownMs - fixedDtMs);
    db.postDefeatCooldownMs = Math.max(0, db.postDefeatCooldownMs - fixedDtMs);

    if (db.stage === 'STONES' && !pausedForRide && this.state.phase === 'PLAYING') {
      for (const inst of this.balls) {
        if (this.isBallWarping(inst.body.id) || this.isBallInOrbitNodeTrap(inst.body.id)) continue;
        if (this.capacitorLaunch.active && inst.body === this.ball) continue;
        if (inst.body.id === this.teslaRoulette.capturedBallId) continue;
        if (inst.body.id === this.catchEncounter.capturedBallId) continue;
        for (const stone of db.lightningStones) {
          if (stone.collected) continue;
          const dist = Math.hypot(inst.body.position.x - stone.x, inst.body.position.y - stone.y);
          if (dist <= 19 + BALL_CONFIG.radius) {
            this.collectLightningStone(stone);
            break;
          }
        }
      }
    }

    if (db.stage === 'EVOLVING') {
      db.evoTimerMs += fixedDtMs;
      if (db.evoTimerMs >= db.evoDurationMs) {
        db.phase = 'BOSS';
        db.stage = 'BOSS';
        db.radius = 20;
        db.hp = db.maxHp;
        db.timeRemainingMs = db.durationMs;
        db.shieldActive = false;
        db.shieldCycleMs = 0;
        db.hitFlashMs = 280;
        this.setDynamoBossBodyRadius(20);
        this.spawnLightningArc(db.x - 28, db.y, db.x + 28, db.y, '#FFE066');
      }
    } else if (db.stage === 'BOSS') {
      db.x += db.vx * dtSec;
      if (db.x <= 144) {
        db.x = 144;
        db.vx = Math.abs(db.vx);
      } else if (db.x >= 216) {
        db.x = 216;
        db.vx = -Math.abs(db.vx);
      }
      db.y = 378 + Math.sin(db.animMs * 0.0028) * 6;

      db.shieldCycleMs += fixedDtMs;
      if (!db.shieldActive && db.shieldCycleMs >= 3800) {
        db.shieldActive = true;
        db.shieldCycleMs = 0;
      } else if (db.shieldActive && db.shieldCycleMs >= 1800) {
        db.shieldActive = false;
        db.shieldCycleMs = 0;
      }

      if (!pausedForRide) {
        db.timeRemainingMs -= fixedDtMs;
        if (db.timeRemainingMs <= 0) {
          this.audio.stopBossMusic();
          this.state.showBanner(
            'WIPER CORE FLED!',
            'RE-TRIAGE TO SUMMON AGAIN',
            PALETTE.WHITE,
            '#3A4C6B',
            1800,
          );
          this.resetDynamoBossToEgg(1200);
        }
      }
    }

    if (this.dynamoBossBody) {
      Matter.Body.setPosition(this.dynamoBossBody, { x: db.x, y: db.y });
    }
  }

  private addVoltCharge(amount: number): void {
    const wasArmed = this.state.spinnerCharge >= 100;
    this.state.spinnerCharge = Math.min(100, this.state.spinnerCharge + amount);
    if (!wasArmed && this.state.spinnerCharge >= 100) {
      this.kickbackUpgradeFlashMs = 700;
      this.audio.playElectricChargeFull();
      this.state.showBanner(
        'RECOVERY ARMED!',
        'WRITE-BLOCKER KICKBACKS READY!',
        '#FFF8CC',
        '#1E7482',
        1700,
      );
    }
  }

  private spawnMultiball(): void {
    const extra = this.createBallBody(this.teslaVaultPos.x - 18, this.teslaVaultPos.y + 18);
    Matter.Body.setVelocity(extra, { x: -4.2, y: 5.4 });
    Matter.Composite.add(this.world, extra);
    this.balls.push({
      body: extra,
      roll: createBallRoll(),
      rollPhase: 0,
      rollAngle: 0,
      prevX: extra.position.x,
      prevY: extra.position.y,
    });
    this.audio.playMultiballLaunch('table3');
    this.state.showBanner(
      'CONTAINMENT MULTIBALL!',
      '2-BALL DFIR SURGE ACTIVE!',
      '#FFF8CC',
      '#B57C12',
      2400,
    );
  }

  private resetDropBank(announce: boolean): void {
    this.resetOrbitNodeTraps();
    for (const dt of this.dropTargets) {
      dt.isDown = false;
      dt.flashMs = 0;
      dt.downAtMs = -Infinity;
      dt.pocketCooldownMs = 0;
      dt.body.collisionFilter.mask = 0xffffffff;
    }
    if (announce) {
      this.state.showBanner('CONDUIT RESET', 'CLEAR ALL 3 -> DAEMON!', PALETTE.WHITE, '#1E7482', 1200);
    }
  }

  private spawnLightningArc(x1: number, y1: number, x2: number, y2: number, color: string): void {
    this.lightningBolts.push({ x1, y1, x2, y2, lifeMs: 180, maxLifeMs: 180, color });
  }

  private startSkywayBoss(): void {
    const isWingNode = Math.random() < 0.18;
    const isVariant = this.state.rollVariant(0.15);
    this.skywayBoss = {
      active: true,
      species: isWingNode ? 't3_10' : 't3_02',
      isVariant,
      x: 180,
      y: 392,
      vx: isWingNode ? 78 : 64,
      hp: 8,
      maxHp: 8,
      timeRemainingMs: 40_000,
      durationMs: 40_000,
      flashMs: 350,
      recoilMs: 0,
      wingPhase: 0,
      radius: 25,
    };
    this.skywayBossHitCooldownMs = 0;
    this.audio.playMiniBossSpawn('table3');
    if (isVariant) this.audio.playVariantSparkle(0.15);
    const bossSpecName = TABLE3_SPECIMEN_BY_ID[this.skywayBoss.species]?.name ?? (isWingNode ? 'PLAY RANSOMWARE' : 'BLACKCAT ALPHV');
    const title = `${isVariant ? '★ VARIANT ' : ''}${bossSpecName}!`;
    this.state.showBanner(title, 'HIT 8X FOR +25,000 PTS!', '#FFF8CC', '#B57C12', 2400);
  }

  startCatchModeFromLure(): boolean {
    if (
      this.catchEncounter.active ||
      this.skywayBoss.active ||
      this.bossArena.isActive() ||
      this.state.upgradeModeActive ||
      this.teslaRoulette.phase !== 'IDLE'
    ) {
      return false;
    }
    this.startCatchEncounter();
    return this.catchEncounter.active;
  }

  getActiveTeslaRouletteOptions(): readonly TeslaRouletteOption[] {
    return this.activeTeslaRouletteOptions;
  }

  private resetBottomLanes(): void {
    this.bottomLanes.forEach((l) => {
      l.lit = false;
      l.flashMs = 0;
    });
  }

  private activateTeslaRoulette(): void {
    const tr = this.teslaRoulette;
    tr.phase = 'ACTIVE';
    tr.timerMs = 0;
    tr.ballCaptured = false;
    tr.capturedBallId = null;
    tr.ballDepth = 0;
    tr.rewardAwarded = false;
    tr.wheelVel = 0;
    tr.brakeUsed = false;
    tr.flashMs = 280;
    this.spawnLightningArc(tr.x - 36, tr.y, tr.x + 36, tr.y, '#5CE1E6');
  }

  private releaseCapturedRouletteBall(eject = false): void {
    const tr = this.teslaRoulette;
    if (tr.capturedBallId === null) return;
    const found = this.balls.find((inst) => inst.body.id === tr.capturedBallId)?.body;
    tr.capturedBallId = null;
    tr.ballCaptured = false;
    if (!found) return;
    found.collisionFilter.mask = BALL_COLLISION_MASK;
    if (eject) {
      const dirX = Math.random() < 0.5 ? -1 : 1;
      Matter.Body.setPosition(found, { x: tr.x, y: tr.y - 12 });
      Matter.Body.setVelocity(found, {
        x: dirX * (2.6 + Math.random() * 1.4),
        y: -(9.8 + Math.random() * 1.4),
      });
    }
  }

  private resetTeslaRoulette(): void {
    this.releaseCapturedRouletteBall(false);
    const tr = this.teslaRoulette;
    tr.phase = 'IDLE';
    tr.timerMs = 0;
    tr.ballCaptured = false;
    tr.capturedBallId = null;
    tr.ballDepth = 0;
    tr.rewardAwarded = false;
    tr.wheelVel = 0;
    tr.brakeUsed = false;
    tr.flashMs = 0;
    this.rouletteItemShopQueued = false;
    this.rouletteBossArenaQueued = false;
    this.rouletteEvoModeQueued = false;
    this.rouletteCatchModeQueued = false;
    this.activeTeslaRouletteOptions = TESLA_ROULETTE_OPTIONS;
  }

  private getTeslaRouletteIndexForAngle(wheelAngle: number): number {
    const count = this.activeTeslaRouletteOptions.length;
    const slice = (Math.PI * 2) / count;
    const twoPi = Math.PI * 2;
    const rel = (((-Math.PI / 2 - wheelAngle) % twoPi) + twoPi) % twoPi;
    return Math.floor(((rel + slice * 0.5) % twoPi) / slice) % count;
  }

  private brakeTeslaRoulette(): boolean {
    const tr = this.teslaRoulette;
    if (tr.phase !== 'ROULETTE' || tr.brakeUsed) return false;
    tr.brakeUsed = true;
    tr.wheelVel *= 0.68;
    tr.flashMs = 180;
    this.audio.playRouletteTick(0.22);
    this.triggerHaptic(18);
    return true;
  }

  private stepTeslaRoulette(fixedDtMs: number): void {
    const tr = this.teslaRoulette;
    if (tr.flashMs > 0) {
      tr.flashMs = Math.max(0, tr.flashMs - fixedDtMs);
    }

    if (
      tr.phase === 'IDLE' &&
      this.teslaRouletteDeferred &&
      !this.catchEncounter.active &&
      !this.skywayBoss.active &&
      !this.state.upgradeModeActive &&
      !this.bossArena.isActive()
    ) {
      this.teslaRouletteDeferred = false;
      this.state.awardArcTeslaOpen(tr.x, tr.y);
      this.activateTeslaRoulette();
      return;
    }

    if (tr.phase === 'IDLE') return;
    if (
      tr.phase === 'ACTIVE' &&
      (this.catchEncounter.active || this.skywayBoss.active || this.state.upgradeModeActive || this.bossArena.isActive())
    ) {
      return;
    }

    tr.spinPhase += fixedDtMs * (tr.phase === 'SUCKING' ? 0.015 : tr.phase === 'SPITTING' ? -0.018 : 0.0085);
    tr.timerMs += fixedDtMs;

    if (tr.phase === 'ACTIVE') {
      if (this.state.phase !== 'PLAYING' || this.rampRide.active || this.capacitorLaunch.active || this.state.isTilted) {
        return;
      }

      for (const inst of this.balls) {
        const b = inst.body;
        if (b.position.x > 314 && b.position.y > 190) continue;
        const dx = tr.x - b.position.x;
        const dy = tr.y - b.position.y;
        const dist = Math.hypot(dx, dy);

        if (dist < 68 && dist > 1) {
          const nx = dx / dist;
          const ny = dy / dist;
          const tx = -ny;
          const ty = nx;
          const strength = (1 - dist / 68) * 0.42;
          Matter.Body.setVelocity(b, {
            x: b.velocity.x * 0.985 + (nx * 0.82 + tx * 0.32) * strength,
            y: b.velocity.y * 0.985 + (ny * 0.82 + ty * 0.32) * strength,
          });
        }

        if (dist <= 28) {
          tr.phase = 'SUCKING';
          tr.timerMs = 0;
          tr.ballCaptured = true;
          tr.capturedBallId = b.id;
          tr.ballDepth = 0;
          tr.suckStartRadius = Math.max(10, dist);
          tr.suckStartAngle = Math.atan2(b.position.y - tr.y, b.position.x - tr.x);
          tr.flashMs = 260;

          b.collisionFilter.mask = COLLISION_CATEGORY.WALL;
          Matter.Body.setVelocity(b, { x: 0, y: 0 });
          Matter.Body.setAngularVelocity(b, 0);
          this.audio.playWhirlpoolSuck();
          this.triggerHaptic(18);
          this.camera.triggerShake(1.3, 120);
          this.spawnLightningArc(tr.x - 24, tr.y, tr.x + 24, tr.y, '#5CE1E6');
          break;
        }
      }
      return;
    }

    const cap = this.balls.find((inst) => inst.body.id === tr.capturedBallId) ?? null;

    if (tr.phase === 'SUCKING') {
      const dur = 680;
      const frac = Math.min(1, tr.timerMs / dur);
      const ease = frac * frac;
      tr.ballDepth = frac;
      const rad = tr.suckStartRadius * (1 - ease);
      const ang = tr.suckStartAngle + frac * Math.PI * 3.8;
      const bx = tr.x + Math.cos(ang) * rad;
      const by = tr.y + Math.sin(ang) * rad;
      if (cap) {
        stepBallRoll(cap.roll, bx - cap.prevX, by - cap.prevY, BALL_CONFIG.radius);
        Matter.Body.setPosition(cap.body, { x: bx, y: by });
        Matter.Body.setVelocity(cap.body, { x: 0, y: 0 });
        cap.prevX = bx;
        cap.prevY = by;
      }

      if (tr.timerMs >= dur) {
        this.activeTeslaRouletteOptions =
          getUpgradableCandidates(this.state, 'table3').length > 0
            ? [...TESLA_ROULETTE_OPTIONS, TESLA_EVO_OPTION]
            : TESLA_ROULETTE_OPTIONS;
        tr.wheelAngle = -Math.PI / 2 - Math.random() * Math.PI * 2;
        tr.wheelVel = 0.0235;
        tr.brakeUsed = false;
        tr.currentIndex = this.getTeslaRouletteIndexForAngle(tr.wheelAngle);
        tr.selectedIndex = tr.currentIndex;
        tr.rewardAwarded = false;
        tr.phase = 'ROULETTE';
        tr.timerMs = 0;
        tr.flashMs = 200;
        this.audio.playRouletteTick(1);
      }
      return;
    }

    if (tr.phase === 'ROULETTE') {
      const stepScale = fixedDtMs / (1000 / 120);
      tr.wheelAngle += tr.wheelVel * fixedDtMs;
      const drag = tr.brakeUsed ? 0.9905 : 0.9938;
      tr.wheelVel *= Math.pow(drag, stepScale);

      const idx = this.getTeslaRouletteIndexForAngle(tr.wheelAngle);
      if (idx !== tr.currentIndex) {
        tr.currentIndex = idx;
        this.audio.playRouletteTick(Math.min(1, tr.wheelVel / 0.022));
        this.triggerHaptic(8);
      }

      if (cap) {
        Matter.Body.setPosition(cap.body, { x: tr.x, y: tr.y });
        Matter.Body.setVelocity(cap.body, { x: 0, y: 0 });
        cap.prevX = tr.x;
        cap.prevY = tr.y;
      }

      if (tr.wheelVel <= 0.00048 || tr.timerMs >= 4200) {
        tr.wheelVel = 0;
        tr.selectedIndex = this.getTeslaRouletteIndexForAngle(tr.wheelAngle);
        tr.currentIndex = tr.selectedIndex;
        tr.phase = 'REVEAL';
        tr.timerMs = 0;
        tr.flashMs = 520;
        if (!tr.rewardAwarded) {
          tr.rewardAwarded = true;
          const won = this.activeTeslaRouletteOptions[tr.selectedIndex] ?? TESLA_ROULETTE_OPTIONS[0];
          this.state.awardWhirlpoolRouletteBonus(won.id, tr.x, tr.y);
          if (won.id === 'catchMode' && !this.catchEncounter.active) {
            this.rouletteCatchModeQueued = true;
          } else if (won.id === 'itemShop') {
            this.rouletteItemShopQueued = true;
          } else if (won.id === 'abyssalBoss') {
            this.rouletteBossArenaQueued = true;
          } else if (won.id === 'evoMode') {
            this.rouletteEvoModeQueued = true;
          } else if (won.id === 'hydroFull') {
            this.kickbackUpgradeFlashMs = 700;
            this.audio.playElectricChargeFull();
          }
          this.audio.playRouletteWin();
          this.triggerHaptic(26);
          this.camera.triggerShake(1.8, 120);
          this.spawnLightningArc(tr.x - 32, tr.y - 16, tr.x + 32, tr.y + 16, '#FFE066');
        }
      }
      return;
    }

    if (tr.phase === 'REVEAL') {
      const dur = 950;
      if (cap) {
        Matter.Body.setPosition(cap.body, { x: tr.x, y: tr.y });
        Matter.Body.setVelocity(cap.body, { x: 0, y: 0 });
        cap.prevX = tr.x;
        cap.prevY = tr.y;
      }
      if (tr.timerMs >= dur) {
        if (this.rouletteItemShopQueued) {
          this.releaseCapturedRouletteBall(true);
          this.resetTeslaRoulette();
          this.resetBottomLanes();
          this.martCooldownMs = 1500;
          this.state.itemShopOpen = true;
          this.state.phase = 'ITEM_SHOP';
          this.audio.playItemShopOpen();
          this.onOpenItemShop?.();
          return;
        }
        if (this.rouletteBossArenaQueued) {
          this.releaseCapturedRouletteBall(true);
          this.resetTeslaRoulette();
          this.resetBottomLanes();
          this.bossArena.start(getBossArenaConfig('table3'), this.state.easyMode, {
            baseRadius: this.state.shopStore.getCenterPinRadius(),
            kickBonus: this.state.shopStore.getCenterPinKickBonus(),
            variantOddsMult: this.state.shopStore.getVariantOddsMultiplier(),
          }, this.state.ballColorIndex);
          return;
        }
        tr.phase = 'SPITTING';
        tr.timerMs = 0;
        tr.flashMs = 260;
      }
      return;
    }

    if (tr.phase === 'SPITTING') {
      const dur = 240;
      const frac = Math.min(1, tr.timerMs / dur);
      tr.ballDepth = Math.max(0, 1 - frac);
      if (cap) {
        const spitY = tr.y - frac * 10;
        stepBallRoll(cap.roll, tr.x - cap.prevX, spitY - cap.prevY, BALL_CONFIG.radius);
        Matter.Body.setPosition(cap.body, { x: tr.x, y: spitY });
        Matter.Body.setVelocity(cap.body, { x: 0, y: 0 });
        cap.prevX = tr.x;
        cap.prevY = spitY;
      }
      if (tr.timerMs >= dur) {
        const shouldStartCatch = this.rouletteCatchModeQueued;
        const shouldQueueEvo = this.rouletteEvoModeQueued;
        this.releaseCapturedRouletteBall(true);
        this.audio.playWhirlpoolSpit();
        this.triggerHaptic(22);
        this.camera.triggerShake(1.8, 100);
        this.spawnLightningArc(tr.x, tr.y, tr.x, tr.y - 42, '#5CE1E6');
        this.resetTeslaRoulette();
        this.resetBottomLanes();
        if (shouldStartCatch) {
          this.startCatchEncounter();
        } else if (shouldQueueEvo) {
          this.state.upgradeModeQueued = true;
        }
      }
    }
  }

  private releaseCapturedCatchBall(eject = true): void {
    const enc = this.catchEncounter;
    if (enc.capturedBallId === null) return;
    const found = this.balls.find((inst) => inst.body.id === enc.capturedBallId)?.body;
    enc.capturedBallId = null;
    if (!found) return;
    found.collisionFilter.mask = BALL_COLLISION_MASK;
    if (eject) {
      const dir = Math.random() < 0.5 ? -1 : 1;
      Matter.Body.setPosition(found, { x: enc.x, y: enc.y + 10 });
      Matter.Body.setVelocity(found, { x: dir * 3.8, y: 6.2 });
    }
  }

  private resetCatchEncounter(): void {
    this.releaseCapturedCatchBall(false);
    this.catchEncounter.active = false;
    this.catchEncounter.phase = 'IDLE';
    this.catchEncounter.phaseTimerMs = 0;
    this.catchEncounter.spec = null;
    this.catchEncounter.hits = 0;
    this.catchEncounter.flashMs = 0;
    this.catchEncounter.recoilMs = 0;
    this.catchEncounter.wobblesDone = 0;
    this.catchEncounter.wobbleAngle = 0;
    this.catchEncounter.willCatch = false;
    this.catchEncounter.isRetry = false;
    this.catchEncounter.capturedBallId = null;
    this.audio.stopCaptureModeMusic();
    this.audio.setAmbientMusicDucked(false);
  }

  private startCatchEncounter(): void {
    if (this.state.upgradeModeActive) return;
    const spec = this.state.table3Compendium.pickRandomEncounter();
    const alreadyCaught = this.state.table3Compendium.getEntry(spec.id).caught;
    const isVariant = this.state.rollVariant(0.1);
    this.state.table3Compendium.markSeen(spec.id);
    const durationMs = this.state.shopStore.getCaptureModeDurationMs();
    const patrol = initCatchPatrol(CATCH_PATROL_BOUNDS.table3);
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
    this.audio.playThreatEncounterStart(classifyThreatAudioTier(spec), 'table3');
    if (isVariant && alreadyCaught) this.audio.playVariantSparkle(0.12);
    const catchTitle = alreadyCaught
      ? `${isVariant ? '★ PRISMATIC ' : ''}${spec.name} APPEARED!`
      : 'UNIDENTIFIED THREAT!';
    this.state.showBanner(
      catchTitle,
      'HIT 3X TO CATCH!',
      PALETTE.WHITE,
      '#126E82',
      2200,
    );
  }

  private stepBossAndCatchEncounters(fixedDtMs: number): void {
    const dtSec = fixedDtMs / 1000;
    const pausedForRide = this.rampRide.active || this.capacitorLaunch.active;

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

    // 1. BoltApex / WingNode Final Skyway Boss
    if (this.skywayBoss.active && !this.state.upgradeModeActive) {
      const boss = this.skywayBoss;
      this.skywayBossHitCooldownMs = Math.max(0, this.skywayBossHitCooldownMs - fixedDtMs);
      boss.flashMs = Math.max(0, boss.flashMs - fixedDtMs);
      boss.recoilMs = Math.max(0, boss.recoilMs - fixedDtMs);
      boss.wingPhase += dtSec * 8.5;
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
        const fledName = TABLE3_SPECIMEN_BY_ID[boss.species]?.name ?? boss.species.toUpperCase();
        this.state.showBanner(
          `${fledName} FLED!`,
          'RIDE FIBER BUS 5X TO SUMMON',
          PALETTE.WHITE,
          '#3A4C6B',
          1800,
        );
      } else if (this.skywayBossHitCooldownMs <= 0 && !pausedForRide) {
        for (const inst of this.balls) {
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
            this.spawnLightningArc(boss.x, boss.y, inst.body.position.x, inst.body.position.y, '#FFE066');
            this.audio.playSideBossAHit();
            if (boss.hp <= 0) {
              boss.active = false;
              const mult = boss.isVariant ? 2 : 1;
              const rewardPts = SCORE_VALUES.TABLE_BOSS_DEFEAT * mult;
              const rewardP = CREDIT_REWARDS.TABLE_BOSS_DEFEAT * mult;
              this.state.addScore(rewardPts, false, boss.x, boss.y - 10, '#FFE066');
              this.state.shopStore.addCredits(rewardP);
              if (!isStage2Specimen('table3', boss.species)) {
                this.state.table3Compendium.markCaught(boss.species, boss.isVariant);
              }
              this.state.completeChallenge('bossBreaker', boss.x, boss.y);
              const stageNote = this.upgradeBallStageFromBoss();
              this.audio.playBankClear();
              const winName = TABLE3_SPECIMEN_BY_ID[boss.species]?.name ?? boss.species.toUpperCase();
              this.state.showBanner(
                `${winName} DEFEATED!`,
                `+${rewardPts.toLocaleString('en-US')} PTS · +${rewardP.toLocaleString('en-US')}P${stageNote}`,
                '#FFF8CC',
                '#B57C12',
                2600,
              );
            } else {
              this.state.shopStore.addCredits(CREDIT_REWARDS.TABLE_BOSS_HIT);
              this.state.addScore(SCORE_VALUES.TABLE_BOSS_HIT, true, boss.x, boss.y - 16, '#FFE066');
            }
            break;
          }
        }
      }
    }

    // 2. Wild Electric Capture Mode (Full Table 1 parity: wobble, stage rates, retry)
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
          stepCatchPatrol(enc, CATCH_PATROL_BOUNDS.table3, dtSec);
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
            isUnknown ? 'UNKNOWN THREAT FLED!' : `${spec.name} FLED!`,
            'RIDE IMAGER LOOP 3X AGAIN',
            PALETTE.WHITE,
            '#3A4C6B',
            1700,
          );
        } else if (this.catchHitCooldownMs <= 0 && !pausedForRide) {
          for (const inst of this.balls) {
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
                const pts = this.state.addScore(SCORE_VALUES.CAPTURE_HIT, true, enc.x, enc.y - 12, '#5CE1E6');
                this.state.reportMissionEvent('capture_or_boss', enc.x, enc.y);
                if (enc.hits === 1 && !enc.alreadyCaught) {
                  this.state.showBanner(
                    `${enc.isVariant ? '★ PRISMATIC ' : ''}${spec.name} 1/3!`,
                    `+${pts} PTS`,
                    PALETTE.WHITE,
                    '#126E82',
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
            const catchRes = this.state.table3Compendium.markCaught(spec.id, enc.isVariant);
            const mult = catchRes.isNewEntry || enc.isVariant ? 2 : 1;
            this.state.runSpecimensCaught += 1;
            this.audio.playSpecimenCaught();
            this.triggerHaptic(28);
            this.camera.triggerShake(2.0, 140);
            this.state.addScore(SCORE_VALUES.CAPTURE_SUCCESS * mult, true, enc.x, enc.y, '#5CE1E6');
            this.state.shopStore.addCredits(CREDIT_REWARDS.CAPTURE_SUCCESS * mult);
            this.state.completeChallenge('wildCatch', enc.x, enc.y);
            this.state.reportMissionEvent('capture_or_boss', enc.x, enc.y);
            this.state.catchRateBonus = 0;
            if (enc.usedMartTier4Ball) {
              this.state.guaranteedCaptureActive = false;
            }
            this.state.showBanner(
              `GOTCHA! ${enc.isVariant ? '★ ' : ''}${spec.name}!`,
              'LOGGED IN IR COMPENDIUM!',
              PALETTE.WHITE,
              '#126E82',
              2500,
            );
          } else {
            this.audio.playSpecimenBrokeFree();
            this.triggerHaptic(20);
            this.camera.triggerShake(1.6, 110);
            this.releaseCapturedCatchBall(true);
            if (!enc.isRetry && enc.timeRemainingMs > 1500) {
              enc.isRetry = true;
              enc.hits = 0;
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
        if (enc.phaseTimerMs >= 950) {
          this.releaseCapturedCatchBall(true);
          this.audio.playWhirlpoolSpit();
          this.audio.setAmbientMusicDucked(false);
          enc.active = false;
          enc.phase = 'IDLE';
          if (this.skywayBossDeferredByCatch && !this.skywayBoss.active && !this.state.upgradeModeActive) {
            this.skywayBossDeferredByCatch = false;
            this.startSkywayBoss();
          }
        }
      } else if (enc.phase === 'FLEEING') {
        if (enc.phaseTimerMs >= 600) {
          this.audio.setAmbientMusicDucked(false);
          enc.active = false;
          enc.phase = 'IDLE';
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
      this.state.table3Compendium.markCaught('t3_07', res.isVariant);
      this.state.completeChallenge('bossBreaker', this.teslaVaultPos.x, this.teslaVaultPos.y);
      this.state.awardTopLanesComplete(this.teslaVaultPos.x, this.teslaVaultPos.y);
    } else if (res.resetByDrains) {
      this.state.showBanner(
        `${res.config.bossName} RESET!`,
        '3 DRAINS - FULL HP',
        '#FFFFFF',
        '#E04848',
        2100,
      );
    }
    this.vaultCooldownMs = 2400;
    Matter.Body.setPosition(this.ball, { x: this.teslaVaultPos.x + 18, y: this.teslaVaultPos.y + 20 });
    Matter.Body.setVelocity(this.ball, { x: 4.2, y: 6.0 });
    this.state.ballSaverRemainingMs = Math.max(
      this.state.ballSaverRemainingMs,
      res.won ? res.config.victoryBallSaverMs : res.config.timeoutBallSaverMs,
    );
  }

  private stepFlipper(f: ElectricFlipper, fixedDtMs: number, speedScale: number): void {
    f.prevAngle = f.currentAngle;
    const active = f.pressed && !this.state.isTilted;
    const target = active ? f.activeAngle : f.restAngle;
    const stageComp = Math.min(1.85, 1 / Math.max(0.5, speedScale));
    const baseStep = active ? this.tuning.flipperUpSpeedRad : FLIPPER_CONFIG.returnSpeedRad;
    const stepScale = fixedDtMs / (1000 / 120);
    const maxStep = baseStep * stageComp * stepScale;
    const diff = target - f.currentAngle;
    if (Math.abs(diff) <= maxStep) {
      f.currentAngle = target;
    } else {
      f.currentAngle += Math.sign(diff) * maxStep;
    }
    f.angularVelocity = f.currentAngle - f.prevAngle;

    const bodyOffset = f.length * 0.5 - f.thickness * 0.5;
    const cx = f.pivotX + Math.cos(f.currentAngle) * bodyOffset;
    const cy = f.pivotY + Math.sin(f.currentAngle) * bodyOffset;
    Matter.Body.setPosition(f.body, { x: cx, y: cy });
    Matter.Body.setAngle(f.body, f.currentAngle);
  }

  private guardBallAgainstFlipper(inst: ElectricBallInstance, f: ElectricFlipper): void {
    const b = inst.body;
    const reach = f.length - f.thickness;
    const rSum = BALL_CONFIG.radius + f.thickness * 0.5;
    const ax = f.pivotX;
    const ay = f.pivotY;
    const bx = ax + Math.cos(f.currentAngle) * reach;
    const by = ay + Math.sin(f.currentAngle) * reach;

    const abx = bx - ax;
    const aby = by - ay;
    const abLenSq = abx * abx + aby * aby || 1;

    const tNow = Math.max(
      0,
      Math.min(1, ((b.position.x - ax) * abx + (b.position.y - ay) * aby) / abLenSq),
    );
    const cxNow = ax + abx * tNow;
    const cyNow = ay + aby * tNow;
    const dxNow = b.position.x - cxNow;
    const dyNow = b.position.y - cyNow;
    const distNow = Math.hypot(dxNow, dyNow);

    const pax = f.pivotX;
    const pay = f.pivotY;
    const pbx = pax + Math.cos(f.prevAngle) * reach;
    const pby = pay + Math.sin(f.prevAngle) * reach;
    const pabx = pbx - pax;
    const paby = pby - pay;
    const tPrev = Math.max(
      0,
      Math.min(1, ((inst.prevX - pax) * pabx + (inst.prevY - pay) * paby) / abLenSq),
    );
    const upNx = f.side === 'left' ? Math.sin(f.currentAngle) : -Math.sin(f.currentAngle);
    const upNy = f.side === 'left' ? -Math.cos(f.currentAngle) : Math.cos(f.currentAngle);
    const prevSide =
      (inst.prevX - (pax + pabx * tPrev)) * upNx + (inst.prevY - (pay + paby * tPrev)) * upNy;
    const nowSide = dxNow * upNx + dyNow * upNy;
    const sweptThrough = prevSide >= 0 && nowSide < rSum && tNow > 0.02 && tNow < 0.99;

    if (distNow >= rSum && !sweptThrough) return;

    const isVirtualUpper = f === this.upperRightFlipper;
    if (isVirtualUpper) {
      const comingFromBelow =
        prevSide < 0 || (nowSide < 0 && !sweptThrough) || (b.velocity.y < -0.8 && prevSide < rSum * 0.45);
      if (comingFromBelow) {
        if (this.upperFlipperPhaseFlashMs < 80) {
          this.upperFlipperPhaseFlashMs = 150;
        }
        return;
      }
    }

    const nx = sweptThrough || isVirtualUpper ? upNx : dxNow / (distNow || 1);
    const ny = sweptThrough || isVirtualUpper ? upNy : dyNow / (distNow || 1);
    Matter.Body.setPosition(b, {
      x: cxNow + nx * (rSum + 0.6),
      y: cyNow + ny * (rSum + 0.6),
    });

    const isSwingingUp =
      (f.side === 'left' && f.angularVelocity < -0.001) ||
      (f.side === 'right' && f.angularVelocity > 0.001);
    const cooldown = this.flipperStrikeCooldownMs.get(b) ?? 0;

    if (isSwingingUp && cooldown <= 0) {
      const clampedT = Math.max(0, Math.min(1, tNow));
      let aimDeg: number;
      if (f === this.upperRightFlipper) {
        aimDeg = Math.max(-68, Math.min(-26, -(26 + clampedT * 42)));
      } else {
        const magDeg = -6 + clampedT * 40;
        aimDeg =
          f.side === 'left'
            ? Math.max(-8, Math.min(34, magDeg))
            : Math.max(-34, Math.min(8, -magDeg));
      }
      const aimRad = aimDeg * DEG_TO_RAD;
      const leverRatio = Math.max(0.22, clampedT);
      const stageComp = Math.min(1.85, 1 / Math.max(0.5, this.state.getBallSpeedScale()));
      const normalizedDelta = Math.abs(f.angularVelocity) / stageComp;
      const speedFactor = Math.max(0.75, Math.min(1.08, normalizedDelta / 0.35));
      const kickMag = (12.1 + leverRatio * 5.0) * speedFactor * this.state.getBallShotScale();
      Matter.Body.setVelocity(b, {
        x: Math.sin(aimRad) * kickMag,
        y: -Math.cos(aimRad) * kickMag,
      });
      this.flipperStrikeCooldownMs.set(b, 75);
      return;
    }

    const vn = b.velocity.x * nx + b.velocity.y * ny;
    if (vn < 0) {
      const rest = f.pressed ? 0.12 : 0.22;
      const slideDamp = f.pressed ? 0.84 : 0.96;
      const tx = -ny;
      const ty = nx;
      const vt = (b.velocity.x * tx + b.velocity.y * ty) * slideDamp;
      const vOutN = -vn * rest;
      Matter.Body.setVelocity(b, {
        x: tx * vt + nx * vOutN,
        y: ty * vt + ny * vOutN,
      });
    }
  }

  step(fixedDtMs: number): void {
    this.elapsedMs += fixedDtMs;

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
    for (const s of this.slingshots) {
      s.flashMs = Math.max(0, s.flashMs - fixedDtMs);
      s.flexMs = Math.max(0, s.flexMs - fixedDtMs);
    }
    this.upperFlipperPhaseFlashMs = Math.max(0, this.upperFlipperPhaseFlashMs - fixedDtMs);
    this.slingshotCooldownMs.left = Math.max(0, this.slingshotCooldownMs.left - fixedDtMs);
    this.slingshotCooldownMs.right = Math.max(0, this.slingshotCooldownMs.right - fixedDtMs);
    this.slingshotChainTimerMs = Math.max(0, this.slingshotChainTimerMs - fixedDtMs);
    this.vaultCooldownMs = Math.max(0, this.vaultCooldownMs - fixedDtMs);
    this.nudgeCooldownMs = Math.max(0, this.nudgeCooldownMs - fixedDtMs);
    this.voltVaultFlashMs = Math.max(0, this.voltVaultFlashMs - fixedDtMs);
    this.martCooldownMs = Math.max(0, this.martCooldownMs - fixedDtMs);
    this.martFlashMs = Math.max(0, this.martFlashMs - fixedDtMs);
    this.martFenceFlashMs = Math.max(0, this.martFenceFlashMs - fixedDtMs);
    this.martFenceCooldownMs = Math.max(0, this.martFenceCooldownMs - fixedDtMs);
    this.rampCooldownMs = Math.max(0, this.rampCooldownMs - fixedDtMs);
    this.surgeRampFlashMs = Math.max(0, this.surgeRampFlashMs - fixedDtMs);
    this.skywayCooldownMs = Math.max(0, this.skywayCooldownMs - fixedDtMs);
    this.kickbackCooldownMs.left = Math.max(0, this.kickbackCooldownMs.left - fixedDtMs);
    this.kickbackCooldownMs.right = Math.max(0, this.kickbackCooldownMs.right - fixedDtMs);
    this.leftKickbackFlashMs = Math.max(0, this.leftKickbackFlashMs - fixedDtMs);
    this.rightKickbackFlashMs = Math.max(0, this.rightKickbackFlashMs - fixedDtMs);
    this.leftKickbackRecoilMs = Math.max(0, this.leftKickbackRecoilMs - fixedDtMs);
    this.rightKickbackRecoilMs = Math.max(0, this.rightKickbackRecoilMs - fixedDtMs);
    this.kickbackUpgradeFlashMs = Math.max(0, this.kickbackUpgradeFlashMs - fixedDtMs);
    this.spinnerFlashMs = Math.max(0, this.spinnerFlashMs - fixedDtMs);
    this.plungerGateFlashMs = Math.max(0, this.plungerGateFlashMs - fixedDtMs);
    this.centerPinFlashMs = Math.max(0, this.centerPinFlashMs - fixedDtMs);
    for (const z of this.zapBumpers) {
      z.flashMs = Math.max(0, z.flashMs - fixedDtMs);
      z.recoilMs = Math.max(0, z.recoilMs - fixedDtMs);
    }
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
    this.plungerBlastMs = Math.max(0, this.plungerBlastMs - fixedDtMs);

    if (this.dropBankResetTimerMs > 0 && this.orbitNodeTraps.length === 0) {
      this.dropBankResetTimerMs -= fixedDtMs;
      if (this.dropBankResetTimerMs <= 0) this.resetDropBank(true);
    }
    for (const dt of this.dropTargets) dt.flashMs = Math.max(0, dt.flashMs - fixedDtMs);

    for (let i = this.lightningBolts.length - 1; i >= 0; i--) {
      this.lightningBolts[i].lifeMs -= fixedDtMs;
      if (this.lightningBolts[i].lifeMs <= 0) this.lightningBolts.splice(i, 1);
    }

    this.updateSpinner(fixedDtMs);

    this.stepFlipper(this.leftFlipper, fixedDtMs, speedScale);
    this.stepFlipper(this.rightFlipper, fixedDtMs, speedScale);
    this.stepFlipper(this.upperRightFlipper, fixedDtMs, speedScale);

    if (this.capacitorLaunch.active) {
      this.stepCapacitorLaunch(fixedDtMs);
      return;
    }

    if (this.rampRide.active) {
      this.stepRampRide(fixedDtMs);
    }

    for (const inst of this.balls) {
      inst.prevX = inst.body.position.x;
      inst.prevY = inst.body.position.y;
      const cd = this.flipperStrikeCooldownMs.get(inst.body) ?? 0;
      if (cd > 0) this.flipperStrikeCooldownMs.set(inst.body, Math.max(0, cd - fixedDtMs));
    }

    Matter.Engine.update(this.engine, fixedDtMs);

    if (this.pendingZapResolutions.length > 0) {
      for (const res of this.pendingZapResolutions) {
        if (res.pos) {
          Matter.Body.setPosition(res.body, res.pos);
        }
        Matter.Body.setVelocity(res.body, res.vel);
      }
      this.pendingZapResolutions.length = 0;
    }

    // Restore plunger tip to resting height once launching ball clears above it
    if (!this.plungerIsDragging && this.ball.position.y < this.plungerRestingY - 22) {
      if (this.plungerTipBody.position.y > this.plungerRestingY + 7) {
        Matter.Body.setPosition(this.plungerTipBody, {
          x: this.plungerCenterX,
          y: this.plungerRestingY + 6,
        });
      }
    }

    // Strict one-way main chute trapdoor (latches shut once launched ball clears throat)
    const bPos = this.ball.position;
    if (this.plungerGateOpen && bPos.x < 306 && bPos.y < 168) {
      this.plungerGateOpen = false;
      this.plungerGateBody.collisionFilter.mask = COLLISION_CATEGORY.BALL;
    }
    if (!this.plungerGateOpen) {
      for (const inst of this.balls) {
        if (this.isBallWarping(inst.body.id) || this.isBallInOrbitNodeTrap(inst.body.id)) continue;
        if (this.capacitorLaunch.active && inst.body === this.ball) continue;
        const pos = inst.body.position;
        const vel = inst.body.velocity;
        if (
          (pos.x > 309 && pos.y > 136 && pos.y < 215 && (vel.x > -0.5 || pos.x > 313)) ||
          (pos.x > 313 && pos.y > 190)
        ) {
          Matter.Body.setPosition(inst.body, { x: 302, y: Math.min(pos.y, 178) });
          Matter.Body.setVelocity(inst.body, {
            x: -Math.max(4.8, Math.abs(vel.x)),
            y: Math.min(vel.y, -1.5),
          });
          this.plungerGateFlashMs = 180;
          this.audio.playSlingshot();
        }
      }
    }
    this.plungerGateAnim += ((this.plungerGateOpen ? 1 : 0) - this.plungerGateAnim) * Math.min(1, dtSec * 14);

    if (this.capacitorLaunchArmed && !this.isBallInPlungerLane() && bPos.y > 195) {
      this.capacitorLaunchArmed = false;
    }

    if (
      this.capacitorLaunchArmed &&
      !this.isBallInPlungerLane() &&
      bPos.x > 150 &&
      bPos.x < 308 &&
      bPos.y < 176 &&
      this.ball.velocity.x < -1.0
    ) {
      const laneIdx = this.capacitorLaunch.targetLane;
      this.capacitorLaunchArmed = false;
      this.plungerGateOpen = false;
      this.plungerGateBody.collisionFilter.mask = COLLISION_CATEGORY.BALL;
      this.ball.collisionFilter.mask = 0;
      this.capacitorLaunch = {
        active: true,
        stage: 'entry',
        timerMs: 0,
        targetLane: laneIdx,
        startX: bPos.x,
        startY: bPos.y,
        ballScale: 1,
        activeBallIndex: 0,
      };
      this.rescueBoost.hasLaunchedThisBall = false;
    }

    if (
      this.skillShotActive &&
      this.skillShotWindowMs > 0 &&
      !this.isBallInPlungerLane() &&
      !this.capacitorLaunch.active
    ) {
      this.skillShotWindowMs -= fixedDtMs;
      if (this.skillShotWindowMs <= 0) {
        this.skillShotWindowMs = 0;
        this.skillShotActive = false;
      }
    }

    if (this.rescueBoost.hasLaunchedThisBall && this.isBallInPlungerLane()) {
      if (bPos.y < this.rescueBoost.minYSeen) this.rescueBoost.minYSeen = bPos.y;
      if (this.ball.velocity.y > 0.5 && this.rescueBoost.minYSeen < 740) {
        this.rescueBoost.peakReached = true;
        if (!this.rescueBoost.projectileActive && bPos.y < 760) {
          this.rescueBoost.armed = true;
        }
      }
      if (bPos.y > 780) {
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
        this.capacitorLaunch.targetLane = this.getVoltLaneForPower(0.82);
        this.capacitorLaunchArmed = true;
        Matter.Body.setVelocity(this.ball, { x: 0, y: -21.5 });
        this.camera.triggerShake(2, 120);
        this.state.showBanner('TAPE BOOST!', 'MID-AIR CHUTE LAUNCH!', '#FFF8CC', '#B57C12', 1600);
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
      const body = inst.body;
      const isCapturedRoulette =
        this.teslaRoulette.ballCaptured && this.teslaRoulette.capturedBallId === body.id;
      const isWarping = this.isBallWarping(body.id);
      const isTrappedMag = this.isBallInOrbitNodeTrap(body.id);
      const vx = body.velocity.x;
      const vy = body.velocity.y;
      const speed = Math.hypot(vx, vy);

      if (!isCapturedRoulette && !isWarping && !isTrappedMag) {
        if (body.position.y > approachDamper.triggerY && vy > approachDamper.maxVy && body.position.x < 312) {
          Matter.Body.setVelocity(body, { x: vx * 0.985, y: vy * approachDamper.damping });
        }
        if (speed > BALL_CONFIG.maxSpeed) {
          const s = BALL_CONFIG.maxSpeed / speed;
          Matter.Body.setVelocity(body, { x: vx * s, y: vy * s });
        }

        this.guardBallAgainstFlipper(inst, this.leftFlipper);
        this.guardBallAgainstFlipper(inst, this.rightFlipper);
        this.guardBallAgainstFlipper(inst, this.upperRightFlipper);
      }

      const moveDx = body.position.x - inst.prevX;
      const moveDy = body.position.y - inst.prevY;
      const isOnRamp = this.rampRide.active && i === this.rampRide.ballIndex;
      if (!isCapturedRoulette && !isWarping && !isTrappedMag && !isOnRamp) {
        stepBallRoll(inst.roll, moveDx, moveDy, BALL_CONFIG.radius, speed);
      }

      if (!isCapturedRoulette && !isWarping && !isTrappedMag && body.position.y > WORLD_HEIGHT + 12) {
        drainedIndices.push(i);
      }
    }

    this.stepOrbitNodeTraps(fixedDtMs);
    this.stepVoltWarpCircuit(fixedDtMs);
    this.stepTeslaRoulette(fixedDtMs);
    this.stepBossAndCatchEncounters(fixedDtMs);
    this.stepTable3SignatureFeatures(fixedDtMs);

    if (drainedIndices.length > 0) {
      for (let k = drainedIndices.length - 1; k >= 0; k--) {
        const idx = drainedIndices[k];
        if (this.balls.length > 1) {
          const removedId = this.balls[idx].body.id;
          if (this.catchEncounter.capturedBallId === removedId) {
            this.catchEncounter.capturedBallId = null;
          }
          if (this.teslaRoulette.capturedBallId === removedId) {
            this.resetTeslaRoulette();
          }
          for (let r = this.voltWarp.rides.length - 1; r >= 0; r--) {
            if (this.voltWarp.rides[r].ballId === removedId) {
              this.voltWarp.rides.splice(r, 1);
            }
          }
          this.voltWarp.ballCooldowns.delete(removedId);
          this.sweepACoveDwellMs.delete(removedId);
          for (let t = this.orbitNodeTraps.length - 1; t >= 0; t--) {
            if (this.orbitNodeTraps[t].ballId === removedId) {
              this.orbitNodeTraps.splice(t, 1);
            }
          }
          if (this.cameraFocusBallId === removedId) {
            this.cameraFocusBallId = null;
          }
          Matter.Composite.remove(this.world, this.balls[idx].body);
          this.balls.splice(idx, 1);
          this.ball = this.balls[0].body;
        } else {
          this.handleLastBallDrain();
        }
      }
    }
  }

  private updateSpinner(fixedDtMs: number): void {
    const stepScale = fixedDtMs / (1000 / 120);
    const absVel = Math.abs(this.spinnerAngVel);

    // Weighted pendulum settling when slowing down so the spinner rests upright
    const normAngle = Math.atan2(Math.sin(this.spinnerAngle), Math.cos(this.spinnerAngle));
    if (absVel < 0.008 && Math.abs(normAngle) < 0.025) {
      this.spinnerAngVel = 0;
      this.spinnerAngle = Math.round(this.spinnerAngle / (Math.PI * 2)) * Math.PI * 2;
      return;
    }

    const prevHalfTurns = Math.floor(this.spinnerAngle / Math.PI);
    this.spinnerAngle += this.spinnerAngVel * stepScale;
    const nextHalfTurns = Math.floor(this.spinnerAngle / Math.PI);

    if (absVel < 0.16) {
      this.spinnerAngVel -= Math.sin(this.spinnerAngle) * 0.0042 * stepScale;
      this.spinnerAngVel *= Math.pow(0.986, stepScale);
    } else {
      this.spinnerAngVel *= Math.pow(0.992, stepScale);
    }

    const turns = Math.abs(nextHalfTurns - prevHalfTurns);
    if (turns > 0 && absVel > 0.08) {
      this.spinnerAccumulatedHalfTurns += turns;
      this.audio.playSpinnerTick(Math.min(1, absVel / 1.15));

      const chargePerHalfTurn =
        this.state.shopStore.getSpinnerChargePerHalfTurn() *
        this.state.toolsetStore.getSpinnerChargeMultiplier() *
        this.spinnerPassChargeScale *
        this.state.getBallStageSpinnerChargeScale();
      this.addVoltCharge(turns * chargePerHalfTurn);

      this.state.addScore(
        SCORE_VALUES.SPINNER_HALF_TURN * turns,
        true,
        this.spinnerPos.x + 18,
        this.spinnerPos.y - 10,
        '#F2C94C',
      );
    }
  }

  private stepCapacitorLaunch(fixedDtMs: number): void {
    const cap = this.capacitorLaunch;
    cap.timerMs += fixedDtMs;
    const laneAng = (236 + (cap.targetLane + 0.5) * 17) * DEG_TO_RAD;
    const exitX = 180 + Math.cos(laneAng) * 126;
    const exitY = 198 + Math.sin(laneAng) * 126;

    if (cap.stage === 'entry') {
      const t = Math.min(1, cap.timerMs / 180);
      const x = cap.startX + (180 - cap.startX) * t;
      const y = cap.startY + (36 - cap.startY) * t;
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
      cap.ballScale = 1 - 0.24 * t;
      if (t >= 1) {
        cap.stage = 'charge';
        cap.timerMs = 0;
        this.camera.triggerShake(1.5, 90);
      }
    } else if (cap.stage === 'charge') {
      Matter.Body.setPosition(this.ball, { x: 180, y: 36 });
      cap.ballScale = 0.76;
      if (cap.timerMs >= 240) {
        cap.stage = 'exit';
        cap.timerMs = 0;
        this.spawnLightningArc(180, 36, exitX, exitY, '#FFE066');
      }
    } else {
      const t = Math.min(1, cap.timerMs / 110);
      const x = 180 + (exitX - 180) * t;
      const y = 36 + (exitY - 36) * t;
      if (this.balls[0]) {
        stepBallRoll(
          this.balls[0].roll,
          x - this.ball.position.x,
          y - this.ball.position.y,
          BALL_CONFIG.radius,
        );
      }
      Matter.Body.setPosition(this.ball, { x, y });
      cap.ballScale = 0.76 + 0.24 * t;
      if (t >= 1) {
        cap.active = false;
        cap.ballScale = 1;
        this.ball.collisionFilter.mask = BALL_COLLISION_MASK;
        Matter.Body.setVelocity(this.ball, {
          x: -Math.cos(laneAng) * 5.6,
          y: -Math.sin(laneAng) * 5.6,
        });
      }
    }
  }

  private stepRampRide(fixedDtMs: number): void {
    const isSkyway = this.rampRide.type === 'skyway';
    const pts = isSkyway ? this.skywayPoints : this.surgeRampPoints;
    const speed = isSkyway ? 0.0011 : 0.00116;
    this.rampRide.progress = Math.min(1, this.rampRide.progress + fixedDtMs * speed);
    const inst = this.balls[this.rampRide.ballIndex] ?? this.balls[0];
    if (!inst) {
      this.rampRide.active = false;
      return;
    }

    // Strike TowerCore Tower's top Charge Orb at the inner-top pass of the 360° Surge Ramp spiral
    if (!isSkyway && this.rampRide.progress >= 0.28 && !this.towerCoreTower.orbStruckThisRide) {
      const at = this.towerCoreTower;
      at.orbStruckThisRide = true;
      at.orbFlashMs = 480;
      this.surgeRampFlashMs = 450;
      this.surgeRampTrips += 1;
      at.orbPips += 1;

      this.state.rampCompletions += 1;
      this.state.addScore(SCORE_VALUES.UPPER_RAMP, true, at.orbX, at.orbY - 12, '#FFE066');
      this.state.shopStore.addCredits(CREDIT_REWARDS.RAMP_COMPLETE);
      this.state.reportMissionEvent('ramp', at.orbX, at.orbY);
      this.addVoltCharge(20);
      this.armVoltWarpCircuit();
      this.audio.playRampComplete();
      this.triggerHaptic(18);
      this.camera.triggerShake(1.6, 100);
      this.spawnLightningArc(at.orbX - 24, at.orbY - 8, at.orbX, at.orbY, '#FFE066');
      this.spawnLightningArc(at.orbX + 24, at.orbY - 8, at.orbX, at.orbY, '#5CE1E6');
      this.spawnLightningArc(at.orbX, at.orbY - 22, at.orbX, at.orbY, '#FFF8CC');

      if (at.orbPips === 1) {
        this.syncCapacitorNodeEnclosure();
        this.state.showBanner(
          'DISK HASH 1/3!',
          'SANDBOX ENCLOSURE OPEN!',
          '#FFF8CC',
          '#B57C12',
          1850,
        );
      } else if (at.orbPips === 2) {
        this.state.showBanner(
          'DISK HASH 2/3!',
          '1 MORE FOR INCIDENT CAPTURE!',
          '#FFF8CC',
          '#B57C12',
          1650,
        );
      } else if (at.orbPips >= at.orbMaxPips) {
        at.orbPips = 0;
        this.syncCapacitorNodeEnclosure();
        this.addVoltCharge(100);
        this.state.addScore(1500, true, at.orbX, at.orbY - 22, '#5CE1E6');
        if (!this.catchEncounter.active && !this.skywayBoss.active && !this.state.upgradeModeActive) {
          this.startCatchEncounter();
        } else {
          this.state.showBanner(
            'IMAGER HASH MAX!',
            'FULL IMG +1,500!',
            '#FFF8CC',
            '#B57C12',
            1800,
          );
        }
      }
    }

    const idxF = this.rampRide.progress * (pts.length - 1);
    const i0 = Math.floor(idxF);
    const i1 = Math.min(pts.length - 1, i0 + 1);
    const frac = idxF - i0;
    const x = pts[i0].x + (pts[i1].x - pts[i0].x) * frac;
    const y = pts[i0].y + (pts[i1].y - pts[i0].y) * frac;
    stepBallRoll(inst.roll, x - inst.body.position.x, y - inst.body.position.y, BALL_CONFIG.radius);
    Matter.Body.setPosition(inst.body, { x, y });
    Matter.Body.setVelocity(inst.body, { x: 0, y: 0 });
    if (this.rampRide.progress >= 1) {
      this.rampRide.active = false;
      if (isSkyway) {
        Matter.Body.setVelocity(inst.body, { x: 0.4, y: 9.8 });
      } else {
        Matter.Body.setVelocity(inst.body, { x: -0.4, y: -15.8 });
        this.skywayCooldownMs = Math.max(this.skywayCooldownMs, 650);
        this.spawnLightningArc(34, 274, 34, 224, '#5CE1E6');
        this.audio.playElectricScoutPulse();
        this.triggerHaptic(12);
      }
      if (this.state.easyMode) {
        this.state.ballSaverRemainingMs = Math.max(
          this.state.ballSaverRemainingMs,
          GAME_RULES.EASY_MODE_EXIT_SAVER_MS,
        );
      }
    }
  }

  isVoltWarpActive(): boolean {
    return this.voltWarp.rides.length > 0;
  }

  isBallWarping(ballId: number): boolean {
    return this.voltWarp.rides.some((r) => r.ballId === ballId);
  }

  isBallInOrbitNodeTrap(ballId: number): boolean {
    return this.orbitNodeTraps.some((t) => t.ballId === ballId);
  }

  getVoltWarpPathPointsForRide(ride: VoltWarpRide): Vec2[] {
    const pts: Vec2[] = [...this.voltWarpTrunkPoints];
    if (ride.targetLane <= 1) {
      pts.push({ x: 180, y: 52 });
    }
    pts.push({ x: ride.exitX, y: ride.exitY });
    return pts;
  }

  private samplePolylineByProgress(pts: readonly Vec2[], progress: number): Vec2 {
    if (pts.length === 0) return { x: this.voltWarp.x, y: this.voltWarp.y };
    if (pts.length === 1 || progress <= 0) return { ...pts[0] };
    if (progress >= 1) return { ...pts[pts.length - 1] };

    let totalLen = 0;
    const segLens: number[] = [];
    for (let i = 1; i < pts.length; i++) {
      const l = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
      segLens.push(l);
      totalLen += l;
    }
    if (totalLen <= 0.001) return { ...pts[0] };

    let remaining = Math.max(0, Math.min(1, progress)) * totalLen;
    for (let i = 0; i < segLens.length; i++) {
      const l = segLens[i];
      if (remaining <= l || i === segLens.length - 1) {
        const frac = l > 0.001 ? Math.max(0, Math.min(1, remaining / l)) : 0;
        return {
          x: pts[i].x + (pts[i + 1].x - pts[i].x) * frac,
          y: pts[i].y + (pts[i + 1].y - pts[i].y) * frac,
        };
      }
      remaining -= l;
    }
    return { ...pts[pts.length - 1] };
  }

  getVoltWarpHeadPositionForRide(ride: VoltWarpRide): Vec2 {
    return this.samplePolylineByProgress(this.getVoltWarpPathPointsForRide(ride), ride.progress);
  }

  private armVoltWarpCircuit(): void {
    const vw = this.voltWarp;
    if (vw.lit || vw.rides.length > 0) return;
    vw.lit = true;
    vw.multiballGraceMs = 0;
    vw.flashMs = 360;
    this.spawnLightningArc(vw.x - 20, vw.y - 14, vw.x, vw.y, '#5CE1E6');
    this.state.popups.push({
      x: vw.x - 16,
      y: vw.y - 20,
      text: 'WARP LIT!',
      color: '#5CE1E6',
      lifeMs: 850,
      maxLifeMs: 850,
    });
  }

  private resetVoltWarpCircuit(): void {
    const vw = this.voltWarp;
    for (const ride of vw.rides) {
      const found = this.balls.find((inst) => inst.body.id === ride.ballId)?.body;
      if (found) {
        found.collisionFilter.mask = BALL_COLLISION_MASK;
      }
    }
    vw.rides = [];
    vw.exitBursts = [];
    vw.multiballGraceMs = 0;
    vw.ballCooldowns.clear();
  }

  private stepVoltWarpCircuit(fixedDtMs: number): void {
    const vw = this.voltWarp;
    vw.flashMs = Math.max(0, vw.flashMs - fixedDtMs);

    for (const [id, cd] of vw.ballCooldowns) {
      const next = cd - fixedDtMs;
      if (next <= 0) vw.ballCooldowns.delete(id);
      else vw.ballCooldowns.set(id, next);
    }

    for (let i = vw.exitBursts.length - 1; i >= 0; i--) {
      vw.exitBursts[i].lifeMs -= fixedDtMs;
      if (vw.exitBursts[i].lifeMs <= 0) vw.exitBursts.splice(i, 1);
    }

    if (vw.multiballGraceMs > 0) {
      vw.multiballGraceMs -= fixedDtMs;
      if (vw.multiballGraceMs <= 0) {
        vw.multiballGraceMs = 0;
        vw.lit = false;
      }
    }

    for (let i = vw.rides.length - 1; i >= 0; i--) {
      const ride = vw.rides[i];
      const cap = this.balls.find((inst) => inst.body.id === ride.ballId);
      if (!cap) {
        vw.rides.splice(i, 1);
        continue;
      }

      ride.progress = Math.min(1, ride.progress + fixedDtMs / 460);
      const pos = this.samplePolylineByProgress(this.getVoltWarpPathPointsForRide(ride), ride.progress);
      stepBallRoll(cap.roll, pos.x - cap.prevX, pos.y - cap.prevY, BALL_CONFIG.radius);
      Matter.Body.setPosition(cap.body, pos);
      Matter.Body.setVelocity(cap.body, { x: 0, y: 0 });
      cap.prevX = pos.x;
      cap.prevY = pos.y;

      if (ride.progress >= 1) {
        const laneAng = (236 + (ride.targetLane + 0.5) * 17) * DEG_TO_RAD;
        cap.body.collisionFilter.mask = BALL_COLLISION_MASK;
        Matter.Body.setPosition(cap.body, { x: ride.exitX, y: ride.exitY });
        Matter.Body.setVelocity(cap.body, {
          x: -Math.cos(laneAng) * 6.2,
          y: -Math.sin(laneAng) * 6.2,
        });
        vw.exitBursts.push({
          x: ride.exitX,
          y: ride.exitY,
          targetLane: ride.targetLane,
          lifeMs: 360,
          maxLifeMs: 360,
        });
        this.spawnLightningArc(ride.exitX - 18, ride.exitY - 6, ride.exitX, ride.exitY, '#FFE066');
        this.spawnLightningArc(ride.exitX + 18, ride.exitY - 6, ride.exitX, ride.exitY, '#5CE1E6');
        this.spawnLightningArc(ride.exitX, ride.exitY - 16, ride.exitX, ride.exitY + 10, '#FFF8CC');
        this.audio.playWhirlpoolSpit();
        this.triggerHaptic(14);
        vw.rides.splice(i, 1);
      }
    }
  }

  private resetOrbitNodeTraps(ejectToPlayfield = false, avoidDaemon = false): void {
    for (const trap of this.orbitNodeTraps) {
      const inst = this.balls.find((b) => b.body.id === trap.ballId);
      if (inst) {
        inst.body.collisionFilter.mask = BALL_COLLISION_MASK;
        if (ejectToPlayfield) {
          this.ejectBallFromSweepACove(inst, avoidDaemon);
        }
      }
    }
    this.orbitNodeTraps = [];
    this.orbitNodeBlastEffects = [];
  }

  private stepOrbitNodeTraps(fixedDtMs: number): void {
    for (const dt of this.dropTargets) {
      if (dt.pocketCooldownMs > 0) {
        dt.pocketCooldownMs = Math.max(0, dt.pocketCooldownMs - fixedDtMs);
      }
    }

    for (let i = this.orbitNodeBlastEffects.length - 1; i >= 0; i--) {
      this.orbitNodeBlastEffects[i].lifeMs -= fixedDtMs;
      if (this.orbitNodeBlastEffects[i].lifeMs <= 0) {
        this.orbitNodeBlastEffects.splice(i, 1);
      }
    }

    for (let i = this.orbitNodeTraps.length - 1; i >= 0; i--) {
      const trap = this.orbitNodeTraps[i];
      const cap = this.balls.find((inst) => inst.body.id === trap.ballId);
      if (!cap) {
        this.orbitNodeTraps.splice(i, 1);
        continue;
      }

      trap.timerMs += fixedDtMs;
      const frac = Math.min(1, trap.timerMs / trap.durationMs);
      const amp = 0.5 + frac * 1.4;
      const jx = Math.sin(this.elapsedMs * 0.09 + trap.targetId) * amp;
      const jy = Math.cos(this.elapsedMs * 0.11 + trap.targetId) * amp;
      const px = trap.slotX + jx;
      const py = trap.slotY + jy;
      Matter.Body.setPosition(cap.body, { x: px, y: py });
      Matter.Body.setVelocity(cap.body, { x: 0, y: 0 });
      cap.prevX = px;
      cap.prevY = py;

      if (frac >= 0.5 && !trap.midTickPlayed) {
        trap.midTickPlayed = true;
        this.audio.playElectricCapacitorStep(2);
        this.triggerHaptic(10);
      }

      if (trap.timerMs >= trap.durationMs) {
        const dt = this.dropTargets[trap.targetId];
        cap.body.collisionFilter.mask = BALL_COLLISION_MASK;
        const exitX = dt ? dt.x - 12 : trap.slotX - 16;
        const exitY = dt ? dt.y : trap.slotY;
        Matter.Body.setPosition(cap.body, { x: exitX, y: exitY });
        Matter.Body.setVelocity(cap.body, {
          x: -(11.2 + Math.random() * 2.0),
          y: -(4.2 + Math.random() * 2.6),
        });
        cap.prevX = exitX;
        cap.prevY = exitY;

        if (dt) {
          dt.pocketCooldownMs = 900;
          dt.flashMs = 380;
        }
        const bx = dt ? dt.x - 4 : trap.slotX - 8;
        const by = dt ? dt.y : trap.slotY;
        const xAtk = this.state.powerBoostActive ? 2 : 1;
        this.state.addScore(400 * xAtk, true, bx - 20, by - 12, '#FFE066');
        this.state.shopStore.addCredits(20);
        this.addVoltCharge(15);
        this.armVoltWarpCircuit();
        this.orbitNodeBlastEffects.push({
          x: bx,
          y: by,
          lifeMs: 340,
          maxLifeMs: 340,
        });
        this.spawnLightningArc(bx + 4, by, bx - 38, by - 16, '#FFE066');
        this.spawnLightningArc(bx + 4, by, bx - 34, by + 10, '#5CE1E6');
        this.audio.playElectricKickback();
        this.triggerHaptic(22);
        this.camera.triggerShake(2.0, 120);
        this.state.popups.push({
          x: bx - 26,
          y: by - 22,
          text: 'CONDUIT BLAST!',
          color: '#FFE066',
          lifeMs: 850,
          maxLifeMs: 850,
        });
        this.orbitNodeTraps.splice(i, 1);
      }
    }
  }

  private updateBallSaverAutoLaunch(fixedDtMs: number): void {
    if (this.ballSaverAutoLaunchMs <= 0) return;
    if (!this.isBallInPlungerLane()) {
      this.ballSaverAutoLaunchMs = 0;
      this.plungerPullRatio = 0;
      this.plungerIsDragging = false;
      return;
    }
    this.ballSaverAutoLaunchMs = Math.max(0, this.ballSaverAutoLaunchMs - fixedDtMs);
    const power = GAME_RULES.BALL_SAVER_AUTO_LAUNCH_POWER;
    if (this.ballSaverAutoLaunchMs > 0) {
      const progress = 1 - this.ballSaverAutoLaunchMs / GAME_RULES.BALL_SAVER_AUTO_LAUNCH_MS;
      const pull = Math.min(1, progress * 1.15) * power;
      this.plungerPullRatio = pull;
      this.plungerVisualPull = pull;
      this.plungerIsDragging = true;
      this.plungerSpringVelocity = 0;
      this.syncPlungerTipBody();
      return;
    }

    this.plungerPullRatio = 0;
    this.plungerIsDragging = false;
    this.plungerSpringVelocity = -(11.5 + power * 15.0);
    this.plungerRecoil = power;
    this.plungerBlastMs = 260;
    this.plungerBlastPower = power;
    this.plungerGateOpen = true;
    this.plungerGateBody.collisionFilter.mask = 0;

    const launchY = Math.min(this.ball.position.y, this.plungerRestingY - BALL_CONFIG.radius - 1.5);
    Matter.Body.setPosition(this.ball, { x: this.plungerCenterX, y: launchY });
    Matter.Body.setPosition(this.plungerTipBody, {
      x: this.plungerCenterX,
      y: this.plungerRestingY + 6 + this.plungerMaxPullPx + 10,
    });
    const variance = 1 + (Math.random() - 0.5) * 0.03;
    const impulse = Math.min(
      PHYSICS_DEFAULTS.plungerMaxImpulse,
      (10.2 + power * 12.6) * variance,
    );
    Matter.Body.setVelocity(this.ball, { x: 0, y: -impulse });
    this.capacitorLaunch.targetLane = this.getVoltLaneForPower(power);
    this.capacitorLaunchArmed = true;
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
      this.state.showBanner('BALL SAVED!', 'AUTO-LAUNCH READY!', PALETTE.WHITE, '#1E7482', 1600);
      this.spawnBallInPlunger();
      this.skillShotWindowMs = GAME_RULES.SKILL_SHOT_WINDOW_MS;
      this.state.phase = 'PLAYING';
      this.ballSaverAutoLaunchMs = GAME_RULES.BALL_SAVER_AUTO_LAUNCH_MS;
      return;
    }

    this.bottomLanes.forEach((l) => (l.lit = false));
    this.resetTeslaRoulette();
    this.teslaRouletteDeferred = false;
    this.resetVoltWarpCircuit();
    this.resetOrbitNodeTraps();
    this.capacitorLaunchArmed = false;
    this.sweepACoveDwellMs.clear();
    this.zapBumpers.forEach((z) => {
      z.lit = false;
      z.flashMs = 0;
      z.recoilMs = 0;
    });
    this.zapChainCount = 0;
    this.skywayBoss.active = false;
    this.skywayBossDeferredByCatch = false;
    // TowerCore Orb resets per new ball (re-locking CapacitorNode enclosure); 4-stage BossStage2 persists across balls!
    this.towerCoreTower.orbPips = 0;
    this.towerCoreTower.orbStruckThisRide = false;
    this.syncCapacitorNodeEnclosure();
    if (this.dynamoBoss.stage === 'EVOLVING' || this.dynamoBoss.stage === 'BOSS') {
      this.audio.stopBossMusic();
      this.resetDynamoBossToEgg(0);
    }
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

  getTelemetry(): {
    ballX: number;
    ballY: number;
    ballVx: number;
    ballVy: number;
    ballSpeed: number;
    cameraY: number;
    onRamp: boolean;
    inPlungerLane: boolean;
    tiltMeter: number;
    isTilted: boolean;
    phase: string;
  } {
    const pos = this.ball.position;
    const vel = this.ball.velocity;
    return {
      ballX: pos.x,
      ballY: pos.y,
      ballVx: vel.x,
      ballVy: vel.y,
      ballSpeed: Math.hypot(vel.x, vel.y),
      cameraY: this.camera.cameraY,
      onRamp: this.rampRide.active || this.isVoltWarpActive(),
      inPlungerLane: this.isBallInPlungerLane(),
      tiltMeter: this.state.tiltMeter,
      isTilted: this.state.isTilted,
      phase: this.state.phase,
    };
  }

  // Debug drawer compatibility hooks
  debugStartAbyssalBoss(): void {
    this.bossArena.start(getBossArenaConfig('table3'), this.state.easyMode, {
      baseRadius: this.state.shopStore.getCenterPinRadius(),
      kickBonus: this.state.shopStore.getCenterPinKickBonus(),
      variantOddsMult: this.state.shopStore.getVariantOddsMultiplier(),
    }, this.state.ballColorIndex);
  }
  debugStartTableBoss1Boss(): void {
    this.startSkywayBoss();
  }
  debugLaunchSkyway(): void {
    this.rampRide = { active: true, type: 'skyway', progress: 0, ballIndex: 0 };
  }
  triggerTestRampShot(): void {
    this.towerCoreTower.orbStruckThisRide = false;
    this.rampRide = { active: true, type: 'surge', progress: 0, ballIndex: 0 };
  }
  triggerTestItemShop(): void {
    this.state.itemShopOpen = true;
    this.state.phase = 'ITEM_SHOP';
    this.onOpenItemShop?.();
  }
  triggerTestCatchMode(): void {
    this.startCatchEncounter();
  }
  triggerTestWhirlpool(): void {
    this.activateTeslaRoulette();
    Matter.Body.setPosition(this.ball, { x: this.teslaRoulette.x, y: this.teslaRoulette.y + 12 });
    Matter.Body.setVelocity(this.ball, { x: 0.4, y: -1.2 });
    this.state.phase = 'PLAYING';
  }
  triggerTestSideBossA(): void {
    for (const dt of this.dropTargets) {
      dt.isDown = true;
      dt.body.collisionFilter.mask = 0;
    }
    this.startSweepCLoop();
  }
  triggerTestBoss1Core(): void {
    this.debugStartAbyssalBoss();
  }
  debugStartBoss3CoreBoss(): void {
    this.triggerDynamoUpgrade('DEBUG');
  }
  debugSetDynamoStage(stage: DynamoStage): void {
    const db = this.dynamoBoss;
    db.stage = stage;
    db.phase = stage === 'BOSS' ? 'BOSS' : stage === 'EVOLVING' ? 'EVOLVING' : 'ANCHOR';
    db.stageHits = 0;
    db.anchorHits = 0;
    if (stage === 'STONES') {
      this.resetLightningStones();
    }
    const radius = stage === 'EGG' ? 15 : stage === 'BOSSSTAGE1' ? 16 : stage === 'BOSS' ? 20 : 18;
    db.radius = radius;
    this.setDynamoBossBodyRadius(radius);
  }
  debugStartSweepB(): void {
    for (const dt of this.dropTargets) {
      dt.isDown = true;
      dt.body.collisionFilter.mask = 0;
    }
    this.resetOrbitNodeTraps(true, true);
    this.sweepACove.phase = 'SWEEPB';
    this.sweepACove.sweepB.hits = 0;
    if (this.sweepACoveGuard) this.sweepACoveGuard.collisionFilter.mask = COLLISION_CATEGORY.BALL;
    if (this.sweepACove.sweepB.body) this.sweepACove.sweepB.body.collisionFilter.mask = 0xffffffff;
    this.ejectBallsInsideSweepACove(true);
  }
  debugSetVaultState(litCount: number, openNow = false): void {
    const clamped = Math.max(0, Math.min(4, Math.round(litCount)));
    this.vaultSwitches.forEach((sw, i) => {
      sw.lit = i < clamped;
      sw.flashMs = sw.lit ? 300 : 0;
    });
    this.voltVaultHits = clamped;
    if (openNow || clamped === 4) {
      this.teslaVaultDoor.phase = 'OPEN';
      this.teslaVaultDoor.doorSlide = 1;
      this.teslaVaultDoor.riseProgress = 1;
      this.teslaVaultDoor.timerMs = 0;
      this.teslaVaultDoor.flashMs = 400;
    } else {
      this.teslaVaultDoor.phase = 'LOCKED';
      this.teslaVaultDoor.doorSlide = 0;
      this.teslaVaultDoor.riseProgress = 0;
      this.teslaVaultDoor.timerMs = 0;
    }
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
        return [{ x: this.surgeRampPoints[0]?.x ?? 116, y: this.surgeRampPoints[0]?.y ?? 298, radius: 20, arrowDir: 'up' }];
      case 'skyway_ramp':
        return [{ x: this.skywayPoints[0]?.x ?? 262, y: this.skywayPoints[0]?.y ?? 220, radius: 20, arrowDir: 'up' }];
      case 'bumpers':
        return this.bumpers.map((b) => ({ x: b.x, y: b.y, radius: b.radius + 4, arrowDir: 'down' as const }));
      case 'center_pocket':
        return [
          { x: this.teslaVaultPos.x, y: this.teslaVaultPos.y, radius: 20, arrowDir: 'down' },
          { x: this.teslaRoulette.x, y: this.teslaRoulette.y, radius: 20, arrowDir: 'down' },
        ];
      case 'armory_door':
        return [{ x: this.voltMartGatePos.x, y: this.voltMartGatePos.y, radius: 20, arrowDir: 'left' }];
      case 'capture_or_boss':
        if (this.catchEncounter.active) {
          return [{ x: this.catchEncounter.x, y: this.catchEncounter.y, radius: 26, arrowDir: 'down' }];
        }
        if (this.skywayBoss.active) {
          return [{ x: this.skywayBoss.x, y: this.skywayBoss.y, radius: 26, arrowDir: 'down' }];
        }
        return [
          { x: this.teslaVaultPos.x, y: this.teslaVaultPos.y, radius: 22, arrowDir: 'down' },
          { x: this.skywayPoints[0]?.x ?? 262, y: this.skywayPoints[0]?.y ?? 220, radius: 20, arrowDir: 'up' },
        ];
    }
  }

  // Per-table Save/Resume persistence
  saveRunState(tableId: TableSlotId = 'table3'): void {
    if (tableId !== 'table3' || !this.state.hasActiveRunToSave()) return;
    const payload: ElectricSavedRunState = {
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
      voltVaultHits: this.voltVaultHits,
      voltVaultCycles: this.voltVaultCycles,
      vaultSwitchLit: this.vaultSwitches.map((s) => s.lit),
      vaultDoorOpen: this.teslaVaultDoor.phase === 'OPEN' || this.teslaVaultDoor.phase === 'OPENING',
      martDoorHits: this.martDoorHits,
      surgeRampTrips: this.surgeRampTrips,
      towerCoreOrbPips: this.towerCoreTower.orbPips,
      topLit: this.topLanes.map((l) => l.lit),
      bottomLit: this.bottomLanes.map((l) => l.lit),
      dropDown: this.dropTargets.map((d) => d.isDown),
      sweepACovePhase: this.sweepACove.phase,
      sweepBHits: this.sweepACove.sweepB.hits,
      skillShotLane: this.skillShotLane,
      capacitorNodeTier: this.capacitorNodeCapacitor.tier,
      capacitorNodeProgress: this.capacitorNodeCapacitor.chargeProgress,
      dynamoAnchorHits: this.dynamoBoss.stageHits,
      dynamoStage:
        this.dynamoBoss.stage === 'EVOLVING' || this.dynamoBoss.stage === 'BOSS'
          ? 'EGG'
          : this.dynamoBoss.stage,
      dynamoStageHits: this.dynamoBoss.stageHits,
      dynamoStonesCollected: this.dynamoBoss.stonesCollected,
      dynamoStoneCollectedFlags: this.dynamoBoss.lightningStones.map((s) => s.collected),
      powerBoostActive: this.state.powerBoostActive,
      creditBoostActive: this.state.creditBoostActive,
      guaranteedCaptureActive: this.state.guaranteedCaptureActive,
      ballSaverRemainingMs: this.state.ballSaverRemainingMs,
      runConsumablePurchases: { ...this.state.runConsumablePurchases },
      cptMission: this.state.mission.serialize(),
      fieldGear: this.state.serializeFieldGear(),
    };
    try {
      window.localStorage.setItem(ELECTRIC_SAVE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage errors
    }
  }

  loadSavedRunState(tableId: TableSlotId = 'table3'): boolean {
    if (tableId !== 'table3') return false;
    try {
      const raw = window.localStorage.getItem(ELECTRIC_SAVE_KEY);
      if (!raw) return false;
      const saved = JSON.parse(raw) as unknown;
      if (!isPlainObject(saved) || saved.version !== 1) return false;
      const ballsTotal = safeInt(saved.ballsTotal, 1, 20, GAME_RULES.INITIAL_BALLS);
      this.state.resetGame();
      this.state.score = safeInt(saved.score, 0, 999_999_999, 0);
      this.state.ballsTotal = ballsTotal;
      this.state.ballNumber = safeInt(saved.ballNumber, 1, ballsTotal, 1);
      this.state.multiplier = safeInt(saved.multiplier, 1, GAME_RULES.MAX_MULTIPLIER, 1);
      if (saved.cptMission) {
        this.state.mission.hydrate(saved.cptMission);
      }
      if (saved.fieldGear) {
        this.state.hydrateFieldGear(saved.fieldGear);
      }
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
      this.state.skywayPipCount = safeInt(saved.skywayPipCount, 0, 4, 0);
      this.voltVaultHits = safeInt(saved.voltVaultHits, 0, 4, 0);
      this.voltVaultCycles = safeInt(saved.voltVaultCycles, 0, 2, 0);
      const savedSw = Array.isArray(saved.vaultSwitchLit) ? saved.vaultSwitchLit : [];
      let litCount = 0;
      this.vaultSwitches.forEach((sw, i) => {
        sw.lit = safeBool(savedSw[i], false);
        sw.flashMs = 0;
        sw.debounceMs = 0;
        if (sw.lit) litCount += 1;
      });
      this.voltVaultHits = litCount;
      if (safeBool(saved.vaultDoorOpen, false) || litCount === 4) {
        this.teslaVaultDoor.phase = 'OPEN';
        this.teslaVaultDoor.doorSlide = 1;
        this.teslaVaultDoor.riseProgress = 1;
        this.teslaVaultDoor.timerMs = 0;
      } else {
        this.teslaVaultDoor.phase = 'LOCKED';
        this.teslaVaultDoor.doorSlide = 0;
        this.teslaVaultDoor.riseProgress = 0;
        this.teslaVaultDoor.timerMs = 0;
      }
      this.martDoorHits = safeInt(saved.martDoorHits, 0, 2, 0);
      this.surgeRampTrips = safeInt(saved.surgeRampTrips, 0, 99_999, 0);
      const topLit = Array.isArray(saved.topLit) ? saved.topLit : [];
      const bottomLit = Array.isArray(saved.bottomLit) ? saved.bottomLit : [];
      const dropDown = Array.isArray(saved.dropDown) ? saved.dropDown : [];
      this.topLanes.forEach((l, i) => (l.lit = safeBool(topLit[i], false)));
      this.bottomLanes.forEach((l, i) => (l.lit = safeBool(bottomLit[i], false)));
      this.dropTargets.forEach((d, i) => {
        d.isDown = safeBool(dropDown[i], false);
        d.downAtMs = -Infinity;
        d.pocketCooldownMs = 0;
        d.body.collisionFilter.mask = d.isDown ? 0 : 0xffffffff;
      });
      this.capacitorNodeCapacitor.tier = safeInt(saved.capacitorNodeTier, 0, 2, 0) as 0 | 1 | 2;
      this.capacitorNodeCapacitor.chargeProgress = safeFloat(saved.capacitorNodeProgress, 0, 1, 0);
      this.towerCoreTower.orbPips = safeInt(saved.towerCoreOrbPips, 0, 2, 0);
      this.syncCapacitorNodeEnclosure();
      this.capacitorNodeEnclosure.openProgress = this.capacitorNodeEnclosure.open ? 1 : 0;
      this.resetSweepACove();
      this.sweepACoveDwellMs.clear();
      this.capacitorLaunchArmed = false;
      this.ball.collisionFilter.mask = BALL_COLLISION_MASK;
      const allDropsDown = this.dropTargets.length > 0 && this.dropTargets.every((d) => d.isDown);
      const savedCovePhase = saved.sweepACovePhase;
      if (savedCovePhase === 'SWEEPB' || savedCovePhase === 'SWEEPC' || allDropsDown) {
        for (const d of this.dropTargets) {
          d.isDown = true;
          d.body.collisionFilter.mask = 0;
        }
        this.sweepACove.phase = 'SWEEPB';
        this.sweepACove.sweepB.hits =
          savedCovePhase === 'SWEEPC' ? 2 : safeInt(saved.sweepBHits, 0, 2, 0);
        if (this.sweepACoveGuard) {
          this.sweepACoveGuard.collisionFilter.mask = COLLISION_CATEGORY.BALL;
        }
        if (this.sweepACove.sweepB.body) {
          this.sweepACove.sweepB.body.collisionFilter.mask = 0xffffffff;
        }
      }
      this.resetDynamoBossToEgg(0);
      const savedStage = saved.dynamoStage;
      if (
        savedStage === 'EGG' ||
        savedStage === 'BOSSSTAGE1' ||
        savedStage === 'BOSSSTAGE2' ||
        savedStage === 'STONES'
      ) {
        this.dynamoBoss.stage = savedStage;
        const r = savedStage === 'EGG' ? 15 : savedStage === 'BOSSSTAGE1' ? 16 : 18;
        this.dynamoBoss.radius = r;
        this.setDynamoBossBodyRadius(r);
        this.dynamoBoss.stageHits = safeInt(saved.dynamoStageHits, 0, 2, 0);
        this.dynamoBoss.anchorHits = this.dynamoBoss.stageHits;
        if (savedStage === 'STONES') {
          const flags = Array.isArray(saved.dynamoStoneCollectedFlags)
            ? saved.dynamoStoneCollectedFlags
            : [];
          let collected = 0;
          this.dynamoBoss.lightningStones.forEach((s, i) => {
            s.collected = safeBool(flags[i], false);
            if (s.collected) collected += 1;
          });
          this.dynamoBoss.stonesCollected = Math.min(2, collected);
        }
      } else {
        this.dynamoBoss.stageHits = safeInt(saved.dynamoAnchorHits, 0, 2, 0);
        this.dynamoBoss.anchorHits = this.dynamoBoss.stageHits;
      }
      this.syncHardwareMods();
      this.spawnBallInPlunger();
      return true;
    } catch {
      return false;
    }
  }

  getSavedRunSummary(tableId: TableSlotId = 'table3'): SavedRunPreview | null {
    if (tableId !== 'table3') return null;
    try {
      const raw = window.localStorage.getItem(ELECTRIC_SAVE_KEY);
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
      window.localStorage.removeItem(ELECTRIC_SAVE_KEY);
    } catch {
      // Ignore storage errors
    }
  }
}
