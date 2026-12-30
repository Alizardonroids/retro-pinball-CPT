import type { PlayableMusicTrackId } from '../game/types';
import { getSynthArrangementState, jitterGain, type LofiVoices } from './LofiArrangement';

export interface Table1MusicTrackBlueprint {
  readonly id: PlayableMusicTrackId;
  readonly name: string;
  readonly subtitle: string;
  readonly requiredLevel: 0 | 1 | 2 | 3;
  readonly bpm: number;
  readonly key: string;
  readonly mood: string;
  readonly stepIntervalMs: number;
  readonly sectionAChords: readonly [string, string, string, string];
  readonly sectionBChords: readonly [string, string, string, string];
}

export const TABLE1_MUSIC_TRACK_CATALOG: readonly Table1MusicTrackBlueprint[] = [
  {
    id: 't1Track1',
    name: 'SIGNAL HORIZON',
    subtitle: 'Lo-Fi 4/4 telemetry electronica',
    requiredLevel: 0,
    bpm: 108,
    key: 'Dm / F',
    mood: 'Warm VHS Telemetry 4/4',
    stepIntervalMs: 139,
    sectionAChords: ['Dm9', 'BbMaj7', 'Fmaj9', 'Cadd9'],
    sectionBChords: ['Gm9', 'Dm9', 'BbMaj9', 'A7sus4'],
  },
  {
    id: 't1Track2',
    name: 'NEBULA TELEMETRY',
    subtitle: 'Retro-futuristic starry synth drift',
    requiredLevel: 1,
    bpm: 88,
    key: 'C / Am',
    mood: 'Dreamy Starlight Drift',
    stepIntervalMs: 170,
    sectionAChords: ['Cmaj9', 'Am9', 'Fmaj7#11', 'G6/9'],
    sectionBChords: ['Em9', 'Fmaj9', 'Dm9', 'G13sus4'],
  },
  {
    id: 't1Track3',
    name: 'BEACON RUNNER',
    subtitle: '80s cinema synth & octave bass',
    requiredLevel: 2,
    bpm: 114,
    key: 'Em',
    mood: '80s Retro-Futuristic Runner',
    stepIntervalMs: 132,
    sectionAChords: ['Em9', 'Cmaj7', 'Gmaj9', 'Dadd9'],
    sectionBChords: ['Am9', 'Em9', 'Cmaj9', 'B7sus4'],
  },
  {
    id: 't1Track4',
    name: 'PACKET NIGHTS',
    subtitle: 'Lo-Fi house & retro-arcade fusion',
    requiredLevel: 3,
    bpm: 112,
    key: 'Am / F',
    mood: 'VHS Lo-Fi House Fusion',
    stepIntervalMs: 134,
    sectionAChords: ['Am9', 'Fmaj9', 'Cmaj9', 'G6'],
    sectionBChords: ['Dm9', 'Am9', 'Fmaj7', 'E7sus4'],
  },
] as const;

export const TABLE1_MUSIC_TRACK_IDS: readonly PlayableMusicTrackId[] = [
  't1Track1',
  't1Track2',
  't1Track3',
  't1Track4',
];

export function getTable1TrackStepIntervalMs(track: PlayableMusicTrackId): number {
  if (track === 't1Track2') return 170;
  if (track === 't1Track3') return 132;
  if (track === 't1Track4') return 134;
  return 139;
}

function playArpNote(
  voices: LofiVoices,
  chord: readonly number[],
  idx: number,
  octMul: number,
  dur: number,
  gain: number,
  delay: number,
  cutoff: number,
  timbre: 'pluck' | 'bell' | 'glass',
): void {
  const note = chord[idx % chord.length] * octMul;
  if (voices.playSynthArp) {
    voices.playSynthArp(note, dur, gain, delay, cutoff, timbre);
  } else {
    voices.playLofiVoice('triangle', note, dur, gain, delay, cutoff, true);
  }
}

/**
 * Plays 1 step of a 32-bar (512-step, ~67.6–87.0s) Table 1 VHS Lo-Fi Synthwave track.
 */
export function tickTable1AmbientStep(
  track: PlayableMusicTrackId,
  step512: number,
  voices: LofiVoices,
): void {
  const arr = getSynthArrangementState(step512, track === 't1Track2' ? 9 : 6);
  const {
    barStep,
    phraseStep,
    chordSlot,
    useSectionB,
    isBarStart,
    isBeat,
    isOffBeat,
    isBreakdown,
    isFillBar,
    cutoffOffsetHz,
    sidechainScale,
    swingDelaySec,
  } = arr;

  // Ambient VHS/telemetry texture breathing
  if (barStep === 0 && (arr.bar % 4 === 0 || isBreakdown)) {
    const mood = track === 't1Track2' ? 'starlight' : track === 't1Track3' ? 'tape' : 'telemetry';
    voices.playMoodTexture?.(mood, isBreakdown ? 1.15 : 0.72);
  } else if (barStep === 8 && Math.random() < 0.25) {
    voices.playMoodTexture?.('tape', 0.45);
  }

  if (track === 't1Track1') {
    // SIGNAL HORIZON — 108 BPM Dm / F Lo-Fi Four-on-the-Floor Telemetry Electronica
    const chordsA: readonly (readonly number[])[] = [
      [146.83, 220.0, 261.63, 329.63], // Dm9
      [116.54, 174.61, 220.0, 293.66], // Bbmaj7
      [174.61, 220.0, 261.63, 329.63], // Fmaj9
      [130.81, 196.0, 261.63, 293.66], // Cadd9
    ];
    const chordsB: readonly (readonly number[])[] = [
      [196.0, 233.08, 293.66, 349.23], // Gm9
      [146.83, 220.0, 261.63, 329.63], // Dm9
      [116.54, 174.61, 220.0, 261.63], // Bbmaj9
      [110.0, 164.81, 196.0, 293.66],  // A7sus4
    ];
    const rootsA = [73.42, 58.27, 87.31, 65.41];
    const rootsB = [98.0, 73.42, 58.27, 55.0];
    const chord = (useSectionB ? chordsB : chordsA)[chordSlot];
    const root = (useSectionB ? rootsB : rootsA)[chordSlot];

    // Warm analog pad on bar starts + gentle mid-bar re-swell
    if (isBarStart) {
      const padGain = (isBreakdown ? 0.025 : 0.021) * sidechainScale;
      if (voices.playSynthPad) {
        voices.playSynthPad(chord, 2.35, padGain, 0, 1280 + cutoffOffsetHz);
      } else {
        voices.playLofiPad?.(chord, 2.2, padGain, 0, 1080 + cutoffOffsetHz);
      }
    } else if (barStep === 8 && arr.section >= 1 && !isBreakdown) {
      voices.playSynthBrass?.(chord, 0.55, 0.014, 0, 1420 + cutoffOffsetHz);
    }

    // Rolling analog bassline
    if (barStep % 2 === 0 || (arr.section === 2 && barStep % 4 === 3)) {
      const oct = barStep % 4 === 2 ? 2 : 1;
      const bassGain = jitterGain(isBreakdown ? 0.036 : 0.056) * (isBeat ? sidechainScale : 1);
      if (voices.playSynthBass) {
        voices.playSynthBass(root * oct, 0.24, bassGain, swingDelaySec, 560 + cutoffOffsetHz * 0.45, 'analog');
      } else {
        voices.playLofiVoice('sine', root * oct, 0.24, bassGain, swingDelaySec, 340, false);
      }
    }

    // Rolling 16th telemetry pluck arp
    if (arr.arpEnabled && (barStep % 2 === 0 || arr.section >= 1)) {
      const arpOrder = [0, 2, 1, 3, 2, 1, 3, 0];
      const noteIdx = arpOrder[barStep % arpOrder.length];
      const octMul = barStep >= 8 && useSectionB && barStep % 4 === 3 ? 4 : 2;
      playArpNote(
        voices,
        chord,
        noteIdx,
        octMul,
        0.16,
        jitterGain(isBreakdown ? 0.019 : 0.022) * sidechainScale,
        swingDelaySec,
        1620 + cutoffOffsetHz,
        'pluck',
      );
    }

    // Phrased analog lead melody (64-step 4-bar phrase)
    const leadA: Record<number, number> = {
      0: 587.33, 6: 659.25, 10: 523.25, 14: 440.0,
      16: 587.33, 22: 523.25, 26: 466.16,
      32: 523.25, 38: 587.33, 42: 659.25, 46: 783.99,
      48: 659.25, 56: 587.33, 60: 523.25,
    };
    const leadB: Record<number, number> = {
      0: 698.46, 4: 659.25, 8: 587.33, 12: 523.25,
      16: 587.33, 20: 659.25, 24: 698.46, 28: 880.0,
      32: 783.99, 38: 698.46, 42: 587.33,
      48: 659.25, 52: 587.33, 56: 523.25, 62: 440.0,
    };
    const leadFreq = (useSectionB ? leadB : leadA)[phraseStep];
    if (arr.leadEnabled && leadFreq) {
      if (voices.playSynthLead) {
        voices.playSynthLead(leadFreq, 0.44, jitterGain(0.03), swingDelaySec, 1780 + cutoffOffsetHz, 'analog');
      } else {
        voices.playLofiVoice('triangle', leadFreq, 0.44, 0.03, swingDelaySec, 1300, true);
      }
    }

    // Four-on-the-floor kick, gated snare on 2 & 4, off-beat hats
    if (arr.kickEnabled && isBeat) {
      voices.playFourOnFloorKick?.(0, arr.section === 0 ? 0.78 : 1.0, 'punchy');
      if (!voices.playFourOnFloorKick) voices.playLofiKick(0, arr.section === 0 ? 0.78 : 1.0);
    }
    if (arr.snareEnabled && (barStep === 4 || barStep === 12)) {
      voices.playGatedSnare?.(swingDelaySec * 0.5, isBreakdown ? 0.6 : 0.92, 'gated');
      if (!voices.playGatedSnare) voices.playLofiBrush(swingDelaySec, 0.022);
    } else if (arr.snareEnabled && isFillBar && (barStep === 14 || barStep === 15)) {
      voices.playGatedSnare?.(swingDelaySec, barStep === 14 ? 0.55 : 0.78, 'clap');
    }
    if (arr.hatEnabled) {
      if (isOffBeat) {
        voices.playSynthHat?.(swingDelaySec, jitterGain(0.76), true);
      } else if (barStep % 2 === 1 && arr.section >= 1) {
        voices.playSynthHat?.(swingDelaySec, jitterGain(0.36), false);
      }
    }
    return;
  }

  if (track === 't1Track2') {
    // NEBULA TELEMETRY — 88 BPM C / Am Dreamy Retro-Futuristic Starry Synth Drift
    const padsA: readonly (readonly number[])[] = [
      [130.81, 196.0, 246.94, 293.66], // Cmaj9
      [110.0, 164.81, 246.94, 261.63], // Am9
      [174.61, 220.0, 246.94, 329.63], // Fmaj7#11
      [196.0, 246.94, 293.66, 329.63], // G6/9
    ];
    const padsB: readonly (readonly number[])[] = [
      [164.81, 246.94, 293.66, 369.99], // Em9
      [174.61, 220.0, 261.63, 329.63],  // Fmaj9
      [146.83, 220.0, 261.63, 329.63],  // Dm9
      [196.0, 261.63, 293.66, 329.63],  // G13sus4
    ];
    const pad = (useSectionB ? padsB : padsA)[chordSlot];

    if (isBarStart) {
      const gain = (isBreakdown ? 0.027 : 0.023) * sidechainScale;
      if (voices.playSynthPad) {
        voices.playSynthPad(pad, 2.85, gain, 0, 1180 + cutoffOffsetHz);
      } else {
        voices.playLofiPad?.(pad, 2.8, gain, 0, 960 + cutoffOffsetHz);
      }
    }

    // Deep Reese bass sustaining half bars
    if (barStep === 0 || (barStep === 8 && arr.section >= 1)) {
      const bassFreq = pad[0] * (barStep === 8 ? 1.0 : 0.5);
      if (voices.playSynthBass) {
        voices.playSynthBass(bassFreq, 1.35, jitterGain(0.048), 0, 480 + cutoffOffsetHz * 0.35, 'reese');
      } else {
        voices.playLofiVoice('sine', bassFreq, 1.2, 0.048, 0, 240, false);
      }
    }

    // Crystalline glass / bell arp drift
    if (arr.arpEnabled && (barStep % 4 === 0 || barStep % 4 === 2 || (useSectionB && barStep === 15))) {
      const idx = [0, 2, 3, 1, 2, 0, 3, 1][Math.floor(barStep / 2) % 8];
      playArpNote(
        voices,
        pad,
        idx,
        2,
        0.38,
        jitterGain(0.022),
        swingDelaySec,
        1920 + cutoffOffsetHz,
        barStep % 4 === 0 ? 'glass' : 'bell',
      );
    }

    // Floating fantasy lead
    const leadA: Record<number, number> = {
      0: 523.25, 10: 659.25, 16: 587.33, 26: 493.88,
      32: 523.25, 40: 659.25, 44: 783.99, 52: 659.25,
    };
    const leadB: Record<number, number> = {
      0: 783.99, 8: 659.25, 16: 698.46, 24: 659.25,
      32: 587.33, 42: 659.25, 48: 523.25, 56: 493.88,
    };
    const lf = (useSectionB ? leadB : leadA)[phraseStep];
    if (arr.leadEnabled && lf) {
      if (voices.playSynthLead) {
        voices.playSynthLead(lf, 0.72, jitterGain(0.028), swingDelaySec, 1650 + cutoffOffsetHz, 'fantasy');
      } else {
        voices.playLofiVoice('sine', lf, 0.72, 0.028, swingDelaySec, 1280, true);
      }
    }

    // Gentle half-time heartbeat kick & rim
    if (arr.kickEnabled && (barStep === 0 || barStep === 10)) {
      voices.playFourOnFloorKick?.(0, 0.76, 'soft');
      if (!voices.playFourOnFloorKick) voices.playLofiKick(0, 0.72);
    }
    if (arr.snareEnabled && barStep === 8) {
      voices.playGatedSnare?.(swingDelaySec, 0.64, 'rim');
      if (!voices.playGatedSnare) voices.playLofiBrush(swingDelaySec, 0.015);
    }
    if (arr.hatEnabled && (barStep === 4 || barStep === 12)) {
      voices.playSynthHat?.(swingDelaySec, jitterGain(0.38), barStep === 12 && useSectionB);
    }
    return;
  }

  if (track === 't1Track3') {
    // BEACON RUNNER — 114 BPM Em 80s Cinema Synth Soundtrack / Octave Bass
    const chordsA: readonly (readonly number[])[] = [
      [164.81, 196.0, 246.94, 369.99], // Em9
      [130.81, 196.0, 246.94, 329.63], // Cmaj7
      [196.0, 246.94, 293.66, 369.99], // Gmaj9
      [146.83, 220.0, 293.66, 329.63], // Dadd9
    ];
    const chordsB: readonly (readonly number[])[] = [
      [110.0, 164.81, 196.0, 246.94],  // Am9
      [164.81, 196.0, 246.94, 369.99], // Em9
      [130.81, 196.0, 246.94, 329.63], // Cmaj9
      [123.47, 185.0, 220.0, 329.63],  // B7sus4
    ];
    const rootsA = [82.41, 65.41, 98.0, 73.42];
    const rootsB = [55.0, 82.41, 65.41, 61.74];
    const chord = (useSectionB ? chordsB : chordsA)[chordSlot];
    const root = (useSectionB ? rootsB : rootsA)[chordSlot];

    // Driving 16th octave bass
    if (barStep % 2 === 0 || arr.section === 2) {
      const oct = barStep % 2 === 1 ? 2 : barStep % 4 === 2 ? 2 : 1;
      const gain = jitterGain(isBreakdown ? 0.036 : 0.058) * (isBeat ? sidechainScale : 1);
      if (voices.playSynthBass) {
        voices.playSynthBass(root * oct, 0.16, gain, swingDelaySec, 680 + cutoffOffsetHz * 0.55, 'octave');
      } else {
        voices.playLofiVoice('triangle', root * oct, 0.16, gain, swingDelaySec, 380, false);
      }
    }

    // 80s synth brass stabs on bar starts & syncopations
    if (isBarStart) {
      if (voices.playSynthBrass && !isBreakdown) {
        voices.playSynthBrass(chord, 0.65, 0.019 * sidechainScale, 0, 1580 + cutoffOffsetHz);
      } else {
        voices.playSynthPad?.(chord, 2.1, 0.022, 0, 1180 + cutoffOffsetHz);
      }
    } else if ((barStep === 6 || barStep === 14) && arr.section >= 1 && !isBreakdown) {
      voices.playSynthBrass?.(chord, 0.24, 0.014, swingDelaySec, 1680 + cutoffOffsetHz);
    }

    // Shimmering 16th glass arps
    if (arr.arpEnabled && (barStep % 2 === 0 || isBreakdown)) {
      const idx = [0, 1, 2, 3, 2, 1, 3, 2][barStep % 8];
      playArpNote(voices, chord, idx, 2, 0.14, jitterGain(0.018), swingDelaySec, 1980 + cutoffOffsetHz, 'glass');
    }

    // Soaring cinema brassLead melody
    const leadA: Record<number, number> = {
      0: 659.25, 4: 739.99, 8: 783.99, 14: 659.25,
      16: 523.25, 22: 587.33, 24: 659.25, 30: 783.99,
      32: 783.99, 36: 739.99, 40: 659.25, 44: 587.33,
      48: 587.33, 56: 659.25, 60: 739.99,
    };
    const leadB: Record<number, number> = {
      0: 880.0, 4: 783.99, 8: 739.99, 12: 659.25,
      16: 659.25, 20: 783.99, 24: 987.77, 30: 880.0,
      32: 783.99, 36: 659.25, 40: 783.99, 44: 987.77,
      48: 739.99, 54: 659.25, 60: 587.33,
    };
    const lf = (useSectionB ? leadB : leadA)[phraseStep];
    if (arr.leadEnabled && lf) {
      voices.playSynthLead?.(lf, 0.42, jitterGain(0.029), swingDelaySec, 1920 + cutoffOffsetHz, useSectionB ? 'brassLead' : 'analog');
      if (!voices.playSynthLead) voices.playLofiVoice('triangle', lf, 0.42, 0.029, swingDelaySec, 1380, true);
    }

    if (arr.kickEnabled && isBeat) {
      voices.playFourOnFloorKick?.(0, arr.section === 0 ? 0.8 : 1.0, 'punchy');
      if (!voices.playFourOnFloorKick) voices.playLofiKick(0, 1.0);
    }
    if (arr.snareEnabled && (barStep === 4 || barStep === 12)) {
      voices.playGatedSnare?.(0, 0.96, 'gated');
      if (!voices.playGatedSnare) voices.playLofiBrush(0, 0.024);
    } else if (arr.snareEnabled && isFillBar && barStep >= 12) {
      voices.playGatedSnare?.(swingDelaySec, 0.45 + (barStep - 12) * 0.14, 'gated');
    }
    if (arr.hatEnabled) {
      voices.playSynthHat?.(swingDelaySec, jitterGain(isOffBeat ? 0.72 : 0.34), isOffBeat);
    }
    return;
  }

  // t1Track4 — PACKET NIGHTS — 112 BPM Am / F Lo-Fi House & Retro-Arcade Synth Fusion
  const chordsA: readonly (readonly number[])[] = [
    [220.0, 261.63, 329.63, 392.0], // Am9
    [174.61, 220.0, 261.63, 329.63], // Fmaj9
    [130.81, 196.0, 246.94, 293.66], // Cmaj9
    [196.0, 246.94, 293.66, 329.63], // G6
  ];
  const chordsB: readonly (readonly number[])[] = [
    [146.83, 220.0, 261.63, 329.63], // Dm9
    [220.0, 261.63, 329.63, 392.0],  // Am9
    [174.61, 220.0, 261.63, 329.63], // Fmaj7
    [164.81, 207.65, 246.94, 293.66], // E7sus4
  ];
  const rootsA = [110.0, 87.31, 65.41, 98.0];
  const rootsB = [73.42, 110.0, 87.31, 82.41];
  const chord = (useSectionB ? chordsB : chordsA)[chordSlot];
  const root = (useSectionB ? rootsB : rootsA)[chordSlot];

  // Bouncy house chord stabs (syncopated 3-3-2 feel)
  if (!isBreakdown && (barStep === 0 || barStep === 6 || barStep === 12)) {
    if (voices.playSynthBrass) {
      voices.playSynthBrass(chord, barStep === 0 ? 0.36 : 0.24, 0.017 * sidechainScale, swingDelaySec, 1480 + cutoffOffsetHz);
    } else {
      voices.playLofiChord(chord, 0.36, 0.02, swingDelaySec, 1080 + cutoffOffsetHz);
    }
  } else if (isBreakdown && isBarStart) {
    voices.playSynthPad?.(chord, 2.2, 0.023, 0, 1120 + cutoffOffsetHz);
  }

  // Funky syncopated house bass
  if (barStep === 0 || barStep === 3 || barStep === 6 || barStep === 10 || barStep === 14) {
    const oct = barStep === 3 || barStep === 14 ? 2 : 1;
    const g = jitterGain(isBreakdown ? 0.036 : 0.058) * (isBeat ? sidechainScale : 1);
    if (voices.playSynthBass) {
      voices.playSynthBass(root * oct, 0.22, g, swingDelaySec, 620 + cutoffOffsetHz * 0.4, 'analog');
    } else {
      voices.playLofiVoice('sine', root * oct, 0.22, g, swingDelaySec, 340, false);
    }
  }

  // Arcade FM-bell arp sparkles
  if (arr.arpEnabled && (barStep % 2 === 1 || isBreakdown)) {
    const idx = [0, 2, 3, 1][Math.floor(barStep / 2) % 4];
    playArpNote(voices, chord, idx, 2, 0.16, jitterGain(0.019), swingDelaySec, 1860 + cutoffOffsetHz, 'bell');
  }

  // Catchy retro-arcade FM-bell lead
  const hookA: Record<number, number> = {
    2: 523.25, 6: 659.25, 10: 587.33, 14: 523.25,
    18: 440.0, 22: 523.25, 26: 659.25,
    34: 783.99, 38: 659.25, 42: 587.33, 46: 523.25,
    50: 493.88, 54: 587.33, 60: 659.25,
  };
  const hookB: Record<number, number> = {
    0: 587.33, 4: 698.46, 8: 659.25, 12: 523.25,
    16: 659.25, 20: 783.99, 26: 659.25,
    32: 698.46, 36: 880.0, 40: 783.99, 44: 659.25,
    48: 659.25, 52: 587.33, 56: 493.88, 60: 523.25,
  };
  const hf = (useSectionB ? hookB : hookA)[phraseStep];
  if (arr.leadEnabled && hf) {
    voices.playSynthLead?.(hf, 0.32, jitterGain(0.03), swingDelaySec, 1880 + cutoffOffsetHz, 'fmBell');
    if (!voices.playSynthLead) voices.playLofiVoice('triangle', hf, 0.32, 0.03, swingDelaySec, 1400, true);
  }

  // Bouncy 4/4 house kick, clap, crisp off-beat open hat
  if (arr.kickEnabled && isBeat) {
    voices.playFourOnFloorKick?.(0, arr.section === 0 ? 0.8 : 1.0, 'punchy');
    if (!voices.playFourOnFloorKick) voices.playLofiKick(0, 1.0);
  }
  if (arr.snareEnabled && (barStep === 4 || barStep === 12)) {
    voices.playGatedSnare?.(swingDelaySec * 0.4, 0.9, 'clap');
    if (!voices.playGatedSnare) voices.playLofiBrush(swingDelaySec, 0.022);
  } else if (arr.snareEnabled && isFillBar && (barStep === 14 || barStep === 15)) {
    voices.playGatedSnare?.(swingDelaySec, 0.65, 'rim');
  }
  if (arr.hatEnabled && isOffBeat) {
    voices.playSynthHat?.(swingDelaySec, jitterGain(0.84), true);
  } else if (arr.hatEnabled && barStep % 2 === 1 && arr.section >= 1) {
    voices.playSynthHat?.(swingDelaySec, jitterGain(0.32), false);
  }
}

/** Plays a distinct ~1.2s VHS synthwave preview snippet for any Table 1 track. */
export function playTable1TrackPreviewSnippet(
  track: PlayableMusicTrackId,
  voices: LofiVoices,
): void {
  if (track === 't1Track1') {
    voices.playFourOnFloorKick?.(0, 0.95, 'punchy');
    voices.playFourOnFloorKick?.(0.55, 0.92, 'punchy');
    voices.playGatedSnare?.(0.28, 0.78, 'gated');
    voices.playGatedSnare?.(0.84, 0.8, 'gated');
    voices.playSynthPad?.([146.83, 220.0, 261.63, 329.63], 1.15, 0.024, 0, 1450);
    voices.playSynthBass?.(73.42, 0.25, 0.055, 0, 620, 'analog');
    voices.playSynthBass?.(146.83, 0.22, 0.05, 0.28, 620, 'analog');
    voices.playSynthBass?.(58.27, 0.35, 0.055, 0.55, 620, 'analog');
    voices.playSynthArp?.(587.33, 0.18, 0.028, 0.0, 1800, 'pluck');
    voices.playSynthArp?.(523.25, 0.18, 0.026, 0.14, 1800, 'pluck');
    voices.playSynthLead?.(659.25, 0.38, 0.032, 0.55, 1900, 'analog');
    voices.playSynthHat?.(0.14, 0.65, true);
    voices.playSynthHat?.(0.7, 0.65, true);
    return;
  }
  if (track === 't1Track2') {
    voices.playMoodTexture?.('starlight', 0.95);
    voices.playFourOnFloorKick?.(0, 0.72, 'soft');
    voices.playSynthPad?.([130.81, 196.0, 246.94, 293.66], 1.2, 0.026, 0, 1250);
    voices.playSynthBass?.(65.41, 1.05, 0.05, 0, 500, 'reese');
    voices.playSynthArp?.(523.25, 0.35, 0.028, 0.15, 2000, 'glass');
    voices.playSynthArp?.(659.25, 0.35, 0.028, 0.4, 2000, 'bell');
    voices.playSynthLead?.(783.99, 0.55, 0.03, 0.62, 1750, 'fantasy');
    return;
  }
  if (track === 't1Track3') {
    voices.playFourOnFloorKick?.(0, 0.95, 'punchy');
    voices.playFourOnFloorKick?.(0.52, 0.95, 'punchy');
    voices.playGatedSnare?.(0.26, 0.88, 'gated');
    voices.playGatedSnare?.(0.79, 0.9, 'gated');
    voices.playSynthBrass?.([164.81, 196.0, 246.94, 369.99], 0.52, 0.022, 0, 1680);
    [0, 0.13, 0.26, 0.39, 0.52, 0.65].forEach((d, i) => {
      voices.playSynthBass?.(i % 2 === 0 ? 82.41 : 164.81, 0.12, 0.056, d, 720, 'octave');
    });
    voices.playSynthLead?.(659.25, 0.25, 0.032, 0.26, 2000, 'brassLead');
    voices.playSynthLead?.(783.99, 0.4, 0.034, 0.55, 2050, 'brassLead');
    return;
  }
  // t1Track4
  voices.playFourOnFloorKick?.(0, 0.95, 'punchy');
  voices.playFourOnFloorKick?.(0.54, 0.95, 'punchy');
  voices.playGatedSnare?.(0.27, 0.82, 'clap');
  voices.playGatedSnare?.(0.81, 0.84, 'clap');
  voices.playSynthHat?.(0.13, 0.72, true);
  voices.playSynthHat?.(0.67, 0.72, true);
  voices.playSynthBrass?.([220.0, 261.63, 329.63, 392.0], 0.3, 0.022, 0, 1550);
  voices.playSynthBrass?.([174.61, 220.0, 261.63, 329.63], 0.32, 0.022, 0.4, 1550);
  voices.playSynthBass?.(110.0, 0.22, 0.056, 0, 640, 'analog');
  voices.playSynthBass?.(87.31, 0.24, 0.056, 0.54, 640, 'analog');
  voices.playSynthLead?.(523.25, 0.2, 0.032, 0.2, 1950, 'fmBell');
  voices.playSynthLead?.(659.25, 0.25, 0.032, 0.54, 1950, 'fmBell');
  voices.playSynthLead?.(587.33, 0.28, 0.03, 0.82, 1950, 'fmBell');
}
