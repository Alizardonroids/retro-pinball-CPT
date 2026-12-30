export type MoodTextureType =
  | 'ocean'
  | 'hearth'
  | 'rain'
  | 'breeze'
  | 'harbor'
  | 'tape'
  | 'telemetry'
  | 'neonRain'
  | 'starlight'
  | 'turbine';

export type SynthBassStyle = 'analog' | 'octave' | 'reese';
export type SynthArpTimbre = 'pluck' | 'bell' | 'glass';
export type SynthLeadTimbre = 'analog' | 'fantasy' | 'fmBell' | 'brassLead';
export type FourOnFloorKickPunch = 'soft' | 'punchy' | 'deep';
export type GatedSnareStyle = 'gated' | 'clap' | 'rim';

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
  playGatedSnare?: (
    delaySec?: number,
    gainScale?: number,
    style?: GatedSnareStyle,
  ) => void;
  playSynthHat?: (delaySec?: number, gainScale?: number, open?: boolean) => void;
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

export interface SynthArrangementState {
  /** 0..511 step across 32 bars (16 steps per bar = 16th-note resolution) */
  step512: number;
  /** 0..31 bar index */
  bar: number;
  /** 0..15 step within the current bar */
  barStep: number;
  /** 0..63 step within the current 4-bar phrase */
  phraseStep: number;
  /** 0..3 beat index within the bar */
  beat: number;
  /** True on quarter-note beats (0, 4, 8, 12) */
  isBeat: boolean;
  /** True on eighth-note off-beats (2, 6, 10, 14) */
  isOffBeat: boolean;
  /**
   * 32-bar evolving VHS synthwave song form (~65–89s per full cycle):
   * - 0 (Bars 0–7): Warm VHS Intro (pads/arps/bass enter; drums kick in at Bar 4)
   * - 1 (Bars 8–15): Groove A (full groove + melody)
   * - 2 (Bars 16–23): Section B Lift (harmonic progression B, brighter filter +240 Hz, fuller arps/counter-melody)
   * - 3 (Bars 24–31): Breakdown (Bars 24–27: kick drops, pads/echo/arps shine) & Return Lift (Bars 28–31)
   */
  section: 0 | 1 | 2 | 3;
  /** True during Section B (Bars 16–23) and second half of Breakdown/Outro (Bars 28–31) */
  useSectionB: boolean;
  /** 0..3 chord slot within the active 4-bar progression */
  chordSlot: number;
  /** True on the first step of each bar (barStep === 0) */
  isBarStart: boolean;
  /** True during the 4-bar atmospheric breakdown (Bars 24–27) */
  isBreakdown: boolean;
  /** True on phrase transition fill bars (7, 15, 23, 31) */
  isFillBar: boolean;
  /** True when four-on-the-floor or heartbeat kick should be active */
  kickEnabled: boolean;
  /** True when gated snare / clap / rim should be active */
  snareEnabled: boolean;
  /** True when synth hi-hat should be active */
  hatEnabled: boolean;
  /** True when 16th-note arpeggiator should be active */
  arpEnabled: boolean;
  /** True when lead melody should play */
  leadEnabled: boolean;
  /** Slow sinusoidal analog filter sweep + Section B lift / breakdown dip */
  cutoffOffsetHz: number;
  /** Subtle sidechain ducking scale on kick beats when kick is active */
  sidechainScale: number;
  /** Subtle analog pocket swing delay in seconds for odd 16th steps */
  swingDelaySec: number;
}

/**
 * Computes the 32-bar (512-step, 16th-note) evolving VHS Lo-Fi Synthwave arrangement state.
 */
export function getSynthArrangementState(stepRaw: number, swingMs = 7): SynthArrangementState {
  const step512 = ((stepRaw % 512) + 512) % 512;
  const bar = Math.floor(step512 / 16);
  const barStep = step512 % 16;
  const phraseStep = step512 % 64;
  const beat = Math.floor(barStep / 4);
  const isBeat = barStep % 4 === 0;
  const isOffBeat = barStep % 4 === 2;
  const section = Math.floor(bar / 8) as 0 | 1 | 2 | 3;
  const useSectionB = section === 2 || (section === 3 && bar >= 28);
  const chordSlot = bar % 4;
  const isBarStart = barStep === 0;
  const isBreakdown = section === 3 && bar < 28;
  const isFillBar = bar === 7 || bar === 15 || bar === 23 || bar === 31;

  const kickEnabled =
    (section === 0 && bar >= 4) || section === 1 || section === 2 || (section === 3 && bar >= 30);
  const snareEnabled =
    (section === 0 && bar >= 4) || section === 1 || section === 2 || (section === 3 && bar >= 28);
  const hatEnabled =
    (section === 0 && bar >= 2) || section === 1 || section === 2 || (section === 3 && bar >= 26);
  const arpEnabled = !(section === 0 && bar < 1);
  const leadEnabled = !(section === 0 && bar < 2) && !(section === 3 && bar < 26);

  const sweep = Math.round(Math.sin((step512 / 256) * Math.PI * 2) * 140);
  const sectionLift = section === 2 ? 240 : isBreakdown ? -180 : 0;
  const cutoffOffsetHz = sweep + sectionLift;

  const sidechainScale = kickEnabled && isBeat ? 0.72 : 1.0;
  const swingDelaySec =
    barStep % 2 === 1 ? Math.max(0, (swingMs + (Math.random() - 0.5) * 4) / 1000) : 0;

  return {
    step512,
    bar,
    barStep,
    phraseStep,
    beat,
    isBeat,
    isOffBeat,
    section,
    useSectionB,
    chordSlot,
    isBarStart,
    isBreakdown,
    isFillBar,
    kickEnabled,
    snareEnabled,
    hatEnabled,
    arpEnabled,
    leadEnabled,
    cutoffOffsetHz,
    sidechainScale,
    swingDelaySec,
  };
}
