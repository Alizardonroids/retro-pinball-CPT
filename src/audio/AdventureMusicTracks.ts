import { jitterGain } from './LofiArrangement';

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
}

export function getAdventureMusicStepIntervalMs(urgent: boolean): number {
  // ~91.5 BPM Chillhop pocket normal -> ~102.7 BPM warm Lo-Fi lift when <= 8s
  return urgent ? 146 : 164;
}

// Equal temperament Hz table (G Major / E Minor warm Chillhop palette)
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
  D6: 1174.66,
} as const;

/**
 * Shared 128-step (4 sections x 32 steps) upbeat Nujabes-style Lo-Fi Chillhop soundtrack
 * for Wild Capture Mode & Upgrade Mode (~21.0s normal / ~18.7s urgent).
 * Keeps recognizable G-Major / E-Minor adventure motifs re-harmonized with warm 7th/9th
 * Rhodes beds, swung boom-bap groove, subtle vinyl crackle, and warm filter/tempo lift.
 */
export function tickAdventureMusicStep(
  stepRaw: number,
  urgent: boolean,
  v: AdventureMusicVoices,
): void {
  const step128 = ((stepRaw % 128) + 128) % 128;
  const section = Math.floor(step128 / 32) as 0 | 1 | 2 | 3;
  const s = step128 % 32;
  const pass = Math.floor(stepRaw / 128) % 2;

  // Organic off-beat Dilla swing + slow filter breathing + warm urgent cutoff opening
  const swingSec = s % 2 === 1 ? ((urgent ? 10 : 14) + (Math.random() - 0.5) * 4) / 1000 : 0;
  const breathHz = Math.round(Math.sin((step128 / 64) * Math.PI * 2) * 90) + (urgent ? 200 : 0);

  if (s === 0 || s === 16 || (section === 2 && s === 24)) {
    v.playVinylCrackle(0.7);
  }

  if (section === 0) {
    // Section A (Sunlit Quest Groove): Gmaj9 -> D6/9 -> Em9 -> Cmaj9 -> D9sus4
    const chords: Record<number, readonly number[]> = {
      0: [N.G3, N.B3, N.Fs4, N.A4],  // Gmaj9
      8: [N.Fs3, N.A3, N.B3, N.E4],  // D6/9 / F#
      16: [N.E3, N.G3, N.B3, N.Fs4], // Em9
      24: [N.C4, N.E4, N.G4, N.D5],  // Cmaj9
      28: [N.D4, N.G4, N.A4, N.C5],  // D9sus4
    };
    const bass: Record<number, number> = {
      0: N.G2, 3: N.D3, 6: N.G2,
      8: N.Fs2, 11: N.D3, 14: N.A2,
      16: N.E2, 19: N.B2, 22: N.G2,
      24: N.C3, 27: N.G2, 28: N.D3, 30: N.A2,
    };
    const lead = [
      N.D5, 0, N.G5, N.A5, N.B5, 0, N.A5, N.G5,
      N.Fs5, 0, N.A5, 0, N.D5, 0, N.E5, N.Fs5,
      N.G5, 0, N.B5, N.A5, N.G5, 0, N.E5, 0,
      N.E5, N.Fs5, N.G5, 0, N.A5, 0, N.D6, 0,
    ];
    if (chords[s]) {
      v.playChord(chords[s], s >= 24 ? 0.48 : 0.85, 0.022, 0, 960 + breathHz);
    }
    if (bass[s]) {
      v.playVoice('sine', bass[s], 0.34, jitterGain(0.072), s % 2 === 1 ? swingSec : 0, 270, false);
    }
    const l = lead[s];
    if (l > 0) {
      v.playLead(l, 0.28, jitterGain(0.036), swingSec, 1260 + breathHz, 'rhodes');
      if (pass === 1 && (s === 4 || s === 18 || s === 30)) {
        v.playVoice('triangle', l * 0.749, 0.26, 0.02, swingSec + 0.014, 1080 + breathHz, true);
      }
      if (urgent && (s === 0 || s === 4 || s === 16 || s === 30)) {
        v.playVoice('sine', l * 2, 0.18, 0.015, swingSec + 0.01, 1750, true);
      }
    }
    if (s === 0 || s === 6 || s === 14 || s === 16 || s === 22 || s === 30) {
      v.playKick(s % 2 === 1 ? swingSec : 0, s === 6 || s === 22 || s === 30 ? 0.78 : urgent ? 1.04 : 0.94);
    }
    if (s === 4 || s === 12 || s === 20 || s === 28) {
      v.playSnare(0, urgent ? 0.92 : 0.84);
    } else if (s % 2 === 1) {
      v.playHat(swingSec, urgent ? 0.9 : 0.76);
    }
    if (urgent && (s === 2 || s === 10 || s === 18 || s === 26)) {
      v.playBrush(0.01, jitterGain(0.012));
    }
    return;
  }

  if (section === 1) {
    // Section B (Quest Lift): Cmaj9 -> D13 -> Bm11 -> Em9 -> Am9 -> Cmaj9 -> D9 -> D13
    const chords: Record<number, readonly number[]> = {
      0: [N.C4, N.E4, N.G4, N.D5],
      4: [N.D4, N.Fs4, N.B4, N.C5],
      8: [N.B3, N.D4, N.E4, N.Fs4],
      12: [N.E3, N.G3, N.B3, N.Fs4],
      16: [N.A3, N.C4, N.E4, N.B4],
      20: [N.C4, N.E4, N.G4, N.B4],
      24: [N.D4, N.Fs4, N.A4, N.C5],
      28: [N.D4, N.Fs4, N.B4, N.C5],
    };
    const bass: Record<number, number> = {
      0: N.C3, 3: N.G2, 4: N.D3, 7: N.A2,
      8: N.B2, 11: N.Fs2, 12: N.E2, 15: N.B2,
      16: N.A2, 19: N.E2, 20: N.C3, 23: N.G2,
      24: N.D3, 27: N.A2, 28: N.D3, 30: N.A2,
    };
    const lead = [
      N.E5, 0, N.G5, N.A5, N.Fs5, 0, N.A5, N.D6,
      N.D6, 0, N.B5, N.A5, N.G5, 0, N.E5, 0,
      N.A5, 0, N.G5, N.Fs5, N.E5, 0, N.G5, N.A5,
      N.A5, 0, N.Fs5, 0, N.D5, 0, N.Fs5, N.A5,
    ];
    const arp = [
      N.E4, N.G4, N.C5, N.G4, N.Fs4, N.A4, N.D5, N.A4,
      N.Fs4, N.B4, N.D5, N.B4, N.G4, N.B4, N.E5, N.B4,
      N.E4, N.A4, N.C5, N.A4, N.G4, N.C5, N.E5, N.C5,
      N.Fs4, N.A4, N.D5, N.A4, N.Fs4, N.A4, N.D5, N.Fs5,
    ];
    if (chords[s]) {
      v.playChord(chords[s], 0.56, 0.022, 0, 1020 + breathHz);
    }
    if (bass[s]) {
      v.playVoice('sine', bass[s], 0.32, jitterGain(0.072), s % 2 === 1 ? swingSec : 0, 275, false);
    }
    const l = lead[s];
    if (l > 0) {
      v.playLead(l, 0.27, jitterGain(0.036), swingSec, 1300 + breathHz, 'rhodes');
      if (urgent && (s === 0 || s === 7 || s === 16 || s === 24)) {
        v.playVoice('sine', l * 2, 0.16, 0.014, swingSec + 0.008, 1750, true);
      }
    }
    if (s % 4 === 1 || s % 4 === 3) {
      const a = arp[s] * (urgent && s % 8 === 7 ? 2 : 1);
      v.playVoice('triangle', a, 0.22, jitterGain(urgent ? 0.024 : 0.02), swingSec, 1120 + breathHz, true);
    }
    if (s === 0 || s === 6 || s === 12 || s === 16 || s === 22 || s === 24) {
      v.playKick(s % 2 === 1 ? swingSec : 0, s === 6 || s === 22 ? 0.78 : urgent ? 1.04 : 0.94);
    }
    if (s === 4 || s === 12 || s === 20 || s >= 29) {
      v.playSnare(s % 2 === 1 ? swingSec : 0, s >= 29 ? 0.65 + (s - 29) * 0.12 : urgent ? 0.92 : 0.84);
    } else if (s % 2 === 1) {
      v.playHat(swingSec, urgent ? 0.88 : 0.74);
    }
    if (urgent && s % 4 === 2) {
      v.playBrush(0.008, jitterGain(0.012));
    }
    return;
  }

  if (section === 2) {
    // Bridge (Dreamy Breakdown & Build): slow-attack Em9 -> Cmaj9 -> Am9 -> D9sus4 -> D13 pads
    const pads: Record<number, readonly number[]> = {
      0: [N.E3, N.G3, N.B3, N.Fs4],
      8: [N.C4, N.E4, N.G4, N.D5],
      16: [N.A3, N.C4, N.E4, N.B4],
      24: [N.D4, N.G4, N.A4, N.C5],
      28: [N.D4, N.Fs4, N.B4, N.C5],
    };
    const bass: Record<number, number> = {
      0: N.E2, 6: N.B2,
      8: N.C3, 14: N.G2,
      16: N.A2, 22: N.E2,
      24: N.D3, 28: N.D3, 30: N.Fs3,
    };
    const motif = [
      0, 0, N.B5, 0, N.G5, 0, N.E5, 0,
      0, 0, N.B5, 0, N.G5, 0, N.E5, 0,
      0, 0, N.A5, 0, N.E5, 0, N.C5, 0,
      N.D5, 0, N.E5, 0, N.Fs5, 0, N.A5, 0,
    ];
    if (pads[s]) {
      v.playPad(pads[s], s >= 24 ? 0.72 : 1.45, 0.022, 0, 840 + breathHz);
    }
    if (bass[s]) {
      v.playVoice('sine', bass[s], 0.42, jitterGain(0.07), 0, 250, false);
    }
    if (motif[s] > 0) {
      const freq = pass === 1 && s >= 24 ? motif[s] * 1.5 : motif[s];
      v.playLead(freq, 0.36, jitterGain(0.032), swingSec, 1180 + breathHz, 'flute');
    }
    if (s === 0 || s === 8 || s === 16 || s === 24) {
      v.playKick(0, 0.9);
    }
    if (s === 4 || s === 12 || s === 20) {
      v.playBrush(0, jitterGain(0.016));
    }
    if (s >= 28) {
      v.playSnare(s % 2 === 1 ? swingSec : 0, 0.52 + (s - 28) * 0.12);
    } else if (s % 4 === 2) {
      v.playHat(0, 0.62);
    }
    if (urgent && s >= 24 && s % 2 === 1) {
      v.playBrush(swingSec, jitterGain(0.014));
    }
    return;
  }

  // Section 3 (Climax — Upbeat Lo-Fi Chorus): Syncopated Rhodes stabs + warm harmonized melody
  const chords: Record<number, readonly number[]> = {
    0: [N.G3, N.B3, N.Fs4, N.A4],  // Gmaj9
    3: [N.G3, N.B3, N.D4, N.A4],   // G6/9 stab
    8: [N.Fs3, N.A3, N.B3, N.E4],  // D6/9 / F#
    11: [N.D4, N.Fs4, N.A4, N.E5], // Dadd9 stab
    16: [N.E3, N.G3, N.B3, N.Fs4], // Em9
    20: [N.C4, N.E4, N.G4, N.D5],  // Cmaj9
    24: [N.D4, N.Fs4, N.A4, N.C5], // D9
    28: [N.D4, N.G4, N.A4, N.C5],  // D9sus4
  };
  const bass: Record<number, number> = {
    0: N.G2, 3: N.D3, 6: N.B2,
    8: N.Fs2, 11: N.D3, 14: N.A2,
    16: N.E2, 19: N.B2, 20: N.C3, 23: N.G2,
    24: N.D3, 27: N.A2, 28: N.D3, 30: N.A2,
  };
  const lead = [
    N.G5, N.A5, N.B5, 0, N.D6, 0, N.B5, 0,
    N.A5, 0, N.Fs5, N.G5, N.A5, 0, N.D5, 0,
    N.E5, N.Fs5, N.G5, 0, N.C6, 0, N.B5, N.A5,
    N.A5, 0, N.G5, N.Fs5, N.D5, 0, N.G5, N.A5,
  ];
  if (chords[s]) {
    const isStab = s === 3 || s === 11;
    v.playChord(chords[s], isStab ? 0.36 : 0.65, 0.022, isStab ? swingSec : 0, 1060 + breathHz);
  }
  if (bass[s]) {
    v.playVoice('sine', bass[s], 0.3, jitterGain(0.076), s % 2 === 1 ? swingSec : 0, 285, false);
  }
  const l = lead[s];
  if (l > 0) {
    v.playLead(l, 0.28, jitterGain(0.038), swingSec, 1340 + breathHz, 'rhodes');
    if (s === 4 || s === 20 || s === 30 || (pass === 1 && s % 8 === 0)) {
      v.playLead(l * 0.749, 0.28, 0.022, swingSec + 0.012, 1160 + breathHz, 'flute');
    }
    if (urgent && s % 4 === 0) {
      v.playVoice('sine', l * 2, 0.16, 0.016, swingSec + 0.008, 1800, true);
    }
  }
  if (s === 0 || s === 6 || s === 14 || s === 16 || s === 22 || s === 30) {
    v.playKick(s % 2 === 1 ? swingSec : 0, s === 6 || s === 14 || s === 22 || s === 30 ? 0.84 : 1.02);
  }
  if (s === 4 || s === 12 || s === 20 || s === 28 || s === 31) {
    v.playSnare(s % 2 === 1 ? swingSec : 0, s === 31 ? 0.75 : urgent ? 0.96 : 0.88);
  } else if (s % 2 === 1 || urgent) {
    v.playHat(swingSec, urgent ? 0.92 : 0.78);
  }
  if (urgent && s % 4 === 2) {
    v.playBrush(0.008, jitterGain(0.013));
  }
}
