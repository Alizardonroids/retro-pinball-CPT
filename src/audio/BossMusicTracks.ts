import { jitterGain } from './LofiArrangement';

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
}

export function getBossMusicStepIntervalMs(mode: BossMusicMode, enraged: boolean): number {
  if (mode === 'cave') {
    // ~94.9 BPM brooding subterranean boom-bap -> ~105.6 BPM Enraged
    return enraged ? 142 : 158;
  }
  // ~97.4 BPM driving dusty boom-bap -> ~108.7 BPM Enraged
  return enraged ? 138 : 154;
}

// Frequency table helpers (equal temperament Hz)
const N = {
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
  Fs3: 185.0,
  G3: 196.0,
  Ab3: 207.65,
  A3: 220.0,
  Bb3: 233.08,
  B3: 246.94,
  C4: 261.63,
  Cs4: 277.18,
  D4: 293.66,
  Eb4: 311.13,
  E4: 329.63,
  F4: 349.23,
  Fs4: 369.99,
  G4: 392.0,
  Ab4: 415.3,
  A4: 440.0,
  Bb4: 466.16,
  B4: 493.88,
  C5: 523.25,
  Cs5: 554.37,
  D5: 587.33,
  Eb5: 622.25,
  E5: 659.25,
  F5: 698.46,
  Fs5: 739.99,
  G5: 783.99,
  Ab5: 830.61,
  A5: 880.0,
  Bb5: 932.33,
  B5: 987.77,
  C6: 1046.5,
  D6: 1174.66,
  Eb6: 1244.51,
  F6: 1396.91,
  G6: 1567.98,
} as const;

/**
 * 128-step (4 sections x 32 steps) dusty boom-bap Lo-Fi boss music engine.
 * Sections cycle: 0 = A (Groove) -> 1 = B (Lift/Counter) -> 2 = Bridge (Pad Breakdown) -> 3 = Climax (Finale).
 */
export function tickBossMusicStep(
  mode: BossMusicMode,
  stepRaw: number,
  enraged: boolean,
  voices: BossMusicVoices,
): void {
  const step128 = ((stepRaw % 128) + 128) % 128;
  const section = Math.floor(step128 / 32) as 0 | 1 | 2 | 3;
  const s = step128 % 32;
  const pass = Math.floor(stepRaw / 128) % 2;

  // Tighter boom-bap swing + slow filter breath + Enraged filter opening
  const swingSec = s % 2 === 1 ? ((enraged ? 9 : 12) + (Math.random() - 0.5) * 3.5) / 1000 : 0;
  const breathHz = Math.round(Math.sin((step128 / 64) * Math.PI * 2) * 85) + (enraged ? 210 : 0);

  if (s === 0 || s === 16) {
    voices.playVinylCrackle(0.72);
  }

  if (mode === 'cave') {
    tickCaveBossStep(section, s, pass, enraged, swingSec, breathHz, voices);
  } else {
    tickMainBossStep(section, s, pass, enraged, swingSec, breathHz, voices);
  }
}

/**
 * MAIN-TABLE BOSS: "Dusty Table Showdown" (C minor / Eb major, 128 steps ~19.7s / ~17.7s Enraged).
 */
function tickMainBossStep(
  section: 0 | 1 | 2 | 3,
  s: number,
  pass: number,
  enraged: boolean,
  swingSec: number,
  breathHz: number,
  v: BossMusicVoices,
): void {
  const bassBoost = enraged ? 1.08 : 1;

  if (section === 0) {
    // Section A: Moody Cm9 -> Bb13 -> Abmaj9 -> G7alt dusty boom-bap
    const chords: Record<number, readonly number[]> = {
      0: [N.C4, N.Eb4, N.G4, N.D5],   // Cm9
      8: [N.Bb3, N.D4, N.G4, N.Ab4],  // Bb13
      16: [N.Ab3, N.C4, N.Eb4, N.Bb4],// Abmaj9
      24: [N.G3, N.B3, N.Eb4, N.F4],  // G7alt
    };
    const bass: Record<number, number> = {
      0: N.C3, 3: N.G2, 6: N.Eb3,
      8: N.Bb2, 11: N.F2, 14: N.D3,
      16: N.Ab2, 19: N.Eb3, 22: N.C3,
      24: N.G2, 27: N.D3, 28: N.G2, 30: N.B2,
    };
    const lead = [
      N.C5, 0, N.Eb5, N.D5, N.C5, 0, N.G5, 0,
      N.F5, 0, N.Eb5, N.D5, N.C5, N.D5, N.Bb4, 0,
      N.C5, 0, N.Eb5, N.F5, N.G5, 0, N.Bb5, N.G5,
      N.G5, N.F5, N.Eb5, N.D5, N.D5, 0, N.B4, 0,
    ];
    if (chords[s]) {
      v.playChord(chords[s], 0.78, 0.021, 0, 920 + breathHz);
    }
    if (bass[s]) {
      v.playVoice('sine', bass[s], 0.34, jitterGain(0.076) * bassBoost, s % 2 === 1 ? swingSec : 0, 250, false);
    }
    const l = lead[s];
    if (l > 0) {
      v.playLead(l, 0.25, jitterGain(0.036), swingSec, 1220 + breathHz, 'keys');
      if (pass === 1 && (s === 6 || s === 22)) {
        v.playVoice('sine', l * 2, 0.2, 0.017, swingSec + 0.012, 1650, true);
      }
      if (enraged && (s === 0 || s === 16 || s === 24)) {
        v.playVoice('sine', l * 2, 0.16, 0.015, swingSec + 0.008, 1750, true);
      }
    }
    if (s % 4 === 0 || s === 14 || s === 30) {
      v.playKick(s % 2 === 1 ? swingSec : 0, s === 14 || s === 30 ? 0.8 : enraged ? 1.06 : 0.96);
    }
    if (s % 8 === 4) {
      v.playSnare(0, enraged ? 1.0 : 0.9);
    } else if (s % 2 === 1) {
      v.playHat(swingSec, enraged ? 0.92 : 0.78);
    }
    if (enraged && (s === 2 || s === 10 || s === 18 || s === 26)) {
      v.playBrush(0.008, jitterGain(0.013));
    }
    return;
  }

  if (section === 1) {
    // Section B: Ebmaj9 -> Bb13 -> Fm9 -> G7#5 lift with warm echoed Rhodes arpeggio
    const chords: Record<number, readonly number[]> = {
      0: [N.Eb4, N.G4, N.Bb4, N.F5],
      8: [N.Bb3, N.D4, N.G4, N.Ab4],
      16: [N.F3, N.Ab3, N.C4, N.G4],
      24: [N.G3, N.B3, N.Eb4, N.F4],
    };
    const bass: Record<number, number> = {
      0: N.Eb3, 3: N.Bb2, 6: N.G2,
      8: N.Bb2, 11: N.F2, 14: N.D3,
      16: N.F2, 19: N.C3, 22: N.Ab2,
      24: N.G2, 27: N.D3, 28: N.G2, 30: N.D3,
    };
    const lead = [
      N.G5, 0, N.Ab5, N.G5, N.Eb5, 0, N.Bb5, 0,
      N.F5, 0, N.D5, N.Eb5, N.F5, 0, N.D5, 0,
      N.Ab5, 0, N.G5, N.F5, N.C5, 0, N.F5, N.Eb5,
      N.D5, 0, N.G5, N.F5, N.D5, 0, N.B4, 0,
    ];
    const arp = [
      N.Bb4, N.Eb5, N.G5, N.Eb5, N.Bb4, N.Eb5, N.G5, N.Eb5,
      N.F4, N.Bb4, N.D5, N.Bb4, N.F4, N.Bb4, N.D5, N.Bb4,
      N.Ab4, N.C5, N.F5, N.C5, N.Ab4, N.C5, N.F5, N.C5,
      N.G4, N.B4, N.D5, N.B4, N.G4, N.B4, N.D5, N.G5,
    ];
    if (chords[s]) {
      v.playChord(chords[s], 0.78, 0.021, 0, 980 + breathHz);
    }
    if (bass[s]) {
      v.playVoice('sine', bass[s], 0.34, jitterGain(0.075) * bassBoost, s % 2 === 1 ? swingSec : 0, 255, false);
    }
    const l = lead[s];
    if (l > 0) {
      v.playLead(l, 0.25, jitterGain(0.036), swingSec, 1260 + breathHz, 'keys');
    }
    if (s % 4 === 1 || s % 4 === 3) {
      const a = arp[s] * (enraged && s % 8 === 7 ? 2 : 1);
      v.playVoice('triangle', a, 0.2, jitterGain(enraged ? 0.024 : 0.02), swingSec, 1140 + breathHz, true);
    }
    if (s % 4 === 0 || s === 6 || s === 22) {
      v.playKick(s % 2 === 1 ? swingSec : 0, s === 6 || s === 22 ? 0.8 : enraged ? 1.06 : 0.96);
    }
    if (s % 8 === 4 || s >= 29) {
      v.playSnare(s % 2 === 1 ? swingSec : 0, s >= 29 ? 0.7 + (s - 29) * 0.14 : enraged ? 1.0 : 0.92);
    } else if (s % 2 === 1) {
      v.playHat(swingSec, enraged ? 0.92 : 0.8);
    }
    if (enraged && s % 4 === 2) {
      v.playBrush(0.008, jitterGain(0.013));
    }
    return;
  }

  if (section === 2) {
    // Bridge: Lush half-time Lo-Fi pad breakdown (Abmaj9 -> Gm11 -> Fm9 -> G9sus4 -> G7alt)
    const pads: Record<number, readonly number[]> = {
      0: [N.Ab3, N.C4, N.Eb4, N.Bb4],
      8: [N.G3, N.Bb3, N.C4, N.F4],
      16: [N.F3, N.Ab3, N.C4, N.G4],
      24: [N.G3, N.C4, N.D4, N.F4],
      28: [N.G3, N.B3, N.Eb4, N.F4],
    };
    const bass: Record<number, number> = {
      0: N.Ab2, 6: N.Eb3,
      8: N.G2, 14: N.D3,
      16: N.F2, 22: N.C3,
      24: N.G2, 28: N.G2, 30: N.B2,
    };
    const motif = [
      0, 0, N.G5, 0, N.Eb5, 0, N.C5, 0,
      0, 0, N.F5, 0, N.D5, 0, N.Bb4, 0,
      0, 0, N.Eb5, 0, N.C5, 0, N.Ab4, 0,
      N.D5, 0, N.Eb5, 0, N.F5, 0, N.G5, 0,
    ];
    if (pads[s]) {
      v.playPad(pads[s], s >= 24 ? 0.7 : 1.4, 0.022, 0, 820 + breathHz);
    }
    if (bass[s]) {
      v.playVoice('sine', bass[s], 0.42, jitterGain(0.074) * bassBoost, 0, 240, false);
    }
    if (motif[s] > 0) {
      const freq = pass === 1 && s >= 24 ? motif[s] * 1.5 : motif[s];
      v.playLead(freq, 0.34, jitterGain(0.032), swingSec, 1140 + breathHz, 'flute');
    }
    if (s === 0 || s === 8 || s === 16 || s === 24) v.playKick(0, 0.96);
    if (s === 4 || s === 12 || s === 20) v.playBrush(0, jitterGain(0.017));
    if (s >= 28) {
      v.playSnare(s % 2 === 1 ? swingSec : 0, 0.58 + (s - 28) * 0.14);
    } else if (s % 4 === 2) {
      v.playHat(0, 0.68);
    }
    return;
  }

  // Section 3 (Climax): Full driving dusty boom-bap Cm finale
  const chords: Record<number, readonly number[]> = {
    0: [N.C4, N.Eb4, N.G4, N.D5],
    3: [N.C4, N.Eb4, N.Bb4, N.D5],
    8: [N.Bb3, N.D4, N.G4, N.Ab4],
    12: [N.Bb3, N.D4, N.F4, N.C5],
    16: [N.Ab3, N.C4, N.Eb4, N.Bb4],
    20: [N.F3, N.Ab3, N.C4, N.G4],
    24: [N.G3, N.B3, N.Eb4, N.F4],
    28: [N.G3, N.B3, N.D4, N.F4],
  };
  const bass: Record<number, number> = {
    0: N.C3, 3: N.G2, 6: N.Bb2,
    8: N.Bb2, 11: N.F2, 14: N.Ab2,
    16: N.Ab2, 19: N.Eb3, 20: N.F2, 23: N.C3,
    24: N.G2, 27: N.D3, 28: N.G2, 30: N.D3,
  };
  const lead = [
    N.C5, N.D5, N.Eb5, 0, N.G5, 0, N.C6, 0,
    N.Bb5, 0, N.G5, N.F5, N.D5, 0, N.F5, 0,
    N.Eb5, N.F5, N.G5, 0, N.Ab5, 0, N.C6, N.Bb5,
    N.G5, 0, N.F5, N.Eb5, N.D5, 0, N.G5, N.B5,
  ];
  if (chords[s]) {
    const isStab = s === 3;
    v.playChord(chords[s], isStab ? 0.36 : 0.62, 0.022, isStab ? swingSec : 0, 1020 + breathHz);
  }
  if (bass[s]) {
    v.playVoice('sine', bass[s], 0.32, jitterGain(0.08) * bassBoost, s % 2 === 1 ? swingSec : 0, 265, false);
  }
  const l = lead[s];
  if (l > 0) {
    v.playLead(l, 0.25, jitterGain(0.04), swingSec, 1280 + breathHz, 'keys');
    if (s === 4 || s === 6 || s === 22 || s === 31 || (pass === 1 && s % 8 === 0)) {
      v.playLead(l * 0.749, 0.26, 0.024, swingSec + 0.01, 1140 + breathHz, 'rhodes');
    }
    if (enraged && s % 4 === 0) {
      v.playVoice('sine', l * 2, 0.16, 0.017, swingSec + 0.008, 1780, true);
    }
  }
  if (s % 4 === 0 || s === 14 || s === 30) {
    v.playKick(s % 2 === 1 ? swingSec : 0, s === 14 || s === 30 ? 0.86 : 1.06);
  }
  if (s % 8 === 4 || s === 15 || s === 29 || s === 31) {
    v.playSnare(s % 2 === 1 ? swingSec : 0, s === 15 || s === 29 ? 0.78 : enraged ? 1.04 : 0.96);
  } else if (s % 2 === 1 || enraged) {
    v.playHat(swingSec, enraged ? 0.95 : 0.82);
  }
  if (enraged && s % 4 === 2) {
    v.playBrush(0.008, jitterGain(0.014));
  }
}

/**
 * CAVE BOSS ARENA: "Subterranean Lo-Fi Duel" (D Phrygian / D minor, 128 steps ~20.2s / ~18.2s Enraged).
 */
function tickCaveBossStep(
  section: 0 | 1 | 2 | 3,
  s: number,
  pass: number,
  enraged: boolean,
  swingSec: number,
  breathHz: number,
  v: BossMusicVoices,
): void {
  const bassBoost = enraged ? 1.1 : 1;

  if (section === 0) {
    // Section A: Dark hypnotic Dm9 -> Ebmaj7#11 -> C9 -> A7b9 subterranean boom-bap
    const chords: Record<number, readonly number[]> = {
      0: [N.D4, N.F4, N.A4, N.E5],   // Dm9
      8: [N.Eb4, N.G4, N.A4, N.D5],  // Ebmaj7#11
      16: [N.C4, N.E4, N.Bb4, N.D5], // C9
      24: [N.A3, N.Cs4, N.G4, N.Bb4],// A7b9
    };
    const bass: Record<number, number> = {
      0: N.D3, 3: N.A2, 6: N.D3,
      8: N.Eb3, 11: N.Bb2, 14: N.Eb3,
      16: N.C3, 19: N.G2, 22: N.C3,
      24: N.A2, 27: N.E3, 28: N.A2, 30: N.G2,
    };
    const lead = [
      N.D5, 0, N.Eb5, N.D5, N.A4, 0, N.F5, 0,
      N.Eb5, 0, N.D5, N.C5, N.Bb4, 0, N.G5, 0,
      N.F5, 0, N.E5, N.D5, N.C5, 0, N.E5, 0,
      N.Cs5, 0, N.E5, N.G5, N.A5, 0, N.E5, 0,
    ];
    if (chords[s]) {
      v.playChord(chords[s], 0.8, 0.021, 0, 880 + breathHz);
    }
    if (bass[s]) {
      const bf = bass[s];
      v.playVoice('sine', bf, 0.36, jitterGain(0.078) * bassBoost, s % 2 === 1 ? swingSec : 0, 235, false);
      if (s % 8 === 0) {
        // Warm sub-octave depth replacing the old sawtooth bass
        v.playVoice('sine', bf * 0.5, 0.42, 0.032 * bassBoost, 0, 160, false);
      }
    }
    const l = lead[s];
    if (l > 0) {
      v.playLead(l, 0.25, jitterGain(0.036), swingSec, 1140 + breathHz, 'keys');
      if (pass === 1 && (s === 6 || s === 14 || s === 28)) {
        v.playLead(l * 2, 0.24, 0.018, swingSec + 0.014, 1480 + breathHz, 'flute');
      }
      if (enraged && (s === 0 || s === 16 || s === 28)) {
        v.playVoice('sine', l * 2, 0.16, 0.015, swingSec + 0.008, 1680, true);
      }
    }
    if (s % 4 === 0 || s === 10 || s === 22) {
      v.playKick(s % 2 === 1 ? swingSec : 0, s === 10 || s === 22 ? 0.82 : enraged ? 1.08 : 0.98);
    }
    if (s % 8 === 4) {
      v.playSnare(0, enraged ? 1.02 : 0.92);
    } else if (s % 2 === 1) {
      v.playHat(swingSec, enraged ? 0.9 : 0.78);
    }
    if (enraged && s % 4 === 2) {
      v.playBrush(0.008, jitterGain(0.013));
    }
    return;
  }

  if (section === 1) {
    // Section B: Climbing Gm9 -> Fmaj9 -> Ebmaj9 -> A7b9 cavern surge
    const chords: Record<number, readonly number[]> = {
      0: [N.G3, N.Bb3, N.D4, N.A4],
      8: [N.F3, N.A3, N.C4, N.G4],
      16: [N.Eb4, N.G4, N.Bb4, N.F5],
      24: [N.A3, N.Cs4, N.G4, N.Bb4],
    };
    const bass: Record<number, number> = {
      0: N.G2, 3: N.D3, 6: N.F3,
      8: N.F2, 11: N.C3, 14: N.E3,
      16: N.Eb3, 19: N.Bb2, 22: N.G3,
      24: N.A2, 27: N.E3, 28: N.A2, 30: N.Cs3,
    };
    const lead = [
      N.G5, 0, N.Bb5, 0, N.A5, N.G5, N.F5, 0,
      N.F5, 0, N.A5, 0, N.G5, N.F5, N.E5, 0,
      N.Eb5, 0, N.G5, N.F5, N.Eb5, 0, N.Bb5, 0,
      N.A5, 0, N.G5, N.F5, N.E5, 0, N.Cs5, 0,
    ];
    if (chords[s]) {
      v.playChord(chords[s], 0.78, 0.021, 0, 940 + breathHz);
    }
    if (bass[s]) {
      v.playVoice('sine', bass[s], 0.34, jitterGain(0.076) * bassBoost, s % 2 === 1 ? swingSec : 0, 240, false);
    }
    const l = lead[s];
    if (l > 0) {
      v.playLead(l, 0.24, jitterGain(0.036), swingSec, 1180 + breathHz, 'keys');
    }
    if (s % 4 === 2 || (enraged && s % 4 === 1)) {
      const bf = bass[s - (s % 4)] ?? N.D3;
      v.playLead(bf * 4, 0.2, 0.017, swingSec + 0.012, 1180 + breathHz, 'flute');
    }
    if (s % 4 === 0 || s === 14) {
      v.playKick(s % 2 === 1 ? swingSec : 0, s === 14 ? 0.82 : 1.0);
    }
    if (s % 8 === 4 || s >= 29) {
      v.playSnare(s % 2 === 1 ? swingSec : 0, s >= 29 ? 0.72 + (s - 29) * 0.14 : enraged ? 1.0 : 0.9);
    } else if (s % 2 === 1) {
      v.playHat(swingSec, enraged ? 0.9 : 0.76);
    }
    return;
  }

  if (section === 2) {
    // Bridge: Subterranean chasm Lo-Fi pad breakdown (Bbmaj9 -> A7b9 -> Gm9 -> Ebmaj9 -> A7b9)
    const pads: Record<number, readonly number[]> = {
      0: [N.Bb3, N.D4, N.F4, N.C5],
      8: [N.A3, N.Cs4, N.G4, N.Bb4],
      16: [N.G3, N.Bb3, N.D4, N.A4],
      24: [N.Eb4, N.G4, N.Bb4, N.F5],
      28: [N.A3, N.Cs4, N.G4, N.Bb4],
    };
    const subBass: Record<number, number> = {
      0: N.Bb2, 4: N.F3, 6: N.D3,
      8: N.A2, 12: N.E3, 14: N.Cs3,
      16: N.G2, 20: N.D3, 22: N.Bb2,
      24: N.Eb3, 28: N.A2, 30: N.E3,
    };
    const chime = [
      0, 0, N.F5, 0, 0, N.Eb5, 0, 0,
      0, 0, N.E5, 0, 0, N.Cs5, 0, 0,
      0, 0, N.D5, 0, 0, N.Bb4, 0, 0,
      N.Eb5, 0, N.F5, 0, N.G5, 0, N.A5, 0,
    ];
    if (pads[s]) {
      v.playPad(pads[s], s >= 24 ? 0.72 : 1.4, 0.022, 0, 800 + breathHz);
    }
    if (subBass[s]) {
      v.playVoice('sine', subBass[s], 0.42, jitterGain(0.076) * bassBoost, 0, 225, false);
    }
    if (chime[s] > 0) {
      const f = pass === 1 && s >= 24 ? chime[s] * 1.5 : chime[s];
      v.playLead(f, 0.34, jitterGain(0.032), swingSec, 1120 + breathHz, 'flute');
    }
    if (s % 8 === 0) v.playKick(0, 1.02);
    if (s >= 24) {
      if (s % 2 === 0) v.playKick(0, 0.78 + (s - 24) * 0.04);
      v.playSnare(s % 2 === 1 ? swingSec : 0, 0.56 + (s - 24) * 0.07);
    } else if (s % 8 === 4) {
      v.playBrush(0, jitterGain(0.017));
    }
    return;
  }

  // Section 3 (Climax): Intense warm Phrygian boom-bap rush
  const chords: Record<number, readonly number[]> = {
    0: [N.D4, N.F4, N.A4, N.E5],
    8: [N.Eb4, N.G4, N.A4, N.D5],
    12: [N.C4, N.E4, N.Bb4, N.D5],
    16: [N.Bb3, N.D4, N.F4, N.C5],
    20: [N.G3, N.Bb3, N.D4, N.A4],
    24: [N.A3, N.Cs4, N.G4, N.Bb4],
    28: [N.A3, N.Cs4, N.E4, N.G4],
  };
  const bass: Record<number, number> = {
    0: N.D3, 3: N.A2, 6: N.Eb3,
    8: N.Eb3, 11: N.Bb2, 12: N.C3, 15: N.E3,
    16: N.Bb2, 19: N.F2, 20: N.G2, 23: N.D3,
    24: N.A2, 27: N.E3, 28: N.A2, 30: N.E3,
  };
  const lead = [
    N.D5, N.Eb5, N.F5, 0, N.A5, 0, N.D6, 0,
    N.Bb5, 0, N.A5, N.G5, N.F5, 0, N.E5, 0,
    N.D5, N.E5, N.F5, 0, N.G5, 0, N.Bb5, N.A5,
    N.A5, 0, N.G5, N.F5, N.E5, 0, N.A5, N.Cs5 * 2,
  ];
  if (chords[s]) {
    v.playChord(chords[s], 0.62, 0.022, 0, 960 + breathHz);
  }
  if (bass[s]) {
    const bf = bass[s];
    v.playVoice('sine', bf, 0.32, jitterGain(0.082) * bassBoost, s % 2 === 1 ? swingSec : 0, 245, false);
    if (enraged && s % 8 === 0) {
      v.playVoice('sine', bf * 0.5, 0.36, 0.034 * bassBoost, 0, 165, false);
    }
  }
  const rawLead = lead[s];
  if (rawLead > 0) {
    v.playLead(rawLead, 0.25, jitterGain(0.038), swingSec, 1240 + breathHz, 'keys');
    if (s === 4 || s === 6 || s === 22 || s === 30 || (pass === 1 && s % 4 === 0)) {
      v.playLead(rawLead * 0.749, 0.25, 0.024, swingSec + 0.01, 1120 + breathHz, 'flute');
    }
    if (enraged && s % 4 === 0) {
      v.playVoice('sine', rawLead * 2, 0.16, 0.017, swingSec + 0.008, 1740, true);
    }
  }
  if (s % 4 === 0 || s === 6 || s === 14 || s === 22 || s === 30) {
    v.playKick(s % 2 === 1 ? swingSec : 0, s === 6 || s === 14 || s === 22 || s === 30 ? 0.86 : 1.06);
  }
  if (s % 8 === 4 || s === 7 || s === 15 || s === 29 || s === 31) {
    v.playSnare(s % 2 === 1 ? swingSec : 0, s === 7 || s === 15 || s === 29 ? 0.8 : enraged ? 1.04 : 0.96);
  } else if (s % 2 === 1 || enraged) {
    v.playHat(swingSec, enraged ? 0.94 : 0.82);
  }
  if (enraged && s % 4 === 2) {
    v.playBrush(0.008, jitterGain(0.014));
  }
}
