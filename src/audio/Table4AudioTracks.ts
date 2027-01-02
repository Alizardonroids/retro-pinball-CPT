import { getSynthArrangementState, jitterGain, type LofiVoices } from './LofiArrangement';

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
    name: 'RANGE PROTOCOL',
    subtitle: 'Tactical cyber-range synthwave & phosphor pads',
    requiredLevel: 0,
    bpm: 104,
    key: 'F / Dm',
    mood: 'Cyber-Range Synthwave 4/4',
    stepIntervalMs: 144,
    sectionAChords: ['Fmaj9', 'Dm9', 'Bbmaj7#11', 'C13'],
    sectionBChords: ['Gm9', 'Am7', 'Bbmaj9', 'C6/9'],
  },
  {
    id: 'sunlit-breeze',
    name: 'PHOSPHOR DRIFT',
    subtitle: 'CRT war-room Lydian drift & glass telemetry',
    requiredLevel: 1,
    bpm: 86,
    key: 'C Lydian',
    mood: 'VHS Lo-Fi Tactical Drift',
    stepIntervalMs: 174,
    sectionAChords: ['Cmaj7#11', 'D/C', 'Em9', 'Gmaj7'],
    sectionBChords: ['Fmaj7#11', 'G6', 'Am9', 'Dadd9'],
  },
  {
    id: 'mossy-twilight',
    name: 'RED CELL LIVE-FIRE',
    subtitle: '80s live-fire emulation groove & brass stabs',
    requiredLevel: 2,
    bpm: 108,
    key: 'Em',
    mood: '80s OpFor Live-Fire Groove',
    stepIntervalMs: 139,
    sectionAChords: ['Em9', 'Cmaj9', 'Am9', 'B7alt'],
    sectionBChords: ['Gmaj9', 'F#m7b5', 'Em9', 'Bm11'],
  },
] as const;

export function getTable4TrackStepIntervalMs(track: Table4MusicTrackId): number {
  if (track === 'sunlit-breeze') return 174;
  if (track === 'mossy-twilight') return 139;
  return 144;
}

/**
 * Plays 1 step of a 32-bar (512-step, ~71.2–89.1s) Table 4 Fantasy Synthwave arrangement.
 */
export function tickTable4AmbientStep(
  track: Table4MusicTrackId,
  step512: number,
  voices: LofiVoices,
): void {
  const arr = getSynthArrangementState(step512, track === 'sunlit-breeze' ? 9 : 7);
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
    voices.playMoodTexture?.(track === 'mossy-twilight' ? 'tape' : 'starlight', isBreakdown ? 1.15 : 0.78);
  }

  if (track === 'sunlit-breeze') {
    // STARLIGHT QUEST — 86 BPM C Lydian Astral Fantasy Drift
    const padsA: readonly (readonly number[])[] = [
      [130.81, 196.0, 246.94, 369.99], // Cmaj7#11 (F#)
      [130.81, 185.0, 220.0, 293.66],  // D/C Lydian shimmer
      [164.81, 196.0, 246.94, 369.99], // Em9
      [196.0, 246.94, 293.66, 369.99], // Gmaj7
    ];
    const padsB: readonly (readonly number[])[] = [
      [174.61, 220.0, 246.94, 329.63], // Fmaj7#11
      [196.0, 246.94, 293.66, 329.63], // G6
      [110.0, 164.81, 196.0, 246.94],  // Am9
      [146.83, 220.0, 293.66, 329.63], // Dadd9
    ];
    const pad = (useSectionB ? padsB : padsA)[chordSlot];

    if (isBarStart) {
      if (voices.playSynthPad) {
        voices.playSynthPad(pad, 2.85, (isBreakdown ? 0.028 : 0.024) * sidechainScale, 0, 1280 + cutoffOffsetHz);
      } else {
        voices.playLofiPad?.(pad, 2.8, 0.024, 0, 1020 + cutoffOffsetHz);
      }
    }
    if (barStep === 0 || (barStep === 8 && arr.section >= 1)) {
      voices.playSynthBass?.(pad[0] * 0.5, 1.38, jitterGain(0.046), 0, 460 + cutoffOffsetHz * 0.35, 'reese');
      if (!voices.playSynthBass) voices.playLofiVoice('sine', pad[0] * 0.5, 1.25, 0.046, 0, 230, false);
    }
    if (arr.arpEnabled && (barStep % 2 === 0 && (barStep % 4 === 0 || barStep % 8 === 6))) {
      const idx = [0, 3, 2, 1, 2, 3][Math.floor(barStep / 2) % 6];
      const n = pad[idx % pad.length] * 2;
      voices.playSynthArp?.(n, 0.4, jitterGain(0.022), swingDelaySec, 2060 + cutoffOffsetHz, barStep % 4 === 0 ? 'glass' : 'bell');
      if (!voices.playSynthArp) voices.playLofiVoice('triangle', n, 0.4, 0.022, swingDelaySec, 1340, true);
    }
    const leadA: Record<number, number> = {
      0: 739.99, 10: 783.99, 16: 659.25, 26: 587.33,
      32: 493.88, 42: 587.33, 48: 739.99, 58: 783.99,
    };
    const leadB: Record<number, number> = {
      0: 659.25, 8: 783.99, 16: 880.0, 24: 739.99,
      32: 659.25, 42: 587.33, 50: 523.25, 58: 493.88,
    };
    const lf = (useSectionB ? leadB : leadA)[phraseStep];
    if (arr.leadEnabled && lf) {
      voices.playSynthLead?.(lf, 0.72, jitterGain(0.028), swingDelaySec, 1780 + cutoffOffsetHz, 'fantasy');
      if (!voices.playSynthLead) voices.playLofiVoice('sine', lf, 0.72, 0.028, swingDelaySec, 1300, true);
    }
    if (arr.kickEnabled && (barStep === 0 || barStep === 10)) {
      voices.playFourOnFloorKick?.(0, 0.72, 'soft');
      if (!voices.playFourOnFloorKick) voices.playLofiKick(0, 0.68);
    }
    if (arr.snareEnabled && barStep === 8) {
      voices.playGatedSnare?.(swingDelaySec, 0.58, 'rim');
      if (!voices.playGatedSnare) voices.playLofiBrush(swingDelaySec, 0.014);
    }
    return;
  }

  if (track === 'mossy-twilight') {
    // ASTRAL SANCTUARY — 108 BPM Em 80s Mythic Dungeon-Synth Groove
    const chordsA: readonly (readonly number[])[] = [
      [164.81, 196.0, 246.94, 369.99], // Em9
      [130.81, 196.0, 246.94, 293.66], // Cmaj9
      [110.0, 164.81, 196.0, 246.94],  // Am9
      [123.47, 185.0, 220.0, 311.13],  // B7
    ];
    const chordsB: readonly (readonly number[])[] = [
      [196.0, 246.94, 293.66, 369.99], // Gmaj9
      [185.0, 220.0, 261.63, 329.63],  // F#m7b5
      [164.81, 196.0, 246.94, 369.99], // Em9
      [123.47, 185.0, 220.0, 329.63],  // Bm11
    ];
    const rootsA = [82.41, 65.41, 55.0, 61.74];
    const rootsB = [98.0, 92.5, 82.41, 61.74];
    const chord = (useSectionB ? chordsB : chordsA)[chordSlot];
    const root = (useSectionB ? rootsB : rootsA)[chordSlot];

    if (isBarStart) {
      voices.playSynthPad?.(chord, 2.35, (isBreakdown ? 0.025 : 0.021) * sidechainScale, 0, 1220 + cutoffOffsetHz);
      if (!voices.playSynthPad) voices.playLofiPad?.(chord, 2.2, 0.021, 0, 980 + cutoffOffsetHz);
      if (!isBreakdown && arr.section >= 1) {
        voices.playSynthBrass?.(chord, 0.6, 0.017 * sidechainScale, 0, 1480 + cutoffOffsetHz);
      }
    }

    if (barStep % 2 === 0) {
      const oct = barStep % 4 === 2 ? 2 : 1;
      const g = jitterGain(isBreakdown ? 0.036 : 0.054) * (isBeat ? sidechainScale : 1);
      voices.playSynthBass?.(root * oct, 0.22, g, swingDelaySec, 600 + cutoffOffsetHz * 0.4, 'analog');
      if (!voices.playSynthBass) voices.playLofiVoice('sine', root * oct, 0.22, g, swingDelaySec, 320, false);
    }

    if (arr.arpEnabled && (barStep % 2 === 0 || isBreakdown)) {
      const idx = [0, 1, 2, 3, 2, 1, 0, 2][barStep % 8];
      const n = chord[idx] * 2;
      voices.playSynthArp?.(n, 0.2, jitterGain(0.02), swingDelaySec, 1820 + cutoffOffsetHz, useSectionB ? 'bell' : 'pluck');
      if (!voices.playSynthArp) voices.playLofiVoice('triangle', n, 0.2, 0.02, swingDelaySec, 1260, true);
    }

    const leadA: Record<number, number> = {
      0: 659.25, 6: 587.33, 10: 493.88, 14: 587.33,
      16: 523.25, 22: 493.88, 26: 440.0,
      32: 493.88, 38: 523.25, 42: 587.33, 46: 659.25,
      48: 622.25, 56: 587.33, 60: 493.88,
    };
    const leadB: Record<number, number> = {
      0: 783.99, 4: 739.99, 8: 659.25, 12: 587.33,
      16: 659.25, 22: 739.99, 26: 783.99,
      32: 659.25, 38: 587.33, 42: 659.25, 46: 783.99,
      48: 739.99, 54: 659.25, 60: 587.33,
    };
    const lf = (useSectionB ? leadB : leadA)[phraseStep];
    if (arr.leadEnabled && lf) {
      voices.playSynthLead?.(lf, 0.44, jitterGain(0.03), swingDelaySec, 1820 + cutoffOffsetHz, useSectionB ? 'fantasy' : 'fmBell');
      if (!voices.playSynthLead) voices.playLofiVoice('triangle', lf, 0.44, 0.03, swingDelaySec, 1300, true);
    }

    if (arr.kickEnabled && isBeat) {
      voices.playFourOnFloorKick?.(0, arr.section === 0 ? 0.78 : 1.0, 'punchy');
      if (!voices.playFourOnFloorKick) voices.playLofiKick(0, 0.95);
    }
    if (arr.snareEnabled && (barStep === 4 || barStep === 12)) {
      voices.playGatedSnare?.(0, 0.92, 'gated');
      if (!voices.playGatedSnare) voices.playLofiBrush(0, 0.022);
    } else if (arr.snareEnabled && isFillBar && (barStep === 14 || barStep === 15)) {
      voices.playGatedSnare?.(swingDelaySec, 0.65, 'gated');
    }
    if (arr.hatEnabled) {
      voices.playSynthHat?.(swingDelaySec, jitterGain(isOffBeat ? 0.66 : 0.3), isOffBeat);
    }
    return;
  }

  // canopy-lounge -> EMERALD CITADEL — 104 BPM F / Dm Fantasy Synthwave 4/4 Quest
  const chordsA: readonly (readonly number[])[] = [
    [174.61, 220.0, 261.63, 329.63], // Fmaj9
    [146.83, 220.0, 261.63, 329.63], // Dm9
    [116.54, 174.61, 220.0, 329.63], // Bbmaj7#11
    [130.81, 196.0, 220.0, 293.66],  // C13
  ];
  const chordsB: readonly (readonly number[])[] = [
    [196.0, 233.08, 293.66, 349.23], // Gm9
    [110.0, 164.81, 196.0, 261.63],  // Am7
    [116.54, 174.61, 220.0, 293.66], // Bbmaj9
    [130.81, 196.0, 220.0, 293.66],  // C6/9
  ];
  const rootsA = [87.31, 73.42, 58.27, 65.41];
  const rootsB = [98.0, 55.0, 58.27, 65.41];
  const chord = (useSectionB ? chordsB : chordsA)[chordSlot];
  const root = (useSectionB ? rootsB : rootsA)[chordSlot];

  if (isBarStart) {
    voices.playSynthPad?.(chord, 2.45, (isBreakdown ? 0.026 : 0.022) * sidechainScale, 0, 1300 + cutoffOffsetHz);
    if (!voices.playSynthPad) voices.playLofiPad?.(chord, 2.35, 0.022, 0, 1020 + cutoffOffsetHz);
    if (!isBreakdown && arr.section >= 1) {
      voices.playSynthBrass?.(chord, 0.58, 0.016 * sidechainScale, 0, 1520 + cutoffOffsetHz);
    }
  }

  if (barStep % 2 === 0) {
    const oct = barStep % 4 === 2 ? 2 : 1;
    const g = jitterGain(isBreakdown ? 0.036 : 0.054) * (isBeat ? sidechainScale : 1);
    voices.playSynthBass?.(root * oct, 0.24, g, swingDelaySec, 590 + cutoffOffsetHz * 0.4, 'analog');
    if (!voices.playSynthBass) voices.playLofiVoice('sine', root * oct, 0.24, g, swingDelaySec, 320, false);
  }

  if (arr.arpEnabled && (barStep % 2 === 0 || useSectionB)) {
    const idx = [0, 2, 1, 3, 2, 3, 1, 0][barStep % 8];
    const n = chord[idx] * 2;
    voices.playSynthArp?.(n, 0.19, jitterGain(0.02), swingDelaySec, 1840 + cutoffOffsetHz, 'pluck');
    if (!voices.playSynthArp) voices.playLofiVoice('triangle', n, 0.19, 0.02, swingDelaySec, 1280, true);
  }

  const leadA: Record<number, number> = {
    0: 523.25, 6: 659.25, 10: 698.46, 14: 783.99,
    16: 659.25, 22: 587.33, 26: 523.25,
    32: 587.33, 38: 659.25, 42: 698.46, 46: 880.0,
    48: 783.99, 56: 659.25, 60: 587.33,
  };
  const leadB: Record<number, number> = {
    0: 698.46, 4: 783.99, 8: 880.0, 14: 783.99,
    16: 659.25, 22: 587.33, 26: 659.25,
    32: 698.46, 38: 880.0, 42: 783.99, 46: 659.25,
    48: 587.33, 56: 659.25, 60: 523.25,
  };
  const lf = (useSectionB ? leadB : leadA)[phraseStep];
  if (arr.leadEnabled && lf) {
    voices.playSynthLead?.(lf, 0.48, jitterGain(0.03), swingDelaySec, 1840 + cutoffOffsetHz, 'fantasy');
    if (!voices.playSynthLead) voices.playLofiVoice('triangle', lf, 0.48, 0.03, swingDelaySec, 1300, true);
  }

  if (arr.kickEnabled && isBeat) {
    voices.playFourOnFloorKick?.(0, arr.section === 0 ? 0.78 : 0.96, 'punchy');
    if (!voices.playFourOnFloorKick) voices.playLofiKick(0, 0.94);
  }
  if (arr.snareEnabled && (barStep === 4 || barStep === 12)) {
    voices.playGatedSnare?.(swingDelaySec * 0.4, 0.84, 'clap');
    if (!voices.playGatedSnare) voices.playLofiBrush(swingDelaySec, 0.02);
  } else if (arr.snareEnabled && isFillBar && (barStep === 14 || barStep === 15)) {
    voices.playGatedSnare?.(swingDelaySec, 0.62, 'rim');
  }
  if (arr.hatEnabled) {
    if (isOffBeat) voices.playSynthHat?.(swingDelaySec, jitterGain(0.68), true);
    else if (barStep % 2 === 1 && arr.section >= 1) voices.playSynthHat?.(swingDelaySec, jitterGain(0.3), false);
  }
}

/** Plays a distinct ~1.2s VHS synthwave preview snippet for any Table 4 track. */
export function playTable4TrackPreviewSnippet(
  track: Table4MusicTrackId,
  voices: LofiVoices,
): void {
  if (track === 'canopy-lounge') {
    voices.playMoodTexture?.('starlight', 0.85);
    voices.playFourOnFloorKick?.(0, 0.92, 'punchy');
    voices.playFourOnFloorKick?.(0.58, 0.92, 'punchy');
    voices.playGatedSnare?.(0.29, 0.8, 'clap');
    voices.playGatedSnare?.(0.87, 0.8, 'clap');
    voices.playSynthPad?.([174.61, 220.0, 261.63, 329.63], 1.2, 0.026, 0, 1450);
    voices.playSynthBass?.(87.31, 0.28, 0.054, 0, 620, 'analog');
    voices.playSynthBass?.(73.42, 0.28, 0.054, 0.58, 620, 'analog');
    voices.playSynthArp?.(523.25, 0.2, 0.026, 0.14, 1900, 'pluck');
    voices.playSynthLead?.(698.46, 0.45, 0.032, 0.45, 1900, 'fantasy');
    return;
  }
  if (track === 'sunlit-breeze') {
    voices.playMoodTexture?.('starlight', 1.0);
    voices.playFourOnFloorKick?.(0, 0.72, 'soft');
    voices.playSynthPad?.([130.81, 196.0, 246.94, 369.99], 1.2, 0.028, 0, 1340);
    voices.playSynthBass?.(65.41, 1.05, 0.048, 0, 480, 'reese');
    voices.playSynthArp?.(739.99, 0.36, 0.028, 0.15, 2080, 'glass');
    voices.playSynthArp?.(783.99, 0.36, 0.028, 0.45, 2080, 'bell');
    voices.playSynthLead?.(659.25, 0.55, 0.03, 0.65, 1850, 'fantasy');
    return;
  }
  // mossy-twilight
  voices.playFourOnFloorKick?.(0, 0.94, 'punchy');
  voices.playFourOnFloorKick?.(0.55, 0.94, 'punchy');
  voices.playGatedSnare?.(0.28, 0.86, 'gated');
  voices.playGatedSnare?.(0.83, 0.86, 'gated');
  voices.playSynthBrass?.([164.81, 196.0, 246.94, 369.99], 0.56, 0.022, 0, 1560);
  voices.playSynthBass?.(82.41, 0.24, 0.055, 0, 620, 'analog');
  voices.playSynthBass?.(65.41, 0.26, 0.055, 0.55, 620, 'analog');
  voices.playSynthLead?.(659.25, 0.34, 0.032, 0.2, 1900, 'fmBell');
  voices.playSynthLead?.(783.99, 0.42, 0.032, 0.55, 1940, 'fantasy');
}
