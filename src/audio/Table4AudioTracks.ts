import { getArrangementState, jitterGain, type LofiVoices } from './LofiArrangement';

export type Table4MusicTrackId = 'canopy-lounge' | 'sunlit-breeze' | 'mossy-twilight';

export interface Table4MusicTrackBlueprint {
  readonly id: Table4MusicTrackId;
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

export const TABLE4_MUSIC_TRACK_CATALOG: readonly Table4MusicTrackBlueprint[] = [
  {
    id: 'canopy-lounge',
    name: 'CANOPY LOUNGE',
    subtitle: 'Sun-dappled acoustic Rhodes & soft greenhouse breeze',
    requiredLevel: 0,
    bpm: 74,
    key: 'Fmaj9',
    mood: 'Warm Botanical Lo-Fi',
    stepIntervalMs: 255,
    sectionAChords: ['Fmaj9', 'Dm9', 'Bbmaj7#11', 'C13'],
    sectionBChords: ['Gm9', 'Am7', 'Bbmaj9', 'C6/9'],
  },
  {
    id: 'sunlit-breeze',
    name: 'SUNLIT BREEZE',
    subtitle: 'Airy kalimba plucks & drifting petal-rain pads',
    requiredLevel: 1,
    bpm: 78,
    key: 'Cmaj9',
    mood: 'Airy Conservatory Drift',
    stepIntervalMs: 238,
    sectionAChords: ['Cmaj9', 'Gmaj7/B', 'Am9', 'Fmaj9'],
    sectionBChords: ['Dm9', 'Em11', 'Fmaj7', 'G13sus4'],
  },
  {
    id: 'mossy-twilight',
    name: 'MOSSY TWILIGHT',
    subtitle: 'Dreamy late-evening forest chords & firefly bells',
    requiredLevel: 2,
    bpm: 70,
    key: 'Em9',
    mood: 'Serene Greenhouse Dusk',
    stepIntervalMs: 285,
    sectionAChords: ['Em9', 'Cmaj9', 'Am9', 'B7alt'],
    sectionBChords: ['Gmaj9', 'F#m7b5', 'Em9', 'Bm11'],
  },
] as const;

export function getTable4TrackStepIntervalMs(track: Table4MusicTrackId): number {
  if (track === 'sunlit-breeze') return 238;
  if (track === 'mossy-twilight') return 285;
  return 255;
}

/**
 * Plays 1 step of a 32-bar (256-step, ~61–73s) evolving Lo-Fi arrangement for Table 4.
 */
export function tickTable4AmbientStep(
  track: Table4MusicTrackId,
  step256: number,
  voices: LofiVoices,
): void {
  const arr = getArrangementState(step256, 17);
  const { phraseStep, barStep, chordSlot, useSectionB, isBarStart, swingDelaySec, cutoffOffsetHz } = arr;

  // Soft conservatory leaf-breeze swell
  if ((isBarStart && arr.bar % 4 === 2) || (arr.isBreakdown && barStep === 4)) {
    voices.playMoodTexture?.('breeze', arr.isBreakdown ? 1.15 : 0.75);
  }

  if (track === 'sunlit-breeze') {
    const chordsA: readonly (readonly number[])[] = [
      [261.63, 329.63, 392.0, 493.88, 587.33], // Cmaj9
      [246.94, 293.66, 369.99, 440.0],         // Gmaj7/B
      [220.0, 261.63, 329.63, 392.0, 493.88],  // Am9
      [174.61, 220.0, 261.63, 329.63, 392.0],  // Fmaj9
    ];
    const chordsB: readonly (readonly number[])[] = [
      [293.66, 349.23, 440.0, 523.25],         // Dm9
      [164.81, 246.94, 293.66, 392.0],         // Em11
      [174.61, 220.0, 261.63, 329.63],         // Fmaj7
      [196.0, 261.63, 293.66, 392.0],          // G13sus4
    ];
    const kalimbaA = [
      0, 523.25, 0, 659.25, 587.33, 0, 523.25, 0,
      0, 587.33, 739.99, 0, 659.25, 0, 0, 0,
      0, 523.25, 0, 659.25, 783.99, 0, 659.25, 0,
      587.33, 0, 523.25, 0, 440.0, 0, 0, 0,
    ];
    const kalimbaB = [
      587.33, 0, 659.25, 0, 523.25, 0, 440.0, 0,
      493.88, 0, 587.33, 0, 659.25, 0, 0, 0,
      0, 523.25, 659.25, 0, 783.99, 0, 659.25, 0,
      587.33, 0, 523.25, 0, 0, 0, 493.88, 0,
    ];
    const chord = (useSectionB ? chordsB : chordsA)[chordSlot];
    if (isBarStart) {
      if (arr.isBreakdown && voices.playLofiPad) voices.playLofiPad(chord, 2.2, 0.023, 0, 820 + cutoffOffsetHz);
      else voices.playLofiChord(chord, 1.75, 0.024, 0, 900 + cutoffOffsetHz);
      voices.playLofiVoice('sine', chord[0] * 0.5, 1.35, 0.044, 0, 250, false);
    }
    if (arr.leadEnabled) {
      const note = (useSectionB ? kalimbaB : kalimbaA)[phraseStep];
      if (note > 0) {
        voices.playLofiVoice('triangle', note, 0.42, jitterGain(0.025), swingDelaySec, 1380 + cutoffOffsetHz, true);
      }
    }
    if (arr.kickEnabled && (barStep === 0 || (arr.section >= 1 && barStep === 5))) {
      voices.playLofiKick(swingDelaySec, arr.section === 0 ? 0.72 : 1);
    }
    if (arr.brushEnabled && barStep === 4) {
      voices.playLofiBrush(swingDelaySec, jitterGain(0.02));
    }
    return;
  }

  if (track === 'mossy-twilight') {
    const chordsA: readonly (readonly number[])[] = [
      [164.81, 196.0, 246.94, 293.66, 369.99], // Em9
      [261.63, 329.63, 392.0, 493.88],         // Cmaj9
      [220.0, 261.63, 329.63, 392.0],          // Am9
      [246.94, 311.13, 392.0, 440.0],          // B7alt
    ];
    const chordsB: readonly (readonly number[])[] = [
      [196.0, 246.94, 293.66, 369.99],         // Gmaj9
      [185.0, 220.0, 261.63, 329.63],          // F#m7b5
      [164.81, 196.0, 246.94, 293.66],         // Em9
      [246.94, 293.66, 369.99, 440.0],         // Bm11
    ];
    const bellsA = [
      0, 0, 659.25, 0, 0, 587.33, 0, 0,
      0, 0, 493.88, 0, 523.25, 0, 0, 0,
      0, 0, 587.33, 0, 523.25, 0, 440.0, 0,
      493.88, 0, 0, 392.0, 0, 0, 0, 0,
    ];
    const bellsB = [
      0, 739.99, 0, 0, 659.25, 0, 587.33, 0,
      0, 0, 523.25, 0, 493.88, 0, 0, 0,
      0, 0, 659.25, 0, 587.33, 0, 493.88, 0,
      0, 440.0, 0, 493.88, 0, 0, 0, 0,
    ];
    const chord = (useSectionB ? chordsB : chordsA)[chordSlot];
    if (isBarStart) {
      if (voices.playLofiPad) voices.playLofiPad(chord, 2.5, 0.026, 0, 760 + cutoffOffsetHz);
      else voices.playLofiChord(chord, 2.2, 0.025, 0, 760 + cutoffOffsetHz);
      voices.playLofiVoice('sine', chord[0] * 0.5, 2.0, 0.044, 0, 230, false);
    }
    if (arr.leadEnabled) {
      const note = (useSectionB ? bellsB : bellsA)[phraseStep];
      if (note > 0) {
        voices.playLofiVoice('sine', note, 0.92, jitterGain(0.023), swingDelaySec, 1200 + cutoffOffsetHz, true);
      }
    }
    return;
  }

  // Default: canopy-lounge (32-bar warm botanical Fmaj9 Rhodes)
  const chordsA: readonly (readonly number[])[] = [
    [174.61, 220.0, 261.63, 329.63, 392.0],  // Fmaj9
    [293.66, 349.23, 440.0, 523.25],         // Dm9
    [233.08, 293.66, 349.23, 440.0, 493.88], // Bbmaj7#11
    [261.63, 329.63, 392.0, 466.16, 440.0],  // C13
  ];
  const chordsB: readonly (readonly number[])[] = [
    [196.0, 233.08, 293.66, 349.23, 440.0],  // Gm9
    [220.0, 261.63, 329.63, 392.0],          // Am7
    [233.08, 293.66, 349.23, 440.0],         // Bbmaj9
    [261.63, 329.63, 392.0, 440.0],          // C6/9
  ];
  const melodyA = [
    0, 0, 523.25, 0, 587.33, 0, 659.25, 0,
    523.25, 0, 0, 440.0, 523.25, 0, 0, 0,
    0, 466.16, 523.25, 0, 587.33, 0, 440.0, 0,
    466.16, 0, 440.0, 0, 392.0, 0, 0, 0,
  ];
  const melodyB = [
    587.33, 0, 659.25, 0, 698.46, 0, 587.33, 0,
    523.25, 0, 440.0, 0, 0, 0, 466.16, 0,
    0, 523.25, 587.33, 0, 659.25, 0, 523.25, 0,
    440.0, 0, 523.25, 0, 587.33, 0, 0, 0,
  ];
  const chord = (useSectionB ? chordsB : chordsA)[chordSlot];
  if (isBarStart) {
    if (arr.isBreakdown && voices.playLofiPad) voices.playLofiPad(chord, 2.2, 0.023, 0, 780 + cutoffOffsetHz);
    else voices.playLofiChord(chord, 1.7, 0.024, 0, 880 + cutoffOffsetHz);
    voices.playLofiVoice('sine', chord[0] * 0.5, 1.3, 0.048, 0, 240, false);
  }
  if (arr.leadEnabled) {
    const note = (useSectionB ? melodyB : melodyA)[phraseStep];
    if (note > 0) {
      voices.playLofiVoice('triangle', note, 0.5, jitterGain(0.024), swingDelaySec, 1280 + cutoffOffsetHz, true);
    }
  }
  if (arr.kickEnabled && (barStep === 0 || (arr.section >= 1 && barStep === 6))) {
    voices.playLofiKick(swingDelaySec, arr.section === 0 ? 0.72 : 1);
  }
  if (arr.brushEnabled) {
    if (barStep === 4) voices.playLofiBrush(swingDelaySec, jitterGain(0.022));
    else if (barStep === 2 || barStep === 7) voices.playLofiBrush(swingDelaySec, jitterGain(0.01));
  }
}
