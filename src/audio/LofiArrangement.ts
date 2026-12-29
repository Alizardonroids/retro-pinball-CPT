export type MoodTextureType = 'ocean' | 'hearth' | 'rain' | 'breeze' | 'harbor';

export interface LofiVoices {
  playLofiVoice: (
    type: 'sine' | 'triangle',
    freq: number,
    durationSec: number,
    peakGain: number,
    delaySec?: number,
    cutoffHz?: number,
    sendToEcho?: boolean,
  ) => void;
  playLofiChord: (
    freqs: readonly number[],
    durationSec: number,
    peakGainPerNote: number,
    delaySec?: number,
    cutoffHz?: number,
  ) => void;
  playLofiPad?: (
    freqs: readonly number[],
    durationSec: number,
    peakGainPerNote: number,
    delaySec?: number,
    cutoffHz?: number,
  ) => void;
  playLofiKick: (delaySec?: number, gainScale?: number) => void;
  playLofiBrush: (delaySec?: number, gainLevel?: number) => void;
  playMoodTexture?: (mood: MoodTextureType, gainScale?: number) => void;
}

export interface ArrangementState {
  /** 0..255 step across 32 bars (8 steps per bar) */
  step256: number;
  /** 0..31 bar index */
  bar: number;
  /** 0..7 step within the current bar */
  barStep: number;
  /** 0..31 step within the current 4-bar phrase */
  phraseStep: number;
  /**
   * 32-bar evolving song form (~60–78 seconds per full cycle):
   * - 0 (Bars 0–7): Warm Intro (Section A, light drums enter on Bar 4)
   * - 1 (Bars 8–15): Full Groove A (Section A, full swung beat + phrased lead)
   * - 2 (Bars 16–23): Section B Lift (Section B chords, brighter cutoff, counter-melody)
   * - 3 (Bars 24–31): Atmospheric Breakdown (kick drops Bars 24–27, pad/echo breathes, soft return Bars 28–31)
   */
  section: 0 | 1 | 2 | 3;
  /** True during Section B (Bars 16–23) and second half of Breakdown (Bars 28–31) */
  useSectionB: boolean;
  /** 0..3 chord slot within the active 4-bar progression */
  chordSlot: number;
  /** True on the first step of each bar (barStep === 0) */
  isBarStart: boolean;
  /** True when kick drum should be active */
  kickEnabled: boolean;
  /** True when brush snare/hat should be active */
  brushEnabled: boolean;
  /** True when lead melody should play (rests naturally during early intro & first half of breakdown) */
  leadEnabled: boolean;
  /** True during the 4-bar atmospheric breakdown (Bars 24–27) */
  isBreakdown: boolean;
  /** Dynamic filter cutoff offset (slow analog tape breathing + Section B lift) */
  cutoffOffsetHz: number;
  /** Humanized swing delay in seconds for off-beat steps */
  swingDelaySec: number;
}

/**
 * Computes the 32-bar (256-step) evolving Lo-Fi arrangement state for a given step.
 * Keeps every track musical, dynamic, and non-repetitive across 60–78s cycles.
 */
export function getArrangementState(stepRaw: number, swingMs = 18): ArrangementState {
  const step256 = ((stepRaw % 256) + 256) % 256;
  const bar = Math.floor(step256 / 8);
  const barStep = step256 % 8;
  const phraseStep = step256 % 32;
  const section = Math.floor(bar / 8) as 0 | 1 | 2 | 3;
  const useSectionB = section === 2 || (section === 3 && bar >= 28);
  const chordSlot = bar % 4;
  const isBarStart = barStep === 0;
  const isBreakdown = section === 3 && bar < 28;

  // Drums breathe: silent Bars 0-3, soft entry Bars 4-7, full Bars 8-23, kick drops Bars 24-27, gentle swell Bars 28-31
  const kickEnabled = (section === 0 && bar >= 4) || section === 1 || section === 2 || (section === 3 && bar >= 30);
  const brushEnabled = (section === 0 && bar >= 4) || section === 1 || section === 2 || (section === 3 && bar >= 26);

  // Lead melody breathes: enters gently at Bar 2, full in Groove A & B, rests in Bars 24-25 so pads/echo shine
  const leadEnabled = !(section === 0 && bar < 2) && !(section === 3 && bar < 26);

  // Slow sinusoidal filter breathing across 16 bars + warm lift in Section B
  const breath = Math.round(Math.sin((step256 / 128) * Math.PI * 2) * 110);
  const sectionLift = section === 2 ? 150 : isBreakdown ? -130 : 0;
  const cutoffOffsetHz = breath + sectionLift;

  // Organic off-beat Lo-Fi swing (Dilla-style push-pull)
  const swingDelaySec = barStep % 2 === 1 ? (swingMs + (Math.random() - 0.5) * 6) / 1000 : 0;

  return {
    step256,
    bar,
    barStep,
    phraseStep,
    section,
    useSectionB,
    chordSlot,
    isBarStart,
    kickEnabled,
    brushEnabled,
    leadEnabled,
    isBreakdown,
    cutoffOffsetHz,
    swingDelaySec,
  };
}

/** Subtle ±spread velocity humanization so repeated notes never sound robotic. */
export function jitterGain(base: number, spread = 0.12): number {
  return base * (1 + (Math.random() * 2 - 1) * spread);
}
