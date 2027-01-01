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
import {
  renderAnalogSweep,
  renderCyberChord,
  renderShapedNoise,
  renderTelemetryBurst,
  type AnalogSweepOptions,
  type CyberChordOptions,
  type CyberSfxVoiceContext,
  type ShapedNoiseOptions,
  type TableBossAudioEvent,
  type TelemetryBurstOptions,
  type ThreatAudioTier,
} from './CyberSfxVoices';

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
  private musicDuckGain: GainNode | null = null;
  private musicBusGain: GainNode | null = null;
  private bossMusicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private specialSpaceInput: GainNode | null = null;
  private categoryBusGains: Record<Exclude<SfxCategory, 'music'>, GainNode | null> = {
    flipper: null,
    bumper: null,
    point: null,
    special: null,
  };
  private routingProbe: ((category: SfxCategory, method: string) => void) | null = null;
  private activeProbeMethod = '';
  private bossDuckResetTimer: ReturnType<typeof setTimeout> | null = null;
  private activeMusicDuckResetTimer: ReturnType<typeof setTimeout> | null = null;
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
      ['playCrewSyncEscalation', () => this.playCrewSyncEscalation(2)],
      ['playObjectiveStepComplete', () => this.playObjectiveStepComplete('EXEC')],
      ['playPostMissionTick', () => this.playPostMissionTick()],
      ['playRoeLockoutAlarm', () => this.playRoeLockoutAlarm()],
      ['playRoeWaiverDeflect', () => this.playRoeWaiverDeflect()],
      ['playMissionCompleteFanfare(S)', () => this.playMissionCompleteFanfare('S')],
      ['playThreatEncounterStart(malware)', () => this.playThreatEncounterStart('malware', 'table1')],
      ['playThreatEncounterStart(apt)', () => this.playThreatEncounterStart('apt', 'table2')],
      ['playMiniBossSpawn(table2)', () => this.playMiniBossSpawn('table2')],
      ['playMiniBossSpawn(table5)', () => this.playMiniBossSpawn('table5')],
      ['playTableBossCue(warp,table1)', () => this.playTableBossCue('warp', 'table1')],
      ['playTableBossCue(hit,table2)', () => this.playTableBossCue('hit', 'table2')],
      ['playTableBossCue(crit,table3)', () => this.playTableBossCue('crit', 'table3')],
      ['playTableBossCue(guardBlock,table4)', () => this.playTableBossCue('guardBlock', 'table4')],
      ['playTableBossCue(pillarShatter,table5)', () => this.playTableBossCue('pillarShatter', 'table5')],
      ['playTableBossCue(hazardSpawn,table1)', () => this.playTableBossCue('hazardSpawn', 'table1')],
      ['playTableBossCue(telegraph,table2)', () => this.playTableBossCue('telegraph', 'table2')],
      ['playTableBossCue(slam,table3)', () => this.playTableBossCue('slam', 'table3')],
      ['playTableBossCue(enraged,table5)', () => this.playTableBossCue('enraged', 'table5')],
      ['playTableBossCue(victory,table1)', () => this.playTableBossCue('victory', 'table1')],
      ['playMultiballLaunch(table2)', () => this.playMultiballLaunch('table2')],
      ['playConsumableDeploy', () => this.playConsumableDeploy('th_yara_sweep')],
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
      // Warm 2-note VHS synth-bell chord preview scaled by music volume
      this.emitCyberChord([392.0, 493.88, 587.33], {
        type: 'triangle',
        durationSec: 0.24,
        peakGainPerNote: 0.065,
        category: 'music',
        filterStartHz: 1550,
        filterEndHz: 780,
        detuneCents: 6,
      });
      this.emitCyberChord([493.88, 659.25, 783.99], {
        type: 'sine',
        durationSec: 0.3,
        peakGainPerNote: 0.06,
        startOffsetSec: 0.14,
        category: 'music',
        filterStartHz: 1750,
        filterEndHz: 920,
        detuneCents: 5,
      });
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

      // Dedicated real-time per-category sub-mix buses for instant slider response & smart ducking
      this.musicDuckGain = this.ctx.createGain();
      this.musicDuckGain.gain.value = 1;
      this.musicDuckGain.connect(this.compressor);

      this.musicBusGain = this.ctx.createGain();
      this.musicBusGain.gain.value = this.sfxVolumes.music;
      this.musicBusGain.connect(this.musicDuckGain);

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

      // Dedicated VHS tape slapback FX send STRICTLY inside categoryBusGains.special
      // so the SPECIAL mixer slider controls both dry & wet with zero cross-bus leakage.
      this.specialSpaceInput = this.ctx.createGain();
      this.specialSpaceInput.gain.value = 1;
      const specialDelay = this.ctx.createDelay(0.5);
      specialDelay.delayTime.value = 0.115;
      const specialEchoFilter = this.ctx.createBiquadFilter();
      specialEchoFilter.type = 'lowpass';
      specialEchoFilter.frequency.value = 1750;
      specialEchoFilter.Q.value = 0.75;
      const specialFeedback = this.ctx.createGain();
      specialFeedback.gain.value = 0.22;
      const specialWet = this.ctx.createGain();
      specialWet.gain.value = 0.2;

      this.specialSpaceInput.connect(specialDelay);
      specialDelay.connect(specialEchoFilter);
      specialEchoFilter.connect(specialFeedback);
      specialFeedback.connect(specialDelay);
      specialEchoFilter.connect(specialWet);
      specialWet.connect(this.categoryBusGains.special!);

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

  private createCyberVoiceContext(
    ctx: AudioContext,
    out: DynamicsCompressorNode,
    baseOffsetSec: number,
  ): CyberSfxVoiceContext {
    return {
      ctx,
      noiseBuffer: this.noiseBuffer,
      baseOffsetSec,
      getBus: (cat) => this.getBusForCategory(cat, out),
      getSpecialSpaceSend: () => this.specialSpaceInput,
    };
  }

  private emitAnalogSweep(opts: AnalogSweepOptions): void {
    const resolvedCategory: SfxCategory = opts.category ?? 'special';
    const scale = this.getCategoryScale(resolvedCategory);
    if (scale <= 0.0005) return;
    if (this.routingProbe) {
      this.routingProbe(resolvedCategory, this.activeProbeMethod);
      return;
    }
    const ready = this.getReadyNodes();
    if (!ready) return;
    renderAnalogSweep(this.createCyberVoiceContext(ready.ctx, ready.out, ready.baseOffsetSec), {
      ...opts,
      category: resolvedCategory,
    });
  }

  private emitShapedNoise(opts: ShapedNoiseOptions): void {
    const resolvedCategory: SfxCategory = opts.category ?? 'special';
    const scale = this.getCategoryScale(resolvedCategory);
    if (scale <= 0.0005) return;
    if (this.routingProbe) {
      this.routingProbe(resolvedCategory, this.activeProbeMethod);
      return;
    }
    const ready = this.getReadyNodes();
    if (!ready || !this.noiseBuffer) return;
    renderShapedNoise(this.createCyberVoiceContext(ready.ctx, ready.out, ready.baseOffsetSec), {
      ...opts,
      category: resolvedCategory,
    });
  }

  private emitCyberChord(freqs: readonly number[], opts: CyberChordOptions): void {
    const resolvedCategory: SfxCategory = opts.category ?? 'special';
    const scale = this.getCategoryScale(resolvedCategory);
    if (scale <= 0.0005) return;
    if (this.routingProbe) {
      this.routingProbe(resolvedCategory, this.activeProbeMethod);
      return;
    }
    const ready = this.getReadyNodes();
    if (!ready) return;
    renderCyberChord(
      this.createCyberVoiceContext(ready.ctx, ready.out, ready.baseOffsetSec),
      freqs,
      { ...opts, category: resolvedCategory },
    );
  }

  private emitTelemetryBurst(
    freqs: readonly number[],
    stepSec: number,
    opts: TelemetryBurstOptions = {},
  ): void {
    const resolvedCategory: SfxCategory = opts.category ?? 'special';
    const scale = this.getCategoryScale(resolvedCategory);
    if (scale <= 0.0005) return;
    if (this.routingProbe) {
      this.routingProbe(resolvedCategory, this.activeProbeMethod);
      return;
    }
    const ready = this.getReadyNodes();
    if (!ready) return;
    renderTelemetryBurst(
      this.createCyberVoiceContext(ready.ctx, ready.out, ready.baseOffsetSec),
      freqs,
      stepSec,
      { ...opts, category: resolvedCategory },
    );
  }

  /** Smoothly ducks active ambient/boss music via musicDuckGain without altering the user music slider. */
  duckActiveMusic(duckLevel = 0.45, holdMs = 260): void {
    if (!this.musicDuckGain || !this.ctx || this.routingProbe) return;
    const target = Math.max(0.12, Math.min(1, duckLevel));
    const now = this.ctx.currentTime;
    this.musicDuckGain.gain.cancelScheduledValues(now);
    this.musicDuckGain.gain.setTargetAtTime(target, now, 0.018);
    if (this.activeMusicDuckResetTimer !== null) {
      clearTimeout(this.activeMusicDuckResetTimer);
      this.activeMusicDuckResetTimer = null;
    }
    this.activeMusicDuckResetTimer = setTimeout(() => {
      this.activeMusicDuckResetTimer = null;
      if (this.musicDuckGain && this.ctx) {
        this.musicDuckGain.gain.setTargetAtTime(1, this.ctx.currentTime, 0.11);
      }
    }, Math.max(40, holdMs));
  }

  playFlipperUp(): void {
    // Tight analog solenoid snap (bone-dry mechanical core)
    this.emitAnalogSweep({
      type: 'triangle',
      startFreq: 165,
      endFreq: 68,
      durationSec: 0.042,
      peakGain: 0.28,
      category: 'flipper',
      filterType: 'lowpass',
      filterStartHz: 1100,
      filterEndHz: 380,
    });
    this.emitAnalogSweep({
      type: 'square',
      startFreq: 210,
      endFreq: 95,
      durationSec: 0.018,
      peakGain: 0.11,
      category: 'flipper',
      filterType: 'bandpass',
      filterStartHz: 950,
      filterEndHz: 520,
      filterQ: 1.5,
    });
    this.emitShapedNoise({
      durationSec: 0.024,
      peakGain: 0.22,
      category: 'flipper',
      filterType: 'bandpass',
      startFreqHz: 1850,
      endFreqHz: 1050,
      q: 1.8,
    });
  }

  playFlipperDown(): void {
    // Soft mechanical solenoid release (bone-dry)
    this.emitAnalogSweep({
      type: 'triangle',
      startFreq: 108,
      endFreq: 48,
      durationSec: 0.036,
      peakGain: 0.19,
      category: 'flipper',
      filterType: 'lowpass',
      filterStartHz: 780,
      filterEndHz: 260,
    });
    this.emitShapedNoise({
      durationSec: 0.02,
      peakGain: 0.14,
      category: 'flipper',
      filterType: 'bandpass',
      startFreqHz: 1100,
      endFreqHz: 620,
      q: 1.6,
    });
  }

  playPopBumper(): void {
    if (this.theme === 'table1') {
      // Threat Hunting: crisp cyan SOC sonar-ping + punchy solenoid pop
      this.emitAnalogSweep({
        type: 'triangle',
        startFreq: 290,
        endFreq: 92,
        durationSec: 0.08,
        peakGain: 0.34,
        category: 'bumper',
        filterType: 'lowpass',
        filterStartHz: 1400,
        filterEndHz: 420,
      });
      this.emitAnalogSweep({
        type: 'sine',
        startFreq: 520,
        endFreq: 1040,
        durationSec: 0.075,
        peakGain: 0.2,
        startOffsetSec: 0.008,
        category: 'bumper',
      });
      this.emitShapedNoise({
        durationSec: 0.02,
        peakGain: 0.18,
        category: 'bumper',
        filterType: 'bandpass',
        startFreqHz: 2100,
        endFreqHz: 1300,
        q: 2.0,
      });
      return;
    }
    if (this.theme === 'table2') {
      // Pentesting: gritty red-team static/packet crackle + overdriven analog thump
      this.emitAnalogSweep({
        type: 'sawtooth',
        startFreq: 310,
        endFreq: 86,
        durationSec: 0.085,
        peakGain: 0.26,
        category: 'bumper',
        detuneCents: 10,
        filterType: 'lowpass',
        filterStartHz: 1650,
        filterEndHz: 340,
        filterQ: 1.6,
      });
      this.emitShapedNoise({
        durationSec: 0.032,
        peakGain: 0.26,
        category: 'bumper',
        filterType: 'bandpass',
        startFreqHz: 2600,
        endFreqHz: 1200,
        q: 1.8,
      });
      return;
    }
    if (this.theme === 'table3') {
      // Incident Response: high-voltage forensic arc snap + resonant amber chime
      this.emitAnalogSweep({
        type: 'triangle',
        startFreq: 320,
        endFreq: 96,
        durationSec: 0.075,
        peakGain: 0.3,
        category: 'bumper',
      });
      this.emitAnalogSweep({
        type: 'sine',
        startFreq: 880,
        endFreq: 1320,
        durationSec: 0.06,
        peakGain: 0.16,
        startOffsetSec: 0.005,
        category: 'bumper',
      });
      this.emitShapedNoise({
        durationSec: 0.028,
        peakGain: 0.24,
        category: 'bumper',
        filterType: 'highpass',
        startFreqHz: 2200,
        endFreqHz: 3400,
        q: 1.5,
      });
      return;
    }
    if (this.theme === 'table4') {
      // Classified / Fantasy Synth: warm emerald synth-bell pluck + tight sub-pop
      this.emitAnalogSweep({
        type: 'triangle',
        startFreq: 260,
        endFreq: 95,
        durationSec: 0.08,
        peakGain: 0.28,
        category: 'bumper',
        filterType: 'lowpass',
        filterStartHz: 1250,
        filterEndHz: 460,
      });
      this.emitAnalogSweep({
        type: 'triangle',
        startFreq: 587.33,
        endFreq: 880,
        durationSec: 0.095,
        peakGain: 0.17,
        startOffsetSec: 0.006,
        category: 'bumper',
        detuneCents: 6,
      });
      return;
    }
    // Table 5 (OT / ICS): heavy industrial steel relay clunk + metallic transient
    this.emitAnalogSweep({
      type: 'square',
      startFreq: 185,
      endFreq: 64,
      durationSec: 0.088,
      peakGain: 0.24,
      category: 'bumper',
      filterType: 'lowpass',
      filterStartHz: 980,
      filterEndHz: 240,
      filterQ: 1.4,
    });
    this.emitShapedNoise({
      durationSec: 0.024,
      peakGain: 0.28,
      category: 'bumper',
      filterType: 'bandpass',
      startFreqHz: 1650,
      endFreqHz: 780,
      q: 2.8,
    });
  }

  playSlingshot(): void {
    if (this.theme === 'table1') {
      // Crisp SOC telemetry rebound ping
      this.emitAnalogSweep({
        type: 'triangle',
        startFreq: 420,
        endFreq: 760,
        durationSec: 0.062,
        peakGain: 0.24,
        category: 'bumper',
      });
      this.emitShapedNoise({
        durationSec: 0.016,
        peakGain: 0.12,
        category: 'bumper',
        filterType: 'bandpass',
        startFreqHz: 2200,
        q: 2.2,
      });
      return;
    }
    if (this.theme === 'table2') {
      // Red-team elastic static whip
      this.emitAnalogSweep({
        type: 'sawtooth',
        startFreq: 520,
        endFreq: 185,
        durationSec: 0.068,
        peakGain: 0.21,
        category: 'bumper',
        filterType: 'lowpass',
        filterStartHz: 2000,
        filterEndHz: 520,
      });
      return;
    }
    if (this.theme === 'table3') {
      // Forensic arc snap rebound
      this.emitAnalogSweep({
        type: 'triangle',
        startFreq: 480,
        endFreq: 960,
        durationSec: 0.058,
        peakGain: 0.22,
        category: 'bumper',
      });
      this.emitShapedNoise({
        durationSec: 0.018,
        peakGain: 0.16,
        category: 'bumper',
        filterType: 'highpass',
        startFreqHz: 2600,
      });
      return;
    }
    if (this.theme === 'table4') {
      // Warm fantasy synth pluck
      this.emitAnalogSweep({
        type: 'triangle',
        startFreq: 493.88,
        endFreq: 739.99,
        durationSec: 0.072,
        peakGain: 0.22,
        category: 'bumper',
        detuneCents: 6,
      });
      return;
    }
    // Table 5: steel pneumatic kicker snap
    this.emitAnalogSweep({
      type: 'square',
      startFreq: 310,
      endFreq: 120,
      durationSec: 0.06,
      peakGain: 0.2,
      category: 'bumper',
      filterType: 'bandpass',
      filterStartHz: 1100,
      filterEndHz: 460,
      filterQ: 1.5,
    });
    this.emitShapedNoise({
      durationSec: 0.018,
      peakGain: 0.18,
      category: 'bumper',
      filterType: 'bandpass',
      startFreqHz: 1450,
      q: 2.2,
    });
  }

  playSpinnerTick(speedNormalized: number, tableId?: ThemeId): void {
    // Table-aware spinner audio across all 5 cyberpunk tables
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
      // Fiber packet pulse
      const freq = 660 + clamped * 520;
      this.emitAnalogSweep({
        type: 'sine',
        startFreq: freq,
        endFreq: freq * 1.16,
        durationSec: 0.022,
        peakGain: 0.18,
        category: 'point',
      });
      return;
    }
    if (activeTheme === 'table3') {
      // Forensic disk-platter electrostatic tick
      const freq = 820 + clamped * 460;
      this.emitAnalogSweep({
        type: 'triangle',
        startFreq: freq,
        endFreq: freq * 1.08,
        durationSec: 0.02,
        peakGain: 0.16,
        category: 'point',
      });
      this.emitShapedNoise({
        durationSec: 0.012,
        peakGain: 0.08,
        category: 'point',
        filterType: 'highpass',
        startFreqHz: 2800 + clamped * 1200,
      });
      return;
    }
    if (activeTheme === 'table4') {
      // Shimmering fantasy synth-arp micro-bell tick
      const pentatonic = [587.33, 659.25, 783.99, 880, 1046.5, 1174.66];
      const idx = Math.min(pentatonic.length - 1, Math.floor(clamped * pentatonic.length));
      const freq = pentatonic[idx];
      this.emitAnalogSweep({
        type: 'triangle',
        startFreq: freq,
        endFreq: freq * 1.015,
        durationSec: 0.036,
        peakGain: 0.16,
        category: 'point',
        detuneCents: 5,
      });
      return;
    }
    // Table 5: heavy SCADA turbine / bus metallic ratchet
    const freq = 420 + clamped * 260;
    this.emitAnalogSweep({
      type: 'square',
      startFreq: freq,
      endFreq: freq * 0.82,
      durationSec: 0.018,
      peakGain: 0.14,
      category: 'point',
      filterType: 'bandpass',
      filterStartHz: 1450 + clamped * 500,
      filterQ: 2.6,
    });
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
    // Crisp retro-terminal key-latch hit (warm filtered square/triangle, table-tinted subtly)
    const f0 = this.theme === 'table5' ? 420 : this.theme === 'table4' ? 587.33 : this.theme === 'table3' ? 720 : this.theme === 'table2' ? 540 : 620;
    this.emitAnalogSweep({
      type: 'triangle',
      startFreq: f0,
      endFreq: f0 * (this.theme === 'table1' || this.theme === 'table4' ? 1.32 : 0.72),
      durationSec: 0.06,
      peakGain: 0.25,
      category: 'point',
      filterType: 'lowpass',
      filterStartHz: 2100,
      filterEndHz: 780,
    });
    this.emitShapedNoise({
      durationSec: 0.014,
      peakGain: 0.12,
      category: 'point',
      filterType: 'bandpass',
      startFreqHz: 2200,
      q: 2.2,
    });
  }

  playPirateShipHit(): void {
    // Re-voiced: C2 Node metallic hull impact + data-credit ping
    this.emitAnalogSweep({
      type: 'triangle',
      startFreq: 175,
      endFreq: 72,
      durationSec: 0.085,
      peakGain: 0.28,
      category: 'point',
      filterType: 'lowpass',
      filterStartHz: 1100,
      filterEndHz: 320,
    });
    this.emitShapedNoise({
      durationSec: 0.032,
      peakGain: 0.2,
      category: 'point',
      filterType: 'bandpass',
      startFreqHz: 1350,
      endFreqHz: 680,
      q: 1.9,
    });
    this.emitTelemetryBurst([1174.66, 1567.98], 0.038, {
      type: 'triangle',
      noteDurationSec: 0.065,
      peakGain: 0.16,
      startOffsetSec: 0.028,
      category: 'point',
    });
  }

  playBankClear(): void {
    // Warm VHS synth triad confirmation (C5 -> E5 -> G5 -> B5)
    this.emitTelemetryBurst([523.25, 659.25, 783.99, 987.77], 0.058, {
      type: 'triangle',
      noteDurationSec: 0.09,
      peakGain: 0.22,
      category: 'point',
      pitchSlideRatio: 1.015,
    });
    this.emitCyberChord([523.25, 783.99], {
      type: 'sine',
      durationSec: 0.18,
      peakGainPerNote: 0.09,
      startOffsetSec: 0.16,
      category: 'point',
      filterStartHz: 1800,
      filterEndHz: 950,
      detuneCents: 6,
    });
  }

  playHydroJetBoost(tube: 'ascent' | 'branch' | 'descent'): void {
    // Re-voiced: high-speed fiber / mag-rail / busway magnetic boost themed per table
    const startF = tube === 'descent' ? 760 : tube === 'branch' ? 380 : 250;
    const endF = tube === 'descent' ? 230 : tube === 'branch' ? 1120 : 880;
    const cutoff = this.theme === 'table5' ? 1400 : this.theme === 'table2' ? 2400 : 2100;
    this.emitShapedNoise({
      durationSec: 0.26,
      peakGain: 0.22,
      category: 'special',
      filterType: 'bandpass',
      startFreqHz: startF * 1.4,
      endFreqHz: endF * 1.5,
      q: 1.25,
      spaceSendGain: 0.28,
    });
    this.emitAnalogSweep({
      type: this.theme === 'table2' ? 'sawtooth' : 'triangle',
      startFreq: startF,
      endFreq: endF,
      durationSec: 0.24,
      peakGain: 0.22,
      category: 'special',
      sustainHoldRatio: 0.52,
      detuneCents: 8,
      filterType: 'lowpass',
      filterStartHz: cutoff,
      filterEndHz: 900,
      spaceSendGain: 0.3,
    });
    this.emitAnalogSweep({
      type: 'sine',
      startFreq: startF * 1.5,
      endFreq: endF * 1.35,
      durationSec: 0.2,
      peakGain: 0.14,
      startOffsetSec: 0.03,
      category: 'special',
      spaceSendGain: 0.25,
    });
  }

  playRampComplete(): void {
    // High-speed cyber-rail completion chime (table-tinted)
    const notes =
      this.theme === 'table5'
        ? [523.25, 659.25, 783.99]
        : this.theme === 'table4'
          ? [659.25, 783.99, 1174.66]
          : this.theme === 'table2'
            ? [698.46, 880, 1046.5]
            : [783.99, 987.77, 1174.66];
    this.emitTelemetryBurst(notes, 0.072, {
      type: 'triangle',
      noteDurationSec: 0.11,
      peakGain: 0.24,
      category: 'point',
      pitchSlideRatio: 1.015,
    });
    this.emitShapedNoise({
      durationSec: 0.06,
      peakGain: 0.12,
      startOffsetSec: 0.04,
      category: 'point',
      filterType: 'bandpass',
      startFreqHz: 1800,
      endFreqHz: 3200,
      q: 1.6,
    });
  }

  playTopLaneLit(laneIndex: number): void {
    const notes = [659.25, 783.99, 987.77, 1174.66]; // E5, G5, B5, D6
    const freq = notes[Math.abs(laneIndex) % notes.length];
    this.emitAnalogSweep({
      type: 'triangle',
      startFreq: freq,
      endFreq: freq * 1.025,
      durationSec: 0.068,
      peakGain: 0.22,
      category: 'point',
      detuneCents: 4,
    });
  }

  playLaneUnlit(): void {
    // Soft descending relay tick when toggling a lit lane off
    this.emitAnalogSweep({
      type: 'triangle',
      startFreq: 440,
      endFreq: 270,
      durationSec: 0.055,
      peakGain: 0.15,
      category: 'point',
      filterType: 'lowpass',
      filterStartHz: 1300,
      filterEndHz: 500,
    });
  }

  playTopLanesComplete(): void {
    // Bright VHS synth 4-note flourish (E5 -> G5 -> B5 -> E6)
    this.emitTelemetryBurst([659.25, 783.99, 987.77, 1318.5], 0.056, {
      type: 'sawtooth',
      noteDurationSec: 0.085,
      peakGain: 0.14,
      category: 'point',
      filterHz: 2200,
      filterQ: 0.9,
      pitchSlideRatio: 1.01,
    });
    this.emitCyberChord([659.25, 987.77, 1318.5], {
      type: 'triangle',
      durationSec: 0.22,
      peakGainPerNote: 0.09,
      startOffsetSec: 0.16,
      category: 'point',
      filterStartHz: 2200,
      filterEndHz: 1100,
      detuneCents: 6,
    });
  }

  playNudge(): void {
    // Heavy cabinet analog sub-thud
    this.emitAnalogSweep({
      type: 'triangle',
      startFreq: 94,
      endFreq: 38,
      durationSec: 0.068,
      peakGain: 0.36,
      category: 'special',
    });
    this.emitShapedNoise({
      durationSec: 0.032,
      peakGain: 0.18,
      category: 'special',
      filterType: 'bandpass',
      startFreqHz: 280,
      endFreqHz: 120,
      q: 1.4,
    });
  }

  playTilt(): void {
    // Analog power-down voltage sag + relay trip
    this.emitAnalogSweep({
      type: 'sawtooth',
      startFreq: 210,
      endFreq: 62,
      durationSec: 0.38,
      peakGain: 0.26,
      category: 'special',
      detuneCents: 14,
      filterType: 'lowpass',
      filterStartHz: 1400,
      filterEndHz: 240,
      filterQ: 1.6,
      sustainHoldRatio: 0.55,
      spaceSendGain: 0.28,
    });
    this.emitShapedNoise({
      durationSec: 0.11,
      peakGain: 0.18,
      category: 'special',
      filterType: 'bandpass',
      startFreqHz: 950,
      endFreqHz: 320,
      q: 2.0,
      spaceSendGain: 0.2,
    });
  }

  playPlungerLaunch(powerRatio: number): void {
    // Electromagnetic rail-launch tension release scaling with powerRatio
    const p = Math.max(0, Math.min(1, Number.isFinite(powerRatio) ? powerRatio : 0.5));
    const baseFreq = 115 + p * 110;
    this.emitAnalogSweep({
      type: 'sawtooth',
      startFreq: baseFreq,
      endFreq: baseFreq * 2.6,
      durationSec: 0.11,
      peakGain: 0.22 + p * 0.06,
      category: 'special',
      detuneCents: 7,
      filterType: 'lowpass',
      filterStartHz: 900 + p * 900,
      filterEndHz: 2200,
      spaceSendGain: 0.18,
    });
    this.emitAnalogSweep({
      type: 'triangle',
      startFreq: baseFreq * 0.9,
      endFreq: 55,
      durationSec: 0.075,
      peakGain: 0.24,
      category: 'special',
    });
    this.emitShapedNoise({
      durationSec: 0.07,
      peakGain: 0.18 + p * 0.08,
      category: 'special',
      filterType: 'bandpass',
      startFreqHz: 1200,
      endFreqHz: 2600,
      q: 1.3,
    });
  }

  playBallSaved(): void {
    // Uplifting cyber-shield restore synth triad
    this.emitTelemetryBurst([523.25, 783.99, 1046.5], 0.055, {
      type: 'triangle',
      noteDurationSec: 0.095,
      peakGain: 0.22,
      category: 'special',
      pitchSlideRatio: 1.015,
      spaceSendGain: 0.25,
    });
    this.emitCyberChord([523.25, 783.99, 1046.5], {
      type: 'sine',
      durationSec: 0.26,
      peakGainPerNote: 0.08,
      startOffsetSec: 0.11,
      category: 'special',
      filterStartHz: 2200,
      filterEndHz: 1100,
      detuneCents: 6,
      spaceSendGain: 0.3,
    });
  }

  playBallLost(isGameOver = false): void {
    if (isGameOver) {
      // Dramatic 4-step retro-synth power-down cadence + tape-stop drop
      const steps = [392.0, 349.23, 311.13, 261.63];
      steps.forEach((f, idx) => {
        this.emitAnalogSweep({
          type: 'sawtooth',
          startFreq: f,
          endFreq: idx === steps.length - 1 ? 73.42 : f * 0.96,
          durationSec: idx === steps.length - 1 ? 0.46 : 0.13,
          peakGain: 0.18,
          startOffsetSec: idx * 0.125,
          category: 'special',
          detuneCents: 10,
          filterType: 'lowpass',
          filterStartHz: idx === steps.length - 1 ? 1200 : 1450,
          filterEndHz: 220,
          sustainHoldRatio: 0.62,
          spaceSendGain: 0.32,
        });
      });
      this.emitShapedNoise({
        durationSec: 0.22,
        peakGain: 0.16,
        startOffsetSec: 0.32,
        category: 'special',
        filterType: 'lowpass',
        startFreqHz: 1100,
        endFreqHz: 220,
        spaceSendGain: 0.25,
      });
      return;
    }
    // Normal drain: VHS tape-stop descending glide
    this.emitAnalogSweep({
      type: 'triangle',
      startFreq: 392.0,
      endFreq: 130.81,
      durationSec: 0.28,
      peakGain: 0.24,
      category: 'special',
      detuneCents: 9,
      filterType: 'lowpass',
      filterStartHz: 1400,
      filterEndHz: 280,
      sustainHoldRatio: 0.5,
      spaceSendGain: 0.26,
    });
    this.emitAnalogSweep({
      type: 'sawtooth',
      startFreq: 293.66,
      endFreq: 98.0,
      durationSec: 0.24,
      peakGain: 0.12,
      startOffsetSec: 0.04,
      category: 'special',
      filterType: 'lowpass',
      filterStartHz: 980,
      filterEndHz: 220,
      spaceSendGain: 0.22,
    });
  }

  playElectricChargeFull(): void {
    // Capacitor rail charge-up chime (unified cyberpunk)
    this.emitAnalogSweep({
      type: 'sawtooth',
      startFreq: 330,
      endFreq: 987.77,
      durationSec: 0.18,
      peakGain: 0.15,
      category: 'special',
      detuneCents: 8,
      filterType: 'lowpass',
      filterStartHz: 1200,
      filterEndHz: 2800,
      spaceSendGain: 0.26,
    });
    this.emitCyberChord([659.25, 987.77, 1318.5], {
      type: 'triangle',
      durationSec: 0.22,
      peakGainPerNote: 0.09,
      startOffsetSec: 0.09,
      category: 'special',
      filterStartHz: 2400,
      filterEndHz: 1200,
      spaceSendGain: 0.28,
    });
  }

  playElectricKickback(): void {
    // EMP / relay kickback discharge (no legacy water geyser)
    this.emitAnalogSweep({
      type: 'sawtooth',
      startFreq: 1080,
      endFreq: 190,
      durationSec: 0.12,
      peakGain: 0.24,
      category: 'special',
      detuneCents: 12,
      filterType: 'bandpass',
      filterStartHz: 2200,
      filterEndHz: 620,
      filterQ: 1.5,
      spaceSendGain: 0.22,
    });
    this.emitAnalogSweep({
      type: 'triangle',
      startFreq: 210,
      endFreq: 860,
      durationSec: 0.1,
      peakGain: 0.2,
      startOffsetSec: 0.018,
      category: 'special',
      spaceSendGain: 0.2,
    });
    this.emitShapedNoise({
      durationSec: 0.09,
      peakGain: 0.26,
      category: 'special',
      filterType: 'bandpass',
      startFreqHz: 2600,
      endFreqHz: 950,
      q: 1.4,
      spaceSendGain: 0.2,
    });
  }

  playItemShopOpen(): void {
    // Cyber-Armory airlock unlock arpeggio
    this.emitTelemetryBurst([587.33, 739.99, 880.0, 1174.66], 0.052, {
      type: 'triangle',
      noteDurationSec: 0.09,
      peakGain: 0.2,
      category: 'special',
      spaceSendGain: 0.26,
    });
  }

  playItemShopEnter(): void {
    // Warm analog Armory terminal doorbell (B5 -> F#5)
    this.emitCyberChord([987.77, 1479.98], {
      type: 'triangle',
      durationSec: 0.12,
      peakGainPerNote: 0.1,
      category: 'special',
      filterStartHz: 2200,
      filterEndHz: 1100,
      spaceSendGain: 0.24,
    });
    this.emitCyberChord([783.99, 1174.66], {
      type: 'sine',
      durationSec: 0.22,
      peakGainPerNote: 0.1,
      startOffsetSec: 0.09,
      category: 'special',
      filterStartHz: 1900,
      filterEndHz: 950,
      spaceSendGain: 0.28,
    });
  }

  playItemShopBuy(): void {
    // Crisp cyber-transaction confirm jingle
    this.emitTelemetryBurst([523.25, 659.25, 783.99, 1046.5], 0.048, {
      type: 'triangle',
      noteDurationSec: 0.085,
      peakGain: 0.2,
      category: 'special',
      spaceSendGain: 0.24,
    });
    this.emitCyberChord([523.25, 783.99, 1046.5], {
      type: 'sine',
      durationSec: 0.22,
      peakGainPerNote: 0.08,
      startOffsetSec: 0.15,
      category: 'special',
      filterStartHz: 2200,
      filterEndHz: 1150,
      spaceSendGain: 0.28,
    });
  }

  playUiDenied(): void {
    // Short warm muted analog error double-blip (routed via 'point')
    this.emitAnalogSweep({
      type: 'sawtooth',
      startFreq: 190,
      endFreq: 155,
      durationSec: 0.065,
      peakGain: 0.16,
      category: 'point',
      filterType: 'lowpass',
      filterStartHz: 780,
      filterEndHz: 320,
    });
    this.emitAnalogSweep({
      type: 'sawtooth',
      startFreq: 155,
      endFreq: 115,
      durationSec: 0.09,
      peakGain: 0.17,
      startOffsetSec: 0.075,
      category: 'point',
      filterType: 'lowpass',
      filterStartHz: 680,
      filterEndHz: 260,
    });
  }

  playPerkToggle(equipped: boolean): void {
    // Tactical Pelican Case latch lock/unlock snap (routed via 'point')
    if (equipped) {
      this.emitAnalogSweep({
        type: 'triangle',
        startFreq: 420,
        endFreq: 880,
        durationSec: 0.055,
        peakGain: 0.18,
        category: 'point',
      });
      this.emitShapedNoise({
        durationSec: 0.018,
        peakGain: 0.14,
        category: 'point',
        filterType: 'bandpass',
        startFreqHz: 2400,
        q: 2.2,
      });
      return;
    }
    this.emitAnalogSweep({
      type: 'triangle',
      startFreq: 660,
      endFreq: 310,
      durationSec: 0.055,
      peakGain: 0.16,
      category: 'point',
    });
    this.emitShapedNoise({
      durationSec: 0.016,
      peakGain: 0.11,
      category: 'point',
      filterType: 'bandpass',
      startFreqHz: 1500,
      q: 2.0,
    });
  }

  playConsumableDeploy(consumableId?: string): void {
    // Distinct tactical cyber-activation stinger for Pocket Consumables [C]
    const id = consumableId ?? '';
    if (id.includes('isolation') || id.includes('golden_plc') || id.includes('battery') || id.includes('maint')) {
      // Warm containment barrier hum + shield lock
      this.emitCyberChord([261.63, 392.0, 523.25], {
        type: 'triangle',
        durationSec: 0.24,
        peakGainPerNote: 0.1,
        category: 'special',
        filterStartHz: 1900,
        filterEndHz: 850,
        spaceSendGain: 0.3,
      });
      this.emitAnalogSweep({
        type: 'sine',
        startFreq: 523.25,
        endFreq: 1046.5,
        durationSec: 0.16,
        peakGain: 0.16,
        startOffsetSec: 0.04,
        category: 'special',
        spaceSendGain: 0.28,
      });
      return;
    }
    if (id.includes('exploit') || id.includes('cli') || id.includes('ram')) {
      // Punchy offensive payload surge
      this.emitAnalogSweep({
        type: 'sawtooth',
        startFreq: 220,
        endFreq: 880,
        durationSec: 0.14,
        peakGain: 0.18,
        category: 'special',
        detuneCents: 12,
        filterType: 'lowpass',
        filterStartHz: 1200,
        filterEndHz: 2600,
        spaceSendGain: 0.26,
      });
      this.emitShapedNoise({
        durationSec: 0.08,
        peakGain: 0.18,
        category: 'special',
        filterType: 'bandpass',
        startFreqHz: 1600,
        endFreqHz: 3200,
        q: 1.5,
        spaceSendGain: 0.2,
      });
      return;
    }
    // Telemetry / IOC / YARA / Tap / Disk Clone: rapid cyber scan sweep
    this.emitTelemetryBurst([659.25, 880.0, 1174.66, 1318.5], 0.042, {
      type: 'triangle',
      noteDurationSec: 0.07,
      peakGain: 0.18,
      category: 'special',
      filterHz: 1950,
      filterQ: 1.4,
      spaceSendGain: 0.28,
    });
  }

  playCaveEnter(): void {
    // Re-voiced: sub-network tunnel warp entry
    this.emitAnalogSweep({
      type: 'sine',
      startFreq: 480,
      endFreq: 165,
      durationSec: 0.18,
      peakGain: 0.22,
      category: 'special',
      spaceSendGain: 0.3,
    });
    this.emitShapedNoise({
      durationSec: 0.12,
      peakGain: 0.14,
      category: 'special',
      filterType: 'bandpass',
      startFreqHz: 1600,
      endFreqHz: 520,
      q: 1.6,
      spaceSendGain: 0.24,
    });
  }

  playCaveTargetPush(): void {
    // Re-voiced: firewall node breach shove
    this.emitAnalogSweep({
      type: 'sawtooth',
      startFreq: 260,
      endFreq: 560,
      durationSec: 0.075,
      peakGain: 0.18,
      category: 'special',
      filterType: 'lowpass',
      filterStartHz: 1400,
      filterEndHz: 2400,
      spaceSendGain: 0.2,
    });
    this.emitShapedNoise({
      durationSec: 0.045,
      peakGain: 0.2,
      category: 'special',
      filterType: 'bandpass',
      startFreqHz: 1900,
      endFreqHz: 1100,
      q: 1.8,
    });
    this.emitTelemetryBurst([587.33, 880, 1174.66], 0.048, {
      type: 'triangle',
      noteDurationSec: 0.085,
      peakGain: 0.18,
      startOffsetSec: 0.04,
      category: 'special',
      spaceSendGain: 0.24,
    });
  }

  playSideBossARoar(): void {
    // Re-voiced: analog cyber breach klaxon + VHS brass roar
    this.duckActiveMusic(0.42, 480);
    this.emitTelemetryBurst([392.0, 523.25, 783.99], 0.058, {
      type: 'sawtooth',
      noteDurationSec: 0.09,
      peakGain: 0.16,
      category: 'special',
      filterHz: 1900,
      spaceSendGain: 0.28,
    });
    this.emitCyberChord([110.0, 164.81, 220.0], {
      type: 'sawtooth',
      durationSec: 0.48,
      peakGainPerNote: 0.15,
      startOffsetSec: 0.14,
      category: 'special',
      detuneCents: 14,
      filterStartHz: 1450,
      filterEndHz: 340,
      sustainHoldRatio: 0.65,
      pitchDriftRatio: 0.88,
      spaceSendGain: 0.36,
    });
    this.emitShapedNoise({
      durationSec: 0.3,
      peakGain: 0.24,
      startOffsetSec: 0.12,
      category: 'special',
      filterType: 'bandpass',
      startFreqHz: 1200,
      endFreqHz: 380,
      q: 1.1,
      spaceSendGain: 0.28,
    });
  }

  playSideBossAHit(): void {
    // High-impact cyber-boss hit + rising synth confirm
    this.emitShapedNoise({
      durationSec: 0.085,
      peakGain: 0.24,
      category: 'special',
      filterType: 'bandpass',
      startFreqHz: 1850,
      endFreqHz: 750,
      q: 1.3,
      spaceSendGain: 0.22,
    });
    this.emitTelemetryBurst([523.25, 659.25, 783.99, 1046.5], 0.052, {
      type: 'triangle',
      noteDurationSec: 0.09,
      peakGain: 0.22,
      category: 'special',
      spaceSendGain: 0.26,
    });
  }

  playBoss1CoreEmerge(): void {
    // Re-voiced: APT29 C2 Core reveal — breach spark + triple firewall latch + sub-bass horn
    this.duckActiveMusic(0.4, 520);
    this.emitTelemetryBurst([440, 659.25, 880], 0.05, {
      type: 'sawtooth',
      noteDurationSec: 0.07,
      peakGain: 0.15,
      category: 'special',
      filterHz: 2100,
      spaceSendGain: 0.25,
    });
    [0.07, 0.155, 0.24].forEach((offset) => {
      this.emitShapedNoise({
        durationSec: 0.05,
        peakGain: 0.26,
        startOffsetSec: offset,
        category: 'special',
        filterType: 'bandpass',
        startFreqHz: 2100,
        endFreqHz: 900,
        q: 2.0,
      });
    });
    this.emitCyberChord([98.0, 146.83, 196.0], {
      type: 'sawtooth',
      durationSec: 0.44,
      peakGainPerNote: 0.14,
      startOffsetSec: 0.24,
      category: 'special',
      detuneCents: 13,
      filterStartHz: 1380,
      filterEndHz: 320,
      pitchDriftRatio: 0.9,
      spaceSendGain: 0.36,
    });
  }

  playWhirlpoolSuck(): void {
    // Re-voiced: Data-Sink vortex ingestion sweep
    this.emitAnalogSweep({
      type: 'sine',
      startFreq: 820,
      endFreq: 160,
      durationSec: 0.34,
      peakGain: 0.22,
      category: 'special',
      spaceSendGain: 0.3,
    });
    this.emitShapedNoise({
      durationSec: 0.28,
      peakGain: 0.19,
      category: 'special',
      filterType: 'bandpass',
      startFreqHz: 2200,
      endFreqHz: 420,
      q: 1.5,
      spaceSendGain: 0.26,
    });
  }

  playRouletteTick(speedNorm: number): void {
    // Crisp cyber-wheel peg click
    const clamped = Math.min(1, Math.max(0, Number.isFinite(speedNorm) ? speedNorm : 0.5));
    const freq = 680 + clamped * 520;
    this.emitAnalogSweep({
      type: 'triangle',
      startFreq: freq,
      endFreq: freq * 0.72,
      durationSec: 0.028,
      peakGain: 0.18,
      category: 'special',
    });
  }

  playRouletteWin(): void {
    // Celebratory VHS synth roulette prize jingle
    this.emitTelemetryBurst([523.25, 659.25, 783.99, 987.77, 1046.5], 0.052, {
      type: 'triangle',
      noteDurationSec: 0.095,
      peakGain: 0.22,
      category: 'special',
      spaceSendGain: 0.26,
    });
    this.emitCyberChord([523.25, 783.99, 1046.5, 1318.5], {
      type: 'sawtooth',
      durationSec: 0.32,
      peakGainPerNote: 0.075,
      startOffsetSec: 0.22,
      category: 'special',
      detuneCents: 7,
      filterStartHz: 2200,
      filterEndHz: 950,
      spaceSendGain: 0.34,
    });
  }

  playWhirlpoolSpit(): void {
    // Re-voiced: Data-Sink mag-eject launch burst
    this.emitAnalogSweep({
      type: 'sawtooth',
      startFreq: 190,
      endFreq: 920,
      durationSec: 0.15,
      peakGain: 0.2,
      category: 'special',
      detuneCents: 8,
      filterType: 'lowpass',
      filterStartHz: 1100,
      filterEndHz: 2600,
      spaceSendGain: 0.26,
    });
    this.emitShapedNoise({
      durationSec: 0.11,
      peakGain: 0.22,
      category: 'special',
      filterType: 'bandpass',
      startFreqHz: 1000,
      endFreqHz: 2600,
      q: 1.2,
      spaceSendGain: 0.22,
    });
  }

  playMiniBossAEmerge(): void {
    // Re-voiced: shimmering cyber mini-boss spawn + synth brass bloom
    this.playMiniBossSpawn(this.theme);
  }

  playMiniBossSpawn(tableId?: ThemeId): void {
    // Escalating cyberpunk breach klaxon + VHS synth brass tailored per table
    const tid = tableId ?? this.theme;
    this.duckActiveMusic(0.4, 520);
    const rootByTable: Partial<Record<ThemeId, number>> = {
      table1: 146.83, // D3 (sonar C2)
      table2: 164.81, // E3 (aggressive red-team)
      table3: 174.61, // F3 (forensic high-voltage)
      table4: 130.81, // C3 (fantasy synthwave)
      table5: 110.0,  // A2 (industrial OT sub-bass)
    };
    const r = rootByTable[tid] ?? 146.83;
    this.emitTelemetryBurst([r * 4, r * 5, r * 6, r * 8], 0.055, {
      type: tid === 'table4' ? 'triangle' : 'sawtooth',
      noteDurationSec: 0.085,
      peakGain: 0.14,
      category: 'special',
      filterHz: tid === 'table5' ? 1400 : 2100,
      spaceSendGain: 0.3,
    });
    this.emitCyberChord([r, r * 1.5, r * 2, r * 3], {
      type: 'sawtooth',
      durationSec: 0.42,
      peakGainPerNote: 0.11,
      startOffsetSec: 0.18,
      category: 'special',
      detuneCents: 11,
      filterStartHz: tid === 'table5' ? 1200 : 2200,
      filterEndHz: 520,
      sustainHoldRatio: 0.62,
      spaceSendGain: 0.38,
    });
    this.emitShapedNoise({
      durationSec: 0.24,
      peakGain: 0.18,
      startOffsetSec: 0.08,
      category: 'special',
      filterType: 'bandpass',
      startFreqHz: 900,
      endFreqHz: 2400,
      q: 1.3,
      spaceSendGain: 0.26,
    });
  }

  playVariantSparkle(delaySec = 0): void {
    // Lush VHS prismatic shimmer arpeggio (B5 -> E6 -> G#6 -> B6)
    this.emitTelemetryBurst([987.77, 1318.51, 1661.22, 1975.53], 0.072, {
      type: 'triangle',
      noteDurationSec: 0.14,
      peakGain: 0.2,
      startOffsetSec: Math.max(0, delaySec + 0.04),
      category: 'special',
      pitchSlideRatio: 1.015,
      spaceSendGain: 0.38,
    });
    this.emitCyberChord([987.77, 1318.51, 1975.53], {
      type: 'sine',
      durationSec: 0.32,
      peakGainPerNote: 0.07,
      startOffsetSec: Math.max(0, delaySec + 0.2),
      category: 'special',
      detuneCents: 7,
      filterStartHz: 2600,
      filterEndHz: 1400,
      spaceSendGain: 0.4,
    });
  }

  playCatchModeStart(tier: ThreatAudioTier = 'malware', tableId?: ThemeId): void {
    this.playThreatEncounterStart(tier, tableId);
  }

  playThreatEncounterStart(tier: ThreatAudioTier, tableId?: ThemeId): void {
    const tid = tableId ?? this.theme;
    if (tier === 'apt') {
      // APT / RARE: deeper resonant intrusion siren + VHS sub-drop + tense minor-2nd synth brass + music duck
      this.duckActiveMusic(0.45, 420);
      this.emitAnalogSweep({
        type: 'sawtooth',
        startFreq: 190,
        endFreq: 52,
        durationSec: 0.36,
        peakGain: 0.24,
        category: 'special',
        detuneCents: 12,
        filterType: 'lowpass',
        filterStartHz: 1100,
        filterEndHz: 220,
        spaceSendGain: 0.32,
      });
      this.emitAnalogSweep({
        type: 'sawtooth',
        startFreq: tid === 'table5' ? 392 : 440,
        endFreq: tid === 'table5' ? 587.33 : 659.25,
        durationSec: 0.16,
        peakGain: 0.18,
        startOffsetSec: 0.04,
        category: 'special',
        detuneCents: 9,
        filterType: 'bandpass',
        filterStartHz: 1650,
        filterEndHz: 2400,
        filterQ: 1.8,
        spaceSendGain: 0.34,
      });
      this.emitCyberChord([220.0, 233.08, 329.63], {
        type: 'sawtooth',
        durationSec: 0.34,
        peakGainPerNote: 0.095,
        startOffsetSec: 0.14,
        category: 'special',
        detuneCents: 10,
        filterStartHz: 1850,
        filterEndHz: 620,
        spaceSendGain: 0.36,
      });
      return;
    }
    // Standard Malware (COMMON / UNCOMMON): snappy glitch-ping telemetry burst + dual-tone SOC alert
    const base = tid === 'table5' ? 493.88 : tid === 'table2' ? 622.25 : 587.33;
    this.emitTelemetryBurst([base, base * 1.25, base * 1.5, base * 2], 0.044, {
      type: 'triangle',
      noteDurationSec: 0.075,
      peakGain: 0.19,
      category: 'special',
      filterHz: 2000,
      filterQ: 1.4,
      spaceSendGain: 0.24,
    });
    this.emitShapedNoise({
      durationSec: 0.04,
      peakGain: 0.12,
      category: 'special',
      filterType: 'highpass',
      startFreqHz: 2600,
      spaceSendGain: 0.16,
    });
  }

  playPinballWobble(): void {
    // Quarantine containment lock pulse
    this.emitAnalogSweep({
      type: 'triangle',
      startFreq: 340,
      endFreq: 520,
      durationSec: 0.07,
      peakGain: 0.2,
      category: 'special',
      spaceSendGain: 0.18,
    });
    this.emitAnalogSweep({
      type: 'triangle',
      startFreq: 520,
      endFreq: 300,
      durationSec: 0.08,
      peakGain: 0.16,
      startOffsetSec: 0.068,
      category: 'special',
      spaceSendGain: 0.18,
    });
  }

  playSpecimenCaught(): void {
    // Triumphant VHS synth "THREAT QUARANTINED" fanfare
    this.emitTelemetryBurst([523.25, 659.25, 783.99, 1046.5], 0.056, {
      type: 'triangle',
      noteDurationSec: 0.095,
      peakGain: 0.22,
      category: 'special',
      spaceSendGain: 0.28,
    });
    this.emitCyberChord([523.25, 659.25, 783.99, 1046.5], {
      type: 'sawtooth',
      durationSec: 0.36,
      peakGainPerNote: 0.075,
      startOffsetSec: 0.19,
      category: 'special',
      detuneCents: 8,
      filterStartHz: 2100,
      filterEndHz: 950,
      spaceSendGain: 0.36,
    });
  }

  playSpecimenBrokeFree(): void {
    // Containment breach glitch-rip
    this.emitShapedNoise({
      durationSec: 0.075,
      peakGain: 0.22,
      category: 'special',
      filterType: 'bandpass',
      startFreqHz: 2200,
      endFreqHz: 780,
      q: 1.5,
      spaceSendGain: 0.22,
    });
    this.emitAnalogSweep({
      type: 'sawtooth',
      startFreq: 480,
      endFreq: 165,
      durationSec: 0.16,
      peakGain: 0.2,
      startOffsetSec: 0.02,
      category: 'special',
      detuneCents: 14,
      filterType: 'lowpass',
      filterStartHz: 1800,
      filterEndHz: 420,
      spaceSendGain: 0.24,
    });
  }

  playCrewSyncEscalation(stageIndex: number): void {
    // 4-stage escalating VHS synthwave chord bloom (FORMING -> STORMING -> NORMING -> PERFORMING)
    const clamped = Math.max(0, Math.min(3, Math.floor(stageIndex)));
    const roots = [392.0, 440.0, 523.25, 587.33];
    const root = roots[clamped] ?? 440.0;
    const notes = clamped >= 3 ? [root, root * 1.25, root * 1.5, root * 2, root * 2.5] : clamped >= 2 ? [root, root * 1.25, root * 1.5, root * 2] : [root, root * 1.25, root * 1.5];
    this.emitTelemetryBurst(notes, 0.05, {
      type: 'triangle',
      noteDurationSec: 0.095,
      peakGain: 0.2,
      category: 'special',
      spaceSendGain: 0.28,
    });
    this.emitCyberChord(notes.slice(0, 4), {
      type: clamped >= 2 ? 'sawtooth' : 'triangle',
      durationSec: clamped >= 3 ? 0.42 : 0.28,
      peakGainPerNote: 0.075 + clamped * 0.008,
      startOffsetSec: 0.1,
      category: 'special',
      detuneCents: 7 + clamped * 2,
      filterStartHz: 1600 + clamped * 260,
      filterEndHz: 780,
      spaceSendGain: 0.32 + clamped * 0.03,
    });
  }

  playObjectiveStepComplete(phase: string): void {
    if (phase === 'POST_MISSION' || phase === 'COMPLETE') {
      this.emitTelemetryBurst([659.25, 880.0, 1174.66], 0.052, {
        type: 'triangle',
        noteDurationSec: 0.11,
        peakGain: 0.22,
        category: 'special',
        spaceSendGain: 0.28,
      });
      this.emitCyberChord([659.25, 987.77, 1318.5], {
        type: 'sine',
        durationSec: 0.26,
        peakGainPerNote: 0.08,
        startOffsetSec: 0.12,
        category: 'special',
        spaceSendGain: 0.32,
      });
      return;
    }
    this.emitTelemetryBurst([523.25, 783.99, 987.77], 0.048, {
      type: 'triangle',
      noteDurationSec: 0.09,
      peakGain: 0.2,
      category: 'special',
      spaceSendGain: 0.24,
    });
  }

  playPostMissionTick(): void {
    // Tight cyber-clock countdown pulse
    this.emitAnalogSweep({
      type: 'triangle',
      startFreq: 1020,
      endFreq: 720,
      durationSec: 0.042,
      peakGain: 0.18,
      category: 'special',
      filterType: 'bandpass',
      filterStartHz: 1700,
      filterQ: 1.8,
    });
  }

  playRoeLockoutAlarm(): void {
    // Filtered industrial ROE lockout klaxon + music duck
    this.duckActiveMusic(0.4, 480);
    this.emitAnalogSweep({
      type: 'sawtooth',
      startFreq: 270,
      endFreq: 175,
      durationSec: 0.15,
      peakGain: 0.24,
      category: 'special',
      detuneCents: 14,
      filterType: 'lowpass',
      filterStartHz: 1500,
      filterEndHz: 520,
      spaceSendGain: 0.26,
    });
    this.emitAnalogSweep({
      type: 'sawtooth',
      startFreq: 225,
      endFreq: 135,
      durationSec: 0.2,
      peakGain: 0.25,
      startOffsetSec: 0.16,
      category: 'special',
      detuneCents: 14,
      filterType: 'lowpass',
      filterStartHz: 1400,
      filterEndHz: 420,
      spaceSendGain: 0.28,
    });
    this.emitShapedNoise({
      durationSec: 0.12,
      peakGain: 0.2,
      startOffsetSec: 0.08,
      category: 'special',
      filterType: 'bandpass',
      startFreqHz: 950,
      endFreqHz: 480,
      q: 1.6,
    });
  }

  playRoeWaiverDeflect(): void {
    // Crisp cyber-shield deflection ping + warm stabilization tone
    this.emitAnalogSweep({
      type: 'sine',
      startFreq: 660,
      endFreq: 1320,
      durationSec: 0.11,
      peakGain: 0.22,
      category: 'special',
      spaceSendGain: 0.3,
    });
    this.emitCyberChord([523.25, 783.99], {
      type: 'triangle',
      durationSec: 0.22,
      peakGainPerNote: 0.09,
      startOffsetSec: 0.05,
      category: 'special',
      filterStartHz: 1900,
      filterEndHz: 900,
      spaceSendGain: 0.28,
    });
  }

  playMissionCompleteFanfare(grade: 'S' | 'A' | 'B' | 'C'): void {
    // Escalating VHS synth AAR resolution scaled by grade
    this.duckActiveMusic(0.35, 700);
    const seq =
      grade === 'S'
        ? [523.25, 659.25, 783.99, 987.77, 1046.5, 1318.5]
        : grade === 'A'
          ? [523.25, 659.25, 783.99, 1046.5, 1174.66]
          : grade === 'B'
            ? [440.0, 523.25, 659.25, 880.0]
            : [392.0, 493.88, 587.33];
    this.emitTelemetryBurst(seq, 0.068, {
      type: grade === 'S' ? 'sawtooth' : 'triangle',
      noteDurationSec: 0.13,
      peakGain: grade === 'S' ? 0.15 : 0.18,
      category: 'special',
      filterHz: 2200,
      filterQ: 0.9,
      spaceSendGain: 0.32,
    });
    const finalChord =
      grade === 'S'
        ? [523.25, 659.25, 783.99, 987.77, 1046.5]
        : grade === 'A'
          ? [523.25, 659.25, 783.99, 1046.5]
          : [392.0, 493.88, 587.33];
    this.emitCyberChord(finalChord, {
      type: 'sawtooth',
      durationSec: grade === 'S' ? 0.62 : 0.44,
      peakGainPerNote: grade === 'S' ? 0.08 : 0.075,
      startOffsetSec: seq.length * 0.065,
      category: 'special',
      detuneCents: 9,
      filterStartHz: grade === 'S' ? 2500 : 1900,
      filterEndHz: 780,
      sustainHoldRatio: 0.65,
      spaceSendGain: 0.4,
    });
  }

  playMultiballLaunch(tableId?: ThemeId): void {
    // Dramatic rising VHS synth siren + multi-ball lock-release chord
    const tid = tableId ?? this.theme;
    this.duckActiveMusic(0.42, 500);
    const root = tid === 'table5' ? 130.81 : tid === 'table4' ? 174.61 : tid === 'table3' ? 196.0 : 164.81;
    this.emitAnalogSweep({
      type: 'sawtooth',
      startFreq: root * 2,
      endFreq: root * 6,
      durationSec: 0.28,
      peakGain: 0.18,
      category: 'special',
      detuneCents: 10,
      filterType: 'lowpass',
      filterStartHz: 1100,
      filterEndHz: 2900,
      spaceSendGain: 0.34,
    });
    this.emitTelemetryBurst([root * 2, root * 3, root * 4, root * 6], 0.055, {
      type: 'triangle',
      noteDurationSec: 0.11,
      peakGain: 0.18,
      startOffsetSec: 0.08,
      category: 'special',
      spaceSendGain: 0.3,
    });
    this.emitCyberChord([root, root * 1.5, root * 2, root * 3], {
      type: 'sawtooth',
      durationSec: 0.42,
      peakGainPerNote: 0.09,
      startOffsetSec: 0.22,
      category: 'special',
      detuneCents: 10,
      filterStartHz: 2400,
      filterEndHz: 950,
      spaceSendGain: 0.38,
    });
  }

  playTableBossCue(event: TableBossAudioEvent, tableId?: ThemeId): void {
    // Bespoke per-table Boss Arena signatures across all 5 cyberpunk tables
    const tid = tableId ?? this.theme;
    const cfg =
      tid === 'table1'
        ? { root: 146.83, osc: 'triangle' as OscillatorType, filter: 1950, q: 1.4, label: 'apt29' }
        : tid === 'table2'
          ? { root: 164.81, osc: 'sawtooth' as OscillatorType, filter: 2400, q: 1.6, label: 'fin7' }
          : tid === 'table3'
            ? { root: 174.61, osc: 'sawtooth' as OscillatorType, filter: 2600, q: 1.9, label: 'lazarus' }
            : tid === 'table4'
              ? { root: 130.81, osc: 'triangle' as OscillatorType, filter: 2050, q: 1.1, label: 'classified' }
              : { root: 110.0, osc: 'sawtooth' as OscillatorType, filter: 1350, q: 1.5, label: 'sandworm' };

    switch (event) {
      case 'warp':
        this.duckActiveMusic(0.45, 420);
        this.emitAnalogSweep({
          type: cfg.osc,
          startFreq: cfg.root * 4,
          endFreq: cfg.root * 0.75,
          durationSec: 0.34,
          peakGain: 0.22,
          category: 'special',
          detuneCents: 12,
          filterType: 'lowpass',
          filterStartHz: cfg.filter,
          filterEndHz: 260,
          spaceSendGain: 0.36,
        });
        this.emitShapedNoise({
          durationSec: 0.28,
          peakGain: 0.2,
          category: 'special',
          filterType: 'bandpass',
          startFreqHz: cfg.filter,
          endFreqHz: 320,
          q: cfg.q,
          spaceSendGain: 0.28,
        });
        break;
      case 'hit':
        this.duckBossMusic(0.55, 130);
        this.emitAnalogSweep({
          type: cfg.osc,
          startFreq: cfg.root * 2.4,
          endFreq: cfg.root * 0.85,
          durationSec: 0.11,
          peakGain: 0.24,
          category: 'special',
          filterType: 'lowpass',
          filterStartHz: cfg.filter,
          filterEndHz: 420,
          spaceSendGain: 0.22,
        });
        this.emitShapedNoise({
          durationSec: 0.055,
          peakGain: 0.2,
          category: 'special',
          filterType: 'bandpass',
          startFreqHz: tid === 'table5' ? 980 : 1850,
          endFreqHz: 620,
          q: cfg.q,
        });
        break;
      case 'crit':
        this.duckBossMusic(0.45, 180);
        this.emitShapedNoise({
          durationSec: 0.09,
          peakGain: 0.26,
          category: 'special',
          filterType: 'bandpass',
          startFreqHz: 2300,
          endFreqHz: 850,
          q: 1.4,
          spaceSendGain: 0.24,
        });
        this.emitTelemetryBurst([cfg.root * 4, cfg.root * 5, cfg.root * 6, cfg.root * 8], 0.042, {
          type: 'triangle',
          noteDurationSec: 0.085,
          peakGain: 0.21,
          category: 'special',
          spaceSendGain: 0.28,
        });
        break;
      case 'guardBlock':
        this.emitAnalogSweep({
          type: 'square',
          startFreq: tid === 'table5' ? 680 : 980,
          endFreq: tid === 'table5' ? 320 : 1280,
          durationSec: 0.065,
          peakGain: 0.16,
          category: 'special',
          filterType: 'bandpass',
          filterStartHz: 2100,
          filterQ: 2.6,
          spaceSendGain: 0.2,
        });
        this.emitShapedNoise({
          durationSec: 0.028,
          peakGain: 0.16,
          category: 'special',
          filterType: 'highpass',
          startFreqHz: 2600,
        });
        break;
      case 'pillarShatter':
        this.duckBossMusic(0.42, 240);
        this.emitShapedNoise({
          durationSec: 0.14,
          peakGain: 0.24,
          category: 'special',
          filterType: 'bandpass',
          startFreqHz: 2900,
          endFreqHz: 950,
          q: 1.8,
          spaceSendGain: 0.28,
        });
        this.emitTelemetryBurst([cfg.root * 6, cfg.root * 9, cfg.root * 4], 0.036, {
          type: cfg.osc,
          noteDurationSec: 0.09,
          peakGain: 0.17,
          category: 'special',
          filterHz: cfg.filter,
          spaceSendGain: 0.26,
        });
        break;
      case 'hazardSpawn':
        this.emitAnalogSweep({
          type: 'sine',
          startFreq: cfg.root * 5,
          endFreq: cfg.root * 1.1,
          durationSec: 0.28,
          peakGain: 0.2,
          category: 'special',
          spaceSendGain: 0.3,
        });
        this.emitShapedNoise({
          durationSec: 0.22,
          peakGain: 0.17,
          category: 'special',
          filterType: 'bandpass',
          startFreqHz: 1900,
          endFreqHz: 460,
          q: 1.6,
          spaceSendGain: 0.24,
        });
        break;
      case 'telegraph':
        this.emitAnalogSweep({
          type: 'sawtooth',
          startFreq: cfg.root * 1.5,
          endFreq: cfg.root * 3.8,
          durationSec: 0.22,
          peakGain: 0.19,
          category: 'special',
          detuneCents: 11,
          filterType: 'lowpass',
          filterStartHz: 900,
          filterEndHz: cfg.filter,
          spaceSendGain: 0.28,
        });
        break;
      case 'slam':
        this.duckBossMusic(0.4, 220);
        this.emitAnalogSweep({
          type: 'sawtooth',
          startFreq: cfg.root * 1.2,
          endFreq: 38,
          durationSec: 0.26,
          peakGain: 0.3,
          category: 'special',
          detuneCents: 12,
          filterType: 'lowpass',
          filterStartHz: 1100,
          filterEndHz: 180,
          spaceSendGain: 0.28,
        });
        this.emitShapedNoise({
          durationSec: 0.2,
          peakGain: 0.28,
          category: 'special',
          filterType: 'lowpass',
          startFreqHz: 850,
          endFreqHz: 190,
          spaceSendGain: 0.24,
        });
        break;
      case 'enraged':
        // Phase-2 overload siren + synth brass swell + smart music duck
        this.duckActiveMusic(0.38, 520);
        this.emitAnalogSweep({
          type: 'sawtooth',
          startFreq: cfg.root * 2,
          endFreq: cfg.root * 4.5,
          durationSec: 0.28,
          peakGain: 0.22,
          category: 'special',
          detuneCents: 15,
          filterType: 'bandpass',
          filterStartHz: 1200,
          filterEndHz: 2800,
          filterQ: 1.8,
          spaceSendGain: 0.36,
        });
        this.emitCyberChord([cfg.root, cfg.root * 1.414, cfg.root * 2, cfg.root * 3], {
          type: 'sawtooth',
          durationSec: 0.52,
          peakGainPerNote: 0.11,
          startOffsetSec: 0.14,
          category: 'special',
          detuneCents: 14,
          filterStartHz: cfg.filter,
          filterEndHz: 480,
          sustainHoldRatio: 0.65,
          spaceSendGain: 0.4,
        });
        break;
      case 'victory':
        // Bespoke boss-defeat synthwave fanfare + smart music duck
        this.duckActiveMusic(0.35, 650);
        this.emitTelemetryBurst(
          [cfg.root * 4, cfg.root * 5, cfg.root * 6, cfg.root * 8, cfg.root * 7.5, cfg.root * 8, cfg.root * 10],
          0.072,
          {
            type: tid === 'table4' ? 'triangle' : 'sawtooth',
            noteDurationSec: 0.13,
            peakGain: 0.16,
            category: 'special',
            filterHz: cfg.filter,
            filterQ: 0.9,
            spaceSendGain: 0.34,
          },
        );
        this.emitCyberChord([cfg.root * 2, cfg.root * 3, cfg.root * 4, cfg.root * 5], {
          type: 'sawtooth',
          durationSec: 0.65,
          peakGainPerNote: 0.085,
          startOffsetSec: 0.42,
          category: 'special',
          detuneCents: 9,
          filterStartHz: 2500,
          filterEndHz: 850,
          sustainHoldRatio: 0.68,
          spaceSendGain: 0.42,
        });
        break;
    }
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
    // Re-voiced: sandbox trap clamp crunch + shimmering quarantine chord
    this.emitShapedNoise({
      durationSec: 0.06,
      peakGain: 0.18,
      category: 'special',
      filterType: 'bandpass',
      startFreqHz: 2400,
      endFreqHz: 1100,
      q: 2.0,
    });
    this.emitAnalogSweep({
      type: 'sawtooth',
      startFreq: 260,
      endFreq: 92,
      durationSec: 0.095,
      peakGain: 0.18,
      category: 'special',
      filterType: 'lowpass',
      filterStartHz: 1400,
      filterEndHz: 340,
    });
    this.emitTelemetryBurst([523.25, 659.25, 783.99, 1046.5, 1318.5], 0.058, {
      type: 'triangle',
      noteDurationSec: 0.15,
      peakGain: 0.12,
      startOffsetSec: 0.05,
      category: 'special',
      spaceSendGain: 0.28,
    });
  }

  playFrenzyTargetSpit(): void {
    // Re-voiced: sandbox quarantine release surge
    this.emitShapedNoise({
      durationSec: 0.08,
      peakGain: 0.14,
      category: 'special',
      filterType: 'bandpass',
      startFreqHz: 1400,
      endFreqHz: 2600,
      q: 1.6,
      spaceSendGain: 0.2,
    });
    this.emitAnalogSweep({
      type: 'sawtooth',
      startFreq: 320,
      endFreq: 960,
      durationSec: 0.14,
      peakGain: 0.14,
      category: 'special',
      detuneCents: 8,
      filterType: 'lowpass',
      filterStartHz: 1200,
      filterEndHz: 2400,
      spaceSendGain: 0.24,
    });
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
    // Re-voiced: packet railgun capacitor spool-up
    this.emitAnalogSweep({
      type: 'sawtooth',
      startFreq: 380,
      endFreq: 1120,
      durationSec: 0.24,
      peakGain: 0.1,
      category: 'special',
      filterType: 'bandpass',
      filterStartHz: 1400,
      filterEndHz: 3200,
      filterQ: 2.0,
      spaceSendGain: 0.22,
    });
    this.emitShapedNoise({
      durationSec: 0.22,
      peakGain: 0.09,
      category: 'special',
      filterType: 'highpass',
      startFreqHz: 2800,
      endFreqHz: 4200,
    });
  }

  playCannonFire(): void {
    // Re-voiced: heavy plasma railgun boom!
    this.emitAnalogSweep({
      type: 'sine',
      startFreq: 170,
      endFreq: 36,
      durationSec: 0.3,
      peakGain: 0.34,
      category: 'special',
      spaceSendGain: 0.28,
    });
    this.emitAnalogSweep({
      type: 'sawtooth',
      startFreq: 280,
      endFreq: 54,
      durationSec: 0.2,
      peakGain: 0.2,
      startOffsetSec: 0.008,
      category: 'special',
      detuneCents: 12,
      filterType: 'lowpass',
      filterStartHz: 1600,
      filterEndHz: 240,
      spaceSendGain: 0.26,
    });
    this.emitShapedNoise({
      durationSec: 0.22,
      peakGain: 0.26,
      category: 'special',
      filterType: 'bandpass',
      startFreqHz: 950,
      endFreqHz: 280,
      q: 0.9,
      spaceSendGain: 0.24,
    });
  }

  playMenuTick(): void {
    // Crisp retro-analog UI menu tick
    this.emitAnalogSweep({
      type: 'triangle',
      startFreq: 680,
      endFreq: 920,
      durationSec: 0.048,
      peakGain: 0.12,
      category: 'point',
      detuneCents: 4,
    });
  }

  playGameStart(): void {
    // Warm 80s CRT synth boot-up chord + rising shimmer
    this.emitTelemetryBurst([392.0, 493.88, 587.33, 783.99], 0.055, {
      type: 'triangle',
      noteDurationSec: 0.12,
      peakGain: 0.18,
      category: 'special',
      spaceSendGain: 0.28,
    });
    this.emitCyberChord([261.63, 392.0, 493.88, 659.25], {
      type: 'sawtooth',
      durationSec: 0.52,
      peakGainPerNote: 0.075,
      startOffsetSec: 0.14,
      category: 'special',
      detuneCents: 9,
      filterStartHz: 2300,
      filterEndHz: 880,
      sustainHoldRatio: 0.62,
      spaceSendGain: 0.38,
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
    // Re-voiced: high-speed fiber skyway mag-launch surge
    this.emitShapedNoise({
      durationSec: 0.22,
      peakGain: 0.2,
      category: 'special',
      filterType: 'bandpass',
      startFreqHz: 1100,
      endFreqHz: 2900,
      q: 1.3,
      spaceSendGain: 0.28,
    });
    this.emitAnalogSweep({
      type: 'sawtooth',
      startFreq: 392.0,
      endFreq: 1046.5,
      durationSec: 0.24,
      peakGain: 0.16,
      category: 'special',
      detuneCents: 9,
      filterType: 'lowpass',
      filterStartHz: 1600,
      filterEndHz: 2800,
      spaceSendGain: 0.32,
    });
    this.emitAnalogSweep({
      type: 'triangle',
      startFreq: 587.33,
      endFreq: 1318.5,
      durationSec: 0.22,
      peakGain: 0.16,
      startOffsetSec: 0.035,
      category: 'special',
      spaceSendGain: 0.3,
    });
  }

  playDiverterClick(): void {
    // Crisp cyber-logic diverter switch snap (dry 'flipper' core)
    this.emitAnalogSweep({
      type: 'square',
      startFreq: 820,
      endFreq: 1240,
      durationSec: 0.035,
      peakGain: 0.14,
      category: 'flipper',
      filterType: 'bandpass',
      filterStartHz: 1900,
      filterQ: 2.0,
    });
    this.emitShapedNoise({
      durationSec: 0.016,
      peakGain: 0.13,
      category: 'flipper',
      filterType: 'bandpass',
      startFreqHz: 2400,
      q: 2.2,
    });
  }

  playShellSnap(isImpact = false): void {
    // Re-voiced: crisp firewall gate slam (dry mechanical)
    if (isImpact) {
      this.emitAnalogSweep({
        type: 'triangle',
        startFreq: 540,
        endFreq: 190,
        durationSec: 0.065,
        peakGain: 0.2,
        category: 'bumper',
      });
      this.emitAnalogSweep({
        type: 'square',
        startFreq: 1380,
        endFreq: 640,
        durationSec: 0.026,
        peakGain: 0.11,
        category: 'flipper',
        filterType: 'bandpass',
        filterStartHz: 2100,
        filterQ: 2.0,
      });
      this.emitShapedNoise({
        durationSec: 0.024,
        peakGain: 0.15,
        category: 'flipper',
        filterType: 'bandpass',
        startFreqHz: 2250,
        q: 2.1,
      });
    } else {
      this.emitAnalogSweep({
        type: 'triangle',
        startFreq: 420,
        endFreq: 155,
        durationSec: 0.055,
        peakGain: 0.17,
        category: 'flipper',
      });
      this.emitShapedNoise({
        durationSec: 0.02,
        peakGain: 0.13,
        category: 'flipper',
        filterType: 'bandpass',
        startFreqHz: 2050,
        q: 2.3,
      });
    }
  }

  playRescueBoostFire(): void {
    // Re-voiced: emergency mag-boost launch pulse
    this.emitAnalogSweep({
      type: 'triangle',
      startFreq: 175,
      endFreq: 520,
      durationSec: 0.1,
      peakGain: 0.24,
      category: 'special',
      spaceSendGain: 0.22,
    });
    this.emitShapedNoise({
      durationSec: 0.06,
      peakGain: 0.18,
      category: 'special',
      filterType: 'bandpass',
      startFreqHz: 1150,
      endFreqHz: 2200,
      q: 1.4,
    });
  }

  playRescueBoostImpact(): void {
    // Re-voiced: punchy cyber-boost release boom
    this.emitAnalogSweep({
      type: 'sawtooth',
      startFreq: 340,
      endFreq: 90,
      durationSec: 0.15,
      peakGain: 0.22,
      category: 'special',
      detuneCents: 10,
      filterType: 'lowpass',
      filterStartHz: 1600,
      filterEndHz: 320,
      spaceSendGain: 0.24,
    });
    this.emitShapedNoise({
      durationSec: 0.095,
      peakGain: 0.22,
      category: 'special',
      filterType: 'bandpass',
      startFreqHz: 1750,
      endFreqHz: 680,
      q: 1.2,
      spaceSendGain: 0.2,
    });
  }

  playAbyssalWarp(): void {
    this.playTableBossCue('warp', this.theme);
  }

  playPillarShatter(): void {
    this.playTableBossCue('pillarShatter', this.theme);
  }

  playPowerSlamTelegraph(): void {
    this.playTableBossCue('telegraph', this.theme);
  }

  playPowerSlamSlam(): void {
    this.playTableBossCue('slam', this.theme);
  }

  playTableBoss1Emerge(): void {
    // APT29 Cozy Bear dramatic cyber-boss emerge + music duck
    this.duckActiveMusic(0.38, 560);
    this.emitTelemetryBurst([261.63, 392.0, 523.25, 783.99], 0.085, {
      type: 'sawtooth',
      noteDurationSec: 0.18,
      peakGain: 0.16,
      category: 'special',
      filterHz: 1950,
      spaceSendGain: 0.34,
    });
    this.emitCyberChord([130.81, 196.0, 261.63, 392.0], {
      type: 'sawtooth',
      durationSec: 0.56,
      peakGainPerNote: 0.1,
      startOffsetSec: 0.26,
      category: 'special',
      detuneCents: 12,
      filterStartHz: 2100,
      filterEndHz: 520,
      sustainHoldRatio: 0.68,
      spaceSendGain: 0.4,
    });
    this.emitShapedNoise({
      durationSec: 0.28,
      peakGain: 0.22,
      category: 'special',
      filterType: 'bandpass',
      startFreqHz: 1450,
      endFreqHz: 420,
      q: 1.1,
      spaceSendGain: 0.3,
    });
  }

  playTableBoss1Shot(): void {
    // Pressurized C2 packet pulse orb launch
    this.emitAnalogSweep({
      type: 'sawtooth',
      startFreq: 680,
      endFreq: 240,
      durationSec: 0.13,
      peakGain: 0.18,
      category: 'special',
      filterType: 'lowpass',
      filterStartHz: 1950,
      filterEndHz: 520,
      spaceSendGain: 0.24,
    });
    this.emitShapedNoise({
      durationSec: 0.055,
      peakGain: 0.14,
      category: 'special',
      filterType: 'bandpass',
      startFreqHz: 1850,
      q: 1.6,
    });
  }

  playTableBoss1Repel(): void {
    // Cyber firewall pulse repulsion burst
    this.emitShapedNoise({
      durationSec: 0.11,
      peakGain: 0.24,
      category: 'special',
      filterType: 'bandpass',
      startFreqHz: 1550,
      endFreqHz: 620,
      q: 1.3,
      spaceSendGain: 0.22,
    });
    this.emitAnalogSweep({
      type: 'sawtooth',
      startFreq: 240,
      endFreq: 620,
      durationSec: 0.11,
      peakGain: 0.2,
      category: 'special',
      filterType: 'lowpass',
      filterStartHz: 1400,
      filterEndHz: 2400,
      spaceSendGain: 0.22,
    });
  }

  playTableBoss1Hit(): void {
    this.playTableBossCue('crit', 'table1');
  }

  playTableBoss1Victory(): void {
    this.playTableBossCue('victory', 'table1');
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

  /** Table 3: ScoutNode forensic pulse rollover chirp (routed via 'point'). */
  playElectricScoutPulse(): void {
    this.emitTelemetryBurst([880, 1318.5], 0.042, {
      type: 'triangle',
      noteDurationSec: 0.075,
      peakGain: 0.18,
      category: 'point',
      pitchSlideRatio: 1.08,
    });
  }

  /** Table 3: CapacitorNode static-charge step & tier-3 discharge burst (routed via 'special'). */
  playElectricCapacitorStep(tier: number): void {
    if (tier <= 1) {
      this.emitAnalogSweep({
        type: 'triangle',
        startFreq: 523.25,
        endFreq: 698.46,
        durationSec: 0.11,
        peakGain: 0.2,
        category: 'special',
        spaceSendGain: 0.2,
      });
      this.emitShapedNoise({
        durationSec: 0.035,
        peakGain: 0.11,
        startOffsetSec: 0.02,
        category: 'special',
        filterType: 'bandpass',
        startFreqHz: 2400,
        q: 2.2,
      });
      return;
    }
    if (tier === 2) {
      this.emitAnalogSweep({
        type: 'sawtooth',
        startFreq: 659.25,
        endFreq: 987.77,
        durationSec: 0.14,
        peakGain: 0.18,
        category: 'special',
        detuneCents: 8,
        filterType: 'lowpass',
        filterStartHz: 2200,
        filterEndHz: 1100,
        spaceSendGain: 0.26,
      });
      this.emitShapedNoise({
        durationSec: 0.06,
        peakGain: 0.14,
        startOffsetSec: 0.04,
        category: 'special',
        filterType: 'bandpass',
        startFreqHz: 2800,
        q: 2.4,
      });
      return;
    }
    this.emitAnalogSweep({
      type: 'sawtooth',
      startFreq: 440,
      endFreq: 1320,
      durationSec: 0.16,
      peakGain: 0.2,
      category: 'special',
      detuneCents: 10,
      filterType: 'lowpass',
      filterStartHz: 1600,
      filterEndHz: 2900,
      spaceSendGain: 0.28,
    });
    this.emitShapedNoise({
      durationSec: 0.14,
      peakGain: 0.22,
      startOffsetSec: 0.02,
      category: 'special',
      filterType: 'bandpass',
      startFreqHz: 2200,
      endFreqHz: 950,
      q: 1.5,
      spaceSendGain: 0.24,
    });
  }

  /** Table 3: SweepC cross-lane arc snap (routed via 'special'). */
  playElectricSweepSnap(): void {
    this.emitAnalogSweep({
      type: 'triangle',
      startFreq: 740,
      endFreq: 1108.73,
      durationSec: 0.068,
      peakGain: 0.2,
      category: 'special',
      spaceSendGain: 0.18,
    });
    this.emitShapedNoise({
      durationSec: 0.042,
      peakGain: 0.14,
      startOffsetSec: 0.01,
      category: 'special',
      filterType: 'highpass',
      startFreqHz: 2600,
    });
  }

  /** Table 3: BossStage2 -> Boss3Core dynamo upgrade cue with boss ducking. */
  playBossUpgradeCue(): void {
    this.duckBossMusic(0.38, 420);
    this.duckActiveMusic(0.45, 420);
    this.emitTelemetryBurst([261.63, 392.0, 523.25, 783.99], 0.085, {
      type: 'sawtooth',
      noteDurationSec: 0.16,
      peakGain: 0.16,
      category: 'special',
      filterHz: 2100,
      spaceSendGain: 0.34,
    });
    this.emitShapedNoise({
      durationSec: 0.2,
      peakGain: 0.16,
      startOffsetSec: 0.24,
      category: 'special',
      filterType: 'bandpass',
      startFreqHz: 1800,
      endFreqHz: 2800,
      q: 1.4,
      spaceSendGain: 0.26,
    });
  }

  /** Table 3: BossStage2/Boss3Core impact cue (vulnerable crunch vs. shielded ping). */
  playElectricBossHit(vulnerable: boolean): void {
    if (vulnerable) {
      this.playTableBossCue('crit', 'table3');
      return;
    }
    this.playTableBossCue('guardBlock', 'table3');
  }

  /** Table 3: Boss3Core defeat fanfare chord (routed via 'special'). */
  playBossDefeatCue(): void {
    this.playTableBossCue('victory', 'table3');
  }

  playXpOrbCollect(orbIndex: number): void {
    const notes = [523.25, 659.25, 783.99];
    const base = notes[Math.max(0, Math.min(2, orbIndex))];
    this.emitAnalogSweep({
      type: 'triangle',
      startFreq: base,
      endFreq: base * 1.25,
      durationSec: 0.13,
      peakGain: 0.18,
      category: 'special',
      spaceSendGain: 0.22,
    });
    this.emitAnalogSweep({
      type: 'sine',
      startFreq: base * 1.5,
      endFreq: base * 2,
      durationSec: 0.18,
      peakGain: 0.14,
      startOffsetSec: 0.055,
      category: 'special',
      spaceSendGain: 0.28,
    });
  }

  playUpgradeFanfare(): void {
    // Lush VHS synth upgrade shimmer + resolution chord
    this.duckActiveMusic(0.45, 720);
    const shimmer = [392.0, 440.0, 493.88, 523.25, 587.33, 659.25, 783.99];
    this.emitTelemetryBurst(shimmer, 0.095, {
      type: 'triangle',
      noteDurationSec: 0.16,
      peakGain: 0.14,
      category: 'special',
      pitchSlideRatio: 1.012,
      spaceSendGain: 0.34,
    });
    this.emitCyberChord([523.25, 659.25, 783.99, 1046.5], {
      type: 'sawtooth',
      durationSec: 0.62,
      peakGainPerNote: 0.08,
      startOffsetSec: 0.68,
      category: 'special',
      detuneCents: 9,
      filterStartHz: 2300,
      filterEndHz: 950,
      sustainHoldRatio: 0.64,
      spaceSendGain: 0.42,
    });
  }

  playAchievementUnlock(tier: 'bronze' | 'silver' | 'gold'): void {
    const notes =
      tier === 'gold'
        ? [523.25, 659.25, 783.99, 1046.5, 1318.5]
        : tier === 'silver'
          ? [523.25, 659.25, 783.99, 1046.5]
          : [523.25, 659.25, 783.99];
    this.emitTelemetryBurst(notes, 0.056, {
      type: tier === 'gold' ? 'sawtooth' : 'triangle',
      noteDurationSec: 0.1,
      peakGain: tier === 'gold' ? 0.15 : 0.18,
      category: 'special',
      filterHz: 2200,
      spaceSendGain: 0.3,
    });
    if (tier === 'gold' || tier === 'silver') {
      this.emitCyberChord(notes.slice(0, 4), {
        type: 'triangle',
        durationSec: tier === 'gold' ? 0.42 : 0.28,
        peakGainPerNote: 0.08,
        startOffsetSec: notes.length * 0.055,
        category: 'special',
        detuneCents: 7,
        filterStartHz: 2400,
        filterEndHz: 1100,
        spaceSendGain: 0.36,
      });
    }
  }

  playIntelCheckOpen(): void {
    this.emitTelemetryBurst([587.33, 880.0], 0.06, {
      type: 'triangle',
      noteDurationSec: 0.09,
      peakGain: 0.18,
      category: 'special',
      spaceSendGain: 0.24,
    });
  }

  playIntelAnswerCorrect(): void {
    this.emitTelemetryBurst([523.25, 659.25, 1046.5], 0.052, {
      type: 'triangle',
      noteDurationSec: 0.11,
      peakGain: 0.2,
      category: 'special',
      spaceSendGain: 0.28,
    });
  }

  playIntelAnswerWrong(): void {
    this.emitAnalogSweep({
      type: 'sawtooth',
      startFreq: 320,
      endFreq: 150,
      durationSec: 0.22,
      peakGain: 0.18,
      category: 'special',
      detuneCents: 10,
      filterType: 'lowpass',
      filterStartHz: 1200,
      filterEndHz: 360,
      spaceSendGain: 0.2,
    });
  }
}
