import type { PlayableMusicTrackId } from '../game/types';
import { getSynthArrangementState, jitterGain, type LofiVoices } from './LofiArrangement';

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
    name: 'REDLINE PROTOCOL',
    stepIntervalMs: 136,
    description: 'Lo-Fi 4/4 outrun action synth & rolling analog bass',
  },
  {
    id: 'obsidianDrift',
    name: 'SHADOW RECON',
    stepIntervalMs: 174,
    description: 'Stealth retro-futuristic drift with deep Reese pads',
  },
  {
    id: 'calderaNight',
    name: 'NEON INFILTRATOR',
    stepIntervalMs: 129,
    description: 'Dark-synth 80s late-night electronica & octave bass',
  },
] as const;

export const TABLE2_AUDIO_TRACK_IDS: readonly Table2AudioTrackId[] = [
  'emberLounge',
  'obsidianDrift',
  'calderaNight',
];

export function getTable2TrackStepIntervalMs(track: Table2AudioTrackId): number {
  if (track === 'obsidianDrift') return 174;
  if (track === 'calderaNight') return 129;
  return 136;
}

export function mapPlayableTrackToTable2Track(track: PlayableMusicTrackId): Table2AudioTrackId {
  if (track === 't1Track3') return 'obsidianDrift';
  if (track === 't1Track4') return 'calderaNight';
  return 'emberLounge';
}

/**
 * Plays 1 step of a 32-bar (512-step, ~66.0–89.1s) Table 2 Outrun / Dark-Synth arrangement.
 */
export function tickTable2AmbientStep(
  track: Table2AudioTrackId,
  step512: number,
  voices: Table2AudioVoices,
): void {
  const arr = getSynthArrangementState(step512, track === 'obsidianDrift' ? 8 : 5);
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
      track === 'obsidianDrift' ? 'telemetry' : track === 'calderaNight' ? 'neonRain' : 'tape',
      isBreakdown ? 1.1 : 0.72,
    );
  }

  if (track === 'obsidianDrift') {
    // SHADOW RECON — 86 BPM Dm Stealth Retro-Futuristic Drift
    const padsA: readonly (readonly number[])[] = [
      [146.83, 220.0, 261.63, 329.63], // Dm9
      [116.54, 174.61, 220.0, 329.63], // Bbmaj7#11
      [98.0, 146.83, 174.61, 233.08],  // Gm7
      [110.0, 164.81, 196.0, 277.18],  // A7
    ];
    const padsB: readonly (readonly number[])[] = [
      [174.61, 220.0, 261.63, 329.63], // Fmaj7
      [130.81, 196.0, 246.94, 329.63], // Cmaj9
      [116.54, 174.61, 220.0, 293.66], // Bbmaj9
      [110.0, 164.81, 196.0, 261.63],  // Am7
    ];
    const pad = (useSectionB ? padsB : padsA)[chordSlot];

    if (isBarStart) {
      if (voices.playSynthPad) {
        voices.playSynthPad(pad, 2.75, (isBreakdown ? 0.027 : 0.022) * sidechainScale, 0, 1020 + cutoffOffsetHz);
      } else {
        voices.playLofiPad?.(pad, 2.7, 0.022, 0, 820 + cutoffOffsetHz);
      }
    }
    if (barStep === 0 || (barStep === 8 && arr.section >= 1)) {
      if (voices.playSynthBass) {
        voices.playSynthBass(pad[0] * 0.5, 1.38, jitterGain(0.052), 0, 440 + cutoffOffsetHz * 0.35, 'reese');
      } else {
        voices.playLofiVoice('sine', pad[0] * 0.5, 1.25, 0.05, 0, 220, false);
      }
    }
    if (arr.arpEnabled && (barStep % 4 === 2 || (useSectionB && barStep % 4 === 0))) {
      const idx = [0, 3, 2, 1][Math.floor(barStep / 4) % 4];
      const n = pad[idx % pad.length] * 2;
      if (voices.playSynthArp) {
        voices.playSynthArp(n, 0.34, jitterGain(0.021), swingDelaySec, 1840 + cutoffOffsetHz, 'glass');
      } else {
        voices.playLofiVoice('triangle', n, 0.34, 0.02, swingDelaySec, 1180, true);
      }
    }
    const leadA: Record<number, number> = {
      4: 440.0, 12: 523.25, 22: 392.0, 28: 329.63,
      36: 466.16, 44: 440.0, 54: 392.0, 60: 329.63,
    };
    const leadB: Record<number, number> = {
      0: 523.25, 10: 659.25, 16: 587.33, 26: 466.16,
      32: 440.0, 42: 523.25, 50: 493.88, 58: 440.0,
    };
    const lf = (useSectionB ? leadB : leadA)[phraseStep];
    if (arr.leadEnabled && lf) {
      if (voices.playSynthLead) {
        voices.playSynthLead(lf, 0.65, jitterGain(0.028), swingDelaySec, 1580 + cutoffOffsetHz, barStep % 8 === 0 ? 'fantasy' : 'fmBell');
      } else {
        voices.playLofiVoice('triangle', lf, 0.65, 0.028, swingDelaySec, 1150, true);
      }
    }
    if (arr.kickEnabled && (barStep === 0 || barStep === 10)) {
      voices.playFourOnFloorKick?.(0, 0.78, 'soft');
      if (!voices.playFourOnFloorKick) voices.playLofiKick(0, 0.72);
    }
    if (arr.snareEnabled && barStep === 8) {
      voices.playGatedSnare?.(swingDelaySec, 0.66, 'rim');
      if (!voices.playGatedSnare) voices.playLofiBrush(swingDelaySec, 0.015);
    }
    return;
  }

  if (track === 'calderaNight') {
    // NEON INFILTRATOR — 116 BPM Cm Dark-Synth 80s Late-Night Electronica
    const chordsA: readonly (readonly number[])[] = [
      [130.81, 155.56, 196.0, 293.66], // Cm9
      [103.83, 155.56, 196.0, 261.63], // Abmaj7
      [116.54, 146.83, 174.61, 261.63], // Bbadd9
      [98.0, 146.83, 185.0, 233.08],   // G7#9-ish warm
    ];
    const chordsB: readonly (readonly number[])[] = [
      [174.61, 207.65, 261.63, 311.13], // Fm7
      [130.81, 155.56, 196.0, 293.66],  // Cm9
      [103.83, 155.56, 207.65, 261.63], // Abmaj9
      [98.0, 146.83, 174.61, 246.94],   // G7sus/alt
    ];
    const rootsA = [65.41, 51.91, 58.27, 49.0];
    const rootsB = [87.31, 65.41, 51.91, 49.0];
    const chord = (useSectionB ? chordsB : chordsA)[chordSlot];
    const root = (useSectionB ? rootsB : rootsA)[chordSlot];

    if (isBarStart) {
      if (voices.playSynthBrass && !isBreakdown) {
        voices.playSynthBrass(chord, 0.7, 0.019 * sidechainScale, 0, 1520 + cutoffOffsetHz);
      } else {
        voices.playSynthPad?.(chord, 2.0, 0.022, 0, 1100 + cutoffOffsetHz);
      }
    } else if (barStep === 10 && arr.section >= 1 && !isBreakdown) {
      voices.playSynthBrass?.(chord, 0.22, 0.014, swingDelaySec, 1620 + cutoffOffsetHz);
    }

    // Pumping 16th octave bass
    if (!isBreakdown || barStep % 2 === 0) {
      const oct = barStep % 2 === 1 ? 2 : 1;
      const g = jitterGain(isBreakdown ? 0.034 : 0.056) * (isBeat ? sidechainScale : 1);
      if (voices.playSynthBass) {
        voices.playSynthBass(root * oct, 0.14, g, swingDelaySec, 700 + cutoffOffsetHz * 0.55, 'octave');
      } else {
        voices.playLofiVoice('triangle', root * oct, 0.14, g, swingDelaySec, 360, false);
      }
    }

    if (arr.arpEnabled && barStep % 2 === 0) {
      const idx = [0, 2, 1, 3, 2, 0, 3, 1][Math.floor(barStep / 2) % 8];
      const n = chord[idx] * 2;
      if (voices.playSynthArp) {
        voices.playSynthArp(n, 0.15, jitterGain(0.019), swingDelaySec, 1920 + cutoffOffsetHz, 'pluck');
      } else {
        voices.playLofiVoice('triangle', n, 0.15, 0.019, swingDelaySec, 1280, true);
      }
    }

    const leadA: Record<number, number> = {
      0: 523.25, 4: 587.33, 8: 622.25, 14: 523.25,
      16: 466.16, 22: 523.25, 26: 622.25,
      32: 698.46, 36: 622.25, 40: 587.33, 44: 523.25,
      48: 466.16, 56: 587.33, 60: 622.25,
    };
    const leadB: Record<number, number> = {
      0: 783.99, 4: 698.46, 8: 622.25, 12: 587.33,
      16: 622.25, 20: 698.46, 24: 783.99, 30: 932.33,
      32: 830.61, 36: 783.99, 40: 698.46, 44: 622.25,
      48: 587.33, 54: 523.25, 60: 493.88,
    };
    const lf = (useSectionB ? leadB : leadA)[phraseStep];
    if (arr.leadEnabled && lf) {
      if (voices.playSynthLead) {
        voices.playSynthLead(lf, 0.36, jitterGain(0.03), swingDelaySec, 1900 + cutoffOffsetHz, useSectionB ? 'brassLead' : 'analog');
      } else {
        voices.playLofiVoice('triangle', lf, 0.36, 0.03, swingDelaySec, 1320, true);
      }
    }

    if (arr.kickEnabled && isBeat) {
      voices.playFourOnFloorKick?.(0, arr.section === 0 ? 0.8 : 1.0, 'punchy');
      if (!voices.playFourOnFloorKick) voices.playLofiKick(0, 1.0);
    }
    if (arr.snareEnabled && (barStep === 4 || barStep === 12)) {
      voices.playGatedSnare?.(0, 0.98, 'gated');
      if (!voices.playGatedSnare) voices.playLofiBrush(0, 0.024);
    } else if (arr.snareEnabled && isFillBar && barStep >= 12) {
      voices.playGatedSnare?.(swingDelaySec, 0.5 + (barStep - 12) * 0.12, 'gated');
    }
    if (arr.hatEnabled) {
      voices.playSynthHat?.(swingDelaySec, jitterGain(isOffBeat ? 0.72 : 0.38), isOffBeat);
    }
    return;
  }

  // emberLounge -> REDLINE PROTOCOL — 110 BPM Am Lo-Fi 4/4 Outrun Action Synth
  const chordsA: readonly (readonly number[])[] = [
    [220.0, 261.63, 329.63, 392.0], // Am9
    [174.61, 220.0, 261.63, 329.63], // Fmaj9
    [146.83, 220.0, 261.63, 329.63], // Dm9
    [164.81, 207.65, 246.94, 329.63], // E7
  ];
  const chordsB: readonly (readonly number[])[] = [
    [130.81, 196.0, 246.94, 293.66], // Cmaj9
    [196.0, 246.94, 293.66, 369.99], // Gmaj7
    [174.61, 220.0, 261.63, 329.63], // Fmaj9
    [164.81, 220.0, 246.94, 329.63], // E7sus4
  ];
  const rootsA = [110.0, 87.31, 73.42, 82.41];
  const rootsB = [65.41, 98.0, 87.31, 82.41];
  const chord = (useSectionB ? chordsB : chordsA)[chordSlot];
  const root = (useSectionB ? rootsB : rootsA)[chordSlot];

  if (isBarStart) {
    if (voices.playSynthPad) {
      voices.playSynthPad(chord, 2.2, (isBreakdown ? 0.025 : 0.02) * sidechainScale, 0, 1260 + cutoffOffsetHz);
    } else {
      voices.playLofiPad?.(chord, 2.1, 0.02, 0, 1020 + cutoffOffsetHz);
    }
    if (!isBreakdown && arr.section >= 1) {
      voices.playSynthBrass?.(chord, 0.44, 0.017 * sidechainScale, 0, 1580 + cutoffOffsetHz);
    }
  }

  if (barStep % 2 === 0) {
    const oct = barStep % 4 === 2 ? 2 : 1;
    const g = jitterGain(isBreakdown ? 0.036 : 0.056) * (isBeat ? sidechainScale : 1);
    if (voices.playSynthBass) {
      voices.playSynthBass(root * oct, 0.2, g, swingDelaySec, 620 + cutoffOffsetHz * 0.45, 'analog');
    } else {
      voices.playLofiVoice('sine', root * oct, 0.2, g, swingDelaySec, 320, false);
    }
  }

  if (arr.arpEnabled && (barStep % 2 === 0 || arr.section === 2)) {
    const idx = [0, 1, 2, 3, 2, 1, 3, 2][barStep % 8];
    const n = chord[idx] * 2;
    if (voices.playSynthArp) {
      voices.playSynthArp(n, 0.16, jitterGain(0.02), swingDelaySec, 1740 + cutoffOffsetHz, 'pluck');
    } else {
      voices.playLofiVoice('triangle', n, 0.16, 0.02, swingDelaySec, 1200, true);
    }
  }

  const leadA: Record<number, number> = {
    0: 440.0, 6: 523.25, 10: 587.33, 14: 659.25,
    16: 587.33, 22: 523.25, 26: 440.0,
    32: 523.25, 38: 587.33, 42: 659.25, 46: 783.99,
    48: 659.25, 56: 587.33, 60: 523.25,
  };
  const leadB: Record<number, number> = {
    0: 659.25, 4: 783.99, 8: 880.0, 14: 783.99,
    16: 659.25, 22: 587.33, 26: 659.25,
    32: 783.99, 36: 880.0, 42: 659.25, 46: 587.33,
    48: 523.25, 56: 493.88, 60: 523.25,
  };
  const lf = (useSectionB ? leadB : leadA)[phraseStep];
  if (arr.leadEnabled && lf) {
    if (voices.playSynthLead) {
      voices.playSynthLead(lf, 0.4, jitterGain(0.03), swingDelaySec, 1840 + cutoffOffsetHz, 'analog');
    } else {
      voices.playLofiVoice('triangle', lf, 0.4, 0.03, swingDelaySec, 1300, true);
    }
  }

  if (arr.kickEnabled && isBeat) {
    voices.playFourOnFloorKick?.(0, arr.section === 0 ? 0.8 : 1.0, 'punchy');
    if (!voices.playFourOnFloorKick) voices.playLofiKick(0, 1.0);
  }
  if (arr.snareEnabled && (barStep === 4 || barStep === 12)) {
    voices.playGatedSnare?.(0, 0.94, 'gated');
    if (!voices.playGatedSnare) voices.playLofiBrush(0, 0.022);
  } else if (arr.snareEnabled && isFillBar && (barStep === 14 || barStep === 15)) {
    voices.playGatedSnare?.(swingDelaySec, 0.65, 'gated');
  }
  if (arr.hatEnabled) {
    if (isOffBeat) voices.playSynthHat?.(swingDelaySec, jitterGain(0.72), true);
    else if (barStep % 2 === 1 && arr.section >= 1) voices.playSynthHat?.(swingDelaySec, jitterGain(0.32), false);
  }
}

/** Plays a distinct ~1.2s VHS synthwave preview snippet for any Table 2 track. */
export function playTable2TrackPreviewSnippet(
  track: Table2AudioTrackId,
  voices: Table2AudioVoices,
): void {
  if (track === 'emberLounge') {
    voices.playFourOnFloorKick?.(0, 0.95, 'punchy');
    voices.playFourOnFloorKick?.(0.54, 0.95, 'punchy');
    voices.playGatedSnare?.(0.27, 0.88, 'gated');
    voices.playGatedSnare?.(0.81, 0.9, 'gated');
    voices.playSynthBrass?.([220.0, 261.63, 329.63, 392.0], 0.55, 0.023, 0, 1650);
    voices.playSynthBass?.(110.0, 0.24, 0.056, 0, 640, 'analog');
    voices.playSynthBass?.(87.31, 0.28, 0.056, 0.54, 640, 'analog');
    voices.playSynthArp?.(440.0, 0.16, 0.026, 0.13, 1820, 'pluck');
    voices.playSynthArp?.(523.25, 0.16, 0.026, 0.27, 1820, 'pluck');
    voices.playSynthLead?.(659.25, 0.42, 0.032, 0.54, 1920, 'analog');
    return;
  }
  if (track === 'obsidianDrift') {
    voices.playMoodTexture?.('telemetry', 0.85);
    voices.playFourOnFloorKick?.(0, 0.72, 'soft');
    voices.playSynthPad?.([146.83, 220.0, 261.63, 329.63], 1.2, 0.026, 0, 1080);
    voices.playSynthBass?.(73.42, 1.05, 0.054, 0, 460, 'reese');
    voices.playSynthArp?.(440.0, 0.34, 0.026, 0.2, 1860, 'glass');
    voices.playSynthArp?.(523.25, 0.34, 0.026, 0.48, 1860, 'glass');
    voices.playSynthLead?.(659.25, 0.5, 0.03, 0.66, 1680, 'fantasy');
    return;
  }
  // calderaNight
  voices.playMoodTexture?.('neonRain', 0.75);
  voices.playFourOnFloorKick?.(0, 0.98, 'punchy');
  voices.playFourOnFloorKick?.(0.5, 0.98, 'punchy');
  voices.playGatedSnare?.(0.25, 0.92, 'gated');
  voices.playGatedSnare?.(0.75, 0.94, 'gated');
  voices.playSynthBrass?.([130.81, 155.56, 196.0, 293.66], 0.5, 0.022, 0, 1620);
  [0, 0.125, 0.25, 0.375, 0.5, 0.625].forEach((d, i) => {
    voices.playSynthBass?.(i % 2 === 0 ? 65.41 : 130.81, 0.12, 0.058, d, 720, 'octave');
  });
  voices.playSynthLead?.(622.25, 0.26, 0.032, 0.25, 1980, 'brassLead');
  voices.playSynthLead?.(783.99, 0.4, 0.034, 0.52, 2020, 'brassLead');
}
