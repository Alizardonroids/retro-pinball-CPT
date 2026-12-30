import { describe, expect, it } from 'vitest';
import { MUSIC_TRACK_CATALOG } from '../../game/ItemShopStore';
import {
  getAdventureMusicStepIntervalMs,
  tickAdventureMusicStep,
  type AdventureMusicVoices,
} from '../AdventureMusicTracks';
import {
  getBossMusicStepIntervalMs,
  tickBossMusicStep,
  type BossMusicVoices,
} from '../BossMusicTracks';
import {
  getSynthArrangementState,
  type LofiVoices,
} from '../LofiArrangement';
import { RetroAudio } from '../RetroAudio';
import {
  TABLE1_MUSIC_TRACK_CATALOG,
  TABLE1_MUSIC_TRACK_IDS,
  getTable1TrackStepIntervalMs,
  playTable1TrackPreviewSnippet,
  tickTable1AmbientStep,
} from '../Table1AudioTracks';
import {
  TABLE2_AUDIO_TRACKS,
  TABLE2_AUDIO_TRACK_IDS,
  getTable2TrackStepIntervalMs,
  playTable2TrackPreviewSnippet,
  tickTable2AmbientStep,
} from '../Table2AudioTracks';
import {
  TABLE3_MUSIC_TRACK_CATALOG,
  getTable3TrackStepIntervalMs,
  playTable3TrackPreviewSnippet,
  tickTable3AmbientStep,
} from '../Table3AudioTracks';
import {
  TABLE4_MUSIC_TRACK_CATALOG,
  getTable4TrackStepIntervalMs,
  playTable4TrackPreviewSnippet,
  tickTable4AmbientStep,
} from '../Table4AudioTracks';
import {
  TABLE5_MUSIC_TRACK_CATALOG,
  getTable5TrackStepIntervalMs,
  playTable5TrackPreviewSnippet,
  tickTable5AmbientStep,
} from '../Table5AudioTracks';

interface VoiceCallCounts {
  pad: number;
  brass: number;
  bass: number;
  arp: number;
  lead: number;
  kick: number;
  snare: number;
  hat: number;
  legacyVoice: number;
  legacyChord: number;
  legacyPad: number;
  texture: number;
  kickSteps: number[];
  harmonicBreakdownSteps: number;
  invalidFreqs: number;
  negativeDelays: number;
}

function createMockLofiVoices() {
  const counts: VoiceCallCounts = {
    pad: 0,
    brass: 0,
    bass: 0,
    arp: 0,
    lead: 0,
    kick: 0,
    snare: 0,
    hat: 0,
    legacyVoice: 0,
    legacyChord: 0,
    legacyPad: 0,
    texture: 0,
    kickSteps: [],
    harmonicBreakdownSteps: 0,
    invalidFreqs: 0,
    negativeDelays: 0,
  };
  let currentStep = -1;

  const checkFreq = (f: number) => {
    if (!Number.isFinite(f) || f <= 0) counts.invalidFreqs += 1;
  };
  const checkDelay = (d?: number) => {
    if (d !== undefined && (!Number.isFinite(d) || d < 0)) counts.negativeDelays += 1;
  };

  const voices: LofiVoices = {
    playLofiVoice: (_t, f, _dur, _g, d) => {
      checkFreq(f);
      checkDelay(d);
      counts.legacyVoice += 1;
    },
    playLofiChord: (fs, _dur, _g, d) => {
      fs.forEach(checkFreq);
      checkDelay(d);
      counts.legacyChord += 1;
    },
    playLofiPad: (fs, _dur, _g, d) => {
      fs.forEach(checkFreq);
      checkDelay(d);
      counts.legacyPad += 1;
    },
    playLofiKick: (d) => {
      checkDelay(d);
      counts.kick += 1;
      counts.kickSteps.push(currentStep);
    },
    playLofiBrush: (d) => {
      checkDelay(d);
      counts.snare += 1;
    },
    playMoodTexture: () => {
      counts.texture += 1;
    },
    playSynthPad: (fs, _dur, _g, d) => {
      fs.forEach(checkFreq);
      checkDelay(d);
      counts.pad += 1;
      const arr = getSynthArrangementState(Math.max(0, currentStep));
      if (arr.isBreakdown) counts.harmonicBreakdownSteps += 1;
    },
    playSynthBrass: (fs, _dur, _g, d) => {
      fs.forEach(checkFreq);
      checkDelay(d);
      counts.brass += 1;
      const arr = getSynthArrangementState(Math.max(0, currentStep));
      if (arr.isBreakdown) counts.harmonicBreakdownSteps += 1;
    },
    playSynthBass: (f, _dur, _g, d) => {
      checkFreq(f);
      checkDelay(d);
      counts.bass += 1;
    },
    playSynthArp: (f, _dur, _g, d) => {
      checkFreq(f);
      checkDelay(d);
      counts.arp += 1;
      const arr = getSynthArrangementState(Math.max(0, currentStep));
      if (arr.isBreakdown) counts.harmonicBreakdownSteps += 1;
    },
    playSynthLead: (f, _dur, _g, d) => {
      checkFreq(f);
      checkDelay(d);
      counts.lead += 1;
    },
    playFourOnFloorKick: (d) => {
      checkDelay(d);
      counts.kick += 1;
      counts.kickSteps.push(currentStep);
    },
    playGatedSnare: (d) => {
      checkDelay(d);
      counts.snare += 1;
    },
    playSynthHat: (d) => {
      checkDelay(d);
      counts.hat += 1;
    },
  };

  return {
    voices,
    counts,
    setStep: (s: number) => {
      currentStep = s;
    },
    totalCalls: () =>
      counts.pad +
      counts.brass +
      counts.bass +
      counts.arp +
      counts.lead +
      counts.kick +
      counts.snare +
      counts.hat +
      counts.legacyVoice +
      counts.legacyChord +
      counts.legacyPad +
      counts.texture,
  };
}

function createMockModeVoices(includeSynth: boolean) {
  const counts = {
    synthCalls: 0,
    legacyCalls: 0,
    invalidFreqs: 0,
  };
  const checkFreq = (f: number) => {
    if (!Number.isFinite(f) || f <= 0) counts.invalidFreqs += 1;
  };
  const base: AdventureMusicVoices & BossMusicVoices = {
    playVoice: (_t, f) => {
      checkFreq(f);
      counts.legacyCalls += 1;
    },
    playLead: (f) => {
      checkFreq(f);
      counts.legacyCalls += 1;
    },
    playChord: (fs) => {
      fs.forEach(checkFreq);
      counts.legacyCalls += 1;
    },
    playPad: (fs) => {
      fs.forEach(checkFreq);
      counts.legacyCalls += 1;
    },
    playKick: () => {
      counts.legacyCalls += 1;
    },
    playSnare: () => {
      counts.legacyCalls += 1;
    },
    playHat: () => {
      counts.legacyCalls += 1;
    },
    playBrush: () => {
      counts.legacyCalls += 1;
    },
    playVinylCrackle: () => {
      counts.legacyCalls += 1;
    },
  };
  if (includeSynth) {
    base.playSynthPad = (fs) => {
      fs.forEach(checkFreq);
      counts.synthCalls += 1;
    };
    base.playSynthBrass = (fs) => {
      fs.forEach(checkFreq);
      counts.synthCalls += 1;
    };
    base.playSynthBass = (f) => {
      checkFreq(f);
      counts.synthCalls += 1;
    };
    base.playSynthArp = (f) => {
      checkFreq(f);
      counts.synthCalls += 1;
    };
    base.playSynthLead = (f) => {
      checkFreq(f);
      counts.synthCalls += 1;
    };
    base.playFourOnFloorKick = () => {
      counts.synthCalls += 1;
    };
    base.playGatedSnare = () => {
      counts.synthCalls += 1;
    };
    base.playSynthHat = () => {
      counts.synthCalls += 1;
    };
  }
  return { voices: base, counts };
}

describe('VHS Lo-Fi Synthwave Soundtrack Overhaul', () => {
  it('preserves exact track counts (4+3+3+3+3 = 16), IDs, unique display names, and 60-95s loop lengths', () => {
    expect(TABLE1_MUSIC_TRACK_CATALOG).toHaveLength(4);
    expect(TABLE2_AUDIO_TRACKS).toHaveLength(3);
    expect(TABLE3_MUSIC_TRACK_CATALOG).toHaveLength(3);
    expect(TABLE4_MUSIC_TRACK_CATALOG).toHaveLength(3);
    expect(TABLE5_MUSIC_TRACK_CATALOG).toHaveLength(3);

    expect(TABLE1_MUSIC_TRACK_IDS).toEqual(['t1Track1', 't1Track2', 't1Track3', 't1Track4']);
    expect(TABLE2_AUDIO_TRACK_IDS).toEqual(['emberLounge', 'obsidianDrift', 'calderaNight']);
    expect(TABLE3_MUSIC_TRACK_CATALOG.map((t) => t.id)).toEqual([
      'spark-lounge',
      'tesla-drift',
      'table3-night',
    ]);
    expect(TABLE4_MUSIC_TRACK_CATALOG.map((t) => t.id)).toEqual([
      'canopy-lounge',
      'sunlit-breeze',
      'mossy-twilight',
    ]);
    expect(TABLE5_MUSIC_TRACK_CATALOG.map((t) => t.id)).toEqual([
      'forge-lounge',
      'harbor-beacon',
      'chrome-midnight',
    ]);

    // ItemShopStore catalog matches Table 1 blueprint IDs & names
    expect(MUSIC_TRACK_CATALOG.map((t) => ({ id: t.id, name: t.name }))).toEqual(
      TABLE1_MUSIC_TRACK_CATALOG.map((t) => ({ id: t.id, name: t.name })),
    );

    const allNames = [
      ...TABLE1_MUSIC_TRACK_CATALOG.map((t) => t.name),
      ...TABLE2_AUDIO_TRACKS.map((t) => t.name),
      ...TABLE3_MUSIC_TRACK_CATALOG.map((t) => t.name),
      ...TABLE4_MUSIC_TRACK_CATALOG.map((t) => t.name),
      ...TABLE5_MUSIC_TRACK_CATALOG.map((t) => t.name),
    ];
    expect(allNames).toHaveLength(16);
    expect(new Set(allNames).size).toBe(16);
    for (const name of allNames) {
      expect(name.trim().length).toBeGreaterThan(2);
    }

    const allStepMs = [
      ...TABLE1_MUSIC_TRACK_IDS.map(getTable1TrackStepIntervalMs),
      ...TABLE2_AUDIO_TRACK_IDS.map(getTable2TrackStepIntervalMs),
      ...TABLE3_MUSIC_TRACK_CATALOG.map((t) => getTable3TrackStepIntervalMs(t.id)),
      ...TABLE4_MUSIC_TRACK_CATALOG.map((t) => getTable4TrackStepIntervalMs(t.id)),
      ...TABLE5_MUSIC_TRACK_CATALOG.map((t) => getTable5TrackStepIntervalMs(t.id)),
    ];
    for (const ms of allStepMs) {
      const loopSec = (512 * ms) / 1000;
      expect(loopSec).toBeGreaterThanOrEqual(60);
      expect(loopSec).toBeLessThanOrEqual(95);
    }
  });

  it('computes 512-step arrangement boundaries, breakdowns, fills, and sidechain scaling', () => {
    expect(getSynthArrangementState(-1).step512).toBe(511);
    expect(getSynthArrangementState(512).step512).toBe(0);

    const intro = getSynthArrangementState(0);
    expect(intro.section).toBe(0);
    expect(intro.kickEnabled).toBe(false);
    expect(intro.sidechainScale).toBe(1);

    const grooveA = getSynthArrangementState(128); // Bar 8, beat 0
    expect(grooveA.section).toBe(1);
    expect(grooveA.kickEnabled).toBe(true);
    expect(grooveA.isBeat).toBe(true);
    expect(grooveA.sidechainScale).toBeLessThan(1);

    const sectionB = getSynthArrangementState(256); // Bar 16
    expect(sectionB.section).toBe(2);
    expect(sectionB.useSectionB).toBe(true);
    expect(sectionB.cutoffOffsetHz).toBeGreaterThan(0);

    for (let bar = 24; bar <= 27; bar++) {
      const br = getSynthArrangementState(bar * 16);
      expect(br.isBreakdown).toBe(true);
      expect(br.kickEnabled).toBe(false);
    }

    for (const bar of [7, 15, 23, 31]) {
      expect(getSynthArrangementState(bar * 16).isFillBar).toBe(true);
    }
  });

  it('runs all 512 steps of all 16 table tracks cleanly with active voices and 4/4 breakdown behavior', () => {
    const runners: {
      name: string;
      isSlot1FourOnFloor: boolean;
      tick: (s: number, v: LofiVoices) => void;
    }[] = [
      ...TABLE1_MUSIC_TRACK_IDS.map((id) => ({
        name: `T1:${id}`,
        isSlot1FourOnFloor: id === 't1Track1',
        tick: (s: number, v: LofiVoices) => tickTable1AmbientStep(id, s, v),
      })),
      ...TABLE2_AUDIO_TRACK_IDS.map((id) => ({
        name: `T2:${id}`,
        isSlot1FourOnFloor: id === 'emberLounge',
        tick: (s: number, v: LofiVoices) => tickTable2AmbientStep(id, s, v),
      })),
      ...TABLE3_MUSIC_TRACK_CATALOG.map((t) => ({
        name: `T3:${t.id}`,
        isSlot1FourOnFloor: t.id === 'spark-lounge',
        tick: (s: number, v: LofiVoices) => tickTable3AmbientStep(t.id, s, v),
      })),
      ...TABLE4_MUSIC_TRACK_CATALOG.map((t) => ({
        name: `T4:${t.id}`,
        isSlot1FourOnFloor: t.id === 'canopy-lounge',
        tick: (s: number, v: LofiVoices) => tickTable4AmbientStep(t.id, s, v),
      })),
      ...TABLE5_MUSIC_TRACK_CATALOG.map((t) => ({
        name: `T5:${t.id}`,
        isSlot1FourOnFloor: t.id === 'forge-lounge',
        tick: (s: number, v: LofiVoices) => tickTable5AmbientStep(t.id, s, v),
      })),
    ];

    for (const r of runners) {
      const mock = createMockLofiVoices();
      for (let s = 0; s < 512; s++) {
        mock.setStep(s);
        r.tick(s, mock.voices);
      }
      expect(mock.counts.invalidFreqs, r.name).toBe(0);
      expect(mock.counts.negativeDelays, r.name).toBe(0);
      expect(mock.counts.pad + mock.counts.brass, r.name).toBeGreaterThan(0);
      expect(mock.counts.bass, r.name).toBeGreaterThan(0);
      expect(mock.counts.arp, r.name).toBeGreaterThan(0);
      expect(mock.counts.lead, r.name).toBeGreaterThan(0);
      expect(mock.counts.kick, r.name).toBeGreaterThan(0);
      expect(mock.counts.snare, r.name).toBeGreaterThan(0);
      expect(mock.counts.harmonicBreakdownSteps, r.name).toBeGreaterThan(0);

      // Breakdown bars 24..27 (steps 384..447) drop kicks
      const breakdownKicks = mock.counts.kickSteps.filter((s) => s >= 384 && s <= 447);
      expect(breakdownKicks, `${r.name} breakdown kicks`).toHaveLength(0);

      if (r.isSlot1FourOnFloor) {
        // Every quarter-note beat during Groove A (bars 8..15, steps 128..255) has a kick
        const kickSet = new Set(mock.counts.kickSteps);
        for (let s = 128; s < 256; s += 4) {
          expect(kickSet.has(s), `${r.name} beat kick at ${s}`).toBe(true);
        }
      }
    }
  });

  it('plays distinct multi-voice preview snippets for all 16 tracks without errors', () => {
    const previews: (() => void)[] = [];
    for (const id of TABLE1_MUSIC_TRACK_IDS) {
      previews.push(() => {
        const mock = createMockLofiVoices();
        playTable1TrackPreviewSnippet(id, mock.voices);
        expect(mock.totalCalls(), `T1 preview ${id}`).toBeGreaterThanOrEqual(4);
        expect(mock.counts.invalidFreqs).toBe(0);
        expect(mock.counts.negativeDelays).toBe(0);
      });
    }
    for (const id of TABLE2_AUDIO_TRACK_IDS) {
      previews.push(() => {
        const mock = createMockLofiVoices();
        playTable2TrackPreviewSnippet(id, mock.voices);
        expect(mock.totalCalls(), `T2 preview ${id}`).toBeGreaterThanOrEqual(4);
        expect(mock.counts.invalidFreqs).toBe(0);
        expect(mock.counts.negativeDelays).toBe(0);
      });
    }
    for (const t of TABLE3_MUSIC_TRACK_CATALOG) {
      previews.push(() => {
        const mock = createMockLofiVoices();
        playTable3TrackPreviewSnippet(t.id, mock.voices);
        expect(mock.totalCalls(), `T3 preview ${t.id}`).toBeGreaterThanOrEqual(4);
        expect(mock.counts.invalidFreqs).toBe(0);
        expect(mock.counts.negativeDelays).toBe(0);
      });
    }
    for (const t of TABLE4_MUSIC_TRACK_CATALOG) {
      previews.push(() => {
        const mock = createMockLofiVoices();
        playTable4TrackPreviewSnippet(t.id, mock.voices);
        expect(mock.totalCalls(), `T4 preview ${t.id}`).toBeGreaterThanOrEqual(4);
        expect(mock.counts.invalidFreqs).toBe(0);
        expect(mock.counts.negativeDelays).toBe(0);
      });
    }
    for (const t of TABLE5_MUSIC_TRACK_CATALOG) {
      previews.push(() => {
        const mock = createMockLofiVoices();
        playTable5TrackPreviewSnippet(t.id, mock.voices);
        expect(mock.totalCalls(), `T5 preview ${t.id}`).toBeGreaterThanOrEqual(4);
        expect(mock.counts.invalidFreqs).toBe(0);
        expect(mock.counts.negativeDelays).toBe(0);
      });
    }
    expect(previews).toHaveLength(16);
    previews.forEach((fn) => fn());
  });

  it('runs 256-step Adventure & Boss soundtracks with faster urgent/enraged tempos and legacy fallback', () => {
    expect(getAdventureMusicStepIntervalMs(true)).toBeLessThan(getAdventureMusicStepIntervalMs(false));
    expect(getBossMusicStepIntervalMs('main', true)).toBeLessThan(getBossMusicStepIntervalMs('main', false));
    expect(getBossMusicStepIntervalMs('cave', true)).toBeLessThan(getBossMusicStepIntervalMs('cave', false));

    for (const includeSynth of [true, false]) {
      for (const urgent of [false, true]) {
        const mock = createMockModeVoices(includeSynth);
        for (let s = 0; s < 256; s++) {
          tickAdventureMusicStep(s, urgent, mock.voices);
        }
        expect(mock.counts.invalidFreqs).toBe(0);
        expect(includeSynth ? mock.counts.synthCalls : mock.counts.legacyCalls).toBeGreaterThan(200);
      }

      for (const mode of ['main', 'cave'] as const) {
        for (const enraged of [false, true]) {
          const mock = createMockModeVoices(includeSynth);
          for (let s = 0; s < 256; s++) {
            tickBossMusicStep(mode, s, enraged, mock.voices);
          }
          expect(mock.counts.invalidFreqs).toBe(0);
          expect(includeSynth ? mock.counts.synthCalls : mock.counts.legacyCalls).toBeGreaterThan(200);
        }
      }
    }
  });

  it('keeps RetroAudio title medley metadata updated and special SFX routing strictly isolated', () => {
    const audio = new RetroAudio();
    expect(audio.getTitleMedleyNowPlaying().trackName).toBe('SIGNAL HORIZON');
    const audit = audio.auditSpecialSfxRouting();
    expect(audit.passed).toBe(true);
    expect(audit.leaks).toEqual([]);
  });
});
