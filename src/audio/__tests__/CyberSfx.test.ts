import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ThemeId } from '../../config/palette';
import {
  classifyThreatAudioTier,
  type TableBossAudioEvent,
} from '../CyberSfxVoices';
import { RetroAudio, type SfxCategory } from '../RetroAudio';

interface RecordedParam {
  kind: string;
  value: number;
  time: number;
}

class MockAudioParam {
  value = 0;
  readonly events: RecordedParam[] = [];

  setValueAtTime(v: number, t: number): this {
    this.events.push({ kind: 'set', value: v, time: t });
    this.value = v;
    return this;
  }

  linearRampToValueAtTime(v: number, t: number): this {
    this.events.push({ kind: 'lin', value: v, time: t });
    this.value = v;
    return this;
  }

  exponentialRampToValueAtTime(v: number, t: number): this {
    this.events.push({ kind: 'exp', value: v, time: t });
    this.value = v;
    return this;
  }

  setTargetAtTime(v: number, t: number, _tau: number): this {
    this.events.push({ kind: 'target', value: v, time: t });
    this.value = v;
    return this;
  }

  cancelScheduledValues(_t: number): this {
    return this;
  }
}

class MockAudioNode {
  readonly label: string;
  readonly connections: MockAudioNode[] = [];

  constructor(label: string) {
    this.label = label;
  }

  connect(dest: MockAudioNode): MockAudioNode {
    this.connections.push(dest);
    return dest;
  }

  disconnect(): void {
    this.connections.length = 0;
  }
}

class MockGainNode extends MockAudioNode {
  readonly gain = new MockAudioParam();
  constructor() {
    super('gain');
  }
}

class MockOscillatorNode extends MockAudioNode {
  type: OscillatorType = 'sine';
  readonly frequency = new MockAudioParam();
  readonly detune = new MockAudioParam();
  startedAt: number | null = null;
  stoppedAt: number | null = null;

  constructor() {
    super('osc');
  }

  start(t = 0): void {
    this.startedAt = t;
  }

  stop(t = 0): void {
    this.stoppedAt = t;
  }
}

class MockFilterNode extends MockAudioNode {
  type: BiquadFilterType = 'lowpass';
  readonly frequency = new MockAudioParam();
  readonly Q = new MockAudioParam();

  constructor() {
    super('filter');
  }
}

class MockDelayNode extends MockAudioNode {
  readonly delayTime = new MockAudioParam();
  constructor() {
    super('delay');
  }
}

class MockBufferSourceNode extends MockAudioNode {
  buffer: unknown = null;
  startedAt: number | null = null;
  constructor() {
    super('bufferSource');
  }
  start(t = 0, _offset?: number, _dur?: number): void {
    this.startedAt = t;
  }
}

class MockCompressorNode extends MockAudioNode {
  readonly threshold = new MockAudioParam();
  readonly knee = new MockAudioParam();
  readonly ratio = new MockAudioParam();
  readonly attack = new MockAudioParam();
  readonly release = new MockAudioParam();
  constructor() {
    super('compressor');
  }
}

class MockAudioContext {
  state: AudioContextState = 'running';
  sampleRate = 44100;
  currentTime = 1.0;
  readonly destination = new MockAudioNode('destination');
  readonly oscillators: MockOscillatorNode[] = [];
  readonly filters: MockFilterNode[] = [];
  readonly sources: MockBufferSourceNode[] = [];
  readonly gains: MockGainNode[] = [];
  readonly delays: MockDelayNode[] = [];

  createGain(): MockGainNode {
    const g = new MockGainNode();
    this.gains.push(g);
    return g;
  }

  createOscillator(): MockOscillatorNode {
    const o = new MockOscillatorNode();
    this.oscillators.push(o);
    return o;
  }

  createBiquadFilter(): MockFilterNode {
    const f = new MockFilterNode();
    this.filters.push(f);
    return f;
  }

  createDelay(_max = 1.0): MockDelayNode {
    const d = new MockDelayNode();
    this.delays.push(d);
    return d;
  }

  createDynamicsCompressor(): MockCompressorNode {
    return new MockCompressorNode();
  }

  createBufferSource(): MockBufferSourceNode {
    const s = new MockBufferSourceNode();
    this.sources.push(s);
    return s;
  }

  createBuffer(channels: number, length: number, sampleRate: number) {
    const data = new Float32Array(length);
    return {
      numberOfChannels: channels,
      length,
      sampleRate,
      duration: length / sampleRate,
      getChannelData: () => data,
    };
  }

  resume(): Promise<void> {
    this.state = 'running';
    return Promise.resolve();
  }

  suspend(): Promise<void> {
    this.state = 'suspended';
    return Promise.resolve();
  }
}

function installMockWindowAudio(): MockAudioContext {
  const ctx = new MockAudioContext();
  const fakeWindow = {
    AudioContext: function AudioContextCtor() {
      return ctx;
    },
    localStorage: {
      getItem: () => null,
      setItem: () => {},
    },
  };
  vi.stubGlobal('window', fakeWindow);
  return ctx;
}

const ALL_THEMES: readonly ThemeId[] = ['table1', 'table2', 'table3', 'table4', 'table5'];
const ALL_BOSS_EVENTS: readonly TableBossAudioEvent[] = [
  'warp',
  'hit',
  'crit',
  'guardBlock',
  'pillarShatter',
  'hazardSpawn',
  'telegraph',
  'slam',
  'enraged',
  'victory',
];
const ALL_SFX_CATEGORIES: readonly SfxCategory[] = ['flipper', 'bumper', 'point', 'special', 'music'];

describe('Cyberpunk / VHS Lo-Fi SFX Suite', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('classifies Malware vs. APT/Rare threats accurately', () => {
    expect(classifyThreatAudioTier({ rarity: 'COMMON', name: 'LOCKBIT 3.0' })).toBe('malware');
    expect(classifyThreatAudioTier({ rarity: 'COMMON', name: 'STUXNET' })).toBe('malware');
    expect(classifyThreatAudioTier({ rarity: 'UNCOMMON', name: 'BEACON IMPLANT' })).toBe('malware');
    expect(classifyThreatAudioTier({ rarity: 'COMMON', name: 'MIMIKATZ' })).toBe('malware');
    expect(classifyThreatAudioTier(null)).toBe('malware');

    expect(classifyThreatAudioTier({ rarity: 'RARE', name: 'POWERSHELL LOLBIN' })).toBe('apt');
    expect(classifyThreatAudioTier({ rarity: 'UNCOMMON', name: 'APT29 COZY BEAR' })).toBe('apt');
    expect(classifyThreatAudioTier({ rarity: 'UNCOMMON', name: 'FIN7 INTRUSION' })).toBe('apt');
    expect(classifyThreatAudioTier({ rarity: 'COMMON', name: 'LAZARUS GROUP' })).toBe('apt');
    expect(classifyThreatAudioTier({ rarity: 'UNCOMMON', name: 'SANDWORM APT44' })).toBe('apt');
    expect(classifyThreatAudioTier({ rarity: 'UNCOMMON', name: 'VOLT TYPHOON' })).toBe('apt');
    expect(classifyThreatAudioTier({ rarity: 'UNCOMMON', name: 'XENOTIME' })).toBe('apt');
    expect(classifyThreatAudioTier({ rarity: 'UNCOMMON', name: 'OPFOR RED CELL OVERLORD' })).toBe('apt');
    expect(classifyThreatAudioTier({ rarity: 'UNCOMMON', name: 'RED-CELL SWARM' })).toBe('apt');
  });

  it('passes auditSpecialSfxRouting() with zero leaks across all special SFX methods', () => {
    installMockWindowAudio();
    const audio = new RetroAudio();
    audio.unlock();
    const audit = audio.auditSpecialSfxRouting();

    expect(audit.passed).toBe(true);
    expect(audit.leaks).toEqual([]);
    expect(audit.leakedEventsWithSpecialZero).toBe(0);
    expect(audit.specialEventsWithMusicZero).toBeGreaterThan(audit.totalMethods);
    expect(audit.totalMethods).toBeGreaterThanOrEqual(70);

    audio.stopAmbientMusic();
    audio.stopTitleMusic();
    audio.stopBossMusic();
  });

  it('routes special VHS slapback delay strictly inside categoryBusGains.special', () => {
    const ctx = installMockWindowAudio();
    const audio = new RetroAudio();
    audio.unlock();

    const internal = audio as unknown as {
      specialSpaceInput: MockGainNode;
      categoryBusGains: Record<Exclude<SfxCategory, 'music'>, MockGainNode>;
      musicBusGain: MockGainNode;
      musicDuckGain: MockGainNode;
      sfxGain: MockGainNode;
    };

    expect(internal.specialSpaceInput).toBeTruthy();
    expect(internal.musicDuckGain).toBeTruthy();
    expect(internal.musicBusGain.connections).toContain(internal.musicDuckGain);

    // Traverse downstream from specialSpaceInput without following feedback back to delay
    const visited = new Set<MockAudioNode>();
    const terminals: MockAudioNode[] = [];
    const queue: MockAudioNode[] = [internal.specialSpaceInput];
    while (queue.length > 0) {
      const node = queue.shift()!;
      if (visited.has(node)) continue;
      visited.add(node);
      if (node === internal.categoryBusGains.special) {
        terminals.push(node);
        continue; // Stop at the special bus boundary
      }
      for (const next of node.connections) {
        if (!visited.has(next)) queue.push(next);
      }
    }

    expect(terminals).toContain(internal.categoryBusGains.special);
    expect(visited.has(internal.musicBusGain)).toBe(false);
    expect(visited.has(internal.categoryBusGains.flipper)).toBe(false);
    expect(visited.has(internal.categoryBusGains.bumper)).toBe(false);
    expect(visited.has(internal.categoryBusGains.point)).toBe(false);
    expect(ctx.delays.length).toBeGreaterThanOrEqual(2);

    audio.stopAmbientMusic();
  });

  it('emits finite valid frequencies and non-negative timings across all 5 tables and SFX methods', () => {
    const ctx = installMockWindowAudio();
    const audio = new RetroAudio();
    audio.unlock();
    // Clear any ambient ticks scheduled on unlock
    ctx.oscillators.length = 0;
    ctx.filters.length = 0;
    ctx.sources.length = 0;

    for (const theme of ALL_THEMES) {
      audio.setTheme(theme);
      audio.playFlipperUp();
      audio.playFlipperDown();
      audio.playPopBumper();
      audio.playSlingshot();
      audio.playSpinnerTick(0.65, theme);
      audio.playSpinnerContact(0.75, theme);
      audio.playDropTargetHit();
      audio.playBankClear();
      audio.playRampComplete();
      audio.playTopLaneLit(1);
      audio.playLaneUnlit();
      audio.playTopLanesComplete();
      audio.playNudge();
      audio.playTilt();
      audio.playPlungerLaunch(0.8);
      audio.playBallSaved();
      audio.playBallLost(false);
      audio.playBallLost(true);
      audio.playHydroJetBoost('ascent');
      audio.playHydroJetBoost('branch');
      audio.playHydroJetBoost('descent');
      audio.playElectricChargeFull();
      audio.playElectricKickback();
      audio.playThreatEncounterStart('malware', theme);
      audio.playThreatEncounterStart('apt', theme);
      audio.playMiniBossSpawn(theme);
      audio.playMultiballLaunch(theme);
      for (const evt of ALL_BOSS_EVENTS) {
        audio.playTableBossCue(evt, theme);
      }
    }

    // Legacy & UI & CPT & Armory & Consumables
    audio.playPirateShipHit();
    audio.playCannonFuse();
    audio.playCannonFire();
    audio.playWhirlpoolSuck();
    audio.playWhirlpoolSpit();
    audio.playCaveEnter();
    audio.playCaveTargetPush();
    audio.playFrenzyTargetChomp();
    audio.playFrenzyTargetSpit();
    audio.playShellSnap(false);
    audio.playShellSnap(true);
    audio.playDiverterClick();
    audio.playSkywayLaunch();
    audio.playRescueBoostFire();
    audio.playRescueBoostImpact();
    audio.playSideBossARoar();
    audio.playSideBossAHit();
    audio.playBoss1CoreEmerge();
    audio.playMiniBossAEmerge();
    audio.playVariantSparkle(0);
    audio.playPinballWobble();
    audio.playSpecimenCaught();
    audio.playSpecimenBrokeFree();
    audio.playRouletteTick(0.5);
    audio.playRouletteWin();
    audio.playTableBoss1Emerge();
    audio.playTableBoss1Shot();
    audio.playTableBoss1Repel();
    audio.playTableBoss1Hit();
    audio.playTableBoss1Victory();
    audio.playElectricScoutPulse();
    audio.playElectricCapacitorStep(1);
    audio.playElectricCapacitorStep(2);
    audio.playElectricCapacitorStep(3);
    audio.playElectricSweepSnap();
    audio.playBossUpgradeCue();
    audio.playElectricBossHit(true);
    audio.playElectricBossHit(false);
    audio.playBossDefeatCue();
    audio.playCrewSyncEscalation(0);
    audio.playCrewSyncEscalation(3);
    audio.playObjectiveStepComplete('EXEC');
    audio.playObjectiveStepComplete('POST_MISSION');
    audio.playPostMissionTick();
    audio.playRoeLockoutAlarm();
    audio.playRoeWaiverDeflect();
    (['S', 'A', 'B', 'C'] as const).forEach((g) => audio.playMissionCompleteFanfare(g));
    audio.playItemShopOpen();
    audio.playItemShopEnter();
    audio.playItemShopBuy();
    audio.playUiDenied();
    audio.playPerkToggle(true);
    audio.playPerkToggle(false);
    audio.playConsumableDeploy('th_yara_sweep');
    audio.playConsumableDeploy('pt_exploit_payload');
    audio.playConsumableDeploy('ir_host_isolation');
    audio.playXpOrbCollect(2);
    audio.playUpgradeFanfare();
    audio.playAchievementUnlock('bronze');
    audio.playAchievementUnlock('silver');
    audio.playAchievementUnlock('gold');
    audio.playMenuTick();
    audio.playGameStart();
    for (const cat of ALL_SFX_CATEGORIES) {
      audio.playSfxPreview(cat);
    }

    expect(ctx.oscillators.length).toBeGreaterThan(200);
    for (const osc of ctx.oscillators) {
      expect(osc.startedAt).not.toBeNull();
      expect(osc.stoppedAt).not.toBeNull();
      expect(Number.isFinite(osc.startedAt!)).toBe(true);
      expect(Number.isFinite(osc.stoppedAt!)).toBe(true);
      expect(osc.startedAt!).toBeGreaterThanOrEqual(0);
      expect(osc.stoppedAt!).toBeGreaterThan(osc.startedAt!);
      for (const ev of osc.frequency.events) {
        expect(Number.isFinite(ev.value)).toBe(true);
        expect(ev.value).toBeGreaterThanOrEqual(20);
        expect(Number.isFinite(ev.time)).toBe(true);
        expect(ev.time).toBeGreaterThanOrEqual(0);
      }
    }
    for (const flt of ctx.filters) {
      for (const ev of flt.frequency.events) {
        expect(Number.isFinite(ev.value)).toBe(true);
        expect(ev.value).toBeGreaterThanOrEqual(20);
        expect(ev.value).toBeLessThanOrEqual(20_000);
      }
    }
    for (const src of ctx.sources) {
      expect(src.startedAt).not.toBeNull();
      expect(Number.isFinite(src.startedAt!)).toBe(true);
      expect(src.startedAt!).toBeGreaterThanOrEqual(0);
    }

    audio.stopAmbientMusic();
    audio.stopTitleMusic();
    audio.stopBossMusic();
  });

  it('routes playUiDenied and playPerkToggle through point, not special', () => {
    installMockWindowAudio();
    const audio = new RetroAudio();
    audio.unlock();
    const ctx = (audio as unknown as { ctx: MockAudioContext }).ctx;

    audio.setSfxVolume('point', 0);
    audio.setSfxVolume('special', 1);
    const beforeMuted = ctx.oscillators.length;
    audio.playUiDenied();
    audio.playPerkToggle(true);
    audio.playPerkToggle(false);
    expect(ctx.oscillators.length).toBe(beforeMuted);

    audio.setSfxVolume('point', 1);
    audio.setSfxVolume('special', 0);
    const beforeActive = ctx.oscillators.length;
    audio.playUiDenied();
    audio.playPerkToggle(true);
    expect(ctx.oscillators.length).toBeGreaterThan(beforeActive);

    audio.stopAmbientMusic();
  });

  it('ducks active music via musicDuckGain and restores after hold window', () => {
    vi.useFakeTimers();
    try {
      installMockWindowAudio();
      const audio = new RetroAudio();
      audio.unlock();
      const internal = audio as unknown as {
        musicDuckGain: MockGainNode;
        musicBusGain: MockGainNode;
      };

      audio.setSfxVolume('music', 0.8);
      audio.duckActiveMusic(0.4, 200);
      expect(internal.musicDuckGain.gain.value).toBeCloseTo(0.4, 3);
      expect(audio.getSfxVolume('music')).toBeCloseTo(0.8, 3);

      vi.advanceTimersByTime(220);
      expect(internal.musicDuckGain.gain.value).toBeCloseTo(1, 3);
      expect(audio.getSfxVolume('music')).toBeCloseTo(0.8, 3);

      audio.stopAmbientMusic();
    } finally {
      vi.useRealTimers();
    }
  });
});
