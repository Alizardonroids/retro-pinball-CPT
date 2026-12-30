import { getSynthArrangementState, jitterGain, type LofiVoices } from './LofiArrangement';

export type Table5MusicTrackId = 'forge-lounge' | 'harbor-beacon' | 'chrome-midnight';

export interface Table5MusicTrackBlueprint {
  readonly id: Table5MusicTrackId;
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

export const TABLE5_MUSIC_TRACK_CATALOG: readonly Table5MusicTrackBlueprint[] = [
  {
    id: 'forge-lounge',
    name: 'CHROME TURBINE',
    subtitle: 'Motorik 4/4 industrial electronica & brass',
    requiredLevel: 0,
    bpm: 106,
    key: 'Am',
    mood: 'Motorik Industrial Electronica',
    stepIntervalMs: 142,
    sectionAChords: ['Am9', 'Fmaj9', 'Dm9', 'E7alt'],
    sectionBChords: ['Cmaj9', 'Bm7b5', 'Am9', 'E13sus4'],
  },
  {
    id: 'harbor-beacon',
    name: 'SCADA DRIFT',
    subtitle: 'Cavernous control-room drift & radar bells',
    requiredLevel: 1,
    bpm: 88,
    key: 'Eb / Cm',
    mood: 'Cavernous Control-Room Drift',
    stepIntervalMs: 170,
    sectionAChords: ['Ebmaj9', 'Cm9', 'Abmaj7#11', 'Bb13'],
    sectionBChords: ['Fm9', 'Gm7', 'Abmaj9', 'Bb6/9'],
  },
  {
    id: 'chrome-midnight',
    name: 'GRID OVERDRIVE',
    subtitle: '80s sci-fi industrial synthwave & octave bass',
    requiredLevel: 2,
    bpm: 115,
    key: 'Dm',
    mood: '80s Sci-Fi Industrial Synth',
    stepIntervalMs: 130,
    sectionAChords: ['Dm9', 'Bbmaj9', 'Gm9', 'A7alt'],
    sectionBChords: ['Fmaj9', 'Em7b5', 'Dm9', 'A13sus4'],
  },
] as const;

export function getTable5TrackStepIntervalMs(track: Table5MusicTrackId): number {
  if (track === 'harbor-beacon') return 170;
  if (track === 'chrome-midnight') return 130;
  return 142;
}

/**
 * Plays 1 step of a 32-bar (512-step, ~66.6–87.0s) Table 5 OT/ICS Industrial Synthwave track.
 */
export function tickTable5AmbientStep(
  track: Table5MusicTrackId,
  step512: number,
  voices: LofiVoices,
): void {
  const arr = getSynthArrangementState(step512, track === 'harbor-beacon' ? 8 : 5);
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
    voices.playMoodTexture?.(
      track === 'harbor-beacon' && arr.bar % 8 === 4 ? 'telemetry' : 'turbine',
      isBreakdown ? 1.15 : 0.78,
    );
  }

  if (track === 'harbor-beacon') {
    // SCADA DRIFT — 88 BPM Eb / Cm Cavernous Control-Room Drift
    const padsA: readonly (readonly number[])[] = [
      [155.56, 233.08, 293.66, 349.23], // Ebmaj9
      [130.81, 155.56, 196.0, 293.66],  // Cm9
      [103.83, 155.56, 196.0, 293.66],  // Abmaj7#11
      [116.54, 174.61, 207.65, 293.66], // Bb13
    ];
    const padsB: readonly (readonly number[])[] = [
      [174.61, 207.65, 261.63, 311.13], // Fm9
      [196.0, 233.08, 293.66, 349.23],  // Gm7
      [103.83, 155.56, 196.0, 261.63],  // Abmaj9
      [116.54, 174.61, 207.65, 261.63], // Bb6/9
    ];
    const pad = (useSectionB ? padsB : padsA)[chordSlot];

    if (isBarStart) {
      voices.playSynthPad?.(pad, 2.85, (isBreakdown ? 0.027 : 0.022) * sidechainScale, 0, 1080 + cutoffOffsetHz);
      if (!voices.playSynthPad) voices.playLofiPad?.(pad, 2.75, 0.022, 0, 860 + cutoffOffsetHz);
    }
    if (barStep === 0 || (barStep === 8 && arr.section >= 1)) {
      voices.playSynthBass?.(pad[0] * 0.5, 1.38, jitterGain(0.052), 0, 440 + cutoffOffsetHz * 0.35, 'reese');
      if (!voices.playSynthBass) voices.playLofiVoice('sine', pad[0] * 0.5, 1.25, 0.05, 0, 220, false);
    }
    if (arr.arpEnabled && (barStep % 4 === 0 || barStep % 8 === 6)) {
      const idx = [0, 3, 2, 1][Math.floor(barStep / 2) % 4];
      const n = pad[idx] * 2;
      voices.playSynthArp?.(n, 0.38, jitterGain(0.022), swingDelaySec, 1900 + cutoffOffsetHz, 'glass');
      if (!voices.playSynthArp) voices.playLofiVoice('triangle', n, 0.38, 0.022, swingDelaySec, 1220, true);
    }
    const leadA: Record<number, number> = {
      0: 622.25, 10: 587.33, 18: 466.16, 26: 523.25,
      32: 587.33, 42: 622.25, 50: 466.16, 58: 392.0,
    };
    const leadB: Record<number, number> = {
      0: 698.46, 10: 622.25, 16: 587.33, 26: 523.25,
      32: 622.25, 42: 698.46, 50: 587.33, 58: 466.16,
    };
    const lf = (useSectionB ? leadB : leadA)[phraseStep];
    if (arr.leadEnabled && lf) {
      voices.playSynthLead?.(lf, 0.65, jitterGain(0.028), swingDelaySec, 1700 + cutoffOffsetHz, 'fmBell');
      if (!voices.playSynthLead) voices.playLofiVoice('sine', lf, 0.65, 0.028, swingDelaySec, 1260, true);
    }
    if (arr.kickEnabled && (barStep === 0 || barStep === 10)) {
      voices.playFourOnFloorKick?.(0, 0.8, 'deep');
      if (!voices.playFourOnFloorKick) voices.playLofiKick(0, 0.78);
    }
    if (arr.snareEnabled && barStep === 8) {
      voices.playGatedSnare?.(swingDelaySec, 0.64, 'rim');
      if (!voices.playGatedSnare) voices.playLofiBrush(swingDelaySec, 0.015);
    }
    return;
  }

  if (track === 'chrome-midnight') {
    // GRID OVERDRIVE — 115 BPM Dm 80s Sci-Fi Industrial Synthwave
    const chordsA: readonly (readonly number[])[] = [
      [146.83, 220.0, 261.63, 329.63], // Dm9
      [116.54, 174.61, 220.0, 293.66], // Bbmaj9
      [196.0, 233.08, 293.66, 349.23], // Gm9
      [110.0, 164.81, 196.0, 277.18],  // A7
    ];
    const chordsB: readonly (readonly number[])[] = [
      [174.61, 220.0, 261.63, 329.63], // Fmaj9
      [164.81, 196.0, 233.08, 293.66], // Em7b5
      [146.83, 220.0, 261.63, 329.63], // Dm9
      [110.0, 164.81, 196.0, 293.66],  // A13sus4
    ];
    const rootsA = [73.42, 58.27, 98.0, 55.0];
    const rootsB = [87.31, 82.41, 73.42, 55.0];
    const chord = (useSectionB ? chordsB : chordsA)[chordSlot];
    const root = (useSectionB ? rootsB : rootsA)[chordSlot];

    if (isBarStart) {
      if (voices.playSynthBrass && !isBreakdown) {
        voices.playSynthBrass(chord, 0.62, 0.021 * sidechainScale, 0, 1580 + cutoffOffsetHz);
      } else {
        voices.playSynthPad?.(chord, 2.0, 0.023, 0, 1120 + cutoffOffsetHz);
      }
    } else if ((barStep === 6 || barStep === 12) && arr.section >= 1 && !isBreakdown) {
      voices.playSynthBrass?.(chord, 0.22, 0.015, swingDelaySec, 1660 + cutoffOffsetHz);
    }

    if (!isBreakdown || barStep % 2 === 0) {
      const oct = barStep % 2 === 1 ? 2 : 1;
      const g = jitterGain(isBreakdown ? 0.036 : 0.06) * (isBeat ? sidechainScale : 1);
      voices.playSynthBass?.(root * oct, 0.14, g, swingDelaySec, 720 + cutoffOffsetHz * 0.55, 'octave');
      if (!voices.playSynthBass) voices.playLofiVoice('triangle', root * oct, 0.14, g, swingDelaySec, 360, false);
    }

    if (arr.arpEnabled && barStep % 2 === 0) {
      const idx = [0, 2, 3, 1, 0, 3, 2, 1][Math.floor(barStep / 2) % 8];
      const n = chord[idx] * 2;
      voices.playSynthArp?.(n, 0.15, jitterGain(0.019), swingDelaySec, 1960 + cutoffOffsetHz, 'glass');
      if (!voices.playSynthArp) voices.playLofiVoice('triangle', n, 0.15, 0.019, swingDelaySec, 1300, true);
    }

    const leadA: Record<number, number> = {
      0: 587.33, 4: 587.33, 8: 698.46, 12: 659.25,
      16: 466.16, 22: 523.25, 26: 587.33,
      32: 783.99, 36: 698.46, 40: 587.33, 44: 523.25,
      48: 554.37, 56: 659.25, 60: 587.33,
    };
    const leadB: Record<number, number> = {
      0: 880.0, 4: 783.99, 8: 698.46, 12: 659.25,
      16: 698.46, 22: 880.0, 26: 783.99,
      32: 659.25, 36: 587.33, 40: 698.46, 44: 880.0,
      48: 783.99, 54: 659.25, 60: 554.37,
    };
    const lf = (useSectionB ? leadB : leadA)[phraseStep];
    if (arr.leadEnabled && lf) {
      voices.playSynthLead?.(lf, 0.36, jitterGain(0.031), swingDelaySec, 1960 + cutoffOffsetHz, useSectionB ? 'brassLead' : 'analog');
      if (!voices.playSynthLead) voices.playLofiVoice('triangle', lf, 0.36, 0.031, swingDelaySec, 1360, true);
    }

    if (arr.kickEnabled && isBeat) {
      voices.playFourOnFloorKick?.(0, arr.section === 0 ? 0.82 : 1.0, 'deep');
      if (!voices.playFourOnFloorKick) voices.playLofiKick(0, 1.0);
    }
    if (arr.snareEnabled && (barStep === 4 || barStep === 12)) {
      voices.playGatedSnare?.(0, 1.0, 'gated');
      if (!voices.playGatedSnare) voices.playLofiBrush(0, 0.025);
    } else if (arr.snareEnabled && isFillBar && barStep >= 12) {
      voices.playGatedSnare?.(swingDelaySec, 0.52 + (barStep - 12) * 0.12, 'gated');
    }
    if (arr.hatEnabled) {
      voices.playSynthHat?.(swingDelaySec, jitterGain(isOffBeat ? 0.74 : 0.4), isOffBeat);
    }
    return;
  }

  // forge-lounge -> CHROME TURBINE — 106 BPM Am Motorik 4/4 Industrial Electronica
  const chordsA: readonly (readonly number[])[] = [
    [220.0, 261.63, 329.63, 392.0], // Am9
    [174.61, 220.0, 261.63, 329.63], // Fmaj9
    [146.83, 220.0, 261.63, 329.63], // Dm9
    [164.81, 207.65, 246.94, 329.63], // E7
  ];
  const chordsB: readonly (readonly number[])[] = [
    [130.81, 196.0, 246.94, 293.66], // Cmaj9
    [123.47, 174.61, 220.0, 293.66], // Bm7b5
    [220.0, 261.63, 329.63, 392.0],  // Am9
    [164.81, 220.0, 246.94, 329.63], // E13sus4
  ];
  const rootsA = [110.0, 87.31, 73.42, 82.41];
  const rootsB = [65.41, 61.74, 55.0, 82.41];
  const chord = (useSectionB ? chordsB : chordsA)[chordSlot];
  const root = (useSectionB ? rootsB : rootsA)[chordSlot];

  if (isBarStart) {
    if (voices.playSynthBrass && !isBreakdown) {
      voices.playSynthBrass(chord, 0.72, 0.018 * sidechainScale, 0, 1420 + cutoffOffsetHz);
    } else {
      voices.playSynthPad?.(chord, 2.3, 0.022, 0, 1080 + cutoffOffsetHz);
    }
  }

  // Hypnotic motorik analog bass sequence
  if (barStep % 2 === 0 || (arr.section === 2 && barStep === 15)) {
    const oct = barStep % 8 === 6 ? 2 : 1;
    const g = jitterGain(isBreakdown ? 0.036 : 0.056) * (isBeat ? sidechainScale : 1);
    voices.playSynthBass?.(root * oct, 0.2, g, swingDelaySec, 560 + cutoffOffsetHz * 0.4, 'analog');
    if (!voices.playSynthBass) voices.playLofiVoice('sine', root * oct, 0.2, g, swingDelaySec, 300, false);
  }

  // Metallic brushed-chrome glass arps
  if (arr.arpEnabled && (barStep % 2 === 1 || isBreakdown)) {
    const idx = [0, 2, 1, 3][Math.floor(barStep / 2) % 4];
    const n = chord[idx] * 2;
    voices.playSynthArp?.(n, 0.16, jitterGain(0.019), swingDelaySec, 1860 + cutoffOffsetHz, 'glass');
    if (!voices.playSynthArp) voices.playLofiVoice('triangle', n, 0.16, 0.019, swingDelaySec, 1260, true);
  }

  const leadA: Record<number, number> = {
    0: 440.0, 6: 523.25, 10: 493.88, 14: 440.0,
    16: 523.25, 22: 587.33, 26: 523.25,
    32: 659.25, 38: 587.33, 42: 523.25, 46: 493.88,
    48: 440.0, 56: 493.88, 60: 523.25,
  };
  const leadB: Record<number, number> = {
    0: 659.25, 4: 587.33, 8: 523.25, 14: 659.25,
    16: 783.99, 22: 659.25, 26: 587.33,
    32: 659.25, 38: 523.25, 42: 493.88, 46: 440.0,
    48: 493.88, 56: 587.33, 60: 659.25,
  };
  const lf = (useSectionB ? leadB : leadA)[phraseStep];
  if (arr.leadEnabled && lf) {
    voices.playSynthLead?.(lf, 0.42, jitterGain(0.029), swingDelaySec, 1780 + cutoffOffsetHz, useSectionB ? 'analog' : 'fmBell');
    if (!voices.playSynthLead) voices.playLofiVoice('triangle', lf, 0.42, 0.029, swingDelaySec, 1260, true);
  }

  if (arr.kickEnabled && isBeat) {
    voices.playFourOnFloorKick?.(0, arr.section === 0 ? 0.8 : 1.0, 'deep');
    if (!voices.playFourOnFloorKick) voices.playLofiKick(0, 1.0);
  }
  if (arr.snareEnabled && (barStep === 4 || barStep === 12)) {
    voices.playGatedSnare?.(0, 0.86, barStep === 4 ? 'clap' : 'rim');
    if (!voices.playGatedSnare) voices.playLofiBrush(0, 0.022);
  } else if (arr.snareEnabled && isFillBar && (barStep === 14 || barStep === 15)) {
    voices.playGatedSnare?.(swingDelaySec, 0.65, 'gated');
  }
  if (arr.hatEnabled) {
    if (isOffBeat) voices.playSynthHat?.(swingDelaySec, jitterGain(0.68), true);
    else if (barStep % 2 === 1 && arr.section >= 1) voices.playSynthHat?.(swingDelaySec, jitterGain(0.32), false);
  }
}

/** Plays a distinct ~1.2s VHS synthwave preview snippet for any Table 5 track. */
export function playTable5TrackPreviewSnippet(
  track: Table5MusicTrackId,
  voices: LofiVoices,
): void {
  if (track === 'forge-lounge') {
    voices.playMoodTexture?.('turbine', 0.85);
    voices.playFourOnFloorKick?.(0, 0.98, 'deep');
    voices.playFourOnFloorKick?.(0.56, 0.98, 'deep');
    voices.playGatedSnare?.(0.28, 0.84, 'clap');
    voices.playGatedSnare?.(0.84, 0.82, 'rim');
    voices.playSynthBrass?.([220.0, 261.63, 329.63, 392.0], 0.56, 0.022, 0, 1480);
    voices.playSynthBass?.(110.0, 0.25, 0.056, 0, 580, 'analog');
    voices.playSynthBass?.(87.31, 0.28, 0.056, 0.56, 580, 'analog');
    voices.playSynthArp?.(440.0, 0.18, 0.024, 0.14, 1880, 'glass');
    voices.playSynthLead?.(659.25, 0.42, 0.032, 0.56, 1820, 'fmBell');
    return;
  }
  if (track === 'harbor-beacon') {
    voices.playMoodTexture?.('turbine', 0.85);
    voices.playMoodTexture?.('telemetry', 0.65);
    voices.playFourOnFloorKick?.(0, 0.78, 'deep');
    voices.playSynthPad?.([155.56, 233.08, 293.66, 349.23], 1.2, 0.026, 0, 1120);
    voices.playSynthBass?.(77.78, 1.05, 0.054, 0, 450, 'reese');
    voices.playSynthArp?.(622.25, 0.36, 0.026, 0.16, 1920, 'glass');
    voices.playSynthLead?.(587.33, 0.54, 0.03, 0.58, 1750, 'fmBell');
    return;
  }
  // chrome-midnight
  voices.playMoodTexture?.('turbine', 0.88);
  voices.playFourOnFloorKick?.(0, 1.0, 'deep');
  voices.playFourOnFloorKick?.(0.5, 1.0, 'deep');
  voices.playGatedSnare?.(0.25, 0.96, 'gated');
  voices.playGatedSnare?.(0.75, 0.98, 'gated');
  voices.playSynthBrass?.([146.83, 220.0, 261.63, 329.63], 0.5, 0.023, 0, 1680);
  [0, 0.125, 0.25, 0.375, 0.5, 0.625].forEach((d, i) => {
    voices.playSynthBass?.(i % 2 === 0 ? 73.42 : 146.83, 0.12, 0.06, d, 740, 'octave');
  });
  voices.playSynthLead?.(587.33, 0.24, 0.032, 0.25, 1980, 'brassLead');
  voices.playSynthLead?.(880.0, 0.4, 0.034, 0.52, 2040, 'brassLead');
}
