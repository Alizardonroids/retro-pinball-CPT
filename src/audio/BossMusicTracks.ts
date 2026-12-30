import {
  jitterGain,
  type FourOnFloorKickPunch,
  type GatedSnareStyle,
  type SynthArpTimbre,
  type SynthBassStyle,
  type SynthLeadTimbre,
} from './LofiArrangement';

export type BossMusicMode = 'main' | 'cave';

export interface BossMusicVoices {
  playVoice: (
    type: 'sine' | 'triangle',
    freq: number,
    durationSec: number,
    peakGain: number,
    delaySec?: number,
    cutoffHz?: number,
    sendToEcho?: boolean,
  ) => void;
  playLead: (
    freq: number,
    durationSec: number,
    peakGain: number,
    delaySec?: number,
    cutoffHz?: number,
    timbre?: 'rhodes' | 'keys' | 'flute',
  ) => void;
  playChord: (
    freqs: readonly number[],
    durationSec: number,
    peakGainPerNote: number,
    delaySec?: number,
    cutoffHz?: number,
  ) => void;
  playPad: (
    freqs: readonly number[],
    durationSec: number,
    peakGainPerNote: number,
    delaySec?: number,
    cutoffHz?: number,
  ) => void;
  playKick: (delaySec?: number, gainScale?: number) => void;
  playSnare: (delaySec?: number, gainScale?: number) => void;
  playHat: (delaySec?: number, gainScale?: number) => void;
  playBrush: (delaySec?: number, gainLevel?: number) => void;
  playVinylCrackle: (gainScale?: number) => void;
  playSynthPad?: (
    freqs: readonly number[],
    durationSec: number,
    peakGainPerNote: number,
    delaySec?: number,
    cutoffHz?: number,
  ) => void;
  playSynthBrass?: (
    freqs: readonly number[],
    durationSec: number,
    peakGainPerNote: number,
    delaySec?: number,
    cutoffHz?: number,
  ) => void;
  playSynthBass?: (
    freq: number,
    durationSec: number,
    peakGain: number,
    delaySec?: number,
    cutoffHz?: number,
    style?: SynthBassStyle,
  ) => void;
  playSynthArp?: (
    freq: number,
    durationSec: number,
    peakGain: number,
    delaySec?: number,
    cutoffHz?: number,
    timbre?: SynthArpTimbre,
  ) => void;
  playSynthLead?: (
    freq: number,
    durationSec: number,
    peakGain: number,
    delaySec?: number,
    cutoffHz?: number,
    timbre?: SynthLeadTimbre,
  ) => void;
  playFourOnFloorKick?: (
    delaySec?: number,
    gainScale?: number,
    punch?: FourOnFloorKickPunch,
  ) => void;
  playGatedSnare?: (delaySec?: number, gainScale?: number, style?: GatedSnareStyle) => void;
  playSynthHat?: (delaySec?: number, gainScale?: number, open?: boolean) => void;
}

export function getBossMusicStepIntervalMs(mode: BossMusicMode, enraged: boolean): number {
  if (mode === 'cave') {
    // ~110 BPM subterranean cyber-synth -> ~121 BPM enraged
    return enraged ? 124 : 136;
  }
  // ~114 BPM 80s dark-synth boss outrun -> ~125 BPM enraged
  return enraged ? 120 : 132;
}

const N = {
  C2: 65.41,
  D2: 73.42,
  Eb2: 77.78,
  F2: 87.31,
  G2: 98.0,
  Ab2: 103.83,
  A2: 110.0,
  Bb2: 116.54,
  B2: 123.47,
  C3: 130.81,
  Cs3: 138.59,
  D3: 146.83,
  Eb3: 155.56,
  E3: 164.81,
  F3: 174.61,
  G3: 196.0,
  Ab3: 207.65,
  A3: 220.0,
  Bb3: 233.08,
  B3: 246.94,
  C4: 261.63,
  D4: 293.66,
  Eb4: 311.13,
  E4: 329.63,
  F4: 349.23,
  G4: 392.0,
  Ab4: 415.3,
  A4: 440.0,
  Bb4: 466.16,
  B4: 493.88,
  C5: 523.25,
  D5: 587.33,
  Eb5: 622.25,
  E5: 659.25,
  F5: 698.46,
  G5: 783.99,
  Ab5: 830.61,
  A5: 880.0,
  Bb5: 932.33,
  C6: 1046.5,
} as const;

// Main Boss — 80s Dark-Synth / Boss Outrun (Cm / Eb)
const MAIN_CHORDS: readonly (readonly (readonly number[])[])[] = [
  [
    [N.C3, N.Eb3, N.G3, N.D4],
    [N.Ab2, N.Eb3, N.G3, N.C4],
    [N.Bb2, N.F3, N.G3, N.D4],
    [N.G2, N.D3, N.F3, N.B3],
  ],
  [
    [N.Eb3, N.G3, N.Bb3, N.D4],
    [N.F3, N.Ab3, N.C4, N.Eb4],
    [N.Ab2, N.C3, N.Eb3, N.G3],
    [N.G2, N.D3, N.F3, N.B3],
  ],
  [
    [N.F3, N.Ab3, N.C4, N.G4],
    [N.C3, N.Eb3, N.G3, N.Bb3],
    [N.Ab2, N.Eb3, N.G3, N.C4],
    [N.G2, N.D3, N.G3, N.B3],
  ],
  [
    [N.C3, N.Eb3, N.G3, N.Bb3],
    [N.Ab2, N.C3, N.Eb3, N.G3],
    [N.F3, N.Ab3, N.C4, N.Eb4],
    [N.G2, N.D3, N.F3, N.B3],
  ],
];
const MAIN_ROOTS: readonly (readonly number[])[] = [
  [N.C2, N.Ab2, N.Bb2, N.G2],
  [N.Eb2, N.F2, N.Ab2, N.G2],
  [N.F2, N.C2, N.Ab2, N.G2],
  [N.C2, N.Ab2, N.F2, N.G2],
];
const MAIN_LEADS: readonly Record<number, number>[] = [
  { 0: N.C5, 4: N.Eb5, 8: N.G5, 12: N.F5, 16: N.Eb5, 22: N.D5, 26: N.C5, 32: N.Bb4, 36: N.D5, 40: N.F5, 44: N.G5, 48: N.G5, 52: N.F5, 56: N.D5, 60: N.B4 },
  { 0: N.G5, 4: N.F5, 8: N.Eb5, 12: N.G5, 16: N.Ab5, 20: N.G5, 24: N.F5, 28: N.Eb5, 32: N.G5, 36: N.Eb5, 40: N.C5, 44: N.Eb5, 48: N.D5, 54: N.F5, 60: N.G5 },
  { 0: N.Ab5, 6: N.G5, 12: N.F5, 16: N.G5, 22: N.Eb5, 28: N.C5, 32: N.Eb5, 38: N.G5, 44: N.Ab5, 48: N.G5, 54: N.F5, 60: N.D5 },
  { 0: N.C6, 4: N.Bb5, 8: N.G5, 12: N.Eb5, 16: N.G5, 20: N.Ab5, 24: N.Bb5, 28: N.C6, 32: N.Ab5, 36: N.G5, 40: N.F5, 44: N.Eb5, 48: N.D5, 54: N.F5, 58: N.G5, 62: N.B4 },
];

// Cave Boss — Subterranean Cyber-Synth (D Phrygian)
const CAVE_CHORDS: readonly (readonly (readonly number[])[])[] = [
  [
    [N.D3, N.F3, N.A3, N.C4],
    [N.Eb3, N.G3, N.Bb3, N.D4],
    [N.D3, N.F3, N.A3, N.C4],
    [N.C3, N.Eb3, N.G3, N.Bb3],
  ],
  [
    [N.Bb2, N.F3, N.A3, N.D4],
    [N.A2, N.E3, N.G3, N.Cs3 * 2],
    [N.Eb3, N.G3, N.Bb3, N.D4],
    [N.D3, N.F3, N.A3, N.Eb4],
  ],
  [
    [N.G2, N.D3, N.F3, N.Bb3],
    [N.Eb3, N.G3, N.Bb3, N.D4],
    [N.F3, N.A3, N.C4, N.E4],
    [N.A2, N.E3, N.G3, N.Bb3],
  ],
  [
    [N.D3, N.F3, N.A3, N.Eb4],
    [N.Eb3, N.G3, N.Bb3, N.D4],
    [N.C3, N.Eb3, N.G3, N.Bb3],
    [N.A2, N.Cs3 * 2, N.E3, N.G3],
  ],
];
const CAVE_ROOTS: readonly (readonly number[])[] = [
  [N.D2, N.Eb2, N.D2, N.C2],
  [N.Bb2, N.A2, N.Eb2, N.D2],
  [N.G2, N.Eb2, N.F2, N.A2],
  [N.D2, N.Eb2, N.C2, N.A2],
];
const CAVE_LEADS: readonly Record<number, number>[] = [
  { 0: N.D5, 6: N.Eb5, 12: N.F5, 16: N.Eb5, 22: N.D5, 28: N.A4, 32: N.D5, 38: N.F5, 44: N.G5, 48: N.F5, 54: N.Eb5, 60: N.D5 },
  { 0: N.F5, 4: N.G5, 8: N.A5, 14: N.F5, 16: N.E5, 22: N.G5, 28: N.F5, 32: N.Eb5, 38: N.D5, 44: N.C5, 48: N.D5, 56: N.Eb5, 60: N.F5 },
  { 0: N.G5, 8: N.F5, 16: N.Eb5, 24: N.D5, 32: N.F5, 40: N.G5, 48: N.A5, 56: N.G5, 60: N.Eb5 },
  { 0: N.A5, 4: N.G5, 8: N.F5, 12: N.Eb5, 16: N.G5, 20: N.F5, 24: N.Eb5, 28: N.D5, 32: N.Eb5, 36: N.F5, 40: N.G5, 44: N.A5, 48: N.F5, 54: N.Eb5, 60: N.D5 },
];

/**
 * 256-step (4 sections x 64 steps, 16th-note resolution) Boss Dark-Synth & Cyber-Synth soundtrack.
 */
export function tickBossMusicStep(
  mode: BossMusicMode,
  stepRaw: number,
  enraged: boolean,
  v: BossMusicVoices,
): void {
  const step256 = ((stepRaw % 256) + 256) % 256;
  const section = Math.floor(step256 / 64) as 0 | 1 | 2 | 3;
  const phraseStep = step256 % 64;
  const bar = Math.floor(phraseStep / 16);
  const barStep = phraseStep % 16;
  const isBarStart = barStep === 0;
  const isBeat = barStep % 4 === 0;
  const isOffBeat = barStep % 4 === 2;
  const isBridge = section === 2;
  const isFillBar = bar === 3;

  const isCave = mode === 'cave';
  const chord = (isCave ? CAVE_CHORDS : MAIN_CHORDS)[section][bar];
  const root = (isCave ? CAVE_ROOTS : MAIN_ROOTS)[section][bar];
  const enragedLift = enraged ? 280 : 0;
  const filterOffset = (isCave ? -160 : 40) + (section === 3 ? 200 : isBridge ? -120 : 0) + enragedLift;
  const swingDelaySec = barStep % 2 === 1 ? (enraged ? 0.002 : 0.004) : 0;
  const sidechain = !isBridge && isBeat ? 0.72 : 1.0;

  if (barStep === 0 && (bar === 0 || isBridge)) {
    v.playVinylCrackle(enraged ? 0.6 : 0.8);
  }

  // Dramatic synth brass stabs / cavernous pads
  if (isBarStart) {
    if (isCave || isBridge) {
      if (v.playSynthPad) v.playSynthPad(chord, 2.0, 0.024 * sidechain, 0, 1140 + filterOffset);
      else v.playPad(chord, 2.0, 0.024, 0, 960 + filterOffset);
    }
    if (!isBridge || enraged) {
      if (v.playSynthBrass) v.playSynthBrass(chord, 0.54, 0.022 * sidechain, 0, 1600 + filterOffset);
      else v.playChord(chord, 0.54, 0.022, 0, 1200 + filterOffset);
    }
  } else if ((barStep === 6 || (enraged && barStep === 12)) && !isBridge) {
    if (v.playSynthBrass) v.playSynthBrass(chord, 0.22, 0.016, swingDelaySec, 1680 + filterOffset);
    else v.playChord(chord, 0.22, 0.016, swingDelaySec, 1260 + filterOffset);
  }

  // Relentless 16th octave bass (or menacing Reese pulse in cave bridge)
  if (!isBridge || barStep % 2 === 0 || enraged) {
    const bassStyle: SynthBassStyle = isCave && isBridge && !enraged ? 'reese' : 'octave';
    const oct = bassStyle === 'reese' ? 1 : barStep % 2 === 1 ? 2 : 1;
    const bassGain = jitterGain(enraged ? 0.064 : 0.058) * sidechain;
    if (v.playSynthBass) {
      v.playSynthBass(
        root * oct,
        bassStyle === 'reese' ? 0.45 : enraged ? 0.11 : 0.13,
        bassGain,
        swingDelaySec,
        (isCave ? 640 : 740) + filterOffset * 0.5,
        bassStyle,
      );
    } else {
      v.playVoice('triangle', root * oct, 0.14, bassGain, swingDelaySec, 360, false);
    }
  }

  // Arp frenzy when enraged or pulsing dark-synth 8ths
  if (barStep % 2 === 0 || enraged || section === 3) {
    const idx = [0, 2, 3, 1, 0, 3, 2, 1][barStep % 8];
    const arpFreq = chord[idx % chord.length] * 2;
    const timbre: SynthArpTimbre = isCave ? 'glass' : enraged ? 'pluck' : 'bell';
    if (v.playSynthArp) {
      v.playSynthArp(arpFreq, enraged ? 0.1 : 0.14, jitterGain(0.022), swingDelaySec, 1980 + filterOffset, timbre);
    } else {
      v.playVoice('triangle', arpFreq, 0.14, 0.022, swingDelaySec, 1320 + filterOffset, true);
    }
  }

  // Lead riffs
  const lf = (isCave ? CAVE_LEADS : MAIN_LEADS)[section][phraseStep];
  if (lf) {
    const timbre: SynthLeadTimbre = isCave
      ? section === 3 || enraged ? 'analog' : 'fmBell'
      : section === 3 || enraged ? 'brassLead' : 'analog';
    if (v.playSynthLead) {
      v.playSynthLead(lf, enraged ? 0.28 : 0.36, jitterGain(0.034), swingDelaySec, 1980 + filterOffset, timbre);
    } else {
      v.playLead(lf, 0.36, 0.034, swingDelaySec, 1460 + filterOffset, 'keys');
    }
  }

  // Heavy 4/4 kick & gated snare + fills
  if ((!isBridge || enraged || bar >= 2) && isBeat) {
    if (v.playFourOnFloorKick) {
      v.playFourOnFloorKick(0, enraged ? 1.05 : 0.98, isCave ? 'deep' : 'punchy');
    } else {
      v.playKick(0, enraged ? 1.05 : 0.96);
    }
  }
  if ((barStep === 4 || barStep === 12) && (!isBridge || bar >= 1 || enraged)) {
    if (v.playGatedSnare) {
      v.playGatedSnare(0, enraged ? 1.05 : 0.96, isCave && barStep === 4 ? 'rim' : 'gated');
    } else {
      v.playSnare(0, enraged ? 1.05 : 0.94);
    }
  } else if ((isFillBar && barStep >= 12) || (enraged && barStep === 14)) {
    if (v.playGatedSnare) {
      v.playGatedSnare(swingDelaySec, 0.56 + (barStep - 12) * 0.13, 'gated');
    } else {
      v.playBrush(swingDelaySec, 0.024);
    }
  }
  if (barStep % 2 === 0 || enraged || section >= 1) {
    if (v.playSynthHat) {
      v.playSynthHat(swingDelaySec, jitterGain(isOffBeat ? 0.78 : 0.4), isOffBeat);
    } else {
      v.playHat(swingDelaySec, isOffBeat ? 0.78 : 0.38);
    }
  }
}
