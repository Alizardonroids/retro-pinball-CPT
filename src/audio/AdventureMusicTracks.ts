import {
  jitterGain,
  type FourOnFloorKickPunch,
  type GatedSnareStyle,
  type SynthArpTimbre,
  type SynthBassStyle,
  type SynthLeadTimbre,
} from './LofiArrangement';

export interface AdventureMusicVoices {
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

export function getAdventureMusicStepIntervalMs(urgent: boolean): number {
  // ~112 BPM 16th-note fantasy synthwave quest -> ~123 BPM urgent lift (<= 8s)
  return urgent ? 122 : 134;
}

// Equal temperament Hz table (G Major / E Minor fantasy synthwave palette)
const N = {
  E2: 82.41,
  Fs2: 92.5,
  G2: 98.0,
  A2: 110.0,
  B2: 123.47,
  C3: 130.81,
  D3: 146.83,
  E3: 164.81,
  Fs3: 185.0,
  G3: 196.0,
  A3: 220.0,
  B3: 246.94,
  C4: 261.63,
  D4: 293.66,
  E4: 329.63,
  Fs4: 369.99,
  G4: 392.0,
  A4: 440.0,
  B4: 493.88,
  C5: 523.25,
  D5: 587.33,
  E5: 659.25,
  Fs5: 739.99,
  G5: 783.99,
  A5: 880.0,
  B5: 987.77,
  C6: 1046.5,
} as const;

const CHORDS_A: readonly (readonly number[])[] = [
  [N.G3, N.B3, N.D4, N.Fs4],  // Gmaj7
  [N.E3, N.G3, N.B3, N.D4],   // Em7
  [N.C3, N.G3, N.B3, N.E4],   // Cmaj7
  [N.D3, N.A3, N.C4, N.E4],   // D9
];
const ROOTS_A = [N.G2, N.E2, N.C3, N.D3];

const CHORDS_B: readonly (readonly number[])[] = [
  [N.C3, N.G3, N.B3, N.D4],   // Cmaj9
  [N.D3, N.A3, N.D4, N.Fs4],  // D
  [N.B2, N.Fs3, N.A3, N.D4],  // Bm7
  [N.E3, N.G3, N.B3, N.Fs4],  // Em9
];
const ROOTS_B = [N.C3, N.D3, N.B2, N.E2];

const CHORDS_BRIDGE: readonly (readonly number[])[] = [
  [N.A2, N.E3, N.G3, N.C4],   // Am7
  [N.B2, N.Fs3, N.A3, N.D4],  // Bm7
  [N.C3, N.G3, N.B3, N.E4],   // Cmaj7
  [N.D3, N.G3, N.A3, N.C4],   // D11sus
];
const ROOTS_BRIDGE = [N.A2, N.B2, N.C3, N.D3];

const LEAD_THEME_A: Record<number, number> = {
  0: N.D5, 4: N.E5, 6: N.G5, 10: N.Fs5, 14: N.D5,
  16: N.B4, 22: N.D5, 26: N.E5,
  32: N.G5, 36: N.Fs5, 40: N.E5, 44: N.D5,
  48: N.A5, 52: N.G5, 56: N.Fs5, 60: N.E5,
};
const LEAD_LIFT_B: Record<number, number> = {
  0: N.E5, 4: N.G5, 8: N.A5, 12: N.B5,
  16: N.A5, 20: N.G5, 24: N.Fs5, 28: N.D5,
  32: N.Fs5, 36: N.G5, 40: N.A5, 44: N.D5,
  48: N.G5, 52: N.Fs5, 56: N.E5, 60: N.B4,
};
const LEAD_BRIDGE: Record<number, number> = {
  0: N.C5, 8: N.E5, 16: N.D5, 24: N.Fs5,
  32: N.G5, 38: N.A5, 44: N.B5,
  48: N.A5, 52: N.G5, 56: N.Fs5, 60: N.A5,
};
const LEAD_CLIMAX: Record<number, number> = {
  0: N.B5, 4: N.A5, 8: N.G5, 12: N.Fs5,
  16: N.G5, 20: N.A5, 24: N.B5, 28: N.C6,
  32: N.B5, 36: N.G5, 40: N.A5, 44: N.Fs5,
  48: N.G5, 54: N.Fs5, 58: N.E5, 62: N.D5,
};

/**
 * 256-step (4 sections x 64 steps, 16th-note resolution) uplifting 80s Fantasy Synthwave Quest
 * / French-Electronica soundtrack for Wild Capture Mode & Upgrade Mode.
 */
export function tickAdventureMusicStep(
  stepRaw: number,
  urgent: boolean,
  v: AdventureMusicVoices,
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

  const urgentLift = urgent ? 260 : 0;
  const filterOffset = (section === 3 ? 180 : section === 1 ? 100 : isBridge ? -120 : 0) + urgentLift;
  const swingDelaySec = barStep % 2 === 1 ? (urgent ? 0.003 : 0.006) : 0;

  const chord = (isBridge ? CHORDS_BRIDGE : section === 1 ? CHORDS_B : CHORDS_A)[bar];
  const root = (isBridge ? ROOTS_BRIDGE : section === 1 ? ROOTS_B : ROOTS_A)[bar];
  const sidechain = !isBridge && isBeat ? 0.76 : 1.0;

  if (barStep === 0 && (bar === 0 || isBridge)) {
    v.playVinylCrackle(urgent ? 0.5 : 0.7);
  }

  // Pads / French-electro synth brass
  if (isBarStart) {
    if (v.playSynthPad) {
      v.playSynthPad(chord, 2.0, (isBridge ? 0.028 : 0.022) * sidechain, 0, 1320 + filterOffset);
    } else {
      v.playPad(chord, 2.0, 0.022, 0, 1080 + filterOffset);
    }
    if (!isBridge || urgent) {
      if (v.playSynthBrass) {
        v.playSynthBrass(chord, 0.45, 0.017 * sidechain, 0, 1580 + filterOffset);
      } else {
        v.playChord(chord, 0.45, 0.018, 0, 1180 + filterOffset);
      }
    }
  } else if (!isBridge && barStep === 8 && (section === 1 || section === 3 || urgent)) {
    if (v.playSynthBrass) {
      v.playSynthBrass(chord, 0.28, 0.014, 0, 1620 + filterOffset);
    } else {
      v.playChord(chord, 0.28, 0.014, 0, 1220 + filterOffset);
    }
  }

  // Bouncy octave/analog synth bass
  if (barStep % 2 === 0 || urgent) {
    const oct = barStep % 2 === 1 ? 2 : barStep % 4 === 2 ? 2 : 1;
    const bassGain = jitterGain(isBridge && !urgent ? 0.036 : 0.058) * sidechain;
    const bassStyle: SynthBassStyle = urgent || section === 3 ? 'octave' : 'analog';
    if (v.playSynthBass) {
      v.playSynthBass(root * oct, urgent ? 0.14 : 0.18, bassGain, swingDelaySec, 660 + filterOffset * 0.45, bassStyle);
    } else {
      v.playVoice('triangle', root * oct, 0.18, bassGain, swingDelaySec, 340, false);
    }
  }

  // Shimmering 16th-note quest arp (doubles sparkle when urgent)
  if (barStep % 2 === 0 || urgent || section === 3 || section === 1) {
    const arpIdx = [0, 2, 1, 3, 2, 3, 1, 2][barStep % 8];
    const octMul = urgent && barStep % 2 === 1 ? 4 : 2;
    const arpFreq = chord[arpIdx % chord.length] * octMul;
    const timbre: SynthArpTimbre = section === 2 ? 'glass' : barStep % 4 === 2 ? 'bell' : 'pluck';
    if (v.playSynthArp) {
      v.playSynthArp(arpFreq, urgent ? 0.12 : 0.16, jitterGain(0.022), swingDelaySec, 1920 + filterOffset, timbre);
    } else {
      v.playVoice('triangle', arpFreq, 0.16, 0.022, swingDelaySec, 1320 + filterOffset, true);
    }
  }

  // Heroic quest melody across 4 evolving sections
  const leadMap =
    section === 0 ? LEAD_THEME_A : section === 1 ? LEAD_LIFT_B : section === 2 ? LEAD_BRIDGE : LEAD_CLIMAX;
  const lf = leadMap[phraseStep];
  if (lf) {
    const timbre: SynthLeadTimbre = section === 3 ? 'brassLead' : section === 2 ? 'fantasy' : 'analog';
    if (v.playSynthLead) {
      v.playSynthLead(lf, urgent ? 0.3 : 0.38, jitterGain(0.032), swingDelaySec, 1920 + filterOffset, timbre);
    } else {
      v.playLead(lf, 0.38, 0.032, swingDelaySec, 1420 + filterOffset, section === 2 ? 'flute' : 'keys');
    }
  }

  // Four-on-the-floor kick, clap/gated snare, off-beat hats
  const dropKick = isBridge && bar < 2 && !urgent;
  if (!dropKick && isBeat) {
    if (v.playFourOnFloorKick) {
      v.playFourOnFloorKick(0, urgent ? 1.0 : 0.94, urgent ? 'punchy' : 'soft');
    } else {
      v.playKick(0, urgent ? 1.0 : 0.92);
    }
  }
  if ((barStep === 4 || barStep === 12) && (!isBridge || bar >= 2 || urgent)) {
    if (v.playGatedSnare) {
      v.playGatedSnare(0, urgent ? 0.94 : 0.86, section === 3 || urgent ? 'gated' : 'clap');
    } else {
      v.playSnare(0, urgent ? 0.92 : 0.82);
    }
  } else if (isFillBar && (barStep === 14 || barStep === 15 || (urgent && barStep === 13))) {
    if (v.playGatedSnare) {
      v.playGatedSnare(swingDelaySec, 0.58 + (barStep - 13) * 0.14, urgent ? 'gated' : 'clap');
    } else {
      v.playBrush(swingDelaySec, 0.02);
    }
  }
  if (isOffBeat) {
    if (v.playSynthHat) v.playSynthHat(swingDelaySec, jitterGain(urgent ? 0.82 : 0.68), true);
    else v.playHat(swingDelaySec, 0.72);
  } else if (barStep % 2 === 1 && (urgent || section >= 1)) {
    if (v.playSynthHat) v.playSynthHat(swingDelaySec, jitterGain(0.36), false);
    else v.playHat(swingDelaySec, 0.36);
  }
}
