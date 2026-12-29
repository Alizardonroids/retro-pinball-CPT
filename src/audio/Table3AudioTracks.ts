import { getArrangementState, jitterGain, type LofiVoices } from './LofiArrangement';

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
    name: 'SPARK LOUNGE',
    subtitle: 'Warm neon Rhodes & rain-window harbor groove',
    requiredLevel: 0,
    bpm: 76,
    key: 'Cmaj9',
    mood: 'Warm Late-Night Harbor Lo-Fi',
    stepIntervalMs: 245,
    sectionAChords: ['Cmaj9', 'Am9', 'Fmaj7#11', 'G13'],
    sectionBChords: ['Dm9', 'Em7', 'Fmaj9', 'G6/9'],
  },
  {
    id: 'tesla-drift',
    name: 'TESLA DRIFT',
    subtitle: 'Dreamy muted electric-piano pads & soft rain static',
    requiredLevel: 1,
    bpm: 72,
    key: 'Gmaj7',
    mood: 'Ambient Substation Drift',
    stepIntervalMs: 295,
    sectionAChords: ['Gmaj9', 'Dmaj9', 'Em11', 'Cmaj9'],
    sectionBChords: ['Am9', 'Fmaj7', 'Gmaj9', 'D13sus4'],
  },
  {
    id: 'table3-night',
    name: 'TABLE 3 NIGHT',
    subtitle: 'Soulful midnight bassline & glowing lighthouse bells',
    requiredLevel: 2,
    bpm: 80,
    key: 'Dm9',
    mood: 'Midnight Power-Plant Chill',
    stepIntervalMs: 230,
    sectionAChords: ['Dm9', 'A7alt', 'Fmaj9', 'Cmaj9'],
    sectionBChords: ['Gm9', 'Em7b5', 'Dm9', 'A13sus4'],
  },
] as const;

export function getTable3TrackStepIntervalMs(track: Table3MusicTrackId): number {
  if (track === 'tesla-drift') return 295;
  if (track === 'table3-night') return 230;
  return 245;
}

/**
 * Plays 1 step of a 32-bar (256-step, ~59–75s) evolving Lo-Fi arrangement for Table 3.
 */
export function tickTable3AmbientStep(
  track: Table3MusicTrackId,
  step256: number,
  voices: LofiVoices,
): void {
  const arr = getArrangementState(step256, 18);
  const { phraseStep, barStep, chordSlot, useSectionB, isBarStart, swingDelaySec, cutoffOffsetHz } = arr;

  // Soft rain-on-window harbor ambience
  if ((barStep === 0 && arr.bar % 2 === 0) || (arr.isBreakdown && barStep === 4)) {
    voices.playMoodTexture?.('rain', arr.isBreakdown ? 1.15 : 0.75);
  }

  if (track === 'tesla-drift') {
    const chordsA: readonly (readonly number[])[] = [
      [196.0, 246.94, 293.66, 369.99, 440.0], // Gmaj9
      [293.66, 369.99, 440.0, 554.37],        // Dmaj9
      [164.81, 246.94, 293.66, 392.0],        // Em11
      [261.63, 329.63, 392.0, 493.88],        // Cmaj9
    ];
    const chordsB: readonly (readonly number[])[] = [
      [220.0, 261.63, 329.63, 392.0, 493.88], // Am9
      [174.61, 220.0, 261.63, 329.63],        // Fmaj7
      [196.0, 246.94, 293.66, 369.99],        // Gmaj9
      [146.83, 220.0, 293.66, 329.63],        // D13sus4
    ];
    const bellsA = [
      0, 0, 587.33, 0, 0, 659.25, 0, 0,
      0, 0, 739.99, 0, 587.33, 0, 0, 0,
      0, 493.88, 0, 587.33, 0, 659.25, 0, 0,
      523.25, 0, 493.88, 0, 440.0, 0, 0, 0,
    ];
    const bellsB = [
      0, 659.25, 0, 0, 587.33, 0, 523.25, 0,
      0, 0, 493.88, 0, 587.33, 0, 0, 0,
      0, 0, 739.99, 0, 659.25, 0, 587.33, 0,
      0, 493.88, 0, 440.0, 0, 0, 0, 0,
    ];
    const chord = (useSectionB ? chordsB : chordsA)[chordSlot];
    if (isBarStart) {
      if (voices.playLofiPad) voices.playLofiPad(chord, 2.4, 0.025, 0, 820 + cutoffOffsetHz);
      else voices.playLofiChord(chord, 2.2, 0.025, 0, 820 + cutoffOffsetHz);
      voices.playLofiVoice('sine', chord[0] * 0.5, 2.0, 0.044, 0, 250, false);
    }
    if (arr.leadEnabled) {
      const note = (useSectionB ? bellsB : bellsA)[phraseStep];
      if (note > 0) {
        voices.playLofiVoice('sine', note, 0.88, jitterGain(0.024), swingDelaySec, 1250 + cutoffOffsetHz, true);
      }
    }
    return;
  }

  if (track === 'table3-night') {
    const chordsA: readonly (readonly number[])[] = [
      [293.66, 349.23, 440.0, 523.25, 659.25], // Dm9
      [220.0, 277.18, 349.23, 392.0],          // A7alt
      [174.61, 220.0, 261.63, 329.63, 392.0],  // Fmaj9
      [261.63, 329.63, 392.0, 493.88],         // Cmaj9
    ];
    const chordsB: readonly (readonly number[])[] = [
      [196.0, 233.08, 293.66, 349.23, 440.0],  // Gm9
      [164.81, 196.0, 233.08, 293.66],         // Em7b5
      [293.66, 349.23, 440.0, 523.25],         // Dm9
      [220.0, 293.66, 329.63, 392.0],          // A13sus4
    ];
    const leadA = [
      0, 587.33, 0, 523.25, 0, 440.0, 523.25, 0,
      0, 0, 493.88, 0, 440.0, 0, 392.0, 0,
      0, 523.25, 587.33, 0, 659.25, 0, 587.33, 0,
      523.25, 0, 440.0, 0, 0, 0, 0, 0,
    ];
    const leadB = [
      698.46, 0, 659.25, 0, 587.33, 0, 466.16, 0,
      0, 523.25, 0, 587.33, 523.25, 0, 440.0, 0,
      0, 440.0, 523.25, 0, 659.25, 0, 587.33, 0,
      523.25, 0, 440.0, 0, 392.0, 0, 0, 0,
    ];
    const chord = (useSectionB ? chordsB : chordsA)[chordSlot];
    if (isBarStart) {
      if (arr.isBreakdown && voices.playLofiPad) voices.playLofiPad(chord, 2.0, 0.023, 0, 820 + cutoffOffsetHz);
      else voices.playLofiChord(chord, 1.45, 0.025, 0, 940 + cutoffOffsetHz);
      voices.playLofiVoice('sine', chord[0] * 0.5, 1.0, 0.052, 0, 240, false);
    }
    if (arr.leadEnabled) {
      const note = (useSectionB ? leadB : leadA)[phraseStep];
      if (note > 0) {
        voices.playLofiVoice('triangle', note, 0.46, jitterGain(0.026), swingDelaySec, 1120 + cutoffOffsetHz, true);
      }
    }
    if (arr.kickEnabled && (barStep === 0 || (arr.section >= 1 && barStep === 5))) {
      voices.playLofiKick(swingDelaySec, arr.section === 0 ? 0.72 : 1);
    }
    if (arr.brushEnabled) {
      if (barStep === 4) voices.playLofiBrush(swingDelaySec, jitterGain(0.024));
      else if (barStep === 2 || barStep === 7) voices.playLofiBrush(swingDelaySec, jitterGain(0.011));
    }
    return;
  }

  // Default: SPARK LOUNGE (32-bar warm neon Rhodes & rain-window harbor groove)
  const chordsA: readonly (readonly number[])[] = [
    [261.63, 329.63, 392.0, 493.88, 587.33], // Cmaj9
    [220.0, 261.63, 329.63, 392.0, 493.88],  // Am9
    [174.61, 220.0, 261.63, 329.63, 369.99], // Fmaj7#11
    [196.0, 246.94, 329.63, 349.23],         // G13
  ];
  const chordsB: readonly (readonly number[])[] = [
    [293.66, 349.23, 440.0, 523.25],         // Dm9
    [164.81, 196.0, 246.94, 293.66],         // Em7
    [174.61, 220.0, 261.63, 329.63, 392.0],  // Fmaj9
    [196.0, 246.94, 329.63, 440.0],          // G6/9
  ];
  const motifA = [
    0, 0, 659.25, 0, 587.33, 0, 523.25, 0,
    493.88, 0, 0, 523.25, 440.0, 0, 0, 0,
    0, 523.25, 587.33, 0, 659.25, 0, 523.25, 0,
    493.88, 0, 440.0, 0, 392.0, 0, 0, 0,
  ];
  const motifB = [
    587.33, 0, 659.25, 0, 783.99, 0, 659.25, 0,
    587.33, 0, 493.88, 0, 0, 0, 523.25, 0,
    0, 587.33, 659.25, 0, 523.25, 0, 440.0, 0,
    493.88, 0, 587.33, 0, 523.25, 0, 0, 0,
  ];
  const chord = (useSectionB ? chordsB : chordsA)[chordSlot];
  if (isBarStart) {
    if (arr.isBreakdown && voices.playLofiPad) voices.playLofiPad(chord, 2.1, 0.023, 0, 840 + cutoffOffsetHz);
    else voices.playLofiChord(chord, 1.55, 0.024, 0, 960 + cutoffOffsetHz);
    voices.playLofiVoice('sine', chord[0] * 0.5, 1.1, 0.048, 0, 250, false);
  }
  if (arr.leadEnabled) {
    const note = (useSectionB ? motifB : motifA)[phraseStep];
    if (note > 0) {
      voices.playLofiVoice('triangle', note, 0.48, jitterGain(0.024), swingDelaySec, 1150 + cutoffOffsetHz, true);
    }
  }
  if (arr.kickEnabled && (barStep === 0 || (arr.section >= 1 && barStep === 5))) {
    voices.playLofiKick(swingDelaySec, arr.section === 0 ? 0.72 : 1);
  }
  if (arr.brushEnabled) {
    if (barStep === 4) voices.playLofiBrush(swingDelaySec, jitterGain(0.022));
    else if (barStep % 2 === 1 && arr.section >= 1) voices.playLofiBrush(swingDelaySec, jitterGain(0.0085));
  }
}
