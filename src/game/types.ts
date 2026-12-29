import type Matter from 'matter-js';
import type { ThemeId } from '../config/palette';

export type GamePhase = 'READY' | 'PLAYING' | 'PAUSED' | 'ITEM_SHOP' | 'BONUS_TALLY' | 'GAME_OVER';

export type PermanentModId =
  | 'ballSaverCoil'
  | 'chargeTurbine'
  | 'autoPrimeCore'
  | 'reinforcedPin'
  | 'captureTimerMod'
  | 'soundJukebox'
  | 'creditMultiplier'
  | 'variantCharm';

export type PlayableMusicTrackId = 't1Track1' | 't1Track2' | 't1Track3' | 't1Track4';
export type MusicTrackId = PlayableMusicTrackId | 'shuffle';

export type ConsumableItemId =
  | 'chargeCell'
  | 'powerBoost'
  | 'shieldRefill'
  | 'creditBoost'
  | 'captureBeacon'
  | 'upgradeCore'
  | 'ballTierUp'
  | 'guaranteedCapture'
  | 'extraBallToken';

export interface ItemShopSaveData {
  economyVersion?: number;
  credits: number;
  mods: Record<PermanentModId, number>;
  selectedMusicTrack?: MusicTrackId;
}

export type Table1SpecimenId =
  | 't1_01' | 't1_02' | 't1_03' | 't1_04' | 't1_05' | 't1_06' | 't1_07' | 't1_08'
  | 't1_09' | 't1_10' | 't1_11' | 't1_12' | 't1_13' | 't1_14' | 't1_15' | 't1_16'
  | 't1_17' | 't1_18' | 't1_19' | 't1_20' | 't1_21' | 't1_22' | 't1_23' | 't1_24'
  | 't1_25' | 't1_26' | 't1_27' | 't1_28' | 't1_29' | 't1_30' | 't1_31';

export type SpecimenRarity = 'COMMON' | 'UNCOMMON' | 'RARE';

export interface CompendiumEntryState {
  seen: boolean;
  caught: boolean;
  caughtCount: number;
  variantCaught: boolean;
}

export interface CompendiumSaveData {
  entries: Record<Table1SpecimenId, CompendiumEntryState>;
}

export type CaptureModePhase = 'IDLE' | 'APPEARING' | 'ACTIVE' | 'WOBBLING' | 'CAUGHT' | 'FLEEING';

export interface TuningConfig {
  gravityY: number;
  flipperUpSpeedRad: number;
  bumperKickSpeed: number;
  cameraLerp: number;
}

export interface Vec2 {
  x: number;
  y: number;
}

export interface ScorePopup {
  x: number;
  y: number;
  text: string;
  color: string;
  lifeMs: number;
  maxLifeMs: number;
}

export interface AmbientParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  lifeMs: number;
  maxLifeMs: number;
}

export interface BannerMessage {
  text: string;
  subtext?: string;
  color: string;
  bgColor: string;
  lifeMs: number;
  maxLifeMs: number;
}

export interface BumperEntity {
  id: number;
  body: Matter.Body;
  x: number;
  y: number;
  radius: number;
  isUpper: boolean;
  flashMs: number;
}

export interface SlingshotEntity {
  id: number;
  side: 'left' | 'right';
  body: Matter.Body;
  vertices: Vec2[];
  kickNormal: Vec2;
  flashMs: number;
  flexMs?: number;
  chainLevel?: number;
}

export interface SideKickerEntity {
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

export interface DropTargetEntity {
  index: number;
  body: Matter.Body;
  x: number;
  y: number;
  width: number;
  height: number;
  angle: number;
  isDown: boolean;
  downAtMs?: number;
  isVariant?: boolean;
  flashMs: number;
  arcProgress: number;
}

export interface RolloverLaneEntity {
  index: number;
  label: string;
  body: Matter.Body;
  x: number;
  y: number;
  width: number;
  height: number;
  lit: boolean;
  flashMs: number;
  angleRad?: number;
  rippleMs?: number;
}

export interface TopLanePostEntity {
  index: number;
  topX: number;
  topY: number;
  botX: number;
  botY: number;
  angleRad: number;
  topRadius: number;
  botRadius: number;
}

export type BallDesignId = 'tier-1' | 'tier-2' | 'tier-3' | 'tier-4';

export interface BallColorTheme {
  id: BallDesignId;
  name: string;
  topColor: string;
  bottomColor: string;
  bottomShade: string;
  bannerColor: string;
}

export interface SpinnerEntity {
  body: Matter.Body;
  x: number;
  y: number;
  width: number;
  angleRad: number;
  angularVelocity: number;
  accumulatedHalfTurns: number;
  flashMs: number;
}

export interface FlipperEntity {
  side: 'left' | 'right';
  body: Matter.Body;
  pivotX: number;
  pivotY: number;
  length: number;
  thickness: number;
  restAngle: number;
  activeAngle: number;
  currentAngle: number;
  prevAngle?: number;
  angularVelocity: number;
  pressed: boolean;
  isVirtualOneWay?: boolean;
  phaseFlashMs?: number;
}

export interface PlungerState {
  pullRatio: number;
  visualPullRatio: number;
  springVelocity: number;
  isDragging: boolean;
  restingY: number;
  maxPullPx: number;
  blastMs: number;
  blastPower: number;
}

export interface RampPathPoint {
  x: number;
  y: number;
  halfWidth: number;
}

export interface HudSettings {
  muted: boolean;
  crtScanlines: boolean;
  motionNudgeEnabled: boolean;
  hapticsEnabled: boolean;
  theme: ThemeId;
}

export interface TelemetrySnapshot {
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
  phase: GamePhase;
}
