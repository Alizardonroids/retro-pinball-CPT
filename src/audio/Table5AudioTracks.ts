import { getArrangementState, jitterGain, type LofiVoices } from './LofiArrangement';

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
    name: 'FORGE LOUNGE',
    subtitle: 'Warm brushed-steel Rhodes & soft foundry hearth pulse',
    requiredLevel: 0,
    bpm: 75,
    key: 'Am9',
    mood: 'Cool Industrial Lo-Fi',
    stepIntervalMs: 250,
    sectionAChords: ['Am9', 'Fmaj9', 'Dm9', 'E7alt'],
    sectionBChords: ['Cmaj9', 'Bm7b5', 'Am9', 'E13sus4'],
  },
  {
    id: 'harbor-beacon',
    name: 'HARBOR BEACON',
    subtitle: 'Glassy lighthouse chimes & calm sea-mist pads',
    requiredLevel: 1,
    bpm: 72,
    key: 'Ebmaj9',
    mood: 'Table5 Harbor Ambient',
    stepIntervalMs: 264,
    sectionAChords: ['Ebmaj9', 'Cm9', 'Abmaj7#11', 'Bb13'],
    sectionBChords: ['Fm9', 'Gm7', 'Abmaj9', 'Bb6/9'],
  },
  {
    id: 'chrome-midnight',
    name: 'CHROME MIDNIGHT',
    subtitle: 'Deep sub-bass anvil swing & shimmering metallic bells',
    requiredLevel: 2,
    bpm: 80,
    key: 'Dm9',
    mood: 'Midnight Foundry Groove',
    stepIntervalMs: 234,
    sectionAChords: ['Dm9', 'Bbmaj9', 'Gm9', 'A7alt'],
    sectionBChords: ['Fmaj9', 'Em7b5', 'Dm9', 'A13sus4'],
  },
] as const;

export function getTable5TrackStepIntervalMs(track: Table5MusicTrackId): number {
  if (track === 'harbor-beacon') return 264;
  if (track === 'chrome-midnight') return 234;
  return 250;
}

/**
 * Plays 1 step of a 32-bar (256-step, ~60–68s) evolving Lo-Fi arrangement for Table 5.
 */
export function tickTable5AmbientStep(
  track: Table5MusicTrackId,
  step256: number,
  voices: LofiVoices,
): void {
  const arr = getArrangementState(step256, 19);
  const { phraseStep, barStep, chordSlot, useSectionB, isBarStart, swingDelaySec, cutoffOffsetHz } = arr;

  // Distant glassy harbor lighthouse bell harmonic on phrase boundaries
  if ((isBarStart && arr.bar % 8 === 4) || (arr.isBreakdown && barStep === 0 && arr.bar === 25)) {
    voices.playMoodTexture?.('harbor', arr.isBreakdown ? 1.1 : 0.75);
  }

  if (track === 'harbor-beacon') {
    const chordsA: readonly (readonly number[])[] = [
      [155.56, 196.0, 233.08, 293.66, 349.23], // Ebmaj9
      [130.81, 155.56, 196.0, 233.08, 293.66], // Cm9
      [207.65, 261.63, 311.13, 392.0, 440.0],  // Abmaj7#11
      [233.08, 293.66, 349.23, 415.3, 392.0],  // Bb13
    ];
    const chordsB: readonly (readonly number[])[] = [
      [174.61, 207.65, 261.63, 311.13, 392.0], // Fm9
      [196.0, 233.08, 293.66, 349.23],         // Gm7
      [207.65, 261.63, 311.13, 392.0, 466.16], // Abmaj9
      [233.08, 293.66, 349.23, 392.0],         // Bb6/9
    ];
    const chimesA = [
      0, 0, 587.33, 0, 622.25, 0, 0, 0,
      0, 0, 783.99, 0, 698.46, 0, 622.25, 0,
      0, 587.33, 0, 622.25, 0, 466.16, 0, 0,
      523.25, 0, 466.16, 0, 0, 0, 0, 0,
    ];
    const chimesB = [
      0, 698.46, 0, 622.25, 587.33, 0, 0, 0,
      0, 0, 622.25, 0, 698.46, 0, 783.99, 0,
      0, 0, 622.25, 0, 587.33, 0, 466.16, 0,
      587.33, 0, 523.25, 0, 466.16, 0, 0, 0,
    ];
    const chord = (useSectionB ? chordsB : chordsA)[chordSlot];
    if (isBarStart) {
      if (voices.playLofiPad) voices.playLofiPad(chord, 2.3, 0.025, 0, 840 + cutoffOffsetHz);
      else voices.playLofiChord(chord, 2.0, 0.024, 0, 840 + cutoffOffsetHz);
      voices.playLofiVoice('sine', chord[0] * 0.5, 1.8, 0.044, 0, 220, false);
    }
    if (arr.leadEnabled) {
      const note = (useSectionB ? chimesB : chimesA)[phraseStep];
      if (note > 0) {
        voices.playLofiVoice('sine', note, 0.85, jitterGain(0.022), swingDelaySec, 1450 + cutoffOffsetHz, true);
      }
    }
    if (arr.kickEnabled && barStep === 0) voices.playLofiKick(0, 0.8);
    if (arr.brushEnabled && barStep === 4) voices.playLofiBrush(swingDelaySec, jitterGain(0.017));
    return;
  }

  if (track === 'chrome-midnight') {
    const chordsA: readonly (readonly number[])[] = [
      [146.83, 174.61, 220.0, 261.63, 329.63], // Dm9
      [233.08, 293.66, 349.23, 440.0, 523.25], // Bbmaj9
      [196.0, 233.08, 293.66, 349.23, 440.0],  // Gm9
      [220.0, 277.18, 311.13, 392.0],          // A7alt
    ];
    const chordsB: readonly (readonly number[])[] = [
      [174.61, 220.0, 261.63, 329.63, 392.0],  // Fmaj9
      [164.81, 196.0, 233.08, 293.66],         // Em7b5
      [146.83, 174.61, 220.0, 261.63, 329.63], // Dm9
      [220.0, 293.66, 329.63, 392.0],          // A13sus4
    ];
    const bellsA = [
      0, 587.33, 0, 659.25, 0, 523.25, 440.0, 0,
      0, 0, 523.25, 0, 587.33, 0, 440.0, 0,
      0, 466.16, 523.25, 0, 587.33, 0, 523.25, 0,
      440.0, 0, 392.0, 0, 0, 0, 0, 0,
    ];
    const bellsB = [
      698.46, 0, 659.25, 0, 587.33, 0, 523.25, 0,
      0, 587.33, 0, 523.25, 440.0, 0, 0, 0,
      0, 440.0, 523.25, 0, 587.33, 0, 659.25, 0,
      587.33, 0, 523.25, 0, 440.0, 0, 0, 0,
    ];
    const chord = (useSectionB ? chordsB : chordsA)[chordSlot];
    if (isBarStart) {
      if (arr.isBreakdown && voices.playLofiPad) voices.playLofiPad(chord, 2.0, 0.023, 0, 760 + cutoffOffsetHz);
      else voices.playLofiChord(chord, 1.65, 0.024, 0, 840 + cutoffOffsetHz);
      voices.playLofiVoice('sine', chord[0] * 0.5, 1.35, 0.05, 0, 230, false);
    }
    if (arr.leadEnabled) {
      const note = (useSectionB ? bellsB : bellsA)[phraseStep];
      if (note > 0) {
        voices.playLofiVoice('triangle', note, 0.48, jitterGain(0.023), swingDelaySec, 1380 + cutoffOffsetHz, true);
      }
    }
    if (arr.kickEnabled && (barStep === 0 || (arr.section >= 1 && barStep === 5))) {
      voices.playLofiKick(swingDelaySec, arr.section === 0 ? 0.72 : 1);
    }
    if (arr.brushEnabled && barStep === 4) {
      voices.playLofiBrush(swingDelaySec, jitterGain(0.023));
    }
    return;
  }

  // Default: forge-lounge (32-bar Am9 brushed-steel Rhodes)
  const chordsA: readonly (readonly number[])[] = [
    [220.0, 261.63, 329.63, 392.0, 493.88],  // Am9
    [174.61, 220.0, 261.63, 329.63, 392.0],  // Fmaj9
    [146.83, 174.61, 220.0, 261.63, 329.63], // Dm9
    [164.81, 207.65, 233.08, 293.66],        // E7alt
  ];
  const chordsB: readonly (readonly number[])[] = [
    [261.63, 329.63, 392.0, 493.88, 587.33], // Cmaj9
    [246.94, 293.66, 349.23, 440.0],         // Bm7b5
    [220.0, 261.63, 329.63, 392.0, 493.88],  // Am9
    [164.81, 220.0, 246.94, 293.66],         // E13sus4
  ];
  const melodyA = [
    0, 0, 523.25, 0, 493.88, 0, 440.0, 0,
    392.0, 0, 0, 440.0, 392.0, 0, 0, 0,
    0, 440.0, 523.25, 0, 587.33, 0, 493.88, 0,
    440.0, 0, 392.0, 0, 329.63, 0, 0, 0,
  ];
  const melodyB = [
    523.25, 0, 587.33, 0, 659.25, 0, 587.33, 0,
    523.25, 0, 493.88, 0, 0, 0, 440.0, 0,
    0, 493.88, 523.25, 0, 587.33, 0, 493.88, 0,
    440.0, 0, 493.88, 0, 523.25, 0, 0, 0,
  ];
  const chord = (useSectionB ? chordsB : chordsA)[chordSlot];
  if (isBarStart) {
    if (arr.isBreakdown && voices.playLofiPad) voices.playLofiPad(chord, 2.2, 0.023, 0, 780 + cutoffOffsetHz);
    else voices.playLofiChord(chord, 1.7, 0.024, 0, 860 + cutoffOffsetHz);
    voices.playLofiVoice('sine', chord[0] * 0.5, 1.35, 0.048, 0, 240, false);
  }
  if (arr.leadEnabled) {
    const note = (useSectionB ? melodyB : melodyA)[phraseStep];
    if (note > 0) {
      voices.playLofiVoice('triangle', note, 0.5, jitterGain(0.023), swingDelaySec, 1260 + cutoffOffsetHz, true);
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
