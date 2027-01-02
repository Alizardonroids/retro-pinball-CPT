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
  getOtIcsSiteSpec,
  OT_ICS_SITES,
  type PinballTargetKind,
} from '../../config/cptConfig';
import { PALETTE, syncDocumentTheme } from '../../config/palette';
import {
  OT_SELECTOR_NEXT_RECT,
  OT_SELECTOR_PREV_RECT,
} from '../../render/tables/Table5FacilitySelectorRenderer';
import type { MissionFeatureAnchor } from '../../render/MissionBeaconRenderer';
import type { TableSlotId } from '../../config/tables';
import { haptics } from '../../input/HapticsManager';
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
import { formatTimerClock } from '../../render/PixelFont';
import { BALL_COLOR_THEMES, type GameState } from '../GameState';
import { CONSUMABLE_CATALOG } from '../ItemShopStore';
import { TABLE5_SPECIMEN_BY_ID, type Table5SpecimenSpec } from '../Table5CompendiumData';
import {
  isPlainObject,
  safeBool,
  safeFloat,
  safeInt,
  sanitizeConsumablePurchases,
} from '../storageSanitizers';
import type { BallColorTheme, TuningConfig, Vec2 } from '../types';

const DEG_TO_RAD = Math.PI / 180;
const STEEL_SAVE_KEY = 'retro-pinball-baseline:save:table5:v1';

const MAIN_BALL_MASK =
  COLLISION_CATEGORY.WALL | COLLISION_CATEGORY.PLAYFIELD | COLLISION_CATEGORY.BALL;
const MEZZANINE_BALL_MASK = COLLISION_CATEGORY.RAMP | COLLISION_CATEGORY.BALL;

export interface SteelFlipper {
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
  layerScope?: 'main' | 'mezzanine';
}

export interface SteelMezzanineCoil {
  id: number;
  x: number;
  y: number;
  radius: number;
  lit: boolean;
  flashMs: number;
  body: Matter.Body;
}

export interface SteelRampRide {
  ballId: number;
  type: 'forgeClimb' | 'skyway' | 'mezzanineExit';
  progress: number;
}

export interface SteelTunnelRide {
  ballId: number;
  progress: number;
  orbX: number;
  orbY: number;
}

export interface SteelBumper {
  id: number;
  x: number;
  y: number;
  radius: number;
  body: Matter.Body;
  flashMs: number;
}

export interface SteelDropTarget {
  id: number;
  x: number;
  y: number;
  body: Matter.Body;
  isDown: boolean;
  flashMs: number;
}

export interface SteelRolloverLane {
  index: number;
  label: string;
  x: number;
  y: number;
  angleRad: number;
  lit: boolean;
  flashMs: number;
  body: Matter.Body;
}

export interface SteelSlingshot {
  side: 'left' | 'right';
  vertices: readonly [Vec2, Vec2, Vec2];
  normal: Vec2;
  flashMs: number;
}

export interface SteelLaneDivider {
  a: Vec2;
  b: Vec2;
}

export interface SteelBallInstance {
  body: Matter.Body;
  roll: BallRollOrientation;
  rollPhase: number;
  rollAngle: number;
  prevX: number;
  prevY: number;
  layer: 'main' | 'mezzanine' | 'tunnel';
  elevationScale: number;
  mezzStallMs: number;
}

export interface SteelPlcCoreLock {
  lockedBallId: number | null;
  lockFlashMs: number;
  releaseCooldownMs: number;
}

export type SteelServoCranePhase =
  | 'STOWED'
  | 'EXTENDING'
  | 'READY'
  | 'CHARGING'
  | 'SLINGING'
  | 'RETRACTING';

export interface SteelServoCraneState {
  phase: SteelServoCranePhase;
  phaseTimerMs: number;
  readyRemainingMs: number;
  extension: number;
  swingAngle: number;
  clawX: number;
  clawY: number;
  grabbedBallId: number | null;
  flashMs: number;
}

export interface SteelSparkParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  lifeMs: number;
  maxLifeMs: number;
  color: string;
}

export interface SteelSkywayBoss {
  active: boolean;
  species: 't5_09' | 't5_19';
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

export type SteelCatchPhase =
  | 'IDLE'
  | 'APPEARING'
  | 'ACTIVE'
  | 'WOBBLING'
  | 'CAUGHT'
  | 'FLEEING';

export interface SteelCatchEncounter {
  active: boolean;
  phase: SteelCatchPhase;
  phaseTimerMs: number;
  spec: Table5SpecimenSpec | null;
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

interface SteelSavedRunState {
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
  foundryHits: number;
  magLockCount: number;
  martDoorHits: number;
  martUnlocked?: boolean;
  forgeRampTrips: number;
  catchRampProgress?: number;
  topLit: boolean[];
  bottomLit: boolean[];
  dropDown: boolean[];
  mezzanineCoilsLit?: boolean[];
  skillShotLane: number;
  powerBoostActive?: boolean;
  creditBoostActive?: boolean;
  guaranteedCaptureActive?: boolean;
  ballSaverRemainingMs?: number;
  runConsumablePurchases?: Partial<Record<string, number>>;
  otFacilityLocked?: boolean;
  otBusNextExitUp?: boolean;
  cptMission?: unknown;
  fieldGear?: unknown;
}

const FORGE_EVO_OPTION = { id: 'evoMode', label: 'UPG MODE!', color: '#E07A2E' } as const;

const FORGE_ROULETTE_OPTIONS = [
  { id: 'jackpot', label: '2X BUS', color: '#E04E31' },
  { id: 'credits', label: '+350P', color: '#B57A24' },
  { id: 'ballUpgrade', label: 'BALL UP', color: '#2F78C4' },
  { id: 'ballSaver', label: 'SAVER MAX', color: '#2AA3B5' },
  { id: 'hydroFull', label: 'CHARGE 100%', color: '#3E8FA8' },
  { id: 'extraBall', label: '+1 BALL!', color: '#8F54D9' },
  { id: 'catchMode', label: 'CATCH', color: '#D6457A' },
  { id: 'itemShop', label: 'OT ARMORY', color: '#3B5998' },
  { id: 'abyssalBoss', label: 'SANDWORM', color: '#A83B4A' },
] as const;

type SteelRouletteOption =
  | (typeof FORGE_ROULETTE_OPTIONS)[number]
  | typeof FORGE_EVO_OPTION;
type SteelRouletteBonusId = SteelRouletteOption['id'];

export class Table5Engine {
  readonly engine: Matter.Engine;
  readonly world: Matter.World;
  readonly state: GameState;
  readonly audio: RetroAudio;
  readonly camera: Camera;
  readonly bossArena: BossArenaEngine;

  tuning: TuningConfig = { ...DEFAULT_TUNING };

  ball!: Matter.Body;
  balls: SteelBallInstance[] = [];
  leftFlipper!: SteelFlipper;
  rightFlipper!: SteelFlipper;
  upperLeftFlipper!: SteelFlipper;
  upperRightFlipper!: SteelFlipper;

  bumpers: SteelBumper[] = [];
  dropTargets: SteelDropTarget[] = [];
  mezzanineCoils: SteelMezzanineCoil[] = [];
  topLanes: SteelRolloverLane[] = [];
  bottomLanes: SteelRolloverLane[] = [];
  slingshots: SteelSlingshot[] = [];
  topLaneDividers: SteelLaneDivider[] = [];

  // Approved 3-Tier Table 5 landmark coordinates (Contract B)
  readonly foundryPos = { x: 104, y: 284, radius: 16 };
  readonly magLockPos = { x: 258, y: 252, radius: 15.5 };
  readonly mezzanineBounds = { minX: 204, maxX: 306, minY: 212, maxY: 348 };
  readonly forgeRampEntryPos = { x: 86, y: 392, radius: 15 };
  readonly skywayEntryPos = { x: 288, y: 222, radius: 17 };
  readonly mezzanineExitPos = { x: 216, y: 340, radius: 14 };
  readonly tunnelEntryPos = { x: 72, y: 554, radius: 13 };
  readonly tunnelExitPos = { x: 238, y: 178, radius: 14 };
  readonly lighthouseMartPos = { x: 272, y: 514, radius: 16.5 };
  readonly spinnerPos = { x: 40, y: 348, width: 56 };
  readonly magKickerPos = { x: 14, y: 578, radius: 9 };
  readonly rightMagKickerPos = { x: 308, y: 578, radius: 9 };
  readonly centerPinPos = { x: 161, y: 822 };
  readonly coveRoofBumperPos = { x: 292, y: 356, radius: 12.5 };
  readonly servoCraneAnchor = { x: 298, y: 406 };
  readonly skywayDropNozzlePos = { x: 224, y: 38 };

  // Ramp, Descent, Skyway & Sub-Floor Conduit Tunnel C1-continuous curves
  readonly forgeRampPoints: Vec2[] = [];
  readonly mezzanineExitPoints: Vec2[] = [];
  readonly skywayPoints: Vec2[] = [];
  readonly steelTunnelPoints: Vec2[] = [];

  // Analog plunger & spring-damper state (v7.47.0 parity)
  readonly plungerCenterX = 334;
  readonly plungerRestingY = 808;
  readonly plungerMaxPullPx = 88;
  plungerPullRatio = 0;
  plungerVisualPull = 0;
  private plungerSpringVelocity = 0;
  private plungerIsDragging = false;
  private plungerTipBody!: Matter.Body;
  plungerGateOpen = true;
  plungerGateAnim = 0;
  plungerRecoil = 0;
  centerPinFlashMs = 0;
  private ballSaverAutoLaunchMs = 0;
  private plungerGateBody!: Matter.Body;
  private centerPinBody: Matter.Body | null = null;
  private cameraFocusBallId: number | null = null;

  // Player-triggered Flash Cannon mid-air chute rescue (InputManager.rescueBoost compatibility)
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
    minYSeen: 798,
  };

  skillShotLane = 0;
  skillShotActive = true;

  // Tier 2 Mezzanine MAG-LOCK hold & overdrive
  magLockHold = {
    active: false,
    timerMs: 0,
    durationMs: 520,
    ballId: null as number | null,
    ballIndex: 0,
  };
  // On-table Ball 1 pre-launch retro CRT ICS facility selector state
  otFacilityLocked = false;
  otSelectorSwitchFlashMs = 0;
  otSelectorLeftHeld = false;
  otSelectorRightHeld = false;

  magLockCount = 0; // 0..3; every 3rd lock triggers 10s 2X Mag-Overdrive
  magLockFlashMs = 0;
  mezzanineOverdriveMs = 0;

  // Center Mag-Vortex Bonus Roulette (triggered by completing bottom A-P-E-X lanes)
  forgeRoulette = {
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
  private forgeRouletteDeferred = false;
  private rouletteCatchModeQueued = false;
  private rouletteItemShopQueued = false;
  private rouletteBossArenaQueued = false;
  private rouletteEvoModeQueued = false;
  private activeForgeRouletteOptions: readonly SteelRouletteOption[] = FORGE_ROULETTE_OPTIONS;
  readonly forgeRouletteOptions = FORGE_ROULETTE_OPTIONS;

  // Active multiball-safe ramp & tunnel rides + legacy mirror
  activeRampRides: SteelRampRide[] = [];
  activeTunnelRides: SteelTunnelRide[] = [];
  tunnelEntryFlashMs = 0;
  tunnelExitFlashMs = 0;
  otBusNextExitUp = true;
  otBusLastExitDir: 'up' | 'down' = 'down';
  plcCoreLock: SteelPlcCoreLock = {
    lockedBallId: null,
    lockFlashMs: 0,
    releaseCooldownMs: 0,
  };
  coveRoofBumperFlashMs = 0;
  private coveRoofBumperCooldownMs = 0;
  servoCrane: SteelServoCraneState = {
    phase: 'STOWED',
    phaseTimerMs: 0,
    readyRemainingMs: 0,
    extension: 0,
    swingAngle: 0,
    clawX: 298,
    clawY: 406,
    grabbedBallId: null,
    flashMs: 0,
  };
  rampRide = {
    active: false,
    type: 'forge' as 'forge' | 'skyway',
    progress: 0,
    ballIndex: 0,
  };

  // Feature progression
  foundryHits = 0; // 0..3; 2 = 2-Ball Iron Multiball, 3 = Table5Boss's Iron Foundry Boss Arena
  foundryFlashMs = 0;
  martUnlocked = false;
  martDoorHits = 0; // 0..3; 3 = open Factory Supply Item Shop
  martPostExitCooldownMs = 0;
  martFlashMs = 0;
  forgeRampTrips = 0;
  catchRampProgress = 0;
  catchPostCooldownMs = 0;
  forgeRampFlashMs = 0;
  spinnerAngle = 0;
  spinnerAngVel = 0;
  spinnerFirstPassUsed = false;
  magKickerFlashMs = 0;
  rightMagKickerFlashMs = 0;

  // Outlane PlungerNode -> MidNode kickbacks
  leftKickbackFlashMs = 0;
  rightKickbackFlashMs = 0;
  kickbackUpgradeFlashMs = 0;

  // Visual forge spark bursts
  sparks: SteelSparkParticle[] = [];

  // Final Skyway Boss (FlyerNode / 18% Rare BonusStar)
  skywayBoss: SteelSkywayBoss = {
    active: false,
    species: 't5_09',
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
    bobPhase: 0,
    radius: 25,
  };
  private skywayBossHitCooldownMs = 0;
  private skywayBossDeferredByCatch = false;

  // Wild Steel Capture Mode (every 3rd Forge Climb ramp trip)
  catchEncounter: SteelCatchEncounter = {
    active: false,
    phase: 'IDLE',
    phaseTimerMs: 0,
    spec: null,
    isVariant: false,
    alreadyCaught: false,
    x: 156,
    y: 472,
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
  private coilCooldownMs = [0, 0];
  private slingshotCooldownMs = { left: 0, right: 0 };
  private lastAnySlingHitMs = -Infinity;
  private consecutiveSlingHits = 0;
  private lastKickbackHitMs = -Infinity;
  private foundryCooldownMs = 0;
  private nudgeCooldownMs = 0;
  private magLockCooldownMs = 0;
  private martCooldownMs = 0;
  private rampCooldownByBallId = new Map<number, number>();
  private tunnelCooldownByBallId = new Map<number, number>();
  private spinnerCooldownByBallId = new Map<number, number>();
  private kickbackCooldownMs = { left: 0, right: 0 };
  private magKickerCooldownMs = 0;
  private rightMagKickerCooldownMs = 0;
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
        this.audio.playTableBossCue('warp', 'table5');
        if (this.bossArena.phase === 'ENTERING') {
          this.audio.startBossMusic('cave', false);
        }
      },
      onBossHit: (_dmg, crit, x, y) => {
        this.state.addScore(SCORE_VALUES.CAVE_BOSS_HIT, true, x, y, '#72D9E6');
        this.state.shopStore.addCredits(CREDIT_REWARDS.CAVE_BOSS_HIT);
        this.audio.playTableBossCue(crit ? 'crit' : 'hit', 'table5');
      },
      onGuardBlock: () => this.audio.playTableBossCue('guardBlock', 'table5'),
      onPillarShatter: () => this.audio.playTableBossCue('pillarShatter', 'table5'),
      onWhirlpoolSpawn: () => this.audio.playTableBossCue('hazardSpawn', 'table5'),
      onPowerSlamTelegraph: () => this.audio.playTableBossCue('telegraph', 'table5'),
      onPowerSlamSlam: () => this.audio.playTableBossCue('slam', 'table5'),
      onFlipperSwing: () => this.audio.playFlipperUp(),
      onFlipperRelease: () => this.audio.playFlipperDown(),
      onCenterPinHit: () => this.audio.playSlingshot(),
      onEnraged: () => {
        this.audio.setBossMusicEnraged(true);
        this.audio.playTableBossCue('enraged', 'table5');
      },
      onDrainPenalty: () => this.audio.playBallLost(false),
      onVictory: (res) => {
        this.state.addScore(res.config.victoryScore, false, this.foundryPos.x, this.foundryPos.y - 24, '#F0A848');
        this.state.shopStore.addCredits(res.config.victoryMoney);
        if (!isStage2Specimen('table5', 't5_07')) {
          this.state.table5Compendium.markCaught('t5_07', res.isVariant);
        }
        this.state.completeChallenge('bossBreaker', this.foundryPos.x, this.foundryPos.y);
        this.state.awardTopLanesComplete(this.foundryPos.x, this.foundryPos.y);
        this.audio.stopBossMusic();
        this.audio.playTableBossCue('victory', 'table5');
      },
      onTimeout: (res) => {
        if (!res.resetByDrains && res.damageDealt > 0) {
          this.state.addScore(
            res.damageDealt * res.config.timeoutPerHpScore,
            false,
            this.foundryPos.x,
            this.foundryPos.y - 24,
            PALETTE.MUTED,
          );
          this.state.shopStore.addCredits(res.damageDealt * res.config.timeoutPerHpMoney);
        }
        this.audio.stopBossMusic();
      },
      onExitComplete: (res) => this.handleBossArenaComplete(res),
      onShake: (intensity, durationMs) => this.camera.triggerShake(intensity, durationMs),
      onHaptic: (ms) => this.triggerHaptic(ms),
      onNudge: () => this.audio.playNudge(),
    });

    this.buildCurves();
    this.buildCabinet();
    this.buildFlippers();
    this.buildPlayfieldFeatures();
    this.setupCollisionHandlers();
    this.spawnBallInPlunger();
  }

  private handleBossArenaComplete(result: BossArenaResult): void {
    this.audio.stopBossMusic();
    const primaryInst = this.balls[0];
    if (primaryInst) {
      primaryInst.layer = 'main';
      primaryInst.elevationScale = 1.0;
      primaryInst.mezzStallMs = 0;
      primaryInst.body.collisionFilter.mask = MAIN_BALL_MASK;
      Matter.Body.setPosition(primaryInst.body, {
        x: this.foundryPos.x,
        y: this.foundryPos.y + 18,
      });
      Matter.Body.setVelocity(primaryInst.body, { x: 2.8, y: 7.4 });
      primaryInst.prevX = primaryInst.body.position.x;
      primaryInst.prevY = primaryInst.body.position.y;
    }
    this.foundryHits = 0;
    this.foundryCooldownMs = 1500;
    if (result.won) {
      this.state.recordBossVictory('table5');
      this.state.ballSaverRemainingMs = Math.max(
        this.state.ballSaverRemainingMs,
        result.config.victoryBallSaverMs,
      );
      this.spawnSparks(this.foundryPos.x, this.foundryPos.y, '#72D9E6', 14);
      this.state.showBanner(
        'SANDWORM DEFEATED!',
        `+${result.config.victoryScore.toLocaleString('en-US')} PTS · +${result.config.victoryMoney}P`,
        '#F2C94C',
        '#151A20',
        2600,
      );
    } else if (result.resetByDrains) {
      this.state.ballSaverRemainingMs = Math.max(
        this.state.ballSaverRemainingMs,
        result.config.timeoutBallSaverMs,
      );
      this.state.showBanner(
        `${result.config.bossName} RESET!`,
        '3 DRAINS - FULL HP',
        '#FFFFFF',
        '#D94B4B',
        2100,
      );
    } else {
      this.state.ballSaverRemainingMs = Math.max(
        this.state.ballSaverRemainingMs,
        result.config.timeoutBallSaverMs,
      );
      const pts = result.damageDealt * result.config.timeoutPerHpScore;
      this.state.showBanner(
        'PLC CORE ESCAPE!',
        `+${pts.toLocaleString('en-US')} PTS · BALL SAVER ON`,
        '#72D9E6',
        '#151A20',
        2100,
      );
    }
  }

  setOnOpenItemShop(cb: () => void): void {
    this.onOpenItemShop = cb;
  }

  setOnCloseItemShop(_cb: () => void): void {
    // Closing ItemShop invokes ejectFromItemShop() directly
  }

  isBossArenaActive(): boolean {
    return this.bossArena.isActive();
  }

  isBallElevated(ballId: number): boolean {
    const inst = this.balls.find((b) => b.body.id === ballId);
    if (inst && inst.layer === 'mezzanine') return true;
    return this.activeRampRides.some((r) => r.ballId === ballId);
  }

  isBallInTunnel(ballId: number): boolean {
    const inst = this.balls.find((b) => b.body.id === ballId);
    if (inst && inst.layer === 'tunnel') return true;
    return this.activeTunnelRides.some((r) => r.ballId === ballId);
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
    // 1. Smooth Gradual Forge Climb Ramp: Tier 1 (86,392) -> Tier 2 Mezzanine (224,246)
    this.forgeRampPoints.push(
      ...this.sampleCubicBezier(
        { x: 86, y: 392 },
        { x: 96, y: 326 },
        { x: 166, y: 286 },
        { x: 224, y: 246 },
        24,
      ),
    );

    // 2. Smooth Gradual Mezzanine Exit Descent Chute: (216,340) -> (186,392)
    this.mezzanineExitPoints.push(
      ...this.sampleCubicBezier(
        { x: 216, y: 340 },
        { x: 200, y: 362 },
        { x: 190, y: 378 },
        { x: 186, y: 392 },
        12,
      ),
    );

    // 3. #2 OT Busway (Skyway): starts (288,222) and curves up-left to overhead drop nozzle (224,38) above ML/CL/NA/HA
    const cx = 180;
    const cy = 180;
    const entryArcEnd = {
      x: cx + Math.cos(-18 * DEG_TO_RAD) * 148,
      y: cy + Math.sin(-18 * DEG_TO_RAD) * 146,
    };
    const entryPts = this.sampleCubicBezier(
      { x: 288, y: 222 },
      { x: 320, y: 198 },
      { x: 332, y: 166 },
      entryArcEnd,
      6,
    );
    this.skywayPoints.push(...entryPts);

    const arcSteps = 14;
    for (let i = 1; i <= arcSteps; i++) {
      const t = i / arcSteps;
      const angle = (-18 - t * 54) * DEG_TO_RAD; // -18 deg -> -72 deg
      this.skywayPoints.push({
        x: cx + Math.cos(angle) * 148,
        y: cy + Math.sin(angle) * 146,
      });
    }
    this.skywayPoints[this.skywayPoints.length - 1] = {
      x: this.skywayDropNozzlePos.x,
      y: this.skywayDropNozzlePos.y,
    };

    // 4. Tier 0 Sub-Floor Steel Conduit Tunnel: (72,554) -> (238,178)
    this.steelTunnelPoints.push(
      ...this.sampleCubicBezier(
        { x: 72, y: 554 },
        { x: 118, y: 496 },
        { x: 212, y: 404 },
        { x: 238, y: 178 },
        26,
      ),
    );
  }

  private wallSegment(
    a: Vec2,
    b: Vec2,
    thickness = 14,
    label = 'wall',
    restitution = 0.4,
    category: number = COLLISION_CATEGORY.WALL,
  ): Matter.Body {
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
      collisionFilter: {
        category,
        mask: COLLISION_CATEGORY.BALL,
      },
    });
  }

  private buildCabinet(): void {
    const bodies: Matter.Body[] = [];

    // Outer left & right cabinet walls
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

    // Upper dome arch (36 frictionless segments offset outward so inner surface sits flush at x=12 / x=348)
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

    // Plunger chute divider, rounded cap at (315, 194) & deep floor for full 42px pullback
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

    // Sealed one-way iron blast gate: (315, 194) -> (348, 146) flush to dome arch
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

    // Movable Plunger Tip Body synced to spring-damper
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

    // Wide inlane dividers (x=40 & x=282)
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

    // Inlane guides & apron drains (no solid upper-left feed rail so virtual pass-through flipper works cleanly)
    bodies.push(
      this.wallSegment(
        { x: 40, y: 754 },
        { x: FLIPPER_CONFIG.leftPivotX, y: FLIPPER_CONFIG.pivotY },
        8,
        'inlane-guide-left',
        0.25,
        COLLISION_CATEGORY.PLAYFIELD,
      ),
      this.wallSegment(
        { x: 282, y: 754 },
        { x: FLIPPER_CONFIG.rightPivotX, y: FLIPPER_CONFIG.pivotY },
        8,
        'inlane-guide-right',
        0.25,
        COLLISION_CATEGORY.PLAYFIELD,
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
      isVirtualOneWay = false,
      layerScope: 'main' | 'mezzanine' = 'main',
    ): SteelFlipper => {
      const restAngle = side === 'left' ? restAngleDeg * DEG_TO_RAD : Math.PI - restAngleDeg * DEG_TO_RAD;
      const activeAngle =
        side === 'left' ? activeAngleDeg * DEG_TO_RAD : Math.PI - activeAngleDeg * DEG_TO_RAD;
      const bodyOffset = length * 0.5 - thickness * 0.5;
      const cx = pivotX + Math.cos(restAngle) * bodyOffset;
      const cy = pivotY + Math.sin(restAngle) * bodyOffset;
      const category =
        layerScope === 'mezzanine' ? COLLISION_CATEGORY.RAMP : COLLISION_CATEGORY.PLAYFIELD;
      const body = Matter.Bodies.rectangle(cx, cy, length, thickness, {
        isStatic: true,
        angle: restAngle,
        label,
        chamfer: { radius: thickness * 0.48 },
        restitution: FLIPPER_CONFIG.restitution,
        friction: 0.04,
        density: FLIPPER_CONFIG.density,
        collisionFilter: {
          category,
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
        layerScope,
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
      false,
      'main',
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
      false,
      'main',
    );
    // Main-Deck Virtual One-Way Pass-Through Upper-Left Flipper
    this.upperLeftFlipper = createFlipper(
      'left',
      20,
      486,
      46,
      11,
      28,
      -34,
      'flipper-upper-left',
      true,
      'main',
    );
    // Tier 2 Mezzanine Upper-Right Flipper (only interacts with layer === 'mezzanine' balls)
    this.upperRightFlipper = createFlipper(
      'right',
      296,
      324,
      42,
      10,
      28,
      -34,
      'flipper-upper-right',
      false,
      'mezzanine',
    );
  }

  private buildPlayfieldFeatures(): void {
    const bodies: Matter.Body[] = [];

    // 1. Top I-R-O-N Crown (concentric fan: cx=180, cy=180, rOuter=128, rInner=104, 230..298 deg)
    const crownCx = 180;
    const crownCy = 180;
    const rOuter = 128;
    const rInner = 104;
    const rMid = (rOuter + rInner) * 0.5;
    const dividerAnglesDeg = [230, 247, 264, 281, 298];
    const letters = ['ML', 'CL', 'NA', 'HA'];

    for (const deg of dividerAnglesDeg) {
      const rad = deg * DEG_TO_RAD;
      const a = { x: crownCx + Math.cos(rad) * rInner, y: crownCy + Math.sin(rad) * rInner };
      const b = { x: crownCx + Math.cos(rad) * rOuter, y: crownCy + Math.sin(rad) * rOuter };
      this.topLaneDividers.push({ a, b });
      bodies.push(this.wallSegment(a, b, 5, 'crown-divider', 0.4, COLLISION_CATEGORY.PLAYFIELD));
    }

    for (let i = 0; i < 4; i++) {
      const deg = (dividerAnglesDeg[i] + dividerAnglesDeg[i + 1]) * 0.5;
      const rad = deg * DEG_TO_RAD;
      const x = crownCx + Math.cos(rad) * rMid;
      const y = crownCy + Math.sin(rad) * rMid;
      const sensor = Matter.Bodies.circle(x, y, 10, {
        isStatic: true,
        isSensor: true,
        label: `top-lane-${i}`,
        collisionFilter: { category: COLLISION_CATEGORY.PLAYFIELD },
      });
      this.topLanes.push({
        index: i,
        label: letters[i],
        x,
        y,
        angleRad: rad,
        lit: false,
        flashMs: 0,
        body: sensor,
      });
      bodies.push(sensor);
    }

    // 2. 3x BumperCore Anvil Bumpers at (136,198), (186,194), (160,240) (r = 16)
    const bumperCoords = [
      { x: 136, y: 198, r: 16 },
      { x: 186, y: 194, r: 16 },
      { x: 160, y: 240, r: 16 },
    ];
    bumperCoords.forEach((pos, idx) => {
      const body = Matter.Bodies.circle(pos.x, pos.y, pos.r, {
        isStatic: true,
        label: `bumper-${idx}`,
        restitution: 1.0,
        friction: 0.002,
        frictionStatic: 0.002,
        collisionFilter: { category: COLLISION_CATEGORY.PLAYFIELD },
      });
      this.bumpers.push({ id: idx, x: pos.x, y: pos.y, radius: pos.r, body, flashMs: 0 });
      bodies.push(body);
    });

    // 3. Upper-Left Table5Boss Iron Foundry Scoop (104, 284, r = 16)
    bodies.push(
      Matter.Bodies.circle(this.foundryPos.x, this.foundryPos.y, this.foundryPos.radius, {
        isStatic: true,
        isSensor: true,
        label: 'table5Boss-foundry',
        collisionFilter: { category: COLLISION_CATEGORY.PLAYFIELD },
      }),
    );

    // 4. Tier 2 Mezzanine Closed Girder Guardrails (COLLISION_CATEGORY.RAMP)
    // Enclosing x=204..306, y=212..348 with open drop-chute mouth at (216,340) and widened Skyway mouth at (288,222)
    const mezzWalls: Array<[Vec2, Vec2, number, string]> = [
      [{ x: 204, y: 212 }, { x: 204, y: 326 }, 6, 'mezz-wall-left'],
      [{ x: 204, y: 212 }, { x: 266, y: 212 }, 6, 'mezz-wall-top'],
      [{ x: 306, y: 238 }, { x: 306, y: 348 }, 6, 'mezz-wall-right'],
      [{ x: 232, y: 348 }, { x: 306, y: 348 }, 6, 'mezz-wall-bottom'],
      [{ x: 306, y: 294 }, { x: 296, y: 324 }, 5, 'mezz-flipper-feed'],
    ];
    for (const [a, b, thick, lbl] of mezzWalls) {
      bodies.push(this.wallSegment(a, b, thick, lbl, 0.45, COLLISION_CATEGORY.RAMP));
    }
    const mezzPosts: Vec2[] = [
      { x: 204, y: 212 },
      { x: 266, y: 212 },
      { x: 306, y: 238 },
      { x: 306, y: 348 },
      { x: 232, y: 348 },
      { x: 204, y: 326 },
    ];
    for (const p of mezzPosts) {
      bodies.push(
        Matter.Bodies.circle(p.x, p.y, 4, {
          isStatic: true,
          label: 'mezz-post',
          restitution: 0.4,
          friction: 0.002,
          frictionStatic: 0.002,
          collisionFilter: {
            category: COLLISION_CATEGORY.RAMP,
            mask: COLLISION_CATEGORY.BALL,
          },
        }),
      );
    }

    // 5. Tier 2 Mezzanine Coil Targets at (216, 266) and (216, 300) (r = 10.5)
    const coilCoords = [
      { x: 216, y: 266, r: 10.5 },
      { x: 216, y: 300, r: 10.5 },
    ];
    coilCoords.forEach((c, id) => {
      const body = Matter.Bodies.circle(c.x, c.y, c.r, {
        isStatic: true,
        label: `mezzanine-coil-${id}`,
        restitution: 0.9,
        friction: 0.002,
        frictionStatic: 0.002,
        collisionFilter: {
          category: COLLISION_CATEGORY.RAMP,
          mask: COLLISION_CATEGORY.BALL,
        },
      });
      this.mezzanineCoils.push({
        id,
        x: c.x,
        y: c.y,
        radius: c.r,
        lit: false,
        flashMs: 0,
        body,
      });
      bodies.push(body);
    });

    // 6. Tier 2 Mezzanine Electromagnetic MAG-LOCK Catcher (258, 252, r = 15.5)
    bodies.push(
      Matter.Bodies.circle(this.magLockPos.x, this.magLockPos.y, this.magLockPos.radius, {
        isStatic: true,
        isSensor: true,
        label: 'mag-lock-catcher',
        collisionFilter: {
          category: COLLISION_CATEGORY.RAMP,
          mask: COLLISION_CATEGORY.BALL,
        },
      }),
    );

    // 7. Tier 2 Skyway Entry Sensor (288, 222, r = 17) & Mezzanine Exit Chute Sensor (216, 340, r = 14)
    bodies.push(
      Matter.Bodies.circle(this.skywayEntryPos.x, this.skywayEntryPos.y, this.skywayEntryPos.radius, {
        isStatic: true,
        isSensor: true,
        label: 'skyway-entry',
        collisionFilter: {
          category: COLLISION_CATEGORY.RAMP,
          mask: COLLISION_CATEGORY.BALL,
        },
      }),
      Matter.Bodies.circle(this.mezzanineExitPos.x, this.mezzanineExitPos.y, this.mezzanineExitPos.radius, {
        isStatic: true,
        isSensor: true,
        label: 'mezzanine-exit-sensor',
        collisionFilter: {
          category: COLLISION_CATEGORY.RAMP,
          mask: COLLISION_CATEGORY.BALL,
        },
      }),
    );

    // 8. Main-Deck Forge Climb Ramp Entry (86, 392, r = 15) & Sub-Floor Tunnel Entry (72, 554, r = 13)
    bodies.push(
      Matter.Bodies.circle(
        this.forgeRampEntryPos.x,
        this.forgeRampEntryPos.y,
        this.forgeRampEntryPos.radius,
        {
          isStatic: true,
          isSensor: true,
          label: 'forge-ramp-entry',
          collisionFilter: { category: COLLISION_CATEGORY.PLAYFIELD },
        },
      ),
      Matter.Bodies.circle(this.tunnelEntryPos.x, this.tunnelEntryPos.y, this.tunnelEntryPos.radius, {
        isStatic: true,
        isSensor: true,
        label: 'tunnel-entry',
        collisionFilter: { category: COLLISION_CATEGORY.PLAYFIELD },
      }),
    );

    // 9. Mid-Right Blast-Door Factory Supply Item Shop (272, 514, r = 16.5) — 3-hit lock
    bodies.push(
      Matter.Bodies.circle(
        this.lighthouseMartPos.x,
        this.lighthouseMartPos.y,
        this.lighthouseMartPos.radius,
        {
          isStatic: true,
          label: 'lighthouse-mart',
          restitution: 0.72,
          friction: 0.002,
          collisionFilter: { category: COLLISION_CATEGORY.PLAYFIELD },
        },
      ),
    );

    // 10. 3x DropTarget DIN Breaker Bank on Mid-Right: x = 278, y = [378, 406, 434]
    // Top pocket replaced with active SCADA Arc Micro-Bumper + sloped bridge wall to x=310
    const dropBankX = 278;
    const dropYs = [378, 406, 434];
    bodies.push(
      Matter.Bodies.rectangle(298, 406, 24, 84, {
        isStatic: true,
        label: 'drop-bank-backing',
        restitution: 0.65,
        friction: 0.002,
        frictionStatic: 0.002,
        collisionFilter: { category: COLLISION_CATEGORY.PLAYFIELD },
      }),
      Matter.Bodies.circle(
        this.coveRoofBumperPos.x,
        this.coveRoofBumperPos.y,
        this.coveRoofBumperPos.radius,
        {
          isStatic: true,
          label: 'cove-roof-bumper',
          restitution: 1.0,
          friction: 0.002,
          frictionStatic: 0.002,
          collisionFilter: { category: COLLISION_CATEGORY.PLAYFIELD },
        },
      ),
      this.wallSegment(
        { x: 294, y: 344 },
        { x: 311, y: 358 },
        8,
        'cove-roof-bridge',
        0.65,
        COLLISION_CATEGORY.PLAYFIELD,
      ),
      Matter.Bodies.circle(298, 448, 12, {
        isStatic: true,
        label: 'drop-bank-bevel-bot',
        restitution: 0.6,
        friction: 0.002,
        frictionStatic: 0.002,
        collisionFilter: { category: COLLISION_CATEGORY.PLAYFIELD },
      }),
    );
    dropYs.forEach((y, idx) => {
      const body = Matter.Bodies.rectangle(dropBankX, y, 10, 22, {
        isStatic: true,
        label: `drop-target-${idx}`,
        restitution: 0.72,
        friction: 0.002,
        frictionStatic: 0.002,
        collisionFilter: { category: COLLISION_CATEGORY.PLAYFIELD },
      });
      this.dropTargets.push({ id: idx, x: dropBankX, y, body, isDown: false, flashMs: 0 });
      bodies.push(body);
    });

    // 11. Left Forge Spinner sensor (40, 348, width = 56; pure sensor spanning x=12..68)
    bodies.push(
      Matter.Bodies.rectangle(this.spinnerPos.x, this.spinnerPos.y, this.spinnerPos.width, 12, {
        isStatic: true,
        isSensor: true,
        label: 'forge-spinner',
        collisionFilter: { category: COLLISION_CATEGORY.PLAYFIELD },
      }),
    );

    // 12. Recessed Flush Left & Right Wall Hydraulic Kickers (14, 578) & (308, 578)
    bodies.push(
      Matter.Bodies.circle(this.magKickerPos.x, this.magKickerPos.y, this.magKickerPos.radius, {
        isStatic: true,
        label: 'mag-kicker',
        restitution: 0.95,
        friction: 0.002,
        frictionStatic: 0.002,
        collisionFilter: { category: COLLISION_CATEGORY.PLAYFIELD },
      }),
      Matter.Bodies.circle(
        this.rightMagKickerPos.x,
        this.rightMagKickerPos.y,
        this.rightMagKickerPos.radius,
        {
          isStatic: true,
          label: 'mag-kicker-right',
          restitution: 0.95,
          friction: 0.002,
          frictionStatic: 0.002,
          collisionFilter: { category: COLLISION_CATEGORY.PLAYFIELD },
        },
      ),
    );

    // 13. Compact Anti-Ping-Pong Iron Slingshots (v7.47.0 parity)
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
    this.slingshots = [
      { side: 'left', vertices: leftSlingVerts, normal: { x: 0.38, y: -0.925 }, flashMs: 0 },
      { side: 'right', vertices: rightSlingVerts, normal: { x: -0.38, y: -0.925 }, flashMs: 0 },
    ];

    const addSlingshotBodies = (verts: readonly [Vec2, Vec2, Vec2], side: 'left' | 'right'): void => {
      const [top, bot, inner] = verts;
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
        this.wallSegment(top, bot, 7, `sling-wall-${side}`, 0.4, COLLISION_CATEGORY.PLAYFIELD),
        this.wallSegment(bot, inner, 7, `sling-wall-${side}`, 0.4, COLLISION_CATEGORY.PLAYFIELD),
      );
      const kickStart = {
        x: top.x + (inner.x - top.x) * 0.22,
        y: top.y + (inner.y - top.y) * 0.22,
      };
      bodies.push(
        this.wallSegment(top, kickStart, 6, `sling-top-passive-${side}`, 0.35, COLLISION_CATEGORY.PLAYFIELD),
        this.wallSegment(kickStart, inner, 7, `slingshot-kicker-${side}`, 0.75, COLLISION_CATEGORY.PLAYFIELD),
      );
    };
    addSlingshotBodies(leftSlingVerts, 'left');
    addSlingshotBodies(rightSlingVerts, 'right');

    // 14. G-R-I-D Bottom Rollover Lanes + Outlane PlungerNode -> MidNode Kickbacks
    const arcCoords = [
      { label: 'G', x: 26, y: 690 },
      { label: 'R', x: 56, y: 690 },
      { label: 'I', x: 266, y: 690 },
      { label: 'D', x: 296, y: 690 },
    ];
    arcCoords.forEach((p, i) => {
      const sensor = Matter.Bodies.rectangle(p.x, p.y, 18, 28, {
        isStatic: true,
        isSensor: true,
        label: `bottom-lane-${i}`,
        collisionFilter: { category: COLLISION_CATEGORY.PLAYFIELD },
      });
      this.bottomLanes.push({
        index: i,
        label: p.label,
        x: p.x,
        y: p.y,
        angleRad: 0,
        lit: false,
        flashMs: 0,
        body: sensor,
      });
      bodies.push(sensor);
    });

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
    this.bossArena.setBonusDamage(
      this.state.toolsetStore.getBossBonusDamage('table5') + this.state.tempBossBonusDamage,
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

  private createBallBody(x: number, y: number, mask: number = MAIN_BALL_MASK): Matter.Body {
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
        mask,
      },
    });
  }

  isBallLockedInPlcCore(ballId: number): boolean {
    return this.plcCoreLock.lockedBallId === ballId;
  }

  private isBallHeldByServoCrane(ballId: number): boolean {
    return this.servoCrane.grabbedBallId === ballId;
  }

  private getPlungerBall(): SteelBallInstance | null {
    if (this.bossArena.isActive()) return null;
    const preferred = this.balls.find(
      (inst) =>
        inst.body === this.ball &&
        !this.isBallRidingOrTunneling(inst.body.id) &&
        !this.isBallLockedInPlcCore(inst.body.id) &&
        !this.isBallHeldByServoCrane(inst.body.id) &&
        inst.body.position.x > 316 &&
        inst.body.position.y > 190,
    );
    if (preferred) return preferred;
    return (
      this.balls.find(
        (inst) =>
          !this.isBallRidingOrTunneling(inst.body.id) &&
          !this.isBallLockedInPlcCore(inst.body.id) &&
          !this.isBallHeldByServoCrane(inst.body.id) &&
          inst.body.position.x > 316 &&
          inst.body.position.y > 190,
      ) ?? null
    );
  }

  private isBallRidingOrTunneling(ballId: number): boolean {
    if (this.activeRampRides.some((r) => r.ballId === ballId)) return true;
    if (this.activeTunnelRides.some((r) => r.ballId === ballId)) return true;
    return false;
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
    this.rampRide.type = first.type === 'skyway' ? 'skyway' : 'forge';
    this.rampRide.progress = first.progress;
    this.rampRide.ballIndex = Math.max(0, idx);
  }

  private syncPlungerTipBody(): void {
    const effectivePull = Math.max(0, Math.min(1, this.plungerVisualPull));
    // Magnetic levitation: beam grows upward from resting halo (808) up to full charge (720)
    const tipCenterY = this.plungerRestingY + 6 - effectivePull * this.plungerMaxPullPx;
    Matter.Body.setPosition(this.plungerTipBody, {
      x: this.plungerCenterX,
      y: tipCenterY,
    });

    const chuteBall = this.getPlungerBall();
    if (
      this.plungerIsDragging &&
      chuteBall &&
      chuteBall.body.position.y > this.plungerRestingY - this.plungerMaxPullPx - 30
    ) {
      const ballSeatY = tipCenterY - 6 - BALL_CONFIG.radius - 0.5;
      Matter.Body.setPosition(chuteBall.body, {
        x: this.plungerCenterX,
        y: ballSeatY,
      });
      Matter.Body.setVelocity(chuteBall.body, { x: 0, y: 0 });
    }
  }

  private spawnFreshBallInPlungerWithoutReset(): Matter.Body {
    const spawnY = this.plungerRestingY - BALL_CONFIG.radius - 1;
    const body = this.createBallBody(this.plungerCenterX, spawnY, MAIN_BALL_MASK);
    Matter.Composite.add(this.world, body);
    this.balls.push({
      body,
      roll: createBallRoll(),
      rollPhase: 0,
      rollAngle: 0,
      prevX: body.position.x,
      prevY: body.position.y,
      layer: 'main',
      elevationScale: 1.0,
      mezzStallMs: 0,
    });
    this.ball = body;
    this.cameraFocusBallId = body.id;
    this.plungerPullRatio = 0;
    this.plungerVisualPull = 0;
    this.plungerSpringVelocity = 0;
    this.plungerIsDragging = false;
    this.plungerGateOpen = true;
    this.plungerGateBody.collisionFilter.mask = 0;
    this.syncPlungerTipBody();
    this.rescueBoost.armed = false;
    this.rescueBoost.projectileActive = false;
    this.rescueBoost.hasLaunchedThisBall = false;
    this.rescueBoost.peakReached = false;
    this.rescueBoost.minYSeen = 798;
    return body;
  }

  private resetServoCraneState(): void {
    const heldId = this.servoCrane.grabbedBallId;
    if (heldId !== null) {
      const held = this.balls.find((b) => b.body.id === heldId);
      if (held) {
        held.layer = 'main';
        held.elevationScale = 1.0;
        held.body.collisionFilter.mask = MAIN_BALL_MASK;
      }
    }
    this.servoCrane = {
      phase: 'STOWED',
      phaseTimerMs: 0,
      readyRemainingMs: 0,
      extension: 0,
      swingAngle: 0,
      clawX: this.servoCraneAnchor.x,
      clawY: this.servoCraneAnchor.y,
      grabbedBallId: null,
      flashMs: 0,
    };
  }

  spawnBallInPlunger(): void {
    for (const b of this.balls) {
      Matter.Composite.remove(this.world, b.body);
    }
    this.balls = [];
    const spawnY = this.plungerRestingY - BALL_CONFIG.radius - 1; // 780 - 8 - 1 = 771
    const body = this.createBallBody(this.plungerCenterX, spawnY, MAIN_BALL_MASK);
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
      layer: 'main',
      elevationScale: 1.0,
      mezzStallMs: 0,
    });
    this.plungerPullRatio = 0;
    this.plungerVisualPull = 0;
    this.plungerSpringVelocity = 0;
    this.plungerIsDragging = false;
    this.syncPlungerTipBody();
    this.ballSaverAutoLaunchMs = 0;
    this.plungerGateOpen = true;
    this.plungerGateBody.collisionFilter.mask = 0;
    this.magLockHold.active = false;
    this.magLockHold.ballId = null;
    this.plcCoreLock.lockedBallId = null;
    this.plcCoreLock.lockFlashMs = 0;
    this.plcCoreLock.releaseCooldownMs = 0;
    this.resetServoCraneState();
    this.activeRampRides = [];
    this.activeTunnelRides = [];
    this.rampCooldownByBallId.clear();
    this.tunnelCooldownByBallId.clear();
    this.spinnerCooldownByBallId.clear();
    this.lastFlipperStrikeMs.clear();
    this.lastFlipperBodyStrikeMs.clear();
    this.syncRampRideMirror();
    this.spinnerFirstPassUsed = false;
    this.skillShotActive = true;
    this.skillShotLane = Math.floor(Math.random() * 4);
    this.rescueBoost.armed = false;
    this.rescueBoost.projectileActive = false;
    this.rescueBoost.hasLaunchedThisBall = false;
    this.rescueBoost.peakReached = false;
    this.rescueBoost.minYSeen = 798;
    this.state.phase = 'READY';
    this.state.ballSaverRemainingMs = this.state.getEffectiveBallSaverDurationMs();
    if (this.state.easyMode) {
      this.state.spinnerCharge = 100;
    }
  }

  restartGame(): void {
    this.clearSavedRunState();
    this.bossArena.abort();
    this.state.resetGame();
    this.foundryHits = 0;
    this.magLockCount = 0;
    this.martUnlocked = false;
    this.martDoorHits = 0;
    this.martPostExitCooldownMs = 0;
    this.state.itemShopOpen = false;
    this.forgeRampTrips = 0;
    this.catchRampProgress = 0;
    this.catchPostCooldownMs = 0;
    this.mezzanineOverdriveMs = 0;
    this.tunnelEntryFlashMs = 0;
    this.tunnelExitFlashMs = 0;
    this.otBusNextExitUp = true;
    this.otBusLastExitDir = 'down';
    this.coveRoofBumperFlashMs = 0;
    this.coveRoofBumperCooldownMs = 0;
    this.centerPinFlashMs = 0;
    this.magKickerFlashMs = 0;
    this.magKickerCooldownMs = 0;
    this.rightMagKickerFlashMs = 0;
    this.rightMagKickerCooldownMs = 0;
    this.spinnerAngle = 0;
    this.spinnerAngVel = 0;
    this.spinnerCooldownByBallId.clear();
    this.lastAnySlingHitMs = -Infinity;
    this.consecutiveSlingHits = 0;
    this.lastKickbackHitMs = -Infinity;
    this.lastCenterPinHitMs.clear();
    this.lastFlipperStrikeMs.clear();
    this.lastFlipperBodyStrikeMs.clear();
    this.cameraFocusBallId = null;
    this.skywayBoss.active = false;
    this.skywayBossDeferredByCatch = false;
    this.forgeRouletteDeferred = false;
    if (this.servoCrane.phase !== 'STOWED') {
      this.resetServoCraneState();
      this.resetDropBank(false);
    }
    this.plcCoreLock.lockedBallId = null;
    this.plcCoreLock.lockFlashMs = 0;
    this.resetForgeRoulette();
    this.resetCatchEncounter();
    this.sparks = [];
    this.topLanes.forEach((l) => {
      l.lit = false;
      l.flashMs = 0;
    });
    this.bottomLanes.forEach((l) => {
      l.lit = false;
      l.flashMs = 0;
    });
    this.mezzanineCoils.forEach((c) => {
      c.lit = false;
      c.flashMs = 0;
    });
    this.resetDropBank(false);
    this.otFacilityLocked = false;
    this.otSelectorSwitchFlashMs = 0;
    this.otSelectorLeftHeld = false;
    this.otSelectorRightHeld = false;
    syncDocumentTheme('table5', this.state.getActiveOtSiteId());
    this.syncHardwareMods();
    this.spawnBallInPlunger();
  }

  isOtFacilitySelectorOpen(): boolean {
    return (
      !this.otFacilityLocked &&
      this.state.activeTableId === 'table5' &&
      this.state.phase === 'READY' &&
      this.state.ballNumber === 1 &&
      !this.bossArena.isActive() &&
      this.isBallInPlungerLane()
    );
  }

  cycleOtFacility(dir: -1 | 1): void {
    if (!this.isOtFacilitySelectorOpen()) return;
    const len = OT_ICS_SITES.length;
    const currentIdx = Math.max(
      0,
      OT_ICS_SITES.findIndex((s) => s.id === this.state.getActiveOtSiteId()),
    );
    const nextSite = OT_ICS_SITES[(currentIdx + dir + len) % len];
    this.state.setOtSiteId(nextSite.id);
    syncDocumentTheme('table5', nextSite.id);
    this.otSelectorSwitchFlashMs = 160;
    this.audio.playMenuTick?.();
    this.triggerHaptic(12);
  }

  handleOtSelectorTap(canvasX: number, canvasY: number): boolean {
    if (!this.isOtFacilitySelectorOpen()) return false;
    const pad = 6;
    const hit = (r: { readonly x: number; readonly y: number; readonly w: number; readonly h: number }) =>
      canvasX >= r.x - pad &&
      canvasX <= r.x + r.w + pad &&
      canvasY >= r.y - pad &&
      canvasY <= r.y + r.h + pad;
    if (hit(OT_SELECTOR_PREV_RECT)) {
      this.cycleOtFacility(-1);
      return true;
    }
    if (hit(OT_SELECTOR_NEXT_RECT)) {
      this.cycleOtFacility(1);
      return true;
    }
    return false;
  }

  isBallInPlungerLane(): boolean {
    return this.getPlungerBall() !== null;
  }

  private isBallHeldForCamera(body: Matter.Body): boolean {
    if (this.forgeRoulette.capturedBallId === body.id) return true;
    if (this.catchEncounter.capturedBallId === body.id) return true;
    if (this.magLockHold.active && this.magLockHold.ballId === body.id) return true;
    if (this.isBallLockedInPlcCore(body.id)) return true;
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

    const chuteInst = this.getPlungerBall();
    if (!chuteInst || power <= 0.04) {
      Matter.Body.setPosition(this.plungerTipBody, {
        x: this.plungerCenterX,
        y: this.plungerRestingY + 6,
      });
      return;
    }
    const chuteBall = chuteInst.body;
    this.ball = chuteBall;
    this.cameraFocusBallId = chuteBall.id;
    const launchY = Math.min(
      chuteBall.position.y,
      this.plungerRestingY - BALL_CONFIG.radius - 1.5,
    );
    Matter.Body.setPosition(chuteBall, {
      x: this.plungerCenterX,
      y: launchY,
    });
    Matter.Body.setPosition(this.plungerTipBody, {
      x: this.plungerCenterX,
      y: this.plungerRestingY + 24,
    });

    // Full analog range (10.2..22.8), pure-physics dome orbit
    const impulse = 10.2 + power * 12.6;
    Matter.Body.setVelocity(chuteBall, { x: 0, y: -impulse });
    this.plungerRecoil = 1;
    this.rescueBoost.hasLaunchedThisBall = true;
    this.rescueBoost.peakReached = false;
    this.rescueBoost.minYSeen = chuteBall.position.y;
    this.rescueBoost.armed = false;
    if (this.state.phase === 'READY') {
      this.state.phase = 'PLAYING';
      if (!this.otFacilityLocked) {
        this.otFacilityLocked = true;
        this.otSelectorLeftHeld = false;
        this.otSelectorRightHeld = false;
        const site = getOtIcsSiteSpec(this.state.getActiveOtSiteId());
        const firstObj = this.state.mission.getCurrentObjective();
        this.state.showBanner(
          `DEPLOY: ${site.shortName}`,
          firstObj
            ? `${firstObj.shortLabel} - ${firstObj.actionInstruction}`
            : 'ROE ENFORCED - ML/CL/NA/HA!',
          site.palette.accentPrimary,
          '#0B1017',
          2400,
        );
      }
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
    if (this.isOtFacilitySelectorOpen()) {
      if (side === 'left') {
        const wasHeld = this.otSelectorLeftHeld;
        this.otSelectorLeftHeld = pressed;
        if (pressed && !wasHeld) {
          this.cycleOtFacility(-1);
        }
      } else {
        const wasHeld = this.otSelectorRightHeld;
        this.otSelectorRightHeld = pressed;
        if (pressed && !wasHeld) {
          this.cycleOtFacility(1);
        }
      }
      return;
    }
    const eff = this.state.isTilted ? false : pressed;
    if (side === 'left') {
      const wasPressed = this.leftFlipper.pressed;
      if (eff && !wasPressed) {
        if (this.forgeRoulette.phase === 'ROULETTE') {
          this.brakeForgeRoulette();
        }
        this.audio.playFlipperUp();
        this.triggerHaptic(15);
        this.cycleTopLanes(-1);
      } else if (!eff && wasPressed) {
        this.audio.playFlipperDown();
      }
      this.leftFlipper.pressed = eff;
      this.upperLeftFlipper.pressed = eff;
    } else {
      const wasPressed = this.rightFlipper.pressed;
      if (eff && !wasPressed) {
        if (this.forgeRoulette.phase === 'ROULETTE') {
          this.brakeForgeRoulette();
        }
        this.audio.playFlipperUp();
        this.triggerHaptic(15);
        this.cycleTopLanes(1);
      } else if (!eff && wasPressed) {
        this.audio.playFlipperDown();
      }
      this.rightFlipper.pressed = eff;
      this.upperRightFlipper.pressed = eff;
    }
  }

  releaseAllFlippers(): void {
    this.otSelectorLeftHeld = false;
    this.otSelectorRightHeld = false;
    this.leftFlipper.pressed = false;
    this.rightFlipper.pressed = false;
    this.upperLeftFlipper.pressed = false;
    this.upperRightFlipper.pressed = false;
    this.bossArena.setLeftFlipper(false);
    this.bossArena.setRightFlipper(false);
  }

  private cycleTopLanes(dir: -1 | 1): void {
    const rotate = (lanes: SteelRolloverLane[]): void => {
      const prev = lanes.map((l) => l.lit);
      for (let i = 0; i < lanes.length; i++) {
        lanes[i].lit = prev[(i - dir + lanes.length) % lanes.length];
      }
    };
    rotate(this.topLanes);
    rotate(this.bottomLanes);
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
      if (this.isBallLockedInPlcCore(inst.body.id)) continue;
      if (this.isBallHeldByServoCrane(inst.body.id)) continue;
      if (this.magLockHold.active && this.magLockHold.ballId === inst.body.id) continue;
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
    this.tuning.gravityY = g;
    this.engine.gravity.y = g;
  }

  isFrontFacingMartHit(pos: Vec2): boolean {
    const dx = pos.x - this.lighthouseMartPos.x;
    const dy = pos.y - this.lighthouseMartPos.y;
    const dist = Math.hypot(dx, dy) || 1;
    // Front blast door faces left / lower-left toward main & upper-left flippers
    return (dx / dist) * -0.88 + (dy / dist) * 0.47 >= 0.45;
  }

  getActiveForgeRouletteOptions(): readonly SteelRouletteOption[] {
    return this.activeForgeRouletteOptions;
  }

  ejectFromItemShop(): void {
    this.state.itemShopOpen = false;
    this.state.phase = 'PLAYING';
    this.martUnlocked = false;
    this.martDoorHits = 0;
    this.martPostExitCooldownMs = GAME_RULES.SHOP_POST_EXIT_COOLDOWN_MS;
    this.martCooldownMs = 1300;
    this.martFlashMs = 420;
    const primaryInst = this.balls[0];
    if (primaryInst) {
      primaryInst.layer = 'main';
      primaryInst.elevationScale = 1.0;
      primaryInst.body.collisionFilter.mask = MAIN_BALL_MASK;
      Matter.Body.setPosition(primaryInst.body, {
        x: this.lighthouseMartPos.x - 18,
        y: this.lighthouseMartPos.y + 16,
      });
      Matter.Body.setVelocity(primaryInst.body, { x: -5.8, y: 5.4 });
      primaryInst.prevX = primaryInst.body.position.x;
      primaryInst.prevY = primaryInst.body.position.y;
    }
    this.spawnSparks(this.lighthouseMartPos.x, this.lighthouseMartPos.y, '#F0A848', 10);
    this.audio.playPlungerLaunch(0.75);
  }

  private setupCollisionHandlers(): void {
    Matter.Events.on(this.engine, 'collisionStart', (event) => {
      for (const pair of event.pairs) {
        const { bodyA, bodyB } = pair;
        const ballBody = bodyA.label === 'ball' ? bodyA : bodyB.label === 'ball' ? bodyB : null;
        if (!ballBody) continue;
        const other = ballBody === bodyA ? bodyB : bodyA;
        this.handleBallCollision(ballBody, other);
      }
    });

    Matter.Events.on(this.engine, 'collisionEnd', (event) => {
      for (const pair of event.pairs) {
        const { bodyA, bodyB } = pair;
        const other = bodyA.label === 'ball' ? bodyB : bodyB.label === 'ball' ? bodyA : null;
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
    const inst = this.balls.find((b) => b.body === ballBody);
    if (
      !inst ||
      this.isBallRidingOrTunneling(ballBody.id) ||
      this.isBallLockedInPlcCore(ballBody.id) ||
      this.isBallHeldByServoCrane(ballBody.id)
    ) {
      return;
    }

    // 0. Active Center Drain Pin save kick (65ms per-ball debounce + centerPinFlashMs)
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

    // --- TIER 2 MEZZANINE HANDLERS (strictly scoped to inst.layer === 'mezzanine') ---
    if (label.startsWith('mezzanine-coil-')) {
      if (inst.layer !== 'mezzanine') return;
      const id = Number(label.slice(15));
      if (this.coilCooldownMs[id] > 0) return;
      this.coilCooldownMs[id] = 110;
      const coil = this.mezzanineCoils[id];
      if (!coil) return;
      coil.flashMs = 280;
      const wasLit = coil.lit;
      coil.lit = true;

      const dx = ballBody.position.x - coil.x;
      const dy = ballBody.position.y - coil.y;
      const dist = Math.hypot(dx, dy) || 1;
      const kick = 8.4;
      Matter.Body.setVelocity(ballBody, { x: (dx / dist) * kick, y: (dy / dist) * kick });

      const overdriveMult = this.mezzanineOverdriveMs > 0 ? 2 : 1;
      this.state.addScore((wasLit ? 250 : 450) * overdriveMult, true, coil.x, coil.y - 10, '#72D9E6');
      this.state.shopStore.addCredits(15);
      this.audio.playPopBumper();
      this.triggerHaptic(14);
      this.spawnSparks(coil.x, coil.y, '#72D9E6', 8);

      if (this.mezzanineCoils.every((c) => c.lit)) {
        this.mezzanineCoils.forEach((c) => {
          c.lit = false;
          c.flashMs = 520;
        });
        this.mezzanineOverdriveMs = 10_000;
        this.state.addScore(1500, true, 246, 282, '#F0A848');
        this.state.shopStore.addCredits(50);
        this.addSpinnerCharge(25);
        this.audio.playBankClear();
        this.triggerHaptic(22);
        this.camera.triggerShake(1.8, 110);
        this.spawnSparks(230, 282, '#F0A848', 14);
        this.state.showBanner(
          'HMI DECK OVERDRIVE!',
          '+1,500 · +50P · +25% CHARGE',
          '#72D9E6',
          '#151A20',
          2100,
        );
      }
      return;
    }

    if (label === 'mag-lock-catcher') {
      if (inst.layer !== 'mezzanine') return;
      if (this.magLockCooldownMs > 0 || this.magLockHold.active || this.state.upgradeModeActive) return;
      const ballIndex = this.balls.findIndex((b) => b.body === ballBody);
      if (ballIndex < 0) return;
      this.magLockCooldownMs = 1400;
      this.magLockFlashMs = 600;
      this.magLockHold = {
        active: true,
        timerMs: 0,
        durationMs: 520,
        ballId: ballBody.id,
        ballIndex,
      };
      Matter.Body.setPosition(ballBody, { x: this.magLockPos.x, y: this.magLockPos.y });
      Matter.Body.setVelocity(ballBody, { x: 0, y: 0 });
      this.audio.playElectricChargeFull();
      this.triggerHaptic(18);
      this.spawnSparks(this.magLockPos.x, this.magLockPos.y, '#72D9E6', 10);
      return;
    }

    if (label === 'skyway-entry') {
      if (inst.layer !== 'mezzanine') return;
      this.startRampRide(inst, 'skyway');
      return;
    }

    if (label === 'mezzanine-exit-sensor') {
      if (inst.layer !== 'mezzanine') return;
      this.startRampRide(inst, 'mezzanineExit');
      return;
    }

    // --- TIER 1 MAIN DECK HANDLERS (strictly scoped to inst.layer === 'main') ---
    if (inst.layer !== 'main') return;

    // 1. 3x BumperCore Anvil Bumpers
    if (label.startsWith('bumper-')) {
      const idx = Number(label.slice(7));
      if (this.bumperCooldownMs[idx] > 0) return;
      this.bumperCooldownMs[idx] = 85;
      const bumper = this.bumpers[idx];
      bumper.flashMs = 220;
      const dx = ballBody.position.x - bumper.x;
      const dy = ballBody.position.y - bumper.y;
      const len = Math.hypot(dx, dy) || 1;
      const speed = this.tuning.bumperKickSpeed;
      Matter.Body.setVelocity(ballBody, { x: (dx / len) * speed, y: (dy / len) * speed });
      const xAtk = this.state.powerBoostActive ? 2 : 1;
      this.state.addScore(SCORE_VALUES.POP_BUMPER * xAtk, true, bumper.x, bumper.y - 12, '#F0A848');
      this.state.shopStore.addCredits(CREDIT_REWARDS.POP_BUMPER);
      this.state.reportMissionEvent('bumpers', bumper.x, bumper.y);
      this.skillShotActive = false;
      this.audio.playPopBumper();
      this.triggerHaptic(15);
      this.camera.triggerShake(1.4, 70);
      this.spawnSparks(bumper.x, bumper.y, '#F0A848', 7);
      return;
    }

    // 2. Top I-R-O-N Crown Rollovers
    if (label.startsWith('top-lane-')) {
      const idx = Number(label.slice(9));
      const lane = this.topLanes[idx];
      if (!lane || this.activeTopLaneContacts.has(idx) || this.topLaneDebounceMs[idx] > 0) return;
      this.activeTopLaneContacts.add(idx);
      this.topLaneDebounceMs[idx] = 45;
      lane.lit = true;
      lane.flashMs = 300;
      this.audio.playTopLaneLit(idx);
      this.triggerHaptic(12);

      if (this.skillShotActive && idx === this.skillShotLane) {
        this.skillShotActive = false;
        this.state.addScore(SCORE_VALUES.SKILL_SHOT, true, lane.x, lane.y, '#F0A848');
        this.state.shopStore.addCredits(CREDIT_REWARDS.SKILL_SHOT);
        this.state.showBanner(
          'SCADA SKILL SHOT!',
          `+${SCORE_VALUES.SKILL_SHOT.toLocaleString()} PTS · +${CREDIT_REWARDS.SKILL_SHOT}P`,
          '#F2C94C',
          '#151A20',
          1700,
        );
        this.spawnSparks(lane.x, lane.y, '#F0A848', 10);
      } else {
        this.skillShotActive = false;
        this.state.addScore(SCORE_VALUES.TOP_LANE, true, lane.x, lane.y, '#72D9E6');
      }

      if (this.topLanes.every((l) => l.lit)) {
        this.topLanes.forEach((l) => (l.lit = false));
        this.state.awardTopLanesComplete(180, 76);
        this.audio.playTopLanesComplete();
        this.triggerHaptic(20);
        if (this.plcCoreLock.lockedBallId !== null) {
          this.foundryHits = Math.max(this.foundryHits, 2);
          this.releasePlcCoreLockedBall('ROLLOVERS COMPLETE');
        }
      }
      return;
    }

    // 3. Bottom A-P-E-X Rollovers
    if (label.startsWith('bottom-lane-')) {
      const idx = Number(label.slice(12));
      if (this.activeBottomLaneContacts.has(idx) || this.bottomLaneDebounceMs[idx] > 0) return;
      this.activeBottomLaneContacts.add(idx);
      this.bottomLaneDebounceMs[idx] = 45;
      const lane = this.bottomLanes[idx];
      lane.lit = true;
      lane.flashMs = 300;
      this.audio.playTopLaneLit(idx);
      this.triggerHaptic(12);
      this.state.addScore(SCORE_VALUES.APEX_LANE, true, lane.x, lane.y - 10, '#72D9E6');

      if (this.bottomLanes.every((l) => l.lit)) {
        this.audio.playTopLanesComplete();
        this.triggerHaptic(20);
        if (
          this.forgeRoulette.phase !== 'IDLE' ||
          this.catchEncounter.active ||
          this.skywayBoss.active ||
          this.state.upgradeModeActive ||
          this.bossArena.isActive()
        ) {
          this.forgeRouletteDeferred = true;
          this.state.showBanner('ROULETTE QUEUED!', 'FINISH CURRENT MODE', '#72D9E6', '#0B1017', 1600);
        } else {
          this.activateForgeRoulette();
        }
      }
      return;
    }

    // 4. 3x DropTarget Iron Drop Bank (Mid-Right at x=278, y=[378,406,434])
    if (label.startsWith('drop-target-')) {
      const idx = Number(label.slice(12));
      const dt = this.dropTargets[idx];
      if (!dt || dt.isDown) return;
      dt.isDown = true;
      dt.flashMs = 260;
      dt.body.collisionFilter.mask = 0;
      this.audio.playDropTargetHit();
      this.triggerHaptic(15);
      const xAtk = this.state.powerBoostActive ? 2 : 1;
      this.state.addScore(SCORE_VALUES.DROP_TARGET * xAtk, true, dt.x - 16, dt.y, '#9BB0C9');
      this.state.shopStore.addCredits(CREDIT_REWARDS.DROP_TARGET);
      this.state.reportMissionEvent('drop_targets', dt.x, dt.y);
      this.spawnSparks(dt.x, dt.y, '#9BB0C9', 7);

      if (this.dropTargets.every((d) => d.isDown)) {
        this.state.bankClears += 1;
        this.state.frenzyRemainingMs = Math.max(this.state.frenzyRemainingMs, 12_000);
        this.state.addScore(SCORE_VALUES.BANK_CLEAR, true, 250, 406, '#F0A848');
        this.state.shopStore.addCredits(CREDIT_REWARDS.BANK_CLEAR);
        this.dropBankResetTimerMs = 0;
        this.activateServoCrane();
        this.audio.playBankClear();
        this.triggerHaptic(22);
        if (this.plcCoreLock.lockedBallId !== null) {
          this.foundryHits = Math.max(this.foundryHits, 2);
          this.releasePlcCoreLockedBall('BREAKERS CLEARED');
        } else {
          this.state.showBanner(
            'SERVO CRANE ONLINE!',
            '2X BUS FRENZY - SHOOT RIGHT COVE!',
            '#F2C94C',
            '#151A20',
            2200,
          );
        }
      }
      return;
    }

    // 4b. Top-of-Cove Anti-Stuck SCADA Arc Micro-Bumper (292, 356)
    if (label === 'cove-roof-bumper') {
      if (this.coveRoofBumperCooldownMs > 0) return;
      this.coveRoofBumperCooldownMs = 90;
      this.coveRoofBumperFlashMs = 240;
      const kickVx = -(6.8 + Math.random() * 1.8);
      const kickVy = -(6.0 + Math.random() * 1.6);
      Matter.Body.setVelocity(ballBody, { x: kickVx, y: kickVy });
      this.state.addScore(350, true, this.coveRoofBumperPos.x - 10, this.coveRoofBumperPos.y - 12, '#F2C94C');
      this.addSpinnerCharge(5);
      this.audio.playPopBumper();
      this.triggerHaptic(14);
      this.camera.triggerShake(1.2, 65);
      this.spawnSparks(this.coveRoofBumperPos.x, this.coveRoofBumperPos.y, '#72D9E6', 8);
      return;
    }

    // 5. Upper-Left Table5Boss Iron Foundry Scoop (104, 284)
    if (label === 'table5Boss-foundry') {
      this.triggerTable5BossFoundryScoop(ballBody);
      return;
    }

    // 6. Mid-Right Blast-Door Factory Supply Item Shop (272, 514) — Tunnel Unlock + 3 Front-Facing Hits
    if (label === 'lighthouse-mart' && this.martCooldownMs <= 0) {
      if (!this.martUnlocked) {
        this.martCooldownMs = 450;
        this.martFlashMs = 240;
        this.spawnSparks(this.lighthouseMartPos.x, this.lighthouseMartPos.y, '#72D9E6', 5);
        this.audio.playDropTargetHit();
        Matter.Body.setVelocity(ballBody, { x: -5.4, y: 4.2 });
        this.state.showBanner(
          'OT ARMORY LOCKED',
          this.martPostExitCooldownMs > 0
            ? `RESTOCKING ${formatTimerClock(this.martPostExitCooldownMs, 1)}`
            : 'OT BUS CONDUIT TO UNLOCK!',
          '#98AABF',
          '#151A20',
          1200,
        );
        return;
      }
      if (!this.isFrontFacingMartHit(ballBody.position)) {
        return;
      }
      this.martCooldownMs = GAME_RULES.SHOP_DOOR_HIT_DEBOUNCE_MS;
      this.martFlashMs = 380;
      this.spawnSparks(this.lighthouseMartPos.x, this.lighthouseMartPos.y, '#F0A848', 8);
      if (this.state.upgradeModeActive && this.martDoorHits >= 2) {
        Matter.Body.setVelocity(ballBody, { x: -6.4, y: 4.8 });
        this.audio.playPopBumper();
        this.state.popups.push({
          x: this.lighthouseMartPos.x,
          y: this.lighthouseMartPos.y - 16,
          text: 'UPG PAUSE',
          color: '#FFE066',
          lifeMs: 800,
          maxLifeMs: 800,
        });
        return;
      }
      this.martDoorHits += 1;
      if (this.martDoorHits >= 3) {
        this.martCooldownMs = 1500;
        this.state.itemShopOpen = true;
        this.state.phase = 'ITEM_SHOP';
        this.state.reportMissionEvent('armory_door', this.lighthouseMartPos.x, this.lighthouseMartPos.y);
        this.audio.playItemShopOpen();
        this.onOpenItemShop?.();
      } else {
        this.state.addScore(SCORE_VALUES.SHOP_DOOR_HIT, true, this.lighthouseMartPos.x, this.lighthouseMartPos.y - 12, '#F0A848');
        this.state.shopStore.addCredits(CREDIT_REWARDS.SHOP_DOOR_HIT);
        this.state.reportMissionEvent('armory_door', this.lighthouseMartPos.x, this.lighthouseMartPos.y);
        this.audio.playDropTargetHit();
        Matter.Body.setVelocity(ballBody, { x: -6.4, y: 4.8 });
        this.state.showBanner(
          `OT ARMORY ${this.martDoorHits}/3`,
          this.martDoorHits === 2 ? 'LOCKER OPEN — HIT ONCE!' : 'HIT LOCKER DOOR 3X TO ENTER!',
          '#F2C94C',
          '#151A20',
          1400,
        );
      }
      return;
    }

    // 7. Smooth Gradual Forge Climb Ramp Entry (86, 392)
    if (label === 'forge-ramp-entry' && ballBody.velocity.y < -2.4) {
      this.startRampRide(inst, 'forgeClimb');
      return;
    }

    // 8. Sub-Floor Steel Conduit Tunnel Entry (72, 554)
    if (label === 'tunnel-entry' && ballBody.velocity.y < -1.5) {
      if (
        (this.tunnelCooldownByBallId.get(ballBody.id) ?? 0) > 0 ||
        this.isBallRidingOrTunneling(ballBody.id)
      ) {
        return;
      }
      this.enterSteelTunnel(inst);
      return;
    }

    // 9. Left Forge Spinner (40, 348, width = 56)
    if (label === 'forge-spinner') {
      if ((this.spinnerCooldownByBallId.get(ballBody.id) ?? 0) > 0) return;
      const speed = Math.hypot(ballBody.velocity.x, ballBody.velocity.y);
      if (speed < 2.2) return;
      this.spinnerCooldownByBallId.set(ballBody.id, 100);
      this.state.reportSpinnerPass(this.spinnerPos.x, this.spinnerPos.y, this.elapsedMs);
      this.skillShotActive = false;
      const spinDir = ballBody.velocity.y < 0 ? 1 : -1;
      const targetMag = Math.min(72, Math.max(Math.abs(this.spinnerAngVel), speed * 3.8 + 20));
      this.spinnerAngVel = spinDir * targetMag;
      if (!this.spinnerFirstPassUsed) {
        this.spinnerFirstPassUsed = true;
        this.addSpinnerCharge(100);
      } else {
        const chargeScale = this.state.getBallStageSpinnerChargeScale();
        this.addSpinnerCharge(Math.min(28, Math.round(speed * 1.35 * chargeScale)));
      }
      this.audio.playSpinnerTick(Math.min(1, speed / 18));
      this.triggerHaptic(8);
      this.state.addScore(
        SCORE_VALUES.SPINNER_HALF_TURN,
        true,
        this.spinnerPos.x,
        this.spinnerPos.y - 16,
        '#72D9E6',
      );
      this.spawnSparks(ballBody.position.x, this.spinnerPos.y, '#72D9E6', 4);
      return;
    }

    // 10. Recessed Flush Left & Right Wall Hydraulic Kickers (14, 578) & (308, 578)
    if (label === 'mag-kicker' && this.magKickerCooldownMs <= 0) {
      this.magKickerCooldownMs = 140;
      this.magKickerFlashMs = 240;
      Matter.Body.setVelocity(ballBody, { x: 6.4, y: -9.4 });
      this.state.addScore(SCORE_VALUES.SIDE_KICKER_HIT, true, this.magKickerPos.x + 14, this.magKickerPos.y - 10, '#72D9E6');
      this.addSpinnerCharge(10);
      this.audio.playPopBumper();
      this.triggerHaptic(16);
      this.spawnSparks(this.magKickerPos.x, this.magKickerPos.y, '#72D9E6', 7);
      return;
    }
    if (label === 'mag-kicker-right' && this.rightMagKickerCooldownMs <= 0) {
      this.rightMagKickerCooldownMs = 140;
      this.rightMagKickerFlashMs = 240;
      Matter.Body.setVelocity(ballBody, { x: -6.4, y: -9.4 });
      this.state.addScore(
        SCORE_VALUES.SIDE_KICKER_HIT,
        true,
        this.rightMagKickerPos.x - 14,
        this.rightMagKickerPos.y - 10,
        '#72D9E6',
      );
      this.addSpinnerCharge(10);
      this.audio.playPopBumper();
      this.triggerHaptic(16);
      this.spawnSparks(this.rightMagKickerPos.x, this.rightMagKickerPos.y, '#72D9E6', 7);
      return;
    }

    // 11. Compact Anti-Ping-Pong Iron Slingshots (v7.47.0 2-hit breakout + 2000ms kickback grace)
    if (label === 'slingshot-kicker-left' || label === 'slingshot-kicker-right') {
      const side = label === 'slingshot-kicker-left' ? 'left' : 'right';
      if (this.slingshotCooldownMs[side] > 0 || this.state.isTilted) return;
      const sling = this.slingshots.find((s) => s.side === side)!;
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
      if (now - this.lastAnySlingHitMs < 1100) {
        this.consecutiveSlingHits += 1;
      } else {
        this.consecutiveSlingHits = 1;
      }
      this.lastAnySlingHitMs = now;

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
        const upwardCarryY = Math.max(-0.6, Math.min(0, inVel.y * 0.10));
        Matter.Body.setVelocity(ballBody, {
          x: (rotX / nLen) * kick,
          y: (rotY / nLen) * kick + upwardCarryY,
        });
      }

      sling.flashMs = chainHitLevel >= 2 ? 200 : 145;
      this.audio.playSlingshot();
      this.triggerHaptic(chainHitLevel >= 2 ? 20 : 15);
      this.camera.triggerShake(chainHitLevel >= 2 ? 1.8 : 1.4, 85);

      const cx = (topVert.x + botInnerVert.x) * 0.5;
      const cy = (topVert.y + botInnerVert.y) * 0.5;
      this.spawnSparks(
        cx + sling.normal.x * 4,
        cy + sling.normal.y * 4,
        '#F0A848',
        chainHitLevel >= 2 ? 10 : 6,
      );
      this.state.addScore(SCORE_VALUES.SLINGSHOT, true, cx, cy - 10, '#9BB0C9');
      return;
    }

    // 12. Outlane PlungerNode -> MidNode Kickbacks
    if (label === 'kickback-left' || label === 'kickback-right') {
      const side = label === 'kickback-left' ? 'left' : 'right';
      if (this.kickbackCooldownMs[side] > 0 || this.state.spinnerCharge < 100) return;
      this.kickbackCooldownMs[side] = 1000;
      this.lastKickbackHitMs = this.elapsedMs;
      this.state.spinnerCharge = 0;
      if (side === 'left') {
        this.leftKickbackFlashMs = 550;
        Matter.Body.setVelocity(ballBody, { x: 3.4, y: -17.5 });
      } else {
        this.rightKickbackFlashMs = 550;
        Matter.Body.setVelocity(ballBody, { x: -3.4, y: -17.5 });
      }
      this.state.consumeKickbackSave(ballBody.position.x, ballBody.position.y);
      this.state.recordKickbackSave();
      this.audio.playElectricKickback();
      this.triggerHaptic(22);
      this.camera.triggerShake(2.2, 110);
      this.spawnSparks(ballBody.position.x, ballBody.position.y, '#72D9E6', 12);
      return;
    }
  }

  releasePlcCoreLockedBall(reason: string, isFailsafe = false): boolean {
    const lockedId = this.plcCoreLock.lockedBallId;
    if (lockedId === null) return false;
    const inst = this.balls.find((b) => b.body.id === lockedId);
    this.plcCoreLock.lockedBallId = null;
    this.plcCoreLock.lockFlashMs = 0;
    this.plcCoreLock.releaseCooldownMs = 1400;
    this.foundryCooldownMs = Math.max(this.foundryCooldownMs, 1200);
    this.foundryFlashMs = 520;
    if (!inst) return false;

    inst.layer = 'main';
    inst.elevationScale = 1.0;
    inst.mezzStallMs = 0;
    inst.body.collisionFilter.mask = MAIN_BALL_MASK;
    Matter.Body.setPosition(inst.body, {
      x: this.foundryPos.x + 12,
      y: this.foundryPos.y + 18,
    });
    Matter.Body.setVelocity(inst.body, { x: 4.8, y: 6.4 });
    inst.prevX = inst.body.position.x;
    inst.prevY = inst.body.position.y;
    this.spawnSparks(this.foundryPos.x, this.foundryPos.y, '#72D9E6', 14);
    this.camera.triggerShake(2.2, 120);
    this.triggerHaptic(22);
    this.audio.playMultiballLaunch('table5');

    if (isFailsafe) {
      this.ball = inst.body;
      this.cameraFocusBallId = inst.body.id;
      this.state.ballSaverRemainingMs = Math.max(this.state.ballSaverRemainingMs, 4000);
      this.state.showBanner(
        'CORE FAILSAFE!',
        'LOCKED BALL DEPLOYED - 4S SAVER',
        '#72D9E6',
        '#151A20',
        2000,
      );
    } else {
      this.state.showBanner(
        'BUS MULTIBALL!',
        `${reason} - 2-BALL SCADA SURGE!`,
        '#F2C94C',
        '#151A20',
        2400,
      );
    }
    return true;
  }

  private triggerTable5BossFoundryScoop(ballBody: Matter.Body): void {
    if (
      this.foundryCooldownMs > 0 ||
      this.bossArena.isActive() ||
      this.isBallRidingOrTunneling(ballBody.id) ||
      this.isBallLockedInPlcCore(ballBody.id)
    ) {
      return;
    }
    this.foundryCooldownMs = 1100;
    if (this.catchEncounter.active || this.state.upgradeModeActive) {
      this.foundryFlashMs = 220;
      Matter.Body.setPosition(ballBody, {
        x: this.foundryPos.x,
        y: this.foundryPos.y + 18,
      });
      Matter.Body.setVelocity(ballBody, { x: 4.4, y: 6.8 });
      this.audio.playPopBumper();
      this.state.popups.push({
        x: this.foundryPos.x,
        y: this.foundryPos.y - 14,
        text: this.state.upgradeModeActive ? 'UPG PAUSE' : 'CATCH PAUSE',
        color: '#FFE066',
        lifeMs: 800,
        maxLifeMs: 800,
      });
      return;
    }
    this.foundryHits = Math.min(3, this.foundryHits + 1);
    this.foundryFlashMs = 450;
    this.state.addScore(SCORE_VALUES.CAVE_ENTRY, true, this.foundryPos.x, this.foundryPos.y - 14, '#F0A848');
    this.state.shopStore.addCredits(CREDIT_REWARDS.CAVE_ENTRY);
    this.state.reportMissionEvent('center_pocket', this.foundryPos.x, this.foundryPos.y);
    this.spawnSparks(this.foundryPos.x, this.foundryPos.y, '#F0A848', 11);

    if (this.foundryHits === 1) {
      if (this.plcCoreLock.lockedBallId === null && this.balls.length < 2) {
        const lockInst = this.balls.find((b) => b.body === ballBody);
        if (lockInst) {
          lockInst.layer = 'main';
          lockInst.elevationScale = 1.0;
          lockInst.mezzStallMs = 0;
          lockInst.body.collisionFilter.mask = 0;
          Matter.Body.setPosition(lockInst.body, {
            x: this.foundryPos.x,
            y: this.foundryPos.y,
          });
          Matter.Body.setVelocity(lockInst.body, { x: 0, y: 0 });
          lockInst.prevX = this.foundryPos.x;
          lockInst.prevY = this.foundryPos.y;
          this.plcCoreLock.lockedBallId = lockInst.body.id;
          this.plcCoreLock.lockFlashMs = 600;
          this.spawnFreshBallInPlungerWithoutReset();
          this.audio.playCaveEnter();
          this.state.showBanner(
            'PLC CORE LOCKED!',
            'LAUNCH BALL 2 - HIT CORE OR OBJECTIVE!',
            '#72D9E6',
            '#151A20',
            2100,
          );
          return;
        }
      }
      this.audio.playCaveEnter();
      Matter.Body.setPosition(ballBody, {
        x: this.foundryPos.x,
        y: this.foundryPos.y + 18,
      });
      Matter.Body.setVelocity(ballBody, { x: 4.4, y: 6.8 });
      this.state.showBanner(
        'PLC CORE 1/3',
        'HIT 2X MULTIBALL - 3X SANDWORM!',
        '#98AABF',
        '#151A20',
        1600,
      );
    } else if (this.foundryHits === 2) {
      Matter.Body.setPosition(ballBody, {
        x: this.foundryPos.x,
        y: this.foundryPos.y + 18,
      });
      Matter.Body.setVelocity(ballBody, { x: 4.4, y: 6.8 });
      if (this.plcCoreLock.lockedBallId !== null) {
        this.releasePlcCoreLockedBall('PLC CORE RELEASE');
      } else if (this.balls.length < 2) {
        this.audio.playBankClear();
        this.spawnMultiball();
      }
    } else {
      if (this.plcCoreLock.lockedBallId !== null) {
        const lockedIdx = this.balls.findIndex((b) => b.body.id === this.plcCoreLock.lockedBallId);
        if (lockedIdx >= 0) {
          const removed = this.balls.splice(lockedIdx, 1)[0];
          Matter.Composite.remove(this.world, removed.body);
        }
        this.plcCoreLock.lockedBallId = null;
        this.plcCoreLock.lockFlashMs = 0;
        if (this.balls[0]) {
          this.ball = this.balls[0].body;
          this.cameraFocusBallId = this.ball.id;
        }
      }
      this.foundryHits = 0;
      this.bossArena.start(
        getBossArenaConfig('table5'),
        this.state.easyMode,
        {
          baseRadius: this.state.shopStore.getCenterPinRadius(),
          kickBonus: this.state.shopStore.getCenterPinKickBonus(),
          variantOddsMult: this.state.shopStore.getVariantOddsMultiplier(),
        },
        this.state.ballColorIndex,
      );
    }
  }

  private startRampRide(inst: SteelBallInstance, type: SteelRampRide['type']): void {
    const ballBody = inst.body;
    if (this.isBallRidingOrTunneling(ballBody.id)) return;
    if (type !== 'mezzanineExit' && (this.rampCooldownByBallId.get(ballBody.id) ?? 0) > 0) return;

    if (type === 'forgeClimb') {
      this.rampCooldownByBallId.set(ballBody.id, 1300);
      this.forgeRampTrips += 1;
      this.forgeRampFlashMs = 600;
      this.state.rampCompletions += 1;
      inst.layer = 'mezzanine';
      inst.mezzStallMs = 0;
      ballBody.collisionFilter.mask = 0;
      Matter.Body.setVelocity(ballBody, { x: 0, y: 0 });
      this.activeRampRides.push({ ballId: ballBody.id, type, progress: 0 });
      this.syncRampRideMirror();
      this.state.addScore(
        SCORE_VALUES.UPPER_RAMP,
        true,
        this.forgeRampEntryPos.x,
        this.forgeRampEntryPos.y,
        '#D94B4B',
      );
      this.state.shopStore.addCredits(CREDIT_REWARDS.RAMP_COMPLETE);
      this.state.reportMissionEvent('ramp', this.forgeRampEntryPos.x, this.forgeRampEntryPos.y);
      this.audio.playRampComplete();
      this.triggerHaptic(20);
      this.spawnSparks(this.forgeRampEntryPos.x, this.forgeRampEntryPos.y, '#D94B4B', 9);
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
      } else {
        this.state.showBanner(
          `UPLINK BUS #${this.forgeRampTrips}!`,
          canProgressCatch
            ? `HMI DECK · CATCH ${this.catchRampProgress}/${GAME_RULES.RAMP_TRIPS_FOR_CAPTURE}`
            : 'HMI DECK REACHED!',
          '#F2C94C',
          '#151A20',
          1500,
        );
      }
      return;
    }

    if (type === 'skyway') {
      this.rampCooldownByBallId.set(ballBody.id, 1800);
      this.state.skywayPipCount = Math.min(3, this.state.skywayPipCount + 1);
      this.state.rampCompletions += 1;
      inst.mezzStallMs = 0;
      ballBody.collisionFilter.mask = 0;
      Matter.Body.setVelocity(ballBody, { x: 0, y: 0 });
      this.activeRampRides.push({ ballId: ballBody.id, type, progress: 0 });
      this.syncRampRideMirror();
      this.state.addScore(SCORE_VALUES.SKYWAY_RAMP, true, 180, 44, '#72D9E6');
      this.state.shopStore.addCredits(CREDIT_REWARDS.SKYWAY_RAMP);
      this.state.reportMissionEvent('skyway_ramp', 180, 44);
      this.audio.playRampComplete();
      this.triggerHaptic(20);
      if (this.state.skywayPipCount >= 3) {
        this.state.skywayPipCount = 0;
        if (this.catchEncounter.active || this.state.upgradeModeActive) {
          this.skywayBossDeferredByCatch = true;
          this.state.showBanner(
            'OT BUS BOSS QUEUED!',
            this.state.upgradeModeActive ? 'AFTER UPG MODE' : 'AFTER CAPTURE MODE',
            '#72D9E6',
            '#151A20',
            1500,
          );
        } else if (!this.skywayBoss.active) {
          this.startSkywayBoss();
        } else {
          this.state.addScore(2500, true, 180, 60, '#F2C94C');
          this.state.shopStore.addCredits(120);
          this.audio.playBankClear();
          this.state.showBanner(
            'OT BUSWAY BONUS!',
            '+2,500 PTS · +120P SCADA JACKPOT!',
            '#72D9E6',
            '#151A20',
            2200,
          );
        }
      } else {
        this.state.showBanner(
          `OT BUSWAY ${this.state.skywayPipCount}/3`,
          `+${SCORE_VALUES.SKYWAY_RAMP.toLocaleString()} PTS · OVERHEAD BUSWAY!`,
          '#72D9E6',
          '#151A20',
          1500,
        );
      }
      return;
    }

    // mezzanineExit
    inst.mezzStallMs = 0;
    ballBody.collisionFilter.mask = 0;
    Matter.Body.setVelocity(ballBody, { x: 0, y: 0 });
    this.activeRampRides.push({ ballId: ballBody.id, type: 'mezzanineExit', progress: 0 });
    this.syncRampRideMirror();
    this.audio.playSpinnerTick(0.6);
  }

  private enterSteelTunnel(inst: SteelBallInstance): void {
    const ballBody = inst.body;
    inst.layer = 'tunnel';
    inst.elevationScale = 0.86;
    inst.mezzStallMs = 0;
    ballBody.collisionFilter.mask = 0;
    Matter.Body.setVelocity(ballBody, { x: 0, y: 0 });
    this.activeTunnelRides.push({
      ballId: ballBody.id,
      progress: 0,
      orbX: this.tunnelEntryPos.x,
      orbY: this.tunnelEntryPos.y,
    });
    this.tunnelEntryFlashMs = 450;
    this.state.addScore(
      SCORE_VALUES.CAVE_ENTRY,
      true,
      this.tunnelEntryPos.x,
      this.tunnelEntryPos.y - 12,
      '#72D9E6',
    );
    this.state.shopStore.addCredits(CREDIT_REWARDS.CAVE_ENTRY);
    this.spawnSparks(this.tunnelEntryPos.x, this.tunnelEntryPos.y, '#72D9E6', 9);
    this.audio.playCaveEnter();
    this.triggerHaptic(18);

    const unlit = this.topLanes.find((l) => !l.lit);
    if (unlit) {
      unlit.lit = true;
      unlit.flashMs = 400;
      if (this.topLanes.every((l) => l.lit)) {
        this.topLanes.forEach((l) => (l.lit = false));
        this.state.awardTopLanesComplete(180, 76);
        this.audio.playTopLanesComplete();
        if (this.plcCoreLock.lockedBallId !== null) {
          this.foundryHits = Math.max(this.foundryHits, 2);
          this.releasePlcCoreLockedBall('ROLLOVERS COMPLETE');
        }
      }
    } else {
      this.state.addScore(1000, true, 180, 90, '#F0A848');
    }
    this.state.showBanner('OT BUS CONDUIT!', 'SUB-FLOOR FIELDBUS SHORTCUT', '#72D9E6', '#151A20', 1450);
  }

  private addSpinnerCharge(amount: number): void {
    const wasArmed = this.state.spinnerCharge >= 100;
    this.state.spinnerCharge = Math.min(100, this.state.spinnerCharge + amount);
    if (!wasArmed && this.state.spinnerCharge >= 100) {
      this.kickbackUpgradeFlashMs = 700;
      this.audio.playElectricChargeFull();
      this.state.showBanner(
        'INTERLOCK ARMED!',
        'SIS KICKBACKS READY!',
        '#72D9E6',
        '#151A20',
        1700,
      );
    }
  }

  private spawnMultiball(): void {
    const extra = this.createBallBody(
      this.foundryPos.x + 18,
      this.foundryPos.y + 12,
      MAIN_BALL_MASK,
    );
    Matter.Body.setVelocity(extra, { x: 5.5, y: 4.2 });
    Matter.Composite.add(this.world, extra);
    this.balls.push({
      body: extra,
      roll: createBallRoll(),
      rollPhase: 0,
      rollAngle: 0,
      prevX: extra.position.x,
      prevY: extra.position.y,
      layer: 'main',
      elevationScale: 1.0,
      mezzStallMs: 0,
    });
    this.audio.playMultiballLaunch('table5');
    this.state.showBanner(
      'BUS MULTIBALL!',
      '2-BALL SCADA SURGE ACTIVE!',
      '#F2C94C',
      '#151A20',
      2400,
    );
  }

  private resetDropBank(announce: boolean): void {
    for (const dt of this.dropTargets) {
      dt.isDown = false;
      dt.flashMs = 0;
      dt.body.collisionFilter.mask = COLLISION_CATEGORY.BALL;
    }
    if (announce) {
      this.state.showBanner('BREAKER BANK RESET', 'CLEAR ALL 3 FOR 2X BUS!', '#98AABF', '#151A20', 1200);
    }
  }

  private spawnSparks(x: number, y: number, color: string, count: number): void {
    for (let i = 0; i < count; i++) {
      if (this.sparks.length >= 64) this.sparks.shift();
      const a = Math.random() * Math.PI * 2;
      const spd = 25 + Math.random() * 68;
      this.sparks.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        radius: 1.5 + Math.random() * 2.1,
        lifeMs: 280 + Math.random() * 180,
        maxLifeMs: 460,
        color,
      });
    }
  }

  private getFlipperUpNormal(side: 'left' | 'right', angle: number): Vec2 {
    if (side === 'left') {
      return { x: Math.sin(angle), y: -Math.cos(angle) };
    }
    return { x: -Math.sin(angle), y: Math.cos(angle) };
  }

  private projectPointOnFlipper(
    f: SteelFlipper,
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
    f: SteelFlipper,
    hitT: number,
    hitAngle: number,
    delta: number,
  ): void {
    this.lastFlipperStrikeMs.set(`${f.body.label}:${ballBody.id}`, this.elapsedMs);
    this.lastFlipperBodyStrikeMs.set(f.body.label, this.elapsedMs);
    f.body.collisionFilter.mask = 0;

    const isUpper = f.body.label.includes('upper');
    const isMezz = f.layerScope === 'mezzanine';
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
      aimDeg = Math.max(-56, Math.min(-16, -(16 + clampedT * 40 + timingBiasDeg)));
    }

    const aimRad = aimDeg * DEG_TO_RAD;
    const leverRatio = Math.max(0.22, clampedT);
    const stageComp = Math.min(1.85, 1 / Math.max(0.5, this.state.getBallSpeedScale()));
    const normalizedDelta = Math.abs(delta) / stageComp;
    const speedFactor = Math.max(0.75, Math.min(1.08, normalizedDelta / 0.35));
    const mezzScale = isMezz ? 0.82 : 1.0;
    const kickMag = (12.1 + leverRatio * 5.0) * speedFactor * this.state.getBallShotScale() * mezzScale;

    Matter.Body.setVelocity(ballBody, {
      x: Math.sin(aimRad) * kickMag,
      y: -Math.cos(aimRad) * kickMag,
    });
    this.triggerHaptic(15);
    this.camera.triggerShake(1, 65);
  }

  private stepFlipper(f: SteelFlipper, fixedDtMs: number, speedScale: number): void {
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

    if (Math.abs(delta) < 0.0005 || inLaunchGrace) return;
    const isRising =
      (f.side === 'left' && delta < -0.001) ||
      (f.side === 'right' && delta > 0.001);
    if (!isRising) return;

    const reach = f.length - f.thickness;
    const minDist = BALL_CONFIG.radius + f.thickness * 0.5;
    const subSteps = Math.max(2, Math.ceil(Math.abs(delta) / 0.04));

    for (const inst of this.balls) {
      if (f.layerScope === 'mezzanine' && inst.layer !== 'mezzanine') continue;
      if (f.layerScope === 'main' && inst.layer !== 'main') continue;
      const b = inst.body;
      if (this.isBallRidingOrTunneling(b.id)) continue;
      if (
        this.catchEncounter.capturedBallId === b.id ||
        this.forgeRoulette.capturedBallId === b.id ||
        this.isBallLockedInPlcCore(b.id) ||
        this.isBallHeldByServoCrane(b.id) ||
        (this.magLockHold.active && this.magLockHold.ballId === b.id)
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
      const clampedMinX = f.layerScope === 'mezzanine' ? this.mezzanineBounds.minX + 6 : 12 + BALL_CONFIG.radius + 0.5;
      const clampedMaxX = f.layerScope === 'mezzanine' ? this.mezzanineBounds.maxX - 6 : 310 - BALL_CONFIG.radius - 0.5;
      const clampedPushX = Math.max(clampedMinX, Math.min(clampedMaxX, finalCx + finalUp.x * pushDist));
      Matter.Body.setPosition(b, {
        x: clampedPushX,
        y: finalCy + finalUp.y * pushDist,
      });
      this.applyFlipperShotVelocity(b, f, hitT, hitAngle, delta);
    }
  }

  private guardBallAgainstFlipper(inst: SteelBallInstance, f: SteelFlipper): void {
    if (f.layerScope === 'mezzanine' && inst.layer !== 'mezzanine') return;
    if (f.layerScope === 'main' && inst.layer !== 'main') return;
    const b = inst.body;
    if (this.isBallRidingOrTunneling(b.id)) return;
    if (
      this.catchEncounter.capturedBallId === b.id ||
      this.forgeRoulette.capturedBallId === b.id ||
      this.isBallLockedInPlcCore(b.id) ||
      this.isBallHeldByServoCrane(b.id) ||
      (this.magLockHold.active && this.magLockHold.ballId === b.id)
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
    if (this.state.phase === 'PAUSED' || this.state.phase === 'ITEM_SHOP' || this.state.phase === 'GAME_OVER') {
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

    // Decay cooldowns & visual flashes
    for (let i = 0; i < 4; i++) {
      this.topLaneDebounceMs[i] = Math.max(0, this.topLaneDebounceMs[i] - fixedDtMs);
      this.bottomLaneDebounceMs[i] = Math.max(0, this.bottomLaneDebounceMs[i] - fixedDtMs);
      this.topLanes[i].flashMs = Math.max(0, this.topLanes[i].flashMs - fixedDtMs);
      this.bottomLanes[i].flashMs = Math.max(0, this.bottomLanes[i].flashMs - fixedDtMs);
    }
    for (let i = 0; i < 3; i++) {
      this.bumperCooldownMs[i] = Math.max(0, this.bumperCooldownMs[i] - fixedDtMs);
      this.bumpers[i].flashMs = Math.max(0, this.bumpers[i].flashMs - fixedDtMs);
    }
    for (let i = 0; i < 2; i++) {
      this.coilCooldownMs[i] = Math.max(0, this.coilCooldownMs[i] - fixedDtMs);
      this.mezzanineCoils[i].flashMs = Math.max(0, this.mezzanineCoils[i].flashMs - fixedDtMs);
    }
    this.slingshots.forEach((s) => (s.flashMs = Math.max(0, s.flashMs - fixedDtMs)));
    this.slingshotCooldownMs.left = Math.max(0, this.slingshotCooldownMs.left - fixedDtMs);
    this.slingshotCooldownMs.right = Math.max(0, this.slingshotCooldownMs.right - fixedDtMs);
    this.foundryCooldownMs = Math.max(0, this.foundryCooldownMs - fixedDtMs);
    this.nudgeCooldownMs = Math.max(0, this.nudgeCooldownMs - fixedDtMs);
    this.foundryFlashMs = Math.max(0, this.foundryFlashMs - fixedDtMs);
    this.magLockCooldownMs = Math.max(0, this.magLockCooldownMs - fixedDtMs);
    this.magLockFlashMs = Math.max(0, this.magLockFlashMs - fixedDtMs);
    this.otSelectorSwitchFlashMs = Math.max(0, this.otSelectorSwitchFlashMs - fixedDtMs);
    this.mezzanineOverdriveMs = Math.max(0, this.mezzanineOverdriveMs - fixedDtMs);
    this.martCooldownMs = Math.max(0, this.martCooldownMs - fixedDtMs);
    this.martPostExitCooldownMs = Math.max(0, this.martPostExitCooldownMs - fixedDtMs);
    this.catchPostCooldownMs = Math.max(0, this.catchPostCooldownMs - fixedDtMs);
    this.martFlashMs = Math.max(0, this.martFlashMs - fixedDtMs);
    this.forgeRampFlashMs = Math.max(0, this.forgeRampFlashMs - fixedDtMs);
    this.tunnelEntryFlashMs = Math.max(0, this.tunnelEntryFlashMs - fixedDtMs);
    this.tunnelExitFlashMs = Math.max(0, this.tunnelExitFlashMs - fixedDtMs);
    this.plcCoreLock.lockFlashMs = Math.max(0, this.plcCoreLock.lockFlashMs - fixedDtMs);
    this.plcCoreLock.releaseCooldownMs = Math.max(0, this.plcCoreLock.releaseCooldownMs - fixedDtMs);
    this.coveRoofBumperFlashMs = Math.max(0, this.coveRoofBumperFlashMs - fixedDtMs);
    this.coveRoofBumperCooldownMs = Math.max(0, this.coveRoofBumperCooldownMs - fixedDtMs);
    this.servoCrane.flashMs = Math.max(0, this.servoCrane.flashMs - fixedDtMs);
    this.centerPinFlashMs = Math.max(0, this.centerPinFlashMs - fixedDtMs);
    for (const [ballId, cd] of this.rampCooldownByBallId.entries()) {
      const next = cd - fixedDtMs;
      if (next <= 0) this.rampCooldownByBallId.delete(ballId);
      else this.rampCooldownByBallId.set(ballId, next);
    }
    for (const [ballId, cd] of this.tunnelCooldownByBallId.entries()) {
      const next = cd - fixedDtMs;
      if (next <= 0) this.tunnelCooldownByBallId.delete(ballId);
      else this.tunnelCooldownByBallId.set(ballId, next);
    }
    for (const [ballId, cd] of this.spinnerCooldownByBallId.entries()) {
      const next = cd - fixedDtMs;
      if (next <= 0) this.spinnerCooldownByBallId.delete(ballId);
      else this.spinnerCooldownByBallId.set(ballId, next);
    }
    this.kickbackCooldownMs.left = Math.max(0, this.kickbackCooldownMs.left - fixedDtMs);
    this.kickbackCooldownMs.right = Math.max(0, this.kickbackCooldownMs.right - fixedDtMs);
    this.leftKickbackFlashMs = Math.max(0, this.leftKickbackFlashMs - fixedDtMs);
    this.rightKickbackFlashMs = Math.max(0, this.rightKickbackFlashMs - fixedDtMs);
    this.kickbackUpgradeFlashMs = Math.max(0, this.kickbackUpgradeFlashMs - fixedDtMs);
    this.magKickerCooldownMs = Math.max(0, this.magKickerCooldownMs - fixedDtMs);
    this.magKickerFlashMs = Math.max(0, this.magKickerFlashMs - fixedDtMs);
    this.rightMagKickerCooldownMs = Math.max(0, this.rightMagKickerCooldownMs - fixedDtMs);
    this.rightMagKickerFlashMs = Math.max(0, this.rightMagKickerFlashMs - fixedDtMs);
    this.plungerRecoil = Math.max(0, this.plungerRecoil - dtSec * 4.5);
    this.updateBallSaverAutoLaunch(fixedDtMs);

    // Underdamped plunger spring-damper (k = 340, damping = 13.5)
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

    // Step forge spark particles
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const p = this.sparks[i];
      p.lifeMs -= fixedDtMs;
      p.x += p.vx * dtSec;
      p.y += p.vy * dtSec;
      p.vy += 45 * dtSec;
      if (p.lifeMs <= 0) this.sparks.splice(i, 1);
    }

    const realDtSec = dtSec / Math.max(0.4, speedScale);
    this.spinnerAngle += this.spinnerAngVel * realDtSec;
    this.spinnerAngVel *= Math.pow(0.38, realDtSec);
    if (Math.abs(this.spinnerAngVel) < 0.35) {
      this.spinnerAngVel = 0;
      const twoPi = Math.PI * 2;
      let rem = ((this.spinnerAngle % twoPi) + twoPi) % twoPi;
      if (rem > Math.PI) rem -= twoPi;
      rem *= Math.exp(-10 * realDtSec);
      this.spinnerAngle = Math.abs(rem) < 0.02 ? 0 : rem;
    }

    this.stepFlipper(this.leftFlipper, fixedDtMs, speedScale);
    this.stepFlipper(this.rightFlipper, fixedDtMs, speedScale);
    this.stepFlipper(this.upperLeftFlipper, fixedDtMs, speedScale);
    this.stepFlipper(this.upperRightFlipper, fixedDtMs, speedScale);

    if (this.magLockHold.active) {
      this.stepMagLockHold(fixedDtMs);
    }

    if (this.servoCrane.phase !== 'STOWED') {
      this.stepServoCrane(fixedDtMs);
    }

    if (this.activeRampRides.length > 0) {
      this.stepRampRides(fixedDtMs);
    }

    if (this.activeTunnelRides.length > 0) {
      this.stepTunnelRides(fixedDtMs);
    }

    this.stepForgeRoulette(fixedDtMs);

    // Pin PLC Core locked ball inside socket before physics update
    if (this.plcCoreLock.lockedBallId !== null) {
      const lockedInst = this.balls.find((b) => b.body.id === this.plcCoreLock.lockedBallId);
      if (lockedInst) {
        Matter.Body.setPosition(lockedInst.body, {
          x: this.foundryPos.x,
          y: this.foundryPos.y,
        });
        Matter.Body.setVelocity(lockedInst.body, { x: 0, y: 0 });
        lockedInst.prevX = this.foundryPos.x;
        lockedInst.prevY = this.foundryPos.y;
      } else {
        this.plcCoreLock.lockedBallId = null;
      }
    }

    for (const inst of this.balls) {
      inst.prevX = inst.body.position.x;
      inst.prevY = inst.body.position.y;
    }

    // NEVER pass fixedDtMs * speedScale — main.ts already scales the accumulator
    Matter.Engine.update(this.engine, fixedDtMs);

    // Restore plunger tip to resting height once launching ball clears above max levitation height
    const anyFreeInChute = this.balls.some(
      (inst) =>
        !this.isBallLockedInPlcCore(inst.body.id) &&
        !this.isBallHeldByServoCrane(inst.body.id) &&
        !this.isBallRidingOrTunneling(inst.body.id) &&
        inst.body.position.x >= 306,
    );
    if (
      !this.plungerIsDragging &&
      !anyFreeInChute &&
      this.plungerTipBody.position.y > this.plungerRestingY + 7
    ) {
      Matter.Body.setPosition(this.plungerTipBody, {
        x: this.plungerCenterX,
        y: this.plungerRestingY + 6,
      });
    }

    // Sealed one-way iron blast gate: latch permanently shut once no free ball remains in shooter chute (x >= 306)
    if (this.plungerGateOpen && !anyFreeInChute) {
      this.plungerGateOpen = false;
      this.plungerGateBody.collisionFilter.mask = COLLISION_CATEGORY.BALL;
    }
    this.plungerGateAnim += ((this.plungerGateOpen ? 1 : 0) - this.plungerGateAnim) * Math.min(1, dtSec * 14);

    // Clear weak-pull launch tracking once ball leaves plunger chute into main playfield
    const bPos = this.ball.position;
    if (this.rescueBoost.hasLaunchedThisBall && !this.isBallInPlungerLane() && bPos.x < 306) {
      this.rescueBoost.hasLaunchedThisBall = false;
    }

    // Weak-pull mid-air Flash Cannon rescue (minYSeen=798, peak < 680, arm < 740, disarm > 784)
    if (this.rescueBoost.hasLaunchedThisBall && this.isBallInPlungerLane()) {
      if (bPos.y < this.rescueBoost.minYSeen) this.rescueBoost.minYSeen = bPos.y;
      if (this.ball.velocity.y > 0.5 && this.rescueBoost.minYSeen < 680) {
        this.rescueBoost.peakReached = true;
        if (!this.rescueBoost.projectileActive && bPos.y < 740) {
          this.rescueBoost.armed = true;
        }
      }
      if (bPos.y > 784) {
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
        this.spawnSparks(bPos.x, bPos.y, '#72D9E6', 12);
        this.state.showBanner('BUS SURGE!', 'MID-AIR CAPACITOR BOOST!', '#72D9E6', '#151A20', 1600);
      } else if (this.rescueBoost.projY < 140) {
        this.rescueBoost.projectileActive = false;
      }
    }
    this.rescueBoost.interceptBurstMs = Math.max(0, this.rescueBoost.interceptBurstMs - fixedDtMs);
    this.rescueBoost.flashMs = Math.max(0, this.rescueBoost.flashMs - fixedDtMs);

    // Per-ball physics guards, mezzanine safety/anti-stall, vertical-only approach damper, & drains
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
      if (this.isBallLockedInPlcCore(inst.body.id) || this.isBallHeldByServoCrane(inst.body.id)) {
        continue;
      }
      if (this.magLockHold.active && this.magLockHold.ballId === inst.body.id) {
        continue;
      }
      const body = inst.body;

      if (inst.layer === 'main') {
        // Multiball-safe anti-tunneling guard for the sealed one-way iron blast gate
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

        // Vertical-only lower-playfield approach damper (leaves vx untouched!)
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

        // Gentle funnel scoop capture for Table5Boss Iron Foundry (104, 284)
        if (
          this.foundryCooldownMs <= 0 &&
          !this.bossArena.isActive() &&
          !this.state.isTilted &&
          this.forgeRoulette.capturedBallId !== body.id
        ) {
          const fdx = this.foundryPos.x - body.position.x;
          const fdy = this.foundryPos.y - body.position.y;
          const fDist = Math.hypot(fdx, fdy);
          if (fDist <= this.foundryPos.radius + 2.5) {
            this.triggerTable5BossFoundryScoop(body);
            if (this.bossArena.isActive()) break;
          } else if (fDist > 2 && fDist < 22 && speed < 8.0) {
            const pull = (1 - fDist / 22) * 0.22;
            Matter.Body.setVelocity(body, {
              x: body.velocity.x + (fdx / fDist) * pull,
              y: body.velocity.y + (fdy / fDist) * pull,
            });
          }
        }
      } else if (inst.layer === 'mezzanine') {
        const vx = body.velocity.x;
        const vy = body.velocity.y;
        const speed = Math.hypot(vx, vy);
        if (speed > BALL_CONFIG.maxSpeed) {
          const s = BALL_CONFIG.maxSpeed / speed;
          Matter.Body.setVelocity(body, { x: vx * s, y: vy * s });
        }

        this.guardBallAgainstFlipper(inst, this.upperRightFlipper);

        // Per-step Skyway mouth capture & gentle upward-right funnel
        if ((this.rampCooldownByBallId.get(body.id) ?? 0) <= 0) {
          const sdx = this.skywayEntryPos.x - body.position.x;
          const sdy = this.skywayEntryPos.y - body.position.y;
          const sDist = Math.hypot(sdx, sdy);
          if (sDist <= this.skywayEntryPos.radius + 2) {
            this.startRampRide(inst, 'skyway');
            continue;
          } else if (sDist > 2 && sDist < 30 && (vx > 0.3 || vy < -0.3)) {
            const pull = (1 - sDist / 30) * 0.35;
            Matter.Body.setVelocity(body, {
              x: body.velocity.x + (sdx / sDist) * pull,
              y: body.velocity.y + (sdy / sDist) * pull,
            });
          }
        }

        // Skyway mouth safety check: accept corner exits onto Skyway; only bounce back non-mouth escapes
        if (body.position.y < this.mezzanineBounds.minY - 4 || body.position.x > this.mezzanineBounds.maxX + 4) {
          if (
            body.position.x > 260 &&
            body.position.y < 246 &&
            (this.rampCooldownByBallId.get(body.id) ?? 0) <= 0
          ) {
            this.startRampRide(inst, 'skyway');
            continue;
          }
          const clampedX = Math.min(this.mezzanineBounds.maxX - BALL_CONFIG.radius, body.position.x);
          const clampedY = Math.max(this.mezzanineBounds.minY + BALL_CONFIG.radius, body.position.y);
          Matter.Body.setPosition(body, { x: clampedX, y: clampedY });
          Matter.Body.setVelocity(body, {
            x: -Math.max(2.0, Math.abs(vx) * 0.6),
            y: Math.max(2.2, Math.abs(vy) * 0.6),
          });
        }

        // Mezzanine Exit Chute safety: y > 352 or x < 200 -> trigger mezzanineExit ride
        if (body.position.y > 352 || body.position.x < 200) {
          this.startRampRide(inst, 'mezzanineExit');
          continue;
        }

        // Mezzanine anti-stall: speed < 0.35 for > 1200ms -> pulse { x: -1.8, y: 2.6 }
        if (speed < 0.35) {
          inst.mezzStallMs += fixedDtMs;
          if (inst.mezzStallMs > 1200) {
            inst.mezzStallMs = 0;
            Matter.Body.setVelocity(body, { x: -1.8, y: 2.6 });
          }
        } else {
          inst.mezzStallMs = 0;
        }
      }

      // True 3D no-slip rolling kinematics for drawPinball()
      const moveDx = body.position.x - inst.prevX;
      const moveDy = body.position.y - inst.prevY;
      const isScripted =
        this.forgeRoulette.capturedBallId === body.id ||
        this.activeRampRides.some((r) => r.ballId === body.id) ||
        this.activeTunnelRides.some((r) => r.ballId === body.id);
      if (!isScripted) {
        stepBallRoll(
          inst.roll,
          moveDx,
          moveDy,
          BALL_CONFIG.radius,
          Math.hypot(body.velocity.x, body.velocity.y),
        );
      }

      if (body.position.y > WORLD_HEIGHT + 24) {
        drainedIndices.push(i);
      }
    }

    // Step FlyerNode/BonusStar Final Skyway Boss & Wild Steel Capture Mode
    this.stepBossAndCatchEncounters(fixedDtMs);

    // Handle drains
    for (let j = drainedIndices.length - 1; j >= 0; j--) {
      const idx = drainedIndices[j];
      if (this.balls.length > 1) {
        const drainedId = this.balls[idx].body.id;
        this.activeRampRides = this.activeRampRides.filter((r) => r.ballId !== drainedId);
        this.activeTunnelRides = this.activeTunnelRides.filter((r) => r.ballId !== drainedId);
        this.rampCooldownByBallId.delete(drainedId);
        this.tunnelCooldownByBallId.delete(drainedId);
        if (this.cameraFocusBallId === drainedId) {
          this.cameraFocusBallId = null;
        }
        if (this.magLockHold.ballId === drainedId) {
          this.magLockHold.active = false;
          this.magLockHold.ballId = null;
        }
        if (this.servoCrane.grabbedBallId === drainedId) {
          this.servoCrane.grabbedBallId = null;
        }
        this.syncRampRideMirror();
        const removed = this.balls.splice(idx, 1)[0];
        if (removed.body.id === this.catchEncounter.capturedBallId) {
          this.resetCatchEncounter();
        }
        Matter.Composite.remove(this.world, removed.body);

        // Drain failsafe: if the only remaining ball is locked in PLC Core, keep run alive cleanly
        if (
          this.balls.length === 1 &&
          this.plcCoreLock.lockedBallId !== null &&
          this.balls[0].body.id === this.plcCoreLock.lockedBallId
        ) {
          if (this.state.canSaveBall()) {
            this.audio.playBallSaved();
            this.camera.triggerShake(1.5, 95);
            this.triggerHaptic(20);
            this.spawnFreshBallInPlungerWithoutReset();
            this.ballSaverAutoLaunchMs = GAME_RULES.BALL_SAVER_AUTO_LAUNCH_MS;
            this.state.showBanner(
              'BALL SAVED!',
              'PLC CORE LOCK KEPT!',
              '#72D9E6',
              '#151A20',
              1600,
            );
          } else {
            this.releasePlcCoreLockedBall('FAILSAFE', true);
          }
        } else {
          this.ball = this.balls[0].body;
        }
      } else {
        this.handleLastBallDrain();
      }
    }

    if (this.balls[0]) {
      this.ball = this.balls[0].body;
      this.lastStepSpeed = Math.hypot(this.ball.velocity.x, this.ball.velocity.y);
    }
  }

  private stepMagLockHold(fixedDtMs: number): void {
    const lock = this.magLockHold;
    const inst =
      (lock.ballId !== null ? this.balls.find((b) => b.body.id === lock.ballId) : null) ??
      this.balls[lock.ballIndex] ??
      null;
    if (!inst) {
      lock.active = false;
      lock.ballId = null;
      return;
    }
    lock.timerMs += fixedDtMs;
    const jitter = Math.sin(lock.timerMs * 0.07) * 1.4;
    Matter.Body.setPosition(inst.body, {
      x: this.magLockPos.x + jitter,
      y: this.magLockPos.y,
    });
    Matter.Body.setVelocity(inst.body, { x: 0, y: 0 });
    inst.mezzStallMs = 0;

    if (lock.timerMs >= lock.durationMs) {
      lock.active = false;
      lock.ballId = null;
      this.magLockCount = (this.magLockCount + 1) % 3;
      const overdriveMult = this.mezzanineOverdriveMs > 0 ? 2 : 1;
      this.state.addScore(1200 * overdriveMult, true, this.magLockPos.x, this.magLockPos.y - 12, '#72D9E6');
      this.state.shopStore.addCredits(45);
      this.addSpinnerCharge(20);
      this.camera.triggerShake(1.8, 100);
      this.spawnSparks(this.magLockPos.x, this.magLockPos.y, '#72D9E6', 12);
      this.audio.playPlungerLaunch(0.8);

      // Release toward Skyway / Mezzanine Upper-Right Flipper
      if (this.magLockCount === 0) {
        Matter.Body.setVelocity(inst.body, { x: 4.4, y: -4.2 });
        this.state.frenzyRemainingMs = Math.max(this.state.frenzyRemainingMs, 10_000);
        this.audio.playBankClear();
        if (this.plcCoreLock.lockedBallId !== null) {
          this.foundryHits = Math.max(this.foundryHits, 2);
          this.releasePlcCoreLockedBall('HMI BUS-LOCK');
        } else {
          this.state.showBanner(
            'BUS OVERDRIVE 2X!',
            '3X BUS-LOCK - 10S SCADA FRENZY!',
            '#72D9E6',
            '#151A20',
            2000,
          );
        }
      } else {
        Matter.Body.setVelocity(inst.body, { x: 3.6, y: 3.2 });
        this.state.showBanner(
          `BUS-LOCK ${this.magLockCount}/3!`,
          '+1,200 PTS · +20% ROTOR CHARGE',
          '#72D9E6',
          '#151A20',
          1400,
        );
      }
    }
  }

  private activateServoCrane(): void {
    this.servoCrane = {
      phase: 'EXTENDING',
      phaseTimerMs: 0,
      readyRemainingMs: 16_000,
      extension: 0,
      swingAngle: 0,
      clawX: this.servoCraneAnchor.x,
      clawY: this.servoCraneAnchor.y,
      grabbedBallId: null,
      flashMs: 420,
    };
  }

  private stepServoCrane(fixedDtMs: number): void {
    const cr = this.servoCrane;
    cr.phaseTimerMs += fixedDtMs;
    const ax = this.servoCraneAnchor.x;
    const ay = this.servoCraneAnchor.y;

    if (cr.phase === 'EXTENDING') {
      const dur = 300;
      cr.extension = Math.min(1, cr.phaseTimerMs / dur);
      cr.swingAngle = 0;
      cr.clawX = ax - 32 * cr.extension;
      cr.clawY = ay;
      if (cr.phaseTimerMs >= dur) {
        cr.phase = 'READY';
        cr.phaseTimerMs = 0;
      }
      return;
    }

    if (cr.phase === 'READY') {
      cr.extension = 1;
      cr.swingAngle = 0;
      cr.clawX = ax - 32;
      cr.clawY = ay + Math.sin(this.elapsedMs * 0.006) * 2.5;
      cr.readyRemainingMs = Math.max(0, cr.readyRemainingMs - fixedDtMs);

      for (const inst of this.balls) {
        if (inst.layer !== 'main') continue;
        if (
          this.isBallRidingOrTunneling(inst.body.id) ||
          this.isBallLockedInPlcCore(inst.body.id) ||
          this.forgeRoulette.capturedBallId === inst.body.id ||
          this.catchEncounter.capturedBallId === inst.body.id ||
          (this.magLockHold.active && this.magLockHold.ballId === inst.body.id) ||
          inst.body.position.x >= 312
        ) {
          continue;
        }
        const dist = Math.hypot(inst.body.position.x - cr.clawX, inst.body.position.y - cr.clawY);
        if (dist <= 22) {
          cr.grabbedBallId = inst.body.id;
          inst.body.collisionFilter.mask = 0;
          Matter.Body.setPosition(inst.body, { x: cr.clawX, y: cr.clawY });
          Matter.Body.setVelocity(inst.body, { x: 0, y: 0 });
          inst.prevX = cr.clawX;
          inst.prevY = cr.clawY;
          cr.phase = 'CHARGING';
          cr.phaseTimerMs = 0;
          cr.flashMs = 620;
          this.audio.playElectricChargeFull();
          this.triggerHaptic(18);
          this.spawnSparks(cr.clawX, cr.clawY, '#72D9E6', 10);
          return;
        }
      }

      if (cr.readyRemainingMs <= 0) {
        cr.phase = 'RETRACTING';
        cr.phaseTimerMs = 0;
      }
      return;
    }

    if (cr.phase === 'CHARGING') {
      const dur = 620;
      const jitter = Math.sin(cr.phaseTimerMs * 0.08) * 1.4;
      const held = this.balls.find((b) => b.body.id === cr.grabbedBallId);
      if (held) {
        Matter.Body.setPosition(held.body, { x: cr.clawX + jitter, y: cr.clawY });
        Matter.Body.setVelocity(held.body, { x: 0, y: 0 });
        held.prevX = cr.clawX + jitter;
        held.prevY = cr.clawY;
      } else {
        cr.grabbedBallId = null;
        cr.phase = 'RETRACTING';
        cr.phaseTimerMs = 0;
        return;
      }
      if (cr.phaseTimerMs >= dur) {
        this.addSpinnerCharge(50);
        this.state.multiplier = Math.min(GAME_RULES.MAX_MULTIPLIER, this.state.multiplier + 1);
        this.state.addScore(2500, true, cr.clawX - 10, cr.clawY - 14, '#F2C94C');
        this.state.shopStore.addCredits(75);
        this.spawnSparks(cr.clawX, cr.clawY, '#F2C94C', 12);
        this.state.showBanner(
          'CRANE OVERCHARGE!',
          '+50% CHARGE - +1X MULT - +2,500 PTS!',
          '#F2C94C',
          '#151A20',
          1900,
        );
        cr.phase = 'SLINGING';
        cr.phaseTimerMs = 0;
        cr.flashMs = 300;
      }
      return;
    }

    if (cr.phase === 'SLINGING') {
      const dur = 260;
      const t = Math.min(1, cr.phaseTimerMs / dur);
      cr.swingAngle = -0.72 * t;
      cr.clawX = ax - 32 - 12 * t;
      cr.clawY = ay - 20 * t;
      const held = this.balls.find((b) => b.body.id === cr.grabbedBallId);
      if (held) {
        Matter.Body.setPosition(held.body, { x: cr.clawX, y: cr.clawY });
        Matter.Body.setVelocity(held.body, { x: 0, y: 0 });
        held.prevX = cr.clawX;
        held.prevY = cr.clawY;
      }
      if (cr.phaseTimerMs >= dur) {
        if (held) {
          held.layer = 'main';
          held.elevationScale = 1.0;
          held.body.collisionFilter.mask = MAIN_BALL_MASK;
          Matter.Body.setPosition(held.body, { x: 254, y: 386 });
          Matter.Body.setVelocity(held.body, { x: -9.6, y: -8.4 });
          held.prevX = 254;
          held.prevY = 386;
        }
        cr.grabbedBallId = null;
        this.audio.playPlungerLaunch(0.95);
        this.camera.triggerShake(2.2, 110);
        this.triggerHaptic(22);
        this.spawnSparks(254, 386, '#F2C94C', 14);
        cr.phase = 'RETRACTING';
        cr.phaseTimerMs = 0;
      }
      return;
    }

    if (cr.phase === 'RETRACTING') {
      const dur = 300;
      const t = Math.min(1, cr.phaseTimerMs / dur);
      cr.extension = Math.max(0, 1 - t);
      cr.swingAngle = cr.swingAngle * (1 - t);
      cr.clawX = ax - 32 * cr.extension;
      cr.clawY = ay;
      if (cr.phaseTimerMs >= dur) {
        cr.phase = 'STOWED';
        cr.phaseTimerMs = 0;
        cr.extension = 0;
        cr.swingAngle = 0;
        cr.clawX = ax;
        cr.clawY = ay;
        this.resetDropBank(true);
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
        ride.type === 'forgeClimb'
          ? this.forgeRampPoints
          : ride.type === 'mezzanineExit'
            ? this.mezzanineExitPoints
            : this.skywayPoints;
      const durMs =
        ride.type === 'forgeClimb' ? 620 : ride.type === 'mezzanineExit' ? 280 : 560;
      ride.progress = Math.min(1, ride.progress + fixedDtMs / durMs);

      const idxF = ride.progress * (pts.length - 1);
      const i0 = Math.floor(idxF);
      const i1 = Math.min(pts.length - 1, i0 + 1);
      const frac = idxF - i0;
      const x = pts[i0].x + (pts[i1].x - pts[i0].x) * frac;
      const y = pts[i0].y + (pts[i1].y - pts[i0].y) * frac;
      stepBallRoll(inst.roll, x - inst.body.position.x, y - inst.body.position.y, BALL_CONFIG.radius);
      Matter.Body.setPosition(inst.body, { x, y });
      Matter.Body.setVelocity(inst.body, { x: 0, y: 0 });
      inst.prevX = x;
      inst.prevY = y;

      // Smooth elevation scaling (1.0 <-> 1.14)
      if (ride.type === 'forgeClimb') {
        inst.elevationScale = 1.0 + 0.14 * ride.progress;
      } else {
        inst.elevationScale = 1.14 - 0.14 * ride.progress;
      }

      if (ride.progress >= 1) {
        if (ride.type === 'forgeClimb') {
          this.rampCooldownByBallId.delete(inst.body.id);
          inst.layer = 'mezzanine';
          inst.elevationScale = 1.14;
          inst.mezzStallMs = 0;
          inst.body.collisionFilter.mask = MEZZANINE_BALL_MASK;
          Matter.Body.setPosition(inst.body, { x: 224, y: 246 });
          Matter.Body.setVelocity(inst.body, { x: 2.0, y: 1.6 });
          inst.prevX = 224;
          inst.prevY = 246;
        } else if (ride.type === 'mezzanineExit') {
          inst.layer = 'main';
          inst.elevationScale = 1.0;
          inst.mezzStallMs = 0;
          inst.body.collisionFilter.mask = MAIN_BALL_MASK;
          Matter.Body.setPosition(inst.body, { x: 186, y: 392 });
          Matter.Body.setVelocity(inst.body, { x: -2.4, y: 5.8 });
          inst.prevX = 186;
          inst.prevY = 392;
        } else {
          // #2 OT Busway drops cleanly from overhead nozzle (224, 38) across ML/CL/NA/HA upper rollovers
          inst.layer = 'main';
          inst.elevationScale = 1.0;
          inst.mezzStallMs = 0;
          inst.body.collisionFilter.mask = MAIN_BALL_MASK;
          const dropX = this.skywayDropNozzlePos.x;
          const dropY = this.skywayDropNozzlePos.y;
          Matter.Body.setPosition(inst.body, { x: dropX, y: dropY });
          Matter.Body.setVelocity(inst.body, {
            x: -(2.2 + Math.random() * 3.8),
            y: 1.6 + Math.random() * 1.0,
          });
          inst.prevX = dropX;
          inst.prevY = dropY;
          this.spawnSparks(dropX, dropY, '#72D9E6', 8);
        }
        this.activeRampRides.splice(r, 1);
      }
    }
    this.syncRampRideMirror();
  }

  private stepTunnelRides(fixedDtMs: number): void {
    const pts = this.steelTunnelPoints;
    for (let i = this.activeTunnelRides.length - 1; i >= 0; i--) {
      const tr = this.activeTunnelRides[i];
      const inst = this.balls.find((b) => b.body.id === tr.ballId);
      if (!inst) {
        this.activeTunnelRides.splice(i, 1);
        continue;
      }

      tr.progress = Math.min(1, tr.progress + fixedDtMs / 540);
      const idxF = tr.progress * (pts.length - 1);
      const i0 = Math.floor(idxF);
      const i1 = Math.min(pts.length - 1, i0 + 1);
      const frac = idxF - i0;
      const x = pts[i0].x + (pts[i1].x - pts[i0].x) * frac;
      const y = pts[i0].y + (pts[i1].y - pts[i0].y) * frac;
      tr.orbX = x;
      tr.orbY = y;
      stepBallRoll(inst.roll, x - inst.body.position.x, y - inst.body.position.y, BALL_CONFIG.radius);
      Matter.Body.setPosition(inst.body, { x, y });
      Matter.Body.setVelocity(inst.body, { x: 0, y: 0 });
      inst.prevX = x;
      inst.prevY = y;

      if (tr.progress >= 1) {
        inst.layer = 'main';
        inst.elevationScale = 1.0;
        inst.mezzStallMs = 0;
        inst.body.collisionFilter.mask = MAIN_BALL_MASK;
        this.tunnelCooldownByBallId.set(inst.body.id, 2500);
        Matter.Body.setPosition(inst.body, {
          x: this.tunnelExitPos.x,
          y: this.tunnelExitPos.y,
        });
        const exitUp = this.otBusNextExitUp;
        this.otBusNextExitUp = !this.otBusNextExitUp;
        this.otBusLastExitDir = exitUp ? 'up' : 'down';
        if (exitUp) {
          Matter.Body.setVelocity(inst.body, { x: -4.2, y: -9.8 });
          this.state.popups.push({
            x: this.tunnelExitPos.x,
            y: this.tunnelExitPos.y - 14,
            text: 'BUS UP!',
            color: '#72D9E6',
            lifeMs: 850,
            maxLifeMs: 850,
          });
        } else {
          Matter.Body.setVelocity(inst.body, { x: -3.2, y: 4.8 });
        }
        inst.prevX = this.tunnelExitPos.x;
        inst.prevY = this.tunnelExitPos.y;
        this.activeTunnelRides.splice(i, 1);
        this.tunnelExitFlashMs = 500;
        this.spawnSparks(this.tunnelExitPos.x, this.tunnelExitPos.y, '#72D9E6', 10);
        this.audio.playWhirlpoolSpit();
        this.triggerHaptic(16);
        this.camera.triggerShake(1.4, 85);
        if (!this.martUnlocked && this.martPostExitCooldownMs <= 0) {
          this.martUnlocked = true;
          this.martDoorHits = 0;
          this.state.itemShopOpen = true;
          this.martFlashMs = 500;
          this.state.showBanner(
            'OT ARMORY UNLOCKED!',
            'HIT LOCKER DOOR 3X TO ENTER!',
            '#F2C94C',
            '#151A20',
            1800,
          );
        }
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
        y: seatY - pull * this.plungerMaxPullPx,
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
      y: this.plungerRestingY + 24,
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
      this.state.showBanner('BALL SAVED!', 'SCADA AUTO-LAUNCH!', '#72D9E6', '#151A20', 1600);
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
    this.activeTunnelRides = [];
    this.rampCooldownByBallId.clear();
    this.tunnelCooldownByBallId.clear();
    this.syncRampRideMirror();
    this.mezzanineOverdriveMs = 0;
    this.skywayBoss.active = false;
    this.skywayBossDeferredByCatch = false;
    this.forgeRouletteDeferred = false;
    if (this.servoCrane.phase !== 'STOWED') {
      this.resetServoCraneState();
      this.resetDropBank(false);
    }
    this.plcCoreLock.lockedBallId = null;
    this.plcCoreLock.lockFlashMs = 0;
    this.resetForgeRoulette();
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
      ballSpeed: Number(this.lastStepSpeed.toFixed(1)),
      cameraY: this.camera.cameraY,
      onRamp: this.activeRampRides.length > 0,
      inPlungerLane: this.isBallInPlungerLane(),
      tiltMeter: this.state.tiltMeter,
      isTilted: this.state.isTilted,
      phase: this.state.phase,
    };
  }

  private startSkywayBoss(): void {
    const isBonusStar = Math.random() < 0.18;
    const isVariant = this.state.rollVariant(0.15);
    this.skywayBoss = {
      active: true,
      species: isBonusStar ? 't5_19' : 't5_09',
      isVariant,
      x: 180,
      y: 392,
      vx: isBonusStar ? 78 : 66,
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
    this.audio.playMiniBossSpawn('table5');
    if (isVariant) this.audio.playVariantSparkle(0.15);
    const speciesName = TABLE5_SPECIMEN_BY_ID[this.skywayBoss.species]?.name ?? 'FROSTYGOOP';
    const title = `${isVariant ? '★ PRISMATIC ' : ''}${speciesName} BOSS!`;
    this.state.showBanner(title, 'HIT 8X FOR +25,000 PTS!', '#72D9E6', '#151A20', 2400);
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
      cap.layer = 'main';
      cap.elevationScale = 1.0;
      cap.body.collisionFilter.mask = MAIN_BALL_MASK;
      if (spitDownward) {
        const vx = (Math.random() - 0.5) * 4.5;
        Matter.Body.setVelocity(cap.body, { x: vx, y: 6.2 });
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
    const spec = this.state.table5Compendium.pickRandomEncounter();
    const alreadyCaught = this.state.table5Compendium.getEntry(spec.id).caught;
    const isVariant = this.state.rollVariant(0.1);
    this.state.table5Compendium.markSeen(spec.id);
    const durationMs = this.state.shopStore.getCaptureModeDurationMs();
    const patrol = initCatchPatrol(CATCH_PATROL_BOUNDS.table5);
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
    this.audio.playThreatEncounterStart(classifyThreatAudioTier(spec), 'table5');
    if (isVariant && alreadyCaught) this.audio.playVariantSparkle(0.12);
    const catchTitle = alreadyCaught
      ? `${isVariant ? '★ PRISMATIC ' : ''}${spec.name} APPEARED!`
      : 'WILD TABLE 5 SPECIMEN!';
    this.state.showBanner(
      catchTitle,
      'HIT 3X TO CATCH!',
      '#72D9E6',
      '#0B1017',
      2200,
    );
  }

  private stepBossAndCatchEncounters(fixedDtMs: number): void {
    const dtSec = fixedDtMs / 1000;
    const pausedForRide = this.activeRampRides.length > 0 || this.magLockHold.active;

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

    // 1. FlyerNode / 18% Rare BonusStar Final Skyway Boss
    if (this.skywayBoss.active && !this.state.upgradeModeActive) {
      const boss = this.skywayBoss;
      this.skywayBossHitCooldownMs = Math.max(0, this.skywayBossHitCooldownMs - fixedDtMs);
      boss.flashMs = Math.max(0, boss.flashMs - fixedDtMs);
      boss.recoilMs = Math.max(0, boss.recoilMs - fixedDtMs);
      boss.bobPhase += dtSec * 8.2;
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
        const bossName = TABLE5_SPECIMEN_BY_ID[boss.species]?.name ?? boss.species.toUpperCase();
        this.state.showBanner(
          `${bossName} FLED!`,
          'RIDE OT BUSWAY 3X TO SUMMON AGAIN',
          '#98AABF',
          '#151A20',
          1800,
        );
      } else if (this.skywayBossHitCooldownMs <= 0 && !pausedForRide) {
        for (const inst of this.balls) {
          if (
            inst.layer !== 'main' ||
            this.isBallRidingOrTunneling(inst.body.id) ||
            this.isBallLockedInPlcCore(inst.body.id) ||
            this.isBallHeldByServoCrane(inst.body.id)
          ) {
            continue;
          }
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
            this.spawnSparks(boss.x, boss.y, boss.species === 't5_19' ? '#F5E69A' : '#72D9E6', 10);
            this.audio.playSideBossAHit();
            if (boss.hp <= 0) {
              boss.active = false;
              const mult = boss.isVariant ? 2 : 1;
              const rewardPts = SCORE_VALUES.TABLE_BOSS_DEFEAT * mult;
              const rewardP = CREDIT_REWARDS.TABLE_BOSS_DEFEAT * mult;
              this.state.addScore(rewardPts, false, boss.x, boss.y - 10, '#F0A848');
              this.state.shopStore.addCredits(rewardP);
              if (!isStage2Specimen('table5', boss.species)) {
                this.state.table5Compendium.markCaught(boss.species, boss.isVariant);
              }
              this.state.completeChallenge('bossBreaker', boss.x, boss.y);
              this.audio.playBankClear();
              this.triggerHaptic(30);
              const bossName = TABLE5_SPECIMEN_BY_ID[boss.species]?.name ?? boss.species.toUpperCase();
              this.state.showBanner(
                `${bossName} DEFEATED!`,
                `+${rewardPts.toLocaleString('en-US')} PTS · +${rewardP.toLocaleString('en-US')}P`,
                '#F2C94C',
                '#151A20',
                2600,
              );
            } else {
              this.state.shopStore.addCredits(CREDIT_REWARDS.TABLE_BOSS_HIT);
              this.state.addScore(SCORE_VALUES.TABLE_BOSS_HIT, true, boss.x, boss.y - 16, '#72D9E6');
            }
            break;
          }
        }
      }
    }

    // 2. Wild Steel Capture Mode (full rolling wobble, universal stage odds, retry parity)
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
          stepCatchPatrol(enc, CATCH_PATROL_BOUNDS.table5, dtSec);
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
            isUnknown ? 'WILD THREAT FLED!' : `${spec.name} FLED!`,
            'RIDE UPLINK BUS 3X AGAIN',
            '#98AABF',
            '#151A20',
            1700,
          );
        } else if (this.catchHitCooldownMs <= 0 && !pausedForRide) {
          for (const inst of this.balls) {
            if (
              inst.layer !== 'main' ||
              this.isBallRidingOrTunneling(inst.body.id) ||
              this.isBallLockedInPlcCore(inst.body.id) ||
              this.isBallHeldByServoCrane(inst.body.id)
            ) {
              continue;
            }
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
              Matter.Body.setVelocity(inst.body, { x: nx * 9.6, y: Math.max(4.0, ny * 9.6) });
              this.spawnSparks(enc.x, enc.y, '#72D9E6', 8);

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
                const pts = this.state.addScore(SCORE_VALUES.CAPTURE_HIT, true, enc.x, enc.y - 14, '#72D9E6');
                this.state.reportMissionEvent('capture_or_boss', enc.x, enc.y);
                if (enc.hits === 1 && !enc.alreadyCaught) {
                  this.state.showBanner(
                    `${enc.isVariant ? '★ PRISMATIC ' : ''}${spec.name} 1/3!`,
                    `+${pts} PTS`,
                    '#72D9E6',
                    '#0B1017',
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
            const res = this.state.table5Compendium.markCaught(spec.id, enc.isVariant);
            const mult = res.isNewEntry || enc.isVariant ? 2 : 1;
            const rewardP = CREDIT_REWARDS.CAPTURE_SUCCESS * mult;
            this.state.runSpecimensCaught += 1;
            this.audio.playSpecimenCaught();
            this.triggerHaptic(28);
            this.camera.triggerShake(2.0, 140);
            this.state.catchRateBonus = 0;
            if (enc.usedMartTier4Ball) {
              this.state.guaranteedCaptureActive = false;
            }
            const pts = this.state.addScore(SCORE_VALUES.CAPTURE_SUCCESS * mult, true, enc.x, enc.y - 12, '#72D9E6');
            this.state.shopStore.addCredits(rewardP);
            this.state.completeChallenge('wildCatch', enc.x, enc.y);
            this.state.reportMissionEvent('capture_or_boss', enc.x, enc.y);
            this.state.showBanner(
              `GOTCHA! ${enc.isVariant ? '★ ' : ''}${spec.name}!`,
              res.isNewEntry ? `NEW TABLE 5 INDEX +${pts} +${rewardP}P!` : `+${pts} PTS · +${rewardP}P!`,
              '#F0A848',
              '#0B1017',
              2400,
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

  // Debug drawer compatibility hooks
  debugStartAbyssalBoss(): void {
    this.bossArena.start(
      getBossArenaConfig('table5'),
      this.state.easyMode,
      {
        baseRadius: this.state.shopStore.getCenterPinRadius(),
        kickBonus: this.state.shopStore.getCenterPinKickBonus(),
        variantOddsMult: this.state.shopStore.getVariantOddsMultiplier(),
      },
      this.state.ballColorIndex,
    );
  }
  debugStartTableBoss1Boss(): void {
    this.startSkywayBoss();
  }
  debugLaunchSkyway(): void {
    const inst = this.balls[0];
    if (!inst) return;
    this.rampCooldownByBallId.delete(inst.body.id);
    inst.layer = 'mezzanine';
    this.startRampRide(inst, 'skyway');
  }
  debugLockPlcCore(): boolean {
    if (this.plcCoreLock.lockedBallId !== null) return false;
    const inst = this.balls.find(
      (b) =>
        b.layer === 'main' &&
        !this.isBallRidingOrTunneling(b.body.id) &&
        !this.isBallHeldByServoCrane(b.body.id),
    );
    if (!inst) return false;
    this.foundryHits = 0;
    this.foundryCooldownMs = 0;
    this.triggerTable5BossFoundryScoop(inst.body);
    return this.plcCoreLock.lockedBallId !== null;
  }

  debugTriggerServoCrane(withGrab = false): void {
    for (const dt of this.dropTargets) {
      dt.isDown = true;
      dt.body.collisionFilter.mask = 0;
    }
    this.dropBankResetTimerMs = 0;
    this.servoCrane = {
      phase: withGrab ? 'CHARGING' : 'READY',
      phaseTimerMs: 0,
      readyRemainingMs: 16_000,
      extension: 1,
      swingAngle: 0,
      clawX: this.servoCraneAnchor.x - 32,
      clawY: this.servoCraneAnchor.y,
      grabbedBallId: null,
      flashMs: 600,
    };
    if (withGrab && this.balls[0]) {
      const inst = this.balls[0];
      inst.layer = 'main';
      inst.body.collisionFilter.mask = 0;
      Matter.Body.setPosition(inst.body, {
        x: this.servoCrane.clawX,
        y: this.servoCrane.clawY,
      });
      Matter.Body.setVelocity(inst.body, { x: 0, y: 0 });
      inst.prevX = this.servoCrane.clawX;
      inst.prevY = this.servoCrane.clawY;
      this.servoCrane.grabbedBallId = inst.body.id;
    }
  }

  triggerTestRampShot(): void {
    const inst = this.balls[0];
    if (!inst) return;
    this.rampCooldownByBallId.delete(inst.body.id);
    this.startRampRide(inst, 'forgeClimb');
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

  private activateForgeRoulette(): void {
    const fr = this.forgeRoulette;
    fr.phase = 'ACTIVE';
    fr.timerMs = 0;
    fr.ballCaptured = false;
    fr.capturedBallId = null;
    fr.ballDepth = 0;
    fr.rewardAwarded = false;
    fr.wheelVel = 0;
    fr.brakeUsed = false;
    fr.flashMs = 280;
    this.state.addScore(SCORE_VALUES.APEX_COMPLETE, true, fr.x, fr.y, '#F0A848');
    this.state.shopStore.addCredits(CREDIT_REWARDS.APEX_LANES_COMPLETE);
    this.state.showBanner('OT BUS VORTEX!', 'AIM CENTER HMI HUB', '#72D9E6', '#151A20', 2000);
  }

  private releaseCapturedForgeBall(eject = false): void {
    const fr = this.forgeRoulette;
    if (fr.capturedBallId === null) return;
    const inst = this.balls.find((b) => b.body.id === fr.capturedBallId);
    fr.capturedBallId = null;
    fr.ballCaptured = false;
    if (!inst) return;
    inst.layer = 'main';
    inst.elevationScale = 1.0;
    inst.body.collisionFilter.mask = MAIN_BALL_MASK;
    if (eject) {
      const dirX = Math.random() < 0.5 ? -1 : 1;
      Matter.Body.setPosition(inst.body, { x: fr.x, y: fr.y - 12 });
      Matter.Body.setVelocity(inst.body, {
        x: dirX * (2.6 + Math.random() * 1.4),
        y: -(9.8 + Math.random() * 1.4),
      });
    }
  }

  private resetForgeRoulette(): void {
    this.releaseCapturedForgeBall(false);
    const fr = this.forgeRoulette;
    fr.phase = 'IDLE';
    fr.timerMs = 0;
    fr.ballCaptured = false;
    fr.capturedBallId = null;
    fr.ballDepth = 0;
    fr.rewardAwarded = false;
    fr.wheelVel = 0;
    fr.brakeUsed = false;
    fr.flashMs = 0;
    this.rouletteCatchModeQueued = false;
    this.rouletteItemShopQueued = false;
    this.rouletteBossArenaQueued = false;
    this.rouletteEvoModeQueued = false;
    this.activeForgeRouletteOptions = FORGE_ROULETTE_OPTIONS;
  }

  private getForgeRouletteIndexForAngle(wheelAngle: number): number {
    const count = this.activeForgeRouletteOptions.length;
    const slice = (Math.PI * 2) / count;
    const twoPi = Math.PI * 2;
    const rel = (((-Math.PI / 2 - wheelAngle) % twoPi) + twoPi) % twoPi;
    return Math.floor(((rel + slice * 0.5) % twoPi) / slice) % count;
  }

  private brakeForgeRoulette(): boolean {
    const fr = this.forgeRoulette;
    if (fr.phase !== 'ROULETTE' || fr.brakeUsed) return false;
    fr.brakeUsed = true;
    fr.wheelVel *= 0.68;
    fr.flashMs = 180;
    this.audio.playRouletteTick(0.22);
    this.triggerHaptic(18);
    return true;
  }

  private stepForgeRoulette(fixedDtMs: number): void {
    const fr = this.forgeRoulette;
    if (fr.flashMs > 0) fr.flashMs = Math.max(0, fr.flashMs - fixedDtMs);

    if (
      fr.phase === 'IDLE' &&
      this.forgeRouletteDeferred &&
      !this.catchEncounter.active &&
      !this.skywayBoss.active &&
      !this.state.upgradeModeActive &&
      !this.bossArena.isActive()
    ) {
      this.forgeRouletteDeferred = false;
      this.activateForgeRoulette();
      return;
    }

    if (fr.phase === 'IDLE') return;
    if (
      fr.phase === 'ACTIVE' &&
      (this.catchEncounter.active || this.skywayBoss.active || this.state.upgradeModeActive || this.bossArena.isActive())
    ) {
      return;
    }

    fr.spinPhase += fixedDtMs * (fr.phase === 'SUCKING' ? 0.015 : fr.phase === 'SPITTING' ? -0.018 : 0.0085);
    fr.timerMs += fixedDtMs;

    if (fr.phase === 'ACTIVE') {
      if (this.state.phase !== 'PLAYING' || this.activeRampRides.length > 0 || this.magLockHold.active || this.state.isTilted) return;
      for (const inst of this.balls) {
        if (
          inst.layer !== 'main' ||
          this.isBallRidingOrTunneling(inst.body.id) ||
          this.isBallLockedInPlcCore(inst.body.id) ||
          this.isBallHeldByServoCrane(inst.body.id)
        ) {
          continue;
        }
        const b = inst.body;
        if (b.position.x > 314 && b.position.y > 190) continue;
        const dx = fr.x - b.position.x;
        const dy = fr.y - b.position.y;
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
          fr.phase = 'SUCKING';
          fr.timerMs = 0;
          fr.ballCaptured = true;
          fr.capturedBallId = b.id;
          fr.ballDepth = 0;
          fr.suckStartRadius = Math.max(10, dist);
          fr.suckStartAngle = Math.atan2(b.position.y - fr.y, b.position.x - fr.x);
          fr.flashMs = 260;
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

    const cap = this.balls.find((inst) => inst.body.id === fr.capturedBallId) ?? null;

    if (fr.phase === 'SUCKING') {
      const dur = 680;
      const frac = Math.min(1, fr.timerMs / dur);
      const ease = frac * frac;
      fr.ballDepth = frac;
      const rad = fr.suckStartRadius * (1 - ease);
      const ang = fr.suckStartAngle + frac * Math.PI * 3.8;
      if (cap) {
        const bx = fr.x + Math.cos(ang) * rad;
        const by = fr.y + Math.sin(ang) * rad;
        stepBallRoll(cap.roll, bx - cap.prevX, by - cap.prevY, BALL_CONFIG.radius);
        Matter.Body.setPosition(cap.body, { x: bx, y: by });
        Matter.Body.setVelocity(cap.body, { x: 0, y: 0 });
        cap.prevX = bx;
        cap.prevY = by;
      }
      if (fr.timerMs >= dur) {
        this.activeForgeRouletteOptions =
          getUpgradableCandidates(this.state, 'table5').length > 0
            ? [...FORGE_ROULETTE_OPTIONS, FORGE_EVO_OPTION]
            : FORGE_ROULETTE_OPTIONS;
        fr.wheelAngle = -Math.PI / 2 - Math.random() * Math.PI * 2;
        fr.wheelVel = 0.0235;
        fr.brakeUsed = false;
        fr.currentIndex = this.getForgeRouletteIndexForAngle(fr.wheelAngle);
        fr.selectedIndex = fr.currentIndex;
        fr.rewardAwarded = false;
        fr.phase = 'ROULETTE';
        fr.timerMs = 0;
        fr.flashMs = 200;
        this.audio.playRouletteTick(1);
      }
      return;
    }

    if (fr.phase === 'ROULETTE') {
      const stepScale = fixedDtMs / (1000 / 120);
      fr.wheelAngle += fr.wheelVel * fixedDtMs;
      const drag = fr.brakeUsed ? 0.9905 : 0.9938;
      fr.wheelVel *= Math.pow(drag, stepScale);
      const idx = this.getForgeRouletteIndexForAngle(fr.wheelAngle);
      if (idx !== fr.currentIndex) {
        fr.currentIndex = idx;
        this.audio.playRouletteTick(Math.min(1, fr.wheelVel / 0.022));
        this.triggerHaptic(8);
      }
      if (cap) {
        Matter.Body.setPosition(cap.body, { x: fr.x, y: fr.y });
        Matter.Body.setVelocity(cap.body, { x: 0, y: 0 });
        cap.prevX = fr.x;
        cap.prevY = fr.y;
      }
      if (fr.wheelVel <= 0.00048 || fr.timerMs >= 4200) {
        fr.wheelVel = 0;
        fr.selectedIndex = this.getForgeRouletteIndexForAngle(fr.wheelAngle);
        fr.currentIndex = fr.selectedIndex;
        fr.phase = 'REVEAL';
        fr.timerMs = 0;
        fr.flashMs = 520;
        if (!fr.rewardAwarded) {
          fr.rewardAwarded = true;
          const won = this.activeForgeRouletteOptions[fr.selectedIndex] ?? FORGE_ROULETTE_OPTIONS[0];
          const wonId: SteelRouletteBonusId = won.id;
          this.state.awardWhirlpoolRouletteBonus(wonId, fr.x, fr.y);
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

    if (fr.phase === 'REVEAL') {
      if (cap) {
        Matter.Body.setPosition(cap.body, { x: fr.x, y: fr.y });
        Matter.Body.setVelocity(cap.body, { x: 0, y: 0 });
        cap.prevX = fr.x;
        cap.prevY = fr.y;
      }
      if (fr.timerMs >= 950) {
        if (this.rouletteItemShopQueued) {
          this.releaseCapturedForgeBall(true);
          this.resetForgeRoulette();
          this.resetBottomLanes();
          this.martCooldownMs = 1500;
          this.state.itemShopOpen = true;
          this.state.phase = 'ITEM_SHOP';
          this.audio.playItemShopOpen();
          this.onOpenItemShop?.();
          return;
        }
        if (this.rouletteBossArenaQueued) {
          this.releaseCapturedForgeBall(true);
          this.resetForgeRoulette();
          this.resetBottomLanes();
          this.debugStartAbyssalBoss();
          return;
        }
        fr.phase = 'SPITTING';
        fr.timerMs = 0;
        fr.flashMs = 260;
      }
      return;
    }

    if (fr.phase === 'SPITTING') {
      const dur = 240;
      const frac = Math.min(1, fr.timerMs / dur);
      fr.ballDepth = Math.max(0, 1 - frac);
      if (cap) {
        const spitY = fr.y - frac * 10;
        stepBallRoll(cap.roll, fr.x - cap.prevX, spitY - cap.prevY, BALL_CONFIG.radius);
        Matter.Body.setPosition(cap.body, { x: fr.x, y: spitY });
        Matter.Body.setVelocity(cap.body, { x: 0, y: 0 });
        cap.prevX = fr.x;
        cap.prevY = spitY;
      }
      if (fr.timerMs >= dur) {
        const shouldStartCatch = this.rouletteCatchModeQueued;
        const shouldQueueEvo = this.rouletteEvoModeQueued;
        this.releaseCapturedForgeBall(true);
        this.audio.playWhirlpoolSpit();
        this.triggerHaptic(22);
        this.camera.triggerShake(1.8, 100);
        this.resetForgeRoulette();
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
    this.activateForgeRoulette();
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
        return [{ x: this.forgeRampEntryPos.x, y: this.forgeRampEntryPos.y, radius: 20, arrowDir: 'up' }];
      case 'skyway_ramp':
        return [{ x: this.skywayPoints[0]?.x ?? 290, y: this.skywayPoints[0]?.y ?? 218, radius: 20, arrowDir: 'up' }];
      case 'bumpers':
        return this.bumpers.map((b) => ({ x: b.x, y: b.y, radius: b.radius + 4, arrowDir: 'down' as const }));
      case 'center_pocket':
        return [
          { x: this.foundryPos.x, y: this.foundryPos.y, radius: 20, arrowDir: 'down' },
          { x: this.magLockPos.x, y: this.magLockPos.y, radius: 20, arrowDir: 'down' },
        ];
      case 'armory_door':
        return [{ x: this.lighthouseMartPos.x, y: this.lighthouseMartPos.y, radius: 22, arrowDir: 'left' }];
      case 'capture_or_boss':
        if (this.catchEncounter.active) {
          return [{ x: this.catchEncounter.x, y: this.catchEncounter.y, radius: 26, arrowDir: 'down' }];
        }
        if (this.skywayBoss.active) {
          return [{ x: this.skywayBoss.x, y: this.skywayBoss.y, radius: 26, arrowDir: 'down' }];
        }
        return [
          { x: this.foundryPos.x, y: this.foundryPos.y, radius: 22, arrowDir: 'down' },
          { x: this.skywayPoints[0]?.x ?? 290, y: this.skywayPoints[0]?.y ?? 218, radius: 20, arrowDir: 'up' },
        ];
    }
  }

  // Per-table Save/Resume persistence
  saveRunState(tableId: TableSlotId = 'table5'): void {
    if (tableId !== 'table5' || !this.state.hasActiveRunToSave()) return;
    const payload: SteelSavedRunState = {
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
      foundryHits: this.foundryHits,
      magLockCount: this.magLockCount,
      martDoorHits: this.martDoorHits,
      martUnlocked: this.martUnlocked,
      forgeRampTrips: this.forgeRampTrips,
      catchRampProgress: this.catchRampProgress,
      topLit: this.topLanes.map((l) => l.lit),
      bottomLit: this.bottomLanes.map((l) => l.lit),
      dropDown: this.dropTargets.map((d) => d.isDown),
      mezzanineCoilsLit: this.mezzanineCoils.map((c) => c.lit),
      skillShotLane: this.skillShotLane,
      powerBoostActive: this.state.powerBoostActive,
      creditBoostActive: this.state.creditBoostActive,
      guaranteedCaptureActive: this.state.guaranteedCaptureActive,
      ballSaverRemainingMs: this.state.ballSaverRemainingMs,
      runConsumablePurchases: { ...this.state.runConsumablePurchases },
      otFacilityLocked: this.otFacilityLocked,
      otBusNextExitUp: this.otBusNextExitUp,
      cptMission: this.state.mission.serialize(),
      fieldGear: this.state.serializeFieldGear(),
    };
    try {
      window.localStorage.setItem(STEEL_SAVE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage errors
    }
  }

  loadSavedRunState(tableId: TableSlotId = 'table5'): boolean {
    if (tableId !== 'table5') return false;
    try {
      const raw = window.localStorage.getItem(STEEL_SAVE_KEY);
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
        this.state.missionLog.setSelectedOtSite(this.state.mission.getState().otSiteId);
      }
      this.otFacilityLocked = safeBool(saved.otFacilityLocked, true);
      this.otBusNextExitUp = safeBool(saved.otBusNextExitUp, true);
      this.otSelectorSwitchFlashMs = 0;
      this.otSelectorLeftHeld = false;
      this.otSelectorRightHeld = false;
      syncDocumentTheme('table5', this.state.getActiveOtSiteId());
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
      this.state.skywayPipCount = safeInt(saved.skywayPipCount, 0, 2, 0);
      this.foundryHits = safeInt(saved.foundryHits, 0, 2, 0);
      this.magLockCount = safeInt(saved.magLockCount, 0, 2, 0);
      this.martDoorHits = safeInt(saved.martDoorHits, 0, 2, 0);
      this.martUnlocked = safeBool(saved.martUnlocked, false);
      this.state.itemShopOpen = this.martUnlocked;
      this.forgeRampTrips = safeInt(saved.forgeRampTrips, 0, 99_999, 0);
      this.catchRampProgress = safeInt(
        saved.catchRampProgress,
        0,
        GAME_RULES.RAMP_TRIPS_FOR_CAPTURE - 1,
        0,
      );
      const topLit = Array.isArray(saved.topLit) ? saved.topLit : [];
      const bottomLit = Array.isArray(saved.bottomLit) ? saved.bottomLit : [];
      const dropDown = Array.isArray(saved.dropDown) ? saved.dropDown : [];
      const coilsLit = Array.isArray(saved.mezzanineCoilsLit) ? saved.mezzanineCoilsLit : [];
      this.topLanes.forEach((l, i) => (l.lit = safeBool(topLit[i], false)));
      this.bottomLanes.forEach((l, i) => (l.lit = safeBool(bottomLit[i], false)));
      this.dropTargets.forEach((d, i) => {
        d.isDown = safeBool(dropDown[i], false);
        d.body.collisionFilter.mask = d.isDown ? 0 : COLLISION_CATEGORY.BALL;
      });
      this.mezzanineCoils.forEach((c, i) => {
        c.lit = safeBool(coilsLit[i], false);
        c.flashMs = 0;
      });
      this.syncHardwareMods();
      this.spawnBallInPlunger();
      return true;
    } catch {
      return false;
    }
  }

  getSavedRunSummary(tableId: TableSlotId = 'table5'): SavedRunPreview | null {
    if (tableId !== 'table5') return null;
    try {
      const raw = window.localStorage.getItem(STEEL_SAVE_KEY);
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
      window.localStorage.removeItem(STEEL_SAVE_KEY);
    } catch {
      // Ignore storage errors
    }
  }
}
