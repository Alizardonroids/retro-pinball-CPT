import type { ThemeId } from '../config/palette';
import { isPlainObject, safeFloat } from '../game/storageSanitizers';
import type { MusicTrackId, PlayableMusicTrackId } from '../game/types';
import {
  getTable1TrackStepIntervalMs,
  playTable1TrackPreviewSnippet,
  tickTable1AmbientStep,
} from './Table1AudioTracks';
import {
  TABLE3_MUSIC_TRACK_CATALOG,
  getTable3TrackStepIntervalMs,
  playTable3TrackPreviewSnippet,
  tickTable3AmbientStep,
  type Table3MusicTrackId,
} from './Table3AudioTracks';
import {
  TABLE4_MUSIC_TRACK_CATALOG,
  getTable4TrackStepIntervalMs,
  playTable4TrackPreviewSnippet,
  tickTable4AmbientStep,
  type Table4MusicTrackId,
} from './Table4AudioTracks';
import {
  TABLE5_MUSIC_TRACK_CATALOG,
  getTable5TrackStepIntervalMs,
  playTable5TrackPreviewSnippet,
  tickTable5AmbientStep,
  type Table5MusicTrackId,
} from './Table5AudioTracks';
import {
  TABLE2_AUDIO_TRACK_IDS,
  getTable2TrackStepIntervalMs,
  mapPlayableTrackToTable2Track,
  playTable2TrackPreviewSnippet,
  tickTable2AmbientStep,
  type Table2AudioTrackId,
} from './Table2AudioTracks';
import {
  getAdventureMusicStepIntervalMs,
  tickAdventureMusicStep,
  type AdventureMusicVoices,
} from './AdventureMusicTracks';
import {
  getBossMusicStepIntervalMs,
  tickBossMusicStep,
  type BossMusicMode,
  type BossMusicVoices,
} from './BossMusicTracks';
import {
  type FourOnFloorKickPunch,
  type GatedSnareStyle,
  type LofiVoices,
  type MoodTextureType,
  type SynthArpTimbre,
  type SynthBassStyle,
  type SynthLeadTimbre,
} from './LofiArrangement';

export type SfxCategory = 'flipper' | 'bumper' | 'point' | 'special' | 'music';

export interface SfxVolumes {
  flipper: number;
  bumper: number;
  point: number;
  special: number;
  music: number;
}

const SFX_VOLUME_STORAGE_KEY = 'retro-pinball-baseline:sfx:v1';
const FIRE_TRACK_STORAGE_KEY = 'retro-pinball-baseline:track:table2:v1';
const ELECTRIC_TRACK_STORAGE_KEY = 'retro-pinball-baseline:track:table3:v1';
const GRASS_TRACK_STORAGE_KEY = 'retro-pinball-baseline:track:table4:v1';
const STEEL_TRACK_STORAGE_KEY = 'retro-pinball-baseline:track:table5:v1';

interface TitleMedleySlot {
  readonly tableId: 'table1' | 'table2' | 'table3' | 'table4' | 'table5';
  readonly tableLabel: string;
  readonly trackName: string;
  readonly accent: string;
  readonly stepMs: number;
}

const TITLE_MEDLEY_SLOTS: readonly TitleMedleySlot[] = [
  { tableId: 'table1', tableLabel: 'TABLE 1', trackName: 'SIGNAL HORIZON', accent: '#3EC4D4', stepMs: 139 },
  { tableId: 'table2', tableLabel: 'TABLE 2', trackName: 'REDLINE PROTOCOL', accent: '#F2643B', stepMs: 136 },
  { tableId: 'table3', tableLabel: 'TABLE 3', trackName: 'VOLT CONTAINMENT', accent: '#F2C94C', stepMs: 134 },
  { tableId: 'table4', tableLabel: 'TABLE 4', trackName: 'EMERALD CITADEL', accent: '#48C26A', stepMs: 144 },
  { tableId: 'table5', tableLabel: 'TABLE 5', trackName: 'CHROME TURBINE', accent: '#9BB0C9', stepMs: 142 },
] as const;

const TITLE_MEDLEY_STEPS_PER_SLOT = 128;

export class RetroAudio {
  private ctx: AudioContext | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private masterGain: GainNode | null = null;
  private musicBusGain: GainNode | null = null;
  private bossMusicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private categoryBusGains: Record<Exclude<SfxCategory, 'music'>, GainNode | null> = {
    flipper: null,
    bumper: null,
    point: null,
    special: null,
  };
  private routingProbe: ((category: SfxCategory, method: string) => void) | null = null;
  private activeProbeMethod = '';
  private bossDuckResetTimer: ReturnType<typeof setTimeout> | null = null;
  private musicEchoInput: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private muted = false;
  private appBackgrounded = false;
  private theme: ThemeId = 'table1';
  private lastSpinnerTickMs = 0;
  private lastFireIgnitionMs = 0;
  private sfxVolumes: SfxVolumes = { flipper: 1, bumper: 1, point: 1, special: 1, music: 1 };
  private catchMusicTimer: ReturnType<typeof setInterval> | null = null;
  private catchMusicStep = 0;
  private catchMusicUrgent = false;
  private musicPaused = false;
  private ambientMusicTimer: ReturnType<typeof setInterval> | null = null;
  private ambientMusicStep = 0;
  private ambientDucked = false;
  private itemShopMusicTimer: ReturnType<typeof setInterval> | null = null;
  private itemShopMusicStep = 0;
  private bossMusicTimer: ReturnType<typeof setInterval> | null = null;
  private bossMusicStep = 0;
  private bossMusicMode: BossMusicMode = 'main';
  private bossMusicEnraged = false;
  private titleMusicTimer: ReturnType<typeof setTimeout> | null = null;
  private titleMusicStep = 0;
  private titleMedleyIndex = 0;
  private titleMedleyStepInSlot = 0;
  private titleMusicRequested = false;
  private unlockedAtMs = -Infinity;
  private musicSelection: MusicTrackId = 't1Track1';
  private activePlayableTrack: PlayableMusicTrackId = 't1Track1';
  private fireMusicSelection: Table2AudioTrackId | 'shuffle' = 'emberLounge';
  private activeFireTrack: Table2AudioTrackId = 'emberLounge';
  private electricMusicSelection: Table3MusicTrackId | 'shuffle' = 'spark-lounge';
  private activeElectricTrack: Table3MusicTrackId = 'spark-lounge';
  private unlockedElectricTracks: Table3MusicTrackId[] = ['spark-lounge'];
  private grassMusicSelection: Table4MusicTrackId | 'shuffle' = 'canopy-lounge';
  private activeGrassTrack: Table4MusicTrackId = 'canopy-lounge';
  private unlockedGrassTracks: Table4MusicTrackId[] = ['canopy-lounge'];
  private steelMusicSelection: Table5MusicTrackId | 'shuffle' = 'forge-lounge';
  private activeSteelTrack: Table5MusicTrackId = 'forge-lounge';
  private unlockedSteelTracks: Table5MusicTrackId[] = ['forge-lounge'];
  private fireTrackOverride = false;
  private unlockedMusicTracks: PlayableMusicTrackId[] = ['t1Track1'];
  private unlockedFireTracks: Table2AudioTrackId[] = ['emberLounge'];

  constructor() {
    this.sfxVolumes = this.loadSfxVolumes();
    this.loadFireTrackSelection();
    this.loadTableTrackSelections();
  }

  private loadTableTrackSelections(): void {
    try {
      const eRaw = window.localStorage.getItem(ELECTRIC_TRACK_STORAGE_KEY);
      if (eRaw === 'shuffle' || TABLE3_MUSIC_TRACK_CATALOG.some((t) => t.id === eRaw)) {
        this.electricMusicSelection = eRaw as Table3MusicTrackId | 'shuffle';
        if (eRaw !== 'shuffle') this.activeElectricTrack = eRaw as Table3MusicTrackId;
      }
      const gRaw = window.localStorage.getItem(GRASS_TRACK_STORAGE_KEY);
      if (gRaw === 'shuffle' || TABLE4_MUSIC_TRACK_CATALOG.some((t) => t.id === gRaw)) {
        this.grassMusicSelection = gRaw as Table4MusicTrackId | 'shuffle';
        if (gRaw !== 'shuffle') this.activeGrassTrack = gRaw as Table4MusicTrackId;
      }
      const sRaw = window.localStorage.getItem(STEEL_TRACK_STORAGE_KEY);
      if (sRaw === 'shuffle' || TABLE5_MUSIC_TRACK_CATALOG.some((t) => t.id === sRaw)) {
        this.steelMusicSelection = sRaw as Table5MusicTrackId | 'shuffle';
        if (sRaw !== 'shuffle') this.activeSteelTrack = sRaw as Table5MusicTrackId;
      }
    } catch {
      // Ignore storage errors
    }
  }

  private loadFireTrackSelection(): void {
    try {
      const raw = window.localStorage.getItem(FIRE_TRACK_STORAGE_KEY);
      if (raw === 'shuffle' || (raw && (TABLE2_AUDIO_TRACK_IDS as readonly string[]).includes(raw))) {
        this.fireMusicSelection = raw as Table2AudioTrackId | 'shuffle';
        this.fireTrackOverride = true;
        if (raw !== 'shuffle') {
          this.activeFireTrack = raw as Table2AudioTrackId;
        }
      }
    } catch {
      // Ignore storage errors
    }
  }

  private saveFireTrackSelection(): void {
    try {
      window.localStorage.setItem(FIRE_TRACK_STORAGE_KEY, this.fireMusicSelection);
    } catch {
      // Ignore storage quota errors
    }
  }

  private loadSfxVolumes(): SfxVolumes {
    const def: SfxVolumes = { flipper: 1, bumper: 1, point: 1, special: 1, music: 1 };
    try {
      const raw = window.localStorage.getItem(SFX_VOLUME_STORAGE_KEY);
      if (!raw) return def;
      const parsed: unknown = JSON.parse(raw);
      if (!isPlainObject(parsed)) return def;
      return {
        flipper: safeFloat(parsed.flipper, 0, 1, 1),
        bumper: safeFloat(parsed.bumper, 0, 1, 1),
        point: safeFloat(parsed.point, 0, 1, 1),
        special: safeFloat(parsed.special, 0, 1, 1),
        music: safeFloat(parsed.music, 0, 1, 1),
      };
    } catch {
      return def;
    }
  }

  private saveSfxVolumes(): void {
    try {
      window.localStorage.setItem(SFX_VOLUME_STORAGE_KEY, JSON.stringify(this.sfxVolumes));
    } catch {
      // Ignore storage quota errors
    }
  }

  getSfxVolume(category: SfxCategory): number {
    return this.sfxVolumes[category];
  }

  getSfxVolumes(): SfxVolumes {
    return { ...this.sfxVolumes };
  }

  setSfxVolume(category: SfxCategory, value: number): void {
    const clamped = Math.max(0, Math.min(1, Number.isFinite(value) ? value : 1));
    this.sfxVolumes[category] = clamped;
    this.syncBusGain(category);
    this.saveSfxVolumes();
  }

  resetSfxVolumes(): void {
    this.sfxVolumes = { flipper: 1, bumper: 1, point: 1, special: 1, music: 1 };
    this.syncBusGain('music');
    this.syncBusGain('special');
    this.syncBusGain('flipper');
    this.syncBusGain('bumper');
    this.syncBusGain('point');
    this.saveSfxVolumes();
  }

  private syncBusGain(category: SfxCategory): void {
    if (!this.ctx) return;
    const target = this.sfxVolumes[category];
    const node = category === 'music' ? this.musicBusGain : this.categoryBusGains[category];
    if (node) {
      node.gain.setTargetAtTime(target, this.ctx.currentTime, 0.015);
    }
  }

  private getBusForCategory(category: SfxCategory | undefined, fallback: AudioNode): AudioNode {
    const cat: SfxCategory = category ?? 'special';
    if (cat === 'music') return this.musicBusGain ?? fallback;
    return this.categoryBusGains[cat] ?? this.sfxGain ?? fallback;
  }

  /**
   * Self-audit verifying that every Special SFX method routes exclusively through the
   * 'special' bus (never 'music', 'point', 'bumper', or 'flipper'). Safe: restores user volumes.
   */
  auditSpecialSfxRouting(): {
    passed: boolean;
    totalMethods: number;
    specialEventsWithMusicZero: number;
    leakedEventsWithSpecialZero: number;
    leaks: string[];
    busGainsAfterRestore: SfxVolumes;
  } {
    const saved = this.getSfxVolumes();
    const specialMethods: Array<[string, () => void]> = [
      ['playHydroJetBoost(ascent)', () => this.playHydroJetBoost('ascent')],
      ['playNudge', () => this.playNudge()],
      ['playTilt', () => this.playTilt()],
      ['playPlungerLaunch', () => this.playPlungerLaunch(0.7)],
      ['playBallSaved', () => this.playBallSaved()],
      ['playBallLost', () => this.playBallLost(false)],
      ['playElectricChargeFull', () => this.playElectricChargeFull()],
      ['playElectricKickback', () => this.playElectricKickback()],
      ['playItemShopOpen', () => this.playItemShopOpen()],
      ['playItemShopEnter', () => this.playItemShopEnter()],
      ['playItemShopBuy', () => this.playItemShopBuy()],
      ['playCaveEnter', () => this.playCaveEnter()],
      ['playCaveTargetPush', () => this.playCaveTargetPush()],
      ['playSideBossARoar', () => this.playSideBossARoar()],
      ['playSideBossAHit', () => this.playSideBossAHit()],
      ['playBoss1CoreEmerge', () => this.playBoss1CoreEmerge()],
      ['playWhirlpoolSuck', () => this.playWhirlpoolSuck()],
      ['playRouletteTick', () => this.playRouletteTick(0.6)],
      ['playRouletteWin', () => this.playRouletteWin()],
      ['playWhirlpoolSpit', () => this.playWhirlpoolSpit()],
      ['playMiniBossAEmerge', () => this.playMiniBossAEmerge()],
      ['playVariantSparkle', () => this.playVariantSparkle(0)],
      ['playCatchModeStart', () => this.playCatchModeStart()],
      ['playPinballWobble', () => this.playPinballWobble()],
      ['playSpecimenCaught', () => this.playSpecimenCaught()],
      ['playSpecimenBrokeFree', () => this.playSpecimenBrokeFree()],
      ['playFrenzyTargetChomp', () => this.playFrenzyTargetChomp()],
      ['playFrenzyTargetSpit', () => this.playFrenzyTargetSpit()],
      ['playCannonFuse', () => this.playCannonFuse()],
      ['playCannonFire', () => this.playCannonFire()],
      ['playGameStart', () => this.playGameStart()],
      ['playSkywayLaunch', () => this.playSkywayLaunch()],
      ['playRescueBoostFire', () => this.playRescueBoostFire()],
      ['playRescueBoostImpact', () => this.playRescueBoostImpact()],
      ['playAbyssalWarp', () => this.playAbyssalWarp()],
      ['playPillarShatter', () => this.playPillarShatter()],
      ['playPowerSlamTelegraph', () => this.playPowerSlamTelegraph()],
      ['playPowerSlamSlam', () => this.playPowerSlamSlam()],
      ['playTableBoss1Emerge', () => this.playTableBoss1Emerge()],
      ['playTableBoss1Shot', () => this.playTableBoss1Shot()],
      ['playTableBoss1Repel', () => this.playTableBoss1Repel()],
      ['playTableBoss1Hit', () => this.playTableBoss1Hit()],
      ['playTableBoss1Victory', () => this.playTableBoss1Victory()],
      ['playElectricCapacitorStep', () => this.playElectricCapacitorStep(2)],
      ['playElectricSweepSnap', () => this.playElectricSweepSnap()],
      ['playBossUpgradeCue', () => this.playBossUpgradeCue()],
      ['playElectricBossHit', () => this.playElectricBossHit(true)],
      ['playBossDefeatCue', () => this.playBossDefeatCue()],
      ['playXpOrbCollect', () => this.playXpOrbCollect(1)],
      ['playUpgradeFanfare', () => this.playUpgradeFanfare()],
      ['playAchievementUnlock', () => this.playAchievementUnlock('gold')],
    ];

    const leaks: string[] = [];
    let specialEventsWithMusicZero = 0;
    let leakedEventsWithSpecialZero = 0;
    const prevMuted = this.muted;
    this.muted = true; // Probe routing silently without emitting audible bursts

    // Pass 1: music=0, flipper=0, bumper=0, point=0, special=1
    this.sfxVolumes = { music: 0, flipper: 0, bumper: 0, point: 0, special: 1 };
    this.routingProbe = (cat, method) => {
      if (cat === 'special') {
        specialEventsWithMusicZero += 1;
      } else {
        leaks.push(`Pass1 ${method} -> ${cat}`);
      }
    };
    for (const [name, fn] of specialMethods) {
      this.activeProbeMethod = name;
      const before = specialEventsWithMusicZero;
      fn();
      if (specialEventsWithMusicZero === before) {
        leaks.push(`Pass1 ${name} emitted 0 special events`);
      }
    }

    // Pass 2: music=1, flipper=1, bumper=1, point=1, special=0
    this.sfxVolumes = { music: 1, flipper: 1, bumper: 1, point: 1, special: 0 };
    this.routingProbe = (cat, method) => {
      leakedEventsWithSpecialZero += 1;
      leaks.push(`Pass2 ${method} leaked to ${cat}`);
    };
    for (const [name, fn] of specialMethods) {
      this.activeProbeMethod = name;
      fn();
    }

    this.routingProbe = null;
    this.activeProbeMethod = '';
    this.muted = prevMuted;
    this.sfxVolumes = { ...saved };
    this.syncBusGain('music');
    this.syncBusGain('special');
    this.syncBusGain('flipper');
    this.syncBusGain('bumper');
    this.syncBusGain('point');

    return {
      passed: leaks.length === 0 && leakedEventsWithSpecialZero === 0 && specialEventsWithMusicZero > 0,
      totalMethods: specialMethods.length,
      specialEventsWithMusicZero,
      leakedEventsWithSpecialZero,
      leaks,
      busGainsAfterRestore: this.getSfxVolumes(),
    };
  }

  playSfxPreview(category: SfxCategory): void {
    this.unlock();
    if (category === 'flipper') {
      this.playFlipperUp();
    } else if (category === 'bumper') {
      this.playPopBumper();
    } else if (category === 'special') {
      this.playVariantSparkle(0);
    } else if (category === 'music') {
      // Gentle 2-note underwater chime preview scaled by music volume
      this.playToneSweep('sine', 523.25, 528, 0.14, 0.12, 0, 'music', 0.6);
      this.playToneSweep('sine', 659.25, 666, 0.18, 0.12, 0.12, 'music', 0.65);
    } else {
      this.playTopLaneLit(2);
    }
  }

  private getCategoryScale(category?: SfxCategory): number {
    // Route all uncategorized special events (MiniBossA, SideBossA, Roulette, Catch, Boss, Drain, etc.)
    // through the dedicated 'special' volume channel so every sound in the game is adjustable.
    return this.sfxVolumes[category ?? 'special'];
  }

  setTheme(theme: ThemeId): void {
    const prev = this.theme;
    this.theme = theme;
    if (prev !== theme && this.ambientMusicTimer !== null) {
      this.restartAmbientTimer();
    }
  }

  isMuted(): boolean {
    return this.muted;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.72, this.ctx.currentTime, 0.01);
    }
  }

  toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  unlock(): void {
    const wasRunning = Boolean(this.ctx && this.ctx.state === 'running');
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;

      this.ctx = new AudioCtx();
      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -14;
      this.compressor.knee.value = 12;
      this.compressor.ratio.value = 8;
      this.compressor.attack.value = 0.003;
      this.compressor.release.value = 0.12;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.72;

      this.compressor.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      // Dedicated real-time per-category sub-mix buses for instant slider response & boss ducking
      this.musicBusGain = this.ctx.createGain();
      this.musicBusGain.gain.value = this.sfxVolumes.music;
      this.musicBusGain.connect(this.compressor);

      this.bossMusicGain = this.ctx.createGain();
      this.bossMusicGain.gain.value = 1;
      this.bossMusicGain.connect(this.musicBusGain);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = 1;
      this.sfxGain.connect(this.compressor);

      (['flipper', 'bumper', 'point', 'special'] as const).forEach((cat) => {
        const g = this.ctx!.createGain();
        g.gain.value = this.sfxVolumes[cat];
        g.connect(this.sfxGain!);
        this.categoryBusGains[cat] = g;
      });

      // Shared warm VHS filtered tape-delay FX send bus for synth pads, brass, arps, and leads
      this.musicEchoInput = this.ctx.createGain();
      this.musicEchoInput.gain.value = 1;
      const delay = this.ctx.createDelay(1.0);
      delay.delayTime.value = 0.28;
      const echoFilter = this.ctx.createBiquadFilter();
      echoFilter.type = 'lowpass';
      echoFilter.frequency.value = 1350;
      echoFilter.Q.value = 0.7;
      const feedback = this.ctx.createGain();
      feedback.gain.value = 0.26;
      const wet = this.ctx.createGain();
      wet.gain.value = 0.24;

      this.musicEchoInput.connect(delay);
      delay.connect(echoFilter);
      echoFilter.connect(feedback);
      feedback.connect(delay);
      echoFilter.connect(wet);
      wet.connect(this.musicBusGain);

      this.noiseBuffer = this.createNoiseBuffer(this.ctx);
    }

    if (this.ctx.state === 'running' && !wasRunning) {
      this.unlockedAtMs = performance.now();
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx
        .resume()
        .then(() => {
          this.unlockedAtMs = performance.now();
          if (this.titleMusicRequested && !this.muted && !this.appBackgrounded) {
            this.tickTitleMusicNow();
          }
        })
        .catch(() => {});
    }
    // Automatically begin Title Music (if on Title Screen) or calm underwater ambient music once Web Audio is unlocked
    if (this.titleMusicRequested) {
      if (!this.titleMusicTimer) this.startTitleMusic();
    } else if (!this.ambientMusicTimer) {
      this.startAmbientMusic();
    }
  }

  isAudioUnlocked(): boolean {
    return Boolean(this.ctx && this.ctx.state === 'running');
  }

  getUnlockedAtMs(): number {
    return this.unlockedAtMs;
  }

  getTitleMedleyNowPlaying(): {
    tableId: 'table1' | 'table2' | 'table3' | 'table4' | 'table5';
    tableLabel: string;
    trackName: string;
    accent: string;
  } {
    const slot = TITLE_MEDLEY_SLOTS[this.titleMedleyIndex] ?? TITLE_MEDLEY_SLOTS[0];
    return {
      tableId: slot.tableId,
      tableLabel: slot.tableLabel,
      trackName: slot.trackName,
      accent: slot.accent,
    };
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * 0.5);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  setBackgroundSuspended(suspended: boolean): void {
    this.appBackgrounded = suspended;
    if (!this.ctx) return;
    if (suspended) {
      if (this.ctx.state === 'running' && typeof this.ctx.suspend === 'function') {
        void this.ctx.suspend().catch(() => {});
      }
    } else if (!this.muted) {
      if (this.ctx.state === 'suspended' && typeof this.ctx.resume === 'function') {
        void this.ctx.resume().catch(() => {});
      }
    }
  }

  isBackgroundSuspended(): boolean {
    return this.appBackgrounded;
  }

  private getReadyNodes(): { ctx: AudioContext; out: DynamicsCompressorNode; baseOffsetSec: number } | null {
    if (this.muted || this.appBackgrounded) return null;
    if (!this.ctx || !this.compressor) {
      this.unlock();
    }
    if (!this.ctx || !this.compressor) return null;
    let baseOffsetSec = 0;
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
      baseOffsetSec = 0.025;
    }
    return { ctx: this.ctx, out: this.compressor, baseOffsetSec };
  }

  private playToneSweep(
    type: OscillatorType,
    startFreq: number,
    endFreq: number,
    durationSec: number,
    peakGain: number,
    startOffsetSec = 0,
    category?: SfxCategory,
    sustainHoldRatio = 0,
  ): void {
    const resolvedCategory: SfxCategory = category ?? 'special';
    const scale = this.getCategoryScale(resolvedCategory);
    if (scale <= 0.0005) return;
    if (this.routingProbe) {
      this.routingProbe(resolvedCategory, this.activeProbeMethod);
      return;
    }
    const ready = this.getReadyNodes();
    if (!ready) return;
    const { ctx, out, baseOffsetSec } = ready;

    const t0 = ctx.currentTime + baseOffsetSec + startOffsetSec;
    const t1 = t0 + durationSec;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(startFreq, t0);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t1);

    const attackEnd = Math.min(t1 - 0.004, t0 + 0.005);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(peakGain, attackEnd);
    if (sustainHoldRatio > 0) {
      const holdEnd = Math.max(attackEnd + 0.002, t0 + durationSec * Math.min(0.82, sustainHoldRatio));
      gain.gain.linearRampToValueAtTime(peakGain * 0.82, holdEnd);
    }
    gain.gain.exponentialRampToValueAtTime(0.0001, t1);

    osc.connect(gain);
    gain.connect(this.getBusForCategory(resolvedCategory, out));
    osc.start(t0);
    osc.stop(t1 + 0.01);
  }

  private playNoiseBurst(
    durationSec: number,
    peakGain: number,
    bandpassFreq?: number,
    bandpassQ = 1.6,
    category?: SfxCategory,
    startOffsetSec = 0,
  ): void {
    const resolvedCategory: SfxCategory = category ?? 'special';
    const scale = this.getCategoryScale(resolvedCategory);
    if (scale <= 0.0005) return;
    if (this.routingProbe) {
      this.routingProbe(resolvedCategory, this.activeProbeMethod);
      return;
    }
    const ready = this.getReadyNodes();
    if (!ready || !this.noiseBuffer) return;
    const { ctx, out, baseOffsetSec } = ready;

    const t0 = ctx.currentTime + baseOffsetSec + startOffsetSec;
    const t1 = t0 + durationSec;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const gain = ctx.createGain();
    if (baseOffsetSec + startOffsetSec > 0) {
      gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    }
    gain.gain.setValueAtTime(peakGain, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t1);

    if (bandpassFreq !== undefined) {
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(bandpassFreq, t0);
      filter.Q.setValueAtTime(bandpassQ, t0);
      src.connect(filter);
      filter.connect(gain);
    } else {
      src.connect(gain);
    }

    gain.connect(this.getBusForCategory(resolvedCategory, out));
    src.start(t0);
    src.stop(t1 + 0.01);
  }

  playFlipperUp(): void {
    // square (140Hz -> 70Hz, 40ms) + 25ms band-passed noise
    this.playToneSweep('square', 140, 70, 0.04, 0.22, 0, 'flipper');
    this.playNoiseBurst(0.025, 0.24, 1500, 1.8, 'flipper');
  }

  playFlipperDown(): void {
    // square (95Hz -> 50Hz, 40ms) + 25ms band-passed noise
    this.playToneSweep('square', 95, 50, 0.04, 0.16, 0, 'flipper');
    this.playNoiseBurst(0.025, 0.16, 950, 1.6, 'flipper');
  }

  playPopBumper(): void {
    if (this.theme === 'table1') {
      // Bubbly upward liquid pop bloop + soft splash burst
      this.playToneSweep('sine', 210, 560, 0.085, 0.34, 0, 'bumper');
      this.playToneSweep('triangle', 320, 640, 0.055, 0.16, 0.02, 'bumper');
      this.playNoiseBurst(0.028, 0.18, 1750, 2.2, 'bumper');
      return;
    }
    // triangle (280Hz -> 85Hz, 90ms) + 18ms noise burst
    this.playToneSweep('triangle', 280, 85, 0.09, 0.36, 0, 'bumper');
    this.playNoiseBurst(0.018, 0.28, undefined, 1.6, 'bumper');
  }

  playSlingshot(): void {
    if (this.theme === 'table1') {
      // Crisp droplet rebound blip
      this.playToneSweep('sine', 340, 590, 0.065, 0.28, 0, 'bumper');
      return;
    }
    // triangle (420Hz -> 150Hz, 70ms)
    this.playToneSweep('triangle', 420, 150, 0.07, 0.3, 0, 'bumper');
  }

  playSpinnerTick(speedNormalized: number, tableId?: ThemeId): void {
    // Table-aware spinner audio: Table 2 plays a 55ms-throttled crackling flame-wheel whoosh;
    // Table 1 plays a 35ms-throttled sine chirp; all other tables keep the 35ms square tick.
    const activeTheme = tableId ?? this.theme;
    const now = performance.now();
    const clamped = Math.max(0, Math.min(1, Number.isFinite(speedNormalized) ? speedNormalized : 0));

    if (activeTheme === 'table2') {
      if (now - this.lastSpinnerTickMs < 55) return;
      this.lastSpinnerTickMs = now;
      this.playFireSpinnerFlame(clamped, false);
      return;
    }

    if (now - this.lastSpinnerTickMs < 35) return;
    this.lastSpinnerTickMs = now;

    if (activeTheme === 'table1') {
      const freq = 620 + clamped * 440;
      this.playToneSweep('sine', freq, freq * 1.18, 0.022, 0.2, 0, 'point');
      return;
    }
    const freq = 750 + clamped * 350;
    this.playToneSweep('square', freq, freq * 0.94, 0.018, 0.18, 0, 'point');
  }

  playSpinnerContact(speedNormalized: number, tableId?: ThemeId): void {
    const activeTheme = tableId ?? this.theme;
    if (activeTheme !== 'table2') return;

    const now = performance.now();
    if (now - this.lastFireIgnitionMs < 120) return;
    this.lastFireIgnitionMs = now;
    // Prevent an immediate half-turn tick ~20ms later from stacking on top of the ignition flare.
    this.lastSpinnerTickMs = now;

    const clamped = Math.max(0, Math.min(1, Number.isFinite(speedNormalized) ? speedNormalized : 0.5));
    this.playFireSpinnerFlame(clamped, true);
  }

  private playFireSpinnerFlame(speedNormalized: number, isIgnition: boolean): void {
    const volScale = this.getCategoryScale('point');
    if (volScale <= 0.0005) return;
    if (this.routingProbe) {
      this.routingProbe('point', this.activeProbeMethod);
      return;
    }
    const ready = this.getReadyNodes();
    if (!ready || !this.noiseBuffer) return;

    const { ctx, out, baseOffsetSec } = ready;
    const pointBus = this.getBusForCategory('point', out);
    const t0 = ctx.currentTime + baseOffsetSec;
    const clamped = Math.max(0, Math.min(1, speedNormalized));
    const speedGainScale = isIgnition ? 0.78 + clamped * 0.22 : 0.58 + clamped * 0.34;
    const pickNoiseOffset = (dur: number): number =>
      Math.random() * Math.max(0.01, this.noiseBuffer!.duration - dur - 0.02);

    // Layer 1: Swept bandpass-filtered noise flame whoosh
    const whooshDur = isIgnition ? 0.095 + clamped * 0.03 : 0.055 + clamped * 0.02;
    const whooshSrc = ctx.createBufferSource();
    whooshSrc.buffer = this.noiseBuffer;

    const whooshFilter = ctx.createBiquadFilter();
    whooshFilter.type = 'bandpass';
    whooshFilter.Q.setValueAtTime(isIgnition ? 1.05 : 1.35, t0);
    const startCut = (isIgnition ? 360 : 480) + clamped * 380;
    const peakCut = (isIgnition ? 1150 : 980) + clamped * 620;
    const endCut = Math.max(180, startCut * 0.72);
    whooshFilter.frequency.setValueAtTime(startCut, t0);
    whooshFilter.frequency.exponentialRampToValueAtTime(peakCut, t0 + whooshDur * 0.32);
    whooshFilter.frequency.exponentialRampToValueAtTime(endCut, t0 + whooshDur);

    const whooshGain = ctx.createGain();
    const whooshPeak = (isIgnition ? 0.165 : 0.115) * speedGainScale;
    whooshGain.gain.setValueAtTime(0.0001, t0);
    whooshGain.gain.linearRampToValueAtTime(whooshPeak, t0 + (isIgnition ? 0.012 : 0.007));
    whooshGain.gain.exponentialRampToValueAtTime(0.0001, t0 + whooshDur);

    whooshSrc.connect(whooshFilter);
    whooshFilter.connect(whooshGain);
    whooshGain.connect(pointBus);
    whooshSrc.start(t0, pickNoiseOffset(whooshDur), whooshDur + 0.015);

    // Layer 2: Warm low/mid LP-filtered triangle flame body sweep
    const bodyDur = isIgnition ? 0.088 : 0.048 + clamped * 0.018;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    const f0 = (isIgnition ? 145 : 175) + clamped * 95;
    const fPeak = f0 * (isIgnition ? 1.58 : 1.28 + clamped * 0.18);
    const fEnd = Math.max(65, f0 * 0.74);
    osc.frequency.setValueAtTime(f0, t0);
    osc.frequency.exponentialRampToValueAtTime(fPeak, t0 + bodyDur * 0.3);
    osc.frequency.exponentialRampToValueAtTime(fEnd, t0 + bodyDur);

    const bodyLp = ctx.createBiquadFilter();
    bodyLp.type = 'lowpass';
    bodyLp.frequency.setValueAtTime(760 + clamped * 440, t0);
    bodyLp.Q.setValueAtTime(0.7, t0);

    const bodyGain = ctx.createGain();
    const bodyPeak = (isIgnition ? 0.115 : 0.075) * speedGainScale;
    bodyGain.gain.setValueAtTime(0.0001, t0);
    bodyGain.gain.linearRampToValueAtTime(bodyPeak, t0 + 0.006);
    bodyGain.gain.exponentialRampToValueAtTime(0.0001, t0 + bodyDur);

    osc.connect(bodyLp);
    bodyLp.connect(bodyGain);
    bodyGain.connect(pointBus);
    osc.start(t0);
    osc.stop(t0 + bodyDur + 0.01);

    // Layer 3: Crisp high-bandpass ember crackle pop
    const crackleT0 = t0 + (isIgnition ? 0.014 : 0.005 + Math.random() * 0.012);
    const crackleDur = 0.016 + Math.random() * 0.01;
    const crackleSrc = ctx.createBufferSource();
    crackleSrc.buffer = this.noiseBuffer;

    const crackleFilter = ctx.createBiquadFilter();
    crackleFilter.type = 'bandpass';
    const crackleFreq = Math.max(1200, 2300 + clamped * 1100 + (Math.random() - 0.5) * 450);
    crackleFilter.frequency.setValueAtTime(crackleFreq, crackleT0);
    crackleFilter.Q.setValueAtTime(3.2, crackleT0);

    const crackleGain = ctx.createGain();
    const cracklePeak = (isIgnition ? 0.095 : 0.068) * speedGainScale;
    crackleGain.gain.setValueAtTime(0.0001, crackleT0);
    crackleGain.gain.linearRampToValueAtTime(cracklePeak, crackleT0 + 0.002);
    crackleGain.gain.exponentialRampToValueAtTime(0.0001, crackleT0 + crackleDur);

    crackleSrc.connect(crackleFilter);
    crackleFilter.connect(crackleGain);
    crackleGain.connect(pointBus);
    crackleSrc.start(crackleT0, pickNoiseOffset(crackleDur), crackleDur + 0.01);
  }

  playDropTargetHit(): void {
    if (this.theme === 'table1') {
      // Liquid shell plink
      this.playToneSweep('sine', 520, 780, 0.065, 0.26, 0, 'point');
      return;
    }
    // square (660Hz -> 440Hz, 60ms)
    this.playToneSweep('square', 660, 440, 0.06, 0.24, 0, 'point');
  }

  playPirateShipHit(): void {
    // Hollow wooden ship-hull thump + gleaming pirate gold coin clink
    this.playToneSweep('triangle', 165, 76, 0.085, 0.3, 0, 'point');
    this.playNoiseBurst(0.032, 0.22, 920, 1.5, 'point');
    this.playToneSweep('square', 1174.66, 1567.98, 0.055, 0.16, 0.03, 'point');
    this.playToneSweep('sine', 1567.98, 1620, 0.09, 0.2, 0.075, 'point');
  }

  playBankClear(): void {
    if (this.theme === 'table1') {
      // Sparkling aqua triad (C5 -> E5 -> G5 -> C6)
      this.playToneSweep('sine', 523.25, 540, 0.07, 0.25, 0, 'point');
      this.playToneSweep('sine', 659.25, 680, 0.07, 0.25, 0.065, 'point');
      this.playToneSweep('sine', 783.99, 810, 0.08, 0.26, 0.13, 'point');
      this.playToneSweep('triangle', 1046.5, 1080, 0.12, 0.22, 0.195, 'point');
      return;
    }
    // square arpeggio (C5 -> E5 -> G5, 70ms each)
    this.playToneSweep('square', 523.25, 523.25, 0.07, 0.24, 0, 'point');
    this.playToneSweep('square', 659.25, 659.25, 0.07, 0.24, 0.07, 'point');
    this.playToneSweep('square', 783.99, 783.99, 0.085, 0.26, 0.14, 'point');
  }

  playHydroJetBoost(tube: 'ascent' | 'branch' | 'descent'): void {
    if (this.theme === 'table1') {
      if (tube === 'ascent') {
        // Pressurized upward hydro-jet boost whoosh + rising liquid surge
        this.playNoiseBurst(0.28, 0.3, 1350, 1.15, 'special');
        this.playToneSweep('sine', 230, 740, 0.24, 0.28, 0, 'special', 0.55);
        this.playToneSweep('triangle', 350, 980, 0.2, 0.18, 0.03, 'special', 0.5);
        return;
      }
      if (tube === 'branch') {
        // Sleek high-pressure curved branch jet zipping into the Pirate Ship
        this.playNoiseBurst(0.24, 0.28, 1700, 1.3, 'special');
        this.playToneSweep('sine', 360, 1060, 0.2, 0.26, 0, 'special', 0.55);
        this.playToneSweep('triangle', 540, 1280, 0.16, 0.16, 0.025, 'special', 0.5);
        return;
      }
      // Descent Hydro Tube: rushing downward water-chute hydro boost
      this.playNoiseBurst(0.3, 0.32, 1200, 1.1, 'special');
      this.playToneSweep('sine', 700, 260, 0.26, 0.28, 0, 'special', 0.55);
      this.playToneSweep('triangle', 460, 840, 0.18, 0.16, 0.04, 'special', 0.5);
      return;
    }
    // Classic theme: crisp retro rail-boost synth whoosh
    const startF = tube === 'descent' ? 620 : tube === 'branch' ? 420 : 280;
    const endF = tube === 'descent' ? 240 : tube === 'branch' ? 920 : 720;
    this.playToneSweep('triangle', startF, endF, 0.2, 0.24, 0, 'special', 0.5);
    this.playNoiseBurst(0.16, 0.16, 1500, 1.4, 'special');
  }

  playRampComplete(): void {
    if (this.theme === 'table1') {
      // Sparkling water-chute chime (G5 -> B5 -> D6) + splash tail
      this.playToneSweep('sine', 783.99, 810, 0.085, 0.28, 0, 'point');
      this.playToneSweep('sine', 987.77, 1020, 0.095, 0.3, 0.085, 'point');
      this.playToneSweep('triangle', 1174.66, 1210, 0.16, 0.26, 0.17, 'point');
      this.playNoiseBurst(0.06, 0.15, 1900, 1.8, 'point');
      return;
    }
    // triangle chime (G5 -> B5)
    this.playToneSweep('triangle', 783.99, 783.99, 0.095, 0.3, 0, 'point');
    this.playToneSweep('triangle', 987.77, 987.77, 0.16, 0.32, 0.095, 'point');
  }

  playTopLaneLit(laneIndex: number): void {
    const notes = [659.25, 783.99, 987.77, 1174.66]; // E5, G5, B5, D6
    const freq = notes[laneIndex % notes.length];
    this.playToneSweep('triangle', freq, freq * 1.03, 0.065, 0.24, 0, 'point');
  }

  playLaneUnlit(): void {
    // Soft descending click when toggling a lit APEX lane back off
    this.playToneSweep('triangle', 440, 290, 0.055, 0.16, 0, 'point');
  }

  playTopLanesComplete(): void {
    // Bright celebratory 4-note square/triangle flourish (E5 -> G5 -> B5 -> E6)
    this.playToneSweep('square', 659.25, 659.25, 0.06, 0.2, 0, 'point');
    this.playToneSweep('square', 783.99, 783.99, 0.06, 0.2, 0.06, 'point');
    this.playToneSweep('square', 987.77, 987.77, 0.06, 0.22, 0.12, 'point');
    this.playToneSweep('triangle', 1318.5, 1318.5, 0.16, 0.28, 0.18, 'point');
  }

  playNudge(): void {
    // triangle (80Hz -> 45Hz, 60ms)
    this.playToneSweep('triangle', 80, 45, 0.06, 0.34, 0, 'special');
  }

  playTilt(): void {
    // sawtooth (180Hz -> 95Hz, 350ms)
    this.playToneSweep('sawtooth', 180, 95, 0.35, 0.32, 0, 'special');
  }

  playPlungerLaunch(powerRatio: number): void {
    if (this.theme === 'table1') {
      // Crisp Octillery hydro-pop + quick water splash burst
      const baseFreq = 190 + powerRatio * 140;
      this.playToneSweep('sine', baseFreq, baseFreq * 2.25, 0.085, 0.25, 0, 'special');
      this.playToneSweep('triangle', baseFreq * 1.4, baseFreq * 2.6, 0.06, 0.16, 0.02, 'special');
      this.playNoiseBurst(0.065, 0.2 + powerRatio * 0.1, 1650, 1.3, 'special');
      return;
    }
    const startFreq = 110 + powerRatio * 90;
    this.playToneSweep('triangle', startFreq, 65, 0.07, 0.24, 0, 'special');
    this.playNoiseBurst(0.022, 0.16, 1200, 1.4, 'special');
  }

  playBallSaved(): void {
    // Classic uplifting two-step retro save chime (C5 -> G5 -> C6)
    this.playToneSweep('triangle', 523.25, 523.25, 0.065, 0.24, 0, 'special');
    this.playToneSweep('triangle', 783.99, 783.99, 0.065, 0.26, 0.065, 'special');
    this.playToneSweep('triangle', 1046.5, 1046.5, 0.14, 0.28, 0.13, 'special');
  }

  playBallLost(isGameOver = false): void {
    if (this.theme === 'table1') {
      if (isGameOver) {
        // Deeper 4-note underwater Game Over cadence + sinking plunge
        this.playNoiseBurst(0.18, 0.24, 900, 1.1, 'special');
        this.playToneSweep('triangle', 392.0, 385, 0.12, 0.26, 0, 'special', 0.6);
        this.playToneSweep('triangle', 349.23, 342, 0.12, 0.26, 0.12, 'special', 0.6);
        this.playToneSweep('triangle', 311.13, 304, 0.14, 0.26, 0.24, 'special', 0.6);
        this.playToneSweep('sine', 261.63, 130.81, 0.36, 0.3, 0.38, 'special', 0.65);
        return;
      }
      // Descending underwater sinking splash (G4 -> Eb4 -> Bb3 -> deep bloop)
      this.playNoiseBurst(0.14, 0.22, 1100, 1.2, 'special');
      this.playToneSweep('triangle', 392.0, 360, 0.095, 0.24, 0, 'special', 0.55);
      this.playToneSweep('triangle', 311.13, 285, 0.1, 0.24, 0.095, 'special', 0.55);
      this.playToneSweep('sine', 233.08, 110, 0.24, 0.28, 0.195, 'special', 0.6);
      return;
    }

    // Classic retro arcade descending drain cadence
    if (isGameOver) {
      this.playToneSweep('square', 392.0, 392.0, 0.11, 0.2, 0, 'special', 0.55);
      this.playToneSweep('square', 349.23, 349.23, 0.11, 0.2, 0.115, 'special', 0.55);
      this.playToneSweep('square', 311.13, 311.13, 0.12, 0.2, 0.23, 'special', 0.55);
      this.playToneSweep('triangle', 261.63, 130.81, 0.32, 0.26, 0.36, 'special', 0.65);
      return;
    }
    this.playToneSweep('triangle', 392.0, 293.66, 0.1, 0.24, 0, 'special', 0.55);
    this.playToneSweep('triangle', 293.66, 174.61, 0.18, 0.26, 0.1, 'special', 0.6);
  }

  playElectricChargeFull(): void {
    if (this.theme === 'table1') {
      // Rising hydro-pressure bubble chime
      this.playToneSweep('sine', 420, 840, 0.085, 0.24, 0, 'special');
      this.playToneSweep('sine', 640, 1280, 0.12, 0.26, 0.075, 'special');
      this.playNoiseBurst(0.065, 0.18, 1600, 1.5, 'special');
      return;
    }
    // Rising electric synth power-up chime
    this.playToneSweep('square', 440, 880, 0.08, 0.2, 0, 'special');
    this.playToneSweep('square', 660, 1320, 0.12, 0.24, 0.07, 'special');
    this.playNoiseBurst(0.045, 0.16, 2600, 2.2, 'special');
  }

  playElectricKickback(): void {
    if (this.theme === 'table1') {
      // Pressurized water-geyser whoosh & splash burst
      this.playToneSweep('sine', 190, 740, 0.12, 0.26, 0, 'special');
      this.playToneSweep('triangle', 320, 920, 0.09, 0.18, 0.025, 'special');
      this.playNoiseBurst(0.11, 0.34, 1500, 1.1, 'special');
      return;
    }
    // Punchy static discharge zap + upward kick
    this.playToneSweep('sawtooth', 980, 220, 0.11, 0.28, 0, 'special');
    this.playToneSweep('square', 240, 760, 0.09, 0.22, 0.02, 'special');
    this.playNoiseBurst(0.075, 0.3, 2200, 1.6, 'special');
  }

  playItemShopOpen(): void {
    // Bright door-unlock arpeggio (D5 -> F#5 -> A5)
    this.playToneSweep('triangle', 587.33, 587.33, 0.06, 0.22, 0, 'special');
    this.playToneSweep('triangle', 739.99, 739.99, 0.06, 0.24, 0.06, 'special');
    this.playToneSweep('triangle', 880.0, 880.0, 0.12, 0.26, 0.12, 'special');
  }

  playItemShopEnter(): void {
    // Classic 2-tone sliding shop doorbell (B5 -> G5)
    this.playToneSweep('square', 987.77, 987.77, 0.08, 0.22, 0, 'special');
    this.playToneSweep('square', 783.99, 783.99, 0.14, 0.24, 0.085, 'special');
  }

  playItemShopBuy(): void {
    // Cash register / item obtained jingle (C5 -> E5 -> G5 -> C6)
    this.playToneSweep('square', 523.25, 523.25, 0.055, 0.2, 0, 'special');
    this.playToneSweep('square', 659.25, 659.25, 0.055, 0.2, 0.055, 'special');
    this.playToneSweep('square', 783.99, 783.99, 0.055, 0.22, 0.11, 'special');
    this.playToneSweep('triangle', 1046.5, 1046.5, 0.14, 0.28, 0.165, 'special');
  }

  playCaveEnter(): void {
    // Bubbly underwater cavern scoop-in bloop
    this.playToneSweep('sine', 420, 210, 0.11, 0.22, 0, 'special');
    this.playToneSweep('triangle', 320, 175, 0.09, 0.16, 0.055, 'special');
  }

  playCaveTargetPush(): void {
    // Snappy crab claw clack + upbeat shove fanfare
    this.playToneSweep('square', 280, 520, 0.05, 0.22, 0, 'special');
    this.playNoiseBurst(0.035, 0.22, 1800, 1.8, 'special');
    this.playToneSweep('triangle', 587.33, 880, 0.085, 0.24, 0.045, 'special');
    this.playToneSweep('square', 1174.66, 1174.66, 0.11, 0.2, 0.115, 'special');
  }

  playSideBossARoar(): void {
    // HoleTarget -> SideBossA upgrade reveal: bold upgrade spark + sustained thunderous sea-serpent roar + ocean surge
    this.playToneSweep('square', 392.0, 523.25, 0.075, 0.24, 0, 'special', 0.6);
    this.playToneSweep('square', 523.25, 783.99, 0.085, 0.26, 0.07, 'special', 0.6);
    this.playToneSweep('sawtooth', 220, 125, 0.22, 0.34, 0.14, 'special', 0.65);
    this.playToneSweep('sawtooth', 168, 66, 0.42, 0.36, 0.28, 'special', 0.68);
    this.playToneSweep('square', 112, 52, 0.4, 0.28, 0.3, 'special', 0.65);
    this.playNoiseBurst(0.34, 0.36, 860, 0.85, 'special', 0.15);
  }

  playSideBossAHit(): void {
    // Epic boss hit impact + triumphant ball-upgrade fanfare
    this.playNoiseBurst(0.08, 0.3, 1400, 1.3, 'special');
    this.playToneSweep('square', 523.25, 523.25, 0.06, 0.24, 0, 'special');
    this.playToneSweep('square', 659.25, 659.25, 0.06, 0.24, 0.06, 'special');
    this.playToneSweep('square', 783.99, 783.99, 0.06, 0.26, 0.12, 'special');
    this.playToneSweep('triangle', 1046.5, 1318.5, 0.18, 0.3, 0.18, 'special');
  }

  playBoss1CoreEmerge(): void {
    // CaveTarget -> Boss1Core upgrade reveal: snappy upgrade spark + triple crab claw clacks + sustained crustacean bellow
    this.playToneSweep('square', 440, 659.25, 0.07, 0.24, 0, 'special', 0.55);
    this.playNoiseBurst(0.05, 0.34, 1950, 2.2, 'special', 0.065);
    this.playToneSweep('square', 340, 190, 0.07, 0.28, 0.065, 'special', 0.5);
    this.playNoiseBurst(0.055, 0.36, 2100, 2.4, 'special', 0.155);
    this.playToneSweep('square', 380, 200, 0.07, 0.3, 0.155, 'special', 0.5);
    this.playNoiseBurst(0.065, 0.38, 1800, 2.0, 'special', 0.25);
    this.playToneSweep('sawtooth', 195, 82, 0.34, 0.34, 0.25, 'special', 0.65);
    this.playToneSweep('triangle', 130, 66, 0.32, 0.3, 0.29, 'special', 0.65);
  }

  playWhirlpoolSuck(): void {
    // Swirling underwater vortex suction sweep downward into the Pinball eye
    this.playToneSweep('sine', 780, 180, 0.36, 0.24, 0, 'special');
    this.playToneSweep('triangle', 520, 140, 0.32, 0.18, 0.08, 'special');
    this.playNoiseBurst(0.28, 0.22, 1250, 1.2, 'special');
  }

  playRouletteTick(speedNorm: number): void {
    // Crisp mechanical retro roulette peg click
    const freq = 680 + Math.min(1, Math.max(0, speedNorm)) * 520;
    this.playToneSweep('square', freq, freq * 0.72, 0.028, 0.18, 0, 'special');
  }

  playRouletteWin(): void {
    // Celebratory Specimen Pinball roulette prize jingle (C5 -> E5 -> G5 -> B5 -> C6)
    this.playToneSweep('square', 523.25, 523.25, 0.055, 0.22, 0, 'special');
    this.playToneSweep('square', 659.25, 659.25, 0.055, 0.22, 0.055, 'special');
    this.playToneSweep('square', 783.99, 783.99, 0.055, 0.24, 0.11, 'special');
    this.playToneSweep('square', 987.77, 987.77, 0.06, 0.24, 0.165, 'special');
    this.playToneSweep('triangle', 1046.5, 1318.5, 0.2, 0.3, 0.225, 'special');
  }

  playWhirlpoolSpit(): void {
    // Pressurized ocean-geyser launch bursting the ball back onto the playfield
    this.playToneSweep('sine', 210, 880, 0.14, 0.26, 0, 'special');
    this.playToneSweep('triangle', 340, 1080, 0.12, 0.2, 0.025, 'special');
    this.playNoiseBurst(0.12, 0.3, 1650, 1.1, 'special');
  }

  playMiniBossAEmerge(): void {
    // MiniTargetA -> MiniBossA upgrade reveal: lush sustained celestial harp-wave glissando + serene harmonic bloom
    this.playNoiseBurst(0.22, 0.22, 1850, 1.4, 'special', 0);
    this.playToneSweep('sine', 659.25, 675, 0.11, 0.26, 0, 'special', 0.6);
    this.playToneSweep('sine', 830.61, 850, 0.11, 0.28, 0.075, 'special', 0.6);
    this.playToneSweep('triangle', 987.77, 1015, 0.12, 0.3, 0.15, 'special', 0.62);
    this.playToneSweep('sine', 1244.51, 1275, 0.13, 0.3, 0.225, 'special', 0.62);
    this.playToneSweep('sine', 1318.5, 1355, 0.34, 0.34, 0.3, 'special', 0.68);
    this.playToneSweep('triangle', 1661.22, 1710, 0.32, 0.24, 0.36, 'special', 0.65);
  }

  playVariantSparkle(delaySec = 0): void {
    // Classic sparkling Specimen Variant chime (B5 -> E6 -> G#6 -> B6!)
    this.playToneSweep('triangle', 987.77, 1020, 0.09, 0.28, delaySec + 0.06, 'special', 0.55);
    this.playToneSweep('sine', 1318.51, 1360, 0.095, 0.3, delaySec + 0.14, 'special', 0.55);
    this.playToneSweep('triangle', 1661.22, 1700, 0.1, 0.28, delaySec + 0.22, 'special', 0.55);
    this.playToneSweep('sine', 1975.53, 2040, 0.24, 0.32, delaySec + 0.3, 'special', 0.65);
  }

  playCatchModeStart(): void {
    // Classic upbeat wild-Specimen encounter alert!
    this.playToneSweep('square', 587.33, 587.33, 0.055, 0.22, 0, 'special');
    this.playToneSweep('square', 783.99, 783.99, 0.055, 0.22, 0.06, 'special');
    this.playToneSweep('square', 987.77, 987.77, 0.065, 0.24, 0.12, 'special');
    this.playToneSweep('triangle', 1174.66, 1318.5, 0.14, 0.26, 0.185, 'special');
  }

  playPinballWobble(): void {
    // Classic suspenseful Pinball rock/wobble blip
    this.playToneSweep('triangle', 330, 490, 0.065, 0.22, 0, 'special');
    this.playToneSweep('triangle', 490, 310, 0.075, 0.18, 0.065, 'special');
  }

  playSpecimenCaught(): void {
    // Iconic GOTCHA! celebratory 4-note catch jingle (C5 -> E5 -> G5 -> C6)
    this.playToneSweep('square', 523.25, 523.25, 0.06, 0.24, 0, 'special');
    this.playToneSweep('square', 659.25, 659.25, 0.06, 0.24, 0.065, 'special');
    this.playToneSweep('square', 783.99, 783.99, 0.07, 0.26, 0.13, 'special');
    this.playToneSweep('triangle', 1046.5, 1060, 0.24, 0.3, 0.205, 'special');
  }

  playSpecimenBrokeFree(): void {
    // Pop-open escape burst
    this.playNoiseBurst(0.06, 0.24, 1450, 1.3, 'special');
    this.playToneSweep('sawtooth', 420, 185, 0.14, 0.22, 0.02, 'special');
  }

  playCrewSyncEscalation(stageIndex: number): void {
    const clamped = Math.max(0, Math.min(3, Math.floor(stageIndex)));
    const roots = [392.0, 440.0, 523.25, 587.33];
    const root = roots[clamped] ?? 440.0;
    this.playToneSweep('square', root, root, 0.055, 0.22, 0, 'special');
    this.playToneSweep('square', root * 1.25, root * 1.25, 0.055, 0.24, 0.055, 'special');
    this.playToneSweep('triangle', root * 1.5, root * 1.5, 0.08, 0.26, 0.11, 'special');
    if (clamped >= 2) {
      this.playToneSweep('triangle', root * 2.0, root * 2.04, 0.18, 0.28, 0.17, 'special');
    }
    if (clamped >= 3) {
      this.playToneSweep('sine', root * 2.5, root * 2.55, 0.24, 0.26, 0.22, 'special');
    }
  }

  playObjectiveStepComplete(phase: string): void {
    if (phase === 'POST_MISSION' || phase === 'COMPLETE') {
      this.playToneSweep('square', 659.25, 659.25, 0.05, 0.24, 0, 'special');
      this.playToneSweep('square', 880.0, 880.0, 0.06, 0.26, 0.055, 'special');
      this.playToneSweep('triangle', 1174.66, 1318.5, 0.16, 0.28, 0.115, 'special');
      return;
    }
    this.playToneSweep('square', 523.25, 523.25, 0.045, 0.2, 0, 'special');
    this.playToneSweep('triangle', 783.99, 880.0, 0.11, 0.22, 0.05, 'special');
  }

  playPostMissionTick(): void {
    this.playToneSweep('square', 980, 740, 0.04, 0.16, 0, 'special');
  }

  playRoeLockoutAlarm(): void {
    this.playToneSweep('sawtooth', 260, 180, 0.14, 0.3, 0, 'special');
    this.playToneSweep('sawtooth', 220, 140, 0.18, 0.3, 0.16, 'special');
    this.playNoiseBurst(0.12, 0.24, 900, 1.5, 'special', 0.08);
  }

  private getCurrentAmbientIntervalMs(): number {
    if (this.theme === 'table2') {
      return getTable2TrackStepIntervalMs(this.getActiveFireTrack());
    }
    if (this.theme === 'table3') {
      return getTable3TrackStepIntervalMs(this.activeElectricTrack);
    }
    if (this.theme === 'table4') {
      return getTable4TrackStepIntervalMs(this.activeGrassTrack);
    }
    if (this.theme === 'table5') {
      return getTable5TrackStepIntervalMs(this.activeSteelTrack);
    }
    return getTable1TrackStepIntervalMs(this.activePlayableTrack);
  }

  getActivePlayableTrack(): PlayableMusicTrackId {
    return this.activePlayableTrack;
  }

  getActiveFireTrack(): Table2AudioTrackId {
    return this.activeFireTrack;
  }

  getActiveElectricTrack(): Table3MusicTrackId {
    return this.activeElectricTrack;
  }
  getElectricTrackSelection(): Table3MusicTrackId | 'shuffle' {
    return this.electricMusicSelection;
  }
  setElectricTrackSelection(selection: Table3MusicTrackId | 'shuffle', unlockedCount: number): void {
    const ids = TABLE3_MUSIC_TRACK_CATALOG.map((t) => t.id);
    this.unlockedElectricTracks = ids.slice(0, Math.max(1, Math.min(ids.length, unlockedCount)));
    const prev = this.activeElectricTrack;
    if (selection === 'shuffle' && this.unlockedElectricTracks.length >= 2) {
      this.electricMusicSelection = 'shuffle';
      const pool = this.unlockedElectricTracks.filter((t) => t !== this.activeElectricTrack);
      this.activeElectricTrack = pool[Math.floor(Math.random() * pool.length)] ?? this.unlockedElectricTracks[0];
    } else if (selection !== 'shuffle' && this.unlockedElectricTracks.includes(selection)) {
      this.electricMusicSelection = selection;
      this.activeElectricTrack = selection;
    } else {
      this.electricMusicSelection = this.unlockedElectricTracks[0];
      this.activeElectricTrack = this.unlockedElectricTracks[0];
    }
    try {
      window.localStorage.setItem(ELECTRIC_TRACK_STORAGE_KEY, this.electricMusicSelection);
    } catch { /* ignore */ }
    if (this.theme === 'table3' && this.ambientMusicTimer !== null && prev !== this.activeElectricTrack) {
      this.restartAmbientTimer();
    }
  }
  playElectricTrackPreview(track: Table3MusicTrackId): void {
    this.unlock();
    if (this.muted || this.sfxVolumes.music <= 0.001) return;
    playTable3TrackPreviewSnippet(track, this.createLofiVoices(1.1));
  }

  getActiveGrassTrack(): Table4MusicTrackId {
    return this.activeGrassTrack;
  }
  getGrassTrackSelection(): Table4MusicTrackId | 'shuffle' {
    return this.grassMusicSelection;
  }
  setGrassTrackSelection(selection: Table4MusicTrackId | 'shuffle', unlockedCount: number): void {
    const ids = TABLE4_MUSIC_TRACK_CATALOG.map((t) => t.id);
    this.unlockedGrassTracks = ids.slice(0, Math.max(1, Math.min(ids.length, unlockedCount)));
    const prev = this.activeGrassTrack;
    if (selection === 'shuffle' && this.unlockedGrassTracks.length >= 2) {
      this.grassMusicSelection = 'shuffle';
      const pool = this.unlockedGrassTracks.filter((t) => t !== this.activeGrassTrack);
      this.activeGrassTrack = pool[Math.floor(Math.random() * pool.length)] ?? this.unlockedGrassTracks[0];
    } else if (selection !== 'shuffle' && this.unlockedGrassTracks.includes(selection)) {
      this.grassMusicSelection = selection;
      this.activeGrassTrack = selection;
    } else {
      this.grassMusicSelection = this.unlockedGrassTracks[0];
      this.activeGrassTrack = this.unlockedGrassTracks[0];
    }
    try {
      window.localStorage.setItem(GRASS_TRACK_STORAGE_KEY, this.grassMusicSelection);
    } catch { /* ignore */ }
    if (this.theme === 'table4' && this.ambientMusicTimer !== null && prev !== this.activeGrassTrack) {
      this.restartAmbientTimer();
    }
  }
  playGrassTrackPreview(track: Table4MusicTrackId): void {
    this.unlock();
    if (this.muted || this.sfxVolumes.music <= 0.001) return;
    playTable4TrackPreviewSnippet(track, this.createLofiVoices(1.1));
  }

  getActiveSteelTrack(): Table5MusicTrackId {
    return this.activeSteelTrack;
  }
  getSteelTrackSelection(): Table5MusicTrackId | 'shuffle' {
    return this.steelMusicSelection;
  }
  setSteelTrackSelection(selection: Table5MusicTrackId | 'shuffle', unlockedCount: number): void {
    const ids = TABLE5_MUSIC_TRACK_CATALOG.map((t) => t.id);
    this.unlockedSteelTracks = ids.slice(0, Math.max(1, Math.min(ids.length, unlockedCount)));
    const prev = this.activeSteelTrack;
    if (selection === 'shuffle' && this.unlockedSteelTracks.length >= 2) {
      this.steelMusicSelection = 'shuffle';
      const pool = this.unlockedSteelTracks.filter((t) => t !== this.activeSteelTrack);
      this.activeSteelTrack = pool[Math.floor(Math.random() * pool.length)] ?? this.unlockedSteelTracks[0];
    } else if (selection !== 'shuffle' && this.unlockedSteelTracks.includes(selection)) {
      this.steelMusicSelection = selection;
      this.activeSteelTrack = selection;
    } else {
      this.steelMusicSelection = this.unlockedSteelTracks[0];
      this.activeSteelTrack = this.unlockedSteelTracks[0];
    }
    try {
      window.localStorage.setItem(STEEL_TRACK_STORAGE_KEY, this.steelMusicSelection);
    } catch { /* ignore */ }
    if (this.theme === 'table5' && this.ambientMusicTimer !== null && prev !== this.activeSteelTrack) {
      this.restartAmbientTimer();
    }
  }
  playSteelTrackPreview(track: Table5MusicTrackId): void {
    this.unlock();
    if (this.muted || this.sfxVolumes.music <= 0.001) return;
    playTable5TrackPreviewSnippet(track, this.createLofiVoices(1.1));
  }

  getFireTrackSelection(): Table2AudioTrackId | 'shuffle' {
    return this.fireMusicSelection;
  }

  setActiveFireTrack(track: Table2AudioTrackId): void {
    const prev = this.activeFireTrack;
    this.activeFireTrack = track;
    this.fireMusicSelection = track;
    this.fireTrackOverride = true;
    this.saveFireTrackSelection();
    if (this.theme === 'table2' && this.ambientMusicTimer !== null && prev !== track) {
      this.restartAmbientTimer();
    }
  }

  setFireTrackSelection(
    selection: Table2AudioTrackId | 'shuffle',
    unlockedCount: number,
  ): void {
    const clampedCount = Math.max(1, Math.min(TABLE2_AUDIO_TRACK_IDS.length, unlockedCount));
    this.unlockedFireTracks = TABLE2_AUDIO_TRACK_IDS.slice(0, clampedCount);
    const prev = this.activeFireTrack;
    this.fireTrackOverride = true;

    if (selection === 'shuffle' && this.unlockedFireTracks.length >= 2) {
      this.fireMusicSelection = 'shuffle';
      if (!this.unlockedFireTracks.includes(this.activeFireTrack)) {
        this.activeFireTrack = this.unlockedFireTracks[0];
      }
    } else if (selection !== 'shuffle' && this.unlockedFireTracks.includes(selection)) {
      this.fireMusicSelection = selection;
      this.activeFireTrack = selection;
    } else {
      this.fireMusicSelection = this.unlockedFireTracks[0];
      this.activeFireTrack = this.unlockedFireTracks[0];
    }

    this.saveFireTrackSelection();
    if (this.theme === 'table2' && this.ambientMusicTimer !== null && prev !== this.activeFireTrack) {
      this.restartAmbientTimer();
    }
  }

  rotateFireShuffleTrack(): void {
    if (this.unlockedFireTracks.length < 2) return;
    const firePool = this.unlockedFireTracks.filter((t) => t !== this.activeFireTrack);
    this.activeFireTrack =
      firePool[Math.floor(Math.random() * firePool.length)] ?? this.unlockedFireTracks[0];
    if (this.theme === 'table2' && this.ambientMusicTimer !== null) {
      this.restartAmbientTimer();
    }
  }

  setMusicSelection(
    selection: MusicTrackId,
    unlockedTracks: readonly PlayableMusicTrackId[],
  ): void {
    this.unlockedMusicTracks = unlockedTracks.length > 0 ? [...unlockedTracks] : ['t1Track1'];
    this.musicSelection = selection;
    const prevTrack = this.activePlayableTrack;
    const prevFireTrack = this.activeFireTrack;
    if (selection === 'shuffle') {
      if (!this.unlockedMusicTracks.includes(this.activePlayableTrack)) {
        this.activePlayableTrack = this.unlockedMusicTracks[0];
      }
    } else {
      this.activePlayableTrack = this.unlockedMusicTracks.includes(selection)
        ? selection
        : 't1Track1';
    }
    if (!this.fireTrackOverride) {
      this.activeFireTrack = mapPlayableTrackToTable2Track(this.activePlayableTrack);
    }
    const trackChanged =
      this.theme === 'table2'
        ? prevFireTrack !== this.activeFireTrack
        : prevTrack !== this.activePlayableTrack;
    if (this.ambientMusicTimer !== null && trackChanged) {
      this.restartAmbientTimer();
    }
  }

  rotateShuffleTrack(unlockedTracks?: readonly PlayableMusicTrackId[]): void {
    if (unlockedTracks && unlockedTracks.length > 0) {
      this.unlockedMusicTracks = [...unlockedTracks];
    }
    if (this.theme === 'table2' && (this.fireMusicSelection === 'shuffle' || (!this.fireTrackOverride && this.musicSelection === 'shuffle'))) {
      this.rotateFireShuffleTrack();
      return;
    }
    if (this.musicSelection !== 'shuffle' || this.unlockedMusicTracks.length < 2) return;
    const pool = this.unlockedMusicTracks.filter((t) => t !== this.activePlayableTrack);
    const next = pool[Math.floor(Math.random() * pool.length)] ?? this.unlockedMusicTracks[0];
    this.activePlayableTrack = next;
    if (!this.fireTrackOverride) {
      this.activeFireTrack = mapPlayableTrackToTable2Track(next);
    }
    if (this.ambientMusicTimer !== null) {
      this.restartAmbientTimer();
    }
  }

  private restartAmbientTimer(): void {
    if (this.ambientMusicTimer !== null) {
      clearInterval(this.ambientMusicTimer);
    }
    this.ambientMusicStep = 0;
    const interval = this.getCurrentAmbientIntervalMs();
    this.ambientMusicTimer = setInterval(() => this.tickAmbientMusic(), interval);
  }

  startAmbientMusic(): void {
    if (this.ambientMusicTimer !== null) return;
    this.ambientMusicStep = 0;
    const interval = this.getCurrentAmbientIntervalMs();
    this.ambientMusicTimer = setInterval(() => this.tickAmbientMusic(), interval);
  }

  /** Warm low-pass filtered lo-fi Rhodes / pad voice with gentle attack, tape drift, and optional echo send. */
  private playLofiVoice(
    type: 'sine' | 'triangle',
    freq: number,
    durationSec: number,
    peakGain: number,
    delaySec = 0,
    cutoffHz = 1050,
    sendToEcho = true,
    dest?: AudioNode,
  ): void {
    const nodes = this.getReadyNodes();
    if (!nodes) return;
    if (this.sfxVolumes.music <= 0.001) return;

    const { ctx, out, baseOffsetSec } = nodes;
    const start = ctx.currentTime + baseOffsetSec + delaySec;
    const stop = start + durationSec;
    const scaledGain = peakGain;

    const osc = ctx.createOscillator();
    osc.type = type;
    // Subtle organic tape warmth drift (±0.2%)
    const drift = 1 + (Math.random() - 0.5) * 0.004;
    osc.frequency.setValueAtTime(freq * drift, start);
    osc.frequency.linearRampToValueAtTime(freq * (drift + 0.002), stop);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cutoffHz, start);
    filter.Q.value = 0.7;

    const gain = ctx.createGain();
    const attack = Math.min(0.024, durationSec * 0.18);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(scaledGain, start + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, stop);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(dest ?? this.musicBusGain ?? out);
    if (sendToEcho && this.musicEchoInput && freq >= 180) {
      gain.connect(this.musicEchoInput);
    }

    osc.start(start);
    osc.stop(stop + 0.015);
  }

  private playLofiChord(
    freqs: readonly number[],
    durationSec: number,
    peakGainPerNote: number,
    delaySec = 0,
    cutoffHz = 980,
    dest?: AudioNode,
  ): void {
    freqs.forEach((f, idx) => {
      // 14ms humanized strum roll + subtle twin-detuned warmth shimmer for Rhodes depth
      const d = delaySec + idx * 0.014;
      this.playLofiVoice('triangle', f, durationSec, peakGainPerNote, d, cutoffHz, true, dest);
      if (idx === 1 || idx === freqs.length - 1) {
        this.playLofiVoice('sine', f * 1.0023, durationSec * 0.92, peakGainPerNote * 0.42, d + 0.006, cutoffHz * 0.9, true, dest);
      }
    });
  }

  /** Slow-attack atmospheric lo-fi pad swell for ambient sections & breakdowns. */
  private playLofiPad(
    freqs: readonly number[],
    durationSec: number,
    peakGainPerNote: number,
    delaySec = 0,
    cutoffHz = 760,
    dest?: AudioNode,
  ): void {
    const nodes = this.getReadyNodes();
    if (!nodes) return;
    if (this.sfxVolumes.music <= 0.001) return;
    const { ctx, out, baseOffsetSec } = nodes;

    freqs.forEach((f, idx) => {
      const start = ctx.currentTime + baseOffsetSec + delaySec + idx * 0.025;
      const stop = start + durationSec;
      const osc = ctx.createOscillator();
      osc.type = idx === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(f * (1 + (idx % 2 === 0 ? -0.0018 : 0.0018)), start);

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(cutoffHz, start);

      const gain = ctx.createGain();
      const attack = Math.min(0.24, durationSec * 0.25);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(peakGainPerNote, start + attack);
      gain.gain.exponentialRampToValueAtTime(0.0001, stop);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(dest ?? this.musicBusGain ?? out);
      if (this.musicEchoInput && f >= 180) {
        gain.connect(this.musicEchoInput);
      }
      osc.start(start);
      osc.stop(stop + 0.02);
    });
  }

  /** Subtle filtered atmospheric texture tailored to each table's mood. */
  private playMoodTexture(mood: MoodTextureType, gainScale = 1, dest?: AudioNode): void {
    const nodes = this.getReadyNodes();
    if (!nodes || !this.noiseBuffer) return;
    if (this.sfxVolumes.music <= 0.001) return;
    const volScale = gainScale;
    const { ctx, out, baseOffsetSec } = nodes;
    const start = ctx.currentTime + baseOffsetSec;

    if (mood === 'harbor') {
      // Distant glassy harbor lighthouse bell harmonic
      this.playLofiVoice('sine', 932.33, 1.35, 0.011 * gainScale, 0, 1400, true, dest);
      return;
    }

    if (mood === 'telemetry') {
      // Soft distant radar / packet telemetry ping shimmer
      this.playLofiVoice('sine', 1046.5, 0.55, 0.009 * gainScale, 0, 1850, true, dest);
      this.playLofiVoice('sine', 1567.98, 0.42, 0.0055 * gainScale, 0.14, 1950, true, dest);
      return;
    }

    if (mood === 'starlight') {
      // Ethereal high harmonic sparkle chord
      this.playLofiVoice('sine', 1174.66, 0.9, 0.008 * gainScale, 0, 2100, true, dest);
      this.playLofiVoice('sine', 1760.0, 0.72, 0.0055 * gainScale, 0.16, 2200, true, dest);
      return;
    }

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    let dur = 0.22;

    if (mood === 'ocean') {
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(340, start);
      filter.Q.value = 1.2;
      dur = 0.45;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(0.014 * volScale, start + 0.16);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    } else if (mood === 'hearth' || mood === 'tape') {
      // Warm VHS tape hiss & subtle cassette crackle
      filter.type = mood === 'tape' ? 'bandpass' : 'highpass';
      filter.frequency.setValueAtTime(mood === 'tape' ? 1850 : 2200, start);
      if (mood === 'tape') filter.Q.value = 0.65;
      dur = mood === 'tape' ? 0.18 : 0.045;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime((mood === 'tape' ? 0.0075 : 0.011) * volScale, start + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    } else if (mood === 'rain' || mood === 'neonRain') {
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(mood === 'neonRain' ? 1950 : 1650, start);
      filter.Q.value = 0.85;
      dur = mood === 'neonRain' ? 0.34 : 0.26;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(0.009 * volScale, start + 0.06);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    } else if (mood === 'turbine') {
      // Soft low-mid filtered industrial turbine hum pulse
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(220, start);
      filter.Q.value = 2.0;
      dur = 0.42;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(0.013 * volScale, start + 0.14);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    } else {
      // 'breeze': soft conservatory leaf rustle
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(880, start);
      filter.Q.value = 1.6;
      dur = 0.36;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(0.011 * volScale, start + 0.11);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    }

    src.connect(filter);
    filter.connect(gain);
    gain.connect(dest ?? this.musicBusGain ?? out);
    src.start(start);
    src.stop(dur + start + 0.02);
  }

  /** Soft, muffled lo-fi sub-kick thump (never harsh or clicky). */
  private playLofiKick(delaySec = 0, gainScale = 1, dest?: AudioNode): void {
    const nodes = this.getReadyNodes();
    if (!nodes) return;
    if (this.sfxVolumes.music <= 0.001) return;
    const volScale = gainScale;

    const { ctx, out, baseOffsetSec } = nodes;
    const start = ctx.currentTime + baseOffsetSec + delaySec;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(108, start);
    osc.frequency.exponentialRampToValueAtTime(44, start + 0.12);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 210;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(0.095 * volScale, start + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.14);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(dest ?? this.musicBusGain ?? out);
    osc.start(start);
    osc.stop(start + 0.15);
  }

  /** Cozy, ultra-soft brushed lo-fi snare/shaker accent. */
  private playLofiBrush(delaySec = 0, gainLevel = 0.022, dest?: AudioNode): void {
    const nodes = this.getReadyNodes();
    if (!nodes || !this.noiseBuffer) return;
    if (this.sfxVolumes.music <= 0.001) return;

    const { ctx, out, baseOffsetSec } = nodes;
    const start = ctx.currentTime + baseOffsetSec + delaySec;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1350;
    filter.Q.value = 0.9;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(gainLevel, start + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.042);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(dest ?? this.musicBusGain ?? out);
    src.start(start);
    src.stop(start + 0.05);
  }

  /** Warm low-pass filtered Lo-Fi lead timbre routed through tape delay echo. */
  private playLofiLead(
    freq: number,
    durationSec: number,
    peakGain: number,
    delaySec = 0,
    cutoffHz = 1280,
    timbre: 'rhodes' | 'keys' | 'flute' = 'rhodes',
    dest?: AudioNode,
  ): void {
    if (timbre === 'rhodes') {
      this.playLofiVoice('triangle', freq, durationSec, peakGain, delaySec, cutoffHz, true, dest);
      this.playLofiVoice(
        'sine',
        freq * 2,
        Math.max(0.08, durationSec * 0.55),
        peakGain * 0.24,
        delaySec + 0.004,
        Math.min(2200, cutoffHz * 1.25),
        true,
        dest,
      );
      return;
    }
    if (timbre === 'keys') {
      this.playLofiVoice('triangle', freq, durationSec, peakGain, delaySec, cutoffHz, true, dest);
      this.playLofiVoice(
        'triangle',
        freq * 1.0028,
        durationSec * 0.92,
        peakGain * 0.42,
        delaySec + 0.005,
        cutoffHz * 0.92,
        true,
        dest,
      );
      return;
    }
    // 'flute': breathy warm sine + subtle triangle shimmer
    this.playLofiVoice('sine', freq, durationSec, peakGain, delaySec, cutoffHz, true, dest);
    this.playLofiVoice(
      'triangle',
      freq * 1.0016,
      durationSec * 0.85,
      peakGain * 0.28,
      delaySec + 0.01,
      cutoffHz * 0.88,
      true,
      dest,
    );
  }

  /** Dusty boom-bap snare or jazzy rimshot (warm LP body + filtered snare brush noise). */
  private playLofiSnare(
    delaySec = 0,
    gainScale = 1,
    style: 'rim' | 'boomBap' = 'boomBap',
    dest?: AudioNode,
  ): void {
    const nodes = this.getReadyNodes();
    if (!nodes || !this.noiseBuffer) return;
    if (this.sfxVolumes.music <= 0.001) return;
    const volScale = gainScale;

    const { ctx, out, baseOffsetSec } = nodes;
    const start = ctx.currentTime + baseOffsetSec + delaySec;

    const isRim = style === 'rim';
    const bodyDur = isRim ? 0.038 : 0.058;
    const bodyOsc = ctx.createOscillator();
    bodyOsc.type = 'triangle';
    bodyOsc.frequency.setValueAtTime(isRim ? 260 : 185, start);
    bodyOsc.frequency.exponentialRampToValueAtTime(isRim ? 140 : 98, start + bodyDur);

    const bodyFilter = ctx.createBiquadFilter();
    bodyFilter.type = 'lowpass';
    bodyFilter.frequency.value = isRim ? 950 : 720;

    const bodyGain = ctx.createGain();
    bodyGain.gain.setValueAtTime(0.0001, start);
    bodyGain.gain.linearRampToValueAtTime((isRim ? 0.036 : 0.048) * volScale, start + 0.004);
    bodyGain.gain.exponentialRampToValueAtTime(0.0001, start + bodyDur);

    bodyOsc.connect(bodyFilter);
    bodyFilter.connect(bodyGain);
    bodyGain.connect(dest ?? this.musicBusGain ?? out);
    bodyOsc.start(start);
    bodyOsc.stop(start + bodyDur + 0.01);

    const noiseDur = isRim ? 0.048 : 0.068;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const noiseFilter = ctx.createBiquadFilter();
    noiseFilter.type = 'bandpass';
    noiseFilter.frequency.value = isRim ? 1450 : 1600;
    noiseFilter.Q.value = isRim ? 1.0 : 0.85;

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.0001, start);
    noiseGain.gain.linearRampToValueAtTime((isRim ? 0.028 : 0.038) * volScale, start + 0.005);
    noiseGain.gain.exponentialRampToValueAtTime(0.0001, start + noiseDur);

    src.connect(noiseFilter);
    noiseFilter.connect(noiseGain);
    noiseGain.connect(dest ?? this.musicBusGain ?? out);
    src.start(start);
    src.stop(start + noiseDur + 0.01);
  }

  /** Warm filtered dusty shaker / closed hi-hat (replaces harsh 5600Hz arcade hi-hat). */
  private playLofiHat(delaySec = 0, gainScale = 1, dest?: AudioNode): void {
    const nodes = this.getReadyNodes();
    if (!nodes || !this.noiseBuffer) return;
    if (this.sfxVolumes.music <= 0.001) return;
    const volScale = gainScale;

    const { ctx, out, baseOffsetSec } = nodes;
    const start = ctx.currentTime + baseOffsetSec + delaySec;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 2350;
    filter.Q.value = 1.4;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(0.017 * volScale, start + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.026);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(dest ?? this.musicBusGain ?? out);
    src.start(start);
    src.stop(start + 0.035);
  }

  /** Subtle ±0.2% VHS tape pitch drift multiplier. */
  private tapeDrift(): number {
    return 1 + (Math.random() * 2 - 1) * 0.002;
  }

  /** Warm detuned VHS analog synth pad (saw + triangle through warm LP + echo send). */
  private playSynthPad(
    freqs: readonly number[],
    durationSec: number,
    peakGainPerNote: number,
    delaySec = 0,
    cutoffHz = 1300,
    dest?: AudioNode,
  ): void {
    const nodes = this.getReadyNodes();
    if (!nodes) return;
    if (this.sfxVolumes.music <= 0.001) return;
    const { ctx, out, baseOffsetSec } = nodes;
    const start = ctx.currentTime + baseOffsetSec + delaySec;
    const stop = start + durationSec;
    const attack = Math.min(0.16, durationSec * 0.25);
    const drift = this.tapeDrift();
    const targetCutoff = Math.max(420, Math.min(2200, cutoffHz));

    freqs.forEach((f, idx) => {
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.Q.value = 0.9;
      filter.frequency.setValueAtTime(Math.max(360, targetCutoff * 0.72), start);
      filter.frequency.linearRampToValueAtTime(targetCutoff, start + attack * 1.4);
      filter.frequency.linearRampToValueAtTime(Math.max(360, targetCutoff * 0.78), stop);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(peakGainPerNote, start + attack);
      gain.gain.setValueAtTime(peakGainPerNote * 0.88, Math.max(start + attack + 0.02, stop - durationSec * 0.35));
      gain.gain.exponentialRampToValueAtTime(0.0001, stop);

      const oscA = ctx.createOscillator();
      oscA.type = 'sawtooth';
      oscA.frequency.setValueAtTime(f * drift, start);
      oscA.detune.setValueAtTime((idx % 2 === 0 ? -7 : 7), start);

      const oscB = ctx.createOscillator();
      oscB.type = 'triangle';
      oscB.frequency.setValueAtTime(f * drift, start);
      oscB.detune.setValueAtTime((idx % 2 === 0 ? 5 : -5), start);

      const mixA = ctx.createGain();
      mixA.gain.value = 0.42;
      const mixB = ctx.createGain();
      mixB.gain.value = 0.58;

      oscA.connect(mixA);
      oscB.connect(mixB);
      mixA.connect(filter);
      mixB.connect(filter);
      filter.connect(gain);
      gain.connect(dest ?? this.musicBusGain ?? out);
      if (this.musicEchoInput && f >= 180) {
        gain.connect(this.musicEchoInput);
      }

      oscA.start(start);
      oscB.start(start);
      oscA.stop(stop + 0.02);
      oscB.stop(stop + 0.02);
    });
  }

  /** Classic 80s analog synth brass stab/swell with resonant LP filter envelope. */
  private playSynthBrass(
    freqs: readonly number[],
    durationSec: number,
    peakGainPerNote: number,
    delaySec = 0,
    cutoffHz = 1550,
    dest?: AudioNode,
  ): void {
    const nodes = this.getReadyNodes();
    if (!nodes) return;
    if (this.sfxVolumes.music <= 0.001) return;
    const { ctx, out, baseOffsetSec } = nodes;
    const start = ctx.currentTime + baseOffsetSec + delaySec;
    const stop = start + durationSec;
    const drift = this.tapeDrift();
    const targetCutoff = Math.max(600, Math.min(2200, cutoffHz));

    freqs.forEach((f) => {
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.Q.value = 1.6;
      filter.frequency.setValueAtTime(450, start);
      filter.frequency.linearRampToValueAtTime(targetCutoff, start + Math.min(0.07, durationSec * 0.35));
      filter.frequency.exponentialRampToValueAtTime(Math.max(420, targetCutoff * 0.65), stop);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(peakGainPerNote, start + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.0001, stop);

      const oscA = ctx.createOscillator();
      oscA.type = 'sawtooth';
      oscA.frequency.setValueAtTime(f * drift, start);
      oscA.detune.setValueAtTime(-6, start);

      const oscB = ctx.createOscillator();
      oscB.type = 'sawtooth';
      oscB.frequency.setValueAtTime(f * drift, start);
      oscB.detune.setValueAtTime(6, start);

      oscA.connect(filter);
      oscB.connect(filter);
      filter.connect(gain);
      gain.connect(dest ?? this.musicBusGain ?? out);
      if (this.musicEchoInput && f >= 180) {
        gain.connect(this.musicEchoInput);
      }

      oscA.start(start);
      oscB.start(start);
      oscA.stop(stop + 0.02);
      oscB.stop(stop + 0.02);
    });
  }

  /** Warm VHS analog / octave / Reese synth bass (kept clean, never sent to echo). */
  private playSynthBass(
    freq: number,
    durationSec: number,
    peakGain: number,
    delaySec = 0,
    cutoffHz = 620,
    style: SynthBassStyle = 'analog',
    dest?: AudioNode,
  ): void {
    const nodes = this.getReadyNodes();
    if (!nodes) return;
    if (this.sfxVolumes.music <= 0.001) return;
    const { ctx, out, baseOffsetSec } = nodes;
    const start = ctx.currentTime + baseOffsetSec + delaySec;
    const stop = start + durationSec;
    const drift = this.tapeDrift();
    const targetCutoff = Math.max(220, Math.min(1400, cutoffHz));

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = style === 'reese' ? 1.2 : 2.0;
    if (style === 'octave') {
      filter.frequency.setValueAtTime(targetCutoff * 1.45, start);
      filter.frequency.exponentialRampToValueAtTime(Math.max(180, targetCutoff * 0.45), stop);
    } else if (style === 'reese') {
      filter.frequency.setValueAtTime(Math.max(200, targetCutoff * 0.72), start);
      filter.frequency.linearRampToValueAtTime(targetCutoff, start + Math.min(0.25, durationSec * 0.4));
      filter.frequency.linearRampToValueAtTime(Math.max(200, targetCutoff * 0.75), stop);
    } else {
      filter.frequency.setValueAtTime(targetCutoff * 1.25, start);
      filter.frequency.exponentialRampToValueAtTime(Math.max(190, targetCutoff * 0.52), stop);
    }

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, start);
    const atk = style === 'reese' ? Math.min(0.09, durationSec * 0.25) : 0.008;
    gain.gain.linearRampToValueAtTime(peakGain, start + atk);
    gain.gain.exponentialRampToValueAtTime(0.0001, stop);

    const sub = ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(freq, start);

    const sawA = ctx.createOscillator();
    sawA.type = 'sawtooth';
    sawA.frequency.setValueAtTime(freq * drift, start);
    sawA.detune.setValueAtTime(style === 'reese' ? -12 : style === 'octave' ? -4 : -2, start);

    const subMix = ctx.createGain();
    subMix.gain.value = 0.62;
    const sawMix = ctx.createGain();
    sawMix.gain.value = style === 'reese' ? 0.36 : 0.42;

    sub.connect(subMix);
    sawA.connect(sawMix);
    subMix.connect(filter);
    sawMix.connect(filter);

    let sawB: OscillatorNode | null = null;
    if (style === 'reese') {
      sawB = ctx.createOscillator();
      sawB.type = 'sawtooth';
      sawB.frequency.setValueAtTime(freq * drift, start);
      sawB.detune.setValueAtTime(12, start);
      const sawBMix = ctx.createGain();
      sawBMix.gain.value = 0.36;
      sawB.connect(sawBMix);
      sawBMix.connect(filter);
    }

    filter.connect(gain);
    gain.connect(dest ?? this.musicBusGain ?? out);

    sub.start(start);
    sawA.start(start);
    sawB?.start(start);
    sub.stop(stop + 0.02);
    sawA.stop(stop + 0.02);
    sawB?.stop(stop + 0.02);
  }

  /** Warm shimmering synth arpeggiator note ('pluck', 'bell', or 'glass'). */
  private playSynthArp(
    freq: number,
    durationSec: number,
    peakGain: number,
    delaySec = 0,
    cutoffHz = 1800,
    timbre: SynthArpTimbre = 'pluck',
    dest?: AudioNode,
  ): void {
    const nodes = this.getReadyNodes();
    if (!nodes) return;
    if (this.sfxVolumes.music <= 0.001) return;
    const { ctx, out, baseOffsetSec } = nodes;
    const start = ctx.currentTime + baseOffsetSec + delaySec;
    const stop = start + durationSec;
    const drift = this.tapeDrift();
    const targetCutoff = Math.max(700, Math.min(2200, cutoffHz));

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = timbre === 'pluck' ? 1.4 : 0.8;
    filter.frequency.setValueAtTime(targetCutoff, start);
    filter.frequency.exponentialRampToValueAtTime(Math.max(480, targetCutoff * 0.45), stop);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(peakGain, start + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, stop);

    const oscA = ctx.createOscillator();
    oscA.type = timbre === 'pluck' ? 'sawtooth' : 'sine';
    oscA.frequency.setValueAtTime(freq * drift, start);

    const oscB = ctx.createOscillator();
    oscB.type = 'triangle';
    oscB.frequency.setValueAtTime(freq * (timbre === 'bell' ? 2 : 1) * drift, start);
    if (timbre === 'glass') oscB.detune.setValueAtTime(7, start);

    const mixA = ctx.createGain();
    mixA.gain.value = timbre === 'pluck' ? 0.5 : 0.7;
    const mixB = ctx.createGain();
    mixB.gain.value = timbre === 'bell' ? 0.25 : timbre === 'glass' ? 0.4 : 0.5;

    oscA.connect(mixA);
    oscB.connect(mixB);
    mixA.connect(filter);
    mixB.connect(filter);
    filter.connect(gain);
    gain.connect(dest ?? this.musicBusGain ?? out);
    if (this.musicEchoInput && freq >= 180) {
      gain.connect(this.musicEchoInput);
    }

    oscA.start(start);
    oscB.start(start);
    oscA.stop(stop + 0.02);
    oscB.stop(stop + 0.02);
  }

  /** Warm nostalgic VHS synth lead ('analog', 'fantasy', 'fmBell', 'brassLead'). */
  private playSynthLead(
    freq: number,
    durationSec: number,
    peakGain: number,
    delaySec = 0,
    cutoffHz = 1750,
    timbre: SynthLeadTimbre = 'analog',
    dest?: AudioNode,
  ): void {
    const nodes = this.getReadyNodes();
    if (!nodes) return;
    if (this.sfxVolumes.music <= 0.001) return;
    const { ctx, out, baseOffsetSec } = nodes;
    const start = ctx.currentTime + baseOffsetSec + delaySec;
    const stop = start + durationSec;
    const drift = this.tapeDrift();
    const targetCutoff = Math.max(700, Math.min(2200, cutoffHz));

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = timbre === 'brassLead' ? 1.5 : 1.1;
    if (timbre === 'brassLead') {
      filter.frequency.setValueAtTime(520, start);
      filter.frequency.linearRampToValueAtTime(targetCutoff, start + 0.055);
      filter.frequency.exponentialRampToValueAtTime(Math.max(520, targetCutoff * 0.72), stop);
    } else {
      filter.frequency.setValueAtTime(targetCutoff, start);
    }

    const gain = ctx.createGain();
    const atk = timbre === 'fantasy' ? 0.032 : timbre === 'fmBell' ? 0.006 : 0.014;
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(peakGain, start + atk);
    gain.gain.exponentialRampToValueAtTime(0.0001, stop);

    const oscA = ctx.createOscillator();
    oscA.type =
      timbre === 'fantasy' ? 'square' : timbre === 'fmBell' ? 'sine' : 'sawtooth';
    oscA.frequency.setValueAtTime(freq * drift, start);

    const oscB = ctx.createOscillator();
    oscB.type = timbre === 'brassLead' ? 'sawtooth' : 'triangle';
    oscB.frequency.setValueAtTime(freq * (timbre === 'fmBell' ? 2 : 1) * drift, start);
    oscB.detune.setValueAtTime(timbre === 'fmBell' ? 0 : 6, start);

    const mixA = ctx.createGain();
    mixA.gain.value = timbre === 'fantasy' ? 0.34 : 0.55;
    const mixB = ctx.createGain();
    mixB.gain.value = timbre === 'fmBell' ? 0.24 : 0.45;

    // Gentle tape vibrato on sustained analog & fantasy leads
    let lfo: OscillatorNode | null = null;
    if ((timbre === 'analog' || timbre === 'fantasy') && durationSec >= 0.24) {
      lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.value = 5.2;
      const lfoDepth = ctx.createGain();
      lfoDepth.gain.value = 3.2;
      lfo.connect(lfoDepth);
      lfoDepth.connect(oscA.frequency);
      lfoDepth.connect(oscB.frequency);
      lfo.start(start);
      lfo.stop(stop + 0.02);
    }

    oscA.connect(mixA);
    oscB.connect(mixB);
    mixA.connect(filter);
    mixB.connect(filter);
    filter.connect(gain);
    gain.connect(dest ?? this.musicBusGain ?? out);
    if (this.musicEchoInput && freq >= 180) {
      gain.connect(this.musicEchoInput);
    }

    oscA.start(start);
    oscB.start(start);
    oscA.stop(stop + 0.02);
    oscB.stop(stop + 0.02);
  }

  /** Rounded, punchy four-on-the-floor kick drum (never harsh or echo-muddied). */
  private playFourOnFloorKick(
    delaySec = 0,
    gainScale = 1,
    punch: FourOnFloorKickPunch = 'punchy',
    dest?: AudioNode,
  ): void {
    const nodes = this.getReadyNodes();
    if (!nodes) return;
    if (this.sfxVolumes.music <= 0.001) return;
    const { ctx, out, baseOffsetSec } = nodes;
    const start = ctx.currentTime + baseOffsetSec + delaySec;

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    const startFreq = punch === 'soft' ? 96 : punch === 'deep' ? 120 : 128;
    const endFreq = punch === 'deep' ? 38 : 44;
    osc.frequency.setValueAtTime(startFreq, start);
    osc.frequency.exponentialRampToValueAtTime(endFreq, start + 0.088);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = punch === 'soft' ? 900 : punch === 'deep' ? 1100 : 1400;

    const peak = (punch === 'soft' ? 0.14 : punch === 'deep' ? 0.19 : 0.175) * gainScale;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(peak, start + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + (punch === 'deep' ? 0.24 : 0.19));

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(dest ?? this.musicBusGain ?? out);
    osc.start(start);
    osc.stop(start + 0.26);
  }

  /** Warm 80s gated snare, layered clap, or analog rimshot. */
  private playGatedSnare(
    delaySec = 0,
    gainScale = 1,
    style: GatedSnareStyle = 'gated',
    dest?: AudioNode,
  ): void {
    const nodes = this.getReadyNodes();
    if (!nodes || !this.noiseBuffer) return;
    if (this.sfxVolumes.music <= 0.001) return;
    const { ctx, out, baseOffsetSec } = nodes;
    const start = ctx.currentTime + baseOffsetSec + delaySec;
    const bus = dest ?? this.musicBusGain ?? out;

    if (style === 'rim') {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 950;
      bp.Q.value = 2.4;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, start);
      g.gain.linearRampToValueAtTime(0.042 * gainScale, start + 0.003);
      g.gain.exponentialRampToValueAtTime(0.0001, start + 0.038);
      src.connect(bp);
      bp.connect(g);
      g.connect(bus);
      src.start(start);
      src.stop(start + 0.048);
      return;
    }

    if (style === 'clap') {
      [0, 0.012, 0.024].forEach((offset, idx) => {
        const src = ctx.createBufferSource();
        src.buffer = this.noiseBuffer!;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 1350;
        bp.Q.value = 1.4;
        const g = ctx.createGain();
        const t = start + offset;
        const dur = idx === 2 ? 0.11 : 0.028;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime((idx === 2 ? 0.046 : 0.032) * gainScale, t + 0.003);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        src.connect(bp);
        bp.connect(g);
        g.connect(bus);
        if (idx === 2 && this.musicEchoInput) {
          const send = ctx.createGain();
          send.gain.value = 0.28;
          g.connect(send);
          send.connect(this.musicEchoInput);
        }
        src.start(t);
        src.stop(t + dur + 0.02);
      });
      return;
    }

    // 'gated': warm body + LP-filtered noise with sharp gated cutoff tail (~135ms)
    const body = ctx.createOscillator();
    body.type = 'triangle';
    body.frequency.setValueAtTime(185, start);
    body.frequency.exponentialRampToValueAtTime(115, start + 0.09);
    const bodyGain = ctx.createGain();
    bodyGain.gain.setValueAtTime(0.0001, start);
    bodyGain.gain.linearRampToValueAtTime(0.068 * gainScale, start + 0.004);
    bodyGain.gain.exponentialRampToValueAtTime(0.0001, start + 0.11);
    body.connect(bodyGain);
    bodyGain.connect(bus);
    body.start(start);
    body.stop(start + 0.13);

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1600;
    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.0001, start);
    noiseGain.gain.linearRampToValueAtTime(0.056 * gainScale, start + 0.005);
    noiseGain.gain.setValueAtTime(0.044 * gainScale, start + 0.085);
    noiseGain.gain.exponentialRampToValueAtTime(0.0001, start + 0.135);
    src.connect(lp);
    lp.connect(noiseGain);
    noiseGain.connect(bus);
    if (this.musicEchoInput) {
      const send = ctx.createGain();
      send.gain.value = 0.22;
      noiseGain.connect(send);
      send.connect(this.musicEchoInput);
    }
    src.start(start);
    src.stop(start + 0.155);
  }

  /** Warm silk-capped synth hi-hat (closed 42ms / open 150ms, LP-capped at 8200 Hz). */
  private playSynthHat(
    delaySec = 0,
    gainScale = 1,
    open = false,
    dest?: AudioNode,
  ): void {
    const nodes = this.getReadyNodes();
    if (!nodes || !this.noiseBuffer) return;
    if (this.sfxVolumes.music <= 0.001) return;
    const { ctx, out, baseOffsetSec } = nodes;
    const start = ctx.currentTime + baseOffsetSec + delaySec;
    const dur = open ? 0.15 : 0.042;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 4600;

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 8200;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime((open ? 0.019 : 0.015) * gainScale, start + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);

    src.connect(hp);
    hp.connect(lp);
    lp.connect(gain);
    gain.connect(dest ?? this.musicBusGain ?? out);
    src.start(start);
    src.stop(start + dur + 0.02);
  }

  playFireTrackPreview(track: Table2AudioTrackId): void {
    if (this.muted || this.sfxVolumes.music <= 0.001) return;
    playTable2TrackPreviewSnippet(track, this.createLofiVoices(1.1));
  }

  playMusicTrackPreview(track: PlayableMusicTrackId): void {
    if (this.muted || this.sfxVolumes.music <= 0.001) return;
    playTable1TrackPreviewSnippet(track, this.createLofiVoices(1.1));
  }

  stopAmbientMusic(): void {
    if (this.ambientMusicTimer !== null) {
      clearInterval(this.ambientMusicTimer);
      this.ambientMusicTimer = null;
    }
  }

  setAmbientMusicDucked(ducked: boolean): void {
    this.ambientDucked = ducked;
  }

  isAmbientMusicRunning(): boolean {
    return this.ambientMusicTimer !== null;
  }

  isAmbientMusicAudible(): boolean {
    return (
      this.ambientMusicTimer !== null &&
      !this.muted &&
      !this.appBackgrounded &&
      !this.musicPaused &&
      !this.ambientDucked &&
      this.catchMusicTimer === null &&
      this.itemShopMusicTimer === null &&
      this.bossMusicTimer === null &&
      this.titleMusicTimer === null &&
      this.sfxVolumes.music > 0.001
    );
  }

  private createLofiVoices(gainBoost = 1, dest?: AudioNode): LofiVoices {
    return {
      playLofiVoice: (type, freq, durationSec, peakGain, delaySec, cutoffHz, sendToEcho) =>
        this.playLofiVoice(type, freq, durationSec, peakGain * gainBoost, delaySec, cutoffHz, sendToEcho, dest),
      playLofiChord: (freqs, durationSec, peakGainPerNote, delaySec, cutoffHz) =>
        this.playLofiChord(freqs, durationSec, peakGainPerNote * gainBoost, delaySec, cutoffHz, dest),
      playLofiPad: (freqs, durationSec, peakGainPerNote, delaySec, cutoffHz) =>
        this.playLofiPad(freqs, durationSec, peakGainPerNote * gainBoost, delaySec, cutoffHz, dest),
      playLofiKick: (delaySec, gainScale = 1) =>
        this.playLofiKick(delaySec, gainScale * gainBoost, dest),
      playLofiBrush: (delaySec, gainLevel = 0.022) =>
        this.playLofiBrush(delaySec, gainLevel * gainBoost, dest),
      playMoodTexture: (mood, gainScale = 1) =>
        this.playMoodTexture(mood, gainScale * gainBoost, dest),
      playSynthPad: (freqs, durationSec, peakGainPerNote, delaySec, cutoffHz) =>
        this.playSynthPad(freqs, durationSec, peakGainPerNote * gainBoost, delaySec, cutoffHz, dest),
      playSynthBrass: (freqs, durationSec, peakGainPerNote, delaySec, cutoffHz) =>
        this.playSynthBrass(freqs, durationSec, peakGainPerNote * gainBoost, delaySec, cutoffHz, dest),
      playSynthBass: (freq, durationSec, peakGain, delaySec, cutoffHz, style) =>
        this.playSynthBass(freq, durationSec, peakGain * gainBoost, delaySec, cutoffHz, style, dest),
      playSynthArp: (freq, durationSec, peakGain, delaySec, cutoffHz, timbre) =>
        this.playSynthArp(freq, durationSec, peakGain * gainBoost, delaySec, cutoffHz, timbre, dest),
      playSynthLead: (freq, durationSec, peakGain, delaySec, cutoffHz, timbre) =>
        this.playSynthLead(freq, durationSec, peakGain * gainBoost, delaySec, cutoffHz, timbre, dest),
      playFourOnFloorKick: (delaySec, gainScale = 1, punch = 'punchy') =>
        this.playFourOnFloorKick(delaySec, gainScale * gainBoost, punch, dest),
      playGatedSnare: (delaySec, gainScale = 1, style = 'gated') =>
        this.playGatedSnare(delaySec, gainScale * gainBoost, style, dest),
      playSynthHat: (delaySec, gainScale = 1, open = false) =>
        this.playSynthHat(delaySec, gainScale * gainBoost, open, dest),
    };
  }

  private tickAmbientMusic(): void {
    // Yield cleanly when muted, backgrounded, paused, ducked, or during Capture Mode, Item Shop, Boss, or Title Screen
    if (
      this.muted ||
      this.appBackgrounded ||
      this.musicPaused ||
      this.ambientDucked ||
      this.catchMusicTimer !== null ||
      this.itemShopMusicTimer !== null ||
      this.bossMusicTimer !== null ||
      this.titleMusicTimer !== null
    ) {
      return;
    }
    if (this.sfxVolumes.music <= 0.001) return;

    const stepRaw = this.ambientMusicStep;
    const step512 = ((stepRaw % 512) + 512) % 512;
    const step = stepRaw % 32;
    this.ambientMusicStep += 1;

    const lofiVoices = this.createLofiVoices(1);

    if (this.theme === 'table3') {
      tickTable3AmbientStep(this.activeElectricTrack, step512, lofiVoices);
      return;
    }

    if (this.theme === 'table4') {
      tickTable4AmbientStep(this.activeGrassTrack, step512, lofiVoices);
      return;
    }

    if (this.theme === 'table5') {
      tickTable5AmbientStep(this.activeSteelTrack, step512, lofiVoices);
      return;
    }

    if (this.theme === 'table2') {
      tickTable2AmbientStep(this.getActiveFireTrack(), step512, lofiVoices);
      return;
    }

    if (this.theme === 'table1') {
      tickTable1AmbientStep(this.activePlayableTrack, step512, lofiVoices);
      return;
    }

    // Classic theme: relaxed retro arcade synth groove
    const classicBass = [
      130.81, 0, 196.0, 0, 146.83, 0, 220.0, 0,
      164.81, 0, 246.94, 0, 196.0, 0, 146.83, 0,
    ];
    const b = classicBass[step % 16];
    if (b > 0) {
      this.playToneSweep('triangle', b, b, 0.2, 0.055, 0, 'music', 0.5);
    }
  }

  startCaptureModeMusic(urgent = false): void {
    this.stopCaptureModeMusic();
    this.catchMusicStep = 0;
    this.catchMusicUrgent = urgent;
    const intervalMs = getAdventureMusicStepIntervalMs(urgent);
    this.tickCatchModeMusic();
    this.catchMusicTimer = setInterval(() => this.tickCatchModeMusic(), intervalMs);
  }

  setCaptureMusicUrgent(urgent: boolean): void {
    if (!this.catchMusicTimer || this.catchMusicUrgent === urgent) return;
    this.catchMusicUrgent = urgent;
    clearInterval(this.catchMusicTimer);
    const intervalMs = getAdventureMusicStepIntervalMs(urgent);
    this.catchMusicTimer = setInterval(() => this.tickCatchModeMusic(), intervalMs);
  }

  setCatchMusicPaused(paused: boolean): void {
    this.musicPaused = paused;
  }

  stopCaptureModeMusic(): void {
    if (this.catchMusicTimer !== null) {
      clearInterval(this.catchMusicTimer);
      this.catchMusicTimer = null;
    }
    this.catchMusicUrgent = false;
  }

  isCatchModeMusicPlaying(): boolean {
    return this.catchMusicTimer !== null;
  }

  isCaptureModeMusicUrgent(): boolean {
    return this.catchMusicUrgent;
  }

  private tickCatchModeMusic(): void {
    if (
      this.muted ||
      this.appBackgrounded ||
      this.musicPaused ||
      this.titleMusicTimer !== null ||
      this.itemShopMusicTimer !== null ||
      this.sfxVolumes.music <= 0.001
    ) {
      return;
    }
    if (!this.ctx || this.ctx.state !== 'running') return;

    const stepRaw = this.catchMusicStep;
    this.catchMusicStep += 1;

    const voices: AdventureMusicVoices = {
      playVoice: (type, freq, dur, peakGain, delaySec = 0, cutoffHz = 1050, sendToEcho = true) =>
        this.playLofiVoice(type, freq, dur, peakGain, delaySec, cutoffHz, sendToEcho),
      playLead: (freq, dur, peakGain, delaySec = 0, cutoffHz = 1280, timbre = 'rhodes') =>
        this.playLofiLead(freq, dur, peakGain, delaySec, cutoffHz, timbre),
      playChord: (freqs, dur, peakGainPerNote, delaySec = 0, cutoffHz = 980) =>
        this.playLofiChord(freqs, dur, peakGainPerNote, delaySec, cutoffHz),
      playPad: (freqs, dur, peakGainPerNote, delaySec = 0, cutoffHz = 820) =>
        this.playLofiPad(freqs, dur, peakGainPerNote, delaySec, cutoffHz),
      playKick: (delaySec = 0, gainScale = 1) => this.playLofiKick(delaySec, gainScale),
      playSnare: (delaySec = 0, gainScale = 1) =>
        this.playLofiSnare(delaySec, gainScale, 'rim'),
      playHat: (delaySec = 0, gainScale = 1) => this.playLofiHat(delaySec, gainScale),
      playBrush: (delaySec = 0, gainLevel = 0.014) => this.playLofiBrush(delaySec, gainLevel),
      playVinylCrackle: (gainScale = 0.7) => this.playMoodTexture('tape', gainScale),
      playSynthPad: (freqs, dur, peakGainPerNote, delaySec = 0, cutoffHz = 1320) =>
        this.playSynthPad(freqs, dur, peakGainPerNote, delaySec, cutoffHz),
      playSynthBrass: (freqs, dur, peakGainPerNote, delaySec = 0, cutoffHz = 1580) =>
        this.playSynthBrass(freqs, dur, peakGainPerNote, delaySec, cutoffHz),
      playSynthBass: (freq, dur, peakGain, delaySec = 0, cutoffHz = 660, style = 'analog') =>
        this.playSynthBass(freq, dur, peakGain, delaySec, cutoffHz, style),
      playSynthArp: (freq, dur, peakGain, delaySec = 0, cutoffHz = 1920, timbre = 'pluck') =>
        this.playSynthArp(freq, dur, peakGain, delaySec, cutoffHz, timbre),
      playSynthLead: (freq, dur, peakGain, delaySec = 0, cutoffHz = 1900, timbre = 'analog') =>
        this.playSynthLead(freq, dur, peakGain, delaySec, cutoffHz, timbre),
      playFourOnFloorKick: (delaySec = 0, gainScale = 1, punch = 'punchy') =>
        this.playFourOnFloorKick(delaySec, gainScale, punch),
      playGatedSnare: (delaySec = 0, gainScale = 1, style = 'clap') =>
        this.playGatedSnare(delaySec, gainScale, style),
      playSynthHat: (delaySec = 0, gainScale = 1, open = false) =>
        this.playSynthHat(delaySec, gainScale, open),
    };

    tickAdventureMusicStep(stepRaw, this.catchMusicUrgent, voices);
  }

  playFrenzyTargetChomp(): void {
    // Snappy jagged-teeth bite crunch + shimmering Psychic Fangs rising prism chord
    this.playNoiseBurst(0.065, 0.16, 2600, 2.2, 'special');
    this.playToneSweep('sawtooth', 260, 95, 0.09, 0.15, 0, 'special', 0.3);
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    notes.forEach((freq, i) => {
      this.playToneSweep('triangle', freq, freq * 1.02, 0.19, 0.11, 0.06 + i * 0.065, 'special', 0.55);
    });
  }

  playFrenzyTargetSpit(): void {
    // Energetic psychic wave release launching the ball out of FrenzyTarget's jaws
    this.playNoiseBurst(0.08, 0.12, 1800, 1.8, 'special');
    this.playToneSweep('square', 320, 880, 0.14, 0.11, 0, 'special', 0.4);
    this.playToneSweep('triangle', 640, 1180, 0.16, 0.09, 0.03, 'special', 0.45);
  }

  startItemShopMusic(): void {
    this.stopItemShopMusic();
    this.itemShopMusicStep = 0;
    this.tickItemShopMusic();
    this.itemShopMusicTimer = setInterval(() => this.tickItemShopMusic(), 156);
  }

  stopItemShopMusic(): void {
    if (this.itemShopMusicTimer !== null) {
      clearInterval(this.itemShopMusicTimer);
      this.itemShopMusicTimer = null;
    }
  }

  isItemShopMusicPlaying(): boolean {
    return this.itemShopMusicTimer !== null;
  }

  private tickItemShopMusic(): void {
    if (this.muted || this.appBackgrounded || this.musicPaused || this.sfxVolumes.music <= 0.001) return;
    const step128 = this.itemShopMusicStep % 128;
    const passB = step128 >= 64;
    const step = step128 % 64;
    const bar = Math.floor(step / 16);
    const barStep = step % 16;
    this.itemShopMusicStep += 1;

    // 64-step (x2-pass variation) 1980s VHS Mallsoft / Synth Lounge at ~96 BPM
    const chordsA: readonly (readonly number[])[] = [
      [174.61, 220.0, 261.63, 329.63], // Fmaj7
      [164.81, 196.0, 246.94, 293.66], // Em7
      [146.83, 220.0, 261.63, 329.63], // Dm9
      [130.81, 196.0, 246.94, 293.66], // Cmaj9
    ];
    const chordsB: readonly (readonly number[])[] = [
      [174.61, 220.0, 261.63, 349.23], // Fmaj7
      [196.0, 246.94, 293.66, 329.63], // G6
      [220.0, 261.63, 329.63, 392.0],  // Am7
      [196.0, 220.0, 261.63, 293.66],  // G9sus4
    ];
    const roots = passB ? [87.31, 98.0, 110.0, 98.0] : [87.31, 82.41, 73.42, 65.41];
    const chord = (passB ? chordsB : chordsA)[bar];

    if (barStep === 0) {
      if (bar === 0) this.playMoodTexture('tape', 0.65);
      this.playSynthPad(chord, 2.35, 0.022, 0, passB ? 1280 : 1140);
    }
    if (barStep === 0 || barStep === 6 || barStep === 10 || barStep === 14) {
      const oct = barStep === 10 ? 2 : 1;
      this.playSynthBass(roots[bar] * oct, 0.28, 0.05, 0, 520, 'analog');
    }
    if (barStep % 4 === 2 || (passB && barStep % 4 === 0)) {
      const idx = [0, 2, 3, 1][Math.floor(barStep / 2) % 4];
      this.playSynthArp(chord[idx] * 2, 0.34, 0.022, 0.008, 1780, passB ? 'glass' : 'bell');
    }
    const leadA: Record<number, number> = {
      0: 523.25, 6: 659.25, 12: 587.33,
      16: 493.88, 22: 587.33, 28: 523.25,
      32: 440.0, 38: 523.25, 44: 659.25,
      48: 587.33, 56: 523.25,
    };
    const leadB: Record<number, number> = {
      0: 659.25, 6: 783.99, 12: 659.25,
      16: 587.33, 22: 659.25, 28: 783.99,
      32: 659.25, 38: 587.33, 44: 523.25,
      48: 587.33, 54: 493.88, 60: 523.25,
    };
    const lf = (passB ? leadB : leadA)[step];
    if (lf) {
      this.playSynthLead(lf, 0.45, 0.026, 0.006, 1680, 'fmBell');
    }
    if (barStep % 4 === 0) {
      this.playFourOnFloorKick(0, 0.62, 'soft');
    }
    if (barStep === 4 || barStep === 12) {
      this.playGatedSnare(0.006, 0.48, 'rim');
    }
    if (barStep % 4 === 2) {
      this.playSynthHat(0.006, 0.36, false);
    }
  }

  playCannonFuse(): void {
    // Brief sizzling cannon fuse spark while barrel extends and aims
    this.playNoiseBurst(0.24, 0.08, 3600, 2.2, 'special');
    this.playToneSweep('triangle', 520, 780, 0.18, 0.05, 0.04, 'special', 0.4);
  }

  playCannonFire(): void {
    // Punchy nautical pirate cannon BOOM!
    this.playToneSweep('sine', 150, 36, 0.3, 0.38, 0, 'special', 0.22);
    this.playToneSweep('triangle', 220, 52, 0.2, 0.24, 0.01, 'special', 0.2);
    this.playNoiseBurst(0.22, 0.3, 520, 0.9, 'special');
    this.playNoiseBurst(0.11, 0.18, 1600, 1.4, 'special');
  }

  playMenuTick(): void {
    // Crisp retro menu blip when cycling Tables on the Title Screen
    this.playToneSweep('triangle', 660, 880, 0.055, 0.1, 0, 'point', 0.35);
  }

  playGameStart(): void {
    // Cheerful 4-note arcade start jingle when launching a Table
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, i) => {
      this.playToneSweep('triangle', freq, freq * 1.01, 0.11, 0.16, i * 0.065, 'special', 0.5);
    });
  }

  startTitleMusic(): void {
    this.titleMusicRequested = true;
    if (this.titleMusicTimer !== null) return;
    this.titleMusicStep = 0;
    this.titleMedleyIndex = 0;
    this.titleMedleyStepInSlot = 0;
    const immediate = Boolean(this.ctx && this.ctx.state === 'running');
    this.scheduleTitleMusicStep(immediate);
  }

  stopTitleMusic(): void {
    this.titleMusicRequested = false;
    if (this.titleMusicTimer !== null) {
      clearTimeout(this.titleMusicTimer);
      this.titleMusicTimer = null;
    }
  }

  isTitleMusicPlaying(): boolean {
    return this.titleMusicTimer !== null;
  }

  isTitleMusicAudible(): boolean {
    return (
      this.titleMusicTimer !== null &&
      this.isAudioUnlocked() &&
      !this.muted &&
      !this.appBackgrounded &&
      this.sfxVolumes.music > 0.001
    );
  }

  private scheduleTitleMusicStep(runNow = false): void {
    if (!this.titleMusicRequested) {
      this.titleMusicTimer = null;
      return;
    }
    if (runNow) {
      this.tickTitleMusic();
    }
    if (!this.titleMusicRequested) {
      this.titleMusicTimer = null;
      return;
    }
    const slot = TITLE_MEDLEY_SLOTS[this.titleMedleyIndex] ?? TITLE_MEDLEY_SLOTS[0];
    this.titleMusicTimer = setTimeout(() => {
      this.titleMusicTimer = null;
      this.scheduleTitleMusicStep(true);
    }, slot.stepMs);
  }

  private tickTitleMusicNow(): void {
    if (!this.titleMusicRequested) return;
    if (this.titleMusicTimer !== null) {
      clearTimeout(this.titleMusicTimer);
      this.titleMusicTimer = null;
    }
    this.scheduleTitleMusicStep(true);
  }

  private tickTitleMusic(): void {
    if (!this.titleMusicRequested) return;
    if (this.muted || this.appBackgrounded || this.sfxVolumes.music <= 0.001) return;
    if (!this.ctx || this.ctx.state !== 'running') return;

    const slot = TITLE_MEDLEY_SLOTS[this.titleMedleyIndex] ?? TITLE_MEDLEY_SLOTS[0];
    const s = this.titleMedleyStepInSlot;
    // Start straight in full groove: 4 bars Groove A (step512 128..191) + 4 bars Section B Lift (step512 256..319)
    const step512 = s < 64 ? 128 + s : 256 + (s - 64);

    this.titleMusicStep += 1;
    this.titleMedleyStepInSlot += 1;
    if (this.titleMedleyStepInSlot >= TITLE_MEDLEY_STEPS_PER_SLOT) {
      this.titleMedleyStepInSlot = 0;
      this.titleMedleyIndex = (this.titleMedleyIndex + 1) % TITLE_MEDLEY_SLOTS.length;
    }

    const voices = this.createLofiVoices(1.22);
    if (slot.tableId === 'table1') {
      tickTable1AmbientStep('t1Track1', step512, voices);
    } else if (slot.tableId === 'table2') {
      tickTable2AmbientStep('emberLounge', step512, voices);
    } else if (slot.tableId === 'table3') {
      tickTable3AmbientStep('spark-lounge', step512, voices);
    } else if (slot.tableId === 'table4') {
      tickTable4AmbientStep('canopy-lounge', step512, voices);
    } else {
      tickTable5AmbientStep('forge-lounge', step512, voices);
    }
  }

  playSkywayLaunch(): void {
    // Shimmering aqua-gold crystal launch surge
    this.playNoiseBurst(0.2, 0.22, 1950, 1.35, 'special');
    this.playToneSweep('sine', 392.0, 987.77, 0.22, 0.24, 0, 'special', 0.5);
    this.playToneSweep('triangle', 587.33, 1318.5, 0.2, 0.18, 0.035, 'special', 0.55);
  }

  playDiverterClick(): void {
    // Crisp mechanical crystal diverter switch snap
    this.playToneSweep('square', 780, 1180, 0.04, 0.16, 0, 'flipper');
    this.playNoiseBurst(0.018, 0.14, 2400, 2.2, 'flipper');
  }

  playShellSnap(isImpact = false): void {
    // Crisp hollow ClampB clam-shell clack on chute seal or live-ball deflection
    if (isImpact) {
      this.playToneSweep('triangle', 560, 210, 0.065, 0.2, 0, 'bumper');
      this.playToneSweep('square', 1460, 680, 0.028, 0.12, 0, 'flipper');
      this.playNoiseBurst(0.028, 0.16, 2250, 2.1, 'flipper');
    } else {
      this.playToneSweep('triangle', 440, 165, 0.06, 0.18, 0, 'flipper');
      this.playToneSweep('square', 1240, 520, 0.024, 0.11, 0, 'flipper');
      this.playNoiseBurst(0.022, 0.14, 2050, 2.3, 'flipper');
    }
  }

  playRescueBoostFire(): void {
    // Deep retro ink-cannon bloop-pop blasting up the Hydro-Barrel chute
    this.playToneSweep('sine', 165, 420, 0.085, 0.28, 0, 'special', 0.45);
    this.playToneSweep('triangle', 260, 580, 0.075, 0.2, 0.015, 'special', 0.35);
    this.playNoiseBurst(0.05, 0.18, 1250, 1.4, 'special');
  }

  playRescueBoostImpact(): void {
    // Punchy mid-air ink-splat boom launching the ball out of the chute!
    this.playToneSweep('sawtooth', 320, 95, 0.14, 0.24, 0, 'special');
    this.playToneSweep('sine', 520, 180, 0.12, 0.28, 0.01, 'special', 0.5);
    this.playNoiseBurst(0.095, 0.26, 1550, 1.1, 'special');
  }

  playAbyssalWarp(): void {
    // Deep subterranean cave vortex plunge / return whoosh
    this.playNoiseBurst(0.32, 0.24, 900, 1.2, 'special');
    this.playToneSweep('sine', 420, 110, 0.28, 0.26, 0, 'special', 0.55);
    this.playToneSweep('triangle', 620, 210, 0.24, 0.2, 0.06, 'special', 0.5);
  }

  playPillarShatter(): void {
    // Crystalline coral stalagmite crack shattering Boss1Core's guard!
    this.playToneSweep('square', 980, 1620, 0.07, 0.18, 0, 'special');
    this.playToneSweep('triangle', 1420, 740, 0.12, 0.2, 0.03, 'special');
    this.playNoiseBurst(0.06, 0.18, 2800, 2.0, 'special');
  }

  playPowerSlamTelegraph(): void {
    // Rising danger warning whine before PowerSlam ground-slam
    this.playToneSweep('sawtooth', 190, 460, 0.22, 0.2, 0, 'special');
    this.playToneSweep('square', 380, 620, 0.14, 0.14, 0.12, 'special');
  }

  playPowerSlamSlam(): void {
    // Heavy subterranean PowerSlam ground-slam impact boom!
    this.playToneSweep('sawtooth', 160, 48, 0.24, 0.34, 0, 'special');
    this.playToneSweep('triangle', 220, 62, 0.2, 0.3, 0.01, 'special');
    this.playNoiseBurst(0.18, 0.32, 720, 0.9, 'special');
  }

  playTableBoss1Emerge(): void {
    // Dramatic Table1 Final Boss wave swell + shimmering aquatic cry
    this.playNoiseBurst(0.32, 0.3, 1150, 1.0, 'special');
    this.playToneSweep('sine', 261.63, 523.25, 0.14, 0.28, 0, 'special', 0.6);
    this.playToneSweep('triangle', 392.0, 783.99, 0.16, 0.28, 0.09, 'special', 0.6);
    this.playToneSweep('sine', 523.25, 1046.5, 0.22, 0.3, 0.18, 'special', 0.65);
    this.playToneSweep('triangle', 1046.5, 1318.5, 0.3, 0.26, 0.3, 'special', 0.68);
  }

  playTableBoss1Shot(): void {
    // Pressurized Water Pulse orb launch
    this.playToneSweep('sine', 640, 260, 0.12, 0.22, 0, 'special', 0.4);
    this.playToneSweep('triangle', 880, 420, 0.09, 0.14, 0.02, 'special', 0.35);
    this.playNoiseBurst(0.055, 0.16, 1750, 1.6, 'special');
  }

  playTableBoss1Repel(): void {
    // Splashy hydro-burst pushing the ball back!
    this.playNoiseBurst(0.11, 0.28, 1350, 1.2, 'special');
    this.playToneSweep('sine', 220, 560, 0.11, 0.28, 0, 'special', 0.45);
    this.playToneSweep('sawtooth', 320, 140, 0.1, 0.16, 0.02, 'special');
  }

  playTableBoss1Hit(): void {
    // Crisp boss impact + rising crystal chime
    this.playNoiseBurst(0.06, 0.24, 1550, 1.5, 'special');
    this.playToneSweep('square', 440, 659.25, 0.065, 0.22, 0, 'special');
    this.playToneSweep('triangle', 659.25, 987.77, 0.11, 0.26, 0.06, 'special', 0.5);
  }

  playTableBoss1Victory(): void {
    // Grand Table Leader / Final Boss Victory Fanfare!
    const fanfare = [523.25, 659.25, 783.99, 1046.5, 987.77, 1046.5, 1318.5];
    fanfare.forEach((f, idx) => {
      const isLast = idx === fanfare.length - 1;
      this.playToneSweep(
        isLast ? 'triangle' : 'square',
        f,
        f * 1.008,
        isLast ? 0.36 : 0.095,
        isLast ? 0.32 : 0.22,
        idx * 0.085,
        'special',
        0.65,
      );
    });
    this.playNoiseBurst(0.22, 0.2, 2200, 1.4, 'special', 0.45);
  }

  startBossMusic(mode: BossMusicMode = 'main', enraged = false): void {
    this.stopBossMusic();
    this.bossMusicMode = mode;
    this.bossMusicEnraged = enraged;
    this.bossMusicStep = 0;
    if (this.bossMusicGain && this.ctx) {
      const now = this.ctx.currentTime;
      this.bossMusicGain.gain.cancelScheduledValues(now);
      this.bossMusicGain.gain.setValueAtTime(0.08, now);
      this.bossMusicGain.gain.setTargetAtTime(1, now, 0.08);
    }
    const intervalMs = getBossMusicStepIntervalMs(mode, enraged);
    this.bossMusicTimer = setInterval(() => this.tickBossMusic(), intervalMs);
    if (this.ctx && this.ctx.state === 'running') {
      this.tickBossMusic();
    }
  }

  /** Smoothly ducks the bossMusicGain sub-mix so impact/upgrade SFX punch cleanly over boss music. */
  duckBossMusic(duckLevel = 0.45, holdMs = 180): void {
    if (!this.bossMusicGain || !this.ctx) return;
    const target = Math.max(0.1, Math.min(1, duckLevel));
    const now = this.ctx.currentTime;
    this.bossMusicGain.gain.cancelScheduledValues(now);
    this.bossMusicGain.gain.setTargetAtTime(target, now, 0.018);
    if (this.bossDuckResetTimer !== null) {
      clearTimeout(this.bossDuckResetTimer);
      this.bossDuckResetTimer = null;
    }
    this.bossDuckResetTimer = setTimeout(() => {
      this.bossDuckResetTimer = null;
      if (this.bossMusicGain && this.ctx) {
        this.bossMusicGain.gain.setTargetAtTime(1, this.ctx.currentTime, 0.09);
      }
    }, Math.max(40, holdMs));
  }

  setBossMusicEnraged(enraged: boolean): void {
    const prev = this.bossMusicEnraged;
    this.bossMusicEnraged = enraged;
    if (this.bossMusicTimer !== null && prev !== enraged) {
      clearInterval(this.bossMusicTimer);
      const intervalMs = getBossMusicStepIntervalMs(this.bossMusicMode, enraged);
      this.bossMusicTimer = setInterval(() => this.tickBossMusic(), intervalMs);
    }
  }

  stopBossMusic(): void {
    if (this.bossMusicTimer !== null) {
      clearInterval(this.bossMusicTimer);
      this.bossMusicTimer = null;
    }
    if (this.bossDuckResetTimer !== null) {
      clearTimeout(this.bossDuckResetTimer);
      this.bossDuckResetTimer = null;
    }
    if (this.bossMusicGain && this.ctx) {
      const now = this.ctx.currentTime;
      this.bossMusicGain.gain.cancelScheduledValues(now);
      this.bossMusicGain.gain.setTargetAtTime(1, now, 0.05);
    }
    this.bossMusicEnraged = false;
  }

  isBossMusicPlaying(): boolean {
    return this.bossMusicTimer !== null;
  }

  private tickBossMusic(): void {
    if (
      this.muted ||
      this.appBackgrounded ||
      this.musicPaused ||
      this.catchMusicTimer !== null ||
      this.titleMusicTimer !== null ||
      this.itemShopMusicTimer !== null ||
      this.sfxVolumes.music <= 0.001
    ) {
      return;
    }
    if (!this.ctx || this.ctx.state !== 'running') return;

    const stepRaw = this.bossMusicStep;
    this.bossMusicStep += 1;
    const bossBus = this.bossMusicGain ?? undefined;

    const voices: BossMusicVoices = {
      playVoice: (type, freq, dur, peakGain, delaySec = 0, cutoffHz = 1000, sendToEcho = true) =>
        this.playLofiVoice(type, freq, dur, peakGain, delaySec, cutoffHz, sendToEcho, bossBus),
      playLead: (freq, dur, peakGain, delaySec = 0, cutoffHz = 1220, timbre = 'keys') =>
        this.playLofiLead(freq, dur, peakGain, delaySec, cutoffHz, timbre, bossBus),
      playChord: (freqs, dur, peakGainPerNote, delaySec = 0, cutoffHz = 940) =>
        this.playLofiChord(freqs, dur, peakGainPerNote, delaySec, cutoffHz, bossBus),
      playPad: (freqs, dur, peakGainPerNote, delaySec = 0, cutoffHz = 780) =>
        this.playLofiPad(freqs, dur, peakGainPerNote, delaySec, cutoffHz, bossBus),
      playKick: (delaySec = 0, gainScale = 1) => this.playLofiKick(delaySec, gainScale, bossBus),
      playSnare: (delaySec = 0, gainScale = 1) =>
        this.playLofiSnare(delaySec, gainScale, 'boomBap', bossBus),
      playHat: (delaySec = 0, gainScale = 1) => this.playLofiHat(delaySec, gainScale, bossBus),
      playBrush: (delaySec = 0, gainLevel = 0.014) =>
        this.playLofiBrush(delaySec, gainLevel, bossBus),
      playVinylCrackle: (gainScale = 0.7) => this.playMoodTexture('tape', gainScale, bossBus),
      playSynthPad: (freqs, dur, peakGainPerNote, delaySec = 0, cutoffHz = 1200) =>
        this.playSynthPad(freqs, dur, peakGainPerNote, delaySec, cutoffHz, bossBus),
      playSynthBrass: (freqs, dur, peakGainPerNote, delaySec = 0, cutoffHz = 1600) =>
        this.playSynthBrass(freqs, dur, peakGainPerNote, delaySec, cutoffHz, bossBus),
      playSynthBass: (freq, dur, peakGain, delaySec = 0, cutoffHz = 700, style = 'octave') =>
        this.playSynthBass(freq, dur, peakGain, delaySec, cutoffHz, style, bossBus),
      playSynthArp: (freq, dur, peakGain, delaySec = 0, cutoffHz = 1980, timbre = 'glass') =>
        this.playSynthArp(freq, dur, peakGain, delaySec, cutoffHz, timbre, bossBus),
      playSynthLead: (freq, dur, peakGain, delaySec = 0, cutoffHz = 1980, timbre = 'brassLead') =>
        this.playSynthLead(freq, dur, peakGain, delaySec, cutoffHz, timbre, bossBus),
      playFourOnFloorKick: (delaySec = 0, gainScale = 1, punch = 'punchy') =>
        this.playFourOnFloorKick(delaySec, gainScale, punch, bossBus),
      playGatedSnare: (delaySec = 0, gainScale = 1, style = 'gated') =>
        this.playGatedSnare(delaySec, gainScale, style, bossBus),
      playSynthHat: (delaySec = 0, gainScale = 1, open = false) =>
        this.playSynthHat(delaySec, gainScale, open, bossBus),
    };

    tickBossMusicStep(this.bossMusicMode, stepRaw, this.bossMusicEnraged, voices);
  }

  /** Table 3: ScoutNode amber whisker-pulse rollover chirp (routed via sfxGain). */
  playElectricScoutPulse(): void {
    this.playToneSweep('triangle', 880, 1174.66, 0.065, 0.2, 0, 'point');
    this.playToneSweep('sine', 1318.5, 1396.9, 0.075, 0.16, 0.045, 'point');
  }

  /** Table 3: CapacitorNode static-charge step & tier-2 discharge burst (routed via sfxGain). */
  playElectricCapacitorStep(tier: number): void {
    if (tier <= 1) {
      this.playToneSweep('triangle', 523.25, 659.25, 0.11, 0.2, 0, 'special');
      this.playNoiseBurst(0.035, 0.1, 2400, 2.2, 'special', 0.02);
      return;
    }
    if (tier === 2) {
      this.playToneSweep('triangle', 659.25, 987.77, 0.14, 0.24, 0, 'special');
      this.playNoiseBurst(0.06, 0.14, 2800, 2.4, 'special', 0.04);
      return;
    }
    // Full static discharge release
    this.playToneSweep('sawtooth', 440, 1320, 0.16, 0.22, 0, 'special');
    this.playToneSweep('triangle', 880, 260, 0.22, 0.2, 0.06, 'special');
    this.playNoiseBurst(0.14, 0.22, 1950, 1.5, 'special', 0.02);
  }

  /** Table 3: SweepC cross-lane arc snap (routed via sfxGain). */
  playElectricSweepSnap(): void {
    this.playToneSweep('triangle', 740, 1046.5, 0.065, 0.2, 0, 'special');
    this.playNoiseBurst(0.042, 0.14, 2600, 2.6, 'special', 0.01);
  }

  /** Table 3: BossStage2 -> Boss3Core dynamo upgrade cue with boss ducking. */
  playBossUpgradeCue(): void {
    this.duckBossMusic(0.38, 420);
    const notes = [261.63, 392.0, 523.25, 783.99];
    notes.forEach((f, idx) => {
      this.playToneSweep('triangle', f, f * 1.12, 0.18, 0.2, idx * 0.09, 'special');
    });
    this.playNoiseBurst(0.22, 0.18, 1800, 1.4, 'special', 0.28);
  }

  /** Table 3: BossStage2/Boss3Core impact cue (vulnerable crunch vs. shielded ping). */
  playElectricBossHit(vulnerable: boolean): void {
    this.duckBossMusic(0.48, 170);
    if (vulnerable) {
      this.playToneSweep('sawtooth', 240, 88, 0.12, 0.26, 0, 'special');
      this.playToneSweep('triangle', 660, 320, 0.09, 0.18, 0.03, 'special');
      this.playNoiseBurst(0.065, 0.2, 1650, 1.5, 'special', 0);
      return;
    }
    this.playToneSweep('sine', 980, 1280, 0.08, 0.18, 0, 'special');
    this.playNoiseBurst(0.025, 0.12, 3200, 3.2, 'special', 0);
  }

  /** Table 3: Boss3Core defeat fanfare chord (routed via sfxGain). */
  playBossDefeatCue(): void {
    this.duckBossMusic(0.35, 450);
    const chord = [523.25, 659.25, 783.99, 1046.5];
    chord.forEach((f, idx) => {
      this.playToneSweep('triangle', f, f * 1.005, 0.42, 0.16, idx * 0.06, 'special', 0.45);
    });
    this.playNoiseBurst(0.18, 0.15, 2200, 1.3, 'special', 0.18);
  }

  playXpOrbCollect(orbIndex: number): void {
    const notes = [523.25, 659.25, 783.99];
    const base = notes[Math.max(0, Math.min(2, orbIndex))];
    this.playToneSweep('triangle', base, base * 1.25, 0.14, 0.18, 0, 'special');
    this.playToneSweep('sine', base * 1.5, base * 2, 0.18, 0.14, 0.06, 'special');
  }

  playUpgradeFanfare(): void {
    const shimmer = [392.0, 440.0, 493.88, 523.25, 587.33, 659.25, 783.99];
    shimmer.forEach((f, idx) => {
      this.playToneSweep('triangle', f, f * 1.01, 0.14, 0.13, idx * 0.11, 'special');
    });
    [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) => {
      this.playToneSweep('sine', f, f, 0.55, 0.12, 0.92 + idx * 0.02, 'special');
    });
  }

  playAchievementUnlock(tier: 'bronze' | 'silver' | 'gold'): void {
    const notes =
      tier === 'gold'
        ? [523.25, 659.25, 783.99, 1046.5, 1318.5]
        : tier === 'silver'
          ? [523.25, 659.25, 783.99, 1046.5]
          : [523.25, 659.25, 783.99];
    notes.forEach((f, idx) => {
      const isLast = idx === notes.length - 1;
      this.playToneSweep(
        isLast ? 'triangle' : 'square',
        f,
        f * 1.008,
        isLast ? 0.24 : 0.065,
        isLast ? 0.24 : 0.17,
        idx * 0.06,
        'special',
        0.55,
      );
    });
  }
}
