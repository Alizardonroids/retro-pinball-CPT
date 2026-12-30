import { getSynthArrangementState, jitterGain, type LofiVoices } from './LofiArrangement';

export type Table3MusicTrackId = 'spark-lounge' | 'tesla-drift' | 'table3-night';

export interface Table3MusicTrackBlueprint {
  readonly id: Table3MusicTrackId;
  readonly name: string;
  readonly subtitle: string;
  readonly requiredLevel: 0 | 1 | 2;
  readonly bpm: number;
  readonly key: string;
  readonly mood: string;
  readonly stepIntervalMs: number;
  readonly sectionAChords: readonly [string, string, string, string];
  readonly sectionBChords: readonly [string, string, string, string];
}

export const TABLE3_MUSIC_TRACK_CATALOG: readonly Table3MusicTrackBlueprint[] = [
  {
    id: 'spark-lounge',
    name: 'VOLT CONTAINMENT',
    subtitle: 'Lo-Fi 4/4 French-electronica & sparkling arps',
    requiredLevel: 0,
    bpm: 112,
    key: 'C / Am',
    mood: 'VHS French-Electronica 4/4',
    stepIntervalMs: 134,
    sectionAChords: ['Cmaj9', 'Am9', 'Fmaj7#11', 'G13'],
    sectionBChords: ['Dm9', 'Em7', 'Fmaj9', 'G6/9'],
  },
  {
    id: 'tesla-drift',
    name: 'FORENSIC HORIZON',
    subtitle: 'Rainy fantasy synthwave drift & glass bells',
    requiredLevel: 1,
    bpm: 90,
    key: 'G',
    mood: 'Rainy Fantasy Synthwave',
    stepIntervalMs: 167,
    sectionAChords: ['Gmaj9', 'Dmaj9', 'Em11', 'Cmaj9'],
    sectionBChords: ['Am9', 'Fmaj7', 'Gmaj9', 'D13sus4'],
  },
  {
    id: 'table3-night',
    name: 'MIDNIGHT TRACE',
    subtitle: 'Urgent 80s synth soundtrack & octave bass',
    requiredLevel: 2,
    bpm: 118,
    key: 'Dm',
    mood: 'Retro-Detective 80s Synth',
    stepIntervalMs: 127,
    sectionAChords: ['Dm9', 'A7alt', 'Fmaj9', 'Cmaj9'],
    sectionBChords: ['Gm9', 'Em7b5', 'Dm9', 'A13sus4'],
  },
] as const;

export function getTable3TrackStepIntervalMs(track: Table3MusicTrackId): number {
  if (track === 'tesla-drift') return 167;
  if (track === 'table3-night') return 127;
  return 134;
}

/**
 * Plays 1 step of a 32-bar (512-step, ~65.0–85.5s) Table 3 Incident Response synthwave track.
 */
export function tickTable3AmbientStep(
  track: Table3MusicTrackId,
  step512: number,
  voices: LofiVoices,
): void {
  const arr = getSynthArrangementState(step512, track === 'tesla-drift' ? 9 : 6);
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

  if (barStep === 0 && (arr.bar % 4 === 0 || isBreakdown)) {
    voices.playMoodTexture?.(track === 'table3-night' ? 'telemetry' : 'neonRain', isBreakdown ? 1.1 : 0.72);
  }

  if (track === 'tesla-drift') {
    // FORENSIC HORIZON — 90 BPM G Rainy Fantasy Synthwave Drift
    const padsA: readonly (readonly number[])[] = [
      [196.0, 246.94, 293.66, 369.99], // Gmaj9
      [146.83, 220.0, 277.18, 329.63], // Dmaj9
      [164.81, 196.0, 246.94, 293.66], // Em11
      [130.81, 196.0, 246.94, 293.66], // Cmaj9
    ];
    const padsB: readonly (readonly number[])[] = [
      [110.0, 164.81, 196.0, 246.94],  // Am9
      [174.61, 220.0, 261.63, 329.63], // Fmaj7
      [196.0, 246.94, 293.66, 369.99], // Gmaj9
      [146.83, 196.0, 220.0, 329.63],  // D13sus4
    ];
    const pad = (useSectionB ? padsB : padsA)[chordSlot];

    if (isBarStart) {
      if (voices.playSynthPad) {
        voices.playSynthPad(pad, 2.75, (isBreakdown ? 0.026 : 0.022) * sidechainScale, 0, 1180 + cutoffOffsetHz);
      } else {
        voices.playLofiPad?.(pad, 2.7, 0.022, 0, 960 + cutoffOffsetHz);
      }
    }
    if (barStep === 0 || (barStep === 8 && arr.section >= 1)) {
      voices.playSynthBass?.(pad[0] * 0.5, 1.32, jitterGain(0.048), 0, 460 + cutoffOffsetHz * 0.35, 'reese');
      if (!voices.playSynthBass) voices.playLofiVoice('sine', pad[0] * 0.5, 1.2, 0.048, 0, 240, false);
    }
    if (arr.arpEnabled && (barStep % 4 === 0 || barStep % 4 === 2)) {
      const idx = [0, 2, 1, 3][Math.floor(barStep / 2) % 4];
      const n = pad[idx] * 2;
      if (voices.playSynthArp) {
        voices.playSynthArp(n, 0.36, jitterGain(0.021), swingDelaySec, 1920 + cutoffOffsetHz, 'glass');
      } else {
        voices.playLofiVoice('triangle', n, 0.36, 0.02, swingDelaySec, 1280, true);
      }
    }
    const leadA: Record<number, number> = {
      0: 587.33, 10: 739.99, 16: 659.25, 24: 587.33,
      32: 493.88, 42: 587.33, 48: 523.25, 58: 493.88,
    };
    const leadB: Record<number, number> = {
      0: 659.25, 8: 587.33, 16: 523.25, 24: 659.25,
      32: 739.99, 40: 659.25, 48: 587.33, 56: 493.88,
    };
    const lf = (useSectionB ? leadB : leadA)[phraseStep];
    if (arr.leadEnabled && lf) {
      voices.playSynthLead?.(lf, 0.68, jitterGain(0.028), swingDelaySec, 1680 + cutoffOffsetHz, 'fantasy');
      if (!voices.playSynthLead) voices.playLofiVoice('sine', lf, 0.68, 0.028, swingDelaySec, 1260, true);
    }
    if (arr.kickEnabled && (barStep === 0 || barStep === 10)) {
      voices.playFourOnFloorKick?.(0, 0.74, 'soft');
      if (!voices.playFourOnFloorKick) voices.playLofiKick(0, 0.7);
    }
    if (arr.snareEnabled && barStep === 8) {
      voices.playGatedSnare?.(swingDelaySec, 0.62, 'rim');
      if (!voices.playGatedSnare) voices.playLofiBrush(swingDelaySec, 0.015);
    }
    return;
  }

  if (track === 'table3-night') {
    // MIDNIGHT TRACE — 118 BPM Dm Urgent 80s Synth Soundtrack
    const chordsA: readonly (readonly number[])[] = [
      [146.83, 220.0, 261.63, 329.63], // Dm9
      [110.0, 164.81, 196.0, 277.18],  // A7
      [174.61, 220.0, 261.63, 329.63], // Fmaj9
      [130.81, 196.0, 246.94, 293.66], // Cmaj9
    ];
    const chordsB: readonly (readonly number[])[] = [
      [196.0, 233.08, 293.66, 349.23], // Gm9
      [164.81, 196.0, 233.08, 293.66], // Em7b5
      [146.83, 220.0, 261.63, 329.63], // Dm9
      [110.0, 164.81, 196.0, 293.66],  // A13sus4
    ];
    const rootsA = [73.42, 55.0, 87.31, 65.41];
    const rootsB = [98.0, 82.41, 73.42, 55.0];
    const chord = (useSectionB ? chordsB : chordsA)[chordSlot];
    const root = (useSectionB ? rootsB : rootsA)[chordSlot];

    if (isBarStart) {
      if (voices.playSynthBrass && !isBreakdown) {
        voices.playSynthBrass(chord, 0.56, 0.02 * sidechainScale, 0, 1620 + cutoffOffsetHz);
      } else {
        voices.playSynthPad?.(chord, 1.95, 0.022, 0, 1140 + cutoffOffsetHz);
      }
    } else if (barStep === 6 && arr.section >= 1 && !isBreakdown) {
      voices.playSynthBrass?.(chord, 0.22, 0.015, swingDelaySec, 1700 + cutoffOffsetHz);
    }

    if (!isBreakdown || barStep % 2 === 0) {
      const oct = barStep % 2 === 1 ? 2 : 1;
      const g = jitterGain(isBreakdown ? 0.036 : 0.058) * (isBeat ? sidechainScale : 1);
      voices.playSynthBass?.(root * oct, 0.14, g, swingDelaySec, 720 + cutoffOffsetHz * 0.55, 'octave');
      if (!voices.playSynthBass) voices.playLofiVoice('triangle', root * oct, 0.14, g, swingDelaySec, 360, false);
    }

    if (arr.arpEnabled && barStep % 2 === 0) {
      const idx = [0, 3, 2, 1, 0, 2, 3, 1][Math.floor(barStep / 2) % 8];
      const n = chord[idx] * 2;
      voices.playSynthArp?.(n, 0.14, jitterGain(0.018), swingDelaySec, 1980 + cutoffOffsetHz, 'pluck');
      if (!voices.playSynthArp) voices.playLofiVoice('triangle', n, 0.14, 0.018, swingDelaySec, 1300, true);
    }

    const leadA: Record<number, number> = {
      0: 587.33, 4: 698.46, 8: 659.25, 12: 587.33,
      16: 554.37, 22: 659.25, 26: 587.33,
      32: 698.46, 36: 880.0, 40: 783.99, 44: 698.46,
      48: 659.25, 56: 587.33, 60: 523.25,
    };
    const leadB: Record<number, number> = {
      0: 783.99, 4: 698.46, 8: 587.33, 12: 698.46,
      16: 880.0, 22: 783.99, 26: 698.46,
      32: 659.25, 36: 587.33, 40: 698.46, 44: 880.0,
      48: 783.99, 54: 659.25, 60: 554.37,
    };
    const lf = (useSectionB ? leadB : leadA)[phraseStep];
    if (arr.leadEnabled && lf) {
      voices.playSynthLead?.(lf, 0.34, jitterGain(0.03), swingDelaySec, 1950 + cutoffOffsetHz, useSectionB ? 'brassLead' : 'analog');
      if (!voices.playSynthLead) voices.playLofiVoice('triangle', lf, 0.34, 0.03, swingDelaySec, 1350, true);
    }

    if (arr.kickEnabled && isBeat) {
      voices.playFourOnFloorKick?.(0, arr.section === 0 ? 0.8 : 1.0, 'punchy');
      if (!voices.playFourOnFloorKick) voices.playLofiKick(0, 1.0);
    }
    if (arr.snareEnabled && (barStep === 4 || barStep === 12)) {
      voices.playGatedSnare?.(0, 0.96, 'gated');
      if (!voices.playGatedSnare) voices.playLofiBrush(0, 0.024);
    } else if (arr.snareEnabled && isFillBar && barStep >= 12) {
      voices.playGatedSnare?.(swingDelaySec, 0.5 + (barStep - 12) * 0.12, 'gated');
    }
    if (arr.hatEnabled) {
      voices.playSynthHat?.(swingDelaySec, jitterGain(isOffBeat ? 0.74 : 0.36), isOffBeat);
    }
    return;
  }

  // spark-lounge -> VOLT CONTAINMENT — 112 BPM C / Am Lo-Fi 4/4 French-Electronica
  const chordsA: readonly (readonly number[])[] = [
    [130.81, 196.0, 246.94, 293.66], // Cmaj9
    [110.0, 164.81, 246.94, 261.63], // Am9
    [174.61, 220.0, 246.94, 329.63], // Fmaj7#11
    [196.0, 246.94, 329.63, 349.23], // G13
  ];
  const chordsB: readonly (readonly number[])[] = [
    [146.83, 220.0, 261.63, 329.63], // Dm9
    [164.81, 196.0, 246.94, 293.66], // Em7
    [174.61, 220.0, 261.63, 329.63], // Fmaj9
    [196.0, 246.94, 293.66, 329.63], // G6/9
  ];
  const rootsA = [65.41, 55.0, 87.31, 98.0];
  const rootsB = [73.42, 82.41, 87.31, 98.0];
  const chord = (useSectionB ? chordsB : chordsA)[chordSlot];
  const root = (useSectionB ? rootsB : rootsA)[chordSlot];

  // Sidechained French-electro chord pulses
  if (barStep === 0 || (!isBreakdown && barStep === 8)) {
    if (voices.playSynthPad) {
      voices.playSynthPad(chord, barStep === 0 ? 1.15 : 0.95, 0.022 * sidechainScale, 0, 1340 + cutoffOffsetHz);
    } else {
      voices.playLofiChord(chord, 0.9, 0.022, 0, 1080 + cutoffOffsetHz);
    }
  } else if (!isBreakdown && barStep % 4 === 2 && arr.section >= 1) {
    voices.playSynthBrass?.(chord, 0.22, 0.013, swingDelaySec, 1460 + cutoffOffsetHz);
  }

  // Groovy melodic bass
  if (barStep === 0 || barStep === 3 || barStep === 6 || barStep === 8 || barStep === 12 || barStep === 14) {
    const oct = barStep === 3 || barStep === 14 ? 2 : 1;
    const g = jitterGain(isBreakdown ? 0.036 : 0.056) * (isBeat ? sidechainScale : 1);
    voices.playSynthBass?.(root * oct, 0.22, g, swingDelaySec, 640 + cutoffOffsetHz * 0.45, 'analog');
    if (!voices.playSynthBass) voices.playLofiVoice('sine', root * oct, 0.22, g, swingDelaySec, 340, false);
  }

  // Sparkling bell arp
  if (arr.arpEnabled && (barStep % 2 === 1 || useSectionB)) {
    const idx = [0, 2, 3, 1, 2, 3, 0, 1][barStep % 8];
    const n = chord[idx] * 2;
    voices.playSynthArp?.(n, 0.18, jitterGain(0.02), swingDelaySec, 1880 + cutoffOffsetHz, 'bell');
    if (!voices.playSynthArp) voices.playLofiVoice('triangle', n, 0.18, 0.02, swingDelaySec, 1340, true);
  }

  const leadA: Record<number, number> = {
    0: 523.25, 6: 659.25, 10: 783.99, 14: 659.25,
    16: 587.33, 22: 523.25, 26: 493.88,
    32: 523.25, 38: 659.25, 42: 587.33, 46: 493.88,
    48: 587.33, 56: 659.25, 60: 783.99,
  };
  const leadB: Record<number, number> = {
    0: 698.46, 4: 659.25, 8: 587.33, 12: 523.25,
    16: 659.25, 22: 783.99, 26: 659.25,
    32: 880.0, 36: 783.99, 40: 659.25, 44: 587.33,
    48: 587.33, 54: 659.25, 60: 523.25,
  };
  const lf = (useSectionB ? leadB : leadA)[phraseStep];
  if (arr.leadEnabled && lf) {
    voices.playSynthLead?.(lf, 0.38, jitterGain(0.029), swingDelaySec, 1860 + cutoffOffsetHz, 'analog');
    if (!voices.playSynthLead) voices.playLofiVoice('triangle', lf, 0.38, 0.029, swingDelaySec, 1340, true);
  }

  if (arr.kickEnabled && isBeat) {
    voices.playFourOnFloorKick?.(0, arr.section === 0 ? 0.8 : 1.0, 'punchy');
    if (!voices.playFourOnFloorKick) voices.playLofiKick(0, 1.0);
  }
  if (arr.snareEnabled && (barStep === 4 || barStep === 12)) {
    voices.playGatedSnare?.(swingDelaySec * 0.4, 0.9, 'clap');
    if (!voices.playGatedSnare) voices.playLofiBrush(swingDelaySec, 0.022);
  } else if (arr.snareEnabled && isFillBar && (barStep === 14 || barStep === 15)) {
    voices.playGatedSnare?.(swingDelaySec, 0.65, 'clap');
  }
  if (arr.hatEnabled) {
    if (isOffBeat) voices.playSynthHat?.(swingDelaySec, jitterGain(0.76), true);
    else if (barStep % 2 === 1 && arr.section >= 1) voices.playSynthHat?.(swingDelaySec, jitterGain(0.32), false);
  }
}

/** Plays a distinct ~1.2s VHS synthwave preview snippet for any Table 3 track. */
export function playTable3TrackPreviewSnippet(
  track: Table3MusicTrackId,
  voices: LofiVoices,
): void {
  if (track === 'spark-lounge') {
    voices.playMoodTexture?.('neonRain', 0.72);
    voices.playFourOnFloorKick?.(0, 0.95, 'punchy');
    voices.playFourOnFloorKick?.(0.54, 0.95, 'punchy');
    voices.playGatedSnare?.(0.27, 0.84, 'clap');
    voices.playGatedSnare?.(0.81, 0.84, 'clap');
    voices.playSynthPad?.([130.81, 196.0, 246.94, 293.66], 1.15, 0.024, 0, 1480);
    voices.playSynthBass?.(65.41, 0.25, 0.056, 0, 660, 'analog');
    voices.playSynthBass?.(55.0, 0.26, 0.056, 0.54, 660, 'analog');
    voices.playSynthArp?.(523.25, 0.18, 0.026, 0.14, 1920, 'bell');
    voices.playSynthArp?.(659.25, 0.18, 0.026, 0.4, 1920, 'bell');
    voices.playSynthLead?.(783.99, 0.42, 0.032, 0.54, 1950, 'analog');
    return;
  }
  if (track === 'tesla-drift') {
    voices.playMoodTexture?.('neonRain', 0.9);
    voices.playFourOnFloorKick?.(0, 0.72, 'soft');
    voices.playSynthPad?.([196.0, 246.94, 293.66, 369.99], 1.2, 0.026, 0, 1220);
    voices.playSynthBass?.(98.0, 1.05, 0.05, 0, 470, 'reese');
    voices.playSynthArp?.(587.33, 0.36, 0.026, 0.16, 1950, 'glass');
    voices.playSynthArp?.(739.99, 0.36, 0.026, 0.44, 1950, 'glass');
    voices.playSynthLead?.(659.25, 0.55, 0.03, 0.66, 1740, 'fantasy');
    return;
  }
  // table3-night
  voices.playMoodTexture?.('telemetry', 0.75);
  voices.playFourOnFloorKick?.(0, 0.98, 'punchy');
  voices.playFourOnFloorKick?.(0.5, 0.98, 'punchy');
  voices.playGatedSnare?.(0.25, 0.92, 'gated');
  voices.playGatedSnare?.(0.75, 0.92, 'gated');
  voices.playSynthBrass?.([146.83, 220.0, 261.63, 329.63], 0.48, 0.022, 0, 1700);
  [0, 0.125, 0.25, 0.375, 0.5, 0.625].forEach((d, i) => {
    voices.playSynthBass?.(i % 2 === 0 ? 73.42 : 146.83, 0.12, 0.058, d, 740, 'octave');
  });
  voices.playSynthLead?.(698.46, 0.26, 0.032, 0.25, 1980, 'brassLead');
  voices.playSynthLead?.(880.0, 0.42, 0.034, 0.52, 2040, 'brassLead');
}
