import type { PlayableMusicTrackId } from '../game/types';
import { getArrangementState, jitterGain, type LofiVoices } from './LofiArrangement';

export type Table2AudioTrackId = 'emberLounge' | 'obsidianDrift' | 'calderaNight';

export interface Table2AudioTrackMeta {
  readonly id: Table2AudioTrackId;
  readonly name: string;
  readonly stepIntervalMs: number;
  readonly description: string;
}

export type Table2AudioVoices = LofiVoices;

export const TABLE2_AUDIO_TRACKS: readonly Table2AudioTrackMeta[] = [
  {
    id: 'emberLounge',
    name: 'EMBER LOUNGE',
    stepIntervalMs: 240,
    description: 'Warm smoky Rhodes chords & hearth crackle lo-fi groove',
  },
  {
    id: 'obsidianDrift',
    name: 'OBSIDIAN DRIFT',
    stepIntervalMs: 310,
    description: 'Deep volcanic basalt ambient pads & molten glassy bells',
  },
  {
    id: 'calderaNight',
    name: 'CALDERA NIGHT',
    stepIntervalMs: 225,
    description: 'Soulful late-night Table2 minor-9th volcanic groove',
  },
] as const;

export const TABLE2_AUDIO_TRACK_IDS: readonly Table2AudioTrackId[] = [
  'emberLounge',
  'obsidianDrift',
  'calderaNight',
];

export function getTable2TrackStepIntervalMs(track: Table2AudioTrackId): number {
  if (track === 'obsidianDrift') return 310;
  if (track === 'calderaNight') return 225;
  return 240;
}

export function mapPlayableTrackToTable2Track(track: PlayableMusicTrackId): Table2AudioTrackId {
  if (track === 't1Track3') return 'obsidianDrift';
  if (track === 't1Track4') return 'calderaNight';
  return 'emberLounge';
}

/**
 * Plays 1 step of a 32-bar (256-step, ~58–79s) evolving Lo-Fi Volcanic arrangement.
 */
export function tickTable2AmbientStep(
  track: Table2AudioTrackId,
  step256: number,
  voices: Table2AudioVoices,
): void {
  const arr = getArrangementState(step256, 20);
  const { phraseStep, barStep, chordSlot, useSectionB, isBarStart, swingDelaySec, cutoffOffsetHz } = arr;

  // Occasional cozy hearth/vinyl crackle texture
  if (barStep === 3 && Math.random() < 0.35) {
    voices.playMoodTexture?.('hearth', arr.isBreakdown ? 1.15 : 0.8);
  }

  if (track === 'obsidianDrift') {
    const padsA: readonly (readonly number[])[] = [
      [146.83, 220.0, 261.63, 329.63], // Dm9
      [116.54, 174.61, 220.0, 329.63], // Bbmaj7#11
      [98.0, 146.83, 220.0, 233.08],   // Gm9
      [110.0, 164.81, 196.0, 293.66],  // A7sus4
    ];
    const padsB: readonly (readonly number[])[] = [
      [174.61, 220.0, 261.63, 329.63], // Fmaj7
      [130.81, 196.0, 246.94, 329.63], // Cmaj9
      [116.54, 174.61, 220.0, 293.66], // Bbmaj9
      [110.0, 164.81, 220.0, 261.63],  // Am7
    ];
    const bellsA = [
      0, 0, 440.0, 0, 0, 523.25, 0, 0,
      0, 0, 392.0, 0, 329.63, 0, 0, 0,
      0, 0, 466.16, 0, 440.0, 0, 0, 0,
      392.0, 0, 329.63, 0, 0, 0, 0, 0,
    ];
    const bellsB = [
      0, 523.25, 0, 0, 659.25, 0, 587.33, 0,
      0, 0, 523.25, 0, 440.0, 0, 0, 0,
      0, 0, 587.33, 0, 523.25, 0, 440.0, 0,
      0, 392.0, 0, 329.63, 0, 0, 0, 0,
    ];
    if (isBarStart) {
      const pad = (useSectionB ? padsB : padsA)[chordSlot];
      if (voices.playLofiPad) {
        voices.playLofiPad(pad, 2.5, 0.026, 0, 720 + cutoffOffsetHz);
      } else {
        voices.playLofiChord(pad, 2.0, 0.024, 0, 720 + cutoffOffsetHz);
      }
      voices.playLofiVoice('sine', pad[0] * 0.5, 2.1, 0.052, 0, 220, false);
    }
    if (arr.leadEnabled) {
      const bell = (useSectionB ? bellsB : bellsA)[phraseStep];
      if (bell > 0) {
        voices.playLofiVoice('triangle', bell, 0.82, jitterGain(0.026), swingDelaySec, 980 + cutoffOffsetHz, true);
      }
    }
    return;
  }

  if (track === 'calderaNight') {
    const chordsA: readonly (readonly number[])[] = [
      [233.08, 293.66, 311.13, 392.0],  // Cm9
      [207.65, 261.63, 311.13, 392.0],  // Abmaj7
      [174.61, 207.65, 261.63, 311.13], // Fm7
      [196.0, 246.94, 311.13, 349.23],  // G7#5
    ];
    const chordsB: readonly (readonly number[])[] = [
      [155.56, 196.0, 233.08, 293.66],  // Ebmaj7
      [146.83, 174.61, 207.65, 261.63], // Dm7b5
      [130.81, 155.56, 196.0, 233.08],  // Cm7
      [196.0, 261.63, 293.66, 349.23],  // G11
    ];
    const roots = useSectionB ? [155.56, 146.83, 130.81, 98.0] : [130.81, 103.83, 87.31, 98.0];
    const leadA = [
      466.16, 0, 523.25, 0, 587.33, 0, 0, 523.25,
      466.16, 0, 392.0, 0, 0, 0, 415.3, 0,
      466.16, 0, 0, 523.25, 587.33, 0, 523.25, 0,
      466.16, 0, 415.3, 0, 392.0, 0, 0, 0,
    ];
    const leadB = [
      587.33, 0, 0, 523.25, 466.16, 0, 392.0, 0,
      415.3, 0, 466.16, 0, 523.25, 0, 0, 0,
      0, 392.0, 466.16, 0, 587.33, 0, 523.25, 0,
      466.16, 0, 392.0, 0, 0, 0, 349.23, 0,
    ];
    const chord = (useSectionB ? chordsB : chordsA)[chordSlot];
    if (isBarStart) {
      if (arr.isBreakdown && voices.playLofiPad) {
        voices.playLofiPad(chord, 2.0, 0.022, 0, 760 + cutoffOffsetHz);
      } else {
        voices.playLofiChord(chord, 1.25, 0.022, 0, 840 + cutoffOffsetHz);
      }
      voices.playLofiVoice('sine', roots[chordSlot], 0.65, 0.07, 0, 260, false);
    } else if (barStep === 6 && !arr.isBreakdown) {
      voices.playLofiVoice('sine', roots[(chordSlot + 1) % 4], 0.34, 0.05, swingDelaySec, 250, false);
    }
    if (arr.leadEnabled) {
      const note = (useSectionB ? leadB : leadA)[phraseStep];
      if (note > 0) {
        voices.playLofiVoice('triangle', note, 0.4, jitterGain(0.029), swingDelaySec, 1020 + cutoffOffsetHz, true);
      }
    }
    if (arr.kickEnabled && (barStep === 0 || (arr.section >= 1 && (phraseStep === 10 || phraseStep === 26)))) {
      voices.playLofiKick(swingDelaySec, arr.section === 0 ? 0.72 : 1);
    }
    if (arr.brushEnabled) {
      if (barStep === 4) voices.playLofiBrush(swingDelaySec, jitterGain(0.021));
      else if (barStep === 2 || barStep === 6) voices.playLofiBrush(swingDelaySec, jitterGain(0.0095));
    }
    return;
  }

  // EMBER LOUNGE (default): 32-bar cozy fireside volcanic lo-fi
  const chordsA: readonly (readonly number[])[] = [
    [220.0, 261.63, 329.63, 392.0],  // Am7
    [174.61, 220.0, 261.63, 329.63], // Fmaj7
    [196.0, 220.0, 261.63, 329.63],  // Dm9 voicing
    [164.81, 207.65, 246.94, 293.66],// E7
  ];
  const chordsB: readonly (readonly number[])[] = [
    [261.63, 329.63, 392.0, 493.88], // Cmaj7
    [246.94, 293.66, 349.23, 440.0], // Bm7b5
    [220.0, 261.63, 329.63, 392.0],  // Am7
    [164.81, 220.0, 246.94, 329.63], // E7sus4
  ];
  const roots = useSectionB ? [130.81, 123.47, 110.0, 82.41] : [110.0, 87.31, 146.83, 123.47];
  const melodyA = [
    0, 0, 493.88, 0, 523.25, 0, 440.0, 0,
    392.0, 0, 0, 0, 440.0, 0, 329.63, 0,
    0, 0, 440.0, 0, 493.88, 0, 392.0, 0,
    415.3, 0, 392.0, 0, 329.63, 0, 0, 0,
  ];
  const melodyB = [
    523.25, 0, 587.33, 0, 659.25, 0, 523.25, 0,
    493.88, 0, 440.0, 0, 0, 0, 392.0, 0,
    0, 440.0, 523.25, 0, 493.88, 0, 440.0, 0,
    392.0, 0, 415.3, 0, 493.88, 0, 0, 0,
  ];
  const chord = (useSectionB ? chordsB : chordsA)[chordSlot];
  if (isBarStart) {
    if (arr.isBreakdown && voices.playLofiPad) {
      voices.playLofiPad(chord, 2.1, 0.022, 0, 780 + cutoffOffsetHz);
    } else {
      voices.playLofiChord(chord, 1.3, 0.023, 0, 880 + cutoffOffsetHz);
    }
    voices.playLofiVoice('sine', roots[chordSlot], 0.72, 0.068, 0, 270, false);
  } else if (barStep === 6 && !arr.isBreakdown) {
    voices.playLofiVoice('sine', roots[chordSlot] * 1.122, 0.35, 0.048, swingDelaySec, 260, false);
  }
  if (arr.leadEnabled) {
    const note = (useSectionB ? melodyB : melodyA)[phraseStep];
    if (note > 0) {
      voices.playLofiVoice('sine', note, 0.45, jitterGain(0.032), swingDelaySec, 1100 + cutoffOffsetHz, true);
    }
  }
  if (arr.kickEnabled && (barStep === 0 || (arr.section >= 1 && barStep === 6))) {
    voices.playLofiKick(swingDelaySec, arr.section === 0 ? 0.72 : 1);
  }
  if (arr.brushEnabled) {
    if (barStep === 4) voices.playLofiBrush(swingDelaySec, jitterGain(0.02));
    else if (barStep % 2 === 1 && arr.section >= 1) voices.playLofiBrush(swingDelaySec, jitterGain(0.008));
  }
}
