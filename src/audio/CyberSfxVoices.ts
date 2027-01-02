export type SfxBusCategory = 'flipper' | 'bumper' | 'point' | 'special' | 'music';

export type ThreatAudioTier = 'malware' | 'apt';

export type TableBossAudioEvent =
  | 'warp'
  | 'hit'
  | 'crit'
  | 'guardBlock'
  | 'pillarShatter'
  | 'hazardSpawn'
  | 'telegraph'
  | 'slam'
  | 'enraged'
  | 'victory';

export interface CyberSfxVoiceContext {
  ctx: AudioContext;
  noiseBuffer: AudioBuffer | null;
  baseOffsetSec: number;
  getBus: (cat: SfxBusCategory) => AudioNode;
  getSpecialSpaceSend: () => AudioNode | null;
}

export interface AnalogSweepOptions {
  type: OscillatorType;
  startFreq: number;
  endFreq: number;
  durationSec: number;
  peakGain: number;
  startOffsetSec?: number;
  category?: SfxBusCategory;
  sustainHoldRatio?: number;
  detuneCents?: number;
  filterType?: BiquadFilterType;
  filterStartHz?: number;
  filterEndHz?: number;
  filterQ?: number;
  spaceSendGain?: number;
}

export interface ShapedNoiseOptions {
  durationSec: number;
  peakGain: number;
  startOffsetSec?: number;
  category?: SfxBusCategory;
  filterType?: BiquadFilterType;
  startFreqHz?: number;
  endFreqHz?: number;
  q?: number;
  spaceSendGain?: number;
}

export interface CyberChordOptions {
  type?: OscillatorType;
  durationSec: number;
  peakGainPerNote: number;
  startOffsetSec?: number;
  staggerSec?: number;
  category?: SfxBusCategory;
  detuneCents?: number;
  filterStartHz?: number;
  filterEndHz?: number;
  filterQ?: number;
  sustainHoldRatio?: number;
  pitchDriftRatio?: number;
  spaceSendGain?: number;
}

export interface TelemetryBurstOptions {
  type?: OscillatorType;
  noteDurationSec?: number;
  peakGain?: number;
  startOffsetSec?: number;
  category?: SfxBusCategory;
  pitchSlideRatio?: number;
  filterHz?: number;
  filterQ?: number;
  spaceSendGain?: number;
}

const APT_NAME_REGEX =
  /\b(APT\d*|FIN7|LAZARUS|SANDWORM|VOLT TYPHOON|XENOTIME|COZY BEAR|KAMACITE|ELECTRUM|OPFOR|RED CELL OVERLORD|RED-CELL SWARM)\b/i;

export function classifyThreatAudioTier(
  spec: { rarity?: string; name?: string } | null | undefined,
): ThreatAudioTier {
  if (!spec) return 'malware';
  if (spec.rarity === 'RARE') return 'apt';
  if (spec.name && APT_NAME_REGEX.test(spec.name)) return 'apt';
  return 'malware';
}

function clampFreq(hz: number, fallback = 220): number {
  if (!Number.isFinite(hz)) return fallback;
  return Math.max(20, Math.min(20_000, hz));
}

function clampNonNeg(val: number | undefined, fallback = 0): number {
  if (val === undefined || !Number.isFinite(val)) return fallback;
  return Math.max(0, val);
}

function connectWithOptionalSpace(
  vc: CyberSfxVoiceContext,
  node: AudioNode,
  category: SfxBusCategory,
  spaceSendGain?: number,
): void {
  node.connect(vc.getBus(category));
  if (category === 'special' && spaceSendGain && Number.isFinite(spaceSendGain) && spaceSendGain > 0.001) {
    const send = vc.getSpecialSpaceSend();
    if (send) {
      const sg = vc.ctx.createGain();
      sg.gain.value = Math.min(0.85, spaceSendGain);
      node.connect(sg);
      sg.connect(send);
    }
  }
}

export function renderAnalogSweep(vc: CyberSfxVoiceContext, opts: AnalogSweepOptions): void {
  const dur = Number.isFinite(opts.durationSec) && opts.durationSec > 0 ? opts.durationSec : 0.05;
  const offset = clampNonNeg(opts.startOffsetSec, 0);
  const peak = Number.isFinite(opts.peakGain) ? Math.max(0.0005, opts.peakGain) : 0.1;
  const category: SfxBusCategory = opts.category ?? 'special';
  const f0 = clampFreq(opts.startFreq);
  const f1 = clampFreq(opts.endFreq, f0);

  const t0 = vc.ctx.currentTime + vc.baseOffsetSec + offset;
  const t1 = t0 + dur;

  const osc = vc.ctx.createOscillator();
  osc.type = opts.type;
  osc.frequency.setValueAtTime(f0, t0);
  osc.frequency.exponentialRampToValueAtTime(f1, t1);

  const detune = opts.detuneCents && Number.isFinite(opts.detuneCents) ? opts.detuneCents : 0;
  let osc2: OscillatorNode | null = null;
  if (Math.abs(detune) >= 0.5) {
    osc2 = vc.ctx.createOscillator();
    osc2.type = opts.type;
    osc2.detune.setValueAtTime(detune, t0);
    osc2.frequency.setValueAtTime(f0, t0);
    osc2.frequency.exponentialRampToValueAtTime(f1, t1);
  }

  const gain = vc.ctx.createGain();
  const attackEnd = Math.min(t1 - 0.003, t0 + Math.min(0.008, dur * 0.2));
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.linearRampToValueAtTime(osc2 ? peak * 0.62 : peak, Math.max(t0 + 0.001, attackEnd));
  const holdRatio = opts.sustainHoldRatio && Number.isFinite(opts.sustainHoldRatio) ? opts.sustainHoldRatio : 0;
  if (holdRatio > 0) {
    const holdEnd = Math.max(attackEnd + 0.002, t0 + dur * Math.min(0.84, holdRatio));
    gain.gain.linearRampToValueAtTime((osc2 ? peak * 0.62 : peak) * 0.82, holdEnd);
  }
  gain.gain.exponentialRampToValueAtTime(0.0001, t1);

  if (opts.filterType && opts.filterStartHz !== undefined) {
    const filter = vc.ctx.createBiquadFilter();
    filter.type = opts.filterType;
    const cf0 = clampFreq(opts.filterStartHz, 1200);
    const cf1 = clampFreq(opts.filterEndHz ?? cf0, cf0);
    filter.frequency.setValueAtTime(cf0, t0);
    filter.frequency.exponentialRampToValueAtTime(cf1, t1);
    filter.Q.setValueAtTime(
      opts.filterQ !== undefined && Number.isFinite(opts.filterQ) ? Math.max(0.1, opts.filterQ) : 1.0,
      t0,
    );
    osc.connect(filter);
    if (osc2) osc2.connect(filter);
    filter.connect(gain);
  } else {
    osc.connect(gain);
    if (osc2) osc2.connect(gain);
  }

  connectWithOptionalSpace(vc, gain, category, opts.spaceSendGain);
  osc.start(t0);
  osc.stop(t1 + 0.012);
  if (osc2) {
    osc2.start(t0);
    osc2.stop(t1 + 0.012);
  }
}

export function renderShapedNoise(vc: CyberSfxVoiceContext, opts: ShapedNoiseOptions): void {
  if (!vc.noiseBuffer) return;
  const dur = Number.isFinite(opts.durationSec) && opts.durationSec > 0 ? opts.durationSec : 0.04;
  const offset = clampNonNeg(opts.startOffsetSec, 0);
  const peak = Number.isFinite(opts.peakGain) ? Math.max(0.0005, opts.peakGain) : 0.1;
  const category: SfxBusCategory = opts.category ?? 'special';

  const t0 = vc.ctx.currentTime + vc.baseOffsetSec + offset;
  const t1 = t0 + dur;

  const src = vc.ctx.createBufferSource();
  src.buffer = vc.noiseBuffer;

  const gain = vc.ctx.createGain();
  if (vc.baseOffsetSec + offset > 0) {
    gain.gain.setValueAtTime(0.0001, vc.ctx.currentTime);
  }
  gain.gain.setValueAtTime(peak, t0);
  gain.gain.exponentialRampToValueAtTime(0.0001, t1);

  if (opts.filterType || opts.startFreqHz !== undefined) {
    const filter = vc.ctx.createBiquadFilter();
    filter.type = opts.filterType ?? 'bandpass';
    const f0 = clampFreq(opts.startFreqHz ?? 1400, 1400);
    const f1 = clampFreq(opts.endFreqHz ?? f0, f0);
    filter.frequency.setValueAtTime(f0, t0);
    filter.frequency.exponentialRampToValueAtTime(f1, t1);
    filter.Q.setValueAtTime(
      opts.q !== undefined && Number.isFinite(opts.q) ? Math.max(0.1, opts.q) : 1.4,
      t0,
    );
    src.connect(filter);
    filter.connect(gain);
  } else {
    src.connect(gain);
  }

  connectWithOptionalSpace(vc, gain, category, opts.spaceSendGain);
  const maxStart = Math.max(0, vc.noiseBuffer.duration - dur - 0.02);
  const bufOffset = maxStart > 0.01 ? Math.random() * maxStart : 0;
  src.start(t0, bufOffset, Math.min(vc.noiseBuffer.duration, dur + 0.015));
}

export function renderCyberChord(
  vc: CyberSfxVoiceContext,
  freqs: readonly number[],
  opts: CyberChordOptions,
): void {
  if (!freqs.length) return;
  const dur = Number.isFinite(opts.durationSec) && opts.durationSec > 0 ? opts.durationSec : 0.25;
  const baseOffset = clampNonNeg(opts.startOffsetSec, 0);
  const stagger = clampNonNeg(opts.staggerSec, 0);
  const category: SfxBusCategory = opts.category ?? 'special';
  const oscType: OscillatorType = opts.type ?? 'sawtooth';
  const detune = opts.detuneCents !== undefined && Number.isFinite(opts.detuneCents) ? opts.detuneCents : 8;
  const drift = opts.pitchDriftRatio !== undefined && Number.isFinite(opts.pitchDriftRatio) ? opts.pitchDriftRatio : 1.004;
  const perNoteGain = Number.isFinite(opts.peakGainPerNote) ? Math.max(0.0005, opts.peakGainPerNote) : 0.08;

  const t0 = vc.ctx.currentTime + vc.baseOffsetSec + baseOffset;
  const t1 = t0 + dur + stagger * Math.max(0, freqs.length - 1);

  const filter = vc.ctx.createBiquadFilter();
  filter.type = 'lowpass';
  const cf0 = clampFreq(opts.filterStartHz ?? 1850, 1850);
  const cf1 = clampFreq(opts.filterEndHz ?? Math.max(420, cf0 * 0.45), 900);
  filter.frequency.setValueAtTime(cf0, t0);
  filter.frequency.exponentialRampToValueAtTime(cf1, t1);
  filter.Q.setValueAtTime(
    opts.filterQ !== undefined && Number.isFinite(opts.filterQ) ? Math.max(0.1, opts.filterQ) : 0.9,
    t0,
  );

  const master = vc.ctx.createGain();
  master.gain.setValueAtTime(1, t0);
  filter.connect(master);
  connectWithOptionalSpace(vc, master, category, opts.spaceSendGain);

  const holdRatio = opts.sustainHoldRatio !== undefined && Number.isFinite(opts.sustainHoldRatio)
    ? opts.sustainHoldRatio
    : 0.55;

  freqs.forEach((rawFreq, idx) => {
    const f0 = clampFreq(rawFreq, 261.63);
    const f1 = clampFreq(f0 * drift, f0);
    const nt0 = t0 + idx * stagger;
    const nt1 = nt0 + dur;

    const noteGain = vc.ctx.createGain();
    const attackEnd = Math.min(nt1 - 0.005, nt0 + Math.min(0.025, dur * 0.25));
    const holdEnd = Math.max(attackEnd + 0.003, nt0 + dur * Math.min(0.84, holdRatio));
    noteGain.gain.setValueAtTime(0.0001, nt0);
    noteGain.gain.linearRampToValueAtTime(perNoteGain * 0.65, attackEnd);
    noteGain.gain.linearRampToValueAtTime(perNoteGain * 0.54, holdEnd);
    noteGain.gain.exponentialRampToValueAtTime(0.0001, nt1);
    noteGain.connect(filter);

    const oscA = vc.ctx.createOscillator();
    oscA.type = oscType;
    oscA.frequency.setValueAtTime(f0, nt0);
    oscA.frequency.exponentialRampToValueAtTime(f1, nt1);
    oscA.detune.setValueAtTime(-detune, nt0);
    oscA.connect(noteGain);
    oscA.start(nt0);
    oscA.stop(nt1 + 0.015);

    if (Math.abs(detune) >= 0.5) {
      const oscB = vc.ctx.createOscillator();
      oscB.type = oscType;
      oscB.frequency.setValueAtTime(f0, nt0);
      oscB.frequency.exponentialRampToValueAtTime(f1, nt1);
      oscB.detune.setValueAtTime(detune, nt0);
      oscB.connect(noteGain);
      oscB.start(nt0);
      oscB.stop(nt1 + 0.015);
    }
  });
}

export function renderTelemetryBurst(
  vc: CyberSfxVoiceContext,
  freqs: readonly number[],
  stepSec: number,
  opts: TelemetryBurstOptions = {},
): void {
  if (!freqs.length) return;
  const safeStep = Number.isFinite(stepSec) && stepSec > 0 ? stepSec : 0.04;
  const noteDur =
    opts.noteDurationSec !== undefined && Number.isFinite(opts.noteDurationSec) && opts.noteDurationSec > 0
      ? opts.noteDurationSec
      : Math.max(0.02, safeStep * 0.85);
  const baseOffset = clampNonNeg(opts.startOffsetSec, 0);
  const slide =
    opts.pitchSlideRatio !== undefined && Number.isFinite(opts.pitchSlideRatio) && opts.pitchSlideRatio > 0
      ? opts.pitchSlideRatio
      : 1.03;
  const category: SfxBusCategory = opts.category ?? 'special';
  const peak = opts.peakGain !== undefined && Number.isFinite(opts.peakGain) ? opts.peakGain : 0.14;
  const type: OscillatorType = opts.type ?? 'triangle';

  freqs.forEach((rawFreq, i) => {
    const f0 = clampFreq(rawFreq, 660);
    renderAnalogSweep(vc, {
      type,
      startFreq: f0,
      endFreq: clampFreq(f0 * slide, f0),
      durationSec: noteDur,
      peakGain: peak,
      startOffsetSec: baseOffset + i * safeStep,
      category,
      sustainHoldRatio: 0.35,
      filterType: opts.filterHz !== undefined ? 'bandpass' : undefined,
      filterStartHz: opts.filterHz,
      filterEndHz: opts.filterHz,
      filterQ: opts.filterQ ?? 1.8,
      spaceSendGain: opts.spaceSendGain,
    });
  });
}
